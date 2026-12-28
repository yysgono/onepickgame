import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateLanguageSitemap, generateSitemapIndex} from '../scripts/generate-sitemap.mjs';
import paths from '../src/seo/sitePaths.js';
import directory from '../src/seo/worldcupDirectory.js';
import listSeo from '../src/seo/listSeo.js';
import home from '../src/seo/platformHome.js';
import modes from '../src/seo/platformModes.js';
import entry from '../src/seo/worldcupEntryInfo.cjs';
import links from '../src/seo/detailLinks.js';
import meta from '../src/seo/worldcupMetadata.js';
import boards from '../src/components/topNine/boardDescription.cjs';

const origin = 'https://www.onepickgame.com';
const cup = {id:'a1111111-1111-4111-8111-111111111111', category:'game', title:'게임 캐릭터', original_language:'ko',
  data:[{name:'후보 하나'},{name:'후보 둘'}]};
const locations = xml => Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);

test('language maps retain the hubs, pagination and results while each live feed owns its details', () => {
  const index = locations(generateSitemapIndex());
  assert.equal(paths.LANGUAGES.length, 20);
  assert.equal(index.length, new Set(index).size);
  for (const name of ['worldcups','quizzes','tier-lists-1','tier-templates','top-nine-1','top-nine-templates']) {
    assert.ok(index.includes(origin + '/sitemap-' + name + '.xml'));
  }
  const cups = [cup,...Array.from({length:directory.PAGE_SIZE}, (_, i) => ({id:String(i+1)}))];
  const all = new Set();
  for (const lang of paths.LANGUAGES) {
    assert.ok(index.includes(origin + '/sitemaps/sitemap-' + lang + '-v2.xml'));
    const page = locations(generateLanguageSitemap(lang,cups));
    for (const url of page) {
      assert.ok(!all.has(url), url);
      all.add(url);
      assert.doesNotMatch(url, /\/(select-round|tier-list|mytop9|quiz)\/|\/quiz$|[?&](sort|search|creator|q|source|mine)=/);
    }
    for (const url of [paths.siteHome(lang),paths.worldcupHome(lang),paths.worldcupHome(lang)+'?page=2',
        '/'+lang+'/category/game','/'+lang+'/result/'+cup.id]) assert.ok(page.includes(origin+url),url);
  }
});

test('filters stay usable without indexing a second copy of a directory', () => {
  for (const name of ['creator','search','focus','q','tag']) {
    assert.equal(directory.hasDirectoryFilters({[name]:['','x']}),true);
    assert.equal(directory.hasDirectoryFilters(new URLSearchParams(name+'=')),true);
  }
  assert.equal(directory.hasDirectoryFilters({page:'2',utm_source:'google'}),false);
  for(const kind of ['tier-list','quiz']) {
    for (const filter of ['?source=x','?source=&source=x','?q=','?creator=x','?search=x']) {
      assert.equal(listSeo.getListSeo(kind,'ko',filter).indexable,false);
    }
    assert.equal(listSeo.getListSeo(kind,'ko','?category=game').indexable,true);
  }
});

test('real localized links appear in the initial HTML for every language and exclude duplicate games', () => {
  for (const lang of paths.LANGUAGES) {
    const data = home.empty(lang), base='/'+lang;
    const recent={href:base+'/select-round/'+cup.id,label:'A & B'};
    const template={href:base+'/tier-list/create/'+cup.id,label:'Template'};
    data.recentGames=[recent,recent,{...recent,href:recent.href+'?search=filtered'}];
    data.groups.find(g=>g.kind==='tier').rows=[{href:base+'/tier-list/result-id',label:'Result',template}];
    const html=home.render(data,lang);
    const hub=links.worldcupHubLink(lang);
    assert.equal(hub.href,paths.worldcupHome(lang));
    assert.ok(hub.label && html.includes('href="'+hub.href+'"'));
    assert.ok(html.includes('href="'+template.href+'"'));
    assert.equal(html.split('href="'+recent.href+'"').length-1,1);
    assert.ok(html.includes('A &amp; B'));
    assert.ok(entry.renderWorldcupEntryInfo(cup,lang,origin).includes('href="'+origin+hub.href+'"'));
    const group={kind:'worldcup',rows:[recent]};
    assert.deepEqual(modes.homeLinks(group,lang,data.recentGames).links,[]);
    assert.deepEqual(modes.homeLinks(group,lang,null).links,[]);
  }
});

test('manual descriptions are preserved and empty descriptions still select real candidates', () => {
  const manual='직접 작성한 설명입니다.';
  for(const view of ['entry','result']) {
    assert.equal(meta.worldcupDescription({...cup,description:manual},'ko',view),manual);
    assert.match(meta.worldcupDescription({...cup,description:''},'ko',view,[{name:'대표 후보 둘'}]),/대표 후보 둘/);
    assert.match(meta.worldcupDescription(cup,'ko',view),/후보 하나/);
  }
  assert.ok(Array.from(meta.worldcupPageTitle('긴 이름 '.repeat(28),'ko')).length<=70);
});

test('custom, hidden and unlisted names are excluded from the public title suffix', () => {
  const label='나의 구절판', board={show_names:true,slots:[{name:'동백'},{name:'단풍'}]};
  assert.match(boards.boardSearchTitle(label,board,'ko'),/동백, 단풍/);
  for (const flags of [{show_names:false},{unlisted:true},{title_is_custom:true},{titleIsCustom:true}]) {
    assert.equal(boards.boardSearchTitle(label,{...board,...flags},'ko'),label);
  }
});
test('only published tier templates get a direct link from the featured results', async () => {
  const secondary = {...cup,id:'b1111111-1111-4111-8111-111111111111',is_tier_preset:false};
  const rows = {
    worldcups:[{...cup,is_tier_preset:true},secondary],
    tier_list_home_cards:[cup,secondary].map(item => ({
      id:item.id, title:item.title, source_worldcup_id:item.id,
      tier_labels:{_originalLanguage:'ko'},candidates:[],tiers:[]
    }))
  };
  const client = {from(table) {
    const query={data:rows[table] || [],error:null};
    for(const name of ['select','order','range','is','in','abortSignal']) query[name]=()=>query;
    return query;
  }};
  const data=await home.load(client,'ko',{kind:'tier'});
  const tier=data.groups.find(group=>group.kind==='tier');
  assert.equal(tier.rows.length,2);
  assert.deepEqual(modes.featuredTemplates(tier).map(link=>link.href),['/ko/tier-list/create/'+cup.id]);
});
