'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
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
const pendingVoices = new Set(voices.lines.filter(line => line.pending).map(line => line.key));
const questIds = new Set(data.quests.map(quest => quest.id));

function checkAsset(file, keys, key) {
 if (!keys.has(key)) errors.push('Missing manifest entry: ' + key);
 const stat = fs.statSync(path.join(root, file), {throwIfNoEntry:false});
 if (!stat?.isFile() || !stat.size) errors.push('Missing or empty: ' + file);
}
function checkVoice(key) {
 if (pendingVoices.has(key)) {
  if (!voiceKeys.has(key)) errors.push('Missing manifest entry: ' + key);
  return;
 }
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

// Flag image files that nothing references any more. Data paths and manifests are
// scanned as text; art loaded by bare key (crossing.js sprites, resident/item ids)
// is covered by the whitelist below.
const textFiles = [];
(function walkFiles(dir){
 for(const entry of fs.readdirSync(dir, {withFileTypes:true})){
  if(['.git','node_modules','tmp','android'].includes(entry.name)) continue;
  const full = path.join(dir, entry.name);
  if(entry.isDirectory()) walkFiles(full);
  else if(/\.(js|cjs|json|css|html|md|py)$/.test(entry.name) && entry.name !== '.art-lock.json') textFiles.push(full);
 }
})(root);
const referencedText = textFiles.map(f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } }).join('\n');
const dynamicKeys = new Set([
 ...Object.keys(data.residents), ...Object.keys(data.items), ...Object.keys(data.colors),
 'boat', 'postie', 'tangtang', 'jetty', 'winch', 'drawbridge', 'piling'
]);
for(const rel of ['assets', 'assets/art']) {
 for(const name of fs.readdirSync(path.join(root, rel))) {
  if(!name.endsWith('.webp')) continue;
  if(referencedText.includes(name)) continue;
  if(dynamicKeys.has(name.slice(0, -'.webp'.length))) continue;
  errors.push('Unreferenced asset: ' + rel + '/' + name);
 }
}

