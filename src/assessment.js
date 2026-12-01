'use strict';
(function(global){
 const LEVEL_LABELS = {
  independent: '首次无帮助',
  paired_practice: '同袋配套练习',
  after_repeat: '重听后',
  after_hint: '提示后',
  after_model: '示范后',
  imitation: '跟读',
  gesture: '指图',
  unconfirmed: '未确认',
  incorrect: '选错'
 };

 const SPEECH_LEVELS = ['independent', 'after_repeat', 'after_hint', 'after_model', 'imitation', 'unconfirmed'];
 const SPEECH_HELP_ORDER = ['independent', 'after_repeat', 'after_hint', 'after_model'];

 function isInStarters(word, startersVocab){
  const key = String(word || '').toLowerCase();
  return Boolean(startersVocab?.words?.[key]);
 }

 function evaluateListeningTrial(trial, isLegacy = false){
  if(!trial?.heard || isLegacy) return null;
  if(trial.color !== trial.requested) return 'incorrect';
  if(trial.answerShown) return 'after_hint';
  if(trial.repeat) return 'after_repeat';
  return 'independent';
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
  if(!trial.heard || trial.playbackFailed || !enoughChoices || !hasColorContrast || !hasItemContrast || !selectedIsCandidate || !targetIsCandidate) return null;
  let level = null;
  if(selected.color !== target.color || selected.item !== target.item) level = 'incorrect';
  else if(trial.answerShown) level = 'after_hint';
  else if(trial.repeat) level = 'after_repeat';
  else level = trial.pairedContext ? 'paired_practice' : 'independent';
  return {
   skill:'listen', level, word: target.color + ' ' + target.item,
   questId:trial.questId, challengeId:trial.challengeId,
   item:target.item, person:trial.person || 'frog', target:{...target}, selected:{...selected},
   candidates:candidates.map(candidate => ({...candidate})),
   heard:trial.heard === true, repeat:trial.repeat === true,
   answerShown:trial.answerShown === true, operationHelp:trial.operationHelp === true,
   playbackFailed:trial.playbackFailed === true, time:trial.time || new Date().toISOString()
  };
 }

 function createObservation({skill, word, level, person, item, questId, startersVocab, time}){
  const normalized = String(word || '').toLowerCase();
  return {
   skill,
   word: normalized,
   level,
   person,
   item,
   questId,
   inStarters: isInStarters(normalized, startersVocab),
   time: time || new Date().toISOString()
  };
 }

 function summarizeStartersProgress(observations, questData, startersVocab){
  const listenContexts = {};
  const speakIndependent = new Set();
  const seenWords = new Set();

  for(const obs of observations || []){
   const w = String(obs.word || '').toLowerCase();
   if(!isInStarters(w, startersVocab)) continue;
   seenWords.add(w);
   if(obs.skill === 'listen' && obs.level === 'independent'){
    listenContexts[w] ??= new Set();
    listenContexts[w].add((obs.item || '') + ':' + (obs.person || ''));
   }
   if(obs.skill === 'speak' && obs.level === 'independent'){
    speakIndependent.add(w);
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
   practiceWords
  };
 }

 const api = {
  LEVEL_LABELS,
  SPEECH_LEVELS,
  SPEECH_HELP_ORDER,
  isInStarters,
  evaluateListeningTrial,
  evaluateComboTrial, evaluateCoveTrial:evaluateComboTrial,
  createObservation,
  summarizeStartersProgress
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.Assessment = api;
})(typeof window !== 'undefined' ? window : globalThis);
