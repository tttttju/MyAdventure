'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {compileBlueprint, mergeCompiled} = require('../scripts/compile-episode.cjs');

const bp = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/episodes/ch3-ep1-blueprint.json'), 'utf8'));
const compiled = compileBlueprint(bp);
assert.equal(compiled.quest.id, 'voyage-9-upriver-docks');
assert.equal(compiled.quest.residents.length, 3);
assert.equal(compiled.quest.candidates.length, 12, '4 colors x 3 target items = 12 candidates');
assert.equal(compiled.artEntries.length, 15, '3 residents + 12 item sprites');
assert.ok(compiled.voiceLines.some(l => l.key === 'monkey-yellow-bag' && l.text === 'A yellow bag, please.'));
assert.ok(compiled.voiceLines.some(l => l.key === 'zh-yellow-bag' && l.text === '信里要黄色的书包。'));

// Test idempotent incremental merge against real manifests (in memory, no disk writes).
const realTargets = {
 questsData: JSON.parse(fs.readFileSync(path.join(__dirname, '../data/quests.json'), 'utf8')),
 voiceManifest: JSON.parse(fs.readFileSync(path.join(__dirname, '../scripts/voice-manifest.json'), 'utf8')),
 artManifest: JSON.parse(fs.readFileSync(path.join(__dirname, '../scripts/art-manifest.json'), 'utf8'))
};
const firstMerge = mergeCompiled(compiled, realTargets);
assert.equal(firstMerge.added.residents, 0, 'Reuses Monkey, Elephant, Giraffe from the playable chapter');
assert.equal(firstMerge.added.items, 1, 'Adds only new item "box", preserving existing bag/hat');
assert.equal(firstMerge.added.colors, 0, 'Preserves all existing colors');
assert.equal(firstMerge.added.quests, 1, 'Adds voyage-9-upriver-docks');
assert.ok(firstMerge.added.artEntries < compiled.artEntries.length, 'Deduplicates already-existing art entries (e.g. yellow-bag, red-hat)');
assert.ok(firstMerge.added.voiceLines < compiled.voiceLines.length, 'Deduplicates already-existing voice lines (e.g. zh-yellow-bag)');

const secondMerge = mergeCompiled(compiled, firstMerge);
assert.deepEqual(secondMerge.added, {residents: 0, items: 0, colors: 0, quests: 0, voiceLines: 0, artEntries: 0}, 'Second merge must be strictly idempotent');

assert.throws(
 () => compileBlueprint({...bp, targetItems: [{id: 'spaceship', name: 'spaceship', zhName: '飞船', vocabWord: 'spaceship'}]}),
 /Non-Starters vocabulary/,
 'Compiler must reject out-of-syllabus vocabulary'
);
console.log('PASS: episode compiler generates valid quest/voice/art bundles, merges idempotently, and guards Starters vocab');
