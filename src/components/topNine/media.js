import {captionPlacement} from './captionPosition';
import collageLayout from './collageLayout.js';
import {sanitizeSvg} from "./svgImport";
import { cropRect, safeMedia } from './core';
export function loadMedia(src,video=false) {
 return new Promise((resolve,reject)=>{
  const el=video?document.createElement('video'):new Image();el.crossOrigin='anonymous';
  let done=false;const finish=(error)=>{if(done)return;done=true;clearTimeout(timer);el.onload=null;el.onerror=null;el.onloadeddata=null;el.onseeked=null;
   if(error){if(video){el.pause();el.removeAttribute('src');el.load();}reject(error);}else resolve(el);};
  const timer=setTimeout(()=>finish(new Error('MEDIA_TIMEOUT')),15000);
  el.onerror=()=>finish(new Error('MEDIA_ERROR'));
  if(video){el.muted=true;el.playsInline=true;el.preload='auto';el.onloadeddata=()=>{el.pause();finish();};}else el.onload=()=>finish();
  el.src=src;
 });
}
export const isVideo=src=>/\.(mp4|webm|mov)(?:[?#]|$)/i.test(src);
export async function mediaFrame(src, preview) {
 const reusable = preview && preview.src === src && preview.complete && preview.naturalWidth &&
   (preview.crossOrigin === 'anonymous' || src.startsWith('data:') || preview.src.startsWith(window.location.origin + '/'));
 const el = reusable ? preview : await loadMedia(src,isVideo(src));
 try {
  const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight;
  if(!w||!h)throw new Error('MEDIA_ERROR');
  const scale=Math.min(1,1200/Math.max(w,h));const canvas=document.createElement('canvas');canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(el,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.9);
 }catch(error){
  if (reusable && error.name === 'SecurityError') return mediaFrame(src);
  throw error;
 }finally{if(el.tagName==='VIDEO'){el.pause();el.removeAttribute('src');el.load();}}
}
export async function importFile(file) {
 if(!/\.(jpe?g|png|webp|avif|gif|mp4|svg)$/i.test(file.name)||file.size>20*1024*1024)throw new Error('FILE_TYPE_SIZE');
 const input=/\.svg$/i.test(file.name)?new Blob([sanitizeSvg(await file.text())],{type:'image/svg+xml'}):file;
 const src=URL.createObjectURL(input);
 try {const frame=await mediaFrame(src+( /\.mp4$/i.test(file.name)?'#.mp4':''));return {id:'upload-'+crypto.randomUUID(),src:frame,name:file.name.replace(/\.[^.]+$/,'').slice(0,150),zoom:1,x:50,y:50};}
 finally{URL.revokeObjectURL(src);}
}
const fit=(ctx,text,max)=>{let chars=Array.from(text);while(chars.length&&ctx.measureText(chars.join('')).width>max)chars.pop();return chars.join('');};
async function exportCardPNG(slots,title,names,frameCache,showRanks) {
 const canvas=document.createElement('canvas');
 const padding=40, gap=20, photoSize=336, radius=18;
 const top=title?100:30, captionHeight=names?49:0, rowGap=16;
 const rowHeight=photoSize+captionHeight;
 const footerTop=top+3*rowHeight+2*rowGap+10;
 canvas.width=padding*2+photoSize*3+gap*2;
 canvas.height=footerTop+54;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('CANVAS');

 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillStyle='#28203a';
 ctx.font='bold 42px sans-serif';
 if(title)ctx.fillText(fit(ctx,title,canvas.width-2*padding),canvas.width/2,48);

 for(const [index,candidate] of slots.entries()){
  const x=padding+index%3*(photoSize+gap), y=top+Math.floor(index/3)*(rowHeight+rowGap);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x+radius,y);
  ctx.arcTo(x+photoSize,y,x+photoSize,y+photoSize,radius);
  ctx.arcTo(x+photoSize,y+photoSize,x,y+photoSize,radius);
  ctx.arcTo(x,y+photoSize,x,y,radius);
  ctx.arcTo(x,y,x+photoSize,y,radius);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle='#f2eafa';
  ctx.fillRect(x,y,photoSize,photoSize);
  if(candidate){
   const src=frameCache[candidate.src]||safeMedia(candidate.src);
   if(!src)throw new Error('MEDIA_ERROR');
   const img=await loadMedia(isVideo(src)?await mediaFrame(src):src);
   const crop=cropRect(img.naturalWidth,img.naturalHeight,candidate.zoom,candidate.x,candidate.y);
   ctx.drawImage(img,...crop,x,y,photoSize,photoSize);
  }
  ctx.restore();

  if(showRanks&&candidate){
   ctx.fillStyle='#28203a';
   ctx.beginPath();
   ctx.arc(x+33,y+33,22,0,2*Math.PI);
   ctx.fill();
   ctx.fillStyle='#fff';
   ctx.font='bold 26px sans-serif';
   ctx.fillText(String(index+1),x+33,y+33);
  }
  if(names&&candidate){
   ctx.fillStyle='#28203a';
   ctx.font='bold 27px sans-serif';
   ctx.fillText(fit(ctx,candidate.name,photoSize-12),x+photoSize/2,y+photoSize+captionHeight/2);
  }
 }
 ctx.fillStyle='#5c229f';
 ctx.font='bold 27px sans-serif';
 ctx.fillText('OnePickGame.com',canvas.width/2,footerTop+26);
 return canvasPNG(canvas);
}

const canvasPNG=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('EXPORT_FAILED')),'image/png'));

