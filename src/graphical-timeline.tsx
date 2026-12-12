import {useEffect,useRef,useState} from 'react';
import {Button} from './components/ui/button';
import type {PulseEvent} from './engine';
import {EventTimeline} from './event-timeline';
import {intervalDuration,type PeopleInterval} from './timeline';
import {axisTicks,fillTimelineGaps,clusterEvents,position,timelineRanges} from './timeline-layout';
const stamp=(at:number)=>new Date(at).toLocaleString('zh-CN');
export function GraphicalTimeline({events,intervals}:{events:PulseEvent[];intervals:PeopleInterval[]}){
 const [range,setRange]=useState(1800000),[offset,setOffset]=useState(0),[now,setNow]=useState(Date.now),[width,setWidth]=useState(320);
 const [selected,setSelected]=useState<string|null>(null),[selectedInterval,setSelectedInterval]=useState<PeopleInterval|null>(null);
 const surface=useRef<HTMLDivElement>(null);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{setNow(Date.now());},[events,intervals]);
 useEffect(()=>{
  const resize=()=>setWidth(Math.max(180,(surface.current?.clientWidth??368)-48));resize();
  if(typeof ResizeObserver!=='function'){window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);}
  const observer=new ResizeObserver(resize);if(surface.current)observer.observe(surface.current);return()=>observer.disconnect();
 },[]);
 const end=now-offset,start=end-range,ticks=axisTicks(start,end,width);
 const ongoing=intervals.map((row,i)=>i===intervals.length-1&&row.people===null?{...row,end:Math.max(row.end,now)}:row);
 const segments=fillTimelineGaps(ongoing,start,end),clusters=clusterEvents(events,start,end,width),group=clusters.find(c=>c.id===selected);
 const visible=events.filter(e=>e.kind!=='phone'&&e.at>=start&&e.at<=end);
 const reset=()=>{setSelected(null);setSelectedInterval(null);};
 const grid=()=>ticks.map(t=><span key={t} className="axis-gridline" style={{left:`${position(t,start,end)}%`}}/>);
 return <div className="graphical-timeline" ref={surface}>
  <div className="timeline-toolbar">
   <label>时间范围 <select aria-label="时间轴范围" value={range} onChange={e=>{setRange(Number(e.target.value));reset();}}>{timelineRanges.map(r=><option key={r.ms} value={r.ms}>{r.label}</option>)}</select></label>
   <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>{setOffset(o=>o+range/2);reset();}}>更早</Button><Button variant="outline" disabled={offset===0} onClick={()=>{setOffset(o=>Math.max(0,o-range/2));reset();}}>更近</Button><Button variant="outline" onClick={()=>{setOffset(0);setNow(Date.now());reset();}}>回到现在</Button></div>
  </div>
  <p className="tiny timeline-window" data-testid="timeline-window">{stamp(start)} — {stamp(end)} · {visible.length} 个事件</p>
  <div className="timeline-chart" role="group" aria-label="按同一时间坐标排列的人数、饮水与手势">
   <span className="timeline-lane-title">时间</span><div className="timeline-axis">{ticks.map(t=><time key={t} dateTime={new Date(t).toISOString()} style={{left:`${position(t,start,end)}%`}}>{new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',...(range>86400000?{month:'2-digit',day:'2-digit'}:{})})}</time>)}</div>
   <span className="timeline-lane-title">人数</span><div className="timeline-lane people-lane">{grid()}{segments.map(row=><button key={row.id} data-people-count={row.people??'unknown'} className={`people-segment ${row.people===null?'people-unknown':row.people===0?'people-empty':'people-known'}`} style={{left:`${position(row.start,start,end)}%`,width:`${Math.max(.2,position(row.end,start,end)-position(row.start,start,end))}%`}} title={`${row.people===null?'未知':row.people+'人'} · ${stamp(row.start)} — ${stamp(row.end)}`} aria-label={`${row.people===null?'人数未知':`画面 ${row.people} 人`}，${intervalDuration(row.end-row.start)}`} onClick={()=>{setSelectedInterval(row);setSelected(null);}}><span>{row.people===null?'未知':`${row.people}人`}</span></button>)}</div>
   {(['drink','gesture','state'] as const).map(lane=><div className="timeline-lane-row" key={lane}><span className="timeline-lane-title">{lane==='drink'?'饮水':lane==='gesture'?'手势':'状态'}</span><div className="timeline-lane">{grid()}{clusters.filter(c=>c.lane===lane).map(c=><button key={c.id} className={`timeline-event-marker marker-${lane}`} style={{left:`${Math.max(3,Math.min(97,position(c.at,start,end)))}%`}} aria-label={`${lane==='drink'?'饮水':lane==='gesture'?'手势':'状态'}，${c.events.length} 个事件，${stamp(c.at)}，查看详情`} title={c.events.map(e=>`${e.message} · ${stamp(e.at)}`).join('\n')} onClick={()=>{setSelected(c.id);setSelectedInterval(null);}}>{c.events.length>1?c.events.length:lane==='drink'?'●':lane==='gesture'?'◆':'◇'}</button>)}</div></div>)}
  </div>
  <p className="tiny timeline-window">人数色带：青绿为检测到人，橙色为零人，斜纹为未知。标记按当前宽度聚合，点击可查看每个事件及真实截图结果。</p>
  {selectedInterval&&<div className="timeline-selection" role="status">{selectedInterval.people===null?'人数未知':`画面 ${selectedInterval.people} 人`} · {stamp(selectedInterval.start)} — {stamp(selectedInterval.end)} · {intervalDuration(selectedInterval.end-selectedInterval.start)}</div>}
  <div className="timeline-detail-title"><span>{group?`所选标记 · ${group.events.length} 个事件`:'范围内事件详情'}</span>{selected&&<Button variant="outline" onClick={reset}>显示范围内全部事件</Button>}</div>
  {visible.length?<EventTimeline events={group?.events??visible} intervals={[]}/>:<p className="tiny timeline-window">此时间范围暂无事件。人数区间保留独立历史，可切换更长范围或向前查看。</p>}
 </div>;
}
