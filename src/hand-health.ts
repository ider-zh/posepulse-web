import type {ObservationV1} from './observation';
import type {Settings} from './engine';
export type HandHealth={availability:string;hands:number|null;points:number[];inFramePoints:number[];renderedHands:number;ageMs:number;valid:boolean;reason:string;width:number;height:number;videoWidth:number;videoHeight:number;bitmapMs:number;processingMs:number;modelLoadMs:number;queueMs:number;capturedAt:number};
export function handHealth(o:ObservationV1,s:Settings,now:number,timing:{bitmapMs?:number;processingMs?:number;modelLoadMs?:number;videoWidth?:number;videoHeight?:number}={}):HandHealth {
 const value=o.models.hands.value,ageMs=Math.round(now-o.frame.capturedAtMs),valid=ageMs>=0&&ageMs<=o.validForMs;
 const inFramePoints=value?.map(h=>h.landmarks.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1).length)??[];
 const renderedHands=valid&&s.handsOverlay?inFramePoints.filter(n=>n>0).length:0;
 const reason=o.models.hands.status==='error'?o.models.hands.reason??'手部模型错误':o.models.hands.status!=='observed'?'手部未观察：模型未启用':!valid?`结果过期 ${ageMs}ms / ${o.validForMs}ms，未绘制`:!s.handsOverlay?'手部显示开关关闭':!value?.length?'有效新结果，模型未检出手（0只）':!renderedHands?'关键点不在图像范围内，请检查输入方向':'有效新结果，正在绘制手部骨架';
 return {availability:o.models.hands.status,hands:value?.length??null,points:value?.map(h=>h.landmarks.length)??[],inFramePoints,renderedHands,ageMs,valid,reason,width:o.frame.width,height:o.frame.height,videoWidth:timing.videoWidth??0,videoHeight:timing.videoHeight??0,bitmapMs:Math.round(timing.bitmapMs??0),processingMs:Math.round(timing.processingMs??0),modelLoadMs:Math.round(timing.modelLoadMs??0),queueMs:Math.max(0,Math.round(ageMs-(timing.bitmapMs??0)-(timing.processingMs??0))),capturedAt:o.frame.capturedAtMs};
}
