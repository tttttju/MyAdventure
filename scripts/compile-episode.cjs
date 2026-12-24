#!/usr/bin/env node
'use strict';
/**
 * Declarative Episode Compiler v2 for Moonlight Post (Chapters 3-8 scale-out).
 * Supports classic combo_delivery (color/dimension/quantity/sealed/upriver),
 * multi_basket (Ch4.2 combo orders with atomic phrase audio), and
 * preposition_search (Ch5-6 in/on/under/next to hidden-object scenes).
 * Validates every teaching word against data/starters-vocab.json.
 *
 * Usage:
 *   node scripts/compile-episode.cjs data/episodes/ch3-ep1-blueprint.json --dry-run
 *   node scripts/compile-episode.cjs data/episodes/ch4-ep2-lunch-blueprint.json --dry-run
 *   node scripts/compile-episode.cjs data/episodes/ch3-ep1-blueprint.json --apply
 */
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const vocab = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/starters-vocab.json'), 'utf8'));

function assertStarters(word, context, errors){
 const key = String(word || '').toLowerCase().trim();
 if(!Object.prototype.hasOwnProperty.call(vocab.words, key)){
  errors.push('Non-Starters vocabulary "' + word + '" in ' + context);
 }
}

function residentManifestEntry(r, idx, region){
 const base = {
  id: r.id,
  name: r.name,
  zhName: r.zhName,
  place: r.place || r.name,
  art: 'assets/art/' + r.id + '.webp',
  mapPos: r.mapPos || [28 + idx * 24, 38 + (idx % 2) * 14],
  pin: r.pin || {landscape: [28 + idx * 24, 30 + (idx % 2) * 14], portrait: [24 + idx * 26, 36 + (idx % 2) * 16]},
  vocabWord: r.vocabWord || r.id,
  inStarters: true
 };
 if(r.region || region) base.region = r.region || region;
 return base;
}

function buildModifierPhrase(color, item){
 if(color.quantity){
  const plural = Number(color.count) > 1;
  const noun = (plural ? (item.plural || item.name + 's') : item.name).toLowerCase();
  const en = color.name[0].toUpperCase() + color.name.slice(1).toLowerCase() + ' ' + noun + ', please.';
  const measure = item.measure || '个';
  const countZh = String(color.zhName || '').includes(measure)
   ? color.zhName
   : String(color.zhName || '').replace('个', measure);
  const zh = '信里要' + countZh + item.zhName + '。';
  return {en, zh};
 }
 if(color.dimension){
  const article = item.plural ? '' : (['a','e','i','o','u'].includes(color.id[0]) ? 'An ' : 'A ');
  const phrase = article + color.id + ' ' + item.name.toLowerCase() + ', please.';
  return {
   en: phrase[0].toUpperCase() + phrase.slice(1),
   zh: '信里要' + color.zhName + '的' + item.zhName + '。'
  };
 }
 const article = item.plural ? '' : (['a','e','i','o','u'].includes(color.id[0]) ? 'An ' : 'A ');
 const phrase = article + color.id + ' ' + item.name + ', please.';
 return {
  en: phrase[0].toUpperCase() + phrase.slice(1),
  zh: '信里要' + color.zhName + '色的' + item.zhName + '。'
 };
}

