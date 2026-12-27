'use strict';
// Shared by the editor preview and the downloadable, offline viewer. Only a
// flattened print is used. No reference to the project or the photo decoder.
function scratchWindow(canvas,image,finish,progress){
 const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
 const scale=Math.min(1,880/Math.max(width,height));
 const w=canvas.width=Math.round(width*scale),h=canvas.height=Math.round(height*scale);
 const ctx=canvas.getContext('2d');
 const small=Math.min(w,h),sheet=document.createElement('canvas');
 let seed=59127;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 // A fresh layer of condensation hides the writing. Work from a very
 // coarse reduction, so no part of the cover needs the original background.
 sheet.width=w;sheet.height=h;
 const glass=sheet.getContext('2d',{willReadFrequently:true});
 const wash=document.createElement('canvas');
 wash.width=Math.max(5,Math.round(w/small*8));wash.height=Math.max(5,Math.round(h/small*8));
 const tone=wash.getContext('2d');
 tone.imageSmoothingQuality='high';tone.drawImage(image,0,0,wash.width,wash.height);
 glass.drawImage(wash,0,0,w,h);
 const tint=glass.createLinearGradient(0,0,w*.28,h);
 tint.addColorStop(0,'rgba(224,238,255,.74)');tint.addColorStop(.59,'rgba(187,205,223,.55)');tint.addColorStop(1,'rgba(123,149,171,.5)');
 glass.fillStyle=tint;glass.fillRect(0,0,w,h);
 const print=glass.getImageData(0,0,w,h),data=print.data;
 const columns=Float32Array.from({length:w},()=>rand()*3.7-1.85);
 for(let j=0,i=0;j<w*h;j++,i+=4){
  const f=(rand()+rand()-1)*19+columns[j%w];
  data[i]+=f;data[i+1]+=f;data[i+2]+=f;
 }
 glass.putImageData(print,0,0);
 // A bead gets a dark bottom edge, a bright meniscus and a fine wet trail.
 for(let j=0;j<Math.round(w*h/315);j++){
  const x=w*rand(),y=h*rand(),r=(.17+Math.pow(rand(),6)*1.23)*small/236;
  if(r>2&&rand()>.62){
   const reach=r*(3+rand()*27);
   const trail=glass.createLinearGradient(0,y-reach,0,y);
   trail.addColorStop(0,'rgba(38,52,69,0)');trail.addColorStop(1,'rgba(38,52,69,.31)');
   glass.strokeStyle=trail;glass.lineWidth=r*.57;
   glass.beginPath();glass.moveTo(x,y);glass.quadraticCurveTo(x+r*.58,y-reach*.7,x-r*.5,y-reach);glass.stroke();
  }
  glass.globalAlpha=.37+rand()*.49;
  const lens=glass.createRadialGradient(x-.25*r,y-.36*r,0,x,y,r*1.15);
  lens.addColorStop(0,'rgba(255,255,255,.98)');lens.addColorStop(.28,'rgba(250,251,255,.57)');
  lens.addColorStop(.56,'rgba(75,92,112,.1)');lens.addColorStop(.82,'rgba(23,32,48,.71)');lens.addColorStop(1,'rgba(41,61,81,0)');
  glass.fillStyle=lens;glass.beginPath();
  glass.ellipse(x,y,r*1.1,r*(1.25+rand()*.38),rand()*.41,0,2*Math.PI);glass.fill();
 }
 const brush=document.createElement('canvas');brush.width=brush.height=128;
 const pen=brush.getContext('2d'),tip=pen.createRadialGradient(64,64,0,64,64,64);
 tip.addColorStop(0,'#000');tip.addColorStop(.72,'#000');tip.addColorStop(.84,'rgba(0,0,0,.5)');tip.addColorStop(1,'rgba(0,0,0,0)');
 pen.fillStyle=tip;pen.fillRect(0,0,128,128);
 const nx=Math.round(38*w/small),ny=Math.round(38*h/small),cells=new Uint8Array(nx*ny);
 let finger=null,last=null,amount=0,done=false;
 const radius=small*.088;
 function dab(x,y){
  const r=radius*(.954+rand()*.085);
  ctx.drawImage(brush,x-r,y-r,2*r,2*r);
  const a=x/w*nx,b=y/h*ny;
  for(let i=Math.max(0,Math.floor(a-3));i<=Math.min(nx-1,a+3);i++){
   for(let j=Math.max(0,Math.floor(b-3));j<=Math.min(ny-1,b+3);j++){
    const k=j*nx+i;
    if(!cells[k]&&(i-a)**2+(j-b)**2<8.8){cells[k]=1;amount++}
   }
  }
 }
 function move(event){
  if(finger!==event.pointerId||done)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const x=(event.clientX-rect.left)*w/rect.width,y=(event.clientY-rect.top)*h/rect.height;
  if(!last)last=[x,y];
  const dx=x-last[0],dy=y-last[1],n=Math.min(120,Math.max(1,Math.ceil(Math.hypot(dx,dy)/(radius*.24))));
  ctx.globalCompositeOperation='destination-out';
  for(let i=1;i<=n;i++)dab(last[0]+dx*i/n,last[1]+dy*i/n);
  ctx.globalCompositeOperation='source-over';last=[x,y];
  const fraction=Math.min(1,amount/(cells.length*.186));
  progress(fraction);
  if(fraction===1)open();
 }
 function release(){
  if(finger!==null&&canvas.hasPointerCapture(finger))canvas.releasePointerCapture(finger);
  finger=last=null;
 }
 function open(){
  if(done)return;
  done=true;release();progress(1);finish(true);
 }
 function reset(){
  release();done=false;amount=0;cells.fill(0);
  ctx.drawImage(sheet,0,0);progress(0);finish(false);
 }
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||done)return;
  finger=e.pointerId;last=null;canvas.setPointerCapture(finger);move(e);
 };
 canvas.onpointermove=move;
 canvas.onpointerup=e=>{
  if(finger!==e.pointerId)return;
  move(e);
  if(last){
   const [x,y]=last;ctx.globalCompositeOperation='destination-out';
   let u=x+rand()*radius*.48;
   for(let i=0;i<18;i++){
    const r=radius*(.094-.0028*i);
    ctx.drawImage(brush,u-r,y+radius*(.82+i*.064),2*r,2*r);
    u+=radius*(rand()-.51)*.022;
   }
   ctx.globalCompositeOperation='source-over';
  }
  release();
 };
 canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(finger===e.pointerId)release()};
 reset();
 return {reset,open,toggle:()=>done?reset():open(),dispose(){
  release();canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=null;
  canvas.width=canvas.height=sheet.width=sheet.height=1;
 }};
}

