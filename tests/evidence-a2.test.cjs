'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const Assessment = require('../src/assessment.js');
const SceneSearch = require('../src/scene-search.js');
const Mailbag = require('../src/mailbag.js');
const BasketBuilder = require('../src/basket-builder.js');
const GameState = require('../src/state.js');

// ==========================================================================
// A05: All 12 SceneSearch rounds across Ch5/6/7/8 + Voyage 18 5-path matrix
// ==========================================================================
const searchQuests = quests.quests.filter(q => q.mode === 'preposition_search' && (!q.season || q.season === 1));
assert.equal(searchQuests.length, 4, '4 Season 1 mainline preposition_search quests');
const totalSearchRounds = searchQuests.reduce((n, q) => n + q.rounds.length, 0);
assert.equal(totalSearchRounds, 12, '12 total search rounds across Ch5-Ch8');

// 1. All 12 rounds solved WITHOUT playing audio -> gameplay completes, 0 listening observations!
{
 const observations = [];
 const commitments = {};
 for(const q of searchQuests){
  for(let i = 0; i < q.rounds.length; i++){
   const s0 = SceneSearch.createSession(q, i);
   const picked = SceneSearch.inspectSpot(s0, s0.target.spotId);
   const sub = SceneSearch.submitHeld(picked.session, q, quests);
   assert.equal(sub.ok, true, 'round ' + s0.roundId + ' can still complete silently');
   assert.equal(sub.evaluation.level, 'excluded');
   assert.equal(sub.evaluation.eligible, false);
   assert.equal(sub.evaluation.exclusionReason, 'not_heard');
   const trial = {
    ...sub.evaluation,
    questId: q.id,
    challengeId: s0.roundId,
    trialId: q.id + ':main:' + s0.roundId,
    searchWords: [s0.target.item, s0.target.preposition, s0.target.landmark, s0.target.action, s0.target.place, s0.target.timeSlot, s0.target.guest].filter(Boolean)
   };
   commitments[q.id + ':' + s0.roundId] = trial;
   const obs = Assessment.evaluateSearchTrial(trial, null);
   if(obs) observations.push(obs);
  }
 }
 assert.equal(observations.length, 0, 'Unheard 12 search rounds add 0 listening observations');
 const prog = Assessment.summarizeStartersProgress(observations, quests, vocab);
 assert.deepEqual(prog.masteredListen, [], '0 mastered words from silent search rounds');
 const ev = Assessment.summarizeListeningEvidence({observations, commitments});
 assert.equal(ev.numerator, 0);
 assert.equal(ev.denominator, 0);
 assert.equal(ev.excluded, 12);
 assert.equal(ev.excludedByReason.not_heard, 12);
}

// 2. Voyage 18 5-path matrix: unheard / slow / clue / show-text / independent + early-pick freeze + reload restore
{
 const q18 = quests.quests.find(q => q.id === 'voyage-18-cottage-search');
 const evalRound = (sessionPatch) => {
  const base = SceneSearch.createSession(q18, 0);
  const patched = {...base, ...sessionPatch};
  const picked = SceneSearch.inspectSpot(patched, patched.target.spotId);
  const sub = SceneSearch.submitHeld(picked.session, q18, quests);
  const trial = {
   ...sub.evaluation,
   questId: q18.id,
   challengeId: base.roundId,
   trialId: q18.id + ':main:' + base.roundId,
   searchWords: ['clock', 'under', 'table']
  };
  return {sub, obs: Assessment.evaluateSearchTrial(trial, null)};
 };

 // Path 1: 未点 Hear
 const pUnheard = evalRound({heard: false, audioStatus: 'idle'});
 assert.equal(pUnheard.obs, null);
 assert.equal(pUnheard.sub.evaluation.level, 'excluded');

 // Path 2: 慢听 (heard + slowPlay, no clue)
 const pSlow = evalRound({heard: true, audioStatus: 'completed', audioSource: 'tts', plays: 1, slowPlay: true});
 assert.equal(pSlow.obs.level, 'after_slow');

 // Path 3: 展开 Clue (heard + clueRevealed)
 const pClue = evalRound({heard: true, audioStatus: 'completed', audioSource: 'tts', plays: 1, clueRevealed: true, hintLevel: 1});
 assert.equal(pClue.obs.level, 'after_hint');

 // Path 4: 主动看英文 (heard + textRevealed)
 const pText = evalRound({heard: true, audioStatus: 'completed', audioSource: 'tts', plays: 1, textRevealed: true});
 assert.equal(pText.obs.level, 'text_assisted');

 // Path 5: 正常首答 (heard + no help/text/slow)
 const pIndep = evalRound({heard: true, audioStatus: 'completed', audioSource: 'tts', plays: 1});
 assert.equal(pIndep.obs.level, 'independent');

 // Early pick freezes firstAudio.heard=false BEFORE audio finishes -> late audio cannot override!
 let sEarly = SceneSearch.createSession(q18, 0);
 sEarly = {...sEarly, audioStatus: 'playing', heard: false};
 sEarly = SceneSearch.inspectSpot(sEarly, sEarly.target.spotId).session;
 assert.equal(sEarly.firstAudio.heard, false);
 // Simulate late audio finishing after spot was already picked
 sEarly = {...sEarly, heard: true, audioStatus: 'completed', plays: 1};
 const subEarly = SceneSearch.submitHeld(sEarly, q18, quests);
 assert.equal(subEarly.evaluation.heard, false, 'frozen early pick keeps heard=false');
 assert.equal(subEarly.evaluation.level, 'excluded');

 // Reload / tier-switch snapshot restoration preserves clueRevealed, textRevealed, firstAudio, firstAttempt
 let sPersist = SceneSearch.createSession(q18, 1);
 sPersist = {...sPersist, heard: true, audioStatus: 'completed', plays: 1, clueRevealed: true, hintLevel: 1, textRevealed: true};
 const snap = SceneSearch.snapshotSession(sPersist);
 const restored = SceneSearch.createSession(q18, 1, JSON.parse(JSON.stringify(snap)));
 assert.equal(restored.clueRevealed, true);
 assert.equal(restored.textRevealed, true);
 assert.equal(restored.hintLevel, 1);
 assert.equal(restored.heard, true);
}

