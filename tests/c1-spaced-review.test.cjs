'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');
const AdaptivePost = require('../src/adaptive-post.js');

const voiceKeys = new Set(voiceManifest.lines.map(l => l.key));
const pendingVoiceKeys = new Set(voiceManifest.lines.filter(l => l.pending).map(l => l.key));

function mkComboObs(id, {questId = 'voyage-5-jackets', target, selected = target, level = 'independent', time = '2026-12-01T10:00:00Z', candidates}){
 const cands = candidates || [
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-bag', color: 'green', item: 'bag'},
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'}
 ];
 const t = target || cands[0];
 const s = selected || t;
 return {
  recordVersion: 2,
  skill: 'listen',
  mode: 'combo_delivery',
  level,
  word: t.color + ' ' + t.item,
  questId,
  challengeId: id,
  trialId: 'c1:' + id,
  person: 'bird',
  item: t.item,
  target: t,
  selected: s,
  candidates: cands,
  heard: true,
  audioStatus: 'completed',
  time
 };
}

// ==========================================================================
// C01: 12 pilot learningTargets, sense/form/phrase normalization & distractor exclusion
// ==========================================================================
{
 const targets = quests.learningTargets.filter(t => t.pilot);
 assert.equal(targets.length, 12, '12 pilot learningTargets tagged in quests.json');
 assert.ok(quests.learningTargets.length >= 12, 'Expanded chapter learningTargets present');
 const expectedWords = ['bag','hat','red','blue','one','two','apple','banana','in','under','run','jump'];
 assert.deepEqual(targets.map(t => t.word), expectedWords);

 // Honest gap disclosure: C07 closed single_context gaps for in & run; pending_voice stays explicit until B3 recording
 for(const w of ['in', 'under', 'run', 'jump']){
  const t = targets.find(x => x.word === w);
  assert.ok(t.gaps.includes('pending_voice'), w + ' declares pending_voice gap');
  assert.ok(t.variants.length >= 1, w + ' has >=1 testable variant');
 }

 // Sense disambiguation: orange (color) vs orange (fruit)
 assert.equal(Assessment.normalizeTargetWord('orange', {part: 'color'}).senseKey, 'orange:color');
 assert.equal(Assessment.normalizeTargetWord('orange', {part: 'item'}).senseKey, 'orange:fruit');

 // Inflected forms & multi-word phrases normalize cleanly
 assert.equal(Assessment.normalizeTargetWord('running', {part: 'action'}).baseWord, 'run');
 assert.equal(Assessment.normalizeTargetWord('apples', {part: 'item'}).baseWord, 'apple');
 assert.equal(Assessment.normalizeTargetWord('next_to', {part: 'preposition'}).baseWord, 'next to');

 // Distractor / uncontrasted exposure (all 4 beach candidates hold ball) NEVER resolves as tested target!
 const beachObs = {
  recordVersion: 2, skill: 'listen', mode: 'action_search', level: 'independent', exact: true,
  target: {spotId: 'sand-left', item: 'ball', resident: 'dog', action: 'run'},
  selected: {spotId: 'sand-left', item: 'ball', resident: 'dog', action: 'run'},
  placements: [
   {spotId: 'sand-left', item: 'ball', resident: 'dog', action: 'run'},
   {spotId: 'sand-right', item: 'ball', resident: 'dog', action: 'jump'},
   {spotId: 'sand-center', item: 'ball', resident: 'monkey', action: 'run'},
   {spotId: 'sand-mid', item: 'ball', resident: 'monkey', action: 'jump'}
  ]
 };
 const resolved = Assessment.resolveTargetIds(beachObs, quests, vocab);
 assert.ok(resolved.includes('listen:run:action'), 'contrasted action run resolved');
 assert.ok(!resolved.some(id => id.includes(':ball:')), 'uncontrasted ball is NOT resolved as tested target');
}

