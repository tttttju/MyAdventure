'use strict';
(function(global){
 // WebAudio composable phrase engine: stitches atomic voice clips seamlessly
 // with silence-trimming + crossfade, and falls back gracefully to <audio> queue on file://.
 const MAX_CACHE = 48;
 const bufferCache = new Map();
 let audioCtx = null;
 let activeSource = null;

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
  const validKeys = [];
  const missingKeys = [];

  for(const raw of segments || []){
   if(typeof raw === 'string'){
    if(!voiceKeys || voiceKeys.has(raw)){
     steps.push({type: 'clip', key: raw});
     validKeys.push(raw);
    } else {
     missingKeys.push(raw);
    }
   } else if(raw && typeof raw === 'object'){
    if(raw.key){
     if(!voiceKeys || voiceKeys.has(raw.key)){
      steps.push({type: 'clip', key: raw.key});
      validKeys.push(raw.key);
     } else {
      missingKeys.push(raw.key);
     }
    } else if(Number.isFinite(raw.pauseMs) && raw.pauseMs > 0){
     steps.push({type: 'pause', ms: raw.pauseMs});
    }
   }
  }
  return {steps, validKeys, missingKeys, pauseMs, crossfadeMs};
 }

 function clipUrl(key){
  const accent = global.GameAudio?.accent?.() || 'en-GB';
  const folder = key.startsWith('zh-') ? '' : accent + '/';
  return 'assets/voice/' + folder + key + '.mp3';
 }

 function ensureContext(){
  const AC = global.AudioContext || global.webkitAudioContext;
  if(!AC) return null;
  if(!audioCtx){
   try { audioCtx = new AC(); } catch { return null; }
  }
  if(audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
 }

 function stop(){
  if(!activeSource) return;
  try { activeSource.onended = null; activeSource.stop(); } catch {}
  activeSource = null;
  if(typeof document !== 'undefined' && document.body){
   document.body.classList.remove('is-speaking');
  }
  global.GameSFX?.setDucking?.(false);
 }

 async function fetchDecoded(ac, key){
  const url = clipUrl(key);
  if(bufferCache.has(url)) return bufferCache.get(url);
  const res = await fetch(url);
  if(!res.ok) throw new Error('HTTP ' + res.status);
  const arr = await res.arrayBuffer();
  const buf = await ac.decodeAudioData(arr);
  if(bufferCache.size >= MAX_CACHE){
   const oldest = bufferCache.keys().next().value;
   bufferCache.delete(oldest);
  }
  bufferCache.set(url, buf);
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

 function playFallbackQueue(keys, done, rate = 1){
  const queue = [...keys];
  (function next(){
   const key = queue.shift();
   if(!key){ done?.(); return; }
   if(global.GameAudio?.play){
    global.GameAudio.play(key, next, next, {rate});
   } else {
    done?.();
   }
  })();
 }

 async function playKeys(segments, options = {}){
  const {voiceKeys = global.MoonlightData?.voiceIndex?.keys || null, pauseMs = 95, crossfadeMs = 18, rate = 1, onDone} = options;
  const plan = planPhrase(segments, {voiceKeys, pauseMs, crossfadeMs});
  if(!plan.validKeys.length){
   // If all requested keys are pending manifest entries, fall back gracefully to GameAudio queue (Web Speech).
   const pendingFallback = (plan.missingKeys || []).filter(k => global.GameAudio?.isPending?.(k));
   if(pendingFallback.length){
    stop();
    global.GameAudio?.stop?.();
    playFallbackQueue(pendingFallback, onDone, rate);
    return {mode: 'pending_tts', plan};
   }
   onDone?.();
   return {mode: 'empty', plan};
  }

  stop();
  global.GameAudio?.stop?.();

  // On file:// protocol browsers block fetch() for local MP3s; fall back directly to <audio> queue.
  const canFetch = typeof fetch === 'function' && typeof location !== 'undefined' && location.protocol !== 'file:';
  const ac = canFetch ? ensureContext() : null;
  if(!ac || plan.validKeys.length === 1){
   playFallbackQueue(plan.validKeys, onDone, rate);
   return {mode: 'fallback', plan};
  }

  try {
   const decoded = await Promise.all(plan.validKeys.map(k => fetchDecoded(ac, k)));
   const stitched = stitchBuffers(ac, decoded, {pauseMs: plan.pauseMs, crossfadeMs: plan.crossfadeMs});
   const src = ac.createBufferSource();
   src.buffer = stitched;
   if(rate && rate !== 1) src.playbackRate.value = rate;
   src.connect(ac.destination);
   activeSource = src;
   if(typeof document !== 'undefined' && document.body) document.body.classList.add('is-speaking');
   global.GameSFX?.setDucking?.(true);
   src.onended = () => {
    if(activeSource === src) activeSource = null;
    if(typeof document !== 'undefined' && document.body) document.body.classList.remove('is-speaking');
    global.GameSFX?.setDucking?.(false);
    onDone?.();
   };
   src.start();
   return {mode: 'webaudio', plan, duration: stitched.duration};
  } catch {
   playFallbackQueue(plan.validKeys, onDone, rate);
   return {mode: 'fallback', plan};
  }
 }

 const api = {trimSilenceBounds, planPhrase, playKeys, stop};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.PhraseAudio = api;
})(typeof window !== 'undefined' ? window : globalThis);
