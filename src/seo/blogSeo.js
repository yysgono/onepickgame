const sitePaths = require('./sitePaths');
const copy = require('./blogCollection.json');
const groups = require('./blogTranslationGroups.json');
const PAGE_SIZE = 12;

// Only known translations with different slugs. Publication order alone cannot
// establish that articles are the same. Recheck IDs and languages on each read.
const byId = new Map();
for (const group of groups) {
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

async function translations(db, post) {
  const lang = post.language;
  const candidate = byId.get(String(post.id));
  const group = candidate && String(candidate[lang]) === String(post.id) ? candidate : null;
  const result = { [lang]: post.slug };
  try {
    const query = db.from('blog_posts').select('id, language, slug');
    const { data, error } = await (group
      ? query.in('id', Object.values(group))
      : query.eq('slug', post.slug));
    if (error) throw error;
    for (const row of data || []) {
      if (!sitePaths.LANGUAGES.includes(row.language) || !row.slug || row.language === lang) continue;
      if (group ? String(group[row.language]) !== String(row.id) : row.slug !== post.slug) continue;
      result[row.language] = row.slug;
    }
  } catch (error) {
    console.warn('Blog translation links unavailable', error.message);
  }
  return result;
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
function postData(origin, post) {
  const list = origin + '/' + post.language + '/blog';
  const url = list + '/' + encodeURIComponent(post.slug);
  return {
    '@context': 'https://schema.org', '@type': 'BlogPosting',
    headline: post.title, description: descriptionFor(post),
    url, inLanguage: post.language, datePublished: post.created_at || undefined,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    isPartOf: { '@type': 'Blog', url: list },
    publisher: { '@type': 'Organization', name: 'OnePickGame', url: origin }
  };
}

module.exports = { PAGE_SIZE, pageNumber, listSlug, collection, descriptionFor, translations, postPaths, listData, postData };
