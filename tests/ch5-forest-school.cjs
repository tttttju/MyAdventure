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
  // 1. Chapter 5.1: Posters and Pencils (voyage-17-school) full 4-dock delivery -> advances to Ch5.2
  await page.goto(url + '?preview=voyage-17-school');
  await click('Play');
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });

  const q17 = data.quests.find(q => q.id === 'voyage-17-school');
  assert.equal((await read()).questId, 'voyage-17-school');
  assert.equal(await page.locator('#count').innerText(), '0 / 4 parcels');

  for(let i = 0; i < q17.residents.length; i++){
   const p = q17.residents[i];
   const resName = data.residents[p].name;
   await click(resName + '’s letter');
   const st = await read();
   const reqId = st.requests[p];
   const [color, item] = reqId.split('-');
   const btnLabel = color[0].toUpperCase() + color.slice(1) + ' ' + item;
   await click(btnLabel);
   await click('Set sail');
   if(i < q17.residents.length - 1) await click(resName);
   await click('Quick sail');
   await click('Give it to ' + resName);
   await click('Sail home');
  }
  assert.equal((await read()).phase, 'complete');
  assert.ok((await read()).completedQuests.includes('voyage-17-school'));

  // 2. Advance smoothly into Chapter 5.2: Where Is the Clock? (voyage-18-cottage-search)
  await click('Open Where Is the Clock?');
  await page.waitForSelector('#protoStage:not([hidden]) .search-stage');
  assert.equal((await read()).questId, 'voyage-18-cottage-search');
  assert.equal(await page.locator('#count').innerText(), '0 / 3 found');

  // Round 1: clock under-table (try wrong preposition on-table first -> hint -> pick under-table)
  await page.locator('.cottage-spot[data-spot="on-table"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('方位'), 'Wrong preposition triggers targeted hint');
  await page.locator('.cottage-spot[data-spot="under-table"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.equal(await page.locator('#count').innerText(), '1 / 3 found');

  // Reload mid-search to confirm searchRound persists!
  await page.reload();
  await click('Play');
  await page.waitForSelector('#protoStage:not([hidden]) .search-stage');
  assert.equal((await read()).searchRound, 1, 'Reload restores searchRound=1');

  // Round 2: radio in-box, Round 3: flower next-to-box
  await page.locator('.cottage-spot[data-spot="in-box"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.locator('.cottage-spot[data-spot="next-to-box"]').click();
  await page.locator('.proto-actions .action.primary').click();

  const done = await read();
  assert.equal(done.phase, 'complete');
  assert.ok(done.completedQuests.includes('voyage-18-cottage-search'));

  // 3. Verify Forest School stamp, Wordbook stickers (book/ruler/clock/radio/flower), and Ch5 Completed on River Map!
  await page.locator('#journal').click();
  assert.ok((await page.locator('.stamp-strip').innerText()).includes('Forest School'), 'Forest School stamp awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['book', 'ruler', 'clock', 'radio', 'flower']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Wordbook contains ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await click('Close');

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-chapter[data-chapter="ch5-forest-school"].rm-completed').count(), 1, 'Chapter 5 completed on River Map');
  await click('Close');

  // 4. Narrow 320px check
  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch5 fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: Ch5 Forest School (ep5-1 stationery + ep5-2 cottage preposition search, reload restore, Forest School stamp, Wordbook & Ch5 map completion)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
