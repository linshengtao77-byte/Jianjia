// Offline repair of an exported public shelf. No merchant pricing, stored history or credentials are modified.
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {groups,makeImage,fingerprint} from '../lib/indexer.mjs';
const [group,source,dest]=process.argv.slice(2);
assert.ok(Object.hasOwn(groups,group)&&source&&dest&&source!==dest);
const original=JSON.parse(await readFile(source,'utf8'));
const out=structuredClone(original);
assert.equal(out.format,1);
assert.equal(out.name,group);
const urls=new Set();
for(const [name,batch] of Object.entries(out.batches)){
 assert.ok(groups[group].includes(name));
 for(const channel of Object.values(batch.platforms))for(const item of channel.items){
  const url=String(item.goods_image||'').replace(/^\/\//,'https://');
  if(url&&!out.images[url])urls.add(url)
 }
}
const queue=[...urls],changes=[];
async function next(){
 while(queue.length){
  const url=queue.shift();
  for(let n=0;n<2;n++){
   try{
    const img=await makeImage(url);
    assert.equal(Buffer.from(img.vector,'base64').length,528*4);
    img.grid=fingerprint(img.preview);
    out.images[url]=img;
    changes.push(url);
    break
   }catch(e){console.log('Unavailable',new URL(url).hostname,e.message.slice(0,85))}
  }
 }
}
await Promise.all(Array.from({length:3},next));
const restored=structuredClone(out);
for(const url of changes)delete restored.images[url];
assert.deepEqual(restored,original);
console.log({group,needed:urls.size,added:changes.length,remaining:urls.size-changes.length,built:out.built});
if(changes.length)await writeFile(dest,JSON.stringify(out),{flag:'wx'});
if(changes.length<urls.size)process.exitCode=2;
