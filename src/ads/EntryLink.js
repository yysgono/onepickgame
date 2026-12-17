import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isInteractive } from './mobilePolicy';
import { useAdsAllowed, useMobileViewport } from './AdExclusionProvider';

// Let the browser open a clean document when entering a game from a mobile
// listing with Auto ads. Keep ordinary SPA navigation for in-game state.
const EntryLink = React.forwardRef(function EntryLink({to, reloadDocument, ...props}, ref) {
  const mobile = useMobileViewport();
  const adsAllowed = useAdsAllowed();
  const {pathname} = useLocation();
  const target = typeof to === 'string' ? to.split(/[?#]/)[0] : to?.pathname;
  const fresh = mobile && adsAllowed && isInteractive(target) && !isInteractive(pathname) && !props.state;
  return <Link {...props} to={to} ref={ref} reloadDocument={reloadDocument ?? Boolean(fresh)}/>;
});
export default EntryLink;
