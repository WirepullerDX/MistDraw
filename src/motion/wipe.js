'use strict';
// A wipe is a short trajectory on the inside of the glass. Times are relative
// to contact, in seconds. The last point may cross the end of the 8 s loop.
const maxWipes=12, maxWipePoints=256, maxWipeTime=3.5;
const wipeWidth=82;
function validateWipes(data,result){
 if(data.wipes===undefined&&data.wipe===undefined)return;
 checkProject(Number.isInteger(data.wipe)&&bounded(data.wipe,0,100));
 checkProject(Array.isArray(data.wipes)&&data.wipes.length>0&&data.wipes.length<=maxWipes);
 result.wipe=data.wipe;
 result.wipes=data.wipes.map(stroke=>{
  checkProject(stroke&&bounded(stroke.at,0,weatherLoop)&&stroke.at<weatherLoop);
  checkProject(bounded(stroke.width,20,180)&&bounded(stroke.dry,1,4));
  checkProject(Array.isArray(stroke.points)&&stroke.points.length>0&&stroke.points.length<=maxWipePoints);
  let last=0;
  const points=stroke.points.map((p,i)=>{
   checkProject(Array.isArray(p)&&p.length===3&&bounded(p[0],0,1)&&bounded(p[1],0,1));
   checkProject(bounded(p[2],last,maxWipeTime)&&(i>0||p[2]===0));
   last=p[2];
   return [p[0],p[1],last];
  });
  return {at:stroke.at,width:stroke.width,dry:stroke.dry,points};
 });
}
// Limit motion files by resampling the path, retaining corners and pauses.
// The speed of a long gesture is compressed proportionally into the loop.
function wipeSample(line,x,y,stamp){
 const list=line.samples,t=Math.max(list.at(-1)?.[2]||0,(stamp-line.start)/1000);
 const p=[unit(x),unit(y),t],last=list.at(-1);
 if(last&&Math.hypot((last[0]-p[0])*line.w,(last[1]-p[1])*line.h)<2.2&&t-last[2]<.07)return;
 if(list.length>=maxWipePoints){
  // A low area implies near-linear motion. Protect changes of speed by
  // comparing actual position to the time-interpolated chord as well.
  const cost=[];
  for(let i=1;i<list.length-1;i++){
   const a=list[i-1],b=list[i],c=list[i+1],f=(b[2]-a[2])/(c[2]-a[2]||1);
   const dx=(b[0]-(a[0]+(c[0]-a[0])*f))*line.w;
   const dy=(b[1]-(a[1]+(c[1]-a[1])*f))*line.h;
   cost.push([i,dx*dx+dy*dy]);
  }
  const drop=new Set();
  for(const [i] of cost.sort((a,b)=>a[1]-b[1])){
   if(!drop.has(i-1)&&!drop.has(i+1))drop.add(i);
   if(drop.size>=64)break;
  }
  line.samples=list.filter((v,i)=>!drop.has(i));
 }
 line.samples.push(p);
}
function wipeTrail(line){
 const end=line.samples.at(-1)[2];
 const factor=end>maxWipeTime?maxWipeTime/end:1;
 const points=line.samples.map(([x,y,t])=>[x,y,Math.min(maxWipeTime,t*factor)]);
 return {at:line.at,width:line.width,dry:line.dry,points};
}

// A set of swipes can form a single drawing. Preserve its overall proportions
// and spacing across aspect changes, and avoid cumulative rounding or shrinkage.
const wipeLayouts=new WeakMap();
function fitWipes(wipes,from,to){
 const source=wipeLayouts.get(wipes)||{wipes,ratio:from};
 if(source.ratio===to)return source.wipes;
 function size(ratio){
  const [x,y]=ratio.split(':').map(Number),k=Math.min(x,y);
  return [x/k,y/k];
 }
 const [sw,sh]=size(source.ratio),[dw,dh]=size(to);
 let l=1,t=1,r=0,b=0;
 for(const stroke of source.wipes)for(const [x,y] of stroke.points){
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
 }
 const x=(l+r)/2,y=(t+b)/2;
 const k=Math.min(1,dw/((r-l)*sw||1),dh/((b-t)*sh||1));
 const sx=k*sw/dw,sy=k*sh/dh;
 const rx=unit((r-l)*sx)*.5,ry=unit((b-t)*sy)*.5;
 const u=clamp(x,rx,1-rx),v=clamp(y,ry,1-ry);
 const result=source.wipes.map(s=>({...s,width:clamp(s.width*k,20,180),
  points:s.points.map(([a,b,time])=>[unit(u+(a-x)*sx),unit(v+(b-y)*sy),time])}));
 wipeLayouts.set(result,source);
 return result;
}

