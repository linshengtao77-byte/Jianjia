import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import handler from './netlify/functions/catalog.mjs';
import {createHash} from 'node:crypto'

import category from './public/category.js';
import classify from './netlify/functions/category.mjs';
import jpeg from 'jpeg-js';
const read=file=>readFileSync(new URL('./public/'+file,import.meta.url),'utf8');
const ctx=vm.createContext({crypto,URL,Response,fetch:async()=>{throw Error('Unexpected request')}});
const shop=vm.runInContext(read('shop.js')+'\nJJShop',ctx);
const engine=vm.runInContext(read('engine.js').replace('return {api}','return {api,orderData,priceOf,visualScores,visualSource}')+'\nJJEngine',ctx);
const when=new Date().toISOString();
test('Model package is complete and pinned',()=>{
 const modelFiles=JSON.parse(readFileSync(new URL('./models.lock.json',import.meta.url)));
 for(const [name,[,sum,len]] of Object.entries(modelFiles)){
  const bytes=readFileSync(new URL('./public/models/'+name,import.meta.url));
  assert.equal(bytes.length,len);assert.equal(createHash('sha256').update(bytes).digest('hex'),sum)
 }
});
test('Cloth detail, visual-only image, merchant evidence and coupon constraints',()=>{
 const fabric=shop.specs('浅灰色撞色翻领 60%羊毛 提花毛衣');
 assert.equal(fabric.面料含量,'60%羊毛');assert.equal(fabric.工艺,'提花');
 assert.equal(shop.hasProof({title:'Dickies 毛衣',seller:'官方旗舰店'}),false);
 assert.equal(shop.hasProof({title:'Dickies 毛衣',brand_proof:{valid_until:1,brand:'Dickies',evidence:'https://example.org/'}}),false);
 assert.equal(shop.hasProof({title:'Dickies 毛衣',brand_proof:{valid_until:Date.now()/1000+300,brand:'Dickies',evidence:'https://example.org/'}}),true);
});
test('online image inference only accepts bounded same-origin thumbnails',async()=>{
 const serve=(await import('./netlify/functions/vision.mjs')).default;
 const req=(n,origin='https://price.example')=>new Request('https://price.example/api/vision',{method:'POST',headers:{origin,'content-type':'application/octet-stream','x-jianjia':'visual-v1'},body:new Uint8Array(n)});
 assert.equal((await serve(req(1,'https://other.example'))).status,403);
 assert.equal((await serve(req(13))).status,400);
 assert.equal((await serve(req(9*224*224*3))).status,413);
 const r=await serve(req(224*224*3));
 assert.equal(r.status,200);assert.match(r.headers.get('Cache-Control'),/no-store/);
 const values=new Float32Array(await r.arrayBuffer());
 assert.equal(values.length,512);assert.ok(values.every(Number.isFinite))
});
test('online category endpoint rejects unrelated sites, wrong formats, oversized and invalid images',async()=>{
 const url='https://price.example/api/category';
 const post=(body,headers={})=>classify(new Request(url,{method:'POST',headers:{'x-jianjia':'category-v1',origin:'https://price.example','content-type':'image/jpeg',...headers},body}));
 const b=new Uint8Array(125);
 assert.equal((await classify(new Request(url))).status,405);
 assert.equal((await post(b,{origin:'https://other.example'})).status,403);
 assert.equal((await post(b,{'x-jianjia':'old'})).status,403);
 assert.equal((await post(b,{'content-type':'image/png'})).status,400);
 assert.equal((await post(b)).status,400);
 assert.equal((await post(new Uint8Array(640*1024+1))).status,413);
 const jpg=(width,height)=>jpeg.encode({width,height,data:Buffer.alloc(width*height*4,255)}).data;
 assert.equal((await post(jpg(650,70))).status,400);
 const response=await post(jpg(80,80));
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 const data=await response.json(),names=JSON.parse(read('categories.json')).names;
 assert.deepEqual(Object.keys(data).sort(),['conflict','labels','matchedText','model','review','unknown'].sort());
 assert.equal(data.model,'siglip2');
 assert.ok(data.labels.every(o=>names.includes(o.name)&&Number.isFinite(o.score)));
 assert.ok(data.labels.every(o=>Object.keys(o).length===2))
});
test('category vocabulary validates dimensions and only exposes fixed labels',()=>{
 const bank=category.prepare(JSON.parse(read('categories.json')));
 assert.equal(bank.names.length,new Set(bank.names).size);
 for(const label of ['头戴式耳机','衬衫','手机壳','猫粮']){
  const row=bank.vectors[bank.names.indexOf(label)];
  assert.equal(row.length,768);
  assert.equal(category.classify(bank,row).labels[0].name,label)
 }
 assert.throws(()=>category.prepare({names:['a'],version:1,embeddings:'AA=='}));
 assert.throws(()=>category.classify(bank,new Float32Array(512)));
 assert.throws(()=>category.classify(bank,new Float32Array(768)));
 assert.throws(()=>category.classify(bank,new Float32Array(768).fill(NaN)))
});
test('do not auto-search an unknown, close alternative, accessory or subtype',()=>{
 const result=(...list)=>category.select(list.map(([name,score,cue=0])=>({name,score,cue})));
 assert.equal(result(['-',.14],['手机',.09]).unknown,true);
 assert.equal(result(['耳机保护套',.116],['无线耳机',.107]).review,true);
 assert.equal(result(['洗衣液',.102],['洗发水',.097]).review,true);
 assert.equal(result(['耳机保护套',.073],['无线耳机',.072]).unknown,true);
 assert.equal(result(['头戴式耳机',.16],['无线耳机',.106]).review,false);
 assert.equal(result(['头戴式耳机',.16],['手机',.076,.98]).labels[0].name,'头戴式耳机');
 assert.equal(result(['外套',.1],['衬衫',.09,.97]).labels[0].name,'衬衫');
 assert.equal(result(['手表',.10,.98],['手机壳',.099,.99]).review,true)
});
test('store names, free gifts, ambiguous words and weak OCR do not replace the photo',()=>{
 const names=JSON.parse(read('categories.json')).names;
 const hints=(text,score=.98)=>category.clues([{text,score}],names);
 assert.ok(hints('防摔手机壳 送钢化膜').has('手机壳'));
 assert.equal(hints('手机壳送钢化膜').has('钢化膜'),false);
 assert.equal(hints('防摔手机壳').has('手机'),false);
 assert.equal(hints('蓝牙耳机').has('无线耳机'),false);
 assert.equal(hints('衬衫官方旗舰店').size,0);
 assert.equal(hints('收货地址 某某鼠标键盘市场').size,0);
 assert.equal(hints('洗衣液',.58).size,0);
 assert.equal(hints('下单送耳机').size,0);
 assert.equal(hints('男款毛衣').has('毛衣'),true)
});
test('user-corrected garment keeps color and does not add an unrelated knit query',async()=>{
 const f=indexFixture();
 const r=await f.run({keyword:'翻领衬衫',image_only:true,clothing:{tint:'灰色',short:true,contrast:true}});
 assert.deepEqual([...r.queries],['翻领衬衫','翻领衬衫 灰色']);
 assert.equal(r.clothing.tint,'灰色');
 for(const [main,alt] of [['手机壳','智能手机'],['有线鼠标','鼠标垫'],['机械键盘','键帽'],['头戴式耳机','耳机保护套'],['手表','表带'],['翻领衬衫','翻领毛衣'],['针织开衫','套头毛衣']]){
  assert.equal(shop.check(main,alt).match,'excluded',main+' / '+alt)
 }
 assert.notEqual(shop.check('手机壳','适用于苹果手机壳 送钢化膜').match,'excluded');
 assert.notEqual(shop.check('毛衣','撞色翻领毛衣').match,'excluded');
 assert.deepEqual([...shop.models('Dickies dku263mksd82 黑色 G304')],['DKU263MKSD82','G304'])
});
test('a freshly opened session can show a 30-minute-old shelf without reviving expired coupons',async()=>{
 const vmCtx=vm.createContext({JJShop:{...shop,compare:async()=>({session:'abc',collected_at:new Date(Date.now()-30*60000).toISOString(),offers:[]})}});
 const api=vm.runInContext(read('engine.js')+'\nJJEngine.api',vmCtx);
 const r=await api('compare',{});
 const reply=await api('purchase-code',{session:r.session,id:'absent'});
 assert.equal(reply.available,false);
 r.openedAt-=21*60000;
 await assert.rejects(api('purchase-code',{session:'abc',id:'absent'}),/20 分钟/);
 const o=shop.normalize('tb',valid,milk,when);
 assert.ok(o.coupon_url);
 const picks=shop.choices({keyword:milk,details:shop.specs(milk),offers:[{...o,collected_at:r.collected_at}]});
 assert.equal(picks.main_id,undefined);
 assert.ok(!JSON.stringify(picks).includes(o.id))
});
test('Independent site API responds without cookies',async()=>{
 const r=await handler(new Request('https://price.example/api/ping'));
 assert.equal(r.status,200);assert.equal((await r.json()).ready,true)
});
const milk='伊利金典纯牛奶 250mL × 12盒';
function indexFixture(age=0,holdShelf){
 let calls=0;
 function batch(row){
  const platforms=Object.fromEntries(Object.keys(shop.shops).map(k=>[k,{items:k==='tb'?[row]:[],status:'未搜到'}]));
  return {platforms,time:Date.now()-age}
 }
 const alt='https://img.alicdn.com/other.jpg';
 const daily={format:1,name:'daily',batches:{牛奶:batch(valid),有机牛奶:batch({...valid,goods_image:alt,goods_id:'234567890',has_coupon:false})},images:{[alt]:{vector:'test'}}};
 const fetch=async url=>{
  if(url==='./markets.json')return Response.json({daily:['牛奶','有机牛奶']});
  if(url==='./api/shelf?group=daily'){
   if(holdShelf)await holdShelf;
   return Response.json(daily)
  }
  assert.equal(url,'./api/lookup');calls++;return Response.json({...batch(valid),time:Date.now()})
 };
 const instance=vm.runInNewContext(read('shop.js')+'\nJJShop',{window:{},fetch,crypto,URL,AbortController,setTimeout,clearTimeout});
 return {run:async(req={})=>instance.compare({keyword:'牛奶',...req}),calls:()=>calls,category:instance.pictureCategory}
}
test('index searches by visual vectors from another listing query without a live lookup',async()=>{
 const f=indexFixture();
 const r=await f.run({image_only:true,byImage:entry=>entry.vector==='test'});
 assert.equal(f.calls(),0);assert.equal(r.indexed,2);assert.equal(r.offers.length,2)
});
test('live quotes can start before the image index arrives without displacing original-photo batches',async()=>{
 const shelf=Promise.withResolvers();
 const f=indexFixture(0,shelf.promise),published=[];
 const result=f.run({keyword:milk,image_only:true,byImage:()=>true,onBatch:rows=>published.push(...rows.map(row=>row.id))});
 try{
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(f.calls()>0);
  assert.deepEqual(published,[]);
 }finally{shelf.resolve()}
 const report=await result;
 assert.equal(report.offers.find(row=>row.id===published[0]).discovery_source,'original');
 assert.equal(report.offers.find(row=>row.id===published[1]).discovery_source,'keyword')
});
test('original and adjusted image evidence remain separate even with a high adjusted score',()=>{
 const v={views:[Float32Array.of(1,0),Float32Array.of(0,1)]};
 const picture={v:Float32Array.of(0,1),shade:0};
 const scores=engine.visualScores(v,picture,0);
 assert.equal(scores.original,0);
 assert.equal(scores.adjusted,1);
 const item={title:'黑色 头戴式耳机',match:'uncertain'};
 assert.equal(engine.visualSource(item,scores,'match','头戴式耳机'),'similar');
 assert.equal(engine.visualSource(item,{original:.91,adjusted:.99},'match','头戴式耳机'),'original');
 assert.equal(engine.visualSource(item,{original:.91,adjusted:.99},'conflict','头戴式耳机'),'similar');
 assert.equal(engine.visualSource({...item,match:'similar'},{original:.91,adjusted:.99},'match','头戴式耳机'),'similar');
 assert.equal(engine.visualSource({...item,title:'入耳式耳机'},scores,'match','头戴式耳机'),'unmatched');
 assert.equal(engine.visualSource(item,{original:.61,adjusted:.65},'match','头戴式耳机'),'unmatched');
});
test('adjusted visual retrieval gives additional indexed offers their own source and no default low price',async()=>{
 const f=indexFixture();
 const visited=[];
 const r=await f.run({image_only:true,photo_search:true,byImage:entry=>{visited.push('original');return false},bySimilar:entry=>{visited.push('similar');return entry.vector==='test'}});
 assert.equal(visited.join(','),'original,similar');
 assert.ok(r.offers.some(o=>o.discovery_source==='keyword'));
 assert.ok(r.offers.some(o=>o.discovery_source==='similar'));
 assert.equal(new Set(r.offers.map(o=>o.id)).size,r.offers.length);
 assert.equal(r.picks.deal,null);
 assert.equal(f.calls(),0);
});
test('picture category needs strong matching evidence, freshness and a corroborating title',async()=>{
 const f=indexFixture();
 assert.equal(await f.category(()=>.75),'');
 assert.equal(await f.category(()=>.996),'牛奶');
 assert.equal(await indexFixture(76*60000).category(()=>1),'')
});
test('expired prices and explicit refresh force live lookup, old coupons expire separately',async()=>{
 const expired=indexFixture(76*60000),recent=indexFixture(21*60000);
 assert.equal((await expired.run()).indexed,0);assert.ok(expired.calls());
 const r=await recent.run();assert.ok(r.indexed);assert.equal(r.offers[0].reference_price,49);
 assert.equal((await recent.run({refresh:true})).indexed,0);assert.ok(recent.calls())
});
const valid={goods_name:milk,goods_id:'123456789',has_coupon:true,min_price:49,coupon_price:39,coupon_desc:'满49减10',coupon_amount:10,itemurl:'https://uland.taobao.com/coupon/edetail?e=EXAMPLE_TEST_ONLY&id=123456789'};

