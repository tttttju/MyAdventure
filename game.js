'use strict';
const $ = id => document.getElementById(id);

const questData = GameState.DEFAULT_QUESTS;
const startersVocab = GameState.DEFAULT_VOCAB;

const residentsMap = () => questData.residents;
const itemsMap = () => questData.items;
const colorsMap = () => questData.colors;
const activeQuest = () => GameState.activeQuest(state, questData);
const peopleList = () => activeQuest().residents;
const coveQuest = () => questData.quests.find(q => q.id === 'voyage-3-frog-bag');
const colorList = () => activeQuest().colors;
const residentName = id => residentsMap()[id]?.name || id;
const residentZh = id => residentsMap()[id]?.zhName || id;
const itemZh = id => itemsMap()[id]?.zhName || id;
const itemReply = id => itemsMap()[id]?.reply || 'Thank you!';
const colorZh = id => colorsMap()[id]?.zhName || id;
const colorPigment = id => colorsMap()[id]?.pigment || '#56b8e7';
const other = person => peopleList().find(p => p !== person) || peopleList()[0];
const drawColor = () => GameState.drawFrom(colorList());
const fresh = () => GameState.fresh(questData);

const accentKey = 'moonlight-post-accent';
const accentNames = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};
const voiceIndex = MoonlightData.voiceIndex;
let selectedAccent = 'en-GB';
try {
 const savedAccent = localStorage.getItem(accentKey);
 if(savedAccent && Object.hasOwn(accentNames, savedAccent)) selectedAccent = savedAccent;
} catch {}
const voiceAccent = () => voiceIndex.availableAccents.includes(selectedAccent) ? selectedAccent : voiceIndex.defaultAccent;
const voiceUrl = key => key.startsWith('zh-') ? 'assets/voice/'+key+'.mp3' : 'assets/voice/'+voiceAccent()+'/'+key+'.mp3';

const preview = new URLSearchParams(location.search).get('preview') === 'reed-cove';
let {state, storageOK} = GameState.loadSave(questData, preview);
let audio = null, note = '';

