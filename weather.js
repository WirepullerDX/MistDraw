'use strict';
// All positions are relative to a pane of glass. A frame depends only on
// its time within the loop. Seeking, pausing and exporting need no replay.
const weatherLoop=8;
const ageOf=(time,origin=0)=>((time-origin)%weatherLoop+weatherLoop)%weatherLoop;
const unit=n=>Math.max(0,Math.min(1,n));
function ease(x){
 x=unit(x);
 return x*x*(3-2*x);
}
function weatherEvents(){
 const random=seeded(50128);
 const hits=[],runs=[];
 for(let i=0;i<220;i++){
  const r=2+Math.pow(random(),2.15)*10;
  hits.push({x:random(),y:random(),r,start:i?random()*weatherLoop:0,
   life:1.5+random()*2.6,shape:i%8,seed:Math.floor(random()*0xffffff),
   skew:random()*.38-.19,stretch:random()*.36+.92,fall:random()**2*2.6+.22});
 }
 for(let i=0;i<24;i++){
  const travel=random()*.46+.3;
  runs.push({x:random(),y:random()*.8-.09,r:random()*6+5,shape:i%8,
   start:random()*weatherLoop,seed:Math.floor(random()*0xffffff),
   travel,life:3.3+random()*3.5,lean:random()*.05-.025});
 }
 return {hits,runs};
}
const weatherTable=weatherEvents();
const hitCount=level=>level?Math.ceil(6+level*1.98):0;
const runCount=level=>level?Math.ceil(1+level*.23):0;

