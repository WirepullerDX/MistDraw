'use strict';
// Keep the source of a manual drop in the local coordinate system of its
// drawing. The direction of gravity, drop diameter and timing stay on the
// glass. A history entry owns its own layer order and resolved positions.
const dropLinks=(()=>{
 function axes(item,aspect){
  const [w,h]=aspect.split(':').map(Number),a=item.angle*Math.PI/180;
  const size=Math.min(w,h)*item.extent*item.zoom;
  return {c:Math.cos(a),s:Math.sin(a),dx:size/w,dy:size/h};
 }
 function attach(spot,layer,layers=currentLayers(),aspect=ratio){
  const {follow,dormant,...point}=spot;
  const item=layers[layer];
  if(!item)return point;
  const {c,s,dx,dy}=axes(item,aspect);
  const x=(spot.x-item.x)/dx,y=(spot.y-item.y)/dy;
  point.follow={layer,u:x*c+y*s,v:y*c-x*s};
  if(item.hidden)point.dormant=true;
  return point;
 }
 function resolve(spot,layer,item,aspect){
  const {u,v}=spot.follow;
  const {c,s,dx,dy}=axes(item,aspect);
  const x=item.x+dx*(u*c-v*s),y=item.y+dy*(u*s+v*c);
  const inactive=!!item.hidden||x< -1e-10||x>1+1e-10||y< -1e-10||y>1+1e-10;
  // Avoid changing a coordinate by a rounding error. Reusing the object
  // also preserves cached lens maps when an unrelated drawing changes.
  const px=Math.abs(spot.x-x)<1e-12?spot.x:unit(x);
  const py=Math.abs(spot.y-y)<1e-12?spot.y:unit(y);
  if(layer===spot.follow.layer&&px===spot.x&&py===spot.y&&inactive===!!spot.dormant)return spot;
  const next={...spot,x:px,y:py,follow:{layer,u,v}};
  if(inactive)next.dormant=true;else delete next.dormant;
  return next;
 }
 function read(value){
  const {layer,u,v}=value||{};
  // The smallest accepted stamp has extent .00001 and zoom .1.
  checkProject(Number.isInteger(layer)&&bounded(layer,0,999)&&bounded(u,-3000000,3000000)&&bounded(v,-3000000,3000000));
  return {layer,u,v};
 }
 function layout(cfg,before,after,aspect,copies){
  if(!cfg?.spots?.some(s=>s.follow))return cfg;
  const spots=[],additional=[];
  for(const spot of cfg.spots){
   if(!spot.follow){spots.push(spot);continue}
   const original=before[spot.follow.layer];
   checkProject(!!original);
   const layer=before===after?spot.follow.layer:after.findIndex(l=>l.id===original.id);
   if(layer<0)continue;
   spots.push(resolve(spot,layer,after[layer],aspect));
   const target=copies?.get(original.id);
   if(target!==undefined)additional.push(resolve(spot,target,after[target],aspect));
  }
  if(spots.length+additional.length<=8)spots.push(...additional);
  else notice('最多保留 8 个落点，已复制图案，原有落点保持不变');
  if(spots.length===cfg.spots.length&&spots.every((s,i)=>s===cfg.spots[i]))return cfg;
  return {...cfg,spots};
 }
 return {attach,read,layout};
})();

