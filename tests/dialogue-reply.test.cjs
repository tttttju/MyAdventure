'use strict';
const assert = require('node:assert/strict');
const DialogueReply = require('../src/dialogue-reply.js');
const ChallengeModes = require('../src/challenge-modes.js');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');

// 1. Registered in ChallengeModes with proper flags & tally
const mode = ChallengeModes.get('dialogue_reply');
assert.ok(mode, 'dialogue_reply registered in ChallengeModes');
assert.equal(mode.isDialogueReply, true);
assert.equal(mode.usesPrototypeEngine, 'DialogueReply');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}, {id: 'c'}]}, {phase: 'dialogue', dialogueRound: 2}), '2 / 3 replies');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}]}, {phase: 'complete', dialogueRound: 0}), '2 / 2 replies');

// 2. Default prototype passes audit & covers all 6 communicative scenarios
const audit = DialogueReply.auditDialogueQuest(DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE);
assert.equal(audit.ok, true, 'DEFAULT_PROTOTYPE_DIALOGUE audit failed: ' + audit.errors.join(', '));
assert.equal(audit.totalCount, 6);

// 3. Validator catches invalid option count & missing correct option
const badCount = DialogueReply.validateRound({
 id: 'bad-1',
 promptEn: 'Hello!',
 correctOptionId: 'a',
 options: [{id: 'a', text: 'Hi!'}]
});
assert.equal(badCount.valid, false);

const badTarget = DialogueReply.validateRound({
 id: 'bad-2',
 promptEn: 'Hello!',
 correctOptionId: 'missing',
 options: [{id: 'a', text: 'Hi!'}, {id: 'b', text: 'Bye!'}]
});
assert.equal(badTarget.valid, false);

// 4. Semantic spoken reply matching (offline ASR hotwords, zero grading, tolerant apostrophes)
const r1 = DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE.rounds[0];
const r2 = DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE.rounds[1];
const r3 = DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE.rounds[2];
assert.ok(DialogueReply.buildReplyHints(r2).includes('worry'));

const hitHi = DialogueReply.matchSpokenReply('Hi Duck, hello!', r1);
assert.equal(hitHi.matched, true);
assert.equal(hitHi.isCorrect, true);
assert.equal(hitHi.optionId, 'opt-hi');

const hitWorry = DialogueReply.matchSpokenReply("Don't worry, it's okay", r2);
assert.equal(hitWorry.matched, true);
assert.equal(hitWorry.isCorrect, true);
assert.equal(hitWorry.optionId, 'opt-dont-worry');

const hitWrong = DialogueReply.matchSpokenReply('Goodbye see you', r1);
assert.equal(hitWrong.matched, true);
assert.equal(hitWrong.isCorrect, false);

const hitMeToo = DialogueReply.matchSpokenReply('Yes me too!', r3);
assert.equal(hitMeToo.matched, true);
assert.equal(hitMeToo.isCorrect, true);

// 5. Audio evidence binding & submission evaluation (tap vs offline_asr)
let s1 = DialogueReply.createSession(DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE, 0);
const unheard = DialogueReply.submitReply(DialogueReply.selectOption(s1, 'opt-hi', 'tap'));
assert.equal(unheard.ok, true);
assert.equal(unheard.evaluation.level, 'excluded');
assert.equal(unheard.evaluation.exclusionReason, 'not_heard');

s1 = {...s1, heard: true, plays: 1, audioStatus: 'completed', audioSource: 'mp3'};
const wrongReply = DialogueReply.submitReply(DialogueReply.selectOption(s1, 'opt-bye', 'tap'));
assert.equal(wrongReply.ok, false);
assert.equal(wrongReply.evaluation.level, 'incorrect');

const okAsr = DialogueReply.submitReply(DialogueReply.selectOption(s1, 'opt-hi', 'offline_asr'));
assert.equal(okAsr.ok, true);
assert.equal(okAsr.evaluation.level, 'independent');
assert.equal(okAsr.evaluation.replyMethod, 'offline_asr');

// 6. Assessment integration + privacy strip check
const obs = Assessment.evaluateDialogueTrial({
 ...okAsr.evaluation,
 questId: 'voyage-dlg-sim',
 challengeId: 'dlg-proto-1-hello',
 trialId: 'trial-dlg-1'
}, null);
assert.ok(obs && obs.mode === 'dialogue_reply' && obs.level === 'independent');
const ev = Assessment.analyzeWordEvidence(obs, vocab);
assert.ok(ev.words.some(w => w.word === 'hello' && w.tested === true && w.correct === true));
const cleaned = Assessment.stripPrivacyFields(obs);
assert.equal(cleaned.transcript, undefined);
assert.equal(cleaned.rawAudio, undefined);

// 7. GameState startDelivery supports dialogue_reply
const fakeQ = {id: 'voyage-dlg-sim', mode: 'dialogue_reply', item: 'hat', residents: ['duck'], rounds: DialogueReply.DEFAULT_PROTOTYPE_DIALOGUE.rounds};
const started = GameState.startDelivery(GameState.fresh(quests), fakeQ);
assert.equal(started.phase, 'dialogue');
assert.equal(started.dialogueRound, 0);
assert.deepEqual(started.dialogueProgress, {});

console.log('PASS: P43 DialogueReply engine, semantic ASR matching, audio binding, assessment & state tests');
