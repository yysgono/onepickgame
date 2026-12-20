const assert = require('node:assert/strict');
const register = require('../worldcup-creator-ban.cjs');
const actor = '00000000-0000-4000-8000-000000000001';
const target = '00000000-0000-4000-8000-000000000002';
const cupId = '00000000-0000-4000-8000-000000000003';
const origin = 'https://www.onepickgame.com';
const test = require('node:test');
async function run(options = {}) {
  let handler, code = 200, writes = [];
  const user = id => ({ data: { user: { id, banned_until: options.banned === id ? '2099-01-01' : null } } });
  const admin = {
    auth: { getUser: () => user(actor), admin: { getUserById: user,
      updateUserById(id, params) {
        writes.push([id,params.ban_duration]);
        return { data: { user: { id, banned_until: '2099-01-01' } } };
      } } },
    from(table) {
      return { select() { return this; }, eq(field,id) {
        return { maybeSingle() {
          const rows = { admins: id === actor && !options.member ? {user_id:actor} : null,
            worldcups: { owner: options.owner || target, creator: options.owner || target, deleted_at: options.deleted },
            profiles: { nickname: 'test', is_admin: options.protected } };
          if (table === options.failure) return {error: Error('unavailable')};
          return {data:rows[table] || null};
        }};
      }};
    },
  };
  register({ post(path,fn) { handler = fn; } }, admin, origin);
  await handler({headers:{origin,authorization:'Bearer fake',...options.headers}, is:()=>true,
    body:{cupId,creatorId:target,nickname:'test',days:7,...options.body}},
    {set(){},status(value){code=value;return this;},json(){}});
  return {code,writes};
}
test('only the verified creator can be banned for an allowed duration', async () => {
  for (const [days,duration] of [[1,'24h'],[7,'168h'],[30,'720h'],[36500,'876000h']])
    assert.deepEqual(await run({body:{days}}),{code:200,writes:[[target,duration]]});
});
test('reject unauthorized, stale, duplicate and protected targets without writes',async()=>{
  for(const [opts,code] of [
    [{headers:{authorization:''}},401],[{headers:{origin:'https://invalid.example'}},403],
    [{member:true},403],[{banned:actor},403],[{protected:true},403],[{deleted:true},409],
    [{body:{creatorId:actor}},409],[{owner:actor,body:{creatorId:actor}},403],
    [{body:{nickname:'changed'}},409],[{body:{days:0}},400],[{banned:target},409],
    [{failure:'account_review_admins'},502],
  ]) assert.deepEqual(await run(opts),{code,writes:[]});
});
