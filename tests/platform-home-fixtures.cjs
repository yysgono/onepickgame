const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const cup={id,title:'Football Players',title_translations:{ko:'해외 축구 선수 이상형 월드컵',en:'Football Players'},tier_preset_title_translations:{ko:'축구 선수 티어표 만들기',en:'Football Tier List'},category:'sports',preview:{image:'https://example.com/a.jpg'},second:{image:'https://example.com/b.jpg'},data:[{id:'a',name:'A',image:'https://example.com/a.jpg'},{id:'b',name:'B',image:'https://example.com/b.jpg'}]};
const tables={worldcups:[cup],worldcup_card_previews:[{cup_id:id,image_urls:['https://example.com/winner.jpg','https://example.com/second.jpg']}],tier_lists:[{id:other,title:'축구 선수 티어표 만들기 - admin',original_language:'ko',title_translations:{ko:'축구 선수 티어표 만들기 – 축구 선수 순위'},source_worldcup_id:id,candidates:Array.from({length:16},(_,i)=>({id:String(i),name:'Candidate '+i,image:'https://example.com/tier-'+i+'.jpg'})),tiers:{S:['0','1','2','3','4','5','6','7'],'A+':['8','9'],A:['10','11','12'],B:['13','14','15']},candidate_count:16,tier_preview_counts:{S:8,'A+':2,A:3,B:3},tier_labels:{_sourcePresetName:'축구 선수 티어표 만들기'},view_count:10,created_at:'2026-11-18',thumbnail_url:'https://example.com/tier.jpg'}],quizzes:[{id:other,title:'Football quiz',original_language:'en',content_languages:require('../src/seo/sitePaths.js').LANGUAGES,title_translations:{ko:'축구 선수 이름 맞히기'},play_count:20,created_at:'2026-11-18',is_published:true}],top_nine_public_boards:[{id:other,title:'축구 선수 구절판 - admin',source_worldcup_ids:[id],view_count:30,slots:Array.from({length:9},()=>({src:'https://example.com/a.jpg',x:50,y:50,zoom:1})),created_at:'2026-11-18'}],top_nine_templates:[{source_worldcup_id:id,title_translations:{ko:'축구 선수 구절판',en:'Football Top 9'}}],random_pick_play_counts:[{mode:'wheel',play_count:3},{mode:'pinball',play_count:99},{mode:'lotto',play_count:6},{mode:'cards',play_count:4}]};
tables.platform_worldcup_cards=[{...cup,candidate_count:cup.data.length}];
tables.tier_list_home_cards=tables.tier_lists;
function client(failed=new Set(),overrides={}){
 const calls=[];
 function query(table,values){const record={table,fields:'',filters:[],orders:[],limit:100,offset:0};const q={select(fields){record.fields=fields;return q},is(key,value){record.filters.push(row=>row[key]==value);return q},eq(key,value){record.filters.push(row=>row[key]===value);return q},or(condition){
 const lang = /^content_languages\.cs\.\{([a-z]{2})\},original_language\.eq\.\1$/.exec(condition)?.[1];
 if (!lang) throw Error(condition);
 record.filters.push(row => row.original_language === lang || row.content_languages.includes(lang));
 return q;
},in(key,ids){record.filters.push(row=>ids.includes(String(row[key])));return q},order(key,opts={}){record.orders.push([key,opts]);return q},limit(n){record.limit=n;return q},range(from,to){record.offset=from;record.limit=to-from+1;return q},abortSignal(){return q},then(resolve,reject){calls.push(record);let rows=(values||overrides[table]||tables[table]||[]).filter(row=>record.filters.every(test=>test(row)));rows=rows.slice().sort((a,b)=>{for(const [key,opts]of record.orders){if(a[key]===b[key])continue;return (a[key]>b[key]?1:-1)*(opts.ascending===false?-1:1)}return 0}).slice(record.offset,record.offset+record.limit);return Promise.resolve(failed.has(table)?{error:{code:'FAIL'}}:{data:rows}).then(resolve,reject);}};return q;}
 return {calls,from:table=>query(table),rpc:name=>query(name,overrides[name]||(name==='get_worldcup_play_counts'?[{cup_id:id,play_count:99}]:[]))};
}
function listingRows(requests) {
 const rows = {}, totals = {};
 for (const {key, offset} of requests) {
  const total = key === 'korea' || key === cup.category ? 1 : 0;
  rows[key] = {offset, total, items: total && offset === 0 ? [{...cup, category:key}] : []};
  totals[key] = total;
 }
 return {rows, totals, activity:{created:[], played:[]}};
}
module.exports={id,other,cup,tables,client,listingRows};
