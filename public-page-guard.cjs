'use strict';
const { isIP } = require('node:net');
const { needsStoredNames } = require('./worldcup-public-stats.cjs');
const details = new Set(['worldcup','tier-preset','top-nine-template','tier-list','top-nine-board','quiz-detail']);
function isDetail(req) {
  if (!['GET','HEAD'].includes(req.method)) return false;
  const q = req.query || {};
  if (details.has(q.seo) || (q.seo === 'worldcup-view' && ['stats','result'].includes(q.view))) return true;
  return /^\/?[a-z]{2}\/(?:select-round|stats|result|tier-list(?:\/create)?|mytop9(?:\/templates)?|quiz)\/[0-9a-f-]{36}(?:\/\d+)?\/?$/i.test(q.path || req.path);
}

// Best effort per warm Vercel instance. Never use a user agent as proof of identity.
function guard(now = Date.now) {
  const buckets = new Map();
  let nextLog = 0, denied = 0;
  return (req,res,next) => {
    if (!isDetail(req)) return next();
    const ip = req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'];
    if (typeof ip !== 'string' || !isIP(ip)) return next();
    const time = now();
    for (const [key,old] of buckets) {
      if (time - old.at < 60000) break;
      buckets.delete(key);
    }
    const bucket = buckets.get(ip) || {tokens:120, at:time};
    bucket.tokens = Math.min(120, bucket.tokens + Math.max(0,time - bucket.at)/500);
    bucket.at = time;
    buckets.delete(ip);
    buckets.set(ip,bucket);
    if (buckets.size > 4096) buckets.delete(buckets.keys().next().value);
    if (bucket.tokens >= 1) {
      bucket.tokens--;
      return next();
    }
    denied++;
    if (time >= nextLog) {
      console.warn('public_detail_throttled', {denied});
      denied = 0;
      nextLog = time + 60000;
    }
    return res.set('Cache-Control','private, no-store').set('Retry-After','2').status(429).send('Too many requests');
  };
}

// Only public language-independent data. Never store HTML or user sessions.
function publicReads(makeCache, loadStats, now = Date.now) {
  const small = value => Buffer.byteLength(JSON.stringify(value)) <= 256 * 1024;
  const stats = makeCache(now,64,45000,v => v.status === 'ready' && v.rows.length > 0 && small(v));
  const templateCache = tier => makeCache(now,16,20000,([cup,settings,intro]) =>
    !cup.error && !settings.error && !intro.error && !!cup.data &&
    (tier ? cup.data.is_tier_preset === true : settings.data?.enabled === true) &&
    small([cup,settings,intro]));
  const tiers = templateCache(true), boards = templateCache(false);
  return {
    stats: (client,cup) => stats(cup.id + (needsStoredNames(cup) ? ':names' : ':counts'), () => loadStats(client,cup)),
    templates: (tier,id,load) => (tier ? tiers : boards)(id,load)
  };
}
// Instantiate once per public query shape and DB client. Never cache a
// completed read. Localized fields added by renderers must stay request-local.
function concurrentDetailRead() {
  const pending = new Map();
  return async (req, id, load) => {
    if (!['GET', 'HEAD'].includes(req.method) || req.headers?.authorization) return load();
    const key = id.toLowerCase();
    if (!pending.has(key)) {
      pending.set(key, Promise.resolve().then(load).finally(() => pending.delete(key)));
    }
    const result = await pending.get(key);
    return result.data ? { ...result, data: { ...result.data } } : result;
  };
}
module.exports = {guard, publicReads, concurrentDetailRead};
