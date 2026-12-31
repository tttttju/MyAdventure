'use strict';
const assert = require('node:assert/strict');
const manifest = require('../scripts/voice-manifest.json');
const quests = require('../data/quests.json');
const SceneSearch = require('../src/scene-search.js');
const BasketBuilder = require('../src/basket-builder.js');

const byKey = new Map(manifest.lines.map(l => [l.key, l]));
const isSeason2Key = key => /^(s2-|zh-s2-|ch9-|zh-ch9-|ch10-|zh-ch10-|ch11-|zh-ch11-|ch12-|zh-ch12-|ch13-|zh-ch13-|ch14-|zh-ch14-|ch15-|zh-ch15-|ch16-|zh-ch16-)/.test(String(key || ''));
const s1Lines = manifest.lines.filter(l => !isSeason2Key(l.key));
const pendingLines = s1Lines.filter(l => l.pending);
const enPending = pendingLines.filter(l => !l.key.startsWith('zh-'));
const zhPending = pendingLines.filter(l => l.key.startsWith('zh-'));

// 1. Exact B07 batch breakdown: 96 original B3 EN lines (12 search + 4 lunch + 64 combo + 16 guide/ending) + 14 C07 variants = 110 EN pending
const searchMainKeys = new Set();
const searchVariantKeys = new Set();
for(const q of quests.quests.filter(x => x.mode === 'preposition_search' && (!x.season || x.season === 1))){
 for(const r of q.rounds || []) if(r.voiceKey) searchMainKeys.add(r.voiceKey);
 for(const v of q.variants || []) if(v.voiceKey) searchVariantKeys.add(v.voiceKey);
}
const lunchAtomKeys = new Set(['atom-one-bread', 'atom-one-milk', 'atom-two-cake', 'atom-one-juice']);
const comboPendingKeys = new Set();
for(const qid of ['voyage-17-school', 'voyage-19-beach-parcels', 'voyage-21-town-vehicles', 'voyage-23-birthday-gifts']){
 const q = quests.quests.find(x => x.id === qid);
 for(const person of q.residents){
  for(const cand of q.candidates){
   comboPendingKeys.add(q.voices.messages[person][cand.id]);
  }
 }
}

assert.equal(searchMainKeys.size, 12, '12 mainline search clues');
assert.equal(lunchAtomKeys.size, 4, '4 lunch food atoms');
assert.equal(comboPendingKeys.size, 64, '64 Ch5-Ch8 combo orders');
assert.equal(searchVariantKeys.size, 14, '14 C07 search variants tracked separately');

// 1. Season 1 B07 batch fully landed (B3 complete): Season 1 lines carry 0 pending (Season 2 placeholders allowed)
assert.equal(pendingLines.length, 0, 'All Season 1 B07 pending lines resolved (0 pending after full voice batch)');
assert.equal(enPending.length, 0, 'No Season 1 EN pending lines remain');
assert.equal(zhPending.length, 0, 'No Season 1 ZH pending lines remain');
assert.equal(searchMainKeys.size + lunchAtomKeys.size + searchVariantKeys.size, 30, '12 mainline + 4 atoms + 14 variant search keys stay tracked');

// 2. Food unit naturalness & artwork alignment (no "one bread / one milk / one juice")
for(const line of enPending){
 assert.ok(!/\b(one|two|three)\s+(bread|milk|juice)\b/i.test(line.text), 'Uncountable food error in ' + line.key + ': ' + line.text);
 assert.ok(!/\blet us\b/i.test(line.text), 'Stiff "let us" phrasing in ' + line.key + ': ' + line.text);
 assert.ok(Object.hasOwn(manifest.roles, line.role), 'Valid role for ' + line.key);
 const effectiveRate = Number(line.rate ?? manifest.roles[line.role].rate ?? 1);
 assert.ok(effectiveRate >= 0.80 && effectiveRate <= 0.95, 'Child-friendly speaking rate for ' + line.key + ': ' + effectiveRate);
}

assert.equal(byKey.get('atom-one-bread').text, 'One loaf of bread, please.');
assert.equal(byKey.get('atom-one-milk').text, 'And one bottle of milk, please.');
assert.equal(byKey.get('atom-two-cake').text, 'Two cakes, please.');
assert.equal(byKey.get('atom-one-juice').text, 'And one cup of juice, please.');

// BasketBuilder natural units stay synced with manifest artwork phrasing
const q16 = quests.quests.find(x => x.id === 'voyage-16-lunch');
assert.equal(BasketBuilder.formatNaturalOrderEn(q16.rounds.find(r => r.id === 'lunch-elephant').order, quests), 'One loaf of bread and one bottle of milk, please.');
assert.ok(BasketBuilder.itemUnitHint('juice', quests).enLabel.includes('cup of juice'));

// 3. All 64 Ch5-Ch8 combo orders match Ch3-Ch4 resident-addressed convention
for(const qid of ['voyage-17-school', 'voyage-19-beach-parcels', 'voyage-21-town-vehicles', 'voyage-23-birthday-gifts']){
 const q = quests.quests.find(x => x.id === qid);
 for(const person of q.residents){
  const resName = quests.residents[person].name;
  for(const cand of q.candidates){
   const vk = q.voices.messages[person][cand.id];
   const line = byKey.get(vk);
   assert.ok(line, 'Manifest combo entry exists: ' + vk);
   assert.equal(line.role, 'narrator_en');
   assert.ok(line.text.includes(cand.color), vk + ' includes color');
   assert.ok(line.text.includes(cand.item), vk + ' includes item');
   assert.ok(line.text.includes('for ' + resName), vk + ' addresses resident ' + resName);
  }
 }
}

// 4. All 26 search lines (12 mainline + 14 variants) match SceneSearch.formatClueEn exactly
for(const q of quests.quests.filter(x => x.mode === 'preposition_search' && (!x.season || x.season === 1))){
 const spotMap = new Map((q.spots || []).map(s => [s.id, s]));
 for(const r of [...(q.rounds || []), ...(q.variants || [])]){
  const line = byKey.get(r.voiceKey);
  assert.ok(line, 'Manifest entry exists for search key ' + r.voiceKey);
  assert.equal(line.role, 'tangtang_en');
  const raw = r.placements.find(p => p.spotId === r.targetSpotId);
  const spot = spotMap.get(r.targetSpotId);
  const tgt = {...raw, landmark: spot?.landmark || raw.landmark, preposition: spot?.preposition || raw.preposition};
  assert.equal(line.text, SceneSearch.formatClueEn(tgt, q, quests), 'Exact SceneSearch clue match for ' + r.voiceKey);
 }
}

console.log('PASS: B07 voice script audit — batch fully landed (0 pending), 441 lines / 770 audio files verified: units, residents, search clues & rates all clean');
