'use strict';
window.GameSFX = (() => {
 const MUTE_KEY = 'moonlight-post-sfx-muted';
 let ctx = null;
 let muted = false;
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

 function play(name){
  const ac = ensureContext();
  if(!ac) return;
  const now = ac.currentTime + 0.01;
  switch(name){
   case 'tap':
    tone(ac, 520, now, 0.06, 'triangle', 0.045, 420);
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
    noise(ac, now, 0.24, 650, 0.04);
    tone(ac, 392, now + 0.02, 0.18, 'sine', 0.055);
    tone(ac, 523.25, now + 0.12, 0.24, 'sine', 0.06);
    break;
   case 'winch':
    tone(ac, 260, now, 0.07, 'triangle', 0.05, 310);
    tone(ac, 320, now + 0.08, 0.08, 'triangle', 0.045, 380);
    break;
   case 'lamp':
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, f, now + i * 0.07, 0.34, 'sine', 0.06));
    break;
   case 'deliver':
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => tone(ac, f, now + i * 0.065, 0.28, 'triangle', 0.06));
    break;
   case 'mismatch':
    tone(ac, 329.63, now, 0.16, 'sine', 0.05, 293.66);
    tone(ac, 293.66, now + 0.14, 0.2, 'sine', 0.045, 261.63);
    break;
   case 'stamp':
    tone(ac, 180, now, 0.08, 'triangle', 0.08, 95);
    tone(ac, 880, now + 0.05, 0.2, 'sine', 0.055);
    tone(ac, 1174.66, now + 0.12, 0.24, 'sine', 0.05);
    break;
   default:
    tone(ac, 520, now, 0.07, 'sine', 0.04);
  }
 }

 function isMuted(){ return muted; }
 function toggleMute(){
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  if(!muted) play('tap');
  return muted;
 }

 return {play, isMuted, toggleMute};
})();
