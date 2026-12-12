import {chromium} from '@playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  localStorage.clear();sessionStorage.clear();localStorage.setItem('posepulse-settings-v1',JSON.stringify({version:1,settings:{drink:true,overlap:false,ratio:false}}));
  window.__drinkSamples=[];const Native=Worker;
  window.Worker=class {onmessage=null;onerror=null;constructor(url,options){this.real=new Native(url,options);this.real.onmessage=e=>{if(e.data.type==='result'){const o=e.data.observation;window.__drinkSamples.push({drink:o.evidence.drinkInfo,people:o.evidence.people,age:Math.round(performance.now()-o.frame.capturedAtMs),timing:e.data.timing});window.__drinkSamples=window.__drinkSamples.slice(-20);}this.onmessage?.(e);};this.real.onerror=e=>this.onerror?.(e);}postMessage(d,t){this.real.postMessage(d,t);}terminate(){this.real.terminate();}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const image=new Image();image.src='/fixtures/woman_hands.jpg';await image.decode();const canvas=document.createElement('canvas');canvas.width=480;canvas.height=720;const c=canvas.getContext('2d');let tick=0;
   const draw=()=>{c.fillStyle='#333';c.fillRect(0,0,480,720);c.drawImage(image,Math.sin(tick++/20),0,480,720);};draw();const timer=setInterval(draw,100),stream=canvas.captureStream(10);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
  }});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.getByRole('button',{name:'开启摄像头',exact:true}).click();
 await page.waitForFunction(()=>window.__drinkSamples.length>=6,null,{timeout:120000});
 const result=await page.evaluate(()=>({diagnostics:document.querySelector('[data-testid="drink-diagnostics"]')?.textContent,samples:window.__drinkSamples,events:JSON.parse(localStorage.getItem('posepulse-events-v1')??'[]').filter(e=>e.kind==='drink').length,scope:'Real MediaPipe models on official woman_hands canvas fixture; negative no-container input, not the user camera or a drinking-positive hardware test'}));
 if(result.events||errors.length||!result.diagnostics?.includes('无有效容器')||!result.samples.some(s=>s.drink?.faces===1&&s.drink?.hands>0))throw Error(JSON.stringify({...result,errors}));
 await mkdir('test-results',{recursive:true});await writeFile('test-results/drink-real-model-diagnostics.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 await page.getByRole('button',{name:'停止观察',exact:true}).click();await context.close();
}finally{await browser.close();}
