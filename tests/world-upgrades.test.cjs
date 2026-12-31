'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const riverMap = require('../src/river-map.js');
const wordbook = require('../src/wordbook.js');

const voiceKeys = voiceManifest.lines.filter(l => !l.pending).map(l => l.key);
const voiceKeySet = new Set(voiceKeys);

// 1. Quest chain covers all playable quests continuously from voyage-1-lamps through Season 1 & Season 2.
const chain = engine.questChain(quests);
assert.equal(chain.length, quests.quests.length);
assert.equal(chain[0].id, 'voyage-1-lamps');
assert.ok(chain.some(q => q.id === 'voyage-24-festival-finale'), 'Chain includes Season 1 finale');
assert.equal(chain.at(-1).id, 'voyage-56-starlight-carnival');

// 2. Fresh state only unlocks voyage-1-lamps; later quests remain locked.
const fresh = engine.fresh(quests);
assert.equal(engine.frontierQuestId(fresh, quests), 'voyage-1-lamps');
assert.equal(engine.isQuestUnlocked(fresh, quests, 'voyage-1-lamps'), true);
assert.equal(engine.isQuestUnlocked(fresh, quests, 'voyage-14-fruit'), false);
assert.equal(engine.jumpToQuest(fresh, quests, 'voyage-14-fruit'), null);

// 3. Frontier & free revisit preserve all progress and set revisitReturnQuest cleanly.
const ch4 = engine.newTrip(quests, 'voyage-14-fruit');
assert.equal(engine.frontierQuestId(ch4, quests), 'voyage-14-fruit');
assert.equal(engine.isQuestUnlocked(ch4, quests, 'voyage-1-lamps'), true);
assert.equal(engine.isQuestUnlocked(ch4, quests, 'voyage-3-frog-bag'), true);
assert.equal(engine.isQuestUnlocked(ch4, quests, 'voyage-6-costumes'), true);
assert.equal(engine.isQuestUnlocked(ch4, quests, 'voyage-15-fruit'), false);

const revisitLamps = engine.jumpToQuest(ch4, quests, 'voyage-1-lamps');
assert.equal(revisitLamps.questId, 'voyage-1-lamps');
assert.equal(revisitLamps.revisitReturnQuest, 'voyage-14-fruit');
assert.ok(revisitLamps.bagRun && revisitLamps.bagRun.questId === 'voyage-1-lamps');
assert.deepEqual(revisitLamps.completedQuests, ch4.completedQuests, 'Revisit preserves completedQuests');
assert.deepEqual(revisitLamps.lit, ch4.lit, 'Revisit preserves lit houses');

const revisitCove = engine.jumpToQuest(ch4, quests, 'voyage-3-frog-bag');
assert.equal(revisitCove.questId, 'voyage-3-frog-bag');
assert.equal(revisitCove.phase, 'intro');
assert.ok(revisitCove.cove && revisitCove.cove.target);

const backHome = engine.jumpToQuest(revisitLamps, quests, 'voyage-14-fruit');
assert.equal(backHome.questId, 'voyage-14-fruit');
assert.equal(backHome.revisitReturnQuest, null, 'Returning to frontier clears revisitReturnQuest');

// 4. RiverMapView summarizes all 8 chapters (4 playable + 4 planned) accurately.
const summary = riverMap.summarizeChapters(ch4, story, quests, engine);
assert.equal(summary.chapters.length, 8);
assert.equal(summary.totalPlayable, 24);
assert.equal(summary.chapters[0].status, 'completed');
assert.equal(summary.chapters[3].status, 'active');
assert.equal(summary.chapters[4].status, 'locked');
assert.equal(summary.chapters[5].status, 'locked');
assert.equal(summary.chapters[6].status, 'locked');
assert.equal(summary.chapters[7].status, 'locked');
assert.equal(summary.chapters[3].totalCount, 3, 'Ch4 includes voyage-14-fruit, voyage-15-fruit and voyage-16-lunch');
assert.equal(summary.chapters[4].totalCount, 2, 'Ch5 includes voyage-17-school and voyage-18-cottage-search');
assert.equal(summary.chapters[5].totalCount, 2, 'Ch6 includes voyage-19-beach-parcels and voyage-20-beach-actions');
assert.equal(summary.chapters[6].totalCount, 2, 'Ch7 includes voyage-21-town-vehicles and voyage-22-street-errands');
assert.equal(summary.chapters[7].totalCount, 2, 'Ch8 includes voyage-23-birthday-gifts and voyage-24-festival-finale');

// 5. Wordbook catalog covers all active Starters words and resolves ONLY real verified voice keys.
ch4.observations.push(
 {skill: 'listen', word: 'red', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps'},
 {skill: 'listen', word: 'red', level: 'independent', person: 'bear', item: 'hat', questId: 'voyage-2-hats'},
 {skill: 'speak', word: 'monkey', level: 'independent', person: 'monkey', item: 'apple', questId: 'voyage-14-fruit'}
);
ch4.memories.push({type: 'delivery', person: 'monkey', item: 'apple', color: 'two', questId: 'voyage-14-fruit'});
const catalog = wordbook.buildCatalog(ch4, quests, vocab, assessment, voiceKeys);
assert.ok(catalog.activeTotal >= 45, 'Active Starters wordbook has 45+ cards');
assert.equal(catalog.themeSummaries.length, 9, 'All 9 Cambridge Starters themes represented');
const redCard = catalog.cards.find(c => c.word === 'red');
const monkeyCard = catalog.cards.find(c => c.word === 'monkey');
const appleCard = catalog.cards.find(c => c.word === 'apple');
assert.equal(redCard.tier, 'mastered');
assert.equal(monkeyCard.tier, 'learned');
assert.equal(appleCard.collected, true);
assert.ok(catalog.cards.filter(c => c.voice).length >= 49, 'At least 49 active wordbook cards have recorded voice keys');
for(const card of catalog.cards){
 if(!card.voice) continue;
 assert.ok(voiceKeySet.has(card.voice), 'Voice key exists in manifest without 404: ' + card.word + ' -> ' + card.voice);
}

console.log('PASS: questChain, free revisit, 8-chapter river map summary, and verified sound wordbook');
