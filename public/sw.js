/* Cache the shell, never a user image, API response, or merchant page. */
const CACHE='jianjia-shell-independent-14';
const MODELS='jianjia-vision-v1';
const assets=['./','./index.html','./app.js','./shop.js','./engine.js','./vision.js','./category.js','./categories.json','./labels.json','./families.json','./markets.json','./assets/qrcode.js','./styles.css','./manifest.webmanifest','./assets/jianjia.svg',
 './assets/icon-192.png','./assets/icon-512.png','./assets/icon-180.png','./assets/InstrumentSans-Bold.ttf',
 './assets/InstrumentSans-Regular.ttf','./assets/headphone.jpg'];
const paths = new Set(assets.map(x=>new URL(x,self.registration.scope).pathname));
// Pass an OS share to the new window once. Never write it to caches or IndexedDB.
const shareURL=new URL('./share-image',self.registration.scope);
const pending=new Map();
const maxBytes=18*1024*1024;
const redirect=key=>Response.redirect(new URL('./#share='+key,self.registration.scope),303);
async function receiveShare(request,finish){
 let waiting=false;
 try{
  if(!/^multipart\/form-data\b/i.test(request.headers.get('content-type')||''))return redirect('invalid');
  if(Number(request.headers.get('content-length'))>maxBytes+65536)return redirect('size');
  const parts=(await request.formData()).getAll('photo');
  if(parts.length>1)return redirect('many');
  const photo=parts[0];
  if(!(photo instanceof File)||!photo.size)return redirect('invalid');
  if(photo.size>maxBytes)return redirect('size');
  const key=crypto.randomUUID();
  if(pending.size>=2)pending.values().next().value.release();
  const release=()=>{clearTimeout(timer);pending.delete(key);finish()};
  const timer=setTimeout(release,45000);
  pending.set(key,{photo,release});
  waiting=true;
  return redirect(key)
 }catch{return redirect('invalid')}
 finally{if(!waiting)finish()}
}
self.addEventListener('message',e=>{
 if(e.data?.type!=='claim-photo'||!e.ports[0]||e.origin!==self.location.origin)return;
 const item=pending.get(e.data.key);
 try{e.ports[0].postMessage(item?.photo||null)}
 finally{item?.release();e.ports[0].close()}
});
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(assets.map(u=>new Request(u,{cache:'reload'})));
 await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys()) if(key.startsWith('jianjia-shell-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method==='POST'&&u.origin===shareURL.origin&&u.pathname===shareURL.pathname){
  // Keep the worker alive only until the receiving window claims the image.
  let finish;
  const handoff=new Promise(resolve=>{finish=resolve});
  e.respondWith(receiveShare(req,finish));
  e.waitUntil(handoff);
  return
 }
 if(req.method!=='GET'||u.origin!==self.location.origin)return;
 if(/^\/models\/(?:category\.onnx|tiny\.onnx|det\.onnx|rec\.onnx|ort\.wasm\.min\.js|ort-wasm-simd-threaded\.(?:mjs|wasm))$/.test(u.pathname)){
  // Return the network stream immediately so a cold cache cannot hide download progress.
  let writing;
  const stream=(async()=>{
   const c=await caches.open(MODELS).catch(()=>null),prev=c&&req.cache!=='reload'&&await c.match(u.pathname).catch(()=>null);
   if(prev)return prev;
   const value=await fetch(req);
   if(c&&value.status===200&&value.type==='basic'&&!value.redirected&&!(value.headers.get('Content-Type')||'').includes('text/html')){
    try{writing=c.put(u.pathname,value.clone()).catch(()=>{})}catch{}
   }
   return value
  })();
  e.respondWith(stream);
  e.waitUntil(stream.then(()=>writing,()=>{}));
  return
 }
 if(!paths.has(u.pathname))return;
 e.respondWith((async()=>{
  const cache=await caches.open(CACHE).catch(()=>null);
  if(cache&&/\/(?:labels|families|markets|categories)\.json$/.test(u.pathname)){
   const prior=await cache.match(u.pathname).catch(()=>null);if(prior)return prior
  }
  try{
   const res=await fetch(req);
   if(cache&&res.ok&&res.type==='basic'&&!res.redirected){try{await cache.put(u.pathname,res.clone())}catch{}}
   return res
  }catch{
   return (cache&&await cache.match(u.pathname))||new Response('离线内容尚未准备好',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
  }
 })())
});
