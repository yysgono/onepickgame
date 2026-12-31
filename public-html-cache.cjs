'use strict';
const { dangerouslyDeleteByTag } = require('@vercel/functions');
const { showCup } = require('./src/seo/homeExposure');
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const valid = id => typeof id === 'string' && id.length === 36 && uuid.test(id);
const tag = id => 'opg-item-' + id.toLowerCase();

// Cache only the canonical read. Vercel adds seo, lang and id in the rewrite.
// Edit, clone, imports, searches, duplicate parameters and session traffic stay out.
function anonymous(req) {
  return ['GET','HEAD'].includes(req.method) && !req.headers?.authorization &&
    !req.headers?.cookie && Object.entries(req.query || {}).every(([key, value]) =>
      ['seo','lang','id'].includes(key) && typeof value === 'string');
}

function store(res, ids, policy) {
  if (res.statusCode !== 200 || res.getHeader('Set-Cookie') || res.getHeader('X-Robots-Tag')) return;
  const tags = [...new Set(ids.filter(valid).map(tag))];
  if (!tags.length || tags.length > 64) return;
  res.setHeader('Vercel-Cache-Tag', tags.join(','));
  res.setHeader('Vercel-CDN-Cache-Control', 'public, ' + policy);
  res.setHeader('Cache-Control', 'public, max-age=0');
}

function template(res, source, kind, groups) {
  const enabled = kind === 'tier' ? source.is_tier_preset : source.top_nine_recommended;
  if (enabled !== true || !showCup(source) || !valid(source.id) ||
      !groups?.source || groups.partial || !Array.isArray(groups.works) ||
      !Array.isArray(groups.templates)) return;
  // Expire a page when a linked public result or related template is removed, too.
  const ids = [source.id, ...groups.works.concat(groups.templates).map(card => card.href?.split('/').pop())];
  store(res, ids, 's-maxage=3600');
}

function detail(req, res, enabled, id, sourceId) {
  const prior = 'public, s-maxage=600, stale-while-revalidate=3300';
  res.setHeader('Cache-Control', prior);
  if (enabled && anonymous(req) && valid(id)) {
    // Extend the fresh period while reducing the previous 65-minute total lifetime.
    store(res, [id, sourceId], 's-maxage=1800, stale-while-revalidate=1800');
  }
}

// Only a one-time receipt issued by the database is accepted. The caller never
// supplies cache tags or paths. Changing many rows in one commit sends one POST.
function expiryHandler(admin, remove = dangerouslyDeleteByTag) {
  return async (req, res) => {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Robots-Tag','noindex');
    const ticket = req.body?.ticket;
    if (!admin || !valid(ticket) || Object.keys(req.body).length !== 1) return res.status(404).end();
    try {
      const { data, error } = await admin.rpc('take_public_html_expiry', { p_ticket: ticket });
      if (error || !Array.isArray(data)) return res.status(503).end();
      if (!data.length) return res.status(404).end();
      if (!data.every(valid)) return res.status(503).end();
      const tags = [...new Set(data.map(tag))];
      for (let i = 0; i < tags.length; i += 32) {
        await remove(tags.slice(i, i + 32), { revalidationDeadlineSeconds: 0 });
      }
      return res.status(204).end();
    } catch { return res.status(503).end(); }
  };
}
module.exports = { anonymous, template, detail, expiryHandler };
