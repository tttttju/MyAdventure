'use strict';
(function(global){
 const STORAGE_KEY = 'moonlight-post-time-guard-v1';
 const SESSION_OPTIONS = Object.freeze([10, 15, 20, 30]);
 const COOLDOWN_OPTIONS = Object.freeze([5, 10, 15]);
 const DAILY_OPTIONS = Object.freeze([30, 45, 60, 90]);
 const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  sessionLimitMin: 15,
  dailyLimitMin: 60,
  cooldownMin: 10,
  idlePauseSec: 120,
  warningLeadMin: 2,
  softLandingMaxWaitMs: 6000
 });
 const MAX_TICK_DELTA_MS = 5000;
 const DEFAULT_TICK_INTERVAL_MS = 1000;
 const DEFAULT_PERSIST_INTERVAL_MS = 10000;
 const RECENT_DAYS_LIMIT = 7;

 function clampInt(val, min, max, fallback){
  const n = Math.round(Number(val));
  if(!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
 }

 function localDateKey(ms){
  const d = new Date(ms);
  if(!Number.isFinite(d.getTime())) return new Date().toLocaleDateString('sv-SE');
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
 }

 function sanitizeConfig(raw){
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
   enabled: src.enabled !== undefined ? Boolean(src.enabled) : DEFAULT_CONFIG.enabled,
   sessionLimitMin: clampInt(src.sessionLimitMin, 1, 180, DEFAULT_CONFIG.sessionLimitMin),
   dailyLimitMin: clampInt(src.dailyLimitMin, 5, 360, DEFAULT_CONFIG.dailyLimitMin),
   cooldownMin: clampInt(src.cooldownMin, 1, 60, DEFAULT_CONFIG.cooldownMin),
   idlePauseSec: clampInt(src.idlePauseSec, 15, 900, DEFAULT_CONFIG.idlePauseSec),
   warningLeadMin: clampInt(src.warningLeadMin, 0, 10, DEFAULT_CONFIG.warningLeadMin),
   softLandingMaxWaitMs: clampInt(src.softLandingMaxWaitMs, 0, 15000, DEFAULT_CONFIG.softLandingMaxWaitMs)
  };
 }

 function freshToday(dayKey){
  return {
   dateKey: dayKey,
   dailyMs: 0,
   extraDailyMs: 0,
   sessionMs: 0,
   lastActiveAt: null,
   restStartedAt: null,
   restUntil: null,
   restRemainingMs: 0,
   sessionWarned: false,
   dailyWarned: false,
   resetAt: 0
  };
 }

 function sanitizeRecentDays(list){
  if(!Array.isArray(list)) return [];
  const byDate = new Map();
  for(const row of list){
   if(!row || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) continue;
   const dailyMs = Math.max(0, Number(row.dailyMs) || Math.round((Number(row.minutes) || 0) * 60000));
   const minutes = Math.max(0, Math.round(dailyMs / 60000));
   if(dailyMs <= 0 && minutes <= 0) continue;
   const prev = byDate.get(row.date);
   if(!prev || dailyMs > prev.dailyMs){
    byDate.set(row.date, {date: row.date, minutes, dailyMs});
   }
  }
  return [...byDate.values()]
   .sort((a, b) => a.date.localeCompare(b.date))
   .slice(-RECENT_DAYS_LIMIT);
 }

 function sanitizeRecord(raw, curDay){
  const src = raw && typeof raw === 'object' ? raw : {};
  const config = sanitizeConfig(src.config);
  const t = src.today && typeof src.today === 'object' ? src.today : {};
  const dateKey = typeof t.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.dateKey) ? t.dateKey : curDay;
  const numOrZero = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
  const numOrNull = v => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);
  return {
   version: 1,
   config,
   today: {
    dateKey,
    dailyMs: numOrZero(t.dailyMs),
    extraDailyMs: numOrZero(t.extraDailyMs),
    sessionMs: numOrZero(t.sessionMs),
    lastActiveAt: numOrNull(t.lastActiveAt),
    restStartedAt: numOrNull(t.restStartedAt),
    restUntil: numOrNull(t.restUntil),
    restRemainingMs: numOrZero(t.restRemainingMs),
    sessionWarned: Boolean(t.sessionWarned),
    dailyWarned: Boolean(t.dailyWarned),
    resetAt: numOrZero(t.resetAt)
   },
   recentDays: sanitizeRecentDays(src.recentDays)
  };
 }

 function defaultStorage(env){
  if(env.storage) return env.storage;
  const bridge = 'nativeBridge' in env ? env.nativeBridge : (global.NativeBridge || null);
  const ls = 'localStorage' in env ? env.localStorage : (typeof localStorage !== 'undefined' ? localStorage : null);
  return {
   load(key){
    if(bridge?.storage?.isNativeAvailable?.()){
     const nativeRaw = bridge.storage.loadState(key);
     if(typeof nativeRaw === 'string' && nativeRaw.length) return nativeRaw;
    }
    try { return ls ? ls.getItem(key) : null; } catch { return null; }
   },
   save(key, raw){
    if(bridge?.storage?.isNativeAvailable?.()){
     return Boolean(bridge.storage.saveState(key, raw));
    }
    try {
     if(ls){ ls.setItem(key, raw); return true; }
    } catch {}
    return false;
   }
  };
 }

 function createTimeGuard(env = {}){
  const nowFn = typeof env.now === 'function' ? env.now : () => Date.now();
  const monoFn = typeof env.monotonicNow === 'function'
   ? env.monotonicNow
   : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : nowFn());
  const dateKeyFn = typeof env.dateKey === 'function' ? env.dateKey : localDateKey;
  const storage = defaultStorage(env);
  const storageKey = env.storageKey || STORAGE_KEY;
  const exempt = Boolean(env.exempt);
  const isAudioSpeaking = typeof env.isAudioSpeaking === 'function' ? env.isAudioSpeaking : () => false;
  const setTimer = env.setInterval || setInterval;
  const clearTimer = env.clearInterval || clearInterval;
  const tickIntervalMs = clampInt(env.tickIntervalMs, 100, 10000, DEFAULT_TICK_INTERVAL_MS);
  const persistIntervalMs = clampInt(env.persistIntervalMs, 500, 60000, DEFAULT_PERSIST_INTERVAL_MS);
  const maxTickDeltaMs = clampInt(env.maxTickDeltaMs, 500, 60000, MAX_TICK_DELTA_MS);

  const callbacks = {
   onWarning: typeof env.onWarning === 'function' ? env.onWarning : null,
   onLock: typeof env.onLock === 'function' ? env.onLock : null,
   onUnlock: typeof env.onUnlock === 'function' ? env.onUnlock : null,
   onChange: typeof env.onChange === 'function' ? env.onChange : null
  };

  const pauseReasons = new Set(
   Array.isArray(env.initialPauseReasons) ? env.initialPauseReasons.map(String).filter(Boolean) : []
  );
  let timerId = null;
  let stopped = false;
  let pendingSoftLock = null; // { reason, startedAtMono }
  let lastTickWall = nowFn();
  let lastTickMono = monoFn();
  let lastActivityMono = lastTickMono;
  let lastPersistMono = lastTickMono;
  let lastEmittedStatus = null;
  let lastEmittedRestMin = null;
  let dirty = false;

  let record = loadInitialRecord();

  function loadInitialRecord(){
   const nowMs = nowFn();
   const curDay = dateKeyFn(nowMs);
   let parsed = null;
   try {
    const raw = storage.load(storageKey);
    if(typeof raw === 'string' && raw.trim()) parsed = JSON.parse(raw);
   } catch {}
   const rec = sanitizeRecord(parsed, curDay);
   if(env.defaultConfig && !parsed){
    rec.config = sanitizeConfig({...rec.config, ...env.defaultConfig});
   }
   return rec;
  }

  function dailyLimitMs(){
   return record.config.dailyLimitMin * 60000 + (record.today.extraDailyMs || 0);
  }
  function sessionLimitMs(){
   return record.config.sessionLimitMin * 60000;
  }
  function cooldownMs(){
   return record.config.cooldownMin * 60000;
  }

  function archiveDay(dayObj){
   if(!dayObj || !dayObj.dateKey || (dayObj.dailyMs || 0) <= 0) return;
   const mins = Math.max(1, Math.round(dayObj.dailyMs / 60000));
   record.recentDays = sanitizeRecentDays([
    ...record.recentDays,
    {date: dayObj.dateKey, minutes: mins, dailyMs: dayObj.dailyMs}
   ]);
  }

  function reconcileDate(nowMs){
   const curDay = dateKeyFn(nowMs);
   if(curDay === record.today.dateKey) return false;
   if(curDay < record.today.dateKey){
    // Clock rolled back to an earlier calendar day: keep current totals intact so limits cannot be bypassed.
    return false;
   }
   archiveDay(record.today);
   record.today = freshToday(curDay);
   pendingSoftLock = null;
   return true;
  }

  function clearRestState(resetSession = true){
   record.today.restStartedAt = null;
   record.today.restUntil = null;
   record.today.restRemainingMs = 0;
   if(resetSession){
    record.today.sessionMs = 0;
    record.today.sessionWarned = false;
   }
  }

  function isDailyLocked(){
   if(exempt || !record.config.enabled) return false;
   return record.today.dailyMs >= dailyLimitMs();
  }

  function isSessionRestLocked(){
   if(exempt || !record.config.enabled) return false;
   if(isDailyLocked()) return false;
   return record.today.restRemainingMs > 0;
  }

  function currentLockReason(){
   if(isDailyLocked()) return 'daily_limit';
   if(isSessionRestLocked()) return 'session_rest';
   return null;
  }

  function reconcileOfflineGap(nowMs){
   let changed = reconcileDate(nowMs);
   const t = record.today;
   const cdMs = cooldownMs();

   // Case 1: active rest lock persisted across reload/background
   if(t.restRemainingMs > 0 || t.restUntil != null){
    const baseWall = t.lastActiveAt ?? t.restStartedAt ?? nowMs;
    const wallGap = nowMs - baseWall;
    if(wallGap < 0){
     // Clock rolled backward: preserve restRemainingMs and shift restUntil to prevent corruption.
     const rem = t.restRemainingMs > 0 ? Math.min(t.restRemainingMs, cdMs) : cdMs;
     t.restRemainingMs = rem;
     t.restUntil = nowMs + rem;
     t.lastActiveAt = nowMs;
     changed = true;
    } else {
     const remByGap = t.restRemainingMs > 0 ? Math.max(0, t.restRemainingMs - wallGap) : 0;
     const remByUntil = t.restUntil != null ? Math.max(0, t.restUntil - nowMs) : remByGap;
     const rem = Math.min(remByGap, remByUntil);
     if(rem <= 0){
      clearRestState(true);
      t.lastActiveAt = null;
      changed = true;
     } else {
      t.restRemainingMs = rem;
      t.restUntil = nowMs + rem;
      t.lastActiveAt = nowMs;
      changed = true;
     }
    }
    return changed;
   }

   // Case 2: not resting, check if offline/paused gap met cooldown threshold to reset continuous session
   if(t.sessionMs > 0 && t.lastActiveAt != null){
    const gap = nowMs - t.lastActiveAt;
    if(gap >= cdMs){
     t.sessionMs = 0;
     t.sessionWarned = false;
     t.lastActiveAt = null;
     changed = true;
    } else if(gap < 0){
     // Clock rolled backward: keep sessionMs intact and anchor lastActiveAt.
     t.lastActiveAt = nowMs;
     changed = true;
    }
   }
   return changed;
  }

  function flush(){
   lastPersistMono = monoFn();
   dirty = false;
   return storage.save(storageKey, JSON.stringify(record));
  }

  function flushIfDirty(){
   return dirty ? flush() : false;
  }

  function getSnapshot(){
   const dLimit = dailyLimitMs();
   const sLimit = sessionLimitMs();
   const t = record.today;
   const lockReason = currentLockReason();
   let status = 'playing';
   if(exempt) status = 'exempt';
   else if(!record.config.enabled) status = 'disabled';
   else if(lockReason) status = lockReason;
   else if(pendingSoftLock) status = 'soft_landing';
   else if(pauseReasons.size > 0) status = 'paused';

   const dailyRemainingMs = Math.max(0, dLimit - t.dailyMs);
   const sessionRemainingMs = Math.max(0, sLimit - t.sessionMs);
   const restRemainingMs = lockReason === 'session_rest' ? Math.max(0, t.restRemainingMs) : 0;

   return {
    enabled: record.config.enabled,
    exempt,
    status,
    lockReason,
    locked: Boolean(lockReason),
    pendingSoftLockReason: pendingSoftLock?.reason || null,
    pauseReasons: [...pauseReasons],
    config: {...record.config},
    dateKey: t.dateKey,
    sessionMs: t.sessionMs,
    sessionLimitMs: sLimit,
    sessionRemainingMs,
    sessionPlayedMin: Math.floor(t.sessionMs / 60000),
    dailyMs: t.dailyMs,
    dailyLimitMs: dLimit,
    dailyBaseLimitMs: record.config.dailyLimitMin * 60000,
    extraDailyMin: Math.round((t.extraDailyMs || 0) / 60000),
    dailyRemainingMs,
    dailyPlayedMin: Math.floor(t.dailyMs / 60000),
    restRemainingMs,
    restRemainingMin: restRemainingMs > 0 ? Math.max(1, Math.ceil(restRemainingMs / 60000)) : 0,
    recentDays: record.recentDays.map(d => ({...d}))
   };
  }

  function emitTransition(prevLockReason, forceChange = false){
   const snap = getSnapshot();
   const nextLockReason = snap.lockReason;
   const statusChanged = snap.status !== lastEmittedStatus;
   const restMinChanged = snap.restRemainingMin !== lastEmittedRestMin;
   lastEmittedStatus = snap.status;
   lastEmittedRestMin = snap.restRemainingMin;

   if(!prevLockReason && nextLockReason){
    callbacks.onLock?.(snap);
   } else if(prevLockReason && !nextLockReason){
    callbacks.onUnlock?.(snap);
   }
   if(forceChange || statusChanged || restMinChanged){
    callbacks.onChange?.(snap);
   }
   return snap;
  }

  function enterLock(reason, nowMs){
   const t = record.today;
   pendingSoftLock = null;
   t.lastActiveAt = nowMs;
   if(reason === 'daily_limit'){
    t.dailyMs = Math.max(t.dailyMs, dailyLimitMs());
    t.restStartedAt = null;
    t.restUntil = null;
    t.restRemainingMs = 0;
   } else {
    const cdMs = cooldownMs();
    t.sessionMs = Math.max(t.sessionMs, sessionLimitMs());
    t.restStartedAt = nowMs;
    t.restUntil = nowMs + cdMs;
    t.restRemainingMs = cdMs;
   }
   flush();
  }

  function requestLock(reason, nowMs, curMono){
   const speaking = Boolean(isAudioSpeaking());
   if(speaking && record.config.softLandingMaxWaitMs > 0){
    pendingSoftLock = {reason, startedAtMono: curMono};
    flush();
    return;
   }
   enterLock(reason, nowMs);
  }

  function tick(){
   if(stopped) return getSnapshot();
   const nowMs = nowFn();
   const curMono = monoFn();
   const rawMonoDelta = Math.max(0, curMono - lastTickMono);
   const wallDelta = nowMs - lastTickWall;
   lastTickMono = curMono;
   lastTickWall = nowMs;

   const prevLock = currentLockReason();
   const dateChanged = reconcileDate(nowMs);
   if(dateChanged){
    flush();
    return emitTransition(prevLock, true);
   }

   if(exempt || !record.config.enabled){
    return emitTransition(prevLock, false);
   }

   const t = record.today;

   // 1. Currently resting (session_rest): advance cooldown safely
   if(isSessionRestLocked()){
    if(wallDelta < 0){
     const step = Math.min(rawMonoDelta, maxTickDeltaMs);
     t.restRemainingMs = Math.max(0, t.restRemainingMs - step);
     t.restUntil = nowMs + t.restRemainingMs;
    } else {
     const step = Math.max(rawMonoDelta, wallDelta);
     const nextRem = Math.max(0, t.restRemainingMs - step);
     const untilRem = t.restUntil != null ? Math.max(0, t.restUntil - nowMs) : nextRem;
     t.restRemainingMs = Math.min(nextRem, untilRem);
    }
    t.lastActiveAt = nowMs;
    if(t.restRemainingMs <= 0){
     clearRestState(true);
     t.lastActiveAt = null;
     flush();
     return emitTransition(prevLock, true);
    }
    dirty = true;
    if(curMono - lastPersistMono >= persistIntervalMs) flush();
    return emitTransition(prevLock, false);
   }

   // 2. Daily limit already reached
   if(isDailyLocked()){
    return emitTransition(prevLock, false);
   }

   // 3. Waiting for current voice clip to finish (soft landing)
   if(pendingSoftLock){
    const waitedMs = Math.max(0, curMono - pendingSoftLock.startedAtMono);
    if(!isAudioSpeaking() || waitedMs >= record.config.softLandingMaxWaitMs){
     enterLock(pendingSoftLock.reason, nowMs);
     return emitTransition(prevLock, true);
    }
    return emitTransition(prevLock, false);
   }

   // 4. Paused (invite / manual pause / background / hidden / parent panel / idle)
   if(pauseReasons.size > 0){
    if(t.sessionMs > 0 && t.lastActiveAt != null){
     const gap = nowMs - t.lastActiveAt;
     if(gap >= cooldownMs()){
      t.sessionMs = 0;
      t.sessionWarned = false;
      t.lastActiveAt = null;
      flush();
      return emitTransition(prevLock, true);
     }
     if(gap < 0){
      t.lastActiveAt = nowMs;
      flush();
     }
    }
    return emitTransition(prevLock, false);
   }

   // 5. Active playing state
   // Guard against OS sleep/suspend while page was still marked visible
   const sleepThreshold = Math.max(maxTickDeltaMs * 6, 30000);
   if(wallDelta >= cooldownMs() && wallDelta >= sleepThreshold){
    t.sessionMs = 0;
    t.sessionWarned = false;
    t.lastActiveAt = nowMs;
    lastActivityMono = curMono;
    flush();
    return emitTransition(prevLock, true);
   }
   if(wallDelta >= sleepThreshold && rawMonoDelta >= sleepThreshold){
    // Device slept briefly (< cooldown) without triggering visibilitychange: don't charge sleep time.
    t.lastActiveAt = nowMs;
    lastActivityMono = curMono;
    flush();
    return emitTransition(prevLock, false);
   }

   const speaking = Boolean(isAudioSpeaking());
   if(speaking){
    // Active narration counts as engagement so idle freeze won't trigger mid-story.
    lastActivityMono = curMono;
   } else if(curMono - lastActivityMono >= record.config.idlePauseSec * 1000){
    pauseReasons.add('idle');
    flush();
    return emitTransition(prevLock, true);
   }

   const deltaMs = Math.round(Math.min(rawMonoDelta, maxTickDeltaMs));
   if(deltaMs > 0){
    t.sessionMs += deltaMs;
    t.dailyMs += deltaMs;
    t.lastActiveAt = nowMs;
    dirty = true;
   }

   const dLimit = dailyLimitMs();
   const sLimit = sessionLimitMs();

   if(t.dailyMs >= dLimit){
    t.dailyMs = dLimit;
    requestLock('daily_limit', nowMs, curMono);
    return emitTransition(prevLock, true);
   }
   if(t.sessionMs >= sLimit){
    t.sessionMs = sLimit;
    requestLock('session_rest', nowMs, curMono);
    return emitTransition(prevLock, true);
   }

   const warnLeadMs = record.config.warningLeadMin * 60000;
   const dailyRem = dLimit - t.dailyMs;
   const sessionRem = sLimit - t.sessionMs;

   if(warnLeadMs > 0){
    if(!t.dailyWarned && dLimit > warnLeadMs && dailyRem <= warnLeadMs){
     t.dailyWarned = true;
     flush();
     const snap = emitTransition(prevLock, false);
     callbacks.onWarning?.({
      type: 'daily',
      remainingMs: dailyRem,
      remainingMin: Math.max(1, Math.ceil(dailyRem / 60000))
     }, snap);
     return snap;
    }
    if(!t.sessionWarned && sLimit > warnLeadMs && sessionRem <= warnLeadMs && dailyRem > warnLeadMs){
     t.sessionWarned = true;
     flush();
     const snap = emitTransition(prevLock, false);
     callbacks.onWarning?.({
      type: 'session',
      remainingMs: sessionRem,
      remainingMin: Math.max(1, Math.ceil(sessionRem / 60000))
     }, snap);
     return snap;
    }
   }

   if(curMono - lastPersistMono >= persistIntervalMs){
    flush();
   }
   return emitTransition(prevLock, false);
  }

  function noteActivity(){
   const curMono = monoFn();
   lastActivityMono = curMono;
   if(pauseReasons.has('idle')){
    const prevLock = currentLockReason();
    pauseReasons.delete('idle');
    reconcileOfflineGap(nowFn());
    lastTickMono = curMono;
    lastTickWall = nowFn();
    emitTransition(prevLock, true);
   }
  }

  function setPauseReason(reason, active){
   if(stopped || !reason) return getSnapshot();
   const r = String(reason);
   const had = pauseReasons.has(r);
   if(Boolean(active) === had) return getSnapshot();

   // Capture elapsed active/rest time cleanly before switching state
   tick();
   const prevLock = currentLockReason();
   const nowMs = nowFn();
   const curMono = monoFn();

   if(active){
    pauseReasons.add(r);
    if(record.today.sessionMs > 0 && !record.today.lastActiveAt){
     record.today.lastActiveAt = nowMs;
    }
    flush();
   } else {
    pauseReasons.delete(r);
    reconcileOfflineGap(nowMs);
    lastActivityMono = curMono;
    lastTickMono = curMono;
    lastTickWall = nowMs;
    if(record.today.sessionMs === 0) flush();
   }
   return emitTransition(prevLock, true);
  }

  function notifyAudioIdle(){
   if(!pendingSoftLock) return getSnapshot();
   if(isAudioSpeaking()) return getSnapshot();
   const prevLock = currentLockReason();
   enterLock(pendingSoftLock.reason, nowFn());
   return emitTransition(prevLock, true);
  }

  function setConfig(partial){
   if(!partial || typeof partial !== 'object') return getSnapshot();
   tick();
   const prevLock = currentLockReason();
   const nowMs = nowFn();
   const curMono = monoFn();
   record.config = sanitizeConfig({...record.config, ...partial});
   const t = record.today;
   const dLimit = dailyLimitMs();
   const sLimit = sessionLimitMs();
   const cdMs = cooldownMs();

   if(!record.config.enabled){
    pendingSoftLock = null;
   } else {
    // If parent shortened cooldown while resting, clamp remaining rest time
    if(t.restRemainingMs > cdMs){
     t.restRemainingMs = cdMs;
     t.restUntil = nowMs + cdMs;
    }
    // If parent raised sessionLimit above current sessionMs while resting, unlock rest
    if(t.restRemainingMs > 0 && t.sessionMs < sLimit){
     clearRestState(false);
    }
    // If parent raised dailyLimit/sessionLimit beyond warn window, allow fresh warning later
    if(dLimit - t.dailyMs > record.config.warningLeadMin * 60000) t.dailyWarned = false;
    if(sLimit - t.sessionMs > record.config.warningLeadMin * 60000) t.sessionWarned = false;
    // Check if newly tightened limits are already reached
    if(t.dailyMs >= dLimit){
     requestLock('daily_limit', nowMs, curMono);
    } else if(t.sessionMs >= sLimit && t.restRemainingMs <= 0){
     requestLock('session_rest', nowMs, curMono);
    }
   }
   flush();
   return emitTransition(prevLock, true);
  }

  function endRestEarly(){
   const prevLock = currentLockReason();
   pendingSoftLock = null;
   clearRestState(true);
   record.today.lastActiveAt = null;
   lastActivityMono = monoFn();
   lastTickMono = lastActivityMono;
   lastTickWall = nowFn();
   flush();
   return emitTransition(prevLock, true);
  }

  function grantExtraDaily(minutes = 15){
   const addMin = clampInt(minutes, 1, 180, 15);
   const prevLock = currentLockReason();
   pendingSoftLock = null;
   record.today.extraDailyMs = (record.today.extraDailyMs || 0) + addMin * 60000;
   record.today.dailyWarned = false;
   // Also clear any active session rest / full session counter so granted time is immediately usable
   if(record.today.restRemainingMs > 0 || record.today.sessionMs >= sessionLimitMs()){
    clearRestState(true);
   }
   record.today.lastActiveAt = null;
   lastActivityMono = monoFn();
   lastTickMono = lastActivityMono;
   lastTickWall = nowFn();
   flush();
   return emitTransition(prevLock, true);
  }

  function resetToday(){
   const prevLock = currentLockReason();
   const nowMs = nowFn();
   pendingSoftLock = null;
   record.today = freshToday(dateKeyFn(nowMs));
   record.today.resetAt = Math.max(nowMs, (record.today.resetAt || 0) + 1);
   lastActivityMono = monoFn();
   lastTickMono = lastActivityMono;
   lastTickWall = nowMs;
   flush();
   return emitTransition(prevLock, true);
  }

  function syncFromStorage(rawOverride){
   const nowMs = nowFn();
   const curDay = dateKeyFn(nowMs);
   let raw = rawOverride;
   if(raw === undefined){
    try { raw = storage.load(storageKey); } catch { raw = null; }
   }
   if(typeof raw !== 'string' || !raw.trim()) return getSnapshot();
   let parsed = null;
   try { parsed = JSON.parse(raw); } catch { return getSnapshot(); }
   const incoming = sanitizeRecord(parsed, curDay);
   const prevLock = currentLockReason();

   // Adopt latest config & merged recentDays
   record.config = incoming.config;
   record.recentDays = sanitizeRecentDays([...record.recentDays, ...incoming.recentDays]);

   if(incoming.today.dateKey > record.today.dateKey){
    archiveDay(record.today);
    record.today = incoming.today;
   } else if(incoming.today.dateKey === record.today.dateKey){
    if(incoming.today.resetAt > (record.today.resetAt || 0)){
     // Parent explicitly reset today on another tab
     record.today = incoming.today;
    } else {
     // Conservative merge across tabs: keep max daily/session usage and respect active locks
     record.today.dailyMs = Math.max(record.today.dailyMs, incoming.today.dailyMs);
     record.today.extraDailyMs = incoming.today.extraDailyMs;
     record.today.sessionMs = Math.max(record.today.sessionMs, incoming.today.sessionMs);
     if(incoming.today.restRemainingMs > record.today.restRemainingMs){
      record.today.restStartedAt = incoming.today.restStartedAt;
      record.today.restUntil = incoming.today.restUntil;
      record.today.restRemainingMs = incoming.today.restRemainingMs;
     } else if(incoming.today.restRemainingMs === 0 && incoming.today.sessionMs === 0 && record.today.restRemainingMs > 0){
      // Another tab's parent unlocked rest early
      clearRestState(true);
     }
     record.today.sessionWarned = record.today.sessionWarned || incoming.today.sessionWarned;
     record.today.dailyWarned = record.today.dailyWarned || incoming.today.dailyWarned;
     if(incoming.today.lastActiveAt && (!record.today.lastActiveAt || incoming.today.lastActiveAt > record.today.lastActiveAt)){
      record.today.lastActiveAt = incoming.today.lastActiveAt;
     }
    }
   }
   reconcileOfflineGap(nowMs);
   return emitTransition(prevLock, true);
  }

  function start(){
   stopped = false;
   if(timerId != null) return;
   lastTickWall = nowFn();
   lastTickMono = monoFn();
   timerId = setTimer(() => { tick(); }, tickIntervalMs);
  }

  function stop(){
   stopped = true;
   if(timerId != null){
    clearTimer(timerId);
    timerId = null;
   }
   flushIfDirty();
  }

  // Reconcile offline gap & date rollover immediately upon creation
  if(reconcileOfflineGap(nowFn())){
   flush();
  }
  const initialSnap = getSnapshot();
  lastEmittedStatus = initialSnap.status;
  lastEmittedRestMin = initialSnap.restRemainingMin;

  if(env.autoStartTimer) start();

  return {
   STORAGE_KEY: storageKey,
   start,
   stop,
   tick,
   flush,
   flushIfDirty,
   noteActivity,
   setPauseReason,
   notifyAudioIdle,
   setConfig,
   endRestEarly,
   grantExtraDaily,
   resetToday,
   syncFromStorage,
   getSnapshot,
   getRecord: () => JSON.parse(JSON.stringify(record)),
   isLocked: () => Boolean(currentLockReason())
  };
 }

 const api = {
  STORAGE_KEY,
  DEFAULT_CONFIG,
  SESSION_OPTIONS,
  COOLDOWN_OPTIONS,
  DAILY_OPTIONS,
  createTimeGuard
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.TimeGuard = api;
})(typeof window !== 'undefined' ? window : globalThis);
