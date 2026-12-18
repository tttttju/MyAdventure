'use strict';
const assert = require('node:assert/strict');
const CaptainSpeech = require('../src/speech.js');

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
console.log('PASS: CaptainSpeech destination matching, Ch3 aliases, dynamic registration, and ambiguity guard');
