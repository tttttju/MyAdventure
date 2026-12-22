'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const data = require('../data/quests.json');
const {SAVE_KEY} = require('../src/state.js');

const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';

async function stubAudio(page){
 await page.evaluate(() => {
  window.__voiceLog = [];
  GameAudio.play = function(key, failed, finished){
   window.__voiceLog.push(key);
   finished?.();
  };
 });
}
const readLog = page => page.evaluate(() => window.__voiceLog.splice(0));
const click = (page, name) => page.getByRole('button', {name, exact:true}).click();

async function openParentPanel(page){
 await click(page, '家长');
 await page.getByLabel('验证答案').fill('42');
 await click(page, '进入');
}

async function checkScaffolds(browser){
 const page = await browser.newPage({viewport:{width:1060, height:760}});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
 try {
  await page.goto(url);
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => state.englishLevel), 'zero');

  // P1-4 / P1-6: zero level starts with the invitation voice, then Tangtang's Chinese guidance, then English content.
  assert.deepEqual(await readLog(page), ['zh-invite', 'zh-mail', 'guide-mail']);
  assert(await page.evaluate(() => state.memories.some(e => e.type === 'auto_guide' && e.phase === 'mail')));
  await page.evaluate(() => sayDefaultGuidance());
  assert.deepEqual(await readLog(page), ['zh-mail'], 'Later mail guidance stays Chinese without repeating the first-time prelude');

  // First load: Chinese operation voice before the resident letter; only operationHelp is recorded.
  await page.locator('#choices .action.letter').first().click();
  let log = await readLog(page);
  assert.equal(log.length, 2);
  assert.equal(log[0], 'zh-load');
  assert(log[1].startsWith('duck-') && log[1].endsWith('-lamp'), 'First-time load must still play the English letter: ' + log);
  const load = await page.evaluate(() => ({
   phase:state.phase, sender:state.sender, operationHelp:state.operationHelp,
   exposed:state.exposed, corrected:state.corrected,
   recorded:state.memories.some(e => e.type === 'auto_guide' && e.phase === 'load')
  }));
  assert.equal(load.phase, 'load');
  assert.equal(load.sender, 'duck');
  assert.equal(load.operationHelp.duck, true);
  assert(!load.exposed.duck && !load.corrected.duck, 'Auto operation voice must not count as an answer clue');
  assert(load.recorded);

  // Route and bridge: first entry plays Chinese then English; Tangtang guidance is Chinese-first.
  await page.locator('#choices .action:not(.primary):has(.cargo-art)').first().click();
  await click(page, 'Set sail');
  assert.deepEqual(await readLog(page), ['zh-route', 'where']);
  await click(page, 'Duck');
  log = await readLog(page);
  assert.deepEqual(log.slice(0, 2), ['zh-bridge', 'guide-bridge']);
  assert(await page.evaluate(() => state.memories.some(e => e.type === 'auto_guide' && e.phase === 'bridge')));

  // Deliver keeps the first-time Chinese prelude before the English guide.
  await readLog(page);
  await page.evaluate(() => {
   state.phase = 'bridge'; state.dest = 'duck'; state.sender = 'duck';
   state.cargo = state.requests.duck; state.crossing = null;
   arrive();
  });
  assert.deepEqual(await readLog(page), ['zh-deliver', 'guide-deliver']);
  assert(await page.evaluate(() => state.memories.some(e => e.type === 'auto_guide' && e.phase === 'deliver')));

  // Resident thanks always stays English; only Tangtang's prelude follows the level.
  await click(page, 'Give it to Duck');
  assert.deepEqual(await readLog(page), ['zh-thanks', 'duck-thanks']);
  assert(await page.evaluate(() => state.memories.some(e => e.type === 'auto_guide' && e.phase === 'thanks')));

  // Mismatch: first time Chinese then the resident's English request; later requests come first.
  await page.evaluate(() => {
   state.phase = 'deliver'; state.dest = 'duck'; state.sender = 'duck';
   state.cargo = state.requests.duck === 'red' ? 'blue' : 'red';
   update();
  });
  await click(page, 'Give it to Duck');
  log = await readLog(page);
  assert.equal(log.length, 2);
  assert.equal(log[0], 'zh-mismatch');
  assert(log[1].startsWith('duck-') && !log[1].startsWith('zh-'), 'Resident request stays English: ' + log);
  assert(await page.evaluate(() => state.phase === 'mismatch' && state.memories.some(e => e.type === 'auto_guide' && e.phase === 'mismatch')));

  // P1-7: parent panel exposes 零基础 / 会简单问答 and switching applies immediately.
  await openParentPanel(page);
  const levelSel = page.getByLabel('英语基础');
  assert.equal(await levelSel.inputValue(), 'zero');
  assert.deepEqual(await levelSel.locator('option').allInnerTexts(), ['零基础', '会简单问答']);
  await levelSel.selectOption('basic');
  assert.equal(await page.evaluate(() => state.englishLevel), 'basic');
  await click(page, 'Close');
  assert.equal(await page.locator('#promptZh').isVisible(), false);
  assert.equal(await page.locator('#choices .action-zh').count(), 0);

  // Basic level restores the English opening and English default guidance after reload.
  await page.reload();
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  assert.equal(await page.locator('#dialogTitle').innerText(), 'Moonlight Post');
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.deepEqual(await readLog(page), ['guide-mismatch']);
  assert.equal(await page.locator('#promptZh').isVisible(), false);
  assert.equal(await page.locator('#choices .action-zh').count(), 0);
  assert.equal(await page.evaluate(() => state.englishLevel), 'basic');

  // Switching back to zero brings the Chinese scaffolds back immediately and persists.
  await openParentPanel(page);
  await page.getByLabel('英语基础').selectOption('zero');
  await click(page, 'Close');
  assert.equal(await page.locator('#promptZh').isVisible(), true);
  assert((await page.locator('#choices .action-zh').count()) > 0);
  await page.reload();
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  assert.equal(await page.locator('#dialogTitle').innerText(), data.ui.invite.title);
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.deepEqual(await readLog(page), ['zh-invite', 'zh-mismatch']);
  assert.equal(await page.evaluate(() => state.englishLevel), 'zero');

  // A pre-P1 save without englishLevel migrates to the English-first level.
  await page.evaluate(key => {
   const saved = JSON.parse(JSON.stringify(state));
   delete saved.englishLevel;
   localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  assert.equal(await page.evaluate(() => state.englishLevel), 'basic');
  assert.equal(await page.locator('#dialogTitle').innerText(), 'Moonlight Post');
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await page.locator('#promptZh').isVisible(), false);

  // P1-7: starting a new trip keeps the parent's English level instead of silently returning to zero.
  await openParentPanel(page);
  await click(page, '重新开局');
  await click(page, 'Start again');
  await page.locator('#dialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => state.englishLevel), 'basic');
  assert.equal(await page.evaluate(() => state.questId), 'voyage-1-lamps');
  assert.equal(await page.locator('#promptZh').isVisible(), false);
  assert.equal(await page.locator('#choices .action-zh').count(), 0);

  // A damaged but readable save keeps its chosen level when rebuilt.
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({englishLevel:'basic'})), SAVE_KEY);
  await page.reload();
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  assert.equal(await page.evaluate(() => state.englishLevel), 'basic');
  assert.equal(await page.locator('#dialogTitle').innerText(), 'Moonlight Post');

  assert.deepEqual(errors, []);
 } finally { await page.close(); }
}

