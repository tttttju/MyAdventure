'use strict';
(function(global){
 const SAVE_KEY = 'moonlight-post-v1';

 const DEFAULT_QUESTS = global.MoonlightData?.quests || require('../data/quests.json');
 const DEFAULT_VOCAB = global.MoonlightData?.vocab || require('../data/starters-vocab.json');

 function dateKey(){
  return new Date().toLocaleDateString('sv-SE');
 }

 function shuffle(arr){
  const out = [...arr];
  for(let i = out.length - 1; i > 0; i--){
   const j = Math.floor(Math.random() * (i + 1));
   [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
 }

 function drawFrom(list){
  return list[Math.floor(Math.random() * list.length)];
 }

 function emptyHelp(questData){
  return Object.fromEntries(Object.keys(questData.residents).map(p => [p, 0]));
 }

 function startQuest(data){ return data.quests.find(q => q.id === data.startQuest) || data.quests.find(q => q.mode === 'all_residents'); }

 function buildComboChoices(quest, target){
  const sameColor = quest.candidates.filter(c => c.color === target.color && c.item !== target.item);
  const sameItem = quest.candidates.filter(c => c.item === target.item && c.color !== target.color);
  if(!sameColor.length || !sameItem.length) throw Error('Incomplete contrasts for ' + target.id);
  return shuffle([target, drawFrom(sameColor), drawFrom(sameItem)]);
 }

 function activeQuest(state, questData){
  const quests = questData.quests;
  const item = migrateItem(state.item);
  const legacyId = {lamp:'voyage-1-lamps', hat:'voyage-2-hats'}[item];
  return quests.find(q => q.id === state.questId) || quests.find(q => q.id === legacyId)
   || quests.find(q => q.item === item) || startQuest(questData);
 }

 function fresh(questData = DEFAULT_QUESTS){
  const firstQuest = startQuest(questData);
  const requests = Object.fromEntries(firstQuest.residents.map(p => [p, drawFrom(firstQuest.colors)]));
  const order = Math.random() < .5
   ? [firstQuest.colors[1], firstQuest.colors[0]]
   : [firstQuest.colors[0], firstQuest.colors[1]];
  return {
   version: 3, questId: firstQuest.id, phase: 'mail', requests, order,
   sender: null, dest: null, cargo: null, help: emptyHelp(questData),
   heard: {}, exposed: {}, corrected: {}, speechHelp: 0,
   item: firstQuest.item, lit: [], stamp: false, memories: [], observations: [], commitments: {},
   legacyLamp: false, legacyReview: false, reviewPerson: null, reviewDone: false, crossing: null,
   completedQuests: [], unlockedResidents:[...firstQuest.residents], comboChoices:{}, birdInvited:false,
   strapSeen: false, cove: null, invitationOpened: false
  };
 }

 function startDelivery(state, quest){
  const parcel = quest.mode === 'fixed_parcel';
  const requests = {}, comboChoices = {};
  const items = quest.targetItems && shuffle(quest.targetItems);
  const colors = items && shuffle(quest.colors);
  for(const [index, person] of quest.residents.entries()){
   if(parcel) requests[person] = quest.item;
   else {
    const target = items
     ? quest.candidates.find(c => c.item === items[index] && c.color === colors[index])
     : drawFrom(quest.candidates);
    requests[person] = target.id;
    comboChoices[person] = buildComboChoices(quest, target);
   }
  }
  return {...state, questId:quest.id, item:quest.item, requests, comboChoices,
   unlockedResidents:[...new Set([...state.unlockedResidents, ...quest.residents])],
   sender:null, dest:parcel ? quest.residents[0] : null, cargo:parcel ? quest.item : null,
   phase:parcel ? 'bridge' : 'mail', crossing:null, bagRun:null, dailyReview:null,
   heard:{}, played:{}, help:{}, exposed:{}, corrected:{}, playbackFailed:{}, operationHelp:{}, speechHelp:0};
 }

 function startReplayBag(state, quest){
  if(!quest || quest.mode !== 'combo_delivery') return null;
  const next = startDelivery(state, quest);
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  next.bagRun = {questId: quest.id, runId: Math.max(Date.now(), prevId + 1)};
  return next;
 }

 function startDailyReview(state, questData = DEFAULT_QUESTS, weakWords = []){
  const pool = questData.quests.filter(q => q.mode === 'combo_delivery');
  if(!pool.length) return null;
  const weakSet = new Set((weakWords || []).map(w => String(w).toLowerCase()));
  const scored = pool.map(q => {
   const hits = (q.candidates || []).filter(c => weakSet.has(c.color) || weakSet.has(c.item)).length;
   return {q, hits};
  }).sort((a, b) => b.hits - a.hits);
  const best = scored[0].hits > 0 ? scored[0].q : drawFrom(pool);
  const next = startDelivery(state, best);
  if(weakSet.size && !best.targetItems){
   for(const person of best.residents){
    const preferred = best.candidates.filter(c => weakSet.has(c.color) || weakSet.has(c.item));
    if(preferred.length){
     const target = drawFrom(preferred);
     next.requests[person] = target.id;
     next.comboChoices[person] = buildComboChoices(best, target);
    }
   }
  }
  const prevId = Math.max(state.bagRun?.runId || 0, state.dailyReview?.runId || 0);
  next.dailyReview = {date: dateKey(), runId: Math.max(Date.now(), prevId + 1), questId: best.id, focusWords: [...weakSet].slice(0, 4)};
  return next;
 }

 function newCove(quest, scene, color = drawFrom(quest.colors)){
  const target = quest.candidates.find(obj => obj.color === color && obj.item === quest.item);
  const candidates = shuffle(quest.candidates.filter(obj => obj.item === quest.item || obj.color === color));
  return {challengeId:quest.challengeId || 'frog-bag-1', target, candidates, scene,
   plays:0, heard:false, answerShown:false, operationHelp:false, returned:false, playbackFailed:false};
 }

 function migrateResident(id){ return id === 'rabbit' ? 'duck' : id; }
 function migrateItem(id){ return id === 'scarf' ? 'hat' : id; }

 function migrateSaved(saved, questData = DEFAULT_QUESTS){
  if(!saved?.requests || !Array.isArray(saved.observations)) return null;
  const base = fresh(questData);
  const quest = activeQuest(saved, questData);
  const first = startQuest(questData);
  if(first.residents.every(id => (saved.lit || []).map(migrateResident).includes(id))) base.completedQuests.push(first.id);
  const review = questData.quests.find(q => q.mode === 'review_single');
  if(review && (saved.reviewDone || saved.scarfDone)) base.completedQuests.push(review.id);
  if(saved.invitationOpened){
   const cove = questData.quests.find(q => q.mode === 'reed_cove');
   if(cove) base.completedQuests.push(cove.id);
  }
  base.unlockedResidents = [...new Set([...base.unlockedResidents, ...quest.residents])];
  if(saved.version === 3) return {...base, ...saved, questId:quest.id, item:quest.item};
  const firstQuest = startQuest(questData);
  const mappedRequests = {};
  for(const [k, v] of Object.entries(saved.requests)) mappedRequests[migrateResident(k)] = v;
  for(const p of firstQuest.residents){
   if(!mappedRequests[p]) mappedRequests[p] = drawFrom(firstQuest.colors);
  }
  const mappedLit = (saved.lit || []).map(migrateResident).filter((v, i, a) => a.indexOf(v) === i);
  const remapPeople = values => Object.fromEntries(Object.entries(values || {}).map(
   ([person, value]) => [migrateResident(person), value]
  ));
  const mapRecord = row => {
   const mapped = {...row};
   for(const key of ['person','destination']) if(mapped[key]) mapped[key] = migrateResident(mapped[key]);
   if(mapped.item) mapped.item = migrateItem(mapped.item);
   return mapped;
  };
  const commitments = {};
  for(const [key, row] of Object.entries(saved.commitments || {})){
   const mapped = mapRecord(row);
   const mappedKey = key === row.item + '-' + row.person ? mapped.item + '-' + mapped.person : key;
   commitments[mappedKey] = mapped;
  }
  const migrated = {
   ...base,
   ...saved,
   version: 3,
   item: quest.item,
   questId: quest.id,
   requests: mappedRequests,
   lit: mappedLit,
   sender: saved.sender ? migrateResident(saved.sender) : null,
   dest: saved.dest ? migrateResident(saved.dest) : null,
   reviewPerson: (saved.reviewPerson || saved.scarfPerson) ? migrateResident(saved.reviewPerson || saved.scarfPerson) : null,
   reviewDone: Boolean(saved.reviewDone || saved.scarfDone),
   help: {...base.help, ...remapPeople(saved.help)},
   heard: remapPeople(saved.heard), exposed: remapPeople(saved.exposed),
   corrected: remapPeople(saved.corrected), played: remapPeople(saved.played),
   memories: (saved.memories || []).map(mapRecord),
   legacyLamp: saved.version === 1 || Boolean(saved.legacyLamp),
   legacyReview: (saved.version === 1 && saved.item === 'scarf') || Boolean(saved.legacyScarf || saved.legacyReview),
   legacyObservations: saved.version === 1 ? saved.observations : (saved.legacyObservations || []),
   observations: saved.version === 1
    ? []
    : saved.observations.map(mapRecord),
   commitments: saved.version === 1 ? {} : commitments
  };
  if(migrated.phase === 'under') migrated.phase = 'bridge';
  return migrated;
 }

 function storageKey(preview){
  return typeof preview === 'string' && preview !== 'reed-cove' ? SAVE_KEY + ':' + preview : SAVE_KEY;
 }

 function newTrip(questData, preview){
  const state = fresh(questData);
  if(!preview) return state;
  const cove = questData.quests.find(q => q.mode === 'reed_cove');
  const earlier = [startQuest(questData), questData.quests.find(q => q.mode === 'review_single')];
  const delivery = questData.quests.find(q => q.id === preview && q.previewLabel);
  if(delivery){
   for(let q = cove; q && q.id !== delivery.id && !earlier.includes(q);){
    earlier.push(q);
    q = questData.quests.find(next => next.id === q.nextQuest);
   }
  }
  const trip = {...state, lit:[...state.unlockedResidents], reviewDone:true, reviewPerson:'duck', hatColor:'red',
   completedQuests:earlier.map(q => q.id), unlockedResidents:[...new Set([...earlier, cove].flatMap(q => q.residents))]};
  if(!delivery) return {...trip, questId:cove.id, item:cove.item, phase:'intro'};
  return startDelivery({...trip, invitationOpened:true, birdInvited:delivery.mode === 'combo_delivery'}, delivery);
 }

 function loadSave(questData = DEFAULT_QUESTS, preview = false){
  const storage = preview ? sessionStorage : localStorage;
  let raw = null;
  try { raw = storage.getItem(storageKey(preview)); }
  catch { return {state: newTrip(questData, preview), storageOK: false}; }
  if(!raw) return {state: newTrip(questData, preview), storageOK: true};
  const keepBrokenSave = () => {
   try { storage.setItem(storageKey(preview) + ':backup', raw); } catch {}
   return {state: newTrip(questData, preview), storageOK: true, corrupted: true};
  };
  try {
   const migrated = migrateSaved(JSON.parse(raw), questData);
   return migrated ? {state: migrated, storageOK: true} : keepBrokenSave();
  } catch {
   return keepBrokenSave();
  }
 }

 function saveState(state, preview = false){
  try {
   (preview ? sessionStorage : localStorage).setItem(storageKey(preview), JSON.stringify(state));
   return true;
  } catch {
   return false;
  }
 }

 const api = {
  SAVE_KEY, DEFAULT_QUESTS, DEFAULT_VOCAB,
  dateKey, shuffle, drawFrom, startQuest, buildComboChoices, emptyHelp, activeQuest,
  fresh, newTrip, startDelivery, startReplayBag, startDailyReview, newCove, migrateResident, migrateItem, migrateSaved, loadSave, saveState
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.GameState = api;
})(typeof window !== 'undefined' ? window : globalThis);
