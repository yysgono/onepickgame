'use strict';
// Stringified into the existing first-party worker. No remote code imports,
// CacheStorage copies, new scopes, app navigation routing or user data.
function serveStatic(scope, origin, integrity) {
  if (!('integrity' in Request.prototype)) return;
  const local = scope.location.origin;
  let offlineUntil = 0;
  scope.addEventListener('fetch', event => {
    const r = event.request;
    if (r.method !== 'GET' || !['style','script','image'].includes(r.destination) ||
        r.cache !== 'default' || r.integrity || r.mode === 'navigate' ||
        r.headers.has('range') || r.headers.has('authorization') ||
        !r.url.startsWith(local + '/')) return;
    // Exact match deliberately excludes query strings, unknown and old builds.
    const pathname = r.url.slice(local.length);
    if (!Object.hasOwn(integrity, pathname) || Date.now() < offlineUntil) return;
    const ext = {script:'.js', style:'.css', image:'.webp'}[r.destination];
    if (!pathname.endsWith(ext)) return;
    event.respondWith((async () => {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), 2200);
      try {
        const response = await fetch(origin + pathname, {
          signal:timeout.signal, mode:'cors', credentials:'omit', redirect:'error',
          referrerPolicy:'no-referrer', integrity:integrity[pathname]
        });
        const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const valid = r.destination === 'script' ? /^(application|text)\/(java|ecma)script$/.test(type) :
          r.destination === 'image' ? type === 'image/webp' : type === 'text/css';
        if (response.status !== 200 || !valid) throw new Error('Asset not available');
        // A fresh response preserves same-origin URL semantics for CSS and JS.
        // Never forward redirects, cookies, or a cross-origin response URL.
        const data = await response.arrayBuffer();
        if (!data.byteLength || timeout.signal.aborted) throw new Error('Incomplete asset');
        return new Response(data, { headers: {
          'Content-Type':type, 'X-Content-Type-Options':'nosniff',
          'Cache-Control':'public, max-age=31536000, immutable', 'X-OnePick-Asset':'pages'
        }});
      } catch {
        offlineUntil = Date.now()+60000;
      } finally { clearTimeout(timer); }
      return fetch(r);
    })());
  });
}
module.exports = serveStatic;
