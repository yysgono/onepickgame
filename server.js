const worldcupMetadataRules = require('./src/seo/worldcupMetadata.js');
const platformHome = require('./src/seo/platformHome.js');
const { directoryPage, directorySeo, directorySlug } = require('./src/seo/worldcupDirectory.js');
const sitePaths = require('./src/seo/sitePaths.js');
const { DEFAULT_LANGUAGE } = sitePaths;
const siteBrand = require('./src/seo/siteBrand.js');
const publicSupabaseConfig = require('./src/utils/publicSupabaseConfig.js');
const { renderWorldcupEntryInfo, renderWorldcupCreationLinks } = require('./src/seo/worldcupEntryInfo.cjs');
const { initialTranslationsMiddleware } = require("./initial-translations.cjs");
const { insertRoot, renderHomeBody, verifyHome } = require("./home-seo-support.cjs");
const SITE_HOME_COPY = require("./src/seo/siteHomeCopy.json");
const tierDetailSeo = require("./src/seo/tierDetailSeo.js");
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
// Public discovery must use the anon key so it cannot bypass row visibility.
const homePublicClient = SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {auth:{persistSession:false,autoRefreshToken:false}}) : null;
const contentDiscovery = discoverySeo.createDiscovery(homePublicClient, Date.now, {
  // The deployed worldcups and tier_lists tables do not have these legacy fields.
  absentVisibilityColumns: {
    worldcup: ['is_public', 'visibility'],
    tier: ['is_public', 'visibility'],
  },
});
discoverySeo.install(app, contentDiscovery, SITE_URL);

require("./community-seo-routes.cjs")(app, supabase, SITE_URL);

require("./quiz-seo.cjs")(app, supabase, SITE_URL, { discovery: contentDiscovery, publicClient: homePublicClient });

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

