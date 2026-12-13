// Shared window size for SSR, API and deep links. A phone reveals it six cards at a time.
const SIZE=12;
const sorts=['recommended','popular','latest'];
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
// Split each dozen between popular, fresh and hand-picked. Reserve the fresh
// slots before selecting popular items and interleave them for small screens.
function mix(rows) {
 const queues=[[...rows].sort(byScore),[...rows].sort(byDate),[...rows].sort(byOrder)];
 const used=new Set(),result=[];
 while(result.length<rows.length) {
  const buckets=[[],[],[]];
  const counts=new Map();
  for(const k of [1,2,0]) {
   for(const limit of [4,Infinity]) {
    for(const row of queues[k]) {
     if(buckets[k].length===(k===0?6:3))break;
     const count=counts.get(row.group)||0;
     if(used.has(row.id)||count>=limit)continue;
     used.add(row.id);buckets[k].push(row);counts.set(row.group,count+1);
    }
   }
  }
  for(const k of [0,1,2,0,1,0,2,0,1,0,2,0]) {
   const next=buckets[k].shift();if(next)result.push(next);
  }
 }
 return result;
}
function windowFor(input,category,page,sort) {
 const rows=[...new Map(input.filter(r=>category==='all'||r.group===category).map(r=>[r.id,r])).values()];
 const featured=category==='all' && sort==='recommended' && rows.length>SIZE?highlights(rows).slice(0,Math.max(0,rows.length-SIZE)):[];
 const ids=new Set(featured.map(x=>x.id));
 // The full directory remains reachable. Only move the highlighted topics
 // beyond the first window; never subtract them from the total page count.
 let ordered;
 if (sort==='popular') ordered=rows.sort(byScore);
 else if(sort==='latest') ordered=rows.sort(byDate);
 else {
  const rest=mix(rows.filter(r=>!ids.has(r.id)));
  ordered=featured.length?rest.slice(0,SIZE).concat(mix(rest.slice(SIZE).concat(featured))):rest;
 }
 return {templates:ordered.slice((page-1)*SIZE,page*SIZE),highlights:page===1?featured:[],
  total:rows.length,hasNext:ordered.length>page*SIZE};
}
module.exports={slug,windowFor,SIZE,sorts};
