// Bounded, in-memory inference on the user-selected crop. Never persist source pixels or OCR output.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

const root=process.cwd();
const models=join(root,'public','models');
const sessions=new Map();
let dictionary;
export function session(ort,name){
 if(!sessions.has(name)){
  const path=join(models,name+'.onnx');
  const ready=ort.InferenceSession.create(path,{executionProviders:['cpu'],intraOpNumThreads:1,interOpNumThreads:1,executionMode:'sequential'}).catch(e=>{sessions.delete(name);throw e});
  sessions.set(name,ready)
 }
 return sessions.get(name)
}
function floats(img,rect,width,height,mean,scale,bgr){
 const {data,width:w,height:h}=img;
 const stride=data.length/(w*h),[l,t,r,b]=rect,plane=width*height;
 const buf=new Float32Array(plane*3);
 const dx=(r-l)/width,dy=(b-t)/height;
 for(let y=0;y<height;y++){
  const v=Math.min(h-1,Math.max(0,t+(y+.5)*dy-.5)),j=Math.floor(v),fy=v-j;
  const step=j<h-1?w*stride:0;
  for(let x=0;x<width;x++){
   const u=Math.min(w-1,Math.max(0,l+(x+.5)*dx-.5)),i=Math.floor(u),fx=u-i;
   const start=(j*w+i)*stride,next=i<w-1?stride:0;
   for(let c=0;c<3;c++){
    const a=start+(bgr?2-c:c),d=a+step;
    const value=(1-fy)*((1-fx)*data[a]+fx*data[a+next])+fy*((1-fx)*data[d]+fx*data[d+next]);
    buf[c*plane+y*width+x]=(value/255-mean[c])/scale[c]
   }
  }
 }
 return buf
}
const half=[.5,.5,.5];
export function pixels(img,bounds=[0,0,img.width,img.height]){
 return floats(img,bounds,224,224,half,half,false)
}
function regions(pred,w,h){
 const cover=new Uint8Array(w*h),queue=new Int32Array(w*h),out=[];
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const p=y*w+x;
  if(pred[p]>.38)cover.fill(1,Math.max(y*w,p-3),Math.min(y*w+w,p+4))
 }
 for(let i=0;i<w*h;i++)if(cover[i]){
  let count=1,l=w,t=h,r=0,b=0;queue[0]=i;cover[i]=0;
  for(let j=0;j<count;j++){
   const p=queue[j],x=p%w,y=(p-x)/w;
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
   if(x>0&&cover[p-1]){cover[p-1]=0;queue[count++]=p-1}
   if(x+1<w&&cover[p+1]){cover[p+1]=0;queue[count++]=p+1}
   if(cover[p-w]){cover[p-w]=0;queue[count++]=p-w}
   if(cover[p+w]){cover[p+w]=0;queue[count++]=p+w}
  }
  const d=b-t+1;
  if(count<23||d<4||r-l<11||r-l<d*.95||count>w*h*.16)continue;
  const pad=Math.max(3,Math.round(d*.62));
  out.push({rect:[Math.max(0,l-pad+3)/w,Math.max(0,t-pad)/h,Math.min(w,r+pad-1)/w,Math.min(h,b+pad+1)/h],priority:d*Math.min(2,(r-l)/(d*4))})
 }
 return out.sort((a,b)=>b.priority-a.priority).slice(0,12).map(o=>o.rect)
}
export async function readLabels(ort,img){
 const {width:w,height:h}=img;
 const resize=Math.min(576/Math.max(w,h),1.4);
 const W=Math.max(32,Math.round(w*resize/32)*32),H=Math.max(32,Math.round(h*resize/32)*32);
 if(!dictionary)dictionary=JSON.parse(await readFile(join(root,'public','labels.json'),'utf8')).chars;
 const det=await session(ort,'det');
 const input=floats(img,[0,0,w,h],W,H,[.485,.456,.406],[.229,.224,.225],true);
 const m=await det.run({x:new ort.Tensor('float32',input,[1,3,H,W])});
 const boxes=regions(m[det.outputNames[0]].data,W,H);
 if(!boxes.length)return [];
 const rec=await session(ort,'rec'),lines=[];
 for(const [l,t,r,b] of boxes){
  const width=Math.min(576,Math.max(48,Math.ceil(48*(r-l)*w/((b-t)*h)/8)*8));
  const line=floats(img,[l*w,t*h,r*w,b*h],width,48,half,half,true);
  const output=await rec.run({x:new ort.Tensor('float32',line,[1,3,48,width])});
  const p=output[rec.outputNames[0]].data;
  let prev=0,count=0,conf=0,text='';
  for(let i=0;i<p.length;i+=dictionary.length){
   let best=0;
   for(let j=1;j<dictionary.length;j++)if(p[i+j]>p[i+best])best=j;
   if(best&&prev!==best){text+=dictionary[best];conf+=p[i+best];count++}
   prev=best
  }
  if(count>=2&&conf/count>.72)lines.push({text:text.normalize('NFKC').trim(),score:conf/count,x:l,y:t,r,b})
 }
 return lines
}
