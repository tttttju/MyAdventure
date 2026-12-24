'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const BasketBuilder = require('../src/basket-builder.js');
const EchoSpeak = require('../src/echo-speak.js');
const ChallengeModes = require('../src/challenge-modes.js');
const riverMap = require('../src/river-map.js');

// 1. Story & quest chain links voyage-15-fruit -> voyage-16-lunch cleanly
const q15 = quests.quests.find(q => q.id === 'voyage-15-fruit');
const q16 = quests.quests.find(q => q.id === 'voyage-16-lunch');
assert.ok(q16, 'voyage-16-lunch exists in quests.json');
assert.equal(q15.nextQuest, 'voyage-16-lunch');
assert.equal(q16.mode, 'multi_basket');
assert.equal(q16.stamp, 'Warm Lunch');
assert.deepEqual(q16.residents, ['monkey', 'elephant', 'giraffe']);

const ch4 = story.chapters.find(c => c.id === 'ch4-picnic-baskets');
const ep42 = ch4.episodes.find(e => e.id === 'ep4-2-lunch-boxes');
assert.equal(ep42.status, 'playable');
assert.equal(ep42.questId, 'voyage-16-lunch');

for(const food of ['bread', 'milk', 'cake', 'juice']){
 assert.ok(quests.items[food], 'item defined: ' + food);
 assert.equal(quests.items[food].inStarters, true);
 assert.ok(Object.hasOwn(vocab.words, food), 'Starters vocab contains ' + food);
}

// 2. GameState.newTrip / startDelivery / jumpToQuest & migrateSaved support multi_basket
const state = engine.newTrip(quests, 'voyage-16-lunch');
assert.equal(state.questId, 'voyage-16-lunch');
assert.equal(state.phase, 'mail');
assert.deepEqual(state.basket, []);
assert.equal(state.requests.monkey, 'lunch-monkey');
assert.equal(state.requests.elephant, 'lunch-elephant');
assert.equal(state.requests.giraffe, 'lunch-giraffe');

// Save/restore mid-packing preserves basket contents
const midPack = {...state, phase: 'load', sender: 'elephant', basket: ['bread'], cargo: 'bread'};
const restored = engine.migrateSaved(JSON.parse(JSON.stringify(midPack)), quests);
assert.deepEqual(restored.basket, ['bread']);
assert.equal(restored.questId, 'voyage-16-lunch');

// 3. ChallengeModes & EchoSpeak support multi_basket
const mode = ChallengeModes.resolve(q16);
assert.equal(mode.isMultiBasket, true);
assert.equal(mode.tally(q16, state, {available: () => true}), '0 / 3 baskets');
const prompt = EchoSpeak.buildPrompt({quest: q16, state: midPack, questData: quests});
assert.equal(prompt.phrase, 'One bread and one milk, please.');

// 4. Assessment evaluates multi_basket trial and surfaces new Starters food words
const roundEle = q16.rounds.find(r => r.resident === 'elephant');
const okRes = BasketBuilder.evaluateBasket(['bread', 'milk'], roundEle.order, quests);
assert.equal(okRes.exact, true);
const obs = assessment.evaluateBasketTrial({
 person: 'elephant',
 questId: 'voyage-16-lunch',
 challengeId: roundEle.id,
 order: roundEle.order,
 orderText: 'one bread and one milk',
 exact: okRes.exact,
 heard: true,
 repeat: false,
 answerShown: false,
 playbackFailed: false
});
assert.equal(obs.level, 'independent');
assert.deepEqual(obs.basketItems, ['bread', 'milk']);
const progress = assessment.summarizeStartersProgress([obs], quests, vocab);
assert.ok(progress.singleListen.includes('bread'));
assert.ok(progress.singleListen.includes('milk'));

// 5. Completing voyage-16-lunch marks Chapter 4 completed on RiverMap
const ch4DoneState = {...state, completedQuests: [...state.completedQuests, 'voyage-16-lunch']};
const mapSummary = riverMap.summarizeChapters(ch4DoneState, story, quests, engine);
assert.equal(mapSummary.chapters[3].status, 'completed', 'Chapter 4 is completed once all 3 voyages finish');
assert.equal(mapSummary.chapters[3].doneCount, 3);

console.log('PASS: Ch4.2 Warm Lunch Express data link, multi_basket state/restore, EchoSpeak, Starters assessment, and Ch4 completion');
