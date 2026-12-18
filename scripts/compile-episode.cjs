#!/usr/bin/env node
'use strict';
/**
 * Declarative Episode Compiler for Moonlight Post (Chapters 3-8 scale-out).
 * Validates all words against data/starters-vocab.json and compiles a single
 * compact blueprint into quests.json, voice-manifest.json, and art-manifest.json fragments.
 *
 * Usage:
 *   node scripts/compile-episode.cjs data/episodes/ch3-ep1-blueprint.json --dry-run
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

function compileBlueprint(bp){
 const errors = [];
 if(!bp?.questId) errors.push('Missing questId');
 if(!bp?.episodeId) errors.push('Missing episodeId');
 if(!Array.isArray(bp?.residents) || bp.residents.length < 2) errors.push('Need at least 2 residents');
 if(!Array.isArray(bp?.targetItems) || !bp.targetItems.length) errors.push('Missing targetItems');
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
  destinations[r.id] = r.id;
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
   {key: r.id, role: 'tangtang_en', text: r.name + '.'},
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
   const article = item.plural ? '' : (['a','e','i','o','u'].includes(color.id[0]) ? 'An ' : 'A ');
   const phrase = article + color.id + ' ' + item.name + ', please.';
   const spoken = phrase[0].toUpperCase() + phrase.slice(1);
   answers[id] = 'zh-' + id;
   voiceLines.push({
    key: 'zh-' + id,
    role: 'tangtang_zh',
    text: '信里要' + color.zhName + '色的' + item.zhName + '。'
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
  item: bp.targetItems[0].id,
  residents: bp.residents.map(r => r.id),
  colors: bp.colors.map(c => c.id),
  targetItems: bp.targetItems.map(i => i.id),
  candidates,
  voices: {
   messages, answers, destinations, thanks,
   load: 'combo-load', zhLoad: 'zh-combo-load'
  },
  mailCopy: bp.mailCopy || [bp.name, 'Listen carefully and pack the right parcel.', '听听新邻居需要什么包裹。'],
  completeCopy: bp.completeCopy || ['All parcels delivered!', 'New friends upriver are ready!', '上游的新朋友都收到包裹了！']
 };

  return {
   quest,
   residents: bp.residents.map((r, idx) => ({
    id: r.id,
    name: r.name,
    zhName: r.zhName,
    place: r.place,
    art: 'assets/art/' + r.id + '.webp',
    mapPos: r.mapPos || [28 + idx * 24, 38 + (idx % 2) * 14],
    pin: r.pin || {landscape: [28 + idx * 24, 30 + (idx % 2) * 14], portrait: [24 + idx * 26, 36 + (idx % 2) * 16]},
    vocabWord: r.vocabWord || r.id,
    inStarters: true
   })),
   items: bp.targetItems.map(item => ({
    id: item.id,
    name: item.name,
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
    pigment: color.pigment || '#c9ad7b'
   })),
   afterQuestId: bp.afterQuestId || null,
   voiceLines,
   artEntries,
   summary: {
    questId: quest.id,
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

 module.exports = {compileBlueprint, mergeCompiled};
