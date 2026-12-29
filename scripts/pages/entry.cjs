'use strict';
// Embedded only in production. Preload scripts as inert bytes so a slow mirror
// can never execute a second copy of React after the origin fallback has won.
module.exports = function loadEntry(origin, main, style) {
  const meta = document.currentScript.dataset;
  const head = document.head;
  const mirror = 'integrity' in document.createElement('script') &&
    'integrity' in document.createElement('link') &&
    document.createElement('link').relList?.supports?.('preload');
  const ready = document.readyState === 'loading'
    ? new Promise(done => document.addEventListener('DOMContentLoaded', done, {once:true}))
    : Promise.resolve();
  function pin(node, hash) {
    node.integrity = hash;
    node.crossOrigin = 'anonymous';
    node.referrerPolicy = 'no-referrer';
  }
  function link(file, css, remote) {
    return new Promise(resolve => {
      const node = document.createElement('link');
      node.rel = css ? 'stylesheet' : 'preload';
      if (!css) node.as = 'script';
      pin(node, file[1]);
      node.href = (remote ? origin : '') + file[0];
      const timer = remote && setTimeout(() => finish(false), 2500);
      function finish(ok) {
        clearTimeout(timer);
        node.onload = node.onerror = null;
        if (!ok) node.remove();
        resolve(ok);
      }
      node.onload = () => finish(true);
      node.onerror = () => finish(false);
      head.appendChild(node);
    });
  }
  function script(file, remote, language) {
    return new Promise(resolve => {
      const node = document.createElement('script');
      pin(node, file[1]);
      if (language) {
        node.id = 'onepick-initial-translations';
        node.dataset.language = language;
      } else {
        // The existing missing-chunk recovery needs the original entry path.
        window.__opgMainPath = file[0];
        node.dataset.opgEntry = 'main';
      }
      node.src = (remote ? origin : '') + file[0];
      node.onload = () => resolve(true);
      node.onerror = () => {
        node.remove();
        resolve(false);
      };
      head.appendChild(node);
    });
  }
  async function start(file, wait, language) {
    const remote = mirror && await link(file, false, true);
    await wait;
    if (!remote || !await script(file, true, language)) await script(file, false, language);
  }
  const css = link(style, true, mirror).then(ok => {
    if (!ok && mirror) return link(style, true, false);
  });
  const translations = meta.language
    ? start([meta.translation, meta.hash], null, meta.language)
    : null;
  start(main, Promise.all([ready, translations, css]));
};
