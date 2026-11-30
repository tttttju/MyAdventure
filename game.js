'use strict';
const $ = id => document.getElementById(id);

const DEFAULT_QUESTS = {
 version: 1,
 title: 'Moonlight Post',
 residents: {
  duck: {id:'duck', name:'Duck', zhName:'小鸭', place:'Duck’s House', art:'assets/art/duck.webp', mapPos:[47,56], vocabWord:'duck', inStarters:true},
  bear: {id:'bear', name:'Bear', zhName:'小熊', place:'Bear’s Tower', art:'assets/art/bear.webp', mapPos:[78,59], vocabWord:'bear', inStarters:true}
 },
 colors: {
  blue: {id:'blue', name:'Blue', zhName:'蓝', pigment:'#56b8e7', vocabWord:'blue', inStarters:true},
  red:  {id:'red',  name:'Red',  zhName:'红', pigment:'#ec7861', vocabWord:'red',  inStarters:true}
 },
 items: {
  lamp: {id:'lamp', name:'lamp', zhName:'灯', art:'assets/art/lamp.webp', reply:'I can see your boat from my window!', vocabWord:'lamp', inStarters:true},
  hat:  {id:'hat',  name:'hat',  zhName:'帽子', art:'assets/art/hat.webp', reply:'My new hat is so warm. See you soon!', vocabWord:'hat', inStarters:true}
 },
 quests: [
  {id:'voyage-1-lamps', name:'First Post: River Lamps', theme:'At home & At the clothes shop', item:'lamp', residents:['duck','bear'], colors:['blue','red'], mode:'all_residents', lightsHouses:true},
  {id:'voyage-2-hats', name:'Next Day: Warm Hats', theme:'At the clothes shop', item:'hat', residents:['duck','bear'], colors:['blue','red'], mode:'review_single', lightsHouses:false}
 ]
};

let questData = DEFAULT_QUESTS;
let startersVocab = {totalWords: 482, words: {duck:1, bear:1, lamp:1, hat:1, blue:1, red:1}};

const residentsMap = () => questData.residents;
const itemsMap = () => questData.items;
const colorsMap = () => questData.colors;
const activeQuest = () => questData.quests.find(q => q.item === state.item) || questData.quests[0];
const peopleList = () => activeQuest().residents;
const colorList = () => activeQuest().colors;
const residentName = id => residentsMap()[id]?.name || id;
const residentZh = id => residentsMap()[id]?.zhName || id;
const residentPlace = id => residentsMap()[id]?.place || id;
const itemZh = id => itemsMap()[id]?.zhName || id;
const itemReply = id => itemsMap()[id]?.reply || 'Thank you!';
const colorZh = id => colorsMap()[id]?.zhName || id;
const colorPigment = id => colorsMap()[id]?.pigment || '#56b8e7';
const other = person => peopleList().find(p => p !== person) || peopleList()[0];
const drawColor = () => { const list = colorList(); return list[Math.floor(Math.random() * list.length)]; };
const dateKey = () => new Date().toLocaleDateString('sv-SE');

const saveKey = 'moonlight-post-v1';
const accentKey = 'moonlight-post-accent';
const accentNames = {'en-GB':'英式英语（默认）', 'en-US':'美式英语'};
let voiceIndex = {defaultAccent:'en-GB', availableAccents:['en-GB']};
let selectedAccent = 'en-GB';
try {
 const savedAccent = localStorage.getItem(accentKey);
 if(savedAccent && Object.hasOwn(accentNames, savedAccent)) selectedAccent = savedAccent;
} catch {}
const voiceAccent = () => voiceIndex.availableAccents.includes(selectedAccent) ? selectedAccent : voiceIndex.defaultAccent;
const voiceUrl = key => key.startsWith('zh-') ? 'assets/voice/'+key+'.mp3' : 'assets/voice/'+voiceAccent()+'/'+key+'.mp3';

function shuffle(arr){
 const out = [...arr];
 for(let i = out.length - 1; i > 0; i--){
  const j = Math.floor(Math.random() * (i + 1));
  [out[i], out[j]] = [out[j], out[i]];
 }
 return out;
}

function emptyHelp(){
 return Object.fromEntries(Object.keys(residentsMap()).map(p => [p, 0]));
}