function compileMultiBasket(bp, errors){
 if(!Array.isArray(bp?.rounds) || !bp.rounds.length) errors.push('multi_basket requires rounds');
 const numWords = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five'};
 for(const r of bp.residents || []) assertStarters(r.vocabWord || r.id, 'resident:' + r.id, errors);
 for(const item of bp.targetItems || []) assertStarters(item.vocabWord || item.id, 'item:' + item.id, errors);
 for(const round of bp.rounds || []){
  for(const part of round.order || []){
   assertStarters(part.item, 'round:' + round.id + ':item', errors);
   const nw = numWords[part.count];
   if(nw) assertStarters(nw, 'round:' + round.id + ':count', errors);
  }
 }
 if(errors.length) throw new Error(errors.join('\n'));

 const artEntries = [];
 const voiceLines = [];
 for(const r of bp.residents){
  artEntries.push({
   key: r.id, kind: 'sprite', aspect: '1:1', max_size: 512, remove_bg: true,
   prompt: 'Handmade needle-felted wool miniature ' + r.id + ' character, warm storybook moonlight glow, friendly expression, clean silhouette, pure white background'
  });
  voiceLines.push(
   {key: r.id, role: 'tangtang_en', text: r.name + '.'},
   {key: r.id + '-thanks', role: r.voiceRole || 'narrator_en', text: r.thanksText || 'Yum! Thank you for our lunch!'}
  );
 }
 // Atomic item + number phrases (no combinatorial audio explosion!)
 for(const item of bp.targetItems){
  artEntries.push({
   key: 'one-' + item.id, kind: 'sprite', aspect: '1:1', max_size: 512, remove_bg: true,
   prompt: 'Handmade needle-felted wool miniature ' + (item.artNoun || item.name) + ' in a tiny woven basket, warm storybook lighting, pure white background'
  });
  for(const count of bp.counts || [1, 2]){
   const word = numWords[count] || String(count);
   const noun = count > 1 ? (item.plural || item.name + 's') : item.name;
   voiceLines.push({
    key: 'atom-' + word + '-' + item.id,
    role: 'narrator_en',
    text: word[0].toUpperCase() + word.slice(1) + ' ' + noun + '.'
   });
  }
 }

 const quest = {
  id: bp.questId,
  episodeId: bp.episodeId,
  name: bp.name,
  entryLabel: bp.entryLabel || ('Open ' + bp.name),
  mode: 'multi_basket',
  ...(bp.region ? {region: bp.region} : {}),
  quantity: true,
  tallyUnit: bp.tallyUnit || 'baskets',
  item: bp.targetItems[0].id,
  residents: bp.residents.map(r => r.id),
  shelf: bp.targetItems.map(i => i.id),
  rounds: bp.rounds.map(round => ({
   id: round.id,
   resident: round.resident,
   order: round.order,
   atomicVoices: (round.order || []).map(part => 'atom-' + (numWords[part.count] || part.count) + '-' + part.item)
  })),
  mailCopy: bp.mailCopy || [bp.name, 'Listen and pack every item into the basket.', '听听需要几份食物，放进野餐篮。'],
  completeCopy: bp.completeCopy || ['Lunch delivered!', 'Everyone loves their warm lunch basket!', '大家的午餐篮都送到啦！']
 };

 return {
  quest,
  residents: bp.residents.map((r, idx) => residentManifestEntry(r, idx, bp.region)),
  items: bp.targetItems.map(item => ({
   id: item.id, name: item.name, ...(item.plural ? {plural: item.plural} : {}),
   ...(item.measure ? {measure: item.measure} : {}),
   zhName: item.zhName, vocabWord: item.vocabWord || item.id, inStarters: true,
   art: 'assets/art/one-' + item.id + '.webp'
  })),
  colors: [],
  afterQuestId: bp.afterQuestId || null,
  voiceLines,
  artEntries,
  summary: {
   questId: quest.id,
   mode: quest.mode,
   residents: quest.residents.length,
   rounds: quest.rounds.length,
   voiceLines: voiceLines.length,
   artEntries: artEntries.length
  }
 };
}

