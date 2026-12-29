'use strict';
const assert = require('node:assert/strict');
const questData = require('../data/quests.json');
const startersVocab = require('../data/starters-vocab.json');
const GameState = require('../src/state.js');
const Assessment = require('../src/assessment.js');
const EchoSpeak = require('../src/echo-speak.js');
const CaptainSpeech = require('../src/speech.js');

const byId = id => questData.quests.find(q => q.id === id);

// 1. D02: Reverse-delegation eligibility (clothing & fruit) and max-1-per-segment cap
{
 const baseState = GameState.fresh(questData);
 const q5 = byId('voyage-5-jackets');
 const q6 = byId('voyage-6-costumes');
 const q14 = byId('voyage-14-fruit');
 const q16 = byId('voyage-16-lunch');
 const q1 = byId('voyage-1-lamps');
 const q18 = byId('voyage-18-cottage-search');

 const clothOrder = EchoSpeak.buildReverseOrder({quest: q5, state: baseState, questData});
 assert.ok(clothOrder, 'voyage-5-jackets should produce a clothing reverse order');
 assert.equal(clothOrder.kind, 'clothing');
 assert.ok(EchoSpeak.CLOTHING_ITEMS.has(clothOrder.item));
 assert.equal(clothOrder.followupOptions.length, 2, 'Clothing follow-up must present 2 contrasting choices');
 assert.equal(clothOrder.followupOptions.filter(o => o.isTarget).length, 1);

 const costumeOrder = EchoSpeak.buildReverseOrder({quest: q6, state: baseState, questData});
 assert.ok(costumeOrder && costumeOrder.kind === 'clothing');

 const fruitOrder = EchoSpeak.buildReverseOrder({quest: q14, state: baseState, questData});
 assert.ok(fruitOrder && fruitOrder.kind === 'fruit', 'voyage-14-fruit should produce a fruit reverse order');
 assert.ok(EchoSpeak.FRUIT_ITEMS.has(fruitOrder.item));
 assert.equal(fruitOrder.followupOptions.length, 2, 'Fruit follow-up must present 2 contrasting quantities');
 assert.notEqual(fruitOrder.followupOptions[0].count, fruitOrder.followupOptions[1].count);

 const lunchOrder = EchoSpeak.buildReverseOrder({quest: q16, state: baseState, questData});
 assert.ok(lunchOrder && lunchOrder.kind === 'fruit', 'voyage-16-lunch should produce a fruit reverse order');
 assert.equal(lunchOrder.followupOptions.length, 2);

 assert.equal(EchoSpeak.buildReverseOrder({quest: q1, state: baseState, questData}), null, 'Lamp quest is outside clothing/fruit pilot');
 assert.equal(EchoSpeak.buildReverseOrder({quest: q18, state: baseState, questData}), null, 'Scene search quest is outside reverse-delegation pilot');

 // P0-1 & P0-2: Every clothing & fruit reverse order must have distinct, exact color/quantity candidate art AND exact visual count (bakedArtCount * renderCount === count)
 for(const qid of ['voyage-5-jackets', 'voyage-6-costumes', 'voyage-7-dance-shoes', 'voyage-8-festival-finale', 'voyage-14-fruit', 'voyage-15-fruit', 'voyage-16-lunch']){
  const order = EchoSpeak.buildReverseOrder({quest: byId(qid), state: baseState, questData});
  assert.ok(order, qid + ' builds reverse order');
  assert.equal(order.followupOptions.length, 2, qid + ' has 2 follow-up options');
  assert.notEqual(order.followupOptions[0].art, order.followupOptions[1].art, qid + ' follow-up options MUST NOT load the same image! (' + order.followupOptions[0].art + ')');
  for(const opt of [order, ...order.followupOptions]){
   if(order.kind === 'clothing'){
    assert.ok(opt.art.includes(opt.attribute + '-' + opt.item), qid + ' art must match exact color-item: ' + opt.art + ' vs ' + opt.attribute + '-' + opt.item);
    assert.equal(opt.renderCount, 1);
   } else {
    const visualCount = EchoSpeak.bakedArtCount(opt.art) * opt.renderCount;
    assert.equal(visualCount, opt.count, qid + ' visual fruit count must equal spoken count: ' + opt.art + ' x ' + opt.renderCount + ' vs ' + opt.count);
   }
  }
 }

 // Explicit P0-2 check on voyage-15-fruit (two-orange.webp rendered ONCE -> 2 oranges, three-orange.webp rendered ONCE -> 3 oranges!)
 const q15Order = EchoSpeak.buildReverseOrder({quest: byId('voyage-15-fruit'), state: baseState, questData});
 assert.equal(q15Order.art, 'assets/art/two-orange.webp');
 assert.equal(q15Order.renderCount, 1, 'two-orange.webp already has 2 oranges -> renderCount MUST be 1');
 const threeOpt = q15Order.followupOptions.find(o => o.count === 3);
 assert.equal(threeOpt.art, 'assets/art/three-orange.webp');
 assert.equal(threeOpt.renderCount, 1, 'three-orange.webp already has 3 oranges -> renderCount MUST be 1');

 // Explicit P0-3 English grammar audit across EVERY (color, item) candidate in ALL 24 quests!
 assert.equal(EchoSpeak.cargoPhrase(questData, 'orange', 'shoe'), 'Orange shoes, please.');
 assert.equal(EchoSpeak.cargoPhrase(questData, 'brown', 'sock'), 'Brown socks, please.');
 assert.equal(EchoSpeak.cargoPhrase(questData, 'black', 'glasses'), 'Black glasses, please.');
 assert.equal(EchoSpeak.cargoPhrase(questData, 'yellow', 'jacket'), 'A yellow jacket, please.');
 assert.equal(EchoSpeak.cargoPhrase(questData, 'orange', 'hat'), 'An orange hat, please.');
 assert.equal(EchoSpeak.cargoPhrase(questData, 'two', 'orange'), 'Two oranges, please.');
 for(const q of questData.quests){
  for(const c of q.candidates || []){
   const phrase = EchoSpeak.cargoPhrase(questData, c.color, c.item);
   assert.ok(!/^An?\s+\w+\s+(shoes|socks|glasses|apples|bananas|oranges|pears)\b/i.test(phrase), 'Grammar bug (a/an + plural) in ' + q.id + '/' + c.id + ': ' + phrase);
   assert.ok(!/^A\s+[aeiou]/i.test(phrase), 'Grammar bug (a + vowel) in ' + q.id + '/' + c.id + ': ' + phrase);
   assert.ok(!/^An\s+[^aeiou]/i.test(phrase), 'Grammar bug (an + consonant) in ' + q.id + '/' + c.id + ': ' + phrase);
  }
 }

 // Max 1 invitation per segment
 assert.equal(EchoSpeak.canInviteReverseOrder(q5, baseState, questData), true);
 const doneState = {
  ...baseState,
  reverseOrderDone: {[clothOrder.scopeKey]: {outcome: 'complete', source: 'parent_confirm', time: new Date().toISOString()}}
 };
 assert.equal(EchoSpeak.canInviteReverseOrder(q5, doneState, questData), false, 'Must not invite twice in the same segment');
 assert.equal(EchoSpeak.buildReverseOrder({quest: q5, state: doneState, questData}), null);
}

