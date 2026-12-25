'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const SceneSearch = require('../src/scene-search.js');
const riverMap = require('../src/river-map.js');

// 1. Story & quest chain links Ch5 -> Ch6.1 -> Ch6.2
const q18 = quests.quests.find(q => q.id === 'voyage-18-cottage-search');
const q19 = quests.quests.find(q => q.id === 'voyage-19-beach-parcels');
const q20 = quests.quests.find(q => q.id === 'voyage-20-beach-actions');
assert.equal(q18.nextQuest, 'voyage-19-beach-parcels');
assert.equal(q19.nextQuest, 'voyage-20-beach-actions');
assert.equal(q19.mode, 'combo_delivery');
assert.equal(q20.mode, 'preposition_search');
assert.equal(q20.sceneTheme, 'beach');
assert.equal(q20.clueKind, 'action');
assert.equal(q20.stamp, 'Sunny Beach');

const ch6 = story.chapters.find(c => c.id === 'ch6-sunny-beach');
assert.equal(ch6.episodes[0].status, 'playable');
assert.equal(ch6.episodes[0].questId, 'voyage-19-beach-parcels');
assert.equal(ch6.episodes[1].status, 'playable');
assert.equal(ch6.episodes[1].questId, 'voyage-20-beach-actions');

for(const w of ['kite', 'guitar', 'ball', 'camera', 'shell']){
 assert.ok(quests.items[w], 'item defined: ' + w);
 assert.equal(quests.items[w].inStarters, true);
 assert.ok(Object.hasOwn(vocab.words, w), 'Starters vocab includes ' + w);
}

// 2. SceneSearch action rounds enforce animal & action contrasts + targeted feedback
for(let i = 0; i < q20.rounds.length; i++){
 const sess = SceneSearch.createSession(q20, i);
 assert.equal(sess.hasContrasts, true, 'beach action round ' + i + ' has contrasts');
}
const s0 = SceneSearch.createSession(q20, 0);
assert.equal(SceneSearch.formatClueEn(s0.target, q20, quests), 'Give the ball to the dog who is running!');
assert.equal(SceneSearch.formatClueZh(s0.target, q20, quests), '把沙滩球交给正在跑步的小狗！');

// Picking same animal (dog) doing wrong action (jump) -> errorType='action'
const pickWrongAct = SceneSearch.inspectSpot(s0, 'sand-right');
const wrongRes = SceneSearch.submitHeld(pickWrongAct.session, q20, quests);
assert.equal(wrongRes.ok, false);
assert.equal(wrongRes.evaluation.errorType, 'action');
assert.equal(wrongRes.evaluation.residentMatched, true);
assert.equal(wrongRes.evaluation.actionMatched, false);

// Picking correct spot -> exact=true
const pickRight = SceneSearch.inspectSpot(wrongRes.session, 'sand-left');
const okRes = SceneSearch.submitHeld(pickRight.session, q20, quests);
assert.equal(okRes.ok, true);

// 3. Assessment extracts action searchWords (ball + run + dog)
const obs = {
 skill: 'listen', mode: 'action_search', level: 'independent',
 word: 'run dog', questId: 'voyage-20-beach-actions',
 searchWords: ['ball', 'run', 'dog'], time: '2026-12-25T08:00:00Z'
};
const progress = assessment.summarizeStartersProgress([obs], quests, vocab);
assert.ok(progress.singleListen.includes('ball'));
assert.ok(progress.singleListen.includes('run'));
assert.ok(progress.singleListen.includes('dog'));

// 4. Completing Ch6 marks 6/8 chapters completed on RiverMap
const s20 = engine.newTrip(quests, 'voyage-20-beach-actions');
const ch6Done = {...s20, completedQuests: [...s20.completedQuests, 'voyage-19-beach-parcels', 'voyage-20-beach-actions']};
const mapSummary = riverMap.summarizeChapters(ch6Done, story, quests, engine);
assert.equal(mapSummary.chapters[5].status, 'completed');
assert.equal(mapSummary.completedChapters, 6);

console.log('PASS: Ch6 Sunny Beach (voyage-19-beach-parcels + voyage-20-beach-actions) chain, action contrasts, evaluation, and 6/8 chapters complete');
