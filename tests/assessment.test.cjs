'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GameState = require('../src/state.js');
const Assessment = require('../src/assessment.js');

const ROOT = path.resolve(__dirname, '..');
const questsData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quests.json'), 'utf8'));
const baselineQuests = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/quests-baseline.json'), 'utf8'));
const startersVocab = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/starters-vocab.json'), 'utf8'));

// 1. Independent color draws produce all 4 combinations.
const combos = new Set();
const origRandom = Math.random;
try {
 for(const a of [0.1, 0.9]){
  for(const b of [0.1, 0.9]){
   const seq = [a, b, 0.3];
   Math.random = () => seq.shift();
   const s = GameState.fresh(questsData);
   combos.add(s.requests.duck + '-' + s.requests.bear);
  }
 }
} finally {
 Math.random = origRandom;
}
assert.equal(combos.size, 4, 'Should support all 4 independent resident color combinations');

// 2. Legacy v1 save migration (rabbit -> duck, scarf -> hat, legacy observations isolated).
const migratedV1 = GameState.migrateSaved({
 version: 1,
 phase: 'under',
 item: 'scarf',
 lit: ['rabbit'],
 requests: {rabbit: 'red', bear: 'blue'},
 scarfPerson: 'rabbit',
 observations: [{skill: 'listen', word: 'red', person: 'rabbit', item: 'lamp', level: 'independent'}]
}, questsData);
assert.equal(migratedV1.version, 3);
assert.equal(migratedV1.phase, 'bridge');
assert.equal(migratedV1.item, 'hat');
assert.deepEqual(migratedV1.lit, ['duck']);
assert.equal(migratedV1.reviewPerson, 'duck');
assert.equal(migratedV1.legacyLamp, true);
assert.equal(migratedV1.legacyReview, true);
assert.equal(migratedV1.legacyObservations.length, 1);
assert.equal(migratedV1.observations.length, 0);

// 3. Listening trial evaluation rules.
assert.equal(Assessment.evaluateListeningTrial({heard: false, color: 'blue', requested: 'blue'}), null);
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue'}, true), null);
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'red', requested: 'blue'}), 'incorrect');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue', answerShown: true}), 'after_hint');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue', repeat: true}), 'after_repeat');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue'}), 'independent');

// 4. First cove handoff retains the exact combination and excludes retry evidence.
const coveTrial = {
 questId:'voyage-3-frog-bag', challengeId:'frog-bag-1',
 target:{id:'red-bag',color:'red',item:'bag'},
 selected:{id:'red-bag',color:'red',item:'bag'},
 candidates:[
  {id:'red-bag',color:'red',item:'bag'},
  {id:'blue-bag',color:'blue',item:'bag'},
  {id:'red-hat',color:'red',item:'hat'},
  {id:'blue-hat',color:'blue',item:'hat'}
 ], heard:true, repeat:false, answerShown:false, time:'2026-11-30T00:00:00.000Z'
};
const coveObservation = Assessment.evaluateCoveTrial(coveTrial, null);
assert.equal(coveObservation.level, 'independent');
assert.equal(coveObservation.word, 'red bag');
assert.equal(coveObservation.selected.id, 'red-bag');
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, selected:{id:'blue-bag',color:'blue',item:'bag'}}, coveObservation), null);
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, candidates:[coveTrial.candidates[0]], selected:coveTrial.target}, null), null);
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, candidates:[...coveTrial.candidates, {...coveTrial.candidates[0]}]}, null), null, 'Duplicate candidate ids cannot count as genuine choice');
const sameColorWrongItem = Assessment.evaluateCoveTrial({...coveTrial, selected:{id:'red-hat',color:'red',item:'hat'}}, null);
assert.equal(sameColorWrongItem.level, 'incorrect', 'A same-color hat is still the wrong combination');
assert.equal(sameColorWrongItem.word, 'red bag', 'Combination observations retain target context');
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, heard:false}, null), null);
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, playbackFailed:true}, null), null);
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, candidates:[coveTrial.candidates[0], coveTrial.candidates[1]]}, null), null, 'Two bag colors alone do not form combination evidence');
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, candidates:[coveTrial.candidates[0], coveTrial.candidates[2]]}, null), null, 'Two same-color items alone do not form combination evidence');
const firstWrong = Assessment.evaluateCoveTrial({...coveTrial, selected:{id:'blue-bag',color:'blue',item:'bag'}}, null);
assert.equal(firstWrong.level, 'incorrect');
assert.equal(Assessment.evaluateCoveTrial(coveTrial, firstWrong), null);
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, repeat:true}, null).level, 'after_repeat');
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, answerShown:true}, null).level, 'after_hint');
assert.equal(Assessment.evaluateCoveTrial({...coveTrial, operationHelp:true}, null).level, 'independent', 'Operation help does not expose the answer');