function compilePrepositionSearch(bp, errors){
 if(!Array.isArray(bp?.landmarks) || !bp.landmarks.length) errors.push('preposition_search requires landmarks');
 if(!Array.isArray(bp?.rounds) || !bp.rounds.length) errors.push('preposition_search requires rounds');
 for(const item of bp.targetItems || []) assertStarters(item.vocabWord || item.id, 'item:' + item.id, errors);
 for(const lm of bp.landmarks || []) assertStarters(lm.vocabWord || lm.id, 'landmark:' + lm.id, errors);
 for(const prep of bp.prepositions || []) assertStarters(String(prep).replace('_', ' '), 'preposition:' + prep, errors);
 if(errors.length) throw new Error(errors.join('\n'));

 const voiceLines = [];
 const artEntries = [];
 for(const item of bp.targetItems){
  artEntries.push({
   key: item.id, kind: 'sprite', aspect: '1:1', max_size: 512, remove_bg: true,
   prompt: 'Handmade needle-felted wool miniature ' + (item.artNoun || item.name) + ', warm cottage moonlight glow, pure white background'
  });
 }
 for(const round of bp.rounds){
  const prepText = String(round.preposition || 'on').replace('_', ' ');
  voiceLines.push({
   key: bp.questId + '-' + round.id,
   role: 'tangtang_en',
   text: 'Find the ' + round.item + ' ' + prepText + ' the ' + round.landmark + '!'
  });
 }

 const quest = {
  id: bp.questId,
  episodeId: bp.episodeId,
  name: bp.name,
  entryLabel: bp.entryLabel || ('Open ' + bp.name),
  mode: 'preposition_search',
  item: bp.targetItems[0].id,
  residents: (bp.residents || []).map(r => r.id),
  landmarks: Object.fromEntries(bp.landmarks.map(l => [l.id, {id: l.id, name: l.name, zhName: l.zhName}])),
  spots: bp.spots || [],
  rounds: bp.rounds.map(round => ({...round, voiceKey: bp.questId + '-' + round.id})),
  mailCopy: bp.mailCopy || [bp.name, 'Look in, on, under, and next to each spot.', '找找屋里的各个位置。'],
  completeCopy: bp.completeCopy || ['Found them all!', 'Everything is ready for the festival!', '所有物件都找到啦！']
 };

 return {
  quest,
  residents: (bp.residents || []).map((r, idx) => residentManifestEntry(r, idx, bp.region)),
  items: bp.targetItems.map(item => ({
   id: item.id, name: item.name, zhName: item.zhName,
   vocabWord: item.vocabWord || item.id, inStarters: true,
   art: 'assets/art/' + item.id + '.webp'
  })),
  colors: [],
  afterQuestId: bp.afterQuestId || null,
  voiceLines,
  artEntries,
  summary: {
   questId: quest.id,
   mode: quest.mode,
   landmarks: bp.landmarks.length,
   rounds: quest.rounds.length,
   voiceLines: voiceLines.length,
   artEntries: artEntries.length
  }
 };
}

