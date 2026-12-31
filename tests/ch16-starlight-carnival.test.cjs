'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocabPlan = require('../data/vocab-plan.json');
const voices = require('../scripts/voice-manifest.json');
const DialogueReply = require('../src/dialogue-reply.js');
const GameState = require('../src/state.js');
const GameAudioFactory = require('../src/audio.js');
const AdaptivePost = require('../src/adaptive-post.js');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');

const CH16_IDS = [
 'voyage-53-harbour-greetings',
 'voyage-54-kind-answers',
 'voyage-55-carnival-questions',
 'voyage-56-starlight-carnival'
];

// 1. All 4 Ch16 voyages exist, chain from Ch15, and pass DialogueReply audit
const v52 = quests.quests.find(q => q.id === 'voyage-52-faces-and-smiles');
assert.equal(v52.nextQuest, 'voyage-53-harbour-greetings', 'Ch15 voyage-52 chains into Ch16 voyage-53');

let totalRounds = 0;
for(const id of CH16_IDS){
 const q = quests.quests.find(item => item.id === id);
 assert.ok(q, 'Quest exists: ' + id);
 assert.equal(q.mode, 'dialogue_reply');
 assert.equal(q.season, 2);
 const audit = DialogueReply.auditDialogueQuest(q);
 assert.equal(audit.ok, true, id + ' audit must pass: ' + JSON.stringify(audit));
 totalRounds += q.rounds.length;
}
assert.equal(totalRounds, 16, 'Ch16 has 16 communicative dialogue rounds across 4 voyages');

// Story Ch16 episodes are both playable with all 4 segments
const ch16 = story.chapters.find(c => c.id === 'ch16-starlight-carnival');
assert.ok(ch16);
for(const ep of ch16.episodes){
 assert.equal(ep.status, 'playable', ep.id + ' is playable');
 assert.equal(ep.segments.length, 2, ep.id + ' has 2 playable voyages');
}

// 2. 482/482 Starters syllabus audit: 100% planned, 100% scripted, 100% L1 live, 100% L2 live, honest L3 dual-accent
const cov = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs());
assert.equal(cov.ok, true, '482-word coverage gate passes');
assert.equal(cov.totalStarters, 482);
assert.equal(cov.plannedTotal, 482);
assert.equal(cov.scriptedTotal, 482, 'All 482/482 Starters words are 100% scripted & playable');
assert.equal(cov.byTier.L1.live, 344, 'L1 reaches 344/344 (100% live)');
assert.equal(cov.byTier.L2.live, 99, 'L2 reaches 99/99 (100% live)');
assert.equal(cov.liveTotal, 469, 'Honest live total is 469/482 (13 pending-audio L3 words stay honest)');
assert.equal(cov.byTier.L3.scripted, 39, 'All 39/39 L3 words are scripted (26 live + 13 pending audio)');

// All 4 US dual-accent pairs are scripted in en-US textByAccent
assert.equal(cov.dualAccentAudit.length, 4, '4 dual-accent UK/US pairs audited');
for(const pair of cov.dualAccentAudit){
 assert.equal(pair.canonicalLive, true, pair.aliasOf + ' is live');
 assert.equal(pair.scripted, true, pair.word + ' is scripted in en-US textByAccent');
 assert.ok(pair.scriptedHits >= 2, pair.word + ' has multiple scripted en-US lines');
}

// 3. Runtime GameAudio resolves accent-specific pending text (en-GB vs en-US)
{
 const pendingLines = voices.lines.filter(l => l.pending);
 const audio = GameAudioFactory.createAudio({
  voiceIndex: {
   defaultAccent: 'en-GB',
   availableAccents: ['en-GB', 'en-US'],
   pending: pendingLines.map(l => l.key),
   pendingTexts: Object.fromEntries(pendingLines.map(l => [l.key, l.text])),
   pendingTextsByAccent: Object.fromEntries(pendingLines.filter(l => l.textByAccent).map(l => [l.key, l.textByAccent]))
  },
  localStorage: null,
  speechSynthesis: null,
  Audio: null
 });
 assert.ok(audio.pendingText('ch11-v33-zebra-grey-t-shirt', 'en-GB').includes('grey'));
 assert.ok(audio.pendingText('ch11-v33-zebra-grey-t-shirt', 'en-US').includes('gray'));
 assert.ok(audio.pendingText('ch12-v37-r2', 'en-GB').toLowerCase().includes('rubber'));
 assert.ok(audio.pendingText('ch12-v37-r2', 'en-US').toLowerCase().includes('eraser'));
 assert.ok(audio.pendingText('ch14-v47-donkey-blue-lorry', 'en-GB').toLowerCase().includes('lorry'));
 assert.ok(audio.pendingText('ch14-v47-donkey-blue-lorry', 'en-US').toLowerCase().includes('truck'));
 assert.ok(audio.pendingText('ch14-v48-duck-red-shop', 'en-GB').toLowerCase().includes('shop'));
 assert.ok(audio.pendingText('ch14-v48-duck-red-shop', 'en-US').toLowerCase().includes('store'));
}

