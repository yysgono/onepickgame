// Shared by the browser and server so public titles and search metadata agree.
function translations(value) {
 if(typeof value==='string'){try{return JSON.parse(value)||{};}catch{return {};}}
 return value&&typeof value==='object'?value:{};
}
// Two older publisher boards predate the current template wording/flags.
// Only localize the verified originals. An edit or a different source opts out.
const legacyTitles = new Map([
 ['5b07442b-cd0e-467d-80c6-e5b1d5c2d37a', ['1b29fad9-57c6-4124-ae96-7ee22f7677a6','여자 아나운서 최애 구절판 - admin']],
 ['f6d5e8b0-ea2e-4f9c-84a7-9b3e0db7fed9', ['16c905bf-852c-470e-b711-f7bfa0110011','기상캐스터 최애 구절판 - admin']],
]);
function legacySource(board) {
 const entry=legacyTitles.get(board.id);
 const ids=board.source_worldcup_ids||board.sourceIds||[];
 return entry && board.title===entry[1] && ids.length===1 && ids[0]===entry[0] ? entry[0] : null;
}
// Multi-language search passes a per-board Map. The matching prefix depends
// on the saved title and source, not the requested language.
function localizedBoardTitle(board,sources,lang,prefixes) {
 const saved=String(board.title||'');
 const legacy=legacySource(board);
 if(legacy){
  if(lang==='ko')return saved;
  const source=sources?.find(item=>item.id===legacy);
  const label=translations(source?.top_nine_title_translations)[lang];
  return typeof label==='string' && label.trim() ? label.trim()+saved.slice(saved.lastIndexOf(' - ')) : saved;
 }
 if(board.title_is_custom===true||board.titleIsCustom===true)return saved;
 for(const id of board.source_worldcup_ids||board.sourceIds||[]){
  const source=(sources||[]).find(item=>String(item.id)===String(id));if(!source)continue;
  const own=translations(source.top_nine_title_translations),original=translations(source.title_translations);
  const rawTarget=String(own[lang]||'').trim()||require('../../utils/contentTitle.js').translatedTitle(source,lang);
  if(!rawTarget)continue;
  const target=rawTarget;
  let base=prefixes?.get(source);
  if(!prefixes?.has(source)){
   const variants=Object.values(own).concat(Object.values(original),[source.title]).filter(value=>typeof value==='string'&&value.trim()).flatMap(value=>{const text=value.trim();return [text,text.replace(/구절판(?! 취향표)/g,'구절판 취향표'),text.replace(/구절판 취향표/g,'구절판')];}).sort((a,b)=>b.length-a.length);
   base=variants.find(value=>saved===value||saved.startsWith(value+' - '));
   prefixes?.set(source,base);
  }
  if(base)return target+saved.slice(base.length);
 }
 return saved;
}
module.exports={localizedBoardTitle,legacySource};
