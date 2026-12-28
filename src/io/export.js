'use strict';
function toggleExport(open){
 const list=$('exportMenu');
 $('exportOptions').setAttribute('aria-expanded',open);
 list.hidden=!open;
 if(!open)return;
 closeFiles();menu(false);toggleLayers(false);
 $('exportSize').textContent=art.width+' × '+art.height+' px';
 movies.menu();
 list.querySelector('[data-format=mask]').disabled=!currentLayers().some(layer=>!layer.hidden);
}
async function exportPicture(format='png'){
 toggleExport(false);
 const button=$('export'),options=$('exportOptions');
 if(!glass||gesture||line||button.disabled)return;
 if(format==='card'){postcard.open();return}
 if(format==='film'||format==='webp'){movies.save(format);return}
 const scene=historyList[index],editor=glass,phase=motion.phase();
 const mask=format==='mask',jpg=format==='jpeg';
 button.disabled=options.disabled=true;
 button.setAttribute('aria-busy','true');$('exportLabel').textContent='正在导出';
 try{
  if(!mask){
   settle();
   if(editor.pending)await editor.ready();
  }
  // A pointer stroke or a new edit while the worker finishes must not result
  // in a half-drawn export. The canvas snapshot is taken before encoding.
  if(scene!==historyList[index]||glass!==editor||line||gesture||(!mask&&editor.pending)){
   notice('画面已更改，请再点一次导出');return;
  }
  const canvas=mask?editor.mask.canvas:motion.still(phase);
  const blob=await encodeCanvas(canvas,jpg?'image/jpeg':'image/png',.92);
  if(!blob)throw new Error('Image encoding failed');
  downloadFile(blob,mask?'-线稿.png':blob.type==='image/jpeg'?'.jpg':'.png');
 }catch{notice('导出失败，请重试')}
 finally{
  button.disabled=options.disabled=false;button.removeAttribute('aria-busy');$('exportLabel').textContent='导出图片';
 }
}
$('export').onclick=()=>exportPicture();
$('exportOptions').onclick=()=>toggleExport($('exportMenu').hidden);
for(const el of $('exportMenu').querySelectorAll('button'))el.onclick=()=>exportPicture(el.dataset.format);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.exportWrap'))toggleExport(false)});
document.addEventListener('focusin',e=>{if(!e.target.closest('.exportWrap'))toggleExport(false)});
