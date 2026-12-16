// Public, versioned OnePickGame admin images only. No page or API caching.
const PREFIX = "https://irfyuvuazhujtlgpkfci.supabase.co/storage/v1/object/public/candidates/candidates/admin/";
const MAX_AGE = 30 * 86400000;
const MAX_BYTES = 64 * 1024 * 1024;
const DB_NAME = "opg-public-candidates-v1";
let opening;
function database() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("images").createIndex("saved", "saved");
        db.createObjectStore("usage");
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); opening = null; };
        db.onclose = () => { opening = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("blocked"));
    });
  }
  return opening;
}

async function lookup(url) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction("images").objectStore("images").get(url);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function remember(url, response) {
  const blob = await response.blob();
  if (!blob.size || blob.size > 8 * 1024 * 1024) return;
  const db = await database();
  return new Promise((resolve, reject) => {
    // Serialize accounting and FIFO eviction with the write, including across tabs.
    const tx = db.transaction(["images", "usage"], "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const images = tx.objectStore("images");
    const usage = tx.objectStore("usage");
    const old = images.get(url);
    const total = usage.get("bytes");
    total.onsuccess = () => {
      let bytes = (total.result || 0) - (old.result?.blob.size || 0) + blob.size;
      const saved = Date.now();
      images.delete(url);
      const cursor = images.index("saved").openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (row && (bytes > MAX_BYTES || row.key <= saved - MAX_AGE)) {
          bytes -= row.value.blob.size;
          row.delete();
          row.continue();
          return;
        }
        images.put({saved, blob}, url);
        usage.put(bytes, "bytes");
      };
    };
  });
}

async function serve(request, event) {
  const url = request.url;
  if (request.cache !== "reload" && request.cache !== "no-cache") {
    const hit = await Promise.race([
      lookup(url).catch(() => null),
      new Promise(resolve => setTimeout(() => resolve(null), 45))
    ]);
    if (hit && Date.now() >= hit.saved && Date.now() - hit.saved < MAX_AGE) {
      return new Response(hit.blob, {headers: {
        "Content-Type": hit.blob.type, "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store", "X-OnePick-Image": "local"
      }});
    }
  }
  // Ask the public origin for a readable CORS response without cookies.
  const response = await fetch(url, {mode:"cors", credentials:"omit", redirect:"error",
    cache:request.cache, referrerPolicy:"no-referrer"}).catch(() => null);
  if (!response || !response.ok) return fetch(request);
  if (response.status === 200 &&
      /^image\/(webp|png|jpeg|gif|avif|svg\+xml)(;|$)/i.test(response.headers.get("content-type") || "") &&
      !/no-store|private/i.test(response.headers.get("cache-control") || "")) {
    event.waitUntil(remember(url, response.clone()).catch(() => {}));
  }
  return response;
}

self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const r = event.request;
  if (r.method !== "GET" || r.destination !== "image" || !r.url.startsWith(PREFIX) ||
      r.headers.has("range") || r.headers.has("authorization") || r.integrity ||
      r.cache === "no-store" || r.cache === "only-if-cached" ||
      (r.mode === "cors" && r.credentials === "include")) return;
  if (!/^(?:[a-f0-9-]{36}|[0-9]{13})(?:-[^/?#]*)?\.(?:webp|png|avif|gif|jpe?g|svg)$/i.test(r.url.slice(PREFIX.length))) return;
  event.respondWith(serve(r, event).catch(() => fetch(r)));
});
