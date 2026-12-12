// @vitest-environment jsdom
import {it,expect,afterEach,vi} from 'vitest';
import {render,screen,cleanup} from '@testing-library/react';
import {PeopleTimeline,loadTimeline,TIMELINE_KEY} from './timeline';
import {EventTimeline} from './event-timeline';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('merges consecutive equal counts and separates zero people, count changes and missing frames',()=>{
 const t=new PeopleTimeline();t.observe(1,0);t.observe(1,500);t.observe(0,1000);t.observe(0,2000);t.observe(2,5000,1800);
 expect(t.rows.map(r=>[r.people,r.start,r.end])).toEqual([[1,0,1000],[0,1000,3800],[null,3800,5000],[2,5000,5000]]);
 t.observe(null,6000);t.observe(2,7000);expect(t.rows.at(-2)?.people).toBeNull();
});
it('does not bridge previous sessions and bounds retained intervals',()=>{
 const t=new PeopleTimeline([{id:'old',start:0,end:500,people:1}]);t.observe(1,10000);expect(t.rows[1]).toMatchObject({people:null,start:500,end:10000});
 for(let i=0;i<250;i++)t.observe(i%2,11000+i*100);expect(t.rows).toHaveLength(200);
 const rows=JSON.stringify(t.rows);t.observe(1,100);expect(JSON.stringify(t.rows)).toBe(rows);
});
it('rejects invalid persisted data and keeps old events without fabricating past count intervals',()=>{
 vi.stubGlobal('localStorage',{getItem:(key:string)=>key===TIMELINE_KEY?JSON.stringify([{id:'ok',start:1,end:2,people:0},{id:'bad',start:2,end:1,people:3}]):null});
 expect(loadTimeline()).toEqual([{id:'ok',start:1,end:2,people:0}]);
 const e={id:'sip',kind:'drink' as const,at:1000,message:'饮水记录',snapshot:{status:'saved' as const,detail:'2026-12-12/drink/sip.jpg'}};
 render(<EventTimeline intervals={loadTimeline()} events={[e,{...e,id:'hidden',kind:'phone'}]}/>);
 expect(screen.getByText('画面 0 人')).toBeTruthy();expect(screen.getByText(/饮水完整周期/)).toBeTruthy();expect(screen.getByText(/截图已保存/)).toBeTruthy();expect(document.querySelectorAll('[data-event-id]')).toHaveLength(1);expect(document.querySelector('table')).toBeNull();
});
