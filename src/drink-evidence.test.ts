import {expect,it} from 'vitest';
import {drinkEvidence,DrinkTracker,isDrinkContainer} from './drink-evidence';
import {Engine,defaults,type Evidence} from './engine';
import {validateSettings} from './settings-store';
import {modelRequirements} from './model-requirements';
const face=Array.from({length:478},(_,i)=>({x:i%2?.4:.6,y:.3}));face[13]={x:.5,y:.4};
const bottle={x:.48,y:.39,width:.08,height:.4}, hand=[[{x:.51,y:.65}]], away={...bottle,y:.65};
const frame=(near:boolean|null,extra:Partial<Evidence>={}):Evidence=>({people:1,phone:null,noface:false,overlap:false,drinkNear:near,vessel:true,drinkHeld:true,...extra});
const settings={...defaults,drink:true};
it('uses a held bottle edge near the mouth, not the distant bottle centre',()=>{
 expect(drinkEvidence(1,[face],hand,[bottle])).toMatchObject({drinkNear:true,drinkHeld:true,vessel:true});
 expect(drinkEvidence(1,[face],[[{x:.5,y:.8}]],[away]).drinkNear).toBe(false);
});
it('rejects bare hand at mouth, unattended containers, ambiguous vessels and multiple people',()=>{
 expect(drinkEvidence(1,[face],[[{x:.5,y:.4}]],[]).drinkNear).toBeNull();
 expect(drinkEvidence(1,[face],[],[bottle]).drinkNear).toBeNull();
 expect(drinkEvidence(1,[face],hand,[bottle,bottle]).drinkNear).toBeNull();
 expect(drinkEvidence(2,[face],hand,[bottle]).drinkNear).toBeNull();
});
it('tolerates a short occlusion without counting its missing dwell time or emitting duplicate drinks',()=>{
 const e=new Engine();e.update(frame(false),0,settings);e.update(frame(true),300,settings);e.update(frame(true),700,settings);
 e.update(frame(null,{vessel:false}),900,settings);e.update(frame(true),1200,settings);
 expect(e.drinkPhase).toBe('near');e.update(frame(true),1500,settings);expect(e.drinkPhase).toBe('dwell');
 e.update(frame(false),1700,settings);expect(e.update(frame(false),2200,settings).filter(x=>x.kind==='drink')).toHaveLength(1);
 expect(e.update(frame(false),3100,settings)).toHaveLength(0);
});
it('requires visible approach, sufficient dwell and visible withdrawal and resets after long loss',()=>{
 for(const variant of ['brief','long-loss','no-hand'] as const){
  const e=new Engine();e.update(frame(false),0,settings);
  e.update(frame(true),300,settings);e.update(frame(true),variant==='brief'?600:1400,settings);
  if(variant==='long-loss') {e.update(frame(null,{vessel:false}),1600,settings);e.update(frame(null,{vessel:false}),3400,settings);}
  if(variant==='no-hand') {e.resetTracking();e.update(frame(true,{drinkHeld:false}),1600,settings);}
  e.update(frame(false),3600,settings);e.update(frame(false),4300,settings);expect(e.states.drink.count).toBe(0);
 }
});
it('counts a short visible sip already near the mouth, with stable release and a single-face fallback',()=>{
 const e=new Engine();const near=frame(true,{people:0,drinkPerson:true});e.update(near,0,settings);e.update(near,650,settings);e.update(frame(false,{people:0,drinkPerson:true}),800,settings);
 expect(e.update(frame(false,{people:0,drinkPerson:true}),1200,settings).filter(x=>x.kind==='drink')).toHaveLength(1);
 expect(drinkEvidence(0,[face],hand,[bottle]).drinkPerson).toBe(true);
});
it('keeps a recently established grip through brief occlusion only while the same container and mouth remain visible',()=>{
 const t=new DrinkTracker();expect(t.update(1,[face],hand,[bottle],0).drinkHeld).toBe(true);
 expect(t.update(1,[face],[],[bottle],500).drinkNear).toBe(true);
 expect(t.update(1,[face],[],[bottle],1200).drinkNear).toBeNull();
 expect(t.update(1,[face],hand,[],1300).drinkNear).toBeNull();
 expect(t.update(1,[face],hand,[bottle],1400,['wine glass: 0.31']).drinkInfo.candidates).toEqual(['wine glass: 0.31']);
});
it('measures lip corners and tilted container contact in raw frame pixels, consistently in portrait and landscape',()=>{
 for(const [width,height] of [[480,720],[720,480]]){
  const points=Array.from({length:478},(_,i)=>({x:(i%2?240:360)/width,y:200/height}));
  points[13]={x:300/width,y:300/height};points[14]={x:300/width,y:303/height};points[61]={x:285/width,y:300/height};points[291]={x:315/width,y:300/height};
  const box={x:330/width,y:295/height,width:80/width,height:150/height},grip=[[{x:380/width,y:380/height}]];
  const result=drinkEvidence(1,[points],grip,[box],width,height);
  expect(result.drinkDistancePx).toBeCloseTo(15);expect(result.drinkThresholdPx).toBeCloseTo(24);expect(result.drinkNear).toBe(true);
  const tilted={x:312/width,y:292/height,width:140/width,height:45/height};expect(drinkEvidence(1,[points],[[{x:440/width,y:320/height}]],[tilted],width,height).drinkNear).toBe(true);
  expect(drinkEvidence(1,[points],[[{x:420/width,y:380/height}]],[{...box,x:390/width}],width,height).drinkNear).toBe(false);
 }
});
it('holds the mouth briefly during lip occlusion, then becomes unknown rather than inventing a face',()=>{
 const t=new DrinkTracker();t.update(1,[face],hand,[bottle],0);
 expect(t.update(1,[],hand,[bottle],800).drinkInfo.mouthSource).toContain('最近');
 expect(t.update(1,[],hand,[bottle],1200).drinkNear).toBeNull();
 expect(isDrinkContainer('wine glass',.31)).toBe(true);expect(isDrinkContainer('cup',.24)).toBe(false);expect(isDrinkContainer('person',.9)).toBe(false);
});
it('retires phone detection even with old preferences and loads hands for drinking',()=>{
 expect(validateSettings({...defaults,phone:true,drink:true,gestureRecognition:true}).phone).toBe(false);
 const e=new Engine();e.update(frame(false,{phone:true}),0,{...settings,phone:true});expect(e.update(frame(false,{phone:true}),1000,{...settings,phone:true}).some(x=>x.kind==='phone')).toBe(false);
 expect(modelRequirements({...defaults,ratio:false,overlap:false,drink:true}).hands).toBe(true);
});
