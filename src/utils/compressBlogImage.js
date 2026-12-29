async function staticPng(file) {
  const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a) return false;
  if (view.getUint32(16) * view.getUint32(20) > 16000000) return false;
  for (let i = 8; i + 8 <= view.byteLength; i += 12 + view.getUint32(i)) {
    const tag = view.getUint32(i + 4);
    if (tag === 0x6163544c) return false; // acTL (animated PNG)
    if (tag === 0x49444154) return true; // IDAT
  }
  return false;
}

// Animated WebP must stay animated. Only process confirmed single-frame sources.
async function staticWebp(file) {
  const header = new DataView(await file.slice(0, 21).arrayBuffer());
  if (header.byteLength !== 21 || header.getUint32(0) !== 0x52494646 ||
      header.getUint32(8) !== 0x57454250) return false;
  const kind = header.getUint32(12);
  return kind === 0x56503820 || kind === 0x5650384c ||
    (kind === 0x56503858 && !(header.getUint8(20) & 0x02));
}

export const BLOG_IMAGE_BYTES = 150000;
const fail = () => { throw new Error('EDITOR_BLOG_IMAGE_SIZE'); };

export function assertBlogImageSize(blob) {
  if (!blob?.size || blob.size > BLOG_IMAGE_BYTES) fail();
  return blob;
}

// Draw each trial from the source. Favor preserving text resolution, then use
// the best tested quality that fits without repeatedly transcoding a WebP.
async function fit(canvas) {
  const encode = async (quality) => {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality / 100));
    if (!blob?.size || blob.type !== 'image/webp') fail();
    return blob;
  };
  let low = 70, high = 94;
  const min = await encode(low);
  if (min.size > BLOG_IMAGE_BYTES) return {overshoot: min.size / BLOG_IMAGE_BYTES};
  let best = min;
  while (low < high) {
    const q = Math.ceil((low + high) / 2);
    const blob = await encode(q);
    if (blob.size <= BLOG_IMAGE_BYTES) {
      best = blob;
      low = q;
    } else {
      high = q - 1;
    }
  }
  return {best};
}

export async function compressBlogImage(file) {
  if (file.size <= BLOG_IMAGE_BYTES) return assertBlogImageSize(file);
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 24 * 1024 * 1024) fail();
  let source, check, canvas;
  try {
    if (file.type === 'image/png' && !await staticPng(file)) fail();
    if (file.type === 'image/webp' && !await staticWebp(file)) fail();
    if (file.type === 'image/jpeg' && new DataView(await file.slice(0, 2).arrayBuffer()).getUint16(0) !== 0xffd8) fail();
    source = await window.createImageBitmap(file);
    const {width, height} = source;
    const largest = Math.max(width, height);
    if (!width || !height || width * height > 16000000 || largest > 8192) fail();
    canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const floor = Math.min(largest, 480);
    for (let size = largest; ; ) {
      canvas.width = Math.max(1, Math.round(width * size / largest));
      canvas.height = Math.max(1, Math.round(height * size / largest));
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const {best, overshoot} = await fit(canvas);
      if (best) {
        check = await window.createImageBitmap(best);
        if (check.width !== canvas.width || check.height !== canvas.height) fail();
        return assertBlogImageSize(best);
      }
      if (size === floor) fail();
      size = Math.max(floor, Math.floor(size * Math.max(0.65, Math.min(0.95, 0.99 / Math.sqrt(overshoot)))));
    }
  } catch {
    fail();
  } finally {
    source?.close();
    check?.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
