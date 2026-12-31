// Interactive screens should not start an ad request between controls.
const MOBILE_QUERY = '(max-width: 767px)';
function isInteractive(pathname) {
  return /^\/[a-z]{2}\/(?:select-round(?:\/[^/]+)?|match\/[^/]+\/[^/]+|quiz\/[^/]+|tier-list\/create(?:\/[^/]+)?|mytop9(?:\/templates\/[^/]+)?)\/?$/i.test(pathname);
}
function isBoardResult(pathname) {
  return /^\/[a-z]{2}\/mytop9\/[^/]+\/?$/i.test(pathname);
}
function hideHeaderBanner(pathname) {
  return isInteractive(pathname) || isBoardResult(pathname) || /^\/[a-z]{2}\/(?:ideal-type-world-cup|quiz)\/?$/i.test(pathname);
}
module.exports = {MOBILE_QUERY, isInteractive, isBoardResult, hideHeaderBanner};
