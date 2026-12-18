'use strict';

// Only anonymous page renders share work. Never retain a completed cup or a miss.
const pendingByClient = new WeakMap();
const resultFields = 'id,title,title_translations,description,description_translations,original_language,data';

function readPublicCup(client, id) {
  let pending = pendingByClient.get(client);
  if (!pending) {
    pending = new Map();
    pendingByClient.set(client, pending);
  }
  const key = String(id).toLowerCase();
  if (pending.has(key)) return pending.get(key);
  const request = Promise.resolve().then(() => client.from('worldcups')
    .select(resultFields)
    .eq('id', key).is('deleted_at', null).maybeSingle()
  ).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

module.exports = { readPublicCup };
