import {chromium} from '@playwright/test';
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const forceFallback of [false,true]){
  const context=await browser.newContext({ignoreHTTPSErrors:process.env.ALLOW_SELF_SIGNED_TEST==='1',viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});await context.grantPermissions(['camera'],{origin:new URL(base).origin});
  let calls=0;await context.exposeBinding('__capture',()=>{calls++;});
  await context.addInitScript(({forceFallback})=>{
   if(!sessionStorage.getItem('fixture-seeded')){localStorage.setItem('posepulse-settings-v1',JSON.stringify({version:1,settings:{faceVerification:true,faceBackend:'main',faceOverlay:true,handsOverlay:true,faceMesh:true,count:false,empty:false,overlap:false,ratio:false}}));sessionStorage.setItem('fixture-seeded','1');}
   window.__variant='normal';window.__resultDelay=0;
   const Native=window.Worker;
   window.Worker=class{
    onmessage=null;onerror=null;timers=new Set();
    constructor(url,options){if(!forceFallback){this.real=new Native(url,options);this.real.onmessage=e=>{const deliver=()=>this.onmessage?.(e);if(e.data.type==='result'&&window.__resultDelay){const timer=setTimeout(()=>{this.timers.delete(timer);deliver();},window.__resultDelay);this.timers.add(timer);}else deliver();};this.real.onerror=e=>this.onerror?.(e);}window.__worker=this;}
    postMessage(data,transfer){if(forceFallback&&data.type==='init')queueMicrotask(()=>this.onmessage?.({data:{type:'runtime-capabilities',data:{backend:'worker',usable:false,reason:'Fixture Worker OffscreenCanvas WebGL2 unsupported'}}}));else this.real?.postMessage(data,transfer);}
    terminate(){for(const timer of this.timers)clearTimeout(timer);this.timers.clear();this.real?.terminate();}
   };
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
    await window.__capture();window.__captureCalls=(window.__captureCalls??0)+1;
    const image=new Image();image.src=new URL('/fixtures/woman_hands.jpg',location.href).href;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=480;canvas.height=720;let tick=0;
    const draw=()=>{const c=canvas.getContext('2d');c.filter='none';c.fillStyle='#30343a';c.fillRect(0,0,480,720);const small=window.__variant==='small-blur',scale=small?.7:1;c.filter=small?'blur(1.3px)':'none';c.drawImage(image,(480-480*scale)/2+Math.sin(tick++/8)*2,(720-720*scale)/2,480*scale,720*scale);};draw();const interval=setInterval(draw,100);const stream=canvas.captureStream(10);window.__stream=stream;stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(interval));return stream;
   }});
  },{forceFallback});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
  if(await page.getByRole('checkbox',{name:/单脸手机验证/}).count()||await page.getByLabel('验证运行位置').count())throw Error('Platform toggles remain');
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('posepulse-settings-v1')).settings);if(stored.faceVerification||stored.faceBackend!=='worker'||!stored.handsOverlay)throw Error('Legacy overrides were not migrated');
  await page.getByRole('button',{name:'开启摄像头',exact:true}).click();
  const fresh=()=>page.waitForFunction(()=>{const el=document.querySelector('[data-testid="hand-status"]');return el?.getAttribute('data-hands')==='2'&&el.getAttribute('data-rendered')==='2'&&document.querySelectorAll('svg [data-feature="mesh"]').length===1;},null,{timeout:120000});
  await fresh();const first=await page.getByTestId('hand-status').innerText();const track=await page.locator('video').evaluate(v=>v.srcObject.getVideoTracks()[0].id);
  await page.evaluate(()=>window.__variant='small-blur');await page.waitForTimeout(2500);const degraded=await page.getByTestId('hand-status').innerText();await page.evaluate(()=>window.__variant='normal');await fresh();
  if(!forceFallback){
   await page.evaluate(()=>window.__resultDelay=2200);await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="hand-status"]');return el?.getAttribute('data-hands')==='2'&&el.getAttribute('data-valid')==='false'&&Number(el.getAttribute('data-age'))>2100&&el.textContent.includes('过期');},null,{timeout:20000});
   const expired=await page.getByTestId('hand-status').innerText();console.log(JSON.stringify({case:'delayed real inference output',expired}));
   await page.evaluate(()=>window.__resultDelay=0);await fresh();await page.evaluate(()=>window.__worker.onerror?.({message:'WebGL context lost (fixture)'}));await page.waitForFunction(()=>document.querySelector('[data-testid="runtime-status"]')?.getAttribute('data-backend')==='main');await fresh();
  }
  const after=await page.locator('video').evaluate(v=>v.srcObject.getVideoTracks()[0].id);if(track!==after||calls!==1)throw Error('Fallback replaced authorized camera');
  console.log(JSON.stringify({base,viewport:'390x844 touch emulation; 480x720 real canvas stream',forceFallback,first,degraded,selectedBackend:await page.getByTestId('runtime-status').getAttribute('data-backend'),captureCalls:calls,sameTrack:track===after,pageErrors:errors}));
  if(errors.length)throw Error('Browser errors');
  await page.reload();await fresh();if(calls!==2||await page.evaluate(()=>window.__captureCalls)!==1)throw Error('Reload request count changed');
  await page.getByRole('button',{name:'停止观察',exact:true}).click();await page.reload();await page.getByRole('button',{name:'开启摄像头',exact:true}).waitFor();await page.waitForTimeout(300);if(calls!==2)throw Error('Restarted after Stop');await context.close();
 }
}finally{await browser.close();}
