import React from "react";

const watchLabels = {
  ko: "YouTube에서 보기", en: "Watch on YouTube", ja: "YouTubeで見る",
  zh: "在 YouTube 观看", es: "Ver en YouTube", fr: "Voir sur YouTube",
  vi: "Xem trên YouTube", de: "Auf YouTube ansehen", ru: "Смотреть на YouTube",
  id: "Tonton di YouTube", pt: "Ver no YouTube", hi: "YouTube पर देखें",
  tr: "YouTube’da izle", th: "ดูบน YouTube", ar: "مشاهدة على YouTube",
  bn: "YouTube-এ দেখুন", it: "Guarda su YouTube", pl: "Obejrzyj na YouTube",
  nl: "Bekijk op YouTube", cs: "Přehrát na YouTube",
};

export function youtubeWatchUrl(url, id) {
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const watch = new URL("https://www.youtube.com/watch");
  watch.searchParams.set("v", id);
  const params = new URLSearchParams(url.split("?")[1]?.split("#")[0]);
  const time = params.get("start") || params.get("t");
  if (time && /^(?:\d{1,8}|(?=\d)(?:\d{1,4}h)?(?:\d{1,5}m)?(?:\d{1,8}s)?)$/.test(time)) {
    watch.searchParams.set("t", time);
  }
  return watch.href;
}

export default function WatchLink({ href, lang, name, mobile }) {
  const youtubeLabel = watchLabels[lang] || watchLabels.en;
  const label = href?.startsWith("https://www.tiktok.com/")
    ? (lang === "tr" ? "TikTok’ta izle" : youtubeLabel.replace("YouTube", "TikTok"))
    : youtubeLabel;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={name ? label + " · " + name : label}
      onClick={event => event.stopPropagation()}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: "100%", boxSizing: "border-box", flexShrink: 0, minHeight: 44,
        padding: "6px 5px", gap: 5, background: "#fff5f5", color: "#ad1221",
        borderBottom: "1px solid #f1dada", fontSize: mobile ? 13 : 16,
        fontWeight: 800, lineHeight: 1.25, textAlign: "center", zIndex: 2,
        textDecoration: "none", outlineOffset: -3, overflowWrap: "anywhere",
      }}
    >
      <span>{label}</span><span aria-hidden="true">↗</span>
    </a>
  );
}

