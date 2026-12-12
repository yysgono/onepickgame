// Only public images on this project's Storage are rewritten. Signed URLs stay intact.
function isProjectStorage(url) {
  if (url.origin === 'https://irfyuvuazhujtlgpkfci.supabase.co') return true;
  try {
    const configured = process.env.REACT_APP_SUPABASE_URL;
    return Boolean(configured) && url.origin === new URL(configured).origin;
  } catch { return false; }
}

function isPublicStorageImage(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return false;
  try {
    const url = new URL(value);
    return url.pathname.startsWith('/storage/v1/object/public/') && isProjectStorage(url);
  } catch { return false; }
}

function originalStorageImageUrl(value) {
 if(typeof value!=='string')return value;
 try{
  const url=new URL(value);
  const prefix='/storage/v1/render/image/public/';
  if(!isProjectStorage(url)||!url.pathname.startsWith(prefix))return value;
  url.pathname=url.pathname.replace(prefix,'/storage/v1/object/public/');
  for(const key of ['width','height','resize','quality','format'])url.searchParams.delete(key);
  return url.href;
 }catch{return value;}
}


module.exports = {originalStorageImageUrl, isPublicStorageImage};
