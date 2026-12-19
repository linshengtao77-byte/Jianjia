// Generate a single HTML file that works without a web connection.
import {readFileSync,writeFileSync} from 'node:fs';
const dir='docs/demo/';
const data=(path,type)=>'data:'+type+';base64,'+readFileSync(path).toString('base64');
const safeScript=value=>value.replace(/<\/script/gi,'<\\/script');
const photos={
 'headphones.jpg':data(dir+'photos/headphones.jpg','image/jpeg'),
 'milk.jpg':data(dir+'photos/milk.jpg','image/jpeg')
};
const icon=data('docs/images/icon.png','image/png');
let css=readFileSync(dir+'demo.css','utf8');
for(const name of ['InstrumentSans-Regular.ttf','InstrumentSans-Bold.ttf']){
 css=css.replace('../fonts/'+name,data('docs/fonts/'+name,'font/ttf'))
}
let app=readFileSync(dir+'demo.js','utf8');
app=app.replace("const photoUrl=sample=>'photos/'+sample.file;","const photoUrl=sample=>DEMO_PHOTOS[sample.file];");
const scriptData='const DEMO_PHOTOS = '+JSON.stringify(photos)+';\n'+readFileSync(dir+'demo-data.js','utf8');
let html=readFileSync(dir+'index.html','utf8');
html=html.replace('<link rel="stylesheet" href="demo.css">','<style>'+css+'</style>')
 .replace('<script src="demo-data.js" defer></script>','')
 .replace('<script src="demo.js" defer></script>','')
 .replaceAll('../images/icon.png',icon)
 .replaceAll('photos/headphones.jpg',photos['headphones.jpg'])
 .replace('<a id="offline-link" href="offline.html" download="见价-面试极速演示.html">下载离线演示页 ↓</a>','<span>离线演示版</span>')
 .replace('</body>','<script>'+safeScript(scriptData)+'\n'+safeScript(app)+'</script></body>');
writeFileSync(dir+'offline.html',html);
console.log('Offline demo built, bytes: '+Buffer.byteLength(html));
