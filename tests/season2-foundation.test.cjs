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
const riverMap = require('../src/river-map.js');
const wordbook = require('../src/wordbook.js');

const root = path.resolve(__dirname, '..');
const voiceKeys = voiceManifest.lines.filter(l => !l.pending).map(l => l.key);

// 1. Story Bible & story.json: 2 seasons, 16 chapters, Season 2 Ch9-16 matches vocab-plan 100%
assert.equal(story.version, 2);
assert.equal(story.seasons.length, 2, 'Two seasons defined');
assert.equal(story.chapters.length, 16, '16 chapters total (Ch1-Ch8 Season 1 + Ch9-Ch16 Season 2)');
const s1 = story.chapters.filter(c => c.season === 1);
const s2 = story.chapters.filter(c => c.season === 2);
assert.equal(s1.length, 8);
assert.equal(s2.length, 8);

for(let chNum = 9; chNum <= 16; chNum++){
 const ch = s2.find(c => c.order === chNum);
 assert.ok(ch, 'Season 2 has Ch' + chNum);
 assert.ok(ch.episodes.length >= 2, 'Ch' + chNum + ' has >= 2 episodes');
 const storySet = new Set(ch.episodes.flatMap(e => e.newVocab || []));
 const planSet = new Set(Object.entries(vocabPlan.words).filter(([, v]) => v.chapter === chNum).map(([w]) => w));
 assert.equal(storySet.size, planSet.size, 'Ch' + chNum + ' story newVocab size matches vocab-plan');
 for(const w of planSet){
  assert.ok(storySet.has(w), 'Ch' + chNum + ' story includes planned word: ' + w);
  assert.ok(Object.hasOwn(vocab.words, w), 'Ch' + chNum + ' word is valid Starters word: ' + w);
 }
}

// 2. RiverMapView dual-season summary & verified emblem art assets (zero 404)
assert.equal(riverMap.CHAPTER_ART.length, 16, 'All 16 chapters have verified emblem specs');
for(const spec of riverMap.CHAPTER_ART){
 if(spec.type === 'img'){
  assert.ok(fs.existsSync(path.join(root, spec.src)), 'Chapter emblem exists on disk: ' + spec.src);
 }
}

const fresh = engine.fresh(quests);
const s1Summary = riverMap.summarizeChapters(fresh, story, quests, engine, {vocabPlan});
assert.equal(s1Summary.activeSeason, 1);
assert.equal(s1Summary.seasons.length, 2);
assert.equal(s1Summary.chapters.length, 8, 'Default Season 1 view shows 8 chapters');
assert.equal(s1Summary.allChapters.length, 16, 'allChapters contains all 16 chapters');
assert.equal(s1Summary.season2Unlocked, false);

const s2Summary = riverMap.summarizeChapters(fresh, story, quests, engine, {season: 2, vocabPlan});
assert.equal(s2Summary.activeSeason, 2);
assert.equal(s2Summary.chapters.length, 8, 'Season 2 view shows Ch9-Ch16');
assert.equal(s2Summary.chapters[0].id, 'ch9-farm-kitchen');
assert.equal(s2Summary.chapters[7].id, 'ch16-starlight-carnival');
const totalPlannedFromMap = s1Summary.allChapters.reduce((sum, c) => sum + c.plannedWords.total, 0);
assert.equal(totalPlannedFromMap, 482, 'Chapter planned word counts sum cleanly to 482');

// Season 2 unlock via Ch8 completion OR explicit parent toggle + migration persistence
const ch8Done = {...engine.newTrip(quests, 'voyage-24-festival-finale'), completedQuests: quests.quests.map(q => q.id)};
assert.equal(engine.isSeason2Unlocked(ch8Done, quests), true, 'Season 2 unlocks after Ch8 completion');
const parentUnlocked = {...fresh, season2Unlocked: true};
assert.equal(engine.isSeason2Unlocked(parentUnlocked, quests), true, 'Season 2 unlocks via parent toggle');
const migrated = engine.migrateSaved(parentUnlocked, quests);
assert.equal(migrated.season2Unlocked, true, 'migrateSaved preserves season2Unlocked');

