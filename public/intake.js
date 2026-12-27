'use strict';
// Drag, paste and file pickers use one decoder. No remote URL from a
// clipboard or drop event is followed, and only the working grid is retained.
(()=>{
 const dialog=$('intake'),thumbnail=$('incomingPhoto'),zone=$('dropZone');
 let incoming=null,request=0;
 function applyBackground(img){
  const k=Math.min(1,2560/Math.max(img.width,img.height));
  const w=Math.max(1,Math.round(img.width*k)),h=Math.max(1,Math.round(img.height*k));
  const ctx=surface(w,h);
  ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
  selectBg(ctx.canvas,-1);
 }
 async function receive(file,target){
  if(!file||!glass||gesture||line)return;
  const current=++request;
  if(target==='ask'&&/\.mistdraw$/i.test(file.name)){openFile(file);return}
  const active=document.querySelector('dialog[open]');
  if(active&&!(active===$('trace')&&target==='trace'))return;
  const url=URL.createObjectURL(file);
  try{
   const img=await loadImage(url);
   if(current!==request||active!==document.querySelector('dialog[open]')||gesture||line)return;
   if(!img.width||!img.height)throw new Error('Empty image');
   if(target==='background')applyBackground(img);
   else if(target==='trace')startTrace(img);
   else{
    const k=740/Math.max(img.width,img.height);
    thumbnail.width=Math.max(1,Math.round(img.width*k));thumbnail.height=Math.max(1,Math.round(img.height*k));
    const ctx=thumbnail.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,thumbnail.width,thumbnail.height);
    incoming=img;dialog.showModal();
   }
  }catch{
   const msg='无法读取图片，请尝试 JPG、PNG 或 WebP 文件';
   if($('trace').open)$('tip').textContent=msg;else notice(msg);
  }finally{URL.revokeObjectURL(url)}
 }
 for(const input of [$('photoFile'),$('bgFile')])input.onchange=()=>{
  const file=input.files[0];input.value='';
  receive(file,input.id==='bgFile'?'background':'trace');
 };
 $('asBg').onclick=()=>{dialog.close();applyBackground(incoming)};
 $('asStamp').onclick=()=>{dialog.close();startTrace(incoming)};
 dialog.onclose=()=>{
  if(dialog.open)return;
  incoming=null;thumbnail.width=thumbnail.height=1;
 };
 const canAdd=()=>!!glass&&!line&&!gesture&&!document.querySelector('dialog[open]')&&!studio.classList.contains('expanded');
 const isFile=e=>e.dataTransfer.types.includes('Files');
 let hideZone;
 function hide(){clearTimeout(hideZone);zone.hidden=true}
 document.addEventListener('dragover',e=>{
  if(!isFile(e))return;
  e.preventDefault();
  if(!canAdd()){e.dataTransfer.dropEffect='none';return}
  e.dataTransfer.dropEffect='copy';
  zone.hidden=false;
  clearTimeout(hideZone);hideZone=setTimeout(hide,800);
 });
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget)hide()});
 document.addEventListener('drop',e=>{
  if(!isFile(e))return;
  e.preventDefault();hide();
  if(!canAdd())return;
  if(e.dataTransfer.files.length!==1){notice('请一次拖入一张图片或一个作品文件');return}
  const file=e.dataTransfer.files[0];
  closeFiles();toggleLayers(false);menu(false);
  const target=e.target.closest('#upload')?'background':e.target.closest('#import')?'trace':'ask';
  receive(file,target);
 });
 document.addEventListener('paste',e=>{
  if(!canAdd())return;
  const file=Array.from(e.clipboardData?.files||[]).find(f=>f.type.startsWith('image/'));
  if(!file)return;
  e.preventDefault();closeFiles();toggleLayers(false);menu(false);
  receive(file,'ask');
 });
})();
