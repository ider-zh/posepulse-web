import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import {
  loadModelBytes,
  createVisionCanvas,
  type FaceStage,
} from "./face-runtime";
import asset from "../assets/hand-model.json";
export type HandStage = Omit<FaceStage, "faces"> & {
  capacity?:number;
  hands?: number;
  sides?: string[];
};
export async function createHandModel(
  vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>,
  source: string,
  backend: "worker" | "main",
  report: (data: Partial<HandStage>) => void,
  capacity=2,
) {
  const bytes = await loadModelBytes(source, report, fetch, asset, "手部");
  const canvas = createVisionCanvas(backend, report);
  report({ stage: "初始化 Hand Landmarker" });
  const model = await HandLandmarker.createFromOptions(vision, {
    canvas,
    baseOptions: { modelAssetBuffer: bytes, delegate: "CPU" },
    runningMode: "VIDEO",
    numHands: capacity,
  });
  report({ stage: "手部模型已就绪",capacity });
  return model;
}
