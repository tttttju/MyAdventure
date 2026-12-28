'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ChallengeModes = require('../src/challenge-modes.js');
const PhraseAudio = require('../src/phrase-audio.js');
const AdaptivePost = require('../src/adaptive-post.js');
const GameState = require('../src/state.js');
const {compileBlueprint, buildModifierPhrase} = require('../scripts/compile-episode.cjs');
const questData = require('../data/quests.json');
const voiceManifest = require('../scripts/voice-manifest.json');

const voiceKeys = new Set(voiceManifest.lines.filter(l => !l.pending).map(l => l.key));

// 1. ChallengeModes pluggable registry
{
 const modes = ChallengeModes.list();
 for(const m of ['all_residents', 'review_single', 'reed_cove', 'fixed_parcel', 'combo_delivery', 'adaptive_mix', 'multi_basket', 'preposition_search']){
  assert.ok(modes.includes(m), 'mode registered: ' + m);
 }
 const comboMode = ChallengeModes.resolve({mode: 'combo_delivery'});
 assert.equal(comboMode.isComboLike, true);
 const adaptiveMode = ChallengeModes.resolve({mode: 'adaptive_mix'});
 assert.equal(adaptiveMode.isComboLike, true);
 assert.equal(adaptiveMode.isDynamic, true);

 // Custom plugin registration
 ChallengeModes.register('custom_test_mode', {
  isComboLike: false,
  tally: () => '1 / 1 custom'
 });
 assert.equal(ChallengeModes.resolve({mode: 'custom_test_mode'}).tally(), '1 / 1 custom');
}

// 2. Episode Compiler v2: quantity/dimension modifiers, multi_basket & preposition_search blueprints
{
 // Quantity + measure word & plural
 const qPhrase = buildModifierPhrase(
  {id: 'two', name: 'Two', zhName: '两个', quantity: true, count: 2},
  {id: 'banana', name: 'banana', plural: 'bananas', zhName: '香蕉', measure: '根'}
 );
 assert.equal(qPhrase.en, 'Two bananas, please.');
 assert.equal(qPhrase.zh, '信里要两根香蕉。');

 // Dimension modifier (no 色)
 const dPhrase = buildModifierPhrase(
  {id: 'big', name: 'Big', zhName: '大', dimension: true},
  {id: 'bag', name: 'bag', zhName: '包'}
 );
 assert.equal(dPhrase.en, 'A big bag, please.');
 assert.equal(dPhrase.zh, '信里要大的包。');

 // Ch4.2 multi_basket blueprint compiles with atomic voice lines (no combinatorial explosion)
 const lunchBp = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/episodes/ch4-ep2-lunch-blueprint.json'), 'utf8'));
 const lunchCompiled = compileBlueprint(lunchBp);
 assert.equal(lunchCompiled.quest.mode, 'multi_basket');
 assert.equal(lunchCompiled.quest.region, 'upriver');
 assert.equal(lunchCompiled.quest.rounds.length, 3);
 assert.ok(lunchCompiled.voiceLines.some(l => l.key === 'atom-two-cake' && l.text === 'Two cakes.'));
 assert.deepEqual(lunchCompiled.quest.rounds[1].atomicVoices, ['atom-two-cake', 'atom-one-juice']);

 // Ch5.2 preposition_search blueprint compiles and guards Starters vocab
 const cottageBp = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/episodes/ch5-ep2-cottage-blueprint.json'), 'utf8'));
 const cottageCompiled = compileBlueprint(cottageBp);
 assert.equal(cottageCompiled.quest.mode, 'preposition_search');
 assert.equal(cottageCompiled.quest.rounds.length, 3);
 assert.ok(cottageCompiled.voiceLines.some(l => l.text === 'Find the clock under the table!'));

 assert.throws(
  () => compileBlueprint({...cottageBp, prepositions: ['behind_moon']}),
  /Non-Starters vocabulary/,
  'Compiler v2 rejects non-Starters prepositions'
 );
}

