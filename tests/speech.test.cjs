'use strict';
const assert = require('node:assert/strict');
const CaptainSpeech = require('../src/speech.js');

assert.equal(CaptainSpeech.matchDestination('Duck!', ['duck', 'bear']), 'duck');
assert.equal(CaptainSpeech.matchDestination('go to bear house', ['duck', 'bear']), 'bear');
assert.equal(CaptainSpeech.matchDestination('pear', ['duck', 'bear']), 'bear', 'Common child pronunciation alias should match when unambiguous');
assert.equal(CaptainSpeech.matchDestination('duck and bear', ['duck', 'bear']), null, 'Ambiguous utterance matching both candidates should not force a route');
assert.equal(CaptainSpeech.matchDestination('fog', ['bird', 'frog']), 'frog');
assert.equal(CaptainSpeech.matchDestination('hello there', ['bird', 'frog']), null);
console.log('PASS: CaptainSpeech destination matching and ambiguity guard');
