'use strict';
const assert = require('node:assert/strict');
const {
 fresh, scaffoldConfig, operationStreaks, scaffoldStatus, cargoName
} = require('../src/state.js');
const data = require('../data/quests.json');

// P2 thresholds and stage mapping come from data/quests.json.
const config = scaffoldConfig(data);
assert.equal(config.fadeAfter, 2);
assert.deepEqual(config.operations.load, ['mail', 'load']);
assert.deepEqual(config.operations.route, ['route']);
assert.equal(config.labels.load, '开信装货');
assert.equal(config.labels.route, '选路表达');

const listen = (level, questId = 'voyage-1-lamps') => ({skill:'listen', level, questId, word:'red'});
const speak = (level, questId = 'voyage-1-lamps') => ({skill:'speak', level, questId, word:'duck'});

// Consecutive independent completions are counted per operation; errors reset only that operation.
const state = fresh(data);
state.observations = [
 listen('independent'), listen('independent'),
 speak('independent'), speak('independent')
];
assert.deepEqual(operationStreaks(state, data), {load:2, route:2});
state.observations.push(listen('incorrect'));
assert.deepEqual(operationStreaks(state, data), {load:0, route:2});
state.observations.push(speak('after_hint'));
assert.deepEqual(operationStreaks(state, data), {load:0, route:0});
state.observations = [
 listen('independent'), listen('independent'), listen('paired_practice'),
 speak('independent'), speak('independent'), speak('paired_practice')
];
assert.deepEqual(operationStreaks(state, data), {load:2, route:2}, 'Paired practice does not count or break a streak');
state.observations.push(listen('independent', 'voyage-3-frog-bag'));
assert.equal(operationStreaks(state, data).load, 2, 'Reed Cove handoff evidence belongs to its own phase, not load');

// Fade after N independent operations on a later quest whose question types are already seen.
const stateForQuest = (id, completed = []) => {
 const quest = data.quests.find(q => q.id === id);
 return {...fresh(data), questId:id, item:quest.item, phase:'mail', completedQuests:completed};
};
const typesSeen = ['voyage-1-lamps','voyage-2-hats','voyage-3-frog-bag','voyage-4-bird-invitation','voyage-5-jackets','voyage-6-costumes'];
const later = stateForQuest('voyage-7-dance-shoes', [...typesSeen, 'voyage-7-dance-shoes']);
later.observations = [listen('independent'), listen('independent'), speak('independent'), speak('independent')];
later.dailyReview = null;
let status = scaffoldStatus(later, data, 'mail');
assert.equal(status.zero, true);
assert.equal(status.operation, 'load');
assert.equal(status.streak, 2);
assert.equal(status.threshold, 2);
assert.equal(status.forced, false);
assert.equal(status.active, false);
assert.equal(status.faded, true, 'Mail fades with the load operation after two independent listens');
assert.equal(scaffoldStatus(later, data, 'load').faded, true);
assert.equal(scaffoldStatus(later, data, 'route').faded, true);
assert.equal(scaffoldStatus(later, data, 'bridge').faded, false, 'Unmeasured phases keep their scaffold');
assert.equal(scaffoldStatus(later, data, 'route').operation, 'route');

// One non-independent trial resets the fade.
const reset = {...later, observations:[...later.observations, listen('after_repeat')]};
assert.equal(scaffoldStatus(reset, data, 'load').faded, false);
assert.equal(scaffoldStatus(reset, data, 'load').streak, 0);
assert.equal(scaffoldStatus(reset, data, 'route').faded, true, 'Load errors do not reset route progress');

// The threshold is data-driven; changing fadeAfter to 3 keeps a 2-streak active.
const slower = {...data, ui:{...data.ui, scaffold:{...data.ui.scaffold, fadeAfter:3}}};
assert.equal(scaffoldConfig(slower).fadeAfter, 3);
assert.equal(scaffoldStatus(later, slower, 'load').faded, false);
const three = {...later, observations:[...later.observations, listen('independent')]};
assert.equal(scaffoldStatus(three, slower, 'load').faded, true);

