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

export async function compressBlogImage(file) {
  if (!['image/png', 'image/jpeg'].includes(file.type) ||
      file.size < 160 * 1024 || file.size > 24 * 1024 * 1024) return file;
  let source, check, canvas;
  try {
    if (file.type === 'image/png' && !await staticPng(file)) return file;
    if (file.type === 'image/jpeg' && new DataView(await file.slice(0,2).arrayBuffer()).getUint16(0) !== 0xffd8) return file;
    source = await window.createImageBitmap(file);
    const {width, height} = source;
    if (!width || !height || width * height > 16000000 || Math.max(width,height) > 8192) return file;
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(source, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (!blob || blob.type !== 'image/webp' || !blob.size || blob.size > file.size * 0.9) return file;
    check = await window.createImageBitmap(blob);
    if (check.width !== width || check.height !== height) return file;
    return blob;
  } catch {
    return file;
  } finally {
    source?.close();
    check?.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
