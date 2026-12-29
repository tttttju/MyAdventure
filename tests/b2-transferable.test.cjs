'use strict';
const assert = require('node:assert/strict');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');
const voiceManifest = require('../scripts/voice-manifest.json');
const SceneSearch = require('../src/scene-search.js');
const BasketBuilder = require('../src/basket-builder.js');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');

const voiceMap = new Map(voiceManifest.lines.map(l => [l.key, l]));
const pendingVoiceKeys = new Set(voiceManifest.lines.filter(l => l.pending).map(l => l.key));

// ==========================================================================
// B04 & B05: Exhaustive validation of all 4 SceneSearch quests (12 rounds + 9 variants)
// ==========================================================================
const searchQuestIds = [
 'voyage-18-cottage-search',
 'voyage-20-beach-actions',
 'voyage-22-street-errands',
 'voyage-24-festival-finale'
];

let totalAuditedRounds = 0;
let totalAuditedVariants = 0;
let totalPendingVoicesReported = 0;
let totalSharedArtGapsReported = 0;

for(const qid of searchQuestIds){
 const q = quests.quests.find(item => item.id === qid);
 assert.ok(q, 'Quest exists: ' + qid);
 const audit = SceneSearch.auditSceneQuest(q, quests, {voiceManifestMap: voiceMap, pendingVoiceKeys});
 assert.equal(audit.valid, true, qid + ' passes all contrast, anti-leak, physical & voice-text checks: ' + JSON.stringify(audit));
 assert.equal(audit.roundResults.length, 3, qid + ' has 3 mainline rounds');
 assert.ok(audit.variantResults.length >= 2, qid + ' has >= 2 transferable variants');
 for(const r of [...audit.roundResults, ...audit.variantResults]){
  assert.equal(r.hasContrasts, true, qid + '/' + r.roundId + ' has full contrasts');
  assert.equal(r.hasRepeatedFeatureLeak, false, qid + '/' + r.roundId + ' has ZERO repeated-feature leak');
 }
 totalAuditedRounds += audit.roundResults.length;
 totalAuditedVariants += audit.variantResults.length;
 totalPendingVoicesReported += audit.gaps.pendingVoices.length;
 totalSharedArtGapsReported += audit.gaps.sharedArt.length;
}

assert.equal(totalAuditedRounds, 12, 'All 12 mainline search rounds audited clean');
assert.ok(totalAuditedVariants >= 9, 'All transferable variants audited clean');
assert.equal(totalPendingVoicesReported, totalAuditedRounds + totalAuditedVariants, 'Audit accurately flags all mainline + variant pending search voice clips awaiting B3');
assert.ok(totalSharedArtGapsReported > 0, 'Audit accurately surfaces shared pose art gaps for action/guest/street rounds');

// B04 negative guard: invalid physical spot (e.g. unknown under-shelf) rejected cleanly!
{
 const q18 = quests.quests.find(q => q.id === 'voyage-18-cottage-search');
 const badCottage = SceneSearch.validateRound({
  id: 'bad-spot',
  targetSpotId: 'under-shelf',
  placements: [
   {spotId: 'under-shelf', item: 'clock', art: 'assets/art/clock.webp'},
   {spotId: 'on-table', item: 'clock', art: 'assets/art/clock.webp'}
  ]
 }, q18, quests);
 assert.equal(badCottage.valid, false);
 assert.ok(badCottage.errors.some(e => e.includes('unknown_spot:under-shelf')));

 // DOM placement order shuffles across sessions (target NOT pinned to index 0!) & snapshot preserves order
 const positions = new Set();
 for(let i = 0; i < 60; i++){
  const s = SceneSearch.createSession(q18, 0);
  positions.add(s.placements.findIndex(p => p.spotId === s.target.spotId));
 }
 assert.equal(positions.size, 4, 'Search target DOM order randomizes across all 4 slots');

 const vSess = SceneSearch.createVariantSession(q18, 'cottage-clock-on-table');
 assert.equal(vSess.isVariant, true);
 assert.equal(SceneSearch.formatClueEn(vSess.target, q18, quests), 'Find the clock on the table!');
 const snap = SceneSearch.snapshotSession(vSess);
 const restored = SceneSearch.createVariantSession(q18, 'cottage-clock-on-table', snap);
 assert.deepEqual(restored.placementOrder, vSess.placementOrder, 'Reload restores exact shuffled DOM placement order');
}

// B05 negative guard: Beach swim on sand or land action in sea rejected cleanly!
{
 const q20 = quests.quests.find(q => q.id === 'voyage-20-beach-actions');
 const badBeach = SceneSearch.validateRound({
  id: 'bad-swim-on-sand',
  targetSpotId: 'sand-left',
  placements: [
   {spotId: 'sand-left', item: 'ball', resident: 'duck', action: 'swim', art: 'assets/art/duck.webp'},
   {spotId: 'sea-left', item: 'ball', resident: 'dog', action: 'run', art: 'assets/art/dog.webp'}
  ]
 }, q20, quests);
 assert.equal(badBeach.valid, false);
 assert.ok(badBeach.errors.includes('invalid_swim_spot:sand-left'));
 assert.ok(badBeach.errors.includes('land_action_in_sea:sea-left'));
}

