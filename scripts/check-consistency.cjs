'use strict';
const fs = require('node:fs');
const path = require('node:path');
const data = require('../data/quests.json');
const story = require('../data/story.json');
const vocab = require('../data/starters-vocab.json');
const art = require('./art-manifest.json');
const voices = require('./voice-manifest.json');
const index = require('../assets/voice/index.json');
const root = path.resolve(__dirname, '..');
const errors = [];
const artPaths = new Set(art.assets.map(asset => 'assets/art/' + asset.key + '.webp'));
const voiceKeys = new Set(voices.lines.map(line => line.key));
const questIds = new Set(data.quests.map(quest => quest.id));

function checkAsset(file, keys, key) {
 if (!keys.has(key)) errors.push('Missing manifest entry: ' + key);
 const stat = fs.statSync(path.join(root, file), {throwIfNoEntry:false});
 if (!stat?.isFile() || !stat.size) errors.push('Missing or empty: ' + file);
}
function checkVoice(key) {
 const folders = key.startsWith('zh-') ? [''] : index.availableAccents.map(accent => accent + '/');
 for (const folder of folders) checkAsset('assets/voice/' + folder + key + '.mp3', voiceKeys, key);
}
function walk(value, visit, field = '') {
 if (Array.isArray(value)) value.forEach(child => walk(child, visit, field));
 else if (value && typeof value === 'object') {
  for (const [key, child] of Object.entries(value)) walk(child, visit, key);
 } else visit(value, field);
}
if (vocab.totalWords !== Object.keys(vocab.words).length) errors.push('Incorrect totalWords');
for (const [word, entry] of Object.entries(vocab.words)) {
 if (/[()]/.test(word) || word !== word.trim() || word !== entry.word.toLowerCase()) errors.push('Malformed word: ' + word);
}
walk(story, (value, field) => {
 if (['newVocab','reviewVocab'].includes(field) && !Object.hasOwn(vocab.words, value)) errors.push('Unknown vocabulary: ' + value);
 if (field === 'questId' && value && !questIds.has(value)) errors.push('Unknown quest: ' + value);
});
for (const chapter of story.chapters) for (const ep of chapter.episodes) {
 for (const part of [ep, ...(ep.segments || [])]) {
  if (part.status === 'playable' && !questIds.has(part.questId)) errors.push('Missing playable quest: ' + part.id);
 }
}
function checkArt(file) { checkAsset(file, artPaths, file); }
for (const group of [data.residents, data.items]) {
 for (const entry of Object.values(group)) checkArt(entry.art);
}
if (!questIds.has(data.startQuest)) errors.push('Unknown starting quest: ' + data.startQuest);
for (const quest of data.quests) {
 if (quest.nextQuest && !questIds.has(quest.nextQuest)) errors.push('Unknown next quest: ' + quest.nextQuest);
 walk(quest.art || {}, checkArt);
 for (const candidate of quest.candidates || []) checkArt(candidate.art);
 walk(quest.voices || {}, checkVoice);
 if (['all_residents','review_single'].includes(quest.mode)) {
  for (const person of quest.residents) for (const color of quest.colors) {
   for (const key of [person, person + '-thanks', person + '-' + color, person + '-' + color + '-' + quest.item, 'zh-' + color + '-' + quest.item]) checkVoice(key);
  }
 }
}
if (errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1; }
else console.log('PASS: story, quests, vocabulary and referenced voice/art files');
