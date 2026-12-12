import {gestureFixture} from "./gesture-fixtures";
import {GestureAudio} from "./gesture-audio";
import type {ObservedHand} from "./observation";
// @vitest-environment jsdom
import {
  act,
  cleanup,
  renderHook,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useObserver } from "./use-observer";
import { defaults } from "./engine";
import { unknownOcclusion } from "./occlusion";
import type { ObservationV1 } from "./observation";
import type { ReadableCameraFrame } from "./media-frames";
import { LandmarkOverlay } from "./landmark-overlay";
class FixtureWorker {
  static latest: FixtureWorker;
  onmessage: ((event: { data: any }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() {
    FixtureWorker.latest = this;
  }
  emit(data: unknown) {
    this.onmessage?.({ data });
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", FixtureWorker);
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ close: vi.fn() })),
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
async function setup(processor = false, gestureRecognition = false) {
  let frameTime = 1,
    hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  const track = {
    readyState: "live",
    muted: false,
    stop: vi.fn(),
    onended: null as null | (() => void),
    onmute: null as null | (() => void),
    onunmute: null as null | (() => void),
  };
  const auxiliary = { stop: vi.fn() };
  let controller: ReadableStreamDefaultController<ReadableCameraFrame>;
  if (processor) {
    Object.assign(track, { clone: () => auxiliary });
    vi.stubGlobal(
      "MediaStreamTrackProcessor",
      class {
        readable = new ReadableStream<ReadableCameraFrame>({
          start(c) {
            controller = c;
          },
        });
      },
    );
  }
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  const settings = { ...defaults, faceOverlay: true, gestureRecognition };
  const audio=new GestureAudio();audio.configure(true,.25);const events=vi.fn((batch)=>audio.consume(batch));
  const active = renderHook(() => useObserver(settings, events));
  const video = document.createElement("video");
  Object.defineProperty(video, "readyState", { configurable: true, value: 2 });
  Object.defineProperty(video, "currentTime", {
    configurable: true,
    get: () => frameTime,
  });
  active.result.current.video.current = video;
  await act(async () => {
    await active.result.current.start();
  });
  const worker = FixtureWorker.latest;
  await act(async () => worker.emit({ type: "ready" }));
  const lastFrame = () =>
    worker.postMessage.mock.calls
      .map((c) => c[0])
      .filter((m) => m.type === "frame")
      .at(-1);
  const reply = async (hands: ObservedHand[] = []) => {
    const frame = lastFrame();
    await act(async () =>
      worker.emit({
        type: "result",
        observation: {
          schema: "posepulse.observation",
          version: 1,
          coordinates: "normalized-unmirrored-top-left",
          validForMs: 1800,
          frame: {
            capturedAtMs: frame.captured,
            timeOriginMs: frame.timeOriginMs,
            width: hands.length?300:640,
            height: hands.length?300:480,
            hiddenAtCapture: frame.hiddenAtCapture,
            epoch: frame.epoch,
          },
          evidence: {
            people: 1,
            noface: false,
            overlap: false,
            phone: false,
            drinkNear: null,
            vessel: false,
          },
          occlusion: unknownOcclusion("fixture"),
          models: {
            objects: {
              status: "observed",
              value: [
                {
                  label: "person",
                  score: 0.9,
                  box: { x: 0, y: 0, width: 1, height: 1 },
                },
              ],
            },
            face: {
              status: "observed",
              value: [
                Array.from({ length: 478 }, (_, i) => ({
                  x: 0.2 + (i % 20) * 0.02,
                  y: 0.2 + Math.floor(i / 20) * 0.02,
                  visibility: 0,
                })),
              ],
            },
            hands: { status: "observed", value: hands },
            pose: { status: "unobserved", value: null },
          },
        } satisfies ObservationV1,
      }),
    );
  };
  return {
    ...active,
    events, audio,
    track,
    stream,
    video,
    getUserMedia,
    worker,
    lastFrame,
    reply,
    auxiliary,
    pushFrame: async (timestamp: number) => {
      const close = vi.fn();
      await act(async () => {
        controller.enqueue({ timestamp, close });
      });
      return close;
    },
    setFrame: (n: number) => {
      frameTime = n;
    },
    setHidden: (value: boolean) => {
      hidden = value;
      document.dispatchEvent(new Event("visibilitychange"));
    },
  };
}
describe("authorized camera session and fresh result lifecycle", () => {
  it("routes confirmed hand worker observations once to the real event sink and locked audio, then clears on Stop",async()=>{
    const s=await setup(false,true);
    for(let i=0;i<6;i++){s.setFrame(i+1);await act(async()=>{await vi.advanceTimersByTimeAsync(250);});await s.reply([gestureFixture()]);}
    const gestures=s.events.mock.calls.flatMap(([batch])=>batch).filter(e=>e.kind==='thumbs_up');
    expect(gestures).toHaveLength(1);expect(s.audio.status).toContain("试听");
    expect(s.track.stop).not.toHaveBeenCalled();expect(s.getUserMedia).toHaveBeenCalledOnce();act(()=>s.result.current.stop());expect(s.track.stop).toHaveBeenCalledOnce();
  });
  it("retries failed inference without replacing or re-authorizing the camera stream", async () => {
    const s = await setup();
    const first = s.worker;
    act(() => s.result.current.retryInference());
    expect(first.terminate).toHaveBeenCalledOnce();
    expect(FixtureWorker.latest).not.toBe(first);
    expect(s.track.stop).not.toHaveBeenCalled();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(s.video.srcObject).toBe(s.stream);
    s.setFrame(2);
    await act(async () => FixtureWorker.latest.emit({ type: "ready" }));
    expect(
      FixtureWorker.latest.postMessage.mock.calls.some(
        (c) => c[0].type === "frame",
      ),
    ).toBe(true);
  });
  it("processes fresh hidden track frames without preview painting and never infers on suspended frames", async () => {
    const s = await setup(true);
    expect(s.lastFrame()).toBeUndefined();
    act(() => s.setHidden(true));
    const close = await s.pushFrame(0);
    expect(close).toHaveBeenCalledOnce();
    await s.reply();
    expect(s.result.current.evidence?.people).toBe(1);
    expect(s.result.current.capture.hiddenResults).toBe(1);
    expect(s.result.current.capture.source).toBe("track-processor");
    const count = s.worker.postMessage.mock.calls.filter(
      (c) => c[0].type === "frame",
    ).length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2200);
    });
    expect(s.result.current.evidence).toBeNull();
    expect(s.result.current.overlays).toBeNull();
    expect(
      s.worker.postMessage.mock.calls.filter((c) => c[0].type === "frame"),
    ).toHaveLength(count);
    expect(s.result.current.engine.states.empty.count).toBe(0);
    expect(s.result.current.capture.hiddenResults).toBe(1);
    expect(s.track.stop).not.toHaveBeenCalled();
    act(() => s.result.current.stop());
    expect(s.auxiliary.stop).toHaveBeenCalledOnce();
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("passes a versioned worker face result through to official mesh rendering", async () => {
    const s = await setup();
    await s.reply();
    render(
      <LandmarkOverlay
        data={s.result.current.overlays}
        face={true}
        pose={false}
      />,
    );
    const svg = screen.getByRole("img");
    expect(svg.querySelectorAll("circle")).toHaveLength(478);
    expect(
      svg.querySelector('[data-feature="mesh"]')?.getAttribute("d")?.length,
    ).toBeGreaterThan(0);
  });
  it("retains the same live track in background and resumes without new permission", async () => {
    const s = await setup();
    expect(s.lastFrame()).toBeTruthy();
    act(() => s.setHidden(true));
    expect(s.track.stop).not.toHaveBeenCalled();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(s.video.srcObject).toBe(s.stream);
    await s.reply(); // Old epoch must not restore overlays across the visibility interruption.
    expect(s.result.current.overlays).toBeNull();
    s.setFrame(2);
    act(() => s.setHidden(false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    expect(
      s.worker.postMessage.mock.calls.filter((c) => c[0].type === "frame"),
    ).toHaveLength(2);
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(s.track.stop).not.toHaveBeenCalled();
    await s.reply();
    expect(s.result.current.overlays?.face).toHaveLength(1);
    act(() => s.result.current.stop());
    expect(s.track.stop).toHaveBeenCalledOnce();
    act(() => s.setHidden(false));
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(s.result.current.status).toBe("idle");
  });
  it("clears overlays when results expire but keeps a live camera through frozen frames", async () => {
    const s = await setup();
    await s.reply();
    expect(s.result.current.overlays).not.toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });
    expect(s.result.current.overlays).toBeNull();
    expect(s.result.current.evidence).toBeNull();
    expect(s.track.stop).not.toHaveBeenCalled();
    expect(s.result.current.status).toBe("running");
    expect(s.result.current.message).toContain("等待新画面");
  });
  it("surfaces browser mute separately and releases genuinely ended tracks without restarting", async () => {
    const s = await setup();
    act(() => {
      s.track.muted = true;
      s.track.onmute?.();
    });
    expect(s.track.stop).not.toHaveBeenCalled();
    expect(s.result.current.message).toContain("暂停供帧");
    act(() => {
      s.track.readyState = "ended";
      s.track.onended?.();
    });
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.result.current.status).toBe("idle");
    act(() => s.setHidden(false));
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
});
