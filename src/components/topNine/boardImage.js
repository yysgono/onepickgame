function publicImage(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      !/\/render\/image\/|\/sign\//i.test(url.pathname) &&
      ![...url.searchParams.keys()].some(key => /token|signature|credential|expires|key|auth/i.test(key)) ? url.href : '';
  } catch { return ''; }
}

function boardImage(slots) {
  for (const candidate of Array.isArray(slots) ? slots : []) {
    if (!candidate || candidate.id === 'tn-empty-cell') continue;
    const image = publicImage(candidate.src);
    if (image && !/\.(mp4|mov|webm)(?:[?#]|$)/i.test(image)) return image;
  }
  return undefined;
}
module.exports = { boardImage };
