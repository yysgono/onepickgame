// An unattended first visit has no persistent cache. Keep its lazy bundles on
// Pages without installing a worker or changing the HTML, routes or APIs.
/* global __webpack_chunk_load__:writable */
const config = typeof window !== 'undefined' && window.__opgRenderAssets;
const source = config && Object.isFrozen(config) && typeof config.pages === 'string' &&
  /^sha384-[A-Za-z0-9+/]{64}$/.test(config.integrity) &&
  typeof Request !== 'undefined' && 'integrity' in Request.prototype &&
  'integrity' in document.createElement('script') && 'integrity' in document.createElement('link') && config;
const active = () => source && !navigator.serviceWorker?.controller;
const timedFetch = async (path, integrity) => {
  const response = await fetch(source.pages + path, {
    integrity, mode:'cors', credentials:'omit', redirect:'error',
    referrerPolicy:'no-referrer', signal:AbortSignal.timeout(2200)
  });
  if (response.status !== 200) throw new Error('Asset unavailable');
  return response;
};

let manifest;
function inventory() {
  if (!manifest) {
    manifest = timedFetch('/pages-assets-v1.json', source.integrity)
      .then(response => response.json()).then(record => {
        const chunks = new Map();
        for (const [path, hash] of Object.entries(record.files)) {
          const match = /^\/static\/(js|css)\/(\d+)\.[a-f0-9]{8,64}\.chunk\.\1$/.exec(path);
          if (!match) continue;
          const id = Number(match[2]);
          if (!chunks.has(id)) chunks.set(id, []);
          chunks.get(id).push({path, hash, css:match[1] === 'css'});
        }
        return {chunks, files:record.files};
      }).catch(() => null);
  }
  return manifest;
}

// Preload JS as inert bytes so a timed-out mirror cannot run after fallback.
// A successful chunk registers itself with Webpack. Its original loader still
// resolves every import and handles missing files, CSS and deployment recovery.
function stage({path, hash, css}) {
  return new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = css ? 'stylesheet' : 'preload';
    if (!css) link.as = 'script';
    const url = source.pages + path;
    const pin = node => {
      node.integrity = hash;
      node.crossOrigin = 'anonymous';
      node.referrerPolicy = 'no-referrer';
    };
    pin(link);
    link.href = url;
    const timer = setTimeout(() => finish(false), 2200);
    function finish(ok) {
      clearTimeout(timer);
      link.onload = link.onerror = null;
      if (!ok) link.remove();
      if (css && ok) link.setAttribute('data-href', path);
      if (css || !ok) return resolve();
      const script = document.createElement('script');
      pin(script);
      script.src = url;
      script.onload = script.onerror = () => { script.remove(); link.remove(); resolve(); };
      document.head.appendChild(script);
    }
    link.onerror = () => finish(false);
    link.onload = () => finish(true);
    document.head.appendChild(link);
  });
}

if (source && typeof __webpack_chunk_load__ === 'function') {
  const original = __webpack_chunk_load__;
  const pending = new Map();
  __webpack_chunk_load__ = id => {
    if (pending.has(id)) return pending.get(id);
    if (!active()) return original(id);
    const task = inventory().then(data => Promise.all((data?.chunks.get(id) || []).map(stage)))
      .catch(() => {}).then(() => original(id));
    pending.set(id, task);
    task.catch(() => pending.delete(id));
    return task;
  };
}

// At most two small, public, versioned graphics per document. Reuse any
// first-party copy already requested by the server-rendered page.
const graphics = new Map();
export function graphicProps(path) {
  if (!active() || !['/ui/onepick-logo-v78.webp','/ui/vs-badge-v78.webp'].includes(path) ||
      window.performance?.getEntriesByName?.(window.location.origin + path)?.length) return {src:path};
  if (!graphics.has(path)) {
    const src = inventory().then(async data => {
      if (!data?.files[path]) return path;
      const image = await (await timedFetch(path, data.files[path])).blob();
      return image.type === 'image/webp' ? URL.createObjectURL(image) : path;
    }).catch(() => path);
    graphics.set(path, src);
  }
  return {ref(node) {
    if (node) graphics.get(path).then(url => {
      if (!node.isConnected || node.getAttribute('src') === url) return;
      if (url !== path) node.addEventListener('error', () => { node.src = path; }, {once:true});
      node.src = url;
    });
  }};
}
