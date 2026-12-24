'use strict';

// Only anonymous page renders share work. Never retain a completed cup or a miss.
const pendingByClient = new WeakMap();
const resultFields = 'id,title,title_translations,description,description_translations,original_language,data';

const entryFields = resultFields + ',category,is_tier_preset,tier_preset_title_translations';

function readPublicCup(client, id) {
  return read(client, id, resultFields);
}
function readEntryCup(client, id) {
  return read(client, id, entryFields);
}
function read(client, id, fields) {
  let pending = pendingByClient.get(client);
  if (!pending) {
    pending = new Map();
    pendingByClient.set(client, pending);
  }
  const normalized = String(id).toLowerCase();
  const key = fields + ':' + normalized;
  if (pending.has(key)) return pending.get(key);
  const request = Promise.resolve().then(() => client.from('worldcups')
    .select(fields)
    .eq('id', normalized).is('deleted_at', null).maybeSingle()
  ).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

module.exports = { readPublicCup, readEntryCup };
