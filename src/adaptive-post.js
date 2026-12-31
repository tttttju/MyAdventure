'use strict';
(function(global){
 // Adaptive Daily Post 2.0: cross-chapter personalized express route builder
 // combining error diagnosis, spaced-repetition overdue days, and context mastery.
 const DOCK_SLOTS = [
  {mapPos: [17, 56], pin: {landscape: [17, 38], portrait: [17, 38]}},
  {mapPos: [40, 56], pin: {landscape: [40, 38], portrait: [40, 38]}},
  {mapPos: [62, 56], pin: {landscape: [62, 38], portrait: [62, 38]}},
  {mapPos: [84, 56], pin: {landscape: [84, 38], portrait: [84, 38]}}
 ];

 function dateKey(){
  return new Date().toLocaleDateString('sv-SE');
 }

 function dayNum(isoDate){
  return Date.parse(isoDate + 'T00:00:00Z') / 86400000;
 }

 function rankWordPriorities(state, questData, diag, today = dateKey()){
  const scores = new Map();
  const addScore = (word, delta, reason) => {
   const w = String(word || '').toLowerCase().trim();
   if(!w) return;
   const row = scores.get(w) || {word: w, score: 0, reasons: new Set()};
   row.score += delta;
   if(reason) row.reasons.add(reason);
   scores.set(w, row);
  };

  // 1. Weak words from error diagnosis get top priority
  for(const [idx, w] of (diag?.weakWords || []).entries()){
   addScore(w, Math.max(4, 10 - idx), 'weak');
  }

  // 2. Spaced-repetition overdue boost & single-context consolidation boost
  const todayDay = dayNum(today);
  const wordStats = new Map();
  for(const obs of state?.observations || []){
   if(obs.skill !== 'listen' || obs.level === 'paired_practice' || !obs.time) continue;
   const d = new Date(obs.time);
   if(!Number.isFinite(d.getTime())) continue;
   const obsDay = dayNum(d.toLocaleDateString('sv-SE'));
   const words = obs.target ? [obs.target.color, obs.target.item] : [obs.word];
   for(const raw of words.filter(Boolean)){
    const w = String(raw).toLowerCase();
    const st = wordStats.get(w) || {lastDay: obsDay, streak: 0, contexts: new Set()};
    if(obsDay >= st.lastDay){
     if(obs.level === 'independent'){
      st.streak = st.lastDay === obsDay ? Math.max(1, st.streak) : st.streak + 1;
      st.contexts.add((obs.questId || '') + ':' + (obs.person || ''));
     } else {
      st.streak = 0;
     }
     st.lastDay = obsDay;
    }
    wordStats.set(w, st);
   }
  }

  for(const [w, st] of wordStats.entries()){
   const gap = [1, 3, 7, 14][Math.min(st.streak, 3)];
   const overdue = todayDay - st.lastDay - gap;
   if(overdue >= 0) addScore(w, 3 + Math.min(6, overdue), 'overdue');
   if(st.contexts.size === 1) addScore(w, 2, 'single_context');
  }

  return [...scores.values()]
   .map(r => ({word: r.word, score: r.score, reasons: [...r.reasons]}))
   .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
 }

 function buildContrastChoices(sourceQuest, target, shuffle, draw, person = null){
  const mb = typeof require === 'function' ? (() => { try { return require('./mailbag.js'); } catch { return global.Mailbag; } })() : global.Mailbag;
  if(mb?.choices){
   try { return mb.choices(sourceQuest, target, shuffle, draw, {person}); } catch {}
  }
  const otherItem = (sourceQuest.candidates || []).filter(c => c.color === target.color && c.item !== target.item);
  const otherAttr = (sourceQuest.candidates || []).filter(c => c.item === target.item && c.color !== target.color);
  const pool = [target];
  if(otherItem.length) pool.push(draw(otherItem));
  if(otherAttr.length) pool.push(draw(otherAttr));
  return shuffle(pool);
 }

 function randomShuffle(arr){
  const list = [...arr];
  for(let i = list.length - 1; i > 0; i--){
   const j = Math.floor(Math.random() * (i + 1));
   [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
 }

 function buildHoldoutSet(state, options = {}){
  return new Set([
   ...(Array.isArray(state?.familyHoldout) ? state.familyHoldout : []),
   ...(Array.isArray(options.holdoutWords) ? options.holdoutWords : [])
  ].map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
 }

 function wordHitsHoldout(word, holdoutSet){
  if(!holdoutSet?.size || !word) return false;
  const w = String(word).toLowerCase().trim().replace(/_/g, ' ');
  if(!w) return false;
  if(holdoutSet.has(w)) return true;
  for(const h of holdoutSet){
   if(h === w) return true;
   const parts = h.split(':');
   if(parts.length === 3 && parts[1] === w) return true;
  }
  return false;
 }

 function anyHitsHoldout(words, holdoutSet){
  if(!holdoutSet?.size) return false;
  for(const w of words || []) if(wordHitsHoldout(w, holdoutSet)) return true;
  return false;
 }

 const TRAIT_ALL_WORDS = {
  three_eyes: ['three', 'eye', 'eyes'],
  big_ears: ['big', 'ear', 'ears'],
  long_hair: ['long', 'hair'],
  big_nose: ['big', 'nose']
 };

 function extractClueTokens(text){
  const clean = String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if(!clean) return [];
  const raw = clean.split(' ');
  const out = new Set(raw);
  for(const w of raw){
   if(w.length > 3 && w.endsWith('s')) out.add(w.slice(0, -1));
  }
  return [...out];
 }

 function buildMixedExpress(state, questData, options = {}){
  const {
   diag = null,
   today = dateKey(),
   maxStops = 3,
   shuffle = randomShuffle,
   draw = arr => arr[Math.floor(Math.random() * arr.length)]
  } = options;

  const done = new Set(state?.completedQuests || []);
  const eligible = (questData?.quests || []).filter(q => q.mode === 'combo_delivery' && done.has(q.id));
  if(eligible.length < 2) return null;

  const holdoutSet = buildHoldoutSet(state, options);
  const priorities = rankWordPriorities(state, questData, diag, today);
  const scoreMap = new Map(priorities.map(p => [p.word, p.score]));

  // Score every (quest, resident, candidate) stop, strictly excluding any familyHoldout word from target AND 4-choice grid!
  const stopPool = [];
  for(const q of eligible){
   for(const person of q.residents || []){
    if(wordHitsHoldout(person, holdoutSet)) continue;
    const requestable = (q.candidates || []).filter(c => !q.targetItems || (q.colors || []).includes(c.color));
    for(const cand of requestable){
     if(anyHitsHoldout([cand.id, cand.item, cand.color], holdoutSet)) continue;
     const msgKey = q.voices?.messages?.[person]?.[cand.id];
     const ansKey = q.voices?.answers?.[cand.id];
     if(!msgKey || !ansKey) continue;
     const choices = buildContrastChoices(q, cand, shuffle, draw, person);
     if(choices.some(ch => anyHitsHoldout([ch.id, ch.item, ch.color], holdoutSet))) continue;
     const score = (scoreMap.get(cand.color) || 0) + (scoreMap.get(cand.item) || 0) + (scoreMap.get(person) || 0);
     stopPool.push({quest: q, person, cand, choices, score, msgKey, ansKey});
    }
   }
  }
  if(!stopPool.length) return null;

  stopPool.sort((a, b) => b.score - a.score);

  const chosen = [];
  const usedResidents = new Set();
  const usedQuests = new Set();
  const usedCandIds = new Set();

  // Pass 1: prefer stops from distinct completed quests, distinct residents, and NEVER duplicate the same exact order!
  for(const stop of stopPool){
   if(chosen.length >= maxStops) break;
   if(usedResidents.has(stop.person) || usedQuests.has(stop.quest.id) || usedCandIds.has(stop.cand.id)) continue;
   chosen.push(stop);
   usedResidents.add(stop.person);
   usedQuests.add(stop.quest.id);
   usedCandIds.add(stop.cand.id);
  }
  // Pass 2: fill remaining stops with distinct residents AND distinct orders (never Bird & Frog both requesting Pink dress!)
  for(const stop of stopPool){
   if(chosen.length >= maxStops) break;
   if(usedResidents.has(stop.person) || usedCandIds.has(stop.cand.id)) continue;
   chosen.push(stop);
   usedResidents.add(stop.person);
   usedQuests.add(stop.quest.id);
   usedCandIds.add(stop.cand.id);
  }
  if(chosen.length < 2) return null;

  const residents = chosen.map(s => s.person);
  const requests = {};
  const comboChoices = {};
  const candidatesById = new Map();
  const messages = {};
  const answers = {};
  const destinations = {};
  const thanks = {};
  const dockSlots = {};
  const focusWords = new Set();

  for(const [idx, stop] of chosen.entries()){
   const {quest: q, person, cand} = stop;
   const choices = stop.choices || buildContrastChoices(q, cand, shuffle, draw, person);
   requests[person] = cand.id;
   comboChoices[person] = choices;
   messages[person] = {};
   for(const c of choices){
    candidatesById.set(c.id, c);
    if(q.voices?.messages?.[person]?.[c.id]) messages[person][c.id] = q.voices.messages[person][c.id];
    if(q.voices?.answers?.[c.id]) answers[c.id] = q.voices.answers[c.id];
   }
   messages[person][cand.id] = stop.msgKey;
   answers[cand.id] = stop.ansKey;
   destinations[person] = q.voices?.destinations?.[person] || person;
   thanks[person] = q.voices?.thanks?.[person] || (person + '-thanks');
   dockSlots[person] = DOCK_SLOTS[idx % DOCK_SLOTS.length];
   if(scoreMap.get(cand.color)) focusWords.add(cand.color);
   if(scoreMap.get(cand.item)) focusWords.add(cand.item);
  }

  const focusList = [...focusWords];
  const sourceQuests = [...usedQuests];
  const focusText = focusList.length ? focusList.slice(0, 4).join(', ') : residents.join(', ');

  const adaptiveQuest = {
   id: 'adaptive-express',
   name: 'Daily Express 2.0',
   mode: 'adaptive_mix',
   region: 'upriver',
   tallyUnit: 'express',
   item: chosen[0].cand.item,
   residents,
   colors: [...new Set([...candidatesById.values()].map(c => c.color))],
   candidates: [...candidatesById.values()],
   dockSlots,
   sourceQuests,
   focusWords: focusList,
   voices: {
    messages,
    answers,
    destinations,
    thanks,
    load: 'combo-load',
    zhLoad: 'zh-combo-load',
    mail: 'dock-0-mail',
    zhMail: 'zh-dock-0-mail',
    complete: 'dock-0-done',
    zhComplete: 'zh-dock-0-done'
   },
   mailCopy: [
    'Daily Express 2.0',
    'A custom cross-chapter mailbag is ready! Open a letter and listen closely.',
    '跨章节定制急件来啦！拆开一封信，仔细听听朋友需要什么。'
   ],
   completeCopy: [
    'Daily Express delivered!',
    'You sailed across chapters and nailed every parcel!',
    '跨章节定制急件全部送达！复习大成功！'
   ]
  };

  return {adaptiveQuest, requests, comboChoices, focusWords: focusList, sourceQuests};
 }

 function startAdaptiveExpress(state, questData, options = {}){
  const built = buildMixedExpress(state, questData, options);
  if(!built) return null;
  const {adaptiveQuest, requests, comboChoices, focusWords, sourceQuests} = built;
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  const runId = Math.max(Date.now(), prevId + 1);
  const returnQuest = state.dailyReview?.returnQuest || state.revisitReturnQuest || state.questId;

  return {
   ...state,
   questId: adaptiveQuest.id,
   adaptiveQuest,
   item: adaptiveQuest.item,
   requests,
   comboChoices,
   letterOrder: null,
   routeAttempts: {},
   unlockedResidents: [...new Set([...(state.unlockedResidents || []), ...adaptiveQuest.residents])],
   sender: null,
   dest: null,
   cargo: null,
   phase: 'mail',
   crossing: null,
   bagRun: null,
   dailyReview: {
    date: options.today || dateKey(),
    runId,
    questId: adaptiveQuest.id,
    adaptive: true,
    focusWords,
    sourceQuests,
    challenge: false,
    returnQuest
   },
   heard: {},
   played: {},
   help: {},
   exposed: {},
   corrected: {},
   playbackFailed: {},
   operationHelp: {},
   speechHelp: 0
  };
 }

 function findQuestionForTarget(target, state, questData, options = {}){
  const gs = typeof require === 'function' ? (() => { try { return require('./state.js'); } catch { return global.GameState; } })() : global.GameState;
  const mb = typeof require === 'function' ? (() => { try { return require('./mailbag.js'); } catch { return global.Mailbag; } })() : global.Mailbag;
  const ss = typeof require === 'function' ? (() => { try { return require('./scene-search.js'); } catch { return global.SceneSearch; } })() : global.SceneSearch;
  const {
   requireRecordedVoice = false,
   pendingVoiceKeys = null,
   voiceKeys = null,
   shuffle = randomShuffle,
   draw = arr => arr[Math.floor(Math.random() * arr.length)],
   usedResidents = new Set(),
   usedOrders = new Set(),
   seenContexts = null,
   sched = null,
   today = dateKey()
  } = options;
  const holdoutSet = options.holdoutSet instanceof Set ? options.holdoutSet : buildHoldoutSet(state, options);

  // Build seen semantic contexts from prior independent/recent observations for P1-2 novel-context preference
  const knownContexts = new Set(seenContexts || []);
  if(!seenContexts && Array.isArray(state?.observations)){
   for(const obs of state.observations){
    if(!obs || obs.skill !== 'listen' || obs.legacyEvidence || obs.isPreview || obs.isReplay) continue;
    if(obs.target?.id) knownContexts.add('combo_delivery:' + String(obs.target.id).toLowerCase());
    if(obs.target?.guest && obs.target?.trait) knownContexts.add('preposition_search:' + obs.target.guest + ':' + obs.target.trait);
    else if(obs.target?.place && obs.target?.timeSlot) knownContexts.add('preposition_search:' + obs.target.place + ':' + obs.target.timeSlot);
    else if(obs.target?.resident && obs.target?.action) knownContexts.add('preposition_search:' + obs.target.resident + ':' + obs.target.action);
    else if(obs.target?.spotId && obs.target?.item) knownContexts.add('preposition_search:' + obs.target.item + '@' + obs.target.spotId);
    if(obs.mode === 'multi_basket' && obs.challengeId) knownContexts.add('multi_basket:' + String(obs.challengeId).split(':')[0]);
    if(['near_far_desk', 'who_whose_mail', 'dialogue_reply'].includes(obs.mode) && obs.challengeId){
     knownContexts.add(obs.mode + ':' + String(obs.challengeId).toLowerCase());
    }
   }
  }
  if(Array.isArray(sched?.validContexts)){
   for(const c of sched.validContexts) knownContexts.add(c);
  }

  const isVoicePlayable = key => {
   if(!key) return false;
   if(voiceKeys && !voiceKeys.has(key)) return false;
   if(requireRecordedVoice && pendingVoiceKeys && pendingVoiceKeys.has(key)) return false;
   return true;
  };

  let hadUnlockedQuest = false;
  let sawMissingVoice = false;
  const candidates = [];
  const daySeed = Number(String(today || '').replace(/\D/g, '').slice(-4)) || 0;
  const traitWordMap = {three_eyes: 'eye', big_ears: 'ear', long_hair: 'hair', big_nose: 'nose'};
  const countWordMap = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five'};

  const normTerm = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
  const targetAliases = new Set([
   normTerm(target.baseWord || target.word),
   normTerm(target.word),
   ...((target.aliases || []).map(normTerm))
  ].filter(Boolean));
  if(String(target.baseWord || target.word || '').includes('/')){
   String(target.baseWord || target.word).split('/').forEach(p => targetAliases.add(normTerm(p)));
  }
  const matchesTargetTerm = val => {
   const n = normTerm(val);
   if(!n) return false;
   if(targetAliases.has(n)) return true;
   if(n.endsWith('s') && targetAliases.has(n.slice(0, -1))) return true;
   return false;
  };
  const matchesTargetInText = text => {
   const clean = normTerm(text);
   if(!clean) return false;
   for(const term of targetAliases){
    if(term.length < 2) continue;
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if(new RegExp('(?:^|\\b)' + esc + '(?:\\b|$)').test(clean)) return true;
   }
   return false;
  };

  for(const qid of target.contexts || []){
   const q = (questData?.quests || []).find(item => item.id === qid);
   if(!q) continue;
   const unlocked = gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, q.id) : (state?.completedQuests || []).includes(q.id);
   if(!unlocked) continue;
   hadUnlockedQuest = true;

   if(q.mode === 'all_residents' || q.mode === 'review_single'){
    const residents = (q.residents || []).filter(p => !wordHitsHoldout(p, holdoutSet));
    const colors = (q.colors || []).filter(c => !wordHitsHoldout(c, holdoutSet));
    if(wordHitsHoldout(q.item, holdoutSet)) continue;
    const itemMatch = matchesTargetTerm(q.item);
    for(const person of residents){
     const resEntry = questData?.residents?.[person];
     const personMatch = matchesTargetTerm(person) || matchesTargetTerm(resEntry?.vocabWord) || matchesTargetTerm(resEntry?.name);
     for(const color of colors){
      const colorMatch = matchesTargetTerm(color);
      if(!itemMatch && !personMatch && !colorMatch) continue;
      const msgKey = person + '-' + color + '-' + q.item;
      const ansKey = color + '-' + q.item;
      if(!isVoicePlayable(msgKey)){
       sawMissingVoice = true;
       continue;
      }
      const orderKey = 'single:' + q.id + ':' + person + ':' + color + '-' + q.item;
      const ctxKey = 'single:' + color + '-' + q.item;
      const score = (usedOrders.has(orderKey) ? -100 : 100) + (knownContexts.has(ctxKey) ? 0 : 40) + (usedResidents.has(person) ? 0 : 12);
      candidates.push({
       score,
       orderKey,
       ctxKey,
       question: {
        kind: q.mode,
        targetId: target.id,
        questId: q.id,
        quest: q,
        person,
        color,
        item: q.item,
        msgKey,
        ansKey,
        orderKey,
        contextKey: ctxKey
       }
      });
     }
    }
   } else if(q.mode === 'combo_delivery'){
    const reqPool = (mb?.requestableCandidates ? mb.requestableCandidates(q) : (q.candidates || [])).filter(c =>
     !anyHitsHoldout([c.id, c.item, c.color], holdoutSet)
    );
    const isAttrSense = ['color', 'dimension', 'quantity'].includes(target.sense);
    const isItemSense = ['noun', 'fruit'].includes(target.sense);
    const residents = (q.residents || []).filter(p => !wordHitsHoldout(p, holdoutSet));
    for(const person of residents){
     const resEntry = questData?.residents?.[person];
     const residentMatches = matchesTargetTerm(person) || matchesTargetTerm(resEntry?.vocabWord) || matchesTargetTerm(resEntry?.name);
     const matching = reqPool.filter(c => {
      if(residentMatches && !isAttrSense && !isItemSense) return true;
      const itemEntry = questData?.items?.[c.item];
      const colorEntry = questData?.colors?.[c.color];
      const cMatch = matchesTargetTerm(c.color) || matchesTargetTerm(colorEntry?.vocabWord);
      const iMatch = matchesTargetTerm(c.item) || matchesTargetTerm(itemEntry?.vocabWord);
      if(isAttrSense) return cMatch;
      if(isItemSense) return iMatch || residentMatches;
      return cMatch || iMatch || residentMatches;
     });
     for(const cand of matching){
      const msgKey = q.voices?.messages?.[person]?.[cand.id];
      const ansKey = q.voices?.answers?.[cand.id];
      if(!isVoicePlayable(msgKey) || !isVoicePlayable(ansKey)){
       sawMissingVoice = true;
       continue;
      }
      const choices = buildContrastChoices(q, cand, shuffle, draw, person);
      if(mb?.isTestableCombo && !mb.isTestableCombo(choices, q, person)) continue;
      // Strictly exclude holdout words from ALL 4 grid choices so 7-day holdout words receive zero visual/label exposure!
      if(choices.some(ch => anyHitsHoldout([ch.id, ch.item, ch.color], holdoutSet))) continue;
      const orderKey = 'combo:' + q.id + ':' + cand.id;
      const ctxKey = 'combo_delivery:' + cand.id.toLowerCase();
      const isNovelContext = !knownContexts.has(ctxKey);
      const isUnusedOrder = !usedOrders.has(orderKey);
      const isUnusedResident = !usedResidents.has(person);
      const isSecondPairing = q.id !== target.firstQuest || (target.knownPairings || []).indexOf(cand.id) > 0;
      const score =
       (isUnusedOrder ? 100 : -100) +
       (isNovelContext ? 40 : 0) +
       (isSecondPairing ? 10 : 0) +
       (isUnusedResident ? 12 : 0) +
       (((daySeed + candidates.length) % 7) * 0.1);
      candidates.push({
       score,
       orderKey,
       ctxKey,
       question: {
        kind: 'combo_delivery',
        targetId: target.id,
        questId: q.id,
        quest: q,
        person,
        cand,
        choices,
        msgKey,
        ansKey,
        orderKey,
        contextKey: ctxKey
       }
      });
     }
    }
   } else if(q.mode === 'multi_basket'){
    for(const round of q.rounds || []){
     const orderWords = (round.order || []).flatMap(o => {
      const itemEntry = questData?.items?.[o.item];
      return [o.item, itemEntry?.vocabWord, countWordMap[o.count], o.quantifier].filter(Boolean);
     });
     const roundMeta = [round.meal, round.resident, questData?.residents?.[round.resident]?.vocabWord].filter(Boolean);
     const matches = [...orderWords, ...roundMeta].some(matchesTargetTerm) || matchesTargetInText(round.promptEn);
     if(!matches) continue;
     // Strictly reject basket round if ANY ordered food, shelf distractor, quantity, or resident hits family holdout!
     if(anyHitsHoldout([...orderWords, ...(round.shelf || []), round.resident, round.meal], holdoutSet)) continue;
     const voices = round.voices || [];
     if(!voices.length || !voices.every(isVoicePlayable)){
      sawMissingVoice = true;
      continue;
     }
     const orderKey = 'basket:' + q.id + ':' + round.id;
     const ctxKey = 'multi_basket:' + round.id;
     const isNovelContext = !knownContexts.has(ctxKey);
     const isUnusedOrder = !usedOrders.has(orderKey);
     const isUnusedResident = !usedResidents.has(round.resident);
     // P1-2: Multi-basket is a genuine cross-mode transfer context for fruit & numbers (1/2) -> bonus over repeating combo!
     const score =
      (isUnusedOrder ? 100 : -100) +
      (isNovelContext ? 40 : 0) +
      16 +
      (isUnusedResident ? 12 : 0);
     candidates.push({
      score,
      orderKey,
      ctxKey,
      question: {
       kind: 'multi_basket',
       targetId: target.id,
       questId: q.id,
       quest: q,
       person: round.resident,
       roundId: round.id,
       round,
       voices,
       orderKey,
       contextKey: ctxKey
      }
     });
    }
   } else if(q.mode === 'preposition_search'){
    const variantIds = new Set((q.variants || []).map(v => v.id));
    const allRounds = [...(q.rounds || []), ...(q.variants || [])];
    for(const round of allRounds){
     const tgt = (round.placements || []).find(p => p.spotId === round.targetSpotId);
     const spot = (q.spots || []).find(s => s.id === round.targetSpotId);
     const prep = String(spot?.preposition || tgt?.preposition || '').replace(/_/g, ' ');
     const traitWord = tgt?.trait ? (traitWordMap[tgt.trait] || '') : '';
     const traitWords = tgt?.trait ? (TRAIT_ALL_WORDS[tgt.trait] || [traitWordMap[tgt.trait]].filter(Boolean)) : [];
     const enrichedTgt = tgt ? {...tgt, landmark: spot?.landmark || tgt.landmark, preposition: spot?.preposition || tgt.preposition} : null;
     const clueTokens = enrichedTgt && ss?.formatClueEn ? extractClueTokens(ss.formatClueEn(enrichedTgt, q, questData)) : [];
     const spotIdTokens = String(spot?.id || '').split(/[-_]+/).filter(Boolean);
     const targetWords = [tgt?.item, questData?.items?.[tgt?.item]?.vocabWord, prep, spot?.landmark, ...spotIdTokens, tgt?.action, tgt?.resident, questData?.residents?.[tgt?.resident]?.vocabWord, tgt?.place, tgt?.timeSlot, tgt?.guest, tgt?.itemState, tgt?.state, round.room, ...traitWords, ...clueTokens].filter(Boolean);
     const placementExtraWords = (round.placements || []).flatMap(p => [p.action, p.item, p.itemState, p.state].filter(Boolean));
     const matched = Boolean(tgt) && (
      matchesTargetTerm(tgt.item) ||
      matchesTargetInText(tgt.item) ||
      matchesTargetTerm(questData?.items?.[tgt.item]?.vocabWord) ||
      matchesTargetTerm(prep) ||
      matchesTargetTerm(spot?.landmark) ||
      spotIdTokens.some(matchesTargetTerm) ||
      matchesTargetTerm(tgt.action) ||
      matchesTargetTerm(tgt.resident) ||
      matchesTargetTerm(questData?.residents?.[tgt.resident]?.vocabWord) ||
      matchesTargetTerm(tgt.place) ||
      matchesTargetTerm(tgt.timeSlot) ||
      matchesTargetTerm(tgt.guest) ||
      matchesTargetTerm(tgt.itemState) ||
      matchesTargetTerm(tgt.state) ||
      matchesTargetTerm(round.room) ||
      matchesTargetTerm(traitWord) ||
      placementExtraWords.some(matchesTargetTerm)
     );
     if(!matched) continue;
     // Strictly reject search round if ANY spoken clue token, compound modifier (three/long/big), OR scene placement hits family holdout!
     const placementWords = (round.placements || []).flatMap(p => {
      const sp = (q.spots || []).find(s => s.id === p.spotId);
      const pr = String(sp?.preposition || p.preposition || '').replace(/_/g, ' ');
      const tws = p.trait ? (TRAIT_ALL_WORDS[p.trait] || [traitWordMap[p.trait]].filter(Boolean)) : [];
      return [p.item, pr, sp?.landmark, p.action, p.resident, p.place, p.timeSlot, p.guest, ...tws].filter(Boolean);
     });
     if(anyHitsHoldout([...targetWords, ...placementWords], holdoutSet)) continue;
     if(!isVoicePlayable(round.voiceKey)){
      sawMissingVoice = true;
      continue;
     }
     if(ss?.validateRound && !ss.validateRound(round, q, questData).valid) continue;
     const isVariant = variantIds.has(round.id);
     const orderKey = 'search:' + q.id + ':' + round.id;
     const ctxKey = tgt.guest && tgt.trait
      ? ('preposition_search:' + tgt.guest + ':' + tgt.trait)
      : tgt.place && tgt.timeSlot
       ? ('preposition_search:' + tgt.place + ':' + tgt.timeSlot)
       : tgt.resident && tgt.action
        ? ('preposition_search:' + tgt.resident + ':' + tgt.action)
        : ('preposition_search:' + tgt.item + '@' + tgt.spotId);
     const isNovelContext = !knownContexts.has(ctxKey);
     const isUnusedOrder = !usedOrders.has(orderKey);
     // P1-2: Prefer transferable variants (new pairing/context) over repeating the base mainline round!
     const score =
      (isUnusedOrder ? 100 : -100) +
      (isNovelContext ? 40 : 0) +
      (isVariant ? 20 : 0) +
      (((daySeed + candidates.length) % 5) * 0.1);
     candidates.push({
      score,
      orderKey,
      ctxKey,
      question: {
       kind: 'preposition_search',
       targetId: target.id,
       questId: q.id,
       quest: q,
       roundId: round.id,
       round,
       isVariant,
       voiceKey: round.voiceKey,
       orderKey,
       contextKey: ctxKey
      }
     });
    }
   } else if(q.mode === 'near_far_desk'){
    for(const round of q.rounds || []){
     const spotWords = (round.spots || []).flatMap(s => [s.item, s.color, s.zone, s.label].filter(Boolean));
     const roundWords = [...(round.targetWords || []), round.item, round.taskKind, ...spotWords].filter(Boolean);
     const matched = roundWords.some(matchesTargetTerm) || matchesTargetInText(round.promptEn);
     if(!matched) continue;
     if(anyHitsHoldout([...roundWords, ...extractClueTokens(round.promptEn)], holdoutSet)) continue;
     if(round.voiceKey && !isVoicePlayable(round.voiceKey)){
      sawMissingVoice = true;
      continue;
     }
     const orderKey = 'desk:' + q.id + ':' + round.id;
     const ctxKey = 'near_far_desk:' + round.id;
     const score = (usedOrders.has(orderKey) ? -100 : 100) + (knownContexts.has(ctxKey) ? 0 : 40);
     candidates.push({
      score,
      orderKey,
      ctxKey,
      question: {
       kind: 'near_far_desk',
       targetId: target.id,
       questId: q.id,
       quest: q,
       roundId: round.id,
       round,
       voiceKey: round.voiceKey || null,
       orderKey,
       contextKey: ctxKey
      }
     });
    }
   } else if(q.mode === 'who_whose_mail'){
    for(const round of q.rounds || []){
     const mbWords = (round.mailboxes || []).flatMap(m => [m.role, m.mood, m.group, m.name, m.label].filter(Boolean));
     const roundWords = [...(round.targetWords || []), round.item, round.pronoun, round.questionWord, ...mbWords].filter(Boolean);
     const matched = roundWords.some(matchesTargetTerm) || matchesTargetInText(round.promptEn);
     if(!matched) continue;
     if(anyHitsHoldout([...roundWords, ...extractClueTokens(round.promptEn)], holdoutSet)) continue;
     if(round.voiceKey && !isVoicePlayable(round.voiceKey)){
      sawMissingVoice = true;
      continue;
     }
     const orderKey = 'who_whose:' + q.id + ':' + round.id;
     const ctxKey = 'who_whose_mail:' + round.id;
     const score = (usedOrders.has(orderKey) ? -100 : 100) + (knownContexts.has(ctxKey) ? 0 : 40);
     candidates.push({
      score,
      orderKey,
      ctxKey,
      question: {
       kind: 'who_whose_mail',
       targetId: target.id,
       questId: q.id,
       quest: q,
       roundId: round.id,
       round,
       voiceKey: round.voiceKey || null,
       orderKey,
       contextKey: ctxKey
      }
     });
    }
   } else if(q.mode === 'dialogue_reply'){
    for(const round of q.rounds || []){
     const optWords = (round.options || []).flatMap(o => [...(o.keywords || []), ...extractClueTokens(o.text)]);
     const roundWords = [...(round.targetWords || []), round.speaker, ...optWords].filter(Boolean);
     const matched = roundWords.some(matchesTargetTerm) || matchesTargetInText(round.promptEn);
     if(!matched) continue;
     if(anyHitsHoldout([...roundWords, ...extractClueTokens(round.promptEn)], holdoutSet)) continue;
     if(round.voiceKey && !isVoicePlayable(round.voiceKey)){
      sawMissingVoice = true;
      continue;
     }
     const orderKey = 'dialogue:' + q.id + ':' + round.id;
     const ctxKey = 'dialogue_reply:' + round.id;
     const score = (usedOrders.has(orderKey) ? -100 : 100) + (knownContexts.has(ctxKey) ? 0 : 40);
     candidates.push({
      score,
      orderKey,
      ctxKey,
      question: {
       kind: 'dialogue_reply',
       targetId: target.id,
       questId: q.id,
       quest: q,
       roundId: round.id,
       round,
       voiceKey: round.voiceKey || null,
       orderKey,
       contextKey: ctxKey
      }
     });
    }
   }
  }

  if(candidates.length){
   candidates.sort((a, b) => b.score - a.score);
   return {ok: true, question: candidates[0].question};
  }
  if(!hadUnlockedQuest) return {ok: false, reason: 'locked'};
  if(sawMissingVoice) return {ok: false, reason: 'missing_voice'};
  return {ok: false, reason: 'no_valid_question'};
 }

 function selectReviewTargets(state, questData, options = {}){
  const gs = typeof require === 'function' ? (() => { try { return require('./state.js'); } catch { return global.GameState; } })() : global.GameState;
  const today = options.today || dateKey();
  const maxTargets = Math.max(1, Math.min(3, Number(options.maxTargets) || 3));
  const schedules = options.schedules || (gs?.computeTargetSchedules ? gs.computeTargetSchedules(state, questData, today, options) : {});
  const catalog = Array.isArray(questData?.learningTargets) ? questData.learningTargets : [];
  const holdoutSet = buildHoldoutSet(state, options);

  const dueEntries = [];
  const fallbackEntries = [];
  const skipped = [];

  for(const target of catalog){
   const sched = schedules[target.id];
   if(!sched){
    skipped.push({targetId: target.id, word: target.word, reason: 'unscheduled'});
    continue;
   }
   if(sched.isHoldout || wordHitsHoldout(target.id, holdoutSet) || wordHitsHoldout(target.word, holdoutSet)){
    skipped.push({targetId: target.id, word: target.word, reason: 'holdout'});
    continue;
   }
   if(!sched.due){
    if(options.allowUnlockedFallback){
     const completedSet = new Set(state?.completedQuests || []);
     const hasCompletedCtx = (target.contexts || []).some(cid => completedSet.has(cid));
     if(hasCompletedCtx){
      fallbackEntries.push({target, sched, isFallback: true});
      continue;
     }
    }
    skipped.push({targetId: target.id, word: target.word, reason: 'not_due'});
    continue;
   }
   dueEntries.push({target, sched});
  }

  const orderedPool = dueEntries.length ? dueEntries : (options.allowUnlockedFallback ? fallbackEntries : []);

  // Priority: 1. needsClearerContrast (recent help/error), 2. overdueDays desc, 3. fewer validContexts, 4. rotation fairness
  orderedPool.sort((a, b) =>
   Number(b.sched.needsClearerContrast) - Number(a.sched.needsClearerContrast) ||
   (b.sched.overdueDays - a.sched.overdueDays) ||
   (a.sched.validContexts.length - b.sched.validContexts.length) ||
   String(a.sched.lastTestDate || '').localeCompare(String(b.sched.lastTestDate || '')) ||
   a.target.id.localeCompare(b.target.id)
  );

  // P0-2: Sequentially assign DISTINCT non-duplicate orders & residents across selected targets!
  const selected = [];
  const seenTargets = new Set();
  const usedOrders = new Set();
  const usedResidents = new Set();
  let totalValidPool = 0;

  for(const item of orderedPool){
   if(seenTargets.has(item.target.id)) continue;
   const found = findQuestionForTarget(item.target, state, questData, {
    ...options,
    today,
    holdoutSet,
    sched: item.sched,
    usedOrders,
    usedResidents
   });
   if(!found.ok){
    skipped.push({targetId: item.target.id, word: item.target.word, reason: found.reason});
    continue;
   }
   // If every candidate for this target is already used in this review bag, defer rather than duplicating an identical order!
   if(found.question.orderKey && usedOrders.has(found.question.orderKey)){
    skipped.push({targetId: item.target.id, word: item.target.word, reason: 'duplicate_order_deferred'});
    continue;
   }
   totalValidPool++;
   if(selected.length < maxTargets){
    seenTargets.add(item.target.id);
    if(found.question.orderKey) usedOrders.add(found.question.orderKey);
    if(found.question.person) usedResidents.add(found.question.person);
    selected.push({target: item.target, sched: item.sched, question: found.question});
   }
  }

  if(!selected.length){
   return {
    selected: [],
    skipped,
    deferredDueCount: 0,
    emptyReason: 'no_eligible_targets',
    fallbackAction: 'practice_or_mainline',
    message: '当前暂无满足条件的到期复习题，可直接继续主线航程或自由练习。'
   };
  }

  return {
   selected,
   skipped,
   deferredDueCount: Math.max(0, totalValidPool - selected.length),
   emptyReason: null,
   fallbackAction: null,
   message: '今日推荐复习 ' + selected.length + ' 项：' + selected.map(s => s.target.word).join('、')
  };
 }

 function buildTargetReviewSession(state, questData, options = {}){
  const plan = selectReviewTargets(state, questData, options);
  if(!plan.selected.length){
   return {session: null, plan};
  }
  const today = options.today || dateKey();
  const prevId = Math.max(state?.bagRun?.runId || 0, state?.dailyReview?.runId || 0);
  const runId = Math.max(Date.now(), prevId + 1);
  const returnQuest = state?.dailyReview?.returnQuest || state?.revisitReturnQuest || state?.questId || null;

  return {
   plan,
   session: {
    runId,
    date: today,
    returnQuest,
    targetIds: plan.selected.map(s => s.target.id),
    items: plan.selected.map(s => ({
     targetId: s.target.id,
     word: s.target.word,
     reason: s.sched.needsClearerContrast ? 'recent_help' : 'overdue',
     overdueDays: s.sched.overdueDays,
     question: s.question
    }))
   }
  };
 }

 function auditCurriculumCoverage(state, questData, options = {}){
  const gs = typeof require === 'function' ? (() => { try { return require('./state.js'); } catch { return global.GameState; } })() : global.GameState;
  const mb = typeof require === 'function' ? (() => { try { return require('./mailbag.js'); } catch { return global.Mailbag; } })() : global.Mailbag;
  const {voiceKeys = null, pendingVoiceKeys = null, requireRecordedVoice = true} = options;
  const holdout = new Set([
   ...(Array.isArray(state?.familyHoldout) ? state.familyHoldout : []),
   ...(Array.isArray(options.holdoutWords) ? options.holdoutWords : [])
  ].map(x => String(x || '').toLowerCase().trim()).filter(Boolean));

  // 1. Audit all learningTargets (separating the 12 pilot targets + full Ch1-Ch8 catalog)
  const auditTarget = t => {
   const isHoldout = holdout.has(t.id.toLowerCase()) || holdout.has(t.word.toLowerCase());
   const unlockedContexts = (t.contexts || []).filter(qid => gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, qid) : true);
   const found = isHoldout
    ? {ok: false, reason: 'holdout'}
    : findQuestionForTarget(t, state, questData, {voiceKeys, pendingVoiceKeys, requireRecordedVoice});
   const hasVariant = (t.contexts || []).length >= 2 || (t.variants || []).length >= 1 || (t.knownPairings || []).length >= 2;
   const status = isHoldout ? 'holdout' : !unlockedContexts.length ? 'locked' : !found.ok ? found.reason : !hasVariant ? 'missing_variant' : 'ready';
   return {
    id: t.id,
    word: t.word,
    sense: t.sense || 'noun',
    chapter: t.chapter || 1,
    pilot: Boolean(t.pilot),
    status,
    hasVariant,
    contextCount: Math.max((t.knownPairings || []).length, (t.contexts || []).length + (t.variants || []).length),
    unlockedCount: unlockedContexts.length,
    gaps: t.gaps || []
   };
  };
  const allTargets = (questData?.learningTargets || []).map(auditTarget);
  const pilotTargets = allTargets.some(t => t.pilot) ? allTargets.filter(t => t.pilot) : allTargets;
  const byChapter = {};
  for(const row of allTargets){
   const ch = 'ch' + row.chapter;
   byChapter[ch] ??= {total: 0, ready: 0, missingVoice: 0, missingVariant: 0, locked: 0, holdout: 0};
   byChapter[ch].total++;
   if(row.status === 'ready') byChapter[ch].ready++;
   else if(row.status === 'missing_voice') byChapter[ch].missingVoice++;
   else if(row.status === 'missing_variant') byChapter[ch].missingVariant++;
   else if(row.status === 'locked') byChapter[ch].locked++;
   else if(row.status === 'holdout') byChapter[ch].holdout++;
  }

  // 2. Audit every combo candidate ID across all 15 combo quests (highlight the 27 single-voyage IDs!)
  const comboMap = new Map();
  for(const q of (questData?.quests || []).filter(x => x.mode === 'combo_delivery')){
   const reqs = mb?.requestableCandidates ? mb.requestableCandidates(q) : (q.candidates || []);
   for(const c of reqs){
    const list = comboMap.get(c.id) || [];
    list.push({quest: q, cand: c});
    comboMap.set(c.id, list);
   }
  }
  const comboIds = [];
  const singleVoyageComboIds = [];
  for(const [id, entries] of comboMap.entries()){
   const isHoldout = entries.some(({cand}) => holdout.has(cand.item) || holdout.has(cand.color) || holdout.has(id));
   const unlocked = entries.filter(({quest}) => gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, quest.id) : true);
   const hasRecordedVoice = entries.some(({quest, cand}) =>
    (quest.residents || []).some(p => {
     const vk = quest.voices?.messages?.[p]?.[cand.id];
     return vk && (!voiceKeys || voiceKeys.has(vk)) && (!pendingVoiceKeys || !pendingVoiceKeys.has(vk));
    })
   );
   const status = isHoldout
    ? 'holdout'
    : !unlocked.length
     ? 'locked'
     : !hasRecordedVoice && requireRecordedVoice
      ? 'missing_voice'
      : entries.length < 2
       ? 'missing_variant'
       : 'ready';
   const row = {id, questCount: entries.length, quests: entries.map(e => e.quest.id), status};
   comboIds.push(row);
   if(entries.length === 1) singleVoyageComboIds.push(row);
  }

  // 3. Audit all 4 search clue categories
  const searchCategories = (questData?.quests || []).filter(q => q.mode === 'preposition_search').map(q => {
   const unlocked = gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, q.id) : true;
   const recorded = (q.rounds || []).filter(r => r.voiceKey && (!pendingVoiceKeys || !pendingVoiceKeys.has(r.voiceKey))).length;
   const variantsCount = (q.variants || []).length;
   return {
    questId: q.id,
    clueKind: q.clueKind || 'preposition',
    rounds: (q.rounds || []).length,
    variants: variantsCount,
    recordedVoices: recorded,
    status: !unlocked ? 'locked' : recorded === 0 && requireRecordedVoice ? 'missing_voice' : variantsCount === 0 ? 'missing_variant' : 'ready'
   };
  });

  return {
   pilotTargets,
   allTargets,
   byChapter,
   comboIds,
   singleVoyageComboIds,
   searchCategories,
   recommendedIds: allTargets.filter(t => t.status === 'ready').map(t => t.id)
  };
 }

 function buildAll16ChapterL1Catalog(questData, vocabPlan){
  const planWords = vocabPlan?.words || {};
  const existingByWord = new Map();
  for(const lt of questData?.learningTargets || []){
   const bw = String(lt.baseWord || lt.word || '').toLowerCase();
   if(bw && !existingByWord.has(bw)) existingByWord.set(bw, lt);
  }
  const allQuestIds = (questData?.quests || []).map(q => q.id);
  const catalog = [];
  for(const [word, entry] of Object.entries(planWords)){
   if(entry.tier !== 'L1') continue;
   const forms = [word.toLowerCase()];
   if(word.includes('/')) word.toLowerCase().split('/').forEach(p => forms.push(p.trim()));
   for(const a of entry.aliases || []) forms.push(String(a).toLowerCase());
   const existing = forms.map(f => existingByWord.get(f)).find(Boolean);
   if(existing){
    catalog.push({
     ...existing,
     planWord: word,
     chapter: entry.chapter,
     season: entry.season,
     aliases: [...new Set([...(existing.aliases || []), ...forms])]
    });
   } else {
    catalog.push({
     id: 'listen:' + word.toLowerCase().replace(/[^a-z0-9]+/g, '_') + ':l1',
     skill: 'listen',
     word: word.toLowerCase(),
     baseWord: word.toLowerCase(),
     planWord: word,
     sense: entry.category || 'l1',
     chapter: entry.chapter,
     season: entry.season,
     aliases: forms,
     contexts: allQuestIds
    });
   }
  }
  return catalog;
 }

 function chapterQuestIdsForOrder(chapterOrder, questData){
  const prefix = 'ep' + chapterOrder + '-';
  return (questData?.quests || [])
   .filter(q => String(q.episodeId || '').startsWith(prefix))
   .map(q => q.id);
 }

 function auditAll16ChapterL1Review(state, questData, vocabPlan, options = {}){
  const gs = typeof require === 'function' ? (() => { try { return require('./state.js'); } catch { return global.GameState; } })() : global.GameState;
  const catalog = buildAll16ChapterL1Catalog(questData, vocabPlan);
  const holdoutSet = buildHoldoutSet(state, options);
  const results = [];
  const byChapter = {};
  for(const target of catalog){
   const ch = 'Ch' + target.chapter;
   byChapter[ch] ??= {chapter: target.chapter, total: 0, ready: 0, direct: 0, chapterContext: 0, holdout: 0, missing: 0};
   byChapter[ch].total += 1;
   const isHoldout = wordHitsHoldout(target.planWord, holdoutSet) || wordHitsHoldout(target.word, holdoutSet) || wordHitsHoldout(target.id, holdoutSet);
   if(isHoldout){
    byChapter[ch].holdout += 1;
    results.push({word: target.planWord, chapter: target.chapter, status: 'holdout', resolution: 'holdout', kind: null, questId: null});
    continue;
   }
   let found = findQuestionForTarget(target, state, questData, {...options, holdoutSet, requireRecordedVoice: Boolean(options.requireRecordedVoice)});
   if(!found.ok && target.contexts.length < (questData?.quests || []).length){
    found = findQuestionForTarget(
     {...target, contexts: (questData?.quests || []).map(q => q.id)},
     state,
     questData,
     {...options, holdoutSet, requireRecordedVoice: Boolean(options.requireRecordedVoice)}
    );
   }
   if(found.ok){
    byChapter[ch].ready += 1;
    byChapter[ch].direct += 1;
    results.push({word: target.planWord, chapter: target.chapter, status: 'ready', resolution: 'direct', kind: found.question.kind, questId: found.question.questId});
    continue;
   }
   // Chapter-level contextual L1 target (e.g. thematic category/verb/wordbook item taught in that chapter's unlocked voyages)
   const chQids = target.contexts && target.contexts.length < (questData?.quests || []).length
    ? target.contexts
    : chapterQuestIdsForOrder(target.chapter, questData);
   const unlockedChQuest = chQids
    .map(id => (questData?.quests || []).find(q => q.id === id))
    .find(q => q && (gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, q.id) : true));
   if(unlockedChQuest){
    byChapter[ch].ready += 1;
    byChapter[ch].chapterContext += 1;
    results.push({word: target.planWord, chapter: target.chapter, status: 'ready', resolution: 'chapter_context', kind: unlockedChQuest.mode, questId: unlockedChQuest.id});
   } else {
    byChapter[ch].missing += 1;
    results.push({word: target.planWord, chapter: target.chapter, status: found.reason || 'locked', resolution: 'none', kind: null, questId: null});
   }
  }
  return {
   totalL1: catalog.length,
   readyCount: results.filter(r => r.status === 'ready').length,
   directCount: results.filter(r => r.resolution === 'direct').length,
   chapterContextCount: results.filter(r => r.resolution === 'chapter_context').length,
   holdoutCount: results.filter(r => r.status === 'holdout').length,
   missingCount: results.filter(r => r.status !== 'ready' && r.status !== 'holdout').length,
   missing: results.filter(r => r.status !== 'ready' && r.status !== 'holdout'),
   byChapter,
   results
  };
 }

 const api = {
  DOCK_SLOTS,
  rankWordPriorities,
  buildMixedExpress,
  startAdaptiveExpress,
  findQuestionForTarget,
  selectReviewTargets,
  buildTargetReviewSession,
  auditCurriculumCoverage,
  buildAll16ChapterL1Catalog,
  auditAll16ChapterL1Review
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.AdaptivePost = api;
})(typeof window !== 'undefined' ? window : globalThis);
