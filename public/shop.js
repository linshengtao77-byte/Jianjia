'use strict';
const JJShop=(()=>{
const shops={
 tb:['淘宝 / 天猫','https://s.taobao.com/search?q=','taobao.com|tmall.com|tb.cn'],
 jd:['京东','https://search.jd.com/Search?keyword=','jd.com|jd.hk|3.cn'],
 pdd:['拼多多','https://mobile.yangkeduo.com/search_result.html?search_key=','pinduoduo.com|yangkeduo.com'],
 dy:['抖音','https://www.douyin.com/search/','douyin.com|jinritemai.com'],
 sn:['苏宁易购','https://search.suning.com/','suning.com'],
 vip:['唯品会','https://category.vip.com/suggest.php?keyword=','vip.com|vipshop.com']};
const brands={罗技:'logitech|罗技',Dickies:'dickies|迪凯斯|帝酷适',班尼路:'baleno|班尼路',真维斯:'jeanswest|真维斯',优衣库:'uniqlo|优衣库',苹果:'苹果|apple|iphone|airpods',小米:'小米|米家|红米|xiaomi|redmi',伊利:'伊利|金典',蒙牛:'蒙牛|特仑苏',华为:'华为|huawei',索尼:'索尼|sony',三星:'三星|samsung',森马:'森马|semir',小熊:'小熊电器',飞利浦:'飞利浦|philips',漫步者:'漫步者|edifier',联想:'联想|lenovo',安踏:'安踏|\\banta\\b',耐克:'耐克|nike',阿迪达斯:'adidas|阿迪达斯',美的:'美的|midea',戴森:'dyson|戴森',雷蛇:'razer|雷蛇',任天堂:'任天堂|nintendo',荣耀:'honor|荣耀',佳能:'佳能|canon',海尔:'海尔|haier',李宁:'李宁|lining',特步:'特步|xtep',膳魔师:'膳魔师|thermos',农夫山泉:'农夫山泉',雷柏:'雷柏|rapoo',唐麦:'唐麦|tonemay',觅声:'觅声',马歇尔:'marshall|马歇尔',QCY:'qcy',欧莱雅:'欧莱雅',倍思:'倍思|baseus',惠普:'惠普',哈尔斯:'哈尔斯',象印:'象印',匹克:'匹克',vivo:'vivo',OPPO:'oppo',JBL:'jbl'};
const clean=s=>String(s??'').normalize('NFKC').replace(/[\u0000-\u001f<>\u200b-\u200f\u202a-\u202e]/gu,' ').replace(/\s+/g,' ').trim();
const compact=s=>clean(s).toLowerCase().replace(/[\s_\-,·]/g,'');
const brand=s=>{
 const subject=clean(s).replace(/(?:适用|适配|兼容|支持|通用)(?:于|多款)?(?:苹果|华为|三星|小米|红米|i[Pp]hone|安卓|电脑|手机).*/,'');
 const first=Object.keys(brands).map(k=>[k,subject.search(new RegExp(brands[k],'i'))]).filter(([,p])=>p>=0).sort((a,b)=>a[1]-b[1])[0];
 return first?.[0]||''
};
const models=s=>[...new Set([...clean(s).toUpperCase().replace(/LOGITECH|DICKIES|SONY|APPLE|USB|TYPE-C|BT\d+\.\d/g,' ').matchAll(/(?:IPHONE\s*\d{1,2}(?:\s*(?:PRO\s*MAX|PRO|PLUS|MINI))?|AIR\s*PODS\s*(?:MAX|PRO)(?:\s*[23])?|(?:MATE|PURA|NOVA)\s*\d+(?:\s*PRO\+?)?|(?:^|[^A-Z0-9])([A-Z]{1,6}[- ]?\d{2,6}(?:[A-Z]{1,7}\d{0,6})?(?![A-Z0-9])))/g)].map(m=>(m[1]||m[0]).replace(/[ -]/g,'')).filter(m=>!/(?:ML|GB|KG|MAH|CM|MM|W)$|^(?:MLX|X|GB|KG|ML|USB|WIFI|SUS)\d+/.test(m)) )];
const family=s=>['鼠标','键盘','耳机','牛奶','毛衣','手机','手表','水杯','背包','跑鞋','裤子','卫衣','风扇','显示器','相机','音箱'].find((key,i)=>[/鼠标|滑鼠/i,/键盘/,/耳机|airpods|耳麦/i,/纯奶|牛奶|特仑苏/,/毛衫|毛衣|针织衫|绞花毛|针织上衣/,/手机|iphone/i,/手表/,/水杯|保温杯/,/背包|双肩包/,/跑鞋|跑步鞋|运动鞋/,/长裤|牛仔裤|短裤/,/卫衣/,/风扇/,/显示器/,/相机/,/音响|音箱/][i].test(s))||'';
const unique=list=>[...new Set(list)];
function specs(raw){
 const s=clean(raw).toLowerCase().replace(/毫升/g,'ml').replace(/千克/g,'kg').replace(/克/g,'g').replace(/升/g,'l').replace(/(\d)(?:\.\d+)?g\s*\/\s*100ml/g,'').replace(/(\d) +/g,'$1').replace(/不锈钢316l|316l不锈钢/g,'');
 let out={};
 const get=(k,re,fmt=m=>m[0])=>{const v=unique([...s.matchAll(re)].map(fmt));if(v.length)out[k]=v.join(' / ')};
 get('单件容量',/(\d+(?:\.\d+)?)(ml|l)(?![a-wyz])/ig,m=>Number((+m[1]*(m[2]==='l'?1000:1)).toFixed(2))+' mL');
 if(!/鼠标|键盘|无线|蓝牙|电脑|手机|iphone|airpods/i.test(s))get('单件重量',/(\d+(?:\.\d+)?)(kg|g)(?![a-wyz])/ig,m=>Number((+m[1]*(m[2]==='kg'?1000:1)).toFixed(2))+' g');
 get('包装数量',/(\d+)(?:盒|箱|罐|件|支|瓶|片|包|袋|提|双|桶|枚)/g,m=>m[1]+' 件');
 if(!out.包装数量)get('包装数量',/(?:ml|kg|g|l)\s*[*×x]\s*(\d+)/g,m=>m[1]+' 件');
 get('存储容量',/(64|128|256|512|1024)gb?(?![a-z])|[12]tb/g,m=>m[0].includes('tb')?parseInt(m[0])*1024+' GB':parseInt(m[0])+' GB');
 get('颜色',/星光色|深空灰|浅灰色?|深灰色?|银色|黑色|白色|灰色|米色|棕色|蓝色|绿色|红色|粉色|紫色|金色/g,m=>m[0].replace(/^(浅灰|深灰)$/,'$1色'));
 get('尺码',/(?:xxl|xl|xs|s|m|l|[234]\d)码/g,m=>m[0].toUpperCase());
 get('接口',/usb-?c|type-?c|lightning|闪电接口/g,m=>/闪电|lightning/.test(m[0])?'闪电':'USB-C');
 get('连接方式',/无线|蓝牙|有线/g);
 get('材质线索',/头层牛皮|二层牛皮|真皮|仿皮|全棉|纯棉|聚酯纤维|涤纶|腈纶|锦纶|氨纶|羊绒|羊毛|亚麻|不锈钢|钛合金|陶瓷|玻璃|木质|真丝|棉混纺|混纺/g,m=>({涤纶:'聚酯纤维',全棉:'纯棉'}[m[0]]||m[0]));
 get('面料含量',/(?:\d{1,3}(?:\.\d+)?%\s*(?:羊绒|羊毛|棉|聚酯纤维|涤纶|腈纶|锦纶|氨纶|真丝)|(?:羊绒|羊毛|棉|聚酯纤维|涤纶|腈纶|锦纶|氨纶|真丝)\s*\d{1,3}(?:\.\d+)?%)/g);
 get('工艺',/提花|刺绣|印花|针织|水洗|加绒|双面|磨毛/g);
 get('领型',/翻领|圆领|立领|polo领|高领/g,m=>m[0]==='polo领'?'翻领':m[0]);
 get('纹理',/绞花|麻花/g,()=>'绞花');
 get('售后字样',/七天无理由|运费险|全国联保|保修[一二三0-9]年|质保[一二三0-9]年/g);
 return out
}
const packs=['包装数量','单件容量','单件重量','存储容量'];
const signature=o=>packs.map(k=>o.details[k]||'').join('|');
const packConflict=s=>/买[一二三四五\d]+(?:件|箱)?[赠送发得]|拍[一二三\d]+发|[2-9二两三四五六七八九十]箱.*\d+盒|\d+盒\s*[*×x]\s*\d|多规格|任选|随机发|(?:\d+盒)?\d+\s*[/或]\s*\d+盒/.test(s);
function headsetShape(s){
 if(/头戴|耳罩式|包耳式|大耳机|air\s*pods\s*max|电竞耳麦/i.test(s))return '头戴式';
 if(/入耳|耳塞|耳夹|夹耳|挂耳|骨传导|气传导|开放式|耳挂|颈挂|蓝牙豆|耳机仓|耳机舱|颈带|真无线|TWS|Buds|Air\s*Pods(?!\s*Max)|OWS/i.test(s))return '小型耳机';
 return ''
}
const added=/耳机支架|耳机架|耳机挂架|耳机罩|耳罩套|耳套|耳棉|海绵套|耳机座|收纳架|清洁服务|安装服务|权益包|仅包装|空盒|收纳包|耳机套|鼠标垫|鼠标脚贴|手机壳|手机套|保护套|耳机壳|替换耳罩|耳机包|贴纸|耳帽|配件|适用于|专用壳|防尘塞|钢化膜|单卖|底座|单独接收器|替换件|充电仓|腕带|补充装|替换芯/;
// Do not let a similar-looking accessory (or a shirt in another cut) win the price comparison.
const accessoryPairs=[
 [/手机壳|手机套|保护壳|防摔壳|磁吸壳|硅胶壳|手机保护套/i,/手机|iphone|红米|华为|三星|智能机/i],
 [/钢化膜|手机膜|屏幕贴膜|手机贴膜/i,/手机|iphone|平板|ipad/i],
 [/耳机保护套|耳机壳|耳机套|耳机收纳|充电仓保护|充电盒保护/i,/耳机|耳麦|Air\s*Pods|耳塞|Buds/i],
 [/耳机耳罩|替换耳罩|耳罩套|替换耳垫|耳机耳垫/i,/耳机|耳麦|Air\s*Pods/i],
 [/鼠标垫|鼠垫|桌垫/i,/鼠标|滑鼠/i],
 [/键帽|键盘膜|键盘套/i,/键盘/i],
 [/表带|腕带|手表保护套/i,/手表|腕表|apple\s*watch/i]
];
function differentKind(target,title){
 for(const [part,whole] of accessoryPairs){
  if(part.test(target)&&whole.test(title)&&!part.test(title))return true;
  if(!part.test(target)&&whole.test(target)&&part.test(title))return true
 }
 const shirt=/衬衫|衬衣/,knit=/针织衫|毛衣|毛衫|毛线衣|羊绒衫/,polo=/polo\s*衫/i;
 if(shirt.test(target)&&!shirt.test(title)&&!knit.test(target)&&(knit.test(title)||polo.test(title)))return true;
 if(knit.test(target)&&shirt.test(title)&&!knit.test(title)&&!shirt.test(target))return true;
 if(polo.test(target)&&!polo.test(title)&&!knit.test(target)&&(knit.test(title)||shirt.test(title)))return true;
 if(/开衫|开襟/.test(target)&&/套头|半拉链/.test(title)&&!/开衫|开襟/.test(title))return true;
 return false
}
function check(target,title){
 const result=(match,...reasons)=>({match,reasons,listing_details:specs(title),rank:['probable','uncertain','similar','excluded'].indexOf(match)});
 const primary=title.replace(/配送|运送/g,' ').split(/附赠|赠送|加赠|下单送|赠品|赠|送(?=钢化|耳机|手机|保护|鼠标|键盘|充电|表带)/)[0]||title;
 if(differentKind(target,primary))return result('excluded','商品种类或款式不同');
 if(headsetShape(target)==='头戴式'&&/适用.{0,28}(?:耳罩|耳垫|耳机皮|头梁)|替换耳垫|耳机保护|耳机收纳|耳机外壳|耳机贴|仿苹果|高仿/.test(title))return result('excluded','配件或仿款');
 const pullover=/衬衫|衬衣|翻领|套头|polo/i.test(target)&&!/开衫|开襟|全拉链/.test(target);
 if(pullover&&/开衫|开襟|全拉链|拉链外套|拉链针织|拉锁|拉链款/.test(title)&&!/半拉链/.test(title))return result('excluded','衣襟不同，目标为衬衫或套头款');
 if(pullover&&/圆领|无领|立领|连帽|高领/.test(title)&&!/翻领|Polo/i.test(title))return result('similar','领型不同');
 if(added.test(primary)&&!added.test(target)&&!accessoryPairs.some(([re])=>re.test(target)&&re.test(primary)))return result('excluded','疑似配件或适配商品');
 if(/二手|翻新|拆机|非全新|官换|成新|[89]\d新|瑕疵|闲置|尾款|定金|订金|分期|补差价|以旧换新|维修|试用装|临期|租赁|模型机/.test(title))return result('excluded','成色或价格条件不同');
 const a=brand(target),b=brand(title),codes=models(target),other=models(title),ca=family(target),cb=family(title),sa=specs(target),sb=specs(title),why=[],maybe=[];
 if(ca&&cb&&ca!==cb)return result('excluded','品类不同');
 if(ca==='耳机'){
  const form=headsetShape(target),otherForm=headsetShape(title);
  if(form&&otherForm&&form!==otherForm)return result('excluded','佩戴方式不同');
  if(form&&!otherForm)maybe.push('佩戴方式未写明')
 }
 if(a&&b&&a!==b)why.push('品牌不同');
 if(a&&!b)maybe.push('品牌未写明');
 if(codes.length&&!codes.every(c=>other.includes(c))){if(other.length)why.push('型号不同');else maybe.push('没有找到指定型号')}
 if(other.length>1)maybe.push('同时标注多款型号');
 if(packConflict(title)||packConflict(target)||packs.some(k=>sb[k]?.includes('/')))maybe.push('多种包装或规格待核对');
 for(const key of Object.keys(sa)){
  if(key==='售后字样')continue;
  if(!sb[key])maybe.push(key+'未写明');
  else if(sa[key]!==sb[key]){
   if(sa[key].split(' / ').some(n=>sb[key].split(' / ').includes(n)))maybe.push(key+'有多个选项');
   else why.push(key+'不同（'+sa[key]+' 对 '+sb[key]+'）')
  }
 }
 if(!sa.包装数量&&sb.包装数量)maybe.push('原商品件数待核对');
 if(/^(?:耳机|手表|毛衣|手机)$/.test(ca)&&/迷你版|儿童版|儿童款|儿童耳机/.test(title)&&!/儿童|迷你/.test(target))why.push('适用人群或尺寸不同');
 if(ca==='牛奶'){
  if(/清仓|短保处理|日期介意|库存处理|尾货处理|折价处理/.test(title)&&!/清仓|短保处理|库存处理/.test(target))return result('similar','清仓商品，请核对生产日期与保质期');
  if(['有机','低脂','脱脂','娟姗','无乳糖','羊奶'].some(k=>target.includes(k)!==title.includes(k)))why.push('奶源或配方不同');
  if(['金典','特仑苏','舒化'].some(k=>target.includes(k)&&!title.includes(k)))maybe.push('商品系列待核对');
  if(!sa.包装数量||!sa.单件容量)maybe.push('容量或件数不明')
 }
 if(ca==='手机'&&!sa.存储容量)maybe.push('存储容量待核对');
 if((['毛衣','跑鞋','裤子','卫衣'].includes(ca)||/衬衫|polo衫|开衫/i.test(target))&&(!sa.尺码||!sa.颜色))maybe.push('尺码或配色待核对');
 if(why.length)return result('similar',...why);
 if(maybe.length)return result('uncertain',...maybe);
 if(codes.length===1||a&&a===b&&ca&&ca===cb&&sa.包装数量&&(sa.单件容量||sa.单件重量))return result('probable',codes.length?'品牌或型号相符':'品牌、容量和件数相符','实际规格及到手价需核实');
 return result('uncertain','外观或关键词相似，规格待核对')
}
function urlFor(code,v){
 try{if(typeof v!=='string'||v.length>4096||/[\s<>"\\\x00-\x1f]/.test(v)||!Object.hasOwn(shops,code))return '';const u=new URL(v.startsWith('//')?'https:'+v:v);
 if([...u.searchParams.keys()].some(k=>/^(redirect|target|return_url|redirect_uri|redirect_url|next|url)$/i.test(k)))return '';
 return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&shops[code][2].split('|').some(d=>u.hostname===d||u.hostname.endsWith('.'+d))?u.href:''}catch{return ''}
}
const money=v=>Number.isFinite(+v)&&+v>0&&+v<1e7?Math.round(+v*100)/100:null;
function date(v,end=false){
 if(v==null||v==='')return null;
 if(/^\d+$/.test(v))return +v>1e11?+v/1000:+v;
 const raw=String(v);return Date.parse(/^\d{4}-\d\d-\d\d$/.test(raw)?raw+(end?'T23:59:59+08:00':'T00:00:00+08:00'):raw)/1000
}
function coupon(r,k,uid,base){
 const amount=money(r.coupon_price),desc=clean(r.coupon_desc).replace(/\s+/g,'');
 if(!uid||r.has_coupon!==true||!amount||base&&amount>=base||k!=='tb')return;
 if(/抢光|过期|已结束|失效|领完|售罄|凑单|不可用|不适用|第2件|买一送|买1送|(?:满|拍|购|买|需)(?:[二三两四五六七八九十]|[2-9]|\d\d+)(?:件|套|盒|袋|瓶)|(?:[2-9]|\d\d+)件起|新人|新客|新用户|会员|首单|专属|定金|尾款|第二件|限地区|88VIP|PLUS/i.test(desc)||+r.min_quantity>1||+r.coupon_min_quantity>1)return;
 const start=date(r.coupon_start_time),end=date(r.coupon_end_time,true),now=Date.now()/1000;
 if(start!==null&&!(start>0&&start<=now)||end!==null&&!(end>now))return;
 const threshold=Math.max(0,+r.coupon_threshold||0,...[...desc.replace(/,/g,'').matchAll(/满([\d.]+)元?(?:可用|立?减|享|抵|优惠|使用|$)/g)].map(m=>+m[1]));
 if(!Number.isFinite(threshold)||threshold>(base||0))return;
 for(const v of [r.coupon_url,r.itemurl,r.promotion_url]){
  const link=urlFor(k,v);if(!link)continue;
  const u=new URL(link);
  if(u.hostname!=='uland.taobao.com'||!/^\/coupon\/edetail\/?$/.test(u.pathname)||u.hash||(u.searchParams.get('e')||'').length<12)continue;
  if([...u.searchParams].some(([p,x])=>/^(url|redirect|target|return_url|next|redirect_uri|redirect_url)$/i.test(p)||/^(item_?id|id|sku_?id|goods_id|product_id)$/i.test(p)&&x!==uid))continue;
  const stacked=base&&money(r.coupon_amount)&&Math.abs(base-amount-money(r.coupon_amount))>.01;
  return {coupon_url:link,coupon_price:amount,coupon_end:end,coupon_caption:(desc||'需核对领券资格')+(stacked?' · 需核对叠加优惠':''),stacked:!!stacked,coupon_threshold:threshold||null,purchase_type:'claim'}
 }
}
function page(k,q){return shops[k][1]+encodeURIComponent(q)+(k==='sn'?'.html':'')}
function hasProof(o){
 return !!o?.brand_proof&&o.brand_proof.valid_until*1000>Date.now()&&brand(o.title)===o.brand_proof.brand&&!!brand(o.title)&&/^https:\/\//.test(o.brand_proof.evidence)
}
function normalize(k,row,target,when,photo=false){
 const title=clean(row.goods_name).slice(0,148),base=money(row.min_price),uid=clean(row.goods_id||row.goods_sign||row.sku_id);
 const couponOld=Date.now()-Date.parse(when)>=20*60000;
 const cp=couponOld?null:coupon(row,k,uid,base),price=cp?.coupon_price||base;
 if(!title||!price)return;
 let url=urlFor(k,row.item_url),kind='product',origin='provider';
 if(url){
  const u=new URL(url);
  if(u.pathname==='/'||/\/search|s\.taobao\.com/i.test(url))url='';
 }
 if(!url&&/^[1-9]\d{5,14}$/.test(uid)){
  if(k==='jd')url='https://item.jd.com/'+uid+'.html';
  if(k==='pdd')url='https://mobile.yangkeduo.com/goods.html?goods_id='+uid;
  if(url)origin='by_id'
 }
 if(!url&&!cp){
  for(const source of couponOld&&row.has_coupon?[]:[row.itemurl,row.promotion_url,row.short_url]){
   const candidate=urlFor(k,source);if(!candidate)continue;
   const u=new URL(candidate);
   if(u.pathname==='/'||[...u.searchParams.keys()].some(p=>/^(url|redirect|target|return_url|next|redirect_uri|redirect_url)$/i.test(p)))continue;
   url=candidate;kind='promotion';origin='provider';break
  }
 }
 if(cp){url=cp.coupon_url;kind='promotion';origin='coupon'}
 else if(!url||/\/search|s\.taobao\.com/.test(url)){kind=origin='search';url=page(k,title.slice(0,40))}
 const verdict=check(target,title),details=verdict.listing_details;
 if(photo&&verdict.match==='probable'){verdict.match='uncertain';verdict.rank=1;verdict.reasons=['只凭图片无法核实同款规格']}
 let id=2166136261;for(const c of k+':'+(uid||title))id=Math.imul(id^c.charCodeAt(0),16777619);
 const seller=clean(row.mall_name).slice(0,52),image=(String(row.goods_image||'').replace(/^\/\//,'https://'));
 const count=parseInt(details.包装数量),per=title.match(/\d+\s*(盒|瓶|袋|包|件|罐)/)?.[1];
 const proof=hasProof({title,brand_proof:row.brand_proof})?row.brand_proof:null;
 return {...verdict,brand_proof:proof,id:k+'-'+(id>>>0).toString(36),title,seller,platform:k,platform_name:shops[k][0],base_price:base,reference_price:price,
 original_price:money(row.original_price)>price?money(row.original_price):null,verified:false,price_stage:cp?'coupon':'search_card',
 image:/^https:\/\/[a-z0-9.-]+\.(alicdn\.com|jdimg\.com|360buyimg\.com|pddpic\.com|vpimg[1-4]\.com|vipstatic\.com|douyinpic\.com|byteimg\.com|suning\.cn|suning\.com)\//i.test(image)?image:'',
 condition:cp?.coupon_caption||'取自平台搜索报价，请核对规格和结算条件',seller_clue:'仅有店铺名称，品牌授权及经营主体待核实',url,link_kind:kind,link_origin:origin,
 provider:'虾虾优惠',collected_at:when,details,...cp,unit_price:per&&count>1&&!signature({details}).includes('/')&&!packConflict(title)&&(details.单件容量||details.单件重量)?{amount:money(price/count),per,count}:null}
}
const byPrice=(a,b)=>a.reference_price-b.reference_price||Number(!!b.coupon_url)-Number(!!a.coupon_url);
function garmentColor(wanted,observed,o){
 const tone=wanted.tint,other=observed?.tint;
 const named=o.details?.颜色;
 const same=(a,b)=>a===b||[a,b].every(c=>['米色','米白色','白色'].includes(c))||[a,b].every(c=>['灰色','浅灰色'].includes(c));
 if(named&&!named.includes('/')&&!same(tone,named))return 'conflict';
 if(!other)return 'unknown';
 if(!same(tone,other))return 'conflict';
 if(wanted.short&&!observed.contrast&&!/撞色|拼色|异色领/.test(o.title))return 'unknown';
 return 'match'
}
function colorMatch(wanted,observed,o){
 if(!wanted)return 'unknown';
 const color=o.details?.颜色||'';
 const named=color.includes('/')?0:/黑色|深灰|深空灰/.test(color)?-1:/白色|浅灰|米色/.test(color)?1:0;
 if(observed*wanted===-1||named*wanted===-1)return 'conflict';
 if(observed===wanted)return 'match';
 return 'unknown'
}
function choices(r,ranked=[]){
 const hits=new Map(ranked.map(h=>[h.id,h])),score=new Map(ranked.map(h=>[h.id,h.similarity]));
 const items=r.offers.filter(o=>o.match!=='excluded'&&(!o.coupon_url||Date.parse(o.collected_at)+20*60000>Date.now())&&(!o.coupon_end||o.coupon_end*1000>Date.now())).sort((a,b)=>(a.source_index??99)-(b.source_index??99)||a.id.localeCompare(b.id));
 const wanted=headsetShape(r.keyword)||headsetShape(r.category||''),target=r.keyword+' '+(r.specification||''),known=brand(target),model=models(target)[0];
 const conflict=o=>hits.get(o.id)?.colorMatch==='conflict';
 const shadeOK=o=>!conflict(o)&&(!(r.tone||r.clothing)||hits.get(o.id)?.colorMatch==='match');
 const shapeOK=o=>!wanted||headsetShape(o.title)===wanted;
 const vis=items.filter(o=>!conflict(o)&&shapeOK(o)&&score.get(o.id)>=.68).sort((a,b)=>score.get(b.id)-score.get(a.id));
 function fit(o){return !packConflict(o.title)&&!signature(o).includes('/')&&packs.every(k=>!r.details[k]||r.details[k]===o.details[k])}
 const compatible=o=>o.match!=='similar'&&(!known||known===brand(o.title))&&(!model||models(o.title).includes(model))&&models(o.title).length<=1;
 const looks=vis.filter(o=>compatible(o)&&shadeOK(o)&&fit(o));
 // Only compare a coherent identity. Rank the anchor before inspecting any prices.
 const near=looks[0],primary=known||brand(near?.title||''),code=model||models(near?.title||'')[0];
 const version=o=>[...new Set((o.title.toLowerCase().match(/(?:第?[一二三四五六七八九1-9]代|20[12]\d款|pro\+?|plus|lite|mini|ultra|青春版|标准版|升级版|旗舰版)/g)||[]))].sort().join('|');
 const precisePack=o=>r.details.包装数量&&(r.details.单件容量||r.details.单件重量)&&check(target,o.title).match==='probable';
 const variantOK=o=>!/(?:[一二三四1-4]代).*(?:[一二三四1-4]代)|多款可选|混发|随机发/.test(o.title)&&['颜色','尺码','接口','存储容量'].every(k=>!o.details[k]?.includes('/')&&(!r.details[k]||o.details[k]===r.details[k])&&o.details[k]===near.details[k])&&version(o)===version(near);
 let eligible=items.filter(o=>o.match==='probable'&&!conflict(o)),scope='probable';
 if(!eligible.length&&near){
  const identity=!!(code&&primary&&(!model?score.get(near.id)>=.90:score.get(near.id)>=.70));
  const needsSize=!!r.clothing||['毛衣','裤子','卫衣','跑鞋'].includes(family(target)||family(near.title));
  const complete=(!needsSize||r.details.尺码&&r.details.颜色)&&((family(target)||family(near.title))!=='手机'||r.details.存储容量);
  const pack=precisePack(near);
  if(complete&&(identity||pack)){
   eligible=looks.filter(o=>variantOK(o)&&signature(o)===signature(near)&&brand(o.title)===primary&&
    (identity?models(o.title)[0]===code&&score.get(o.id)>=(model ? .70:.80):precisePack(o)));
   scope='visual'
  }
 }
 if(!eligible.length&&!ranked.length&&!r.image_only){
  eligible=items.filter(o=>o.match==='uncertain'&&fit(o)&&signature(o)===signature(r)&&(!model||models(o.title).length===1&&models(o.title)[0]===model)&&(!known||brand(o.title)===known));
  scope='uncertain'
 }
 eligible.sort(byPrice);
 const direct=eligible.filter(o=>o.link_kind!=='search'),main=direct[0]||eligible[0],ids=list=>list.map(x=>x.id);
 const closest=looks[0];
 const alternatives=[],notes={};
 if(main)for(const o of [...vis].sort(byPrice)){
  if(!shadeOK(o)||eligible.includes(o)||!fit(o)||o.link_kind==='search'||o.reference_price>=eligible[0].reference_price||signature(main)!==signature(o)||score.get(o.id)<Math.max(.68,(score.get(main.id)||0)-.22))continue;
  if(!family(main.title)||family(main.title)!==family(o.title)||/儿童|不同尺码|不兼容/.test(o.title))continue;
  const a=brand(main.title),b=brand(o.title),x=models(main.title),y=models(o.title),diff=[];
  if(a&&b&&a!==b)diff.push('品牌从'+a+'换为'+b);
  if(x.length===1&&y.length===1&&x[0]!==y[0])diff.push('型号从'+x[0]+'换为'+y[0]);
  if(!diff.length)continue;
  if(main.details.尺码&&o.details.尺码&&main.details.尺码!==o.details.尺码)continue;
  for(const key of ['连接方式','材质线索','面料含量','工艺','领型','纹理','售后字样']){const l=main.details[key],h=o.details[key];if(l&&h&&l!==h)diff.unshift(l+'改为'+h)}
  alternatives.push(o);notes[o.id]=diff
 }
 return {deal:main?{id:main.id,ids:ids(eligible),count:eligible.length,scope,min_id:eligible[0].id,direct_count:direct.length,verified:false}:null,
  coupon_ids:ids(direct.filter(o=>o.coupon_url)),authorized_ids:ids(direct.filter(hasProof)),nearest_id:closest?.id,alternative_notes:notes,alternative_ids:ids(alternatives.sort(byPrice))}
}
const quoteCache=new Map(),shelves=new Map();
let directory;
function getDirectory(){
 if(!directory)directory=fetch('./markets.json').then(r=>r.json()).catch(()=>{directory=null;return {}});
 return directory
}
if(typeof window!=='undefined')getDirectory();
async function prepareIndex(){
 if(typeof window==='undefined')return [];
 const dict=await getDirectory();
 // Public inventory only. Never include the user's photo, file name or search term.
 return Promise.all(Object.keys(dict).map(getShelf))
}
function validBatch(shelf,q){
 const b=shelf?.batches?.[q],age=Date.now()-b?.time;
 return !shelf?.failed?.includes(q)&&Number.isFinite(age)&&age>=-60000&&age<75*60000
}
function getShelf(name){
 const prior=shelves.get(name);
 if(prior&&Date.now()-prior.at<60000)return prior.ready;
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8500);
 const ready=fetch('./api/shelf?group='+encodeURIComponent(name),{signal:ctrl.signal}).then(async r=>{
  if(!r.ok)throw Error('offline');
  const g=await r.json();
  if(g.name!==name||g.format!==1)throw Error('index');
  return g
 }).catch(()=>{shelves.delete(name);return null}).finally(()=>clearTimeout(timer));
 shelves.set(name,{ready,at:Date.now()});return ready
}
// An image can correct a category but never certify a model, store or price.
async function pictureCategory(score){
 const categories=new Map();
 for(const g of await prepareIndex()){
  if(!g)continue;
  const matches=new Map();
  for(const [key,img] of Object.entries(g.images)){
   const s=score(img);
   if(s>=.90)matches.set(key,s)
  }
  if(!matches.size)continue;
  for(const [q,b] of Object.entries(g.batches)){
   if(!validBatch(g,q))continue;
   for(const platform of Object.values(b.platforms))for(const row of platform.items){
    const s=matches.get(String(row.goods_image||'').replace(/^\/\//,'https://'));
    const title=clean(row.goods_name);
    if(!s||added.test(title)||/鼠标线|耳机线|键帽|转接线|替换线|充电线/.test(title))continue;
    let category='';
    if(/鼠标/.test(q)&&/鼠标|滑鼠/.test(title))category='鼠标';
    else if(/键盘/.test(q)&&/键盘/.test(title))category='键盘';
    else if(/头戴式耳机/.test(q)&&/头戴/.test(title))category='头戴式耳机';
    else if(/无线耳机/.test(q)&&/耳机/.test(title)&&!/头戴/.test(title))category='无线耳机';
    else if(/牛奶/.test(q)&&/牛奶/.test(title))category='牛奶';
    else if(/保温杯/.test(q)&&/保温杯/.test(title))category='保温杯';
    else if(/衬衫/.test(q)&&/衬衫/.test(title)&&!/开衫|拉链/.test(title))category='翻领衬衫';
    if(category)categories.set(category,Math.max(categories.get(category)||0,s))
   }
  }
 }
 const [best,next]=[...categories].sort((a,b)=>b[1]-a[1]);
 return best&&best[1]>=.925&&(!next||best[1]-next[1]>.025)?best[0]:''
}
async function indexed(q){
 if(typeof window==='undefined')return;
 const dict=await getDirectory();
 const key=Object.keys(dict).find(n=>dict[n].includes(q));if(!key)return;
 const shelf=await getShelf(key),batch=shelf?.batches?.[q];
 if(!validBatch(shelf,q))return;
 return {...batch,indexed:true,images:shelf.images,cached:true}
}
async function compare(req,signal){
 const keyword=clean(req.keyword),specification=clean(req.specification),focus=keyword+' '+specification;
 let cached=false,partialIndex=false;
 const query=async q=>{
  const previous=quoteCache.get(q);
  if(!req.refresh&&previous&&Date.now()-previous.at<100000){
   cached=true;return previous.data
  }
  if(!req.refresh){
   const saved=await indexed(q);
   if(signal?.aborted)throw signal.reason;
   if(saved){cached=true;return saved}
  }
  const response=await fetch('./api/lookup',{method:'POST',headers:{'Content-Type':'application/json','X-Jianjia':'web-v1'},body:JSON.stringify({q,refresh:req.refresh}),signal});
  if(response.status===429)throw Error('查询较频繁，请稍后重试。');if(!response.headers.get('Content-Type')?.includes('application/json'))throw Error('暂时没有连上报价服务，请稍后重试。');const r=await response.json();if(!response.ok)throw Error(r.error||'暂时无法查价。');if(Object.values(r.platforms).some(g=>g.items?.length)){
   if(quoteCache.size>=18)quoteCache.delete(quoteCache.keys().next().value);
   quoteCache.set(q,{at:Date.now(),data:r})
  }
  return r
 };
 const batches=[],queries=[],seen=new Map(),offers=[];
 const familyHint=req.image_only&&!req.refining&&!models(focus).length&&!brand(focus)&&typeof req.family_hint==='string'?clean(req.family_hint).slice(0,32):'';
 const codes=models(focus),sku=codes.length===1?codes[0]:'';
 const tint=req.image_only&&!sku&&!specs(focus).颜色?(req.clothing?.tint|| (req.tone===-1?'黑色':req.tone===1?'白色':'')):'';
 const extra=req.clothing?.short&&!sku&&/针织|毛衣|毛衫/.test(keyword)?[brand(keyword),'撞色 Polo领 针织衫'].filter(Boolean).join(' '):familyHint&&compact(familyHint)!==compact(keyword)?familyHint:'';
 // Retain the original discovery query when the visitor confirms a candidate.
 const original=req.image_only&&sku&&req.original_query?clean(req.original_query).slice(0,50):'';
 const rel=[brand(keyword),req.category||family(keyword)].filter(Boolean).join(' ');
 const modelSearch=sku&&sku.length>=5&&compact(sku)!==compact(keyword)&&!req.refining?sku:'';
 const related=!req.refining&&req.image_only&&rel.length>=2&&compact(rel)!==compact(keyword)?rel:'';
 const keys=[...new Set([keyword,extra,original,tint?keyword+' '+tint:'',modelSearch,related].filter(Boolean))].slice(0,3);
 let inventory;
 // The original photograph is searched across indexed platform pictures
 // first. The adjusted views can retrieve additional candidates afterwards.
 // Keyword-based offers are supplementary and must still be verified by image.
 async function addImageMatches(test,source){
  if(!test||(req.refresh&&!req.photo_search)||req.refining)return;
  inventory??=await prepareIndex();
  partialIndex=!inventory.length||inventory.some(g=>!g);
  if(signal?.aborted)throw signal.reason;
  for(const shelf of inventory){
   if(!shelf)continue;
   const close=new Set();
   for(const [url,img] of Object.entries(shelf.images))if(test(img))close.add(url);
   if(!close.size)continue;
   for(const [q,b] of Object.entries(shelf.batches)){
    if(!validBatch(shelf,q))continue;
    // Keyword batches fetch every result for their query, so keep only
    // additional visual hits here after the first retrieval.
    const existing=new Set(batches.flatMap(data=>Object.entries(data.platforms).flatMap(([k,g])=>g.items.map(row=>k+':'+String(row.goods_id||row.goods_sign||row.sku_id||row.goods_name)))));
    const found=[],platforms={};
    for(const [k,g] of Object.entries(b.platforms)){
     const items=g.items.filter(row=>{
      const o=normalize(k,row,focus,new Date(b.time).toISOString(),!!req.image_only);
      const key=k+':'+String(row.goods_id||row.goods_sign||row.sku_id||row.goods_name);
      if(!o||o.match==='excluded'||!close.has(o.image)||existing.has(key))return false;
      found.push(o);return true
     });
     platforms[k]={...g,items}
    }
    if(!found.length)continue;
    req.onBatch?.(found,shelf.images);
    batches.push({...b,platforms,indexed:true,visualSource:source});
    queries.push(q);cached=true
   }
  }
 }
 // Start the quote requests while the original image index is being searched.
 // Publish keyword batches after the original image results as before.
 const originalMatches=addImageMatches(req.byImage,'original');
 const quotes=Promise.allSettled(keys.map(async q=>{
  const batch=await query(q);
  await originalMatches;
  if(signal?.aborted)throw signal.reason;
  if(req.onBatch){
   const found=[];
   for(const [k,g] of Object.entries(batch.platforms))for(const row of g.items){
    const offer=normalize(k,row,focus,new Date(batch.time).toISOString(),req.image_only);
    if(offer&&offer.match!=='excluded')found.push(offer)
   }
   req.onBatch(found,batch.images)
  }
  return batch
 }));
 await originalMatches;
 const results=await quotes;
 for(const [i,r] of results.entries()){
  if(r.status==='fulfilled'){batches.push(r.value);queries.push(keys[i])}
  else if(r.reason?.name==='AbortError')throw r.reason
 }
 await addImageMatches(req.bySimilar,'similar');
 if(!batches.length)throw results[0].reason;
 const first=batches.find(b=>!b.visualSource)||batches[0];
 if(!req.refining&&!req.image_only&&batches.length<3&&rel.length>=2&&compact(rel)!==compact(keyword)&&Object.values(first.platforms).filter(p=>p.items.length).length<2){
  try{batches.push(await query(rel));queries.push(rel)}catch(e){if(e.name==='AbortError')throw e}
 }
 for(const data of batches)for(const [k,group] of Object.entries(data.platforms))for(const raw of group.items){
  const o=normalize(k,raw,focus,new Date(data.time).toISOString(),req.image_only);
  if(!o)continue;
  const query=queries[batches.indexOf(data)],prior=seen.get(o.id);
  o.discovery_query=query;o.discovery_source=data.visualSource||'keyword';o.source_index=group.items.indexOf(raw);o.family_query=!!extra&&query===extra;o.shade_query=!!tint&&query===keyword+' '+tint;
  if(!prior){offers.push(o);seen.set(o.id,o)}
  else if(Date.parse(o.collected_at)>Date.parse(prior.collected_at)){
   const source=prior.discovery_source;
   Object.assign(prior,o,{discovery_source:source==='original'?source:o.discovery_source})
  }
 }
 offers.sort((a,b)=>a.rank-b.rank||byPrice(a,b));
 const platforms=Object.keys(shops).map(k=>{
  const entries=offers.filter(o=>o.platform===k),prob=entries.filter(o=>o.match==='probable');
  const stamps=entries.map(o=>Date.parse(o.collected_at)).filter(Number.isFinite);
  return {code:k,updated:stamps.length?Math.min(...stamps):null,platform:shops[k][0],count:entries.length,matched:prob.length,best_reference:prob[0]?.reference_price,status:entries.length?'有报价':batches.some(x=>x.platforms[k].status==='未搜到')?'未搜到':first.platforms[k].status,url:page(k,keyword)}
 });
 const fromIndex=batches.filter(x=>x.indexed).length;
 const r={indexed:fromIndex,keyword,specification,category:req.category||'',clothing:req.clothing||null,queries:[...new Set(queries)],details:specs(focus),platforms,offers,session:crypto.randomUUID(),source:fromIndex?(fromIndex===batches.length?'见价商品库 · 虾虾优惠':'商品库与实时补查 · 虾虾优惠'):'虾虾优惠',image_only:!!req.image_only,photo_search:!!req.photo_search,tone:req.tone||0,collected_at:new Date(Math.min(...batches.map(x=>x.time))).toISOString(),cached:cached||first.cached,incomplete:partialIndex||results.some(x=>x.status==='rejected'),steps:['读取商品线索','按平台查询报价','核对商品及优惠条件'],error:offers.length?'':'暂无报价'};
 r.picks=choices(r.photo_search?{...r,offers:[]}:r);return r
}
return {shops,prepareIndex,pictureCategory,garmentColor,colorMatch,hasProof,clean,compact,brand,models,specs,family,headsetShape,check,normalize,coupon,compare,choices,byPrice,urlFor}
})();