// ==========================================================================
// C02: Per-target/skill scheduling: 1->3->7->14d, same-day repeat, error next day, midnight, missed days, replay, re-exposure
// ==========================================================================
{
 const bagCands = [
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-bag', color: 'green', item: 'bag'},
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'}
 ];
 const bigBagCands = [
  {id: 'big-bag', color: 'big', item: 'bag'},
  {id: 'small-bag', color: 'small', item: 'bag'},
  {id: 'big-hat', color: 'big', item: 'hat'},
  {id: 'small-hat', color: 'small', item: 'hat'}
 ];

 // 1. Interval ladder 1 -> 3 -> 7 -> 14 days + same-day repeat advances at most once
 const st = GameState.fresh(quests, 'zero');
 st.observations = [
  mkComboObs('d1a', {target: bagCands[0], candidates: bagCands, time: '2026-12-01T09:00:00Z'}),
  mkComboObs('d1b', {target: bagCands[0], candidates: bagCands, time: '2026-12-01T15:00:00Z'}) // same-day repeat!
 ];
 let sched = GameState.computeTargetSchedules(st, quests, '2026-12-01');
 assert.equal(sched['listen:bag:noun'].intervalDays, 1, 'Day 1 independent (even repeated same day) -> 1 day interval');
 assert.equal(sched['listen:bag:noun'].nextDueDate, '2026-12-02');
 assert.equal(sched['listen:bag:noun'].due, false, 'Not due yet on Day 1');

 // Day 2 (2026-12-02): due! Independent win -> advances to 3 days (due 2026-12-05)
 sched = GameState.computeTargetSchedules(st, quests, '2026-12-02');
 assert.equal(sched['listen:bag:noun'].due, true);
 st.observations.push(mkComboObs('d2', {questId: 'voyage-9-docks', target: bigBagCands[0], candidates: bigBagCands, time: '2026-12-02T10:00:00Z'}));
 sched = GameState.computeTargetSchedules(st, quests, '2026-12-02');
 assert.equal(sched['listen:bag:noun'].intervalDays, 3, '2nd day independent -> 3 day interval');
 assert.equal(sched['listen:bag:noun'].nextDueDate, '2026-12-05');

 // Day 5: replay (after_repeat) does NOT advance interval!
 st.observations.push(mkComboObs('d5-rep', {target: bagCands[0], candidates: bagCands, level: 'after_repeat', time: '2026-12-05T10:00:00Z'}));
 sched = GameState.computeTargetSchedules(st, quests, '2026-12-05');
 assert.equal(sched['listen:bag:noun'].intervalDays, 3, 'Audio replay must NOT advance interval');

 // Day 6: independent -> advances to 7 days (due 2026-12-13)
 st.observations.push(mkComboObs('d6', {target: bagCands[0], candidates: bagCands, time: '2026-12-06T10:00:00Z'}));
 sched = GameState.computeTargetSchedules(st, quests, '2026-12-06');
 assert.equal(sched['listen:bag:noun'].intervalDays, 7, '3rd independent day -> 7 day interval');
 assert.equal(sched['listen:bag:noun'].nextDueDate, '2026-12-13');

 // Day 13: independent -> advances to 14 days (due 2026-12-27)
 st.observations.push(mkComboObs('d13', {questId: 'voyage-9-docks', target: bigBagCands[0], candidates: bigBagCands, time: '2026-12-13T10:00:00Z'}));
 sched = GameState.computeTargetSchedules(st, quests, '2026-12-13');
 assert.equal(sched['listen:bag:noun'].intervalDays, 14, '4th independent day -> 14 day interval');
 assert.equal(sched['listen:bag:noun'].nextDueDate, '2026-12-27');

 // 2. Missed days: checking 20 days later (2027-01-10) -> due with overdueDays=14, NO penalty/wipe!
 sched = GameState.computeTargetSchedules(st, quests, '2027-01-10');
 assert.equal(sched['listen:bag:noun'].due, true);
 assert.equal(sched['listen:bag:noun'].overdueDays, 14);
 assert.equal(sched['listen:bag:noun'].distinctIndependentDays.length, 4, 'Missed days do not wipe prior progress');

 // 3. Midnight crossing: 23:55 vs next day 00:05 counts as 2 distinct days!
 const midSt = GameState.fresh(quests, 'zero');
 midSt.observations = [
  mkComboObs('m1', {target: bagCands[0], candidates: bagCands, time: '2026-12-01T23:55:00Z'}),
  mkComboObs('m2', {target: bagCands[0], candidates: bagCands, time: '2026-12-02T00:05:00Z'})
 ];
 const midSched = GameState.computeTargetSchedules(midSt, quests, '2026-12-02');
 assert.equal(midSched['listen:bag:noun'].distinctIndependentDays.length, 2, 'Midnight crossing counts as 2 calendar days');
 assert.equal(midSched['listen:bag:noun'].intervalDays, 3);

 // 4. Error schedules clearer contrast next day WITHOUT erasing past days/contexts
 const errSt = GameState.fresh(quests, 'zero');
 errSt.observations = [
  mkComboObs('e1', {target: bagCands[0], candidates: bagCands, time: '2026-12-01T10:00:00Z'}),
  mkComboObs('e2', {target: bagCands[0], selected: bagCands[2], candidates: bagCands, level: 'incorrect', time: '2026-12-02T10:00:00Z'})
 ];
 const errSched = GameState.computeTargetSchedules(errSt, quests, '2026-12-03');
 assert.equal(errSched['listen:bag:noun'].needsClearerContrast, true);
 assert.equal(errSched['listen:bag:noun'].nextDueDate, '2026-12-03', 'Error schedules next day');
 assert.equal(errSched['listen:bag:noun'].due, true);
 assert.equal(errSched['listen:bag:noun'].distinctIndependentDays.length, 1, 'Past progress preserved after error');

 // 5. Per-skill independence (listen:bag:noun vs speak:bag:noun)
 const skillSt = GameState.fresh(quests, 'zero');
 skillSt.observations = [
  mkComboObs('sk1', {target: bagCands[0], candidates: bagCands, time: '2026-12-01T10:00:00Z'}),
  {recordVersion: 2, skill: 'speak', word: 'bag', level: 'independent', trialId: 'sk-speak-1', time: '2026-12-05T10:00:00Z'}
 ];
 const skillSched = GameState.computeTargetSchedules(skillSt, quests, '2026-12-05');
 assert.equal(skillSched['listen:bag:noun'].lastIndependentDate, '2026-12-01');
 assert.equal(skillSched['speak:bag:noun'].lastIndependentDate, '2026-12-05');
}

