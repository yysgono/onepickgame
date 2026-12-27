import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../utils/supabaseClient";

import { useLocation } from 'react-router-dom';
import { MOBILE_QUERY, isInteractive } from './mobilePolicy';

const MobileContext = createContext(false);
export function useMobileViewport() {
  return useContext(MobileContext);
}

const AdAccessContext = createContext(true);
const AffiliateAccessContext = createContext(false);
let adsScriptWasLoaded = false;

function loadAdSenseScript() {
  if (adsScriptWasLoaded || document.querySelector('script[data-onepick-adsense="true"]')) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.onepickAdsense = "true";
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2906270915716379";
  script.onload = () => { adsScriptWasLoaded = true; };
  document.head.appendChild(script);
}

function installAdFreeStyles() {
  if (document.getElementById("onepick-ad-free-style")) return;
  const style = document.createElement("style");
  style.id = "onepick-ad-free-style";
  style.textContent = `
    html[data-onepick-ad-free="true"] ins.adsbygoogle,
    html[data-onepick-ad-free="true"] .adsbygoogle,
    html[data-onepick-ad-free="true"] .google-auto-placed,
    html[data-onepick-ad-free="true"] [id^="google_ads_iframe_"],
    html[data-onepick-ad-free="true"] [id*="google_ads_iframe"],
    html[data-onepick-ad-free="true"] iframe[src*="googleads"],
    html[data-onepick-ad-free="true"] #google_image_div,
    html[data-onepick-ad-free="true"] [data-ad-client],
    html[data-onepick-ad-free="true"] [data-ad-slot] {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      min-width: 0 !important;
      min-height: 0 !important;
      overflow: hidden !important;
    }
  `;
  document.head.appendChild(style);
}

export function AdExclusionProvider({ children, isAdmin = false }) {
  const [adsAllowed, setAdsAllowed] = useState(null);
  const { pathname } = useLocation();
  const [mobile, setMobile] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.(MOBILE_QUERY).matches));
  const authRoute = /^\/(?:auth\/callback|(?:[a-z]{2}\/)?(?:login|signup|find-id|find-pw|reset-password|admin(?:-stats|-suggestions)?))(?:\/|$)/i.test(pathname);
  const accountAllowsAds = isAdmin || authRoute ? false : adsAllowed;
  const enabled = accountAllowsAds === true && !(mobile && isInteractive(pathname));

  useEffect(() => {
    const viewport = window.matchMedia?.(MOBILE_QUERY);
    if (!viewport) return;
    const update = () => setMobile(viewport.matches);
    update();
    viewport.addEventListener('change', update);
    return () => viewport.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (enabled) loadAdSenseScript();
  }, [enabled]);

  useEffect(() => {
    let active = true;
    let requestId = 0;
    let hasChecked = false;
    let sawAuthEvent = false;
    let checkedUserId = null;

    installAdFreeStyles();

    const checkUser = async (session) => {
      if (!active) return;
      const userId = session?.user?.id || null;
      if (hasChecked && userId === checkedUserId) return;
      const currentRequest = ++requestId;
      hasChecked = true;
      checkedUserId = userId;
      document.documentElement.dataset.onepickAdFree = "true";
      setAdsAllowed(null);

      let isAdFree = false;
      if (userId) {
        try {
          const { data, error } = await supabase
            .from("ad_free_members")
            .select("user_id")
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          isAdFree = Boolean(data);
        } catch {
          // Never start a non-removable Auto ads script on an uncertain account.
          if (active && currentRequest === requestId) { hasChecked = false; setAdsAllowed(false); }
          return;
        }
      }

      if (!active || currentRequest !== requestId) return;
      document.documentElement.dataset.onepickAdFree = isAdFree ? "true" : "false";
      setAdsAllowed(!isAdFree);
      if (isAdFree) {
        if (!adsScriptWasLoaded) {
          document.querySelector('script[data-onepick-adsense="true"]')?.remove();
        }
      }
    };

    // A stale anonymous getSession must not override a newer SIGNED_IN event.
    supabase.auth.getSession().then(({ data, error }) => {
      if (!sawAuthEvent && !error) return checkUser(data?.session || null);
      if (!sawAuthEvent && active) setAdsAllowed(false);
    }).catch(() => { if (!sawAuthEvent && active) setAdsAllowed(false); });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      sawAuthEvent = true;
      // Avoid making Supabase requests inside the auth state callback.
      queueMicrotask(() => checkUser(session || null));
    });

    return () => {
      active = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  return <MobileContext.Provider value={mobile}>
    <AffiliateAccessContext.Provider value={accountAllowsAds}>
      <AdAccessContext.Provider value={enabled}>{children}</AdAccessContext.Provider>
    </AffiliateAccessContext.Provider>
  </MobileContext.Provider>;
}

export function useAffiliateAdsAllowed() {
  return useContext(AffiliateAccessContext);
}

export function useAdsAllowed() {
  return useContext(AdAccessContext);
}
