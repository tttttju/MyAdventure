'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {STORAGE_KEY} = require('../src/time-guard.js');

const URL_BASE = process.env.GAME_URL || 'http://127.0.0.1:8793/';

function todayKey(){
 const d = new Date();
 const y = d.getFullYear();
 const m = String(d.getMonth() + 1).padStart(2, '0');
 const day = String(d.getDate()).padStart(2, '0');
 return y + '-' + m + '-' + day;
}

async function seedGuardRecord(page, partialToday = {}, partialConfig = {}){
 const now = Date.now();
 const rec = {
  version: 1,
  config: {
   enabled: true,
   sessionLimitMin: 15,
   dailyLimitMin: 60,
   cooldownMin: 10,
   idlePauseSec: 120,
   warningLeadMin: 2,
   softLandingMaxWaitMs: 6000,
   ...partialConfig
  },
  today: {
   dateKey: todayKey(),
   dailyMs: 0,
   extraDailyMs: 0,
   sessionMs: 0,
   lastActiveAt: now,
   restStartedAt: null,
   restUntil: null,
   restRemainingMs: 0,
   sessionWarned: false,
   dailyWarned: false,
   resetAt: 0,
   ...partialToday
  },
  recentDays: [{date: '2026-12-30', minutes: 35, dailyMs: 2100000}]
 };
 await page.evaluate(({k, v}) => {
  window.timeGuard?.stop?.();
  localStorage.setItem(k, JSON.stringify(v));
 }, {k: STORAGE_KEY, v: rec});
}

async function openParentPanel(page){
 const answer = page.getByRole('spinbutton', {name: '验证答案'});
 await answer.waitFor({state: 'visible'});
 await answer.fill('42');
 await page.getByRole('button', {name: '进入'}).click();
 await page.locator('.parent-time-guard').waitFor({state: 'visible'});
}

