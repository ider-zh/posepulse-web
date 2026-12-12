import {mkdir as mkdirArtifacts} from 'node:fs/promises';
await mkdirArtifacts('test-results',{recursive:true});
import {chromium} from '@playwright/test';
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({ignoreHTTPSErrors:process.env.ALLOW_SELF_SIGNED_TEST==='1',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{
  localStorage.setItem('posepulse-settings-v1',JSON.stringify({version:1,settings:{count:false,empty:false,overlap:false,ratio:false,handsOverlay:true,gestureRecognition:true}}));
  window.__notifications=[];window.__notificationRequests=0;window.__positiveFrames=0;
  window.__toastIds=[];document.addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{for(const element of document.querySelectorAll('[data-sonner-toast]')){const id=element.getAttribute('data-testid');if(id&&!window.__toastIds.includes(id))window.__toastIds.push(id);}}).observe(document.body,{childList:true,subtree:true});});
  Object.defineProperty(window,'Notification',{configurable:true,value:class{static permission='granted';static requestPermission(){window.__notificationRequests++;return Promise.resolve('granted');}constructor(title,options){window.__notifications.push({title,...options});}}});
  window.__variant='thumbs_down';window.__captureCalls=0;window.__plays=0;
  const NativeAudio=window.AudioContext;window.AudioContext=class extends NativeAudio{createBufferSource(){const s=super.createBufferSource(),start=s.start.bind(s);s.start=(...a)=>{window.__plays++;return start(...a);};return s;}};
  const NativeWorker=window.Worker;window.Worker=class{onmessage=null;onerror=null;constructor(url,opts){this.real=new NativeWorker(url,opts);this.real.onmessage=e=>{if(e.data.type==='result'){window.__hands=e.data.observation.models.hands;window.__frame=e.data.observation.frame;window.__latestEvidence=e.data.observation.evidence;window.__objectsStatus=e.data.observation.models.objects.status;if(e.data.observation.evidence.people>0&&performance.now()-e.data.observation.frame.capturedAtMs<e.data.observation.validForMs)window.__positiveFrames++;}this.onmessage?.(e);};this.real.onerror=e=>this.onerror?.(e);}postMessage(data,transfer){this.real.postMessage(data,transfer);}terminate(){this.real.terminate();}};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   window.__captureCalls++;const images={};for(const name of ['thumbs_up','thumbs_down','pointing_up','victory','person-pose']){const image=new Image();image.src=`/fixtures/${name}.jpg`;await image.decode();images[name]=image;}
   const c=document.createElement('canvas');c.width=480;c.height=640;const ctx=c.getContext('2d');let tick=0;
   const draw=()=>{tick++;ctx.fillStyle=window.__variant==='blank'?`rgb(${52+tick%2},${52+tick%2},${52+tick%2})`:'#353535';ctx.fillRect(0,0,480,640);const image=images[window.__variant];if(image){const scale=Math.min(480/image.width,640/image.height);ctx.drawImage(image,(480-image.width*scale)/2+Math.sin(tick/10),(640-image.height*scale)/2,image.width*scale,image.height*scale);}};
   draw();const timer=setInterval(draw,100),stream=c.captureStream(10);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
  }});
 });
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 await page.getByLabel('食指向上音效',{exact:true}).selectOption('point-focus');await page.getByLabel('V 字手势音效',{exact:true}).selectOption('peace-twinkle');
 await page.getByRole('checkbox',{name:'手势音效',exact:true}).click();await page.getByRole('button',{name:'试听并解锁音效',exact:true}).click();await page.getByRole('button',{name:'开启摄像头',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-testid="hand-status"]')?.getAttribute('data-hands')==='1',null,{timeout:120000});
 const entries=()=>page.locator('.history li[data-event-id]').count();await page.waitForTimeout(1800);if(await entries())throw Error('Thumb down false positive');
 const confirmed=async(variant,count,kind)=>{await page.evaluate(v=>window.__variant=v,variant);try{await page.waitForFunction(n=>document.querySelectorAll('.history li[data-event-id]').length===n,count,{timeout:30000});}catch(error){console.log('failure diagnostics',await page.evaluate(async()=>{const {gestureCandidate}=await import('/src/gestures.ts');return {candidate:gestureCandidate(window.__hands.value??[],window.__frame.width,window.__frame.height),status:document.querySelector('[data-testid="gesture-live"]')?.textContent};}));throw error;}try{await page.waitForFunction(k=>document.querySelector(`[data-gesture="${k}"]`)?.getAttribute('data-confirmed')==='true',kind);}catch(error){console.log('live confirmation diagnostics',await page.evaluate(()=>({live:document.querySelector('[data-testid="gesture-live"]')?.textContent,hand:document.querySelector('[data-testid="hand-status"]')?.textContent,events:localStorage.getItem('posepulse-events-v1'),cards:[...document.querySelectorAll('[data-gesture]')].map(e=>({gesture:e.dataset.gesture,confirmed:e.dataset.confirmed})),evidence:window.__latestEvidence,errors:window.__errors})));throw error;}};
 await confirmed('thumbs_up',1,'thumbs_up');const animation=await page.locator('.effect-thumbs_up').evaluate(el=>getComputedStyle(el).animationName);if(animation!=='none')throw Error('Reduced motion ignored');
 const firstId=await page.evaluate(()=>JSON.parse(localStorage.getItem('posepulse-events-v1'))[0].id),firstToast=page.getByTestId(`event-toast-${firstId}`);await firstToast.waitFor({state:'visible'});
 const toastStyle=await firstToast.evaluate(el=>({animation:getComputedStyle(el).animationName,transition:getComputedStyle(el).transitionDuration,background:getComputedStyle(el).backgroundColor}));
 const cameraControlsClear=await firstToast.evaluate(el=>{const toast=el.getBoundingClientRect(),button=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('停止观察')).getBoundingClientRect();return toast.right<=button.left||toast.left>=button.right||toast.bottom<=button.top||toast.top>=button.bottom;});
 if(!cameraControlsClear||toastStyle.animation!=='none'||toastStyle.transition!=='0s'||toastStyle.background==='rgba(0, 0, 0, 0)')throw Error('Toast placement/theme/reduced motion failed');
 if(await page.locator('section[aria-label="事件通知（Alt+T 聚焦）"]').count()!==1)throw Error('Multiple Toaster roots');
 await page.screenshot({path:'test-results/sonner-gesture.png'});
 if(await page.evaluate(()=>window.__notifications.length)!==1)throw Error('First gesture notification missing');
 await page.waitForTimeout(1400);if(await entries()!==1||await page.evaluate(()=>window.__notifications.length)!==1)throw Error('Held gesture repeated');
 await confirmed('pointing_up',2,'pointing_up');await confirmed('victory',3,'peace');
 await page.evaluate(()=>window.__variant='blank');await page.waitForTimeout(1800);await confirmed('thumbs_up',4,'thumbs_up');await page.waitForTimeout(100);
 // Exercise a real non-gesture event through the same app: person present, then genuinely empty fixture frames.
 await page.getByRole('checkbox',{name:/识别手势/}).uncheck();await page.getByRole('checkbox',{name:/当前人数/}).check();await page.getByRole('checkbox',{name:/离开与画面无人/}).check();await page.evaluate(()=>window.__variant='person-pose');
 await page.waitForFunction(()=>[...document.querySelectorAll('.stat')].find(s=>s.textContent.includes('当前人数'))?.querySelector('strong')?.firstChild?.textContent?.trim()?.match(/^[1-9]/),null,{timeout:120000});
 await page.waitForFunction(()=>window.__positiveFrames>=4,null,{timeout:30000});
 await page.evaluate(()=>window.__variant='blank');try{await page.waitForFunction(()=>document.querySelectorAll('.history li[data-event-id]').length===5,null,{timeout:15000});}catch(error){console.log('empty fixture diagnostics',await page.evaluate(()=>({stats:[...document.querySelectorAll('.stat')].map(s=>s.textContent),evidence:window.__latestEvidence,objects:window.__objectsStatus,age:performance.now()-window.__frame.capturedAtMs,camera:document.querySelector('.camera-panel')?.textContent.slice(0,500)})));throw error;}
 const behaviorId=await page.evaluate(()=>JSON.parse(localStorage.getItem('posepulse-events-v1'))[0].id);const behaviorToast=page.getByTestId(`event-toast-${behaviorId}`);await behaviorToast.waitFor({state:'visible'});if(await behaviorToast.getAttribute('data-type')!=='info')throw Error('Behavior did not use real Sonner');await page.screenshot({path:'test-results/sonner-behavior.png'});
 const result=await page.evaluate(()=>({captureCalls:window.__captureCalls,bufferPlays:window.__plays,notificationAttempts:window.__notifications.length,permissionPrompts:window.__notificationRequests}));
 await page.getByRole('button',{name:/查看手势记录/}).click();if(await page.getByLabel('事件记录筛选').inputValue()!=='gestures'||await entries()!==4)throw Error('Gesture quick view duplicated/lost rows');
 const rows=await page.evaluate(()=>JSON.parse(localStorage.getItem('posepulse-events-v1')));if(rows.length!==5||rows.some(e=>Object.keys(e).sort().join(',')!=='at,id,kind,message'))throw Error('Persisted log schema drift');
 const sonnerEvents=await page.evaluate(()=>window.__toastIds.length);if(sonnerEvents!==5)throw Error('Duplicate or missing Sonner events');
 console.log(JSON.stringify({base,evidence:'desktop Chrome touch viewport; real HandLandmarker + ObjectDetector and Sonner; native notification API mocked, not OS delivery or handset',gestureEpisodes:4,behaviorEpisodes:1,sonnerEvents,toastStyle,cameraControlsClear,oneToasterRoot:true,reducedMotion:animation,gestureQuickView:true,...result,errors}));
 if(result.captureCalls!==1||result.bufferPlays!==5||result.permissionPrompts||result.notificationAttempts<1||result.notificationAttempts>5||errors.length)throw Error('Audio/capture/event integration failed');
 await page.getByRole('button',{name:'停止观察',exact:true}).click();await page.reload();await page.waitForFunction(()=>document.querySelectorAll('.history li[data-event-id]').length===5);await page.waitForTimeout(200);
 if(await page.locator('[data-sonner-toast]').count()||await page.evaluate(()=>window.__notifications.length||window.__plays||window.__notificationRequests))throw Error('Reload replayed old history alerts');
 console.log(JSON.stringify({persistedGestureRows:4,persistedBehaviorRows:1,startupReplay:false}));await context.close();
}finally{await browser.close();}
