'use strict';
// P33 Playwright E2E regression for Season 2 Ch13: Sunny Sports & Music Pier (voyage-41..44)
// Verifies:
// 1. All 4 action search voyages (12 rounds) playable end-to-end across playground & music_stage SVG backdrops
// 2. Targeted action vs resident feedback on mismatch without punishment
// 3. Completing Ch13 awards Ball Games Pier & Sunny Sports & Music stamps, unlocks Wordbook stickers & lights Ch13 on Season 2 Map
// 4. Zero 404 across all 22 sprites & 840x560 / 320x680 zero horizontal overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function completeActionVoyage(page, targetSpotIds){
 for(const spotId of targetSpotIds){
  await page.locator('.cottage-spot[data-spot="' + spotId + '"]').click();
  await page.locator('.proto-actions .action.primary').click();
 }
 assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'action voyage completed');
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Voyage 41: Balls & Rackets Pier (playground backdrop + targeted action feedback)
  await page.goto(URL + '?preview=voyage-41-ball-games');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .cottage-room.room-playground');

  // Try wrong action for same resident (pg-right-top: monkey kicking instead of bouncing) -> gentle action hint
  await page.locator('.cottage-spot[data-spot="pg-right-top"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('动作'), 'Wrong action gives targeted hint');

  // Solve all 3 rounds of voyage-41
  await completeActionVoyage(page, ['pg-left-top', 'pg-left-top', 'pg-left-top']);

  // 2. Voyage 42: Skateboards, Toys & Hobbies
  await page.getByRole('button', {name: 'Open Skateboards, Toys & Hobbies', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .cottage-room.room-playground');
  await completeActionVoyage(page, ['pg-left-top', 'pg-left-top', 'pg-left-top']);

  // 3. Voyage 43: Seaside Piano Concert (music_stage backdrop)
  await page.getByRole('button', {name: 'Open Seaside Piano Concert', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .cottage-room.room-music_stage');
  await completeActionVoyage(page, ['st-left-top', 'st-left-top', 'st-left-top']);

  // 4. Voyage 44: Sun, Sand & Sea Finale
  await page.getByRole('button', {name: 'Open Sun, Sand & Sea Finale', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .cottage-room.room-music_stage');
  await completeActionVoyage(page, ['st-left-top', 'st-left-top', 'st-left-top']);

  // 5. Verify stamps, Wordbook stickers & Season 2 Map Ch13 completed!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Ball Games Pier') && stamps.includes('Sunny Sports & Music'), 'Ch13 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['basketball', 'skateboard', 'piano', 'teddy', 'bounce']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch13 sticker present in Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch13-sports-music"].rm-completed').count(), 1, 'Ch13 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport overflow checks (OPPO Pad Mini 840x560 & narrow 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch13 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch13 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch13 voyages: ' + errors.join('; '));
  console.log('PASS: P33 Ch13 Sunny Sports & Music E2E (4 voyages, playground & music_stage backdrops, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
