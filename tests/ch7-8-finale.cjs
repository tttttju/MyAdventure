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
  // 1. Chapter 7.2: Morning to Evening (voyage-22-street-errands) -> completes Ch7 -> advances to Ch8.1
  await page.goto(url + '?preview=voyage-22-street-errands');
  await click('Play');
  await page.waitForSelector('#protoStage:not([hidden]) .street-scene');
  assert.equal((await read()).questId, 'voyage-22-street-errands');

  // Round 1: shop-morning (try wrong time shop-evening first -> targeted hint)
  await page.locator('.cottage-spot[data-spot="shop-evening"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('时间'), 'Wrong time gives targeted time hint');
  await page.locator('.cottage-spot[data-spot="shop-morning"]').click();
  await page.locator('.proto-actions .action.primary').click();
  // Round 2: park-afternoon, Round 3: house-evening
  await page.locator('.cottage-spot[data-spot="park-afternoon"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.locator('.cottage-spot[data-spot="house-evening"]').click();
  await page.locator('.proto-actions .action.primary').click();

  assert.equal((await read()).phase, 'complete');
  assert.ok((await read()).completedQuests.includes('voyage-22-street-errands'));

  // 2. Advance smoothly into Chapter 8.1: Birthday Gifts for Family (voyage-23-birthday-gifts)
  await click('Open Birthday Gifts for Family');
  await page.evaluate(() => {
   window.state.memories.push({type: 'bridge', path: 'boat', time: new Date().toISOString()});
  });
  const q23 = data.quests.find(q => q.id === 'voyage-23-birthday-gifts');
  assert.equal((await read()).questId, 'voyage-23-birthday-gifts');
  for(let i = 0; i < q23.residents.length; i++){
   const p = q23.residents[i];
   const resName = data.residents[p].name;
   await click(resName + '’s letter');
   const st = await read();
   const [color, item] = st.requests[p].split('-');
   await click(color[0].toUpperCase() + color.slice(1) + ' ' + item);
   await click('Set sail');
   if(i < q23.residents.length - 1) await click(resName);
   await click('Quick sail');
   await click('Give it to ' + resName);
   await click('Sail home');
  }
  assert.equal((await read()).phase, 'complete');

  // 3. Advance into Chapter 8.2 GRAND FINALE: Guess the Funny Guest (voyage-24-festival-finale)
  await click('Open Guess the Funny Guest');
  await page.waitForSelector('#protoStage:not([hidden]) .festival-scene');
  assert.equal((await read()).questId, 'voyage-24-festival-finale');

  // Round 1: monster three_eyes (guest-left). Try monster long_hair (guest-mid-left) first -> trait hint -> then guest-left
  await page.locator('.cottage-spot[data-spot="guest-mid-left"]').click();
  await page.locator('.proto-actions .action.primary').click();
  assert.ok((await page.locator('.proto-feedback.retry').innerText()).includes('外貌'), 'Wrong trait gives targeted hint');
  await page.locator('.cottage-spot[data-spot="guest-left"]').click();
  await page.locator('.proto-actions .action.primary').click();
  // Round 2: alien big_ears (guest-right), Round 3: monster long_hair (guest-mid-left)
  await page.locator('.cottage-spot[data-spot="guest-right"]').click();
  await page.locator('.proto-actions .action.primary').click();
  await page.locator('.cottage-spot[data-spot="guest-mid-left"]').click();
  await page.locator('.proto-actions .action.primary').click();

  const done = await read();
  assert.equal(done.phase, 'complete');
  assert.ok(done.completedQuests.includes('voyage-24-festival-finale'));

  // 4. Verify Town Pier & Moonlight Birthday stamps, Wordbook stickers & ALL 8/8 CHAPTERS COMPLETED on River Map!
  await page.locator('#journal').click();
  const stamps = await page.locator('.stamp-strip').innerText();
  assert.ok(stamps.includes('Town Pier'), 'Town Pier stamp awarded');
  assert.ok(stamps.includes('Moonlight Birthday'), 'Moonlight Birthday finale stamp awarded');
  await page.locator('.journal-tab[data-tab="words"]').click();
  for(const word of ['balloon', 'robot', 'monster', 'alien']){
   const card = page.locator('.wb-card[data-word="' + word + '"]');
   assert.equal(await card.count(), 1, 'Wordbook contains ' + word);
   assert.equal(await card.evaluate(el => el.classList.contains('wb-locked')), false, word + ' unlocked');
  }
  await click('Close');

  await page.locator('#riverMap').click();
  assert.equal(await page.locator('.rm-chapter.rm-completed').count(), 8, 'ALL 8 / 8 chapters glow completed on River Map!');
  await click('Close');

  await page.setViewportSize({width: 320, height: 680});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Finale fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: Ch7-8 Grand Finale (street errands, birthday gifts, funny guests, Town Pier & Moonlight Birthday stamps, and ALL 8/8 chapters lit!)');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
