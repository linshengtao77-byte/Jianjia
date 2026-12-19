// Standalone Node 22+ host. No Netlify SDK, account token, or external dependency.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {readdirSync,readFileSync,createReadStream,statSync} from 'node:fs';
import {join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import shelf from './netlify/functions/shelf.mjs';
import onlineVision from './netlify/functions/vision.mjs';
import classify from './netlify/functions/category.mjs';
import api,{config} from './netlify/functions/catalog.mjs';
const dir=fileURLToPath(new URL('./public/',import.meta.url));
const files=new Map();
function visit(p=''){
 for(const item of readdirSync(join(dir,p),{withFileTypes:true})){
  if(item.name.startsWith('.')||item.name.startsWith('_'))continue;
  const name=p+'/'+item.name;
  if(item.isDirectory())visit(name);
  if(item.isFile())files.set(name,join(dir,name))
 }
}
visit();
const types={'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.wasm':'application/wasm','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
const policy=readFileSync(join(dir,'_headers'),'utf8').match(/Content-Security-Policy: (.*)/)[1];
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||48629);
const origin=new URL(process.env.PUBLIC_URL||'http://127.0.0.1:'+port);
const clients=new Map();
createServer(async(req,res)=>{
 try{
  if(req.headers.host!==origin.host||!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(400).end();
  const u=new URL(req.url,origin);
  if(u.origin!==origin.origin)return res.writeHead(400).end();
  if(u.pathname==='/api/shelf'||u.pathname==='/api/category'||u.pathname==='/api/vision'||config.path.includes(u.pathname)){
   const key=req.socket.remoteAddress,now=Date.now();
   let visit=clients.get(key);
   if(!visit||now>visit.until){visit={n:0,until:now+60000};if(clients.size>=4096)clients.delete(clients.keys().next().value);clients.set(key,visit)}
   if(++visit.n>180)return res.writeHead(429).end();
   const dispatch=u.pathname==='/api/category'?classify:u.pathname==='/api/shelf'?shelf:u.pathname==='/api/vision'?onlineVision:api;
   const r=await dispatch(new Request(u,{method:req.method,headers:req.headers,body:req.method==='POST'?Readable.toWeb(req):null,duplex:'half'}));
   res.writeHead(r.status,Object.fromEntries(r.headers));
   return r.body?Readable.fromWeb(r.body).pipe(res):res.end()
  }
  const file=files.get(u.pathname==='/'?'/index.html':u.pathname);
  if(!file||!['HEAD','GET'].includes(req.method))return res.writeHead(404).end();
  res.writeHead(200,{'Content-Security-Policy':policy,'Content-Type':types[extname(file)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Length':statSync(file).size,'Cache-Control':u.pathname.startsWith('/models/')?'public,max-age=604800':'no-cache'});
  if(req.method==='HEAD')return res.end();
  createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 }catch{res.writeHead(400).end()}
}).listen(port,host,()=>console.log('见价 '+origin.href))