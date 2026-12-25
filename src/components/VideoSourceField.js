import React from "react";

const copy = {
  ko: ["영상 바로가기 (선택)", "올바른 YouTube 또는 TikTok 영상 주소를 입력해 주세요."],
  en: ["Video link (optional)", "Enter a valid YouTube or TikTok video URL."],
  ja: ["動画リンク（任意）", "YouTube または TikTok の正しい動画URLを入力してください。"],
  zh: ["视频链接（可选）", "请输入有效的 YouTube 或 TikTok 视频链接。"],
  es: ["Enlace al vídeo (opcional)", "Introduce un enlace válido a un vídeo de YouTube o TikTok."],
  fr: ["Lien vidéo (facultatif)", "Saisissez un lien valide vers une vidéo YouTube ou TikTok."],
  vi: ["Liên kết video (không bắt buộc)", "Nhập liên kết video YouTube hoặc TikTok hợp lệ."],
  de: ["Videolink (optional)", "Gib einen gültigen YouTube- oder TikTok-Videolink ein."],
  ru: ["Ссылка на видео (необязательно)", "Введите корректную ссылку на видео YouTube или TikTok."],
  id: ["Tautan video (opsional)", "Masukkan tautan video YouTube atau TikTok yang valid."],
  pt: ["Link do vídeo (opcional)", "Insira um link válido de vídeo do YouTube ou TikTok."],
  hi: ["वीडियो लिंक (वैकल्पिक)", "YouTube या TikTok वीडियो का सही लिंक डालें।"],
  tr: ["Video bağlantısı (isteğe bağlı)", "Geçerli bir YouTube veya TikTok video bağlantısı girin."],
  th: ["ลิงก์วิดีโอ (ไม่บังคับ)", "ใส่ลิงก์วิดีโอ YouTube หรือ TikTok ที่ถูกต้อง"],
  ar: ["رابط الفيديو (اختياري)", "أدخل رابط فيديو صالحًا من YouTube أو TikTok."],
  bn: ["ভিডিও লিংক (ঐচ্ছিক)", "YouTube বা TikTok ভিডিওর সঠিক লিংক দিন।"],
  it: ["Link al video (facoltativo)", "Inserisci un link valido a un video di YouTube o TikTok."],
  pl: ["Link do filmu (opcjonalnie)", "Podaj prawidłowy link do filmu w YouTube lub TikToku."],
  nl: ["Videolink (optioneel)", "Vul een geldige link naar een YouTube- of TikTok-video in."],
  cs: ["Odkaz na video (nepovinné)", "Zadejte platný odkaz na video z YouTube nebo TikToku."],
};

function labels(lang) {
  return copy[String(lang).split("-")[0]] || copy.en;
}

// Match accepts only canonical video URLs. Never save arbitrary redirects.
export function normalizeVideoSource(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  if (raw.length > 2048 || /[\s\\]/.test(raw)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (url.username || url.password || url.port) return null;
    const host = url.hostname;
    const path = url.pathname.replace(/\/$/, "");
    if (["www.tiktok.com", "tiktok.com", "m.tiktok.com"].includes(host)) {
      return /^\/@[\w.-]+\/video\/\d{15,22}$/.test(path)
        ? "https://www.tiktok.com" + path : null;
    }
    let id;
    if (["youtu.be", "www.youtu.be"].includes(host)) {
      id = path.slice(1);
    } else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      id = path === "/watch" ? url.searchParams.get("v") :
        path.match(/^\/(?:shorts|live|embed)\/([\w-]{11})$/)?.[1];
    }
    return id && /^[\w-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : null;
  } catch {
    return null;
  }
}

export function videoSourceProps(row) {
  const videoSourceUrl = normalizeVideoSource(row.videoSourceUrl);
  return videoSourceUrl ? { videoSourceUrl } : {};
}

export function sourceError(rows, lang) {
  const index = rows.findIndex(row => normalizeVideoSource(row.videoSourceUrl) === null);
  if (index < 0) return "";
  const field = document.querySelector('input[data-video-source][aria-invalid="true"]');
  if (field) field.focus();
  return "#" + (index + 1) + " " + labels(lang)[1];
}

export default function VideoSourceField({ value, onChange, lang, disabled, youtube }) {
  const [label, error] = labels(lang);
  const invalid = normalizeVideoSource(value) === null;
  if (youtube && !value) return null;
  return (
    <label style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6,
      flex: "1 0 100%", minWidth: 0, fontSize: 14, color: "#49399c", fontWeight: 600 }}>
      <span>{label}</span>
      <input data-video-source="" type="text" inputMode="url" dir="ltr"
        autoCapitalize="none" autoComplete="off" spellCheck={false}
        value={value || ""} disabled={disabled} aria-invalid={invalid}
        placeholder="YouTube / TikTok URL"
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
        style={{ flex: "1 1 180px", minWidth: 0, width: "100%", boxSizing: "border-box",
          fontSize: 16, padding: "9px 10px", borderRadius: 8,
          border: invalid ? "1px solid #b91c35" : "1px solid #b9b3d4" }} />
      {invalid && <span role="alert" style={{ width: "100%", color: "#a21b32" }}>{error}</span>}
    </label>
  );
}
