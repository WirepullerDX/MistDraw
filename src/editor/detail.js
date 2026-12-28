'use strict';
// Keep a layer-local mask of the brush path, separate from the actual ink.
// It contains no pixels from the source image. A later trace with thicker
// lines must respect the entire path, even where the old stamp was empty.
const cutMasks=new WeakMap();
function rememberCuts(item,stamp,path,transform,diameter){
 const photo=photoSources.get(item.stamp);
 if(!item.caption&&!photo)return;
 if(photo)photoSources.set(stamp,photo);
 const mask=surface(stamp.width,stamp.height,true),prior=cutMasks.get(item.stamp);
 if(prior)mask.drawImage(prior,0,0);
 mask.setTransform(transform);
 mask.lineCap=mask.lineJoin='round';mask.lineWidth=diameter;
 mask.stroke(path);
 cutMasks.set(stamp,mask.canvas);
}
// Only newly rendered masks may be modified. History and duplicates share
// immutable stamps and cuts.
function applyCuts(stamp,mask){
 if(!stamp||!mask)return stamp;
 const {width:w,height:h}=stamp;
 if(w!==mask.width||h!==mask.height){
  const resized=surface(w,h,true);
  resized.drawImage(mask,0,0,w,h);mask=resized.canvas;
 }
 const ctx=stamp.getContext('2d');
 ctx.save();ctx.resetTransform();
 ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-out';
 ctx.drawImage(mask,0,0);ctx.restore();
 const pixels=ctx.getImageData(0,0,w,h).data;
 for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=8){
  cutMasks.set(stamp,mask);return stamp;
 }
 return null;
}
// The normal editor and the zoomed view work on the same full-size mask.
// A targeted eraser stroke snapshots its scope so it cannot affect a new
// selection half way through a gesture.
const erasure=(()=>{
 const select=$('eraseTarget'),label=$('eraseScope');
 let target='*',focus,lastLayers,lastTarget;
 function choose(reset=false){
  const selected=selectedLayer();
  const next=selected?(selected.bundle?'g'+selected.bundle:'l'+selected.id):'*';
  // Switching between the pan tool and eraser must not silently expand a
  // deliberately chosen single-layer scope to the entire group.
  if(reset||focus===undefined||next!=='*'&&next!==focus)target=focus=next;
 }
 function matches(item,scope='*'){
  return !item.hidden&&!item.locked&&(scope==='*'||scope==='l'+item.id||scope==='g'+item.bundle);
 }
 function sync(toolName){
  label.hidden=toolName!=='eraser';
  if(label.hidden)return;
  const layers=currentLayers();
  if(lastLayers===layers&&lastTarget===target)return;
  lastLayers=layers;lastTarget=target;
  const rows=layerSets().filter(r=>!r[0].locked&&!r[0].hidden);
  select.replaceChildren();
  select.add(new Option(rows.length?'全部可擦图层':'没有可擦图层','*'));
  for(const row of rows){
   if(row.length>1)select.add(new Option((row[0].bundleAlias||'整组')+' · '+row.length+' 层','g'+row[0].bundle));
   for(const l of row)select.add(new Option('仅 '+layerTitle(l)+' '+l.id,'l'+l.id));
  }
  if(!layers.some(l=>matches(l,target))&&rows.length&&target!=='*'){
   // Deleting the targeted layer must never switch the next stroke to "all".
   const missing=new Option('请选擦除图层',target);missing.disabled=true;select.add(missing,0);
  }
  select.value=rows.length?target:'*';
  select.disabled=!rows.length;
  label.classList.toggle('empty',!rows.length||select.selectedOptions[0]?.disabled);
 }
 select.onchange=()=>{target=select.value;sync('eraser')};
 function begin(stroke){
  stroke.scope=target;
  const visible=currentLayers().filter(l=>!l.hidden);
  if(!visible.some(l=>matches(l,target))){
   notice(visible.some(l=>!l.locked)?'请在擦除范围中选择图层':'没有可擦除的图层，请先显示或解锁图层');
   return false;
  }
  const protectedLayers=visible.filter(l=>!matches(l,target));
  if(protectedLayers.length){
   const ink=scratchMask();
   ink.clearRect(0,0,glass.w,glass.h);
   for(const l of visible)if(matches(l,target))paintLayer(ink,l);
   stroke.split={ink,keep:fixedMask(protectedLayers)};
  }
  return true;
 }
 function composite(stroke,rect){
  const {ink,keep}=stroke.split,ctx=glass.mask;
  const x=Math.max(0,Math.floor(rect[0])-1),y=Math.max(0,Math.floor(rect[1])-1);
  const w=Math.min(glass.w,Math.ceil(rect[2])+1)-x,h=Math.min(glass.h,Math.ceil(rect[3])+1)-y;
  if(w<=0||h<=0)return;
  ctx.clearRect(x,y,w,h);
  ctx.drawImage(keep.canvas,x,y,w,h,x,y,w,h);
  ctx.drawImage(ink.canvas,x,y,w,h,x,y,w,h);
 }
 return {choose,matches,sync,begin,composite};
})();

