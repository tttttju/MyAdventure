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

  const priorities = rankWordPriorities(state, questData, diag, today);
  const scoreMap = new Map(priorities.map(p => [p.word, p.score]));

  // Score every (quest, resident, candidate) stop so we pick diverse chapters & residents
  const stopPool = [];
  for(const q of eligible){
   for(const person of q.residents || []){
    const requestable = (q.candidates || []).filter(c => !q.targetItems || (q.colors || []).includes(c.color));
    for(const cand of requestable){
     const msgKey = q.voices?.messages?.[person]?.[cand.id];
     const ansKey = q.voices?.answers?.[cand.id];
     if(!msgKey || !ansKey) continue;
     const score = (scoreMap.get(cand.color) || 0) + (scoreMap.get(cand.item) || 0) + (scoreMap.get(person) || 0);
     stopPool.push({quest: q, person, cand, score, msgKey, ansKey});
    }
   }
  }
  if(!stopPool.length) return null;

  stopPool.sort((a, b) => b.score - a.score);

  const chosen = [];
  const usedResidents = new Set();
  const usedQuests = new Set();

  // Pass 1: prefer stops from distinct completed quests & distinct residents (true cross-chapter mix!)
  for(const stop of stopPool){
   if(chosen.length >= maxStops) break;
   if(usedResidents.has(stop.person) || usedQuests.has(stop.quest.id)) continue;
   chosen.push(stop);
   usedResidents.add(stop.person);
   usedQuests.add(stop.quest.id);
  }
  // Pass 2: fill remaining stops with distinct residents if needed
  for(const stop of stopPool){
   if(chosen.length >= maxStops) break;
   if(usedResidents.has(stop.person)) continue;
   chosen.push(stop);
   usedResidents.add(stop.person);
   usedQuests.add(stop.quest.id);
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
   const choices = buildContrastChoices(q, cand, shuffle, draw, person);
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
    'A custom cross-chapter bag just for you! Focus: ' + focusText + '.',
    '跨章节定制急件来啦！本趟重点巩固：' + focusText + '。'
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
   usedResidents = new Set()
  } = options;

  const isVoicePlayable = key => {
   if(!key) return false;
   if(voiceKeys && !voiceKeys.has(key)) return false;
   if(requireRecordedVoice && pendingVoiceKeys && pendingVoiceKeys.has(key)) return false;
   return true;
  };

  let hadUnlockedQuest = false;
  let sawMissingVoice = false;

  for(const qid of target.contexts || []){
   const q = (questData?.quests || []).find(item => item.id === qid);
   if(!q) continue;
   const unlocked = gs?.isQuestUnlocked ? gs.isQuestUnlocked(state, questData, q.id) : (state?.completedQuests || []).includes(q.id);
   if(!unlocked) continue;
   hadUnlockedQuest = true;

   if(q.mode === 'combo_delivery'){
    const reqPool = (mb?.requestableCandidates ? mb.requestableCandidates(q) : (q.candidates || [])).filter(c => {
     if(!options.holdoutSet?.size) return true;
     return !options.holdoutSet.has(c.item) && !options.holdoutSet.has(c.color) && !options.holdoutSet.has(c.id);
    });
    const isAttrSense = ['color', 'dimension', 'quantity'].includes(target.sense);
    const isItemSense = ['noun', 'fruit'].includes(target.sense);
    const matching = reqPool.filter(c => {
     if(isAttrSense) return c.color === target.baseWord;
     if(isItemSense) return c.item === target.baseWord;
     return c.color === target.baseWord || c.item === target.baseWord;
    });
    const residents = (q.residents || []).filter(p => !usedResidents.has(p));
    for(const person of residents.length ? residents : (q.residents || [])){
     for(const cand of matching){
      const msgKey = q.voices?.messages?.[person]?.[cand.id];
      const ansKey = q.voices?.answers?.[cand.id];
      if(!isVoicePlayable(msgKey) || !isVoicePlayable(ansKey)){
       sawMissingVoice = true;
       continue;
      }
      const choices = buildContrastChoices(q, cand, shuffle, draw, person);
      if(mb?.isTestableCombo && !mb.isTestableCombo(choices, q, person)) continue;
      return {
       ok: true,
       question: {
        kind: 'combo_delivery',
        targetId: target.id,
        questId: q.id,
        quest: q,
        person,
        cand,
        choices,
        msgKey,
        ansKey
       }
      };
     }
    }
   } else if(q.mode === 'multi_basket'){
    for(const round of q.rounds || []){
     const matches = (round.order || []).some(o => o.item === target.baseWord || ({1: 'one', 2: 'two', 3: 'three'}[o.count]) === target.baseWord);
     if(!matches) continue;
     const voices = round.voices || [];
     if(!voices.length || !voices.every(isVoicePlayable)){
      sawMissingVoice = true;
      continue;
     }
     return {
      ok: true,
      question: {
       kind: 'multi_basket',
       targetId: target.id,
       questId: q.id,
       quest: q,
       person: round.resident,
       roundId: round.id,
       round,
       voices
      }
     };
    }
   } else if(q.mode === 'preposition_search'){
    const traitWordMap = {three_eyes: 'eye', big_ears: 'ear', long_hair: 'hair', big_nose: 'nose'};
    const variantIds = new Set((q.variants || []).map(v => v.id));
    const allRounds = [...(q.rounds || []), ...(q.variants || [])];
    for(const round of allRounds){
     const tgt = (round.placements || []).find(p => p.spotId === round.targetSpotId);
     const spot = (q.spots || []).find(s => s.id === round.targetSpotId);
     const prep = String(spot?.preposition || tgt?.preposition || '').replace(/_/g, ' ');
     const traitWord = tgt?.trait ? (traitWordMap[tgt.trait] || '') : '';
     const matched = Boolean(tgt) && (
      tgt.item === target.baseWord ||
      prep === target.baseWord ||
      tgt.action === target.baseWord ||
      tgt.place === target.baseWord ||
      tgt.timeSlot === target.baseWord ||
      tgt.guest === target.baseWord ||
      traitWord === target.baseWord
     );
     if(!matched) continue;
     if(!isVoicePlayable(round.voiceKey)){
      sawMissingVoice = true;
      continue;
     }
     if(ss?.validateRound && !ss.validateRound(round, q, questData).valid) continue;
     return {
      ok: true,
      question: {
       kind: 'preposition_search',
       targetId: target.id,
       questId: q.id,
       quest: q,
       roundId: round.id,
       round,
       isVariant: variantIds.has(round.id),
       voiceKey: round.voiceKey
      }
     };
    }
   }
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
  const holdoutSet = new Set([
   ...(Array.isArray(state?.familyHoldout) ? state.familyHoldout : []),
   ...(Array.isArray(options.holdoutWords) ? options.holdoutWords : [])
  ].map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
  const findOpts = {...options, holdoutSet};

  const eligible = [];
  const fallbackEligible = [];
  const skipped = [];

  for(const target of catalog){
   const sched = schedules[target.id];
   if(!sched){
    skipped.push({targetId: target.id, word: target.word, reason: 'unscheduled'});
    continue;
   }
   if(sched.isHoldout || holdoutSet.has(target.id.toLowerCase()) || holdoutSet.has(target.word.toLowerCase())){
    skipped.push({targetId: target.id, word: target.word, reason: 'holdout'});
    continue;
   }
   if(!sched.due){
    if(options.allowUnlockedFallback){
     const completedSet = new Set(state?.completedQuests || []);
     const hasCompletedCtx = (target.contexts || []).some(cid => completedSet.has(cid));
     if(hasCompletedCtx){
      const foundFb = findQuestionForTarget(target, state, questData, findOpts);
      if(foundFb.ok){
       fallbackEligible.push({target, sched, question: foundFb.question, isFallback: true});
       continue;
      }
     }
    }
    skipped.push({targetId: target.id, word: target.word, reason: 'not_due'});
    continue;
   }
   const found = findQuestionForTarget(target, state, questData, findOpts);
   if(!found.ok){
    skipped.push({targetId: target.id, word: target.word, reason: found.reason});
    continue;
   }
   eligible.push({target, sched, question: found.question});
  }

  const pool = eligible.length ? eligible : (options.allowUnlockedFallback ? fallbackEligible : []);

  // Priority: 1. needsClearerContrast (recent help/error), 2. overdueDays desc, 3. fewer validContexts, 4. rotation fairness
  pool.sort((a, b) =>
   Number(b.sched.needsClearerContrast) - Number(a.sched.needsClearerContrast) ||
   (b.sched.overdueDays - a.sched.overdueDays) ||
   (a.sched.validContexts.length - b.sched.validContexts.length) ||
   String(a.sched.lastTestDate || '').localeCompare(String(b.sched.lastTestDate || '')) ||
   a.target.id.localeCompare(b.target.id)
  );

  // Pick up to 2-3 distinct targets (at most 1 question per target; remaining due targets stay untouched)
  const selected = [];
  const seenTargets = new Set();
  for(const item of pool){
   if(selected.length >= maxTargets) break;
   if(seenTargets.has(item.target.id)) continue;
   seenTargets.add(item.target.id);
   selected.push(item);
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
   deferredDueCount: Math.max(0, pool.length - selected.length),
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

 const api = {
  DOCK_SLOTS,
  rankWordPriorities,
  buildMixedExpress,
  startAdaptiveExpress,
  findQuestionForTarget,
  selectReviewTargets,
  buildTargetReviewSession,
  auditCurriculumCoverage
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.AdaptivePost = api;
})(typeof window !== 'undefined' ? window : globalThis);
