// Empty WebKit profile per run, public test asset only. Never post local visitor photos.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sample=process.env.SAMPLE;
const tests={mouse:['office','鼠标'],shirt:['apparel','翻领衬衫'],audio:['audio','头戴式耳机']};
function sampleFile(){
 if(!sample)return 'public/assets/headphone.jpg';
 const [group,q]=tests[sample];
 const db=JSON.parse(readFileSync('.netlify/data/'+group+'.json'));
 const row=Object.values(db.batches[q].platforms).flatMap(g=>g.items).find(o=>db.images[o.goods_image]?.preview);
 console.log('Test public thumbnail',row.goods_name.slice(0,30));
 return {name:'sample.jpg',mimeType:'image/jpeg',buffer:Buffer.from(db.images[row.goods_image].preview,'base64')}
}
const file=sampleFile();
import {performance} from 'node:perf_hooks';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const browser=await pw.webkit.launch({headless:true});
try{
 const ctx=await browser.newContext({...pw.devices['iPhone 14'],locale:'zh-CN'});
 const p=await ctx.newPage();
 await p.addInitScript(()=>{Object.defineProperty(globalThis,'WebAssembly',{value:undefined});Object.defineProperty(globalThis,'BigInt64Array',{value:undefined})});
 let uploads=0,start=performance.now();
 const trace=[],opened=start,services=[];
 p.on('request',r=>{
  if(/\/api\/(vision|category)\b/.test(r.url())&&r.method()==='POST')uploads++;
  if(r.url().includes('/api/'))trace.push([new URL(r.url()).pathname+new URL(r.url()).search,Math.round(performance.now()-opened)])
 });
 p.on('response',r=>{if(r.request().method()==='POST'&&/\/api\/(category|vision)$/.test(r.url()))services.push({name:new URL(r.url()).pathname,status:r.status(),time:r.headers()['server-timing']})});
 p.on('requestfinished',r=>{
  if(r.url().includes('/api/'))trace.push(['end '+new URL(r.url()).pathname,Math.round(performance.now()-opened)]);
  if(/\/api\/(vision|category)\b/.test(r.url()))r.response().then(res=>console.log(new URL(r.url()).pathname,r.method(),res?.status(),res?.headers()['server-timing']))
 });
 p.on('requestfailed',r=>console.log('failed',new URL(r.url()).pathname,r.failure()?.errorText?.slice(0,65)));
 p.on('pageerror',err=>console.error(err.message.slice(0,120)));
 const nav=await p.goto(process.env.CHECK_URL||'http://127.0.0.1:48629/',{waitUntil:'domcontentloaded',timeout:45000});
 assert.ok(nav?.ok(),'首页 HTTP '+nav?.status());
 start=performance.now();
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.locator('[data-act=pick]').first().click()]);
 const selected=performance.now();
 await picker.setFiles(file);
 const button=p.locator('[data-act=image-online]');
 await button.waitFor({timeout:8000});
 assert.equal(uploads,0);
 const confirm=performance.now();
 await button.click();
 await p.waitForFunction(()=>document.querySelector('#visual-zone')&&!document.querySelector('#visual-zone .spin')||/暂未完成|确认商品信息|图里是哪件商品|没看清商品/.test(document.querySelector('dialog[open]')?.innerText||''),null,{timeout:100000});
 const done=performance.now();
 const content=await p.locator('body').innerText();
 console.log(JSON.stringify({fromNavigation:Math.round(done-opened),fromPicker:Math.round(done-start),fromSelection:Math.round(done-selected),fromConsent:Math.round(done-confirm),uploads,trace,result:content.slice(0,165)}));
 if(process.env.REPORT_SCREEN)await p.screenshot({path:process.env.REPORT_SCREEN,scale:'css'});
 assert.ok(services.some(s=>s.name==='/api/category'&&s.status===200),'在线品类核验没有成功');
 assert.ok(services.some(s=>s.name==='/api/vision'&&s.status===200),'在线图片比对没有成功');
 if(sample)assert.ok(content.includes(tests[sample][1]),'未识别预期类别');
 else {assert.match(content,/头戴式耳机/);assert.match(content,/深色/)}
 assert.ok(await p.locator('#visual-zone').count());
 assert.match(content,/主图比对\s*[1-9]\d* 张/);
 assert.doesNotMatch(content,/这次查询已超过|报价已超过|重试图搜/);
 if(done-selected>3000){console.error('超过 3000 ms');process.exitCode=2}
}finally{await browser.close()}