// View transforms affect the DOM canvas only. Pointer coordinates come from
// its transformed client rect. Neither history nor PNG output stores this zoom.
const detail=(()=>{
 const tools=$('viewTools'),touches=new Map();
 let mode='pan',scale=1,x=0,y=0,panning=false;
 const active=()=>studio.classList.contains('expanded');
 function sync(){
  $('viewUndo').disabled=$('undo').disabled;$('viewRedo').disabled=$('redo').disabled;
  erasure.sync(active()?mode:tool);
 }
 function fitBounds(){
  if(!active())return;
  const room=studio.getBoundingClientRect(),w=frame.clientWidth*scale,h=frame.clientHeight*scale;
  // Allow a zoomed edge to move past the controls, especially when working
  // on the bottom of a portrait with a finger.
  const extra=clamp(scale-1,0,1);
  const edgeX=Math.max(0,(w-room.width+18)/2+extra*Math.min(110,room.width*.22));
  const edgeY=Math.max(0,(h-room.height+146)/2+extra*Math.min(110,room.height*.16));
  x=clamp(x,-edgeX,edgeX);y=clamp(y,-edgeY,edgeY);
  if(scale===1)x=y=0;
  $('weather').style.transform=art.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
  $('viewLess').disabled=scale<=1;
  $('viewMore').disabled=scale>=8;
  $('viewFit').textContent=Math.round(scale*100)+'%';
  $('brushCursor').style.display='none';
 }
 function center(){
  const r=frame.getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2};
 }
 function magnify(zoom,from=center(),to=from){
  const c=center(),next=clamp(zoom,1,8),k=next/scale;
  x=to.x-c.x-(from.x-c.x-x)*k;
  y=to.y-c.y-(from.y-c.y-y)*k;
  scale=next;fitBounds();
 }
 function setMode(name){
  if(!active()||line||panning)return;
  if(name!==mode)freehandId=null;
  if(name==='eraser'&&mode!==name)erasure.choose();
  mode=name;
  art.style.cursor=name==='pan'?'grab':'crosshair';
  $('brushCursor').style.display='none';
  for(const b of tools.querySelectorAll('[data-view-tool]'))pressed(b,b.dataset.viewTool===name);
  $('viewBrush').hidden=name==='pan';sync();
 }
 function toggle(){
  if(!glass||line||gesture)return;
  const open=studio.classList.toggle('expanded');
  for(const el of document.querySelectorAll('header,aside,#mobilePanels'))el.inert=open;
  document.body.style.overflow=open?'hidden':'';
  $('weather').style.transform=art.style.transform='';x=y=0;scale=1;
  $('brushCursor').style.display='none';
  touches.clear();panning=false;
  if(open){
   toggleLayers(false);menu(false);closeFiles();toggleExport(false);
   $('viewSize').value=$('size').value;range($('viewSize'));
   setMode('pan');
  }else{
   art.style.cursor=tool==='move'?'default':'crosshair';
   mode='pan';sync();
  }
  freehandId=null;layout();
  $(open?'viewMore':'expand').focus({preventScroll:true});
 }
 function midpoint(){
  const [a,b]=touches.values();
  if(!b)return {...a,d:1};
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
 }
 const isUI=e=>e.target.closest('button,input,select,label,.viewGlass');
 studio.addEventListener('pointerdown',e=>{
  if(!active()||isUI(e)||e.button!==0)return;
  if(mode!=='pan'&&e.pointerType!=='touch')return;
  if(touches.size>=2||line&&line.pointerType!=='touch'){e.stopPropagation();return}
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(mode!=='pan'&&touches.size===1&&!panning)return;
  e.preventDefault();e.stopPropagation();
  // A second finger turns a pending touch stroke into navigation. Restore
  // the mask before panning, so a pinch can never leave a stray dot.
  if(line)cancelInteraction();
  panning=true;
  for(const id of touches.keys())if(!studio.hasPointerCapture(id))studio.setPointerCapture(id);
  art.style.cursor='grabbing';
 },true);
 studio.addEventListener('pointermove',e=>{
  if(!active()||!touches.has(e.pointerId))return;
  const from=midpoint();
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(!panning)return;
  e.stopPropagation();
  const to=midpoint();magnify(scale*to.d/from.d,from,to);
 },true);
 function up(e){
  if(!touches.delete(e.pointerId))return;
  if(!touches.size){
   panning=false;art.style.cursor=mode==='pan'?'grab':'crosshair';
  }
 }
 for(const event of ['pointerup','pointercancel'])studio.addEventListener(event,up,true);
 studio.addEventListener('lostpointercapture',e=>{
  if(e.target===studio)up(e);
 });
 studio.addEventListener('wheel',e=>{
  if(!active()||isUI(e))return;
  e.preventDefault();
  if(!line&&!panning)magnify(scale*Math.exp(-e.deltaY*(e.deltaMode?16:1)*.0015),{x:e.clientX,y:e.clientY});
 },{passive:false});
 art.addEventListener('dblclick',e=>{
  if(active()&&mode==='pan'&&!panning)magnify(scale>1?1:2.5,{x:e.clientX,y:e.clientY});
 });
 $('viewSize').oninput=()=>{$('size').value=$('viewSize').value;range($('size'))};
 for(const b of tools.querySelectorAll('[data-view-tool]'))b.onclick=()=>setMode(b.dataset.viewTool);
 $('viewLess').onclick=()=>{if(!line)magnify(scale/1.4)};
 $('viewMore').onclick=()=>{if(!line)magnify(scale*1.4)};
 $('viewFit').onclick=()=>{if(!line)magnify(1)};
 $('viewUndo').onclick=()=>undo(-1);$('viewRedo').onclick=()=>undo(1);
 $('leaveView').onclick=$('expand').onclick=toggle;
 function key(e){
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
   if(k==='s'){e.preventDefault();saveProject()}
   if(k==='z'||k==='y'){e.preventDefault();undo(e.shiftKey||k==='y'?1:-1)}
   return;
  }
  if(line||panning||e.target.matches('select'))return;
  if(k==='f'){toggle();return}
  if(k==='+'||k==='=')magnify(scale*1.4);
  if(k==='-')magnify(scale/1.4);
  if(k==='0')magnify(1);
  if(['h','b','e'].includes(k))setMode({h:'pan',b:'pen',e:'eraser'}[k]);
  if(mode==='pan'&&!e.target.matches('input')){
   const dir={arrowleft:[1,0],arrowright:[-1,0],arrowup:[0,1],arrowdown:[0,-1]}[k];
   if(dir){e.preventDefault();x+=dir[0]*34;y+=dir[1]*34;fitBounds()}
  }
 }
 return {active,fitBounds,sync,key,toggle,tool:()=>active()?mode:tool};
})();

// Touch screens have no hovering cursor. Show the true on-screen width
// while adjusting the brush, together with the output pixel diameter.
(()=>{
 const marker=$('brushMeasure');
 let timer;
 const hide=()=>{clearTimeout(timer);marker.hidden=true};
 function measure(event){
  if(!glass||line||gesture)return;
  const size=+event.currentTarget.value/1080,rect=art.getBoundingClientRect();
  const diameter=size*Math.min(rect.width,rect.height);
  marker.style.width=marker.style.height=diameter+'px';
  marker.firstElementChild.textContent=Math.round(size*shortSide())+' px';
  marker.hidden=false;clearTimeout(timer);timer=setTimeout(hide,700);
 }
 for(const id of ['size','viewSize'])$(id).addEventListener('input',measure);
 studio.addEventListener('pointerdown',hide,true);
 document.addEventListener('keydown',hide);
})();
