'use strict';
// P23 Playwright E2E regression for Season 2 Ch10: Riverside Cottage Tidy-Up (voyage-29..32)
// Verifies:
// 1. Living Room / Kitchen / Hall preposition search (behind / in front of / between) with dynamic room SVGs
// 2. Clean / Dirty / Open / Closed / New / Old / Sleeping state-contrast search with targeted state retry hint
// 3. Zero 404 across all 20 home placeholder sprites, stamps awarded, Wordbook stickers unlocked
// 4. Season 2 Map lights Ch10 completed & 840x560 / 320x680 zero overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function pickAndConfirm(page, spotId){
 await page.locator('.cottage-spot[data-spot="' + spotId + '"]').click();
 await page.locator('.proto-actions .action.primary').click();
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Voyage 29: Living Room & Kitchen (behind / in front of / between)
  await page.goto(URL + '?preview=voyage-29-living-kitchen');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .room-living_room');

  await pickAndConfirm(page, 'behind-sofa');
  await page.waitForSelector('.room-kitchen');
  await pickAndConfirm(page, 'in-front-of-cupboard');
  await page.waitForSelector('.room-hall');
  await pickAndConfirm(page, 'between-sofa-armchair');
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 2. Voyage 30: Bedroom, Bath & Garden
  await page.getByRole('button', {name: 'Open Bedroom, Bath & Garden', exact: true}).click();
  await page.waitForSelector('.room-bedroom');
  await pickAndConfirm(page, 'on-rug');
  await page.waitForSelector('.room-bathroom');
  await pickAndConfirm(page, 'next-to-bath');
  await page.waitForSelector('.room-garden');
  await pickAndConfirm(page, 'behind-door');
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 3. Voyage 31: Clean, Open & New Tidy-Up (test wrong state -> gentle state hint -> correct!)
  await page.getByRole('button', {name: 'Open Clean, Open & New Tidy-Up', exact: true}).click();
  await page.waitForSelector('.room-bathroom');
  await pickAndConfirm(page, 'slot-tr'); // dirty mirror (wrong state)
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('状态'), 'Wrong item state shows targeted state hint');
  await pickAndConfirm(page, 'slot-tl'); // clean mirror
  await page.waitForSelector('.room-bedroom');
  await pickAndConfirm(page, 'slot-tr'); // open window
  await page.waitForSelector('.room-dining_room');
  await pickAndConfirm(page, 'slot-bl'); // new painting
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 4. Voyage 32: Cozy Night at Home (dirty rug, closed cupboard, sleeping cat)
  await page.getByRole('button', {name: 'Open Cozy Night at Home', exact: true}).click();
  await page.waitForSelector('.room-living_room');
  await pickAndConfirm(page, 'slot-tl'); // dirty rug
  await page.waitForSelector('.room-kitchen');
  await pickAndConfirm(page, 'slot-br'); // closed cupboard
  await page.waitForSelector('.room-cottage_night');
  await pickAndConfirm(page, 'slot-bl'); // sleeping cat
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 5. Verify Journal stamps, Wordbook stickers & Season 2 Map Ch10 completed
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Cozy Hall') && stamps.includes('Tidy Cottage'), 'Ch10 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['cat', 'mirror', 'window', 'rug']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch10 home sticker present: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch10-cottage-tidy"].rm-completed').count(), 1, 'Ch10 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport overflow checks
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch10 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch10 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch10 voyages');
  console.log('PASS: P23 Ch10 Riverside Cottage Tidy-Up E2E (4 voyages, 8 rooms, behind/between/in front of, item states, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
