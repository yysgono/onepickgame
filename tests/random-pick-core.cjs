const assert=require('node:assert/strict'),fs=require('node:fs');
const babel = require('@babel/core');
(async()=>{
const core=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/utils/randomPickCore.js')).toString('base64'));
const rows=Array.from({length:17},(_,i)=>({id:String(i),name:`Candidate ${i}`,enabled:i!==3,image:''}));
const original=JSON.stringify(rows);const rand=n=>Math.floor(n/2);
for(const mode of core.MODES){const draw=core.createDraw(mode,rows,3,rand);assert.equal(draw.pool.length,16);if(mode==='pinball'){assert.equal(draw.winner,null);assert(Number.isInteger(draw.seed));continue;}assert(!draw.ordered.some(x=>x.id==='3'));assert.equal(new Set(draw.ordered.map(x=>x.id)).size,16);if(mode==='teams'){assert.deepEqual(draw.groups.map(g=>g.length),[6,5,5]);}if(mode==='ladder'){assert.equal(new Set(draw.destinations).size,16);assert(draw.rungs.every(r=>r.left>=0&&r.left<15));}}
assert.equal(JSON.stringify(rows),original);assert.throws(()=>core.createDraw('wheel',[],2));assert.throws(()=>core.createDraw('bad',rows));
assert.equal(core.safeImage('javascript:alert(1)'), '');assert.equal(core.safeImage('https://x.test/a.mp4'),'');assert.equal(core.normalizeCandidates([{name:'Text'}])[0].image,'');assert.equal(core.normalizeCandidates('invalid').length,0);assert.equal(core.normalizeCandidates(Array(300).fill({name:'x'})).length,200);
let reads=0;assert.equal(core.randomInt(3,{getRandomValues(a){a[0]=reads++?4:0xffffffff;}}),1);assert.equal(reads,2);assert.throws(()=>core.randomInt(0));
const localization = babel.transformFileSync('src/utils/localization.js', {
  configFile: false,
  babelrc: false,
  presets: [['@babel/preset-env', { targets: { node: 'current' } }]],
}).code;
const localizationModule = { exports: {} };
new Function('require', 'module', 'exports', localization)(
  () => require('../src/seo/worldcupMetadata.cjs'),
  localizationModule,
  localizationModule.exports,
);
const { SUPPORTED_LANGS } = localizationModule.exports;
const copy = require('../src/components/randomPick/randomPickCopy.json');
assert.deepEqual(Object.keys(copy).sort(), [...SUPPORTED_LANGS].sort());
for (const [lang, labels] of Object.entries(copy)) {
  assert.deepEqual(Object.keys(labels.modes).sort(), [...core.MODES].sort(), lang);
  assert(Object.values(labels).every(value => value !== undefined && value !== ''), lang);
}
console.log(`PASS: ${core.MODES.length} random modes and ${SUPPORTED_LANGS.length} supported locales`);
})().catch(e=>{console.error(e);process.exitCode=1;});
