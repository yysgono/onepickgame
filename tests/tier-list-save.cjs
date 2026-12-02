const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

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

function prepareSave(supabase, currentUser) {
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