// English-first level never shows zero-level scaffolds or the tap-to-show subtitle.
const basic = {...later, englishLevel:'basic'};
status = scaffoldStatus(basic, data, 'mail');
assert.equal(status.zero, false);
assert.equal(status.active, false);
assert.equal(status.faded, false);
assert.equal(status.operation, null);

// Review questions automatically restore the scaffold even after fading.
const singleReview = stateForQuest('voyage-2-hats');
singleReview.observations = [listen('independent'), listen('independent'), speak('independent'), speak('independent')];
status = scaffoldStatus(singleReview, data, 'mail');
assert.equal(status.reason, 'review');
assert.equal(status.forced, true);
assert.equal(status.active, true);
assert.equal(status.faded, false);
const daily = {...later, dailyReview:{date:'2026-12-20', runId:1, questId:later.questId, focusWords:[], challenge:false, returnQuest:'voyage-7-dance-shoes'}};
assert.equal(scaffoldStatus(daily, data, 'route').reason, 'review');
assert.equal(scaffoldStatus(daily, data, 'route').active, true);

// The first appearance of a new question type restores the scaffold until that trip is completed.
const firstCombo = stateForQuest('voyage-5-jackets', ['voyage-1-lamps','voyage-2-hats','voyage-3-frog-bag','voyage-4-bird-invitation']);
firstCombo.observations = [...later.observations];
status = scaffoldStatus(firstCombo, data, 'load');
assert.equal(status.reason, 'new_type');
assert.equal(status.forced, true);
assert.equal(status.active, true);
const comboDone = {...firstCombo, completedQuests:[...firstCombo.completedQuests, 'voyage-5-jackets']};
assert.equal(scaffoldStatus(comboDone, data, 'load').active, false, 'Once the type trip is completed, fading resumes');
const firstTwoItems = stateForQuest('voyage-6-costumes', [...comboDone.completedQuests]);
firstTwoItems.observations = [...later.observations];
assert.equal(scaffoldStatus(firstTwoItems, data, 'mail').reason, 'new_type', 'targetItems is a new question type');
const laterSameType = stateForQuest('voyage-7-dance-shoes', [...firstTwoItems.completedQuests, 'voyage-6-costumes']);
laterSameType.observations = [...later.observations];
assert.equal(scaffoldStatus(laterSameType, data, 'mail').forced, false, 'Repeated question structure fades again');
const sealed = stateForQuest('voyage-11-docks', data.quests.filter(q => Number(q.id.match(/^voyage-(\d+)/)?.[1] || 0) < 11).map(q => q.id));
sealed.observations = [...later.observations];
assert.equal(scaffoldStatus(sealed, data, 'mail').reason, 'new_type', 'Sealed letters are a new question type');

// Counting parcels are a new question type; their names take a plural after a count above one.
const counted = {...data, colors:{...data.colors, one:{id:'one', name:'One', count:1}, two:{id:'two', name:'Two', count:2}},
 items:{...data.items, apple:{id:'apple', name:'apple', plural:'apples'}}};
const countedQuests = {...counted, quests:counted.quests.map(q => q.id === 'voyage-10-docks' ? {...q, quantity:true} : q)};
const beforeCount = data.quests.filter(q => Number(q.id.match(/^voyage-(\d+)/)?.[1] || 0) < 10).map(q => q.id);
const quantityTrip = {...stateForQuest('voyage-10-docks', beforeCount), observations:[...later.observations]};
assert.equal(scaffoldStatus(quantityTrip, countedQuests, 'load').reason, 'new_type', 'A counting trip restores the scaffold');
const countedDone = {...quantityTrip, completedQuests:data.quests.filter(q => Number(q.id.match(/^voyage-(\d+)/)?.[1] || 0) < 12).map(q => q.id)};
assert.equal(scaffoldStatus({...countedDone, questId:'voyage-12-docks'}, countedQuests, 'load').reason, null, 'The next trip of the same type fades again');
assert.equal(cargoName(counted, 'one', 'apple'), 'one apple');
assert.equal(cargoName(counted, 'two', 'apple'), 'two apples');
assert.equal(cargoName(data, 'yellow', 'jacket'), 'yellow jacket');
assert.equal(cargoName(data, 'big', 'bag'), 'big bag');

console.log('PASS: scaffold fade streaks, data threshold, tap-to-show state and review/new-type restoration');