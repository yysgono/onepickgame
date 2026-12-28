// Gate result statistics only. Never change rendering, links, indexing or access.
const {shouldRecordView} = require('./viewAudience');

const MIN_VISIBLE_MS = 1200;
const RECENT_MS = 30 * 60 * 1000;
const HISTORY = 'onepick:recent-result-views:v1';
const INPUTS = ['pointerdown', 'touchstart', 'click', 'keydown', 'wheel'];
const automated = /(?:^|[^a-z0-9])(?:[a-z0-9_-]*(?:bot|crawler|spider|scraper)(?:[-_][a-z0-9_-]+)?|yeti|bingpreview|googleother|google-inspectiontool|google-read-aloud|adsbot-google|mediapartners-google|facebookexternalhit|meta-externalagent|meta-externalfetcher|meta-webindexer|seranking-backlinks|claude-user|chatgpt-user|perplexity-user|oai-searchbot|bytespider|headlesschrome|phantomjs|playwright|puppeteer|chrome-lighthouse|lighthouse|pagespeed|prerender|python-requests|curl|wget)(?=$|[^a-z0-9])/i;

function eligibleBrowser(nav) {
  const ua = nav && nav.userAgent;
  return Boolean(ua && ua.trim() && !nav.webdriver && shouldRecordView(ua) && !automated.test(ua));
}

// A short, bounded browser-local cooldown across new tabs and language changes.
// No persistent visitor ID. The individual trackers still deduplicate per tab.
function firstRecentView(key) {
  try {
    const now = Date.now();
    const items = JSON.parse(window.localStorage.getItem(HISTORY) || '[]');
    const recent = Array.isArray(items) ? items.filter(item =>
      Array.isArray(item) && Number.isFinite(item[1]) && item[1] <= now && now - item[1] < RECENT_MS
    ) : [];
    if (recent.some(item => item[0] === key)) return false;
    window.localStorage.setItem(HISTORY, JSON.stringify([...recent.slice(-99), [key, now]]));
  } catch {
    // Storage may be disabled. Continue with the existing per-tab protection.
  }
  return true;
}

function onEngagedView(kind, id, record) {
  if (!id || typeof document === 'undefined' || typeof window === 'undefined' ||
      !eligibleBrowser(window.navigator)) return () => {};
  const doc = document;
  const key = kind + ':' + id.toLowerCase();
  const visible = () => doc.visibilityState === 'visible' && !doc.prerendering;
  let active = true;
  let elapsed = false;
  let interacted = false;
  let timer;

  function stop() {
    active = false;
    clearTimeout(timer);
    for (const type of INPUTS) doc.removeEventListener(type, input, true);
    doc.removeEventListener('visibilitychange', reset);
    doc.removeEventListener('prerenderingchange', reset);
    window.removeEventListener('pagehide', pause);
    window.removeEventListener('pageshow', reset);
  }

  function check() {
    if (!active || !elapsed || !interacted || !visible()) return;
    stop();
    if (eligibleBrowser(window.navigator) && firstRecentView(key)) record();
  }

  function input(event) {
    if (!event.isTrusted || !visible() || event.repeat || event.isComposing) return;
    if (event.type === 'keydown' && /^(Shift|Control|Alt|Meta|CapsLock)$/.test(event.key)) return;
    if (event.type === 'wheel' && !event.deltaX && !event.deltaY) return;
    interacted = true;
    check();
  }

  function pause() {
    clearTimeout(timer);
    elapsed = false;
    interacted = false;
  }

  function reset() {
    pause();
    if (!active || !visible()) return;
    timer = setTimeout(() => { elapsed = true; check(); }, MIN_VISIBLE_MS);
  }

  for (const type of INPUTS) doc.addEventListener(type, input, {capture:true, passive:true});
  doc.addEventListener('visibilitychange', reset);
  doc.addEventListener('prerenderingchange', reset);
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', reset);
  reset();
  // A real click navigating within the SPA may precede the lazy result mount.
  if (visible() && window.navigator.userActivation?.isActive) interacted = true;
  return stop;
}

module.exports = {eligibleBrowser, onEngagedView};
