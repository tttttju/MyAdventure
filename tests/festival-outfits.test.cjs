'use strict';
const assert = require('node:assert/strict');
const data = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json').words;
const {fresh, startDelivery, migrateSaved, newTrip, buildComboChoices} = require('../src/state.js');
const voices = new Map(require('../scripts/voice-manifest.json').lines.map(l=>[l.key,l.text]));
const episode = story.chapters[1].episodes.find(ep=>ep.id === 'ep2-2-festival-outfits');
const bags = data.quests.filter(q=>q.episodeId === episode.id);
assert.equal(bags.length,3);
const seed = fresh(data);
const taught = new Set();
for(const bag of bags){
 const outcomes = new Set();
 for(const first of [.1,.9]) for(const second of [.1,.9]){
  const rng = Math.random;
  try {
   const draws = [first,second];
   Math.random = () => draws.shift() ?? .3;
   const trip = startDelivery(seed,bag);
   const targets = bag.residents.map(p => bag.candidates.find(c=>c.id === trip.requests[p]));
   assert.deepEqual(new Set(targets.map(c=>c.item)),new Set(bag.targetItems));
   assert.deepEqual(new Set(targets.map(c=>c.color)),new Set(bag.colors));
   outcomes.add(targets[0].id);
   for(const [i,target] of targets.entries()){
    taught.add(target.item); taught.add(target.color);
    assert(Object.hasOwn(vocab,target.item) && Object.hasOwn(vocab,target.color));
    const person = bag.residents[i];
    const choices = trip.comboChoices[person];
    assert(choices.some(c=>c.id === target.id));
    assert(choices.some(c=>c.color === target.color && c.item !== target.item));
    assert(choices.some(c=>c.item === target.item && c.color !== target.color));
    assert.equal(choices.length,4);
    assert.equal(choices.every(c => bag.colors.includes(c.color)), true, 'Only requestable colors appear in 2x2 grid');
    const display = data.items[target.item].name;
    const phrase = target.color + ' ' + display;
    const request = voices.get(bag.voices.messages[person][target.id]);
    const article = display === target.item && display !== 'glasses' ? 'a ' : '';
    assert.equal(request.toLowerCase(),article + phrase + ', please.');
    assert(voices.has(bag.voices.answers[target.id]));
   }
   assert.deepEqual(migrateSaved(JSON.parse(JSON.stringify(trip)),data),trip);
  } finally { Math.random = rng; }
 }
 assert.equal(outcomes.size,4);
 for(const target of bag.candidates) assert.equal(buildComboChoices(bag,target).length,4);
}
assert.deepEqual(taught,new Set(episode.newVocab));
const start = newTrip(data,bags[0].id);
assert.equal(start.questId,bags[0].id);
assert(start.birdInvited);
assert(start.completedQuests.includes('voyage-4-bird-invitation'));
assert(start.completedQuests.includes('voyage-5-jackets'));
assert.deepEqual(start.commitments,{});
const assessment = require('../src/assessment.js');
const sample = start.comboChoices.bird;
const target = sample.find(c => c.id === start.requests.bird);
const trial = {questId:start.questId, challengeId:'bird', person:'bird', heard:true,
 target, selected:target, candidates:sample, pairedContext:true};
assert.equal(assessment.evaluateComboTrial(trial).level,'paired_practice');
assert.equal(assessment.evaluateComboTrial({...trial,heard:false}),null);
assert.equal(assessment.evaluateComboTrial({...trial,answerShown:true}).level,'after_hint');

console.log('PASS: six requested clothes and colours, all pairings, spoken forms, contrasts, preview and v3 restore');
