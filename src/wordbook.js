'use strict';
(function(global){
 const THEME_ZH = {
  'At home': '家里',
  'At the clothes shop': '衣服店',
  'At the zoo': '动物园',
  'My favourite food': '美食野餐',
  'At school': '森林学校',
  'At the beach': '阳光海滩',
  'My street': '森林小镇',
  "My friend's birthday": '生日庆典',
  'My body': '身体部位'
 };

 const COVERAGE_TIER_META = {
  L1: {code: 'L1', label: 'L1 独立听辨', desc: '防泄题最小对立听辨考核词'},
  L2: {code: 'L2', label: 'L2 交际与指令', desc: '人名、操作口令与真实对话词'},
  L3: {code: 'L3', label: 'L3 语流与双口音', desc: '语流浸润词与英美/复数映射'}
 };

 const CHAPTER_FALLBACK_THEME = {
  1: 'At home',
  2: 'At the clothes shop',
  3: 'At the zoo',
  4: 'My favourite food',
  5: 'At school',
  6: 'At the beach',
  7: 'My street',
  8: "My friend's birthday",
  9: 'My favourite food',
  10: 'At home',
  11: 'At the zoo',
  12: 'At school',
  13: 'At the beach',
  14: 'My street',
  15: 'My body',
  16: "My friend's birthday"
 };

 const GLYPH_BY_CATEGORY = {
  official_names: '✉',
  communicative_dialogue: '💬',
  classroom_instructions: '✎',
  school_and_desk: '✎',
  function_immersion: '✦',
  dual_accent_variant: '🇬🇧',
  synonym_or_plural_alias: '⇄',
  food_and_meals: '🍎',
  home_and_rooms: '⌂',
  zoo_and_clothes: '★',
  sports_hobbies_actions: '♪',
  street_and_transport: '⛵',
  family_body_names_pronouns: '☺',
  season1_core: '☾'
 };

 function loadGameState(){
  if(global.GameState) return global.GameState;
  if(typeof require === 'function'){
   try { return require('./state.js'); } catch {}
  }
  return null;
 }

 function resolveVocabPlan(explicitPlan){
  if(explicitPlan?.words) return explicitPlan;
  if(global.MoonlightData?.vocabPlan?.words) return global.MoonlightData.vocabPlan;
  const gs = loadGameState();
  if(gs?.DEFAULT_VOCAB_PLAN?.words) return gs.DEFAULT_VOCAB_PLAN;
  if(typeof require === 'function'){
   try { return require('../data/vocab-plan.json'); } catch {}
  }
  return null;
 }

 function resolveStoryData(explicitStory){
  if(explicitStory?.chapters) return explicitStory;
  if(global.MoonlightData?.story?.chapters) return global.MoonlightData.story;
  const gs = loadGameState();
  if(gs?.DEFAULT_STORY?.chapters) return gs.DEFAULT_STORY;
  if(typeof require === 'function'){
   try { return require('../data/story.json'); } catch {}
  }
  return null;
 }

 function displayWord(word){
  const s = String(word || '');
  if(s.endsWith(' poss')) return s.slice(0, -5);
  return s;
 }

 function candidateForms(word, planEntry){
  const lower = String(word || '').toLowerCase().trim();
  const out = new Set([lower]);
  if(lower.includes('/')) lower.split('/').forEach(p => out.add(p.trim()));
  if(lower.endsWith(' poss')) out.add(lower.slice(0, -5).trim());
  for(const a of planEntry?.aliases || []) out.add(String(a).toLowerCase().trim());
  return [...out].filter(Boolean);
 }

 function officialWordThemes(word, startersVocab){
  const key = String(word || '').toLowerCase();
  const entry = startersVocab?.words?.[key];
  if(!entry) return [];
  if(Array.isArray(entry)) return entry.map(i => startersVocab.themes?.[i]).filter(Boolean);
  if(Array.isArray(entry.themes)) return entry.themes;
  return [];
 }

 function fallbackThemeFor(word, planEntry){
  if(!planEntry) return 'At home';
  if(planEntry.category === 'official_names') return "My friend's birthday";
  if(planEntry.chapter === 11){
   if(['clothes', 'wear', 't-shirt', 'trousers', 'jeans', 'shorts', 'boots', 'baseball cap', 'handbag', 'grey', 'gray', 'colour'].includes(word)){
    return 'At the clothes shop';
   }
  }
  return CHAPTER_FALLBACK_THEME[planEntry.chapter] || 'At home';
 }

 function wordThemes(word, startersVocab, planEntry){
  const official = officialWordThemes(word, startersVocab);
  if(official.length) return official;
  return [fallbackThemeFor(word, planEntry)];
 }

 function resolveVoiceKey(kind, id, questData, voiceKeys){
  const has = key => Boolean(key && (!voiceKeys || voiceKeys.has(key)));
  if(kind === 'resident'){
   if(has(id)) return id;
   if(has('dock-' + id)) return 'dock-' + id;
  }
  if(kind === 'color'){
   for(const r of ['duck', 'bear']){
    if(has(r + '-' + id)) return r + '-' + id;
   }
  }
  for(const q of questData?.quests || []){
   if(kind === 'resident' && q.voices?.destinations?.[id] && has(q.voices.destinations[id])){
    return q.voices.destinations[id];
   }
   for(const cand of q.candidates || []){
    if((kind === 'item' && cand.item === id) || (kind === 'color' && cand.color === id)){
     for(const person of q.residents || []){
      const key = q.voices?.messages?.[person]?.[cand.id];
      if(has(key)) return key;
     }
    }
   }
   if((kind === 'item' && q.item === id) || (kind === 'color' && (q.colors || []).includes(id))){
    for(const person of q.residents || []){
     for(const color of q.colors || []){
      const key = person + '-' + color + '-' + q.item;
      if(has(key)) return key;
     }
    }
   }
  }
  // Fallback to learningTargets reusableVoices
  for(const lt of questData?.learningTargets || []){
   const bw = String(lt.baseWord || lt.word || '').toLowerCase();
   if(bw === String(id || '').toLowerCase()){
    for(const vk of lt.reusableVoices || []){
     if(has(vk)) return vk;
    }
   }
  }
  return null;
 }

 function resolveArt(kind, id, entry, questData){
  if(kind === 'resident' && entry){
   return {src: entry.art || ('assets/art/' + id + '.webp'), direct: true};
  }
  if(kind === 'item' && entry){
   for(const q of questData?.quests || []){
    const cand = (q.candidates || []).find(c => c.item === id && c.art);
    if(cand) return {src: cand.art, direct: true};
   }
   const src = entry.art || ('assets/art/' + id + '.webp');
   return {
    src,
    direct: id === 'invitation' ||
     /\/(one|two|three|food|home|zoo|grey|red|blue|yellow|green|pink|purple|orange|brown|black|white|big|small|long|short)-/.test(src) ||
     /\/(clock|radio|flower|ball|camera|shell|monster|alien)\.webp$/.test(src)
   };
  }
  if(kind === 'color' && entry){
   for(const q of questData?.quests || []){
    const cand = (q.candidates || []).find(c => c.color === id && c.art);
    if(cand) return {src: cand.art, direct: true};
   }
   return {src: 'assets/art/lamp.webp', direct: false, tint: id};
  }
  return null;
 }

 function computeUnlockedChapters(state, storyData, questData, gs){
  const unlocked = new Set([1]);
  if(!storyData?.chapters?.length || !questData?.quests?.length) return unlocked;
  const completed = new Set(state?.completedQuests || []);
  const validQuests = new Set(questData.quests.map(q => q.id));
  for(const chapter of storyData.chapters){
   const order = Number(chapter.order) || 1;
   const ids = [];
   const epIds = new Set((chapter.episodes || []).map(e => e.id));
   for(const ep of chapter.episodes || []){
    if(Array.isArray(ep.segments) && ep.segments.length){
     for(const seg of ep.segments) if(seg.questId && validQuests.has(seg.questId)) ids.push(seg.questId);
    } else if(ep.questId && validQuests.has(ep.questId)){
     ids.push(ep.questId);
    }
   }
   for(const q of questData.quests){
    if(epIds.has(q.episodeId) && !ids.includes(q.id)) ids.push(q.id);
   }
   for(const id of ids){
    const isOpen = id === state?.questId || completed.has(id) || (gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, id) : false);
    if(isOpen){
     unlocked.add(order);
     break;
    }
   }
  }
  return unlocked;
 }

 function computeLiveWordSet(questData, vocabPlan, startersVocab){
  const live = new Set(Array.isArray(vocabPlan?.liveWords) ? vocabPlan.liveWords : []);
  const l1Active = new Set();
  const l2Active = new Set();

  for(const group of [questData?.residents || {}, questData?.items || {}, questData?.colors || {}]){
   for(const [id, entry] of Object.entries(group)){
    if(!entry?.inStarters) continue;
    l1Active.add(String(entry.vocabWord || id).toLowerCase());
   }
  }
  for(const lt of questData?.learningTargets || []){
   const bw = String(lt.baseWord || lt.word || '').toLowerCase();
   if(!bw) continue;
   if(lt.tier === 'L2') l2Active.add(bw);
   else l1Active.add(bw);
  }
  for(const q of questData?.quests || []){
   if(q.mode === 'preposition_search'){
    const spots = new Set();
    for(const r of [...(q.rounds || []), ...(q.variants || [])]){
     for(const p of r.placements || []){
      const m = String(p.spotId || '').toLowerCase().match(/(?:^|-)(table|box|sofa|bed|chair|armchair|bookcase|cupboard|desk|board|bath|mirror|rug|mat|door|window|wall|floor|tree)$/);
      if(m) spots.add(m[1]);
     }
    }
    if(spots.size >= 2) for(const lm of spots) l1Active.add(lm);
   }
   if(['who_whose_mail', 'near_far_desk', 'dialogue_reply'].includes(q.mode)){
    for(const w of q.targetWords || []) l2Active.add(String(w).toLowerCase());
   }
  }

  for(const word of Object.keys(startersVocab?.words || {})){
   const pe = vocabPlan?.words?.[word];
   const forms = candidateForms(word, pe);
   if(!pe || pe.tier === 'L1'){
    if(forms.some(f => l1Active.has(f))) live.add(word);
   } else if(pe.tier === 'L2'){
    if(forms.some(f => l2Active.has(f) || l1Active.has(f))) live.add(word);
   } else if(pe.tier === 'L3' && pe.aliasOf && !pe.dualAccent){
    if(live.has(pe.aliasOf)) live.add(word);
   }
  }
  return live;
 }

 function buildCatalog(state, questData, startersVocab, assessment, voiceKeys, options = {}){
  const keySet = voiceKeys ? new Set(voiceKeys) : (global.MoonlightData?.voiceIndex?.keys ? new Set(global.MoonlightData.voiceIndex.keys) : null);
  const gs = loadGameState();
  const vocabPlan = resolveVocabPlan(options.vocabPlan);
  const storyData = resolveStoryData(options.storyData);
  const report = assessment.buildReportSummary
   ? assessment.buildReportSummary(state, questData, startersVocab)
   : {progress: assessment.summarizeStartersProgress(state?.observations || [], questData, startersVocab)};
  const progress = report.progress;
  const schedules = gs?.computeTargetSchedules ? gs.computeTargetSchedules(state, questData) : {};
  const schedByWord = new Map();
  for(const s of Object.values(schedules)){
   if(s.skill === 'listen' && !schedByWord.has(s.word)) schedByWord.set(s.word, s);
  }

  const mastered = new Set(progress.masteredListen || []);
  const single = new Set(progress.singleListen || []);
  const spoken = new Set(progress.speakIndependent || []);
  const seen = new Set([...mastered, ...single, ...spoken, ...(progress.practiceWords || [])]);
  const addSeenWord = raw => {
   if(!raw) return;
   const lower = String(raw).toLowerCase().trim();
   if(!lower) return;
   seen.add(lower);
   const mapped = questData?.items?.[lower]?.vocabWord || questData?.residents?.[lower]?.vocabWord || questData?.colors?.[lower]?.vocabWord;
   if(mapped) seen.add(String(mapped).toLowerCase().trim());
   if(lower.includes('-')) seen.add(lower.replace(/-/g, ' '));
   if(lower.includes('_')) seen.add(lower.replace(/_/g, ' '));
  };
  for(const mem of state?.memories || []){
   if(mem.type === 'search_found'){
    addSeenWord(mem.item);
    addSeenWord(mem.landmark);
    addSeenWord(mem.preposition);
    addSeenWord(mem.action);
    addSeenWord(mem.resident);
    addSeenWord(mem.place);
    addSeenWord(mem.timeSlot);
    addSeenWord(mem.guest);
    continue;
   }
   if(mem.type === 'desk_task_done' || mem.type === 'who_whose_done' || mem.type === 'dialogue_done'){
    for(const tw of mem.targetWords || []) addSeenWord(tw);
    continue;
   }
   if(mem.type !== 'delivery') continue;
   addSeenWord(mem.person);
   addSeenWord(mem.item);
   addSeenWord(mem.color);
   for(const bi of mem.basketItems || []) addSeenWord(bi);
  }

  // Index questData entities (residents / items / colors) by normalized Starters key
  const entityByWord = new Map();
  const registerEntity = (kind, id, raw) => {
   if(!raw?.inStarters) return;
   const rawWord = String(raw.vocabWord || id).toLowerCase();
   const prev = entityByWord.get(rawWord);
   if(prev && prev.kind !== 'color') return;
   entityByWord.set(rawWord, {kind, id, raw});
  };
  for(const [id, r] of Object.entries(questData?.residents || {})) registerEntity('resident', id, r);
  for(const [id, item] of Object.entries(questData?.items || {})) registerEntity('item', id, item);
  for(const [id, color] of Object.entries(questData?.colors || {})) registerEntity('color', id, color);

  const unlockedChapters = computeUnlockedChapters(state, storyData, questData, gs);
  const maxUnlockedChapter = Math.max(...unlockedChapters);
  const liveSet = computeLiveWordSet(questData, vocabPlan, startersVocab);
  const vocabKeys = Object.keys(startersVocab?.words || {});

  const allEntries = [];
  for(const word of vocabKeys){
   const pe = vocabPlan?.words?.[word] || {tier: 'L1', season: 1, chapter: 1, engine: 'combo_delivery', category: 'season1_core'};
   const forms = candidateForms(word, pe);
   const matchedEntity = entityByWord.get(word) || forms.map(f => entityByWord.get(f)).find(Boolean) || null;
   const kind = matchedEntity?.kind || 'vocab';
   const id = matchedEntity?.id || word;
   const raw = matchedEntity?.raw || null;

   const officialThemes = officialWordThemes(word, startersVocab);
   const themes = wordThemes(word, startersVocab, pe);
   const primaryTheme = themes[0] || 'At home';

   const hasForm = set => forms.some(f => set.has(f));
   const collected = hasForm(seen);
   const isMastered = hasForm(mastered);
   const isSingle = hasForm(single);
   const isSpoken = hasForm(spoken);
   const tier = !collected
    ? 'locked'
    : (isMastered || (isSingle && isSpoken))
     ? 'mastered'
     : (isSingle || isSpoken)
      ? 'learned'
      : 'seen';

   const art = matchedEntity
    ? resolveArt(kind, id, raw, questData)
    : {glyph: GLYPH_BY_CATEGORY[pe.category] || '☾', direct: true, isGlyph: true};
   const voice = resolveVoiceKey(kind, id, questData, keySet);
   const sched = schedByWord.get(word) || forms.map(f => schedByWord.get(f)).find(Boolean) || null;
   const dueReason = !sched ? null : sched.isHoldout ? '保留组' : sched.needsClearerContrast ? '需巩固对比' : sched.due ? '今日到期' : null;
   const liveInGame = liveSet.has(word);
   const chapterUnlocked = unlockedChapters.has(pe.chapter);
   // Progressive disclosure for children: show live cards from unlocked chapters, plus any word already collected/seen.
   const unlockedForChild = Boolean((chapterUnlocked && (matchedEntity || (liveInGame && pe.tier !== 'L3'))) || collected);

   allEntries.push({
    word,
    displayWord: displayWord(word),
    id,
    kind,
    label: raw?.name || displayWord(word),
    zhName: raw?.zhName || '',
    pigment: kind === 'color' && !raw?.dimension && !raw?.quantity ? raw.pigment : null,
    theme: primaryTheme,
    themes,
    officialThemes,
    coverageTier: pe.tier,
    season: pe.season,
    chapter: pe.chapter,
    engine: pe.engine,
    category: pe.category,
    aliasOf: pe.aliasOf || null,
    dualAccent: Boolean(pe.dualAccent),
    liveInGame,
    chapterUnlocked,
    unlockedForChild,
    collected,
    tier,
    spoken: isSpoken,
    crossDayStatus: sched?.status || null,
    crossDayLabel: sched?.status === 'cross_day_stable' ? '跨日听辨稳定' : sched?.status === 'needs_practice' ? '建议再练' : null,
    distinctDays: sched?.distinctIndependentDays?.length || 0,
    validContexts: sched?.validContexts?.length || 0,
    dueReason,
    isHoldout: Boolean(sched?.isHoldout),
    art,
    voice
   });
  }

  // Child-facing progressive cards (unlocked chapters only, preventing 482 grey-tile overwhelm!)
  const cards = allEntries.filter(c => c.unlockedForChild);
  const collectedCount = cards.filter(c => c.collected).length;
  const masteredCount = cards.filter(c => c.tier === 'mastered' || c.tier === 'learned').length;
  const totalStarters = startersVocab?.totalWords || vocabKeys.length;

  const emptyBucket = () => ({planned: 0, live: 0, unlocked: 0, collected: 0, mastered: 0});
  const byCoverageTier = {L1: emptyBucket(), L2: emptyBucket(), L3: emptyBucket()};
  const bySeason = {1: emptyBucket(), 2: emptyBucket()};
  let liveInGameCount = 0;
  let totalCollectedAll = 0;
  let totalMasteredAll = 0;

  for(const e of allEntries){
   const b = byCoverageTier[e.coverageTier] || byCoverageTier.L1;
   const sb = bySeason[e.season] || bySeason[1];
   const m = e.tier === 'mastered' || e.tier === 'learned';
   b.planned += 1;
   sb.planned += 1;
   if(e.liveInGame){ b.live += 1; sb.live += 1; liveInGameCount += 1; }
   if(e.unlockedForChild){ b.unlocked += 1; sb.unlocked += 1; }
   if(e.collected){ b.collected += 1; sb.collected += 1; totalCollectedAll += 1; }
   if(m){ b.mastered += 1; sb.mastered += 1; totalMasteredAll += 1; }
  }

  const themeSummaries = (startersVocab?.themes || []).map(theme => {
   const childGroup = cards.filter(c => c.themes.includes(theme));
   const fullGroup = allEntries.filter(c => c.themes.includes(theme));
   return {
    theme,
    zh: THEME_ZH[theme] || theme,
    cards: childGroup,
    allCards: fullGroup,
    collected: childGroup.filter(c => c.collected).length,
    totalActive: childGroup.length,
    totalPlanned: fullGroup.length,
    liveCount: fullGroup.filter(c => c.liveInGame).length,
    masteredAll: fullGroup.filter(c => c.tier === 'mastered' || c.tier === 'learned').length
   };
  });

  const coverageSummary = {
   totalStarters,
   liveInGameCount,
   unlockedCount: cards.length,
   collectedCount: totalCollectedAll,
   masteredCount: totalMasteredAll,
   unlockedChapters: [...unlockedChapters].sort((a, b) => a - b),
   maxUnlockedChapter,
   byCoverageTier,
   bySeason
  };

  return {
   cards,
   allEntries,
   collectedCount,
   masteredCount,
   activeTotal: cards.length,
   totalStarters,
   unlockedChapters: coverageSummary.unlockedChapters,
   maxUnlockedChapter,
   themeSummaries,
   coverageSummary
  };
 }

 function renderInto(container, ctx){
  const {state, questData, storyData, startersVocab, vocabPlan, assessment, voiceKeys, say, sfx, scaffoldOn} = ctx;
  const catalog = buildCatalog(state, questData, startersVocab, assessment, voiceKeys, {storyData, vocabPlan});
  let filter = 'all';

  function paint(){
   container.replaceChildren();
   const banner = document.createElement('div');
   banner.className = 'wb-banner';
   const pct = catalog.activeTotal ? Math.round((catalog.collectedCount / catalog.activeTotal) * 100) : 0;
   const chRange = catalog.maxUnlockedChapter > 1 ? ('第 1–' + catalog.maxUnlockedChapter + ' 章') : '第 1 章';
   banner.innerHTML =
    '<div class="wb-banner-row">' +
     '<div><strong>Starters Sticker Album · 绘本有声集邮册</strong>' +
     '<small lang="zh-CN">已揭封 ' + catalog.collectedCount + ' / ' + catalog.activeTotal + ' 枚已解锁邮票（' + chRange + '）· 独立听懂/说出 ' + catalog.masteredCount + ' 词</small></div>' +
     '<span class="wb-pct">✦ ' + pct + '%</span>' +
    '</div>';
   container.append(banner);

   const filters = document.createElement('div');
   filters.className = 'wb-filters';
   const pillDefs = [
    {id: 'all', label: 'All · 全部 (' + catalog.activeTotal + ')'},
    {id: 'collected', label: 'Collected · 已揭封 (' + catalog.collectedCount + ')'},
    ...catalog.themeSummaries.filter(t => t.totalActive > 0).map(t => ({
     id: t.theme,
     label: t.zh + ' ' + t.collected + '/' + t.totalActive
    }))
   ];
   for(const p of pillDefs){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wb-pill' + (filter === p.id ? ' active' : '');
    btn.textContent = p.label;
    btn.setAttribute('aria-pressed', String(filter === p.id));
    btn.onclick = () => { sfx?.('tap'); filter = p.id; paint(); };
    filters.append(btn);
   }
   container.append(filters);

   const visible = catalog.cards.filter(c => {
    if(filter === 'all') return true;
    if(filter === 'collected') return c.collected;
    return c.themes.includes(filter);
   }).sort((a, b) => Number(b.collected) - Number(a.collected) || a.chapter - b.chapter || a.word.localeCompare(b.word));

   if(!visible.length){
    const empty = document.createElement('p');
    empty.className = 'wb-empty';
    empty.lang = 'zh-CN';
    empty.textContent = '这一分类里的邮票还封在信袋里，开船去送信就能把它们一枚枚揭封！';
    container.append(empty);
   } else {
    const grid = document.createElement('div');
    grid.className = 'wb-grid';
    for(const card of visible){
     const btn = document.createElement('button');
     btn.type = 'button';
     btn.className = 'wb-card wb-' + card.tier;
     btn.dataset.word = card.word;
     btn.dataset.chapter = String(card.chapter);
     btn.disabled = !card.collected;
     btn.setAttribute('aria-label', card.collected ? ('Hear ' + card.displayWord) : ('Locked word ' + card.displayWord));
     const stars = card.tier === 'mastered' ? '★★' : card.tier === 'learned' ? '★' : card.tier === 'seen' ? '●' : '☾';
     const swatch = card.collected && card.pigment ? '<span class="wb-swatch" style="background:' + card.pigment + '" aria-hidden="true"></span>' : '';
     const zh = scaffoldOn && card.collected && card.zhName ? '<small lang="zh-CN">' + card.zhName + '</small>' : '';
     const xday = card.collected && card.crossDayLabel
      ? '<span class="wb-xday wb-xday-' + card.crossDayStatus + '" lang="zh-CN">' + (card.crossDayStatus === 'cross_day_stable' ? '跨日稳' : '再练') + '</span>'
      : '';
     const wordText = card.collected ? card.displayWord : '· · ·';
     const artHtml = card.art?.isGlyph
      ? '<span class="wb-glyph" aria-hidden="true">' + (card.art.glyph || '☾') + '</span>'
      : '<img class="wb-art ' + (card.art.direct ? 'direct' : (card.art.tint || '')) + '" src="' + card.art.src + '" alt="">';
     btn.innerHTML =
      '<span class="wb-tier" aria-hidden="true">' + stars + '</span>' +
      swatch + xday +
      '<span class="wb-frame">' + artHtml + '</span>' +
      '<strong>' + wordText + '</strong>' + zh;
     if(card.collected){
      btn.onclick = () => {
       sfx?.('tap');
       btn.classList.remove('wb-bounce');
       void btn.offsetWidth;
       btn.classList.add('wb-bounce');
       if(card.voice) say?.(card.voice);
      };
     }
     grid.append(btn);
    }
    container.append(grid);
   }

   const hiddenCount = Math.max(0, catalog.totalStarters - catalog.activeTotal);
   const upcomingThemes = catalog.themeSummaries.filter(t => t.totalActive === 0);
   if(filter === 'all' && (upcomingThemes.length || hiddenCount > 0)){
    const soon = document.createElement('div');
    soon.className = 'wb-upcoming';
    if(upcomingThemes.length){
     soon.innerHTML = '<strong lang="zh-CN">航程继续解锁的 Starters 主题：</strong>' +
      upcomingThemes.map(t => '<span>' + t.zh + ' · ' + t.theme + '</span>').join('') +
      '<small class="wb-progressive-note" lang="zh-CN">（其余 ' + hiddenCount + ' 枚词票随章节与第二季「星光群岛」渐进展开）</small>';
    } else {
     soon.innerHTML = '<strong lang="zh-CN">渐进图鉴 · 全部 9 大主题已开启</strong>' +
      '<small class="wb-progressive-note" lang="zh-CN">其余 ' + hiddenCount + ' 枚 Starters 邮票将随第二季「星光群岛」逐章展开，家长可在家长面板查看全部 482 词进度。</small>';
    }
    container.append(soon);
   }
  }
  paint();
 }

 function renderParentOverview(container, ctx){
  const {state, questData, storyData, startersVocab, vocabPlan, assessment, voiceKeys} = ctx;
  const catalog = buildCatalog(state, questData, startersVocab, assessment, voiceKeys, {storyData, vocabPlan});
  const cov = catalog.coverageSummary;

  const section = document.createElement('section');
  section.className = 'parent-vocab-482';
  section.setAttribute('aria-label', 'Starters 482 词全量进度');

  const head = document.createElement('h3');
  head.textContent = 'Starters 482 词全量图鉴 · L1 / L2 / L3 进度';
  section.append(head);

  const summary = document.createElement('p');
  summary.className = 'pv482-summary';
  summary.textContent =
   '总词表 ' + cov.totalStarters + ' 词 · 当前版本已上线 ' + cov.liveInGameCount + ' 词 · ' +
   '孩子已解锁 ' + cov.unlockedCount + ' 词（第 1–' + cov.maxUnlockedChapter + ' 章）· ' +
   '已揭封 ' + cov.collectedCount + ' 词 · 独立掌握 ' + cov.masteredCount + ' 词。';
  section.append(summary);

  const tiersBox = document.createElement('div');
  tiersBox.className = 'pv482-tiers';
  for(const code of ['L1', 'L2', 'L3']){
   const meta = COVERAGE_TIER_META[code];
   const b = cov.byCoverageTier[code];
   const row = document.createElement('div');
   row.className = 'pv482-tier-row';
   row.dataset.tier = code;
   const livePct = b.planned ? Math.round((b.live / b.planned) * 100) : 0;
   const masteredPct = b.planned ? Math.round((b.mastered / b.planned) * 100) : 0;
   row.innerHTML =
    '<div class="pv482-tier-head">' +
     '<strong>' + meta.label + '</strong>' +
     '<span>掌握 <b>' + b.mastered + '</b> · 上线 ' + b.live + ' / ' + b.planned + '</span>' +
    '</div>' +
    '<div class="pv482-bar" title="' + meta.desc + '">' +
     '<div class="pv482-bar-live" style="width:' + livePct + '%"></div>' +
     '<div class="pv482-bar-mastered" style="width:' + masteredPct + '%"></div>' +
    '</div>';
   tiersBox.append(row);
  }
  section.append(tiersBox);

  const themesBox = document.createElement('div');
  themesBox.className = 'pv482-themes';
  for(const t of catalog.themeSummaries){
   const chip = document.createElement('div');
   chip.className = 'pv482-theme-chip';
   chip.innerHTML =
    '<span>' + t.zh + '</span>' +
    '<b>' + t.masteredAll + '/' + t.liveCount + ' · 共' + t.totalPlanned + '</b>';
   themesBox.append(chip);
  }
  section.append(themesBox);

  // Collapsible full 482-word inspector for parents
  let expanded = false;
  let tierFilter = 'all';
  let themeFilter = 'all';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'pv482-toggle-btn';
  toggleBtn.textContent = '展开查看全量 482 词明细（按 L1/L2/L3 与 9 大主题）';

  const drawer = document.createElement('div');
  drawer.className = 'pv482-drawer';
  drawer.hidden = true;

  function renderDrawer(){
   drawer.replaceChildren();
   const controls = document.createElement('div');
   controls.className = 'pv482-controls';

   for(const code of ['all', 'L1', 'L2', 'L3']){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pv482-chip' + (tierFilter === code ? ' active' : '');
    b.dataset.tierFilter = code;
    b.textContent = code === 'all' ? ('全部 (' + cov.totalStarters + ')') : (code + ' (' + cov.byCoverageTier[code].planned + ')');
    b.onclick = () => { tierFilter = code; renderDrawer(); };
    controls.append(b);
   }

   const themeSel = document.createElement('select');
   themeSel.setAttribute('aria-label', '按 Starters 主题筛选');
   themeSel.add(new Option('全部 9 大主题', 'all'));
   for(const t of catalog.themeSummaries){
    themeSel.add(new Option(t.zh + ' · ' + t.theme + ' (' + t.totalPlanned + ')', t.theme));
   }
   themeSel.value = themeFilter;
   themeSel.onchange = () => { themeFilter = themeSel.value; renderDrawer(); };
   controls.append(themeSel);
   drawer.append(controls);

   const filtered = catalog.allEntries.filter(e => {
    if(tierFilter !== 'all' && e.coverageTier !== tierFilter) return false;
    if(themeFilter !== 'all' && !e.themes.includes(themeFilter)) return false;
    return true;
   }).sort((a, b) => a.chapter - b.chapter || a.word.localeCompare(b.word));

   const countLine = document.createElement('p');
   countLine.className = 'pv482-count';
   countLine.textContent = '当前筛选共 ' + filtered.length + ' 词（绿：独立掌握 · 琥珀：已揭封/已上线 · 灰：第二季待开放）';
   drawer.append(countLine);

   const list = document.createElement('div');
   list.className = 'pv482-word-list';
   for(const e of filtered){
    const pill = document.createElement('span');
    const stateCls = (e.tier === 'mastered' || e.tier === 'learned')
     ? 'is-mastered'
     : e.collected
      ? 'is-seen'
      : e.liveInGame
       ? 'is-live'
       : 'is-planned';
    pill.className = 'pv482-word ' + stateCls;
    pill.dataset.word = e.word;
    pill.dataset.tier = e.coverageTier;
    pill.title = e.word + ' · ' + e.coverageTier + ' · Ch' + e.chapter + ' (' + (e.liveInGame ? '已上线' : '第二季规划') + ')';
    pill.innerHTML =
     '<em>' + e.coverageTier + '</em>' +
     '<span>' + e.displayWord + '</span>' +
     '<small>Ch' + e.chapter + '</small>';
    list.append(pill);
   }
   drawer.append(list);
  }

  toggleBtn.onclick = () => {
   expanded = !expanded;
   drawer.hidden = !expanded;
   toggleBtn.textContent = expanded ? '收起 482 词明细' : '展开查看全量 482 词明细（按 L1/L2/L3 与 9 大主题）';
   if(expanded) renderDrawer();
  };

  section.append(toggleBtn, drawer);
  container.append(section);
  return catalog;
 }

 const api = {
  THEME_ZH,
  COVERAGE_TIER_META,
  resolveVoiceKey,
  computeUnlockedChapters,
  buildCatalog,
  renderInto,
  renderParentOverview
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.WordbookView = api;
})(typeof window !== 'undefined' ? window : globalThis);
