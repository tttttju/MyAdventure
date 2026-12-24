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
  // 1. Audio-only listening mode + Echo with Tangtang in main flow
  const seeded = engine.fresh(data, 'zero');
  seeded.requests.duck = 'blue';
  seeded.memories.push({type: 'bridge', path: 'boat', time: '2026-12-20T08:01:00.000Z'});
  await page.goto(url);
  await page.evaluate(([key, s]) => localStorage.setItem(key, JSON.stringify(s)), [engine.SAVE_KEY, seeded]);
  await page.reload();
  await click('Play');

  // Open Duck's letter -> enter load phase
  await page.locator('.choices button.letter').first().click();
  await page.waitForSelector('#listenToggle:not([hidden])');

  // Toggle Audio-only listening mode ON
  await page.locator('#listenToggle').click();
  assert.equal((await read()).listenOnly, true, 'listenOnly saved in state');
  assert.equal(await page.locator('.choices button.listen-masked').count(), 2, 'Both unselected cargo labels are visually masked');

  // Select Blue lamp -> its label reveals while the unselected Red lamp stays masked
  await page.getByRole('button', {name: 'Blue lamp', exact: true}).click();
  assert.equal(await page.locator('.choices button.cargo-revealed').count(), 1, 'Selected cargo reveals its word label');
  assert.equal(await page.locator('.choices button.listen-masked').count(), 1, 'Unselected cargo remains masked');

  // Open Echo with Tangtang in load phase and complete zero-pressure echo
  await page.locator('.choices button.echo-trigger').click();
  await page.waitForSelector('#echoHost:not([hidden]) .echo-card');
  assert.ok((await page.locator('.echo-phrase').innerText()).includes('A blue lamp'), 'Echo prompt matches loaded cargo');
  await page.locator('.echo-btn.echo-said').click();
  await page.waitForSelector('.echo-card.is-cheered');
  const afterEcho = await read();
  assert.ok(afterEcho.memories.some(e => e.type === 'echo_speak' && e.phrase === 'A blue lamp, please.'), 'Echo event persisted');

  // Sail -> Duck -> Quick sail -> Deliver -> Thanks phase also exposes Echo trigger
  await page.getByRole('button', {name: 'Set sail', exact: true}).click();
  await page.getByRole('button', {name: 'Duck', exact: true}).click();
  await page.getByRole('button', {name: 'Quick sail', exact: true}).click();
  await page.getByRole('button', {name: 'Give it to Duck', exact: true}).click();
  await page.locator('.choices button.echo-trigger').click();
  await page.waitForSelector('#echoHost:not([hidden]) .echo-card');
  await page.locator('.echo-btn.echo-said').click();

  // Verify Parent Panel shows echo count and synced listenOnly checkbox
  await page.locator('#adult').click();
  await page.locator('dialog input[type="number"]').fill('42');
  await page.getByRole('button', {name: '进入', exact: true}).click();
  assert.ok((await page.locator('.parent-echo-summary').innerText()).includes('累计 2 次'), 'Parent panel reports echo count');
  const listenCb = page.locator('.listen-only-toggle input[type="checkbox"]');
  assert.equal(await listenCb.isChecked(), true, 'Parent panel listenOnly checkbox synced');
  await listenCb.uncheck();
  assert.equal((await read()).listenOnly, false, 'Parent panel unchecking listenOnly updates state');
  await click('Close');

  // 2. Multi-item Basket Prototype (?preview=basket-proto)
  await page.goto(url + '?preview=basket-proto');
  await click('Play');
  await page.waitForSelector('#protoStage:not([hidden]) .basket-stage');
  // Round 1: 2 apples + 1 banana. First submit incomplete basket to verify diff feedback.
  await page.locator('[data-shelf-item="apple"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('还差'), 'Incomplete basket gives precise missing hint');
  // Add 1 more apple + 1 banana -> pass round 1
  await page.locator('[data-shelf-item="apple"]').click();
  await page.locator('[data-shelf-item="banana"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('2 / 3'), 'Advances to round 2');

  // Narrow viewport check on Basket Prototype (320x680)
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Basket prototype fits 320px width');

  // 3. Preposition Search Cottage Prototype (?preview=preposition-proto)
  await page.setViewportSize({width: 1280, height: 800});
  await page.goto(url + '?preview=preposition-proto');
  await click('Play');
  await page.waitForSelector('#protoStage:not([hidden]) .search-stage');
  // Round 1: target is under-table. Try wrong preposition first (on-table) -> get preposition feedback.
  await page.locator('.cottage-spot[data-spot="on-table"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('方位'), 'Wrong preposition gives targeted hint');
  // Pick correct spot under-table -> advance to round 2
  await page.locator('.cottage-spot[data-spot="under-table"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-progress').innerText()).includes('2 / 3'), 'Advances to round 2');
  // Complete round 2 (in-box) and round 3 (next-to-box)
  await page.locator('.cottage-spot[data-spot="in-box"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.locator('.cottage-spot[data-spot="next-to-box"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.waitForSelector('.proto-complete');

  // Mobile 320x680 overflow check on Preposition Cottage
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Cottage search fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: phase2 Audio-only listening mode, Echo with Tangtang, Multi-item Basket prototype, Preposition Search cottage, and 320px layout');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
