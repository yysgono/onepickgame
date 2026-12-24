const assert = require('node:assert/strict');
const fs = require('node:fs');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');

const cups = Array.from({length: 80}, (_, i) => ({
  id: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'),
  title: '월드컵 ' + i, category: 'game', is_public: true,
  created_at: new Date(Date.UTC(2026,0,1) - i*1000).toISOString()
}));

test('server and API expose only the requested listing, with canonical links and pagination', async t => {
  for (const prefix of ['', 'REACT_APP_', 'NEXT_PUBLIC_']) {
    process.env[prefix+'SUPABASE_URL'] = 'https://test.invalid';
    process.env[prefix+'SUPABASE_ANON_KEY'] = 'test-key';
  }
  const shell = fs.readFileSync('public/index.html','utf8')
    .replace('</body>','<script src="/static/js/app.js"></script></body>');
  require.cache[require.resolve('../seo-template.cjs')] = {exports:{loadSeoTemplate:async()=>shell}};
  const request = global.fetch;
  let counts = 0;
  const covers = [];
  const image = i => require('../src/utils/publicSupabaseConfig').url + '/storage/v1/object/public/test/' + i + '.webp';
  global.fetch = async input => {
    const u = new URL(String(input));
    assert.equal(u.hostname,'test.invalid');
    const table = u.pathname.split('/').at(-1);
    if (table === 'get_worldcup_play_counts') {
      counts++;
      return Response.json(cups.map(({id},i) => ({cup_id:id, play_count:i})));
    }
    if (table === 'get_worldcup_home_charts') return Response.json({last24h:[{cup_id:cups[6].id,plays:8}],rising:[{cup_id:cups[4].id,recent:5,previous:2}]});
    if (table === 'worldcup_card_previews') {
      const ids = u.searchParams.get('cup_id');
      covers.push(ids);
      return Response.json([6,4,79].filter(i => ids.includes(cups[i].id)).map(i => ({
        cup_id:cups[i].id, image_urls:[image(i)]
      })));
    }
    if (table !== 'worldcups') return Response.json([]);
    const ids = u.searchParams.get('id');
    return Response.json(cups.filter(cup=>!ids || ids.includes(cup.id))
      .slice(0,Number(u.searchParams.get('limit') || 80)));
  };
  const app = require('../server');
  const server = app.listen(0,'127.0.0.1');
  t.after(() => {server.close(); global.fetch = request;});
  await new Promise(resolve=>server.once('listening',resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const route = base+'/server.js?seo=worldcup-home&lang=ko';
  const api = base+'/api/worldcup-directory?lang=ko';
  const slug = '/ko/ideal-type-world-cup';
  for (const [query,length,first] of [['',5,79],['&page=1',36,79],['&page=2',36,43],
      ['&page=1&sort=latest',36,0],['&page=2&sort=latest',36,36],['&page=3',8,7]]) {
    const latest = query.includes('latest');
    const url = 'https://www.onepickgame.com'+slug+query.replace(/^&/,'?');
    const res = await request(route+query);
    assert.equal(res.status,200,query);
    const d = new JSDOM(await res.text()).window.document;
    assert.equal(d.querySelectorAll('h1').length,1);
    assert.equal(d.querySelector('link[rel=canonical]').href,url);
    assert.equal(d.querySelector('meta[property="og:url"]').content,url);
    assert.equal(d.querySelectorAll('link[hreflang]').length,latest ? 0 : 21);
    assert.match(d.querySelector('meta[name=robots]').content,latest ? /^noindex, follow/ : /^index, follow/);
    assert.equal(d.querySelectorAll('.cup-directory-card').length,length);
    assert.equal(d.querySelector('.cup-directory-card strong').textContent,cups[first].title);
    if (query) {
      assert(!d.querySelector('.home-shell-create'));
      assert.equal(d.querySelector('.cup-directory-sort [aria-current]').textContent,latest?'최신순':'인기순');
      assert.equal(d.querySelector('.cup-directory-sort a').getAttribute('href'),
        slug+'?page=1'+(latest?'':'&sort=latest'));
      if (latest) assert.match(d.querySelector('a[rel=next]').href,/&sort=latest$/);
    } else {
      assert.equal(d.querySelector('.cup-directory-all').getAttribute('href'),slug+'?page=1');
      assert.equal(d.querySelector('.cup-activity-last24h bdi').textContent,'8회');
      assert.equal(d.querySelector('.cup-activity-rising bdi').textContent,'+3회');
      assert(!d.querySelector('.cup-random'));
      assert.equal(covers.length,1);
      assert.equal(d.querySelector('.cup-chart-list img').src,image(79));
      assert.equal(d.querySelector('.cup-activity-last24h img').src,image(6));
      assert.equal(d.querySelector('.cup-activity-rising img').src,image(4));
      assert(!d.querySelector('.cup-activity-latest-worldcups img'));
      assert(!d.querySelector('.cup-directory-pager,.cup-directory-sort'));
    }
    const data = JSON.parse(d.getElementById('worldcup-directory-data').textContent);
    const resp = await request(api+query);
    assert.equal(resp.status,200);
    assert.match(resp.headers.get('cache-control'),/s-maxage=300/);
    assert.deepEqual(await resp.json(),data);
    assert.equal(data.items.length,length);
    assert.equal(data.preview,!query);
    assert.equal(data.sort,latest?'latest':'popular');
  }
  assert.equal(counts,1);
  assert.equal((await request(route+'&page=4')).status,404);
  assert.equal((await request(route+'&page=1&page=2')).status,404);
  assert.equal((await request(api+'&page=0')).status,400);
});
