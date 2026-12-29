'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const stateMod = require('../src/state.js');
const warmup = require('../src/word-warmup.js');
const sceneSearch = require('../src/scene-search.js');

// 1. Default learningTier is 'starter' (启蒙友好), and legacy saves migrate cleanly.
const freshZero = stateMod.fresh(quests, 'zero');
assert.equal(freshZero.learningTier, 'starter');
assert.equal(freshZero.englishLevel, 'zero');
assert.equal(freshZero.listenOnly, false);

const freshBasic = stateMod.fresh(quests, 'basic');
assert.equal(freshBasic.learningTier, 'challenge');
assert.equal(freshBasic.listenOnly, true);

const appliedStd = stateMod.applyTier(freshZero, 'standard');
assert.equal(appliedStd.learningTier, 'standard');
assert.equal(appliedStd.englishLevel, 'zero');
assert.equal(stateMod.tierConfig('standard').hideSpotLabels, true);
assert.equal(stateMod.tierConfig('starter').hideSpotLabels, false);

const legacyBasic = {...freshBasic};
delete legacyBasic.learningTier;
const migratedBasic = stateMod.migrateSaved(legacyBasic, quests);
assert.equal(migratedBasic.learningTier, 'challenge');

// 2. Smart tier upgrade recommendation fires only after >=10 qualified v2 observations with >=8 independent across >=2 days!
const lowObs = {...freshZero, observations: [
 {recordVersion: 2, skill: 'listen', level: 'independent', time: '2026-12-01T10:00:00Z'},
 {recordVersion: 2, skill: 'listen', level: 'independent', time: '2026-12-02T10:00:00Z'}
]};
assert.equal(stateMod.recommendTier(lowObs), null);

const legacyOnly = {...freshZero, observations: Array.from({length: 10}, (_, i) => ({
 skill: 'listen', level: 'independent', word: 'red', questId: 'voyage-1-lamps', challengeId: 'old-' + i,
 time: i < 5 ? '2026-12-01T10:00:00Z' : '2026-12-02T10:00:00Z'
}))};
assert.equal(stateMod.recommendTier(legacyOnly), null, 'Legacy observations without recordVersion>=2 must NOT trigger tier upgrade');

const sameDay8of10 = {...freshZero, observations: Array.from({length: 10}, (_, i) => ({
 recordVersion: 2, skill: 'listen', level: i < 8 ? 'independent' : 'incorrect', trialId: 'same-' + i,
 time: '2026-12-01T1' + i + ':00:00Z'
}))};
assert.equal(stateMod.recommendTier(sameDay8of10), null, '8/10 on the SAME day must NOT trigger tier upgrade');

const readyObs = {...freshZero, observations: Array.from({length: 10}, (_, i) => ({
 recordVersion: 2, skill: 'listen', level: i < 8 ? 'independent' : 'incorrect', trialId: 'v2-trial-' + i,
 time: i < 5 ? '2026-12-01T10:00:00Z' : '2026-12-02T10:00:00Z'
}))};
const rec = stateMod.recommendTier(readyObs);
assert.ok(rec && rec.targetTier === 'standard' && rec.rate >= 80 && rec.distinctDays >= 2, 'Recommends upgrading to standard tier at >=8/10 across >=2 days');
assert.equal(stateMod.recommendTier(stateMod.applyTier(readyObs, 'standard', {manual: true})), null, 'Parent manual tier override suppresses nagging recommendation');

// 3. Pre-Voyage Discovery Cards cover every quest archetype cleanly (2-4 cards, valid art/svg).
for(const id of ['voyage-1-lamps', 'voyage-5-jackets', 'voyage-16-lunch', 'voyage-18-cottage-search', 'voyage-20-beach-actions', 'voyage-22-street-errands', 'voyage-24-festival-finale']){
 const q = quests.quests.find(item => item.id === id);
 const cards = warmup.cardsForQuest(q, quests);
 assert.ok(cards.length >= 2 && cards.length <= 4, id + ' produces 2-4 warmup cards (got ' + cards.length + ')');
 for(const c of cards){
  assert.ok(c.word && (c.art || c.svg), 'Card has word and visual for ' + id + '/' + c.id);
 }
}

// 4. SceneSearch 3-step clue ladder helpers highlight target keywords & provide non-spoiler keyword glosses.
const ch5 = quests.quests.find(q => q.id === 'voyage-18-cottage-search');
const s5 = sceneSearch.createSession(ch5, 0);
assert.equal(s5.hintLevel, 0);
assert.ok(sceneSearch.formatClueHighlightedHtml(s5.target, ch5, quests).includes('<mark class="clue-kw">under</mark>'));
assert.ok(sceneSearch.formatKeywordTip(s5.target, ch5, quests).includes('under = 在……下面'));

const ch8 = quests.quests.find(q => q.id === 'voyage-24-festival-finale');
const s8 = sceneSearch.createSession(ch8, 0);
assert.ok(sceneSearch.formatClueHighlightedHtml(s8.target, ch8, quests).includes('<mark class="clue-kw">three eyes</mark>'));
assert.ok(sceneSearch.formatKeywordTip(s8.target, ch8, quests).includes('three eyes = 三只眼睛'));

const echoSpeak = require('../src/echo-speak.js');

// 5. EchoSpeak prefers Safari/iPadOS-playable audio/mp4 MIME type when supported.
assert.equal(
 echoSpeak.pickRecorderMimeType({isTypeSupported: t => t === 'audio/mp4' || t === 'audio/webm'}),
 'audio/mp4'
);
assert.equal(
 echoSpeak.pickRecorderMimeType({isTypeSupported: t => t === 'audio/webm;codecs=opus'}),
 'audio/webm;codecs=opus'
);
assert.equal(echoSpeak.pickRecorderMimeType(null), '');

console.log('PASS: 3-tier adaptive learning difficulty, upgrade recommendations, pre-voyage warmup cards, 3-step non-spoiler clue ladder, and Safari MIME negotiation');
