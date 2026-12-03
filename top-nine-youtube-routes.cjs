async function fetchTitle(videoId, request = fetch) {
  const video = encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
  const endpoints = [
    'https://www.youtube.com/oembed?format=json&url=' + video,
    'https://noembed.com/embed?url=' + video,
  ];
  for (const endpoint of endpoints) {
    try {
      const response = await request(endpoint, {
        redirect: 'error',
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (typeof data.title === 'string' && data.title.trim()) return data.title.trim().slice(0, 150);
    } catch {
      // Try the next oEmbed provider.
    }
  }
  return '';
}

function registerTopNineYoutubeRoute(app) {
  app.get('/api/top-nine/youtube-title', async (req, res) => {
    const {videoId} = req.query;
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return res.status(400).json({title: ''});
    }
    const title = await fetchTitle(videoId);
    res.setHeader('Cache-Control', title ? 'public, max-age=600, s-maxage=21600' : 'no-store');
    return res.status(title ? 200 : 404).json({title});
  });
}

module.exports = registerTopNineYoutubeRoute;
