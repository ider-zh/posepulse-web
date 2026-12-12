// @vitest-environment jsdom
import {toast} from "sonner";
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup,act,fireEvent,within,waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {PulseEvent} from './engine';
import {gestureLabels} from './gestures';
import {EVENTS_KEY,GESTURE_NOTIFY_KEY,NOTIFY_KEY} from './event-feed';
const bridge=vi.hoisted(()=>({sink:null as null|((e:PulseEvent[])=>void),settings:null as unknown}));
vi.mock('./use-observer',async()=>{const {Engine}=await import('./engine');const {initialCapture}=await import('./media-frames');const engine=new Engine();return {useObserver:(settings:unknown,sink:(e:PulseEvent[])=>void)=>{bridge.sink=sink;bridge.settings=settings;return {video:{current:null},engine,status:'idle',message:'test',evidence:null,latency:0,overlays:null,analysis:null,capture:initialCapture,faceStage:null,handStage:null,handStatus:null,runtime:{backend:'worker',reason:'test',fallbacks:0,build:'test'},gestureStatus:{candidate:null,confirmed:null,releasing:false,progress:0},resultReason:'test',restoreNote:'test',retryInference:vi.fn(),start:vi.fn(),stop:vi.fn()};}};});
import {App} from './main';
const gesture=(id='g1',kind:PulseEvent['kind']='thumbs_up'):PulseEvent=>({id,kind,at:Date.now(),message:Object.hasOwn(gestureLabels,kind)?gestureLabels[kind as keyof typeof gestureLabels]+'（手部几何估计）':'画面无人'});
function notifications(permission:NotificationPermission='granted',fail=false){const sent=vi.fn();const request=vi.fn(async()=>{Mock.permission='granted';return 'granted' as const;});class Mock{static permission=permission;static requestPermission=request;constructor(title:string,options:NotificationOptions){sent(title,options);if(fail)throw Error('OS failure');}}vi.stubGlobal('Notification',Mock);return {sent,request};}
beforeEach(()=>{vi.stubGlobal('matchMedia',(media:string)=>({matches:false,media,addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn()}));const values=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k),clear:()=>values.clear()});});
afterEach(()=>{cleanup();toast.dismiss();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});
it('routes each canonical new gesture to one accessible notice, shared log and opted-in OS notification',async()=>{
 const {sent,request}=notifications();let now=Date.now();vi.spyOn(Date,'now').mockImplementation(()=>now);render(<App/>);
 for(const kind of Object.keys(gestureLabels) as (keyof typeof gestureLabels)[]){const e=gesture(kind,kind);act(()=>{bridge.sink!([e,e]);bridge.sink!([e]);});expect(await screen.findByTestId(`event-toast-${kind}`)).toBeTruthy();expect(screen.getAllByTestId(`event-toast-${kind}`)).toHaveLength(1);now+=11000;}
 const history=screen.getByRole('region',{name:/事件记录/});expect(history.querySelectorAll('li')).toHaveLength(7);expect(sent).toHaveBeenCalledTimes(7);expect(request).not.toHaveBeenCalled();
 const rows=JSON.parse(localStorage.getItem(EVENTS_KEY)!);expect(rows).toHaveLength(7);expect(Object.keys(rows[0]).sort()).toEqual(['at','id','kind','message']);expect(history.querySelector('time')?.getAttribute('dateTime')).toBeTruthy();
});
it('preserves logs during cooldown and reports genuine Sonner notifications without replay',async()=>{
 vi.useFakeTimers();const {sent}=notifications();render(<App/>);act(()=>bridge.sink!([gesture()]));act(()=>bridge.sink!([gesture('released-new-episode')]));expect(sent).toHaveBeenCalledOnce();expect(JSON.parse(localStorage.getItem(EVENTS_KEY)!)).toHaveLength(2);expect(screen.getByText(/冷却中；本次已记录/)).toBeTruthy();await act(async()=>{await vi.advanceTimersByTimeAsync(5000);});expect(screen.queryByTestId('event-toast-g1')).toBeNull();expect(JSON.parse(localStorage.getItem(EVENTS_KEY)!)).toHaveLength(2);
});
it.each(['denied','unavailable','failed'] as const)('retains name/time and in-app notice when OS is %s',async mode=>{
 const api=mode==='unavailable'?null:notifications(mode==='denied'?'denied':'granted',mode==='failed');if(!api)vi.stubGlobal('Notification',undefined);render(<App/>);act(()=>bridge.sink!([gesture()]));expect((await screen.findByTestId('event-toast-g1')).textContent).toContain('点赞');expect(JSON.parse(localStorage.getItem(EVENTS_KEY)!)).toHaveLength(1);if(api)expect(api.request).not.toHaveBeenCalled();
});
it('loads prior schema and gesture records without alert/audio replay, and offers a focused shared quick view',async()=>{
 const previous=[gesture('old-behavior','empty'),gesture('old-heart','finger_heart')];localStorage.setItem(EVENTS_KEY,JSON.stringify(previous));const {sent}=notifications();const {unmount}=render(<App/>);expect(sent).not.toHaveBeenCalled();expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(0);act(()=>bridge.sink!([previous[1]]));expect(sent).not.toHaveBeenCalled();
 await userEvent.click(screen.getByRole('button',{name:/查看手势记录/}));expect(screen.getByLabelText('事件记录筛选').getAttribute('value')??(screen.getByLabelText('事件记录筛选') as HTMLSelectElement).value).toBe('gestures');const history=screen.getByRole('region',{name:/事件记录/});expect(history.querySelectorAll('li')).toHaveLength(1);expect(within(history).getByText(/单手比心/)).toBeTruthy();expect(document.activeElement?.id).toBe('event-history-heading');unmount();render(<App/>);expect(screen.getByRole('region',{name:/事件记录/}).querySelectorAll('li')).toHaveLength(2);expect(sent).not.toHaveBeenCalled();
});
it('keeps notification preference independent of inference and audio, prompts only by click and never replays history',async()=>{
 const {sent,request}=notifications('denied');render(<App/>);const settings=bridge.settings;await userEvent.click(screen.getByRole('checkbox',{name:'系统通知（全部检测事件）'}));expect(bridge.settings).toBe(settings);expect(JSON.parse(localStorage.getItem(NOTIFY_KEY)!).enabled).toBe(false);act(()=>bridge.sink!([gesture()]));act(()=>bridge.sink!([gesture('drink-muted','drink')]));expect(sent).not.toHaveBeenCalled();await userEvent.click(screen.getByRole('button',{name:'启用系统通知'}));expect(request).toHaveBeenCalledOnce();expect(sent).not.toHaveBeenCalled();await userEvent.click(screen.getByRole('checkbox',{name:'系统通知（全部检测事件）'}));await userEvent.click(screen.getByRole('button',{name:'试听并解锁音效'}));expect(sent).not.toHaveBeenCalled();act(()=>bridge.sink!([gesture('fresh')]));expect(sent).toHaveBeenCalledOnce();expect(JSON.parse(localStorage.getItem(EVENTS_KEY)!)).toHaveLength(3);
});

