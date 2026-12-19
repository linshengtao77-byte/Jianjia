// Regression check for browsers without OffscreenCanvas. Start server.mjs first.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const base=process.env.CHECK_URL||'http://127.0.0.1:48629/';
const browser=await pw.webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({...pw.devices['iPhone 14'],locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage();
 let fail=true;
 await ctx.route('**/*.onnx',r=>fail?r.fulfill({status:503,body:'interrupted'}):r.continue());
 await ctx.route('**/api/shelf**',r=>r.fulfill({status:404,body:''}));
 await ctx.route('**/api/lookup',async route=>{
  const req=route.request();
  const {q}=req.postDataJSON();
  assert.ok(req.postData().length<500&&['头戴式耳机','头戴式耳机 黑色','Apple AirPods Max'].includes(q),q);
  await route.fulfill({json:{time:Date.now(),platforms:{}}})
 });
 await p.goto(base);
 await p.locator('#input-photo').setInputFiles(fileURLToPath(new URL('./public/assets/headphone.jpg',import.meta.url)));
 await p.locator('[data-act="image-retry"]').click();
 await p.locator('[data-act="image-online"]').filter({hasText:'在线识图并比价'}).waitFor({timeout:20000});
 fail=false;
 const pending=p.waitForRequest(r=>r.url().endsWith('/api/lookup')&&r.postDataJSON().q==='头戴式耳机 黑色',{timeout:90000});
 await p.locator('[data-act="image-retry"]').click();
 const lookup=await pending;
 assert.match(lookup.postDataJSON().q,/头戴式耳机/);
 assert.equal(await p.evaluate(()=>typeof window.JJPageVision),'function');
 console.log('WebKit recovered the same photo and recognized headphones.');
}finally{await browser.close()}
