'use strict';
// P21 Playwright E2E regression:
// 1. River Map dual-season switcher (Season 1 Moonlight River <-> Season 2 Starlight Archipelago Ch9-16)
// 2. Child progressive Wordbook (Ch1 fresh shows only Ch1 tiles, zero 404, no 482-tile overwhelm)
// 3. Parent Panel full 482-word L1/L2/L3 overview, collapsible 482 inspector & Season 2 parent unlock toggle
// 4. Multi-viewport layout check (1280x800, 840x560 OPPO Pad Mini 3:2, 320x680 narrow mobile)
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function openParentPanel(page){
 await page.locator('#adult').click();
 const input = page.locator('#dialogBody input[type="number"]');
 if(await input.count()){
  await input.fill('42');
  await page.getByRole('button', {name: '进入', exact: true}).click();
 }
 await page.locator('.parent-vocab-482').waitFor();
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  await page.goto(URL);
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.locator('#choices .action.letter').first().waitFor();

  // 1. River Map dual-season switcher
  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab').count(), 2, 'River Map shows 2 season tabs');
  assert.equal(await page.locator('.rm-chapter').count(), 8, 'Season 1 shows 8 chapters');
  assert.equal(await page.locator('.rm-season-tab[data-season="1"]').getAttribute('aria-selected'), 'true');

  await page.locator('.rm-season-tab[data-season="2"]').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter').count(), 8, 'Season 2 shows Ch9-Ch16 (8 chapters)');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch9-farm-kitchen"]').count(), 1);
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch16-starlight-carnival"]').count(), 1);
  assert.ok((await page.locator('.rm-detail').innerText()).includes('森林农贸厨房'));

  await page.locator('.rm-chapter[data-chapter="ch15-town-families"]').click();
  assert.ok((await page.locator('.rm-detail').innerText()).includes('小镇家庭与 19 位邮友'));
  await page.locator('.rm-chapter[data-chapter="ch16-starlight-carnival"]').click();
  assert.ok((await page.locator('.rm-plan-meta').innerText()).includes('55 词'));

  await page.locator('.rm-season-tab[data-season="1"]').click();
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch1-river-lights"]').count(), 1);
  await page.locator('dialog .close').click();

  // 2. Child Wordbook progressive disclosure on fresh Ch1 save
  await page.locator('#journal').click();
  await page.locator('.journal-tab[data-tab="words"]').click();
  const childCards = await page.locator('.wb-card').count();
  assert.ok(childCards >= 6 && childCards <= 15, 'Fresh Ch1 child wordbook shows only unlocked Ch1 cards: ' + childCards);
  assert.ok((await page.locator('.wb-upcoming').innerText()).includes('星光群岛'));
  await page.locator('dialog .close').click();

  // 3. Parent Panel full 482-word L1/L2/L3 progress + collapsible drawer + Season 2 unlock toggle
  await openParentPanel(page);
  const summaryText = await page.locator('.pv482-summary').innerText();
  assert.ok(summaryText.includes('总词表 482 词'), 'Parent panel displays full 482 total: ' + summaryText);
  assert.equal(await page.locator('.pv482-tier-row').count(), 3, 'L1/L2/L3 tier rows rendered');
  assert.equal(await page.locator('.pv482-theme-chip').count(), 9, 'All 9 themes summarized for parent');

  await page.locator('.pv482-toggle-btn').click();
  await page.locator('.pv482-word').first().waitFor();
  assert.equal(await page.locator('.pv482-word').count(), 482, 'Parent drawer renders all 482 Starters words');
  await page.locator('.pv482-chip[data-tier-filter="L2"]').click();
  const l2Count = await page.locator('.pv482-word').count();
  assert.equal(l2Count, 99, 'Parent drawer L2 filter shows exact 99 L2 words');
  await page.locator('.pv482-chip[data-tier-filter="L3"]').click();
  assert.equal(await page.locator('.pv482-word').count(), 39, 'Parent drawer L3 filter shows exact 39 L3 words');

  // Toggle Season 2 unlock in Parent Panel and verify persistence
  const s2Cb = page.locator('.parent-season2-row input[type="checkbox"]');
  assert.equal(await s2Cb.isChecked(), false);
  await s2Cb.click();
  assert.equal(await page.evaluate(() => window.state.season2Unlocked), true, 'Parent toggle persists state.season2Unlocked');
  await page.locator('dialog .close').click();

  // 4. OPPO Pad Mini 8.8" 3:2 (840x560) & Narrow Mobile (320x680) zero-overflow checks on Season 2 Map
  await page.setViewportSize({width: 840, height: 560});
  await page.locator('#riverMap').click();
  await page.locator('.rm-season-tab[data-season="2"]').click();
  const padCheck = await page.evaluate(() => {
   const dlg = document.querySelector('dialog');
   const dr = dlg.getBoundingClientRect();
   const det = document.querySelector('.rm-detail').getBoundingClientRect();
   return {
    scrollW: dlg.scrollWidth,
    clientW: dlg.clientWidth,
    detailVisible: det.top < dr.bottom - 20
   };
  });
  assert.ok(padCheck.scrollW <= padCheck.clientW + 2, 'Season 2 River Map fits 840x560 horizontally');
  assert.equal(padCheck.detailVisible, true, 'Season 2 detail card visible without scrolling at 840x560');
  await page.locator('dialog .close').click();

  await page.setViewportSize({width: 320, height: 680});
  await page.locator('#riverMap').click();
  await page.locator('.rm-season-tab[data-season="2"]').click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Season 2 Map fits 320px width');
  await page.locator('dialog .close').click();

  assert.deepEqual(errors, [], 'Zero page or 404 errors');
  console.log('PASS: Season 2 foundation E2E (dual-season River Map, progressive Wordbook, Parent 482 L1/L2/L3 inspector & 840x560/320px layouts)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
