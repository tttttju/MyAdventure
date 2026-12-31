'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const ChallengeModes = require('../src/challenge-modes.js');
const GameState = require('../src/state.js');
const SceneSearch = require('../src/scene-search.js');
const BasketBuilder = require('../src/basket-builder.js');
const WordWarmup = require('../src/word-warmup.js');
const Assessment = require('../src/assessment.js');
const AdaptivePost = require('../src/adaptive-post.js');
const Wordbook = require('../src/wordbook.js');

const voiceKeys = new Set(voiceManifest.lines.map(l => l.key));
const pendingVoiceKeys = new Set(voiceManifest.lines.filter(l => l.pending).map(l => l.key));

// ==========================================================================
// C04: Single-round search review across all 4 clue kinds + mainline restoration
// ==========================================================================
{
 assert.ok(ChallengeModes.get('search_review')?.isPrepSearch, 'search_review registered in ChallengeModes');
 assert.equal(ChallengeModes.get('search_review')?.isReview, true);

 const mainState = {
  ...GameState.newTrip(quests, 'voyage-17-school'),
  phase: 'load',
  sender: 'monkey',
  cargo: 'blue-book',
  completedQuests: ['voyage-1-lamps', 'voyage-2-hats', 'voyage-5-jackets', 'voyage-16-lunch']
 };

 const searchClueSpecs = [
  ['voyage-18-cottage-search', 'cottage-clock-on-table', 'preposition'],
  ['voyage-20-beach-actions', 'beach-dog-jump', 'action'],
  ['voyage-22-street-errands', 'street-park-morning', 'place_time'],
  ['voyage-24-festival-finale', 'finale-alien-eyes', 'guest']
 ];

 for(const [qid, roundId, expectedKind] of searchClueSpecs){
  const rev = GameState.startSingleSearchReview(mainState, quests, qid, roundId, {today: '2026-12-29'});
  assert.ok(rev, 'Starts single search review for ' + qid);
  assert.equal(rev.adaptiveQuest.mode, 'search_review');
  assert.equal(rev.adaptiveQuest.clueKind, expectedKind);
  assert.equal(rev.adaptiveQuest.rounds.length, 1);
  assert.equal(rev.phase, 'search');
  assert.equal(ChallengeModes.resolve(rev.adaptiveQuest).tally(rev.adaptiveQuest, rev), '0 / 1 review');

  // Verify SceneSearch creates a valid single-round session from the review quest
  const sess = SceneSearch.createSession(rev.adaptiveQuest, 0);
  assert.equal(sess.roundId, roundId);
  assert.equal(sess.hasContrasts, true);

  // Returning restores exact original mainline quest, phase, sender, cargo & completedQuests!
  const restored = GameState.returnToMainTrip(rev, quests);
  assert.equal(restored.questId, 'voyage-17-school');
  assert.equal(restored.phase, 'load');
  assert.equal(restored.sender, 'monkey');
  assert.equal(restored.cargo, 'blue-book');
  assert.deepEqual(restored.completedQuests, mainState.completedQuests);
  assert.equal(restored.dailyReview, null);
  assert.equal(restored.adaptiveQuest, null);
 }
}

