const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');
const utils = fs.readFileSync('src/utils.js','utf8');
const page = fs.readFileSync('src/components/Match.js','utf8');
const extract = (s,start,end) => {
  const i=s.indexOf(start), j=s.indexOf(end,i);
  assert.ok(i>=0 && j>i);
  return s.slice(i,j);
};
const calcStatsFromMatchHistory = Function('return '+extract(utils,'function calcStatsFromMatchHistory','export function getMostWinnerFromDB'))();
const rpc = extract(utils,'async function saveWorldcupResult','export async function insertWinnerLog');
const finish = extract(page,'async function handleFinish','useEffect(() => {');
for (const [n,size] of [[3801,8],[3658,32]]) {
  test('save '+size+' of '+n+' and retry after rollback',async()=>{
    assert.doesNotMatch(page,/deleteOldWinnerLogAndStats/);
    const cup={id:'cup',data:Array.from({length:n},(_,id)=>({id:String(id),name:'player '+id,image:'image'}))};
    let players=cup.data.slice(0,size),history=[];
    while(players.length>1){
      const next=[];
      for(let i=0;i<players.length;i+=2){
        history.push({c1:players[i],c2:players[i+1],winner:players[i]});
        next.push(players[i]);
      }
      players=next;
    }
    const calls=[];
    const saveWorldcupResult=Function('supabase','getUserOrGuestId','currentActivityLanguage','return '+rpc)(
      {rpc:async (name,body)=>{calls.push({name,body});return calls.length===1?{error:Error('timeout')}:{data:n}}},
      async()=>({guest_id:'guest'}),x=>x);
    let retry,redirect,metrics=0,h2h=0;
    const noop=()=>{};
    const env={cup,calcStatsFromMatchHistory,saveWorldcupResult,matchLanguage:'en',finishLock:{current:false},
      setSaving:noop,setError:noop,t:x=>x,console:{error:noop,warn:noop},setRetryResult:x=>{retry=x},
      invalidateStatsCache:noop,finishMetric:()=>metrics++,gameMetric:{current:null},
      saveHeadToHeadStats:async()=>h2h++,matchStateKey:'key',matchLanguageSwitchKey:'lang',
      sessionStorage:{removeItem(){throw Error('private mode')}},setShouldRedirect:x=>{redirect=x},onResult:noop};
    const handle=Function(...Object.keys(env),'return '+finish)(...Object.values(env));
    await Promise.all([handle(players[0],history),handle(players[0],history)]);
    assert.equal(calls.length,1);
    assert.ok(retry && !redirect && !metrics && !h2h);
    await handle(retry.winner,retry.finalMatchHistory);
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0],calls[1]);
    assert.equal(calls[1].name,'save_worldcup_result_v1');
    const {p_stats,p_winner_id,p_language}=calls[1].body;
    assert.equal(p_winner_id,players[0].id);
    assert.equal(p_language,'en');
    assert.equal(p_stats.length,size);
    assert.equal(p_stats.reduce((sum,s)=>sum+s.m,0),2*(size-1));
    assert.equal(p_stats.reduce((sum,s)=>sum+s.w,0),size-1);
    assert.ok(p_stats.every(s=>!('image' in s || 'name' in s)));
    assert.ok(!retry && redirect.winner===players[0] && metrics===1 && h2h===1);
  });
}
