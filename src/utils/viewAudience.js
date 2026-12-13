// This is only a statistics filter, never an access rule. Keep the same page,
// links, view-count reads and SEO metadata for every visitor.
const searchCrawler = /(?:^|[\s;(])(?:Yeti|Googlebot(?:-Image|-Video|-News)?|bingbot)(?=[/;\s)]|$)/i;

function shouldRecordView(userAgent) {
  if (userAgent === undefined) {
    try {
      userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent;
    } catch {
      return true;
    }
  }
  return !searchCrawler.test(userAgent || '');
}
module.exports = { shouldRecordView };
