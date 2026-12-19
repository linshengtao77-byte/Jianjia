'use strict';

const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const dateFormat=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai',hour12:false});
const yuan=value=>'¥'+Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2});
const photoUrl=sample=>'photos/'+sample.file;
const sampleMap=new Map(DEMO_DATA.map(sample=>[sample.id,sample]));
let activeSample=null,activeSource='original',priceFirst=true,photoTask=0;
const displayTime=time=>dateFormat.format(new Date(time));
const sampleDetails={headphones:'原图及视角匹配，型号待核对',milk:'250 mL × 12 盒 · 已核对包装'};

function renderHome(){
 photoTask++;
 activeSample=null;
 $('home').hidden=false;
 $('result').hidden=true;
 $('upload-status').hidden=true;
 $('photo').value='';
 window.scrollTo(0,0)
}

function sampleCards(){
 $('samples').innerHTML=DEMO_DATA.map(sample=>`<div class="sample">
 <button class="sample-open" type="button" data-sample="${sample.id}"><img src="${photoUrl(sample)}" alt="" width="60" height="60"><span><b>${escapeHTML(sample.name)}</b><small>${sampleDetails[sample.id]}</small></span></button>
 <a class="sample-download" href="${photoUrl(sample)}" download="${sample.file}">下载图 ↓</a>
 </div>`).join('')
}

function label(offer){
 if(offer.source==='similar'){
  if(offer.colorMatch==='conflict')return '相似款 · 配色不同';
  if(offer.match==='similar')return '相似款 · 规格或配方有差异';
  return '外观相似 · 型号待核对'
 }
 return activeSample.verifiedPackage&&offer.match==='probable'?'原图相近 · 品牌及包装相符':'原图相近 · 型号待核对'
}

function safeLink(url){
 try{const parsed=new URL(url);return parsed.protocol==='https:'&&!parsed.username&&!parsed.password?parsed.href:''}catch{return ''}
}

