// Server-only presentation of the same aggregate fields/default ordering as StatsPage.
const COPY=require('./src/seo/worldcupPublicStatsCopy.json');
const LABELS=require('./src/locales/statsTableLabels.json');
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const percent=(n,d,digits=0)=>d?((n/d)*100).toFixed(digits)+'%':'-';
const {rankPublicStats}=require('./src/utils/worldcupRanking.js');
const {largeStatsMode,readLargeStats,expandStats}=require('./src/utils/compactWorldcupStats.js');
const {createHash}=require('node:crypto');
// A candidate without a current name can still use the stored statistics name.
function needsStoredNames(cup){
 return !Array.isArray(cup.data) || cup.data.some(c=>c?.id!=null && !c.name && !c.title);
}
// A cached top ten is only valid for the roster from which it was chosen.
// Names, media and translations are resolved afresh by the current renderer.
function publicStatsCacheKey(cup){
 const base=cup.id+(needsStoredNames(cup)?':names':':counts');
 if(largeStatsMode(cup.data,true)!=='compact')return base;
 const ids=cup.data.map(c=>String(c.id));
 return base+':leaders:'+createHash('sha256').update(JSON.stringify(ids)).digest('hex');
}
const originalFields='candidate_id,name,win_count,match_wins,match_count,total_games';
const compactFields='i:candidate_id,w:win_count,x:match_wins,m:match_count,t:total_games';
async function loadPublicStats(client,cup,{timeoutMs=3500,now=()=>new Date()}={}){
 try{
  const signal=AbortSignal.timeout(timeoutMs);
  const args={p_cup_id:cup.id,p_from:null,p_to:null};
  const mode=largeStatsMode(cup.data,true);
  if(mode){
   const tuples=await readLargeStats(client,args,mode,{signal,publicOnly:true});
   const rows=expandStats(tuples,mode);
   const ranked=rankPublicStats(cup,rows,'en');
   if(mode==='compact' && rows.length>10){
    // The public entry shows three names; the results table shows ten.
    // All votes still count towards the lifetime total, including removals.
    const topIds=new Set(ranked.slice(0,10).map(row=>row.id));
    const totalPlays=rows.reduce((sum,row)=>sum+row.win_count,0);
    if(!Number.isSafeInteger(totalPlays))throw Error('Invalid play total');
    return {status:'ready',rows:rows.filter(row=>topIds.has(row.candidate_id)),
     totalPlays,checkedAt:now().toISOString()};
   }
   return {status:'ready',rows,checkedAt:now().toISOString()};
  }
  const read=fields=>client.rpc('get_winner_stats',args)
   .select(fields).abortSignal(signal);
  const compact=!needsStoredNames(cup);
  let result=await read(compact?compactFields:originalFields);
  if(compact && !signal.aborted && ['PGRST100','PGRST204','42703'].includes(result.error?.code)){
   result=await read(originalFields);
  }
  if(result.error)throw result.error;
  const data=result.data.map(row=>{
   if(!compact || row?.candidate_id!=null)return row;
   if(!row || !['i','w','x','m','t'].every(field=>Object.hasOwn(row,field)))throw Error('Incomplete statistics');
   return {candidate_id:row.i,win_count:row.w,match_wins:row.x,match_count:row.m,total_games:row.t};
  });
  // Validate the response before returning it as a successful snapshot.
  rankPublicStats(cup,data,'en');
  return {status:'ready',rows:data,checkedAt:now().toISOString()};
 }catch{return {status:'unavailable'};}
}
function renderPublicStats(cup,lang,snapshot){
 if(!snapshot)return '';
 const t=COPY[lang]||COPY.en,labels=LABELS[lang]||LABELS.en;
 let rows;
 try{rows=snapshot.status==='ready'?rankPublicStats(cup,snapshot.rows,lang):null;}catch{rows=null;}
 const heading='<h2 id="worldcup-public-ranking-title">'+escape(t.heading)+'</h2>';
 if(!rows)return '<section aria-labelledby="worldcup-public-ranking-title">'+heading+'<p>'+escape(t.unavailable)+'</p></section>';
 const checked=new Date(snapshot.checkedAt),stamp=Number.isFinite(checked.getTime())?'<p>'+escape(t.checked)+' <time datetime="'+escape(checked.toISOString())+'">'+escape(new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(checked))+' UTC</time></p>':'';
 if(!rows.length)return '<section aria-labelledby="worldcup-public-ranking-title">'+heading+'<p>'+escape(t.empty)+'</p>'+stamp+'</section>';
 const headers=[t.rank,t.name,labels.win_count,labels.win_rate,labels.match_wins,labels.match_count,labels.match_win_rate];
 const table='<div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;text-align:start"><caption style="text-align:start;padding:8px 0">'+escape(t.basis)+'</caption><thead><tr>'+headers.map(label=>'<th scope="col" style="border-bottom:1px solid #ccc;padding:8px">'+escape(label)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,10).map((row,index)=>'<tr><td style="padding:8px">'+(index+1)+'</td><th scope="row" style="padding:8px">'+escape(row.name)+'</th>'+[row.win_count,percent(row.win_count,row.total_games,1),row.match_wins,row.match_count,percent(row.match_wins,row.match_count)].map(value=>'<td style="padding:8px">'+escape(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 return '<section aria-labelledby="worldcup-public-ranking-title">'+heading+table+stamp+'</section>';
}
module.exports={rankPublicStats,loadPublicStats,renderPublicStats,needsStoredNames,publicStatsCacheKey};
