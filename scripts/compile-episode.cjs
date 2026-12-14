#!/usr/bin/env node
'use strict';
/**
 * Declarative Episode Compiler for Moonlight Post (Chapters 3-8 scale-out).
 * Validates all words against data/starters-vocab.json and compiles a single
 * compact blueprint into quests.json, voice-manifest.json, and art-manifest.json fragments.
 *
 * Usage:
 *   node scripts/compile-episode.cjs data/episodes/ch3-ep1-blueprint.json --dry-run
 */
const fs = require('node:fs');
const path = require('node:path');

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

if(require.main === module){
 const file = process.argv[2];
 if(!file){
  console.error('Usage: node scripts/compile-episode.cjs <blueprint.json> [--dry-run] [--out <file>]');
  process.exit(1);
 }
 const bp = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
 const compiled = compileBlueprint(bp);
 const outIdx = process.argv.indexOf('--out');
 if(outIdx >= 0 && process.argv[outIdx + 1]){
  fs.writeFileSync(path.resolve(process.argv[outIdx + 1]), JSON.stringify(compiled, null, 2) + '\n');
 }
 console.log('Compiled episode OK:', JSON.stringify(compiled.summary));
}

module.exports = {compileBlueprint};
