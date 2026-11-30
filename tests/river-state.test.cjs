'use strict';
const assert = require('node:assert/strict');
const {fresh, activeQuest, migrateSaved} = require('../src/state.js');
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
const hat = resume(fixtures.hatMidway);
assert.equal(hat.phase, 'load');
assert.equal(hat.cargo, 'blue');
assert.deepEqual(hat.memories, fixtures.hatMidway.memories);
assert.deepEqual(hat.commitments, fixtures.hatMidway.commitments);

const shared = {...quests, quests:[{...quests.quests[1], id:'another-hat'}, ...quests.quests]};
for(const questId of ['voyage-2-hats','another-hat']){
 const save = migrateSaved({...hat, questId}, shared);
 assert.equal(activeQuest(save, shared).id, questId);
}
assert.equal(migrateSaved({...hat, questId:undefined}, shared).questId, 'voyage-2-hats');
console.log('PASS: v1/v2/v3, hat in progress, legacy journal and first choice, IDs with shared items');
