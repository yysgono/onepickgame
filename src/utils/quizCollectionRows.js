// Read-only RPC. Retry one transient failure, never retry validation or access errors.
async function readCollection(client, lang, topic, active = () => true, metadataOnly = false) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (!active()) return [];
    let request = client.rpc('quiz_collections_v1', {p_lang:lang, p_type:topic});
    if (metadataOnly && typeof request.select === 'function') request = request.select('id,title');
    const {data, error, status} = await request;
    if (!error && Array.isArray(data)) return data;
    const transient = error?.code === '57014' || [0,502,503,504].includes(status);
    if (!transient || attempt) throw error || new Error('No collection data');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  return [];
}
module.exports = { readCollection };