// A lens atlas holds the warped sampling coordinates, rim shadow and two
// reflected glints. Small differences in contact angle break the circular
// outline. The background under each bead comes from the clear glass plate.
const lensMaps=[];
function lensMap(shape){
 const n=40,map=new Float32Array(n*n*5),r=seeded(563+shape),phase=r()*6,bend=r()*.23-.115;
 for(let v=0,i=0;v<n;v++)for(let u=0;u<n;u++,i+=5){
  const y=(v+.5)/n*2.4-1.2,x=(u+.5)/n*2.4-1.2+y*bend;
  const angle=Math.atan2(y,x);
  const radius=Math.hypot(x*(1-.12*y),y)+.034*Math.sin(3*angle+phase)+.024*Math.sin(5*angle-phase);
  if(radius>1.06)continue;
  const edge=ease((radius-.73)*4),inside=Math.sqrt(Math.max(0,1-radius*radius));
  const magnify=1.07+2.22*inside;
  map[i]=-x*magnify;
  map[i+1]=-y*magnify-.36;
  const bottom=ease((y+.14)*1.46)*(1-edge*.6);
  const sun=unit(1-((x+.22)**2*6.4+(y-.57)**2*31))**2;
  const spec=unit(1-((x-.06)**2*12+(y+.77+.26*x*x)**2*110));
  const film=ease((radius-.78)*7)*(1-ease((radius-.96)*14));
  map[i+2]=.66+.22*y+.14*inside-edge*.25;
  const shine=unit(1-((x+.38)**2*86+(y+.52)**2*158));
  map[i+3]=bottom*85+sun*148+spec*217+shine*132+film*(39-38*x);
  map[i+4]=Math.round((238-36*inside)*ease((1.055-radius)*10));
 }
 return map;
}
// Arrival times and the turbulent edge do not depend on the point touched.
// Only the local color lookup changes when the user takes another breath.
let cloudTemplate;
function fogShape(){
 if(cloudTemplate)return cloudTemplate;
 const n=512;
 const start=new Float32Array(n*n),end=new Float32Array(n*n),opacity=new Float32Array(n*n);
 const grain=new Int8Array(n*n),indices=new Uint32Array(n*n);
 let count=0;
 const rand=seeded(7342);
 const broad=field(n,n,91,92,rand),fine=field(n,n,12,17,rand),swirl=field(n,n,46,37,rand);
 const stretch=field(n,n,4,31,rand);
 for(let j=0,i=0;j<n;j++)for(let k=0;k<n;k++,i++){
  const pj=j/n-.56,px=k/n-.5;
  const q=rand()+rand()-1;
  const turbulence=broad[i]*.125+swirl[i]*.090+fine[i]*.043+stretch[i]*.018;
  const a=px+pj*.11+pj*turbulence*.8;
  const b=pj*(1.11+.35*pj)+turbulence*.18;
  const dist=Math.sqrt(a*a+b*b);
  const rad=dist+turbulence*unit(dist*5)+q*.017;
  const edge=1-ease((dist-.34)*7.8);
  opacity[i]=edge*(1-ease((rad-.17)/.285))*(.93+q*.072+turbulence*.55);
  start[i]=Math.max(0,rad*rad*7.8+rad*.62+turbulence*.33);
  end[i]=5.3-rad*7.3+broad[i]*.58+fine[i]*.63+swirl[i]*1.26+q*.19;
  grain[i]=Math.round(q*17+fine[i]*11+stretch[i]*8);
  if(opacity[i]>.001)indices[count++]=i;
 }
 return cloudTemplate={n,start,end,opacity,grain,indices:indices.subarray(0,count)};
}
// Very short-lived suspended vapor in front of the window. Turbulence
// curls at the edges as each puff entrains air and drifts upward.
const wisps=[];
function wisp(id){
 const rand=seeded(4552+id*335),n=160;
 const ctx=surface(n,n,true),pixels=ctx.createImageData(n,n);
 const low=field(n,n,49,38,rand),mid=field(n,n,17,17,rand),fine=field(n,n,7,5,rand);
 for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
  const u=(x+.5)/n-.5,v=(y+.5)/n-.5;
  const a=low[i],b=mid[i],c=fine[i];
  const d=Math.hypot(u+.1*b,v+.16*a+.06*b);
  const falloff=1-ease((Math.hypot(u,v)-.2)/.3);
  const density=ease((.39-d+a*.16+b*.095+c*.035)/.24);
  const alpha=falloff*density*(.7+a*.42+b*.24+c*.1);
  pixels.data[i*4]=225;pixels.data[i*4+1]=241;pixels.data[i*4+2]=251;
  pixels.data[i*4+3]=Math.round(255*alpha);
 }
 ctx.putImageData(pixels,0,0);
 return ctx.canvas;
}
function vapor(ctx,x,y,level,time){
 if(time>2.35)return;
 for(let i=0;i<7;i++){
  const t=time-i*.108;
  if(t<=0||t>1.65)continue;
  const u=1-Math.exp(-t*3.65),direction=i%2?1:-1;
  const cx=x+direction*u*(48+14*i)+Math.sin(i*2+t*3)*18*u;
  const cy=y+19-(38+i*13)*u-t*t*52;
  const radius=32+(118+23*(i%3))*u+68*t;
  const sprite=wisps[i%3]??=wisp(i%3);
  ctx.save();
  ctx.translate(cx,cy);ctx.rotate(direction*(t*.55+i*.61));
  ctx.globalAlpha=.23*level*ease(t/.29)*(1-ease((t-.28)/1.32));
  ctx.drawImage(sprite,-radius,-radius*.91,radius*2,radius*1.82);
  ctx.restore();
 }
}
class WeatherPane {
 constructor(source){
  this.editor=source;
  this.width=source.w;this.height=source.h;
  this.w=source.w*1080/Math.min(source.w,source.h);
  this.h=source.h*1080/Math.min(source.w,source.h);
  this.clear=source.clear;this.mist=source.mist;
  this.beads=new Map();this.tracks=new Map();this.spots=[];
 }
 lens(key,x,y,r,shape,refresh=false){
  let sprite=this.beads.get(key);
  if(sprite&&!refresh)return sprite.ctx.canvas;
  if(!sprite){
   const ctx=surface(40,40,true);
   this.beads.set(key,sprite={ctx,data:ctx.createImageData(40,40)});
  }
  const map=lensMaps[shape]??=lensMap(shape),out=sprite.data.data;
  const {width,height,clear,mist}=this,scale=width/this.w;
  const centerX=width*.36+x*scale*.28,centerY=height*.39+y*scale*.28;
  for(let i=0,j=0;i<map.length;i+=5,j+=4){
   const a=map[i+4];
   if(!a)continue;
   const u=clamp(Math.round((x+map[i]*r)*scale),0,width-1);
   const v=clamp(Math.round((y+map[i+1]*r)*scale),0,height-1);
   const b=(v*width+u)*4,shadow=map[i+2],light=map[i+3];
   // At the curved surface a smaller, inverted reflection of the scene
   // mixes with the nearby transmitted colors. Its horizon stays coherent.
   const wideX=clamp(Math.round(centerX+map[i]*width*.167),0,width-1);
   const wideY=clamp(Math.round(centerY+map[i+1]*height*.169),0,height-1);
   const q=4*(wideY*width+wideX);
   out[j]=(clear[b]*.59+mist[q]*.41)*shadow+light;
   out[j+1]=(clear[b+1]*.59+mist[q+1]*.41)*shadow+light*1.035;
   out[j+2]=(clear[b+2]*.59+mist[q+2]*.41)*shadow+light*1.08;
   out[j+3]=a;
  }
  sprite.ctx.putImageData(sprite.data,0,0);
  return sprite.ctx.canvas;
 }
 bead(ctx,image,x,y,rx,ry,alpha){
  ctx.globalAlpha=unit(alpha);
  ctx.drawImage(image,x-rx*1.2,y-ry*1.2,rx*2.4,ry*2.4);
 }
 // Initial flattening, a short outward spray, then a damped oscillation.
 hit(ctx,event,t,strength,key){
  if(t>=event.life)return;
  const x=event.x*this.w,y=event.y*this.h;
  const r=event.r*(.79+strength*.43),fade=ease((event.life-t)/.87);
  const lens=this.lens(key,x,y,event.r,event.shape);
  const wobble=Math.exp(-t*13)*Math.cos(t*42);
  const slide=r*event.fall*(1-Math.exp(-t*.71));
  const sx=1+wobble*.61,sy=(1-.34*wobble)*event.stretch;
  const visibility=(.62+.34*unit(r/7))*fade;
  if(r>3&&t<1.28){
   const rand=seeded(event.seed),splay=1-Math.exp(-t*13);
   const count=4+Math.floor(r*.66);
   for(let j=0;j<count;j++){
    const angle=(j+rand())*Math.PI*2/count,range=r*(1.3+rand()*3.6)*splay;
    const size=r*(.1+rand()*.235);
    const a=unit(1-t/(.37+.91*rand()));
    if(a<=0)continue;
    const px=x+range*Math.cos(angle),py=y+.82*range*Math.sin(angle)+t*t*r;
    this.bead(ctx,lens,px,py,size*(1+.65*(1-splay)),size*1.12,visibility*a);
   }
  }
  this.bead(ctx,lens,x+slide*event.skew,y+slide,r*sx,r*sy,visibility);
 }
 // A continuous wet trail is sampled once, then gradually revealed behind
 // a moving drop. The clear glass shows through the fog inside the track.
 track(key,event){
  if(this.tracks.has(key))return this.tracks.get(key);
  const {width,height,clear}=this,rand=seeded(event.seed);
  const x=event.x*this.w,y=event.y*this.h,len=Math.ceil(event.travel*this.h);
  const r=event.r,scale=width/this.w;
  const margin=Math.ceil(r*1.6+Math.abs(event.lean*len)+16);
  const ctx=surface(margin*2,len+1,true),data=ctx.createImageData(margin*2,len+1);
  const positions=new Float32Array(len+1),spots=[];
  let drift=0;
  const phase=rand()*7;
  for(let i=0;i<=len;i++){
   drift=drift*.967+(rand()-.5)*.85;
   const dx=drift+event.lean*i+Math.sin(phase+i/38)*2.2+Math.sin(i/9)*.43;
   positions[i]=dx;
   const taper=.56+.16*Math.cos(phase+i/27)+.08*Math.sin(i/14)+.1*rand();
   const radius=r*taper*(.58+.45*i/len);
   if(rand()<.042)spots.push([dx+(rand()-.5)*radius*2,i,rand()*1.8+.6]);
   const v=clamp(Math.round((y+i)*scale),0,height-1);
   for(let j=Math.floor(dx-radius-1);j<=dx+radius+1;j++){
    const offset=(j-dx)/radius;
    if(Math.abs(offset)>1.16)continue;
    const u=clamp(Math.round((x+dx-offset*r)*scale),0,width-1);
    const b=4*(v*width+u),p=4*(i*2*margin+margin+j);
    const glow=offset>.53?61:offset<-.54?-35:4;
    const fade=unit((1.1-Math.abs(offset))*4);
    for(let k=0;k<3;k++)data.data[p+k]=clear[b+k]+glow;
    data.data[p+3]=Math.round((136+rand()*63)*fade*unit(i/8));
   }
  }
  ctx.putImageData(data,0,0);
  const track={image:ctx.canvas,margin,positions,spots,x,y,len};
  this.tracks.set(key,track);
  return track;
 }
 run(ctx,event,t,strength,key){
  if(t>=event.life)return;
  const {image,margin,positions,spots,x,y,len}=this.track(key,event);
  const progress=unit((t-.16)/(event.life*.79)),fade=ease((event.life-t)/.98);
  const r=event.r*(.86+strength*.25),grow=ease(t/.42);
  // The shallow shelves in this curve model friction at the contact line.
  const travel=p=>p*p*(.97+.03*p)-.012*Math.sin(p*4*Math.PI)*p;
  const distance=travel(progress)*len;
  const v=Math.floor(distance),frac=distance-v;
  const dx=positions[v]+((positions[v+1]??positions[v])-positions[v])*frac;
  const lens=this.lens(key,x+dx,y+distance,r,event.shape,true);
  if(v>0){
   ctx.globalAlpha=.8*fade;
   ctx.drawImage(image,0,0,image.width,v,x-margin,y,image.width,v);
   for(const [ox,oy,size] of spots){
    if(oy>=v)break;
    this.bead(ctx,lens,x+ox,y+oy,size,size*1.35,.76*fade);
   }
  }
  const fast=15*(travel(progress)-travel(unit(progress-.025)));
  const elongation=1.1+.65*fast+.08*Math.sin(distance*.05);
  this.bead(ctx,lens,x+dx,y+distance,r*(1-fast*.11),r*elongation,grow*fade);
 }
 // Condensation forms on the glass itself. Each pixel has an arrival and
 // evaporation time, so the perimeter grows irregularly while the grain
 // stays fixed. The mist plate covers the ink temporarily without erasing it.
 cloud(x,y){
  const cx=x*this.w,cy=y*this.h;
  if(this.fog?.cx===cx&&this.fog.cy===cy)return this.fog;
  const {n,start,end,opacity,grain,indices}=fogShape();
  const ctx=this.fog?.ctx||surface(n,n,true),data=this.fog?.data||ctx.createImageData(n,n);
  const w=958,h=865,left=cx-w*.5,top=cy-h*.56;
  const scale=this.width/this.w;
  for(let k=0;k<indices.length;k++){
   const i=indices[k];
   const u=clamp(Math.round((left+w*(i%n)/n)*scale),0,this.width-1);
   const v=clamp(Math.round((top+h*Math.floor(i/n)/n)*scale),0,this.height-1);
   const p=(v*this.width+u)*4,g=grain[i];
   data.data[i*4]=this.mist[p]*.36+139+g;
   data.data[i*4+1]=this.mist[p+1]*.36+148+g;
   data.data[i*4+2]=this.mist[p+2]*.36+155+g;
  }
  return this.fog={ctx,data,cx,cy,start,end,opacity,left,top,w,h,indices};
 }
 exhale(ctx,config,t){
  if(t>=7.9)return;
  const fog=this.cloud(config.x,config.y);
  const {start,end,opacity,data,indices}=fog;
  const amount=config.breath*.01;
  const front=t*(.84+amount*.27),strength=amount*255;
  const vanish=1-ease((t-6.77)/1.12);
  for(let k=0;k<indices.length;k++){
   const i=indices[k],p=i*4+3;
   const growth=ease((front-start[i])/.57);
   const dry=ease((end[i]+1.37-t)/3.74);
   data.data[p]=strength*growth*dry*opacity[i]*vanish;
  }
  fog.ctx.putImageData(data,0,0);
  ctx.globalAlpha=1;
  ctx.drawImage(fog.ctx.canvas,fog.left,fog.top,fog.w,fog.h);
 }
 // The exported and visible frames share this exact drawing path.
 draw(ctx,config,time,playing=false,kept=null,layers=currentLayers()){
  if(config.ink==='play'){
   this.revealer??=new RevealPass(this.editor);
   this.revealer.draw(ctx,layers,time);
  }else this.revealer=null;
  ctx.save();
  ctx.scale(ctx.canvas.width/this.w,ctx.canvas.height/this.h);
  const wiping=config.wipe&&config.wipes?.length;
  if(wiping||kept?.length)this.wiper??=new WipePass(this);
  else this.wiper=null;
  if(kept?.length)this.wiper.draw(ctx,{wipe:100,wipes:kept},time,false,true);
  if(config.breath)this.exhale(ctx,config,ageOf(time,config.begin));
  if(wiping)this.wiper.draw(ctx,config,time,playing);
  const {hits,runs}=weatherTable;
  for(let i=0;i<hitCount(config.impact);i++){
   const event=hits[i];
   this.hit(ctx,event,ageOf(time,event.start),config.impact/100,i);
  }
  for(let i=0;i<runCount(config.slide);i++){
   const event=runs[i];
   this.run(ctx,event,ageOf(time,event.start),config.slide/100,300+i);
  }
  for(let k=0;k<(config.spots?.length||0);k++){
   const spot=config.spots[k],key=400+k*10;
   if(spot.dormant||!config[spot.kind])continue;
   if(this.spots[k]!==spot){
    for(let i=key;i<key+9;i++)this.beads.delete(i);
    this.tracks.delete(key);this.spots[k]=spot;
   }
   const t=ageOf(time,spot.at);
   if(spot.kind==='slide'){
    this.run(ctx,{...runs[0],x:spot.x,y:spot.y,r:14,travel:.61,life:4.4},t,1,key);
   }else{
    for(let j=0;j<9;j++){
     const event=hits[j],offset=j*.052;
     if(t<offset)break;
     const ox=j?(event.x-.5)*.2:0,oy=j?(event.y-.5)*.2:0;
     this.hit(ctx,{...event,x:spot.x+ox,y:spot.y+oy,r:j?event.r:19},t-offset,1,key+j);
    }
   }
  }
  if(config.breath)vapor(ctx,this.w*config.x,this.h*config.y,config.breath*.01,ageOf(time,config.begin));
  ctx.restore();
 }
}
