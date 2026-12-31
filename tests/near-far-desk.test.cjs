'use strict';
const assert = require('node:assert/strict');
const NearFarDesk = require('../src/near-far-desk.js');
const ChallengeModes = require('../src/challenge-modes.js');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');

// 1. Registered in ChallengeModes with proper flags & tally
const mode = ChallengeModes.get('near_far_desk');
assert.ok(mode, 'near_far_desk registered in ChallengeModes');
assert.equal(mode.isNearFarDesk, true);
assert.equal(mode.usesPrototypeEngine, 'NearFarDesk');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}, {id: 'c'}]}, {phase: 'desk', deskRound: 2}), '2 / 3 tasks');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}]}, {phase: 'complete', deskRound: 0}), '2 / 2 tasks');

// 2. Default prototype desk passes anti-leak audit
const audit = NearFarDesk.auditDeskQuest(NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(audit.ok, true, 'DEFAULT_PROTOTYPE_DESK audit failed: ' + audit.errors.join(', '));
assert.equal(audit.totalCount, 8);

// 3. Anti-leak validator catches incomplete contrasts & repeated-feature leaks
const badIncomplete = NearFarDesk.validateRound({
 id: 'bad-1',
 taskKind: 'demonstrative_sort',
 instruction: 'pick_up',
 targetSpotId: 'a',
 spots: [
  {id: 'a', zone: 'near', count: 1, item: 'book'},
  {id: 'b', zone: 'far', count: 2, item: 'book'}
 ]
});
assert.equal(badIncomplete.valid, false, 'Must reject diagonal-only pair lacking zone/number contrast');
assert.ok(badIncomplete.errors.includes('incomplete_demonstrative_contrasts'));

const badLeak = NearFarDesk.validateRound({
 id: 'bad-leak',
 taskKind: 'demonstrative_sort',
 instruction: 'pick_up',
 targetSpotId: 't',
 spots: [
  {id: 't', zone: 'near', count: 2, item: 'book'},
  {id: 'n1', zone: 'near', count: 1, item: 'book'},
  {id: 'f2', zone: 'far', count: 2, item: 'book'}
 ]
});
assert.equal(badLeak.valid, false, 'Must reject repeated-feature leak when target is unique max combo');
assert.ok(badLeak.errors.includes('repeated_feature_leak'));

// 4. OPPO Pencil pressure & touch stroke width calculation
const lightPen = NearFarDesk.strokeWidthForPointer('pen', 0.15, 6);
const heavyPen = NearFarDesk.strokeWidthForPointer('pen', 0.9, 6);
const touchBrush = NearFarDesk.strokeWidthForPointer('touch', 0.5, 6);
const mouseBrush = NearFarDesk.strokeWidthForPointer('mouse', 0.5, 6);
assert.ok(heavyPen > lightPen, `OPPO Pencil heavy stroke (${heavyPen}) should be wider than light stroke (${lightPen})`);
assert.ok(touchBrush > lightPen, 'Touch brush should stay generous for small fingers');
assert.equal(mouseBrush, 6);

// 5. Demonstrative sorting: distance vs number error attribution + audio evidence binding
let s1 = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 0, null, {questData: quests});
// Unheard submission freezes as excluded (not_heard)
const unheardRes = NearFarDesk.submitSession(NearFarDesk.selectSpot(s1, 'far-plural'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(unheardRes.ok, true);
assert.equal(unheardRes.evaluation.level, 'excluded');
assert.equal(unheardRes.evaluation.exclusionReason, 'not_heard');

// Heard submission with wrong distance (near-plural instead of far-plural)
s1 = {...s1, heard: true, plays: 1, audioStatus: 'completed', audioSource: 'mp3'};
const wrongDist = NearFarDesk.submitSession(NearFarDesk.selectSpot(s1, 'near-plural'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(wrongDist.ok, false);
assert.equal(wrongDist.evaluation.errorType, 'distance');
assert.equal(wrongDist.evaluation.level, 'incorrect');
assert.ok(wrongDist.zhFeedback.includes('数量对啦'));

// Heard submission with wrong number (far-single instead of far-plural)
const wrongNum = NearFarDesk.submitSession(NearFarDesk.selectSpot(s1, 'far-single'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(wrongNum.ok, false);
assert.equal(wrongNum.evaluation.errorType, 'number');
assert.ok(wrongNum.zhFeedback.includes('远近选对啦'));

// Exact independent first try
const exactDemo = NearFarDesk.submitSession(NearFarDesk.selectSpot(s1, 'far-plural'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(exactDemo.ok, true);
assert.equal(exactDemo.evaluation.level, 'independent');
assert.equal(exactDemo.evaluation.eligible, true);

// Open instruction updates openedSpotIds
let s2 = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 1, null, {questData: quests});
s2 = {...s2, heard: true, plays: 1, audioStatus: 'completed'};
s2 = NearFarDesk.selectSpot(s2, 'near-single-bag');
assert.deepEqual(s2.openedSpotIds, ['near-single-bag']);
const openRes = NearFarDesk.submitSession(s2, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(openRes.ok, true);
assert.equal(openRes.evaluation.level, 'independent');

// 6. Sketchbook: tick, cross, bidirectional line, colour & undo/clear
let sTick = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 2, null, {questData: quests});
sTick = {...sTick, heard: true, plays: 1, audioStatus: 'completed'};
sTick = NearFarDesk.applySketchMark(sTick, {
 regionId: 'r-blue-ruler',
 markType: 'tick',
 pointerType: 'pen',
 pressure: 0.72,
 stroke: {pointerType: 'pen', color: 'blue', points: [{x: 15, y: 20, p: 0.6}, {x: 24, y: 30, p: 0.8}]}
});
assert.equal(sTick.lastInputType, 'pen');
const tickRes = NearFarDesk.submitSession(sTick, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(tickRes.ok, true);
assert.equal(tickRes.evaluation.inputType, 'pen');
assert.equal(tickRes.evaluation.level, 'independent');

// Undo removes mark
const undone = NearFarDesk.undoSketch(sTick);
assert.equal(Object.keys(undone.markedRegions).length, 0);

// Bidirectional line (to -> from also passes!)
let sLine = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 3, null, {questData: quests});
sLine = {...sLine, heard: true, plays: 1, audioStatus: 'completed'};
sLine = NearFarDesk.connectLine(sLine, 'to-duck', 'from-red-hat', null, 'touch', 0.5);
const lineRes = NearFarDesk.submitSession(sLine, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(lineRes.ok, true);
assert.equal(lineRes.evaluation.inputType, 'touch');

// Colour: wrong colour -> color errorType; right colour -> independent
let sCol = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 4, null, {questData: quests});
sCol = {...sCol, heard: true, plays: 1, audioStatus: 'completed'};
sCol = NearFarDesk.selectColor(sCol, 'red');
sCol = NearFarDesk.applySketchMark(sCol, {regionId: 'c-clock', markType: 'colour', color: 'red'});
const wrongCol = NearFarDesk.submitSession(sCol, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(wrongCol.ok, false);
assert.equal(wrongCol.evaluation.errorType, 'color');

sCol = NearFarDesk.selectColor(sCol, 'yellow');
sCol = NearFarDesk.applySketchMark(sCol, {regionId: 'c-clock', markType: 'colour', color: 'yellow'});
const okCol = NearFarDesk.submitSession(sCol, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(okCol.ok, true);

// 7. Count & Add + Can/Can't
let sAdd = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 5, null, {questData: quests});
sAdd = {...sAdd, heard: true, plays: 1, audioStatus: 'completed'};
// Pick 4 before adding 2 items -> add_count error
const earlyNum = NearFarDesk.submitSession(NearFarDesk.selectNumber(sAdd, 4), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(earlyNum.ok, false);
assert.equal(earlyNum.evaluation.errorType, 'add_count');
sAdd = NearFarDesk.addCounterItem(NearFarDesk.addCounterItem(sAdd));
assert.equal(sAdd.deskCount, 4);
const okAdd = NearFarDesk.submitSession(NearFarDesk.selectNumber(sAdd, 4), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(okAdd.ok, true);
assert.equal(okAdd.evaluation.level, 'independent');

let sCan = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 6, null, {questData: quests});
sCan = {...sCan, heard: true, plays: 1, audioStatus: 'completed'};
const wrongCan = NearFarDesk.submitSession(NearFarDesk.selectCanAnswer(sCan, 'no'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(wrongCan.ok, false);
const okCan = NearFarDesk.submitSession(NearFarDesk.selectCanAnswer(sCan, 'yes'), NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(okCan.ok, true);

// 8. Spell tiles
let sSpell = NearFarDesk.createSession(NearFarDesk.DEFAULT_PROTOTYPE_DESK, 7, null, {questData: quests});
sSpell = {...sSpell, heard: true, plays: 1, audioStatus: 'completed'};
sSpell = NearFarDesk.placeTile(sSpell, 0); // b
sSpell = NearFarDesk.placeTile(sSpell, 1); // o
sSpell = NearFarDesk.placeTile(sSpell, 4); // p (wrong)
sSpell = NearFarDesk.placeTile(sSpell, 3); // k
const wrongSpell = NearFarDesk.submitSession(sSpell, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(wrongSpell.ok, false);
assert.equal(wrongSpell.evaluation.errorType, 'spelling');
assert.ok(wrongSpell.zhFeedback.includes('第 3 个字母'));

sSpell = NearFarDesk.removeSlotTile(sSpell, 2);
sSpell = NearFarDesk.removeSlotTile(sSpell, 2);
sSpell = NearFarDesk.placeTile(sSpell, 2); // o
sSpell = NearFarDesk.placeTile(sSpell, 3); // k
assert.equal(NearFarDesk.currentSpelledWord(sSpell), 'book');
const okSpell = NearFarDesk.submitSession(sSpell, NearFarDesk.DEFAULT_PROTOTYPE_DESK, quests);
assert.equal(okSpell.ok, true);

// 9. UK / US dual accent word substitution (rubber <-> eraser, colour <-> color)
assert.equal(NearFarDesk.displayWordForAccent('rubber', 'en-GB'), 'rubber');
assert.equal(NearFarDesk.displayWordForAccent('rubber', 'en-US'), 'eraser');
assert.equal(
 NearFarDesk.formatPromptEn({promptEn: 'Pick up that rubber and colour the paper!'}, quests, 'en-US'),
 'Pick up that eraser and color the paper!'
);

// 10. Assessment integration & GameState startDelivery support
const obs = Assessment.evaluateDeskTrial({
 ...exactDemo.evaluation,
 questId: 'voyage-test-desk',
 challengeId: 'desk-demo-1',
 trialId: 'trial-desk-1'
}, null);
assert.ok(obs, 'Assessment.evaluateDeskTrial produces valid observation');
assert.equal(obs.mode, 'near_far_desk');
assert.equal(obs.level, 'independent');
const evidence = Assessment.analyzeWordEvidence(obs, vocab);
assert.ok(evidence.words.some(w => w.word === 'those' && w.tested === true && w.correct === true), 'Contrasted demonstrative tracked as tested');
assert.ok(evidence.words.some(w => w.word === 'book' && w.exposureOnly === true), 'Uncontrasted shared item stays exposureOnly');

const fakeQuest = {id: 'voyage-desk-sim', mode: 'near_far_desk', item: 'book', residents: ['duck'], rounds: NearFarDesk.DEFAULT_PROTOTYPE_DESK.rounds};
const baseState = GameState.fresh(quests);
const started = GameState.startDelivery(baseState, fakeQuest);
assert.equal(started.phase, 'desk');
assert.equal(started.deskRound, 0);
assert.deepEqual(started.deskProgress, {});

console.log('PASS: P31 NearFarDesk engine, OPPO Pencil pressure, anti-leak validation, assessment & state tests');
