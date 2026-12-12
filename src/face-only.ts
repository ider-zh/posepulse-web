import { field, type Landmark, type ObservationV1 } from "./observation";
import { unknownOcclusion } from "./occlusion";
export function faceOnlyObservation(
  data: {
    captured: number;
    timeOriginMs: number;
    epoch: number;
    hiddenAtCapture: boolean;
  },
  width: number,
  height: number,
  validForMs: number,
  points: Landmark[][] | null,
  error?: string,
): ObservationV1 {
  return {
    schema: "posepulse.observation",
    version: 1,
    coordinates: "normalized-unmirrored-top-left",
    validForMs,
    frame: {
      capturedAtMs: data.captured,
      timeOriginMs: data.timeOriginMs,
      width,
      height,
      epoch: data.epoch,
      hiddenAtCapture: data.hiddenAtCapture,
    },
    models: {
      objects: field([], "off"),
      hands: field([], "off"),
      pose: field([], "off"),
      face: field(
        points?.map((list) => list.map(({ x, y, z }) => ({ x, y, z }))) ?? null,
        error ? "error" : "ready",
        error,
      ),
    },
    evidence: {
      people: null,
      noface: null,
      overlap: null,
      phone: null,
      drinkNear: null,
      vessel: false,
    },
    occlusion: unknownOcclusion("单脸验证模式，其他模型与行为检测已暂停"),
  };
}
