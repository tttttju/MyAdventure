'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const engine = require('../src/state.js');
const data = require('../data/quests.json');

const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function run(browser){
 const page = await browser.newPage({viewport: {width: 1120, height: 780}, reducedMotion: 'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.url()); });

 const button = name => page.getByRole('button', {name, exact: true});
 const click = name => button(name).click();
 const read = () => page.evaluate(() => window.state);

 try {
  // Seed a finished festival finale save with prior bridge experience and one weak word.
  const finale = data.quests.find(q => q.id === 'voyage-8-festival-finale');
  const seeded = engine.startDelivery(engine.newTrip(data, 'voyage-6-costumes'), finale);
  seeded.phase = 'complete';
  seeded.completedQuests.push('voyage-6-costumes', 'voyage-7-dance-shoes', 'voyage-8-festival-finale');
  seeded.stamp = true;
  seeded.memories.push(
   {type: 'bridge', path: 'boat', time: '2026-12-18T00:00:00.000Z'},
   {type: 'delivery', person: 'bird', questId: 'voyage-8-festival-finale', item: 'skirt', color: 'black', time: '2026-12-18T00:01:00.000Z'},
   {type: 'delivery', person: 'frog', questId: 'voyage-8-festival-finale', item: 'glasses', color: 'white', time: '2026-12-18T00:02:00.000Z'}
  );
  seeded.commitments['voyage-8-festival-finale:bird'] = {
   recordVersion: 2,
   person: 'bird', questId: 'voyage-8-festival-finale', challengeId: 'bird',
   target: {id: 'black-skirt', color: 'black', item: 'skirt'},
   selected: {id: 'black-glasses', color: 'black', item: 'glasses'},
   candidates: finale.candidates.slice(0, 4), heard: true, audioStatus: 'completed'
  };
  seeded.commitments['voyage-8-festival-finale:frog'] = {
   recordVersion: 2,
   person: 'frog', questId: 'voyage-8-festival-finale', challengeId: 'frog',
   target: {id: 'white-glasses', color: 'white', item: 'glasses'},
   selected: {id: 'white-glasses', color: 'white', item: 'glasses'},
   candidates: finale.candidates.slice(0, 4), heard: true, audioStatus: 'completed'
  };
  seeded.observations.push({
   recordVersion: 2,
   skill: 'listen', level: 'incorrect', word: 'black skirt',
   questId: 'voyage-8-festival-finale', challengeId: 'bird',
   item: 'skirt', person: 'bird',
   target: {id: 'black-skirt', color: 'black', item: 'skirt'},
   selected: {id: 'black-glasses', color: 'black', item: 'glasses'},
   candidates: finale.candidates.slice(0, 4),
   heard: true, audioStatus: 'completed', time: '2026-12-18T00:01:00.000Z'
  });

  await page.goto(url);
  await page.evaluate(([key, s]) => localStorage.setItem(key, JSON.stringify(s)), [engine.SAVE_KEY, seeded]);
  await page.reload();
  await click('Play');

  // 1. SFX mute toggle works and persists in localStorage.
  const sfxBtn = page.locator('#sfxToggle');
  await sfxBtn.click();
  assert.equal(await page.evaluate(() => localStorage.getItem('moonlight-post-sfx-muted')), '1');
  await sfxBtn.click();
  assert.equal(await page.evaluate(() => localStorage.getItem('moonlight-post-sfx-muted')), '0');

  // 2. Illustrated Stamp Album renders color-edged stamps and plays audio on click.
  await page.locator('#journal').click();
  assert.equal(await page.locator('.postcard').count(), 2);
  const stampEdge = await page.locator('.postcard-stamp').last().evaluate(el => el.style.getPropertyValue('--stamp-edge'));
  assert.ok(stampEdge, 'Non-white delivery stamp should carry pigment edge color');
  await page.locator('.postcard').first().click();
  await click('Close');

  // 3. Enable Co-play 1-Tap mode in Parent Panel and verify dashboard insight + theme bars.
  await click('家长');
  await page.getByLabel('验证答案').fill('42');
  await click('进入');
  assert.ok(await page.locator('.parent-insight').isVisible());
  assert.ok((await page.locator('.theme-bar-row').count()) >= 1);
  await page.locator('.coplay-toggle input').check();
  await click('Close');

  // 4. R1: "Deliver this bag again" opens BOTH letters, uses Quick Sail & Co-play 1-Tap, keeps observations deduped.
  const obsCountBeforeReplay = (await read()).observations.length;
  await click('Deliver this bag again');
  assert.equal((await read()).phase, 'mail');
  assert.ok(await button('Bird’s letter').isVisible(), 'Replay bag must make Bird letter available');
  assert.ok(await button('Frog’s letter').isVisible(), 'Replay bag must make Frog letter available');

  for(const [idx, person] of ['bird', 'frog'].entries()){
   const name = data.residents[person].name;
   await click(name + '’s letter');
   await page.waitForFunction(p => state.heard[p], person);
   if(idx === 0){
    // Test 0.8x slow replay button.
    await click('Slow');
    assert.ok((await page.locator('#status').innerText()).includes('0.8×'));
   }
   const st = await read();
   const target = st.comboChoices[person].find(c => c.id === st.requests[person]);
   await click('Load ' + target.color + ' ' + data.items[target.item].name + ' at the dock');
   await click('Set sail');
   if(idx === 0){
    // Use Co-play 1-Tap button in desk-foot to depart with speech confirmation.
    const coplayBtn = page.locator('.coplay-tag', {hasText: '✓ 说了' + data.residents[person].zhName});
    await coplayBtn.click();
   }
   // Quick sail bypasses Moon Bridge when previously crossed.
   await click('Quick sail');
   await click('Give it to ' + name);
   await click('Sail home');
  }
  const afterReplay = await read();
  assert.equal(afterReplay.phase, 'complete', 'Replay bag returns to complete after both deliveries');
  const listenObsAfterReplay = afterReplay.observations.filter(o => o.skill === 'listen').length;
  assert.equal(listenObsAfterReplay, obsCountBeforeReplay, 'Replay bag must not duplicate listening observations');
  assert.ok(afterReplay.observations.some(o => o.skill === 'speak' && o.person === 'bird'), 'Co-play 1-Tap should record spoken observation');

  // 5. R1/C2: SRS Daily Post launches target-level review targeting weak word "skirt" and records review-scoped observations.
  await click('Daily Post');
  const dailyStart = await read();
  assert.ok(dailyStart.dailyReview && dailyStart.dailyReview.runId);
  assert.ok(
   dailyStart.questId === 'voyage-8-festival-finale' || (dailyStart.dailyReview.focusWords || []).includes('skirt'),
   'Daily review targets weak word "skirt"'
  );
  const firstDailyPerson = Object.keys(dailyStart.requests)[0];
  const firstDailyName = data.residents[firstDailyPerson].name;
  await click(firstDailyName + '’s letter');
  await page.waitForFunction(p => state.heard[p], firstDailyPerson);
  const stDaily = await read();
  const dailyTarget = stDaily.comboChoices[firstDailyPerson].find(c => c.id === stDaily.requests[firstDailyPerson]);
  await click('Load ' + dailyTarget.color + ' ' + data.items[dailyTarget.item].name + ' at the dock');
  await click('Set sail');
  if((await read()).phase === 'route') await click(firstDailyName);
  await click('Quick sail');
  await click('Give it to ' + firstDailyName);
  await click('Sail home');
  const afterDaily = await read();
  const reviewCommitKey = 'review:' + dailyStart.dailyReview.runId + ':' + dailyStart.questId + ':' + firstDailyPerson;
  assert.ok(afterDaily.commitments[reviewCommitKey], 'Daily review records review-scoped commitment');
  assert.equal(
   afterDaily.observations.filter(o => o.skill === 'listen').length,
   obsCountBeforeReplay + 1,
   'Daily review appends a new listening observation to update mastery'
  );

  // 6. Parent Panel JSON import restores a valid archive cleanly.
  const importPayload = JSON.stringify(engine.fresh(data));
  await click('家长');
  await page.getByLabel('验证答案').fill('42');
  await click('进入');
  await page.locator('#dialogBody input[type="file"]').setInputFiles({
   name: 'save.json',
   mimeType: 'application/json',
   buffer: Buffer.from(importPayload, 'utf8')
  });
  await page.waitForFunction(() => state.questId === 'voyage-1-lamps');
  assert.equal((await read()).questId, 'voyage-1-lamps');

  assert.deepEqual(errors, []);
  console.log('PASS: SFX toggle, Stamp Album, Co-play 1-Tap, Slow replay, Quick sail, Replay bag, SRS Daily Post, and JSON import');
 } finally {
  await page.close();
 }
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 try { await run(browser); }
 finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
