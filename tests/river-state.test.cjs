'use strict';
const assert = require('node:assert/strict');
const {fresh, activeQuest, migrateSaved, newTrip, startDelivery} = require('../src/state.js');
const quests = require('../data/quests.json');
const fixtures = require('./fixtures/river-saves.json');
const resume = save => migrateSaved(save, quests);
assert.equal(fresh(quests).questId, 'voyage-1-lamps');
assert.equal(resume(fixtures.v1).reviewPerson, 'duck');
assert.equal(resume(fixtures.v1).legacyObservations.length, 1);
const second = resume(fixtures.v2);
assert.equal(second.questId, 'voyage-2-hats');
assert.deepEqual(second.memories[0], {type:'delivery', person:'duck', item:'lamp'});
assert.equal(second.commitments['lamp-duck'].color, 'red');
assert.equal(resume(fixtures.v3).strapSeen, false);
assert.equal(resume(fixtures.v3).postDay, '2020-01-01');
// The scaffold level defaults to zero for new trips and English-first for old saves.
assert.equal(fresh(quests).englishLevel, 'zero');
assert.equal(newTrip(quests, 'reed-cove').englishLevel, 'zero');
assert.equal(newTrip(quests, 'reed-cove', 'basic').englishLevel, 'basic');
assert.equal(newTrip(quests, 'reed-cove', 'unknown').englishLevel, 'zero');
assert.equal(resume(fresh(quests)).englishLevel, 'zero');
assert.equal(resume({...fresh(quests), englishLevel: undefined}).englishLevel, 'basic');
for(const fixture of [fixtures.v1, fixtures.v2, fixtures.v3, fixtures.hatMidway]){
 assert.equal(resume(fixture).englishLevel, 'basic');
}
const hat = resume(fixtures.hatMidway);
assert.equal(hat.phase, 'load');
assert.equal(hat.cargo, 'blue');
assert.deepEqual(hat.memories, fixtures.hatMidway.memories);
assert.deepEqual(hat.commitments, {'lamp-duck': {...fixtures.hatMidway.commitments['lamp-duck'], legacyEvidence: true}});

const shared = {...quests, quests:[{...quests.quests[1], id:'another-hat'}, ...quests.quests]};
for(const questId of ['voyage-2-hats','another-hat']){
 const save = migrateSaved({...hat, questId}, shared);
 assert.equal(activeQuest(save, shared).id, questId);
}
assert.equal(migrateSaved({...hat, questId:undefined}, shared).questId, 'voyage-2-hats');
console.log('PASS: v1/v2/v3, hat in progress, legacy journal and first choice, IDs with shared items');

const comboQuest = {candidates: ['yellow','green'].flatMap(color =>
 ['jacket','bag'].map(item => ({id:color + '-' + item, color, item})))};
for(const target of comboQuest.candidates){
 const choices = require('../src/state.js').buildComboChoices(comboQuest, target);
 assert.equal(choices.length, 4);
 assert(choices.includes(target));
 assert(choices.some(c => c.item !== target.item && c.color === target.color));
 assert(choices.some(c => c.item === target.item && c.color !== target.color));
}
assert.deepEqual(fresh(quests).unlockedResidents, ['duck','bear']);
assert.deepEqual(fresh(quests).completedQuests, []);
assert.deepEqual(fresh(quests).comboChoices, {});
assert.equal(resume(fixtures.v3).birdInvited, false);
assert.deepEqual(fresh({...quests, quests:[...quests.quests].reverse()}).unlockedResidents, ['duck','bear']);

const parcel = quests.quests.find(q => q.mode === 'fixed_parcel');
const jackets = quests.quests.find(q => q.mode === 'combo_delivery');
const sent = startDelivery(fresh(quests),parcel);
assert.equal(sent.phase,'bridge');
assert.equal(sent.englishLevel,'zero');
assert.equal(sent.cargo,parcel.item);
assert(sent.unlockedResidents.includes('bird'));
assert.deepEqual(sent.observations,[]);
const pairs = new Set();
const random = Math.random;
try {
 for(let bird=0; bird<4; bird++) for(let frog=0; frog<4; frog++){
  // Each target is followed by distractor sampling and the layout shuffle.
  const sequence = [(bird+.5)/4,.3,.3,.3,.3,(frog+.5)/4,.7,.7,.7,.7];
  Math.random = () => sequence.shift() ?? .5;
  const run = startDelivery(sent,jackets);
  pairs.add(run.requests.bird + '/' + run.requests.frog);
  assert.deepEqual(resume(JSON.parse(JSON.stringify(run))).comboChoices,run.comboChoices);
  for(const person of jackets.residents){
   assert.equal(run.comboChoices[person].length,4);
   assert(run.comboChoices[person].some(c=>c.id === run.requests[person]));
  }
 }
} finally { Math.random = random; }
assert.equal(pairs.size,16);
