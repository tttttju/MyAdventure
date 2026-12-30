'use strict';
(function(global){
 const ALIASES = {
  duck: ['duck', 'ducks', 'dark', 'dock', 'luck', 'tuck'],
  bear: ['bear', 'bears', 'bare', 'pear', 'pair'],
  frog: ['frog', 'frogs', 'fog', 'log'],
  bird: ['bird', 'birds', 'bud', 'bert', 'board'],
  monkey: ['monkey', 'monkeys', 'munky', 'money'],
  elephant: ['elephant', 'elephants', 'elefant'],
  giraffe: ['giraffe', 'giraffes', 'jeraf', 'raf'],
  dog: ['dog', 'dogs', 'dock', 'dug'],
  cow: ['cow', 'cows', 'cowl'],
  horse: ['horse', 'horses', 'house', 'hoarse'],
  sheep: ['sheep', 'ship', 'cheap'],
  goat: ['goat', 'goats', 'coat', 'boat'],
  tiger: ['tiger', 'tigers', 'tiga'],
  hippo: ['hippo', 'hippos', 'hipo'],
  mouse: ['mouse', 'mouth', 'mice'],
  snake: ['snake', 'snakes', 'snack'],
  crocodile: ['crocodile', 'crocodiles', 'croc'],
  chicken: ['chicken', 'chickens', 'chick']
 };

 function registerAliases(map){
  if(!map || typeof map !== 'object') return;
  for(const [id, words] of Object.entries(map)){
   const key = normalize(id);
   if(!key || !Array.isArray(words)) continue;
   const existing = new Set(ALIASES[key] || [key]);
   for(const w of words){
    const clean = normalize(w);
    if(clean) existing.add(clean);
   }
   ALIASES[key] = [...existing];
  }
 }

 function normalize(text){
  return String(text || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
 }

 function matchDestination(transcript, candidates){
  const clean = normalize(transcript);
  if(!clean || !Array.isArray(candidates) || !candidates.length) return null;
  const words = clean.split(' ');
  const exactHits = candidates.filter(id => words.includes(id) || clean.includes(id));
  if(exactHits.length === 1) return exactHits[0];
  const fuzzyHits = candidates.filter(id => {
   const pool = ALIASES[id] || [id];
   return pool.some(alias => words.includes(alias));
  });
  return fuzzyHits.length === 1 ? fuzzyHits[0] : null;
 }

 const PRIVACY_NOTICE = {
  zh: '提示：浏览器语音识别可能会联网处理声音。本游戏默认关闭麦克风，不会保存原始录音或逐字转写；拒绝授权、离线或不支持时均可直接用“家长确认”、指图、跟读或跳过完成全部内容。',
  en: 'Note: Browser speech recognition may send audio over the network. Mic stays off by default and no raw audio or verbatim transcripts are stored. Parent confirmation, pointing, imitation, or skip always work offline.'
 };

 const PRIVACY_NOTICE_OFFLINE = {
  zh: '本地离线语音已就绪：声音仅在平板内存中由端侧模型即时识别并立即销毁，不上传云端、不保存录音、不做发音打分；关闭麦克风也一样能 100% 通关。',
  en: 'On-device offline speech ready: audio stays strictly in RAM and is discarded immediately — never uploaded, never saved, no pronunciation grading. Everything also works without a mic.'
 };

 function classifyError(code){
  const c = String(code || 'error').toLowerCase();
  if(c === 'not-allowed' || c === 'service-not-allowed' || c === 'permission-denied'){
   return {
    code: c,
    reason: 'denied',
    recoverable: true,
    zh: '未开启麦克风权限，可直接用家长确认、指图或听示范跟读继续，不影响通关。',
    en: 'Microphone permission not granted — use parent confirm, point, or hear model to continue.'
   };
  }
  if(c === 'network' || c === 'offline'){
   return {
    code: c,
    reason: 'offline',
    recoverable: true,
    zh: '当前处于离线或语音服务不可用状态，已切换为免麦方式，可直接继续。',
    en: 'Speech service offline — continue right away without a microphone.'
   };
  }
  if(c === 'unsupported' || c === 'audio-capture'){
   return {
    code: c,
    reason: 'unsupported',
    recoverable: true,
    zh: '当前设备暂不支持浏览器语音识别，可直接用家长确认、指图或跟读完成。',
    en: 'Browser speech recognition is unavailable here — use parent confirm, point, or model.'
   };
  }
  if(c === 'no-speech' || c === 'no-match'){
   return {
    code: c,
    reason: 'no_speech',
    recoverable: true,
    zh: '糖糖刚才没听清，可以再说一遍，或直接点家长确认 / 指图。',
    en: 'Tangtang didn’t quite catch that — try again, point, or tap parent confirm.'
   };
  }
  if(c === 'aborted' || c === 'cancelled'){
   return {
    code: c,
    reason: 'cancelled',
    recoverable: true,
    zh: '已停止收音。',
    en: 'Listening stopped.'
   };
  }
  return {
   code: c,
   reason: 'error',
   recoverable: true,
   zh: '语音识别暂时不可用，可直接用家长确认、指图或跳过继续。',
   en: 'Speech recognition unavailable — continue with parent confirm, point, or skip.'
  };
 }

 function getRecognitionCtor(){
  return global.SpeechRecognition || global.webkitSpeechRecognition || null;
 }

 function getNativeAsr(){
  const bridge = global.NativeBridge;
  return bridge?.asr?.isAvailable?.() ? bridge.asr : null;
 }

 function isOfflineAvailable(){
  return Boolean(getNativeAsr());
 }

 let active = null;
 let activeNativeSession = null;

 function isSupported(){ return Boolean(getNativeAsr() || getRecognitionCtor()); }

 function stop(){
  if(activeNativeSession){
   const sid = activeNativeSession;
   activeNativeSession = null;
   try { global.NativeBridge?.asr?.cancel?.(sid); } catch {}
  }
  if(!active) return;
  try { active.abort(); } catch {}
  active = null;
 }

 function extractAlternatives(payload){
  const list = [];
  if(Array.isArray(payload?.alternatives)){
   for(const item of payload.alternatives){
    const s = String(item || '').trim();
    if(s && !list.includes(s)) list.push(s);
   }
  }
  const primary = String(payload?.transcript || '').trim();
  if(primary && !list.includes(primary)) list.unshift(primary);
  return list;
 }

 function listen({candidates, lang = 'en-GB', onMatch, onNoMatch, onError, onState, onPartial}){
  const nativeAsr = getNativeAsr();
  if(nativeAsr){
   stop();
   let settled = false;
   onState?.(true);
   const res = nativeAsr.start({
    accent: lang,
    hints: Array.isArray(candidates) ? candidates : [],
    maxDurationMs: 5500,
    onPartial: p => { if(!settled) onPartial?.(p); },
    onResult: payload => {
     if(settled) return;
     settled = true;
     activeNativeSession = null;
     onState?.(false);
     const alts = extractAlternatives(payload);
     for(const transcript of alts){
      const hit = matchDestination(transcript, candidates);
      if(hit){
       onMatch?.(hit, transcript);
       return;
      }
     }
     onNoMatch?.(alts[0] || '');
    },
    onError: err => {
     if(settled) return;
     settled = true;
     activeNativeSession = null;
     onState?.(false);
     const code = err?.code || err?.reason || 'error';
     if(code === 'no-speech' || code === 'no-match') onNoMatch?.('');
     else onError?.(code);
    }
   });
   if(res?.ok){
    activeNativeSession = res.sessionId;
    return true;
   }
   onState?.(false);
   onError?.(res?.reason || 'start_failed');
   return false;
  }

  const Rec = getRecognitionCtor();
  if(!Rec){ onError?.('unsupported'); return false; }
  if(typeof navigator !== 'undefined' && navigator.onLine === false){
   onError?.('network');
   return false;
  }
  stop();
  const rec = new Rec();
  active = rec;
  rec.lang = lang;
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let settled = false;
  onState?.(true);
  rec.onresult = event => {
   if(settled) return;
   const results = event.results?.[0];
   if(!results) return;
   for(let i = 0; i < results.length; i++){
    const transcript = results[i]?.transcript || '';
    const hit = matchDestination(transcript, candidates);
    if(hit){
     settled = true;
     active = null;
     onState?.(false);
     onMatch?.(hit, transcript);
     return;
    }
   }
   settled = true;
   active = null;
   onState?.(false);
   onNoMatch?.(results[0]?.transcript || '');
  };
  rec.onerror = event => {
   if(settled) return;
   settled = true;
   active = null;
   onState?.(false);
   onError?.(event?.error || 'error');
  };
  rec.onend = () => {
   if(active === rec) active = null;
   onState?.(false);
   if(!settled){
    settled = true;
    onNoMatch?.('');
   }
  };
  try {
   rec.start();
   return true;
  } catch {
   active = null;
   onState?.(false);
   onError?.('start_failed');
   return false;
  }
 }

 function listenUtterance({lang = 'en-GB', hints = [], maxDurationMs = 6000, onResult, onNoMatch, onError, onState, onPartial} = {}){
  const nativeAsr = getNativeAsr();
  if(nativeAsr){
   stop();
   let settled = false;
   onState?.(true);
   const res = nativeAsr.start({
    accent: lang,
    hints: Array.isArray(hints) ? hints : [],
    maxDurationMs,
    onPartial: p => { if(!settled) onPartial?.(p); },
    onResult: payload => {
     if(settled) return;
     settled = true;
     activeNativeSession = null;
     onState?.(false);
     const alternatives = extractAlternatives(payload);
     if(alternatives.length) onResult?.(alternatives, {source: 'offline_asr', latencyMs: payload?.latencyMs || null});
     else onNoMatch?.(classifyError('no-match'));
    },
    onError: err => {
     if(settled) return;
     settled = true;
     activeNativeSession = null;
     onState?.(false);
     const code = err?.code || err?.reason || 'error';
     if(code === 'no-speech' || code === 'no-match') onNoMatch?.(classifyError(code));
     else onError?.(classifyError(code));
    }
   });
   if(res?.ok){
    activeNativeSession = res.sessionId;
    return true;
   }
   onState?.(false);
   onError?.(classifyError(res?.reason || 'start_failed'));
   return false;
  }

  const Rec = getRecognitionCtor();
  if(!Rec){
   onError?.(classifyError('unsupported'));
   return false;
  }
  if(typeof navigator !== 'undefined' && navigator.onLine === false){
   onError?.(classifyError('network'));
   return false;
  }
  stop();
  const rec = new Rec();
  active = rec;
  rec.lang = lang;
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let settled = false;
  onState?.(true);
  rec.onresult = event => {
   if(settled) return;
   const results = event.results?.[0];
   const alternatives = [];
   if(results){
    for(let i = 0; i < results.length; i++){
     const t = String(results[i]?.transcript || '').trim();
     if(t) alternatives.push(t);
    }
   }
   settled = true;
   active = null;
   onState?.(false);
   if(alternatives.length) onResult?.(alternatives);
   else onNoMatch?.(classifyError('no-match'));
  };
  rec.onerror = event => {
   if(settled) return;
   settled = true;
   active = null;
   onState?.(false);
   onError?.(classifyError(event?.error || 'error'));
  };
  rec.onend = () => {
   if(active === rec) active = null;
   onState?.(false);
   if(!settled){
    settled = true;
    onNoMatch?.(classifyError('no-speech'));
   }
  };
  try {
   rec.start();
   return true;
  } catch {
   active = null;
   onState?.(false);
   onError?.(classifyError('start_failed'));
   return false;
  }
 }

 const api = {
  PRIVACY_NOTICE,
  PRIVACY_NOTICE_OFFLINE,
  classifyError,
  isOfflineAvailable,
  isSupported,
  matchDestination,
  registerAliases,
  listen,
  listenUtterance,
  stop
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.CaptainSpeech = api;
})(typeof window !== 'undefined' ? window : globalThis);
