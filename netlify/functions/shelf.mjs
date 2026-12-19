import {getStore} from '@netlify/blobs';
import {readFile} from 'node:fs/promises';
const keys=['audio','apparel','office','daily'];
export default async function shelf(req){
 const key=new URL(req.url).searchParams.get('group');
 if(req.method!=='GET'||!keys.includes(key))return new Response(null,{status:404});
 try{
  const obj=process.env.NETLIFY==='true'||process.env.AWS_LAMBDA_FUNCTION_NAME?
   await getStore('jianjia-catalog-v1').get(key,{type:'json'}):
   JSON.parse(await readFile('.netlify/data/'+key+'.json','utf8'));
  if(!obj||obj.format!==1)return new Response(null,{status:404});
  const {name,format,batches,images,failed,built,pending}=obj;
  return Response.json({name,format,batches,images,failed,built,pending},{headers:{
   'Cache-Control':'public, max-age=45, must-revalidate',
   'Netlify-CDN-Cache-Control':'public, s-maxage=120',
   'Netlify-Vary':'query=group','X-Content-Type-Options':'nosniff'
  }})
 }catch{return new Response(null,{status:503})}
}
export const config={path:'/api/shelf',rateLimit:{action:'rate_limit',aggregateBy:['ip','domain'],windowSize:60,windowLimit:120}};
