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
const Mailbag = require('../src/mailbag.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');

// 1. Vocab coverage gate: Ch11 brings all 19 L1 + 8 L2 = 27 words live (190 -> 217 / 482, gray awaits recorded en-US audio)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 217, 'Live Starters coverage reaches >= 217/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch11.live, 27, 'Ch11 has 27/28 live (19 L1 + 8 L2; gray waits for recorded US voice)');
assert.equal(covReport.liveWords.includes('grey'), true);
assert.equal(covReport.liveWords.includes('gray'), false, 'Dual-accent US variant gray stays honest until non-pending US voice lands');

// 2. Dual-accent UK/US lexical mapping works dynamically via GameState.cargoName
assert.equal(engine.cargoName(quests, 'grey', 't-shirt', 'en-GB'), 'grey t-shirt');
assert.equal(engine.cargoName(quests, 'grey', 't-shirt', 'en-US'), 'gray t-shirt');
assert.equal(engine.cargoName(quests, 'grey', 'baseball-cap', 'en-GB'), 'grey baseball cap');
assert.equal(engine.cargoName(quests, 'grey', 'baseball-cap', 'en-US'), 'gray baseball cap');

// 3. All 4 Ch11 quests form clean 2x2 anti-leak combo grids & link seamlessly from voyage-32
const ch11Ids = [
 'voyage-33-zoo-tshirts',
 'voyage-34-reef-jeans',
 'voyage-35-boots-caps',
 'voyage-36-sea-handbags'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-32-cozy-night').nextQuest, ch11Ids[0]);

for(const qid of ch11Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'combo_delivery', 'Ch11 combo quest exists: ' + qid);
 const reqs = Mailbag.requestableCandidates(q);
 assert.equal(reqs.length, 4);
 for(const target of reqs){
  const grid = Mailbag.choices(q, target, engine.shuffle, engine.drawFrom, {person: q.residents[0]});
  assert.equal(Mailbag.isCompleteFourGrid(grid), true, qid + '/' + target.id + ' complete 2x2 grid');
 }
}

// 4. All 7 zoo residents, 7 clothes items & 22 placeholder WebP sprites exist on disk
const zooIds = ['zebra', 'polar-bear', 'donkey', 'lizard', 'spider', 'bee', 'jellyfish'];
const clothesIds = ['t-shirt', 'trousers', 'jeans', 'shorts', 'boots', 'baseball-cap', 'handbag'];
for(const id of zooIds){
 const r = quests.residents[id];
 assert.ok(r && r.inStarters, 'Zoo resident registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, r.art)), 'Zoo sprite exists: ' + r.art);
}
for(const id of clothesIds){
 const it = quests.items[id];
 assert.ok(it && it.inStarters, 'Clothes item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, it.art)), 'Clothes base sprite exists: ' + it.art);
}
for(const qid of ch11Ids){
 const q = quests.quests.find(x => x.id === qid);
 for(const c of q.candidates){
  assert.ok(fs.existsSync(path.join(root, c.art)), 'Candidate sprite exists: ' + c.art);
 }
}

// 5. Assessment tracks grey, t-shirt, baseball cap & polar bear cleanly
const q35 = quests.quests.find(x => x.id === 'voyage-35-boots-caps');
const targetCap = q35.candidates.find(c => c.id === 'grey-baseball-cap');
const obsCap = assessment.evaluateComboTrial({
 questId: 'voyage-35-boots-caps',
 challengeId: 'polar-bear-grey-baseball-cap',
 person: 'polar-bear',
 target: targetCap,
 selected: targetCap,
 candidates: q35.candidates,
 heard: true
}, null);
const prog = assessment.summarizeStartersProgress([obsCap], quests, vocab);
assert.ok(prog.singleListen.includes('grey'), 'Assessment tracks grey');
assert.ok(prog.singleListen.includes('baseball cap'), 'Assessment tracks baseball cap');

// 6. Completing Ch11 lights up all 3 Phase 2 chapters (Ch9-Ch11) on Season 2 Map
const ch11Done = {...engine.fresh(quests), questId: 'voyage-36-sea-handbags', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch11Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[2].id, 'ch11-zoo-wardrobe');
assert.equal(mapS2.chapters[2].status, 'completed');
assert.equal(mapS2.chapters[2].doneCount, 4);
assert.ok(mapS2.completedChapters >= 3);

console.log(
 `PASS: P24 Ch11 Archipelago Zoo & Wardrobe — 4 combo voyages (0% leak), 7 zoo animals, 7 clothes items, grey/gray UK/US switching, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
