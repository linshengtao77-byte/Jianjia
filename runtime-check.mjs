import {readFileSync} from 'node:fs';
import jpeg from 'jpeg-js';
import assert from 'node:assert/strict';
const run=async type=>{
 process.env.JIANJIA_WASM=type==='cpu'?'0':'1';
 const m=await import('./netlify/functions/vision.mjs?'+type);
 const response=await m.default(new Request('https://example.org/api/vision',{headers:{'x-jianjia':'prepare-v1'}}));
 assert.ok(response.headers.get('server-timing')?.startsWith(type));
 return m.features
};
const cpu=await run('cpu'),wasm=await run('wasm');
const images=[readFileSync('public/assets/headphone.jpg')];
for(const name of ['audio','apparel','office','daily']){
 const data=JSON.parse(readFileSync('.netlify/data/'+name+'.json'));
 for(const im of Object.values(data.images).slice(0,6))images.push(Buffer.from(im.preview,'base64'))
}
const times=[0,0],test=async (fn,bytes,i)=>{
 const start=performance.now(),result=await fn(bytes,true);
 times[i]+=performance.now()-start;return result
};
const bank=JSON.parse(readFileSync('public/labels.json'));
const flat=new Int8Array(Buffer.from(bank.embeddings,'base64'));
const labels=bank.names.map((name,i)=>{
 const v=flat.subarray(i*512,(i+1)*512);
 return {name,v,norm:Math.sqrt(v.reduce((s,x)=>s+x*x,0))}
});
const rank=a=>labels.map(({name,v,norm})=>({name,score:v.reduce((s,x,i)=>s+x*a[i],0)/norm})).sort((a,b)=>b.score-a.score)[0].name;
let worst=1,changed=0;
for(const image of images){
 const {data,width,height}=jpeg.decode(image,{formatAsRGBA:false});
 const bytes=Buffer.alloc(224*224*3);
 for(let i=0;i<224*224;i++){
  const offset=(Math.floor(i/224*height/224)*width+Math.floor((i%224)*width/224))*3;
  data.copy(bytes,3*i,offset,offset+3)
 }
 const a=await test(cpu,bytes,0),b=await test(wasm,bytes,1);
 if(rank(a)!==rank(b)){console.log(rank(a),rank(b));changed++}
 const dot=(u,v)=>u.reduce((s,x,i)=>s+x*v[i],0);
 const similarity=dot(a,b)/Math.sqrt(dot(a,a)*dot(b,b));worst=Math.min(worst,similarity)
}
console.log({changed,samples:images.length,worstCosine:worst,cpuMs:times[0],wasmMs:times[1]});
assert.equal(changed,0);assert.ok(worst>.995);
