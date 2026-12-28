'use strict';
(function(global){
 // A mailbag owns the draw and its evidence. Navigation and storage stay in GameState.
 // B01: Replaces leaky 3-choice L-triples with either single-variable 2-choice pairs (practice)
 // or complete 2x2 four-choice grids (all 4 corners requestable, zero repeated-feature leak).

 function isCompleteFourGrid(candidates){
  if(!Array.isArray(candidates) || candidates.length !== 4) return false;
  const ids = new Set(candidates.map(c => c?.id).filter(Boolean));
  if(ids.size !== 4) return false;
  const colors = [...new Set(candidates.map(c => c?.color).filter(Boolean))];
  const items = [...new Set(candidates.map(c => c?.item).filter(Boolean))];
  if(colors.length !== 2 || items.length !== 2) return false;
  for(const color of colors){
   for(const item of items){
    if(!candidates.some(c => c.color === color && c.item === item)) return false;
   }
  }
  return true;
 }

 function isSingleVariablePair(candidates, dimension = null){
  if(!Array.isArray(candidates) || candidates.length !== 2) return false;
  const [a, b] = candidates;
  if(!a || !b || !a.id || !b.id || a.id === b.id) return false;
  const diffColor = a.color !== b.color && a.item === b.item;
  const diffItem = a.item !== b.item && a.color === b.color;
  if(dimension === 'color' || dimension === 'attribute') return diffColor;
  if(dimension === 'item') return diffItem;
  return diffColor || diffItem;
 }

 function requestableCandidates(quest, person = null){
  const all = Array.isArray(quest?.candidates) ? quest.candidates : [];
  if(!all.length) return [];
  const msgs = quest?.voices?.messages;
  if(msgs && typeof msgs === 'object'){
   if(person && msgs[person] && Object.keys(msgs[person]).length){
    const perPerson = all.filter(c => Boolean(msgs[person][c.id]));
    if(perPerson.length) return perPerson;
   }
   const residents = Array.isArray(quest.residents) ? quest.residents : Object.keys(msgs);
   const anyMsg = all.filter(c => residents.some(p => Boolean(msgs[p]?.[c.id])));
   if(anyMsg.length) return anyMsg;
  }
  if(quest?.targetItems && Array.isArray(quest.colors) && quest.colors.length >= 2){
   const allowedColors = new Set(quest.colors);
   const allowedItems = new Set(quest.targetItems);
   const filtered = all.filter(c => allowedColors.has(c.color) && allowedItems.has(c.item));
   if(filtered.length) return filtered;
  }
  return all;
 }

 function isTestableCombo(candidates, quest = null, person = null){
  if(!isCompleteFourGrid(candidates)) return false;
  if(!quest) return true;
  const reqIds = new Set(requestableCandidates(quest, person).map(c => c.id));
  if(!reqIds.size) return true;
  return candidates.every(c => reqIds.has(c.id));
 }

 function findCompleteGrids(pool, target = null){
  const list = Array.isArray(pool) ? pool : [];
  const byCell = new Map(list.map(c => [c.color + '|' + c.item, c]));
  const colors = [...new Set(list.map(c => c.color).filter(Boolean))];
  const items = [...new Set(list.map(c => c.item).filter(Boolean))];
  const grids = [];
  for(let i = 0; i < colors.length; i++){
   for(let j = i + 1; j < colors.length; j++){
    for(let a = 0; a < items.length; a++){
     for(let b = a + 1; b < items.length; b++){
      const cells = [
       byCell.get(colors[i] + '|' + items[a]),
       byCell.get(colors[i] + '|' + items[b]),
       byCell.get(colors[j] + '|' + items[a]),
       byCell.get(colors[j] + '|' + items[b])
      ];
      if(cells.every(Boolean)){
       if(!target || cells.some(c => c.id === target.id)) grids.push(cells);
      }
     }
    }
   }
  }
  return grids;
 }

 function pairChoices(quest, target, shuffle, draw, options = {}){
  const reqPool = requestableCandidates(quest, options.person);
  const pool = reqPool.some(c => c.id === target?.id) ? reqPool : (quest?.candidates || []);
  const diffColor = pool.filter(c => c.item === target.item && c.color !== target.color);
  const diffItem = pool.filter(c => c.color === target.color && c.item !== target.item);
  const vary = options.vary || null;
  let partner = null;
  if((vary === 'color' || vary === 'attribute') && diffColor.length) partner = draw(diffColor);
  else if(vary === 'item' && diffItem.length) partner = draw(diffItem);
  else if(diffColor.length && (!diffItem.length || vary !== 'item')) partner = draw(diffColor);
  else if(diffItem.length) partner = draw(diffItem);
  if(!partner) throw Error('Incomplete single-variable contrast for ' + target.id);
  return shuffle([target, partner]);
 }

 function choices(quest, target, shuffle, draw, options = {}){
  if(options.mode === 'pair') return pairChoices(quest, target, shuffle, draw, options);

  const reqPool = requestableCandidates(quest, options.person);
  const preferReq = reqPool.some(c => c.id === target?.id);
  const primaryPool = preferReq ? reqPool : (quest?.candidates || []);
  let grids = findCompleteGrids(primaryPool, target);

  // If requestable pool alone cannot complete a 2x2 grid, try full candidates as practice fallback.
  if(!grids.length && primaryPool !== quest?.candidates){
   grids = findCompleteGrids(quest?.candidates || [], target);
  }
  if(grids.length){
   const grid = draw(grids);
   return shuffle([...grid]);
  }

  // Graceful practice fallback when a custom quest lacks a 4th corner (downgraded to practice by Assessment).
  const all = quest?.candidates || [];
  const otherItem = all.filter(c => c.color === target.color && c.item !== target.item);
  const otherAttribute = all.filter(c => c.item === target.item && c.color !== target.color);
  if(!otherItem.length || !otherAttribute.length) throw Error('Incomplete contrasts for ' + target.id);
  return shuffle([target, draw(otherItem), draw(otherAttribute)]);
 }

 function deal(quest, shuffle, draw, options = {}){
  const requests = {}, comboChoices = {};
  const reqPool = requestableCandidates(quest);
  const items = quest.targetItems && shuffle(quest.targetItems);
  const colors = items && shuffle(quest.colors);
  const deck = quest.uniqueOrders && shuffle(reqPool.length ? reqPool : quest.candidates);

  for(const [i, person] of quest.residents.entries()){
   if(quest.mode === 'fixed_parcel'){
    requests[person] = quest.item;
    continue;
   }
   const personPool = requestableCandidates(quest, person);
   const activePool = personPool.length ? personPool : reqPool;
   let target;
   if(items){
    target = activePool.find(c => c.item === items[i] && c.color === colors[i])
     || quest.candidates.find(c => c.item === items[i] && c.color === colors[i]);
   } else if(deck){
    target = deck[i];
   } else {
    // Select a complete 2x2 grid first when multiple grids exist, then draw the target uniformly from it!
    const grids = findCompleteGrids(activePool);
    if(grids.length > 1){
     const grid = draw(grids);
     target = draw(grid);
     requests[person] = target.id;
     comboChoices[person] = options.mode === 'pair'
      ? pairChoices(quest, target, shuffle, draw, {...options, person})
      : shuffle([...grid]);
     continue;
    }
    target = draw(activePool.length ? activePool : quest.candidates);
   }
   if(!target) throw Error('Missing order for ' + quest.id + '/' + person);
   requests[person] = target.id;
   comboChoices[person] = choices(quest, target, shuffle, draw, {...options, person});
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

 const api = {
  isCompleteFourGrid,
  isSingleVariablePair,
  requestableCandidates,
  isTestableCombo,
  findCompleteGrids,
  pairChoices,
  choices,
  deal,
  record
 };
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.Mailbag = api;
})(typeof window !== 'undefined' ? window : globalThis);
