'use strict';
(function(global){
 const ACCENT_KEY = 'moonlight-post-accent';
 const ACCENT_NAMES = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};

 function createAudio(env = {}){
  const index = env.voiceIndex || global.MoonlightData?.voiceIndex || {defaultAccent:'en-GB', availableAccents:['en-GB'], pending:[], pendingTexts:{}};
  const AudioCtor = env.Audio || global.Audio;
  const synth = 'speechSynthesis' in env ? env.speechSynthesis : (typeof window !== 'undefined' ? window.speechSynthesis : global.speechSynthesis || null);
  const UtterCtor = 'SpeechSynthesisUtterance' in env ? env.SpeechSynthesisUtterance : (typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : global.SpeechSynthesisUtterance || null);
  const storage = 'localStorage' in env ? env.localStorage : (typeof localStorage !== 'undefined' ? localStorage : null);
  const setTimer = env.setTimeout || setTimeout;
  const clearTimer = env.clearTimeout || clearTimeout;
  const getNativeBridge = () => ('nativeBridge' in env ? env.nativeBridge : (global.NativeBridge || null));
  const isSystemMuted = () => {
   try {
    const st = getNativeBridge()?.getAudioState?.();
    return Boolean(st && st.source === 'android' && st.muted);
   } catch {
    return false;
   }
  };
  const onSpeakingChange = env.onSpeakingChange || ((active, key) => {
   if(typeof document === 'undefined' || !document.body) return;
   document.body.classList.toggle('is-speaking', active);
   if(active) document.body.dataset.speakingKey = key;
   else delete document.body.dataset.speakingKey;
   global.GameSFX?.setDucking?.(active);
   if(!active && typeof CustomEvent === 'function'){
    try { document.dispatchEvent(new CustomEvent('moonlight:audio-idle')); } catch {}
   }
  });

  const pending = new Set(index.pending || []);
  const pendingTexts = index.pendingTexts || {};
  const pendingTextsByAccent = index.pendingTextsByAccent || {};
  const resolvePendingText = (key, acc = accent()) => {
   const byAcc = pendingTextsByAccent[key];
   if(byAcc && byAcc[acc]) return byAcc[acc];
   return pendingTexts[key] || '';
  };
  const available = Array.isArray(index.availableAccents) && index.availableAccents.length ? index.availableAccents : ['en-GB'];
  let selected = index.defaultAccent || available[0];
  try { selected = storage?.getItem?.(ACCENT_KEY) || selected; } catch {}

  let seq = 0;
  let active = null; // { playId, key, role, source, clip, utter, timer, settled, started, finish }
  let lastKey = null;
  let lastReceipt = null;
  let cachedVoices = [];
  const preloaded = new Set();

  // Warm up Safari / iPadOS speechSynthesis voice list early so the first tap speaks immediately.
  try {
   if(synth){
    const refreshVoices = () => { try { cachedVoices = synth.getVoices ? synth.getVoices() : []; } catch {} };
    refreshVoices();
    if(typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refreshVoices);
   }
  } catch {}

  function nextPlayId(){
   seq += 1;
   return 'play-' + seq;
  }

  function accent(){ return available.includes(selected) ? selected : (index.defaultAccent || available[0]); }
  function setAccent(code){
   if(!available.includes(code)) return;
   stop('accent_change');
   preloaded.clear();
   selected = code;
   try { storage?.setItem?.(ACCENT_KEY, code); } catch {}
  }

  function preload(key){
   if(!AudioCtor || pending.has(key) || preloaded.has(key)) return;
   preloaded.add(key);
   const folder = key.startsWith('zh-') ? '' : accent() + '/';
   const clip = new AudioCtor('assets/voice/' + folder + key + '.mp3');
   clip.preload = 'auto';
   if(typeof clip.load === 'function') clip.load();
  }

  function clearActiveResources(entry){
   if(!entry) return;
   if(entry.timer){ clearTimer(entry.timer); entry.timer = null; }
   if(entry.clip){
    entry.clip.onplaying = entry.clip.onended = entry.clip.onerror = null;
    try { entry.clip.pause?.(); } catch {}
    entry.clip = null;
   }
   if(entry.utter){
    entry.utter.onstart = entry.utter.onend = entry.utter.onerror = null;
    entry.utter = null;
    try {
     if(synth && (synth.speaking || synth.pending)) synth.cancel?.();
    } catch {}
   }
   if(entry.nativeTtsPlayId){
    const pid = entry.nativeTtsPlayId;
    entry.nativeTtsPlayId = null;
    try { getNativeBridge()?.tts?.stop?.(pid); } catch {}
   }
  }

  function stop(reason = 'stopped'){
   const prev = active;
   if(!prev) return;
   active = null;
   prev.finish('cancelled', reason);
  }

  function getVoices(){
   let voices = cachedVoices;
   try {
    const live = synth?.getVoices ? synth.getVoices() : [];
    if(live && live.length){ voices = live; cachedVoices = live; }
   } catch {}
   return Array.isArray(voices) ? voices : [];
  }

  function speakPhrase(text, options = {}){
   const opts = typeof options === 'function' ? {onDone: options} : (options || {});
   const clean = String(text || '').trim();
   const playId = nextPlayId();
   const role = opts.role || 'other';
   const key = opts.key || 'tts';

   stop('superseded');
   if(!opts.fromPhraseAudio) global.PhraseAudio?.stop?.('superseded');

   const emitImmediate = (status, reason) => {
    const receipt = {playId, key, role, source: 'none', status, started: false, reason};
    lastReceipt = receipt;
    opts.onResult?.(receipt);
    // Preserve legacy onDone for callers without structured onResult (e.g., warmup/UI advance)
    if(!opts.onResult) opts.onDone?.(receipt);
    else if(status === 'completed') opts.onDone?.(receipt);
    return playId;
   };

   if(!clean) return emitImmediate('no_engine', 'empty_text');

   const isZh = opts.lang ? String(opts.lang).startsWith('zh') : /[\u3400-\u9fff]/.test(clean);
   const lang = opts.lang || (isZh ? 'zh-CN' : accent());
   const rate = Math.max(0.65, Math.min(1.25, Number(opts.rate) || (isZh ? 0.96 : 0.92)));
   const bridge = getNativeBridge();
   const startedMuted = isSystemMuted();

   // Prefer Android on-device offline neural TTS (Phase 1 Kokoro-82M) when available.
   if(bridge?.tts?.isAvailable?.()){
    const entry = {
     playId, key, role, source: 'offline_tts', clip: null, utter: null, nativeTtsPlayId: playId,
     timer: null, settled: false, started: false, startedMuted,
     finish(status, reason = null){
      if(entry.settled) return;
      entry.settled = true;
      if(active === entry) active = null;
      const mutedNow = Boolean(entry.startedMuted || isSystemMuted());
      const effectiveStatus = status === 'completed' && mutedNow ? 'muted' : status;
      const effectiveReason = effectiveStatus === 'muted' ? (reason || 'device_muted') : reason;
      clearActiveResources(entry);
      onSpeakingChange(false, '');
      const receipt = {playId, key, role, source: 'offline_tts', status: effectiveStatus, started: entry.started, systemMuted: mutedNow, reason: effectiveReason};
      lastReceipt = receipt;
      opts.onResult?.(receipt);
      if(effectiveStatus === 'completed' || effectiveStatus === 'muted'){
       opts.onDone?.(receipt);
      } else if(effectiveStatus !== 'cancelled'){
       opts.onError?.(receipt);
       if(!opts.onResult && !opts.onError) opts.onDone?.(receipt);
      }
     }
    };
    const started = bridge.tts.speak({
     playId,
     text: clean,
     accent: lang,
     rate,
     onStart: () => { entry.started = true; },
     onDone: () => { entry.started = true; entry.finish('completed'); },
     onError: ev => entry.finish('error', ev?.reason || 'offline_tts_error')
    });
    if(started?.ok){
     active = entry;
     onSpeakingChange(true, key);
     const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : Math.max(3000, Math.min(12000, clean.length * 160));
     entry.timer = setTimer(() => entry.finish('timeout', 'offline_tts_timeout'), timeoutMs);
     return playId;
    }
   }

   if(!synth || !UtterCtor) return emitImmediate('no_engine', 'no_tts_api');
   const voices = getVoices();
   if(!voices.length) return emitImmediate('no_engine', 'no_voices');

   const utter = new UtterCtor(clean);
   utter.lang = lang;
   utter.rate = rate;
   const match = voices.find(v => v.lang && v.lang.toLowerCase() === lang.toLowerCase())
    || voices.find(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
   if(match) utter.voice = match;

   const entry = {
    playId, key, role, source: 'tts', clip: null, utter, nativeTtsPlayId: null, timer: null, settled: false, started: false, startedMuted,
    finish(status, reason = null){
     if(entry.settled) return;
     entry.settled = true;
     if(active === entry) active = null;
     const mutedNow = Boolean(entry.startedMuted || isSystemMuted());
     const effectiveStatus = status === 'completed' && mutedNow ? 'muted' : status;
     const effectiveReason = effectiveStatus === 'muted' ? (reason || 'device_muted') : reason;
     clearActiveResources(entry);
     onSpeakingChange(false, '');
     const receipt = {playId, key, role, source: 'tts', status: effectiveStatus, started: entry.started, systemMuted: mutedNow, reason: effectiveReason};
     lastReceipt = receipt;
     opts.onResult?.(receipt);
     if(effectiveStatus === 'completed' || effectiveStatus === 'muted'){
      opts.onDone?.(receipt);
     } else if(effectiveStatus !== 'cancelled'){
      opts.onError?.(receipt);
      if(!opts.onResult && !opts.onError) opts.onDone?.(receipt);
     }
    }
   };

   utter.onstart = () => { entry.started = true; };
   utter.onend = () => { entry.started = true; entry.finish('completed'); };
   utter.onerror = ev => entry.finish('error', ev?.error || 'tts_error');

   active = entry;
   onSpeakingChange(true, key);
   const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : Math.max(2500, Math.min(10000, clean.length * 140));
   entry.timer = setTimer(() => entry.finish('timeout', 'tts_timeout'), timeoutMs);
   try {
    synth.speak(utter);
   } catch(err) {
    entry.finish('error', err?.message || 'tts_throw');
   }
   return playId;
  }

  function play(key, failed, finished, options = {}){
   const opts = typeof options === 'number' ? {rate: options} : (options || {});
   const role = opts.role || 'other';
   const rate = opts.rate || 1;
   stop('superseded');
   if(!opts.fromPhraseAudio) global.PhraseAudio?.stop?.('superseded');
   lastKey = key;

   if(pending.has(key)){
    const text = resolvePendingText(key);
    if(text && !opts.silentPending){
     return speakPhrase(text, {
      key,
      role,
      rate: rate && rate !== 1 ? rate : undefined,
      timeoutMs: opts.timeoutMs,
      fromPhraseAudio: opts.fromPhraseAudio,
      onResult: opts.onResult,
      onDone: finished,
      onError: failed
     });
    }
    const playId = nextPlayId();
    const receipt = {playId, key, role, source: 'none', status: 'no_engine', started: false, reason: opts.silentPending ? 'silent_pending' : 'pending_no_text'};
    lastReceipt = receipt;
    opts.onResult?.(receipt);
    if(!opts.onResult) finished?.(receipt);
    return playId;
   }

   const playId = nextPlayId();
   if(!AudioCtor){
    const receipt = {playId, key, role, source: 'none', status: 'no_engine', started: false, reason: 'no_audio_api'};
    lastReceipt = receipt;
    opts.onResult?.(receipt);
    failed?.(receipt);
    return playId;
   }

   const folder = key.startsWith('zh-') ? '' : accent() + '/';
   const clip = new AudioCtor('assets/voice/' + folder + key + '.mp3');
   if(rate && rate !== 1){
    clip.playbackRate = rate;
    if('preservesPitch' in clip) clip.preservesPitch = true;
   }

   const startedMuted = isSystemMuted();
   const entry = {
    playId, key, role, source: 'mp3', clip, utter: null, nativeTtsPlayId: null, timer: null, settled: false, started: false, startedMuted,
    finish(status, reason = null){
     if(entry.settled) return;
     entry.settled = true;
     if(active === entry) active = null;
     const mutedNow = Boolean(entry.startedMuted || isSystemMuted());
     const effectiveStatus = status === 'completed' && mutedNow ? 'muted' : status;
     const effectiveReason = effectiveStatus === 'muted' ? (reason || 'device_muted') : reason;
     clearActiveResources(entry);
     onSpeakingChange(false, '');
     const receipt = {playId, key, role, source: 'mp3', status: effectiveStatus, started: entry.started, systemMuted: mutedNow, reason: effectiveReason};
     lastReceipt = receipt;
     opts.onResult?.(receipt);
     if(effectiveStatus === 'completed' || effectiveStatus === 'muted') finished?.(receipt);
     else if(effectiveStatus !== 'cancelled') failed?.(receipt);
    }
   };

   clip.onplaying = () => { entry.started = true; };
   clip.onended = () => {
    if(clip.ended === false) return;
    entry.started = true;
    entry.finish('completed');
   };
   clip.onerror = () => entry.finish('error', 'audio_error');

   active = entry;
   onSpeakingChange(true, key);
   const timeoutMs = Number.isFinite(opts.timeoutMs) ? opts.timeoutMs : 20000;
   entry.timer = setTimer(() => entry.finish('timeout', 'audio_timeout'), timeoutMs);

   try {
    const p = clip.play?.();
    if(p && typeof p.then === 'function'){
     p.then(() => { entry.started = true; }, err => entry.finish('error', err?.name || err?.message || 'play_rejected'));
    } else {
     entry.started = true;
    }
   } catch(err) {
    entry.finish('error', err?.message || 'play_throw');
   }
   return playId;
  }

  return {
   get current(){ return active?.clip || null; },
   get activePlayId(){ return active?.playId || null; },
   get lastKey(){ return lastKey; },
   get lastReceipt(){ return lastReceipt; },
   play, speakPhrase, stop, preload, accent, setAccent,
   accentNames: ACCENT_NAMES,
   isPending: key => pending.has(key),
   pendingText: (key, acc) => resolvePendingText(key, acc || accent()),
   availableAccents: () => available
  };
 }

 if(typeof module !== 'undefined' && module.exports){
  module.exports = {createAudio};
 }
 if(typeof window !== 'undefined'){
  window.GameAudioFactory = {createAudio};
  window.GameAudio = createAudio();
 }
})(typeof window !== 'undefined' ? window : globalThis);
