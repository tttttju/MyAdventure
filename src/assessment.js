'use strict';
(function(global){
 const EVIDENCE_VERSION = 2;

 const LEVEL_LABELS = {
  independent: '首次无帮助',
  self_corrected: '自主纠正',
  complete: '独立说完整',
  item_only: '只说物品',
  attribute_only: '只说属性',
  after_followup: '追问后补充',
  paired_practice: '同袋配套练习',
  after_repeat: '重听后',
  after_slow: '慢听后',
  after_hint: '提示后',
  text_assisted: '看文字辅助',
  after_model: '示范后',
  imitation: '跟读',
  gesture: '指图',
  unconfirmed: '未确认',
  incorrect: '选错',
  excluded: '不计入测验'
 };

 const SPEAKING_SOURCE_LABELS = {
  auto_match: '自动匹配',
  parent_confirm: '家长确认',
  imitation: '示范跟读',
  gesture: '指图',
  none: '跳过/未确认'
 };

 const PRIVACY_STRIP_FIELDS = new Set([
  'transcript', 'rawTranscript', 'heardText', 'audioBlob', 'blobUrl', 'audioData', 'recordingUrl', 'rawAudio'
 ]);

 const ELIGIBLE_LISTEN_LEVELS = new Set([
  'independent', 'self_corrected', 'incorrect', 'after_repeat', 'after_slow', 'after_hint', 'text_assisted'
 ]);

 const SPEECH_LEVELS = ['independent', 'complete', 'item_only', 'after_followup', 'after_repeat', 'after_hint', 'after_model', 'imitation', 'gesture', 'unconfirmed'];
 const SPEECH_HELP_ORDER = ['independent', 'after_repeat', 'after_hint', 'after_model'];
 const QUANTITY_WORDS = new Set(['one', 'two', 'three', 'four', 'five']);
 const DIMENSION_WORDS = new Set(['big', 'small', 'long', 'short']);
 const PLACE_WORDS = new Set(['shop', 'park', 'house']);
 const TIME_WORDS = new Set(['morning', 'afternoon', 'evening']);
 const GUEST_WORDS = new Set(['monster', 'alien']);
 const TRAIT_WORDS = new Set(['eye', 'ear', 'hair', 'nose']);
 const TRAIT_KEY_TO_WORD = {three_eyes: 'eye', big_ears: 'ear', long_hair: 'hair', big_nose: 'nose'};
 const NUMBER_TO_WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five'};
 const WORD_FORM_BASE = {
  running: 'run', jumping: 'jump', swimming: 'swim', singing: 'sing', painting: 'paint',
  kicking: 'kick', throwing: 'throw', catching: 'catch', hitting: 'hit', bouncing: 'bounce',
  playing: 'play', clapping: 'clap', waving: 'wave', holding: 'hold', sitting: 'sit',
  standing: 'stand', walking: 'walk',
  'tennis-racket': 'tennis racket', 'table-tennis': 'table tennis', 'board-game': 'board game',
  dolls: 'doll', teddies: 'teddy', toys: 'toy', pianos: 'piano', songs: 'song', photos: 'photo',
  skateboards: 'skateboard',
  sleeping: 'sleep',
  apples: 'apple', bananas: 'banana', oranges: 'orange', pears: 'pear',
  grapes: 'grape', mangoes: 'mango', coconuts: 'coconut', pineapples: 'pineapple',
  watermelons: 'watermelon', kiwis: 'kiwi', lemons: 'lemon', limes: 'lime',
  carrots: 'carrot', tomatoes: 'tomato', potatoes: 'potato', peas: 'pea',
  beans: 'bean', onions: 'onion', eggs: 'egg', burgers: 'burger',
  sausages: 'sausage', pies: 'pie', 'ice-cream': 'ice cream',
  tv: 'television/tv', in_front_of: 'in front of',
  living_room: 'living room', dining_room: 'dining room',
  'polar-bear': 'polar bear', 'baseball-cap': 'baseball cap',
  gray: 'grey', 't-shirts': 't-shirt', handbags: 'handbag',
  zebras: 'zebra', donkeys: 'donkey', lizards: 'lizard', spiders: 'spider', bees: 'bee',
  pens: 'pen', pencils: 'pencil', crayons: 'crayon', rubbers: 'rubber', eraser: 'rubber', erasers: 'rubber',
  desks: 'desk', boards: 'board', classrooms: 'classroom', teachers: 'teacher', classmates: 'classmate',
  computers: 'computer', keyboards: 'keyboard', tablets: 'tablet', papers: 'paper', pages: 'page',
  pictures: 'picture', posters: 'poster', drawings: 'drawing', stories: 'story', color: 'colour',
  cars: 'car', bikes: 'bike', motorbikes: 'motorbike', planes: 'plane', helicopters: 'helicopter',
  ships: 'ship', boats: 'boat', lorries: 'lorry', truck: 'lorry', trucks: 'lorry',
  bookshops: 'bookshop', shops: 'shop', store: 'shop', stores: 'shop', streets: 'street', trees: 'tree',
  mums: 'mum', mother: 'mum', dads: 'dad', father: 'dad', grandmas: 'grandma', grandmother: 'grandma',
  grandpas: 'grandpa', grandfather: 'grandpa', sisters: 'sister', brothers: 'brother', babies: 'baby',
  cousins: 'cousin', boys: 'boy', girls: 'girl', kids: 'kid', friends: 'friend', families: 'family',
  man: 'man/men', men: 'man/men', woman: 'woman/women', women: 'woman/women',
  child: 'child/children', children: 'child/children', person: 'person/people', people: 'person/people',
  feet: 'foot', hands: 'hand', arms: 'arm', legs: 'leg', heads: 'head', faces: 'face', noses: 'nose', mouths: 'mouth',
  bags: 'bag', hats: 'hat', jackets: 'jacket', dresses: 'dress', shirts: 'shirt',
  shoes: 'shoe', socks: 'sock', skirts: 'skirt', books: 'book', rulers: 'ruler',
  kites: 'kite', guitars: 'guitar', buses: 'bus', trains: 'train', balloons: 'balloon', robots: 'robot',
  eyes: 'eye', ears: 'ear', next_to: 'next to',
  three_eyes: 'eye', big_ears: 'ear', long_hair: 'hair', big_nose: 'nose'
 };

 function normalizeTargetWord(raw, context = {}){
  const clean = String(raw || '').toLowerCase().trim().replace(/_/g, ' ');
  const baseWord = WORD_FORM_BASE[String(raw || '').toLowerCase().trim()] || WORD_FORM_BASE[clean] || clean;
  let sense = context.sense || null;
  if(!sense){
   const part = context.part || '';
   if(baseWord === 'orange') sense = part === 'color' ? 'color' : 'fruit';
   else if(QUANTITY_WORDS.has(baseWord) || part === 'quantity') sense = 'quantity';
   else if(DIMENSION_WORDS.has(baseWord) || part === 'dimension') sense = 'dimension';
   else if(PLACE_WORDS.has(baseWord) || part === 'place') sense = 'place';
   else if(TIME_WORDS.has(baseWord) || part === 'time') sense = 'time';
   else if(GUEST_WORDS.has(baseWord) || part === 'guest') sense = 'guest';
   else if(TRAIT_WORDS.has(baseWord) || part === 'trait') sense = 'trait';
   else if(part === 'color') sense = 'color';
   else if(part === 'preposition' || ['in', 'on', 'under', 'next to'].includes(baseWord)) sense = 'preposition';
   else if(part === 'action' || ['run', 'jump', 'swim', 'sing', 'paint'].includes(baseWord)) sense = 'action';
   else if(['apple', 'banana', 'pear'].includes(baseWord)) sense = 'fruit';
   else sense = 'noun';
  }
  return {
   raw: clean,
   baseWord,
   sense,
   senseKey: baseWord + ':' + sense
  };
 }

 function resolveTargetIds(obs, questData, startersVocab = null){
  if(!obs) return [];
  const skill = obs.skill === 'speak' ? 'speak' : 'listen';
  const catalog = Array.isArray(questData?.learningTargets) ? questData.learningTargets : [];
  const byBaseSense = new Map();
  const byBase = new Map();
  for(const t of catalog){
   if(t.skill && t.skill !== skill) continue;
   const bw = String(t.baseWord || t.word || '').toLowerCase();
   byBaseSense.set(bw + ':' + (t.sense || 'noun'), t.id);
   if(!byBase.has(bw)) byBase.set(bw, t.id);
  }
  const {words} = analyzeWordEvidence(obs, startersVocab);
  const ids = new Set();
  for(const entry of words){
   if(entry.tested === false || entry.exposureOnly) continue; // Distractors & uncontrasted exposure NEVER match!
   const norm = normalizeTargetWord(entry.word, {part: entry.part});
   const matchedId = byBaseSense.get(norm.senseKey) || byBase.get(norm.baseWord) || (skill + ':' + norm.senseKey);
   ids.add(matchedId);
  }
  return [...ids];
 }

 function isLegacyObservation(obs){
  if(!obs) return false;
  if(obs.legacyEvidence || obs.isLegacy) return true;
  if(obs.recordVersion !== undefined && Number(obs.recordVersion) < EVIDENCE_VERSION) return true;
  return false;
 }

 function isQualifiedEvidence(obs){
  if(!obs || obs.skill !== 'listen') return false;
  if(!ELIGIBLE_LISTEN_LEVELS.has(obs.level)) return false;
  if(isLegacyObservation(obs) || obs.isPreview || obs.isReplay || obs.companion) return false;
  return Number(obs.recordVersion) >= EVIDENCE_VERSION;
 }

 function splitByEvidenceVersion(observations){
  const qualified = [], legacy = [], previewOrReplay = [], other = [];
  for(const obs of observations || []){
   if(!obs) continue;
   if(obs.isPreview || obs.isReplay) previewOrReplay.push(obs);
   else if(isLegacyObservation(obs) || (obs.skill === 'listen' && obs.recordVersion === undefined)) legacy.push(obs);
   else if(isQualifiedEvidence(obs)) qualified.push(obs);
   else other.push(obs);
  }
  return {qualified, legacy, previewOrReplay, other};
 }

 function resolveStartersKey(word, startersVocab){
  const words = startersVocab?.words;
  if(!words) return null;
  const key = String(word || '').toLowerCase().trim();
  if(!key) return null;
  if(Object.prototype.hasOwnProperty.call(words, key)) return key;
  // Support canonical Starters slash/possessive forms (e.g., "mice" -> "mouse/mice", "my" -> "my poss").
  const possKey = key + ' poss';
  if(Object.prototype.hasOwnProperty.call(words, possKey)) return possKey;
  for(const k of Object.keys(words)){
   if(k.includes('/')){
    const parts = k.split('/').map(p => p.trim());
    if(parts.includes(key)) return k;
   }
  }
  return null;
 }

 function isInStarters(word, startersVocab){
  return Boolean(resolveStartersKey(word, startersVocab));
 }

 function wordThemes(word, startersVocab){
  const resolved = resolveStartersKey(word, startersVocab);
  const entry = resolved ? startersVocab?.words?.[resolved] : null;
  if(!entry) return [];
  if(Array.isArray(entry)) return entry.map(idx => startersVocab.themes?.[idx]).filter(Boolean);
  if(Array.isArray(entry.themes)) return entry.themes;
  return [];
 }

 function analyzeWordEvidence(obs, startersVocab){
  const raw = [];
  let errorAttribution = 'none';
  if(!obs) return {words: [], errorAttribution};

  const pushWord = (w, part, correct, tested = true) => {
   const rawWord = String(w || '').toLowerCase().trim().replace(/_/g, ' ');
   const word = WORD_FORM_BASE[rawWord] || rawWord;
   if(!word) return;
   if(startersVocab && !isInStarters(word, startersVocab)) return;
   raw.push({word, part, correct: Boolean(correct), tested: Boolean(tested), exposureOnly: !tested});
  };

  // 0. Reverse-delegation speaking observations (D01-D03)
  if(obs.skill === 'speak' && obs.mode === 'reverse_delegate'){
   const lvl = obs.level || 'unconfirmed';
   const attrPart = QUANTITY_WORDS.has(String(obs.attribute || '').toLowerCase()) ? 'quantity' : 'color';
   if(lvl === 'complete'){
    if(obs.attribute) pushWord(obs.attribute, attrPart, true, true);
    if(obs.item) pushWord(obs.item, 'item', true, true);
   } else if(lvl === 'item_only'){
    if(obs.item) pushWord(obs.item, 'item', true, true);
    if(obs.attribute) pushWord(obs.attribute, attrPart, false, false);
   } else if(lvl === 'attribute_only'){
    if(obs.attribute) pushWord(obs.attribute, attrPart, true, true);
    if(obs.item) pushWord(obs.item, 'item', false, false);
   } else if(lvl === 'after_followup'){
    if(obs.attribute) pushWord(obs.attribute, attrPart, true, true);
    if(obs.item) pushWord(obs.item, 'item', true, true);
   } else {
    if(obs.attribute) pushWord(obs.attribute, attrPart, false, false);
    if(obs.item) pushWord(obs.item, 'item', false, false);
   }
   return {words: raw, errorAttribution};
  }

  // 0.5 NearFarDesk, WhoWhoseMail & DialogueReply observations (P31 / P41 / P43)
  if((obs.mode === 'near_far_desk' || obs.mode === 'who_whose_mail' || obs.mode === 'dialogue_reply') && obs.wordEvidence){
   for(const c of obs.wordEvidence.contrasted || []){
    pushWord(c.word, c.part || 'desk', c.correct, true);
   }
   for(const e of obs.wordEvidence.exposure || []){
    pushWord(e.word, e.part || 'desk', e.correct, false);
   }
   if(obs.level === 'incorrect'){
    errorAttribution = obs.errorType && obs.errorType !== 'both' ? (obs.errorType + '_only') : 'unattributable';
   }
   return {words: raw, errorAttribution};
  }

  // 1. SceneSearch observations with placement contrasts (e.g. everyone holds a ball -> ball is exposureOnly!)
  if(Array.isArray(obs.placements) && obs.placements.length && obs.target){
   const t = obs.target;
   const s = obs.selected || t;
   const pl = obs.placements;
   const exact = obs.exact !== undefined ? Boolean(obs.exact) : (s.spotId === t.spotId);
   const distinctItems = new Set(pl.map(p => p.item).filter(Boolean));
   const itemContrasted = distinctItems.size > 1;

   if(t.itemState){
    const hasStateContrast = pl.some(p => p.spotId !== t.spotId && p.item === t.item && p.itemState !== t.itemState);
    const hasItemContrast = pl.some(p => p.spotId !== t.spotId && p.itemState === t.itemState && p.item !== t.item);
    const normState = WORD_FORM_BASE[String(t.itemState).toLowerCase()] || t.itemState;
    if(t.item) pushWord(WORD_FORM_BASE[String(t.item).toLowerCase()] || t.item, 'item', s.item === t.item, hasItemContrast);
    pushWord(normState, 'state', s.itemState === t.itemState, hasStateContrast);
    if(t.room){
     const normRoom = WORD_FORM_BASE[String(t.room).toLowerCase()] || String(t.room).replace(/_/g, ' ');
     if(normRoom !== 'cottage night') pushWord(normRoom, 'room', exact, false);
    }
    if(!exact){
     if(s.item === t.item && s.itemState !== t.itemState) errorAttribution = 'state_only';
     else if(s.itemState === t.itemState && s.item !== t.item) errorAttribution = 'item_only';
     else errorAttribution = 'unattributable';
    }
    return {words: raw, errorAttribution};
   }

   if(t.action){
    const hasActionContrast = pl.some(p => p.spotId !== t.spotId && p.resident === t.resident && p.action !== t.action);
    const hasResidentContrast = pl.some(p => p.spotId !== t.spotId && p.action === t.action && p.resident !== t.resident);
    if(t.item) pushWord(t.item, 'item', s.item === t.item, itemContrasted);
    pushWord(t.action, 'action', s.action === t.action, hasActionContrast);
    if(t.resident) pushWord(t.resident, 'resident', s.resident === t.resident, hasResidentContrast);
    if(!exact){
     if(s.resident === t.resident && s.action !== t.action) errorAttribution = 'action_only';
     else if(s.action === t.action && s.resident !== t.resident) errorAttribution = 'resident_only';
     else errorAttribution = 'unattributable';
    }
    return {words: raw, errorAttribution};
   }

   if(t.timeSlot){
    const hasTimeContrast = pl.some(p => p.spotId !== t.spotId && p.place === t.place && p.timeSlot !== t.timeSlot);
    const hasPlaceContrast = pl.some(p => p.spotId !== t.spotId && p.timeSlot === t.timeSlot && p.place !== t.place);
    if(t.item) pushWord(t.item, 'item', s.item === t.item, itemContrasted);
    if(t.place) pushWord(t.place, 'place', s.place === t.place, hasPlaceContrast);
    pushWord(t.timeSlot, 'time', s.timeSlot === t.timeSlot, hasTimeContrast);
    if(!exact){
     if(s.place === t.place && s.timeSlot !== t.timeSlot) errorAttribution = 'time_only';
     else if(s.timeSlot === t.timeSlot && s.place !== t.place) errorAttribution = 'place_only';
     else errorAttribution = 'unattributable';
    }
    return {words: raw, errorAttribution};
   }

   if(t.guest){
    const hasTraitContrast = pl.some(p => p.spotId !== t.spotId && p.guest === t.guest && p.trait !== t.trait);
    const hasGuestContrast = pl.some(p => p.spotId !== t.spotId && p.trait === t.trait && p.guest !== t.guest);
    if(t.item) pushWord(t.item, 'item', s.item === t.item, itemContrasted);
    pushWord(t.guest, 'guest', s.guest === t.guest, hasGuestContrast);
    const pushedTraits = new Set();
    if(t.trait && TRAIT_KEY_TO_WORD[t.trait]){
     const tw = TRAIT_KEY_TO_WORD[t.trait];
     pushedTraits.add(tw);
     pushWord(tw, 'trait', s.trait === t.trait, hasTraitContrast);
    }
    for(const tw of (obs.searchWords || [])){
     const norm = WORD_FORM_BASE[String(tw || '').toLowerCase().trim()] || String(tw || '').toLowerCase().trim();
     if(norm && !pushedTraits.has(norm) && norm !== String(t.item || '').toLowerCase() && norm !== String(t.guest || '').toLowerCase()){
      pushedTraits.add(norm);
      pushWord(norm, 'trait', s.trait === t.trait, hasTraitContrast);
     }
    }
    if(!exact){
     if(s.guest === t.guest && s.trait !== t.trait) errorAttribution = 'trait_only';
     else if(s.trait === t.trait && s.guest !== t.guest) errorAttribution = 'guest_only';
     else errorAttribution = 'unattributable';
    }
    return {words: raw, errorAttribution};
   }

   // Cottage preposition search
   const hasPrepContrast = pl.some(p => p.spotId !== t.spotId && p.item === t.item && (p.preposition !== t.preposition || p.landmark !== t.landmark));
   const hasLandmarkContrast = pl.some(p => p.spotId !== t.spotId && p.landmark !== t.landmark);
   if(t.item) pushWord(t.item, 'item', s.item === t.item, itemContrasted);
   if(t.preposition) pushWord(t.preposition, 'preposition', s.preposition === t.preposition, hasPrepContrast);
   if(t.landmark) pushWord(t.landmark, 'landmark', s.landmark === t.landmark, hasLandmarkContrast);
   if(!exact){
    if(s.item === t.item && s.preposition !== t.preposition) errorAttribution = 'preposition_only';
    else if(s.preposition === t.preposition && s.item !== t.item) errorAttribution = 'item_only';
    else errorAttribution = 'unattributable';
   }
   return {words: raw, errorAttribution};
  }

  // Fallback for legacy/synthetic searchWords without placements
  if(Array.isArray(obs.searchWords) && obs.searchWords.length){
   for(const w of obs.searchWords){
    pushWord(w, 'search', obs.level !== 'incorrect', true);
   }
   if(obs.level === 'incorrect'){
    errorAttribution = obs.errorType === 'both' ? 'unattributable' : (obs.errorType ? obs.errorType + '_only' : 'unattributable');
   }
   return {words: raw, errorAttribution};
  }

  // 2. Multi-basket observations with item & quantity breakdown (missing 1 apple must not penalize banana!)
  if(obs.mode === 'multi_basket' && Array.isArray(obs.order) && obs.order.length){
   const missing = Array.isArray(obs.missing) ? obs.missing : [];
   const extra = Array.isArray(obs.extra) ? obs.extra : [];
   const missMap = new Map(missing.map(m => [m.item, m]));
   const extraMap = new Map(extra.map(e => [e.item, e]));
   const basketCounts = {};
   for(const b of obs.basket || []) basketCounts[b] = (basketCounts[b] || 0) + 1;
   const hasBasket = Array.isArray(obs.basket);

   let anyRecognized = false;
   let missingZeroCount = 0;
   let wrongQtyCount = 0;
   let extraUnknownCount = 0;

   for(const entry of obs.order){
    const rawItem = String(entry.item || '').toLowerCase();
    const item = WORD_FORM_BASE[rawItem] || rawItem;
    const need = Number(entry.count) || 0;
    if(!item || !need) continue;
    const m = missMap.get(rawItem) || missMap.get(item);
    const e = extraMap.get(rawItem) || extraMap.get(item);
    const have = m ? Number(m.have || 0) : e ? Number(e.have || 0) : (hasBasket ? (basketCounts[rawItem] || basketCounts[item] || 0) : need);
    const minNeed = Number(entry.min ?? need);
    const maxNeed = Number(entry.max ?? need);
    const itemExact = have >= minNeed && have <= maxNeed;
    const itemRecognized = have > 0;
    if(itemRecognized) anyRecognized = true;
    if(have === 0) missingZeroCount++;
    else if(!itemExact) wrongQtyCount++;
    pushWord(item, 'item', itemRecognized, true);
    if(entry.quantifier){
     pushWord(entry.quantifier, 'quantity', itemExact, true);
    } else {
     const numWord = NUMBER_TO_WORD[need];
     if(numWord) pushWord(numWord, 'quantity', itemExact, true);
    }
   }
   if(obs.meal) pushWord(obs.meal, 'meal', obs.level !== 'incorrect', false);
   for(const e of extra){
    if(!obs.order.some(o => o.item === e.item)) extraUnknownCount++;
   }

   const isWrong = obs.level === 'incorrect' || obs.exact === false || missing.length > 0 || extra.length > 0;
   if(isWrong){
    if(obs.wrongDestination) errorAttribution = 'destination_only';
    else if(!anyRecognized || (missingZeroCount > 0 && wrongQtyCount > 0) || (missingZeroCount >= obs.order.length)) errorAttribution = 'unattributable';
    else if(wrongQtyCount > 0 && missingZeroCount === 0 && extraUnknownCount === 0) errorAttribution = 'quantity_only';
    else if(missingZeroCount > 0 && wrongQtyCount === 0) errorAttribution = 'item_only';
    else if(extraUnknownCount > 0 && missingZeroCount === 0 && wrongQtyCount === 0) errorAttribution = 'item_only';
    else errorAttribution = 'unattributable';
   }
   return {words: raw, errorAttribution};
  }

  if(Array.isArray(obs.basketItems) && obs.basketItems.length){
   for(const w of obs.basketItems){
    pushWord(w, 'item', obs.level !== 'incorrect', true);
   }
   if(obs.level === 'incorrect') errorAttribution = 'unattributable';
   return {words: raw, errorAttribution};
  }

  // 3. Combo observations (attribute/quantity + item)
  if(obs.target && obs.selected){
   const cands = Array.isArray(obs.candidates) && obs.candidates.length ? obs.candidates : null;
   const colorTested = cands ? cands.some(c => c.item === obs.target.item && c.color !== obs.target.color) : true;
   const itemTested = cands ? cands.some(c => c.color === obs.target.color && c.item !== obs.target.item) : true;
   const colorCorrect = obs.selected.color === obs.target.color;
   const itemCorrect = obs.selected.item === obs.target.item;
   const isQty = QUANTITY_WORDS.has(String(obs.target.color || '').toLowerCase());
   if(obs.target.color) pushWord(obs.target.color, 'color', colorCorrect, colorTested);
   if(obs.target.item) pushWord(obs.target.item, 'item', itemCorrect, itemTested);
   if(!colorCorrect && !itemCorrect) errorAttribution = 'unattributable';
   else if(!colorCorrect && itemCorrect) errorAttribution = isQty ? 'quantity_only' : 'attribute_only';
   else if(colorCorrect && !itemCorrect) errorAttribution = 'item_only';
   return {words: raw, errorAttribution};
  }

  // 4. Single-word observations
  const w = String(obs.word || '').toLowerCase().trim();
  if(w){
   pushWord(w, 'single', obs.level !== 'incorrect', true);
   if(obs.level === 'incorrect') errorAttribution = 'item_only';
  }
  return {words: raw, errorAttribution};
 }

 function extractWords(obs, startersVocab){
  return analyzeWordEvidence(obs, startersVocab).words;
 }

 function classifyListeningTrial(trial = {}){
  if(trial.isLegacy) return {eligible: false, level: 'excluded', reason: 'legacy'};
  if(trial.onlyOption) return {eligible: false, level: 'excluded', reason: 'only_option'};
  if(trial.playbackFailed) return {eligible: false, level: 'excluded', reason: trial.audioStatus && trial.audioStatus !== 'completed' ? trial.audioStatus : 'playback_failed'};
  if(trial.audioStatus && trial.audioStatus !== 'completed') return {eligible: false, level: 'excluded', reason: trial.audioStatus};
  if(!trial.heard) return {eligible: false, level: 'excluded', reason: 'not_heard'};
  if(trial.hasValidContrast === false) return {eligible: false, level: 'excluded', reason: 'invalid_contrast'};

  const exact = trial.exact !== undefined ? Boolean(trial.exact) : true;
  const firstExact = trial.firstExact !== undefined ? Boolean(trial.firstExact) : exact;
  if(!exact) return {eligible: true, level: 'incorrect', reason: null};
  if(trial.answerShown || trial.clueRevealed) return {eligible: true, level: 'after_hint', reason: null};
  if(trial.textRevealed) return {eligible: true, level: 'text_assisted', reason: null};
  if(trial.slowPlay) return {eligible: true, level: 'after_slow', reason: null};
  if(trial.repeat) return {eligible: true, level: 'after_repeat', reason: null};
  if(!firstExact){
   if(trial.helpAfterFirst === 'hint') return {eligible: true, level: 'after_hint', reason: null};
   if(trial.helpAfterFirst === 'slow') return {eligible: true, level: 'after_slow', reason: null};
   if(trial.helpAfterFirst === 'repeat') return {eligible: true, level: 'after_repeat', reason: null};
   if(trial.pairedContext) return {eligible: false, level: 'paired_practice', reason: 'paired_context'};
   return {eligible: true, level: 'self_corrected', reason: null};
  }
  if(trial.pairedContext) return {eligible: false, level: 'paired_practice', reason: 'paired_context'};
  return {eligible: true, level: 'independent', reason: null};
 }

 function evaluateListeningTrial(trial, isLegacy = false){
  if(!trial) return null;
  const exact = trial.color === trial.requested;
  const firstExact = trial.firstChoice !== undefined && trial.firstChoice !== null
   ? trial.firstChoice === trial.requested
   : exact;
  const cls = classifyListeningTrial({
   ...trial,
   isLegacy,
   exact,
   firstExact
  });
  if(cls.level === 'excluded') return null;
  return cls.level;
 }

 function isCompleteComboGrid(candidates){
  if(!Array.isArray(candidates) || candidates.length !== 4) return false;
  const ids = new Set(candidates.map(c => c?.id).filter(Boolean));
  if(ids.size !== 4) return false;
  const colors = [...new Set(candidates.map(c => c?.color).filter(Boolean))];
  const items = [...new Set(candidates.map(c => c?.item).filter(Boolean))];
  if(colors.length !== 2 || items.length !== 2) return false;
  for(const color of colors){
   for(const item of items){
    if(!candidates.some(c => c.color === color && c.item === item)) return false;
   }
  }
  return true;
 }

 function evaluateComboTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const target = trial.target || {};
  const selected = trial.selected || {};
  const candidates = trial.candidates || [];
  const distinctCandidates = new Set(candidates.map(candidate => candidate.id));
  const enoughChoices = candidates.length > 1 && distinctCandidates.size === candidates.length;
  const hasColorContrast = candidates.some(c => c.item === target.item && c.color !== target.color);
  const hasItemContrast = candidates.some(c => c.color === target.color && c.item !== target.item);
  const selectedIsCandidate = candidates.some(candidate => candidate.id === selected.id);
  const targetIsCandidate = candidates.some(candidate => candidate.id === target.id);
  const hasValidContrast = enoughChoices && hasColorContrast && hasItemContrast && selectedIsCandidate && targetIsCandidate;
  const completeGrid = isCompleteComboGrid(candidates);
  const exact = selected.color === target.color && selected.item === target.item;
  let firstExact = exact;
  if(trial.firstChoice !== undefined && trial.firstChoice !== null){
   if(typeof trial.firstChoice === 'object'){
    firstExact = trial.firstChoice.color === target.color && trial.firstChoice.item === target.item;
   } else {
    firstExact = String(trial.firstChoice) === String(target.id || (target.color + '-' + target.item));
   }
  }
  // B01/B02: Incomplete/leaky 3-choice grids (e.g. restored old saves or custom quests lacking a 4th corner)
  // remain playable but downgrade to practice instead of inflating independent mastery!
  const downgradedToPractice = hasValidContrast && (!completeGrid || trial.nonTestableGrid === true);
  const cls = classifyListeningTrial({
   ...trial,
   pairedContext: Boolean(trial.pairedContext || downgradedToPractice),
   hasValidContrast,
   exact,
   firstExact
  });
  if(cls.level === 'excluded') return null;
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill:'listen', level: cls.level, word: target.color + ' ' + target.item,
   questId:trial.questId, challengeId:trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   item:target.item, person:trial.person || 'frog', target:{...target}, selected:{...selected},
   ...(trial.firstChoice ? {firstChoice: typeof trial.firstChoice === 'object' ? {...trial.firstChoice} : trial.firstChoice} : {}),
   ...(trial.swappedBeforeCommit ? {swappedBeforeCommit: true} : {}),
   candidates:candidates.map(candidate => ({...candidate})),
   heard:trial.heard === true, repeat:trial.repeat === true,
   slowPlay:trial.slowPlay === true,
   answerShown:trial.answerShown === true, textRevealed:trial.textRevealed === true,
   operationHelp:trial.operationHelp === true,
   pairedContext: Boolean(trial.pairedContext || downgradedToPractice),
   ...(downgradedToPractice ? {practiceReason: trial.practiceReason || 'incomplete_grid'} : {}),
   playbackFailed:trial.playbackFailed === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time:trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function evaluateBasketTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const items = [...new Set((trial.order || []).map(o => String(o.item || '').toLowerCase()).filter(Boolean))];
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: 'multi_basket',
   level: cls.level,
   word: trial.orderText || items.join(' '),
   basketItems: items,
   ...(trial.meal ? {meal: trial.meal} : {}),
   order: Array.isArray(trial.order) ? trial.order.map(o => ({...o})) : [],
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   item: items[0] || '',
   person: trial.person || '',
   exact: Boolean(trial.exact),
   ...(trial.wrongDestination ? {wrongDestination: true} : {}),
   ...(Array.isArray(trial.missing) ? {missing: trial.missing.map(m => ({...m}))} : {}),
   ...(Array.isArray(trial.extra) ? {extra: trial.extra.map(e => ({...e}))} : {}),
   ...(Array.isArray(trial.basket) ? {basket: [...trial.basket]} : {}),
   ...(trial.firstChoice ? {firstChoice: trial.firstChoice} : {}),
   heard: true,
   repeat: trial.repeat === true,
   slowPlay: trial.slowPlay === true,
   answerShown: trial.answerShown === true,
   textRevealed: trial.textRevealed === true,
   listenOnly: trial.listenOnly === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time: trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function evaluateSearchTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast: trial.hasContrasts !== false,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: trial.mode || 'preposition_search',
   level: cls.level,
   exact: Boolean(trial.exact),
   errorType: trial.errorType || 'none',
   word: trial.word || '',
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   person: trial.person || 'duck',
   item: trial.item || trial.target?.item || '',
   searchWords: Array.isArray(trial.searchWords) ? [...trial.searchWords] : [],
   target: trial.target ? {...trial.target} : null,
   selected: trial.selected ? {...trial.selected} : null,
   ...(Array.isArray(trial.placements) ? {placements: trial.placements.map(p => ({...p}))} : {}),
   heard: true,
   repeat: trial.repeat === true,
   slowPlay: trial.slowPlay === true,
   clueRevealed: trial.clueRevealed === true,
   textRevealed: trial.textRevealed === true,
   answerShown: trial.answerShown === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time: trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function evaluateDeskTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast: trial.hasContrasts !== false,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: 'near_far_desk',
   taskKind: trial.taskKind || 'demonstrative_sort',
   instruction: trial.instruction || '',
   level: cls.level,
   exact: Boolean(trial.exact),
   errorType: trial.errorType || 'none',
   word: trial.word || '',
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   person: trial.person || 'tangtang',
   item: trial.item || '',
   targetWords: Array.isArray(trial.targetWords) ? [...trial.targetWords] : [],
   wordEvidence: trial.wordEvidence ? {
    contrasted: Array.isArray(trial.wordEvidence.contrasted) ? trial.wordEvidence.contrasted.map(c => ({...c})) : [],
    exposure: Array.isArray(trial.wordEvidence.exposure) ? trial.wordEvidence.exposure.map(e => ({...e})) : []
   } : {contrasted: [], exposure: []},
   ...(trial.inputType ? {inputType: trial.inputType} : {}),
   heard: true,
   repeat: trial.repeat === true,
   slowPlay: trial.slowPlay === true,
   clueRevealed: trial.clueRevealed === true,
   textRevealed: trial.textRevealed === true,
   answerShown: trial.answerShown === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time: trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function evaluateWhoWhoseTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast: trial.hasContrasts !== false,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: 'who_whose_mail',
   taskKind: trial.taskKind || 'pronoun_deliver',
   pronoun: trial.pronoun || '',
   questionWord: trial.questionWord || '',
   level: cls.level,
   exact: Boolean(trial.exact),
   errorType: trial.errorType || 'none',
   word: trial.word || trial.pronoun || '',
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   person: trial.person || 'tangtang',
   item: trial.item || '',
   targetWords: Array.isArray(trial.targetWords) ? [...trial.targetWords] : [],
   wordEvidence: trial.wordEvidence ? {
    contrasted: Array.isArray(trial.wordEvidence.contrasted) ? trial.wordEvidence.contrasted.map(c => ({...c})) : [],
    exposure: Array.isArray(trial.wordEvidence.exposure) ? trial.wordEvidence.exposure.map(e => ({...e})) : []
   } : {contrasted: [], exposure: []},
   heard: true,
   repeat: trial.repeat === true,
   slowPlay: trial.slowPlay === true,
   clueRevealed: trial.clueRevealed === true,
   textRevealed: trial.textRevealed === true,
   answerShown: trial.answerShown === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time: trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function evaluateDialogueTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast: trial.hasContrasts !== false,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const obs = {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: 'dialogue_reply',
   level: cls.level,
   exact: Boolean(trial.exact),
   errorType: trial.errorType || 'none',
   replyMethod: trial.replyMethod || 'tap',
   word: trial.word || '',
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   person: trial.person || 'tangtang',
   item: trial.item || '',
   targetWords: Array.isArray(trial.targetWords) ? [...trial.targetWords] : [],
   wordEvidence: trial.wordEvidence ? {
    contrasted: Array.isArray(trial.wordEvidence.contrasted) ? trial.wordEvidence.contrasted.map(c => ({...c})) : [],
    exposure: Array.isArray(trial.wordEvidence.exposure) ? trial.wordEvidence.exposure.map(e => ({...e})) : []
   } : {contrasted: [], exposure: []},
   heard: true,
   repeat: trial.repeat === true,
   slowPlay: trial.slowPlay === true,
   clueRevealed: trial.clueRevealed === true,
   textRevealed: trial.textRevealed === true,
   answerShown: trial.answerShown === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time: trial.time || new Date().toISOString()
  };
  obs.errorAttribution = analyzeWordEvidence(obs).errorAttribution;
  return obs;
 }

 function dedupeKeyForRecord(rec, fallbackIdx, withinList = false){
  if(rec?.trialId) return 'trial:' + rec.trialId;
  if(rec?.questId && rec?.challengeId){
   if(withinList) return 'qc:' + rec.questId + ':' + rec.challengeId + ':' + (rec.level || '') + ':' + (rec.selected?.id || '') + ':' + (rec.time || '');
   return 'qc:' + rec.questId + ':' + rec.challengeId;
  }
  if(rec?.questId && rec?.person && (rec?.item || rec?.word)){
   if(withinList) return 'qpi:' + rec.questId + ':' + rec.person + ':' + (rec.item || rec.word) + ':' + (rec.level || '') + ':' + (rec.time || '') + ':' + fallbackIdx;
   return 'qpi:' + rec.questId + ':' + rec.person + ':' + (rec.item || rec.word);
  }
  return 'idx:' + fallbackIdx;
 }

 function summarizeListeningEvidence(input){
  const list = Array.isArray(input) ? input : (input?.observations || []);
  const commitments = (!Array.isArray(input) && input?.commitments && typeof input.commitments === 'object')
   ? Object.values(input.commitments)
   : [];
  const seen = new Map();
  const seenBaseKeys = new Set();
  let idx = 0;

  for(const obs of list){
   if(!obs || (obs.skill && obs.skill !== 'listen')) continue;
   if(isLegacyObservation(obs) || obs.isPreview || obs.isReplay || obs.companion) continue;
   const key = dedupeKeyForRecord(obs, idx++, true);
   if(seen.has(key)) continue;
   const baseKey = dedupeKeyForRecord(obs, idx, false);
   seenBaseKeys.add(baseKey);
   const level = obs.level || classifyListeningTrial(obs).level;
   const reason = obs.exclusionReason || (level === 'excluded' ? classifyListeningTrial(obs).reason : null);
   seen.set(key, {level, reason});
  }

  for(const trial of commitments){
   if(!trial || isLegacyObservation(trial) || trial.isPreview || trial.isReplay) continue;
   const baseKey = dedupeKeyForRecord(trial, idx++, false);
   if(seen.has(baseKey) || seenBaseKeys.has(baseKey)) continue;
   const exact = trial.exact !== undefined
    ? Boolean(trial.exact)
    : (trial.target && trial.selected)
     ? (trial.selected.color === trial.target.color && trial.selected.item === trial.target.item)
     : (trial.requested !== undefined ? trial.color === trial.requested : true);
   let firstExact = exact;
   if(trial.firstChoice !== undefined && trial.firstChoice !== null){
    if(trial.target){
     firstExact = typeof trial.firstChoice === 'object'
      ? (trial.firstChoice.color === trial.target.color && trial.firstChoice.item === trial.target.item)
      : String(trial.firstChoice) === String(trial.target.id || (trial.target.color + '-' + trial.target.item));
    } else if(trial.requested !== undefined){
     firstExact = trial.firstChoice === trial.requested;
    }
   }
   const legacyIncompleteGrid = Array.isArray(trial.candidates) && trial.candidates.length > 0 && !isCompleteComboGrid(trial.candidates);
   const cls = classifyListeningTrial({
    ...trial,
    pairedContext: Boolean(trial.pairedContext || legacyIncompleteGrid),
    exact,
    firstExact
   });
   seen.set(baseKey, {level: cls.level, reason: trial.exclusionReason || cls.reason});
   seenBaseKeys.add(baseKey);
  }

  const counts = {
   independent: 0,
   self_corrected: 0,
   incorrect: 0,
   after_repeat: 0,
   after_slow: 0,
   after_hint: 0,
   text_assisted: 0,
   paired_practice: 0,
   excluded: 0
  };
  const excludedByReason = {};

  for(const entry of seen.values()){
   if(Object.prototype.hasOwnProperty.call(counts, entry.level)) counts[entry.level]++;
   else if(ELIGIBLE_LISTEN_LEVELS.has(entry.level)) counts[entry.level] = (counts[entry.level] || 0) + 1;
   if(entry.level === 'excluded'){
    const r = entry.reason || 'unknown';
    excludedByReason[r] = (excludedByReason[r] || 0) + 1;
   }
  }

  const numerator = counts.independent;
  const denominator = counts.independent + counts.self_corrected + counts.incorrect + counts.after_repeat + counts.after_slow + counts.after_hint + counts.text_assisted;
  const rate = denominator > 0 ? numerator / denominator : null;
  const ratePct = rate !== null ? Math.round(rate * 100) : null;
  const headline = denominator === 0
   ? ('暂无可判断的题' + (counts.excluded > 0 ? '（另有 ' + counts.excluded + ' 次异常或未播完，未计入分母）' : ''))
   : ('有效独立首答：' + numerator + '/' + denominator + '（' + ratePct + '%）' +
      (counts.excluded > 0 ? ' · ' + counts.excluded + ' 次异常已排除' : ''));
  return {
   numerator,
   denominator,
   rate,
   ratePct,
   headline,
   counts,
   practice: counts.paired_practice,
   excluded: counts.excluded,
   excludedByReason,
   totalRecorded: seen.size
  };
 }

 function createObservation({skill, word, level, person, item, questId, startersVocab, time, recordVersion, source}){
  const normalized = String(word || '').toLowerCase();
  return {
   recordVersion: recordVersion !== undefined ? recordVersion : EVIDENCE_VERSION,
   skill,
   word: normalized,
   level,
   ...(source ? {source} : {}),
   person,
   item,
   questId,
   inStarters: isInStarters(normalized, startersVocab),
   time: time || new Date().toISOString()
  };
 }

 function createSpeakingObservation(result, startersVocab){
  if(!result) return null;
  const item = String(result.item || '').toLowerCase().trim();
  const attribute = String(result.attribute || '').toLowerCase().trim();
  const word = [attribute, item].filter(Boolean).join(' ') || item || attribute;
  const level = result.outcome || 'unconfirmed';
  const source = result.source || (level === 'imitation' ? 'imitation' : level === 'gesture' ? 'gesture' : 'none');
  return {
   recordVersion: EVIDENCE_VERSION,
   skill: 'speak',
   mode: 'reverse_delegate',
   kind: result.kind || 'clothing',
   word,
   item,
   attribute,
   ...(result.count ? {count: Number(result.count)} : {}),
   level,
   source,
   polite: Boolean(result.polite),
   skipped: Boolean(result.skipped),
   ambiguous: Boolean(result.ambiguous),
   person: result.person || '',
   questId: result.questId || '',
   ...(result.scopeKey ? {scopeKey: result.scopeKey} : {}),
   inStarters: isInStarters(item, startersVocab) || isInStarters(attribute, startersVocab),
   time: result.time || new Date().toISOString()
  };
 }

 function stripPrivacyFields(value){
  if(Array.isArray(value)) return value.map(stripPrivacyFields);
  if(value && typeof value === 'object'){
   const out = {};
   for(const [k, v] of Object.entries(value)){
    if(PRIVACY_STRIP_FIELDS.has(k)) continue;
    out[k] = stripPrivacyFields(v);
   }
   return out;
  }
  return value;
 }

 function summarizeSpeakingEvidence(observations, memories = []){
  const counts = {
   independentComplete: 0,
   itemOnly: 0,
   attributeOnly: 0,
   afterFollowup: 0,
   imitation: 0,
   gesture: 0,
   unconfirmed: 0,
   skipped: 0,
   politeCount: 0
  };
  const sources = {
   auto_match: 0,
   parent_confirm: 0,
   imitation: 0,
   gesture: 0,
   none: 0
  };
  let reverseInvitations = 0;

  for(const obs of observations || []){
   if(!obs || obs.skill !== 'speak' || obs.isPreview || obs.isReplay) continue;
   if(obs.mode === 'reverse_delegate') reverseInvitations++;
   const lvl = obs.level || 'unconfirmed';
   if(lvl === 'complete' || lvl === 'independent') counts.independentComplete++;
   else if(lvl === 'item_only') counts.itemOnly++;
   else if(lvl === 'attribute_only') counts.attributeOnly++;
   else if(lvl === 'after_followup') counts.afterFollowup++;
   else if(lvl === 'imitation' || lvl === 'after_model') counts.imitation++;
   else if(lvl === 'gesture') counts.gesture++;
   else {
    counts.unconfirmed++;
    if(obs.skipped) counts.skipped++;
   }
   if(obs.polite) counts.politeCount++;

   const src = obs.source || (lvl === 'imitation' || lvl === 'after_model' ? 'imitation' : lvl === 'gesture' ? 'gesture' : lvl === 'unconfirmed' ? 'none' : 'parent_confirm');
   if(Object.prototype.hasOwnProperty.call(sources, src)) sources[src]++;
   else sources.none++;
  }

  // Count standalone EchoSpeak imitations recorded in memories when not already represented as reverse_delegate
  const echoMemories = (memories || []).filter(m => m && m.type === 'echo_speak');
  const echoCount = echoMemories.length;

  const total = counts.independentComplete + counts.itemOnly + counts.attributeOnly +
   counts.afterFollowup + counts.imitation + counts.gesture + counts.unconfirmed;

  const parts = [];
  if(counts.independentComplete) parts.push('独立说完整 ' + counts.independentComplete);
  if(counts.itemOnly) parts.push('只说物品 ' + counts.itemOnly);
  if(counts.attributeOnly) parts.push('只说颜色/数量 ' + counts.attributeOnly);
  if(counts.afterFollowup) parts.push('追问后补充 ' + counts.afterFollowup);
  if(counts.imitation) parts.push('跟读 ' + counts.imitation);
  if(counts.gesture) parts.push('指图 ' + counts.gesture);
  if(counts.unconfirmed) parts.push('未确认/跳过 ' + counts.unconfirmed);

  const srcParts = [];
  if(sources.auto_match) srcParts.push('自动匹配 ' + sources.auto_match);
  if(sources.parent_confirm) srcParts.push('家长确认 ' + sources.parent_confirm);
  if(sources.imitation) srcParts.push('示范跟读 ' + sources.imitation);
  if(sources.gesture) srcParts.push('指图 ' + sources.gesture);

  const headline = total > 0
   ? '口语表达记录（' + total + ' 次）：' + parts.join(' · ') + (counts.politeCount ? '（含礼貌词 please ' + counts.politeCount + ' 次）' : '')
   : '暂无口语表达记录（在服装或水果航程送达后可点“糖糖来送信”体验，全程免麦克风也可完成）。';
  const sourceHeadline = srcParts.length ? ('确认来源：' + srcParts.join(' · ')) : '';

  return {
   total,
   reverseInvitations,
   echoCount,
   counts,
   sources,
   headline,
   sourceHeadline
  };
 }

 function summarizeStartersProgress(observations, questData, startersVocab){
  const listenContexts = {};
  const speakIndependent = new Set();
  const seenWords = new Set();
  const comboIndependent = new Set();

  for(const obs of observations || []){
   if(!obs || isLegacyObservation(obs) || obs.isPreview || obs.isReplay) continue;
   if(obs.skill === 'listen' && (obs.level === 'excluded' || obs.level === 'paired_practice')) continue;
   const {words: extracted} = analyzeWordEvidence(obs, startersVocab);
   if(!extracted.length) continue;
   const ctxKey = (obs.questId || '') + ':' + (obs.item || obs.target?.item || '') + ':' + (obs.person || '');
   if(obs.target && obs.selected && obs.skill === 'listen' && obs.level === 'independent'){
    comboIndependent.add(String(obs.word || '').toLowerCase());
   }
   for(const entry of extracted){
    const w = entry.word;
    seenWords.add(w);
    if(obs.skill === 'listen' && obs.level === 'independent' && entry.tested !== false && !entry.exposureOnly){
     listenContexts[w] ??= new Set();
     listenContexts[w].add(ctxKey);
    }
    if(obs.skill === 'speak' && (obs.level === 'independent' || obs.level === 'complete')){
     speakIndependent.add(w);
    }
   }
  }

  const masteredListen = Object.entries(listenContexts).filter(([, ctx]) => ctx.size >= 2).map(([w]) => w);
  const singleListen = Object.entries(listenContexts).filter(([, ctx]) => ctx.size === 1).map(([w]) => w);
  const practiceWords = [...seenWords].filter(
   w => !masteredListen.includes(w) && !singleListen.includes(w) && !speakIndependent.has(w)
  );

  const planned = new Set([
   ...Object.values(questData?.residents || {}).filter(r => r.inStarters).map(r => r.vocabWord),
   ...Object.values(questData?.colors || {}).filter(c => c.inStarters).map(c => c.vocabWord),
   ...Object.values(questData?.items || {}).filter(i => i.inStarters).map(i => i.vocabWord)
  ]);

  return {
   totalStarters: startersVocab?.totalWords || Object.keys(startersVocab?.words || {}).length,
   plannedCount: planned.size,
   seenCount: seenWords.size,
   masteredListen,
   singleListen,
   speakIndependent: [...speakIndependent],
   comboIndependent: [...comboIndependent],
   practiceWords
  };
 }

 function diagnoseErrors(observations, commitments = null){
  const evidence = summarizeListeningEvidence(commitments ? {observations, commitments} : (observations || []));
  const colorMistakes = {};
  const itemMistakes = {};
  const quantityMistakes = {};
  const weakWords = {};
  const seenKeys = new Set();
  let comboTrials = 0, colorErrorCount = 0, itemErrorCount = 0, quantityErrorCount = 0, unattributableCount = 0;
  let idx = 0;

  for(const obs of observations || []){
   if(!obs || obs.skill !== 'listen' || !ELIGIBLE_LISTEN_LEVELS.has(obs.level)) continue;
   if(isLegacyObservation(obs) || obs.isPreview || obs.isReplay || obs.companion) continue;
   const key = dedupeKeyForRecord(obs, idx++, true);
   if(seenKeys.has(key)) continue;
   seenKeys.add(key);

   const {words, errorAttribution} = analyzeWordEvidence(obs);
   if(obs.target && obs.selected && obs.target.color) comboTrials++;

   if(obs.level === 'incorrect'){
    if(errorAttribution === 'unattributable'){
     unattributableCount++;
     continue;
    }
    if(errorAttribution === 'quantity_only'){
     quantityErrorCount++;
     colorErrorCount++;
     for(const w of words){
      if((w.part === 'quantity' || (w.part === 'color' && QUANTITY_WORDS.has(w.word))) && !w.correct){
       quantityMistakes[w.word] = (quantityMistakes[w.word] || 0) + 1;
       colorMistakes[w.word] = (colorMistakes[w.word] || 0) + 1;
       weakWords[w.word] = (weakWords[w.word] || 0) + 2;
      }
     }
    } else if(errorAttribution === 'item_only'){
     itemErrorCount++;
     for(const w of words){
      if((w.part === 'item' || w.part === 'single') && !w.correct && w.tested){
       itemMistakes[w.word] = (itemMistakes[w.word] || 0) + 1;
       weakWords[w.word] = (weakWords[w.word] || 0) + 2;
      }
     }
    } else if(errorAttribution === 'attribute_only'){
     colorErrorCount++;
     for(const w of words){
      if(w.part === 'color' && !w.correct && w.tested){
       colorMistakes[w.word] = (colorMistakes[w.word] || 0) + 1;
       weakWords[w.word] = (weakWords[w.word] || 0) + 2;
      }
     }
    } else {
     // Specific single-dimension search error (preposition_only, action_only, time_only, trait_only, etc.)
     for(const w of words){
      if(!w.correct && w.tested) weakWords[w.word] = (weakWords[w.word] || 0) + 2;
     }
    }
   } else if(obs.level === 'independent'){
    for(const w of words){
     if(w.tested && weakWords[w.word]) weakWords[w.word] = Math.max(0, weakWords[w.word] - 1);
    }
   } else if(obs.level === 'after_hint' || obs.level === 'text_assisted'){
    for(const w of words){
     if(w.tested) weakWords[w.word] = (weakWords[w.word] || 0) + 1;
    }
   }
  }

  const totalListen = evidence.denominator;
  const independentListen = evidence.numerator;
  const hints = [];
  if(!totalListen){
   hints.push('暂无可判断的题' + (evidence.excluded ? '（另有 ' + evidence.excluded + ' 次异常或未播完已排除）。' : '，可先带孩子听完一封信并完成首趟装货出航。'));
  } else {
   hints.push('有效独立首答 ' + independentListen + '/' + totalListen + '（' + evidence.ratePct + '%）' +
    (evidence.excluded ? '，' + evidence.excluded + ' 次异常已排除' : '') + '。');
   if(unattributableCount > 0){
    hints.push('有 ' + unattributableCount + ' 次同时选错多个条件，建议先安排单变量对比题确认具体薄弱点。');
   } else if(comboTrials > 0){
    if(colorErrorCount === 0 && itemErrorCount === 0) hints.push('双信息组合（特征 + 物品）表现稳健！');
    else if(itemErrorCount > colorErrorCount) hints.push('特征辨识较稳，物品词（' + Object.keys(itemMistakes).join('、') + '）偶有混淆，每日邮袋将优先安排同特征不同物对比。');
    else if(colorErrorCount > itemErrorCount) hints.push('物品辨识较稳，特征/数量词（' + Object.keys(colorMistakes).join('、') + '）可结合同物不同特征多巩固。');
    else hints.push('特征与物品同时辨认时偶有顾此失彼，可善用「🐢 慢速重听」帮孩子拆解两个信息点。');
   }
  }
  return {
   totalListen, independentListen,
   excludedCount: evidence.excluded,
   comboTrials, colorErrorCount, itemErrorCount, quantityErrorCount, unattributableCount,
   needsSingleVariableCheck: unattributableCount > 0,
   colorMistakes, itemMistakes, quantityMistakes,
   weakWords: Object.entries(weakWords).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).map(([w]) => w),
   summaryText: hints.join(' ')
  };
 }

 function summarizeByTheme(observations, startersVocab){
  const themes = startersVocab?.themes || [];
  const totalByTheme = Object.fromEntries(themes.map(t => [t, 0]));
  const seenByTheme = Object.fromEntries(themes.map(t => [t, new Set()]));
  const independentByTheme = Object.fromEntries(themes.map(t => [t, new Set()]));
  for(const w of Object.keys(startersVocab?.words || {})){
   for(const t of wordThemes(w, startersVocab)) totalByTheme[t] = (totalByTheme[t] || 0) + 1;
  }
  for(const obs of observations || []){
   if(!obs || isLegacyObservation(obs) || obs.isPreview || obs.isReplay) continue;
   if(obs.skill === 'listen' && (obs.level === 'excluded' || obs.level === 'paired_practice')) continue;
   for(const entry of extractWords(obs, startersVocab)){
    for(const t of wordThemes(entry.word, startersVocab)){
     seenByTheme[t]?.add(entry.word);
     if(obs.level === 'independent' && entry.tested !== false && !entry.exposureOnly) independentByTheme[t]?.add(entry.word);
    }
   }
  }
  return themes.map(theme => ({
   theme,
   total: totalByTheme[theme] || 0,
   seen: seenByTheme[theme]?.size || 0,
   independent: independentByTheme[theme]?.size || 0
  }));
 }

 function recentListening(observations){
  const days = new Map();
  const seen = new Set();
  let idx = 0;
  for(const o of observations || []){
   if(!o || o.skill !== 'listen' || !o.time || !ELIGIBLE_LISTEN_LEVELS.has(o.level)) continue;
   if(isLegacyObservation(o) || o.isPreview || o.isReplay || o.companion) continue;
   const key = dedupeKeyForRecord(o, idx++, true);
   if(seen.has(key)) continue;
   seen.add(key);
   const time = new Date(o.time);
   if(!Number.isFinite(time.getTime())) continue;
   const date = time.toLocaleDateString('sv-SE');
   const row = days.get(date) || {date, total:0, independent:0};
   row.total++;
   if(o.level === 'independent') row.independent++;
   days.set(date,row);
  }
  return [...days.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7);
 }

 function summarizeByFamiliarity(observations){
  const seenPairings = new Set();
  const seenTrialIds = new Set();
  const known = {numerator: 0, denominator: 0, rate: null};
  const novel = {numerator: 0, denominator: 0, rate: null};
  let idx = 0;

  for(const obs of observations || []){
   if(!obs || obs.skill !== 'listen' || !ELIGIBLE_LISTEN_LEVELS.has(obs.level)) continue;
   if(isLegacyObservation(obs) || obs.isPreview || obs.isReplay || obs.companion) continue;
   const tKey = dedupeKeyForRecord(obs, idx++, true);
   if(seenTrialIds.has(tKey)) continue;
   seenTrialIds.add(tKey);

   const pairingKey = (obs.mode || 'combo') + ':' + String(obs.word || obs.target?.id || '').toLowerCase().trim();
   const bucket = (obs.familiarity === 'known' || (!obs.isVariant && obs.familiarity !== 'novel' && seenPairings.has(pairingKey)))
    ? known
    : novel;
   seenPairings.add(pairingKey);
   bucket.denominator++;
   if(obs.level === 'independent') bucket.numerator++;
  }
  known.rate = known.denominator > 0 ? known.numerator / known.denominator : null;
  novel.rate = novel.denominator > 0 ? novel.numerator / novel.denominator : null;
  return {known, novel};
 }

 function buildReportSummary(state, questData, startersVocab){
  const observations = Array.isArray(state?.observations) ? state.observations : [];
  const memories = Array.isArray(state?.memories) ? state.memories : [];
  const commitments = state?.commitments && typeof state.commitments === 'object' ? state.commitments : {};
  const evidence = summarizeListeningEvidence({observations, commitments});
  const speaking = summarizeSpeakingEvidence(observations, memories);
  const progress = summarizeStartersProgress(observations, questData, startersVocab);
  const diag = diagnoseErrors(observations, commitments);
  const recent = recentListening(observations);
  const themeRows = summarizeByTheme(observations, startersVocab);
  const familiarity = summarizeByFamiliarity(observations);
  const versionSplit = splitByEvidenceVersion(observations);
  const legacyCount = (state?.legacyObservations?.length || 0) + versionSplit.legacy.length;
  return {
   evidenceVersion: EVIDENCE_VERSION,
   evidence,
   speaking,
   progress,
   diag,
   recent,
   themeRows,
   familiarity,
   legacyCount,
   qualifiedCount: versionSplit.qualified.length
  };
 }

 function buildExportReport(state, questData, startersVocab, dateKey = ''){
  const summary = buildReportSummary(state, questData, startersVocab);
  const cleanState = stripPrivacyFields(state || {});
  return {
   ...cleanState,
   reportMeta: {
    exportedAt: new Date().toISOString(),
    date: dateKey || new Date().toISOString().slice(0, 10),
    evidenceVersion: EVIDENCE_VERSION,
    numerator: summary.evidence.numerator,
    denominator: summary.evidence.denominator,
    ratePct: summary.evidence.ratePct,
    excluded: summary.evidence.excluded,
    excludedByReason: summary.evidence.excludedByReason,
    headline: summary.evidence.headline,
    speaking: {
     total: summary.speaking.total,
     reverseInvitations: summary.speaking.reverseInvitations,
     counts: summary.speaking.counts,
     sources: summary.speaking.sources,
     headline: summary.speaking.headline
    },
    privacy: {
     rawAudioStored: false,
     verbatimTranscriptStored: false
    },
    familiarity: summary.familiarity,
    legacyCount: summary.legacyCount,
    masteredListen: summary.progress.masteredListen,
    singleListen: summary.progress.singleListen,
    weakWords: summary.diag.weakWords
   }
  };
 }

 const api = {
  EVIDENCE_VERSION,
  recentListening,
  LEVEL_LABELS,
  SPEAKING_SOURCE_LABELS,
  PRIVACY_STRIP_FIELDS,
  ELIGIBLE_LISTEN_LEVELS,
  SPEECH_LEVELS,
  SPEECH_HELP_ORDER,
  isLegacyObservation,
  isQualifiedEvidence,
  splitByEvidenceVersion,
  isInStarters,
  isCompleteComboGrid,
  normalizeTargetWord,
  resolveTargetIds,
  wordThemes,
  analyzeWordEvidence,
  extractWords,
  classifyListeningTrial,
  evaluateListeningTrial,
  evaluateComboTrial, evaluateCoveTrial:evaluateComboTrial,
  evaluateBasketTrial,
  evaluateSearchTrial,
  evaluateDeskTrial,
  evaluateWhoWhoseTrial,
  evaluateDialogueTrial,
  summarizeListeningEvidence,
  summarizeSpeakingEvidence,
  summarizeByFamiliarity,
  stripPrivacyFields,
  buildReportSummary,
  buildExportReport,
  createObservation,
  createSpeakingObservation,
  summarizeStartersProgress,
  diagnoseErrors,
  summarizeByTheme
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.Assessment = api;
})(typeof window !== 'undefined' ? window : globalThis);
