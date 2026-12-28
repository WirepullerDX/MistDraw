'use strict';
// Names describe the layer, not its artwork. Keep the canonical type/name
// intact for caption editing, drawing logic and compatibility with older files.
function layerTitle(l){return l.alias||l.name}
const layerNames=(()=>{
 const dialog=$('namesDialog'),list=$('namesList'),apply=$('saveNames');
 const limit=32;
 const normalize=value=>value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g,'').trim();
 function read(value){
  if(value===undefined)return;
  checkProject(typeof value==='string'&&value.length>0&&value.length<=limit&&normalize(value)===value);
  return value;
 }
 // Give duplicates distinct names in the layer, animation and rain menus.
 // Only copies receive a suffix, and the original layer is never mutated.
 function copies(items,originals){
  if(!items.some(l=>l.alias||l.bundleAlias))return items;
  const used=new Set(originals.flatMap(l=>[l.alias,l.bundleAlias]));
  const next=new Map();
  function spare(name){
   if(!name)return;
   const base=name.replace(/ 副本(?: \d+)?$/,'');
   let i=next.get(base)||1,text;
   do{
    const suffix=' 副本'+(i===1?'':' '+i);
    const prefix=base.slice(0,limit-suffix.length).replace(/[\ud800-\udbff]$/,'').trimEnd();
    text=prefix+suffix;i++;
   }while(used.has(text));
   next.set(base,i);used.add(text);return text;
  }
  const bundleAlias=spare(items[0].bundleAlias);
  return items.map(l=>({...l,alias:spare(l.alias),bundleAlias}));
 }
 let fields=[],before;
 function sync(){
  let changed=false;
  for(const field of fields){
   const text=normalize(field.input.value);
   field.reset.disabled=!field.input.value;
   if(text!==field.initial)changed=true;
  }
  apply.disabled=!changed;
 }
 function add(row,member=false){
  const l=row[0],group=row.length>1,prop=group?'bundleAlias':'alias';
  const initial=l[prop]||'',entry=document.createElement('div');
  entry.className=group?'groupAlias':member?'memberAlias':'singleAlias';
  const thumb=setThumbnail(row);thumb.setAttribute('aria-hidden','true');
  const label=document.createElement('label'),small=document.createElement('small');
  const original=group?'组合 · '+row.length+' 层':'#'+l.id+'  '+l.name;
  small.textContent=original;small.title=original;
  const input=document.createElement('input');
  input.type='text';input.maxLength=limit;input.value=initial;input.placeholder=group?'组合':l.name;
  input.autocomplete='off';input.spellcheck=false;input.enterKeyHint='next';
  input.oninput=sync;
  label.append(small,input);entry.append(thumb,label);
  const reset=button(entry,'恢复默认名称 · '+original,()=>{input.value='';sync();input.focus()});
  reset.innerHTML=icon('reset');
  list.append(entry);fields.push({input,reset,initial,prop,row});
  return input;
 }
 function open(focus=false){
  if(!glass||gesture||line||dialog.open)return;
  before=currentLayers();
  if(!before.length){notice('请先添加图层');return}
  toggleLayers(false);fields=[];list.replaceChildren();
  let active;
  for(const row of layerSets()){
   const top=add(row);
   if(row.some(l=>l.id===selectedId))active=top;
   if(row.length>1)for(const l of row)add([l],true);
  }
  fields.at(-1).input.enterKeyHint='done';
  sync();dialog.showModal();list.scrollTop=0;
  if(focus){
   const input=active||fields[0].input;
   input.focus();input.select();input.scrollIntoView({block:'nearest'});
  }
 }
 function save(){
  if(!dialog.open||apply.disabled)return;
  if(before!==currentLayers()){dialog.close();return}
  const updates=new Map();
  for(const {input,initial,prop,row} of fields){
   const value=normalize(input.value);
   if(value===initial)continue;
   for(const item of row){
    const next=updates.get(item)||{...item,example:false};
    if(value)next[prop]=value;else delete next[prop];
    updates.set(item,next);
   }
  }
  dialog.close();
  if(updates.size)saveLayers(before.map(l=>updates.get(l)||l));
 }
 dialog.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.target.tagName!=='INPUT')return;
  e.preventDefault();
  const i=fields.findIndex(f=>f.input===e.target);
  const next=fields[i+(e.shiftKey?-1:1)];
  if(e.ctrlKey||e.metaKey||(!next&&!e.shiftKey))save();
  else if(next){next.input.focus();next.input.select()}
 };
 dialog.onclose=()=>{
  if(dialog.open)return;
  fields=[];before=null;list.replaceChildren();
  $('layersButton').focus({preventScroll:true});
 };
 $('renameLayers').onclick=()=>open();
 apply.onclick=save;
 return {read,open,copies};
})();
