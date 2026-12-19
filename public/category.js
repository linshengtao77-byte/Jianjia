'use strict';
const JJCategory=(()=>{
// Only category labels from the fixed vocabulary can leave the recognition service.
// Text can corroborate a category. It never attests brand, SKU, seller or price.
const aliases={
 '头戴式耳机':'头戴式|头戴耳机|游戏耳麦|耳麦|包耳耳机|头戴降噪|overear|headphones|headset',
 '无线耳机':'入耳式|真无线|耳夹式|半入耳|耳夹耳机|耳塞式|蓝牙耳塞|tws|earbuds|airpodspro',
 '有线耳机':'耳机线控|有线耳塞','耳机保护套':'耳机壳|耳机收纳套','耳机耳罩':'耳垫|耳机套',
 '鼠标':'滑鼠|电竞鼠|游戏鼠|无线鼠|mouse|鼠标','键盘':'机械键盘|机械轴|键盘|keyboard',
 '手机':'智能手机|手机整机|smartphone','手机壳':'防摔壳|手机套|保护壳|磁吸壳|透明壳|硅胶壳|全包壳|防摔手机|手机保护套|phonecase',
 '游戏手柄':'游戏摇杆|无线手柄|蓝牙手柄|gamepad','相机镜头':'变焦镜头|定焦镜头',
 '充电宝':'移动电源|充电宝|随身电源|powerbank|磁吸电源','充电器':'充电头|快充头|电源适配器',
 '蓝牙音箱':'音响|音箱|音小箱|蓝牙音响|无线音箱|speaker','智能手表':'运动手表|智能腕表|智能表|smartwatch',
 '手表':'腕表|机械表|石英表|机械男表|石英女表|男表|女表','笔记本电脑':'笔电|轻薄本|游戏本|laptop',
 '衬衫':'衬衣|衬衫|衬杉|shirt','毛衣':'毛衫|针织衫|羊绒衫|羊毛衫|套头针织|sweater',
 '翻领毛衣':'翻领针织|针织翻领|polo领毛衣|polo毛衣|polo领针织|翻领毛衫|翻领套头毛衣',
 '针织开衫':'开襟毛衫|开衫|开襟针织|毛衣外搭|cardigan','Polo衫':'polo领|polo短袖|短袖polo|polo衫',
 '短袖T恤':'短袖t|短t|tshirt','长袖T恤':'长袖t|打底衫','冲锋衣':'硬壳冲锋|软壳冲锋',
 '羽绒服':'羽绒衣|羽绒外套|羽绒夹克','西装外套':'西服外套|西装上衣|西装夹克|小西装',
 '运动鞋':'跑步鞋|跑鞋|慢跑鞋|训练鞋|跑步运动鞋|休闲鞋|老爹鞋|sneakers','皮鞋':'正装鞋|乐福鞋',
 '半身裙':'百褶裙|马面裙|包臀裙|短裙|a字裙|长裙|半裙|鱼尾裙','连衣裙':'连身裙|吊带裙|连衣长裙',
 '双肩包':'背包|书包|双肩背|backpack','行李箱':'拉杆箱|旅行箱|登机箱','手提包':'手拎包|托特包|手袋',
 '太阳镜':'墨镜','保温杯':'保温壶|保温瓶|真空杯|随行保温','运动水杯':'吨吨杯|运动杯|塑料杯|水壶运动|运动水壶|吸管杯|冷水杯',
 '料理机':'榨汁机|榨汁杯|果汁机|果汁杯|搅拌机|破壁机|原汁机|搅拌杯|破壁杯|随行果汁|鲜榨杯|blender',
 '热水壶':'电水壶|烧水壶|电热壶','煎锅':'平底锅|早餐锅|煎蛋锅|煎饼锅|煎炒锅|平底煎|不粘煎|煎盘',
 '电饭煲':'电饭锅|智能饭煲','电动牙刷':'声波牙刷|电动牙|震动牙刷|智能牙刷|声波刷牙',
 '吸尘器':'吸尘机|除螨仪|吸尘除螨|手持吸尘|车载吸尘|vacuum','扫地机器人':'扫拖机器人|扫地机|扫拖一体机',
 '吹风机':'吹风筒|电吹风|吹风器|电风筒|高速吹风|高速风筒|hairdryer',
 '猫粮':'猫主粮|幼猫粮|成猫粮|全价猫|鲜肉猫|全期猫|全阶猫|猫干粮|catfood',
 '狗粮':'犬粮|全价犬|成犬粮|幼犬粮|dogfood','纯牛奶':'牛奶|纯奶|鲜奶|高钙奶|纯乳',
 '洗衣液':'洗衣凝液|洗衣凝珠|浓缩洗衣|酵素洗衣|洗衣露','洗发水':'洗发露|洗发乳|洗发膏|shampoo',
 '洗面奶':'洁面乳|洁面膏|洁面泡沫','防晒霜':'防晒霜|防晒小金管|防晒乳|防晒液|防晒露|防晒喷雾|防晒凝胶|防晒隔离|防晒指数|sunscreen',
 '口红':'唇膏|唇彩|唇釉|唇泥|唇蜜|唇液|lipstick|lipgloss','精华液':'精华露|精华水|面部精华',
 '卫生纸':'卷纸|厕纸','抽纸':'面巾纸|抽取式纸巾|抽取式面巾','纸尿裤':'尿不湿|拉拉裤'
};
// Context is weaker than a direct product name and only supports a visual candidate.
const context={
 '头戴式耳机':/听声辨位|降噪耳罩|全包耳|头梁|电竞耳罩|发声单元/,
 '无线耳机':/充电仓|降噪耳塞|聆听模式|双耳连接|无线降噪|earbuds/,
 '充电宝':/可上飞机|上飞机高铁|自带双线|自带线充|随身快充|移动充电|双线闪充/,
 '键盘':/键轴|轴体|配列|青轴|红轴|热插拔轴|机械轴|段落轴/,
 '鼠标':/回报率|可编程按键|按键宏|dpi|滚轮|电竞微动|光学引擎/,
 '蓝牙音箱':/立体环绕声|低音炮|环绕音效|震撼低音|音浪|重低音|立体音响/,
 '吹风机':/干发|护发|吹发|吹干|负离子风|高速速干/,
 '电动牙刷':/声波刷|刷牙|刷头|净齿|敏感牙龈|清洁牙齿|声波洁净/,
 '吸尘器':/除螨|尘杯|大吸力|吸拖|吸尘|真空吸力|手持清洁/,
 '料理机':/榨汁|果蔬汁|碎冰搅拌|打果汁|打汁|现榨|鲜榨/,
 '煎锅':/煎炒|平底|不粘锅|煎蛋|麦饭石锅/,
 '猫粮':/幼猫|成猫|猫咪|猫主食|全期猫|catfood|kitten|猫用/,
 '狗粮':/幼犬|成犬|狗狗|犬用|dogfood|puppy/,
 '洗衣液':/酵素洁净|衣物洁净|深层洁净|全效洗衣|衣物除菌|衣物留香|手洗机洗|衣物去渍/,
 '防晒霜':/防晒|防紫外线|防晒伤|防晒黑|spf[0-9]|pa\+\+/,
 '口红':/唇部|唇色|唇妆|显色持妆|唇彩|唇釉|持色唇/,
 '毛衣':/针织|羊毛|羊绒|毛衫|毛线/,
 '运动水杯':/随行杯|便携水杯|塑料水杯|大容量水杯|水杯|水壶/,
 '手表':/机械机芯|自动机械|机械腕表|镂空表盘|表盘直径|石英机芯/
};
const clean=s=>s.normalize('NFKC').toLowerCase().replace(/[\s_·-]/g,'');
const common=new Set(['手机','手表','牙刷','文具','手套','电池','桌子','椅子','相机','电源','背心','风扇','外套','水果','笔记本','书籍','咖啡','手电筒','耳机','手环','衣架','奶粉','水杯']);
const longer=[['电动牙刷','牙刷'],['智能手表','手表'],['针织开衫','毛衣'],['翻领毛衣','毛衣'],['翻领毛衣','Polo衫'],['手机壳','手机'],['鼠标垫','鼠标'],['手机支架','手机'],['相机镜头','相机'],['无线充电器','充电器'],['连衣裙','半身裙'],['运动鞋','篮球鞋'],['办公椅','椅子'],['笔记本电脑','笔记本'],['笔记本电脑','键盘'],['咖啡机','咖啡'],['平板电脑','手机']];
let lexicon;
function clues(lines,names){
 if(!lexicon||lexicon.names!==names){
  lexicon={names,items:names.filter(s=>s!=='-'&&!common.has(s)).map(name=>[name,[clean(name),...(aliases[name]||'').split('|')].filter(Boolean)])};
  for(const name of common)if(names.includes(name)&&aliases[name])lexicon.items.push([name,aliases[name].split('|')])
 }
 const out=new Map(),all=[];
 for(const row of lines){
  if(row.score<.76)continue;
  const s=clean(row.text).split(/(?:加赠|附赠|赠送|赠品|赠|买一送|下单送|免费送|^送|[+＋]送|包邮送|拍下送|送[一二三0-9]|送(?=钢化|耳机|手机|保护|鼠标|键盘|充电|表带))/)[0];
  if(!s||/收件|物流|电话|手机号码|订单号|配送|快递|店铺推荐|猜你喜欢|为你推荐|付款成功|收货人|收货地址|支持.{0,4}手机|专营店|旗舰店|专卖店/.test(s))continue;
  all.push(s);
  for(const [name,terms] of lexicon.items){
   const term=terms.find(t=>s.includes(t));
   if(!term)continue;
   if(/适配|适用于|专用配件|仅赠不卖|不含/.test(s))continue;
   if(name==='衬衫'&&/tshirt|sweatshirt/.test(s))continue;
   const value=(term.length>=3?.98:.91)*row.score;
   out.set(name,Math.max(value,out.get(name)||0))
  }
 }
 for(const [specific,vague] of longer)if(out.has(specific))out.delete(vague);
 const words=all.join(' ');
 for(const [key,re] of Object.entries(context))if(!out.has(key)&&re.test(words))out.set(key,.53);
 return out
}
function prepare(data){
 const {names,embeddings}=data;
 const bytes=new Int8Array(Uint8Array.from(atob(embeddings),c=>c.charCodeAt(0)).buffer);
 if(!names.length||bytes.length!==names.length*768||data.version!==1)throw Error('Invalid category dictionary');
 const vectors=names.map((_,index)=>{
  const row=bytes.subarray(768*index,768*index+768);
  const length=Math.sqrt(row.reduce((s,x)=>s+x*x,0))||1;
  return Float32Array.from(row,v=>v/length)
 });
 return {names,vectors}
}
function classify(bank,embedding,lines=[]){
 if(embedding.length!==768||!embedding.every(Number.isFinite))throw Error('Invalid image representation');
 const norm=Math.sqrt(embedding.reduce((s,x)=>s+x*x,0));
 if(!norm)throw Error('Empty image representation');
 const cues=clues(lines,bank.names);
 const order=bank.vectors.map((v,i)=>{
  let s=0;
  for(let j=0;j<768;j++)s+=embedding[j]*v[j];
  const name=bank.names[i];
  return {name,score:s/norm,cue:cues.get(name)||0}
 }).sort((a,b)=>b.score-a.score);
 return select(order)
}
const confusables=[
 ['耳机保护套','无线耳机'],['耳机耳罩','头戴式耳机'],['键帽','键盘'],['鼠标','鼠标垫'],
 ['手机','手机壳','钢化膜','手机支架'],['手表','智能手表','表带'],['眼镜','太阳镜'],
 ['翻领毛衣','毛衣','针织开衫','衬衫','Polo衫'],['洗发水','沐浴露','洗衣液','护发素'],
 ['运动水杯','保温杯','玻璃杯'],['护手霜','防晒霜','洗面奶','面霜'],['狗粮','猫粮']
];
function select(order){
 const first=order[0],textual=order.filter(v=>v.cue>=.68);
 // A promotional slogan alone must not overwrite the photograph.
 const adjusted=order.map(({name,score,cue},i)=>{
  const gap=first.score-score;
  const direct=cue>=.68;
  const broader=(name==='毛衣'&&/翻领毛衣|针织开衫/.test(first.name))||(name==='外套'&&/开衫|冲锋衣|羽绒服|西装/.test(first.name));
  const credible=direct&&!broader&&gap<.046&&(i<22||cue>.84);
  const supporting=!direct&&cue>0&&i<8&&gap<.018;
  const boost=credible?(.040*cue):supporting ? .013 : 0;
  return {name,score,rank:score+boost,word:credible,related:supporting}
 }).sort((a,b)=>b.rank-a.rank);
 const top=adjusted[0],gap=top.rank-adjusted[1].rank;
 const conflict=textual.length>1&&textual.some(x=>x.name!==top.name&&first.score-x.score<.015);
 const unknown=top.name==='-'||(!top.word&&top.score<.087);
 const ambiguous=!top.word&&confusables.some(group=>group.includes(top.name)&&adjusted.slice(1,4).some(x=>group.includes(x.name)&&top.rank-x.rank<.015));
 const review=unknown||conflict||ambiguous||gap<.007||(!top.word&&top.score<.096)||
  (top.word&&top.score<.079)||(top.word&&first.score-top.score>.028);
 const labels=adjusted.filter(v=>v.name!=='-').slice(0,6).map(({name,score})=>({name,score}));
 return {labels,review,unknown,matchedText:top.word,conflict,model:'siglip2'}
}
return {prepare,classify,clues,select}
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JJCategory;
