'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const quests = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const vocabPlan = require('../data/vocab-plan.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const vocabCoverage = require('../scripts/check-vocab-coverage.cjs');
const engine = require('../src/state.js');
const assessment = require('../src/assessment.js');
const SceneSearch = require('../src/scene-search.js');
const WordWarmup = require('../src/word-warmup.js');
const riverMap = require('../src/river-map.js');

const root = path.resolve(__dirname, '..');
const voiceMap = new Map(voiceManifest.lines.map(l => [l.key, l]));
const pendingVoiceKeys = new Set(voiceManifest.lines.filter(l => l.pending).map(l => l.key));

// 1. All 45 Ch10 Starters words are live in vocab-coverage gate (145 -> 190 / 482)
const covReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
assert.equal(covReport.ok, true, 'vocab-coverage gate passes');
assert.ok(covReport.liveTotal >= 190, 'Live Starters coverage reaches >= 190/482: ' + covReport.liveTotal);
assert.equal(covReport.byChapter.Ch10.live, covReport.byChapter.Ch10.planned, '100% of Ch10 planned words (45/45) are live');
assert.equal(covReport.byChapter.Ch10.live, 45);
assert.ok(covReport.liveWords.includes('television/tv') && covReport.liveWords.includes('tv/television'), 'television/tv and tv/television alias both live');

// 2. All 4 Ch10 voyages linked cleanly, 12 rounds + 4 variants pass ZERO-LEAK auditSceneQuest
const ch10Ids = [
 'voyage-29-living-kitchen',
 'voyage-30-bedroom-garden',
 'voyage-31-tidy-states',
 'voyage-32-cozy-night'
];
assert.equal(quests.quests.find(q => q.id === 'voyage-28-dinner-feast').nextQuest, ch10Ids[0]);

for(const qid of ch10Ids){
 const q = quests.quests.find(x => x.id === qid);
 assert.ok(q && q.season === 2 && q.mode === 'preposition_search', 'Ch10 quest ready: ' + qid);
 const audit = SceneSearch.auditSceneQuest(q, quests, {voiceManifestMap: voiceMap, pendingVoiceKeys});
 assert.equal(audit.valid, true, qid + ' passes SceneSearch anti-leak & clue-text audit: ' + JSON.stringify(audit.roundResults.concat(audit.variantResults)));
 assert.equal(audit.roundResults.length, 3);
 assert.ok(audit.variantResults.length >= 1);
 for(const r of [...audit.roundResults, ...audit.variantResults]){
  assert.equal(r.hasContrasts, true, qid + '/' + r.roundId + ' has full 2x2 contrast');
  assert.equal(r.hasRepeatedFeatureLeak, false, qid + '/' + r.roundId + ' has 0% repeated-feature leak');
 }
}

// 3. All 8 room backdrops render valid SVG & all 20 home placeholder WebPs exist on disk
for(const roomId of ['living_room', 'kitchen', 'bedroom', 'bathroom', 'dining_room', 'garden', 'hall', 'cottage_night']){
 const svg = SceneSearch.roomBackdropSvg(roomId);
 assert.ok(svg && svg.includes('<svg') && svg.includes('room-bg-' + roomId), 'Room SVG rendered: ' + roomId);
}
const homeIds = ['sofa','armchair','bed','chair','bookcase','cupboard','bath','rug','mat','door','window','wall','floor','mirror','painting','phone','watch','tv','cat','pet'];
for(const id of homeIds){
 const meta = quests.items[id];
 assert.ok(meta && meta.inStarters, 'Home item registered: ' + id);
 assert.ok(fs.existsSync(path.join(root, meta.art)), 'Placeholder home sprite exists: ' + meta.art);
}

// 4. New prepositions (behind / between / in front of) & item_state contrast attribution
const q29 = quests.quests.find(q => q.id === 'voyage-29-living-kitchen');
const s29r0 = SceneSearch.createSession(q29, 0);
assert.equal(SceneSearch.formatClueEn(s29r0.target, q29, quests), 'Find the cat behind the sofa!');
const s29r1 = SceneSearch.createSession(q29, 1);
assert.equal(SceneSearch.formatClueEn(s29r1.target, q29, quests), 'Find the phone in front of the cupboard!');
const s29r2 = SceneSearch.createSession(q29, 2);
assert.equal(SceneSearch.formatClueEn(s29r2.target, q29, quests), 'Find the television between the sofa and armchair!');

const q31 = quests.quests.find(q => q.id === 'voyage-31-tidy-states');
const s31r0 = SceneSearch.createSession(q31, 0);
assert.equal(SceneSearch.formatClueEn(s31r0.target, q31, quests), 'Find the clean mirror in the bathroom!');
// Wrong state (dirty mirror) gives state-specific attribution!
const wrongState = SceneSearch.submitHeld(SceneSearch.inspectSpot({...s31r0, heard: true, audioStatus: 'completed'}, 'slot-tr').session, q31, quests);
assert.equal(wrongState.ok, false);
assert.equal(wrongState.evaluation.errorType, 'state');
assert.ok(wrongState.zhFeedback.includes('状态'));
// Warmup cards populate states for item_state quest
const warmupCards = WordWarmup.cardsForQuest(q31, quests);
assert.ok(warmupCards.some(c => c.word === 'clean') && warmupCards.some(c => c.word === 'dirty'));

// 5. Assessment extracts item_state words (clean, mirror, open, window, sleep, cat)
const rightState = SceneSearch.submitHeld(SceneSearch.inspectSpot({...s31r0, heard: true, audioStatus: 'completed'}, 'slot-tl').session, q31, quests);
assert.equal(rightState.ok, true);
const obsClean = assessment.evaluateSearchTrial({
 ...rightState.evaluation,
 questId: 'voyage-31-tidy-states',
 challengeId: 'ch10-clean-mirror'
}, null);
const prog = assessment.summarizeStartersProgress([obsClean], quests, vocab);
assert.ok(prog.singleListen.includes('mirror') && prog.singleListen.includes('clean'), 'Assessment tracks mirror & clean');

// 6. Completing Ch10 lights up 2/8 chapters on Season 2 Map
const ch10Done = {...engine.fresh(quests), questId: 'voyage-32-cozy-night', season2Unlocked: true, completedQuests: quests.quests.map(q => q.id)};
const mapS2 = riverMap.summarizeChapters(ch10Done, story, quests, engine, {season: 2, vocabPlan});
assert.equal(mapS2.chapters[1].id, 'ch10-cottage-tidy');
assert.equal(mapS2.chapters[1].status, 'completed');
assert.equal(mapS2.chapters[1].doneCount, 4);
assert.ok(mapS2.completedChapters >= 2);

console.log(
 `PASS: P23 Ch10 Riverside Cottage Tidy-Up — 4 voyages (12 rounds + 4 variants, 0% leak), 8 room backdrops, 20 home sprites, behind/between/in front of & item states, and ${covReport.liveTotal}/482 (${covReport.livePercent}%) live Starters coverage`
);
