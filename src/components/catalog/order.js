// Shared window size for SSR, API and deep links. The grid reveals four rows at a time.
const SIZE=12;
const sorts=['popular','latest'];
function directorySorts(kind,category){
 return kind==='nine'&&category==='all'?['recommended',...sorts]:sorts;
}
function slug(kind,category='all',page=1) {
 const params=new URLSearchParams();
 if(category!=='all')params.set('category',category);
 if(page>1)params.set('page',String(page));
 return (kind==='tier'?'tier-list':'mytop9')+(params.toString()?'?'+params:'');
}
function byOrder(a,b) {return a.order-b.order || a.id.localeCompare(b.id);}
function byViews(a,b) {return b.views-a.views || byOrder(a,b);}
function byDate(a,b) {return b.added-a.added || b.order-a.order || a.id.localeCompare(b.id);}
// The rail previews the catalogue. It never removes entries from the sorted grid.
// Keep the same first-page link budget (up to 24) and deep links as before.
// Later pages, categories and latest always have 12 entries per response.
function windowFor(input,category,page,sort='popular') {
 const rows=[...new Map(input.filter(r=>category==='all'||r.group===category).map(r=>[r.id,r])).values()];
 // Only the recommended grid uses the order returned by the public preset RPC.
 // The popularity rail is independent and must never move or remove grid items.
 const recommended=sort==='recommended';
 // Demote mature entries only in the general recommendation feed. Retain every
 // template with consistent page boundaries and leave explicit choices untouched.
 rows.sort(recommended && category==='all'
  ? (a,b)=>Number(Boolean(a.mature))-Number(Boolean(b.mature)) || byOrder(a,b)
  : recommended?byOrder:sort==='latest'?byDate:byViews);
 const featured=category==='all' && sort!=='latest' && rows.length>SIZE
  ? rows.filter(row=>row.views>0&&!row.mature).sort(byViews).slice(0,Math.min(SIZE,rows.length-SIZE)) : [];
 // A full first grid must not depend on the number of eligible highlights.
 // Keep the same offset on every later page, even during a ranking outage.
 const extra=category==='all'&&sort!=='latest'?Math.min(SIZE,Math.max(0,rows.length-SIZE)):0;
 const start=page===1?0:(page-1)*SIZE+extra;
 const end=page*SIZE+extra;
 const templates=rows.slice(start,end);
 const previousLast=Math.ceil(rows.length/SIZE);
 const last=Math.max(1,Math.ceil((rows.length-extra)/SIZE));
 return {
  templates,
  highlights:page===1?(recommended?featured:featured.filter(row=>templates.includes(row))):[],
  total:rows.length,pages:last,hasNext:rows.length>end,
  redirectPage:page===previousLast && page>last ? last : undefined
 };
}
module.exports={slug,windowFor,SIZE,sorts,directorySorts};
