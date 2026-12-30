'use strict';
(function(global){
 const CLOTHING_ITEMS = new Set(['jacket', 'bag', 'hat', 'dress', 'shirt', 'shoe', 'sock', 'skirt', 'glasses']);
 const FRUIT_ITEMS = new Set(['apple', 'banana', 'orange', 'pear']);
 const COLOR_ATTRIBUTES = new Set(['red', 'blue', 'yellow', 'green', 'pink', 'purple', 'orange', 'black', 'white', 'brown']);
 const QUANTITY_ATTRIBUTES = new Set(['one', 'two', 'three', 'four', 'five']);
 const NUMBER_TO_WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five'};
 const WORD_TO_NUMBER = {one: 1, two: 2, three: 3, four: 4, five: 5};
 const POLITE_PHRASES = ['please', 'thank you', 'thanks'];

 const EXACT_WORD_FORMS = {
  one: ['one', '1'],
  two: ['two', '2'],
  three: ['three', '3'],
  four: ['four', '4'],
  five: ['five', '5'],
  glasses: ['glasses', 'glass'],
  dress: ['dress', 'dresses'],
  shoe: ['shoe', 'shoes'],
  sock: ['sock', 'socks'],
  skirt: ['skirt', 'skirts'],
  shirt: ['shirt', 'shirts'],
  jacket: ['jacket', 'jackets'],
  bag: ['bag', 'bags'],
  hat: ['hat', 'hats'],
  apple: ['apple', 'apples'],
  banana: ['banana', 'bananas'],
  orange: ['orange', 'oranges'],
  pear: ['pear', 'pears']
 };

 const AMBIGUOUS_HOMOPHONES = {
  pear: ['bear', 'pair', 'bare'],
  bear: ['pear', 'pair', 'bare'],
  red: ['read'],
  blue: ['blew'],
  one: ['won'],
  two: ['to', 'too'],
  three: ['tree'],
  bag: ['back', 'big', 'bug'],
  hat: ['hot', 'cat', 'hut'],
  shoe: ['show', 'shoo'],
  sock: ['rock', 'shock', 'sack'],
  shirt: ['short'],
  dress: ['press'],
  duck: ['dark', 'dock'],
  frog: ['fog'],
  bird: ['bud', 'board'],
  lamp: ['lamb']
 };

 const WORD_ALIASES = {
  duck: ['duck', 'ducks', 'dark', 'dock'],
  bear: ['bear', 'bears', 'bare', 'pear'],
  frog: ['frog', 'frogs', 'fog'],
  bird: ['bird', 'birds', 'bud'],
  lamp: ['lamp', 'lamps', 'lamb'],
  hat: ['hat', 'hats', 'hot', 'cat'],
  bag: ['bag', 'bags', 'back', 'big'],
  jacket: ['jacket', 'jackets'],
  dress: ['dress', 'dresses'],
  shirt: ['shirt', 'shirts'],
  shoe: ['shoe', 'shoes'],
  sock: ['sock', 'socks'],
  skirt: ['skirt', 'skirts'],
  glasses: ['glasses'],
  apple: ['apple', 'apples'],
  banana: ['banana', 'bananas'],
  orange: ['orange', 'oranges'],
  pear: ['pear', 'pears', 'bear'],
  blue: ['blue', 'blew'],
  red: ['red', 'read'],
  yellow: ['yellow'],
  green: ['green'],
  pink: ['pink'],
  purple: ['purple'],
  black: ['black'],
  white: ['white'],
  brown: ['brown'],
  one: ['one', '1', 'won'],
  two: ['two', '2', 'to', 'too'],
  three: ['three', '3', 'tree']
 };

 function cleanText(text){
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
 }

 function exactFormsFor(word){
  const base = cleanText(word);
  if(!base) return new Set();
  const list = [base, ...(EXACT_WORD_FORMS[base] || [])];
  if(!base.endsWith('s')) list.push(base + 's');
  else if(base.length > 3) list.push(base.slice(0, -1));
  return new Set(list.filter(Boolean));
 }

 function matchTargetToken(tokens, word){
  const base = cleanText(word);
  if(!base || !tokens.length) return 'none';
  const tokenSet = new Set(tokens);
  for(const f of exactFormsFor(base)){
   if(tokenSet.has(f)) return 'exact';
  }
  const homophones = AMBIGUOUS_HOMOPHONES[base] || [];
  for(const h of homophones){
   if(tokenSet.has(h)) return 'ambiguous';
  }
  return 'none';
 }

 function detectPolite(clean){
  if(!clean) return false;
  return POLITE_PHRASES.some(p => clean === p || clean.includes(' ' + p) || clean.includes(p + ' '));
 }

 function followupPromptFor(orderSpec, missingPart){
  const isFruit = orderSpec?.kind === 'fruit' || QUANTITY_ATTRIBUTES.has(cleanText(orderSpec?.attribute));
  if(missingPart === 'attribute'){
   return isFruit
    ? {kind: 'count', en: 'How many?', zh: '糖糖拿着两份水果问：要几个呢？（How many?）'}
    : {kind: 'color', en: 'Which colour?', zh: '糖糖举起两件问：要什么颜色呢？（Which colour?）'};
  }
  return isFruit
   ? {kind: 'item', en: 'Which fruit?', zh: '糖糖问：要哪一种水果呢？（Which fruit?）'}
   : {kind: 'item', en: 'Which thing?', zh: '糖糖问：要装哪一件东西呢？（Which thing?）'};
 }

 /**
  * D01: Evaluate expressive information sufficiency for a reverse-delegation order.
  * Distinguishes: complete, after_followup, item_only, attribute_only, imitation, gesture, unconfirmed.
  * Never stores verbatim transcripts in output; flags ambiguous homophones for confirmation instead of judging pronunciation.
  */
 function evaluateExpressiveAttempt(input, orderSpec = {}){
  const req = typeof input === 'string'
   ? {transcript: input, mode: 'initial', source: 'auto_match'}
   : (input || {});
  const mode = req.mode || 'initial';
  const item = cleanText(orderSpec.item);
  const attribute = cleanText(orderSpec.attribute || (orderSpec.count ? NUMBER_TO_WORD[orderSpec.count] : ''));
  const kind = orderSpec.kind || (FRUIT_ITEMS.has(item) || QUANTITY_ATTRIBUTES.has(attribute) ? 'fruit' : 'clothing');
  const clean = cleanText(req.transcript);
  const tokens = clean ? clean.split(' ') : [];
  const polite = Boolean(req.polite) || detectPolite(clean);

  const baseResult = {
   outcome: 'unconfirmed',
   sufficient: false,
   source: req.source || 'none',
   kind,
   item,
   attribute,
   itemMatched: false,
   attributeMatched: false,
   polite,
   ambiguous: false,
   needsConfirmation: false,
   needsFollowup: false,
   skipped: false,
   ambiguousWords: [],
   followupKind: null,
   followupPromptEn: '',
   followupPromptZh: ''
  };

  if(mode === 'skip'){
   return {...baseResult, outcome: 'unconfirmed', source: 'none', skipped: true};
  }
  if(mode === 'gesture'){
   return {...baseResult, outcome: 'gesture', source: req.source || 'gesture'};
  }
  if(mode === 'imitation'){
   return {
    ...baseResult,
    outcome: 'imitation',
    source: req.source || 'imitation',
    itemMatched: true,
    attributeMatched: true
   };
  }
  if(req.source === 'parent_confirm' && req.parentOutcome){
   const po = req.parentOutcome;
   const isComplete = po === 'complete' || po === 'after_followup';
   const itemMatched = isComplete || po === 'item_only' || Boolean(req.priorItemMatched);
   const attributeMatched = isComplete || po === 'attribute_only' || Boolean(req.priorAttributeMatched);
   const needsFollowup = po === 'item_only' || po === 'attribute_only';
   const fu = needsFollowup ? followupPromptFor({kind, attribute}, po === 'item_only' ? 'attribute' : 'item') : null;
   return {
    ...baseResult,
    outcome: po,
    sufficient: isComplete,
    source: 'parent_confirm',
    itemMatched,
    attributeMatched,
    needsFollowup,
    followupKind: fu?.kind || null,
    followupPromptEn: fu?.en || '',
    followupPromptZh: fu?.zh || ''
   };
  }

  // Automated speech-recognition transcript evaluation
  const source = req.source || 'auto_match';
  if(!tokens.length){
   return {...baseResult, outcome: 'unconfirmed', source};
  }

  const itemStatus = matchTargetToken(tokens, item);
  const attrStatus = matchTargetToken(tokens, attribute);
  const ambiguousWords = [];
  if(itemStatus === 'ambiguous') ambiguousWords.push(item);
  if(attrStatus === 'ambiguous') ambiguousWords.push(attribute);

  if(ambiguousWords.length > 0){
   return {
    ...baseResult,
    outcome: 'unconfirmed',
    sufficient: false,
    source,
    itemMatched: itemStatus === 'exact',
    attributeMatched: attrStatus === 'exact',
    ambiguous: true,
    needsConfirmation: true,
    ambiguousWords
   };
  }

  const itemExact = itemStatus === 'exact';
  const attrExact = attrStatus === 'exact';

  if(mode === 'followup'){
   const hasItem = itemExact || Boolean(req.priorItemMatched);
   const hasAttr = attrExact || Boolean(req.priorAttributeMatched);
   if(hasItem && hasAttr && ((req.priorItemMatched && attrExact) || (req.priorAttributeMatched && itemExact) || (itemExact && attrExact))){
    return {
     ...baseResult,
     outcome: 'after_followup',
     sufficient: true,
     source,
     itemMatched: true,
     attributeMatched: true
    };
   }
   return {
    ...baseResult,
    outcome: 'unconfirmed',
    sufficient: false,
    source,
    itemMatched: hasItem,
    attributeMatched: hasAttr
   };
  }

  if(itemExact && attrExact){
   return {
    ...baseResult,
    outcome: 'complete',
    sufficient: true,
    source,
    itemMatched: true,
    attributeMatched: true
   };
  }
  if(itemExact && !attrExact){
   const fu = followupPromptFor({kind, attribute}, 'attribute');
   return {
    ...baseResult,
    outcome: 'item_only',
    sufficient: false,
    source,
    itemMatched: true,
    attributeMatched: false,
    needsFollowup: true,
    followupKind: fu.kind,
    followupPromptEn: fu.en,
    followupPromptZh: fu.zh
   };
  }
  if(!itemExact && attrExact){
   const fu = followupPromptFor({kind, attribute}, 'item');
   return {
    ...baseResult,
    outcome: 'attribute_only',
    sufficient: false,
    source,
    itemMatched: false,
    attributeMatched: true,
    needsFollowup: true,
    followupKind: fu.kind,
    followupPromptEn: fu.en,
    followupPromptZh: fu.zh
   };
  }

  return {...baseResult, outcome: 'unconfirmed', sufficient: false, source};
 }

 function evaluateAlternatives(alternatives, orderSpec, extra = {}){
  const list = Array.isArray(alternatives) ? alternatives.filter(Boolean) : [];
  if(!list.length) return evaluateExpressiveAttempt({...extra, transcript: ''}, orderSpec);
  const rank = {complete: 6, after_followup: 5, item_only: 4, attribute_only: 3, unconfirmed: 1};
  let best = null;
  let bestScore = -1;
  for(const transcript of list){
   const res = evaluateExpressiveAttempt({...extra, transcript, source: extra.source || 'auto_match'}, orderSpec);
   const s = (rank[res.outcome] || 0) * 10 + (res.ambiguous ? 5 : 0) + (res.polite ? 1 : 0);
   if(s > bestScore){
    best = res;
    bestScore = s;
   }
  }
  return best;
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

 const PLURAL_ONLY_NOUNS = new Set(['shoes', 'socks', 'glasses', 'trousers', 'pants', 'shorts', 'jeans']);
 const UNCOUNTABLE_NOUNS = new Set(['bread', 'milk', 'juice', 'water', 'rice']);

 function cargoPhrase(questData, colorId, itemId){
  const color = questData?.colors?.[colorId];
  const item = questData?.items?.[itemId];
  if(!item) return (colorId ? colorId + ' ' : '') + (itemId || '');
  const count = Number(color?.count) || 1;
  const plural = count > 1;
  const rawName = String(item.name || itemId || '').toLowerCase();
  const isPluralNoun = Boolean(item.pluralOnly) || PLURAL_ONLY_NOUNS.has(rawName);
  const noun = (plural && !isPluralNoun ? String(item.plural || rawName + 's') : rawName).toLowerCase();
  const mod = (color?.name || colorId || '').toLowerCase();
  if(!mod) return noun;
  const capMod = mod[0].toUpperCase() + mod.slice(1);
  if(color?.quantity){
   if(itemId === 'bread') return capMod + ' ' + (plural ? 'loaves of bread' : 'loaf of bread') + ', please.';
   if(itemId === 'milk') return capMod + ' ' + (plural ? 'bottles of milk' : 'bottle of milk') + ', please.';
   if(itemId === 'juice') return capMod + ' ' + (plural ? 'cups of juice' : 'cup of juice') + ', please.';
   return capMod + ' ' + noun + ', please.';
  }
  if(isPluralNoun || UNCOUNTABLE_NOUNS.has(noun)){
   return capMod + ' ' + noun + ', please.';
  }
  const article = /^[aeiou]/i.test(mod) ? 'An ' : 'A ';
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

 function buildReverseHints(orderSpec = {}){
  const set = new Set();
  const add = w => {
   const c = cleanText(w);
   if(c) set.add(c);
  };
  add(orderSpec.item);
  add(orderSpec.attribute);
  add(orderSpec.modelPhrase);
  for(const opt of [...(orderSpec.followupOptions || []), ...(orderSpec.itemFollowupOptions || [])]){
   add(opt?.item);
   add(opt?.attribute);
  }
  return [...set].slice(0, 6);
 }

 function hasNativeOfflineAsr(){
  return Boolean(global.NativeBridge?.asr?.isAvailable?.());
 }

 function canRecord(){
  if(hasNativeOfflineAsr()) return true;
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
  let nativeAsrSession = null;

  function setBars(levels){
   for(let i = 0; i < bars.length; i++){
    bars[i].style.setProperty('--lvl', String(levels[i] ?? 0.16));
   }
  }

  function stopTracks(){
   clearTimeout(stopTimer); stopTimer = 0;
   cancelAnimationFrame(rafId); rafId = 0;
   if(nativeAsrSession){
    const sid = nativeAsrSession;
    nativeAsrSession = null;
    try { global.NativeBridge?.asr?.cancel?.(sid); } catch {}
   }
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
   if(hasNativeOfflineAsr()){
    stopPlayback();
    global.GameAudio?.stop?.();
    lastTranscript = '';
    recording = true;
    card.classList.add('is-recording');
    const label = recBtn.querySelector('.echo-rec-label');
    if(label) label.innerHTML = 'Stop' + (scaffoldOn ? ' <small lang="zh-CN">点按结束</small>' : '');
    feedback.textContent = scaffoldOn ? '糖糖竖起耳朵离线倾听啦，大声说出上面的句子…' : 'Tangtang is listening offline… say it out loud!';
    const started = global.NativeBridge.asr.start({
     accent: global.GameAudio?.accent?.() || 'en-GB',
     hints: Array.isArray(prompt.expectedWords) ? prompt.expectedWords : [],
     maxDurationMs: 5000,
     onPartial: ev => {
      if(disposed || !recording) return;
      const rms = Number(ev?.rms) || 0;
      const peak = Math.max(0.18, Math.min(0.95, rms * 5.2));
      setBars(bars.map((_, idx) => Number((peak * (0.55 + 0.45 * Math.sin(idx + Date.now() / 140))).toFixed(2))));
     },
     onResult: payload => {
      nativeAsrSession = null;
      if(disposed) return;
      const alts = Array.isArray(payload?.alternatives) && payload.alternatives.length
       ? payload.alternatives
       : [payload?.transcript || ''];
      let best = alts[0] || '';
      for(const cand of alts){
       if(scoreTranscript(cand, prompt.expectedWords).matched){ best = cand; break; }
      }
      stopTracks();
      celebrate('offline_asr', best);
     },
     onError: err => {
      nativeAsrSession = null;
      if(disposed) return;
      stopTracks();
      const code = String(err?.code || err?.reason || '');
      if(code === 'permission-denied'){
       feedback.textContent = scaffoldOn
        ? '未开启麦克风也没关系！大声念完后点“我大声念完啦”一样能收获糖糖欢呼！'
        : 'No microphone needed — read aloud and tap “I said it!”';
      } else {
       feedback.textContent = scaffoldOn
        ? '糖糖刚才没听清，可以再点按说一句，或直接点“我大声念完啦”。'
        : 'Tangtang didn’t quite catch that — try again or tap “I said it!”';
      }
     }
    });
    if(started?.ok){
     nativeAsrSession = started.sessionId;
     return;
    }
    stopTracks();
   }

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
    if(nativeAsrSession){
     global.NativeBridge?.asr?.stop?.(nativeAsrSession);
     return;
    }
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

 function reverseScopeKey(quest, state){
  if(!quest?.id) return '';
  const runId = state?.dailyReview?.runId || state?.bagRun?.runId || 'main';
  return quest.id + ':' + runId;
 }

 function bakedArtCount(artPath){
  const file = String(artPath || '').split('/').pop().toLowerCase();
  if(/^one-/.test(file)) return 1;
  if(/^two-/.test(file)) return 2;
  if(/^three-/.test(file)) return 3;
  if(/^four-/.test(file)) return 4;
  return 1;
 }

 function itemArtPath(questData, quest, colorId, itemId){
  const key = colorId ? colorId + '-' + itemId : itemId;
  // 1. Prefer the exact color/quantity candidate art on the current quest (fixes P0-1 color mismatch!)
  const cand = (quest?.candidates || []).find(c => c.id === key || (c.color === colorId && c.item === itemId));
  if(cand?.art) return cand.art;
  if(quest?.art?.items?.[key]) return quest.art.items[key];
  // 2. Search across other quests in questData for an exact color/quantity candidate asset (e.g. voyage-16-lunch -> two-apple.webp)
  if(colorId && Array.isArray(questData?.quests)){
   for(const q of questData.quests){
    const hit = (q.candidates || []).find(c => c.id === key || (c.color === colorId && c.item === itemId));
    if(hit?.art) return hit.art;
   }
  }
  if(quest?.art?.items?.[itemId]) return quest.art.items[itemId];
  if(questData?.items?.[itemId]?.art) return questData.items[itemId].art;
  return 'assets/art/' + itemId + '.webp';
 }

 function computeRenderCount(artPath, targetCount){
  const desired = Math.max(1, Math.min(4, Number(targetCount) || 1));
  const baked = bakedArtCount(artPath);
  // If the image already depicts the exact quantity (e.g. two-orange.webp, three-orange.webp), render it ONCE!
  if(baked === desired) return 1;
  if(baked === 1) return desired;
  // Never multiply a multi-count asset into an inaccurate total (e.g. 2 x two-orange = 4)
  return 1;
 }

 function buildReverseOrder({quest, state, questData, voiceKeys, ignoreCompleted = false} = {}){
  if(!quest || !questData) return null;
  const scopeKey = reverseScopeKey(quest, state);
  if(!ignoreCompleted && scopeKey && state?.reverseOrderDone?.[scopeKey]) return null;

  const person = state?.dest || state?.sender || quest.residents?.[0] || 'duck';

  // Case 1: Fruit multi_basket (e.g. voyage-16-lunch)
  if(quest.mode === 'multi_basket'){
   const rounds = Array.isArray(quest.rounds) ? quest.rounds : [];
   let fruitOrder = null;
   for(const r of rounds){
    for(const entry of r.order || []){
     if(FRUIT_ITEMS.has(cleanText(entry.item))){
      fruitOrder = {item: cleanText(entry.item), count: Number(entry.count) || 2, resident: r.resident || person};
      if(r.resident === person) break;
     }
    }
    if(fruitOrder && fruitOrder.resident === person) break;
   }
   if(!fruitOrder) return null;
   const targetCount = Math.max(1, Math.min(3, fruitOrder.count));
   const altCount = targetCount === 2 ? 1 : 2;
   const targetAttr = NUMBER_TO_WORD[targetCount] || 'two';
   const altAttr = NUMBER_TO_WORD[altCount] || 'one';
   const art = itemArtPath(questData, quest, targetAttr, fruitOrder.item);
   const altArt = itemArtPath(questData, quest, altAttr, fruitOrder.item);
   const voiceKey = resolveVoice([
    targetAttr + '-' + fruitOrder.item,
    quest.voices?.answers?.[targetAttr + '-' + fruitOrder.item],
    fruitOrder.resident + '-' + targetAttr + '-' + fruitOrder.item
   ], voiceKeys);
   const modelPhrase = cargoPhrase(questData, targetAttr, fruitOrder.item);
   return {
    scopeKey,
    questId: quest.id,
    kind: 'fruit',
    person: fruitOrder.resident,
    item: fruitOrder.item,
    attribute: targetAttr,
    count: targetCount,
    art,
    renderCount: computeRenderCount(art, targetCount),
    modelPhrase,
    voiceKey,
    followupOptions: [
     {id: altAttr + '-' + fruitOrder.item, item: fruitOrder.item, attribute: altAttr, count: altCount, art: altArt, renderCount: computeRenderCount(altArt, altCount), isTarget: false},
     {id: targetAttr + '-' + fruitOrder.item, item: fruitOrder.item, attribute: targetAttr, count: targetCount, art, renderCount: computeRenderCount(art, targetCount), isTarget: true}
    ]
   };
  }

  // Case 2: Clothing or Fruit combo_delivery quests
  const allCandidates = Array.isArray(quest.candidates) ? quest.candidates : [];
  if(!allCandidates.length) return null;
  const reqColors = Array.isArray(quest.colors) && quest.colors.length ? new Set(quest.colors) : null;
  const candidates = reqColors ? allCandidates.filter(c => reqColors.has(c.color)) : allCandidates;

  const fruitCandidates = candidates.filter(c => FRUIT_ITEMS.has(cleanText(c.item)) && QUANTITY_ATTRIBUTES.has(cleanText(c.color)));
  const clothingCandidates = candidates.filter(c => CLOTHING_ITEMS.has(cleanText(c.item)) && COLOR_ATTRIBUTES.has(cleanText(c.color)));

  const pool = fruitCandidates.length ? fruitCandidates : clothingCandidates;
  if(!pool.length) return null;
  const kind = fruitCandidates.length ? 'fruit' : 'clothing';

  // Pick a target candidate that creates a fresh information gap (prefer different from last delivered cargo when possible)
  const lastDelivery = [...(state?.memories || [])].reverse().find(e => e.type === 'delivery' && e.questId === quest.id);
  const lastId = lastDelivery && lastDelivery.color && lastDelivery.item ? lastDelivery.color + '-' + lastDelivery.item : '';
  const target = pool.find(c => c.id !== lastId && (kind === 'fruit' ? c.color === 'two' : true))
   || pool.find(c => c.id !== lastId)
   || pool[0];

  const targetItem = cleanText(target.item);
  const targetAttr = cleanText(target.color);
  const targetCount = kind === 'fruit' ? (WORD_TO_NUMBER[targetAttr] || Number(questData.colors?.[targetAttr]?.count) || 1) : 1;

  // Same item, different attribute for follow-up ("How many?" / "Which colour?")
  const contrastAttrCand = pool.find(c => cleanText(c.item) === targetItem && cleanText(c.color) !== targetAttr);
  // Different item, same attribute for attribute_only follow-up ("Which thing?" / "Which fruit?")
  const contrastItemCand = pool.find(c => cleanText(c.item) !== targetItem && cleanText(c.color) === targetAttr);

  const art = itemArtPath(questData, quest, targetAttr, targetItem);
  const voiceKey = resolveVoice([
   quest.voices?.answers?.[target.id],
   person + '-' + target.id,
   quest.voices?.messages?.[person]?.[target.id]
  ], voiceKeys);

  const altAttr = contrastAttrCand ? cleanText(contrastAttrCand.color) : (kind === 'fruit' ? (targetCount === 2 ? 'one' : 'two') : (targetAttr === 'red' ? 'blue' : 'red'));
  const altCount = kind === 'fruit' ? (WORD_TO_NUMBER[altAttr] || 1) : 1;
  const altArt = itemArtPath(questData, quest, altAttr, targetItem);

  const followupOptions = [
   {id: altAttr + '-' + targetItem, item: targetItem, attribute: altAttr, count: altCount, art: altArt, renderCount: computeRenderCount(altArt, altCount), isTarget: false},
   {id: target.id, item: targetItem, attribute: targetAttr, count: targetCount, art, renderCount: computeRenderCount(art, targetCount), isTarget: true}
  ];

  const altItemArt = contrastItemCand ? itemArtPath(questData, quest, targetAttr, cleanText(contrastItemCand.item)) : altArt;
  const itemFollowupOptions = contrastItemCand ? [
   {
    id: contrastItemCand.id,
    item: cleanText(contrastItemCand.item),
    attribute: targetAttr,
    count: targetCount,
    art: altItemArt,
    renderCount: computeRenderCount(altItemArt, targetCount),
    isTarget: false
   },
   {id: target.id, item: targetItem, attribute: targetAttr, count: targetCount, art, renderCount: computeRenderCount(art, targetCount), isTarget: true}
  ] : followupOptions;

  return {
   scopeKey,
   questId: quest.id,
   kind,
   person,
   item: targetItem,
   attribute: targetAttr,
   count: targetCount,
   art,
   renderCount: computeRenderCount(art, targetCount),
   modelPhrase: cargoPhrase(questData, targetAttr, targetItem),
   voiceKey,
   followupOptions,
   itemFollowupOptions
  };
 }

 function canInviteReverseOrder(quest, state, questData){
  return Boolean(buildReverseOrder({quest, state, questData}));
 }

 function renderVisualOrder(container, art, count, altLabel, explicitRenderCount){
  container.innerHTML = '';
  const n = explicitRenderCount !== undefined
   ? Math.max(1, Math.min(4, Number(explicitRenderCount) || 1))
   : computeRenderCount(art, count);
  container.dataset.count = String(Number(count) || 1);
  container.dataset.renderCount = String(n);
  for(let i = 0; i < n; i++){
   const img = document.createElement('img');
   img.src = art;
   img.alt = altLabel || 'Order picture';
   img.className = 'reverse-order-img';
   container.append(img);
  }
 }

 /**
  * D02/D03: Information-gap reverse-delegation ("糖糖来送信").
  * - Shows ONLY a text-free visual order picture (no English spoiler!)
  * - Microphone is OFF by default; full 5 paths work without mic
  * - Shows privacy notice before enabling optional browser SpeechRecognition
  * - Emits ONLY structured outcome/source fields (never raw audio or verbatim transcripts)
  */
 function mountReverseDelegate(container, options){
  dispose();
  if(!container || !options?.orderSpec) return null;
  const {orderSpec, scaffoldOn = true, say, sfx, onComplete, onCheer} = options;
  const speech = global.CaptainSpeech;

  const card = document.createElement('div');
  card.className = 'echo-card reverse-card';
  card.setAttribute('aria-label', 'Tell Tangtang what to pack');
  card.dataset.kind = orderSpec.kind;
  card.dataset.step = 'initial';

  const head = document.createElement('div');
  head.className = 'echo-head';
  const title = document.createElement('span');
  title.className = 'echo-kicker';
  title.innerHTML = '✦ Tell Tangtang' + (scaffoldOn ? ' <small lang="zh-CN">糖糖来送信 · 看图告诉糖糖带什么</small>' : '');
  const badge = document.createElement('span');
  badge.className = 'reverse-mic-badge';
  badge.textContent = scaffoldOn ? '麦克风默认关闭 · 免麦可完成' : 'Mic off by default';
  head.append(title, badge);

  // Text-free visual order card (tap to point/gesture!)
  const stage = document.createElement('div');
  stage.className = 'reverse-stage';

  const pictureBtn = document.createElement('button');
  pictureBtn.type = 'button';
  pictureBtn.className = 'reverse-picture';
  pictureBtn.setAttribute('aria-label', 'Order picture — tap to point');
  const picVisual = document.createElement('div');
  picVisual.className = 'reverse-visual-row';
  renderVisualOrder(picVisual, orderSpec.art, orderSpec.count, 'Picture order', orderSpec.renderCount);
  pictureBtn.append(picVisual);

  const bubble = document.createElement('div');
  bubble.className = 'reverse-bubble';
  bubble.setAttribute('aria-live', 'polite');
  bubble.textContent = scaffoldOn
   ? '“What should I pack?” 糖糖看不到这张订单图，告诉糖糖要带什么上船吧！'
   : '“What should I pack?” Tell Tangtang what is in the picture!';

  stage.append(pictureBtn, bubble);

  // Follow-up contrasting visual options (hidden until item_only / attribute_only)
  const followupBox = document.createElement('div');
  followupBox.className = 'reverse-followup';
  followupBox.hidden = true;

  // Ambiguity confirmation box (shown when ASR hits an ambiguous homophone)
  const confirmBox = document.createElement('div');
  confirmBox.className = 'reverse-confirm-box';
  confirmBox.hidden = true;

  // Parent quick-confirm controls (mic-free default)
  const parentGroup = document.createElement('div');
  parentGroup.className = 'reverse-parent-group';
  const parentTitle = document.createElement('span');
  parentTitle.className = 'reverse-group-label';
  parentTitle.textContent = scaffoldOn ? '家长听后速记（免麦克风）：' : 'Parent quick-confirm (no mic):';

  const politeWrap = document.createElement('label');
  politeWrap.className = 'reverse-polite-toggle';
  const politeCb = document.createElement('input');
  politeCb.type = 'checkbox';
  politeWrap.append(politeCb, scaffoldOn ? ' 加了 please（礼貌鼓励）' : ' Added “please”');

  const parentBtns = document.createElement('div');
  parentBtns.className = 'echo-controls';

  const pCompleteBtn = document.createElement('button');
  pCompleteBtn.type = 'button';
  pCompleteBtn.className = 'echo-btn echo-said';
  pCompleteBtn.dataset.action = 'parent-complete';
  pCompleteBtn.innerHTML = '<span>Said full order' + (scaffoldOn ? ' <small lang="zh-CN">独立说完整</small>' : '') + '</span>';

  const pItemOnlyBtn = document.createElement('button');
  pItemOnlyBtn.type = 'button';
  pItemOnlyBtn.className = 'echo-btn';
  pItemOnlyBtn.dataset.action = 'parent-item-only';
  pItemOnlyBtn.innerHTML = '<span>Item only' + (scaffoldOn ? ' <small lang="zh-CN">只说了物品</small>' : '') + '</span>';

  const pAttrOnlyBtn = document.createElement('button');
  pAttrOnlyBtn.type = 'button';
  pAttrOnlyBtn.className = 'echo-btn';
  pAttrOnlyBtn.dataset.action = 'parent-attr-only';
  pAttrOnlyBtn.innerHTML = '<span>' + (orderSpec.kind === 'fruit' ? 'Number only' : 'Colour only') +
   (scaffoldOn ? (orderSpec.kind === 'fruit' ? ' <small lang="zh-CN">只说了数量</small>' : ' <small lang="zh-CN">只说了颜色</small>') : '') + '</span>';

  parentBtns.append(pCompleteBtn, pItemOnlyBtn, pAttrOnlyBtn);
  parentGroup.append(parentTitle, politeWrap, parentBtns);

  // Child direct mic-free actions (hear model + imitate, point, skip)
  const childBtns = document.createElement('div');
  childBtns.className = 'echo-controls reverse-child-actions';

  const modelBtn = document.createElement('button');
  modelBtn.type = 'button';
  modelBtn.className = 'echo-btn echo-demo';
  modelBtn.dataset.action = 'hear-model';
  modelBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') +
   '<span>Hear & repeat' + (scaffoldOn ? ' <small lang="zh-CN">听示范跟读</small>' : '') + '</span>';

  const pointBtn = document.createElement('button');
  pointBtn.type = 'button';
  pointBtn.className = 'echo-btn';
  pointBtn.dataset.action = 'point';
  pointBtn.innerHTML = '<span>Point to picture' + (scaffoldOn ? ' <small lang="zh-CN">指图给糖糖</small>' : '') + '</span>';

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'echo-btn reverse-skip';
  skipBtn.dataset.action = 'skip';
  skipBtn.innerHTML = '<span>Skip' + (scaffoldOn ? ' <small lang="zh-CN">先跳过，帮糖糖送出</small>' : '') + '</span>';

  childBtns.append(modelBtn, pointBtn, skipBtn);

  // Optional microphone opt-in panel (OFF by default with explicit privacy notice!)
  const isOfflineAsr = Boolean(speech?.isOfflineAvailable?.());
  const micSection = document.createElement('div');
  micSection.className = 'reverse-mic-section';
  const micToggleBtn = document.createElement('button');
  micToggleBtn.type = 'button';
  micToggleBtn.className = 'echo-btn reverse-mic-toggle';
  micToggleBtn.dataset.action = 'toggle-mic-optin';
  micToggleBtn.textContent = isOfflineAsr
   ? (scaffoldOn ? '可选：启用平板本地离线语音（纯离线 · 默认关闭）' : 'Optional: On-device offline speech (off by default)')
   : (scaffoldOn ? '可选：启用浏览器语音识别（默认关闭）' : 'Optional: Enable browser speech recognition (off by default)');

  const micPanel = document.createElement('div');
  micPanel.className = 'reverse-mic-panel';
  micPanel.hidden = true;
  const notice = document.createElement('p');
  notice.className = 'reverse-privacy-notice';
  notice.textContent = isOfflineAsr
   ? (scaffoldOn
    ? (speech?.PRIVACY_NOTICE_OFFLINE?.zh || '本地离线语音：声音仅在平板内存处理并立即销毁，不上传网络。')
    : (speech?.PRIVACY_NOTICE_OFFLINE?.en || 'On-device offline speech: audio stays in RAM and is never uploaded.'))
   : (scaffoldOn
    ? (speech?.PRIVACY_NOTICE?.zh || '提示：浏览器语音识别可能会联网，本游戏默认不留原始录音和逐字转写。')
    : (speech?.PRIVACY_NOTICE?.en || 'Browser speech recognition may use the network. No raw audio or transcripts are stored.'));

  const micStartBtn = document.createElement('button');
  micStartBtn.type = 'button';
  micStartBtn.className = 'echo-btn echo-record';
  micStartBtn.dataset.action = 'mic-listen';
  micStartBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('mic') : '') +
   '<span class="reverse-mic-label">' + (isOfflineAsr ? 'Listen offline' : 'I understand · Listen') +
   (scaffoldOn ? (isOfflineAsr ? ' <small lang="zh-CN">点按离线收音</small>' : ' <small lang="zh-CN">我已了解，开始收音</small>') : '') + '</span>';

  micPanel.append(notice, micStartBtn);
  micSection.append(micToggleBtn, micPanel);

  const feedback = document.createElement('p');
  feedback.className = 'echo-feedback';
  feedback.setAttribute('aria-live', 'polite');
  feedback.textContent = scaffoldOn
   ? '不设开口门槛：可以直接说、听示范跟读、指图，或者跳过继续航程。'
   : 'No pressure — speak, hear & repeat, point, or skip anytime.';

  card.append(head, stage, followupBox, confirmBox, parentGroup, childBtns, micSection, feedback);
  container.append(card);

  let disposed = false;
  let finished = false;
  let step = 'initial'; // 'initial' | 'followup'
  let priorItemMatched = false;
  let priorAttributeMatched = false;
  let modelHeard = false;
  let listening = false;
  let lastPartialSource = 'none';
  let retryCount = 0;

  function emitResult(evalRes, extra = {}){
   if(disposed || finished) return;
   finished = true;
   speech?.stop?.();
   card.classList.add('is-cheered');
   card.dataset.step = 'done';
   card.dataset.outcome = evalRes.outcome;
   card.dataset.source = evalRes.source;
   followupBox.hidden = true;
   confirmBox.hidden = true;
   parentGroup.hidden = true;
   childBtns.hidden = true;
   micSection.hidden = true;
   pictureBtn.disabled = true;

   sfx?.('echo');
   onCheer?.();

   const spoken = orderSpec.modelPhrase;
   const politeTag = evalRes.polite ? (scaffoldOn ? ' 还加了礼貌词 please，真有礼貌！' : ' What lovely manners!') : '';
   if(evalRes.outcome === 'complete'){
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '糖糖立刻按你的话装上船啦！' + politeTag : 'Loaded right away!' + politeTag);
   } else if(evalRes.outcome === 'after_followup'){
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '追问后信息补齐啦，糖糖装上船咯！' + politeTag : 'Got it after the follow-up! Packing it now!');
   } else if(evalRes.outcome === 'imitation'){
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '跟着示范念得很清楚，糖糖复述并装船啦！' : 'Nice repeat! Packing it now!');
   } else if(evalRes.outcome === 'gesture'){
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '糖糖看到你指的图啦，我来帮你装船！' : 'Tangtang sees what you pointed to — packing it now!');
   } else if(evalRes.outcome === 'item_only'){
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '糖糖听到了物品，帮你把邮包一起装好送出啦！' : 'Tangtang heard the item and packed it for you!');
   } else {
    bubble.textContent = '“' + spoken + '” ' + (scaffoldOn ? '没关系，糖糖先帮你把邮包送出去啦！' : 'No worries — Tangtang will help deliver it!');
   }
   feedback.textContent = scaffoldOn ? '✓ 本段「糖糖来送信」已完成，随时可以返航继续！' : '✓ Done! Ready to sail on anytime.';

   // Privacy-strict structured payload: ZERO raw audio, ZERO verbatim transcript!
   const payload = {
    outcome: evalRes.outcome,
    source: evalRes.source,
    kind: orderSpec.kind,
    item: orderSpec.item,
    attribute: orderSpec.attribute,
    count: orderSpec.count,
    polite: Boolean(evalRes.polite),
    skipped: Boolean(evalRes.skipped),
    ambiguous: Boolean(extra.hadAmbiguity || evalRes.ambiguous),
    questId: orderSpec.questId,
    scopeKey: orderSpec.scopeKey,
    person: orderSpec.person,
    targetWords: [orderSpec.attribute, orderSpec.item].filter(Boolean),
    time: new Date().toISOString()
   };
   onComplete?.(payload);
  }

  function enterFollowup(evalRes){
   step = 'followup';
   card.dataset.step = 'followup';
   priorItemMatched = Boolean(evalRes.itemMatched);
   priorAttributeMatched = Boolean(evalRes.attributeMatched);
   lastPartialSource = evalRes.source || 'none';
   confirmBox.hidden = true;

   bubble.textContent = scaffoldOn
    ? (evalRes.followupPromptZh || '糖糖拿着两张图追问：要哪一份呢？')
    : '“' + (evalRes.followupPromptEn || 'Which one?') + '”';

   followupBox.hidden = false;
   followupBox.innerHTML = '';
   const fuHead = document.createElement('p');
   fuHead.className = 'reverse-fu-prompt';
   fuHead.textContent = scaffoldOn
    ? '糖糖拿出两份对比，等孩子补全信息（点图可直接指图，或点下方家长确认）：'
    : 'Tangtang holds two choices — answer aloud, tap to point, or confirm below:';

   const grid = document.createElement('div');
   grid.className = 'reverse-fu-grid';
   const opts = evalRes.outcome === 'attribute_only' && orderSpec.itemFollowupOptions
    ? orderSpec.itemFollowupOptions
    : orderSpec.followupOptions;
   for(const opt of opts || []){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'reverse-fu-card';
    btn.dataset.optionId = opt.id;
    btn.dataset.isTarget = String(Boolean(opt.isTarget));
    const vis = document.createElement('div');
    vis.className = 'reverse-visual-row';
    renderVisualOrder(vis, opt.art, opt.count, 'Choice', opt.renderCount);
    btn.append(vis);
    btn.onclick = () => {
     if(opt.isTarget){
      emitResult(evaluateExpressiveAttempt({mode: 'gesture', source: 'gesture'}, orderSpec));
     } else {
      feedback.textContent = scaffoldOn
       ? '看看上面那张小订单图，再比比这两份哦！'
       : 'Check the order picture above and compare!';
     }
    };
    grid.append(btn);
   }

   const fuControls = document.createElement('div');
   fuControls.className = 'echo-controls';

   const fuConfirmBtn = document.createElement('button');
   fuConfirmBtn.type = 'button';
   fuConfirmBtn.className = 'echo-btn echo-said';
   fuConfirmBtn.dataset.action = 'parent-followup-complete';
   fuConfirmBtn.innerHTML = '<span>Answered follow-up' + (scaffoldOn ? ' <small lang="zh-CN">家长确认：追问后补齐</small>' : '') + '</span>';
   fuConfirmBtn.onclick = () => {
    emitResult(evaluateExpressiveAttempt({
     mode: 'followup',
     source: 'parent_confirm',
     parentOutcome: 'after_followup',
     priorItemMatched,
     priorAttributeMatched,
     polite: politeCb.checked
    }, orderSpec));
   };

   const fuKeepPartialBtn = document.createElement('button');
   fuKeepPartialBtn.type = 'button';
   fuKeepPartialBtn.className = 'echo-btn';
   fuKeepPartialBtn.dataset.action = 'keep-item-only';
   fuKeepPartialBtn.innerHTML = '<span>Record partial & pack' + (scaffoldOn ? ' <small lang="zh-CN">仅记物品，帮糖糖装船</small>' : '') + '</span>';
   fuKeepPartialBtn.onclick = () => {
    emitResult({
     ...evalRes,
     outcome: priorItemMatched ? 'item_only' : 'attribute_only',
     source: lastPartialSource || 'parent_confirm'
    });
   };

   fuControls.append(fuConfirmBtn, fuKeepPartialBtn);
   followupBox.append(fuHead, grid, fuControls);
   pCompleteBtn.hidden = true;
   pItemOnlyBtn.hidden = true;
   pAttrOnlyBtn.hidden = true;
   feedback.textContent = scaffoldOn
    ? '糖糖已经听懂一部分啦！追问后补上信息就会记为「追问后补充」。'
    : 'Tangtang got part of it! Answer the follow-up to complete.';
  }

  function showAmbiguityConfirm(){
   confirmBox.hidden = false;
   confirmBox.innerHTML = '';
   const p = document.createElement('p');
   p.textContent = scaffoldOn
    ? '糖糖听到了读音相近的词，不确定孩子说的是不是这张图（不做发音打分哦）。请确认或再说一遍：'
    : 'Tangtang heard a similar-sounding word and wants to check (no pronunciation grading). Confirm or try again:';
   const row = document.createElement('div');
   row.className = 'echo-controls';

   const yesBtn = document.createElement('button');
   yesBtn.type = 'button';
   yesBtn.className = 'echo-btn echo-said';
   yesBtn.dataset.action = 'ambiguity-confirm-complete';
   yesBtn.textContent = scaffoldOn ? '是的，家长确认完整说出' : 'Yes, confirm complete';
   yesBtn.onclick = () => {
    const out = step === 'followup' ? 'after_followup' : 'complete';
    emitResult(evaluateExpressiveAttempt({
     mode: step,
     source: 'parent_confirm',
     parentOutcome: out,
     priorItemMatched,
     priorAttributeMatched,
     polite: politeCb.checked
    }, orderSpec), {hadAmbiguity: true});
   };

   const itemBtn = document.createElement('button');
   itemBtn.type = 'button';
   itemBtn.className = 'echo-btn';
   itemBtn.dataset.action = 'ambiguity-confirm-item';
   itemBtn.textContent = scaffoldOn ? '只说了物品' : 'Item only';
   itemBtn.onclick = () => {
    confirmBox.hidden = true;
    enterFollowup(evaluateExpressiveAttempt({source: 'parent_confirm', parentOutcome: 'item_only'}, orderSpec));
   };

   const retryBtn = document.createElement('button');
   retryBtn.type = 'button';
   retryBtn.className = 'echo-btn';
   retryBtn.textContent = scaffoldOn ? '关闭提示，再试一次' : 'Try again';
   retryBtn.onclick = () => { confirmBox.hidden = true; };

   row.append(yesBtn, itemBtn, retryBtn);
   confirmBox.append(p, row);
  }

  // Wire default mic-free buttons
  pCompleteBtn.onclick = () => {
   emitResult(evaluateExpressiveAttempt({
    source: 'parent_confirm',
    parentOutcome: 'complete',
    polite: politeCb.checked
   }, orderSpec));
  };
  pItemOnlyBtn.onclick = () => {
   enterFollowup(evaluateExpressiveAttempt({
    source: 'parent_confirm',
    parentOutcome: 'item_only',
    polite: politeCb.checked
   }, orderSpec));
  };
  pAttrOnlyBtn.onclick = () => {
   enterFollowup(evaluateExpressiveAttempt({
    source: 'parent_confirm',
    parentOutcome: 'attribute_only',
    polite: politeCb.checked
   }, orderSpec));
  };

  pictureBtn.onclick = () => {
   emitResult(evaluateExpressiveAttempt({mode: 'gesture', source: 'gesture'}, orderSpec));
  };
  pointBtn.onclick = () => {
   emitResult(evaluateExpressiveAttempt({mode: 'gesture', source: 'gesture'}, orderSpec));
  };

  modelBtn.onclick = () => {
   if(!modelHeard){
    modelHeard = true;
    if(orderSpec.voiceKey && say) say(orderSpec.voiceKey);
    bubble.textContent = '“' + orderSpec.modelPhrase + '” ' + (scaffoldOn ? '听完示范，跟着糖糖大声说一遍再点一次按钮吧！' : 'Listen and repeat, then tap again!');
    modelBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('star') : '') +
     '<span>I repeated it!' + (scaffoldOn ? ' <small lang="zh-CN">我跟读完啦</small>' : '') + '</span>';
    modelBtn.classList.add('echo-said');
    return;
   }
   emitResult(evaluateExpressiveAttempt({mode: 'imitation', source: 'imitation', polite: politeCb.checked}, orderSpec));
  };

  skipBtn.onclick = () => {
   emitResult(evaluateExpressiveAttempt({mode: 'skip', source: 'none'}, orderSpec));
  };

  // Optional mic opt-in toggle (OFF by default)
  micToggleBtn.onclick = () => {
   micPanel.hidden = !micPanel.hidden;
   micToggleBtn.setAttribute('aria-expanded', String(!micPanel.hidden));
  };
  micToggleBtn.setAttribute('aria-expanded', 'false');

  micStartBtn.onclick = () => {
   if(listening){
    speech?.stop?.();
    listening = false;
    card.classList.remove('is-recording');
    return;
   }
   if(!speech?.listenUtterance){
    feedback.textContent = scaffoldOn
     ? '当前浏览器不支持语音识别，请直接用家长确认、听示范跟读、指图或跳过完成！'
     : 'Browser speech recognition unavailable — use parent confirm, repeat, point, or skip!';
    return;
   }
   global.GameAudio?.stop?.();
   speech.listenUtterance({
    lang: global.GameAudio?.accent?.() || 'en-GB',
    hints: buildReverseHints(orderSpec),
    onState: on => {
     listening = on;
     card.classList.toggle('is-recording', on);
     const lbl = micStartBtn.querySelector('.reverse-mic-label');
     if(lbl) lbl.innerHTML = on
      ? ('Listening…' + (scaffoldOn ? ' <small lang="zh-CN">正在听，点按停止</small>' : ''))
      : ((isOfflineAsr ? 'Listen offline' : 'I understand · Listen') + (scaffoldOn ? ' <small lang="zh-CN">再听一次</small>' : ''));
    },
    onResult: (alternatives, meta) => {
     if(disposed || finished) return;
     const sourceTag = meta?.source === 'offline_asr' ? 'offline_asr' : 'auto_match';
     const res = evaluateAlternatives(alternatives, orderSpec, {
      mode: step,
      priorItemMatched,
      priorAttributeMatched,
      source: sourceTag
     });
     if(res.needsConfirmation || res.ambiguous){
      showAmbiguityConfirm();
      return;
     }
     if(res.outcome === 'complete' || res.outcome === 'after_followup'){
      emitResult(res);
     } else if((res.outcome === 'item_only' || res.outcome === 'attribute_only') && step === 'initial'){
      retryCount = 0;
      enterFollowup(res);
     } else {
      retryCount += 1;
      if(retryCount === 1){
       feedback.textContent = scaffoldOn
        ? '糖糖竖起耳朵再听一遍，慢慢说就好，也可以直接指图或点家长确认。'
        : 'Tangtang is ready for one more try — speak slowly, point, or tap parent confirm.';
      } else {
       feedback.textContent = scaffoldOn
        ? '没关系，不做发音打分哦！直接点上方订单图指给糖糖，或点「听示范跟读 / 家长确认」就能装船。'
        : 'No worries and no grading — tap the picture, Hear & repeat, or Parent confirm to pack!';
      }
     }
    },
    onNoMatch: err => {
     if(disposed || finished) return;
     feedback.textContent = scaffoldOn ? (err?.zh || '糖糖没听清，可直接用免麦按钮继续。') : (err?.en || 'No match — continue without mic.');
    },
    onError: err => {
     if(disposed || finished) return;
     feedback.textContent = scaffoldOn ? (err?.zh || '麦克风不可用，已保持免麦模式，可直接继续。') : (err?.en || 'Mic unavailable — continue without mic.');
    }
   });
  };

  activeSession = {
   cleanup(){
    disposed = true;
    speech?.stop?.();
    card.remove();
   }
  };
  return activeSession;
 }

 const api = {
  CLOTHING_ITEMS,
  FRUIT_ITEMS,
  PLURAL_ONLY_NOUNS,
  cargoPhrase,
  bakedArtCount,
  computeRenderCount,
  itemArtPath,
  evaluateExpressiveAttempt,
  evaluateAlternatives,
  reverseScopeKey,
  canInviteReverseOrder,
  buildReverseOrder,
  buildReverseHints,
  buildPrompt,
  normalizeLevels,
  scoreTranscript,
  canRecord,
  pickRecorderMimeType,
  mount,
  mountReverseDelegate,
  dispose
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.EchoSpeak = api;
})(typeof window !== 'undefined' ? window : globalThis);
