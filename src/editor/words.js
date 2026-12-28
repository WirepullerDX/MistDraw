'use strict';
// Store both the editable string and its rendered mask. A different operating
// system can open the exact composition even if its local fonts differ.
function readCaption(c){
 if(c==null)return;
 checkProject(typeof c.value==='string'&&c.value.length<=72&&c.value.trim()&&c.value.split('\n').length<=4);
 checkProject(['serif','sans','note'].includes(c.face)&&bounded(c.weight,0,100)&&typeof c.drops==='boolean');
 return {value:c.value,face:c.face,weight:c.weight,drops:c.drops};
}
function captionName(c){
 const text=Array.from(c.value.replace(/\s+/g,' '));
 return text.slice(0,8).join('')+(text.length>8?'…':'');
}
const wordStamp=(()=>{
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
 const faces={
  note:'"Kaiti SC", KaiTi, STKaiti, "Comic Sans MS", "Noto Serif CJK SC", serif',
  serif:'"Songti SC", SimSun, "Noto Serif CJK SC", serif',
  sans:'"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
 };
 return function stamp(c){
  const pen=surface(1,1,true),free=c.face==='note',font='144px '+faces[c.face];
  pen.font=font;
  const lines=c.value.split('\n').map(line=>{
   const letters=free?(segmenter?[...segmenter.segment(line)].map(g=>g.segment):Array.from(line)):[line];
   const cells=letters.map(ch=>({ch,width:pen.measureText(ch).width}));
   return {cells,width:cells.reduce((sum,v)=>sum+v.width,0)+Math.max(0,cells.length-1)*9};
  });
  const width=96+Math.max(...lines.map(l=>l.width)),height=75+lines.length*176;
  const factor=Math.min(1.7,1320/width,1100/height);
  const ctx=surface(Math.ceil(width*factor),Math.ceil(height*factor),true);
  ctx.scale(factor,factor);ctx.font=font;ctx.lineJoin=ctx.lineCap='round';ctx.textAlign='center';
  ctx.textBaseline='middle';ctx.lineWidth=.3+c.weight*.18;
  const rand=seeded(127);
  for(const [i,line] of lines.entries()){
   let x=(width-line.width)/2;
   for(const {ch,width:w} of line.cells){
    ctx.save();ctx.translate(x+w/2,120+i*176);
    if(free){ctx.translate(0,(rand()-.5)*13);ctx.rotate((rand()-.5)*.17);ctx.transform(1,0,-.055,1,0,0)}
    if(c.weight)ctx.strokeText(ch,0,0);
    ctx.fillText(ch,0,0);ctx.restore();x+=w+9;
   }
  }
  ctx.resetTransform();
  // Color emoji are also treated as clear areas of glass.
  ctx.globalCompositeOperation='source-in';
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.globalCompositeOperation='source-over';
  const cropped=cropInk(ctx)?.stamp;
  if(!cropped||!c.drops)return cropped;
  const w=cropped.width,h=cropped.height;
  const extra=Math.ceil(Math.min(h/lines.length*.28,w*.16));
  const result=surface(w,h+extra,true);
  result.drawImage(cropped,0,0);
  const a=result.getImageData(0,0,w,h).data;
  const columns=Math.min(4,Math.max(1,Math.ceil(w/(h/lines.length*1.3))));
  result.lineCap='round';result.globalAlpha=.68;
  for(let i=0;i<columns;i++){
   const start=Math.floor(w*(i+.12)/columns),end=Math.ceil(w*(i+.88)/columns);
   let x=-1,y=h-1;
   for(;y>=Math.floor(h*.55);y--){
    for(let j=start;j<end;j++)if(a[(y*w+j)*4+3]>150){x=j;break}
    if(x>=0)break;
   }
   if(x>=0)drip(result,x,y-1,extra*(.35+rand()*.58),Math.max(1,Math.min(3.8,extra*.062)),rand);
  }
  return result.canvas;
 }
})();
const openWords=(()=>{
 const dialog=$('wordsDialog'),input=$('wordsInput'),sample=$('wordsPreview'),size=$('wordSize'),keep=$('wordKeepCuts');
 let base,view,face,frameId=0;
 function model(){
  const {edit,stamp,x,y,scale,caption}=base;
  if(edit)return {...edit,stamp,caption,x,y,zoom:scale,name:captionName(caption)};
  const longest=Math.max(stamp.width,stamp.height);
  const extent=scale*Math.min(glass.w/stamp.width,glass.h/stamp.height)*longest/shortSide();
  return {stamp,caption,x,y,angle:0,zoom:1,extent,name:captionName(caption)};
 }
 function render(){
  if(!view)return;
  const ctx=view.mask;
  ctx.clearRect(0,0,view.w,view.h);ctx.save();ctx.scale(view.w/glass.w,view.h/glass.h);
  for(const layer of currentLayers())if(layer!==base.edit)paintLayer(ctx,layer);
  if(base.stamp)paintLayer(ctx,model());
  ctx.restore();view.render();
 }
 function keepInView(){
  if(base.edit||base.moved||!base.stamp)return;
  const {rx,ry}=geometry(model());
  const dx=Math.min(.5,rx/glass.w+.03),dy=Math.min(.5,ry/glass.h+.03);
  base.x=clamp(base.x,dx,1-dx);base.y=clamp(base.y,dy,1-dy);
 }
 function updateWords(){
  cancelAnimationFrame(frameId);frameId=0;
  if(!base)return;
  const value=input.value.trim(),caption={value,face,weight:+$('wordWeight').value,drops:$('wordDrops').checked};
  const original=base.edit?.caption;
  const same=original&&Object.keys(caption).every(k=>caption[k]===original[k]);
  const tooLong=value.split('\n').length>4;
  base.caption=same?original:caption;
  const mask=cutMasks.get(base.edit?.stamp),retain=keep.checked&&mask;
  const reuse=same&&(!mask||retain);
  const glyphs=!value||tooLong?null:reuse?base.edit.stamp:wordStamp(caption);
  base.stamp=reuse?glyphs:applyCuts(glyphs,retain);
  keepInView();
  $('wordCount').textContent=input.value.length+'/72';
  $('applyWords').disabled=!base.stamp;
  $('wordHint').textContent=tooLong?'最多可输入 4 行':!value?'请输入文字':!glyphs?'未找到可显示的文字':!base.stamp?'擦除区域盖住了文字':'拖动文字，双指或滚轮缩放';
  for(const b of $('wordStyles').children)pressed(b,b.dataset.face===face);
  render();
 }
 const queue=()=>{if(!frameId)frameId=requestAnimationFrame(updateWords)};
 input.oninput=()=>{base.intro=false;queue()};
 $('wordWeight').oninput=queue;
 input.onclick=()=>{if(base?.intro){input.select();base.intro=false}};
 $('wordDrops').onchange=keep.onchange=updateWords;
 for(const b of $('wordStyles').children)b.onclick=()=>{face=b.dataset.face;updateWords()};
 size.oninput=()=>{base.scale=+size.value/100;keepInView();render()};
 const resetPreview=draggablePreview(sample,()=>base,()=>{base.moved=true;render()},'wordSize');
 input.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();updateWords();$('applyWords').click()}
 };
 $('applyWords').onclick=()=>{
  if(frameId)updateWords();
  if(!base?.stamp)return;
  const item=model(),old=base.edit;
  if(old){
   if(old===selectedLayer()&&(old.stamp!==item.stamp||old.x!==item.x||old.y!==item.y||old.zoom!==item.zoom))editSelected(item);
  }else addLayer({...item,id:++nextId});
  dialog.close();
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  resetPreview();cancelAnimationFrame(frameId);frameId=0;view=base=null;
  input.value='';sample.width=sample.height=1;
 };
 function open(edit){
  if(!glass||gesture||line||dialog.open)return;
  const owner=glass,previous=edit?.caption,occupied=currentLayers().some(l=>!l.hidden);
  base={edit,x:edit?.x??.5,y:edit?.y??(occupied ? .766 : .48),scale:edit?.zoom??(occupied ? .24 : .5)};
  base.intro=!edit&&mobileLayout.matches;
  keep.parentElement.hidden=!cutMasks.has(edit?.stamp);keep.checked=true;
  face=previous?.face||'note';input.value=previous?.value??'晚安';
  $('wordWeight').value=previous?.weight??22;
  $('wordDrops').checked=previous?.drops??true;
  size.min=edit?10:8;size.max=edit?400:130;size.value=Math.round(base.scale*100);
  range($('wordWeight'));range(size);
  $('wordsTitle').querySelector('span').textContent=edit?'编辑文字':'雾窗文字';
  $('applyWords').textContent=edit?'保存修改':'添加文字';
  view=dialogGlass(sample,owner);updateWords();
  if(!edit&&occupied&&base.stamp){placeOnGlass(base,model(),.5,.77);render()}
  dialog.showModal();
  if(!mobileLayout.matches){input.focus();input.select()}
  if(owner.pending)owner.ready().then(()=>{if(dialog.open&&owner===glass){view=dialogGlass(sample,owner);render()}});
 }
 $('openWords').onclick=()=>open();
 return open;
})();
