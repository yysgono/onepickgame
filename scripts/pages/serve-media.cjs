'use strict';

// Embedded by prepare.cjs. The browser still sees the original first-party
// URL (including for canvas, downloads and search), never a redirect to Pages.
function serveMedia(scope, origin, directories, mediaPath) {
  if (!('integrity' in Request.prototype) || typeof AbortController === 'undefined') return;
  const local = scope.location.origin;
  const types = {webp:'image/webp', jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png',
    svg:'image/svg+xml', mp3:'audio/mpeg', json:'application/json'};
  const indexes = new Map();
  let offlineUntil = 0;
  async function read(hash, ext, signal) {
    if (!/^sha384-[A-Za-z0-9+/]{64}$/.test(hash)) throw new Error('Missing content hash');
    const response = await fetch(origin + mediaPath(hash, ext), {
      mode:'cors', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      integrity:hash, signal
    });
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (response.status !== 200 || type !== types[ext]) throw new Error('Unavailable media');
    return response;
  }
  function indexFor(dir, signal) {
    if (!indexes.has(dir)) {
      const pending = read(directories[dir], 'json', signal).then(r => r.json()).catch(error => {
        indexes.delete(dir);
        throw error;
      });
      indexes.set(dir, pending);
    }
    return indexes.get(dir);
  }
  scope.addEventListener('fetch', event => {
    const r = event.request;
    if (r.method !== 'GET' || !['image','audio'].includes(r.destination) ||
        r.cache !== 'default' || r.integrity || r.mode === 'navigate' ||
        (r.mode === 'cors' && r.credentials === 'include') ||
        r.headers.has('authorization') || r.headers.has('if-range') ||
        !r.url.startsWith(local + '/') || Date.now() < offlineUntil) return;
    const path = r.url.slice(local.length);
    if (/[?#%]/.test(path)) return;
    const dir = path.slice(0, path.lastIndexOf('/') + 1);
    if (!Object.hasOwn(directories, dir)) return;
    const name = path.slice(dir.length);
    const ext = /^[a-z0-9_-][a-z0-9_.-]*\.(webp|jpe?g|png|svg|mp3)$/.exec(name)?.[1];
    if (!ext || (ext === 'mp3') !== (r.destination === 'audio')) return;
    const range = /^bytes=(\d*)-(\d*)$/.exec(r.headers.get('range'));
    if (r.headers.has('range') && (ext !== 'mp3' || !range || !(range[1] || range[2]))) return;

    event.respondWith((async () => {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), 2200);
      try {
        const index = await indexFor(dir, timeout.signal);
        if (!Object.hasOwn(index, name)) return fetch(r);
        // Fetch the complete small file with SRI even for an audio seek.
        // Only the verified requested slice is returned to the media element.
        const result = await read(index[name], ext, timeout.signal);
        const bytes = await result.arrayBuffer();
        const size = bytes.byteLength;
        if (!size || size > 150000 || timeout.signal.aborted) throw new Error('Incomplete media');
        const headers = {'Content-Type':types[ext], 'X-Content-Type-Options':'nosniff',
          'Content-Length':String(size), 'X-OnePick-Asset':'pages'};
        if (ext === 'mp3') headers['Accept-Ranges'] = 'bytes';
        if (!range) return new Response(bytes, {headers});
        const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
        if (start > end) return fetch(r);
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
        headers['Content-Length'] = String(end - start + 1);
        return new Response(bytes.slice(start, end + 1), {status:206, headers});
      } catch {
        offlineUntil = Date.now() + 60000;
      } finally { clearTimeout(timer); }
      return fetch(r);
    })());
  });
}
module.exports = serveMedia;
