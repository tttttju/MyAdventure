'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const SceneSearch = require('../src/scene-search.js');
const riverMap = require('../src/river-map.js');

// 1. Season 1 full 8-chapter 24-voyage chain with zero planned episodes remaining
const season1Chapters = story.chapters.filter(ch => (ch.season || 1) === 1);
assert.equal(season1Chapters.length, 8, 'Season 1 has 8 chapters');
for(const ch of season1Chapters){
 for(const ep of ch.episodes){
  assert.equal(ep.status, 'playable', 'Every episode across Season 1 (all 8 chapters) is playable: ' + ep.id);
  assert.ok(ep.questId, 'Every episode binds a questId: ' + ep.id);
 }
}
const q20 = quests.quests.find(q => q.id === 'voyage-20-beach-actions');
const q21 = quests.quests.find(q => q.id === 'voyage-21-town-vehicles');
const q22 = quests.quests.find(q => q.id === 'voyage-22-street-errands');
const q23 = quests.quests.find(q => q.id === 'voyage-23-birthday-gifts');
const q24 = quests.quests.find(q => q.id === 'voyage-24-festival-finale');
assert.equal(q20.nextQuest, 'voyage-21-town-vehicles');
assert.equal(q21.nextQuest, 'voyage-22-street-errands');
assert.equal(q22.nextQuest, 'voyage-23-birthday-gifts');
assert.equal(q23.nextQuest, 'voyage-24-festival-finale');
assert.equal(q22.stamp, 'Town Pier');
assert.equal(q24.stamp, 'Moonlight Birthday');

for(const w of ['bus', 'train', 'balloon', 'robot', 'monster', 'alien']){
 assert.ok(quests.items[w], 'item defined: ' + w);
 assert.equal(quests.items[w].inStarters, true);
 assert.ok(Object.hasOwn(vocab.words, w), 'Starters vocab includes ' + w);
}

// 2. Ch7.2 street place_time contrasts & targeted error attribution
for(let i = 0; i < q22.rounds.length; i++){
 const sess = SceneSearch.createSession(q22, i);
 assert.equal(sess.hasContrasts, true, 'street round ' + i + ' has place/time contrasts');
}
const st0 = SceneSearch.createSession(q22, 0);
assert.equal(SceneSearch.formatClueEn(st0.target, q22, quests), 'Bring the cake from the shop in the morning!');
assert.equal(SceneSearch.formatClueZh(st0.target, q22, quests), '在清晨从小店带回蛋糕！');
const wrongTime = SceneSearch.submitHeld(SceneSearch.inspectSpot(st0, 'shop-evening').session, q22, quests);
assert.equal(wrongTime.ok, false);
assert.equal(wrongTime.evaluation.errorType, 'time');

// 3. Ch8.2 festival guest/trait contrasts & targeted error attribution
for(let i = 0; i < q24.rounds.length; i++){
 const sess = SceneSearch.createSession(q24, i);
 assert.equal(sess.hasContrasts, true, 'finale round ' + i + ' has guest/trait contrasts');
}
const fin0 = SceneSearch.createSession(q24, 0);
assert.equal(SceneSearch.formatClueEn(fin0.target, q24, quests), 'Give the robot to the monster with three eyes!');
assert.equal(SceneSearch.formatClueZh(fin0.target, q24, quests), '把机器人交给长着三只眼睛的小怪兽！');
const wrongTrait = SceneSearch.submitHeld(SceneSearch.inspectSpot(fin0, 'guest-mid-left').session, q24, quests);
assert.equal(wrongTrait.ok, false);
assert.equal(wrongTrait.evaluation.errorType, 'trait');
const rightGuest = SceneSearch.submitHeld(SceneSearch.inspectSpot(wrongTrait.session, 'guest-left').session, q24, quests);
assert.equal(rightGuest.ok, true);

// 4. Completing voyage-24-festival-finale completes all 8 / 8 chapters (24 / 24 voyages)!
const s24 = engine.newTrip(quests, 'voyage-24-festival-finale');
const allDone = {...s24, completedQuests: quests.quests.map(q => q.id)};
const mapSummary = riverMap.summarizeChapters(allDone, story, quests, engine);
assert.equal(mapSummary.completedChapters, 8, 'All 8 chapters completed');
assert.equal(mapSummary.totalDone, 24, 'All 24 voyages completed');
assert.equal(mapSummary.totalPlayable, 24);

// 5. Assessment extracts body/time/place words
const progress = assessment.summarizeStartersProgress([
 {skill: 'listen', level: 'independent', questId: 'voyage-22-street-errands', searchWords: ['cake', 'shop', 'morning']},
 {skill: 'listen', level: 'independent', questId: 'voyage-24-festival-finale', searchWords: ['robot', 'monster', 'three', 'eye']}
], quests, vocab);
for(const w of ['shop', 'morning', 'monster', 'eye']) assert.ok(progress.singleListen.includes(w), 'tracked word: ' + w);

console.log('PASS: Ch7-8 Grand Finale (voyage-21..24) street place/time, festival guest/traits, full 8/8 chapters & 24/24 voyages complete');
