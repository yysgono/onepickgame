import {supabase} from '../../utils/supabaseClient';
import {isShareable} from './core';
import {loadMedia} from './media';
export const MEMBER_IMAGE_MAX=512*1024;
// Remember upload URLs, never full photo strings, across saves in the same session.
const uploaded = new Map();
async function uploadKey(userId, src) {
 if (!globalThis.crypto?.subtle) return null;
 const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src));
 return userId + ':' + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export async function compressMemberImage(src){
 if(!/^data:image\/(jpeg|png|webp);base64,/i.test(src))throw Error('LOCAL_IMAGE_INVALID');
 return compressImage(src);
}
async function compressImage(src){
 const image=await loadMedia(src);const canvas=document.createElement('canvas');
 for(const side of [1024,768,512,320]){const scale=Math.min(1,side/Math.max(image.naturalWidth,image.naturalHeight));canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
 for(const quality of [.82,.65,.45]){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));if(blob&&blob.size<=MEMBER_IMAGE_MAX)return blob;}}
 throw Error('IMAGE_TOO_LARGE');
}
export async function prepareTopNineThumbnail(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||!file.size||file.size>20*1024*1024)throw Error('THUMBNAIL_FORMAT');
 const src=URL.createObjectURL(file);
 try{return await compressImage(src);}
 finally{URL.revokeObjectURL(src);}
}
export async function uploadTopNineMemberImage(blob,userId){
 const extension=blob.type==='image/webp'?'webp':blob.type==='image/png'?'png':'jpg';
 const path=`${userId}/${crypto.randomUUID()}.${extension}`;
 const bucket=supabase.storage.from('top-nine-images');
 const response=await bucket.upload(path,blob,{contentType:blob.type,cacheControl:'31536000',upsert:false});
 if(response.error)throw response.error;
 return bucket.getPublicUrl(path).data.publicUrl;
}
export async function prepareMemberSlots(slots){
 if(slots.length!==9||!slots.some(Boolean))throw Error('NINE_REQUIRED');
 const locals=slots.filter(c=>c&&!isShareable(c));if(!locals.length)return slots;
 if(locals.some(c=>!/^data:image\/(jpeg|png|webp);base64,/i.test(c.src)))throw Error('PRIVATE_IMAGE');
 const {data,error}=await supabase.auth.getUser();if(error||!data?.user||data.user.is_anonymous)throw Error('MEMBER_REQUIRED');
 const urls = new Map();
 for (const candidate of locals) {
  const {src} = candidate;
  if (urls.has(src)) continue;
  const key = await uploadKey(data.user.id, src);
  let url = key && uploaded.get(key);
  if (!url) {
   url = await uploadTopNineMemberImage(await compressMemberImage(src), data.user.id);
   if (key) {
    uploaded.set(key, url);
    if (uploaded.size > 90) uploaded.delete(uploaded.keys().next().value);
   }
  }
  urls.set(src, url);
 }
 return slots.map(candidate => candidate && urls.has(candidate.src)
  ? {...candidate, src:urls.get(candidate.src)} : candidate);
}
