const languages = Object.keys(require('./src/components/topNine/copy.json'));
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const pageSize = 30;
const escape = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');

function createTemplateSitemap(client, origin) {
  let snapshot = null;
  let expires = 0;
  let pending = null;
  async function build() {
    const ids = new Set();
    const signal = AbortSignal.timeout(15000);
    for (let offset = 0; ; offset += pageSize) {
      // Reuse the public source catalogue, which also serves the creator UI.
      // This includes eligible sources beyond the curated "recommended" list.
      let query = client.rpc('search_top_nine_sources', {
        p_query:'', p_offset:offset, p_recommended:false,
      });
      if (query.abortSignal) query = query.abortSignal(signal);
      const {data, error} = await query;
      if (error) throw error;
      if (!Array.isArray(data)) throw Error('Invalid template catalogue');
      const before = ids.size;
      data.forEach(row => { if (uuid.test(String(row.id))) ids.add(String(row.id)); });
      if (ids.size * languages.length > 50000) throw Error('Template sitemap requires splitting');
      if (data.length < pageSize) break;
      if (before === ids.size) throw Error('Template sitemap pagination did not advance');
    }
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
module.exports = {createTemplateSitemap, install};
