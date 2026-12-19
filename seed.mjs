import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {groups,buildGroup,summarize} from './lib/indexer.mjs';
await mkdir('.netlify/data',{recursive:true});
for(const name of (process.argv.length>2?process.argv.slice(2):Object.keys(groups))){
 const file='.netlify/data/'+name+'.json';
 const prior=await readFile(file,'utf8').then(JSON.parse).catch(()=>({}));
 const batch=await buildGroup(name,prior);
 console.log(name,JSON.stringify(summarize(batch)),batch.failed.length,batch.failures);
 await writeFile(file,JSON.stringify(batch))
}
