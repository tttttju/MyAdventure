'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const GameState = require('../src/state.js');
const SceneSearch = require('../src/scene-search.js');
const Assessment = require('../src/assessment.js');
const AdaptivePost = require('../src/adaptive-post.js');

const voiceManifestMap = new Map(voiceManifest.lines.map(l => [l.key, l]));
const voiceKeys = new Set(voiceManifest.lines.map(l => l.key));
const pendingVoiceKeys = new Set(voiceManifest.lines.filter(l => l.pending).map(l => l.key));
const byId = id => quests.quests.find(q => q.id === id);

// ==========================================================================
// 1. All 4 SceneSearch quests (12 rounds + 14 variants = 26 scenes):
//    0 errors, 0 repeated-feature leaks, 0 voice-text mismatches, 0 missing voice keys
// ==========================================================================
const expectedVariantCounts = {
 'voyage-18-cottage-search': 5,
 'voyage-20-beach-actions': 3,
 'voyage-22-street-errands': 3,
 'voyage-24-festival-finale': 3
};
let totalVariants = 0;
for(const [qid, minVariants] of Object.entries(expectedVariantCounts)){
 const q = byId(qid);
 const audit = SceneSearch.auditSceneQuest(q, quests, {voiceManifestMap, pendingVoiceKeys});
 assert.equal(audit.valid, true, qid + ' audit must pass: ' + JSON.stringify(audit));
 assert.equal(audit.variantResults.length, minVariants, qid + ' variant count');
 totalVariants += audit.variantResults.length;
 for(const r of [...audit.roundResults, ...audit.variantResults]){
  assert.equal(r.valid, true, r.roundId + ' must be valid: ' + JSON.stringify(r.errors));
  assert.equal(r.hasContrasts, true, r.roundId + ' must have complete contrasts');
  assert.equal(r.hasRepeatedFeatureLeak, false, r.roundId + ' must have zero leak');
  assert.equal(r.gaps.missingVoices.length, 0, r.roundId + ' must have registered voiceKey in manifest');
 }
}
assert.equal(totalVariants, 14, 'All 14 search variants across Ch5-Ch8 validated');

// ==========================================================================
// 2. Whole-item & per-word scoring + >=2-context stability on EVERY new C07 search variant
// ==========================================================================
function makeSearchObs(questId, roundId, {selectSpotId, time, trialId}){
 const q = byId(questId);
 const round = [...q.rounds, ...(q.variants || [])].find(r => r.id === roundId);
 assert.ok(round, 'Found round ' + roundId);
 const spotMap = new Map(q.spots.map(s => [s.id, s]));
 const placements = round.placements.map(p => ({
  ...p,
  landmark: spotMap.get(p.spotId)?.landmark || p.landmark,
  preposition: spotMap.get(p.spotId)?.preposition || p.preposition
 }));
 const target = placements.find(p => p.spotId === round.targetSpotId);
 const selected = placements.find(p => p.spotId === (selectSpotId || round.targetSpotId));
 const exact = selected.spotId === target.spotId;
 return Assessment.evaluateSearchTrial({
  questId, challengeId: roundId, trialId,
  mode: 'preposition_search',
  exact,
  heard: true,
  audioStatus: 'completed',
  audioSource: 'tts',
  hasContrasts: true,
  target, selected, placements,
  word: target.item,
  time
 }, null);
}

// 2a. Ch5: cottage-clock-in-box (in) & cottage-flower-on-table (on)
{
 // Whole-item & per-word scoring on cottage-clock-in-box (correct + preposition_only error)
 const okIn = makeSearchObs('voyage-18-cottage-search', 'cottage-clock-in-box', {time: '2026-12-01T10:00:00Z', trialId: 'c7-in-1'});
 assert.equal(okIn.level, 'independent');
 const inWords = Assessment.analyzeWordEvidence(okIn, vocab).words;
 assert.ok(inWords.some(w => w.word === 'in' && w.tested && w.correct));
 assert.ok(inWords.some(w => w.word === 'clock' && w.tested && w.correct));

 const errPrep = makeSearchObs('voyage-18-cottage-search', 'cottage-clock-in-box', {selectSpotId: 'on-table', time: '2026-12-01T10:05:00Z', trialId: 'c7-in-err'});
 assert.equal(errPrep.level, 'incorrect');
 assert.equal(errPrep.errorAttribution, 'preposition_only', 'Same item wrong preposition -> preposition_only');

 // Stability check: base cottage-radio (radio@in-box) + variant cottage-clock-in-box (clock@in-box) across 3 days & >=7d gap -> cross_day_stable!
 const st = {
  ...GameState.fresh(quests),
  observations: [
   makeSearchObs('voyage-18-cottage-search', 'cottage-radio', {time: '2026-12-01T10:00:00Z', trialId: 's-in-1'}),
   makeSearchObs('voyage-18-cottage-search', 'cottage-clock-in-box', {time: '2026-12-03T10:00:00Z', trialId: 's-in-2'}),
   makeSearchObs('voyage-18-cottage-search', 'cottage-clock-in-box', {time: '2026-12-12T10:00:00Z', trialId: 's-in-3'}),
   makeSearchObs('voyage-18-cottage-search', 'cottage-clock-on-table', {time: '2026-12-01T10:00:00Z', trialId: 's-on-1'}),
   makeSearchObs('voyage-18-cottage-search', 'cottage-flower-on-table', {time: '2026-12-03T10:00:00Z', trialId: 's-on-2'}),
   makeSearchObs('voyage-18-cottage-search', 'cottage-flower-on-table', {time: '2026-12-12T10:00:00Z', trialId: 's-on-3'})
  ]
 };
 const sched = GameState.computeTargetSchedules(st, quests, '2026-12-12');
 assert.equal(sched['listen:in:preposition'].status, 'cross_day_stable', 'in reaches cross_day_stable with 2 valid contexts');
 assert.equal(sched['listen:in:preposition'].validContexts.length, 2);
 assert.equal(sched['listen:on:preposition'].status, 'cross_day_stable', 'on reaches cross_day_stable with 2 valid contexts');
 assert.equal(sched['listen:on:preposition'].validContexts.length, 2);
}

