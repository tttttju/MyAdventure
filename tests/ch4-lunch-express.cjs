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
  await page.goto(url + '?preview=voyage-16-lunch');
  await click('Play');
  // Seed bridge memory so Quick sail is available for clean automated sailing
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });

  assert.equal((await read()).questId, 'voyage-16-lunch');
  assert.equal(await page.locator('#count').innerText(), '0 / 3 baskets');

  // 1. Monkey: Two apples and one banana. First test mismatch (only 1 apple + 1 banana) -> precise hint -> Back to port -> add 2nd apple -> deliver!
  await click('Monkey’s letter');
  await page.waitForSelector('.main-basket-panel');
  await page.locator('.main-basket-shelf [data-shelf-item="apple"]').click();
  await page.locator('.main-basket-shelf [data-shelf-item="banana"]').click();
  await click('Set sail');
  await click('Monkey');
  await click('Quick sail');
  await click('Give it to Monkey');
  assert.equal((await read()).phase, 'mismatch');
  assert.ok((await page.locator('#prompt').innerText()).includes('还差'), 'Mismatch shows precise missing item feedback');
  await click('Back to port');
  // Returning from mismatch preserves current basket so child only adds the missing apple!
  assert.equal((await read()).basket.length, 2, 'Basket preserved on return to port');
  await page.locator('.main-basket-shelf [data-shelf-item="apple"]').click();
  await click('Set sail');
  await click('Monkey');
  await click('Quick sail');
  await click('Give it to Monkey');
  assert.equal((await read()).phase, 'thanks');
  await click('Sail home');
  assert.equal(await page.locator('#count').innerText(), '1 / 3 baskets');

  // 2. Elephant: One bread and one milk (reload mid-pack to verify persistence)
  await click('Elephant’s letter');
  await page.locator('.main-basket-shelf [data-shelf-item="bread"]').click();
  await page.reload();
  await click('Play');
  assert.deepEqual((await read()).basket, ['bread'], 'Reload preserves partially packed lunch basket');
  await page.locator('.main-basket-shelf [data-shelf-item="milk"]').click();
  await click('Set sail');
  await click('Elephant');
  await click('Quick sail');
  await click('Give it to Elephant');
  assert.equal((await read()).phase, 'thanks');
  await click('Sail home');

  // 3. Giraffe: Two cakes and one juice (only 1 resident left -> auto route!)
  await click('Giraffe’s letter');
  await page.locator('.main-basket-shelf [data-shelf-item="cake"]').click();
  await page.locator('.main-basket-shelf [data-shelf-item="cake"]').click();
  await page.locator('.main-basket-shelf [data-shelf-item="juice"]').click();
  await click('Set sail');
  await click('Quick sail');
  await click('Give it to Giraffe');
  await click('Sail home');

  const done = await read();
  assert.equal(done.phase, 'complete');
  assert.ok(done.completedQuests.includes('voyage-16-lunch'), 'voyage-16-lunch marked completed');

  // 4. Verify Warm Lunch stamp, multi-item postcards, and bread/milk/cake/juice stickers in Wordbook
  await page.locator('#journal').click();
  assert.ok((await page.locator('.stamp-strip').innerText()).includes('Warm Lunch'), 'Warm Lunch stamp awarded');
  assert.ok((await page.locator('.postcard-list').innerText()).includes('one bread and one milk'), 'Postcard shows multi-item order');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['bread', 'milk', 'cake', 'juice']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Wordbook includes ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' sticker unlocked after delivery');
  }
  await click('Close');

  // 5. Verify Chapter 4 shows Completed on River Map and 320px mobile has zero overflow
  await page.locator('#riverMap').click();
  assert.ok(await page.locator('.rm-chapter[data-chapter="ch4-picnic-baskets"].rm-completed').count() === 1, 'Chapter 4 completed on River Map');
  await click('Close');

  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Ch4.2 fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: Ch4.2 Warm Lunch Express full 3-stop multi-basket delivery, mismatch recovery, reload restore, Warm Lunch stamp, Wordbook stickers & Ch4 map completion');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
