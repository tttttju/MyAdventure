'use strict';
(function(global){
 // WebAudio composable phrase engine: stitches atomic voice clips seamlessly
 // with silence-trimming + crossfade, falls back gracefully to <audio>/TTS queue,
 // and aggregates exact multi-segment playback receipts (A02).
 const MAX_CACHE = 48;
 const bufferCache = new Map();
 let audioCtx = null;
 let seq = 0;
 let activeRun = null; // { playId, cancel(reason) }

 function trimSilenceBounds(channelData, sampleRate, threshold = 0.012, padMs = 20){
  if(!channelData || !channelData.length) return {start: 0, end: 0};
  const len = channelData.length;
  let start = 0;
  let end = len - 1;
  while(start < len && Math.abs(channelData[start]) < threshold) start++;
  while(end > start && Math.abs(channelData[end]) < threshold) end--;
  if(start >= end) return {start: 0, end: len};
  const pad = Math.floor((sampleRate || 24000) * (padMs / 1000));
  return {
   start: Math.max(0, start - pad),
   end: Math.min(len, end + pad + 1)
  };
 }

 function planPhrase(segments, options = {}){
  const voiceKeys = options.voiceKeys instanceof Set
   ? options.voiceKeys
   : Array.isArray(options.voiceKeys) ? new Set(options.voiceKeys) : null;
  const pauseMs = Number.isFinite(options.pauseMs) ? Math.max(0, options.pauseMs) : 95;
  const crossfadeMs = Number.isFinite(options.crossfadeMs) ? Math.max(0, options.crossfadeMs) : 18;
  const steps = [];
  const requiredKeys = [];
  const validKeys = [];
  const missingKeys = [];

  for(const raw of segments || []){
   const key = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? raw.key : null);
   if(key){
    requiredKeys.push(key);
    if(!voiceKeys || voiceKeys.has(key)){
     steps.push({type: 'clip', key});
     validKeys.push(key);
    } else {
     missingKeys.push(key);
    }
   } else if(raw && typeof raw === 'object' && Number.isFinite(raw.pauseMs) && raw.pauseMs > 0){
    steps.push({type: 'pause', ms: raw.pauseMs});
   }
  }
  return {steps, requiredKeys, validKeys, missingKeys, pauseMs, crossfadeMs};
 }

 function clipUrl(key, gameAudio = global.GameAudio){
  const accent = gameAudio?.accent?.() || 'en-GB';
  const folder = key.startsWith('zh-') ? '' : accent + '/';
  return 'assets/voice/' + folder + key + '.mp3';
 }

 function ensureContext(factory){
  if(typeof factory === 'function'){
   try { return factory(); } catch { return null; }
  }
  const AC = global.AudioContext || global.webkitAudioContext;
  if(!AC) return null;
  if(!audioCtx){
   try { audioCtx = new AC(); } catch { return null; }
  }
  if(audioCtx.state === 'suspended') audioCtx.resume?.().catch(() => {});
  return audioCtx;
 }

 function stop(reason = 'stopped'){
  const prev = activeRun;
  if(!prev) return;
  activeRun = null;
  prev.cancel(reason);
 }

 async function fetchDecoded(ac, key, fetchFn, gameAudio){
  const url = clipUrl(key, gameAudio);
  if(!fetchFn && bufferCache.has(url)) return bufferCache.get(url);
  const fetcher = fetchFn || global.fetch;
  if(typeof fetcher !== 'function') throw new Error('no_fetch');
  const res = await fetcher(url);
  if(!res?.ok) throw new Error('HTTP ' + (res?.status || 'fail'));
  const arr = await res.arrayBuffer();
  const buf = await ac.decodeAudioData(arr);
  if(!fetchFn){
   if(bufferCache.size >= MAX_CACHE){
    const oldest = bufferCache.keys().next().value;
    bufferCache.delete(oldest);
   }
   bufferCache.set(url, buf);
  }
  return buf;
 }

 function stitchBuffers(ac, clips, {pauseMs = 95, crossfadeMs = 18} = {}){
  const rate = clips[0].sampleRate;
  const channels = Math.max(...clips.map(b => b.numberOfChannels));
  const pauseSamples = Math.floor(rate * (pauseMs / 1000));
  const fadeSamples = Math.floor(rate * (crossfadeMs / 1000));
  const slices = clips.map(buf => {
   const bounds = trimSilenceBounds(buf.getChannelData(0), buf.sampleRate);
   return {buf, start: bounds.start, length: Math.max(1, bounds.end - bounds.start)};
  });
  const totalSamples = slices.reduce((acc, s, idx) => acc + s.length + (idx > 0 ? pauseSamples : 0), 0);
  const out = ac.createBuffer(channels, Math.max(1, totalSamples), rate);

  let cursor = 0;
  for(let i = 0; i < slices.length; i++){
   const {buf, start, length} = slices[i];
   const fade = Math.min(fadeSamples, Math.floor(length / 4));
   for(let ch = 0; ch < channels; ch++){
    const src = buf.getChannelData(Math.min(ch, buf.numberOfChannels - 1));
    const dst = out.getChannelData(ch);
    for(let n = 0; n < length; n++){
     let gain = 1;
     if(n < fade) gain = n / Math.max(1, fade);
     else if(n >= length - fade) gain = (length - 1 - n) / Math.max(1, fade);
     dst[cursor + n] = src[start + n] * gain;
    }
   }
   cursor += length + pauseSamples;
  }
  return out;
 }

 function summarizeQueueStatus(segmentReceipts, requiredCount){
  const completedCount = segmentReceipts.filter(r => r.status === 'completed').length;
  const mutedCount = segmentReceipts.filter(r => r.status === 'muted').length;
  if(requiredCount > 0 && completedCount === requiredCount){
   const sources = new Set(segmentReceipts.map(r => r.source).filter(Boolean));
   const source = sources.size === 1 ? [...sources][0] : (sources.size > 1 ? 'mixed' : 'none');
   return {status: 'completed', completedCount, source};
  }
  if(requiredCount > 0 && (completedCount + mutedCount) === requiredCount && mutedCount > 0){
   const sources = new Set(segmentReceipts.map(r => r.source).filter(Boolean));
   const source = sources.size === 1 ? [...sources][0] : (sources.size > 1 ? 'mixed' : 'none');
   return {status: 'muted', completedCount, source};
  }
  const failed = segmentReceipts.filter(r => r.status !== 'completed');
  if(failed.some(r => r.status === 'cancelled')) return {status: 'cancelled', completedCount, source: 'none'};
  if(failed.some(r => r.status === 'muted')) return {status: 'muted', completedCount, source: 'none'};
  if(failed.some(r => r.status === 'timeout')) return {status: 'timeout', completedCount, source: 'none'};
  if(failed.length && failed.every(r => r.status === 'no_engine')) return {status: 'no_engine', completedCount, source: 'none'};
  return {status: 'error', completedCount, source: 'none'};
 }

 function playKeys(segments, options = {}){
  const {
   voiceKeys = global.MoonlightData?.voiceIndex?.keys || null,
   gameAudio = global.GameAudio,
   fetchFn = null,
   audioContextFactory = null,
   pauseMs = 95,
   crossfadeMs = 18,
   rate = 1,
   role = 'prompt',
   fallbackText = '',
   timeoutMs,
   setTimer = setTimeout,
   clearTimer = clearTimeout,
   onResult,
   onDone
  } = options;

  stop('superseded');
  gameAudio?.stop?.('superseded');

  seq += 1;
  const playId = 'phrase-' + seq;
  const plan = planPhrase(segments, {voiceKeys, pauseMs, crossfadeMs});
  const required = plan.requiredKeys;

  let settled = false;
  let activeSource = null;
  let runTimer = null;
  let cancelled = false;
  let resolvePromise;
  const promise = new Promise(r => { resolvePromise = r; });

  const settle = receipt => {
   if(settled) return receipt;
   settled = true;
   if(runTimer){ clearTimer(runTimer); runTimer = null; }
   if(activeRun?.playId === playId) activeRun = null;
   if(activeSource){
    try { activeSource.onended = null; activeSource.stop(); } catch {}
    activeSource = null;
   }
   if(typeof document !== 'undefined' && document.body){
    document.body.classList.remove('is-speaking');
    if(typeof CustomEvent === 'function'){
     try { document.dispatchEvent(new CustomEvent('moonlight:audio-idle')); } catch {}
    }
   }
   global.GameSFX?.setDucking?.(false);
   onResult?.(receipt);
   onDone?.(receipt);
   resolvePromise(receipt);
   return receipt;
  };

  if(!required.length){
   settle({
    playId, role, mode: 'empty', source: 'none', status: 'error',
    reason: 'empty_segments', requiredCount: 0, completedCount: 0, segments: [], missingKeys: [], plan
   });
   return Object.assign(promise, {playId});
  }

  // Verify every required key is either a recorded MP3 or a known pending manifest key.
  const unplayableMissing = plan.missingKeys.filter(k => !gameAudio?.isPending?.(k));
  if(unplayableMissing.length){
   const cleanFallback = String(fallbackText || '').trim();
   if(cleanFallback && typeof gameAudio?.speakPhrase === 'function'){
    const runObj = {
     playId,
     cancel(reason = 'stopped'){
      cancelled = true;
      gameAudio?.stop?.(reason);
      settle({
       playId, role, mode: 'cancelled', source: 'none', status: 'cancelled',
       reason, requiredCount: required.length, completedCount: 0, segments: [], missingKeys: unplayableMissing, plan
      });
     }
    };
    activeRun = runObj;
    gameAudio.speakPhrase(cleanFallback, {
     key: 'phrase-fallback',
     role,
     rate: rate && rate !== 1 ? rate : undefined,
     timeoutMs,
     fromPhraseAudio: true,
     onResult: rec => {
      if(settled) return;
      const doneCount = rec.status === 'completed' ? required.length : 0;
      settle({
       playId,
       role,
       mode: rec.source === 'offline_tts' ? 'offline_tts_fallback' : 'tts_fallback',
       source: rec.source || 'none',
       status: rec.status || 'error',
       started: Boolean(rec.started),
       systemMuted: Boolean(rec.systemMuted),
       reason: rec.reason || null,
       requiredCount: required.length,
       completedCount: doneCount,
       segments: [rec],
       missingKeys: unplayableMissing,
       plan
      });
     }
    });
    return Object.assign(promise, {playId});
   }
   const segs = required.map(k => ({
    key: k,
    status: unplayableMissing.includes(k) ? 'error' : 'skipped',
    source: 'none',
    reason: unplayableMissing.includes(k) ? 'missing_key' : 'aborted_missing_sibling'
   }));
   settle({
    playId, role, mode: 'error', source: 'none', status: 'error',
    reason: 'missing_required_segment', requiredCount: required.length, completedCount: 0,
    segments: segs, missingKeys: unplayableMissing, plan
   });
   return Object.assign(promise, {playId});
  }

  const runObj = {
   playId,
   cancel(reason = 'stopped'){
    cancelled = true;
    gameAudio?.stop?.(reason);
    settle({
     playId, role, mode: 'cancelled', source: 'none', status: 'cancelled',
     reason, requiredCount: required.length, completedCount: 0, segments: [], missingKeys: [], plan
    });
   }
  };
  activeRun = runObj;

  function runSequentialQueue(modeLabel){
   const segReceipts = [];
   let idx = 0;
   function step(){
    if(settled || cancelled) return;
    if(idx >= required.length){
     const agg = summarizeQueueStatus(segReceipts, required.length);
     settle({
      playId, role, mode: modeLabel, source: agg.source, status: agg.status,
      reason: agg.status === 'completed' ? null : (segReceipts.find(r => r.status !== 'completed')?.reason || agg.status),
      requiredCount: required.length, completedCount: agg.completedCount,
      segments: segReceipts, missingKeys: [], plan
     });
     return;
    }
    const key = required[idx++];
    if(!gameAudio?.play){
     segReceipts.push({key, role, source: 'none', status: 'no_engine', started: false, reason: 'no_audio_api'});
     step();
     return;
    }
    gameAudio.play(key, null, null, {
     rate,
     role,
     timeoutMs,
     fromPhraseAudio: true,
     onResult: rec => {
      if(settled) return;
      segReceipts.push(rec);
      if(rec.status === 'cancelled' || cancelled){
       settle({
        playId, role, mode: modeLabel, source: 'none', status: 'cancelled',
        reason: rec.reason || 'cancelled',
        requiredCount: required.length,
        completedCount: segReceipts.filter(r => r.status === 'completed').length,
        segments: segReceipts, missingKeys: [], plan
       });
       return;
      }
      if(rec.status !== 'completed'){
       const agg = summarizeQueueStatus(segReceipts, required.length);
       settle({
        playId, role, mode: modeLabel, source: agg.source, status: agg.status,
        reason: rec.reason || rec.status,
        requiredCount: required.length, completedCount: agg.completedCount,
        segments: segReceipts, missingKeys: [], plan
       });
       return;
      }
      step();
     }
    });
   }
   step();
  }

  const allRecorded = plan.missingKeys.length === 0;
  const canFetch = (typeof fetchFn === 'function')
   || (typeof global.fetch === 'function' && (typeof location === 'undefined' || location.protocol !== 'file:'));
  const ac = (allRecorded && required.length > 1 && canFetch) ? ensureContext(audioContextFactory) : null;

  if(!ac){
   runSequentialQueue(allRecorded ? 'fallback' : 'pending_tts');
   return Object.assign(promise, {playId});
  }

  // Start timeout protection BEFORE fetch/decode so slow or stalled loads never hang indefinitely.
  let stage = 'loading';
  const startTime = Date.now();
  const explicitTimeout = Number.isFinite(timeoutMs);
  const initialGuardMs = explicitTimeout ? Math.max(1, timeoutMs) : 12000;
  const triggerTimeout = () => {
   const reason = stage === 'loading' ? 'webaudio_load_timeout' : 'webaudio_timeout';
   settle({
    playId, role, mode: 'webaudio', source: stage === 'loading' ? 'none' : 'webaudio', status: 'timeout',
    reason, requiredCount: required.length, completedCount: 0,
    segments: required.map(k => ({key: k, role, source: stage === 'loading' ? 'none' : 'webaudio', status: 'timeout', reason})),
    missingKeys: [], plan
   });
  };
  runTimer = setTimer(triggerTimeout, initialGuardMs);

  // Attempt seamless WebAudio stitching; fall back to sequential queue on any fetch/decode error.
  Promise.all(required.map(k => fetchDecoded(ac, k, fetchFn, gameAudio)))
   .then(decoded => {
    if(settled || cancelled) return;
    stage = 'playing';
    const stitched = stitchBuffers(ac, decoded, {pauseMs: plan.pauseMs, crossfadeMs: plan.crossfadeMs});
    const src = ac.createBufferSource();
    src.buffer = stitched;
    if(rate && rate !== 1 && src.playbackRate) src.playbackRate.value = rate;
    src.connect(ac.destination);
    activeSource = src;
    if(typeof document !== 'undefined' && document.body) document.body.classList.add('is-speaking');
    global.GameSFX?.setDucking?.(true);
    if(runTimer){ clearTimer(runTimer); runTimer = null; }
    const elapsed = Date.now() - startTime;
    const playGuardMs = explicitTimeout
     ? Math.max(1, timeoutMs - elapsed)
     : Math.max(8000, Math.ceil((stitched.duration || 4) * 1000 / Math.max(0.5, rate)) + 3000);
    runTimer = setTimer(triggerTimeout, playGuardMs);
    src.onended = () => {
     if(settled || cancelled) return;
     settle({
      playId, role, mode: 'webaudio', source: 'webaudio', status: 'completed',
      reason: null, requiredCount: required.length, completedCount: required.length,
      segments: required.map(k => ({key: k, role, source: 'webaudio', status: 'completed', started: true, reason: null})),
      missingKeys: [], plan
     });
    };
    src.start();
   })
   .catch(() => {
    if(settled || cancelled) return;
    if(runTimer){ clearTimer(runTimer); runTimer = null; }
    runSequentialQueue('fallback');
   });

  return Object.assign(promise, {playId});
 }

 function speakDynamic(text, options = {}){
  const gameAudio = options.gameAudio || global.GameAudio;
  const clean = String(text || '').trim();
  let resolvePromise;
  const promise = new Promise(r => { resolvePromise = r; });
  if(!clean || typeof gameAudio?.speakPhrase !== 'function'){
   const receipt = {playId: 'dynamic-0', role: options.role || 'prompt', mode: 'offline_tts_fallback', source: 'none', status: 'no_engine', started: false, reason: !clean ? 'empty_text' : 'no_audio_api'};
   options.onResult?.(receipt);
   options.onDone?.(receipt);
   resolvePromise(receipt);
   return Object.assign(promise, {playId: receipt.playId});
  }
  const playId = gameAudio.speakPhrase(clean, {
   key: options.key || 'dynamic',
   role: options.role || 'prompt',
   lang: options.lang,
   rate: options.rate,
   timeoutMs: options.timeoutMs,
   onResult: rec => {
    const out = {...rec, mode: rec.source === 'offline_tts' ? 'offline_tts_fallback' : 'tts_fallback'};
    options.onResult?.(out);
    options.onDone?.(out);
    resolvePromise(out);
   }
  });
  return Object.assign(promise, {playId});
 }

 const api = {trimSilenceBounds, planPhrase, playKeys, speakDynamic, stop};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.PhraseAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