// 2b. Ch6: beach-monkey-run (run) — ball is exposureOnly, run & monkey tested; 2nd context achieves stability
{
 const okRun = makeSearchObs('voyage-20-beach-actions', 'beach-monkey-run', {time: '2026-12-03T10:00:00Z', trialId: 'c7-run-ok'});
 const runWords = Assessment.analyzeWordEvidence(okRun, vocab).words;
 assert.ok(runWords.some(w => w.word === 'run' && w.tested && w.correct));
 assert.ok(runWords.some(w => w.word === 'ball' && w.exposureOnly), 'Uncontrasted ball stays exposureOnly on variant');

 const errAct = makeSearchObs('voyage-20-beach-actions', 'beach-monkey-run', {selectSpotId: 'sand-mid', time: '2026-12-03T10:05:00Z', trialId: 'c7-run-err'});
 assert.equal(errAct.errorAttribution, 'action_only', 'Same resident (monkey) wrong action (jump) -> action_only');

 const st = {
  ...GameState.fresh(quests),
  observations: [
   makeSearchObs('voyage-20-beach-actions', 'beach-dog-run', {time: '2026-12-01T10:00:00Z', trialId: 's-run-1'}),
   makeSearchObs('voyage-20-beach-actions', 'beach-monkey-run', {time: '2026-12-03T10:00:00Z', trialId: 's-run-2'}),
   makeSearchObs('voyage-20-beach-actions', 'beach-monkey-run', {time: '2026-12-12T10:00:00Z', trialId: 's-run-3'})
  ]
 };
 const sched = GameState.computeTargetSchedules(st, quests, '2026-12-12');
 assert.equal(sched['listen:run:action'].status, 'cross_day_stable');
 assert.equal(sched['listen:run:action'].validContexts.length, 2);
}

// 2c. Ch7: street-house-afternoon (house + afternoon)
{
 const errTime = makeSearchObs('voyage-22-street-errands', 'street-house-afternoon', {selectSpotId: 'house-morning', time: '2026-12-01T10:05:00Z', trialId: 'c7-time-err'});
 assert.equal(errTime.errorAttribution, 'time_only');
 const errPlace = makeSearchObs('voyage-22-street-errands', 'street-house-afternoon', {selectSpotId: 'park-afternoon', time: '2026-12-01T10:06:00Z', trialId: 'c7-place-err'});
 assert.equal(errPlace.errorAttribution, 'place_only');

 const st = {
  ...GameState.fresh(quests),
  observations: [
   makeSearchObs('voyage-22-street-errands', 'street-house-evening', {time: '2026-12-01T10:00:00Z', trialId: 's-h-1'}),
   makeSearchObs('voyage-22-street-errands', 'street-house-afternoon', {time: '2026-12-03T10:00:00Z', trialId: 's-h-2'}),
   makeSearchObs('voyage-22-street-errands', 'street-house-afternoon', {time: '2026-12-12T10:00:00Z', trialId: 's-h-3'}),
   makeSearchObs('voyage-22-street-errands', 'street-park-afternoon', {time: '2026-12-01T10:00:00Z', trialId: 's-a-1'})
  ]
 };
 const sched = GameState.computeTargetSchedules(st, quests, '2026-12-12');
 assert.equal(sched['listen:house:place'].status, 'cross_day_stable');
 assert.equal(sched['listen:afternoon:time'].status, 'cross_day_stable');
}

