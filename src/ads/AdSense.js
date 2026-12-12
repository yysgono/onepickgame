import React, { useEffect, useRef } from "react";
import { useAdsAllowed } from "./AdExclusionProvider";

export default function AdSense({
  slot,
  format = "auto",
  responsive = true,
  lazy = false,
  style = {},
  className = "",
}) {
  const adRef = useRef(null);
  const requested = useRef(null);
  const adsAllowed = useAdsAllowed();

  useEffect(() => {
    const element = adRef.current;
    if (!adsAllowed || !element) return;

    function requestAd() {
      if (requested.current === element || element.hasAttribute("data-adsbygoogle-status")) return;
      if (!element.isConnected || !element.clientWidth) return;
      requested.current = element;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (error) {
        console.warn("AdSense error", error);
      }
    }

    if (!lazy || !window.IntersectionObserver) {
      requestAd();
      return;
    }

    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        requestAd();
      }
    }, { rootMargin: "400px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [adsAllowed, lazy]);

  if (!adsAllowed) return null;

  return (
    <ins
      ref={adRef}
      className={`adsbygoogle ${className}`}
      style={{
        display: "block",
        textAlign: "center",
        margin: "16px auto",
        ...style,
      }}
      data-ad-client="ca-pub-2906270915716379"
      data-ad-slot={slot}
      data-ad-format={format}
      data-full-width-responsive={responsive ? "true" : "false"}
    />
  );
}