function stripHtml(value = "") {
  return String(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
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

const BLOG_TEXT = {
  ko: {
    title: "블로그",
    description:
      "이상형 월드컵, 랭킹 게임, 애니메이션, 스포츠, 음악 등 다양한 주제의 콘텐츠를 확인하세요. 크리에이터를 위한 음악, 저작권 및 Epidemic Sound 관련 정보도 확인하세요.",
    brand: "원픽게임",
    latest: "최신 글",
  },

  en: {
    title: "Blog",
    description:
      "Explore content about tournament games, ranking games, anime, sports, music, and more. Discover music, copyright, and Epidemic Sound resources for creators.",
    brand: "OnePickGame",
    latest: "Latest articles",
  },

  ja: {
    title: "ブログ",
    description:
      "理想のタイプトーナメント、ランキングゲーム、アニメ、スポーツ、音楽など、さまざまなコンテンツをご覧ください。クリエイター向けの音楽、著作権、Epidemic Soundに関する情報も紹介しています。",
    brand: "OnePickGame",
    latest: "最新記事",
  },

  zh: {
    title: "博客",
    description:
      "浏览理想型淘汰赛、排名游戏、动漫、体育、音乐等多种主题内容。同时查看面向创作者的音乐、版权和 Epidemic Sound 相关信息。",
    brand: "OnePickGame",
    latest: "最新文章",
  },

  ru: {
    title: "Блог",
    description:
      "Читайте материалы о турнирах предпочтений, рейтинговых играх, аниме, спорте, музыке и других темах. Здесь также представлена информация о музыке, авторских правах и Epidemic Sound для создателей контента.",
    brand: "OnePickGame",
    latest: "Последние статьи",
  },

  pt: {
    title: "Blog",
    description:
      "Explore conteúdos sobre torneios de preferências, jogos de classificação, anime, esportes, música e muito mais. Confira também informações sobre música, direitos autorais e Epidemic Sound para criadores.",
    brand: "OnePickGame",
    latest: "Artigos recentes",
  },

  es: {
    title: "Blog",
    description:
      "Descubre contenido sobre torneos de preferencias, juegos de clasificación, anime, deportes, música y mucho más. Consulta también información sobre música, derechos de autor y Epidemic Sound para creadores.",
    brand: "OnePickGame",
    latest: "Últimos artículos",
  },

  fr: {
    title: "Blog",
    description:
      "Découvrez des contenus sur les tournois de préférences, les jeux de classement, les anime, le sport, la musique et bien plus encore. Retrouvez également des informations sur la musique, les droits d’auteur et Epidemic Sound pour les créateurs.",
    brand: "OnePickGame",
    latest: "Derniers articles",
  },

  id: {
    title: "Blog",
    description:
      "Jelajahi konten tentang turnamen pilihan, permainan peringkat, anime, olahraga, musik, dan berbagai topik lainnya. Temukan juga informasi tentang musik, hak cipta, dan Epidemic Sound untuk kreator.",
    brand: "OnePickGame",
    latest: "Artikel terbaru",
  },

  hi: {
    title: "ब्लॉग",
    description:
      "पसंदीदा विकल्प टूर्नामेंट, रैंकिंग गेम, एनीमे, खेल, संगीत और कई अन्य विषयों से जुड़ी सामग्री देखें। क्रिएटर्स के लिए संगीत, कॉपीराइट और Epidemic Sound से संबंधित जानकारी भी प्राप्त करें।",
    brand: "OnePickGame",
    latest: "नवीनतम लेख",
  },

  de: {
    title: "Blog",
    description:
      "Entdecke Inhalte zu Auswahlturnieren, Ranking-Spielen, Anime, Sport, Musik und vielen weiteren Themen. Hier findest du außerdem Informationen zu Musik, Urheberrecht und Epidemic Sound für Kreative.",
    brand: "OnePickGame",
    latest: "Neueste Artikel",
  },

  vi: {
    title: "Blog",
    description:
      "Khám phá nội dung về các giải đấu lựa chọn, trò chơi xếp hạng, anime, thể thao, âm nhạc và nhiều chủ đề khác. Xem thêm thông tin về âm nhạc, bản quyền và Epidemic Sound dành cho nhà sáng tạo.",
    brand: "OnePickGame",
    latest: "Bài viết mới nhất",
  },

  ar: {
    title: "المدونة",
    description:
      "استكشف محتوى عن بطولات الاختيار وألعاب التصنيف والأنمي والرياضة والموسيقى والعديد من الموضوعات الأخرى. واطّلع أيضًا على معلومات حول الموسيقى وحقوق النشر وEpidemic Sound لصنّاع المحتوى.",
    brand: "OnePickGame",
    latest: "أحدث المقالات",
  },

  bn: {
    title: "ব্লগ",
    description:
      "পছন্দের টুর্নামেন্ট, র‍্যাঙ্কিং গেম, অ্যানিমে, খেলাধুলা, সঙ্গীত এবং আরও নানা বিষয়ের কনটেন্ট দেখুন। কনটেন্ট নির্মাতাদের জন্য সঙ্গীত, কপিরাইট এবং Epidemic Sound সম্পর্কিত তথ্যও জানুন।",
    brand: "OnePickGame",
    latest: "সর্বশেষ নিবন্ধ",
  },

  th: {
    title: "บล็อก",
    description:
      "พบกับเนื้อหาเกี่ยวกับทัวร์นาเมนต์ตัวเลือก เกมจัดอันดับ อนิเมะ กีฬา ดนตรี และหัวข้ออื่น ๆ อีกมากมาย พร้อมข้อมูลเกี่ยวกับดนตรี ลิขสิทธิ์ และ Epidemic Sound สำหรับครีเอเตอร์",
    brand: "OnePickGame",
    latest: "บทความล่าสุด",
  },

  tr: {
    title: "Blog",
    description:
      "Tercih turnuvaları, sıralama oyunları, anime, spor, müzik ve daha birçok konu hakkında içerikleri keşfedin. İçerik üreticileri için müzik, telif hakkı ve Epidemic Sound hakkında bilgilere de ulaşın.",
    brand: "OnePickGame",
    latest: "Son yazılar",
  },

"it":{"title":"Blog","description":"Esplora i contenuti sui giochi di tornei, i giochi di classifica, anime, sport, musica e altro ancora. Scopri musica, copyright e risorse audio epidemiche per i creatori.","brand":"OnePickGame","latest":"Ultimi articoli"},
"pl":{"title":"Blog","description":"Poznaj treści o grach turniejowych, grach rankingowych, anime, sporcie, muzyce i innych. Odkryj muzykę, prawa autorskie i epidemiczne zasoby dźwiękowe dla twórców.","brand":"OnePickGame","latest":"Najnowsze artykuły"},
"nl":{"title":"Blog","description":"Ontdek de inhoud van toernooigames, ranking games, anime, sport, muziek, en nog veel meer. Ontdek muziek, copyright en Epidemic Sound bronnen voor makers.","brand":"OnePickGame","latest":"Laatste artikelen"},
"cs":{"title":"Blog","description":"Prozkoumejte obsah turnajových her, žebříčku her, anime, sport, hudbu a další. Objevte hudbu, copyright a Epidemic Sound zdroje pro tvůrce.","brand":"OnePickGame","latest":"Nejnovější články"}
};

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

  const text = BLOG_TEXT[lang] || BLOG_TEXT.en;

  try {
    let html = await loadSeoTemplate(SITE_URL);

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

    html = html.replace(
      /<html([^>]*)lang=["'][^"']*["']([^>]*)>/i,
      `<html$1lang="${lang}"$2>`
    );

    /*
     * =================================================
     * 블로그 목록
     * =================================================
     */

    if (seoType === "blog-list") {
      const { data: posts, error } = await supabase
        .from("blog_posts")
        .select(
          "id, language, slug, title, description, created_at"
        )
        .eq("language", lang)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(12);

      if (error) {
        throw error;
      }

      const canonical = `${SITE_URL}/${lang}/blog`;

      const seoTitle = `${text.title} | OnePickGame`;

      const image = `${SITE_URL}/onepick-social.png`;

      const hreflangTags = SUPPORTED_LANGS.map(
        (language) => `
<link data-rh="true"
  rel="alternate"
  hreflang="${language}"
  href="${SITE_URL}/${language}/blog"
/>`
      ).join("");

      const xDefaultTag = `
<link data-rh="true"
  rel="alternate"
  hreflang="x-default"
  href="${SITE_URL}/${DEFAULT_LANGUAGE}/blog"
/>`;

      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: seoTitle,
        description: text.description,
        url: canonical,
        inLanguage: lang,
        isPartOf: {
          "@type": "WebSite",
          name: "OnePickGame",
          url: SITE_URL,
        },
      };

      const seoHead = `
<title>${escapeHtml(seoTitle)}</title>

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

<script type="application/ld+json">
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
    color:#ffffff;
    font-family:Arial,sans-serif;
  "
>
  <h1>${escapeHtml(text.title)}</h1>

  <p>${escapeHtml(text.description)}</p>

  ${
    postItems
      ? `
  <section>
    <h2>${escapeHtml(text.latest)}</h2>
    <ul>
      ${postItems}
    </ul>
  </section>`
      : ""
  }
</main>
`;

      html = html.replace(
        /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i,
        `<div id="root">${seoBody}</div>`
      );

      html = html.replace(
        "</head>",
        `${seoHead}\n</head>`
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

    const { data: post, error } = await supabase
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

    const description = String(
      post.description ||
        stripHtml(post.content || "").slice(0, 155) ||
        `${post.title} - ${text.brand}`
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);

    const image =
      `${SITE_URL}/onepick-social.png`;

    /*
     * 같은 slug가 실제 존재하는 언어만
     * hreflang으로 연결
     */
    const {
      data: alternatePosts,
      error: alternateError,
    } = await supabase
      .from("blog_posts")
      .select("language, slug")
      .eq("slug", post.slug);

    if (alternateError) {
      console.warn(
        "Blog hreflang lookup failed:",
        alternateError
      );
    }

    const validAlternates = Array.from(
      new Map(
        (alternatePosts || [])
          .filter((item) =>
            SUPPORTED_LANGS.includes(item.language)
          )
          .map((item) => [item.language, item])
      ).values()
    );

    if (!validAlternates.some((item) => item.language === lang)) {
      validAlternates.push({
        language: lang,
        slug: post.slug,
      });
    }

    const hreflangTags = validAlternates
      .map(
        (item) => `
<link data-rh="true"
  rel="alternate"
  hreflang="${item.language}"
  href="${SITE_URL}/${item.language}/blog/${encodeURIComponent(
          item.slug
        )}"
/>`
      )
      .join("");

    const defaultLanguage = sitePaths.defaultAlternateLanguage(validAlternates.map(item => item.language));
    const defaultAlternate = validAlternates.find(item => item.language === defaultLanguage);

    const xDefaultTag = defaultAlternate
      ? `
<link data-rh="true"
  rel="alternate"
  hreflang="x-default"
  href="${SITE_URL}/${defaultAlternate.language}/blog/${encodeURIComponent(
          defaultAlternate.slug
        )}"
/>`
      : "";

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",

      headline: post.title,

      description,

      url: canonical,

      inLanguage: lang,

      datePublished:
        post.created_at || undefined,

      dateModified:
        post.created_at || undefined,

      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": canonical,
      },

      publisher: {
        "@type": "Organization",
        name: "OnePickGame",
        url: SITE_URL,
      },
    };

    const seoHead = `
<title>${escapeHtml(seoTitle)}</title>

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
  content="${image}"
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
  content="${image}"
/>

<script type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

    const bodyPreview = stripHtml(
      post.content || ""
    ).slice(0, 1200);

    const seoBody = `
<main
  id="seo-content"
  style="
    max-width:900px;
    margin:40px auto;
    padding:24px;
    color:#ffffff;
    font-family:Arial,sans-serif;
  "
>
  <article>

    <h1>
      ${escapeHtml(post.title)}
    </h1>

    ${
      post.description
        ? `
    <p>
      ${escapeHtml(post.description)}
    </p>`
        : ""
    }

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

    ${
      bodyPreview
        ? `
    <section>
      <p>
        ${escapeHtml(bodyPreview)}
      </p>
    </section>`
        : ""
    }

  </article>
</main>
`;

    html = html.replace(
      /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i,
      `<div id="root">${seoBody}</div>`
    );

    html = html.replace(
      "</head>",
      `${seoHead}\n</head>`
    );

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=3600"
    );

    // Search engines should receive the same representative-URL signals
    // in both the HTML head and the HTTP response.
    res.setHeader("Content-Language", lang);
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
app.get('/api/worldcup-directory', async (req, res) => {
  const lang = req.query.lang;
  const page = directoryPage(req.query.page);
  res.set('Cache-Control', 'no-store');
  if (!page || !SUPPORTED_LANGS.includes(lang)) return res.sendStatus(400);
  try {
    const directory = await contentDiscovery.directory(lang, page);
    if (!directory.items.length) return res.sendStatus(page === 1 ? 503 : 404);
    return res.set('Cache-Control', 'public,s-maxage=300,stale-while-revalidate=600').json(directory);
  } catch {
    return res.sendStatus(503);
  }
});
const loadHomeCards = homePublicClient ? platformHome.makeLoader(homePublicClient) : async lang => platformHome.empty(lang);
const { popularTerms } = require('./src/seo/homeSearchTerms.js');
const searchTermCache = discoverySeo.makeCache(Date.now, SUPPORTED_LANGS.length, 5 * 60 * 1000);
async function loadSearchTerms(lang) {
  return searchTermCache(lang, async () => {
    const request = homePublicClient.rpc('get_popular_searches', {p_language: lang, p_limit: 20});
    const {data, error} = await request.abortSignal(AbortSignal.timeout(500));
    if (error || !Array.isArray(data)) return [];
    return popularTerms(data, lang);
  }).catch(() => []);
}
async function loadPlatformHome(lang, options = {}) {
  const cards = loadHomeCards(lang, options);
  if (!homePublicClient || options.kind || options.offset) return cards;
  const [home, popularSearches] = await Promise.all([cards, loadSearchTerms(lang)]);
  return {...home, popularSearches};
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
 try{const value=await loadPlatformHome(lang,options);res.setHeader('Cache-Control',value.groups.some(group=>group.unavailable)?'no-store':'public,s-maxage=60,stale-while-revalidate=300');return res.json(value);}catch{return res.status(503).json({error:'HOME_UNAVAILABLE'});}
});


app.use(async (req, res, next) => {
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
  const page = isWorldcupHome ? directoryPage(req.query.page) : 1;
  if (!page) return res.set('Cache-Control', 'no-store').sendStatus(404);
  const homePath = code => isWorldcupHome ? '/' + code + '/' + directorySlug(page) : sitePaths.siteHome(code);
  const seo = { ...(HOME_SEO[lang] || HOME_SEO.en), ...(isWorldcupHome ? directorySeo(lang, page) : SITE_HOME_COPY[lang]) };
  try {
    const [shell, platformData, directory, latest] = await Promise.all([
      loadSeoTemplate(SITE_URL),
      isWorldcupHome ? null : loadPlatformHome(lang),
      isWorldcupHome ? contentDiscovery.directory(lang, page).catch(() => null) : null,
      isWorldcupHome && page === 1 ? discoverySeo.optional(contentDiscovery.latestWorldcups(lang)) : []
    ]);
    if (directory && page > 1 && !directory.items.length) {
      return res.set('Cache-Control', 'no-store').sendStatus(404);
    }
    // A cold instance can still serve the navigation and the interactive app.
    // Let crawlers retry rather than caching an empty listing as a successful page.
    const unavailable = isWorldcupHome && !directory?.items.length;
    let html = shell;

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
  href="${SITE_URL + homePath(DEFAULT_LANGUAGE)}"
/>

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
  content="${canonical}"
/>

<meta data-rh="true"
  property="og:site_name"
  content="${siteBrand.brandName(lang)}"
/>

<meta data-rh="true"
  property="og:locale"
  content="${seo.locale}"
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
  seoBody = renderHomeBody(directory?.items || [], lang, seo, discoverySeo.block(latest, lang, 'latest-worldcups'),
    {page, total: directory?.total || 0, css: directoryCss});
  if (!unavailable) {
    html = html.replace('</body>', () => '<script type="application/json" id="worldcup-directory-data">' +
      safeJson(directory) + '</script></body>');
  }
} else {
  seoBody = platformHome.render(platformData,lang,platformHomeCss);
}
html = insertRoot(html, seoBody);
if(platformData)html=html.replace('</body>',()=>'<script type="application/json" id="platform-home-data">'+safeJson(platformData)+'</script></body>');

    /*
     * SEO head 삽입
     */

html = html.replace(
  "</head>",
  `${seoHead}\n</head>`
);

    verifyHome(html);
    if (unavailable) res.setHeader("Retry-After", "60");
    res.setHeader("Cache-Control", unavailable ? "no-store" : "public, s-maxage=300, stale-while-revalidate=3600");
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

require("./tier-list-seo.cjs")(app, homePublicClient || supabase, SITE_URL, contentDiscovery);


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
    const { data: tierList, error } = await supabase
      .from("tier_lists")
      .select("id,user_id,guest_nickname,title,description,title_translations,description_translations,original_language,thumbnail_url,candidate_count,candidates,tiers,updated_at,category,source_worldcup_id,tier_labels").is("deleted_at", null)
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!tierList) return res.status(404).send("Tier list not found");

    let authorNickname = "";
    if (tierList.user_id) {
      try {
        const { data: profile, error: profileError } = await supabase.from("profiles")
          .select("nickname").eq("id", tierList.user_id).maybeSingle();
        if (!profileError) authorNickname = profile?.nickname || "";
      } catch { /* A missing public nickname must not make a tier list unavailable. */ }
    }
    if(tierList.source_worldcup_id){
      try{
        const source=await supabase.from('worldcups').select('id,title,title_translations,original_language,tier_preset_title_translations').eq('id',tierList.source_worldcup_id).is('deleted_at',null).maybeSingle();
        if(!source.error)tierList._sourcePreset=source.data;
      }catch{}
    }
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

    let html = await loadSeoTemplate(SITE_URL);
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

    const candidateList = candidateNames.length
      ? `<section><h2>${lang === "ko" ? "주요 후보" : "Candidates"}</h2><ul>${candidateNames.map((name) => `<li>${escapeHtml(name)}</li>`).join("")}</ul></section>`
      : "";

    const seoBody = `
<main id="seo-content" style="max-width:900px;margin:40px auto;padding:24px;font-family:Arial,sans-serif;">
  <article>
    <h1>${escapeHtml(tierTitle)}</h1>
    <p>${escapeHtml(tierDescription)}</p>
    ${candidateList}
    ${renderDetailLinks(lang, tierList.category, tierList.source_worldcup_id)}
    ${indexable ? discoverySeo.block(await discoverySeo.optional(contentDiscovery.latestTierLists(lang,id)), lang, 'latest-tier-lists') : ''}
  </article>
</main>`;

    const loadingRoot = /<div\s+id=["']root["']>\s*<div\s+class=["']loading-screen["']>\s*Loading\.\.\.\s*<\/div>\s*<\/div>/i;
    const emptyRoot = /<div\s+id=["']root["']>\s*<\/div>/i;
    if (loadingRoot.test(html)) html = html.replace(loadingRoot, () => `<div id="root">${preloadBody(seoBody, lang)}</div>`);
    else if (emptyRoot.test(html)) html = html.replace(emptyRoot, () => `<div id="root">${preloadBody(seoBody, lang)}</div>`);

    html = html.replace("</head>", () => `${seoHead}${preloadHead()}\n</head>`);

    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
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
      return res
        .status(404)
        .send("Worldcup not found");
    }

    /*
     * 기본 index.html 가져오기
     */

    let html = await loadSeoTemplate(SITE_URL);

    /*
     * 기존 SEO 태그 제거
     */

    html = html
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
const worldcupTitle = require('./src/utils/contentTitle.js').worldcupTitle(worldcup,lang) || 'Tournament Bracket Games';

/*
 * 언어별 설명
 * 입력된 해당 언어 설명이 없으면 후보 정보로 구성
 */
const worldcupDescription = worldcupMetadataRules.worldcupDescription(worldcup, lang);

    /*
     * Canonical
     */

    const canonical =
      `${SITE_URL}/${lang}/select-round/` +
      encodeURIComponent(id);

/*
 * 후보 이미지 / YouTube 썸네일 찾기
 */

let candidates = [];

if (Array.isArray(worldcup.data)) {
  candidates = worldcup.data;
} else if (Array.isArray(worldcup.candidates)) {
  candidates = worldcup.candidates;
}

/*
 * YouTube URL에서 video ID 추출
 */
function extractYouTubeId(url = "") {
  try {
    const value = String(url || "").trim();

    if (!value) return "";

    // youtu.be/VIDEO_ID
    let match = value.match(
      /youtu\.be\/([a-zA-Z0-9_-]{6,})/i
    );

    if (match?.[1]) {
      return match[1];
    }

    // youtube.com/watch?v=VIDEO_ID
    match = value.match(
      /[?&]v=([a-zA-Z0-9_-]{6,})/i
    );

    if (match?.[1]) {
      return match[1];
    }

    // youtube.com/embed/VIDEO_ID
    match = value.match(
      /youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{6,})/i
    );

    if (match?.[1]) {
      return match[1];
    }

    // youtube.com/shorts/VIDEO_ID
    match = value.match(
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{6,})/i
    );

    if (match?.[1]) {
      return match[1];
    }

    return "";
  } catch {
    return "";
  }
}

/*
 * 일반 이미지인지 YouTube 영상인지 판단해서
 * 실제 OG 이미지 URL 반환
 */
function getOgImageFromCandidate(candidate) {
  if (!candidate) return "";

  const source =
    candidate.image ||
    candidate.url ||
    candidate.videoUrl ||
    candidate.video_url ||
    candidate.youtubeUrl ||
    candidate.youtube_url ||
    "";

  if (!source) return "";

  const youtubeId = extractYouTubeId(source);

  if (youtubeId) {
    return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
  }

  return String(source).trim();
}

/*
 * 누적 우승 횟수가 가장 많은 현재 후보를 SEO 이미지로 사용합니다.
 * 통계가 없거나 조회에 실패하면 기존 후보 이미지로 대체합니다.
 */
let image = "";
let leaders = [];

try {
  const { data: winnerStats, error: winnerStatsError } = await supabase.rpc(
    "get_winner_stats",
    { p_cup_id: id, p_from: null, p_to: null }
  );

  if (winnerStatsError) throw winnerStatsError;

  leaders = require('./src/utils/worldcupRanking.js').topWinners(worldcup, winnerStats, lang);
  const topCandidate = leaders.length && candidates.find(item => String(item?.id) === leaders[0].id);
  image = getOgImageFromCandidate(topCandidate || null);
} catch (winnerStatsError) {
  console.warn("Failed to load world cup winner for SEO image", winnerStatsError);
}

if (!image) {
  for (const candidate of candidates) {
    const candidateImage = getOgImageFromCandidate(candidate);
    if (candidateImage) {
      image = candidateImage;
      break;
    }
  }
}

/*
 * 후보에서 못 찾았으면 월드컵 대표 이미지 사용
 */
if (!image) {
  image =
    worldcup.image ||
    worldcup.thumbnail ||
    "/ogimg.png";
}

/*
 * worldcup.image 자체가 YouTube URL일 수도 있으므로
 * 한 번 더 체크
 */
const youtubeId =
  extractYouTubeId(image);

if (youtubeId) {
  image =
    `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/*
 * 상대 경로라면 절대 URL로 변환
 */
if (!/^https?:\/\//i.test(image)) {
  image =
    `${SITE_URL}${
      image.startsWith("/") ? "" : "/"
    }${image}`;
}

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

    const seoTitle = worldcupMetadataRules.worldcupPageTitle(worldcupTitle, lang);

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

<script type="application/ld+json">
${safeJson(jsonLd)}
</script>
`;

    /*
     * 검색엔진이 JS 실행 전에도
     * 게임 제목/설명을 읽을 수 있게
     * root에 최소 콘텐츠 삽입
     */

    const candidateNames =
      candidates
        .slice(0, 12)
        .map(candidate => worldcupMetadataRules.candidateName(candidate, lang))
        .filter(Boolean);

    const candidateList =
      candidateNames.length
        ? `
<section>
  <h2>${escapeHtml(require('./src/seo/worldcupViewSeoCopy.json')[lang].candidates)}</h2>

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

    const latestWorldcups = await discoverySeo.optional(contentDiscovery.latestWorldcups(lang, id));
    const seoBody = `
<main
  id="seo-content"
  style="
    max-width:900px;
    margin:40px auto;
    padding:24px;
    color:#202534;
    font-family:Arial,sans-serif;
  "
>
  <article>

    <h1>
      ${escapeHtml(
        worldcupTitle
      )}
    </h1>

    <p>
      ${escapeHtml(
        worldcupDescription
      )}
    </p>

    ${renderWorldcupEntryInfo(worldcup, lang, SITE_URL, leaders)}
    ${candidateList}
    ${discoverySeo.block(latestWorldcups, lang, 'latest-worldcups')}
    ${renderWorldcupCreationLinks(worldcup, lang, SITE_URL)}

  </article>
</main>
`;

    /*
     * 기존 Loading 화면을
     * 서버 SEO 콘텐츠로 교체
     */

    html = insertRoot(html, preloadBody(seoBody, lang));

    /*
     * head 삽입
     */

    html = html.replace(
      "</head>",
      () => `${seoHead}${preloadHead()}\n</head>`
    );

    res.setHeader(
      "Cache-Control",
      "public, s-maxage=300, stale-while-revalidate=3600"
    );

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
require("./worldcup-view-routes.cjs")(app, supabase, SITE_URL);
require("./tier-maker-routes.cjs")(app, SITE_URL);
require("./top-nine-template-routes.cjs")(app, supabase, SITE_URL, homePublicClient || supabase);
require("./top-nine-template-sitemap.cjs").install(app, homePublicClient, SITE_URL);
require("./top-nine-board-routes.cjs")(app, supabase, SITE_URL, homePublicClient || supabase);
require("./top-nine-routes.cjs")(app, SITE_URL, homePublicClient, contentDiscovery);
require("./top-nine-youtube-routes.cjs")(app);
require("./random-pick-routes.cjs")(app, SITE_URL);
require("./category-routes.cjs")(app, homePublicClient, SITE_URL, contentDiscovery);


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

