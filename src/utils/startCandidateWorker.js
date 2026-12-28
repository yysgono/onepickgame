// Also embedded in the production HTML by prepare.cjs. Keep this self-contained.
module.exports = function startCandidateWorker() {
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
    if (current) {
      if (current.installing || current.waiting || current.active?.scriptURL !== url) return;
      // Migrate the old cache policy once. Normal navigations already trigger
      // browser update checks, subject to the short HTTP lifetime of the script.
      if (!['none', 'imports'].includes(current.updateViaCache)) return;
    }
    await client.register(url, { updateViaCache: 'all' });
  }).catch(() => {}); // Direct asset and image requests still work without a worker.
};
