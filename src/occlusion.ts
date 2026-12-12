export type Point = { x: number; y: number; visibility?: number };
export type Occlusion = {
  percent: number | null;
  reason: string;
  faceSource: "current" | "recent" | "none";
  faceAgeMs: number | null;
};
export type RecentFace = { points: Point[]; captured: number };
export type ModelState = "off" | "ready" | "error";
export type Diagnostics = {
  counts: {
    people: number | null;
    faces: number | null;
    hands: number | null;
    poses: number | null;
  };
  models: Record<"objects" | "face" | "hands" | "pose", ModelState>;
  errors: string[];
};
export type Analysis = { occlusion: Occlusion; diagnostics: Diagnostics };
export const unknownOcclusion = (reason: string): Occlusion => ({
  percent: null,
  reason,
  faceSource: "none",
  faceAgeMs: null,
});
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function hull(points: Point[]): Point[] {
  const sorted = points
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({
      x: Math.min(1, Math.max(0, p.x)),
      y: Math.min(1, Math.max(0, p.y)),
    }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const lower: Point[] = [],
    upper: Point[] = [];
  for (const p of sorted) {
    while (lower.length > 1 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0)
      lower.pop();
    lower.push(p);
  }
  for (const p of [...sorted].reverse()) {
    while (upper.length > 1 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0)
      upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
function inside(p: Point, polygon: Point[]) {
  if (polygon.length < 3) return false;
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      hit = !hit;
  }
  return hit;
}
// Sample the union of hand convex hulls inside the visible face hull. Never sum overlapping hands twice.
export function areaPercentage(
  face: Point[],
  hands: Point[][],
  padding: number,
): number | null {
  if (hands.some((points) => hull(points).length < 3)) return null;
  const faceHull = hull(face);
  if (faceHull.length < 3) return null;
  const left = Math.min(...faceHull.map((p) => p.x)),
    right = Math.max(...faceHull.map((p) => p.x));
  const top = Math.min(...faceHull.map((p) => p.y)),
    bottom = Math.max(...faceHull.map((p) => p.y));
  if (right - left < 0.005 || bottom - top < 0.005) return null;
  const handHulls = hands.map((points) => {
    const h = hull(points);
    if (!h.length) return h;
    const c = {
      x: h.reduce((sum, p) => sum + p.x, 0) / h.length,
      y: h.reduce((sum, p) => sum + p.y, 0) / h.length,
    };
    return h.map((p) => {
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      const scale = d ? 1 + ((right - left) * padding) / d : 1;
      return { x: c.x + (p.x - c.x) * scale, y: c.y + (p.y - c.y) * scale };
    });
  });
  let faceSamples = 0,
    covered = 0;
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 48; x++) {
      const p = {
        x: left + ((x + 0.5) / 48) * (right - left),
        y: top + ((y + 0.5) / 48) * (bottom - top),
      };
      if (inside(p, faceHull)) {
        faceSamples++;
        if (handHulls.some((h) => inside(p, h))) covered++;
      }
    }
  return faceSamples ? Math.round((covered / faceSamples) * 1000) / 10 : null;
}
export function measureOcclusion(input: {
  faces: Point[][] | null;
  hands: Point[][] | null;
  people: number | null;
  captured: number;
  faceHoldMs: number;
  padding: number;
  recent?: RecentFace;
}): { value: Occlusion; recent?: RecentFace } {
  const { faces, hands, people, captured, faceHoldMs, padding } = input;
  if (!faces || !hands)
    return { value: unknownOcclusion("脸部或手部模型未启用 / 不可用") };
  if (faces.length > 1 || (people !== null && people > 1))
    return { value: unknownOcclusion("多人场景，无法可靠关联手与脸") };
  let recent =
    faces.length === 1 ? { points: faces[0], captured } : input.recent;
  const age = recent ? captured - recent.captured : Infinity;
  if (age < 0 || age > faceHoldMs) recent = undefined;
  const current = faces.length === 1;
  // A held face supports brief hand occlusion only; it does not assert a face remains after tracking loss.
  if (!current && (!recent || hands.length === 0))
    return {
      value: unknownOcclusion(
        input.recent
          ? "脸部跟踪丢失或参考轮廓已过期"
          : "未检测到脸，等待有效脸部轮廓",
      ),
      recent,
    };
  if (!recent) return { value: unknownOcclusion("没有有效脸部轮廓") };
  const percent = areaPercentage(recent.points, hands, padding);
  if (percent === null)
    return { value: unknownOcclusion("脸部或手部轮廓无效 / 太小") };
  return {
    value: {
      percent,
      reason: current
        ? hands.length
          ? "同帧手部投影覆盖脸部的近似面积"
          : "同帧有效脸部，未检测到手（0%）"
        : `使用 ${Math.round(age)}ms 前脸部轮廓的短时估计`,
      faceSource: current ? "current" : "recent",
      faceAgeMs: current ? 0 : age,
    },
    recent,
  };
}
export function overlapEvent(
  value: Occlusion,
  threshold: number,
): boolean | null {
  return value.percent === null ? null : value.percent >= threshold;
}
