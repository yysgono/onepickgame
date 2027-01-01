const {showCup} = require('./src/seo/homeExposure');
const worldcupMetadataRules = require('./src/seo/worldcupMetadata.js');
const platformHome = require('./src/seo/platformHome.js');
const { directoryView, directorySeo, directorySlug, hasDirectoryFilters } = require('./src/seo/worldcupDirectory.js');
const sitePaths = require('./src/seo/sitePaths.js');
const { DEFAULT_LANGUAGE } = sitePaths;
const siteBrand = require('./src/seo/siteBrand.js');
const publicSupabaseConfig = require('./src/utils/publicSupabaseConfig.js');
const { renderWorldcupEntryInfo, renderWorldcupCreationLinks } = require('./src/seo/worldcupEntryInfo.cjs');
const { initialTranslationsMiddleware } = require("./initial-translations.cjs");
const { insertRoot, renderHomeBody, verifyHome } = require("./home-seo-support.cjs");
const SITE_HOME_COPY = require("./src/seo/siteHomeCopy.json");
const tierDetailSeo = require("./src/seo/tierDetailSeo.js");
const { renderExample } = require("./result-examples.cjs");
const { renderDetailLinks } = require("./src/seo/detailLinks.js");
/// server.js

const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { createClient } = require("@supabase/supabase-js");
const { loadSeoTemplate } = require("./seo-template.cjs");
const { preloadHead, preloadBody } = require("./seo-preload.cjs");
require("dotenv").config();

const app = express();
app.disable('x-powered-by');
const pageProtection = require('./public-page-guard.cjs');
app.use((req,res,next) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  next();
});
if (process.env.VERCEL === '1') app.use(pageProtection.guard());
app.get('/api/visitor-country',require('./affiliate-country.cjs').visitorCountry);

