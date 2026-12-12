import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { defaults } from "./engine";
import { LandmarkOverlay, type OverlayData } from "./landmark-overlay";
import { overlaysFromObservation, type ObservationV1 } from "./observation";
import { MainFaceRunner } from "./main-face-runner";
import "./style.css";
function Fixture() {
  const mode = new URLSearchParams(location.search).get("mode");
  const combined = mode === "combined" || mode === "multiple";
  const img = useRef<HTMLImageElement>(null),
    endpoint = useRef<Worker | MainFaceRunner | null>(null);
  const [overlay, setOverlay] = useState<OverlayData | null>(null),
    [report, setReport] = useState<any>({ stage: "等待运行" });
  const settings = {
    ...defaults,
    faceVerification: !combined,
    faceOverlay: true,
    handsOverlay: combined,
    multiFace: mode === "multiple",
    poseOverlay: new URLSearchParams(location.search).get("pose") === "1",
  };
  useEffect(() => () => endpoint.current?.terminate(), []);
  async function run() {
    endpoint.current?.terminate();
    setOverlay(null);
    const backend = new URLSearchParams(location.search).get("backend");
    const w =
      backend === "main" ? new MainFaceRunner() : new Worker("./inference.js");
    endpoint.current = w;
    let frames = 0;
    const send = async () => {
      await img.current!.decode();
      const captured = performance.now();
      const image = await createImageBitmap(img.current!);
      w.postMessage(
        {
          type: "frame",
          image,
          captured,
          timeOriginMs: performance.timeOrigin,
          epoch: 1,
          hiddenAtCapture: false,
          settings,
        },
        [image],
      );
    };
    w.onerror = (error: any) =>
      setReport({ stage: "error", error: String(error.message ?? error) });
    w.onmessage = ({ data }: { data: any }) => {
      if (data.type === "face-stage")
        setReport((old: any) => ({ ...old, ...data.data }));
      if (data.type === "hand-stage")
        setReport((old: any) => ({ ...old, handStage: data.data }));
      if (data.type === "ready") void send();
      if (data.type === "error")
        setReport({ stage: "error", error: data.message });
      if (data.type === "result") {
        const o = data.observation as ObservationV1;
        frames++;
        const age = performance.now() - o.frame.capturedAtMs;
        const next = overlaysFromObservation(o, settings, performance.now());
        setOverlay(next);
        setReport((old: any) => ({
          ...old,
          stage: "result",
          frames,
          faces: o.models.face.value?.length ?? null,
          points: o.models.face.value?.[0]?.length ?? 0,
          hands: o.models.hands.value?.length ?? null,
          handPoints: o.models.hands.value?.map((h) => h.landmarks.length),
          objectsStatus: o.models.objects.status,
          poseStatus: o.models.pose.status,
          poses: o.models.pose.value?.length ?? null,
          handStatus: o.models.hands.status,
          age: Math.round(age),
          fresh: !!next,
          otherModelsOff: [
            o.models.objects,
            o.models.hands,
            o.models.pose,
          ].every((f) => f.status === "unobserved"),
          error: o.models.face.reason,
        }));
        if (frames < 3) setTimeout(() => void send(), 100);
        else w.terminate();
      }
    };
    w.postMessage(
      {
        type: "init",
        wasmBase: new URL("./wasm", location.href).href,
        faceModelUrl: new URL("./models/face_landmarker.task", location.href)
          .href,
      },
      [],
    );
  }
  return (
    <main>
      <h1>本地 Face Landmarker 正样本验证</h1>
      <p>
        Google MediaPipe 官方
        portrait.jpg；不访问摄像头、不上传图片。与主应用共用
        Worker、WASM、同源模型、观测契约和叠加组件。
      </p>
      <button onClick={() => void run()}>运行正样本验证</button>
      <pre data-testid="report">{JSON.stringify(report, null, 2)}</pre>
      <div style={{ position: "relative", width: "min(100%,640px)" }}>
        <img
          ref={img}
          src={
            combined ? "./fixtures/woman_hands.jpg" : "./fixtures/portrait.jpg"
          }
          alt="MediaPipe 官方测试人像"
          style={{ width: "100%", display: "block", transform: "scaleX(-1)" }}
        />
        <LandmarkOverlay
          data={overlay}
          face={true}
          pose={settings.poseOverlay}
          hands={combined}
        />
      </div>
      <a href="./">返回正常应用</a>
    </main>
  );
}
createRoot(document.getElementById("fixture-root")!).render(<Fixture />);
