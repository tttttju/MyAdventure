'use strict';
const assert = require('node:assert/strict');
const {createBridge} = require('../src/native-bridge.js');
const {createAudio} = require('../src/audio.js');
const GameState = require('../src/state.js');

// 1. Browser fallback (no Android host present)
{
 const store = new Map();
 const fakeLocalStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); }
 };
 const bridge = createBridge({window: {}, document: null, localStorage: fakeLocalStorage});
 assert.equal(bridge.isNative(), false);
 assert.equal(bridge.getRuntimeInfo().platform, 'web');
 assert.equal(bridge.capabilities().audioVolume, false);
 assert.equal(bridge.getAudioState().source, 'web_unknown');
 assert.equal(bridge.getAudioState().muted, false);
 assert.equal(bridge.storage.isNativeAvailable(), false);
 assert.equal(bridge.storage.saveState('k1', '{"ok":1}'), true);
 assert.equal(bridge.storage.loadState('k1'), '{"ok":1}');
 assert.equal(bridge.asr.isAvailable(), false);
 assert.equal(bridge.asr.start({hints: ['apple']}).reason, 'offline_asr_unavailable');
 assert.equal(bridge.tts.isAvailable(), false);
 assert.equal(bridge.tts.speak({text: 'Hello'}).reason, 'offline_tts_unavailable');
}

