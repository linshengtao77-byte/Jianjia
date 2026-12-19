// Regression for the online flow. Uses only the built-in public demo photo.
// Browser permissions and the WebKit engine are managed by the tester.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const base=process.env.CHECK_URL||'http://127.0.0.1:48629/';
const browser=await pw.webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({...pw.devices['iPhone 14'],locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage();
 await p.addInitScript(()=>{Object.defineProperty(globalThis,'WebAssembly',{value:undefined});Object.defineProperty(globalThis,'BigInt64Array',{value:undefined})});
 const uploads=[],queries=[],faults=[];
 p.on('pageerror',e=>faults.push(e.message));
 p.on('request',r=>{
  if(r.method()==='POST'&&/\/api\/(category|vision)$/.test(r.url()))uploads.push(new URL(r.url()).pathname);
 });
 const empty=Object.fromEntries(['tb','jd','dy','pdd','sn','vip'].map(k=>[k,{items:[],status:'未搜到'}]));
 // Isolate the classifier from transient prices and keep the test from calling merchants.
 await ctx.route('**/api/lookup',async route=>{
  queries.push(route.request().postDataJSON().q);
  await route.fulfill({json:{time:Date.now(),platforms:empty}})
 });
 await ctx.route('**/api/shelf?**',async route=>{
  const id=new URL(route.request().url()).searchParams.get('group');
  const path=join('.netlify/verification',id+'.json');
  if(process.env.TEST_INVENTORY==='1'&&existsSync(path))return route.fulfill({path,contentType:'application/json'});
  await route.fulfill({status:404,body:''})
 });
 await ctx.route('**/photo?**',r=>r.fulfill({status:404,body:''}));
 await p.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
 await p.locator('#input-photo').setInputFiles('public/assets/headphone.jpg');
 const confirm=p.locator('[data-act="image-online"]');
 await confirm.waitFor();assert.equal(uploads.length,0);
 const started=Date.now();
 await confirm.click();
 const done=()=>p.waitForFunction(()=>document.querySelector('#visual-zone')&&!document.querySelector('#visual-zone .spin')||/暂未完成|图里是哪件商品|确认商品信息/.test(document.querySelector('dialog[open]')?.innerText||''),null,{timeout:85000});
 await done();
 const duration=Date.now()-started;
 if(process.env.REPORT_DIR)await p.screenshot({path:join(process.env.REPORT_DIR,'分类-首屏.png'),scale:'css'});
 const content=await p.locator('body').innerText();
 console.log(JSON.stringify({duration,uploads,queries,errors:faults,result:content.slice(0,118)}));
 assert.ok(!/报价已超过|这次查询已超过/.test(content));
 if(process.env.TEST_INVENTORY==='1')assert.match(content,/主图比对\s*[1-9]\d* 张/);
 assert.match(content,/头戴式耳机/);assert.match(content,/深色/);
 assert.equal(uploads.filter(u=>u==='/api/category').length,1);
 assert.equal(uploads.filter(u=>u==='/api/vision').length,1);
 const before=queries.length;
 await p.locator('[data-act=correct-kind]').first().click({timeout:5000});
 const choices=p.locator('dialog[open] [data-act=image-option]');
 assert.ok(await choices.count()>=2);
 const target=await choices.nth(1).getAttribute('data-id');
 assert.notEqual(target,'头戴式耳机');
 await p.waitForTimeout(360);
 if(process.env.REPORT_DIR)await p.screenshot({path:join(process.env.REPORT_DIR,'分类-改品类.png'),scale:'css'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(queries.length,before);
 await choices.nth(1).click();
 await p.waitForFunction(target=>!document.querySelector('dialog[open]')&&document.querySelector('.book-title')?.innerText.includes(target),target);
 assert.equal(uploads.length,2,'changing a category must reuse the existing photo features');
 assert.equal(faults.length,0);
 assert.ok(!queries.slice(before).includes('Apple AirPods Max'),'stale secondary query');
 console.log('Correction preserved the photo and did not re-upload it');
 if(new URL(base).hostname==='127.0.0.1'){
  // Exercise the browser's actual canvas and both local HTTP endpoints.
  const results=await p.evaluate(async()=>{
   const img=new Image();img.src='/assets/headphone.jpg';await img.decode();
   const out=[];
   for(const scene of ['blank','-12','12','screen','textonly']){
    const c=document.createElement('canvas');c.width=450;c.height=scene==='screen'?980:450;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
    if(scene==='screen'){
     g.fillStyle='#333';g.font='25px sans-serif';g.fillText('选购心愿单',120,65);g.drawImage(img,0,130,450,300);
     g.fillText('自营  ·  7 天无理由退货',32,562);g.fillText('限时优惠　 ¥ 699.00',32,620);
     g.fillStyle='red';g.fillRect(250,906,175,40)
    }
    if(scene==='-12'||scene==='12'){
     g.translate(225,225);g.rotate(+scene*Math.PI/180);g.drawImage(img,-200,-133,400,266)
    }
    if(scene==='textonly'){
     g.fillStyle='#222';g.font='26px sans-serif';
     for(let j=55;j<360;j+=52)g.fillText('今天的旅行计划和行程安排',20,j)
    }
    const file=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.92));
    const v=await JJEngine.api('online-identify',file,new AbortController().signal);
    out.push({scene,category:v.category,shade:v.shade,panel:v.autoPanel,unclear:v.unrecognized,review:v.review_required})
   }
   return out
  });
  for(const r of results){
   if(['blank','textonly'].includes(r.scene)){
    assert.equal(r.unclear,true,r.scene);assert.ok(!r.category&&r.review,r.scene)
   }else{
    assert.equal(r.category,'头戴式耳机',r.scene);assert.equal(r.shade,-1,r.scene);
    if(r.scene==='screen')assert.equal(r.panel,true)
   }
  }
  console.log('Angle, long screenshot, blank and text-only checks passed')
 }
}finally{await browser.close()}
