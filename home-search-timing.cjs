// Only explicit JSON measurements get a request-local counter. Shared cache fills
// belong to the request that starts the read, including when others await it.
const {AsyncLocalStorage} = require('node:async_hooks');
const measurements = new AsyncLocalStorage();

function measure(req, run) {
  if (req.headers?.['x-onepick-measure'] !== '1' || req.headers.accept === 'application/x-ndjson') return run();
  return measurements.run({start: performance.now(), reads: 0, ok: 0}, run);
}

async function publicFetch(input, options) {
  const sample = measurements.getStore();
  if (!sample) return fetch(input, options);
  sample.reads++;
  const response = await fetch(input, options);
  if (response.ok) sample.ok++;
  return response;
}

function report(res) {
  const sample = measurements.getStore();
  if (!sample) return;
  const elapsed = (performance.now() - sample.start).toFixed(1);
  res.setHeader('Server-Timing', `search;dur=${elapsed}, reads;desc="${sample.reads}", ok;desc="${sample.ok}"`);
}
module.exports = {measure, publicFetch, report};
