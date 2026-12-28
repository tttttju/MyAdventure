'use strict';
window.GameAudio = (() => {
 const accentKey = 'moonlight-post-accent';
 const accentNames = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};
 const index = MoonlightData.voiceIndex;
 const pending = new Set(index.pending || []);
 const pendingTexts = index.pendingTexts || {};
 let selected = index.defaultAccent;
 let current = null;
 let currentUtterance = null;
 let speechTimer = null;
 let lastKey = null;
 let cachedVoices = [];
 try { selected = localStorage.getItem(accentKey) || selected; } catch {}
 // Warm up Safari / iPadOS speechSynthesis voice list early so the first tap speaks immediately.
 try {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if(synth){
   const refreshVoices = () => { try { cachedVoices = synth.getVoices ? synth.getVoices() : []; } catch {} };
   refreshVoices();
   if(typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refreshVoices);
  }
 } catch {}

 function setSpeaking(active, key = ''){
  if(typeof document === 'undefined' || !document.body) return;
  document.body.classList.toggle('is-speaking', active);
  if(active) document.body.dataset.speakingKey = key;
  else delete document.body.dataset.speakingKey;
  window.GameSFX?.setDucking?.(active);
 }

 function accent(){ return index.availableAccents.includes(selected) ? selected : index.defaultAccent; }
 function setAccent(code){
  if(!index.availableAccents.includes(code)) return;
  stop();
  preloaded.clear();
  selected = code;
  try { localStorage.setItem(accentKey, code); } catch {}
 }
 // Warm the cache without playing; invalid keys surface only in devtools.
 const preloaded = new Set();
 function preload(key){
  if(pending.has(key) || preloaded.has(key)) return;
  preloaded.add(key);
  const folder = key.startsWith('zh-') ? '' : accent() + '/';
  const clip = new Audio('assets/voice/' + folder + key + '.mp3');
  clip.preload = 'auto';
  clip.load();
 }

 function cancelSpeech(){
  if(speechTimer){ clearTimeout(speechTimer); speechTimer = null; }
  if(currentUtterance){
   currentUtterance.onend = currentUtterance.onerror = null;
   currentUtterance = null;
  }
  try {
   if(typeof window !== 'undefined' && window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)){
    window.speechSynthesis.cancel();
   }
  } catch {}
 }

 function stop(){
  const hadSpeech = Boolean(currentUtterance);
  cancelSpeech();
  if(!current){
   if(hadSpeech) setSpeaking(false);
   return;
  }
  current.onended = current.onerror = null;
  current.pause();
  current = null;
  setSpeaking(false);
 }

 // Gentle local Web Speech fallback for pending manifest lines & warmup word cards.
 // Resolves immediately when speechSynthesis has no voices (e.g. headless CI/Linux) so nothing ever hangs.
 function speakPhrase(text, options = {}){
  const clean = String(text || '').trim();
  const finished = typeof options === 'function' ? options : options?.onDone;
  if(!clean){ finished?.(); return false; }
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  const Utter = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null;
  if(!synth || !Utter){ finished?.(); return false; }
  let voices = cachedVoices;
  try {
   const live = synth.getVoices ? synth.getVoices() : [];
   if(live.length){ voices = live; cachedVoices = live; }
  } catch {}
  if(!voices.length){ finished?.(); return false; }

  stop();
  const isZh = options?.lang ? String(options.lang).startsWith('zh') : /[\u3400-\u9fff]/.test(clean);
  const lang = options?.lang || (isZh ? 'zh-CN' : accent());
  const rate = Math.max(0.65, Math.min(1.25, Number(options?.rate) || (isZh ? 0.96 : 0.92)));
  const utter = new Utter(clean);
  utter.lang = lang;
  utter.rate = rate;
  const match = voices.find(v => v.lang && v.lang.toLowerCase() === lang.toLowerCase())
   || voices.find(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  if(match) utter.voice = match;

  let settled = false;
  const done = () => {
   if(settled) return;
   settled = true;
   if(speechTimer){ clearTimeout(speechTimer); speechTimer = null; }
   if(currentUtterance === utter) currentUtterance = null;
   setSpeaking(false);
   finished?.();
  };
  utter.onend = done;
  utter.onerror = done;
  currentUtterance = utter;
  setSpeaking(true, options?.key || 'tts');
  // Safety guard so a stalled browser TTS engine never blocks callbacks
  const maxMs = Math.max(2500, Math.min(9000, clean.length * 140));
  speechTimer = setTimeout(done, maxMs);
  try {
   synth.speak(utter);
   return true;
  } catch {
   done();
   return false;
  }
 }

 function play(key, failed, finished, options = {}){
  stop();
  lastKey = key;
  const rate = typeof options === 'number' ? options : (options?.rate || 1);
  if(pending.has(key)){
   const text = pendingTexts[key];
   if(text && !options?.silentPending){
    speakPhrase(text, {key, rate: rate && rate !== 1 ? rate : undefined, onDone: finished});
   } else {
    finished?.();
   }
   return;
  }
  const folder = key.startsWith('zh-') ? '' : accent() + '/';
  const clip = new Audio('assets/voice/' + folder + key + '.mp3');
  if(rate && rate !== 1){
   clip.playbackRate = rate;
   if('preservesPitch' in clip) clip.preservesPitch = true;
  }
  current = clip;
  setSpeaking(true, key);
  const settle = callback => {
   if(current !== clip) return;
   clip.onended = clip.onerror = null;
   current = null;
   setSpeaking(false);
   callback?.();
  };
  clip.onended = () => { if(clip.ended) settle(finished); };
  clip.onerror = () => settle(failed);
  clip.play().catch(() => settle(failed));
 }
 return {
  get current(){return current;},
  get lastKey(){return lastKey;},
  play, speakPhrase, stop, preload, accent, setAccent, accentNames,
  isPending: key => pending.has(key),
  pendingText: key => pendingTexts[key] || '',
  availableAccents:() => index.availableAccents
 };
})();