const savedChallenge = {'voyage-3-frog-bag:frog-bag-1': coveTrial};
assert.equal(Assessment.evaluateCoveTrial(coveTrial, savedChallenge['voyage-3-frog-bag:frog-bag-1']), null, 'Saved first commitment deduplicates after refresh');

// 4. Starters progress summary requires >= 2 distinct contexts for masteredListen and filters out non-Starters words.
const obs = [
 Assessment.createObservation({skill: 'listen', word: 'blue', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'blue', level: 'independent', person: 'bear', item: 'hat', questId: 'voyage-2-hats', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'red', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'speak', word: 'duck', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'rabbit', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab})
];
assert.equal(obs[0].inStarters, true);
assert.equal(obs[4].inStarters, false);

const summary = Assessment.summarizeStartersProgress(obs, questsData, startersVocab);
assert.deepEqual(summary.masteredListen, ['blue']);
assert.deepEqual(summary.singleListen, ['red']);
assert.deepEqual(summary.speakIndependent, ['duck']);
assert.equal(summary.seenCount, 3);
const plannedWords = new Set([
 ...Object.values(questsData.residents).filter(r => r.inStarters).map(r => r.vocabWord),
 ...Object.values(questsData.colors).filter(c => c.inStarters).map(c => c.vocabWord),
 ...Object.values(questsData.items).filter(i => i.inStarters).map(i => i.vocabWord)
]);
assert.equal(summary.plannedCount, plannedWords.size);
const baselineSummary = Assessment.summarizeStartersProgress([], baselineQuests, startersVocab);
assert.equal(baselineSummary.plannedCount, 6, 'Baseline quest fixture should retain the original planned vocabulary count');
assert.equal(summary.totalStarters, startersVocab.totalWords);

console.log('PASS: state, legacy migration, listening evaluation, and Starters progress summary');

const diagonal = {...coveTrial, candidates:[coveTrial.target, {id:'blue-hat',color:'blue',item:'hat'}]};
assert.equal(Assessment.evaluateComboTrial(diagonal), null);
assert.equal(Assessment.evaluateComboTrial({...coveTrial, person:'bird'}).person, 'bird');

// 5. Combo observations credit component Starters words, error diagnostics, and theme summaries.
const comboSummary = Assessment.summarizeStartersProgress([coveObservation, sameColorWrongItem], questsData, startersVocab);
assert.equal(comboSummary.seenCount, 2, 'Combo observations should credit both color and item Starters words');
assert.ok(comboSummary.singleListen.includes('red') && comboSummary.singleListen.includes('bag'));
assert.ok(comboSummary.comboIndependent.includes('red bag'));
const diag = Assessment.diagnoseErrors([coveObservation, sameColorWrongItem]);
assert.equal(diag.colorErrorCount, 0);
assert.equal(diag.itemErrorCount, 1);
assert.ok(diag.weakWords.includes('bag'));
const themeRows = Assessment.summarizeByTheme([coveObservation], startersVocab);
const clothesTheme = themeRows.find(r => r.theme === 'At the clothes shop');
assert.ok(clothesTheme && clothesTheme.seen >= 1 && clothesTheme.independent >= 1, 'Theme summary should reflect combo words');

