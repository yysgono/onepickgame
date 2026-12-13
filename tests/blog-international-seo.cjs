const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');
const seo = require('../src/seo/blogSeo');
const groups = require('../src/seo/blogTranslationGroups.json');
const langs = require('../src/seo/sitePaths').LANGUAGES;
const sample = Object.entries(groups.find(g => g.ko && g.en && g.ar)).map(([language,id]) => ({
  id, language, slug: language+'-guide', title: 'OnePick $& <guide>',
  description: 'Keywords: music, gaming, TV, brackets, quizzes, tournaments',
  content: '<p>Choose your favorite player and try the bracket with friends.</p>' +
    '<p>' + 'word '.repeat(320) + '</p><p><a href="/en/quiz">Play a quiz</a></p>',
  created_at: '2026-11-01T00:00:00Z'
}));
const posts = sample.concat(Array.from({length: 24}, (_, i) => ({
  ...sample.find(r => r.language === 'en'), id: 5000+i, slug: 'post-' + i,
  title: 'Test ' + i
})));
const originalFetch = global.fetch;
const origin = 'https://www.onepickgame.com';

test('published translation IDs are unique and reciprocal', async () => {
  const seen = new Set();
  for (const group of groups) {
    const articles = Object.entries(group).map(([language,id]) => ({id, language, slug: language+'-'+id}));
    const db = { from: () => ({select: () => ({in: async (field,ids) => ({data: articles.filter(a => ids.includes(a.id))})})}) };
    for (const article of articles) {
      assert(langs.includes(article.language) && !seen.has(article.id));
      seen.add(article.id);
      assert.deepEqual(await seo.translations(db,article), Object.fromEntries(articles.map(a => [a.language,a.slug])));
    }
  }
  const sameSlug = {from: () => ({select: () => ({eq: async () => ({data:[
    {language:'ko',slug:'original'}, {language:'fr',slug:'other'}, {language:'en',slug:'original'}
  ]})})})};
  assert.deepEqual(await seo.translations(sameSlug,{id:99999,language:'ko',slug:'original'}),{ko:'original',en:'original'});
  assert.equal(Object.keys(require('../src/seo/blogCollection.json')).length, langs.length);
  for (const code of langs) assert(seo.collection(code).description.length > 25);
});

test('Express outputs real links, stable canonical, translated articles and full text', async t => {
  process.env.SUPABASE_URL=process.env.REACT_APP_SUPABASE_URL=process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.invalid';
  process.env.SUPABASE_ANON_KEY=process.env.REACT_APP_SUPABASE_ANON_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY='test-admin';
  if(process.env.BLOG_TEST_SHELL) {
    const shell=fs.readFileSync(process.env.BLOG_TEST_SHELL,'utf8');
    require('../seo-template.cjs').loadSeoTemplate = async () => shell;
  } else {
    require('../seo-template.cjs').loadSeoTemplate = async () =>
      '<html lang="ko"><head><title>Old</title><meta name="robots" content="index"></head><body><div id="root"><div class="loading-screen">Loading...</div></div></body></html>';
  }
  const calls=[];
  global.fetch=async (target,opts)=>{
    const url=new URL(String(target)), q=url.searchParams;
    assert.equal(url.hostname,'test.invalid');
    assert(url.pathname.endsWith('/blog_posts'));
    assert.equal(new Headers(opts.headers).get('authorization'),'Bearer test-anon');
    calls.push(q);
    let rows=posts.slice();
    for (const k of ['slug','language']) if(q.get(k)) rows=rows.filter(x=>'eq.'+x[k]===q.get(k));
    if (q.has('id')) rows=rows.filter(x=>q.get('id').match(/\d+/g).includes(String(x.id)));
    const offset=Number(q.get('offset')||0);
    rows=rows.slice(offset,offset+Number(q.get('limit')||100));
    if(new Headers(opts.headers).get('accept')?.includes('vnd.pgrst.object'))rows=rows[0]||null;
    return new Response(JSON.stringify(rows),{headers:{'Content-Type':'application/json'}});
  };
  const app=require('../server.js');
  const listener=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))});
  t.after(()=>{listener.close();global.fetch=originalFetch;});
  async function request(params, status=200) {
    const r=await originalFetch('http://127.0.0.1:'+listener.address().port+'/server.js?'+params);
    const html=await r.text();
    assert.equal(r.status,status,params);
    if(status!==200)return;
    const doc=new JSDOM(html).window.document;
    for(const sel of ['title','link[rel=canonical]','meta[name=description]','meta[name=robots]','h1']) assert.equal(doc.querySelectorAll(sel).length,1,sel);
    assert.equal(doc.documentElement.lang,r.headers.get('Content-Language'));
    assert(!doc.querySelector('meta[name=robots]').content.includes('noindex'));
    return doc;
  }
  const first=await request('seo=blog-list&lang=en');
  assert.equal(calls.length,1);
  assert.equal(first.querySelectorAll('li a').length,12);
  assert.equal(first.querySelector('nav a').href,origin+'/en/blog?page=2');
  assert.equal(first.querySelectorAll('link[hreflang]').length,21);
  const second=await request('seo=blog-list&lang=en&page=2');
  assert.equal(second.querySelector('link[rel=canonical]').href,origin+'/en/blog?page=2');
  assert.equal(second.querySelector('li a').href,origin+'/en/blog/post-11');
  assert.equal(second.querySelectorAll('link[hreflang]').length,0);
  const last=await request('seo=blog-list&lang=en&page=3');
  assert.equal(last.querySelectorAll('li a').length,1);
  assert.equal(last.querySelectorAll('nav a').length,1);
  await request('seo=blog-list&lang=en&page=4',404);
  const before=calls.length;
  const post=await request('seo=blog-post&lang=en&slug=en-guide');
  assert.equal(calls.length-before,2);
  assert.equal(post.querySelector('link[hreflang=ko]').href,origin+'/ko/blog/ko-guide');
  assert.equal(post.querySelector('link[hreflang=x-default]').href,origin+'/ko/blog/ko-guide');
  assert.equal(post.querySelector('link[rel=canonical]').href,origin+'/en/blog/en-guide');
  assert(post.title.includes('OnePick $& <guide>'));
  assert(post.querySelector('meta[name=description]').content.startsWith('Choose your favorite'));
  assert(post.querySelector('article a[href="/en/quiz"]'));
  assert.equal(JSON.parse(post.querySelector('script[data-rh][type="application/ld+json"]').textContent)['@type'],'BlogPosting');
  const arabic=await request('seo=blog-post&lang=ar&slug=ar-guide');
  assert.equal(arabic.documentElement.dir,'rtl');
  assert.equal(arabic.querySelector('link[hreflang=en]').href,origin+'/en/blog/en-guide');
  await request('seo=blog-post&lang=ar&slug=en-guide',404);
});
