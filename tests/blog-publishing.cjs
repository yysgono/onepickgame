const {test} = require('node:test');
const assert = require('node:assert/strict');
const seo = require('../src/seo/blogSeo');
const sanitize = require('../rich-text-server.cjs');
const origin = 'https://www.onepickgame.com';

test('Hide the header summary only when the complete opening paragraph already contains it', () => {
  const intro = sanitize('<p>내 <a href="/ko/mytop9">최애</a> &amp; 친구</p><p>Keep me.</p>');
  assert.equal(seo.repeatsLead('내 최애 & 친구',intro),true);
  assert.equal(seo.repeatsLead('내 최애',intro),false);
  assert.equal(seo.repeatsLead('내 최애 & 친구','<h2>Heading</h2>'+intro),false);
  assert.equal(seo.repeatsLead('','<p></p>'),false);
  assert.match(intro,/href="\/ko\/mytop9"/);
});

test('Public blog images are usable as previews, with a fallback for private or unrelated URLs', () => {
  const src = 'https://irfyuvuazhujtlgpkfci.supabase.co/storage/v1/object/public/publishing-blog-images/sample.webp';
  const preview = url => seo.postImage(origin,sanitize('<img src="'+url+'" alt="test">'));
  assert.equal(preview(src),src);
  for(const url of [src+'?token=example',src.replace('.co/','.co.example.com/'),src.replace('public/','sign/'),'javascript:void(0)','']) {
    assert.equal(preview(url),origin+'/onepick-social.png');
  }
});

test('Server sanitizer preserves only approved rel tokens and identifies editorial referrals', () => {
  const link = (href,rel) => sanitize('<a href="'+href+'" rel="'+rel+'">test</a>');
  assert.match(link('https://example.com','opener SPONSORED nofollow ugc sponsored'),/rel="noopener noreferrer sponsored nofollow ugc"/);
  assert.match(link('https://www.epidemicsound.com/referral/code/',''),/noreferrer sponsored/);
  assert.doesNotMatch(link('https://www.epidemicsound.com.example.com/referral/code/',''),/sponsored/);
  assert.doesNotMatch(link('/ko/blog','opener'),/rel="opener|sponsored/);
});
