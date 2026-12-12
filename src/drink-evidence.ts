import type { Point } from './occlusion';
export type VesselBox = { x: number; y: number; width: number; height: number };
export type DrinkInfo = { reason: string; candidates: string[]; faces: number | null; hands: number | null; personSource: string; distancePx: number | null; thresholdPx: number | null; held: boolean; near: boolean | null; mouthSource: string; frameGapMs?: number; processingMs?: number };
export const isDrinkContainer = (label:string,score:number) => ['cup','bottle','wine glass'].includes(label)&&score>=.25;
const distance = (p: Point, b: VesselBox, width=640,height=480) => Math.hypot(
  Math.max(b.x - p.x, 0, p.x - b.x - b.width)*width,
  Math.max(b.y - p.y, 0, p.y - b.y - b.height)*height,
);
// Use the container edge rather than its centre: tall bottles otherwise never reach the mouth.
export function drinkEvidence(people: number | null, faces: Point[][] | null, hands: Point[][] | null, vessels: VesselBox[],width=640,height=480) {
  const unknown = { drinkNear: null, vessel: false, drinkHeld: false, drinkPerson: false, drinkDistancePx:null as number|null,drinkThresholdPx:null as number|null };
  if (people === null || people > 1 || faces?.length !== 1 || vessels.length !== 1 || !hands) return unknown;
  const face = faces[0], mouth = face[13], box = vessels[0];
  if (!mouth || ![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0) return unknown;
  const faceWidth = (Math.max(...face.map(p => p.x)) - Math.min(...face.map(p => p.x)))*width;
  const lips=[13,14,61,291].map(i=>face[i]).filter((p):p is Point=>!!p&&Math.abs(p.y-mouth.y)*height<faceWidth*.3);
  const gap=Math.min(...lips.map(p=>distance(p,box,width,height))),threshold=Math.max(8,faceWidth*.20);
  const held = hands.some(hand => hand.some(p => distance(p, box,width,height) < Math.max(12, faceWidth * .40)));
  const near = gap <= threshold;
  return { vessel: true, drinkHeld: held, drinkNear: held ? near : null, drinkPerson: true,drinkDistancePx:gap,drinkThresholdPx:threshold };
}
export class DrinkTracker {
  private heldAt = -Infinity;
  private box: VesselBox | null = null;
  private face: {points:Point[];at:number}|null=null;
  reset() { this.heldAt = -Infinity; this.box = null; this.face=null; }
  update(people: number | null, faces: Point[][] | null, hands: Point[][] | null, vessels: VesselBox[], captured: number, candidates: string[] = [],width=640,height=480) {
    if(faces?.length===1)this.face={points:faces[0],at:captured};
    const heldFace=faces?.length===0&&people===1&&this.face&&captured>=this.face.at&&captured-this.face.at<=1100;
    const effectiveFaces=heldFace?[this.face!.points]:faces;
    const result = drinkEvidence(people, effectiveFaces, hands, vessels,width,height);
    let reason = !vessels.length ? '无有效容器：杯、瓶或酒杯分数需至少 0.25' : vessels.length > 1 ? '多个容器，无法关联' : faces?.length !== 1 ? '缺少单张脸与嘴部线索' : people === null || people > 1 ? '人物关联未知或多人' : !result.drinkHeld ? '缺手部与容器关联' : result.drinkNear ? '手持容器已靠嘴' : '手持容器尚未靠嘴';
    // A recently established grip may disappear behind the bottle near the mouth.
    // This grace requires the same visible container and current mouth, never bare hands alone.
    if (!result.drinkHeld && result.vessel && effectiveFaces?.length === 1 && vessels.length === 1 && this.box && captured >= this.heldAt && captured - this.heldAt <= 1100) {
      const b = vessels[0], drift = Math.hypot(b.x - this.box.x, b.y - this.box.y);
      if (drift < .15 && result.drinkDistancePx !== null && result.drinkThresholdPx !== null && result.drinkDistancePx<=result.drinkThresholdPx) {
        result.drinkHeld = true; result.drinkNear = true; reason = '短时手部遮挡：保留已建立的容器关联';
      }
    } else if (result.drinkHeld) { this.heldAt = captured; this.box = vessels[0]; }
    if(heldFace&&result.vessel)reason=result.drinkNear?'遮唇短时参考：容器已靠近最近嘴部位置':'遮唇短时参考：等待容器靠嘴或脸部恢复';
    return {...result, drinkInfo: {reason, candidates, faces: faces?.length ?? null, hands: hands?.length ?? null, personSource: people === 0 && result.drinkPerson ? '单脸补充人物关联（人数模型为0）' : `人数模型 ${people ?? '未知'}`,distancePx:result.drinkDistancePx,thresholdPx:result.drinkThresholdPx,held:result.drinkHeld,near:result.drinkNear,mouthSource:heldFace?`最近 ${Math.round(captured-this.face!.at)}ms` : faces?.length===1?'当前':'无'} satisfies DrinkInfo};
  }
}