function renderGroup(){
 const sample=activeSample,list=sample[activeSource].slice();
 if(priceFirst)list.sort((a,b)=>a.price-b.price);
 else list.sort((a,b)=>b.score-a.score);
 $('original-tab').setAttribute('aria-pressed',String(activeSource==='original'));
 $('similar-tab').setAttribute('aria-pressed',String(activeSource==='similar'));
 $('original-count').textContent=sample.original.length;
 $('similar-count').textContent=sample.similar.length;
 const direct=activeSource==='original';
 const count=new Set(list.map(o=>o.platform)).size;
 const best=direct&&sample.verifiedPackage?Math.min(...list.map(o=>o.price)):null;
 $('facts').innerHTML=`<div class="fact"><small>历史主图比对</small><strong>${sample.scored} 张</strong></div>
 <div class="fact"><small>${best!==null?'快照参考低价':direct?'原图候选':'相似报价'}</small><strong class="${best!==null?'fact-price':''}">${best!==null?yuan(best):list.length+' 条'}</strong></div>
 <div class="fact"><small>报价平台</small><strong>${count} 家</strong></div>`;
 $('source-description').textContent=direct?'使用固定原图查找主图相近的商品，核对颜色、型号和包装。':'展示经过调整视角找到的其他候选，单独核对规格和价格。';
 $('result-heading').textContent=(direct?'原图比价':'找相似')+' · '+list.length+' 条精选候选';
 $('sort').textContent=priceFirst?'低价优先 ↓':'主图相近 ↓';
 $('offers').innerHTML=list.map((offer,i)=>{
  const stage=offer.priceStage==='coupon'?'快照券后参考价':'历史参考价';
  const title=escapeHTML(offer.title),store=escapeHTML([offer.platform,offer.seller].filter(Boolean).join(' · '));
  const link=safeLink(offer.url);
  const score=(direct?'原图相似度 ':'视角相似度 ')+Number(offer.score).toFixed(3);
  return `<article class="offer ${i===0&&direct?'leading':''}" data-offer="${escapeHTML(offer.id)}">
    <div class="offer-main"><img src="${offer.thumbnail}" width="72" height="72" alt=""><div class="offer-copy"><div class="offer-label">${escapeHTML(label(offer))}</div><div class="offer-store">${store}</div><div class="offer-title">${title}</div><div class="offer-score">${score}</div></div></div>
    <div class="offer-bottom"><div><span class="price-label">${stage}</span><strong class="price">${yuan(offer.price)}</strong></div>${link?`<a class="offer-link" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">${offer.linkKind==='search'?'平台搜索':'平台核价'} ↗</a>`:''}</div>
    <div class="offer-extra">报价记录 ${escapeHTML(displayTime(offer.time))} · ${escapeHTML(offer.reasons?.[0]||'规格待核对')}</div>
    </article>`
 }).join('');
 $('result-note').textContent=direct?'以上为历史快照候选，实际包装、成色、优惠条件及实付价格须在平台核实。':'相似款仅供选购参考，价格独立展示。'
}

function showResult(sample,started){
 photoTask++;
 activeSample=sample;
 activeSource='original';
 priceFirst=sample.verifiedPackage;
 $('product').innerHTML=`<div class="product"><img src="${photoUrl(sample)}" alt="演示原图" width="72" height="72"><div class="product-main"><h1>${escapeHTML(sample.name)}</h1><p>${escapeHTML(sampleDetails[sample.id])}</p></div><button class="change" id="change" type="button">换图</button></div>`;
 $('snapshot-time').textContent='商品快照 · '+displayTime(sample.quoteTime);
 $('download-current').href=photoUrl(sample);
 $('download-current').download=sample.file;
 $('time').textContent='正在准备展示…';
 $('home').hidden=true;
 $('result').hidden=false;
 renderGroup();
 $('change').addEventListener('click',renderHome);
 window.scrollTo(0,0);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(activeSample!==sample)return;
  const duration=Math.max(1,Math.round(performance.now()-started));
  $('time').innerHTML=`<b>缓存结果已展示 · ${duration} ms</b>　<span>快照演示耗时</span>`
 }))
}

async function fileImage(file){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();
  img.src=url;
  await img.decode();
  const canvas=document.createElement('canvas');canvas.width=16;canvas.height=16;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,16,16);ctx.drawImage(img,0,0,16,16);
  return ctx.getImageData(0,0,16,16).data
 }finally{URL.revokeObjectURL(url)}
}

let referenceGrids;
function prepareGrids(){
 return referenceGrids??=Promise.all(DEMO_DATA.map(async sample=>{
  const response=await fetch(photoUrl(sample));
  if(!response.ok)throw Error('missing demo photo');
  return {sample,grid:await fileImage(await response.blob())}
 }))
}

function rms(a,b){
 let sum=0;
 for(let i=0;i<a.length;i+=4)for(let channel=0;channel<3;channel++)sum+=(a[i+channel]-b[i+channel])**2;
 return Math.sqrt(sum/(16*16*3))
}

async function selectPhoto(file){
 const started=performance.now(),task=++photoTask;
 if(!file)return;
 $('upload-status').hidden=false;
 if(file.size>18*1024*1024){$('upload-status').textContent='请选用小于 18 MB 的演示图片。';return}
 $('upload-status').textContent='正在识别预设演示图…';
 let sample=null;
 try{
  if(crypto.subtle){
   const result=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
   const hash=Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
   sample=DEMO_DATA.find(item=>item.photoHash===hash)
  }
  if(!sample){
   const [grid,refs]=await Promise.all([fileImage(file),prepareGrids()]);
   const scored=refs.map(ref=>({sample:ref.sample,error:rms(grid,ref.grid)})).sort((a,b)=>a.error-b.error);
   if(scored[0]?.error<16&&(!scored[1]||scored[1].error-scored[0].error>8))sample=scored[0].sample
  }
 }catch{}
 if(task!==photoTask)return;
 if(sample)showResult(sample,started);
 else $('upload-status').textContent='这张图片尚未匹配两件预设演示商品。请选择下方样例，或前往正式站搜索其他商品。'
}

function openDialog(title,content){
 $('dialog-title').textContent=title;
 $('dialog-content').innerHTML=content;
 $('dialog').showModal()
}

function compare(){
 const sample=activeSample,rows=sample[activeSource].slice();
 rows.sort(priceFirst?(a,b)=>a.price-b.price:(a,b)=>b.score-a.score);
 const candidate=rows[0];
 const detail=Object.entries(candidate.details||{});
 openDialog('逐项对照',`<p>原图：${escapeHTML(sample.name)} · ${escapeHTML(sample.specification||'型号待核对')}</p><div class="compare-row"><strong>当前候选</strong><span>${escapeHTML(candidate.title)}</span></div><div class="compare-row"><strong>历史参考价</strong><span>${yuan(candidate.price)}</span></div><div class="compare-row"><strong>图片匹配</strong><span>${candidate.score.toFixed(3)}</span></div>${detail.map(([key,value])=>`<div class="compare-row"><strong>${escapeHTML(key)}</strong><span>${escapeHTML(value)}</span></div>`).join('')}<p>商品细节与实际优惠需要在平台核对。</p>`)
}

const questions=['目前的参考低价是多少？','为什么分成两个检索？','券后价现在还能使用吗？'];
function ask(){
 openDialog('比价助手 · 预设演示问答',`<p>根据本次缓存样例回答。</p>${questions.map((q,i)=>`<button type="button" class="question" data-question="${i}">${q}</button>`).join('')}<div class="answer" id="answer" aria-live="polite">选择一个问题。</div>`);
 $('dialog-content').querySelectorAll('[data-question]').forEach(button=>button.addEventListener('click',()=>{
  const least=activeSample.original.slice().sort((a,b)=>a.price-b.price)[0];
  const responses=[
   activeSample.verifiedPackage?'已核对的原图候选中，历史参考低价为 '+yuan(least.price)+'，来自 '+least.platform+'。结算价需重新核对。':'当前原图候选型号尚待核实，参考价为 '+yuan(least.price)+' 起，暂时不能确定同款最低价。',
   '原图比分优先寻找与原始上传图接近的款式。找相似通过调整视角补找其他商品，价格单独比较。',
   '展示的是历史报价快照。优惠资格、领取时效及实付金额请在平台当次结算时核验。'
  ];
  $('answer').textContent=responses[Number(button.dataset.question)]
 }))
}

sampleCards();
$('go-home').addEventListener('click',renderHome);
$('switch').addEventListener('click',renderHome);
$('pick').addEventListener('click',()=>$('photo').click());
$('photo').addEventListener('change',()=>{const file=$('photo').files[0];$('photo').value='';void selectPhoto(file)});
$('samples').addEventListener('click',event=>{
 const button=event.target.closest('[data-sample]');
 if(button)showResult(sampleMap.get(button.dataset.sample),performance.now())
});
for(const tab of document.querySelectorAll('[data-source]'))tab.addEventListener('click',()=>{
 activeSource=tab.dataset.source;priceFirst=activeSource==='original'&&activeSample.verifiedPackage;renderGroup()
});
$('sort').addEventListener('click',()=>{priceFirst=!priceFirst;renderGroup()});
$('compare').addEventListener('click',compare);
$('assistant').addEventListener('click',ask);
$('dialog-close').addEventListener('click',()=>$('dialog').close());
$('pick').addEventListener('dragover',event=>{event.preventDefault();$('pick').classList.add('drag')});
$('pick').addEventListener('dragleave',()=>$('pick').classList.remove('drag'));
$('pick').addEventListener('drop',event=>{event.preventDefault();$('pick').classList.remove('drag');void selectPhoto(event.dataTransfer.files[0])});
document.addEventListener('paste',event=>{if(!$('home').hidden){const file=[...event.clipboardData.files].find(f=>f.type.startsWith('image/'));if(file)void selectPhoto(file)}});