function compileBlueprint(bp){
 const errors = [];
 if(!bp?.questId) errors.push('Missing questId');
 if(!bp?.episodeId) errors.push('Missing episodeId');
 if(!Array.isArray(bp?.targetItems) || !bp.targetItems.length) errors.push('Missing targetItems');

 if(bp?.mode === 'multi_basket') return compileMultiBasket(bp, errors);
 if(bp?.mode === 'preposition_search') return compilePrepositionSearch(bp, errors);

 if(!Array.isArray(bp?.residents) || bp.residents.length < 2) errors.push('Need at least 2 residents');
 if(!Array.isArray(bp?.colors) || bp.colors.length < 2) errors.push('Need at least 2 colors');

 for(const r of bp.residents || []) assertStarters(r.vocabWord || r.id, 'resident:' + r.id, errors);
 for(const item of bp.targetItems || []) assertStarters(item.vocabWord || item.id, 'item:' + item.id, errors);
 for(const c of [...(bp.colors || []), ...(bp.distractorColors || [])]) assertStarters(c.vocabWord || c.id, 'color:' + c.id, errors);

 if(errors.length) throw new Error(errors.join('\n'));

 const allColors = [...bp.colors, ...(bp.distractorColors || [])];
 const candidates = [];
 const artEntries = [];
 const voiceLines = [];
 const messages = {};
 const answers = {};
 const destinations = {};
 const thanks = {};

 for(const r of bp.residents){
  messages[r.id] = {};
  destinations[r.id] = bp.region === 'upriver' ? ('dock-' + r.id) : r.id;
  thanks[r.id] = r.id + '-thanks';
  artEntries.push({
   key: r.id,
   kind: 'sprite',
   aspect: '1:1',
   max_size: 512,
   remove_bg: true,
   prompt: 'Handmade needle-felted wool miniature ' + r.id + ' character, warm storybook moonlight glow, friendly expression, clean silhouette, pure white background'
  });
  voiceLines.push(
   {key: destinations[r.id], role: 'tangtang_en', text: r.name + '.'},
   {key: r.id + '-thanks', role: r.voiceRole || 'narrator_en', text: r.thanksText || ('Thank you! See you at the festival!')}
  );
 }

 for(const color of allColors){
  for(const item of bp.targetItems){
   const id = color.id + '-' + item.id;
   candidates.push({id, color: color.id, item: item.id, art: 'assets/art/' + id + '.webp'});
   artEntries.push({
    key: id,
    kind: 'sprite',
    aspect: '1:1',
    max_size: 512,
    remove_bg: true,
    prompt: 'Handmade needle-felted wool miniature ' + color.id + ' ' + (item.artNoun || item.name) + ', warm matte felt texture, consistent silhouette, pure white background'
   });
  }
 }

 for(const color of bp.colors){
  for(const item of bp.targetItems){
   const id = color.id + '-' + item.id;
   const {en: spoken, zh: zhAnswer} = buildModifierPhrase(color, item);
   answers[id] = 'zh-' + id;
   voiceLines.push({
    key: 'zh-' + id,
    role: 'tangtang_zh',
    text: zhAnswer
   });
   for(const r of bp.residents){
    const lineKey = r.id + '-' + id;
    messages[r.id][id] = lineKey;
    voiceLines.push({
     key: lineKey,
     role: r.voiceRole || 'narrator_en',
     text: spoken
    });
   }
  }
 }

 const quest = {
  id: bp.questId,
  episodeId: bp.episodeId,
  name: bp.name,
  entryLabel: bp.entryLabel || ('Open ' + bp.name.toLowerCase()),
  mode: 'combo_delivery',
  ...(bp.region ? {region: bp.region} : {}),
  ...(bp.uniqueOrders ? {uniqueOrders: true} : {}),
  ...(bp.sealed ? {sealed: true} : {}),
  ...(bp.quantity ? {quantity: true} : {}),
  ...(bp.tallyUnit ? {tallyUnit: bp.tallyUnit} : {}),
  ...(bp.stamp ? {stamp: bp.stamp} : {}),
  ...(bp.previewLabel ? {previewLabel: bp.previewLabel} : {}),
  ...(bp.nextQuest ? {nextQuest: bp.nextQuest} : {}),
  item: bp.targetItems[0].id,
  residents: bp.residents.map(r => r.id),
  colors: bp.colors.map(c => c.id),
  ...(!bp.uniqueOrders ? {targetItems: bp.targetItems.map(i => i.id)} : {}),
  candidates,
  voices: {
   messages, answers, destinations, thanks,
   load: bp.quantity ? 'fruit-load' : 'combo-load',
   zhLoad: bp.quantity ? 'zh-fruit-load' : 'zh-combo-load'
  },
  ...(bp.loadCopy ? {loadCopy: bp.loadCopy} : {}),
  mailCopy: bp.mailCopy || [bp.name, 'Listen carefully and pack the right parcel.', '听听新邻居需要什么包裹。'],
  completeCopy: bp.completeCopy || ['All parcels delivered!', 'New friends upriver are ready!', '上游的新朋友都收到包裹了！']
 };

 return {
  quest,
  residents: bp.residents.map((r, idx) => residentManifestEntry(r, idx, bp.region)),
  items: bp.targetItems.map(item => ({
   id: item.id,
   name: item.name,
   ...(item.plural ? {plural: item.plural} : {}),
   ...(item.measure ? {measure: item.measure} : {}),
   zhName: item.zhName,
   vocabWord: item.vocabWord || item.id,
   inStarters: true,
   art: 'assets/art/' + bp.colors[0].id + '-' + item.id + '.webp'
  })),
  colors: allColors.map(color => ({
   id: color.id,
   name: color.name,
   zhName: color.zhName,
   vocabWord: color.vocabWord || color.id,
   inStarters: true,
   ...(color.dimension ? {dimension: true} : {}),
   ...(color.quantity ? {quantity: true, count: color.count} : {}),
   pigment: color.pigment || '#c9ad7b'
  })),
  afterQuestId: bp.afterQuestId || null,
  voiceLines,
  artEntries,
  summary: {
   questId: quest.id,
   mode: quest.mode,
   residents: quest.residents.length,
   candidates: candidates.length,
   voiceLines: voiceLines.length,
   artEntries: artEntries.length
  }
 };
}