app.use(initialTranslationsMiddleware);
app.use(cors());
app.use("/api/guest-content-upload",express.json({limit:"1450kb"}));
app.use(express.json({ limit: "10mb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// Cache one stripped static shell per renderer, before inserting any page,
// language or visitor data. Refresh as soon as the source HTML changes.
function memoizeShell(strip) {
  let previous, cleaned;
  return html => {
    if (typeof html !== 'string' || html !== previous) {
      cleaned = strip(html);
      previous = html;
    }
    return cleaned;
  };
}
const cleanBlogShell = memoizeShell(html => {
  return html
    .replace(/<title[\s\S]*?<\/title>/gi, "")
    .replace(
      /<meta\s+[^>]*name=["']description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']robots["'][^>]*>/gi,
      ""
    )
    .replace(
      /<link\s+[^>]*rel=["']canonical["'][^>]*>/gi,
      ""
    )
    .replace(
      /<link\s+[^>]*rel=["']alternate["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:type["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:title["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:url["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:site_name["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:image["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:image:alt["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:locale["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:locale:alternate["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:card["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:title["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:image["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:image:alt["'][^>]*>/gi,
      ""
    );
});
const cleanWorldcupShell = memoizeShell(html => {
  return html
    .replace(
      /<title[\s\S]*?<\/title>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']robots["'][^>]*>/gi,
      ""
    )
    .replace(
      /<link\s+[^>]*rel=["']canonical["'][^>]*>/gi,
      ""
    )
    .replace(
      /<link\s+[^>]*rel=["']alternate["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:type["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:title["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:url["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:site_name["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:image["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:image:alt["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:locale["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*property=["']og:locale:alternate["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:card["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:title["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:description["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:image["'][^>]*>/gi,
      ""
    )
    .replace(
      /<meta\s+[^>]*name=["']twitter:image:alt["'][^>]*>/gi,
      ""
    );
});

const SITE_URL = "https://www.onepickgame.com";

// Reject malformed public detail IDs before making privileged database requests.
const PUBLIC_DETAIL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isPublicDetailUuid(id) {
  return typeof id === "string" && id.length === 36 && PUBLIC_DETAIL_UUID.test(id);
}

const SUPABASE_URL =
  process.env.REACT_APP_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL;

const SUPABASE_ANON_KEY =
  process.env.REACT_APP_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  (String(SUPABASE_URL || '').replace(/\/+$/, '') === publicSupabaseConfig.url ? publicSupabaseConfig.key : '');

const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY;

const SUPABASE_JWT_SECRET =
  process.env.SUPABASE_JWT_SECRET;

if (!SUPABASE_URL) {
  throw new Error(
    "Supabase URL 환경변수가 설정되지 않았습니다."
  );
}

if (
  !SUPABASE_ANON_KEY &&
  !SUPABASE_SERVICE_ROLE_KEY
) {
  throw new Error(
    "Supabase key 환경변수가 설정되지 않았습니다."
  );
}

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY ||
    SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

const discoverySeo = require('./content-discovery.cjs');
// Coalesce only overlapping public tier metadata reads within this worker.
// Never retain a completed result, missing row, or error across requests.
const readTierDetail = pageProtection.concurrentDetailRead();
const { tierPreview } = require('./public-detail-data.cjs');
const pendingTierNickname = discoverySeo.makeCache(Date.now, 0, 0, () => false);
const pendingTierSource = discoverySeo.makeCache(Date.now, 0, 0, () => false);
const pageReads = pageProtection.publicReads(discoverySeo.makeCache, require('./worldcup-public-stats.cjs').loadPublicStats);
// Public discovery must use the anon key so it cannot bypass row visibility.
const homePublicClient = SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {persistSession: false, autoRefreshToken: false},
  global: {fetch: require('./home-search-timing.cjs').publicFetch},
}) : null;
const contentDiscovery = discoverySeo.createDiscovery(homePublicClient, Date.now, {
  // The deployed worldcups and tier_lists tables do not have these legacy fields.
  absentVisibilityColumns: {
    worldcup: ['is_public', 'visibility'],
    tier: ['is_public', 'visibility'],
  },
});
discoverySeo.install(app, contentDiscovery, SITE_URL);
const worldcupFirst = require('./worldcup-first.cjs');
worldcupFirst.install(app, homePublicClient);

require("./community-seo-routes.cjs")(app, supabase, SITE_URL);

require("./quiz-seo.cjs")(app, supabase, SITE_URL, { discovery: contentDiscovery, publicClient: homePublicClient });
require("./quiz-home-charts.cjs")(app, homePublicClient);

const supabaseAdmin =
  SUPABASE_SERVICE_ROLE_KEY
    ? createClient(
        SUPABASE_URL,
        SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      )
    : null;

const htmlCache = require('./public-html-cache.cjs');
const publicCacheEnabled = Boolean(supabaseAdmin && homePublicClient && process.env.VERCEL_ENV === 'production');
app.post('/api/expire-public-html', htmlCache.expiryHandler(publicCacheEnabled ? supabaseAdmin : null));
const templateDirectory = require("./template-directory.cjs").install(app, homePublicClient, supabaseAdmin, SITE_URL);
require("./worldcup-creator-ban.cjs")(app, supabaseAdmin, SITE_URL);
require("./account-withdrawal-routes.cjs")(app, supabaseAdmin, SITE_URL);
require("./guest-content-upload-routes.cjs")(app, supabaseAdmin, SITE_URL);

const SUPPORTED_LANGS = sitePaths.LANGUAGES;

const OG_LOCALE_MAP = {
  en: "en_US",
  ko: "ko_KR",
  ja: "ja_JP",
  zh: "zh_CN",
  ru: "ru_RU",
  pt: "pt_BR",
  es: "es_ES",
  fr: "fr_FR",
  id: "id_ID",
  hi: "hi_IN",
  de: "de_DE",
  vi: "vi_VN",
  ar: "ar_AR",
  bn: "bn_IN",
  th: "th_TH",
  tr: "tr_TR",

"it":"it_IT",
"pl":"pl_PL",
"nl":"nl_NL",
"cs":"cs_CZ"
};

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/*
 * =====================================================
 * 기본 상태 확인
 * =====================================================
 */

app.get("/api/health", (req, res) => {
  return res.status(200).json({
    ok: true,
    service: "OnePickGame",
  });
});

/*
 * =====================================================
 * 블로그 서버 SEO
 * =====================================================
 */

const blogSeo = require("./src/seo/blogSeo");
// Public translation links only. Never retain completed reads or article bodies.
const pendingBlogTranslations = discoverySeo.makeCache(Date.now, 0, 0, () => false);
const blogUi = require("./src/components/communityUiCopy.json");
const cleanBlogHtml = require("./rich-text-server.cjs");

app.use(async (req, res, next) => {
  const seoType = String(req.query?.seo || "");

  if (
    seoType !== "blog-list" &&
    seoType !== "blog-post"
  ) {
    return next();
  }

  const lang = String(req.query?.lang || DEFAULT_LANGUAGE)
    .trim()
    .toLowerCase();

  const slug = String(req.query?.slug || "").trim();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return res
      .status(400)
      .send("Unsupported language");
  }

  if (seoType === "blog-post" && !slug) {
    return res
      .status(400)
      .send("Blog slug required");
  }

  const page = blogSeo.pageNumber(req.query?.page);
  const text = { ...blogSeo.collection(lang, page), brand: siteBrand.brandName(lang) };
  const ui = blogUi[lang] || blogUi.en;

  try {
    if (!homePublicClient) throw new Error("Public blog client unavailable");
    let html = cleanBlogShell(await loadSeoTemplate(SITE_URL));

    html = html.replace(/<html\b[^>]*>/i, (tag) =>
      tag.replace(/\s(?:lang|dir)=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/>$/, ` lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">`));
    res.setHeader("Content-Language", lang);

    /*
     * =================================================
     * 블로그 목록
     * =================================================
     */

    if (seoType === "blog-list") {
      const start = (page - 1) * blogSeo.PAGE_SIZE;
      const { data: rows, error } = await homePublicClient
        .from("blog_posts")
        .select(
          "id, language, slug, title, description, created_at"
        )
        .eq("language", lang)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(start, start + blogSeo.PAGE_SIZE);

      if (error) {
        throw error;
      }

      const posts = (rows || []).slice(0, blogSeo.PAGE_SIZE);
      const more = (rows || []).length > blogSeo.PAGE_SIZE;
      if (page > 1 && !posts.length) return res.status(404).send("Blog page not found");
      const listUrl = n => `${SITE_URL}/${lang}/${blogSeo.listSlug(n)}`;
      const canonical = listUrl(page);

      const seoTitle = `${text.title} | ${text.brand}`;

      const image = `${SITE_URL}/onepick-social.png`;

      const hreflangTags = (page === 1 ? SUPPORTED_LANGS : []).map(
        (language) => `
<link data-rh="true"
  rel="alternate"
  hreflang="${language}"
  href="${SITE_URL}/${language}/blog"
/>`
      ).join("");

      const xDefaultTag = page > 1 ? "" : `
<link data-rh="true"
  rel="alternate"
  hreflang="x-default"
  href="${SITE_URL}/${DEFAULT_LANGUAGE}/blog"
/>`;

      const jsonLd = blogSeo.listData(SITE_URL, lang, page, posts);

      const seoHead = `
<title data-rh="true">${escapeHtml(seoTitle)}</title>

<meta data-rh="true"
  name="description"
  content="${escapeHtml(text.description)}"
/>

<meta data-rh="true"
  name="robots"
  content="index, follow, max-image-preview:large"
/>

<link data-rh="true"
  rel="canonical"
  href="${canonical}"
/>

${hreflangTags}

${xDefaultTag}

<meta data-rh="true" property="og:type" content="website" />

<meta data-rh="true"
  property="og:title"
  content="${escapeHtml(seoTitle)}"
/>

<meta data-rh="true"
  property="og:description"
  content="${escapeHtml(text.description)}"
/>

<meta data-rh="true"
  property="og:url"
  content="${canonical}"
/>

<meta data-rh="true"
  property="og:site_name"
  content="${siteBrand.brandName(lang)}"
/>

<meta data-rh="true"
  property="og:locale"
  content="${OG_LOCALE_MAP[lang] || "en_US"}"
/>

<meta data-rh="true"
  property="og:image"
  content="${image}"
/>

<meta data-rh="true"
  property="og:image:alt"
  content="${escapeHtml(seoTitle)}"
/>

<meta data-rh="true"
  name="twitter:card"
  content="summary_large_image"
/>

<meta data-rh="true"
  name="twitter:title"
  content="${escapeHtml(seoTitle)}"
/>

<meta data-rh="true"
  name="twitter:description"
  content="${escapeHtml(text.description)}"
/>

<meta data-rh="true"
  name="twitter:image"
  content="${image}"
/>

<script data-rh="true" type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

      const postItems = (posts || [])
        .map(
          (post) => `
<li>
  <a href="${SITE_URL}/${lang}/blog/${encodeURIComponent(
            post.slug
          )}">
    ${escapeHtml(post.title || "")}
  </a>
  ${
    post.description
      ? `<p>${escapeHtml(post.description)}</p>`
      : ""
  }
</li>`
        )
        .join("\n");

      const seoBody = `
<main
  id="seo-content"
  style="
    max-width:900px;
    margin:40px auto;
    padding:24px;
    color:#202434;background:#ffffff;
    font-family:Arial,sans-serif;
  "
>
  <h1>${escapeHtml(text.title)}</h1>

  <p>${escapeHtml(text.description)}</p>

  ${
    postItems
      ? `
  <section>
    <h2>${escapeHtml(ui.blog)}</h2>
    <ul>
      ${postItems}
    </ul>
  </section>`
      : ""
  }
  <nav>
    ${page > 1 ? `<a href="${listUrl(page - 1)}">← ${page - 1}</a>` : ""}
    ${more ? `<a href="${listUrl(page + 1)}">${escapeHtml(ui.more)} →</a>` : ""}
  </nav>
</main>
`;

      html = html.replace(
        /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i,
        () => `<div id="root">${seoBody}</div>`
      );

      html = html.replace(
        "</head>",
        () => `${seoHead}\n</head>`
      );

      res.setHeader(
        "Cache-Control",
        "public, s-maxage=300, stale-while-revalidate=3600"
      );

      res.setHeader(
        "Content-Type",
        "text/html; charset=utf-8"
      );

      return res.status(200).send(html);
    }
        /*
     * =================================================
     * 블로그 상세
     * =================================================
     */

    const { data: post, error } = await homePublicClient
      .from("blog_posts")
      .select(
        "id, language, slug, title, description, content, created_at"
      )
      .eq("language", lang)
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!post) {
      return res
        .status(404)
        .send("Blog post not found");
    }

    const canonical =
      `${SITE_URL}/${lang}/blog/${encodeURIComponent(
        post.slug
      )}`;

    const seoTitle =
      `${post.title} | ${text.brand}`;

    const description = blogSeo.descriptionFor(post);
    const articleHtml = cleanBlogHtml(post.content || "");
    const image = blogSeo.postImage(SITE_URL, articleHtml);
    const translations = await blogSeo.translations(homePublicClient, post, false, pendingBlogTranslations);
    const paths = blogSeo.postPaths(translations);
    const languages = Object.keys(paths);
    const alt = (code, language) =>
      `<link data-rh="true" rel="alternate" hreflang="${code}" href="${escapeHtml(SITE_URL + '/' + language + '/' + paths[language])}"/>`;
    const hreflangTags = languages.map(code => alt(code, code)).join("\n");
    const defaultLanguage = sitePaths.defaultAlternateLanguage(languages);
    const xDefaultTag = defaultLanguage ? alt("x-default", defaultLanguage) : "";

    const jsonLd = blogSeo.postData(SITE_URL, post, image);

    const seoHead = `
<title data-rh="true">${escapeHtml(seoTitle)}</title>

<meta data-rh="true"
  name="description"
  content="${escapeHtml(description)}"
/>

<meta data-rh="true"
  name="robots"
  content="index, follow, max-image-preview:large"
/>

<link data-rh="true"
  rel="canonical"
  href="${canonical}"
/>

${hreflangTags}

${xDefaultTag}

<meta data-rh="true"
  property="og:type"
  content="article"
/>

<meta data-rh="true"
  property="og:title"
  content="${escapeHtml(seoTitle)}"
/>

<meta data-rh="true"
  property="og:description"
  content="${escapeHtml(description)}"
/>

<meta data-rh="true"
  property="og:url"
  content="${canonical}"
/>

<meta data-rh="true"
  property="og:site_name"
  content="${siteBrand.brandName(lang)}"
/>

<meta data-rh="true"
  property="og:locale"
  content="${OG_LOCALE_MAP[lang] || "en_US"}"
/>

<meta data-rh="true"
  property="og:image"
  content="${escapeHtml(image)}"
/>

<meta data-rh="true"
  property="og:image:alt"
  content="${escapeHtml(post.title)}"
/>

<meta data-rh="true"
  name="twitter:card"
  content="summary_large_image"
/>

<meta data-rh="true"
  name="twitter:title"
  content="${escapeHtml(seoTitle)}"
/>

<meta data-rh="true"
  name="twitter:description"
  content="${escapeHtml(description)}"
/>

<meta data-rh="true"
  name="twitter:image"
  content="${escapeHtml(image)}"
/>

<script data-rh="true" type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

    // Serve the same public article and working links before React loads.
    const seoBody = `
<main
  id="seo-content"
  style="
    max-width:900px;
    margin:40px auto;
    padding:24px;
    color:#202434;background:#ffffff;
    font-family:Arial,sans-serif;
  "
>
  <a href="${SITE_URL}/${lang}/blog">← ${escapeHtml(ui.blog)}</a>
  <article>

    <h1>
      ${escapeHtml(post.title)}
    </h1>

    ${post.description && description === post.description.trim() && !blogSeo.repeatsLead(post.description, articleHtml) ? `<p>${escapeHtml(description)}</p>` : ""}

    ${
      post.created_at
        ? `
    <time
      datetime="${escapeHtml(post.created_at)}"
    >
      ${escapeHtml(
        String(post.created_at).slice(0, 10)
      )}
    </time>`
        : ""
    }

    <div class="blog-post-content">${articleHtml}</div>
  </article>
</main>
`;

    html = html.replace(
      /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i,
      () => `<div id="root">${seoBody}</div>`
    );

    html = html.replace(
      "</head>",
      () => `${seoHead}\n</head>`
    );

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=900, stale-while-revalidate=3000"
    );

    // Search engines should receive the same representative-URL signals
    // in both the HTML head and the HTTP response.
    res.setHeader("X-Robots-Tag", "index, follow");
    res.setHeader("Link", `<${canonical}>; rel="canonical"`);

    res.setHeader(
      "Content-Type",
      "text/html; charset=utf-8"
    );

    return res
      .status(200)
      .send(html);

  } catch (err) {
    console.error(
      "블로그 SEO HTML 오류:",
      err
    );

    return res
      .status(500)
      .send(
        "Blog SEO rendering failed"
      );
  }
});


/*
 * =====================================================
 * 언어별 홈 SEO HTML
 * =====================================================
 */

const HOME_SEO = {
  en: {
    title: "OnePickGame | Brackets, Tiers & Quizzes",
    description: "Create and play free tournament brackets, tier lists and quizzes on OnePickGame.",
    locale: "en_US",
  },
ko: {
  title: "이상형 월드컵 · 티어표 · 최애 구절판 · 랜덤 뽑기 · 퀴즈 맞히기 | 원픽게임",
  description: "원픽게임은 이상형 월드컵을 무료로 만들고 즐기는 사이트입니다. 티어표와 퀴즈도 만들고 친구들과 공유해보세요.",
  locale: "ko_KR",
},

  ja: {
    title:
      "理想のタイプワールドカップ・トーナメントゲーム | OnePickGame",

    description:
      "OnePickGameで理想のタイプワールドカップやトーナメントゲームを楽しもう。お気に入りを選び、自分だけのトーナメントを作成して結果を共有できます。",

    locale: "ja_JP",
  },

  zh: {
    title:
      "理想型世界杯・淘汰赛游戏 | OnePickGame",

    description:
      "在OnePickGame体验理想型世界杯和淘汰赛游戏。选择你最喜欢的候选人，创建自己的比赛并分享最终结果。",

    locale: "zh_CN",
  },

  ru: {
    title:
      "Турнир выбора и Ideal Type World Cup | OnePickGame",

    description:
      "Играйте в турниры выбора на OnePickGame. Выбирайте любимых участников, создавайте собственные сетки и делитесь результатами.",

    locale: "ru_RU",
  },

  pt: {
    title:
      "Jogo de Torneio e Ideal Type World Cup | OnePickGame",

    description:
      "Crie e jogue torneios no OnePickGame. Escolha seus favoritos, monte suas próprias chaves e compartilhe os resultados.",

    locale: "pt_BR",
  },

  es: {
    title:
      "Juego de Torneos e Ideal Type World Cup | OnePickGame",

    description:
      "Crea y juega torneos en OnePickGame. Elige tus favoritos, crea tus propios enfrentamientos y comparte los resultados.",

    locale: "es_ES",
  },

  fr: {
    title:
      "Jeu de Tournoi et Ideal Type World Cup | OnePickGame",

    description:
      "Créez et jouez à des tournois sur OnePickGame. Choisissez vos favoris, créez vos propres duels et partagez vos résultats.",

    locale: "fr_FR",
  },

  id: {
    title:
      "Game Turnamen & Ideal Type World Cup | OnePickGame",

    description:
      "Buat dan mainkan game turnamen di OnePickGame. Pilih favoritmu, buat bracket sendiri, dan bagikan hasilnya.",

    locale: "id_ID",
  },

  hi: {
    title:
      "टूर्नामेंट गेम और Ideal Type World Cup | OnePickGame",

    description:
      "OnePickGame पर टूर्नामेंट गेम खेलें और बनाएं। अपने पसंदीदा उम्मीदवार चुनें, ब्रैकेट बनाएं और परिणाम साझा करें।",

    locale: "hi_IN",
  },

  de: {
    title:
      "Turnierspiel & Ideal Type World Cup | OnePickGame",

    description:
      "Erstelle und spiele Turniere auf OnePickGame. Wähle deine Favoriten, erstelle eigene Turnierbäume und teile deine Ergebnisse.",

    locale: "de_DE",
  },

  vi: {
    title:
      "Trò Chơi Giải Đấu & Ideal Type World Cup | OnePickGame",

    description:
      "Tạo và chơi các giải đấu trên OnePickGame. Chọn ứng viên yêu thích, tạo bảng đấu và chia sẻ kết quả.",

    locale: "vi_VN",
  },

  ar: {
    title:
      "لعبة البطولات و Ideal Type World Cup | OnePickGame",

    description:
      "أنشئ والعب بطولات الاختيار على OnePickGame. اختر المفضلين لديك وأنشئ جدول البطولة وشارك النتائج.",

    locale: "ar_AR",
  },

  bn: {
    title:
      "টুর্নামেন্ট গেম ও Ideal Type World Cup | OnePickGame",

    description:
      "OnePickGame-এ টুর্নামেন্ট তৈরি করুন ও খেলুন। আপনার পছন্দের প্রার্থী বেছে নিন, ব্র্যাকেট তৈরি করুন এবং ফলাফল শেয়ার করুন।",

    locale: "bn_IN",
  },

  th: {
    title:
      "เกมทัวร์นาเมนต์ & Ideal Type World Cup | OnePickGame",

    description:
      "สร้างและเล่นเกมทัวร์นาเมนต์บน OnePickGame เลือกผู้สมัครที่คุณชื่นชอบ สร้างสายการแข่งขัน และแชร์ผลลัพธ์",

    locale: "th_TH",
  },

  tr: {
    title:
      "Turnuva Oyunu & Ideal Type World Cup | OnePickGame",

    description:
      "OnePickGame üzerinde turnuvalar oluşturun ve oynayın. Favorilerinizi seçin, kendi eşleşmelerinizi oluşturun ve sonuçları paylaşın.",

    locale: "tr_TR",
  },

"it":{"title":"OnePickGame | Tornei, classifiche e quiz","description":"Crea e gioca tornei gratuiti, liste di livelli e quiz su OnePickGame.","locale":"it_US"},
"pl":{"title":"OnePickGame | Turnieje, rankingi i quizy","description":"Tworzenie i grać w darmowe turnieje turnieje, listy poziomów i quizy na OnePickGame.","locale":"en_US"},
"nl":{"title":"OnePickGame | Toernooien, tierlijsten en quizzen","description":"Maak en speel gratis toernooien toernooien, tier lijsten en quizzen op OnePickGame.","locale":"nl_US"},
"cs":{"title":"OnePickGame | Turnaje, žebříčky a kvízy","description":"Vytvořit a hrát zdarma turnaje turnaje, seznamy úrovní a kvízy na OnePickGame.","locale":"en_US"}
};

/*
 * =====================================================
 * 홈 추천 월드컵
 * =====================================================
 */

// Direct visits include the same snapshot in HTML. SPA navigation uses JSON.
app.get('/api/worldcup-random', async (req, res) => {
  const lang = req.query.lang;
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex');
  if (!SUPPORTED_LANGS.includes(lang)) return res.sendStatus(400);
  const id = await contentDiscovery.directory.random().catch(() => null);
  return res.redirect(302, id ? '/' + lang + '/select-round/' + id : sitePaths.worldcupHome(lang));
});

app.get('/api/worldcup-directory', async (req, res) => {
  const lang = req.query.lang;
  const view = directoryView(req.query.page, req.query.sort);
  res.set('Cache-Control', 'no-store');
  if (!view || !SUPPORTED_LANGS.includes(lang)) return res.sendStatus(400);
  if (req.query.topic !== undefined) {
    if (!require('./src/seo/categorySeo').isCollection(req.query.topic) ||
        view.page !== 1 || view.preview || view.sort !== 'popular') return res.sendStatus(400);
    view.topic = req.query.topic;
  }
  try {
    const directory = await contentDiscovery.directory(lang, view.page, view);
    if (!directory.items.length) return res.sendStatus(view.page === 1 ? 503 : 404);
    return res.set('Cache-Control', 'public,s-maxage=300,stale-while-revalidate=600').json(directory);
  } catch {
    return res.sendStatus(503);
  }
});
const loadHomeCards = homePublicClient ? platformHome.makeLoader(homePublicClient) : async lang => platformHome.empty(lang);
const { popularTerms, HOME_LIMIT } = require('./src/seo/homeSearchTerms.js');
// Share the same ranking across the main page and every game.
const gameTermCache = discoverySeo.makeCache(Date.now, SUPPORTED_LANGS.length, 5 * 60 * 1000);
function loadGameSearches(lang, timeout = 1800) {
  return gameTermCache(lang, async () => {
    const { data, error } = await homePublicClient.rpc('get_game_searches', {p_language: lang})
      .abortSignal(AbortSignal.timeout(timeout));
    if (error?.code === 'PGRST202') {
      // Older installations only have site-wide rankings.
      const legacy = await homePublicClient.rpc('get_popular_searches', {p_language: lang, p_limit: 20})
        .abortSignal(AbortSignal.timeout(500));
      if (legacy.error || !Array.isArray(legacy.data)) throw new Error('Search ranking unavailable');
      return {all: popularTerms(legacy.data, lang, HOME_LIMIT)};
    }
    if (error || !Array.isArray(data)) throw new Error('Search ranking unavailable');
    const lists = {};
    for (const game of ['all', 'worldcup', 'quiz', 'tier', 'nine', 'random']) {
      lists[game] = popularTerms(data.filter(row => row.game === game), lang, game === 'all' ? HOME_LIMIT : undefined);
    }
    return lists;
  });
}
app.get('/api/game-searches', async (req, res) => {
  const lang = req.query.lang;
  res.set('Cache-Control', 'no-store');
  if (!SUPPORTED_LANGS.includes(lang)) return res.sendStatus(400);
  if (!homePublicClient) return res.sendStatus(503);
  try {
    const rankings = await loadGameSearches(lang);
    res.set('Cache-Control', 'public, max-age=300, s-maxage=300, stale-while-revalidate=300');
    return res.json(rankings);
  } catch {
    return res.sendStatus(503);
  }
});

async function loadPlatformHome(lang, options = {}) {
  const cards = loadHomeCards(lang, options);
  if (!homePublicClient || options.kind || options.offset) return cards;
  // Start optional text links alongside the cards. Their shared deadline
  // starts now, not after slower card or thumbnail requests finish.
  let timer, picksTimer;
  try {
    const budget = new Promise(resolve => { timer = setTimeout(() => resolve([]), 350); });
    const optionalLists = [
      discoverySeo.optional(contentDiscovery.latestWorldcups(lang)),
      discoverySeo.optional(contentDiscovery.homePicks('worldcup', lang)),
      discoverySeo.optional(contentDiscovery.homePicks('quiz', lang))
    ];
    const [home, rankings, ninePicks] = await Promise.all([
      cards, loadGameSearches(lang, 500).catch(() => null),
      Promise.race([templateDirectory.homeNine(lang,true).catch(() => null),
        new Promise(resolve => { picksTimer = setTimeout(() => resolve(null), 1000); })])
    ]);
    if (publicCacheEnabled) htmlCache.rememberPopular(home);
    // When both are settled, race takes the first item. Keep any list that
    // arrived while waiting for the cards, without extending the deadline.
    const [links, worldcup, quiz] = await Promise.all(optionalLists.map(job => Promise.race([job, budget])));
    return {...home, ninePicks: ninePicks?.slice(0,6) ?? null,
      featuredLinks: {worldcup, quiz, nine:(ninePicks || []).slice(6).map(({href,label})=>({href,label}))},
      popularSearches: rankings?.all || [],
      recentGames: links.filter(showCup).map(({href, label}) => ({href, label}))};
  } finally {
    clearTimeout(timer);
    clearTimeout(picksTimer);
  }
}
// Optional presentation files must not prevent the function from starting.
function readHomeStyles(read) {
  try { return read(); }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' && error.code !== 'ENOENT') throw error;
    console.warn('Home CSS unavailable; continuing with the client stylesheet.');
    return '';
  }
}
const directoryCss = readHomeStyles(() =>
  require('node:fs').readFileSync(require.resolve('./src/components/WorldcupDirectory.css'), 'utf8'));
const platformHomeCss = [
  () => require('node:fs').readFileSync(require.resolve('./src/components/PlatformHome.css'), 'utf8'),
  () => require('node:fs').readFileSync(require.resolve('./src/components/tierList/TierCardPreview.css'), 'utf8'),
  () => require('node:fs').readFileSync(require.resolve('./src/components/QuizCategorySections.css'), 'utf8'),
].map(readHomeStyles).join('\n');
app.get('/api/platform-home',async(req,res)=>{
 const lang=String(req.query.lang||DEFAULT_LANGUAGE);
 if(!SUPPORTED_LANGS.includes(lang))return res.status(400).json({error:'UNSUPPORTED_LANGUAGE'});
 let options;try{options=platformHome.optionsFor({kind:req.query.kind,offset:req.query.offset,limit:req.query.limit});}catch{return res.status(400).json({error:'INVALID_HOME_PAGE'});}
 res.setHeader('Cache-Control','no-store');
 try {
   const value = await loadPlatformHome(lang, options);
   if (!req.headers.authorization && !value.groups.some(group => group.unavailable)) {
     res.setHeader('Cache-Control','public, max-age=0, s-maxage=180, stale-while-revalidate=180');
   }
   return res.json(value);
 } catch { return res.status(503).json({error:'HOME_UNAVAILABLE'}); }
});


app.use(async (req, res, next) => {
  // / and /ko used to have the same rewrite. Keep the alias distinct so
  // crawlers receive a permanent redirect even before the React app starts.
  if (['GET', 'HEAD'].includes(req.method) &&
      (req.query?.seo === 'ko-root' || /^\/ko\/?$/.test(req.path))) {
    const params = new URL(req.originalUrl || req.path, SITE_URL).searchParams;
    params.delete('seo');
    if (req.query?.seo === 'home') params.delete('lang');
    return res.redirect(308, '/' + (params.size ? '?' + params.toString() : ''));
  }
  const directHome = !req.query?.seo && ['GET', 'HEAD'].includes(req.method) && sitePaths.isSiteHome(req.path);
  const isWorldcupHome=req.query?.seo==='worldcup-home';
  if (req.query?.seo !== "home" && !isWorldcupHome && !directHome) {
    return next();
  }

  const lang = String(
    (directHome ? sitePaths.languageInPath(req.path) : req.query?.lang) || DEFAULT_LANGUAGE
  )
    .trim()
    .toLowerCase();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return res
      .status(400)
      .send("Unsupported language");
  }

  if(!isWorldcupHome&&['search','creator','focus'].some(key=>Object.hasOwn(req.query,key))){
    const query=new URLSearchParams();
    for(const [key,value] of Object.entries(req.query))if(!['seo','lang','path'].includes(key))for(const item of Array.isArray(value)?value:[value])if(typeof item==='string')query.append(key,item);
    return res.redirect(302,SITE_URL+sitePaths.worldcupHome(lang)+(query.toString()?'?'+query:'') );
  }
  const view = isWorldcupHome ? directoryView(req.query.page, req.query.sort) : null;
  if (isWorldcupHome && !view) return res.set('Cache-Control', 'no-store').sendStatus(404);
  const {page = 1, preview = false, sort = 'popular'} = view || {};
  const listingPage = preview ? undefined : page;
  const homePath = code => isWorldcupHome ? '/' + code + '/' + directorySlug(listingPage,sort) : sitePaths.siteHome(code);
  const seo = { ...(HOME_SEO[lang] || HOME_SEO.en), ...(isWorldcupHome ? directorySeo(lang, listingPage,sort,req.query) : SITE_HOME_COPY[lang]) };
  const filtered = isWorldcupHome ? hasDirectoryFilters(req.query) : Object.hasOwn(req.query, 'q');
  const indexable = !filtered && sort !== 'latest';
  try {
    const [shell, platformData, directory] = await Promise.all([
      loadSeoTemplate(SITE_URL),
      isWorldcupHome ? null : loadPlatformHome(lang),
      isWorldcupHome ? contentDiscovery.directory(lang, page, view).catch(() => null) : null
    ]);
    if (directory && page > 1 && !directory.items.length) {
      return res.set('Cache-Control', 'no-store').sendStatus(404);
    }
    // A cold instance can still serve the navigation and the interactive app.
    // Let crawlers retry rather than caching an empty listing as a successful page.
    const unavailable = isWorldcupHome && !directory?.items.length;
    let html = shell;
    if (preview && !filtered && homePublicClient) {
      html = html.replace('</head>', () => worldcupFirst.preloadLinks() + '</head>');
    }

/*
 * 기존 기본 SEO 제거
 */

html = html
  .replace(/<title[\s\S]*?<\/title>/gi, "")
  .replace(
    /<meta\s+[^>]*name=["']description["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*name=["']robots["'][^>]*>/gi,
    ""
  )
  .replace(
    /<link\s+[^>]*rel=["']canonical["'][^>]*>/gi,
    ""
  )
  .replace(
    /<link\s+[^>]*rel=["']alternate["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:type["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:title["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:description["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:url["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:site_name["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:image["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:image:alt["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*property=["']og:locale["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*name=["']twitter:card["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*name=["']twitter:title["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*name=["']twitter:description["'][^>]*>/gi,
    ""
  )
  .replace(
    /<meta\s+[^>]*name=["']twitter:image["'][^>]*>/gi,
    ""
  );

/*
 * html lang 변경
 */

html = html.replace(
  /<html([^>]*)lang=["'][^"']*["']([^>]*)>/i,
  `<html$1lang="${lang}"$2>`
);

    const canonical =
      SITE_URL + homePath(lang);

    const image =
      `${SITE_URL}/ogimg.png`;

    const hreflangTags =
      SUPPORTED_LANGS.map(
        (language) => `
<link data-rh="true"
  rel="alternate"
  hreflang="${language}"
  href="${SITE_URL + homePath(language)}"
/>`
      ).join("");

    const jsonLd = canonical === SITE_URL + '/'
      ? siteBrand.siteMetadata(SITE_URL, lang)
      : {
          "@context": "https://schema.org",
          "@type": isWorldcupHome ? "CollectionPage" : "WebPage",
          name: seo.title,
          url: canonical,
          inLanguage: lang,
        };

    const seoHead = `
<title data-rh="true">${escapeHtml(
      seo.title
    )}</title>

<meta data-rh="true"
  name="description"
  content="${escapeHtml(
    seo.description
  )}"
/>

<meta data-rh="true"
  name="robots"
  content="${indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow'}"
/>

<link data-rh="true"
  rel="canonical"
  href="${escapeHtml(canonical)}"
/>

${indexable ? hreflangTags + `
<link data-rh="true"
  rel="alternate"
  hreflang="x-default"
  href="${SITE_URL + homePath(DEFAULT_LANGUAGE)}"
/>` : ''}

<meta data-rh="true"
  property="og:type"
  content="website"
/>

<meta data-rh="true"
  property="og:title"
  content="${escapeHtml(
    seo.title
  )}"
/>

<meta data-rh="true"
  property="og:description"
  content="${escapeHtml(
    seo.description
  )}"
/>

<meta data-rh="true"
  property="og:url"
  content="${escapeHtml(canonical)}"
/>

<meta data-rh="true"
  property="og:site_name"
  content="${siteBrand.brandName(lang)}"
/>

<meta data-rh="true"
  property="og:locale"
  content="${OG_LOCALE_MAP[lang] || seo.locale}"
/>

<meta data-rh="true"
  property="og:image"
  content="${image}"
/>

<meta data-rh="true"
  property="og:image:alt"
  content="${escapeHtml(
    seo.title
  )}"
/>

<meta data-rh="true"
  name="twitter:card"
  content="summary_large_image"
/>

<meta data-rh="true"
  name="twitter:title"
  content="${escapeHtml(
    seo.title
  )}"
/>

<meta data-rh="true"
  name="twitter:description"
  content="${escapeHtml(
    seo.description
  )}"
/>

<meta data-rh="true"
  name="twitter:image"
  content="${image}"
/>

<script data-rh="true" type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

      /*
     * =====================================================
     * 홈 서버 SEO 본문
     * 검색엔진이 JS 실행 전에도 홈의 핵심 내용을 읽을 수 있게 함
     * =====================================================
     */

let seoBody;
if (isWorldcupHome) {
  seoBody = renderHomeBody(directory?.items || [], lang, seo, '',
    {page, preview, sort, recent:directory?.recent, last24h:directory?.last24h, rising:directory?.rising, total: directory?.total || 0, css: directoryCss});
  if (!unavailable) {
    html = html.replace('</body>', () => '<script type="application/json" id="worldcup-directory-data">' +
      safeJson(directory) + '</script></body>');
  }
} else {
  seoBody = platformHome.render(platformData,lang,platformHomeCss);
}
// The unfiltered directory already has working links and server-rendered rankings.
    // Keep the loading overlay for filters whose results are resolved in React.
    const maskDirectory = isWorldcupHome && (filtered || unavailable);
    html = insertRoot(html, maskDirectory ? preloadBody(seoBody, lang) : seoBody);
if(platformData)html=html.replace('</body>',()=>'<script type="application/json" id="platform-home-data">'+safeJson(platformData)+'</script></body>');

    /*
     * SEO head 삽입
     */

html = html.replace(
  "</head>",
  () => `${seoHead}${maskDirectory ? preloadHead() : ""}\n</head>`
);

    verifyHome(html);
    if (unavailable) res.setHeader("Retry-After", "60");
    if (!indexable) res.setHeader("X-Robots-Tag", "noindex, follow");
    res.setHeader("Cache-Control", unavailable || filtered || platformData?.groups?.some(group => group.unavailable) ? "no-store" : isWorldcupHome ? "public, s-maxage=300, stale-while-revalidate=3600" : "public, s-maxage=120, stale-while-revalidate=30");
    res.setHeader(
      "Content-Type",
      "text/html; charset=utf-8"
    );
    res.setHeader("Content-Language", lang);

    return res
      .status(unavailable ? 503 : 200)
      .send(html);

  } catch (err) {
    console.error(
      "홈 SEO HTML 오류:",
      err
    );

    return res
      .status(500)
      .send(
        "Home SEO rendering failed"
      );
  }
});
/*
 * =====================================================
 * 월드컵 SEO 데이터 조회 API
 * =====================================================
 */

app.get(
  "/api/worldcup-seo/:id",
  async (req, res) => {
    try {
      const id = String(
        req.params?.id || ""
      ).trim();

      if (!isPublicDetailUuid(id)) {
        res.setHeader("Cache-Control", "no-store");
        return res.status(400).json({
          error: id ? "Invalid Worldcup ID" : "Worldcup ID required",
        });
      }

      const {
        data: worldcup,
        error,
      } = await supabase
        .from("worldcups")
        .select("*")
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (!worldcup) {
        return res.status(404).json({
          error: "Worldcup not found",
        });
      }

      return res.status(200).json(
        worldcup
      );
    } catch (err) {
      console.error(
        "월드컵 SEO 데이터 조회 실패:",
        err
      );

      return res.status(500).json({
        error:
          "Worldcup SEO data load failed",
      });
    }
  }
);


/*
 * =====================================================
 * 티어표 목록 페이지 서버 SEO
 *
 * /:lang/tier-list
 * =====================================================
 */

require("./tier-list-seo.cjs")(app, homePublicClient || supabase, SITE_URL, contentDiscovery, templateDirectory);


/*
 * =====================================================
 * 티어표 상세 페이지 서버 SEO
 *
 * /:lang/tier-list/:id
 * =====================================================
 */

app.use(async (req, res, next) => {
  const seoType = String(req.query?.seo || "");
  if (seoType !== "tier-list") return next();
  res.setHeader("Cache-Control", "no-store");

  const lang = String(req.query?.lang || DEFAULT_LANGUAGE).trim().toLowerCase();
  const id = String(req.query?.id || "").trim();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return res.status(400).send("Unsupported language");
  }
  if (!isPublicDetailUuid(id)) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(400).send(id ? "Invalid Tier list ID" : "Tier list ID required");
  }

  try {
    const { data: tierList, error, joined } = await readTierDetail(req, id,
      () => tierPreview(supabase, supabaseAdmin, id));

    if (error) throw error;
    if (!tierList) return res.status(404).send("Tier list not found");

    let authorNickname = tierList._authorNickname || "";
    async function readAuthor() {
      if (joined || !tierList.user_id) return;
      try {
        const { data: profile, error: profileError } = await pendingTierNickname(
          tierList.user_id, () => supabase.from("profiles")
            .select("nickname").eq("id", tierList.user_id).maybeSingle()
        );
        if (!profileError) authorNickname = profile?.nickname || "";
      } catch { /* A missing public nickname must not make a tier list unavailable. */ }
    }
    async function readSource() {
      if (joined || !tierList.source_worldcup_id) return;
      try{
        const source = await pendingTierSource(tierList.source_worldcup_id, () =>
          supabase.from('worldcups')
            .select('id,title,title_translations,original_language,tier_preset_title_translations')
            .eq('id',tierList.source_worldcup_id).is('deleted_at',null).maybeSingle()
        );
        if(!source.error)tierList._sourcePreset=source.data;
      }catch{}
    }
    const [tierShell, latestTiers] = await Promise.all([
      loadSeoTemplate(SITE_URL),
      discoverySeo.optional(contentDiscovery.latestTierLists(lang, id)),
      readAuthor(),
      readSource(),
    ]);
    const detailMeta = tierDetailSeo.getTierListDetailSeo(tierList, lang, authorNickname);
    const tierTitle = detailMeta.name;
    const tierDescription = detailMeta.description;
    const tierLanguages = detailMeta.languages;
    const seoTitle = detailMeta.title;
    const indexable = true;

    const canonical = `${SITE_URL}/${lang}/tier-list/${encodeURIComponent(id)}`;

    let candidates = [];
    if (Array.isArray(tierList.candidates)) candidates = tierList.candidates;
    else if (typeof tierList.candidates === "string") {
      try {
        const parsed = JSON.parse(tierList.candidates);
        if (Array.isArray(parsed)) candidates = parsed;
      } catch {}
    }

    let image = String(tierList.thumbnail_url || "").trim();
    if (!image) {
      for (const candidate of candidates) {
        const value = String(candidate?.image || candidate?.url || "").trim();
        if (value) {
          image = value;
          break;
        }
      }
    }
    if (!image) image = "/ogimg.png";
    if (!/^https?:\/\//i.test(image)) {
      image = `${SITE_URL}${image.startsWith("/") ? "" : "/"}${image}`;
    }

    let html = tierShell;
    html = html
      .replace(/<title[\s\S]*?<\/title>/gi, "")
      .replace(/<meta\s+[^>]*(?:name|property)=["'](?:description|robots|og:[^"']*|twitter:[^"']*)["'][^>]*>/gi, "")
      .replace(/<link\s+[^>]*rel=["'](?:canonical|alternate)["'][^>]*>/gi, "")
      .replace(/<html([^>]*)lang=["'][^"']*["']([^>]*)>/i, `<html$1lang="${lang}"$2>`);

    const hreflangTags = indexable
      ? tierLanguages.map((language) => `\n<link data-rh="true" rel="alternate" hreflang="${language}" href="${SITE_URL}/${language}/tier-list/${encodeURIComponent(id)}"/>`).join("")
      : "";

    const defaultLanguage = sitePaths.defaultAlternateLanguage(tierLanguages);
    const xDefault = indexable && defaultLanguage
      ? `\n<link data-rh="true" rel="alternate" hreflang="x-default" href="${SITE_URL}/${defaultLanguage}/tier-list/${encodeURIComponent(id)}"/>`
      : "";

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: tierTitle,
      headline: tierTitle,
      description: tierDescription,
      url: canonical,
      inLanguage: lang,
      isPartOf: { "@type": "WebSite", name: "OnePickGame", url: SITE_URL },
      primaryImageOfPage: { "@type": "ImageObject", url: image },
    };

    const seoHead = `
<title>${escapeHtml(seoTitle)}</title>
<meta data-rh="true" name="description" content="${escapeHtml(tierDescription)}"/>
<meta data-rh="true" name="robots" content="${indexable ? "index, follow, max-image-preview:large" : "noindex, follow"}"/>
<link data-rh="true" rel="canonical" href="${canonical}"/>
${hreflangTags}${xDefault}
<meta data-rh="true" property="og:type" content="website"/>
<meta data-rh="true" property="og:title" content="${escapeHtml(seoTitle)}"/>
<meta data-rh="true" property="og:description" content="${escapeHtml(tierDescription)}"/>
<meta data-rh="true" property="og:url" content="${canonical}"/>
<meta data-rh="true" property="og:site_name" content="${siteBrand.brandName(lang)}"/>
<meta data-rh="true" property="og:locale" content="${OG_LOCALE_MAP[lang] || "en_US"}"/>
<meta data-rh="true" property="og:image" content="${escapeHtml(image)}"/>
<meta data-rh="true" property="og:image:alt" content="${escapeHtml(tierTitle)}"/>
<meta data-rh="true" name="twitter:card" content="summary_large_image"/>
<meta data-rh="true" name="twitter:title" content="${escapeHtml(seoTitle)}"/>
<meta data-rh="true" name="twitter:description" content="${escapeHtml(tierDescription)}"/>
<meta data-rh="true" name="twitter:image" content="${escapeHtml(image)}"/>
<script type="application/ld+json">${safeJson(jsonLd)}</script>
`;

    const candidateNames = candidates
      .slice(0, 20)
      .map((candidate) => String(candidate?.name || candidate?.title || "").trim())
      .filter(Boolean);

    const candidateList = renderExample("tier", tierList, lang, escapeHtml) || (candidateNames.length
      ? `<section><h2>${lang === "ko" ? "주요 후보" : "Candidates"}</h2><ul>${candidateNames.map((name) => `<li>${escapeHtml(name)}</li>`).join("")}</ul></section>`
      : "");

    const seoBody = `
<main id="seo-content" style="max-width:900px;margin:40px auto;padding:24px;font-family:Arial,sans-serif;">
  <article>
    <h1>${escapeHtml(tierTitle)}</h1>
    <p>${escapeHtml(tierDescription)}</p>
    ${candidateList}
    ${renderDetailLinks(lang, tierList.category, tierList.source_worldcup_id)}
    ${indexable ? discoverySeo.block(latestTiers, lang, 'latest-tier-lists') : ''}
  </article>
</main>`;

    const loadingRoot = /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i;
    const emptyRoot = /<div\s+id=["']root["']>\s*<\/div>/i;
    if (loadingRoot.test(html)) html = html.replace(loadingRoot, () => `<div id="root">${preloadBody(seoBody, lang)}</div>`);
    else if (emptyRoot.test(html)) html = html.replace(emptyRoot, () => `<div id="root">${preloadBody(seoBody, lang)}</div>`);

    html = html.replace("</head>", () => `${seoHead}${preloadHead()}\n</head>`);

    htmlCache.detail(req, res, publicCacheEnabled, id, tierList.source_worldcup_id);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  } catch (err) {
    console.error("티어표 SEO HTML 오류:", err);
    return res.status(500).send("Tier list temporarily unavailable");
  }
});


/*
 * =====================================================
 * 월드컵 선택 페이지 서버 SEO
 *
 * /:lang/select-round/:id
 * =====================================================
 */

app.use(async (req, res, next) => {
  const seoType = String(
    req.query?.seo || ""
  );

  if (seoType !== "worldcup") {
    return next();
  }
  res.setHeader("Cache-Control", "no-store");

  const lang = String(
    req.query?.lang || DEFAULT_LANGUAGE
  )
    .trim()
    .toLowerCase();

  const id = String(
    req.query?.id || ""
  ).trim();

  if (!SUPPORTED_LANGS.includes(lang)) {
    return res
      .status(400)
      .send("Unsupported language");
  }

  if (!isPublicDetailUuid(id)) {
    res.setHeader("Cache-Control", "no-store");
    return res
      .status(400)
      .send(id ? "Invalid Worldcup ID" : "Worldcup ID required");
  }

  try {
    /*
     * 월드컵 데이터 조회
     */

    const {
      data: worldcup,
      error,
    } = await require('./public-worldcup-read.cjs').readEntryCup(supabase, id, supabaseAdmin);

    if (error) {
      throw error;
    }

    if (!worldcup) {
      return res
        .status(404)
        .send("Worldcup not found");
    }

    /*
     * 기본 index.html 가져오기
     */

    const [shell, snapshot, { latestWorldcups, links: sourceQuiz }] = await Promise.all([
      loadSeoTemplate(SITE_URL),
      pageReads.stats(supabase, worldcup),
      contentDiscovery.worldcupSections(lang, id),
    ]);
    let html = cleanWorldcupShell(shell);

    /*
     * html lang 변경
     */

    html = html.replace(
      /<html([^>]*)lang=["'][^"']*["']([^>]*)>/i,
      `<html$1lang="${lang}"$2>`
    );

    /*
     * 제목
     */

    /*
 * 언어별 제목
 * 현재 언어 제목 → 원본 제목 → 기본값
 */
    const worldcupTitle = worldcupMetadataRules.entryName(worldcup, lang);

    const canonical = SITE_URL + '/' + lang + '/select-round/' + encodeURIComponent(id);
    const roster = worldcupMetadataRules.candidatesOf(worldcup);
    const candidates = require('./src/utils/candidateIdentity.js').uniqueCandidates(worldcup.id, roster);
    const entryCup = candidates === roster ? worldcup : { ...worldcup, data: candidates };
    const rows = snapshot.rows || [];

    const ranking = require('./src/utils/worldcupRanking.js').entryRanking(worldcup, rows, lang);
    if (Number.isSafeInteger(snapshot.totalPlays)) ranking.totalPlays = snapshot.totalPlays;
    const {leaders} = ranking;
    const worldcupDescription = worldcupMetadataRules.worldcupDescription(entryCup, lang, 'entry', leaders);
    const image = new URL(worldcupMetadataRules.rankedImage(worldcup, leaders), SITE_URL).href;

    /*
     * hreflang
     *
     * 같은 게임 ID를 모든 지원 언어 경로로 연결
     */

    const hreflangTags =
      SUPPORTED_LANGS.map(
        (language) => `
<link data-rh="true"
  rel="alternate"
  hreflang="${language}"
  href="${SITE_URL}/${language}/select-round/${encodeURIComponent(
          id
        )}"
/>`
      ).join("");

    /*
     * SEO title
     */

    const seoTitle = worldcupMetadataRules.worldcupPageTitle(worldcupTitle, lang, worldcup.category, worldcup.title);

    /*
     * JSON-LD
     */

    const jsonLd = {
      "@context":
        "https://schema.org",

      "@type":
        "WebPage",

      name:
        worldcupTitle,

      headline:
        worldcupTitle,

      description:
        worldcupDescription,

      url:
        canonical,

      inLanguage:
        lang,

      isPartOf: {
        "@type":
          "WebSite",

        name:
          "OnePickGame",

        url:
          SITE_URL,
      },

      primaryImageOfPage: {
        "@type":
          "ImageObject",

        url:
          image,
      },
    };

    /*
     * 서버에서 삽입할 SEO head
     */

    const seoHead = `
<title>${escapeHtml(
      seoTitle
    )}</title>

<meta data-rh="true"
  name="description"
  content="${escapeHtml(
    worldcupDescription
  )}"
/>

<meta data-rh="true"
  name="robots"
  content="index, follow, max-image-preview:large"
/>

<link data-rh="true"
  rel="canonical"
  href="${canonical}"
/>

${hreflangTags}

<link data-rh="true"
  rel="alternate"
  hreflang="x-default"
  href="${SITE_URL}/${DEFAULT_LANGUAGE}/select-round/${encodeURIComponent(
      id
    )}"
/>

<meta data-rh="true"
  property="og:type"
  content="website"
/>

<meta data-rh="true"
  property="og:title"
  content="${escapeHtml(
    seoTitle
  )}"
/>

<meta data-rh="true"
  property="og:description"
  content="${escapeHtml(
    worldcupDescription
  )}"
/>

<meta data-rh="true"
  property="og:url"
  content="${canonical}"
/>

<meta data-rh="true"
  property="og:site_name"
  content="${siteBrand.brandName(lang)}"
/>

<meta data-rh="true"
  property="og:locale"
  content="${
    OG_LOCALE_MAP[lang] ||
    "en_US"
  }"
/>

<meta data-rh="true"
  property="og:image"
  content="${escapeHtml(image)}"
/>

<meta data-rh="true"
  property="og:image:alt"
  content="${escapeHtml(
    worldcupTitle
  )}"
/>

<meta data-rh="true"
  name="twitter:card"
  content="summary_large_image"
/>

<meta data-rh="true"
  name="twitter:title"
  content="${escapeHtml(
    seoTitle
  )}"
/>

<meta data-rh="true"
  name="twitter:description"
  content="${escapeHtml(
    worldcupDescription
  )}"
/>

<meta data-rh="true"
  name="twitter:image"
  content="${escapeHtml(image)}"
/>

<meta data-rh="true"
  name="twitter:image:alt"
  content="${escapeHtml(
    worldcupTitle
  )}"
/>

<script id="worldcup-entry-ranking" type="application/json">${safeJson({id, lang, ...ranking})}</script>
<script data-rh="true" type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

    /*
     * 검색엔진이 JS 실행 전에도
     * 게임 제목/설명을 읽을 수 있게
     * root에 최소 콘텐츠 삽입
     */

    const candidateNames =
      [...new Set(candidates.map(candidate => worldcupMetadataRules.candidateName(candidate, lang))
        .filter(Boolean))].slice(0, 20);

    const candidateList =
      candidateNames.length
        ? `
<section>
  <h2>${escapeHtml(worldcupTitle)} · ${escapeHtml(require('./src/seo/worldcupViewSeoCopy.json')[lang].candidates)}</h2>

  <ul>
    ${candidateNames
      .map(
        (name) =>
          `<li>${escapeHtml(
            name
          )}</li>`
      )
      .join("")}
  </ul>
</section>
`
        : "";

    const { roundCss, roundLabel } = require('./src/utils/roundPreview');
    const seoBody = `
<style>${roundCss}</style>
<main id="seo-content" class="op-round" lang="${escapeHtml(lang)}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" data-static>
  <script>
    // Keep the real links and candidate list readable while the game loads.
    (function () {
      var page = document.currentScript.parentElement;
      page.removeAttribute('data-static');
      page.setAttribute('data-wait', '');
      setTimeout(function () {
        var current = document.querySelector('#seo-content.op-round[data-wait]');
        if (current) {
          current.removeAttribute('data-wait');
          current.setAttribute('data-static', '');
        }
      }, 10000);
    })();
  </script>
  <article class="op-card">
    <h1>${escapeHtml(worldcupTitle)}</h1>
    <div class="op-status" role="status">${escapeHtml(roundLabel(lang))}<span class="op-track" aria-hidden="true"></span></div>
    <p class="op-desc">${escapeHtml(worldcupDescription)}</p>
  </article>
  <div class="op-more">
    ${renderWorldcupEntryInfo(entryCup, lang, SITE_URL, leaders)}
    ${candidateList}
    ${discoverySeo.block(latestWorldcups, lang, 'latest-worldcups')}
    ${discoverySeo.block(sourceQuiz, lang, 'source-quiz')}
    ${renderWorldcupCreationLinks(worldcup, lang, SITE_URL)}
  </div>
</main>
`;

    /*
     * 기존 Loading 화면을
     * 서버 SEO 콘텐츠로 교체
     */

    html = insertRoot(html, seoBody);

    /*
     * head 삽입
     */

    html = html.replace(
      "</head>",
      () => `${seoHead}\n</head>`
    );

    if (snapshot.status === 'unavailable') res.setHeader('Cache-Control', 'no-store');
    else htmlCache.detail(req, res, publicCacheEnabled, id);

    res.setHeader(
      "Content-Type",
      "text/html; charset=utf-8"
    );

    return res
      .status(200)
      .send(html);

  } catch (err) {
    console.error(
      "월드컵 SEO HTML 오류:",
      err
    );

    return res
      .status(500)
      .send(
        "Worldcup SEO rendering failed"
      );
  }
});


