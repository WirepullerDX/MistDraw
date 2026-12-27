'use strict';
// A draft belongs to one editing session. The gallery stores at most three
// sessions, with a separate small index so browsing never decodes full photos.
const drafts=(()=>{
 const preference='mistdraw.autosave';
 const dialog=$('draftsDialog'),list=$('draftList'),badge=$('draftState'),toggle=$('autoSave');
 const key=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
 let enabled=true,db=null,items=[],timer,pending=null,queue=Promise.resolve(),generation=0,revision=0;
 try{enabled=localStorage.getItem(preference)!=='off'}catch{}
 toggle.checked=enabled;
 const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 const transactionDone=tx=>new Promise((resolve,reject)=>{
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
 });
 function status(value,kind=''){
  badge.hidden=!value;
  badge.querySelector('span').textContent=value;
  badge.dataset.status=kind;
  badge.title=value+' · 查看本机草稿';
  $('files').dataset.status=kind;
  $('draftCount').textContent=items.length||'';
 }
 function inactive(){
  if(!db){status('','unavailable');return}
  if(!enabled){status('自动保存已关','off');return}
  if(items.length)status('继续上次编辑','recover');
  else status('草稿自动保存','idle');
 }
 function unavailable(){
  db=null;toggle.disabled=true;toggle.checked=false;
  $('storageHelp').textContent='当前浏览器无法保存本机草稿。请使用「保存可编辑作品」，下次用作品文件继续。';
  inactive();
 }
 async function init(){
  try{
   const open=indexedDB.open('mistdraw-local',1);
   open.onupgradeneeded=()=>{
    const handle=open.result;
    handle.createObjectStore('index',{keyPath:'id'});
    handle.createObjectStore('entries');
   };
   db=await request(open);
   db.onversionchange=()=>{db.close();unavailable()};
   items=await readList();
   if(!pending)inactive();
  }catch{unavailable()}
 }
 function readList(){
  return request(db.transaction('index').objectStore('index').getAll()).then(rows=>rows.sort((a,b)=>b.time-a.time));
 }
 function thumbnail(state){
  if(historyList[index]!==state||!art.width)return '';
  const thumb=surface(156,120);
  cover(thumb,art);
  if(state.motion&&!$('weather').hidden)cover(thumb,$('weather'));
  return thumb.canvas.toDataURL('image/jpeg',.86);
 }
 async function put({state,rev,gen,thumb,time}){
  await ready;
  if(!db||!enabled||gen!==generation)return;
  const data=await encodeProject(state);
  if(!db||!enabled||gen!==generation)return;
  const id=state.draftKey,info={id,time,ratio:state.ratio,count:state.layers.length,motion:motion.hasEffects(state.motion),thumb};
  const tx=db.transaction(['entries','index'],'readwrite'),done=transactionDone(tx);
  const meta=tx.objectStore('index'),entries=tx.objectStore('entries');
  entries.put(data,id);meta.put(info);
  // Keep pruning and writing in a single transaction, including across tabs.
  meta.getAll().onsuccess=e=>{
   const rows=e.target.result.sort((a,b)=>b.time-a.time);
   for(const obsolete of rows.slice(3)){
    entries.delete(obsolete.id);meta.delete(obsolete.id);
   }
  };
  await done;
  items=await readList();
  if(rev===revision&&enabled)status('已存本机','saved');
  if(dialog.open)showRows();
 }
 function finish(){
  clearTimeout(timer);
  if(!pending)return queue;
  const job={...pending,thumb:thumbnail(pending.state)};pending=null;
  queue=queue.then(()=>put(job)).catch(()=>{
   if(job.rev===revision)status('未能保存草稿','warning');
   $('draftMessage').textContent='草稿保存失败，请检查浏览器空间或另存作品文件。';
  });
  return queue;
 }
 function changed(state){
  if(!enabled||toggle.disabled)return;
  if(pending&&pending.state.draftKey!==state.draftKey)finish();
  clearTimeout(timer);
  if(state.blank){
   pending=null;revision++;
   if(db)inactive();
   return;
  }
  pending={state,time:Date.now(),gen:generation,rev:++revision};
  if(db)status('正在保存','saving');
  timer=setTimeout(finish,700);
 }
 async function restoreDraft(row){
  const original=historyList[index];
  $('draftMessage').textContent='正在读取草稿…';
  try{
   const data=await request(db.transaction('entries').objectStore('entries').get(row.id));
   const state=await decodeProject(data);
   if(!dialog.open||historyList[index]!==original)return;
   dialog.close();
   // Work on a new local copy so a later edit cannot overwrite another tab.
   applyProject(state,key());
   status(enabled?'已恢复草稿':'自动保存已关',enabled?'saved':'off');
  }catch{$('draftMessage').textContent='草稿无法读取。请尝试打开之前下载的作品文件。'}
 }
 async function removeDraft(row){
  if(!confirm('删除这份本机草稿？已下载的作品文件不会受到影响。'))return;
  try{
   await finish();
   const tx=db.transaction(['index','entries'],'readwrite'),done=transactionDone(tx);
   tx.objectStore('index').delete(row.id);tx.objectStore('entries').delete(row.id);
   await done;
   items=await readList();showRows();inactive();
  }catch{$('draftMessage').textContent='暂时无法删除，请重试。'}
 }
 function showRows(){
  list.replaceChildren();
  if(!db)return;
  if(!items.length){
   const empty=document.createElement('p');empty.textContent='暂无草稿。从画布上动手画一笔吧。';list.append(empty);return;
  }
  for(const row of items){
   const container=document.createElement('div'),time=new Date(row.time);
   const name=time.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
   const open=button(container,'恢复 '+name+' 的草稿',()=>restoreDraft(row));
   const label=document.createElement('span'),meta=document.createElement('small');
   const image=document.createElement('div');image.className='draftImage';
   if(row.thumb?.startsWith('data:image/jpeg;base64,')){
    const img=new Image();img.alt='';img.src=row.thumb;image.append(img);
   }else image.innerHTML=icon('image');
   label.textContent=name;meta.textContent=row.count+' 个图层 · '+row.ratio+(row.motion?' · 动态':'');
   label.append(meta);open.append(image,label,document.createTextNode('恢复'));
   const remove=button(container,'删除 '+name+' 的草稿',()=>removeDraft(row));
   remove.innerHTML=icon('trash');list.append(container);
  }
 }
 async function openGallery(){
  closeFiles();dialog.showModal();
  $('draftMessage').textContent='';
  await ready;await finish();
  if(db)items=await readList().catch(()=>items);
  showRows();
 }
 badge.onclick=$('draftsButton').onclick=openGallery;
 $('saveCopy').onclick=()=>{dialog.close();saveProject()};
 toggle.onchange=()=>{
  enabled=toggle.checked;generation++;
  clearTimeout(timer);pending=null;
  try{localStorage.setItem(preference,enabled?'on':'off')}catch{}
  inactive();
  $('draftMessage').textContent=enabled?'自动保存已开启。':'已停止自动保存。之前的草稿可在上方单独删除。';
  if(enabled&&glass)changed(historyList[index]);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()});
 window.addEventListener('pagehide',finish);
 const ready=init();
 return {key,changed,finish,ready};
})();