async function checkInvitePlayback(browser){
 const page = await browser.newPage({viewport:{width:1060, height:760}});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 try {
  await page.goto(url);
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  const outcome = await page.evaluate(() => {
   const log = [];
   const fake = {current:null, lastKey:null, finish:null};
   GameAudio.play = function(key, failed, finished){
    fake.current = null; // real play() stops whatever is still speaking
    log.push(key);
    fake.lastKey = key;
    if(key === 'zh-invite'){
     fake.current = {invite:true};
     fake.finish = () => { fake.current = null; finished?.(); };
     return;
    }
    finished?.();
   };
   Object.defineProperty(GameAudio, 'current', {configurable:true, get: () => fake.current});
   Object.defineProperty(GameAudio, 'lastKey', {configurable:true, get: () => fake.lastKey});

   // A: the invitation is still playing when the child presses Play — cut it, start the phase, never repeat it.
   inviteSpoken = false;
   playInviteVoice();
   const afterAuto = [...log];
   startFromInvite();
   const whilePlaying = log.slice(afterAuto.length);

   // B: the invitation already finished — Play goes straight to the phase.
   log.length = 0;
   inviteSpoken = true;
   startFromInvite();
   const afterSpoken = [...log];

   // C: autoplay was blocked — Play gives the invitation one playback, then hands over.
   log.length = 0;
   inviteSpoken = false;
   fake.current = null; fake.lastKey = null;
   startFromInvite();
   const blockedStart = [...log];
   const blockedWaiting = fake.current ? 'invite' : 'guidance';
   fake.finish?.();
   const blockedDone = [...log];
   return {afterAuto, whilePlaying, afterSpoken, blockedStart, blockedWaiting, blockedDone, spoken:inviteSpoken};
  });
  assert.deepEqual(outcome.afterAuto, ['zh-invite']);
  assert.equal(outcome.whilePlaying[0], 'zh-mail', 'Play cuts the invitation and starts the phase at once');
  assert(!outcome.whilePlaying.includes('zh-invite'), 'Starting while the invite clip plays must not replay it');
  assert.deepEqual(outcome.afterSpoken, ['zh-mail'], 'A finished invitation is not replayed on Play');
  assert.deepEqual(outcome.blockedStart, ['zh-invite'], 'A blocked autoplay still gets one playback');
  assert.equal(outcome.blockedWaiting, 'invite');
  assert.equal(outcome.blockedDone[0], 'zh-invite');
  assert(outcome.blockedDone.includes('zh-mail'), 'Phase guidance follows the single invitation playback');
  assert.equal(outcome.spoken, true);
  assert.deepEqual(errors, []);
  console.log('PASS: Play ends the invitation at once, never repeats it, and still plays it once when autoplay was blocked');
 } finally { await page.close(); }
}