function store(){ storageOK = GameState.saveState(state, preview); }
function event(type, details = {}){ state.memories.push({type, ...details, time: new Date().toISOString()}); }
function observe(skill, word, level, person){
 state.observations.push(Assessment.createObservation({
  skill, word, level, person, item: state.item,
  questId: state.questId || activeQuest().id, startersVocab
 }));
}
const objectName = () => itemZh(state.item);
function stopSound(){ if(audio){ audio.onended = audio.onerror = null; audio.pause(); audio = null; } }
function say(key, failed, finished){
 stopSound();
 const clip = new Audio(voiceUrl(key));
 audio = clip;
 clip.onended = () => { if(audio === clip){ audio = null; finished?.(); } };
 const onFailure = () => {
  if(audio !== clip) return;
  audio = null; failed?.(); note = '声音未能播放。请检查扬声器后重听。'; store(); render();
 };
 clip.onerror = onFailure;
 clip.play().catch(onFailure);
}
function playLetter(person, repeat = false){
 state.sender = person;
 state.played ??= {};
 if(repeat || state.played[person]) state.help[person] = Math.max(1, state.help[person] || 0);
 state.played[person] = true;
 const request = state.requests[person], item = state.item;
 say(person + '-' + request + '-' + item, null, () => {
  if(state.item === item && state.requests[person] === request){
   state.heard[person] = true; store();
   if(state.phase === 'load') say('guide-load');
  }
 });
}
function selectLetter(person){
 if(!available(person)) return;
 state.phase = 'load'; playLetter(person); note = ''; update();
}
function available(person){
 const q = activeQuest();
 return q.mode === 'review_single' ? person === state.reviewPerson : !state.lit.includes(person);
}
function commitCargo(person){
 const legacy = ['voyage-1-lamps','voyage-2-hats'].includes(state.questId);
 const key = legacy ? state.item + '-' + person : state.questId + ':' + person;
 if(state.commitments[key]) return;
 const trial = {
  person, item: state.item, color: state.cargo, requested: state.requests[person],
  heard: !!state.heard[person], repeat: (state.help[person] || 0) > 0,
  answerShown: !!(state.corrected[person] || state.exposed[person]),
  time: new Date().toISOString()
 };
 state.commitments[key] = trial;
 const isLegacy = activeQuest().lightsHouses ? state.legacyLamp : state.legacyReview;
 const level = Assessment.evaluateListeningTrial(trial, isLegacy);
 if(level) observe('listen', trial.requested, level, person);
}
function loadCargo(color){
 if(state.phase !== 'load' || !Object.hasOwn(colorsMap(), color)) return;
 state.cargo = color; note = 'On board: ' + color + ' ' + state.item; update();
}
function sail(){
 if(!state.cargo) return;
 const pending = peopleList().filter(available);
 state.phase = 'route'; note = '';
 if(pending.length === 1){ depart(pending[0], 'only_route'); return; }
 say('where'); update();
}
function depart(person, method){
 if(!available(person) || !state.cargo) return;
 const choosing = state.phase === 'route';
 if(choosing && person === state.sender) commitCargo(person);
 if(choosing && peopleList().filter(available).length > 1 && !['gesture','only_route'].includes(method)){
  observe('speak', person, method, person);
 }
 event('depart', {cargo: state.cargo, destination: person, method});
 state.dest = person; state.phase = 'bridge'; state.crossing = Crossing.initial();
 note = ''; update(); say('guide-bridge');
}
function arrive(){ state.phase = 'deliver'; state.crossing = null; note = ''; update(); say('guide-deliver'); }
function deliver(){
 if(state.phase !== 'deliver') return;
 const p = state.dest;
 if(state.requests[p] !== state.cargo){
  state.phase = 'mismatch'; state.corrected[p] = true; event('wrong_delivery', {person: p});
  say(p + '-' + state.requests[p], null, () => say('guide-mismatch')); update(); return;
 }
 event('delivery', {person: p, item: state.item, color: state.cargo});
 state.phase = 'thanks'; state.cargo = null;
 const q = activeQuest();
 if(q.lightsHouses){
  if(!state.lit.includes(p)) state.lit.push(p);
  if(state.lit.length === q.residents.length) state.postDay = GameState.dateKey();
 } else if(q.mode === 'review_single'){
  state.reviewDone = true;
  state.reviewPerson = p;
  state.hatColor = state.requests[p];
 }
 const finalLamp = q.lightsHouses && state.lit.length === q.residents.length;
 say(p + '-thanks', null, () => say(finalLamp ? coveQuest().voices.night : 'guide-thanks')); update();
}
function home(){
 const q = activeQuest();
 if(q.mode === 'review_single' && state.reviewDone && coveQuest()){ introduceFrog(); return; }
 state.phase = state.reviewDone || (q.lightsHouses && state.lit.length === q.residents.length) ? 'complete' : 'mail';
 state.dest = null; state.sender = null; state.cargo = null; state.speechHelp = 0; note = ''; update(); say('guide-' + state.phase);
}
function review(){
 const reviewQuest = questData.quests.find(q => q.mode === 'review_single') || questData.quests[1];
 const firstItem = questData.quests[0].item;
 const priorTrials = state.observations.filter(r => r.skill === 'listen' && r.item === firstItem);
 const trial = priorTrials.find(r => r.level !== 'independent') || priorTrials[0];
 const p = trial ? other(trial.person) : GameState.drawFrom(reviewQuest.residents);
 state.legacyReview = false;
 state.questId = reviewQuest.id;
 state.item = reviewQuest.item;
 state.reviewPerson = p;
 state.reviewDone = false;
 state.requests[p] = trial?.word || drawColor();
 state.order = GameState.shuffle(reviewQuest.colors);
 state.phase = 'mail';
 state.help = GameState.emptyHelp(questData);
 state.heard = {}; state.played = {}; state.exposed = {}; state.corrected = {};
 state.sender = null; state.dest = null; state.cargo = null; note = ''; update(); say('guide-mail');
}
function introduceFrog(){
 const quest = coveQuest();
 const hat = state.memories.filter(row => row.type === 'delivery' && row.item === 'hat').at(-1);
 state.reviewPerson = hat?.person || state.reviewPerson;
 state.hatColor = hat?.color || state.hatColor || state.requests[state.reviewPerson];
 state.questId = quest.id; state.item = quest.item; state.phase = 'intro';
 state.dest = state.sender = state.cargo = null;
 note = ''; update(); say(quest.voices.intro[state.reviewPerson]);
}

