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
  return Boolean(startersVocab?.words && Object.prototype.hasOwnProperty.call(startersVocab.words, key));
 }

 function wordThemes(word, startersVocab){
  const key = String(word || '').toLowerCase();
  const entry = startersVocab?.words?.[key];
  if(!entry) return [];
  if(Array.isArray(entry)) return entry.map(idx => startersVocab.themes?.[idx]).filter(Boolean);
  if(Array.isArray(entry.themes)) return entry.themes;
  return [];
 }

 function extractWords(obs, startersVocab){
  const list = [];
  if(Array.isArray(obs?.searchWords) && obs.searchWords.length){
   for(const w of obs.searchWords){
    const word = String(w || '').toLowerCase().trim();
    if(isInStarters(word, startersVocab)){
     list.push({word, part: 'search', correct: obs.level !== 'incorrect'});
    }
   }
   return list;
  }
  if(Array.isArray(obs?.basketItems) && obs.basketItems.length){
   for(const w of obs.basketItems){
    const word = String(w || '').toLowerCase().trim();
    if(isInStarters(word, startersVocab)){
     list.push({word, part: 'item', correct: obs.level !== 'incorrect'});
    }
   }
   return list;
  }
  if(obs?.target && obs?.selected){
   if(obs.target.color) list.push({word: String(obs.target.color).toLowerCase(), part: 'color', correct: obs.selected.color === obs.target.color});
   if(obs.target.item) list.push({word: String(obs.target.item).toLowerCase(), part: 'item', correct: obs.selected.item === obs.target.item});
   return list.filter(item => isInStarters(item.word, startersVocab));
  }
  const w = String(obs?.word || '').toLowerCase().trim();
  if(isInStarters(w, startersVocab)) return [{word: w, part: 'single', correct: obs.level !== 'incorrect'}];
  return [];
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

 function evaluateBasketTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  if(!trial.heard || trial.playbackFailed) return null;
  let level = 'independent';
  if(!trial.exact) level = 'incorrect';
  else if(trial.answerShown) level = 'after_hint';
  else if(trial.repeat) level = 'after_repeat';
  const items = [...new Set((trial.order || []).map(o => String(o.item || '').toLowerCase()).filter(Boolean))];
  return {
   skill: 'listen',
   mode: 'multi_basket',
   level,
   word: trial.orderText || items.join(' '),
   basketItems: items,
   questId: trial.questId,
   challengeId: trial.challengeId,
   item: items[0] || '',
   person: trial.person || '',
   heard: true,
   repeat: trial.repeat === true,
   answerShown: trial.answerShown === true,
   listenOnly: trial.listenOnly === true,
   time: trial.time || new Date().toISOString()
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
  const comboIndependent = new Set();

  for(const obs of observations || []){
   const extracted = extractWords(obs, startersVocab);
   if(!extracted.length) continue;
   const ctxKey = (obs.questId || '') + ':' + (obs.item || obs.target?.item || '') + ':' + (obs.person || '');
   if(obs.target && obs.selected && obs.skill === 'listen' && obs.level === 'independent'){
    comboIndependent.add(String(obs.word || '').toLowerCase());
   }
   for(const {word: w} of extracted){
    seenWords.add(w);
    if(obs.skill === 'listen' && obs.level === 'independent'){
     listenContexts[w] ??= new Set();
     listenContexts[w].add(ctxKey);
    }
    if(obs.skill === 'speak' && obs.level === 'independent'){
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

 function diagnoseErrors(observations){
  const colorMistakes = {};
  const itemMistakes = {};
  const weakWords = {};
  let totalListen = 0, independentListen = 0, comboTrials = 0, colorErrorCount = 0, itemErrorCount = 0;
  for(const obs of observations || []){
   if(obs.skill !== 'listen') continue;
   totalListen++;
   if(obs.level === 'independent') independentListen++;
   if(obs.target && obs.selected){
    comboTrials++;
    const wrongColor = obs.selected.color !== obs.target.color;
    const wrongItem = obs.selected.item !== obs.target.item;
    if(wrongColor){
     colorErrorCount++;
     colorMistakes[obs.target.color] = (colorMistakes[obs.target.color] || 0) + 1;
     weakWords[obs.target.color] = (weakWords[obs.target.color] || 0) + 2;
    }
    if(wrongItem){
     itemErrorCount++;
     itemMistakes[obs.target.item] = (itemMistakes[obs.target.item] || 0) + 1;
     weakWords[obs.target.item] = (weakWords[obs.target.item] || 0) + 2;
    }
    if(obs.level === 'independent'){
     if(obs.target.color && weakWords[obs.target.color]) weakWords[obs.target.color] = Math.max(0, weakWords[obs.target.color] - 1);
     if(obs.target.item && weakWords[obs.target.item]) weakWords[obs.target.item] = Math.max(0, weakWords[obs.target.item] - 1);
    } else if(obs.level === 'after_hint' || obs.level === 'after_repeat'){
     weakWords[obs.target.color] = (weakWords[obs.target.color] || 0) + 1;
     weakWords[obs.target.item] = (weakWords[obs.target.item] || 0) + 1;
    }
   } else if(obs.word){
    const w = String(obs.word).toLowerCase();
    if(obs.level === 'incorrect') weakWords[w] = (weakWords[w] || 0) + 2;
    else if(obs.level === 'after_hint' || obs.level === 'after_repeat') weakWords[w] = (weakWords[w] || 0) + 1;
    else if(obs.level === 'independent' && weakWords[w]) weakWords[w] = Math.max(0, weakWords[w] - 1);
   }
  }
  const hints = [];
  if(!totalListen){
   hints.push('尚未形成完整听力观察，可先带孩子听完一封信并完成首趟装货出航。');
  } else {
   const rate = Math.round((independentListen / totalListen) * 100);
   hints.push('听力独立正确率 ' + rate + '%（' + independentListen + '/' + totalListen + '）。');
   if(comboTrials > 0){
    if(colorErrorCount === 0 && itemErrorCount === 0) hints.push('双信息组合（特征 + 物品）表现稳健！');
    else if(itemErrorCount > colorErrorCount) hints.push('特征辨识较稳，物品词（' + Object.keys(itemMistakes).join('、') + '）偶有混淆，每日邮袋将优先安排同特征不同物对比。');
    else if(colorErrorCount > itemErrorCount) hints.push('物品辨识较稳，特征词（' + Object.keys(colorMistakes).join('、') + '）可结合同物不同特征多巩固。');
    else hints.push('特征与物品同时辨认时偶有顾此失彼，可善用「🐢 慢速重听」帮孩子拆解两个信息点。');
   }
  }
  return {
   totalListen, independentListen, comboTrials, colorErrorCount, itemErrorCount,
   colorMistakes, itemMistakes,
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
   for(const {word: w} of extractWords(obs, startersVocab)){
    for(const t of wordThemes(w, startersVocab)){
     seenByTheme[t]?.add(w);
     if(obs.level === 'independent') independentByTheme[t]?.add(w);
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
  for(const o of observations){
   if(o.skill !== 'listen' || !o.time || o.level === 'paired_practice') continue;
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

 const api = {
  recentListening,
  LEVEL_LABELS,
  SPEECH_LEVELS,
  SPEECH_HELP_ORDER,
  isInStarters,
  wordThemes,
  extractWords,
  evaluateListeningTrial,
  evaluateComboTrial, evaluateCoveTrial:evaluateComboTrial,
  evaluateBasketTrial,
  createObservation,
  summarizeStartersProgress,
  diagnoseErrors,
  summarizeByTheme
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.Assessment = api;
})(typeof window !== 'undefined' ? window : globalThis);
