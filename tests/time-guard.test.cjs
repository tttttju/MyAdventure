'use strict';
const assert = require('node:assert/strict');
const {
 STORAGE_KEY,
 DEFAULT_CONFIG,
 createTimeGuard
} = require('../src/time-guard.js');

function makeClock(startIso = '2026-12-31T09:00:00'){
 let wall = Date.parse(startIso);
 let mono = 1000;
 return {
  now: () => wall,
  mono: () => mono,
  advance(ms){ wall += ms; mono += ms; },
  jumpWall(deltaMs){ wall += deltaMs; },
  advanceMonoOnly(ms){ mono += ms; },
  setWall(iso){ wall = Date.parse(iso); }
 };
}

function makeMemoryStorage(){
 const map = new Map();
 return {
  map,
  load: k => (map.has(k) ? map.get(k) : null),
  save: (k, v) => { map.set(k, String(v)); return true; }
 };
}

// Helper: advance active gameplay smoothly while keeping child active
function playMinutes(guard, clock, minutes, stepMs = 5000){
 const totalMs = Math.round(minutes * 60000);
 let elapsed = 0;
 while(elapsed < totalMs){
  const step = Math.min(stepMs, totalMs - elapsed);
  clock.advance(step);
  guard.noteActivity();
  guard.tick();
  elapsed += step;
 }
}

// 1. Default config verification (15m session, 10m cooldown, 60m daily, 2m idle)
assert.equal(DEFAULT_CONFIG.enabled, true);
assert.equal(DEFAULT_CONFIG.sessionLimitMin, 15);
assert.equal(DEFAULT_CONFIG.cooldownMin, 10);
assert.equal(DEFAULT_CONFIG.dailyLimitMin, 60);
assert.equal(DEFAULT_CONFIG.idlePauseSec, 120);
assert.equal(DEFAULT_CONFIG.warningLeadMin, 2);
assert.equal(DEFAULT_CONFIG.softLandingMaxWaitMs, 6000);

// 2. Advance warning at 13m -> soft landing while audio speaks -> locks at 15m -> 10m rest -> unlocks
{
 const clock = makeClock('2026-12-31T09:00:00');
 const storage = makeMemoryStorage();
 let speaking = false;
 const warnings = [];
 const locks = [];
 const unlocks = [];
 const guard = createTimeGuard({
  now: clock.now,
  monotonicNow: clock.mono,
  storage,
  isAudioSpeaking: () => speaking,
  onWarning: w => warnings.push(w),
  onLock: s => locks.push(s),
  onUnlock: s => unlocks.push(s)
 });

 // While on opening invite dialog, time must NOT accumulate
 guard.setPauseReason('invite', true);
 clock.advance(5 * 60000);
 guard.tick();
 assert.equal(guard.getSnapshot().sessionMs, 0);
 assert.equal(guard.getSnapshot().dailyMs, 0);
 assert.equal(guard.getSnapshot().status, 'paused');

 // Click Play -> release invite pause
 guard.setPauseReason('invite', false);
 assert.equal(guard.getSnapshot().status, 'playing');

 // Play 12m55s -> no warning yet
 playMinutes(guard, clock, 12 + 55 / 60);
 assert.equal(warnings.length, 0);
 assert.equal(guard.isLocked(), false);

 // Cross 13m00s -> gentle session warning emitted exactly once
 playMinutes(guard, clock, 10 / 60);
 assert.equal(warnings.length, 1);
 assert.equal(warnings[0].type, 'session');
 assert.equal(warnings[0].remainingMin, 2);

 // Play up to 14m55s, then start audio speaking right as 15m00s hits
 playMinutes(guard, clock, 1 + 50 / 60);
 assert.equal(guard.isLocked(), false);
 speaking = true;
 clock.advance(5000);
 guard.tick();
 // Must wait for current sentence (soft_landing), NOT hard-cut audio immediately!
 assert.equal(guard.getSnapshot().status, 'soft_landing');
 assert.equal(guard.isLocked(), false);
 assert.equal(locks.length, 0);

 // 2 seconds later, voice clip finishes -> notifyAudioIdle locks immediately!
 clock.advance(2000);
 speaking = false;
 guard.notifyAudioIdle();
 assert.equal(guard.isLocked(), true);
 assert.equal(guard.getSnapshot().status, 'session_rest');
 assert.equal(guard.getSnapshot().restRemainingMin, 10);
 assert.equal(locks.length, 1);
 assert.equal(locks[0].lockReason, 'session_rest');

 // Reload page after 4 minutes -> STILL locked with 6 minutes remaining (cannot bypass by reload!)
 clock.advance(4 * 60000);
 const reloaded = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 assert.equal(reloaded.isLocked(), true);
 assert.equal(reloaded.getSnapshot().status, 'session_rest');
 assert.equal(reloaded.getSnapshot().restRemainingMin, 6);

 // After remaining 6 minutes pass -> rest automatically clears and sessionMs resets to 0
 clock.advance(6 * 60000);
 reloaded.tick();
 assert.equal(reloaded.isLocked(), false);
 assert.equal(reloaded.getSnapshot().status, 'playing');
 assert.equal(reloaded.getSnapshot().sessionMs, 0);
 assert.equal(reloaded.getSnapshot().dailyPlayedMin, 15);
}

