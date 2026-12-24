const {test} = require('node:test');
const assert = require('node:assert/strict');
const install = require('../quiz-home-charts.cjs');
const {LANGUAGES} = require('../src/seo/sitePaths');
const labels = require('../src/components/quizChartCopy.json');
const hub = require('../src/seo/worldcupHubCopy.json');

function fixture(rpc) {
  let route;
  install({get(path, fn) {assert.equal(path, '/api/quiz-home-charts'); route = fn;}}, {rpc});
  return async lang => {
    const res = {
      set(key, value) {this[key] = value; return this;},
      sendStatus(code) {this.status = code;}, json(data) {this.data = data;}
    };
    await route({query:{lang}}, res);
    return res;
  };
}

test('one cached public request per language, shared ids across rankings and no user fields', async () => {
  let calls = 0;
  const request = fixture((name, {p_lang:lang}) => {
    assert.equal(name, 'get_quiz_home_charts');
    calls++;
    const data = ['popular','last24h','rising'].flatMap(chart => Array.from({length:6},(_,i)=>({
      chart, id:String(i), title:'title', title_translations:{[lang]:lang+' '+i}, thumbnail_url:'https://example.org/cover.webp',
      score:30-i, participant_id:'private', answers:['private']
    })));
    return {abortSignal:async()=>({data})};
  });
  for (const lang of LANGUAGES) {
    const [a,b] = await Promise.all([request(lang),request(lang)]);
    assert.deepEqual(a.data,b.data);
    assert.match(a['Cache-Control'],/s-maxage=300/);
    for (const key of ['popular','last24h','rising']) {
      assert.equal(a.data[key].length,5);
      assert.deepEqual(a.data[key][0],{id:'0',title:lang+' 0',score:30,image:'https://example.org/cover.webp'});
    }
    assert.ok(labels[lang].popular && labels[lang].plays && labels[lang].growth && hub[lang].last24hNote);
  }
  assert.equal((await request('xx')).status,400);
  assert.equal(calls,20);
});

test('outages are not cached and no scores are invented for empty periods', async () => {
  let calls = 0;
  const request = fixture(()=>({abortSignal:async()=>++calls===1 ? {error:true} : {data:[]}}));
  const failed = await request('ko');
  assert.equal(failed.status,503);
  assert.equal(failed['Cache-Control'],'no-store');
  assert.deepEqual((await request('ko')).data,{popular:[],last24h:[],rising:[]});
});
