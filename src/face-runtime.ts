import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
import asset from "../assets/face-model.json";
export type FaceStage = {
  stage: string;
  source: string;
  backend: "worker" | "main";
  mode: "IMAGE" | "VIDEO";
  framesReceived: number;
  bytes?: number;
  mime?: string;
  faces?: number;
  points?: number;
  inferenceMs?: number;
  timestampMs?: number;
  error?: string;
  workerWebGL?: boolean;
};
export async function loadModelBytes(
  source: string,
  report: (data: Partial<FaceStage>) => void,
  fetcher: typeof fetch = fetch,
  manifest = asset,
  label = "脸部",
) {
  report({ stage: "下载同源模型", source });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let response: Response;
  try {
    response = await fetcher(source, {
      cache: "no-cache",
      signal: controller.signal,
    });
  } catch (error) {
    throw Error(
      `无法下载同源${label}模型 ${source}：${String(error)}；检查手机 HTTPS 证书、LAN 连接和代理路径后重试，无需访问 Google`,
    );
  } finally {
    clearTimeout(timer);
  }
  const mime = response.headers.get("content-type") ?? "unknown";
  if (!response.ok)
    throw Error(
      `同源${label}模型 HTTP ${response.status}：${source}；在电脑运行 npm run prepare:models 后重试`,
    );
  if (/text\/html|application\/json/.test(mime))
    throw Error(
      `模型地址返回 ${mime}，可能是 SPA HTML 而非 .task：${source}；检查代理路径与 public/models`,
    );
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.length !== manifest.bytes)
    throw Error(
      `${label}模型字节数错误：${buffer.length}，应为 ${manifest.bytes}；检查 LAN 代理是否截断或返回 HTML`,
    );
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  if (digest !== manifest.sha256)
    throw Error(`${label}模型 SHA-256 校验失败，请重新准备本地模型并重试`);
  report({ stage: "模型字节校验通过", bytes: buffer.length, mime });
  return buffer;
}
export const loadFaceBytes = (
  source: string,
  report: (data: Partial<FaceStage>) => void,
  fetcher: typeof fetch = fetch,
) => loadModelBytes(source, report, fetcher);
export function createVisionCanvas(
  backend: "worker" | "main",
  report: (stage: Partial<FaceStage>) => void = () => {},
) {
  const canvas =
    backend === "main"
      ? document.createElement("canvas")
      : typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(640, 480)
        : null;
  if (!canvas) {
    report({ workerWebGL: false });
    throw Error("Worker 缺少 OffscreenCanvas，请选择主线程兼容推理");
  }
  const gl = canvas.getContext("webgl2");
  report({ workerWebGL: !!gl });
  if (!gl)
    throw Error(`${backend} WebGL2 不可用，请检查图形支持或切换运行位置`);
  return canvas;
}
export async function createFaceModel(
  vision: WasmFileset,
  source: string,
  video: boolean,
  backend: "worker" | "main",
  report: (stage: Partial<FaceStage>) => void,
) {
  const bytes = await loadFaceBytes(source, report);
  const canvas = createVisionCanvas(backend, report);
  report({ stage: "初始化 Face Landmarker" });
  const model = await FaceLandmarker.createFromOptions(vision, {
    canvas,
    baseOptions: { modelAssetBuffer: bytes, delegate: "CPU" },
    runningMode: video ? "VIDEO" : "IMAGE",
    numFaces: video ? 1 : 4,
  });
  report({ stage: "脸部模型已就绪" });
  return model;
}
export function nextVideoTimestamp(captured: number, previous: number) {
  return Math.max(captured, previous + 1);
}