// 3. PhraseAudio silence trimming & verified key planning
{
 const plan = PhraseAudio.planPhrase(['monkey-two-apple', {pauseMs: 120}, 'monkey-one-banana', 'nonexistent-key'], {voiceKeys});
 assert.deepEqual(plan.validKeys, ['monkey-two-apple', 'monkey-one-banana']);
 assert.deepEqual(plan.missingKeys, ['nonexistent-key']);

 // Silence trimming trims leading & trailing zeros while keeping natural pad
 const samples = new Float32Array(1000);
 for(let i = 300; i < 600; i++) samples[i] = 0.4;
 const bounds = PhraseAudio.trimSilenceBounds(samples, 1000, 0.05, 10);
 assert.equal(bounds.start, 290, 'keeps 10ms leading pad');
 assert.equal(bounds.end, 610, 'keeps 10ms trailing pad');
}

// 4. AdaptivePost 2.0: cross-chapter weak-word ranking, mixed express building, and save restore
{
 const seed = GameState.fresh(questData);
 assert.equal(AdaptivePost.buildMixedExpress(seed, questData), null, 'Requires >= 2 completed combo quests');

 const state = {
  ...seed,
  questId: 'voyage-14-fruit',
  completedQuests: ['voyage-6-costumes', 'voyage-9-docks', 'voyage-14-fruit'],
  observations: [
   {skill: 'listen', word: 'pink dress', level: 'incorrect', person: 'bird', questId: 'voyage-6-costumes', target: {color: 'pink', item: 'dress'}, selected: {color: 'purple', item: 'dress'}, time: '2026-12-01T10:00:00Z'},
   {skill: 'listen', word: 'two apple', level: 'incorrect', person: 'monkey', questId: 'voyage-14-fruit', target: {color: 'two', item: 'apple'}, selected: {color: 'one', item: 'apple'}, time: '2026-12-02T10:00:00Z'}
  ]
 };
 const diag = {weakWords: ['pink', 'two', 'apple']};
 const ranked = AdaptivePost.rankWordPriorities(state, questData, diag, '2026-12-24');
 assert.ok(ranked.length >= 3);
 assert.equal(ranked[0].word, 'pink', 'Top weak word ranks first');

 const built = AdaptivePost.buildMixedExpress(state, questData, {diag, today: '2026-12-24'});
 assert.ok(built, 'Builds cross-chapter express route');
 assert.equal(built.adaptiveQuest.mode, 'adaptive_mix');
 assert.ok(built.sourceQuests.length >= 2, 'Mixes stops from >= 2 completed quests');
 assert.equal(new Set(built.adaptiveQuest.residents).size, built.adaptiveQuest.residents.length, 'Distinct residents per stop');

 // Every voice key referenced in the dynamic quest must exist in manifest (zero 404)
 for(const person of built.adaptiveQuest.residents){
  const req = built.requests[person];
  assert.ok(voiceKeys.has(built.adaptiveQuest.voices.messages[person][req]), 'valid message voice for ' + person);
  assert.ok(voiceKeys.has(built.adaptiveQuest.voices.answers[req]), 'valid answer voice for ' + req);
  assert.ok(voiceKeys.has(built.adaptiveQuest.voices.thanks[person]), 'valid thanks voice for ' + person);
  assert.equal(built.comboChoices[person].length, 4, 'Each stop keeps complete 2x2 four-choice grid');
 }

 // Starting express saves adaptiveQuest so reload restores cleanly
 const started = AdaptivePost.startAdaptiveExpress(state, questData, {diag, today: '2026-12-24'});
 assert.equal(started.questId, 'adaptive-express');
 assert.equal(started.dailyReview.adaptive, true);
 assert.equal(started.dailyReview.returnQuest, 'voyage-14-fruit');
 const restored = GameState.migrateSaved(JSON.parse(JSON.stringify(started)), questData);
 assert.equal(GameState.activeQuest(restored, questData).id, 'adaptive-express', 'Reload restores active adaptiveQuest');
}

console.log('PASS: phase3 ChallengeModes plugin registry, Compiler v2 (Ch4.2/Ch5.2), PhraseAudio silence-trimming planner, and AdaptivePost 2.0 cross-chapter express');
