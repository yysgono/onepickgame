import TemplateIntroSetting from './topNine/TemplateIntroSetting';
import TemplateCategorySetting from './topNine/TemplateCategorySetting';
import {loadCategories, clearCatalog} from './topNine/templateCatalog';
import categoryLabels from './topNine/categoryLabels.json';
import ThumbnailSetting from './topNine/ThumbnailSetting';
import {supabase} from '../utils/supabaseClient';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {loadAdminRows,saveAdminRows} from './topNine/adminApi';
import PresetTitleTranslations from './PresetTitleTranslations';
import {titleOf,enabledRows,reorderRows,moveRow,toggleRow,snapshot,changedPayloads} from './presetAdmin/model';
const SAVE_BATCH_SIZE = 1000; // save_top_nine_templates accepts up to 1,000 rows per call.
const buttonStyle={minWidth:36,minHeight:40,border:'1px solid #c4b5fd',borderRadius:7,background:'#f5f3ff',color:'#6d28d9',fontWeight:800,cursor:'pointer'};
export default function TopNinePresetAdmin(){
  const [rows,setRows]=useState([]),[baseline,setBaseline]=useState(()=>new Map()),[query,setQuery]=useState(''),[visible,setVisible]=useState(5),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[retry,setRetry]=useState(0),[dragged,setDragged]=useState(null),[dropTarget,setDropTarget]=useState(null);
  const [categories, setCategories] = useState(null);
  const [categoryEdits, setCategoryEdits] = useState(new Map());
  const [categoryError, setCategoryError] = useState(false);
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [missingOnly, setMissingOnly] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    setCategoryError(false);
    loadCategories(supabase, request.signal).then(data => {
      if (!request.signal.aborted) setCategories(data);
    }).catch(() => {
      if (!request.signal.aborted) setCategoryError(true);
    });
    return () => request.abort();
  }, [categoryRetry]);
  const [thumbnails,setThumbnails]=useState({});
  const drag=useRef(null),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setError('');
    loadAdminRows(request.signal).then(data => {
      if (request.signal.aborted) return;
      setRows(data);
      setBaseline(snapshot(data));
      setThumbnails(Object.fromEntries(data.map(row => [row.id, row.thumbnail])));
    }).catch(e => {
      if (!request.signal.aborted) setError('구절판 취향표 목록을 불러오지 못했어요. ' + e.message);
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [retry]);
  const selected=useMemo(()=>enabledRows(rows),[rows]);
  const missing = useMemo(() => categories ? selected.filter(row => !categories.has(row.id)) : [],
    [selected, categories]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    const list = missingOnly ? missing : rows;
    return list.filter(row => !term || [titleOf(row), ...Object.values(row.title_translations || {}),
      ...Object.values(row.top_nine_title_translations || {})].some(value =>
        String(value).toLowerCase().includes(term)))
      .sort((a, b) => Number(b.enabled) - Number(a.enabled) ||
        (a.enabled ? a.sort_order - b.sort_order : Date.parse(b.created_at) - Date.parse(a.created_at)) ||
        String(a.id).localeCompare(String(b.id)));
  }, [rows, query, missing, missingOnly]);
  const changes=useMemo(()=>changedPayloads(rows,baseline),[rows,baseline]);
  const update=(id,patch)=>{setMessage('');setRows(previous=>previous.map(row=>String(row.id)===String(id)?{...row,...patch}:row));};
  const clearDrag=()=>{drag.current=null;setDragged(null);setDropTarget(null);};
  const changeCount = changes.length + categoryEdits.size;
  function editCategory(id, value) {
    setMessage('');
    setCategoryEdits(previous => {
      const next = new Map(previous);
      if ((categories.get(id) || '') === value) next.delete(id);
      else next.set(id, value);
      return next;
    });
  }

  async function save(singleCategory) {
    if (saving || loading) return;
    const pending = singleCategory || categoryEdits;
    setSaving(true);
    setError('');
    setMessage('');
    let completed = 0;
    try {
      if (!singleCategory && changes.length) {
        const clears = changes.some(row => {
          const titles = JSON.parse(baseline.get(row.source_worldcup_id)).title_translations;
          return Object.keys(titles).some(key => titles[key].trim() && !row.title_translations[key]?.trim());
        });
        if (clears && !window.confirm('비워 둔 제목의 기존 번역이 삭제돼요. 이대로 저장할까요?')) return;
        for (let offset = 0; offset < changes.length; offset += SAVE_BATCH_SIZE) {
          const batch = changes.slice(offset, offset + SAVE_BATCH_SIZE);
          await saveAdminRows(batch, baseline);
          clearCatalog(supabase);
          if (!mounted.current) return;
          setBaseline(previous => {
            const next = new Map(previous);
            for (const item of batch) next.set(item.source_worldcup_id, JSON.stringify(item));
            return next;
          });
          completed += batch.length;
        }
      }
      // Record each confirmed change so a retry only sends the remaining edits.
      for (const [id, value] of pending) {
        const result = await supabase.rpc('save_top_nine_template_category', {p_id: id, p_category: value});
        if (result.error) throw result.error;
        clearCatalog(supabase);
        if (!mounted.current) return;
        setCategories(previous => {
          const next = new Map(previous);
          if (value) next.set(id, value);
          else next.delete(id);
          return next;
        });
        setCategoryEdits(previous => {
          const next = new Map(previous);
          next.delete(id);
          return next;
        });
        completed++;
      }
      if (singleCategory) {
        const [id, value] = [...singleCategory][0];
        const label = categoryLabels.ko[value] || '자동 분류';
        setMessage(titleOf(rows.find(row => row.id === id)) + ' · ' + label + ' 저장 완료');
      } else {
        setMessage('변경사항 ' + completed + '건을 저장했어요.');
      }
    } catch (error) {
      if (mounted.current) setError((completed ? completed + '건을 저장했어요. ' : '') +
        '남은 변경사항을 저장하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요. ' + error.message);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }
  return <section style={{border:'1px solid #d8c9fa',borderRadius:12,padding:'clamp(10px, 3vw, 20px)',margin:'30px 0',color:'#202534'}}>
    <h2>🟪 구절판 취향표 / My Top 9 추천 프리셋</h2>
    <p style={{lineHeight:1.7}}>추천할 월드컵을 선택하세요. 왼쪽 ⋮⋮ 손잡이를 드래그하거나 위·아래 버튼으로 순서를 바꿀 수 있어요. 현재 <strong>{selected.length}개 선택됨</strong></p>
    <p style={{lineHeight:1.7}}>카테고리가 미지정된 추천은 원본 월드컵 주제로 자동 분류돼요. 원하는 분류를 직접 지정할 수 있어요.</p>
    {categoryError && <p role="alert">카테고리를 불러오지 못했어요. <button type="button"
      style={buttonStyle} onClick={() => setCategoryRetry(n => n + 1)}>다시 시도</button></p>}
    {message && <p role="status" style={{overflowWrap:'anywhere'}}>{message}</p>}
    {loading&&<p role="status">불러오는 중…</p>}
    {error&&<p role="alert" style={{color:'#b42346',overflowWrap:'anywhere'}}>{error}</p>}
    {error&&loading===false&&rows.length===0&&<button style={buttonStyle} type="button" onClick={()=>setRetry(n=>n+1)}>다시 시도</button>}
    <fieldset disabled={saving||loading} style={{border:0,padding:0,minWidth:0,margin:0}}>
      <legend style={{position:'absolute',width:1,height:1,overflow:'hidden',clipPath:'inset(50%)'}}>구절판 취향표 추천 목록 편집</legend>
      <div style={{display:'flex', alignItems:'center', flexWrap:'wrap', gap:8, marginBottom:14}}>
        <input aria-label="구절판 취향표 프리셋 검색" placeholder="원본 제목 또는 번역 제목 검색"
          value={query} onChange={e => {setQuery(e.target.value); setVisible(5);}}
          style={{width:'100%', maxWidth:520, minWidth:0, minHeight:42, padding:'8px 12px',
            boxSizing:'border-box', border:'1px solid #c4b5fd', borderRadius:8, fontSize:16}}/>
        <button type="button" disabled={!categories} aria-pressed={missingOnly}
          onClick={() => {setMissingOnly(current => !current); setVisible(5);}}
          style={{...buttonStyle, padding:'6px 14px', minHeight:42,
            background:missingOnly?'#5b35b5':'#f5f3ff', color:missingOnly?'#fff':'#5433aa'}}>
          카테고리 미지정만 보기{categories ? ' (' + missing.length + ')' : ''}
        </button>
      </div>
      <div style={{display:'grid',gap:8}}>{filtered.slice(0,visible).map(row=>{const title=titleOf(row),position=selected.findIndex(item=>String(item.id)===String(row.id));return <div key={row.id} data-top-nine-preset-id={row.id}
        onDragOver={e=>{if(saving||!row.enabled||drag.current==null||String(drag.current)===String(row.id))return;e.preventDefault();e.dataTransfer.dropEffect='move';const rect=e.currentTarget.getBoundingClientRect();const after=e.clientY>rect.top+rect.height/2;setDropTarget(previous=>previous?.id===row.id&&previous.after===after?previous:{id:row.id,after});}}
        onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setDropTarget(previous=>previous?.id===row.id?null:previous);}}
        onDrop={e=>{if(saving||!row.enabled||drag.current==null)return;e.preventDefault();const rect=e.currentTarget.getBoundingClientRect(),source=drag.current;setRows(previous=>reorderRows(previous,source,row.id,e.clientY>rect.top+rect.height/2));setMessage('');clearDrag();}}
        style={{display:'flex',flexWrap:'wrap',alignItems:'flex-start',gap:10,padding:12,border:'1px solid #ddd6fe',borderRadius:8,minWidth:0,background:row.enabled?'#fdfcff':'#fff',opacity:dragged===row.id?0.5:1,boxShadow:dropTarget?.id===row.id?`inset 0 ${dropTarget.after?'-3px':'3px'} 0 #7c3aed`:'none'}}>
        {row.enabled&&<button type="button" draggable={!saving} aria-label={`${title} 순서 드래그`} title="드래그해서 추천 순서 변경" onDragStart={e=>{if(saving){e.preventDefault();return;}drag.current=row.id;setDragged(row.id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(row.id));e.dataTransfer.setDragImage?.(e.currentTarget.parentElement,20,20);}} onDragEnd={clearDrag} style={{...buttonStyle,cursor:'grab',fontSize:22,flexShrink:0}}>⋮⋮</button>}
        <input type="checkbox" aria-label={`${title} 구절판 취향표 추천`} checked={row.enabled} onChange={()=>{setRows(previous=>toggleRow(previous,row.id));setMessage('');}} style={{marginTop:13,flexShrink:0}}/>
        <div style={{flex:'1 1 260px',minWidth:0}}><strong style={{display:'block',overflowWrap:'anywhere',lineHeight:1.5}}>{title}</strong>
          {(row.enabled||Object.keys(row.top_nine_title_translations||{}).length>0)&&<>
            <TemplateIntroSetting id={row.id} disabled={saving}/>
            {categories && <TemplateCategorySetting row={row} saved={categories.get(row.id) || ''}
              value={categoryEdits.get(row.id) ?? categories.get(row.id) ?? ''} disabled={saving}
              onChange={value => editCategory(row.id, value)}
              onSave={value => save(new Map([[row.id, value]]))}/>}
            <ThumbnailSetting id={row.id} url={thumbnails[row.id]||''} disabled={saving} onSaved={url=>setThumbnails(old=>({...old,[row.id]:url}))}/>
            <PresetTitleTranslations title={title} value={row.top_nine_title_translations} primaryLanguage="en" disabled={saving} placeholder="예: My Top 9 Games" onChange={titles=>update(row.id,{top_nine_title_translations:titles})}/>
          </>}
        </div>
        {row.enabled&&<div style={{display:'flex',gap:4,alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end',marginInlineStart:'auto',maxWidth:112}}><span aria-label="추천 순서" style={{minWidth:18,textAlign:'center',fontWeight:800}}>{position+1}</span>{[-1,1].map(delta=><button key={delta} type="button" disabled={saving||(delta<0?position===0:position===selected.length-1)} aria-label={`${title} ${delta<0?'위로':'아래로'}`} onClick={()=>{setRows(previous=>moveRow(previous,row.id,delta));setMessage('');}} style={buttonStyle}>{delta<0?'↑':'↓'}</button>)}</div>}
      </div>;})}</div>
      {!loading && !filtered.length && <p style={{textAlign:'center'}}>
        {missingOnly && !missing.length ? '추천 템플릿의 카테고리를 모두 지정했어요.' : '검색 결과가 없어요.'}
      </p>}
      {visible<filtered.length&&<div style={{textAlign:'center',marginTop:15}}><button type="button" style={{...buttonStyle,padding:'8px 28px'}} onClick={()=>setVisible(n=>n+5)}>더보기 ↓</button><p style={{fontSize:13}}>{Math.min(visible,filtered.length)} / {filtered.length}개 표시 중</p></div>}
      <button type="button" disabled={saving||loading||!changeCount} onClick={() => save()} style={{marginTop:18,padding:'12px 20px',border:0,borderRadius:8,background:'#7c3aed',color:'#fff',fontWeight:800,cursor:'pointer',opacity:changeCount?1:0.6}}>{saving?'저장 중…':`변경사항 한 번에 저장${changeCount?` (${changeCount}건)`:''}`}</button>
    </fieldset>
  </section>;
}