// Interpolate only the leading segment. Older bends follow quadratic arcs,
// which makes both a sparse mouse gesture and high-rate pen input smooth.
function tracedPath(points,age,w,h){
 const trail=[],n=points.length;
 for(let i=0;i<n;i++){
  const [x,y,t]=points[i];
  if(t>age&&i){
   const [px,py,start]=points[i-1],f=unit((age-start)/(t-start||1));
   trail.push([(px+(x-px)*f)*w,(py+(y-py)*f)*h]);break;
  }
  trail.push([x*w,y*h]);
 }
 const end=trail.at(-1);
 const dot=trail.every(([x,y])=>Math.abs(end[0]-x)<.05&&Math.abs(end[1]-y)<.05);
 const path=new Path2D();
 path.moveTo(...trail[0]);
 for(let i=1;i<trail.length-1;i++){
  const [x,y]=trail[i],next=trail[i+1];
  path.quadraticCurveTo(x,y,(x+next[0])/2,(y+next[1])/2);
 }
 path.lineTo(...trail.at(-1));
 return {path,end,trail,dot};
}
// Pressure falloff at a fingertip, and the gaps left by individual ridges.
const wipeRim=[[1.06,.09],[1,.27],[.94,.54],[.84,.65],[.62,.43]];
const wipeRidges=[[-.14,.42,.014,.14],[.38,-.09,.026,.09],[.12,.35,.009,.21],[-.28,-.19,.012,.08]];
const fastRim=[[1.02,.29],[.93,.59],[.79,.79]];
const fastRidges=[wipeRidges[0],wipeRidges[2]];
function paintWipe(c,{trace,fade,width,water},fast=false){
 const {path,end}=trace;
 // A fingertip leaves a softer rim and several thin, less wet ridges.
 for(const [span,alpha] of fast?fastRim:wipeRim){
  c.lineWidth=width*span;c.globalAlpha=alpha*fade;
  // Some engines discard a zero-length path, including a stationary
  // press with several identical input samples. Give a tap a real footprint.
  if(trace.dot){
   c.beginPath();c.arc(end[0],end[1],width*span*.5,0,2*Math.PI);c.fill();
  }else c.stroke(path);
 }
 c.globalCompositeOperation='destination-out';
 for(const [dx,dy,size,strength] of fast?fastRidges:wipeRidges){
  c.save();c.translate(dx*width,dy*width);c.lineWidth=width*size;
  c.globalAlpha=strength*fade;c.stroke(path);c.restore();
 }
 c.globalCompositeOperation='source-over';
 if(water>1){
  const [x,y]=end,lower=y+width*.43;
  const drip=new Path2D();drip.moveTo(x,lower);
  drip.bezierCurveTo(x-width*.04,lower+water*.47,x+width*.035,lower+water*.73,x-width*.012,lower+water);
  c.globalAlpha=.84*fade;c.lineWidth=width*.054;c.stroke(drip);
  c.beginPath();c.ellipse(x-width*.012,lower+water,width*.05,width*.073,0,0,Math.PI*2);
  c.fillStyle='#000';c.fill();
 }
}
const wetTail=(width,age)=>width*.95*(1-Math.exp(-Math.max(0,age)*1.8));
// Bake only the local alpha mask. The new layer continues to refract any
// newly chosen background, and can be reopened in the sketch editor.
function wipeLayer(stroke){
 const {w,h}=glass,trace=tracedPath(stroke.points,Infinity,w,h);
 const width=stroke.width*shortSide()/1080,water=wetTail(width,.36);
 const xs=trace.trail.map(p=>p[0]),ys=trace.trail.map(p=>p[1]),pad=width*.62+3;
 const x=Math.max(0,Math.floor(Math.min(...xs)-pad)),y=Math.max(0,Math.floor(Math.min(...ys)-pad));
 const right=Math.min(w,Math.ceil(Math.max(...xs)+pad)),bottom=Math.min(h,Math.ceil(Math.max(...ys,trace.end[1]+water)+pad));
 const c=surface(right-x,bottom-y,true);
 c.translate(-x,-y);c.lineCap=c.lineJoin='round';c.strokeStyle='#000';
 paintWipe(c,{trace,fade:1,width,water});
 const {stamp,left,top}=cropInk(c,true);
 const pen=inkRecorder(stamp);pen.stroke(stroke.points,w,h,x+left,y+top);pen.finish();
 return {id:++nextId,stamp,name:'手绘图案',handDrawn:true,zoom:1,angle:0,
  x:(x+left+stamp.width/2)/w,y:(y+top+stamp.height/2)/h,extent:Math.max(stamp.width,stamp.height)/shortSide()};
}
class WipePass{
 constructor(pane){
  const {width,height,clear}=pane;
  this.plane=surface(width,height,true);
  const glass=surface(width,height,true);
  glass.putImageData(new ImageData(clear,width,height),0,0);
  this.glass=glass.canvas;
  this.w=pane.w;this.h=pane.h;
  this.scale=width/this.w;
 }
 draw(output,config,time,playing,still=false){
  const live=[];
  let x0=this.w,y0=this.h,x1=0,y1=0;
  for(const stroke of config.wipes){
   const end=stroke.points.at(-1)[2],t=still?end+.36:ageOf(time,stroke.at),age=t-end;
   if(age>=stroke.dry)continue;
   const fade=still?1:1-ease((age/stroke.dry-.11)/.89);
   const width=stroke.width*(.74+.26*fade);
   const trace=tracedPath(stroke.points,t,this.w,this.h);
   for(const [x,y] of trace.trail){
    x0=Math.min(x0,x-width*.67);y0=Math.min(y0,y-width*.67);
    x1=Math.max(x1,x+width*.67);y1=Math.max(y1,y+width*.67);
   }
   const water=wetTail(width,age);
   y1=Math.max(y1,trace.end[1]+width*.61+water);
   live.push({trace,fade,width,water});
  }
  if(!live.length)return;
  // Bound the cost of many simultaneous curves on a moving preview.
  // Only the coverage mask is coarser. The glass is always sampled at
  // full resolution. Pausing, snapshots and file exports take the exact path.
  const fast=playing&&live.length>1&&live.reduce((n,v)=>n+v.trace.trail.length,0)>200;
  const plate=this.plane,step=fast?2:1;
  const c=fast?(this.draft??=surface(plate.canvas.width/2,plate.canvas.height/2,true)):plate;
  const k=this.scale/step;
  // Work only on the bounding rectangle of currently wet strokes.
  const l=clamp(Math.floor(x0*k)-2,0,c.canvas.width),top=clamp(Math.floor(y0*k)-2,0,c.canvas.height);
  const w=Math.min(c.canvas.width,Math.ceil(x1*k)+2)-l;
  const h=Math.min(c.canvas.height,Math.ceil(y1*k)+2)-top;
  if(w<=0||h<=0)return;
  c.save();
  c.beginPath();c.rect(l,top,w,h);c.clip();c.clearRect(l,top,w,h);
  c.scale(k,k);c.lineCap=c.lineJoin='round';c.strokeStyle='#000';
  for(const shape of live)paintWipe(c,shape,fast);
  const region=[l*step,top*step,w*step,h*step];
  if(fast){
   c.restore();
   plate.save();plate.beginPath();plate.rect(...region);plate.clip();
   plate.clearRect(...region);plate.drawImage(c.canvas,l,top,w,h,...region);
  }else{
   plate.setTransform(1,0,0,1,0,0);plate.globalAlpha=1;
  }
  plate.globalCompositeOperation='source-in';
  plate.drawImage(this.glass,...region,...region);plate.restore();
  output.globalAlpha=config.wipe/100;
  output.drawImage(plate.canvas,...region,l/k,top/k,w/k,h/k);
  output.globalAlpha=1;
 }
}
