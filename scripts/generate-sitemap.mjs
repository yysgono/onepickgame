// scripts/generate-sitemap.mjs

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import contentCategories from "../src/utils/contentCategories.js";
import sitePaths from "../src/seo/sitePaths.js";
import categorySeo from "../src/seo/categorySeo.js";
import directory from "../src/seo/worldcupDirectory.js";
import topNineCategoryLabels from "../src/components/topNine/categoryLabels.json" with { type: "json" };
dotenv.config();
import { createClient } from "@supabase/supabase-js";

// ======================================================
// 기본 설정
// ======================================================

const BASE_URL = "https://www.onepickgame.com";

const SUPABASE_URL = process.env.REACT_APP_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.REACT_APP_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

const LANGS = sitePaths.LANGUAGES;

const CATEGORY_SLUGS = [
  "korea",
  "person",
  "anime-manga",
  "game",
  "sports",
  "music",
  "movie-drama",
  "food",
  "animals-plants",
  "travel",
  "brands",
  "etc",
];

const QUIZ_CATEGORY_SLUGS = contentCategories.QUIZ_CATEGORIES;
const TOP_NINE_CATEGORY_SLUGS = Object.keys(topNineCategoryLabels[sitePaths.DEFAULT_LANGUAGE])
  .filter(category => category !== "all");

const TIER_CATEGORY_SLUGS = [
  "game",
  "entertainment",
  "animation",
  "food",
  "sports",
  "other",
];

// ======================================================
// Supabase
// ======================================================

let supabase;
function getSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error("Sitemap requires SUPABASE_URL and a public/anon key in the existing environment.");
  if (!supabase) supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);
  return supabase;
}

// ======================================================
// XML escape
// ======================================================

function escapeXml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ======================================================
// 날짜 변환
// ======================================================

function formatDate(dateValue) {
  if (!dateValue) {
    return "";
  }

  try {
    return new Date(dateValue)
      .toISOString()
      .split("T")[0];
  } catch {
    return "";
  }
}

// ======================================================
// sitemap URL entry
// ======================================================