// 2. D01/D02: All 5 paths + confirmation source attribution
{
 const state = GameState.fresh(questData);
 const twoApples = {kind: 'fruit', item: 'apple', attribute: 'two', count: 2, questId: 'voyage-14-fruit', person: 'monkey'};
 const redBag = {kind: 'clothing', item: 'bag', attribute: 'red', count: 1, questId: 'voyage-5-jackets', person: 'duck'};

 // Path 1: Complete via auto_match (with polite bonus)
 const p1 = EchoSpeak.evaluateExpressiveAttempt('Two apples, please!', twoApples);
 assert.equal(p1.outcome, 'complete');
 assert.equal(p1.source, 'auto_match');
 assert.equal(p1.polite, true);
 state.observations.push(Assessment.createSpeakingObservation({...twoApples, ...p1}, startersVocab));

 // Path 2: Item only -> Follow-up -> after_followup via parent_confirm
 const p2a = EchoSpeak.evaluateExpressiveAttempt({source: 'parent_confirm', parentOutcome: 'item_only'}, redBag);
 assert.equal(p2a.outcome, 'item_only');
 assert.equal(p2a.needsFollowup, true);
 assert.equal(p2a.followupPromptEn, 'Which colour?');
 const p2b = EchoSpeak.evaluateExpressiveAttempt({
  mode: 'followup', source: 'parent_confirm', parentOutcome: 'after_followup', priorItemMatched: true
 }, redBag);
 assert.equal(p2b.outcome, 'after_followup');
 assert.equal(p2b.source, 'parent_confirm');
 state.observations.push(Assessment.createSpeakingObservation({...redBag, ...p2b}, startersVocab));

 // Also record a standalone item_only (child did not complete follow-up)
 state.observations.push(Assessment.createSpeakingObservation({
  ...twoApples, outcome: 'item_only', source: 'parent_confirm'
 }, startersVocab));

 // Path 3: Imitation (hear model and repeat)
 const p3 = EchoSpeak.evaluateExpressiveAttempt({mode: 'imitation', source: 'imitation'}, redBag);
 assert.equal(p3.outcome, 'imitation');
 state.observations.push(Assessment.createSpeakingObservation({...redBag, ...p3}, startersVocab));

 // Path 4: Gesture (pointing to picture)
 const p4 = EchoSpeak.evaluateExpressiveAttempt({mode: 'gesture', source: 'gesture'}, twoApples);
 assert.equal(p4.outcome, 'gesture');
 state.observations.push(Assessment.createSpeakingObservation({...twoApples, ...p4}, startersVocab));

 // Path 5: Skip (unconfirmed, never blocks)
 const p5 = EchoSpeak.evaluateExpressiveAttempt({mode: 'skip'}, redBag);
 assert.equal(p5.outcome, 'unconfirmed');
 assert.equal(p5.skipped, true);
 state.observations.push(Assessment.createSpeakingObservation({...redBag, ...p5}, startersVocab));

 const report = Assessment.buildReportSummary(state, questData, startersVocab);
 assert.equal(report.speaking.counts.independentComplete, 1);
 assert.equal(report.speaking.counts.afterFollowup, 1);
 assert.equal(report.speaking.counts.itemOnly, 1);
 assert.equal(report.speaking.counts.imitation, 1);
 assert.equal(report.speaking.counts.gesture, 1);
 assert.equal(report.speaking.counts.unconfirmed, 1);
 assert.equal(report.speaking.counts.skipped, 1);
 assert.equal(report.speaking.counts.politeCount, 1);

 // Confirmation source distinction
 assert.equal(report.speaking.sources.auto_match, 1, 'auto_match must be counted separately');
 assert.equal(report.speaking.sources.parent_confirm, 2, 'parent_confirm must be counted separately');
 assert.equal(report.speaking.sources.imitation, 1);
 assert.equal(report.speaking.sources.gesture, 1);
 assert.equal(report.speaking.sources.none, 1);

 assert.ok(report.speaking.headline.includes('独立说完整 1'));
 assert.ok(report.speaking.headline.includes('只说物品 1'));
 assert.ok(report.speaking.headline.includes('追问后补充 1'));
 assert.ok(report.speaking.headline.includes('跟读 1'));
 assert.ok(report.speaking.sourceHeadline.includes('自动匹配 1'));
 assert.ok(report.speaking.sourceHeadline.includes('家长确认 2'));

 // Starters progress credits independent complete speaking words, NOT imitation/gesture/skip
 assert.ok(report.progress.speakIndependent.includes('apple'));
 assert.ok(report.progress.speakIndependent.includes('two'));
 assert.ok(!report.progress.speakIndependent.includes('bag'), 'after_followup / imitation / skip must not masquerade as independent complete');
}

