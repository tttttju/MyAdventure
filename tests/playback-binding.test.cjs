'use strict';
const assert = require('node:assert/strict');
const {createAudio} = require('../src/audio.js');
const PhraseAudio = require('../src/phrase-audio.js');
const GameState = require('../src/state.js');
const quests = require('../data/quests.json');

function makeMockAudioCtor(behaviorMap){
 const instances = [];
 class MockAudio {
  constructor(src){
   this.src = src;
   this.ended = false;
   this.paused = false;
   this.playbackRate = 1;
   this.onplaying = null;
   this.onended = null;
   this.onerror = null;
   instances.push(this);
  }
  pause(){ this.paused = true; }
  play(){
   const mode = behaviorMap[this.src] || behaviorMap['*'] || 'complete';
   if(mode === 'reject') return Promise.reject(new Error('NotAllowedError'));
   if(mode === 'error'){
    queueMicrotask(() => this.onerror?.());
    return Promise.resolve();
   }
   if(mode === 'stall'){
    return Promise.resolve(); // never fires ended -> triggers timeout
   }
   if(mode === 'manual'){
    return Promise.resolve();
   }
   queueMicrotask(() => {
    if(this.paused) return;
    this.onplaying?.();
    this.ended = true;
    this.onended?.();
   });
   return Promise.resolve();
  }
 }
 return {MockAudio, instances};
}

function makeFakeTimers(){
 let nextId = 1;
 const map = new Map();
 return {
  setTimeout(fn, ms){
   const id = nextId++;
   map.set(id, {fn, ms});
   return id;
  },
  clearTimeout(id){ map.delete(id); },
  flushAll(){
   const entries = [...map.entries()];
   map.clear();
   for(const [, item] of entries) item.fn();
  },
  size(){ return map.size; }
 };
}

