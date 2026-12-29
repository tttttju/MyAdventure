'use strict';
const assert = require('node:assert/strict');
const CaptainSpeech = require('../src/speech.js');
const EchoSpeak = require('../src/echo-speak.js');

// --- Destination matching (CaptainSpeech) ---
assert.equal(CaptainSpeech.matchDestination('Duck!', ['duck', 'bear']), 'duck');
assert.equal(CaptainSpeech.matchDestination('go to bear house', ['duck', 'bear']), 'bear');
assert.equal(CaptainSpeech.matchDestination('pear', ['duck', 'bear']), 'bear', 'Common child pronunciation alias should match when unambiguous');
assert.equal(CaptainSpeech.matchDestination('duck and bear', ['duck', 'bear']), null, 'Ambiguous utterance matching both candidates should not force a route');
assert.equal(CaptainSpeech.matchDestination('fog', ['bird', 'frog']), 'frog');
assert.equal(CaptainSpeech.matchDestination('hello there', ['bird', 'frog']), null);
assert.equal(CaptainSpeech.matchDestination('elefant please', ['monkey', 'elephant', 'giraffe']), 'elephant');
assert.equal(CaptainSpeech.matchDestination('munky', ['monkey', 'elephant', 'giraffe']), 'monkey');
assert.equal(CaptainSpeech.matchDestination('monkey and giraffe', ['monkey', 'elephant', 'giraffe']), null, 'Ambiguous 3-dock utterance must return null');
CaptainSpeech.registerAliases({panda: ['panda', 'pander']});
assert.equal(CaptainSpeech.matchDestination('pander', ['panda', 'tiger']), 'panda', 'Dynamic alias registration works for future chapters');

// --- D01: Expressive information sufficiency (EchoSpeak.evaluateExpressiveAttempt) ---
const redBagOrder = {kind: 'clothing', item: 'bag', attribute: 'red'};
const twoApplesOrder = {kind: 'fruit', item: 'apple', attribute: 'two', count: 2};
const twoPearsOrder = {kind: 'fruit', item: 'pear', attribute: 'two', count: 2};

// 1. Saying only "red" CANNOT count as complete "red bag"
{
 const res = EchoSpeak.evaluateExpressiveAttempt('red', redBagOrder);
 assert.equal(res.outcome, 'attribute_only', 'Only saying "red" must classify as attribute_only');
 assert.equal(res.sufficient, false);
 assert.equal(res.itemMatched, false);
 assert.equal(res.attributeMatched, true);
 assert.equal(res.needsFollowup, true);
 assert.equal(res.followupKind, 'item');
}

// 2. Ambiguous homophones ("bear" for pear, "read bag" for red bag, "to apples" for two apples) request confirmation instead of falsely grading or auto-completing
{
 const hom1 = EchoSpeak.evaluateExpressiveAttempt('two bear', twoPearsOrder);
 assert.equal(hom1.outcome, 'unconfirmed', 'Homophone "bear" for pear must stay unconfirmed and ask for confirmation');
 assert.equal(hom1.ambiguous, true);
 assert.equal(hom1.needsConfirmation, true);
 assert.equal(hom1.sufficient, false);
 assert.ok(hom1.ambiguousWords.includes('pear'));

 const hom2 = EchoSpeak.evaluateExpressiveAttempt('read bag', redBagOrder);
 assert.equal(hom2.outcome, 'unconfirmed', 'Homophone "read" for red must ask for confirmation');
 assert.equal(hom2.ambiguous, true);
 assert.equal(hom2.needsConfirmation, true);

 const hom3 = EchoSpeak.evaluateExpressiveAttempt('to apples', twoApplesOrder);
 assert.equal(hom3.outcome, 'unconfirmed', 'Homophone "to" for two must ask for confirmation');
 assert.equal(hom3.ambiguous, true);
 assert.equal(hom3.needsConfirmation, true);
}

// 3. Saying only "apples" classifies as item_only and triggers "How many?" follow-up
{
 const res = EchoSpeak.evaluateExpressiveAttempt('apples', twoApplesOrder);
 assert.equal(res.outcome, 'item_only', 'Only saying "apples" must classify as item_only');
 assert.equal(res.sufficient, false);
 assert.equal(res.itemMatched, true);
 assert.equal(res.attributeMatched, false);
 assert.equal(res.needsFollowup, true);
 assert.equal(res.followupKind, 'count');
 assert.equal(res.followupPromptEn, 'How many?');

 // Follow-up answer "two" completes via after_followup
 const fu = EchoSpeak.evaluateExpressiveAttempt({transcript: 'two', mode: 'followup', priorItemMatched: true}, twoApplesOrder);
 assert.equal(fu.outcome, 'after_followup');
 assert.equal(fu.sufficient, true);
 assert.equal(fu.itemMatched, true);
 assert.equal(fu.attributeMatched, true);
}

// 4. Full request: both without "please" and with "please" count as complete; "please" is tracked as bonus
{
 const plain = EchoSpeak.evaluateExpressiveAttempt('two apples', twoApplesOrder);
 assert.equal(plain.outcome, 'complete', 'Complete request must NOT require "please"');
 assert.equal(plain.sufficient, true);
 assert.equal(plain.polite, false);
 assert.equal(plain.source, 'auto_match');

 const polite = EchoSpeak.evaluateExpressiveAttempt('Two apples, please!', twoApplesOrder);
 assert.equal(polite.outcome, 'complete');
 assert.equal(polite.sufficient, true);
 assert.equal(polite.polite, true, 'Polite "please" is tracked separately as encouragement');

 const redBag = EchoSpeak.evaluateExpressiveAttempt('a red bag', redBagOrder);
 assert.equal(redBag.outcome, 'complete');
 assert.equal(redBag.sufficient, true);
}

// 5. Imitation, gesture, skip, and silence are cleanly separated
{
 const im = EchoSpeak.evaluateExpressiveAttempt({mode: 'imitation', source: 'imitation'}, twoApplesOrder);
 assert.equal(im.outcome, 'imitation');
 assert.equal(im.sufficient, false);

 const g = EchoSpeak.evaluateExpressiveAttempt({mode: 'gesture', source: 'gesture'}, twoApplesOrder);
 assert.equal(g.outcome, 'gesture');
 assert.equal(g.sufficient, false);

 const sk = EchoSpeak.evaluateExpressiveAttempt({mode: 'skip'}, twoApplesOrder);
 assert.equal(sk.outcome, 'unconfirmed');
 assert.equal(sk.skipped, true);

 const silent = EchoSpeak.evaluateExpressiveAttempt('', twoApplesOrder);
 assert.equal(silent.outcome, 'unconfirmed');
 assert.equal(silent.ambiguous, false);
}

// 6. Privacy notice & error classification (D03)
assert.ok(CaptainSpeech.PRIVACY_NOTICE.zh.includes('默认关闭麦克风'));
assert.equal(CaptainSpeech.classifyError('not-allowed').reason, 'denied');
assert.equal(CaptainSpeech.classifyError('network').reason, 'offline');
assert.equal(CaptainSpeech.classifyError('unsupported').reason, 'unsupported');

console.log('PASS: CaptainSpeech + D01 expressive sufficiency (red-only, homophone, apples-only, full request, followup, imitation, gesture, unconfirmed)');
