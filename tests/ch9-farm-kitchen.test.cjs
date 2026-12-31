'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const vocabPlan = require('../data/vocab-plan.json');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const BasketBuilder = require('../src/basket-builder.js');
const WordWarmup = require('../src/word-warmup.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');

// 1. All 43 Ch9 Starters words are live in vocab-coverage gate (102 -> 145 / 482)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 145, 'Live Starters coverage reaches >= 145/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch9.live, covReport.byChapter.Ch9.planned, '100% of Ch9 planned words (43/43) are live');
assert.equal(covReport.byChapter.Ch9.live, 43);

// 2. Story & quest chain: Ch9 has 4 playable voyages linked seamlessly from voyage-24 -> voyage-25..28
const ch9 = story.chapters.find(c => c.id === 'ch9-farm-kitchen');
assert.ok(ch9 && ch9.season === 2);
for(const ep of ch9.episodes){
 assert.equal(ep.status, 'playable', 'Ch9 episode playable: ' + ep.id);
 assert.equal(ep.segments.length, 2, 'Ch9 episode has 2 playable segments: ' + ep.id);
}
const q24 = quests.quests.find(q => q.id === 'voyage-24-festival-finale');
const q25 = quests.quests.find(q => q.id === 'voyage-25-tropical-fruit');
const q26 = quests.quests.find(q => q.id === 'voyage-26-farm-veggies');
const q27 = quests.quests.find(q => q.id === 'voyage-27-breakfast-lunch');
const q28 = quests.quests.find(q => q.id === 'voyage-28-dinner-feast');
assert.equal(q24.nextQuest, 'voyage-25-tropical-fruit');
assert.equal(q25.nextQuest, 'voyage-26-farm-veggies');
assert.equal(q26.nextQuest, 'voyage-27-breakfast-lunch');
assert.equal(q27.nextQuest, 'voyage-28-dinner-feast');
for(const q of [q25, q26, q27, q28]){
 assert.equal(q.season, 2);
 assert.equal(q.mode, 'multi_basket');
 assert.equal(q.rounds.length, 3);
 // Warmup cards populate dynamically for Season 2 food items
 const cards = WordWarmup.cardsForQuest(q, quests);
 assert.ok(cards.length >= 4, 'WordWarmup extracts food cards for ' + q.id + ': ' + cards.length);
}

// 3. All 27 new food placeholder WebP sprites exist on disk
const ch9FoodIds = [
 'grape', 'mango', 'coconut', 'pineapple', 'watermelon', 'kiwi', 'lemon', 'lime',
 'carrot', 'tomato', 'pea', 'potato', 'bean', 'onion',
 'egg', 'water', 'burger', 'chips', 'lemonade', 'sausage', 'pie',
 'fish', 'rice', 'meat', 'meatballs', 'chocolate', 'ice-cream'
];
for(const id of ch9FoodIds){
 const meta = quests.items[id];
 assert.ok(meta && meta.inStarters, 'Food item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, meta.art)), 'Placeholder WebP exists on disk: ' + meta.art);
}
assert.ok(quests.colors.four?.inStarters && quests.colors.five?.inStarters, 'four & five registered in colors');

// 4. BasketBuilder dynamic capacity (5/6/7) + quantifier (some = 1..2, a lot of = 4..5) + meal phrasing
const sheepRound = q26.rounds.find(r => r.resident === 'sheep');
assert.equal(BasketBuilder.orderCapacity(sheepRound.order, sheepRound), 7, 'a lot of (5) + some (2) needs 7 basket slots');
const tooFewBeans = BasketBuilder.evaluateBasket(['bean', 'bean', 'onion'], sheepRound.order, quests);
assert.equal(tooFewBeans.exact, false, '2 beans is too few for a lot of beans');
assert.equal(tooFewBeans.errorKind, 'wrong_quantity');
const tooManyOnions = BasketBuilder.evaluateBasket(['bean', 'bean', 'bean', 'bean', 'onion', 'onion', 'onion'], sheepRound.order, quests);
assert.equal(tooManyOnions.exact, false, '3 onions is too many for some onions');
const exactQuant = BasketBuilder.evaluateBasket(['bean', 'bean', 'bean', 'bean', 'onion', 'onion'], sheepRound.order, quests);
assert.equal(exactQuant.exact, true, '4 beans + 2 onions satisfies a lot of beans + some onions');
const altExactQuant = BasketBuilder.evaluateBasket(['bean', 'bean', 'bean', 'bean', 'bean', 'onion'], sheepRound.order, quests);
assert.equal(altExactQuant.exact, true, '5 beans + 1 onion also satisfies a lot of beans + some onions');

const duckRound = q27.rounds.find(r => r.resident === 'duck');
assert.equal(
 BasketBuilder.formatNaturalOrderEn(duckRound.order, quests, duckRound),
 'For breakfast, two eggs and one glass of water, please.'
);
assert.equal(BasketBuilder.mealInfo('dinner').zh, '晚餐');

// 5. Assessment extracts new food words (including ice-cream -> ice cream), four/five, and some/a lot of
const obsSheep = assessment.evaluateBasketTrial({
 person: 'sheep',
 questId: 'voyage-26-farm-veggies',
 challengeId: sheepRound.id,
 order: sheepRound.order,
 orderText: 'a lot of beans and some onions',
 basket: ['bean', 'bean', 'bean', 'bean', 'onion'],
 exact: true,
 heard: true
});
const goatRound = q28.rounds.find(r => r.resident === 'goat');
const obsGoat = assessment.evaluateBasketTrial({
 person: 'goat',
 questId: 'voyage-28-dinner-feast',
 challengeId: goatRound.id,
 meal: 'dinner',
 order: goatRound.order,
 orderText: 'one chocolate and one ice cream',
 basket: ['chocolate', 'ice-cream'],
 exact: true,
 heard: true
});
const prog = assessment.summarizeStartersProgress([obsSheep, obsGoat], quests, vocab);
for(const w of ['bean', 'onion', 'a lot of', 'some', 'chocolate', 'ice cream']){
 assert.ok(prog.singleListen.includes(w), 'Starters progress tracks Ch9 word: ' + w);
}

// 6. Completing voyage-25..28 marks Ch9 completed in Season 2 RiverMap summary (without affecting Season 1 8/8!)
const ch9Done = {...engine.fresh(quests), questId: 'voyage-28-dinner-feast', season2Unlocked: true, completedQuests: [...quests.quests.map(q => q.id)]};
const mapS2 = riverMap.summarizeChapters(ch9Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[0].id, 'ch9-farm-kitchen');
assert.equal(mapS2.chapters[0].status, 'completed');
assert.equal(mapS2.chapters[0].doneCount, 4);
assert.equal(mapS2.completedChapters, 1);

console.log(
 `PASS: P22 Ch9 Starlight Farm Kitchen — 4 voyages, 27 placeholder foods, four/five & some/a lot of quantifiers, 3 meals, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