(async () => {
 // ==========================================================================
 // A01: src/audio.js distinguishes completed, no_engine, error, cancelled, timeout
 // ==========================================================================
 {
  const timers = makeFakeTimers();
  const {MockAudio, instances} = makeMockAudioCtor({
   'assets/voice/en-GB/ok.mp3': 'complete',
   'assets/voice/en-GB/bad.mp3': 'error',
   'assets/voice/en-GB/rej.mp3': 'reject',
   'assets/voice/en-GB/hang.mp3': 'stall',
   'assets/voice/en-GB/slow.mp3': 'manual'
  });
  const audio = createAudio({
   Audio: MockAudio,
   speechSynthesis: null,
   SpeechSynthesisUtterance: null,
   setTimeout: timers.setTimeout,
   clearTimeout: timers.clearTimeout,
   voiceIndex: {
    defaultAccent: 'en-GB',
    availableAccents: ['en-GB'],
    pending: ['atom-one-bread'],
    pendingTexts: {'atom-one-bread': 'One bread, please.'}
   }
  });

  // 1. Normal MP3 completion
  const r1 = [];
  const p1 = audio.play('ok', null, null, {role: 'prompt', onResult: r => r1.push(r)});
  await new Promise(r => setImmediate(r));
  assert.equal(r1.length, 1, 'completed settles exactly once');
  assert.equal(r1[0].playId, p1);
  assert.equal(r1[0].status, 'completed');
  assert.equal(r1[0].source, 'mp3');
  assert.equal(r1[0].role, 'prompt');

  // 2. Pending clip with no speechSynthesis -> no_engine (never completed!)
  const r2 = [];
  audio.play('atom-one-bread', null, null, {role: 'prompt', onResult: r => r2.push(r)});
  assert.equal(r2.length, 1);
  assert.equal(r2[0].status, 'no_engine');
  assert.equal(r2[0].source, 'none');

  // 3. Playback error & rejected promise
  const r3 = [];
  audio.play('bad', null, null, {role: 'prompt', onResult: r => r3.push(r)});
  await new Promise(r => setImmediate(r));
  assert.equal(r3.length, 1);
  assert.equal(r3[0].status, 'error');

  const r4 = [];
  audio.play('rej', null, null, {role: 'prompt', onResult: r => r4.push(r)});
  await new Promise(r => setImmediate(r));
  assert.equal(r4.length, 1);
  assert.equal(r4[0].status, 'error');

  // 4. Stalled audio -> timeout, settles exactly once (no hang)
  const r5 = [];
  audio.play('hang', null, null, {role: 'prompt', timeoutMs: 500, onResult: r => r5.push(r)});
  assert.equal(r5.length, 0);
  timers.flushAll();
  assert.equal(r5.length, 1);
  assert.equal(r5[0].status, 'timeout');

  // 5. Cancelled by stop() before completion; late ended event cannot fire again
  const r6 = [];
  audio.play('slow', null, null, {role: 'prompt', onResult: r => r6.push(r)});
  const slowClip = instances.at(-1);
  audio.stop('user_switch');
  slowClip.ended = true;
  slowClip.onended?.(); // must be detached/ignored
  assert.equal(r6.length, 1, 'cancelled settles exactly once');
  assert.equal(r6[0].status, 'cancelled');
  assert.equal(r6[0].reason, 'user_switch');
 }

 // A01 TTS path with mock speechSynthesis (completed, error, timeout, cancelled)
 {
  const timers = makeFakeTimers();
  let lastUtter = null;
  const mockSynth = {
   speaking: false,
   pending: false,
   getVoices: () => [{lang: 'en-GB', name: 'Daniel'}],
   speak(u){ this.speaking = true; lastUtter = u; },
   cancel(){ this.speaking = false; }
  };
  class MockUtter { constructor(t){ this.text = t; } }
  const audio = createAudio({
   Audio: null,
   speechSynthesis: mockSynth,
   SpeechSynthesisUtterance: MockUtter,
   setTimeout: timers.setTimeout,
   clearTimeout: timers.clearTimeout,
   voiceIndex: {
    defaultAccent: 'en-GB',
    availableAccents: ['en-GB'],
    pending: ['atom-one-bread'],
    pendingTexts: {'atom-one-bread': 'One bread, please.'}
   }
  });

  const t1 = [];
  audio.play('atom-one-bread', null, null, {role: 'prompt', onResult: r => t1.push(r)});
  lastUtter.onstart?.();
  lastUtter.onend?.();
  lastUtter.onend?.(); // duplicate event ignored
  assert.equal(t1.length, 1);
  assert.equal(t1[0].status, 'completed');
  assert.equal(t1[0].source, 'tts');

  const t2 = [];
  audio.play('atom-one-bread', null, null, {role: 'prompt', timeoutMs: 200, onResult: r => t2.push(r)});
  timers.flushAll();
  assert.equal(t2.length, 1);
  assert.equal(t2[0].status, 'timeout');
 }

 // ==========================================================================
 // A02: PhraseAudio aggregates multi-segment playback accurately
 // ==========================================================================
 {
  const {MockAudio, instances} = makeMockAudioCtor({
   'assets/voice/en-GB/seg-a.mp3': 'complete',
   'assets/voice/en-GB/seg-b.mp3': 'complete',
   'assets/voice/en-GB/seg-fail.mp3': 'error',
   'assets/voice/en-GB/seg-hold.mp3': 'manual'
  });
  const gameAudio = createAudio({
   Audio: MockAudio,
   speechSynthesis: null,
   SpeechSynthesisUtterance: null,
   voiceIndex: {
    defaultAccent: 'en-GB',
    availableAccents: ['en-GB'],
    pending: ['atom-one-bread', 'atom-one-milk'],
    pendingTexts: {'atom-one-bread': 'One bread.', 'atom-one-milk': 'And one milk.'}
   }
  });
  const keys = new Set(['seg-a', 'seg-b', 'seg-fail', 'seg-hold']);

  // 1. Both segments play via fallback after WebAudio fetch failure -> completed
  const resOk = await PhraseAudio.playKeys(['seg-a', 'seg-b'], {
   voiceKeys: keys,
   gameAudio,
   fetchFn: async () => ({ok: false, status: 500}),
   audioContextFactory: () => ({createBuffer(){}, createBufferSource(){}, decodeAudioData(){ throw new Error('fail'); }}),
   role: 'prompt'
  });
  assert.equal(resOk.status, 'completed');
  assert.equal(resOk.mode, 'fallback');
  assert.equal(resOk.requiredCount, 2);
  assert.equal(resOk.completedCount, 2);

  // 2. Missing 1 segment -> error (NEVER completed)
  const resMiss = await PhraseAudio.playKeys(['seg-a', 'unknown-clip'], {
   voiceKeys: keys, gameAudio, role: 'prompt'
  });
  assert.equal(resMiss.status, 'error');
  assert.equal(resMiss.completedCount, 0);
  assert.deepEqual(resMiss.missingKeys, ['unknown-clip']);

  // 3. Segment 1 succeeds, Segment 2 fails -> error (completedCount=1 < 2)
  const resPartial = await PhraseAudio.playKeys(['seg-a', 'seg-fail'], {
   voiceKeys: keys, gameAudio, role: 'prompt'
  });
  assert.equal(resPartial.status, 'error');
  assert.equal(resPartial.completedCount, 1);
  assert.equal(resPartial.requiredCount, 2);

  // 4. Both pending clips with no TTS engine -> no_engine (NEVER completed)
  const resNoTts = await PhraseAudio.playKeys(['atom-one-bread', 'atom-one-milk'], {
   voiceKeys: keys, gameAudio, role: 'prompt'
  });
  assert.equal(resNoTts.status, 'no_engine');
  assert.equal(resNoTts.completedCount, 0);

  // 5. Interrupted mid-sequence by stop() -> cancelled exactly once
  const cancelLog = [];
  const pCancel = PhraseAudio.playKeys(['seg-hold', 'seg-b'], {
   voiceKeys: keys, gameAudio, role: 'prompt', onResult: r => cancelLog.push(r)
  });
  PhraseAudio.stop('switch_letter');
  const resCancel = await pCancel;
  assert.equal(cancelLog.length, 1);
  assert.equal(resCancel.status, 'cancelled');
  assert.equal(instances.at(-1).paused, true);
 }

 // ==========================================================================
 // A03: Trial-bound playback in GameState prevents cross-trial/stale/non-prompt leakage
 // ==========================================================================
 {
  const st = GameState.fresh(quests);
  const tDuck = GameState.trialKey(st, quests, 'duck');
  const tBear = GameState.trialKey(st, quests, 'bear');
  assert.notEqual(tDuck, tBear, 'distinct letters get distinct trial keys');

  // Warmup / guide roles can NEVER bind or settle a trial
  assert.equal(GameState.beginPromptPlay(st, tDuck, 'play-w1', 'warmup'), null);
  assert.equal(GameState.settlePromptPlay(st, tDuck, {playId: 'play-w1', role: 'guide', status: 'completed', source: 'mp3'}).applied, false);

  // Fast letter switch: Duck play-1 superseded by play-2; stale play-1 completion is ignored
  GameState.beginPromptPlay(st, tDuck, 'play-1', 'prompt');
  GameState.beginPromptPlay(st, tDuck, 'play-2', 'prompt');
  const stale = GameState.settlePromptPlay(st, tDuck, {playId: 'play-1', role: 'prompt', status: 'completed', source: 'mp3'});
  assert.equal(stale.applied, false, 'stale playId rejected');
  assert.equal(GameState.trialPlaybackStatus(st, tDuck).heardComplete, false);

  // Early cargo selection freezes heardComplete=false; late play-2 completion CANNOT retroactively turn it true!
  const frozenEarly = GameState.freezeTrialChoice(st, tDuck, '2026-12-28T10:00:00.000Z');
  assert.equal(frozenEarly.completed, false);
  const late = GameState.settlePromptPlay(st, tDuck, {playId: 'play-2', role: 'prompt', status: 'completed', source: 'mp3'});
  assert.equal(late.applied, true);
  assert.equal(GameState.trialPlaybackStatus(st, tDuck).heardComplete, false, 'late callback cannot override frozen early pick');

  // Re-freezing after reload does NOT reset frozen snapshot
  const refrozen = GameState.freezeTrialChoice(st, tDuck, '2026-12-28T10:05:00.000Z');
  assert.equal(refrozen.frozenAt, '2026-12-28T10:00:00.000Z');

  // Bear waits for prompt completion BEFORE picking -> heardComplete=true frozen cleanly
  GameState.beginPromptPlay(st, tBear, 'play-3', 'prompt');
  const okBear = GameState.settlePromptPlay(st, tBear, {playId: 'play-3', role: 'prompt', status: 'completed', source: 'mp3'});
  assert.equal(okBear.applied, true);
  assert.equal(GameState.trialPlaybackStatus(st, tBear).heardComplete, true);
  GameState.freezeTrialChoice(st, tBear, '2026-12-28T10:02:00.000Z');
  assert.equal(GameState.trialPlaybackStatus(st, tBear).heardComplete, true);

  // A1.1: Subsequent failed replay AFTER valid frozen first choice NEVER poisons playbackFailed or heardComplete!
  GameState.beginPromptPlay(st, tBear, 'play-4', 'prompt');
  const failReplay = GameState.settlePromptPlay(st, tBear, {playId: 'play-4', role: 'prompt', status: 'error', source: 'mp3'});
  assert.equal(failReplay.applied, true);
  assert.equal(failReplay.postFreeze, true);
  const pbAfterFailReplay = GameState.trialPlaybackStatus(st, tBear);
  assert.equal(pbAfterFailReplay.heardComplete, true, 'frozen heardComplete stays true after replay failure');
  assert.equal(pbAfterFailReplay.playbackFailed, false, 'frozen playbackFailed stays false after replay failure');
  assert.equal(pbAfterFailReplay.status, 'completed', 'frozen audio status stays completed');
  assert.equal(pbAfterFailReplay.playId, 'play-3', 'frozen playId preserves original prompt play');
  assert.equal(st.trialPlayback[tBear].replayStatus, 'error', 'failed replay tracked independently');
 }

 // ==========================================================================
 // A1.2: PhraseAudio load/decode phase respects timeoutMs and never hangs indefinitely
 // ==========================================================================
 {
  const {MockAudio} = makeMockAudioCtor({});
  const gameAudio = createAudio({
   Audio: MockAudio,
   speechSynthesis: null,
   SpeechSynthesisUtterance: null,
   voiceIndex: {defaultAccent: 'en-GB', availableAccents: ['en-GB'], pending: [], pendingTexts: {}}
  });
  const keys = new Set(['seg-a', 'seg-b']);
  const results = [];
  const t0 = Date.now();
  const resTimeout = await PhraseAudio.playKeys(['seg-a', 'seg-b'], {
   voiceKeys: keys,
   gameAudio,
   timeoutMs: 35,
   fetchFn: () => new Promise(() => {}), // hangs forever during download!
   audioContextFactory: () => ({createBuffer(){}, createBufferSource(){}, decodeAudioData(){ return new Promise(() => {}); }}),
   role: 'prompt',
   onResult: r => results.push(r)
  });
  const elapsed = Date.now() - t0;
  assert.equal(results.length, 1, 'load timeout settles exactly once');
  assert.equal(resTimeout.status, 'timeout');
  assert.equal(resTimeout.reason, 'webaudio_load_timeout');
  assert.ok(elapsed < 400, 'settled promptly without hanging (' + elapsed + 'ms)');
 }

 // ==========================================================================
 // A1.3: Starting GameAudio.speakPhrase (e.g. warmup card) cancels active PhraseAudio
 // ==========================================================================
 {
  const {MockAudio} = makeMockAudioCtor({
   'assets/voice/en-GB/seg-hold.mp3': 'manual',
   'assets/voice/en-GB/seg-b.mp3': 'complete'
  });
  const gameAudio = createAudio({
   Audio: MockAudio,
   speechSynthesis: null,
   SpeechSynthesisUtterance: null,
   voiceIndex: {defaultAccent: 'en-GB', availableAccents: ['en-GB'], pending: [], pendingTexts: {}}
  });
  const keys = new Set(['seg-hold', 'seg-b']);
  const p = PhraseAudio.playKeys(['seg-hold', 'seg-b'], {
   voiceKeys: keys,
   gameAudio,
   role: 'prompt'
  });
  // Simulates clicking a warmup card via GameAudio.speakPhrase while PhraseAudio is playing
  const warmupReceipts = [];
  gameAudio.speakPhrase('bread', {role: 'warmup', onResult: r => warmupReceipts.push(r)});
  const phraseReceipt = await p;
  assert.equal(phraseReceipt.status, 'cancelled', 'warmup speech cancels active multi-segment prompt');
  assert.equal(warmupReceipts.length, 1);
  assert.equal(warmupReceipts[0].status, 'no_engine');
 }

 console.log('PASS: A01 playback receipts, A02 multi-segment + load timeout, A03 trial freezing + A1.1-A1.3 guards');
})().catch(err => { console.error(err); process.exitCode = 1; });
