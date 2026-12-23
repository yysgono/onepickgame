import {categoryValues} from './categoryGroups';

export async function searchCategoryBoards(client,{keyword,category,sort,page,signal}) {
  const categories = categoryValues(category);
  async function fetchPage(value,offset) {
    let query = client.rpc('search_top_nine_public_boards',{
      p_query:keyword,p_category:value,p_sort:sort,p_offset:offset,
    });
    if(signal && query.abortSignal)query = query.abortSignal(signal);
    const result = await query;
    if(result.error)throw result.error;
    return result.data || [];
  }
  if(categories.length === 1) {
    return {data:await fetchPage(category,page*12),error:null};
  }

  // Each category supplies its first N results before global sorting and paging.
  const groups = await Promise.all(categories.map(async value => {
    const rows = [];
    for(let index=0;index<=page;index++) {
      const batch = await fetchPage(value,index*12);
      rows.push(...batch);
      if(batch.length < 12)break;
    }
    return rows;
  }));
  const rows = [...new Map(groups.flat().map(row=>[row.id,row])).values()];
  const term = keyword.trim().toLowerCase();
  const titleHit = row => String(row.title || '').toLowerCase().includes(term);
  rows.sort((left,right) => {
    const titleOrder = Number(titleHit(right)) - Number(titleHit(left));
    if(titleOrder)return titleOrder;
    if(sort === 'popular') {
      const leftViews = left.view_count == null ? -Infinity : Number(left.view_count);
      const rightViews = right.view_count == null ? -Infinity : Number(right.view_count);
      const popularity = rightViews-leftViews;
      if(popularity)return popularity;
    }
    const newest = Date.parse(right.created_at)-Date.parse(left.created_at);
    return newest || String(left.id).localeCompare(String(right.id));
  });
  return {data:rows.slice(page*12,page*12+12),error:null};
}
