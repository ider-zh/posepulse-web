import {useReducer} from 'react';
import {Volume2,Hand,Check} from 'lucide-react';
import {Checkbox} from './components/ui/checkbox';
import {Button} from './components/ui/button';
import type {GestureAudio} from './gesture-audio';
import {GestureIllustration} from './gesture-illustration';
import {gestureLabels,type Gesture,type GestureEpisodes} from './gestures';
import {builtinSounds} from './gesture-sounds';
import type {PulseEvent} from './engine';
export const gestureHints:Record<Gesture,string>={thumbs_up:'拇指朝上，其余四指收拢；手掌完整入镜。',finger_heart:'拇指与弯曲食指的指尖靠近，其余三指收拢。',two_hand_heart:'双手食指在上、拇指在下相接，围出心形。',open_palm:'掌心朝向镜头，五指展开，避免侧向手掌。',closed_fist:'四指收进掌心，拇指贴近拳面，避免拇指外伸。',peace:'食指和中指朝上分开呈 V，其余手指收拢。',pointing_up:'只伸直食指朝上，其余三指弯曲，拇指收拢。'};
type Props={showEnableControl?:boolean;enabled:boolean;onEnabled:(value:boolean)=>void;audio:GestureAudio;live?:ReturnType<GestureEpisodes['snapshot']>;event?:PulseEvent|null;reason?:string;notifications?:{enabled:boolean;change:(value:boolean)=>void;request:()=>void;message:string};onHistory?:()=>void;historyCount?:number};
export function GesturePanel({showEnableControl=true,enabled,onEnabled,audio,live,event,reason,notifications,onHistory,historyCount}:Props){
 const [,refresh]=useReducer(n=>n+1,0);
 return <section className="panel gesture-panel p-5 space-y-4" aria-label="手势识别与音效">
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2"><Hand size={18}/> 手势识别与音效</h2>{showEnableControl&&<label className="flex items-center gap-3"><Checkbox checked={enabled} onCheckedChange={v=>onEnabled(v===true)}/> 识别手势（点赞与比心等）</label>}</div>
  <p className="tiny">同一手部模型 · 保持约 0.7 秒确认，松开约 0.6 秒重触发 · 双手比心优先，一次只确认一个手势。二维启发式可能误判，指尖捏合也可能被识别为比心。</p>
  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-700 p-3">
   <label className="flex items-center gap-2"><Checkbox checked={audio.enabled} onCheckedChange={v=>{audio.configure(v===true,audio.volume);refresh();}}/><Volume2 size={16}/> 手势音效</label>
   <label className="flex min-w-0 items-center gap-2"><span className="whitespace-nowrap">音量</span> <input className="min-w-0 w-28" aria-label="手势音量" type="range" min="0" max="1" step="0.05" value={audio.volume} onChange={e=>{audio.configure(audio.enabled,Number(e.target.value));refresh();}}/><span className="whitespace-nowrap">{Math.round(audio.volume*100)}%</span></label>
   <Button variant="outline" onClick={()=>void audio.preview().then(refresh)}>试听并解锁音效</Button>
  </div>
  <p className="tiny" role="status">{audio.status}。Earshot 本地音效；刷新需重新解锁，无麦克风、外部音频或历史补播。</p>
  {notifications&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 p-3">
   <label className="flex items-center gap-2"><Checkbox checked={notifications.enabled} onCheckedChange={v=>notifications.change(v===true)}/> 手势系统通知</label>
   <Button variant="outline" onClick={notifications.request}>授权手势系统通知</Button>
   <p className="tiny w-full">{notifications.enabled?notifications.message:'手势系统通知已关闭；应用内提醒和记录始终保留'} · 仅授权后尝试，识别时不会申请权限；与观察提醒共用 10 秒冷却，不影响日志。</p>
  </div>}
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="tiny" data-testid="gesture-live">{!enabled?'手势识别已关闭':live?.confirmed?`${live.releasing?'松开中':'已确认'}：${gestureLabels[live.confirmed]}`:live?.candidate?`正在确认：${gestureLabels[live.candidate]}`:`等待明确手势 · ${reason??'等待新鲜手部结果'}`}</p>
   {onHistory&&<Button variant="outline" onClick={onHistory}>查看手势记录（{historyCount??0}）</Button>}
  </div>
  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
  {(Object.keys(gestureLabels) as Gesture[]).map(kind=>{const confirmed=enabled&&live?.confirmed===kind,candidate=enabled&&live?.candidate===kind,pulse=enabled&&event?.kind===kind;return <article key={kind} data-gesture={kind} data-confirmed={confirmed} className={`gesture-card rounded-xl border p-3 ${confirmed?'gesture-confirmed':'border-slate-700'}`}>
   <div className="gesture-art"><GestureIllustration kind={kind}/>{pulse&&<span key={event.id} className={`gesture-effect effect-${kind}`} aria-hidden="true">{kind==='thumbs_up'?'＋1':kind==='finger_heart'?'♥':kind==='two_hand_heart'?'♥ ♥':kind==='open_palm'?'◌':kind==='closed_fist'?'◆':kind==='peace'?'✦ ✦':'✧'}</span>}</div>
   <h3 className="flex items-center gap-1 font-medium">{confirmed&&<Check size={15}/>} {gestureLabels[kind]}</h3><p className="tiny min-h-14">{gestureHints[kind]}</p>
   <p className="tiny">{!enabled?'未启用':confirmed?live.releasing?'松开中…':'已确认 · 保持中':candidate?'确认中…':'等待识别'}</p>
   {candidate&&<div role="progressbar" aria-label={`${gestureLabels[kind]}确认进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((live?.progress??0)*100)} className="gesture-progress"><span style={{width:`${(live?.progress??0)*100}%`}}/></div>}
   <label className="tiny block mt-2">{gestureLabels[kind]}音效<select aria-label={`${gestureLabels[kind]}音效`} value={audio.selections[kind]} className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-900 px-2 py-2" onChange={e=>{const operation=audio.select(kind,e.target.value);refresh();void operation.then(refresh);}}><option value="off">静音</option>{builtinSounds.filter(s=>s.gesture===kind).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <Button className="mt-2 w-full" variant="outline" disabled={audio.selections[kind]==='off'} aria-label={`试听${gestureLabels[kind]}音效`} onClick={()=>void audio.preview(kind).then(refresh)}>试听</Button>
  </article>;})}</div>
 </section>;
}
