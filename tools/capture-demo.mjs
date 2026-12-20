// Capture actual image retrieval results for the fixed public demo samples.
// The screenshot/demo delivery never makes these inference requests again.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const base=process.env.LOCAL_SITE||'http://127.0.0.1:48632/';
if(new URL(base).hostname!=='127.0.0.1')throw Error('Use a local test service');
const root='.netlify/demo-snapshot/';
const shelves=Object.fromEntries(['audio','apparel','office','daily'].map(k=>[k,JSON.parse(readFileSync(root+k+'.json','utf8'))]));
const empty=Object.fromEntries(['tb','jd','pdd','dy','sn','vip'].map(k=>[k,{items:[],status:'未搜到'}]));
const samples=[
 {id:'headphones',name:'深色头戴式耳机',file:'headphones.jpg',keyword:'头戴式耳机',spec:'',category:'头戴式耳机',imageOnly:true,tone:-1},
 {id:'milk',name:'伊利金典纯牛奶',file:'milk.jpg',keyword:'伊利金典纯牛奶 250ml 12盒',spec:'250ml 12盒',category:'牛奶',imageOnly:false,tone:0},
 {id:'mouse',name:'罗技 G304 无线鼠标',file:'mouse.jpg',keyword:'罗技 G304 鼠标',spec:'G304 · 淡紫色',category:'鼠标',imageOnly:false,tone:0}
];
const browser=await pw.webkit.launch({headless:true});
try {
 const requested=process.env.SAMPLE;
 const selected=requested?samples.filter(s=>s.id===requested):samples;
 if(!selected.length)throw Error('Unknown demo sample');
 const snapshotPath=root+'captured-results.json';
 const snapshots=requested&&existsSync(snapshotPath)?JSON.parse(readFileSync(snapshotPath,'utf8')).filter(s=>s.sample.id!==requested):[];
 for(const sample of selected){
  const ctx=await browser.newContext({...pw.devices['iPhone 14'],locale:'zh-CN',serviceWorkers:'block'});
  const p=await ctx.newPage();
  await p.addInitScript(()=>{
   Object.defineProperty(globalThis,'WebAssembly',{value:undefined});
   Object.defineProperty(globalThis,'BigInt64Array',{value:undefined})
  });
  p.on('response',async r=>{if(/\/api\/(?:category|vision)$/.test(r.url())&&r.request().method()==='POST'){
   console.log(new URL(r.url()).pathname,r.status(),r.status()>=400?(await r.text().catch(()=>'' )).slice(0,120):'')
  }});
  await ctx.route('**/api/shelf?**',r=>{
   const key=new URL(r.request().url()).searchParams.get('group');
   return shelves[key]?r.fulfill({json:shelves[key]}):r.fulfill({status:404})
  });
  await ctx.route('**/api/lookup',r=>{
   const q=r.request().postDataJSON().q;
   const data=Object.values(shelves).find(s=>s.batches[q])?.batches[q];
   return r.fulfill({json:data||{time:Date.now(),platforms:empty}})
  });
  await ctx.route('**/photo?**',r=>r.fulfill({status:404}));
  // Instrument the already-existing app API before it loads. Use the normal
  // photo-picker UI and preserve the actual model result. Milk package size
  // and mouse model are manually checked against the public source images.
  const instrumented=readFileSync('public/engine.js','utf8')+`
  ;(function(){
   const actual=JJEngine.api;
   window.__demoCapture={};
   JJEngine.api=async function(path,...args){
    const result=await actual(path,...args);
    if(path==='online-identify'){
     window.__demoCapture.info={query:result.query,category:result.category,review:result.review_required};
     if(${!sample.imageOnly}){
      return {...result,query:${JSON.stringify(sample.keyword)},specification:${JSON.stringify(sample.spec)},category:${JSON.stringify(sample.category)},appearance_only:false,review_required:false,unrecognized:false,hasOrder:false,cards:[],warnings:[]}
     }
    }
    if(path==='compare')window.__demoCapture.report=result;
    if(path==='visual')window.__demoCapture.visual={...result,previews:[]};
    return result
   }
  })();`;
  await ctx.route('**/engine.js',r=>r.fulfill({contentType:'text/javascript; charset=utf-8',body:instrumented}));
  await p.goto(base,{waitUntil:'load'});
  await p.locator('#input-photo').setInputFiles('docs/demo/photos/'+sample.file);
  await p.locator('[data-act=image-online]').click();
  await p.waitForFunction(()=>window.__demoCapture?.visual||document.querySelector('dialog[open] [data-act=image-option]'),null,{timeout:85000});
  if(await p.locator('dialog[open] [data-act=image-option]').count()){
   const choice=p.locator('dialog[open] [data-act=image-option][data-id="'+sample.category+'"]');
   if(!await choice.count())throw Error('Sample category needs review');
   await choice.click()
  }
  await p.waitForFunction(()=>window.__demoCapture?.visual,null,{timeout:85000});
  const snapshot=await p.evaluate(()=>window.__demoCapture);
  console.log(sample.id,JSON.stringify({info:snapshot.info,ranked:snapshot.visual.ranked.length,original:snapshot.visual.original_count,similar:snapshot.visual.similar_count,deal:snapshot.visual.deal,platforms:snapshot.report.platforms.filter(x=>x.count).map(x=>[x.platform,x.count])}));
  snapshots.push({sample,...snapshot});
  await ctx.close()
 }
 writeFileSync(snapshotPath,JSON.stringify(snapshots))
}finally{await browser.close()}
