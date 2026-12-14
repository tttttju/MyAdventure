'use strict';
(function(global){
 const ALIASES = {
  duck: ['duck', 'ducks', 'dark', 'dock', 'luck', 'tuck'],
  bear: ['bear', 'bears', 'bare', 'pear', 'pair'],
  frog: ['frog', 'frogs', 'fog', 'log'],
  bird: ['bird', 'birds', 'bud', 'bert', 'board']
 };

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

 const Recognition = global.SpeechRecognition || global.webkitSpeechRecognition || null;
 let active = null;

 function isSupported(){ return Boolean(Recognition); }

 function stop(){
  if(!active) return;
  try { active.abort(); } catch {}
  active = null;
 }

 function listen({candidates, lang = 'en-GB', onMatch, onNoMatch, onError, onState}){
  if(!Recognition){ onError?.('unsupported'); return false; }
  stop();
  const rec = new Recognition();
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

 const api = {isSupported, matchDestination, listen, stop};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.CaptainSpeech = api;
})(typeof window !== 'undefined' ? window : globalThis);
