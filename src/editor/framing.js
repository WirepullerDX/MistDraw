'use strict';
// Store each offset as a proportion of the available overhang, so a change
// in aspect ratio can never leave a gap between the photograph and the edge.
(()=>{
 const dialog=$('framing'),canvas=$('cropPreview'),ctx=canvas.getContext('2d');
 const slider=$('cropZoom'),overlay=$('showInk'),touches=new Map();
 const center={x:.5,y:.5,zoom:1};
 let crop,frameRequest=0;
 const dimensions=()=>{
  const scale=crop.zoom*Math.max(canvas.width/bg.width,canvas.height/bg.height);
  return {x:bg.width*scale/canvas.width-1,y:bg.height*scale/canvas.height-1};
 };
 function draw(){
  frameRequest=0;
  const {width:w,height:h}=canvas;
  ctx.fillStyle='#dce3ea';ctx.fillRect(0,0,w,h);
  cover(ctx,bg,1,crop);
  ctx.save();
  if(overlay.checked){
   ctx.globalAlpha=.63;
   ctx.shadowColor='white';ctx.shadowBlur=4;
   ctx.drawImage(glass.mask.canvas,0,0,w,h);
  }
  ctx.restore();
  ctx.strokeStyle='#ffffffa8';ctx.lineWidth=1.2;
  ctx.shadowColor='#20243577';ctx.shadowBlur=3;
  ctx.beginPath();
  for(const f of [1/3,2/3]){
   ctx.moveTo(w*f,0);ctx.lineTo(w*f,h);
   ctx.moveTo(0,h*f);ctx.lineTo(w,h*f);
  }
  ctx.stroke();ctx.shadowBlur=0;
  const overflow=dimensions();
  $('cropHelp').textContent=Math.max(overflow.x,overflow.y)<.012?'放大后可拖动背景':'拖动背景，双指或滚轮缩放';
 }
 function refresh(){
  slider.value=Math.round(crop.zoom*100);range(slider);
  if(!frameRequest)frameRequest=requestAnimationFrame(draw);
 }
 function shift(x,y,toX,toY,zoom=crop.zoom){
  const old=dimensions(),factor=zoom/crop.zoom;
  crop.zoom=zoom;
  const size=dimensions();
  // Keep the same source pixel underneath the pinch or wheel position.
  if(size.x>1e-6)crop.x=clamp(((crop.x*old.x+x)*factor-toX)/size.x,0,1);
  if(size.y>1e-6)crop.y=clamp(((crop.y*old.y+y)*factor-toY)/size.y,0,1);
  refresh();
 }
 function point(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
 }
 function gesturePoint(){
  const [a,b]=touches.values();
  if(!b)return {...a,length:1};
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,length:Math.max(1,Math.hypot((a.x-b.x)*canvas.clientWidth,(a.y-b.y)*canvas.clientHeight))};
 }
 canvas.onpointerdown=e=>{
  if(touches.size>1||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,point(e));
 };
 canvas.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  const from=gesturePoint();
  touches.set(e.pointerId,point(e));
  const to=gesturePoint();
  shift(from.x,from.y,to.x,to.y,clamp(crop.zoom*to.length/from.length,1,4));
 };
 canvas.onlostpointercapture=e=>touches.delete(e.pointerId);
 canvas.onwheel=e=>{
  e.preventDefault();
  const {x,y}=point(e);
  const delta=e.deltaY*(e.deltaMode?16:1);
  shift(x,y,x,y,clamp(crop.zoom*Math.exp(-delta*.0015),1,4));
 };
 canvas.onkeydown=e=>{
  const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  if(!dir)return;
  e.preventDefault();
  const step=e.shiftKey ? .08 : .01;shift(0,0,step*dir[0],step*dir[1]);
 };
 slider.oninput=()=>shift(.5,.5,.5,.5,+slider.value/100);
 overlay.onchange=refresh;
 $('cropCenter').onclick=()=>{crop={...center};refresh()};
 $('applyCrop').onclick=()=>{
  const old=bgCrop||center;
  if(old.x!==crop.x||old.y!==crop.y||old.zoom!==crop.zoom){
   bgCrop=crop.x===.5&&crop.y===.5&&crop.zoom===1?null:{...crop};
   paint();recordEffects();
  }
  dialog.close();
 };
 $('frameBg').onclick=()=>{
  if(!glass||line||gesture)return;
  canvas.width=glass.w/1.5;canvas.height=glass.h/1.5;
  crop={...(bgCrop||center)};overlay.disabled=!currentLayers().some(l=>!l.hidden);
  refresh();dialog.showModal();
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  touches.clear();cancelAnimationFrame(frameRequest);frameRequest=0;
  canvas.width=canvas.height=1;
 };
})();
