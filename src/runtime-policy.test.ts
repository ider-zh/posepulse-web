import {describe,it,expect} from 'vitest';
import {RuntimePolicy} from './runtime-policy';
import {handHealth} from './hand-health';
import {field,type ObservationV1} from './observation';
import {defaults} from './engine';
import {unknownOcclusion} from './occlusion';
const hand=Array.from({length:21},()=>({x:.5,y:.5}));
const observation:ObservationV1={schema:'posepulse.observation',version:1,coordinates:'normalized-unmirrored-top-left',frame:{width:480,height:720,capturedAtMs:100,timeOriginMs:0,epoch:1,hiddenAtCapture:false},validForMs:1800,models:{face:field([],'ready'),hands:field([{side:'Left',score:.9,landmarks:hand},{side:'Right',score:.9,landmarks:hand}],'ready'),objects:field([],'off'),pose:field([],'off')},evidence:{people:null,noface:null,overlap:null,phone:null,drinkNear:null,vessel:false},occlusion:unknownOcclusion('fixture')};
describe('automatic runtime and honest hand status',()=>{
 it('prefers worker and falls back once on actual graphics evidence',()=>{const policy=new RuntimePolicy();expect(policy.backend).toBe('worker');expect(policy.fallback('Worker OffscreenCanvas WebGL2 unavailable')).toBe(true);expect(policy.backend).toBe('main');expect(policy.fallback('WebGL lost again')).toBe(false);expect(policy.fallbacks).toBe(1);});
 it('does not confuse asset/network errors or zero hands with capability failures',()=>{const policy=new RuntimePolicy();expect(policy.fallback('HTTP 404 model missing')).toBe(false);expect(policy.fallback('valid output 0 hands')).toBe(false);});
 it('retains raw hand counts on expiry while correctly reporting zero rendered hands',()=>{const health=handHealth(observation,{...defaults,handsOverlay:true},2300,{bitmapMs:20,processingMs:300,modelLoadMs:100});expect(health.hands).toBe(2);expect(health.points).toEqual([21,21]);expect(health.renderedHands).toBe(0);expect(health.valid).toBe(false);expect(health.reason).toContain('过期');expect(health.queueMs).toBe(1880);});
 it('distinguishes a genuine zero, unknown and a disabled drawing switch',()=>{expect(handHealth({...observation,models:{...observation.models,hands:field([],'ready')}},{...defaults,handsOverlay:true},200).hands).toBe(0);expect(handHealth({...observation,models:{...observation.models,hands:field([],'off')}},defaults,200).hands).toBeNull();expect(handHealth(observation,defaults,200).reason).toContain('开关关闭');expect(handHealth(observation,{...defaults,handsOverlay:true},200).renderedHands).toBe(2);});
});
