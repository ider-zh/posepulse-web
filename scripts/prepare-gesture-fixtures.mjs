import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const fixtures={thumbs_up:[28894,'2aee0e3a69ba5f0d3287597e61d265f4f3ac2a44ccec198dddd2639b0c8ef7ba'],thumbs_down:[46651,'080b589bf3b91ba10cc6c03645be3b5b491a8ca8c8f7d65b5f32c563ae266af9'],pointing_up:[36757,'f4a701316b63dd8fa56e622f2b3042766369ccc189f0d89513f803cd985b993b'],victory:[19125,'6ac265f3ace6a6c4ac4a9079b63fcce4ab6517272afb1e430857f55ef324fde6'],'person-pose':[44100,'c8a830ed683c0276d713dd5aeda28f415f10cd6291972084a40d0d8b934ed62b','https://storage.googleapis.com/mediapipe-assets/pose.jpg']};
await mkdir('public/fixtures',{recursive:true});
for(const [name,[bytes,sha,url]] of Object.entries(fixtures)){
 const path=`public/fixtures/${name}.jpg`;let data;try{data=await readFile(path);}catch{}
 const valid=b=>b?.length===bytes&&createHash('sha256').update(b).digest('hex')===sha;
 if(!valid(data)){const r=await fetch(url??`https://storage.googleapis.com/mediapipe-tasks/gesture_recognizer/${name}.jpg`);if(!r.ok)throw Error(`${name}: HTTP ${r.status}`);data=Buffer.from(await r.arrayBuffer());if(!valid(data))throw Error(`${name}: hash mismatch`);await writeFile(path,data);}
 console.log(`${path}: ${bytes} bytes / ${sha}`);
}
