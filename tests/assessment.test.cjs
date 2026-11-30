'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const GameState = require('../src/state.js');
const Assessment = require('../src/assessment.js');

const ROOT = path.resolve(__dirname, '..');
const questsData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/quests.json'), 'utf8'));
const startersVocab = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/starters-vocab.json'), 'utf8'));

// 1. Independent color draws produce all 4 combinations.
const combos = new Set();
const origRandom = Math.random;
try {
 for(const a of [0.1, 0.9]){
  for(const b of [0.1, 0.9]){
   const seq = [a, b, 0.3];
   Math.random = () => seq.shift();
   const s = GameState.fresh(questsData);
   combos.add(s.requests.duck + '-' + s.requests.bear);
  }
 }
} finally {
 Math.random = origRandom;
}
assert.equal(combos.size, 4, 'Should support all 4 independent resident color combinations');

// 2. Legacy v1 save migration (rabbit -> duck, scarf -> hat, legacy observations isolated).
const migratedV1 = GameState.migrateSaved({
 version: 1,
 phase: 'under',
 item: 'scarf',
 lit: ['rabbit'],
 requests: {rabbit: 'red', bear: 'blue'},
 scarfPerson: 'rabbit',
 observations: [{skill: 'listen', word: 'red', person: 'rabbit', item: 'lamp', level: 'independent'}]
}, questsData);
assert.equal(migratedV1.version, 3);
assert.equal(migratedV1.phase, 'bridge');
assert.equal(migratedV1.item, 'hat');
assert.deepEqual(migratedV1.lit, ['duck']);
assert.equal(migratedV1.reviewPerson, 'duck');
assert.equal(migratedV1.legacyLamp, true);
assert.equal(migratedV1.legacyReview, true);
assert.equal(migratedV1.legacyObservations.length, 1);
assert.equal(migratedV1.observations.length, 0);

// 3. Listening trial evaluation rules.
assert.equal(Assessment.evaluateListeningTrial({heard: false, color: 'blue', requested: 'blue'}), null);
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue'}, true), null);
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'red', requested: 'blue'}), 'incorrect');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue', answerShown: true}), 'after_hint');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue', repeat: true}), 'after_repeat');
assert.equal(Assessment.evaluateListeningTrial({heard: true, color: 'blue', requested: 'blue'}), 'independent');

// 4. Starters progress summary requires >= 2 distinct contexts for masteredListen and filters out non-Starters words.
const obs = [
 Assessment.createObservation({skill: 'listen', word: 'blue', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'blue', level: 'independent', person: 'bear', item: 'hat', questId: 'voyage-2-hats', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'red', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'speak', word: 'duck', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab}),
 Assessment.createObservation({skill: 'listen', word: 'rabbit', level: 'independent', person: 'duck', item: 'lamp', questId: 'voyage-1-lamps', startersVocab})
];
assert.equal(obs[0].inStarters, true);
assert.equal(obs[4].inStarters, false);

const summary = Assessment.summarizeStartersProgress(obs, questsData, startersVocab);
assert.deepEqual(summary.masteredListen, ['blue']);
assert.deepEqual(summary.singleListen, ['red']);
assert.deepEqual(summary.speakIndependent, ['duck']);
assert.equal(summary.seenCount, 3);
assert.equal(summary.plannedCount, 6);
assert.equal(summary.totalStarters, startersVocab.totalWords);

console.log('PASS: state, legacy migration, listening evaluation, and Starters progress summary');
