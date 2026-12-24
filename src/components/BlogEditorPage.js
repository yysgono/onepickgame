import blogSeo from '../seo/blogSeo';
import {getCommunityUi} from './communityUi';
import React,{useEffect,useState} from 'react';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {supabase} from '../utils/supabaseClient';
import Seo from '../seo/Seo';
import {SITE_LANGUAGES,useSitePublisher} from './SitePublishing';
import RichTextEditor from './RichTextEditor';
import {sanitizeRichHtml,richPlainText} from '../utils/richText';
import './communityPublishing.css';
export default function BlogEditorPage(){
 const {lang='en',slug:routeSlug}=useParams(),allowed=useSitePublisher(),navigate=useNavigate(),ui=getCommunityUi(lang);
 const [language,setLanguage]=useState(lang),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[uploading,setUploading]=useState(false),[error,setError]=useState('');
 const [targetSlug,setTargetSlug]=useState('');
 const [canUpdate,setCanUpdate]=useState(false);
 useEffect(()=>{
  if(!routeSlug||!allowed)return;
  let active=true;
  setLoading(true);setError('');setTargetSlug('');setCanUpdate(false);
  async function load(){
   const {slug:target,published}=language===lang ? {slug:routeSlug,published:true} : await blogSeo.translationTarget(supabase,lang,routeSlug,language);
   if(!active)return;
   if(published){
    const {data,error}=await supabase.from('blog_posts').select('title,description,content').eq('slug',target).eq('language',language).maybeSingle();
    if(!active)return;
    if(error)throw error;
    setTitle(data?.title||'');setDescription(data?.description||'');setBody(data?.content||'');
    setCanUpdate(Boolean(data));
   }
   setTargetSlug(target);
  }
  load().catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[routeSlug,lang,language,allowed]);
 function createBlogSlug(value){const base=value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,120);const suffix=typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID().slice(0,8):Math.random().toString(36).slice(2,10);return `${base||'post'}-${Date.now().toString(36)}-${suffix}`;}
 async function save(e){e.preventDefault();if(busy||loading||uploading||(routeSlug&&!targetSlug))return;setBusy(true);setError('');const finalSlug=targetSlug||createBlogSlug(title);const html=sanitizeRichHtml(body);if(!title.trim()||!richPlainText(html)){setError(ui.requiredTitle);setBusy(false);return;}try{const {error}=await supabase.rpc('save_site_blog',{p_language:language,p_slug:finalSlug,p_title:title.trim(),p_description:description,p_content:html,p_allow_update:canUpdate});if(error)throw error;navigate(`/${language}/blog/${finalSlug}`);}catch(e){setError(e.message);}finally{setBusy(false);}}
 const locked=busy||loading||uploading;
 return <main className="site-publishing"><Seo lang={lang} slug="blog/write" title="Blog editor | OnePickGame" description="Blog editor" indexable={false}/><Link to={`/${lang}/blog`}>← {ui.blog}</Link><h1>{ui.article}</h1>{!allowed?<p role="status">{ui.publisherOnly}</p>:<form onSubmit={save}>
 <label>{ui.language}<select value={language} disabled={locked} onChange={e=>{if(body&&!window.confirm(ui.switchDraft))return;setTargetSlug('');setCanUpdate(false);setLanguage(e.target.value);setTitle('');setDescription('');setBody('');}}>{SITE_LANGUAGES.map(l=><option key={l}>{l}</option>)}</select></label>
 <label>{ui.title}<input required maxLength={200} value={title} disabled={locked} onChange={e=>setTitle(e.target.value)}/></label>
 <label>{ui.description}<textarea maxLength={1000} value={description} disabled={locked} onChange={e=>setDescription(e.target.value)}/></label>
 <label>{ui.article}</label><RichTextEditor key={`${language}:${routeSlug||'new'}`} lang={language} blog value={body} onChange={setBody} disabled={busy||loading} onBusy={setUploading} onError={setError}/>
 <button disabled={locked||Boolean(routeSlug&&!targetSlug)}>{busy?ui.loading:ui.save}</button>{error&&<p role="alert">{error}</p>}
 </form>}</main>;
}
