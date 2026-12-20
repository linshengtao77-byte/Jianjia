'use strict';

const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const dateFormat=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai',hour12:false});
const yuan=value=>'¥'+Number(value).toLocaleString('zh-CN',{maximumFractionDigits:2});
const presentationMs=2000;
let activeSample=null,activeSource='original',priceFirst=true,photoTask=0;
let scanURL='',scanTimers=[];
const displayTime=time=>dateFormat.format(new Date(time));
const sampleDetails={headphones:'原图及视角匹配，型号待核对',milk:'250 mL × 12 盒 · 已核对包装',mouse:'G304 · 淡紫色'};

function renderHome(){
 photoTask++;
 closeScan();
 activeSample=null;
 $('home').hidden=false;
 $('result').hidden=true;
 $('upload-status').hidden=true;
 $('photo').value='';
 $('keyword').value='';
 window.scrollTo(0,0)
}

function setScanStep(current){
 document.querySelectorAll('#scan-dialog [data-step]').forEach((row,index)=>{
  row.dataset.state=index<current?'done':index===current?'active':'pending';
  row.firstElementChild.textContent=index<current?'✓':index>current?'◷':'';
 })
}

function openScan(file){
 closeScan();
 scanURL=URL.createObjectURL(file);
 $('scan-photo').src=scanURL;
 setScanStep(0);
 $('scan-dialog').showModal();
 scanTimers=[setTimeout(()=>setScanStep(1),650),setTimeout(()=>setScanStep(2),1300)]
}

function closeScan(){
 scanTimers.forEach(clearTimeout);
 scanTimers=[];
 if($('scan-dialog').open)$('scan-dialog').close();
 $('scan-photo').removeAttribute('src');
 if(scanURL)URL.revokeObjectURL(scanURL);
 scanURL=''
}

function cancelScan(){
 photoTask++;
 closeScan();
 $('upload-status').hidden=true
}

function label(offer){
 if(offer.source==='similar'){
  if(offer.colorMatch==='conflict')return '相似款 · 配色不同';
  if(activeSample.id==='mouse')return '相似款 · 型号不同';
  if(offer.match==='similar')return '相似款 · 规格或配方有差异';
  return '外观相似 · 型号待核对'
 }
 if(activeSample.id==='mouse')return '原图一致 · 型号 G304';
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
 closeScan();
 activeSample=sample;
 activeSource='original';
 priceFirst=sample.verifiedPackage;
 $('product').innerHTML=`<div class="product"><div class="product-main"><h1>${escapeHTML(sample.name)}</h1><p>${escapeHTML(sampleDetails[sample.id])}</p></div><button class="change" id="change" type="button">换图</button></div>`;
 $('snapshot-time').textContent='商品快照 · '+displayTime(sample.quoteTime);
 $('time').textContent='正在准备展示…';
 $('home').hidden=true;
 $('result').hidden=false;
 renderGroup();
 $('change').addEventListener('click',renderHome);
 window.scrollTo(0,0);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(activeSample!==sample)return;
  const duration=Math.max(1,Math.round(performance.now()-started));
  $('time').innerHTML=`<b>缓存结果已展示 · ${(duration/1000).toFixed(1)} 秒</b>　<span>快照演示耗时</span>`
 }))
}

async function fileImage(file){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();
  img.src=url;
  await img.decode();
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);ctx.drawImage(img,0,0,256,256);
  const pixels=ctx.getImageData(0,0,256,256).data,grid=new Float32Array(256*3);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
   const src=4*(256*y+x),dest=3*(16*Math.floor(y/16)+Math.floor(x/16));
   for(let c=0;c<3;c++)grid[dest+c]+=pixels[src+c]/256
  }
  return grid
 }finally{URL.revokeObjectURL(url)}
}

const references=DEMO_DATA.map(sample=>({sample,rgb:Uint8Array.from(atob(sample.referencePixels),c=>c.charCodeAt(0))}));
function rms(input,rgb){
 let sum=0;
 for(let i=0;i<rgb.length;i++)sum+=(input[i]-rgb[i])**2;
 return Math.sqrt(sum/rgb.length)
}

async function present(sample,started,task){
 if(task!==photoTask)return;
 if(!sample){
  closeScan();
  $('upload-status').textContent='尚未匹配演示商品。可换一张图片，或前往正式站查询。';
  return
 }
 const remaining=presentationMs-(performance.now()-started);
 if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
 if(task===photoTask)showResult(sample,started)
}

async function selectPhoto(file){
 if(!file)return;
 const started=performance.now(),task=++photoTask;
 closeScan();
 $('upload-status').hidden=false;
 if(file.size>18*1024*1024){$('upload-status').textContent='请选用小于 18 MB 的演示图片。';return}
 $('upload-status').textContent='正在匹配商品图片并整理报价…';
 openScan(file);
 let sample=null;
 try{
  if(crypto.subtle){
   const result=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
   const hash=Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('');
   sample=DEMO_DATA.find(item=>item.photoHash===hash)
  }
  if(!sample){
   const grid=await fileImage(file);
   const scored=references.map(ref=>({sample:ref.sample,error:rms(grid,ref.rgb)})).sort((a,b)=>a.error-b.error);
   if(scored[0]?.error<16&&(!scored[1]||scored[1].error-scored[0].error>8))sample=scored[0].sample
  }
 }catch{}
 await present(sample,started,task)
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

$('install').addEventListener('click',()=>openDialog('添加到桌面','<p>用 Safari 打开在线演示页，点分享，再选「添加到主屏幕」。安卓可在浏览器菜单选择「添加到主屏幕」。</p>'));
$('searchform').addEventListener('submit',event=>{
 event.preventDefault();
 const normalize=s=>s.toLowerCase().replace(/\s+/g,'');
 const query=normalize($('keyword').value);
 const sample=DEMO_DATA.find(s=>[s.name,s.category,s.keyword,...(s.id==='mouse'?['G304']:[])].some(v=>normalize(v)===query));
 $('upload-status').hidden=false;
 $('upload-status').textContent='正在整理报价…';
 void present(sample,performance.now(),++photoTask)
});
$('go-home').addEventListener('click',renderHome);
$('scan-close').addEventListener('click',cancelScan);
$('scan-cancel').addEventListener('click',cancelScan);
$('scan-dialog').addEventListener('cancel',event=>{event.preventDefault();cancelScan()});
$('switch').addEventListener('click',renderHome);
$('pick').addEventListener('click',()=>$('photo').click());
$('photo').addEventListener('change',()=>{const file=$('photo').files[0];$('photo').value='';void selectPhoto(file)});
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
document.addEventListener('paste',event=>{if(!$('home').hidden&&!$('scan-dialog').open){const file=[...event.clipboardData.files].find(f=>f.type.startsWith('image/'));if(file)void selectPhoto(file)}});
