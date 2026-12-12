import type { Evidence, Settings } from "./engine";
import type { Analysis, ModelState, Occlusion } from "./occlusion";
export type Landmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
};
export type HandSide = "Left" | "Right" | "Unknown";
export type ObservedHand = {
  landmarks: Landmark[];
  side: HandSide;
  score: number;
};
export type ObservedObject = {
  label: string;
  score: number;
  box: { x: number; y: number; width: number; height: number };
};
export type Field<T> = {
  status: "observed" | "unobserved" | "error";
  value: T | null;
  reason?: string;
};
export type ObservationV1 = {
  schema: "posepulse.observation";
  version: 1;
  frame: {
    capturedAtMs: number;
    timeOriginMs: number;
    width: number;
    height: number;
    hiddenAtCapture: boolean;
    epoch: number;
  };
  validForMs: number;
  coordinates: "normalized-unmirrored-top-left";
  models: {
    objects: Field<ObservedObject[]>;
    face: Field<Landmark[][]>;
    hands: Field<ObservedHand[]>;
    pose: Field<Landmark[][]>;
  };
  evidence: Evidence;
  occlusion: Occlusion;
};
export function field<T>(
  value: T | null,
  state: ModelState,
  reason?: string,
): Field<T> {
  return {
    status:
      state === "off" ? "unobserved" : state === "error" ? "error" : "observed",
    value: state === "ready" ? value : null,
    ...(reason ? { reason } : {}),
  };
}
export const FACE_POINTS = {
  noseTip: 1,
  noseBridge: 168,
  leftEyeOuter: 33,
  leftEyeInner: 133,
  rightEyeOuter: 263,
  rightEyeInner: 362,
  leftIrisCenter: 468,
  rightIrisCenter: 473,
  upperLip: 13,
  lowerLip: 14,
  chin: 152,
  forehead: 10,
} as const;
export const POSE_NAMES = [
  "nose",
  "left_eye_inner",
  "left_eye",
  "left_eye_outer",
  "right_eye_inner",
  "right_eye",
  "right_eye_outer",
  "left_ear",
  "right_ear",
  "mouth_left",
  "mouth_right",
  "left_shoulder",
  "right_shoulder",
  "left_elbow",
  "right_elbow",
  "left_wrist",
  "right_wrist",
  "left_pinky",
  "right_pinky",
  "left_index",
  "right_index",
  "left_thumb",
  "right_thumb",
  "left_hip",
  "right_hip",
  "left_knee",
  "right_knee",
  "left_ankle",
  "right_ankle",
  "left_heel",
  "right_heel",
  "left_foot_index",
  "right_foot_index",
] as const;
export const HAND_NAMES = [
  "wrist",
  "thumb_cmc",
  "thumb_mcp",
  "thumb_ip",
  "thumb_tip",
  "index_mcp",
  "index_pip",
  "index_dip",
  "index_tip",
  "middle_mcp",
  "middle_pip",
  "middle_dip",
  "middle_tip",
  "ring_mcp",
  "ring_pip",
  "ring_dip",
  "ring_tip",
  "pinky_mcp",
  "pinky_pip",
  "pinky_dip",
  "pinky_tip",
] as const;
export const handLabel = (side: HandSide) =>
  side === "Left"
    ? "左手（模型）"
    : side === "Right"
      ? "右手（模型）"
      : "手（侧别未知）";
export function analysisFromObservation(o: ObservationV1): Analysis {
  const state = (f: Field<unknown>): ModelState =>
    f.status === "observed" ? "ready" : f.status === "error" ? "error" : "off";
  return {
    occlusion: o.occlusion,
    diagnostics: {
      counts: {
        people:
          o.models.objects.value?.filter((x) => x.label === "person" && x.score >= .45).length ??
          null,
        faces: o.models.face.value?.length ?? null,
        hands: o.models.hands.value?.length ?? null,
        poses: o.models.pose.value?.length ?? null,
      },
      models: {
        objects: state(o.models.objects),
        face: state(o.models.face),
        hands: state(o.models.hands),
        pose: state(o.models.pose),
      },
      errors: Object.entries(o.models)
        .filter(([, f]) => f.status === "error")
        .map(([name, f]) => `${name}: ${f.reason ?? "模型不可用"}`),
    },
  };
}
export function overlaysFromObservation(
  o: ObservationV1,
  s: Settings,
  now: number,
) {
  if (now - o.frame.capturedAtMs > o.validForMs || now < o.frame.capturedAtMs)
    return null;
  return {
    width: o.frame.width,
    height: o.frame.height,
    face:
      s.faceOverlay || s.faceVerification ? (o.models.face.value ?? []) : [],
    pose: s.poseOverlay ? (o.models.pose.value ?? []) : [],
    hands: s.handsOverlay ? (o.models.hands.value ?? []) : [],
  };
}
