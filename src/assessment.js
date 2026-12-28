'use strict';
(function(global){
 const EVIDENCE_VERSION = 2;

 const LEVEL_LABELS = {
  independent: '首次无帮助',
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

 const ELIGIBLE_LISTEN_LEVELS = new Set([
  'independent', 'incorrect', 'after_repeat', 'after_slow', 'after_hint', 'text_assisted'
 ]);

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

 function classifyListeningTrial(trial = {}){
  if(trial.isLegacy) return {eligible: false, level: 'excluded', reason: 'legacy'};
  if(trial.onlyOption) return {eligible: false, level: 'excluded', reason: 'only_option'};
  if(trial.playbackFailed) return {eligible: false, level: 'excluded', reason: trial.audioStatus && trial.audioStatus !== 'completed' ? trial.audioStatus : 'playback_failed'};
  if(trial.audioStatus && trial.audioStatus !== 'completed') return {eligible: false, level: 'excluded', reason: trial.audioStatus};
  if(!trial.heard) return {eligible: false, level: 'excluded', reason: 'not_heard'};
  if(trial.hasValidContrast === false) return {eligible: false, level: 'excluded', reason: 'invalid_contrast'};

  const exact = trial.exact !== undefined ? Boolean(trial.exact) : true;
  if(!exact) return {eligible: true, level: 'incorrect', reason: null};
  if(trial.answerShown || trial.clueRevealed) return {eligible: true, level: 'after_hint', reason: null};
  if(trial.textRevealed) return {eligible: true, level: 'text_assisted', reason: null};
  if(trial.slowPlay) return {eligible: true, level: 'after_slow', reason: null};
  if(trial.repeat) return {eligible: true, level: 'after_repeat', reason: null};
  if(trial.pairedContext) return {eligible: false, level: 'paired_practice', reason: 'paired_context'};
  return {eligible: true, level: 'independent', reason: null};
 }

 function evaluateListeningTrial(trial, isLegacy = false){
  if(!trial) return null;
  const cls = classifyListeningTrial({
   ...trial,
   isLegacy,
   exact: trial.color === trial.requested
  });
  if(cls.level === 'excluded') return null;
  return cls.level;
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
  const exact = selected.color === target.color && selected.item === target.item;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast,
   exact
  });
  if(cls.level === 'excluded') return null;
  return {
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
   operationHelp:trial.operationHelp === true, pairedContext:trial.pairedContext === true,
   playbackFailed:trial.playbackFailed === true,
   ...(trial.audioStatus ? {audioStatus: trial.audioStatus} : {}),
   ...(trial.audioSource ? {audioSource: trial.audioSource} : {}),
   ...(trial.audioPlayId ? {audioPlayId: trial.audioPlayId} : {}),
   time:trial.time || new Date().toISOString()
  };
 }

 function evaluateBasketTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  const items = [...new Set((trial.order || []).map(o => String(o.item || '').toLowerCase()).filter(Boolean))];
  return {
   recordVersion: EVIDENCE_VERSION,
   skill: 'listen',
   mode: 'multi_basket',
   level: cls.level,
   word: trial.orderText || items.join(' '),
   basketItems: items,
   questId: trial.questId,
   challengeId: trial.challengeId,
   ...(trial.trialId ? {trialId: trial.trialId} : {}),
   item: items[0] || '',
   person: trial.person || '',
   exact: Boolean(trial.exact),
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
 }

 function evaluateSearchTrial(trial, priorCommitment){
  if(!trial?.questId || !trial?.challengeId || priorCommitment) return null;
  const cls = classifyListeningTrial({
   ...trial,
   hasValidContrast: trial.hasContrasts !== false,
   exact: Boolean(trial.exact)
  });
  if(cls.level === 'excluded') return null;
  return {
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
 }

 function dedupeKeyForRecord(rec, fallbackIdx){
  if(rec?.trialId) return 'trial:' + rec.trialId;
  if(rec?.questId && rec?.challengeId) return 'qc:' + rec.questId + ':' + rec.challengeId;
  if(rec?.questId && rec?.person && (rec?.item || rec?.word)) return 'qpi:' + rec.questId + ':' + rec.person + ':' + (rec.item || rec.word);
  return 'idx:' + fallbackIdx;
 }

 function summarizeListeningEvidence(input){
  const list = Array.isArray(input) ? input : (input?.observations || []);
  const commitments = (!Array.isArray(input) && input?.commitments && typeof input.commitments === 'object')
   ? Object.values(input.commitments)
   : [];
  const seen = new Map();
  let idx = 0;

  for(const obs of list){
   if(!obs || (obs.skill && obs.skill !== 'listen')) continue;
   const key = dedupeKeyForRecord(obs, idx++);
   if(seen.has(key)) continue;
   const level = obs.level || classifyListeningTrial(obs).level;
   const reason = obs.exclusionReason || (level === 'excluded' ? classifyListeningTrial(obs).reason : null);
   seen.set(key, {level, reason});
  }

  for(const trial of commitments){
   if(!trial) continue;
   const key = dedupeKeyForRecord(trial, idx++);
   if(seen.has(key)) continue;
   const exact = trial.exact !== undefined
    ? Boolean(trial.exact)
    : (trial.target && trial.selected)
     ? (trial.selected.color === trial.target.color && trial.selected.item === trial.target.item)
     : (trial.requested !== undefined ? trial.color === trial.requested : true);
   const cls = classifyListeningTrial({...trial, exact});
   seen.set(key, {level: cls.level, reason: trial.exclusionReason || cls.reason});
  }

  const counts = {
   independent: 0,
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
  const denominator = counts.independent + counts.incorrect + counts.after_repeat + counts.after_slow + counts.after_hint + counts.text_assisted;
  return {
   numerator,
   denominator,
   rate: denominator > 0 ? numerator / denominator : null,
   counts,
   practice: counts.paired_practice,
   excluded: counts.excluded,
   excludedByReason,
   totalRecorded: seen.size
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
   if(obs.skill !== 'listen' || obs.level === 'excluded' || obs.level === 'paired_practice') continue;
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
    } else if(obs.level === 'after_hint' || obs.level === 'text_assisted'){
     weakWords[obs.target.color] = (weakWords[obs.target.color] || 0) + 1;
     weakWords[obs.target.item] = (weakWords[obs.target.item] || 0) + 1;
    }
   } else if(obs.word){
    const w = String(obs.word).toLowerCase();
    if(obs.level === 'incorrect') weakWords[w] = (weakWords[w] || 0) + 2;
    else if(obs.level === 'after_hint' || obs.level === 'text_assisted') weakWords[w] = (weakWords[w] || 0) + 1;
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
   if(o.skill !== 'listen' || !o.time || !ELIGIBLE_LISTEN_LEVELS.has(o.level)) continue;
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
  EVIDENCE_VERSION,
  recentListening,
  LEVEL_LABELS,
  ELIGIBLE_LISTEN_LEVELS,
  SPEECH_LEVELS,
  SPEECH_HELP_ORDER,
  isInStarters,
  wordThemes,
  extractWords,
  classifyListeningTrial,
  evaluateListeningTrial,
  evaluateComboTrial, evaluateCoveTrial:evaluateComboTrial,
  evaluateBasketTrial,
  evaluateSearchTrial,
  summarizeListeningEvidence,
  createObservation,
  summarizeStartersProgress,
  diagnoseErrors,
  summarizeByTheme
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.Assessment = api;
})(typeof window !== 'undefined' ? window : globalThis);
