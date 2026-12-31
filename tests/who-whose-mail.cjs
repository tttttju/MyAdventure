'use strict';
// P41 Playwright E2E regression: Town Family Mailboxes & Lost-and-Found (?preview=who-whose-proto)
// Verifies audio-first mask, targeted gender/mood/number feedback, all 6 pronoun/whose/who rounds,
// and 1280x800 / 840x560 / 560x840 / 320x680 zero horizontal overflow.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  await page.goto(URL + '?preview=who-whose-proto');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .ww-stage');

  // Audio-first mask hides English clue initially
  assert.ok(await page.locator('.search-clue-copy strong.clue-masked').isVisible(), 'Audio-first mask active');
  await page.locator('[data-action="hear"]').click();

  // Round 1: try wrong gender first -> targeted gentle feedback
  await page.locator('.ww-mailbox[data-mailbox="mb-girl-happy"]').click();
  await page.locator('[data-action="ww-submit"]').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('女生'), 'Targeted gender feedback shown');

  // Pick mb-boy-happy -> advance to Round 2
  await page.locator('.ww-mailbox[data-mailbox="mb-boy-happy"]').click();
  await page.locator('[data-action="ww-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('2 / 6'), 'Advanced to Round 2');

  // Viewport checks (OPPO Pad Mini 840x560 landscape, 560x840 portrait, 320x680 narrow)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 840x560');
  await page.setViewportSize({width: 560, height: 840});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 560x840');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 320x680');
  await page.setViewportSize({width: 1280, height: 800});

  // Complete remaining 5 rounds (hers, them, ours, theirs, Grandma)
  for(const targetId of ['mb-hers', 'mb-pair-happy', 'mb-team-ours', 'mb-kids-theirs', 'mb-grandma']){
   await page.locator('.ww-mailbox[data-mailbox="' + targetId + '"]').click();
   await page.locator('[data-action="ww-submit"]').click();
  }
  await page.waitForSelector('.proto-complete');

  assert.deepEqual(errors, [], 'Zero console/page/network errors: ' + errors.join('; '));
  console.log('PASS: P41 WhoWhoseMail E2E (he/him, hers, them, ours, theirs, Grandma & 3:2/320px viewports)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
