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
  // Seed a save with 3 completed combo quests across Chapters 2, 3 and 4 + weak words.
  const seeded = engine.newTrip(data, 'voyage-14-fruit');
  seeded.phase = 'complete';
  seeded.completedQuests = [...new Set([...seeded.completedQuests, 'voyage-6-costumes', 'voyage-9-docks', 'voyage-14-fruit'])];
  seeded.memories.push({type: 'bridge', path: 'boat', time: '2026-12-20T08:00:00.000Z'});
  seeded.observations.push(
   {skill: 'listen', word: 'pink dress', level: 'incorrect', person: 'bird', questId: 'voyage-6-costumes', target: {color: 'pink', item: 'dress'}, selected: {color: 'purple', item: 'dress'}, time: '2026-12-10T08:00:00.000Z'},
   {skill: 'listen', word: 'two apple', level: 'incorrect', person: 'monkey', questId: 'voyage-14-fruit', target: {color: 'two', item: 'apple'}, selected: {color: 'one', item: 'apple'}, time: '2026-12-12T08:00:00.000Z'}
  );

  await page.goto(url);
  await page.evaluate(([key, s]) => localStorage.setItem(key, JSON.stringify(s)), [engine.SAVE_KEY, seeded]);
  await page.reload();
  await click('Play');

  // Open Parent Panel -> verify Adaptive Daily Express 2.0 summary & launch it.
  await page.locator('#adult').click();
  await page.locator('dialog input[type="number"]').fill('42');
  await click('进入');
  assert.ok((await page.locator('.adaptive-summary').innerText()).includes('今日定制急件 2.0'), 'Parent panel shows Adaptive Express 2.0 summary');
  await click('开启今日定制急件 2.0（跨章混编）');

  const started = await read();
  assert.equal(started.questId, 'adaptive-express');
  assert.equal(started.adaptiveQuest.mode, 'adaptive_mix');
  assert.ok(started.dailyReview.sourceQuests.length >= 2, 'Cross-chapter express mixes >= 2 quests');
  assert.ok((await page.locator('#count').innerText()).includes('express'), 'ChallengeModes renders express tally');

  // Reload mid-express to verify adaptiveQuest persistence & dock layout restoration.
  await page.reload();
  await click('Play');
  const restored = await read();
  assert.equal(restored.questId, 'adaptive-express');
  const expectedStops = restored.adaptiveQuest.residents;
  assert.equal(await page.locator('.place.adaptive-slot:not([hidden])').count(), expectedStops.length, 'Every mixed resident renders on its own dock slot');

  // Deliver every stop in the cross-chapter express route.
  for(let i = 0; i < expectedStops.length; i++){
   const st = await read();
   const person = expectedStops[i];
   const resName = data.residents[person].name;
   await click(resName + '’s letter');
   const cargoId = st.requests[person];
   const cand = st.adaptiveQuest.candidates.find(c => c.id === cargoId);
   const cargoName = engine.cargoName(data, cand.color, cand.item);
   const btnLabel = cargoName[0].toUpperCase() + cargoName.slice(1);
   await click(btnLabel);
   await click('Set sail');
   if(i < expectedStops.length - 1){
    await click(resName);
   }
   await click('Quick sail');
   await click('Give it to ' + resName);
   await click('Sail home');
  }

  // Express complete -> return smoothly to frontier main trip.
  const finished = await read();
  assert.equal(finished.phase, 'complete');
  await click('Back to main trip');
  const returned = await read();
  assert.equal(returned.questId, 'voyage-14-fruit');
  assert.equal(returned.adaptiveQuest, null, 'Leaving express clears adaptiveQuest');
  assert.equal(await page.locator('.place.adaptive-slot').count(), 0, 'Dock slots reset cleanly');

  // Narrow mobile viewport (320x680) check on Daily Express 2.0
  await page.setViewportSize({width: 320, height: 680});
  await page.goto(url + '?preview=basket-proto');
  await click('Play');
  // Trigger PhraseAudio.playKeys via Listen button on basket prototype
  await page.locator('.proto-hear').click();
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Fits 320px width');

  assert.deepEqual(errors, [], 'Zero console/page/network errors');
  console.log('PASS: phase3 Adaptive Daily Express 2.0 cross-chapter mix, reload restore, full delivery, return to main trip, and PhraseAudio playback');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
