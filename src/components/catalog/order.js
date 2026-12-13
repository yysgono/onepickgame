// Shared window size for SSR, API and deep links. A phone reveals it six cards at a time.
const SIZE=12;
const sorts=['popular','latest'];
function slug(kind,category='all',page=1) {
 const params=new URLSearchParams();
 if(category!=='all')params.set('category',category);
 if(page>1)params.set('page',String(page));
 return (kind==='tier'?'tier-list':'mytop9')+(params.toString()?'?'+params:'');
}
function byOrder(a,b) {return a.order-b.order || a.id.localeCompare(b.id);}
function byScore(a,b) {return b.score-a.score || byOrder(a,b);}
function byDate(a,b) {return b.added-a.added || b.order-a.order || a.id.localeCompare(b.id);}
function highlights(rows) {
 const result=[],counts=new Map();
 for(const row of [...rows].sort(byScore)){
  const n=counts.get(row.group)||0;
  if(n>=4 || row.score<=0 || row.mature)continue;
  result.push(row);
  counts.set(row.group,n+1);
  if(result.length===SIZE)break;
 }
 return result;
}
// On the default landing page the top rail is part of the public list.
// Reserve the same IDs on every page before slicing so page 2 and subsequent
// pages continue exactly where the grid left off. Category and date views
// sort the entire matching set, including any item shown in the top rail.
function windowFor(input,category,page,sort='popular') {
 const rows=[...new Map(input.filter(r=>category==='all'||r.group===category).map(r=>[r.id,r])).values()];
 const featured=category==='all' && sort==='popular' && rows.length>SIZE
  ? highlights(rows).slice(0,rows.length-SIZE) : [];
 const pinned=new Set(featured.map(row=>row.id));
 const ordered=rows.filter(row=>!pinned.has(row.id)).sort(sort==='latest'?byDate:byScore);
 const start=(page-1)*SIZE;
 // A formerly valid last page can move into the preceding page when the rail
 // reserves cards. Expose the new page only for that specific old address.
 const previousLast=Math.ceil(rows.length/SIZE);
 const last=Math.max(1,Math.ceil(ordered.length/SIZE));
 return {
  templates:ordered.slice(start,start+SIZE),
  highlights:page===1?featured:[],
  total:rows.length,hasNext:ordered.length>start+SIZE,
  redirectPage:page===previousLast && page>last ? last : undefined
 };
}
module.exports={slug,windowFor,SIZE,sorts};
