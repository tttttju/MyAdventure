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

// 1. Vocab coverage gate: Ch14 brings 19 L1 + 4 L2 = 23 words live (325 -> 348 / 482; truck & store await recorded US voice)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 348, 'Live Starters coverage reaches >= 348/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch14.live, 23, 'Ch14 has 23/25 live (19 L1 + 4 L2; truck/store wait for recorded US voice)');
assert.equal(covReport.liveWords.includes('lorry'), true);
assert.equal(covReport.liveWords.includes('shop'), true);
assert.equal(covReport.liveWords.includes('truck'), false, 'Dual-accent US variant truck stays honest until non-pending US voice lands');
assert.equal(covReport.liveWords.includes('store'), false, 'Dual-accent US variant store stays honest until non-pending US voice lands');

// 2. Real UK/US dual-accent mapping works dynamically via GameState.cargoName
assert.equal(engine.cargoName(quests, 'blue', 'lorry', 'en-GB'), 'blue lorry');
assert.equal(engine.cargoName(quests, 'blue', 'lorry', 'en-US'), 'blue truck');
assert.equal(engine.cargoName(quests, 'red', 'shop', 'en-GB'), 'red shop');
assert.equal(engine.cargoName(quests, 'red', 'shop', 'en-US'), 'red store');

// 3. All 4 Ch14 quests form clean 2x2 anti-leak combo grids & link seamlessly from voyage-44
const ch14Ids = [
 'voyage-45-roads-and-bikes',
 'voyage-46-sky-and-harbour',
 'voyage-47-lorries-and-helipads',
 'voyage-48-harbour-bookshop'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-44-sunny-beach-day').nextQuest, ch14Ids[0]);

for(const qid of ch14Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'combo_delivery', 'Ch14 combo quest exists: ' + qid);
 const reqs = Mailbag.requestableCandidates(q);
 assert.equal(reqs.length, 4);
 for(const target of reqs){
  const grid = Mailbag.choices(q, target, engine.shuffle, engine.drawFrom, {person: q.residents[0]});
  assert.equal(Mailbag.isCompleteFourGrid(grid), true, qid + '/' + target.id + ' complete 2x2 grid');
 }
}

// 4. All 12 transit items & 20 placeholder WebP sprites exist on disk
const transitItems = ['car', 'bike', 'motorbike', 'plane', 'helicopter', 'ship', 'boat', 'lorry', 'bookshop', 'shop', 'street', 'tree'];
for(const id of transitItems){
 const it = quests.items[id];
 assert.ok(it && it.inStarters, 'Transit item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, it.art)), 'Transit sprite exists: ' + it.art);
}
for(const qid of ch14Ids){
 const q = quests.quests.find(x => x.id === qid);
 for(const c of q.candidates){
  assert.ok(fs.existsSync(path.join(root, c.art)), 'Candidate sprite exists: ' + c.art);
 }
}

// 5. Assessment tracks lorry, helicopter & bookshop cleanly
const q47 = quests.quests.find(q => q.id === 'voyage-47-lorries-and-helipads');
const targetLorry = q47.candidates.find(c => c.id === 'blue-lorry');
const obsLorry = assessment.evaluateComboTrial({
 questId: 'voyage-47-lorries-and-helipads',
 challengeId: 'donkey-blue-lorry',
 person: 'donkey',
 target: targetLorry,
 selected: targetLorry,
 candidates: q47.candidates,
 heard: true
}, null);
const prog = assessment.summarizeStartersProgress([obsLorry], quests, vocab);
assert.ok(prog.singleListen.includes('lorry'), 'Assessment tracks lorry');
assert.ok(prog.singleListen.includes('blue'), 'Assessment tracks blue');

// 6. Completing Ch14 lights up all 6 Season 2 chapters so far (Ch9-Ch14) on Season 2 Map
const ch14Done = {...engine.fresh(quests), questId: 'voyage-48-harbour-bookshop', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch14Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[5].id, 'ch14-transit-hub');
assert.equal(mapS2.chapters[5].status, 'completed');
assert.equal(mapS2.chapters[5].doneCount, 4);
assert.ok(mapS2.completedChapters >= 6);

console.log(
 `PASS: P34 Ch14 Island Transit Hub — 4 combo voyages (0% leak), 20 transit sprites, UK/US lorry/truck & shop/store switching, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
