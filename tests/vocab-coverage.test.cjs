'use strict';
const assert = require('node:assert/strict');
const {evaluateCoverage, loadDefaultInputs} = require('../scripts/check-vocab-coverage.cjs');
const Assessment = require('../src/assessment.js');

// 1. Real repository 482/482 gate must pass cleanly with zero orphans and honest live stats
const inputs = loadDefaultInputs();
const report = evaluateCoverage(inputs);
assert.equal(report.ok, true, 'Real vocab-plan must pass gate: ' + report.errors.join('; '));
assert.equal(report.totalStarters, 482);
assert.equal(report.plannedTotal, 482);
assert.equal(report.byTier.L1.planned + report.byTier.L2.planned + report.byTier.L3.planned, 482);
assert.ok(report.byTier.L1.live >= 87, 'Season 1 L1 active words (85 + table/box) must be live');
assert.ok(report.searchLandmarks.includes('table') && report.searchLandmarks.includes('box'));
assert.ok(report.liveWords.includes('mouse') && report.liveWords.includes('mouse/mice'), 'mouse and alias mouse/mice both live');
assert.equal(report.liveWords.includes('store'), false, 'US dual-accent variant store must NOT falsely count live before voiced');

// 2. Missing Starters word fails the gate
{
 const brokenPlan = JSON.parse(JSON.stringify(inputs.plan));
 delete brokenPlan.words.zebra;
 const r = evaluateCoverage({...inputs, plan: brokenPlan});
 assert.equal(r.ok, false);
 assert.ok(r.errors.some(e => e.includes('missing Starters word: zebra')));
}

// 3. Invalid chapter / season mismatch fails the gate
{
 const brokenPlan = JSON.parse(JSON.stringify(inputs.plan));
 brokenPlan.words.zebra.season = 1;
 brokenPlan.words.zebra.chapter = 11;
 const r = evaluateCoverage({...inputs, plan: brokenPlan});
 assert.equal(r.ok, false);
 assert.ok(r.errors.some(e => e.includes('season 1 chapter > 8')));
}

// 4. Dual-accent L3 alias counts live ONLY when secondary form is voiced in non-pending English lines
{
 const voicesWithStore = JSON.parse(JSON.stringify(inputs.voices));
 voicesWithStore.lines.push({key: 'test-store', text: 'Go to the store in the morning.'});
 const r = evaluateCoverage({...inputs, voices: voicesWithStore});
 assert.equal(r.ok, true);
 assert.ok(r.liveWords.includes('store'), 'store becomes live once explicitly voiced alongside live canonical shop');
}

// 5. Assessment slash/possessive alias resolution
{
 const obsMice = Assessment.createObservation({
  skill: 'listen', word: 'mice', level: 'independent', person: 'mouse', item: 'bag',
  questId: 'voyage-11-docks', startersVocab: inputs.vocab
 });
 assert.equal(obsMice.inStarters, true, 'mice resolves to mouse/mice');

 const obsChildren = Assessment.createObservation({
  skill: 'listen', word: 'children', level: 'independent', person: 'duck', item: 'bag',
  questId: 'voyage-1-lamps', startersVocab: inputs.vocab
 });
 assert.equal(obsChildren.inStarters, true, 'children resolves to child/children');

 const obsMy = Assessment.createObservation({
  skill: 'listen', word: 'my', level: 'independent', person: 'duck', item: 'bag',
  questId: 'voyage-1-lamps', startersVocab: inputs.vocab
 });
 assert.equal(obsMy.inStarters, true, 'my resolves to my poss');

 const obsTv = Assessment.createObservation({
  skill: 'listen', word: 'tv', level: 'independent', person: 'duck', item: 'bag',
  questId: 'voyage-1-lamps', startersVocab: inputs.vocab
 });
 assert.equal(obsTv.inStarters, true, 'tv resolves to television/tv');
}

console.log('PASS: vocab-coverage 482/482 3-tier gate, dual-accent honesty, and Starters alias resolution');
