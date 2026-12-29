const {hasCandidateMedia, hasTemplateMedia} = require('./worldcupCandidateMedia.js');
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const firstImage = 'image:data->0->image';

// These news brackets remain playable. Only the automatically generated
// My Top 9 template, links and sitemap entries are disabled for their IDs.
const exclusions = new Set(require('./topNineTemplateExclusions.json'));
function isTopNineTemplateExcluded(id) {
  return exclusions.has(String(id).toLowerCase());
}

async function readSources(query, signal) {
  const {data, error} = await query.abortSignal(signal);
  if (error) throw error;
  if (!Array.isArray(data)) throw Error('Invalid template catalogue');
  return data;
}

// Match the template route without loading every cup's entire candidate array.
// A missing first photo can still mean a usable video or a later candidate.
async function eligibleTemplateIds(client, sources, signal) {
  const ids = new Set();
  const unresolved = [];
  for (const source of sources) {
    if (!uuid.test(source.id) || isTopNineTemplateExcluded(source.id)) continue;
    if (Array.isArray(source.data)) {
      if (hasTemplateMedia(source.data)) ids.add(source.id);
    } else if (hasCandidateMedia(source)) ids.add(source.id);
    else unresolved.push(source.id);
  }
  const batchSize = 20;
  for (let i = 0; i < unresolved.length; i += batchSize) {
    const batch = unresolved.slice(i, i + batchSize);
    const rows = await readSources(client.from('worldcups').select('id,data')
      .is('deleted_at', null).in('id', batch), signal);
    for (const row of rows) {
      if (batch.includes(row.id) && hasTemplateMedia(row.data)) {
        ids.add(row.id);
      }
    }
  }
  return ids;
}

module.exports = {isTopNineTemplateExcluded, uuid, firstImage, readSources, eligibleTemplateIds};