// Restore category HTML and known React pages before the final 404 handler.
require("./worldcup-view-routes.cjs")(app, supabase, SITE_URL, pageReads.stats, supabaseAdmin);
require("./tier-maker-routes.cjs")(app, SITE_URL);
require("./top-nine-template-routes.cjs")(app, supabase, SITE_URL, homePublicClient || supabase, pageReads.templates, templateDirectory, publicCacheEnabled);
require("./top-nine-template-sitemap.cjs").install(app, homePublicClient, SITE_URL);
require("./top-nine-board-routes.cjs")(app, supabase, SITE_URL, homePublicClient || supabase, publicCacheEnabled);
require("./top-nine-routes.cjs")(app, SITE_URL, homePublicClient, contentDiscovery, templateDirectory);
require("./top-nine-youtube-routes.cjs")(app);
require("./random-pick-routes.cjs")(app, SITE_URL);
require("./category-routes.cjs")(app, homePublicClient, SITE_URL, contentDiscovery, directoryCss);


/*
 * =====================================================
 * 404
 * =====================================================
 */

app.use((req, res) => {
  return res.status(404).json({
    error: "Not Found",
  });
});


/*
 * =====================================================
 * Vercel export
 * =====================================================
 */

/*
 * =====================================================
 * 로컬 실행
 * =====================================================
 */

const PORT =
  process.env.PORT || 5001;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(
      `API server listening on port ${PORT}`
    );
  });
}

/*
 * =====================================================
 * Vercel 실행
 * =====================================================
 */

module.exports = app;

