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

 const api = {DOCK_SLOTS, rankWordPriorities, buildMixedExpress, startAdaptiveExpress};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.AdaptivePost = api;
})(typeof window !== 'undefined' ? window : globalThis);