async function checkIdleHelp(browser, viewport, reducedMotion){
 const page = await browser.newPage({viewport, hasTouch:viewport.width <= 420, reducedMotion:reducedMotion ? 'reduce' : 'no-preference'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 try {
  await page.goto(url);
  await page.getByRole('button', {name:'Play', exact:true}).waitFor();
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});
  await page.waitForFunction(() => {
   const help = document.querySelector('#help');
   if(!help.classList.contains('idle-hint')) return false;
   if(matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
   return document.querySelector('#partner img').getAnimations().some(a => a.id === 'tangtang');
  }, null, {timeout:13000});
  const style = await page.locator('#help').evaluate(el => {
   const css = getComputedStyle(el);
   return {animationName:css.animationName, boxShadow:css.boxShadow, background:css.backgroundColor};
  });
  assert.notEqual(style.boxShadow, 'none');
  assert.notEqual(style.background, 'rgba(0, 0, 0, 0)');
  const tangtang = await page.locator('#partner img').evaluate(el => el.getAnimations().map(a => a.id));
  if(reducedMotion){
   assert.equal(style.animationName, 'none');
   assert(!tangtang.includes('tangtang'), 'Reduced motion keeps the hint static without shaking Tangtang');
  } else {
   assert(style.animationName.includes('helpBreathe'), 'Help button breathes: ' + style.animationName);
   assert(tangtang.includes('tangtang'), 'Tangtang gently peeks when the child is stuck');
  }

  // Any tap clears the hint and restarts the quiet timer.
  await page.mouse.click(8, 8);
  assert.equal(await page.evaluate(() => document.querySelector('#help').classList.contains('idle-hint')), false);
  if(!reducedMotion) await page.waitForTimeout(80);
  assert.deepEqual(errors, []);
 } finally { await page.close(); }
}

(async () => {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  await checkScaffolds(browser);
  await checkInvitePlayback(browser);
  await checkIdleHelp(browser, {width:1060, height:760}, false);
  await checkIdleHelp(browser, {width:320, height:650}, true);
  console.log('PASS: first-time Chinese operation audio, idle Tangtang help, English-first toggle and old-save migration');
 } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });