'use strict';
// Browser canvas encoders can defer PNG work until an idle frame. Use a
// separate on-demand worker for downloads and for saving immutable masks.
const encodeCanvas=(()=>{
 function encoderMain(){
  self.onmessage=async({data})=>{
   const {bitmap,id,type,quality}=data;
   let blob=null,canvas;
   try{
    canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    bitmap.close();
    blob=await canvas.convertToBlob({type,quality});
   }catch{bitmap.close()}
   if(canvas)canvas.width=canvas.height=1;
   self.postMessage({id,blob});
  };
 }
 const pending=new Map();
 let worker=null,id=0,idle;
 let supported=!!(window.Worker&&window.createImageBitmap&&window.OffscreenCanvas?.prototype.convertToBlob);
 function finish(key,blob){
  const job=pending.get(key);
  if(!job)return;
  clearTimeout(job.timer);pending.delete(key);
  job.resolve(blob);
  if(!pending.size){
   clearTimeout(idle);
   idle=setTimeout(()=>{worker?.terminate();worker=null},15000);
  }
 }
 function fail(){
  worker?.terminate();worker=null;supported=false;
  for(const key of pending.keys())finish(key,null);
 }
 function create(){
  const src='('+encoderMain.toString()+')()';
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  try{
   worker=new Worker(url);
   worker.onmessage=({data})=>finish(data.id,data.blob);
   worker.onerror=e=>{e.preventDefault();fail()};
   worker.onmessageerror=fail;
  }finally{URL.revokeObjectURL(url)}
 }
 return async(canvas,type='image/png',quality)=>{
  if(supported){
   try{
    clearTimeout(idle);
    if(!worker)create();
    const bitmap=await createImageBitmap(canvas);
    if(worker){
     const key=++id;
     const blob=await new Promise(resolve=>{
      pending.set(key,{resolve,timer:setTimeout(fail,12000)});
      worker.postMessage({id:key,bitmap,type,quality},[bitmap]);
     });
     if(blob)return blob;
    }else bitmap.close();
   }catch{fail()}
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
   if(blob)resolve(blob);else reject(new Error('Image encoding failed'));
  },type,quality));
 };
})();
