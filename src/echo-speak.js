'use strict';
(function(global){
 const WORD_ALIASES = {
  duck: ['duck', 'ducks', 'dark', 'dock'],
  bear: ['bear', 'bears', 'bare', 'pear'],
  frog: ['frog', 'frogs', 'fog'],
  bird: ['bird', 'birds', 'bud'],
  lamp: ['lamp', 'lamps', 'lamb'],
  hat: ['hat', 'hats', 'hot', 'cat'],
  bag: ['bag', 'bags', 'back', 'big'],
  jacket: ['jacket', 'jackets'],
  apple: ['apple', 'apples'],
  banana: ['banana', 'bananas'],
  orange: ['orange', 'oranges'],
  pear: ['pear', 'pears', 'bear'],
  blue: ['blue', 'blew'],
  red: ['red', 'read'],
  one: ['one', '1', 'won'],
  two: ['two', '2', 'to', 'too'],
  three: ['three', '3', 'tree']
 };

 function cleanText(text){
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
 }

 function normalizeLevels(samples, bars = 12){
  const count = Math.max(4, Math.min(24, Number(bars) || 12));
  if(!samples || !samples.length) return Array.from({length: count}, () => 0.16);
  const step = Math.max(1, Math.floor(samples.length / count));
  const out = [];
  for(let i = 0; i < count; i++){
   let sum = 0;
   let n = 0;
   const start = i * step;
   const end = Math.min(samples.length, start + step);
   for(let j = start; j < end; j++){
    const v = samples[j];
    // Support Uint8Array time-domain (0..255 centered at 128) or normalized float (-1..1).
    const amp = v > 1.5 ? Math.abs(v - 128) / 128 : Math.abs(v);
    sum += amp;
    n++;
   }
   const avg = n ? sum / n : 0;
   const level = Math.max(0.14, Math.min(1, 0.14 + avg * 2.6));
   out.push(Number(level.toFixed(3)));
  }
  return out;
 }

 function scoreTranscript(transcript, expectedWords){
  const clean = cleanText(transcript);
  const targetList = [...new Set((expectedWords || []).map(w => cleanText(w)).filter(Boolean))];
  if(!clean || !targetList.length) return {matched: false, hits: [], ratio: 0};
  const spoken = new Set(clean.split(' '));
  const hits = [];
  for(const word of targetList){
   const forms = new Set([word, word + 's', word.endsWith('s') ? word.slice(0, -1) : '', ...(WORD_ALIASES[word] || [])].filter(Boolean));
   if([...forms].some(f => spoken.has(f))) hits.push(word);
  }
  const ratio = Number((hits.length / targetList.length).toFixed(2));
  return {matched: hits.length > 0, hits, ratio};
 }

 function cargoPhrase(questData, colorId, itemId){
  const color = questData?.colors?.[colorId];
  const item = questData?.items?.[itemId];
  if(!item) return (colorId ? colorId + ' ' : '') + (itemId || '');
  const plural = Number(color?.count) > 1;
  const noun = (plural ? (item.plural || item.name + 's') : item.name).toLowerCase();
  const mod = (color?.name || colorId || '').toLowerCase();
  if(!mod) return noun;
  if(color?.quantity) return mod[0].toUpperCase() + mod.slice(1) + ' ' + noun + ', please.';
  const article = /^[aeiou]/.test(mod) ? 'An ' : 'A ';
  return article + mod + ' ' + noun + ', please.';
 }

 function resolveVoice(candidates, voiceKeys){
  const set = voiceKeys instanceof Set ? voiceKeys : Array.isArray(voiceKeys) ? new Set(voiceKeys) : null;
  for(const key of candidates){
   if(!key) continue;
   if(!set || set.has(key)) return key;
  }
  return null;
 }

 function buildPrompt({quest, state, questData, voiceKeys}){
  if(!quest || !state || !questData) return null;
  const person = state.phase === 'load' ? state.sender : (state.dest || state.sender);
  const resident = questData.residents?.[person];
  const residentName = resident?.name || person || 'friend';
  const residentZh = resident?.zhName || residentName;

  if(quest.mode === 'multi_basket'){
   const round = (quest.rounds || []).find(r => r.resident === person);
   if(round){
    const orderText = global.BasketBuilder?.formatOrderEn
     ? global.BasketBuilder.formatOrderEn(round.order, questData)
     : (round.order || []).map(o => o.count + ' ' + o.item).join(' and ') + ', please.';
    const validVoice = resolveVoice([...(round.voices || []), quest.voices?.thanks?.[person], person + '-thanks', person], voiceKeys);
    const expectedWords = (round.order || []).map(o => o.item).filter(Boolean);
    return {
     phrase: orderText,
     voiceKey: validVoice,
     expectedWords,
     zhTip: '试着大声念出这份野餐篮点单吧！',
     person: person || null,
     color: null,
     item: round.order?.[0]?.item || quest.item
    };
   }
  }

  let colorId = null;
  let itemId = quest.item;
  let cargoId = null;

  if(state.phase === 'load' && state.cargo){
   const cand = quest.candidates?.find(c => c.id === state.cargo);
   colorId = cand ? cand.color : state.cargo;
   itemId = cand ? cand.item : quest.item;
   cargoId = state.cargo;
  } else if(state.phase === 'thanks'){
   const lastDelivery = [...(state.memories || [])].reverse().find(e => e.type === 'delivery' && e.questId === quest.id && (!person || e.person === person));
   if(lastDelivery){
    colorId = lastDelivery.color || null;
    itemId = lastDelivery.item || quest.item;
    cargoId = colorId && itemId ? colorId + '-' + itemId : null;
   }
  }

  const isCombo = quest.mode === 'combo_delivery';
  const voicePool = [];
  if(person && cargoId && isCombo && quest.voices?.messages?.[person]?.[cargoId]){
   voicePool.push(quest.voices.messages[person][cargoId]);
  }
  if(person && colorId && itemId){
   voicePool.push(person + '-' + colorId + '-' + itemId);
  }
  if(state.phase === 'thanks'){
   if(quest.mode === 'fixed_parcel' && quest.voices?.thanks) voicePool.push(quest.voices.thanks);
   if(typeof quest.voices?.thanks === 'object' && person && quest.voices.thanks[person]) voicePool.push(quest.voices.thanks[person]);
   if(person) voicePool.push(person + '-thanks');
  }
  if(person && quest.voices?.destinations?.[person]) voicePool.push(quest.voices.destinations[person]);
  if(person) voicePool.push(person);

  const voiceKey = resolveVoice(voicePool, voiceKeys);
  let phrase = 'Thank you, ' + residentName + '!';
  let expectedWords = [person].filter(Boolean);
  let zhTip = '试着大声跟糖糖说一遍，不用怕说错！';

  if(colorId && itemId && itemId !== 'invitation'){
   phrase = cargoPhrase(questData, colorId, itemId);
   expectedWords = [colorId, itemId].filter(Boolean);
   zhTip = '跟着糖糖大声读出这件邮包的名字吧！';
  } else if(quest.mode === 'fixed_parcel'){
   phrase = 'Thank you, ' + residentName + '!';
   expectedWords = ['thank', 'you', person].filter(Boolean);
   zhTip = '和小鸟一起说声谢谢吧！';
  } else if(person){
   phrase = 'Thank you, ' + residentName + '!';
   expectedWords = ['thank', 'you', person].filter(Boolean);
   zhTip = '和' + residentZh + '打个招呼吧！';
  }

  return {
   phrase,
   voiceKey,
   expectedWords,
   zhTip,
   person: person || null,
   color: colorId || null,
   item: itemId || null
  };
 }

 let activeSession = null;

 function dispose(){
  if(!activeSession) return;
  const s = activeSession;
  activeSession = null;
  s.cleanup();
 }

 const PREFERRED_MIME_TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm'
 ];

 function pickRecorderMimeType(MR = global.MediaRecorder){
  if(!MR || typeof MR.isTypeSupported !== 'function') return '';
  for(const type of PREFERRED_MIME_TYPES){
   try { if(MR.isTypeSupported(type)) return type; } catch {}
  }
  return '';
 }

 function canRecord(){
  return typeof navigator !== 'undefined' &&
   Boolean(navigator.mediaDevices?.getUserMedia) &&
   typeof global.MediaRecorder !== 'undefined';
 }

 function mount(container, options){
  dispose();
  if(!container || !options?.prompt) return null;
  const {prompt, scaffoldOn = true, say, sfx, onComplete, onCheer} = options;
  const card = document.createElement('div');
  card.className = 'echo-card';
  card.setAttribute('aria-label', 'Echo with Tangtang');

  const head = document.createElement('div');
  head.className = 'echo-head';
  const title = document.createElement('span');
  title.className = 'echo-kicker';
  title.innerHTML = '✦ Echo with Tangtang' + (scaffoldOn ? ' <small lang="zh-CN">跟糖糖说一句</small>' : '');
  const phraseEl = document.createElement('strong');
  phraseEl.className = 'echo-phrase';
  phraseEl.textContent = '“' + prompt.phrase + '”';
  head.append(title, phraseEl);

  const wave = document.createElement('div');
  wave.className = 'echo-wave';
  wave.setAttribute('aria-hidden', 'true');
  const bars = [];
  for(let i = 0; i < 12; i++){
   const bar = document.createElement('span');
   bar.className = 'echo-bar';
   bar.style.setProperty('--lvl', '0.18');
   wave.append(bar);
   bars.push(bar);
  }

  const controls = document.createElement('div');
  controls.className = 'echo-controls';

  const demoBtn = document.createElement('button');
  demoBtn.type = 'button';
  demoBtn.className = 'echo-btn echo-demo';
  demoBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Hear model' + (scaffoldOn ? ' <small lang="zh-CN">听示范</small>' : '') + '</span>';

  const recBtn = document.createElement('button');
  recBtn.type = 'button';
  recBtn.className = 'echo-btn echo-record';
  recBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('mic') : '') + '<span class="echo-rec-label">Record & Echo' + (scaffoldOn ? ' <small lang="zh-CN">点按说一句</small>' : '') + '</span>';

  const replayBtn = document.createElement('button');
  replayBtn.type = 'button';
  replayBtn.className = 'echo-btn echo-replay';
  replayBtn.hidden = true;
  replayBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('play') : '') + '<span>My voice' + (scaffoldOn ? ' <small lang="zh-CN">听我的声音</small>' : '') + '</span>';

  const saidBtn = document.createElement('button');
  saidBtn.type = 'button';
  saidBtn.className = 'echo-btn echo-said';
  saidBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('star') : '') + '<span>I said it!' + (scaffoldOn ? ' <small lang="zh-CN">我大声念完啦</small>' : '') + '</span>';

  const feedback = document.createElement('p');
  feedback.className = 'echo-feedback';
  feedback.setAttribute('aria-live', 'polite');
  feedback.textContent = scaffoldOn ? prompt.zhTip : 'Tap to echo out loud — Tangtang is listening!';

  controls.append(demoBtn, recBtn, replayBtn, saidBtn);
  card.append(head, wave, controls, feedback);
  container.append(card);

  let stream = null;
  let recorder = null;
  let audioCtx = null;
  let rafId = 0;
  let stopTimer = 0;
  let blobUrl = '';
  let playback = null;
  let recording = false;
  let disposed = false;
  let recChunks = [];
  let lastTranscript = '';
  let speechRec = null;

  function setBars(levels){
   for(let i = 0; i < bars.length; i++){
    bars[i].style.setProperty('--lvl', String(levels[i] ?? 0.16));
   }
  }

  function stopTracks(){
   clearTimeout(stopTimer); stopTimer = 0;
   cancelAnimationFrame(rafId); rafId = 0;
   if(speechRec){ try { speechRec.abort(); } catch {} speechRec = null; }
   if(stream){
    for(const t of stream.getTracks()) try { t.stop(); } catch {}
    stream = null;
   }
   if(audioCtx){
    try { audioCtx.close(); } catch {}
    audioCtx = null;
   }
   recording = false;
   card.classList.remove('is-recording');
   const label = recBtn.querySelector('.echo-rec-label');
   if(label) label.innerHTML = 'Record & Echo' + (scaffoldOn ? ' <small lang="zh-CN">再说一句</small>' : '');
   setBars(normalizeLevels(null, bars.length));
  }

  function stopPlayback(){
   if(!playback) return;
   try { playback.pause(); } catch {}
   playback = null;
   global.GameSFX?.setDucking?.(false);
  }

  function celebrate(method, transcript = ''){
   if(disposed) return;
   const score = scoreTranscript(transcript, prompt.expectedWords);
   card.classList.add('is-cheered');
   sfx?.('echo');
   onCheer?.();
   if(score.matched){
    feedback.textContent = scaffoldOn
     ? '太棒了！糖糖听到了 ' + score.hits.join(' · ') + '，给你一颗月光星！'
     : 'Wonderful! Tangtang heard ' + score.hits.join(', ') + '!';
   } else if(method === 'record'){
    feedback.textContent = scaffoldOn
     ? '声音真响亮！糖糖在摇尾巴为你鼓掌呢！'
     : 'Loud and clear! Tangtang is cheering for you!';
   } else {
    feedback.textContent = scaffoldOn
     ? '真勇敢！大声开口说英语，糖糖最喜欢听你念！'
     : 'Great voice! Tangtang loves hearing you read aloud!';
   }
   onComplete?.({
    method,
    phrase: prompt.phrase,
    voiceKey: prompt.voiceKey,
    person: prompt.person,
    item: prompt.item,
    color: prompt.color,
    transcript: transcript || '',
    matched: score.matched,
    hits: score.hits
   });
  }

  function playRecording(){
   if(!blobUrl || disposed) return;
   stopPlayback();
   global.GameAudio?.stop?.();
   const clip = new Audio(blobUrl);
   playback = clip;
   global.GameSFX?.setDucking?.(true);
   clip.onended = clip.onerror = () => {
    if(playback === clip) playback = null;
    global.GameSFX?.setDucking?.(false);
   };
   clip.play().catch(() => {
    if(playback === clip) playback = null;
    global.GameSFX?.setDucking?.(false);
   });
  }

  demoBtn.onclick = () => {
   stopPlayback();
   if(prompt.voiceKey && say){
    say(prompt.voiceKey);
   }
  };
  if(!prompt.voiceKey) demoBtn.hidden = true;

  replayBtn.onclick = playRecording;

  saidBtn.onclick = () => {
   stopTracks();
   stopPlayback();
   if(prompt.voiceKey && say) say(prompt.voiceKey);
   celebrate('self_echo');
  };

  async function startRecording(){
   if(!canRecord()){
    feedback.textContent = scaffoldOn
     ? '当前设备未开启麦克风，大声念完后点“我大声念完啦”一样能收获糖糖欢呼！'
     : 'No microphone needed — read aloud and tap “I said it!”';
    recBtn.disabled = true;
    return;
   }
   stopPlayback();
   global.GameAudio?.stop?.();
   lastTranscript = '';
   recChunks = [];
   try {
    stream = await navigator.mediaDevices.getUserMedia({audio: true});
    if(disposed){ stopTracks(); return; }
    recording = true;
    card.classList.add('is-recording');
    const label = recBtn.querySelector('.echo-rec-label');
    if(label) label.innerHTML = 'Stop' + (scaffoldOn ? ' <small lang="zh-CN">点按结束</small>' : '');
    feedback.textContent = scaffoldOn ? '糖糖竖起耳朵啦，大声说出上面的句子…' : 'Tangtang is listening… say it out loud!';

    // Optional live waveform
    const reduced = global.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const AC = global.AudioContext || global.webkitAudioContext;
    if(AC && !reduced){
     try {
      audioCtx = new AC();
      if(audioCtx.state === 'suspended') audioCtx.resume?.().catch(() => {});
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
       if(!recording || disposed) return;
       analyser.getByteTimeDomainData(buf);
       setBars(normalizeLevels(buf, bars.length));
       rafId = requestAnimationFrame(tick);
      };
      tick();
     } catch {}
    }

    // Optional SpeechRecognition bonus (best-effort, never blocks)
    const Rec = global.SpeechRecognition || global.webkitSpeechRecognition;
    if(Rec){
     try {
      speechRec = new Rec();
      speechRec.lang = global.GameAudio?.accent?.() || 'en-GB';
      speechRec.interimResults = false;
      speechRec.maxAlternatives = 2;
      speechRec.onresult = ev => {
       const t = ev.results?.[0]?.[0]?.transcript || '';
       if(t) lastTranscript = t;
      };
      speechRec.onerror = () => {};
      speechRec.start();
     } catch { speechRec = null; }
    }

    const mimeType = pickRecorderMimeType(global.MediaRecorder);
    recorder = mimeType ? new global.MediaRecorder(stream, {mimeType}) : new global.MediaRecorder(stream);
    recorder.ondataavailable = ev => { if(ev.data?.size) recChunks.push(ev.data); };
    recorder.onstop = () => {
     if(disposed) return;
     const resolvedType = recorder?.mimeType || mimeType || 'audio/mp4';
     const blob = new Blob(recChunks, {type: resolvedType});
     if(blobUrl) try { URL.revokeObjectURL(blobUrl); } catch {}
     blobUrl = blob.size ? URL.createObjectURL(blob) : '';
     replayBtn.hidden = !blobUrl;
     stopTracks();
     if(blobUrl) playRecording();
     celebrate('record', lastTranscript);
    };
    recorder.start();
    stopTimer = setTimeout(() => {
     if(recording && recorder?.state === 'recording'){
      try { recorder.stop(); } catch { stopTracks(); }
     }
    }, 4000);
   } catch {
    stopTracks();
    feedback.textContent = scaffoldOn
     ? '没连上麦克风也没关系！大声跟糖糖念一遍，然后点“我大声念完啦”。'
     : 'Microphone not available — read aloud and tap “I said it!”';
   }
  }

  recBtn.onclick = () => {
   if(recording){
    if(recorder?.state === 'recording'){
     try { recorder.stop(); } catch { stopTracks(); }
    } else stopTracks();
    return;
   }
   startRecording();
  };

  if(!canRecord()){
   recBtn.hidden = true;
  }

  activeSession = {
   cleanup(){
    disposed = true;
    stopTracks();
    stopPlayback();
    if(blobUrl){ try { URL.revokeObjectURL(blobUrl); } catch {} blobUrl = ''; }
    card.remove();
   }
  };
  return activeSession;
 }

 const api = {buildPrompt, normalizeLevels, scoreTranscript, canRecord, pickRecorderMimeType, mount, dispose};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.EchoSpeak = api;
})(typeof window !== 'undefined' ? window : globalThis);
