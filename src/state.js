'use strict';
(function(global){
 const SAVE_KEY = 'moonlight-post-v1';

 const DEFAULT_QUESTS = {
  version: 1,
  title: 'Moonlight Post',
  residents: {
   duck: {id:'duck', name:'Duck', zhName:'小鸭', place:'Duck’s House', art:'assets/art/duck.webp', mapPos:[47,56], vocabWord:'duck', inStarters:true},
   bear: {id:'bear', name:'Bear', zhName:'小熊', place:'Bear’s Tower', art:'assets/art/bear.webp', mapPos:[78,59], vocabWord:'bear', inStarters:true}
  },
  colors: {
   blue: {id:'blue', name:'Blue', zhName:'蓝', pigment:'#56b8e7', vocabWord:'blue', inStarters:true},
   red:  {id:'red',  name:'Red',  zhName:'红', pigment:'#ec7861', vocabWord:'red',  inStarters:true}
  },
  items: {
   lamp: {id:'lamp', name:'lamp', zhName:'灯', art:'assets/art/lamp.webp', reply:'I can see your boat from my window!', vocabWord:'lamp', inStarters:true},
   hat:  {id:'hat',  name:'hat',  zhName:'帽子', art:'assets/art/hat.webp', reply:'My new hat is so warm. See you soon!', vocabWord:'hat', inStarters:true}
  },
  quests: [
   {id:'voyage-1-lamps', name:'First Post: River Lamps', theme:'At home & At the clothes shop', item:'lamp', residents:['duck','bear'], colors:['blue','red'], mode:'all_residents', lightsHouses:true},
   {id:'voyage-2-hats', name:'Next Day: Warm Hats', theme:'At the clothes shop', item:'hat', residents:['duck','bear'], colors:['blue','red'], mode:'review_single', lightsHouses:false}
  ]
 };

 const DEFAULT_VOCAB = {
  totalWords: 482,
  words: {duck:1, bear:1, lamp:1, hat:1, blue:1, red:1}
 };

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

 function activeQuest(state, questData){
  const quests = questData.quests;
  const item = migrateItem(state.item);
  const legacyId = {lamp:'voyage-1-lamps', hat:'voyage-2-hats'}[item];
  return quests.find(q => q.id === state.questId) || quests.find(q => q.id === legacyId)
   || quests.find(q => q.item === item) || quests[0];
 }

 function fresh(questData = DEFAULT_QUESTS){
  const firstQuest = questData.quests[0];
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
   strapSeen: false, cove: null, invitationOpened: false
  };
 }

 function migrateResident(id){ return id === 'rabbit' ? 'duck' : id; }
 function migrateItem(id){ return id === 'scarf' ? 'hat' : id; }

 function migrateSaved(saved, questData = DEFAULT_QUESTS){
  if(!saved?.requests || !Array.isArray(saved.observations)) return null;
  const base = fresh(questData);
  const quest = activeQuest(saved, questData);
  if(saved.version === 3) return {...base, ...saved, questId:quest.id, item:quest.item};
  const firstQuest = questData.quests[0];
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

 function loadSave(questData = DEFAULT_QUESTS){
  try {
   const raw = localStorage.getItem(SAVE_KEY);
   if(!raw) return {state: fresh(questData), storageOK: true};
   const migrated = migrateSaved(JSON.parse(raw), questData);
   return {state: migrated || fresh(questData), storageOK: true};
  } catch {
   return {state: fresh(questData), storageOK: false};
  }
 }

 function saveState(state){
  try {
   localStorage.setItem(SAVE_KEY, JSON.stringify(state));
   return true;
  } catch {
   return false;
  }
 }

 const api = {
  SAVE_KEY, DEFAULT_QUESTS, DEFAULT_VOCAB,
  dateKey, shuffle, drawFrom, emptyHelp, activeQuest,
  fresh, migrateResident, migrateItem, migrateSaved, loadSave, saveState
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.GameState = api;
})(typeof window !== 'undefined' ? window : globalThis);