// ==========================================================================
// C05: Quantity & basket review — test-before-warmup, same-item diff-count, unappeared words not advanced
// ==========================================================================
{
 // 1. Test-before-warmup: WordWarmup.renderBar returns null when testFirst=true & testCompleted=false
 const fakeContainer = {append(){}};
 const q16 = quests.quests.find(q => q.id === 'voyage-16-lunch');
 assert.equal(WordWarmup.renderBar(fakeContainer, {quest: q16, questData: quests, testFirst: true, testCompleted: false}), null, 'Warmup hidden before review test!');

 // 2. Quantity error -> same-item different-count contrast practice
 const qtyPrac = BasketBuilder.buildQuantityContrastPractice('apple', 2, quests);
 assert.equal(qtyPrac.item, 'apple');
 assert.deepEqual(qtyPrac.contrastCounts, [1, 2]);
 assert.deepEqual(qtyPrac.choices.map(c => c.id), ['one-apple', 'two-apple']);
 assert.ok(qtyPrac.practiceScope.includes('apple') && qtyPrac.practiceScope.includes('two') && !qtyPrac.practiceScope.includes('milk'));

 // 3. Focused basket review (monkey: 2 apples + 1 banana) does NOT advance unappeared shelf words (bread/milk)!
 const base = GameState.newTrip(quests, 'voyage-17-school');
 const basketRev = GameState.startBasketReview(base, quests, {roundId: 'lunch-monkey', today: '2026-12-29'});
 assert.equal(basketRev.dailyReview.reviewKind, 'basket_review');
 assert.equal(basketRev.dailyReview.testFirst, true);
 assert.equal(basketRev.adaptiveQuest.rounds.length, 1);

 // Simulate completing monkey's basket independently
 const monkeyRound = basketRev.adaptiveQuest.rounds[0];
 const trial = BasketBuilder.createSubmissionTrial({
  person: 'monkey', questId: basketRev.questId, challengeId: monkeyRound.id, trialId: 'c05-monkey-1',
  order: monkeyRound.order, basket: ['apple', 'apple', 'banana'], firstChoice: 'apple', destination: 'monkey',
  questData: quests, audio: {heard: true, playbackFailed: false, status: 'completed', source: 'webaudio'},
  time: '2026-12-29T10:00:00Z'
 });
 const obs = Assessment.evaluateBasketTrial(trial, null);
 basketRev.observations.push(obs);
 const sched = GameState.computeTargetSchedules(basketRev, quests, '2026-12-29');
 assert.equal(sched['listen:apple:fruit'].distinctIndependentDays.length, 1, 'Appeared apple advances');
 assert.equal(sched['listen:two:quantity'].distinctIndependentDays.length, 1, 'Appeared two advances');
 assert.equal(sched['listen:bag:noun'].status, 'unseen', 'Unappeared bag does NOT advance');
 assert.equal(sched['listen:hat:noun'].status, 'unseen', 'Unappeared hat does NOT advance');
}

