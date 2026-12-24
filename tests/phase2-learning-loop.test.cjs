'use strict';
const assert = require('node:assert/strict');
const GameState = require('../src/state.js');
const EchoSpeak = require('../src/echo-speak.js');
const BasketBuilder = require('../src/basket-builder.js');
const SceneSearch = require('../src/scene-search.js');
const questData = require('../data/quests.json');
const voiceManifest = require('../scripts/voice-manifest.json');

const voiceKeys = new Set(voiceManifest.lines.filter(l => !l.pending).map(l => l.key));

// 1. Audio-only listening mode state persistence & legacy migration
{
 const s = GameState.fresh(questData);
 assert.equal(s.listenOnly, false, 'listenOnly defaults to false for fresh save');
 const savedV3 = {...s, listenOnly: true};
 const restored = GameState.migrateSaved(savedV3, questData);
 assert.equal(restored.listenOnly, true, 'v3 save preserves listenOnly=true');
 const legacyV3WithoutFlag = {...s};
 delete legacyV3WithoutFlag.listenOnly;
 const restoredLegacy = GameState.migrateSaved(legacyV3WithoutFlag, questData);
 assert.equal(restoredLegacy.listenOnly, false, 'legacy saves without listenOnly default to false');
}

// 2. EchoSpeak prompt builder, verified audio keys, transcript scoring, waveform normalization
{
 const s = GameState.fresh(questData);
 s.phase = 'load';
 s.sender = 'duck';
 s.cargo = 'blue';
 const q1 = questData.quests.find(q => q.id === 'voyage-1-lamps');
 const prompt1 = EchoSpeak.buildPrompt({quest: q1, state: s, questData, voiceKeys});
 assert.equal(prompt1.phrase, 'A blue lamp, please.');
 assert.ok(voiceKeys.has(prompt1.voiceKey), 'load prompt resolves to a verified audio key: ' + prompt1.voiceKey);

 // Fruit quantity quest thanks prompt
 const fruitState = GameState.newTrip(questData, 'voyage-14-fruit');
 fruitState.phase = 'thanks';
 fruitState.dest = 'monkey';
 fruitState.memories.push({type: 'delivery', questId: 'voyage-14-fruit', person: 'monkey', color: 'two', item: 'apple'});
 const qFruit = questData.quests.find(q => q.id === 'voyage-14-fruit');
 const promptFruit = EchoSpeak.buildPrompt({quest: qFruit, state: fruitState, questData, voiceKeys});
 assert.equal(promptFruit.phrase, 'Two apples, please.');
 assert.ok(voiceKeys.has(promptFruit.voiceKey), 'fruit thanks prompt resolves to verified audio key: ' + promptFruit.voiceKey);

 // Transcript scoring (aliases & plural tolerance)
 const hit = EchoSpeak.scoreTranscript('two apples please', ['two', 'apple']);
 assert.equal(hit.matched, true);
 assert.deepEqual(hit.hits.sort(), ['apple', 'two']);
 const miss = EchoSpeak.scoreTranscript('hello world', ['blue', 'lamp']);
 assert.equal(miss.matched, false);

 // Waveform normalization
 const wave = EchoSpeak.normalizeLevels(new Uint8Array([128, 128, 220, 40, 128, 180, 128, 128]), 8);
 assert.equal(wave.length, 8);
 assert.ok(wave.every(v => v >= 0.14 && v <= 1), 'normalized waveform stays in [0.14, 1]');
 assert.ok(wave[2] > wave[0], 'louder samples produce taller bars');
}

// 3. BasketBuilder multi-item order, add/remove, exact & diff diagnostics, en/zh formatting
{
 const order = BasketBuilder.createOrder([{item: 'apple', count: 2}, {item: 'banana', count: 1}]);
 assert.equal(BasketBuilder.formatOrderEn(order, questData), 'Two apples and one banana, please.');
 assert.equal(BasketBuilder.formatOrderZh(order, questData), '两个苹果和一根香蕉');

 let basket = BasketBuilder.clearBasket();
 basket = BasketBuilder.addItem(basket, 'apple', 5);
 basket = BasketBuilder.addItem(basket, 'banana', 5);
 basket = BasketBuilder.addItem(basket, 'orange', 5);
 const partial = BasketBuilder.evaluateBasket(basket, order, questData);
 assert.equal(partial.exact, false);
 assert.equal(partial.missing.length, 1);
 assert.equal(partial.missing[0].item, 'apple');
 assert.equal(partial.missing[0].diff, 1);
 assert.equal(partial.extra.length, 1);
 assert.equal(partial.extra[0].item, 'orange');
 assert.ok(partial.zhHint.includes('还差'), 'zhHint explains missing item');
 assert.ok(partial.zhHint.includes('多放了'), 'zhHint explains extra item');

 basket = BasketBuilder.removeItem(basket, 'orange');
 basket = BasketBuilder.addItem(basket, 'apple', 5);
 const exact = BasketBuilder.evaluateBasket(basket, order, questData);
 assert.equal(exact.exact, true);
 assert.equal(exact.missing.length, 0);
 assert.equal(exact.extra.length, 0);

 // Verify prototype voices exist in manifest
 for(const round of BasketBuilder.DEFAULT_PROTOTYPE_ROUNDS){
  for(const key of round.voices){
   assert.ok(voiceKeys.has(key), 'prototype basket voice exists in manifest: ' + key);
  }
 }
}

// 4. SceneSearch generalized preposition search engine (in/on/under/next to)
{
 const scene = SceneSearch.DEFAULT_PROTOTYPE_SCENE;
 for(let i = 0; i < scene.rounds.length; i++){
  const session = SceneSearch.createSession(scene, i);
  assert.equal(session.hasContrasts, true, 'round ' + i + ' has both item and preposition contrasts');
  assert.ok(voiceKeys.has(session.voiceKey), 'round ' + i + ' uses verified audio key: ' + session.voiceKey);
 }

 // Preposition error attribution vs independent success
 let s0 = SceneSearch.createSession(scene, 0); // target: blue lamp under table
 assert.equal(SceneSearch.formatClueEn(s0.target, scene, questData), 'Find the lamp under the table!');
 assert.equal(SceneSearch.formatClueZh(s0.target, scene, questData), '找找在桌子下面的灯！');

 // Pick same item (lamp) in wrong preposition (on-table) -> errorType='preposition'
 const pickWrong = SceneSearch.inspectSpot(s0, 'on-table');
 const wrongSubmit = SceneSearch.submitHeld(pickWrong.session, scene, questData);
 assert.equal(wrongSubmit.ok, false);
 assert.equal(wrongSubmit.evaluation.errorType, 'preposition');
 assert.equal(wrongSubmit.evaluation.itemMatched, true);
 assert.equal(wrongSubmit.evaluation.prepositionMatched, false);

 // Pick correct spot -> completes round, preserves firstAttempt evidence
 const pickRight = SceneSearch.inspectSpot(wrongSubmit.session, 'under-table');
 const rightSubmit = SceneSearch.submitHeld(pickRight.session, scene, questData);
 assert.equal(rightSubmit.ok, true);
 assert.equal(rightSubmit.session.completed, true);
 assert.equal(rightSubmit.session.firstAttempt.level, 'incorrect', 'firstAttempt evidence is not overwritten by retry');
}

console.log('PASS: phase2 listenOnly persistence, EchoSpeak prompt/waveform/scoring, BasketBuilder multi-item diagnostics, and SceneSearch preposition engine');
