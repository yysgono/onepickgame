const {tierAliasSource}=require('./tierSearchAliases');
const sharedCards=require('./sharedWorldcupCards.js');
const categoryGroups={
 game:['game'],animation:['anime_manga','animation'],entertainment:['person','korea','music','entertainment'],
 food:['food'],sports:['sports'],other:['etc','movie_drama','travel','brands','brand','product','animals_plants','other']
};
async function loadTierSourcePage(client,{filter='',term='',category='all',offset=0,pageSize=30}={}){
 // Empty searches retain the curated presets; typing searches every public World Cup.
 const alias=filter && tierAliasSource(term);
 // The ranked RPC excludes deleted rows internally. Its public projection
 // does not expose deleted_at for a second PostgREST filter.
 let query=filter && !alias
  ?(term ? client.rpc('title_ranked_tier_sources',{p_term:term},{get:true}) : client.from('worldcups')).select('id,title,title_translations,category,is_tier_preset,tier_preset_title_translations')
  :client.from('worldcup_tier_preset_cards').select('id,title,title_translations,category,is_tier_preset,tier_preset_order,tier_preset_title_translations,tier_preset_thumbnail_url');
 if(alias)query=query.eq('id',alias);
 if(category!=='all')query=query.in('category',categoryGroups[category]||[category]);
 if(filter && !term)query=query.is('deleted_at',null).or(filter);
 if(!filter)query=query.order('tier_preset_order',{ascending:true,nullsFirst:false});
 const {data,error}=await (filter && term ? query : query.order('id',{ascending:true})).range(offset,offset+pageSize);
 if(error)throw error;
 const rows=data||[];if(!rows.length)return [];
 const ids=rows.map(row=>row.id);
 const [thumbs,previews]=await Promise.all([
  client.from('tier_preset_thumbnails').select('source_worldcup_id,image_url').in('source_worldcup_id',ids),
  filter?sharedCards.loadCards(client,ids):Promise.resolve([])
 ]);
 const images=new Map((thumbs.data||[]).map(row=>[String(row.source_worldcup_id),row.image_url]));
 const fallback=new Map(previews.map(row=>[String(row.cup_id),row.images[0]]));
 return rows.map(row=>Object.assign({},row,{tier_preset_thumbnail_url:images.get(String(row.id))||row.tier_preset_thumbnail_url||fallback.get(String(row.id))}));
}
// Keep the import flow for ordinary World Cups. A published preset has the
// same editor and title from search as it does from its canonical URL.
function tierSourceHref(lang, cup, fromSearch) {
 return '/' + lang + '/tier-list/create/' + cup.id +
  (fromSearch && cup.is_tier_preset !== true ? '?from=worldcup-search' : '');
}
module.exports={loadTierSourcePage, categoryGroups, tierSourceHref};
