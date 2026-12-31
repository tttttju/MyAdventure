'use strict';
// P31 Playwright E2E regression: Near/Far Sorting Desk + Stamp Sketchbook (?preview=desk-proto)
// Verifies demonstrative 2x2 sorting, OPPO Pencil (pointerType='pen' + pressure), finger touch
// line drawing, colour/count/add/can/spell workflows, audio-first mask, and multi-viewport layout.
const assert = require('node:assert/strict');
const {chromium} = require('playwright');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function dispatchCanvasStroke(page, {fromPct, toPct, pointerType = 'pen', pressure = 0.78}){
 await page.evaluate(({fromPct: a, toPct: b, pointerType: pt, pressure: pr}) => {
  const canvas = document.querySelector('.desk-canvas');
  if(!canvas) throw new Error('Missing .desk-canvas');
  const rect = canvas.getBoundingClientRect();
  const x1 = rect.left + (a.x / 100) * rect.width;
  const y1 = rect.top + (a.y / 100) * rect.height;
  const x2 = rect.left + (b.x / 100) * rect.width;
  const y2 = rect.top + (b.y / 100) * rect.height;
  const steps = 6;
  canvas.dispatchEvent(new PointerEvent('pointerdown', {
   bubbles: true, cancelable: true, pointerId: 11, pointerType: pt,
   clientX: x1, clientY: y1, pressure: pr, button: 0, buttons: 1
  }));
  for(let i = 1; i <= steps; i++){
   const t = i / steps;
   canvas.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true, cancelable: true, pointerId: 11, pointerType: pt,
    clientX: x1 + (x2 - x1) * t, clientY: y1 + (y2 - y1) * t, pressure: pr, buttons: 1
   }));
  }
  canvas.dispatchEvent(new PointerEvent('pointerup', {
   bubbles: true, cancelable: true, pointerId: 11, pointerType: pt,
   clientX: x2, clientY: y2, pressure: 0, button: 0, buttons: 0
  }));
 }, {fromPct, toPct, pointerType, pressure});
}

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1280, height: 800}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });

 try {
  await page.goto(URL + '?preview=desk-proto');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .desk-stage');

  // Round 1: demonstrative_sort ("Pick up those books there!")
  assert.ok(await page.locator('.search-clue-copy strong.clue-masked').isVisible(), 'Audio-first mask hides English clue initially');
  await page.locator('[data-action="hear"]').click();
  // Try wrong distance first (near-plural) -> gentle distance feedback, zero punishment
  await page.locator('.desk-spot[data-desk-spot="near-plural"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('数量对啦'), 'Targeted distance feedback shown');
  // Now pick far-plural -> advance to Round 2
  await page.locator('.desk-spot[data-desk-spot="far-plural"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('2 / 8'), 'Advanced to Round 2');

  // Round 2: demonstrative_sort open ("Open this bag here!")
  await page.locator('.desk-spot[data-desk-spot="near-single-bag"]').click();
  assert.ok(await page.locator('.desk-spot[data-desk-spot="near-single-bag"] .desk-state-pill').isVisible(), 'Open state badge shown');
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('3 / 8'), 'Advanced to Round 3');

  // Round 3: sketch_mark tick with OPPO Pencil (pointerType='pen', pressure=0.82)
  await page.waitForSelector('.desk-canvas');
  await dispatchCanvasStroke(page, {
   fromPct: {x: 18, y: 24},
   toPct: {x: 34, y: 36},
   pointerType: 'pen',
   pressure: 0.82
  });
  assert.equal(await page.locator('.desk-input-badge').getAttribute('data-input-type'), 'pen', 'OPPO Pencil pointerType detected');
  assert.ok(await page.locator('.desk-region[data-region="r-blue-ruler"].is-marked').isVisible(), 'Target region stamped with tick');

  // Check OPPO Pad Mini 8.8" 3:2 landscape (840x560) & portrait (560x840) zero overflow on sketchbook
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Sketchbook fits 840x560 OPPO Pad Mini landscape');
  await page.setViewportSize({width: 560, height: 840});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Sketchbook fits 560x840 OPPO Pad Mini portrait');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Sketchbook fits 320x680 narrow screen');
  await page.setViewportSize({width: 1280, height: 800});

  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('4 / 8'), 'Advanced to Round 4');

  // Round 4: sketch_mark line with finger touch drag (from red hat to duck)
  await dispatchCanvasStroke(page, {
   fromPct: {x: 20, y: 28},
   toPct: {x: 74, y: 28},
   pointerType: 'touch',
   pressure: 0.55
  });
  assert.equal(await page.locator('.desk-input-badge').getAttribute('data-input-type'), 'touch', 'Touch brush detected');
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('5 / 8'), 'Advanced to Round 5');

  // Round 5: sketch_mark colour (yellow clock)
  await page.locator('.desk-swatch[data-color="yellow"]').click();
  await dispatchCanvasStroke(page, {
   fromPct: {x: 18, y: 40},
   toPct: {x: 34, y: 58},
   pointerType: 'pen',
   pressure: 0.65
  });
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('6 / 8'), 'Advanced to Round 6');

  // Round 6: count_add ("Add two apples here! How many apples can you count?")
  await page.locator('[data-action="desk-add-one"]').click();
  await page.locator('[data-action="desk-add-one"]').click();
  await page.locator('.desk-num-btn[data-number-choice="4"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('7 / 8'), 'Advanced to Round 7');

  // Round 7: can_check ("Can a duck swim?")
  await page.locator('.desk-can-btn[data-can-answer="yes"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('8 / 8'), 'Advanced to Round 8');

  // Round 8: spell_tiles ("book")
  await page.locator('.desk-letter-tile[data-tile-index="0"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="1"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="2"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="3"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  await page.waitForSelector('.proto-complete');

  assert.deepEqual(errors, [], 'Zero console/page/network errors: ' + errors.join('; '));
  console.log('PASS: P31 NearFarDesk E2E (demonstratives, OPPO Pencil pressure, touch line, colour, count/add, can, spell & 3:2/320px viewports)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(err => {
 console.error(err);
 process.exitCode = 1;
});
