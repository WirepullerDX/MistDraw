'use strict';
// Postcards are arrangements of regular, editable layers. Build their
// thumbnails only when the gallery opens and never alter the live canvas.
const examples=(()=>{
 const dialog=$('examples'),list=$('exampleList');
 const format={w:1080,h:1440},ratioName='3:4';
 const cards=[
  {title:'等雨停',background:-2,effects:[66,78,71],elements:[
   [4,.493,.57,.846,1],[1,.685,.188,.132,16],['等雨停',.398,.162,.345,-5]
  ]},
  {title:'晴天见',background:3,effects:[71,55,44],elements:[
   [13,.498,.413,.646,6],[7,.701,.615,.264,8],['晴天见',.389,.787,.402,-6]
  ]},
  {title:'晚安',background:4,effects:[71,62,61],elements:[
   [9,.434,.434,.633,-5],[5,.765,.329,.157,18],[5,.264,.736,.112,-12],['晚安',.601,.762,.325,5]
  ]}
 ];
 let selected=0,frameId=0,traffic;
 function layersOf(card){
  return card.elements.map(([mark,x,y,extent,angle])=>{
   const pose={x,y,extent,angle:normalizeAngle(angle),zoom:1};
   if(typeof mark==='number')return {...preset(mark,0),...pose};
   const caption={value:mark,face:'note',weight:15,drops:true};
   return {...pose,caption,name:mark,stamp:wordStamp(caption)};
  });
 }
 function scene(card){
  if(card.background<0)return traffic??=trafficScene(1324);
  return backgroundsById[card.background];
 }
 function showNext(){
  frameId=0;
  if(!dialog.open)return;
  const i=[...list.children].findIndex(b=>!b.querySelector('canvas'));
  if(i<0)return;
  const card=cards[i],[fog,blur,rain]=card.effects;
  const thumb=new Glass(document.createElement('canvas'),270,360);
  thumb.reduction=4;
  // Subpixel water rims at this scale can overpower thin strokes. Use the
  // same clear/mist blend as during motion, with downsampled grain.
  const grain=thumb.texture.grain;
  for(let p=0;p<grain.length;p++)grain[p]*=.46;
  for(const layer of layersOf(card))paintLayer(thumb.mask,layer,thumb);
  thumb.prepare(scene(card),blur/100,fog/100,rain/100,false);
  thumb.blend(thumb,0,0,thumb.w,thumb.h);
  list.children[i].firstElementChild.append(thumb.ctx.canvas);
  frameId=requestAnimationFrame(showNext);
 }
 function choose(i){
  selected=i;
  [...list.children].forEach((b,j)=>pressed(b,i===j));
 }
 function makeLayers(card){
  const bundle=++nextBundle;
  return layersOf(card).map(l=>({...l,id:++nextId,bundle,baseZoom:l.zoom}));
 }
 function composition(card,layers=makeLayers(card)){
  return {bg:scene(card),bgIndex:card.background,ratio:ratioName,crop:null,effects:card.effects.slice(),layers,focus:null};
 }
 // Five independent layers. The two small details arrive at different
 // moments so the drawing stays readable even with a pause for breath.
 function ink(){
  const card={title:'晚安小兔',background:4,effects:[76,68,58],elements:[
   [9,.756,.217,.263,5],
   [6,.454,.468,.638,-7],
   [5,.188,.188,.157,-15],
   ['晚安',.567,.767,.338,-6],
   [1,.292,.768,.147,8]
  ]};
  const timing=[
   ['trace',.13,1.23,5.45],
   ['trace',1.17,2.54,3.12],
   ['bloom',2.14,1.28,3.28],
   ['sweep',3.76,1.22,2.04],
   ['trace',4.83,.63,1.53]
  ];
  const layers=layersOf(card).map((item,i)=>{
   const [kind,at,duration,hold]=timing[i];
   return {...item,id:++nextId,reveal:{kind,at,duration,hold,reverse:false}};
  });
  const state=composition(card,layers);
  state.motion=motion.loaded(motion.validate({
   ink:'play',impact:47,slide:39,breath:76,x:.455,y:.477,begin:.23,freeze:null,
   spots:[
    {kind:'impact',x:.758,y:.316,at:1.41},
    {kind:'slide',x:.758,y:.316,at:1.6},
    {kind:'impact',x:.154,y:.547,at:2.83},
    {kind:'slide',x:.179,y:.252,at:3.65},
    {kind:'impact',x:.293,y:.811,at:5.58},
    {kind:'slide',x:.293,y:.811,at:5.74}
   ]
  }),layers);
  return state;
 }
 $('inkExample').onclick=()=>{
  if(!glass||line||gesture)return;
  closeFiles();tryScene(ink());
  notice('已打开「晚安小兔」，点「图层动效」可修改出场顺序');
 };
 // A single stroke against the tail lights. The handwritten eye finishes
 // just as the first manually placed bead starts to fall.
 function bird(){
  const layers=[{...preset(4),x:.514,y:.572,extent:.802,angle:1.6,
   reveal:{kind:'trace',at:.48,duration:2.76,hold:3.59,reverse:false}}];
  const weather=motion.loaded(motion.validate({
   ink:'play',impact:61,slide:46,breath:81,x:.446,y:.43,begin:.08,freeze:null,
   spots:[
    {kind:'impact',x:.842,y:.185,at:.7},
    {kind:'slide',x:.842,y:.185,at:.91},
    {kind:'impact',x:.719,y:.356,at:2.05},
    dropLinks.attach({kind:'slide',x:.41635,y:.43843,at:3.19},0,layers,ratioName),
    {kind:'impact',x:.118,y:.58,at:4.73},
    {kind:'impact',x:.799,y:.64,at:5.81}
   ]
  }),layers,ratioName);
  return {bg:trafficScene(315),bgIndex:-2,ratio:ratioName,crop:{x:.49,y:.23,zoom:1.19},
   effects:[72,91,72],layers,focus:null,motion:weather};
 }
 $('birdExample').onclick=()=>{
  if(!glass||line||gesture)return;
  closeFiles();tryScene(bird());
  notice('已打开「雨窗小鸟」，拖动小鸟时泪滴会跟随');
 };
 function rain(){
  const state=composition(cards[0]);
  state.motion=motion.validate({
   impact:64,slide:55,breath:90,x:.402,y:.443,begin:1.32,freeze:null,
   spots:[
    {kind:'impact',x:.725,y:.336,at:.38},
    {kind:'slide',x:.725,y:.336,at:.55},
    {kind:'impact',x:.164,y:.578,at:2.86},
    {kind:'slide',x:.688,y:.225,at:3.2},
    {kind:'impact',x:.474,y:.28,at:5.37},
    {kind:'slide',x:.474,y:.28,at:5.52}
   ]
  });
  traffic=null;
  return state;
 }
 // Each gesture is a normal, editable wipe. Durations include the slight
 // hesitation at the notch where the finger changes direction.
 function wipe(){
  const state=composition({title:'想见你',background:1,effects:[76,69,55],elements:[
   [5,.195,.201,.157,-13],[5,.303,.141,.086,8],['想见你',.512,.761,.432,-5]
  ]});
  const points=[[.544,.626,0]];
  function arc(seconds,ax,ay,bx,by,cx,cy){
   const [x,y,t0]=points.at(-1),count=Math.ceil(seconds*40);
   for(let i=1;i<=count;i++){
    const u=i/count,v=1-u,t=t0+seconds*u;
    const px=v*v*v*x+3*v*v*u*ax+3*v*u*u*bx+u*u*u*cx;
    const py=v*v*v*y+3*v*v*u*ay+3*v*u*u*by+u*u*u*cy;
    points.push([px+.00165*Math.sin(36*t),py+.00113*Math.sin(28*t),t]);
   }
  }
  arc(.61,.45,.57,.234,.498,.205,.396);
  arc(.43,.172,.275,.358,.248,.469,.372);
  arc(.13,.476,.381,.481,.392,.484,.39);
  arc(.54,.521,.24,.736,.218,.771,.344);
  arc(.57,.807,.463,.584,.558,.515,.635);
  state.motion=motion.validate({
   impact:54,slide:42,breath:93,x:.487,y:.459,begin:.26,freeze:null,
   spots:[
    {kind:'impact',x:.763,y:.163,at:.19},
    {kind:'slide',x:.763,y:.163,at:.41},
    {kind:'impact',x:.13,y:.536,at:2.63},
    {kind:'slide',x:.515,y:.64,at:3.95},
    {kind:'impact',x:.816,y:.59,at:5.77},
    {kind:'slide',x:.816,y:.59,at:5.95}
   ],
   wipe:98,wipes:[
    {at:1.21,width:45,dry:3.9,points},
    {at:3.77,width:25,dry:2.8,points:[[.788,.27,0],[.81,.249,.1],[.825,.229,.19]]},
    {at:4.12,width:23,dry:2.7,points:[[.831,.305,0],[.854,.299,.08],[.896,.29,.17]]}
   ]
  });
  return state;
 }
 $('wipeExample').onclick=()=>{
  if(!glass||line||gesture)return;
  closeFiles();tryScene(wipe());
  notice('「想见你」已打开，点「互动」可再画一笔');
 };
 // Previewing a built-in animation must not evict the user's oldest
 // draft. The first artwork edit creates an ordinary, saveable snapshot.
 function tryScene(state){applyProject({...state,blank:true});showMotion()}
 function showMotion(){
  document.querySelector('[aria-controls=motionPane]').click();
 }
 $('rainExample').onclick=()=>{
  if(!glass||line||gesture)return;
  closeFiles();tryScene(rain());
  notice('已打开动态示例，点「调节」可以选帧');
 };
 function apply(fresh){
  if(!glass||line||gesture)return;
  const card=cards[selected];
  let layers=makeLayers(card);
  if(fresh){
   const state=composition(card,layers);
   dialog.close();applyProject(state);
   notice('已新建「'+card.title+'」，选中后可拆分改字');
  }else{
   const old=importLayers();
   if(ratio!==ratioName)layers=fitGroups(ratio,layers,format,ratioName);
   if(old.some(l=>!l.hidden)){
    layers=transformSet(makeSet(layers,layers[0].id),{zoom:.6,x:.5,y:.5}).members;
   }
   dialog.close();setTool('move',false);saveLayers([...old,...layers],layers[0].id);
   notice('已添加组合，点「拆分」可单独修改');
  }
 }
 $('examplesButton').onclick=()=>{
  closeFiles();
  if(!glass||line||gesture)return;
  if(!list.children.length)cards.forEach(({title},i)=>{
   const b=button(list,title,()=>choose(i));
   b.append(document.createElement('span'),title);
  });
  choose(selected);dialog.showModal();
  frameId=requestAnimationFrame(showNext);
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  cancelAnimationFrame(frameId);frameId=0;traffic=null;
 };
 $('addExample').onclick=()=>apply(false);
 $('useExample').onclick=()=>apply(true);
 // An original notebook drawing, generated on demand. The slanted pool
 // of light and faint grid exercise the same picker as an uploaded file.
 function notebook(){
  const n=840,c=surface(n,n,true),rand=seeded(564747);
  const light=c.createLinearGradient(-68,384,820,80);
  for(const [at,color] of [[0,'#716f6c'],[.2,'#908e8a'],[.44,'#d3cec4'],[.56,'#f5efe2'],[.96,'#fffbee'],[1,'#ede8dd']])light.addColorStop(at,color);
  c.fillStyle=light;c.fillRect(0,0,n,n);
  c.save();c.translate(407,427);c.rotate(-.081);
  c.strokeStyle='#637a991c';c.lineWidth=1.2;
  c.beginPath();
  for(let i=-15;i<=15;i++){
   c.moveTo(43*i,-650);c.lineTo(43*i,650);c.moveTo(-650,43*i);c.lineTo(650,43*i);
  }
  c.stroke();c.restore();
  c.lineCap=c.lineJoin='round';
  const stroke=(path,width=11,color='#20263a')=>{
   const p=new Path2D(path);c.strokeStyle=color;
   for(let i=0;i<4;i++){
    c.save();c.translate((rand()-.5)*2.9,(rand()-.5)*2.9);
    c.lineWidth=width*(.83+.23*rand());c.globalAlpha=.53;c.stroke(p);c.restore();
   }
  };
  // The canopy, curved handle and tail are single, gently uneven lines.
  stroke('M117 356C109 236 222 121 356 112C504 88 642 178 679 272Q614 228 546 280Q466 236 394 301Q295 246 244 323Q171 294 117 356',13);
  stroke('M246 319C234 225 297 147 353 113Q499 131 546 278 M347 109L342 82',9);
  stroke('M394 301 Q408 346 414 393 M421 543L428 616C437 708 332 717 329 637',12);
  stroke('M627 668 C730 670 699 557 741 569 C798 590 736 722 611 712',12);
  stroke('M406 419 Q393 354 403 334 Q427 329 466 374 Q494 363 547 368 Q582 321 607 318 Q623 348 616 406 C689 488 611 554 516 553 C404 555 353 490 407 416',13);
  stroke('M462 446L462 455M551 439L551 448',16);
  stroke('M481 480 Q490 502 507 479 Q521 498 536 476 M362 460L414 467 M367 500L410 486 M608 448L659 435 M605 468L662 477',8);
  stroke('M451 546 C427 552 408 565 395 576 C367 599 386 639 421 621 Q458 603 480 600 M586 544 Q647 596 633 688 Q626 731 565 721 Q544 702 575 684 M440 617 Q436 649 455 679 C393 723 508 750 504 696 Q501 673 497 653 M505 711L555 711',12);
  stroke('M148 541C83 457 160 438 165 488C212 431 246 516 148 541 M703 160C655 118 698 95 703 129C737 91 765 152 703 160',9,'#a53e42');
  stroke('M115 202L99 241 M193 130L177 168 M541 83L534 116 M733 338L718 378 M271 405L253 447 M183 624L159 672 M239 684L226 711',9);
  stroke('M268 743Q362 736 421 740 M588 752Q651 756 701 745',7);
  const pixels=c.getImageData(0,0,n,n);
  for(let i=0;i<pixels.data.length;i+=4){
   const grain=(rand()+rand()-1)*15;
   for(let k=i;k<i+3;k++)pixels.data[k]+=grain;
  }
  c.putImageData(pixels,0,0);return c.canvas;
 }
 function tryTrace(){
  if(!glass||line||gesture)return;
  $('guide').close();startTrace(notebook());
 }
 $('traceExample').onclick=tryTrace;
 // Three genuine extractions from the same page. No illustration bitmap
 // is shipped with this scene. Reopening the pencil edits each trace.
 function umbrella(){
  const page=notebook();
  const box=[88,60,799,741], [l,t,r,b]=box;
  const norm=([x,y])=>[(x-l)/(r-l),(y-t)/(b-t)];
  const polygon=[[88,383],[112,280],[144,235],[203,176],[264,139],[323,99],
   [332,60],[361,63],[371,89],[461,98],[507,110],[539,139],[599,152],[668,219],
   [705,275],[698,304],[622,307],[655,412],[683,457],[641,523],[643,597],[692,617],
   [706,563],[756,539],[799,579],[776,666],[697,721],[639,732],[441,735],[393,701],
   [350,710],[290,669],[320,613],[360,573],[383,545],[332,518],[334,444],[376,428],
   [374,338],[309,317],[250,343],[182,339],[131,389]].map(norm);
  function piece(rect,shape,x,y,extent,angle,kind,at,duration,hold){
   const data=analyzePhoto(page,rect,shape,null,'light');
   const {lum,w,h,clip,inverted,pageTone,colorScene}=data;
   const {detail}=photoTools.recommend(data),paper=!!shape,weight=paper?18:6,clean=18;
   const stamp=traceImage(data,true,detail/100,weight/100,paper,clean/100,false);
   photoSources.set(stamp,{lum,w,h,clip,inverted,pageTone,colorScene,paper,ink:true,drops:false,
    weight,detail,clean,retain:false});
   return {id:++nextId,stamp,x,y,extent,angle,zoom:1,name:'照片涂鸦',
    reveal:{kind,at,duration,hold,reverse:false}};
  }
  const layers=[
   piece(box.map(n=>n/page.width),polygon,.497,.498,.89,0,'trace',.42,2.62,3.93),
   piece([.129,.530,.264,.659],null,.21,.584,.158,351,'bloom',2.85,.68,3.14),
   piece([.785,.10,.90,.218],null,.797,.229,.119,9,'trace',3.48,.8,2.61)
  ];
  ['伞下小猫','左侧爱心','右上爱心'].forEach((name,i)=>layers[i].alias=name);
  // Map two pen landmarks through the photo trace's transparent padding.
  const body=layers[0],source=photoSources.get(body.stamp);
  const k=body.extent/Math.max(body.stamp.width,body.stamp.height);
  function tap(px,py,at){
   const [u,v]=norm([px,py]),x=body.x+(u-.5)*source.w*k,y=body.y+(v-.5)*source.h*k*.75;
   return ['impact','slide'].map((kind,i)=>dropLinks.attach({kind,x,y,at:at+i*.19},0,layers,ratioName));
  }
  const weather=motion.loaded(motion.validate({
   ink:'play',impact:57,slide:42,breath:82,x:.465,y:.49,begin:.06,freeze:null,
   spots:[{kind:'impact',x:.175,y:.16,at:.53},{kind:'slide',x:.175,y:.16,at:.75},
    ...tap(118,355,2.81),...tap(678,271,4.32),
    {kind:'impact',x:.883,y:.681,at:5.68},{kind:'slide',x:.883,y:.681,at:5.91}]
  }),layers,ratioName);
  return {bg:backgroundsById[0],bgIndex:0,ratio:ratioName,crop:null,effects:[76,69,62],
   layers,focus:null,motion:weather};
 }
 $('umbrellaExample').onclick=()=>{
  if(!glass||line||gesture)return;
  $('guide').close();tryScene(umbrella());
  notice('已打开「伞下小雨」，小猫与两颗爱心可分别编辑');
 };
 return {rain,wipe,ink,bird,umbrella,showMotion,tryTrace,notebook};
})();
