// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {EventSnapshots,captureFreshFrame,type SnapshotDirectory} from './event-snapshots';
const event={id:'sip-1',kind:'drink' as const,at:Date.UTC(2026,11,12,6),message:'drink'};
function directory(permission='granted',fail=false){
 const write=vi.fn(async()=>{if(fail)throw Error('disk full');}),close=vi.fn(async()=>{}),abort=vi.fn(async()=>{}),folders:string[]=[],files:string[]=[];
 const dir:SnapshotDirectory={name:'chosen',queryPermission:vi.fn(async()=>permission),getDirectoryHandle:vi.fn(async name=>{folders.push(name);return dir;}),getFileHandle:vi.fn(async name=>{files.push(name);return {createWritable:async()=>({write,close,abort})};})};
 return {dir,write,close,abort,folders,files};
}
afterEach(()=>{delete (window as Window&{showDirectoryPicker?:unknown}).showDirectoryPicker;vi.restoreAllMocks();});
it('starts disabled, never asks for permission implicitly, writes by date/type after a click choice',async()=>{
 const port=directory(),picker=vi.fn(async()=>port.dir);Object.assign(window,{showDirectoryPicker:picker});const s=new EventSnapshots();
 expect((await s.save(event,Promise.resolve(new Blob(['jpeg'])))).status).toBe('skipped');expect(picker).not.toHaveBeenCalled();
 await s.choose();expect(picker).toHaveBeenCalledOnce();expect((await s.save(event,Promise.resolve(new Blob(['jpeg'])))).status).toBe('saved');
 expect(port.folders).toEqual(['2026-12-12','drink']);expect(port.files[0]).toMatch(/sip-1\.jpg$/);expect(port.write).toHaveBeenCalledOnce();expect(port.close).toHaveBeenCalledOnce();
 s.disable();expect(s.enabled).toBe(false);expect(new EventSnapshots().enabled).toBe(false);
});
it('handles unsupported browsers and cancelled or denied pickers without enabling capture',async()=>{
 const s=new EventSnapshots();expect(await s.choose()).toBe(false);expect(s.message).toContain('不支持');
 Object.assign(window,{showDirectoryPicker:vi.fn(async()=>{throw new DOMException('cancel','AbortError');})});expect(await s.choose()).toBe(false);expect(s.message).toContain('取消');
 Object.assign(window,{showDirectoryPicker:vi.fn(async()=>{throw new DOMException('denied','NotAllowedError');})});expect(await s.choose()).toBe(false);expect(s.enabled).toBe(false);
});
it.each(['denied','full'] as const)('reports %s writes without throwing or losing event delivery',async mode=>{
 const port=directory(mode==='denied'?'denied':'granted',mode==='full'),s=new EventSnapshots();s.enabled=true;s.directory=port.dir;
 expect((await s.save(event,Promise.resolve(new Blob(['jpeg'])))).status).toBe('failed');
 if(mode==='denied')expect(port.write).not.toHaveBeenCalled();else expect(port.abort).toHaveBeenCalledOnce();
});
it('skips stale frames and stops pending capture when disabled before encoding completes',async()=>{
 const port=directory(),s=new EventSnapshots();s.enabled=true;s.directory=port.dir;
 expect((await s.save(event,Promise.resolve(null))).status).toBe('skipped');
 let finish!:(b:Blob)=>void;const result=s.save(event,new Promise(resolve=>{finish=resolve;}));s.disable();finish(new Blob(['jpeg']));expect((await result).status).toBe('skipped');expect(port.write).not.toHaveBeenCalled();
 expect(await captureFreshFrame(null,0,1000)).toBeNull();
 const video={readyState:2,videoWidth:320,videoHeight:240} as HTMLVideoElement;
 expect(await captureFreshFrame(video,0,1000,1001)).toBeNull();expect(await captureFreshFrame(video,200,1000,100)).toBeNull();
});
