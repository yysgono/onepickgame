const assert = require('node:assert/strict');
const register = require('../worldcup-creator-ban.cjs');
const actor = '0e2757ec-af51-4310-bb74-e4eae838b7bf';
const target = '00000000-0000-4000-8000-000000000002';
const cupId = '00000000-0000-4000-8000-000000000003';
const origin = 'https://www.onepickgame.com';
const test = require('node:test');
async function run(options = {}) {
  let handler, code = 200, writes = [];
  const user = id => ({ data: { user: { id, banned_until: options.banned === id ? '2099-01-01' : null } } });
  const admin = {
    auth: { getUser: () => user(options.other ? cupId : actor), admin: { getUserById: user,
      updateUserById() { throw Error('Must not ban login'); } } },
    from(table) {
      if (table === 'creator_posting_limits') return {
        select(){return this;}, eq(){return this;}, order(){return this;}, limit(){return this;},
        maybeSingle(){return {data:options.active ? {expires_at:'2099-01-01'} : null};},
        range(){return {data:[]};},
        insert(row){writes.push([row.user_id,row.memo,Math.round((Date.parse(row.expires_at)-Date.now())/86400000)]);return this;},
        single(){return {data:{id:'test'}};}
      };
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
    body:{cupId,creatorId:target,action:'restrict',memo:' private ',nickname:'test',days:7,...options.body}},
    {set(){},status(value){code=value;return this;},json(){}});
  return {code,writes};
}
test('only the verified creator can be banned for an allowed duration', async () => {
  for (const days of [1,7,30,36500])
    assert.deepEqual(await run({body:{days}}),{code:200,writes:[[target,'private',days]]});
});
test('reject unauthorized, stale, duplicate and protected targets without writes',async()=>{
  for(const [opts,code] of [
    [{headers:{authorization:''}},401],[{headers:{origin:'https://invalid.example'}},403],
    [{member:true},403],[{banned:actor},403],[{protected:true},403],[{deleted:true},409],
    [{body:{creatorId:actor}},409],[{owner:actor,body:{creatorId:actor}},403],
    [{body:{nickname:'changed'}},409],[{body:{days:0}},400],[{banned:target},409],
    [{failure:'account_review_admins'},502],[{active:true},409],[{body:{memo:' '}},400],
    [{body:{memo:'a'.repeat(501)}},400],[{body:{action:undefined}},400],
    [{other:true,body:{action:'history'}},403],[{other:true,body:{action:'status'}},403],
  ]) assert.deepEqual(await run(opts),{code,writes:[]});
});
test('status and private history are read only',async()=>{
  for (const action of ['history','status']) assert.deepEqual(await run({body:{action}}),{code:200,writes:[]});
});
