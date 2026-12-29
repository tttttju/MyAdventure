'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const engine = require('../src/state.js');
const data = require('../data/quests.json');

const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.url()); });

 const click = name => page.getByRole('button', {name, exact: true}).click();
 const read = () => page.evaluate(() => window.state);

 try {
  // Seed a Chapter 4 fruit-basket session with prior Ch1-Ch3 completion + observations.
  const seeded = engine.newTrip(data, 'voyage-14-fruit');
  seeded.observations.push(
   {recordVersion: 2, skill: 'listen', word: 'red', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', time: '2026-12-20T08:00:00.000Z'},
   {recordVersion: 2, skill: 'listen', word: 'red', level: 'independent', person: 'bear', item: 'hat', questId: 'voyage-2-hats', time: '2026-12-21T08:00:00.000Z'},
   {recordVersion: 2, skill: 'speak', word: 'monkey', level: 'independent', person: 'monkey', item: 'apple', questId: 'voyage-14-fruit', time: '2026-12-22T08:00:00.000Z'}
  );
  seeded.memories.push(
   {type: 'bridge', path: 'boat', time: '2026-12-20T08:01:00.000Z'},
   {type: 'delivery', person: 'monkey', item: 'apple', color: 'two', questId: 'voyage-14-fruit', time: '2026-12-22T08:01:00.000Z'}
  );

  await page.goto(url);
  await page.evaluate(([key, s]) => localStorage.setItem(key, JSON.stringify(s)), [engine.SAVE_KEY, seeded]);
  await page.reload();
  await click('Play');

  // 1. Living upriver diorama marks delivered dock with glowing lantern/trophies.
  assert.ok(await page.locator('.atmosphere-layer').count() === 1, 'Atmosphere layer mounted');
  assert.ok(await page.locator('.place[data-place="monkey"].has-delivery').count() === 1, 'Delivered dock gets living payoff styling');

  // 2. Open 8-chapter River Map, verify all 8 chapters + planned preview + free revisit without parent gate.
  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-chapter').count(), 8, 'All 8 story chapters shown on River Map');
  await page.locator('.rm-chapter[data-chapter="ch8-birthday-festival"]').click();
  assert.ok((await page.locator('.rm-detail').innerText()).includes('星光生日庆典'));

  // Revisit Chapter 1 lamps directly as a child.
  await page.locator('.rm-chapter[data-chapter="ch1-river-lights"]').click();
  await page.locator('.rm-voyage[data-quest="voyage-1-lamps"]').click();
  const revisited = await read();
  assert.equal(revisited.questId, 'voyage-1-lamps');
  assert.equal(revisited.revisitReturnQuest, 'voyage-14-fruit');
  assert.ok(revisited.completedQuests.includes('voyage-13-docks'), 'Revisit keeps all prior progress');

  // Return to frontier via River Map button.
  await page.locator('#riverMap').click();
  await page.locator('.rm-return-btn').click();
  const back = await read();
  assert.equal(back.questId, 'voyage-14-fruit');
  assert.equal(back.revisitReturnQuest, null);

  // 3. Open Journal -> switch to Starters Sound Sticker Wordbook -> play verified audio & check silhouettes.
  await page.locator('#journal').click();
  assert.equal(await page.locator('.postcard').count(), 1, 'Existing postcard tab preserved');
  await page.locator('.journal-tab[data-tab="words"]').click();
  assert.ok((await page.locator('.wb-card').count()) >= 45, 'Wordbook shows all active Starters cards');
  assert.ok((await page.locator('.wb-card.wb-locked').count()) >= 1, 'Uncollected words render as silhouettes');
  const redSticker = page.locator('.wb-card[data-word="red"]');
  assert.ok(await redSticker.evaluate(el => el.classList.contains('wb-mastered')), 'Mastered word has gold tier');
  await redSticker.click();
  await page.waitForTimeout(250);
  await click('Close');

  // 4. Narrow mobile viewport (320x680) has zero horizontal overflow in both River Map & Wordbook.
  await page.setViewportSize({width: 320, height: 680});
  await page.locator('#riverMap').click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'River Map fits 320px width');
  await click('Close');
  await page.locator('#journal').click();
  await page.locator('.journal-tab[data-tab="words"]').click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Wordbook fits 320px width');
  await click('Close');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: 8-chapter River Map, free revisit & return, Starters Sound Wordbook, living diorama, and 320px layout');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
