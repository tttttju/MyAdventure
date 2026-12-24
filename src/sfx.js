'use strict';
window.GameSFX = (() => {
 const MUTE_KEY = 'moonlight-post-sfx-muted';
 let ctx = null;
 let muted = false;
 let ambient = null;
 let ducked = false;
 try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch {}

 function ensureContext(){
  if(muted) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if(!AudioCtx) return null;
  if(!ctx){
   try { ctx = new AudioCtx(); } catch { return null; }
  }
  if(ctx.state === 'suspended'){
   ctx.resume().catch(() => {});
  }
  return ctx;
 }

 function tone(ac, freq, start, duration, type = 'sine', peak = 0.08, endFreq = null){
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if(endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
 }

 function noise(ac, start, duration, freq = 1400, peak = 0.035){
  const len = Math.max(1, Math.floor(ac.sampleRate * duration));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for(let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.setValueAtTime(1.2, start);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(peak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(start);
 }

 function startAmbience(){
  if(muted || document.hidden) return;
  const ac = ensureContext();
  if(!ac || ambient) return;
  try {
   const seconds = 3;
   const len = Math.floor(ac.sampleRate * seconds);
   const buf = ac.createBuffer(1, len, ac.sampleRate);
   const data = buf.getChannelData(0);
   let last = 0;
   for(let i = 0; i < len; i++){
    const white = Math.random() * 2 - 1;
    last = (last + 0.025 * white) / 1.025;
    data[i] = last * 2.2;
   }
   const src = ac.createBufferSource();
   src.buffer = buf;
   src.loop = true;
   const filter = ac.createBiquadFilter();
   filter.type = 'bandpass';
   filter.frequency.value = 340;
   filter.Q.value = 0.85;
   const lfo = ac.createOscillator();
   const lfoGain = ac.createGain();
   lfo.frequency.value = 0.16;
   lfoGain.gain.value = 95;
   lfo.connect(lfoGain);
   lfoGain.connect(filter.frequency);
   const gain = ac.createGain();
   gain.gain.setValueAtTime(0.0001, ac.currentTime);
   gain.gain.linearRampToValueAtTime(ducked ? 0.003 : 0.016, ac.currentTime + 1.2);
   src.connect(filter);
   filter.connect(gain);
   gain.connect(ac.destination);
   src.start();
   lfo.start();
   ambient = {src, lfo, gain};
  } catch {}
 }

 function stopAmbience(){
  if(!ambient) return;
  try {
   ambient.src.stop();
   ambient.lfo.stop();
  } catch {}
  ambient = null;
 }

 function setDucking(active){
  ducked = Boolean(active);
  if(!ambient || !ctx) return;
  const target = muted ? 0.0001 : (ducked ? 0.0025 : 0.016);
  try {
   ambient.gain.gain.cancelScheduledValues(ctx.currentTime);
   ambient.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
  } catch {}
 }

 function play(name){
  const ac = ensureContext();
  if(!ac) return;
  const now = ac.currentTime + 0.01;
  switch(name){
   case 'tap':
    tone(ac, 520, now, 0.06, 'triangle', 0.045, 420);
    break;
   case 'map':
    noise(ac, now, 0.16, 1500, 0.038);
    tone(ac, 392, now + 0.02, 0.12, 'sine', 0.035, 523.25);
    break;
   case 'letter':
    noise(ac, now, 0.14, 1800, 0.04);
    tone(ac, 440, now + 0.03, 0.09, 'sine', 0.035, 587);
    break;
   case 'load':
    tone(ac, 523.25, now, 0.11, 'triangle', 0.065);
    tone(ac, 659.25, now + 0.06, 0.13, 'triangle', 0.06);
    break;
   case 'sail':
    noise(ac, now, 0.3, 560, 0.045);
    tone(ac, 240, now + 0.01, 0.12, 'triangle', 0.032, 196);
    tone(ac, 392, now + 0.04, 0.18, 'sine', 0.052);
    tone(ac, 587.33, now + 0.14, 0.24, 'sine', 0.055);
    break;
   case 'winch':
    tone(ac, 260, now, 0.07, 'triangle', 0.05, 310);
    tone(ac, 320, now + 0.08, 0.08, 'triangle', 0.045, 380);
    break;
   case 'lamp':
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(ac, f, now + i * 0.065, 0.36, 'sine', 0.055));
    break;
   case 'deliver':
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => tone(ac, f, now + i * 0.06, 0.32, 'triangle', 0.058));
    tone(ac, 1567.98, now + 0.26, 0.32, 'sine', 0.035);
    break;
   case 'mismatch':
    tone(ac, 329.63, now, 0.16, 'sine', 0.05, 293.66);
    tone(ac, 293.66, now + 0.14, 0.2, 'sine', 0.045, 261.63);
    break;
   case 'stamp':
    tone(ac, 170, now, 0.08, 'triangle', 0.085, 90);
    tone(ac, 880, now + 0.05, 0.2, 'sine', 0.055);
    tone(ac, 1174.66, now + 0.12, 0.28, 'sine', 0.05);
    break;
   case 'echo':
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone(ac, f, now + i * 0.055, 0.24, 'triangle', 0.052));
    break;
   default:
    tone(ac, 520, now, 0.07, 'sine', 0.04);
  }
 }

 function isMuted(){ return muted; }
 function toggleMute(){
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  if(muted) stopAmbience();
  else { play('tap'); startAmbience(); }
  return muted;
 }

 document.addEventListener('visibilitychange', () => {
  if(document.hidden) stopAmbience();
 });

 return {play, isMuted, toggleMute, startAmbience, stopAmbience, setDucking};
})();
