import type {ObservedHand} from "./observation";
export function gestureFixture(kind:'thumb'|'finger'|'open'|'fist'|'peace'|'point'='thumb',mirror=false):ObservedHand{
 const p=Array.from({length:21},()=>({x:100,y:150}));p[0]={x:100,y:220};
 for(const [base,x] of [[5,75],[9,100],[13,120],[17,140]]){p[base]={x,y:150};p[base+1]={x,y:110};p[base+2]={x:x+5,y:140};p[base+3]={x:x+5,y:170};if(kind==='open'){p[base+2]={x,y:80};p[base+3]={x,y:50};}}
 p[1]={x:60,y:190};p[2]={x:50,y:150};p[3]={x:50,y:100};p[4]={x:50,y:45};
 if(kind==='open'){p[2]={x:50,y:170};p[3]={x:40,y:160};p[4]={x:25,y:150};}
 if(kind==='finger'){p[4]={x:65,y:110};p[3]={x:55,y:135};p[8]={x:68,y:110};p[6]={x:80,y:80};}
 if(kind==='fist'||kind==='peace'||kind==='point'){p[4]={x:85,y:155};p[3]={x:60,y:160};}
 if(kind==='point'||kind==='peace'){p[6]={x:70,y:110};p[7]={x:65,y:80};p[8]={x:60,y:50};}
 if(kind==='peace'){p[10]={x:110,y:110};p[11]={x:118,y:80};p[12]={x:125,y:50};}
 return {side:mirror?'Right':'Left',score:.99,landmarks:p.map(v=>({x:(mirror?300-v.x:v.x)/300,y:v.y/300}))};
}
