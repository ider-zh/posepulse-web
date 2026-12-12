import {toast} from 'sonner';
import {labels,type PulseEvent} from './engine';
import {isGestureEvent} from './event-feed';
// Called only with freshly accepted canonical events, never by history, settings, or previews.
export function showLiveEventToasts(events:PulseEvent[]){
 for(const event of events){
  const gesture=isGestureEvent(event),options={id:`posepulse-event:${event.id}`,description:`确认于 ${new Date(event.at).toLocaleTimeString('zh-CN')} · ${gesture?'手部几何估计':'检测条件成立'}`,duration:4000,testId:`event-toast-${event.id}`};
  if(gesture)toast.success(`${labels[event.kind]}已确认`,options);
  else toast.info(labels[event.kind],options);
 }
}
