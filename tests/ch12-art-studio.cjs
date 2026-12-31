'use strict';
// P32 Playwright E2E regression for Season 2 Ch12: Forest School Art Studio (voyage-37..40)
// Verifies:
// 1. All 4 near_far_desk voyages (16 rounds) playable end-to-end with zero 404 across all 20 school sprites
// 2. Real UK/US dual-accent contrast: rubber (en-GB) <-> eraser (en-US) on both demonstrative desk & sketchbook
// 3. OPPO Pencil pressure stroke (pointerType='pen') & finger touch line drawing inside mainline Ch12
// 4. Completing Ch12 awards Studio Desk / Forest Art Studio stamps, unlocks Wordbook stickers & lights Ch12 on Season 2 Map
// 5. 840x560 OPPO Pad Mini & 320x680 narrow screen zero horizontal overflow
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
  const steps = 5;
  canvas.dispatchEvent(new PointerEvent('pointerdown', {
   bubbles: true, cancelable: true, pointerId: 21, pointerType: pt,
   clientX: x1, clientY: y1, pressure: pr, button: 0, buttons: 1
  }));
  for(let i = 1; i <= steps; i++){
   const t = i / steps;
   canvas.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true, cancelable: true, pointerId: 21, pointerType: pt,
    clientX: x1 + (x2 - x1) * t, clientY: y1 + (y2 - y1) * t, pressure: pr, buttons: 1
   }));
  }
  canvas.dispatchEvent(new PointerEvent('pointerup', {
   bubbles: true, cancelable: true, pointerId: 21, pointerType: pt,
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
  // 1. Voyage 37: This Desk & Those Crayons (demonstratives + UK/US rubber vs eraser)
  await page.goto(URL + '?preview=voyage-37-studio-desk');
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .desk-stage');

  // R1: Pick up this pencil here!
  await page.locator('.desk-spot[data-desk-spot="near-single-pencil"]').click();
  await page.locator('[data-action="desk-submit"]').click();

  // R2: Pick up that rubber there! -> verify real UK/US rubber <-> eraser toggle
  await page.locator('[data-action="show-text"]').click();
  assert.ok((await page.locator('.search-clue-copy strong').innerText()).includes('rubber'), 'en-GB shows rubber');
  await page.evaluate(() => { window.GameAudio.setAccent('en-US'); });
  await page.locator('[data-action="hear"]').click();
  assert.ok((await page.locator('.search-clue-copy strong').innerText()).includes('eraser'), 'en-US switches dynamically to eraser');
  assert.equal(await page.locator('.desk-spot[data-desk-spot="far-single-rubber"]').getAttribute('aria-label'), 'that eraser (there)');
  await page.evaluate(() => { window.GameAudio.setAccent('en-GB'); });

  await page.locator('.desk-spot[data-desk-spot="far-single-rubber"]').click();
  await page.locator('[data-action="desk-submit"]').click();

  // R3: Show these crayons here!
  await page.locator('.desk-spot[data-desk-spot="near-plural-crayon"]').click();
  await page.locator('[data-action="desk-submit"]').click();

  // R4: Put those pens here on the desk!
  await page.locator('.desk-spot[data-desk-spot="far-plural-pen"]').click();
  await page.locator('[data-put-zone="near"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'voyage-37 completes');

  // 2. Voyage 38: Classroom, Board & Tablet
  await page.getByRole('button', {name: 'Open Classroom, Board & Tablet', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .desk-stage');
  await page.locator('.desk-spot[data-desk-spot="far-single-computer"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  await page.locator('.desk-spot[data-desk-spot="near-single-tablet"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  await page.locator('.desk-spot[data-desk-spot="far-plural-keyboard"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  // R4: Tick the teacher using OPPO Pencil
  await dispatchCanvasStroke(page, {fromPct: {x: 18, y: 24}, toPct: {x: 34, y: 36}, pointerType: 'pen', pressure: 0.76});
  assert.equal(await page.locator('.desk-input-badge').getAttribute('data-input-type'), 'pen');
  await page.locator('[data-action="desk-submit"]').click();
  assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'voyage-38 completes');

  // 3. Voyage 39: Stamp Sketchbook Workshop (tick, cross rubber/eraser, line, colour)
  await page.getByRole('button', {name: 'Open Stamp Sketchbook Workshop', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .desk-stage');
  // R1: Tick page
  await dispatchCanvasStroke(page, {fromPct: {x: 18, y: 24}, toPct: {x: 34, y: 36}, pointerType: 'pen', pressure: 0.8});
  await page.locator('[data-action="desk-submit"]').click();
  // R2: Cross rubber (check en-US shows eraser on region label too!)
  await page.evaluate(() => { window.GameAudio.setAccent('en-US'); });
  await page.locator('[data-action="show-text"]').click();
  assert.equal(await page.locator('.desk-region[data-region="r-rubber"]').getAttribute('aria-label'), 'eraser');
  await page.evaluate(() => { window.GameAudio.setAccent('en-GB'); });
  await dispatchCanvasStroke(page, {fromPct: {x: 18, y: 24}, toPct: {x: 34, y: 36}, pointerType: 'pen', pressure: 0.72});
  await page.locator('[data-action="desk-submit"]').click();
  // R3: Line from poster to board via touch drag
  await dispatchCanvasStroke(page, {fromPct: {x: 20, y: 28}, toPct: {x: 74, y: 28}, pointerType: 'touch', pressure: 0.55});
  await page.locator('[data-action="desk-submit"]').click();
  // R4: Colour drawing green
  await page.locator('.desk-swatch[data-color="green"]').click();
  await dispatchCanvasStroke(page, {fromPct: {x: 18, y: 40}, toPct: {x: 34, y: 60}, pointerType: 'pen', pressure: 0.68});
  await page.locator('[data-action="desk-submit"]').click();
  assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'voyage-39 completes');

  // 4. Voyage 40: Count, Can & Spell Class
  await page.getByRole('button', {name: 'Open Count, Can & Spell Class', exact: true}).click();
  await page.waitForSelector('#protoStage:not([hidden]) .desk-stage');
  // R1: Add 2 pencils (3 -> 5) & select 5
  await page.locator('[data-action="desk-add-one"]').click();
  await page.locator('[data-action="desk-add-one"]').click();
  await page.locator('.desk-num-btn[data-number-choice="5"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  // R2: Can a bird read a story? -> No
  await page.locator('.desk-can-btn[data-can-answer="no"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  // R3: Spell pen
  await page.locator('.desk-letter-tile[data-tile-index="0"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="1"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="2"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  // R4: Spell desk
  await page.locator('.desk-letter-tile[data-tile-index="0"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="1"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="2"]').click();
  await page.locator('.desk-letter-tile[data-tile-index="3"]').click();
  await page.locator('[data-action="desk-submit"]').click();
  assert.equal(await page.evaluate(() => window.state.phase), 'complete', 'voyage-40 completes');

  // 5. Verify stamps, Wordbook stickers & Season 2 Map Ch12 completed!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Studio Desk') && stamps.includes('Forest Art Studio'), 'Ch12 stamps awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['pencil', 'rubber', 'crayon', 'tablet', 'teacher']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Ch12 sticker present in Wordbook: ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await page.locator('dialog .close').click();

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-season-tab[data-season="2"]').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch12-art-studio"].rm-completed').count(), 1, 'Ch12 completed on Season 2 Map');
  await page.locator('dialog .close').click();

  // 6. Viewport overflow checks (OPPO Pad Mini 840x560 & narrow 320x680)
  await page.setViewportSize({width: 840, height: 560});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch12 fits 840x560');
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch12 fits 320px');

  assert.deepEqual(errors, [], 'Zero console/page/404 errors across all 4 Ch12 voyages: ' + errors.join('; '));
  console.log('PASS: P32 Ch12 Forest School Art Studio E2E (4 voyages, 16 rounds, UK/US rubber/eraser, OPPO Pencil, stamps, Wordbook & Season 2 Map)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome', headless: true});
 try { await run(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
