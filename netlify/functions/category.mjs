// Independent of the similarity service. Only one downscaled JPEG per consented photo.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import jpeg from 'jpeg-js';
import category from '../../public/category.js';
import {pixels,session,readLabels} from '../../lib/recognition.mjs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const maxSize=640*1024;
const reject=status=>new Response(null,{status,headers});
let state;
function ready(){
 return state??=(async()=>{
  const ort=createRequire(import.meta.url)(join(process.cwd(),'node_modules','onnxruntime-node','dist','index.js'));
  const [encoder,table]=await Promise.all([session(ort,'category'),readFile(join(process.cwd(),'public/categories.json'),'utf8')]);
  const bank=category.prepare(JSON.parse(table));
  return {ort,encoder,bank}
 })().catch(e=>{state=null;throw e})
}
async function recognize(img){
 const {ort,encoder,bank}=await ready();
 const input=pixels(img);
 try{
  const [v,lines]=await Promise.all([
   encoder.run({pixel_values:new ort.Tensor('float32',input,[1,3,224,224])}),
   readLabels(ort,img).catch(()=>[])
  ]);
  return category.classify(bank,v.pooler_output.data,lines)
 }finally{input.fill(0)}
}
export default async function classify(req){
 const start=Date.now(),tag=req.headers.get('x-jianjia');
 if(req.method==='GET'&&tag==='prepare-category-v1'){
  try{await ready();return new Response(null,{status:204,headers})}
  catch{return reject(503)}
 }
 if(req.method!=='POST')return reject(405);
 if(tag!=='category-v1'||req.headers.get('origin')!==new URL(req.url).origin)return reject(403);
 if(!req.body||req.headers.get('content-type')!=='image/jpeg')return reject(400);
 if(+req.headers.get('content-length')>maxSize)return reject(413);
 const raw=new Uint8Array(maxSize);
 let n=0,img;
 try{
  const reader=req.body.getReader();
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(n+value.length>maxSize){await reader.cancel();return reject(413)}
   raw.set(value,n);n+=value.length
  }
  if(n<16||raw[0]!==255||raw[1]!==216)return reject(400);
  try{img=jpeg.decode(raw.subarray(0,n),{useTArray:true,formatAsRGBA:false,tolerantDecoding:false,maxResolutionInMP:.41,maxMemoryUsageInMB:22})}
  catch{return reject(400)}
  if(Math.min(img.width,img.height)<12||Math.max(img.width,img.height)>640)return reject(400);
  const data=await recognize(img);
  return Response.json(data,{headers:{...headers,'Server-Timing':'category;dur='+(Date.now()-start)}})
 }catch{return reject(503)}
 finally{raw.fill(0);img?.data?.fill(0)}
}
export const config={path:'/api/category',rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:45}};
