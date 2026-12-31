'use strict';
(function(global){
 const SAVE_KEY = 'moonlight-post-v1';

 const DEFAULT_QUESTS = global.MoonlightData?.quests || require('../data/quests.json');
 const DEFAULT_STORY = global.MoonlightData?.story || require('../data/story.json');
 const DEFAULT_VOCAB = global.MoonlightData?.vocab || require('../data/starters-vocab.json');
 const DEFAULT_VOCAB_PLAN = global.MoonlightData?.vocabPlan || require('../data/vocab-plan.json');

 function dateKey(){
  return new Date().toLocaleDateString('sv-SE');
 }

 function shuffle(arr){
  const out = [...arr];
  for(let i = out.length - 1; i > 0; i--){
   const j = Math.floor(Math.random() * (i + 1));
   [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
 }

 function drawFrom(list){
  return list[Math.floor(Math.random() * list.length)];
 }

 function emptyHelp(questData){
  return Object.fromEntries(Object.keys(questData.residents).map(p => [p, 0]));
 }

 function startQuest(data){ return data.quests.find(q => q.id === data.startQuest) || data.quests.find(q => q.mode === 'all_residents'); }

 const mailbag = global.Mailbag || require('./mailbag.js');
 const buildComboChoices = (quest, target, options = {}) => mailbag.choices(quest, target, shuffle, drawFrom, options);
 const buildPairChoices = (quest, target, options = {}) => mailbag.choices(quest, target, shuffle, drawFrom, {...options, mode: 'pair'});

 function activeQuest(state, questData){
  if(state?.adaptiveQuest && state.questId === state.adaptiveQuest.id) return state.adaptiveQuest;
  const quests = questData.quests;
  const item = migrateItem(state.item);
  const legacyId = {lamp:'voyage-1-lamps', hat:'voyage-2-hats'}[item];
  return quests.find(q => q.id === state.questId) || quests.find(q => q.id === legacyId)
   || quests.find(q => q.item === item) || startQuest(questData);
 }

 function levelOr(value, fallback = 'zero'){
  return value === 'zero' || value === 'basic' ? value : fallback;
 }

 const LEARNING_TIERS = {
  starter: {
   id: 'starter',
   label: '启蒙友好（零基础默认）',
   summary: '开启新词热身卡、三阶提示（不剧透中文答案）与物体英文标签，温和起步。',
   englishLevel: 'zero',
   listenOnly: false,
   hideSpotLabels: false,
   showWarmup: true,
   autoRecommendEcho: false
  },
  standard: {
   id: 'standard',
   label: '标准掌握（Pre A1 Starters 推荐）',
   summary: '开启新词热身卡 + 防抄词视觉线索（隐藏热点重复英文）+ 鼓励开口跟读，强化真听辨。',
   englishLevel: 'zero',
   listenOnly: false,
   hideSpotLabels: true,
   showWarmup: true,
   autoRecommendEcho: true
  },
  challenge: {
   id: 'challenge',
   label: '进阶冲刺（独立听辨挑战）',
   summary: '英文界面为主 + 默认纯听辨隐藏文字 + 新词卡按需展开，全面检验掌握度。',
   englishLevel: 'basic',
   listenOnly: true,
   hideSpotLabels: true,
   showWarmup: false,
   autoRecommendEcho: true
  }
 };

 function tierOr(value, fallback = 'starter'){
  return Object.prototype.hasOwnProperty.call(LEARNING_TIERS, value) ? value : fallback;
 }

 function tierConfig(tier){
  return LEARNING_TIERS[tierOr(tier)];
 }

 function applyTier(state, tier, options = {}){
  const cfg = tierConfig(tier);
  return {
   ...state,
   learningTier: cfg.id,
   englishLevel: cfg.englishLevel,
   listenOnly: cfg.listenOnly,
   ...(options.manual ? {parentTierOverride: {tier: cfg.id, setAt: options.now || new Date().toISOString()}} : {})
  };
 }

 function recommendSingleVariableSupport(state){
  if(!state || state.isPreview) return null;
  const assess = typeof require === 'function' ? (() => { try { return require('./assessment.js'); } catch { return global.Assessment; } })() : global.Assessment;
  const byCategory = new Map();
  const seen = new Set();
  for(const o of state.observations || []){
   if(!o || o.skill !== 'listen' || o.companion) continue;
   const qualified = assess?.isQualifiedEvidence
    ? assess.isQualifiedEvidence(o)
    : (Number(o.recordVersion) >= 2 && !o.legacyEvidence && !o.isLegacy && !o.isPreview && !o.isReplay && o.level !== 'paired_practice' && o.level !== 'excluded');
   if(!qualified) continue;
   const key = o.trialId || (o.questId && o.challengeId ? o.questId + ':' + o.challengeId : null);
   if(key){
    if(seen.has(key)) continue;
    seen.add(key);
   }
   const cat = o.mode || (o.target?.color ? 'combo_delivery' : 'single');
   const list = byCategory.get(cat) || [];
   list.push(o);
   byCategory.set(cat, list);
  }
  const hardLevels = new Set(['incorrect', 'after_hint', 'text_assisted']);
  for(const [category, list] of byCategory.entries()){
   if(list.length < 2) continue;
   const lastTwo = list.slice(-2);
   if(lastTwo.every(o => hardLevels.has(o.level))){
    return {
     action: 'single_variable_practice',
     category,
     reason: '该题型（' + category + '）连续 2 次遇到困难，建议先用单变量两项练习巩固，答对后再回到原难度。'
    };
   }
  }
  return null;
 }

 function recommendTier(state, options = {}){
  if(!state || state.isPreview) return null;
  const curTier = tierOr(state.learningTier);
  if(curTier === 'challenge') return null;
  // C06: Respect explicit parent manual override unless caller passes ignoreOverride
  if(!options.ignoreOverride && state.parentTierOverride?.tier === curTier) return null;
  const assess = typeof require === 'function' ? (() => { try { return require('./assessment.js'); } catch { return global.Assessment; } })() : global.Assessment;
  const raw = Array.isArray(state.observations) ? state.observations : [];
  const seen = new Set();
  const listenObs = [];
  for(const o of raw){
   if(!o || o.skill !== 'listen' || o.companion) continue;
   const qualified = assess?.isQualifiedEvidence
    ? assess.isQualifiedEvidence(o)
    : (Number(o.recordVersion) >= 2 && !o.legacyEvidence && !o.isLegacy && !o.isPreview && !o.isReplay && o.level !== 'paired_practice' && o.level !== 'excluded');
   if(!qualified) continue;
   const key = o.trialId || (o.questId && o.challengeId ? o.questId + ':' + o.challengeId : null);
   if(key){
    if(seen.has(key)) continue;
    seen.add(key);
   }
   listenObs.push(o);
  }
  // C06: Require >= 10 recent qualified trials with >= 8 independent AND spanning >= 2 distinct calendar days!
  if(listenObs.length < 10) return null;
  const recent = listenObs.slice(-10);
  const independent = recent.filter(o => o.level === 'independent').length;
  const days = new Set(recent.map(o => toDayKey(o.localDate || o.time)).filter(Boolean));
  if(days.size < 2) return null;
  const rate = independent / recent.length;
  if(independent >= 8 && rate >= 0.8){
   const targetTier = curTier === 'starter' ? 'standard' : 'challenge';
   const targetLabel = tierConfig(targetTier).label;
   return {
    targetTier,
    rate: Math.round(rate * 100),
    sampleSize: recent.length,
    numerator: independent,
    denominator: recent.length,
    distinctDays: days.size,
    reason: '最近 ' + recent.length + ' 次合格听辨（跨 ' + days.size + ' 天）独立答对 ' + independent + ' 次（' + Math.round(rate * 100) + '%），建议升级到「' + targetLabel + '」适当减少提示！'
   };
  }
  return null;
 }

 function trialKey(state, questData, person){
  const q = activeQuest(state, questData);
  const runId = (state?.dailyReview?.questId === q.id ? state.dailyReview.runId : null)
   || (state?.bagRun?.questId === q.id ? state.bagRun.runId : null)
   || 'main';
  const req = person ? (state?.requests?.[person] || q.item || 'item') : (q.item || 'item');
  return q.id + ':' + runId + ':' + (person || 'scene') + ':' + req;
 }

 function ensureTrialPlayback(state, trialId){
  if(!state || !trialId) return null;
  state.trialPlayback ??= {};
  if(!state.trialPlayback[trialId]){
   state.trialPlayback[trialId] = {
    trialId,
    activePlayId: null,
    lastPlayId: null,
    attempts: 0,
    completed: false,
    lastStatus: 'idle',
    lastSource: 'none',
    replayStatus: null,
    frozen: null
   };
  }
  return state.trialPlayback[trialId];
 }

 function beginPromptPlay(state, trialId, playId, role = 'prompt'){
  if(!state || !trialId || !playId || role !== 'prompt') return null;
  const rec = ensureTrialPlayback(state, trialId);
  rec.activePlayId = playId;
  rec.lastPlayId = playId;
  rec.attempts += 1;
  if(rec.frozen) rec.replayStatus = 'playing';
  else rec.lastStatus = 'playing';
  return rec;
 }

 function settlePromptPlay(state, trialId, receipt){
  if(!state || !trialId || !receipt || receipt.role !== 'prompt'){
   return {applied: false, reason: 'non_prompt_or_missing', record: null};
  }
  const rec = state.trialPlayback?.[trialId];
  if(!rec || !receipt.playId || rec.activePlayId !== receipt.playId){
   return {applied: false, reason: 'stale_or_wrong_trial', record: rec || null};
  }
  rec.activePlayId = null;
  if(rec.frozen){
   // Post-freeze replays are tracked independently and NEVER alter frozen first-choice evidence.
   rec.replayStatus = receipt.status || 'error';
   return {applied: true, reason: null, record: rec, postFreeze: true};
  }
  rec.lastStatus = receipt.status || 'error';
  rec.lastSource = receipt.source || 'none';
  if(receipt.status === 'completed'){
   rec.completed = true;
  }
  return {applied: true, reason: null, record: rec, postFreeze: false};
 }

 function freezeTrialChoice(state, trialId, nowIso){
  const rec = ensureTrialPlayback(state, trialId);
  if(!rec) return null;
  if(rec.frozen) return rec.frozen;
  const completed = Boolean(rec.completed);
  const failed = !completed && ['error', 'no_engine', 'timeout', 'muted'].includes(rec.lastStatus);
  rec.frozen = {
   completed,
   playbackFailed: failed,
   status: rec.lastStatus,
   source: rec.lastSource,
   playId: rec.lastPlayId || rec.activePlayId || null,
   frozenAt: nowIso || new Date().toISOString()
  };
  return rec.frozen;
 }

 function trialPlaybackStatus(state, trialId){
  const rec = state?.trialPlayback?.[trialId];
  if(!rec) return {heardComplete: false, playbackFailed: false, status: 'idle', source: 'none', playId: null, frozen: false};
  if(rec.frozen){
   return {
    heardComplete: Boolean(rec.frozen.completed),
    playbackFailed: Boolean(rec.frozen.playbackFailed),
    status: rec.frozen.status,
    source: rec.frozen.source,
    playId: rec.frozen.playId || null,
    frozen: true
   };
  }
  const completed = Boolean(rec.completed);
  return {
   heardComplete: completed,
   playbackFailed: !completed && ['error', 'no_engine', 'timeout', 'muted'].includes(rec.lastStatus),
   status: rec.lastStatus,
   source: rec.lastSource,
   playId: rec.lastPlayId || rec.activePlayId || null,
   frozen: false
  };
 }

 function fresh(questData = DEFAULT_QUESTS, englishLevel = 'zero', learningTier){
  const firstQuest = startQuest(questData);
  const requests = Object.fromEntries(firstQuest.residents.map(p => [p, drawFrom(firstQuest.colors)]));
  const order = Math.random() < .5
   ? [firstQuest.colors[1], firstQuest.colors[0]]
   : [firstQuest.colors[0], firstQuest.colors[1]];
  const lvl = levelOr(englishLevel);
  const tier = tierOr(learningTier, lvl === 'basic' ? 'challenge' : 'starter');
  return {
   version: 3, questId: firstQuest.id, phase: 'mail', requests, order,
   englishLevel: lvl,
   learningTier: tier,
   listenOnly: tier === 'challenge',
   basket: [],
   sender: null, dest: null, cargo: null, help: emptyHelp(questData),
   slowHelp: {}, firstChoice: {}, firstChoiceSnapshot: {}, basketTextRevealed: {}, searchProgress: {}, deskRound: 0, deskProgress: {}, mailRound: 0, mailProgress: {}, dialogueRound: 0, dialogueProgress: {},
   heard: {}, exposed: {}, corrected: {}, speechHelp: 0, trialPlayback: {},
   item: firstQuest.item, lit: [], stamp: false, memories: [], observations: [], commitments: {},
   legacyLamp: false, legacyReview: false, reviewPerson: null, reviewDone: false, crossing: null,
   completedQuests: [], unlockedResidents:[...firstQuest.residents], comboChoices:{}, birdInvited:false,
   strapSeen: false, cove: null, invitationOpened: false, season2Unlocked: false,
   familyHoldout: [], reviewSkippedDate: null, parentTierOverride: null, reverseOrderDone: {}
  };
 }

 function startDelivery(state, quest){
  const parcel = quest.mode === 'fixed_parcel';
  const multiBasket = quest.mode === 'multi_basket';
  const prepSearch = quest.mode === 'preposition_search';
  const nearFarDesk = quest.mode === 'near_far_desk';
  const whoWhose = quest.mode === 'who_whose_mail';
  const dialogueReply = quest.mode === 'dialogue_reply';
  let requests = {}, comboChoices = {};
  if(multiBasket){
   for(const round of quest.rounds || []){
    if(round.resident) requests[round.resident] = round.id;
   }
  } else if(!prepSearch && !nearFarDesk && !whoWhose && !dialogueReply){
   ({requests, comboChoices} = mailbag.deal(quest, shuffle, drawFrom));
  }
  return {...state, questId:quest.id, adaptiveQuest:null, item:quest.item, requests, comboChoices,
   basket: [], basketFeedback: null, searchRound: 0, deskRound: 0, mailRound: 0, dialogueRound: 0,
   letterOrder:quest.sealed ? shuffle(quest.residents) : null, routeAttempts:{},
   unlockedResidents:[...new Set([...state.unlockedResidents, ...quest.residents])],
   sender:null, dest:parcel ? quest.residents[0] : null, cargo:parcel ? quest.item : null,
   phase:parcel ? 'bridge' : prepSearch ? 'search' : nearFarDesk ? 'desk' : whoWhose ? 'who_whose' : dialogueReply ? 'dialogue' : 'mail', crossing:null, bagRun:null, dailyReview:null,
   heard:{}, played:{}, help:{}, slowHelp:{}, firstChoice:{}, firstChoiceSnapshot:{}, basketTextRevealed:{}, searchProgress:{}, deskProgress:{}, mailProgress:{}, dialogueProgress:{}, exposed:{}, corrected:{}, playbackFailed:{}, operationHelp:{}, trialPlayback:{}, speechHelp:0};
 }

 function startReplayBag(state, quest){
  if(!quest || quest.mode !== 'combo_delivery') return null;
  const next = startDelivery(state, quest);
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  next.bagRun = {questId: quest.id, runId: Math.max(Date.now(), prevId + 1)};
  return next;
 }

 function questChain(questData = DEFAULT_QUESTS){
  const list = [];
  const seen = new Set();
  const byId = new Map((questData?.quests || []).map(q => [q.id, q]));
  let cur = startQuest(questData);
  while(cur && !seen.has(cur.id)){
   list.push(cur);
   seen.add(cur.id);
   cur = cur.nextQuest ? byId.get(cur.nextQuest) : null;
  }
  for(const q of questData?.quests || []){
   if(!seen.has(q.id)){ list.push(q); seen.add(q.id); }
  }
  return list;
 }

 function frontierQuestId(state, questData = DEFAULT_QUESTS){
  const chain = questChain(questData);
  if(!chain.length) return state?.questId || null;
  const done = new Set(state?.completedQuests || []);
  let idx = chain.findIndex(q => !done.has(q.id));
  if(idx < 0) idx = chain.length - 1;
  const curIdx = chain.findIndex(q => q.id === state?.questId);
  const retIdx = chain.findIndex(q => q.id === state?.revisitReturnQuest);
  const bestIdx = Math.max(idx, curIdx, retIdx);
  return chain[Math.max(0, bestIdx)].id;
 }

 function isSeason2Unlocked(state, questData = DEFAULT_QUESTS){
  if(!state) return false;
  if(state.season2Unlocked) return true;
  if((state.completedQuests || []).includes('voyage-24-festival-finale')) return true;
  const cur = (questData?.quests || []).find(q => q.id === state.questId);
  return Boolean(cur && Number(cur.season) >= 2);
 }

 function isQuestUnlocked(state, questData = DEFAULT_QUESTS, questId){
  if(!questId) return false;
  const chain = questChain(questData);
  const targetIdx = chain.findIndex(q => q.id === questId);
  if(targetIdx < 0) return false;
  if(state?.questId === questId || (state?.completedQuests || []).includes(questId)) return true;
  const targetQuest = chain[targetIdx];
  if(Number(targetQuest?.season) >= 2 && isSeason2Unlocked(state, questData)){
   const s2Chain = chain.filter(q => Number(q.season) >= 2);
   const s2Idx = s2Chain.findIndex(q => q.id === questId);
   if(s2Idx === 0) return true;
   if(s2Idx > 0){
    const prev = s2Chain[s2Idx - 1];
    if(prev && ((state?.completedQuests || []).includes(prev.id) || state?.questId === prev.id)) return true;
   }
  }
  const frontierIdx = chain.findIndex(q => q.id === frontierQuestId(state, questData));
  return targetIdx <= frontierIdx;
 }

 function jumpToQuest(state, questData = DEFAULT_QUESTS, questId, coveScene = null){
  const quest = (questData?.quests || []).find(q => q.id === questId);
  if(!quest || !isQuestUnlocked(state, questData, questId)) return null;
  const frontierId = frontierQuestId(state, questData);
  const revisiting = quest.id !== frontierId;
  const alreadyDone = (state.completedQuests || []).includes(quest.id);
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  const runId = Math.max(Date.now(), prevId + 1);
  const base = {
   ...state,
   revisitReturnQuest: revisiting ? frontierId : null,
   adaptiveQuest: null,
   dailyReview: null,
   bagRun: null,
   crossing: null,
   sender: null,
   dest: null,
   cargo: null,
   heard: {},
   played: {},
   help: emptyHelp(questData),
   slowHelp: {},
   firstChoice: {},
   firstChoiceSnapshot: {},
   basketTextRevealed: {},
   searchProgress: {},
   exposed: {},
   corrected: {},
   playbackFailed: {},
   operationHelp: {},
   speechHelp: 0
  };
  if(quest.mode === 'combo_delivery' || quest.mode === 'multi_basket' || quest.mode === 'preposition_search'){
   const next = startDelivery(base, quest);
   next.revisitReturnQuest = revisiting ? frontierId : null;
   if(alreadyDone) next.bagRun = {questId: quest.id, runId};
   return next;
  }
  if(quest.mode === 'fixed_parcel'){
   const next = startDelivery(base, quest);
   next.revisitReturnQuest = revisiting ? frontierId : null;
   if(alreadyDone) next.bagRun = {questId: quest.id, runId};
   return next;
  }
  if(quest.mode === 'reed_cove'){
   const reviewPerson = state.reviewPerson || 'duck';
   const hatColor = state.hatColor || 'red';
   return {
    ...base,
    questId: quest.id,
    item: quest.item,
    phase: 'intro',
    reviewPerson,
    hatColor,
    cove: newCove(quest, coveScene || {x:11, facing:1, route:null, heldId:null, discovered:[]}),
    unlockedResidents: [...new Set([...(state.unlockedResidents || []), ...quest.residents])],
    bagRun: alreadyDone ? {questId: quest.id, runId} : null
   };
  }
  if(quest.mode === 'review_single'){
   const p = drawFrom(quest.residents);
   return {
    ...base,
    questId: quest.id,
    item: quest.item,
    phase: 'mail',
    reviewPerson: p,
    requests: {...state.requests, [p]: drawFrom(quest.colors)},
    order: shuffle(quest.colors),
    unlockedResidents: [...new Set([...(state.unlockedResidents || []), ...quest.residents])],
    bagRun: alreadyDone ? {questId: quest.id, runId} : null
   };
  }
  // all_residents (Chapter 1 lamps)
  const requests = Object.fromEntries(quest.residents.map(p => [p, drawFrom(quest.colors)]));
  return {
   ...base,
   questId: quest.id,
   item: quest.item,
   phase: 'mail',
   requests,
   order: shuffle(quest.colors),
   unlockedResidents: [...new Set([...(state.unlockedResidents || []), ...quest.residents])],
   bagRun: alreadyDone ? {questId: quest.id, runId} : null
  };
 }

 // Use local calendar days so a daylight-saving change never advances a review.
 function reviewPlan(state, questData, weakWords = [], today = dateKey()){
  const holdout = new Set((Array.isArray(state?.familyHoldout) ? state.familyHoldout : []).map(x => String(x || '').toLowerCase().trim()).filter(Boolean));
  const isHoldoutCand = c => {
   if(!c || !holdout.size) return false;
   return holdout.has(String(c.id || '').toLowerCase()) ||
    holdout.has(String(c.item || '').toLowerCase()) ||
    holdout.has(String(c.color || '').toLowerCase()) ||
    holdout.has('listen:' + String(c.item || '').toLowerCase() + ':noun') ||
    holdout.has('listen:' + String(c.item || '').toLowerCase() + ':fruit') ||
    holdout.has('listen:' + String(c.color || '').toLowerCase() + ':color') ||
    holdout.has('listen:' + String(c.color || '').toLowerCase() + ':quantity') ||
    holdout.has('listen:' + String(c.color || '').toLowerCase() + ':dimension');
  };
  const history = new Map();
  const day = key => Date.parse(key + 'T00:00:00Z') / 86400000;
  for(const o of state.observations){
   if(o.skill !== 'listen' || !o.time || o.level === 'paired_practice') continue;
   const date = new Date(o.time);
   if(!Number.isFinite(date.getTime())) continue;
   const last = day(date.toLocaleDateString('sv-SE'));
   const prior = history.get(o.questId);
   if(prior && last < prior.last) continue;
   const independent = o.level === 'independent' && (prior?.last !== last || prior.streak > 0);
   const streak = independent ? (prior?.streak || 0) + Number(prior?.last !== last) : 0;
   history.set(o.questId,{last, streak});
  }
  const weak = new Set(weakWords.filter(w => !holdout.has(String(w || '').toLowerCase())));
  const plans = questData.quests.filter(q => q.mode === 'combo_delivery' && state.completedQuests.includes(q.id)).map(q => {
   const reqCands = (mailbag.requestableCandidates ? mailbag.requestableCandidates(q) : (q.candidates || [])).filter(c => !isHoldoutCand(c));
   if(!reqCands.length) return null;
   const {last,streak} = history.get(q.id) || {last:null,streak:0};
   const gap = [1, 3, 7, 14][Math.min(streak,3)];
   const overdue = last === null ? 0 : day(today) - last - gap;
   // Extra colours used only as distractors cannot be requested.
   const words = new Set(reqCands.flatMap(c=>[c.color,c.item]));
   if(q.sealed) for(const p of q.residents) words.add(p);
   const focusWords = [...weak].filter(w=>words.has(w));
   const challenge = !focusWords.length && streak >= 2;
   return {q, focusWords, overdue, challenge, eligibleCandidates: reqCands};
  }).filter(Boolean);
  plans.sort((a,b)=> Number(b.overdue>=0)-Number(a.overdue>=0) ||
   b.focusWords.length-a.focusWords.length || b.overdue-a.overdue);
  return plans[0] || null;
 }

 const TARGET_INTERVALS = [1, 3, 7, 14];

 function toDayKey(input){
  if(!input) return null;
  const s = String(input).trim();
  if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if(/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.slice(0, 10);
  const t = new Date(s);
  return Number.isFinite(t.getTime()) ? t.toLocaleDateString('sv-SE') : null;
 }

 function dayDiff(dayA, dayB){
  if(!dayA || !dayB) return 0;
  return Math.round((Date.parse(dayA + 'T00:00:00Z') - Date.parse(dayB + 'T00:00:00Z')) / 86400000);
 }

 function addDays(dayKey, days){
  const ms = Date.parse(dayKey + 'T00:00:00Z') + days * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
 }

 function semanticContextKey(obs){
  const mode = obs.mode || (obs.target?.color ? 'combo' : 'single');
  const normMode = mode === 'search_review' ? 'preposition_search' : mode;
  if(['near_far_desk', 'who_whose_mail', 'dialogue_reply'].includes(normMode) && obs.challengeId){
   return normMode + ':' + String(obs.challengeId).toLowerCase();
  }
  if(obs.target?.id) return normMode + ':' + String(obs.target.id).toLowerCase();
  if(obs.target?.guest && obs.target?.trait) return normMode + ':' + obs.target.guest + ':' + obs.target.trait;
  if(obs.target?.place && obs.target?.timeSlot) return normMode + ':' + obs.target.place + ':' + obs.target.timeSlot;
  if(obs.target?.resident && obs.target?.action) return normMode + ':' + obs.target.resident + ':' + obs.target.action;
  if(obs.target?.spotId && obs.target?.item) return normMode + ':' + obs.target.item + '@' + obs.target.spotId;
  if(obs.word) return normMode + ':' + String(obs.word).toLowerCase().trim();
  return normMode + ':' + (obs.questId || 'unknown') + ':' + (obs.item || '');
 }

 function computeTargetSchedules(state, questData = DEFAULT_QUESTS, today = dateKey(), options = {}){
  const assess = typeof require === 'function' ? (() => { try { return require('./assessment.js'); } catch { return global.Assessment; } })() : global.Assessment;
  const todayKey = toDayKey(today) || dateKey();
  const catalog = Array.isArray(questData?.learningTargets) ? questData.learningTargets : [];
  const holdoutSet = new Set([
   ...(Array.isArray(state?.familyHoldout) ? state.familyHoldout : []),
   ...(Array.isArray(options.holdoutWords) ? options.holdoutWords : [])
  ].map(x => String(x || '').toLowerCase().trim()).filter(Boolean));

  const records = new Map();
  const ensureRec = (targetId, meta = {}) => {
   if(!records.has(targetId)){
    const parts = String(targetId).split(':');
    const skill = meta.skill || parts[0] || 'listen';
    const word = meta.word || meta.baseWord || parts[1] || targetId;
    const sense = meta.sense || parts[2] || 'noun';
    records.set(targetId, {
     targetId,
     skill,
     word,
     baseWord: meta.baseWord || word,
     sense,
     step: -1,
     intervalDays: 0,
     nextDueDate: null,
     due: false,
     overdueDays: 0,
     distinctIndependentDays: new Set(),
     validContexts: new Set(),
     lastTestDate: null,
     lastContactDate: null,
     lastIndependentDate: null,
     lastAdvancedDate: null,
     maxConfirmingGapDays: 0,
     wasEverStable: false,
     needsClearerContrast: false,
     status: 'unseen',
     isHoldout: holdoutSet.has(targetId.toLowerCase()) || holdoutSet.has(String(word).toLowerCase())
    });
   }
   return records.get(targetId);
  };

  for(const t of catalog) ensureRec(t.id, t);

  const timeline = [];
  const seenTrialIds = new Set();
  for(const obs of state?.observations || []){
   if(!obs) continue;
   const skill = obs.skill === 'speak' ? 'speak' : 'listen';
   const qualified = skill === 'listen'
    ? (assess?.isQualifiedEvidence
       ? assess.isQualifiedEvidence(obs)
       : (Number(obs.recordVersion) >= 2 && !obs.legacyEvidence && !obs.isLegacy && !obs.isPreview && !obs.isReplay && !obs.companion && obs.level !== 'paired_practice' && obs.level !== 'excluded'))
    : (Number(obs.recordVersion) >= 2 && !obs.legacyEvidence && !obs.isLegacy && !obs.isPreview && !obs.isReplay);
   if(!qualified) continue;
   if(obs.trialId){
    if(seenTrialIds.has(obs.trialId)) continue;
    seenTrialIds.add(obs.trialId);
   }
   const day = toDayKey(obs.localDate || obs.time);
   if(!day) continue;
   const targetIds = assess?.resolveTargetIds
    ? assess.resolveTargetIds(obs, questData)
    : [skill + ':' + String(obs.word || '').toLowerCase() + ':noun'];
   const ts = Date.parse(obs.time || (day + 'T12:00:00Z')) || 0;
   for(const tid of targetIds){
    timeline.push({kind: 'test', day, ts, targetId: tid, obs});
   }
  }

  for(const mem of state?.memories || []){
   if(!mem || !['target_exposure', 'warmup_heard', 'wordbook_heard', 'practice_demo'].includes(mem.type)) continue;
   const day = toDayKey(mem.localDate || mem.time || mem.date);
   if(!day) continue;
   const rawTargets = Array.isArray(mem.targetIds) ? mem.targetIds : [mem.targetId || mem.word].filter(Boolean);
   const ts = Date.parse(mem.time || (day + 'T00:00:00Z')) || 0;
   for(const raw of rawTargets){
    const matched = catalog.find(t => t.id === raw || t.word === String(raw).toLowerCase());
    const tid = matched ? matched.id : (String(raw).includes(':') ? String(raw) : ('listen:' + String(raw).toLowerCase() + ':noun'));
    timeline.push({kind: 'exposure', day, ts, targetId: tid, mem});
   }
  }

  timeline.sort((a, b) => a.day.localeCompare(b.day) || (a.ts - b.ts) || (a.kind === 'exposure' ? -1 : 1));

  for(const ev of timeline){
   const rec = ensureRec(ev.targetId);
   if(ev.kind === 'exposure'){
    if(!rec.lastContactDate || ev.day > rec.lastContactDate) rec.lastContactDate = ev.day;
    continue;
   }
   const obs = ev.obs;
   const day = ev.day;
   const priorContact = rec.lastContactDate;
   rec.lastTestDate = day;

   if(obs.level === 'independent'){
    if(priorContact){
     const gap = dayDiff(day, priorContact);
     if(gap > rec.maxConfirmingGapDays) rec.maxConfirmingGapDays = gap;
    }
    rec.distinctIndependentDays.add(day);
    rec.validContexts.add(semanticContextKey(obs));
    rec.lastIndependentDate = day;
    rec.needsClearerContrast = false;

    if(rec.lastAdvancedDate !== day){
     rec.step = Math.min(rec.step + 1, TARGET_INTERVALS.length - 1);
     rec.intervalDays = TARGET_INTERVALS[rec.step];
     rec.nextDueDate = addDays(day, rec.intervalDays);
     rec.lastAdvancedDate = day;
    }

    const currentGap = priorContact ? dayDiff(day, priorContact) : 0;
    if(rec.distinctIndependentDays.size >= 3 && rec.validContexts.size >= 2 && currentGap >= 7){
     rec.wasEverStable = true;
     rec.status = 'cross_day_stable';
    } else if(rec.status !== 'cross_day_stable'){
     rec.status = 'learning';
    }
   } else if(obs.level === 'after_repeat' || obs.level === 'after_slow'){
    if(!rec.nextDueDate) rec.nextDueDate = addDays(day, 1);
    if(rec.status === 'unseen') rec.status = 'learning';
   } else {
    rec.needsClearerContrast = true;
    rec.intervalDays = 1;
    rec.nextDueDate = addDays(day, 1);
    rec.status = rec.wasEverStable ? 'needs_practice' : 'learning';
   }
   rec.lastContactDate = day;
  }

  const out = {};
  for(const [id, rec] of records.entries()){
   const overdueDays = rec.nextDueDate ? dayDiff(todayKey, rec.nextDueDate) : 0;
   const due = Boolean(rec.nextDueDate && overdueDays >= 0);
   out[id] = {
    ...rec,
    distinctIndependentDays: [...rec.distinctIndependentDays].sort(),
    validContexts: [...rec.validContexts].sort(),
    due,
    overdueDays,
    statusLabel: rec.status === 'cross_day_stable' ? '跨日听辨稳定' : rec.status === 'needs_practice' ? '建议再练' : rec.status === 'learning' ? '巩固中' : '未测'
   };
  }
  return out;
 }

 function skipTargetReview(state, today = dateKey()){
  if(!state) return state;
  const returnQuest = state.dailyReview?.returnQuest || state.revisitReturnQuest || state.questId;
  return {
   ...state,
   questId: returnQuest,
   adaptiveQuest: null,
   dailyReview: null,
   reviewSkippedDate: toDayKey(today) || dateKey(),
   phase: state.phase === 'mail' && state.questId !== returnQuest ? 'complete' : state.phase
  };
 }

 function startSingleSearchReview(state, questData = DEFAULT_QUESTS, sourceQuestId, roundOrVariantId = null, options = {}){
  const src = (questData?.quests || []).find(q => q.id === sourceQuestId && q.mode === 'preposition_search');
  if(!src) return null;
  const pool = [...(src.variants || []), ...(src.rounds || [])];
  const chosen = roundOrVariantId
   ? pool.find(r => r.id === roundOrVariantId)
   : (src.variants?.[0] || src.rounds?.[0]);
  if(!chosen) return null;
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  const runId = Math.max(Date.now(), prevId + 1);
  const reviewQuest = {
   id: 'search-review:' + src.id + ':' + chosen.id,
   sourceQuestId: src.id,
   name: (src.name || 'Search Review') + ' · Review',
   mode: 'search_review',
   sceneTheme: src.sceneTheme || 'cottage',
   clueKind: src.clueKind || 'preposition',
   item: src.item,
   residents: [...(src.residents || ['duck'])],
   landmarks: src.landmarks || null,
   spots: src.spots || [],
   rounds: [{...chosen, isVariant: (src.variants || []).some(v => v.id === chosen.id)}],
   voices: src.voices || {}
  };
  return {
   ...state,
   questId: reviewQuest.id,
   adaptiveQuest: reviewQuest,
   item: reviewQuest.item,
   phase: 'search',
   searchRound: 0,
   dailyReview: {
    date: options.today || dateKey(),
    runId,
    questId: reviewQuest.id,
    reviewKind: 'search_review',
    sourceQuestId: src.id,
    clueKind: reviewQuest.clueKind,
    targetIds: Array.isArray(options.targetIds) ? [...options.targetIds] : [],
    returnQuest: state.dailyReview?.returnQuest || state.questId,
    returnPhase: state.dailyReview?.returnPhase || state.phase,
    returnSearchRound: state.dailyReview?.returnSearchRound ?? (state.searchRound || 0),
    returnItem: state.dailyReview?.returnItem || state.item,
    returnSender: state.dailyReview?.returnSender ?? state.sender,
    returnCargo: state.dailyReview?.returnCargo ?? state.cargo,
    returnDest: state.dailyReview?.returnDest ?? state.dest
   }
  };
 }

 function startBasketReview(state, questData = DEFAULT_QUESTS, options = {}){
  const src = (questData?.quests || []).find(q => q.mode === 'multi_basket');
  if(!src) return null;
  const round = options.round
   || (options.roundId ? (src.rounds || []).find(r => r.id === options.roundId) : null)
   || (options.targetWord ? (src.rounds || []).find(r => (r.order || []).some(o => o.item === options.targetWord || ({1:'one',2:'two',3:'three'}[o.count]) === options.targetWord)) : null)
   || src.rounds?.[0];
  if(!round) return null;
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  const runId = Math.max(Date.now(), prevId + 1);
  const reviewQuest = {
   ...src,
   id: 'basket-review:' + round.id,
   sourceQuestId: src.id,
   residents: [round.resident || src.residents[0]],
   rounds: [round]
  };
  const resident = reviewQuest.residents[0];
  return {
   ...state,
   questId: reviewQuest.id,
   adaptiveQuest: reviewQuest,
   item: round.order?.[0]?.item || src.item,
   requests: {[resident]: round.id},
   basket: [],
   basketFeedback: null,
   cargo: null,
   sender: null,
   dest: null,
   phase: 'mail',
   heard: {},
   played: {},
   help: {},
   slowHelp: {},
   firstChoice: {},
   firstChoiceSnapshot: {},
   basketTextRevealed: {},
   exposed: {},
   corrected: {},
   playbackFailed: {},
   operationHelp: {},
   trialPlayback: {},
   dailyReview: {
    date: options.today || dateKey(),
    runId,
    questId: reviewQuest.id,
    reviewKind: 'basket_review',
    sourceQuestId: src.id,
    testFirst: true,
    practiceScope: (round.order || []).flatMap(o => [o.item, ({1:'one',2:'two',3:'three'}[o.count])].filter(Boolean)),
    returnQuest: state.dailyReview?.returnQuest || state.questId,
    returnPhase: state.dailyReview?.returnPhase || state.phase,
    returnSearchRound: state.dailyReview?.returnSearchRound ?? (state.searchRound || 0),
    returnItem: state.dailyReview?.returnItem || state.item
   }
  };
 }

 function returnToMainTrip(state, questData = DEFAULT_QUESTS){
  if(!state) return state;
  const dr = state.dailyReview || null;
  const targetQuestId = dr?.returnQuest || state.revisitReturnQuest || frontierQuestId(state, questData);
  if(!targetQuestId) return state;
  const q = (questData?.quests || []).find(item => item.id === targetQuestId);
  if(!q) return {...state, dailyReview: null, adaptiveQuest: null, revisitReturnQuest: null};
  const alreadyDone = (state.completedQuests || []).includes(q.id);
  const restoredPhase = dr?.returnPhase || (alreadyDone ? 'complete' : (q.mode === 'preposition_search' ? 'search' : q.mode === 'near_far_desk' ? 'desk' : q.mode === 'who_whose_mail' ? 'who_whose' : q.mode === 'dialogue_reply' ? 'dialogue' : 'mail'));
  return {
   ...state,
   questId: q.id,
   item: dr?.returnItem || q.item,
   searchRound: dr?.returnSearchRound ?? state.searchRound ?? 0,
   sender: dr?.returnSender !== undefined ? dr.returnSender : null,
   cargo: dr?.returnCargo !== undefined ? dr.returnCargo : null,
   dest: dr?.returnDest !== undefined ? dr.returnDest : null,
   adaptiveQuest: null,
   dailyReview: null,
   revisitReturnQuest: null,
   phase: restoredPhase
  };
 }

 function buildComboTargetReview(state, questData, comboItems, meta = {}){
  if(!Array.isArray(comboItems) || !comboItems.length) return null;
  const dockSlots = [
   {x: 20, y: 19, route: [38, 22]},
   {x: 68, y: 17, route: [60, 22]},
   {x: 84, y: 50, route: [67, 50]}
  ];
  const residents = [];
  const requests = {};
  const comboChoices = {};
  const candidatesById = new Map();
  const messages = {};
  const answers = {};
  const destinations = {};
  const thanks = {};
  const dockMap = {};
  const focusWords = [];
  const sourceQuests = new Set();

  const overflowItems = [];
  for(let idx = 0; idx < comboItems.length; idx++){
   const entry = comboItems[idx];
   const qst = entry.question;
   const srcQ = qst.quest || (questData?.quests || []).find(x => x.id === qst.questId);
   if(!srcQ || !qst.cand) continue;
   // Pick a resident from srcQ not already used in this review bag; overflow remaining targets into queue (never drop!)
   let person = qst.person;
   if(!person || residents.includes(person) || !srcQ.voices?.messages?.[person]?.[qst.cand.id]){
    person = (srcQ.residents || []).find(p => !residents.includes(p) && Boolean(srcQ.voices?.messages?.[p]?.[qst.cand.id]));
   }
   if(!person || residents.includes(person)){
    overflowItems.push(entry);
    continue;
   }
   residents.push(person);
   sourceQuests.add(srcQ.id);
   requests[person] = qst.cand.id;
   const ch = Array.isArray(qst.choices) && qst.choices.length ? qst.choices : buildComboChoices(srcQ, qst.cand, {person});
   comboChoices[person] = ch;
   for(const c of ch) candidatesById.set(c.id, c);
   messages[person] = {};
   for(const c of ch){
    if(srcQ.voices?.messages?.[person]?.[c.id]) messages[person][c.id] = srcQ.voices.messages[person][c.id];
    if(srcQ.voices?.answers?.[c.id]) answers[c.id] = srcQ.voices.answers[c.id];
   }
   // P0-2: ALWAYS bind the reassigned resident's own voice key (never Frog playing Bird's audio!)
   const ownMsgKey = srcQ.voices?.messages?.[person]?.[qst.cand.id];
   if(ownMsgKey) messages[person][qst.cand.id] = ownMsgKey;
   else if(qst.msgKey && person === qst.person) messages[person][qst.cand.id] = qst.msgKey;
   const ownAnsKey = srcQ.voices?.answers?.[qst.cand.id] || qst.ansKey;
   if(ownAnsKey) answers[qst.cand.id] = ownAnsKey;
   destinations[person] = srcQ.voices?.destinations?.[person] || person;
   thanks[person] = srcQ.voices?.thanks?.[person] || (person + '-thanks');
   dockMap[person] = dockSlots[(residents.length - 1) % dockSlots.length];
   if(entry.word && !focusWords.includes(entry.word)) focusWords.push(entry.word);
  }
  if(!residents.length) return null;

  const firstCand = comboItems[0].question.cand;
  const nextQueue = [...overflowItems, ...(meta.queue || [])];
  const reviewQuest = {
   id: 'target-review-combo',
   name: 'Daily Post · Target Review',
   mode: 'adaptive_mix',
   region: 'upriver',
   tallyUnit: 'review',
   item: firstCand.item,
   residents,
   colors: [...new Set([...candidatesById.values()].map(c => c.color))],
   candidates: [...candidatesById.values()],
   dockSlots: dockMap,
   sourceQuests: [...sourceQuests],
   focusWords,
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
   // P0-2: Child-facing copy must NEVER reveal target review words before listening!
   mailCopy: [
    'Daily Post · Target Review',
    'A fresh review mailbag is ready! Open a letter and listen closely.',
    '今日跨日复习邮袋准备好啦！拆开一封信，仔细听听朋友需要什么。'
   ],
   completeCopy: [
    'Target Review Complete!',
    'Great cross-day memory check!',
    '今日跨日复习完成！'
   ]
  };
  return {
   ...state,
   questId: reviewQuest.id,
   adaptiveQuest: reviewQuest,
   item: reviewQuest.item,
   requests,
   comboChoices,
   letterOrder: null,
   routeAttempts: {},
   unlockedResidents: [...new Set([...(state.unlockedResidents || []), ...residents])],
   sender: null,
   dest: null,
   cargo: null,
   phase: 'mail',
   crossing: null,
   bagRun: null,
   heard: {},
   played: {},
   help: {},
   slowHelp: {},
   firstChoice: {},
   firstChoiceSnapshot: {},
   basketTextRevealed: {},
   exposed: {},
   corrected: {},
   playbackFailed: {},
   operationHelp: {},
   trialPlayback: {},
   speechHelp: 0,
   dailyReview: {
    date: meta.date || dateKey(),
    runId: meta.runId || Date.now(),
    questId: reviewQuest.id,
    reviewKind: 'target_review',
    adaptive: true,
    focusWords,
    targetIds: meta.targetIds || comboItems.map(i => i.targetId),
    queue: nextQueue,
    returnQuest: meta.returnSnapshot.returnQuest,
    returnPhase: meta.returnSnapshot.returnPhase,
    returnSearchRound: meta.returnSnapshot.returnSearchRound,
    returnItem: meta.returnSnapshot.returnItem,
    returnSender: meta.returnSnapshot.returnSender,
    returnCargo: meta.returnSnapshot.returnCargo,
    returnDest: meta.returnSnapshot.returnDest
   }
  };
 }

 function launchReviewQueue(state, questData, items, meta){
  if(!Array.isArray(items) || !items.length) return null;
  const first = items[0];
  const rest = items.slice(1);
  if(first.question?.kind === 'preposition_search'){
   const next = startSingleSearchReview(state, questData, first.question.questId, first.question.roundId, {
    today: meta.date,
    targetIds: [first.targetId]
   });
   if(!next) return launchReviewQueue(state, questData, rest, meta);
   next.dailyReview = {
    ...next.dailyReview,
    ...meta.returnSnapshot,
    runId: meta.runId,
    reviewKind: 'search_review',
    focusWords: [first.word],
    targetIds: meta.targetIds,
    queue: rest
   };
   return next;
  }
  if(first.question?.kind === 'multi_basket'){
   const next = startBasketReview(state, questData, {
    roundId: first.question.roundId,
    today: meta.date
   });
   if(!next) return launchReviewQueue(state, questData, rest, meta);
   next.dailyReview = {
    ...next.dailyReview,
    ...meta.returnSnapshot,
    runId: meta.runId,
    reviewKind: 'basket_review',
    focusWords: [first.word],
    targetIds: meta.targetIds,
    queue: rest
   };
   return next;
  }
  // Batch consecutive combo_delivery items into one clean 1-3 stop target-review mailbag
  const comboBatch = [first];
  const remaining = [];
  for(const item of rest){
   if(item.question?.kind === 'combo_delivery' && comboBatch.length < 3) comboBatch.push(item);
   else remaining.push(item);
  }
  return buildComboTargetReview(state, questData, comboBatch, {...meta, queue: remaining});
 }

 function startTargetReview(state, questData = DEFAULT_QUESTS, session, options = {}){
  if(!state || !session?.items?.length) return null;
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  const runId = session.runId || Math.max(Date.now(), prevId + 1);
  const returnSnapshot = {
   returnQuest: state.dailyReview?.returnQuest || state.revisitReturnQuest || state.questId,
   returnPhase: state.dailyReview?.returnPhase || state.phase,
   returnSearchRound: state.dailyReview?.returnSearchRound ?? (state.searchRound || 0),
   returnItem: state.dailyReview?.returnItem || state.item,
   returnSender: state.dailyReview?.returnSender !== undefined ? state.dailyReview.returnSender : state.sender,
   returnCargo: state.dailyReview?.returnCargo !== undefined ? state.dailyReview.returnCargo : state.cargo,
   returnDest: state.dailyReview?.returnDest !== undefined ? state.dailyReview.returnDest : state.dest
  };
  return launchReviewQueue(state, questData, session.items, {
   date: options.today || session.date || dateKey(),
   runId,
   targetIds: session.targetIds || session.items.map(i => i.targetId),
   returnSnapshot
  });
 }

 function advanceTargetReview(state, questData = DEFAULT_QUESTS, options = {}){
  const queue = state?.dailyReview?.queue;
  if(!Array.isArray(queue) || !queue.length){
   return returnToMainTrip(state, questData);
  }
  const dr = state.dailyReview;
  const returnSnapshot = {
   returnQuest: dr.returnQuest,
   returnPhase: dr.returnPhase,
   returnSearchRound: dr.returnSearchRound,
   returnItem: dr.returnItem,
   returnSender: dr.returnSender,
   returnCargo: dr.returnCargo,
   returnDest: dr.returnDest
  };
  const next = launchReviewQueue(state, questData, queue, {
   date: options.today || dr.date || dateKey(),
   runId: (dr.runId || Date.now()) + 1,
   targetIds: dr.targetIds || [],
   returnSnapshot
  });
  return next || returnToMainTrip(state, questData);
 }

 function startDailyReview(state, questData = DEFAULT_QUESTS, weakWords = []){
  const plan = reviewPlan(state, questData, weakWords);
  if(!plan) return null;
  const {q:best,focusWords,challenge,eligibleCandidates} = plan;
  const next = startDelivery(state, best);
  const focus = new Set(focusWords);
  const reqPool = Array.isArray(eligibleCandidates) && eligibleCandidates.length
   ? eligibleCandidates
   : (mailbag.requestableCandidates ? mailbag.requestableCandidates(best) : (best.candidates || []));
  const matches = c => focus.has(c.color) || focus.has(c.item);
  if(reqPool.length && (focus.size || eligibleCandidates?.length < (best.candidates || []).length)){
   const preferred = shuffle(reqPool.filter(matches));
   const rest = shuffle(reqPool.filter(c=>!matches(c)));
   const deck = [...preferred,...rest];
   for(const [i,p] of best.residents.entries()){
    const target = deck[i % deck.length];
    next.requests[p] = target.id;
    next.comboChoices[p] = buildComboChoices(best, target, {person: p});
   }
  }
  // B01/B02: Complete 2x2 four-choice grids are now standard; challenge mode advances via reduced text
  // support (listenOnly) and fresh shuffling rather than appending a leaky non-requestable 5th distractor.
  if(challenge){
   next.listenOnly = true;
   for(const p of best.residents){
    const target = reqPool.find(c => c.id === next.requests[p]) || best.candidates.find(c => c.id === next.requests[p]);
    if(target) next.comboChoices[p] = buildComboChoices(best, target, {person: p});
   }
  }
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  next.dailyReview = {date:dateKey(), runId:Math.max(Date.now(), prevId+1), questId:best.id,
   focusWords, challenge, returnQuest:state.dailyReview?.returnQuest || state.questId};
  return next;
 }

 // Scaffold fading is derived from observation history, like the review streaks.
  // Keep this state pure: old saves need no new fields and migrate unchanged.
  const DEFAULT_SCAFFOLD = {
   fadeAfter: 2,
   operations: {load: ['mail', 'load'], route: ['route']},
   labels: {load: '开信装货', route: '选路表达'}
  };
  function scaffoldConfig(questData = DEFAULT_QUESTS){
   const raw = questData?.ui?.scaffold || {};
   const fadeAfter = Number.isInteger(raw.fadeAfter) && raw.fadeAfter > 0 ? raw.fadeAfter : DEFAULT_SCAFFOLD.fadeAfter;
   const operations = {};
   for(const [key, phases] of Object.entries(raw.operations || DEFAULT_SCAFFOLD.operations)){
    if(!Array.isArray(phases)) continue;
    const clean = phases.filter(phase => typeof phase === 'string' && phase);
    if(clean.length) operations[key] = clean;
   }
   if(!Object.keys(operations).length){
    for(const [key, phases] of Object.entries(DEFAULT_SCAFFOLD.operations)) operations[key] = [...phases];
   }
   const labels = {...DEFAULT_SCAFFOLD.labels, ...(raw.labels || {})};
   return {fadeAfter, operations, labels};
  }
  function operationStreaks(state, questData = DEFAULT_QUESTS){
   const streaks = Object.fromEntries(Object.keys(scaffoldConfig(questData).operations).map(key => [key, 0]));
   for(const obs of state?.observations || []){
    let operation = null;
    if(obs.skill === 'speak') operation = 'route';
    else if(obs.skill === 'listen'){
     const quest = questData.quests.find(q => q.id === obs.questId);
     if(quest?.mode === 'reed_cove') continue;
     operation = 'load';
    }
    if(!operation || !(operation in streaks) || obs.level === 'paired_practice') continue;
    streaks[operation] = obs.level === 'independent' ? streaks[operation] + 1 : 0;
   }
   return streaks;
  }
  function questionTypes(quest){
   if(!quest) return [];
   const types = ['mode:' + quest.mode];
   if(quest.targetItems?.length) types.push('target-items');
   if(quest.uniqueOrders) types.push('unique-orders');
   if(quest.sealed) types.push('sealed');
   if(quest.quantity) types.push('quantity');
   return types;
  }
  // Name of a parcel as the game shows it. A count above one takes the plural.
  // Supports dual-accent UK/US lexical pairs (e.g. grey/gray, rubber/eraser, lorry/truck).
  function cargoName(questData, colorId, itemId, accent){
   const color = questData?.colors?.[colorId], item = questData?.items?.[itemId];
   if(!item) return (colorId || '') + ' ' + (itemId || '');
   const curAccent = accent || (typeof global.GameAudio?.accent === 'function' ? global.GameAudio.accent() : 'en-GB');
   const isUS = curAccent === 'en-US';
   const baseItem = (isUS && item.usName) ? item.usName : item.name;
   const pluralItem = (isUS && item.usPlural) ? item.usPlural : (item.plural || baseItem + 's');
   const noun = (Number(color?.count) > 1 ? pluralItem : baseItem).toLowerCase();
   const colLabel = ((isUS && color?.usName) ? color.usName : (color?.name || colorId || '')).toLowerCase();
   return colLabel + ' ' + noun;
  }
  // Chinese clue for the same parcel. An item may name its own measure word, e.g. 一根香蕉.
  function cargoZh(questData, colorId, itemId){
   const count = questData?.colors?.[colorId]?.zhName || '', item = questData?.items?.[itemId];
   return (item?.measure ? count.replace('个', item.measure) : count) + (item?.zhName || itemId || '');
  }
  function isNewQuestionType(state, questData = DEFAULT_QUESTS){
   const quest = activeQuest(state, questData);
   if(!quest) return false;
   const seen = new Set();
   for(const id of state.completedQuests || []){
    const done = questData.quests.find(q => q.id === id);
    for(const type of questionTypes(done)) seen.add(type);
   }
   return questionTypes(quest).some(type => !seen.has(type));
  }
  function isReviewRun(state, questData = DEFAULT_QUESTS){
   const quest = activeQuest(state, questData);
   if(quest?.mode === 'review_single') return true;
   return Boolean(state.dailyReview?.questId && state.dailyReview.questId === state.questId);
  }
  function scaffoldStatus(state, questData = DEFAULT_QUESTS, phase = state?.phase){
   const zero = state?.englishLevel !== 'basic';
   if(!zero) return {zero:false, active:false, faded:false, forced:false, operation:null, streak:0, threshold:0, reason:null};
   const config = scaffoldConfig(questData);
   let operation = null;
   for(const [key, phases] of Object.entries(config.operations)){
    if(phases.includes(phase)){ operation = key; break; }
   }
   if(!operation) return {zero:true, active:true, faded:false, forced:false, operation:null, streak:0, threshold:config.fadeAfter, reason:null};
   const streak = operationStreaks(state, questData)[operation] || 0;
   const reason = isReviewRun(state, questData) ? 'review' : isNewQuestionType(state, questData) ? 'new_type' : null;
   const active = streak < config.fadeAfter || Boolean(reason);
   return {zero:true, active, faded:!active, forced:Boolean(reason), operation, streak, threshold:config.fadeAfter, reason};
  }

 function newCove(quest, scene, color = drawFrom(quest.colors)){
  const target = quest.candidates.find(obj => obj.color === color && obj.item === quest.item);
  const candidates = buildComboChoices(quest, target);
  return {challengeId:quest.challengeId || 'frog-bag-1', target, candidates, scene,
   plays:0, heard:false, answerShown:false, operationHelp:false, returned:false, playbackFailed:false};
 }

 function migrateResident(id){ return id === 'rabbit' ? 'duck' : id; }
 function migrateItem(id){ return id === 'scarf' ? 'hat' : id; }

 function migrateSaved(saved, questData = DEFAULT_QUESTS){
  if(!saved?.requests || !Array.isArray(saved.observations)) return null;
  const base = fresh(questData);
  const quest = activeQuest(saved, questData);
  const first = startQuest(questData);
  if(first.residents.every(id => (saved.lit || []).map(migrateResident).includes(id))) base.completedQuests.push(first.id);
  const review = questData.quests.find(q => q.mode === 'review_single');
  if(review && (saved.reviewDone || saved.scarfDone)) base.completedQuests.push(review.id);
  if(saved.invitationOpened){
   const cove = questData.quests.find(q => q.mode === 'reed_cove');
   if(cove) base.completedQuests.push(cove.id);
  }
  base.unlockedResidents = [...new Set([...base.unlockedResidents, ...quest.residents])];
  // Saves from before the scaffold setting default to the English-first level.
  const englishLevel = levelOr(saved.englishLevel, 'basic');
  const listenOnly = Boolean(saved.listenOnly);
  const learningTier = tierOr(saved.learningTier, englishLevel === 'basic' ? 'challenge' : (listenOnly ? 'standard' : 'starter'));
  const basket = Array.isArray(saved.basket) ? saved.basket : [];
  const searchRound = Number.isInteger(saved.searchRound) ? saved.searchRound : 0;
  const deskRound = Number.isInteger(saved.deskRound) ? saved.deskRound : 0;
  const mailRound = Number.isInteger(saved.mailRound) ? saved.mailRound : 0;
  const dialogueRound = Number.isInteger(saved.dialogueRound) ? saved.dialogueRound : 0;
  const trialPlayback = saved.trialPlayback && typeof saved.trialPlayback === 'object' ? saved.trialPlayback : {};
  const firstChoice = saved.firstChoice && typeof saved.firstChoice === 'object' ? saved.firstChoice : {};
  const firstChoiceSnapshot = saved.firstChoiceSnapshot && typeof saved.firstChoiceSnapshot === 'object' ? saved.firstChoiceSnapshot : {};
  const basketTextRevealed = saved.basketTextRevealed && typeof saved.basketTextRevealed === 'object' ? saved.basketTextRevealed : {};
  const slowHelp = saved.slowHelp && typeof saved.slowHelp === 'object' ? saved.slowHelp : {};
  const searchProgress = saved.searchProgress && typeof saved.searchProgress === 'object' ? saved.searchProgress : {};
  const deskProgress = saved.deskProgress && typeof saved.deskProgress === 'object' ? saved.deskProgress : {};
  const mailProgress = saved.mailProgress && typeof saved.mailProgress === 'object' ? saved.mailProgress : {};
  const dialogueProgress = saved.dialogueProgress && typeof saved.dialogueProgress === 'object' ? saved.dialogueProgress : {};
  const familyHoldout = Array.isArray(saved.familyHoldout) ? saved.familyHoldout : [];
  const reviewSkippedDate = typeof saved.reviewSkippedDate === 'string' ? saved.reviewSkippedDate : null;
  const parentTierOverride = saved.parentTierOverride && typeof saved.parentTierOverride === 'object' ? saved.parentTierOverride : null;
  const reverseOrderDone = saved.reverseOrderDone && typeof saved.reverseOrderDone === 'object' ? saved.reverseOrderDone : {};
  const season2Unlocked = Boolean(saved.season2Unlocked);
  const tagLegacyObs = row => {
   if(!row || row.skill !== 'listen') return row;
   if(Number(row.recordVersion) >= 2) return row;
   return {...row, legacyEvidence: true};
  };
  const tagLegacyCommit = row => {
   if(!row || typeof row !== 'object') return row;
   if(Number(row.recordVersion) >= 2) return row;
   return {...row, legacyEvidence: true};
  };
  if(saved.version === 3){
   const observations = (saved.observations || []).map(tagLegacyObs);
   const commitments = Object.fromEntries(Object.entries(saved.commitments || {}).map(([k, v]) => [k, tagLegacyCommit(v)]));
   const knownQuestIds = new Set((questData?.quests || []).map(q => q.id));
   const completedQuests = Array.isArray(saved.completedQuests)
    ? saved.completedQuests.filter(id => knownQuestIds.has(id))
    : base.completedQuests;
   return {...base, ...saved, completedQuests, observations, commitments, englishLevel, learningTier, listenOnly, basket, searchRound, deskRound, mailRound, dialogueRound, trialPlayback, firstChoice, firstChoiceSnapshot, basketTextRevealed, slowHelp, searchProgress, deskProgress, mailProgress, dialogueProgress, familyHoldout, reviewSkippedDate, parentTierOverride, reverseOrderDone, season2Unlocked, questId:quest.id, item:quest.item};
  }
  const firstQuest = startQuest(questData);
  const mappedRequests = {};
  for(const [k, v] of Object.entries(saved.requests)) mappedRequests[migrateResident(k)] = v;
  for(const p of firstQuest.residents){
   if(!mappedRequests[p]) mappedRequests[p] = drawFrom(firstQuest.colors);
  }
  const mappedLit = (saved.lit || []).map(migrateResident).filter((v, i, a) => a.indexOf(v) === i);
  const remapPeople = values => Object.fromEntries(Object.entries(values || {}).map(
   ([person, value]) => [migrateResident(person), value]
  ));
  const mapRecord = row => {
   const mapped = {...row};
   for(const key of ['person','destination']) if(mapped[key]) mapped[key] = migrateResident(mapped[key]);
   if(mapped.item) mapped.item = migrateItem(mapped.item);
   return mapped;
  };
  const commitments = {};
  for(const [key, row] of Object.entries(saved.commitments || {})){
   const mapped = tagLegacyCommit(mapRecord(row));
   const mappedKey = key === row.item + '-' + row.person ? mapped.item + '-' + mapped.person : key;
   commitments[mappedKey] = mapped;
  }
  const migrated = {
   ...base,
   ...saved,
   version: 3,
   englishLevel,
   learningTier,
   listenOnly,
   item: quest.item,
   questId: quest.id,
   requests: mappedRequests,
   lit: mappedLit,
   sender: saved.sender ? migrateResident(saved.sender) : null,
   dest: saved.dest ? migrateResident(saved.dest) : null,
   reviewPerson: (saved.reviewPerson || saved.scarfPerson) ? migrateResident(saved.reviewPerson || saved.scarfPerson) : null,
   reviewDone: Boolean(saved.reviewDone || saved.scarfDone),
   help: {...base.help, ...remapPeople(saved.help)},
   heard: remapPeople(saved.heard), exposed: remapPeople(saved.exposed),
   corrected: remapPeople(saved.corrected), played: remapPeople(saved.played),
   memories: (saved.memories || []).map(mapRecord),
   legacyLamp: saved.version === 1 || Boolean(saved.legacyLamp),
   legacyReview: (saved.version === 1 && saved.item === 'scarf') || Boolean(saved.legacyScarf || saved.legacyReview),
   legacyObservations: saved.version === 1 ? saved.observations : (saved.legacyObservations || []),
   observations: saved.version === 1
    ? []
    : saved.observations.map(row => tagLegacyObs(mapRecord(row))),
   commitments: saved.version === 1 ? {} : commitments
  };
  if(migrated.phase === 'under') migrated.phase = 'bridge';
  return migrated;
 }

 function storageKey(preview){
  return typeof preview === 'string' && preview !== 'reed-cove' ? SAVE_KEY + ':' + preview : SAVE_KEY;
 }

 function newTrip(questData, preview, englishLevel){
  const state = fresh(questData, englishLevel);
  if(!preview) return state;
  const cove = questData.quests.find(q => q.mode === 'reed_cove');
  const earlier = [startQuest(questData), questData.quests.find(q => q.mode === 'review_single')];
  const delivery = questData.quests.find(q => q.id === preview && q.previewLabel);
  if(delivery){
   for(let q = cove; q && q.id !== delivery.id && !earlier.includes(q);){
    earlier.push(q);
    q = questData.quests.find(next => next.id === q.nextQuest);
   }
  }
  const trip = {...state, lit:[...state.unlockedResidents], reviewDone:true, reviewPerson:'duck', hatColor:'red',
   completedQuests:earlier.map(q => q.id), unlockedResidents:[...new Set([...earlier, cove].flatMap(q => q.residents))]};
  if(!delivery) return {...trip, questId:cove.id, item:cove.item, phase:'intro'};
  return startDelivery({...trip, invitationOpened:true, birdInvited:delivery.mode === 'combo_delivery'}, delivery);
 }

 function loadSave(questData = DEFAULT_QUESTS, preview = false){
  const key = storageKey(preview);
  const bridge = !preview ? global.NativeBridge : null;
  const nativeStorage = Boolean(bridge?.storage?.isNativeAvailable?.());
  let raw = null;
  if(nativeStorage){
   raw = bridge.storage.loadState(key);
   if(!raw){
    try {
     raw = localStorage.getItem(key);
     if(raw) bridge.storage.saveState(key, raw);
    } catch {}
   }
  } else {
   const storage = preview ? sessionStorage : localStorage;
   try { raw = storage.getItem(key); }
   catch { return {state: newTrip(questData, preview), storageOK: false}; }
  }
  if(!raw) return {state: newTrip(questData, preview), storageOK: true};
  let recoverLevel;
  try { recoverLevel = JSON.parse(raw)?.englishLevel; } catch {}
  const keepBrokenSave = () => {
   if(nativeStorage){
    try { bridge.storage.saveState(key + ':backup', raw); } catch {}
   } else {
    try { (preview ? sessionStorage : localStorage).setItem(key + ':backup', raw); } catch {}
   }
   return {state: newTrip(questData, preview, recoverLevel), storageOK: true, corrupted: true};
  };
  try {
   const migrated = migrateSaved(JSON.parse(raw), questData);
   return migrated ? {state: migrated, storageOK: true} : keepBrokenSave();
  } catch {
   return keepBrokenSave();
  }
 }

 function saveState(state, preview = false){
  const key = storageKey(preview);
  const json = JSON.stringify(state);
  if(!preview && global.NativeBridge?.storage?.isNativeAvailable?.()){
   return Boolean(global.NativeBridge.storage.saveState(key, json));
  }
  try {
   (preview ? sessionStorage : localStorage).setItem(key, json);
   return true;
  } catch {
   return false;
  }
 }

 const api = {
  SAVE_KEY, DEFAULT_QUESTS, DEFAULT_STORY, DEFAULT_VOCAB, DEFAULT_VOCAB_PLAN,
  dateKey, shuffle, drawFrom, startQuest, buildComboChoices, buildPairChoices, emptyHelp, activeQuest, cargoName, cargoZh,
  fresh, newTrip, startDelivery, startReplayBag, questChain, frontierQuestId, isSeason2Unlocked, isQuestUnlocked, jumpToQuest,
  reviewPlan, startDailyReview,
  TARGET_INTERVALS, computeTargetSchedules, skipTargetReview, returnToMainTrip, startSingleSearchReview, startBasketReview, startTargetReview, advanceTargetReview,
  scaffoldConfig, operationStreaks, scaffoldStatus,
  LEARNING_TIERS, tierOr, tierConfig, applyTier, recommendTier, recommendSingleVariableSupport,
  trialKey, ensureTrialPlayback, beginPromptPlay, settlePromptPlay, freezeTrialChoice, trialPlaybackStatus,
  newCove, migrateResident, migrateItem, migrateSaved, loadSave, saveState
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.GameState = api;
})(typeof window !== 'undefined' ? window : globalThis);