it('migrates the old disabled notification preference and hides phone history while retaining other events',()=>{
 localStorage.setItem(GESTURE_NOTIFY_KEY,JSON.stringify({version:1,enabled:false}));
 localStorage.setItem(EVENTS_KEY,JSON.stringify([gesture('retired','phone'),gesture('kept','drink')]));
 const {sent}=notifications();render(<App/>);
 expect(screen.getByRole('checkbox',{name:'系统通知（全部检测事件）'}).getAttribute('aria-checked')).toBe('false');
 expect(screen.queryByRole('checkbox',{name:/疑似看手机/})).toBeNull();
 const history=screen.getByRole('region',{name:/事件记录/});expect(history.querySelectorAll('li')).toHaveLength(1);
 expect(JSON.parse(localStorage.getItem(EVENTS_KEY)!)).toHaveLength(2);
 act(()=>bridge.sink!([gesture('new-phone','phone'),gesture('new-drink','drink')]));
 expect(sent).not.toHaveBeenCalled();expect(history.querySelectorAll('li')).toHaveLength(2);
 expect(screen.getAllByRole('checkbox',{name:/识别手势/})).toHaveLength(1);
 expect(screen.queryByRole('checkbox',{name:'手势系统通知'})).toBeNull();
});
it('stores no extra data and keeps an in-memory log if storage is blocked',()=>{notifications();render(<App/>);const write=vi.spyOn(localStorage,'setItem').mockImplementation(()=>{throw Error('blocked');});act(()=>bridge.sink!([{...gesture(),landmarks:[{x:1,y:1}]} as PulseEvent]));expect(screen.getByRole('region',{name:/事件记录/}).querySelectorAll('li')).toHaveLength(1);expect(screen.getByText(/记录仅在当前页面保留/)).toBeTruthy();expect(write.mock.calls.some(([,value])=>value.includes('landmarks'))).toBe(false);});

it('renders behavior and gesture using one real Sonner root, while deduplicating the live event path',async()=>{
 const {sent}=notifications();render(<App/>);const event=gesture('behavior','empty');act(()=>{bridge.sink!([event,event]);bridge.sink!([event]);});const behavior=await screen.findByTestId('event-toast-behavior');expect(behavior.getAttribute('data-sonner-toast')).not.toBeNull();expect(behavior.getAttribute('data-type')).toBe('info');
 act(()=>bridge.sink!([gesture('actual-gesture')]));expect((await screen.findByTestId('event-toast-actual-gesture')).getAttribute('data-type')).toBe('success');expect(document.querySelectorAll('section[aria-live="polite"][data-react-aria-top-layer]')).toHaveLength(1);expect(screen.getAllByTestId('event-toast-behavior')).toHaveLength(1);expect(sent).toHaveBeenCalledOnce();fireEvent.click(within(behavior).getByRole('button',{name:'\u5173\u95ed\u901a\u77e5'}));await waitFor(()=>expect(screen.queryByTestId('event-toast-behavior')).toBeNull());act(()=>bridge.sink!([event]));expect(screen.queryByTestId('event-toast-behavior')).toBeNull();
});
