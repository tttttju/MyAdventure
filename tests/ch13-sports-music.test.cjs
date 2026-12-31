'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const vocabPlan = require('../data/vocab-plan.json');
const voices = require('../scripts/voice-manifest.json');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');
const SceneSearch = require('../src/scene-search.js');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');

// 1. Vocab coverage gate: Ch13 brings all 44/44 words live (281 -> 325 / 482)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 325, 'Live Starters coverage reaches >= 325/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch13.live, 44, 'Ch13 has all 44/44 words live (40 L1 + 4 L2)');

// 2. All 4 Ch13 voyages link from voyage-40 & pass SceneSearch 0-leak audit + exact voice text parity
const ch13Ids = [
 'voyage-41-ball-games',
 'voyage-42-skate-hobbies',
 'voyage-43-seaside-concert',
 'voyage-44-sunny-beach-day'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-40-count-spell-class').nextQuest, ch13Ids[0]);

const voiceMap = new Map(voices.lines.map(l => [l.key, l]));
for(const qid of ch13Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'preposition_search' && q.clueKind === 'action', 'Ch13 action quest exists: ' + qid);
 const audit = SceneSearch.auditSceneQuest(q, quests, {voiceManifestMap: voiceMap});
 assert.equal(audit.valid, true, 'Ch13 scene audit passes with 0% leak: ' + qid);
 assert.equal(audit.roundResults.length, 3, qid + ' has 3 mainline rounds');
 assert.equal(audit.variantResults.length, 1, qid + ' has 1 variant round');
 assert.deepEqual(audit.gaps.missingVoices, [], qid + ' has no missing voice entries');
}

// 3. Playground & Music Stage backdrops + all 14 new action verbs registered
assert.ok(SceneSearch.roomBackdropSvg('playground').includes('room-bg-playground'));
assert.ok(SceneSearch.roomBackdropSvg('music_stage').includes('room-bg-music_stage'));
for(const act of ['kick', 'throw', 'catch', 'hit', 'bounce', 'play', 'skateboarding', 'fishing', 'clap', 'wave', 'hold', 'sit', 'stand', 'walk']){
 assert.ok(SceneSearch.ACTIONS[act], 'SceneSearch.ACTIONS includes: ' + act);
}

// 4. All 22 sports/hobbies/music/beach sprites exist on disk
const sportItems = [
 'badminton', 'baseball', 'basketball', 'tennis', 'tennis-racket', 'table-tennis', 'hockey',
 'skateboard', 'board-game', 'doll', 'teddy', 'toy', 'piano', 'music', 'song', 'photo',
 'playground', 'beach', 'sand', 'sea', 'sun', 'fishing'
];
for(const id of sportItems){
 const it = quests.items[id];
 assert.ok(it && it.inStarters, 'Ch13 item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, it.art)), 'Ch13 sprite exists: ' + it.art);
}

// 5. Assessment tracks new action verbs accurately (and keeps shared item exposureOnly)
const q41 = quests.quests.find(q => q.id === 'voyage-41-ball-games');
let s = SceneSearch.createSession(q41, 0);
s = {...s, heard: true, plays: 1, audioStatus: 'completed', audioSource: 'mp3'};
const picked = SceneSearch.inspectSpot(s, 'pg-left-top').session;
const res = SceneSearch.submitHeld(picked, q41, quests);
assert.equal(res.ok, true);
assert.equal(res.evaluation.level, 'independent');
const obs = assessment.evaluateSearchTrial({
 ...res.evaluation,
 questId: 'voyage-41-ball-games',
 challengeId: 'v41-r1-bounce',
 trialId: 'trial-v41-r1'
}, null);
const ev = assessment.analyzeWordEvidence(obs, vocab);
assert.ok(ev.words.some(w => w.word === 'bounce' && w.tested === true && w.correct === true), 'Contrasted action bounce tracked as tested');
assert.ok(ev.words.some(w => w.word === 'basketball' && w.exposureOnly === true), 'Shared item basketball stays exposureOnly');

// 6. Completing Ch13 lights up Ch13 on Season 2 Map
const ch13Done = {...engine.fresh(quests), questId: 'voyage-44-sunny-beach-day', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch13Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[4].id, 'ch13-sports-music');
assert.equal(mapS2.chapters[4].status, 'completed');
assert.equal(mapS2.chapters[4].doneCount, 4);
assert.ok(mapS2.completedChapters >= 5);

console.log(
 `PASS: P33 Ch13 Sunny Sports & Music — 4 action voyages (12 rounds + 4 variants, 0% leak), 22 sprites, 14 new action verbs, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