function enterCove(){
 if(state.phase !== 'intro') return;
 if(!state.cove) state.cove = GameState.newCove(activeQuest(), ReedCove.initial(), preview ? 'red' : undefined);
 state.phase = 'cove'; note = ''; update(); say(activeQuest().voices.guide.approach);
}

function playFrog(){
 const c = state.cove;
 if(state.phase !== 'cove' || c.returned) return;
 c.plays++; c.playbackFailed = false; note = ''; store();
 const key = activeQuest().voices.messages[c.target.color];
 say(key, () => { c.playbackFailed = true; }, () => {
  if(state.phase === 'cove' && state.cove === c){ c.heard = true; store(); }
 });
}

function confirmReturn(id){
 const c = state.cove;
 if(state.phase !== 'cove' || !c) return false;
 if(c.returned) return id === c.target.id;
 if(id !== c.scene.heldId) return false;
 const selected = c.candidates.find(obj => obj.id === id);
 if(!selected) return false;
 const key = state.questId + ':' + c.challengeId;
 if(!state.commitments[key]){
  const trial = {
   questId:state.questId, challengeId:c.challengeId, target:c.target, selected,
   candidates:c.candidates, heard:c.heard, repeat:c.plays > 1, playbackFailed:c.playbackFailed,
   answerShown:c.answerShown, operationHelp:c.operationHelp, time:new Date().toISOString()
  };
  const observation = Assessment.evaluateCoveTrial(trial, state.commitments[key]);
  state.commitments[key] = trial;
  if(observation) state.observations.push(observation);
 }
 const correct = id === c.target.id;
 event('cove_return', {questId:state.questId, challengeId:c.challengeId, id, correct});
 c.scene = {...c.scene, heldId:null};
 if(correct){
  c.returned = true; event('bag_returned', {questId:state.questId, id});
  $('answerHint').hidden = true;
  say('guide-thanks');
 }
 renderPhaseCopy();
 store();
 return correct;
}

function openInvitation(){
 if(state.phase !== 'cove' || !state.cove?.returned || state.invitationOpened) return;
 stopSound(); state.invitationOpened = true; state.phase = 'invitation';
 event('bird_invitation'); note = ''; update(); say(activeQuest().voices.reveal);
}

let mountedCove = null;
function syncCove(){
 const container = $('reedCove');
 if(state.phase !== 'cove'){
  if(mountedCove){ mountedCove = null; ReedCove.close(); }
  container.hidden = true; return;
 }
 const c = state.cove;
 container.hidden = false;
 if(mountedCove === c) return;
 mountedCove = c;
 ReedCove.open(container, c.scene, {quest:activeQuest(), candidates:c.candidates, target:c.target, invitation:c.returned}, {
  onChange: scene => {
   if(mountedCove !== c) return;
   const pickedUp = scene.heldId && scene.heldId !== c.scene.heldId;
   c.scene = scene;
   if(pickedUp){
    renderPhaseCopy();
    const firstPickup = !state.memories.some(row => row.type === 'cove_pickup' && row.questId === state.questId);
    event('cove_pickup', {questId:state.questId, id:scene.heldId});
    if(firstPickup && !audio){
     c.operationHelp = true;
     say(activeQuest().voices.guide.return);
    }
   }
   store();
  },
  onListen: playFrog, onConfirm: confirmReturn, onOpenInvitation: openInvitation
 });
}

function inspectStrap(){
 if(state.phase !== 'thanks' || state.strapSeen) return;
 state.strapSeen = true; event('reed_strap'); state.phase = 'strap'; note = ''; update(); say(coveQuest().voices.peek);
}

