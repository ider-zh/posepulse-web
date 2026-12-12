import type {PulseEvent} from './engine';
import {isGestureEvent} from './event-feed';
import type {PeopleInterval} from './timeline';
export const timelineRanges = [{label:'最近 30 分钟',ms:1800000},{label:'最近 1 小时',ms:3600000},{label:'最近 6 小时',ms:21600000},{label:'最近 24 小时',ms:86400000},{label:'最近 7 天',ms:604800000}];
export const position = (at:number,start:number,end:number) => Math.max(0,Math.min(100,(at-start)/(end-start)*100));
export function clipIntervals(rows:PeopleInterval[],start:number,end:number) {
 return rows.filter(r=>r.end>=start&&r.start<=end).map(r=>({...r,start:Math.max(start,r.start),end:Math.min(end,r.end)}));
}
export function fillTimelineGaps(rows:PeopleInterval[],start:number,end:number):PeopleInterval[]{
 const result:PeopleInterval[]=[];let cursor=start;
 for(const row of [...clipIntervals(rows,start,end)].sort((a,b)=>a.start-b.start)){
  if(row.start>cursor)result.push({id:`unobserved-${cursor}`,start:cursor,end:row.start,people:null});
  result.push(row);cursor=Math.max(cursor,row.end);
 }
 if(cursor<end)result.push({id:`unobserved-${cursor}`,start:cursor,end,people:null});
 return result;
}
const steps=[60000,120000,300000,600000,900000,1800000,3600000,7200000,10800000,21600000,43200000,86400000,172800000];
export function axisTicks(start:number,end:number,width:number) {
 const target=Math.max(2,Math.min(10,Math.floor(width/90))),step=steps.find(s=>s>=(end-start)/target)??steps.at(-1)!;
 const result:number[]=[];for(let at=Math.ceil(start/step)*step;at<=end;at+=step)result.push(at);return result;
}
export type EventCluster={id:string;lane:'drink'|'gesture'|'state';at:number;events:PulseEvent[]};
export function clusterEvents(events:PulseEvent[],start:number,end:number,width:number):EventCluster[]{
 const buckets=new Map<string,EventCluster>(),slots=Math.max(1,Math.floor(width/28));
 for(const event of [...events].sort((a,b)=>a.at-b.at)){
  if(event.kind==='phone'||event.at<start||event.at>end)continue;
  const lane=event.kind==='drink'?'drink':isGestureEvent(event)?'gesture':'state';
  const slot=Math.min(slots-1,Math.floor((event.at-start)/(end-start)*slots)),key=`${lane}-${slot}`;
  const existing=buckets.get(key);if(existing){existing.events.push(event);existing.at=existing.events.reduce((s,e)=>s+e.at,0)/existing.events.length;}
  else buckets.set(key,{id:key,lane,at:event.at,events:[event]});
 }
 return [...buckets.values()];
}
