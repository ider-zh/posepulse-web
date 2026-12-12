import type { ObservationV1, ObservedHand } from './observation';
import type { PulseEvent } from './engine';
export const gestureLabels = {thumbs_up:'点赞',finger_heart:'单手比心',two_hand_heart:'双手比心',open_palm:'张开手掌',closed_fist:'握拳',peace:'V 字手势',pointing_up:'食指向上'} as const;
export type Gesture = keyof typeof gestureLabels;
type Point={x:number;y:number};
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
function angle(a:Point,b:Point,c:Point){const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/(Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y)||1))))*180/Math.PI;}
function geometry(hand:ObservedHand,w:number,h:number){
 if(hand.score<.5||hand.landmarks.length!==21||hand.landmarks.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<-.1||p.x>1.1||p.y<-.1||p.y>1.1))return null;
 const p=hand.landmarks.map(p=>({x:p.x*w,y:p.y*h}));const scale=(distance(p[0],p[9])+distance(p[5],p[17]))/2;
 if(scale<8)return null;
 const curled=(base:number)=>angle(p[base],p[base+1],p[base+3])<140&&distance(p[base+3],p[0])<distance(p[base+1],p[0])*1.05;
 const extended=(base:number)=>angle(p[base],p[base+1],p[base+3])>160&&distance(p[base+3],p[0])>distance(p[base+1],p[0])*1.18;
 return {p,scale,curled,extended};
}
/** Pixel-space geometry is aspect-correct and invariant to preview horizontal mirroring. Heuristics, not a trained gesture classifier. */
export function gestureCandidate(hands:ObservedHand[],width:number,height:number):Gesture|null{
 const gs=hands.map(h=>geometry(h,width,height)).filter(g=>g!==null);
 for(let i=0;i<gs.length;i++)for(let j=i+1;j<gs.length;j++){
  const a=gs[i],b=gs[j],s=(a.scale+b.scale)/2;
  if(distance(a.p[8],b.p[8])<s*.7&&distance(a.p[4],b.p[4])<s*.7&&distance(a.p[0],b.p[0])>s*1.2&&
   (a.p[4].y+b.p[4].y-a.p[8].y-b.p[8].y)/2>s*.25&&
   [a,b].every(g=>distance(g.p[8],g.p[4])>s*.5&&distance(g.p[8],g.p[4])<s*2.4&&g.p[8].y<g.p[0].y-s*.25))return 'two_hand_heart';
 }
 for(const g of gs){const {p,scale:s,curled}=g;
  if([9,13,17].every(curled)&&distance(p[4],p[8])<s*.38&&angle(p[5],p[6],p[8])<155&&p[8].y<p[5].y-s*.12&&p[8].y<p[0].y-s*.35)return 'finger_heart';
 }
 for(const g of gs){const {p,scale:s,curled}=g;
  if([5,9,13,17].every(curled)&&angle(p[2],p[3],p[4])>150&&p[4].y<Math.min(p[2].y,p[5].y)-s*.45&&distance(p[4],p[2])>s*.6&&Math.abs(p[4].x-p[2].x)<s*.8)return 'thumbs_up';
 }
 for(const {p,scale:s,curled,extended} of gs){
  if(extended(5)&&extended(9)&&curled(13)&&curled(17)&&distance(p[8],p[12])>s*.45&&p[8].y<p[5].y-s*.6&&p[12].y<p[9].y-s*.6&&distance(p[4],p[8])>s*.55)return 'peace';
 }
 for(const {p,scale:s,curled,extended} of gs){
  if(extended(5)&&[9,13,17].every(curled)&&p[8].y<p[5].y-s*.7&&Math.abs(p[8].x-p[5].x)<s*.85&&distance(p[4],p[8])>s*.6)return 'pointing_up';
 }
 for(const {p,scale:s,extended} of gs){
  if([5,9,13,17].every(extended)&&distance(p[4],p[5])>s*.45&&distance(p[4],p[8])>s*.65)return 'open_palm';
 }
 for(const {p,scale:s,curled} of gs){
  if([5,9,13,17].every(curled)&&distance(p[4],p[5])<s*.8&&distance(p[4],p[0])<s*1.3)return 'closed_fist';
 }
 return null;
}
export class GestureEpisodes{
 private pending:Gesture|null=null;private since=0;private last:number|null=null;private active:Gesture|null=null;private off:number|null=null;private serial=0;
 snapshot(){return {candidate:this.pending,confirmed:this.active,releasing:this.off!==null,progress:this.pending&&this.last!==null?Math.min(1,(this.last-this.since)/700):0};}
 reset(){this.pending=null;this.last=null;this.active=null;this.off=null;}
 update(o:ObservationV1,enabled:boolean,now:number):PulseEvent[]{
  const t=o.frame.capturedAtMs,age=now-t;
  if(!enabled||age<0||age>o.validForMs||o.models.hands.status!=='observed'||!o.models.hands.value){this.reset();return [];}
  if(this.last!==null&&t<=this.last)return [];
  if(this.last!==null&&t-this.last>o.validForMs)this.reset();
  this.last=t;const candidate=gestureCandidate(o.models.hands.value,o.frame.width,o.frame.height);
  if(this.active){if(candidate===this.active){this.off=null;return [];}this.off??=t;if(t-this.off<600)return [];this.active=null;this.pending=null;this.off=null;}
  if(!candidate){this.pending=null;return [];}
  if(this.pending!==candidate){this.pending=candidate;this.since=t;return [];}
  if(t-this.since<700)return [];
  this.active=candidate;this.pending=null;
  return [{id:`gesture-${o.frame.timeOriginMs}-${t}-${++this.serial}`,kind:candidate,at:Date.now()-age,message:`${gestureLabels[candidate]}（手部几何估计）`}];
 }
}
