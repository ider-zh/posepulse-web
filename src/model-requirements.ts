import type { Settings } from "./engine";
export const faceVideoEnabled = (s: Settings) =>
  s.faceVerification || !s.multiFace;
export const enableFaceAndHands = (s: Settings): Settings => ({
  ...s,
  faceVerification: false,
  faceOverlay: true,
  faceMesh: true,
  handsOverlay: true,
  multiFace: false,
});
export function modelRequirements(s: Settings) {
  if (s.faceVerification)
    return { objects: false, face: true, hands: false, pose: false };
  return {
    objects: s.count || s.empty || (s.noface && s.empty) || s.phone || s.drink,
    face:
      s.ratio ||
      s.overlap ||
      s.faceOverlay ||
      (s.noface && s.empty) ||
      s.phone ||
      s.drink,
    hands: s.ratio || s.overlap || s.handsOverlay || s.gestureRecognition,
    pose: s.poseOverlay,
  };
}
