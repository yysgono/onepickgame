// Keep the original if the browser cannot safely produce a smaller still image.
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

export async function compressBlogImage(file) {
  const budget = 150000;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size <= budget || file.size > 24 * 1024 * 1024) return file;
  let source, check, canvas;
  try {
    if (file.type === 'image/png' && !await staticPng(file)) return file;
    if (file.type === 'image/webp' && !await staticWebp(file)) return file;
    if (file.type === 'image/jpeg' && new DataView(await file.slice(0,2).arrayBuffer()).getUint16(0) !== 0xffd8) return file;
    source = await window.createImageBitmap(file);
    const {width, height} = source;
    if (!width || !height || width * height > 16000000 || Math.max(width,height) > 8192) return file;
    canvas = document.createElement('canvas');
    const largest = Math.max(width, height);
    let previous = 0;
    for (const bound of [1920, 1440, 1080, 800, 600, 440, 320]) {
      const size = Math.min(largest, bound);
      if (previous === size) continue;
      previous = size;
      canvas.width = Math.max(1, Math.round(width * size / largest));
      canvas.height = Math.max(1, Math.round(height * size / largest));
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      for (const q of [0.88, 0.75, 0.61]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', q));
        if (!blob || blob.type !== 'image/webp' || !blob.size) return file;
        if (blob.size > budget) continue;
        check = await window.createImageBitmap(blob);
        if (check.width !== canvas.width || check.height !== canvas.height) return file;
        return blob;
      }
    }
    return file;
  } catch {
    return file;
  } finally {
    source?.close();
    check?.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
