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
    signal, headers: stream ? {Accept: 'application/x-ndjson', 'X-OnePick-Stages': '1'} : {}
  });
  if (!response.ok) throw Error('SEARCH_FAILED');
  let data;
  if (response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    // Older deployments emit a single titles record. Every final record has
    // a boolean "complete", even when some media or a catalogue failed.
    function consume(line) {
      if (!line.trim()) return;
      if (data) throw Error('EXTRA_SEARCH_RECORD');
      const item = JSON.parse(line);
      if (!Array.isArray(item.groups)) throw Error('INVALID_RESULTS');
      if (typeof item.complete === 'boolean') data = item;
      else if (!signal.aborted) onTitles(item);
    }
    try {
      while (!signal.aborted) {
        const {done, value} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        let end;
        while (!signal.aborted && (end = buffer.indexOf('\n')) >= 0) {
          consume(buffer.slice(0, end));
          buffer = buffer.slice(end + 1);
        }
      }
      if (signal.aborted) throw Error('INCOMPLETE_SEARCH');
      consume(buffer + decoder.decode());
      if (!data) throw Error('INCOMPLETE_SEARCH');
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
