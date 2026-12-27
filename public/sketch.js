'use strict';
const openSketch=(()=>{
 const dialog=$('sketch'), sheet=$('sheet'), ctx=sheet.getContext('2d',{willReadFrequently:true});
 const storageKey='mistdraw.sketches.v1', side=sheet.width;
 let actions=[],draft=null,applied=false;
 const seedSize=Math.round(side*.8);
 let cursor=0, stroke=null, active='pen', view=null, base={x:.5,y:.48,scale:.7};
 let library=[],transient=false;
 const message=text=>$('sketchMessage').textContent=text;

 function setTab(showPreview){
  dialog.classList.toggle('previewing',showPreview);
  pressed($('editTab'),!showPreview);pressed($('previewTab'),showPreview);
 }
 function setTool(name){
  active=name;pressed($('inkPen'),name==='pen');pressed($('inkErase'),name==='eraser');
 }
 function recenter(){
  base.x=base.edit?.x??.5;base.y=base.edit?.y??.48;base.scale=base.edit?.zoom??.7;
  $('inkScale').value=Math.round(base.scale*100);range($('inkScale'));
 }
 function render(){
  if(!view)return;
  view.mask.clearRect(0,0,view.w,view.h);
  previewImport(view.mask,base);
  view.render();
 }
 // Crop the transparent paper to the actual ink, leaving space for hanging droplets.
 function makeStamp(){
  if(base.edit&&!cursor){
   base.growth=1;
   return base.edit.stamp;
  }
  const pixels=ctx.getImageData(0,0,side,side).data;
  let x0=side,y0=side,x1=-1,y1=-1;
  const bottom=new Int16Array(side).fill(-1);
  for(let i=3;i<pixels.length;i+=4){
   if(pixels[i]<24)continue;
   const p=i>>2,x=p%side,y=Math.floor(p/side);
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);
   bottom[x]=y1=y;
  }
  if(x1<0)return null;
  if(base.edit){
   // Crop around the original local center. Added ink can enlarge the bounds
   // without nudging the layer or generating a second set of water trails.
   const left=Math.max(0,Math.floor(Math.min((side-base.seedW)/2,x0,side-1-x1)));
   const top=Math.max(0,Math.floor(Math.min((side-base.seedH)/2,y0,side-1-y1)));
   const w=side-left*2,h=side-top*2,stamp=surface(w,h,true);
   stamp.drawImage(sheet,-left,-top);
   base.offset=[left,top];base.growth=Math.max(w,h)/seedSize;
   return stamp.canvas;
  }
  const w=x1-x0+1,h=y1-y0+1,extent=Math.max(w,h);
  const pad=Math.ceil(Math.max(10,extent*.04)),tail=Math.ceil(extent*.12);
  const stamp=surface(w+pad*2,h+pad*2+tail);
  base.offset=[x0-pad,y0-pad];
  stamp.drawImage(sheet,x0,y0,w,h,pad,pad,w,h);
  if(extent>100){
   const rand=seeded(729);
   stamp.globalAlpha=.73;stamp.lineCap='round';
   // Pick separated low points along the underside of the drawing.
   let previous=-side;
   for(let n=0;n<3;n++){
    let peak=-1;
    for(let x=x0+Math.floor(n*w/3);x<x0+Math.floor((n+1)*w/3);x++){
     if(bottom[x]>=0&&(peak<0||bottom[x]>bottom[peak]))peak=x;
    }
    if(peak<0||peak-previous<extent*.16)continue;
    previous=peak;
    drip(stamp,peak-x0+pad,bottom[peak]-y0+pad,tail*(.4+rand()*.6),Math.max(1,extent*.006),rand);
   }
  }
  return stamp.canvas;
 }
 // Apply the crop to the stroke order once, on save. Photo-derived
 // or older, flattened artwork can still use centreline estimation.
 function remember(stamp,left=0,top=0){
  if(stamp===base.edit?.stamp)return;
  const pen=inkRecorder(stamp);
  let start=cursor;
  while(start>0&&actions[start-1].points)start--;
  if(start){
   const image=actions[start-1].image;
   if(image&&!pen.append(image,-left,-top,side,side))return;
  }else if(base.edit){
   const x=(side-base.seedW)/2-left,y=(side-base.seedH)/2-top;
   if(!pen.append(base.edit.stamp,x,y,base.seedW,base.seedH))return;
  }
  for(let i=start;i<cursor;i++){
   const action=actions[i];
   if(action.tool==='pen')pen.stroke(action.points,side,side,left,top);
  }
  pen.finish();
 }
 function refresh(){
  base.stamp=makeStamp();
  $('paperHint').hidden=!!base.stamp;
  $('useInk').disabled=$('saveInk').disabled=$('inkClear').disabled=!base.stamp;
  $('inkUndo').disabled=!cursor;$('inkRedo').disabled=cursor===actions.length;
  render();
 }
 function replay(){
  ctx.clearRect(0,0,side,side);
  for(let i=cursor-1;i>=0;i--){
   if(actions[i].points)continue;
   if(actions[i].image)ctx.drawImage(actions[i].image,0,0,side,side);
   replayLines(i+1);return;
  }
  if(base.edit)ctx.drawImage(base.edit.stamp,(side-base.seedW)/2,(side-base.seedH)/2,base.seedW,base.seedH);
  replayLines(0);
 }
 function replayLines(start){
  for(let i=start;i<cursor;i++){
   const action=actions[i];
   action.points.forEach((point,k)=>segment(ctx,action.points[k-1]||point,point,action));
  }
  refresh();
 }
 function push(action){
  actions.splice(cursor);actions.push(action);cursor++;
  message('');
  if(action.points)refresh();else replay();
 }
 function move(delta){
  if(stroke||cursor+delta<0||cursor+delta>actions.length)return;
  cursor+=delta;message('');replay();
 }
 function drawPoint(e){
  if(!stroke||e.pointerId!==stroke.id)return;
  const rect=sheet.getBoundingClientRect();
  const p=[(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
  segment(ctx,stroke.points.at(-1)||p,p,stroke);
  stroke.points.push(p);
 }
 sheet.onpointerdown=e=>{
  if(stroke||e.button!==0)return;
  stroke={id:e.pointerId,w:side,h:side,points:[],tool:active,size:+$('inkSize').value};
  sheet.setPointerCapture(e.pointerId);
  $('paperHint').hidden=true;drawPoint(e);
 };
 sheet.onpointermove=e=>{
  if(!stroke)return;
  const events=e.getCoalescedEvents?.();
  if(events?.length)events.forEach(drawPoint);else drawPoint(e);
 };
 sheet.onlostpointercapture=e=>{
  if(stroke?.id===e.pointerId){const finished=stroke;stroke=null;push(finished)}
 };
 $('inkPen').onclick=()=>setTool('pen');$('inkErase').onclick=()=>setTool('eraser');
 $('inkUndo').onclick=()=>move(-1);$('inkRedo').onclick=()=>move(1);
 $('inkClear').onclick=()=>{push({image:null});setTool('pen');recenter()};
 $('editTab').onclick=()=>setTab(false);$('previewTab').onclick=()=>setTab(true);
 $('inkScale').oninput=()=>{base.scale=$('inkScale').value/100;render()};
 const resetPreview=draggablePreview($('inkPreview'),()=>base,render,'inkScale');
 dialog.onkeydown=e=>{
  const key=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
   if(key==='z'||key==='y'){e.preventDefault();move(e.shiftKey||key==='y'?1:-1)}
  }else if(key==='b'||key==='e')setTool(key==='b'?'pen':'eraser');
 };

 // Reuse the full photo picker. Only the visible ink reaches the
 // sketch history. Water trails will be generated once by makeStamp().
 function placePaper(stamp){
  if(!dialog.open||stroke)return;
  const work=surface(side,side,true),k=(side-48)/Math.max(stamp.width,stamp.height);
  const w=stamp.width*k,h=stamp.height*k;
  work.imageSmoothingQuality='high';
  work.drawImage(stamp,(side-w)/2,(side-h)/2,w,h);
  loadDraft(work.canvas);
  message('已放入线稿，可继续补画，撤销可恢复之前的内容。');
 }
 function loadDraft(image){
  recenter();setTab(false);setTool('pen');push({image});
 }
 $('readPaper').onclick=()=>$('paperFile').click();
 let paperRequest=0;
 $('paperFile').onchange=async e=>{
  const file=e.target.files[0];if(!file||stroke)return;
  const url=URL.createObjectURL(file),request=++paperRequest,repick=$('trace').open;
  e.target.value='';
  try{
   const image=await loadImage(url);
   if(!dialog.open||request!==paperRequest||stroke||repick!==$('trace').open)return;
   if(!image.width||!image.height)throw new Error('Empty image');
   startTrace(image,null,placePaper);
  }catch{
   const text='无法读取手绘稿，请换一张图片。';
   if($('trace').open)$('tip').textContent=text;else message(text);
  }finally{URL.revokeObjectURL(url)}
 };

 function persist(items){
  try{
   localStorage.setItem(storageKey,JSON.stringify(items));
   library=items;transient=false;listPatterns();return true;
  }catch{
   // Avoid treating a failed deletion as a permanent change. A fresh
   // addition is still useful in privacy mode or in an offline viewer.
   if(items.length<library.length&&!transient){
    message('未能更新本机图案，请检查浏览器的存储权限。');return false;
   }
   library=items;transient=true;listPatterns();
   message('浏览器无法写入本机存储，图案仅在当前页面保留。');return false;
  }
 }
 function listPatterns(){
  const list=$('library');list.replaceChildren();
  list.parentElement.hidden=!library.length;
  list.parentElement.querySelector('strong').textContent=transient?'临时图案':'我的图案';
  library.forEach(({url,order},i)=>{
   const item=document.createElement('div'),image=new Image();
   image.alt='';image.src=url;
   const open=button(item,'使用图案 '+(i+1),async()=>{
    try{
     await image.decode();
     // The CSS thumbnail is smaller than the underlying bitmap.
     const full=surface(side,side);full.drawImage(image,0,0,side,side);
     if(order)try{readOrder(full.canvas,order)}catch{/* Still allow the image. */}
     loadDraft(full.canvas);
    }catch{message('无法读取此图案。')}
   });
   open.append(image);
   const remove=button(item,'删除图案 '+(i+1),()=>{
    if(confirm('从本机删除这张手绘图案？'))persist(library.filter(u=>u!==url));
   });
   remove.innerHTML=icon('close');list.append(item);
  });
  list.scrollLeft=0;
 }
 $('saveInk').onclick=()=>{
  if(!base.stamp||stroke)return;
  const url=sheet.toDataURL('image/png');
  // The drawing sheet is mutable. Never associate a previous order with it.
  const copy=surface(side,side);
  copy.drawImage(sheet,0,0);remember(copy.canvas);
  const order=orderCode(copy.canvas);
  if(persist([{url,order},...library.filter(u=>u.url!==url)]))message('已保存到当前浏览器的「我的图案」。');
 };
 $('useInk').onclick=()=>{
  if(stroke||!base.stamp)return;
  if(base.offset)remember(base.stamp,...base.offset);
  addImport(base,true);applied=true;
  dialog.close();
 };
 function open(edit){
  if(!glass||gesture||line||dialog.open)return;
  const owner=glass;
  view=dialogGlass($('inkPreview'),owner);
  if(owner.pending)owner.ready().then(()=>{
   if(dialog.open&&owner===glass){view=dialogGlass($('inkPreview'),owner);render()}
  });
  applied=false;stroke=null;actions=[];cursor=0;
  base={edit};setTool('pen');
  $('sketchTitle').querySelector('span').textContent=edit?'编辑图案':'手绘图案';
  $('useInk').textContent=edit?'保存修改':'应用到雾窗';
  $('inkScale').max=edit?400:130;
  if(edit){
   const k=seedSize/Math.max(edit.stamp.width,edit.stamp.height);
   base.seedW=edit.stamp.width*k;base.seedH=edit.stamp.height*k;
  }
  recenter();
  if(!edit&&draft){
   ({base,actions,cursor}=draft);
   $('inkScale').value=Math.round(base.scale*100);range($('inkScale'));
  }
  if(!transient)try{
   const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
   if(Array.isArray(saved))library=saved.map(s=>typeof s==='string'?{url:s}:s)
    .filter(s=>typeof s?.url==='string'&&s.url.startsWith('data:image/png;base64,'));
  }catch{library=[]}
  listPatterns();setTab(false);message('');replay();dialog.showModal();
 }
 $('openSketch').onclick=()=>open();
 dialog.onclose=()=>{
  if(dialog.open)return;
  if(!base.edit)draft=applied?null:{base,actions,cursor};
  paperRequest++;resetPreview();view=null;stroke=null;base={};actions=[];cursor=0;
  ctx.clearRect(0,0,side,side);$('inkPreview').width=1;
 };
 return open;
})();
