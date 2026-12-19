'use strict';
// Only an explicitly selected photo is eligible for online inference.
const JJEngine=(()=>{
const {brand,models,family,clean,compact,shops,specs}=JJShop;
const sessions=new Map(),vectors=new WeakMap(),tasks=new Map();
let seq=0,worker,lastUsed;
const storageKey='jianjia.public-pictures.v2',week=7*86400000,maxRows=240,ttl=20*60000;
const aborted=()=>new DOMException('操作已取消','AbortError');
function active(signal){if(signal?.aborted)throw aborted()}
function shutdown(msg){
 clearTimeout(lastUsed);worker?.terminate();worker=null;
 for(const rec of [...tasks.values()])rec.finish({error:msg});
}
// iPhone / iPad browsers can expose OffscreenCanvas while Worker image decoding still fails.
const consented=new WeakSet();
let drawingRuntime;
async function onlineVision(file,action,signal,region){
 active(signal);
 if(!drawingRuntime)drawingRuntime=(async()=>{
  if(!globalThis.JJPageVision)await script('./vision.js');
  if(!globalThis.JJPageVision)throw Error('未加载识图程序，请刷新页面。')
 })().catch(e=>{drawingRuntime=null;throw e});
 try{
  await drawingRuntime;active(signal);
  const result=await globalThis.JJPageVision({file,action,region,online:true},signal);
  active(signal);
  if(action==='views'&&!region)vectors.set(file,result);
  return result
 }catch(e){
  active(signal);
  if(/[一-龥]/.test(e.message))throw e;
  throw Error('在线识图连接中断。请检查网络，再点在线识图。')
 }
}
let pageRuntime,preferPage=typeof navigator!=='undefined'&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
const visionReady=()=>!!globalThis.WebAssembly&&!!globalThis.BigInt64Array;
function script(src){
 return new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=src;
  s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('识图程序下载失败，请检查网络后重试。'))};
  document.head.append(s)
 })
}
async function pageVision(file,action,signal,region){
 if(!pageRuntime)pageRuntime=(async()=>{
  if(!globalThis.ort)await script('./models/ort.wasm.min.js');
  if(!globalThis.JJPageVision)await script('./vision.js');
  if(!globalThis.JJPageVision)throw Error('识图程序没有启动，请刷新后重试。')
 })().catch(e=>{pageRuntime=null;throw e});
 try{
  await pageRuntime;active(signal);
  const result=await globalThis.JJPageVision({file,action,region},signal);
  active(signal);
  if(action==='views'&&!region)vectors.set(file,result);
  return result
 }catch(e){
  active(signal);
  if(/[一-龥]/.test(e.message))throw e;
  console.warn('Local vision',e.name,String(e.message).slice(0,175));
  if(/fetch|network|download|load failed/i.test(e.message))throw Error('识图文件没有下载完整。请检查网络，点下方按钮重试。');
  throw Error('手机没有启动识图程序。可以使用在线识图，无需切换浏览器。')
 }
}
async function vision(file,action,signal,region){
 active(signal);
 if(consented.has(file)){
  if(action==='views'&&!region&&vectors.has(file))return vectors.get(file);
  return onlineVision(file,action,signal,region)
 }
 if(!visionReady())throw Error('浏览器缺少运行识图模型的功能。请更新系统后使用 Safari。');
 if(action==='views'&&!region&&vectors.has(file))return vectors.get(file);
 if(/hei[cf]/i.test(file.type||''))preferPage=true;
 if(!preferPage&&globalThis.Worker&&globalThis.OffscreenCanvas&&globalThis.createImageBitmap){
  try{return await workerVision(file,action,signal,region)}
  catch(e){active(signal);preferPage=true;shutdown('切换本机识图方式')}
 }
 return pageVision(file,action,signal,region)
}
function workerVision(file,action,signal,region){
 if(action==='views'&&!region&&vectors.has(file))return Promise.resolve(vectors.get(file));
 return new Promise((resolve,reject)=>{
  clearTimeout(lastUsed);
  if(!worker){
   worker=new Worker('./vision.js');
   worker.onmessage=e=>{
    if('progress' in e.data){
     for(const rec of tasks.values())rec.reset();
     globalThis.dispatchEvent(new CustomEvent('jj-model',{detail:e.data.progress}));
    }else tasks.get(e.data.id)?.finish(e.data)
   };
   worker.onerror=()=>shutdown('没有成功加载识图文件。请检查网络，或直接输入商品名。')
  }
  const id=++seq;
  const stop=()=>{if(!tasks.has(id))return;cleanup();reject(aborted());if(!tasks.size)shutdown('识别已取消')};
  let timer;
  const reset=()=>{clearTimeout(timer);timer=setTimeout(()=>shutdown('本次识图用时较长，请切换网络再试。'),130000)};
  reset();
  const cleanup=()=>{
   clearTimeout(timer);tasks.delete(id);signal?.removeEventListener('abort',stop);
   if(worker&&!tasks.size)lastUsed=setTimeout(()=>shutdown(),90000);
  };
  tasks.set(id,{reset,finish:({result,error})=>{
   cleanup();if(error)return reject(Error(error));
   if(action==='views'&&!region)vectors.set(file,result);
   resolve(result)
  }});
  signal?.addEventListener('abort',stop,{once:true});
  worker.postMessage({id,action,file,region})
 })
}
function productLine(s){
 return !/收件|收货|取件|电话|地址|姓名|手机号|订单|交易|物流|快递|单号|编号|卡号|\d{11,}|付款|实付|支付|客服|二维码|http|@|运费|优惠券|销量|已售|专卖店|旗舰店|专营店|查看|注意|建议|为你|推荐|无法|请核对|复制/.test(s)
}
function priceOf(rows,allowPlain=true){
 const candidates=[];
 for(const l of rows){
  const line=l.text.replace(/\s+/g,'');
  if(/运费|节省|已优惠|减免|减\d|单价|原价|红包|满\d|立减|折扣|定金|尾款|已售|人付款|人实付/.test(line)&&!/券后|实付款?/.test(line))continue;
  const flag=/实付|实际支付|共付款|实收/.test(line)?'实付':/券后|到手|折后|优惠价/.test(line)?'券后价':/合计|应付|总价/.test(line)?'合计':'图中价格';
  if(flag==='图中价格'&&(!allowPlain||!/[¥￥]/.test(line)))continue;
  let part=line;
  if(flag!=='图中价格'&&!/\d/.test(part)){
   const row=rows.find(c=>c!==l&&Math.abs((c.y+c.b)-(l.y+l.b))<.047&&c.x>=l.r-.04&&/^[¥￥]?\d+(\.\d{1,2})?元?$/.test(c.text.trim()));
   if(!row)continue;part+=row.text
  }
  const m=part.match(/[¥￥](\d{1,6}(?:[.。]\d{1,2})?)(?![\d.])/)||part.match(/(?:实付(?:款|金额)?|折后|券后(?:价)?|到手(?:价)?|实际支付|共付款|合计|应付|总价)[：:]?(\d{1,6}(?:\.\d{1,2})?)(?![\d.])/);
  if(!m||/[-−][￥¥]|[~至–—-][￥¥]?\d/.test(part)||!(+m[1].replace('。','.')>0))continue;
  candidates.push({amount:+m[1].replace('。','.'),label:flag,p:['实付','券后价','合计','图中价格'].indexOf(flag)})
 }
 candidates.sort((a,b)=>a.p-b.p);
 if(candidates.length&&candidates.some(v=>v.p===candidates[0].p&&v.amount!==candidates[0].amount))return null;
 return candidates[0]||null
}
function titleParts(title){
 const b=brand(title),model=models(title)[0]||'',category=family(title);
 const variant=category==='牛奶'?[title.match(/金典|特仑苏|舒化/)?.[0],title.match(/有机|脱脂|低脂|无乳糖/)?.[0],title.includes('纯牛奶')?'纯牛奶':category].filter(Boolean).join(''):category;
 const words=[b,model,variant].filter(Boolean);
 const query=(category==='牛奶'?words.join(''):words.join(' ')).slice(0,42);
 return {query,brand:b,model,category}
}
function pack(s){
 const spec=clean(s).match(/(\d+(?:\.\d+)?)\s*(m[lL]|毫升|[lL]|升|g|kg|克|千克)\s*([×*xX]\s*\d+\s*(?:盒|包|罐|袋|听|箱|瓶|支|个|片|件)?)?/i);
 const s0=spec?spec[1]+spec[2]+(spec[3]?' × '+spec[3].slice(1).trim():''):'';
 const z=specs(s);
 return [s0,z.存储容量,z.颜色,z.尺码,z.接口].filter(Boolean).join(' ').slice(0,52)
}
function cardRegion(l){
 const width=Math.min(.33,Math.max(.14,l.x-.095)),h=width*.485;
 return [Math.max(0,l.x-width-.025),Math.max(0,l.y-.044),Math.max(.17,l.x-.021),Math.min(1,l.y+h-.018)]
}
function orderData(rows){
 const all=rows.map(l=>l.text).join(' ');
 const platform=Object.values(shops).map(v=>v[0].split(' / ')[0]).find(n=>all.includes(n))||(/天猫/.test(all)?'天猫':'');
 const product=rows.filter(x=>x.score>.68&&productLine(x.text)&&x.text.length<=74);
 const useful=product.filter(l=>(family(l.text)||brand(l.text))&&!/^[¥￥]|元起|[。？！]/.test(l.text));
 const score=l=>Number(!!family(l.text))*3+Number(!!brand(l.text))*3+Number(!!models(l.text).length)*3+l.score;
 const line=[...useful].sort((a,b)=>score(b)-score(a))[0];
 const ids=product.flatMap(l=>models(l.text));
 const hints=[...new Set(ids)].filter(s=>s.length>4);
 const cards=[];
 for(const shop of rows.filter(l=>l.x>.26&&l.x<.67&&/专卖店|旗舰店|专营店|自营店/.test(l.text)&&l.text.length<=28)){
  const near=rows.filter(l=>l.y>=shop.y+.011&&l.y<shop.y+.147&&l.x>.24);
  const item=near.find(l=>useful.includes(l)),money=priceOf(near);
  if(!item||!money)continue;
  const concept=titleParts(item.text);
  if(!concept.category)continue;
  cards.push({...concept,region:cardRegion(item),visual_category:concept.category,seller:shop.text,price:money,stage:money.label,sku_hint:hints.length===1?hints[0]:''})
 }
 if(cards.length)return {cards,platform};
 const hasOrder=/订单详情|商品原价|快递|运费|实付|支付成功|已发货|领取优惠|已下单|已签收|交易成功|退款|已完成|确认收货|券后价/.test(all);
 const info=titleParts(line?.text||'');
 if(!info.model&&hints.length===1&&line&&hasOrder){
  info.model=hints[0];info.query=[info.brand,info.model,info.category].filter(Boolean).join(' ')
 }
 const near=line?product.filter(l=>Math.abs(l.y-line.y)<.14).map(l=>l.text).join(' '):'';
 const s=pack(near);
 const price=priceOf(rows,hasOrder);
 const visual_region=hasOrder&&line&&line.x>.28&&line.x<.61?cardRegion(line):undefined;
 return {...info,specification:s,platform,price,hasOrder,visual_region,recognized:!!line,sku_hint:hints.length===1?hints[0]:''}
}
// Keep derived results in memory only for quick rechecks, never the photo.
const recentViews=new Map();
const decoded=new WeakMap();
function decodeVector(entry){
 if(decoded.has(entry))return decoded.get(entry);
 const v=new Float32Array(Uint8Array.from(atob(entry.vector),c=>c.charCodeAt(0)).buffer);
 if(v.length!==528||!v.every(Number.isFinite))throw Error('index');
 decoded.set(entry,v);return v
}
function pictureScore(view,entry,shade,originalOnly=false){
 const embedding=similarity(originalOnly?view.views.slice(0,1):view.views,decodeVector(entry),shade,entry.shade);
 if(embedding<.60||!view.grid||!entry.grid||shade*entry.shade===-1)return embedding;
 const ref=atob(entry.grid),grid=view.grid;
 if(ref.length!==216||grid.length!==432)return embedding;
 let error=0,mean=0,square=0;
 for(let i=0;i<432;i++){
  const v=grid[i],q=(ref.charCodeAt(i>>1)>>((i%2)*4)&15)*17;
  mean+=v;square+=v*v;error+=(v-q)*(v-q)
 }
 // Require both a highly detailed matching layout and semantic agreement.
 // Flat backgrounds and single-colour swatches aren't identifying evidence.
 const variance=square/432-(mean/432)**2;
 const rms=Math.sqrt(error/432);
 return variance>900&&rms<=10?Math.max(embedding,.995-rms*.003):embedding
}
async function identify(file,signal,online=false){
 const started=performance.now();
 let key='',digest='';
 if(globalThis.crypto?.subtle&&file?.arrayBuffer){
  const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  digest=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  key=(online?'web:':'local:')+btoa(String.fromCharCode(...new Uint8Array(hash)));
  active(signal);
  const prior=recentViews.get(key);
  if(prior&&Date.now()-prior.at<100000){
   if(online)consented.add(file);else consented.delete(file);
   if(prior.view)vectors.set(file,prior.view);
   return {...prior.info,elapsed:+((performance.now()-started)/1000).toFixed(2)}
  }
 }
 if(online)consented.add(file);else consented.delete(file);
 const t=performance.now();let text=[],fault;
 try{if(!online)text=await vision(file,'ocr',signal)}catch(e){active(signal);fault=e}
 const o=orderData(text);
 let answer;
 if(o.cards?.length)answer=o;
 else if(o.hasOrder&&o.query&&(o.category||o.model)){
  answer={...o,recognizer:'本机识别订单',text_only:!o.visual_region,review_required:!o.brand&&!o.model};
 }else{
  let view;
  try{view=await vision(file,'views',signal)}catch(e){active(signal);if(!o.query)throw e||fault}
  const decision=view?.categoryDecision;
  const guesses=view?.labels?.map(x=>x.name).filter(n=>n&&n!=='-')||[];
  const hit=view&&neighbors(view)[0];
  // Previously a single similar listing could silently supply a wrong model or brand.
  // Keep history as a suggestion. Use original OCR and strong image matches for identification.
  const previous=hit?.similarity>=.94?titleParts(hit.title):null;
  const indexedCategory=!o.category&&view?await JJShop.pictureCategory(entry=>{
   if(digest&&entry.hash===digest)return 1;
    try{return pictureScore(view,entry,view.shade,true)}
   catch{return 0}
  }):'';
  active(signal);
  const sameFamily=(a,b)=>a===b||!!family(a)&&family(a)===family(b)||a==='翻领衬衫'&&b==='衬衫';
  const generic=new Set(['耳机','毛衣','手机','水杯','手表','背包','跑鞋','裤子','音箱']);
  const specific=guesses[0]||'';
  const recognized=o.category&&generic.has(o.category)&&sameFamily(o.category,specific)?specific:o.category;
  const conflict=!!(decision&&!decision.unknown&&[recognized,indexedCategory].some(k=>k&&!sameFamily(k,specific)));
  const coarse=indexedCategory||recognized||specific||previous?.category||'';
  const clothing=/衬衫|毛衣|开衫|Polo衫|外套|针织|翻领|上衣|卫衣|羽绒服|冲锋衣|T恤/i.test(coarse)?view?.cloth:null;
  const collar=clothing?.short&&!/羽绒服|冲锋衣|卫衣/i.test(coarse);
  const category=collar&&/衬衫|开衫|外套/.test(coarse)?'翻领衬衫':coarse;
  const garmentHint=collar&&/毛衣|针织/.test(category)?'撞色 Polo领 针织衫':'';
  const b=o.brand||'',code=o.model||'';
  const q=[b,code,category].filter(Boolean).join(' ');
  const lost=!decision&&!indexedCategory&&!recognized;
  const grid=view?.grid;
  const flat=grid&&[0,1,2].every(c=>{
   let total=0,square=0;
   for(let i=c;i<grid.length;i+=3){total+=grid[i];square+=grid[i]*grid[i]}
   const n=grid.length/3;
   return square/n-(total/n)**2<18
  });
  const unknown=(flat||!!decision?.unknown)&&!indexedCategory&&!recognized;
  const delicate=!!(collar&&!indexedCategory&&!recognized&&(!decision?.matchedText||view?.smallSource));
  const uncertainSource=(view?.longScreen||view?.smallSource)&&!indexedCategory&&!recognized&&!decision?.matchedText;
  const weak=conflict||lost||unknown||delicate||uncertainSource||(!recognized&&!indexedCategory&&decision?.review)||!q||o.hasOrder||
    (category==='针织开衫'&&clothing?.contrast);
  const neckOptions=collar?['翻领衬衫','Polo衫','翻领毛衣','针织开衫']:[];
  const outerOptions=clothing&&view?.smallSource&&!collar?['针织开衫','外套']:[];
  const options=[...new Set([...(delicate?neckOptions:[]),category,indexedCategory,recognized,...neckOptions,...outerOptions,...guesses].filter(n=>n&&n.length>1&&n!=='-'))].slice(0,4);
  const reason=delicate?'能看出是撞色翻领，面料和衣襟还需要你确认。':view?.longScreen?'截图里可能有多件商品。可以直接选品类，或框选要查的那一件。':view?.smallSource?'图片比较小，请确认品类，或换一张清晰的商品图。':lost?'精细识图没有完成，请核对品类后再查价。':unknown?'还看不清是哪件商品。请先框选主体，或直接选择品类。':
   conflict?'主图和其他商品信息不一致，请选要查的品类。':'有几种可能，请选你要查的商品。';
  answer={...o,query:unknown?'':delicate?'翻领上衣':q,brand:b,model:code,category:unknown||delicate?'':category,unrecognized:!!unknown,options:!unknown&&!o.hasOrder&&!code?options:undefined,clothing,
   family_hint:delicate?'':garmentHint||(!b&&!code&&specific===category?view?.familyHint||'':''),shade:clothing?0:view?.shade||0,
   appearance_only:true,appearance_query:unknown||delicate?'':specific,online,recognizer:(online?'在线识图':'本机识图')+(decision?' · 外观识别':''),autoPanel:view?.autoPanel||false,
   warnings:weak?[reason]:['按外观寻找相似款，仍需核对品牌和规格。'],review_required:!!weak}
 }
 if(key&&answer.appearance_only&&!answer.review_required&&vectors.has(file)){
  if(recentViews.size>=4)recentViews.delete(recentViews.keys().next().value);
  recentViews.set(key,{info:answer,view:vectors.get(file),at:Date.now()})
 }
 return {...answer,elapsed:+((performance.now()-t)/1000).toFixed(1)}
}
function getCatalog(){
 try{
  const a=JSON.parse(localStorage.getItem(storageKey)||'[]');
  if(Array.isArray(a))return a.filter(r=>r?.f?.length===704&&r.time>Date.now()-week&&Object.hasOwn(shops,r.platform)).slice(0,maxRows)
 }catch{}return []
}
function catalog(data=getCatalog()){
 return {ready:visionReady(),model:'TinyCLIP',days:7,size:data.length,platforms:[...new Set(data.map(r=>r.platform))]}
}
function remember(list){
 const byID=new Map();
 for(const r of [...list,...getCatalog()])if(!byID.has(r.id))byID.set(r.id,r);
 const data=[...byID.values()].slice(0,maxRows);
 try{localStorage.setItem(storageKey,JSON.stringify(data))}catch{return catalog()}
 return catalog(data)
}
function encode(v){return btoa(String.fromCharCode(...v.map(n=>Math.round(127*n)+128)))}
function decode(f){
 const v=Float32Array.from(atob(f),c=>c.charCodeAt(0)-128);
 const m=Math.sqrt(v.reduce((s,x)=>s+x*x,0))||1;
 return v.map(x=>x/m)
}
function similarity(views,b,left=0,right=0){
 let best=0;
 for(let j=0;j<views.length;j++){
  const a=views[j];let s=0;
  for(let i=0;i<a.length;i++)s+=a[i]*b[i];
  best=Math.max(best,s-(j?.009:0))
 }
 // Penalize clear conflicts only. Unknown lighting must not discard a candidate.
 const penalty=left*right===-1 ? .18:0;
 return Math.round(Math.max(0,Math.min(best-penalty,1))*1000)/1000
}
// Keep the original photograph and the adjusted perspectives independent.
// A strong score from a rotated/cropped view cannot promote a listing into
// the original-photo price group.
function visualScores(view,picture,shade){
 const original=similarity(view.views.slice(0,1),picture.v,shade,picture.shade);
 const adjusted=similarity(view.views.slice(1),picture.v,shade,picture.shade);
 return {original,adjusted}
}
function visualSource(offer,scores,colorMatch,keyword){
 if(offer.match==='excluded')return 'unmatched';
 const shape=JJShop.headsetShape(keyword),other=JJShop.headsetShape(offer.title);
 if(shape&&other&&shape!==other)return 'unmatched';
 if(scores.original>=.76&&offer.match!=='similar'&&colorMatch!=='conflict')return 'original';
 if(scores.adjusted>=.68)return 'similar';
 return 'unmatched'
}
function neighbors(view){
 const out=[];
 for(const {f,...o} of getCatalog()){
  if(o.shadeVersion!==3||view.shade*o.shade===-1)continue;
  try{
   const score=similarity(view.views,decode(f),view.shade,o.shade);
   if(score>=.68)out.push({...o,similarity:score,url:JJShop.urlFor(o.platform,o.url)})
  }catch{}
 }
 return out.sort((a,b)=>b.similarity-a.similarity).slice(0,10)
}
async function imageFile(src,signal){
 if(!src)throw Error('没有主图');
 const r=await fetch('./photo?src='+encodeURIComponent(src),{signal});
 if(!r.ok||!(r.headers.get('content-type')||'').startsWith('image/'))throw Error('当前主图不可用。');
 return await r.blob()
}
function sampleOffers(offers,keyword){
 const groups=new Map(),out=[],seen=new Set();
 const form=JJShop.headsetShape(keyword);
 const code=models(keyword)[0];
 const priority=o=>o.rank*4+(code&&!models(o.title).includes(code)?12:0)+(form&&form!==JJShop.headsetShape(o.title)?8:0)+(o.family_query?-4:o.shade_query?-.5:0);
 const rows=offers.filter(o=>o.image&&o.match!=='excluded').sort((a,b)=>priority(a)-priority(b)||(a.source_index??99)-(b.source_index??99));
 for(const o of rows){
  if(!groups.has(o.platform))groups.set(o.platform,[]);
  groups.get(o.platform).push(o)
 }
 const take=o=>{if(o&&!seen.has(o.image)){out.push(o);seen.add(o.image)}};
 rows.slice(0,4).forEach(take);
 for(let i=0;i<rows.length;i++)for(const list of groups.values())take(list[i]);
 return out
}
async function rank(file,signal,head){
 const id=head['X-Compare-Session'],r=id&&session(id);
 const box=head['X-Visual-Region']?JSON.parse(head['X-Visual-Region']):undefined;
 const v=await vision(file,'views',signal,box);
 if(r)r.online=consented.has(file);
 const current=new Set((r?.offers||[]).map(o=>o.id));
 const near=neighbors(v).filter(h=>!current.has(h.id));
 if(!r)return {catalog:catalog(),neighbors:near,views:5};
 const old=new Map(getCatalog().map(o=>[o.image,o])),idx=new Map(),queue=sampleOffers(r.offers,r.keyword),save=[],ranked=[];
 const entry=queue.length,epoch=catalogEpoch;
 let reported=0;
 const progress=()=>{
  if(!head.onPartial||idx.size===entry||!idx.size||Date.now()-reported<350)return;
  reported=Date.now();
  const matches=r.offers.flatMap(o=>{
   const hit=idx.get(o.image);
   if(!hit||o.match==='excluded')return [];
   const colorMatch=r.clothing?JJShop.garmentColor(r.clothing,hit.cloth,o):JJShop.colorMatch(v.shade,hit.shade,o);
   if(r.photo_search&&visualSource(o,hit.scores,colorMatch,r.keyword)!=='original')return [];
   return [{id:o.id,similarity:r.photo_search?hit.scores.original:hit.similarity,colorMatch}]
  });
  const pool=r.photo_search?r.offers.filter(o=>matches.some(h=>h.id===o.id)):r.offers;
  const best=JJShop.choices({...r,offers:pool},matches).nearest_id;
  const offer=r.offers.find(o=>o.id===best);
  head.onPartial({count:idx.size,total:entry,offer,preview:offer&&idx.get(offer.image)?.preview})
 };
 async function next(){
  while(queue.length){
   active(signal);
   const o=queue.shift();
   try{
    const prev=old.get(o.image);
    const warm=freshListings.get(o.image);
    const current=warm&&Date.now()-warm.at<100000?warm:null;
    const cached=!!current||prev?.shadeVersion===3;
    const waiting=r.online&&preparing.get(o.image);
    const early=waiting&&!cached&&Date.now()-waiting.at<100000?await waiting.ready:null;
    const preview=cached?current?.preview:early?.preview||await imageFile(o.image,signal);
    const picture=cached?(current?.picture||{v:decode(prev.f),shade:prev.shade,cloth:prev.cloth}):early?.picture||await (r.online?onlineVision:vision)(preview,'one',signal);
    if(!cached){
     if(freshListings.size>=240)freshListings.delete(freshListings.keys().next().value);
     freshListings.set(o.image,{at:Date.now(),picture,preview:preview?.size<180000?preview:null})
    }
    preparing.delete(o.image);
    const tone=r.clothing?0:v.shade;
    const scores=visualScores(v,picture,tone);
    idx.set(o.image,{preview,feature:picture.v,cloth:picture.cloth,shade:picture.shade,scores,similarity:similarity(v.views,picture.v,tone,picture.shade)});progress()
   }catch{active(signal)}
  }
 }
 await Promise.all(Array.from({length:r.online?9:5},next));active(signal);
 for(const o of r.offers){
  const hit=idx.get(o.image);if(!hit||o.match==='excluded')continue;
  const colorMatch=r.clothing?JJShop.garmentColor(r.clothing,hit.cloth,o):JJShop.colorMatch(v.shade,hit.shade,o);
  const source=r.photo_search?visualSource(o,hit.scores,colorMatch,r.keyword):'';
  const score=source==='original'?hit.scores.original:source==='similar'?hit.scores.adjusted:hit.similarity;
  ranked.push({id:o.id,similarity:score,originalScore:hit.scores.original,similarScore:hit.scores.adjusted,source,thumbnail:o.image,shade:hit.shade,colorMatch});
  const {id,platform,platform_name,title,image}=o;
  save.push({id,platform,platform_name,title,image,time:Date.now(),category:family(title),shadeVersion:3,cloth:hit.cloth,shade:hit.shade,f:encode(hit.feature),
   url:o.link_kind==='product'?o.url:'',search_hint:titleParts(title).query||''})
 }
 ranked.sort((a,b)=>Number(a.colorMatch==='conflict')-Number(b.colorMatch==='conflict')||b.similarity-a.similarity);
 // A listing found by image can supply a model number for one fresh lookup.
 // Require a close visual reference and discard mixed-SKU titles.
 const originalRanks=r.photo_search?ranked.filter(h=>h.source==='original'):ranked;
 const leader=originalRanks.find(h=>!v.shade||h.colorMatch==='match'),ref=leader&&r.offers.find(o=>o.id===leader.id);
 let suggestion='';
 if(r.image_only&&ref&&leader.colorMatch!=='conflict'&&(!v.shade||leader.colorMatch==='match')&&ref.match==='uncertain'&&leader.similarity>=.82&&!models(r.keyword).length){
  const codes=models(ref.title),m=codes[0],b=brand(ref.title);
  if(m&&codes.length===1&&m.length>=4&&(!brand(r.keyword)||brand(r.keyword)===b)){
   const support=originalRanks.slice(1,6).some(h=>{
    const other=r.offers.find(o=>o.id===h.id);
    return h.colorMatch!=='conflict'&&h.similarity>=.78&&other.image!==ref.image&&models(other.title).includes(m)&&brand(other.title)===b
   });
   if(support||leader.similarity>=.9)suggestion=[b,m].filter(Boolean).join(' ')
  }
 }
 if(r.image_only)r.tone=r.clothing?0:v.shade;
 const originalIds=new Set(originalRanks.map(h=>h.id));
 const originalOffers=r.photo_search?r.offers.filter(o=>originalIds.has(o.id)):r.offers;
 const similarRanks=r.photo_search?ranked.filter(h=>h.source==='similar'):ranked;
 const p=JJShop.choices({...r,offers:originalOffers},originalRanks);
 if(r.photo_search){p.alternative_ids=[];p.alternative_notes={}}
 if(ranked.length||r.photo_search)r.picks=p;
 // Reuse the bytes that were scored instead of downloading a second copy at display time.
 const featured=new Set([p.nearest_id,p.deal?.id,p.authorized_ids[0],p.coupon_ids[0],p.alternative_ids[0],...similarRanks.slice(0,3).map(h=>h.id)]);
 const previews=new Map();
 for(const h of ranked)if(featured.has(h.id)){
  const blob=idx.get(h.thumbnail)?.preview;
  if(blob)previews.set(h.thumbnail,blob)
 }
 r.ranking=ranked;r.region=box;
 return {...p,search_sources:!!r.photo_search,original_count:originalRanks.length,similar_count:similarRanks.length,previews,suggestion,focused:!!v.focused,shade:r.clothing?0:v.shade,tone:r.clothing?.tint||(v.shade<0?'深色':v.shade>0?'浅色':color(v.rgb)),scored:idx.size,ranked,views:v.views.length,neighbors:near,catalog:epoch===catalogEpoch?remember(save):catalog(),unpriced_id:near[0]?.similarity>Math.max(.84,(ranked[0]?.similarity||0)+.06)?near[0].id:null,
  message:idx.size?(idx.size<entry?'有 '+(entry-idx.size)+' 张平台主图未能读取。':''):entry?'这次无法读取平台主图，暂时只显示文字和价格线索。':'本次没有可比对的商品主图。'}
}
// A fresh comparison can use an older public listing. Coupon validity still
// depends on the original quote timestamp, never the browser session start.
function session(id){
 const r=sessions.get(id);if(!r||Date.now()>r.openedAt+ttl)throw Error('这次查询已超过 20 分钟，请先更新报价。');
 return r
}
function code({session:id,id:oid}){
 const r=session(id),o=r.offers.find(v=>v.id===oid);
 if(!o||!o.url||o.match==='excluded'||o.link_kind==='search'||(o.coupon_url&&Date.parse(o.collected_at)+ttl<=Date.now())||(o.coupon_end&&o.coupon_end*1000<=Date.now())||JJShop.urlFor(o.platform,o.url)!==o.url)return {available:false};
 try{
  const qr=qrcode(0,'M');qr.addData(o.url,'Byte');qr.make();
  const n=qr.getModuleCount(),p=Math.max(4,Math.round(360/(n+8))),canvas=document.createElement('canvas');
  canvas.width=canvas.height=(n+8)*p;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#111';
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*p,(i+4)*p,p,p);
  return {available:true,url:o.url,id:oid,image:canvas.toDataURL('image/png')}
 }catch{return {available:false,message:'此链接较长，请点击商品链接打开。'}}
}
function color([r,g,b]){
 const max=Math.max(r,g,b),min=Math.min(r,g,b);
 if(max-min<25)return max<64?'黑色':max<111?'深灰色':max<172?'灰色':max<220?'浅灰色':'白色';
 if(max===r)return b>g+12?'偏紫红色':g>b+20?'暖棕色':'偏红色';
 return max===g?'偏绿色':'偏蓝色'
}
async function appearance(file,signal,h){
 const r=session(h['X-Compare-Session']);
 const read=async id=>id==='original'?vision(file,'views',signal,r.region):(r.online?onlineVision:vision)(await imageFile(r.offers.find(o=>o.id===id)?.image,signal),'one',signal);
 const l=await read(h['X-Left-Offer']),m=await read(h['X-Right-Offer']),score=similarity(l.views,m.v,l.shade,m.shade);
 const a=color(l.rgb),b=color(m.rgb);
 return {available:true,left:a,right:b,difference:'主图相似度 '+score.toFixed(3)+'，'+(score>.84?'外观比较接近':score>.68?'部分细节相似':'外观有明显差别')+'。'+(a===b?'两张图的整体色调接近。':'两张图的整体色调不同。'),notice:'光线、背景可能影响颜色判断。图片不能证明质量、真伪或授权。'}
}
const displayPrice=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(+n)?0:2,maximumFractionDigits:2});
function ask(payload){
 const r=session(payload.session),q=payload.question||'',p=r.picks||{};
 const lookup=id=>r.offers.find(o=>o.id===id);
 const key=Object.keys(shops).find(k=>shops[k][0].split(' / ').some(s=>q.includes(s)));
 const limit=q.match(/(\d+(?:\.\d+)?)\s*(?:块|元)?\s*(?:以内|以下|封顶)/)?.[1]||q.match(/(?:低于|最多|不超过|预算|少于)\s*(\d+(?:\.\d+)?)/)?.[1];
 const valid=o=>o&&o.match!=='excluded'&&(!o.coupon_url||Date.parse(o.collected_at)+ttl>Date.now())&&(!key||o.platform===key)&&(!limit||o.reference_price<=+limit)&&(!o.coupon_end||o.coupon_end*1000>Date.now());
 const list=r.offers.filter(valid),eligible=(p.deal?.ids||[]).map(lookup).filter(valid).sort(JJShop.byPrice);
 const response=(text,items=[],link=false)=>({text,ids:items.slice(0,3).map(o=>o.id),direct_id:link&&items[0]?.link_kind!=='search'?items[0]?.id:''});
 if(/授权|正品|正规|真伪|假货|可信/.test(q)){
  const stores=(p.authorized_ids||[]).map(lookup).filter(o=>valid(o)&&JJShop.hasProof(o)).sort(JJShop.byPrice);
  if(stores.length)return response('在有授权凭证的可比商品中，'+stores[0].seller+' 报价最低，为 ¥'+displayPrice(stores[0].reference_price)+'。点击商品可核对授权范围和有效期。',stores,true);
  const pending=(eligible.length?eligible:list).filter(o=>o.seller).sort(JJShop.byPrice);
  return response('本次没有可核验的品牌授权凭证。'+(pending[0]?.seller?'「'+pending[0].seller+'」目前只有店名线索。':'')+'请在店铺资质页核对经营主体、品牌和授权有效期。')
 }
 if(/满减|门槛|券条件|省多少|还能省|凑单/.test(q)){
  const deals=eligible.filter(o=>o.coupon_url).sort(JJShop.byPrice);
  if(!deals.length)return response('没有可以核对门槛的同规格商品券。');
  const top=deals[0],delta=+(top.base_price-top.reference_price).toFixed(2);
  return response(top.seller+'，'+top.coupon_caption+'。券后参考价 ¥'+displayPrice(top.reference_price)+(delta>0?'，比标价低 ¥'+displayPrice(delta):'')+'。请在结算页核对实际减免。',deals,true)
 }
 if(/来源|平台情况|覆盖|数据源/.test(q))return response('本次通过虾虾优惠查询商品，'+(r.platforms.filter(a=>a.count>0).map(a=>a.platform+' '+a.count+' 条').join('、')||'暂时没有报价')+'。平台数据可能延迟。');
 if(r.photo_search&&/相似|平替|替代|类似款|找相似/.test(q)){
  const found=(r.ranking||[]).filter(h=>h.source==='similar'&&valid(lookup(h.id))).map(h=>lookup(h.id));
  if(/平替|替代|低价|预算/.test(q))found.sort(JJShop.byPrice);
  return found.length?response('这些是经过视角调整后发现的相似商品，价格和规格分别核对，不纳入原图同款价。',found,true):response('当前没有通过找相似检索的候选商品。')
 }
 if(/最像|相似|主图|图片/.test(q)){
  const z=(r.ranking||[]).filter(h=>(!r.photo_search||h.source==='original')&&h.colorMatch!=='conflict'&&(!r.tone||h.colorMatch==='match')&&h.similarity>=.68&&valid(lookup(h.id))&&lookup(h.id).match!=='similar');
  if(!z.length&&valid(lookup(p.nearest_id)))return response('本次只能找到款式相近的商品。外观、型号和规格仍需手动核对。',[lookup(p.nearest_id)],true);
  return z.length?response('主图最接近的商品相似度为 '+z[0].similarity.toFixed(3)+'。型号、尺寸、用料仍需核对。',z.map(h=>lookup(h.id)),true):response('目前还没有足够相似的商品主图。可以重新框选图片，或等主图比对完成。')
 }
 if(/平替|替代|类似款/.test(q)){
  const alt=(p.alternative_ids||[]).map(lookup).filter(valid);
  return alt.length?response('较便宜的相似款为 ¥'+displayPrice(alt[0].reference_price)+'。'+(p.alternative_notes[alt[0].id]||[]).join('、')+'。品质和售后需到店核实。',alt,true):response('暂无外观和用途接近、可直接打开且价格更低的替代款。')
 }
 if(/规格|区别|材质|用料|质量|品质|售后/.test(q)){
  const alternatives=(p.alternative_ids||[]).map(lookup).filter(valid);
  const chosen=[...new Set([eligible[0],...alternatives,...eligible,...list].filter(Boolean))].slice(0,3);
  const material=/材质|用料|质量|品质/.test(q);
  if(material&&chosen.length){
   const details=chosen.map(o=>{const d=o.details||{};return (o.seller||o.platform_name)+' ¥'+displayPrice(o.reference_price)+' · '+([d.面料含量||d.材质线索,d.工艺,d.纹理,d.领型].filter(Boolean).join('、')||'未注明用料')});
   return response(details.join('\n')+'\n以上来自商品标题，不能证明品质。下单前核对成分表、含量及退换政策。',chosen)
  }
  const describe=o=>Object.entries(o.details).map(([k,v])=>k+' '+v).join('，')||o.reasons[0]||'未标明';
  return response((chosen.map(o=>o.platform_name+' ¥'+displayPrice(o.reference_price)+'，'+describe(o)).join('\n')||'暂未读到能对比的规格。')+'\n仅供核对。商品标题无法证明面料品质和实际售后。',chosen)
 }
 if(/单价|每[件包盒瓶]/.test(q)){
  const v=eligible.filter(o=>o.unit_price).sort((a,b)=>a.unit_price.amount-b.unit_price.amount);
  return v.length?response('同规格报价中较低的折合单价是每'+v[0].unit_price.per+' ¥'+displayPrice(v[0].unit_price.amount)+'。请核对实际件数。',v,true):response('没有同时标明容量和包装数量的可比较报价。')
 }
 const coupon=/领券|优惠券|用券|券后/.test(q),pool=eligible.filter(o=>!coupon||o.coupon_url);
 const direct=pool.filter(o=>o.link_kind!=='search'),o=direct[0]||pool[0];
 if(!o&&r.image_only&&!p.deal)return response('尚未找到足以比价的同款。请核对货号、配色和版本。相似款价格不计入同款最低价。');
 if(!o)return response(coupon?'当前没有同时匹配商品、券后价和可领券链接的报价。请在「看全部」查看其他规格。':'这些条件下暂无可比低价。可以核对规格或放宽平台及预算。');
 const delta=payload.original-o.reference_price;
 return response((p.deal.scope==='probable'?'疑似同款':p.deal.scope==='visual'?'主图和型号或包装相符，疑似同款':'规格待核对')+'。'+(direct.length?'可直接打开的低价来自':'仅有搜索页，来自')+o.platform_name+'，'+(o.coupon_url?'券后价':'参考价')+' ¥'+displayPrice(o.reference_price)+'。'+(delta>0&&p.deal.scope==='probable'?'比图中价格低 ¥'+displayPrice(Math.round(delta*100)/100)+'。':'')+'库存、领券资格和实付以结算页为准。',direct.length?direct:pool,true)
}
let catalogEpoch=0;
const preparing=new Map(),freshListings=new Map();
function warmListings(list,keyword,signal){
 const existing=new Set(getCatalog().filter(x=>x.shadeVersion===3).map(x=>x.image));
 const time=Date.now();
 for(const [url,entry] of preparing)if(time-entry.at>=100000||entry.signal?.aborted)preparing.delete(url);
 for(const o of sampleOffers(list,keyword).slice(0,7)){
  if(existing.has(o.image)||preparing.has(o.image)||Date.now()-freshListings.get(o.image)?.at<100000)continue;
  if(preparing.size>=24)preparing.delete(preparing.keys().next().value);
  const ready=imageFile(o.image,signal).then(async preview=>{
   if(signal?.aborted)return;
   const picture=await onlineVision(preview,'one',signal);
   return {preview,picture}
  }).catch(()=>null);
  preparing.set(o.image,{ready,at:time,signal})
 }
}
async function api(path,payload,signal,h={}){
 active(signal);
 switch(path){
  case 'status':return {ocr:navigator.onLine,vision:visionReady(),image_search:catalog()};
  case 'identify':return await identify(payload,signal);
  case 'online-identify':return await identify(payload,signal,true);
  case 'compare':{
   let view=h.file&&vectors.get(h.file);
   if(!view&&h.file&&payload.photo_search){
    try{view=await vision(h.file,'views',signal,payload.visual_region||undefined)}catch{active(signal)}
   }

   const byImage=view&&(payload.image_only||payload.photo_search)?(entry)=>{
    try{return pictureScore(view,entry,payload.clothing?0:view.shade,!!payload.photo_search)>=(payload.photo_search ? .76 : .82)}
    catch{return false}
   }:undefined;
   const bySimilar=view&&payload.photo_search?(entry)=>{
    try{return similarity(view.views.slice(1),decodeVector(entry),payload.clothing?0:view.shade,entry.shade)>=.68}
    catch{return false}
   }:undefined;
   const onBatch=(list,images)=>{
    if(images)for(const o of list){
     const entry=images[o.image];
     if(!entry?.vector||!o.image)continue;
     try{
      const v=decodeVector(entry);
      const preview=new Blob([Uint8Array.from(atob(entry.preview),c=>c.charCodeAt(0))],{type:'image/jpeg'});
      if(freshListings.size>=240)freshListings.delete(freshListings.keys().next().value);
      freshListings.set(o.image,{picture:{v,shade:entry.shade,cloth:entry.cloth},preview,at:Date.now()})
     }catch{}
    }
    h.onBatch?.(list);
    if(h.file&&consented.has(h.file)&&payload.image_only)warmListings(list,payload.keyword,signal)
   };
   const r=await JJShop.compare({...payload,onBatch,byImage,bySimilar},signal);
   if(sessions.size>=6)sessions.delete(sessions.keys().next().value);
   r.openedAt=Date.now();sessions.set(r.session,r);return r
  }
  case 'visual':return await rank(payload,signal,h);
  case 'check':return JJShop.check(payload.target,payload.listing);
  case 'clear-catalog':if(payload?.confirm==='clear-public-index'){catalogEpoch++;preparing.clear();recentViews.clear();freshListings.clear();localStorage.removeItem(storageKey)}return catalog();
  case 'appearance':return await appearance(payload,signal,h);
  case 'purchase-code':return code(payload);
  case 'ask':return ask(payload);
  default:throw Error('暂时无法使用此功能。')
 }
}
return {api}
})();
