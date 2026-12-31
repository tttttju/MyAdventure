'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const Mailbag = require('../src/mailbag.js');
const GameState = require('../src/state.js');
const Assessment = require('../src/assessment.js');
const AdaptivePost = require('../src/adaptive-post.js');

const shuffle = GameState.shuffle;
const draw = GameState.drawFrom;

function repeatedFeatureIntersection(choices){
 const colorFreq = {};
 const itemFreq = {};
 for(const c of choices){
  colorFreq[c.color] = (colorFreq[c.color] || 0) + 1;
  itemFreq[c.item] = (itemFreq[c.item] || 0) + 1;
 }
 const maxC = Math.max(...Object.values(colorFreq));
 const maxI = Math.max(...Object.values(itemFreq));
 return choices.filter(c => colorFreq[c.color] === maxC && itemFreq[c.item] === maxI);
}

// ==========================================================================
// B01 + Checkpoint B1: Exhaustive audit of all 15 combo_delivery quests + Reed Cove
// ==========================================================================
const comboQuests = quests.quests.filter(q => q.mode === 'combo_delivery');
assert.ok(comboQuests.length >= 15, 'All 15+ combo_delivery quests enumerated: ' + comboQuests.length);
const coveQuest = quests.quests.find(q => q.mode === 'reed_cove');
assert.ok(coveQuest, 'Reed Cove quest present');

let auditedTargets = 0;
let leakyByRepeatedFeature = 0;

for(const q of [...comboQuests, coveQuest]){
 const reqList = Mailbag.requestableCandidates(q);
 assert.equal(reqList.length, 4, q.id + ' has 4 requestable targets forming a 2x2 grid');

 // Specifically verify Quests 6-8 exclude distractor-only colors!
 if(['voyage-6-costumes', 'voyage-7-dance-shoes', 'voyage-8-festival-finale'].includes(q.id)){
  for(const c of reqList){
   assert.ok(q.colors.includes(c.color), q.id + ' requestable target uses requestable color: ' + c.id);
  }
 }

 for(const target of reqList){
  auditedTargets++;
  const person = q.residents?.[0] || null;
  const grid = Mailbag.choices(q, target, shuffle, draw, {person});
  assert.equal(Mailbag.isCompleteFourGrid(grid), true, q.id + '/' + target.id + ' forms complete 2x2 grid');
  assert.equal(Mailbag.isTestableCombo(grid, q, person), true, q.id + '/' + target.id + ' all 4 cells are requestable');
  assert.ok(grid.some(c => c.id === target.id), 'grid contains target');

  // Silent anti-leak check: repeated-feature intersection MUST include all 4 choices (cannot uniquely pick target!)
  const winners = repeatedFeatureIntersection(grid);
  if(winners.length === 1) leakyByRepeatedFeature++;
  assert.equal(winners.length, 4, q.id + '/' + target.id + ' has zero repeated-feature leak');

  // Single-variable pair mode (vary color vs vary item)
  const pairColor = Mailbag.choices(q, target, shuffle, draw, {mode: 'pair', vary: 'color', person});
  assert.equal(Mailbag.isSingleVariablePair(pairColor, 'color'), true, q.id + '/' + target.id + ' single-variable color pair');
  assert.ok(pairColor.some(c => c.id === target.id));

  const pairItem = Mailbag.choices(q, target, shuffle, draw, {mode: 'pair', vary: 'item', person});
  assert.equal(Mailbag.isSingleVariablePair(pairItem, 'item'), true, q.id + '/' + target.id + ' single-variable item pair');
  assert.ok(pairItem.some(c => c.id === target.id));
 }
}

assert.ok(auditedTargets >= 64, 'Audited all combo targets + 4 Reed Cove targets: ' + auditedTargets);
assert.equal(leakyByRepeatedFeature, 0, 'Zero combo targets solvable by repeated-feature intersection!');

// Verify target position randomization visits all 4 slots (never pinned to slot 0)
{
 const q5 = comboQuests.find(q => q.id === 'voyage-5-jackets');
 const target = q5.candidates[0];
 const positions = new Set();
 for(let i = 0; i < 60; i++){
  const g = Mailbag.choices(q5, target, shuffle, draw);
  positions.add(g.findIndex(c => c.id === target.id));
 }
 assert.equal(positions.size, 4, 'Target appears across all 4 positions when shuffled');
}

