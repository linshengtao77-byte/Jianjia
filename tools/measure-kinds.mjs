// Re-run with a local copy of the labelled evaluation images. No shopping or remote requests.
import category from '../netlify/functions/category.mjs';
import vision from '../netlify/functions/vision.mjs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const pw=createRequire(import.meta.url)(process.env.PW||'playwright');
import {createServer} from 'node:http';
const dir=process.env.DATASET||'.netlify/model-eval';
const json=file=>JSON.parse(readFileSync(join(dir,file),'utf8'));
const ads='衬衫 毛衣 针织开衫 双肩包 运动鞋 半身裙 无线耳机 头戴式耳机 鼠标 键盘 蓝牙音箱 手机壳 充电宝 电动牙刷 料理机 吸尘器 吹风机 运动水杯 煎锅 猫粮 洗衣液 防晒霜 口红 手表'.split(' ');
const rows=[];
for(const [i,label] of ads.entries()){
 if(!existsSync(join(dir,'examples',i+'.json')))continue;
 for(const [n,entry] of json('examples/'+i+'.json').entries()){
  assert.match(entry.hash,/^[a-f0-9]{64}$/);
  rows.push({set:'ads',id:i+'-'+n,label,file:join(dir,'examples',entry.hash+'.bin'),hash:entry.hash})
 }
}
if(existsSync(join(dir,'plain-truth.json')))for(const [id,label] of Object.entries(json('plain-truth.json'))){
 assert.match(id,/^\d+$/);
 rows.push({set:'plain',id,label,file:join(dir,'plain',id+'.webp')})
}
assert.ok(rows.length,'No images. See documentation for the expected local layout.');
const prior={};
for(const [set,f] of [['ads','base.json'],['plain','base-plain.json']])if(existsSync(join(dir,f)))prior[set]=json(f);
const out=[],browser=await pw.webkit.launch({headless:true});
const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><body></body>')}
  if(req.url==='/api/vision'||req.url==='/api/category'){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const response=await (req.url==='/api/vision'?vision:category)(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:Buffer.concat(chunks)}));
   res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()))
  }
  if(req.url==='/markets.json'){res.setHeader('Content-Type','application/json');return res.end('{}')}
  if(/^\/(labels|families|categories)\.json$/.test(req.url)){res.setHeader('Content-Type','application/json');return res.end(readFileSync('public'+req.url))}
  res.writeHead(404);res.end()
 }catch{res.writeHead(500);res.end()}
});
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const site='http://127.0.0.1:'+server.address().port+'/';
 const ctx=await browser.newContext({...pw.devices['iPhone 14'],locale:'zh-CN',serviceWorkers:'block'});
 const p=await ctx.newPage();
 await ctx.route('http*/**',r=>r.request().url().startsWith(site)?r.continue():r.abort());
 await p.goto(site,{waitUntil:'load'});
 for(const file of ['category.js','shop.js','vision.js','engine.js'])await p.addScriptTag({path:join('public',file)});
 await p.evaluate(()=>{
  const actual=window.JJPageVision;
  window.JJPageVision=async(...args)=>{
   const v=await actual(...args);
   window.seenDecision=v.categoryDecision;return v
  }
 });
 const digest=new Set();
 for(const {set,id,label,file,hash} of rows){
  const bytes=readFileSync(file),sha256=createHash('sha256').update(bytes).digest('hex');
  if(hash)assert.equal(sha256,hash);
  assert.ok(!digest.has(sha256),'duplicate input');digest.add(sha256);
  const result=await p.evaluate(async b64=>{
   const a=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
   const file=new Blob([a],{type:a[0]===82?'image/webp':a[0]===137?'image/png':'image/jpeg'});
   window.seenDecision=null;
   const item=await JJEngine.api('online-identify',file,new AbortController().signal);
   const d=window.seenDecision;
   if(!d)throw Error('Missing classifier response');
   return {top:d.labels.slice(0,3).map(x=>x.name),text:d.matchedText,action:item.unrecognized?'unclear':item.review_required?'ask':'auto',proposed:item.category||'',options:item.options||[]}
  },bytes.toString('base64'));
  const before=prior[set]?.[id]?.labels?.slice(0,3).map(x=>x.name);
  out.push({set,id,sha256,label,before,...result});
  if(out.length%50===0)console.log('processed',out.length);
  writeFileSync(join(dir,'evaluation.json'),JSON.stringify(out,null,1))
 }
}finally{await browser.close();server.close()}
for(const set of ['ads','plain']){
 const a=out.filter(x=>x.set===set);
 const ok=(k,n)=>a.filter(x=>x[k]?.slice(0,n).includes(x.label)).length;
 const correct=x=>x.proposed===x.label||(x.proposed==='翻领衬衫'&&x.label==='衬衫');
 const auto=a.filter(x=>x.action==='auto');
 console.log({set,total:a.length,old1:ok('before',1),old3:ok('before',3),top1:ok('top',1),top3:ok('top',3),auto:auto.length,correct:auto.filter(correct).length,ask:a.filter(x=>x.action==='ask').length,unclear:a.filter(x=>x.action==='unclear').length});
 console.log('automatic mismatches',auto.filter(x=>!correct(x)).map(x=>[x.id,x.label,x.proposed]))
}
