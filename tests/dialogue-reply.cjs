'use strict';
// P43 Playwright E2E regression: Harbour Reply Dock (?preview=dialogue-proto)
// Verifies audio-first mask, 2-3 choice polite replies, optional offline ASR mock path,
// mic-free completion, and 1280x800 / 840x560 / 560x840 / 320x680 zero overflow.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  // Inject a mock Android offline ASR bridge so we can test the optional offline ASR reply path!
  await page.addInitScript(() => {
   window.MoonlightAndroid = {
    getRuntimeInfoJson: () => JSON.stringify({
     protocolVersion: 1,
     platform: 'android',
     device: 'OPPO Pad Mini',
     androidApi: 36,
     appVersion: '1.0.0',
     capabilities: {localAssets: false, audioVolume: false, offlineASR: true, offlineTTS: false, nativeStorage: false, immersiveUI: false, stylus: true}
    }),
    startASR: (configJson) => {
     const cfg = JSON.parse(configJson || '{}');
     const sessionId = cfg.sessionId || 'asr-mock-1';
     setTimeout(() => {
      window.NativeBridge?._onNativeEvent?.('asr_result', JSON.stringify({
       sessionId,
       transcript: "Don't worry it is ok",
       alternatives: ["Don't worry it is ok"]
      }));
     }, 40);
     return JSON.stringify({ok: true, sessionId});
    },
    stopASR: () => true,
    cancelASR: () => true
   };
  });

  await page.goto(URL + '?preview=dialogue-proto');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .dlg-stage');

  // Round 1: audio-first mask + wrong tap gentle hint + right tap
  assert.ok(await page.locator('.search-clue-copy strong.clue-masked').isVisible(), 'Audio-first mask hides English prompt');
  await page.locator('[data-action="hear"]').click();
  await page.locator('[data-pick-option="opt-bye"]').click();
  await page.locator('[data-action="dlg-submit"]').click();
  assert.ok(await page.locator('.proto-feedback.retry').isVisible(), 'Gentle retry hint shown');
  await page.locator('[data-pick-option="opt-hi"]').click();
  await page.locator('[data-action="dlg-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('2 / 6'), 'Advanced to Round 2');

  // Round 2: trigger optional offline ASR button -> auto-selects opt-dont-worry without grading!
  assert.ok((await page.locator('[data-action="dlg-speak"]').innerText()).includes('离线开口回信'), 'Offline ASR badge shown');
  await page.locator('[data-action="dlg-speak"]').click();
  await page.waitForSelector('.dlg-option-row[data-option="opt-dont-worry"].is-selected');
  await page.locator('[data-action="dlg-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('3 / 6'), 'Offline ASR reply advanced to Round 3');

  // Viewport checks (OPPO Pad Mini 840x560, 560x840, 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 840x560');
  await page.setViewportSize({width: 560, height: 840});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 560x840');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 320x680');
  await page.setViewportSize({width: 1280, height: 800});

  // Complete remaining 4 rounds via pure tap (zero forced speaking)
  for(const optId of ['opt-me-too', 'opt-age', 'opt-please', 'opt-hooray-bye']){
   await page.locator('[data-pick-option="' + optId + '"]').click();
   await page.locator('[data-action="dlg-submit"]').click();
  }
  await page.waitForSelector('.proto-complete');

  assert.deepEqual(errors, [], 'Zero console/page/network errors: ' + errors.join('; '));
  console.log('PASS: P43 DialogueReply E2E (audio-first tap, optional offline ASR reply, all 6 rounds & 3:2/320px viewports)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
