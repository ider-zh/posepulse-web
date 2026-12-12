import { describe, expect, it } from "vitest";
import {
  field,
  analysisFromObservation,
  overlaysFromObservation,
  FACE_POINTS,
  HAND_NAMES,
  POSE_NAMES,
  type ObservationV1,
} from "./observation";
import { defaults } from "./engine";
import { unknownOcclusion } from "./occlusion";
import { FrameClock } from "./media-frames";
const observation: ObservationV1 = {
  schema: "posepulse.observation",
  version: 1,
  coordinates: "normalized-unmirrored-top-left",
  frame: {
    capturedAtMs: 1000,
    timeOriginMs: 0,
    width: 640,
    height: 480,
    hiddenAtCapture: true,
    epoch: 1,
  },
  validForMs: 1800,
  models: {
    objects: field([], "ready"),
    face: field([], "ready"),
    hands: field([], "off"),
    pose: field([], "error", "fixture failure"),
  },
  evidence: {
    people: 0,
    noface: null,
    overlap: null,
    phone: null,
    drinkNear: null,
    vessel: false,
  },
  occlusion: unknownOcclusion("no face"),
};
describe("versioned local observation contract", () => {
  it("distinguishes observed zero, unobserved and failed outputs", () => {
    expect(observation.models.face).toEqual({ status: "observed", value: [] });
    expect(observation.models.hands).toEqual({
      status: "unobserved",
      value: null,
    });
    const a = analysisFromObservation(observation);
    expect(a.diagnostics.counts.faces).toBe(0);
    expect(a.diagnostics.counts.hands).toBeNull();
    expect(a.diagnostics.models.pose).toBe("error");
  });
  it("rejects expired or future overlays while retaining standard normalized dimensions", () => {
    expect(overlaysFromObservation(observation, defaults, 2801)).toBeNull();
    expect(overlaysFromObservation(observation, defaults, 999)).toBeNull();
    expect(overlaysFromObservation(observation, defaults, 1100)?.width).toBe(
      640,
    );
  });
  it("provides stable names for face features, all body joints and finger chains", () => {
    expect(FACE_POINTS.noseTip).toBe(1);
    expect(FACE_POINTS.leftIrisCenter).toBe(468);
    expect(POSE_NAMES).toHaveLength(33);
    expect(POSE_NAMES[11]).toBe("left_shoulder");
    expect(HAND_NAMES).toHaveLength(21);
    expect(HAND_NAMES[8]).toBe("index_tip");
  });
});
describe("camera frame freshness clock", () => {
  it("accepts fresh timestamped hidden frames and rejects duplicates", () => {
    const clock = new FrameClock();
    expect(clock.capture(1000000, 100, 1800)).toBe(100);
    expect(clock.capture(1100000, 200, 1800)).toBe(200);
    expect(clock.capture(1100000, 300, 1800)).toBeNull();
  });
  it("rejects a first queued frame after suspension and only recovers on new frames", () => {
    const clock = new FrameClock();
    clock.capture(0, 0, 1800);
    expect(clock.capture(100000, 4000, 1800)).toBeNull();
    expect(clock.capture(200000, 4100, 1800)).toBe(4100);
  });
});
