'use strict';
function downloadFile(blob,extension){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);link.download='雾绘-'+Date.now()+extension;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function closeFiles(){
 $('fileMenu').hidden=true;$('files').setAttribute('aria-expanded',false);
}
$('files').onclick=()=>{
 const open=$('fileMenu').hidden;
 $('fileMenu').hidden=!open;$('files').setAttribute('aria-expanded',open);
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.fileWrap'))closeFiles()});
$('blank').onclick=()=>{
 closeFiles();if(!glass||line||gesture)return;
 setTool('pen');
 drafts.finish();
 const state={...snapshot([],null),draftKey:drafts.key(),blank:true};
 record(state);restore(state);notice('已新建画布，可撤销回到之前的作品');
};
$('openProject').onclick=()=>{closeFiles();$('projectFile').click()};
$('saveProject').onclick=saveProject;

// Editable text, visible masks, eraser paths and the selected background stay
// local. Grayscale tracing grids are opt-in and at most 410 px on the long edge.
const maxPixels=48000000,maxBytes=64*1024*1024;
const encodedImages=new WeakMap();
const encodedLuminance=new WeakMap();
function encodeLuminance(lum){
 if(encodedLuminance.has(lum))return encodedLuminance.get(lum);
 // Two decimal digits are enough for the exact weighted RGB calculation.
 const bytes=new Uint8Array(lum.length*2);
 for(let i=0;i<lum.length;i++){
  const value=Math.round(lum[i]*100);
  bytes[2*i]=value&255;bytes[2*i+1]=value>>>8;
 }
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const encoded=btoa(binary);
 encodedLuminance.set(lum,encoded);
 return encoded;
}
function restoreSources(sources,images){
 if(sources===undefined)return;
 checkProject(Array.isArray(sources)&&sources.length<=images.length);
 const seen=new Set();
 for(const {image,w,h,grid,inverted,ink,detail,weight,paper=false,clean=0,region,colorScene=false,drops=true,pageTone} of sources){
  const stamp=images[image];
  checkProject(Number.isInteger(image)&&stamp&&!seen.has(image));seen.add(image);
  checkProject([w,h].every(v=>Number.isInteger(v)&&bounded(v,5,410)));
  checkProject(typeof paper==='boolean'&&(!paper||ink===true)&&typeof colorScene==='boolean');
  checkProject(typeof ink==='boolean'&&typeof inverted==='boolean'&&typeof drops==='boolean');
  checkProject(pageTone===undefined||pageTone==='dark'||pageTone==='light');
  checkProject([detail,weight,clean].every(v=>Number.isInteger(v)&&bounded(v,0,100)));
  checkProject(typeof grid==='string'&&grid.length===4*Math.ceil(w*h*2/3));
  const binary=atob(grid);
  checkProject(binary.length===w*h*2);
  const lum=new Float32Array(w*h);
  for(let i=0;i<lum.length;i++){
   const v=binary.charCodeAt(i*2)+(binary.charCodeAt(i*2+1)<<8);
   checkProject(v<=25500);lum[i]=v/100;
  }
  const clip=photoTools.unpack(region,w*h);
  if(clip)photoTools.extend(lum,clip,w,h);
  else encodedLuminance.set(lum,grid);
  photoSources.set(stamp,{lum,w,h,clip,inverted,ink,paper,clean,detail,weight,colorScene,pageTone,drops,retain:true});
 }
}
function encodePNG(canvas){
 if(!encodedImages.has(canvas)){
  const result=encodeCanvas(canvas);
  result.catch(()=>encodedImages.delete(canvas));
  encodedImages.set(canvas,result);
 }
 return encodedImages.get(canvas);
}
function asURL(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(reader.error);
  reader.onload=()=>resolve(reader.result);
  reader.readAsDataURL(blob);
 });
}
async function encodeProject(scene,forDownload=false){
 const images=[],seen=new Map();
 let pixels=0;
 function addImage(canvas){
  if(seen.has(canvas))return seen.get(canvas);
  pixels+=canvas.width*canvas.height;
  checkProject(pixels<=maxPixels);
  const id=images.push(canvas)-1;seen.set(canvas,id);return id;
 }
 checkProject(scene.layers.length<=1000);
 const data={
  format:'MistDraw',version:1,ratio:scene.ratio,effects:scene.effects,bgIndex:scene.bgIndex,
  motion:scene.motion||undefined,crop:scene.crop||null,background:scene.bgIndex<0?addImage(scene.bg):null,
  layers:scene.layers.map(({stamp,x,y,angle,extent,zoom,name,alias,hidden,locked,handDrawn,pattern,caption,bundle,baseZoom,bundleAlias,reveal})=>
   ({image:addImage(stamp),x,y,angle,extent,zoom,name,alias,hidden,locked,handDrawn,pattern,caption,bundle,baseZoom,bundleAlias,reveal}))
 };
 // Visibility and clipping of linked drops are derived from this pose.
 if(data.motion?.spots.some(s=>s.dormant)){
  data.motion={...data.motion,spots:data.motion.spots.map(({dormant,...p})=>p)};
 }
 const sources=[];
 images.forEach((stamp,image)=>{
  const path=orderCode(stamp);
  if(path)(data.orders??=[]).push({image,path});
  const source=photoSources.get(stamp);
  if(!source?.retain)return;
  const {lum,w,h,clip,inverted,ink,weight,detail,paper,clean}=source;
  const record={image,w,h,inverted,ink,weight,detail,grid:encodeLuminance(lum)};
  if(paper)record.paper=true;
  if(source.colorScene)record.colorScene=true;
  if(source.pageTone)record.pageTone=source.pageTone;
  if(source.drops===false)record.drops=false;
  if(clean)record.clean=clean;
  if(clip)record.region=photoTools.pack(clip);
  sources.push(record);
 });
 if(sources.length)data.sources=sources;
 // Yield between batches, especially on mobile with a large custom background.
 data.images=[];
 for(let i=0;i<images.length;i+=3){
  const blobs=await Promise.all(images.slice(i,i+3).map(encodePNG));
  data.images.push(...(forDownload?await Promise.all(blobs.map(asURL)):blobs));
 }
 // Keep auxiliary masks separate so earlier readers can still open the
 // finished ink. Without a retained photo the cut layer is already final.
 const editable=new Set(data.layers.filter(l=>l.caption).map(l=>l.image));
 for(const source of sources)editable.add(source.image);
 for(const image of editable){
  const mask=cutMasks.get(images[image]);
  if(!mask)continue;
  pixels+=mask.width*mask.height;checkProject(pixels<=maxPixels);
  const blob=await encodePNG(mask);
  (data.cuts??=[]).push({image,mask:forDownload?await asURL(blob):blob});
 }
 return data;
}
async function saveProject(){
 closeFiles();
 if(!glass||line||gesture||$('saveProject').disabled)return;
 $('saveProject').disabled=true;
 try{
  const file=await encodeProject(snapshot(),true);
  const blob=new Blob([JSON.stringify(file)],{type:'application/octet-stream'});
  checkProject(blob.size<=maxBytes);
  downloadFile(blob,'.mistdraw');
 }catch{notice('作品保存失败，请减少图层后重试，或导出 PNG')}
 finally{$('saveProject').disabled=false}
}
function checkProject(valid){if(!valid)throw new Error('Invalid project')}
const bounded=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
async function decodeProject(data){
 checkProject(data.format==='MistDraw'&&data.version===1&&ratios.includes(data.ratio));
 checkProject(Array.isArray(data.effects)&&data.effects.length===3&&data.effects.every(n=>Number.isInteger(n)&&bounded(n,0,100)));
 const weather=motion.validate(data.motion);
 checkProject(Number.isInteger(data.bgIndex)&&bounded(data.bgIndex,-2,backgroundsById.length-1));
 checkProject(Array.isArray(data.images)&&Array.isArray(data.layers)&&data.layers.length<=1000&&data.images.length<=data.layers.length+1);
 const crop=data.crop;
 if(crop!=null)checkProject(bounded(crop.x,0,1)&&bounded(crop.y,0,1)&&bounded(crop.zoom,1,4));
 const images=[];
 let pixels=0;
 async function decodeMask(image,match){
  const local=image instanceof Blob;
  let bytes;
  if(local){
   checkProject(image.type==='image/png');
   bytes=new DataView(await image.slice(0,24).arrayBuffer());
  }else{
   checkProject(typeof image==='string'&&image.startsWith('data:image/png;base64,iVBORw0KGgo'));
   const header=atob(image.slice(22,54));
   bytes=new DataView(Uint8Array.from(header,c=>c.charCodeAt(0)).buffer);
  }
  const w=bytes.getUint32(16),h=bytes.getUint32(20);
  pixels+=w*h;
  checkProject(w&&h&&w<=2560&&h<=2560&&pixels<=maxPixels);
  if(match)checkProject(w===match.width&&h===match.height);
  const url=local?URL.createObjectURL(image):image;
  try{
   const img=await loadImage(url);
   checkProject(img.naturalWidth===w&&img.naturalHeight===h);
   const ctx=surface(w,h,true);ctx.drawImage(img,0,0);
   if(local)encodedImages.set(ctx.canvas,Promise.resolve(image));
   return ctx.canvas;
  }finally{if(local)URL.revokeObjectURL(url)}
 }
 for(const image of data.images)images.push(await decodeMask(image));
 restoreSources(data.sources,images);
 const imageAt=i=>{checkProject(Number.isInteger(i)&&!!images[i]);return images[i]};
 const background=data.bgIndex<0?imageAt(data.background):backgroundsById[data.bgIndex];
 const layers=data.layers.map((l,i)=>{
  checkProject(bounded(l.x,0,1)&&bounded(l.y,0,1)&&bounded(l.zoom,.1,4)&&bounded(l.extent,.00001,3)&&bounded(l.angle,0,360));
  const pattern=Number.isInteger(l.pattern)&&doodles[l.pattern]?l.pattern:undefined;
  const links={};
  if(l.alias!==undefined)links.alias=layerNames.read(l.alias);
  if(l.bundleAlias!==undefined){checkProject(l.bundle!=null);links.bundleAlias=layerNames.read(l.bundleAlias)}
  if(l.bundle!=null){
   checkProject(Number.isSafeInteger(l.bundle)&&l.bundle>0&&bounded(l.baseZoom,.1,4));
   links.bundle=l.bundle;links.baseZoom=l.baseZoom;
  }
  const caption=readCaption(l.caption);
  const name=caption?captionName(caption):pattern!==undefined?doodles[pattern][0]:l.handDrawn?'手绘图案':l.name==='自由绘制'?'自由绘制':'照片涂鸦';
  return {id:i+1,name,pattern,caption,reveal:readReveal(l.reveal),...links,stamp:imageAt(l.image),x:l.x,y:l.y,angle:l.angle,zoom:l.zoom,extent:l.extent,
   hidden:!!l.hidden,locked:!!l.locked,handDrawn:!!l.handDrawn};
 });
 if(data.cuts!==undefined){
  checkProject(Array.isArray(data.cuts)&&data.cuts.length<=images.length);
  const editable=new Set(layers.filter(l=>l.caption||photoSources.has(l.stamp)).map(l=>l.stamp));
  for(const {image,mask} of data.cuts){
   const stamp=imageAt(image);
   checkProject(editable.delete(stamp));
   cutMasks.set(stamp,await decodeMask(mask,stamp));
  }
 }
 restoreOrders(data.orders,images,layers);
 restoreSets(layers);
 return {layers,motion:motion.loaded(weather,layers,data.ratio),bg:background,bgIndex:data.bgIndex,crop:crop?{x:crop.x,y:crop.y,zoom:crop.zoom}:null,ratio:data.ratio,effects:data.effects,focus:null};
}
async function readProject(file){
 checkProject(file.size<=maxBytes);
 return decodeProject(JSON.parse(await file.text()));
}
function applyProject(state,draftKey){
 drafts.finish();
 nextId=Math.max(nextId,state.layers.length);
 state.draftKey=draftKey||drafts.key();
 record(state,!draftKey);restore(state);setTool('move',false);
 notice(draftKey?'已恢复本机草稿':'已打开作品，可撤销回到之前的画布');
}
let openingProject=0;
async function openFile(file){
 if(!file||!glass)return;
 const request=++openingProject;
 try{
  const state=await readProject(file);
  if(request!==openingProject)return;
  if(gesture||line||document.querySelector('dialog[open]'))return notice('请先完成当前编辑，再打开作品');
  applyProject(state);
 }catch{if(request===openingProject)notice('无法打开作品，请选择有效的 .mistdraw 文件')}
}
$('projectFile').onchange=e=>{
 const file=e.target.files[0];e.target.value='';
 openFile(file);
};
