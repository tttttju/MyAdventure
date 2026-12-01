'use strict';
window.GameAudio = (() => {
 const accentKey = 'moonlight-post-accent';
 const accentNames = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};
 const index = MoonlightData.voiceIndex;
 let selected = index.defaultAccent;
 let current = null;
 try { selected = localStorage.getItem(accentKey) || selected; } catch {}
 function accent(){ return index.availableAccents.includes(selected) ? selected : index.defaultAccent; }
 function setAccent(code){
  if(!index.availableAccents.includes(code)) return;
  stop();
  selected = code;
  try { localStorage.setItem(accentKey, code); } catch {}
 }
 function stop(){
  if(!current) return;
  current.onended = current.onerror = null;
  current.pause();
  current = null;
 }
 function play(key, failed, finished){
  stop();
  const folder = key.startsWith('zh-') ? '' : accent() + '/';
  const clip = new Audio('assets/voice/' + folder + key + '.mp3');
  current = clip;
  const settle = callback => {
   if(current !== clip) return;
   clip.onended = clip.onerror = null;
   current = null;
   callback?.();
  };
  clip.onended = () => { if(clip.ended) settle(finished); };
  clip.onerror = () => settle(failed);
  clip.play().catch(() => settle(failed));
 }
 return {get current(){return current;}, play, stop, accent, setAccent, accentNames, availableAccents:() => index.availableAccents};
})();
