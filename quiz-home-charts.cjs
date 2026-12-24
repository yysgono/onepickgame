const {showWork} = require('./src/seo/homeExposure');
const {LANGUAGES} = require('./src/seo/sitePaths');
const {enrichWorkTitles, workTitle} = require('./src/utils/contentTitle');
const {makeCache} = require('./content-discovery.cjs');

module.exports = function installQuizCharts(app, client) {
  const cache = makeCache(Date.now, LANGUAGES.length, 300000);
  app.get('/api/quiz-home-charts', async (req, res) => {
    const lang = req.query.lang;
    if (!LANGUAGES.includes(lang)) return res.sendStatus(400);
    try {
      const charts = await cache(lang, async () => {
        const {data, error} = await client.rpc('get_quiz_home_charts', {p_lang:lang})
          .abortSignal(AbortSignal.timeout(4000));
        if (error || !Array.isArray(data)) throw Error('QUIZ_CHARTS_UNAVAILABLE');
        const result = {popular:[], last24h:[], rising:[]};
        for (const row of await enrichWorkTitles(client, data, lang)) {
          const list = result[row.chart];
          if (!Array.isArray(list) || list.length >= 5 || !(row.score > 0)) continue;
          const title = workTitle(row, lang);
          if (!showWork({...row, label:title}, row.source_worldcup_ids || [])) continue;
          list.push({id:row.id, title, image:row.thumbnail_url, score:Number(row.score)});
        }
        return result;
      });
      return res.set('Cache-Control','public,s-maxage=300,stale-while-revalidate=300').json(charts);
    } catch {
      return res.set('Cache-Control','no-store').sendStatus(503);
    }
  });
};
