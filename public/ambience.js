'use strict';
// Procedural sound effects only. No microphone, media files or remote sources.
// The same 8 s sample buffer drives live playback and video encoding.
const ambience=(()=>{
 const rate=48000;
 let context=null,live=null,on=false,lastKey='',lastPCM=null;
 let wetKey='',wetSound=null,breathSound=null;
 // The instantaneous level follows finger speed, not the point sampling
 // rate. A short contact remains audible on a tap or a slow start.
 let friction=null,contact=null,liveBuffer=null;
 function texture(){
  if(friction)return friction;
  const noise=seeded(38452);
  friction=new Float32Array(4*rate);
  let high=0,mid=0,low=0,base=0,surface=0;
  for(let i=-1024;i<friction.length;i++){
   const w=noise()*2-1;
   high+=.33*(w-high);mid+=.124*(high-mid);
   low+=.045*(mid-low);base+=.016*(low-base);surface+=.006*(w-surface);
   if(i>=0)friction[i]=(.91+2.9*Math.abs(surface))*(.045*(high-mid)+.119*(mid-low)+.258*(low-base));
  }
  return friction;
 }
 function speed(a,b){
  const d=Math.hypot(a[0]-b[0],a[1]-b[1]);
  return Math.sqrt(Math.min(1.6,d/Math.max(1/180,b[2]-a[2])));
 }
 function force(width,level){return (.73+width/310)*level/100}
 function rub(pcm,stroke,index,level){
  const {points,width,at}=stroke,sound=texture();
  const start=Math.round(at*rate),offset=index*63133;
  const frames=Math.round(points.at(-1)[2]*rate),power=force(width,level);
  let volume=0,target=0,next=0;
  for(let i=0;i<frames+9600;i++){
   while(next<points.length&&points[next][2]*rate<=i){
    next++;
    target=next<points.length?speed(points[next-1],points[next]):0;
   }
   const pressure=i<4800?Math.max(target,.51*(1-i/4800)):target;
   volume+=(pressure-volume)*(pressure>volume?.0016:.00047);
   pcm[(start+i)%pcm.length]+=sound[(offset+i)%sound.length]*volume*power;
  }
 }
 function release(){
  if(!contact)return;
  const {node,gain}=contact,t=context.currentTime;
  gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(0,t,.025);
  node.stop(t+.16);contact=null;
 }
 function finger(line,level){
  if(!on||!context||document.hidden)return;
  const t=context.currentTime,list=line.samples;
  if(!contact){
   if(!liveBuffer){
    const sound=texture();
    liveBuffer=context.createBuffer(1,sound.length,rate);liveBuffer.copyToChannel(sound,0);
   }
   const node=context.createBufferSource(),gain=context.createGain();
   node.buffer=liveBuffer;node.loop=true;gain.gain.value=0;
   node.connect(gain).connect(context.destination);node.start();
   contact={node,gain};
  }
  const volume=list.length>1?speed(list.at(-2),list.at(-1)):.51;
  const param=contact.gain.gain;
  param.cancelScheduledValues(t);
  param.setTargetAtTime(volume*.88*force(line.width,level),t,.013);
  // A resting finger produces no continuous sound.
  param.setTargetAtTime(0,t+.042,.038);
 }
 // Drawn marks make a brief, uneven brushing sound. Floating marks have
 // a softer envelope. Start and stop are tied to the authored reveal.
 function brush(pcm,cue,index){
  const {at,kind,duration}=cue,rand=seeded(901+index*313);
  const count=Math.max(4,Math.round(duration*11)),points=[[0,0,0]];
  let x=0;
  for(let i=1;i<=count;i++){
   const f=(i-.5)/count;
   const speed=kind==='bloom'?.48*Math.sin(Math.PI*f)**2:kind==='sweep'?.7+.36*rand():.13+rand()**2*1.42;
   x+=speed*duration/count;
   points.push([x,0,i*duration/count]);
  }
  rub(pcm,{at,points,width:kind==='sweep'?91:42},index+maxWipes,kind==='bloom'?44:68);
 }
 function samples(cfg,layers=currentLayers()){
  const cues=[];
  if(cfg.ink==='play'){
   for(const l of layers){
    if(l.hidden||!l.reveal)continue;
    const {at,duration,kind}=l.reveal;
    cues.push({at,duration,kind});
   }
  }
  const key=JSON.stringify([cfg.impact,cfg.slide,cfg.breath,cfg.begin,cfg.spots,cfg.wipe,cfg.wipe&&cfg.wipes,cues]);
  if(key===lastKey)return lastPCM;
  const n=weatherLoop*rate,rand=seeded(62065);
  const impact=cfg.impact/100,slide=cfg.slide/100,breath=cfg.breath/100;
  const levels=cfg.impact+'-'+cfg.slide;
  const wet=impact*.8+slide*.22;
  const pcm=wetKey===levels?wetSound.slice():new Float32Array(n);
  // Filtered, distant patter. Pre-roll the filters to avoid an onset click.
  if(wet&&wetKey!==levels){
   let soft=0,low=0,high=0;
   for(let i=-960;i<n;i++){
    const white=rand()*2-1;
    high+=.68*(white-high);soft+=.17*(white-soft);low+=.012*(white-low);
    if(i>=0)pcm[i]=wet*(.125*soft+.255*low+.023*(high-soft))*(1+.09*Math.sin(i/n*Math.PI*4));
   }
  }
  // An impact is a short contact sound followed by the damped vibration
  // of the glass. The strongest transients coincide with visible splashes.
  function drop(at,size,level,noise=rand){
   const start=Math.round(at*rate),f=460+noise()*1100+1100*(1-size);
   const steps=Math.round((.041+size*.105)*rate);
   const decay=Math.exp(-6/steps);
   let soft=0,env=level,phase=0,low=0;
   for(let i=0;i<steps;i++){
    soft+=.49*(noise()*2-1-soft);low+=.095*(soft-low);
    phase+=2*Math.PI/rate*f*(1+i/steps*.18);
    const tone=Math.sin(phase)*.087+Math.sin(.19*phase)*.078;
    pcm[(start+i)%n]+=env*(soft+.52*low+tone)*Math.min(1,i/66);
    env*=decay;
   }
  }
  if(wetKey!==levels){
   for(let i=0;i<hitCount(cfg.impact);i++){
    const hit=weatherTable.hits[i],size=hit.r/12;
    drop(hit.start,size,(.031+.158*size)*Math.sqrt(impact));
   }
   for(let i=0;i<runCount(cfg.slide);i++){
    const bead=weatherTable.runs[i];
    drop(bead.start+.25,.86,.118*slide);
    drop(bead.start+bead.life*.67,.42,.037*slide);
   }
   // Hundreds of quieter micro-impacts diffuse into a continuous rain bed.
   // They have independent onset times, so the bed follows no regular beat.
   for(let j=0;j<Math.ceil(850*wet);j++){
    const at=Math.floor(rand()*n),volume=(.019+.043*rand()**3)*wet;
    let hiss=0,decay=1;
    const fall=.988+.009*rand();
    for(let k=0;k<1152;k++){
     hiss+=.48*(rand()*2-1-hiss);
     pcm[(at+k)%n]+=hiss*volume*decay*Math.min(1,k/18);
     decay*=fall;
    }
   }
   wetKey=levels;wetSound=pcm.slice();
  }
  for(const spot of cfg.spots||[])if(!spot.dormant&&cfg[spot.kind])drop(spot.at,1,spot.kind==='impact' ? .238 : .138,seeded(Math.round(spot.x*99122)));
  if(breath){
   const start=Math.round(cfg.begin*rate);
   if(!breathSound){
    const rand=seeded(75412);
    breathSound=new Float32Array(Math.round(2.45*rate));
    let high=0,medium=0,low=0,bass=0;
    // A short, warm exhalation, with a changing noise band and a soft tail.
    for(let i=0;i<2.45*rate;i++){
     const t=i/rate,white=rand()*2-1;
     high+=.29*(white-high);
     medium+=(.135-.035*t)*(high-medium);
     low+=.043*(medium-low);bass+=.014*(low-bass);
     const amp=ease(t/.28)*(1-ease((t-.21)/2.12))*(.93+.069*Math.sin(t*8)+.019*Math.sin(t*31));
     breathSound[i]=amp*((medium-low)*.42+(low-bass)*.64+.031*high);
    }
   }
   for(let i=0;i<breathSound.length;i++)pcm[(start+i)%n]+=breath*breathSound[i];
  }
  if(cfg.wipe||cues.length){
   if(cfg.wipe)cfg.wipes.forEach((stroke,index)=>rub(pcm,stroke,index,cfg.wipe));
   const contacts=Math.min(cues.length,48);
   for(let i=0;i<contacts;i++)brush(pcm,cues[Math.floor(i*cues.length/contacts)],i);
   // Preserve transient detail, even for many overlapping contacts.
   let peak=0;
   for(let i=0;i<pcm.length;i++)peak=Math.max(peak,Math.abs(pcm[i]));
   if(peak>.94)for(let i=0;i<pcm.length;i++)pcm[i]*=.94/peak;
  }
  lastKey=key;lastPCM=pcm;
  return pcm;
 }
 function stop(){
  if(!live)return;
  const {node,gain}=live,t=context.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setTargetAtTime(0,t,.009);
  node.stop(t+.055);
  live=null;
 }
 function sync(cfg,time,layers){
  stop();
  if(!on||!context||!cfg)return;
  const pcm=samples(cfg,layers);
  const buffer=context.createBuffer(1,pcm.length,rate);
  buffer.copyToChannel(pcm,0);
  const node=context.createBufferSource(),gain=context.createGain();
  node.buffer=buffer;node.loop=true;
  gain.gain.value=0;gain.gain.setTargetAtTime(.88,context.currentTime,.018);
  node.connect(gain).connect(context.destination);
  node.start(0,time);live={node,gain};
 }
 async function toggle(){
  if(on){release();stop();on=false;return}
  context??=new (window.AudioContext||window.webkitAudioContext)();
  if(context.state!=='running')await context.resume();
  on=true;
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
 window.addEventListener('pagehide',release);
 return {sync,finger,release,enabled:()=>on,toggle,samples,rate,context:()=>context};
})();
