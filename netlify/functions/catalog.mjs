/* Server-side only. Public catalogue reads, no credentials, uploads or purchase operations. */
const security={'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' https: blob: data:; font-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'self'"};
const response=(body,type,ttl=0,status=200)=>new Response(body,{status,headers:{...security,'Content-Type':type,'Cache-Control':ttl?'public, max-age='+ttl:'no-store'}});
const json=(data,status=200)=>response(JSON.stringify(data),'application/json; charset=utf-8',0,status);
const fail=(message,status=400)=>json({error:message},status);
const roots=['alicdn.com','jdimg.com','360buyimg.com','pddpic.com','vpimg1.com','vpimg2.com','vpimg3.com','vpimg4.com','vipstatic.com','douyinpic.com','douyin.com','byteimg.com','suning.cn','suning.com'];
function photo(value){
 try{
  if(!value||value.length>1600||!/^https:\/\//.test(value))return;
  const u=new URL(value);
  if(u.username||u.password||u.port||u.hash||!roots.some(d=>u.hostname.endsWith('.'+d)))return;
  if(!/^\/[a-zA-Z0-9._~%/!+=,@()-]+$/.test(u.pathname)||u.pathname.length<7||u.pathname.includes('..'))return;
  u.search='';
  if(u.hostname==='img.alicdn.com'&&/\.(jpe?g|png)$/i.test(u.pathname))u.pathname+='_400x400.jpg';
  if(u.hostname==='img.pddpic.com')u.search='?imageMogr2/thumbnail/400x';
  return u.href
 }catch{}
}
async function thumbnail(u){
 const target=photo(u.searchParams.get('src'));
 if(!target)return fail('没有合适的主图。');
 const r=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(7500),headers:{'Accept':'image/png,image/jpeg,image/webp'}});
 const t=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
 if(!r.ok||!/^image\/(png|gif|jpeg|webp|avif)$/.test(t)||+(r.headers.get('content-length')||0)>4500000)return fail('此平台主图暂不可用。',404);
 const bytes=await readBytes(r,4500000);
 return response(bytes,t,3600)
}
async function readBytes(r,max){
 const reader=r.body.getReader(),blocks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw Error('size')}blocks.push(value)}
 const out=new Uint8Array(n);let i=0;for(const b of blocks){out.set(b,i);i+=b.length}return out
}
// Only independently reviewed, time-limited grants can establish authorization.
 // Never accept a seller-supplied badge or a platform name as proof.
function loadGrants(){
 try{
  const rows=JSON.parse(typeof process!=='undefined'&&process.env?.JIANJIA_REVIEWED_GRANTS||'[]');
  return Array.isArray(rows)?rows.filter(x=>x?.reviewed===true&&typeof x.evidence==='string'&&typeof x.brand==='string'&&x.brand&&Number.isFinite(x.valid_until)&&Number.isFinite(x.valid_from)&&x.valid_from<x.valid_until):[]
 }catch{return []}
}
const grants=loadGrants();
function evidence(k,row,now=Date.now()){
 const sid=String(row.shop_id||row.mall_id||'');
 if(!sid||!row.mall_name)return;
 const grant=grants.find(g=>g.platform===k&&g.shop_id===sid&&g.seller===row.mall_name&&
  g.valid_from*1000<=now&&g.valid_until*1000>now&&g.reviewed&&g.evidence.startsWith('https://'));
 if(grant)return {brand:grant.brand,evidence:grant.evidence,valid_until:grant.valid_until,label:grant.brand+'授权记录 · '+grant.seller};
}
const publicFields='goods_name goods_id sku_id goods_sign mall_name goods_image item_url itemurl coupon_url promotion_url short_url min_price original_price has_coupon coupon_price coupon_amount coupon_threshold coupon_desc coupon_start_time coupon_end_time coupon_min_quantity min_quantity'.split(' ');
const cache=new Map();
const blocked=/https?:|@|收件|订单号|交易号|收货|身份证|物流单号|姓名|手机号码|验证码|密码|1[3-9](?:[ -]?\d){9}|[0-9]{15}/i;
async function lookup(req){
 if(req.headers.get('x-jianjia')!=='web-v1'||+(req.headers.get('content-length')||0)>500||!req.body)return fail('请从见价页面发起查询。',403);
 const origin=req.headers.get('Origin');
 if(origin&&origin!==new URL(req.url).origin)return fail('请在当前页面查价。',403);
 const body=JSON.parse(new TextDecoder().decode(await readBytes(req,500)));
 const q=String(body.q||'').normalize('NFKC').replace(/\s+/g,' ').trim();
 if(q.length<2||q.length>55||blocked.test(q)||!/^[\p{L}\p{N}+./_# *×()\-·]+$/u.test(q))return fail('请只填写商品名或型号，去掉个人信息。');
 const prior=cache.get(q);
 if(prior&&Date.now()-prior.time<(body.refresh?5000:150000))return json({...prior,cached:true});
 const url='https://xiaxiayouhui.xyz/api/skill/v1/compare?q='+encodeURIComponent(q)+'&limit=10';
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000),headers:{'User-Agent':'Jianjia/1.0 (product comparison)','Accept':'application/json'}});
 if(r.status===429)return fail('平台查价过于频繁，稍后再试。',429);
 if(!r.ok)return fail('暂时没有连上报价源，请稍后再试。',503);
 const data=JSON.parse(new TextDecoder().decode(await readBytes(r,3000000)));
 if(!data.success||!data.platforms)return fail('报价源暂时没有返回结果。',503);
 const out={time:Date.now(),platforms:{}};
 for(const k of ['tb','jd','pdd','dy','sn','vip']){
  const s=data.platforms[k],items=[];
  if(s?.success&&Array.isArray(s.data))for(const row of s.data.slice(0,10)){
   if(!row||typeof row!=='object'||(row._platform&&row._platform!==k))continue;
   const x={};
   for(const f of publicFields){const v=row[f];if(typeof v==='string'&&v.length<=4096||typeof v==='number'||typeof v==='boolean')x[f]=v}
   const proof=evidence(k,row);if(proof)x.brand_proof=proof;
   if(x.goods_name)items.push(x)
  }
  out.platforms[k]={items,status:items.length?'有报价':s?.success||/暂无|未搜到|没有找到|未找到/.test(s?.error)?'未搜到':'通道暂不可用'}
 }
 if(cache.size>=48)cache.delete(cache.keys().next().value);cache.set(q,out);
 return json(out)
}

export default async function serveApi(req){
 const url=new URL(req.url);
 try{
  if(req.method==='POST'&&url.pathname==='/api/lookup')return await lookup(req);
  if(req.method==='POST'&&url.pathname==='/share-image')return Response.redirect(url.origin+'/#share=unavailable',303);
  if(req.method!=='GET')return fail('请求方法不可用。',405);
  if(url.pathname==='/api/ping')return json({ready:true});
  if(url.pathname==='/photo')return await thumbnail(url);
  return fail('没有找到页面。',404)
 }catch{return fail('网络暂时没有响应，请稍后再试。',503)}
}
export const config={
 path:['/api/lookup','/api/ping','/photo','/share-image'],
 rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:180}
};