// ==========================================================================
// A06: First choice, swap, last-item/onlyOption, sealed, basket retry & dedupe
// ==========================================================================
{
 // 1. Mailbag.record deduplicates both by commitment key AND by trialId
 const st = GameState.fresh(quests);
 const candidates = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'},
  {id: 'green-bag', color: 'green', item: 'bag'}
 ];
 const trial1 = {
  recordVersion: 2,
  person: 'bird',
  questId: 'voyage-5-jackets',
  challengeId: 'bird',
  trialId: 'voyage-5-jackets:main:bird:yellow-jacket',
  target: candidates[0],
  firstChoice: candidates[1],
  selected: candidates[0],
  swappedBeforeCommit: true,
  candidates,
  heard: true,
  audioStatus: 'completed',
  playbackFailed: false
 };
 const r1 = Mailbag.record(st, trial1, Assessment.evaluateComboTrial);
 assert.equal(r1.recorded, true);
 assert.equal(st.observations.length, 1);
 assert.equal(st.commitments['voyage-5-jackets:bird'].firstChoice.id, 'green-jacket');
 assert.equal(st.commitments['voyage-5-jackets:bird'].swappedBeforeCommit, true);
 assert.equal(st.observations[0].level, 'self_corrected', 'Wrong firstChoice swapped without help classifies as self_corrected (P0-5), not independent');
 const swapEv = Assessment.summarizeListeningEvidence({observations: st.observations, commitments: st.commitments});
 assert.equal(swapEv.numerator, 0, 'self_corrected does not inflate first-try independent numerator');
 assert.equal(swapEv.denominator, 1);
 assert.equal(swapEv.counts.self_corrected, 1);

 // Second submission on same key OR different key with same trialId must NOT add another observation!
 const r2 = Mailbag.record(st, {...trial1, selected: candidates[1]}, Assessment.evaluateComboTrial);
 assert.equal(r2.duplicate, true);
 assert.equal(st.observations.length, 1);
 assert.equal(st.commitments['voyage-5-jackets:bird'].selected.id, 'yellow-jacket', 'first commitment preserved');

 const r3 = Mailbag.record(st, {...trial1, person: 'bird-dup'}, Assessment.evaluateComboTrial);
 assert.equal(r3.observation, null, 'same trialId never duplicates observation');
 assert.equal(st.observations.length, 1);

 // 2. BasketBuilder.createSubmissionTrial: missing item -> retry does NOT overwrite first commitment
 const q16 = quests.quests.find(q => q.id === 'voyage-16-lunch');
 const roundMonkey = q16.rounds.find(r => r.resident === 'monkey'); // 2 apples, 1 banana
 const missTrial = BasketBuilder.createSubmissionTrial({
  person: 'monkey',
  questId: q16.id,
  challengeId: roundMonkey.id,
  trialId: 'voyage-16-lunch:main:monkey:lunch-monkey',
  order: roundMonkey.order,
  basket: ['apple', 'banana'], // missing 1 apple!
  firstChoice: 'apple',
  destination: 'monkey',
  questData: quests,
  audio: {heard: true, playbackFailed: false, status: 'completed', source: 'webaudio', playId: 'phrase-1'},
  help: {repeat: false, slowPlay: false, answerShown: false}
 });
 assert.equal(missTrial.exact, false);
 assert.equal(missTrial.missing.length, 1);
 assert.equal(missTrial.missing[0].item, 'apple');
 assert.equal(missTrial.firstChoice, 'apple');
 const obsMiss = Assessment.evaluateBasketTrial(missTrial, null);
 assert.equal(obsMiss.level, 'incorrect');
 const obsRetryAfterFix = Assessment.evaluateBasketTrial({...missTrial, basket: ['apple', 'apple', 'banana'], exact: true, missing: []}, missTrial);
 assert.equal(obsRetryAfterFix, null, 'fixing missing fruit on retry must not overwrite first incorrect observation');

 // 3. Last-item / sealed onlyOption -> excluded from numerator & denominator
 const onlyOpt = Assessment.classifyListeningTrial({
  heard: true, audioStatus: 'completed', exact: true, onlyOption: true
 });
 assert.equal(onlyOpt.level, 'excluded');
 assert.equal(onlyOpt.reason, 'only_option');

 // 4. GameState.migrateSaved preserves firstChoice, slowHelp, searchProgress across reload
 const toSave = GameState.newTrip(quests, 'voyage-18-cottage-search');
 toSave.firstChoice = {bird: 'green-jacket'};
 toSave.slowHelp = {bird: 1};
 toSave.searchProgress = {'voyage-18-cottage-search:main': {'cottage-clock': {clueRevealed: true, hintLevel: 1}}};
 const restored = GameState.migrateSaved(JSON.parse(JSON.stringify(toSave)), quests);
 assert.deepEqual(restored.firstChoice, {bird: 'green-jacket'});
 assert.deepEqual(restored.slowHelp, {bird: 1});
 assert.equal(restored.searchProgress['voyage-18-cottage-search:main']['cottage-clock'].clueRevealed, true);
}

console.log('PASS: A05 12-round search audio/clue gating + A06 first-choice, swap, onlyOption, basket retry & dedupe');