test('grey collared top excludes open-front sweaters even with high similarity',()=>{
 const q='Dickies 翻领衬衫',cloth={tint:'灰色',short:true,contrast:true};
 assert.equal(shop.check(q,'Dickies 米白色拉链针织开衫').match,'excluded');
 assert.equal(shop.garmentColor(cloth,{tint:'米白色',contrast:false},{details:{},title:'针织衫'}),'conflict');
 assert.equal(shop.garmentColor(cloth,{tint:'灰色',contrast:true},{details:{},title:'翻领上衣'}),'match');
 const row=shop.normalize('jd',{goods_id:'12345678',goods_name:'Dickies 灰色翻领上衣',min_price:60},q,when,true);
 const r={keyword:q,details:{},image_only:true,clothing:cloth,offers:[row]};
 const picks=shop.choices(r,[{id:row.id,similarity:.97,colorMatch:'conflict'}]);
 assert.equal(picks.deal,null);assert.equal(picks.nearest_id,undefined)
});
test('visual match gates discounts by color, series, generation and details',()=>{
 const input='头戴式耳机';
 const make=(n,name,price)=>shop.normalize('jd',{goods_id:String(10000000+n),goods_name:name,min_price:price},input,when,true);
 const items=[make(1,'Apple AirPods Max 2 头戴式耳机 黑色',1999),make(2,'Apple AirPods Max 2 黑色 头戴耳机',1899),
 make(3,'Apple AirPods Max 2 白色 头戴式耳机',999),make(4,'Apple AirPods Max 头戴式耳机 黑色',799),make(5,'耳机支架 头戴式耳机 黑色',19),make(6,'Apple AirPods Max 2 头戴式耳机 黑色',69)];
 const r={keyword:input,specification:'',tone:-1,details:{},image_only:true,offers:items};
 const hits=items.map((o,i)=>({id:o.id,similarity:[.94,.90,.99,.86,.98,.87][i],colorMatch:shop.colorMatch(-1,i===2?1:i===5?0:-1,o)}));
 assert.equal(items[4].match,'excluded');
 assert.equal(shop.colorMatch(-1,-1,items[2]),'conflict');
 assert.equal(shop.colorMatch(-1,0,items[0]),'unknown');
 const result=shop.choices(r,hits);
 assert.equal(result.deal.id,items[1].id);
 assert.deepEqual([...result.deal.ids],[items[1].id,items[0].id]);
 assert.equal(result.nearest_id,items[0].id);
 assert.equal(shop.choices(r,hits.map(h=>({...h,similarity:.81}))).deal,null);
 const wrong=shop.choices(r,hits.map(h=>({...h,colorMatch:'conflict'})));
 assert.equal(wrong.deal,null);assert.equal(wrong.nearest_id,undefined);
 const generic=make(8,'头戴式无线耳机',9);
 assert.equal(shop.choices({...r,offers:[generic]},[{id:generic.id,similarity:.98,colorMatch:'match'}]).deal,null)
});
test('exclude stands, replacement cups and mixed variants from direct matches',()=>{
 for(const s of ['头戴式耳机支架','适用苹果头戴式耳机替换耳垫','头戴式蓝牙耳机耳机罩','耳机挂架 头戴式'])assert.equal(shop.check('头戴式耳机',s).match,'excluded');
 assert.notEqual(shop.check('苹果 AirPods Max 2 头戴式耳机','Apple AirPods Max 头戴式耳机').match,'probable')
});
test('model codes and independent store naming',()=>{
 assert.equal(shop.models('Dickies 货号 dku263mksd82')[0],'DKU263MKSD82');
 assert.equal(shop.check('罗技 G304 鼠标','Logitech G304 无线游戏鼠标').match,'probable');
 assert.equal(shop.check('罗技 G304 鼠标','罗技 G305 无线鼠标').match,'similar');
 assert.equal(shop.check('罗技 G304 鼠标','罗技 G304 鼠标垫').match,'excluded');
 assert.equal(shop.check('罗技 G304 鼠标','罗技 G304 二手鼠标').match,'excluded');
 assert.equal(shop.check('头戴式耳机','头戴式蓝牙耳机 适用苹果手机').match,'uncertain');
 for(const s of ['真无线耳机','颈挂耳机','入耳式蓝牙耳机','骨传导蓝牙耳机','耳机清洁服务'])assert.equal(shop.check('头戴式耳机',s).match,'excluded',s)
});
test('same unit, package and formula only',()=>{
 assert.equal(shop.check(milk,'伊利 金典纯牛奶 250毫升*12盒').match,'probable');
 for(const v of ['250ml*10盒','250ml/200ml*12盒','250ml*12盒 买一送一','250ml*12盒 清仓处理','有机 250ml*12盒','250ml*12盒 临期','200ml*12盒'])
  assert.notEqual(shop.check(milk,'伊利金典纯牛奶 '+v).match,'probable',v);
 assert.equal(shop.check('Dickies DKU263MKSD82 毛衣 浅灰色 M码','班尼路 毛衣 浅灰色 M码').match,'similar');
 assert.notEqual(shop.check('Dickies DKU263MKSD82 毛衣','Dickies DKU263MKSD82 毛衣').match,'probable')
});
test('legitimate coupon amount comes from source and is attached to this product',()=>{
 const o=shop.normalize('tb',valid,milk,when);
 assert.equal(o.reference_price,39);assert.equal(o.coupon_url,valid.itemurl);assert.equal(o.url,valid.itemurl);
 assert.equal(o.price_stage,'coupon');assert.equal(o.verified,false);assert.ok(!o.brand_proof);
 const stacked=shop.normalize('tb',{...valid,coupon_price:31},milk,when);
 assert.equal(stacked.reference_price,31);assert.match(stacked.coupon_caption,/叠加/);
 for(const bad of [{has_coupon:false},{coupon_price:79},{coupon_end_time:1},{coupon_start_time:Date.now()+800000},{min_quantity:3},{coupon_threshold:51},{coupon_desc:'限新客'},{coupon_desc:'满2件可用'},{coupon_desc:'满50减5'},{itemurl:valid.itemurl.replace('123456789','123456788')},{itemurl:valid.itemurl+'&url=x'},{itemurl:'https://s.taobao.com/search?q=x'}]){
  const x=shop.normalize('tb',{...valid,...bad},milk,when);assert.equal(x.reference_price,49);assert.ok(!x.coupon_url)
 }
});
test('merchant links are HTTPS, exact site or subdomain, no redirects',()=>{
 assert.equal(shop.urlFor('jd','https://item.jd.com/123456.html'),'https://item.jd.com/123456.html');
 for(const u of ['https://jd.com.invalid/item','https://jd.com@other.example/','http://jd.com/p','javascript:void(0)','https://a.jd.com/?redirect=x'])assert.equal(shop.urlFor('jd',u),'');
 const o=shop.normalize('dy',{...valid,itemurl:'',item_url:''},milk,when);assert.equal(o.link_kind,'search');assert.equal(o.price_stage,'search_card')
});
test('no fake price winner from picture alone, no authorization inferred from store name',()=>{
 const row=shop.normalize('tb',{...valid,mall_name:'品牌官方旗舰店'},milk,when,true);
 const r={keyword:milk,specification:'',details:shop.specs(milk),image_only:true,offers:[row]};
 assert.equal(shop.choices(r).deal,null);
 assert.equal(shop.choices(r,[{id:row.id,similarity:.91}]).deal.scope,'visual');
 assert.equal(shop.choices(r).authorized_ids.length,0)
});
test('do not rank an irrelevant cheap accessory, unpriced direct links or different capacity as the winner',()=>{
 const rows=[valid,{...valid,goods_id:'123456790',goods_name:'伊利金典纯牛奶 250mL*6盒',min_price:18,has_coupon:false},{...valid,goods_id:'123456791',goods_name:'临期 '+milk,min_price:15,has_coupon:false}];
 const items=rows.map(o=>shop.normalize('tb',o,milk,when));
 const r={keyword:milk,specification:'',details:shop.specs(milk),offers:items};
 const pick=shop.choices(r);
 assert.equal(pick.deal.id,items[0].id);assert.equal(pick.deal.count,1)
});
test('OCR reads final payment, omits contact details and ignores ambiguous amounts',()=>{
 const rows=['订单详情','收件人 王先生 13800000000','伊利金典纯牛奶','250mL × 12盒','商品原价','¥59.00','已优惠','-¥10.10','实付款¥48.90'].map((text,i)=>({x:.32,y:.08*i,b:.08*i+.032,r:.78,score:1,text}));
 const o=engine.orderData(rows);assert.equal(o.price.amount,48.9);assert.equal(o.specification,'250mL × 12盒');assert.equal(o.query,'伊利金典纯牛奶');
 assert.equal(engine.priceOf([{text:'商品 ¥39'},{text:'其他 ¥29'}]),null);
 assert.equal(engine.priceOf([{text:'¥159-209'}]),null)
});
test('compact lookup request, durable source view and assistant reference',async()=>{
 const requests=[];ctx.fetch=async(path,init)=>{
  requests.push([path,JSON.parse(init.body).q]);
  const platforms=Object.fromEntries(Object.keys(shop.shops).map(k=>[k,{items:k==='tb'?[valid]:[],status:'未搜到'}]));
  return Response.json({time:Date.now(),platforms})
 };
 const r=await engine.api('compare',{keyword:'伊利金典纯牛奶',specification:'250ml×12盒'});
 assert.equal(requests.length,r.queries.length);assert.equal(requests[0][1],r.keyword);
 assert.equal((await engine.api('ask',{question:'最低价链接',session:r.session})).direct_id,r.offers[0].id);
 assert.equal((await engine.api('ask',{question:'授权店',session:r.session})).ids.length,0)
});
test('bundled site serves all resources and rejects sensitive requests before external lookup',async()=>{
 const request=(path,opts)=>handler(new Request('https://price.example'+path,opts));
 for(const p of ['/','/shop.js','/engine.js','/app.js','/styles.css','/assets/qrcode.js','/vision.js','/sw.js','/manifest.webmanifest','/labels.json'])assert.ok(read(p==='/'?'index.html':p.slice(1)).length>10);
 assert.equal((await request('/models/unknown.onnx')).status,404);
 assert.equal((await request('/photo?src=https://test.invalid/b.jpg')).status,400);
 const post=(q,origin='https://price.example')=>request('/api/lookup',{method:'POST',headers:{'X-Jianjia':'web-v1',Origin:origin},body:JSON.stringify({q})});
 for(const q of ['收货信息','订单号12345','13800000000','https://test.invalid','x'])assert.equal((await post(q)).status,400,q);
 assert.equal((await post('耳机','https://another.example')).status,403)
});
