import {gameTitleRank} from '../../utils/gameTitleRank';
import {categoryValues} from './categoryGroups';

export async function searchCategoryBoards(client,{keyword,category,sort,page,signal,cursor}) {
  const categories = categoryValues(category);
  async function fetchPage(value,offset) {
    if(signal?.aborted)throw signal.reason || new DOMException('Aborted', 'AbortError');
    let query = client.rpc('search_top_nine_public_boards',{
      p_query:keyword,p_category:value,p_sort:sort,p_offset:offset,
    });
    if(signal && query.abortSignal)query = query.abortSignal(signal);
    const result = await query;
    if(signal?.aborted)throw signal.reason || new DOMException('Aborted', 'AbortError');
    if(result.error)throw result.error;
    return result.data || [];
  }
  if(categories.length === 1) {
    return {data:await fetchPage(category,page*12),error:null};
  }

  // Only the legacy person/celebrities combination needs a merge. Resume
  // at each stream's first unshown board, never from cached board contents.
  const key = JSON.stringify([keyword,category,sort]);
  const previous = page > 0 && cursor?.page === page && cursor.key === key ? cursor : null;
  const seen = previous?.seen || new Set();
  const start = previous ? 0 : page * 12;
  const groups = await Promise.all(categories.map(async (value,index) => {
    const offset = previous ? previous.offsets[index] : 0;
    const rows = [];
    if(offset === null)return {rows,offset,done:true};
    let fresh = 0, done = false;
    while(fresh < start + 12 && rows.length < start + 12 + seen.size) {
      const batch = await fetchPage(value,offset + rows.length);
      rows.push(...batch);
      fresh += batch.filter(row => !seen.has(row.id)).length;
      if(batch.length < 12) { done = true; break; }
    }
    return {rows,offset,done};
  }));
  const candidates = groups.flatMap(group => group.rows).filter(row => !seen.has(row.id));
  const rows = [...new Map(candidates.map(row=>[row.id,row])).values()];
  const titleHit = row => gameTitleRank(row.title, keyword);
  rows.sort((left,right) => {
    const titleOrder = titleHit(right) - titleHit(left);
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
  const data = rows.slice(start,start + 12);
  if(data.length < 12)return {data,error:null};
  // Advance only through a contiguous prefix. JS and database tie-breaks
  // can differ, and a newly inserted board can shift a previously seen ID.
  const displayed = new Set(seen);
  for(const row of rows.slice(0,start + 12))displayed.add(row.id);
  const offsets = groups.map(group => {
    const first = group.rows.findIndex(row => !displayed.has(row.id));
    if(first >= 0)return group.offset + first;
    return group.done ? null : group.offset + group.rows.length;
  });
  return {data,error:null,cursor:{key,page:page + 1,offsets,seen:displayed}};
}
