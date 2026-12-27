'use strict';
// One background job at a time. Overlapping changes keep only the newest request.
// The worker gets a local bitmap, never an address or a network capability.
function materialWorker(){
 let plate,source;
 self.onmessage=({data})=>{
  const {w,h,bitmap,rainy,blur,fog,rain,crop}=data;
  try{
   if(bitmap){
    source?.close();
    source=bitmap;
    source.rainy=rainy;
   }
   const fresh=!plate||plate.w!==w||plate.h!==h;
   if(fresh){
    plate=Object.create(Glass.prototype);
    plate.w=w;plate.h=h;
    plate.ctx=new OffscreenCanvas(1,1).getContext('2d');
    plate.texture=glassTexture(w,h);
   }
   const previous=plate.buffers?.crop;
   const framing=previous&&crop&&previous.x===crop.x&&previous.y===crop.y&&previous.zoom===crop.zoom?previous:crop;
   plate.prepare(source,blur,fog,rain,false,framing);
   const result={mist:plate.mist,clear:plate.clear.slice()};
   const transfer=[result.mist.buffer,result.clear.buffer];
   if(fresh||data.needTexture){
    const {grain,dx,dy}=plate.texture;
    result.texture={grain:grain.slice(),dx:dx.slice(),dy:dy.slice()};
    for(const part of Object.values(result.texture))transfer.push(part.buffer);
   }
   self.postMessage(result,transfer);
  }catch{self.postMessage({failed:true})}
 };
}
function createEngine(){
 if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return null;
 const fns=[surface,seeded,cover,field,glassTexture,condensation,makeClear,makeMist,blurBackground,Glass];
 const js="'use strict';\nconst clamp="+clamp.toString()+";\n"+fns.join('\n')+"\n("+materialWorker.toString()+")();";
 let url;
 try{
  url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
  const worker=new Worker(url);
  worker.onmessage=e=>finishMaterial(e.data);
  worker.onerror=e=>{e.preventDefault();failEngine()};
  worker.onmessageerror=failEngine;
  return worker;
 }catch{return null}
 finally{if(url)URL.revokeObjectURL(url)}
}
let engine=createEngine(),running=null,queued=null,workerSource=null;
let engineTimeout;
function enqueueMaterial(job){
 queued=job;runNextMaterial();
}
async function runNextMaterial(){
 if(running||!queued)return;
 if(queued.editor!==glass||queued.editor.request!==queued){queued=null;return}
 const job=running=queued;queued=null;
 if(!engine){finishMaterial(null);return}
 const {editor,background,blur,fog,rain,crop}=job;
 try{
  const bitmap=workerSource===background?null:await createImageBitmap(background);
  if(running!==job||!engine){bitmap?.close();return}
  workerSource=background;
  const payload={w:editor.w,h:editor.h,bitmap,rainy:!!background.rainy,blur,fog,rain,crop,needTexture:!editor.hasTexture};
  engine.postMessage(payload,bitmap?[bitmap]:[]);
  engineTimeout=setTimeout(failEngine,12000);
 }catch{failEngine()}
}
function finishMaterial(data){
 clearTimeout(engineTimeout);
 if(data?.failed){failEngine();return}
 const job=running;running=null;
 if(!job)return;
 if(job.editor===glass&&job.editor.request===job){
  job.editor.present(data,job);
 }
 runNextMaterial();
}
function failEngine(){
 engine?.terminate();engine=null;workerSource=null;
 if(running)finishMaterial(null);
}
class EditorGlass extends Glass{
 constructor(canvas,w,h){
  super(canvas,w,h,{texture:{}});
  this.quick=new Glass(surface(w/3,h/3,true).canvas,w/3,h/3);
  this.quick.reduction=3;
  this.pending=false;
  this.hasTexture=false;
  this.waiters=[];
 }
 // The first frame and an active slider use the same optics on a smaller grid.
 // The mask stays at export resolution, so pointer positions never change.
 schedule(background,blur,fog,rain,crop,draw,interactive=false){
  this.request={editor:this,background,blur,fog,rain,crop};
  this.pending=true;
  this.quick.prepare(background,blur,fog,rain,false,crop);
  this.quick.plates=null;
  if(draw)this.blend(this.quick,0,0,this.w,this.h);
  renderState(true);
  if(!interactive)this.refine();
 }
 refine(){
  if(this.request&&this.request!==queued&&this.request!==running)enqueueMaterial(this.request);
 }
 present(data,job){
  if(data){
   if(data.texture)this.texture=data.texture;
   this.hasTexture=true;
   this.mist=data.mist;this.packedMist=new Uint32Array(data.mist.buffer);
   this.clear=data.clear;
  }else{
   // Some file viewers and privacy settings disable blob workers.
   if(!this.texture.large)this.texture=glassTexture(this.w,this.h);
   this.hasTexture=true;
   super.prepare(job.background,job.blur,job.fog,job.rain,false,job.crop);
  }
  this.pending=false;this.request=null;this.thumbnail=null;this.plates=null;
  this.composeScene();
  renderState(false);motion.rendered();
  this.release();
 }
 // When changing only the weather, the mask, displacement and bevel are
 // identical. A bounded table avoids reading a full canvas for each update.
 composeScene(){
  const {result,packed,mist,clear,packedMist}=this;
  if(!this.plan){
   const n=Math.min(this.w*this.h,160000);
   this.plan={index:new Uint32Array(n),mix:new Float64Array(n),rim:new Float64Array(n),valid:false};
  }
  const plan=this.plan;
  if(!plan.valid){
   plan.count=0;super.render(null,plan);
   plan.valid=plan.count<plan.index.length;
   return;
  }
  packed.set(packedMist);
  const out=result.data;
  for(let i=0;i<plan.count;i++){
   const p=plan.index[i],mix=plan.mix[i],f=1-mix,rim=plan.rim[i];
   out[p]=mist[p]*f+clear[p]*mix+rim;
   out[p+1]=mist[p+1]*f+clear[p+1]*mix+rim;
   out[p+2]=mist[p+2]*f+clear[p+2]*mix+rim;
  }
  this.ctx.putImageData(result,0,0);
 }
 release(){
  for(const done of this.waiters.splice(0))done();
 }
 ready(){
  if(!this.pending)return Promise.resolve();
  this.refine();
  if(!this.pending)return Promise.resolve();
  return new Promise(resolve=>this.waiters.push(resolve));
 }
 // Small changes are cheap to resolve exactly. Mid-sized footprints use
 // an alpha mix of the existing plates, avoiding two full-size canvas
 // allocations. For large areas, use native compositing. The finishing
 // pass restores refracted edges throughout the full movement trail.
 renderMoving(rect){
  if(this.plan)this.plan.valid=false;
  if(this.pending)return this.render(rect);
  const {w,h,ctx}=this;
  const x=Math.max(0,Math.floor(rect[0])-10),y=Math.max(0,Math.floor(rect[1])-10);
  const width=Math.min(w,Math.ceil(rect[2])+10)-x,height=Math.min(h,Math.ceil(rect[3])+10)-y;
  if(width*height<42000)return this.render(rect);
  if(width*height<320000){
   const {mask,packed,packedMist,mist,clear,result}=this;
   const a=mask.getImageData(x,y,width,height).data;
   const out=result.data;
   for(let row=0,j=3;row<height;row++){
    for(let i=x+(row+y)*w,end=i+width;i<end;i++,j+=4){
     const coverage=a[j];
     if(!coverage){packed[i]=packedMist[i];continue}
     const k=coverage*(.96/255),p=i<<2;
     out[p]=mist[p]+(clear[p]-mist[p])*k;
     out[p+1]=mist[p+1]+(clear[p+1]-mist[p+1])*k;
     out[p+2]=mist[p+2]+(clear[p+2]-mist[p+2])*k;
     out[p+3]=255;
    }
   }
   ctx.putImageData(result,0,0,x,y,width,height);
  }else this.blend(this,x,y,width,height);
  const prev=this.movingRect;
  this.movingRect=prev?[Math.min(prev[0],x),Math.min(prev[1],y),Math.max(prev[2],x+width),Math.max(prev[3],y+height)]:[x,y,x+width,y+height];
 }
 finishMove(){
  if(this.movingRect)this.render(this.movingRect);
  this.movingRect=null;
 }
 render(rect){
  if(this.plan)this.plan.valid=false;
  if(!rect)this.movingRect=null;
  if(!this.pending){super.render(rect);return}
  if(!rect){this.blend(this.quick,0,0,this.w,this.h);return}
  const [x0,y0,x1,y1]=rect;
  this.blend(this.quick,Math.floor(x0)-10,Math.floor(y0)-10,Math.ceil(x1-x0)+21,Math.ceil(y1-y0)+21);
 }
}
let statusDelay;
function renderState(pending){
 const studio=document.getElementById('studio');
 studio.setAttribute('aria-busy',String(pending));
 if(!pending){
  clearTimeout(statusDelay);statusDelay=null;
  studio.classList.remove('rendering');
 }else if(!statusDelay){
  statusDelay=setTimeout(()=>studio.classList.add('rendering'),420);
 }
}
