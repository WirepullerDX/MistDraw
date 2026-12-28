'use strict';
// Only a live import can see the original photograph. Saved traces expose
// their selected, reduced grayscale grid, even when selecting a second time.
const subjectPicker=(()=>{
 const dialog=$('subject'),canvas=$('region'),ctx=canvas.getContext('2d');
 const lens=$('regionLoupe'),magnified=lens.getContext('2d');
 const full=[0,0,1,1],whole=r=>r.every((n,i)=>n===full[i]);
 const initial=()=>({box:full,shape:null,mode:'box'});
 let image,source,applied,area,drag,preview,frameId,history,step,color,completed,waiting;
 function reset(img,data){
  image=img;source=data;color=!!img;applied=initial();
  completed=[];waiting=false;
  $('pickRegion').querySelector('span').textContent='选取主体';
 }
 function release(){
  image=source=preview=drag=history=applied=area=completed=null;waiting=false;
 }
 function grayscale(){
  const {w,h,lum}=source,c=surface(w,h,true),pixels=c.createImageData(w,h);
  for(let i=0;i<lum.length;i++){
   const j=i*4;
   pixels.data[j]=pixels.data[j+1]=pixels.data[j+2]=lum[i];
   pixels.data[j+3]=255;
  }
  c.putImageData(pixels,0,0);
  return c.canvas;
 }
 function drawSource(out,rect,data){
  if(!image)image=grayscale();
  const [l,t,r,b]=rect,w=(r-l)*image.width,h=(b-t)*image.height;
  const k=1024/Math.max(w,h);
  out.width=Math.max(1,Math.round(k*w));out.height=Math.max(1,Math.round(k*h));
  const c=out.getContext('2d');
  c.fillStyle=data.inverted?'#161a27':'white';c.fillRect(0,0,out.width,out.height);
  c.imageSmoothingQuality='high';
  c.drawImage(image,l*image.width,t*image.height,w,h,0,0,out.width,out.height);
  if(data.clip){
   // Never display pixels outside a previously committed freehand region.
   const alpha=surface(data.w,data.h,true),mask=alpha.createImageData(data.w,data.h);
   for(let i=0;i<data.clip.length;i++)mask.data[i*4+3]=data.clip[i]?0:255;
   alpha.putImageData(mask,0,0);
   c.save();c.globalCompositeOperation='destination-out';c.imageSmoothingEnabled=false;
   c.drawImage(alpha.canvas,0,0,out.width,out.height);c.restore();
  }
 }
 function original(out){drawSource(out,applied.box,traceSource)}
 // A saved erase path is in the old stamp's coordinates, including the
 // 16-pixel stroke margin. Reframe it along with the reduced source.
 function reframe(mask){
  if(!mask||color)return null;
  if(source.lum===traceSource.lum)return mask;
  const [l,t,r,b]=applied.box;
  const {w,h}=traceSource;
  const sx=w/((r-l)*source.w),sy=h/((b-t)*source.h);
  const c=surface(w+32,h+32,true);
  c.drawImage(mask,16-(16+l*source.w)*sx,16-(16+t*source.h)*sy,mask.width*sx,mask.height*sy);
  return c.canvas;
 }
 function shapePath(box,shape){
  const [l,t,r,b]=box,w=canvas.width,h=canvas.height,path=new Path2D();
  if(!shape)path.rect(l*w,t*h,(r-l)*w,(b-t)*h);
  else{
   for(const [u,v] of shape)path.lineTo((l+u*(r-l))*w,(t+v*(b-t))*h);
   path.closePath();
  }
  return path;
 }
 function hint(){
  if(waiting&&whole(area.box)&&!area.shape)return '已添加 '+completed.length+' 个图案。请再选一处，或关闭结束。';
  return area.mode==='box'?'拖出选框，框内拖动可移动，拖四角缩放。':
   area.shape?'圈内拖动可移动，拖四角缩放，圈外重画。':'沿主体边缘画一圈，松手后自动闭合。';
 }
 // Magnify only the current contact point. Keep the lens in the opposite
 // corner and use hysteresis so a stroke near the middle won't flip it.
 function loupe(){
  if(!drag||drag.cursor==='move'){lens.hidden=true;return}
  const [x,y]=drag.at;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const size=Math.min(118,Math.round(Math.min(w,h)*.36));
  if(size<64){lens.hidden=true;return}
  if(drag.left===undefined)drag.left=x>.5;
  if(x>.61)drag.left=true;
  if(x<.39)drag.left=false;
  const side=lens.width,diameter=size*canvas.width/w/2.65;
  magnified.clearRect(0,0,side,side);
  magnified.drawImage(canvas,x*canvas.width-diameter/2,y*canvas.height-diameter/2,diameter,diameter,0,0,side,side);
  magnified.save();magnified.translate(side/2,side/2);
  magnified.beginPath();
  for(let i=0;i<4;i++){
   magnified.moveTo(0,10);magnified.lineTo(0,29);magnified.rotate(Math.PI/2);
  }
  magnified.lineCap='round';magnified.strokeStyle='white';magnified.lineWidth=8;magnified.stroke();
  magnified.strokeStyle='#233286';magnified.lineWidth=4;magnified.stroke();
  magnified.restore();
  lens.style.width=lens.style.height=size+'px';
  lens.style.left=canvas.offsetLeft+(drag.left?8:w-size-8)+'px';
  lens.style.top=canvas.offsetTop+8+'px';
  lens.hidden=false;
 }
 function display(){
  frameId=0;
  if(!preview||!dialog.open)return;
  const {width:w,height:h}=canvas,px=w/(canvas.clientWidth||w);
  ctx.clearRect(0,0,w,h);ctx.drawImage(preview,0,0);
  if(completed.length){
   ctx.save();ctx.lineWidth=1.5*px;ctx.setLineDash([4*px,4*px]);
   ctx.fillStyle='#535de324';ctx.strokeStyle='#394ca9b0';
   for(const old of completed.slice(-16)){
    const path=shapePath(old.box,old.shape);
    ctx.fill(path,'evenodd');ctx.stroke(path);
   }
   ctx.restore();
  }
  const trace=drag?.path;
  const {box,shape,mode}=area;
  const [l,t,r,b]=box;
  const path=trace?shapePath(full,trace):shapePath(box,shape);
  if(!trace||trace.length>=3){
   const shade=new Path2D();shade.rect(0,0,w,h);shade.addPath(path);
   ctx.fillStyle='#0b1024a8';ctx.fill(shade,'evenodd');
  }
  ctx.save();ctx.lineJoin='round';
  if(mode==='box'||shape||trace){
   ctx.lineWidth=3*px;ctx.strokeStyle='white';ctx.stroke(path);
   ctx.lineWidth=1.5*px;ctx.strokeStyle='#5162ea';ctx.setLineDash([5*px,4*px]);ctx.stroke(path);
  }
  if(!trace&&(shape||mode==='box')){
   if(shape){
    ctx.strokeStyle='#ffffffbf';ctx.lineWidth=px;ctx.strokeRect(l*w,t*h,(r-l)*w,(b-t)*h);
   }
   ctx.setLineDash([]);ctx.fillStyle='white';ctx.strokeStyle='#5264eb';ctx.lineWidth=px*2;
   for(const x of [l*w,r*w])for(const y of [t*h,b*h]){
    ctx.beginPath();
    ctx.arc(clamp(x,px*6,w-px*6),clamp(y,px*6,h-px*6),px*5,0,Math.PI*2);
    ctx.fill();ctx.stroke();
   }
  }
  ctx.restore();loupe();
 }
 function queue(){if(!frameId)frameId=requestAnimationFrame(display)}
 function sync(text=hint()){
  pressed($('boxMode'),area.mode==='box');pressed($('lassoMode'),area.mode==='lasso');
  $('regionUndo').disabled=step===0;$('regionRedo').disabled=step===history.length-1;
  $('subjectHint').textContent=text;
  $('useRegion').disabled=!area.shape&&(area.mode==='lasso'||waiting&&whole(area.box));
  queue();
 }
 function changed(a,b){
  return a.shape!==b.shape||a.box.some((n,i)=>n!==b.box[i]);
 }
 function push(next){
  area=next;
  if(area.mode!==history[step].mode||changed(area,history[step])){
   history.splice(++step);history.push(area);
   if(history.length>40){history.shift();step--}
  }
  sync();
 }
 function undo(n){
  if(drag||!history[step+n])return;
  step+=n;area=history[step];sync();
 }
 const point=e=>{
  const r=canvas.getBoundingClientRect();
  return [unit((e.clientX-r.left)/r.width),unit((e.clientY-r.top)/r.height)];
 };
 function handle(x,y){
  const [l,t,r,b]=area.box;
  if(area.mode==='lasso'&&!area.shape)return {cursor:'crosshair'};
  const left=x-l<r-x,top=y-t<b-y;
  const dx=Math.abs((left?l:r)-x)*canvas.clientWidth,dy=Math.abs((top?t:b)-y)*canvas.clientHeight;
  if(dx<Math.min(19,(r-l)*canvas.clientWidth*.32)&&dy<Math.min(19,(b-t)*canvas.clientHeight*.32)){
   return {cursor:left===top?'nwse-resize':'nesw-resize',anchor:[left?r:l,top?b:t]};
  }
  if(area.shape){
   if(ctx.isPointInPath(shapePath(area.box,area.shape),x*canvas.width,y*canvas.height,'evenodd'))return {cursor:'move'};
   return {cursor:'crosshair'};
  }
  if(!whole(area.box)&&x>=l&&x<=r&&y>=t&&y<=b)return {cursor:'move'};
  return {cursor:'crosshair',anchor:[x,y]};
 }
 function moved(box,dx,dy){
  const [a,b,c,d]=box;
  dx=clamp(dx,-a,1-c);dy=clamp(dy,-b,1-d);
  return [a+dx,b+dy,c+dx,d+dy].map(unit);
 }
 function span(a,b,side){
  const min=Math.min(.15,Math.max(.025,18/side));
  if(Math.abs(a-b)<min)b=unit(a+((b>=a&&a+min<=1)||a<min?min:-min));
  return [Math.min(a,b),Math.max(a,b)];
 }
 function update(e){
  const [x,y]=point(e);
  drag.at=[x,y];
  if(!drag.moved&&Math.hypot((drag.x-x)*canvas.clientWidth,(drag.y-y)*canvas.clientHeight)<2)return;
  drag.moved=true;
  if(drag.path){
   const [u,v]=drag.path.at(-1);
   if(Math.hypot((u-x)*canvas.clientWidth,(v-y)*canvas.clientHeight)<1.15)return;
   if(drag.path.length>=640)drag.path=drag.path.filter((v,i)=>i%2===0);
   drag.path.push([x,y]);
  }else if(drag.anchor){
   const [a,c]=span(drag.anchor[0],x,canvas.clientWidth),[b,d]=span(drag.anchor[1],y,canvas.clientHeight);
   area={...drag.before,box:[a,b,c,d]};
  }else area={...drag.before,box:moved(drag.before.box,x-drag.x,y-drag.y)};
  queue();
 }
 function finish(cancel){
  if(!drag)return;
  const {path,before,id,moved}=drag;drag=null;lens.hidden=true;
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  if(cancel||!moved&&!path){area=before;sync();return}
  if(path){
   let l=1,t=1,r=0,b=0;
   for(const [x,y] of path){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)}
   const shape=path.map(([x,y])=>[(x-l)/(r-l||1),(y-t)/(b-t||1)]);
   const clip=photoTools.selection(60,60,shape);
   if(path.length<3||(r-l)*canvas.clientWidth<6||(b-t)*canvas.clientHeight<6||clip.reduce((n,v)=>n+v,0)<40){
    area=before;sync('范围太小，请沿主体画一圈。');return;
   }
   area={box:[l,t,r,b],shape,mode:'lasso'};
  }
  push(area);
 }
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0||!e.isPrimary)return;
  const [x,y]=point(e),hit=handle(x,y);
  drag={id:e.pointerId,x,y,at:[x,y],before:area,...hit};
  if(!hit.anchor&&hit.cursor!=='move')drag.path=[[x,y]];
  canvas.setPointerCapture(e.pointerId);queue();
 };
 canvas.onpointermove=e=>{
  if(!drag){canvas.style.cursor=handle(...point(e)).cursor;return}
  if(drag.id!==e.pointerId)return;
  const events=drag.path&&e.getCoalescedEvents?.();
  if(events?.length)events.forEach(update);else update(e);
 };
 canvas.onpointerup=e=>{if(drag?.id===e.pointerId){update(e);finish(false)}};
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(drag?.id===e.pointerId)finish(true)};
 dialog.onkeydown=e=>{
  if(e.key==='Escape'&&drag){e.preventDefault();finish(true);return}
  if(drag)return;
  if(e.ctrlKey||e.metaKey){
   const key=e.key.toLowerCase();
   if(key==='z'||key==='y'){e.preventDefault();undo(e.shiftKey||key==='y'?1:-1)}
   return;
  }
  if(e.target!==canvas||area.mode==='lasso'&&!area.shape)return;
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},dir=arrows[e.key];
  const amount=e.shiftKey ? .05 : .01;
  if(dir)push({...area,box:moved(area.box,dir[0]*amount,dir[1]*amount)});
  else if(['+','=','-'].includes(e.key)){
   const d=e.key==='-' ? -.04 : .04;
   if(d<0||Math.min(area.box[2]-area.box[0],area.box[3]-area.box[1])>.1){
    push({...area,box:area.box.map((a,i)=>unit(a+(i<2?d:-d)))});
   }
  }else return;
  e.preventDefault();
 };
 function open(more){
  if(!source||dialog.open)return;
  waiting=more;
  if(more)completed.push(applied);
  area=more?{...initial(),mode:applied.mode}:applied;step=0;history=[area];
  $('subjectTitle').querySelector('span').textContent=more?'再选一处':'选取主体';
  $('wholePhoto').textContent=more?'重画':'全选';
  const close=dialog.querySelector('[data-close]');
  close.title=more?'结束添加，保留已添加的图案':'放弃范围修改';
  close.setAttribute('aria-label',close.title);
  preview=document.createElement('canvas');drawSource(preview,full,source);
  canvas.width=preview.width;canvas.height=preview.height;
  dialog.showModal();sync();canvas.focus({preventScroll:true});
 }
 $('pickRegion').onclick=()=>open(false);
 $('boxMode').onclick=()=>{if(!drag)push({...area,mode:'box',shape:null})};
 $('lassoMode').onclick=()=>{if(!drag&&area.mode!=='lasso')push({...initial(),mode:'lasso'})};
 $('regionUndo').onclick=()=>undo(-1);$('regionRedo').onclick=()=>undo(1);
 $('wholePhoto').onclick=()=>{if(!drag)push(waiting?{...initial(),mode:area.mode}:initial())};
 $('useRegion').onclick=()=>{
  if(drag)return;
  if(!waiting&&!changed(applied,area)){dialog.close();return}
  const all=whole(area.box)&&!area.shape;
  const parent=photoTools.recommend(source);
  const pageTone=source.pageTone??(parent.mode==='edge'?undefined:parent.inverted?'dark':'light');
  const data=all?source:analyzePhoto(image,area.box,area.shape,color?null:source,pageTone);
  if(data.clip&&!data.clip.some(Boolean)){sync('选区没有包含原有内容，请重新选择。');return}
  applied=area;waiting=false;dialog.close();
  $('pickRegion').querySelector('span').textContent=all?'选取主体':'重选范围';
  traceRangeChanged(data,all?null:area.box);
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  lens.hidden=true;magnified.clearRect(0,0,lens.width,lens.height);
  cancelAnimationFrame(frameId);frameId=0;drag=preview=history=null;canvas.width=canvas.height=1;
  if(waiting){waiting=false;$('trace').close()}
 };
 return {reset,release,original,reframe,again:()=>open(true)};
})();
