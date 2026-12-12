// @vitest-environment jsdom
import {it,expect,afterEach,vi} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {clusterEvents,clipIntervals,fillTimelineGaps,axisTicks,position} from './timeline-layout';
import {GraphicalTimeline} from './graphical-timeline';
afterEach(()=>{cleanup();vi.restoreAllMocks();});
const event=(id:string,at:number)=>({id,at,kind:'drink' as const,message:`饮水 ${id}`,snapshot:{status:'saved' as const,detail:`drink/${id}.jpg`}});
it('includes range boundary events and clips continuous intervals without extending unknown gaps',()=>{
 const rows=[{id:'known',start:-100,end:100,people:1},{id:'gap',start:100,end:200,people:null},{id:'zero',start:200,end:500,people:0}];
 expect(clipIntervals(rows,0,300).map(r=>[r.start,r.end,r.people])).toEqual([[0,100,1],[100,200,null],[200,300,0]]);
 expect(clusterEvents([event('left',0),event('right',300),event('before',-1),event('after',301)],0,300,320).flatMap(c=>c.events).map(e=>e.id)).toEqual(['left','right']);
 expect(position(0,0,300)).toBe(0);expect(position(300,0,300)).toBe(100);
 expect(fillTimelineGaps([{id:'p',start:100,end:200,people:1}],0,300).map(r=>r.people)).toEqual([null,1,null]);
});
it('adjusts tick density and aggregation to width while retaining every individual event',()=>{
 const events=Array.from({length:1000},(_,i)=>event(String(i),i));
 const narrow=clusterEvents(events,0,1000,200),wide=clusterEvents(events,0,1000,1200);
 expect(narrow.length).toBeLessThan(wide.length);expect(narrow.flatMap(c=>c.events)).toHaveLength(1000);
 expect(axisTicks(0,3600000,200).length).toBeLessThan(axisTicks(0,3600000,1200).length);
});
it('offers common ranges, readable clustered event details and screenshot results',()=>{
 const now=Date.now();vi.spyOn(Date,'now').mockReturnValue(now);
 render(<GraphicalTimeline events={[event('a',now-1000),event('b',now-999)]} intervals={[{id:'p',start:now-100000,end:now,people:1}]}/>);
 expect(screen.getByLabelText('时间轴范围')).toBeTruthy();expect(screen.getAllByRole('option')).toHaveLength(5);
 fireEvent.click(screen.getByRole('button',{name:/饮水，2 个事件/}));expect(screen.getByText('所选标记 · 2 个事件')).toBeTruthy();expect(screen.getAllByText(/截图已保存/)).toHaveLength(2);
 fireEvent.change(screen.getByLabelText('时间轴范围'),{target:{value:'3600000'}});expect(screen.getByTestId('timeline-window').textContent).toContain('2 个事件');
 fireEvent.click(screen.getByRole('button',{name:'更早'}));expect(screen.getByTestId('timeline-window').textContent).toContain('0 个事件');
 fireEvent.click(screen.getByRole('button',{name:'回到现在'}));expect(screen.getByTestId('timeline-window').textContent).toContain('2 个事件');
});
