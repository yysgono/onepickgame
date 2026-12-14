const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { getTierTitleTranslations, getTierListDetailSeo } = require('../src/seo/tierDetailSeo');
const { localizeTierClone, authoredTierTitle } = require('../src/utils/localizeTierClone.js');
const { isDuplicateTitle } = require('../src/components/topNine/publicTitle.js');
const { localizedTierCardTitle } = require('../src/seo/tierCardTitles');

const source = fs.readFileSync('src/components/TierListMaker.js', 'utf8');
const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
let saveCallback;
traverse(ast, {
  VariableDeclarator({ node }) {
    if (node.id.name === 'saveTierList') {
      const callback = node.init.arguments[0];
      saveCallback = source.slice(callback.start, callback.end);
    }
  },
});
assert.ok(saveCallback, 'TierListMaker must provide a save callback');

function prepareSave(supabase, currentUser, overrides = {}) {
  const candidate = { id: 7, _tierKey: 'candidate-7', name: 'Candidate' };
  const events = { errors: [], saving: [], locations: [] };
  const bindings = {
    supabase,
    currentUser,
    saving: false,
    setSaveError: message => events.errors.push(message),
    setSaving: value => events.saving.push(value),
    navigate: location => events.locations.push(location),
    tierListTitle: ' My tier list ',
    tierListDescription: ' My description ',
    isPresetEntry: false,
    originalContentLanguage: 'en',
    titleTranslations: {},
    TITLE_TRANSLATION_LANGUAGES: [],
    text: { saveFailed: 'Save failed' },
    allCandidates: [candidate],
    placedCount: 1,
    editingTierListId: null,
    cloneTierListId: null,
    authoredTierTitle,
    isDuplicateTitle,
    crypto: { randomUUID: () => 'new-tier' },
    getUserOrGuestId: async () => ({ user_id: currentUser?.id, guest_id: 'guest-1' }),
    TIERS: ['S'],
    tierItems: { S: [candidate] },
    onePick: candidate,
    isLocalCandidate: () => false,
    checkGuestPhotos: files => assert.deepEqual(files, []),
    beginGuestImageUpload: async (kind, files) => {
      assert.equal(kind, 'tier');
      assert.deepEqual(files, []);
      return null;
    },
    guestNickname: ' Guest ',
    guestPassword: 'test-password',
    guestEditPassword: 'test-password',
    loadedDescriptionRef: { current: '' },
    tierLabels: {},
    normalizeTags: () => [],
    sourceWorldcupId: null,
    customPresetName: '',
    customPresetTitle: false,
    fromSourceCandidates: false,
    fromWorldcupSearch: false,
    selectedCategory: 'game',
    sessionStorage: { removeItem() {} },
    CLONE_STORAGE_KEY: 'clone',
    EDIT_STORAGE_KEY: 'edit',
    TIER_BUILDER_UI_STORAGE_KEY: 'builder',
    completeGuestImageUpload: async () => {},
    cancelGuestImageUpload: async () => {},
    guestUploadCopy: { en: {} },
    console: { error() {} },
    lang: 'en',
    ...overrides,
  };
  const save = new Function(...Object.keys(bindings), `return (${saveCallback});`)(
    ...Object.values(bindings),
  );
  return { save, events };
}

test('member tier-list save persists rankings and opens the saved result', async () => {
  let saved;
  const supabase = {
    from(table) {
      assert.equal(table, 'tier_lists');
      return {
        insert([row]) {
          saved = row;
          return {
            select: () => ({
              single: async () => ({ data: { id: 'saved-tier' }, error: null }),
            }),
          };
        },
      };
    },
  };
  const { save, events } = prepareSave(supabase, { id: 'member-1' });
  await save();
  assert.equal(saved.user_id, 'member-1');
  assert.equal(saved.title, 'My tier list');
  assert.equal(saved.description, 'My description');
  assert.deepEqual(saved.tiers, { S: ['7'], ONE_PICK: '7' });
  assert.equal(saved.candidates[0].id, '7');
  assert.deepEqual(events.locations, ['/en/tier-list/saved-tier']);
  assert.deepEqual(events.errors, ['']);
  assert.deepEqual(events.saving, [true, false]);
});

