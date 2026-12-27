'use strict';
// Raster layers (including older projects) carry alpha, not pen events.
// Estimate a centreline and assign times to the surrounding ink. Everything
// in this field is relative to a stamp, so it survives affine transforms.
const inkFields=new WeakMap();
const revealTypes=['trace','sweep','bloom'];
const revealFade=.9;
function readReveal(value){
 if(value==null)return;
 const {kind,at,duration,hold,reverse=false}=value;
 checkProject(revealTypes.includes(kind)&&typeof reverse==='boolean');
 checkProject(bounded(at,0,weatherLoop)&&at<weatherLoop);
 checkProject(bounded(duration,.2,5)&&bounded(hold,.1,6.8)&&duration+hold<=7.0000001);
 return {kind,at,duration,hold,reverse};
}
function cueState(layers,muted=false){
 let found=false;
 for(const layer of layers)if(layer.reveal){
  if(muted)return 'muted';
  if(!layer.hidden)return 'play';
  found=true;
 }
 return found?'hidden':undefined;
}
function inkField(stamp){
 const known=inkFields.get(stamp);
 if(known)return known;
 const k=Math.min(1,360/Math.max(stamp.width,stamp.height));
 const w=Math.ceil(stamp.width*k),h=Math.ceil(stamp.height*k),cols=w+2;
 const ctx=surface(w,h,true);
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(stamp,0,0,w,h);
 const a=ctx.getImageData(0,0,w,h).data;
 const bits=new Uint8Array(cols*(h+2));
 let peak=0;
 for(let i=3;i<a.length;i+=4)peak=Math.max(peak,a[i]);
 const threshold=Math.max(1,Math.min(27,Math.ceil(peak/3)));
 for(let i=3,y=1;y<=h;y++){
  for(let p=y*cols+1,end=p+w;p<end;p++,i+=4)bits[p]=a[i]>=threshold?1:0;
 }
 const field={w,h,cols,bits};
 inkFields.set(stamp,field);
 return field;
}

