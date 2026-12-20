// Produce the public, curated interview snapshot from the actual captured run.
// This script only exports selected public listings and thumbnails.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
const root='.netlify/demo-snapshot/';
const captured=JSON.parse(readFileSync(root+'captured-results.json','utf8'));
const shelves=['audio','apparel','office','daily'].map(k=>JSON.parse(readFileSync(root+k+'.json','utf8')));
const images=Object.assign({},...shelves.map(g=>g.images));
// Store a small colour signature so matching a resized upload also works offline.
function referencePixels(file){
 const {width,height,data}=jpeg.decode(file,{useTArray:true});
 const rgb=Buffer.alloc(16*16*3);
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){
  const sums=[0,0,0];let count=0;
  for(let row=Math.floor(y*height/16);row<Math.floor((y+1)*height/16);row++){
   for(let col=Math.floor(x*width/16);col<Math.floor((x+1)*width/16);col++){
    const i=4*(row*width+col);
    for(let c=0;c<3;c++)sums[c]+=data[i+c];
    count++;
   }
  }
  for(let c=0;c<3;c++)rgb[3*(y*16+x)+c]=Math.round(sums[c]/count);
 }
 return rgb.toString('base64')
}
const out=[];
for(const {sample,info,report,visual} of captured){
 const byId=new Map(report.offers.map(o=>[o.id,o]));
 const all=visual.ranked.map(h=>({h,o:byId.get(h.id)})).filter(({o})=>o);
 let direct=all.filter(({h})=>h.source==='original');
 let similar=all.filter(({h})=>h.source==='similar');
 if(sample.id==='milk'){
  // This fixed photo has an ordinary, full-fat 250 ml x 12 package.
  // Preserve only candidates with brand, capacity and package evidence.
  // Low-carbon, organic, low-fat and other variants are not claimed as the
  // exact same product, even when the automatic ranker included them.
  const group=new Set(visual.deal?.ids||[]);
  direct=direct.filter(({o})=>group.has(o.id)&&/伊利金典纯牛奶/.test(o.title)&&
   !/低碳|低脂|脱脂|有机|娟姗|梦幻盖|无乳糖/.test(o.title));
  const alternatives=[/高钙低脂/,/200ml\*12盒/i,/有机纯牛奶250ml\*12盒/i,/蒙牛.*纯牛奶/];
  similar=alternatives.map(re=>similar.find(({o})=>re.test(o.title))).filter(Boolean);
 }
 if(sample.id==='mouse'){
  direct=direct.filter(({o})=>o.id==='vip-izo1hl');
  const seenTitles=new Set();
  similar=similar.filter(({o})=>{
   if(seenTitles.has(o.title))return false;
   seenTitles.add(o.title);return true
  })
 }
 direct.sort((a,b)=>a.o.reference_price-b.o.reference_price);
 assert.ok(direct.length,'missing original group');
 assert.ok(similar.length,'missing adjusted-view group');
 assert.ok(!similar.some(({o})=>direct.some(({o:x})=>x.id===o.id)));
 const pack=(entries,source)=>entries.map(({h,o})=>{
  const url=o.coupon_url||o.url;
  const u=new URL(url);
  assert.equal(u.protocol,'https:');
  const pic=images[o.image];
  assert.ok(pic?.preview,'missing listing preview');
  return {
   id:o.id,title:o.title,platform:o.platform_name,seller:o.seller||'',price:o.reference_price,
   priceStage:o.price_stage,linkKind:o.link_kind,url,
   score:h.similarity,source,colorMatch:h.colorMatch,match:o.match,
   reasons:o.reasons||[],time:o.collected_at,
   details:o.details||{},thumbnail:'data:image/jpeg;base64,'+pic.preview
  }
 });
 const photo=readFileSync('docs/demo/photos/'+sample.file);
 out.push({
  id:sample.id,name:sample.name,file:sample.file,keyword:sample.keyword,category:sample.category||info.category,
  specification:sample.spec,photoHash:createHash('sha256').update(photo).digest('hex'),referencePixels:referencePixels(photo),
  capturedAt:new Date().toISOString(),quoteTime:new Date(Math.min(...[...direct,...similar].map(({o})=>Date.parse(o.collected_at)))).toISOString(),scored:visual.scored,
  original:pack(direct,'original'),similar:pack(similar,'similar'),
  verifiedPackage:sample.id==='milk'
 });
 console.log(sample.id,'original',direct.length,'similar',similar.length);
}
const dir='docs/demo';
mkdirSync(dir,{recursive:true});
writeFileSync(dir+'/demo-data.js','const DEMO_DATA = '+JSON.stringify(out)+';\n');
