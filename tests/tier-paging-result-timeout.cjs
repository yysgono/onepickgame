const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const test = require('node:test');

const utils = readFileSync('src/utils.js','utf8');
const save = utils.slice(utils.indexOf('export async function saveWorldcupResult'),utils.indexOf('export async function insertWinnerLog'));
const timedOut = {error:{code:'57014',message:'canceling statement due to statement timeout'}};
const guest = {guest_id:'guest',user_id:null};
const member = {guest_id:null,user_id:'member'};
const stats = [{candidate_id:'winner',match_count:1,match_wins:1},{candidate_id:'unused',match_count:0,match_wins:0}];
function simulate(responses, players) {
  const calls = [];
  const client = {rpc: async (name, args) => {
    assert.equal(name,'save_worldcup_result_v1');
    calls.push(args);
    return responses.shift();
  }};
  const run = new Function('supabase','getUserOrGuestId','currentActivityLanguage','setTimeout',
    save.replace('export ','')+';return saveWorldcupResult')(client,async()=>players.shift(),lang=>lang,fn=>fn());
  return {calls, submit:()=>run('cup','winner','ko',stats)};
}
test('only one retry after an explicit PostgreSQL timeout, same player and payload',async()=>{
  for (const player of [guest,member]) {
    const {submit,calls}=simulate([timedOut,{data:2}],[player,player]);
    await submit();
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0],calls[1]);
    assert.equal(calls[0].p_guest_id,player.guest_id);
    assert.equal(calls[0].p_language,'ko');
    assert.deepEqual(calls[0].p_stats,[{id:'winner',w:1,m:1}]);
  }
});
test('never retry an unconfirmed write or replay as a different user',async()=>{
  for (const [response,player] of [[{error:{code:'network'}},guest],[{error:{code:'23503'}},guest],[{data:0},member],[timedOut,member],[{error:{code:'57014',message:'canceling statement due to user request'}},guest]]) {
    const {submit,calls}=simulate([response],[guest,player]);
    await assert.rejects(submit);
    assert.equal(calls.length,1);
  }
  const {submit,calls}=simulate([timedOut,timedOut],[member,member]);
  await assert.rejects(submit);
  assert.equal(calls.length,2);
});
const page=readFileSync('src/components/TierListPage.js','utf8');
function queryFor(changes) {
  const params={cleanSearch:'롤',sort:'latest',from:8,to:16,category:'all',mineOnly:false,currentUserId:null,
    sourceWorldcupFilter:'',presetNameFilter:'',tagFilter:'',aliasSource:null,...changes};
  const calls=[];
  const client={};
  for(const name of ['from','rpc','select','order','eq','contains','range']) client[name]=(...args)=>{calls.push([name,...args]);return client};
  const body=page.slice(page.indexOf('const fields =',page.indexOf('const cleanSearch =')),page.indexOf('const requestKey = JSON.stringify([listKey'));
  new Function('supabase',...Object.keys(params),body)(client,...Object.values(params));
  return calls;
}
test('ranked search keeps all filters and does not apply a second offset',()=>{
  const calls=queryFor({category:'game',sort:'popular',mineOnly:true,currentUserId:'user',tagFilter:'tag',sourceWorldcupFilter:'source',presetNameFilter:'fallback'});
  assert.deepEqual(calls[0],['rpc','tier_search_page_v1',{p_term:'롤',p_sort:'popular',p_start:8,p_category:'game',p_owner:'user',p_tag:'tag',p_source:'source',p_preset:null}]);
  assert.deepEqual(calls.map(c=>c[0]),['rpc','select']);
  assert.equal(queryFor({presetNameFilter:'preset'})[0][2].p_preset,'preset');
});
test('non-search filters and source aliases retain the original paging',()=>{
  const calls=queryFor({cleanSearch:'',aliasSource:'alias',sort:'mostCreated'});
  assert.deepEqual(calls[0],['from','tier_list_home_cards']);
  assert.deepEqual(calls[2],['eq','source_worldcup_id','alias']);
  assert.deepEqual(calls.at(-1),['range',8,16]);
  assert.deepEqual(calls.filter(c=>c[0]==='order').map(c=>c[1]),['clone_count','created_at','id']);
});
