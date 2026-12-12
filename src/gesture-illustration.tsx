import {gestureLabels,type Gesture} from './gestures';
type XY=[number,number];
const chains=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];
function joints(kind:Gesture):XY[]{
 const p:XY[]=Array.from({length:21},()=>[50,70]);p[0]=[52,92];
 const extendsFinger=(base:number)=>kind==='open_palm'||(kind==='peace'&&(base===5||base===9))||(kind==='pointing_up'&&base===5);
 for(const [i,x] of [[5,34],[9,47],[13,60],[17,72]]){
  p[i]=[x,65];p[i+1]=[x,51];p[i+2]=[x+3,68];p[i+3]=[x+2,76];
  if(extendsFinger(i)){const tip=i===17?30:i===13?18:12,spread=kind==='peace'?(i===5?-8:8):0;p[i+1]=[x+spread/3,43];p[i+2]=[x+spread*.7,tip+12];p[i+3]=[x+spread,tip];}
 }
 p[1]=[33,80];p[2]=[23,68];p[3]=[27,61];p[4]=[43,65];
 if(kind==='thumbs_up'){p[2]=[22,54];p[3]=[22,32];p[4]=[22,12];}
 if(kind==='open_palm'){p[2]=[23,66];p[3]=[13,54];p[4]=[5,44];}
 if(kind==='finger_heart'){p[2]=[19,62];p[3]=[22,47];p[4]=[33,38];p[6]=[40,23];p[7]=[41,31];p[8]=[34,38];}
 if(kind==='two_hand_heart'){p[0]=[78,92];p[1]=[76,76];p[2]=[65,69];p[3]=[54,61];p[4]=[50,61];p[5]=[77,54];p[6]=[66,35];p[7]=[55,29];p[8]=[50,35];for(const i of [9,13,17]){p[i]=[84+(i-9)*.5,59+(i-9)*2];p[i+1]=[91,60+(i-9)*2];p[i+2]=[94,70+(i-9)*2];p[i+3]=[85,74+(i-9)*2];}}
 return p;
}
/** Original anatomical landmark schematic: wrist + thumb + four fingers, not a recognition overlay. */
export function GestureIllustration({kind}:{kind:Gesture}){
 const p=joints(kind),hands=kind==='two_hand_heart'?[false,true]:[false];
 return <svg viewBox="0 0 104 104" role="img" aria-label={`${gestureLabels[kind]}手势示意图`} className="gesture-illustration" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
  <title>{gestureLabels[kind]}：掌部与五指关节示意</title>
  {hands.map(mirror=><g key={String(mirror)} transform={mirror?'translate(104 0) scale(-1 1)':undefined} data-schematic-hand="true">{chains.map((chain,i)=><path key={i} d={chain.map((n,j)=>`${j?'L':'M'}${p[n].join(' ')}`).join(' ')}/>)}{p.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%4===0?2:1.3} fill="currentColor" stroke="none"/>)}</g>)}
 </svg>;
}
