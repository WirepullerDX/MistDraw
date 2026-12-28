'use strict';
// Small containers for the browser's native encoders. All media is generated
// locally. The video is constant-rate baseline AVC, with no frame reordering.
const moviePack=(()=>{
 const tag=s=>Uint8Array.from(s,ch=>ch.charCodeAt(0));
 const u16=n=>Uint8Array.of(n>>>8,n);
 const u32=n=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n);
 const le24=n=>Uint8Array.of(n,n>>>8,n>>>16);
 const le32=n=>Uint8Array.of(n,n>>>8,n>>>16,n>>>24);
 const zero=n=>new Uint8Array(n);
 const concat=(...parts)=>{
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let offset=0;
  for(const p of parts){out.set(p,offset);offset+=p.length}
  return out;
 };
 const size=p=>p.byteLength??p.size;
 const sum=parts=>parts.reduce((n,p)=>n+size(p),0);
 // WebP frame chunks can include extended headers or color profiles. Only
 // image chunks belong inside an ANMF. An opaque first frame resets the
 // canvas on every loop, subsequent frames update only changed blocks.
 const riff=(name,...content)=>{
  const n=sum(content);
  return new Blob([tag(name),le32(n),...content,zero(n%2)]);
 };
 async function webpFrame(blob,w,h,ms,delta=false){
  if(blob.type!=='image/webp')throw new Error('webp');
  const bytes=new Uint8Array(await blob.arrayBuffer()),chunks=[];
  const view=new DataView(bytes.buffer);
  for(let i=12;i+8<=bytes.length;){
   const id=String.fromCharCode(...bytes.subarray(i,i+4)),length=view.getUint32(i+4,true);
   const next=i+8+length+(length%2);
   if(next>bytes.length)throw new Error('webp');
   if(['VP8 ','VP8L','ALPH'].includes(id))chunks.push(bytes.subarray(i,next));
   i=next;
  }
  if(!chunks.length)throw new Error('webp');
  return riff('ANMF',zero(6),le24(w-1),le24(h-1),le24(ms),Uint8Array.of(delta?0:2),...chunks);
 }
 function webp(frames,w,h){
  const header=riff('VP8X',Uint8Array.of(0x12,0,0,0),le24(w-1),le24(h-1));
  const animation=riff('ANIM',zero(6));
  const parts=[tag('WEBP'),header,animation,...frames];
  return new Blob([tag('RIFF'),le32(sum(parts)),...parts],{type:'image/webp'});
 }
 const box=(name,...parts)=>concat(u32(8+sum(parts)),tag(name),...parts);
 const full=(name,flags,...parts)=>box(name,u32(flags),...parts);
 const unity=concat(u32(0x10000),zero(12),u32(0x10000),zero(12),u32(0x40000000));
 function visual(v){
  return box('avc1',zero(6),u16(1),zero(16),u16(v.width),u16(v.height),u32(0x480000),u32(0x480000),
   zero(4),u16(1),zero(32),u16(24),u16(65535),box('avcC',v.description));
 }
 function sound(a){
  const common=concat(zero(6),u16(1),zero(8),u16(1),u16(16),zero(4),u32(a.rate*65536));
  if(a.codec==='opus'){
   const ops=box('dOps',Uint8Array.of(0,1),u16(a.delay),u32(a.rate),zero(3));
   return box('Opus',common,ops);
  }
  // AAC-LC, mono, 48 kHz. ES descriptors here are all below 128 bytes.
  const desc=(id,...p)=>concat(Uint8Array.of(id,sum(p)),...p);
  const asc=a.description?.length?a.description:Uint8Array.of(0x11,0x88);
  const decoder=desc(4,Uint8Array.of(0x40,0x15,0,0x18,0),u32(128000),u32(96000),desc(5,asc));
  return box('mp4a',common,full('esds',0,desc(3,u16(2),zero(1),decoder,desc(6,Uint8Array.of(2)))));
 }
 function track(info,offset,duration,video){
  const {samples,rate,step,delay=0}=info,n=samples.length;
  const tkhd=full('tkhd',7,zero(8),u32(video?1:2),zero(4),u32(duration),zero(12),
   u16(video?0:256),zero(2),unity,u32((info.width||0)*65536),u32((info.height||0)*65536));
  const edit=box('edts',full('elst',0,u32(1),u32(duration),u32(delay),u32(0x10000)));
  const mdhd=full('mdhd',0,zero(8),u32(rate),u32(step*n),u16(0x55c4),zero(2));
  const hdlr=full('hdlr',0,zero(4),tag(video?'vide':'soun'),zero(12),tag('MistDraw'),zero(1));
  const specific=video?full('vmhd',1,zero(8)):full('smhd',0,zero(4));
  const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
  const stsd=full('stsd',0,u32(1),video?visual(info):sound(info));
  const stts=full('stts',0,u32(1),u32(n),u32(step));
  const stss=video?full('stss',0,u32(info.keys.length),...info.keys.map(u32)):zero(0);
  const stsc=full('stsc',0,u32(1),u32(1),u32(n),u32(1));
  const stsz=full('stsz',0,u32(0),u32(n),...samples.map(s=>u32(size(s))));
  const stco=full('stco',0,u32(1),u32(offset));
  const stbl=box('stbl',stsd,stts,stss,stsc,stsz,stco);
  return box('trak',tkhd,edit,box('mdia',mdhd,hdlr,box('minf',specific,dinf,stbl)));
 }
 function mp4(video,audio,duration){
  const ftyp=box('ftyp',tag('isom'),u32(512),tag('isomiso2avc1mp41'));
  const mvhd=full('mvhd',0,zero(8),u32(1000),u32(duration),u32(0x10000),u16(256),zero(10),unity,zero(24),u32(audio?3:2));
  const videoSize=sum(video.samples),soundSamples=audio?.samples||[];
  const header=offset=>box('moov',mvhd,track(video,offset,duration,true),audio?track(audio,offset+videoSize,duration,false):zero(0));
  const moov=header(ftyp.length+header(0).length+8);
  return new Blob([ftyp,moov,u32(8+videoSize+sum(soundSamples)),tag('mdat'),...video.samples,...soundSamples],{type:'video/mp4'});
 }
 return {mp4,webp,webpFrame};
})();
