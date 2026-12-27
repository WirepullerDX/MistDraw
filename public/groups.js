'use strict';
// A group is a relationship between ordinary layers. There is no combined
// bitmap, so splitting preserves photo parameters, text and original strokes.
let nextBundle=0;
function isMember(layer,target){
 return !!target&&(target.bundle?layer.bundle===target.bundle:layer.id===target.id);
}
function layerSets(layers=currentLayers()){
 const rows=[],groups=new Map();
 for(let i=layers.length-1;i>=0;i--){
  const l=layers[i];
  if(l.bundle&&groups.has(l.bundle)){groups.get(l.bundle).push(l);continue}
  const row=[l];rows.push(row);
  if(l.bundle)groups.set(l.bundle,row);
 }
 return rows;
}
function setName(row){
 const l=row[0];
 if(row.length>1)return (l.bundleAlias||'组合')+' · '+row.length+' 层';
 return l.alias||(l.caption?l.name:l.name+' '+l.id);
}
function setThumbnail(row){
 const thumb=surface(72,72),g=geometry(row.length>1?makeSet(row,row[0].id):row[0]);
 const k=62/Math.max(g.right-g.left,g.bottom-g.top);
 thumb.translate(36,36);thumb.scale(k,k);thumb.translate(-(g.left+g.right)/2,-(g.top+g.bottom)/2);
 for(const item of row)paintLayer(thumb,item.hidden?{...item,hidden:false}:item);
 return thumb.canvas;
}
function setTitle(parent,row){
 const label=document.createElement('span');label.className='layerName';label.textContent=setName(row);
 parent.append(setThumbnail(row),label);
}
function makeSet(members,id,angle=0){
 // The centroid is independent of orientation. Repeated 15-degree turns
 // must not walk the composition across the window.
 const first=members[0],zoom=first.zoom/first.baseZoom;
 let x=0,y=0,minZoom=0,maxZoom=Infinity,left=1,right=0,top=1,bottom=0;
 for(const l of members){
  x+=l.x;y+=l.y;
  left=Math.min(left,l.x);right=Math.max(right,l.x);top=Math.min(top,l.y);bottom=Math.max(bottom,l.y);
  minZoom=Math.max(minZoom,.1/l.baseZoom);maxZoom=Math.min(maxZoom,4/l.baseZoom);
 }
 const limit=Math.min(maxZoom,zoom/Math.max(right-left,bottom-top));
 return {members,id,bundle:first.bundle,x:x/members.length,y:y/members.length,angle,zoom,minZoom,maxZoom,limit};
}
function asTarget(item){
 if(!item?.bundle||item.members)return item;
 return makeSet(currentLayers().filter(l=>l.bundle===item.bundle),item.id);
}
function setBounds(set){
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const l of set.members){
  const g=geometry(l);
  left=Math.min(left,g.left);top=Math.min(top,g.top);
  right=Math.max(right,g.right);bottom=Math.max(bottom,g.bottom);
 }
 const x=set.x*glass.w,y=set.y*glass.h;
 return {left,right,top,bottom,x,y,w:right-left,h:bottom-top,rx:(right-left)/2,ry:(bottom-top)/2};
}
function transformSet(set,patch){
 const target={...set,...patch};
 const turn=(target.angle-set.angle)*Math.PI/180,cos=Math.cos(turn),sin=Math.sin(turn);
 let x0=0,x1=0,y0=0,y1=0;
 const points=set.members.map(l=>{
  const dx=(l.x-set.x)*glass.w,dy=(l.y-set.y)*glass.h;
  const x=(dx*cos-dy*sin)/glass.w,y=(dx*sin+dy*cos)/glass.h;
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  return {x,y};
 });
 // Constrain the set as one object, never pin its members independently.
 const max=Math.min(set.maxZoom,set.zoom/(x1-x0),set.zoom/(y1-y0));
 if(max<set.minZoom-1e-8)return set;
 const zoom=clamp(target.zoom,set.minZoom,Math.max(set.minZoom,max)),k=zoom/set.zoom;
 const cx=clamp(target.x,-x0*k,1-x1*k),cy=clamp(target.y,-y0*k,1-y1*k);
 const members=set.members.map((l,i)=>({...l,
  x:clamp(cx+points[i].x*k,0,1),y:clamp(cy+points[i].y*k,0,1),
  zoom:clamp(zoom*l.baseZoom,.1,4),angle:normalizeAngle(l.angle+target.angle-set.angle)
 }));
 return makeSet(members,set.id,target.angle);
}
// A photo and its caption should move together when the user tries a new
// aspect ratio. Measure member offsets in short-side units, not percentages
// of two different axes. Preserve the starting pose for round trips until
// the group is explicitly changed. The cache contains numbers only.
const groupLayouts=new WeakMap();
function groupLayout(row,source,sourceRatio){
 const saved=groupLayouts.get(row[0]);
 if(saved&&row.every(l=>groupLayouts.get(l)===saved))return saved;
 const {x,y}=makeSet(row,row[0].id),s=Math.min(source.w,source.h),points=new Map();
 let left=0,right=0,top=0,bottom=0,x0=0,x1=0,y0=0,y1=0;
 for(const l of row){
  const g=geometry(l,source),dx=(l.x-x)*source.w/s,dy=(l.y-y)*source.h/s;
  points.set(l.id,{x:l.x,y:l.y,extent:l.extent,dx,dy});
  left=Math.min(left,dx-g.rx/s);right=Math.max(right,dx+g.rx/s);
  top=Math.min(top,dy-g.ry/s);bottom=Math.max(bottom,dy+g.ry/s);
  x0=Math.min(x0,dx);x1=Math.max(x1,dx);y0=Math.min(y0,dy);y1=Math.max(y1,dy);
 }
 // Keep deliberate edge crops. Otherwise fit the entire drawing.
 if(x*source.w+left*s<-.01||x*source.w+right*s>source.w+.01){left=x0;right=x1}
 if(y*source.h+top*s<-.01||y*source.h+bottom*s>source.h+.01){top=y0;bottom=y1}
 return {ratio:sourceRatio,x,y,points,left,right,top,bottom};
}
function fitGroups(name,layers=currentLayers(),source=glass,sourceRatio=ratio){
 if(!layers.some(l=>l.bundle))return layers;
 const [a,b]=name.split(':').map(Number),w=a/Math.min(a,b),h=b/Math.min(a,b);
 const changes=new Map();
 for(const row of layerSets(layers)){
  if(!row[0].bundle)continue;
  const layout=groupLayout(row,source,sourceRatio);
  const {left,right,top,bottom,points}=layout;
  const k=Math.min(1,w/(right-left),h/(bottom-top));
  const x=clamp(layout.x,-left*k/w,1-right*k/w),y=clamp(layout.y,-top*k/h,1-bottom*k/h);
  for(const l of row){
   const p=points.get(l.id);
   const item={...l,x:p.x,y:p.y,extent:p.extent};
   if(name!==layout.ratio){
    item.x=clamp(x+p.dx*k/w,0,1);item.y=clamp(y+p.dy*k/h,0,1);
    item.extent=Math.max(.00001,p.extent*k);
   }
   changes.set(l,item);groupLayouts.set(item,layout);
  }
 }
 return layers.map(l=>changes.get(l)||l);
}
function splitLinks(layers,bundle){
 return layers.map(item=>{
  if(item.bundle!==bundle)return item;
  const {bundle:unused,baseZoom,bundleAlias,...independent}=item;
  return independent;
 });
}
function splitSelected(){
 const selected=selectedLayer();
 if(!selected?.bundle||gesture||line)return;
 saveLayers(splitLinks(currentLayers(),selected.bundle),selected.id);
 notice('已拆分，可单独选择和编辑图案');
}
function cleanSets(layers){
 const counts=new Map();
 for(const item of layers)if(item.bundle)counts.set(item.bundle,(counts.get(item.bundle)||0)+1);
 if(![...counts.values()].includes(1))return layers;
 return layers.map(l=>{
  if(!l.bundle||counts.get(l.bundle)>1)return l;
  const {bundle,baseZoom,bundleAlias,...item}=l;return item;
 });
}
function restoreSets(layers){
 for(const row of layerSets(layers)){
  if(!row[0].bundle)continue;
  const first=row[0],bundle=++nextBundle,relative=first.zoom/first.baseZoom;
  checkProject(row.length>1);
  for(const l of row){
   checkProject(l.bundleAlias===first.bundleAlias&&l.locked===first.locked&&l.hidden===first.hidden&&Math.abs(l.zoom/l.baseZoom-relative)<1e-6);
   l.bundle=bundle;
  }
 }
}
function copySet(set){
 const next=transformSet(set,{x:set.x+(set.x>.6?-.06:.06),y:set.y+(set.y>.6?-.06:.06)});
 const bundle=++nextBundle;
 const copies=next.members.map(l=>({...l,id:++nextId,bundle}));
 addCopies(next.members,copies);
}
const openGroup=(()=>{
 const dialog=$('groupDialog'),list=$('groupList'),apply=$('createGroup');
 let items=[];
 function sync(){
  const n=items.filter(i=>i.check.checked).length;
  $('groupCount').textContent='已选 '+n+' 项';
  $('groupAll').textContent=items.length&&n===items.length?'取消全选':'全选';
  $('groupAll').disabled=!items.length;apply.disabled=n<2;
 }
 $('groupAll').onclick=()=>{
  const all=items.every(i=>i.check.checked);
  for(const i of items)i.check.checked=!all;
  sync();
 };
 apply.onclick=()=>{
  const chosen=items.filter(i=>i.check.checked);
  if(chosen.length<2)return;
  const ids=new Set(chosen.flatMap(i=>i.row.map(l=>l.id)));
  const bundle=++nextBundle;
  const combined=currentLayers().map(l=>ids.has(l.id)?{...l,bundle,baseZoom:l.zoom,bundleAlias:undefined,example:false}:l);
  dialog.close();setTool('move',false);saveLayers(combined,chosen[0].row[0].id);
  notice('已组合 '+ids.size+' 个图层，可一起调整');
 };
 dialog.onclose=()=>{if(!dialog.open){items=[];list.replaceChildren()}};
 function open(){
  if(!glass||gesture||line)return;
  toggleLayers(false);items=[];list.replaceChildren();
  const rows=layerSets();
  for(const row of rows){
   const label=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.disabled=!!(row[0].locked||row[0].hidden);
   check.checked=!check.disabled&&row.some(l=>l.id===selectedId);
   check.onchange=sync;label.append(check);setTitle(label,row);
   if(check.disabled){
    const reason=document.createElement('small');reason.textContent=row[0].hidden?'已隐藏':'已锁定';label.append(reason);
   }else items.push({check,row});
   list.append(label);
  }
  $('groupHint').hidden=items.length===rows.length;
  sync();dialog.showModal();
 }
 $('groupLayers').onclick=open;
 return open;
})();
