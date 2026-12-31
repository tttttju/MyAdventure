'use strict';
const assert = require('node:assert/strict');
const WhoWhoseMail = require('../src/who-whose-mail.js');
const ChallengeModes = require('../src/challenge-modes.js');
const Assessment = require('../src/assessment.js');
const GameState = require('../src/state.js');
const quests = require('../data/quests.json');
const vocab = require('../data/starters-vocab.json');

// 1. Registered in ChallengeModes with proper flags & tally
const mode = ChallengeModes.get('who_whose_mail');
assert.ok(mode, 'who_whose_mail registered in ChallengeModes');
assert.equal(mode.isWhoWhose, true);
assert.equal(mode.usesPrototypeEngine, 'WhoWhoseMail');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}, {id: 'c'}]}, {phase: 'who_whose', mailRound: 2}), '2 / 3 letters');
assert.equal(mode.tally({rounds: [{id: 'a'}, {id: 'b'}]}, {phase: 'complete', mailRound: 0}), '2 / 2 letters');

// 2. Default prototype passes anti-leak audit & covers all 6 pronoun/family scenarios
const audit = WhoWhoseMail.auditMailQuest(WhoWhoseMail.DEFAULT_PROTOTYPE_MAIL);
assert.equal(audit.ok, true, 'DEFAULT_PROTOTYPE_MAIL audit failed: ' + audit.errors.join(', '));
assert.equal(audit.totalCount, 6);

// 3. Anti-leak validator catches missing pronoun contrast & repeated-feature leaks
const noContrast = WhoWhoseMail.validateRound({
 id: 'bad-no-contrast',
 taskKind: 'whose_lost',
 pronoun: 'his',
 targetMailboxId: 'a',
 mailboxes: [
  {id: 'a', group: 'boy', mood: 'happy'},
  {id: 'b', group: 'boy', mood: 'happy'}
 ]
});
assert.equal(noContrast.valid, false);
assert.ok(noContrast.errors.includes('missing_pronoun_group_contrast'));

const leaky = WhoWhoseMail.validateRound({
 id: 'bad-leak',
 taskKind: 'pronoun_deliver',
 pronoun: 'him',
 targetMailboxId: 't',
 mailboxes: [
  {id: 't', group: 'boy', mood: 'happy'},
  {id: 'b2', group: 'boy', mood: 'sad'},
  {id: 'g1', group: 'girl', mood: 'happy'}
 ]
});
assert.equal(leaky.valid, false);
assert.ok(leaky.errors.includes('repeated_feature_leak'));

// 4. Portrait SVG renders distinct text-free portraits for boy/girl/pair/team/grandma
for(const spec of [
 {role: 'boy', group: 'boy', mood: 'happy'},
 {role: 'girl', group: 'girl', mood: 'sad'},
 {role: 'pair', group: 'plural', mood: 'angry'},
 {role: 'team', group: 'team', mood: 'happy'},
 {role: 'grandma', group: 'girl', mood: 'happy', glasses: true}
]){
 const svg = WhoWhoseMail.portraitSvg(spec);
 assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'));
 assert.ok(!/<text\b/i.test(svg), 'Portrait SVG must stay 100% text-free for listenOnly');
}

// 5. Audio evidence binding + targeted error diagnostics (mood / gender / number / perspective)
let s1 = WhoWhoseMail.createSession(WhoWhoseMail.DEFAULT_PROTOTYPE_MAIL, 0);
const unheard = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s1, 'mb-boy-happy'));
assert.equal(unheard.ok, true);
assert.equal(unheard.evaluation.level, 'excluded');
assert.equal(unheard.evaluation.exclusionReason, 'not_heard');

s1 = {...s1, heard: true, plays: 1, audioStatus: 'completed', audioSource: 'mp3'};
const wrongMood = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s1, 'mb-boy-sad'));
assert.equal(wrongMood.ok, false);
assert.equal(wrongMood.evaluation.errorType, 'mood');
assert.ok(wrongMood.zhFeedback.includes('人称选对啦'));

const wrongGender = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s1, 'mb-girl-happy'));
assert.equal(wrongGender.ok, false);
assert.equal(wrongGender.evaluation.errorType, 'gender');
assert.ok(wrongGender.zhFeedback.includes('女生'));

const ok1 = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s1, 'mb-boy-happy'));
assert.equal(ok1.ok, true);
assert.equal(ok1.evaluation.level, 'independent');

// Round 2: whose + hers (test number error when picking plural theirs)
let s2 = WhoWhoseMail.createSession(WhoWhoseMail.DEFAULT_PROTOTYPE_MAIL, 1);
s2 = {...s2, heard: true, plays: 1, audioStatus: 'completed'};
const wrongNum = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s2, 'mb-theirs'));
assert.equal(wrongNum.ok, false);
assert.equal(wrongNum.evaluation.errorType, 'number');

// Round 4: perspective error (ours vs mine)
let s4 = WhoWhoseMail.createSession(WhoWhoseMail.DEFAULT_PROTOTYPE_MAIL, 3);
s4 = {...s4, heard: true, plays: 1, audioStatus: 'completed'};
const wrongPersp = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s4, 'mb-self-mine'));
assert.equal(wrongPersp.ok, false);
assert.equal(wrongPersp.evaluation.errorType, 'number');
const ok4 = WhoWhoseMail.submitMailbox(WhoWhoseMail.selectMailbox(s4, 'mb-team-ours'));
assert.equal(ok4.ok, true);
assert.equal(ok4.evaluation.level, 'independent');

// 6. Assessment integration tracks contrasted pronouns cleanly & keeps shared item exposureOnly
const obs = Assessment.evaluateWhoWhoseTrial({
 ...ok1.evaluation,
 questId: 'voyage-ww-sim',
 challengeId: 'ww-proto-1-he-him',
 trialId: 'trial-ww-1'
}, null);
assert.ok(obs && obs.mode === 'who_whose_mail' && obs.level === 'independent');
const ev = Assessment.analyzeWordEvidence(obs, vocab);
assert.ok(ev.words.some(w => w.word === 'him' && w.tested === true && w.correct === true), 'Contrasted pronoun him tracked as tested');
assert.ok(ev.words.some(w => w.word === 'happy' && w.tested === true && w.correct === true), 'Contrasted mood happy tracked as tested');
assert.ok(ev.words.some(w => w.word === 'hat' && w.exposureOnly === true), 'Shared item hat stays exposureOnly');

// 7. GameState startDelivery supports who_whose_mail
const fakeQ = {id: 'voyage-ww-sim', mode: 'who_whose_mail', item: 'hat', residents: ['duck'], rounds: WhoWhoseMail.DEFAULT_PROTOTYPE_MAIL.rounds};
const started = GameState.startDelivery(GameState.fresh(quests), fakeQ);
assert.equal(started.phase, 'who_whose');
assert.equal(started.mailRound, 0);
assert.deepEqual(started.mailProgress, {});

console.log('PASS: P41 WhoWhoseMail engine, pronoun/possessive contrasts, portraits, anti-leak validation, assessment & state tests');