// ==========================================================================
// Checkpoint C1: Multi-week simulation for "bag"
// ==========================================================================
{
 const yellowBag = [
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-bag', color: 'green', item: 'bag'},
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'}
 ];
 const bigBag = [
  {id: 'big-bag', color: 'big', item: 'bag'},
  {id: 'small-bag', color: 'small', item: 'bag'},
  {id: 'big-hat', color: 'big', item: 'hat'},
  {id: 'small-hat', color: 'small', item: 'hat'}
 ];
 const redBag = [
  {id: 'red-bag', color: 'red', item: 'bag'},
  {id: 'blue-bag', color: 'blue', item: 'bag'},
  {id: 'red-hat', color: 'red', item: 'hat'},
  {id: 'blue-hat', color: 'blue', item: 'hat'}
 ];

 // Scenario A: 5 repeated successes on the SAME day -> NOT cross_day_stable!
 const sSameDay = GameState.fresh(quests, 'zero');
 for(let i = 0; i < 5; i++){
  sSameDay.observations.push(mkComboObs('same-' + i, {
   target: i % 2 === 0 ? yellowBag[0] : bigBag[0],
   candidates: i % 2 === 0 ? yellowBag : bigBag,
   time: '2026-12-01T1' + i + ':00:00Z'
  }));
 }
 assert.notEqual(GameState.computeTargetSchedules(sSameDay, quests, '2026-12-01')['listen:bag:noun'].status, 'cross_day_stable', 'Same-day repeats cannot reach cross_day_stable');

 // Scenario B: 3 days & >=7d gap, but ONLY shuffled layout of the exact same yellow-bag -> validContexts=1 -> NOT cross_day_stable!
 const sSameCtx = GameState.fresh(quests, 'zero');
 sSameCtx.observations = [
  mkComboObs('pos-1', {target: yellowBag[0], candidates: yellowBag, time: '2026-12-01T10:00:00Z'}),
  mkComboObs('pos-2', {target: yellowBag[0], candidates: [...yellowBag].reverse(), time: '2026-12-03T10:00:00Z'}),
  mkComboObs('pos-3', {target: yellowBag[0], candidates: [yellowBag[2], yellowBag[0], yellowBag[3], yellowBag[1]], time: '2026-12-12T10:00:00Z'})
 ];
 const scSameCtx = GameState.computeTargetSchedules(sSameCtx, quests, '2026-12-12')['listen:bag:noun'];
 assert.equal(scSameCtx.validContexts.length, 1, 'Reshuffling layout does NOT create a 2nd semantic context');
 assert.notEqual(scSameCtx.status, 'cross_day_stable', 'Only changing position cannot reach cross_day_stable');

 // Scenario C: 3 days + 2 contexts, BUT recent warmup 2 days before Day 11 test -> gap=2 < 7 -> NOT cross_day_stable!
 const sWarmup = GameState.fresh(quests, 'zero');
 sWarmup.observations = [
  mkComboObs('w-1', {target: yellowBag[0], candidates: yellowBag, time: '2026-12-01T10:00:00Z'}),
  mkComboObs('w-2', {questId: 'voyage-9-docks', target: bigBag[0], candidates: bigBag, time: '2026-12-03T10:00:00Z'}),
  mkComboObs('w-3', {questId: 'voyage-11-docks', target: redBag[0], candidates: redBag, time: '2026-12-11T10:00:00Z'})
 ];
 sWarmup.memories.push({type: 'warmup_heard', word: 'bag', time: '2026-12-09T09:00:00Z'});
 let scWarmup = GameState.computeTargetSchedules(sWarmup, quests, '2026-12-11')['listen:bag:noun'];
 assert.notEqual(scWarmup.status, 'cross_day_stable', 'Recent warmup resets retention clock and blocks premature cross_day_stable');

 // Now wait 7 full days with NO warmup/contact (Day 18): independent win on red-bag -> cross_day_stable!
 sWarmup.observations.push(mkComboObs('w-4', {questId: 'voyage-11-docks', target: redBag[0], candidates: redBag, time: '2026-12-18T10:00:00Z'}));
 scWarmup = GameState.computeTargetSchedules(sWarmup, quests, '2026-12-18')['listen:bag:noun'];
 assert.equal(scWarmup.status, 'cross_day_stable', '3+ days, 2+ semantic contexts, >=7d clean gap -> cross_day_stable!');
 assert.equal(scWarmup.statusLabel, '跨日听辨稳定');

 // Subsequent miss on Day 25 -> downgrades to needs_practice ("建议再练")
 sWarmup.observations.push(mkComboObs('w-5', {questId: 'voyage-11-docks', target: redBag[0], selected: redBag[2], candidates: redBag, level: 'incorrect', time: '2026-12-25T10:00:00Z'}));
 scWarmup = GameState.computeTargetSchedules(sWarmup, quests, '2026-12-25')['listen:bag:noun'];
 assert.equal(scWarmup.status, 'needs_practice');
 assert.equal(scWarmup.statusLabel, '建议再练');
}

