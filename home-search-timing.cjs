// Only explicit JSON measurements get a request-local counter. Shared cache fills
// belong to the request that starts the read, including when others await it.
const {AsyncLocalStorage} = require('node:async_hooks');
// Ephemeral identifier distinguishes in-memory caches without exposing host details.
const worker = require('node:crypto').randomUUID().slice(0, 12);
const measurements = new AsyncLocalStorage();

function measure(req, run) {
  if (req.headers?.['x-onepick-measure'] !== '1' || req.headers.accept === 'application/x-ndjson') return run();
  return measurements.run({start: performance.now(), reads: 0, ok: 0, templateReads: 0}, run);
}

async function publicFetch(input, options) {
  const sample = measurements.getStore();
  if (!sample) return fetch(input, options);
  sample.reads++;
  if (/\/(top_nine_templates|top_nine_category_cards|search_top_nine_sources|top_nine_template_categories)$/.test(String(input.url || input).split('?')[0])) sample.templateReads++;
  const response = await fetch(input, options);
  if (response.ok) sample.ok++;
  return response;
}

function report(res, complete) {
  const sample = measurements.getStore();
  if (!sample) return;
  const elapsed = (performance.now() - sample.start).toFixed(1);
  res.setHeader('Server-Timing', `search;dur=${elapsed}, reads;desc="${sample.reads}", ok;desc="${sample.ok}", templates;desc="${sample.templateReads}", worker;desc="${worker}", complete;desc="${Number(complete)}"`);
}
module.exports = {measure, publicFetch, report};
