import {labels,type PulseEvent} from './engine';
import {gestureLabels,type Gesture} from './gestures';
export const EVENTS_KEY='posepulse-events-v1';
export const NOTIFY_KEY='posepulse-system-notifications-v1';
export const GESTURE_NOTIFY_KEY='posepulse-gesture-notifications-v1';
export function loadSystemNotifications(){try{const value=JSON.parse(localStorage.getItem(NOTIFY_KEY)??localStorage.getItem(GESTURE_NOTIFY_KEY)??'null');return value?.version===1&&typeof value.enabled==='boolean'?value.enabled:true;}catch{return true;}}
export function saveSystemNotifications(enabled:boolean){try{localStorage.setItem(NOTIFY_KEY,JSON.stringify({version:1,enabled}));return true;}catch{return false;}}
export const isGestureEvent=(e:PulseEvent):e is PulseEvent&{kind:Gesture}=>Object.hasOwn(gestureLabels,e.kind);
function event(value:unknown):PulseEvent|null{
 if(!value||typeof value!=='object')return null;
 const e=value as Record<string,unknown>;
 if(typeof e.id!=='string'||typeof e.kind!=='string'||!Object.hasOwn(labels,e.kind)||typeof e.at!=='number'||!Number.isFinite(e.at)||Math.abs(e.at)>8.64e15||typeof e.message!=='string')return null;
 // Preserve v1 text/time and optional screenshot delivery metadata; never persist frames or handles.
 const snapshot = e.snapshot as Record<string, unknown> | undefined;
 const valid = snapshot && ['saved','failed','skipped','pending'].includes(String(snapshot.status)) && typeof snapshot.detail === 'string';
 return {id:e.id,kind:e.kind as PulseEvent['kind'],at:e.at,message:e.message,...(valid?{snapshot:{status:snapshot.status,detail:(snapshot.detail as string).slice(0,500)} as NonNullable<PulseEvent['snapshot']>}:{})};
}
export function loadHistory():PulseEvent[]{
 try{const data:unknown=JSON.parse(localStorage.getItem(EVENTS_KEY)??'[]');if(!Array.isArray(data))return [];const seen=new Set<string>();return data.map(event).filter((e):e is PulseEvent=>!!e&&!seen.has(e.id)&&!!seen.add(e.id)).slice(0,100).map(e=>e.snapshot?.status==='pending'?{...e,snapshot:{status:'skipped',detail:'上次保存未完成，请检查本地目录'}}:e);}catch{return [];}
}
export function saveHistory(rows:PulseEvent[]){try{localStorage.setItem(EVENTS_KEY,JSON.stringify(rows));return true;}catch{return false;}}
export class EventFeed{
 rows:PulseEvent[];private seen:Set<string>;
 constructor(rows:PulseEvent[]){this.rows=rows;this.seen=new Set(rows.map(e=>e.id));}
 accept(input:PulseEvent[]):PulseEvent[]{const fresh:PulseEvent[]=[];for(const raw of input){const e=event(raw);if(!e||this.seen.has(e.id))continue;this.seen.add(e.id);fresh.push(e);}if(fresh.length)this.rows=[...fresh,...this.rows].slice(0,100);if(this.seen.size>2048)this.seen=new Set([...this.rows.map(e=>e.id),...this.seen].slice(-1024));return fresh;}
 updateSnapshot(id:string,snapshot:NonNullable<PulseEvent['snapshot']>){this.rows=this.rows.map(row=>row.id===id?{...row,snapshot}:row);}
 clear(){this.rows=[];}
}
export type NotificationPort={permission:NotificationPermission;send:(title:string,options:NotificationOptions)=>void};
export type Delivery='sent'|'cooldown'|'disabled'|'denied'|'unavailable'|'failed'|'empty';
export const deliveryText:Record<Delivery,string>={sent:'已提交系统通知；系统可能静音或隐藏横幅',cooldown:'系统通知 10 秒冷却中；本次已记录',disabled:'系统通知已关闭；应用内提醒和记录保留',denied:'未获得系统通知权限；如已拒绝请在网站权限设置更改，应用内提醒和记录保留',unavailable:'浏览器不支持页面系统通知；应用内提醒和记录保留',failed:'系统通知发送失败；应用内提醒和记录保留',empty:'等待新的确认事件'};
export function browserNotifications():NotificationPort|undefined{
 if(typeof Notification!=='function')return undefined;
 return {permission:Notification.permission,send:(title,options)=>{new Notification(title,options);}};
}
export class NotificationRouter{
 private last:number|null=null;
 deliver(events:PulseEvent[],gestureEnabled:boolean,now=Date.now(),port=browserNotifications()):Delivery{
  const eligible=gestureEnabled?events.filter(e=>e.kind!=='phone'):[];
  if(!eligible.length)return events.length?'disabled':'empty';
  if(!port)return 'unavailable';if(port.permission!=='granted')return 'denied';
  if(this.last!==null&&now-this.last>=0&&now-this.last<10000)return 'cooldown';
  // A failed OS attempt is also cooled down; local event recording is independent.
  this.last=now;
  try{const gestureOnly=eligible.every(isGestureEvent);port.send(gestureOnly?'PosePulse 手势确认':'PosePulse 观察提醒',{body:eligible.map(e=>`${e.message} · ${new Date(e.at).toLocaleTimeString('zh-CN')}`).join(' · '),tag:gestureOnly?`posepulse-${eligible[0].id}`:undefined});return 'sent';}catch{return 'failed';}
 }
}
