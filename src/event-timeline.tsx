import { Activity, Users } from 'lucide-react';
import type { PulseEvent } from './engine';
import { isGestureEvent } from './event-feed';
import { intervalDuration, type PeopleInterval } from './timeline';
const time = (at: number) => new Date(at).toLocaleString('zh-CN');
export function EventTimeline({events, intervals}: {events: PulseEvent[]; intervals: PeopleInterval[]}) {
  const rows = [
    ...intervals.map(interval => ({id: interval.id, at: interval.start, interval, event: null})),
    ...events.filter(event => event.kind !== 'phone').map(event => ({id: event.id, at: event.at, interval: null, event})),
  ].sort((a, b) => b.at - a.at);
  return <ol className="event-timeline" aria-label="观察时间轴">{rows.map(({id, interval, event}) => <li key={id} data-event-id={event?.id} data-people-id={interval?.id} className={interval?.people === null ? 'timeline-unknown' : ''}>
    <span className="timeline-marker" aria-hidden="true">{interval ? <Users size={15}/> : <Activity size={15}/>}</span>
    <div className="timeline-content">{interval ? <>
      <strong>{interval.people === null ? '人数未知 · 帧中断、检测关闭或尚无有效结果' : `画面 ${interval.people} 人`}</strong>
      <p>{intervalDuration(interval.end - interval.start)} · 连续状态区间</p>
      <time dateTime={new Date(interval.start).toISOString()}>{time(interval.start)} — {time(interval.end)}</time>
    </> : event && <>
      <strong>{event.message}</strong><p>{isGestureEvent(event) ? '手势确认' : event.kind === 'drink' ? '饮水完整周期' : '状态确认'} · 发生时刻</p>
      <time dateTime={new Date(event.at).toISOString()}>{time(event.at)}</time>
      <span className={`snapshot-status snapshot-${event.snapshot?.status ?? 'off'}`}>{event.snapshot?.status === 'saved' ? `截图已保存 · ${event.snapshot.detail}` : event.snapshot?.detail ?? '截图未开启'}</span>
    </>}</div>
  </li>)}</ol>;
}
