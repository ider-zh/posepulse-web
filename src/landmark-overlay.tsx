import {
  FaceLandmarker,
  PoseLandmarker,
  HandLandmarker,
} from "@mediapipe/tasks-vision";
import { handLabel, type ObservedHand } from "./observation";
export type Point = { x: number; y: number; visibility?: number };
export type OverlayData = {
  width: number;
  height: number;
  face: Point[][];
  pose: Point[][];
  hands?: ObservedHand[];
};
const noseIndices = new Set([
  1, 2, 4, 5, 6, 19, 94, 97, 98, 168, 195, 197, 326, 327,
]);
const faceFeatures = [
  ["oval", FaceLandmarker.FACE_LANDMARKS_FACE_OVAL],
  [
    "eyes",
    [
      ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
      ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
    ],
  ],
  [
    "irises",
    [
      ...FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
      ...FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
    ],
  ],
  [
    "eyebrows",
    [
      ...FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
      ...FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
    ],
  ],
  ["lips", FaceLandmarker.FACE_LANDMARKS_LIPS],
  [
    "nose",
    FaceLandmarker.FACE_LANDMARKS_TESSELATION.filter(
      (c) => noseIndices.has(c.start) && noseIndices.has(c.end),
    ),
  ],
] as const;
const finite = (p: Point | undefined): p is Point =>
  !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
export function LandmarkOverlay({
  data,
  face,
  pose,
  mesh = true,
  hands = false,
}: {
  data: OverlayData | null;
  face: boolean;
  pose: boolean;
  mesh?: boolean;
  hands?: boolean;
}) {
  if (!data) return null;
  const path = (
    points: Point[],
    edges: readonly { start: number; end: number }[],
    body = false,
  ) =>
    edges
      .filter(
        (c) =>
          finite(points[c.start]) &&
          finite(points[c.end]) &&
          (!body ||
            ((points[c.start].visibility ?? 1) >= 0.5 &&
              (points[c.end].visibility ?? 1) >= 0.5)),
      )
      .map(
        (c) =>
          `M${points[c.start].x * data.width},${points[c.start].y * data.height}L${points[c.end].x * data.width},${points[c.end].y * data.height}`,
      )
      .join("");
  return (
    <svg
      className="landmark-overlay"
      viewBox={`0 0 ${data.width} ${data.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-label="实时关键点叠加"
      role="img"
    >
      {face &&
        data.face.map((points, i) => (
          <g key={`face-${i}`} fill="#81e5cd">
            {mesh && (
              <path
                data-feature="mesh"
                d={path(points, FaceLandmarker.FACE_LANDMARKS_TESSELATION)}
                fill="none"
                stroke="#81e5cd"
                strokeOpacity={0.45}
                strokeWidth={0.6}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {faceFeatures.map(([name, edges]) => (
              <path
                key={name}
                data-feature={name}
                d={path(points, edges)}
                fill="none"
                stroke={name === "irises" ? "#ffffff" : "#81e5cd"}
                strokeWidth={name === "irises" ? 1.7 : 1.25}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {/* MediaPipe face visibility is unset and decoded as zero; only pose visibility is a confidence gate. */}
            {points.filter(finite).map((p, j) => (
              <circle
                key={j}
                cx={p.x * data.width}
                cy={p.y * data.height}
                r={mesh ? 0.9 : 1.3}
              />
            ))}
          </g>
        ))}
      {pose &&
        data.pose.map((points, i) => (
          <g key={`pose-${i}`} fill="#f5c96a" stroke="#f5c96a" strokeWidth={2}>
            <path
              d={path(points, PoseLandmarker.POSE_CONNECTIONS, true)}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            {points
              .filter((p) => finite(p) && (p.visibility ?? 1) >= 0.5)
              .map((p, j) => (
                <circle
                  key={j}
                  cx={p.x * data.width}
                  cy={p.y * data.height}
                  r={3}
                />
              ))}
          </g>
        ))}
      {hands &&
        data.hands?.map((hand, i) => (
          <g
            key={`hand-${i}`}
            fill="#98b7ff"
            stroke="#98b7ff"
            strokeWidth={1.7}
          >
            <path
              data-feature="hand"
              d={path(hand.landmarks, HandLandmarker.HAND_CONNECTIONS)}
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            {hand.landmarks.filter(finite).map((p, j) => (
              <circle
                key={j}
                cx={p.x * data.width}
                cy={p.y * data.height}
                r={3.2}
                stroke="#07131b" strokeWidth={0.7} vectorEffect="non-scaling-stroke"
              />
            ))}
            {finite(hand.landmarks[0]) && (
              <g
                transform={`translate(${hand.landmarks[0].x * data.width} ${hand.landmarks[0].y * data.height - 14}) scale(-1 1)`}
              >
                <text
                  fill="#dbe7ff"
                  stroke="#0c141b"
                  strokeWidth={2.5}
                  paintOrder="stroke"
                  textAnchor="middle"
                  fontSize={13}
                >
                  {handLabel(hand.side)}
                </text>
              </g>
            )}
          </g>
        ))}
    </svg>
  );
}
