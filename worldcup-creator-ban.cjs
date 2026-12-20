const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const periods = new Set([1, 7, 30, 36500]);
const ownerId = '0e2757ec-af51-4310-bb74-e4eae838b7bf';
// Protect operational accounts even when their nickname or role changes.
const protectedIds = new Set([
  '0e2757ec-af51-4310-bb74-e4eae838b7bf',
  '5653239d-e52d-4e93-aeaa-289f50554a6f',
  '7c5af229-1635-4daf-b256-7feaaa035b56',
  '4c6c5d18-2747-424c-b2a1-7173e24a3f90',
  '51f1cd62-6545-41d4-a78e-4b7fa50ca6ad',
]);

module.exports = function registerCreatorBan(app, admin, siteUrl) {
  app.post('/api/admin/worldcup-creator-ban', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const fail = (status, error) => res.status(status).json({ error });
    if (!admin) return fail(503, 'UNAVAILABLE');
    if (req.headers.origin !== new URL(siteUrl).origin || !req.is('application/json')) return fail(403, 'FORBIDDEN');
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
    if (!token) return fail(401, 'LOGIN_REQUIRED');
    const { cupId, creatorId, nickname, days, memo, action, offset = 0 } = req.body || {};
    if (!['history', 'status', 'restrict'].includes(action) ||
        !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) return fail(400, 'INVALID');
    if (action !== 'history' && (![cupId, creatorId].every(id => typeof id === 'string' && UUID.test(id)) ||
        typeof nickname !== 'string' || !nickname.trim())) return fail(400, 'INVALID');
    if (action === 'restrict' && (!periods.has(days) || typeof memo !== 'string' || !memo.trim() || memo.length > 500)) return fail(400, 'INVALID');
    const lookup = async (table, column, id, fields = column) => {
      const { data, error } = await admin.from(table).select(fields).eq(column, id).maybeSingle();
      if (error) throw error;
      return data;
    };
    try {
      const verified = await admin.auth.getUser(token[1]);
      const actor = verified.data?.user?.id;
      if (verified.error || !actor) return fail(401, 'LOGIN_REQUIRED');
      if (actor !== ownerId || !await lookup('admins', 'user_id', actor)) return fail(403, 'FORBIDDEN');
      const [fresh, job, suspended] = await Promise.all([
        admin.auth.admin.getUserById(actor),
        lookup('account_withdrawal_jobs', 'target_id', actor),
        lookup('banned_users', 'user_id', actor, 'expires_at'),
      ]);
      if (fresh.error || !fresh.data?.user || Date.parse(fresh.data.user.banned_until) > Date.now() ||
          job || (suspended && !(Date.parse(suspended.expires_at) <= Date.now()))) return fail(403, 'FORBIDDEN');
      const limits = () => admin.from('creator_posting_limits');
      const fields = 'id,nickname,memo,created_at,expires_at';
      if (action === 'history') {
        const rows = await limits().select(fields).eq('moderator_id', actor)
          .order('created_at', { ascending: false }).range(offset, offset + 19);
        if (rows.error) throw rows.error;
        return res.json({ records: rows.data });
      }
      const cup = await lookup('worldcups', 'id', cupId, 'owner,creator,deleted_at');
      if (!cup || cup.deleted_at || cup.owner !== creatorId || cup.creator !== creatorId) return fail(409, 'CHANGED');
      const target = cup.owner;
      if (target === actor || protectedIds.has(target)) return fail(403, 'PROTECTED');
      const [profile, account, ...roles] = await Promise.all([
        lookup('profiles', 'id', target, 'nickname,is_admin,withdrawal_requested_at'),
        admin.auth.admin.getUserById(target),
        ...['admins','admin_users','account_review_admins','site_publishers'].map(t => lookup(t, 'user_id', target)),
        lookup('account_withdrawal_config', 'retained_user_id', target),
        lookup('account_withdrawal_jobs', 'target_id', target),
      ]);
      if (!profile || profile.nickname !== nickname || account.error || account.data?.user?.id !== target)
        return fail(409, 'CHANGED');
      const previous = await limits().select(fields).eq('moderator_id', actor).eq('user_id', target)
        .order('expires_at', { ascending: false }).limit(1).maybeSingle();
      if (previous.error) throw previous.error;
      const active = Date.parse(previous.data?.expires_at) > Date.now();
      if (action === 'status') return res.json({ record: previous.data, active });
      if (roles.some(Boolean) || profile.is_admin || profile.withdrawal_requested_at || account.data.user.is_anonymous)
        return fail(403, 'PROTECTED');
      if (active || Date.parse(account.data.user.banned_until) > Date.now()) return fail(409, 'ALREADY_BANNED');
      const saved = await limits().insert({
        user_id: target, moderator_id: actor, cup_id: cupId, nickname, memo: memo.trim(),
        expires_at: new Date(Date.now() + days * 86400000).toISOString(),
      }).select(fields).single();
      if (saved.error || !saved.data) throw Error('SAVE_FAILED');
      return res.json({ record: saved.data, active: true });
    } catch {
      return fail(502, 'CHECK_STATUS');
    }
  });
};
