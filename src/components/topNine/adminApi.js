import { supabase } from '../../utils/supabaseClient';

const PAGE_SIZE = 1000;
const SOURCE = 'source_worldcup_id';

// A short page can be the server's row cap. Only trust a complete, unique
// set of IDs: a missing setting would look like an unchecked, untitled cup.
async function readAll(makeQuery, key, signal) {
  const rows = new Map();
  let total;
  do {
    const offset = rows.size;
    const query = makeQuery().order(key, {ascending: true}).range(offset, offset + PAGE_SIZE - 1);
    const {data, count, error} = await (signal ? query.abortSignal(signal) : query);
    if (error) throw error;
    if (!Array.isArray(data) || !Number.isSafeInteger(count) || count < 0 ||
        (total !== undefined && total !== count) || offset + data.length > count ||
        (!data.length && offset < count)) {
      throw Error('목록 전체를 확인할 수 없어요. 다시 불러와 주세요.');
    }
    total = count;
    for (const row of data) {
      if (!row?.[key] || rows.has(row[key])) throw Error('목록이 바뀌었어요. 다시 불러와 주세요.');
      rows.set(row[key], row);
    }
  } while (rows.size < total);
  return rows;
}

function validTitles(titles) {
  return titles && typeof titles === 'object' && !Array.isArray(titles) &&
    Object.values(titles).every(value => typeof value === 'string');
}

export async function loadAdminSources(signal) {
  const [settings, cups] = await Promise.all([
    readAll(() => supabase.from('top_nine_templates')
      .select('source_worldcup_id,title_translations,enabled,sort_order,topic', {count: 'exact'}), SOURCE, signal),
    readAll(() => supabase.from('worldcups')
      .select('id,title,title_translations,category,created_at', {count: 'exact'})
      .is('deleted_at', null), 'id', signal)
  ]);
  return Array.from(cups.values(), cup => {
    const saved = settings.get(cup.id);
    if (saved && !validTitles(saved.title_translations)) throw Error('저장된 구절판 번역을 확인할 수 없어요.');
    return {
      ...cup, source_worldcup_id: saved?.source_worldcup_id, enabled: Boolean(saved?.enabled),
      sort_order: saved?.sort_order ?? 0, topic: saved?.topic || 'games',
      top_nine_title_translations: saved?.title_translations ?? {}
    };
  });
}

export async function loadAdminRows(signal) {
  const [rows, thumbs] = await Promise.all([
    loadAdminSources(signal),
    readAll(() => supabase.from('top_nine_thumbnails')
      .select('source_worldcup_id,image_url', {count: 'exact'}), SOURCE, signal)
  ]);
  return rows.map(row => ({...row, thumbnail: thumbs.get(row.id)?.image_url || ''}));
}

function sameTitles(left, right) {
  // The save RPC trims values and omits deliberately cleared languages.
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every(key => (left[key] || '').trim() === (right[key] || '').trim());
}

export async function saveAdminRows(payload, baseline) {
  // The RPC replaces the entire translation object, even for order-only edits.
  // Check just the affected presets. Keep the URL short on large reorders.
  const ids = payload.map(row => row.source_worldcup_id);
  const latest = await readAll(() => {
    const query = supabase.from('top_nine_templates')
      .select('source_worldcup_id,title_translations', {count: 'exact'});
    return ids.length <= 100 ? query.in(SOURCE, ids) : query;
  }, SOURCE);
  for (const row of payload) {
    const id = row.source_worldcup_id;
    const before = JSON.parse(baseline.get(id) || 'null')?.title_translations;
    const stored = latest.has(id) ? latest.get(id).title_translations : {};
    if (!validTitles(before) || !validTitles(stored) || !validTitles(row.title_translations) ||
        Object.keys(before).some(key => !Object.hasOwn(row.title_translations, key))) {
      throw Error('번역이 누락되어 저장을 중단했어요. 목록을 다시 불러와 주세요.');
    }
    if (!sameTitles(stored, before) && !sameTitles(stored, row.title_translations)) {
      throw Error('다른 곳에서 제목이 수정됐어요. 편집 내용을 복사하고 새로고침해 주세요.');
    }
  }
  const {data, error} = await supabase.rpc('save_top_nine_templates', {p_templates: payload});
  if (error) throw error;
  if (data !== payload.length) throw Error('저장된 건수를 확인할 수 없어요. 목록을 다시 불러와 주세요.');
}
