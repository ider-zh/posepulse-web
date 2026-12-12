import {get as httpsGet} from 'node:https';
import {get as httpGet} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const base=process.env.FACE_CHECK_BASE??'http://127.0.0.1:5173/';
const read=url=>new Promise((resolve,reject)=>{const get=url.protocol==='https:'?httpsGet:httpGet;get(url,{rejectUnauthorized:process.env.ALLOW_SELF_SIGNED_TEST!=='1'},r=>{const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>resolve({status:r.statusCode,mime:r.headers['content-type']??'',data:Buffer.concat(chunks)}));}).on('error',reject);});
for(const asset of [JSON.parse(await readFile('assets/face-model.json')),JSON.parse(await readFile('assets/hand-model.json')),...JSON.parse(await readFile('assets/optional-models.json'))]){
 const r=await read(new URL(asset.path,base)),sha=createHash('sha256').update(r.data).digest('hex');
 if(r.status!==200||!r.mime.includes('application/octet-stream')||r.data.length!==asset.bytes||sha!==asset.sha256)throw Error(`Invalid binary ${asset.path}: ${r.status} ${r.mime} ${r.data.length}`);
 console.log(JSON.stringify({base,path:asset.path,status:r.status,mime:r.mime,bytes:r.data.length,sha256:sha}));
}
for(const path of ['', 'inference.js','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_nosimd_internal.wasm']){
 const r=await read(new URL(path,base));if(r.status!==200||!r.data.length)throw Error(`Missing ${path}`);
 if(path.endsWith('.wasm')&&(!r.mime.includes('application/wasm')||r.data.subarray(0,4).toString('hex')!=='0061736d'))throw Error('Invalid WASM');
 if(path.endsWith('.js')&&(!/javascript/.test(r.mime)||r.data.subarray(0,100).toString().includes('<!doctype')))throw Error('Worker served as HTML');
 console.log(JSON.stringify({base,path:path||'/',status:r.status,mime:r.mime,bytes:r.data.length}));
}
