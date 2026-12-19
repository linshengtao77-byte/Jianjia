'use strict';
// Local mode never uploads the photo. Online mode uses small RGB frames with per-photo consent.
(()=>{
const inPage=typeof document!=='undefined';
const inNode=!inPage&&typeof module!=='undefined'&&typeof importScripts==='undefined';
let renderSurface;
if(!inPage&&!inNode)importScripts('/models/ort.wasm.min.js','/category.js');
const yieldUI=()=>inPage?new Promise(done=>setTimeout(done,0)):Promise.resolve();
function release(ctx){if(inPage){ctx.canvas.width=1;ctx.canvas.height=1}}
async function openPhoto(file){
 if(!inPage)return createImageBitmap(file,{imageOrientation:'from-image'});
 const url=URL.createObjectURL(file),img=new Image();
 try{
  await new Promise((ok,fail)=>{
   img.onload=ok;img.onerror=()=>fail(Error('浏览器没有读出照片。可以截屏后重新选择这张图。'));
   img.src=url
  });
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h)throw Error('照片没有加载完成，请重新选择。');
  const scale=Math.min(1,1600/Math.max(w,h));
  const ctx=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  ctx.drawImage(img,0,0,ctx.canvas.width,ctx.canvas.height);
  return ctx.canvas
 }finally{img.removeAttribute('src');URL.revokeObjectURL(url)}
}
function setupLocal(){
 ort.env.wasm.numThreads=1;
 ort.env.wasm.proxy=false;
 ort.env.wasm.wasmPaths=location.origin+'/models/'
}
const sessions={};let words;
let currentSignal;
function report(progress){
 if(inPage)globalThis.dispatchEvent(new CustomEvent('jj-model',{detail:progress}));
 else self.postMessage({progress})
}
async function modelBytes(name){
 const url='/models/'+name+'.onnx';
 for(let i=0;i<2;i++){
  const controller=new AbortController(),cancel=()=>controller.abort();
  let timeout,last=-1;
  const expected=({det:4745517,rec:10857958,tiny:24281512,category:63267466})[name];
  function tick(received){
   clearTimeout(timeout);timeout=setTimeout(cancel,65000);
   const percent=Math.floor(100*received/expected);
   if(percent!==last){last=percent;report({name,percent})}
  }
  if(currentSignal?.aborted)throw new DOMException('操作已取消','AbortError');
  currentSignal?.addEventListener('abort',cancel,{once:true});
  try{
   tick(0);
   const r=await fetch(url,{signal:controller.signal,cache:i?'reload':'default'});
   if(!r.ok)continue;
   if(!r.body?.getReader){
    const data=new Uint8Array(await r.arrayBuffer());
    if(data.length===expected)return data;
    continue
   }
   const bytes=new Uint8Array(expected),reader=r.body.getReader();
   let offset=0;
   for(;;){
    const {value,done}=await reader.read();if(done)break;
    if(offset+value.length>expected){await reader.cancel();offset=-1;break}
    bytes.set(value,offset);offset+=value.length;tick(offset)
   }
   if(offset===expected)return bytes
  }catch{}finally{clearTimeout(timeout);currentSignal?.removeEventListener('abort',cancel);report(null)}
 }
 throw Error('识图文件没有下载完整，请连接稳定的网络后重试。')
}
async function loadLabels(){
 if(!words){
  const t=await (await fetch('/labels.json')).json();
  const q=Int8Array.from(atob(t.embeddings),s=>s.charCodeAt(0));words={...t,v:t.names.map((_,i)=>unit(q.subarray(512*i,512*i+512)))};
 }
}
async function model(name){
 setupLocal();await loadLabels();
 if(!sessions[name]){
  if(name==='category'||name==='tiny')for(const key of ['det','rec',...(inPage?[name==='tiny'?'category':'tiny']:[])]){
   if(sessions[key]){const prior=sessions[key];delete sessions[key];await prior.release()}
  }
  sessions[name]=await ort.InferenceSession.create(await modelBytes(name),{executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:!inPage,enableMemPattern:!inPage})
 }
 return sessions[name]
}
// A family guess only expands retrieval. Never infer an exact SKU from this vocabulary.
let families;
let familyRequest;
function readFamilies(){
 return familyRequest??=fetch('/families.json').then(r=>r.json()).catch(e=>{familyRequest=null;throw e})
}
if(inPage)readFamilies().catch(()=>{});
async function familyHint(views,label){
 if(!['头戴式耳机','无线耳机','游戏手柄','鼠标','智能手表','手机'].includes(label))return '';
 try{
  if(!families){
   const t=await readFamilies(),bytes=Int8Array.from(atob(t.embeddings),s=>s.charCodeAt(0));
   families=t.names.map((s,i)=>({name:s.split('~'),v:unit(bytes.subarray(512*i,512*i+512))}))
  }
  const totals=new Map();
  for(const {name:[category,hint],v} of families){
   if(category!==label)continue;
   const score=views.reduce((s,w)=>s+dot(v,w),0)/views.length;
   const a=totals.get(hint)||[];a.push(score);totals.set(hint,a)
  }
  const list=[...totals].map(([name,s])=>({name,value:s.reduce((a,b)=>a+b)/s.length})).sort((a,b)=>b.value-a.value);
  const top=list[0];
  if(top&&top.name!==label&&top.value>.29&&top.value-list[1].value>.003)return top.name
 }catch{}
 return ''
}
function unit(vec){
 const norm=Math.sqrt(vec.reduce((sum,p)=>sum+p*p,0))||1;
 return Float32Array.from(vec,n=>n/norm)
}
function dot(a,b){let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s}
function canvas(w,h){
 if(inNode)return renderSurface(w,h);
 const surface=inPage?document.createElement('canvas'):new OffscreenCanvas(w,h);
 if(inPage){surface.width=w;surface.height=h}
 const ctx=surface.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw Error('手机暂时没有足够的绘图空间，请关闭其他网页后重试。');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.imageSmoothingQuality='high';return ctx
}
function tensor(ctx,means,devs,bgr=false){
 const {width:w,height:h}=ctx.canvas,n=w*h,rgba=ctx.getImageData(0,0,w,h).data;
 const out=new Float32Array(n*3);
 for(let c=0;c<3;c++){
  const k=bgr?2-c:c,mean=means[c],dev=devs[c];
  for(let i=0,j=k;i<n;i++,j+=4)out[c*n+i]=(rgba[j]/255-mean)/dev
 }
 return out
}
function draw(img,box,style){
 const ctx=canvas(224,224),[x,y,w,h]=box;
 const scale=224/Math.max(w,h);
 ctx.translate(112,112);
 if(style===1||style===2)ctx.rotate((style===1?1:-1)*Math.PI/15);
 if(style===3||style===4)ctx.transform(.98,(style===3?1:-1)*.085,0,1,0,0);
 ctx.drawImage(img,x,y,w,h,-w*scale/2,-h*scale/2,w*scale,h*scale);
 return ctx
}
async function vector(img,box,style=0){
 await yieldUI();
 const runner=await model('tiny');
 const ctx=draw(img,box,style);
 const rgb=tensor(ctx,[.48145466,.4578275,.40821073],[.26862954,.26130258,.27577711]);
 const v=await runner.run({pixel_values:new ort.Tensor('float32',rgb,[1,3,224,224]),input_ids:new ort.Tensor('int64',BigInt64Array.of(49406n,49407n),[1,2]),attention_mask:new ort.Tensor('int64',BigInt64Array.of(1n,1n),[1,2])},['image_embeds']);
 const raw=ctx.getImageData(0,0,224,224).data;
 release(ctx);
 return describe(raw,v.image_embeds.data,style)
}
function describe(raw,embedding,style){
 const vec=unit(embedding);
 const hist=new Float32Array(16);let color=[0,0,0],qty=0;
 for(let i=0;i<raw.length;i+=24){
  const r=raw[i],g=raw[i+1],b=raw[i+2],top=Math.max(r,g,b),bot=Math.min(r,g,b);
  if(bot>244)continue;
  const bin=top-bot<32?Math.min(4,Math.floor(top/50)):5+Math.min(10,Math.floor(11*(.5+Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b)/(Math.PI*2))));
  hist[bin]++;qty++;color[0]+=r;color[1]+=g;color[2]+=b
 }
 const shape=Float32Array.from([...vec].map(x=>x*Math.sqrt(.94)).concat([...unit(hist)].map(x=>x*Math.sqrt(.06))));
 return {v:shape,rgb:color.map(x=>Math.round(x/(qty||1))),labels:style===0?words.names.map((name,i)=>({name,score:dot(vec,words.v[i])})).sort((a,b)=>b.score-a.score).slice(0,6):[]}
}
function rectangles(pred,w,h){
 const cover=new Uint8Array(w*h),res=[],queue=new Int32Array(w*h);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x;if(pred[i]>.36)cover.fill(1,Math.max(y*w,i-4),Math.min(y*w+w,i+5))
 }
 for(let i=0;i<w*h;i++)if(cover[i]){
  let n=1,j=0,l=w,t=h,r=0,b=0;queue[0]=i;cover[i]=0;
  while(j<n){
   const pos=queue[j++],x=pos%w,y=(pos-x)/w;
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
   for(const k of [pos-1,pos+1,pos-w,pos+w])if(cover[k]){cover[k]=0;queue[n++]=k}
  }
  const d=b-t+1;if(n<22||d<3||r-l<8||r-l<d*.7||n>(w*h*.21))continue;
  const pad=Math.max(3,Math.round(d*.65));
  res.push([Math.max(0,l-pad+3),Math.max(0,t-pad),Math.min(w,r+pad-1),Math.min(h,b+pad+1)])
 }
 return res.sort((a,b)=>a[1]-b[1]||a[0]-b[0]).slice(0,55)
}
async function readText(img){
 const scale=Math.min(1024/Math.max(img.width,img.height),2);
 const w=Math.max(32,Math.round(img.width*scale/32)*32),h=Math.max(32,Math.round(img.height*scale/32)*32);
 const ctx=canvas(w,h);ctx.drawImage(img,0,0,w,h);
 const d=await model('det'),input=tensor(ctx,[.485,.456,.406],[.229,.224,.225],true);
 release(ctx);
 const result=await d.run({x:new ort.Tensor('float32',input,[1,3,h,w])});
 const boxes=rectangles(result[d.outputNames[0]].data,w,h);
 if(!boxes.length)return [];
 const rec=await model('rec'),rows=[];
 for(const [l,t,r,b] of boxes){
  const width=Math.min(640,Math.ceil((r-l)*48/(b-t))),cw=Math.max(48,Math.ceil(width/8)*8);
  const line=canvas(cw,48);
  line.drawImage(img,l*img.width/w,t*img.height/h,(r-l)*img.width/w,(b-t)*img.height/h,0,0,width,48);
  const x=tensor(line,[.5,.5,.5],[.5,.5,.5],true);
  release(line);await yieldUI();
  const prob=(await rec.run({x:new ort.Tensor('float32',x,[1,3,48,cw])}))[rec.outputNames[0]].data;
  let text='',last=0,confidence=0,count=0;
  for(let j=0;j<prob.length;j+=6625){
   let best=0;for(let k=1;k<6625;k++)if(prob[j+k]>prob[j+best])best=k;
   if(best&&best!==last){text+=words.chars[best];confidence+=prob[j+best];count++}last=best
  }
  if(text.trim()&&confidence/count>.59)rows.push({text:text.trim().normalize('NFKC'),x:l/w,y:t/h,r:r/w,b:b/h,score:confidence/count})
 }
 return rows
}
// Ignore banners near the edges and flat backgrounds when comparing dark and light variants.
function garment(img,box){
 // Estimate the fabric from the middle of the torso and sample the collar separately.
 const n=72,ctx=canvas(n,n);ctx.drawImage(img,...box,0,0,n,n);
 const data=ctx.getImageData(0,0,n,n).data;release(ctx);
 function patch(l,t,r,b){
  const rows=[];
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
   const i=4*(y*n+x);rows.push([data[i],data[i+1],data[i+2]])
  }
  const rgb=[0,1,2].map(c=>rows.map(a=>a[c]).sort((a,b)=>a-b)[rows.length>>1]);
  return {rgb,y:Math.round(rgb[0]*.25+rgb[1]*.6+rgb[2]*.15)}
 }
 const body=patch(23,37,49,57),collar=patch(27,12,45,22),[r,g,b]=body.rgb;
 const max=Math.max(r,g,b),min=Math.min(r,g,b);
 const tint=max-min<25?(body.y>191?(r-b>8?'米白色':'白色'):body.y<66?'黑色':body.y<116?'深灰色':'灰色'):
   max===b?'蓝色':max===g?'绿色':r-g>44?'红色':'棕色';
 const line=y=>{
  const panel=(patch(23,y,29,y+5).y+patch(43,y,49,y+5).y)/2;
  return Math.max(...[31,33,35,37,39].map(x=>Math.abs(panel-patch(x,y,x+2,y+5).y)))
 };
 const upper=line(25),lower=(line(39)+line(47)+line(54))/3;
 const short=collar.y+31<body.y&&upper>25&&lower<30&&upper>lower*1.8;
 return {tint,level:body.y,short,contrast:collar.y+31<body.y}
}
function subjectShade(img,box,isQuery){
 const n=72,ctx=canvas(n,n);ctx.drawImage(img,...box,0,0,n,n);
 const data=ctx.getImageData(0,0,n,n).data;release(ctx);
 const edge=[];
 for(let i=0;i<n;i+=2)edge.push(4*i,4*((n-1)*n+i),4*i*n,4*(i*n+n-1));
 const bg=[0,1,2].map(k=>edge.map(p=>data[p+k]).sort((a,b)=>a-b)[edge.length>>1]);
 const distant=(p,d)=>Math.max(Math.abs(data[p]-bg[0]),Math.abs(data[p+1]-bg[1]),Math.abs(data[p+2]-bg[2]))>d;
 const flat=edge.filter(p=>!distant(p,38)).length>edge.length*.68;
 const lum=p=>.213*data[p]+.715*data[p+1]+.072*data[p+2];
 let dark=0,light=0,total=0,ink=0,bright=0,area=0;
 for(let y=11;y<61;y++)for(let x=10;x<64;x++){
  const p=4*(y*n+x),value=lum(p);
  // Thin lettering and banner rules should not determine the shade of an object.
  const nb=[p-4,p+4,p-4*n,p+4*n];
  if(nb.filter(t=>Math.abs(lum(t)-value)<39).length<3)continue;
  const weight=x<23||y<17 ? .48:1;
  area+=weight;
  if(value<87)ink+=weight;
  if(value>165)bright+=weight;
  if(flat&&!distant(p,45))continue;
  total+=weight;
  if(value<94)dark+=weight;
  if(value>155)light+=weight
 }
 if(total<135)return 0;
 if(isQuery&&flat&&Math.min(...bg)>180&&ink/area>.20&&bright/area>.28)return -1;
 if(dark/total>.49&&light/total<.28&&ink/area>.11)return -1;
 if(light/total>.46&&dark/total<.22&&bright/area>.21)return 1;
 if(flat&&ink/area>.14&&dark/total>.4&&light/total<.22)return -1;
 return 0
}
// Estimate subject bounds only on photos with a consistent border. Preserve the full view as evidence.
function subjectBox(img,box){
 const n=72,ctx=canvas(n,n);ctx.drawImage(img,...box,0,0,n,n);
 const pix=ctx.getImageData(0,0,n,n).data,edge=[];
 for(let i=0;i<n;i+=2)edge.push(4*i,4*((n-1)*n+i),4*i*n,4*(i*n+n-1));
 const bg=[0,1,2].map(c=>edge.map(p=>pix[p+c]).sort((a,b)=>a-b)[edge.length>>1]);
 const delta=p=>Math.max(...bg.map((c,j)=>Math.abs(pix[p+j]-c)));
 if(edge.filter(p=>delta(p)<38).length<edge.length*.78)return;
 const cols=new Uint8Array(n),rows=new Uint8Array(n);let count=0;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(delta(4*(y*n+x))>=48){cols[x]++;rows[y]++;count++}
 if(count<n*n*.045||count>n*n*.74)return;
 const bounds=a=>[Math.max(0,a.findIndex(v=>v>=4)-3),Math.min(n,n-Uint8Array.from(a).reverse().findIndex(v=>v>=4)+3)];
 const [l,r]=bounds(cols),[t,b]=bounds(rows);
 if(r-l<16||b-t<16||(r-l)*(b-t)>n*n*.91)return;
 const [x,y,w,h]=box;
 return [x+w*l/n,y+h*t/n,w*(r-l)/n,h*(b-t)/n]
}
async function onlineViews(img,box,regionBox,action,signal){
 const plan=[[box,0]];
 if(regionBox)plan.push([regionBox,0]);
 if(action==='views'){
  for(let style=1;style<5;style++)plan.push([box,style]);
  if(regionBox)for(const turn of [1,2])plan.push([regionBox,turn])
 }
 const size=224*224*3,bytes=new Uint8Array(size*plan.length);
 const frames=plan.map(([bounds,style],index)=>{
  const ctx=draw(img,bounds,style),rgba=ctx.getImageData(0,0,224,224).data;
  release(ctx);
  for(let i=0,j=index*size;i<rgba.length;i+=4){
   bytes[j++]=rgba[i];bytes[j++]=rgba[i+1];bytes[j++]=rgba[i+2]
  }
  return rgba
 });
 const [values]=await Promise.all([action==='one'&&signal?listingFrames(bytes,signal):sendFrames(bytes,signal),loadLabels()]);
 return frames.map((rgba,i)=>describe(rgba,values.subarray(i*512,i*512+512),plan[i][1]))
}
// Group public listing thumbnails that are part of the same ranking request.
const batches=new WeakMap();
function listingFrames(bytes,signal){
 return new Promise((resolve,reject)=>{
  let batch=batches.get(signal);
  if(batch&&batch.length+bytes.length>8*224*224*3){batch.flush();batch=null}
  if(!batch){
   const group={length:0,jobs:[],flush(){
    clearTimeout(group.timer);batches.delete(signal);
    const data=new Uint8Array(group.length);
    for(const job of group.jobs)data.set(job.bytes,job.offset);
    sendFrames(data,signal).then(out=>{
     for(const job of group.jobs){
      const stride=512/(224*224*3);
      job.resolve(out.subarray(Math.round(job.offset*stride),Math.round((job.offset+job.bytes.length)*stride)))
     }
    },e=>{for(const job of group.jobs)job.reject(e)})
   }};
   group.timer=setTimeout(group.flush,90);batches.set(signal,group);batch=group
  }
  batch.jobs.push({bytes,offset:batch.length,resolve,reject});batch.length+=bytes.length
 })
}
async function packFrames(bytes){
 const strip=canvas(224,bytes.length/672);
 try{
  const pixels=strip.createImageData(224,strip.canvas.height),d=pixels.data;
  for(let i=0,j=0;i<bytes.length;i+=3,j+=4){d[j]=bytes[i];d[j+1]=bytes[i+1];d[j+2]=bytes[i+2];d[j+3]=255}
  strip.putImageData(pixels,0,0);
  const data=await new Promise(ok=>strip.canvas.toBlob(ok,'image/jpeg',.96));
  if(data?.type==='image/jpeg'&&data.size<bytes.length)return data
 }finally{release(strip)}
 return bytes
}
async function sendFrames(bytes,signal){
 const abort=new AbortController(),cancel=()=>abort.abort(),timer=setTimeout(cancel,40000);
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  if(signal?.aborted)cancel();
  const body=await packFrames(bytes);
  const r=await fetch('/api/vision',{method:'POST',body,signal:abort.signal,cache:'no-store',credentials:'omit',redirect:'error',
   headers:{'Content-Type':'application/octet-stream','X-Jianjia':'visual-v1','X-Frames':body===bytes?'rgb':'jpeg'}});
  if(r.status===429)throw Error('识图次数较多，请稍等一分钟再试。');
  if(!r.ok||!r.headers.get('content-type')?.startsWith('application/octet-stream'))throw Error('在线识图服务暂时不可用，请稍后重试。');
  const values=new Float32Array(await r.arrayBuffer());
  if(values.length!==bytes.length/(224*224*3)*512||!values.every(Number.isFinite))throw Error('在线识图返回不完整，请重试。');
  return values
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);bytes.fill(0)}
}
function photoGrid(img,[x,y,w,h]){
 const g=canvas(84,84),scale=84/Math.max(w,h);
 g.drawImage(img,x,y,w,h,(84-w*scale)/2,(84-h*scale)/2,w*scale,h*scale);
 const data=g.getImageData(0,0,84,84).data,grid=new Float32Array(432);
 release(g);
 for(let j=0;j<84;j++)for(let i=0;i<84;i++){
  const pos=(Math.floor(j/7)*12+Math.floor(i/7))*3;
  for(let c=0;c<3;c++)grid[pos+c]+=data[(j*84+i)*4+c]/49
 }
 return grid
}
// Detect a full-width product panel in a long shopping screenshot. Avoid treating UI
// bars or tiny product rows as the target when there is no single dominant picture.
function screenshotPanel(img,box){
 const [x,y,w,h]=box;
 if(h/w<1.64||w<260)return;
 const n=96,H=Math.min(480,Math.round(n*h/w)),ctx=canvas(n,H);
 ctx.drawImage(img,...box,0,0,n,H);
 const data=ctx.getImageData(0,0,n,H).data;release(ctx);
 const coverage=[],light=[];
 for(let j=0;j<H;j++){
  let detail=0,white=0;
  for(let i=3;i<n-3;i++){
   const k=4*(j*n+i),max=Math.max(data[k],data[k+1],data[k+2]),min=Math.min(data[k],data[k+1],data[k+2]);
   if(min>230)white++;
   // Dark interface text is usually much thinner than a product silhouette.
   if((min<213||max-min>27)&&Math.abs(data[k]-data[k+4])<47&&Math.abs(data[k+1]-data[k-3])<47)detail++
  }
  coverage.push(detail/(n-6));light.push(white/(n-6))
 }
 if(light.filter(x=>x>.72).length<H*.18)return;
 const bands=[];
 for(let i=0;i<H;i++){
  if(coverage[i]<.21)continue;
  let end=i+1;
  while(end<H&&(coverage[end]>=.16||coverage[end+1]>=.21||coverage[end+2]>=.24))end++;
  const density=coverage.slice(i,end).reduce((a,b)=>a+b,0)/(end-i);
  if(end-i>n*.31&&end-i<n*1.43&&density>.28)bands.push({start:i,end,area:(end-i)*density});
  i=end-1
 }
 bands.sort((a,b)=>b.area-a.area);
 const main=bands[0];
 if(!main||main.area<16||bands[1]?.area>main.area*.62)return;
 const panelHeight=main.end-main.start;
 const density=main.area/panelHeight;
 const lightBand=light.slice(main.start,main.end).reduce((s,l)=>s+l,0)/panelHeight;
 const size=(density>.73||density>.5&&lightBand<.22)&&panelHeight>=n*.53?panelHeight:Math.max(n,panelHeight+3);
 const top=Math.max(0,Math.min(H-size,(main.start+main.end-size)/2));
 return [x,y+top*h/H,w,size*h/H]
}
let categoryBank;
async function localClassify(img,box){
 const ctx=canvas(224,224);
 try{
  ctx.drawImage(img,...box,0,0,224,224);
  const half=[.5,.5,.5];
  const rgb=tensor(ctx,half,half);
  if(!categoryBank)categoryBank=JJCategory.prepare(await (await fetch('/categories.json')).json());
  const runner=await model('category');
  const out=await runner.run({pixel_values:new ort.Tensor('float32',rgb,[1,3,224,224])});
  return JJCategory.classify(categoryBank,out.pooler_output.data)
 }finally{release(ctx)}
}
async function onlineClassify(img,box,signal){
 const scale=Math.min(640/Math.max(box[2],box[3]),1);
 const ctx=canvas(Math.max(1,Math.round(box[2]*scale)),Math.max(1,Math.round(box[3]*scale)));
 const abort=new AbortController(),cancel=()=>abort.abort();
 const timer=setTimeout(cancel,16000);
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  if(signal?.aborted)cancel();
  ctx.drawImage(img,...box,0,0,ctx.canvas.width,ctx.canvas.height);
  const body=await new Promise(ok=>ctx.canvas.toBlob(ok,'image/jpeg',.92));
  if(!body||body.size>640*1024)return;
  const r=await fetch('/api/category',{method:'POST',headers:{'Content-Type':'image/jpeg','X-Jianjia':'category-v1'},body,
   cache:'no-store',credentials:'omit',redirect:'error',signal:abort.signal});
  if(!r.ok)return;
  const data=await r.json();
  if(data?.model!=='siglip2'||!Array.isArray(data.labels)||data.labels.length<2||data.labels.length>6||
   data.labels.some(o=>!o||typeof o.name!=='string'||!o.name||o.name.length>16||!Number.isFinite(o.score)))return;
  return data
 }finally{release(ctx);clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
async function process({file,action,region,online=false},signal){
 const img=await openPhoto(file);
 try{
  if(img.width<24||img.height<24||img.width*img.height>50000000)throw Error('请换一张商品更清晰、大小适中的照片。');
  if(action==='ocr')return online?[]:await readText(img);
  const [l,t,r,b]=region||[0,0,1,1],source=[l*img.width,t*img.height,(r-l)*img.width,(b-t)*img.height];
  const main=action==='views'&&!region?screenshotPanel(img,source):null;
  const box=main||source;
  const regionBox=subjectBox(img,box);
  const categoryJob=action==='views'?(online?onlineClassify(img,box,signal):localClassify(img,box)).catch(()=>null):null;
  const [received,strong]=await Promise.all([online?onlineViews(img,box,regionBox,action,signal):null,categoryJob]);
  if(signal?.aborted)throw new DOMException('操作已取消','AbortError');
  const embed=(bounds,style=0)=>received?received.shift():vector(img,bounds,style);
  const first=await embed(box);first.views=[first.v];if(action==='views')first.grid=photoGrid(img,box);first.cloth=garment(img,box);first.shade=subjectShade(img,box,action==='views');
  if(regionBox){
   const trimmed=await embed(regionBox);
   first.rgb=trimmed.rgb;first.focused=true;
   if(action==='views'&&!first.shade)first.shade=subjectShade(img,regionBox,true);
   if(action==='one')first.v=unit(Float32Array.from(first.v,(v,i)=>v*.63+trimmed.v[i]*.37));
   else first.views.push(trimmed.v)
  }
  if(action==='views'){
   for(let i=1;i<5;i++)first.views.push((await embed(box,i)).v);
   if(regionBox)for(const turn of [1,2])first.views.push((await embed(regionBox,turn)).v);
   // Pool multiple perspectives so a slight camera tilt does not decide the category.
   const mean=unit(Float32Array.from({length:512},(_,i)=>first.views.reduce((s,v)=>s+v[i],0)));
   const byName=new Map();
   for(let i=0;i<words.names.length;i++){
    const n=words.names[i],s=dot(mean,words.v[i]);
    if(!byName.has(n)||byName.get(n)<s)byName.set(n,s)
   }
   first.labels=[...byName].map(([name,score])=>({name,score})).sort((a,b)=>b.score-a.score).slice(0,6);
   if(strong){
    first.categoryDecision=strong;first.labels=strong.labels
   }
   first.autoPanel=!!main;
   first.smallSource=Math.max(box[2],box[3])<125;
   first.longScreen=!region&&!main&&source[3]/source[2]>1.85;
   first.familyHint=await familyHint(first.views,first.labels[0]?.name)
  }
  return first
 }finally{if(inPage){img.width=1;img.height=1}else img.close()}
}
// Background catalog builds share the crop, shade, fabric and feature computations.
if(inNode){
 module.exports=async(img,createSurface,infer)=>{
  renderSurface=createSurface;
  const box=[0,0,img.width,img.height],crop=subjectBox(img,box);
  async function encodeImage(bounds){
   const pixels=draw(img,bounds,0).getImageData(0,0,224,224).data;
   return describe(pixels,await infer(pixels),1).v
  }
  let v=await encodeImage(box);
  if(crop){
   const other=await encodeImage(crop);
   v=unit(Float32Array.from(v,(x,i)=>x*.63+other[i]*.37))
  }
  return {vector:Buffer.from(v.buffer).toString('base64'),shade:subjectShade(img,box,false),cloth:garment(img,box)}
 };
 return
}
let pending=Promise.resolve();
if(inPage){
 // Keep one inference at a time, also when several listing photos arrive together.
 let idle;
 globalThis.JJPageVision=(data,signal)=>{
  if(data.online)return process(data,signal);
  clearTimeout(idle);
  const next=pending.then(async()=>{
   if(signal?.aborted)throw new DOMException('操作已取消','AbortError');
   await yieldUI();
   currentSignal=signal;
   try{return await process(data,signal)}finally{currentSignal=undefined}
  });
  pending=next.catch(()=>{});
  const tail=pending;
  tail.then(()=>{if(tail===pending)idle=setTimeout(()=>{
   if(tail!==pending)return;
   for(const key of Object.keys(sessions)){
    const session=sessions[key];delete sessions[key];session.release().catch(()=>{})
   }
  },75000)});
  return next
 };
}else self.onmessage=({data})=>{
 pending=pending.then(async()=>{
  try{self.postMessage({id:data.id,result:await process(data)})}
  catch(err){self.postMessage({id:data.id,error:/[一-龥]/.test(err.message)?err.message:'图片处理未完成。'})}
 })
};
})();
