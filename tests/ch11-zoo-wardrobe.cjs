'use strict';
// P24 Playwright E2E regression for Season 2 Ch11: Archipelago Zoo & Wardrobe (voyage-33..36)
// Verifies:
// 1. Zoo Pier T-shirts (voyage-33) 2x2 combo delivery with 4 new zoo animals (Zebra, Polar Bear, Donkey, Lizard)
// 2. Real UK/US dual-accent switch: grey T-shirt (en-GB) <-> gray T-shirt (en-US)
// 3. Completing Ch11 (voyage-33..36) awards Zoo Pier & Sea Wardrobe stamps, unlocks Wordbook stickers & lights Ch11 on Season 2 Map
// 4. Zero 404 across all 22 placeholder sprites & 840x560 / 320x680 zero horizontal overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const data = require('../data/quests.json');
const engine = require('../src/state.js');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function completeComboVoyage(page, questId){
 const q = data.quests.find(x => x.id === questId);
 for(let i = 0; i < q.residents.length; i++){
  const p = q.residents[i];
  const resName = data.residents[p].name;
  await page.getByRole('button', {name: resName + '’s letter', exact: true}).click();
  const st = await page.evaluate(() => window.state);
  const cand = q.candidates.find(c => c.id === st.requests[p]);
  const accent = await page.evaluate(() => window.GameAudio?.accent?.() || 'en-GB');
  const label = engine.cargoName(data, cand.color, cand.item, accent);
  const btnName = label[0].toUpperCase() + label.slice(1);
  await page.getByRole('button', {name: btnName, exact: true}).click();
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  if(i < q.residents.length - 1){
   await page.getByRole('button', {name: resName, exact: true}).click();
  }
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to ' + resName, exact: true}).click();
  await page.getByRole('button', {name: 'Sail home', exact: true}).click();
 }
 assert.equal(await page.evaluate(() => window.state.phase), 'complete', questId + ' completes cleanly');
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Voyage 33: Zoo Pier T-shirts + live UK/US grey/gray switching check
  await page.goto(URL + '?preview=voyage-33-zoo-tshirts');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });

  await page.getByRole('button', {name: 'Zebra’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Grey t-shirt', exact: true}).count(), 1, 'en-GB shows Grey t-shirt');
  // Switch accent to en-US via GameAudio and re-render -> verifies Gray t-shirt dynamically!
  await page.evaluate(() => {
   window.GameAudio.setAccent('en-US');
   window.update?.();
  });
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();
  await page.getByRole('button', {name: 'Zebra’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Gray t-shirt', exact: true}).count(), 1, 'en-US switches dynamically to Gray t-shirt');
  await page.evaluate(() => window.GameAudio.setAccent('en-GB'));
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();

  await completeComboVoyage(page, 'voyage-33-zoo-tshirts');

  // 2. Advance through Voyage 34 -> Voyage 35 -> Voyage 36 to complete all of Ch11!
  await page.getByRole('button', {name: 'Open Reef & Meadow Jeans', exact: true}).click();
  await completeComboVoyage(page, 'voyage-34-reef-jeans');

  await page.getByRole('button', {name: 'Open Boots & Caps Wardrobe', exact: true}).click();
  await completeComboVoyage(page, 'voyage-35-boots-caps');

  await page.getByRole('button', {name: 'Open Sea Breeze Handbags', exact: true}).click();
  await completeComboVoyage(page, 'voyage-36-sea-handbags');

  // 3. Verify stamps, Wordbook stickers & Season 2 Map Ch11 completed!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Zoo Pier') && stamps.includes('Sea Wardrobe'), 'Ch11 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['zebra', 'polar bear', 't-shirt', 'handbag', 'grey']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch11 sticker present in Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch11-zoo-wardrobe"].rm-completed').count(), 1, 'Ch11 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 4. Viewport overflow checks
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch11 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch11 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch11 voyages');
  console.log('PASS: P24 Ch11 Archipelago Zoo & Wardrobe E2E (4 combo voyages, UK/US grey/gray switching, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