function mergeCompiled(compiled, targets){
 const questsData = JSON.parse(JSON.stringify(targets.questsData));
 const voiceManifest = JSON.parse(JSON.stringify(targets.voiceManifest));
 const artManifest = JSON.parse(JSON.stringify(targets.artManifest));
 const added = {residents: 0, items: 0, colors: 0, quests: 0, voiceLines: 0, artEntries: 0};

 for(const r of compiled.residents || []){
  if(!questsData.residents[r.id]){ questsData.residents[r.id] = r; added.residents++; }
 }
 for(const item of compiled.items || []){
  if(!questsData.items[item.id]){ questsData.items[item.id] = item; added.items++; }
 }
 for(const color of compiled.colors || []){
  if(!questsData.colors[color.id]){ questsData.colors[color.id] = color; added.colors++; }
 }
 if(!questsData.quests.some(q => q.id === compiled.quest.id)){
  questsData.quests.push(compiled.quest);
  added.quests++;
 }
 if(compiled.afterQuestId){
  const prev = questsData.quests.find(q => q.id === compiled.afterQuestId);
  if(prev && !prev.nextQuest) prev.nextQuest = compiled.quest.id;
 }

 const existingVoiceKeys = new Set((voiceManifest.lines || []).map(l => l.key));
 for(const line of compiled.voiceLines || []){
  if(!existingVoiceKeys.has(line.key)){
   voiceManifest.lines.push(line);
   existingVoiceKeys.add(line.key);
   added.voiceLines++;
  }
 }

 const existingArtKeys = new Set((artManifest.assets || []).map(a => a.key));
 for(const entry of compiled.artEntries || []){
  if(!existingArtKeys.has(entry.key)){
   artManifest.assets.push(entry);
   existingArtKeys.add(entry.key);
   added.artEntries++;
  }
 }

 return {questsData, voiceManifest, artManifest, added};
}

if(require.main === module){
 const file = process.argv[2];
 if(!file){
  console.error('Usage: node scripts/compile-episode.cjs <blueprint.json> [--dry-run] [--apply] [--out <file>]');
  process.exit(1);
 }
 const bp = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
 const compiled = compileBlueprint(bp);
 const outIdx = process.argv.indexOf('--out');
 if(outIdx >= 0 && process.argv[outIdx + 1]){
  fs.writeFileSync(path.resolve(process.argv[outIdx + 1]), JSON.stringify(compiled, null, 2) + '\n');
 }
 if(process.argv.includes('--apply')){
  const questsPath = path.join(ROOT, 'data/quests.json');
  const voicePath = path.join(ROOT, 'scripts/voice-manifest.json');
  const artPath = path.join(ROOT, 'scripts/art-manifest.json');
  const merged = mergeCompiled(compiled, {
   questsData: JSON.parse(fs.readFileSync(questsPath, 'utf8')),
   voiceManifest: JSON.parse(fs.readFileSync(voicePath, 'utf8')),
   artManifest: JSON.parse(fs.readFileSync(artPath, 'utf8'))
  });
  fs.writeFileSync(questsPath, JSON.stringify(merged.questsData, null, 2) + '\n');
  fs.writeFileSync(voicePath, JSON.stringify(merged.voiceManifest, null, 2) + '\n');
  fs.writeFileSync(artPath, JSON.stringify(merged.artManifest, null, 2) + '\n');
  const rebuilt = spawnSync(process.execPath, [path.join(ROOT, 'scripts/build-local-data.cjs')], {stdio: 'inherit'});
  if(rebuilt.status !== 0) process.exit(rebuilt.status || 1);
  console.log('Applied episode to manifests & rebuilt local-data.js:', JSON.stringify(merged.added));
 } else {
  console.log('Compiled episode OK:', JSON.stringify(compiled.summary));
 }
}

module.exports = {compileBlueprint, mergeCompiled, buildModifierPhrase};
