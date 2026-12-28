'use strict';
function surface(w,h,read=false){
 const canvas=typeof document==='undefined'?new OffscreenCanvas(w,h):document.createElement('canvas');
 if(canvas.width!==w)canvas.width=w;
 if(canvas.height!==h)canvas.height=h;
 return canvas.getContext('2d',{willReadFrequently:read});
}
function seeded(s){
 return ()=>{s=(Math.imul(s,1664525)+1013904223)|0;return (s>>>0)/4294967296};
}
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function cover(ctx,img,extra=1,crop){
 const {width:w,height:h}=ctx.canvas,k=extra*Math.max(w/img.width,h/img.height);
 const scale=k*(crop?.zoom||1);
 ctx.drawImage(img,(w-img.width*scale)*(crop?.x??.5),(h-img.height*scale)*(crop?.y??.5),img.width*scale,img.height*scale);
}
// Layers of smooth noise with independent horizontal and vertical frequencies.
function field(w,h,sx,sy,rand){
 const n=Math.ceil(w/sx)+2,grid=new Float32Array(n*(Math.ceil(h/sy)+2));
 for(let i=0;i<grid.length;i++)grid[i]=rand()-.5;
 // The horizontal interpolation weights are identical on every scan line.
 const cols=new Uint16Array(w),weights=new Float64Array(w),values=new Float32Array(w*h);
 for(let x=0;x<w;x++){cols[x]=x/sx;weights[x]=x/sx-cols[x]}
 for(let y=0;y<h;y++){
  const row=Math.floor(y/sy),j=row*n,v=y/sy-row;
  for(let x=0,idx=y*w;x<w;x++){
   const i=j+cols[x],u=weights[x];
   values[idx++]=(1-v)*(grid[i]*(1-u)+grid[i+1]*u)+v*(grid[i+n]*(1-u)+grid[i+n+1]*u);
  }
 }
 return values;
}
function glassTexture(w,h){
 const rand=seeded(724),grain=new Float32Array(w*h),dx=new Int8Array(w*h),dy=new Int8Array(w*h);
 const large=field(w,h,138,182,rand),streak=field(w,h,9,128,rand),mid=field(w,h,20,23,rand);
 const fine=field(w,h,3,4,rand),ripple=field(w,h,6,7,rand);
 for(let i=0;i<grain.length;i++){
  grain[i]=large[i]*27+streak[i]*12+mid[i]*11+fine[i]*13+(rand()+rand()-1)*17;
  dx[i]=Math.round(mid[i]*5+fine[i]*4+(rand()-.5)*1.8);
  dy[i]=Math.round(ripple[i]*5+fine[i]*2+(rand()-.5)*1.8);
 }
 return {grain,dx,dy,large,streak,mid};
}
// Simulate tiny concave reflections and bright lower menisci on glass.
function condensation(src,w,h,density,reduction=1,cache){
 const fullW=w*reduction,fullH=h*reduction;
 const rand=seeded(3327),out=src.data;
 // Fog and defocus don't move water droplets. Reuse their ordered per-pixel
 // operations, including clamping at every step to match the original image.
 if(cache?.density===density&&cache.scale===reduction&&cache.count>=0){
  const {pos,values,count}=cache;
  for(let i=0,j=0;i<count;i++,j+=3){
   const p=pos[i],a=values[j],light=values[j+1],shade=values[j+2];
   out[p]+=a*(light-out[p]*shade);
   out[p+1]+=a*(light-out[p+1]*shade);
   out[p+2]+=a*(light-out[p+2]*shade);
  }
  return;
 }
 const capacity=reduction===1?155000:48000;
 if(cache&&!cache.pos){
  cache.pos=new Uint32Array(capacity);cache.values=new Float64Array(capacity*3);
 }
 let count=0;
 function affect(p,alpha,light,shade){
  if(cache&&count<capacity){
   cache.pos[count]=p;
   const j=count*3;
   cache.values[j]=alpha;cache.values[j+1]=light;cache.values[j+2]=shade;
  }
  count++;
  out[p]+=alpha*(light-out[p]*shade);
  out[p+1]+=alpha*(light-out[p+1]*shade);
  out[p+2]+=alpha*(light-out[p+2]*shade);
 }
 function bead(x,y,r,stretch){
  if(reduction>1){x/=reduction;y/=reduction;r/=reduction}
  const a=r*(.76+rand()*.3),b=r*stretch,lean=rand()*.3-.15;
  const opacity=.48+rand()*.5, vertical=rand()*.5+.3;
  for(let j=Math.max(0,Math.floor(y-b));j<=Math.min(h-1,y+b);j++){
   const v=(j-y)/b;
   for(let i=Math.max(0,Math.floor(x-a*1.25));i<=Math.min(w-1,x+a*1.25);i++){
    const u=(i-x)/a+v*lean,rad=u*u*(1-v*.12)+v*v;
    if(rad>1) continue;
    const p=(j*w+i)*4;
    const light= Math.max(0,1-((u+.22)**2+(v-.56)**2)*6)*190
     + Math.max(0,1-((u-.16)**2+(v+.79)**2)*12)*146
     + Math.max(0,v*.9+u*.25)*55;
    const alpha=Math.min(1,(1-rad)*5)*opacity*(r<1.4?.65:1);
    const shade=clamp((.28+vertical*.24-v*.28)*(.75+rad*.4),.12,.8);
    affect(p,alpha,light,shade);
   }
  }
 }
 for(let i=0;i<density*49;i++){
  let x=rand()*fullW,y=rand()*fullH-fullH*.15;
  const len=rand()**2*fullH*.46+10, width=rand()**2*2.3+.65,sp=rand()*3;
  for(let j=0;j<len;j++){
   x+=Math.cos(j/23+sp)*.082+(rand()-.5)*.75;
   if(y+j<0||y+j>=fullH)continue;
   const r=width*(.75+.24*Math.cos(j/14+sp));
   for(let t=-Math.ceil(r*1.5);t<=r*1.5;t++){
    const p=(Math.floor((y+j)/reduction)*w+clamp(Math.round((x+t)/reduction),0,w-1))*4;
    const shade=(t>r*.72?21:t<-r*.5?-24:-8)*(.6+rand()*.5)*Math.min(1,(j/35));
    affect(p,1,shade/(reduction*reduction),0);
   }
   if(rand()<.06)bead(x+(rand()-.5)*14,y+j,rand()*1.7,1.3);
  }
  bead(x,y+len,width*1.65,1.6);
 }
 const scatter=seeded(418);
 for(let i=0;i<density*9200;i++){
  const x=scatter()*fullW,y=scatter()*fullH,rad=scatter()**5*4.4+.8;
  if(scatter()<.55-Math.abs(x/fullW-.5))continue;
  bead(x,y,rad,1+scatter()**3*.74);
  for(let k=0;k<4;k++)bead(x+scatter()*21-10,y+scatter()*29-15,scatter()*1.2+.48,1.2);
 }
 if(cache){
  cache.density=density;cache.scale=reduction;
  cache.count=count<=capacity?count:-1;
 }
}
// Compute the cleared side only when the background or the fog changes.
// Identical arithmetic to the per-channel formula, with shared factors hoisted.
function makeClear(image,texture,w,h,fog){
 const {grain,dx,dy,large,streak,mid}=texture;
 const clear=new Uint8ClampedArray(w*h*4),gain=.99+fog*.28;
 for(let i=0,p=0;i<w*h;i++,p+=4){
  const q=4*clamp(i+dx[i]+w*dy[i],0,w*h-1);
  const r=image[q],g=image[q+1],b=image[q+2],luma=r*.25+g*.6+b*.15;
  const shade=luma*fog*.55,noise=grain[i]*.38,band=fog*luma*(large[i]*.32+streak[i]*.22+mid[i]*.18);
  const cool=(18+luma*.27)*fog;
  clear[p]=r*gain-shade-(30+luma*.27)*fog+noise+band;
  clear[p+1]=g*gain-shade-cool+noise+band;
  clear[p+2]=b*gain-shade-cool+noise+band;
  clear[p+3]=255;
 }
 return clear;
}
function makeMist(image,blurred,grain,fog,detailStrength,dst){
 const grainScale=.25+fog*.87;
 for(let i=0,p=0;i<grain.length;i++,p+=4){
  const g=grain[i],f=fog*(.36+g*.0036),k=1-f,noise=g*grainScale;
  const r=blurred[p],a=blurred[p+1],b=blurred[p+2];
  dst[p]=r*k+f*178+noise+(image[p]-r)*detailStrength;
  dst[p+1]=a*k+f*189+noise+(image[p+1]-a)*detailStrength;
  dst[p+2]=b*k+f*200+noise+(image[p+2]-b)*detailStrength;
  dst[p+3]=255;
 }
}
function blurBackground(original,sigma){
 const {width:w,height:h}=original.canvas,soft=surface(w,h,true);
 if(!('filter' in soft)){
  const small=surface(Math.ceil(w/(1+sigma)),Math.ceil(h/(1+sigma)));
  small.imageSmoothingQuality='high';
  small.drawImage(original.canvas,0,0,small.canvas.width,small.canvas.height);
  soft.drawImage(small.canvas,0,0,w,h);
 }else{
  const pad=Math.ceil(sigma*3),padded=surface(w+pad*2,h+pad*2,true);
  padded.translate(pad,pad);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   padded.save();padded.translate(i*w+(i?w:0),j*h+(j?h:0));padded.scale(i?-1:1,j?-1:1);
   padded.drawImage(original.canvas,0,0);padded.restore();
  }
  soft.filter='blur('+sigma+'px)';soft.drawImage(padded.canvas,-pad,-pad);
 }
 return soft.getImageData(0,0,w,h).data;
}
class Glass{
 constructor(canvas,w,h,source){
  canvas.width=this.w=w;canvas.height=this.h=h;
  this.ctx=canvas.getContext('2d',{willReadFrequently:true});this.mask=surface(w,h,true);
  this.result=this.ctx.createImageData(w,h);
  this.packed=new Uint32Array(this.result.data.buffer);
  this.texture=source?.texture||glassTexture(w,h);
  if(source){this.clear=source.clear;this.mist=source.mist;this.packedMist=source.packedMist}
 }
 sceneBuffers(background,blur,crop){
  const {w,h}=this;
  if(this.buffers?.background!==background||this.buffers.crop!==crop){
   const original=surface(w,h,true);
   original.fillStyle='#dce3ea';original.fillRect(0,0,w,h);cover(original,background,1,crop);
   this.buffers={background,original,crop,image:original.getImageData(0,0,w,h).data};
  }
  const buffers=this.buffers;
  if(blur!==buffers.blur){
   buffers.blur=blur;
   buffers.blurred=blur?blurBackground(buffers.original,blur**1.55*Math.min(w,h)*.028):buffers.image;
  }
  return buffers;
 }
 prepare(background,blur,fog,rain,draw=true,crop=null){
  const {w,h,texture}=this,buffers=this.sceneBuffers(background,blur,crop);
  const {image,blurred}=buffers;
  if(buffers.fog!==fog){
   this.clear=makeClear(image,texture,w,h,fog);
   buffers.fog=fog;
  }
  const scene=this.ctx.createImageData(w,h);
  const strength=background.rainy?Math.min(1,(1-blur)*1.75)*rain*.83:0;
  makeMist(image,blurred,texture.grain,fog,strength,scene.data);
  if(rain>0)condensation(scene,w,h,rain,this.reduction||1,this.drops??={});
  this.thumbnail=null;this.mist=scene.data;this.packedMist=new Uint32Array(this.mist.buffer);
  if(draw)this.render();
 }
 blend(source,x,y,width,height){
  const {ctx,w,h}=this;
  if(!source.plates){
   const plate=data=>{
    const c=surface(source.w,source.h,true);
    c.putImageData(new ImageData(data,source.w,source.h),0,0);
    return c.canvas;
   };
   source.plates={mist:plate(source.mist),clear:plate(source.clear)};
  }
  ctx.save();ctx.beginPath();ctx.rect(x,y,width,height);ctx.clip();
  ctx.clearRect(x,y,width,height);
  ctx.globalAlpha=.96;ctx.drawImage(this.mask.canvas,0,0);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-in';ctx.drawImage(source.plates.clear,0,0,w,h);
  ctx.globalCompositeOperation='destination-over';ctx.drawImage(source.plates.mist,0,0,w,h);
  ctx.restore();
 }
 render(rect,plan){
  const {w,h,mask,mist,clear,result,packed,packedMist}=this;
  const {grain,dx,dy}=this.texture;
  const [x0,y0,x1,y1]=rect||[0,0,w,h],left=clamp(Math.floor(x0)-9,0,w),top=clamp(Math.floor(y0)-9,0,h),
   right=clamp(Math.ceil(x1)+9,0,w),bottom=clamp(Math.ceil(y1)+9,0,h);
  if(right<=left||bottom<=top)return;
  const stride=right-left+12,step=4*stride;
  const a=mask.getImageData(left-6,top-6,stride,bottom-top+12).data,out=result.data;
  for(let y=top;y<bottom;y++){
   let i=y*w+left,s=((y-top+6)*stride+6)*4+3;
   for(let end=y*w+right;i<end;i++,s+=4){
    const t=s+dx[i]*4+dy[i]*step;
    // Most of the window is untouched. Copy its four channels in a single write.
    const center=a[s],warped=a[t];
    if(!(center|warped)){packed[i]=packedMist[i];continue}
    const p=i*4,g=grain[i];
    const rim=((warped-a[t-step])*.49+(warped-a[t+4])*.24)*(.82+g*.05)+Math.max(0,Math.abs(center-a[s+step*2])*.19+g*.6-8);
    const mix=(warped*.67+center*.33)/255*clamp(.96+g*.006,.62,1),f=1-mix;
    if(plan&&plan.count<plan.index.length){
     const n=plan.count++;
     plan.index[n]=p;plan.mix[n]=mix;plan.rim[n]=rim;
    }
    out[p]=mist[p]*f+clear[p]*mix+rim;
    out[p+1]=mist[p+1]*f+clear[p+1]*mix+rim;
    out[p+2]=mist[p+2]*f+clear[p+2]*mix+rim;
    out[p+3]=255;
   }
  }
  this.ctx.putImageData(result,0,0,left,top,right-left,bottom-top);
 }
}
// Dialogs only occupy a few hundred CSS pixels. Use a 2:1 reduction of
// the existing plates rather than recalculating the full image on every input.
function dialogGlass(canvas,source){
 if(source.pending){
  const quick=source.quick;
  return new Glass(canvas,quick.w,quick.h,quick);
 }
 const w=source.w/2,h=source.h/2;
 if(source.thumbnail?.original===source.mist)return new Glass(canvas,w,h,source.thumbnail);
 const grain=new Float32Array(w*h),dx=new Int8Array(w*h),dy=new Int8Array(w*h);
 const mist=new Uint8ClampedArray(4*w*h),clear=new Uint8ClampedArray(4*w*h);
 const texture=source.texture,step=4*source.w;
 for(let y=0,i=0;y<h;y++){
  for(let x=0;x<w;x++,i++){
   const j=2*y*source.w+2*x;
   dx[i]=Math.round(texture.dx[j]*.5);dy[i]=Math.round(texture.dy[j]*.5);
   grain[i]=texture.grain[j]*.65;
   for(let c=0;c<3;c++){
    const p=i*4+c,q=j*4+c,m=source.mist,k=source.clear;
    mist[p]=(m[q]+m[q+4]+m[q+step]+m[q+step+4])*.25;
    clear[p]=(k[q]+k[q+4]+k[q+step]+k[q+step+4])*.25;
   }
   mist[i*4+3]=clear[i*4+3]=255;
  }
 }
 const plates={original:source.mist,texture:{grain,dx,dy},mist,clear,packedMist:new Uint32Array(mist.buffer)};
 source.thumbnail=plates;
 return new Glass(canvas,w,h,plates);
}
// A seeded city generator. Distant buildings, defocused lights and wet road reflections.
function city(){
 const c=surface(1440,1080),r=seeded(Math.random()*4294967296);
 const hue=r()*105+180,lightHue=r()*26+14;
 const color=(h,s,l,a=1)=>'hsla('+h+','+s+'%,'+l+'%,'+a+')';
 const sky=c.createLinearGradient(0,0,0,1080);
 sky.addColorStop(0,color(hue,35,26));sky.addColorStop(.58,color(hue+32,56,70));sky.addColorStop(.68,color(hue,28,15));sky.addColorStop(1,color(hue,22,7));
 c.fillStyle=sky;c.fillRect(0,0,1440,1080);
 for(let layer=0;layer<3;layer++){
  for(let x=0;x<1440;){
   const w=18+r()*100,h=(Math.abs(x-720)*.9+100)*(.25+.7*r()),y=700-h;
   c.fillStyle=color(hue+r()*18,28,34-layer*11+r()*6);c.fillRect(x,y,w,700-y);
   for(let i=x+6;i<x+w-3;i+=12)for(let j=y+6;j<685;j+=19){
    if(r()<.4){c.fillStyle=color(r()>.48?lightHue:hue,85,75,r());c.fillRect(i,j,6+r()*4,10)}
   }
   x+=w;
  }
 }
 c.globalCompositeOperation='lighter';
 for(let i=0;i<170;i++){
  const x=r()*1440,y=490+r()*240,rad=4+30*r()**3;
  const tint=[lightHue,lightHue+17,hue,355,hue-20][Math.floor(r()*5)];
  const b=c.createRadialGradient(x,y,0,x,y,rad*2.6);
  b.addColorStop(0,color(tint,100,61,.94));b.addColorStop(.36,color(tint,100,60,.7));b.addColorStop(.41,color(tint,100,62,.24));b.addColorStop(1,color(tint,100,50,0));
  c.fillStyle=b;c.fillRect(x-rad*3,y-rad*3,rad*6,rad*6);
  const length=r()*500;
  for(let j=0;j<length;j+=3){
   c.fillStyle=color(tint,100,53,.2*(1-j/length)*r());
   c.fillRect(x+(r()-.5)*rad*3-rad,715+j,rad*2,3);
  }
 }
 const result=surface(1440,1080);result.filter='blur(8px)';cover(result,c.canvas,1.06);return result.canvas;
}
