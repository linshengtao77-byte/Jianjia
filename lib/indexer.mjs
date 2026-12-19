import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import jpeg from 'jpeg-js';
import {PNG} from 'pngjs';
import webp,{init as webpInit} from '@jsquash/webp/decode.js';
let decoder;
async function webImage(bytes){
 const id=bytes.toString('ascii',12,16);
 let w=0,h=0;
 if(id==='VP8 '){w=bytes.readUInt16LE(26)&16383;h=bytes.readUInt16LE(28)&16383}
 if(id==='VP8L'){const size=bytes.readUInt32LE(21);w=(size&16383)+1;h=((size>>>14)&16383)+1}
 if(id==='VP8X'){w=bytes.readUIntLE(24,3)+1;h=bytes.readUIntLE(27,3)+1}
 if(!w||!h||w*h>3000000)throw Error('image size');
 if(!decoder)decoder=WebAssembly.compile(readFileSync(resolve('node_modules/@jsquash/webp/codec/dec/webp_dec.wasm'))).then(m=>webpInit(m));
 await decoder;
 return webp(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
}
import catalog from '../netlify/functions/catalog.mjs';
import {features} from '../netlify/functions/vision.mjs';
const mkFeature=createRequire(import.meta.url)(resolve('public/vision.js'));
export const groups=JSON.parse(readFileSync(resolve('public/markets.json'),'utf8'));
const imageURL=row=>String(row.goods_image||'').replace(/^\/\//,'https://');
const internal='https://internal.invalid';
const storeName='jianjia-catalog-v1';
export {storeName};
// Only the fixed catalog vocabulary is refreshed. No user input, images, or search history.
async function quote(q){
 const r=await catalog(new Request(internal+'/api/lookup',{method:'POST',headers:{origin:internal,'x-jianjia':'web-v1'},body:JSON.stringify({q,refresh:true})}));
 if(!r.ok)throw Error('provider '+r.status);
 return r.json()
}
function surface(width,height){
 const data=new Uint8ClampedArray(width*height*4).fill(255);
 let tx=0,ty=0;
 return {translate(x,y){tx=x;ty=y},getImageData(){return {data}},drawImage(img,sx,sy,sw,sh,x,y,w,h){
  const {width:iw,height:ih,data:a}=img;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
   const u=(i+.5-x-tx)/w,v=(j+.5-y-ty)/h;
   if(u<0||v<0||u>=1||v>=1)continue;
   const px=Math.min(iw-1,Math.max(0,sx+sw*u-.5)),py=Math.min(ih-1,Math.max(0,sy+sh*v-.5));
   const ix=Math.floor(px),iy=Math.floor(py),dx=px-ix,dy=py-iy;
   const start=4*(iy*iw+ix),next=start+(ix+1<iw?4:0),row=iy+1<ih?iw*4:0;
   const at=c=>(1-dy)*((1-dx)*a[start+c]+dx*a[next+c])+dy*((1-dx)*a[start+row+c]+dx*a[next+row+c]);
   const alpha=at(3)/255;
   for(let c=0;c<3;c++)data[4*(j*width+i)+c]=at(c)*alpha+255*(1-alpha)
  }
 }}
}
async function infer(rgba){
 const rgb=new Uint8Array(224*224*3);
 for(let i=0,j=0;i<rgba.length;i+=4){rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2]}
 return features(rgb)
}
export async function makeImage(url){
 const r=await catalog(new Request(internal+'/photo?src='+encodeURIComponent(url)));
 if(!r.ok)throw Error('image '+r.status);
 const bytes=Buffer.from(await r.arrayBuffer());
 let img;
 if(bytes[0]===255&&bytes[1]===216)img=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:3,maxMemoryUsageInMB:104});
 else if(bytes[0]===137&&bytes[1]===80&&bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<2400000)img=PNG.sync.read(bytes);
 else if(bytes.toString('ascii',0,4)==='RIFF')img=await webImage(bytes);
 else throw Error('unsupported format '+bytes[0]);
 const feat=await mkFeature(img,surface,infer);
 const small=surface(84,84),s=84/Math.max(img.width,img.height),w=img.width*s,h=img.height*s;
 small.drawImage(img,0,0,img.width,img.height,(84-w)/2,(84-h)/2,w,h);
 return {...feat,hash:createHash('sha256').update(bytes).digest('hex'),at:Date.now(),
  preview:jpeg.encode({data:small.getImageData().data,width:84,height:84},74).data.toString('base64')}
}
// Average each 7x7 block of the 84px public preview. RGB, 4 bits per channel.
export function fingerprint(preview){
 const {data,width,height}=jpeg.decode(Buffer.from(preview,'base64'),{maxResolutionInMP:.02,maxMemoryUsageInMB:2});
 if(width!==84||height!==84)throw Error('preview size');
 const tmp=new Uint16Array(12*12*3),packed=Buffer.alloc(tmp.length/2);
 for(let j=0;j<84;j++)for(let i=0;i<84;i++){
  const pos=(Math.floor(j/7)*12+Math.floor(i/7))*3;
  for(let c=0;c<3;c++)tmp[pos+c]+=data[(j*84+i)*4+c]
 }
 for(let i=0;i<tmp.length;i++)packed[i>>1]|=Math.round(tmp[i]/(49*17))<<((i%2)*4);
 return packed.toString('base64')
}
function key(k,o){return k+':'+(o.goods_id||o.sku_id||o.goods_sign||o.goods_name)}
export function summarize(g){
 const all=new Set(),prices=new Map(),platforms={};
 for(const b of Object.values(g.batches))for(const [k,group] of Object.entries(b.platforms)){
  for(const o of group.items){
   const id=key(k,o);
   if(all.has(id))continue;all.add(id);platforms[k]=(platforms[k]||0)+1;
   if(+o.min_price>0)prices.set(id,+o.min_price)
  }
 }
 return {listings:all.size,priced:prices.size,pictures:Object.keys(g.images).length,platforms}
}
export async function buildGroup(name,prior={},deadline=Infinity){
 const terms=groups[name];if(!Array.isArray(terms))throw Error('unknown category');
 const batches={},images={},attempt=Date.now(),failed=[],urls=new Set();
 const results=await Promise.allSettled(terms.map(q=>deadline===Infinity&&prior.batches?.[q]&&Date.now()-prior.batches[q].time<300000?prior.batches[q]:quote(q)));
 for(const [i,result] of results.entries()){
  const term=terms[i],previous=prior.batches?.[term];
  const b=result.status==='fulfilled'?result.value:null;
  if(!b||!Object.values(b.platforms).some(p=>p.items.length))failed.push(term);
  if(b&&Object.values(b.platforms).some(p=>p.items.length))batches[term]=b;
  else if(previous&&attempt-previous.time<75*60000)batches[term]=previous;
  else if(b)batches[term]=b
 }
 if(!Object.keys(batches).length)throw Error('catalog source unavailable');
 for(const b of Object.values(batches))for(const group of Object.values(b.platforms))for(const row of group.items){
  const url=imageURL(row);if(!url)continue;
  if(prior.images?.[url]&&attempt-prior.images[url].at<86400000)images[url]=prior.images[url];else urls.add(url)
 }
 const failures={},queue=[...urls];
 async function take(){
  while(queue.length&&Date.now()<deadline){
   const url=queue.shift();
   try{images[url]=await makeImage(url)}
   catch(e){const type=e.message.startsWith('unsupported')?e.message.slice(0,23):'image unavailable';failures[type]=(failures[type]||0)+1}
  }
 }
 await Promise.all(Array.from({length:6},take));
 for(const img of Object.values(images))if(!img.grid&&img.preview)img.grid=fingerprint(img.preview);
 const current={format:1,name,attempt,built:Date.now(),batches,images,failed,failures,pending:queue.length};
 const daily={};
 for(const b of Object.values(batches))for(const [k,g] of Object.entries(b.platforms))for(const o of g.items){
  if(+o.min_price>0)daily[key(k,o)]=+o.min_price
 }
 const day=new Date(attempt).toISOString().slice(0,10);
 current.history=Object.fromEntries(Object.entries({...prior.history,[day]:daily}).sort().slice(-7));
 return current
}
