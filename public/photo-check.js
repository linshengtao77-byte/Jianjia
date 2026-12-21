'use strict';

const legacy=document.getElementById('legacy');
const current=document.getElementById('current');
if(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){
 current.accept='image/jpeg,image/png,image/heic,image/heif,image/webp,image/gif,image/avif,image/bmp,image/tiff';
}
let active;
function start(input){
 const output=document.getElementById(input.id+'-result');
 active={input,output,received:null};
 output.textContent='选图已开始，等待系统回传。'
}
function report(test,event){
 if(!test||active!==test||test.received)return;
 const file=test.input.files?.[0];
 if(file){
  test.received=file;
  test.output.textContent='收到文件 · '+(file.type||'系统未标注格式')+' · '+Math.ceil(file.size/1024)+' KB';
  if(test.input===current)setTimeout(()=>{if(current.files?.[0]===file)current.value=''},0)
 }else{
  if(event==='return'&&test.canceled)return;
  if(event==='cancel')test.canceled=true;
  test.output.textContent=event==='cancel'?'未收到文件 · 系统返回「取消」':'暂未收到文件 · '+(event==='return'?'页面已恢复':'系统触发 '+event);
 }
}
document.getElementById('legacy-button').addEventListener('click',()=>{
 legacy.value='';
 start(legacy);
 legacy.click()
});
current.addEventListener('click',()=>start(current));
for(const input of [legacy,current]){
 for(const event of ['input','change','cancel']){
  input.addEventListener(event,()=>{if(active?.input===input)report(active,event)})
 }
}
function afterReturn(){
 if(document.visibilityState!=='visible'||!active||active.received)return;
 const test=active;
 setTimeout(()=>report(test,'return'),900)
}
window.addEventListener('focus',afterReturn);
window.addEventListener('pageshow',afterReturn);
document.addEventListener('visibilitychange',afterReturn);