test('guest tier-list save uses its RPC and stays on the editor when saving fails', async () => {
  let payload;
  const supabase = {
    async rpc(name, params) {
      assert.equal(name, 'create_guest_tier_list');
      payload = params;
      return { data: null, error: new Error('Database unavailable') };
    },
  };
  const { save, events } = prepareSave(supabase, null);
  await save();
  assert.equal(payload.p_guest_id, 'guest-1');
  assert.equal(payload.p_guest_nickname, 'Guest');
  assert.deepEqual(payload.p_tiers, { S: ['7'], ONE_PICK: '7' });
  assert.deepEqual(events.locations, []);
  assert.deepEqual(events.errors, ['', 'Save failed: Database unavailable']);
  assert.deepEqual(events.saving, [true, false]);
});

test('editing the Korean title preserves translations from both stored maps', async () => {
  const tier = {
    title_translations: { ko: '예전 제목', en: 'Existing English title', ja: '' },
    tier_labels: { _originalLanguage: 'ko', _titleTranslations: { ja: '日本語タイトル', fr: 'Titre français' } },
  };
  assert.deepEqual(getTierTitleTranslations({ ...tier, title_translations: {} }),
    { ja: '日本語タイトル', fr: 'Titre français' });
  const overrides = {
    editingTierListId: 'saved-tier',
    originalContentLanguage: 'ko',
    tierListTitle: '수정한 제목',
    tierLabels: tier.tier_labels,
    titleTranslations: getTierTitleTranslations(tier),
    lang: 'ko',
  };
  const translated = {
    ko: '수정한 제목', en: 'Existing English title', ja: '日本語タイトル', fr: 'Titre français',
  };
  const memberDb = {
    from(table) {
      assert.equal(table, 'tier_lists');
      return {
        update(row) {
          assert.deepEqual(row.title_translations, translated);
          assert.deepEqual(row.tier_labels._titleTranslations, translated);
          return { eq() { return this; }, select() { return this; },
            single: async () => ({ data: { id: 'saved-tier' }, error: null }) };
        },
      };
    },
  };
  const member = prepareSave(memberDb, { id: 'member-1' }, overrides);
  await member.save();
  assert.deepEqual(member.events.locations, ['/ko/tier-list/saved-tier']);

  const guestDb = {
    async rpc(name, params) {
      assert.equal(name, 'update_guest_tier_list');
      assert.deepEqual(params.p_title_translations, translated);
      assert.deepEqual(params.p_tier_labels._titleTranslations, translated);
      return { error: null };
    },
  };
  const guest = prepareSave(guestDb, null, overrides);
  await guest.save();
  assert.deepEqual(guest.events.locations, ['/ko/tier-list/saved-tier']);
});

test('a localized clone replaces the original author once in every language and in SEO', async () => {
  const languages = Object.keys(require('../src/seo/tierDetailSeoCopy.json'));
  const translations = Object.fromEntries(languages.map(code => [code, code + ' - Season 2 - 원작자']));
  const original = {
    title: translations.ko, sourceAuthor: '원작자', source_worldcup_id: 'cup',
    title_translations: translations,
    tier_labels: { _originalLanguage: 'ko', _customPublicTitle: translations.ko },
  };
  const clone = localizeTierClone(original, 'en', 'ko', {
    description: '설명', description_translations: { en: 'Description' },
  });
  assert.equal(clone.title, 'en - Season 2');
  assert.equal(clone.description, 'Description');
  assert.equal(clone.tier_labels._originalLanguage, 'en');
  assert.equal(clone.tier_labels._customPublicTitle, undefined);
  assert.equal(original.title_translations.ko, 'ko - Season 2 - 원작자');
  let saved;
  const db = {
    from(table) {
      if (table === 'public_member_names') return {
        select() { return this; }, eq(key, id) { assert.equal(id, 'new-user'); return this; },
        maybeSingle: async () => ({ data: { nickname: '새작가' } }),
      };
      assert.equal(table, 'tier_lists');
      return { insert([row]) {
        saved = row;
        return { select: () => ({ single: async () => ({ data: { id: 'copy' } }) }) };
      } };
    },
  };
  const { save, events } = prepareSave(db, { id: 'new-user' }, {
    cloneTierListId: 'old', tierListTitle: clone.title, titleTranslations: clone.title_translations,
    tierLabels: clone.tier_labels, sourceWorldcupId: 'cup', sourcePresetName: 'Season 2',
  });
  await save();
  assert.deepEqual(events.locations, ['/en/tier-list/copy']);
  assert.equal(saved.title, 'en - Season 2 - 새작가');
  assert.equal(saved.source_worldcup_id, 'cup');
  for (const code of languages) {
    const expected = code + ' - Season 2 - 새작가';
    assert.equal(saved.title_translations[code], expected);
    assert.equal(saved.tier_labels._titleTranslations[code], expected);
    assert.equal(localizedTierCardTitle(saved, [], code), expected);
    assert.equal(getTierListDetailSeo(saved, code, '새작가').name, expected);
    assert.equal(getTierListDetailSeo(saved, code).name, expected);
  }
  const next = localizeTierClone(saved, 'ja', 'en');
  assert.equal(next.title, 'ja - Season 2');
  assert.equal(next.title_translations.ko, 'ko - Season 2');
});

