'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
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
  // 1. Chapter 6.1: Kites and Guitars (voyage-19-beach-parcels) 4-dock delivery
  await page.goto(url + '?preview=voyage-19-beach-parcels');
  await click('Play');
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });

  const q19 = data.quests.find(q => q.id === 'voyage-19-beach-parcels');
  assert.equal((await read()).questId, 'voyage-19-beach-parcels');
  assert.equal(await page.locator('#count').innerText(), '0 / 4 parcels');

  for(let i = 0; i < q19.residents.length; i++){
   const p = q19.residents[i];
   const resName = data.residents[p].name;
   await click(resName + '’s letter');
   const st = await read();
   const [color, item] = st.requests[p].split('-');
   await click(color[0].toUpperCase() + color.slice(1) + ' ' + item);
   await click('Set sail');
   if(i < q19.residents.length - 1) await click(resName);
   await click('Quick sail');
   await click('Give it to ' + resName);
   await click('Sail home');
  }
  assert.equal((await read()).phase, 'complete');
  assert.ok((await read()).completedQuests.includes('voyage-19-beach-parcels'));

  // 2. Advance into Chapter 6.2: Who Is Jumping? (voyage-20-beach-actions)
  await click('Open Who Is Jumping?');
  await page.waitForSelector('#protoStage:not([hidden]) .beach-scene');
  assert.equal((await read()).questId, 'voyage-20-beach-actions');
  assert.equal(await page.locator('#count').innerText(), '0 / 3 found');

  // Round 1: dog running (sand-left). First click dog jumping (sand-right) -> targeted action hint -> then sand-left
  await page.locator('.cottage-spot[data-spot="sand-right"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('动作'), 'Wrong action triggers targeted action hint');
  await page.locator('.cottage-spot[data-spot="sand-left"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.equal(await page.locator('#count').innerText(), '1 / 3 found');

  // Round 2: duck swimming (sea-left), Round 3: frog jumping (sand-right)
  await page.locator('.cottage-spot[data-spot="sea-left"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.locator('.cottage-spot[data-spot="sand-right"]').click();
  await page.locator('.proto-actions .action.primary').click();

  const done = await read();
  assert.equal(done.phase, 'complete');
  assert.ok(done.completedQuests.includes('voyage-20-beach-actions'));

  // 3. Verify Sunny Beach stamp, Wordbook stickers (kite/guitar/ball/camera/shell), and Ch6 Completed on River Map
  await page.locator('#journal').click();
  assert.ok((await page.locator('.stamp-strip').innerText()).includes('Sunny Beach'), 'Sunny Beach stamp awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['kite', 'guitar', 'ball', 'camera', 'shell']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Wordbook contains ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await click('Close');

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch6-sunny-beach"].rm-completed').count(), 1, 'Chapter 6 completed on River Map');
  await click('Close');

  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch6 fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: Ch6 Sunny Beach (ep6-1 kites & guitars + ep6-2 beach action delivery, Sunny Beach stamp, Wordbook & Ch6 map completion)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