function makeUrlEntry({
  loc,
  lastmod,
  changefreq = "weekly",
  priority = "0.7",
}) {
  return `
  <url>
    <loc>${escapeXml(loc)}</loc>
    ${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ""}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

// ======================================================
// DB 전체 페이지 순회
// ======================================================

const DB_PAGE_SIZE = 1000;

async function fetchAllRows({ table, select, applyFilters, label, orderColumns=['created_at','id'] }) {
  const allRows = [];
  let from = 0;

  while (true) {
    let query = getSupabase()
      .from(table)
      .select(select);
    for(const column of orderColumns)query=query.order(column,{ascending:true});
    query=query.range(from, from + DB_PAGE_SIZE - 1);

    if (typeof applyFilters === "function") {
      query = applyFilters(query);
    }

    const { data, error } = await query;

    if (error) {
      console.error(`❌ ${label} 조회 실패:`, error);
      throw error;
    }

    const rows = Array.isArray(data) ? data : [];
    allRows.push(...rows);

    if (rows.length < DB_PAGE_SIZE) {
      break;
    }

    from += DB_PAGE_SIZE;
  }

  console.log(`✅ ${label} ${allRows.length}개 조회 완료`);
  return allRows;
}

// ======================================================
// 월드컵 데이터 가져오기
// ======================================================

async function fetchWorldcups() {
  console.log("🔎 Supabase worldcups 전체 조회 중...");

  return fetchAllRows({
    table: "worldcups",
    select: "id", orderColumns: ["id"],
    applyFilters: (query) => query.is("deleted_at", null),
    label: "활성 월드컵",
  });
}

// ======================================================
// 블로그 데이터 가져오기
// ======================================================

async function fetchBlogPosts() {
  console.log("🔎 Supabase blog_posts 전체 조회 중...");

  return fetchAllRows({
    table: "blog_posts",
    select: "id, language, slug, created_at",
    label: "블로그 글",
  });
}

// ======================================================
// 언어별 sitemap 생성
// ======================================================

export function generateLanguageSitemap(lang, worldcups) {
  // Do not advertise the build date as a content modification date.
  const today = "";

  let xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n`;

  xml +=
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  // 홈
  xml += makeUrlEntry({
    loc: BASE_URL + sitePaths.siteHome(lang),
    lastmod: today,
    changefreq: "daily",
    priority: "1.0",
  });

  // Keep the main page and every numbered list reachable, with one indexable
  // order. User-selected sorting must not duplicate the sitemap.
  xml += makeUrlEntry({
    loc: BASE_URL + sitePaths.worldcupHome(lang),
    changefreq: "daily", priority: "0.9"
  });
  const total = worldcups.filter(cup => cup?.id).length;
  const pageCount = Math.ceil(total / directory.PAGE_SIZE);
  for (let page = 1; page <= pageCount; page++) {
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/${directory.directorySlug(page)}`,
      changefreq: "daily", priority: page === 1 ? "0.9" : "0.6"
    });
  }

  for (const slug of ["privacy-policy", "terms-of-service"]) {
    xml += makeUrlEntry({ loc: `${BASE_URL}/${lang}/${slug}`, changefreq: "yearly", priority: "0.5" });
  }
  xml += makeUrlEntry({ loc: `${BASE_URL}/${lang}/community`, changefreq: "daily", priority: "0.5" });
  xml += makeUrlEntry({ loc: `${BASE_URL}/${lang}/notices`, changefreq: "weekly", priority: "0.5" });

  // Random Pick: stable public tool URLs; operator templates use the tool canonical.
  for (const mode of ["", "wheel", "lotto", "pinball", "ladder", "boxes", "cards", "order", "dice", "teams"]) {
    xml += makeUrlEntry({loc: `${BASE_URL}/${lang}/random-pick${mode ? "/" + mode : ""}`, changefreq: "monthly", priority: "0.7"});
    if (!mode) for (const topic of ["delivery-food", "snacks", "dessert", "movies", "anime", "countries", "lotto645", "lol-champions", "travel-korea", "travel-global"]) xml += makeUrlEntry({loc: `${BASE_URL}/${lang}/random-pick/${topic}`,changefreq:"weekly",priority:"0.7"});
  }

  xml += makeUrlEntry({ loc: `${BASE_URL}/${lang}/mytop9`, changefreq: "weekly", priority: "0.7" });

  // Public boards, playable quizzes, tier results and both template types
  // are published by the live sitemaps referenced in generateSitemapIndex.

  // 티어표 목록
  xml += makeUrlEntry({
    loc: `${BASE_URL}/${lang}/tier-list`,
    lastmod: today,
    changefreq: "daily",
    priority: "0.9",
  });

  // The live quiz sitemap includes the localized quiz hubs as well as details.

  for (const category of TOP_NINE_CATEGORY_SLUGS) {
    xml += makeUrlEntry({loc: `${BASE_URL}/${lang}/mytop9?category=${category}`, changefreq: "daily", priority: "0.82"});
  }

  for (const categorySlug of QUIZ_CATEGORY_SLUGS) {
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/quiz?category=${categorySlug}`,
      lastmod: today,
      changefreq: "daily",
      priority: "0.82",
    });
  }

  for (const categorySlug of TIER_CATEGORY_SLUGS) {
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/tier-list?category=${categorySlug}`,
      lastmod: today,
      changefreq: "daily",
      priority: "0.82",
    });
  }

  for (const categorySlug of [...CATEGORY_SLUGS, ...categorySeo.COLLECTION_SLUGS]) {
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/category/${categorySlug}`,
      lastmod: today,
      changefreq: "daily",
      priority: "0.85",
    });
  }

  // The live worldcup sitemap owns /select-round. Keep the distinct
  // cumulative result pages here, using their canonical paths.
  for (const cup of worldcups) {
    if (!cup?.id) continue;
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/result/${cup.id}`,
      changefreq: "weekly", priority: "0.6",
    });
  }

  xml += `\n</urlset>\n`;

  return xml;
}

// ======================================================
// 블로그 sitemap 생성
// ======================================================

export function generateBlogSitemap(blogPosts = []) {
  let xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n`;

  xml +=
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  for (const lang of LANGS) {
    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/blog`,
      changefreq: "daily",
      priority: "0.8",
    });
  }

  for (const post of blogPosts) {
    const lang =
      String(post?.language || "")
        .toLowerCase()
        .split("-")[0];
    const slug = String(post?.slug || "").trim();

    if (!LANGS.includes(lang) || !slug) {
      continue;
    }

    xml += makeUrlEntry({
      loc: `${BASE_URL}/${lang}/blog/${encodeURIComponent(slug)}`,
      lastmod: formatDate(post.created_at),
      changefreq: "weekly",
      priority: "0.7",
    });
  }

  xml += `\n</urlset>\n`;

  return xml;
}

// ======================================================
// sitemap index 생성
// ======================================================

export function generateSitemapIndex() {
  let xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n`;

  xml +=
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

  for (const lang of [sitePaths.DEFAULT_LANGUAGE, ...LANGS.filter(code => code !== sitePaths.DEFAULT_LANGUAGE)]) {
    xml += `
  <sitemap>
    <loc>${BASE_URL}/sitemaps/sitemap-${lang}-v2.xml</loc>
  </sitemap>`;
  }

  xml += `
  <sitemap>
    <loc>${BASE_URL}/sitemap-quizzes.xml</loc>
  </sitemap>`;

  xml += `
  <sitemap>
    <loc>${BASE_URL}/sitemap-worldcups.xml</loc>
  </sitemap>`;

  for (const sitemap of ['sitemap-tier-templates.xml', 'sitemap-tier-lists.xml', 'sitemap-top-nine.xml', 'sitemap-top-nine-templates.xml']) {
    xml += `
  <sitemap>
    <loc>${BASE_URL}/${sitemap}</loc>
  </sitemap>`;
  }

  // 네이버/검색엔진이 안정적으로 읽을 수 있도록 정적 블로그 sitemap을 광고한다.
  xml += `
  <sitemap>
    <loc>${BASE_URL}/sitemaps/sitemap-blog.xml</loc>
  </sitemap>`;

  xml += `\n</sitemapindex>\n`;

  return xml;
}

// ======================================================
// 실행
// ======================================================

async function generateSitemaps() {
  try {
    console.log("");
    console.log(
      "🚀 OnePickGame sitemap 생성 시작"
    );

    const sitemapDir =
      path.resolve(
        "public",
        "sitemaps"
      );

    if (!fs.existsSync(sitemapDir)) {
      fs.mkdirSync(
        sitemapDir,
        {
          recursive: true,
        }
      );
    }

    // DB 월드컵 조회
    const worldcups =
      await fetchWorldcups();

    const blogPosts =
      await fetchBlogPosts();

    // 언어별 sitemap 생성
    for (const lang of LANGS) {
      const xml = generateLanguageSitemap(lang, worldcups);

      const filePath =
        path.join(
          sitemapDir,
          `sitemap-${lang}-v2.xml`
        );

      const tempPath = `${filePath}.tmp`;

      fs.writeFileSync(
        tempPath,
        xml,
        "utf8"
      );

      fs.renameSync(tempPath, filePath);

      console.log(
        `✅ ${lang} 목록 및 월드컵 결과 ${worldcups.length}개 → ${filePath}`
      );
    }

    const blogSitemapXml =
      generateBlogSitemap(blogPosts);

    const blogSitemapPath =
      path.join(
        sitemapDir,
        "sitemap-blog.xml"
      );

    fs.writeFileSync(
      `${blogSitemapPath}.tmp`,
      blogSitemapXml,
      "utf8"
    );

    fs.renameSync(
      `${blogSitemapPath}.tmp`,
      blogSitemapPath
    );

    console.log(
      `✅ 블로그 sitemap: ${blogPosts.length}개 글 → ${blogSitemapPath}`
    );

    // sitemap index 생성
    const indexXml =
      generateSitemapIndex();

    const indexPath =
      path.resolve(
        "public",
        "sitemap_index-v2.xml"
      );

    const tempIndexPath = `${indexPath}.tmp`;

    fs.writeFileSync(
      tempIndexPath,
      indexXml,
      "utf8"
    );

    fs.renameSync(tempIndexPath, indexPath);

    // Keep old Search Console submissions in sync with the advertised index.
    const compatibilityPath = path.resolve("public", "sitemap.xml");
    fs.writeFileSync(`${compatibilityPath}.tmp`, indexXml, "utf8");
    fs.renameSync(`${compatibilityPath}.tmp`, compatibilityPath);

    console.log("");
    console.log(
      "✅ sitemap index 생성 완료:"
    );

    console.log(indexPath);

    console.log("");
    console.log(`✅ ${LANGS.length}개 언어별 목록 및 결과, 공개 콘텐츠별 실시간 사이트맵 연결 완료`);
    console.log("");
  } catch (error) {
    console.error("");
    console.error(
      "❌ Sitemap 생성 실패:"
    );

    console.error(error);

    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generateSitemaps();
}
export { generateSitemaps };


