import {Button} from './components/ui/button';
import type {FaceStage} from './face-runtime';
import type {HandStage} from './hand-runtime';
import type {HandHealth} from './hand-health';
import type {CaptureDiagnostics} from './media-frames';
type Props={stage:FaceStage|null;handStage:HandStage|null;handStatus:HandHealth|null;capture:CaptureDiagnostics;age:number;reason:string;status:string;retry:()=>void;multiFace:boolean;onMultiFace:(value:boolean)=>void;onCombined:()=>void;runtime:{backend:string;reason:string;fallbacks:number;build:string}};
export function FaceVerificationPanel({stage,handStage,handStatus:hand,capture,age,reason,status,retry,multiFace,onMultiFace,onCombined,runtime}:Props){
 return <section className="face-verification" aria-label="自动检测运行状态" data-testid="runtime-status" data-backend={runtime.backend} data-build={runtime.build}>
  <div className="hand-load-status" aria-label="手部实时状态" data-testid="hand-status" data-hands={hand?.hands??'unknown'} data-rendered={hand?.renderedHands??0} data-valid={hand?.valid??false} data-age={hand?.ageMs??0}>
    <strong>手部：{hand?.hands??'未知'} 只 · 点 {hand?.points.length?hand.points.join(' / '):'未知'} · 绘制 {hand?.renderedHands??0} 只</strong><p>{hand?.reason??handStage?.stage??'等待启用与新帧'}{hand?` · 年龄 ${hand.ageMs}ms`:''}</p>
  </div>
  <p className="tiny">自动运行：{runtime.backend==='worker'?'Worker':'主线程兼容'} · {capture.source==='track-processor'?'轨道 VideoFrame':'视频帧回调'} · {runtime.build}<br/>{runtime.reason}</p>
  <Button variant="outline" onClick={onCombined}>显示脸部与双手</Button>
  <label className="face-display-options">脸部跟踪 <select aria-label="普通脸部跟踪" value={multiFace?'multiple':'single'} onChange={e=>onMultiFace(e.target.value==='multiple')}><option value="single">单脸连续跟踪（推荐）</option><option value="multiple">多脸检测（最多4张脸）</option></select></label>
  <details><summary>加载与帧诊断</summary><div className="face-load-status">
   <p>输入 {hand?`${hand.width}×${hand.height}`:'未知'} / 视频 {hand?`${hand.videoWidth}×${hand.videoHeight}`:'未知'} · 未镜像归一化坐标 / 镜像预览 · 接收时年龄 {age}ms<br/>{reason}</p>
   <p>脸：{stage?.stage??'等待'} · {stage?.mode??'VIDEO'} · {stage?.faces??'未知'} 张 / {stage?.points??'未知'} 点 · {stage?.inferenceMs??'—'}ms<br/>源：{stage?.source??'同源模型'}<br/>{stage?.bytes??'—'} 字节 / {stage?.mime??'待校验'}</p>
   {stage?.error&&<p role="alert">{stage.error}</p>}
   <p>手：{handStage?.stage??'等待'} · VIDEO · 容量 {handStage?.capacity??'待配置'} · 已收 {handStage?.framesReceived??0} 帧 · {handStage?.hands??'未知'} 只 / 每手 {handStage?.points??'未知'} 点 · {handStage?.inferenceMs??'—'}ms<br/>源：{handStage?.source??'同源模型'}<br/>{handStage?.bytes??'—'} 字节 / {handStage?.mime??'待校验'} · 侧别 {handStage?.sides?.join(' / ')||'未知'}</p>
   {handStage?.error&&<p role="alert">{handStage.error}</p>}
   <p>采集位图 {hand?.bitmapMs??'—'}ms · 处理 {hand?.processingMs??'—'}ms（含模型准备 {hand?.modelLoadMs??'—'}ms）· 传输/排队估计 {hand?.queueMs??'—'}ms<br/>画面内手点 {hand?.inFramePoints.join(' / ')||'未知'} · 后台有效结果 {capture.hiddenResults} · 丢弃帧 {capture.droppedFrames}<br/>{capture.note}</p>
   <Button variant="outline" disabled={status==='idle'} onClick={retry}>重试推理（保留摄像头）</Button>
  </div></details>
 </section>;
}
