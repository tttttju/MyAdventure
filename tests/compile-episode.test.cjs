'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {compileBlueprint} = require('../scripts/compile-episode.cjs');

const bp = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/episodes/ch3-ep1-blueprint.json'), 'utf8'));
const compiled = compileBlueprint(bp);
assert.equal(compiled.quest.id, 'voyage-9-upriver-docks');
assert.equal(compiled.quest.residents.length, 3);
assert.equal(compiled.quest.candidates.length, 12, '4 colors x 3 target items = 12 candidates');
assert.equal(compiled.artEntries.length, 15, '3 residents + 12 item sprites');
assert.ok(compiled.voiceLines.some(l => l.key === 'monkey-yellow-bag' && l.text === 'A yellow bag, please.'));
assert.ok(compiled.voiceLines.some(l => l.key === 'zh-yellow-bag' && l.text === '信里要黄色的书包。'));

assert.throws(
 () => compileBlueprint({...bp, targetItems: [{id: 'spaceship', name: 'spaceship', zhName: '飞船', vocabWord: 'spaceship'}]}),
 /Non-Starters vocabulary/,
 'Compiler must reject out-of-syllabus vocabulary'
);
console.log('PASS: episode compiler generates valid quest/voice/art bundles and guards Starters vocab');
