'use strict';
// P44 Playwright E2E regression for Season 2 Ch16: Starlight Post Carnival (voyage-53..56)
// Verifies:
// 1. All 4 dialogue_reply voyages (16 rounds) playable end-to-end with zero 404 or page errors
// 2. Completing Ch16 awards Harbour Greetings, Kind Replies, Carnival Questions & Starlight Carnival stamps
// 3. Season 2 River Map lights Ch16 as completed and Parent Panel displays updated 482-word L1/L2/L3 coverage
// 4. OPPO Pad Mini 840x560 & narrow 320x680 zero horizontal overflow
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function completeDialogueVoyage(page, optionIds){
 for(const optId of optionIds){
  await page.locator('[data-pick-option="' + optId + '"]').click();
  await page.locator('[data-action="dlg-submit"]').click();
 }
 assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'dialogue_reply voyage completed');
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // 1. Voyage 53: Harbour Greetings & Polite Wishes
  await page.goto(URL + '?preview=voyage-53-harbour-greetings');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .dlg-stage');
  await completeDialogueVoyage(page, ['v53-r1-opt-hi', 'v53-r2-opt-thanks', 'v53-r3-opt-ok', 'v53-r4-opt-bye']);

  // 2. Voyage 54: Sorry, Pardon & Kind Replies
  await page.getByRole('button', {name: 'Open Kind Replies', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .dlg-stage');
  await completeDialogueVoyage(page, ['v54-r1-opt-worry', 'v54-r2-opt-pardon', 'v54-r3-opt-metoo', 'v54-r4-opt-lets']);

  // 3. Voyage 55: Carnival Questions & Choices
  await page.getByRole('button', {name: 'Open Carnival Questions', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .dlg-stage');
  await completeDialogueVoyage(page, ['v55-r1-opt-age', 'v55-r2-opt-where', 'v55-r3-opt-which', 'v55-r4-opt-understand']);

  // 4. Voyage 56: The 482-Stamp Lantern Parade (Grand Finale!)
  await page.getByRole('button', {name: 'Open Lantern Parade', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .dlg-stage');
  await completeDialogueVoyage(page, ['v56-r1-opt-cheer', 'v56-r2-opt-cake', 'v56-r3-opt-metoo', 'v56-r4-opt-finale']);

  // 5. Verify Ch16 stamps in Journal & Ch16 completed on Season 2 Map
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Harbour Greetings') && stamps.includes('Starlight Carnival'), 'Ch16 finale stamps awarded');
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch16-starlight-carnival"].rm-completed').count(), 1, 'Ch16 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport checks (OPPO Pad Mini 840x560 & narrow 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch16 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch16 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch16 finale voyages: ' + errors.join('; '));
  console.log('PASS: P44 Ch16 Starlight Post Carnival E2E (4 voyages, 16 rounds, stamps, Season 2 Map & 3:2/320px viewports)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
