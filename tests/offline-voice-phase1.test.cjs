'use strict';
// Phase 1 (P11/P12/P13) unit & contract tests:
// - CaptainSpeech native offline ASR routing, hotword hints, offline resilience & error fallback
// - EchoSpeak native offline ASR hints, zero-grading semantics & fallback guarantees
// - PhraseAudio dynamic offline Kokoro TTS fallback & A01 playback/muted receipt preservation
// - Android Kotlin OfflineAsrEngine / OfflineTtsEngine / MoonlightBridge / Manifest privacy contracts
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createBridge} = require('../src/native-bridge.js');
const {createAudio} = require('../src/audio.js');
const CaptainSpeech = require('../src/speech.js');
const EchoSpeak = require('../src/echo-speak.js');
const PhraseAudio = require('../src/phrase-audio.js');
const {ARTIFACTS, syncModels} = require('../scripts/sync-android-models.cjs');

(async () => {
 // 1. NativeBridge mock with offlineASR + offlineTTS enabled
 const asrCalls = [];
 const ttsCalls = [];
 let audioMuted = false;

 const mockHost = {
  getRuntimeInfoJson: () => JSON.stringify({
   protocolVersion: 1,
   platform: 'android',
   device: 'OPPO Pad Mini',
   androidApi: 36,
   appVersion: '1.0.0',
   capabilities: {
    localAssets: true,
    audioVolume: true,
    offlineASR: true,
    offlineTTS: true,
    nativeStorage: true,
    immersiveUI: true,
    stylus: true
   }
  }),
  getAudioStateJson: () => JSON.stringify({
   muted: audioMuted,
   volume: audioMuted ? 0 : 10,
   maxVolume: 15,
   volumeRatio: audioMuted ? 0 : 10 / 15,
   source: 'android'
  }),
  startASR: json => {
   const req = JSON.parse(json);
   asrCalls.push(req);
   return JSON.stringify({ok: true, sessionId: req.sessionId});
  },
  stopASR: () => true,
  cancelASR: sid => { asrCalls.push({cancelled: sid}); return true; },
  speakOfflineTTS: json => {
   const req = JSON.parse(json);
   ttsCalls.push(req);
   return JSON.stringify({ok: true, playId: req.playId});
  },
  stopTTS: () => true
 };

 const bridge = createBridge({mockAdapter: mockHost});
 const prevBridge = global.NativeBridge;
 global.NativeBridge = bridge;

 try {
  // 2. CaptainSpeech prefers native offline ASR, passes level hotwords, ignores offline status
  assert.equal(CaptainSpeech.isOfflineAvailable(), true);
  assert.equal(CaptainSpeech.isSupported(), true);

  let matched = null;
  let partialSeen = false;
  const startedDest = CaptainSpeech.listen({
   candidates: ['duck', 'bear'],
   lang: 'en-GB',
   onPartial: p => { if(p?.speechDetected) partialSeen = true; },
   onMatch: (id, text) => { matched = {id, text}; }
  });
  assert.equal(startedDest, true);
  assert.deepEqual(asrCalls[0].hints, ['duck', 'bear']);
  const sid1 = asrCalls[0].sessionId;
  bridge._onNativeEvent('asr_partial', JSON.stringify({sessionId: sid1, speechDetected: true, rms: 0.22}));
  assert.equal(partialSeen, true);
  bridge._onNativeEvent('asr_result', JSON.stringify({
   sessionId: sid1,
   transcript: 'duck',
   alternatives: ['duck', 'dock'],
   latencyMs: 74
  }));
  assert.deepEqual(matched, {id: 'duck', text: 'duck'});

  // 3. CaptainSpeech.listenUtterance forwards hints and emits source='offline_asr'
  let uttResult = null;
  let uttMeta = null;
  const orderSpec = {
   kind: 'clothing',
   item: 'jacket',
   attribute: 'yellow',
   modelPhrase: 'a yellow jacket',
   followupOptions: [{item: 'jacket', attribute: 'green'}],
   itemFollowupOptions: [{item: 'bag', attribute: 'yellow'}]
  };
  const hints = EchoSpeak.buildReverseHints(orderSpec);
  assert.ok(hints.includes('jacket') && hints.includes('yellow') && hints.includes('green') && hints.includes('bag'));
  assert.ok(hints.length <= 6);

  const startedUtt = CaptainSpeech.listenUtterance({
   lang: 'en-GB',
   hints,
   onResult: (alts, meta) => { uttResult = alts; uttMeta = meta; }
  });
  assert.equal(startedUtt, true);
  const sid2 = asrCalls[1].sessionId;
  assert.deepEqual(asrCalls[1].hints, hints);
  bridge._onNativeEvent('asr_result', JSON.stringify({
   sessionId: sid2,
   transcript: 'yellow jacket',
   alternatives: ['yellow jacket'],
   latencyMs: 88
  }));
  assert.deepEqual(uttResult, ['yellow jacket']);
  assert.equal(uttMeta.source, 'offline_asr');
  assert.equal(uttMeta.latencyMs, 88);

  // 4. Permission-denied degrades gracefully with recoverable guidance (never blocks)
  let deniedErr = null;
  CaptainSpeech.listenUtterance({
   lang: 'en-GB',
   hints: ['red', 'lamp'],
   onError: err => { deniedErr = err; }
  });
  const sid3 = asrCalls[2].sessionId;
  bridge._onNativeEvent('asr_error', JSON.stringify({sessionId: sid3, code: 'permission-denied'}));
  assert.equal(deniedErr?.reason, 'denied');
  assert.equal(deniedErr?.recoverable, true);

  // 5. EchoSpeak.canRecord() returns true when offline ASR is present (even without MediaRecorder)
  assert.equal(EchoSpeak.canRecord(), true);

  // 6. PhraseAudio dynamic fallback routes novel unrecorded combinations to Kokoro offline TTS with A01 receipt
  const audio = createAudio({
   voiceIndex: {defaultAccent: 'en-GB', availableAccents: ['en-GB', 'en-US'], pending: [], pendingTexts: {}},
   nativeBridge: bridge,
   speechSynthesis: null,
   SpeechSynthesisUtterance: null,
   onSpeakingChange: () => {}
  });

  const dynPromise = PhraseAudio.playKeys(['novel-unrecorded-key'], {
   voiceKeys: new Set(['duck-red-lamp']),
   gameAudio: audio,
   fallbackText: 'Put the red clock behind the sofa, please.',
   role: 'prompt'
  });
  assert.equal(ttsCalls.length, 1);
  assert.equal(ttsCalls[0].text, 'Put the red clock behind the sofa, please.');
  assert.equal(ttsCalls[0].accent, 'en-GB');
  const pid1 = ttsCalls[0].playId;
  bridge._onNativeEvent('tts_start', JSON.stringify({playId: pid1}));
  bridge._onNativeEvent('tts_done', JSON.stringify({playId: pid1}));
  const dynReceipt = await dynPromise;
  assert.equal(dynReceipt.mode, 'offline_tts_fallback');
  assert.equal(dynReceipt.source, 'offline_tts');
  assert.equal(dynReceipt.status, 'completed');
  assert.equal(dynReceipt.started, true);

  // 7. System muted guard still marks offline TTS receipt as status='muted' (prevents false listening evidence!)
  audioMuted = true;
  const mutedPromise = PhraseAudio.speakDynamic('Two green pears, please.', {
   gameAudio: audio,
   lang: 'en-US',
   role: 'prompt'
  });
  const pid2 = ttsCalls[1].playId;
  assert.equal(ttsCalls[1].accent, 'en-US');
  bridge._onNativeEvent('tts_start', JSON.stringify({playId: pid2}));
  bridge._onNativeEvent('tts_done', JSON.stringify({playId: pid2}));
  const mutedReceipt = await mutedPromise;
  assert.equal(mutedReceipt.source, 'offline_tts');
  assert.equal(mutedReceipt.status, 'muted');
  assert.equal(mutedReceipt.systemMuted, true);
 } finally {
  if(prevBridge === undefined) delete global.NativeBridge;
  else global.NativeBridge = prevBridge;
 }

 // 8. Static Kotlin + AndroidManifest + model sync script contract verification
 const root = path.resolve(__dirname, '..');
 const asrKt = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/moonlightpost/app/OfflineAsrEngine.kt'), 'utf8');
 const ttsKt = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/moonlightpost/app/OfflineTtsEngine.kt'), 'utf8');
 const bridgeKt = fs.readFileSync(path.join(root, 'android/app/src/main/java/com/moonlightpost/app/MoonlightBridge.kt'), 'utf8');
 const manifestXml = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');

 assert.ok(asrKt.includes('OfflineRecognizer') && asrKt.includes('SileroVadModelConfig'), 'OfflineAsrEngine uses Sherpa-ONNX Moonshine + Silero VAD');
 assert.ok(asrKt.includes('buildHotwordBiasedAlternatives'), 'OfflineAsrEngine includes level hotword biasing');
 assert.ok(asrKt.includes('fallbackPcm.fill(0f)') && asrKt.includes('decodeSamples.fill(0f)'), 'OfflineAsrEngine zeroes PCM buffers in RAM');
 assert.ok(ttsKt.includes('OfflineTtsKokoroModelConfig') && ttsKt.includes('SPEAKER_EN_GB') && ttsKt.includes('SPEAKER_EN_US'), 'OfflineTtsEngine wires dual-accent Kokoro-82M');
 assert.ok(bridgeKt.includes('asrEngine.isModelPresent()') && bridgeKt.includes('ttsEngine.isModelPresent()'), 'MoonlightBridge reports real model readiness');
 assert.ok(manifestXml.includes('android.permission.RECORD_AUDIO'), 'Manifest declares optional RECORD_AUDIO for on-device ASR');
 assert.ok(!manifestXml.includes('android.permission.INTERNET'), 'Manifest strictly forbids INTERNET permission');

 assert.equal(ARTIFACTS.length, 4);
 const dry = syncModels({dryRun: true});
 assert.equal(dry.ok, true);

 console.log('PASS: Phase 1 offline ASR/TTS routing, hotwords, Kokoro fallback receipts, and Android Sherpa-ONNX privacy contracts');
})().catch(err => {
 console.error(err);
 process.exitCode = 1;
});
