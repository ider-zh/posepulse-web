/// <reference lib="webworker" />
import {
  FilesetResolver,
  ObjectDetector,
  FaceLandmarker,
  HandLandmarker,
} from "@mediapipe/tasks-vision";
import type { Evidence } from "./engine";
let objects: ObjectDetector, faces: FaceLandmarker, hands: HandLandmarker;
let lastVessel: { x: number; y: number } | undefined;
const root = "https://storage.googleapis.com/mediapipe-models/";
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "init") {
      const vision = await FilesetResolver.forVisionTasks(data.wasmBase);
      objects = await ObjectDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${root}object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite`,
        },
        runningMode: "IMAGE",
        scoreThreshold: 0.45,
        maxResults: 20,
      });
      faces = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${root}face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
        },
        runningMode: "IMAGE",
        numFaces: 4,
      });
      hands = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `${root}hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
        },
        runningMode: "IMAGE",
        numHands: 4,
      });
      self.postMessage({ type: "ready" });
      return;
    }
    const image: ImageBitmap = data.image;
    try {
      const detected = objects.detect(image).detections;
      const face = faces.detect(image).faceLandmarks;
      const hand = hands.detect(image).landmarks;
      const people = detected.filter(
        (d) => d.categories[0].categoryName === "person",
      ).length;
      const single = people === 1 && face.length === 1;
      const f = face[0];
      const box = f && {
        x: Math.min(...f.map((p) => p.x)),
        y: Math.min(...f.map((p) => p.y)),
        right: Math.max(...f.map((p) => p.x)),
        bottom: Math.max(...f.map((p) => p.y)),
      };
      const margin = box ? (box.right - box.x) * data.range : 0;
      const overlap =
        single && box
          ? hand.some((h) =>
              h.some(
                (p) =>
                  p.x > box.x - margin &&
                  p.x < box.right + margin &&
                  p.y > box.y - margin &&
                  p.y < box.bottom + margin,
              ),
            )
          : null;
      const find = (names: string[]) =>
        detected
          .filter((d) => names.includes(d.categories[0].categoryName))
          .map((d) => d.boundingBox!)
          .filter(Boolean);
      const phones = find(["cell phone"]);
      const vessels = find(["cup", "bottle"]);
      const mouth = single ? f[13] : undefined;
      const center = (b: (typeof vessels)[number]) => ({
        x: (b.originX + b.width / 2) / image.width,
        y: (b.originY + b.height / 2) / image.height,
      });
      const v = vessels.length === 1 ? center(vessels[0]) : undefined;
      const continuous =
        v &&
        lastVessel &&
        Math.hypot(v.x - lastVessel.x, v.y - lastVessel.y) < 0.25;
      const evidence: Evidence = {
        people,
        noface: people > 0 ? face.length === 0 : null,
        overlap,
        // Phone proximity plus nose below eye line is only a coarse viewing cue.
        phone: single
          ? phones.some((p) => {
              const c = center(p);
              return (
                Math.hypot(c.x - f[1].x, c.y - f[1].y) < 0.45 &&
                f[1].y - (f[33].y + f[263].y) / 2 > 0.035
              );
            })
          : null,
        drinkNear:
          mouth && v && continuous
            ? Math.hypot(v.x - mouth.x, v.y - mouth.y) <
              Math.max(0.1, (box!.right - box!.x) * 0.7)
            : null,
        vessel: !!v && !!continuous,
      };
      lastVessel = v;
      self.postMessage({ type: "result", evidence, captured: data.captured });
    } finally {
      image.close();
    }
  } catch (error) {
    self.postMessage({ type: "error", message: String(error) });
  }
};