// 3. Wordbook 9-theme 482-word progressive catalog (child progressive vs parent full L1/L2/L3)
const gateReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
const freshCat = wordbook.buildCatalog(fresh, quests, vocab, assessment, voiceKeys, {
 storyData: story,
 vocabPlan: {...vocabPlan, liveWords: gateReport.liveWords}
});
assert.equal(freshCat.allEntries.length, 482, 'Full catalog covers all 482 Starters words');
assert.equal(freshCat.themeSummaries.length, 9, 'All 9 official Cambridge Starters themes present');
assert.equal(freshCat.coverageSummary.totalStarters, 482);
assert.equal(freshCat.coverageSummary.liveInGameCount, gateReport.liveTotal, 'Wordbook live count matches vocab-coverage gate');
const tierSum = freshCat.coverageSummary.byCoverageTier.L1.planned +
 freshCat.coverageSummary.byCoverageTier.L2.planned +
 freshCat.coverageSummary.byCoverageTier.L3.planned;
assert.equal(tierSum, 482, 'L1 + L2 + L3 planned totals 482');
assert.ok(freshCat.cards.length >= 6 && freshCat.cards.length <= 15, 'Fresh child view progressively shows only Ch1 cards, never 482 grey tiles: ' + freshCat.cards.length);
assert.deepEqual(freshCat.unlockedChapters, [1]);

// Verify every single one of the 482 words belongs to at least one of the 9 themes
for(const entry of freshCat.allEntries){
 assert.ok(entry.themes.length >= 1, 'Every Starters word maps to >= 1 of 9 themes: ' + entry.word);
 if(entry.art && !entry.art.isGlyph && entry.art.src){
  assert.ok(fs.existsSync(path.join(root, entry.art.src)), 'Wordbook art exists on disk: ' + entry.word + ' -> ' + entry.art.src);
 }
}

// Progressing from Ch1 -> Ch4 -> Ch8 expands child-facing wordbook progressively
const ch4 = engine.newTrip(quests, 'voyage-14-fruit');
const ch4Cat = wordbook.buildCatalog(ch4, quests, vocab, assessment, voiceKeys, {
 storyData: story,
 vocabPlan: {...vocabPlan, liveWords: gateReport.liveWords}
});
const ch8Cat = wordbook.buildCatalog(ch8Done, quests, vocab, assessment, voiceKeys, {
 storyData: story,
 vocabPlan: {...vocabPlan, liveWords: gateReport.liveWords}
});
const ch8InProgress = engine.newTrip(quests, 'voyage-24-festival-finale');
const ch8InProgressCat = wordbook.buildCatalog(ch8InProgress, quests, vocab, assessment, voiceKeys, {
 storyData: story,
 vocabPlan: {...vocabPlan, liveWords: gateReport.liveWords}
});
assert.ok(ch4Cat.cards.length > freshCat.cards.length, 'Ch4 unlocks more wordbook tiles than Ch1');
assert.ok(ch8InProgressCat.cards.length > ch4Cat.cards.length, 'Ch8 unlocks more wordbook tiles than Ch4');
assert.ok(ch8Cat.cards.length < 482, 'Ch9 child view still hides locked Ch10-Ch16 tiles');
assert.deepEqual(ch8InProgressCat.unlockedChapters, [1, 2, 3, 4, 5, 6, 7, 8]);
assert.ok(ch8Cat.unlockedChapters.includes(9), 'Completing Season 1 unlocks Season 2 Ch9 in progressive Wordbook');

console.log(
 `PASS: Season 2 foundation (P21) — 2 seasons/16 chapters, 482/482 story & wordbook parity, progressive disclosure (${freshCat.cards.length} -> ${ch4Cat.cards.length} -> ${ch8Cat.cards.length} / 482), and L1/L2/L3 parent ledger`
);
