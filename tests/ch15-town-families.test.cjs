'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const vocabPlan = require('../data/vocab-plan.json');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');
const WhoWhoseMail = require('../src/who-whose-mail.js');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');

// 1. Vocab coverage gate: Ch15 brings all 89/89 words live (348 -> 437 / 482) & hits 100% L1 (344/344)!
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 437, 'Live Starters coverage reaches >= 437/482: ' + covReport.liveTotal);
assert.equal(covReport.byTier.L1.live, covReport.byTier.L1.planned, 'All 344/344 L1 words are now 100% live!');
assert.equal(covReport.byChapter.Ch15.live, 89, 'Ch15 has all 89/89 words live (61 L1 + 23 L2 + 5 L3)');

// All 19 official Starters names & 5 L3 family/body aliases are live
for(const w of ['alex', 'alice', 'ann/anna', 'ben', 'bill', 'dan', 'eva', 'grace', 'hugo', 'jill', 'kim', 'lucy', 'mark', 'matt', 'nick', 'pat', 'sam', 'sue', 'tom', 'father', 'mother', 'grandfather', 'grandmother', 'foot/feet']){
 assert.ok(covReport.liveWords.includes(w), 'Ch15 word live: ' + w);
}

// 2. All 4 Ch15 voyages link from voyage-48 & pass strict WhoWhoseMail 0-leak audit
const ch15Ids = [
 'voyage-49-family-tree',
 'voyage-50-nineteen-pals',
 'voyage-51-lost-and-found',
 'voyage-52-faces-and-smiles'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-48-harbour-bookshop').nextQuest, ch15Ids[0]);

for(const qid of ch15Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'who_whose_mail', 'Ch15 who_whose_mail quest exists: ' + qid);
 const audit = WhoWhoseMail.auditMailQuest(q);
 assert.equal(audit.ok, true, 'Ch15 quest passes 0-leak audit: ' + qid + ' (' + audit.errors.join(', ') + ')');
 assert.equal(audit.totalCount, 4, qid + ' has 4 rounds');
}

// 3. All 18 family & body sprites exist on disk
const famItems = ['family', 'mum', 'dad', 'grandma', 'grandpa', 'sister', 'brother', 'baby', 'friend', 'birthday', 'head', 'face', 'nose', 'mouth', 'arm', 'hand', 'leg', 'foot'];
for(const id of famItems){
 const it = quests.items[id];
 assert.ok(it && it.inStarters, 'Ch15 item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, it.art)), 'Ch15 sprite exists: ' + it.art);
}

// 4. Assessment tracks pronouns & moods cleanly from Ch15
const q51 = quests.quests.find(q => q.id === 'voyage-51-lost-and-found');
let s = WhoWhoseMail.createSession(q51, 2); // hers
s = {...s, heard: true, plays: 1, audioStatus: 'completed'};
const res = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s, 'mb-v51-hers'));
assert.equal(res.ok, true);
assert.equal(res.evaluation.level, 'independent');
const obs = assessment.evaluateWhoWhoseTrial({
 ...res.evaluation,
 questId: 'voyage-51-lost-and-found',
 challengeId: 'v51-r3-his-hers-its',
 trialId: 'trial-v51-r3'
}, null);
const prog = assessment.summarizeStartersProgress([obs], quests, vocab);
assert.ok(prog.singleListen.includes('hers'), 'Assessment tracks hers');
assert.ok(prog.singleListen.includes('whose'), 'Assessment tracks whose');

// 5. Completing Ch15 lights up Ch15 on Season 2 Map
const ch15Done = {...engine.fresh(quests), questId: 'voyage-52-faces-and-smiles', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch15Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[6].id, 'ch15-town-families');
assert.equal(mapS2.chapters[6].status, 'completed');
assert.equal(mapS2.chapters[6].doneCount, 4);
assert.ok(mapS2.completedChapters >= 7);

console.log(
 `PASS: P42 Ch15 Town Families & 19 Pen Pals — 4 who_whose_mail voyages (16 rounds, 0% leak), 18 sprites, 100% L1 (344/344), and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
