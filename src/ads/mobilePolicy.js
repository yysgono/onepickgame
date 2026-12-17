// Interactive screens should not start an ad request between controls.
const MOBILE_QUERY = '(max-width: 767px)';
function isInteractive(pathname) {
  return /^\/[a-z]{2}\/(?:select-round(?:\/[^/]+)?|match\/[^/]+\/[^/]+|quiz\/[^/]+|tier-list\/create(?:\/[^/]+)?|mytop9(?:\/templates\/[^/]+)?)\/?$/i.test(pathname);
}
function hideHeaderBanner(pathname) {
  return isInteractive(pathname) || /^\/[a-z]{2}\/ideal-type-world-cup\/?$/i.test(pathname);
}
module.exports = {MOBILE_QUERY, isInteractive, hideHeaderBanner};