// Build the two thinning passes as lookup tables. Preserving connectivity
// matters on a cat's whiskers, very narrow text and disconnected letter dots.
const thinning=(()=>{
 const rules=[new Uint8Array(256),new Uint8Array(256)];
 for(let i=0;i<256;i++){
  let count=0,flips=0;
  for(let j=0;j<8;j++){
   count+=(i>>j)&1;
   if(!((i>>j)&1)&&((i>>((j+1)%8))&1))flips++;
  }
  if(count<2||count>6||flips!==1)continue;
  const n=i&1,e=i&4,s=i&16,w=i&64;
  rules[0][i]=!(n&&e&&s||e&&s&&w);
  rules[1][i]=!(n&&e&&w||n&&s&&w);
 }
 return rules;
})();
function traceTimes(field){
 if(field.times)return field.times;
 const {bits,cols,w,h}=field;
 const n=bits.length,queue=new Uint32Array(n);
 const dirs=[-cols,1-cols,1,cols+1,cols,cols-1,-1,-cols-1];
 const path=field.order||estimateOrder(bits.slice(),w,h,cols,queue,dirs);
 const times=new Uint8Array(n);
 let head=0,tail=0;
 for(let j=0;j<path.length;j++){
  const p=path[j];
  if(!bits[p])continue;
  times[p]=1+Math.round(254*j/Math.max(1,path.length-1));queue[tail++]=p;
 }
 return spreadTimes(field,times,queue,head,tail,dirs);
}
function estimateOrder(mask,w,h,cols,queue,dirs){
 const n=mask.length;
 const neighbours=p=>mask[p-cols]|mask[p-cols+1]<<1|mask[p+1]<<2|mask[p+cols+1]<<3|
            mask[p+cols]<<4|mask[p+cols-1]<<5|mask[p-1]<<6|mask[p-cols-1]<<7;
 // A bounded number of passes also handles solid photo regions. They are
 // given a continuous reveal, without spending quadratically more time.
 for(let iteration=0;iteration<22;iteration++){
  let changed=false;
  for(const deleteIf of thinning){
   let size=0;
   for(let p=cols+1;p<n-cols-1;p++)if(mask[p]&&deleteIf[neighbours(p)])queue[size++]=p;
   if(size)changed=true;
   for(let i=0;i<size;i++)mask[queue[i]]=0;
  }
  if(!changed)break;
 }
 const order=new Uint32Array(n);
 let count=0;
 // Raster order within moderately wide columns gives left-to-right reading
 // for a line of text. A connected stroke takes precedence over that order.
 const stripe=Math.max(12,Math.round(Math.min(w,h)*.42));
 for(let left=1;left<=w;left+=stripe){
  const right=Math.min(w+1,left+stripe);
  for(let y=1;y<=h;y++)for(let x=left;x<right;x++)if(mask[y*cols+x])order[count++]=y*cols+x;
 }
 const path=new Uint32Array(n);
 let wrote=0;
 // Prefer a loose end, and carry the current direction through junctions.
 // A local search avoids connecting distant islands by a spurious line.
 for(let i=0;i<count;i++){
  const seed=order[i];
  if(!mask[seed])continue;
  let q=Infinity,tail=0;
  queue[tail++]=seed;mask[seed]=2;
  for(let j=0;j<tail;j++){
   const p=queue[j];let degree=0;
   for(const d of dirs){
    const v=p+d;
    if(mask[v])degree++;
    if(mask[v]===1){mask[v]=2;queue[tail++]=v}
   }
   if(degree<=1&&p<q)q=p;
  }
  if(q===Infinity)q=seed;
  for(let j=0;j<tail;j++)mask[queue[j]]=1;
  let facing=-1,remaining=tail,scan=0;
  while(remaining){
   mask[q]=0;remaining--;path[wrote++]=q;
   if(!remaining)break;
   let next=-1,best=100;
   for(let d=0;d<8;d++){
    if(!mask[q+dirs[d]])continue;
    const turn=facing<0?0:Math.min(Math.abs(facing-d),8-Math.abs(facing-d));
    const score=turn*2+(d&1);
    if(score<best){next=d;best=score}
   }
   if(next>=0){
    facing=next;q+=dirs[next];
   }else{
    while(scan<tail&&!mask[queue[scan]])scan++;
    q=queue[scan];facing=-1;
   }
  }
 }
 return path.subarray(0,wrote);
}
function spreadTimes(field,times,queue,head,tail,dirs){
 const {bits,cols,w}=field,n=bits.length;
 // Propagate the local writing time through the original stroke thickness.
 function propagate(){
  while(head<tail){
   const p=queue[head++];
   for(let j=0;j<8;j++){
    const v=p+dirs[j];
    if(bits[v]&&!times[v]){times[v]=times[p];queue[tail++]=v}
   }
  }
 }
 propagate();
 // Tiny disconnected dots can vanish entirely in a thinning pass.
 for(let i=0;i<n;i++)if(bits[i]&&!times[i]){
  times[i]=1+Math.round(254*(i%cols-1)/Math.max(1,w-1));
  queue[tail++]=i;propagate();
 }
 // Give refracted edges outside the actual mask the time of the nearest
 // stroke. Do not expand the ownership mask for overlapping layers.
 let start=0;
 for(let ring=0;ring<4&&start<tail;ring++){
  const end=tail;
  for(;start<end;start++){
   const p=queue[start];
   for(let d=0;d<8;d++){
    const i=p+dirs[d];
    if(times[i]||i<cols||i>=n-cols||i%cols===0||i%cols===cols-1)continue;
    times[i]=times[p];queue[tail++]=i;
   }
  }
 }
 return field.times=times;
}
// Resolve the one-cell fringe once per stamp. Otherwise every copy,
// rotation or pose change would check eight neighbours for each gap.
function inkFootprint(field,trace){
 if(field.fringe&&(!trace||field.fringeSource===trace))return field.fringe;
 const {bits,cols}=field,source=trace||bits;
 const hit=new Uint8Array(bits.length);
 // Fill horizontal and vertical neighbours first in sampling order, then
 // diagonal neighbours. A real stroke always takes precedence.
 for(let p=cols+1;p<bits.length-cols-1;p++){
  if(bits[p])hit[p]=source[p];
  else if(bits[p-cols])hit[p]=source[p-cols];
  else if(bits[p-1])hit[p]=source[p-1];
  else if(bits[p+1])hit[p]=source[p+1];
  else if(bits[p+cols])hit[p]=source[p+cols];
  else if(bits[p-cols+1])hit[p]=source[p-cols+1];
  else if(bits[p-cols-1])hit[p]=source[p-cols-1];
  else if(bits[p+cols+1])hit[p]=source[p+cols+1];
  else if(bits[p+cols-1])hit[p]=source[p+cols-1];
 }
 field.fringeSource=trace;
 return field.fringe=hit;
}
// Integral image of 4 x 4 cells. A heavily overlapped stack can be dense
// on the canvas while each individual stamp still contains mostly gaps.
function inkBlocks(field,fringe){
 if(field.blocks)return field.blocks;
 const {w,h,cols}=field,stride=1+Math.ceil(w/4);
 const table=new Uint16Array(stride*(1+Math.ceil(h/4)));
 for(let v=0;v<h;v++){
  const row=((v>>2)+1)*stride+1;
  for(let u=0,k=1+(v+1)*cols;u<w;u++)if(fringe[k+u])table[row+(u>>2)]=1;
 }
 for(let i=stride;i<table.length;i+=stride){
  let sum=0;
  for(let j=i+1;j<i+stride;j++){
   sum+=table[j];table[j]=sum+table[j-stride];
  }
 }
 return field.blocks={table,stride};
}
function viewOfLayer(layer,editor){
 const geom=geometry(layer,editor),field=layer.reveal.kind==='trace'?orderedField(layer.stamp):inkField(layer.stamp);
 const {w,h,cols}=field;
 const trace=layer.reveal.kind==='trace'?traceTimes(field):null;
 const cos=Math.cos(geom.angle),sin=Math.sin(geom.angle);
 const sx=w/geom.w,sy=h/geom.h;
 const fringe=inkFootprint(field,trace);
 function sample(x,y,force){
  const dx=x+.5-geom.x,dy=y+.5-geom.y;
  const u=(dx*cos+dy*sin)*sx+w*.5,v=(dy*cos-dx*sin)*sy+h*.5;
  if(!force&&(u< -2*sx-1||v< -2*sy-1||u>w+2*sx+1||v>h+2*sy+1))return -1;
  const ix=clamp(Math.floor(u),0,w-1),iy=clamp(Math.floor(v),0,h-1);
  const p=ix+1+(iy+1)*cols,hit=fringe[p];
  if(!hit&&!force)return -1;
  if(trace&&(hit||trace[p]))return (hit||trace[p])-1;
  const a=unit(u/w),b=unit(v/h);
  const wave=Math.sin(18*b+2.6*a)*.019+Math.cos(53*b-7*a)*.009;
  const t=layer.reveal.kind==='bloom'
     ?Math.hypot(a-.48,b-.5)*1.48+wave*2+Math.sin(17*a+8*b)*.038
     :a+wave+.09*(b-.5);
  return Math.round(254*unit(t));
 }
 // The inverse mapped tile includes all possible displacements of the
 // refracting glass. Reject a tile only if its entire envelope is blank.
 function tile(x,y,pad){
  const {stride,table}=inkBlocks(field,fringe);
  const dx=x+.5-geom.x,dy=y+.5-geom.y;
  const u=(dx*cos+dy*sin)*sx+w*.5,v=(dy*cos-dx*sin)*sy+h*.5;
  const bound=(Math.abs(cos)+Math.abs(sin))*pad;
  const du=bound*sx+.001,dv=bound*sy+.001;
  const a=clamp(Math.floor(u-du),0,w-1)>>2,b=(clamp(Math.floor(u+du),0,w-1)>>2)+1;
  const c=(clamp(Math.floor(v-dv),0,h-1)>>2)*stride,d=((clamp(Math.floor(v+dv),0,h-1)>>2)+1)*stride;
  return table[d+b]-table[d+a]-table[c+b]+table[c+a]>0;
 }
 return {sample,geom,tile};
}