function fresh() {
 const firstQuest = questData.quests[0];
 const requests = Object.fromEntries(firstQuest.residents.map(p => [p, drawColor()]));
 const order = Math.random() < .5 ? [firstQuest.colors[1], firstQuest.colors[0]] : [firstQuest.colors[0], firstQuest.colors[1]];
 return {
  version: 3, questId: firstQuest.id, phase: 'mail', requests, order,
  sender: null, dest: null, cargo: null, help: emptyHelp(), heard: {}, exposed: {}, corrected: {}, speechHelp: 0,
  item: firstQuest.item, lit: [], stamp: false, memories: [], observations: [], commitments: {},
  legacyLamp: false, legacyReview: false, reviewPerson: null, reviewDone: false, crossing: null
 };
}

function migrateResident(id){ return id === 'rabbit' ? 'duck' : id; }
function migrateItem(id){ return id === 'scarf' ? 'hat' : id; }

function migrateSaved(saved){
 if(!saved?.requests || !Array.isArray(saved.observations)) return null;
 if(saved.version === 3) return saved;
 const base = fresh();
 const mappedRequests = {};
 for(const [k, v] of Object.entries(saved.requests)) mappedRequests[migrateResident(k)] = v;
 for(const p of base.questId ? questData.quests[0].residents : ['duck','bear']){
  if(!mappedRequests[p]) mappedRequests[p] = drawColor();
 }
 const mappedLit = (saved.lit || []).map(migrateResident).filter((v, i, a) => a.indexOf(v) === i);
 const mappedItem = migrateItem(saved.item || 'lamp');
 const migrated = {
  ...base,
  ...saved,
  version: 3,
  item: mappedItem,
  questId: (questData.quests.find(q => q.item === mappedItem) || questData.quests[0]).id,
  requests: mappedRequests,
  lit: mappedLit,
  sender: saved.sender ? migrateResident(saved.sender) : null,
  dest: saved.dest ? migrateResident(saved.dest) : null,
  reviewPerson: (saved.reviewPerson || saved.scarfPerson) ? migrateResident(saved.reviewPerson || saved.scarfPerson) : null,
  reviewDone: Boolean(saved.reviewDone || saved.scarfDone),
  help: emptyHelp(),
  legacyLamp: saved.version === 1 || Boolean(saved.legacyLamp),
  legacyReview: (saved.version === 1 && saved.item === 'scarf') || Boolean(saved.legacyScarf || saved.legacyReview),
  legacyObservations: saved.version === 1 ? saved.observations : (saved.legacyObservations || []),
  observations: saved.version === 1 ? [] : saved.observations.map(o => ({...o, person: migrateResident(o.person), item: migrateItem(o.item)})),
  commitments: saved.version === 1 ? {} : (saved.commitments || {})
 };
 if(migrated.phase === 'under') migrated.phase = 'bridge';
 return migrated;
}

let state = fresh(), storageOK = true;
try {
 const saved = JSON.parse(localStorage.getItem(saveKey));
 const migrated = migrateSaved(saved);
 if(migrated) state = migrated;
} catch { storageOK = false; }