// 2d. Ch8: finale-alien-hair (alien + hair)
{
 const errTrait = makeSearchObs('voyage-24-festival-finale', 'finale-alien-hair', {selectSpotId: 'guest-right', time: '2026-12-01T10:05:00Z', trialId: 'c7-trait-err'});
 assert.equal(errTrait.errorAttribution, 'trait_only');
 const errGuest = makeSearchObs('voyage-24-festival-finale', 'finale-alien-hair', {selectSpotId: 'guest-mid-left', time: '2026-12-01T10:06:00Z', trialId: 'c7-guest-err'});
 assert.equal(errGuest.errorAttribution, 'guest_only');

 const st = {
  ...GameState.fresh(quests),
  observations: [
   makeSearchObs('voyage-24-festival-finale', 'finale-monster-hair', {time: '2026-12-01T10:00:00Z', trialId: 's-hair-1'}),
   makeSearchObs('voyage-24-festival-finale', 'finale-alien-hair', {time: '2026-12-03T10:00:00Z', trialId: 's-hair-2'}),
   makeSearchObs('voyage-24-festival-finale', 'finale-alien-hair', {time: '2026-12-12T10:00:00Z', trialId: 's-hair-3'})
  ]
 };
 const sched = GameState.computeTargetSchedules(st, quests, '2026-12-12');
 assert.equal(sched['listen:hair:trait'].status, 'cross_day_stable');
 assert.equal(sched['listen:hair:trait'].validContexts.length, 2);
}

// ==========================================================================
// 3. Sense isolation (orange:color vs orange:fruit) & full Ch1-Ch8 coverage audit
// ==========================================================================
{
 const fullState = {
  ...GameState.fresh(quests),
  questId: 'voyage-24-festival-finale',
  completedQuests: quests.quests.map(q => q.id)
 };

 const orangeColor = quests.learningTargets.find(t => t.id === 'listen:orange:color');
 const orangeFruit = quests.learningTargets.find(t => t.id === 'listen:orange:fruit');
 const qColor = AdaptivePost.findQuestionForTarget(orangeColor, fullState, quests, {voiceKeys, pendingVoiceKeys, requireRecordedVoice: true});
 const qFruit = AdaptivePost.findQuestionForTarget(orangeFruit, fullState, quests, {voiceKeys, pendingVoiceKeys, requireRecordedVoice: true});
 assert.equal(qColor.ok, true);
 assert.equal(qColor.question.questId, 'voyage-7-dance-shoes');
 assert.equal(qColor.question.cand.color, 'orange');
 assert.equal(qFruit.ok, true);
 assert.equal(qFruit.question.questId, 'voyage-15-fruit');
 assert.equal(qFruit.question.cand.item, 'orange');

 // Full curriculum audit: ALL 57 targets across Ch1-Ch8 (plus Season 2 additions) have >=2 semantic contexts (0 missing_variant!)
 const cov = AdaptivePost.auditCurriculumCoverage(fullState, quests, {
  voiceKeys, pendingVoiceKeys, requireRecordedVoice: false
 });
 assert.equal(cov.pilotTargets.length, 12);
 const s1Targets = cov.allTargets.filter(t => Number(t.chapter) >= 1 && Number(t.chapter) <= 8);
 assert.equal(s1Targets.length, 57, 'Season 1 keeps all 57 Ch1-Ch8 targets');
 assert.ok(cov.allTargets.length >= 57);
 assert.equal(cov.allTargets.filter(t => !t.hasVariant).length, 0, 'Every target eligible for stability has >=2 valid contexts');
 assert.equal(cov.allTargets.filter(t => t.status === 'missing_variant').length, 0, 'Zero missing_variant gaps across Ch1-Ch8');
 for(const ch of ['ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'ch7', 'ch8']){
  assert.ok(cov.byChapter[ch]?.total >= 3, ch + ' covered in learningTargets');
 }

 // Also verify single-round search review starts cleanly on every new C07 variant
 for(const [qid, vid] of [
  ['voyage-18-cottage-search', 'cottage-clock-in-box'],
  ['voyage-18-cottage-search', 'cottage-flower-on-table'],
  ['voyage-20-beach-actions', 'beach-monkey-run'],
  ['voyage-22-street-errands', 'street-house-afternoon'],
  ['voyage-24-festival-finale', 'finale-alien-hair']
 ]){
  const rev = GameState.startSingleSearchReview(fullState, quests, qid, vid, {today: '2026-12-29'});
  assert.ok(rev && rev.adaptiveQuest.rounds[0].id === vid && rev.adaptiveQuest.rounds[0].isVariant === true);
  assert.ok(rev.adaptiveQuest.rounds[0].voiceKey && voiceKeys.has(rev.adaptiveQuest.rounds[0].voiceKey));
 }
}

console.log('PASS: C07 all 57 Ch1-Ch8 targets (>=2 contexts), 14 search variants (0 leaks, 0 voice mismatches), whole-item/per-word scoring & sense isolation');