// ==========================================================================
// B02: Mainline, Reed Cove, Daily Post, Adaptive Express 2.0, incomplete quest & legacy 3-choice save
// ==========================================================================
{
 // 1. Reed Cove newCove produces complete 4-item grid
 const cove = GameState.newCove(coveQuest, {x: 11, facing: 1, route: null, heldId: null, discovered: []}, 'red');
 assert.equal(Mailbag.isCompleteFourGrid(cove.candidates), true, 'Reed Cove deals complete 2x2 grid');

 // 2. Daily Post (normal + challenge mode + weak words) produces complete requestable 2x2 grids
 const st = GameState.fresh(quests, 'zero');
 st.completedQuests = ['voyage-6-costumes', 'voyage-7-dance-shoes', 'voyage-14-fruit'];
 const daily = GameState.startDailyReview(st, quests, ['pink']);
 const dailyQ = GameState.activeQuest(daily, quests);
 for(const p of dailyQ.residents){
  assert.equal(Mailbag.isTestableCombo(daily.comboChoices[p], dailyQ, p), true, 'Daily Post grid is complete & requestable for ' + p);
 }

 // 3. Adaptive Express 2.0 produces complete 2x2 requestable grids and randomized positions
 const express = AdaptivePost.startAdaptiveExpress(st, quests, {
  diag: {weakWords: ['pink', 'two']},
  today: '2026-12-28'
 });
 assert.ok(express, 'Adaptive Express 2.0 starts');
 for(const p of express.adaptiveQuest.residents){
  const g = express.comboChoices[p];
  assert.equal(Mailbag.isCompleteFourGrid(g), true, 'Adaptive Express stop ' + p + ' is complete 2x2 grid');
  assert.equal(repeatedFeatureIntersection(g).length, 4, 'Adaptive Express stop ' + p + ' has zero repeated-feature leak');
 }

 // 4. Legacy 3-choice save: preserves current choices on restore, downgrades to practice in Assessment!
 const q5 = comboQuests.find(q => q.id === 'voyage-5-jackets');
 const legacy3 = [
  {id: 'yellow-jacket', color: 'yellow', item: 'jacket'},
  {id: 'green-jacket', color: 'green', item: 'jacket'},
  {id: 'yellow-bag', color: 'yellow', item: 'bag'}
 ];
 const oldMidGame = {
  ...GameState.newTrip(quests, 'voyage-5-jackets'),
  phase: 'load',
  sender: 'bird',
  requests: {bird: 'yellow-jacket', frog: 'green-bag'},
  comboChoices: {bird: legacy3, frog: legacy3}
 };
 const restored = GameState.migrateSaved(JSON.parse(JSON.stringify(oldMidGame)), quests);
 assert.equal(restored.comboChoices.bird.length, 3, 'Old 3-choice save keeps in-progress choices intact');
 const evalLegacy3 = Assessment.evaluateComboTrial({
  questId: 'voyage-5-jackets', challengeId: 'bird', trialId: 'legacy3-bird', person: 'bird',
  target: legacy3[0], selected: legacy3[0], candidates: legacy3,
  heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(evalLegacy3.level, 'paired_practice', 'Leaky 3-choice grid downgrades to practice (never independent!)');
 assert.equal(evalLegacy3.practiceReason, 'incomplete_grid');

 // 5. Incomplete custom quest lacking 4th corner falls back without crashing and downgrades to practice
 const incompleteQuest = {
  id: 'custom-incomplete',
  residents: ['bird'],
  candidates: legacy3
 };
 const fallbackChoices = Mailbag.choices(incompleteQuest, legacy3[0], shuffle, draw);
 assert.equal(fallbackChoices.length, 3);
 assert.equal(Mailbag.isTestableCombo(fallbackChoices, incompleteQuest, 'bird'), false);
 const evalFallback = Assessment.evaluateComboTrial({
  questId: 'custom-incomplete', challengeId: 'bird', trialId: 'inc-bird', person: 'bird',
  target: legacy3[0], selected: legacy3[0], candidates: fallbackChoices,
  heard: true, audioStatus: 'completed'
 }, null);
 assert.equal(evalFallback.level, 'paired_practice');
}

// ==========================================================================
// B03: Plural/singular copy consistency on Voyage 14 & 15
// ==========================================================================
{
 assert.equal(GameState.cargoName(quests, 'one', 'apple'), 'one apple');
 assert.equal(GameState.cargoName(quests, 'two', 'apple'), 'two apples');
 assert.equal(GameState.cargoName(quests, 'one', 'banana'), 'one banana');
 assert.equal(GameState.cargoName(quests, 'two', 'banana'), 'two bananas');
 assert.equal(GameState.cargoName(quests, 'two', 'orange'), 'two oranges');
 assert.equal(GameState.cargoName(quests, 'three', 'pear'), 'three pears');
}

console.log('PASS: B01/B02/B03 & Checkpoint B1 — 15 combo quests + Reed Cove (64 targets) 0% repeated-feature leak, 2/4-choice grids, legacy 3-choice downgrade');
