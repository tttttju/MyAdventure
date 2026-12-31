'use strict';
(function(global){
 // Pluggable ChallengeMode registry that decouples game.js from scattered mode flags.
 const registry = new Map();

 function defaultCargoName(questData, colorId, itemId){
  if(global.GameState?.cargoName) return global.GameState.cargoName(questData, colorId, itemId);
  const color = questData?.colors?.[colorId], item = questData?.items?.[itemId];
  if(!item) return (colorId || '') + ' ' + (itemId || '');
  const noun = (Number(color?.count) > 1 ? (item.plural || item.name + 's') : item.name).toLowerCase();
  return (color?.name || colorId || '').toLowerCase() + ' ' + noun;
 }

 function deliveredInRun(state, questId, person, runId){
  return (state.memories || []).some(e =>
   e.type === 'delivery' && e.questId === questId && e.person === person && (!runId || e.reviewRun === runId)
  );
 }

 const comboHandler = {
  isComboLike: true,
  supportsEcho: true,
  tally(quest, state, helpers){
   const done = (quest.residents || []).filter(p => !helpers.available(p)).length;
   return done + ' / ' + (quest.residents || []).length + ' ' + (quest.tallyUnit || 'parcels');
  },
  isResidentAvailable(quest, state, person, runId){
   return !deliveredInRun(state, quest.id, person, runId);
  },
  cargoChoices(quest, state){
   return (state.comboChoices?.[state.sender] || []).map(c => c.id);
  },
  cargoLabel(quest, questData, cargoId){
   const cand = quest.candidates?.find(c => c.id === cargoId);
   return cand ? defaultCargoName(questData, cand.color, cand.item) : String(cargoId || '');
  },
  cargoArt(quest, questData, cargoId){
   const cand = quest.candidates?.find(c => c.id === cargoId);
   const src = cand?.art || questData?.items?.[quest.item]?.art || ('assets/art/' + quest.item + '.webp');
   return '<img class="cargo-art direct" src="' + src + '" alt="">';
  },
  requestVoice(quest, state, person){
   const request = state.requests?.[person];
   return quest.voices?.messages?.[person]?.[request] || null;
  },
  thanksVoice(quest, person){
   return quest.voices?.thanks?.[person] || (person + '-thanks');
  }
 };

 const baseColorHandler = {
  isComboLike: false,
  supportsEcho: true,
  tally(quest, state, helpers){
   if(quest.mode === 'review_single') return (state.reviewDone ? '1' : '0') + ' / 1 ' + (quest.item || 'hat');
   const total = helpers.firstQuestResidents?.length || (quest.residents || []).length;
   return (state.lit || []).length + ' / ' + total + ' lit';
  },
  isResidentAvailable(quest, state, person, runId){
   if(runId){
    if(quest.mode === 'review_single' && person !== state.reviewPerson) return false;
    return !deliveredInRun(state, quest.id, person, runId);
   }
   return quest.mode === 'review_single' ? person === state.reviewPerson : !(state.lit || []).includes(person);
  },
  cargoChoices(quest, state){
   return state.order || quest.colors || [];
  },
  cargoLabel(quest, questData, cargoId, state){
   return cargoId + ' ' + (state?.item || quest.item);
  },
  cargoArt(quest, questData, cargoId, state){
   const itemId = state?.item || quest.item;
   const src = questData?.items?.[itemId]?.art || ('assets/art/' + itemId + '.webp');
   return '<img class="cargo-art ' + cargoId + '" src="' + src + '" alt="">';
  },
  requestVoice(quest, state, person, mismatch = false){
   const request = state.requests?.[person];
   return person + '-' + request + (mismatch ? '' : '-' + (state.item || quest.item));
  },
  thanksVoice(quest, person){
   return person + '-thanks';
  }
 };

 function register(mode, descriptor){
  if(!mode || typeof descriptor !== 'object') throw new Error('Invalid challenge mode registration: ' + mode);
  registry.set(mode, {mode, ...descriptor});
  return registry.get(mode);
 }

 function get(mode){
  return registry.get(mode) || null;
 }

 function resolve(quest){
  const mode = quest?.mode || 'all_residents';
  return registry.get(mode) || registry.get('all_residents');
 }

 function list(){
  return [...registry.keys()];
 }

 // Register all built-in and Phase 2/3 challenge modes.
 register('all_residents', baseColorHandler);
 register('review_single', baseColorHandler);
 register('combo_delivery', comboHandler);
 register('adaptive_mix', {
  ...comboHandler,
  isDynamic: true,
  tally(quest, state, helpers){
   const done = (quest.residents || []).filter(p => !helpers.available(p)).length;
   return done + ' / ' + (quest.residents || []).length + ' express';
  }
 });
 register('fixed_parcel', {
  ...baseColorHandler,
  isComboLike: false,
  supportsEcho: true,
  tally(quest, state){
   return (state.birdInvited ? '1' : '0') + ' / 1 letter';
  },
  isResidentAvailable(quest, state, person, runId){
   if(runId) return !deliveredInRun(state, quest.id, person, runId);
   return !state.birdInvited;
  },
  thanksVoice(quest){
   return quest.voices?.thanks || null;
  }
 });
 register('reed_cove', {
  ...baseColorHandler,
  isComboLike: false,
  supportsEcho: false,
  tally(quest, state){
   return (state.cove?.returned ? '1' : '0') + ' / 1 bag';
  },
  isResidentAvailable(quest, state){
   return !state.cove?.returned;
  }
 });
 register('multi_basket', {
  ...comboHandler,
  isComboLike: false,
  isMultiBasket: true,
  supportsEcho: true,
  usesPrototypeEngine: 'BasketBuilder',
  roundFor(quest, person){
   return (quest.rounds || []).find(r => r.resident === person) || null;
  },
  isResidentAvailable(quest, state, person, runId){
   return !deliveredInRun(state, quest.id, person, runId);
  },
  requestVoices(quest, state, person){
   const round = (quest.rounds || []).find(r => r.resident === person);
   return round?.voices || [];
  },
  requestVoice(quest, state, person){
   const round = (quest.rounds || []).find(r => r.resident === person);
   return round?.voices?.[0] || null;
  },
  thanksVoice(quest, person){
   return quest.voices?.thanks?.[person] || 'fruit-thanks';
  },
  tally(quest, state, helpers){
   const total = (quest.residents || []).length || (quest.rounds || []).length || 1;
   const done = (quest.residents || []).filter(p => !helpers.available(p)).length;
   return Math.min(done, total) + ' / ' + total + ' ' + (quest.tallyUnit || 'baskets');
  }
 });
 register('preposition_search', {
  ...baseColorHandler,
  isComboLike: false,
  isPrepSearch: true,
  supportsEcho: false,
  usesPrototypeEngine: 'SceneSearch',
  tally(quest, state){
   const total = quest.rounds?.length || 1;
   const done = state.phase === 'complete' ? total : Math.min(state.searchRound || 0, total);
   return done + ' / ' + total + ' found';
  }
 });
 register('search_review', {
  ...baseColorHandler,
  isComboLike: false,
  isPrepSearch: true,
  isReview: true,
  isDynamic: true,
  supportsEcho: false,
  usesPrototypeEngine: 'SceneSearch',
  tally(quest, state){
   const total = quest.rounds?.length || 1;
   const done = state.phase === 'complete' ? total : Math.min(state.searchRound || 0, total);
   return done + ' / ' + total + ' review';
  }
 });
 register('near_far_desk', {
  ...baseColorHandler,
  isComboLike: false,
  isNearFarDesk: true,
  supportsEcho: false,
  usesPrototypeEngine: 'NearFarDesk',
  tally(quest, state){
   const total = quest.rounds?.length || 1;
   const done = state.phase === 'complete' ? total : Math.min(state.deskRound || 0, total);
   return done + ' / ' + total + ' ' + (quest.tallyUnit || 'tasks');
  }
 });
 register('who_whose_mail', {
  ...baseColorHandler,
  isComboLike: false,
  isWhoWhose: true,
  supportsEcho: false,
  usesPrototypeEngine: 'WhoWhoseMail',
  tally(quest, state){
   const total = quest.rounds?.length || 1;
   const done = state.phase === 'complete' ? total : Math.min(state.mailRound || 0, total);
   return done + ' / ' + total + ' ' + (quest.tallyUnit || 'letters');
  }
 });
 register('dialogue_reply', {
  ...baseColorHandler,
  isComboLike: false,
  isDialogueReply: true,
  supportsEcho: false,
  usesPrototypeEngine: 'DialogueReply',
  tally(quest, state){
   const total = quest.rounds?.length || 1;
   const done = state.phase === 'complete' ? total : Math.min(state.dialogueRound || 0, total);
   return done + ' / ' + total + ' ' + (quest.tallyUnit || 'replies');
  }
 });

 const api = {register, get, resolve, list};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.ChallengeModes = api;
})(typeof window !== 'undefined' ? window : globalThis);
