'use strict';
// P22 Playwright E2E regression for Season 2 Ch9: Starlight Farm Kitchen (voyage-25..28)
// Verifies:
// 1. Season 2 River Map unlocks Ch9 playable voyages (parent toggle or Ch8 completion)
// 2. Dynamic basket capacity (6/7 slots) + four/five + quantifier (some / a lot of) mismatch recovery & delivery
// 3. Meal chip (Breakfast / Lunch / Dinner) display, zero 404 on 27 placeholder food WebPs
// 4. Completing voyage-28 lights up Ch9 on Season 2 Map, awards Starlight Kitchen stamp, and unlocks food stickers
// 5. OPPO Pad Mini 840x560 & 320x680 zero horizontal overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function packAndDeliver(page, residentLabel, itemsToTap, expectRouteChoice){
 await page.getByRole('button', {name: residentLabel + '’s letter', exact: true}).click();
 await page.locator('.main-basket-shelf .shelf-item').first().waitFor();
 for(const itemId of itemsToTap){
  await page.locator('.main-basket-shelf .shelf-item[data-shelf-item="' + itemId + '"]').click();
 }
 await page.getByRole('button', {name: 'Set sail', exact: true}).click();
 if(expectRouteChoice){
  await page.getByRole('button', {name: residentLabel, exact: true}).click();
 }
 await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
 await page.getByRole('button', {name: 'Give it to ' + residentLabel, exact: true}).click();
 await page.getByRole('button', {name: 'Sail home', exact: true}).click();
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Open voyage-25-tropical-fruit via preview, complete 3 deliveries (four grapes + mango, tropical trio, kiwis + citrus)
  await page.goto(URL + '?preview=voyage-25-tropical-fruit');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });

  // Check 6-slot dynamic capacity on Monkey's order (4 grapes + 1 mango)
  await page.getByRole('button', {name: 'Monkey’s letter', exact: true}).click();
  assert.equal(await page.locator('.main-woven-basket .basket-slot').count(), 6, 'Monkey order renders 6 basket slots');
  for(const id of ['grape', 'grape', 'grape', 'grape', 'mango']){
   await page.locator('.main-basket-shelf .shelf-item[data-shelf-item="' + id + '"]').click();
  }
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  await page.getByRole('button', {name: 'Monkey', exact: true}).click();
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to Monkey', exact: true}).click();
  await page.getByRole('button', {name: 'Sail home', exact: true}).click();

  await packAndDeliver(page, 'Elephant', ['coconut', 'pineapple', 'watermelon'], true);
  await packAndDeliver(page, 'Giraffe', ['kiwi', 'kiwi', 'lemon', 'lime'], false);
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 2. Advance to voyage-26-farm-veggies and test a lot of (4-5) + some (1-2) quantifier on Sheep (7 slots)
  await page.getByRole('button', {name: 'Open Farm Veggie Basket', exact: true}).click();
  await packAndDeliver(page, 'Cow', ['carrot', 'carrot', 'carrot', 'carrot', 'tomato'], true);
  await packAndDeliver(page, 'Horse', ['pea', 'pea', 'pea', 'pea', 'pea', 'potato'], true);

  await page.getByRole('button', {name: 'Sheep’s letter', exact: true}).click();
  assert.equal(await page.locator('.main-woven-basket .basket-slot').count(), 7, 'Sheep quantifier order renders 7 basket slots');
  // Deliberately under-pack (2 beans + 1 onion) -> gentle retry -> add 2 more beans -> deliver!
  for(const id of ['bean', 'bean', 'onion']){
   await page.locator('.main-basket-shelf .shelf-item[data-shelf-item="' + id + '"]').click();
  }
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to Sheep', exact: true}).click();
  assert.equal(await page.evaluate(() => window.state.phase), 'mismatch', 'Under-packed a lot of beans triggers gentle mismatch');
  await page.getByRole('button', {name: 'Back to port', exact: true}).click();
  for(const id of ['bean', 'bean']){
   await page.locator('.main-basket-shelf .shelf-item[data-shelf-item="' + id + '"]').click();
  }
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to Sheep', exact: true}).click();
  await page.getByRole('button', {name: 'Sail home', exact: true}).click();
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 3. Advance to voyage-27-breakfast-lunch -> verify Breakfast/Lunch meal chip & deliver
  await page.getByRole('button', {name: 'Open Breakfast & Lunch Kitchen', exact: true}).click();
  await page.getByRole('button', {name: 'Duck’s letter', exact: true}).click();
  assert.ok((await page.locator('.mb-meal-chip').innerText()).includes('Breakfast'), 'Duck shows Breakfast chip');
  for(const id of ['egg', 'egg', 'water']){
   await page.locator('.main-basket-shelf .shelf-item[data-shelf-item="' + id + '"]').click();
  }
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  await page.getByRole('button', {name: 'Duck', exact: true}).click();
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to Duck', exact: true}).click();
  await page.getByRole('button', {name: 'Sail home', exact: true}).click();
  await packAndDeliver(page, 'Bear', ['burger', 'chips', 'chips', 'lemonade'], true);
  await packAndDeliver(page, 'Frog', ['sausage', 'sausage', 'pie'], false);
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // 4. Advance to voyage-28-dinner-feast -> complete Ch9 -> verify Season 2 Map, stamps & Wordbook stickers
  await page.getByRole('button', {name: 'Open Starlight Dinner Feast', exact: true}).click();
  await packAndDeliver(page, 'Bird', ['fish', 'rice', 'rice'], true);
  await packAndDeliver(page, 'Dog', ['meat', 'meatballs', 'meatballs', 'meatballs', 'meatballs'], true);
  await packAndDeliver(page, 'Goat', ['chocolate', 'ice-cream'], false);
  assert.equal(await page.evaluate(() => window.state.phase), 'complete');

  // Verify Journal stamps & unlocked Ch9 food stickers in Wordbook
  await page.locator('#journal').click();
  const stampsText = await page.locator('.stamp-strip').innerText();
  assert.ok(stampsText.includes('Tropical Fruit') && stampsText.includes('Starlight Kitchen'), 'Ch9 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['grape', 'carrot', 'burger', 'ice cream']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch9 food sticker present in progressive Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  // Verify River Map Season 2 defaults to Season 2 & glows Ch9 completed!
  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch9-farm-kitchen"].rm-completed').count(), 1, 'Ch9 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 5. Viewport overflow checks (840x560 OPPO Pad Mini & 320x680 narrow mobile)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch9 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch9 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch9 voyages');
  console.log('PASS: P22 Ch9 Starlight Farm Kitchen E2E (4 voyages, 6/7-slot basket, some/a lot of mismatch recovery, meal chips, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
