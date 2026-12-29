const sitePaths = require('./sitePaths');
const copy = require('./blogCollection.json');
const groups = require('./blogTranslationGroups.json');
const PAGE_SIZE = 12;

// Only known translations with different slugs. Publication order alone cannot
// establish that articles are the same. Recheck IDs and languages on each read.
const byId = new Map();
const byExtension = new Map();
const extensionSlug = group => "article-translation-" + Math.min(...Object.values(group));
for (const group of groups) {
  byExtension.set(extensionSlug(group),group);
  for (const id of Object.values(group)) byId.set(String(id), group);
}

function pageNumber(value) {
  return /^[1-9]\d{0,3}$/.test(String(value || '')) ? Number(value) : 1;
}
function listSlug(page) {
  return page > 1 ? 'blog?page=' + page : 'blog';
}
function collection(lang, page = 1) {
  const [title, description] = copy[lang] || copy.en;
  return { title: title + (page > 1 ? ' · ' + page : ''), description };
}
function flatten(html) {
  return String(html || '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\*\*|^\s*#+\s*/g, '').replace(/\s+/g, ' ').trim();
}
// Keep the complete first paragraph (and its links) when it already serves as the introduction.
// Only hide the optional heading summary. Never cut the saved article or SEO description.
function repeatsLead(description, html) {
  if (!description || !html) return false;
  const first = String(html).match(/^\s*<p(?:\s[^>]*)?>([\s\S]*?)<\/p>/i);
  const normalized = s => flatten(s).normalize('NFC');
  return Boolean(first && normalized(description) && normalized(description) === normalized(first[1]));
}

// Only promote first-party, public editorial images to share cards. No tracking URLs or signed links.
function postImage(origin, html) {
  const fallback = origin + '/onepick-social.png';
  const first = String(html || '').match(/<img\b[^>]*?\ssrc\s*=\s*["']([^"'<>]+)["']/i);
  if (!first) return fallback;
  try {
    const url = new URL(first[1].replace(/&amp;/g, '&'), origin);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return fallback;
    const trusted = (url.origin === origin && /^\/(?:images|blog-media|ui)\//.test(url.pathname)) ||
      (url.hostname === 'images.onepickgame.com' && /^\/ai-[a-f0-9]{64}\.webp$/.test(url.pathname)) ||
      (url.hostname === 'irfyuvuazhujtlgpkfci.supabase.co' && url.pathname.startsWith('/storage/v1/object/public/publishing-blog-images/')) ||
      (url.hostname === 'raw.githubusercontent.com' && /^\/yysgono\/onepickgame\/[a-f0-9]{40}\/blog-media\//.test(url.pathname));
    if (trusted && /\.(?:jpe?g|png|webp|gif)$/i.test(url.pathname)) return url.href;
  } catch { /* use the site's social image */ }
  return fallback;
}
function descriptionFor(post) {
  const given = flatten(post.description);
  const list = (given.match(/[,，、،]/g) || []).length >= 4 && !/[.!?。！？।؟]/.test(given);
  let summary = given;
  if (!given || list || /^keywords?\b|^키워드\s/i.test(given)) {
    const body = String(post.content || '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi, ' ');
    const blocks = body.split(/<\/(?:p|div|li)>|<br\s*\/?>|\n/gi).map(flatten)
      .filter(s => s.length >= 18 && s !== flatten(post.title) && !/^(?:https?:|disclosure\b|※|\*?this article contains|source &)/i.test(s));
    summary = blocks.slice(0, 3).join(' ') || given || flatten(post.title);
  }
  const chars = Array.from(summary);
  if (chars.length <= 160) return summary;
  const lead = chars.slice(0, 157).join('');
  const end = Math.max(...['. ', '! ', '? ', '。','！','？','।','؟'].map(x => lead.lastIndexOf(x)));
  if (end >= 65) return lead.slice(0, end + 1);
  const space = lead.lastIndexOf(' ');
  return (space > 120 ? lead.slice(0, space) : lead).trimEnd() + '…';
}

// A suffix identifies a translation only when it matches the stored language.
// A shared slug also works for posts created through the editor.
function articleBase(slug, lang) {
  return slug.length > 3 && slug.endsWith('-' + lang) ? slug.slice(0,-3) : slug;
}
function translatedSlug(slug, lang, target) {
  const base = articleBase(slug,lang);
  return base === slug ? slug : base + '-' + target;
}
async function translations(db, post, strict = false, pendingReads) {
  const lang = post.language;
  const candidate = byId.get(String(post.id));
  const group = candidate && String(candidate[lang]) === String(post.id) ? candidate : byExtension.get(post.slug);
  const result = { [lang]: post.slug };
  try {
    const base = articleBase(post.slug,lang);
    const candidates = [base, ...sitePaths.LANGUAGES.map(code => base + '-' + code)];
    // Keep custom slugs containing PostgREST delimiters out of the IN filter.
    const automatic = /^[a-z0-9_-]{1,180}$/i.test(base);
    function read() {
      const query = db.from('blog_posts').select('id, language, slug');
      return group
        ? Object.keys(group).length === sitePaths.LANGUAGES.length
          ? query.in('id', Object.values(group))
          : query.or('id.in.(' + Object.values(group).join(',') + '),slug.eq.' + extensionSlug(group))
        : automatic ? query.in('slug', candidates) : query.eq('slug',post.slug);
    }
    // Group objects are shared by the ID and extension maps. Share raw rows
    // only, since every article retains its own slug and language checks below.
    const key = group || (automatic ? 'base:' + base : 'slug:' + post.slug);
    const { data, error } = await (pendingReads ? pendingReads(key, read) : read());
    if (error) throw error;
    for (const row of data || []) {
      const code = row.language;
      if (!sitePaths.LANGUAGES.includes(code) || !row.slug || code === lang) continue;
      if (group) {
        if (group[code] ? String(group[code]) !== String(row.id) : row.slug !== extensionSlug(group)) continue;
      } else {
        if (byId.has(String(row.id))) continue;
        if (automatic ? articleBase(row.slug,code) !== base : row.slug !== post.slug) continue;
        if (result[code] && row.slug !== post.slug) continue;
      }
      result[code] = row.slug;
    }
  } catch (error) {
    if (strict) throw error;
    console.warn('Blog translation links unavailable', error.message);
  }
  return result;
}
async function translationTarget(db, language, slug, target) {
  const {data,error} = await db.from('blog_posts').select('id, language, slug')
    .eq('language',language).eq('slug',slug).maybeSingle();
  if (error) throw error;
  if (!data) throw Error('Blog post not found');
  const existing = (await translations(db,data,true))[target];
  if (existing) return {slug:existing, published:true};
  const group = byId.get(String(data.id));
  return {slug:group ? extensionSlug(group) : translatedSlug(slug,language,target), published:false};
}
function postPaths(slugs) {
  return Object.fromEntries(Object.entries(slugs).map(([code, slug]) => [code, 'blog/' + encodeURIComponent(slug)]));
}


function listData(origin, lang, page, posts) {
  const { title, description } = collection(lang, page);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title, description,
    url: origin + '/' + lang + '/' + listSlug(page),
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: 'OnePickGame', url: origin },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: posts.map((p, i) => ({
        '@type': 'ListItem', position: (page - 1) * PAGE_SIZE + i + 1, name: p.title,
        url: origin + '/' + lang + '/blog/' + encodeURIComponent(p.slug)
      }))
    }
  };
}
function postData(origin, post, image = postImage(origin, post.content)) {
  const list = origin + '/' + post.language + '/blog';
  const url = list + '/' + encodeURIComponent(post.slug);
  return {
    '@context': 'https://schema.org', '@type': 'BlogPosting',
    headline: post.title, description: descriptionFor(post), image,
    url, inLanguage: post.language, datePublished: post.created_at || undefined,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    isPartOf: { '@type': 'Blog', url: list },
    publisher: { '@type': 'Organization', name: 'OnePickGame', url: origin }
  };
}

module.exports = { repeatsLead, postImage, PAGE_SIZE, pageNumber, listSlug, collection, descriptionFor, translations, translatedSlug, translationTarget, postPaths, listData, postData };
