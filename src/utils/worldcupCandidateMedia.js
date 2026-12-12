function youtubeThumbnail(url) {
  const host = url.hostname.replace(/^(?:www\.|m\.|music\.)/, '');
  if (!['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) return null;
  const [route, video] = url.pathname.split('/').filter(Boolean);
  const id = host === 'youtu.be' ? route : route === 'watch' ? url.searchParams.get('v') :
    ['embed', 'shorts', 'live', 'v'].includes(route) ? video : '';
  return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
}

function publicCandidateMedia(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return youtubeThumbnail(url) ?? url.href;
  } catch {
    return '';
  }
}

const candidateMediaFields = ['image', 'image_url', 'url', 'videoUrl', 'video_url', 'youtubeUrl', 'youtube_url'];

function candidateMedia(candidate, normalize = publicCandidateMedia) {
  for (const field of candidateMediaFields) {
    const value = candidate?.[field];
    if (typeof value !== 'string' || !value.trim()) continue;
    const source = normalize(value);
    if (source) return source;
  }
  return '';
}

function hasCandidateMedia(candidate) {
  return Boolean(candidateMedia(candidate, value =>
    /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(value) ? value : publicCandidateMedia(value)));
}

function hasTemplateMedia(candidates) {
  return Array.isArray(candidates) && candidates.some(hasCandidateMedia);
}

function youtubeThumbnailVideoId(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password ||
        !['i.ytimg.com', 'img.youtube.com'].includes(url.hostname)) return '';
    return url.pathname.match(/^\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\/[A-Za-z0-9_-]+\.(?:jpe?g|webp)$/i)?.[1] || '';
  } catch {
    return '';
  }
}

module.exports = { candidateMedia, candidateMediaFields, hasCandidateMedia, hasTemplateMedia, publicCandidateMedia, youtubeThumbnail, youtubeThumbnailVideoId };
