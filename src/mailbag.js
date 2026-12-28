'use strict';
(function(global){
 // A mailbag owns the draw and its evidence. Navigation and storage stay in GameState.
 function choices(quest, target, shuffle, draw){
  const otherItem = quest.candidates.filter(c => c.color === target.color && c.item !== target.item);
  const otherAttribute = quest.candidates.filter(c => c.item === target.item && c.color !== target.color);
  if(!otherItem.length || !otherAttribute.length) throw Error('Incomplete contrasts for ' + target.id);
  return shuffle([target, draw(otherItem), draw(otherAttribute)]);
 }

 function deal(quest, shuffle, draw){
  const requests = {}, comboChoices = {};
  const items = quest.targetItems && shuffle(quest.targetItems);
  const colors = items && shuffle(quest.colors);
  const deck = quest.uniqueOrders && shuffle(quest.candidates);
  for(const [i, person] of quest.residents.entries()){
   if(quest.mode === 'fixed_parcel'){
    requests[person] = quest.item;
    continue;
   }
   const target = items
    ? quest.candidates.find(c => c.item === items[i] && c.color === colors[i])
    : deck ? deck[i] : draw(quest.candidates);
   if(!target) throw Error('Missing order for ' + quest.id + '/' + person);
   requests[person] = target.id;
   comboChoices[person] = choices(quest, target, shuffle, draw);
  }
  return {requests, comboChoices};
 }

 function record(state, trial, evaluate){
  const prefix = trial.reviewRun ? 'review:' + trial.reviewRun + ':' : '';
  const key = prefix + trial.questId + ':' + trial.person;
  if(state.commitments[key]) return {recorded: false, duplicate: true, key, observation: null};
  const alreadyObserved = Boolean(
   trial.trialId && Array.isArray(state.observations) && state.observations.some(o => o.trialId && o.trialId === trial.trialId)
  );
  const observation = alreadyObserved ? null : evaluate(trial);
  state.commitments[key] = trial;
  if(observation) state.observations.push(observation);
  return {recorded: true, duplicate: false, key, observation};
 }
 const api = {choices, deal, record};
 if(typeof module !== 'undefined') module.exports = api;
 else global.Mailbag = api;
})(globalThis);