export async function exportPNG(slots,title,names,frameCache={},design='classic',showRanks=false) {
 if(slots.length!==9||!slots.some(Boolean))throw new Error('NINE_REQUIRED');
 if(design==='cards')return exportCardPNG(slots,title,names,frameCache,showRanks);
 const canvas=document.createElement('canvas'),size=1056,pad=36,top=title?94:32;
 const footerTop=top+size+6,footerHeight=50;
 canvas.width=1128;canvas.height=footerTop+footerHeight;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('CANVAS');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.textAlign='center';ctx.fillStyle='#211638';ctx.font='bold 37px sans-serif';
 if(title)ctx.fillText(fit(ctx,title,1056),564,53);
 for(let i=0;i<9;i++) {
  const tile=collageLayout.layouts[i],scale=size/100;
  const x=pad+tile.x*scale,y=top+tile.y*scale,w=tile.width*scale,h=tile.height*scale;
  ctx.save();ctx.beginPath();
  tile.points.forEach(([px,py],index)=>ctx[index?'lineTo':'moveTo'](pad+px*scale,top+py*scale));
  ctx.closePath();ctx.clip();ctx.fillStyle='#eee8f6';ctx.fillRect(x,y,w,h);
  if(slots[i]) {
   const c=slots[i],src=frameCache[c.src]||safeMedia(c.src);if(!src)throw new Error('MEDIA_ERROR');
   const frame=isVideo(src)?await mediaFrame(src):src;
   const img=await loadMedia(frame);
   ctx.drawImage(img,...collageLayout.cropForSlot(img.naturalWidth,img.naturalHeight,i,c.zoom,c.x,c.y),x,y,w,h);
   if(names){
    const label=captionPlacement(i,c.labelPosition,18/h*100);
    const cx=x+w*label.x/100,cy=y+h*label.y/100,maxWidth=w*label.width/100;
    ctx.font='bold 24px sans-serif';
    const textWidth=ctx.measureText(c.name).width;
    const name=textWidth<=maxWidth-16?c.name:fit(ctx,c.name,maxWidth-16-ctx.measureText('…').width)+'…';
    const labelWidth=Math.min(maxWidth,ctx.measureText(name).width+16);
    ctx.fillStyle='rgba(18,14,26,.72)';ctx.fillRect(cx-labelWidth/2,cy-18,labelWidth,36);
    ctx.fillStyle='#fff';ctx.fillText(name,cx,cy+8);
   }
  }

  ctx.restore();
 }
 ctx.beginPath();
 collageLayout.edges.forEach(([from,to])=>{
  ctx.moveTo(pad+from[0]*size/100,top+from[1]*size/100);
  ctx.lineTo(pad+to[0]*size/100,top+to[1]*size/100);
 });
 ctx.strokeStyle=collageLayout.boundaryColor;ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke();
 ctx.fillStyle='#f2eaff';ctx.fillRect(0,footerTop,canvas.width,footerHeight);ctx.fillStyle='#5c229f';ctx.font='bold 34px sans-serif';ctx.textBaseline='middle';ctx.fillText('OnePickGame.com',564,footerTop+footerHeight/2);
 return canvasPNG(canvas);
}
export function downloadBlob(blob) {const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='onepickgame-my-top-9.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
