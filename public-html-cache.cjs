'use strict';
const { dangerouslyDeleteByTag } = require('@vercel/functions');
const { showCup, showWork } = require('./src/seo/homeExposure');
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const valid = id => typeof id === 'string' && id.length === 36 && uuid.test(id);
const tag = id => 'opg-item-' + id.toLowerCase();

// These cookies do not affect public HTML. Treat unknown, mixed and malformed
// cookies as private. Never add Cookie to Vary or use cookie values in the HTML.
const analytics = /^(?:_ga(?:_[A-Z0-9]+)?|_gid|_gat(?:_[A-Za-z0-9_-]+)?|_gcl_(?:au|aw|dc|gs)|__gads|__gpi|__eoi|FCNEC|_fbp|_fbc|_clck|_clsk|wcs_bt)$/;
function publicVisitor(headers = {}) {
  if (headers.authorization != null) return false;
  const cookie = headers.cookie;
  if (!cookie) return true;
  return typeof cookie === 'string' && cookie.split(';').every(pair => {
    const split = pair.indexOf('=');
    return split > 0 && analytics.test(pair.slice(0, split).trim());
  });
}

// Preserve campaign attribution in the browser. A campaign URL can be reused
// as-is. Never opt click IDs, editor flags or arbitrary query strings into CDN.
const campaign = /^utm_(?:source|medium|campaign|id|content|term)$/;
function anonymous(req) {
  return ['GET','HEAD'].includes(req.method) && publicVisitor(req.headers) &&
    Object.entries(req.query || {}).every(([key, value]) => typeof value === 'string' &&
      (['seo','lang','id'].includes(key) || (campaign.test(key) && value.length <= 128)));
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

// Older public rows may predate the editor's restrictions on signed URLs.
function shareableSlot(slot) {
  if (slot === null) return true;
  try {
    const url = new URL(slot.src);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
      !/\/sign\//i.test(url.pathname) &&
      ![...url.searchParams.keys()].some(key => /token|signature|credential|expires|key|auth/i.test(key));
  } catch { return false; }
}

// Only pages confirmed by the public table may call this. Never persist the
// short-link fallback, incomplete localized titles, or an untracked dependency.
function board(res, row, sources) {
  const ids = row.source_worldcup_ids ?? [];
  if (row.unlisted || !valid(row.id) || !Array.isArray(row.slots) || row.slots.length !== 9 ||
      !row.slots.some(Boolean) || !row.slots.every(shareableSlot) ||
      !Array.isArray(ids) || !Array.isArray(sources)) return;
  const byId = new Map(sources.map(source => [source.id, source]));
  if (!ids.every(id => valid(id) && byId.has(id)) || !showWork(row, ids, byId)) return;
  store(res, [row.id, ...ids], 's-maxage=600');
}

// Reuse the existing first page of play/view rankings on this worker. A cold
// worker or unavailable ranking simply retains the normal detail policy.
const popular = new Map();
function rememberPopular(home, now = Date.now()) {
  for (const group of home?.groups || []) {
    const slug = group.kind === 'worldcup' ? 'select-round' : group.kind === 'tier' ? 'tier-list' : '';
    if (!slug || group.unavailable || !Array.isArray(group.rows)) continue;
    const ids = new Set();
    for (const row of group.rows.slice(0, 5)) {
      const parts = row.href?.split('/');
      if (parts?.length === 4 && parts[2] === slug && valid(parts[3])) ids.add(parts[3].toLowerCase());
    }
    popular.set(slug, {ids, until: now + 1800000});
  }
}

function detail(req, res, enabled, id, sourceId, now = Date.now()) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!enabled || !anonymous(req) || !valid(id)) return;
  const ranking = popular.get(req.query?.seo === 'worldcup' ? 'select-round' : 'tier-list');
  const hot = ranking && ranking.until > now && ranking.ids.has(id.toLowerCase());
  // Both policies expire within an hour. Only popular pages get a longer
  // fresh period. Visibility changes purge either policy by the same tags.
  store(res, [id, sourceId], hot ? 's-maxage=3600' : 's-maxage=1800, stale-while-revalidate=1800');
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
module.exports = { anonymous, template, board, detail, rememberPopular, expiryHandler };
