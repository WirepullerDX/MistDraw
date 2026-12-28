'use strict';
// Work only on the bounded tracing grid. A selection is distinct from an
// eraser mask: it limits evidence before stroke expansion, not after it.
const photoTools=(()=>{
 function selection(w,h,outline,previous,rect){
  if(!outline&&!previous?.clip)return;
  const inside=new Uint8Array(w*h);
  if(outline){
   const c=surface(w,h,true);
   c.beginPath();
   for(const [x,y] of outline)c.lineTo(x*w,y*h);
   c.closePath();c.fill('evenodd');
   const pixels=c.getImageData(0,0,w,h).data;
   for(let i=0;i<inside.length;i++)inside[i]=pixels[i*4+3]>=128?1:0;
  }else inside.fill(1);
  if(previous?.clip){
   const [l,t,r,b]=rect;
   for(let y=0;y<h;y++){
    const row=Math.min(previous.h-1,Math.floor((t+(y+.5)/h*(b-t))*previous.h));
    for(let x=0;x<w;x++){
     const col=Math.min(previous.w-1,Math.floor((l+(x+.5)/w*(r-l))*previous.w));
     if(!previous.clip[row*previous.w+col])inside[y*w+x]=0;
    }
   }
  }
  return inside;
 }
 // Extrapolate nearby interior tones before smoothing instead of introducing
 // a light/dark edge at the lasso. The excluded samples are discarded.
 function extend(lum,clip,w,h){
  if(!clip)return lum;
  const seen=clip.slice(),queue=new Int32Array(w*h);
  let end=0;
  for(let i=0;i<clip.length;i++)if(clip[i])queue[end++]=i;
  if(!end){lum.fill(255);return lum}
  const fill=(j,v)=>{if(!seen[j]){seen[j]=1;queue[end++]=j;lum[j]=v}};
  for(let i=0;i<end;i++){
   const k=queue[i],x=k%w,v=lum[k];
   if(x>0)fill(k-1,v);
   if(x+1<w)fill(k+1,v);
   if(k>=w)fill(k-w,v);
   if(k<lum.length-w)fill(k+w,v);
  }
  return lum;
 }
 function pack(clip){
  if(!clip)return;
  const bytes=new Uint8Array(Math.ceil(clip.length/8));
  for(let i=0;i<clip.length;i++)if(clip[i])bytes[i>>3]|=1<<(i&7);
  let binary='';
  for(let i=0;i<bytes.length;i+=4096)binary+=String.fromCharCode(...bytes.subarray(i,i+4096));
  return btoa(binary);
 }
 function unpack(str,n){
  if(str===undefined)return;
  const size=Math.ceil(n/8);
  checkProject(typeof str==='string'&&str.length===4*Math.ceil(size/3));
  const data=atob(str);
  checkProject(data.length===size&&btoa(data)===str);
  if(n%8)checkProject(data.charCodeAt(size-1)>>(n%8)===0);
  const clip=new Uint8Array(n);
  let count=0;
  for(let i=0;i<n;i++)count+=clip[i]=(data.charCodeAt(i>>3)>>(i&7))&1;
  checkProject(count>0);
  return clip;
 }
 // Compare the middle of a stroke with BOTH flanks. A single shadow
 // boundary cannot make a ridge. Sampling every other pixel and averaging
 // a 3-pixel cross cuts noise without erasing narrow pencil lines.
 function ridges(lum,w,h,clip){
  let dark=0,light=0,points=0,darkSum=0,lightSum=0;
  for(let y=7;y<h-7;y+=2)for(let x=7;x<w-7;x+=2){
   const i=y*w+x;
   if(clip&&!clip[i])continue;
   points++;
   const v=(4*lum[i]+lum[i-1]+lum[i+1]+lum[i-w]+lum[i+w])*.125;
   const left=(lum[i-6]+lum[i-6-w]+lum[i-6+w])/3;
   const right=(lum[i+6]+lum[i+6-w]+lum[i+6+w])/3;
   const top=(lum[i-6*w]+lum[i-6*w-1]+lum[i-6*w+1])/3;
   const bottom=(lum[i+6*w]+lum[i+6*w-1]+lum[i+6*w+1])/3;
   const low=Math.max(Math.min(left,right),Math.min(top,bottom))-v;
   const high=v-Math.min(Math.max(left,right),Math.max(top,bottom));
   if(low>13){dark++;darkSum+=low}
   if(high>13){light++;lightSum+=high}
  }
  return {dark,light,darkSum,lightSum,points};
 }
 // On a close crop of a drawing, a single coloured pen stroke can cover
 // much of the image. Split two well-separated tones using Otsu's
 // between-class variance and place the cutoff between their means.
 function twoTones(hist,n){
  let sum=0,sq=0,left=0,part=0,best=0,cut;
  for(let v=0;v<256;v++){sum+=hist[v]*v;sq+=hist[v]*v*v}
  const total=n*sq-sum*sum;
  if(!total)return;
  for(let v=0;v<255;v++){
   left+=hist[v];part+=hist[v]*v;
   if(left<n*.004||left>n*.996)continue;
   const low=part/left,high=(sum-part)/(n-left);
   const score=left*(n-left)*(high-low)**2/total;
   if(high-low>=24&&score>best){best=score;cut=(low+high)/2}
  }
  if(best>.75)return cut;
 }
 function recommend(data){
  if(data.recommendation)return data.recommendation;
  const {lum,w,clip,colorScene}=data,hist=new Uint32Array(256);
  let n=0,flat=0,texture=0;
  for(let i=0;i<lum.length;i++){
   if(clip&&!clip[i])continue;
   const v=lum[i],x=i%w;
   hist[Math.round(v)]++;n++;
   const a=x?lum[i-1]:v,b=i>=w?lum[i-w]:v;
   if(Math.abs(a-v)+Math.abs(b-v)<9)flat++;
   if(Math.abs(a-v)+Math.abs(b-v)>26)texture++;
  }
  function q(p){
   let k=n*p;
   for(let i=0;i<256;i++)if((k-=hist[i])<=0)return i;
   return 255;
  }
  let bright=0,dark=0;
  for(let i=0;i<256;i++){if(i>=221)bright+=hist[i];else if(i<=34)dark+=hist[i]}
  const lo=q(.006),mid=q(.5),hi=q(.994),contrast=hi-lo;
  const scan=!colorScene&&Math.max(dark,bright)>n*.67&&dark+bright>n*.89&&Math.min(dark,bright)>0;
  const cut=data.pageTone&&!scan&&flat>n*.82?twoTones(hist,n):undefined;
  const binary=scan||cut!==undefined;
  const marks=(!colorScene||data.pageTone)&&!binary&&contrast>=14?ridges(lum,w,data.h,clip):null;
  const strong=marks&&Math.max(marks.dark,marks.light)>Math.max(4,marks.points*.0015)&&
   Math.max(marks.darkSum,marks.lightSum)>Math.min(marks.darkSum,marks.lightSum)*3.6;
  const inverted=data.pageTone&&!scan?data.pageTone==='dark':strong?marks.lightSum>marks.darkSum:
   dark>n*.67||mid<126&&hi-mid>Math.max(12,(mid-lo)*.82);
  // Zooming into a page magnifies grain. A strongly one-sided histogram
  // or clear narrow strokes can still indicate ink on rough paper.
  const tail=inverted?hi-mid:mid-lo,spread=inverted?mid-lo:hi-mid;
  const smoothPage=flat>n*.7||flat>n*.41&&tail>Math.max(44,spread*1.85)&&(mid>158||mid<97);
  const paper=!!marks&&texture<n*.205&&(!!data.pageTone||strong||
   smoothPage&&texture>n*.001&&(inverted?mid<126:mid>128)&&tail>Math.max(12,spread*.82));
  const faint=strong&&Math.max(marks.darkSum,marks.lightSum)<44*Math.max(marks.dark,marks.light);
  const mode=binary?'ink':paper?'paper':'edge';
  const busy=texture>n*.12||flat<n*.715;
  const threshold=cut===undefined?46:Math.max(0,Math.min(100,Math.round(((inverted?255-cut:cut)-30)/2.15)));
  return data.recommendation={mode,inverted,detail:binary?threshold:paper?(faint?69:54):busy?36:46,
   weight:binary?0:paper?6:busy?23:38,clean:cut!==undefined||paper?12:binary?0:busy?27:0};
 }
 // Two illumination scales keep narrow pencil strokes and the interiors
 // of broad felt-tip lines. Cache the response while sensitivity changes.
 function paperMask(data,detail){
  const {w,h,lum,inverted}=data;
  if(!data.paperResponse||data.paperResponse.inverted!==inverted){
   const stride=w+1,table=new Float64Array(stride*(h+1));
   for(let y=0;y<h;y++){
    let row=0;
    for(let x=0;x<w;x++){
     row+=inverted?255-lum[y*w+x]:lum[y*w+x];
     table[(y+1)*stride+x+1]=table[y*stride+x+1]+row;
    }
   }
   function mean(x,y,r){
    const l=Math.max(0,x-r),t=Math.max(0,y-r),b=Math.min(h,y+r+1),right=Math.min(w,x+r+1);
    const sum=table[b*stride+right]+table[t*stride+l]-table[t*stride+right]-table[b*stride+l];
    return sum/((right-l)*(b-t));
   }
   const field=new Float32Array(w*h);
   for(let i=0;i<field.length;i++){
    const x=i%w,y=i/w|0,v=inverted?255-lum[i]:lum[i];
    const near=mean(x,y,7),far=mean(x,y,23);
    const background=Math.max(near,.65*far+.35*near);
    const strength=(background-v)*205/(background+35);
    field[i]=Math.max(strength,(52-v)*1.3);
   }
   data.paperResponse={inverted,field};
  }
  const mask=new Uint8Array(lum.length),cutoff=3+66*(1-detail)**2;
  const response=data.paperResponse.field;
  for(let i=0;i<mask.length;i++)mask[i]=response[i]>cutoff?1:0;
  return mask;
 }
 // Component sizes are independent of brush radius. A cleanup slider can
 // sweep the whole range without re-running edge detection or labelling.
 function prune(cache,w,h,amount){
  const mask=cache.mask;
  if(!amount)return mask;
  if(!cache.sizes){
   // Only sizes below the maximum cutoff can ever be filtered out.
   // dropped[t] counts discarded pixels for each possible threshold t.
   const sizes=new Uint16Array(mask.length),queue=new Uint32Array(mask.length);
   const dropped=new Uint32Array(703);
   for(let i=0;i<mask.length;i++){
    if(!mask[i]||sizes[i])continue;
    queue[0]=i;sizes[i]=1;
    let end=1;
    for(let j=0;j<end;j++){
     const k=queue[j],x=k%w;
     for(let row=k-w;row<=k+w;row+=w){
      if(row<0||row>=mask.length)continue;
      for(let cell=x?row-1:row;cell<=row+(x+1<w?1:0);cell++){
       if(mask[cell]&&!sizes[cell]){sizes[cell]=1;queue[end++]=cell}
      }
     }
    }
    const size=Math.min(end,702);
    if(size<702)dropped[size+1]+=size;
    for(let j=0;j<end;j++)sizes[queue[j]]=size;
   }
   for(let i=1;i<dropped.length;i++)dropped[i]+=dropped[i-1];
   cache.sizes=sizes;cache.dropped=dropped;
  }
  const min=2+Math.round(700*amount**2.5);
  const count=cache.dropped[min];
  // Thresholds remove nested sets. Equal counts imply identical pixels.
  if(!count)return mask;
  if(cache.filtered?.count===count)return cache.filtered.mask;
  const result=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)result[i]=cache.sizes[i]>=min?1:0;
  cache.filtered={count,mask:result};
  return result;
 }
 // Exact squared distance to the nearest ink pixel inside the maximum
 // 6-pixel brush. A boundary pixel must be closer to any unpainted point
 // than an interior pixel, so only the endpoints of runs spread laterally.
 function distanceMap(mask,w,h){
  const step=w+32,rows=new Uint8Array(step*(h+32)).fill(49);
  const result=new Uint8Array(rows.length).fill(49);
  for(let y=0;y<h;y++){
   let p=(y+16)*step+16;
   for(let x=0,i=y*w;x<w;x++,p++,i++){
    if(!mask[i])continue;
    rows[p]=0;
    if(!x||!mask[i-1]){
     for(let d=1;d<=6;d++)if(rows[p-d]>d*d)rows[p-d]=d*d;else break;
    }
    if(x===w-1||!mask[i+1]){
     for(let d=1;d<=6;d++)if(rows[p+d]>d*d)rows[p+d]=d*d;else break;
    }
   }
  }
  for(let y=10;y<h+22;y++){
   for(let p=y*step+10,end=p+w+12;p<end;p++){
    let min=rows[p];
    for(let d=1;d*d<min;d++){
     const offset=d*step;
     min=Math.min(min,d*d+Math.min(rows[p-offset],rows[p+offset]));
    }
    result[p]=min;
   }
  }
  return result;
 }
 function stroke(cache,w,h,clean,radius,output){
  const stride=w+32;
  let shape=cache.shape;
  const mask=prune(cache,w,h,clean);
  if(shape?.mask!==mask){
   const bottoms=new Uint16Array(w);
   let count=0;
   for(let i=0;i<mask.length;i++)if(mask[i]){bottoms[i%w]=i/w|0;count++}
   shape=cache.shape={mask,bottoms,count};
  }else if(shape.radius===radius){
   // Always copy into a fresh canvas. Eraser cutouts and drips mutate
   // only that copy, never the cached uncut coverage or the undo history.
   output.putImageData(shape.image,0,0);
   return shape.bottoms;
  }else if(!shape.dist&&shape.count){
   shape.dist=distanceMap(shape.mask,w,h);
  }
  if(!shape.count)return null;
  const image=output.createImageData(stride,h+32),rgba=image.data;
  if(shape.dist||shape.count*(2*radius+1)**2>1450000){
   const distance=shape.dist??=distanceMap(shape.mask,w,h);
   const alpha=new Uint8ClampedArray(50);
   for(let i=0;i<49;i++)alpha[i]=255*(radius+1-Math.sqrt(i));
   for(let i=0;i<distance.length;i++)rgba[4*i+3]=alpha[distance[i]];
  }else{
   // For a sparse, one-off trace a direct stamp costs less than the map.
   const offsets=[],strengths=[],extent=Math.ceil(radius);
   for(let y=-extent;y<=extent;y++)for(let x=-extent;x<=extent;x++){
    const distance=Math.hypot(x,y);
    if(distance<radius+1){offsets.push(4*(x+y*stride));strengths.push(Math.min(1,radius+1-distance)*255)}
   }
   for(let i=0;i<mask.length;i++)if(mask[i]){
    const p=(i%w+16+stride*((i/w|0)+16))*4+3;
    for(let k=0;k<offsets.length;k++){
     const j=p+offsets[k];
     if(rgba[j]<strengths[k])rgba[j]=strengths[k];
    }
   }
  }
  shape.image=image;shape.radius=radius;
  output.putImageData(image,0,0);
  return shape.bottoms;
 }
 return {selection,extend,pack,unpack,recommend,paperMask,prune,stroke};
})();
