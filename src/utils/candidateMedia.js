import imageCompression from "browser-image-compression";
import copy from "../locales/candidateUpload.json";
import { isGifFile, prepareGifFile, GIF_MAX_BYTES, GIF_MAX_INPUT_BYTES } from "./gifUpload";
import { isMp4File, prepareMp4File, MP4_MAX_BYTES } from "./mp4Upload";

const MB = 1024 * 1024;
export const PHOTO_INPUT_BYTES = 6 * MB;
export const PHOTO_BYTES = 300000;
const ANIMATED_WEBP_BYTES = MB;
const MAX_SIDE = 1200;
const preparedPhotos = new WeakSet();
export const imageExtensions = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif" };

export function candidateUploadText(language, guest = false) {
  const code = String(language || "").toLowerCase().split(/[-_]/)[0];
  const [template, animated, playback, failed, rejected] = Array.isArray(copy[code]) ? copy[code] : copy.en;
  const unit = (amount, symbol) => {
    const label = amount + "\u00a0" + (code === "fr" ? (symbol === "KB" ? "ko" : "Mo") : symbol);
    return code === "ar" ? "\u2066" + label + "\u2069" : label;
  };
  const mb = bytes => unit(bytes / MB, "MB");
  const photos = template.replace("{input}", mb(PHOTO_INPUT_BYTES))
    .replace("{output}", unit(guest ? 150 : PHOTO_BYTES / 1000, "KB"));
  const animation = animated + " ≤ " + mb(ANIMATED_WEBP_BYTES);
  const gif = "GIF ≤ " + mb(GIF_MAX_INPUT_BYTES) + " → ≤ " + mb(GIF_MAX_BYTES);
  const mp4 = "MP4 ≤ " + mb(MP4_MAX_BYTES);
  const media = guest ? "JPG · PNG · WebP · AVIF" : [animation, gif, mp4].join(" · ");
  return { photos, animation, gif, mp4, media, playback, failed, rejected };
}

export function candidateSizeError(file, language, guest = false) {
  const text = candidateUploadText(language, guest);
  if (!file?.size) return text.failed;
  if (isMp4File(file)) return file.size > MP4_MAX_BYTES ? text.mp4 : "";
  if (isGifFile(file)) return file.size > GIF_MAX_INPUT_BYTES ? text.gif : "";
  return file.size > PHOTO_INPUT_BYTES ? text.photos : "";
}

// The VP8X animation flag distinguishes multi-frame WebP from a large still.
// Never send a known animation through a single-frame canvas.
async function webpKind(file) {
  const view = new DataView(await file.slice(0, 21).arrayBuffer());
  if (view.byteLength !== 21 || view.getUint32(0) !== 0x52494646 ||
      view.getUint32(8) !== 0x57454250) return "";
  const chunk = view.getUint32(12);
  if (chunk === 0x56503858) return (view.getUint8(20) & 2) ? "animation" : "still";
  return chunk === 0x56503820 || chunk === 0x5650384c ? "still" : "";
}

// Render SVG as an image, never as markup or a publicly hosted vector file.
async function rasterize(file) {
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    const source = new Image();
    await new Promise((resolve, reject) => {
      source.onload = resolve;
      source.onerror = reject;
      source.src = url;
    });
    const width = source.naturalWidth || MAX_SIDE;
    const height = source.naturalHeight || MAX_SIDE;
    const ctx = canvas.getContext("2d");
    let format = "image/webp";
    const encode = quality => new Promise(resolve => canvas.toBlob(resolve, format, quality));
    for (const side of [MAX_SIDE, 1000, 800, 640, 480, 320, 256]) {
      const scale = Math.min(1, side / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      let blob = await encode(0.82);
      // On browsers without WebP encoding, canvas returns PNG. Keep alpha
      // where needed and use JPEG for opaque photos. Preserve the real MIME.
      if (format === "image/webp" && blob?.type === "image/png") {
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        format = "image/jpeg";
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 255) { format = "image/png"; break; }
        }
        if (format === "image/jpeg") blob = await encode(0.82);
      }
      if (blob?.size > PHOTO_BYTES && format !== "image/png") blob = await encode(0.7);
      if (blob?.size && blob.size <= PHOTO_BYTES && blob.type === format) return blob;
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

async function encodePhoto(file, maxWidthOrHeight) {
  const options = {
    maxSizeMB: PHOTO_BYTES / MB, maxWidthOrHeight, fileType: "image/webp",
    initialQuality: 0.82, alwaysKeepResolution: false, useWebWorker: true,
  };
  try {
    return await imageCompression(file, options);
  } catch {
    return imageCompression(file, { ...options, useWebWorker: false });
  }
}

// Run this on local files only. Imported candidate URLs never need a download.
export async function prepareCandidateMedia(file, language) {
  const problem = candidateSizeError(file, language);
  if (problem) throw new Error(problem);
  const text = candidateUploadText(language);
  if (isMp4File(file)) return prepareMp4File(file);
  if (isGifFile(file)) return prepareGifFile(file);

  if (preparedPhotos.has(file)) return file;
  const kind = await webpKind(file);
  if (kind === "animation" && file.size > ANIMATED_WEBP_BYTES) throw new Error(text.animation);
  const base = (file.name || "image").replace(/\.[^/.]+$/, "").trim() || "image";
  if (kind && (kind === "animation" || file.size <= PHOTO_BYTES)) {
    return file.type === "image/webp" ? file : new File([file], base + ".webp", { type: "image/webp" });
  }

  try {
    let blob;
    if (file.type && file.type !== "image/svg+xml" && !/\.svg$/i.test(file.name)) {
      blob = await encodePhoto(file, MAX_SIDE).catch(() => null);
      // Retry from the original, never from an already compressed result.
      if (blob?.type === "image/webp" && blob.size > PHOTO_BYTES) {
        blob = await encodePhoto(file, 600).catch(() => null);
      }
    }
    if (!blob?.size || blob.type !== "image/webp" || await webpKind(blob) !== "still") {
      blob = await rasterize(file);
    }
    if (!blob?.size || blob.size > PHOTO_BYTES || !imageExtensions[blob.type]) throw new Error(text.failed);
    const result = new File([blob], base + "." + imageExtensions[blob.type], { type: blob.type });
    preparedPhotos.add(result);
    return result;
  } catch {
    throw new Error(text.failed);
  }
}
