'use strict';
(function(global){
 // Phase 3 · P31: Near/Far & Singular/Plural Sorting Desk + Stamp Sketchbook engine.
 // Supports Pointer Events (OPPO Pencil pressure + finger touch + mouse) with zero-penalty
 // click fallbacks, strict listenOnly audio-evidence binding, and anti-leak contrast validation.

 const DEMONSTRATIVES = {
  this: {id: 'this', en: 'this', zh: '近处这个', zone: 'near', number: 'singular'},
  that: {id: 'that', en: 'that', zh: '远处那个', zone: 'far', number: 'singular'},
  these: {id: 'these', en: 'these', zh: '近处这些', zone: 'near', number: 'plural'},
  those: {id: 'those', en: 'those', zh: '远处那些', zone: 'far', number: 'plural'}
 };

 const ZONES = {
  near: {id: 'near', en: 'here', label: 'Near desk · here', zh: '近处桌面 (here)'},
  far: {id: 'far', en: 'there', label: 'Far shelf · there', zh: '远处架子 (there)'}
 };

 const INSTRUCTIONS = {
  pick_up: {id: 'pick_up', en: 'pick up', zh: '拿起', word: 'pick up'},
  put: {id: 'put', en: 'put', zh: '放好', word: 'put'},
  open: {id: 'open', en: 'open', zh: '打开', word: 'open'},
  close: {id: 'close', en: 'close', zh: '合上', word: 'close'},
  point: {id: 'point', en: 'point to', zh: '指出', word: 'point'},
  show: {id: 'show', en: 'show', zh: '展示', word: 'show'},
  choose: {id: 'choose', en: 'choose', zh: '选择', word: 'choose'},
  tick: {id: 'tick', en: 'tick', zh: '打勾 ✓', word: 'tick'},
  cross: {id: 'cross', en: 'cross', zh: '画叉 ✕', word: 'cross'},
  line: {id: 'line', en: 'draw a line', zh: '连线', word: 'line'},
  colour: {id: 'colour', en: 'colour', zh: '涂色', word: 'colour'},
  draw: {id: 'draw', en: 'draw', zh: '画一画', word: 'draw'},
  write: {id: 'write', en: 'write', zh: '写一写', word: 'write'},
  count: {id: 'count', en: 'count', zh: '数一数', word: 'count'},
  add: {id: 'add', en: 'add', zh: '再添上', word: 'add'},
  how_many: {id: 'how_many', en: 'how many', zh: '有多少个', word: 'how many'},
  can_check: {id: 'can_check', en: 'can / can\'t', zh: '能 / 不能', word: 'can'},
  spell: {id: 'spell', en: 'spell', zh: '拼出单词', word: 'spell'},
  alphabet: {id: 'alphabet', en: 'alphabet', zh: '补全字母表', word: 'alphabet'}
 };

 const ACCENT_ALIASES = {
  rubber: {'en-GB': 'rubber', 'en-US': 'eraser'},
  eraser: {'en-GB': 'rubber', 'en-US': 'eraser'},
  colour: {'en-GB': 'colour', 'en-US': 'color'},
  grey: {'en-GB': 'grey', 'en-US': 'gray'},
  lorry: {'en-GB': 'lorry', 'en-US': 'truck'},
  shop: {'en-GB': 'shop', 'en-US': 'store'}
 };

 const STROKE_COLORS = {
  red: {id: 'red', hex: '#cf4c3a', en: 'red', zh: '红色'},
  blue: {id: 'blue', hex: '#2f6ea8', en: 'blue', zh: '蓝色'},
  green: {id: 'green', hex: '#388a5b', en: 'green', zh: '绿色'},
  yellow: {id: 'yellow', hex: '#d89b24', en: 'yellow', zh: '黄色'},
  purple: {id: 'purple', hex: '#7c53a8', en: 'purple', zh: '紫色'},
  orange: {id: 'orange', hex: '#d9762b', en: 'orange', zh: '橙色'},
  brown: {id: 'brown', hex: '#7e5230', en: 'brown', zh: '棕色'},
  black: {id: 'black', hex: '#26342e', en: 'black', zh: '黑色'}
 };

 const NUMBER_WORDS = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight'};

 const DEFAULT_PROTOTYPE_DESK = {
  id: 'near-far-desk-proto',
  title: 'Tangtang\'s Sorting Desk & Stamp Sketchbook',
  zhTitle: '糖糖的近远整理台与邮戳画板（P31 原型）',
  rounds: [
   {
    id: 'desk-demo-1',
    taskKind: 'demonstrative_sort',
    instruction: 'pick_up',
    demonstrative: 'those',
    targetSpotId: 'far-plural',
    promptEn: 'Pick up those books there!',
    promptZh: '请拿起远处架子上的那些书！',
    keywordTip: 'those = 远处那些 · there = 那里 · books = 书（复数）',
    targetWords: ['those', 'there', 'pick up', 'book'],
    spots: [
     {id: 'near-single', zone: 'near', count: 1, item: 'book', art: 'assets/art/blue-book.webp'},
     {id: 'far-single', zone: 'far', count: 1, item: 'book', art: 'assets/art/blue-book.webp'},
     {id: 'near-plural', zone: 'near', count: 2, item: 'book', art: 'assets/art/blue-book.webp'},
     {id: 'far-plural', zone: 'far', count: 2, item: 'book', art: 'assets/art/blue-book.webp'}
    ]
   },
   {
    id: 'desk-demo-2',
    taskKind: 'demonstrative_sort',
    instruction: 'open',
    demonstrative: 'this',
    targetSpotId: 'near-single-bag',
    promptEn: 'Open this bag here!',
    promptZh: '请打开近处桌面上的这个书包！',
    keywordTip: 'open = 打开 · this = 近处这个 · here = 这里',
    targetWords: ['open', 'this', 'here', 'bag'],
    spots: [
     {id: 'near-single-bag', zone: 'near', count: 1, item: 'bag', state: 'closed', art: 'assets/art/red-bag.webp'},
     {id: 'far-single-bag', zone: 'far', count: 1, item: 'bag', state: 'closed', art: 'assets/art/red-bag.webp'},
     {id: 'near-plural-bag', zone: 'near', count: 2, item: 'bag', state: 'closed', art: 'assets/art/red-bag.webp'},
     {id: 'far-plural-bag', zone: 'far', count: 2, item: 'bag', state: 'closed', art: 'assets/art/red-bag.webp'}
    ]
   },
   {
    id: 'desk-sketch-tick',
    taskKind: 'sketch_mark',
    instruction: 'tick',
    markType: 'tick',
    targetRegionId: 'r-blue-ruler',
    promptEn: 'Tick the blue ruler on the paper!',
    promptZh: '在纸上给蓝色尺子打个勾 ✓！',
    keywordTip: 'tick = 打勾 ✓ · blue = 蓝色 · ruler = 尺子',
    targetWords: ['tick', 'blue', 'ruler', 'paper'],
    regions: [
     {id: 'r-blue-ruler', item: 'ruler', color: 'blue', label: 'blue ruler', art: 'assets/art/blue-ruler.webp', x: 10, y: 12, w: 36, h: 36},
     {id: 'r-green-ruler', item: 'ruler', color: 'green', label: 'green ruler', art: 'assets/art/green-ruler.webp', x: 54, y: 12, w: 36, h: 36},
     {id: 'r-blue-book', item: 'book', color: 'blue', label: 'blue book', art: 'assets/art/blue-book.webp', x: 10, y: 54, w: 36, h: 36},
     {id: 'r-green-book', item: 'book', color: 'green', label: 'green book', art: 'assets/art/green-book.webp', x: 54, y: 54, w: 36, h: 36}
    ]
   },
   {
    id: 'desk-sketch-line',
    taskKind: 'sketch_mark',
    instruction: 'line',
    fromId: 'from-red-hat',
    toId: 'to-duck',
    promptEn: 'Draw a line from the red hat to the duck!',
    promptZh: '画一条线，把红帽子连到小鸭子！',
    keywordTip: 'draw = 画 · line = 线条 · red hat = 红帽子 · duck = 鸭子',
    targetWords: ['draw', 'line', 'hat', 'duck'],
    regions: [
     {id: 'from-red-hat', side: 'left', item: 'hat', color: 'red', label: 'red hat', art: 'assets/art/red-hat.webp', x: 8, y: 12, w: 30, h: 34},
     {id: 'from-blue-hat', side: 'left', item: 'hat', color: 'blue', label: 'blue hat', art: 'assets/art/blue-hat.webp', x: 8, y: 54, w: 30, h: 34},
     {id: 'to-duck', side: 'right', item: 'duck', label: 'duck', art: 'assets/art/duck.webp', x: 62, y: 12, w: 30, h: 34},
     {id: 'to-bear', side: 'right', item: 'bear', label: 'bear', art: 'assets/art/bear.webp', x: 62, y: 54, w: 30, h: 34}
    ]
   },
   {
    id: 'desk-sketch-colour',
    taskKind: 'sketch_mark',
    instruction: 'colour',
    targetRegionId: 'c-clock',
    targetColor: 'yellow',
    colors: ['red', 'blue', 'yellow', 'green'],
    promptEn: 'Colour the clock yellow!',
    promptZh: '用黄色蜡笔给小闹钟涂上颜色！',
    keywordTip: 'colour = 涂色 · clock = 闹钟 · yellow = 黄色',
    targetWords: ['colour', 'clock', 'yellow'],
    regions: [
     {id: 'c-clock', item: 'clock', label: 'clock', art: 'assets/art/clock.webp', x: 10, y: 20, w: 36, h: 60},
     {id: 'c-lamp', item: 'lamp', label: 'lamp', art: 'assets/art/lamp.webp', x: 54, y: 20, w: 36, h: 60}
    ]
   },
   {
    id: 'desk-count-add',
    taskKind: 'count_add',
    instruction: 'add',
    item: 'apple',
    art: 'assets/art/one-apple.webp',
    initialCount: 2,
    addCount: 2,
    targetCount: 4,
    maxCount: 6,
    numberChoices: [2, 3, 4, 5],
    promptEn: 'Add two apples here! How many apples can you count?',
    promptZh: '再添上两个苹果！数一数现在一共有几个？',
    keywordTip: 'add = 添上 · how many = 有多少 · count = 数一数 · four = 4',
    targetWords: ['add', 'how many', 'count', 'can', 'four', 'apple']
   },
   {
    id: 'desk-can-check',
    taskKind: 'count_add',
    instruction: 'can_check',
    subject: 'duck',
    subjectArt: 'assets/art/duck.webp',
    action: 'swim',
    expectedAnswer: 'yes',
    promptEn: 'Can a duck swim? Choose yes or no!',
    promptZh: '小鸭子会游泳吗？选一选 Yes 或 No！',
    keywordTip: 'can = 会/能 · duck = 鸭子 · swim = 游泳 · yes = 会',
    targetWords: ['can', 'choose', 'yes', 'no', 'duck', 'swim']
   },
   {
    id: 'desk-spell-1',
    taskKind: 'spell_tiles',
    instruction: 'spell',
    item: 'book',
    art: 'assets/art/blue-book.webp',
    targetWord: 'book',
    tiles: ['b', 'o', 'o', 'k', 'p', 'a'],
    promptEn: 'Spell the word: book!',
    promptZh: '按顺序点选字母邮戳，拼出单词 book！',
    keywordTip: 'spell = 拼写 · word = 单词 · alphabet = 字母表',
    targetWords: ['spell', 'word', 'alphabet', 'write', 'book']
   }
  ]
 };

 function displayWordForAccent(word, accent){
  const key = String(word || '').toLowerCase().trim();
  const entry = ACCENT_ALIASES[key];
  if(!entry) return word;
  const resolved = accent || global.GameAudio?.accent?.() || 'en-GB';
  return entry[resolved] || entry['en-GB'] || word;
 }

 function demonstrativeFor(zone, count){
  const isNear = zone === 'near';
  const isPlural = Number(count) > 1;
  if(isNear && !isPlural) return 'this';
  if(!isNear && !isPlural) return 'that';
  if(isNear && isPlural) return 'these';
  return 'those';
 }

 function strokeWidthForPointer(pointerType, pressure, baseWidth = 6){
  const base = Math.max(2, Number(baseWidth) || 6);
  const p = Number.isFinite(Number(pressure)) ? Math.max(0, Math.min(1, Number(pressure))) : 0.5;
  if(pointerType === 'pen'){
   const eff = p > 0 ? p : 0.45;
   return Number(Math.max(2, Math.min(18, base * (0.45 + eff * 1.15))).toFixed(2));
  }
  if(pointerType === 'touch'){
   return Number(Math.max(4, Math.min(20, base * (0.95 + p * 0.4))).toFixed(2));
  }
  return Number(Math.max(2.5, Math.min(16, base)).toFixed(2));
 }

 function hitRegionForPoint(xPct, yPct, regions, pad = 2){
  for(const r of regions || []){
   if(xPct >= r.x - pad && xPct <= r.x + r.w + pad && yPct >= r.y - pad && yPct <= r.y + r.h + pad){
    return r;
   }
  }
  return null;
 }

 function strokeLength(points){
  if(!Array.isArray(points) || points.length < 2) return 0;
  let total = 0;
  for(let i = 1; i < points.length; i++){
   const dx = (points[i].x || 0) - (points[i - 1].x || 0);
   const dy = (points[i].y || 0) - (points[i - 1].y || 0);
   total += Math.hypot(dx, dy);
  }
  return total;
 }

 function formatPromptEn(round, questData, accent){
  if(!round) return '';
  const resolved = accent || global.GameAudio?.accent?.() || 'en-GB';
  if(round.promptEn){
   if(resolved === 'en-US'){
    return round.promptEn
     .replace(/\brubber\b/gi, m => m[0] === 'R' ? 'Eraser' : 'eraser')
     .replace(/\bcolour\b/gi, m => m[0] === 'C' ? 'Color' : 'color');
   }
   return round.promptEn;
  }
  if(round.taskKind === 'demonstrative_sort'){
   const target = (round.spots || []).find(s => s.id === round.targetSpotId);
   if(!target) return '';
   const demo = round.demonstrative || demonstrativeFor(target.zone, target.count);
   const zoneWord = target.zone === 'far' ? 'there' : 'here';
   const meta = questData?.items?.[target.item];
   const baseItem = displayWordForAccent(meta?.name || target.item || 'thing', resolved).toLowerCase();
   const noun = Number(target.count) > 1 ? (meta?.plural || baseItem + 's').toLowerCase() : baseItem;
   const verb = INSTRUCTIONS[round.instruction]?.en || 'pick up';
   const capVerb = verb[0].toUpperCase() + verb.slice(1);
   if(round.instruction === 'put' && round.targetZone){
    const dest = round.targetZone === 'far' ? 'there' : 'here';
    return capVerb + ' ' + demo + ' ' + noun + ' ' + dest + '!';
   }
   return capVerb + ' ' + demo + ' ' + noun + ' ' + zoneWord + '!';
  }
  if(round.taskKind === 'count_add'){
   if(round.instruction === 'can_check'){
    return 'Can a ' + (round.subject || 'duck') + ' ' + (round.action || 'swim') + '?';
   }
   const item = displayWordForAccent(round.item || 'item', resolved);
   if(round.instruction === 'add' && round.addCount){
    return 'Add ' + (NUMBER_WORDS[round.addCount] || round.addCount) + ' ' + item + 's here! How many now?';
   }
   return 'How many ' + item + 's can you count?';
  }
  if(round.taskKind === 'spell_tiles'){
   return 'Spell the word: ' + displayWordForAccent(round.targetWord || '', resolved) + '!';
  }
  return 'Follow the studio instruction!';
 }

 function formatPromptZh(round){
  if(!round) return '';
  if(round.promptZh) return round.promptZh;
  if(round.taskKind === 'demonstrative_sort') return '听一听近处/远处与单数/复数，帮糖糖整理桌面吧！';
  if(round.taskKind === 'sketch_mark') return '用画笔或手指在邮戳画板上完成指令！';
  if(round.taskKind === 'count_add') return '数一数或判断能不能做到，选出对应邮戳！';
  if(round.taskKind === 'spell_tiles') return '按顺序点选字母块，拼出邮戳单词！';
  return '听一听英文指令，完成画室任务！';
 }

 function formatKeywordTip(round, accent){
  if(!round) return '';
  if(round.keywordTip){
   const resolved = accent || global.GameAudio?.accent?.() || 'en-GB';
   if(resolved === 'en-US'){
    return round.keywordTip.replace(/\brubber\b/gi, 'eraser').replace(/\bcolour\b/gi, 'color');
   }
   return round.keywordTip;
  }
  const inst = INSTRUCTIONS[round.instruction];
  const parts = [];
  if(inst) parts.push(inst.en + ' = ' + inst.zh);
  if(round.demonstrative && DEMONSTRATIVES[round.demonstrative]){
   const d = DEMONSTRATIVES[round.demonstrative];
   parts.push(d.en + ' = ' + d.zh);
  }
  return parts.join(' · ') || '听关键动词与物品词，慢慢选就好。';
 }

 function formatPromptHighlightedHtml(round, questData, accent){
  const raw = formatPromptEn(round, questData, accent);
  const kws = Array.isArray(round?.targetWords) ? round.targetWords.slice(0, 4) : [];
  let html = raw;
  for(const kw of kws){
   const shown = displayWordForAccent(kw, accent);
   if(!shown) continue;
   const escaped = String(shown).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   html = html.replace(new RegExp('\\b(' + escaped + 's?)\\b', 'i'), '<mark class="clue-kw">$1</mark>');
  }
  return html;
 }

 function validateRound(round, deskConfig, questData){
  const errors = [];
  if(!round || !round.id) return {valid: false, roundId: round?.id || 'unknown', hasContrasts: false, hasRepeatedFeatureLeak: false, errors: ['missing_round']};
  const kind = round.taskKind;
  let hasContrasts = false;
  let hasRepeatedFeatureLeak = false;

  if(kind === 'demonstrative_sort'){
   const spots = Array.isArray(round.spots) ? round.spots : [];
   if(spots.length < 2) errors.push('too_few_spots');
   const target = spots.find(s => s.id === round.targetSpotId);
   if(!target) errors.push('missing_target_spot:' + round.targetSpotId);
   const seenIds = new Set();
   for(const s of spots){
    if(seenIds.has(s.id)) errors.push('duplicate_spot:' + s.id);
    seenIds.add(s.id);
    if(!['near', 'far'].includes(s.zone)) errors.push('invalid_zone:' + s.id);
    if(!Number.isInteger(s.count) || s.count < 1) errors.push('invalid_count:' + s.id);
   }
   if(target){
    const targetPlural = target.count > 1;
    const hasZoneContrast = spots.some(s => s.id !== target.id && s.zone !== target.zone && (s.count > 1) === targetPlural && s.item === target.item);
    const hasNumberContrast = spots.some(s => s.id !== target.id && s.zone === target.zone && (s.count > 1) !== targetPlural && s.item === target.item);
    const hasItemContrast = spots.some(s => s.id !== target.id && s.item !== target.item && s.zone === target.zone);
    hasContrasts = (hasZoneContrast && hasNumberContrast) || (hasZoneContrast && hasItemContrast) || (hasNumberContrast && hasItemContrast) || (spots.length === 2 && (hasZoneContrast || hasNumberContrast || hasItemContrast));
    if(!hasContrasts) errors.push('incomplete_demonstrative_contrasts');

    // Anti-leak check: never let target be the unique max-frequency combo of (zone, plurality)
    const countFreq = fn => {
     const m = {};
     for(const s of spots){ const k = fn(s); m[k] = (m[k] || 0) + 1; }
     return m;
    };
    const fZ = countFreq(s => s.zone);
    const fN = countFreq(s => s.count > 1 ? 'plural' : 'singular');
    const maxZ = Math.max(0, ...Object.values(fZ));
    const maxN = Math.max(0, ...Object.values(fN));
    if(maxZ > 1 && maxN > 1){
     const winners = spots.filter(s => fZ[s.zone] === maxZ && fN[s.count > 1 ? 'plural' : 'singular'] === maxN);
     if(winners.length === 1 && winners[0].id === target.id){
      hasRepeatedFeatureLeak = true;
      errors.push('repeated_feature_leak');
     }
    }
   }
  } else if(kind === 'sketch_mark'){
   const regions = Array.isArray(round.regions) ? round.regions : [];
   if(round.instruction === 'line'){
    const fromR = regions.find(r => r.id === round.fromId);
    const toR = regions.find(r => r.id === round.toId);
    if(!fromR || !toR) errors.push('missing_line_endpoints');
    const leftCount = regions.filter(r => r.side === 'left' || r.x < 45).length;
    const rightCount = regions.filter(r => r.side === 'right' || r.x >= 45).length;
    hasContrasts = leftCount >= 2 && rightCount >= 2;
    if(!hasContrasts) errors.push('incomplete_line_contrasts');
   } else if(round.instruction === 'colour'){
    const target = regions.find(r => r.id === round.targetRegionId);
    const colors = Array.isArray(round.colors) ? round.colors : [];
    if(!target) errors.push('missing_target_region');
    if(!round.targetColor || !colors.includes(round.targetColor)) errors.push('missing_target_color');
    hasContrasts = regions.length >= 2 && colors.length >= 2;
    if(!hasContrasts) errors.push('incomplete_colour_contrasts');
   } else if(round.instruction === 'draw' || round.instruction === 'write'){
    const target = round.targetRegionId ? regions.find(r => r.id === round.targetRegionId) : null;
    if(round.targetRegionId && !target) errors.push('missing_target_region');
    hasContrasts = regions.length >= 1 || Boolean(round.freeCanvas);
    if(!hasContrasts) errors.push('missing_draw_canvas');
   } else {
    // tick / cross
    const target = regions.find(r => r.id === round.targetRegionId);
    if(!target) errors.push('missing_target_region');
    hasContrasts = regions.length >= 2;
    if(!hasContrasts) errors.push('too_few_sketch_regions');
   }
  } else if(kind === 'count_add'){
   if(round.instruction === 'can_check'){
    if(!['yes', 'no'].includes(round.expectedAnswer)) errors.push('invalid_can_expected_answer');
    hasContrasts = true;
   } else {
    const choices = Array.isArray(round.numberChoices) ? round.numberChoices : [];
    if(!Number.isInteger(round.targetCount) || round.targetCount < 1) errors.push('invalid_target_count');
    if(!choices.includes(round.targetCount) || choices.length < 2) errors.push('invalid_number_choices');
    hasContrasts = choices.length >= 2;
   }
  } else if(kind === 'spell_tiles'){
   const word = String(round.targetWord || '').toLowerCase().trim();
   const tiles = (round.tiles || []).map(t => String(t).toLowerCase());
   if(!word) errors.push('missing_target_word');
   const pool = [...tiles];
   for(const ch of word){
    const idx = pool.indexOf(ch);
    if(idx < 0) errors.push('missing_spell_tile:' + ch);
    else pool.splice(idx, 1);
   }
   hasContrasts = tiles.length >= word.length;
  } else {
   errors.push('unknown_task_kind:' + kind);
  }

  return {
   valid: errors.length === 0,
   roundId: round.id,
   taskKind: kind,
   hasContrasts,
   hasRepeatedFeatureLeak,
   promptEn: formatPromptEn(round, questData),
   errors
  };
 }

 function auditDeskQuest(quest, questData){
  const rounds = Array.isArray(quest?.rounds) ? quest.rounds : [];
  const reports = rounds.map(r => validateRound(r, quest, questData));
  const errors = reports.flatMap(r => r.errors.map(e => r.roundId + ':' + e));
  return {
   ok: errors.length === 0 && rounds.length > 0,
   validCount: reports.filter(r => r.valid).length,
   totalCount: rounds.length,
   rounds: reports,
   errors
  };
 }

 function createSession(deskConfig = DEFAULT_PROTOTYPE_DESK, roundIndex = 0, savedRound = null, options = {}){
  const rounds = deskConfig?.rounds || DEFAULT_PROTOTYPE_DESK.rounds;
  const idx = Math.max(0, Math.min(Number(roundIndex) || 0, Math.max(0, rounds.length - 1)));
  const round = rounds[idx];
  const saved = savedRound && typeof savedRound === 'object' ? savedRound : null;
  const validation = validateRound(round, deskConfig, options.questData);

  const restoredStatus = saved?.audioStatus === 'playing'
   ? (saved?.heard ? 'completed' : 'idle')
   : (saved?.audioStatus || 'idle');

  const initialCount = round.taskKind === 'count_add' && round.instruction !== 'can_check'
   ? Math.max(0, Number(round.initialCount ?? round.targetCount ?? 0))
   : 0;

  return {
   deskId: deskConfig?.id || 'near-far-desk',
   roundId: round.id,
   roundIndex: idx,
   round,
   taskKind: round.taskKind,
   instruction: round.instruction,
   voiceKey: round.voiceKey || null,
   hasContrasts: validation.hasContrasts,
   // Demonstrative sorting state
   selectedSpotId: null,
   openedSpotIds: [],
   closedSpotIds: [],
   placedZone: null,
   // Sketchbook state (Pointer Events + click fallback)
   selectedColor: round.colors?.[0] || 'blue',
   activeMarkTool: round.markType || (round.instruction === 'cross' ? 'cross' : 'tick'),
   markedRegions: {},
   strokes: [],
   lineStartId: null,
   lineEndId: null,
   lastInputType: null,
   lastPressure: null,
   // Count & Add / Can-Can't state
   deskCount: initialCount,
   countedClicks: 0,
   selectedNumber: null,
   selectedCanAnswer: null,
   // Spell tiles state
   placedTileIndices: [],
   // Common audio & evidence state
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

 function snapshotSession(session){
  if(!session) return null;
  return {
   roundId: session.roundId,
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

 function freezeDeskAudio(session, now = new Date().toISOString()){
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

 // ---- Demonstrative sorting actions ----
 function selectSpot(session, spotId){
  if(!session || session.completed || session.taskKind !== 'demonstrative_sort') return session;
  const spot = (session.round.spots || []).find(s => s.id === spotId);
  if(!spot) return session;
  const base = freezeDeskAudio(session);
  let openedSpotIds = [...(base.openedSpotIds || [])];
  let closedSpotIds = [...(base.closedSpotIds || [])];
  if(base.instruction === 'open'){
   if(!openedSpotIds.includes(spotId)) openedSpotIds = [spotId];
   closedSpotIds = closedSpotIds.filter(id => id !== spotId);
  } else if(base.instruction === 'close'){
   if(!closedSpotIds.includes(spotId)) closedSpotIds = [spotId];
   openedSpotIds = openedSpotIds.filter(id => id !== spotId);
  }
  return {...base, selectedSpotId: spotId, openedSpotIds, closedSpotIds};
 }

 function setDestinationZone(session, zone){
  if(!session || session.completed || !['near', 'far'].includes(zone)) return session;
  return {...freezeDeskAudio(session), placedZone: zone};
 }

 // ---- Sketchbook actions (Pointer Events + click fallbacks) ----
 function selectColor(session, colorId){
  if(!session || session.completed || !STROKE_COLORS[colorId]) return session;
  return {...session, selectedColor: colorId};
 }

 function selectMarkTool(session, markType){
  if(!session || session.completed || !['tick', 'cross'].includes(markType)) return session;
  return {...session, activeMarkTool: markType};
 }

 function applySketchMark(session, {regionId, markType, color, stroke, pointerType, pressure} = {}){
  if(!session || session.completed || session.taskKind !== 'sketch_mark') return session;
  const base = freezeDeskAudio(session);
  const nextStrokes = stroke ? [...base.strokes, stroke] : [...base.strokes];
  const nextMarks = {...base.markedRegions};
  if(regionId){
   const tool = markType || (base.instruction === 'colour' ? 'colour' : (base.instruction === 'draw' || base.instruction === 'write' ? base.instruction : base.activeMarkTool));
   nextMarks[regionId] = {
    type: tool,
    color: color || base.selectedColor || 'blue'
   };
  }
  return {
   ...base,
   markedRegions: nextMarks,
   strokes: nextStrokes,
   lastInputType: pointerType || base.lastInputType,
   lastPressure: Number.isFinite(Number(pressure)) ? Number(pressure) : base.lastPressure
  };
 }

 function connectLine(session, fromId, toId, stroke = null, pointerType = null, pressure = null){
  if(!session || session.completed || session.taskKind !== 'sketch_mark') return session;
  const base = freezeDeskAudio(session);
  return {
   ...base,
   lineStartId: fromId || base.lineStartId,
   lineEndId: toId || null,
   strokes: stroke ? [...base.strokes, stroke] : [...base.strokes],
   lastInputType: pointerType || base.lastInputType,
   lastPressure: Number.isFinite(Number(pressure)) ? Number(pressure) : base.lastPressure
  };
 }

 function undoSketch(session){
  if(!session || session.completed || session.taskKind !== 'sketch_mark') return session;
  const strokes = session.strokes.slice(0, -1);
  if(session.instruction === 'line'){
   return {...session, strokes, lineStartId: null, lineEndId: null};
  }
  const keys = Object.keys(session.markedRegions || {});
  const nextMarks = {...session.markedRegions};
  if(keys.length) delete nextMarks[keys[keys.length - 1]];
  return {...session, strokes, markedRegions: nextMarks};
 }

 function clearSketch(session){
  if(!session || session.completed || session.taskKind !== 'sketch_mark') return session;
  return {...session, strokes: [], markedRegions: {}, lineStartId: null, lineEndId: null};
 }

 // ---- Count & Add / Can-Can't actions ----
 function addCounterItem(session){
  if(!session || session.completed || session.taskKind !== 'count_add') return session;
  const max = Number(session.round.maxCount) || 8;
  if(session.deskCount >= max) return session;
  return {...freezeDeskAudio(session), deskCount: session.deskCount + 1};
 }

 function removeCounterItem(session){
  if(!session || session.completed || session.taskKind !== 'count_add') return session;
  const min = Number(session.round.initialCount) || 0;
  if(session.deskCount <= min) return session;
  return {...freezeDeskAudio(session), deskCount: session.deskCount - 1};
 }

 function selectNumber(session, num){
  if(!session || session.completed || session.taskKind !== 'count_add') return session;
  return {...freezeDeskAudio(session), selectedNumber: Number(num)};
 }

 function selectCanAnswer(session, answer){
  if(!session || session.completed || !['yes', 'no'].includes(answer)) return session;
  return {...freezeDeskAudio(session), selectedCanAnswer: answer};
 }

 // ---- Spell tiles actions ----
 function placeTile(session, tileIndex){
  if(!session || session.completed || session.taskKind !== 'spell_tiles') return session;
  const targetLen = String(session.round.targetWord || '').length;
  if(session.placedTileIndices.includes(tileIndex) || session.placedTileIndices.length >= targetLen) return session;
  return {...freezeDeskAudio(session), placedTileIndices: [...session.placedTileIndices, tileIndex]};
 }

 function removeSlotTile(session, slotIndex){
  if(!session || session.completed || session.taskKind !== 'spell_tiles') return session;
  const next = [...session.placedTileIndices];
  if(slotIndex < 0 || slotIndex >= next.length) return session;
  next.splice(slotIndex, 1);
  return {...session, placedTileIndices: next};
 }

 function clearSpellSlots(session){
  if(!session || session.completed || session.taskKind !== 'spell_tiles') return session;
  return {...session, placedTileIndices: []};
 }

 function currentSpelledWord(session){
  const tiles = session?.round?.tiles || [];
  return (session?.placedTileIndices || []).map(i => String(tiles[i] || '')).join('').toLowerCase();
 }

 function isReadyToSubmit(session){
  if(!session || session.completed) return false;
  if(session.taskKind === 'demonstrative_sort'){
   if(session.instruction === 'put' && session.round.targetZone){
    return Boolean(session.selectedSpotId && session.placedZone);
   }
   return Boolean(session.selectedSpotId);
  }
  if(session.taskKind === 'sketch_mark'){
   if(session.instruction === 'line') return Boolean(session.lineStartId && session.lineEndId);
   if(session.instruction === 'draw' || session.instruction === 'write'){
    return session.strokes.length > 0 || Object.keys(session.markedRegions || {}).length > 0;
   }
   return Object.keys(session.markedRegions || {}).length > 0;
  }
  if(session.taskKind === 'count_add'){
   if(session.instruction === 'can_check') return Boolean(session.selectedCanAnswer);
   return session.selectedNumber !== null;
  }
  if(session.taskKind === 'spell_tiles'){
   return currentSpelledWord(session).length === String(session.round.targetWord || '').length;
  }
  return false;
 }

 function collectWordAttribution(round, exact, errorType, session){
  const contrasted = [];
  const exposure = [];
  const addC = (w, part, ok) => { if(w) contrasted.push({word: String(w).toLowerCase(), part, correct: Boolean(ok), tested: true}); };
  const addE = (w, part) => { if(w) exposure.push({word: String(w).toLowerCase(), part, correct: Boolean(exact), tested: false}); };

  if(round.taskKind === 'demonstrative_sort'){
   const target = (round.spots || []).find(s => s.id === round.targetSpotId);
   const selected = (round.spots || []).find(s => s.id === session?.selectedSpotId);
   const demo = round.demonstrative || (target ? demonstrativeFor(target.zone, target.count) : null);
   const zoneWord = target?.zone === 'far' ? 'there' : 'here';
   const zoneOk = Boolean(target && selected && selected.zone === target.zone);
   const numOk = Boolean(target && selected && (selected.count > 1) === (target.count > 1));
   if(demo) addC(demo, 'demonstrative', zoneOk && numOk);
   addC(zoneWord, 'zone', zoneOk);
   const instWord = INSTRUCTIONS[round.instruction]?.word;
   if(instWord) addC(instWord, 'instruction', exact);
   if(target?.item){
    const distinctItems = new Set((round.spots || []).map(s => s.item));
    if(distinctItems.size > 1) addC(target.item, 'item', selected?.item === target.item);
    else addE(target.item, 'item');
   }
  } else if(round.taskKind === 'sketch_mark'){
   const instWord = INSTRUCTIONS[round.instruction]?.word;
   if(instWord) addC(instWord, 'instruction', exact);
   if(round.instruction === 'colour'){
    const mark = session?.markedRegions?.[round.targetRegionId];
    addC(round.targetColor, 'color', mark?.color === round.targetColor || session?.selectedColor === round.targetColor);
    const targetR = (round.regions || []).find(r => r.id === round.targetRegionId);
    if(targetR?.item) addC(targetR.item, 'item', Boolean(mark));
   } else if(round.instruction === 'line'){
    const fromR = (round.regions || []).find(r => r.id === round.fromId);
    const toR = (round.regions || []).find(r => r.id === round.toId);
    if(fromR?.item) addC(fromR.item, 'item', exact);
    if(toR?.item) addC(toR.item, 'item', exact);
    addC('draw', 'instruction', exact);
   } else {
    const targetR = (round.regions || []).find(r => r.id === round.targetRegionId);
    if(targetR?.color) addC(targetR.color, 'color', exact);
    if(targetR?.item) addC(targetR.item, 'item', exact);
   }
   for(const w of round.targetWords || []){
    if(!contrasted.some(c => c.word === w.toLowerCase())) addE(w, 'context');
   }
  } else if(round.taskKind === 'count_add'){
   if(round.instruction === 'can_check'){
    addC('can', 'instruction', exact);
    addC(round.expectedAnswer, 'answer', exact);
    if(round.subject) addE(round.subject, 'subject');
    if(round.action) addC(round.action, 'action', exact);
   } else {
    addC('how many', 'instruction', exact);
    addC('count', 'instruction', exact);
    if(round.instruction === 'add') addC('add', 'instruction', exact);
    const numWord = NUMBER_WORDS[round.targetCount];
    if(numWord) addC(numWord, 'quantity', session?.selectedNumber === round.targetCount);
    if(round.item) addE(round.item, 'item');
   }
  } else if(round.taskKind === 'spell_tiles'){
   addC('spell', 'instruction', exact);
   addC('alphabet', 'instruction', exact);
   if(round.targetWord) addC(round.targetWord, 'word', exact);
  }
  return {contrasted, exposure};
 }

 function evaluateDeskTrial(trial){
  if(!trial?.round) return null;
  const exact = Boolean(trial.exact);
  const heard = Boolean(trial.heard);
  const playbackFailed = Boolean(trial.playbackFailed);
  const audioStatus = trial.audioStatus || (heard ? 'completed' : 'idle');
  const hasContrasts = trial.hasContrasts !== false;

  let eligible = true;
  let exclusionReason = null;
  if(playbackFailed){
   eligible = false;
   exclusionReason = audioStatus && audioStatus !== 'completed' ? audioStatus : 'playback_failed';
  } else if(audioStatus !== 'completed' || !heard){
   eligible = false;
   exclusionReason = audioStatus === 'idle' ? 'not_heard' : audioStatus;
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

  return {
   skill: 'listen',
   mode: 'near_far_desk',
   taskKind: trial.round.taskKind,
   instruction: trial.round.instruction,
   level,
   exact,
   errorType: trial.errorType || 'none',
   eligible,
   exclusionReason,
   heard,
   playbackFailed,
   audioStatus,
   audioSource: trial.audioSource || 'none',
   audioPlayId: trial.audioPlayId || null,
   hasContrasts,
   repeat: Boolean(trial.repeat),
   slowPlay: Boolean(trial.slowPlay),
   clueRevealed: Boolean(trial.clueRevealed),
   textRevealed: Boolean(trial.textRevealed),
   answerShown: Boolean(trial.answerShown),
   inputType: trial.inputType || null,
   word: (trial.round.targetWords || [])[0] || trial.round.instruction || '',
   targetWords: Array.isArray(trial.round.targetWords) ? [...trial.round.targetWords] : [],
   wordEvidence: trial.wordEvidence || {contrasted: [], exposure: []},
   time: trial.time || new Date().toISOString()
  };
 }

 function checkRoundOutcome(session, deskConfig, questData, accent){
  const round = session.round;
  let exact = false;
  let errorType = 'none';
  let zhFeedback = '太棒啦！糖糖盖好画室邮戳咯！';
  let enFeedback = 'Wonderful! Tangtang stamped your studio card!';

  if(round.taskKind === 'demonstrative_sort'){
   const target = (round.spots || []).find(s => s.id === round.targetSpotId);
   const selected = (round.spots || []).find(s => s.id === session.selectedSpotId);
   const zoneNeeded = round.instruction === 'put' ? round.targetZone : null;
   const spotMatch = Boolean(target && selected && selected.id === target.id);
   const destMatch = !zoneNeeded || session.placedZone === zoneNeeded;
   exact = spotMatch && destMatch;
   if(!exact && target && selected){
    const sameZone = selected.zone === target.zone;
    const samePlural = (selected.count > 1) === (target.count > 1);
    const demo = round.demonstrative || demonstrativeFor(target.zone, target.count);
    const demoMeta = DEMONSTRATIVES[demo];
    if(!spotMatch){
     if(sameZone && !samePlural){
      errorType = 'number';
      zhFeedback = '远近选对啦！再数一数单数还是复数：' + demoMeta.en + '（' + demoMeta.zh + '）哦！';
      enFeedback = 'Right distance! Check one or more: ' + demoMeta.en + '.';
     } else if(!sameZone && samePlural){
      errorType = 'distance';
      zhFeedback = '数量对啦！再看看近处桌面还是远处架子：' + demoMeta.en + '（' + demoMeta.zh + '）哦！';
      enFeedback = 'Right number! Check near here or far there: ' + demoMeta.en + '.';
     } else {
      errorType = 'both';
      zhFeedback = '差一点点，再听一次远近和数量线索试试吧！';
      enFeedback = 'Almost! Listen again for near/far and one/more.';
     }
    } else if(!destMatch){
     errorType = 'destination';
     zhFeedback = '物品选对啦，再看看要放到近处（here）还是远处（there）哦！';
     enFeedback = 'Right item! Check whether to put it here or there.';
    }
   }
  } else if(round.taskKind === 'sketch_mark'){
   if(round.instruction === 'line'){
    const a = session.lineStartId;
    const b = session.lineEndId;
    exact = (a === round.fromId && b === round.toId) || (a === round.toId && b === round.fromId);
    if(!exact){
     errorType = 'line_endpoint';
     zhFeedback = '线画得很稳！再听听起点和终点，点「清空」重新连一次吧！';
     enFeedback = 'Nice line! Listen again to the start and end, then try once more.';
    }
   } else if(round.instruction === 'colour'){
    const mark = session.markedRegions?.[round.targetRegionId];
    const anyMarkedIds = Object.keys(session.markedRegions || {});
    const rightRegion = Boolean(mark);
    const rightColor = mark?.color === round.targetColor;
    exact = rightRegion && rightColor;
    if(!exact){
     const colMeta = STROKE_COLORS[round.targetColor];
     if(rightRegion && !rightColor){
      errorType = 'color';
      zhFeedback = '图案选对啦！换一支 ' + (colMeta?.en || round.targetColor) + '（' + (colMeta?.zh || '') + '）蜡笔再涂一涂吧！';
      enFeedback = 'Right picture! Switch to the ' + (colMeta?.en || round.targetColor) + ' crayon.';
     } else if(anyMarkedIds.length && Object.values(session.markedRegions).some(m => m.color === round.targetColor)){
      errorType = 'region';
      zhFeedback = '颜色选对啦！再听听要给哪一个图案涂色哦！';
      enFeedback = 'Right colour! Listen again for which picture to colour.';
     } else {
      errorType = 'both';
      zhFeedback = '再听一次颜色和图案，选好蜡笔涂上去吧！';
      enFeedback = 'Listen again for the colour and picture!';
     }
    }
   } else if(round.instruction === 'draw' || round.instruction === 'write'){
    const hasDrawn = session.strokes.length > 0 || Object.keys(session.markedRegions || {}).length > 0;
    const targetHit = !round.targetRegionId || Boolean(session.markedRegions?.[round.targetRegionId]) || session.strokes.some(st => strokeLength(st.points) >= 8);
    exact = hasDrawn && targetHit;
    if(!exact){
     errorType = 'draw_region';
     zhFeedback = '在画板指定位置轻轻画一笔就可以盖邮戳啦！';
     enFeedback = 'Draw gently on the card to stamp it!';
    }
   } else {
    // tick / cross
    const expectedMark = round.markType || (round.instruction === 'cross' ? 'cross' : 'tick');
    const mark = session.markedRegions?.[round.targetRegionId];
    exact = Boolean(mark && mark.type === expectedMark);
    if(!exact){
     if(mark && mark.type !== expectedMark){
      errorType = 'mark_type';
      zhFeedback = '格子选对啦，再看看要打勾（tick ✓）还是画叉（cross ✕）哦！';
      enFeedback = 'Right picture! Check whether to tick or cross.';
     } else {
      errorType = 'region';
      zhFeedback = '差一点点，再听听要标记哪一张图，点击清空换一格试试！';
      enFeedback = 'Almost! Listen again and mark the right picture.';
     }
    }
   }
  } else if(round.taskKind === 'count_add'){
   if(round.instruction === 'can_check'){
    exact = session.selectedCanAnswer === round.expectedAnswer;
    if(!exact){
     errorType = 'can_answer';
     zhFeedback = '再想一想，听一听它能不能做到这件事，换另一个邮戳试试！';
     enFeedback = 'Think again and try the other stamp!';
    }
   } else {
    const countMatches = round.instruction === 'add' ? (session.deskCount === round.targetCount) : true;
    const numMatches = session.selectedNumber === round.targetCount;
    exact = countMatches && numMatches;
    if(!exact){
     if(!countMatches){
      errorType = 'add_count';
      zhFeedback = '先用「+ 添一个」把桌面摆到正确的数量，再选数字邮戳哦！';
      enFeedback = 'Add the right number of items on the desk first, then pick the number!';
     } else {
      errorType = 'number';
      zhFeedback = '桌上的数量已经摆好啦，再逐个点一点数清总数哦！';
      enFeedback = 'Count each item on the desk carefully, then pick the number!';
     }
    }
   }
  } else if(round.taskKind === 'spell_tiles'){
   const spelled = currentSpelledWord(session);
   const expected = String(round.targetWord || '').toLowerCase();
   exact = spelled === expected;
   if(!exact){
    errorType = 'spelling';
    let firstDiff = -1;
    for(let i = 0; i < expected.length; i++){
     if(spelled[i] !== expected[i]){ firstDiff = i; break; }
    }
    zhFeedback = firstDiff >= 0
     ? ('第 ' + (firstDiff + 1) + ' 个字母不太一样哦，点槽位里的字母可以拿下来重拼！')
     : '字母顺序差一点点，点槽位可以取出重拼哦！';
    enFeedback = 'Almost! Tap any letter in the slot to swap it.';
   }
  }

  return {exact, errorType, zhFeedback, enFeedback};
 }

 function submitSession(session, deskConfig, questData, accent){
  if(!session) return {session, ok: false, evaluation: null, zhFeedback: '', enFeedback: ''};
  const base = freezeDeskAudio(session);
  const {exact, errorType, zhFeedback, enFeedback} = checkRoundOutcome(base, deskConfig, questData, accent);
  const wordEvidence = collectWordAttribution(base.round, exact, errorType, base);
  const audioSnap = base.firstAudio || {
   heard: Boolean(base.heard),
   playbackFailed: Boolean(base.playbackFailed),
   status: base.heard ? 'completed' : (base.audioStatus || 'idle'),
   source: base.audioSource || 'none',
   playId: base.audioPlayId || null
  };
  const evaluation = evaluateDeskTrial({
   round: base.round,
   exact,
   errorType,
   wordEvidence,
   heard: audioSnap.heard,
   playbackFailed: audioSnap.playbackFailed,
   audioStatus: audioSnap.status,
   audioSource: audioSnap.source,
   audioPlayId: audioSnap.playId,
   hasContrasts: base.hasContrasts,
   repeat: (base.plays || 0) > 1,
   slowPlay: Boolean(base.slowPlay),
   clueRevealed: Boolean(base.clueRevealed),
   textRevealed: Boolean(base.textRevealed),
   answerShown: Boolean(base.answerShown),
   inputType: base.lastInputType
  });
  const firstAttempt = base.firstAttempt || evaluation;
  const next = {...base, completed: exact, firstAttempt};
  return {session: next, ok: exact, evaluation, zhFeedback, enFeedback};
 }

 // ---- DOM Mount & Pointer Events Sketchbook ----
 let activeStage = null;
 function close(){
  if(!activeStage) return;
  global.GameAudio?.stop?.('left_desk');
  global.PhraseAudio?.stop?.('left_desk');
  activeStage.remove();
  activeStage = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   deskConfig = DEFAULT_PROTOTYPE_DESK,
   questData,
   scaffoldOn = true,
   hideLabels = false,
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

  const rounds = deskConfig?.rounds || DEFAULT_PROTOTYPE_DESK.rounds;
  let roundIndex = Math.max(0, Math.min(Number(startRoundIndex) || 0, rounds.length));
  const roundAt = idx => {
   const r = rounds[idx];
   if(!r) return null;
   return createSession(deskConfig, idx, savedRounds?.[r.id] || null, {questData});
  };
  let session = roundIndex < rounds.length ? roundAt(roundIndex) : null;
  let feedbackText = '';
  let feedbackState = '';
  let visualOnly = Boolean(hideLabels);
  const results = [];

  const stage = document.createElement('section');
  stage.className = 'proto-stage desk-stage';
  stage.setAttribute('aria-label', deskConfig?.title || 'Sorting Desk & Sketchbook');
  container.append(stage);
  activeStage = stage;

  function currentAccent(){
   return global.GameAudio?.accent?.() || 'en-GB';
  }

  function persistSession(){
   if(session) onSessionChange?.(session.roundId, snapshotSession(session));
  }

  function playPrompt(rate = 1, isSlow = false){
   if(!session) return;
   const targetRoundId = session.roundId;
   session = {
    ...session,
    slowPlay: Boolean(session.slowPlay || isSlow),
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
     session = {...session, audioStatus: session.heard ? 'completed' : 'cancelled', activePlayId: null};
    }
    persistSession();
    render();
   };

   const ga = global.GameAudio;
   const text = formatPromptEn(session.round, questData, currentAccent());
   let settledSync = false;
   const wrappedResult = r => { settledSync = true; handleReceipt(r); };
   let playId = null;

   if(ga?.play && session.voiceKey && (!ga.isPending?.(session.voiceKey) || ga.pendingText?.(session.voiceKey))){
    playId = ga.play(session.voiceKey, null, null, {rate, role: 'prompt', onResult: wrappedResult});
   } else if(ga?.speakPhrase){
    playId = ga.speakPhrase(text, {key: session.voiceKey || ('desk-' + session.roundId), rate: rate === 1 ? 0.92 : rate, role: 'prompt', onResult: wrappedResult});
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

  function renderDemonstrativeBoard(host){
   const board = document.createElement('div');
   board.className = 'desk-sort-board';
   const farZone = document.createElement('div');
   farZone.className = 'desk-zone desk-zone-far';
   farZone.dataset.zone = 'far';
   const farTitle = document.createElement('div');
   farTitle.className = 'desk-zone-label';
   farTitle.innerHTML = '<span>Far shelf · there</span>' + (scaffoldOn ? '<small lang="zh-CN">远处架子</small>' : '');
   const farGrid = document.createElement('div');
   farGrid.className = 'desk-zone-items';

   const nearZone = document.createElement('div');
   nearZone.className = 'desk-zone desk-zone-near';
   nearZone.dataset.zone = 'near';
   const nearTitle = document.createElement('div');
   nearTitle.className = 'desk-zone-label';
   nearTitle.innerHTML = '<span>Near desk · here</span>' + (scaffoldOn ? '<small lang="zh-CN">糖糖手边</small>' : '');
   const nearGrid = document.createElement('div');
   nearGrid.className = 'desk-zone-items';

   const guided = (session.hintLevel || 0) >= 2 || session.answerShown;

   for(const sp of session.round.spots || []){
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSelected = session.selectedSpotId === sp.id;
    const isOpened = session.openedSpotIds.includes(sp.id);
    const isClosed = session.closedSpotIds.includes(sp.id);
    const isGuided = guided && sp.id === session.round.targetSpotId;
    btn.className = 'desk-spot zone-' + sp.zone +
     (sp.count > 1 ? ' is-plural' : ' is-singular') +
     (isSelected ? ' is-selected' : '') +
     (isOpened ? ' is-opened' : '') +
     (isClosed ? ' is-closed' : '') +
     (isGuided ? ' is-guided' : '');
    btn.dataset.deskSpot = sp.id;
    btn.dataset.zone = sp.zone;
    btn.dataset.count = String(sp.count);
    const demo = demonstrativeFor(sp.zone, sp.count);
    const acc = currentAccent();
    const itemMeta = questData?.items?.[sp.item];
    const itemName = displayWordForAccent((acc === 'en-US' && itemMeta?.usName) || itemMeta?.name || sp.item, acc);
    const noun = sp.count > 1
     ? ((acc === 'en-US' && itemMeta?.usPlural) || (acc === 'en-US' && itemMeta?.usName ? itemMeta.usName + 's' : null) || itemMeta?.plural || itemName + 's')
     : itemName;
    btn.setAttribute('aria-label', demo + ' ' + noun.toLowerCase() + ' (' + (sp.zone === 'far' ? 'there' : 'here') + ')');

    const stack = document.createElement('div');
    stack.className = 'desk-item-stack count-' + Math.min(3, sp.count);
    for(let i = 0; i < Math.min(3, sp.count); i++){
     const img = document.createElement('img');
     img.src = sp.art || questData?.items?.[sp.item]?.art || ('assets/art/' + sp.item + '.webp');
     img.alt = '';
     stack.append(img);
    }
    btn.append(stack);

    if(!visualOnly || isSelected || guided){
     const tag = document.createElement('span');
     tag.className = 'desk-spot-tag';
     tag.textContent = (sp.count > 1 ? (sp.count + '× ') : '1× ') + (sp.zone === 'far' ? 'there' : 'here');
     btn.append(tag);
    }
    if(isOpened || isClosed){
     const stateBadge = document.createElement('span');
     stateBadge.className = 'desk-state-pill';
     stateBadge.textContent = isOpened ? 'Open' : 'Closed';
     btn.append(stateBadge);
    }
    btn.onclick = () => {
     session = selectSpot(session, sp.id);
     feedbackText = ''; feedbackState = '';
     persistSession();
     sfx?.('load');
     render();
    };
    (sp.zone === 'far' ? farGrid : nearGrid).append(btn);
   }

   farZone.append(farTitle, farGrid);
   nearZone.append(nearTitle, nearGrid);
   board.append(farZone, nearZone);

   if(session.instruction === 'put' && session.round.targetZone){
    const destBar = document.createElement('div');
    destBar.className = 'desk-dest-bar';
    for(const z of ['near', 'far']){
     const zBtn = document.createElement('button');
     zBtn.type = 'button';
     zBtn.className = 'proto-chip' + (session.placedZone === z ? ' is-on' : '');
     zBtn.dataset.putZone = z;
     zBtn.textContent = z === 'near'
      ? (scaffoldOn ? 'Put here · 放近处' : 'Put here')
      : (scaffoldOn ? 'Put there · 放远处' : 'Put there');
     zBtn.onclick = () => {
      session = setDestinationZone(session, z);
      persistSession();
      sfx?.('tap');
      render();
     };
     destBar.append(zBtn);
    }
    board.append(destBar);
   }
   host.append(board);
  }

  function redrawSketchCanvas(canvas){
   const ctx = canvas.getContext('2d');
   if(!ctx) return;
   const dpr = Math.min(2, global.devicePixelRatio || 1);
   const rect = canvas.getBoundingClientRect();
   const cssW = Math.max(260, Math.round(rect.width || 640));
   const cssH = Math.max(170, Math.round(rect.height || 230));
   if(canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)){
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
   }
   ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
   ctx.clearRect(0, 0, cssW, cssH);

   // Subtle handmade postcard paper lines
   ctx.strokeStyle = 'rgba(176, 134, 72, 0.18)';
   ctx.lineWidth = 1;
   for(let y = 32; y < cssH; y += 32){
    ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(cssW - 12, y); ctx.stroke();
   }

   // Render completed line connection if created by tap-to-connect
   if(session.instruction === 'line' && session.lineStartId && session.lineEndId){
    const regions = session.round.regions || [];
    const rA = regions.find(r => r.id === session.lineStartId);
    const rB = regions.find(r => r.id === session.lineEndId);
    if(rA && rB && session.strokes.length === 0){
     ctx.save();
     ctx.strokeStyle = STROKE_COLORS.blue.hex;
     ctx.lineWidth = 5;
     ctx.lineCap = 'round';
     ctx.setLineDash([8, 6]);
     ctx.beginPath();
     ctx.moveTo(((rA.x + rA.w / 2) / 100) * cssW, ((rA.y + rA.h / 2) / 100) * cssH);
     ctx.lineTo(((rB.x + rB.w / 2) / 100) * cssW, ((rB.y + rB.h / 2) / 100) * cssH);
     ctx.stroke();
     ctx.restore();
    }
   }

   // Render pressure-aware strokes
   for(const st of session.strokes || []){
    const pts = st.points || [];
    if(pts.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = STROKE_COLORS[st.color]?.hex || st.hex || '#2f6ea8';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = st.pointerType === 'touch' ? 0.84 : 0.94;
    for(let i = 1; i < pts.length; i++){
     const p0 = pts[i - 1], p1 = pts[i];
     ctx.lineWidth = strokeWidthForPointer(st.pointerType, p1.p, st.baseWidth || 6);
     ctx.beginPath();
     ctx.moveTo((p0.x / 100) * cssW, (p0.y / 100) * cssH);
     ctx.lineTo((p1.x / 100) * cssW, (p1.y / 100) * cssH);
     ctx.stroke();
    }
    ctx.restore();
   }
  }

  function renderSketchBoard(host){
   const wrap = document.createElement('div');
   wrap.className = 'desk-sketch-wrap';

   // Top toolbar: crayons / mark tools / input indicator / undo & clear
   const tools = document.createElement('div');
   tools.className = 'desk-sketch-tools';

   if(session.instruction === 'colour' || session.instruction === 'draw' || session.instruction === 'write'){
    const palette = session.round.colors || ['red', 'blue', 'yellow', 'green'];
    const palGroup = document.createElement('div');
    palGroup.className = 'desk-palette';
    for(const cid of palette){
     const col = STROKE_COLORS[cid];
     if(!col) continue;
     const sw = document.createElement('button');
     sw.type = 'button';
     sw.className = 'desk-swatch' + (session.selectedColor === cid ? ' is-active' : '');
     sw.dataset.color = cid;
     sw.style.setProperty('--swatch', col.hex);
     sw.setAttribute('aria-label', 'Colour ' + col.en);
     sw.setAttribute('aria-pressed', String(session.selectedColor === cid));
     sw.innerHTML = '<span class="swatch-dot" aria-hidden="true"></span>' + (visualOnly ? '' : '<span>' + col.en + '</span>');
     sw.onclick = () => {
      session = selectColor(session, cid);
      sfx?.('tap');
      render();
     };
     palGroup.append(sw);
    }
    tools.append(palGroup);
   } else if(session.instruction === 'tick' || session.instruction === 'cross'){
    const markGroup = document.createElement('div');
    markGroup.className = 'desk-palette';
    for(const [mt, label] of [['tick', '✓ Tick'], ['cross', '✕ Cross']]){
     const mBtn = document.createElement('button');
     mBtn.type = 'button';
     mBtn.className = 'proto-chip' + (session.activeMarkTool === mt ? ' is-on' : '');
     mBtn.dataset.markTool = mt;
     mBtn.textContent = label;
     mBtn.onclick = () => {
      session = selectMarkTool(session, mt);
      sfx?.('tap');
      render();
     };
     markGroup.append(mBtn);
    }
    tools.append(markGroup);
   }

   const inputBadge = document.createElement('span');
   inputBadge.className = 'desk-input-badge';
   inputBadge.dataset.inputType = session.lastInputType || 'ready';
   inputBadge.textContent = session.lastInputType === 'pen'
    ? (scaffoldOn ? 'OPPO Pencil 压感已响应' : 'Stylus pressure active')
    : session.lastInputType === 'touch'
     ? (scaffoldOn ? '手指画笔已响应' : 'Touch brush active')
     : (scaffoldOn ? '支持手写笔压感 / 手指画或轻点' : 'Pencil, touch or tap');

   const undoBtn = document.createElement('button');
   undoBtn.type = 'button';
   undoBtn.className = 'proto-chip';
   undoBtn.dataset.action = 'sketch-undo';
   undoBtn.textContent = scaffoldOn ? '撤销' : 'Undo';
   undoBtn.onclick = () => { session = undoSketch(session); feedbackText = ''; sfx?.('tap'); render(); };

   const clearBtn = document.createElement('button');
   clearBtn.type = 'button';
   clearBtn.className = 'proto-chip';
   clearBtn.dataset.action = 'sketch-clear';
   clearBtn.textContent = scaffoldOn ? '清空' : 'Clear';
   clearBtn.onclick = () => { session = clearSketch(session); feedbackText = ''; sfx?.('tap'); render(); };

   tools.append(inputBadge, undoBtn, clearBtn);
   wrap.append(tools);

   // Postcard canvas stage with region cards underneath & interactive Pointer Events layer
   const board = document.createElement('div');
   board.className = 'desk-canvas-stage';
   const guided = (session.hintLevel || 0) >= 2 || session.answerShown;

   for(const r of session.round.regions || []){
    const mark = session.markedRegions?.[r.id];
    const isLineSelected = session.lineStartId === r.id || session.lineEndId === r.id;
    const isGuided = guided && (r.id === session.round.targetRegionId || r.id === session.round.fromId || r.id === session.round.toId);
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'desk-region' +
     (mark ? ' is-marked mark-' + mark.type : '') +
     (isLineSelected ? ' is-line-picked' : '') +
     (isGuided ? ' is-guided' : '');
    cell.dataset.region = r.id;
    cell.style.left = r.x + '%';
    cell.style.top = r.y + '%';
    cell.style.width = r.w + '%';
    cell.style.height = r.h + '%';
    if(mark?.type === 'colour' && STROKE_COLORS[mark.color]){
     cell.style.setProperty('--region-tint', STROKE_COLORS[mark.color].hex);
    }
    cell.setAttribute('aria-label', displayWordForAccent(r.label || r.item || r.id, currentAccent()));
    cell.innerHTML =
     (r.art ? '<img src="' + r.art + '" alt="">' : '') +
     (mark?.type === 'tick' ? '<span class="desk-stamp-glyph stamp-tick" aria-hidden="true">✓</span>' : '') +
     (mark?.type === 'cross' ? '<span class="desk-stamp-glyph stamp-cross" aria-hidden="true">✕</span>' : '') +
     (mark?.type === 'colour' ? '<span class="desk-stamp-glyph stamp-colour" aria-hidden="true">●</span>' : '') +
     ((!visualOnly || mark || isLineSelected || isGuided) && r.label ? '<span class="desk-region-label">' + displayWordForAccent(r.label, currentAccent()) + '</span>' : '');

    // Accessible zero-pressure click fallback (tap to tick/cross/colour/connect)
    cell.onclick = () => {
     if(session.instruction === 'line'){
      if(!session.lineStartId || session.lineEndId){
       session = connectLine(session, r.id, null, null, 'mouse', 0.5);
      } else if(session.lineStartId !== r.id){
       session = connectLine(session, session.lineStartId, r.id, null, 'mouse', 0.5);
      }
     } else {
      session = applySketchMark(session, {
       regionId: r.id,
       markType: session.instruction === 'colour' ? 'colour' : session.activeMarkTool,
       color: session.selectedColor
      });
     }
     feedbackText = ''; feedbackState = '';
     persistSession();
     sfx?.('load');
     render();
    };
    board.append(cell);
   }

   const canvas = document.createElement('canvas');
   canvas.className = 'desk-canvas';
   canvas.setAttribute('aria-label', 'Stamp sketchbook drawing canvas');
   canvas.width = 640;
   canvas.height = 230;
   board.append(canvas);

   // Pointer Events: unified OPPO Pencil (pressure) + finger touch + mouse drawing
   let drawing = null;
   const toPct = e => {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    return {
     x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / w) * 100)),
     y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / h) * 100)),
     p: Number.isFinite(e.pressure) ? e.pressure : 0.5
    };
   };

   canvas.addEventListener('pointerdown', e => {
    if(e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try { canvas.setPointerCapture?.(e.pointerId); } catch {}
    const pt = toPct(e);
    drawing = {
     pointerId: e.pointerId,
     pointerType: e.pointerType || 'mouse',
     color: session.selectedColor || 'blue',
     baseWidth: session.instruction === 'colour' ? 12 : 6,
     points: [pt]
    };
   });

   canvas.addEventListener('pointermove', e => {
    if(!drawing || e.pointerId !== drawing.pointerId) return;
    e.preventDefault();
    const pt = toPct(e);
    drawing.points.push(pt);
    const liveStrokes = [...session.strokes, drawing];
    const prev = session.strokes;
    session.strokes = liveStrokes;
    redrawSketchCanvas(canvas);
    session.strokes = prev;
   });

   const finishPointer = e => {
    if(!drawing || e.pointerId !== drawing.pointerId) return;
    const completed = drawing;
    drawing = null;
    const pts = completed.points;
    const firstPt = pts[0];
    const lastPt = pts[pts.length - 1];
    const len = strokeLength(pts);
    const regions = session.round.regions || [];
    const startRegion = hitRegionForPoint(firstPt.x, firstPt.y, regions, 3);
    const endRegion = hitRegionForPoint(lastPt.x, lastPt.y, regions, 3);
    const avgPressure = pts.reduce((sum, p) => sum + (p.p || 0.5), 0) / Math.max(1, pts.length);

    if(session.instruction === 'line'){
     if(len < 4 && startRegion){
      // Tap fallback through canvas overlay
      if(!session.lineStartId || session.lineEndId){
       session = connectLine(session, startRegion.id, null, null, completed.pointerType, avgPressure);
      } else if(session.lineStartId !== startRegion.id){
       session = connectLine(session, session.lineStartId, startRegion.id, null, completed.pointerType, avgPressure);
      }
     } else if(startRegion && endRegion && startRegion.id !== endRegion.id){
      session = connectLine(session, startRegion.id, endRegion.id, completed, completed.pointerType, avgPressure);
     } else {
      session = {
       ...freezeDeskAudio(session),
       strokes: [...session.strokes, completed],
       lastInputType: completed.pointerType,
       lastPressure: Number(avgPressure.toFixed(2))
      };
     }
    } else {
     const midPt = pts[Math.floor(pts.length / 2)];
     const hit = startRegion || endRegion || hitRegionForPoint(midPt.x, midPt.y, regions, 3);
     session = applySketchMark(session, {
      regionId: hit?.id || null,
      markType: session.instruction === 'colour' ? 'colour' : (session.instruction === 'draw' || session.instruction === 'write' ? session.instruction : session.activeMarkTool),
      color: session.selectedColor,
      stroke: len >= 2 ? completed : null,
      pointerType: completed.pointerType,
      pressure: Number(avgPressure.toFixed(2))
     });
    }
    feedbackText = ''; feedbackState = '';
    persistSession();
    sfx?.('load');
    render();
   };

   canvas.addEventListener('pointerup', finishPointer);
   canvas.addEventListener('pointercancel', finishPointer);

   wrap.append(board);
   host.append(wrap);
   requestAnimationFrame(() => { if(activeStage === stage) redrawSketchCanvas(canvas); });
  }

  function renderCountAddBoard(host){
   const box = document.createElement('div');
   box.className = 'desk-count-board';

   if(session.instruction === 'can_check'){
    const card = document.createElement('div');
    card.className = 'desk-can-card';
    if(session.round.subjectArt){
     const img = document.createElement('img');
     img.src = session.round.subjectArt;
     img.alt = session.round.subject || '';
     card.append(img);
    }
    const actIcon = global.WordWarmup?.conceptIcon?.(session.round.action) || '';
    const cap = document.createElement('div');
    cap.className = 'desk-can-caption';
    cap.innerHTML = (actIcon ? '<span class="desk-can-icon" aria-hidden="true">' + actIcon + '</span>' : '') +
     '<strong>' + (visualOnly ? '?' : (session.round.subject + ' · ' + session.round.action + '?')) + '</strong>';
    card.append(cap);

    const choices = document.createElement('div');
    choices.className = 'desk-can-choices';
    const guided = (session.hintLevel || 0) >= 2 || session.answerShown;
    for(const [val, glyph, enText, zhText] of [
     ['yes', '✓', 'Yes, it can!', '会 / 能'],
     ['no', '✕', 'No, it can\'t!', '不会 / 不能']
    ]){
     const btn = document.createElement('button');
     btn.type = 'button';
     btn.className = 'desk-can-btn' +
      (session.selectedCanAnswer === val ? ' is-selected' : '') +
      (guided && session.round.expectedAnswer === val ? ' is-guided' : '');
     btn.dataset.canAnswer = val;
     btn.setAttribute('aria-label', enText);
     btn.innerHTML = '<span class="can-glyph" aria-hidden="true">' + glyph + '</span>' +
      (visualOnly && session.selectedCanAnswer !== val && !guided
       ? '<span class="can-label">' + (val === 'yes' ? 'Yes' : 'No') + '</span>'
       : '<span class="can-label">' + enText + (scaffoldOn ? '<small lang="zh-CN">' + zhText + '</small>' : '') + '</span>');
     btn.onclick = () => {
      session = selectCanAnswer(session, val);
      feedbackText = ''; feedbackState = '';
      persistSession();
      sfx?.('load');
      render();
     };
     choices.append(btn);
    }
    box.append(card, choices);
    host.append(box);
    return;
   }

   // Count / Add tray
   const tray = document.createElement('div');
   tray.className = 'desk-count-tray';
   for(let i = 0; i < session.deskCount; i++){
    const tok = document.createElement('button');
    tok.type = 'button';
    tok.className = 'desk-count-token' + (i < session.countedClicks ? ' is-counted' : '');
    tok.setAttribute('aria-label', 'Item ' + (i + 1));
    tok.innerHTML = '<img src="' + (session.round.art || 'assets/art/one-apple.webp') + '" alt=""><span>' + (i + 1) + '</span>';
    tok.onclick = () => {
     session = {...session, countedClicks: Math.min(session.deskCount, (session.countedClicks || 0) + 1)};
     sfx?.('tap');
     render();
    };
    tray.append(tok);
   }
   box.append(tray);

   if(session.instruction === 'add'){
    const ctrl = document.createElement('div');
    ctrl.className = 'desk-add-controls';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'proto-chip';
    addBtn.dataset.action = 'desk-add-one';
    addBtn.disabled = session.deskCount >= (session.round.maxCount || 8);
    addBtn.textContent = scaffoldOn ? '+ Add one · 添一个' : '+ Add one';
    addBtn.onclick = () => { session = addCounterItem(session); feedbackText = ''; persistSession(); sfx?.('load'); render(); };

    const remBtn = document.createElement('button');
    remBtn.type = 'button';
    remBtn.className = 'proto-chip';
    remBtn.dataset.action = 'desk-remove-one';
    remBtn.disabled = session.deskCount <= (session.round.initialCount || 0);
    remBtn.textContent = scaffoldOn ? '- Take back · 拿回一个' : '- Take back';
    remBtn.onclick = () => { session = removeCounterItem(session); feedbackText = ''; persistSession(); sfx?.('tap'); render(); };

    const countPill = document.createElement('span');
    countPill.className = 'desk-count-readout';
    countPill.textContent = (scaffoldOn ? '桌上现有：' : 'On desk: ') + session.deskCount;
    ctrl.append(addBtn, remBtn, countPill);
    box.append(ctrl);
   }

   const numBar = document.createElement('div');
   numBar.className = 'desk-number-choices';
   const guided = (session.hintLevel || 0) >= 2 || session.answerShown;
   for(const n of session.round.numberChoices || [2, 3, 4, 5]){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'desk-num-btn' +
     (session.selectedNumber === n ? ' is-selected' : '') +
     (guided && n === session.round.targetCount ? ' is-guided' : '');
    btn.dataset.numberChoice = String(n);
    btn.setAttribute('aria-label', String(n));
    btn.innerHTML = '<strong>' + n + '</strong>' + (visualOnly ? '' : '<small>' + (NUMBER_WORDS[n] || n) + '</small>');
    btn.onclick = () => {
     session = selectNumber(session, n);
     feedbackText = ''; feedbackState = '';
     persistSession();
     sfx?.('load');
     render();
    };
    numBar.append(btn);
   }
   box.append(numBar);
   host.append(box);
  }

  function renderSpellBoard(host){
   const box = document.createElement('div');
   box.className = 'desk-spell-board';
   const header = document.createElement('div');
   header.className = 'desk-spell-head';
   if(session.round.art){
    const img = document.createElement('img');
    img.src = session.round.art;
    img.alt = session.round.item || '';
    header.append(img);
   }
   const targetWord = String(session.round.targetWord || '').toLowerCase();
   const slots = document.createElement('div');
   slots.className = 'desk-spell-slots';
   const guided = (session.hintLevel || 0) >= 2 || session.answerShown;

   for(let i = 0; i < targetWord.length; i++){
    const tileIdx = session.placedTileIndices[i];
    const ch = tileIdx !== undefined ? session.round.tiles[tileIdx] : null;
    if(ch){
     const sBtn = document.createElement('button');
     sBtn.type = 'button';
     sBtn.className = 'desk-spell-slot filled';
     sBtn.dataset.slotIndex = String(i);
     sBtn.setAttribute('aria-label', 'Remove letter ' + ch);
     sBtn.textContent = String(ch).toUpperCase();
     sBtn.onclick = () => {
      session = removeSlotTile(session, i);
      feedbackText = '';
      sfx?.('tap');
      render();
     };
     slots.append(sBtn);
    } else {
     const empty = document.createElement('span');
     empty.className = 'desk-spell-slot empty';
     empty.textContent = guided ? targetWord[i].toUpperCase() : '_';
     slots.append(empty);
    }
   }
   header.append(slots);

   const tray = document.createElement('div');
   tray.className = 'desk-spell-tiles';
   (session.round.tiles || []).forEach((ch, idx) => {
    const used = session.placedTileIndices.includes(idx);
    const tBtn = document.createElement('button');
    tBtn.type = 'button';
    tBtn.className = 'desk-letter-tile' + (used ? ' is-used' : '');
    tBtn.dataset.tileIndex = String(idx);
    tBtn.dataset.letter = String(ch).toLowerCase();
    tBtn.disabled = used;
    tBtn.setAttribute('aria-label', 'Letter ' + String(ch).toUpperCase());
    tBtn.textContent = String(ch).toUpperCase();
    tBtn.onclick = () => {
     session = placeTile(session, idx);
     feedbackText = ''; feedbackState = '';
     persistSession();
     sfx?.('load');
     render();
    };
    tray.append(tBtn);
   });

   box.append(header, tray);
   host.append(box);
  }

  function render(){
   stage.replaceChildren();
   const total = rounds.length;
   const doneAll = roundIndex >= total;

   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = isMainline
    ? (deskConfig?.title || 'Forest School Art Studio')
    : 'P31 Engine · Near/Far Desk & Stamp Sketchbook';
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
     '<h3>Studio Desk Complete!</h3>' +
     '<p>' + (scaffoldOn
      ? '画室整理台与邮戳画板全部完成！首次无提示独立完成 ' + independentCount + ' / ' + total + ' 项任务。'
      : 'All ' + total + ' studio tasks stamped! Independent first tries: ' + independentCount + ' / ' + total + '.') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再玩一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; results.length = 0; feedbackText = ''; feedbackState = '';
     session = createSession(deskConfig, 0, null, {questData});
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

   if(global.WordWarmup && (!hideWarmup || (session.misses || 0) > 0)){
    global.WordWarmup.renderBar(stage, {
     quest: {...deskConfig, mode: 'near_far_desk'},
     questData,
     scaffoldOn,
     defaultCollapsed: warmupCollapsed,
     onCardHeard: onWarmupHeard,
     sfx
    });
   }

   // Audio-first clue bar
   const clueBar = document.createElement('div');
   clueBar.className = 'search-clue-bar desk-clue-bar';
   const clueCopy = document.createElement('div');
   clueCopy.className = 'search-clue-copy';
   const clueEn = document.createElement('strong');
   const hLevel = session.hintLevel || 0;
   const showText = Boolean(session.textRevealed || hLevel >= 1);
   const accent = currentAccent();
   if(hLevel >= 1){
    clueEn.innerHTML = formatPromptHighlightedHtml(session.round, questData, accent);
   } else if(showText){
    clueEn.textContent = formatPromptEn(session.round, questData, accent);
   } else {
    clueEn.className = 'clue-masked';
    clueEn.textContent = session.audioStatus === 'playing'
     ? (scaffoldOn ? '正在播放画室英文指令，认真听哦…' : 'Listening to the instruction…')
     : session.heard
      ? (scaffoldOn ? '听完指令啦！动手完成并点下方按钮交给糖糖' : 'Instruction heard! Complete it and tap Done.')
      : (scaffoldOn ? '点右侧 Hear 听英文指令，帮糖糖完成画室任务' : 'Tap Hear to listen to the instruction!');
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
    clueZh.textContent = '目标提示已亮起：' + formatKeywordTip(session.round, accent);
   } else if(hLevel === 1){
    clueZh.className = 'clue-tip';
    clueZh.textContent = '关键词小贴士：' + formatKeywordTip(session.round, accent);
   } else {
    clueZh.textContent = '先点 Hear 听英文指令，需要看字或小提示可点右侧按钮。';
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
   hearBtn.onclick = () => playPrompt(1, false);

   const slowBtn = document.createElement('button');
   slowBtn.type = 'button';
   slowBtn.className = 'proto-chip' + (session.slowPlay ? ' is-on' : '');
   slowBtn.dataset.action = 'slow';
   slowBtn.setAttribute('aria-label', 'Slow');
   slowBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('slow') : '') + '<span>Slow</span>';
   slowBtn.onclick = () => playPrompt(0.78, true);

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
    if(nextLevel >= 2) playPrompt(0.8, false);
    else render();
   };
   clueBtns.append(hearBtn, slowBtn, textBtn, hintBtn);
   clueBar.append(clueCopy, clueBtns);
   stage.append(clueBar);

   // Main task workspace
   if(session.taskKind === 'demonstrative_sort') renderDemonstrativeBoard(stage);
   else if(session.taskKind === 'sketch_mark') renderSketchBoard(stage);
   else if(session.taskKind === 'count_add') renderCountAddBoard(stage);
   else if(session.taskKind === 'spell_tiles') renderSpellBoard(stage);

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
   confirmBtn.dataset.action = 'desk-submit';
   confirmBtn.disabled = !isReadyToSubmit(session);
   confirmBtn.textContent = scaffoldOn ? 'Stamp & Give · 盖章交给糖糖' : 'Stamp & Give';
   confirmBtn.onclick = () => {
    const res = submitSession(session, deskConfig, questData, accent);
    session = res.session;
    persistSession();
    if(res.ok){
     global.GameAudio?.stop?.('desk_round_done');
     global.PhraseAudio?.stop?.('desk_round_done');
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
  DEMONSTRATIVES,
  ZONES,
  INSTRUCTIONS,
  ACCENT_ALIASES,
  STROKE_COLORS,
  DEFAULT_PROTOTYPE_DESK,
  displayWordForAccent,
  demonstrativeFor,
  strokeWidthForPointer,
  hitRegionForPoint,
  strokeLength,
  formatPromptEn,
  formatPromptZh,
  formatKeywordTip,
  formatPromptHighlightedHtml,
  validateRound,
  auditDeskQuest,
  createSession,
  snapshotSession,
  freezeDeskAudio,
  selectSpot,
  setDestinationZone,
  selectColor,
  selectMarkTool,
  applySketchMark,
  connectLine,
  undoSketch,
  clearSketch,
  addCounterItem,
  removeCounterItem,
  selectNumber,
  selectCanAnswer,
  placeTile,
  removeSlotTile,
  clearSpellSlots,
  currentSpelledWord,
  isReadyToSubmit,
  evaluateDeskTrial,
  submitSession,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.NearFarDesk = api;
})(typeof window !== 'undefined' ? window : globalThis);
