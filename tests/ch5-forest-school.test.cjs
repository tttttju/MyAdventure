'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const SceneSearch = require('../src/scene-search.js');
const ChallengeModes = require('../src/challenge-modes.js');
const riverMap = require('../src/river-map.js');

// 1. Story & quest chain connects Ch4 -> Ch5.1 -> Ch5.2
const q16 = quests.quests.find(q => q.id === 'voyage-16-lunch');
const q17 = quests.quests.find(q => q.id === 'voyage-17-school');
const q18 = quests.quests.find(q => q.id === 'voyage-18-cottage-search');
assert.equal(q16.nextQuest, 'voyage-17-school');
assert.equal(q17.nextQuest, 'voyage-18-cottage-search');
assert.equal(q17.mode, 'combo_delivery');
assert.equal(q18.mode, 'preposition_search');
assert.equal(q18.stamp, 'Forest School');

const ch5 = story.chapters.find(c => c.id === 'ch5-forest-school');
assert.equal(ch5.episodes[0].status, 'playable');
assert.equal(ch5.episodes[0].questId, 'voyage-17-school');
assert.equal(ch5.episodes[1].status, 'playable');
assert.equal(ch5.episodes[1].questId, 'voyage-18-cottage-search');

for(const w of ['book', 'ruler', 'clock', 'radio', 'flower']){
 assert.ok(quests.items[w], 'item defined: ' + w);
 assert.equal(quests.items[w].inStarters, true);
 assert.ok(Object.hasOwn(vocab.words, w), 'Starters vocab includes ' + w);
}

// 2. Every round in voyage-18-cottage-search has item & preposition contrasts
for(let i = 0; i < q18.rounds.length; i++){
 const sess = SceneSearch.createSession(q18, i);
 assert.equal(sess.hasContrasts, true, 'cottage round ' + i + ' has contrasts');
}

// 3. GameState.newTrip / startDelivery / migrateSaved support preposition_search
const s18 = engine.newTrip(quests, 'voyage-18-cottage-search');
assert.equal(s18.questId, 'voyage-18-cottage-search');
assert.equal(s18.phase, 'search');
assert.equal(s18.searchRound, 0);
const restored = engine.migrateSaved(JSON.parse(JSON.stringify({...s18, searchRound: 2})), quests);
assert.equal(restored.searchRound, 2);
assert.equal(ChallengeModes.resolve(q18).tally(q18, restored), '2 / 3 found');

// 4. Assessment extracts searchWords (item + preposition + landmark)
const obs = {
 skill: 'listen', mode: 'preposition_search', level: 'independent',
 word: 'under table', questId: 'voyage-18-cottage-search',
 searchWords: ['clock', 'under', 'table'], time: '2026-12-25T07:00:00Z'
};
const progress = assessment.summarizeStartersProgress([obs], quests, vocab);
assert.ok(progress.singleListen.includes('clock'));
assert.ok(progress.singleListen.includes('under'));
assert.ok(progress.singleListen.includes('table'));

// 5. Completing voyage-17-school & voyage-18-cottage-search marks Chapter 5 completed on RiverMap
const ch5Done = {...s18, completedQuests: [...s18.completedQuests, 'voyage-17-school', 'voyage-18-cottage-search']};
const mapSummary = riverMap.summarizeChapters(ch5Done, story, quests, engine);
assert.equal(mapSummary.chapters[4].status, 'completed');
assert.equal(mapSummary.chapters[4].doneCount, 2);
assert.equal(mapSummary.completedChapters, 5);

console.log('PASS: Ch5 Forest School (voyage-17-school + voyage-18-cottage-search) chain, contrasts, state/restore, preposition assessment, and 5/8 chapters complete');
