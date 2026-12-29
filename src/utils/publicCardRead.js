// Only anonymous public card APIs. A single document can reuse a successful
// page briefly. No member responses, persistent storage or background refresh.
const readers = new WeakMap();
const cancelled = () => Object.assign(new Error('Card request cancelled'), {name: 'AbortError'});

module.exports = function publicCardRead(fetcher, url, {signal, refresh = false, reusable}) {
  if (signal?.aborted) return Promise.reject(cancelled());
  if (!/^\/api\/(platform-home|content-discovery)\?/.test(url)) throw Error('Unexpected card API');
  if (!readers.has(fetcher)) readers.set(fetcher, new Map());
  const entries = readers.get(fetcher);
  let entry = entries.get(url);
  if (refresh || (entry?.done && !(entry.expires > Date.now()))) entry = null;
  if (!entry) {
    const controller = new AbortController();
    const job = {controller, count: 0, done: false};
    entry = job;
    entries.set(url, job);
    const remove = () => { if (entries.get(url) === job) entries.delete(url); };
    job.request = (async () => {
      try {
        const response = await fetcher(url, {
          signal: controller.signal, credentials: 'omit', cache: refresh ? 'no-store' : 'default'
        });
        if (!response.ok) return null;
        const data = await response.json();
        const policy = response.headers?.get('cache-control') || '';
        if (/\bpublic\b/i.test(policy) && !/no-store|private|no-cache/i.test(policy) && reusable(data)) {
          job.expires = Date.now() + 30000;
        }
        return data;
      } finally {
        job.done = true;
        if (!job.expires) remove();
        if (entries.size > 24) {
          for (const [key, value] of entries) {
            if (value.done) entries.delete(key);
            if (entries.size <= 24) break;
          }
        }
      }
    })();
  }
  // Cancelling one view must not cancel another consumer of the same request.
  entry.count++;
  return new Promise((resolve, reject) => {
    let released = false;
    function release() {
      if (released) return;
      released = true;
      signal?.removeEventListener('abort', abort);
      if (!--entry.count && !entry.done) {
        if (entries.get(url) === entry) entries.delete(url);
        entry.controller.abort();
      }
    }
    function abort() { release(); reject(cancelled()); }
    signal?.addEventListener('abort', abort, {once:true});
    entry.request.then(resolve, reject).then(release);
  });
};