function update(){ store(); render(); }
function action(label, fn, classes = '', content = null){
 const el = document.createElement('button'); el.type = 'button'; el.className = 'action ' + classes;
 el.setAttribute('aria-label', label);
 if(content) el.innerHTML = content; else el.textContent = label;
 el.onclick = fn; return el;
}
function choose(label, fn, classes = '', content = null){
 const el = action(label, fn, classes, content);
 if(!content){
  const symbols = {'Set sail':'boat','Listen again':'speaker','Open mailbag':'mail','Change cargo':'parcel',
   'Back to port':'back','Read your letter':'mail','Sail home':'boat','Journal':'book','Play again':'back','Open new mail':'mail'};
  const glyph = symbols[label] || (label.startsWith('Give it') ? 'parcel' : label.startsWith('Visit') ? 'boat' : '');
  if(glyph) el.insertAdjacentHTML('afterbegin', icon(glyph));
 }
 $('choices').append(el); return el;
}
const face = p => '<img class="resident" src="' + (residentsMap()[p]?.art || 'assets/art/' + p + '.webp') + '" alt="">';
function cargoArt(color){
 const art = itemsMap()[state.item]?.art || ('assets/art/' + state.item + '.webp');
 return '<img class="cargo-art ' + color + '" src="' + art + '" alt="">';
}
function listenAgain(){ playLetter(state.sender, true); note = 'Playing the letter again.'; update(); }
function guideKey(){
 if(state.phase === 'bridge'){
  if(state.crossing?.stage === 'walk') return 'shore';
  if(state.crossing?.stage === 'under') return 'under';
 }
 return state.phase;
}
function instructions(language){
 if(['intro','cove','strap','invitation'].includes(state.phase)){
  const q = coveQuest();
  let key;
  if(state.phase === 'cove'){
   state.cove.operationHelp = true;
   const step = state.cove.scene.heldId ? 'return' : state.cove.scene.route ? 'pickup' : 'approach';
   key = state.cove.returned ? language + '-thanks' : q.voices[language][step];
  } else if(language === 'zh') key = state.phase === 'intro' ? q.voices.zh.approach : 'zh-complete';
  else if(state.phase === 'intro') key = q.voices.intro[state.reviewPerson];
  else key = state.phase === 'strap' ? q.voices.peek : q.voices.reveal;
  note = language === 'zh' ? phaseCopy()[3] : '';
  event('instructions', {phase:state.phase, language}); update(); say(key); return;
 }
 const key = guideKey();
 if(language === 'guide' && state.phase === 'route') state.speechHelp = Math.max(state.speechHelp, 1);
 note = language === 'zh' ? phaseCopy()[3] : '';
 event('instructions', {phase: state.phase, language}); update(); say(language + '-' + key);
}
function hint(){ instructions('zh'); }
function answerClue(){
 const p = state.sender;
 if(state.phase === 'cove' && !state.cove.returned){
  state.cove.answerShown = true; note = '青蛙要找' + colorZh(state.cove.target.color) + '色的包。';
  event('answer_clue', {questId:state.questId}); update(); say(activeQuest().voices.answers[state.cove.target.color]); return;
 }
 if(state.phase === 'load'){
  state.exposed[p] = true; note = '糖糖说：信里要' + colorZh(state.requests[p]) + objectName() + '。';
  event('answer_clue', {person: p, item: state.item}); say('zh-' + state.requests[p] + '-' + state.item);
 } else if(state.phase === 'route'){
  state.speechHelp = 3; note = '糖糖示范了一个目的地。'; say(p);
 }
 update();
}
function phaseCopy(){
 const who = residentName(state.dest), item = state.item;
 switch(state.phase){
 case 'strap': return ['River lights', 'Something in the reeds…', 'A strap is caught in the reeds.', '灯光照出了一截包带。可以回家了。'];
 case 'intro': return [residentName(state.reviewPerson), 'Come and meet Frog!', 'Follow your friend to Reed Cove.', '跟着戴帽子的朋友去芦苇湾找青蛙。'];
 case 'cove':
  if(state.cove.returned) return ['Frog', 'Thank you!', 'Open the bag. Who is the letter for?', '点包口，看看信是寄给谁的。'];
  if(state.cove.scene.heldId) return ['Reed Cove', 'Back to Frog', 'Tap Frog to go back. Tap Frog again when you arrive.', '点青蛙回到它身边。站定后再点青蛙，把手里的东西递给它。'];
  return ['Reed Cove', 'Frog lost something.', 'Listen to Frog. Bring your find back to the dock.', '听青蛙的留言，靠近物件拿起，可以换，最后回码头交还。'];
 case 'invitation': return ['Frog', 'A birthday invitation!', 'A bird and a cake! Our next letter is for Bird.', '邀请函上画着小鸟和蛋糕。下一趟要给小鸟送信。'];
 case 'mail': return ['Tangtang', activeQuest().lightsHouses ? 'You have mail!' : 'A new letter!', 'Open a letter and listen.', '选一封信，听听居民需要什么。'];
 case 'load': return [residentName(state.sender) + '’s letter', 'Which ' + item + '?', 'Tap one to put it on the boat.', '点货物装船，再点另一件可以换货。'];
 case 'route': return ['Captain', 'Where to?', 'Say where you want to go, or tap a friend.', '说出目的地，由家长确认，也可以直接点头像指路。'];
 case 'bridge':
  if(state.crossing?.stage === 'walk') return ['Moon Bridge', 'There goes the boat!', 'Walk along the bank to meet Tangtang.', '沿着河岸，去右边的码头和糖糖会合。'];
  if(state.crossing?.stage === 'under') return ['Moon Bridge', 'Under the bridge', 'Look around. Tap the far dock to sail on.', '看看桥下有什么。点右边码头继续航行。'];
  return ['Moon Bridge', 'The bridge is down!', 'Tap a place to walk there.', '点岸边或甲板让邮差走过去，靠近机关再点一下。'];
 case 'under': return ['Under the bridge', 'Look! A moon stamp!', 'Pick it up or sail on.', '可以取印章，也可以直接靠岸。'];
 case 'deliver': return [who + '’s dock', 'Hello, ' + who + '!', 'Give ' + who + ' the ' + item + '.', '点交付，看看居民的反应。'];
 case 'mismatch': return [who, 'Listen again.', 'Go back or try another dock.', '可以返回换货，也可以把货送去另一家。'];
 case 'thanks': return [who, 'Thank you, little postman!', 'There’s a letter for you.', '居民给你寄了一封回信。'];
 default: return ['Moonlight Post', 'Home again!', state.reviewDone ? 'Your letters are in your journal.' : 'Both lights are on. Come back tomorrow!', '本趟邮路已完成，可以查看手帐。'];
 }
}
function renderPhaseCopy(){
 const [speaker, title, prompt] = phaseCopy();
 $('speaker').textContent = speaker; $('heading').textContent = title; $('prompt').textContent = prompt;
}
function render(){
 renderPhaseCopy();
 $('status').textContent = storageOK ? note : '浏览器无法保存，当前进度仅在本页有效。';
 const totalHouses = questData.quests[0].residents.length;
 $('count').textContent = state.lit.length + ' / ' + totalHouses + ' lit';
 $('choices').replaceChildren();
 $('answerHint').hidden = !['load','route'].includes(state.phase) && !(state.phase === 'cove' && !state.cove.returned);
 $('answerHint').setAttribute('aria-label', state.phase === 'route' ? 'Hear an example' : 'Hear an answer clue');
 $('choices').classList.toggle('mail-ready', state.phase === 'mail');
 $('dockGoods').hidden = state.phase !== 'load';
 $('world').dataset.phase = state.phase;
 syncCove();
 renderStoryArt();
 const crossing = state.phase === 'bridge';
 $('world').classList.toggle('in-crossing', crossing);
 if(crossing){
  state.crossing ??= Crossing.initial();
  Crossing.open(state.crossing, {
   save: store, hasStamp: () => state.stamp, arrive, stamp: collect,
   path: way => { event('bridge', {path: way === 'wheel' ? 'shore' : 'boat'}); store(); },
   guide: key => { render(); say('guide-' + key); }
  });
 } else Crossing.close();
 const positions = {home:[38,83], bridge:[44,60], under:[52,56]};
 for(const [id, r] of Object.entries(residentsMap())) positions[id] = r.mapPos;
 let pos = 'home';
 if(['bridge','under'].includes(state.phase)) pos = state.phase;
 if(['deliver','mismatch','thanks'].includes(state.phase)) pos = state.dest;
 const [x, y] = positions[pos] || positions.home;
 $('vessel').style.left = x + '%'; $('vessel').style.top = y + '%';
 const cargoDot = $('cargoDot');
 if(state.cargo){
  cargoDot.hidden = false;
  cargoDot.src = itemsMap()[state.item]?.art || ('assets/art/' + state.item + '.webp');
  cargoDot.className = state.cargo;
  cargoDot.style.cssText = '--lamp:' + colorPigment(state.cargo) + ';display:block';
 } else {
  cargoDot.hidden = true;
  cargoDot.className = '';
  cargoDot.style.cssText = 'display:none';
 }
 $('bridge').classList.toggle('raised', ['under','deliver','thanks','mismatch'].includes(state.phase));
 const locNames = {home:'Post Office', bridge:'Moon Bridge', under:'Moon Bridge'};
 for(const [id, r] of Object.entries(residentsMap())) locNames[id] = r.place;
 $('location').textContent = '◇  ' + (locNames[pos] || pos);
 for(const p of questData.quests[0].residents){
  $('world').classList.toggle(p + '-lit', state.lit.includes(p));
  const el = document.querySelector('.place.' + p);
  if(el){ el.classList.toggle('lit', state.lit.includes(p)); el.classList.toggle('active', p === state.dest); }
 }
 if(state.phase === 'mail'){
  for(const p of peopleList().filter(available)){
   choose(residentName(p) + '’s letter', () => selectLetter(p), 'letter', face(p) + icon('mail') + '<span>' + residentName(p) + '’s letter</span>');
  }
 } else if(state.phase === 'load'){
  for(const [index, c] of state.order.entries()){
   const dockButton = $('dockGoods').children[index];
   if(dockButton){
    dockButton.setAttribute('aria-label', 'Load ' + c + ' ' + state.item + ' at the dock');
    dockButton.className = state.exposed[state.sender] && state.requests[state.sender] === c ? 'revealed' : '';
    dockButton.innerHTML = cargoArt(c);
    dockButton.onclick = () => loadCargo(c);
   }
   const label = (colorsMap()[c]?.name || c) + ' ' + state.item;
   const el = choose(label, () => loadCargo(c), state.cargo === c ? 'selected' : '', cargoArt(c) + label + (state.exposed[state.sender] && state.requests[state.sender] === c ? ' ☜' : ''));
   el.draggable = true; el.ondragstart = e => e.dataTransfer.setData('text/plain', c);
  }
  choose('Set sail', sail, 'primary').disabled = !state.cargo;
  choose('Listen again', listenAgain);
  choose('Open mailbag', () => { state.phase = 'mail'; note = ''; update(); });
 } else if(state.phase === 'route'){
  for(const p of peopleList().filter(available)){
   choose(residentName(p), () => depart(p, 'gesture'), 'letter', face(p) + residentName(p));
  }
  choose('Change cargo', () => { state.phase = 'load'; note = ''; update(); });
 } else if(state.phase === 'bridge'){
  // All bridge actions are attached to objects in the playable scene.
 } else if(state.phase === 'deliver'){
  choose('Give it to ' + residentName(state.dest), deliver, 'primary');
 } else if(state.phase === 'mismatch'){
  choose('Back to port', home, 'primary');
  const alt = other(state.dest);
  if(alt && available(alt)) choose('Visit ' + residentName(alt), () => depart(alt, 'gesture'));
  choose('Listen again', () => say(state.dest + '-' + state.requests[state.dest]));
 } else if(state.phase === 'thanks'){
  choose('Read your letter', journal);
  if(activeQuest().lightsHouses && coveQuest() && state.lit.length === totalHouses && !state.strapSeen){
   choose('Look in the reeds', inspectStrap);
  }
  choose('Sail home', home, 'primary');
 } else if(state.phase === 'strap'){
  choose('Sail home', home, 'primary');
 } else if(state.phase === 'intro'){
  choose('Go to Reed Cove', enterCove, 'primary');
  choose('Listen again', () => say(activeQuest().voices.intro[state.reviewPerson]));
 } else if(state.phase === 'cove'){
  choose('Back to the bank', () => { stopSound(); state.phase = 'intro'; note = ''; update(); });
 } else if(state.phase === 'invitation'){
  choose('Journal', journal); choose('Play again', restartDialog);
 } else {
  if(state.reviewDone && activeQuest().mode === 'review_single' && coveQuest()) choose('Meet Frog', introduceFrog, 'primary');
  if(activeQuest().lightsHouses && (!state.postDay || state.postDay < GameState.dateKey())) choose('Open new mail', review, 'primary');
  choose('Journal', journal); choose('Play again', restartDialog);
 }
}
function renderStoryArt(){
 const q = coveQuest();
 const world = $('world');
 const strap = $('reedStrap');
 const finalLight = activeQuest().lightsHouses && state.lit.length === questData.quests[0].residents.length;
 strap.hidden = !(q && finalLight && ['thanks','strap'].includes(state.phase));
 if(!strap.hidden) strap.querySelector('img').src = q.art.strap;
 const glow = $('riverLight');
 glow.hidden = !(q && finalLight && ['thanks','strap','complete'].includes(state.phase));
 world.classList.toggle('homebound', !glow.hidden);
 if(!glow.hidden) glow.src = q.art.lit;
 const picture = $('storyPicture');
 let art, alt;
 if(state.phase === 'intro'){ art = q.art.intro[state.reviewPerson]?.[state.hatColor]; alt = residentName(state.reviewPerson) + ' wearing the delivered hat'; }
 if(state.phase === 'invitation'){ art = q.art.invitation; alt = 'A birthday invitation with Bird and a cake'; }
 picture.hidden = !art;
 if(art){ picture.src = art; picture.alt = alt; }
 world.classList.toggle('story-closeup', Boolean(art));
 world.classList.toggle('in-cove', state.phase === 'cove');
}
function collect(){ if(state.crossing?.stage !== 'under' || state.stamp) return; state.stamp = true; event('stamp'); note = 'Stamp added to your journal.'; update(); }
function show(title, body, actions = []){
 const d = $('dialog'); d.lang = /[\u3400-\u9fff]/.test(title) ? 'zh-CN' : 'en';
 $('dialogTitle').textContent = title; $('dialogBody').replaceChildren();
 const p = document.createElement('p'); p.textContent = body; if(body) $('dialogBody').append(p);
 $('dialogBody').append(...actions);
 if(!d.open) d.showModal();
}
function journal(){
 const replies = state.memories.filter(e => e.type === 'delivery');
 show('Journal', replies.length ? 'Letters from your friends' : 'Your first letter will go here.');
 for(const r of replies){
  const p = document.createElement('p');
  p.textContent = '✉ ' + residentName(r.person) + '　' + itemReply(r.item);
  $('dialogBody').append(p);
 }
 if(state.strapSeen || state.invitationOpened){
  const entries = [];
  if(state.strapSeen) entries.push('A strap in the moonlit reeds.');
  if(state.invitationOpened) entries.push('Bird’s birthday invitation.');
  for(const line of entries){
   const p = document.createElement('p'); p.textContent = line; $('dialogBody').append(p);
  }
 }
 if(state.stamp) $('dialogBody').append(document.createTextNode('✦ Moon Bridge stamp'));
}
function restartDialog(){
 show('Start a new trip?', 'This will start a fresh journal. 家长可先导出本轮观察。', [
  action('Keep this trip', () => $('dialog').close()),
  action('Start again', () => { stopSound(); state = fresh(); note = ''; $('dialog').close(); update(); say('guide-mail'); })
 ]);
}
function openAdultPanel(){
 ParentPanel.openGate({
  state, questData, startersVocab, assessment: Assessment,
  dialogBody: $('dialogBody'),
  show, action, store, depart, review, restartDialog, activeQuest, residentZh,
  recordEvent: event,
  closeDialog: () => $('dialog').close(),
  availablePeople: () => peopleList().filter(available),
  accentNames,
  availableAccents: () => voiceIndex.availableAccents,
  currentAccent: voiceAccent,
  setAccent: code => { selectedAccent = code; try { localStorage.setItem(accentKey, selectedAccent); } catch {} },
  dateKey: GameState.dateKey
 });
}