// ==========================================================================
// B06: Multi-basket order-independence, missing, extra, wrong qty & natural units
// ==========================================================================
{
 const q16 = quests.quests.find(q => q.id === 'voyage-16-lunch');
 const monkeyOrder = q16.rounds.find(r => r.resident === 'monkey').order; // 2 apples, 1 banana

 // 1. Order-independence: reversed or interleaved basket order is ALWAYS exact!
 for(const perm of [['apple', 'apple', 'banana'], ['banana', 'apple', 'apple'], ['apple', 'banana', 'apple']]){
  const res = BasketBuilder.evaluateBasket(perm, monkeyOrder, quests);
  assert.equal(res.exact, true, 'Order ' + perm.join(',') + ' must be exact');
  assert.equal(res.errorKind, 'none');
 }

 // 2. 少一样 (missing banana completely)
 const missItem = BasketBuilder.evaluateBasket(['apple', 'apple'], monkeyOrder, quests);
 assert.equal(missItem.exact, false);
 assert.equal(missItem.errorKind, 'missing_item');
 assert.equal(missItem.missing[0].item, 'banana');
 assert.equal(missItem.stepHints.length, 2, 'Provides two-step retry breakdown');

 // 3. 多一份 (extra milk added)
 const extraItem = BasketBuilder.evaluateBasket(['apple', 'apple', 'banana', 'milk'], monkeyOrder, quests);
 assert.equal(extraItem.exact, false);
 assert.equal(extraItem.errorKind, 'extra_item');
 assert.equal(extraItem.extra[0].item, 'milk');

 // 4. 数量错误 (under-count: 1 apple + 1 banana; over-count: 3 apples + 1 banana)
 const shortQty = BasketBuilder.evaluateBasket(['apple', 'banana'], monkeyOrder, quests);
 assert.equal(shortQty.exact, false);
 assert.equal(shortQty.errorKind, 'wrong_quantity');
 assert.equal(shortQty.missing[0].item, 'apple');
 assert.equal(shortQty.missing[0].diff, 1);

 const overQty = BasketBuilder.evaluateBasket(['apple', 'apple', 'apple', 'banana'], monkeyOrder, quests);
 assert.equal(overQty.exact, false);
 assert.equal(overQty.errorKind, 'wrong_quantity');
 assert.equal(overQty.extra[0].item, 'apple');
 assert.equal(overQty.extra[0].diff, 1);

 // 5. Natural unit expressions & visual unit hints for bread, milk, cake, juice (aligned to artwork)
 const eleOrder = q16.rounds.find(r => r.resident === 'elephant').order;
 assert.equal(BasketBuilder.formatNaturalOrderEn(eleOrder, quests), 'One loaf of bread and one bottle of milk, please.');
 assert.equal(BasketBuilder.itemUnitHint('bread', quests).zhLabel, '1个面包');
 assert.equal(BasketBuilder.itemUnitHint('milk', quests).zhLabel, '1瓶牛奶');
 assert.equal(BasketBuilder.itemUnitHint('juice', quests).enLabel, 'a cup of juice');
 assert.equal(BasketBuilder.itemUnitHint('cake', quests).enLabel, 'a small cake');
}

// ==========================================================================
// Checkpoint B2: Known same-question vs Novel pairing statistics separation
// ==========================================================================
{
 const now = '2026-12-29T02:00:00.000Z';
 const st = GameState.fresh(quests, 'zero');
 st.observations = [
  // First encounter of "yellow jacket" -> novel (independent)
  {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', word: 'yellow jacket', trialId: 'b2-1', time: now},
  // Re-encounter of exact same "yellow jacket" -> known (independent)
  {recordVersion: 2, skill: 'listen', mode: 'combo_delivery', level: 'independent', word: 'yellow jacket', trialId: 'b2-2', time: now},
  // Variant search round (new pairing) -> novel (incorrect)
  {recordVersion: 2, skill: 'listen', mode: 'preposition_search', level: 'incorrect', word: 'on table', isVariant: true, trialId: 'b2-3', time: now}
 ];
 const rep = Assessment.buildReportSummary(st, quests, vocab);
 assert.equal(rep.familiarity.novel.numerator, 1);
 assert.equal(rep.familiarity.novel.denominator, 2);
 assert.equal(rep.familiarity.known.numerator, 1);
 assert.equal(rep.familiarity.known.denominator, 1);
 const exp = Assessment.buildExportReport(st, quests, vocab, '2026-12-29');
 assert.deepEqual(exp.reportMeta.familiarity, rep.familiarity);
}

console.log('PASS: B04/B05 all 12 search rounds + 9 variants 0% leak & gap audit, B06 multi-basket diagnostics/units, Checkpoint B2 known-vs-novel stats');