// 4. Cross-day spaced review covers ALL 16 chapters & ALL 344 L1 words, with strict familyHoldout filtering!
{
 const fullState = {
  ...GameState.fresh(quests),
  season2Unlocked: true,
  completedQuests: quests.quests.map(q => q.id)
 };
 const l1Audit = AdaptivePost.auditAll16ChapterL1Review(fullState, quests, vocabPlan, {requireRecordedVoice: false});
 assert.equal(l1Audit.totalL1, 344, 'Catalog includes all 344 L1 targets across Ch1-Ch16');
 assert.equal(l1Audit.readyCount, 344, 'All 344/344 L1 targets ready for spaced review: ' + JSON.stringify(l1Audit.missing));
 assert.equal(l1Audit.missingCount, 0);

 // Verify Season 2 engines (near_far_desk, who_whose_mail, dialogue_reply) resolve directly in findQuestionForTarget
 const tDesk = quests.learningTargets.find(t => t.chapter === 12);
 const tMail = quests.learningTargets.find(t => t.chapter === 15);
 const tDlg = quests.learningTargets.find(t => t.chapter === 16);
 assert.equal(AdaptivePost.findQuestionForTarget(tDesk, fullState, quests, {requireRecordedVoice: false}).question.kind, 'near_far_desk');
 assert.equal(AdaptivePost.findQuestionForTarget(tMail, fullState, quests, {requireRecordedVoice: false}).question.kind, 'who_whose_mail');
 assert.equal(AdaptivePost.findQuestionForTarget(tDlg, fullState, quests, {requireRecordedVoice: false}).question.kind, 'dialogue_reply');

 // Verify familyHoldout strictly blocks held-out targets across BOTH Season 1 and Season 2!
 const holdoutWords = ['lamp', 'burger', 'rubber', 'zebra', 'grandma', 'hello'];
 const heldState = {...fullState, familyHoldout: holdoutWords};
 const heldAudit = AdaptivePost.auditAll16ChapterL1Review(heldState, quests, vocabPlan, {requireRecordedVoice: false});
 assert.equal(heldAudit.holdoutCount, 5, 'All 5 held-out L1 words strictly excluded from L1 review');
 assert.equal(heldAudit.readyCount, 339);
 assert.equal(heldAudit.missingCount, 0);
 const helloTarget = quests.learningTargets.find(t => t.baseWord === 'hello');
 const helloSched = GameState.computeTargetSchedules(heldState, quests, '2026-12-31');
 assert.equal(helloSched[helloTarget.id].isHoldout, true, 'Ch16 L2 holdout word marked isHoldout in schedule');

 // Verify Season 2 observations produce distinct per-round semantic contexts for cross-day stability
 const obs1 = {
  recordVersion: 2, skill: 'listen', mode: 'dialogue_reply', questId: 'voyage-53-harbour-greetings',
  challengeId: 'v53-r1-hello-hi', trialId: 'ch16-t1', level: 'independent', word: 'hello',
  time: '2026-12-01T10:00:00Z', localDate: '2026-12-01'
 };
 const obs2 = {
  recordVersion: 2, skill: 'listen', mode: 'dialogue_reply', questId: 'voyage-56-starlight-carnival',
  challengeId: 'v56-r1-parade-welcome', trialId: 'ch16-t2', level: 'independent', word: 'hello',
  time: '2026-12-03T10:00:00Z', localDate: '2026-12-03'
 };
 const obs3 = {
  recordVersion: 2, skill: 'listen', mode: 'dialogue_reply', questId: 'voyage-56-starlight-carnival',
  challengeId: 'v56-r1-parade-welcome', trialId: 'ch16-t3', level: 'independent', word: 'hello',
  time: '2026-12-12T10:00:00Z', localDate: '2026-12-12'
 };
 const sched = GameState.computeTargetSchedules({...fullState, observations: [obs1, obs2, obs3]}, quests, '2026-12-12');
 assert.equal(sched['listen:hello:dialogue'].validContexts.length, 2, 'Two distinct Ch16 dialogue rounds count as 2 valid contexts');
 assert.equal(sched['listen:hello:dialogue'].status, 'cross_day_stable', 'Ch16 target achieves cross_day_stable across 3 days & >=7d gap');
}

console.log('PASS: P44 Ch16 Starlight Post Carnival — 4 voyages (16 rounds), 482/482 scripted (100%), 469/482 live (L1 344/344 + L2 99/99), dual-accent en-US scripts, and 344/344 all-16-chapter spaced review + holdout');