// 6. Adaptive SRS Daily Review targets weak words and preserves history.
const baseState = GameState.fresh(questsData);
baseState.completedQuests.push('voyage-6-costumes', 'voyage-8-festival-finale');
const daily = GameState.startDailyReview(baseState, questsData, ['pink', 'dress']);
assert.equal(daily.questId, 'voyage-6-costumes', 'Daily review should pick the combo quest matching weak words');
assert.ok(daily.dailyReview && daily.dailyReview.focusWords.includes('pink'));
assert.equal(daily.phase, 'mail');
assert.ok(daily.completedQuests.includes('voyage-8-festival-finale'), 'Daily review preserves completed quest history');

// 7. Replay bag allocates a distinct runId while keeping commitments and completed quests intact.
const costumeQuest = questsData.quests.find(q => q.id === 'voyage-6-costumes');
const replayed = GameState.startReplayBag(daily, costumeQuest);
assert.equal(replayed.questId, 'voyage-6-costumes');
assert.equal(replayed.phase, 'mail');
assert.equal(replayed.dailyReview, null, 'Replay bag clears dailyReview mode');
assert.ok(replayed.bagRun && replayed.bagRun.runId > daily.dailyReview.runId, 'Replay runId is strictly monotonic');
assert.ok(replayed.completedQuests.includes('voyage-6-costumes'));

// 8. Independent mastery after an error decays weak word priority in diagnoseErrors.
const wrongDress = Assessment.evaluateComboTrial({
 questId: 'voyage-6-costumes', challengeId: 'bird', person: 'bird',
 target: {id: 'pink-dress', color: 'pink', item: 'dress'},
 selected: {id: 'pink-shirt', color: 'pink', item: 'shirt'},
 candidates: [
  {id: 'pink-dress', color: 'pink', item: 'dress'},
  {id: 'pink-shirt', color: 'pink', item: 'shirt'},
  {id: 'purple-dress', color: 'purple', item: 'dress'},
  {id: 'purple-shirt', color: 'purple', item: 'shirt'}
 ],
 heard: true
});
const goodDress1 = Assessment.evaluateComboTrial({
 questId: 'voyage-6-costumes', challengeId: 'bird:review:1', person: 'bird',
 target: {id: 'pink-dress', color: 'pink', item: 'dress'},
 selected: {id: 'pink-dress', color: 'pink', item: 'dress'},
 candidates: [
  {id: 'pink-dress', color: 'pink', item: 'dress'},
  {id: 'pink-shirt', color: 'pink', item: 'shirt'},
  {id: 'purple-dress', color: 'purple', item: 'dress'},
  {id: 'purple-shirt', color: 'purple', item: 'shirt'}
 ],
 heard: true
});
const goodDress2 = {...goodDress1, challengeId: 'bird:review:2'};
assert.ok(Assessment.diagnoseErrors([wrongDress]).weakWords.includes('dress'));
assert.ok(Assessment.diagnoseErrors([wrongDress, goodDress1]).weakWords.includes('dress'), 'One independent win lowers but does not yet clear a prior mistake');
assert.ok(!Assessment.diagnoseErrors([wrongDress, goodDress1, goodDress2]).weakWords.includes('dress'), 'Two independent wins clear the weak word');