// The card renderer uses only local image and audio data. No user text
// enters a script, a style or a URL. An explicit action is needed for sound.
function viewPostcard(){
 const el=id=>document.getElementById(id),image=el('print'),mist=el('veil'),art=el('picture');
 const play=el('motion'),sound=el('listen'),flip=el('flip'),loop=el('loop'),player=el('rain');
 const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
 let running=false,revealed=false,voice=false,started=0,animation,object;
 const clock=()=>performance.now()/1000;
 const audio=()=>{
  const on=voice&&running&&revealed&&!document.hidden;
  sound.textContent=voice?'关闭声音':'开启声音';sound.setAttribute('aria-pressed',String(voice));
  if(!on){player.pause();return}
  player.currentTime=(clock()-started)%8;
  player.play().catch(()=>{
   if(!player.paused||document.hidden||!running)return;
   voice=false;sound.textContent='开启声音';sound.setAttribute('aria-pressed','false');
  });
 };
 function run(on){
  running=!!(on&&loop.dataset.src);loop.hidden=!running;
  if(object){URL.revokeObjectURL(object);object=null}
  if(running){
   if(!animation){
    const binary=atob(loop.dataset.src),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    animation=new Blob([bytes],{type:'image/webp'});
   }
   object=URL.createObjectURL(animation);loop.src=object;started=clock();
  }else loop.removeAttribute('src');
  play.hidden=!revealed||!loop.dataset.src;
  play.textContent=running?'看静帧':'播放动图';
  sound.hidden=!running||!player.hasAttribute('src');audio();
 }
 loop.onerror=()=>{if(!running)return;delete loop.dataset.src;run(false)};
 play.onclick=()=>run(!running);
 sound.onclick=()=>{voice=!voice;audio()};
 document.addEventListener('visibilitychange',audio);
 function reveal(visible){
  revealed=visible;
  art.classList.toggle('open',visible);
  el('message').hidden=!visible;el('hint').hidden=visible;
  flip.textContent=visible?'再擦一次':'直接查看';
  run(visible&&!reduce);
 }
 function start(){
  const card=scratchWindow(mist,image,reveal,value=>el('progress').style.transform='scaleX('+value+')');
  if(window.ResizeObserver)new ResizeObserver(([entry])=>{
   document.body.style.setProperty('--frame-space',Math.max(210,Math.ceil(entry.contentRect.height+108))+'px');
  }).observe(document.querySelector('footer'));
  flip.onclick=card.toggle;
  flip.disabled=false;
  el('glow').style.backgroundImage='url("'+image.src+'")';
 }
 if(image.complete&&image.naturalWidth)start();else image.onload=start;
}
function postcardPage({poster,ratio,message,video,audio}){
 const text=message.trim().replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const css=`
:root{color-scheme:dark;font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;background:#171928;color:#fafaff}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:19px;min-height:100vh;min-height:100dvh;padding:16px 18px;isolation:isolate}
#glow{inset:0;position:fixed;z-index:-1;opacity:.27;background:center/cover;filter:blur(84px) saturate(145%);pointer-events:none}
header,footer,nav,button,#hint{display:flex;align-items:center;justify-content:center}
header{font-weight:550;letter-spacing:.11em;gap:10px;color:#fbfcff}
header svg{width:30px;height:27px;color:#e2e8ff}
#picture{width:min(100%,1320px,calc((100vh - 210px)*var(--ratio)));width:min(100%,1320px,calc((100dvh - var(--frame-space,210px))*var(--ratio)));min-width:min(118px,100%);aspect-ratio:var(--ratio);position:relative;border-radius:22px;overflow:hidden;box-shadow:0 16px 58px #0203173d,0 0 0 1px #ffffff35;background:#5b6274}
#picture img,canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
#veil{cursor:crosshair;touch-action:none;opacity:1}
#picture.open #veil{pointer-events:none;opacity:0;transition:opacity .82s ease-in-out}
footer{flex-direction:column;gap:15px;max-width:min(90vw,560px)}
#message{min-height:24px;font-size:17px;line-height:1.5;letter-spacing:.065em;overflow-wrap:anywhere;text-align:center;white-space:pre-wrap}
#message:empty{display:none}
#hint{gap:10px;letter-spacing:.045em;font-size:14px}
#hint svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
#line{position:absolute;height:3px;left:10%;right:10%;bottom:4%;border-radius:5px;overflow:hidden;background:#ffffff42;pointer-events:none}
.open #line{display:none}
#progress{height:100%;background:white;transform:scaleX(0);transform-origin:left center}
nav{gap:10px}
button{color:#fff;background:#ffffff12;min-height:41px;font:inherit;font-size:14px;padding:0 18px;border-radius:22px;border:1px solid #ffffff42;cursor:pointer;white-space:nowrap}
button:hover,button[aria-pressed=true]{background:#ffffff29}
button:focus-visible{outline:2px solid #fff;outline-offset:3px}
@media(max-width:460px){body{gap:14px;padding-inline:12px}#picture{border-radius:17px}nav{gap:7px}button{font-size:13px;padding:0 13px}#message{font-size:16px}}
@media(max-height:520px) and (min-width:490px){
 body{display:grid;grid-template-columns:min(calc(100% - 208px),calc((100dvh - 24px)*var(--ratio))) 186px;grid-template-rows:1fr auto auto 1fr;gap:0 22px;padding:12px 18px}
 #picture{grid-area:1/1/5/2;min-width:0;width:100%}
 header{grid-area:2/2;margin-bottom:13px}
 footer{grid-area:3/2;gap:12px}
 nav{flex-direction:column;gap:6px}
 button{min-height:34px}
 #message{font-size:14px;line-height:1.4}
}
@media(prefers-reduced-motion:reduce){#picture.open #veil{transition:none}}
`;
 const html=`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data:; base-uri 'none'; form-action 'none'">
<title>雾窗来信 · 雾绘</title>
<link rel="icon" href="data:,">
<style>${css}</style>
</head>
<body style="--ratio:${ratio}">
<div id="glow"></div>
<header>${document.querySelector('.brand svg').outerHTML} 雾窗来信</header>
<main id="picture"><img id="print" alt="雾窗涂鸦" src="${poster}" draggable="false">
<img id="loop" alt="" ${video?'data-src="'+video.split(',')[1]+'"':''} hidden>
<canvas id="veil" aria-label="在此滑动，擦开雾窗"></canvas>
<div id="line" aria-hidden="true"><div id="progress"></div></div></main>
<footer>
<div id="hint">${icon('wipe')}滑动擦开雾气</div>
<div id="message" aria-live="polite" hidden>${text}</div>
<nav><button id="flip" disabled>直接查看</button><button id="motion" hidden>播放动图</button><button id="listen" hidden>开启声音</button></nav>
<audio id="rain" preload="none" loop ${audio?'src="'+audio+'"':''}></audio>
</footer>
<noscript>使用浏览器打开文件可以体验擦雾互动。</noscript>
<scr`+'ipt>'+scratchWindow.toString()+'\n('+viewPostcard.toString()+')();</scr'+'ipt></body></html>';
 return new Blob([html],{type:'text/html;charset=utf-8'});
}

// Store a rendered still for the cover and optionally one baked animation.
// No layer metadata, tracing grids, source bytes or off-canvas pixels.
const postcard=(()=>{
 const dialog=$('cardDialog'),canvas=$('cardPrint'),moving=$('cardMotion'),sound=$('cardSound');
 const preview=$('cardPreview'),save=$('cardSave'),reader=$('letterView');
 let glassCover=null,take=null,previewURL=null;
 function options(){
  sound.disabled=!moving.checked;
  if(!take)return;
  $('cardInfo').textContent=take.canPlay&&moving.checked?(sound.checked?'擦开可看动图，声音需点按开启。':'擦开后播放 8 秒循环动图。'):
   take.active&&!take.canPlay?'当前浏览器可生成带静帧的互动卡片。':'擦开后显示图中这一帧。';
 }
 async function open(){
  if(!glass||gesture||line||document.querySelector('dialog[open]'))return;
  const cfg=motion.snapshot(),active=motion.active(),source=glass;
  const canPlay=active&&!document.querySelector('[data-format=webp]').disabled;
  let time=motion.phase();
  if(active&&cfg.freeze===null){
   if(cfg.ink==='play')time=inkPoster(currentLayers());
   else if(cfg.wipe&&cfg.wipes?.length){
    const main=cfg.wipes.reduce((a,b)=>a.points.at(-1)[2]>=b.points.at(-1)[2]?a:b);
    time=ageOf(main.at+main.points.at(-1)[2]+.16);
   }
  }
  const job=take={time,active,canPlay,owner:historyList[index],ratio:art.width/art.height};
  preview.disabled=save.disabled=$('cardFlip').disabled=true;
  $('cardAction').textContent='正在准备画面…';
  $('cardArt').style.setProperty('--ratio',job.ratio);
  moving.checked=canPlay;sound.checked=canPlay&&ambience.enabled();$('cardChoices').hidden=!canPlay;
  $('cardMessage').value='';options();dialog.showModal();
  try{
   settle();if(glass.pending)await glass.ready();
   if(!dialog.open||take!==job||glass!==source||historyList[index]!==job.owner)return;
   const poster=motion.still(time);
   canvas.width=poster.width;canvas.height=poster.height;
   canvas.getContext('2d').drawImage(poster,0,0);
   glassCover=scratchWindow($('cardCover'),canvas,visible=>{
    $('cardArt').classList.toggle('open',visible);
    $('cardFlip').textContent=visible?'再擦一次':'直接查看';
    $('cardAction').textContent=visible?'已揭晓 · 静帧预览':'滑动试擦封面';
   },v=>$('cardMeter').firstElementChild.style.transform='scaleX('+v+')');
   preview.disabled=save.disabled=$('cardFlip').disabled=false;
  }catch{dialog.close();notice('无法准备卡片，请重新打开')}
 }
 function wav(time){
  const pcm=ambience.samples(motion.snapshot()),offset=Math.round(time*ambience.rate);
  const n=pcm.length/2,hz=ambience.rate/2;
  const bytes=new DataView(new ArrayBuffer(44+2*n));
  const text=(p,str)=>{for(let i=0;i<str.length;i++)bytes.setUint8(p+i,str.charCodeAt(i))};
  const short=(p,value)=>bytes.setInt16(p,value,true);
  const long=(p,value)=>bytes.setUint32(p,value,true);
  text(0,'RIFF');long(4,36+2*n);text(8,'WAVEfmt ');long(16,16);
  short(20,1);short(22,1);long(24,hz);long(28,hz*2);short(32,2);short(34,16);text(36,'data');long(40,n*2);
  for(let i=0;i<n;i++){
   const a=(offset+2*i)%pcm.length;
   const v=(pcm[a]+pcm[(a+1)%pcm.length])*.5;
   short(44+2*i,Math.round(32767*clamp(v,-1,1)));
  }
  return new Blob([bytes],{type:'audio/wav'});
 }
 async function packageFile(settings,animation){
  const {poster,ratio,message,time,withSound}=settings;
  const video=animation?await asURL(animation):null;
  const audio=animation&&withSound?await asURL(wav(time)):null;
  return postcardPage({poster,ratio,message,video,audio});
 }
 function download(file){
  downloadFile(file,'-雾窗来信.html');
  notice('互动卡片已导出 · '+(file.size/1048576).toFixed(1)+' MB');
 }
 $('cardFlip').onclick=()=>glassCover?.toggle();
 moving.onchange=sound.onchange=options;
 function leaveReader(){
  $('letterFrame').replaceChildren();
  if(previewURL)URL.revokeObjectURL(previewURL);
  previewURL=null;
 }
 function inspect(page){
  // Run the exact downloaded file in a separate, unprivileged document.
  // Removing the frame immediately stops the reader's audio and animation.
  leaveReader();
  const frame=document.createElement('iframe');
  frame.title='收件人看到的雾窗来信';
  frame.setAttribute('sandbox','allow-scripts');
  frame.referrerPolicy='no-referrer';
  frame.src=previewURL=URL.createObjectURL(page);
  $('letterSize').textContent=(page.size/1048576).toFixed(1)+' MB';
  $('letterFrame').replaceChildren(frame);
  reader.showModal();
 }
 reader.onclose=()=>{if(!reader.open)leaveReader()};
 $('letterSave').onclick=()=>{
  if(!take?.page)return;
  download(take.page);reader.close();dialog.close();
 };
 async function deliver(inspectFirst){
  if(!take||!glassCover||save.disabled||reader.open)return;
  const job=take,valid=()=>take===job&&dialog.open&&job.owner===historyList[index];
  save.disabled=preview.disabled=true;
  try{
   const video=job.canPlay&&moving.checked,withSound=video&&sound.checked;
   const message=$('cardMessage').value;
   const key=JSON.stringify([message,video,withSound]);
   if(!job.poster)job.poster=await asURL(await encodeCanvas(canvas,'image/jpeg',.955));
   if(!valid())return;
   // Keep a single baked loop only while this composer is open. Editing
   // the message or choosing a sound track never needs a second encode.
   if(video&&!job.loop){
    const result=await movies.save('webp',{time:job.time,preview:inspectFirst});
    if(!valid())return;
    if(!(result instanceof Blob)){
     $('cardInfo').textContent=result==='cancelled'?'已取消导出，留言和设置已保留。':'动图导出失败，可取消动图再试。';
     return;
    }
    job.loop=result;
   }
   if(job.key!==key){
    const settings={time:job.time,ratio:job.ratio,message,poster:job.poster,withSound};
    job.page=await packageFile(settings,video?job.loop:null);
    job.key=key;
   }
   if(!valid())return;
   if(inspectFirst){options();inspect(job.page)}
   else{download(job.page);dialog.close()}
  }catch{
   if(take===job)$('cardInfo').textContent='生成失败，已保留留言，请重试。';
  }finally{if(take===job)save.disabled=preview.disabled=false}
 }
 save.onclick=()=>deliver(false);
 preview.onclick=()=>deliver(true);
 dialog.onclose=()=>{
  if(dialog.open)return;
  if(reader.open)reader.close();
  leaveReader();glassCover?.dispose();take=glassCover=null;
  canvas.width=canvas.height=1;$('cardMessage').value='';
 };
 return {open};
})();
