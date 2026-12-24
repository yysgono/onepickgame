const assert=require('node:assert/strict'),preview=require('../src/utils/worldcupCardPreview'),discovery=require('../src/seo/templateDiscovery');
const id='00000000-0000-4000-8000-000000000001';
const cup={id,title:'Games',category:'game',data:[1,2,3,4].map(n=>({id:n,image:'https://example.com/'+n+'.jpg'}))};
const stats=[{candidate_id:4,win_count:3,match_wins:2},{candidate_id:2,win_count:7,match_wins:4},{candidate_id:4,win_count:5,match_wins:3},{candidate_id:3,win_count:7,match_wins:6}];
const totals=preview.aggregatePreviewStats(stats);assert.deepEqual(preview.getTop2Winners(totals,cup.data).map(c=>c.id),[4,3]);assert.deepEqual(preview.getTop2Winners([],cup.data).map(c=>c.id),[1,2]);assert.deepEqual(preview.getTop2Winners([{candidate_id:'4',win_count:9},{candidate_id:'3',win_count:8}],cup.data).map(c=>c.id),[4,3]);
assert.deepEqual(preview.getTop2Winners([{candidate_id:3,win_count:1,match_wins:1},{candidate_id:4,win_count:1,match_wins:1}],cup.data).map(c=>c.id),[3,4]);

const { LANGUAGES } = require('../src/seo/sitePaths');
const { JSDOM } = require('jsdom');
// The stored snapshot is authoritative even if it differs from local stats.
const images = ['https://example.com/3.jpg', 'https://example.com/2.jpg'];
function fixture() {
 const reads = [];
 const client = {
  reads, mode: 'stored',
  rpc: async () => ({data: []}),
  from(table) {
   const read = {table};
   return {
    select(fields) { read.fields = fields; reads.push(read); return this; },
    in(key, ids) { read.filter = [key, ids]; return this; },
    eq(){return this}, contains(){return this}, neq(){return this}, is(){return this},
    order(){return this}, limit(){return this}, abortSignal(){return this},
    then(resolve, reject) {
     if (table !== 'worldcup_card_previews' || client.mode === 'missing') return resolve({data: []});
     if (client.mode === 'offline') return reject(new Error('offline'));
     return resolve({data: [{cup_id:id, candidate_ids:['3','2'], image_urls:images}]});
    }
   };
  }
 };
 return client;
}

(async () => {
 const client = fixture();
 assert.equal(LANGUAGES.length, 20);
 for (const lang of LANGUAGES) {
  for (const kind of ['nine','tier']) {
   const groups = await discovery.load(client, cup, kind, lang);
   assert.equal(groups.source.rankingStatus, 'stored');
   assert.deepEqual(groups.source.images, images);
   const card = JSDOM.fragment(discovery.render(groups, kind, lang)).querySelector('.td-source-card');
   assert.equal(card.getAttribute('href'), '/' + lang + '/select-round/' + id);
   assert.deepEqual(Array.from(card.querySelectorAll('img'), img => img.src), images);
  }
 }
 assert.deepEqual(client.reads.filter(r => r.table === 'worldcup_card_previews'), [{
  table:'worldcup_card_previews', fields:'cup_id,candidate_ids,image_urls,updated_at', filter:['cup_id',[id]]
 }], 'Share one snapshot across languages and templates');
 for (const kind of ['nine','tier']) {
  const retry = fixture();
  for (const mode of ['offline','missing']) {
   retry.mode = mode;
   const groups = await discovery.load(retry, cup, kind, 'ko');
   assert.equal(groups.source.rankingStatus, 'unavailable');
   assert.deepEqual(groups.source.images, []);
   const card = JSDOM.fragment(discovery.render(groups, kind, 'ko')).querySelector('.td-source-card');
   assert.equal(card.querySelector('img'), null);
   assert.equal(card.getAttribute('href'), '/ko/select-round/' + id);
  }
  retry.mode = 'stored';
  assert.deepEqual((await discovery.load(retry, cup, kind, 'ko')).source.images, images);
  assert.equal(retry.reads.filter(r => r.table === 'worldcup_card_previews').length, 3);
  assert(!retry.reads.some(r => r.table === 'winner_stats' || r.fields === '*'));
 }
 assert(!client.reads.some(r => r.table === 'winner_stats' || r.fields === '*'));
 console.log('PASS: ranking rules, shared stored previews, 20 languages × 2 template types, unavailable and recovered previews');
})().catch(error => {console.error(error); process.exitCode = 1;});
