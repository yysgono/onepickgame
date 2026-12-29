'use strict';
// Keep R2 credentials on the server. Only local, one-time permits leave the machine.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {randomBytes,createHash} = require('node:crypto');
const {inspect,verifyPublic,nameOf} = require('./ai-images-r2.cjs');
const endpoint='https://irfyuvuazhujtlgpkfci.supabase.co/functions/v1/opg-new-image';
const directory=id=>{
  if(!/^[a-f0-9]{32}$/.test(id)) throw Error('Invalid plan ID');
  return path.join(os.tmpdir(),'opg-new-images-'+id);
};

async function plan(files) {
  if(!files.length||files.length>128) throw Error('Select 1 to 128 prepared files');
  const batch = new Map();
  for(const file of files) {
    const info = await inspect(await fs.readFile(file));
    if (path.basename(file)!==info.key) throw Error('Expected an unchanged prepared file');
    if(!batch.has(info.key)) batch.set(info.key,path.resolve(file));
  }
  const token=randomBytes(32).toString('hex');
  const permitHash=createHash('sha256').update(token).digest('hex');
  const hashes=[...batch.keys()].map(key=>key.slice(3,-5));
  const id=randomBytes(16).toString('hex');
  const dir=directory(id);
  await fs.mkdir(dir,{mode:0o700});
  const state={token,batch:[...batch.entries()],created:Date.now()};
  await fs.writeFile(path.join(dir,'plan.json'),JSON.stringify(state),{mode:0o600,flag:'wx'});
  // Only hashes, never paths, secrets or file bytes, enter the approval query.
  const sql="select opg_r2.approve_images('"+permitHash+"',ARRAY['"+hashes.join("','")+"']::text[]) as approved";
  return {id,count:hashes.length,sql};
}

async function send(id,request=fetch) {
  const dir=directory(id);
  const file=path.join(dir,'plan.json');
  const info=await fs.lstat(file);
  if(!info.isFile() || (process.platform!=='win32' && ((info.mode&0o077) || info.uid!==process.getuid())))
    throw Error('Unsafe plan permissions');
  const {token,batch,created}=JSON.parse(await fs.readFile(file,'utf8'));
  try {
    if(!/^[0-9a-f]{64}$/.test(token)||!(Date.now()-created<30*60000)) throw Error('Invalid or expired plan');
    const verified=[];
    for(const [key,source] of batch) {
      const data=await fs.readFile(source);
      const item=await inspect(data);
      if(item.key!==key||nameOf(data)!==key) throw Error('Prepared file changed');
      const res=await request(endpoint,{
        method:'POST',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(30000),
        headers:{'content-type':'image/webp','x-opg-permit':token},body:data
      });
      const result=await res.json().catch(()=>({}));
      if(res.status!==200||result.key!==key||result.bytes!==data.length||typeof result.created!=='boolean'){
        const stage=['authorization','storage','size','mime','webp','r2_write','not_approved_or_expired'].includes(result.error)
          ?result.error:'rejected';
        throw Error(key+' HTTP '+res.status+' '+stage+(Number.isInteger(result.status)?' '+result.status:''));
      }
      const entry={...await verifyPublic(item,request),created:result.created};
      verified.push(entry);
      // Preserve successful checks if a later transfer stops.
      if(require.main===module) console.log(JSON.stringify(entry));
    }
    return verified;
  } finally {
    await fs.unlink(file);
    await fs.rmdir(dir);
  }
}

async function main([cmd,...args]){
  if(cmd==='plan') console.log(JSON.stringify(await plan(args)));
  else if(cmd==='send'&&args.length===1) await send(args[0]);
  else throw Error('Usage: plan PREPARED... | send PLAN_ID');
}
if(require.main===module) main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={plan,send};
