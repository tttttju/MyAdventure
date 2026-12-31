'use strict';
(function(global){
 // Generalized data-driven preposition & hidden-object search engine
 // (evolves ReedCove into a reusable engine for Ch5 in/on/under/next to & Ch6 beach search).
 const PREPOSITIONS = {
  on: {id: 'on', en: 'on', zh: '上面', phraseEn: 'on the {landmark}', phraseZh: '在{landmark}上面'},
  under: {id: 'under', en: 'under', zh: '下面', phraseEn: 'under the {landmark}', phraseZh: '在{landmark}下面'},
  in: {id: 'in', en: 'in', zh: '里面', phraseEn: 'in the {landmark}', phraseZh: '在{landmark}里面'},
  next_to: {id: 'next_to', en: 'next to', zh: '旁边', phraseEn: 'next to the {landmark}', phraseZh: '在{landmark}旁边'},
  behind: {id: 'behind', en: 'behind', zh: '后面', phraseEn: 'behind the {landmark}', phraseZh: '在{landmark}后面'},
  between: {id: 'between', en: 'between', zh: '中间', phraseEn: 'between the {landmark}', phraseZh: '在{landmark}中间'},
  in_front_of: {id: 'in_front_of', en: 'in front of', zh: '前面', phraseEn: 'in front of the {landmark}', phraseZh: '在{landmark}前面'}
 };

 const STATES = {
  clean: {id: 'clean', en: 'clean', zh: '干净的', word: 'clean', glyph: '✦'},
  dirty: {id: 'dirty', en: 'dirty', zh: '脏脏的', word: 'dirty', glyph: '☁'},
  open: {id: 'open', en: 'open', zh: '打开的', word: 'open', glyph: '▯'},
  closed: {id: 'closed', en: 'closed', zh: '关着的', word: 'closed', glyph: '▮'},
  new: {id: 'new', en: 'new', zh: '崭新的', word: 'new', glyph: '★'},
  old: {id: 'old', en: 'old', zh: '旧旧的', word: 'old', glyph: '◌'},
  sleeping: {id: 'sleeping', en: 'sleeping', zh: '睡着的', word: 'sleep', glyph: '☾'},
  awake: {id: 'awake', en: 'awake', zh: '醒着的', word: 'awake', glyph: '☀'}
 };

 const ROOMS = {
  living_room: {id: 'living_room', en: 'living room', zh: '客厅'},
  kitchen: {id: 'kitchen', en: 'kitchen', zh: '厨房'},
  bedroom: {id: 'bedroom', en: 'bedroom', zh: '卧室'},
  bathroom: {id: 'bathroom', en: 'bathroom', zh: '浴室'},
  dining_room: {id: 'dining_room', en: 'dining room', zh: '餐厅'},
  garden: {id: 'garden', en: 'garden', zh: '花园'},
  hall: {id: 'hall', en: 'hall', zh: '门厅'},
  cottage_night: {id: 'cottage_night', en: 'bedroom', zh: '夜色卧室'},
  playground: {id: 'playground', en: 'playground', zh: '阳光运动场'},
  music_stage: {id: 'music_stage', en: 'music stage', zh: '海风音乐舞台'}
 };

 const ACTIONS = {
  run: {id: 'run', base: 'run', ing: 'running', zh: '正在跑步'},
  swim: {id: 'swim', base: 'swim', ing: 'swimming', zh: '正在游泳'},
  jump: {id: 'jump', base: 'jump', ing: 'jumping', zh: '正在跳高'},
  sing: {id: 'sing', base: 'sing', ing: 'singing', zh: '正在唱歌'},
  paint: {id: 'paint', base: 'paint', ing: 'painting', zh: '正在画画'},
  kick: {id: 'kick', base: 'kick', ing: 'kicking', zh: '正在踢球'},
  throw: {id: 'throw', base: 'throw', ing: 'throwing', zh: '正在抛球'},
  catch: {id: 'catch', base: 'catch', ing: 'catching', zh: '正在接球'},
  hit: {id: 'hit', base: 'hit', ing: 'hitting', zh: '正在击球'},
  bounce: {id: 'bounce', base: 'bounce', ing: 'bouncing', zh: '正在拍球'},
  play: {id: 'play', base: 'play', ing: 'playing', zh: '正在玩耍'},
  skateboarding: {id: 'skateboarding', base: 'skateboarding', ing: 'skateboarding', zh: '正在玩滑板'},
  fishing: {id: 'fishing', base: 'fishing', ing: 'fishing', zh: '正在钓鱼'},
  clap: {id: 'clap', base: 'clap', ing: 'clapping', zh: '正在拍手'},
  wave: {id: 'wave', base: 'wave', ing: 'waving', zh: '正在挥手'},
  hold: {id: 'hold', base: 'hold', ing: 'holding', zh: '正在捧着礼物'},
  sit: {id: 'sit', base: 'sit', ing: 'sitting', zh: '正在坐着'},
  stand: {id: 'stand', base: 'stand', ing: 'standing', zh: '正在站着'},
  walk: {id: 'walk', base: 'walk', ing: 'walking', zh: '正在散步'}
 };

 const TIMES = {
  morning: {id: 'morning', en: 'morning', zh: '清晨'},
  afternoon: {id: 'afternoon', en: 'afternoon', zh: '下午'},
  evening: {id: 'evening', en: 'evening', zh: '傍晚'}
 };

 const PLACES = {
  shop: {id: 'shop', en: 'shop', zh: '小店'},
  park: {id: 'park', en: 'park', zh: '公园'},
  house: {id: 'house', en: 'house', zh: '小屋'},
  tree: {id: 'tree', en: 'tree', zh: '大树'}
 };

 const TRAITS = {
  three_eyes: {id: 'three_eyes', en: 'three eyes', zh: '三只眼睛', words: ['three', 'eye']},
  big_ears: {id: 'big_ears', en: 'big ears', zh: '大耳朵', words: ['big', 'ear']},
  long_hair: {id: 'long_hair', en: 'long hair', zh: '长头发', words: ['long', 'hair']},
  big_nose: {id: 'big_nose', en: 'big nose', zh: '大鼻子', words: ['big', 'nose']}
 };

 const GUESTS = {
  monster: {id: 'monster', en: 'monster', zh: '小怪兽'},
  alien: {id: 'alien', en: 'alien', zh: '小外星人'}
 };

 const DEFAULT_PROTOTYPE_SCENE = {
  id: 'post-cottage-search',
  title: 'Find It in the Cottage',
  zhTitle: '小屋方位找物（Ch5 原型）',
  landmarks: {
   table: {id: 'table', name: 'table', zhName: '桌子'},
   chair: {id: 'chair', name: 'chair', zhName: '椅子'},
   box: {id: 'box', name: 'box', zhName: '木箱'},
   shelf: {id: 'shelf', name: 'shelf', zhName: '壁架'}
  },
  spots: [
   {id: 'under-table', landmark: 'table', preposition: 'under', x: 35, y: 78, depth: 'behind'},
   {id: 'on-table', landmark: 'table', preposition: 'on', x: 35, y: 40, depth: 'front'},
   {id: 'on-chair', landmark: 'chair', preposition: 'on', x: 64, y: 54, depth: 'front'},
   {id: 'in-box', landmark: 'box', preposition: 'in', x: 84, y: 69, depth: 'inside'},
   {id: 'next-to-box', landmark: 'box', preposition: 'next_to', x: 72, y: 80, depth: 'front'},
   {id: 'on-shelf', landmark: 'shelf', preposition: 'on', x: 52, y: 20, depth: 'front'}
  ],
  rounds: [
   {
    id: 'prep-1',
    targetSpotId: 'under-table',
    voiceKey: 'duck-blue-lamp',
    placements: [
     {spotId: 'under-table', item: 'lamp', color: 'blue', art: 'assets/art/lamp.webp'},
     {spotId: 'on-table', item: 'lamp', color: 'red', art: 'assets/art/lamp.webp'},
     {spotId: 'in-box', item: 'hat', color: 'blue', art: 'assets/art/hat.webp'},
     {spotId: 'on-chair', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'}
    ]
   },
   {
    id: 'prep-2',
    targetSpotId: 'in-box',
    voiceKey: 'bear-red-hat',
    placements: [
     {spotId: 'in-box', item: 'hat', color: 'red', art: 'assets/art/hat.webp'},
     {spotId: 'on-chair', item: 'hat', color: 'blue', art: 'assets/art/hat.webp'},
     {spotId: 'next-to-box', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'},
     {spotId: 'under-table', item: 'jacket', color: 'yellow', art: 'assets/art/yellow-jacket.webp'}
    ]
   },
   {
    id: 'prep-3',
    targetSpotId: 'next-to-box',
    voiceKey: 'frog-red-bag',
    placements: [
     {spotId: 'next-to-box', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'},
     {spotId: 'on-shelf', item: 'bag', color: 'yellow', art: 'assets/art/yellow-bag.webp'},
     {spotId: 'in-box', item: 'lamp', color: 'blue', art: 'assets/art/lamp.webp'},
     {spotId: 'on-chair', item: 'hat', color: 'red', art: 'assets/art/hat.webp'}
    ]
   }
  ]
 };

 function prepositionMeta(id){
  return PREPOSITIONS[id] || PREPOSITIONS.on;
 }

 function actionMeta(id){
  return ACTIONS[id] || ACTIONS.run;
 }

 function timeMeta(id){ return TIMES[id] || TIMES.morning; }
 function placeMeta(id){ return PLACES[id] || PLACES.shop; }
 function traitMeta(id){ return TRAITS[id] || TRAITS.three_eyes; }
 function guestMeta(id){ return GUESTS[id] || GUESTS.monster; }
 function stateMeta(id){ return STATES[id] || STATES.clean; }
 function roomMeta(id){ return ROOMS[id] || null; }

 function formatClueEn(placement, scene, questData){
  if(!placement) return '';
  const itemMeta = questData?.items?.[placement.item];
  const itemLabel = (itemMeta?.name || placement.item || 'item').toLowerCase();
  if(scene?.clueKind === 'item_state' || placement.itemState){
   const st = stateMeta(placement.itemState);
   const rm = roomMeta(placement.room);
   return rm
    ? 'Find the ' + st.en + ' ' + itemLabel + ' in the ' + rm.en + '!'
    : 'Find the ' + st.en + ' ' + itemLabel + '!';
  }
  if(scene?.clueKind === 'place_time' || placement.timeSlot){
   const pl = placeMeta(placement.place);
   const tm = timeMeta(placement.timeSlot);
   return 'Bring the ' + itemLabel + ' from the ' + pl.en + ' in the ' + tm.en + '!';
  }
  if(scene?.clueKind === 'guest' || placement.guest){
   const g = guestMeta(placement.guest);
   const tr = traitMeta(placement.trait);
   return 'Give the ' + itemLabel + ' to the ' + g.en + ' with ' + tr.en + '!';
  }
  if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   const who = (res?.name || placement.resident || 'friend').toLowerCase();
   const act = actionMeta(placement.action);
   return 'Give the ' + itemLabel + ' to the ' + who + ' who is ' + act.ing + '!';
  }
  const landmarkMeta = scene?.landmarks?.[placement.landmark];
  const landmarkName = landmarkMeta?.name || placement.landmark || 'place';
  const prep = prepositionMeta(placement.preposition);
  return 'Find the ' + itemLabel + ' ' + prep.phraseEn.replace('{landmark}', landmarkName) + '!';
 }

 function formatKeywordTip(placement, scene, questData){
  if(!placement) return '';
  if(scene?.clueKind === 'item_state' || placement.itemState){
   const st = stateMeta(placement.itemState);
   const im = questData?.items?.[placement.item];
   const rm = roomMeta(placement.room);
   return st.en + ' = ' + st.zh + ' · ' + (im?.name || placement.item) + ' = ' + (im?.zhName || placement.item) + (rm ? ' · ' + rm.en + ' = ' + rm.zh : '');
  }
  if(scene?.clueKind === 'place_time' || placement.timeSlot){
   const pl = placeMeta(placement.place);
   const tm = timeMeta(placement.timeSlot);
   return pl.en + ' = ' + pl.zh + ' · ' + tm.en + ' = ' + tm.zh;
  }
  if(scene?.clueKind === 'guest' || placement.guest){
   const g = guestMeta(placement.guest);
   const tr = traitMeta(placement.trait);
   return g.en + ' = ' + g.zh + ' · ' + tr.en + ' = ' + tr.zh;
  }
  if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   const act = actionMeta(placement.action);
   return (res?.name || placement.resident) + ' = ' + (res?.zhName || placement.resident) + ' · ' + act.ing + ' = ' + act.zh;
  }
  const prep = prepositionMeta(placement.preposition);
  const lm = scene?.landmarks?.[placement.landmark];
  return prep.en + ' = 在……' + prep.zh + ' · ' + (lm?.name || placement.landmark) + ' = ' + (lm?.zhName || placement.landmark);
 }

 function formatClueHighlightedHtml(placement, scene, questData){
  const raw = formatClueEn(placement, scene, questData);
  if(!placement) return raw;
  const targets = [];
  if(scene?.clueKind === 'item_state' || placement.itemState){
   targets.push(stateMeta(placement.itemState).en);
   const im = questData?.items?.[placement.item];
   if(im?.name) targets.push(im.name.toLowerCase());
   const rm = roomMeta(placement.room);
   if(rm?.en) targets.push(rm.en);
  } else if(scene?.clueKind === 'place_time' || placement.timeSlot){
   targets.push(placeMeta(placement.place).en, timeMeta(placement.timeSlot).en);
  } else if(scene?.clueKind === 'guest' || placement.guest){
   targets.push(guestMeta(placement.guest).en, traitMeta(placement.trait).en);
  } else if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   if(res?.name) targets.push(res.name.toLowerCase());
   targets.push(actionMeta(placement.action).ing);
  } else {
   targets.push(prepositionMeta(placement.preposition).en);
   const lm = scene?.landmarks?.[placement.landmark];
   if(lm?.name) targets.push(lm.name);
  }
  let html = raw;
  for(const kw of targets.filter(Boolean)){
   const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   html = html.replace(new RegExp('\\b(' + escaped + ')\\b', 'i'), '<mark class="clue-kw">$1</mark>');
  }
  return html;
 }

 function spotVisualIcon(p){
  const get = id => global.WordWarmup?.conceptIcon?.(id) || '';
  if(p.itemState) return '<span class="state-glyph" aria-hidden="true">' + stateMeta(p.itemState).glyph + '</span>';
  if(p.timeSlot) return get(p.timeSlot);
  if(p.guest) return get(p.trait);
  if(p.action) return get(p.action);
  if(p.preposition) return get(p.preposition);
  return '';
 }

 function formatClueZh(placement, scene, questData){
  if(!placement) return '';
  const itemMeta = questData?.items?.[placement.item];
  const itemZh = itemMeta?.zhName || placement.item;
  if(scene?.clueKind === 'item_state' || placement.itemState){
   const st = stateMeta(placement.itemState);
   const rm = roomMeta(placement.room);
   return (rm ? '在' + rm.zh + '里' : '') + '找找' + st.zh + itemZh + '！';
  }
  if(scene?.clueKind === 'place_time' || placement.timeSlot){
   const pl = placeMeta(placement.place);
   const tm = timeMeta(placement.timeSlot);
   return '在' + tm.zh + '从' + pl.zh + '带回' + itemZh + '！';
  }
  if(scene?.clueKind === 'guest' || placement.guest){
   const g = guestMeta(placement.guest);
   const tr = traitMeta(placement.trait);
   return '把' + itemZh + '交给长着' + tr.zh + '的' + g.zh + '！';
  }
  if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   const whoZh = res?.zhName || placement.resident || '小伙伴';
   const act = actionMeta(placement.action);
   return '把' + itemZh + '交给' + act.zh + '的' + whoZh + '！';
  }
  const landmarkMeta = scene?.landmarks?.[placement.landmark];
  const landmarkZh = landmarkMeta?.zhName || placement.landmark;
  const prep = prepositionMeta(placement.preposition);
  return '找找' + prep.phraseZh.replace('{landmark}', landmarkZh) + '的' + itemZh + '！';
 }

 function shuffleArray(list){
  const arr = [...list];
  for(let i = arr.length - 1; i > 0; i--){
   const j = Math.floor(Math.random() * (i + 1));
   [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
 }

 function validateRound(round, sceneConfig, questData, options = {}){
  const errors = [];
  const gaps = {missingVoices: [], pendingVoices: [], sharedArt: []};
  if(!round || !sceneConfig) return {valid: false, errors: ['missing_round_or_scene'], gaps};
  const spotMap = new Map((sceneConfig.spots || []).map(s => [s.id, s]));
  const rawPlacements = Array.isArray(round.placements) ? round.placements : [];
  if(rawPlacements.length < 2) errors.push('too_few_placements');
  const seenSpots = new Set();
  const placements = [];
  for(const p of rawPlacements){
   const spot = spotMap.get(p.spotId);
   if(!spot) errors.push('unknown_spot:' + p.spotId);
   if(seenSpots.has(p.spotId)) errors.push('duplicate_spot:' + p.spotId);
   seenSpots.add(p.spotId);
   placements.push({
    ...p,
    room: p.room || round.room || null,
    landmark: spot?.landmark || p.landmark,
    preposition: spot?.preposition || p.preposition,
    x: spot?.x ?? 50,
    y: spot?.y ?? 50
   });
  }
  const target = placements.find(p => p.spotId === round.targetSpotId);
  if(!target) errors.push('missing_target_spot:' + round.targetSpotId);

  // Physical / scene composition rules (never put swim on sand, land action in sea, or invalid landmark)
  if(sceneConfig.sceneTheme === 'beach' || target?.action){
   for(const p of placements){
    if(p.action === 'swim' && !String(p.spotId || '').startsWith('sea-')) errors.push('invalid_swim_spot:' + p.spotId);
    if(p.action && p.action !== 'swim' && String(p.spotId || '').startsWith('sea-')) errors.push('land_action_in_sea:' + p.spotId);
   }
  }

  // Contrast & repeated-feature anti-leak check
  let hasContrasts = false;
  let hasRepeatedFeatureLeak = false;
  if(target){
   const countFreq = keyFn => {
    const map = {};
    for(const p of placements){
     const k = keyFn(p);
     if(k) map[k] = (map[k] || 0) + 1;
    }
    return map;
   };
   const checkLeak = (fnA, fnB) => {
    const fA = countFreq(fnA);
    const fB = countFreq(fnB);
    const maxA = Math.max(0, ...Object.values(fA));
    const maxB = Math.max(0, ...Object.values(fB));
    if(maxA <= 1 || maxB <= 1) return false;
    const winners = placements.filter(p => fA[fnA(p)] === maxA && fB[fnB(p)] === maxB);
    return winners.length === 1 && winners[0].spotId === target.spotId;
   };

   if(sceneConfig.clueKind === 'item_state' || target.itemState){
    const sameItemDiffState = placements.some(p => p.spotId !== target.spotId && p.item === target.item && p.itemState !== target.itemState);
    const diffItemSameState = placements.some(p => p.spotId !== target.spotId && p.item !== target.item && p.itemState === target.itemState);
    hasContrasts = sameItemDiffState && diffItemSameState;
    hasRepeatedFeatureLeak = checkLeak(p => p.item, p => p.itemState);
   } else if(sceneConfig.clueKind === 'place_time' || target.timeSlot){
    const samePlaceDiffTime = placements.some(p => p.spotId !== target.spotId && p.place === target.place && p.timeSlot !== target.timeSlot);
    const diffPlaceSameTime = placements.some(p => p.spotId !== target.spotId && p.place !== target.place && p.timeSlot === target.timeSlot);
    hasContrasts = samePlaceDiffTime && diffPlaceSameTime;
    hasRepeatedFeatureLeak = checkLeak(p => p.place, p => p.timeSlot);
   } else if(sceneConfig.clueKind === 'guest' || target.guest){
    const sameGuestDiffTrait = placements.some(p => p.spotId !== target.spotId && p.guest === target.guest && p.trait !== target.trait);
    const diffGuestSameTrait = placements.some(p => p.spotId !== target.spotId && p.guest !== target.guest && p.trait === target.trait);
    hasContrasts = sameGuestDiffTrait && diffGuestSameTrait;
    hasRepeatedFeatureLeak = checkLeak(p => p.guest, p => p.trait);
   } else if(sceneConfig.clueKind === 'action' || target.action){
    const sameResDiffAct = placements.some(p => p.spotId !== target.spotId && p.resident === target.resident && p.action !== target.action);
    const diffResSameAct = placements.some(p => p.spotId !== target.spotId && p.resident !== target.resident && p.action === target.action);
    hasContrasts = sameResDiffAct && diffResSameAct;
    hasRepeatedFeatureLeak = checkLeak(p => p.resident, p => p.action);
   } else {
    const sameItemDiffSpot = placements.some(p => p.spotId !== target.spotId && p.item === target.item && (p.preposition !== target.preposition || p.landmark !== target.landmark));
    const diffItemOtherSpot = placements.some(p => p.spotId !== target.spotId && p.item !== target.item);
    hasContrasts = sameItemDiffSpot && diffItemOtherSpot;
    hasRepeatedFeatureLeak = checkLeak(p => p.item, p => p.landmark);
   }
   if(!hasContrasts) errors.push('incomplete_contrasts');
   if(hasRepeatedFeatureLeak) errors.push('repeated_feature_leak');

   // Audio & text consistency + explicit gap reporting
   const expectedEn = formatClueEn(target, sceneConfig, questData);
   const voiceMap = options.voiceManifestMap || null;
   const pendingKeys = options.pendingVoiceKeys || null;
   if(round.voiceKey){
    if(voiceMap && !voiceMap.has(round.voiceKey)) gaps.missingVoices.push(round.voiceKey);
    else if(voiceMap){
     const manifestText = String(voiceMap.get(round.voiceKey)?.text || '').trim().toLowerCase();
     if(manifestText && manifestText !== expectedEn.trim().toLowerCase()) errors.push('voice_text_mismatch:' + round.voiceKey);
    }
    if(pendingKeys && pendingKeys.has(round.voiceKey)) gaps.pendingVoices.push(round.voiceKey);
   } else {
    gaps.missingVoices.push('variant:' + round.id);
   }

   // Report shared sprite art (e.g. same dog.webp used for dog running and dog jumping)
   const artCount = {};
   for(const p of placements) if(p.art) artCount[p.art] = (artCount[p.art] || 0) + 1;
   for(const [art, count] of Object.entries(artCount)){
    if(count > 1 && (target.action || target.guest || target.timeSlot)){
     gaps.sharedArt.push({art, count, roundId: round.id});
    }
   }
  }

  return {
   valid: errors.length === 0,
   roundId: round.id,
   hasContrasts,
   hasRepeatedFeatureLeak,
   clueEn: target ? formatClueEn(target, sceneConfig, questData) : '',
   errors,
   gaps
  };
 }

 function auditSceneQuest(quest, questData, options = {}){
  const roundResults = (quest?.rounds || []).map(r => validateRound(r, quest, questData, options));
  const variantResults = (quest?.variants || []).map(v => validateRound(v, quest, questData, options));
  const all = [...roundResults, ...variantResults];
  return {
   questId: quest?.id || null,
   valid: all.every(r => r.valid),
   roundResults,
   variantResults,
   gaps: {
    missingVoices: [...new Set(all.flatMap(r => r.gaps.missingVoices))],
    pendingVoices: [...new Set(all.flatMap(r => r.gaps.pendingVoices))],
    sharedArt: all.flatMap(r => r.gaps.sharedArt)
   }
  };
 }

 function createSessionFromRound(sceneConfig, round, roundIndex = 0, savedRound = null, options = {}){
  const spotMap = new Map((sceneConfig.spots || []).map(s => [s.id, s]));
  const rawPlacements = (round.placements || []).map(p => {
   const spot = spotMap.get(p.spotId);
   return {
    ...p,
    room: p.room || round.room || null,
    landmark: spot?.landmark || p.landmark,
    preposition: spot?.preposition || p.preposition,
    x: spot?.x ?? 50,
    y: spot?.y ?? 50,
    depth: spot?.depth || 'front'
   };
  });
  const saved = savedRound && typeof savedRound === 'object' ? savedRound : null;
  let placements;
  if(Array.isArray(saved?.placementOrder) && saved.placementOrder.length === rawPlacements.length){
   const byId = new Map(rawPlacements.map(p => [p.spotId, p]));
   const ordered = saved.placementOrder.map(id => byId.get(id)).filter(Boolean);
   placements = ordered.length === rawPlacements.length ? ordered : rawPlacements;
  } else {
   const shuffler = typeof options.shuffle === 'function' ? options.shuffle : shuffleArray;
   placements = shuffler(rawPlacements);
  }

  const target = placements.find(p => p.spotId === round.targetSpotId) || placements[0];
  const isItemState = sceneConfig.clueKind === 'item_state' || Boolean(target?.itemState);
  const isPlaceTime = sceneConfig.clueKind === 'place_time' || Boolean(target?.timeSlot);
  const isGuest = sceneConfig.clueKind === 'guest' || Boolean(target?.guest);
  const isAction = sceneConfig.clueKind === 'action' || Boolean(target?.action);
  const hasSameItemDiffSpot = isItemState
   ? placements.some(p => p.spotId !== target.spotId && p.item === target.item && p.itemState !== target.itemState)
   : isPlaceTime
    ? placements.some(p => p.spotId !== target.spotId && p.place === target.place && p.timeSlot !== target.timeSlot)
    : isGuest
     ? placements.some(p => p.spotId !== target.spotId && p.guest === target.guest && p.trait !== target.trait)
     : isAction
      ? placements.some(p => p.spotId !== target.spotId && p.resident === target.resident && p.action !== target.action)
      : placements.some(p => p.spotId !== target.spotId && p.item === target.item);
  const hasDiffItemOtherSpot = isItemState
   ? placements.some(p => p.spotId !== target.spotId && p.item !== target.item && p.itemState === target.itemState)
   : isPlaceTime
    ? placements.some(p => p.spotId !== target.spotId && p.place !== target.place)
    : isGuest
     ? placements.some(p => p.spotId !== target.spotId && p.guest !== target.guest)
     : isAction
      ? placements.some(p => p.spotId !== target.spotId && p.resident !== target.resident)
      : placements.some(p => p.spotId !== target.spotId && p.item !== target.item);

  const restoredStatus = saved?.audioStatus === 'playing'
   ? (saved?.heard ? 'completed' : 'idle')
   : (saved?.audioStatus || 'idle');

  return {
   sceneId: sceneConfig.id,
   roundId: round.id,
   roundIndex,
   room: round.room || null,
   isVariant: Boolean(options.isVariant),
   voiceKey: round.voiceKey || null,
   target,
   placements,
   placementOrder: placements.map(p => p.spotId),
   hasContrasts: hasSameItemDiffSpot && hasDiffItemOtherSpot,
   discovered: [],
   heldSpotId: null,
   completed: false,
   plays: Number(saved?.plays) || 0,
   heard: Boolean(saved?.heard),
   audioStatus: restoredStatus,
   audioSource: saved?.audioSource || 'none',
   audioPlayId: saved?.audioPlayId || null,
   activePlayId: null,
   playbackFailed: Boolean(saved?.playbackFailed),
   audioNotice: '',
   slowPlay: Boolean(saved?.slowPlay),
   clueRevealed: Boolean(saved?.clueRevealed),
   textRevealed: Boolean(saved?.textRevealed),
   hintLevel: Number(saved?.hintLevel) || 0,
   misses: Number(saved?.misses) || 0,
   answerShown: Boolean(saved?.answerShown),
   firstAudio: saved?.firstAudio ? {...saved.firstAudio} : null,
   firstAttempt: saved?.firstAttempt ? {...saved.firstAttempt} : null
  };
 }

 function createSession(sceneConfig = DEFAULT_PROTOTYPE_SCENE, roundIndex = 0, savedRound = null, options = {}){
  const round = sceneConfig.rounds[roundIndex] || sceneConfig.rounds[0];
  return createSessionFromRound(sceneConfig, round, roundIndex, savedRound, {...options, isVariant: false});
 }

 function createVariantSession(sceneConfig, variantIdOrIndex = 0, savedRound = null, options = {}){
  const variants = Array.isArray(sceneConfig?.variants) ? sceneConfig.variants : [];
  const idx = typeof variantIdOrIndex === 'number'
   ? variantIdOrIndex
   : variants.findIndex(v => v.id === variantIdOrIndex);
  const round = variants[idx >= 0 ? idx : 0];
  if(!round) return null;
  return createSessionFromRound(sceneConfig, round, idx >= 0 ? idx : 0, savedRound, {...options, isVariant: true});
 }

 function snapshotSession(session){
  if(!session) return null;
  return {
   roundId: session.roundId,
   placementOrder: Array.isArray(session.placementOrder) ? [...session.placementOrder] : session.placements.map(p => p.spotId),
   plays: session.plays || 0,
   heard: Boolean(session.heard),
   audioStatus: session.audioStatus || 'idle',
   audioSource: session.audioSource || 'none',
   audioPlayId: session.audioPlayId || null,
   playbackFailed: Boolean(session.playbackFailed),
   slowPlay: Boolean(session.slowPlay),
   clueRevealed: Boolean(session.clueRevealed),
   textRevealed: Boolean(session.textRevealed),
   hintLevel: session.hintLevel || 0,
   misses: session.misses || 0,
   answerShown: Boolean(session.answerShown),
   firstAudio: session.firstAudio ? {...session.firstAudio} : null,
   firstAttempt: session.firstAttempt ? {...session.firstAttempt} : null
  };
 }

 function freezeSearchAudio(session, now = new Date().toISOString()){
  if(!session || session.firstAudio) return session;
  const heard = Boolean(session.heard);
  const status = heard ? 'completed' : (session.audioStatus || 'idle');
  const playbackFailed = !heard && (Boolean(session.playbackFailed) || ['no_engine', 'error', 'timeout'].includes(status));
  return {
   ...session,
   firstAudio: {
    heard,
    playbackFailed,
    status,
    source: session.audioSource || 'none',
    playId: session.audioPlayId || null,
    frozenAt: now
   }
  };
 }

 function inspectSpot(session, spotId){
  if(!session || session.completed) return {session, found: null, picked: false};
  const found = session.placements.find(p => p.spotId === spotId) || null;
  if(!found) return {session, found: null, picked: false};
  const discovered = session.discovered.includes(spotId) ? [...session.discovered] : [...session.discovered, spotId];
  const frozenSession = freezeSearchAudio(session);
  // First click reveals the hiding spot; clicking a revealed spot (or direct pickup) holds it.
  const picked = true;
  const next = {...frozenSession, discovered, heldSpotId: spotId};
  return {session: next, found, picked};
 }

 function evaluateSearchTrial(trial){
  if(!trial?.target || !trial?.selected) return null;
  const isAction = Boolean(trial.target.action);
  const exact = trial.selected.spotId === trial.target.spotId;
  const heard = Boolean(trial.heard);
  const playbackFailed = Boolean(trial.playbackFailed);
  const audioStatus = trial.audioStatus || (heard ? 'completed' : 'idle');
  const hasContrasts = trial.hasContrasts !== false;

  let eligible = true;
  let exclusionReason = null;
  if(playbackFailed){
   eligible = false;
   exclusionReason = audioStatus && audioStatus !== 'completed' ? audioStatus : 'playback_failed';
  } else if(audioStatus !== 'completed'){
   eligible = false;
   exclusionReason = audioStatus === 'idle' ? 'not_heard' : audioStatus;
  } else if(!heard){
   eligible = false;
   exclusionReason = 'not_heard';
  } else if(!hasContrasts){
   eligible = false;
   exclusionReason = 'invalid_contrast';
  }

  let level = 'independent';
  if(!exact) level = 'incorrect';
  else if(!eligible) level = 'excluded';
  else if(trial.answerShown || trial.clueRevealed) level = 'after_hint';
  else if(trial.textRevealed) level = 'text_assisted';
  else if(trial.slowPlay) level = 'after_slow';
  else if(trial.repeat) level = 'after_repeat';

  const evidenceMeta = {
   eligible,
   exclusionReason,
   heard,
   playbackFailed,
   audioStatus,
   audioSource: trial.audioSource || 'none',
   audioPlayId: trial.audioPlayId || null,
   hasContrasts,
   ...(Array.isArray(trial.placements) ? {placements: trial.placements.map(p => ({...p}))} : {}),
   repeat: Boolean(trial.repeat),
   slowPlay: Boolean(trial.slowPlay),
   clueRevealed: Boolean(trial.clueRevealed),
   textRevealed: Boolean(trial.textRevealed),
   answerShown: Boolean(trial.answerShown)
  };

  if(trial.target.itemState){
   const itemMatched = trial.selected.item === trial.target.item;
   const stateMatched = trial.selected.itemState === trial.target.itemState;
   let errorType = 'none';
   if(!exact){
    if(itemMatched && !stateMatched) errorType = 'state';
    else if(!itemMatched && stateMatched) errorType = 'item';
    else errorType = 'both';
   }
   return {
    skill: 'listen', mode: 'item_state_search', level, exact,
    itemMatched, stateMatched, errorType,
    ...evidenceMeta,
    word: trial.target.itemState + ' ' + trial.target.item,
    target: {...trial.target}, selected: {...trial.selected},
    time: trial.time || new Date().toISOString()
   };
  }

  if(trial.target.timeSlot){
   const placeMatched = trial.selected.place === trial.target.place;
   const timeMatched = trial.selected.timeSlot === trial.target.timeSlot;
   let errorType = 'none';
   if(!exact){
    if(placeMatched && !timeMatched) errorType = 'time';
    else if(!placeMatched && timeMatched) errorType = 'place';
    else errorType = 'both';
   }
   return {
    skill: 'listen', mode: 'place_time_search', level, exact,
    placeMatched, timeMatched, errorType,
    ...evidenceMeta,
    word: trial.target.place + ' ' + trial.target.timeSlot,
    target: {...trial.target}, selected: {...trial.selected},
    time: trial.time || new Date().toISOString()
   };
  }

  if(trial.target.guest){
   const guestMatched = trial.selected.guest === trial.target.guest;
   const traitMatched = trial.selected.trait === trial.target.trait;
   let errorType = 'none';
   if(!exact){
    if(guestMatched && !traitMatched) errorType = 'trait';
    else if(!guestMatched && traitMatched) errorType = 'guest';
    else errorType = 'both';
   }
   return {
    skill: 'listen', mode: 'guest_search', level, exact,
    guestMatched, traitMatched, errorType,
    ...evidenceMeta,
    word: trial.target.guest + ' ' + trial.target.trait.replace('_', ' '),
    target: {...trial.target}, selected: {...trial.selected},
    time: trial.time || new Date().toISOString()
   };
  }

  if(isAction){
   const residentMatched = trial.selected.resident === trial.target.resident;
   const actionMatched = trial.selected.action === trial.target.action;
   let errorType = 'none';
   if(!exact){
    if(residentMatched && !actionMatched) errorType = 'action';
    else if(!residentMatched && actionMatched) errorType = 'resident';
    else errorType = 'both';
   }
   return {
    skill: 'listen',
    mode: 'action_search',
    level,
    exact,
    residentMatched,
    actionMatched,
    errorType,
    ...evidenceMeta,
    word: trial.target.action + ' ' + trial.target.resident,
    target: {...trial.target},
    selected: {...trial.selected},
    time: trial.time || new Date().toISOString()
   };
  }

  const itemMatched = trial.selected.item === trial.target.item;
  const prepositionMatched = trial.selected.preposition === trial.target.preposition;
  const landmarkMatched = trial.selected.landmark === trial.target.landmark;

  let errorType = 'none';
  if(!exact){
   if(itemMatched && !prepositionMatched) errorType = 'preposition';
   else if(!itemMatched && prepositionMatched) errorType = 'item';
   else errorType = 'both';
  }

  return {
   skill: 'listen',
   mode: 'preposition_search',
   level,
   exact,
   itemMatched,
   prepositionMatched,
   landmarkMatched,
   errorType,
   ...evidenceMeta,
   word: trial.target.preposition.replace('_', ' ') + ' ' + trial.target.landmark,
   target: {...trial.target},
   selected: {...trial.selected},
   time: trial.time || new Date().toISOString()
  };
 }

 function submitHeld(session, sceneConfig = DEFAULT_PROTOTYPE_SCENE, questData){
  if(!session || !session.heldSpotId || session.completed) return {session, ok: false, evaluation: null};
  const selected = session.placements.find(p => p.spotId === session.heldSpotId);
  if(!selected) return {session, ok: false, evaluation: null};

  const frozenSession = freezeSearchAudio(session);
  const fa = frozenSession.firstAudio;
  const trial = {
   target: frozenSession.target,
   selected,
   placements: frozenSession.placements,
   heard: Boolean(fa?.heard),
   playbackFailed: Boolean(fa?.playbackFailed),
   audioStatus: fa?.status || 'idle',
   audioSource: fa?.source || 'none',
   audioPlayId: fa?.playId || null,
   hasContrasts: frozenSession.hasContrasts,
   repeat: (frozenSession.plays || 0) > 1,
   slowPlay: Boolean(frozenSession.slowPlay),
   clueRevealed: Boolean(frozenSession.clueRevealed),
   textRevealed: Boolean(frozenSession.textRevealed),
   answerShown: Boolean(frozenSession.answerShown)
  };
  const evaluation = evaluateSearchTrial(trial);
  const ok = Boolean(evaluation?.exact);
  const next = {
   ...frozenSession,
   completed: ok,
   heldSpotId: ok ? frozenSession.heldSpotId : null,
   firstAttempt: frozenSession.firstAttempt || evaluation
  };

  let zhFeedback = '找到啦！真细心！';
  let enFeedback = 'You found it! Well done!';
  if(!ok){
   if(session.target.itemState){
    const st = stateMeta(session.target.itemState);
    const im = questData?.items?.[session.target.item];
    if(evaluation.errorType === 'state'){
     zhFeedback = '物品选对啦，再看看状态：要找' + st.zh + (im?.zhName || session.target.item) + '哦！';
     enFeedback = 'Right item, different look! Find the ' + st.en + ' ' + (im?.name || session.target.item) + '.';
    } else {
     zhFeedback = '差一点点，再听一次线索，找找' + st.zh + (im?.zhName || session.target.item) + '！';
     enFeedback = 'Not quite that one — find the ' + st.en + ' ' + (im?.name || session.target.item) + '!';
    }
   } else if(session.target.timeSlot){
    const tm = timeMeta(session.target.timeSlot);
    const pl = placeMeta(session.target.place);
    if(evaluation.errorType === 'time'){
     zhFeedback = '地点选对啦，再看看时间：要选' + tm.zh + '的' + pl.zh + '哦！';
     enFeedback = 'Right place, different time! Check the ' + pl.en + ' in the ' + tm.en + '.';
    } else {
     zhFeedback = '差一点点，再看看是在' + pl.zh + '还是别的地方！';
     enFeedback = 'Not quite that spot — check the ' + pl.en + ' in the ' + tm.en + '!';
    }
   } else if(session.target.guest){
    const tr = traitMeta(session.target.trait);
    const g = guestMeta(session.target.guest);
    if(evaluation.errorType === 'trait'){
     zhFeedback = '来宾种类对啦，再看看外貌特征：要找长着' + tr.zh + '的' + g.zh + '哦！';
     enFeedback = 'Right guest, different look! Find the ' + g.en + ' with ' + tr.en + '.';
    } else {
     zhFeedback = '差一点点，再看看哪位来宾长着' + tr.zh + '！';
     enFeedback = 'Not quite that guest — find the ' + g.en + ' with ' + tr.en + '!';
    }
   } else if(session.target.action){
    const act = actionMeta(session.target.action);
    const res = questData?.residents?.[session.target.resident];
    if(evaluation.errorType === 'action'){
     zhFeedback = '小动物选对啦，再看看动作：要找' + act.zh + '的' + (res?.zhName || session.target.resident) + '哦！';
     enFeedback = 'Right friend, different action! Find who is ' + act.ing + '.';
    } else {
     zhFeedback = '差一点点，再看看海滩上是谁' + act.zh + '！';
     enFeedback = 'Not quite that friend — check who is ' + act.ing + '!';
    }
   } else {
    const prep = prepositionMeta(session.target.preposition);
    const lm = sceneConfig?.landmarks?.[session.target.landmark];
    if(evaluation.errorType === 'preposition'){
     zhFeedback = '物品对啦，再看看方位：要找' + prep.phraseZh.replace('{landmark}', lm?.zhName || session.target.landmark) + '的那一件哦！';
     enFeedback = 'Right item, different place! Check ' + prep.phraseEn.replace('{landmark}', lm?.name || session.target.landmark) + '.';
    } else {
     zhFeedback = '差一点点，再听一次线索，换一个位置找找看！';
     enFeedback = 'Not quite that one — listen again and check another spot!';
    }
   }
  }
  return {session: next, ok, evaluation, zhFeedback, enFeedback};
 }

 function roomBackdropSvg(roomId){
  const palettes = {
   living_room: {wall1: '#f5e6cc', wall2: '#e4cca4', floor1: '#c69866', floor2: '#9a6e42', accent: '#c97856', furniture: 'sofa'},
   kitchen: {wall1: '#eef2e2', wall2: '#d7e2c8', floor1: '#d1b58b', floor2: '#ae8f64', accent: '#6b9a72', furniture: 'cupboard'},
   bedroom: {wall1: '#ece4f2', wall2: '#d7cbe4', floor1: '#c7a47c', floor2: '#9f7b54', accent: '#7e6fa8', furniture: 'bed'},
   bathroom: {wall1: '#e0f0f2', wall2: '#c2dfe4', floor1: '#a8c8cf', floor2: '#82a7b0', accent: '#4e8ea0', furniture: 'bath'},
   dining_room: {wall1: '#f6e7d4', wall2: '#e5cdb0', floor1: '#bd8f60', floor2: '#92673d', accent: '#b86c4a', furniture: 'dining'},
   garden: {wall1: '#c4e4ee', wall2: '#e5f2d9', floor1: '#7ab06c', floor2: '#55874c', accent: '#d99a54', furniture: 'garden'},
   hall: {wall1: '#f3e5c6', wall2: '#dfd0ad', floor1: '#ba9468', floor2: '#906c44', accent: '#8c6239', furniture: 'hall'},
   cottage_night: {wall1: '#1d3252', wall2: '#2c486b', floor1: '#594a3d', floor2: '#3f3329', accent: '#f0cc76', furniture: 'night'},
   playground: {wall1: '#a2d9ee', wall2: '#e4f4df', floor1: '#75b868', floor2: '#4d8f4b', accent: '#e59a4a', furniture: 'playground'},
   music_stage: {wall1: '#f5be8a', wall2: '#f9dfae', floor1: '#3b98b2', floor2: '#d9b478', accent: '#d86c58', furniture: 'music_stage'}
  };
  const p = palettes[roomId];
  if(!p) return null;
  const decor = p.furniture === 'playground'
   ? '<rect width="800" height="210" fill="url(#rWl)"/>' +
     '<circle cx="690" cy="64" r="32" fill="#ffe174"/>' +
     '<rect y="196" width="800" height="224" fill="url(#rFl)"/>' +
     '<ellipse cx="400" cy="316" rx="340" ry="74" fill="none" stroke="#fff7df" stroke-width="5" stroke-dasharray="16 12" opacity="0.72"/>' +
     '<line x1="398" y1="184" x2="398" y2="270" stroke="#7d5830" stroke-width="6"/><line x1="560" y1="184" x2="560" y2="270" stroke="#7d5830" stroke-width="6"/>' +
     '<rect x="402" y="194" width="154" height="44" fill="rgba(255,250,238,0.42)" stroke="#fff8e8" stroke-width="2.5"/>' +
     '<path d="M58 274 Q142 204 226 274 Z" fill="#d99a54" stroke="#8c5a2b" stroke-width="3.5"/>'
   : p.furniture === 'music_stage'
   ? '<rect width="800" height="190" fill="url(#rWl)"/>' +
     '<circle cx="136" cy="76" r="34" fill="#ffe68c"/>' +
     '<rect y="182" width="800" height="96" fill="#3c9cb5"/>' +
     '<path d="M0 264 Q160 248 320 264 T640 262 T800 266 L800 420 L0 420 Z" fill="#ebd09b"/>' +
     '<rect x="130" y="218" width="540" height="72" rx="12" fill="#b8844c" stroke="#6f4722" stroke-width="4"/>' +
     '<path d="M120 112 Q400 176 680 112" fill="none" stroke="#9e6d36" stroke-width="2.5"/>' +
     '<polygon points="190,130 218,136 202,162" fill="#e06d58"/><polygon points="340,148 368,149 354,175" fill="#f0c45c"/><polygon points="460,149 488,148 474,175" fill="#5fb49c"/><polygon points="582,136 610,130 598,162" fill="#d97ca3"/>'
   : p.furniture === 'garden'
   ? '<rect y="220" width="800" height="200" fill="url(#rFl)"/>' +
     '<rect x="40" y="165" width="720" height="16" rx="6" fill="#a87c4f"/>' +
     '<g fill="#b58756">' + [80, 160, 240, 320, 480, 560, 640, 720].map(x => '<rect x="' + x + '" y="138" width="18" height="92" rx="5"/>').join('') + '</g>' +
     '<circle cx="690" cy="70" r="30" fill="#ffe07d"/>'
   : '<rect width="800" height="295" fill="url(#rWl)"/>' +
     '<rect y="295" width="800" height="125" fill="url(#rFl)"/>' +
     '<line x1="0" y1="295" x2="800" y2="295" stroke="#7c5634" stroke-width="4"/>' +
     '<rect x="70" y="56" width="124" height="124" rx="14" fill="' + (p.furniture === 'night' ? '#12223c' : '#a8d1df') + '" stroke="#7d5630" stroke-width="7"/>' +
     (p.furniture === 'night'
      ? '<circle cx="122" cy="100" r="22" fill="#fff0b3"/><circle cx="164" cy="84" r="3" fill="#fff5cc"/><circle cx="152" cy="128" r="2.5" fill="#fff5cc"/>'
      : '<line x1="132" y1="56" x2="132" y2="180" stroke="#7d5630" stroke-width="4"/><line x1="70" y1="118" x2="194" y2="118" stroke="#7d5630" stroke-width="4"/>') +
     '<rect x="596" y="76" width="130" height="218" rx="12" fill="' + p.accent + '" opacity="0.28" stroke="#7c5634" stroke-width="3.5"/>' +
     '<ellipse cx="400" cy="356" rx="220" ry="30" fill="' + p.accent + '" opacity="0.28"/>';
  return (
   '<svg class="cottage-bg room-bg-' + roomId + '" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs>' +
     '<linearGradient id="rWl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + p.wall1 + '"/><stop offset="100%" stop-color="' + p.wall2 + '"/></linearGradient>' +
     '<linearGradient id="rFl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + p.floor1 + '"/><stop offset="100%" stop-color="' + p.floor2 + '"/></linearGradient>' +
    '</defs>' +
    (p.furniture === 'garden' ? '<rect width="800" height="230" fill="url(#rWl)"/>' : '') +
    decor +
   '</svg>'
  );
 }

 let activeStage = null;
 function close(){
  if(!activeStage) return;
  global.GameAudio?.stop?.('left_search');
  global.PhraseAudio?.stop?.('left_search');
  activeStage.remove();
  activeStage = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   sceneConfig = DEFAULT_PROTOTYPE_SCENE,
   questData,
   scaffoldOn = true,
   hideSpotLabels = false,
   hideWarmup = false,
   warmupCollapsed = false,
   onWarmupHeard,
   startRoundIndex = 0,
   isMainline = false,
   savedRounds = null,
   onSessionChange,
   say,
   sfx,
   onRoundDone,
   onAllDone,
   onExit
  } = options || {};

  let roundIndex = Math.max(0, Math.min(Number(startRoundIndex) || 0, (sceneConfig.rounds || []).length));
  const roundAt = idx => {
   const r = sceneConfig.rounds?.[idx];
   if(!r) return null;
   return createSession(sceneConfig, idx, savedRounds?.[r.id] || null);
  };
  let session = roundIndex < (sceneConfig.rounds || []).length ? roundAt(roundIndex) : null;
  let feedbackText = '';
  let feedbackState = '';
  let visualOnly = Boolean(hideSpotLabels);
  const results = [];

  const stage = document.createElement('section');
  stage.className = 'proto-stage search-stage';
  stage.setAttribute('aria-label', sceneConfig.title || 'Preposition Search');
  container.append(stage);
  activeStage = stage;

  function persistSession(){
   if(session) onSessionChange?.(session.roundId, snapshotSession(session));
  }

  function playClue(rate = 1, isSlow = false){
   if(!session) return;
   const targetRoundId = session.roundId;
   const nextSlow = Boolean(session.slowPlay || isSlow);
   session = {
    ...session,
    slowPlay: nextSlow,
    audioNotice: '',
    audioStatus: session.heard ? session.audioStatus : 'playing'
   };
   persistSession();
   render();

   const handleReceipt = receipt => {
    if(!session || session.roundId !== targetRoundId) return;
    if(session.activePlayId && receipt?.playId && receipt.playId !== session.activePlayId) return;
    const status = receipt?.status || 'error';
    const source = receipt?.source || 'none';
    const playId = receipt?.playId || session.activePlayId || null;
    if(session.firstAudio){
     // Keep frozen first-choice audio evidence untouched; only surface replay notice.
     const notice = status === 'no_engine'
      ? (scaffoldOn ? '当前设备暂无合成语音，可点「看英文」或「Clue」继续。' : 'No speech engine available — tap Show text or Clue.')
      : (status === 'error' || status === 'timeout')
       ? (scaffoldOn ? '刚才未能完整播音，可再点 Hear 重试，或点「看英文」继续。' : 'Audio did not finish — tap Hear to retry.')
       : '';
     session = {...session, activePlayId: null, audioNotice: notice};
     persistSession();
     render();
     return;
    }
    if(status === 'completed'){
     session = {
      ...session,
      plays: (session.plays || 0) + 1,
      heard: true,
      playbackFailed: false,
      audioStatus: 'completed',
      audioSource: source,
      audioPlayId: playId,
      activePlayId: null,
      audioNotice: ''
     };
    } else if(status === 'no_engine'){
     session = {
      ...session,
      playbackFailed: !session.heard,
      audioStatus: session.heard ? 'completed' : 'no_engine',
      audioSource: session.heard ? session.audioSource : 'none',
      audioPlayId: playId || session.audioPlayId,
      activePlayId: null,
      audioNotice: scaffoldOn ? '当前设备暂无合成语音，可点「看英文」或「Clue」继续。' : 'No speech engine available — tap Show text or Clue.'
     };
    } else if(status === 'error' || status === 'timeout'){
     session = {
      ...session,
      playbackFailed: !session.heard,
      audioStatus: session.heard ? 'completed' : status,
      audioSource: session.heard ? session.audioSource : source,
      audioPlayId: playId || session.audioPlayId,
      activePlayId: null,
      audioNotice: scaffoldOn ? '刚才未能完整播音，可再点 Hear 重试，或点「看英文」继续。' : 'Audio did not finish — tap Hear to retry.'
     };
    } else {
     session = {
      ...session,
      audioStatus: session.heard ? 'completed' : 'cancelled',
      activePlayId: null
     };
    }
    persistSession();
    render();
   };

   const ga = global.GameAudio;
   const clueText = formatClueEn(session.target, sceneConfig, questData);
   let settledSync = false;
   const wrappedResult = r => { settledSync = true; handleReceipt(r); };
   let playId = null;

   if(ga?.play && session.voiceKey && (!ga.isPending?.(session.voiceKey) || ga.pendingText?.(session.voiceKey))){
    playId = ga.play(session.voiceKey, null, null, {rate, role: 'prompt', onResult: wrappedResult});
   } else if(ga?.speakPhrase){
    playId = ga.speakPhrase(clueText, {key: session.voiceKey || 'search-clue', rate: rate === 1 ? 0.92 : rate, role: 'prompt', onResult: wrappedResult});
   } else if(session.voiceKey && say){
    say(session.voiceKey, () => wrappedResult({status: 'error', source: 'none'}), () => wrappedResult({status: 'completed', source: 'mp3'}), rate, 'prompt');
   } else {
    wrappedResult({status: 'no_engine', source: 'none', reason: 'no_audio_api'});
   }
   if(!settledSync && session && session.roundId === targetRoundId){
    session = {...session, activePlayId: playId || session.activePlayId, audioPlayId: playId || session.audioPlayId};
    persistSession();
   }
  }

  function render(){
   stage.replaceChildren();
   const total = sceneConfig.rounds.length;
   const doneAll = roundIndex >= total;

   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = isMainline
    ? (sceneConfig.title || sceneConfig.name || 'Where Is the Clock?')
    : 'Ch5 Prototype · in / on / under / next to';
   const progress = document.createElement('span');
   progress.className = 'proto-progress';
   progress.textContent = Math.min(roundIndex + 1, total) + ' / ' + total;
   const visToggle = document.createElement('button');
   visToggle.type = 'button';
   visToggle.className = 'proto-chip' + (visualOnly ? ' is-on' : '');
   visToggle.setAttribute('aria-pressed', String(visualOnly));
   visToggle.innerHTML = (typeof global.icon === 'function' ? global.icon('ear') : '') + '<span>' + (visualOnly ? '防抄词 ON' : '防抄词') + '</span>';
   visToggle.onclick = () => { visualOnly = !visualOnly; sfx?.('tap'); render(); };
   head.append(badge, progress, visToggle);
   stage.append(head);

   if(doneAll){
    const independentCount = results.filter(r => r?.level === 'independent').length;
    const finish = document.createElement('div');
    finish.className = 'proto-complete';
    finish.innerHTML =
     '<h3>Cottage Search Complete!</h3>' +
     '<p>' + (scaffoldOn
      ? '小屋方位寻物通关！首次无提示独立找到 ' + independentCount + ' / ' + total + ' 处，通用寻物引擎已就绪支撑第 5～6 章。'
      : 'All ' + total + ' hidden objects found! Independent first tries: ' + independentCount + ' / ' + total + '.') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再找一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; results.length = 0; feedbackText = ''; feedbackState = '';
     session = createSession(sceneConfig, 0);
     render();
    };
    actions.append(again);
    if(onExit){
     const back = document.createElement('button');
     back.type = 'button';
     back.className = 'action';
     back.textContent = scaffoldOn ? 'Back to post · 返回邮局' : 'Back to post';
     back.onclick = onExit;
     actions.append(back);
    }
    finish.append(actions);
    stage.append(finish);
    return;
   }

   // Non-blocking Pre-Voyage Discovery Cards for new grammar/vocab in this scene
   // C05: Hide warmup before a review test ("先检验再热身"); allow after a miss or on normal voyages.
   if(global.WordWarmup && (!hideWarmup || (session.misses || 0) > 0)){
    global.WordWarmup.renderBar(stage, {
     quest: {...sceneConfig, mode: 'preposition_search'},
     questData,
     scaffoldOn,
     defaultCollapsed: warmupCollapsed,
     onCardHeard: onWarmupHeard,
     sfx
    });
   }

   const clueBar = document.createElement('div');
   clueBar.className = 'search-clue-bar';
   if((session.target?.action || session.target?.timeSlot || session.target?.guest) && session.target?.item){
    const giftImg = document.createElement('img');
    giftImg.className = 'basket-avatar';
    giftImg.src = questData?.items?.[session.target.item]?.art || ('assets/art/' + session.target.item + '.webp');
    giftImg.alt = session.target.item;
    clueBar.append(giftImg);
   }
   const clueCopy = document.createElement('div');
   clueCopy.className = 'search-clue-copy';
   const clueEn = document.createElement('strong');
   const hLevel = session.hintLevel || 0;
   const showText = Boolean(session.textRevealed || hLevel >= 1);
   if(hLevel >= 1){
    clueEn.innerHTML = formatClueHighlightedHtml(session.target, sceneConfig, questData);
   } else if(showText){
    clueEn.textContent = formatClueEn(session.target, sceneConfig, questData);
   } else {
    clueEn.className = 'clue-masked';
    clueEn.textContent = session.audioStatus === 'playing'
     ? (scaffoldOn ? '正在播放英文线索，认真听哦…' : 'Listening to the clue…')
     : session.heard
      ? (scaffoldOn ? '听完线索啦！点画面选出目标，需要看字可点「看英文」' : 'Clue played! Pick the spot, or tap Show text.')
      : (scaffoldOn ? '点右侧 Hear 听英文线索，找出目标交给糖糖' : 'Tap Hear to listen to the clue!');
   }
   const clueZh = document.createElement('small');
   clueZh.lang = 'zh-CN';
   clueZh.hidden = !scaffoldOn && hLevel < 1 && !session.audioNotice;
   if(session.audioNotice){
    clueZh.className = 'clue-tip search-audio-notice';
    clueZh.setAttribute('role', 'status');
    clueZh.textContent = session.audioNotice;
   } else if(hLevel >= 2){
    clueZh.className = 'clue-tip is-guided';
    clueZh.textContent = '位置提示已亮起：' + formatKeywordTip(session.target, sceneConfig, questData);
   } else if(hLevel === 1){
    clueZh.className = 'clue-tip';
    clueZh.textContent = '关键词小贴士：' + formatKeywordTip(session.target, sceneConfig, questData);
   } else {
    clueZh.textContent = '先点 Hear 听英文线索，再点画面选出目标（需要文字或提示可点右侧按钮）。';
   }
   clueCopy.append(clueEn, clueZh);

   const clueBtns = document.createElement('div');
   clueBtns.className = 'search-clue-btns';
   const hearBtn = document.createElement('button');
   hearBtn.type = 'button';
   hearBtn.className = 'proto-hear' + (session.audioStatus === 'playing' ? ' is-playing' : '');
   hearBtn.dataset.action = 'hear';
   hearBtn.setAttribute('aria-label', 'Hear');
   hearBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Hear</span>';
   hearBtn.onclick = () => playClue(1, false);

   const slowBtn = document.createElement('button');
   slowBtn.type = 'button';
   slowBtn.className = 'proto-chip' + (session.slowPlay ? ' is-on' : '');
   slowBtn.dataset.action = 'slow';
   slowBtn.setAttribute('aria-label', 'Slow');
   slowBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('slow') : '') + '<span>Slow</span>';
   slowBtn.onclick = () => playClue(0.78, true);

   const textBtn = document.createElement('button');
   textBtn.type = 'button';
   textBtn.className = 'proto-chip' + (session.textRevealed ? ' is-on' : '');
   textBtn.dataset.action = 'show-text';
   textBtn.setAttribute('aria-label', 'Show text');
   textBtn.setAttribute('aria-expanded', String(showText));
   textBtn.innerHTML = '<span>' + (session.textRevealed ? (scaffoldOn ? '已看英文' : 'Text ON') : (scaffoldOn ? '看英文' : 'Show text')) + '</span>';
   textBtn.onclick = () => {
    if(!session.textRevealed){
     session = {...session, textRevealed: true};
     persistSession();
    }
    sfx?.('tap');
    render();
   };

   const hintBtn = document.createElement('button');
   hintBtn.type = 'button';
   hintBtn.className = 'proto-chip' + (hLevel > 0 ? ' is-on' : '');
   hintBtn.dataset.action = 'clue';
   hintBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('lamp') : '') +
    '<span>' + (hLevel === 0 ? 'Clue' : hLevel === 1 ? 'Locate' : 'Guided') + '</span>';
   hintBtn.onclick = () => {
    const nextLevel = Math.min(2, (session.hintLevel || 0) + 1);
    session = {
     ...session,
     hintLevel: nextLevel,
     clueRevealed: true,
     answerShown: session.answerShown || nextLevel >= 2
    };
    persistSession();
    sfx?.('tap');
    if(nextLevel >= 2) playClue(0.8, false);
    else render();
   };
   clueBtns.append(hearBtn, slowBtn, textBtn, hintBtn);
   clueBar.append(clueCopy, clueBtns);
   stage.append(clueBar);

   // Handmade miniature room, beach, street, or moonlight festival SVG + interactive felt spots
   const theme = sceneConfig.sceneTheme || 'cottage';
   const roomBg = session.room ? roomBackdropSvg(session.room) : null;
   const room = document.createElement('div');
   room.className = 'cottage-room ' + (session.room ? ('room-' + session.room) : (theme === 'beach' ? 'beach-scene' : theme === 'street' ? 'street-scene' : theme === 'festival' ? 'festival-scene' : ''));
   room.innerHTML = roomBg || (theme === 'beach'
    ? '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
       '<defs>' +
        '<linearGradient id="skyB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#98d4e8"/><stop offset="100%" stop-color="#e9f4e2"/></linearGradient>' +
        '<linearGradient id="seaB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3c9cb5"/><stop offset="100%" stop-color="#69bfb8"/></linearGradient>' +
        '<linearGradient id="sandB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f3dca8"/><stop offset="100%" stop-color="#dfb978"/></linearGradient>' +
       '</defs>' +
       '<rect width="800" height="170" fill="url(#skyB)"/>' +
       '<circle cx="690" cy="68" r="36" fill="#ffd86b"/>' +
       '<circle cx="690" cy="68" r="50" fill="#ffe694" opacity="0.35"/>' +
       '<rect y="160" width="800" height="105" fill="url(#seaB)"/>' +
       '<path d="M0 245 Q120 225 250 245 T520 242 T800 248 L800 420 L0 420 Z" fill="url(#sandB)"/>' +
       '<path d="M0 245 Q120 225 250 245 T520 242 T800 248" fill="none" stroke="#fff8e8" stroke-width="6" opacity="0.72"/>' +
       '<line x1="142" y1="156" x2="152" y2="292" stroke="#8a5c30" stroke-width="6" stroke-linecap="round"/>' +
       '<path d="M72 182 Q142 108 212 182 Z" fill="#e16a54" stroke="#9e4332" stroke-width="3"/>' +
       '<path d="M108 182 Q142 118 176 182 Z" fill="#fff4d8"/>' +
       '<ellipse cx="220" cy="66" rx="44" ry="18" fill="#fffaf0" opacity="0.88"/>' +
       '<ellipse cx="470" cy="54" rx="52" ry="20" fill="#fffaf0" opacity="0.82"/>' +
      '</svg>'
    : theme === 'street'
     ? '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
        '<defs>' +
         '<linearGradient id="skyS" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#f7dfb3"/><stop offset="50%" stop-color="#d8e5da"/><stop offset="100%" stop-color="#2c4469"/></linearGradient>' +
         '<linearGradient id="roadS" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b89872"/><stop offset="100%" stop-color="#8b6d4e"/></linearGradient>' +
        '</defs>' +
        '<rect width="800" height="270" fill="url(#skyS)"/>' +
        '<circle cx="110" cy="64" r="24" fill="#ffd977"/>' +
        '<circle cx="695" cy="64" r="22" fill="#fff4c4"/>' +
        '<rect y="270" width="800" height="150" fill="url(#roadS)"/>' +
        '<line x1="0" y1="270" x2="800" y2="270" stroke="#755537" stroke-width="4"/>' +
        '<rect x="75" y="140" width="165" height="130" rx="10" fill="#f2d7a9" stroke="#855a30" stroke-width="3"/>' +
        '<polygon points="62,144 157,86 252,144" fill="#c95d47" stroke="#823424" stroke-width="3"/>' +
        '<rect x="315" y="195" width="170" height="75" rx="14" fill="#6ca376" stroke="#3c6d48" stroke-width="3"/>' +
        '<circle cx="400" cy="148" r="50" fill="#4f8b5e"/>' +
        '<rect x="558" y="136" width="175" height="134" rx="10" fill="#e6cfa5" stroke="#6c4d2e" stroke-width="3"/>' +
        '<polygon points="545,140 645,82 746,140" fill="#4b6884" stroke="#2d4154" stroke-width="3"/>' +
        '<rect x="595" y="178" width="44" height="44" rx="6" fill="#ffe799"/>' +
       '</svg>'
     : theme === 'festival'
      ? '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
         '<defs>' +
          '<linearGradient id="skyF" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#14294a"/><stop offset="100%" stop-color="#27506b"/></linearGradient>' +
          '<linearGradient id="islF" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#538b6b"/><stop offset="100%" stop-color="#2f5d49"/></linearGradient>' +
         '</defs>' +
         '<rect width="800" height="420" fill="url(#skyF)"/>' +
         '<circle cx="400" cy="86" r="50" fill="#fff3be"/>' +
         '<circle cx="400" cy="86" r="76" fill="#ffeaa2" opacity="0.24"/>' +
         '<circle cx="120" cy="54" r="3" fill="#fff5cc"/><circle cx="240" cy="36" r="2.5" fill="#fff5cc"/><circle cx="575" cy="48" r="3" fill="#fff5cc"/><circle cx="695" cy="70" r="2.5" fill="#fff5cc"/>' +
         '<path d="M20 96 Q400 170 780 96" fill="none" stroke="#e2ba69" stroke-width="2.5"/>' +
         '<polygon points="120,118 148,125 130,150" fill="#e06d58"/><polygon points="260,136 288,140 272,166" fill="#f0c45c"/><polygon points="512,140 540,136 528,166" fill="#5fb49c"/><polygon points="652,125 680,118 670,150" fill="#d97ca3"/>' +
         '<ellipse cx="400" cy="350" rx="430" ry="118" fill="url(#islF)"/>' +
        '</svg>'
      : '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
         '<defs>' +
          '<linearGradient id="wallG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5e7ca"/><stop offset="100%" stop-color="#e8d2a9"/></linearGradient>' +
          '<linearGradient id="floorG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c89b67"/><stop offset="100%" stop-color="#9c7042"/></linearGradient>' +
          '<radialGradient id="winGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#fff8d6" stop-opacity="0.9"/><stop offset="100%" stop-color="#6fa2be" stop-opacity="0.25"/></radialGradient>' +
         '</defs>' +
         '<rect width="800" height="295" fill="url(#wallG)"/>' +
         '<rect y="295" width="800" height="125" fill="url(#floorG)"/>' +
         '<line x1="0" y1="295" x2="800" y2="295" stroke="#855a30" stroke-width="4"/>' +
         '<rect x="64" y="54" width="122" height="132" rx="18" fill="#23415a" stroke="#7d5630" stroke-width="8"/>' +
         '<circle cx="112" cy="100" r="24" fill="url(#winGlow)"/>' +
         '<line x1="125" y1="54" x2="125" y2="186" stroke="#7d5630" stroke-width="5"/>' +
         '<line x1="64" y1="120" x2="186" y2="120" stroke="#7d5630" stroke-width="5"/>' +
         '<rect x="330" y="114" width="175" height="16" rx="6" fill="#9a6b3e" stroke="#6d4623" stroke-width="3"/>' +
         '<path d="M352 130v24M482 130v24" stroke="#6d4623" stroke-width="6" stroke-linecap="round"/>' +
         '<rect x="195" y="218" width="170" height="20" rx="7" fill="#a87442" stroke="#6e4621" stroke-width="3.5"/>' +
         '<rect x="212" y="238" width="15" height="106" rx="4" fill="#8d5d31"/>' +
         '<rect x="334" y="238" width="15" height="106" rx="4" fill="#8d5d31"/>' +
         '<ellipse cx="280" cy="342" rx="82" ry="12" fill="rgba(45,26,11,0.22)"/>' +
         '<rect x="468" y="176" width="16" height="164" rx="5" fill="#9a6838" stroke="#6a431f" stroke-width="2.5"/>' +
         '<rect x="472" y="256" width="84" height="16" rx="6" fill="#b37f4a" stroke="#6a431f" stroke-width="2.5"/>' +
         '<rect x="536" y="272" width="14" height="70" rx="4" fill="#8f5f32"/>' +
         '<rect x="618" y="274" width="102" height="72" rx="10" fill="#a97542" stroke="#65401e" stroke-width="3.5"/>' +
         '<line x1="618" y1="296" x2="720" y2="296" stroke="#65401e" stroke-width="3"/>' +
         '<circle cx="669" cy="316" r="6" fill="#e8c373" stroke="#65401e" stroke-width="2"/>' +
        '</svg>');

   for(const p of session.placements){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cottage-spot depth-' + p.depth +
     (p.itemState ? (' state-' + p.itemState) : '') +
     (session.heldSpotId === p.spotId ? ' is-held' : '') +
     (((session.hintLevel || 0) >= 2 || session.answerShown) && p.spotId === session.target.spotId ? ' is-guided' : '');
    btn.dataset.spot = p.spotId;
    if(p.itemState) btn.dataset.itemState = p.itemState;
    btn.style.left = p.x + '%';
    btn.style.top = p.y + '%';
    let badgeText;
    if(p.itemState){
     const st = stateMeta(p.itemState);
     const im = questData?.items?.[p.item];
     badgeText = st.en;
     btn.setAttribute('aria-label', st.en + ' ' + (im?.name || p.item));
    } else if(p.timeSlot){
     const pl = placeMeta(p.place);
     const tm = timeMeta(p.timeSlot);
     badgeText = pl.en + ' · ' + tm.en;
     btn.setAttribute('aria-label', pl.en + ' in the ' + tm.en);
    } else if(p.guest){
     const g = guestMeta(p.guest);
     const tr = traitMeta(p.trait);
     badgeText = tr.en;
     btn.setAttribute('aria-label', g.en + ' with ' + tr.en);
    } else if(p.action){
     const act = actionMeta(p.action);
     const res = questData?.residents?.[p.resident];
     badgeText = act.ing;
     btn.setAttribute('aria-label', (res?.name || p.resident) + ' is ' + act.ing);
    } else {
     const prep = prepositionMeta(p.preposition);
     const lm = sceneConfig.landmarks?.[p.landmark];
     badgeText = prep.en;
     btn.setAttribute('aria-label', p.item + ' ' + prep.en + ' ' + (lm?.name || p.landmark));
    }
    const direct = !p.color || p.art.includes('red-') || p.art.includes('yellow-') || p.art.includes('green-') || p.art.includes('blue-') || p.art.includes('one-') || p.art.includes('food-') || p.art.includes('home-') || p.art.includes('sport-') || /(clock|radio|flower|ball|camera|shell|dog|duck|frog|monkey|monster|alien)\.webp$/.test(p.art);
    const visSvg = spotVisualIcon(p);
    const showTagText = !visualOnly || session.heldSpotId === p.spotId || (session.hintLevel || 0) >= 2;
    btn.classList.toggle('is-visual-only', visualOnly && !showTagText);
    btn.innerHTML =
     '<img class="spot-art ' + (direct ? 'direct' : (p.color || '')) + '" src="' + p.art + '" alt="">' +
     '<span class="spot-tag">' +
      (visSvg ? '<span class="spot-vis-icon" aria-hidden="true">' + visSvg + '</span>' : '') +
      (showTagText ? '<span class="spot-tag-text">' + badgeText + '</span>' : '') +
     '</span>';
    btn.onclick = () => {
     const res = inspectSpot(session, p.spotId);
     session = res.session;
     persistSession();
     feedbackText = ''; feedbackState = '';
     sfx?.('load');
     render();
    };
    room.append(btn);
   }
   stage.append(room);

   if(feedbackText){
    const fb = document.createElement('p');
    fb.className = 'proto-feedback ' + (feedbackState || '');
    fb.setAttribute('role', 'status');
    fb.textContent = feedbackText;
    stage.append(fb);
   }

   const actions = document.createElement('div');
   actions.className = 'proto-actions';
   const confirmBtn = document.createElement('button');
   confirmBtn.type = 'button';
   confirmBtn.className = 'action primary';
   confirmBtn.disabled = !session.heldSpotId;
   confirmBtn.textContent = scaffoldOn ? 'Give to Tangtang · 交给糖糖' : 'Give to Tangtang';
   confirmBtn.onclick = () => {
    const res = submitHeld(session, sceneConfig, questData);
    session = res.session;
    persistSession();
    if(res.ok){
     global.GameAudio?.stop?.('search_round_done');
     global.PhraseAudio?.stop?.('search_round_done');
     sfx?.('deliver');
     feedbackState = 'ok';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     results.push(session.firstAttempt);
     onRoundDone?.({roundId: session.roundId, evaluation: session.firstAttempt, session: snapshotSession(session)});
     roundIndex++;
     if(roundIndex < total){
      session = roundAt(roundIndex);
     } else {
      onAllDone?.({results});
     }
     render();
    } else {
     sfx?.('mismatch');
     const nextMisses = (session.misses || 0) + 1;
     const nextHint = Math.min(2, Math.max(session.hintLevel || 0, nextMisses));
     session = {
      ...session,
      misses: nextMisses,
      hintLevel: nextHint,
      clueRevealed: session.clueRevealed || nextHint >= 1,
      answerShown: session.answerShown || nextHint >= 2
     };
     persistSession();
     feedbackState = 'retry';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     render();
    }
   };
   actions.append(confirmBtn);
   stage.append(actions);
  }

  render();
  return stage;
 }

 const api = {
  PREPOSITIONS,
  STATES,
  ROOMS,
  ACTIONS,
  TIMES,
  PLACES,
  TRAITS,
  GUESTS,
  DEFAULT_PROTOTYPE_SCENE,
  prepositionMeta,
  stateMeta,
  roomMeta,
  roomBackdropSvg,
  actionMeta,
  timeMeta,
  placeMeta,
  traitMeta,
  guestMeta,
  formatClueEn,
  formatClueZh,
  formatKeywordTip,
  formatClueHighlightedHtml,
  spotVisualIcon,
  createSession,
  createVariantSession,
  validateRound,
  auditSceneQuest,
  snapshotSession,
  freezeSearchAudio,
  inspectSpot,
  evaluateSearchTrial,
  submitHeld,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.SceneSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
