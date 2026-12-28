'use strict';
// Draft edits never replace stamps or mutate the currently loaded project.
// The preview and the editor share one clock and the same weather renderer.
const presentation=(()=>{
 let view=null,original=null,source=null,layers=null,choice=-1,clock=0,drag=null;
 const shorten=(t)=>Math.min(7.99,t).toFixed(2);
 const editable=l=>l&&!l.hidden&&!l.locked;
 const key=(name)=>$(view.name+name);
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const selected=()=>layers[choice];
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
 const tracks=[['inkAt','at'],['inkLength','duration'],['inkHold','hold']];
 // One local edit can span dozens of input events. Snapshots hold references
 // to the immutable layers, never another copy of the image or preview.
 const past=[],future=[];
 let sliding=null;
 function stepState(){
  return {layers,choice,clock,playing:motion.active()&&motion.snapshot().freeze===null};
 }
 function stepControls(){
  $('cueUndo').disabled=!past.length;
  $('cueRedo').disabled=!future.length;
 }
 function recordStep(before){
  if(!before||!layers||before.layers.every((l,i)=>same(l.reveal,layers[i].reveal)))return;
  past.push(before);
  if(past.length>60)past.shift();
  future.length=0;stepControls();
 }
 function endSlide(cancel=false){
  if(!sliding)return;
  const {before}=sliding;sliding=null;
  if(cancel)replace(before.layers,before.clock,before.playing,false,false);
  else recordStep(before);
 }
 function focusTrack(){
  const list=$('inkTracks'),active=list.querySelector('[aria-pressed=true]');
  if(!active||!list.clientHeight)return;
  if(active.offsetTop<list.scrollTop||active.offsetTop+active.offsetHeight>list.scrollTop+list.clientHeight){
   list.scrollTop=active.offsetTop-40;
  }
 }
 function step(redo){
  if(view?.name!=='ink'||drag)return;
  endSlide();plans(false);
  const target=(redo?future:past).pop();
  if(!target)return;
  (redo?past:future).push(stepState());
  choice=target.choice;
  replace(target.layers,target.clock,target.playing,false,false);
  focusTrack();stepControls();
 }
 function plans(open){
  $('cueMenu').hidden=!open;
  $('cueMore').setAttribute('aria-expanded',String(open));
 }
 function plan(name){
  const next=animateLayers(layers,name);
  if(!$('cueMenu').hidden){plans(false);$('cueMore').focus({preventScroll:true})}
  replace(next,reduced.matches?inkPoster(next):0,!reduced.matches);
 }
 function controls(){
  const cfg=motion.snapshot(),active=motion.active(),play=key('Play');
  const moving=active&&cfg.freeze===null;
  const title=moving?'暂停':'播放';
  if(play.title!==title||!play.dataset.ready){
   play.innerHTML=icon(moving?'pause':'play');play.title=title;
   play.setAttribute('aria-label',title);play.dataset.ready='true';
  }
  play.disabled=key('Restart').disabled=key('Seek').disabled=!active;
  if(view.name==='review'){
   $('reviewPlay').closest('.previewTime').hidden=!active;
   $('stillHint').hidden=active;
  }
  const sound=key('Sound'),on=ambience.enabled(),label=on?'关闭环境音':'开启环境音';
  if(sound.getAttribute('aria-label')!==label){
   sound.innerHTML=icon(on?'loud':'muted');sound.title=label;sound.setAttribute('aria-label',label);pressed(sound,on);
  }
 }
 function draw(pane,cfg,time,playing){
  const canvas=key('Canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  clock=time;
  if(!pane||cfg.ink!=='play')ctx.drawImage(art,0,0,canvas.width,canvas.height);
  if(pane&&motion.hasEffects(cfg))pane.draw(ctx,cfg,time,playing,null,layers);
  const seek=key('Seek');
  seek.value=Math.min(7999,Math.round(time*1000));range(seek);
  seek.setAttribute('aria-valuetext',shorten(time)+' 秒');
  key('Clock').textContent=shorten(time)+' / 8 秒';
  if(view.name==='ink')$('inkTracks').style.setProperty('--clock',time/8*100+'%');
 }
 function show(time,playing,quiet=false){
  const cfg={impact:0,slide:0,breath:0,x:.5,y:.5,begin:0,spots:[],...source,freeze:playing?null:time};
  if(view.name==='ink'){
   const mode=cueState(layers);
   if(mode)cfg.ink=mode;else delete cfg.ink;
  }
  clock=time;motion.audition(view,cfg,time,quiet);controls();
 }
 function toggle(){
  if(!motion.active())return;
  show(clock,motion.snapshot().freeze!==null);
 }
 function finish(action='cancel'){
  if(!view)return;
  const isInk=view.name==='ink',dialog=view.dialog,canvas=key('Canvas');
  const commit=action==='apply'&&isInk;
  const changed=commit&&(layers.some((l,i)=>!same(l.reveal,original[i].reveal))||source?.ink==='muted'&&layers.some(l=>l.reveal&&!l.hidden));
  const keep=action==='keep'||commit&&!changed&&motion.active()&&motion.snapshot().freeze!==null;
  const resume=commit&&!changed&&motion.active()&&motion.snapshot().freeze===null;
  view=drag=null;
  past.length=future.length=0;sliding=null;plans(false);stepControls();
  dialog.close();dialog.classList.remove('quiet');canvas.width=canvas.height=1;
  motion.leaveStage(changed?layers:null,keep,resume);
  $('inkTracks').replaceChildren();$('inkSelect').replaceChildren();
  original=layers=source=null;choice=-1;
  if(keep)notice('已定格在 '+shorten(clock)+' 秒');
 }
 function open(name){
  if(view||!glass||line||gesture||document.querySelector('dialog[open]'))return;
  original=layers=currentLayers();
  if(name==='ink'&&!layers.some(editable)){notice('请先添加或解锁图层');return}
  closeFiles();toggleLayers(false);menu(false);toggleExport(false);settle();
  source=motion.snapshot();
  const dialog=$(name+'Dialog');
  view={name,dialog,draw,get layers(){return layers}};
  const canvas=key('Canvas'),k=name==='review'?1:.5;
  canvas.width=art.width*k;canvas.height=art.height*k;
  canvas.style.aspectRatio=art.width+' / '+art.height;
  dialog.style.setProperty('--scene',art.width/art.height);
  dialog.showModal();
  if(name==='ink'){
   choice=layers.findIndex(l=>editable(l)&&l.id===selectedId);
   if(choice===-1)choice=layers.findIndex(editable);
   const fresh=!layers.some(l=>l.reveal&&!l.hidden);
   if(fresh)layers=animateLayers(layers);
   buildTracks();updateTracks();
   const lockedFrame=!fresh&&source?.ink==='play'&&source.freeze!==null;
   const paused=lockedFrame||reduced.matches;
   show(lockedFrame?source.freeze:paused?inkPoster(layers):0,!paused);
   focusTrack();
  }else show(motion.phase(),source?.freeze===null);
  (key('Seek').disabled?$('reviewStage'):key('Seek')).focus({preventScroll:true});
  if(glass.pending)glass.ready().then(()=>{if(view?.dialog===dialog)motion.rendered()});
 }
 function buildTracks(){
  const list=$('inkTracks'),select=$('inkSelect');
  list.replaceChildren();select.replaceChildren();
  layers.forEach((l,i)=>{
   if(l.hidden)return;
   const name=(i+1)+' · '+layerTitle(l)+(l.locked?'（锁定）':'');
   const option=new Option(name,String(i));option.disabled=l.locked;select.add(option);
   const row=button(list,name,()=>choose(i));row.dataset.index=i;
   row.disabled=l.locked;
   const thumbnail=surface(52,52),s=Math.min(46/l.stamp.width,46/l.stamp.height);
   thumbnail.translate(26,26);thumbnail.scale(s,s);
   thumbnail.drawImage(l.stamp,-l.stamp.width/2,-l.stamp.height/2);
   const title=document.createElement('span');title.textContent=layerTitle(l);
   const bar=document.createElement('div');bar.className='inkLane';
   bar.setAttribute('aria-hidden','true');
   bar.onpointerdown=e=>startDrag(e,i,bar);
   const cue=document.createElement('small');
   row.append(thumbnail.canvas,title,bar,cue);
  });
 }
 function updateTracks(){
  const select=$('inkSelect');
  select.value=String(choice);
  for(const row of $('inkTracks').children){
   const i=+row.dataset.index,l=layers[i],cue=l.reveal;
   if(row.getAttribute('aria-pressed')!==String(i===choice))pressed(row,i===choice);
   if(row.layer===l)continue;
   row.layer=l;
   const line=row.querySelector('.inkLane');
   line.classList.toggle('canDrag',!!cue&&!l.locked);
   line.replaceChildren();
   if(cue){
    const part=(start,length,style)=>{
     const mark=document.createElement('i');mark.className=style;
     mark.style.left=start*12.5+'%';mark.style.width=length*12.5+'%';line.append(mark);
    };
    for(const base of [cue.at,cue.at-8]){
     part(base,cue.duration,'appear');
     part(base+cue.duration,cue.hold,'hold');
     part(base+cue.duration+cue.hold,revealFade,'fade');
    }
   }
   row.querySelector('small').textContent=l.locked?'锁定':cue?shorten(cue.at)+'s':'静止';
  }
  updateFields();
 }
 function updateFields(){
  const cue=selected()?.reveal,off=!cue;
  for(const button of document.querySelectorAll('[data-reveal]'))pressed(button,(cue?.kind||'off')===button.dataset.reveal);
  $('inkFlip').checked=!!cue?.reverse;
  $('inkFlip').disabled=$('inkReplay').disabled=$('inkNow').disabled=off;
  $('inkReset').disabled=!layers.some(l=>editable(l)&&l.reveal);
  $('inkHold').max=Math.round((7-(cue?.duration||2))*100);
  for(const [id,k] of tracks){
   const input=$(id),number=$(id+'Value');
   input.disabled=off;input.value=off?input.min:Math.round(cue[k]*100);range(input);
   number.disabled=off;
   number.value=off?'—':shorten(cue[k]);
   number.title='输入 '+(+input.min/100)+' 到 '+(+input.max/100)+' 秒';
   input.setAttribute('aria-valuetext',off?'—':number.value+' 秒');
  }
  $('inkParams').classList.toggle('muted',off);
  const layer=selected();
  let tip='每 8 秒循环一次，停留结束后雾气逐渐恢复。';
  if(off)tip='该图层始终可见。选一种动效即可开始。';
  else if(cue.kind==='trace')tip=inkFields.get(layer.stamp)?.manual?'沿手绘落笔顺序描画，进入时长决定描画速度。':
   inkRecipes.has(layer.stamp)?'沿图案的原始线条描画，停留后雾气逐渐恢复。':'根据线条形状估算描画顺序，可尝试反向或擦开。';
  if($('inkHelp').textContent!==tip)$('inkHelp').textContent=tip;
 }
 // A horizontal drag edits the onset, never the layer stacking order.
 // Keep the playhead fixed so overlapping bars can be aligned precisely.
 function startDrag(e,i,bar){
  if(drag||!e.isPrimary||e.button!==0||!editable(layers[i])||!layers[i].reveal)return;
  choose(i);
  bar.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,width:bar.clientWidth,at:selected().reveal.at,
   bar,...stepState(),active:false};
  bar.onpointermove=moveDrag;
  bar.onpointercancel=()=>stopDrag(true);
  bar.onlostpointercapture=()=>stopDrag(false);
 }
 function moveDrag(e){
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x;
  if(!drag.active&&Math.abs(dx)<3)return;
  if(!drag.active){
   drag.active=true;
   drag.bar.classList.add('dragging');
   show(drag.clock,false);
  }
  const at=clamp(Math.round((drag.at+8*dx/drag.width)*100)/100,0,7.99);
  if(selected().reveal.at!==at)patch({at});
 }
 function stopDrag(cancel){
  if(!drag)return;
  const prior=drag;drag=null;
  prior.bar.classList.remove('dragging');
  if(prior.active&&view){
   if(cancel)replace(prior.layers,prior.clock,prior.playing,false,false);
   else recordStep(prior);
  }
 }
 function choose(i){
  if(!editable(layers[i]))return;
  choice=i;updateTracks();
 }
 function replace(next,from,playing,quiet=false,track=true){
  const before=track&&!sliding&&!drag?stepState():null;
  layers=next;updateTracks();show(from,playing,quiet);
  recordStep(before);
 }
 function patch(values,review=false){
  const mark=selected();if(!editable(mark))return;
  const prev=mark.reveal,base=prev||{at:.45,duration:2,hold:4,kind:'trace',reverse:false};
  const reveal=values?{...base,...values}:undefined;
  if(reveal)reveal.hold=Math.min(reveal.hold,Math.round((7-reveal.duration)*100)/100);
  const item={...mark,reveal,example:false};
  let time=clock,playing=motion.active()&&motion.snapshot().freeze===null;
  if(review&&reveal){
   playing=!reduced.matches;time=playing?reveal.at:ageOf(reveal.at+reveal.duration);
  }
  replace(layers.map((l,i)=>i===choice?item:l),time,playing,!review);
 }
 $('inkSelect').onchange=e=>choose(+e.target.value);
 $('cueUndo').onclick=()=>step(false);
 $('cueRedo').onclick=()=>step(true);
 $('inkAuto').onclick=()=>plan('forward');
 $('cueMore').onclick=e=>{
  const open=$('cueMenu').hidden;plans(open);
  if(open&&!e.detail)$('cueMenu').firstElementChild.focus();
 };
 for(const item of $('cueMenu').children)item.onclick=()=>plan(item.dataset.plan);
 function outside(e){if(!$('cueMenu').hidden&&!e.target.closest('.cuePlans'))plans(false)}
 $('inkDialog').addEventListener('pointerdown',outside);
 $('inkDialog').addEventListener('focusin',outside);
 $('inkReset').onclick=()=>replace(layers.map(l=>editable(l)&&l.reveal?{...l,reveal:undefined}:l),clock,motion.snapshot()?.freeze===null);
 for(const el of document.querySelectorAll('[data-reveal]'))el.onclick=()=>{
  patch(el.dataset.reveal==='off'?null:{kind:el.dataset.reveal},true);
 };
 $('inkFlip').onchange=e=>patch({reverse:e.target.checked},true);
 for(const [id,k] of tracks){
  const slider=$(id),number=$(id+'Value');
  slider.oninput=()=>{
   if(sliding?.id!==id){
    endSlide();sliding={id,before:stepState()};
   }
   patch({[k]:+slider.value/100});
  };
  slider.onchange=slider.onblur=()=>endSlide();
  slider.onpointercancel=()=>endSlide(true);
  number.onfocus=()=>number.select();
  number.onblur=()=>{
   if(view?.name!=='ink'||!selected()?.reveal)return;
   const old=selected().reveal[k];
   const text=number.value.normalize('NFKC').trim().replace(/[,。]/,'.');
   if(text===shorten(old))return;
   if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)){number.value=shorten(old);return}
   const value=clamp(Math.round(+text*100),+slider.min,+slider.max)/100;
   if(value!==old)patch({[k]:value});else number.value=shorten(old);
  };
  number.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'||e.key==='Enter'){
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape')number.value=shorten(selected().reveal[k]);
    number.blur();
   }else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault();
    const value=clamp(+slider.value+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:1),+slider.min,+slider.max);
    if(value!==+slider.value)patch({[k]:value/100});
    number.select();
   }
  };
 }
 $('inkNow').onclick=()=>patch({at:clock});
 $('inkReplay').onclick=()=>show(selected().reveal.at,true);
 $('inkApply').onclick=()=>finish('apply');
 $('inkMotion').onclick=$('inkFromList').onclick=()=>open('ink');
 $('review').onclick=()=>open('review');
 $('reviewKeep').onclick=()=>finish('keep');
 $('inkSound').onclick=$('reviewSound').onclick=async()=>{
  await $('sound').onclick();
  if(view)controls();
 };
 $('reviewCapture').onclick=()=>exportPicture('png');
 $('reviewFocus').onclick=$('reviewStage').onclick=()=>{
  $('reviewDialog').classList.toggle('quiet');$('reviewStage').focus({preventScroll:true});
 };
 for(const id of ['ink','review']){
  const dialog=$(id+'Dialog'),seek=$(id+'Seek');
  $(id+'Close').onclick=()=>finish();
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish()});
  dialog.onclose=()=>{if(view?.dialog===dialog&&!dialog.open)finish()};
  $(id+'Play').onclick=toggle;
  $(id+'Restart').onclick=()=>show(0,true);
  seek.oninput=e=>show(+e.target.value/1000,false,id==='ink');
  dialog.onkeydown=e=>{
   if(id==='ink'){
    if(e.target.matches('input[type=text]'))return;
    const key=e.key.toLowerCase();
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&(key==='z'||key==='y')){
     e.preventDefault();step(e.shiftKey||key==='y');return;
    }
    if(e.key==='Escape'&&drag){e.preventDefault();stopDrag(true);return}
    if(!$('cueMenu').hidden){
     if(e.key==='Escape'){e.preventDefault();plans(false);$('cueMore').focus();return}
     if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const buttons=[...$('cueMenu').children],pos=buttons.indexOf(e.target);
      buttons[(pos+(e.key==='ArrowDown'?1:buttons.length-1)+buttons.length)%buttons.length].focus();
     }
     return;
    }
   }
   if(e.target.matches('select,input:not(#inkSeek,#reviewSeek)'))return;
   if(e.key==='Enter'&&e.target===$('reviewStage')){e.preventDefault();e.target.click();return}
   if(e.key===' '&&!e.target.closest('button')){e.preventDefault();toggle();return}
   if(!motion.active()||e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
   e.preventDefault();
   const offset=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.5:1/24);
   show(Math.round(clamp(clock+offset,0,7.999)*1000)/1000,false);
  };
 }
 document.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()==='p'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.matches('input,textarea,select')&&!detail.active())open('review');
 });
 return {open};
})();
