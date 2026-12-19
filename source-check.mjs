// End-to-end test for original-photo and adjusted-view search results.
// Only the built-in public demo image is submitted.
import {createRequire} from 'node:module';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const base=process.env.CHECK_URL||'http://127.0.0.1:48631/';
const browser=await pw.webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({...pw.devices['iPhone 14'],...(process.env.PORTFOLIO_DIR?{viewport:{width:390,height:844}}:{}),locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await ctx.newPage();
 const faults=[],uploads=[];
 p.on('pageerror',e=>faults.push(e.message));
 p.on('request',r=>{
  if(r.method()==='POST'&&/\/api\/(category|vision)$/.test(r.url()))uploads.push(new URL(r.url()).pathname)
 });
 await p.addInitScript(()=>{Object.defineProperty(globalThis,'WebAssembly',{value:undefined});Object.defineProperty(globalThis,'BigInt64Array',{value:undefined})});
 if(new URL(base).hostname==='127.0.0.1'){
  await ctx.route('**/api/shelf?**',async route=>{
   const id=new URL(route.request().url()).searchParams.get('group');
   const path=join('.netlify/verification',id+'.json');
   if(existsSync(path)){
    const g=JSON.parse(readFileSync(path,'utf8'));
    const now=Date.now();
    for(const batch of Object.values(g.batches))batch.time=now;
    return route.fulfill({json:g})
   }
   return route.fulfill({status:404})
  });
  const empty=Object.fromEntries(['tb','jd','dy','pdd','sn','vip'].map(k=>[k,{items:[],status:'未搜到'}]));
  await ctx.route('**/api/lookup',r=>r.fulfill({json:{time:Date.now(),platforms:empty}}));
  await ctx.route('**/photo?**',r=>r.fulfill({status:404}))
 }
 await p.goto(base,{waitUntil:'domcontentloaded',timeout:45000});
 await p.locator('#input-photo').setInputFiles('public/assets/headphone.jpg');
 await p.locator('[data-act=image-online]').click();
 const src=p.locator('.source-tabs');
 await src.waitFor({timeout:100000});
 await p.waitForFunction(()=>document.querySelector('#visual-zone')&&!document.querySelector('#visual-zone .spin')&&document.querySelector('.source-tabs .source-tab b')?.textContent!=='…',null,{timeout:100000});
 const tab=n=>src.locator('[data-id="'+n+'"]');
 assert.equal(await tab(0).getAttribute('aria-pressed'),'true');
 assert.match(await tab(0).innerText(),/原图比价/);
 assert.match(await tab(1).innerText(),/找相似/);
 assert.match(await p.locator('#visual-zone').innerText(),/原始商品图/);
 const count=async n=>Number(await tab(n).locator('b').innerText());
 async function ids(){
  const more=p.locator('.tabpane > [data-act=more]');
  if(await more.count())await more.click();
  return p.locator('.tabpane > .twrap').evaluateAll(rows=>rows.map(x=>x.dataset.row))
 }
 const original=await ids(),firstCount=await count(0);
 assert.equal(original.length,firstCount);
 async function capture(directory,file){
  if(!directory)return;
  await p.evaluate(()=>{document.activeElement?.blur();const screen=document.querySelector('.screen');if(screen)screen.scrollTop=0});
  await p.screenshot({path:join(directory,file),scale:'css'})
 }
 await capture(process.env.REPORT_DIR,'原图比价.png');
 await capture(process.env.PORTFOLIO_DIR,'mobile-results.png');
 const before=uploads.length;
 await tab(1).click();
 assert.equal(await tab(1).getAttribute('aria-pressed'),'true');
 assert.match(await p.locator('#visual-zone').innerText(),/旋转、倾斜/);
 const similar=await ids(),secondCount=await count(1);
 assert.equal(similar.length,secondCount);
 assert.ok(!similar.some(id=>original.includes(id)),'one listing must not appear in both source groups');
 const gallery=p.locator('#visual-zone [data-act=gallery]');
 if(secondCount&&await gallery.count()){
  await gallery.click();
  const dialog=p.locator('dialog[open]');
  const advertised=await dialog.locator('.gallery-tile [data-act=offer]').evaluateAll(rows=>rows.map(x=>x.dataset.id));
  assert.ok(advertised.length&&advertised.every(id=>similar.includes(id)));
  assert.ok(!advertised.some(id=>original.includes(id)));
  await dialog.locator('[data-act=close]').first().click()
 }
 await capture(process.env.REPORT_DIR,'找相似.png');
 await capture(process.env.PORTFOLIO_DIR,'mobile-similar.png');
 await tab(0).click();
 assert.equal(await tab(0).getAttribute('aria-pressed'),'true');
 assert.deepEqual(await ids(),original);
 assert.equal(uploads.length,before,'switching tabs must reuse image features');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(process.env.PORTFOLIO_DIR){
  await p.locator('[data-act=correct-kind]').first().click();
  await p.locator('dialog[open] [data-act=image-option]').first().waitFor();
  await capture(process.env.PORTFOLIO_DIR,'mobile-confirm.png')
 }
 assert.equal(faults.length,0);
 console.log(JSON.stringify({original:firstCount,similar:secondCount,uploads,errors:faults,overlap:0}));
}finally{await browser.close()}
