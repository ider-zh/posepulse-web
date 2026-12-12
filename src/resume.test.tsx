// @vitest-environment jsdom
import { StrictMode, type PropsWithChildren } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { useObserver } from "./use-observer";
import { defaults } from "./engine";
import { CAMERA_INTENT_KEY, rememberCameraRunning } from "./settings-store";
const memory = () => {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  };
};
class WorkerFixture {
  onmessage: any = null;
  onerror: any = null;
  postMessage = vi.fn();
  terminate = vi.fn();
}
let navigation = "reload";
beforeEach(() => {
  history.replaceState({}, "");
  vi.useFakeTimers();
  vi.stubGlobal("sessionStorage", memory());
  vi.stubGlobal("Worker", WorkerFixture);
  vi.stubGlobal("performance", {
    now: () => 0,
    timeOrigin: 0,
    getEntriesByType: () => [{ type: navigation }],
    mark: vi.fn(),
    measure: vi.fn(),
    clearMarks: vi.fn(),
    clearMeasures: vi.fn(),
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  navigation = "reload";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function setup(state: PermissionState | "unsupported" = "granted") {
  const status = Object.assign(new EventTarget(), {
    state: state === "unsupported" ? "prompt" : state,
  });
  const track = {
    readyState: "live",
    stop: vi.fn(),
    onended: null,
    onmute: null,
    onunmute: null,
  };
  const media = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  const getUserMedia = vi.fn().mockResolvedValue(media);
  const query =
    state === "unsupported"
      ? vi.fn().mockRejectedValue(new TypeError("unsupported"))
      : vi.fn().mockResolvedValue(status);
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia },
    permissions: { query },
    userAgent: "test",
  });
  const mount = () => {
    const hook = renderHook(() => useObserver(defaults, vi.fn()), {
      wrapper: ({ children }: PropsWithChildren) => (
        <StrictMode>{children}</StrictMode>
      ),
    });
    hook.result.current.video.current = document.createElement("video");
    return hook;
  };
  return { mount, status, track, media, getUserMedia, query };
}
const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
describe("same-tab reload camera restoration", () => {
  it("keeps Stop suppressed even when an old session marker cannot be removed", async () => {
    const s = setup();
    const hook = s.mount();
    await act(async () => {
      await hook.result.current.start();
    });
    const original = sessionStorage;
    vi.stubGlobal("sessionStorage", {
      getItem: original.getItem.bind(original),
      setItem: original.setItem.bind(original),
      removeItem: () => {
        throw Error("remove blocked");
      },
    });
    act(() => hook.result.current.stop());
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).not.toBeNull();
    hook.unmount();
    s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("waits for a hidden reload to return to foreground before checking or starting capture", async () => {
    let hidden = true;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
    rememberCameraRunning();
    const s = setup();
    s.mount();
    await flush();
    expect(s.query).not.toHaveBeenCalled();
    expect(s.getUserMedia).not.toHaveBeenCalled();
    await act(async () => {
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("restores granted capture once despite StrictMode and preserves intent on reload cleanup", async () => {
    rememberCameraRunning();
    const s = setup();
    const hook = s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(hook.result.current.video.current?.srcObject).toBe(s.media);
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).not.toBeNull();
    hook.unmount();
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).not.toBeNull();
    s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledTimes(2);
  });
  it("leaves fresh tabs off, including copied opener session storage", async () => {
    navigation = "navigate";
    rememberCameraRunning();
    const s = setup();
    s.mount();
    await flush();
    expect(s.getUserMedia).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
  });
  it.each(["denied", "prompt"] as const)(
    "never requests capture automatically when permission is %s",
    async (state) => {
      rememberCameraRunning();
      const s = setup(state);
      const hook = s.mount();
      await flush();
      expect(s.getUserMedia).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
      expect(hook.result.current.status).toBe("idle");
    },
  );
  it("allows one justified reload attempt without permission query and clears intent if it fails", async () => {
    rememberCameraRunning();
    const s = setup("unsupported");
    s.getUserMedia.mockRejectedValue(
      new DOMException("Not allowed", "NotAllowedError"),
    );
    const hook = s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    hook.unmount();
    s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("explicit Stop removes intent and prevents restoration on later reload", async () => {
    const s = setup();
    const hook = s.mount();
    await act(async () => {
      await hook.result.current.start();
    });
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).not.toBeNull();
    act(() => hook.result.current.stop());
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
    hook.unmount();
    s.mount();
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("permission revocation stops the track and cancels future reload restoration", async () => {
    rememberCameraRunning();
    const s = setup();
    s.mount();
    await flush();
    act(() => {
      s.status.state = "denied";
      s.status.dispatchEvent(new Event("change"));
    });
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
    expect(s.getUserMedia).toHaveBeenCalledOnce();
  });
  it("a manual stop cancels an outstanding permission check without starting later", async () => {
    rememberCameraRunning();
    const s = setup();
    let resolve!: (value: unknown) => void;
    s.query.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const hook = s.mount();
    await flush();
    act(() => hook.result.current.stop());
    await act(async () => resolve(s.status));
    expect(s.getUserMedia).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(CAMERA_INTENT_KEY)).toBeNull();
  });
  it("gates simultaneous explicit start calls and keeps blocked-storage sessions usable", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw Error("blocked");
      },
      setItem: () => {
        throw Error("blocked");
      },
      removeItem: () => {
        throw Error("blocked");
      },
    });
    const s = setup();
    const hook = s.mount();
    await act(async () => {
      await Promise.all([
        hook.result.current.start(),
        hook.result.current.start(),
      ]);
    });
    expect(s.getUserMedia).toHaveBeenCalledOnce();
    expect(hook.result.current.restoreNote).toContain("无法保存");
  });
});
