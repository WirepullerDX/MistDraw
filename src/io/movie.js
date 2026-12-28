'use strict';
const movies=(()=>{
 const dialog=$('movieDialog'),canvas=$('movieCanvas'),state=$('movieState');
 const fps=24,seconds=weatherLoop;
 let task=null,canWebp;
 const supportedRecorder=type=>window.MediaRecorder?.isTypeSupported?.(type);
 function recorderType(audio){
  if(!canvas.captureStream)return '';
  return (audio?['video/mp4;codecs=avc1.420028,mp4a.40.2','video/mp4;codecs=avc1.420028,opus','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/mp4','video/webm']:
   ['video/mp4;codecs=avc1.420028','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']).find(supportedRecorder)||'';
 }
 function menu(){
  const on=motion.active(),audio=ambience.enabled();
  const type=recorderType(audio);
  const native=!!(window.VideoEncoder&&window.VideoFrame&&(!audio||(window.AudioEncoder&&window.AudioData)));
  const video=$('exportMenu').querySelector('[data-format=film]');
  const image=$('exportMenu').querySelector('[data-format=webp]');
  if(on&&canWebp===undefined)canWebp=surface(1,1).canvas.toDataURL('image/webp').startsWith('data:image/webp');
  video.disabled=!on||(!type&&!native);image.disabled=!on||!canWebp;
  $('videoType').textContent=native||type.includes('mp4')?'MP4':type?'WebM':'视频';
  $('videoTip').textContent=!on?'先开启一种动态效果':video.disabled?'浏览器不支持视频，请选动图':audio?'8 秒短片，包含环境音':'8 秒静音，开启环境音可带声音';
  $('webpTip').textContent=!on?'先开启一种动态效果':canWebp?'8 秒无声循环，适合网页分享':'浏览器不支持导出 WebP';
  if(on)$('exportSize').textContent+=' · 图片保存当前帧';
 }
 function progress(label,value){
  $('movieProgress').value=value;
  state.textContent=label+' · '+Math.round(value*100)+'%';
 }
 const aborted=()=>new DOMException('cancelled','AbortError');
 function check(job){
  if(!dialog.open||job.cancelled||task!==job)throw aborted();
 }
 function setup(job,size,rate){
  const {base}=job,scale=size/Math.max(base.width,base.height);
  const w=canvas.width=Math.round(base.width*scale/2)*2;
  const h=canvas.height=Math.round(base.height*scale/2)*2;
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const plate=surface(w,h,true);
  plate.imageSmoothingQuality='high';
  plate.drawImage(base,0,0,w,h);
  job.frame=i=>{
   ctx.drawImage(plate.canvas,0,0);
   job.pane.draw(ctx,job.cfg,ageOf(job.time+i/rate));
  };
  job.frame(0);
  return {width:w,height:h};
 }
 // Compare the two uncompressed frames on 16 px boundaries matching the
 // VP8 macroblock grid. Transparent blocks retain the previous frame. An
 // evaporating cloud or a passing bead writes back the clean background.
 function differences(width,height){
  const ctx=canvas.getContext('2d'),delta=surface(width,height,true);
  const image=delta.createImageData(width,height);
  const out=new Uint32Array(image.data.buffer);
  let previous=null;
  return ()=>{
   const current=new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer);
   if(!previous){previous=current;return canvas}
   out.fill(0);
   for(let y=0;y<height;y+=16){
    const last=Math.min(height,y+16);
    for(let x=0;x<width;x+=16){
     const cols=Math.min(width-x,16);
     let changed=false;
     for(let j=y;j<last&&!changed;j++){
      const start=j*width+x;
      for(let p=start;p<start+cols;p++)if(current[p]!==previous[p]){changed=true;break}
     }
     if(changed)for(let j=y;j<last;j++){
      const start=j*width+x;
      for(let p=start;p<start+cols;p++)out[p]=current[p];
     }
    }
   }
   previous=current;
   delta.putImageData(image,0,0);
   return delta.canvas;
  };
 }
 async function webp(job){
  const rate=20,count=rate*seconds,frames=[];
  const {width,height}=setup(job,768,rate);
  const changed=differences(width,height);
  for(let i=0;i<count;i++){
   check(job);
   if(i)job.frame(i);
   const blob=await encodeCanvas(changed(),'image/webp',.84);
   frames.push(await moviePack.webpFrame(blob,width,height,1000/rate,i>0));
   progress(job.card?'生成卡片动图':'生成循环动图',(i+1)/count);
  }
  return moviePack.webp(frames,width,height);
 }
 function store(info,chunk,meta){
  if(meta?.decoderConfig?.description)info.description=new Uint8Array(meta.decoderConfig.description);
  const sample=new Uint8Array(chunk.byteLength);chunk.copyTo(sample);
  if(info.keys&&chunk.type==='key')info.keys.push(info.samples.length+1);
  if(!info.samples.length&&info.codec)info.delay=Math.max(0,Math.round(-chunk.timestamp*info.rate/1e6));
  info.samples.push(sample);
 }
 async function encodeSound(job){
  if(!job.audio)return null;
  if(!window.AudioEncoder||!window.AudioData)throw new Error('codec');
  const rate=ambience.rate;
  let config;
  for(const codec of ['mp4a.40.2','opus']){
   const option={codec,sampleRate:rate,numberOfChannels:1,bitrate:96000};
   if((await AudioEncoder.isConfigSupported(option)).supported){config=option;break}
  }
  if(!config)throw new Error('codec');
  const step=config.codec==='opus'?960:1024;
  const info={codec:config.codec,rate,step,samples:[]};
  const pcm=ambience.samples(job.cfg),offset=Math.round(job.time*rate);
  let failure;
  const encoder=new AudioEncoder({output:(chunk,meta)=>store(info,chunk,meta),error:e=>failure=e});
  try{
   job.cancelCodec=()=>{if(encoder.state!=='closed')encoder.close()};
   encoder.configure(config);
   for(let i=0;i<pcm.length;i+=step){
    check(job);
    const samples=new Float32Array(step);
    for(let j=0;j<step;j++)samples[j]=pcm[(i+j+offset)%pcm.length];
    const frame=new AudioData({format:'f32',sampleRate:rate,numberOfFrames:step,numberOfChannels:1,
     timestamp:Math.round(i*1e6/rate),data:samples});
    try{encoder.encode(frame)}finally{frame.close()}
    if(encoder.encodeQueueSize>24)await drain(encoder,job);
    if(failure)throw failure;
   }
   await encoder.flush();
   if(info.codec==='opus'&&info.description?.length>=12)info.delay=info.description[10]+info.description[11]*256;
   if(info.samples.length*step<pcm.length)throw new Error('short audio');
   return info;
  }finally{job.cancelCodec=null;if(encoder.state!=='closed')encoder.close()}
 }
 // Yield until native encoders have space. Queueing hundreds of uncompressed
 // frames at once would exhaust memory on phones.
 async function drain(encoder,job){
  const start=performance.now();
  while(encoder.encodeQueueSize>3){
   await new Promise(r=>setTimeout(r,5));check(job);
   if(encoder.state==='closed'||performance.now()-start>9000)throw new Error('codec');
  }
 }
 async function mp4(job){
  if(!window.VideoEncoder||!window.VideoFrame)throw new Error('codec');
  const audio=await encodeSound(job);
  check(job);
  let config;
  for(const [size,codec] of [[1280,'avc1.420028'],[960,'avc1.42001f']]){
   const dims=setup(job,size,fps);
   const option={codec,...dims,framerate:fps,bitrate:size===1280?6400000:4200000,
    latencyMode:'realtime',avc:{format:'avc'}};
   if((await VideoEncoder.isConfigSupported(option)).supported){config=option;break}
  }
  if(!config)throw new Error('codec');
  const video={width:canvas.width,height:canvas.height,rate:fps*1000,step:1000,keys:[],samples:[]};
  let failure;
  const encoder=new VideoEncoder({output:(chunk,meta)=>store(video,chunk,meta),error:e=>failure=e});
  const count=seconds*fps;
  try{
   job.cancelCodec=()=>{if(encoder.state!=='closed')encoder.close()};
   encoder.configure(config);
   for(let i=0;i<count;i++){
    check(job);
    if(i)job.frame(i);
    const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
    try{encoder.encode(frame,{keyFrame:i%(fps*4)===0})}finally{frame.close()}
    progress('生成 MP4'+(audio?' · 含声音':''),(i+1)/count);
    if(encoder.encodeQueueSize>4)await drain(encoder,job);
    else if(i%6===0)await new Promise(r=>setTimeout(r,0));
    if(failure)throw failure;
   }
   await encoder.flush();
   if(video.samples.length!==count||!video.description?.length||video.keys[0]!==1)throw new Error('codec');
   return moviePack.mp4(video,audio,seconds*1000);
  }finally{job.cancelCodec=null;if(encoder.state!=='closed')encoder.close()}
 }
 // Browsers without AVC WebCodecs may still record a canvas. This fallback
 // needs the tab in the foreground. Abort an interrupted recording cleanly.
 async function record(job){
  check(job);
  const mimeType=recorderType(job.audio);
  if(!mimeType)throw new Error('video');
  if(document.hidden)throw new Error('hidden');
  setup(job,864,fps);
  // Request a frame only after drawing both the background and the weather.
  const manual=!!window.CanvasCaptureMediaStreamTrack?.prototype.requestFrame;
  const stream=canvas.captureStream(manual?0:fps),chunks=[];
  const track=stream.getVideoTracks()[0];
  let context,node,recorder,frame,timer;
  try{
   if(job.audio){
    context=ambience.context();
    if(context.state!=='running')await context.resume();
    const pcm=ambience.samples(job.cfg),buffer=context.createBuffer(1,pcm.length,ambience.rate);
    buffer.copyToChannel(pcm,0);
    const destination=context.createMediaStreamDestination();
    node=context.createBufferSource();node.buffer=buffer;node.loop=true;
    node.connect(destination);stream.addTrack(destination.stream.getAudioTracks()[0]);
   }
   check(job);
   recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5300000,audioBitsPerSecond:96000});
   return await new Promise((resolve,reject)=>{
    const stop=()=>{if(recorder.state!=='inactive')recorder.stop()};
    const cancel=()=>{stop();reject(aborted())};
    job.abort=cancel;
    recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
    recorder.onerror=()=>reject(new Error('video'));
    recorder.onstop=()=>{
     if(job.cancelled)return reject(aborted());
     if(!chunks.length)return reject(new Error('video'));
     resolve(new Blob(chunks,{type:recorder.mimeType.split(';')[0]}));
    };
    recorder.start();
    if(node)node.start(0,job.time);
    const start=performance.now();
    let previous=-1;
    const advance=()=>{
     if(job.cancelled||!dialog.open)return cancel();
     if(document.hidden){stop();reject(new Error('hidden'));return}
     const t=(performance.now()-start)/1000;
     const next=Math.floor(t*fps);
     if(t>=seconds){stop();return}
     if(next!==previous){
      job.frame(next);previous=next;
      if(manual)track.requestFrame();
      if(next%3===0)progress('实时录制，请保持页面可见',t/seconds);
     }
     frame=requestAnimationFrame(advance);
    };
    timer=setTimeout(stop,seconds*1000);
    advance();
   });
  }finally{
   job.abort=null;
   cancelAnimationFrame(frame);clearTimeout(timer);
   if(recorder?.state==='recording')recorder.stop();
   stream.getTracks().forEach(track=>track.stop());
   if(node){try{node.stop()}catch{}node.disconnect()}
  }
 }
 async function save(format,card){
  if(task||!motion.active()||!glass||line||gesture)return;
  const editor=glass,scene=historyList[index],picture=format==='webp';
  const job=task={card,time:card?.time??motion.phase(),cfg:motion.snapshot(),audio:!picture&&ambience.enabled(),cancelled:false};
  $('export').disabled=$('exportOptions').disabled=true;
  canvas.width=canvas.height=1;
  $('movieTitle').innerHTML=card?icon('letter')+(card.preview?'准备卡片预览':'导出互动卡片'):icon(picture?'wind':'film')+(picture?'导出循环动图':'导出动态视频');
  progress('准备画面',0);
  dialog.showModal();
  try{
   settle();if(editor.pending)await editor.ready();
   check(job);
   if(scene!==historyList[index]||editor!==glass||editor.pending)throw new Error('changed');
   job.base=art;job.pane=motion.frameAt();
   let output;
   if(picture)output=await webp(job);
   else{
    try{output=await mp4(job)}
    catch(error){
     if(error.name==='AbortError')throw error;
     check(job);output=await record(job);
    }
   }
   check(job);
   if(card)return output;
   const extension=picture?'.webp':output.type.includes('mp4')?'.mp4':'.webm';
   downloadFile(output,'-动态'+extension);
   notice((picture?'循环动图':'动态视频')+'已导出 · 8 秒 · '+(output.size/1048576).toFixed(1)+' MB');
  }catch(error){
   const stopped=job.cancelled||error.name==='AbortError';
   if(card)return stopped?'cancelled':'failed';
   if(!stopped)notice(error.message==='hidden'?'录制中断，请保持页面可见后重试':picture?'此浏览器无法生成 WebP 动图，请尝试动态视频':'导出失败，请尝试关闭声音或导出 WebP 动图');
  }finally{
   task=null;dialog.close();canvas.width=canvas.height=1;
   $('export').disabled=$('exportOptions').disabled=false;
  }
 }
 dialog.addEventListener('close',()=>{
  if(task&&!dialog.open){task.cancelled=true;task.abort?.();task.cancelCodec?.()}
 });
 document.addEventListener('visibilitychange',()=>{
  if(task?.abort&&document.hidden){task.abort();notice('录制中断，请保持页面可见后重试')}
 });
 return {menu,save};
})();
