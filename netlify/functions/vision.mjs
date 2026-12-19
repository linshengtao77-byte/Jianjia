// Only bounded thumbnail strips are accepted. No external calls or persistent image store.
import jpeg from 'jpeg-js';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const pixels=224*224, frame=pixels*3, max=8*frame;
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const failure=(status,error)=>Response.json({error},{status,headers});
let runtime,baseline,vocabulary;
async function load(native=true){
 const dir=join(process.cwd(),'public','models');
 if(native&&process.env.JIANJIA_WASM!=='1'){
  try{
   const ort=createRequire(import.meta.url)(join(process.cwd(),'node_modules','onnxruntime-node','dist','index.js'));
   const session=await ort.InferenceSession.create(join(dir,'tiny.onnx'),{
    executionProviders:['cpu'],intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential'
   });
   return {ort,session,kind:'cpu'}
  }catch{console.warn('Native runtime unavailable, using bundled WASM')}
 }
 const ort=createRequire(import.meta.url)(join(dir,'ort.wasm.min.js'));
 ort.env.wasm.numThreads=1;
 ort.env.wasm.wasmPaths=pathToFileURL(dir+'/').href;
 ort.env.wasm.wasmBinary=await readFile(join(dir,'ort-wasm-simd-threaded.wasm'));
 const session=await ort.InferenceSession.create(await readFile(join(dir,'tiny.onnx')),{executionProviders:['wasm']});
 return {ort,session,kind:'wasm'}
}
function ready(){
 return runtime??=load().catch(e=>{runtime=undefined;throw e})
}
async function ambiguous(output){
 if(!vocabulary){
  const data=JSON.parse(await readFile(join(process.cwd(),'public','labels.json'),'utf8'));
  const bytes=new Int8Array(Buffer.from(data.embeddings,'base64'));
  vocabulary=data.names.map((name,i)=>{
   const v=bytes.subarray(i*512,(i+1)*512);
   return {name,v,length:Math.sqrt(v.reduce((s,x)=>s+x*x,0))}
  })
 }
 // Use the same normalized mean of all perspectives as the client.
 const mean=new Float64Array(512);
 for(let p=0;p<output.length;p+=512){
  const v=output.subarray(p,p+512),length=Math.sqrt(v.reduce((s,x)=>s+x*x,0))||1;
  for(let i=0;i<512;i++)mean[i]+=v[i]/length
 }
 const norm=Math.sqrt(mean.reduce((s,x)=>s+x*x,0))||1;
 const scores=new Map();
 for(const {name,v,length} of vocabulary){
  const score=v.reduce((s,x,i)=>s+x*mean[i],0)/(norm*length);
  scores.set(name,Math.max(scores.get(name)??-1,score))
 }
 const [best,second]=[...scores.values()].sort((a,b)=>b-a);
 return !Number.isFinite(best)||best-second<.012||Math.abs(best-.285)<.006
}
export async function features(bytes,online=false){
 if(!online)baseline??=load(false).catch(e=>{baseline=undefined;throw e});
 const {ort,session,kind}=await (online?ready():baseline);
 const output=new Float32Array(512*bytes.byteLength/frame);
 const means=[.48145466,.4578275,.40821073],std=[.26862954,.26130258,.27577711];
 for(let offset=0;offset<bytes.length;offset+=frame){
  const input=new Float32Array(frame);
  for(let c=0;c<3;c++)for(let i=0;i<pixels;i++)input[c*pixels+i]=(bytes[offset+i*3+c]/255-means[c])/std[c];
  const result=await session.run({pixel_values:new ort.Tensor('float32',input,[1,3,224,224]),input_ids:new ort.Tensor('int64',BigInt64Array.of(49406n,49407n),[1,2]),attention_mask:new ort.Tensor('int64',BigInt64Array.of(1n,1n),[1,2])},kind==='cpu'?undefined:['image_embeds']);
  output.set(result.image_embeds.data,offset/frame*512)
 }
 if(kind==='cpu'&&await ambiguous(output))return features(bytes);
 return output
}
export default async function handle(req){
 const started=Date.now();
 if(req.method==='GET'&&req.headers.get('x-jianjia')==='prepare-v1'){
  try{
   const {kind}=await ready();
   return new Response(null,{status:204,headers:{...headers,'Server-Timing':kind+';dur='+(Date.now()-started)}})
  }catch{return failure(503,'识图服务正在恢复。')}
 }
 if(req.method!=='POST')return failure(405,'请从见价上传商品图。');
 if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('x-jianjia')!=='visual-v1')return failure(403,'请在见价页面使用在线识图。');
 if(req.headers.get('content-type')!=='application/octet-stream'||!req.body)return failure(400,'图片格式不符。');
 const length=Number(req.headers.get('content-length'));
 if(length>max)return failure(413,'请框选单件商品。');
 const raw=new Uint8Array(max);let n=0;
 try{
  const reader=req.body.getReader();
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(n+value.length>max){await reader.cancel();return failure(413,'图片过大。')}
   raw.set(value,n);n+=value.length
  }
  if(req.headers.get('x-frames')==='jpeg'){
   let decoded;
   try{decoded=jpeg.decode(raw.subarray(0,n),{useTArray:true,formatAsRGBA:false,tolerantDecoding:false,maxResolutionInMP:.402,maxMemoryUsageInMB:16})}
   catch{return failure(400,'缩略图不完整。')}
   if(decoded.width!==224||decoded.height%224||decoded.height>1792||!decoded.height)return failure(400,'缩略图尺寸不符。');
   n=decoded.data.length;raw.set(decoded.data);decoded.data.fill(0)
  }
  if(!n||n%frame)return failure(400,'缩略图不完整。');
  const decoded=Date.now(),{kind}=await ready(),loaded=Date.now();
  const v=await features(raw.subarray(0,n),true);
  const timing='decode;dur='+(decoded-started)+', init;dur='+(loaded-decoded)+', '+kind+';dur='+(Date.now()-loaded);
  return new Response(v.buffer,{headers:{...headers,'Server-Timing':timing,'Content-Type':'application/octet-stream'}})
 }catch{return failure(503,'在线识图暂时不可用，请稍后重试。')}
 finally{raw.fill(0)}
}
export const config={path:'/api/vision',rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:90}};
