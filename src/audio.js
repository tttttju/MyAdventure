'use strict';
window.GameAudio = (() => {
 const accentKey = 'moonlight-post-accent';
 const accentNames = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};
 const index = MoonlightData.voiceIndex;
 const pending = new Set(index.pending || []);
 let selected = index.defaultAccent;
 let current = null;
 let lastKey = null;
 try { selected = localStorage.getItem(accentKey) || selected; } catch {}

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
 function stop(){
  if(!current) return;
  current.onended = current.onerror = null;
  current.pause();
  current = null;
  setSpeaking(false);
 }
 function play(key, failed, finished, options = {}){
  stop();
  lastKey = key;
  if(pending.has(key)){ finished?.(); return; }
  const folder = key.startsWith('zh-') ? '' : accent() + '/';
  const clip = new Audio('assets/voice/' + folder + key + '.mp3');
  const rate = typeof options === 'number' ? options : (options?.rate || 1);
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
  play, stop, preload, accent, setAccent, accentNames,
  isPending: key => pending.has(key),
  availableAccents:() => index.availableAccents
 };
})();
