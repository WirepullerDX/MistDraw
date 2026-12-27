'use strict';
// A rotated outline's bounding rectangle often contains mostly air. Record
// which small blocks of an immutable stamp contain any alpha at all. The
// blocks only cull work. Actual pixels still use the native full-size draw.
const stampBlocks=new WeakMap();
function blockGrid(w,h){
 const cols=(w+7)>>3;
 return {cols,cells:new Uint8Array(cols*((h+7)>>3))};
}
function rememberBlocks(stamp,{cols,cells},left=0,top=0){
 const points=[];
 for(let i=0;i<cells.length;i++){
  if(!cells[i])continue;
  if(points.length>=11000){stampBlocks.set(stamp,null);return}
  points.push((i%cols)*8+4-left-stamp.width/2,Math.floor(i/cols)*8+4-top-stamp.height/2);
 }
 stampBlocks.set(stamp,points.length?new Float32Array(points):null);
}
// Presets are indexed by the crop pass. For imported files and other
// uncached ink, use spare browser time. A missing index is always safe.
let waitingForCoverage;
function prepareCoverage(layers){
 if(!window.requestIdleCallback)return;
 if(waitingForCoverage)cancelIdleCallback(waitingForCoverage);
 waitingForCoverage=null;
 if(layers.length<5)return;
 const pending=new Set();
 for(const {stamp,hidden} of layers){
  if(!hidden&&!stampBlocks.has(stamp)&&stamp.width*stamp.height<1400000)pending.add(stamp);
 }
 function run(deadline){
  waitingForCoverage=null;
  if(layers!==currentLayers()||line||gesture||deadline.timeRemaining()<8)return;
  const stamp=pending.values().next().value;
  pending.delete(stamp);
  const {width:w,height:h}=stamp,grid=blockGrid(w,h);
  const pixels=stamp.getContext('2d').getImageData(0,0,w,h).data;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]){
   const p=i>>2;
   grid.cells[((p/w)>>3)*grid.cols+((p%w)>>3)]=1;
  }
  rememberBlocks(stamp,grid);
  if(pending.size)waitingForCoverage=requestIdleCallback(run);
 }
 if(pending.size)waitingForCoverage=requestIdleCallback(run);
}
function movingCoverage(item,x,y,w,h){
 if(item.members?.length>8||w*h<1600)return null;
 const size=6,cols=Math.ceil(w/size),rows=Math.ceil(h/size);
 const cells=new Uint8Array(cols*rows);
 function visit(layer,write){
  const points=stampBlocks.get(layer.stamp);
  if(!points)return null;
  const g=geometry(layer);
  const cos=Math.cos(g.angle)*g.factor,sin=Math.sin(g.angle)*g.factor;
  // Expand in both source and destination coordinates to include bilinear
  // filtering, rotation of the four corners and antialiasing at the edge.
  const pad=(4+2)*(Math.abs(cos)+Math.abs(sin))+3;
  for(let i=0;i<points.length;i+=2){
   const u=points[i],v=points[i+1];
   const cx=g.x-x+u*cos-v*sin,cy=g.y-y+u*sin+v*cos;
   if(cx+pad<0||cy+pad<0||cx-pad>=w||cy-pad>=h)continue;
   const start=Math.max(0,Math.floor((cx-pad)/size)),end=Math.min(cols,Math.floor((cx+pad)/size)+1);
   const top=Math.max(0,Math.floor((cy-pad)/size)),bottom=Math.min(rows,Math.floor((cy+pad)/size)+1);
   for(let row=top;row<bottom;row++){
    for(let j=row*cols+start,last=row*cols+end;j<last;j++){
     if(write)cells[j]=1;
     else if(cells[j])return true;
    }
   }
  }
  return write;
 }
 for(const l of item.members||[item])if(!visit(l,true))return null;
 // Compact the coverage into horizontal strips, with integer, disjoint edges.
 const spans=[];
 let n=0;
 for(let row=0;row<rows;row++){
  for(let col=0;col<cols;){
   if(!cells[row*cols+col]){col++;continue}
   const first=col;
   while(col<cols&&cells[row*cols+col])col++;
   n+=col-first;
   spans.push([x+first*size,y+row*size,Math.min(w,col*size)-first*size,Math.min(h-row*size,size)]);
  }
 }
 if(!n||n>cells.length*.72||spans.length>600)return null;
 return {spans,touches:layer=>visit(layer,false)!==false};
}
