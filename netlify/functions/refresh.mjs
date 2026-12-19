import {getStore} from '@netlify/blobs';
import {buildGroup,groups,storeName,summarize} from '../../lib/indexer.mjs';
export default async function refresh(){
 const started=Date.now(),store=getStore({name:storeName,consistency:'strong'});
 const keys=Object.keys(groups),name=keys[Math.floor(started/900000)%keys.length];
 const prior=await store.get(name,{type:'json'});
 const next=await buildGroup(name,prior||{},started+20000);
 const summary=summarize(next);
 if(!summary.priced||next.failed.length===groups[name].length)throw Error('Source unavailable, retaining prior prices');
 await store.setJSON(name,next);
 console.log('Updated',name,summary.priced,summary.pictures,next.pending)
}
export const config={schedule:'*/15 * * * *'};
