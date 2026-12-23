// Some quizzes store a small raster thumbnail directly instead of a storage URL.
function inlineQuizThumbnail(value) {
  if (typeof value !== 'string' || value.length > 200023) return '';
  const prefix = /^data:image\/(?:png|webp|jpeg);base64,/i.exec(value);
  if (!prefix) return '';
  const data = value.slice(prefix[0].length);
  return data.length <= 200000 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data) ? value : '';
}

module.exports = { inlineQuizThumbnail };
