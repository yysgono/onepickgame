'use strict';

// Use the same image for Open Graph and Twitter before React mounts.
// Only advertise dimensions for the two known, bundled images.
const sizes = new Map([
  ['/onepick-social.png', ['image/png', 1200, 630]],
  ['/ui/top9-example-v2.jpg', ['image/jpeg', 900, 900]],
]);

function socialImageHead(origin, src, alt) {
  if (!src) return '';
  const url = src.startsWith('/') ? origin + src : src;
  const size = sizes.get(src);
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const tag = (key, content) =>
    '<meta data-rh="true" ' + (key.startsWith('og:') ? 'property' : 'name') +
    '="' + key + '" content="' + escape(content) + '">';
  return tag('og:type', 'website') + tag('og:image', url) +
    (size ? tag('og:image:type', size[0]) + tag('og:image:width', size[1]) + tag('og:image:height', size[2]) : '') +
    tag('og:image:alt', alt) + tag('twitter:card', 'summary_large_image') +
    tag('twitter:image', url) + tag('twitter:image:alt', alt);
}

module.exports = {socialImageHead};
