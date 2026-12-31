'use strict';
// P34 Playwright E2E regression for Season 2 Ch14: Island Transit Hub (voyage-45..48)
// Verifies:
// 1. All 4 combo_delivery voyages playable end-to-end with zero 404 across all 20 transit sprites
// 2. Real UK/US dual-accent switch: lorry (en-GB) <-> truck (en-US) AND shop (en-GB) <-> store (en-US)
// 3. Completing Ch14 awards Island Roads & Island Transit Hub stamps, unlocks Wordbook stickers & lights Ch14 on Season 2 Map
// 4. 840x560 OPPO Pad Mini & 320x680 narrow screen zero horizontal overflow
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
  // 1. Voyage 45: Cars, Bikes & Island Roads
  await page.goto(URL + '?preview=voyage-45-roads-and-bikes');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });
  await completeComboVoyage(page, 'voyage-45-roads-and-bikes');

  // 2. Voyage 46: Planes & Harbour Ships
  await page.getByRole('button', {name: 'Open Planes & Harbour Ships', exact: true}).click();
  await completeComboVoyage(page, 'voyage-46-sky-and-harbour');

  // 3. Voyage 47: Lorries & Helipads + live UK/US lorry <-> truck switch
  await page.getByRole('button', {name: 'Open Lorries & Helipads', exact: true}).click();
  await page.getByRole('button', {name: 'Donkey’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Blue lorry', exact: true}).count(), 1, 'en-GB shows Blue lorry');
  await page.evaluate(() => { window.GameAudio.setAccent('en-US'); window.update?.(); });
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();
  await page.getByRole('button', {name: 'Donkey’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Blue truck', exact: true}).count(), 1, 'en-US switches dynamically to Blue truck');
  await page.evaluate(() => window.GameAudio.setAccent('en-GB'));
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();
  await completeComboVoyage(page, 'voyage-47-lorries-and-helipads');

  // 4. Voyage 48: Harbour Bookshop & Street + live UK/US shop <-> store switch
  await page.getByRole('button', {name: 'Open Harbour Bookshop & Street', exact: true}).click();
  await page.getByRole('button', {name: 'Duck’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Red shop', exact: true}).count(), 1, 'en-GB shows Red shop');
  await page.evaluate(() => { window.GameAudio.setAccent('en-US'); window.update?.(); });
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();
  await page.getByRole('button', {name: 'Duck’s letter', exact: true}).click();
  assert.equal(await page.getByRole('button', {name: 'Red store', exact: true}).count(), 1, 'en-US switches dynamically to Red store');
  await page.evaluate(() => window.GameAudio.setAccent('en-GB'));
  await page.getByRole('button', {name: 'Open mailbag', exact: true}).click();
  await completeComboVoyage(page, 'voyage-48-harbour-bookshop');

  // 5. Verify stamps, Wordbook stickers & Season 2 Map Ch14 completed!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Island Roads') && stamps.includes('Island Transit Hub'), 'Ch14 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['car', 'bike', 'plane', 'lorry', 'bookshop']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch14 sticker present in Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch14-transit-hub"].rm-completed').count(), 1, 'Ch14 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport overflow checks (OPPO Pad Mini 840x560 & narrow 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch14 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch14 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch14 voyages: ' + errors.join('; '));
  console.log('PASS: P34 Ch14 Island Transit Hub E2E (4 combo voyages, UK/US lorry/truck & shop/store, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