// ==========================================================================
// C03: Target selector (10 due targets -> 2-3 picked, holdout, locked, no valid question, skip & return to mainline)
// ==========================================================================
{
 // Construct state with all quests unlocked and 10 targets due!
 const st10 = GameState.fresh(quests, 'zero');
 st10.questId = 'voyage-20-beach-actions';
 st10.completedQuests = quests.quests.slice(0, 19).map(q => q.id);
 st10.familyHoldout = ['bag']; // bag reserved for Day-21 family post-test!

 // Make 10 targets due via synthetic schedule override for clean C03 selector testing
 const fakeSchedules = {};
 const dueWords = ['bag', 'hat', 'red', 'blue', 'one', 'two', 'apple', 'banana', 'in', 'run'];
 for(const [i, w] of dueWords.entries()){
  const t = quests.learningTargets.find(x => x.word === w);
  fakeSchedules[t.id] = {
   targetId: t.id, skill: 'listen', word: w,
   due: true, overdueDays: 10 - i,
   needsClearerContrast: w === 'banana', // banana needs clearer contrast -> should rank #1!
   validContexts: ['ctx1'],
   lastTestDate: '2026-12-01',
   isHoldout: w === 'bag',
   status: 'learning'
  };
 }

 // B3 landed: manifest has no pending voices anymore — keep exercising the
 // missing_voice filter path with a synthetic pending round key for word 'in'
 const pendingVoiceKeysIn = new Set([...pendingVoiceKeys,
  'search-clock-under-table', 'search-radio-in-box', 'search-flower-next-to-box',
  'search-clock-in-box']);
 const plan10 = AdaptivePost.selectReviewTargets(st10, quests, {
  today: '2026-12-29',
  schedules: fakeSchedules,
  voiceKeys,
  pendingVoiceKeys: pendingVoiceKeysIn,
  requireRecordedVoice: true // filters out pending-voice 'in' and 'run'!
 });
 assert.equal(plan10.selected.length, 3, 'C03: caps at 3 targets when 10 are due');
 assert.equal(plan10.selected[0].target.word, 'banana', 'Recent-help target ranks #1');
 assert.ok(!plan10.selected.some(s => s.target.word === 'bag'), 'Holdout target bag is NEVER selected');
 assert.ok(plan10.skipped.some(s => s.word === 'bag' && s.reason === 'holdout'));
 assert.ok(plan10.skipped.some(s => s.word === 'hat' && s.reason === 'no_valid_question'), 'hat safely deferred when its contrast distractor bag is in holdout');
 assert.ok(plan10.skipped.some(s => s.word === 'in' && s.reason === 'missing_voice'));
 assert.ok(plan10.deferredDueCount >= 1, 'Unpicked due targets stay deferred without being postponed');

 // Locked quests: fresh Chapter 1 save with due targets from Ch5 (in/run) -> skipped as locked, returns clean empty fallback!
 const lockedSt = GameState.fresh(quests, 'zero');
 const lockedSchedules = {
  'listen:in:preposition': {targetId: 'listen:in:preposition', word: 'in', due: true, overdueDays: 3, needsClearerContrast: false, validContexts: [], isHoldout: false},
  'listen:run:action': {targetId: 'listen:run:action', word: 'run', due: true, overdueDays: 2, needsClearerContrast: false, validContexts: [], isHoldout: false}
 };
 const emptyRes = AdaptivePost.buildTargetReviewSession(lockedSt, quests, {
  today: '2026-12-29',
  schedules: lockedSchedules,
  voiceKeys,
  pendingVoiceKeys
 });
 assert.equal(emptyRes.session, null, 'No eligible unlocked questions -> session is null');
 assert.equal(emptyRes.plan.emptyReason, 'no_eligible_targets');
 assert.equal(emptyRes.plan.fallbackAction, 'practice_or_mainline');
 assert.ok(emptyRes.plan.skipped.some(s => s.word === 'in' && s.reason === 'locked'));

 // Skip review & return to mainline preserves questId and completedQuests
 const reviewSt = {
  ...st10,
  questId: 'adaptive-express',
  phase: 'mail',
  dailyReview: {date: '2026-12-29', runId: 101, questId: 'adaptive-express', returnQuest: 'voyage-20-beach-actions'}
 };
 const skipped = GameState.skipTargetReview(reviewSt, '2026-12-29');
 assert.equal(skipped.questId, 'voyage-20-beach-actions');
 assert.equal(skipped.dailyReview, null);
 assert.equal(skipped.reviewSkippedDate, '2026-12-29');

 const returned = GameState.returnToMainTrip(reviewSt, quests);
 assert.equal(returned.questId, 'voyage-20-beach-actions');
 assert.equal(returned.phase, 'search', 'Returning to unfinished search quest restores search phase');
 assert.equal(returned.dailyReview, null);
}

console.log('PASS: C01 12-target map/senses, C02 1/3/7/14d scheduler, C03 2-3 target selector/holdout/skip & Checkpoint C1 multi-week bag simulation');
