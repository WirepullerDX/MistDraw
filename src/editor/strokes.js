'use strict';
// Remember only the *order* in which visible cells were first touched.
// Erased ink and raw pointer samples never enter the project. The map uses
// at most 360 x 360 cells and follows its stamp through copies and edits.
const inkRecipes=new WeakMap();
function orderedField(stamp){
 const field=inkField(stamp);
 if(!field.order&&inkRecipes.has(stamp)){
  const {pattern,left,top}=inkRecipes.get(stamp);
  const visit=inkRecorder(stamp);
  // These are the same paths and affine transform as drawBase. Sample the
  // individual curves without drawing connecting lines across SVG moves.
  const k=Math.min(1440/730,1080/618),a=k*Math.cos(-.066),b=k*Math.sin(-.066);
  function point(u,v){
   const x=u-300,y=v-240;
   visit.dot(720+a*x-b*y-left,1080*.467+b*x+a*y-top);
  }
  for(const value of doodles[pattern][1])sampleDoodle(Array.isArray(value)?value[0]:value,point);
  visit.finish(false);
 }
 return field;
}
function inkRecorder(stamp){
 const field=inkField(stamp),{bits,w,h,cols}=field;
 const path=[],seen=new Uint8Array(bits.length);
 const sx=w/stamp.width,sy=h/stamp.height;
 function dot(x,y){
  const i=Math.floor(x*sx),j=Math.floor(y*sy);
  if(i<0||j<0||i>=w||j>=h)return;
  const p=(j+1)*cols+i+1;
  if(bits[p]&&!seen[p]){path.push(p);seen[p]=1}
 }
 function stroke(points,width,height,left,top){
  let a,b;
  for(const [u,v] of points){
   const x=u*width-left,y=v*height-top;
   if(a!==undefined){
    const count=Math.ceil(Math.max(Math.abs(x-a)*sx,Math.abs(y-b)*sy));
    // Pointer capture can extend beyond the canvas. Bound the segment
    // work even on very small, cropped stamps.
    const steps=Math.min(count,Math.max(w,h)*3);
    for(let j=1;j<steps;j++)dot(a+(x-a)*j/steps,b+(y-b)*j/steps);
   }
   dot(x,y);a=x;b=y;
  }
 }
 function append(source,x,y,width=source.width,height=source.height){
  const prev=orderedField(source);
  if(!prev.order)return false;
  for(const p of prev.order){
   dot(x+(p%prev.cols-.5)*width/prev.w,y+((p/prev.cols|0)-.5)*height/prev.h);
  }
  return true;
 }
 function finish(manual=true){
  if(!path.length)return;
  field.order=Uint32Array.from(path);field.manual=manual;field.times=field.encoded=null;
 }
 return {dot,append,stroke,finish};
}
function preserveOrder(from,to){
 if(inkRecipes.has(from)){inkRecipes.set(to,inkRecipes.get(from));return}
 if(!inkFields.get(from)?.manual)return;
 const pen=inkRecorder(to);
 if(pen.append(from,0,0))pen.finish();
}
function orderCode(stamp){
 const field=inkFields.get(stamp);
 if(!field?.manual)return;
 if(field.encoded)return field.encoded;
 const path=field.order,bytes=new Uint8Array(path.length*3);
 for(let i=0,j=0;i<path.length;i++){
  const p=path[i];bytes[j++]=p;bytes[j++]=p>>>8;bytes[j++]=p>>>16;
 }
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return field.encoded=btoa(binary);
}
function readOrder(stamp,code){
 checkProject(typeof code==='string'&&code.length>0&&code.length%4===0&&code.length<=360*360*4);
 const field=inkField(stamp),n=code.length/4;
 checkProject(n<=field.w*field.h);
 const raw=atob(code);checkProject(raw.length===3*n);
 const seen=new Uint8Array(field.bits.length),path=new Uint32Array(n);
 for(let i=0,j=0;i<n;i++,j+=3){
  const p=raw.charCodeAt(j)|(raw.charCodeAt(j+1)<<8)|(raw.charCodeAt(j+2)<<16);
  checkProject(p<seen.length&&!seen[p]&&p%field.cols>0&&p%field.cols<=field.w&&p>field.cols&&p<seen.length-field.cols);
  path[i]=p;seen[p]=1;
 }
 field.order=path;field.manual=true;field.encoded=code;field.times=null;
}
function restoreOrders(orders,images,layers){
 if(orders!==undefined){
  checkProject(Array.isArray(orders)&&orders.length<=images.length);
  const available=new Set(layers.map(l=>l.stamp));
  for(const {image,path} of orders){
   const stamp=images[image];
   checkProject(Number.isInteger(image)&&available.delete(stamp));
   readOrder(stamp,path);
  }
 }
 for(const {pattern,stamp} of layers){
  if(pattern===undefined||inkFields.get(stamp)?.order)continue;
  const original=preset(pattern,0).stamp;
  if(stamp.width===original.width&&stamp.height===original.height)inkRecipes.set(stamp,inkRecipes.get(original));
 }
}
// The bundled shapes only use absolute moves, lines and Bézier curves.
// Walk them once. Per-pixel SVG getPointAtLength would repeatedly measure
// every preceding curve and stall opening the editor on slower devices.
function sampleDoodle(path,put){
 const tokens=path.match(/[MLQCZ]|-?\d+(?:\.\d+)?/g);
 let i=0,x=0,y=0,x0=0,y0=0;
 const read=()=>Number(tokens[i++]);
 while(i<tokens.length){
  const op=tokens[i++];
  if(op==='M'){x0=x=read();y0=y=read();put(x,y);continue}
  const quad=op==='Q',curve=op==='C';
  const a=curve||quad?read():x,b=curve||quad?read():y;
  const c=curve?read():a,d=curve?read():b;
  const u=op==='Z'?x0:read(),v=op==='Z'?y0:read();
  const length=Math.hypot(x-a,y-b)+Math.hypot(a-c,b-d)+Math.hypot(c-u,d-v);
  const steps=Math.ceil(length*1.7);
  for(let j=1;j<=steps;j++){
   const t=j/steps,s=1-t;
   if(curve)put(s*s*s*x+3*s*s*t*a+3*s*t*t*c+t*t*t*u,s*s*s*y+3*s*s*t*b+3*s*t*t*d+t*t*t*v);
   else if(quad)put(s*s*x+2*s*t*a+t*t*u,s*s*y+2*s*t*b+t*t*v);
   else put(s*x+t*u,s*y+t*v);
  }
  x=u;y=v;
 }
}