test('old generated copy markers are removed without guessing at ordinary title separators', () => {
  const old = {
    sourceAuthor: 'second', title: 'Rock - Pop - first · 0123abcdef · abcdef0123',
    tier_labels: { _sourcePresetName: 'Rock - Pop', _presetTitleTranslationsSaved: true },
  };
  assert.equal(localizeTierClone(old, 'en', 'en').title, 'Rock - Pop');
  assert.equal(localizeTierClone({ title: 'Rock - Pop', sourceAuthor: 'someone' }, 'en', 'en').title, 'Rock - Pop');
  assert.equal(localizeTierClone({ title: 'K-POP - Top 10 (20261215)' }, 'ko', 'ko').title, 'K-POP - Top 10 (20261215)');
});

test('guest copies clear the previous guest and legacy codes without dropping hyphenated topics', async () => {
  const clone = localizeTierClone({
    guest_nickname: 'A - B', title: 'K-POP - 2세대 - A - B (01ab23cd) · 0123abcdef',
    title_translations: { en: '' }, tier_labels: { _titleTranslations: { en: 'K-POP - Generation 2' } },
  }, 'ja', 'ko');
  assert.equal(clone.title, 'K-POP - 2세대');
  assert.equal(clone.guest_nickname, '');
  assert.equal(clone.tier_labels._originalLanguage, 'ko');
  const attempts = [];
  const db = { async rpc(name, args) {
    assert.equal(name, 'create_guest_tier_list');
    attempts.push(structuredClone(args));
    return attempts.length === 1
      ? { error: { message: 'duplicate key for title' } } : { data: 'guest-result' };
  } };
  const { save, events } = prepareSave(db, null, {
    cloneTierListId: 'old', tierListTitle: clone.title, titleTranslations: clone.title_translations,
    guestNickname: '여름', originalContentLanguage: 'ko', tierLabels: clone.tier_labels,
  });
  await save();
  assert.deepEqual(events.locations, ['/en/tier-list/guest-result']);
  assert.deepEqual(attempts.map(row => row.p_title), ['K-POP - 2세대 - 여름', 'K-POP - 2세대 (2) - 여름']);
  assert.equal(attempts[1].p_guest_nickname, '여름');
  assert.equal(attempts[1].p_title_translations.en, 'K-POP - Generation 2 (2) - 여름');
  assert.deepEqual(attempts[1].p_tier_labels._titleTranslations, attempts[1].p_title_translations);
});

test('template titles and authored translations respect the limit and keep one complete suffix', async () => {
  assert.equal(authoredTierTitle('A - B - Guest', 'Guest'), 'A - B - Guest');
  const long = authoredTierTitle('🎵'.repeat(80), '닉네임', ' (2)');
  assert.equal(Array.from(long).length, 80);
  assert.ok(long.endsWith(' (2) - 닉네임'));
  let saved;
  const { save } = prepareSave({ async rpc(name, args) {
    saved = args;
    return { data: 'preset-result' };
  } }, null, {
    isPresetEntry: true, editablePresetTitle: 'A - B', presetTitleTranslations: { ko: '에이 - 비' },
  });
  await save();
  assert.equal(saved.p_title, 'A - B - Guest');
  assert.equal(saved.p_title_translations.ko, '에이 - 비');
  assert.equal(saved.p_tier_labels._titleAuthor, 'Guest');
});