// ==========================================================================
// C06: 8/10 same-day vs cross-day, consecutive difficulty -> single-variable, parent override & Wordbook cross-day metadata
// ==========================================================================
{
 const base = GameState.fresh(quests, 'zero');

 // 1. 8/10 on same day -> NO upgrade
 const sameDay = {
  ...base,
  observations: Array.from({length: 10}, (_, i) => ({
   recordVersion: 2, skill: 'listen', level: i < 8 ? 'independent' : 'incorrect', trialId: 'sd-' + i,
   time: '2026-12-01T1' + i + ':00:00Z'
  }))
 };
 assert.equal(GameState.recommendTier(sameDay), null, 'Same-day 8/10 must NOT recommend upgrade');

 // 2. 8/10 across 2 days -> recommends standard
 const crossDay = {
  ...base,
  observations: Array.from({length: 10}, (_, i) => ({
   recordVersion: 2, skill: 'listen', level: i < 8 ? 'independent' : 'incorrect', trialId: 'cd-' + i,
   time: i < 5 ? '2026-12-01T10:00:00Z' : '2026-12-03T10:00:00Z'
  }))
 };
 const upRec = GameState.recommendTier(crossDay);
 assert.ok(upRec && upRec.targetTier === 'standard' && upRec.distinctDays === 2);

 // 3. Parent manual override locks starter -> recommendTier returns null!
 const parentLocked = GameState.applyTier(crossDay, 'starter', {manual: true});
 assert.equal(GameState.recommendTier(parentLocked), null, 'Parent manual override suppresses tier recommendation');
 assert.ok(GameState.recommendTier(parentLocked, {ignoreOverride: true}), 'ignoreOverride still inspects raw eligibility');

 // 4. Consecutive 2 hard trials in same category -> single-variable support suggested; clears after independent win!
 const hardSt = {
  ...base,
  observations: [
   {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'incorrect', trialId: 'h-1', time: '2026-12-01T10:00:00Z'},
   {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'after_hint', trialId: 'h-2', time: '2026-12-01T10:05:00Z'}
  ]
 };
 const sv = GameState.recommendSingleVariableSupport(hardSt);
 assert.ok(sv && sv.action === 'single_variable_practice' && sv.category === 'combo_delivery');

 hardSt.observations.push({recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', trialId: 'h-3', time: '2026-12-01T10:10:00Z'});
 assert.equal(GameState.recommendSingleVariableSupport(hardSt), null, 'Clears single-variable suggestion after independent success');

 // 5. Wordbook reflects cross-day stability status from shared GameState scheduler
 const yellowBag = [
  {id: 'yellow-bag', color: 'yellow', item: 'bag'}, {id: 'green-bag', color: 'green', item: 'bag'},
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'}, {id: 'green-jacket', color: 'green', item: 'jacket'}
 ];
 const bigBag = [
  {id: 'big-bag', color: 'big', item: 'bag'}, {id: 'small-bag', color: 'small', item: 'bag'},
  {id: 'big-hat', color: 'big', item: 'hat'}, {id: 'small-hat', color: 'small', item: 'hat'}
 ];
 const stableBagSt = {
  ...base,
  observations: [
   {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', word: 'yellow bag', questId: 'voyage-5-jackets', trialId: 'wb-1', target: yellowBag[0], selected: yellowBag[0], candidates: yellowBag, time: '2026-12-01T10:00:00Z'},
   {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', word: 'big bag', questId: 'voyage-9-docks', trialId: 'wb-2', target: bigBag[0], selected: bigBag[0], candidates: bigBag, time: '2026-12-03T10:00:00Z'},
   {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', word: 'big bag', questId: 'voyage-9-docks', trialId: 'wb-3', target: bigBag[0], selected: bigBag[0], candidates: bigBag, time: '2026-12-12T10:00:00Z'}
  ]
 };
 const catalog = Wordbook.buildCatalog(stableBagSt, quests, vocab, Assessment);
 const bagCard = catalog.cards.find(c => c.word === 'bag');
 assert.equal(bagCard.crossDayStatus, 'cross_day_stable');
 assert.equal(bagCard.crossDayLabel, '跨日听辨稳定');
 assert.equal(bagCard.distinctDays, 3);
}

// ==========================================================================
// Checkpoint C2: Audit 27 single-voyage combo IDs, 4 search clue kinds & holdout exclusion
// ==========================================================================
{
 const fullState = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-24-festival-finale',
  completedQuests: quests.quests.map(q => q.id),
  familyHoldout: ['bag', 'blue']
 };
 const cov = AdaptivePost.auditCurriculumCoverage(fullState, quests, {
  voiceKeys, pendingVoiceKeys, requireRecordedVoice: true
 });
 assert.equal(cov.pilotTargets.length, 12, 'All 12 pilot targets audited');
 assert.ok(cov.searchCategories.length >= 4, 'All 4+ search categories audited: ' + cov.searchCategories.length);
 for(const kind of ['preposition', 'action', 'place_time', 'guest']){
  assert.ok(cov.searchCategories.some(c => c.clueKind === kind), 'Search category audited: ' + kind);
 }
 assert.ok(cov.singleVoyageComboIds.length >= 20, 'Audits single-voyage-only combo IDs (' + cov.singleVoyageComboIds.length + ')');
 assert.ok(!cov.recommendedIds.includes('listen:bag:noun') && !cov.recommendedIds.includes('listen:blue:color'), 'Holdout targets NEVER enter recommendedIds');
 assert.equal(cov.pilotTargets.find(t => t.word === 'bag').status, 'holdout');
 assert.equal(cov.pilotTargets.find(t => t.word === 'in').status, 'ready', 'B3 complete: word "in" now fully voiced and ready');
}

// ==========================================================================
// P0-4: Real Daily Post target-review wiring, holdout exclusion & search-only review
// ==========================================================================
{
 // 1. Holdout words ('bag', 'jacket') MUST NOT be generated by target review OR legacy reviewPlan/startDailyReview!
 const holdoutOnlyJackets = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-5-jackets',
  phase: 'complete',
  completedQuests: ['voyage-5-jackets'],
  familyHoldout: ['bag', 'jacket']
 };
 assert.equal(GameState.reviewPlan(holdoutOnlyJackets, quests), null, 'reviewPlan must exclude quest whose items are all in holdout');
 assert.equal(GameState.startDailyReview(holdoutOnlyJackets, quests), null, 'Legacy startDailyReview must not generate bag/jacket when held out');
 const builtHoldout = AdaptivePost.buildTargetReviewSession(holdoutOnlyJackets, quests, {
  today: '2026-12-29', maxTargets: 3, voiceKeys, requireRecordedVoice: false, allowUnlockedFallback: true
 });
 if(builtHoldout.session){
  for(const item of builtHoldout.session.items){
   assert.notEqual(item.question.cand?.item, 'bag', 'Holdout bag must never enter target review');
   assert.notEqual(item.question.cand?.item, 'jacket', 'Holdout jacket must never enter target review');
  }
 }

 // 2. Completing ONLY a preposition_search quest (voyage-18-cottage-search) launches real search_review via startTargetReview!
 const searchOnlyState = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-18-cottage-search',
  phase: 'complete',
  completedQuests: ['voyage-18-cottage-search']
 };
 const searchSession = AdaptivePost.buildTargetReviewSession(searchOnlyState, quests, {
  today: '2026-12-29', maxTargets: 2, voiceKeys, requireRecordedVoice: false, allowUnlockedFallback: true
 });
 assert.ok(searchSession.session && searchSession.session.items.length >= 1, 'Search-only player gets real target review');
 const startedSearch = GameState.startTargetReview(searchOnlyState, quests, searchSession.session, {today: '2026-12-29'});
 assert.equal(startedSearch.adaptiveQuest.mode, 'search_review', 'Launches search_review mode directly');
 assert.equal(startedSearch.phase, 'search');

 // 3. Multi-mode queue (combo -> search -> basket -> exact mainline restore)
 const mixedBase = {
  ...GameState.newTrip(quests, 'voyage-17-school'),
  phase: 'complete',
  completedQuests: ['voyage-6-costumes', 'voyage-16-lunch', 'voyage-18-cottage-search']
 };
 const fakeSession = {
  runId: 9991,
  date: '2026-12-29',
  targetIds: ['listen:dress:noun', 'listen:in:preposition', 'listen:apple:fruit'],
  items: [
   {targetId: 'listen:dress:noun', word: 'dress', question: AdaptivePost.findQuestionForTarget(quests.learningTargets.find(t => t.id === 'listen:dress:noun'), mixedBase, quests, {voiceKeys, requireRecordedVoice: false}).question},
   {targetId: 'listen:in:preposition', word: 'in', question: AdaptivePost.findQuestionForTarget(quests.learningTargets.find(t => t.id === 'listen:in:preposition'), mixedBase, quests, {voiceKeys, requireRecordedVoice: false}).question},
   {targetId: 'listen:apple:fruit', word: 'apple', question: {kind: 'multi_basket', questId: 'voyage-16-lunch', roundId: 'lunch-monkey'}}
  ]
 };
 const s1 = GameState.startTargetReview(mixedBase, quests, fakeSession, {today: '2026-12-29'});
 assert.equal(s1.adaptiveQuest.mode, 'adaptive_mix');
 assert.equal(s1.dailyReview.queue.length, 2);
 const s2 = GameState.advanceTargetReview(s1, quests, {today: '2026-12-29'});
 assert.equal(s2.adaptiveQuest.mode, 'search_review');
 assert.equal(s2.dailyReview.queue.length, 1);
 const s3 = GameState.advanceTargetReview(s2, quests, {today: '2026-12-29'});
 assert.equal(s3.dailyReview.reviewKind, 'basket_review');
 assert.equal(s3.dailyReview.queue.length, 0);
 const sDone = GameState.advanceTargetReview(s3, quests, {today: '2026-12-29'});
 assert.equal(sDone.questId, 'voyage-17-school');
 assert.equal(sDone.phase, 'complete');
 assert.equal(sDone.dailyReview, null);
}

// ==========================================================================
// Final Polish Regressions: P0-2 (dedupe, overflow, voice match, no spoiler),
// P1-1 (full-question holdout across Daily Express / basket / search),
// P1-2 (variant & multi-basket utilization), P1-3 (completedQuests self-heal)
// ==========================================================================
{
 // P0-2: dress + pink + purple all due -> 3 distinct orders, Bird & Frog use OWN voices, 3rd overflows to queue, ZERO spoilers!
 const costumeSt = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-6-costumes',
  phase: 'complete',
  completedQuests: ['voyage-6-costumes']
 };
 const due3 = {};
 for(const [i, id] of ['listen:dress:noun', 'listen:pink:color', 'listen:purple:color'].entries()){
  const t = quests.learningTargets.find(x => x.id === id);
  due3[id] = {targetId: id, skill: 'listen', word: t.word, due: true, overdueDays: 5 - i, needsClearerContrast: false, validContexts: [], lastTestDate: '2026-12-01', isHoldout: false, status: 'learning'};
 }
 const built3 = AdaptivePost.buildTargetReviewSession(costumeSt, quests, {
  today: '2026-12-29', maxTargets: 3, schedules: due3, voiceKeys, requireRecordedVoice: false
 });
 assert.equal(built3.session.items.length, 3, 'All 3 due targets selected');
 const orderIds = built3.session.items.map(x => x.question.cand.id);
 assert.equal(new Set(orderIds).size, 3, 'All 3 orders are distinct (no duplicate pink-dress!): ' + JSON.stringify(orderIds));

 const run1 = GameState.startTargetReview(costumeSt, quests, built3.session, {today: '2026-12-29'});
 assert.equal(run1.adaptiveQuest.residents.length, 2, 'Bag 1 fits 2 residents (bird + frog)');
 assert.equal(run1.dailyReview.queue.length, 1, '3rd target overflows into queue instead of being dropped!');
 for(const p of run1.adaptiveQuest.residents){
  const reqId = run1.requests[p];
  const msgKey = run1.adaptiveQuest.voices.messages[p][reqId];
  assert.ok(msgKey.startsWith(p + '-'), 'Resident ' + p + ' MUST play own voice, got ' + msgKey);
 }
 const childCopy = run1.adaptiveQuest.mailCopy.join(' ').toLowerCase();
 assert.ok(!childCopy.includes('dress') && !childCopy.includes('pink') && !childCopy.includes('purple'), 'No target word spoilers on child screen: ' + childCopy);

 const run2 = GameState.advanceTargetReview(run1, quests, {today: '2026-12-29'});
 assert.equal(run2.adaptiveQuest.residents.length, 1, 'Overflow 3rd target launches cleanly in bag 2');
 assert.equal(run2.dailyReview.queue.length, 0);

 // P1-1: Holdout isolation across Daily Express 2.0, multi_basket, and preposition_search
 const fullDone = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-24-festival-finale',
  phase: 'complete',
  completedQuests: quests.quests.map(q => q.id)
 };
 const expHoldout = AdaptivePost.buildMixedExpress({...fullDone, familyHoldout: ['bag', 'jacket']}, quests);
 assert.ok(expHoldout, 'Daily Express 2.0 still builds from other chapters');
 for(const reqId of Object.values(expHoldout.requests)){
  assert.ok(!reqId.includes('bag') && !reqId.includes('jacket'), 'Daily Express 2.0 must never schedule holdout bag/jacket: ' + reqId);
 }

 const oneTarget = quests.learningTargets.find(t => t.id === 'listen:one:quantity');
 const oneRes = AdaptivePost.findQuestionForTarget(oneTarget, {...fullDone, familyHoldout: ['apple', 'banana']}, quests, {
  requireRecordedVoice: false, voiceKeys
 });
 assert.equal(oneRes.ok, true);
 assert.equal(oneRes.question.kind, 'multi_basket');
 assert.equal(oneRes.question.roundId, 'lunch-elephant', 'Reviewing one with apple/banana held out picks lunch-elephant (bread+milk), NOT lunch-monkey!');

 const morningTarget = quests.learningTargets.find(t => t.id === 'listen:morning:time');
 const morningRes = AdaptivePost.findQuestionForTarget(morningTarget, {...fullDone, familyHoldout: ['shop']}, quests, {
  requireRecordedVoice: false, voiceKeys
 });
 // Strict distractor holdout: both street-shop-morning and street-park-morning visually contrast shop vs park -> safely deferred!
 assert.equal(morningRes.ok, false, 'When every morning scene includes holdout shop as contrast, safely defer');

 // Compound trait modifier holdout: three/long/big MUST block three_eyes / long_hair / big_ears!
 const eyeTarget = quests.learningTargets.find(t => t.id === 'listen:eye:trait');
 const hairTarget = quests.learningTargets.find(t => t.id === 'listen:hair:trait');
 const earTarget = quests.learningTargets.find(t => t.id === 'listen:ear:trait');
 assert.equal(AdaptivePost.findQuestionForTarget(eyeTarget, {...fullDone, familyHoldout: ['three']}, quests, {requireRecordedVoice: false, voiceKeys}).ok, false, 'Holdout "three" blocks "three eyes"');
 assert.equal(AdaptivePost.findQuestionForTarget(hairTarget, {...fullDone, familyHoldout: ['long']}, quests, {requireRecordedVoice: false, voiceKeys}).ok, false, 'Holdout "long" blocks "long hair"');
 assert.equal(AdaptivePost.findQuestionForTarget(earTarget, {...fullDone, familyHoldout: ['big']}, quests, {requireRecordedVoice: false, voiceKeys}).ok, false, 'Holdout "big" blocks "big ears"');

 // Distractor holdout on combo grid: holdout "bag" blocks green-jacket (whose 2x2 grid shows yellow/green bag!)
 const greenTarget = quests.learningTargets.find(t => t.id === 'listen:green:color');
 const greenNoBag = AdaptivePost.findQuestionForTarget(greenTarget, {...fullDone, familyHoldout: ['bag']}, quests, {requireRecordedVoice: false, voiceKeys});
 assert.equal(greenNoBag.ok, true);
 assert.equal(greenNoBag.question.questId, 'voyage-17-school', 'Switches green to school books/rulers grid without bag distractor');
 assert.ok(!greenNoBag.question.choices.some(c => c.item === 'bag'), 'Zero bag distractors in chosen grid');

 // Daily Express 2.0 order deduplication when only voyage-5 + voyage-6 are completed and bag/jacket are held out!
 const ch2Done = {
  ...GameState.fresh(quests, 'zero'),
  questId: 'voyage-6-costumes',
  phase: 'complete',
  completedQuests: ['voyage-5-jackets', 'voyage-6-costumes'],
  familyHoldout: ['bag', 'jacket']
 };
 const expCh2 = AdaptivePost.buildMixedExpress(ch2Done, quests);
 assert.ok(expCh2, 'Daily Express 2.0 builds 2 distinct orders from voyage-6-costumes');
 const expOrders = Object.values(expCh2.requests);
 assert.equal(expOrders.length, 2);
 assert.equal(new Set(expOrders).size, 2, 'Daily Express 2.0 NEVER duplicates identical order (e.g. two Pink dresses!): ' + JSON.stringify(expOrders));

 // P1-2: Variant & multi_basket utilization across all 57 targets
 const kinds = {combo_delivery: 0, preposition_search: 0, multi_basket: 0};
 const variantHits = new Set();
 for(const t of quests.learningTargets){
  const qRes = AdaptivePost.findQuestionForTarget(t, fullDone, quests, {requireRecordedVoice: false, voiceKeys});
  if(qRes.ok){
   kinds[qRes.question.kind]++;
   if(qRes.question.isVariant) variantHits.add(qRes.question.roundId);
  }
 }
 assert.ok(kinds.multi_basket >= 4, 'multi_basket actively selected for fruit/number targets: ' + kinds.multi_basket);
 assert.ok(variantHits.size >= 12, 'Search variants actively utilized (>=12/14): ' + variantHits.size);

 // P1-3: Migration strips any temporary review IDs from completedQuests
 const polluted = GameState.migrateSaved({
  version: 3, questId: 'voyage-16-lunch', item: 'bread', requests: {}, observations: [],
  completedQuests: ['voyage-16-lunch', 'basket-review:lunch-monkey', 'search-review:voyage-18-cottage-search:cottage-clock', 'target-review-combo']
 }, quests);
 assert.deepEqual(polluted.completedQuests, ['voyage-16-lunch'], 'Temporary review IDs never stay in completedQuests');
}

console.log('PASS: C04 4-clue search review, C05 basket/qty review & test-before-warmup, C06 8/10 cross-day/override/single-var & Checkpoint C2 coverage audit');