// 3. D03: CaptainSpeech error/offline/denied/misrecognition resilience
{
 // Unsupported environment (Node has no window.SpeechRecognition)
 let errObj = null;
 const okUnsupported = CaptainSpeech.listenUtterance({onError: e => { errObj = e; }});
 assert.equal(okUnsupported, false);
 assert.equal(errObj.reason, 'unsupported');
 assert.equal(errObj.recoverable, true);

 // Simulated denied permission
 const prevRec = globalThis.SpeechRecognition;
 globalThis.SpeechRecognition = class MockDeniedRec {
  start(){ setTimeout(() => this.onerror?.({error: 'not-allowed'}), 0); }
  abort(){}
 };
 let deniedErr = null;
 const okDenied = CaptainSpeech.listenUtterance({onError: e => { deniedErr = e; }});
 assert.equal(okDenied, true);

 // Simulated misrecognition (random words)
 const misrecognized = EchoSpeak.evaluateAlternatives(['hello rainbow'], {kind: 'fruit', item: 'apple', attribute: 'two'});
 assert.equal(misrecognized.outcome, 'unconfirmed');
 assert.equal(misrecognized.sufficient, false);
 assert.equal(misrecognized.ambiguous, false);

 // Simulated ambiguous homophone among alternatives
 const homChoice = EchoSpeak.evaluateAlternatives(['two bear', 'to pair'], {kind: 'fruit', item: 'pear', attribute: 'two'});
 assert.equal(homChoice.outcome, 'unconfirmed');
 assert.equal(homChoice.ambiguous, true);
 assert.equal(homChoice.needsConfirmation, true);

 // When one alternative is exact and another is ambiguous, exact wins cleanly
 const exactWins = EchoSpeak.evaluateAlternatives(['two bear', 'two pears'], {kind: 'fruit', item: 'pear', attribute: 'two'});
 assert.equal(exactWins.outcome, 'complete');
 assert.equal(exactWins.ambiguous, false);

 setTimeout(() => {
  assert.equal(deniedErr?.reason, 'denied', 'not-allowed must classify cleanly as denied');
  globalThis.SpeechRecognition = prevRec;

  // 4. D03: Export privacy audit — ZERO raw audio and ZERO verbatim transcripts
  const dirtyState = GameState.fresh(questData);
  dirtyState.observations.push({
   ...Assessment.createSpeakingObservation({
    kind: 'fruit', item: 'apple', attribute: 'two', outcome: 'complete', source: 'auto_match', questId: 'voyage-14-fruit', person: 'monkey'
   }, startersVocab),
   transcript: 'SECRET_VERBATIM_CHILD_TRANSCRIPT',
   audioBlob: 'data:audio/webm;base64,AAAA',
   blobUrl: 'blob:http://localhost/1234'
  });
  dirtyState.memories.push({
   type: 'echo_speak',
   phrase: 'Two apples, please.',
   transcript: 'ANOTHER_SECRET_TRANSCRIPT',
   rawTranscript: 'RAW_SECRET',
   heardText: 'HEARD_SECRET',
   audioData: 'BASE64_AUDIO'
  });

  const exported = Assessment.buildExportReport(dirtyState, questData, startersVocab, '2026-05-01');
  const serialized = JSON.stringify(exported);
  assert.ok(!serialized.includes('SECRET_VERBATIM_CHILD_TRANSCRIPT'), 'Export must strip transcript');
  assert.ok(!serialized.includes('ANOTHER_SECRET_TRANSCRIPT'), 'Export must strip memory transcript');
  assert.ok(!serialized.includes('RAW_SECRET'), 'Export must strip rawTranscript');
  assert.ok(!serialized.includes('HEARD_SECRET'), 'Export must strip heardText');
  assert.ok(!serialized.includes('BASE64_AUDIO'), 'Export must strip audioData');
  assert.ok(!serialized.includes('data:audio/webm'), 'Export must strip audioBlob');
  assert.ok(!serialized.includes('blob:http://'), 'Export must strip blobUrl');
  assert.equal(exported.reportMeta.privacy.rawAudioStored, false);
  assert.equal(exported.reportMeta.privacy.verbatimTranscriptStored, false);
  assert.equal(exported.reportMeta.speaking.counts.independentComplete, 1);
  assert.equal(exported.reportMeta.speaking.sources.auto_match, 1);

  // Verify old save loads cleanly with reverseOrderDone initialized
  const migrated = GameState.migrateSaved({
   version: 3, questId: 'voyage-5-jackets', item: 'jacket',
   requests: {duck: 'yellow-jacket', bear: 'green-bag'}, observations: [], phase: 'mail'
  }, questData);
  assert.deepEqual(migrated.reverseOrderDone, {});

  console.log('PASS: D01-D03 reverse-delegation speaking (clothing+fruit, 5 paths, source split, mic failure resilience, zero-transcript/zero-audio export)');
 }, 20);
}