// The preview controls never enter the rendered canvas. Point IDs occupy
// 0–7, breath uses -1 and wipe paths start at 8.
function setupPositions(read,write,view,clock){
 const wrap=$('motionPins'),tools=$('pinTools'),select=$('pinSelect'),edit=$('editPositions');
 const follow=$('pinFollow');
 const hint=$('simHint'),before=hint.textContent;
 // Track pending conversions by identity so deleting a different gesture
 // cannot accidentally turn its successor into a permanent layer.
 const fixed=new Set();
 const name={impact:'雨点',slide:'水珠',breath:'哈气',wipe:'擦雾'};
 const glyph={impact:'shower',slide:'bead',breath:'wind',wipe:'wipe'};
 let active=false,choice=null,drag=null,pins=[],signature='',curve=null;
 function place(pin,point){
  pin.style.left=point.x*100+'%';pin.style.top=point.y*100+'%';
 }
 function point(i=choice){
  const cfg=read();
  if(i<0)return {kind:'breath',x:cfg.x,y:cfg.y,at:cfg.begin};
  if(i<8)return cfg.spots[i];
  const wipe=cfg.wipes[i-8];
  let l=1,t=1,r=0,b=0;
  for(const [x,y] of wipe.points){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)}
  return {...wipe,kind:'wipe',x:(l+r)/2,y:(t+b)/2,l,t,r,b};
 }
 function change(patch,exact=false){
  const cfg=read(),i=choice;
  if(i<0){
   const {at:begin,x,y}={...point(),...patch};
   write({...cfg,begin,x,y});
  }else{
   const key=i<8?'spots':'wipes',j=i<8?i:i-8;
   const previous=cfg[key][j];
   let next=exact?patch:{...previous,...patch};
   if(!exact&&next.follow&&patch.x!==undefined)next=dropLinks.attach(next,next.follow.layer);
   if(fixed.delete(previous))fixed.add(next);
   write({...cfg,[key]:cfg[key].map((el,k)=>j===k?next:el)});
  }
 }
 function trace(){
  if(choice<8){curve?.remove();curve=null;return}
  if(!curve){
   const ns='http://www.w3.org/2000/svg';
   curve=document.createElementNS(ns,'svg');
   curve.setAttribute('viewBox','0 0 1000 1000');curve.setAttribute('preserveAspectRatio','none');
   curve.setAttribute('class','wipeCurve');curve.setAttribute('aria-hidden','true');
   for(const line of ['base','core']){
    const path=document.createElementNS(ns,'polyline');
    path.setAttribute('fill','none');path.setAttribute('stroke',line==='base'?'white':'#5467ee');
    path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');
    path.setAttribute('stroke-width',line==='base'?4:2);path.setAttribute('vector-effect','non-scaling-stroke');
    curve.append(path);
   }
   wrap.prepend(curve);
  }
  const pts=point().points.map(([x,y])=>(x*1000)+','+(y*1000)).join(' ');
  for(const poly of curve.children)poly.setAttribute('points',pts);
 }
 function field(id,value,text){
  const input=$(id);
  input.value=value;range(input);input.previousElementSibling.value=text;
  input.setAttribute('aria-valuetext',text);
 }
 function dropTitle(i){
  const point=read().spots[i];
  return name[point.kind]+' '+(i+1)+(point.follow?' · 跟随':'');
 }
 function targetControl(){
  const layers=currentLayers(),show=active&&choice>=0&&choice<8&&layers.length>0;
  follow.hidden=!show;
  if(!show)return;
  if(!follow.options.length){
   const options=document.createDocumentFragment();
   options.append(new Option('固定落点','-1'));
   const group=document.createElement('optgroup');group.label='跟随图层';
   for(let i=layers.length-1;i>=0;i--){
    const item=layers[i],label='#'+item.id+' '+layerTitle(item)+(item.hidden?'（已隐藏）':'');
    const option=new Option(label,String(i));
    option.disabled=!!item.hidden;group.append(option);
   }
   options.append(group);follow.append(options);
  }
  const spot=point();
  follow.value=String(spot.follow?.layer??-1);
  follow.classList.toggle('linked',!!spot.follow);
  follow.title=spot.follow?'跟随 '+follow.selectedOptions[0].textContent+'，选择「固定落点」解除跟随':'将落点固定在玻璃上，或让它跟随图层';
  if(!fixed.size)hint.textContent=spot.dormant?'图层已隐藏或落点在画面外，暂不播放。':
   spot.follow?'落点跟随图层 #'+layers[spot.follow.layer].id+'，拖动标记可微调。':'拖动标记，点「固定落点」可跟随图层。';
 }
 function stay(){
  const keep=fixed.has(read().wipes?.[choice-8]);
  $('pinLayer').hidden=choice<8;
  pressed($('pinLayer'),keep);
  $('pinLayer').querySelector('span').textContent=keep?'取消转换':'转为图层';
  $('applyMotion').textContent=fixed.size?'应用并转为 '+fixed.size+' 层':'应用效果';
  hint.textContent=fixed.size?'已选 '+fixed.size+' 笔，应用后保留为手绘图层。':active?'拖动标记，或从列表中选择动效。':before;
  for(const option of select.options){
   const i=+option.value;
   if(i>=8)option.textContent='擦雾 '+(i-7)+(fixed.has(read().wipes?.[i-8])?' · 转图层':'');
  }
  for(const id of ['pinStart','pinDry','pinDuration','pinNow','pinReplay']){
   const el=$(id);el.disabled=keep;
   if(el.tagName==='INPUT')el.parentElement.classList.toggle('muted',keep);
  }
 }
 function detail(){
  const item=point();stay();targetControl();
  const play=$('pinReplay'),muted=!read()[item.kind];
  play.querySelector('span').textContent=muted?'开启并播放':'从这里播放';
  play.title=(muted?'开启'+name[item.kind]+'效果，':'')+'从所选动效开始播放';
  field('pinStart',Math.min(7999,Math.round(item.at*1000)),item.at.toFixed(2)+' 秒');
  $('wipeParams').hidden=choice<8;
  if(choice>=8){
   field('pinWidth',item.width,Math.round(item.width*shortSide()/1080)+' px');
   field('pinDry',item.dry*10,item.dry.toFixed(1)+' 秒');
   const extent=Math.max(item.r-item.l,item.b-item.t),duration=item.points.at(-1)[2];
   const dot=extent<.0001;
   $('pinScale').parentElement.hidden=$('pinDuration').parentElement.hidden=dot;
   field('pinScale',extent*100,Math.round(extent*100)+'%');
   field('pinDuration',duration*100,duration.toFixed(2)+' 秒');
  }
  const ticks=$('cueTicks');
  while(ticks.children.length>pins.length)ticks.lastElementChild.remove();
  pins.forEach((pin,i)=>{
   let tick=ticks.children[i];
   if(!tick){tick=document.createElement('b');ticks.append(tick)}
   const k=+pin.dataset.index;
   tick.style.left=(point(k).at*100/weatherLoop)+'%';
   tick.className=k===choice?'current':'';
  });
 }
 function choose(i){
  choice=i;select.value=String(i);
  for(const pin of pins)pressed(pin,+pin.dataset.index===i);
  $('removePin').textContent=i<0?'居中':'删除';
  $('removePin').title=i<0?'将呼气位置移回中间':'删除当前动效';
  trace();detail();
 }
 function move(x,y,base=point()){
  if(!base)return;
  if(choice<8){
   const dormant=base.dormant;
   change({x:unit(x),y:unit(y)});
   if(dormant!==point().dormant||dormant)targetControl();
  }
  else{
   const dx=clamp(x-base.x,-base.l,1-base.r),dy=clamp(y-base.y,-base.t,1-base.b);
   change({points:base.points.map(([u,v,t])=>[unit(u+dx),unit(v+dy),t])});
   trace();
  }
  const pin=pins.find(b=>+b.dataset.index===choice);
  if(pin)place(pin,point());
 }
 function draw(){
  const cfg=read(),show=!!cfg.breath||cfg.begin!==0||cfg.x!==.5||cfg.y!==.5;
  const choices=cfg.spots.map((v,i)=>i);
  if(show)choices.unshift(-1);
  if(cfg.wipes)cfg.wipes.forEach((_,i)=>choices.push(8+i));
  edit.disabled=!choices.length;
  if(edit.disabled||!$('motionDialog').open)active=false;
  pressed(edit,active);
  edit.querySelector('span').textContent=active?'完成编排':'位置与时间';
  wrap.hidden=tools.hidden=$('pinDetail').hidden=!active;
  $('motionDialog').classList.toggle('arranging',active);
  stay();
  if(!active){
   drag=null;pins=[];curve=null;signature='';wrap.replaceChildren();$('cueTicks').replaceChildren();return;
  }
  $('resetPositions').disabled=!(cfg.spots.length||cfg.x!==.5||cfg.y!==.5);
  const next=choices.map(i=>i+point(i).kind).join(',');
  if(next===signature){
   pins.forEach(pin=>place(pin,point(+pin.dataset.index)));
   choose(choice);return;
  }
  signature=next;curve=null;select.replaceChildren();wrap.replaceChildren();
  pins=choices.map(i=>{
   const kind=point(i).kind;
   const title=i<0?name[kind]+'位置':i<8?dropTitle(i):name[kind]+' '+(i-7);
   select.add(new Option(title,String(i)));
   const pin=button(wrap,title,()=>choose(i));
   pin.innerHTML=icon(glyph[kind]);pin.dataset.index=i;pin.dataset.type=kind;
   pin.onkeydown=e=>{
    const dir={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key];
    if(!dir)return;
    e.preventDefault();choose(i);
    const delta=e.shiftKey?10:1,from=point();
    move(from.x+dir[0]*delta/art.width,from.y+dir[1]*delta/art.height);
   };
   place(pin,point(i));
   return pin;
  });
  const linked=cfg.spots.findIndex(s=>s.follow&&!s.dormant);
  const preferred=cfg.wipes?.length?choices.at(-1):linked>=0?linked:choices[0];
  choose(choices.includes(choice)?choice:preferred);
 }
 function close(){fixed.clear();active=false;choice=null;follow.replaceChildren();draw()}
 function kept(){return fixed.size?read().wipes.filter(s=>fixed.has(s)):[]}
 function live(cfg){
  if(!fixed.size)return cfg;
  const wipes=cfg.wipes.filter(s=>!fixed.has(s));
  if(wipes.length)return {...cfg,wipes};
  const next={...cfg};delete next.wipes;delete next.wipe;
  return next;
 }
 edit.onclick=()=>{active=!active;draw()};
 select.onchange=()=>choose(+select.value);
 follow.onchange=()=>{
  if(choice===null||choice<0||choice>=8)return;
  change(dropLinks.attach(point(),+follow.value),true);
  const title=dropTitle(choice),pin=pins.find(el=>+el.dataset.index===choice);
  select.selectedOptions[0].textContent=title;
  pin.title=title;pin.setAttribute('aria-label',title);
  detail();
 };
 $('removePin').onclick=()=>{
  if(choice<0)move(.5,.5);
  else{
   const cfg=read();
   if(choice<8)write({...cfg,spots:cfg.spots.filter((v,i)=>i!==choice)});
   else{
    fixed.delete(cfg.wipes[choice-8]);
    const next={...cfg,wipes:cfg.wipes.filter((v,i)=>i!==choice-8)};
    if(!next.wipes.length){delete next.wipes;delete next.wipe;$('wipeStrength').hidden=true}
    write(next);
   }
   draw();
  }
 };
 $('resetPositions').onclick=()=>{
  write({...read(),x:.5,y:.5,spots:[]});
  active=false;choice=null;draw();
 };
 $('pinLayer').onclick=()=>{
  const item=read().wipes[choice-8];
  if(!fixed.delete(item))fixed.add(item);
  stay();write(read(),true);
 };
 $('pinScale').oninput=e=>{
  const base=point(),span=Math.max(base.r-base.l,base.b-base.t);
  if(span<.0001)return;
  const scale=(+e.target.value/100)/span;
  const hx=unit((base.r-base.l)*scale)*.5,hy=unit((base.b-base.t)*scale)*.5;
  const cx=clamp(base.x,hx,1-hx),cy=clamp(base.y,hy,1-hy);
  change({points:base.points.map(([x,y,t])=>[unit((x-base.x)*scale+cx),unit((y-base.y)*scale+cy),t])});
  trace();detail();
  place(pins.find(el=>+el.dataset.index===choice),point());
 };
 $('pinDuration').oninput=e=>{
  const {points}=point(),duration=+e.target.value/100,last=points.at(-1)[2];
  if(points.length<2)return;
  change({points:points.map(([x,y,t],i)=>[x,y,duration*(last?t/last:i/(points.length-1))])});
  detail();
 };
 $('pinStart').oninput=e=>{change({at:+e.target.value/1000});detail()};
 $('pinWidth').oninput=e=>{change({width:+e.target.value});detail()};
 $('pinDry').oninput=e=>{change({dry:+e.target.value/10});detail()};
 $('pinNow').onclick=()=>{change({at:clock()});detail()};
 $('pinReplay').onclick=()=>{const item=point();view(item.at,item.kind)};
 wrap.onpointerdown=e=>{
  if(drag||!e.isPrimary||e.button!==0)return;
  const pin=e.target.closest('button');
  if(pin)choose(+pin.dataset.index);
  const rect=wrap.getBoundingClientRect(),p=pointer(e,rect),from=point();
  drag={id:e.pointerId,rect,x:pin?from.x-p[0]:0,y:pin?from.y-p[1]:0,from};
  wrap.setPointerCapture(e.pointerId);
  if(!pin)move(...p);
 };
 wrap.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const [x,y]=pointer(e,drag.rect);move(x+drag.x,y+drag.y,drag.from);
 };
 wrap.onpointercancel=e=>{
  if(drag?.id!==e.pointerId)return;
  if(drag.from.follow){
   change(drag.from,true);
   place(pins.find(el=>+el.dataset.index===choice),point());detail();
  }else move(drag.from.x,drag.from.y,drag.from);
  drag=null;
 };
 wrap.onlostpointercapture=()=>{drag=null};
 return {draw,close,kept,live};
}
