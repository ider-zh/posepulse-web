import {gestureLabels,type Gesture} from './gestures';
import {builtinSounds,defaultSounds,soundFor,type BuiltinSound} from './gesture-sounds';
import type {PulseEvent} from './engine';
export const SOUND_KEY='posepulse-gesture-sound-v1';
type Loader=(context:AudioContext,sound:BuiltinSound)=>Promise<AudioBuffer>;
const loadBuiltin:Loader=async(context,sound)=>{
 const url=new URL(`${import.meta.env.BASE_URL}${sound.file}`,document.baseURI);
 const response=await fetch(url);if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error(`本地音效 ${sound.file} 加载失败（${response.status}）`);
 return context.decodeAudioData(await response.arrayBuffer());
};
export class GestureAudio{
 enabled=false;volume=.25;selections={...defaultSounds};status='点击试听并解锁后，本页才能播放识别音效';
 private context:AudioContext|null=null;private seen=new Set<string>();private busyUntil=0;private revision=0;
 private buffers=new Map<string,AudioBuffer>();private pending=new Map<string,Promise<AudioBuffer>>();private active:{source:AudioBufferSourceNode;gain:GainNode;preview:boolean}|null=null;
 constructor(private factory=()=>new AudioContext(),private loader:Loader=loadBuiltin){
  try{const s=JSON.parse(localStorage.getItem(SOUND_KEY)??'null');if(s?.version===1||s?.version===2){this.enabled=s.enabled===true;if(typeof s.volume==='number'&&Number.isFinite(s.volume))this.volume=Math.min(1,Math.max(0,s.volume));if(s.version===2&&s.selections)for(const gesture of Object.keys(defaultSounds) as Gesture[]){const id=s.selections[gesture];if(id==='off'||soundFor(gesture,id))this.selections[gesture]=id;}}}catch{/* Optional storage. */}
 }
 private save(){try{localStorage.setItem(SOUND_KEY,JSON.stringify({version:2,enabled:this.enabled,volume:this.volume,selections:this.selections}));}catch{/* Keep working in memory. */}}
 configure(enabled:boolean,volume:number){this.enabled=enabled;this.volume=Number.isFinite(volume)?Math.min(1,Math.max(0,volume)):.25;this.save();if(this.active&&this.context)this.active.gain.gain.setTargetAtTime(this.enabled||this.active.preview?this.volume:0,this.context.currentTime,.015);}
 async select(gesture:Gesture,id:string){if(id!=='off'&&!soundFor(gesture,id))return;this.revision++;this.selections[gesture]=id;this.save();if(this.context?.state==='running'&&id!=='off')try{await this.load(id);}catch(error){this.status=String(error);}}
 private load(id:string):Promise<AudioBuffer>{
  const cached=this.buffers.get(id);if(cached)return Promise.resolve(cached);const waiting=this.pending.get(id);if(waiting)return waiting;
  const c=this.context,sound=builtinSounds.find(s=>s.id===id);if(!c||!sound)return Promise.reject(Error('音效未就绪'));
  const promise=this.loader(c,sound).then(buffer=>{if(this.context===c)this.buffers.set(id,buffer);return buffer;}).finally(()=>{if(this.context===c)this.pending.delete(id);});this.pending.set(id,promise);return promise;
 }
 async preview(gesture:Gesture='thumbs_up'){
  const revision=++this.revision;
  try{this.context??=this.factory();const c=this.context;await c.resume();if(c.state!=='running')throw Error('浏览器尚未允许播放');
   const selected=this.selections[gesture],id=selected==='off'?(builtinSounds.find(s=>s.gesture===gesture)?.id):selected;
   const preload=[...new Set([...Object.values(this.selections).filter(id=>id!=='off'),...(id?[id]:[])])];await Promise.all(preload.map(id=>this.load(id)));
   if(revision!==this.revision||this.context!==c)return;
   this.cancel();if(id)this.play(id,true);this.status='Earshot 音效已解锁 · 只播放之后的新手势';
  }catch(error){if(revision===this.revision)this.status=`音频不可用或已暂停，请点击试听重试：${error instanceof Error?error.message:String(error)}`;}
 }
 consume(events:PulseEvent[],now=Date.now()){
  const eligible=events.filter(e=>{if(!Object.hasOwn(gestureLabels,e.kind)||this.seen.has(e.id))return false;this.seen.add(e.id);return now-e.at>=0&&now-e.at<=1200;});
  if(this.seen.size>128)this.seen=new Set([...this.seen].slice(-64));
  // Disabled, locked, silent and loading events are consumed, never queued or replayed.
  if(!this.enabled||!eligible.length)return;
  const event=eligible.find(e=>e.kind==='two_hand_heart')??eligible[0],id=this.selections[event.kind as Gesture];if(id==='off')return;
  if(this.context?.state!=='running'){this.status='音频未解锁或已暂停；请点击试听并解锁';return;}
  if(!this.buffers.has(id)){this.status='正在准备本地音效，本次事件不补播';void this.load(id).catch(e=>{this.status=String(e);});return;}
  this.play(id);
 }
 private play(id:string,preview=false){
  const c=this.context,buffer=this.buffers.get(id);if(!c||!buffer||this.volume<=0||c.currentTime<this.busyUntil)return;
  const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;gain.gain.value=this.volume;source.connect(gain);gain.connect(c.destination);this.busyUntil=c.currentTime+buffer.duration+.025;const active={source,gain,preview};this.active=active;
  source.onended=()=>{source.disconnect();gain.disconnect();if(this.active===active)this.active=null;};source.start(c.currentTime+.012);
 }
 private cancel(){if(this.active&&this.context){const t=this.context.currentTime;this.active.gain.gain.setTargetAtTime(0,t,.003);try{this.active.source.stop(t+.012);}catch{/* Already finished. */}this.active=null;}this.busyUntil=0;}
 close(){this.revision++;this.cancel();void this.context?.close().catch(()=>{});this.context=null;this.buffers.clear();this.pending.clear();}
}
