const assert=require('assert'),fs=require('fs'),vm=require('vm'),babel=require('@babel/core'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server'),{JSDOM}=require('jsdom');
let pathname='/',helmetStyle='';const moduleExports={};const code=babel.transformSync(fs.readFileSync(__dirname+'/../src/ads/AdGuard.js','utf8'),{presets:['@babel/preset-react'],plugins:['@babel/plugin-transform-modules-commonjs'],babelrc:false,configFile:false}).code;
vm.runInNewContext(code,{exports:moduleExports,require:name=>name==='react'?React:name==='react-router-dom'?{useLocation:()=>({pathname})}:{Helmet:({children})=>{helmetStyle=children.props.children;return null;}}});
function markup(admin){helmetStyle='';renderToStaticMarkup(React.createElement(moduleExports.default,{isAdmin:admin}));return helmetStyle?`<style>${helmetStyle}</style>`:'';}
assert.equal(markup(false),'');
const {LANGUAGES}=require('../src/seo/sitePaths');
for(const url of ['/',...LANGUAGES.flatMap(lang=>['/'+lang,'/'+lang+'/quiz','/'+lang+'/tier-list'])]){pathname=url;const html=markup(true);const dom=new JSDOM(`<html><head>${html}</head><body><div id="aswift_3_host" style="position:relative;width:160px;height:600px"><iframe id="aswift_3"></iframe></div><a id="content-link" href="/ko/notices">Notice</a></body></html>`);const host=dom.window.getComputedStyle(dom.window.document.getElementById('aswift_3_host'));assert.equal(host.display,'none');assert.equal(host.pointerEvents,'none');assert.equal(dom.window.document.styleSheets[0].cssRules[0].style.getPropertyPriority('width'),'important');assert.notEqual(dom.window.getComputedStyle(dom.window.document.getElementById('content-link')).display,'none');assert.equal(markup(false),'');dom.window.close();}
for(const url of ['/ko/notice','/ko/notices','/en/notices/123','/ko/admin']){pathname=url;assert(markup(false).includes('aswift_'));}
for (const lang of LANGUAGES) {
  for (const page of ['notice','notices','notices/123','admin','admin-stats','privacy-policy','terms-of-service']) {
    pathname='/'+lang+'/'+page;
    const dom=new JSDOM(markup(false)+'<iframe id="aswift_3"></iframe><div id="aswift_other_content">Visible</div>');
    const {document}=dom.window;
    assert.equal(dom.window.getComputedStyle(document.querySelector('iframe')).display,'none',pathname);
    assert.notEqual(dom.window.getComputedStyle(document.querySelector('div')).display,'none');
    dom.window.close();
  }
  for (const page of ['notices-other','ideal-type-world-cup','mytop9']) {
    pathname='/'+lang+'/'+page;
    assert.equal(markup(false),'');
  }
}
console.log('PASS: admin orphan ad host/iframe hidden and non-interactive, normal public ads untouched, notice routes covered, content links retained');
