'use strict';

// Only concurrent anonymous page renders share work. Never retain finished reads.
const pendingByClient = new WeakMap();
const resultFields = 'id,title,title_translations,description,description_translations,original_language,data';
const entryFields = resultFields + ',category,is_tier_preset,tier_preset_title_translations';

function shared(client, key, load) {
  let pending = pendingByClient.get(client);
  if (!pending) {
    pending = new Map();
    pendingByClient.set(client, pending);
  }
  if (!pending.has(key)) {
    pending.set(key, Promise.resolve().then(load).finally(() => pending.delete(key)));
  }
  return pending.get(key);
}

async function preview(service, id) {
  const { data, error } = await service.rpc('opg_cup_preview_v1', { p_id: id });
  if (error) throw error;
  if (data === null) return null;
  if (data?.id !== id || !Object.hasOwn(data, 'title')) throw Error('Invalid cup');
  if (Object.hasOwn(data, 'data')) return data;
  const { _prefix, _items, ...cup } = data;
  if (!_prefix || typeof _prefix !== 'string' || !Array.isArray(_items) || !_items.length) {
    throw Error('Incomplete cup');
  }
  cup.data = _items.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2) throw Error('Incomplete candidate');
    const [suffix, item] = pair;
    if (suffix === null) return item;
    if (typeof suffix !== 'string' || !item || typeof item !== 'object') throw Error('Invalid image');
    return { ...item, image: _prefix + suffix };
  });
  return cup;
}

async function read(client, id, fields, service) {
  const normalized = String(id).toLowerCase();
  if (service) {
    try {
      const cup = await shared(service, 'preview:' + normalized, () => preview(service, normalized));
      if (!cup) return { data: null };
      // Do not let per-route metadata additions mutate the other consumer's row.
      return { data: Object.fromEntries(fields.split(',').map(key => [key, cup[key]])) };
    } catch { /* Original projections also support deployments without the RPC. */ }
  }
  return shared(client, fields + ':' + normalized, () => client.from('worldcups')
    .select(fields)
    .eq('id', normalized).is('deleted_at', null).maybeSingle());
}

function readPublicCup(client, id, service) {
  return read(client, id, resultFields, service);
}
function readEntryCup(client, id, service) {
  return read(client, id, entryFields, service);
}

module.exports = { readPublicCup, readEntryCup };
