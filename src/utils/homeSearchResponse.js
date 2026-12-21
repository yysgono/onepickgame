// Per mounted home page only. Never persist queries or partial results.
async function homeSearchResponse(params, signal, cache, onTitles) {
  const key = params.toString();
  const first = !params.has('kind');
  const hit = first && cache.get(key);
  if (hit && hit.until > Date.now()) return hit.data;
  const stream = first && typeof TextDecoder === 'function' &&
    typeof ReadableStream === 'function' && typeof Response === 'function' &&
    'body' in Response.prototype;
  const response = await fetch('/api/home-search?' + key, {
    signal, headers: stream ? {Accept: 'application/x-ndjson'} : {}
  });
  if (!response.ok) throw Error('SEARCH_FAILED');
  let data;
  if (response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', displayed = false;
    // Exactly one ranked preview followed by the complete response.
    try {
      while (!signal.aborted) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        if (displayed) continue;
        const end = buffer.indexOf('\n');
        if (end < 0) continue;
        const titles = JSON.parse(buffer.slice(0, end));
        if (!Array.isArray(titles.groups)) throw Error('INVALID_RESULTS');
        if (!signal.aborted) onTitles(titles);
        buffer = buffer.slice(end + 1);
        displayed = true;
      }
      if (!displayed || signal.aborted) throw Error('INCOMPLETE_SEARCH');
      data = JSON.parse(buffer + decoder.decode());
    } finally {
      reader.releaseLock();
    }
  } else {
    data = await response.json();
  }
  if (first && !signal.aborted && data.complete && !data.partial &&
      data.groups?.some(group => group.rows.length) && JSON.stringify(data).length <= 65536) {
    cache.delete(key);
    cache.set(key, {data, until: Date.now() + 20000});
    if (cache.size > 8) cache.delete(cache.keys().next().value);
  }
  return data;
}

module.exports = {homeSearchResponse};
