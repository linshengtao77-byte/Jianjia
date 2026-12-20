// Test the interview demo on a temporary local HTTP server, including uploads.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
const root=resolve('docs'),types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf'};
const server=createServer((req,res)=>{
 try{
  const parsed=new URL(req.url,'http://127.0.0.1'),rel=decodeURIComponent(parsed.pathname).replace(/^\/+/,''),file=resolve(root,rel.endsWith('/')?rel+'index.html':rel);
  if(!file.startsWith(root+requireSeparator())||!existsSync(file))return res.writeHead(404).end();
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
  res.end(readFileSync(file))
 }catch{res.writeHead(400).end()}
});
function requireSeparator(){return process.platform==='win32'?'\\':'/'}
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base=process.env.OFFLINE?pathToFileURL(resolve(root,'demo/offline.html')).href:process.env.CHECK_URL||'http://127.0.0.1:'+server.address().port+'/demo/';
const browser=await pw.webkit.launch({headless:true});
try{
 const p=await browser.newPage({viewport:process.env.DESKTOP?{width:1366,height:768}:{width:390,height:844},locale:'zh-CN',reducedMotion:process.env.REDUCED?'reduce':'no-preference'});
 const errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith(new URL(base).origin)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())});
 await p.goto(base,{waitUntil:'load'});
 assert.equal(await p.locator('#home img, [data-sample]').count(),0);
 if(process.env.HOME_SCREENSHOT)await p.screenshot({path:process.env.HOME_SCREENSHOT,scale:'css'});
 const timings={};
 async function upload(id){
  await p.evaluate(()=>document.addEventListener('change',()=>{window.selectedAt=performance.now()},{once:true,capture:true}));
  await p.locator('#photo').setInputFiles('docs/demo/photos/'+id+'.jpg');
  await p.locator('#scan-dialog[open]').waitFor({state:'visible'});
  await p.locator('#scan-photo').evaluate(img=>img.decode());
  assert.equal(await p.locator('.scan-image').evaluate(el=>getComputedStyle(el,'::after').animationName),process.env.REDUCED?'none':'scan');
  if(id==='milk'&&process.env.SCAN_SCREENSHOT)await p.screenshot({path:process.env.SCAN_SCREENSHOT,scale:'css'});
  await p.waitForFunction(()=>!document.querySelector('#result').hidden && document.querySelectorAll('[data-offer]').length>0);
  assert.equal(await p.locator('#scan-dialog[open]').count(),0);
  assert.equal(await p.locator('#scan-photo').getAttribute('src'),null);
  timings[id]=await p.evaluate(()=>Math.round(performance.now()-window.selectedAt));
  assert.ok(timings[id]>=1950&&timings[id]<2500,JSON.stringify(timings));
 }
 await upload('milk');
 assert.match(await p.locator('#product').innerText(),/伊利金典纯牛奶/);
 assert.equal(await p.locator('#original-count').innerText(),'3');
 const first=await p.locator('[data-offer]').evaluateAll(x=>x.map(e=>e.dataset.offer));

 await p.locator('#similar-tab').click();
 assert.equal(await p.locator('#similar-count').innerText(),'4');
 assert.ok((await p.locator('[data-offer]').evaluateAll(x=>x.map(e=>e.dataset.offer))).every(id=>!first.includes(id)));
 await p.locator('#assistant').click();await p.locator('[data-question="0"]').click();
 assert.match(await p.locator('#answer').innerText(),/44.9/);
 await p.locator('#dialog-close').click();
 await p.locator('#go-home').click();
 await upload('headphones');
 await p.locator('#result-heading').waitFor({state:'visible'});
 assert.match(await p.locator('#product').innerText(),/深色头戴式耳机/);
 assert.equal(await p.locator('#original-count').innerText(),'2');
 await p.locator('#go-home').click();
 await upload('mouse');
 assert.match(await p.locator('#product').innerText(),/G304/);
 assert.equal(await p.locator('#original-count').innerText(),'1');
 assert.equal(await p.locator('#similar-count').innerText(),'3');
 await p.locator('#go-home').click();
 const converted=await p.evaluate(async src=>{
  const image=new Image();image.src=src;await image.decode();
  const c=document.createElement('canvas');c.width=275;c.height=275;c.getContext('2d').drawImage(image,0,0,275,275);
  return c.toDataURL('image/jpeg',.8).split(',')[1]
 },'data:image/jpeg;base64,'+readFileSync('docs/demo/photos/milk.jpg').toString('base64'));
 await p.locator('#photo').setInputFiles({name:'resized.jpg',mimeType:'image/jpeg',buffer:Buffer.from(converted,'base64')});
 await p.locator('#result-heading').waitFor({state:'visible'});
 assert.match(await p.locator('#product').innerText(),/伊利金典纯牛奶/);
 await p.locator('#go-home').click();
 await p.locator('#photo').setInputFiles('docs/demo/photos/mouse.jpg');
 await p.locator('#scan-cancel').click();
 await p.waitForTimeout(2100);
 assert.equal(await p.locator('#scan-dialog[open]').count(),0);
 assert.equal(await p.locator('#result').isVisible(),false);
 const blank=await p.evaluate(()=>{
  const c=document.createElement('canvas');c.width=64;c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL('image/png').split(',')[1]
 });
 await p.locator('#photo').setInputFiles({name:'blank.png',mimeType:'image/png',buffer:Buffer.from(blank,'base64')});
 await p.waitForFunction(()=>document.querySelector('#upload-status').innerText.includes('尚未匹配'));
 assert.equal(await p.locator('#result').isVisible(),false);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(errors.length,0);
 assert.equal(external.length,0,'demo must not contact an external model or quote API');
 console.log(JSON.stringify({timings,original:first.length,similar:4,exactUpload:true,resizedUpload:true,unknownRejected:true,externalRequests:external.length,errors}))
}finally{await browser.close();server.close()}