// 3. Soft landing fallback cap (6s): if audio hangs, lock still fires at 6s
{
 const clock = makeClock('2026-12-31T10:00:00');
 const storage = makeMemoryStorage();
 const guard = createTimeGuard({
  now: clock.now,
  monotonicNow: clock.mono,
  storage,
  isAudioSpeaking: () => true
 });
 playMinutes(guard, clock, 15);
 assert.equal(guard.getSnapshot().status, 'soft_landing');
 clock.advance(5000);
 guard.tick();
 assert.equal(guard.getSnapshot().status, 'soft_landing');
 clock.advance(1000);
 guard.tick();
 assert.equal(guard.getSnapshot().status, 'session_rest');
 assert.equal(guard.isLocked(), true);
}

// 4. Short break (< 10m) preserves sessionMs; full break (>= 10m) resets sessionMs
{
 const clock = makeClock('2026-12-31T11:00:00');
 const storage = makeMemoryStorage();
 const guard = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 playMinutes(guard, clock, 10);
 assert.equal(guard.getSnapshot().sessionPlayedMin, 10);

 // Leave app / hide tab for 4 minutes (< 10m cooldown)
 guard.setPauseReason('hidden', true);
 clock.advance(4 * 60000);
 guard.setPauseReason('hidden', false);
 assert.equal(guard.getSnapshot().sessionPlayedMin, 10);

 // Play 5 more minutes -> hits 15m continuous cap!
 playMinutes(guard, clock, 5);
 assert.equal(guard.getSnapshot().status, 'session_rest');

 // Unlock early via parent, play 8 minutes, then pause for full 10 minutes
 guard.endRestEarly();
 assert.equal(guard.isLocked(), false);
 playMinutes(guard, clock, 8);
 assert.equal(guard.getSnapshot().sessionPlayedMin, 8);
 guard.setPauseReason('manual_pause', true);
 clock.advance(10 * 60000);
 guard.setPauseReason('manual_pause', false);
 // Session resets to 0 after full 10m rest, while daily time keeps all 23 minutes
 assert.equal(guard.getSnapshot().sessionMs, 0);
 assert.equal(guard.getSnapshot().dailyPlayedMin, 23);
}

// 5. Idle auto-pause (2m) freezes counting and resumes on activity
{
 const clock = makeClock('2026-12-31T12:00:00');
 const storage = makeMemoryStorage();
 const guard = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 playMinutes(guard, clock, 3);
 assert.equal(guard.getSnapshot().sessionPlayedMin, 3);

 // No user activity for 125 seconds (ticking every 5s)
 for(let i = 0; i < 25; i++){
  clock.advance(5000);
  guard.tick();
 }
 assert.equal(guard.getSnapshot().status, 'paused');
 assert.ok(guard.getSnapshot().pauseReasons.includes('idle'));
 const frozenDaily = guard.getSnapshot().dailyMs;

 // Another 5 minutes idle -> zero extra play time charged!
 for(let i = 0; i < 60; i++){
  clock.advance(5000);
  guard.tick();
 }
 assert.equal(guard.getSnapshot().dailyMs, frozenDaily);

 // Child taps screen -> immediately resumes
 guard.noteActivity();
 assert.equal(guard.getSnapshot().status, 'playing');
}

