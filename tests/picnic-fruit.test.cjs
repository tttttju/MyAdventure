'use strict';
const assert = require('node:assert/strict');
const data = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const {fresh, startDelivery, cargoName, cargoZh, migrateSaved, newTrip, buildComboChoices, scaffoldStatus} = require('../src/state.js');
const assessment = require('../src/assessment.js');
const voices = new Map(require('../scripts/voice-manifest.json').lines.map(l=>[l.key,l.text]));
const episode = story.chapters.find(c=>c.id==='ch4-picnic-baskets').episodes.find(ep=>ep.id==='ep4-1-fruit-baskets');
assert.equal(episode.status,'playable');
const bags = data.quests.filter(q=>q.episodeId===episode.id);
assert.equal(bags.length,2);
const said = (color,item,who) => { const name = cargoName(data,color,item); return name[0].toUpperCase() + name.slice(1) + ' for ' + who + ', please.'; };
const seed = fresh(data);
const taught = new Set();
for(const bag of bags){
 assert(bag.quantity && bag.uniqueOrders, 'Each basket is requested once per trip');
 const trip = startDelivery(seed,bag);
 assert.deepEqual(new Set(Object.values(trip.requests)),new Set(bag.candidates.map(c=>c.id)));
 for(const p of bag.residents){
  const target = bag.candidates.find(c=>c.id===trip.requests[p]);
  taught.add(target.color); taught.add(target.item);
  assert(Object.hasOwn(vocab.words,target.color) && Object.hasOwn(vocab.words,target.item));
  const choices = trip.comboChoices[p];
  assert.equal(choices.length,3);
  assert(choices.some(c=>c.color===target.color && c.item!==target.item),'Same count, other food');
  assert(choices.some(c=>c.item===target.item && c.color!==target.color),'Same food, other count');
  assert.equal(voices.get(bag.voices.messages[p][target.id]),said(target.color,target.item,data.residents[p].name));
  assert.equal(voices.get(bag.voices.answers[target.id]),'信里要' + cargoZh(data,target.color,target.item) + '。');
 }
 for(const target of bag.candidates) assert.equal(buildComboChoices(bag,target).length,3);
 assert.deepEqual(migrateSaved(JSON.parse(JSON.stringify(trip)),data),trip);
}
// Only the words this episode teaches are listed as new; the rest wait for the lunch episode.
assert.deepEqual(taught,new Set(episode.newVocab));
assert.equal(cargoName(data,'one','apple'),'one apple');
assert.equal(cargoName(data,'two','apple'),'two apples');
assert.equal(cargoName(data,'three','pear'),'three pears');
assert.equal(cargoZh(data,'two','banana'),'两根香蕉');
assert.equal(cargoZh(data,'one','apple'),'一个苹果');
assert.equal(data.quests.find(q=>q.id==='voyage-13-docks').nextQuest,'voyage-14-fruit');
const start = newTrip(data,bags[0].id);
assert.equal(start.questId,bags[0].id);
assert(start.completedQuests.includes('voyage-13-docks'));
assert(newTrip(data,bags[1].id).completedQuests.includes('voyage-14-fruit'));

// A player who finished chapter 3 meets counting as a new question type: the scaffold comes back.
const before = data.quests.filter(q => Number(q.id.match(/^voyage-(\d+)/)[1]) < 14).map(q => q.id);
const listen = (questId,word) => ({skill:'listen', level:'independent', questId, word});
const zero = {...fresh(data), englishLevel:'zero', questId:'voyage-14-fruit', item:'apple', phase:'load', completedQuests:before,
 observations:[listen('voyage-13-docks','red'), listen('voyage-12-docks','blue')]};
let status = scaffoldStatus(zero,data,'load');
assert.equal(status.streak,2);
assert.equal(status.reason,'new_type');
assert.equal(status.active,true);

// A wrong count is recorded on the number, not on the food.
const sample = start.comboChoices.monkey;
const target = sample.find(c => c.id === start.requests.monkey);
const wrongCount = sample.find(c => c.item === target.item && c.color !== target.color);
const trial = {questId:start.questId, challengeId:'monkey', person:'monkey', heard:true, target, selected:wrongCount, candidates:sample};
const observed = assessment.evaluateComboTrial(trial);
assert.equal(observed.level,'incorrect');
assert.deepEqual(assessment.extractWords(observed,vocab).map(w => [w.word,w.part,w.correct]),
 [[target.color,'color',false],[target.item,'item',true]]);
const diag = assessment.diagnoseErrors([observed]);
assert(diag.weakWords.includes(target.color) && !diag.weakWords.includes(target.item), 'Only the missed number becomes a weak word');

console.log('PASS: two counting trips, plural requests, contrasts, chapter link, preview, new-type scaffold and number-only errors');
