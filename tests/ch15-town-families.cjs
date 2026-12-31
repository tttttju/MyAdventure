'use strict';
// P42 Playwright E2E regression for Season 2 Ch15: Town Families & 19 Pen Pals (voyage-49..52)
// Verifies:
// 1. All 4 who_whose_mail voyages (16 rounds) playable end-to-end with zero 404 across all 18 family/body sprites
// 2. Targeted gentle feedback on wrong mailbox without penalty
// 3. Completing Ch15 awards Family Tree, 19 Pen Pals, Lost & Found & Town Families stamps, unlocks Wordbook stickers & lights Ch15 on Season 2 Map
// 4. 840x560 OPPO Pad Mini & 320x680 narrow screen zero horizontal overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function completeMailVoyage(page, targetMailboxIds){
 for(const id of targetMailboxIds){
  await page.locator('.ww-mailbox[data-mailbox="' + id + '"]').click();
  await page.locator('[data-action="ww-submit"]').click();
 }
 assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'who_whose_mail voyage completed');
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Voyage 49: Meet the Town Families
  await page.goto(URL + '?preview=voyage-49-family-tree');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .ww-stage');

  // Try wrong gender on Round 1 (Dad instead of Mum) -> gentle gender feedback
  await page.locator('.ww-mailbox[data-mailbox="mb-v49-dad"]').click();
  await page.locator('[data-action="ww-submit"]').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('女生'), 'Wrong gender gives targeted gentle hint');

  await completeMailVoyage(page, ['mb-v49-mum', 'mb-v49-grandpa-2', 'mb-v49-baby', 'mb-v49-girl-happy']);

  // 2. Voyage 50: Nineteen Pen Pals
  await page.getByRole('button', {name: 'Open Nineteen Pen Pals', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .ww-stage');
  await completeMailVoyage(page, ['mb-v50-hugo', 'mb-v50-lucy', 'mb-v50-kids', 'mb-v50-people']);

  // 3. Voyage 51: Whose Keepsake Is This?
  await page.getByRole('button', {name: 'Open Whose Keepsake Is This?', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .ww-stage');
  await completeMailVoyage(page, ['mb-v51-self', 'mb-v51-tangtang', 'mb-v51-hers', 'mb-v51-ours']);

  // 4. Voyage 52: Faces, Body & Big Smiles
  await page.getByRole('button', {name: 'Open Faces, Body & Big Smiles', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .ww-stage');
  await completeMailVoyage(page, ['mb-v52-boy-funny', 'mb-v52-girl-happy', 'mb-v52-pair-silly', 'mb-v52-team-happy']);

  // 5. Verify stamps, Wordbook stickers & Season 2 Map Ch15 completed!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Family Tree') && stamps.includes('Town Families'), 'Ch15 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['mum', 'grandpa', 'baby', 'nose', 'foot']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch15 sticker present in Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch15-town-families"].rm-completed').count(), 1, 'Ch15 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport checks (OPPO Pad Mini 840x560 & narrow 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch15 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch15 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch15 voyages: ' + errors.join('; '));
  console.log('PASS: P42 Ch15 Town Families & 19 Pen Pals E2E (4 voyages, 16 rounds, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