let audio = null, note = '', parentOpen = false;
function store(){
 try { localStorage.setItem(saveKey, JSON.stringify(state)); storageOK = true; } catch { storageOK = false; }
}
function event(type, details = {}){ state.memories.push({type, ...details, time: new Date().toISOString()}); }
function observe(skill, word, level, person){
 const normalized = String(word || '').toLowerCase();
 state.observations.push({
  skill, word: normalized, level, person, item: state.item, questId: state.questId || activeQuest().id,
  inStarters: Boolean(startersVocab.words?.[normalized]),
  time: new Date().toISOString()
 });
}
const objectName = () => itemZh(state.item);
function stopSound(){ if(audio){ audio.pause(); audio = null; } }
function say(key, failed, finished){
 stopSound();
 const clip = new Audio(voiceUrl(key));
 audio = clip;
 clip.onended = () => { if(audio === clip) finished?.(); };
 clip.play().catch(() => {
  if(audio !== clip) return;
  failed?.(); note = '声音未能播放。请检查扬声器后重听。'; store(); render();
 });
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
 const key = state.item + '-' + person;
 if(state.commitments[key]) return;
 const trial = {
  person, item: state.item, color: state.cargo, requested: state.requests[person],
  heard: !!state.heard[person], repeat: (state.help[person] || 0) > 0,
  answerShown: !!(state.corrected[person] || state.exposed[person]),
  time: new Date().toISOString()
 };
 state.commitments[key] = trial;
 const isLegacy = activeQuest().lightsHouses ? state.legacyLamp : state.legacyReview;
 if(!trial.heard || isLegacy) return;
 const level = trial.color !== trial.requested ? 'incorrect' : trial.answerShown ? 'after_hint' : trial.repeat ? 'after_repeat' : 'independent';
 observe('listen', trial.requested, level, person);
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
  if(state.lit.length === q.residents.length) state.postDay = dateKey();
 } else {
  state.reviewDone = true;
 }
 say(p + '-thanks', null, () => say('guide-thanks')); update();
}
function home(){
 const q = activeQuest();
 state.phase = state.reviewDone || (q.lightsHouses && state.lit.length === q.residents.length) ? 'complete' : 'mail';
 state.dest = null; state.sender = null; state.cargo = null; state.speechHelp = 0; note = ''; update(); say('guide-' + state.phase);
}
function review(){
 const reviewQuest = questData.quests.find(q => q.mode === 'review_single') || questData.quests[1];
 const firstItem = questData.quests[0].item;
 const priorTrials = state.observations.filter(r => r.skill === 'listen' && r.item === firstItem);
 const trial = priorTrials.find(r => r.level !== 'independent') || priorTrials[0];
 const p = trial ? other(trial.person) : reviewQuest.residents[Math.floor(Math.random() * reviewQuest.residents.length)];
 state.legacyReview = false;
 state.questId = reviewQuest.id;
 state.item = reviewQuest.item;
 state.reviewPerson = p;
 state.reviewDone = false;
 state.requests[p] = trial?.word || drawColor();
 state.order = shuffle(reviewQuest.colors);
 state.phase = 'mail';
 state.help = emptyHelp(); state.heard = {}; state.played = {}; state.exposed = {}; state.corrected = {};
 state.sender = null; state.dest = null; state.cargo = null; note = ''; update(); say('guide-mail');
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
 const key = guideKey();
 if(language === 'guide' && state.phase === 'route') state.speechHelp = Math.max(state.speechHelp, 1);
 note = language === 'zh' ? phaseCopy()[3] : '';
 event('instructions', {phase: state.phase, language}); update(); say(language + '-' + key);
}
function hint(){ instructions('zh'); }
function answerClue(){
 const p = state.sender;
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
function render(){
 const [speaker, title, prompt] = phaseCopy();
 $('speaker').textContent = speaker; $('heading').textContent = title; $('prompt').textContent = prompt;
 $('status').textContent = storageOK ? note : '浏览器无法保存，当前进度仅在本页有效。';
 const totalHouses = questData.quests[0].residents.length;
 $('count').textContent = state.lit.length + ' / ' + totalHouses + ' lit';
 $('choices').replaceChildren();
 $('answerHint').hidden = !['load','route'].includes(state.phase);
 $('answerHint').setAttribute('aria-label', state.phase === 'route' ? 'Hear an example' : 'Hear an answer clue');
 $('choices').classList.toggle('mail-ready', state.phase === 'mail');
 $('dockGoods').hidden = state.phase !== 'load';
 $('world').dataset.phase = state.phase;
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
 for(const p of peopleList()){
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
  choose('Read your letter', journal); choose('Sail home', home, 'primary');
 } else {
  if(activeQuest().lightsHouses && state.postDay < dateKey()) choose('Open new mail', review, 'primary');
  choose('Journal', journal); choose('Play again', restartDialog);
 }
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
 if(state.stamp) $('dialogBody').append(document.createTextNode('✦ Moon Bridge stamp'));
}
function restartDialog(){
 show('Start a new trip?', 'This will start a fresh journal. 家长可先导出本轮观察。', [
  action('Keep this trip', () => $('dialog').close()),
  action('Start again', () => { stopSound(); state = fresh(); note = ''; $('dialog').close(); update(); say('guide-mail'); })
 ]);
}
function adult(){
 if(parentOpen){ parentPanel(); return; }
 show('家长入口', '请输入 7 × 6 的结果。');
 const field = document.createElement('input'); field.type = 'number'; field.setAttribute('aria-label', '验证答案');
 const enter = () => { if(field.value === '42'){ parentOpen = true; parentPanel(); } else { field.setCustomValidity('请再试一次'); field.reportValidity(); } };
 field.oninput = () => field.setCustomValidity(''); field.onkeydown = e => { if(e.key === 'Enter') enter(); };
 $('dialogBody').append(field, action('进入', enter)); field.focus();
}

function summarizeStartersProgress(){
 const inStarters = w => Boolean(startersVocab.words?.[String(w || '').toLowerCase()]);
 const listenContexts = {};
 const speakIndependent = new Set();
 const seenWords = new Set();
 for(const obs of state.observations){
  const w = String(obs.word || '').toLowerCase();
  if(!inStarters(w)) continue;
  seenWords.add(w);
  if(obs.skill === 'listen' && obs.level === 'independent'){
   listenContexts[w] ??= new Set();
   listenContexts[w].add((obs.item || '') + ':' + (obs.person || ''));
  }
  if(obs.skill === 'speak' && obs.level === 'independent'){
   speakIndependent.add(w);
  }
 }
 const masteredListen = Object.entries(listenContexts).filter(([, ctx]) => ctx.size >= 2).map(([w]) => w);
 const singleListen = Object.entries(listenContexts).filter(([, ctx]) => ctx.size === 1).map(([w]) => w);
 const practiceWords = [...seenWords].filter(w => !masteredListen.includes(w) && !singleListen.includes(w) && !speakIndependent.has(w));
 const planned = new Set([
  ...Object.values(residentsMap()).filter(r => r.inStarters).map(r => r.vocabWord),
  ...Object.values(colorsMap()).filter(c => c.inStarters).map(c => c.vocabWord),
  ...Object.values(itemsMap()).filter(i => i.inStarters).map(i => i.vocabWord)
 ]);
 return {
  totalStarters: startersVocab.totalWords || Object.keys(startersVocab.words || {}).length,
  plannedCount: planned.size,
  seenCount: seenWords.size,
  masteredListen,
  singleListen,
  speakIndependent: [...speakIndependent],
  practiceWords
 };
}

const levels = {independent:'首次无帮助', after_repeat:'重听后', after_hint:'提示后', after_model:'示范后', imitation:'跟读', gesture:'指图', unconfirmed:'未确认', incorrect:'选错'};
function parentPanel(){
 show('家长试玩记录', '听力只记录每封信首次离港的选择。指图与唯一航线只记作游戏操作。');
 const body = $('dialogBody');
 if(state.legacyObservations?.length){
  const archive = document.createElement('p');
  archive.textContent = '保留了 ' + state.legacyObservations.length + ' 条旧版记录，仅供回顾，已排除在复习选词之外。';
  body.append(archive);
 }
 if(state.phase === 'bridge' && peopleList().filter(available).length === 1){
  const person = state.dest;
  const recorded = state.memories.some(e => e.type === 'spontaneous_word' && e.person === person && e.item === state.item);
  if(!recorded) body.append(action('我听到孩子自发说了 ' + person, () => {
   event('spontaneous_word', {person, item: state.item}); store(); parentPanel();
  }));
 }
 if(state.phase === 'route' && peopleList().filter(available).length > 1){
  const line = document.createElement('p'); line.textContent = '船长确认：孩子说了哪个目的地？'; body.append(line);
  const select = document.createElement('select'); select.setAttribute('aria-label', '表达情况');
  for(const level of ['independent','after_repeat','after_hint','after_model','imitation','unconfirmed']) select.add(new Option(levels[level], level));
  select.value = 'unconfirmed';
  const order = ['independent','after_repeat','after_hint','after_model'];
  for(const opt of select.options){
   const idx = order.indexOf(opt.value);
   if(idx >= 0 && idx < state.speechHelp) opt.disabled = true;
  }
  body.append(select);
  for(const p of peopleList().filter(available)){
   body.append(action('船长确认' + residentZh(p), () => { $('dialog').close(); depart(p, select.value); }));
  }
 }
 const progress = summarizeStartersProgress();
 const progEl = document.createElement('p');
 const parts = ['Starters 词表进度：本轮涉及 ' + progress.seenCount + ' / ' + progress.plannedCount + ' 词（总词表 ' + progress.totalStarters + ' 词）'];
 if(progress.masteredListen.length) parts.push('独立听懂（≥2情境）：' + progress.masteredListen.join('、'));
 if(progress.singleListen.length) parts.push('单情境独立听懂：' + progress.singleListen.join('、'));
 if(progress.speakIndependent.length) parts.push('独立说出：' + progress.speakIndependent.join('、'));
 if(progress.practiceWords.length) parts.push('待巩固：' + progress.practiceWords.join('、'));
 progEl.textContent = parts.join(' ｜ ');
 body.append(progEl);

 const words = state.memories.filter(e => e.type === 'spontaneous_word');
 if(words.length){
  const line = document.createElement('p'); line.textContent = '家长听到的自发表达：' + words.map(e => e.person).join('、'); body.append(line);
 }
 const list = document.createElement('ul');
 for(const r of state.observations.slice(-8)){
  const li = document.createElement('li');
  li.textContent = residentZh(r.person) + ' · ' + r.word + ' · ' + (r.skill === 'listen' ? '听辨' : '口语') + ' · ' + levels[r.level];
  list.append(li);
 }
 body.append(list);

 const accentRow = document.createElement('p'); accentRow.textContent = '英语口音：';
 const accentSel = document.createElement('select'); accentSel.setAttribute('aria-label', '英语口音');
 for(const [code, label] of Object.entries(accentNames)){
  const ready = voiceIndex.availableAccents.includes(code);
  const opt = new Option(ready ? label : label + '（未生成）', code); opt.disabled = !ready; accentSel.add(opt);
 }
 accentSel.value = voiceAccent();
 accentSel.onchange = () => { selectedAccent = accentSel.value; try { localStorage.setItem(accentKey, selectedAccent); } catch {} };
 accentRow.append(accentSel); body.append(accentRow);

 body.append(action('导出本轮 JSON', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = '月光邮局-' + dateKey() + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
 }));
 if(state.phase === 'complete' && activeQuest().lightsHouses){
  body.append(action('试玩次日委托', () => { $('dialog').close(); review(); }));
 }
 body.append(action('重新开局', restartDialog));
}

