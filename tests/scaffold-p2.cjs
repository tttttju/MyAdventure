'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const engine = require('../src/state.js');
const data = engine.DEFAULT_QUESTS;

const url = process.env.GAME_URL || 'http://127.0.0.1:8793/';
const quest7 = data.quests.find(q => q.id === 'voyage-7-dance-shoes');
const quest5 = data.quests.find(q => q.id === 'voyage-5-jackets');

const listen = (level, questId = 'voyage-1-lamps') => ({recordVersion: 2, skill:'listen', level, questId, word:'red'});
const speak = (level, questId = 'voyage-1-lamps') => ({recordVersion: 2, skill:'speak', level, questId, word:'duck'});

function fadedTrip(){
 const seed = engine.fresh(data);
 seed.completedQuests = ['voyage-1-lamps','voyage-2-hats','voyage-3-frog-bag','voyage-4-bird-invitation','voyage-5-jackets','voyage-6-costumes','voyage-7-dance-shoes'];
 seed.observations = [listen('independent'), listen('independent'), speak('independent'), speak('independent')];
 return engine.startDelivery(seed, quest7);
}

async function stubAudio(page){
 await page.evaluate(() => {
  window.__voiceLog = [];
  let stubId = 0;
  GameAudio.play = function(key, failed, finished, opts = {}){
   const playId = 'stub-' + (++stubId);
   window.__voiceLog.push(key);
   finished?.();
   opts?.onResult?.({playId, role: opts?.role || 'prompt', source: 'mp3', status: 'completed'});
   return playId;
  };
 });
}
const readLog = page => page.evaluate(() => window.__voiceLog.splice(0));
const click = (page, name) => page.getByRole('button', {name, exact:true}).click();

async function seed(page, state){
 await page.goto(url);
 await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [engine.SAVE_KEY, state]);
 await page.reload();
 await page.getByRole('button', {name:'Play', exact:true}).waitFor();
}

