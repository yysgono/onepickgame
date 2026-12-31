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

const clean = input => typeof input === "string" ? input.trim() : "";

// Only render links to public HTTPS pages. Never download user-entered URLs.
export function normalizeImageSource(input) {
  const raw = clean(input);
  if (!raw) return "";
  if (raw.length > 2048 || !/^https:\/\/[^/]/i.test(raw) ||
      /[\s\\\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(raw)) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname;
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !host.includes(".") || host.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
        /\.(?:\d+|local|localhost|internal)$/i.test(host) || url.href.length > 2048) return null;
    return url.href;
  } catch {
    return null;
  }
}

function isYouTube(input) {
  if (!input || typeof input !== "string" || input.length > 2048 || !/youtu/i.test(input)) return false;
  return Boolean(normalizeVideoSource(input)?.startsWith("https://www.youtube.com/"));
}

export function hasYouTube(row) {
  return isYouTube(row?.videoSourceUrl) || isYouTube(row?.image);
}

// Omitted keys in old edit drafts mean "unchanged". An explicit blank means deleted.
export function draftSources(row, previous) {
  const same = previous && previous.image === row?.image;
  const prior = same && row?.imageSourceUrl == null ? previous : row;
  return {
    videoSourceUrl: row?.videoSourceUrl ?? (same ? previous.videoSourceUrl : "") ?? "",
    imageSourceUrl: prior?.imageSourceUrl ?? "",
    imageSourceAuthor: prior?.imageSourceAuthor ?? "",
  };
}

export function clearReplacedSource(previous, next) {
  if ((previous?.image || previous?.file) &&
      (previous.image !== next.image || previous.file !== next.file)) {
    return { ...next, imageSourceUrl: "", imageSourceAuthor: "" };
  }
  return next;
}

export function candidateSources(row) {
  const videoSourceUrl = normalizeVideoSource(row?.videoSourceUrl);
  const result = videoSourceUrl ? { videoSourceUrl } : {};
  if (!row?.imageSourceUrl || hasYouTube(row)) return result;
  const url = normalizeImageSource(row.imageSourceUrl);
  if (!url) return result;
  if (isYouTube(url) && !videoSourceUrl) return { videoSourceUrl: normalizeVideoSource(url) };
  const author = clean(row.imageSourceAuthor).slice(0, 80);
  return { ...result, imageSourceUrl: url, ...(author ? { imageSourceAuthor: author } : {}) };
}
