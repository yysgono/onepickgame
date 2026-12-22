import React, {useState, useEffect, useRef} from 'react';
import {supabase} from '../utils/supabaseClient';
import {compressBlogImage} from '../utils/compressBlogImage';

const bucket = supabase.storage.from('publishing-blog-images');
const url = name => bucket.getPublicUrl(name).data.publicUrl;
async function getImage(name, type) {
  const response = await fetch(url(name), {signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('HTTP '+response.status);
  const blob = await response.blob();
  if (blob.type !== type || !blob.size) throw Error('Unexpected image format');
  return blob;
}
async function copy(name, uid) {
  const path = uid + '/blog90-' + name.split('/')[1].replace(/\.png$/, '.webp');
  const png = await getImage(name,'image/png');
  const webp = await compressBlogImage(png);
  if (webp.type !== 'image/webp') throw Error('Original retained');
  const {error} = await bucket.upload(path,webp,{upsert:false,cacheControl:'31536000',contentType:webp.type});
  if (error && !/exists|duplicate/i.test(error.message)) throw error;
  const saved = await getImage(path,'image/webp');
  const a = new Uint8Array(await saved.arrayBuffer()), b = new Uint8Array(await webp.arrayBuffer());
  if (a.length !== b.length || !a.every((v,i)=>v===b[i])) throw Error('File differs');
  return {name,path,before:png.size,after:saved.size};
}

// Publisher-only staging. Never change articles or overwrite/delete files.
export default function BlogImageCopies(){
  const stop = useRef(false), done = useRef(new Set());
  const [busy,setBusy] = useState(false), [message,setMessage] = useState('준비'), [sample,setSample] = useState([]);
  useEffect(()=>()=>{stop.current=true;},[]);
  async function run(limit){
    if (busy) return;
    setBusy(true);
    stop.current=false;
    setMessage('글 확인 중');
    try {
      const {data:{user}} = await supabase.auth.getUser();
      if (!user) throw Error('Login required');
      const names = new Set();
      const root = url('prefix').slice(0,-6);
      for(let start=0;start<10000&&!stop.current;start+=200){
        const {data,error} = await supabase.from('blog_posts').select('id,content')
          .like('content','%publishing-blog-images/%.png"%').order('id').range(start,start+199);
        if(error) throw error;
        for(const row of data){
          for(const match of row.content.matchAll(/src="([^"]+)"/g)){
            const name = match[1].slice(root.length);
            if(match[1].startsWith(root) && /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.png$/.test(name) && !done.current.has(name)) names.add(name);
          }
        }
        if(data.length<200||names.size>=limit) break;
      }
      const queue = Array.from(names).slice(0,limit);
      let index=0, ok=0, failed=0, before=0, after=0, last='';
      const report = () => setMessage('대상 '+queue.length+' 검증 '+ok+' 실패 '+failed+' 누적 '+done.current.size+' ('+before+' → '+after+' bytes) '+last);
      async function worker(){
        while(index<queue.length && !stop.current && failed<5){
          const name=queue[index++];
          try {
            const item=await copy(name,user.id);
            done.current.add(name);
            before+=item.before;
            after+=item.after;
            ok++;
            if(limit===3) setSample(prev=>[...prev,item]);
          } catch(e){failed++;last=name+' '+e.message;}
          report();
        }
      }
      report();
      await Promise.all(Array.from({length:Math.min(4,limit)},worker));
    } catch(e){setMessage(e.message);}
    finally {setBusy(false);}
  }
  return <main><h1>블로그 이미지 압축본 검증</h1>
    <p>원본과 본문을 유지하고 별도 파일로 저장합니다.</p>
    <button disabled={busy} onClick={()=>run(3)}>3장 테스트</button>
    <button disabled={busy} onClick={()=>run(2000)}>남은 이미지 처리</button>
    <button disabled={!busy} onClick={()=>{stop.current=true;}}>중지</button>
    <p role="status">{busy?'진행 중 ':'대기 '}{message}</p>
    {sample.map(s=><div key={s.path}><p>{s.path} {s.before} → {s.after}</p>
      <img width="320" src={url(s.name)} alt="원본"/><img width="320" src={url(s.path)} alt="압축본"/></div>)}
  </main>;
}