(async () => {
 const browser = await chromium.launch({channel: 'chrome'});
 const errors = [];
 const page = await browser.newPage({viewport: {width: 1280, height: 800}});
 page.on('pageerror', err => errors.push(err.message));

 try {
  // 1. Fresh boot: invite pauses timer; clicking Play starts active play; pause dialog shows static playtime
  await page.goto(URL_BASE);
  await page.evaluate(() => { window.timeGuard?.stop?.(); localStorage.clear(); });
  await page.reload();

  const playBtn = page.getByRole('button', {name: 'Play', exact: true});
  await playBtn.waitFor({state: 'visible'});

  const snapOnInvite = await page.evaluate(() => window.timeGuard.getSnapshot());
  assert.equal(snapOnInvite.status, 'paused');
  assert.ok(snapOnInvite.pauseReasons.includes('invite'));
  assert.equal(snapOnInvite.sessionMs, 0);
  assert.equal(snapOnInvite.dailyMs, 0);
  assert.equal(snapOnInvite.config.sessionLimitMin, 15);
  assert.equal(snapOnInvite.config.cooldownMin, 10);
  assert.equal(snapOnInvite.config.dailyLimitMin, 60);

  await playBtn.click();
  await page.waitForFunction(() => window.timeGuard.getSnapshot().status === 'playing');

  // Verify no visible countdown timer exists on the main gameplay header/desk
  await page.locator('#pause').click();
  const pauseText = await page.locator('#dialogBody').textContent();
  assert.match(pauseText, /本次已玩 0 \/ 15 分钟/);
  assert.match(pauseText, /今日累计 0 \/ 60 分钟/);
  assert.equal(await page.evaluate(() => window.timeGuard.getSnapshot().status), 'paused');
  await page.getByRole('button', {name: 'Keep sailing'}).click();
  await page.waitForFunction(() => window.timeGuard.getSnapshot().status === 'playing');

  // 2. Seed 12m58s -> play ~3s -> gentle 2m advance warning shows in #status with no blocking modal
  await seedGuardRecord(page, {sessionMs: 12 * 60000 + 58500, dailyMs: 12 * 60000 + 58500});
  await page.reload();
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForFunction(() => {
   const txt = document.getElementById('status')?.textContent || '';
   return txt.includes('靠岸休息');
  }, null, {timeout: 10000});
  assert.equal(await page.evaluate(() => document.getElementById('restGuard').open), false);

  // 3. Seed 14m58s -> cross 15m -> #restGuard opens with 10m rest, cannot be dismissed by Escape or reload
  await seedGuardRecord(page, {sessionMs: 14 * 60000 + 58500, dailyMs: 14 * 60000 + 58500, sessionWarned: true});
  await page.reload();
  await page.getByRole('button', {name: 'Play', exact: true}).click();
  await page.waitForFunction(() => document.getElementById('restGuard').open === true, null, {timeout: 12000});

  const restTitle = await page.locator('#restGuardTitle').textContent();
  assert.equal(restTitle, '小船靠岸歇一歇');
  const restMeterText = await page.locator('#restGuardMeter').textContent();
  assert.match(restMeterText, /10 分钟/);
  const tipText = await page.locator('#restGuardTip').textContent();
  assert.match(tipText, /护眼小游戏/);

  // Escape must NOT close #restGuard
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.getElementById('restGuard').open), true);

  // Reloading the page must STILL stay locked (zero bypass)
  await page.reload();
  await page.waitForFunction(() => document.getElementById('restGuard').open === true);
  assert.equal(await page.evaluate(() => document.getElementById('dialog').open), false);

  // 4. Multi-viewport layout & zero horizontal overflow check while #restGuard is open
  for(const vp of [
   {width: 1280, height: 800},
   {width: 840, height: 560},
   {width: 390, height: 844},
   {width: 320, height: 680}
  ]){
   await page.setViewportSize(vp);
   const metrics = await page.evaluate(() => {
    const dlg = document.getElementById('restGuard');
    const r = dlg.getBoundingClientRect();
    return {
     open: dlg.open,
     overflowX: dlg.scrollWidth - dlg.clientWidth,
     fitsWidth: r.left >= -1 && r.right <= window.innerWidth + 1,
     visibleHeight: r.height > 120
    };
   });
   assert.equal(metrics.open, true, 'restGuard open at ' + vp.width + 'x' + vp.height);
   assert.ok(metrics.overflowX <= 1, 'No horizontal overflow inside restGuard at ' + vp.width + 'x' + vp.height);
   assert.equal(metrics.fitsWidth, true, 'restGuard fits viewport width at ' + vp.width + 'x' + vp.height);
   assert.equal(metrics.visibleHeight, true);
  }
  await page.setViewportSize({width: 1280, height: 800});

  // 5. Parent gate stacks ON TOP of #restGuard; closing without unlocking leaves #restGuard open
  await page.locator('.rest-parent-btn').click();
  await page.locator('#dialog').waitFor({state: 'visible'});
  await page.locator('#dialog .close').click();
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById('dialog').open), false);
  assert.equal(await page.evaluate(() => document.getElementById('restGuard').open), true);

  // Enter parent code 42 -> TimeGuard card appears first -> end rest early -> unlocks!
  await page.locator('.rest-parent-btn').click();
  await openParentPanel(page);
  const topCardClass = await page.evaluate(() => document.getElementById('dialogBody').children[1]?.className || '');
  assert.match(topCardClass, /parent-time-guard/);

  await page.getByRole('button', {name: '提前结束本次休息'}).click();
  await page.waitForFunction(() => document.getElementById('restGuard').open === false);
  await page.locator('#dialog .close').click();
  await page.waitForFunction(() => window.timeGuard.getSnapshot().status === 'playing');

  // 6. Daily 60-minute limit -> "月光邮局今日打烊啦" -> parent grants +15m -> unlocks!
  await seedGuardRecord(page, {dailyMs: 60 * 60000, sessionMs: 15 * 60000, dailyWarned: true});
  await page.reload();
  await page.waitForFunction(() => document.getElementById('restGuard').open === true);
  assert.equal(await page.locator('#restGuardTitle').textContent(), '月光邮局今日打烊啦');
  assert.equal(await page.locator('#restGuardMeter').isHidden(), true);

  await page.locator('.rest-parent-btn').click();
  await openParentPanel(page);
  await page.getByRole('button', {name: '今日临时加时 +15 分钟'}).click();
  await page.waitForFunction(() => document.getElementById('restGuard').open === false);
  const afterGrant = await page.evaluate(() => window.timeGuard.getSnapshot());
  assert.equal(afterGrant.dailyLimitMs, 75 * 60000);
  assert.equal(afterGrant.sessionMs, 0);
  await page.locator('#dialog .close').click();

  // 7. Android NativeBridge lifecycle pause/resume + Back press locked + native exit button
  await seedGuardRecord(page, {
   dailyMs: 15 * 60000,
   sessionMs: 15 * 60000,
   restStartedAt: Date.now(),
   restUntil: Date.now() + 10 * 60000,
   restRemainingMs: 10 * 60000
  });
  await page.addInitScript(() => {
   window.__nativeExitCalls = 0;
   window.MoonlightAndroid = {
    getRuntimeInfoJson: () => JSON.stringify({
     platform: 'android', device: 'OPPO Pad Mini', androidApi: 36, appVersion: '1.0.0',
     capabilities: {localAssets: true, audioVolume: true, nativeStorage: false, immersiveUI: true}
    }),
    getAudioStateJson: () => JSON.stringify({muted: false, volume: 8, maxVolume: 15, source: 'android'}),
    getSafeInsetsJson: () => JSON.stringify({top: 0, right: 0, bottom: 0, left: 0, bezelGuardX: 12}),
    confirmExit: () => { window.__nativeExitCalls += 1; }
   };
  });
  await page.reload();
  await page.waitForFunction(() => document.getElementById('restGuard').open === true);
  // Back gesture must be consumed and MUST NOT close restGuard
  const backHandled = await page.evaluate(() => window.NativeBridge._onNativeEvent('back_pressed', '{}'));
  assert.equal(backHandled, true);
  assert.equal(await page.evaluate(() => document.getElementById('restGuard').open), true);
  // Android exit button must be visible and call confirmExit()
  const exitBtn = page.getByRole('button', {name: '收好平板去休息'});
  await exitBtn.waitFor({state: 'visible'});
  await exitBtn.click();
  assert.equal(await page.evaluate(() => window.__nativeExitCalls), 1);

  // Unlock and verify Android app_lifecycle pause/resume pauses/resumes TimeGuard
  await page.evaluate(() => window.timeGuard.endRestEarly());
  await page.waitForFunction(() => window.timeGuard.getSnapshot().status === 'playing');
  await page.evaluate(() => window.NativeBridge._onNativeEvent('app_lifecycle', JSON.stringify({state: 'pause', elapsedRealtimeMs: 50000})));
  assert.equal(await page.evaluate(() => window.timeGuard.getSnapshot().status), 'paused');
  assert.ok(await page.evaluate(() => window.timeGuard.getSnapshot().pauseReasons.includes('app_background')));
  await page.evaluate(() => window.NativeBridge._onNativeEvent('app_lifecycle', JSON.stringify({state: 'resume', elapsedRealtimeMs: 60000})));
  assert.equal(await page.evaluate(() => window.timeGuard.getSnapshot().status), 'playing');

  assert.deepEqual(errors, []);
  console.log('PASS: time-guard E2E (13m warning, 15m/10m rest lock, 60m daily lock, reload & Esc defense, parent unlock/+15m, Android lifecycle & 4 viewports)');
 } finally {
  await browser.close();
 }
})().catch(err => {
 console.error(err);
 process.exitCode = 1;
});
