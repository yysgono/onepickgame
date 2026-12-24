const assert = require('node:assert/strict');
const {test} = require('node:test');
const titles = require('../src/utils/contentTitle.js');
const intro = require('../src/components/topNine/templateIntro.cjs');
const boards = require('../src/components/topNine/localizedBoardTitleCore.js');
const tiers = require('../src/seo/tierDetailSeo.js');
const cards = require('../src/seo/tierCardTitles.js');
const quiz = require('../src/seo/quizSeo.cjs');
const langs = Object.keys(require('../src/components/topNine/copy.json'));
const sourceId = '11111111-1111-4111-8111-111111111111';
test('20 original languages and all target languages use dedicated, source, original order', () => {
  for (const original of langs) {
    const source = {id:sourceId, original_language:original, title:'Source original',
      title_translations:Object.fromEntries(langs.map(lang=>[lang,'Source '+lang])),
      top_nine_title_translations:{[original]:'Dedicated original'},
      tier_preset_title_translations:{[original]:'Dedicated original'}};
    source.title_translations[original] = source.title;
    for (const lang of langs) {
      const expected = lang === original ? 'Dedicated original' : 'Source '+lang;
      assert.equal(intro.templatePageTitle(source,lang),expected);
      assert.equal(intro.templatePageTitle(source,lang,'tier'),expected);
      for (const kind of ['nine','tier']) {
        const ownField=kind==='nine'?'top_nine_title_translations':'tier_preset_title_translations';
        const dedicated={...source,[ownField]:{...source[ownField],[lang]:'Dedicated '+lang}};
        assert.equal(titles.templateTitle(dedicated,kind,lang),'Dedicated '+lang);
        const untranslated={...source,title_translations:{}};
        assert.equal(titles.templateTitle(untranslated,kind,lang),'Dedicated original');
      }
      const record={title:'Work original',original_language:original,title_translations:{},_titleSources:[source]};
      assert.equal(titles.workTitle(record,lang),lang===original?'Work original':'Source '+lang);
      assert.equal(titles.workTitle({...record,_titleSources:[]},lang),'Work original');
    }
  }
});
test('missing, whitespace, serialized and stale original translation values are safe', () => {
  const source={title:'原文',original_language:'ja',title_translations:'{"en":"English","ja":"Old"}',top_nine_title_translations:'{"en":" ","ja":"専用"}'};
  assert.equal(titles.worldcupTitle(source,'ja'),'原文');
  assert.equal(titles.worldcupTitle(source,'fr'),'原文');
  assert.equal(titles.templateTitle(source,'nine','en'),'English');
  assert.equal(titles.templateTitle(source,'nine','fr'),'専用');
  assert.equal(titles.templateTitle(null,'nine','fr'),'');
  assert.equal(titles.worldcupTitle({title:'Original',title_translations:'broken'},'ko'),'Original');
});
test('saved public board and tier titles retain authors and originals when targets are missing', () => {
  const source={id:sourceId,title:'Source',original_language:'ja',title_translations:{en:'Worldcup English'},
    top_nine_title_translations:{ja:'専用'},tier_preset_title_translations:{ja:'専用'}};
  const board={title:'専用 - admin',sourceIds:[sourceId]};
  assert.equal(boards.localizedBoardTitle(board,[source],'en'),'Worldcup English - admin');
  assert.equal(boards.localizedBoardTitle(board,[source],'fr'),'専用 - admin');
  const tier={title:'専用 - admin',source_worldcup_id:sourceId,original_language:'ja',tier_labels:{},_sourcePreset:source};
  assert.equal(cards.localizedTierCardTitle(tier,[source],'en'),'Worldcup English - admin');
  assert.equal(cards.localizedTierCardTitle(tier,[source],'fr'),'専用 - admin');
  assert.equal(tiers.getTierPublicTitle({...tier,tier_labels:{_presetTitleTranslationsSaved:true}},'en','admin'),'Worldcup English - admin');
  for(const lang of langs)assert.deepEqual(tiers.getTierListDetailLanguages(tier,lang).sort(),[...langs].sort());
});
test('quiz title fallback does not expand allowed quiz languages', () => {
  const row={id:sourceId,title:'Quiz original',original_language:'ja',content_languages:['ja'],
    _titleSources:[{title:'Worldcup',original_language:'ja',title_translations:{en:'Source English'}}]};
  assert.equal(quiz.getQuizSeo('en',row).name,'Source English');
  assert.equal(quiz.getQuizSeo('fr',row).name,'Quiz original');
  assert.deepEqual(quiz.quizLanguages(row),['ja']);
});

test('source metadata lookup preserves ordering and degrades to saved titles on read failure', async () => {
  const row={title:'Saved',source_worldcup_ids:[sourceId]};
  const client={from(){return {select(){return this;},is(){return this;},in(){return Promise.resolve({data:[{id:sourceId,title:'Source',title_translations:{fr:'Source fr'}}]});}};}};
  const [enriched]=await titles.enrichWorkTitles(client,[row]);
  assert.equal(titles.workTitle(enriched,'fr'),'Source fr');
  assert.equal(row._titleSources,undefined);
  const failed={from(){throw Error('offline');}};
  assert.deepEqual(await titles.enrichWorkTitles(failed,[row]),[row]);
  assert.deepEqual(await titles.enrichWorkTitles(failed,[{title:'Old',source_worldcup_ids:'broken'}]),[{title:'Old',source_worldcup_ids:'broken'}]);
});

test('legacy publisher boards use the configured translation only for the verified title and source',()=>{
  const legacy=[
    ['5b07442b-cd0e-467d-80c6-e5b1d5c2d37a','1b29fad9-57c6-4124-ae96-7ee22f7677a6','여자 아나운서 최애 구절판 - admin',false],
    ['f6d5e8b0-ea2e-4f9c-84a7-9b3e0db7fed9','16c905bf-852c-470e-b711-f7bfa0110011','기상캐스터 최애 구절판 - admin',true],
  ];
  for(const [id,source,title,custom] of legacy){
    const board={id,title,source_worldcup_ids:[source],title_is_custom:custom};
    const labels=Object.fromEntries(langs.map(l=>[l,'Localized '+l]));
    const sources=[{id:source,top_nine_title_translations:labels}];
    for(const lang of langs){
      const expected=lang==='ko'?title:labels[lang]+' - admin';
      assert.equal(boards.localizedBoardTitle(board,sources,lang),expected);
      assert.equal(boards.localizedBoardTitle({id,title,sourceIds:[source],titleIsCustom:custom},sources,lang),expected);
    }
    assert.equal(boards.localizedBoardTitle({...board,title:'My own title'},sources,'en'),'My own title');
    assert.equal(boards.localizedBoardTitle({...board,id:'other',title_is_custom:true},sources,'en'),title);
    assert.equal(boards.localizedBoardTitle({...board,source_worldcup_ids:['other']},sources,'en'),title);
    assert.equal(boards.localizedBoardTitle(board,[],'en'),title);
  }
});
