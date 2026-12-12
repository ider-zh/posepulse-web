import {mkdir as mkdirArtifacts} from 'node:fs/promises';
await mkdirArtifacts('test-results',{recursive:true});
import {chromium} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const report=JSON.parse(await readFile('assets/earshot-report.json'));
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({ignoreHTTPSErrors:process.env.ALLOW_SELF_SIGNED_TEST==='1',viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(()=>{window.__previewNotifications=0;Object.defineProperty(window,'Notification',{configurable:true,value:class{static permission='granted';constructor(){window.__previewNotifications++;}}});window.__starts=0;window.__decoded=[];const Native=window.AudioContext;window.AudioContext=class extends Native{async decodeAudioData(data){const result=await super.decodeAudioData(data);window.__decoded.push({duration:result.duration,rate:result.sampleRate,channels:result.numberOfChannels});return result;}createBufferSource(){const source=super.createBufferSource(),start=source.start.bind(source);source.start=(...args)=>{window.__starts++;window.__lastDuration=source.buffer?.duration;return start(...args);};return source;}};});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 const options=await page.locator('.gesture-card select').evaluateAll(selects=>selects.flatMap(select=>[...select.options].filter(o=>o.value!=='off').map(o=>({id:o.value,label:select.getAttribute('aria-label')}))));
 if(options.length!==13||await page.locator('.gesture-illustration').count()!==7||await page.locator('[data-schematic-hand]').count()!==8)throw Error('Catalogue/SVG anatomy mismatch');
 const summary=[];
 for(const option of options){
  const expected=report.selected.find(s=>s.id===option.id);const response=await context.request.get(new URL(expected.file.replace('public/',''),base).href);const bytes=await response.body();
  if(response.status()!==200||!/audio\/mpeg/.test(response.headers()['content-type']??'')||bytes.length!==expected.bytes||createHash('sha256').update(bytes).digest('hex')!==expected.sha256)throw Error(`Invalid asset ${option.id}`);
  await page.getByLabel(option.label,{exact:true}).selectOption(option.id);const before=await page.evaluate(()=>window.__starts);const card=page.locator('.gesture-card').filter({has:page.getByLabel(option.label,{exact:true})});await card.getByRole('button',{name:/试听/}).click();await page.waitForFunction(n=>window.__starts===n+1,before);
  const duration=await page.evaluate(()=>window.__lastDuration);if(Math.abs(duration-expected.decodedMeasurements.duration)>.03)throw Error('Wrong decoded playback asset');summary.push({id:option.id,bytes:bytes.length,duration});
 }
 await page.getByRole('slider',{name:'手势音量'}).focus();await page.keyboard.press('Home');const before=await page.evaluate(()=>window.__starts);await page.getByRole('button',{name:'试听并解锁音效',exact:true}).click();await page.waitForTimeout(150);if(await page.evaluate(()=>window.__starts)!==before)throw Error('Zero volume played');
 if(await page.locator('[data-sonner-toast]').count()||await page.evaluate(()=>window.__previewNotifications||JSON.parse(localStorage.getItem('posepulse-events-v1')??'[]').length))throw Error('Sound previews created gesture alerts/logs');
 await page.reload();if(await page.getByLabel('点赞音效',{exact:true}).inputValue()!=='thumbs-chord'||await page.getByLabel('双手比心音效',{exact:true}).inputValue()!=='hearts-starlight')throw Error('Selection did not persist');if(await page.evaluate(()=>window.__starts)!==0)throw Error('Reload replayed audio');
 const horizontal=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);if(horizontal||errors.length)throw Error('Mobile layout or browser error');
 await page.locator('.gesture-panel').screenshot({path:'test-results/panel.png'});
 console.log(JSON.stringify({base,browser:'desktop Chrome touch viewport; not handset hardware',files:summary,totalBytes:report.totalBytes,actualBufferSourceStarts:before,allDecoded:true,selectionReload:true,zeroVolumeSilent:true,previewAlertsOrLogs:0,errors}));await context.close();
}finally{await browser.close();}
