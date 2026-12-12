import {
  FilesetResolver,
  ObjectDetector,
  FaceLandmarker,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import type { Evidence, Settings } from "./engine";
import {
  measureOcclusion,
  overlapEvent,
  unknownOcclusion,
  type RecentFace,
  type Diagnostics,
} from "./occlusion";
import { modelRequirements, faceVideoEnabled } from "./model-requirements";
import { createHandModel, type HandStage } from "./hand-runtime";
import optionalAssets from "../assets/optional-models.json";
import { field, type ObservationV1, type ObservedHand } from "./observation";
import {
  createFaceModel,
  nextVideoTimestamp,
  type FaceStage,
  loadModelBytes,
  createVisionCanvas,
} from "./face-runtime";
// MediaPipe's factory loader uses realm globals; serialize creation across foreground retries.
let initialization: Promise<unknown> = Promise.resolve();
function initializeModel<T>(action: () => Promise<T>) {
  const job = initialization.then(action);
  initialization = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}
type Models = {
  objects: ObjectDetector;
  face: FaceLandmarker;
  hands: HandLandmarker;
  pose: PoseLandmarker;
};
export function createVisionRunner(
  send: (data: unknown) => void,
  backend: "worker" | "main" = "worker",
) {
  let disposed = false;
  const emit = (data: unknown) => {
    if (!disposed) send(data);
  };
  const models: Partial<Models> = {};
  const failures: Partial<Record<keyof Models, string>> = {};
  let vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
  let faceSource = "";
  let handSource = "",
    lastHandTimestamp = -1;
  let handCapacity=2;
  let faceVideo = false,
    lastVideoTimestamp = -1,
    framesReceived = 0;
  let faceStage: FaceStage = {
    stage: "等待初始化",
    source: "",
    backend,
    mode: "IMAGE",
    framesReceived: 0,
  };
  const reportFace = (patch: Partial<FaceStage>) => {
    faceStage = { ...faceStage, ...patch, framesReceived };
    emit({ type: "face-stage", data: faceStage });
  };
  let handStage: HandStage = {
    stage: "等待手部启用",
    source: "",
    backend,
    mode: "VIDEO",
    framesReceived: 0,
  };
  const reportHand = (patch: Partial<HandStage>) => {
    handStage = { ...handStage, ...patch, framesReceived };
    emit({ type: "hand-stage", data: handStage });
  };
  let recentFace: RecentFace | undefined;
  let lastVessel: { x: number; y: number } | undefined;
  let lastCaptured = -Infinity,
    lastEpoch = -1;
  async function ensureModels(settings: Settings) {
    const required = modelRequirements(settings);
    const capacity=settings.multiFace?4:2;
    if(capacity!==handCapacity){models.hands?.close();delete models.hands;delete failures.hands;handCapacity=capacity;lastHandTimestamp=-1;}
    if (faceVideo !== faceVideoEnabled(settings)) {
      models.face?.close();
      delete models.face;
      delete failures.face;
      faceVideo = faceVideoEnabled(settings);
      lastVideoTimestamp = -1;
    }
    if (settings.faceVerification)
      for (const name of ["objects", "hands", "pose"] as const) {
        models[name]?.close();
        delete models[name];
      }
    const factories = {
      objects: async () =>
        ObjectDetector.createFromOptions(vision, {
          canvas: createVisionCanvas(backend),
          baseOptions: {
            modelAssetBuffer: await loadModelBytes(
              new URL("efficientdet_lite0.tflite", faceSource).href,
              () => {},
              fetch,
              optionalAssets[0],
              "物体",
            ),
          },
          runningMode: "IMAGE",
          scoreThreshold: 0.45,
          maxResults: 20,
        }),
      face: () =>
        createFaceModel(vision, faceSource, faceVideo, backend, reportFace),
      hands: () => createHandModel(vision, handSource, backend, reportHand,handCapacity),
      pose: async () =>
        PoseLandmarker.createFromOptions(vision, {
          canvas: createVisionCanvas(backend),
          baseOptions: {
            modelAssetBuffer: await loadModelBytes(
              new URL("pose_landmarker_lite.task", faceSource).href,
              () => {},
              fetch,
              optionalAssets[1],
              "身体姿态",
            ),
          },
          runningMode: "IMAGE",
          numPoses: 2,
        }),
    };
    for (const name of [
      "face",
      "hands",
      "objects",
      "pose",
    ] as (keyof Models)[]) {
      if (required[name] && !models[name] && !failures[name]) {
        emit({
          type: "loading-model",
          name: {
            objects: "物体",
            face: "脸部",
            hands: "手部",
            pose: "身体姿态",
          }[name],
        });
        try {
          const loaded = await initializeModel(async () =>
            disposed ? null : factories[name](),
          );
          if (!loaded) return required;
          if (disposed) {
            loaded.close();
            return required;
          }
          Object.assign(models, { [name]: loaded });
        } catch (error) {
          failures[name] = String(error);
          if (name === "face")
            reportFace({ stage: "脸部模型启动失败", error: String(error) });
          if (name === "hands")
            reportHand({ stage: "手部模型启动失败", error: String(error) });
        }
      }
    }
    return required;
  }
  async function handle(data: any) {
    if (disposed) {
      data.image?.close();
      return;
    }
    if (data.type === "init") {
      try {
        try {const probe=createVisionCanvas(backend);const gl=probe.getContext('webgl2') as WebGL2RenderingContext|null;gl?.getExtension('WEBGL_lose_context')?.loseContext();emit({type:'runtime-capabilities',data:{backend,usable:true,offscreen:typeof OffscreenCanvas!=='undefined'}});}catch(error){emit({type:'runtime-capabilities',data:{backend,usable:false,reason:String(error)}});return;}
        vision = await FilesetResolver.forVisionTasks(data.wasmBase);
        faceSource =
          data.faceModelUrl ??
          new URL("models/face_landmarker.task", globalThis.location.href).href;
        handSource =
          data.handModelUrl ?? new URL("hand_landmarker.task", faceSource).href;
        reportFace({ source: faceSource, stage: "WASM 路径就绪" });
        reportHand({ source: handSource, stage: "WASM 路径就绪" });
        emit({ type: "ready" });
      } catch (error) {
        emit({ type: "error", message: String(error) });
      }
      return;
    }
    if (data.type !== "frame") return;
    const image: ImageBitmap = data.image;
  const processingStarted=performance.now();
    framesReceived++;
    try {
      const settings: Settings = data.settings;
      reportFace({ mode: faceVideoEnabled(settings) ? "VIDEO" : "IMAGE" });
      if (
        data.epoch !== lastEpoch ||
        data.captured - lastCaptured > settings.resultMaxAgeMs ||
        data.captured <= lastCaptured
      ) {
        recentFace = undefined;
        lastVessel = undefined;
      }
      lastEpoch = data.epoch;
      lastCaptured = data.captured;
    const required = await ensureModels(settings);
    const modelLoadMs=performance.now()-processingStarted;
      if (disposed) return;
      const errors: string[] = [];
      function detect<K extends keyof Models, T>(
        name: K,
        action: (model: Models[K]) => T,
      ): T | null {
        const model = models[name];
        if (!required[name] || !model || failures[name]) return null;
        try {
          return action(model);
        } catch (error) {
          failures[name] = String(error);
          errors.push(`${name}: ${String(error)}`);
          return null;
        }
      }
      const detected = detect("objects", (m) => m.detect(image).detections);
      const faceStart = performance.now();
      const face = detect("face", (m) => {
        reportFace({ stage: "正在执行脸部推理", error: undefined });
        if (faceVideo) {
          lastVideoTimestamp = nextVideoTimestamp(
            data.captured,
            lastVideoTimestamp,
          );
          return m.detectForVideo(image, lastVideoTimestamp).faceLandmarks;
        }
        return m.detect(image).faceLandmarks;
      });
      if (required.face)
        reportFace({
          stage: face === null ? "脸部输出不可用" : "已收到脸部推理结果",
          faces: face?.length,
          points: face?.[0]?.length ?? 0,
          inferenceMs: Math.round(performance.now() - faceStart),
          timestampMs: faceVideo ? lastVideoTimestamp : data.captured,
          ...(failures.face ? { error: failures.face } : {}),
        });
      const handStart = performance.now();
      const handResult = detect("hands", (m) => {
        lastHandTimestamp = nextVideoTimestamp(
          data.captured,
          lastHandTimestamp,
        );
        reportHand({ stage: "正在执行手部推理", error: undefined });
        return m.detectForVideo(image, lastHandTimestamp);
      });
      const hand = handResult?.landmarks ?? null;
      reportHand(
        required.hands
          ? {
              stage: handResult ? "已收到手部推理结果" : "手部输出不可用",
              hands: hand?.length,
              points: hand?.[0]?.length ?? 0,
              sides: handResult?.handedness.map(
                (side) => side[0]?.categoryName ?? "Unknown",
              ),
              inferenceMs: Math.round(performance.now() - handStart),
              timestampMs: lastHandTimestamp,
              ...(failures.hands ? { error: failures.hands } : {}),
            }
          : {
              stage: settings.faceVerification
                ? "单脸验证暂停手部；退出验证可同时显示"
                : "手部模型未启用",
              hands: undefined,
              points: undefined,
              sides: undefined,
            },
      );
      const pose = detect("pose", (m) => m.detect(image).landmarks);
      const people = detected
        ? detected.filter((d) => d.categories[0].categoryName === "person")
            .length
        : null;
      const measured =
        !settings.faceVerification && (settings.ratio || settings.overlap)
          ? measureOcclusion({
              faces: face,
              hands: hand,
              people,
              captured: data.captured,
              faceHoldMs: settings.faceHoldMs,
              padding: settings.range,
              recent: recentFace,
            })
          : {
              value: unknownOcclusion(
                settings.faceVerification
                  ? "单脸验证模式，其他模型与行为检测已暂停"
                  : "实时比例与重叠事件均未启用",
              ),
              recent: undefined,
            };
      recentFace = measured.recent;
      const single = people === 1 && face?.length === 1;
      const f = single ? face![0] : undefined;
      const find = (names: string[]) =>
        (detected ?? [])
          .filter((d) => names.includes(d.categories[0].categoryName))
          .map((d) => d.boundingBox!)
          .filter(Boolean);
      const center = (b: ReturnType<typeof find>[number]) => ({
        x: (b.originX + b.width / 2) / image.width,
        y: (b.originY + b.height / 2) / image.height,
      });
      const vessels = find(["cup", "bottle"]),
        phones = find(["cell phone"]);
      const v = vessels.length === 1 ? center(vessels[0]) : undefined;
      const continuous =
        v &&
        lastVessel &&
        Math.hypot(v.x - lastVessel.x, v.y - lastVessel.y) < 0.25;
      const mouth = f?.[13],
        faceWidth = f
          ? Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x))
          : 0;
      const evidence: Evidence = {
        people,
        noface:
          people !== null && people > 0 && face !== null
            ? face.length === 0
            : null,
        overlap: overlapEvent(measured.value, settings.overlapThreshold),
        phone:
          f && detected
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
              Math.max(0.1, faceWidth * 0.7)
            : null,
        vessel: !!v && !!continuous,
      };
      lastVessel = v;
      const diagnostics: Diagnostics = {
        counts: {
          people,
          faces: face?.length ?? null,
          hands: hand?.length ?? null,
          poses: pose?.length ?? null,
        },
        models: {
          objects: !required.objects
            ? "off"
            : failures.objects
              ? "error"
              : "ready",
          face: !required.face ? "off" : failures.face ? "error" : "ready",
          hands: !required.hands ? "off" : failures.hands ? "error" : "ready",
          pose: !required.pose ? "off" : failures.pose ? "error" : "ready",
        },
        errors: [
          ...Object.entries(failures)
            .filter(([name]) => required[name as keyof Models])
            .map(([name, error]) => `${name}: ${error}`),
          ...errors,
        ],
      };
      const observation: ObservationV1 = {
        schema: "posepulse.observation",
        version: 1,
        coordinates: "normalized-unmirrored-top-left",
        validForMs: settings.resultMaxAgeMs,
        frame: {
          capturedAtMs: data.captured,
          timeOriginMs: data.timeOriginMs,
          width: image.width,
          height: image.height,
          hiddenAtCapture: !!data.hiddenAtCapture,
          epoch: data.epoch,
        },
        models: {
          objects: field(
            detected?.map((d) => ({
              label: d.categories[0].categoryName,
              score: d.categories[0].score,
              box: {
                x: (d.boundingBox?.originX ?? 0) / image.width,
                y: (d.boundingBox?.originY ?? 0) / image.height,
                width: (d.boundingBox?.width ?? 0) / image.width,
                height: (d.boundingBox?.height ?? 0) / image.height,
              },
            })) ?? null,
            diagnostics.models.objects,
            failures.objects,
          ),
          face: field(
            face?.map((points) => points.map(({ x, y, z }) => ({ x, y, z }))) ??
              null,
            diagnostics.models.face,
            failures.face,
          ),
          hands: field(
            hand?.map((points, i): ObservedHand => {
              const h = handResult?.handedness[i]?.[0];
              return {
                landmarks: points.map(({ x, y, z }) => ({ x, y, z })),
                side:
                  h?.categoryName === "Left"
                    ? "Left"
                    : h?.categoryName === "Right"
                      ? "Right"
                      : "Unknown",
                score: h?.score ?? 0,
              };
            }) ?? null,
            diagnostics.models.hands,
            failures.hands,
          ),
          pose: field(pose, diagnostics.models.pose, failures.pose),
        },
        evidence,
        occlusion: measured.value,
      };
      emit({
        type: "result",
        observation,
      timing:{processingMs:performance.now()-processingStarted,modelLoadMs,bitmapMs:data.bitmapMs??0,videoWidth:data.videoWidth??0,videoHeight:data.videoHeight??0},
      });
    } catch (error) {
      emit({ type: "error", message: String(error) });
    } finally {
      image.close();
    }
  }
  return {
    handle,
    close: () => {
      disposed = true;
      for (const model of Object.values(models)) model?.close();
    },
  };
}
