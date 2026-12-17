import {needsJsonArrayFilter} from './sourceArrayFilter';
import {loadRecentContentActivity} from './recentContentActivity';
import ranking from './rankRecentWorldcups';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function loadResultRecommendations(client,{kind,id,category,lang,currentTitle,sourceId,sourceIds=[],presetName,authorId,guestId,topicOnly=false}){
 if(kind==='worldcup'){
  if(!uuid.test(id))return [];
  // One localized request. If the RPC is unavailable, retain the recent-play fallback.
  try{
   const {data,error}=await client.rpc('get_worldcup_next_games',{p_id:id,p_lang:lang});
   if(!error&&Array.isArray(data)){
    return data.filter(row=>uuid.test(row?.id)&&row.title&&
      (row.kind==='quiz'||(row.kind==='worldcup'&&String(row.id)!==String(id)))).slice(0,4);
   }
  }catch{/* Continue with recent plays. */}
  const events=await loadRecentContentActivity(client,'worldcup',60);
  const chosen=ranking.rankRecentWorldcups(events.map(item=>item.cup),{id,category,currentTitle,lang});
  if(chosen.length){
   // Project one candidate for each thumbnail, not the full image pool.
   const {data:previews}=await client.from('worldcups').select('id,preview:data->0').is('deleted_at',null).in('id',chosen.map(row=>row.id));
   const byId=new Map((previews||[]).map(row=>[String(row.id),row.preview]));
   return chosen.map(row=>({...row,thumbnail_url:byId.get(String(row.id))?.image||byId.get(String(row.id))?.image_url||''}));
  }
  return chosen;
 }
 const nine=kind==='nine',table=nine?'top_nine_public_boards':'tier_lists';
 const fields=nine?'id,title,slots,source_worldcup_ids,category,view_count,created_at,title_is_custom':'id,title,title_translations,original_language,tier_labels,source_worldcup_id,category,thumbnail_url,first_image:candidates->0->>image,view_count,created_at';
 const rows=[];
 async function collect(filter){
  if(rows.length>=4)return;
  let query=client.from(table).select(fields).neq('id',id);
  if(!nine)query=query.is('deleted_at',null);
  if(filter)query=filter(query);
  const result=await query.order('view_count',{ascending:false,nullsFirst:false}).order('created_at',{ascending:false}).order('id').limit(8);
  if(result.error)throw result.error;
  for(const row of result.data||[])if(String(row.id)!==String(id)&&!rows.some(saved=>String(saved.id)===String(row.id)))rows.push(row);
 }
 if(!nine&&topicOnly){
  if(!uuid.test(sourceId))return [];
  await collect(query=>{
   const matches=query.or('source_worldcup_id.eq.'+sourceId+',and(source_worldcup_id.is.null,tier_labels->>_sourceWorldcupId.eq.'+sourceId+')');
   if (uuid.test(authorId)) return matches.or('user_id.is.null,user_id.neq.'+authorId);
   const guest = typeof guestId === 'string' && /^[a-z0-9_-]{1,100}$/i.test(guestId) ? guestId : '';
   return guest ? matches.or('guest_id.is.null,guest_id.neq.'+guest) : matches;
  });
  return rows.slice(0,4);
 }
 // Source matching precedes category popularity; never fetch full candidate pools.
 if(nine){
  const otherAuthor=q=>topicOnly&&uuid.test(authorId)?q.or('author_id.is.null,author_id.neq.'+authorId):q;
  for(const source of sourceIds.filter(value=>uuid.test(value)).slice(0,3)){
   try{await collect(q=>otherAuthor(q).contains('source_worldcup_ids',[source]));}
   catch(error){
    if(needsJsonArrayFilter(error)){
     try{await collect(q=>otherAuthor(q).contains('source_worldcup_ids',JSON.stringify([source])));}
     catch{/* Other sources can still load. */}
    }
   }
  }
  if(topicOnly)return rows.slice(0,4);
 }else if(sourceId)await collect(q=>q.eq('source_worldcup_id',sourceId));
 else if(presetName)await collect(q=>q.eq('tier_labels->>_sourcePresetName',presetName));
 if(category)await collect(q=>q.eq('category',category));
 if(!topicOnly)await collect();
 return rows.slice(0,4);
}
