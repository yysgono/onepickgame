const languages = Object.keys(require('./src/components/topNine/copy.json'));
const {hasCandidateMedia} = require('./src/utils/worldcupCandidateMedia.js');
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pageSize = 500;
const firstImage = 'image:data->0->image';
const escape = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

async function readSources(query, signal) {
  const {data, error} = await query.abortSignal(signal);
  if (error) throw error;
  if (!Array.isArray(data)) throw Error('Invalid template catalogue');
  return data;
}

// Match the template route without loading every cup's entire candidate array.
// A missing first photo can still mean a usable video or a later candidate.
async function eligibleTemplateIds(client, sources, signal) {
  const ids = new Set();
  const unresolved = [];
  for (const source of sources) {
    if (!uuid.test(source.id)) continue;
    if (hasCandidateMedia(source)) ids.add(source.id);
    else unresolved.push(source.id);
  }
  const batchSize = 20;
  for (let i = 0; i < unresolved.length; i += batchSize) {
    const batch = unresolved.slice(i, i + batchSize);
    const rows = await readSources(client.from('worldcups').select('id,data')
      .is('deleted_at', null).in('id', batch), signal);
    for (const row of rows) {
      if (batch.includes(row.id) && Array.isArray(row.data) && row.data.some(hasCandidateMedia)) {
        ids.add(row.id);
      }
    }
  }
  return ids;
}

function createTemplateSitemap(client, origin) {
  let snapshot = null;
  let expires = 0;
  let pending = null;
  async function build() {
    if (!client) throw Error('Public database client unavailable');
    const signal = AbortSignal.timeout(15000);
    const sources = [];
    let after = null;
    for (;;) {
      // Read the same active public cups as the language sitemaps, including non-featured cups.
      let query = client.from('worldcups').select('id,' + firstImage)
        .is('deleted_at', null).order('id', {ascending: true}).limit(pageSize);
      if (after !== null) query = query.gt('id', after);
      const rows = await readSources(query, signal);
      sources.push(...rows);
      if (rows.length < pageSize) break;
      const last = rows.at(-1).id;
      if (!uuid.test(last) || (after !== null && last <= after)) throw Error('Invalid template cursor');
      after = last;
    }
    const ids = await eligibleTemplateIds(client, sources, signal);
    if (ids.size * languages.length > 50000) throw Error('Template sitemap requires splitting');
    const urls = [...ids].flatMap(id => languages.map(lang =>
      '<url><loc>' + escape(origin+'/'+lang+'/mytop9/templates/'+id) + '</loc></url>'));
    return '<?xml version="1.0" encoding="UTF-8"?>\n'+
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join('')+'</urlset>';
  }
  return function get() {
    if (snapshot && expires > Date.now()) return Promise.resolve(snapshot);
    if (pending) return pending;
    pending = build().then(xml => {
      snapshot = xml;
      expires = Date.now()+60000;
      return xml;
    }).finally(() => { pending = null; });
    return pending;
  };
}
function install(app, client, origin) {
  const get = createTemplateSitemap(client, origin);
  app.use(async (req,res,next) => {
    if (req.query?.seo !== 'top-nine-template-sitemap' && req.path !== '/sitemap-top-nine-templates.xml') return next();
    if (!['GET','HEAD'].includes(req.method)) return next();
    try {
      return res.set('Cache-Control','public,max-age=0,s-maxage=300')
        .type('application/xml').send(await get());
    } catch {
      return res.set('Cache-Control','no-store').status(503).send('Template sitemap unavailable');
    }
  });
}
module.exports = {createTemplateSitemap, install, firstImage, eligibleTemplateIds};