// 2. Android Pad mock adapter: runtime info, mute detection, storage, back handler, safe insets, ASR & TTS events
{
 const nativeFiles = new Map();
 let muted = true;
 const cssVars = new Map();
 const fakeDoc = {
  documentElement: {
   dataset: {},
   style: { setProperty: (k, v) => cssVars.set(k, v) }
  }
 };
 const startedAsr = [];
 const startedTts = [];
 const mockAndroid = {
  getRuntimeInfoJson: () => JSON.stringify({
   platform: 'android',
   device: 'OPPO Pad Mini',
   androidApi: 36,
   appVersion: '1.0.0',
   capabilities: {
    localAssets: true, audioVolume: true, offlineASR: true,
    offlineTTS: true, nativeStorage: true, immersiveUI: true, stylus: true
   }
  }),
  getAudioStateJson: () => JSON.stringify({muted, volume: muted ? 0 : 8, maxVolume: 15, source: 'android'}),
  getSafeInsetsJson: () => JSON.stringify({top: 28, right: 16, bottom: 20, left: 16, bezelGuardX: 12}),
  loadState: k => (nativeFiles.has(k) ? nativeFiles.get(k) : null),
  saveState: (k, v) => { nativeFiles.set(k, v); return true; },
  exportReport: (name, content) => JSON.stringify({ok: true, path: '/Android/data/com.moonlightpost.app/files/Documents/reports/' + name, bytes: content.length}),
  startASR: json => { const req = JSON.parse(json); startedAsr.push(req); return JSON.stringify({ok: true, sessionId: req.sessionId}); },
  stopASR: () => true,
  cancelASR: () => true,
  speakOfflineTTS: json => { const req = JSON.parse(json); startedTts.push(req); return JSON.stringify({ok: true, playId: req.playId}); },
  stopTTS: () => true,
  setOrientationHint: () => true
 };

 const bridge = createBridge({window: {MoonlightAndroid: mockAndroid}, document: fakeDoc, localStorage: null});
 assert.equal(bridge.isNative(), true);
 assert.equal(bridge.getRuntimeInfo().device, 'OPPO Pad Mini');
 assert.equal(bridge.getRuntimeInfo().androidApi, 36);
 assert.equal(bridge.capabilities().stylus, true);
 assert.equal(cssVars.get('--native-bezel-guard-x'), '12px');

 // Storage + report export
 assert.equal(bridge.storage.isNativeAvailable(), true);
 assert.equal(bridge.storage.saveState('moonlight-post-v1', '{"questId":"voyage-1-lamps"}'), true);
 assert.equal(bridge.storage.loadState('moonlight-post-v1'), '{"questId":"voyage-1-lamps"}');
 const exported = bridge.storage.exportReport('week1.json', {total: 10});
 assert.equal(exported.ok, true);
 assert.match(exported.path, /week1\.json$/);

 // Back handler LIFO consumption
 let backCount = 0;
 const unreg = bridge.ui.registerBackHandler(() => { backCount += 1; return true; });
 assert.equal(bridge._onNativeEvent('back_pressed', {}), true);
 assert.equal(backCount, 1);
 unreg();
 assert.equal(bridge._onNativeEvent('back_pressed', {}), false);

 // Audio mute push event
 const seenAudio = [];
 bridge.on('audio_state', st => seenAudio.push(st));
 assert.equal(bridge.getAudioState().muted, true);
 muted = false;
 bridge._onNativeEvent('audio_state', JSON.stringify({muted: false, volume: 9, maxVolume: 15}));
 assert.equal(seenAudio.length, 1);
 assert.equal(seenAudio[0].muted, false);
 assert.equal(seenAudio[0].volumeRatio, 9 / 15);

 // Android lifecycle push event (onPause / onResume -> app_lifecycle for TimeGuard)
 const lifecycleEvents = [];
 bridge.on('app_lifecycle', ev => lifecycleEvents.push(ev));
 assert.equal(bridge._onNativeEvent('app_lifecycle', JSON.stringify({state: 'pause', elapsedRealtimeMs: 123456})), true);
 assert.equal(bridge._onNativeEvent('app_lifecycle', JSON.stringify({state: 'resume', elapsedRealtimeMs: 183456})), true);
 assert.equal(lifecycleEvents.length, 2);
 assert.equal(lifecycleEvents[0].state, 'pause');
 assert.equal(lifecycleEvents[0].elapsedRealtimeMs, 123456);
 assert.equal(lifecycleEvents[1].state, 'resume');
 assert.equal(lifecycleEvents[1].elapsedRealtimeMs, 183456);

 // Offline ASR lifecycle
 let partialText = '';
 let finalPayload = null;
 const asrStart = bridge.asr.start({
  accent: 'en-GB',
  hints: ['red', 'bag'],
  onPartial: p => { partialText = p.text; },
  onResult: r => { finalPayload = r; }
 });
 assert.equal(asrStart.ok, true);
 assert.deepEqual(startedAsr[0].hints, ['red', 'bag']);
 bridge._onNativeEvent('asr_partial', {sessionId: asrStart.sessionId, text: 'red'});
 assert.equal(partialText, 'red');
 bridge._onNativeEvent('asr_result', {sessionId: asrStart.sessionId, text: 'red bag', confidence: 0.94, isFinal: true});
 assert.equal(finalPayload.source, 'offline_asr');
 assert.equal(finalPayload.text, 'red bag');

 // 3. Audio integration: systemMuted downgrades completed MP3 receipt to status 'muted'
 //    (still invokes onDone so gameplay never hangs, while A1/A2 excludes it from independent mastery).
 muted = true;
 class FakeAudio {
  constructor(src){ this.src = src; }
  play(){
   this.onplaying?.();
   this.onended?.();
   return Promise.resolve();
  }
  pause(){}
 }
 const receipts = [];
 let doneCalled = false;
 const audio = createAudio({
  voiceIndex: {defaultAccent: 'en-GB', availableAccents: ['en-GB'], pending: [], pendingTexts: {}},
  Audio: FakeAudio,
  speechSynthesis: null,
  SpeechSynthesisUtterance: null,
  localStorage: null,
  nativeBridge: bridge
 });
 const playId = audio.play('duck-blue-lamp', null, () => { doneCalled = true; }, {
  role: 'prompt',
  onResult: r => receipts.push(r)
 });
 assert.equal(doneCalled, true);
 assert.equal(receipts.length, 1);
 assert.equal(receipts[0].status, 'muted');
 assert.equal(receipts[0].systemMuted, true);
 assert.equal(receipts[0].reason, 'device_muted');

 // Verify GameState treats 'muted' as playbackFailed & NOT heardComplete
 const st = GameState.fresh();
 GameState.beginPromptPlay(st, 't1', playId);
 GameState.settlePromptPlay(st, 't1', receipts[0]);
 const pb = GameState.trialPlaybackStatus(st, 't1');
 assert.equal(pb.heardComplete, false);
 assert.equal(pb.playbackFailed, true);
 assert.equal(pb.status, 'muted');

 // 4. Audio integration: offline TTS routing via NativeBridge when available
 muted = false;
 const ttsReceipts = [];
 const ttsPlayId = audio.speakPhrase('Give four clean pens to Ben.', {
  role: 'prompt',
  key: 'dyn-1',
  onResult: r => ttsReceipts.push(r)
 });
 assert.equal(startedTts.length, 1);
 assert.equal(startedTts[0].text, 'Give four clean pens to Ben.');
 bridge._onNativeEvent('tts_start', {playId: ttsPlayId});
 bridge._onNativeEvent('tts_done', {playId: ttsPlayId});
 assert.equal(ttsReceipts.length, 1);
 assert.equal(ttsReceipts[0].source, 'offline_tts');
 assert.equal(ttsReceipts[0].status, 'completed');
 assert.equal(ttsReceipts[0].systemMuted, false);
}

console.log('PASS: native-bridge contract, audio mute detection, offline ASR/TTS routing and state integration');
