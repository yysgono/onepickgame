'use strict';

const { loadBoardTitleSources } = require('./src/components/topNine/localizedTitle.cjs');

// Compact IDs are positions used for SEO only. The editor and rankings keep
// their original identifiers. Older rows without a thumbnail retain full media.
async function tierPreview(client, service, id) {
  if (service) {
    try {
      const { data, error } = await service.rpc('opg_tier_preview_v2', { p_id: id });
      if (!error && data === null) return { data: null };
      if (!error && data?.id === id.toLowerCase() && Object.hasOwn(data, '_authorNickname') &&
          Object.hasOwn(data, '_sourcePreset')) {
        if (Object.hasOwn(data, 'candidates')) return { data, joined: true };
        const { _names, _same, ...tier } = data;
        if (Array.isArray(_names) && _names.length && _names.every(name => typeof name === 'string') &&
            Array.isArray(_same) && tier.thumbnail_url && tier.tiers) {
          tier.candidates = _names.map((name, id) => ({ id, name }));
          if (_same.length) tier.tier_labels = { ...tier.tier_labels };
          if (_same.includes('title')) tier.tier_labels._titleTranslations = tier.title_translations;
          if (_same.includes('description')) tier.tier_labels._descriptionTranslations = tier.description_translations;
          return { data: tier, joined: true };
        }
      }
    } catch { /* keep the previous projection during rollback or schema reload */ }
  }
  return tierPage(client, service, id);
}

// Only the server can call this read-only function. Keep the original reads
// available during schema refreshes, rollbacks and local development.
async function tierPage(client, service, id) {
  if (service) {
    try {
      const { data, error } = await service.rpc('tier_public_seo_v1', { p_id: id });
      if (!error && data === null) return { data: null };
      if (!error && data?.id === id.toLowerCase() && Object.hasOwn(data, '_authorNickname') &&
          Object.hasOwn(data, '_sourcePreset') && Object.hasOwn(data, 'candidates')) {
        return { data, joined: true };
      }
    } catch { /* fall through to the original query */ }
  }
  return client.from('tier_lists')
    .select('id,user_id,guest_nickname,title,description,title_translations,description_translations,original_language,thumbnail_url,candidate_count,candidates,tiers,updated_at,category,source_worldcup_id,tier_labels')
    .is('deleted_at', null).eq('id', id).maybeSingle();
}

// Both relations use source_worldcup_id as their primary key. A missing
// child is valid and must never filter out the parent (left embedding).
function child(value) {
  if (Array.isArray(value)) {
    if (value.length > 1) throw Error('Unexpected template relation');
    return value[0] ?? null;
  }
  if (value === null || (value && typeof value === 'object')) return value;
  throw Error('Missing template relation');
}

async function boardSources(client, board) {
  try {
    const { data, error } = await client.from('worldcups')
      .select('id,title,title_translations,original_language,settings:top_nine_templates(title_translations)')
      .in('id', board.source_worldcup_ids).is('deleted_at', null);
    if (!error && Array.isArray(data)) {
      return data.map(({ settings, ...cup }) => ({
        ...cup, top_nine_title_translations: child(settings)?.title_translations,
      }));
    }
  } catch { /* use separate title queries below */ }
  const sources = await loadBoardTitleSources(client, [board]);
  // The fallback tolerates unavailable translations. Render it for this
  // request, but do not persist a potentially incomplete page on the CDN.
  Object.defineProperty(sources, 'partial', {value:true});
  return sources;
}

async function templateData(client, id, tier, editorOnly) {
  const fields = editorOnly
    ? 'id,title,title_translations,original_language,is_tier_preset,tier_preset_title_translations'
    : 'id,title,title_translations,original_language,data,category' +
      (tier ? ',is_tier_preset,tier_preset_title_translations' : '');
  const read = columns => client.from('worldcups').select(columns)
    .eq('id', id).is('deleted_at', null).maybeSingle();
  const intros = tier ? 'tier_template_intros' : 'top_nine_template_intros';
  if (editorOnly) return [await read(fields), { data: null }, { data: null }];
  try {
    const { data, error } = await read(fields + ',intro:' + intros + '(candidate_sources)' +
      (tier ? '' : ',settings:top_nine_templates(title_translations,enabled)'));
    if (!error && data === null) return [{ data: null }, { data: null }, { data: null }];
    if (!error && data?.id === id.toLowerCase()) {
      const { intro, settings, ...cup } = data;
      return [{ data: cup }, { data: tier ? null : child(settings) }, { data: child(intro) }];
    }
  } catch { /* fall back if embedded relations are unavailable */ }
  return Promise.all([
    read(fields),
    tier ? { data: null } : client.from('top_nine_templates').select('title_translations,enabled')
      .eq('source_worldcup_id', id).maybeSingle(),
    client.from(intros).select('candidate_sources').eq('source_worldcup_id', id).maybeSingle(),
  ]);
}

module.exports = { tierPage, tierPreview, boardSources, templateData };