$('vessel').ondragover = e => e.preventDefault();
$('vessel').ondrop = e => { e.preventDefault(); loadCargo(e.dataTransfer.getData('text/plain')); };
$('vessel').onclick = () => {
 if(state.phase === 'load' && state.cargo) sail();
 else if(state.phase === 'thanks' || state.phase === 'mismatch') home();
 else instructions('zh');
};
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
$('journal').onclick = journal; $('partner').onclick = hint; $('help').onclick = hint; $('adult').onclick = adult;
$('pause').onclick = () => {
 stopSound();
 show('Game paused', storageOK ? 'Your trip is saved on this device.' : '当前浏览器无法存档，请保留此页。', [
  action('Keep sailing', () => $('dialog').close(), 'primary')
 ]);
};
$('dialog').querySelector('.close').onclick = () => $('dialog').close();
$('dialog').onclose = () => { parentOpen = false; };
document.querySelectorAll('[data-place]').forEach(el => el.onclick = () => {
 const p = el.dataset.place;
 if(p !== 'home' && state.phase === 'route' && available(p)){ depart(p, 'gesture'); return; }
 if(p !== 'home' && ['mail','load'].includes(state.phase) && available(p)){ selectLetter(p); return; }
 if(p !== 'home' && p !== state.dest && state.phase === 'mismatch' && available(p)){ depart(p, 'reroute'); return; }
 if(p === 'home' && ['mismatch','thanks'].includes(state.phase)){ home(); return; }
 if(p === state.dest && state.phase === 'deliver'){ deliver(); return; }
 show(el.textContent.trim(), p === 'home' ? 'Your journey starts here.' : state.lit.includes(p) ? 'Your lamp lights up the river.' : 'Someone is waiting for the post boat.');
});

if(state.phase === 'route' && peopleList().filter(available).length === 1){
 state.phase = 'load';
}

// Hydrate external data manifests asynchronously without blocking first paint.
Promise.all([
 fetch('assets/voice/index.json').then(r => r.ok ? r.json() : null).catch(() => null),
 fetch('data/quests.json').then(r => r.ok ? r.json() : null).catch(() => null),
 fetch('data/starters-vocab.json').then(r => r.ok ? r.json() : null).catch(() => null)
]).then(([vIdx, qData, vData]) => {
 if(vIdx && Array.isArray(vIdx.availableAccents) && vIdx.availableAccents.length){
  voiceIndex = {defaultAccent: vIdx.defaultAccent || 'en-GB', availableAccents: vIdx.availableAccents};
 }
 if(qData && qData.residents && qData.quests?.length){ questData = qData; }
 if(vData && vData.words){ startersVocab = vData; }
 render();
});

store(); render();
show('Moonlight Post', '', [action('Play', () => {
 $('dialog').close();
 if(state.phase === 'load') listenAgain();
 else if(state.phase === 'route') say('where');
 else say('guide-' + guideKey());
}, 'primary start-trip', '<span aria-hidden="true">▶</span> Play')]);
