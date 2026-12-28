'use strict';
// Trace on a common working grid to keep the stroke size independent of photo resolution.
function analyzePhoto(img,rect=[0,0,1,1],outline=null,previous=null,pageTone){
 const [x0,y0,x1,y1]=rect;
 const width=img.width*(x1-x0),height=img.height*(y1-y0);
 const ratio=410/Math.max(width,height),w=Math.max(5,Math.round(width*ratio)),h=Math.max(5,Math.round(height*ratio));
 const c=surface(w,h,true);
 c.imageSmoothingQuality='high';c.drawImage(img,x0*img.width,y0*img.height,width,height,0,0,w,h);
 const pixels=c.getImageData(0,0,w,h).data,lum=new Float32Array(w*h);
 const clip=photoTools.selection(w,h,outline,previous,rect);
 let transparent=0,light=0,solid=0,colorful=0,chroma=0;
 for(let i=0;i<w*h;i++){
  const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2],a=pixels[i*4+3];
  const v=lum[i]=.27*r+.62*g+.11*b;
  if(clip&&!clip[i])continue;
  if(a<20)transparent++;
  if(a>=20){
   solid++;if(v>181)light++;
   const s=Math.max(r,g,b)-Math.min(r,g,b);
   chroma+=s;if(s>25)colorful++;
  }
 }
 // A white drawing on a transparent PNG disappears against a white matte.
 // Choose the matte before deciding which polarity and mode to offer.
 const darkMatte=transparent>(solid+transparent)*.25&&light>solid*.75;
 for(let i=0;i<w*h;i++){
  const alpha=pixels[i*4+3]/255;
  lum[i]=Math.round((lum[i]*alpha+(darkMatte?0:255)*(1-alpha))*100)/100;
 }
 photoTools.extend(lum,clip,w,h);
 // A sunset or night scene may have a smooth sky and very few edges,
 // just like a page. Keep only a flag, never the underlying colours.
 const colorScene=colorful>(solid+transparent)*.2&&chroma>(solid+transparent)*22||!!previous?.colorScene;
 const data={lum,w,h,clip,colorScene,pageTone};
 data.inverted=photoTools.recommend(data).inverted;
 return data;
}
function smooth(data,w,h,a,b){
 for(let i=0;i<a.length;i++){
  const x=i%w;
  a[i]=data[i]*.5+data[x?i-1:i]*.25+data[x<w-1?i+1:i]*.25;
 }
 for(let i=0;i<a.length;i++)b[i]=a[i]*.5+a[i>=w?i-w:i]*.25+a[i<a.length-w?i+w:i]*.25;
 return b;
}
function findPeaks(data,rounds){
 const {w,h}=data,n=w*h;
 // Reuse blur levels 2, 5, 8, 11, 14. At most two uncached
 // separable passes are required once these scales have been visited.
 const levels=data.scales??=[data.lum];
 const work=data.work??={row:new Float32Array(n),temp:new Float32Array(n),
  magnitude:new Float32Array(n),dir:new Int16Array(n),values:new Float32Array(n),thin:new Float32Array(n)};
 let start=rounds;
 while(!levels[start])start--;
 let v=levels[start];
 for(let i=start+1;i<=rounds;i++){
  const dest=i%3===2?(levels[i]=new Float32Array(n)):work.temp;
  v=smooth(v,w,h,work.row,dest);
 }
 const {magnitude,dir,values,thin}=work;
 thin.fill(0);
 let count=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,X=v[i+1]-v[i-1],Y=v[i+w]-v[i-w];
  magnitude[i]=Math.sqrt(X*X+Y*Y);
  dir[i]=Math.abs(X)>2.414*Math.abs(Y)?1:Math.abs(Y)>2.414*Math.abs(X)?w:X*Y>0?w+1:w-1;
 }
 for(let i=w+1;i<n-w-1;i++){
  const a=magnitude[i],d=dir[i];
  if(a>1&&a>magnitude[i-d]&&a>=magnitude[i+d]){thin[i]=a;values[count++]=a}
 }
 return {rounds,peaks:values.subarray(0,count).sort(),thin};
}
function contours(data,detail){
 const {w,h}=data,n=w*h,rounds=Math.round(2+13*(1-detail)**2);
 if(data.edges?.rounds!==rounds)data.edges=findPeaks(data,rounds);
 const peaks=data.edges.peaks,thin=data.edges.thin.slice();
 const quantile=peaks[Math.floor((.965-.59*detail)*peaks.length)]||0;
 const cutoff=Math.max(1.2,quantile*(.98-detail*.4),(peaks.at(-1)||0)*(.27-.245*detail));
 const minLen=Math.floor(6+64*(1-detail)**2);
 const mask=new Uint8Array(n),component=data.component??=new Int32Array(n);
 // Hysteresis keeps low contrast curves connected to prominent strokes.
 for(let i=0;i<n;i++){
  if(thin[i]<cutoff)continue;
  let end=1;component[0]=i;thin[i]=0;
  for(let k=0;k<end;k++){
   const p=component[k];
   for(let dy=-w;dy<=w;dy+=w)for(let dx=-1;dx<=1;dx++){
    const j=p+dy+dx;
    if(thin[j]>cutoff*.41){thin[j]=0;component[end++]=j}
   }
  }
  if(end>=minLen)for(let k=0;k<end;k++)mask[component[k]]=1;
 }
 return mask;
}
// Nearby sensitivity values can classify every pixel identically. Compare
// the actual mask (including the lasso), never just its total coverage.
function sameTraceMask(previous,mask){
 if(!previous||previous.length!==mask.length)return false;
 for(let i=0;i<mask.length;i++)if(previous[i]!==mask[i])return false;
 return true;
}
function traceImage(data,ink,detail,weight,paper=false,clean=0,drops=true){
 const {w,h,lum}=data;
 const key=[ink,paper,detail,!!data.inverted].join('/');
 if(data.cache?.key!==key){
  let mask;
  if(paper)mask=photoTools.paperMask(data,detail);
  else if(ink){
   mask=new Uint8Array(w*h);const cutoff=30+215*detail;
   for(let i=0;i<w*h;i++)mask[i]=(data.inverted?255-lum[i]:lum[i])<cutoff;
  }else mask=contours(data,detail);
  if(data.clip)for(let i=0;i<mask.length;i++)if(!data.clip[i])mask[i]=0;
  if(sameTraceMask(data.cache?.mask,mask))data.cache.key=key;
  else data.cache={key,mask};
 }
 const output=surface(w+32,h+32,true),radius=ink?weight*6:.45+weight*5.2;
 const bottoms=photoTools.stroke(data.cache,w,h,clean,radius,output);
 if(!bottoms)return null;
 if(!drops)return output.canvas;
 output.globalAlpha=.65;output.lineCap='round';
 const r=seeded(724);
 for(let i=0;i<5;i++){
  const start=Math.floor(i*w/5);let x=start;
  for(let k=start;k<start+w/5;k++)if(bottoms[k]>bottoms[x])x=k;
  if(bottoms[x]>0)drip(output,x+16,bottoms[x]+16,Math.min(14+h-bottoms[x],r()*24+10),1+r(),r);
 }
 return output.canvas;
}
// Trace controls are always available while the layer is in memory. Including
// a reduced grayscale source in a draft or file requires an explicit opt-in.
const photoSources=new WeakMap();
let traceSource,traceBase,ink,paper,preview,traceFrame=0,traceView='glass',autoTrace=false;
function traceField(id,value){
 const input=$(id);
 input.value=value;range(input);
}
function traceMode(mode){
 ink=mode!=='edge';paper=mode==='paper';
}
function traceSettings(settings){
 traceMode(settings.mode);
 traceSource.inverted=settings.inverted;
 $('invertInk').checked=traceSource.inverted;
 traceField('detail',settings.detail);
 traceField('weight',settings.weight);
 traceField('traceClean',settings.clean??0);
}
function traceRangeChanged(data,box){
 if(!autoTrace&&traceBase.polaritySet)data.inverted=traceSource.inverted;
 traceSource=data;
 traceBase.box=box;
 traceBase.cuts=subjectPicker.reframe(cutMasks.get(traceBase.edit?.stamp));
 if(autoTrace)traceSettings(photoTools.recommend(data));
 else $('invertInk').checked=!!data.inverted;
 computeTrace();
}
function startTrace(img,edit,intoSheet){
 if(!glass||line||gesture)return;
 const reopen=$('trace').open;
 if(reopen){edit=traceBase.edit;intoSheet=traceBase.intoSheet}
 const saved=img?null:photoSources.get(edit.stamp);
 traceSource=saved?{...saved}:analyzePhoto(img);
 subjectPicker.reset(img,traceSource);
 autoTrace=!saved;
 traceSettings(saved?{...saved,mode:saved.paper?'paper':saved.ink?'ink':'edge'}:photoTools.recommend(traceSource));
 if(!reopen){
  traceBase={edit,intoSheet,x:edit?.x??.5,y:edit?.y??.48,scale:edit?.zoom??.75};
 }else traceBase.box=traceBase.origin=null;
 if(!reopen&&!intoSheet){
  const owner=glass;
  preview=dialogGlass($('sample'),owner);
  if(owner.pending)owner.ready().then(()=>{
   if($('trace').open&&owner===glass){preview=dialogGlass($('sample'),owner);showTrace()}
  });
 }
 $('trace').classList.toggle('toSheet',!!intoSheet);
 $('traceDrops').checked=!intoSheet&&(saved?.drops??true);
 traceBase.cuts=subjectPicker.reframe(cutMasks.get(edit?.stamp));
 traceBase.polaritySet=!!saved;
 traceBase.weightSet=!!saved;
 $('scale').max=edit?400:130;
 traceField('scale',Math.round(traceBase.scale*100));
 $('retainSource').checked=!!saved?.retain;
 $('traceKeepCuts').checked=true;
 $('traceTitle').querySelector('span').textContent=intoSheet?'导入手绘稿':edit?'编辑照片涂鸦':'照片生成涂鸦';
 $('apply').textContent=intoSheet?'放入画板':edit?'保存修改':'应用涂鸦';
 document.querySelector('#trace [data-proof=source] span').textContent=img?'原图':'灰度图';
 traceView=intoSheet?'line':'glass';computeTrace();
 if(!reopen)$('trace').showModal();
}
// When adding more motifs from one page, estimate a useful size from
// the first piece, then find nearby free space. Placement is done once.
function placeNext(){
 const {origin,box}=traceBase;
 if(!origin||!box||!traceBase.stamp)return;
 const [l,t,r,b]=box;
 const x=unit(origin.x+origin.dx*(l+r)/2),y=unit(origin.y+origin.dy*(t+b)/2);
 const width=origin.dx*(r-l)*(1+32/traceSource.w);
 const height=origin.dy*(b-t)*(1+32/traceSource.h);
 const percent=clamp(Math.round(Math.max(width,height)*100),15,48);
 traceField('scale',percent);traceBase.scale=percent/100;
 placeOnGlass(traceBase,importGeometry(traceBase),x,y);
 traceBase.origin=null;
}
function anotherSubject(){
 const [l,t,r,b]=traceBase.box;
 const g=geometry(importGeometry(traceBase));
 const dx=g.w/glass.w*traceSource.w/(traceSource.w+32)/(r-l);
 const dy=g.h/glass.h*traceSource.h/(traceSource.h+32)/(b-t);
 const origin={x:traceBase.x-dx*(l+r)/2,y:traceBase.y-dy*(t+b)/2,dx,dy};
 traceBase={origin,x:.5,y:.48,scale:.35};
 preview.proof=null;traceView='glass';autoTrace=true;
 $('retainSource').checked=false;traceField('scale',35);
 subjectPicker.again();
}
function computeTrace(){
 cancelAnimationFrame(traceFrame);traceFrame=0;
 if(!traceBase)return;
 pressed($('inkMode'),ink&&!paper);pressed($('edgeMode'),!ink);pressed($('paperMode'),paper);
 $('invertLine').hidden=!ink;
 $('detailName').textContent=paper?'笔迹灵敏度':ink?'黑白阈值':'提取细节';
 const detail=+$('detail').value,weight=+$('weight').value,clean=+$('traceClean').value;
 const prev=photoSources.get(traceBase.edit?.stamp);
 const mask=traceBase.cuts,drops=$('traceDrops').checked;
 const keep=$('traceKeepCuts');
 keep.parentElement.hidden=!mask;
 const unchanged=prev&&prev.lum===traceSource.lum&&prev.ink===ink&&!!prev.paper===paper&&
  prev.detail===detail&&prev.weight===weight&&(prev.clean??0)===clean&&prev.inverted===traceSource.inverted&&(prev.drops??true)===drops&&(!mask||keep.checked);
 const image=unchanged?traceBase.edit.stamp:traceImage(traceSource,ink,detail/100,weight/100,paper,clean/100,drops);
 traceBase.stamp=unchanged?image:applyCuts(image,keep.checked&&mask);
 placeNext();
 const more=!!traceBase.box&&!traceBase.edit&&!traceBase.intoSheet;
 $('applyMore').hidden=!more;
 $('repick').textContent=more?'换图':'重新选择';
 $('apply').disabled=$('applyMore').disabled=!traceBase.stamp;
 traceBase.issue=traceBase.stamp?'':image?'取消「保留擦除区域」可恢复线条':clean?'未找到线条，试试调低过滤或提高细节':'未找到清晰线条，请调高细节或切换方式';
 showTrace();
}
function proofGlass(){
 const {w,h,mask}=preview;
 // The other layers cannot change while the import dialog is open.
 // Preserve their exact sampling, even with overlapping rotated stamps.
 if(!preview.proof){
  const still=surface(w,h,true);
  previewImport(still,{edit:traceBase.edit});
  preview.proof={still:still.canvas,bounds:null,drawn:false};
 }
 const last=preview.proof;
 mask.clearRect(0,0,w,h);mask.drawImage(last.still,0,0);
 let bounds=null;
 if(traceBase.stamp){
  const item=importGeometry(traceBase),g=geometry(item),sx=w/glass.w,sy=h/glass.h;
  bounds=[g.left*sx,g.top*sy,g.right*sx,g.bottom*sy];
  mask.save();mask.scale(sx,sy);paintLayer(mask,item);mask.restore();
 }
 let dirty=bounds||last.bounds;
 if(last.bounds&&bounds)dirty=bounds.map((v,i)=>i<2?Math.min(v,last.bounds[i]):Math.max(v,last.bounds[i]));
 if(!last.drawn)preview.render();
 else if(dirty)preview.render(dirty);
 last.bounds=bounds;last.drawn=true;
}
function showTrace(){
 if(!traceBase)return;
 const glassMode=traceView==='glass',lineMode=traceView==='line';
 for(const el of document.querySelectorAll('#trace [data-proof]'))pressed(el,el.dataset.proof===traceView);
 $('sample').hidden=!glassMode;
 $('traceDrawing').hidden=!lineMode;
 $('traceOriginal').hidden=glassMode||lineMode;
 if(glassMode){
  proofGlass();
 }else if(lineMode){
  const stamp=traceBase.stamp,drawing=$('traceDrawing');
  drawing.width=traceSource.w+32;drawing.height=traceSource.h+32;
  const ctx=drawing.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,drawing.width,drawing.height);
  if(stamp)ctx.drawImage(stamp,0,0);
 }else subjectPicker.original($('traceOriginal'));
 const active=$(glassMode?'sample':lineMode?'traceDrawing':'traceOriginal');
 active.style.setProperty('--proof-ratio',active.width/active.height);
 $('tip').classList.toggle('warning',!!traceBase.issue);
 $('tip').textContent=traceBase.issue||(glassMode?'拖动图案可移动，双指或滚轮可缩放':lineMode?(traceBase.intoSheet?'放入画板后可补画或擦除，也能撤销':'检查提取的笔迹，调高过滤可减少碎线'):traceSource.clip?'只会提取圈选范围内的线条':'点「选取主体」可框选或自由圈选');
}
// Photos, reusable sketches and text use the same gesture model. Keep
// the initial point under the midpoint of a pinch when zooming and panning.
function draggablePreview(canvas,getBase,render,field){
 const input=$(field);
 const touches=new Map();
 let anchor=null,frameId=0;
 function mark(){
  const [a,b]=touches.values();
  if(!a)return null;
  return b?{u:(a[0]+b[0])/2,v:(a[1]+b[1])/2,d:Math.max(.001,Math.hypot((a[0]-b[0])*canvas.clientWidth,(a[1]-b[1])*canvas.clientHeight))}:{u:a[0],v:a[1],d:0};
 }
 function begin(){
  const base=getBase();
  anchor=touches.size&&base?{...mark(),x:base.x,y:base.y,scale:base.scale}:null;
 }
 function place(from,at,scale){
  const min=+input.min,max=+input.max,base=getBase();
  if(!base?.stamp)return;
  if(scale!==from.scale)scale=clamp(Math.round(scale*100),min,max)/100;
  base.scale=scale;
  base.x=unit(at.u+(from.x-from.u)*scale/from.scale);
  base.y=unit(at.v+(from.y-from.v)*scale/from.scale);
  traceField(field,Math.round(scale*100));
  if(!frameId)frameId=requestAnimationFrame(()=>{frameId=0;if(getBase()===base)render()});
 }
 canvas.onpointerdown=e=>{
  if(!getBase()?.stamp||e.button!==0||touches.size>=2)return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId,pointer(e,canvas.getBoundingClientRect()));begin();
 };
 canvas.onpointermove=e=>{
  if(!anchor||!touches.has(e.pointerId))return;
  touches.set(e.pointerId,pointer(e,canvas.getBoundingClientRect()));
  const at=mark();place(anchor,at,anchor.d?anchor.scale*at.d/anchor.d:anchor.scale);
 };
 canvas.onlostpointercapture=e=>{if(touches.delete(e.pointerId))begin()};
 canvas.onpointercancel=e=>{
  if(!anchor||!touches.has(e.pointerId))return;
  place(anchor,anchor,anchor.scale);touches.clear();anchor=null;
 };
 canvas.addEventListener('wheel',e=>{
  const base=getBase();
  if(!base?.stamp||touches.size)return;
  e.preventDefault();
  const [u,v]=pointer(e,canvas.getBoundingClientRect());
  const delta=clamp(e.deltaY*(e.deltaMode?16:1),-140,140);
  place({...base,u,v},{u,v},base.scale*Math.exp(-delta*.0018));
 },{passive:false});
 canvas.onkeydown=e=>{
  const base=getBase();
  if(!base?.stamp||touches.size)return;
  const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},d=arrows[e.key];
  if(!d&&!['+','=','-'].includes(e.key))return;
  e.preventDefault();
  const step=e.shiftKey?10:1,u=base.x,v=base.y;
  const at=d?{u:u+d[0]*step/art.width,v:v+d[1]*step/art.height}:{u,v};
  place({...base,u,v},at,d?base.scale:base.scale+(e.key==='-'?-step:step)/100);
 };
 return ()=>{touches.clear();anchor=null;cancelAnimationFrame(frameId);frameId=0};
}
function setupTrace(){
 // These canvases handle touches through Pointer Events only. Stop a fast
 // stroke from initiating the browser fling gesture, which can consume the
 // following tap on Apply. Leave every button's native activation intact.
 for(const id of ['region','sample','inkPreview','wordsPreview','sheet']){
  $(id).addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 }
 const gestures=draggablePreview($('sample'),()=>traceBase,showTrace,'scale');
 for(const button of document.querySelectorAll('#trace [data-proof]')){
  button.onclick=()=>{traceView=button.dataset.proof;showTrace()};
 }
 function changing(){
  if(traceView==='source')traceView='line';
  autoTrace=false;
 }
 for(const mode of ['edge','paper','ink']){
  $(mode+'Mode').onclick=()=>{
   if((paper?'paper':ink?'ink':'edge')===mode)return;
   changing();traceMode(mode);
   // Choosing an extraction method starts with a legible stroke width.
   // Subsequent manual weight adjustments are preserved across methods.
   if(!traceBase.weightSet)traceField('weight',paper?6:ink?0:38);
   computeTrace();
  };
 }
 $('traceAuto').onclick=()=>{
  if(traceView==='source')traceView='line';
  autoTrace=true;traceBase.weightSet=traceBase.polaritySet=false;
  traceSettings(photoTools.recommend(traceSource));computeTrace();
 };
 $('invertInk').onchange=()=>{changing();traceBase.polaritySet=true;traceSource.inverted=$('invertInk').checked;computeTrace()};
 $('traceDrops').onchange=$('traceKeepCuts').onchange=()=>{if(traceView==='source')traceView='line';computeTrace()};
 for(const id of ['weight','detail','traceClean']){
  $(id).oninput=()=>{
   changing();if(id==='weight')traceBase.weightSet=true;
   if(!traceFrame)traceFrame=requestAnimationFrame(computeTrace);
  };
  $(id).onchange=()=>{if(traceFrame)computeTrace()};
 }
 $('scale').oninput=()=>{traceView='glass';traceBase.scale=+$('scale').value/100;showTrace()};
 function commitTrace(again){
  if(traceFrame)computeTrace();
  if(!traceBase.stamp)return;
  if(traceBase.intoSheet){
   traceBase.intoSheet(traceBase.stamp);$('trace').close();return;
  }
  const drops=$('traceDrops').checked;
  const {lum,w,h,inverted,clip,colorScene,pageTone}=traceSource,retain=$('retainSource').checked;
  const stamp=traceBase.stamp,previous=photoSources.get(stamp);
  if(previous&&previous.retain!==retain){
   const copy=surface(stamp.width,stamp.height,true);
   copy.drawImage(stamp,0,0);traceBase.stamp=copy.canvas;
   if(cutMasks.has(stamp))cutMasks.set(copy.canvas,cutMasks.get(stamp));
  }
  photoSources.set(traceBase.stamp,{lum,w,h,clip,colorScene,pageTone,drops,inverted,ink,paper,clean:+$('traceClean').value,
   detail:+$('detail').value,weight:+$('weight').value,retain});
  addImport(traceBase);
  if(again){gestures();anotherSubject()}else $('trace').close();
 }
 $('apply').onclick=()=>commitTrace(false);
 $('applyMore').onclick=()=>commitTrace(true);
 $('trace').onclose=()=>{
  if($('trace').open)return;
  cancelAnimationFrame(traceFrame);traceFrame=0;gestures();subjectPicker.release();
  preview=traceBase=traceSource=null;
  for(const name of ['sample','traceDrawing','traceOriginal'])$(name).width=$(name).height=1;
 };
}
