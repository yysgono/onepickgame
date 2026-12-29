const {test}=require('node:test');
const assert=require('node:assert/strict');
const read=require('../src/utils/publicCardRead');
const home=require('../src/seo/platformHomeData');
const url='/api/content-discovery?kind=tier&lang=ko';
const json=(payload,cache='public, max-age=0, s-maxage=60')=>Response.json(payload,{headers:{'Cache-Control':cache}});
const reusable=v=>Array.isArray(v?.links)&&v.links.length;

test('same cards share an anonymous request, cancellation is per consumer',async()=>{
  let calls=0, release, shared;
  const fetcher=(_,options)=>{
    calls++; shared=options.signal;
    assert.equal(options.credentials,'omit');
    return new Promise(resolve=>{release=resolve;});
  };
  const controller=new AbortController();
  const first=read(fetcher,url,{signal:controller.signal,reusable});
  const second=read(fetcher,url,{reusable});
  controller.abort();
  await assert.rejects(first,{name:'AbortError'});
  assert(!shared.aborted);
  release(json({links:[1]}));
  assert.deepEqual(await second,{links:[1]});
  await read(fetcher,url,{reusable});
  assert.equal(calls,1);
  assert.throws(()=>read(fetcher,'/api/admin',{reusable}));
});

test('no-store, private, empty, offline and manual retries are never served as cached successes',async()=>{
  let calls=0;
  const fetcher=async()=>{
    calls++;
    if(calls===1)throw Error('offline');
    if(calls===2)return json({links:[1]},'private');
    if(calls===3)return json({links:[1]},'no-store');
    if(calls===4)return json({links:[]});
    return json({links:[calls]});
  };
  await assert.rejects(read(fetcher,url,{reusable}));
  for(let i=0;i<4;i++)await read(fetcher,url,{reusable});
  assert.deepEqual(await read(fetcher,url,{reusable}),{links:[5]});
  assert.deepEqual(await read(fetcher,url,{reusable,refresh:true}),{links:[6]});
});

test('public home pagination is bounded by language, kind, offset, limit and 30 seconds',async t=>{
  t.mock.timers.enable({apis:['Date'],now:1000});
  const calls=[];
  const fetch=async url=>{
    calls.push(url);
    const q=new URL(url,'https://example.test').searchParams;
    const data=home.empty(q.get('lang'));
    data.groups.find(g=>g.kind===q.get('kind')).unavailable=false;
    return json(data);
  };
  const page=options=>home.load({lang:'ko',kind:'tier',offset:5,limit:5,fetch,...options});
  await page(); await page(); assert.equal(calls.length,1);
  for(const arg of [{lang:'en'},{kind:'quiz'},{offset:10},{limit:10}])await page(arg);
  assert.equal(calls.length,5);
  t.mock.timers.tick(30000);
  await page();
  assert.equal(calls.length,6);
});
