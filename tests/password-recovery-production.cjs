// Exercise the compiled client with the real SDK and an in-memory Auth endpoint.
const assert = require('node:assert/strict');
const {browser} = require('./platform-home-navigation-production.cjs');
const words = require('../src/components/passwordResetCopy.json');
const {url} = require('../src/utils/publicSupabaseConfig');
const loginKey = 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token';
const recoveryKey = 'onepick.password-recovery';
const user = {id:'11111111-1111-4111-8111-111111111111',email:'reset@example.test',app_metadata:{},user_metadata:{}};
const expiry = Math.floor(Date.now()/1000) + 3600;
const payload = Buffer.from(JSON.stringify({sub:user.id,exp:expiry})).toString('base64url');
const access = 'eyJhbGciOiJIUzI1NiJ9.' + payload + '.dGVzdA';
const session = {access_token:access, refresh_token:'fixture-reset', expires_in:3600, token_type:'bearer', user};
const fragment = '#access_token=' + access + '&refresh_token=fixture-reset&type=recovery';
const requests = [];
const reply = (data, status=200) => new Response(data ? JSON.stringify(data) : null, {status,headers:{'Content-Type':'application/json'}});
function auth(u, init) {
  const method = init.method || 'GET', path = u.pathname.slice('/auth/v1/'.length);
  const body = init.body ? JSON.parse(init.body) : {};
  const bearer = new Headers(init.headers).get('authorization');
  requests.push({method, path, body, bearer, redirect:u.searchParams.get('redirect_to')});
  if (path === 'recover') return reply({});
  if (path === 'verify') {
    if (body.token_hash === 'expired') return reply({msg:'Expired',error_code:'otp_expired'},403);
    return reply(session);
  }
  if (path === 'logout') return reply(null,204);
  if (path === 'user' && bearer === 'Bearer ' + access) {
    if (body.password === 'old-secret') return reply({msg:'Same',error_code:'same_password'},422);
    return reply(user);
  }
  return reply({msg:'Invalid'},401);
}
async function withPage(route, options, test) {
  requests.length=0;
  const page=browser(route,{...options,auth});
  try { await test(page); page.assertErrors(); }
  finally {
    // Let Helmet finish writing the new head before the document is detached.
    await new Promise(resolve=>page.w.requestAnimationFrame(resolve));
    page.close();
  }
}
function submit(b, password, confirmation) {
  const form = b.d.querySelector('.password-reset form');
  form.elements.password.value = password;
  form.elements.confirmPassword.value = confirmation;
  form.dispatchEvent(new b.w.Event('submit', {bubbles:true,cancelable:true}));
}
async function main() {
  const ready = b => b.wait(()=>b.d.querySelector('.password-reset form'));
  const finished = b => b.wait(()=>b.d.querySelector('.password-reset a[href$="/login"]'));
  for (const [route,lang] of [['/ko/reset-password','ko'],['/fr/reset-password#error=access_denied&error_code=otp_expired','fr'],['/reset-password?type=recovery&token_hash=expired','ko']]) {
    await withPage(route,{member:true},async b=>{
      await finished(b);
      assert.equal(b.d.querySelector('[role=alert]').textContent,words[lang].invalid);
      assert(b.d.querySelector('a[href="/'+lang+'/find-pw"]'));
      assert.equal(b.w.location.search+b.w.location.hash,'');
      assert(!b.d.querySelector('input[type=password]'));
      assert(!requests.some(r=>r.method==='PUT'));
      assert(b.w.localStorage.getItem(loginKey));
    });
  }
  let saved, marker;
  await withPage('/en/reset-password'+fragment,{member:true},async b=>{
    await ready(b);
    assert.equal(b.w.location.hash,'');
    assert.equal(b.w.location.pathname,'/en/reset-password');
    assert.equal(b.d.querySelector('h1').textContent,words.en.save);
    await b.wait(()=>!b.d.querySelector('link[rel=canonical]'));
    assert.equal(b.d.querySelector('meta[name=robots]').content,'noindex, nofollow');
    assert(!b.d.querySelector('.onepick-header'));
    saved=b.w.sessionStorage.getItem(recoveryKey);
    marker=b.w.history.state;
    assert(saved && marker.passwordRecovery);
    submit(b,'abc123','abc124');
    await b.wait(()=>b.d.querySelector('[role=alert]')?.textContent===words.en.mismatch);
    assert(!requests.some(r=>r.method==='PUT'));
    submit(b,'old-secret','old-secret');
    await b.wait(()=>b.d.querySelector('[role=alert]')?.textContent===words.en.different);
    assert.equal(requests.filter(r=>r.method==='PUT').length,1);
  });
  await withPage('/en/reset-password',{member:true,beforeParse(w){
    w.sessionStorage.setItem(recoveryKey,saved);w.history.replaceState(marker,'',w.location.href);
  }},async b=>{
    await ready(b);
    submit(b,'new-secret','new-secret');
    await b.wait(()=>b.d.querySelector('[role=status]')?.textContent===words.en.done);
    const puts=requests.filter(r=>r.method==='PUT');
    assert.equal(puts.length,1);
    assert.equal(puts[0].bearer,'Bearer '+access);
    assert.equal(puts[0].body.password,'new-secret');
    assert.equal(b.w.sessionStorage.getItem(recoveryKey),null);
    assert.equal(JSON.parse(b.w.localStorage.getItem(loginKey)).refresh_token,'fixture-refresh');
  });
  await withPage('/en/reset-password',{beforeParse(w){
    const stale = { ...JSON.parse(saved), until: Date.now()-1000 };
    w.sessionStorage.setItem(recoveryKey,JSON.stringify(stale));
    w.history.replaceState(marker,'',w.location.href);
  }},async b=>{
    await finished(b);
    assert.equal(b.d.querySelector('[role=alert]').textContent,words.en.invalid);
    assert.equal(b.w.sessionStorage.getItem(recoveryKey),null);
    assert(!requests.some(r=>r.path==='user'));
  });
  await withPage('/ja/reset-password?token_hash=test&type=recovery',{},async b=>{
    await ready(b);
    assert.equal(b.w.location.search,'');
    assert.equal(requests.filter(r=>r.path==='verify'&&r.body.type==='recovery').length,1);
    assert.equal(b.d.querySelector('h1').textContent,words.ja.save);
  });
  for(const path of ['/fr','/auth/callback','/']) {
    await withPage(path+fragment,{},async b=>{
      await ready(b);
      assert.equal(b.w.location.pathname,(path==='/fr'?'/fr':'/ko')+'/reset-password');
      assert.equal(b.w.localStorage.getItem(loginKey),null);
    });
  }
  await withPage('/ko/find-pw',{},async b=>{
    await b.wait(()=>b.d.querySelector('input[type=email]'));
    const field=b.d.querySelector('input[type=email]');
    Object.getOwnPropertyDescriptor(b.w.HTMLInputElement.prototype,'value').set.call(field,user.email);
    field.dispatchEvent(new b.w.Event('input',{bubbles:true}));
    b.click(field.form.querySelector('button[type=submit]'));
    await b.wait(()=>requests.some(r=>r.path==='recover'));
    const request=requests.find(r=>r.path==='recover');
    assert.equal(request.body.email,user.email);
    assert.equal(request.redirect,'https://www.onepickgame.com/ko/reset-password');
  });
  await withPage('/en',{member:true,beforeParse(w){w.alert=()=>{};}},async b=>{
    await b.wait(()=>b.d.querySelector('.onepick-profile-dropdown button'));
    b.click(b.d.querySelector('.onepick-profile-dropdown button'));
    const label=require('../src/locales/en/translation.json').send_pw_reset;
    const button=()=>[...b.d.querySelectorAll('[role=dialog] button')].find(node=>node.textContent.trim()===label);
    await b.wait(button);
    b.click(button());
    await b.wait(()=>requests.some(r=>r.path==='recover'));
    const request=requests.find(r=>r.path==='recover');
    assert.equal(request.body.email,'member@example.test');
    assert.equal(request.redirect,'https://www.onepickgame.com/en/reset-password');
  });
  console.log('PASS reset requests from both screens, localized links, legacy redirects, OTP and session recovery, expiry, validation, reload, and isolation from normal login.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
