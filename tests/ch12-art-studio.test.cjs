'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const vocabPlan = require('../data/vocab-plan.json');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');
const NearFarDesk = require('../src/near-far-desk.js');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');

// 1. Vocab coverage gate: Ch12 brings 64/65 words live (217 -> 281 / 482, eraser awaits recorded en-US audio)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 281, 'Live Starters coverage reaches >= 281/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch12.live, 64, 'Ch12 has 64/65 live (36 L1 + 28 L2; eraser waits for recorded US voice)');
assert.equal(covReport.liveWords.includes('rubber'), true);
assert.equal(covReport.liveWords.includes('eraser'), false, 'Dual-accent US variant eraser stays honest until non-pending US voice lands');

// 2. All 4 Ch12 quests link cleanly from voyage-36 & pass strict NearFarDesk anti-leak audit
const ch12Ids = [
 'voyage-37-studio-desk',
 'voyage-38-classroom-tech',
 'voyage-39-stamp-sketchbook',
 'voyage-40-count-spell-class'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-36-sea-handbags').nextQuest, ch12Ids[0]);

for(const qid of ch12Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'near_far_desk', 'Ch12 near_far_desk quest exists: ' + qid);
 const audit = NearFarDesk.auditDeskQuest(q, quests);
 assert.equal(audit.ok, true, 'Ch12 quest passes anti-leak audit: ' + qid + ' (' + audit.errors.join(', ') + ')');
 assert.equal(audit.totalCount, 4, qid + ' has 4 rounds');
}

// 3. Real UK/US dual-accent contrast: rubber <-> eraser, colour <-> color
const q37 = quests.quests.find(q => q.id === 'voyage-37-studio-desk');
const rRubber = q37.rounds.find(r => r.id === 'v37-r2-that-rubber');
assert.equal(NearFarDesk.formatPromptEn(rRubber, quests, 'en-GB'), 'Pick up that rubber there!');
assert.equal(NearFarDesk.formatPromptEn(rRubber, quests, 'en-US'), 'Pick up that eraser there!');

const q39 = quests.quests.find(q => q.id === 'voyage-39-stamp-sketchbook');
const rCrossRubber = q39.rounds.find(r => r.id === 'v39-r2-cross-rubber');
assert.equal(NearFarDesk.formatPromptEn(rCrossRubber, quests, 'en-GB'), 'Try the cross stamp! Cross the rubber!');
assert.equal(NearFarDesk.formatPromptEn(rCrossRubber, quests, 'en-US'), 'Try the cross stamp! Cross the eraser!');
const rColour = q39.rounds.find(r => r.id === 'v39-r4-colour-drawing');
assert.equal(NearFarDesk.formatPromptEn(rColour, quests, 'en-US'), 'Make it bright! Color the drawing green!');

// 4. All 20 school items & placeholder WebP sprites exist on disk
const schoolItems = [
 'pen', 'pencil', 'crayon', 'rubber', 'desk', 'board', 'classroom', 'teacher', 'classmate',
 'computer', 'keyboard', 'tablet', 'paper', 'page', 'picture', 'poster', 'drawing', 'story',
 'alphabet', 'school'
];
for(const id of schoolItems){
 const it = quests.items[id];
 assert.ok(it && it.inStarters, 'School item registered in quests.json: ' + id);
 assert.ok(fs.existsSync(path.join(root, it.art)), 'School sprite exists: ' + it.art);
}
assert.equal(quests.items.rubber.usName, 'Eraser');

// 5. Assessment tracks demonstratives & classroom instructions from Ch12 cleanly
let s = NearFarDesk.createSession(q37, 1, null, {questData: quests});
s = {...s, heard: true, plays: 1, audioStatus: 'completed'};
const res = NearFarDesk.submitSession(NearFarDesk.selectSpot(s, 'far-single-rubber'), q37, quests, 'en-GB');
assert.equal(res.ok, true);
assert.equal(res.evaluation.level, 'independent');
const obs = assessment.evaluateDeskTrial({
 ...res.evaluation,
 questId: 'voyage-37-studio-desk',
 challengeId: 'v37-r2-that-rubber',
 trialId: 'trial-v37-r2'
}, null);
const prog = assessment.summarizeStartersProgress([obs], quests, vocab);
assert.ok(prog.singleListen.includes('that'), 'Assessment tracks demonstrative "that"');
assert.ok(prog.singleListen.includes('there'), 'Assessment tracks zone "there"');

// 6. Completing Ch12 lights up Ch12 on Season 2 Map
const ch12Done = {...engine.fresh(quests), questId: 'voyage-40-count-spell-class', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch12Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[3].id, 'ch12-art-studio');
assert.equal(mapS2.chapters[3].status, 'completed');
assert.equal(mapS2.chapters[3].doneCount, 4);
assert.ok(mapS2.completedChapters >= 4);

console.log(
 `PASS: P32 Ch12 Forest School Art Studio — 4 near_far_desk voyages (16 rounds, 0% leak), 20 school sprites, UK/US rubber/eraser switching, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
