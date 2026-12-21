'use strict';
(() => {
const $=(s,p=document)=>p.querySelector(s);
const $$=(s,p=document)=>[...p.querySelectorAll(s)];
const prefersCalm=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const say=t=>{$('#live').textContent=t};
const ic=(name,cls='')=>`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-${name}"/></svg>`;
const logo=`<svg class="mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M3.5 8.5 11 2.8H27a2.5 2.5 0 0 1 2.5 2.5V17l-12 12.1a2.5 2.5 0 0 1-3.5 0L3.6 18.9a2.5 2.5 0 0 1-.1-3.4L15 4" fill="currentColor"/><circle cx="22.7" cy="9.4" r="2.45" fill="var(--bg)"/><path d="m7.3 16.3 6.7 6.6 8.1-8.1" stroke="var(--bg)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const B=(a,t,id='',cls='',attrs='')=>`<button type="button" data-act="${a}" data-id="${escapeHTML(id)}" class="${cls}" ${attrs}>${t}</button>`;
const escapeHTML=t=>String(t??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const esc=escapeHTML, chev=ic('ChevronRight','chev');
const num=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:Number.isInteger(+n)?0:2,maximumFractionDigits:2});
const yuan=n=>n>0?'¥'+num(n):'—';
const price=n=>n>0?`<b class="price ${num(n).length>=7?'compact-price':''}"><small>¥</small>${num(n)}</b>`:'<span class="muted">—</span>';
const localDate=(t,short=false)=>{const d=new Date(t);if(!Number.isFinite(+d))return '时间未知';const pad=v=>String(v).padStart(2,'0');return pad(d.getMonth()+1)+'/'+pad(d.getDate())+(short?'':' '+pad(d.getHours())+':'+pad(d.getMinutes()))};
const moneyValue=s=>{if(!s)return null;const x=Number(s);return Number.isFinite(x)&&x>0&&x<1e7&&Math.abs(Math.round(x*100)-x*100)<.0001?Math.round(x*100)/100:null};
const shortShop=o=>o.platform==='tb'?'淘宝 / 天猫':o.platform_name;
const initial=location.protocol==='file:';
const modal=$('#modal'),sheet=$('.sheet'),screen=$('.screen'),footer=$('.device>footer');
const desktop=matchMedia('(min-width:900px)');
const KEY='jianjia.notebook.v2';
const platformNames={tb:'淘宝 / 天猫',jd:'京东',pdd:'拼多多',dy:'抖音',sn:'苏宁易购',vip:'唯品会'};
const matchNames={probable:'疑似同款',uncertain:'待核对',similar:'相似款',excluded:'已排除',original:'截图价',user:'本人核对'};
let service=null, notes=[], S=null, noteImage='', uploadURL='', job=0, inFlight=null;
let tab=0,sort='rank',filter='',showAll=false,customOrder=[], talk=[], left='original', right='',diffOnly=true;
let galleryFirst=false,adding=false,sheetStack=[],lastFocus=null,toastTimer=0,drag=null,noClickUntil=0;
let activeQuery=null, progressTimer=0, referenceFile=null, queuedFile=null;
const photoResults=new Map();
try{const items=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(items))notes=items.filter(n=>n&&typeof n.keyword==='string'&&Array.isArray(n.offers)&&Array.isArray(n.platforms)&&typeof n.id==='number').slice(0,12)}catch{}
const isSaved=()=>S&&notes.some(n=>n.id===S.id);
const byId=id=>id==='original'?original():S?.offers.find(o=>o.id===id);
const inGroup=o=>picked().deal?.ids?.includes(o.id);
const splitSearch=()=>!!S?.photo_search;
const different=o=>o.match==='similar'||o.color_match==='conflict'||(S.appearance_only&&picked().deal?.scope==='visual'&&!inGroup(o)&&o.match!=='user');
const candidates=()=>S.offers.filter(o=>splitSearch()?(o.visual_source==='original'||o.match==='user')&&o.match!=='excluded':['probable','user','uncertain'].includes(o.match)&&!different(o));
const matched=()=>candidates().filter(o=>['probable','user'].includes(o.match)&&!isStale(o));
const similar=()=>S.offers.filter(o=>o.match!=='excluded'&&(splitSearch()?o.visual_source==='similar':different(o)));
const unverified=()=>splitSearch()?S.offers.filter(o=>o.match!=='excluded'&&o.match!=='user'&&!['original','similar'].includes(o.visual_source)):[];
function visualOrder(a,b){
 const tier=o=>inGroup(o)?0:o.id===picked().nearest_id?1:o.color_match==='conflict'?6:o.match==='similar'?5:o.color_match==='match'&&o.visual_score>=.68?2:o.visual_score>=.68?3:4;
 return tier(a)-tier(b)||(inGroup(a)&&inGroup(b)?a.reference_price-b.reference_price:0)||(b.visual_score??-1)-(a.visual_score??-1)||prefers(a,b)
}
const excluded=()=>S.offers.filter(o=>o.match==='excluded');
const prefers=(x,y)=>(x.rank-y.rank)||(x.reference_price-y.reference_price);
const best=()=>[...matched()].sort((x,y)=>x.reference_price-y.reference_price)[0];
const saving=()=>best()&&S.price?Math.round((S.price-best().reference_price)*100)/100:null;
const notice=t=>{const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true},3000)};
const safeURL=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const original=()=>({id:'original',details:S.details||{},title:S.keyword+(S.specification?' · '+S.specification:''),image:noteImage,reference_price:S.price,
  seller:'原始图片',platform_name:S.origin||'我的截图',platform:'original',match:'original',rank:0,condition:'截图中的标价或手动输入，需核对实付金额。',reasons:['原始商品'],collected_at:S.recorded||S.collected_at});
const previewURLs=new Map();
function releasePreviews(){
 for(const url of previewURLs.values())URL.revokeObjectURL(url);
 previewURLs.clear()
}
function thumb(src='',title='',cls=''){
 src=previewURLs.get(src)||src;
 const safe=src&&(src.startsWith('blob:')||src.startsWith('./assets/')?src:safeURL(src));
 return `<span class="thumb ph">${safe?`<img class="${cls}" src="${esc(safe)}" alt="${esc(title)}" referrerpolicy="no-referrer">`:''}${ic('Package',safe?'fallback':'')}</span>`
}
document.addEventListener('error',e=>{
 const el=e.target;if(el.tagName!=='IMG'||!el.parentElement?.classList.contains('thumb'))return;
 if(!el.dataset.attempt&&el.src.startsWith('https://')&&new URL(el.src).origin!==location.origin){
  el.dataset.attempt='proxy';el.src='./photo?src='+encodeURIComponent(el.src);return
 }
 el.remove()
},true);
function setNotes(list){
 try{localStorage.setItem(KEY,JSON.stringify(list));notes=list;return true}
 catch{notice('浏览器存储不足或已禁用，未能保存。');return false}
}
function saveNote(){
 const copy={...S,visual:S.visual?{...S.visual,neighbors:[],ranked:(S.visual.ranked||[]).map(({id,similarity,source,originalScore,similarScore})=>({id,similarity,source,originalScore,similarScore}))}:null,visual_ids:[],visual_region:null,visualPending:false,session:'',offers:S.offers.map(x=>({...x,image:x.image?.startsWith('blob:')?'':x.image}))};
 if(!isSaved()&&notes.length>=12){notice('已存 12 条笔记。请先移除不再需要的笔记。');return false}
 return setNotes([copy,...notes.filter(n=>n.id!==copy.id)])
}
function closePhoto(){if(uploadURL&&uploadURL.startsWith('blob:'))URL.revokeObjectURL(uploadURL);uploadURL='';queuedFile=null}
function clearImage(){stopVisual();releasePreviews();if(noteImage.startsWith('blob:'))URL.revokeObjectURL(noteImage);noteImage='';referenceFile=null;photoResults.clear()}
function resetView(){photoResults.clear();tab=S&&!splitSearch()&&!candidates().length&&similar().length?1:0;sort=S&&activeScores()&&(S.appearance_only||S.offers.some(o=>o.visual_score>=.68))?'visual':'rank';filter='';showAll=false;customOrder=[];talk=[];diffOnly=true}
function home(){
 if(modal.open)closeSheet();cancel();clearImage();S=null;resetView();render(true)
}
function header(){
 return `<div>${B('home',logo+'见价','','brand','aria-label="见价首页"')}<span class="crumb">/</span>${B('notes','比价笔记 '+ic('ChevronDown'),'','switch','aria-label="切换比价笔记"')}</div>
 <div class="h">${S?B('save',ic(isSaved()?'BookmarkCheck':'Bookmark'),'','iconbtn','aria-label="'+(isSaved()?'已保存的笔记':'保存笔记')+'"'):''}${B('pick',ic('Plus')+' 导入图片','','import')}</div>`
}
function noteRow(n){
 return `<div class="record">${B('load',thumb()+`<span><strong>${esc(n.keyword)}</strong><span class="desc">${localDate(n.collected_at)} · ${n.offers.length} 条记录${n.goal?' · 目标 '+yuan(n.goal):''}</span></span>`,n.id,'hover')+B('delete',ic('Trash2'),n.id,'iconbtn','aria-label="删除'+esc(n.keyword)+'"')}</div>`
}
function homeBody(){
 return `<div class="book home reveal">
   <section class="lookup"><div class="intro"><h1 class="paper-title">比价<span>笔记</span></h1><p>从一张商品图开始，看看别家卖多少。</p></div>
   <div data-act="pick" class="uploader">
    ${$('#home-art').innerHTML}
    <strong>导入商品图或购物截图</strong><small><span class="desktop-pick">点击选择，也可以拖入或粘贴图片</span><span class="phone-pick">从相册选择，或拍一张照片</span></small></div>
   <div class="photo-handoff">
    <p id="photo-receipt" role="status" hidden></p>
    <details id="photo-files">
     <summary>从「文件」导入</summary>
     <p>如果相册选图后没有提示，先在照片的分享菜单选「存储到文件」，再从这里选取。</p>
     <input id="input-photo-files" type="file" aria-label="从文件选择商品图片">
     <button type="button" data-act="confirm-file">确认导入</button>
    </details>
   </div>
   <form class="keyform" id="searchform">${ic('Search')}<input aria-label="商品关键词" placeholder="或输入商品名、品牌和型号" maxlength="48" required autocomplete="off"><button class="primary">查价</button></form>
   </section>
   <section class="markets">
    <div class="smallhead"><h3>可查平台</h3>${B('about','来源 '+chev)}</div>
    <ul class="market-index" aria-label="支持查询的平台">${[['淘','淘宝 / 天猫'],['京','京东'],['拼','拼多多'],['抖','抖音'],['苏','苏宁易购'],['唯','唯品会']].map(([symbol,name])=>`<li><i aria-hidden="true">${symbol}</i>${name}</li>`).join('')}</ul>
    <p class="source-foot">各平台的报价和优惠以本次查询结果为准。</p>
   </section>
   ${standalone()?'':B('install','<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="3" rx="4" width="16" height="18"/><path d="M12 7v7M8.5 10.5h7M10 18h4"/></svg>添加到桌面','','install-button')}
 </div>`
}
function visibleList(){
 let list=tab?similar():candidates();
 if(filter)list=list.filter(o=>o.platform===filter);
 if(sort==='visual')return list.sort(visualOrder);
 if(sort==='custom')return list.sort((a,b)=>customOrder.indexOf(a.id)-customOrder.indexOf(b.id));
 if(sort==='asc'||sort==='desc')return list.sort((a,b)=>(a.reference_price-b.reference_price)*(sort==='asc'?1:-1));
 const ranked=list.sort(prefers),seen=new Set(),lead=[],tail=[];
 for(const o of ranked){
   if(!seen.has(o.platform)){lead.push(o);seen.add(o.platform)}else tail.push(o)
 }
 return lead.concat(tail)
}
const listToShow=()=>visibleList().slice(0,showAll?100:5);
function row(o){
 return `<div class="twrap" data-row="${esc(o.id)}">
 ${B('reorder',ic('GripVertical'),o.id,'handle','aria-label="调整'+esc(shortShop(o))+'的顺序" title="按住拖动或点击排序"')}
 ${B('offer',`<span><b class="shopname">${esc(shortShop(o))}</b><span class="desc">${esc(o.color_match==='conflict'?'配色不同':imageScore(o)&&(S.appearance_only||o.visual_score>=.68)?'相似度 '+imageScore(o):o.seller||'店名未提供')}</span></span>
 <span class="terms">${esc(o.title)}</span>
 <span class="amount-col">${price(o.reference_price)}<span class="desc sign">${isStale(o)?'已过期':isCoupon(o)?'券后价':!o.base_price&&o.conditional_price?'活动待核对':matchNames[o.match]}</span></span>`,o.id,'trow hover '+(best()?.id===o.id?'low':''))}
 </div>`
}
function listBody(){
 if((S.appearance_only||splitSearch())&&S.visualPending)return '<p class="trail">正在核对商品主图和规格。</p>';
 const list=visibleList(),visible=listToShow();
 let html=`<div class="tablehead"><span>平台 / 店铺</span><span>商品与规格</span><span>参考价</span></div>`;
 html+=visible.map(row).join('')||`<div class="empty">${filter?'所选平台没有此类报价':splitSearch()?(tab?'未找到更多符合外观的相似商品':'暂无通过原图核验的报价'):tab?'没有单独列出的相似款':S.error?'报价源暂时不可用':'尚未找到匹配的报价'}<br>${B(filter?'clearfilter':splitSearch()&&!tab&&similar().length?'tab':'edit',filter?'清除筛选':splitSearch()&&!tab&&similar().length?'找相似':'修改关键词再查',splitSearch()&&!tab&&similar().length?1:'','smallbtn')}</div>`;
 if(list.length>5)html+=B('more',showAll?'收起更多报价 '+ic('ChevronUp'):'显示全部 '+list.length+' 条 '+ic('ChevronDown'),'','textbtn');
 if(splitSearch()&&!tab&&unverified().length)html+=`<details class="unverified-search"><summary>关键词补查 · ${unverified().length} 条待核图报价</summary><p class="trail">这些报价尚无足够原图匹配证据，单独供核对，不参与原图比价。</p>${unverified().slice(0,8).map(row).join('')}</details>`;
 return html
}
const sortLabel=()=>filter?(platformNames[filter]||'我的截图'):{rank:'按匹配度',visual:'主图相近',asc:'低价优先',desc:'高价优先',custom:'手动排序'}[sort];
const platformCount=()=>S.platforms.filter(p=>p.count>0).length;
/* Visually ranked results keep the platform price, link and eligibility together. */
let visualTask=null;
const isCoupon=o=>!!o?.coupon_url&&o.price_stage==='coupon';
const isStale=o=>!!o&&([o.valid_until,o.coupon_end].some(v=>v&&v*1000<=Date.now())||isCoupon(o)&&Date.parse(o.collected_at)+20*60*1000<=Date.now());
const qualified=o=>JJShop.hasProof(o);
const imageScore=o=>Number.isFinite(o?.visual_score)?o.visual_score.toFixed(3):'';
const picked=()=>splitSearch()?(S?.visual?.search_sources?S.visual:{}):S?.visual?.ranked?.length?S.visual:S?.picks||{};
const pickId=id=>id&&byId(id)&&!isStale(byId(id))?byId(id):null;
const firstValid=ids=>(ids||[]).map(pickId).find(Boolean);
const bestPick=()=>pickId(picked().deal?.id)||firstValid(picked().deal?.ids);
const activeScores=()=>!!S?.offers.some(o=>imageScore(o));
const tagPrice=o=>S?.fromSaved?'历史快照':isStale(o)?'已过期':isCoupon(o)?'券后价':o.conditional_price&&!o.base_price?'活动参考价':'参考价';
const shoppingLabel=o=>isCoupon(o)?o.purchase_type==='auto'?'用券购买':'领券购买':o.link_kind==='search'?'平台搜索':o.link_kind==='promotion'?'打开活动页':o.link_origin==='by_id'?'查看商品':'打开商品';
function shopLink(o,cls='jump',label=''){
 if(!o)return '';
 if(isStale(o)||(S?.fromSaved&&isCoupon(o)))return B('refresh','更新后核券','','smallbtn');
 const address=safeURL(isCoupon(o)?o.coupon_url:o.url);
 if(!address)return '';
 return `<a class="${cls}" href="${esc(address)}" target="_blank" data-purchase="${esc(o.id||'')}" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(label||shoppingLabel(o))}${ic('ArrowUpRight')}</a>`
}
function copyButton(o){
 if(!isCoupon(o)||!safeURL(o.coupon_url)||isStale(o)||S?.fromSaved)return '';
 return B('copy-coupon','复制券链接',o.id,'copy-coupon','aria-label="复制'+esc(o.seller||shortShop(o))+'券链接"')
}
async function copyCoupon(id,button){
 const o=byId(id);
 const link=safeURL(o?.coupon_url);
 if(!link||isStale(o)||S?.fromSaved)return notice('请先更新报价再复制券链接。');
 try{
  await navigator.clipboard.writeText(link);
  if(!button.isConnected)return;
  button.textContent='已复制';say('已复制领券链接，可在系统浏览器或平台内打开。');
  setTimeout(()=>{if(button.isConnected)button.textContent='复制券链接'},2300)
 }catch{
  show('copy',{link});const input=$('#manual-copy');input.focus();input.select()
 }
}
function qrButton(o){
 if(!S?.session||S.fromSaved||!o?.url||o.link_kind==='search'||isStale(o)||o.match==='excluded')return '';
 return B('open-qr','手机扫码',o.id,'open-qr','aria-label="手机扫码打开'+esc(o.seller||shortShop(o))+'"')
}
function qrBody(p){
 const o=byId(p.id);
 return `${photoInfo(o.thumbnail||o.image,o.title,[shortShop(o),o.seller].filter(Boolean).join(' · '))}
 <div class="qr-price">${tagPrice(o)} ${price(o.reference_price)}</div>
 ${isCoupon(o)?hint(o.coupon_caption+'。请在手机上核对账号资格和结算价。'):hint('扫码仅打开商品或活动页面，价格以平台显示为准。')}
 <div class="qr-block" aria-live="polite">${p.image?`<img src="${esc(p.image)}" alt="${isCoupon(o)?'商品领券':'商品'}二维码"><p>${esc(new URL(safeURL(o.url)).hostname)} · 与按钮链接一致</p>`:p.message?hint(p.message):'<span class="spin"></span><p>正在生成二维码…</p>'}</div>
 ${shopLink(o,'cta-link')+copyButton(o)}`
}
async function openQr(id){
 const note=S,o=byId(id);if(!o||isStale(o)||!S.session)return notice('请先更新报价。');
 show('qr',{id});const panel=topPanel();
 try{
  const info=await api('purchase-code',{session:note.session,id});
  if(panel!==topPanel()||note!==S)return;
  if(info.available&&info.id===id&&info.url===o.url&&info.image?.startsWith('data:image/png;base64,')&&!isStale(o))panel.data.image=info.image;
  else panel.data.message=info.message||'链接已变化，请先刷新报价。'
 }catch(e){panel.data.message=e.message}
 if(topPanel()===panel&&S===note)redrawSheet(false)
}
function dealCaption(o){
 if(qualified(o))return '有品牌授权凭证';
 if(o.color_match==='conflict')return '配色不同';
 if(o.match==='probable')return '疑似同款';
 if(o.match==='similar')return '规格或品牌不同';
 if(picked().deal?.scope==='visual'&&picked().deal.ids.includes(o.id))return '外观相近';
 return '规格待核对'
}
function dealDetails(o,mode){
 if(mode!=='leading'&&mode!=='alternative')return '';
 const d=o.details||{},fields=[];
 if(qualified(o))fields.push('可核对授权凭证');
 else if(o.seller)fields.push('品牌授权待核实');
 const parts=[d.颜色,d.尺码,d.面料含量||d.材质线索,d.纹理,d.连接方式].filter(Boolean);
 if(parts.length)fields.push(parts.slice(0,4).join(' · '));
 if(isCoupon(o)&&o.base_price>o.reference_price)fields.push('标价 ¥'+displayNumber(o.base_price)+(o.stacked?' · 叠加条件待确认':'，优惠约 ¥'+displayNumber(o.base_price-o.reference_price)));
 const diff=S.price&&o.match==='probable'?S.price-o.reference_price:mode==='alternative'?(bestPick()?.reference_price||0)-o.reference_price:0;
 if(diff>.005)fields.push((mode==='alternative'?'比推荐款':'比截图价')+'低 ¥'+displayNumber(diff));
 return fields.length?`<div class="deal-detail">${fields.map((v,i)=>i?' <span>'+esc(v)+'</span>':'<b>'+esc(v)+'</b>').join('')}</div>`:''
}
const displayNumber=value=>Number.isInteger(value)?String(value):value.toFixed(2);
function productTile(o,label='',mode=''){
 const promo=isCoupon(o);
 const diff=picked().alternative_notes?.[o.id];
 const store=[shortShop(o),o.seller].filter(Boolean).join(' · ');
 const sub=[promo?o.coupon_caption:'',imageScore(o)&&o.visual_score>=.68?(splitSearch()?(o.visual_source==='original'?'原图相似度 ':'视角相似度 '):'相似度 ')+imageScore(o):'',qualified(o)?'渠道附授权凭证':''].filter(Boolean);
 const card=B('offer',thumb(o.thumbnail||o.image,'','alt')+`<span class="tile-text"><strong>${esc(label||o.title)}</strong><span class="tile-store">${esc(store)}</span>${label?`<span class="tile-name">${esc(o.title)}</span>`:''}<span class="tile-score">${esc(sub.join(' · ')||o.reasons?.[0]||'规格待核对')}</span></span>`,o.id,'tile-info hover','aria-label="核对'+esc(o.title)+'报价详情"');
 return `<article class="offer-tile ${mode}">${card}<div class="tile-actions"><div><span class="tile-stage">${tagPrice(o)}</span>${price(o.reference_price)}</div>${shopLink(o)}<div class="tile-tools">${copyButton(o)+qrButton(o)}</div></div>${dealDetails(o,mode)}${diff?.length?B('compare-budget',esc(diff[0])+' · 逐项对照 '+chev,o.id,'budget-diff'):''}</article>`
}
function topTiles(){
 const info=picked(),main=bestPick(),auth=(info.authorized_ids||[]).map(pickId).find(qualified),coupon=firstValid(info.coupon_ids),alt=firstValid(info.alternative_ids);
 const nearest=pickId(info.nearest_id);
 const rows=[];
 const add=(o,t,mode='')=>{if(o&&!rows.some(row=>row.o.id===o.id))rows.push({o,t,mode})};
 const label=main?(main.link_kind==='search'?'仅有搜索报价':(info.deal?.scope==='probable'?'疑似同款':info.deal?.scope==='visual'?'疑似同款':'规格待核对')+(info.deal?.direct_count>1?(info.deal.scope!=='uncertain'?' · 可直达最低价':' · 候选低价'):'')):'';
 add(auth,'授权店'+(info.authorized_ids?.length>1?' · 直达低价':' · 渠道附凭证'),'leading');
 add(main,label,auth?'':'leading');
 if(!main)add(nearest,splitSearch()?'原图相近 · 型号待核对':nearest?.color_match==='match'?(S.clothing?.tint||(S.visual?.shade<0?'深色款':'浅色款'))+' · 型号待核对':'主图接近 · 型号待核对','leading');
 if(!auth&&!alt&&nearest&&nearest!==main&&(!main||inGroup(nearest))&&nearest.visual_score>(main?.visual_score||0)+.01)add(nearest,'主图最相近');
 if(coupon&&rows.length<3&&!alt)add(coupon,'可领券的报价');
 add(alt,'低预算平替','alternative');
 return rows.slice(0,3).map(x=>productTile(x.o,x.t,x.mode)).join('')
}
function unpricedCard(v){
 const n=(v.neighbors||[]).find(row=>row.id===v.unpriced_id);
 if(!n||S.fromSaved)return '';
 const info=thumb(n.image,'','alt')+`<span class="tile-text"><strong>主图更接近 · 暂无报价</strong><span class="tile-name">${esc(n.title)}</span><span class="tile-score">${esc(n.platform_name)} · 相似度 ${Number(n.similarity).toFixed(3)}</span></span>`;
 const go=n.url?shopLink(n,'jump','去核价'):B('new-search','按品名查价',n.title.slice(0,40),'smallbtn');
 return `<article class="offer-tile">${B('neighbors',info,'','tile-info hover')}${go}</article>`
}
function narrowModel(o){
 if(!S.appearance_only||!referenceFile||!o||o.visual_score<.76||!o.title||inGroup(o)||S.model||o.color_match==='conflict')return '';
 const codes=JJShop.models(o.title),b=JJShop.brand(o.title);
 if(!b||codes.length!==1||/([一二三四1-4]代).+([一二三四1-4]代)|混发|随机发/.test(o.title))return '';
 const code=codes[0].replace(/^AIRPODS(MAX|PRO)([23]?)$/,(_,v,n)=>'AirPods '+(v==='MAX'?'Max':'Pro')+(n?' '+n:''));
 return [b,code].join(' ')
}
function visualBody(){
 if(splitSearch())return sourceVisualBody();
 const v=S.visual||{},show=!!S.visualPending;
 const count=v.scored||0,near=v.neighbors?.length||0,p=picked();
 const narrow=!p.deal&&narrowModel(pickId(p.nearest_id));
 const tiles=topTiles(),couponCount=(p.coupon_ids||[]).filter(pickId).length;
 if(show&&!tiles)return `<div class="looking" role="status"><span class="spin"></span><span>正在核对各平台的商品主图<small>比较原图、旋转和倾斜视角</small></span></div>`;
 if(!tiles&&!near&&!count&&!v.message)return '';
 const lead=count?(S.appearance_only&&!S.price?(p.deal?'疑似同款比价':p.nearest_id?'相似款参考':'未确认同款'):'已比对 '+count+' 张主图'):near?'命中本机图库':show?'正在比对主图':'购买入口';
 const alternatives=(p.alternative_ids||[]).map(pickId).filter(isCoupon).length;
 const hasShownCoupon=couponCount||alternatives||isCoupon(pickId(p.nearest_id));
 const status=[S.indexed?'库内报价 '+localDate(S.collected_at):'',S.incomplete?'部分渠道请求未完成':'',couponCount?'可领券 '+couponCount+' 条':'',alternatives?'平替可领券 '+alternatives+' 条':'',v.focused?'已自动聚焦商品':''].filter(Boolean);
 const noDeal=!bestPick()&&!p.nearest_id&&!show&&count?hint('没有找到主图和配色都接近的商品。可框选主体重试，或补充品牌、型号。'):'';
 return `<div class="picks-head"><b>${show?'<span class="spin"></span>':''}${lead}</b>${B('gallery','看全部 '+chev,'','peek')}</div>${unpricedCard(v)}${tiles}${noDeal}
 ${narrow?B('confirm-model',esc('确认是'+(/^[A-Za-z]/.test(narrow)?' ':'')+narrow+'，再比价'),p.nearest_id,'smallbtn sku-search'):''}
 ${!narrow&&v.suggestion&&!S.fromSaved?B('new-search',esc('主图疑似 '+v.suggestion+' · 按型号补查'),v.suggestion,'smallbtn sku-search'):''}
 ${!tiles&&near&&!v.unpriced_id?B('gallery','去图库核价 · '+near+' 条线索 '+chev,'','textbtn'):''}
 ${v.message?`<p class="trail">${esc(v.message)} ${referenceFile&&S.session?B('visual-retry','重试图搜'):''}</p>`:''}
 ${tiles?`<p class="tile-note">${esc([...status,S.fromSaved?'历史报价，请先更新':hasShownCoupon?'领券资格与实付以结算页为准':'运费和库存以平台为准'].join(' · '))}</p>`:''}`
}
function sourceVisualBody(){
 const v=S.visual||{},pending=!!S.visualPending;
 const label=tab?'找相似':'原图比价';
 const intro=tab?'旋转、倾斜与主体裁切，补找相似商品。':'按原始商品图匹配平台主图，优先核对配色与规格。';
 if(pending)return `<p class="search-source-copy">${intro}</p><div class="looking" role="status"><span class="spin"></span><span>${tab?'正在补找其他视角的商品':'正在比对原图'}<small>查找多个平台的商品图片与报价</small></span></div>`;
 const list=tab?similar():candidates();
 const tiles=tab?list.slice().sort(visualOrder).slice(0,3).map(o=>{
  const label=o.color_match==='conflict'?'相似款 · 配色不同':o.match==='similar'?'外观相似 · 款式待核对':o.visual_score>=.82?'可能同款 · 需核对':'外观相似 · 型号待核对';
  return productTile(o,label,'')
 }).join(''):topTiles();
 const error=v.message?`<p class="trail">${esc(v.message)} ${referenceFile&&S.session?B('visual-retry','重试图搜'):''}</p>`:'';
 const narrow=!tab&&!picked().deal&&narrowModel(pickId(picked().nearest_id));
 return `<p class="search-source-copy">${intro}</p><div class="picks-head"><b>${label} · ${list.length} 条候选</b>${list.length?B('gallery','看全部 '+chev,tab?'similar':'original','peek'):''}</div>
 ${tiles||`<div class="source-empty">${tab?'暂无更多相似款':list.length?'当前原图候选需逐项核对':'尚未找到原图相近且规格可信的商品'}${!tab&&similar().length?B('tab','找相似 '+chev,1,'smallbtn'):''}</div>`}
 ${narrow?B('confirm-model','确认是 '+esc(narrow)+'，再核对价格',picked().nearest_id,'smallbtn sku-search'):''}
 ${!tab&&!narrow&&v.suggestion&&!S.fromSaved?B('new-search',esc('主图疑似 '+v.suggestion+' · 按型号补查'),v.suggestion,'smallbtn sku-search'):''}
 ${tab&&v.neighbors?.length?B('neighbors','本机图库还有 '+v.neighbors.length+' 张相近主图 '+chev,'','textbtn'):''}
 ${error}
 <p class="tile-note">${tab?'相似商品不参与原图同款最低价排序。':'同款、价格和优惠仍需核对实际规格及结算条件。'}</p>`
}
function galleryBody(p){
 const v=S.visual||{},pick=picked(),kind=p.kind||'all';
 const sorted=(splitSearch()&&p.source?(p.source==='similar'?similar():candidates()):S.offers).filter(o=>o.match!=='excluded'&&o.provider!=='个人截图')
  .sort(visualOrder);
 const candidates=kind==='all'?sorted:kind==='coupon'?sorted.filter(o=>isCoupon(o)&&!isStale(o)).sort((a,b)=>a.reference_price-b.reference_price):
  kind==='authorized'?(pick.authorized_ids||[]).map(pickId).filter(qualified):(pick.alternative_ids||[]).map(pickId).filter(Boolean);
 const within=candidates.filter(o=>pick.deal?.ids.includes(o.id)),outside=candidates.filter(o=>!pick.deal?.ids.includes(o.id));
 const sections=kind==='coupon'&&candidates.length?[[within,'优先匹配'],[outside,'其他规格或待核对']].filter(([group])=>group.length).map(([group,title])=>`<h3 class="coupon-section">${title} · ${group.length}</h3>`+group.map(o=>productTile(o,dealCaption(o),'gallery-tile')).join('')).join(''):'';
 const groups=p.source?[['all',p.source==='similar'?'找相似':'原图候选'],['coupon','可领券']]:[['all','全部'],['coupon','可领券'],['authorized','授权凭证'],['alternative','平替']];
 const desc={all:v.scored?'按主图相似度排列。图像分数只反映外观，具体货号、尺码与真伪需另行核实。':'按商品与规格匹配度排列，点商品可查来源和条件。',coupon:'只列附领券链接的报价，优先展示匹配商品。各组按券后价排序，点商品可核对用券条件。',authorized:'按有凭证且可跳转的候选价格排列。点开报价可查看渠道提供的品牌授权依据。',alternative:'同品类中外观接近、价格更低的不同品牌或款式。面料、用料和售后需单独核对。'};
 const empty=kind==='authorized'?'暂未取得可核对的品牌授权凭证。店名出现「旗舰」或「专卖」不能证明授权。':kind==='coupon'?'暂无可对应到商品的有效领券链接。':kind==='alternative'?'暂未找到价格更低且主图足够接近的平替。':'暂无可比较的报价。';
 const neighbors=v.neighbors||[];
 return `<div class="gallery-tabs">${groups.map(([key,label])=>B('gallery-mode',label,key,'smallbtn','aria-pressed="'+(kind===key)+'"')).join('')}</div>
 ${hint(desc[kind])}
 ${kind==='all'&&neighbors.length&&(!p.source||p.source==='similar')?B('neighbors','本机图库另有 '+neighbors.length+' 张相近主图 '+chev,'','textbtn'):''}
 ${sections||candidates.map(o=>productTile(o,kind==='all'?'':dealCaption(o),'gallery-tile')).join('')||`<div class="empty">${empty}</div>`}
 ${S.visualPending?hint('主图还在比对，可稍后重新打开。'):''}
 ${secondary('sources','查看各平台返回情况')}`
}
function neighborBody(){
 return hint('以下是本机曾比过的公开主图，当前没有对应报价。请在商品页核对价格，或重新查询。')+
 (S.visual?.neighbors||[]).map(o=>`<article class="neighbor">${photoInfo(o.image,o.title,o.platform_name+' · 相似度 '+Number(o.similarity).toFixed(3))}${o.url?shopLink(o,'jump','去商品页核价'):B('new-search','按品名查价 '+chev,o.title.slice(0,40),'textbtn')}</article>`).join('')
}
function stopVisual(){
 if(visualTask)visualTask.abort();
 visualTask=null
}
async function rankPhotos(note){
 if(!referenceFile||!note.session||note.text_only||note!==S)return;
 stopVisual();const task=visualTask=new AbortController();
 note.visualPending=true;
 if($('#visual-zone'))$('#visual-zone').innerHTML=visualBody();
 try{
  const headers={'X-Compare-Session':note.session,onPartial:({count,total,offer,preview})=>{
   if(task.signal.aborted||note!==S||!note.visualPending)return;
   if(preview&&offer&&!previewURLs.has(offer.image))previewURLs.set(offer.image,URL.createObjectURL(preview));
   const area=$('#visual-zone');
   if(area)area.innerHTML=splitSearch()&&tab?sourceVisualBody():'<div class="looking" role="status"><span class="spin"></span><span>正在核对'+(splitSearch()?'原图':'主图')+' '+count+' / '+total+'<small>尚有报价待核对，完成后再比较价格</small></span></div>'+(offer?productTile(offer,splitSearch()?'原图相近 · 核对中':'初步相似 · 核对中',''):'')
  }};
  if(note.visual_region)headers['X-Visual-Region']=JSON.stringify(note.visual_region);
  const result=await api('visual',referenceFile,task.signal,headers);
  if(task.signal.aborted||S!==note)return;
  for(const [image,blob] of result.previews||[]){
   if(!previewURLs.has(image))previewURLs.set(image,URL.createObjectURL(blob))
  }
  delete result.previews;
  note.visual=result;
  if(result.catalog&&service)service.image_search=result.catalog;
  for(const hit of result.ranked||[]){
   const o=byId(hit.id);if(!o)continue;
   o.visual_score=hit.similarity;o.original_score=hit.originalScore;o.similar_score=hit.similarScore;o.visual_source=hit.source;o.thumbnail=hit.thumbnail;o.color_match=hit.colorMatch;
   if(hit.colorMatch==='conflict'&&!o.reasons.includes('主图配色不同'))o.reasons.unshift('主图配色不同')
  }
  if((note.appearance_only||note.offers.some(o=>o.visual_score>=.68))&&activeScores()&&sort==='rank'&&!filter&&!showAll)sort='visual';
  say(result.scored?'已比对 '+result.scored+' 张主图，购买入口已更新。':result.message||'图库查询完成。')
 }catch(err){
  if(task.signal.aborted||S!==note)return;
  note.visual={message:err.message}
 }finally{
  if(task===visualTask&&S===note){
   visualTask=null;note.visualPending=false;
   if(isSaved())saveNote();
   const area=$('#visual-zone'),before=$('.tabbar')?.getBoundingClientRect().top;
   if(area)area.innerHTML=visualBody();
   const facts=$('#facts');if(facts)facts.innerHTML=priceFacts();
   if(!splitSearch()&&!tab&&!candidates().length&&similar().length)tab=1;
   if(!drag)redrawList();
   if(before<60)screen.scrollTop+=$('.tabbar').getBoundingClientRect().top-before;
   if(['gallery','offer'].includes(topPanel()?.kind)){topPanel().scroll=$('.scroll').scrollTop;redrawSheet(false)}
  }
 }
}

function summary(){
 const low=best(),d=saving(),offer=low||candidates().sort((x,y)=>x.reference_price-y.reference_price)[0];
 if(S.appearance_only&&!low){
  if(S.visualPending)return '正在比对主图、配色和型号。';
  if(bestPick())return '已按主图和型号或包装筛选，购买前请核对规格。';
  if(picked().nearest_id)return splitSearch()?'原图找到相近候选，具体型号和规格待确认。':'未确认同款，以下相似款不参与同款比价。';
  return '暂未确认同款。可点原图重新框选，或补充品牌线索。'
 }
 if(S.error&&S.offers.length===0)return '报价源暂时不可用。可修改关键词、追加截图或到各平台核对。';
 if(!offer)return '没有足够的同款线索。可以补充品牌、型号，或查看相似商品。';
 if(!low)return bestPick()?'可跳转的候选中，'+esc(shortShop(bestPick()))+'的'+tagPrice(bestPick())+'较低。规格尚待核对。':'尚无可直接比较的同款价格。请核对平台、型号或商品规格。';
 const tag=low.match==='user'?'追加截图中的报价':esc(shortShop(low))+(isCoupon(low)?'的券后参考价':'的参考价');
 if(low.link_kind==='search'&&bestPick()?.id!==low.id)return tag+'为 '+yuan(low.reference_price)+'，只有搜索页。下方另列可跳转的报价。';
 const note=d>0?'，比截图低 <b>'+yuan(d)+'</b>':d!==null?'，没有低于截图价':'';
 return tag+'为 <b>'+yuan(low.reference_price)+'</b>'+note+'。请核对规格和实付。'
}
function property(icon,label,content,cls=''){
 return `<div class="${cls}"><span class="prop">${ic(icon)} ${label}</span>${content}</div>`
}
function railBody(){
 const sources=platformCount();
 return `<div class="smallhead"><h3>查价记录</h3>${B('refresh',ic('RefreshCw')+' 更新报价')}</div>
 <p class="trail">${localDate(S.collected_at)} · ${S.fromSaved?'已保存的快照':S.indexed?'报价更新':S.cached?'近期缓存':'本次查询'} · ${esc(S.source)}</p>
 <div class="notebook">
 ${B('gallery',ic('Tag')+' 领券与店铺资质'+chev,'','disclose')}
 ${B('sources',chev+' 平台返回情况<span class="small">'+sources+' / '+S.platforms.length+' 有报价</span>','','disclose')}
 ${B('fold',chev+' 匹配依据<span class="small">'+excluded().length+' 条已排除</span>','','disclose','aria-expanded="false" aria-controls="specs"')}
 <div id="specs" class="inline-table" hidden><p class="small muted">按标题核对型号、容量、件数、接口和成色。名称相近无法确认品质或授权。</p>
 ${excluded().length?B('excluded','查看已排除的商品 '+chev,'','textbtn'):''}</div>
 ${B('add',ic('ImagePlus')+' 追加其他平台的截图','','disclose')}
 ${B('watch',ic(S.goal?'BellRing':'Bell')+(S.goal?'目标价 '+yuan(S.goal):'设置目标价')+'<span class="small">'+(S.goal&&best()&&best().reference_price<=S.goal?'已达到参考价':'更新时检查')+'</span>','','disclose')}
 ${B('timeline',ic('History')+' 价格记录<span class="small">'+(S.timeline||[]).length+' 次</span>','','disclose')}
 </div>
 <div class="syslinks">${B('edit',ic('PenLine')+' 改关键词','','smallbtn')+B('save',ic(isSaved()?'BookmarkCheck':'Bookmark')+(isSaved()?'已保存':'保存笔记'),'','smallbtn')}</div>
 <p class="trail">价格来自第三方搜索结果，可能含推广链接。未核实运费、优惠资格和库存。${B('about','查看说明')}</p>
 <div id="desk-dock"></div>`
}
const dock=()=>B('compare',ic('Table2')+' 逐项对照','','action secondary',S.offers.length?'':'disabled')+B('ask',ic('MessagesSquare')+' 问比价助手','','action primary');
function titleInfo(){
 const name=S.keyword,model=S.model||'',brand=S.brand||'';
 let heading=name,sub=S.specification||S.category;
 if(model&&/[0-9a-z]/i.test(model)&&brand&&name.toLowerCase().includes(brand.toLowerCase())){
  const escapedModel=Array.from(model.replace(/\s/g,'')).map(x=>x.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&')).join('\\s*');
  const re=new RegExp(escapedModel,'i');
  if(re.test(name)){
    const match=name.match(re)[0];
    heading=(model.toLowerCase().includes(brand.toLowerCase())?'':brand+' ')+match;
    const rest=name.replace(re,'').replace(brand,'').replace(/^[\s·-]+|[\s·-]+$/g,'');
    sub=[rest||S.category,S.specification].filter((v,i,a)=>v&&a.indexOf(v)===i).join(' · ')
  }
 }
 return [heading,[S.origin,S.appearance_only?(S.clothing?S.clothing.tint+(S.clothing.short?' · 撞色翻领':'')+' · 按图查找':S.shade===-1?'深色 · 按图查找':S.shade===1?'浅色 · 按图查找':'按外观查找'):'',sub&&sub!==heading?sub:''].filter(Boolean).join(' · ')||'按商品关键词查找']
}
function priceFacts(){
 if(splitSearch()){
  const list=tab?similar():candidates(),low=tab?null:best()||bestPick();
  const count=new Set(list.map(o=>o.platform)).size;
  return `<div class="properties">${property('Image','主图比对',`<span class="prop-value">${S.visualPending?'进行中':(S.visual?.scored||0)+' 张'}</span>`)}
  ${property('Tag',tab?'相似报价':low?(isCoupon(low)?'原图券后参考价':'原图参考低价'):'原图候选',low?price(low.reference_price):`<span class="prop-value">${S.visualPending?'核对中':list.length+' 条'}</span>`)}
  ${property('Store','报价平台',`<span class="prop-value">${S.visualPending?'查询中':count+' 家'}</span>`,'prop-save')}</div>`
 }
 const d=saving(),count=platformCount(),winning=best(),min=winning?.reference_price;
 const offered=bestPick();
 const tentative=!min&&offered?offered.reference_price:null;
 const s1=!S.price&&S.appearance_only?property('Image','主图比对',`<span class="prop-value">${S.visualPending?'进行中':(S.visual?.scored||0)+' 张'}</span>`):property('Image',S.price_label&&S.price_label!=='图中价格'?'图中'+S.price_label:'截图价',S.price?price(S.price):B('edit','补充价格','','edit-price'));
 const s2=property('Tag',S.fromSaved?'历史参考价':isCoupon(winning||offered)?'券后参考价':min?'匹配参考低价':tentative?(S.appearance_only?'疑似同款参考价':'待核对低价'):S.appearance_only?'候选报价':S.visualPending?'主图比对中':'待核对',min||tentative?price(min||tentative):`<span class="prop-value">${S.offers.length-excluded().length} 条</span>`);
 const s3=d>0?property('ArrowDownRight','参考差额',price(d),'prop-save'):property('Store','报价平台',`<span class="prop-value">${count} 家</span>`,'prop-save');
 return `<div class="properties">${s1+s2+s3}</div>${!S.appearance_only||!S.visualPending&&!bestPick()?B('ask',ic('NotebookText')+'<span>'+summary()+'</span>'+chev,'','memo'):''}`
}
function resultBody(){
 const count=platformCount();
 const [displayTitle,subtitle]=titleInfo();
 return `<div class="book spread">
 <div><div class="book-title">${B('product',thumb(noteImage,S.keyword,noteImage.startsWith('blob:')?'uploaded':''),'','','aria-label="查看原图与识别信息"')}
 <div><h2 class="${displayTitle.length>18?'long':''}">${esc(displayTitle)}</h2><p class="sub">${esc(subtitle)}</p></div>${S.appearance_only&&referenceFile&&S.options?.length?B('correct-kind','改品类','','change-category','aria-label="识别不对，修改品类"'):B('edit',ic('PenLine'),'','iconbtn','aria-label="修改商品和截图价"')}</div>
 <div id="facts">${priceFacts()}</div>
 ${splitSearch()?sourceTabs():''}
 <section id="visual-zone" aria-label="低价与相似商品">${visualBody()}</section>
 <div class="tabbar ${splitSearch()?'source-listbar':''}" role="group" aria-label="匹配范围">
 ${splitSearch()?'<b class="source-list-label">报价明细</b>':`
 ${B('tab',(S.appearance_only?'外观候选':'同款候选')+' <small>'+candidates().length+'</small>',0,'tab','aria-pressed="'+(!tab)+'"')}
 ${B('tab','相似款 <small>'+similar().length+'</small>',1,'tab','aria-pressed="'+!!tab+'"')}`}
 ${B('filter',ic('SlidersHorizontal')+'<span>'+sortLabel()+'</span>','','sort')}
 </div>
 <div class="tabpane">${listBody()}</div>
 <p class="trail">${localDate(S.collected_at)} · ${S.fromSaved?'历史快照':'搜索参考价'} · ${B('sources',count+' 个平台返回结果')}</p></div>
 <div class="rail result-rail">${railBody()}</div>
 </div>`
}
function sourceTabs(){
 return `<div class="source-tabs" role="group" aria-label="图片检索方式">
 ${B('tab',ic('Image')+'<span>原图比价<small>直接匹配原始商品图</small></span><b>'+ (S.visualPending?'…':candidates().length)+'</b>',0,'source-tab','aria-pressed="'+(!tab)+'"')}
 ${B('tab',ic('Search')+'<span>找相似<small>旋转、倾斜及外观匹配</small></span><b>'+ (S.visualPending?'…':similar().length)+'</b>',1,'source-tab','aria-pressed="'+!!tab+'"')}
 </div>`
}
function placeDock(){
 footer.hidden=desktop.matches||!S;
 footer.innerHTML=footer.hidden?'':dock();
 const slot=$('#desk-dock');
 if(slot)slot.innerHTML=desktop.matches?'<div class="dock">'+dock()+'</div>':''
}
function render(top=false){
 const y=screen.scrollTop,topbar=$('.top');
 topbar.hidden=!S;topbar.innerHTML=S?header():'';
 if(screen.contains(fileInput))document.body.append(fileInput);
 screen.innerHTML=S?resultBody():homeBody();
 fileInput.hidden=!!S;
 if(!S)$('.home .uploader').append(fileInput);
 placeDock();screen.scrollTop=top?0:y;
 document.title=S?'见价 · '+S.keyword:'见价 · 比价笔记'
}
desktop.addEventListener('change',placeDock);


/* Bottom sheets are full dialogs, also usable with Escape or a downward swipe. */
const mainAction=(a,label,id='',disabled=false)=>B(a,label,id,'action primary',disabled?'disabled':'');
const secondary=(a,label,id='')=>B(a,label,id,'action secondary');
const field=(id,label,value='',placeholder='',type='text')=>`<label class="formrow">${label}<input id="${id}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" type="${type}" ${type==='number'?'step=".01" min=".01" max="9999999" inputmode="decimal"':'maxlength="60"'}></label>`;
const rowsInfo=entries=>`<dl>${entries.filter(([,v])=>v!==''&&v!==null&&v!==undefined).map(([t,v])=>`<div class="specrow"><dt>${esc(t)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
const hint=t=>`<p class="note-inline">${esc(t)}</p>`;
const warn=xs=>xs?.length?hint(xs.join('。')):'';
const photoInfo=(src,title,sub='')=>`<div class="panel-photo">${thumb(src,title,'uploaded')}<div><strong>${esc(title)}</strong><span class="desc">${esc(sub)}</span></div></div>`;
const topPanel=()=>sheetStack.at(-1);
function cancel(){
 job++;if(inFlight)inFlight.abort();inFlight=null;activeQuery=null
}
function closeSheet(keepImage=false){
 clearInterval(progressTimer);
 if(modal.open)modal.close();
 sheet.getAnimations().forEach(x=>x.cancel());sheet.replaceChildren();sheet.style.cssText='';
 sheetStack=[];
 cropDrag=null;if(!keepImage)closePhoto();
 if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true})
}
function exitPanel(){
 if(['busy','error'].includes(topPanel()?.kind))cancel();
 closeSheet()
}
function back(){
 if(sheetStack.length<=1||topPanel()?.kind==='busy'){exitPanel();return}
 sheetStack.pop();redrawSheet()
}
function show(kind,data={},mode='push'){
 clearInterval(progressTimer);
 if(!modal.open){lastFocus=document.activeElement;sheetStack=[]}
 if(mode==='reset')sheetStack=[];
 if(mode==='replace')sheetStack.pop();
 if(topPanel())topPanel().scroll=$('.scroll',sheet)?.scrollTop||0;
 sheetStack.push({kind,data,scroll:0});redrawSheet()
}
function redrawSheet(focus=true){
 const p=topPanel(),wasOpen=modal.open;
 if(!p)return;
 const [title,html]=panels[p.kind](p.data);
 sheet.innerHTML=`<header class="sheet-top">${sheetStack.length>1?B('back',ic('ChevronLeft'),'','iconbtn','aria-label="返回"'):''}<h2 id="sheet-title">${title}</h2>${B('close',ic('X'),'','iconbtn','aria-label="关闭"')}</header><div class="scroll">${html}</div>`;
 if(!wasOpen){sheet.style.cssText='';modal.showModal()}
 else if(!prefersCalm())$('.scroll',sheet).animate([{opacity:.45,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:146,easing:'ease-out'});
 if(focus)$('[data-act="close"]',sheet)?.focus({preventScroll:true});
 $('.scroll',sheet).scrollTop=p.scroll||0;
}
function noteInfo(){
 return `<p class="note-inline">笔记只保存在当前浏览器。包含商品名、报价和查询时间，不保存原图。重新查价后会同步本机已保存的笔记。</p>
 ${notes.map(noteRow).join('')||'<div class="empty">还没有保存笔记。查价后点书签即可保存。</div>'}
 ${S?secondary('save',isSaved()?'更新当前笔记':'保存当前笔记'):''}
 ${B('home','返回首页','','textbtn')}`
}
function editBody(p){
 const v=p.item||S||{},append=!!p.add;
 let photo=uploadURL||noteImage;
 const why=v.reason||'';
 return `${photo?photoInfo(photo,v.query||v.keyword||'已选择图片',v.recognizer||'手动核对'):''}
 ${photo?B('crop-edit','只识别图中一部分','','smallbtn'):''}
 ${photo&&!append&&!v.text_only?(!v.query&&!v.keyword&&service?.image_search?.size?B('by-pixels','只按图片查本机图库','','textbtn'):''):''}
  ${warn(v.warnings)}${why?hint(why):''}
 ${!append&&v.options?.length?'<p class="trail">换个品类查价</p>'+choiceGrid(v):''}
 ${field('q-name','商品名与型号',v.query||v.keyword,'例如 罗技 G304 鼠标')}
 ${v.sku_hint?B('adopt-sku','补充图中货号 '+esc(v.sku_hint),v.sku_hint,'textbtn'):''}${field('q-spec','规格、颜色和包装',v.specification,'选填，例如 黑色 256GB')}
 <div class="paired">${field('q-price',append?'截图价（元）':'截图价（选填）',v.price?.amount??v.price??'','填实付金额','number')+field('q-source','来自平台',v.platform||v.origin||'','如 抖音')}</div>
 ${append?`<label class="change"><input id="same-check" type="checkbox">我已核对型号、规格和成色相同</label><p class="small muted">不勾选会放入相似款。明确有冲突的商品不会纳入同款价格。</p>`:''}
 <p class="small danger" id="form-error" role="alert"></p>
 ${mainAction(append?'add-submit':'submit',append?'添加到这份笔记':'确认并查价')}`
}
function marketSources(){
 return `<p class="note-inline">商品库按组自动更新，时间为报价获取时间。点「更新报价」可跳过商品库，直接查最新报价。没有报价可能是未收录、临时故障或没有匹配结果，可直接到对应平台再查。</p>
 <div class="source-rows">${S.platforms.map(x=>`<div class="specrow"><strong>${esc(x.platform)}</strong><span class="muted">${x.count?x.count+' 条 · '+x.matched+' 条疑似同款'+(x.updated?' · '+localDate(x.updated):''):esc(x.status)}</span><a href="${esc(safeURL(x.url))}" target="_blank" rel="noreferrer noopener">去核对 ↗</a></div>`).join('')}</div>
 ${rowsInfo([['数据来源',S.source],['查询时间',localDate(S.collected_at)],['搜索词',(S.queries||[S.keyword]).join(' / ')],['查价方式',S.queries?.length>1?'已补查并按原规格核对':'按原商品名查询']])}
 <p class="small muted">搜索卡片可能是起售价。未确认库存、店铺资质、活动或运费，结算页为准。平台链接可能包含推广参数。</p>
 ${mainAction('refresh','重新查询')}`
}
function offerBody(o){
 const origin=o.id==='original',personal=o.match==='user'||o.provider==='个人截图';
 const label=origin?'原始截图价':personal?'你提供的价格':tagPrice(o);
 const d=S.price?Math.round((S.price-o.reference_price)*100)/100:0;
 const rawUrl=safeURL(o.url);
 return `${photoInfo(o.image,o.title,o.platform_name+' · '+(o.seller||'未提供店名'))}
 <div class="line"><div><div class="small muted">${label}</div>${price(o.reference_price)}</div><span class="chip">${matchNames[o.match]}</span></div>
 <div style="margin:13px 0">${hint(o.reasons.join(' · '))}</div>
 ${rowsInfo([['与截图的参考差额',!origin&&S.price&&(o.match==='user'||o.match==='probable')?(d===0?'与截图相同':(d>0?'低 ':'高 ')+yuan(Math.abs(d))):null],
 ['折合单价',o.unit_price?'约 '+yuan(o.unit_price.amount)+' / '+o.unit_price.per+'（按 '+o.unit_price.count+' '+o.unit_price.per+' 换算）':null],
 ...Object.entries(o.details||{}),['主图相似度',imageScore(o)],['搜索标价',isCoupon(o)&&o.base_price&&o.reference_price!==o.base_price?yuan(o.base_price):null],['活动价线索',o.conditional_price&&!isCoupon(o)?yuan(o.conditional_price)+' · 未核实领券入口':null],['价格条件',o.condition],
  ['领券方式',isCoupon(o)?o.purchase_type==='auto'?'渠道标注自动用券，请核对结算页':'打开活动页领券，再核对适用规格':''],['券有效期至',o.coupon_end?new Date(o.coupon_end*1000).toLocaleString('zh-CN'):''],
 ['店铺信息',o.seller||'未提供'],['店铺资质',qualified(o)?o.brand_proof.label:o.seller_clue||'未核实经营主体和品牌授权'],['保修条款',o.warranty||'请查看平台售后承诺'],
 ['记录时间',localDate(o.collected_at)],['来源',origin?'导入或自行填写':o.provider]])}
 ${qualified(o)?`<a class="proof" href="${esc(safeURL(o.brand_proof.evidence))}" target="_blank" rel="noopener noreferrer">核对 ${esc(o.brand_proof.brand)} 授权凭证 ↗</a>`:''}
 ${picked().alternative_notes?.[o.id]?hint('与优先推荐的商品相比，'+picked().alternative_notes[o.id].join('。')+'。仅据标题，实际品质请到详情页核对。')+B('compare-budget','同推荐商品逐项对照 '+chev,o.id,'textbtn'):''}
 ${rawUrl?shopLink(o,'cta-link')+'<div class="entry-tools">'+copyButton(o)+qrButton(o)+'</div>'+`<p class="small muted" style="margin-top:6px">${o.link_kind==='search'?'未返回商品直达链接，已按标题生成平台搜索入口。':isCoupon(o)?'可能需登录或满足门槛。请在提交订单前确认券已生效，链接可能含推广参数。':'可能含推广参数，实际价格以结算页为准。'}</p>`:''} 
 ${origin?secondary('edit','修改商品信息'):secondary('compare','与原图逐项对照',o.id)}
 ${personal?B('remove-extra','移除这条截图报价',o.id,'textbtn danger'):''}`
}
function comparisons(a,b){
 const lines=[
  ['渠道',a.platform_name,b.platform_name],['商品标题',a.title,b.title],
  ...[...new Set([...Object.keys(a.details||{}),...Object.keys(b.details||{})])].map(key=>[key,a.details?.[key]||'未标明',b.details?.[key]||'未标明']),
  ...((a.unit_price||b.unit_price)?[['折合单价',...[a,b].map(o=>o.unit_price?'约 '+yuan(o.unit_price.amount)+' / '+o.unit_price.per:'待核对')]]:[]),
  ['店铺',a.seller||'待核对',b.seller||'待核对'],['资质线索',a.seller_clue||'未核实',b.seller_clue||'未核实'],
  ['报价性质',matchNames[a.match],matchNames[b.match]],
  ['活动价格',a.conditional_price?yuan(a.conditional_price):'未说明',b.conditional_price?yuan(b.conditional_price):'未说明'],
  ['价格条件',a.condition,b.condition],
  ['授权与保修',a.warranty||'未核实',b.warranty||'未核实'],
 ];
 return lines.filter(([,l,r])=>!diffOnly||l!==r).map(([name,l,r])=>`<div class="diff"><span>${esc(l)}</span><span>${name}</span><span>${esc(r)}</span></div>`).join('')||hint('已列明的信息一致。请在商品页继续核实规格和售后。')
}
function pairKey(){return [S?.session,left,right].join('|')}
function photoReview(a,b){
 if(!S.session||!service?.vision)return '';
 if(![a,b].every(o=>o.id==='original'?!!referenceFile:!!o.image))return '';
 const result=photoResults.get(pairKey());
 const inner=result?.loading?'<div class="photo-pending"><span class="spin"></span>正在比对两张图…</div>':
 result?.available?`<div class="photo-read"><b>图片里的差异</b><p>${esc(result.difference)}</p>
 ${result.left&&result.right?`<div class="diff"><span>${esc(result.left)}</span><span>外观</span><span>${esc(result.right)}</span></div>`:''}
 <small>${esc(result.notice)}</small></div>`:
 `${B('photos',ic('Image')+(result?' 重新看图':' 对比两张商品图'),'','photo-run')}
 <p class="small muted">${esc(result?.message||'读取平台主图，对比外形和配色。')}</p>`;
 return `<div id="photo-review" aria-live="polite">${inner}</div>`
}
async function reviewPhotos(){
 const a=byId(left),b=byId(right),key=pairKey(),note=S;
 if(!note?.session||!a||!b||photoResults.get(key)?.loading)return;
 const image=a.id==='original'||b.id==='original'?referenceFile:new Blob();
 if(!image)return;
 const headers={'X-Compare-Session':note.session,'X-Left-Offer':a.id,'X-Right-Offer':b.id};
 const update=()=>{
  const box=$('#photo-review');
  if(box&&S===note&&pairKey()===key)box.outerHTML=photoReview(a,b)
 };
 if(photoResults.size>=15)photoResults.delete(photoResults.keys().next().value);
 photoResults.set(key,{loading:true});update();
 let result;
 try{result=await api('appearance',image,undefined,headers)}
 catch(err){result={available:false,message:err.message}}
 if(S!==note)return;
 photoResults.set(key,result);update()
}
function comparisonBody(){
 const a=byId(left),b=byId(right);
 const allowed=[a,b].every(o=>['probable','original','user'].includes(o.match)&&o.reference_price);
 const d=allowed?Math.round((a.reference_price-b.reference_price)*100)/100:0;
 const note=allowed?(d===0?'两条标价相同。':(d>0?'右侧':'左侧')+'参考价低 '+yuan(Math.abs(d))+'。')+'核对运费与优惠后再决定。':'规格或价格未核实，暂不计算可省金额。'+b.reasons.join('，')+'。';
 return `<div class="pair">${[a,b].map((o,i)=>`<div>${B('select-side','<span>'+esc(o.platform_name)+'</span>'+ic('ChevronDown'),i,'choice','aria-label="切换'+(i?'右':'左')+'侧商品"')}
 ${thumb(o.image,o.title,o.id==='original'?'uploaded':'external')}<span class="model-title">${esc(o.title)}</span>${price(o.reference_price)}</div>`).join('')}</div>
 ${hint(note)}
 ${photoReview(a,b)}
 <div class="line"><b>规格与保障</b><label class="change"><input type="checkbox" id="diff-only" ${diffOnly?'checked':''}>只看差异</label></div>
 <div id="diff-rows">${comparisons(a,b)}</div>
 <p class="small muted">无法仅凭图片判断质量、真伪或保修。店名中的旗舰、自营等字样需要平台认证佐证。</p>
 ${secondary('offer','核对右侧报价',right)}`
}
function pickComparison(side){
 const other=side===0?right:left;
 return '<div class="options-list">'+[original(),...S.offers].filter(o=>o.id!==other).map(o=>B('pair','<span>'+esc(o.platform_name)+' · '+yuan(o.reference_price)+'<span class="desc">'+esc(o.title)+'</span></span>'+chev,o.id,'list-button')).join('')+'</div>'
}
function watchBody(){
 const val=S.goal||null;
 return `${photoInfo(noteImage,S.keyword,best()?'当前匹配参考价 '+yuan(best().reference_price):'没有已匹配的同款参考价')}
 ${field('goal','目标价（元）',val||'','期望价格','number')}
 ${hint('设置后保存到本机笔记。下次点击「更新报价」时检查疑似同款参考价，不会在后台定时查询或发送系统通知。')}
 <p class="small danger" id="form-error"></p>${mainAction('set-goal','保存目标价')+ (S.goal?B('clear-goal','取消目标价','','textbtn'):'')}`
}
function sourceProduct(){
 return `${noteImage?`<img class="full" style="max-height:330px;object-fit:contain;background:var(--wash)" src="${esc(noteImage)}" alt="本次导入图片">`:hint(S.fromSaved?'为保护隐私，原图未保存在笔记中。':'本次通过关键词查价。')}
 ${rowsInfo([['商品',S.keyword],['识别方式',S.recognizer||'手动输入'],['识别耗时',S.elapsed?S.elapsed+' 秒':''],['品牌',S.brand||''],['型号',S.model||''],['按外观描述',S.appearance_query||''],['规格',S.specification||'待确认'],['平台',S.origin||'未指定'],['截图店铺',S.seller],['截图价格',S.price_label?S.price_label+' '+yuan(S.price):yuan(S.price)],['主图比对',S.visual?.views?S.visual.views+' 个视角 · '+(S.visual.scored||0)+' 张商品图':''],['查价时间',localDate(S.collected_at)]])}
 ${S.sku_hint?hint('画面中另有货号 '+S.sku_hint+'，请核对与所选商品是否对应。'):''}${warn(S.warnings)}${mainAction('edit','校正识别结果')}${noteImage?secondary('crop-edit','框选商品重新识别'):''}
 ${S.appearance_query&&S.appearance_query!==S.keyword?secondary('appearance','按外观关键词再查'):''}`
}
function askBody(){
 return `<p class="note-inline">仅根据本次联网报价回答。可按平台、预算、规格和店铺筛选。</p>
 <div class="syslinks" style="margin-top:12px">${['最低价链接','最像哪件','领券购买','用券门槛','授权店低价','低预算平替','规格有何区别','用料与品质',S.offers.some(o=>o.unit_price)?'折合单价':'查看来源'].map(t=>B('question',t,t,'smallbtn')).join('')}</div>
 <div class="talk" aria-live="polite">${talk.map(x=>`<div class="question">${esc(x.q)}</div><div class="answer">${esc(x.text)}
 ${x.direct_id?shopLink(pickId(x.direct_id),'cta-link'):''}
  ${(x.ids||[]).map(id=>byId(id)?B('offer',esc(byId(id).platform_name)+' · '+yuan(byId(id).reference_price)+' '+chev,id):'').join('')}
 ${x.search?B('new-search','查找 '+esc(x.search)+' '+chev,x.search):''}</div>`).join('')}</div>
 ${S.fromSaved?secondary('refresh','更新后追问'):''}
 <form id="askform" class="keyform"><input aria-label="向比价助手提问" autocomplete="off" maxlength="110" placeholder="例如，只看淘宝 300 元以内" required><button class="primary" aria-label="发送提问">${ic('SendHorizontal')}</button></form>`
}
const infoBody=()=>`<div class="panel-photo"><span class="thumb ph">${logo}</span><div><strong>见价 · 比价笔记</strong><span class="desc">本机识图与只读商品查询</span></div></div>
 <h3>识图与比价</h3><p>选择、粘贴或拖入单件商品图片。截图价会尽量从文字提取，纯照片按外观推测。若原图包含私人信息，建议先裁掉无关部分。可手动改正商品名和规格。</p>
 <p>查价时，见价向虾虾优惠发送商品关键词，获取多个平台的公开报价。跳转链接可能带推广参数。见价没有登录或支付权限，也不收取货款。</p>
 <h3>怎样比较</h3><p>从图片识别商品类别、品牌或型号，再对照多个角度的商品主图。标题相似、店铺名带“官方”都不能证明是同款或正品。仅对有活动信息及领券入口的商品显示券后价，能否领券、运费和实付以平台结算页为准。</p>
 <h3>识图与存储</h3><p>本机识图在浏览器内处理，首次按需下载约 115 MB。在线识图时，见价服务器会用商品缩略图分析外观和图中品类词，不保存图片，也不把识别出的原文发给商家。查价向报价服务发送商品关键词。请先裁掉个人信息。保存的笔记仅在当前浏览器可见。</p>
 ${rowsInfo([['公开主图库',service?.image_search?.size+' 条 · 7 天清理'],['识别方式','本机或在线识图'],['助手','根据当次报价回答']])}
 ${B('catalog','管理本机图库'+chev,'','textbtn')}
 <h3>图像与字体</h3><p class="small">项目的耳机照片来自 Unsplash 的 <a href="https://unsplash.com/photos/black-wireless-headphones-on-white-desk-P7KF3cTRKcE" target="_blank" rel="noreferrer noopener">Sam Grozyan</a>、<a href="https://unsplash.com/photos/a-pair-of-black-headphones-on-a-white-background-OnUG2D_cWpg" target="_blank" rel="noreferrer noopener">Andrey Matveev</a>。数字采用 Instrument Sans，图标采用 Lucide。<a href="./licenses/sources.txt" target="_blank" rel="noopener">开源许可与来源</a></p>`;
function timeline(){
 const list=S.timeline||[];
 return hint('只记录本机查询时的匹配参考低价。缺少可比报价时保留空值，未进行后台监控。')+
 rowsInfo([...list].reverse().map(x=>[localDate(x.time),x.price?yuan(x.price):'暂无匹配价']))+
 secondary('refresh','更新报价')
}
/* Crop a selected product locally before repeating recognition. */
const croppedStart=()=>({l:.06,t:.065,r:.94,b:.935});
const cropStyle=c=>`left:${c.l*100}%;top:${c.t*100}%;width:${(c.r-c.l)*100}%;height:${(c.b-c.t)*100}%`;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function cropBody(p){
 return `<p class="note-inline">拖动四角，框住一件商品及其名称、规格和价格。框外内容不参与本次识别。</p>
 <div class="crop-stage"><div id="crop-area">
 <img src="${esc(p.source)}" alt="待框选的商品图片" draggable="false">
 <div id="crop-box" style="${cropStyle(p.bounds)}">
 <button type="button" data-grip="move" aria-label="移动选区，方向键微调"></button>
 ${[['lt','左上'],['rt','右上'],['lb','左下'],['rb','右下']].map(([g,n])=>`<button type="button" data-grip="${g}" aria-label="调整${n}角，方向键微调"></button>`).join('')}
 </div></div></div>
 <div class="line">${B('crop-reset','重新框选','','smallbtn')}<output class="small muted" id="crop-size"></output></div>
 <p id="form-error" class="small danger" role="alert"></p>
 ${mainAction('crop-run','识别框选区域')}${p.allowFull?B('crop-full','直接识别整张图','','textbtn'):''}`
}
function startCrop(add=false,file=null){
 if(!(uploadURL||noteImage))return;
 show('crop',{source:uploadURL||noteImage,bounds:croppedStart(),add,allowFull:!!file,file},file?'reset':'push');
 const img=$('#crop-area img');
 img.onload=drawCrop;
 img.onerror=()=>{if(img.isConnected){$('#crop-area').hidden=true;$('.crop-stage').hidden=true;$('[data-act="crop-run"]').disabled=true;errorForm('浏览器无法预览该格式。可用原图识别，或改用 JPEG、PNG。')}};
 if(img.complete){if(img.naturalWidth)drawCrop();else img.onerror()}
}
function drawCrop(){
 const area=$('#crop-area');if(!area||topPanel()?.kind!=='crop')return;
 const img=$('img',area),c=topPanel().data.bounds;
 $('#crop-box').style.cssText=cropStyle(c);
 if(img.naturalWidth)$('#crop-size').textContent=Math.round((c.r-c.l)*img.naturalWidth)+' × '+Math.round((c.b-c.t)*img.naturalHeight)
}
let cropDrag=null;
function shiftCrop(grip,base,x,y){
 if(topPanel()?.kind!=='crop')return;
 const c={...base},rect=$('#crop-area').getBoundingClientRect();
 const w=Math.min(.32,Math.max(.05,36/rect.width)),h=Math.min(.32,Math.max(.05,36/rect.height));
 if(grip==='move'){
  x=clamp(x,-c.l,1-c.r);y=clamp(y,-c.t,1-c.b);
  c.l+=x;c.r+=x;c.t+=y;c.b+=y
 }else{
  if(grip.includes('l'))c.l=clamp(c.l+x,0,c.r-w);
  if(grip.includes('r'))c.r=clamp(c.r+x,c.l+w,1);
  if(grip.includes('t'))c.t=clamp(c.t+y,0,c.b-h);
  if(grip.includes('b'))c.b=clamp(c.b+y,c.t+h,1)
 }
 topPanel().data.bounds=c;drawCrop()
}
sheet.addEventListener('pointerdown',e=>{
 const handle=e.target.closest('[data-grip]');if(!handle||!e.isPrimary||e.button!==0)return;
 const rect=$('#crop-area').getBoundingClientRect();
 cropDrag={handle,pid:e.pointerId,grip:handle.dataset.grip,base:{...topPanel().data.bounds},x:e.clientX,y:e.clientY,w:rect.width,h:rect.height};
 handle.setPointerCapture(e.pointerId)
});
sheet.addEventListener('pointermove',e=>{
 const d=cropDrag;if(!d||d.pid!==e.pointerId||!d.handle.isConnected)return;
 shiftCrop(d.grip,d.base,(e.clientX-d.x)/d.w,(e.clientY-d.y)/d.h)
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])sheet.addEventListener(event,e=>{if(cropDrag?.pid===e.pointerId)cropDrag=null});
sheet.addEventListener('keydown',e=>{
 const grip=e.target.dataset?.grip;if(!grip||!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key))return;
 e.preventDefault();const step=e.shiftKey ? .05 : .01;
 shiftCrop(grip,topPanel().data.bounds,step*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),step*((e.key==='ArrowDown')-(e.key==='ArrowUp')))
});
async function commitCrop(full=false){
 const panel=topPanel(),{bounds:c,source,add}=panel.data;
 const img=$('#crop-area img');
 if(!img)return;
 try{
  let image;
  if(full)image=panel.data.file;
  else{
   await img.decode();
   image=await croppedBlob(img,c);
   if(!image){errorForm('选区太小，请扩大范围。');return}
  }
  if(topPanel()!==panel)return;
  if(!image)throw Error();await importFile(image,add)
 }catch{if(topPanel()===panel)errorForm('暂时无法读取选区，请换一张 JPEG 或 PNG 图片。')}
}

let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
window.addEventListener('appinstalled',()=>{installPrompt=null;$('.home .install-button')?.remove();notice('已添加到桌面')});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
function installBody(){
 return (standalone()?hint('见价已在独立窗口中打开。'):'')+
 `<h3>iPhone</h3><p>用 Safari 打开网页，点分享按钮，选择“添加到主屏幕”，再点“添加”。</p>
 <h3>安卓</h3><p>在手机浏览器的菜单里，选择“添加到主屏幕”或“安装应用”。</p>
 <p class="small muted">从微信打开时，可以先点右上角的菜单，选择“在浏览器中打开”。无需下载单独的安装包。</p>`+
 (installPrompt?mainAction('install-now','添加到桌面'):'')+secondary('copy-site','复制网页地址')
}
async function promptInstall(){
 const prompt=installPrompt;if(!prompt)return;installPrompt=null;
 try{await prompt.prompt();await prompt.userChoice}catch{notice('请用浏览器菜单添加到桌面')}
 if(topPanel()?.kind==='install')redrawSheet(false)
}
function localLook(p){
 const hits=p.neighbors||[];
 return `${photoInfo(uploadURL||noteImage,'只按图片找','不读商品文案 · 本机对比 5 个视角')}
 ${p.loading?'<div class="looking"><span class="spin"></span>正在对比本机图库…</div>':
  hint(p.message||(hits.length?'下方按外观接近程度排列。点击「查这件的价格」才会按选中的商品线索联网查价。':'图库暂无相近主图。可以先用常规识图补充品类，再查各平台。'))}
 ${hits.map(o=>`<article class="neighbor">${photoInfo(o.image,o.title,o.platform_name+' · 相似度 '+Number(o.similarity).toFixed(3))}
   <div class="index-actions">${B('lookup-neighbor','查这件的价格 '+chev,o.id,'smallbtn')}${o.url?shopLink(o,'jump','打开商品'):''}</div></article>`).join('')}
 ${!p.loading?secondary('local-recognize','用本机模型识别并查价'):''}`
}
async function browseIndex(mode='push'){
 const file=queuedFile||referenceFile;
 if(!file)return;
 show('by-pixels',{loading:true},mode);
 const panel=topPanel();
 try{
  const result=await api('visual',file);
  if(topPanel()!==panel)return;
  panel.data={...result,loading:false};
  if(service&&result.catalog)service.image_search=result.catalog;
 }catch(err){panel.data={message:err.message}}
 if(topPanel()===panel)redrawSheet(false)
}
function priceNeighbor(id){
 const row=topPanel()?.data?.neighbors?.find(o=>o.id===id);
 if(!row)return;
 const query=row.search_hint||row.title.slice(0,28);
 const info={query,visual_ids:[id],image_hint:query,category:row.category||'',appearance_only:true,recognizer:'本机图库 · 仅按主图',
    warnings:['品牌和品类取自选中商品，仅作补充检索。请核对规格与实际店铺。']};
 search(info,!queuedFile&&!!S)
}
function catalogBody(){
 const catalog=service?.image_search||{};
 return `${hint('图库只保存公开商品的主图特征、标题、商品编号和可用的公开链接。导入的原图、个人图片特征和历史价格不进图库。')}
 ${rowsInfo([['本机模型',catalog.ready?catalog.model:'未就绪'],['公开商品',String(catalog.size||0)+' 条'],['平台',(catalog.platforms||[]).map(k=>platformNames[k]).join('、')||'尚无收录'],['保留期限','7 天 · 最多 240 条']])}
 <p class="small muted">先用原图、旋转和倾斜视角检索本机图库，再从查到的商品中比对主图。首次使用或图库较小时，识别的品类与品牌会影响候选范围。</p>
 ${catalog.size?mainAction('gallery-pick','只按图片找商品')+B('catalog-confirm','清空公开主图索引','','textbtn'):secondary('pick','导入第一张商品图')}`
}
async function clearCatalog(){
 const panel=topPanel();
 try{
  const stats=await api('clear-catalog',{confirm:'clear-public-index'});
  if(service)service.image_search={...service.image_search,...stats};
  if(topPanel()===panel){closeSheet();notice('本机图库已清空，保存的笔记不受影响。')}
 }catch(e){if(topPanel()===panel)errorForm(e.message)}
}
function cardSelection(p){
 return hint('选择要查的一件商品。只用对应的主图检索，截图里的券后价保留作对照。')+
 p.info.cards.map((c,i)=>{
  const [l,t,r,b]=c.region;
  const style='left:'+(-100*l/(r-l))+'%;top:'+(-100*t/(b-t))+'%;width:'+(100/(r-l))+'%;height:'+(100/(b-t))+'%';
  return B('card-use',`<span class="card-picture"><img alt="" src="${esc(uploadURL)}" style="${style}"></span><span class="tile-text"><strong>${esc(c.query)}</strong><span class="tile-store">${esc(c.seller)}</span><span class="card-price">${price(c.price?.amount)} <small>${esc(c.stage)}</small></span></span><span class="card-continue">${p.add?'追加': '查价'} ${chev}</span>`,i,'card-pick hover')
 }).join('')+
 (p.info.cards.length===1&&p.info.cards[0].sku_hint?hint('图中还有货号 '+p.info.cards[0].sku_hint+'。可在查价后点铅笔核对。'):'')+
 `<p class="small danger" id="form-error" role="alert"></p>`+secondary('crop-edit','手动框选其他商品')
}
async function chooseCard(index){
 const panel=topPanel(),{info,add}=panel.data,c=info.cards[index];
 if(!c||!uploadURL)return;
 const img=new Image();img.src=uploadURL;
 try{
  await img.decode();
  const [l,t,r,b]=c.region;
  const file=await croppedBlob(img,{l,t,r,b});
  if(!file)throw Error();
  if(panel!==topPanel())return;
  closePhoto();queuedFile=file;uploadURL=URL.createObjectURL(file);
  const selected={...c,platform:info.platform||'截图商品卡',brand:'',model:'',specification:'',visual_region:null,
   category:c.visual_category||'',appearance_only:true,recognizer:'商品卡 · '+c.seller,elapsed:info.elapsed};
  if(add){show('edit',{item:selected,add:true},'reset');return}
  await search(selected,false)
 }catch(e){if(panel===topPanel())errorForm('无法读取这张商品卡，请手动框选。')}
}
async function croppedBlob(img,c){
 const sx=Math.round(c.l*img.naturalWidth),sy=Math.round(c.t*img.naturalHeight);
 const sw=Math.min(img.naturalWidth-sx,Math.round((c.r-c.l)*img.naturalWidth));
 const sh=Math.min(img.naturalHeight-sy,Math.round((c.b-c.t)*img.naturalHeight));
 if(sw<24||sh<24)return null;
 const scale=Math.min(1,2400/Math.max(sw,sh));
 const canvas=document.createElement('canvas');canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
 const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
 return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95))
}

const onlineNotice=()=>'<p class="trail">在线识图会把商品缩略图发给见价，核对外观和图中的品类词，处理后不保存图片。截图里有姓名、地址或订单号时，请先框选商品。</p>';
function choiceGrid(item){
 return '<div class="category-choice">'+item.options.map(name=>B('image-option',esc(name)+ic('ArrowUpRight'),name,'category-pick')).join('')+'</div>'
}
const panels={
 'image-unclear':({item})=>['没看清商品',`
  <div class="choice-preview"><img alt="待识别图片" src="${esc(uploadURL)}"><p>请框选一件商品，尽量保留完整轮廓，避开聊天文字和页面边框。</p></div>
  ${mainAction('crop-edit','框选商品')}
  ${secondary('pick','换一张图片')}
  ${B('category-edit','自己填写商品名','','textbtn')}`],
 'category-choice':({item})=>['图里是哪件商品？',`
  <div class="choice-preview"><img alt="待确认的商品" src="${esc(uploadURL||noteImage)}"><p>${esc(item.warnings?.[0]||'选择品类后开始查价。')}</p></div>
  ${choiceGrid(item)}
  ${secondary('crop-edit','重新框选商品')}
  ${B('category-edit',item.keyword?'修改商品名、型号和截图价':'都不对，自己填写','','textbtn')}`],
 'recognition-mode':p=>['图片已导入',`<div class="scan-image still"><img alt="待识别的商品" src="${esc(uploadURL)}"></div>
 ${onlineNotice()}${mainAction('image-online','在线识图并比价')}
 ${secondary('crop-edit','先框选商品')}
 ${B('image-retry','仅在本机识别','','textbtn')}
 <p class="trail">本机模式可读取订单文字，首次约下载 115 MB。仅在本机处理图片。</p>`],
 'by-pixels':p=>['以图搜图',localLook(p)],
 qr:p=>['手机扫码打开',qrBody(p)],
 copy:p=>['复制券链接',hint('浏览器未开放剪贴板权限。长按或按 Ctrl+C 复制完整链接。')+`<label class="formrow">商品领券链接<input id="manual-copy" readonly value="${esc(p.link)}"></label>`],
 cards:p=>['选择截图中的商品',cardSelection(p)],
 gallery:p=>['商品与购买入口',galleryBody(p)],
 neighbors:()=>['本机图库线索',neighborBody()],
 install:()=>['添加到桌面',installBody()],
 catalog:()=>['本机图库',catalogBody()],
 'catalog-confirm':()=>['清空本机图库',hint('公开商品的主图特征与索引将被移除，下次查价会重新积累。')+mainAction('clear-catalog','确认清空')+secondary('back','取消')],
 crop:p=>['框选商品',cropBody(p)],
 notes:()=>['比价笔记',noteInfo()],
 busy:p=>[p.title,`${p.image?`<div class="scan-image"><img src="${esc(p.image)}" alt="所选商品图片"></div>`:''}<div class="waiting" role="status">${p.steps.map((s,i)=>`<div class="h ${i>p.n?'muted':''}">${i<p.n?ic('CheckCircle2','yes'):i===p.n?'<span class="spin"></span>':ic('Clock3')}<span>${esc(s)}</span></div>`).join('')}</div><p id="progress-time" class="trail" aria-live="off"></p>${p.title==='识别商品'?onlineNotice()+secondary('image-online','改用在线识图'):''}${B('close','取消','','textbtn')}`],
 edit:p=>[p.add?'核对追加的截图':'确认商品信息',editBody(p)],
 offer:p=>[esc(byId(p.id).platform_name)+' · 报价详情',offerBody(byId(p.id))],
 filter:()=>['排序与筛选',filterBody()],
 sources:()=>['平台返回情况',marketSources()],
 compare:()=>['逐项对照',comparisonBody()],
 choose:p=>['选择对照商品',pickComparison(p.side)],
 ask:()=>['比价助手',askBody()],
 product:()=>['原图与商品信息',sourceProduct()],
 watch:()=>['目标价',watchBody()],
 timeline:()=>['价格记录',timeline()],
 about:()=>['关于见价',infoBody()],
 remove:p=>['移除笔记',hint('将从此浏览器删除「'+p.title+'」的报价和目标价。')+mainAction('confirm-delete','确认移除',p.id)+B('close','取消','','textbtn')],
 excluded:()=>['不参与同款比较','<div class="options-list">'+excluded().map(o=>B('offer','<span>'+esc(o.title)+'<span class="desc">'+esc(o.reasons.join(' · '))+'</span></span>'+chev,o.id,'list-button')).join('')+'</div>'],
 move:p=>['调整排序',hint('也可直接拖动各条报价左侧的手柄。')+mainAction('up','上移一位',p.id,visibleList()[0]?.id===p.id)+B('down','下移一位',p.id,'action secondary',visibleList().at(-1)?.id===p.id?'disabled':'')],
 error:p=>['暂未完成',hint(p.text)+(p.imageRetry&&queuedFile?onlineNotice()+mainAction('image-online',p.online?'重新在线识图':'在线识图并比价')+secondary('crop-edit','框选商品再识别')+B('image-retry','重试本机识图','','textbtn'):'')+ (p.retry?mainAction('retry','重新查价'):'')+B('type','改用商品名查询','','textbtn')+B('pick','换一张图片','','textbtn')]
};
function filterBody(){
 const list=tab?similar():candidates();
 const names=[['','全部平台'],...[...new Set(list.map(o=>o.platform))].map(p=>[p,platformNames[p]||'我的截图'])];
 const opts=(a,values,chosen)=>`<div class="options-list">${values.map(([id,t])=>B(a,esc(t)+ic('Check'),id,'list-button','aria-pressed="'+(id===chosen)+'"')).join('')}</div>`;
 return `<h3 style="margin-top:0">排序方式</h3>${opts('sortmode',[...(activeScores()?[['visual','按主图相似度从高到低']]:[]),['rank','按匹配度 · 各平台优先展示一条'],['asc','参考价从低到高'],['desc','参考价从高到低']],sort)}
 <h3>报价平台</h3>${opts('choosefilter',names,filter)}<p class="trail">筛选只影响列表，顶部摘要保留全部平台的匹配参考低价。</p>
 ${mainAction('applyfilter','应用筛选')}`
}


const api=JJEngine.api;
async function health(){
 try{service=await api('status')}catch{service=null}
}
const fileInput=$('#input-photo');
// iOS Photos derives its export format from the accepted image MIME types.
if(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){
 fileInput.accept='image/jpeg,image/png,image/heic,image/heif,image/webp,image/gif,image/avif,image/bmp,image/tiff';
}
const handledPhotos=new WeakMap();
let awaitingPhoto=null;
function photoReceipt(message){
 const receipt=$('#photo-receipt');
 if(receipt){receipt.textContent=message;receipt.hidden=false}
}
let preparedAt=0;
function preparePhotoSearch(){
 JJShop.prepareIndex();
 if(Date.now()-preparedAt<90000)return;
 preparedAt=Date.now();
 // No file, keyword or identifier. Also handles direct file picker entry.
 for(const [route,tag] of [['vision','prepare-v1'],['category','prepare-category-v1']]){
  fetch('./api/'+route,{method:'GET',headers:{'X-Jianjia':tag},credentials:'omit',cache:'no-store',redirect:'error'}).catch(()=>{})
 }
}
function selectFile(add=false,gallery=false){
 galleryFirst=gallery;
 adding=!!(add&&S);fileInput.click()
}
function watchPhotoPicker(input){
 awaitingPhoto=input;
 if(!input.hidden){adding=false;galleryFirst=false}
 photoReceipt('等待系统返回图片…');
 if(!adding&&!galleryFirst)setTimeout(preparePhotoSearch,0)
}
function acceptPickedPhoto(input,manual=false){
 const file=input?.files?.[0];
 if(!file){
  if(manual||awaitingPhoto===input){
   photoReceipt('尚未收到图片。若刚刚已在相册选图，请改用「从文件导入」。');
  }
  return
 }
 if(!manual&&file===handledPhotos.get(input))return;
 handledPhotos.set(input,file);
 awaitingPhoto=null;
 const append=adding,gallery=galleryFirst;
 adding=false;galleryFirst=false;
 photoReceipt('已收到图片，正在打开识图选项…');
 void importFile(file,append,false,gallery).catch(()=>{
  const message='已收到图片，但识图面板未能打开。请重新选择图片。';
  photoReceipt(message);notice(message)
 })
 // Let iOS finish dispatching the native picker events before resetting the input.
 setTimeout(()=>{if(handledPhotos.get(input)===file&&input.files?.[0]===file)input.value=''},0)
}
function begin(){
 cancel();inFlight=new AbortController();
 return {id:job,signal:inFlight.signal}
}
let modelProgress;
window.addEventListener('jj-model',e=>{modelProgress=e.detail});
function busy(title,steps,n,image,add=false){
 modelProgress=null;
 show('busy',{title,steps,n,image,add},'reset');
 const start=performance.now(),el=$('#progress-time'),seeing=title==='识别商品';
 const update=()=>{
  const seconds=Math.floor((performance.now()-start)/1000);
  if(!el?.isConnected)return;
  if(seeing&&modelProgress){
   const label=({det:'文字定位',rec:'文字识别',category:'商品分类',tiny:'外观比对'})[modelProgress.name];
   el.textContent='正在加载'+label+'文件 · '+modelProgress.percent+'%';
   return
  }
  const explain=title==='在线识图'?'正在分析商品缩略图，无需下载模型。':seeing?(seconds>32?'正在加载或分析图片，请保持页面打开。':'首次本机识图约需下载 115 MB，建议用 Wi-Fi。'):(seconds>10?'部分平台响应较慢，正在等待返回。':'正在查询各平台公开报价。');
  el.textContent='已用 '+seconds+' 秒 · '+(el.dataset.partial||explain)
 };
 update();progressTimer=setInterval(update,1000)
}
async function importFile(file,add=false,crop=false,gallery=false,mode='choose'){
 if(!file)return;
 if(file.size>18*1024*1024||!file.size){show('error',{text:'请用小于 18 MB 的有效图片。'});return}
 if(!/^image\/(png|jpe?g|webp|bmp|tiff|gif|avif|heic|heif)/i.test(file.type)&&!/\.(png|jpg|jpeg|webp|bmp|tif|tiff|gif|avif|heic|heif)$/i.test(file.name||'')){
  show('error',{text:'请选用 JPEG、PNG、WebP、GIF、HEIC、AVIF、TIFF 或 BMP 图片。'});return
 }
 const task=begin();closePhoto();const adding=!!(add&&S);
 queuedFile=file;uploadURL=URL.createObjectURL(file);
 if(gallery){await browseIndex('reset');return}
  if(crop){startCrop(adding,file);return}
 if(!adding)JJShop.prepareIndex();
 if(mode==='choose'){show('recognition-mode',{add:adding},'reset');return}
 const online=mode==='online';
 const steps=online?['识别商品外观和配色','查找匹配商品','核对各平台报价']:adding?['读取这张截图的商品与价格','核对原商品的型号与规格']:['识别商品与截图价','查找多个平台的报价','核对型号、成色和包装'];
 busy(online?'在线识图':'识别商品',steps,0,uploadURL,adding);
 try{
  const info=await api(online?'online-identify':'identify',file,task.signal);
  if(job!==task.id)return;
  if(info.cards?.length){show('cards',{info,add:adding},'reset');return}
  if(!adding&&info.appearance_only&&info.unrecognized){
   show('image-unclear',{item:info},'reset');return
  }
  if(!adding&&info.appearance_only&&info.review_required&&info.options?.length){
   show('category-choice',{item:info},'reset');return
  }
  if(adding||info.review_required||!info.query){
   show('edit',{item:info,add:adding},'reset');return
  }
  await search(info,false)
 }catch(e){
  if(job!==task.id)return;
  show('error',{text:e.message,imageRetry:true,online,add:adding},'reset')
 }
}
function takeSnapshot(note){
 const previous=note.timeline.at(-1),low=note.offers.find(o=>o.match==='probable')?.reference_price||null;
 if(!previous||previous.time!==note.collected_at||previous.price!==low)note.timeline.push({time:note.collected_at,price:low});
 note.timeline=note.timeline.slice(-60)
}
async function search(info,refresh=false,reuseImage=false){
 const keyword=(info.query||info.keyword||'').trim();
 if(keyword.length<2){show('edit',{item:{...info,warnings:['请提供更完整的商品名或型号。']}},'reset');return}
 const task=begin(),prior=refresh?S:null,wasSaved=prior&&isSaved();
 activeQuery={info,refresh};
 const selected=uploadURL||(prior||reuseImage)&&noteImage;
 const photoSearch=!!(selected&&!info.text_only&&(queuedFile||referenceFile));
 const steps=selected?['已识别商品','查找多个平台的报价','核对型号、成色和包装']:['查找多个平台的报价','核对型号、成色和包装'];
 if(selected)steps[0]='已识别 · '+keyword;
 busy('查找报价',steps,selected?1:0,selected);
 const waitingOffers=new Map();
 const onBatch=list=>{
  if(task.signal.aborted||job!==task.id)return;
  for(const o of list)waitingOffers.set(o.id,o);
  const el=$('#progress-time');
  if(el&&waitingOffers.size){
   el.dataset.partial='已收到 '+waitingOffers.size+' 条候选报价，其他渠道仍在查询。';
   el.textContent=el.dataset.partial
  }
 };
 try{
  const report=await api('compare',{keyword,specification:info.specification||'',category:info.category||'',refresh,visual_ids:info.visual_ids||[],image_only:!!info.appearance_only,photo_search:photoSearch,visual_region:info.visual_region||null,tone:info.shade||0,clothing:info.clothing||null,family_hint:info.family_hint||'',original_query:info.original_query||'',image_hint:info.image_hint||''},task.signal,{file:photoSearch?queuedFile||referenceFile:undefined,onBatch});
  if(job!==task.id)return;
  if(report.error&&prior?.offers.length){
   show('error',{text:'暂时无法更新，已保留上次结果。可稍后重试。',retry:true},'reset');return
  }
  const extras=prior?.offers.filter(o=>o.provider==='个人截图')||[];
  const sameProduct=prior&&compactText(prior.keyword)===compactText(report.keyword)&&compactText(prior.specification)===compactText(info.specification);
  const changed=!!(prior&&!sameProduct);
  const snap={...report,offers:[...extras.filter(()=>sameProduct),...report.offers],
   id:sameProduct?prior.id:Date.now(),price:moneyValue(info.price?.amount??info.price),origin:info.platform||info.origin||'',
   category:info.category||'',options:info.options?.slice(0,4),shade:info.shade||0,family_hint:info.family_hint||'',original_query:info.original_query||'',recognizer:info.recognizer||'',warnings:info.warnings||[],
   model:info.model||'',brand:info.brand||'',elapsed:info.elapsed||0,appearance_only:!!info.appearance_only,appearance_query:info.appearance_query||'',
   visual_ids:info.visual_ids||[],visual_region:info.visual_region||null,text_only:!!info.text_only,image_hint:info.image_hint||'',sku_hint:info.sku_hint||'',seller:info.seller||'',
   price_label:info.price?.label||info.price_label||'',recorded:info.recorded||new Date().toISOString(),
   timeline:sameProduct?[...prior.timeline]:[],goal:sameProduct?prior.goal:null,fromSaved:false};
  if((refresh||reuseImage)&&!uploadURL)for(const [src,url] of previewURLs){
   if(!snap.offers.some(o=>o.image===src)){URL.revokeObjectURL(url);previewURLs.delete(src)}
  }
  if((!refresh&&!reuseImage)||uploadURL){clearImage();noteImage=uploadURL;referenceFile=queuedFile;uploadURL=''}
  stopVisual();S=snap;S.visualPending=!!(referenceFile&&S.session&&!S.text_only);takeSnapshot(S);
  closeSheet();resetView();render(true);activeQuery=null;
  if(S.visualPending)void rankPhotos(S);
  if(wasSaved&&sameProduct){saveNote();render()}
  if(changed)notice('商品条件已变更，当前结果另开一份笔记。');
  else if(S.goal&&best()&&best().reference_price<=S.goal)notice('发现达到目标价的报价，请到平台核对。');
  if(!report.offers.length) say('未找到匹配商品，请核对关键词或查看平台状态');
  else say('查询完成，共 '+platformCount()+' 个平台返回 '+report.offers.length+' 条参考报价')
 }catch(e){
  if(job!==task.id)return;
  show('error',{text:e.message,retry:true},'reset')
 }
}
const compactText=v=>String(v||'').trim().toLowerCase().replace(/\s/g,'');
function errorForm(msg){const el=$('#form-error');if(el){el.textContent=msg;el.scrollIntoView({block:'nearest'})}else notice(msg)}
async function submitInfo(add){
 const title=$('#q-name').value.trim(),spec=$('#q-spec').value.trim(),raw=$('#q-price').value,price=moneyValue(raw),platform=$('#q-source').value.trim();
 if(title.length<2)return errorForm('请填写至少两个字符的商品名。');
 if((raw||add)&&!price||$('#q-price').validity.badInput)return errorForm('请核对价格，金额需大于零，最多两位小数。');
 const old=topPanel().data.item||{};
 const info={...old,query:title,specification:spec,platform,price,category:old.category||'',warnings:[],recognizer:old.recognizer||'手动输入'};
 if(compactText(old.query||old.keyword)!==compactText(title))Object.assign(info,{brand:'',model:'',appearance_only:false,category:'',options:[],visual_ids:[],image_hint:'',family_hint:'',clothing:null,shade:0,original_query:'',recognizer:'手动校正'});
 if(!add)return search(info,!!topPanel().data.editCurrent);
 const same=$('#same-check').checked;
 const submit=$('[data-act="add-submit"]',sheet);
 const titleFull=title+(spec?' · '+spec:'');
 submit.disabled=true;
 try{
  const verdict=await api('check',{target:S.keyword+' '+S.specification,listing:titleFull});
  if(!submit.isConnected)return;
  const conflict=['similar','excluded'].includes(verdict.match);
  const group=conflict?verdict.match:same?'user':'similar';
  const extra={id:'personal-'+Date.now(),title:titleFull,platform:'personal',platform_name:platform||'追加截图',seller:'本人填写',provider:'个人截图',match:group,rank:same&&!conflict?-1:2,
   details:verdict.listing_details||{},condition:'来自本人提供的截图，需自行核对实付与售后。',reasons:conflict?verdict.reasons:[same?'已由本人核对规格':'本人未确认相同规格'],reference_price:price,collected_at:new Date().toISOString()};
  S.offers.unshift(extra);
  if(isSaved())saveNote();
  closeSheet();resetView();tab=group==='similar'?1:0;render(true);
  notice(conflict?'存在规格或类型冲突，已放到'+matchNames[group]+'。':same?'已追加本人核对的报价':'已加入相似款')
 }catch(e){errorForm(e.message)}finally{submit.disabled=false}
}
async function ask(q){
 const question=q.trim().slice(0,110);
 if(!question||talk.at(-1)?.loading)return;
 const note=S;
 if(!note.session){talk.push({q:question,text:'这份笔记是历史快照，请先更新报价再提问。'});redrawSheet();return}
 const reply={q:question,loading:true,text:'正在核对本次结果…'};
 talk.push(reply);redrawSheet(false);$('.scroll').scrollTop=$('.scroll').scrollHeight;
 try{
  const data=await api('ask',{session:note.session,question,original:note.price});
  Object.assign(reply,data);
  if(data.expired){note.fromSaved=true;note.session=''}
 }catch(e){reply.text=e.message}
 reply.loading=false;
 if(S===note&&topPanel()?.kind==='ask'){const typing=$('#askform input');const refocus=typing===document.activeElement,draft=typing?.value||'';redrawSheet(false);$('#askform input').value=draft;if(refocus)$('#askform input').focus({preventScroll:true});$('.scroll').scrollTop=$('.scroll').scrollHeight}
}
function redrawList(){
 const box=$('.tabpane');box.innerHTML=listBody();
 $('.sort span').textContent=sortLabel();
 if(splitSearch()){
  $$('.source-tabs .source-tab').forEach(el=>{
   const second=Number(el.dataset.id)===1;
   el.setAttribute('aria-pressed',Number(el.dataset.id)===tab);
   el.querySelector('b').textContent=S.visualPending?'…':second?similar().length:candidates().length
  })
 }else $$('.tabbar .tab').forEach(el=>{
  const second=Number(el.dataset.id)===1;
  el.setAttribute('aria-pressed',Number(el.dataset.id)===tab);
  el.innerHTML=(second?'其他款式':S.appearance_only&&!picked().deal?'外观候选':'同款候选')+' <small>'+(second?similar():candidates()).length+'</small>'
 });
 if(!prefersCalm())box.animate([{opacity:.3,transform:'translateX('+(tab?12:-12)+'px)'},{opacity:1,transform:'none'}],{duration:210,easing:'cubic-bezier(.22,1,.32,1)'})
}
function chooseTab(n){
 if(!S||n===tab)return;
 tab=n;filter='';showAll=false;sort=activeScores()?'visual':'rank';customOrder=[];
 if(splitSearch()){
  $('#visual-zone').innerHTML=visualBody();
  $('#facts').innerHTML=priceFacts()
 }
 redrawList()
}
function moveRow(id,to){
 const rows=visibleList(),from=rows.findIndex(o=>o.id===id);
 if(from<0||from===to||to<0||to>=rows.length)return;
 const positions=new Map($$('.twrap').map(el=>[el.dataset.row,el.getBoundingClientRect().top]));
 rows.splice(to,0,...rows.splice(from,1));customOrder=rows.map(o=>o.id);
 sort='custom';if(to>=5)showAll=true;
 $('.tabpane').innerHTML=listBody();$('.sort span').textContent=sortLabel();
 if(!prefersCalm())$$('.twrap').forEach(el=>{
  const offset=positions.get(el.dataset.row)-el.getBoundingClientRect().top;
  if(offset)el.animate([{transform:'translateY('+offset+'px)'},{transform:'translateY(0)'}],{duration:170,easing:'ease-out'})
 });
 say('已调整到第 '+(to+1)+' 位')
}
function loadNote(id){
 const n=notes.find(x=>x.id===Number(id));
 if(!n)return;
 closeSheet();cancel();clearImage();S={...structuredClone(n),fromSaved:true,session:''};resetView();render(true)
}


document.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target, input=$('input',form);
 if(!input)return;
 if(form.id==='searchform'&&input.value.trim())search({query:input.value.trim()});
 if(form.id==='askform')ask(input.value)
});
function isPhotoPicker(input){
 return input===fileInput||input.id==='input-photo-files'
}
for(const event of ['input','change','cancel']){
 document.addEventListener(event,({target})=>{
  if(isPhotoPicker(target))acceptPickedPhoto(target)
 },true)
}
document.addEventListener('click',({target})=>{
 if(isPhotoPicker(target))watchPhotoPicker(target)
},true);
function resumePhotoPicker(){
 if(document.visibilityState!=='visible'||!awaitingPhoto)return;
 const pending=awaitingPhoto;
 setTimeout(()=>{if(awaitingPhoto===pending&&pending.isConnected)acceptPickedPhoto(pending)},450)
}
window.addEventListener('focus',resumePhotoPicker);
window.addEventListener('pageshow',resumePhotoPicker);
document.addEventListener('visibilitychange',resumePhotoPicker);
document.addEventListener('change',e=>{
 if(e.target.id==='diff-only'){diffOnly=e.target.checked;$('#diff-rows').innerHTML=comparisons(byId(left),byId(right))}
});
for(const ev of ['dragover','dragenter','dragleave','drop']){
 document.addEventListener(ev,e=>{
  if(!e.dataTransfer?.types.includes('Files'))return;
  e.preventDefault();
  $('.uploader')?.classList.toggle('over',ev==='dragenter'||ev==='dragover');
  if(ev==='drop'&&!modal.open)importFile(e.dataTransfer.files[0])
 })
}
document.addEventListener('paste',e=>{
 if(modal.open)return;
 const f=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
 if(f){e.preventDefault();importFile(f)}
});
modal.addEventListener('cancel',e=>{e.preventDefault();back()});
document.addEventListener('click',e=>{
 if(e.target===modal){exitPanel();return}
 const destination=e.target.closest('a[data-purchase]');
 const productId=destination?.dataset.purchase;
 const offer=productId&&byId(productId);
 if(isStale(offer)){e.preventDefault();notice('这条优惠已过期，请先更新报价。');return}
 const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
 if(e.detail&&performance.now()<noClickUntil&&b.closest('.tabpane'))return;
 const a=b.dataset.act,id=b.dataset.id;
 switch(a){
  case 'close':exitPanel();break;
  case 'card-use':chooseCard(+id);break;
  case 'copy-coupon':copyCoupon(id,b);break;
  case 'open-qr':openQr(id);break;
  case 'gallery-pick':exitPanel();selectFile(false,true);break;
  case 'by-pixels':browseIndex();break;
  case 'image-online':case 'image-retry':if(queuedFile)void importFile(queuedFile,!!topPanel()?.data?.add,false,false,a==='image-online'?'online':'device');break;
  case 'correct-kind':show('category-choice',{item:{...S,warnings:['选好后会用原图重新查价，不需要再次上传。']},editCurrent:true});break;
  case 'category-edit':{
   const {item,editCurrent}=topPanel().data;
   show('edit',{item:{...item,options:[],query:'',warnings:[]},editCurrent});break
  }
  case 'image-option':{
   const {item,editCurrent}=topPanel()?.data||{};
   if(!item?.options?.includes(id))break;
   const unchanged=item.category===id;
   const next={...item,query:unchanged&&item.query?item.query:id,category:id,appearance_query:id,review_required:false,warnings:[],recognizer:'已确认品类'};
   if(!unchanged){
    // Keep color from the photo when the visitor corrects the garment's cut.
    let clothing=null;
    if(item.clothing&&/衬衫|毛衣|开衫|Polo衫|外套|针织|翻领|上衣|卫衣|羽绒服|冲锋衣|T恤/i.test(id)){
     clothing={...item.clothing,short:!!item.clothing.short&&/衬衫|Polo衫|翻领毛衣/i.test(id)}
    }
    Object.assign(next,{brand:'',model:'',specification:'',family_hint:'',image_hint:'',visual_ids:[],original_query:'',clothing});
   }
   void search(next,false,!!editCurrent);break
  }
  case 'local-recognize':importFile(queuedFile||referenceFile);break;
  case 'lookup-neighbor':priceNeighbor(id);break;
  case 'gallery':show(a,id==='original'||id==='similar'?{source:id}:{});break;
  case 'neighbors':case 'install':case 'catalog':case 'catalog-confirm':show(a);break;
  case 'clear-catalog':clearCatalog();break;
  case 'gallery-mode':topPanel().data.kind=id;topPanel().scroll=0;redrawSheet(false);$('[data-act="gallery-mode"][aria-pressed="true"]')?.focus({preventScroll:true});break;
  case 'visual-retry':void rankPhotos(S);break;
  case 'install-now':void promptInstall();break;
  case 'copy-site':navigator.clipboard?.writeText(location.origin+'/').then(()=>notice('网页地址已复制')).catch(()=>notice('可直接复制浏览器地址栏中的网址'));break;
  case 'adopt-sku':{const el=$('#q-name');if(!el.value.toLowerCase().includes(id.toLowerCase()))el.value=(el.value+' '+id).slice(0,55);el.focus();break}
  case 'back':back();break;
  case 'home':home();break;
  case 'pick':if(modal.open)exitPanel();selectFile();break;
  case 'confirm-file':acceptPickedPhoto($('#input-photo-files'),true);break;
  case 'crop-edit':startCrop(!!topPanel()?.data?.add);break;
  case 'crop-reset':topPanel().data.bounds=croppedStart();drawCrop();break;
  case 'crop-run':case 'crop-full':commitCrop(a==='crop-full');break;
  case 'add':selectFile(true);break;
  case 'type':closePhoto();show('edit',{item:{}},'reset');break;
  case 'submit':submitInfo(false);break;
  case 'add-submit':submitInfo(true);break;
  case 'remove-extra':S.offers=S.offers.filter(x=>x.id!==id);closeSheet();if(isSaved())saveNote();resetView();render();break;
  case 'retry':if(activeQuery)search(activeQuery.info,activeQuery.refresh);break;
  case 'refresh':search({...S,query:S.keyword,platform:S.origin},true);break;
  case 'appearance':search({...S,query:S.appearance_query,model:'',brand:''},true);break;
  case 'edit':show('edit',{item:S,editCurrent:true});break;
  case 'save':if(saveNote()){closeSheet();render();notice('已保存到本机，不包含原图。')}break;
  case 'load':loadNote(id);break;
  case 'delete':show('remove',{id,title:notes.find(n=>n.id===Number(id))?.keyword});break;
  case 'confirm-delete':
    if(setNotes(notes.filter(n=>n.id!==Number(id)))){if(S?.id===Number(id))S.goal=null;closeSheet();render();notice('已移除笔记')}
    break;
  case 'tab':chooseTab(+id);break;
  case 'more':showAll=!showAll;redrawList();if(!showAll)$('.tabbar').scrollIntoView({block:'nearest'});break;
  case 'fold':{const x=$('#specs');x.hidden=!x.hidden;b.setAttribute('aria-expanded',!x.hidden);if(!x.hidden)x.scrollIntoView({block:'nearest',behavior:prefersCalm()?'instant':'smooth'});break}
  case 'filter':case 'sources':case 'product':case 'watch':case 'about':case 'notes':case 'timeline':case 'excluded':case 'ask':show(a);break;
  case 'sortmode':case 'choosefilter':$$('[data-act="'+a+'"]',sheet).forEach(x=>x.setAttribute('aria-pressed',x===b));break;
  case 'clearfilter':filter='';sort='rank';showAll=false;redrawList();break;
  case 'applyfilter':{
   const next=$('[data-act="choosefilter"][aria-pressed="true"]',sheet)?.dataset.id||'';
   sort=$('[data-act="sortmode"][aria-pressed="true"]',sheet)?.dataset.id||(next===filter?sort:'rank');
   filter=next;showAll=false;closeSheet();redrawList();break
  }
  case 'reorder':show('move',{id});break;
  case 'up':case 'down':{
    const to=visibleList().findIndex(o=>o.id===id)+(a==='up'?-1:1);
    closeSheet();moveRow(id,to);$$('.handle').find(x=>x.dataset.id===id)?.focus({preventScroll:true});break
  }
  case 'offer':if(byId(id))show('offer',{id},topPanel()?.kind==='compare'?'replace':'push');break;
  case 'compare-budget':{const source=bestPick();if(!source||!byId(id)||source.id===id)break;left=source.id;right=id;diffOnly=true;show('compare');break}
  case 'compare':{
   const o=byId(id)||visibleList()[0]||S.offers[0];if(!o)return;
   const alternatives=visibleList().filter(x=>x.id!==o.id);
   const other=alternatives.find(x=>x.platform!==o.platform)||alternatives[0];
   if(!id&&!S.price&&other){left=o.id;right=other.id}else{left='original';right=o.id}
   show('compare',{},topPanel()?.kind==='offer'?'replace':'push');break
  }
  case 'photos':reviewPhotos();break;
  case 'select-side':show('choose',{side:Number(id)});break;
  case 'pair':if(topPanel().data.side===0)left=id;else right=id;back();break;
  case 'question':ask(id);break;
  case 'confirm-model':{
   const o=byId(id),q=narrowModel(o);
   if(q)void search({...S,query:q,model:JJShop.models(o.title)[0],brand:JJShop.brand(o.title),original_query:o.discovery_query||S.keyword,family_hint:'',platform:S.origin,recognizer:'已手动确认型号'},true);
   break
  }
  case 'new-search':closeSheet();if(id===S.keyword)search({...S,query:id},true);else search({query:id});break;
  case 'set-goal':{
   const target=moneyValue($('#goal').value);
   if(!target)return errorForm('请填写正数金额，最多保留两位小数。');
   const before=S.goal;S.goal=target;
   if(!saveNote()){S.goal=before;errorForm('未能保存目标价，请确认浏览器存储空间。');break}
   closeSheet();render();notice(best()&&best().reference_price<=S.goal?'当前有匹配报价已达目标，仍需核对结算价。':'已保存，下次更新报价时检查。');break
  }
  case 'clear-goal':S.goal=null;saveNote();closeSheet();render();notice('已取消目标价');break
 }
});
document.addEventListener('touchmove',e=>{
 if(!drag||!e.cancelable||e.touches.length!==1)return;
 const t=e.touches[0],dx=Math.abs(t.clientX-drag.x),dy=Math.abs(t.clientY-drag.y);
 if(drag.kind==='handle'||drag.kind==='sheet'||(dx>=5&&dx>dy))e.preventDefault()
},{passive:false});
document.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||drag)return;
 const handle=e.target.closest('.handle'),top=e.target.closest('.sheet-top'),pane=e.target.closest('.tabpane');
 const el=handle||top||pane;if(!el||top&&e.target.closest('button'))return;
 const kind=handle?'handle':top?'sheet':'swipe';
 drag={el,kind,pid:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),offset:0,active:false};
 if(kind!=='swipe')el.setPointerCapture(e.pointerId);
 if(handle){drag.row=handle.closest('.twrap');drag.index=listToShow().findIndex(o=>o.id===handle.dataset.id);drag.to=drag.index}
 if(top){sheet.style.animation='none';sheet.style.transition='none';sheet.style.transform='translateY(0)'}
});
document.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.pid)return;
 const d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
 if(d.kind==='sheet'){d.offset=Math.max(0,dy);sheet.style.transform='translateY('+d.offset+'px)';return}
 if(d.kind==='handle'){
  if(!d.active&&Math.abs(dy)<5)return;
  d.active=true;const h=d.row.offsetHeight;
  d.row.classList.add('moving');d.to=Math.max(0,Math.min(listToShow().length-1,d.index+Math.round(dy/h)));
  d.row.style.transform='translateY('+Math.max(-d.index*h-12,Math.min((listToShow().length-1-d.index)*h+12,dy))+'px)';
  $$('.twrap').forEach((r,i)=>r.classList.toggle('target',i===d.to&&d.to!==d.index));
  return
 }
 if(!d.active){
  if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>7){drag=null;return}
  if(Math.abs(dx)<8)return;
  d.active=true;d.el.setPointerCapture(e.pointerId)
 }
 d.offset=dx;d.el.style.transform='translateX('+(Math.sign(dx)*Math.min(78,Math.abs(dx)*.45))+'px)'
});
function finish(e){
 if(!drag||e.pointerId!==drag.pid)return;
 const d=drag;drag=null;const valid=e.type==='pointerup';
 if(d.kind==='sheet'){
  if(valid&&(d.offset>86||d.offset>28&&d.offset/(performance.now()-d.t)>.58))exitPanel();
  else{sheet.style.transition=prefersCalm()?'none':'transform .2s ease-out';sheet.style.transform='translateY(0)'}
  return
 }
 if(!d.active)return;
 noClickUntil=performance.now()+160;
 if(d.kind==='handle'){
  $$('.twrap').forEach(r=>r.classList.remove('moving','target'));d.row.style.transform='';
  if(valid){
   const commit=()=>{if(d.el.isConnected)moveRow(d.el.dataset.id,d.to)};
   if(e.pointerType==='touch')requestAnimationFrame(commit);else commit()
  }
  return
 }
 if(d.kind==='swipe'){
  const start=d.el.style.transform;d.el.style.transform='';
  if(valid&&Math.abs(d.offset)>40&&!!tab!==(d.offset<0))chooseTab(Number(d.offset<0));
  else if(!prefersCalm())d.el.animate([{transform:start},{transform:'translateX(0)'}],{duration:185,easing:'ease-out'})
 }
}
document.addEventListener('pointerup',finish);document.addEventListener('pointercancel',finish);
window.addEventListener('online',health);
function receiveSharedPhoto(){
 if(!location.hash.startsWith('#share='))return;
 const key=location.hash.slice(7);
 history.replaceState(history.state,'',location.pathname+location.search);
 const explain=text=>show('error',{text},'reset');
 if(key==='many')return explain('请一次分享一张图片，或从首页依次导入。');
 if(key==='size')return explain('分享的图片超过 18 MB，请先裁小再试。');
 if(key==='invalid')return explain('没有收到有效的图片，请从相册选择一张商品图。');
 const lost=()=>explain('没有取到分享的图片。可再次分享，或点“换一张图片”手动导入。');
 const worker=navigator.serviceWorker?.controller;
 if(!worker||!/^[0-9a-f-]{36}$/.test(key))return lost();
 const channel=new MessageChannel(),current=job;
 const done=photo=>{
  clearTimeout(timer);channel.port1.close();
  if(current!==job||modal.open)return;
  if(photo instanceof File)importFile(photo,false,true);
  else lost()
 };
 const timer=setTimeout(()=>done(null),4500);
 channel.port1.onmessage=e=>done(e.data);
 try{worker.postMessage({type:'claim-photo',key},[channel.port2])}catch{done(null)}
}
render(true);health();
// Start fetching only public data and an empty model readiness response.
// Respect browser data saving, background tabs and offline launches.
if(!initial&&!navigator.connection?.saveData&&navigator.onLine!==false&&document.visibilityState==='visible')preparePhotoSearch();
receiveSharedPhoto();
if(!initial&&'serviceWorker' in navigator&&window.isSecureContext){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{say('离线缓存不可用')})
}
})();