$('vessel').ondragover = e => e.preventDefault();
$('vessel').ondrop = e => { e.preventDefault(); loadCargo(e.dataTransfer.getData('text/plain')); };
$('vessel').onclick = () => {
 if(state.phase === 'load' && state.cargo) sail();
 else if(state.phase === 'thanks' || state.phase === 'mismatch') home();
 else instructions('zh');
};
$('reedStrap').onclick = inspectStrap;
$('bridge').onclick = () => instructions('zh');
$('narrate').onclick = () => instructions('guide');
$('answerHint').onclick = answerClue;
const fullscreen = $('fullscreen');
function syncFullscreen(){
 const active = Boolean(document.fullscreenElement);
 fullscreen.setAttribute('aria-label', active ? 'Exit full screen' : 'Full screen');
 fullscreen.title = active ? '退出全屏' : '全屏';
 fullscreen.querySelector('i').innerHTML = icon(active ? 'shrink' : 'fullscreen');
}
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
 try {
  if(document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
 } catch {
  note = '浏览器未允许全屏，游戏已铺满当前窗口。'; render();
 }
};
document.addEventListener('fullscreenchange', syncFullscreen);
$('journal').onclick = journal; $('partner').onclick = hint; $('help').onclick = hint; $('adult').onclick = openAdultPanel;
$('pause').onclick = () => {
 stopSound();
 show('Game paused', storageOK ? 'Your trip is saved on this device.' : '当前浏览器无法存档，请保留此页。', [
  action('Keep sailing', () => $('dialog').close(), 'primary')
 ]);
};
$('dialog').querySelector('.close').onclick = () => $('dialog').close();
$('dialog').onclose = () => ParentPanel.close();
document.querySelectorAll('[data-place]').forEach(el => el.onclick = () => {
 const p = el.dataset.place;
 if(p !== 'home' && state.phase === 'route' && available(p)){ depart(p, 'gesture'); return; }
 if(p !== 'home' && ['mail','load'].includes(state.phase) && available(p)){ selectLetter(p); return; }
 if(p !== 'home' && p !== state.dest && state.phase === 'mismatch' && available(p)){ depart(p, 'reroute'); return; }
 if(p === 'home' && ['mismatch','thanks','strap'].includes(state.phase)){ home(); return; }
 if(p === state.dest && state.phase === 'deliver'){ deliver(); return; }
 show(el.textContent.trim(), p === 'home' ? 'Your journey starts here.' : state.lit.includes(p) ? 'Your lamp lights up the river.' : 'Someone is waiting for the post boat.');
});

if(state.phase === 'route' && peopleList().filter(available).length === 1){
 state.phase = 'load';
}

window.addEventListener('focus', () => { if(state.phase === 'complete') render(); });
store(); render();
show('Moonlight Post', preview ? '芦苇湾试玩 · 进度保存在本标签页。' : '', [action('Play', () => {
 $('dialog').close();
 if(state.phase === 'load') listenAgain();
 else if(state.phase === 'route') say('where');
 else if(state.phase === 'intro') say(activeQuest().voices.intro[state.reviewPerson]);
 else if(state.phase === 'cove') say(state.cove.returned ? 'guide-thanks' : activeQuest().voices.guide.approach);
 else if(state.phase === 'strap') say(coveQuest().voices.peek);
 else if(state.phase === 'invitation') say(coveQuest().voices.reveal);
 else say('guide-' + guideKey());
}, 'primary start-trip', '<span aria-hidden="true">▶</span> Play')]);
