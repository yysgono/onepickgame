// Also embedded in the production HTML by prepare.cjs. Keep this self-contained.
module.exports = function startCandidateWorker(revision, pages, integrity) {
  const { hostname, origin } = window.location;
  if (hostname !== 'www.onepickgame.com' && hostname !== 'onepickgame.com') return;
  if (window.__opgWorkerStarting || !('serviceWorker' in navigator)) return;

  // The shell and the bundle share one attempt, even if storage is unavailable.
  window.__opgWorkerStarting = Promise.resolve().then(async () => {
    if (document.visibilityState === 'hidden') {
      await new Promise(resolve => {
        function visible() {
          if (document.visibilityState !== 'visible') return;
          document.removeEventListener('visibilitychange', visible);
          resolve();
        }
        document.addEventListener('visibilitychange', visible);
      });
    }
    const client = navigator.serviceWorker;
    const url = origin + '/candidate-cache.js';
    const current = await client.getRegistration('/');
    // Use the same URL and scope across releases. A changed worker (including
    // its allowlist) can prompt one early check without a per-page version API.
    const marker = 'opg.worker.revision';
    let previous;
    try { if (revision) previous = window.localStorage.getItem(marker); } catch {}
    function remember() {
      try { if (revision) window.localStorage.setItem(marker, revision); } catch {}
    }
    if (current) {
      if (current.installing || current.waiting || current.active?.scriptURL !== url) return;
      if (!['none', 'imports'].includes(current.updateViaCache)) {
        // Storage blocked or first migration: rely on normal browser checks.
        if (revision && previous !== revision) {
          if (previous && current.updateViaCache === 'all') await current.update();
          remember();
        }
        return;
      }
    }
    async function install() {
      await client.register(url, { updateViaCache: 'all' });
      remember();
    }
    // A disposable renderer may identify as Chrome on the page but use
    // HeadlessChrome for the worker fetch. Only defer a *new* installation.
    const ua = navigator.userAgent || '';
    if (!current && !client.controller && !navigator.userActivation?.hasBeenActive &&
        (navigator.webdriver === true || /\bHeadlessChrome\/\d/i.test(ua)) &&
        !/\b(?:Googlebot|GoogleOther|Google-InspectionTool|AdsBot-Google|Mediapartners-Google|Yeti|bingbot|Applebot|facebookexternalhit|Twitterbot|Slackbot|Discordbot)\b/i.test(ua)) {
      if (pages && integrity) window.__opgRenderAssets = Object.freeze({pages, integrity});
      const inputs = ['pointerdown', 'touchstart', 'keydown', 'click'];
      function activate(event) {
        if (!event.isTrusted) return;
        for (const name of inputs) document.removeEventListener(name, activate, true);
        install().catch(() => {});
      }
      for (const name of inputs) document.addEventListener(name, activate, {capture:true, passive:true});
      return;
    }
    await install();
  }).catch(() => {}); // Direct asset and image requests still work without a worker.
};
