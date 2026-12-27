'use strict';
const motion=(()=>{
 const canvas=$('weather'),dialog=$('motionDialog'),sim=$('simulator');
 // Prepare the reusable field on the first sign of interest. The static
 // editor pays no animation cost when the motion panel is never used.
 let warmed=false;
 function warm(){
  if(warmed)return;
  warmed=true;
  const idle=window.requestIdleCallback||((f)=>setTimeout(f,25));
  idle(()=>{if(!cloudTemplate)fogShape()});
  idle(()=>{for(let i=0;i<3;i++)wisps[i]??=wisp(i)});
  idle(()=>{for(let i=0;i<8;i++)lensMaps[i]??=lensMap(i)});
 }
 $('motionPane').addEventListener('pointerenter',warm,{once:true});
 document.querySelector('[aria-controls=motionPane]').addEventListener('click',warm,{once:true});
 const fields=['impact','slide','breath'];
 const sliders=[$('strengthImpact'),$('strengthSlide'),$('strengthBreath')];
 const preferred={impact:65,slide:52,breath:88};
 let preferredWipe=92;
 const empty=()=>({impact:0,slide:0,breath:0,x:.5,y:.5,begin:0,freeze:null,spots:[]});
 const active=cfg=>!!(cfg&&(cfg.ink==='play'||cfg.impact||cfg.slide||cfg.breath||cfg.wipe&&cfg.wipes?.length));
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 let soundTimer,stage=null,home=null,draftFrame=0;
 let touch='breath',cfg=empty(),phase=0,base=0,old=null,raf=null,last=null,pane=null,rememberTool='pen',inView=true;
 const positions=setupPositions(()=>cfg,(next,retarget=false)=>{
  const changedAudio=retarget||next.begin!==cfg.begin||next.spots!==cfg.spots||next.wipes!==cfg.wipes;
  const was=active(cfg);
  cfg=next;display();
  if(was!==active(next))controls();
  if(changedAudio||was!==active(next))sync(true);
 },(time,kind)=>{
  phase=time;
  cfg={...cfg,freeze:null,[kind]:cfg[kind]||(kind==='wipe'?preferredWipe:preferred[kind])};
  syncSliders();refresh();
 },()=>phase);
 // Muting the final effect is useful for inspecting the underlying picture.
 // Keep authored anchors until the user explicitly resets them.
 const breathCue=value=>value.x!==.5||value.y!==.5||value.begin!==0;
 const hasLayout=value=>!!value.ink||value.wipes?.length>0||value.spots.length>0||breathCue(value);
 function remember(next){
  for(const f of fields)if(next[f])preferred[f]=next[f];
  if(next.wipe)preferredWipe=next.wipe;
 }
 const current=()=>active(cfg)||hasLayout(cfg)?cfg:undefined;
 const moving=()=>active(cfg)&&cfg.freeze===null;
 const entry=()=>cfg.wipe?'wipe':cfg.breath?'breath':cfg.impact?'impact':cfg.slide?'slide':'breath';
 function reconcile(source,layers){
  const ink=cueState(layers,source?.ink==='muted');
  if(ink===source?.ink)return source&&(active(source)||hasLayout(source))?source:undefined;
  const next={...(source||empty())};
  if(ink)next.ink=ink;else delete next.ink;
  return active(next)||hasLayout(next)?next:undefined;
 }
 function loaded(value,layers,aspect=ratio){
  const next=reconcile(dropLinks.layout(value,layers,layers,aspect),layers);
  if(next?.ink==='play'&&reduced.matches&&next.freeze===null)return {...next,freeze:inkPoster(layers)};
  return next;
 }
 function validate(data){
  if(data==null)return;
  const validTime=n=>Number.isFinite(n)&&n>=0&&n<weatherLoop;
  const within=n=>bounded(n,0,1);
  checkProject(fields.every(key=>Number.isInteger(data[key])&&bounded(data[key],0,100)));
  const {impact,slide,breath,x,y,begin,freeze,spots=[]}=data;
  checkProject(within(x)&&within(y)&&validTime(begin)&&(freeze===null||validTime(freeze)));
  const result={impact,slide,breath,x,y,begin,freeze,spots:[]};
  checkProject(Array.isArray(spots)&&spots.length<=8);
  for(const spot of spots){
   checkProject(spot&&typeof spot==='object');
   checkProject(['impact','slide'].includes(spot.kind)&&within(spot.x)&&within(spot.y)&&validTime(spot.at));
   const point={kind:spot.kind,x:spot.x,y:spot.y,at:spot.at};
   if(spot.follow!==undefined)point.follow=dropLinks.read(spot.follow);
   result.spots.push(point);
  }
  if(data.ink!==undefined){
   checkProject(['play','muted','hidden'].includes(data.ink));result.ink=data.ink;
  }
  validateWipes(data,result);
  if(active(result)&&result.ink!=='play'&&reduced.matches&&freeze===null){
   const wipe=result.wipe&&result.wipes[0];
   result.freeze=wipe?ageOf(wipe.at+wipe.points.at(-1)[2]+.15):ageOf(begin+1.6);
  }
  return active(result)||hasLayout(result)?result:undefined;
 }
 function syncTool(){
  const on=tool==='weather';
  const linked=currentLayers().filter(l=>l.reveal&&!l.hidden).length;
  const editable=currentLayers().some(l=>!l.hidden&&!l.locked);
  $('inkMotion').disabled=$('inkFromList').disabled=!editable;
  const enabled=linked&&cfg.ink==='play';
  $('inkMotion').classList.toggle('enabled',!!enabled);
  $('inkStatus').textContent=linked?linked+' 层'+(enabled?'已编排':'已暂停'):editable?'让图案逐笔出现':'先添加可编辑图层';
  frame.classList.toggle('animatedInk',!!enabled);
  pressed($('touchMotion'),on);
  frame.classList.toggle('touching',on);
  $('finishTouch').hidden=$('touchChoices').hidden=!on;
  pressed($('wipe'),!!cfg.wipe||(on&&touch==='wipe'&&!cfg.wipes?.length));
  $('wipe').title=cfg.wipe?'隐藏擦雾轨迹，保留记录':'进入擦雾工具，在画布上滑动';
  $('motionTip').textContent=on?(touch==='wipe'?'在画布上滑动擦雾，松手后雾气逐渐恢复。':'选好雨点、水珠或哈气，轻点画布。点 × 返回。'):cfg.wipe?'点「互动」继续擦雾，或在「调节」中编辑轨迹。':'可叠加多种效果，在「调节」中改变强度或定格画面。';
  if(on&&touch!=='wipe')$('brushCursor').style.display='none';
  if(on&&touch!=='wipe'&&!detail.active())art.style.cursor='crosshair';
  if(on)for(const el of $('touchChoices').children)pressed(el,el.dataset.weather===touch);
 }
 function leave(){if(tool==='weather')setTool(rememberTool,false)}
 function iconButton(id,name,title){
  const el=$(id);
  if(el.title===title&&el.dataset.dynamicIcon===name)return;
  el.title=title;el.setAttribute('aria-label',title);el.innerHTML=icon(name);el.dataset.dynamicIcon=name;
 }
 function controls(){
  for(const f of fields)pressed($(f),!!cfg[f]);
  if(dialog.open){
   $('wipeStrength').hidden=!cfg.wipes?.length;
   positions.draw();
  }
  for(const id of ['playMotion','simPlay'])iconButton(id,moving()?'pause':'play',moving()?'暂停动态效果':active(cfg)?'继续播放':'播放雨景和已记录的擦雾');
  const audio=ambience.enabled();
  iconButton('sound',audio?'loud':'muted',audio?'关闭环境音':'开启环境音');
  pressed($('sound'),audio);
  syncTool();
 }
 function frameAt(editor=glass){
  if(!editor||editor.pending||!editor.mist)return null;
  if(pane?.mist!==editor.mist)pane=new WeatherPane(editor);
  return pane;
 }
 function display(content=cfg,time=phase){
  if(!glass)return;
  if(stage){stage.draw(frameAt(),content,time,moving());return}
  const preview=dialog.open,visible=active(content),target=preview?sim:canvas;
  if(!preview)canvas.hidden=!visible;
  if(!visible&&!preview)return;
  const w=art.width,h=art.height,f=preview ? .5 : 1;
  if(target.width!==w*f||target.height!==h*f){target.width=w*f;target.height=h*f}
  const ctx=target.getContext('2d');
  if(preview){
   ctx.drawImage(art,0,0,target.width,target.height);
   const input=$('seek');
   input.value=Math.floor(phase*1000);range(input);
   $('timeLabel').textContent=phase.toFixed(2)+' / 8 秒';
   input.setAttribute('aria-valuetext',phase.toFixed(2)+' 秒');
  }else ctx.clearRect(0,0,w,h);
  const kept=preview?positions.kept():null;
  if(visible||kept?.length)frameAt()?.draw(ctx,preview?positions.live(content):content,time,moving()||line?.tool==='wipe',kept);
 }
 function available(){
  return !document.hidden&&(stage?.dialog.open||dialog.open||inView&&!document.querySelector('dialog[open]'));
 }
 function tick(now){
  raf=null;
  if(!moving()||!available()){sync();return}
  if(last===null){base=now-phase*1000;last=now}
  else if(now-last>=32){
   // A drag gets the full rendering budget. Motion catches up after release.
   if(!gesture&&!line&&!glass?.pending){
    phase=ageOf((now-base)/1000);display();
   }
   last=now;
  }
  raf=requestAnimationFrame(tick);
 }
 function sync(quiet=false){
  if(raf!==null)cancelAnimationFrame(raf);
  raf=null;last=null;
  const play=moving()&&available();
  if(play)raf=requestAnimationFrame(tick);
  clearTimeout(soundTimer);
  if(play&&quiet===true&&ambience.enabled()){
   // Avoid rebuilding and starting a long audio buffer for every slider tick.
   ambience.sync(null,phase);
   soundTimer=setTimeout(()=>{if(moving()&&available())ambience.sync(positions.live(cfg),phase,stage?.layers)},120);
  }else ambience.sync(play?positions.live(cfg):null,phase,stage?.layers);
 }
 function refresh(quiet=false){
  if(!active(cfg)&&!dialog.open&&!stage){
   phase=0;pane=null;canvas.hidden=true;
   if(canvas.width>1)canvas.width=canvas.height=1;
  }
  controls();display();sync(quiet);
 }
 function restore(next,fresh=false){
  if(next===current()){
   // A layer edit may keep the same settings object while changing a
   // visible cue, e.g. hiding one animated layer or deleting a copy.
   if(cfg.ink==='play'){display();sync(true)}
   return;
  }
  cfg=next||empty();
  remember(cfg);
  phase=cfg.freeze??(active(cfg)&&!fresh?phase:0);
  if(!active(cfg))leave();
  refresh();
 }
 function commit(next,{replace=false,quiet=false}={}){
  if(!glass||line||gesture)return;
  const was=current();
  cfg=next;
  if(cfg.freeze!==null)phase=cfg.freeze;
  if(!dialog.open&&was!==current()){
   remember(cfg);
   if(replace){
    historyList[index].motion=current();drafts.changed(historyList[index]);
   }else{
    record(snapshot());
    update();
   }
  }
  refresh(quiet);
 }
 function activate(f){
  const next={...cfg,[f]:cfg[f]?0:preferred[f]};
  if(next[f]){
   next.freeze=null;
   if(f==='breath'&&!breathCue(cfg))next.begin=phase;
  }
  if(!active(next))leave();
  commit(next);
 }
 function play(){
  if(!active(cfg)){
   const next={...cfg,...preferred,begin:breathCue(cfg)?cfg.begin:phase,freeze:null};
   if(cfg.wipes?.length)next.wipe=preferredWipe;
   if(cfg.ink==='muted'&&currentLayers().some(l=>!l.hidden&&l.reveal))next.ink='play';
   commit(next);
   if(dialog.open)syncSliders();
  }else commit({...cfg,freeze:moving()?phase:null},{replace:true});
 }
 function tap([x,y]){
  if(!glass||line||gesture)return;
  const key=dialog.open?'breath':touch;
  $('notice').hidden=true;
  x=unit(x);y=unit(y);
  const next={...cfg,freeze:null};
  if(key==='breath'){
   Object.assign(next,{x,y,begin:phase,breath:cfg.breath||preferred.breath});
  }else{
   next[key]=cfg[key]||preferred[key];
   if(cfg.spots.length===8)notice('保留最近 8 个落点，撤销可找回最早的落点');
   next.spots=[...cfg.spots.slice(-7),{x,y,at:phase,kind:key}];
  }
  commit(next);
  if(dialog.open)syncSliders();
 }
 // A live wipe is transient until pointer release. Keep it out of the
 // bitmap mask and the document snapshot so cancellation is lossless.
 function withWipe(stroke){
  return {...cfg,wipe:cfg.wipe||preferredWipe,wipes:[...(cfg.wipes||[]).slice(1-maxWipes),stroke]};
 }
 function press(e){
  if(touch!=='wipe'){tap(pointer(e));return}
  $('notice').hidden=true;
  art.setPointerCapture(e.pointerId);
  const prior=cfg.wipes?.at(-1);
  line={tool:'wipe',id:e.pointerId,pointerType:e.pointerType,w:glass.w,h:glass.h,
   width:prior?.width??wipeWidth,dry:prior?.dry??3.2,at:phase,start:e.timeStamp,samples:[],preview:0};
  studio.classList.add('wiping');
  drag(e);
 }
 function drag(e){
  if(touch!=='wipe'||!glass)return;
  const box=art.getBoundingClientRect();
  if(e.pointerType==='mouse'){
   const origin=frame.getBoundingClientRect(),d=(cfg.wipes?.at(-1)?.width??wipeWidth)*Math.min(box.width,box.height)/1080;
   Object.assign($('brushCursor').style,{display:'block',left:e.clientX-origin.left+'px',top:e.clientY-origin.top+'px',width:d+'px',height:d+'px'});
   art.style.cursor='none';
  }
  if(line?.tool!=='wipe'||e.pointerId!==line.id)return;
  const samples=e.getCoalescedEvents?.();
  for(const item of samples?.length?samples:[e]){
   const [x,y]=pointer(item,box);
   wipeSample(line,x,y,item.timeStamp);
  }
  if(e.type!=='pointerup')ambience.finger(line,cfg.wipe||preferredWipe);
  if(!line.preview)line.preview=requestAnimationFrame(()=>{
   if(line?.tool!=='wipe')return;
   line.preview=0;
   const stroke=wipeTrail(line);
   display(withWipe(stroke),ageOf(stroke.at+stroke.points.at(-1)[2]));
  });
 }
 function endWipe(keep){
  const done=line;
  if(done?.tool!=='wipe')return;
  line=null;cancelAnimationFrame(done.preview);ambience.release();
  if(art.hasPointerCapture(done.id))art.releasePointerCapture(done.id);
  studio.classList.remove('wiping');
  if(!keep||!done.samples.length){refresh();return}
  const stroke=wipeTrail(done);
  phase=ageOf(stroke.at+stroke.points.at(-1)[2]);
  const next=withWipe(stroke),replacing=cfg.wipes?.length===maxWipes;
  if(cfg.freeze!==null)next.freeze=phase;
  commit(next);
  if(replacing)notice('保留最近 '+maxWipes+' 笔，撤销可找回最早的一笔');
  else if(done.samples.at(-1)[2]>maxWipeTime)notice('已将这一笔的书写时长缩到 '+maxWipeTime+' 秒');
 }
 function syncSliders(){
  sliders.forEach((input,i)=>{input.value=cfg[fields[i]];range(input)});
  $('strengthWipe').value=cfg.wipe??preferredWipe;range($('strengthWipe'));
 }
 function open(){
  if(!glass||line||gesture||dialog.open)return;
  old={cfg,phase};
  $('pinSurface').style.setProperty('--sim-ratio',art.width/art.height);
  syncSliders();dialog.showModal();refresh();
 }
 function finish(apply){
  if(!old)return;
  const changes=positions.live(cfg),former=old,time=phase;
  const newLayers=apply?positions.kept().map(wipeLayer):[];
  old=null;
  dialog.close();
  cfg=former.cfg;phase=former.phase;
  positions.close();sim.width=sim.height=1;
  if(newLayers.length){
   // A conversion is one atomic undo step, even if several paths were
   // selected or other cue timings changed in the same dialog.
   cfg=changes;phase=time;remember(cfg);
   const layers=currentLayers().map(l=>l.example?{...l,example:false}:l);
   saveLayers([...layers,...newLayers],newLayers.at(-1).id);
   setTool('move',false);refresh();
   notice('已转为 '+newLayers.length+' 个手绘图层，可拖动或缩放');
  }else if(apply&&JSON.stringify(former.cfg)!==JSON.stringify(changes)){
   phase=time;
   if(!active(changes))leave();
   commit(changes);
  }else refresh();
 }
 fields.forEach((f,i)=>{
  $(f).onclick=()=>activate(f);
  sliders[i].oninput=()=>{
   const n=+sliders[i].value,starting=n&&!cfg[f];
   const next={...cfg,[f]:n};
   if(starting&&f==='breath'&&!breathCue(cfg))next.begin=cfg.freeze===null?phase:ageOf(phase-1.45);
   if(starting&&!active(cfg))next.freeze=null;
   commit(next,{quiet:true});
  };
 });
 function interact(kind){
  if(!glass||line||gesture)return;
  if(tool!=='weather')rememberTool=tool;
  touch=kind;
  setTool('weather',false);
  const box=studio.getBoundingClientRect();
  if(box.top<-12||box.bottom>innerHeight)studio.scrollIntoView({block:'center',behavior:reduced.matches?'instant':'smooth'});
  controls();
  if(!mobileLayout.matches)notice({breath:'点一下画布，在这里哈气',impact:'点一下画布，让雨点落在这里',slide:'点一下画布，让水珠从这里滑落',wipe:'在画布上滑动，擦开雾气'}[touch]);
 }
 $('touchMotion').onclick=()=>{if(tool==='weather'){leave();controls()}else interact(entry())};
 $('wipe').onclick=()=>{
  if(!glass||line||gesture)return;
  if(cfg.wipe||(!cfg.wipes?.length&&tool==='weather'&&touch==='wipe')){
   if(touch==='wipe')leave();
   if(cfg.wipe)commit({...cfg,wipe:0});
   return;
  }
  if(cfg.wipes?.length)commit({...cfg,wipe:preferredWipe,freeze:null});
  interact('wipe');
 };
 $('strengthWipe').oninput=e=>{
  if(cfg.wipes?.length)commit({...cfg,wipe:+e.target.value},{quiet:true});
 };
 for(const el of $('touchChoices').children)el.onclick=()=>{touch=el.dataset.weather;$('notice').hidden=true;syncTool()};
 $('finishTouch').onclick=()=>{leave();controls()};
 $('playMotion').onclick=$('simPlay').onclick=play;
 $('sound').onclick=async()=>{
  if(!glass)return;
  try{
   await ambience.toggle();
   controls();sync();
   if(ambience.enabled()&&!moving())notice(active(cfg)?'环境音已开启，播放时可听到':'环境音已开启，选择一种动态效果试听');
  }catch{notice('此浏览器暂时无法播放声音')}
 };
 $('tuneMotion').onclick=open;
 $('seek').onkeydown=e=>{
  if(e.key===' '){e.preventDefault();play();return}
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  e.preventDefault();
  const delta=(e.key==='ArrowRight'?1:-1)*(e.shiftKey?500:1000/24);
  $('seek').value=Math.round(clamp(phase*1000+delta,0,7999));
  $('seek').dispatchEvent(new Event('input'));
 };
 $('seek').oninput=e=>{
  phase=+e.target.value/1000;
  cfg={...cfg,freeze:phase};controls();display();sync();
 };
 sim.onpointerdown=e=>{
  if(e.button===0&&e.isPrimary)tap(pointer(e,sim.getBoundingClientRect()));
 };
 $('noMotion').onclick=()=>{
  const next={...cfg,impact:0,slide:0,breath:0,freeze:null};
  if(cfg.wipes?.length)next.wipe=0;
  if(cfg.ink==='play')next.ink='muted';
  commit(next);syncSliders();
 };
 $('applyMotion').onclick=()=>finish(true);
 // Native close events can be queued behind a new edit. Restore the prior
 // frame synchronously for Escape and the close button, including on mobile.
 dialog.querySelector('[data-close]').onclick=()=>finish(false);
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
 dialog.addEventListener('close',()=>{if(!dialog.open)finish(false)});
 document.addEventListener('visibilitychange',sync);
 new MutationObserver(sync).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 if(window.IntersectionObserver)new IntersectionObserver(([entry])=>{
  inView=entry.isIntersecting;sync();
 }).observe(studio);
 window.addEventListener('pagehide',()=>{ambience.sync(null,0)});
 window.addEventListener('pageshow',sync);
 function reframe(to){
  if(!cfg.wipes?.length||ratio===to)return;
  cfg={...cfg,wipes:fitWipes(cfg.wipes,ratio,to)};
  pane=null;sync();
 }
 // A draft timeline and the clean viewer borrow the same clock. Neither
 // records edits until the user explicitly commits the draft or a frame.
 function audition(view,next,time,quiet=false){
  if(!stage)home={cfg,phase};
  stage=view;cfg=next||empty();phase=time;
  // Input events can arrive far faster than a display can refresh. Keep
  // all values synchronous but paint at most one timing edit per frame.
  if(quiet){
   if(!draftFrame)draftFrame=requestAnimationFrame(()=>{
    draftFrame=0;
    if(stage===view&&view.dialog.open)display();
   });
  }else{
   cancelAnimationFrame(draftFrame);draftFrame=0;display();
  }
  sync(quiet);
 }
 function leaveStage(layers,freeze=false,resume=false){
  if(!stage||!home)return;
  cancelAnimationFrame(draftFrame);draftFrame=0;
  const now=phase,scene=cfg;
  stage=null;cfg=home.cfg;phase=home.phase;home=null;
  if(layers){
   freehandId=null;cfg=scene;phase=now;remember(cfg);
   saveLayers(layers,selectedId);
  }else if((freeze||resume)&&active(cfg)){
   phase=now;
   if(cfg.freeze!==(freeze?now:null)){
    commit({...cfg,freeze:freeze?now:null},{replace:true});return;
   }
  }
  refresh();
 }
 function rendered(){if(active(cfg)||dialog.open||stage)display()}
 function still(time=phase){
  if(!active(cfg))return art;
  const ctx=surface(art.width,art.height,true);
  ctx.drawImage(art,0,0);frameAt()?.draw(ctx,cfg,time);
  return ctx.canvas;
 }
 return {snapshot:current,restore,validate,loaded,forLayers:(layers,copies)=>reconcile(dropLinks.layout(current(),currentLayers(),layers,ratio,copies),layers),audition,leaveStage,hasEffects:active,active:()=>active(cfg),syncTool,leave,tap,press,drag,endWipe,still,frameAt,reframe,rendered,open,phase:()=>phase};
})();