for (const group of [data.residents, data.items]) {
 for (const entry of Object.values(group)) checkArt(entry.art);
}
function checkCombo(quest) {
 const items = quest.targetItems || [...new Set(quest.candidates.map(c => c.item))];
 if (quest.targetItems && (new Set(items).size !== quest.residents.length ||
     new Set(quest.colors).size !== quest.residents.length || items.length !== quest.residents.length ||
     quest.colors.length !== quest.residents.length)) errors.push('Unbalanced mailbag: ' + quest.id);
 for (const item of items) for (const color of quest.colors) {
  const matches = quest.candidates.filter(c => c.item === item && c.color === color);
  if (matches.length !== 1) { errors.push('Expected one ' + color + ' ' + item + ' in ' + quest.id); continue; }
  const id = matches[0].id;
  if (!quest.voices.answers[id]) errors.push('Missing answer clue: ' + quest.id + '/' + id);
  for (const person of quest.residents) {
   if (!quest.voices.messages[person]?.[id]) errors.push('Missing request: ' + quest.id + '/' + person + '/' + id);
  }
 }
 for (const c of quest.candidates) {
  if (!data.items[c.item] || !data.colors[c.color]) errors.push('Unknown cargo: ' + quest.id + '/' + c.id);
 }
}
if (!questIds.has(data.startQuest)) errors.push('Unknown starting quest: ' + data.startQuest);
const actionCopy = data.ui?.actions || {};
const actionPatterns = Object.keys(data.ui?.patterns || {});
const actionWhitelist = new Set(['Slow', 'Open mailbag']);
for (const name of ['invite', 'previewInvite']) {
 const copy = data.ui?.[name];
 if (!copy || ['title', 'body', 'button', 'buttonEn'].some(field => typeof copy[field] !== 'string' || !copy[field])) {
  errors.push('Missing ui.' + name + ' copy fields');
 }
 if (copy?.voice) checkVoice(copy.voice);
}
const gameSource = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
for (const match of gameSource.matchAll(/choose\('([^']+)'/g)) {
 const label = match[1];
 if (actionCopy[label] || actionPatterns.some(prefix => label.startsWith(prefix)) || actionWhitelist.has(label)) continue;
 errors.push('Missing ui.actions Chinese label for choose(\'' + label + '\')');
}
for (const quest of data.quests) {
 if (quest.entryLabel && !actionCopy[quest.entryLabel]) errors.push('Missing ui.actions entryLabel for ' + quest.id + ': ' + quest.entryLabel);
}
// A preview quest may override invitation fields; an override is merged over the base copy, so blank is never valid.
for (const quest of data.quests) {
 if (!quest.ui?.invite) continue;
 for (const field of ['title', 'body', 'button', 'buttonEn']) {
  const value = quest.ui.invite[field];
  if (value === undefined) continue;
  if (typeof value !== 'string' || !value) errors.push('Invalid ui.invite.' + field + ' for ' + quest.id);
 }
}
const scaffold = data.ui?.scaffold;
if (!scaffold) errors.push('Missing ui.scaffold configuration');
else {
 if (!Number.isInteger(scaffold.fadeAfter) || scaffold.fadeAfter < 1) errors.push('Invalid ui.scaffold.fadeAfter');
 if (!scaffold.operations || typeof scaffold.operations !== 'object' || !Object.keys(scaffold.operations).length) {
  errors.push('Missing ui.scaffold.operations');
 }
 for (const [key, phases] of Object.entries(scaffold.operations || {})) {
  if (!Array.isArray(phases) || !phases.length || phases.some(phase => typeof phase !== 'string' || !phase)) {
   errors.push('Invalid ui.scaffold.operations.' + key);
  }
 }
 for (const key of Object.keys(scaffold.operations || {})) {
  if (typeof scaffold.labels?.[key] !== 'string' || !scaffold.labels[key]) errors.push('Missing ui.scaffold.labels.' + key);
 }
}
for (const quest of data.quests) {
 if (quest.nextQuest && !questIds.has(quest.nextQuest)) errors.push('Unknown next quest: ' + quest.nextQuest);
 walk(quest.art || {}, checkArt);
 for (const candidate of quest.candidates || []) checkArt(candidate.art);
 walk(quest.voices || {}, checkVoice);
 if (quest.mode === 'combo_delivery') checkCombo(quest);
 if (quest.mode === 'multi_basket') {
  for (const round of quest.rounds || []) {
   for (const part of round.order || []) {
    if (!data.items[part.item]) errors.push('Unknown multi_basket item: ' + quest.id + '/' + part.item);
   }
   for (const shelfItem of round.shelf || []) {
    if (!data.items[shelfItem]) errors.push('Unknown multi_basket shelf item: ' + quest.id + '/' + shelfItem);
   }
   for (const v of round.voices || []) checkVoice(v);
   if (round.zhAnswer) checkVoice(round.zhAnswer);
  }
 }
 if (quest.mode === 'preposition_search') {
  for (const round of [...(quest.rounds || []), ...(quest.variants || [])]) {
   if (round.voiceKey) checkVoice(round.voiceKey);
   for (const p of round.placements || []) {
    if (!data.items[p.item]) errors.push('Unknown preposition_search item: ' + quest.id + '/' + p.item);
    if (p.art) checkArt(p.art);
   }
  }
 }
 if (quest.mode === 'near_far_desk') {
  const NearFarDesk = require('../src/near-far-desk.js');
  const audit = NearFarDesk.auditDeskQuest(quest, data);
  if (!audit.ok) errors.push(...audit.errors.map(e => 'Invalid near_far_desk round: ' + quest.id + '/' + e));
  for (const round of quest.rounds || []) {
   if (round.voiceKey) checkVoice(round.voiceKey);
   if (round.art) checkArt(round.art);
   if (round.subjectArt) checkArt(round.subjectArt);
   for (const sp of round.spots || []) if (sp.art) checkArt(sp.art);
   for (const r of round.regions || []) if (r.art) checkArt(r.art);
  }
 }
 if (quest.mode === 'who_whose_mail') {
  const WhoWhoseMail = require('../src/who-whose-mail.js');
  const audit = WhoWhoseMail.auditMailQuest(quest);
  if (!audit.ok) errors.push(...audit.errors.map(e => 'Invalid who_whose_mail round: ' + quest.id + '/' + e));
  for (const round of quest.rounds || []) {
   if (round.voiceKey) checkVoice(round.voiceKey);
   if (round.itemArt) checkArt(round.itemArt);
   for (const mb of round.mailboxes || []) if (mb.art) checkArt(mb.art);
  }
 }
 if (quest.mode === 'dialogue_reply') {
  const DialogueReply = require('../src/dialogue-reply.js');
  const audit = DialogueReply.auditDialogueQuest(quest);
  if (!audit.ok) errors.push(...audit.errors.map(e => 'Invalid dialogue_reply round: ' + quest.id + '/' + e));
  for (const round of quest.rounds || []) {
   if (round.voiceKey) checkVoice(round.voiceKey);
   if (round.speakerArt) checkArt(round.speakerArt);
   for (const opt of round.options || []) if (opt.voiceKey) checkVoice(opt.voiceKey);
  }
 }
 if (['all_residents','review_single'].includes(quest.mode)) {
  for (const person of quest.residents) for (const color of quest.colors) {
   for (const key of [person, person + '-thanks', person + '-' + color, person + '-' + color + '-' + quest.item, 'zh-' + color + '-' + quest.item]) checkVoice(key);
  }
 }
}
// C01/C07: Validate learningTargets curriculum map (vocab alignment, valid contexts, voices & >=2 semantic contexts).
if (Array.isArray(data.learningTargets)) {
 const seenTargetIds = new Set();
 const questById = new Map(data.quests.map(q => [q.id, q]));
 for (const target of data.learningTargets) {
  if (!target.id || seenTargetIds.has(target.id)) errors.push('Duplicate or missing learningTarget id: ' + target.id);
  seenTargetIds.add(target.id);
  const base = String(target.baseWord || target.word || '').toLowerCase();
  if (!Object.hasOwn(vocab.words, base)) errors.push('learningTarget baseWord not in Starters vocab: ' + target.id + ' (' + base + ')');
  if (!questIds.has(target.firstQuest)) errors.push('learningTarget unknown firstQuest: ' + target.id + '/' + target.firstQuest);
  for (const cid of target.contexts || []) {
   if (!questIds.has(cid)) errors.push('learningTarget unknown context quest: ' + target.id + '/' + cid);
  }
  for (const vk of target.reusableVoices || []) checkVoice(vk);
  const hasMultipleContexts = (target.contexts || []).length >= 2 || (target.variants || []).length >= 1 || (target.knownPairings || []).length >= 2;
  if (!hasMultipleContexts && !(target.gaps || []).includes('single_context')) {
   errors.push('learningTarget has only 1 context without declaring single_context gap: ' + target.id);
  }
  // Verify search variant references exist in their context quests
  for (const cid of target.contexts || []) {
   const cq = questById.get(cid);
   if (cq?.mode === 'preposition_search') {
    const validIds = new Set([...(cq.rounds || []), ...(cq.variants || [])].map(r => r.id));
    for (const vid of target.variants || []) {
     if (!validIds.has(vid)) errors.push('learningTarget unknown search variant: ' + target.id + '/' + vid);
    }
   }
  }
 }
}
// The double-click entry reads data/local-data.js, so it must match the JSON sources.
const localData = spawnSync(process.execPath, [path.join(__dirname, 'build-local-data.cjs'), '--check'], {encoding: 'utf8'});
if(localData.status !== 0) errors.push('data/local-data.js is out of sync: run `node scripts/build-local-data.cjs`');
// Keep the offline 3D progress diorama data bundle in sync with tasks/todo.md & tasks/plan.md.
const progressData = spawnSync(process.execPath, [path.join(__dirname, 'build-progress-data.cjs'), '--check'], {encoding: 'utf8'});
if(progressData.status !== 0) errors.push('tasks/progress-data.js is out of sync: run `node scripts/build-progress-data.cjs`');
// Enforce 482/482 Starters vocabulary 3-tier coverage ledger (data/vocab-plan.json).
const vocabCoverage = require('./check-vocab-coverage.cjs');
const vocabReport = vocabCoverage.evaluateCoverage(vocabCoverage.loadDefaultInputs(root));
if(!vocabReport.ok) errors.push(...vocabReport.errors);
if(errors.length) { console.error([...new Set(errors)].join('\n')); process.exitCode = 1; }
else console.log(`PASS: story, quests, vocabulary (${vocabReport.liveTotal}/${vocabReport.totalStarters} live, ${vocabReport.scriptedTotal}/${vocabReport.totalStarters} scripted, ${vocabReport.plannedTotal}/${vocabReport.totalStarters} planned), referenced voice/art files and local-data bundle`);
