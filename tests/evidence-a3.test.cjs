'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');
const SceneSearch = require('../src/scene-search.js');
const Wordbook = require('../src/wordbook.js');

// ==========================================================================
// A07: Contrast-based word meaning, condition, error attribution & whole-trial split
// ==========================================================================

// Case 1: 全员持球不加 ball ("Give the ball to the dog who is running!")
{
 const q20 = quests.quests.find(q => q.id === 'voyage-20-beach-actions');
 const r0 = SceneSearch.createSession(q20, 0); // all 4 placements hold item: 'ball'
 const obs1 = Assessment.evaluateSearchTrial({
  questId: q20.id,
  challengeId: r0.roundId,
  trialId: q20.id + ':main:' + r0.roundId,
  mode: 'action_search',
  exact: true,
  heard: true,
  audioStatus: 'completed',
  hasContrasts: true,
  target: r0.target,
  selected: r0.target,
  placements: r0.placements,
  searchWords: ['ball', 'run', 'dog'],
  person: 'dog',
  item: 'ball'
 }, null);

 const ev = Assessment.analyzeWordEvidence(obs1, vocab);
 const ballEntry = ev.words.find(w => w.word === 'ball');
 const runEntry = ev.words.find(w => w.word === 'run');
 assert.ok(ballEntry && ballEntry.tested === false && ballEntry.exposureOnly === true, 'Everyone holding ball -> ball is exposureOnly (tested=false)');
 assert.ok(runEntry && runEntry.tested === true, 'Another dog doing different action -> run IS contrasted (tested=true)');

 // Even across two separate beach contexts where all spots hold ball, ball NEVER becomes independent/mastered!
 const obs2 = {...obs1, questId: 'voyage-20-beach-actions-b', challengeId: 'beach-dog-run-2', trialId: 'beach-2'};
 const prog = Assessment.summarizeStartersProgress([obs1, obs2], quests, vocab);
 assert.ok(!prog.singleListen.includes('ball') && !prog.masteredListen.includes('ball'), 'ball must NEVER be credited as independent listening when all candidates hold ball');
 assert.ok(prog.masteredListen.includes('run'), 'contrasted action run IS credited');

 // Strict dual-contrast check: only when BOTH another dog does diff action AND another animal runs are BOTH dog & run tested!
 const dualPlacements = [
  {spotId: 's1', item: 'ball', resident: 'dog', action: 'run'},
  {spotId: 's2', item: 'ball', resident: 'dog', action: 'jump'},
  {spotId: 's3', item: 'ball', resident: 'duck', action: 'run'},
  {spotId: 's4', item: 'ball', resident: 'duck', action: 'swim'}
 ];
 const dualEv = Assessment.analyzeWordEvidence({
  mode: 'action_search', exact: true, level: 'independent',
  target: dualPlacements[0], selected: dualPlacements[0], placements: dualPlacements
 }, vocab);
 assert.equal(dualEv.words.find(w => w.word === 'ball').tested, false);
 assert.equal(dualEv.words.find(w => w.word === 'dog').tested, true);
 assert.equal(dualEv.words.find(w => w.word === 'run').tested, true);
}