// No bitmap is stored per frame. The two endpoints of the transition are
// the real glass with and without the animated masks. Only differing pixels
// are indexed. Overlapping marks are visible as soon as either reaches them.
class RevealPass{
 constructor(editor){
  this.editor=editor;
  this.frame=surface(editor.w,editor.h,true);
  this.canvas=this.frame.canvas;
  this.layerSet=null;
 }
 compatible(layers){
  if(this.layerSet===layers)return true;
  const old=this.layerSet;
  if(!old||old.length!==layers.length)return false;
  return layers.every((next,i)=>{
   const prev=old[i];
   return next===prev||(next.stamp===prev.stamp&&next.x===prev.x&&next.y===prev.y&&next.angle===prev.angle&&
    next.zoom===prev.zoom&&next.extent===prev.extent&&next.hidden===prev.hidden&&next.reveal?.kind===prev.reveal?.kind);
  });
 }
 prepare(layers){
  const editor=this.editor,{w,h}=editor;
  const items=[],still=[],copies=new WeakMap();
  // Coincident copies share the same droplets (including their refracted
  // fringe). Store the geometry once, but keep the schedules independent.
  for(let i=0;i<layers.length;i++){
   const layer=layers[i];if(layer.hidden)continue;
   if(!layer.reveal){still.push(layer);continue}
   if(!copies.has(layer.stamp))copies.set(layer.stamp,new Map());
   const stamps=copies.get(layer.stamp);
   const pose=[layer.x,layer.y,layer.angle,layer.extent,layer.zoom].join('/');
   if(!stamps.has(pose))stamps.set(pose,[]);
   const same=stamps.get(pose),kind=layer.reveal.kind;
   const known=same.find(item=>item.kind===kind);
   if(known){known.refs.push(i);continue}
   const item={i,refs:[i],kind,table:new Uint8Array(255),cells:[],similar:same,slot:items.length};
   same.push(item);items.push(item);
  }
  if(!items.length){
   this.items=[];this.diff=this.before=this.alpha=this.mixed=null;return;
  }
  let base=editor.packedMist;
  if(still.length){
   const temp=new Glass(document.createElement('canvas'),w,h,editor);
   for(const mark of still)paintLayer(temp.mask,mark,temp);
   temp.render();base=temp.packed;
  }
  this.data??=this.frame.createImageData(w,h);
  const pixels=this.pixels=new Uint32Array(this.data.data.buffer);
  pixels.set(base);
  const full=editor.packed,n=w*h;
  let count=0;
  for(let p=0;p<n;p++)if(base[p]!==full[p])count++;
  const diff=this.diff=new Uint32Array(count),before=this.before=new Uint32Array(count);
  this.alpha=new Uint8Array(count);
  const assigned=new Uint8Array(count);
  const {dx,dy}=editor.texture;
  for(let p=0,j=0;p<n;p++)if(base[p]!==full[p]){
   diff[j]=p;before[j++]=base[p];
  }
  // Limit scratch space in heavily overlapping stacks, where all masks
  // affect virtually the same pixels. Preserve at least one owner per cell.
  const maxEntries=Math.max(1800000,count*2);
  let extras=maxEntries-count;
  const lookup=items.map(item=>viewOfLayer(layers[item.i],editor));
  // Small scattered accents only need sorted rows. Tile rejection pays
  // for itself when many marks would sample the same patch of glass.
  const area=lookup.reduce((sum,{geom:g})=>sum+
   Math.max(0,Math.min(w,g.right)-Math.max(0,g.left))*Math.max(0,Math.min(h,g.bottom)-Math.max(0,g.top)),0);
  const tiled=items.length>4&&count>90000&&area>w*h*1.2;
  let reach=0;
  if(tiled)for(let j=0;j<count;j++){
   const p=diff[j];reach=Math.max(reach,Math.abs(dx[p]),Math.abs(dy[p]));
  }
  const size=tiled?16:32;
  const blocks=Math.ceil(w/size),stride=blocks+1;
  const begin=new Uint32Array(stride*h),skip=new Uint8Array(blocks);
  for(let y=0,j=0;y<h;y++){
   for(let bin=0;bin<=blocks;bin++){
    const limit=y*w+Math.min(bin*size,w);
    while(j<count&&diff[j]<limit)j++;
    begin[y*stride+bin]=j;
   }
  }
  for(let k=0;k<items.length;k++){
   const {sample,geom,tile}=lookup[k],target=items[k].cells;
   const l=geom.left-4,r=geom.right+4,t=geom.top-4,b=geom.bottom+4;
   const left=clamp(Math.floor(l/size),0,blocks),right=clamp(Math.floor(r/size)+1,0,blocks);
   const first=Math.max(0,Math.ceil(t)),stop=Math.min(h,Math.floor(b)+1);
   const span=tiled?1:right-left;
   for(let y=first;y<stop;y++){
    if(tiled&&(y-first)%size===0){
     for(let col=left;col<right;col++)skip[col]=tile(col*size+size/2,y+size/2,size/2+reach)?0:1;
    }
    const start=y*stride,offset=y*w;
    for(let bin=left;bin<right;bin+=span){
     if(skip[bin])continue;
     for(let j=begin[start+bin],end=begin[start+bin+span];j<end;j++){
      if(assigned[j]&&!extras)continue;
      const p=diff[j],x=p-offset;
      if(x<l||x>r)continue;
      let local=sample(x,y,items.length===1);
      if(local===-1){
       if(!dx[p]&&!dy[p])continue;
       local=sample(x+dx[p],y+dy[p]);
       if(local===-1)continue;
      }
      if(assigned[j])extras--;
      assigned[j]=1;target.push((local<<24)|j);
     }
    }
   }
  }
  // Displacement extends the wet rim a few pixels beyond the mask. Attach
  // this minority of pixels to the nearest mark, including clipped strokes.
  for(let j=0;j<count;j++)if(!assigned[j]){
   const p=diff[j],y=(p/w)|0,x=p-y*w;
   let nearest=0,distance=Infinity;
   for(let i=0;i<lookup.length;i++){
    const g=lookup[i].geom;
    const d=Math.max(0,g.left-x,x-g.right)**2+Math.max(0,g.top-y,y-g.bottom)**2;
    if(d<distance){nearest=i;distance=d}
   }
   for(const item of items[nearest].similar){
    const code=lookup[item.slot].sample(x,y,true);
    item.cells.push((code<<24)|j);
   }
  }
  for(const item of items){
   item.cells=Uint32Array.from(item.cells);item.similar=null;
  }
  this.items=items;this.last=null;
  // An isolated line only needs its own clock. In a stack, a fading
  // stroke may uncover one below, so composite the shared cells first.
  this.mixed=items.reduce((n,item)=>n+item.cells.length,0)>count?new Uint8Array(count):null;
  this.frame.putImageData(this.data,0,0);
 }
 draw(output,layers,time){
  if(!this.compatible(layers))this.prepare(layers);
  this.layerSet=layers;
  if(!this.items.length||!this.diff.length){
   output.drawImage(this.editor.ctx.canvas,0,0,output.canvas.width,output.canvas.height);
   return;
  }
  const {alpha,diff,items,before,pixels}=this;
  // Stable holds and empty frames only need a blit.
  let changed=false;
  const levels=this.levels??=new Uint8Array(255);
  for(const item of items){
   const edge=item.kind==='bloom'?.53:item.kind==='sweep'?.17:.055;
   levels.fill(0);
   for(const i of item.refs){
    const cue=layers[i].reveal,t=ageOf(time,cue.at);
    if(t>=cue.duration+cue.hold+revealFade)continue;
    const progress=unit(t/cue.duration),fade=1-ease((t-cue.duration-cue.hold)/revealFade);
    if(progress===1&&fade===1){levels.fill(255);break}
    for(let j=0;j<255;j++){
     const v=(cue.reverse?254-j:j)/254;
     const level=Math.round(255*fade*ease((progress-v*(1-edge))/edge));
     if(level>levels[j])levels[j]=level;
    }
   }
   item.dirty=this.last===null;
   if(!item.dirty)for(let j=0;j<255;j++)if(levels[j]!==item.table[j]){item.dirty=true;break}
   if(item.dirty){
    changed=true;
    item.table.set(levels);
   }
  }
  if(changed){
   const {mixed,editor}=this,full=editor.packed,w=editor.w;
   let left=w,right=-1,top=editor.h,bottom=-1;
   const write=(j,k)=>{
    if(alpha[j]===k)return;
    alpha[j]=k;
    const p=diff[j],y=(p/w)|0,x=p-y*w;
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
    if(!k){pixels[p]=before[j];return}
    if(k===255){pixels[p]=full[p];return}
    const a=before[j],b=full[p],f=255-k;
    const r=((a&255)*f+(b&255)*k+127)/255;
    const g=(((a>>>8)&255)*f+((b>>>8)&255)*k+127)/255;
    const blue=(((a>>>16)&255)*f+((b>>>16)&255)*k+127)/255;
    pixels[p]=0xff000000|(blue<<16)|(g<<8)|r;
   };
   if(mixed){
    mixed.fill(0);
    for(const {table,cells} of items){
     if(!table[0]&&!table[254])continue;
     for(let i=0;i<cells.length;i++){
      const packed=cells[i],j=packed&0xffffff,level=table[packed>>>24];
      if(level>mixed[j])mixed[j]=level;
     }
    }
    for(let j=0;j<diff.length;j++)write(j,mixed[j]);
   }else{
    for(const {table,cells,dirty} of items)if(dirty){
     for(let i=0;i<cells.length;i++){
      const packed=cells[i];
      write(packed&0xffffff,table[packed>>>24]);
     }
    }
   }
   if(right>=left)this.frame.putImageData(this.data,0,0,left,top,right-left+1,bottom-top+1);
   this.last=time;
  }
  output.save();
  // The timing editor uses a live half-size preview. Keep high quality
  // sampling for the saved image, animated export and full-size review.
  output.imageSmoothingQuality=output.canvas.id==='inkCanvas'?'low':'high';
  output.drawImage(this.canvas,0,0,output.canvas.width,output.canvas.height);
  output.restore();
 }
}

