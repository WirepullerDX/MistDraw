'use strict';
// Each history entry shares unchanged stamps. Transforms never resample the original ink.
let nextId=0, selectedId=null, gesture=null, freehandId=null;
const presetCache=new Map();
const currentLayers=()=>historyList[index]?.layers||[];
const selectedLayer=()=>currentLayers().find(item=>item.id===selectedId&&!item.hidden&&!item.locked);
const shortSide=()=>Math.min(glass.w,glass.h);

function cropInk(ctx,indexBlocks=false){
 const {width:w,height:h}=ctx.canvas, rgba=ctx.getImageData(0,0,w,h).data;
 const grid=indexBlocks?blockGrid(w,h):null;
 let left=w,top=h,right=-1,bottom=-1;
 for(let i=3;i<rgba.length;i+=4){
  if(!rgba[i])continue;
  const p=i>>2,x=p%w,y=Math.floor(p/w);
  if(grid)grid.cells[(y>>3)*grid.cols+(x>>3)]=1;
  if(rgba[i]<8)continue;
  if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;bottom=y;
 }
 if(right<0)return null;
 const stamp=surface(right-left+1,bottom-top+1,true);
 stamp.drawImage(ctx.canvas,-left,-top);
 if(grid)rememberBlocks(stamp.canvas,grid,left,top);
 return {stamp:stamp.canvas,left,top};
}
function preset(pattern,id=++nextId){
 if(!presetCache.has(pattern)){
  const ctx=surface(1440,1080,true);
  drawBase(ctx,{pattern});
  const {stamp,left,top}=cropInk(ctx,true);
  inkRecipes.set(stamp,{pattern,left,top});
  presetCache.set(pattern,{pattern,stamp,name:doodles[pattern][0],x:(left+stamp.width/2)/1440,
   y:(top+stamp.height/2)/1080,extent:Math.max(stamp.width,stamp.height)/1080});
 }
 return {...presetCache.get(pattern),id,angle:0,zoom:1};
}
function geometry(item,view=glass){
 if(item.members)return setBounds(item);
 const factor=Math.min(view.w,view.h)*item.extent*item.zoom/Math.max(item.stamp.width,item.stamp.height);
 const x=item.x*view.w,y=item.y*view.h,angle=item.angle*Math.PI/180;
 const w=factor*item.stamp.width,h=factor*item.stamp.height;
 const cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
 const rx=(w*cos+h*sin)/2,ry=(h*cos+w*sin)/2;
 return {x,y,w,h,angle,factor,rx,ry,left:x-rx,right:x+rx,top:y-ry,bottom:y+ry};
}
function paintLayer(ctx,item,view=glass){
 if(item.hidden)return;
 const g=geometry(item,view);
 ctx.save();ctx.translate(g.x,g.y);ctx.rotate(g.angle);
 ctx.drawImage(item.stamp,-g.w/2,-g.h/2,g.w,g.h);ctx.restore();
}
function paintScene(layers,dirty,moving=false){
 const ctx=glass.mask;
 if(!moving&&dirty&&layers.length>=4&&(dirty[2]-dirty[0])*(dirty[3]-dirty[1])<glass.w*glass.h*.45){
  // Small brush marks, erasures and nudges don't require redrawing distant
  // ink. Preserve full-canvas sampling coordinates for rotated stamps.
  paintRegion(layers,dirty,14);
  glass.render(dirty);return;
 }
 // A clip can change the sampling origin for a transformed drawImage.
 // Only clip pixel-aligned masks, and always limit the expensive glass
 // pass to the changed area, including for rotated or resized ink.
 const clip=dirty&&layers.every(item=>{
  if(item.hidden)return true;
  const g=geometry(item);
  return !item.angle&&g.factor===1&&Number.isInteger(g.left)&&Number.isInteger(g.top);
 });
 if(clip){
  const [left,top,right,bottom]=dirty;
  ctx.save();ctx.beginPath();
  ctx.rect(Math.floor(left)-14,Math.floor(top)-14,Math.ceil(right-left)+30,Math.ceil(bottom-top)+30);
  ctx.clip();
 }
 ctx.clearRect(0,0,glass.w,glass.h);
 for(const layer of layers)paintLayer(ctx,layer);
 if(clip)ctx.restore();
 if(moving)glass.renderMoving(dirty);
 else glass.render(dirty);
}
function redraw(){
 paintScene(currentLayers());update();
}
function refreshLayers(previous,layers,dirty){
 // Only mutations that alter the pixels need a repaint. A lock or rename is free.
 if(!dirty){
  const byId=new Map(previous.map(l=>[l.id,l]));
  function include(item){
   if(!item||item.hidden)return;
   const {left,top,right,bottom}=geometry(item);
   dirty=dirty?[Math.min(left,dirty[0]),Math.min(top,dirty[1]),Math.max(right,dirty[2]),Math.max(bottom,dirty[3])]:[left,top,right,bottom];
  }
  for(const item of layers){
   const old=byId.get(item.id);byId.delete(item.id);
   if(old&&old.stamp===item.stamp&&item.angle===old.angle&&item.extent===old.extent&&
      item.x===old.x&&item.y===old.y&&item.zoom===old.zoom&&old.hidden===item.hidden)continue;
   include(old);include(item);
  }
  byId.forEach(include);
 }
 if(dirty)paintScene(layers,dirty);
 update();
}
function saveLayers(layers,focus=selectedId,dirty,copies){
 selectedId=focus;
 commit({layers,focus,copies},dirty);
}
function replaceLayer(item){
 if(item.members){
  const changes=new Map(item.members.map(l=>[l.id,l]));
  return currentLayers().map(l=>changes.get(l.id)||l);
 }
 return currentLayers().map(l=>l.id===item.id?item:l);
}
function addLayer(item,layers=currentLayers()){
 if(gesture||line)return;
 setTool('move',false);
 const existing=layers.map(l=>l.example?{...l,example:false}:l);
 saveLayers([...existing,item],item.id);
}
function addPreset(pattern){
 if(!glass)return;
 const item=preset(pattern),layers=currentLayers();
 if(layers.some(l=>!l.hidden)){
  item.extent=.28;
  // Start in a less crowded spot, away from the canvas toolbar.
  const upper=frame.clientHeight<340 ? .39 : .28;
  const places=[[.81,upper],[.19,upper],[.81,.67],[.19,.67],[.5,upper],[.5,.67],[.5,.46]];
  let best=-Infinity;
  for(const [x,y] of places){
   let distance=Infinity;
   for(const layer of layers){
    if(layer.hidden)continue;
    const g=geometry(layer);
    distance=Math.min(distance,Math.hypot((x*glass.w-g.x)/(g.rx+shortSide()*.14),(y*glass.h-g.y)/(g.ry+shortSide()*.14)));
   }
   if(distance>best){best=distance;item.x=x;item.y=y}
  }
 }
 addLayer(item);
}
// An untouched starter illustration yields to the first photo or sketch.
function importLayers(){
 const layers=currentLayers();
 return layers.length===1&&layers[0].example?[]:layers;
}
// Previews and commits share the same transform. Editing an existing layer
// replaces just that instance, even if several copies share its initial stamp.
function importGeometry(base){
 const {stamp,x,y,scale,edit}=base;
 if(edit)return {stamp,x,y,zoom:scale,angle:edit.angle,extent:Math.min(3,edit.extent*(base.growth||1))};
 const k=Math.min(glass.w/stamp.width,glass.h/stamp.height)*scale;
 return {stamp,x,y,zoom:1,angle:0,extent:k*Math.max(stamp.width,stamp.height)/shortSide()};
}
function placeOnGlass(base,model,goalX,goalY){
 // Sample the existing ink and the real on-screen controls at low resolution.
 // The placement stays put while the user edits or drags the new item.
 const g=geometry(model),w=96,h=Math.round(w*glass.h/glass.w),map=surface(w,h,true);
 map.drawImage(glass.mask.canvas,0,0,w,h);
 const box=art.getBoundingClientRect();
 for(const el of [$('ratio'),$('expand'),$('layersButton'),frame.querySelector('.toolbar')]){
  const r=el.getBoundingClientRect();
  map.fillRect((r.left-box.left)*w/box.width,(r.top-box.top)*h/box.height,r.width*w/box.width,r.height*h/box.height);
 }
 const pixels=map.getImageData(0,0,w,h).data;
 const rx=Math.ceil(g.rx*w/glass.w)+1,ry=Math.ceil(g.ry*h/glass.h)+1;
 let best=Infinity;
 for(let y=ry+2;y<=h-ry-2;y+=2)for(let x=rx+2;x<=w-rx-2;x+=2){
  let score=Math.hypot(x/w-goalX,y/h-goalY)*2800;
  for(let row=y-ry;row<y+ry;row++)for(let col=x-rx;col<x+rx;col++)score+=pixels[(row*w+col)*4+3];
  if(score<best){best=score;base.x=x/w;base.y=y/h}
 }
}
function previewImport(ctx,base){
 ctx.save();ctx.scale(ctx.canvas.width/glass.w,ctx.canvas.height/glass.h);
 const layers=base.edit?currentLayers():importLayers();
 for(const layer of layers)if(layer!==base.edit)paintLayer(ctx,layer);
 if(base.stamp)paintLayer(ctx,importGeometry(base));
 ctx.restore();
}
function addImport(base,handDrawn=false){
 const changes=importGeometry(base);
 if(base.edit){
  if(selectedLayer()!==base.edit)return;
  if(Object.keys(changes).every(key=>changes[key]===base.edit[key]))return;
  if(base.stamp!==base.edit.stamp&&handDrawn){
   Object.assign(changes,{pattern:undefined,handDrawn:true,name:'手绘图案'});
  }
  editSelected(changes);
 }else addLayer({id:++nextId,...changes,handDrawn,name:handDrawn?'手绘图案':'照片涂鸦'},importLayers());
}
function editArtwork(){
 const item=selectedLayer();
 if(!item||line||gesture||tool!=='move')return;
 if(item.bundle)splitSelected();
 else if(item.caption)openWords(item);
 else if(photoSources.has(item.stamp))startTrace(null,item);
 else openSketch(item);
}
function editSelected(changes){
 const item=selectedLayer();if(!item||gesture||line)return;
 const target=asTarget(item);
 if(Object.keys(changes).every(k=>changes[k]===target[k]))return;
 const updated=item.bundle?transformSet(target,changes):{...item,...changes,example:false};
 if(item.bundle&&samePose(updated,target))return;
 saveLayers(replaceLayer(updated),item.id);
}
function samePose(a,b){
 return ['x','y','zoom','angle'].every(k=>Math.abs(a[k]-b[k])<1e-10);
}
function addCopies(sources,items){
 setTool('move',false);
 const base=currentLayers().map(l=>l.example?{...l,example:false}:l);
 const copies=new Map(sources.map((source,i)=>[source.id,base.length+i]));
 saveLayers([...base,...layerNames.copies(items,base)],items[0].id,undefined,copies);
}
function duplicateSelected(){
 const item=selectedLayer();if(!item||gesture||line)return;
 if(item.bundle)return copySet(asTarget(item));
 addCopies([item],[{...item,id:++nextId,example:false,x:item.x+(item.x>.8?-.065:.065),y:item.y+(item.y>.8?-.07:.07)}]);
}
function removeSelected(){
 if(!selectedLayer()||gesture||line)return;
 const item=selectedLayer();
 const layers=currentLayers().filter(l=>!isMember(l,item));
 saveLayers(layers,layers.filter(l=>!l.hidden&&!l.locked).at(-1)?.id??null);
}
function setTool(name,autoSelect=true){
 if(gesture||line)return;
 if(name==='eraser'&&tool!=='eraser')erasure.choose();
 tool=name;freehandId=null;
 if(name==='move'&&autoSelect&&!selectedLayer())selectedId=currentLayers().filter(l=>!l.hidden&&!l.locked).at(-1)?.id??null;
 // A selection is UI state, not a new undo step. Undoing the first edit
 // after loading a file should bring the user back to that same layer.
 if(name==='move'&&historyList[index]){
  historyList[index].focus=selectedId;erasure.choose(true);
 }
 for(const id of ['pen','eraser','move'])pressed($(id),name===id);
 $('brushCursor').style.display='none';
 art.style.cursor=name==='move'?'default':'crosshair';
 frame.classList.toggle('moving',name==='move');
 $('zoomTools').hidden=name!=='move';update();
}
function selectItem(item){
 if(gesture||line)return;
 selectedId=item?.id??null;
 setTool('move',false);toggleLayers(false);
}
function positionBounds(g,w,h){
 const sx=w/glass.w,sy=h/glass.h;
 const left=clamp(g.left*sx-5,7,w-27),top=clamp(g.top*sy-5,7,h-27);
 const right=clamp(g.right*sx+5,left+20,w-7),bottom=clamp(g.bottom*sy+5,top+20,h-7);
 Object.assign($('bounds').style,{left:left+'px',top:top+'px',width:(right-left)+'px',height:(bottom-top)+'px'});
 return {w,h,left,right,top,bottom};
}
function showSelection(item=selectedLayer()){
 if(!glass)return;
 item=asTarget(item);
 const active=tool==='move'&&!!item;
 $('selection').hidden=!active;
 $('percent').textContent=active?Math.round(item.zoom*100)+'%':'—';
 $('percent').disabled=!active;
 $('larger').disabled=!active||item.zoom>=(item.limit??4)-1e-8;
 $('smaller').disabled=!active||item.zoom<=(item.minZoom??.1)+1e-8;
 if(!active)return;
 const edit=$('editInk'),kind=item.bundle?'bundle':item.caption?'text':'ink';
 if(edit.dataset.kind!==kind){
  edit.dataset.kind=kind;
  edit.title=item.bundle?'拆分组合':item.caption?'编辑文字':'编辑图案';
  edit.setAttribute('aria-label',edit.title);
  edit.innerHTML=icon(item.bundle?'ungroup':'pen')+'<span>'+(item.bundle?'拆分':'编辑')+'</span>';
 }
 const {w,h,left,right,top,bottom}=positionBounds(geometry(item),frame.clientWidth,frame.clientHeight);
 const narrow=window.innerWidth<=690;
 const centered=(left+right)/2>220&&(left+right)/2<w-(frame.classList.contains('compact')?220:265);
 const ceiling=centered?10:narrow?49:65,floor=h-(narrow?5:frame.classList.contains('compact')?62:90);
 const menuY=top-51>=ceiling?top-51:bottom+51<=floor?bottom+13:top+10;
 Object.assign($('objectTools').style,{left:clamp((left+right)/2,97,w-97)+'px',top:clamp(menuY,ceiling,floor-38)+'px'});
}
function hitTest(p,hover=false){
 const x=p[0]*glass.w,y=p[1]*glass.h;
 const padding=7*glass.w/Math.max(1,frame.clientWidth);
 const active=selectedLayer();
 if(active){
  const g=geometry(asTarget(active));
  // Give a selection made from the list a draggable center even under other artwork.
  if(Math.abs(x-g.x)<g.rx*.4+padding&&Math.abs(y-g.y)<g.ry*.4+padding)return active;
 }
 let fallback=null;
 const layers=currentLayers();
 for(let i=layers.length-1;i>=0;i--){
  const layer=layers[i];
  if(layer.hidden||layer.locked)continue;
  const g=geometry(layer),dx=x-g.x,dy=y-g.y;
  const u=dx*Math.cos(g.angle)+dy*Math.sin(g.angle)+g.w/2;
  const v=-dx*Math.sin(g.angle)+dy*Math.cos(g.angle)+g.h/2;
  if(u<-padding||u>g.w+padding||v<-padding||v>g.h+padding)continue;
  // Only a press needs to disambiguate ink from overlapping transparent
  // regions. Cursor feedback never needs a synchronous canvas readback.
  if(hover)return layer;
  const r=Math.min(40,Math.ceil(padding/g.factor));
  const data=layer.stamp.getContext('2d').getImageData(Math.floor(u/g.factor)-r,Math.floor(v/g.factor)-r,2*r+1,2*r+1).data;
  for(let k=3;k<data.length;k+=4)if(data[k]>30)return layer;
  if(!fallback||layer.id===selectedId)fallback=layer;
 }
 return fallback;
}
function bearing(a,b){
 return Math.atan2((b[1]-a[1])*glass.h,(b[0]-a[0])*glass.w);
}
const normalizeAngle=angle=>((angle%360)+360)%360;
function rotateSelected(delta){
 const item=asTarget(selectedLayer());
 if(item)editSelected({angle:normalizeAngle(item.angle+delta)});
}
function beginTransform(e,scaling=false,turning=false){
 if(line||e.button!==0||studio.classList.contains('expanded'))return;
 if(gesture){
  if(gesture.turning||e.pointerType!=='touch'||gesture.pinch||gesture.id===e.pointerId)return;
  e.preventDefault();art.setPointerCapture(e.pointerId);
  const first=gesture.lastPoint,second=pointer(e);
  gesture.pinch={id:e.pointerId,first,second,start:gesture.latest,center:[(first[0]+second[0])/2,(first[1]+second[1])/2],direction:bearing(first,second),
   distance:Math.max(1,Math.hypot((first[0]-second[0])*glass.w,(first[1]-second[1])*glass.h))};
  return;
 }
 const p=pointer(e),hit=scaling||turning?selectedLayer():hitTest(p);
 selectItem(hit);
 if(!hit)return;
 const item=asTarget(hit);
 e.preventDefault();art.setPointerCapture(e.pointerId);
 const g=geometry(item);
 const radius=Math.hypot(p[0]*glass.w-g.x,p[1]*glass.h-g.y);
 gesture={id:e.pointerId,p,lastPoint:p,item,original:item,latest:item,drawn:item,scaling,turning,
  shift:e.shiftKey,radius:Math.max(1,radius),width:frame.clientWidth,height:frame.clientHeight};
 art.style.cursor=scaling?'nwse-resize':'grabbing';
}
function transform(e){
 if(!gesture){art.style.cursor=hitTest(pointer(e),true)?'grab':'default';return}
 const {p,item,scaling,radius,pinch,width,height,turning}=gesture;
 if(gesture.id!==e.pointerId&&pinch?.id!==e.pointerId)return;
 const [u,v]=pointer(e),next={...item,example:false};
 if(gesture.id===e.pointerId)gesture.lastPoint=[u,v];
 gesture.guide=false;
 if(turning){
  const dx=(u-p[0])*width,dy=(v-p[1])*height;
  if(!gesture.rotated&&Math.hypot(dx,dy)<4)return;
  gesture.rotated=true;
  const center=[item.x,item.y];
  const delta=bearing(center,[u,v])-bearing(center,p);
  const raw=item.angle+(radius*width/glass.w<32?dx:delta*180/Math.PI);
  const closest=Math.round(raw/90)*90;
  const snapped=!e.altKey&&Math.abs(closest-raw)<2;
  next.angle=normalizeAngle(e.shiftKey?Math.round(raw/15)*15:snapped?closest:Math.round(raw));
 }else if(pinch){
  if(e.pointerId===pinch.id)pinch.second=[u,v];else pinch.first=[u,v];
  const {first:a,second:b,start,center,distance}=pinch;
  const length=Math.hypot((a[0]-b[0])*glass.w,(a[1]-b[1])*glass.h);
  next.zoom=clamp(start.zoom*length/distance,start.minZoom??.1,start.maxZoom??4);
  const k=next.zoom/start.zoom;
  // Ignore a slight twist during a straight pinch. Rotate the layer's center
  // around the fingers, in canvas pixels rather than aspect-dependent units.
  const turn=bearing(a,b)-pinch.direction;
  const deg=Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI;
  next.angle=Math.abs(deg)<4?start.angle:normalizeAngle(Math.round(start.angle+deg));
  const rotation=(next.angle-start.angle)*Math.PI/180;
  const cos=Math.cos(rotation),sin=Math.sin(rotation);
  const x=(start.x-center[0])*glass.w*k,y=(start.y-center[1])*glass.h*k;
  next.x=clamp((a[0]+b[0])/2+(x*cos-y*sin)/glass.w,0,1);
  next.y=clamp((a[1]+b[1])/2+(x*sin+y*cos)/glass.h,0,1);
 }else if(scaling){
  const distance=Math.hypot((u-item.x)*glass.w,(v-item.y)*glass.h);
  next.zoom=clamp(item.zoom*distance/radius,item.minZoom??.1,item.maxZoom??4);
 }else{
  next.x=clamp(item.x+u-p[0],0,1);next.y=clamp(item.y+v-p[1],0,1);
  if(!e.altKey){
   // Align the visible bounds, even if a group has more ink on one side.
   const g=item.members?geometry(item):null;
   const dx=next.x-.5+(g?(g.left+g.right)/(2*glass.w)-item.x:0);
   const dy=next.y-.5+(g?(g.top+g.bottom)/(2*glass.h)-item.y:0);
   const gap=e.pointerType==='touch'?5:4;
   if(Math.abs(dx*width)<=gap)next.x-=dx;
   if(Math.abs(dy*height)<=gap)next.y-=dy;
   gesture.guide=true;
  }
 }
 gesture.latest=item.members?transformSet(item,next):next;
 if(!gesture.frame)gesture.frame=requestAnimationFrame(paintTransform);
}
// A stationary layer can be expensive to resample, especially after rotation.
// Build its contribution once per drag and reuse one canvas across gestures.
// Avoid allocating that surface for simple drawings with just a few marks.
function cacheStationary(target){
 const layers=currentLayers();
 if(layers.length-(target.members?.length||1)<3)return null;
 const fixed=[];
 let cost=0,above=false;
 for(const layer of layers){
  if(layer.hidden)continue;
  if(isMember(layer,target)){above=true;continue}
  if(above)gesture.reorder=true;
  fixed.push(layer);
  const g=geometry(layer);
  cost+=Math.min(glass.w,g.w)*Math.min(glass.h,g.h);
 }
 if(fixed.length<3||(fixed.length<12&&cost<140000))return null;
 return fixedMask(fixed).canvas;
}
function fixedMask(fixed){
 const ctx=glass.stationary??=surface(glass.w,glass.h,true);
 const saved=glass.fixedKeys;
 if(saved&&saved.length===fixed.length&&fixed.every((l,i)=>saved.keys.get(l)===i))return ctx;
 ctx.clearRect(0,0,glass.w,glass.h);
 for(const layer of fixed)paintLayer(ctx,layer);
 glass.fixedKeys={length:fixed.length,keys:new WeakMap(fixed.map((l,i)=>[l,i]))};
 return ctx;
}
function scratchMask(){
 return glass.scratchMask??=surface(glass.w,glass.h,true);
}
function paintRegion(layers,[left,top,right,bottom],pad,moving){
 const ctx=glass.mask;
 const x=Math.max(0,Math.floor(left)-pad),y=Math.max(0,Math.floor(top)-pad);
 const w=Math.min(glass.w,Math.ceil(right)+pad)-x,h=Math.min(glass.h,Math.ceil(bottom)+pad)-y;
 if(w<=0||h<=0)return;
 const overlap=[];
 let moved=false,reorder=false;
 for(const layer of layers){
  if(layer.hidden)continue;
  const bounds=geometry(layer);
  if(bounds.right<x-2||bounds.left>x+w+2||bounds.bottom<y-2||bounds.top>y+h+2)continue;
  if(moving&&isMember(layer,moving))moved=true;
  else if(moved)reorder=true;
  overlap.push(layer);
 }
 // A moving layer rendered last already has the correct order if nothing
 // else overlaps it from above. The rest of the cached mask is exact.
 if(moving&&!reorder)return;
 const coverage=moving&&overlap.length>4&&w*h<900000?movingCoverage(moving,x,y,w,h):null;
 const scratch=scratchMask();
 scratch.clearRect(x,y,w,h);
 for(const layer of overlap){
  if(!coverage||isMember(layer,moving)||coverage.touches(layer))paintLayer(scratch,layer);
 }
 for(const [u,v,sw,sh] of coverage?.spans||[[x,y,w,h]]){
  ctx.clearRect(u,v,sw,sh);
  ctx.drawImage(scratch.canvas,u,v,sw,sh,u,v,sw,sh);
 }
 if(!moving)return;
 const prev=glass.movingRect;
 glass.movingRect=prev?[Math.min(prev[0],x),Math.min(prev[1],y),Math.max(prev[2],x+w),Math.max(prev[3],y+h)]:[x,y,x+w,y+h];
}
function paintTransform(){
 if(!gesture)return;
 gesture.frame=0;
 const next=gesture.latest;
 const a=geometry(gesture.drawn),b=geometry(next);
 gesture.drawn=next;
 frame.classList.toggle('centerX',!!gesture.guide&&Math.abs(b.left+b.right-glass.w)<.01);
 frame.classList.toggle('centerY',!!gesture.guide&&Math.abs(b.top+b.bottom-glass.h)<.01);
 const label=$('transformLabel');
 label.hidden=!(gesture.turning||gesture.pinch||gesture.scaling);
 if(!label.hidden){
  const deg=Math.round(next.angle>180?next.angle-360:next.angle);
  const size=Math.round(next.zoom*100)+'%';
  label.textContent=gesture.turning?deg+'°':gesture.pinch?size+' · '+deg+'°':size;
 }
 frame.classList.add('transforming');
 // The object menu is hidden during a drag. Only the bounds and percent
 // need to change. Don't force a second browser layout on every frame.
 gesture.width??=frame.clientWidth;gesture.height??=frame.clientHeight;
 positionBounds(b,gesture.width,gesture.height);
 const percent=Math.round(next.zoom*100)+'%';
 if($('percent').textContent!==percent)$('percent').textContent=percent;
 const dirty=[Math.min(a.left,b.left),Math.min(a.top,b.top),Math.max(a.right,b.right),Math.max(a.bottom,b.bottom)];
 if(gesture.fixed===undefined)gesture.fixed=cacheStationary(next);
 if(!gesture.fixed&&currentLayers().length>1){paintScene(replaceLayer(next),dirty,true);return}
 // Only the previous footprint needs to be restored. All other pixels
 // already hold the stationary layers in their original order.
 const x=Math.max(0,Math.floor(a.left)-3),y=Math.max(0,Math.floor(a.top)-3);
 const w=Math.min(glass.w,Math.ceil(a.right)+3)-x,h=Math.min(glass.h,Math.ceil(a.bottom)+3)-y;
 const ctx=glass.mask;
 ctx.clearRect(x,y,w,h);
 if(gesture.fixed)ctx.drawImage(gesture.fixed,x,y,w,h,x,y,w,h);
 if(next.members)for(const l of next.members)paintLayer(ctx,l);
 else paintLayer(ctx,next);
 glass.renderMoving(dirty);
}
function endTransform(e){
 if(!gesture)return;
 const {pinch,latest,original:item}=gesture;
 if(pinch){
  if(gesture.id!==e.pointerId&&pinch.id!==e.pointerId)return;
  const releasedFirst=gesture.id===e.pointerId;
  gesture.id=releasedFirst?pinch.id:gesture.id;
  gesture.p=gesture.lastPoint=releasedFirst?pinch.second:pinch.first;
  gesture.pinch=null;gesture.item=latest;gesture.scaling=false;
  return;
 }
 if(gesture.id!==e.pointerId)return;
 if(gesture.turning&&!gesture.rotated){
  const step=gesture.shift?-15:15;
  gesture=null;art.style.cursor='grab';
  rotateSelected(step);return;
 }
 if(gesture.frame){cancelAnimationFrame(gesture.frame);paintTransform()}
 const changed=latest!==item&&!samePose(latest,item);
 const final=changed?replaceLayer(latest):currentLayers();
 if(gesture.fixed&&gesture.reorder){
  const g=geometry(latest);
  paintRegion(final,[g.left,g.top,g.right,g.bottom],3,latest);
 }
 glass.finishMove();
 gesture=null;
 clearTransformUI();art.style.cursor='grab';
 if(changed){
  // The final pointer move has already rendered the pixels.
  record(snapshot(final,item.id));update();
  if(motion.snapshot()!==historyList[index].motion)motion.restore(historyList[index].motion);
  else motion.rendered();
 }else showSelection();
}
function clearTransformUI(){
 frame.classList.remove('transforming','centerX','centerY');
 $('transformLabel').hidden=true;
}
function cancelInteraction(){
 if(line?.tool==='wipe'){motion.endWipe(false);return}
 const ids=[line?.id,gesture?.id,gesture?.pinch?.id];
 if(gesture?.frame)cancelAnimationFrame(gesture.frame);
 line=gesture=null;
 for(const id of ids)if(id!==undefined&&art.hasPointerCapture(id))art.releasePointerCapture(id);
 clearTransformUI();studio.classList.remove('drawing');
 art.style.cursor=tool==='move'?'default':'crosshair';
 redraw();
}
function zoomBy(factor){
 const item=asTarget(selectedLayer());
 if(item)editSelected({zoom:clamp(item.zoom*factor,item.minZoom??.1,item.maxZoom??4)});
}
function toggleLayers(open){
 $('layersMenu').hidden=!open;$('layersButton').setAttribute('aria-expanded',open);
 if(open)listLayers();
}
function listLayers(){
 const list=$('layersList');
 const scroll=list.scrollTop;
 list.replaceChildren();
 if(!currentLayers().length)list.textContent='还没有图案';
 const rows=layerSets();
 $('renameLayers').disabled=!rows.length;
 $('groupLayers').hidden=rows.length<2;
 for(const members of rows){
  const layer=members[0],active=members.some(l=>l.id===selectedId);
  const row=document.createElement('div');
  const select=button(row,setName(members),()=>selectItem(layer));
  setTitle(select,members);
  const changeStatus=property=>{
   if(gesture||line)return;
   freehandId=null;
   const enabled=!layer[property];
   const layers=currentLayers().map(l=>isMember(l,layer)?{...l,example:false,[property]:enabled}:l);
   saveLayers(layers,enabled&&active?null:selectedId);
  };
  select.disabled=!!(layer.hidden||layer.locked);
  const lock=button(row,layer.locked?'解锁图案':'锁定图案',()=>changeStatus('locked'));
  lock.innerHTML=icon(layer.locked?'lock':'unlock');
  pressed(lock,!!layer.locked);
  pressed(select,active&&tool==='move');
  const toggle=button(row,layer.hidden?'显示图案':'隐藏图案',()=>changeStatus('hidden'));
  toggle.innerHTML=icon(layer.hidden?'eyeOff':'eye');
  list.append(row);
 }
 list.scrollTop=scroll;
}
// Cut ink in each visible layer's local coordinates. Moving it later carries the cut with it.
function eraseStroke(stroke){
 const path=new Path2D(),d=stroke.size*shortSide()/1080;
 let x0=glass.w,x1=0,y0=glass.h,y1=0;
 stroke.points.forEach(([u,v],i)=>{
  const x=u*glass.w,y=v*glass.h;
  x0=Math.min(x0,x-d);x1=Math.max(x1,x+d);y0=Math.min(y0,y-d);y1=Math.max(y1,y+d);
  if(!i)path.moveTo(x,y);
  path.lineTo(x+.01,y);
 });
 let inflation=3;
 const layers=currentLayers().flatMap(item=>{
  const g=geometry(item);
  if(!erasure.matches(item,stroke.scope)||x0>g.right||x1<g.left||y0>g.bottom||y1<g.top)return [item];
  const {width:w,height:h}=item.stamp,ctx=surface(w,h,true);
  ctx.drawImage(item.stamp,0,0);
  ctx.translate(w/2,h/2);ctx.rotate(-g.angle);ctx.scale(1/g.factor,1/g.factor);ctx.translate(-g.x,-g.y);
  ctx.globalCompositeOperation='destination-out';ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=d;
  ctx.stroke(path);
  // The transformed brush cannot touch pixels outside its rotated bounds.
  const cos=Math.cos(g.angle),sin=Math.sin(g.angle),k=1/g.factor;
  const cx=((x0+x1)/2-g.x)*k,cy=((y0+y1)/2-g.y)*k;
  const u=cx*cos+cy*sin+w/2,v=cy*cos-cx*sin+h/2;
  const rx=(Math.abs(cos)*(x1-x0)+Math.abs(sin)*(y1-y0))*k/2+2;
  const ry=(Math.abs(cos)*(y1-y0)+Math.abs(sin)*(x1-x0))*k/2+2;
  const left=Math.max(0,Math.floor(u-rx)),top=Math.max(0,Math.floor(v-ry));
  const width=Math.min(w,Math.ceil(u+rx))-left,height=Math.min(h,Math.ceil(v+ry))-top;
  if(width<=0||height<=0)return [item];
  const before=item.stamp.getContext('2d').getImageData(left,top,width,height).data;
  const after=ctx.getImageData(left,top,width,height).data;
  let changed=false,visible=false;
  for(let i=3;i<after.length;i+=4){
   if(before[i]!==after[i])changed=true;
   if(after[i]>=8)visible=true;
   if(changed&&visible)break;
  }
  if(!changed)return [item];
  inflation=Math.max(inflation,Math.ceil(g.factor*3));
  if(!visible){
   if(width===w&&height===h)return [];
   const all=ctx.getImageData(0,0,w,h).data;
   for(let i=3;i<all.length;i+=4)if(all[i]>=8){visible=true;break}
   if(!visible)return [];
  }
  rememberCuts(item,ctx.canvas,path,ctx.getTransform(),d);
  preserveOrder(item.stamp,ctx.canvas);
  return [{...item,stamp:ctx.canvas,example:false}];
 });
 const dirty=[x0-inflation,y0-inflation,x1+inflation,y1+inflation];
 if(layers.length===currentLayers().length&&layers.every((l,i)=>l===currentLayers()[i])){paintScene(layers,dirty);return}
 const survivors=cleanSets(layers);
 saveLayers(survivors,survivors.some(l=>l.id===selectedId)?selectedId:null,dirty);
}
function storeStroke(stroke){
 if(stroke.tool==='eraser'){freehandId=null;eraseStroke(stroke);return}
 const layers=currentLayers(),last=layers.at(-1);
 const merge=last&&last.id===freehandId&&!last.hidden&&!last.locked;
 // Rasterize a stroke in local coordinates. The rest of the editor may contain
 // millions of pixels, none of which need to be read for a small brush mark.
 const {w,h}=stroke;
 const radius=stroke.size*shortSide()/2160+3;
 let x0=w,y0=h,x1=0,y1=0;
 for(const [u,v] of stroke.points){
  const x=u*w,y=v*h;
  x0=Math.min(x0,x-radius);x1=Math.max(x1,x+radius);
  y0=Math.min(y0,y-radius);y1=Math.max(y1,y+radius);
 }
 const [u,v]=stroke.points.at(-1);
 if(stroke.size>=12&&stroke.points.length>=6){
  x0=Math.min(x0,u*w-radius*2);x1=Math.max(x1,u*w+radius*2);
  y1=Math.max(y1,v*h+radius*9);
 }
 x0=clamp(Math.floor(x0),0,w);y0=clamp(Math.floor(y0),0,h);
 x1=clamp(Math.ceil(x1),0,w);y1=clamp(Math.ceil(y1),0,h);
 if(x1<=x0||y1<=y0){redraw();return}
 const ctx=surface(x1-x0,y1-y0,true);
 ctx.translate(-x0,-y0);
 stroke.points.forEach((p,i)=>segment(ctx,stroke.points[i-1]||p,p,stroke));
 finishLine(ctx,stroke);
 const ink=cropInk(ctx);
 if(!ink){paintScene(layers,[x0,y0,x1,y1]);return}
 let stamp=ink.stamp,left=ink.left+x0,top=ink.top+y0;
 if(merge){
  const g=geometry(last),oldLeft=Math.round(g.left),oldTop=Math.round(g.top);
  const l=Math.min(left,oldLeft),t=Math.min(top,oldTop);
  const joined=surface(Math.max(oldLeft+last.stamp.width,left+stamp.width)-l,
                       Math.max(oldTop+last.stamp.height,top+stamp.height)-t,true);
  joined.drawImage(last.stamp,oldLeft-l,oldTop-t);
  joined.drawImage(stamp,left-l,top-t);
  stamp=joined.canvas;left=l;top=t;
 }
 const pen=inkRecorder(stamp);
 if(merge){
  const g=geometry(last);
  pen.append(last.stamp,Math.round(g.left)-left,Math.round(g.top)-top);
 }
 pen.stroke(stroke.points,w,h,left,top);pen.finish();
 const id=merge?last.id:++nextId;
 const item={stamp,id,angle:0,zoom:1,reveal:merge?last.reveal:undefined,alias:merge?last.alias:undefined,name:'自由绘制',extent:Math.max(stamp.width,stamp.height)/shortSide(),
  x:(left+stamp.width/2)/w,y:(top+stamp.height/2)/h};
 freehandId=id;
 saveLayers(merge?replaceLayer(item):[...layers,item],id,[x0,y0,x1,y1]);
}
function setupLayers(){
 for(const id of ['move','pen','eraser'])$(id).onclick=()=>setTool(id);
 document.querySelectorAll('.corner').forEach(el=>el.onpointerdown=e=>beginTransform(e,true));
 $('editInk').onclick=editArtwork;
 $('duplicate').onclick=duplicateSelected;$('remove').onclick=removeSelected;
 $('turn').onpointerdown=e=>beginTransform(e,false,true);
 $('turn').onclick=e=>{if(!e.detail)rotateSelected(e.shiftKey?-15:15)};
 $('smaller').onclick=()=>zoomBy(1/1.15);$('larger').onclick=()=>zoomBy(1.15);
 $('percent').onclick=()=>editSelected({zoom:1});
 $('layersButton').onclick=()=>toggleLayers($('layersMenu').hidden);
 $('closeLayers').onclick=()=>toggleLayers(false);
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#layersMenu,#layersButton'))toggleLayers(false)});
}
