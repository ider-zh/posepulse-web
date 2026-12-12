import {chromium} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  if(!sessionStorage.getItem('timeline-fixture-seeded')){
   localStorage.clear();sessionStorage.clear();sessionStorage.setItem('timeline-fixture-seeded','1');
   localStorage.setItem('posepulse-settings-v1',JSON.stringify({version:1,settings:{drink:true,overlap:false,ratio:false}}));
  }
  window.__pickerCalls=0;window.__near=false;window.__paused=false;
  // Simulated click authorization, backed by real browser-local OPFS writes. No native OS picker is automated.
  window.showDirectoryPicker=async()=>{window.__pickerCalls++;return navigator.storage.getDirectory();};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;const c=canvas.getContext('2d');let tick=0;
   const draw=()=>{c.fillStyle=`rgb(${40+tick++%40},80,120)`;c.fillRect(0,0,320,240);};draw();const timer=setInterval(draw,80),stream=canvas.captureStream(12);
   stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
  }});
  window.Worker=class {
   onmessage=null;onerror=null;closed=false;
   postMessage(data){
    if(data.type==='init')return queueMicrotask(()=>!this.closed&&this.onmessage?.({data:{type:'ready'}}));
    if(data.type!=='frame')return;
    data.image.close(); if(window.__paused)return;
    const field=value=>({status:'observed',value});
    queueMicrotask(()=>!this.closed&&this.onmessage?.({data:{type:'result',observation:{schema:'posepulse.observation',version:1,coordinates:'normalized-unmirrored-top-left',validForMs:1800,
     frame:{capturedAtMs:data.captured,timeOriginMs:data.timeOriginMs,width:320,height:240,hiddenAtCapture:false,epoch:data.epoch},
     models:{objects:field([]),face:field([]),hands:field([]),pose:field([])},evidence:{people:1,noface:false,overlap:false,phone:null,drinkNear:window.__near,vessel:true,drinkHeld:true},occlusion:{percent:null,reason:'simulated input',faceSource:'none',faceAgeMs:null}}}}));
   }
   terminate(){this.closed=true;}
  };
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 const source=await (await context.request.get(new URL('src/main.tsx',base).href)).text();if(!source.includes('GraphicalTimeline'))throw Error('Stale frontend');
 const workerResponse=await context.request.get(new URL('inference.js',base).href),worker=await workerResponse.body(),disk=await readFile('public/inference.js');
 if(!worker.equals(disk))throw Error('Served worker differs from current build');
 if(await page.evaluate(()=>window.__pickerCalls)!==0)throw Error('Picker requested before click');
 await page.getByRole('button',{name:'连接到工作区'}).click();
 await page.getByRole('button',{name:'开启摄像头',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-people-count="1"]'));
 await page.waitForTimeout(700);await page.evaluate(()=>window.__near=true);await page.waitForTimeout(1600);await page.evaluate(()=>window.__near=false);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('posepulse-events-v1')??'[]').some(e=>e.kind==='drink'&&e.snapshot?.status==='saved'),null,{timeout:15000});
 const saved=await page.evaluate(async()=>{
  const event=JSON.parse(localStorage.getItem('posepulse-events-v1')).find(e=>e.kind==='drink');let directory=await navigator.storage.getDirectory();const parts=event.snapshot.detail.split('/');
  for(const name of parts.slice(0,-1))directory=await directory.getDirectoryHandle(name);const file=await (await directory.getFileHandle(parts.at(-1))).getFile(),bytes=new Uint8Array(await file.arrayBuffer());
  return {event,bytes:file.size,jpeg:bytes[0]===255&&bytes[1]===216,pickerCalls:window.__pickerCalls};
 });
 if(!saved.jpeg||!saved.bytes||saved.pickerCalls!==1)throw Error('Invalid screenshot write');
 await page.evaluate(()=>window.__paused=true);await page.waitForFunction(()=>{const rows=JSON.parse(localStorage.getItem('posepulse-people-timeline-v1')??'[]');return rows.at(-1)?.people===null&&rows.some(r=>r.people===1);},null,{timeout:12000});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(overflow||errors.length)throw Error(JSON.stringify({overflow,errors}));
 await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/timeline-mobile.png',fullPage:true});
 await page.locator('.graphical-timeline').screenshot({path:'test-results/timeline-chart-mobile.png'});
 await page.getByRole('button',{name:'停止观察',exact:true}).click();await page.reload();
 if(await page.getByRole('button',{name:'断开工作区'}).count()||await page.evaluate(()=>window.__pickerCalls)!==0)throw Error('Screenshot preference or permission was replayed on reload');
 if(await page.evaluate(()=>JSON.parse(localStorage.getItem('posepulse-events-v1')).filter(e=>e.kind==='drink').length)!==1)throw Error('Reload replayed event');
 await writeFile('test-results/timeline-browser.json',JSON.stringify({base,workerSha256:createHash('sha256').update(worker).digest('hex'),saved,unknownOnInterruption:true,overflow,errors,scope:'Synthetic camera and observation fixtures; simulated picker permission; real OPFS JPEG write; not a hardware drinking-accuracy or native directory-picker test'},null,2));
 console.log(JSON.stringify({base,workerSha256:createHash('sha256').update(worker).digest('hex'),saved,unknownOnInterruption:true,overflow,errors}));
 await context.close();
} finally {await browser.close();}