// Pick a legible first frame for users who have reduced motion enabled.
function inkPoster(layers){
 let best=0,score=-1;
 for(let i=0;i<160;i++){
  const t=i*.05;
  let seen=0;
  for(const layer of layers){
   const cue=layer.reveal;
   if(!cue||layer.hidden)continue;
   const age=ageOf(t,cue.at);
   if(age>=cue.duration&&age<=cue.duration+cue.hold)seen+=1;
   else if(age<cue.duration)seen+=age/cue.duration*.7;
  }
  if(seen>score){score=seen;best=t}
 }
 return best;
}
// A plan changes only the clocks. Keep the original stacking order,
// existing entrance style and direction, including inside groups.
function animateLayers(layers,plan='forward'){
 const editable=layers.filter(l=>!l.hidden&&!l.locked);
 if(!editable.length)return layers;
 if(plan==='reverse')editable.reverse();
 const weights=editable.map(l=>clamp(Math.sqrt(l.extent*l.zoom),.34,1.15));
 const total=weights.reduce((a,b)=>a+b,0);
 const seconds=n=>Math.round(n*100)/100;
 const changes=new Map();
 let cursor=.4;
 for(const [i,layer] of editable.entries()){
  let at,duration,hold;
  if(plan==='together'){
   at=.4;duration=2.4;hold=4;
  }else if(plan==='relay'){
   const beat=weatherLoop/editable.length;
   at=Math.min(7.99,seconds(beat*i+Math.min(.25,beat*.08)));
   duration=seconds(clamp(beat*.44,.2,3.2));
   hold=seconds(clamp(beat-duration-.71,.1,7-duration));
  }else{
   const slot=4.65*weights[i]/total;
   at=seconds(cursor);
   duration=seconds(clamp(slot+.19,.35,3.4));
   hold=seconds(clamp(6.87-cursor-duration,.5,7-duration));
   cursor+=slot;
  }
  const reveal={kind:layer.reveal?.kind||'trace',at,duration,hold,reverse:!!layer.reveal?.reverse};
  changes.set(layer,{...layer,example:false,reveal});
 }
 return layers.map(l=>changes.get(l)||l);
}