// 6. Daily 60-minute limit, parent +15m extension, and midnight rollover archival
{
 const clock = makeClock('2026-12-31T14:00:00');
 const storage = makeMemoryStorage();
 const warnings = [];
 const guard = createTimeGuard({
  now: clock.now,
  monotonicNow: clock.mono,
  storage,
  onWarning: w => warnings.push(w)
 });

 // 3 full 15m sessions with 10m rests between them = 45m
 for(let s = 0; s < 3; s++){
  playMinutes(guard, clock, 15);
  assert.equal(guard.getSnapshot().status, 'session_rest');
  clock.advance(10 * 60000);
  guard.tick();
  assert.equal(guard.getSnapshot().status, 'playing');
 }
 assert.equal(guard.getSnapshot().dailyPlayedMin, 45);

 // 4th session: at 13m (daily 58m) -> daily warning fires (not session warning)
 warnings.length = 0;
 playMinutes(guard, clock, 13.1);
 assert.equal(warnings.length, 1);
 assert.equal(warnings[0].type, 'daily');

 // Finish final 2 minutes -> hits 60m daily_limit (takes priority over session_rest!)
 playMinutes(guard, clock, 2);
 assert.equal(guard.getSnapshot().status, 'daily_limit');
 assert.equal(guard.getSnapshot().lockReason, 'daily_limit');
 assert.equal(guard.getSnapshot().dailyPlayedMin, 60);

 // Parent grants +15 minutes -> immediately unlocked and session reset for a fresh 15m block
 guard.grantExtraDaily(15);
 assert.equal(guard.isLocked(), false);
 assert.equal(guard.getSnapshot().dailyLimitMs, 75 * 60000);
 assert.equal(guard.getSnapshot().sessionMs, 0);

 playMinutes(guard, clock, 15);
 assert.equal(guard.getSnapshot().status, 'daily_limit');
 assert.equal(guard.getSnapshot().dailyPlayedMin, 75);

 // Next calendar day -> resets daily counters and archives 2026-12-31 in recentDays
 clock.setWall('2027-01-01T08:00:00');
 clock.advanceMonoOnly(1000);
 guard.tick();
 assert.equal(guard.isLocked(), false);
 assert.equal(guard.getSnapshot().dateKey, '2027-01-01');
 assert.equal(guard.getSnapshot().dailyMs, 0);
 assert.equal(guard.getSnapshot().recentDays.length, 1);
 assert.equal(guard.getSnapshot().recentDays[0].date, '2026-12-31');
 assert.equal(guard.getSnapshot().recentDays[0].minutes, 75);
}

// 7. Clock rollback protection: rolling system clock backward NEVER resets dailyMs or bypasses rest
{
 const clock = makeClock('2026-12-31T16:00:00');
 const storage = makeMemoryStorage();
 const guard = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 playMinutes(guard, clock, 15);
 assert.equal(guard.getSnapshot().status, 'session_rest');
 assert.equal(guard.getSnapshot().restRemainingMin, 10);

 // Roll clock back 2 days!
 clock.jumpWall(-48 * 3600 * 1000);
 clock.advanceMonoOnly(1000);
 guard.tick();
 assert.equal(guard.isLocked(), true);
 assert.equal(guard.getSnapshot().status, 'session_rest');
 assert.equal(guard.getSnapshot().dailyPlayedMin, 15);
 assert.equal(guard.getSnapshot().restRemainingMin, 10);

 // Reload with rolled-back clock: STILL locked!
 const reloaded = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 assert.equal(reloaded.isLocked(), true);
 assert.equal(reloaded.getSnapshot().dailyPlayedMin, 15);
}

// 8. Cross-tab storage sync merges conservatively & parent disable/enable toggle works
{
 const clock = makeClock('2026-12-31T18:00:00');
 const storage = makeMemoryStorage();
 const tabA = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});
 const tabB = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage});

 playMinutes(tabA, clock, 10);
 tabA.flush();
 tabB.syncFromStorage();
 assert.equal(tabB.getSnapshot().dailyPlayedMin, 10);
 assert.equal(tabB.getSnapshot().sessionPlayedMin, 10);

 // Parent disables guard -> no lock even at 60m; re-enables -> locks cleanly
 tabA.setConfig({enabled: false});
 assert.equal(tabA.getSnapshot().status, 'disabled');
 tabA.setConfig({enabled: true, cooldownMin: 5, sessionLimitMin: 15, dailyLimitMin: 60});
 assert.equal(tabA.getSnapshot().config.cooldownMin, 5);
 tabA.resetToday();
 assert.equal(tabA.getSnapshot().dailyMs, 0);
 assert.equal(tabA.getSnapshot().sessionMs, 0);
 tabB.syncFromStorage();
 assert.equal(tabB.getSnapshot().dailyMs, 0);
 assert.equal(tabB.getSnapshot().sessionMs, 0);
}

// 9. Exempt mode (preview / lab) never locks
{
 const clock = makeClock('2026-12-31T19:00:00');
 const storage = makeMemoryStorage();
 const guard = createTimeGuard({now: clock.now, monotonicNow: clock.mono, storage, exempt: true});
 playMinutes(guard, clock, 90);
 assert.equal(guard.isLocked(), false);
 assert.equal(guard.getSnapshot().status, 'exempt');
}

console.log('PASS: time-guard state machine, 15m/10m/60m rules, soft landing, idle pause, rollback guard & cross-tab sync');