async function checkFade(browser){
 const trip = fadedTrip();
 const page = await browser.newPage({viewport:{width:1060, height:760}});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 page.on('response', r => { if(r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
 try {
  await seed(page, trip);
  await stubAudio(page);
  await click(page, 'Play');
  await page.locator('#dialog').waitFor({state:'hidden'});

  // Faded mail: invitation voice once, then English guide only, Chinese subtitle hidden behind tap-to-show.
  assert.deepEqual(await readLog(page), ['zh-invite', quest7.voices.mail], 'Faded mail must not auto-play Chinese');
  const subtitle = page.locator('#promptZh');
  const peek = page.locator('#promptPeek');
  assert.equal(await subtitle.isVisible(), false);
  assert.equal(await peek.isVisible(), true);
  assert.equal(await peek.innerText(), '点按看中文');
  assert.equal(await peek.getAttribute('aria-expanded'), 'false');
  const mailZh = await page.evaluate(() => phaseCopy()[3]);
  await peek.click();
  assert.equal(await subtitle.isVisible(), true);
  assert.equal(await subtitle.innerText(), mailZh);
  assert.equal(await peek.getAttribute('aria-expanded'), 'true');
  await peek.click();
  assert.equal(await subtitle.isVisible(), false);

  // Parent panel explains the derived scaffold status.
  await click(page, '家长');
  await page.getByLabel('验证答案').fill('42');
  await click(page, '进入');
  const scaffoldLine = page.locator('.scaffold-status');
  assert.equal(await scaffoldLine.isVisible(), true);
  const scaffoldText = await scaffoldLine.innerText();
  assert(scaffoldText.includes('开信装货 2/2') && scaffoldText.includes('选路表达 2/2'), scaffoldText);
  assert(scaffoldText.includes('当前阶段中文字幕已收起'), scaffoldText);
  await click(page, 'Close');

  // Faded load: no zh-load prelude; English letter then English guide only.
  await page.locator('#choices .action.letter').first().click();
  const requestKey = quest7.voices.messages.bird[trip.requests.bird];
  assert.deepEqual(await readLog(page), [requestKey, quest7.voices.load], 'Faded load skips zh-load and falls back to English guidance');
  assert.equal(await subtitle.isVisible(), false);
  assert.equal(await peek.isVisible(), true, 'Tapping a letter resets the per-phase peek state');

  // Faded route: only Captain Where to?, subtitle still tap-to-show.
  await page.locator('#choices .action:not(.primary):has(.cargo-art)').first().click();
  await click(page, 'Set sail');
  assert.deepEqual(await readLog(page), ['where']);
  assert.equal(await subtitle.isVisible(), false);
  assert.equal(await peek.isVisible(), true);
  await peek.click();
  assert.equal(await subtitle.isVisible(), true);
  assert.equal(await subtitle.innerText(), '说出目的地，由家长确认，也可以直接点头像指路。');
  assert((await page.locator('#choices .action-zh').count()) > 0, 'Button sub-labels are outside P2 fade scope');

  // Daily review restores the Chinese subtitle and default Chinese voice automatically.
  await page.evaluate(() => {
   state.dailyReview = {date:'2026-12-20', runId:1, questId:state.questId, focusWords:[], challenge:false, returnQuest:state.questId};
   update();
  });
  assert.equal(await page.evaluate(() => GameState.scaffoldStatus(state, questData, state.phase).reason), 'review');
  assert.equal(await subtitle.isVisible(), true);
  assert.equal(await peek.isVisible(), false);
  await page.evaluate(() => sayDefaultGuidance());
  assert.deepEqual(await readLog(page), ['zh-route', 'where']);
  assert.deepEqual(errors, []);
  console.log('PASS: faded mail/load/route hide Chinese subtitle behind tap-to-show, stop auto Chinese voices, and return for review');
 } finally { await page.close(); }
}

async function checkNewType(browser){
 const base = engine.fresh(data);
 base.completedQuests = ['voyage-1-lamps','voyage-2-hats','voyage-3-frog-bag','voyage-4-bird-invitation'];
 base.observations = [listen('independent'), listen('independent'), speak('independent'), speak('independent')];
 const trip = engine.startDelivery(base, quest5);
 const page = await browser.newPage({viewport:{width:320, height:650}, hasTouch:true, reducedMotion:'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 try {
  await seed(page, trip);
  await stubAudio(page);
  const start = page.getByRole('button', {name:'Play', exact:true});
  await start.tap();
  await page.locator('#dialog').waitFor({state:'hidden'});

  // First appearance of combo_delivery restores Chinese subtitle and auto Chinese voice.
  assert.equal(await page.evaluate(() => GameState.scaffoldStatus(state, questData, state.phase).reason), 'new_type');
  assert.deepEqual(await readLog(page), ['zh-invite', 'zh-mail', 'guide-mail']);
  const subtitle = page.locator('#promptZh');
  assert.equal(await subtitle.isVisible(), true);
  assert.equal(await page.locator('#promptPeek').isVisible(), false);
  const style = await subtitle.evaluate(el => ({fontSize:parseFloat(getComputedStyle(el).fontSize), display:getComputedStyle(el).display}));
  assert(style.fontSize >= 12 && style.display !== 'none');
  assert.deepEqual(errors, []);
  console.log('PASS: first new question type restores Chinese scaffold on 320px reduced-motion viewport');
 } finally { await page.close(); }
}

async function checkMobilePeek(browser){
 const trip = fadedTrip();
 const page = await browser.newPage({viewport:{width:320, height:650}, hasTouch:true, reducedMotion:'reduce'});
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 try {
  await seed(page, trip);
  await stubAudio(page);
  await page.getByRole('button', {name:'Play', exact:true}).tap();
  await page.locator('#dialog').waitFor({state:'hidden'});
  const subtitle = page.locator('#promptZh');
  const peek = page.locator('#promptPeek');
  assert.equal(await subtitle.isVisible(), false);
  assert.equal(await peek.isVisible(), true);
  const peekStyle = await peek.evaluate(el => ({fontSize:parseFloat(getComputedStyle(el).fontSize), visibility:getComputedStyle(el).visibility}));
  assert(peekStyle.fontSize >= 12);
  await peek.tap();
  assert.equal(await subtitle.isVisible(), true);
  const zhStyle = await subtitle.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert(zhStyle >= 12);
  assert.deepEqual(errors, []);
  console.log('PASS: tap-to-show Chinese subtitle stays readable at 320px with reduced motion');
 } finally { await page.close(); }
}

(async () => {
 const browser = await chromium.launch({channel:'chrome'});
 try {
  await checkFade(browser);
  await checkNewType(browser);
  await checkMobilePeek(browser);
 } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });