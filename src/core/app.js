'use strict';
const $=id=>document.getElementById(id);
const icons={
 rainGlass:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 9q1-2 3-1t3 0m-6 4q1-2 3-1t3 0m2 6c-1.4-1.8.5-3.6 1.4-5.3 1 1.7 2.9 3.5 1.5 5.3a2 2 0 0 1-2.9 0"/>',
 lasso:'<path d="M6 15C.8 12 2 5 10.5 4c10.7-1.5 14.6 8.4 5.5 11.2a14 14 0 0 1-6 .7m-1 2c1 4 9 3 9-.4"/><circle cx="7.5" cy="16" r="2.5"/>',
 magicLine:'<path d="m3 19 11-11 2 2L5 21zm7-7 2 2m6-10v4m-2-2h4M8 3v4M6 5h4m8 9v6m-3-3h6"/>',
 letter:'<rect x="2.5" y="5" width="19" height="14.5" rx="3"/><path d="m3 7 7.3 5.1a3 3 0 0 0 3.4 0L21 7M3.5 18l5.1-5.3m11.9 5.3-5.1-5.3"/>',
 screen:'<rect x="2.5" y="4" width="19" height="16" rx="4"/><path d="m10 9 5 3-5 3Z" fill="currentColor"/>',
 write:'<path d="M13.5 4.3 18.8 9.6m-12.9 7 1-4L16.3 3a1.9 1.9 0 0 1 2.7 0l1.8 1.8a1.9 1.9 0 0 1 0 2.7l-9.6 9.6L7 18.3m-1.1-1.7L3 21l5.3-.6M4 3v5M1.5 5.5h5M17 15v6m-3-3h6"/>',
 restart:'<path d="M4 5v14M20 5 9 12l11 7Z"/>',
 wipe:'<path d="M4 8c.9-3.1 3.2-5 6.5-5 2 0 3.8.8 4.9 2.2M5.2 13.6C4.4 9 7.1 6.5 10 6.5c2.6 0 4.5 1.6 4.5 4.6M8.1 16c-.9-3.2-.8-6.1 1.6-6.1 2.7 0 .6 5.9 4.3 9.1M4 17l1.7 3m5.3 1-1-2m9-12 1.1 3 2.4.9-2.4 1-1.1 3-1-3-2.6-1 2.6-.9Z"/>',
 wind:'<path d="M3 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2.9-3.9M5 16h9a3 3 0 1 1-2.8 4"/>',
 shower:'<path d="M10 12a3 3 0 0 1-6 0c0-1.7 1.9-4.6 3-6.2 1.2 1.8 3 4.6 3 6.2ZM15 2l-2 5m8-1-3 7m-4-2-3 7m8-1-1.4 3.4M6 19l-1 2"/>',
 bead:'<path d="M16.5 16a5.5 5.5 0 1 1-11 0c0-3.5 5.5-11 5.5-11s5.5 7.5 5.5 11ZM9 16q0 1.5 1.5 2M17 2v5m4 2v5M5 3v2"/>',
 play:'<path d="M6.5 4.8q0-1.6 1.5-.8l12 7q1.4 1 0 2L8 20q-1.5.8-1.5-.8Z" fill="currentColor"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="3.6"/>',
 muted:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM16 9l6 6m0-6-6 6"/>',
 loud:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM15 8q4 4 0 8m3-11q7 7 0 14"/>',
 film:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
 tap:'<path d="M5 11a6.5 6.5 0 1 1 12-4M9 15V8a1.7 1.7 0 0 1 3.4 0v4l1.9-.9a2 2 0 0 1 1.4-.1l4 1.6q1.5.7 1.2 2.6l-1.6 6H9L4 16a1.6 1.6 0 0 1 2.1-2.4L9 16"/>',
 type:'<path d="M4 7V4h16v3M12 4v16m-4 0h8"/>',
 group:'<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/>',
 ungroup:'<path d="M15 6V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h2M9 18v2a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1h-2M5 19 19 5"/>',
 pan:'<path d="M6 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5l1-1a1.6 1.6 0 0 1 2.6 1.7L18 19q-1.4 2.4-4 2.4h-4Q7 21.4 6 19L2.4 12a1.6 1.6 0 0 1 2.6-1.6l1 1.6Z"/>',
 crop:'<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
 checkMark:'<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12 3 3 6-6"/>',
 draft:'<path d="M4 10a8.5 8.5 0 1 1 1 7M3 4v6h6m3-3v5l3 2"/>',
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18"/>',
 save:'<path d="M4 21V3h12l4 4v14zM8 3v6h7V3M8 20v-7h8v7"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0m-4 8v2"/>',
 move:'<path d="M3 12h18M12 3v18M6 9l-3 3 3 3m12-6 3 3-3 3M9 6l3-3 3 3m-6 12 3 3 3-3"/>',
 copy:'<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M14 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2"/>',
 rotate:'<path d="M20 11a8 8 0 1 0-2 7M20 5v6h-6"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 eye:'<path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 eyeOff:'<path d="M3 3l18 18M9 5q7-3 13 7l-2 3M5 8l-3 4q5 9 13 7"/>',
 minus:'<path d="M5 12h14"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',
 help:'<circle cx="12" cy="12" r="9.4"/><path d="M9.4 9a2.7 2.7 0 1 1 4.4 2.1Q12 12.2 12 13.5M12 17h.01"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-4"/>',
 ratio:'<rect x="2" y="5" width="20" height="14" rx="2.5"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
 close:'<path d="M6 6l12 12M6 18 18 6"/>',
 pen:'<path d="m4.5 15 11-11a3.2 3.2 0 0 1 4.5 4.5l-11 11L3 21zM14 5.5l4.5 4.5"/>',
 eraser:'<path d="M8.5 20 3 14.5a2 2 0 0 1 0-3L12 2.8a2 2 0 0 1 3 0l5.2 5.3a2 2 0 0 1 0 3L11.5 20zm0 0H21M7.6 7.3l8.2 8.2"/>',
 undo:'<path d="M9 5 3 11l6 6M3 11h11q7 0 7 8"/>',
 redo:'<path d="m15 5 6 6-6 6m6-6H10q-7 0-7 8"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3m4 0-1 14q0 1-1 1H7q-1 0-1-1L5 6m5 4v7m4-7v7"/>',
 scribble:'<path d="M3 15C8 6 17 .5 13 8S4.5 21.5 10 17c4.5-4 9-9 7-4s-3 7 4 1"/>',
 refresh:'<path d="M3 10a9 9 0 0 1 16-4l2 3m0-5v5h-5M21 14a9 9 0 0 1-16 4l-2-3m0 5v-5h5"/>',
 imgPlus:'<rect x="3" y="4" width="17" height="17" rx="3"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="m4 18 5-5 3 3 3-3 5 5"/>',
 image:'<rect x="2.5" y="3.5" width="19" height="17" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="M3.5 18 8 14l3 2.5L16 11l5 5"/>',
 dice:'<rect transform="rotate(24 12 12)" x="4" y="4" width="16" height="16" rx="3.5"/><path d="M10.2 7.6h.01M12 12h.01M13.8 16.4h.01" stroke-width="2.8"/>',
 sliders:'<path d="M3 5h3m5 0h10M3 12h10m5 0h3M3 19h3m5 0h10"/><circle cx="8.5" cy="5" r="2.4"/><circle cx="15.5" cy="12" r="2.4"/><circle cx="8.5" cy="19" r="2.4"/>',
 reset:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/>'
};
function icon(name){return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(el=>{
 const parent=el.parentElement;
 if(parent.title&&!parent.textContent.trim()&&!parent.hasAttribute('aria-label'))parent.setAttribute('aria-label',parent.title);
 el.outerHTML=icon(el.dataset.icon)
});
// Paths share a 600 x 480 coordinate space. Each sub-stroke can have its own width.
const doodles=[
 ['小猫',[
  'M129 192 Q136 147 152 79 Q157 52 175 66 Q213 94 241 122 Q296 110 352 120 Q394 82 433 67 Q446 63 448 85 Q456 142 454 195 C511 286 438 371 303 376 C192 381 96 344 111 246 Q114 217 132 186',
  'M193 237 Q217 193 244 235 M343 233 Q370 188 394 232',
  'M252 274 C255 309 296 298 296 267 C296 297 333 311 342 274',
  ['M65 228 Q103 234 144 249 M49 285 Q92 276 140 275 M83 333 L152 302 M441 248 Q480 232 527 225 M445 274 L543 281 M436 300 L513 331',11],
  ['M506 147 C484 115 474 76 495 74 Q510 72 516 94 C539 54 577 82 549 113 Q536 128 506 147',10]
 ],[[176,351,83],[375,364,99],[455,302,51],[131,304,34],[296,269,42],[506,147,38]]],
 ['爱心',['M290 415 C246 360 77 252 92 134 C105 26 245 24 296 153 C358 5 516 41 508 165 C499 277 368 351 288 416'],[[290,415,63],[121,244,60],[498,209,37]]],
 ['笑脸',['M299 47 C539 30 561 418 313 432 C70 448 16 80 298 47','M225 165 L219 209 M369 160 L364 205 M183 278 C229 368 352 392 415 261'],[[255,428,72],[371,425,46],[219,208,66]]],
 ['小花',['M222 252 C30 305 54 88 220 169 C139 33 346-19 335 134 C451-18 558 175 395 202 C570 258 428 418 339 280 C369 438 142 410 222 252','M277 156 C349 128 375 236 298 253 C231 264 208 180 277 156','M287 365Q305 430 278 465 M296 415 Q358 369 395 387 Q357 437 297 427'],[[128,255,42],[435,336,46],[278,462,44]]],
 ['落泪小鸟',[
  'M148 394 C154 332 210 256 115 218 C133 2 420 -19 445 182 C456 252 457 336 469 431',
  ['M113 217 Q152 207 193 211',12],
  ['M218 133 C201 184 272 196 268 148 Q267 133 263 127',16],
  ['M235 155L240 169',23]
 ],[[238,175,125],[148,394,100],[469,431,121]]],
 ['星星',['M295 38Q312 14 326 60L370 179L505 176Q537 178 509 204L402 291L449 420Q453 446 421 427L302 351L180 426Q142 453 158 409L194 282L80 199Q56 180 91 177L230 174Z'],[[154,422,52],[445,431,73]]],
 ['小兔',['M178 219C41 -6 230 -36 266 182Q298 178 331 184C377 -62 534 12 416 216C555 341 403 434 290 429C102 426 47 323 178 219','M219 279L218 292M364 278L363 292M263 332Q278 348 293 324Q305 349 323 332'],[[227,421,44],[403,408,79]]],
 ['云朵',['M170 318C20 309 65 122 192 154C221 8 403 21 411 155C551 131 566 321 421 318Q285 311 170 318','M202 365L177 416M306 371L271 438M396 367L370 416'],[[251,314,43],[376,315,47],[176,416,30]]],
 ['小鱼',['M422 209 Q488 156 536 137 Q516 230 544 333 Q485 314 424 272 C342 393 149 389 63 249 C144 99 342 81 423 209 M217 138Q264 250 212 354','M147 225L149 229'],[[216,353,71],[322,345,53]]],
 ['月亮',['M356 49 C80 7 35 407 290 431 Q432 451 497 300 C309 396 183 146 356 49','M428 58Q422 132 364 149Q435 156 444 215Q446 161 510 138Q439 120 428 58'],[[221,415,57],[358,426,71]]],
 ['小熊',[
  'M145 180 C46 120 165 -12 237 110 Q305 93 361 111 C415 -11 551 112 454 181 C561 292 464 414 301 407 C120 418 52 288 145 180',
  'M213 221L212 239 M384 216L385 235 M279 265 Q292 256 315 263 L298 278 Z M298 275 C295 313 263 327 248 299 M298 275 C296 314 333 323 347 300',
  ['M167 134 Q160 102 196 121 M404 119 Q430 95 436 131',10]
 ],[[202,393,45],[389,393,72]]],
 ['郁金香',[
  'M306 274 Q136 266 168 52 Q208 58 246 112 Q275 55 310 29 Q351 69 369 119 Q405 66 455 63 C461 222 386 281 306 274',
  'M306 274 Q324 355 293 452 M299 429 Q156 420 111 297 Q236 310 300 426 M307 401 Q380 289 480 295 Q445 388 308 414'
 ],[[183,202,40],[406,237,55],[294,448,48]]],
 ['纸飞机',[
  'M82 179 Q316 120 530 54 L403 350 Q349 294 281 270 L204 365 L192 223 Z',
  ['M193 224 L520 61 L260 248 L282 271 M259 246 L206 361',11],
  ['M163 388 Q149 404 123 410 M85 410 Q51 407 49 380 M57 343 Q71 319 95 314',11]
 ],[[402,347,62],[204,359,43]]],
 ['小太阳',[
  'M301 107 C475 105 481 370 302 373 C122 379 120 111 301 107',
  'M239 223 L240 236 M356 218 L357 232 M261 276 Q298 316 336 274',
  'M301 21 L299 63 M146 89 L176 117 M79 240 L120 239 M140 398 L172 361 M293 420 L292 464 M424 365 L456 398 M478 236 L523 233 M426 114 L457 77'
 ],[[251,365,51],[392,341,42]]],
 ['樱桃',[
  'M205 258 C73 208 61 430 201 420 C308 410 334 213 204 259',
  'M421 234 C304 193 271 389 396 398 C518 407 552 207 420 233',
  'M204 273 Q284 211 321 54 Q351 175 423 253 M321 57 Q197 16 130 138 Q238 166 321 57',
  ['M146 305 Q139 317 141 332 M361 282 Q354 293 353 304',11]
 ],[[204,419,48],[441,390,66]]]
];
const patterns=$('patterns'),backgrounds=$('backgrounds'),art=$('art'),studio=$('studio'),frame=$('frame');
let glass,bg,bgCrop=null,group=0,ratio='4:3',historyList=[],index=-1,tool='pen',line=null,bgIndex=0;
function pressed(el,on){el.setAttribute('aria-pressed',String(on))}
function button(parent,title,fn){
 const el=document.createElement('button');el.title=title;el.setAttribute('aria-label',title);el.onclick=fn;parent.append(el);return el;
}
function update(){
 const selected=selectedLayer(),current=selected?.bundle?null:selected;
 $('undo').disabled=index<1;$('redo').disabled=index>=historyList.length-1;$('clear').disabled=!currentLayers().length;
 $('layerCount').textContent=currentLayers().length;
 if(!$('layersMenu').hidden)listLayers();
 showSelection();
 [...patterns.children].forEach(el=>pressed(el,current?.pattern===+el.dataset.pattern));
 [...backgrounds.children].forEach((el,i)=>pressed(el,i===bgIndex));
 pressed($('openSketch'),!!current?.handDrawn);
 pressed($('openWords'),!!current?.caption);
 pressed($('upload'),bgIndex===-1);pressed($('random'),bgIndex===-2);
 detail.sync();motion.syncTool();
}
const mobileLayout=matchMedia('(max-width:690px)');
function patternButton(container,i,select,label=false){
 const [name,paths]=doodles[i];
 const el=button(container,name,()=>select(i));
 el.dataset.pattern=i;
 const d=paths.slice(0,name==='小猫'?4:paths.length).map(p=>Array.isArray(p)?p[0]:p).join(' ');
 el.innerHTML='<svg viewBox="0 0 600 480" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="31" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
 if(label)el.append(name);
}
function showPatterns(){
 patterns.replaceChildren();
 const start=mobileLayout.matches?0:group*5;
 const end=mobileLayout.matches?doodles.length:Math.min(doodles.length,start+5);
 for(let i=start;i<end;i++)patternButton(patterns,i,addPreset);
}
mobileLayout.addEventListener('change',()=>{if(glass){showPatterns();update()}});
$('browse').onclick=()=>{
 const grid=$('paletteGrid');
 if(!grid.children.length)for(let i=0;i<doodles.length;i++)patternButton(grid,i,chosen=>{
  $('palette').close();group=Math.floor(chosen/5);showPatterns();addPreset(chosen);
 },true);
 $('palette').showModal();
};
for(const el of $('mobilePanels').children)el.onclick=()=>{
 document.querySelector('aside').dataset.pane=el.getAttribute('aria-controls');
 for(const other of $('mobilePanels').children)pressed(other,other===el);
};
function drip(c,x,y,len,width,r){
 c.beginPath();c.moveTo(x,y);let px=x;
 for(let j=0;j<len;j+=2){
  px+=(r()-.5)*1.1;c.lineTo(px,y+j);
 }
 c.lineWidth=width;c.stroke();c.beginPath();c.ellipse(px,y+len,width*.84,width*1.45,0,0,Math.PI*2);c.fill();
}
function drawBase(ctx,base){
 if(!base)return;
 const {width:w,height:h}=ctx.canvas;
 ctx.save();ctx.lineCap=ctx.lineJoin='round';
 const r=seeded(311);
 if(base.pattern!==undefined){
  const [,paths,drips]=doodles[base.pattern], k=Math.min(w/730,h/618);
  ctx.translate(w*.5,h*.467);ctx.scale(k,k);ctx.rotate(-.066);ctx.translate(-300,-240);
  for(const path of paths){
   const [d,width]=Array.isArray(path)?path:[path,16];
   ctx.lineWidth=width;ctx.stroke(new Path2D(d));
  }
  ctx.globalAlpha=.87;
  for(const [x,y,l] of drips)drip(ctx,x,y,l,base.pattern===4?5:2.4+r()*2.3,r);
 }else{
  const {stamp,scale,x,y}=base,k=Math.min(w/stamp.width,h/stamp.height)*scale;
  ctx.translate(w*x,h*y);ctx.scale(k,k);ctx.drawImage(stamp,-stamp.width/2,-stamp.height/2);
 }
 ctx.restore();
}
function segment(ctx,a,b,item){
 const {w,h}=item;
 ctx.globalCompositeOperation=item.tool==='pen'?'source-over':'destination-out';
 ctx.lineCap='round';ctx.lineWidth=item.size*Math.min(item.w,item.h)/1080;
 ctx.beginPath();ctx.moveTo(a[0]*w,a[1]*h);ctx.lineTo(b[0]*w+.01,b[1]*h);ctx.stroke();ctx.globalCompositeOperation='source-over';
}
function finishLine(ctx,item){
 if(item.tool!=='pen'||item.size<12||item.points.length<6)return;
 const [lastX,lastY]=item.points.at(-1),[firstX,firstY]=item.points[0];
 if(Math.hypot(lastX-firstX,lastY-firstY)<.08)return;
 const random=seeded(Math.floor((lastX+lastY)*1e6));
 const width=item.size*Math.min(item.w,item.h)/1080;
 ctx.save();ctx.globalAlpha=.76;
 drip(ctx,lastX*item.w,lastY*item.h,width*(1.1+random()*2.8),width*.16,random);
 ctx.restore();
}
const sceneControls=['fog','blur','rain'];
const ratios=['4:3','1:1','3:4','16:9','9:16'];
const backgroundsById=[];
function sceneAppearance(){
 return {bg,bgIndex,ratio,crop:bgCrop,effects:sceneControls.map(id=>+$(id).value)};
}
function snapshot(layers=currentLayers(),focus=selectedId,copies){
 return {layers,focus,...sceneAppearance(),motion:motion.forLayers(layers,copies),draftKey:historyList[index]?.draftKey};
}
function sameEffects(a,b){
 return a.bg===b.bg&&a.crop===b.crop&&a.effects.every((value,i)=>value===b.effects[i]);
}
// Share the bitmaps in successive undo states. Account for large imported images only once.
function record(state,save=true){
 historyList.splice(++index);historyList.push(state);
 if(save)drafts.changed(state);
 prepareCoverage(state.layers);
 let pixels=0;
 const seen=new Set();
 for(let i=index;i>=0;i--){
  const scene=historyList[i];
  for(const image of [scene.bg,...scene.layers.map(l=>l.stamp)]){
   if(!seen.has(image)){seen.add(image);pixels+=image.width*image.height}
   const cuts=cutMasks.get(image);
   if(cuts&&!seen.has(cuts)){seen.add(cuts);pixels+=cuts.width*cuts.height}
  }
  if(index-i>=60||(index-i>1&&pixels>32000000)){
   historyList.splice(0,i+1);index-=i+1;break;
  }
 }
}
function commit({layers,focus,copies},dirty){
 const previous=currentLayers();
 record({...snapshot(layers,focus,copies),dirty});
 refreshLayers(previous,layers,dirty);
 motion.restore(historyList[index].motion);
}
function restore(state,previous,dirty){
 // History already points at the incoming layers. Until motion.restore()
 // runs, the active drop links still belong to the outgoing scene.
 const old=sceneAppearance();
 freehandId=null;selectedId=state.focus;
 bg=state.bg;bgIndex=state.bgIndex;bgCrop=state.crop||null;ratio=state.ratio;
 sceneControls.forEach((id,i)=>{$(id).value=state.effects[i];range($(id))});
 $('ratio').querySelector('span').textContent=ratio;
 for(const el of $('ratios').children)pressed(el,el.title===ratio);
 if(old.ratio!==ratio){resize();motion.restore(state.motion,!previous);return}
 if(!sameEffects(old,state)){
  const sameMask=previous?.layers===state.layers;
  paint(sameMask);
  if(sameMask)update();else redraw();
 }else{
  settle();
  if(previous)refreshLayers(previous.layers,state.layers,dirty);
  else redraw();
 }
 motion.restore(state.motion,!previous);
}
function undo(delta){
 if(line||gesture||!historyList[index+delta])return;
 const previous=historyList[index];
 index+=delta;
 const next=historyList[index];
 restore(next,previous,(delta<0?previous:next).dirty);
 drafts.changed(next);
}
function recordEffects(){
 if(!glass)return;
 const state=snapshot();
 if(!sameEffects(state,historyList[index]))record(state);
 update();
}
function paint(draw=true,interactive=false){
 cancelAnimationFrame(queuedFrame);queuedFrame=0;
 clearTimeout(renderTimer);renderTimer=null;
 if(glass&&bg)glass.schedule(bg,$('blur').value/100,$('fog').value/100,$('rain').value/100,bgCrop,draw,interactive);
}
function quickPaint(){
 if(!queuedFrame)queuedFrame=requestAnimationFrame(()=>{
  paint(true,true);
  renderTimer=setTimeout(()=>{renderTimer=null;glass.refine()},130);
 });
}
function settle(){
 if(queuedFrame)paint();
 else if(renderTimer){clearTimeout(renderTimer);renderTimer=null;glass.refine()}
}
function layout(){
 const w=studio.clientWidth,h=studio.clientHeight;
 const k=detail.active()?Math.min((w-18)/glass.w,Math.max(100,h-146)/glass.h):Math.min(w/glass.w,h/glass.h);
 frame.style.width=Math.round(glass.w*k)+'px';frame.style.height=Math.round(glass.h*k)+'px';
 frame.classList.toggle('compact',frame.clientWidth<475);
 frame.classList.toggle('narrow',frame.clientWidth<345);
 frame.classList.toggle('tiny',frame.clientWidth<285);
 studio.style.setProperty('--frame-gap',Math.max(0,(h-frame.clientHeight)/2)+'px');
 frame.style.setProperty('--frame-inset',Math.max(0,(w-frame.clientWidth)/2)+'px');
 frame.style.setProperty('--layer-room',Math.max(85,frame.clientHeight-135)+'px');
 studio.classList.toggle("can-stick",h+70<window.innerHeight*.52);
 if(gesture){gesture.width=frame.clientWidth;gesture.height=frame.clientHeight}
 showSelection(gesture?.latest);detail.fitBounds();
}
function resize(){
 freehandId=null;
 studio.style.setProperty('--canvas-height', Math.min(130,ratio.split(':')[1] / ratio.split(':')[0]*100)+'%');
 const [w,h]=ratio.split(':').map(Number),k=1440/Math.max(w,h);
 glass?.release();glass=new EditorGlass(art,w*k,h*k);layout();paint(false);redraw();
}
function pointer(e,rect=art.getBoundingClientRect()){
 return [(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height];
}
function draw(e){
 const activeTool=detail.tool();
 if(activeTool==='pan')return;
 if(activeTool==='weather'){motion.drag(e);return}
 if(activeTool==='move'){transform(e);return}
 const box=art.getBoundingClientRect(),p=pointer(e,box);
 if(e.pointerType==='mouse'){
  const size=+$('size').value*Math.min(box.width,box.height)/1080,origin=frame.getBoundingClientRect();
  Object.assign($('brushCursor').style,{display:'block',left:(e.clientX-origin.left)+'px',top:(e.clientY-origin.top)+'px',width:size+'px',height:size+'px'});art.style.cursor='none';
 }
 if(!line||e.pointerId!==line.id)return;
 const {w,h}=glass,d=line.size;
 // A pen can provide several intermediate samples between browser frames.
 // Keep their curved path and refresh the union of their bounds just once.
 const samples=e.getCoalescedEvents?.();
 let a=line.points.at(-1)||p,x0=a[0],y0=a[1],x1=x0,y1=y0;
 const n=samples?.length||1;
 for(let i=0;i<n;i++){
  const point=samples?.length?pointer(samples[i],box):p;
  segment(line.split?.ink||glass.mask,a,point,line);line.points.push(point);a=point;
  x0=Math.min(x0,point[0]);y0=Math.min(y0,point[1]);
  x1=Math.max(x1,point[0]);y1=Math.max(y1,point[1]);
 }
 const rect=[x0*w-d,y0*h-d,x1*w+d,y1*h+d];
 if(line.split)erasure.composite(line,rect);
 glass.render(rect);
}
art.onpointerdown=e=>{
 const mode=detail.tool();
 if(line||e.button!==0||mode==='pan'||!glass)return;
 if(mode==='weather'){if(e.isPrimary)motion.press(e);return}
 if(mode==='move'){beginTransform(e);return}
 const stroke={tool:mode,size:+$('size').value,id:e.pointerId,pointerType:e.pointerType,w:glass.w,h:glass.h,points:[]};
 if(mode==='eraser'&&!erasure.begin(stroke))return;
 studio.classList.add("drawing");
 art.setPointerCapture(e.pointerId);line=stroke;draw(e)
};
art.onpointermove=draw;
art.onpointerup=e=>{if(line?.tool==='wipe'&&line.id===e.pointerId)motion.drag(e)};
art.onpointercancel=e=>{
 if(line?.id===e.pointerId||gesture?.id===e.pointerId||gesture?.pinch?.id===e.pointerId)cancelInteraction();
};
art.onpointerleave=()=>{$('brushCursor').style.display='none'};
art.onlostpointercapture=e=>{
 if(gesture){endTransform(e);return}
 if(!line||line.id!==e.pointerId)return;
 if(line.tool==='wipe'){motion.endWipe(true);return}
 studio.classList.remove("drawing");
 const finished=line;line=null;storeStroke(finished);
};
$('undo').onclick=()=>undo(-1);$('redo').onclick=()=>undo(1);
$('clear').onclick=()=>{if(!gesture&&!line){freehandId=null;saveLayers([],null)}};
$('next').onclick=()=>{group=(group+1)%Math.ceil(doodles.length/5);showPatterns();update()};
function range(input){
 const min=+input.min||0,max=+input.max||100;
 input.style.setProperty('--v',(input.value-min)/(max-min)*100+'%');
 const output=input.parentElement.querySelector('output');if(output)output.value=input.value+'%';
}
document.querySelectorAll('input[type=range]').forEach(el=>{el.addEventListener('input',()=>range(el));range(el)});
let renderTimer,queuedFrame=0;
for(const id of sceneControls){
 $(id).oninput=quickPaint;
 $(id).onchange=()=>{settle();recordEffects()};
}
$('reset').onclick=()=>{
 for(const id of sceneControls){$(id).value=$(id).defaultValue;range($(id))}
 paint();recordEffects();
};
function menu(show){$('ratios').hidden=!show;$('ratio').setAttribute('aria-expanded',show)}
$('ratio').onclick=()=>menu($('ratios').hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.ratioWrap'))menu(false)});
for(const name of ratios){
 const el=button($('ratios'),name,()=>{
  if(!glass||gesture||line||ratio===name){menu(false);return}
  const layers=fitGroups(name);
  motion.reframe(name);
  ratio=name;$('ratio').querySelector('span').textContent=name;
  [...$('ratios').children].forEach(b=>pressed(b,b===el));menu(false);record(snapshot(layers));resize();
  if(motion.snapshot()!==historyList[index].motion)motion.restore(historyList[index].motion)
 });el.textContent=name;pressed(el,ratio===name)
}
document.onkeydown=e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'){
  if(!$('exportMenu').hidden){toggleExport(false);$('exportOptions').focus();return}
  if(!$('fileMenu').hidden){closeFiles();$('files').focus();return}
  if(gesture||line){cancelInteraction();return}
  if(detail.active()){detail.toggle();return}
  else if(!$('layersMenu').hidden)toggleLayers(false);
  else if(tool==='weather')motion.leave();
  else if(tool==='move'&&!gesture)selectItem(null);
  menu(false);return;
 }
 if(detail.active()){detail.key(e);return}
 const key=e.key.toLowerCase();
 if(key==='f2'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();layerNames.open(true);return}
 if(key==='f'&&!e.ctrlKey&&!e.metaKey){detail.toggle();return}
 if(e.ctrlKey||e.metaKey){
  if(key==='s'){e.preventDefault();saveProject()}
  if(key==='g'&&glass){e.preventDefault();if(e.shiftKey)splitSelected();else if(layerSets().length>1)openGroup()}
  if(key==='z'||key==='y'){e.preventDefault();undo(e.shiftKey||key==='y'?1:-1)}
  if(key==='d'&&tool==='move'&&selectedLayer()){e.preventDefault();duplicateSelected()}
 }else if(['b','e','v'].includes(key)){setTool({b:'pen',e:'eraser',v:'move'}[key])}
 else if(tool==='move'&&selectedLayer()&&!e.target.matches('input,select')){
  if(key==='delete'||key==='backspace'){e.preventDefault();removeSelected()}
  if(key==='r')rotateSelected(e.shiftKey?-15:15);
  if(key==='+'||key==='=')zoomBy(1.15);
  if(key==='-')zoomBy(1/1.15);
  const dir={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[key];
  if(dir){
   e.preventDefault();
   const item=asTarget(selectedLayer()),step=e.shiftKey?10:1;
   editSelected({x:clamp(item.x+step*dir[0]/glass.w,0,1),y:clamp(item.y+step*dir[1]/glass.h,0,1)});
  }
 }
};
$('help').onclick=()=>$('guide').showModal();
document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>el.closest('dialog').close());
let noticeTimer;
function notice(t){
 $('notice').textContent=t;$('notice').hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('notice').hidden=true,2400);
}
function selectBg(image,i){if(!glass||line||gesture||image===bg)return;bg=image;bgIndex=i;bgCrop=null;paint();recordEffects()}
let useTraffic=true;
$('random').onclick=()=>{selectBg(useTraffic?trafficScene():city(),-2);useTraffic=!useTraffic};
$('upload').onclick=()=>$('bgFile').click();
$('import').onclick=()=>$('photoFile').click();
$('repick').onclick=()=>$(traceBase?.intoSheet?'paperFile':'photoFile').click();
function loadImage(url){
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=url})
}
async function init(){
 const [dusk,scenes]=await Promise.all([loadImage('assets/dusk.webp'),loadImage('assets/scenes.webp')]);
 bg=dusk;
 const images=backgroundsById;images.push(dusk);
 for(let i=0;i<4;i++){
  const c=surface(720,539);
  c.drawImage(scenes,i%2*724+2,Math.floor(i/2)*543+2,720,539,0,0,720,539);images.push(c.canvas);
 }
 images.forEach((img,i)=>{
  img.rainy=true;
  const el=button(backgrounds,['暮色街头','霓虹雨夜','雾中森林','落日海面','紫色山城'][i],()=>selectBg(img,i));
  const thumb=surface(170,145);cover(thumb,img);
  el.style.backgroundImage='url('+thumb.canvas.toDataURL('image/jpeg',.92)+')';
 });
 showPatterns();
 // A demo link opens a fresh, unsaved scene. Viewing it never replaces a
 // local draft or writes to the gallery until the viewer actually edits it.
 const demo=new URLSearchParams(location.search).get('demo');
 if(['rain','wipe','ink','bird','umbrella'].includes(demo)){
  const initial={...examples[demo](),draftKey:drafts.key(),blank:true};
  historyList=[initial];index=0;restore(initial);examples.showMotion();
 }else{
  const cat={...preset(0),example:true};selectedId=cat.id;
  historyList=[{...snapshot([cat],cat.id),draftKey:drafts.key(),blank:true}];index=0;
  resize();
  if(demo==='trace')examples.tryTrace();
 }
 new ResizeObserver(layout).observe(studio);
}
window.addEventListener('DOMContentLoaded',()=>init().catch(error=>{console.error(error);notice('画布加载失败，请刷新页面')}),{once:true});
setupTrace();
setupLayers();
