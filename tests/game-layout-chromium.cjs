'use strict';
// Standalone after building the app, with Playwright and Chromium installed.
// CHROMIUM_PATH is optional. All requests, including ads, are intercepted locally.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const build = path.resolve(process.argv[2] || 'build');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const origin = 'https://www.onepickgame.com';
const id = '11111111-aaaa-4444-bbbb-111111111111';
const title = '가장 좋아하는 제철 음식 이상형 월드컵';
const data = Array.from({length: 32}, (_, i) => ({
  id: String(i + 1), name: 'Fruit ' + (i + 1), image: origin + '/sample.jpg?n=' + i
}));
data[3].name = 'A long candidate name with an unbroken identifier ' + '라운드선택'.repeat(24);
const cup = {id, title, original_language: 'ko', category: 'food', data, is_tier_preset: true};
const cards = data.slice(0, 24).map((item, i) => ({
  id: id.slice(0, -2) + String(i + 1).padStart(2, '0'), title, thumbnail: item.image, featured: i < 8
}));
const quiz = {id, title, original_language: 'ko', question_count: 16, play_count: 20,
  category: 'knowledge', description: 'Which fruit is this?', is_published: true};
const headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS, HEAD'};

async function respond(route, winners) {
  const req = route.request();
  const {pathname, searchParams} = new URL(req.url());
  if (req.isNavigationRequest() && req.resourceType() === 'document' && req.frame() === req.frame().page().mainFrame()) {
    return route.fulfill({contentType: 'text/html', body: html});
  }
  if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers});
  if (pathname === '/sample.jpg') {
    return route.fulfill({contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480"></svg>'});
  }
  const file = path.resolve(build, '.' + pathname);
  if (file.startsWith(build + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return route.fulfill({path: file, headers});
  }
  if (['script', 'stylesheet', 'image', 'font', 'document'].includes(req.resourceType())) {
    return route.fulfill({status: 204, headers});
  }
  let json = [];
  const single = req.headers().accept?.includes('pgrst.object');
  if (pathname.endsWith('/worldcups') && searchParams.get('id') === 'eq.' + id) json = single ? cup : [cup];
  if (pathname.endsWith('/get_winner_stats')) {
    json = data.slice(0, winners).map((item, i) => ({candidate_id: item.id, win_count: 32 - i}));
  }
  if (pathname === '/api/template-directory') {
    json = {...Object.fromEntries(searchParams), page: 1, templates: cards, highlights: cards.slice(0, 8)};
  }
  if (pathname.endsWith('/worldcup_tier_preset_cards')) json = [{id}];
  if (pathname.endsWith('/top_nine_templates')) json = [{enabled: true}];
  if (pathname.endsWith('/quizzes')) {
    json = searchParams.has('id') ? quiz : cards.map(card => ({...quiz, id: card.id}));
  }
  if (pathname.endsWith('/opg_quiz_outline_v1')) {
    json = {rows: data.slice(0,16).map(item => [item.id, 'multiple_choice', null, null, false, null, false, 0]),
      prompts: [['Name the fruit', {}]]};
  }
  if (pathname === '/api/content-discovery') json = {links: []};
  if (pathname === '/api/quiz-home-charts') json = {popular: [], last24h: [], rising: []};
  if (/\/(worldcups|get_winner_stats|template-directory|quizzes)$/.test(pathname)) {
    await new Promise(resolve => setTimeout(resolve, pathname.endsWith('/get_winner_stats') ? 1200 : 600));
  }
  return route.fulfill({json, headers});
}

async function check(browser, width, slug, ready, winners = 3) {
  const mobile = width < 768;
  const page = await browser.newPage({viewport: {width, height: mobile ? 844 : 912},
    locale: 'ko', isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block'});
  page.setDefaultTimeout(8000);
  const errors = [];
  const name = width + ' ' + slug.split('/')[0] + ' ' + ready + ' (' + winners + ')';
  page.on('pageerror', err => errors.push(err.message));
  try {
    await page.route('**/*', route => respond(route, winners));
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.shifts.push(entry.value);
        }
      }).observe({type: 'layout-shift', buffered: true});
    });
    await page.goto(origin + '/ko/' + slug, {waitUntil: 'domcontentloaded'});
    if (slug.startsWith('select-round/')) {
      await page.locator('.worldcup-round-start').waitFor();
      await page.locator('.worldcup-selection-thumbnail').evaluate(el => el.scrollIntoView());
    }
    await page.locator(ready).first().waitFor();
    if (slug.startsWith('tier-list/create/') || slug.startsWith('quiz/')) {
      await page.waitForFunction(() => !document.querySelector('.route-data-pending, .op-round')
        && document.querySelector('.main-content-box h1')?.innerText.includes('제철'));
    }
    if (slug.startsWith('select-round/')) {
      assert.equal(await page.locator('.round-leaders li strong').count(), winners);
    }
    if (slug === 'quiz') {
      const row = page.locator('.quiz-category-row').nth(1);
      await row.evaluate(el => el.scrollIntoView());
      await row.locator('a.quiz-category-card').first().waitFor();
      assert.equal(await page.locator('ins.listing-ad').count(), 0);
    }
    await page.waitForTimeout(300);
    assert.deepEqual(errors, [], name);
    assert.equal(await page.locator('.route-data-pending, .round-summary-loading').count(), 0, name);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name);
    // Counting all non-input shifts is a stricter bound than the largest CLS window.
    const sum = await page.evaluate(() => window.shifts.reduce((acc, value) => acc + value, 0));
    assert.ok(sum < 0.1, name + ' layout shift ' + sum);
    if (slug.startsWith('select-round/')) {
      const labels = page.locator('.round-candidate-name');
      const long = labels.nth(3);
      assert.equal(await labels.count(), 20);
      assert.equal(await long.textContent(), data[3].name);
      assert.equal(await long.evaluate(el => {
        const style = getComputedStyle(el);
        return style.whiteSpace === 'nowrap' && style.textOverflow === 'ellipsis' &&
          el.scrollWidth > el.clientWidth;
      }), true);
      const rowHeight = await labels.first().evaluate(el => el.offsetHeight);
      assert.equal(await long.evaluate(el => el.offsetHeight), rowHeight);
      if (mobile) await long.tap();
      else await long.hover();
      assert.equal(await long.getAttribute('aria-expanded'), 'true');
      assert.ok(await long.evaluate(el => el.offsetHeight > 0 && el.scrollWidth <= el.clientWidth &&
        el.offsetHeight > el.closest('ul').firstElementChild.offsetHeight));
      if (mobile) await long.tap();
      else await page.mouse.move(1, 1);
      assert.equal(await long.getAttribute('aria-expanded'), 'false');
      await page.locator('.round-candidates > button').click();
      assert.deepEqual(await labels.allTextContents(), data.map(item => item.name));
    }
    if (slug.startsWith('select-round/') && winners) {
      // The manual listing ad only appears after an internal navigation.
      await page.evaluate(() => {
        history.pushState(null, '', '/ko/quiz');
        dispatchEvent(new PopStateEvent('popstate'));
      });
      const ad = page.locator('ins.listing-ad');
      await ad.waitFor();
      assert.equal(await ad.count(), 1);
      assert.equal(await ad.getAttribute('data-ad-format'), 'horizontal');
      assert.equal(await ad.evaluate(el => el.offsetHeight), mobile ? 100 : 90);
      const position = await ad.evaluate(el =>
        [...document.querySelectorAll('.quiz-category-row, ins.listing-ad')].indexOf(el));
      assert.equal(position, mobile ? 2 : 0);
      if (mobile) {
        assert.equal(await page.locator('.onepick-affiliate-slot').count(), 0);
      }
    }
    console.log('PASS', name, sum.toFixed(4));
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    for (const width of [390, 1366]) {
      for (const args of [
        ['select-round/' + id, '.round-candidates', 3],
        ['select-round/' + id, '.round-candidates', 0],
        ['mytop9', '.opg-track a.opg-card'],
        ['mytop9/templates/' + id, 'main.top-nine h1'],
        ['tier-list', '.opg-track a.opg-card'],
        ['tier-list/create/' + id, '.main-content-box h1'],
        ['quiz', '.quiz-category-row a.quiz-category-card'],
        ['quiz/' + id, '.main-content-box h1']
      ]) await check(browser, width, ...args);
    }
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