// 9. A04 Evidence Table: 5 canonical cases verify numerator (1), denominator (4), and excluded (1).
{
 const baseCandidates = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-bag', color: 'green', item: 'bag'}
 ];
 const baseTarget = baseCandidates[0];
 const mkTrial = (id, overrides = {}) => ({
  questId: 'voyage-5-jackets',
  challengeId: id,
  trialId: 'voyage-5-jackets:main:' + id,
  person: 'bird',
  target: baseTarget,
  selected: baseTarget,
  candidates: baseCandidates,
  heard: true,
  audioStatus: 'completed',
  playbackFailed: false,
  repeat: false,
  slowPlay: false,
  answerShown: false,
  textRevealed: false,
  ...overrides
 });

 // Case 1: 首错后改对 (wrong first choice -> retry with same trialId must NOT overwrite or add)
 const tWrong = mkTrial('case-1', {selected: baseCandidates[1]});
 const oWrong = Assessment.evaluateComboTrial(tWrong, null);
 const oRetry = Assessment.evaluateComboTrial(mkTrial('case-1', {selected: baseTarget}), tWrong);
 assert.equal(oWrong.level, 'incorrect');
 assert.equal(oRetry, null, 'retry on committed trial produces no second observation');

 // Case 2: 主动重听 (heard + repeat -> after_repeat; in denominator, NOT in numerator, NOT penalized as weak)
 const tRepeat = mkTrial('case-2', {repeat: true});
 const oRepeat = Assessment.evaluateComboTrial(tRepeat, null);
 assert.equal(oRepeat.level, 'after_repeat');
 assert.deepEqual(Assessment.diagnoseErrors([oRepeat]).weakWords, [], 'voluntary replay is not penalized as weak');

 // Case 3: 无声 (no_engine / !heard -> excluded from both numerator and denominator, tracked as excluded)
 const tSilent = mkTrial('case-3', {heard: false, audioStatus: 'no_engine', playbackFailed: true});
 const oSilent = Assessment.evaluateComboTrial(tSilent, null);
 assert.equal(oSilent, null, 'silent/no_engine produces no listening observation');

 // Case 4: 提示后答对 (answerShown -> after_hint; in denominator, NOT in numerator)
 const tHint = mkTrial('case-4', {answerShown: true});
 const oHint = Assessment.evaluateComboTrial(tHint, null);
 assert.equal(oHint.level, 'after_hint');

 // Case 5: 有效首答 (heard + no help/repeat/text + exact -> independent; in BOTH numerator and denominator)
 const tGood = mkTrial('case-5');
 const oGood = Assessment.evaluateComboTrial(tGood, null);
 assert.equal(oGood.level, 'independent');

 // Summarize combined observations + commitments (including duplicate retry attempt)
 const summary5 = Assessment.summarizeListeningEvidence({
  observations: [oWrong, oRepeat, oHint, oGood, {...oGood}], // duplicate oGood must dedupe!
  commitments: {
   'case-1': tWrong,
   'case-2': tRepeat,
   'case-3': tSilent,
   'case-4': tHint,
   'case-5': tGood
  }
 });
 assert.equal(summary5.numerator, 1, 'A04: 1 independent out of 5 cases');
 assert.equal(summary5.denominator, 4, 'A04: 4 eligible trials (wrong + repeat + hint + independent)');
 assert.equal(summary5.excluded, 1, 'A04: 1 silent trial excluded from denominator');
 assert.equal(summary5.excludedByReason.no_engine, 1);
 assert.equal(summary5.rate, 0.25);

 // Slow play, text revealed, onlyOption, pairedContext, and SceneSearch evaluation
 assert.equal(Assessment.classifyListeningTrial({heard: true, audioStatus: 'completed', exact: true, slowPlay: true}).level, 'after_slow');
 assert.equal(Assessment.classifyListeningTrial({heard: true, audioStatus: 'completed', exact: true, textRevealed: true}).level, 'text_assisted');
 assert.equal(Assessment.classifyListeningTrial({heard: true, audioStatus: 'completed', exact: true, onlyOption: true}).level, 'excluded');
 assert.equal(Assessment.classifyListeningTrial({heard: true, audioStatus: 'completed', exact: true, pairedContext: true}).level, 'paired_practice');

 const searchUnheard = Assessment.evaluateSearchTrial({
  questId: 'voyage-18-cottage-search', challengeId: 'cottage-clock', trialId: 'voyage-18-cottage-search:main:cottage-clock',
  exact: true, heard: false, audioStatus: 'idle', hasContrasts: true, searchWords: ['clock', 'under', 'table']
 }, null);
 assert.equal(searchUnheard, null, 'Unheard SceneSearch round produces 0 observations');

 const searchIndependent = Assessment.evaluateSearchTrial({
  questId: 'voyage-18-cottage-search', challengeId: 'cottage-clock', trialId: 'voyage-18-cottage-search:main:cottage-clock',
  exact: true, heard: true, audioStatus: 'completed', hasContrasts: true, searchWords: ['clock', 'under', 'table']
 }, null);
 assert.equal(searchIndependent.level, 'independent');
 assert.equal(searchIndependent.recordVersion, 2);
}