// Case 2: 只错物品 (yellow bag instead of yellow jacket)
{
 const cands = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'green-bag', color: 'green', item: 'bag'}
 ];
 const obsItemWrong = Assessment.evaluateComboTrial({
  questId: 'voyage-5-jackets', challengeId: 'bird', trialId: 'a07-item-only', person: 'bird',
  target: cands[0], selected: cands[1], candidates: cands, heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(obsItemWrong.level, 'incorrect');
 assert.equal(obsItemWrong.errorAttribution, 'item_only');
 const diag = Assessment.diagnoseErrors([obsItemWrong]);
 assert.equal(diag.itemErrorCount, 1);
 assert.equal(diag.colorErrorCount, 0);
 assert.deepEqual(diag.weakWords, ['jacket'], 'Only the missed item becomes weak, NOT yellow');
}

// Case 3: 只错数量 (combo quantity + multi-basket partial quantity: missing 1 apple must NOT blame banana or apple!)
{
 const qCands = [
  {id: 'two-apple', color: 'two', item: 'apple'},
  {id: 'one-apple', color: 'one', item: 'apple'},
  {id: 'two-banana', color: 'two', item: 'banana'},
  {id: 'one-banana', color: 'one', item: 'banana'}
 ];
 const obsQtyCombo = Assessment.evaluateComboTrial({
  questId: 'voyage-14-fruit', challengeId: 'monkey', trialId: 'a07-qty-combo', person: 'monkey',
  target: qCands[0], selected: qCands[1], candidates: qCands, heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(obsQtyCombo.errorAttribution, 'quantity_only');
 const diagCombo = Assessment.diagnoseErrors([obsQtyCombo]);
 assert.equal(diagCombo.quantityErrorCount, 1);
 assert.deepEqual(diagCombo.weakWords, ['two'], 'Combo quantity error blames two, NOT apple');

 const obsQtyBasket = Assessment.evaluateBasketTrial({
  questId: 'voyage-16-lunch', challengeId: 'lunch-monkey', trialId: 'a07-qty-basket', person: 'monkey',
  order: [{item: 'apple', count: 2}, {item: 'banana', count: 1}],
  orderText: 'two apples and one banana',
  basket: ['apple', 'banana'], // 1 apple (recognized, wrong qty) + 1 banana (exact!)
  exact: false,
  missing: [{item: 'apple', need: 2, have: 1, diff: 1}],
  extra: [],
  heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(obsQtyBasket.level, 'incorrect');
 assert.equal(obsQtyBasket.errorAttribution, 'quantity_only');
 const diagBasket = Assessment.diagnoseErrors([obsQtyBasket]);
 assert.equal(diagBasket.quantityErrorCount, 1);
 assert.deepEqual(diagBasket.weakWords, ['two'], 'Missing 1 apple in basket blames quantity two, NEVER banana');
}

// Case 4: 无法归因 (both color and item wrong -> unattributable -> recommend single-variable check)
{
 const cands = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'green-bag', color: 'green', item: 'bag'}
 ];
 const obsBothWrong = Assessment.evaluateComboTrial({
  questId: 'voyage-5-jackets', challengeId: 'frog', trialId: 'a07-unattrib', person: 'frog',
  target: cands[0], selected: cands[3], candidates: cands, heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(obsBothWrong.level, 'incorrect');
 assert.equal(obsBothWrong.errorAttribution, 'unattributable');
 const diag = Assessment.diagnoseErrors([obsBothWrong]);
 assert.equal(diag.unattributableCount, 1);
 assert.equal(diag.needsSingleVariableCheck, true);
 assert.deepEqual(diag.weakWords, [], 'Unattributable error does not falsely blame an isolated dimension');
 assert.match(diag.summaryText, /单变量/);
}

// ==========================================================================
// A08: Legacy save compatibility, replay/preview isolation & unified tier upgrade
// ==========================================================================
{
 const oldSave = {
  ...GameState.fresh(quests, 'zero'),
  version: 3,
  completedQuests: ['voyage-1-lamps', 'voyage-2-hats', 'voyage-5-jackets'],
  memories: [{type: 'delivery', questId: 'voyage-1-lamps', person: 'duck', item: 'lamp', color: 'blue', time: '2026-12-01T10:00:00Z'}],
  observations: Array.from({length: 10}, (_, i) => ({
   skill: 'listen', level: 'independent', word: 'blue', person: 'duck', item: 'lamp',
   questId: 'voyage-1-lamps', time: '2026-12-01T10:00:00Z'
  }))
 };
 const imported = GameState.migrateSaved(JSON.parse(JSON.stringify(oldSave)), quests);
 assert.deepEqual(imported.completedQuests, oldSave.completedQuests, 'Imported legacy save preserves completedQuests');
 assert.equal(imported.memories.length, 1, 'Imported legacy save preserves memories');
 assert.equal(imported.observations.length, 10, 'Imported legacy save retains historical records');
 assert.equal(imported.observations.every(o => o.legacyEvidence === true), true, 'Old listening observations tagged legacyEvidence');
 assert.equal(GameState.recommendTier(imported), null, 'Cannot trigger tier upgrade solely from imported legacy records!');

 const rep = Assessment.buildReportSummary(imported, quests, vocab);
 assert.equal(rep.legacyCount, 10);
 assert.equal(rep.evidence.denominator, 0);
 assert.equal(rep.evidence.headline, '暂无可判断的题');
 assert.deepEqual(rep.progress.masteredListen, []);

 // Preview & replay observations never trigger tier upgrade either
 const previewState = {
  ...GameState.fresh(quests, 'zero'),
  observations: Array.from({length: 8}, (_, i) => ({
   recordVersion: 2, skill: 'listen', level: 'independent', isPreview: true, trialId: 'prev-' + i
  }))
 };
 assert.equal(GameState.recommendTier(previewState), null, 'Preview observations never trigger tier upgrade');
}

// ==========================================================================
// A09 + Checkpoint A3: Shared stats (2 independent, 1 incorrect, 1 repeat, 1 silent -> 2/4 & 1 anomaly), empty sample, export & 12 silent search rounds
// ==========================================================================
{
 const now = '2026-12-28T10:00:00.000Z';
 const cands = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'green-bag', color: 'green', item: 'bag'}
 ];
 const mk = (id, overrides = {}) => ({
  questId: 'voyage-5-jackets', challengeId: id, trialId: 'a09:' + id, person: 'bird',
  target: cands[0], selected: cands[0], candidates: cands,
  heard: true, audioStatus: 'completed', playbackFailed: false, time: now,
  ...overrides
 });
 const t1 = mk('t1'); // independent #1
 const t2 = mk('t2', {questId: 'voyage-6-costumes', person: 'frog'}); // independent #2
 const t3 = mk('t3', {selected: cands[1]}); // incorrect #1
 const t4 = mk('t4', {repeat: true}); // repeat #1
 const t5 = mk('t5', {heard: false, audioStatus: 'no_engine', playbackFailed: true}); // silent anomaly #1

 const state = {
  ...GameState.fresh(quests, 'zero'),
  observations: [
   Assessment.evaluateComboTrial(t1, null),
   Assessment.evaluateComboTrial(t2, null),
   Assessment.evaluateComboTrial(t3, null),
   Assessment.evaluateComboTrial(t4, null)
  ].filter(Boolean),
  commitments: {t1, t2, t3, t4, t5}
 };

 const report = Assessment.buildReportSummary(state, quests, vocab);
 assert.equal(report.evidence.numerator, 2, 'A09: numerator = 2');
 assert.equal(report.evidence.denominator, 4, 'A09: denominator = 4');
 assert.equal(report.evidence.excluded, 1, 'A09: 1 silent anomaly excluded');
 assert.match(report.evidence.headline, /2\/4/, 'Headline displays 2/4');
 assert.match(report.evidence.headline, /1 次异常/, 'Headline displays 1 次异常');

 // Verify Trend, Diagnostics, Wordbook, Export all agree with buildReportSummary!
 assert.equal(report.diag.independentListen, 2);
 assert.equal(report.diag.totalListen, 4);
 assert.equal(report.diag.excludedCount, 1);
 assert.equal(report.recent.length, 1);
 assert.equal(report.recent[0].independent, 2);
 assert.equal(report.recent[0].total, 4);

 const wb = Wordbook.buildCatalog(state, quests, vocab, Assessment);
 assert.ok(report.progress.masteredListen.includes('yellow') && report.progress.masteredListen.includes('jacket'));
 const yellowCard = wb.cards.find(c => c.word === 'yellow');
 assert.equal(yellowCard.tier, 'mastered', 'Wordbook matches Assessment progress');

 const exported = Assessment.buildExportReport(state, quests, vocab, '2026-12-28');
 assert.equal(exported.reportMeta.numerator, 2);
 assert.equal(exported.reportMeta.denominator, 4);
 assert.equal(exported.reportMeta.excluded, 1);
 assert.match(exported.reportMeta.headline, /2\/4/);

 // Empty sample check
 const emptyState = GameState.fresh(quests, 'zero');
 const emptyRep = Assessment.buildReportSummary(emptyState, quests, vocab);
 assert.equal(emptyRep.evidence.numerator, 0);
 assert.equal(emptyRep.evidence.denominator, 0);
 assert.equal(emptyRep.evidence.rate, null);
 assert.equal(emptyRep.evidence.headline, '暂无可判断的题');
 assert.match(emptyRep.diag.summaryText, /暂无可判断的题/);
 const emptyExport = Assessment.buildExportReport(emptyState, quests, vocab, '2026-12-28');
 assert.equal(emptyExport.reportMeta.headline, '暂无可判断的题');

 // Checkpoint A3: Replay all 12 search rounds without audio -> 0 mastered words in ParentPanel AND Wordbook!
 const silent12State = GameState.fresh(quests, 'zero');
 for(const q of quests.quests.filter(x => x.mode === 'preposition_search' && (!x.season || x.season === 1))){
  for(let i = 0; i < q.rounds.length; i++){
   const s = SceneSearch.createSession(q, i);
   const picked = SceneSearch.inspectSpot(s, s.target.spotId);
   const sub = SceneSearch.submitHeld(picked.session, q, quests);
   const trial = {
    recordVersion: 2, ...sub.evaluation,
    questId: q.id, challengeId: s.roundId, trialId: q.id + ':main:' + s.roundId,
    excluded: !sub.evaluation.eligible, exclusionReason: sub.evaluation.exclusionReason
   };
   silent12State.commitments[q.id + ':' + s.roundId] = trial;
   silent12State.memories.push({type: 'search_found', questId: q.id, roundId: s.roundId, item: s.target.item});
   const obs = Assessment.evaluateSearchTrial(trial, null);
   if(obs) silent12State.observations.push(obs);
  }
 }
 const silent12Rep = Assessment.buildReportSummary(silent12State, quests, vocab);
 const silent12Wb = Wordbook.buildCatalog(silent12State, quests, vocab, Assessment);
 assert.equal(silent12Rep.evidence.numerator, 0);
 assert.equal(silent12Rep.evidence.denominator, 0);
 assert.equal(silent12Rep.evidence.excluded, 12);
 assert.deepEqual(silent12Rep.progress.masteredListen, [], '0 mastered words from 12 silent search rounds');
 assert.deepEqual(silent12Rep.progress.singleListen, [], '0 single-context independent words from 12 silent search rounds');
 assert.equal(silent12Wb.masteredCount, 0, 'Wordbook masteredCount is strictly 0 on 12 silent search rounds');
 assert.equal(GameState.recommendTier(silent12State), null, '12 silent search rounds never recommend tier upgrade');

 // P1-3: Legacy v3 save with old 3-choice commitment (no recordVersion) MUST NOT yield 1/1 independent!
 const legacy3Choice = {
  version: 3,
  questId: 'voyage-5-jackets',
  item: 'jacket',
  requests: {duck: 'yellow-jacket', bear: 'green-bag'},
  observations: [
   {skill: 'listen', word: 'yellow jacket', level: 'independent', questId: 'voyage-5-jackets', challengeId: 'duck', time: '2025-10-01T10:00:00Z'}
  ],
  commitments: {
   'voyage-5-jackets:duck': {
    questId: 'voyage-5-jackets',
    challengeId: 'duck',
    person: 'duck',
    target: {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
    selected: {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
    candidates: [
     {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
     {id: 'green-jacket', color: 'green', item: 'jacket'},
     {id: 'yellow-bag', color: 'yellow', item: 'bag'}
    ],
    heard: true,
    time: '2025-10-01T10:00:00Z'
   }
  }
 };
 const mig3 = GameState.migrateSaved(legacy3Choice, quests);
 assert.equal(mig3.commitments['voyage-5-jackets:duck'].legacyEvidence, true);
 const mig3Ev = Assessment.summarizeListeningEvidence({observations: mig3.observations, commitments: mig3.commitments});
 assert.equal(mig3Ev.numerator, 0, 'Legacy 3-choice commitment must NOT yield 1/1 independent');
 assert.equal(mig3Ev.denominator, 0);
}

console.log('PASS: A07 contrast/error attribution, A08 legacy/preview isolation & tier upgrade, A09 shared stats/export & Checkpoint A3');
