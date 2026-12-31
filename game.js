'use strict';
const $ = id => document.getElementById(id);

const questData = GameState.DEFAULT_QUESTS;
const storyData = GameState.DEFAULT_STORY;
const startersVocab = GameState.DEFAULT_VOCAB;
const vocabPlan = GameState.DEFAULT_VOCAB_PLAN;

const residentsMap = () => questData.residents;
const itemsMap = () => questData.items;
const colorsMap = () => questData.colors;
const activeQuest = () => GameState.activeQuest(state, questData);
const peopleList = () => activeQuest().residents;
const questByMode = mode => questData.quests.find(q => q.mode === mode);
const coveQuest = () => questByMode('reed_cove');
const firstQuest = GameState.startQuest(questData);
const syncPlaces = WorldView.mount($('world'), residentsMap(), questData);
const colorList = () => activeQuest().colors;
const residentName = id => residentsMap()[id]?.name || id;
const residentZh = id => residentsMap()[id]?.zhName || id;
const itemName = id => itemsMap()[id]?.name.toLowerCase() || id;
const itemZh = id => itemsMap()[id]?.zhName || id;
const itemReply = id => itemsMap()[id]?.reply || 'Thank you!';
const colorZh = id => colorsMap()[id]?.zhName || id;
const colorPigment = id => colorsMap()[id]?.pigment || '#56b8e7';
const other = person => peopleList().find(p => p !== person) || peopleList()[0];
const drawColor = () => GameState.drawFrom(colorList());
const fresh = () => GameState.fresh(questData);

const previewId = new URLSearchParams(location.search).get('preview');
const protoMode = ['basket-proto', 'preposition-proto', 'desk-proto', 'who-whose-proto', 'dialogue-proto'].includes(previewId) ? previewId : null;
const preview = protoMode ? false : (previewId === 'reed-cove' || questData.quests.some(q => q.previewLabel && q.id === previewId) ? previewId : false);
const saveScope = protoMode || preview;
const modeOf = (q = activeQuest()) => window.ChallengeModes ? ChallengeModes.resolve(q) : null;
const combo = () => Boolean(modeOf()?.isComboLike);
const multiBasket = () => activeQuest().mode === 'multi_basket';
const prepSearch = () => ['preposition_search', 'search_review'].includes(activeQuest().mode);
const nearFarDesk = () => activeQuest().mode === 'near_far_desk';
const whoWhoseMail = () => activeQuest().mode === 'who_whose_mail';
const dialogueReply = () => activeQuest().mode === 'dialogue_reply';
const basketRound = (person = state.sender || state.dest) => multiBasket() ? (activeQuest().rounds || []).find(r => r.resident === person) || null : null;
const candidate = id => activeQuest().candidates?.find(c => c.id === id);
function nextQuest(){
 const origin = questData.quests.find(q => q.id === state.dailyReview?.returnQuest);
 return questData.quests.find(q => q.id === (origin || activeQuest()).nextQuest);
}
let {state, storageOK, corrupted} = GameState.loadSave(questData, saveScope);
let note = corrupted ? '上一次存档无法读取，已在本机留了备份；这一轮从新旅程开始。' : '';
let coplayMode = false;
let micListening = false;
let inviteSpoken = false;
let peekZh = false;
let zhCopyKey = '';
let echoOpen = false;
let reverseOrderOpen = false;
let mountedEchoKey = '';
let mountedProto = null;
let pendingTimeWarning = null;
let warningFallbackTimer = 0;

function isAudioSpeaking(){
 return Boolean(GameAudio.current || document.body?.classList?.contains('is-speaking'));
}

const timeGuard = window.TimeGuard?.createTimeGuard({
 exempt: Boolean(preview || protoMode),
 initialPauseReasons: ['invite'],
 dateKey: ms => {
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString('sv-SE') : GameState.dateKey();
 },
 isAudioSpeaking,
 onWarning: info => {
  pendingTimeWarning = info;
  clearTimeout(warningFallbackTimer);
  warningFallbackTimer = 0;
  flushTimeWarningIfNatural(false);
  if(pendingTimeWarning){
   warningFallbackTimer = setTimeout(() => {
    warningFallbackTimer = 0;
    flushTimeWarningIfNatural(true);
   }, 30000);
  }
 },
 onLock: () => {
  pendingTimeWarning = null;
  clearTimeout(warningFallbackTimer);
  warningFallbackTimer = 0;
  stopSound();
  window.GameSFX?.stopAmbience?.();
  clearIdleHint();
  storeNow();
  syncRestGuard();
 },
 onUnlock: () => {
  syncRestGuard();
  noteActivity();
 },
 onChange: () => {
  if($('restGuard')?.open) renderRestGuardContent();
 }
}) || null;

Object.defineProperties(window, {
 audio:{get:() => GameAudio.current}, state:{get:() => state},
 fresh:{value:fresh}, activeQuest:{value:activeQuest},
 timeGuard:{get:() => timeGuard}
});

function store(){ storageOK = GameState.saveState(state, saveScope); }
// Walking in Reed Cove publishes a scene change every 65ms; batch those saves.
let storeTimer = 0;
function storeSoon(){
 if(storeTimer) return;
 storeTimer = setTimeout(() => { storeTimer = 0; store(); }, 900);
}
function storeNow(){
 if(storeTimer){ clearTimeout(storeTimer); storeTimer = 0; }
 store();
}
// Flush a pending batched save if the tab is closed or reloaded mid-walk.
window.addEventListener('pagehide', () => {
 if(storeTimer) storeNow();
 timeGuard?.flushIfDirty?.();
});
function event(type, details = {}){ state.memories.push({type, ...details, time: new Date().toISOString()}); }
function observe(skill, word, level, person, source){
 state.observations.push(Assessment.createObservation({
  skill, word, level, person, item: (combo() && candidate(state.cargo)?.item) || state.item,
  questId: state.questId || activeQuest().id, startersVocab, source
 }));
}
const stopSound = () => { GameAudio.stop(); window.PhraseAudio?.stop?.(); };
// Phase and destination voices that every trip shares, verified against the manifest.
const genericVoices = ['where','guide-mail','guide-load','guide-complete','guide-route','guide-deliver',
 'guide-mismatch','guide-thanks','guide-bridge','guide-shore','guide-under','guide-near',
 'zh-mail','zh-load','zh-complete','zh-route','zh-shore','zh-under','zh-bridge','zh-deliver','zh-thanks'];
function preloadFor(quest){
 if(!quest) return;
 for(const key of genericVoices) GameAudio.preload(key);
 (function walkVoices(value){
  if(typeof value === 'string'){ if(!value.includes('/')) GameAudio.preload(value); }
  else if(Array.isArray(value)) value.forEach(walkVoices);
  else if(value && typeof value === 'object') Object.values(value).forEach(walkVoices);
 })(quest.voices || {});
 if(quest.mode === 'review_single' || quest.mode === 'all_residents' || quest.lightsHouses){
  for(const person of quest.residents){
   GameAudio.preload(person); GameAudio.preload(person + '-thanks');
   for(const color of quest.colors){
    GameAudio.preload(person + '-' + color + '-' + quest.item);
    GameAudio.preload('zh-' + color + '-' + quest.item);
   }
  }
 }
 (function walkArt(value){
  if(typeof value === 'string'){ if(value.endsWith('.webp')) new Image().src = value; }
  else if(Array.isArray(value)) value.forEach(walkArt);
  else if(value && typeof value === 'object') Object.values(value).forEach(walkArt);
 })(quest);
 const itemArt = itemsMap()[quest.item]?.art;
 if(itemArt) new Image().src = itemArt;
 for(const person of quest.residents) new Image().src = residentsMap()[person]?.art || 'assets/art/' + person + '.webp';
}
const sfx = name => window.GameSFX?.play(name);
const scaffoldOn = () => state.englishLevel !== 'basic';
const guideLang = () => scaffoldOn() ? 'zh' : 'guide';
const phaseScaffoldOn = phase => scaffoldOn() && GameState.scaffoldStatus(state, questData, phase).active;
function firstTimeAuto(phase){
 if(!scaffoldOn()) return false;
 if(state.memories.some(row => row.type === 'auto_guide' && row.phase === phase)) return false;
 event('auto_guide', {phase});
 store();
 return true;
}
function markLoadOperationHelp(){
 if(!state.operationHelp) state.operationHelp = {};
 if(state.sender) state.operationHelp[state.sender] = true;
}
function saySequence(keys, done, role = 'guide'){
 const queue = [...keys].filter(Boolean);
 (function next(){
  const key = queue.shift();
  if(!key) return done?.();
  say(key, null, next, 1, role);
 })();
}
function say(key, failed, finished, rate = 1, role = 'guide', onResult = null){
 return GameAudio.play(key, receipt => {
  failed?.(receipt);
  if(role === 'prompt' || receipt?.status !== 'no_engine'){
   note = receipt?.status === 'no_engine'
    ? '当前设备暂无合成语音，可看文字继续或点击重听。'
    : '声音未能播放。请检查扬声器后重听。';
   store(); render();
  }
 }, finished, {rate, role, ...(onResult ? {onResult} : {})});
}
function requestVoice(person, mismatch = false){
 const handler = modeOf();
 if(handler?.requestVoice) return handler.requestVoice(activeQuest(), state, person, mismatch);
 const request = state.requests[person];
 if(combo()) return activeQuest().voices.messages[person][request];
 return person + '-' + request + (mismatch ? '' : '-' + state.item);
}
function phaseVoice(language = guideLang()){
 const q = activeQuest();
 if(state.phase === 'mail' && q.voices?.mail && q.residents.every(available)) return language === 'zh' ? q.voices.zhMail : q.voices.mail;
 if((combo() || multiBasket()) && state.phase === 'load') return language === 'zh' ? q.voices.zhLoad : q.voices.load;
 if((combo() || multiBasket() || prepSearch() || nearFarDesk() || whoWhoseMail() || dialogueReply()) && state.phase === 'complete') return language === 'zh' ? q.voices.zhComplete : q.voices.complete;
 if(q.mode === 'fixed_parcel' && state.phase === 'thanks' && language === 'guide') return q.voices.thanks;
 return language + '-' + guideKey();
}
function sayDefaultGuidance(){
 const phase = state.phase, zero = phaseScaffoldOn(phase);
 if(phase === 'desk' || phase === 'who_whose' || phase === 'dialogue') return;
 if(phase === 'route'){
  if(zero){ firstTimeAuto('route'); saySequence(['zh-route', 'where']); }
  else say('where');
  return;
 }
 const first = zero && firstTimeAuto(phase);
 if(phase === 'load' && zero) markLoadOperationHelp();
 if(phase === 'thanks' && activeQuest().mode === 'fixed_parcel'){
  const thanks = activeQuest().voices.thanks;
  if(first) saySequence(['zh-thanks', thanks]); else say(thanks);
  return;
 }
 if(!zero){ say(phaseVoice('guide')); return; }
 if(first){
  const zh = phaseVoice('zh'), en = phaseVoice('guide');
  if(zh === en) say(zh); else saySequence([zh, en]);
  return;
 }
 say(phaseVoice('zh'));
}
function sayIntroGuidance(){
 const q = activeQuest();
 const intro = q.voices.intro[state.reviewPerson];
 if(phaseScaffoldOn('intro') && firstTimeAuto('intro')) saySequence([q.voices.zh.approach, intro]);
 else say(intro);
}
function sayCoveGuidance(){
 const q = activeQuest();
 if(!phaseScaffoldOn('cove')){ say(q.voices.guide.approach); return; }
 if(state.cove) state.cove.operationHelp = true;
 if(firstTimeAuto('cove')) saySequence([q.voices.zh.approach, q.voices.guide.approach]);
 else say(q.voices.zh.approach);
}
function sayCrossingGuide(key){
 if(phaseScaffoldOn('bridge') && (key === 'shore' || key === 'under')){ say('zh-' + key); return; }
 say('guide-' + key);
}
function sayMismatchFlow(request){
 if(phaseScaffoldOn('mismatch')){
  if(firstTimeAuto('mismatch')) saySequence(['zh-mismatch', request]);
  else saySequence([request, 'zh-mismatch']);
  return;
 }
 saySequence([request, 'guide-mismatch']);
}
// Resident thanks stay in English. Only Tangtang's follow-up guidance follows the level.
function sayThanksFlow(residentVoice, followGuide = false, contentAfter = null){
 if(phaseScaffoldOn('thanks')){
  if(firstTimeAuto('thanks')){ saySequence(['zh-thanks', residentVoice, contentAfter]); return; }
  if(followGuide){ saySequence([residentVoice, contentAfter || 'zh-thanks']); return; }
  say(residentVoice); return;
 }
 if(contentAfter){ saySequence([residentVoice, contentAfter]); return; }
 if(followGuide){ saySequence([residentVoice, 'guide-thanks']); return; }
 say(residentVoice);
}
function playLetter(person, repeat = false, resume = false, rate = 1, skipGuide = false){
 stopSound();
 state.sender = person;
 state.played ??= {};
 if(!resume && (repeat || state.played[person])) state.help[person] = Math.max(1, state.help[person] || 0);
 state.played[person] = true;
 const request = state.requests[person], quest = state.questId;
 const tId = GameState.trialKey(state, questData, person);
 state.playbackFailed ??= {};
 state.playbackFailed[person] = false;

 const handlePromptReceipt = receipt => {
  if(state.questId !== quest || state.requests[person] !== request) return;
  if(GameState.trialKey(state, questData, person) !== tId) return;
  // If the child has already left the active task for this sender, treat non-cancel callbacks as stale/cancelled.
  // Allow sealed-letter replay during route selection as an active in-trial play (P1-1).
  const stillActive = (state.phase === 'load' || (state.phase === 'route' && Boolean(activeQuest().sealed))) && state.sender === person;
  const effectiveReceipt = (!stillActive && receipt.status !== 'cancelled')
   ? {...receipt, status: 'cancelled', reason: 'left_task'}
   : receipt;
  const settled = GameState.settlePromptPlay(state, tId, effectiveReceipt);
  if(!settled.applied) return;
  const rec = settled.record;
  const preserveFrozen = Boolean(rec.frozen);
  if(effectiveReceipt.status === 'completed'){
   if(!preserveFrozen){
    state.playbackFailed[person] = false;
    state.heard[person] = true;
   }
   store();
   if(state.phase === 'load' && stillActive && !skipGuide) sayDefaultGuidance();
  } else if(effectiveReceipt.status === 'no_engine'){
   if(!preserveFrozen) state.playbackFailed[person] = true;
   note = '当前设备暂无合成语音，可看文字继续，或点击重听再试。';
   store(); render();
  } else if(effectiveReceipt.status === 'error' || effectiveReceipt.status === 'timeout'){
   if(!preserveFrozen) state.playbackFailed[person] = true;
   note = '声音未能完整播放，请检查扬声器后点重听。';
   store(); render();
  } else if(effectiveReceipt.status === 'cancelled'){
   store();
  }
 };

 if(multiBasket()){
  const round = basketRound(person);
  const voices = round?.voices || [];
  if(window.PhraseAudio && voices.length){
   let syncReceipt = null;
   const handle = PhraseAudio.playKeys(voices, {
    rate,
    role: 'prompt',
    onResult: receipt => {
     if(GameState.ensureTrialPlayback(state, tId).activePlayId === receipt.playId){
      handlePromptReceipt(receipt);
     } else {
      syncReceipt = receipt;
     }
    }
   });
   GameState.beginPromptPlay(state, tId, handle.playId, 'prompt');
   if(syncReceipt) handlePromptReceipt(syncReceipt);
  } else {
   const playId = 'empty-' + Date.now();
   GameState.beginPromptPlay(state, tId, playId, 'prompt');
   handlePromptReceipt({playId, role: 'prompt', source: 'none', status: 'error', reason: 'no_voices'});
  }
  return;
 }
 const key = requestVoice(person);
 let syncReceipt = null;
 const playId = GameAudio.play(key, null, null, {
  rate,
  role: 'prompt',
  onResult: receipt => {
   if(GameState.ensureTrialPlayback(state, tId).activePlayId === receipt.playId){
    handlePromptReceipt(receipt);
   } else {
    syncReceipt = receipt;
   }
  }
 });
 GameState.beginPromptPlay(state, tId, playId, 'prompt');
 if(syncReceipt) handlePromptReceipt(syncReceipt);
}
// Animate only the event, never a render, a replayed voice or a restored save.
// Individual rotate/translate tracks leave the boat's floating transform intact.
const tangtangPoses = {
 letter: [
  {rotate:'8deg', translate:'0 6%'},
  {rotate:'-5deg', translate:'0 -3%', offset:0.65},
  {rotate:'0deg', translate:'0 0'}
 ],
 cargo: [
  {rotate:'0deg'},
  {rotate:'23deg', offset:0.7},
  {} // Settle into the loaded pose defined by the current screen.
 ],
 thanks: [
  {rotate:'0deg', translate:'0 0'},
  {rotate:'12deg', translate:'0 9%', offset:0.45},
  {rotate:'0deg', translate:'0 0'}
 ],
 idle: [
  {rotate:'0deg', translate:'0 0'},
  {rotate:'-5deg', translate:'0 -4%', offset:0.35},
  {rotate:'4deg', translate:'0 1%', offset:0.7},
  {rotate:'0deg', translate:'0 0'}
 ]
};
const companions = document.querySelectorAll('#partner img, .onboard-cat');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function stopGesture(){
 for(const image of companions){
  for(const animation of image.getAnimations()){
   if(animation.id === 'tangtang') animation.cancel();
  }
 }
}
reduceMotion.addEventListener('change', stopGesture);
function gesture(event, duration = 480){
 stopGesture();
 if(reduceMotion.matches) return;
 for(const image of companions){
  image.animate(tangtangPoses[event], {id:'tangtang', duration, easing:'ease-in-out'});
 }
}

const IDLE_HELP_MS = 9000;
let idleTimer = 0;
function idleHelpAllowed(){
 if(!scaffoldOn() || state.phase === 'complete' || document.hidden) return false;
 if($('restGuard')?.open || timeGuard?.isLocked?.()) return false;
 return !$('dialog').open;
}
function clearIdleHint(){
 clearTimeout(idleTimer); idleTimer = 0;
 $('help').classList.remove('idle-hint');
}
function armIdleHelp(delay = IDLE_HELP_MS){
 clearTimeout(idleTimer); idleTimer = 0;
 if(!idleHelpAllowed()) return;
 idleTimer = setTimeout(runIdleHelp, delay);
}
function runIdleHelp(){
 idleTimer = 0;
 if(!idleHelpAllowed()) return;
 if(GameAudio.current){ armIdleHelp(1500); return; }
 $('help').classList.add('idle-hint');
 gesture('idle', 1400);
}
// Any tap or key resets the quiet help timer; switching to English-first clears the hint.
function noteActivity(){
 timeGuard?.noteActivity?.();
 $('help').classList.remove('idle-hint');
 if(!idleHelpAllowed()){ clearTimeout(idleTimer); idleTimer = 0; return; }
 armIdleHelp();
}
function selectLetter(person){
 if(!available(person)) return;
 stopSound();
 if(combo() && state.sender !== person) state.cargo = null;
 if(multiBasket() && state.sender !== person){ state.basket = []; state.cargo = null; state.basketFeedback = null; }
 sfx('letter');
 state.phase = 'load'; state.sender = person; note = '';
 const first = phaseScaffoldOn('load') && firstTimeAuto('load');
 if(first) markLoadOperationHelp();
 update();
 if(first){
  say('zh-load', null, () => {
   if(state.phase === 'load' && state.sender === person) playLetter(person, false, false, 1, true);
  }, 1, 'guide');
 } else playLetter(person);
 gesture('letter');
}
function activeRunId(questId){
 if(state.dailyReview?.questId === questId) return state.dailyReview.runId;
 if(state.bagRun?.questId === questId) return state.bagRun.runId;
 return null;
}
function available(person){
 const q = activeQuest();
 if(!q.residents.includes(person)) return false;
 const runId = activeRunId(q.id);
 const handler = modeOf(q);
 if(handler?.isResidentAvailable) return handler.isResidentAvailable(q, state, person, runId);
 if(combo()) return !state.memories.some(e => e.type === 'delivery' && e.questId === q.id && e.person === person && (!runId || e.reviewRun === runId));
 if(runId){
  if(q.mode === 'review_single' && person !== state.reviewPerson) return false;
  return !state.memories.some(e => e.type === 'delivery' && e.questId === q.id && e.person === person && e.reviewRun === runId);
 }
 if(q.mode === 'fixed_parcel') return !state.birdInvited;
 return q.mode === 'review_single' ? person === state.reviewPerson : !state.lit.includes(person);
}
function commitComboCargo(){
 if(state.bagRun) return;
 const person = state.sender;
 const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
 const challengeId = reviewRun ? person + ':review:' + reviewRun : person;
 const tId = GameState.trialKey(state, questData, person);
 const frozen = GameState.freezeTrialChoice(state, tId);
 const pb = GameState.trialPlaybackStatus(state, tId);
 const hasTracked = Boolean(state.trialPlayback?.[tId]);
 const rawSnap = state.firstChoiceSnapshot?.[person] || null;
 const snap = rawSnap && (!rawSnap.trialId || rawSnap.trialId === tId) ? rawSnap : null;
 const heardOk = snap ? Boolean(snap.heard) : (hasTracked ? pb.heardComplete : !!state.heard[person]);
 const failedOk = snap ? Boolean(snap.playbackFailed) : (hasTracked ? pb.playbackFailed : !!state.playbackFailed[person]);
 const firstChoiceId = snap?.choiceId || state.firstChoice?.[person] || state.cargo;
 const firstChoiceObj = candidate(firstChoiceId);
 const selectedObj = candidate(state.cargo);
 const candidates = state.comboChoices[person] || [];
 const swappedBeforeCommit = Boolean(firstChoiceId && firstChoiceId !== state.cargo);
 const repeatAtFirst = snap ? Boolean(snap.repeat) : !!state.help[person];
 const slowAtFirst = snap ? Boolean(snap.slowPlay) : !!state.slowHelp?.[person];
 const answerAtFirst = snap ? Boolean(snap.answerShown) : !!(state.exposed[person] || state.corrected[person]);
 const opHelpAtFirst = snap ? Boolean(snap.operationHelp) : !!state.operationHelp[person];
 let helpAfterFirst = null;
 if(swappedBeforeCommit && snap){
  if((state.exposed[person] || state.corrected[person]) && !answerAtFirst) helpAfterFirst = 'hint';
  else if(state.slowHelp?.[person] && !slowAtFirst) helpAfterFirst = 'slow';
  else if(state.help?.[person] && !repeatAtFirst) helpAfterFirst = 'repeat';
 }
 const trial = {
  recordVersion: 2,
  person, questId:state.questId, challengeId, trialId: tId, ...(reviewRun ? {reviewRun} : {}),
  target:candidate(state.requests[person]),
  firstChoice: firstChoiceObj ? {...firstChoiceObj} : firstChoiceId,
  selected:selectedObj,
  swappedBeforeCommit,
  ...(helpAfterFirst ? {helpAfterFirst} : {}),
  candidates, heard: heardOk,
  audioStatus: snap?.audioStatus || frozen?.status || pb.status,
  audioSource: snap?.audioSource || frozen?.source || pb.source,
  audioPlayId: snap?.audioPlayId || frozen?.playId || pb.playId,
  repeat: repeatAtFirst, slowPlay: slowAtFirst, operationHelp: Boolean(opHelpAtFirst || state.operationHelp[person]), playbackFailed: failedOk,
  answerShown: answerAtFirst, listenOnly:Boolean(state.listenOnly), time:new Date().toISOString()
 };
 if(activeQuest().targetItems){
  trial.pairedContext = peopleList().some(p => p !== person &&
   (state.heard[p] || state.exposed[p] || state.corrected[p] || !available(p)));
 } else if(activeQuest().uniqueOrders){
  const deliveredIds = new Set(
   peopleList()
    .filter(p => p !== person && !available(p))
    .map(p => state.requests[p])
    .filter(Boolean)
  );
  const remainingChoices = candidates.filter(c => !deliveredIds.has(c.id));
  if(remainingChoices.length <= 1) trial.pairedContext = true;
 }
 if(window.Mailbag?.isTestableCombo && !Mailbag.isTestableCombo(candidates, activeQuest(), person)){
  trial.nonTestableGrid = true;
  trial.practiceReason = candidates.length === 4 ? 'non_requestable_choice' : 'incomplete_grid';
 }
 Mailbag.record(state, trial, Assessment.evaluateComboTrial);
}
function commitCargo(person){
 if(state.bagRun) return;
 const legacy = activeQuest().legacyCommitment === true;
 const key = legacy ? state.item + '-' + person : state.questId + ':' + person;
 if(state.commitments[key]) return;
 const tId = GameState.trialKey(state, questData, person);
 const frozen = GameState.freezeTrialChoice(state, tId);
 const pb = GameState.trialPlaybackStatus(state, tId);
 const hasTracked = Boolean(state.trialPlayback?.[tId]);
 const rawSnap = state.firstChoiceSnapshot?.[person] || null;
 const snap = rawSnap && (!rawSnap.trialId || rawSnap.trialId === tId) ? rawSnap : null;
 const heardOk = snap ? Boolean(snap.heard) : (hasTracked ? pb.heardComplete : !!state.heard[person]);
 const failedOk = snap ? Boolean(snap.playbackFailed) : (hasTracked ? pb.playbackFailed : !!state.playbackFailed[person]);
 const firstChoiceId = snap?.choiceId || state.firstChoice?.[person] || state.cargo;
 const swappedBeforeCommit = Boolean(firstChoiceId && firstChoiceId !== state.cargo);
 const repeatAtFirst = snap ? Boolean(snap.repeat) : (state.help[person] || 0) > 0;
 const slowAtFirst = snap ? Boolean(snap.slowPlay) : (state.slowHelp?.[person] || 0) > 0;
 const answerAtFirst = snap ? Boolean(snap.answerShown) : !!(state.corrected[person] || state.exposed[person]);
 let helpAfterFirst = null;
 if(swappedBeforeCommit && snap){
  if((state.corrected[person] || state.exposed[person]) && !answerAtFirst) helpAfterFirst = 'hint';
  else if((state.slowHelp?.[person] || 0) > 0 && !slowAtFirst) helpAfterFirst = 'slow';
  else if((state.help?.[person] || 0) > 0 && !repeatAtFirst) helpAfterFirst = 'repeat';
 }
 const trial = {
  recordVersion: 2,
  person, item: state.item, color: state.cargo, requested: state.requests[person], trialId: tId,
  firstChoice: firstChoiceId,
  swappedBeforeCommit,
  ...(helpAfterFirst ? {helpAfterFirst} : {}),
  heard: heardOk, playbackFailed: failedOk,
  audioStatus: snap?.audioStatus || frozen?.status || pb.status,
  audioSource: snap?.audioSource || frozen?.source || pb.source,
  audioPlayId: snap?.audioPlayId || frozen?.playId || pb.playId,
  repeat: repeatAtFirst,
  slowPlay: slowAtFirst,
  answerShown: answerAtFirst,
  listenOnly: Boolean(state.listenOnly),
  time: new Date().toISOString()
 };
 state.commitments[key] = trial;
 const isLegacy = activeQuest().lightsHouses ? state.legacyLamp : state.legacyReview;
 const level = Assessment.evaluateListeningTrial(trial, isLegacy);
 const dup = Boolean(tId && state.observations.some(o => o.trialId && o.trialId === tId));
 if(level && !dup){
  const obs = Assessment.createObservation({skill: 'listen', word: trial.requested, level, person, item: state.item, questId: state.questId, startersVocab});
  obs.recordVersion = 2;
  obs.trialId = tId;
  state.observations.push(obs);
 }
}
function basketCapacity(person = state.sender){
 const round = basketRound(person);
 return window.BasketBuilder?.orderCapacity ? BasketBuilder.orderCapacity(round?.order, round) : 5;
}
function addBasketItem(itemId){
 if(state.phase !== 'load' || !multiBasket()) return;
 if(state.sender){
  GameState.freezeTrialChoice(state, GameState.trialKey(state, questData, state.sender));
  state.firstChoice ??= {};
  if(!state.firstChoice[state.sender]) state.firstChoice[state.sender] = itemId;
 }
 const cap = basketCapacity(state.sender);
 state.basket = BasketBuilder.addItem(state.basket || [], itemId, cap);
 state.cargo = state.basket[0] || null;
 state.basketFeedback = null;
 sfx('load');
 note = 'Basket: ' + state.basket.length + ' / ' + cap;
 update();
 gesture('cargo');
}
function removeBasketItem(index){
 if(state.phase !== 'load' || !multiBasket()) return;
 const cap = basketCapacity(state.sender);
 state.basket = BasketBuilder.removeAt(state.basket || [], index);
 state.cargo = state.basket[0] || null;
 state.basketFeedback = null;
 sfx('tap');
 note = state.basket.length ? 'Basket: ' + state.basket.length + ' / ' + cap : '';
 update();
}
function clearMainBasket(){
 if(!multiBasket()) return;
 state.basket = [];
 state.cargo = null;
 state.basketFeedback = null;
 sfx('tap');
 note = '';
 update();
}
function commitBasketCargo(person, result, destination){
 if(state.bagRun) return;
 const round = basketRound(person);
 if(!round) return;
 const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
 const key = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':' + person;
 if(state.commitments[key]) return;
 const tId = GameState.trialKey(state, questData, person);
 const frozen = GameState.freezeTrialChoice(state, tId);
 const pb = GameState.trialPlaybackStatus(state, tId);
 const hasTracked = Boolean(state.trialPlayback?.[tId]);
 const heardOk = hasTracked ? pb.heardComplete : !!state.heard[person];
 const failedOk = hasTracked ? pb.playbackFailed : !!state.playbackFailed[person];
 const trial = BasketBuilder.createSubmissionTrial({
  person,
  questId: state.questId,
  challengeId: reviewRun ? round.id + ':review:' + reviewRun : round.id,
  trialId: tId,
  meal: round.meal || null,
  order: round.order,
  basket: state.basket || [],
  firstChoice: state.firstChoice?.[person] || state.basket?.[0] || null,
  destination: destination || person,
  questData,
  audio: {
   heard: heardOk,
   playbackFailed: failedOk,
   status: frozen?.status || pb.status,
   source: frozen?.source || pb.source,
   playId: frozen?.playId || pb.playId
  },
  help: {
   repeat: !!state.help[person],
   slowPlay: !!state.slowHelp?.[person],
   answerShown: !!(state.exposed[person] || state.corrected[person]),
   textRevealed: Boolean(state.basketTextRevealed?.[person])
  },
  listenOnly: Boolean(state.listenOnly)
 });
 if(result && typeof result.exact === 'boolean' && !trial.wrongDestination){
  trial.exact = result.exact;
  trial.missing = result.missing || trial.missing;
  trial.extra = result.extra || trial.extra;
 }
 const alreadyObs = Boolean(tId && state.observations.some(o => o.trialId && o.trialId === tId));
 const obs = alreadyObs ? null : Assessment.evaluateBasketTrial(trial, state.commitments[key]);
 state.commitments[key] = trial;
 if(obs) state.observations.push(obs);
}
function loadCargo(id){
 if(state.phase !== 'load') return;
 const choices = modeOf()?.cargoChoices?.(activeQuest(), state) || (combo() ? state.comboChoices[state.sender].map(c => c.id) : state.order);
 if(!choices.includes(id)) return;
 if(state.sender){
  const tId = GameState.trialKey(state, questData, state.sender);
  const frozenPb = GameState.freezeTrialChoice(state, tId);
  const pb = GameState.trialPlaybackStatus(state, tId);
  const hasTracked = Boolean(state.trialPlayback?.[tId]);
  state.firstChoice ??= {};
  state.firstChoiceSnapshot ??= {};
  const existingSnap = state.firstChoiceSnapshot[state.sender];
  if(!existingSnap || (existingSnap.trialId && existingSnap.trialId !== tId)){
   state.firstChoice[state.sender] = id;
   state.firstChoiceSnapshot[state.sender] = {
    trialId: tId,
    choiceId: id,
    repeat: Boolean(state.help?.[state.sender]),
    slowPlay: Boolean(state.slowHelp?.[state.sender]),
    answerShown: Boolean(state.exposed?.[state.sender] || state.corrected?.[state.sender]),
    operationHelp: Boolean(state.operationHelp?.[state.sender]),
    heard: hasTracked ? pb.heardComplete : Boolean(state.heard?.[state.sender]),
    playbackFailed: hasTracked ? pb.playbackFailed : Boolean(state.playbackFailed?.[state.sender]),
    audioStatus: frozenPb?.status || pb.status,
    audioSource: frozenPb?.source || pb.source,
    audioPlayId: frozenPb?.playId || pb.playId
   };
  }
 }
 sfx('load');
 state.cargo = id; note = 'On board: ' + cargoLabel(id); update();
 gesture('cargo');
}
function sail(){
 if(!state.cargo) return;
 stopSound();
 const pending = peopleList().filter(available);
 state.phase = 'route'; note = '';
 if(pending.length === 1){ depart(pending[0], 'only_route'); return; }
 sayDefaultGuidance(); update();
}
function depart(person, method, source = null){
 if(!available(person) || !state.cargo) return;
 const choosing = state.phase === 'route';
 if(choosing && activeQuest().sealed && !state.routeAttempts[state.sender]){
  const sender = state.sender;
  state.routeAttempts[sender] = person;
  const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
  const sealedKey = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':route:' + sender;
  if(!state.bagRun && !state.commitments[sealedKey]){
   const tId = GameState.trialKey(state, questData, sender);
   const frozen = GameState.freezeTrialChoice(state, tId);
   const pb = GameState.trialPlaybackStatus(state, tId);
   const hasTracked = Boolean(state.trialPlayback?.[tId]);
   const heardOk = hasTracked ? pb.heardComplete : !!state.heard[sender];
   const failedOk = hasTracked ? pb.playbackFailed : !!state.playbackFailed[sender];
   const onlyOption = method === 'only_route';
   const routeTrial = {
    recordVersion: 2,
    mode: 'sealed_route',
    person: sender,
    questId: state.questId,
    challengeId: 'route:' + sender,
    trialId: tId + ':route',
    targetPerson: sender,
    selectedPerson: person,
    exact: person === sender,
    onlyOption,
    heard: heardOk,
    playbackFailed: failedOk,
    audioStatus: frozen?.status || pb.status,
    audioSource: frozen?.source || pb.source,
    audioPlayId: frozen?.playId || pb.playId,
    repeat: !!state.help[sender],
    slowPlay: !!state.slowHelp?.[sender],
    answerShown: Boolean(state.speechHelp),
    time: new Date().toISOString()
   };
   const cls = Assessment.classifyListeningTrial(routeTrial);
   if(cls.level === 'excluded'){
    routeTrial.excluded = true;
    routeTrial.exclusionReason = cls.reason;
   }
   state.commitments[sealedKey] = routeTrial;
   if(cls.eligible && !state.observations.some(o => o.trialId && o.trialId === routeTrial.trialId)){
    const obs = Assessment.createObservation({skill: 'listen', word: sender, level: cls.level, person: sender, item: state.item, questId: state.questId, startersVocab});
    obs.recordVersion = 2;
    obs.trialId = routeTrial.trialId;
    obs.mode = 'sealed_route';
    state.observations.push(obs);
   }
  }
 }
 if(choosing && combo()) commitComboCargo();
 else if(choosing && multiBasket()){
  const round = basketRound(state.sender);
  const res = round ? BasketBuilder.evaluateBasket(state.basket || [], round.order, questData) : null;
  commitBasketCargo(state.sender, res, person);
 }
 else if(choosing && person === state.sender) commitCargo(person);
 if(choosing && peopleList().filter(available).length > 1 && !['gesture','only_route'].includes(method)){
  observe('speak', person, method, person, source || 'parent_confirm');
 }
 event('depart', {cargo: state.cargo, destination: person, method});
 sfx('sail');
 state.dest = person; state.phase = 'bridge'; state.crossing = Crossing.initial();
 note = ''; update(); sayDefaultGuidance();
}
function arrive(){ state.phase = 'deliver'; state.crossing = null; note = ''; update(); sayDefaultGuidance(); }
function deliver(){
 if(state.phase !== 'deliver') return;
 const p = state.dest;
 if(multiBasket()){
  const round = basketRound(p);
  const res = round ? BasketBuilder.evaluateBasket(state.basket || [], round.order, questData) : {exact: false, zhHint: '这篮食物是另一位朋友点的哦。', enHint: 'This basket belongs to another friend.'};
  if(p === state.sender) commitBasketCargo(p, res);
  if(!round || p !== state.sender || !res.exact){
   sfx('mismatch');
   const alreadyMissed = Boolean(state.corrected[state.sender || p]);
   state.phase = 'mismatch';
   state.corrected[state.sender || p] = true;
   const twoStep = alreadyMissed && res.stepHints?.length ? (' ' + res.stepHints.join('；')) : '';
   state.basketFeedback = p !== state.sender
    ? (scaffoldOn() ? '这篮是 ' + residentZh(state.sender) + ' 点的餐，改送过去看看吧！' : 'That order is for ' + residentName(state.sender) + '!')
    : (scaffoldOn() ? (res.zhHint + twoStep) : res.enHint);
   event('wrong_delivery', {person: p});
   sayMismatchFlow(round?.voices?.[0] || 'guide-mismatch');
   update();
   return;
  }
  const orderText = BasketBuilder.formatOrderEn(round.order, questData).replace(/, please\.$/i, '').toLowerCase();
  const runId = activeRunId(state.questId);
  event('delivery', {
   person: p, questId: state.questId, item: round.order[0].item,
   orderText, basketItems: round.order.map(o => o.item),
   ...(runId ? {reviewRun: runId} : {})
  });
  state.phase = 'thanks';
  state.cargo = null;
  state.basket = [];
  state.basketFeedback = null;
  const q = activeQuest();
  sfx('deliver');
  gesture('thanks');
  WorldView.celebrate($('world'), p, 'Yum! Thank you!');
  $('world').classList.remove('just-delivered');
  void $('world').offsetWidth;
  $('world').classList.add('just-delivered');
  if(!q.residents.some(available)) finishQuest();
  update();
  sayThanksFlow(modeOf(q)?.thanksVoice?.(q, p) || 'fruit-thanks');
  return;
 }
 if(state.requests[p] !== state.cargo || (activeQuest().uniqueOrders && p !== state.sender)){
  sfx('mismatch');
  state.phase = 'mismatch'; state.corrected[activeQuest().uniqueOrders ? state.sender : p] = true; event('wrong_delivery', {person: p});
  const voicePerson = activeQuest().uniqueOrders ? state.sender : p;
  sayMismatchFlow(requestVoice(voicePerson, true)); update(); return;
 }
 const goods = combo() ? candidate(state.cargo) : {item:state.item, color:state.cargo};
 const runId = activeRunId(state.questId);
 event('delivery', {person:p, questId:state.questId, item:goods.item, color:goods.color, ...(runId ? {reviewRun: runId} : {})});
 state.phase = 'thanks'; state.cargo = null;
 const q = activeQuest();
 sfx(q.lightsHouses ? 'lamp' : 'deliver');
 gesture('thanks');
 WorldView.celebrate($('world'), p, q.quantity ? 'Yum! Thank you!' : 'Thank you!');
 $('world').classList.remove('just-delivered');
 void $('world').offsetWidth;
 $('world').classList.add('just-delivered');
 if(q.mode === 'fixed_parcel'){
  state.birdInvited = true; finishQuest(); update(); sayThanksFlow(q.voices.thanks); return;
 }
 if(combo()){
  if(!q.residents.some(available)) finishQuest();
  update(); sayThanksFlow(modeOf(q)?.thanksVoice?.(q, p) || q.voices.thanks[p]); return;
 }
 if(q.lightsHouses){
  if(!state.lit.includes(p)) state.lit.push(p);
  if(state.lit.length === q.residents.length){ state.postDay = GameState.dateKey(); finishQuest(); }
 } else if(q.mode === 'review_single'){
  state.reviewDone = true; finishQuest();
  state.reviewPerson = p;
  state.hatColor = state.requests[p];
 }
 const finalLamp = q.lightsHouses && state.lit.length === q.residents.length;
 sayThanksFlow(p + '-thanks', true, finalLamp ? coveQuest().voices.night : null);
 update();
 // Only a live delivery pauses on both windows. Restored trips open on the sail.
 if(finalLamp && !matchMedia('(prefers-reduced-motion: reduce)').matches){
  $('riverLight').animate({opacity:[0,0,1], offset:[0,0.6,1]}, 1900);
  $('reedStrap').animate({opacity:[0,0,1], visibility:['hidden','hidden','visible'], offset:[0,0.8,1]}, 2450);
 }
}
function advanceDelivery(){
 const quest = nextQuest();
 if(!quest) return;
 preloadFor(quest);
 state = GameState.startDelivery(state, quest);
 if(quest.mode === 'fixed_parcel'){
  state.crossing = Crossing.initial();
  event('depart', {cargo:state.cargo, destination:state.dest, method:'only_route'});
 }
 note = ''; update(); sayDefaultGuidance();
}
function allPlayableVoiceKeys(){
 const idx = window.MoonlightData?.voiceIndex;
 if(!idx) return null;
 return new Set([...(idx.keys || []), ...(idx.pending || [])]);
}
function buildTargetDailySession(){
 if(!window.AdaptivePost?.buildTargetReviewSession) return null;
 return AdaptivePost.buildTargetReviewSession(state, questData, {
  today: GameState.dateKey(),
  maxTargets: 3,
  voiceKeys: allPlayableVoiceKeys(),
  requireRecordedVoice: false,
  allowUnlockedFallback: true
 });
}
function hasDailyReviewAvailable(){
 const built = buildTargetDailySession();
 if(built?.session?.items?.length) return true;
 const diag = Assessment.diagnoseErrors(state.observations);
 return Boolean(GameState.reviewPlan(state, questData, diag.weakWords));
}
function startDailyReview(){
 const built = buildTargetDailySession();
 if(built?.session?.items?.length && typeof GameState.startTargetReview === 'function'){
  const next = GameState.startTargetReview(state, questData, built.session, {today: GameState.dateKey()});
  if(next){
   stopSound();
   mountedProto = null;
   const targetQuest = next.adaptiveQuest || questData.quests.find(q => q.id === next.questId);
   if(targetQuest) preloadFor(targetQuest);
   state = next;
   // P0-2: Never spoil target review words on the child screen before listening!
   note = 'Daily Post is ready! Open a letter and listen closely.';
   update();
   if(!['search', 'desk', 'who_whose', 'dialogue'].includes(state.phase)) sayDefaultGuidance();
   return true;
  }
 }
 const diag = Assessment.diagnoseErrors(state.observations);
 const next = GameState.startDailyReview(state, questData, diag.weakWords);
 if(!next){
  note = '当前到期目标处于家庭保留组或暂无可复习题，可直接继续主线航程。';
  render();
  return false;
 }
 stopSound();
 const reviewQuest = questData.quests.find(q => q.id === next.questId);
 preloadFor(reviewQuest);
 state = next;
 note = 'Daily Post is ready! Open a letter and listen closely.';
 update();
 sayDefaultGuidance();
 return true;
}
// Replay the finished mailbag with fresh requests; the journal and the first-choice
// evidence for this quest are kept, so replay trials add no duplicate observation.
function replayBag(){
 stopSound();
 const quest = activeQuest();
 if(quest.mode !== 'combo_delivery' || !state.completedQuests.includes(quest.id)) return;
 const next = GameState.startReplayBag(state, quest);
 if(!next) return;
 preloadFor(quest);
 state = next;
 note = ''; update(); sayDefaultGuidance();
}
function startAdaptiveExpress(){
 if(!window.AdaptivePost) return;
 const diag = Assessment.diagnoseErrors(state.observations);
 const next = AdaptivePost.startAdaptiveExpress(state, questData, {
  diag,
  shuffle: GameState.shuffle,
  draw: GameState.drawFrom
 });
 if(!next) return;
 stopSound();
 preloadFor(next.adaptiveQuest);
 state = next;
 note = 'Daily Express 2.0 is ready! Open a letter and listen closely.';
 update();
 sayDefaultGuidance();
}
function finishQuest(){
 const q = activeQuest();
 if(!q || q.mode === 'adaptive_mix' || q.mode === 'search_review') return;
 if(state.dailyReview?.questId === state.questId) return;
 if(!questData.quests.some(item => item.id === state.questId)) return;
 if(!state.completedQuests.includes(state.questId)) state.completedQuests.push(state.questId);
}
function unlock(quest){
 state.unlockedResidents = [...new Set([...state.unlockedResidents, ...quest.residents])];
}
function home(){
 stopSound();
 const q = activeQuest();
 if(multiBasket() && state.phase === 'mismatch' && state.sender){
  state.phase = 'load'; state.dest = null; note = ''; update(); return;
 }
 const revisitRun = state.bagRun?.questId === q.id;
 if(!revisitRun && q.mode === 'fixed_parcel' && state.birdInvited){ advanceDelivery(); return; }
 if(!revisitRun && q.mode === 'review_single' && state.reviewDone && coveQuest()){ introduceFrog(); return; }
 const questDone = revisitRun
  ? !q.residents.some(available)
  : (combo() || multiBasket()) ? !q.residents.some(available) : state.completedQuests.includes(q.id);
 if(questDone && state.dailyReview && ['target_review', 'basket_review', 'search_review'].includes(state.dailyReview.reviewKind)){
  const hasMore = Array.isArray(state.dailyReview.queue) && state.dailyReview.queue.length > 0;
  state = GameState.advanceTargetReview(state, questData, {today: GameState.dateKey()});
  mountedProto = null;
  note = hasMore
   ? '下一项跨日复习准备好啦，仔细听一听再选吧！'
   : '今日跨日复习完成，已回到主线航程！';
  const nextQ = activeQuest();
  if(nextQ) preloadFor(nextQ);
  update();
  if(!['search', 'desk', 'who_whose', 'dialogue'].includes(state.phase)) sayDefaultGuidance();
  return;
 }
 state.phase = questDone ? 'complete' : 'mail';
 state.dest = null; state.sender = null; state.cargo = null; state.basket = []; state.basketFeedback = null; state.speechHelp = 0; note = ''; update(); sayDefaultGuidance();
}
function review(){
 const reviewQuest = questByMode('review_single');
 preloadFor(reviewQuest);
 const firstItem = firstQuest.item;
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
 state.slowHelp = {};
 state.firstChoice = {};
 state.firstChoiceSnapshot = {};
 state.basketTextRevealed = {};
 state.playbackFailed = {};
 state.operationHelp = {};
 state.trialPlayback = {};
 state.speechHelp = 0;
 state.heard = {}; state.played = {}; state.exposed = {}; state.corrected = {};
 state.sender = null; state.dest = null; state.cargo = null; note = ''; update(); sayDefaultGuidance();
}
function introduceFrog(){
 const quest = coveQuest();
 preloadFor(quest);
 const hat = state.memories.filter(row => row.type === 'delivery' && row.item === 'hat').at(-1);
 state.reviewPerson = hat?.person || state.reviewPerson;
 state.hatColor = hat?.color || state.hatColor || state.requests[state.reviewPerson];
 unlock(quest); state.questId = quest.id; state.item = quest.item; state.phase = 'intro';
 state.dest = state.sender = state.cargo = null;
 note = ''; update(); sayIntroGuidance();
}

function enterCove(){
 if(state.phase !== 'intro') return;
 if(!state.cove) state.cove = GameState.newCove(activeQuest(), ReedCove.initial(), preview ? 'red' : undefined);
 state.phase = 'cove'; note = ''; update(); sayCoveGuidance();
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
  sfx('deliver');
  gesture('thanks');
  c.returned = true; event('bag_returned', {questId:state.questId, id});
  $('answerHint').hidden = true;
  say(phaseScaffoldOn('cove') ? 'zh-thanks' : 'guide-thanks');
 } else {
  sfx('mismatch');
 }
 renderPhaseCopy();
 storeNow();
 return correct;
}

function openInvitation(){
 if(state.phase !== 'cove' || !state.cove?.returned || state.invitationOpened) return;
 stopSound(); state.invitationOpened = true; state.phase = 'invitation';
 finishQuest(); event('bird_invitation'); note = ''; update(); say(activeQuest().voices.reveal);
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
   const walking = scene.heldId === c.scene.heldId && scene.x !== c.scene.x;
   const pickedUp = scene.heldId && scene.heldId !== c.scene.heldId;
   c.scene = scene;
   if(pickedUp){
    renderPhaseCopy();
    const firstPickup = !state.memories.some(row => row.type === 'cove_pickup' && row.questId === state.questId);
    event('cove_pickup', {questId:state.questId, id:scene.heldId});
    if(firstPickup && !audio){
     c.operationHelp = true;
     const q = activeQuest();
     if(phaseScaffoldOn('cove')) saySequence([q.voices.zh.return, q.voices.guide.return]);
     else say(q.voices.guide.return);
    }
   }
   (pickedUp || !walking) ? storeNow() : storeSoon();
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
function actionZh(label){
 if(!scaffoldOn()) return '';
 const ui = questData.ui || {};
 if(ui.actions?.[label]) return ui.actions[label];
 for(const [prefix, template] of Object.entries(ui.patterns || {})){
  if(!label.startsWith(prefix)) continue;
  const rest = label.slice(prefix.length);
  const person = Object.entries(residentsMap()).find(([, info]) => info.name === rest)?.[0];
  return template.replace('{name}', person ? residentZh(person) : rest);
 }
 return '';
}
function choose(label, fn, classes = '', content = null){
 let el;
 if(content) el = action(label, fn, classes, content);
 else {
  const symbols = {'Set sail':'boat','Listen again':'speaker','Slow':'slow','Say it':'mic','Listening…':'mic','Echo with Tangtang':'mic','Hide echo':'mic','Open mailbag':'mail','Change cargo':'parcel','Clear basket':'back',
   'Back to port':'back','Read your letter':'mail','Sail home':'boat','Journal':'book','River Map':'compass','Back to main trip':'boat','Play again':'back','Open new mail':'mail',
   'Daily Express 2.0':'compass','Deliver this bag again':'parcel'};
  const glyph = symbols[label] || (label.startsWith('Give it') ? 'parcel' : label.startsWith('Visit') ? 'boat' : '');
  const zh = actionZh(label);
  const body = '<span class="action-label">' + label + (zh ? ' <small class="action-zh" lang="zh-CN">' + zh + '</small>' : '') + '</span>';
  el = action(label, fn, classes, (glyph ? icon(glyph) : '') + body);
 }
 $('choices').append(el); return el;
}
const face = p => '<img class="resident" src="' + (residentsMap()[p]?.art || 'assets/art/' + p + '.webp') + '" alt="">';
function cargoLabel(id){
 const handler = modeOf();
 if(handler?.cargoLabel) return handler.cargoLabel(activeQuest(), questData, id, state);
 const c = combo() && candidate(id);
 return c ? GameState.cargoName(questData, c.color, c.item) : id + ' ' + state.item;
}
function cargoArt(color){
 const handler = modeOf();
 if(handler?.cargoArt) return handler.cargoArt(activeQuest(), questData, color, state);
 if(combo()) return '<img class="cargo-art direct" src="' + candidate(color).art + '" alt="">';
 const art = itemsMap()[state.item]?.art || ('assets/art/' + state.item + '.webp');
 return '<img class="cargo-art ' + color + '" src="' + art + '" alt="">';
}
function listenAgain(){ note = 'Playing the letter again.'; playLetter(state.sender, true); update(); }
function listenSlow(){
 note = 'Playing slowly (0.8×).';
 if(state.sender){
  state.slowHelp ??= {};
  state.slowHelp[state.sender] = (state.slowHelp[state.sender] || 0) + 1;
 }
 playLetter(state.sender, false, false, 0.8);
 update();
}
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
 if(state.phase === 'desk' || state.phase === 'who_whose' || state.phase === 'dialogue'){
  note = language === 'zh' ? phaseCopy()[3] : '';
  event('instructions', {phase: state.phase, language}); update(); return;
 }
 if(combo() && state.phase === 'load') state.operationHelp[state.sender] = true;
 if(language === 'guide' && state.phase === 'route') state.speechHelp = Math.max(state.speechHelp, 1);
 note = language === 'zh' ? phaseCopy()[3] : '';
 event('instructions', {phase: state.phase, language}); update(); say(phaseVoice(language));
}
function hint(){ instructions('zh'); }
function answerClue(){
 const p = state.sender;
 if(state.phase === 'cove' && !state.cove.returned){
  state.cove.answerShown = true; note = '青蛙要找' + colorZh(state.cove.target.color) + '色的包。';
  event('answer_clue', {questId:state.questId}); update(); say(activeQuest().voices.answers[state.cove.target.color]); return;
 }
 if(state.phase === 'load'){
  if(multiBasket()){
   const round = basketRound(p);
   state.exposed[p] = true;
   note = round ? '糖糖说：需要 ' + BasketBuilder.formatOrderZh(round.order, questData) + '。' : '';
   event('answer_clue', {person: p, questId: state.questId});
   update();
   if(round?.voices?.length && window.PhraseAudio) PhraseAudio.playKeys(round.voices);
   return;
  }
  const target = combo() ? candidate(state.requests[p]) : {color:state.requests[p], item:state.item};
  const modifier = colorsMap()[target.color];
  state.exposed[p] = true; note = '糖糖说：信里要' + (modifier?.quantity ? GameState.cargoZh(questData, target.color, target.item)
   : colorZh(target.color) + (modifier?.dimension ? '的' : '色的') + itemZh(target.item)) + '。';
  event('answer_clue', {person:p, item:target.item, questId:state.questId}); say(combo() ? activeQuest().voices.answers[target.id] : 'zh-' + state.requests[p] + '-' + state.item);
 } else if(state.phase === 'route'){
  state.speechHelp = 3; note = '糖糖示范了一个目的地。'; say(combo() ? activeQuest().voices.destinations[p] : p);
 }
 update();
}
function phaseCopy(){
 const who = residentName(state.dest);
 const carried = combo() ? candidate(state.cargo) : null;
 const item = activeQuest().quantity && carried ? 'basket' : itemName(carried?.item || state.item);
 switch(state.phase){
 case 'strap': return ['River lights', 'Something in the reeds…', 'A strap is caught in the reeds.', '灯光照出了一截包带。可以回家了。'];
 case 'intro': return [residentName(state.reviewPerson), 'Come and meet Frog!', 'Follow your friend to Reed Cove.', '跟着戴帽子的朋友去芦苇湾找青蛙。'];
 case 'cove':
  if(state.cove.returned) return ['Frog', 'Thank you!', 'Open the bag. Who is the letter for?', '点包口，看看信是寄给谁的。'];
  if(state.cove.scene.heldId) return ['Reed Cove', 'Back to Frog', 'Tap Frog to go back. Tap Frog again when you arrive.', '点青蛙回到它身边。站定后再点青蛙，把手里的东西递给它。'];
  return ['Reed Cove', 'Frog lost something.', 'Listen to Frog. Bring your find back to the dock.', '听青蛙的留言，靠近物件拿起，可以换，最后回码头交还。'];
 case 'search':
  if(activeQuest().clueKind === 'place_time'){
   return ['Tangtang', activeQuest().name || 'Morning to Evening', 'Pick the right place and time of day along the street!', '听线索，在小镇街巷找到正确地点与时间（清晨/下午/傍晚）的包裹！'];
  }
  if(activeQuest().clueKind === 'guest'){
   return ['Tangtang', activeQuest().name || 'Guess the Funny Guest', 'Find the birthday guest who matches the description!', '满月生日庆典开始啦！按外貌特征找到奇幻来宾，把礼物交给他！'];
  }
  if(activeQuest().clueKind === 'action'){
   return ['Tangtang', activeQuest().name || 'Who Is Jumping?', 'Find the friend doing the right action on Sunny Beach!', '听线索，在阳光海滩上找到正在做对应动作的小伙伴，把礼物交给他！'];
  }
  return ['Tangtang', activeQuest().name || 'Where Is the Clock?', 'Check in, on, under, and next to each spot!', '听线索，点点桌子下面、木箱里面、椅子上面或旁边，找出藏好的物件！'];
 case 'desk':
  return ['Tangtang', activeQuest().name || 'Forest School Art Studio', 'Sort this/that on the desk, or use the stamp sketchbook!', '听听画室英文指令，在近远整理台或邮戳画板上完成任务交给糖糖！'];
 case 'who_whose':
  return ['Tangtang', activeQuest().name || 'Town Family Mailboxes', 'Listen for who or whose, then deliver to the right family mailbox!', '听听是谁的信或失物（who / whose 与人称物主代词），投入对应的家庭邮筒！'];
 case 'dialogue':
  return ['Tangtang', activeQuest().name || 'Harbour Reply Dock', 'Listen to your friend and choose or speak a polite reply!', '听听码头朋友说了什么，试听并选出最礼貌的回信（也可自选开口回答）！'];
 case 'invitation': return ['Frog', 'A birthday invitation!', 'A bird and a cake! Our next letter is for Bird.', '邀请函上画着小鸟和蛋糕。下一趟要给小鸟送信。'];
 case 'mail':
  if(activeQuest().mailCopy && peopleList().every(available)) return ['Tangtang', ...activeQuest().mailCopy];
  return ['Tangtang', activeQuest().lightsHouses ? 'You have mail!' : 'A new letter!', 'Open a letter and listen.', '选一封信，听听居民需要什么。'];
 case 'load':
  if(activeQuest().loadCopy) return [residentName(state.sender) + '’s letter', 'Which basket?', ...activeQuest().loadCopy];
  if(activeQuest().uniqueOrders) return ['Tangtang', 'Which parcel?', 'Listen for the parcel and the animal.', '听清物品和收件的小动物。'];
  if(combo()) return [residentName(state.sender) + '’s letter', 'Which parcel?', 'Listen for the colour and the thing.', '听听颜色和物品，点一件装船，也可以换货。'];
  return [residentName(state.sender) + '’s letter', 'Which ' + item + '?', 'Tap one to put it on the boat.', '点货物装船，再点另一件可以换货。'];
 case 'route': return ['Captain', 'Where to?', 'Say where you want to go, or tap a friend.', '说出目的地，由家长确认，也可以直接点头像指路。'];
 case 'bridge':
  if(state.crossing?.stage === 'walk') return ['Moon Bridge', 'There goes the boat!', 'Walk along the bank to meet Tangtang.', '沿着河岸，去右边的码头和糖糖会合。'];
  if(state.crossing?.stage === 'under') return ['Moon Bridge', 'Under the bridge', 'Look around. Tap the far dock to sail on.', '看看桥下有什么。点右边码头继续航行。'];
  return ['Moon Bridge', 'The bridge is down!', 'Tap a place to walk there.', '点岸边或甲板让邮差走过去，靠近机关再点一下。'];
 case 'under': return ['Under the bridge', 'Look! A moon stamp!', 'Pick it up or sail on.', '可以取印章，也可以直接靠岸。'];
 case 'deliver': return [who + '’s dock', 'Hello, ' + who + '!', 'Give ' + who + ' the ' + item + '.', '点交付，看看居民的反应。'];
 case 'mismatch':
  if(multiBasket() && state.basketFeedback) return [who, 'Check the basket!', state.basketFeedback, state.basketFeedback];
  return [who, 'Listen again.', 'Go back or try another dock.', '可以返回换货，也可以把货送去另一家。'];
 case 'thanks': if(activeQuest().mode === 'fixed_parcel') return [who, 'A birthday invitation!', 'Thank you! The wind blew our jackets and bags away!', '小鸟收到了邀请函。拆开来信，帮朋友们找回包和外套。'];
  return [who, 'Thank you, little postman!', 'There’s a letter for you.', '居民给你寄了一封回信。'];
 default:
  if(activeQuest().completeCopy) return ['Moonlight Post', ...activeQuest().completeCopy];
  if(combo()) return ['Moonlight Post', 'All parcels delivered!', 'Bird and Frog are ready for the festival.', '两位朋友都收到了包裹，打开手帐看看吧。'];
  return ['Moonlight Post', 'Home again!', state.reviewDone ? 'Your letters are in your journal.' : 'Both lights are on. Come back tomorrow!', '本趟邮路已完成，可以查看手帐。'];
 }
}
function renderPhaseCopy(){
 const [speaker, title, prompt, promptZh] = phaseCopy();
 const key = state.questId + '|' + state.phase;
 if(key !== zhCopyKey){ zhCopyKey = key; peekZh = false; }
 const status = GameState.scaffoldStatus(state, questData, state.phase);
 const showZh = status.zero && status.active && promptZh;
 const canPeek = status.zero && status.faded && promptZh;
 const peek = $('promptPeek');
 // Rewrite changed copy only: the prompt and its Chinese subtitle are polite live regions.
 const setCopy = (el, text) => { if(el.textContent !== text) el.textContent = text; };
 setCopy($('speaker'), speaker); setCopy($('heading'), title); setCopy($('prompt'), prompt); setCopy($('promptZh'), promptZh || '');
 $('promptZh').hidden = !(showZh || (canPeek && peekZh));
 if(peek){
  peek.hidden = !canPeek;
  peek.textContent = peekZh ? '收起中文' : '点按看中文';
  peek.setAttribute('aria-expanded', String(Boolean(canPeek && peekZh)));
 }
}
function toggleEcho(){
 echoOpen = !echoOpen;
 if(echoOpen) reverseOrderOpen = false;
 sfx('tap');
 render();
}
function toggleReverseOrder(){
 reverseOrderOpen = !reverseOrderOpen;
 if(reverseOrderOpen) echoOpen = false;
 sfx('tap');
 render();
}
function syncEcho(){
 const host = $('echoHost');
 if(!host || !window.EchoSpeak) return;
 const q = activeQuest();
 const rScope = typeof EchoSpeak.reverseScopeKey === 'function' ? EchoSpeak.reverseScopeKey(q, state) : '';
 const rKey = rScope ? 'reverse|' + rScope : '';
 const keepingDoneReverse = reverseOrderOpen && state.phase === 'thanks' && mountedEchoKey === rKey && Boolean(host.querySelector('.reverse-card[data-step="done"]'));
 const canReverse = !protoMode && state.phase === 'thanks' &&
  typeof EchoSpeak.canInviteReverseOrder === 'function' &&
  EchoSpeak.canInviteReverseOrder(q, state, questData);
 if(!canReverse && !keepingDoneReverse && reverseOrderOpen){
  reverseOrderOpen = false;
 }
 const allowedEcho = !protoMode && (state.phase === 'thanks' || (state.phase === 'load' && Boolean(state.cargo)));
 if(!allowedEcho && !canReverse && !keepingDoneReverse){
  echoOpen = false;
  reverseOrderOpen = false;
  mountedEchoKey = '';
  EchoSpeak.dispose();
  host.hidden = true;
  return;
 }
 if(keepingDoneReverse){
  host.hidden = false;
  return;
 }
 if(reverseOrderOpen && canReverse){
  host.hidden = false;
  if(mountedEchoKey === rKey) return;
  mountedEchoKey = rKey;
  const orderSpec = EchoSpeak.buildReverseOrder({
   quest: q,
   state,
   questData,
   voiceKeys: window.MoonlightData?.voiceIndex?.keys || null
  });
  if(!orderSpec){ host.hidden = true; return; }
  EchoSpeak.mountReverseDelegate(host, {
   orderSpec,
   scaffoldOn: scaffoldOn(),
   say,
   sfx,
   onCheer: () => gesture('thanks'),
   onComplete: result => {
    state.reverseOrderDone = {
     ...(state.reverseOrderDone || {}),
     [result.scopeKey]: {outcome: result.outcome, source: result.source, time: result.time}
    };
    const obs = Assessment.createSpeakingObservation
     ? Assessment.createSpeakingObservation(result, startersVocab)
     : null;
    if(obs) state.observations.push(obs);
    event('reverse_order', {
     questId: result.questId,
     scopeKey: result.scopeKey,
     kind: result.kind,
     item: result.item,
     attribute: result.attribute,
     outcome: result.outcome,
     source: result.source,
     polite: result.polite,
     skipped: result.skipped
    });
    store();
    render();
   }
  });
  return;
 }
 const key = allowedEcho ? ['echo', state.questId, state.phase, state.dest || state.sender || '', state.cargo || ''].join('|') : '';
 if(!echoOpen || !allowedEcho){
  mountedEchoKey = '';
  EchoSpeak.dispose();
  host.hidden = true;
  return;
 }
 host.hidden = false;
 if(mountedEchoKey === key) return;
 mountedEchoKey = key;
 const prompt = EchoSpeak.buildPrompt({
  quest: q,
  state,
  questData,
  voiceKeys: window.MoonlightData?.voiceIndex?.keys || null
 });
 if(!prompt){ host.hidden = true; return; }
 EchoSpeak.mount(host, {
  prompt,
  scaffoldOn: scaffoldOn(),
  say,
  sfx,
  onCheer: () => gesture('thanks'),
  onComplete: result => {
   event('echo_speak', {
    questId: state.questId,
    phase: state.phase,
    method: result.method,
    phrase: result.phrase,
    person: result.person,
    item: result.item,
    color: result.color,
    matched: result.matched
   });
   store();
  }
 });
}
function syncProtoStage(){
 const container = $('protoStage');
 if(!container) return;
 const mainSearch = !protoMode && prepSearch() && state.phase === 'search';
 const mainDesk = !protoMode && nearFarDesk() && state.phase === 'desk';
 const mainWhoWhose = !protoMode && whoWhoseMail() && state.phase === 'who_whose';
 const mainDialogue = !protoMode && dialogueReply() && state.phase === 'dialogue';
 const activeKey = protoMode
  || (mainSearch ? 'main-search:' + state.questId + ':' + (state.bagRun?.runId || 'main') : null)
  || (mainDesk ? 'main-desk:' + state.questId + ':' + (state.bagRun?.runId || 'main') : null)
  || (mainWhoWhose ? 'main-ww:' + state.questId + ':' + (state.bagRun?.runId || 'main') : null)
  || (mainDialogue ? 'main-dlg:' + state.questId + ':' + (state.bagRun?.runId || 'main') : null);
 $('world').classList.toggle('in-proto', Boolean(activeKey));
 if(!activeKey){
  if(mountedProto){
   window.BasketBuilder?.close?.();
   window.SceneSearch?.close?.();
   window.NearFarDesk?.close?.();
   window.WhoWhoseMail?.close?.();
   window.DialogueReply?.close?.();
   mountedProto = null;
  }
  container.hidden = true;
  return;
 }
 container.hidden = false;
 if(mountedProto === activeKey) return;
 mountedProto = activeKey;
 const exitToMain = () => {
  const url = new URL(location.href);
  url.searchParams.delete('preview');
  location.href = url.href;
 };
 if(mainDialogue && window.DialogueReply){
  const q = activeQuest();
  const tierCfg = GameState.tierConfig(state.learningTier);
  const runId = activeRunId(q.id);
  const scopeKey = q.id + ':' + (runId || 'main');
  DialogueReply.mount(container, {
   dialogueConfig: q,
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   hideWarmup: Boolean(state.dailyReview),
   warmupCollapsed: !tierCfg.showWarmup,
   onWarmupHeard: card => { event('warmup_heard', {word: card.word, cardId: card.id, questId: state.questId}); store(); },
   startRoundIndex: state.dialogueRound || 0,
   isMainline: true,
   savedRounds: state.dialogueProgress?.[scopeKey] || null,
   onSessionChange: (roundId, snap) => {
    state.dialogueProgress ??= {};
    state.dialogueProgress[scopeKey] ??= {};
    state.dialogueProgress[scopeKey][roundId] = snap;
    store();
   },
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => {
    state.dialogueRound = (state.dialogueRound || 0) + 1;
    event('dialogue_done', {
     questId: state.questId,
     roundId,
     replyMethod: evaluation?.replyMethod || 'tap',
     targetWords: Array.isArray(evaluation?.targetWords) ? [...evaluation.targetWords] : []
    });
    if(evaluation && !state.bagRun){
     const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
     const commitKey = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':' + roundId;
     const trialId = GameState.trialKey(state, questData, roundId);
     if(!state.commitments[commitKey]){
      const dlgTrial = {
       recordVersion: 2,
       ...evaluation,
       questId: state.questId,
       challengeId: reviewRun ? roundId + ':review:' + reviewRun : roundId,
       trialId,
       person: q.residents?.[0] || 'tangtang',
       item: q.item || '',
       excluded: !evaluation.eligible,
       exclusionReason: evaluation.exclusionReason || null
      };
      state.commitments[commitKey] = dlgTrial;
      const alreadyObs = state.observations.some(o => o.trialId && o.trialId === trialId);
      const obs = alreadyObs ? null : Assessment.evaluateDialogueTrial(dlgTrial, null);
      if(obs) state.observations.push(obs);
     }
    }
    const total = q.rounds?.length || 1;
    $('count').textContent = Math.min(state.dialogueRound, total) + ' / ' + total + ' ' + (q.tallyUnit || 'replies');
    store();
   },
   onAllDone: () => {
    const runIdDone = activeRunId(state.questId);
    event('delivery', {
     person: q.residents?.[0] || 'duck',
     questId: state.questId,
     item: q.item,
     orderText: q.completeItemsLabel || 'harbour replies',
     ...(runIdDone ? {reviewRun: runIdDone} : {})
    });
    finishQuest();
    state.phase = 'complete';
    state.dialogueRound = 0;
    note = '';
    update();
    sayDefaultGuidance();
   }
  });
  return;
 }
 if(mainWhoWhose && window.WhoWhoseMail){
  const q = activeQuest();
  const tierCfg = GameState.tierConfig(state.learningTier);
  const runId = activeRunId(q.id);
  const scopeKey = q.id + ':' + (runId || 'main');
  WhoWhoseMail.mount(container, {
   mailConfig: q,
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   hideWarmup: Boolean(state.dailyReview),
   warmupCollapsed: !tierCfg.showWarmup,
   onWarmupHeard: card => { event('warmup_heard', {word: card.word, cardId: card.id, questId: state.questId}); store(); },
   startRoundIndex: state.mailRound || 0,
   isMainline: true,
   savedRounds: state.mailProgress?.[scopeKey] || null,
   onSessionChange: (roundId, snap) => {
    state.mailProgress ??= {};
    state.mailProgress[scopeKey] ??= {};
    state.mailProgress[scopeKey][roundId] = snap;
    store();
   },
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => {
    state.mailRound = (state.mailRound || 0) + 1;
    event('who_whose_done', {
     questId: state.questId,
     roundId,
     taskKind: evaluation?.taskKind || '',
     pronoun: evaluation?.pronoun || '',
     targetWords: Array.isArray(evaluation?.targetWords) ? [...evaluation.targetWords] : []
    });
    if(evaluation && !state.bagRun){
     const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
     const commitKey = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':' + roundId;
     const trialId = GameState.trialKey(state, questData, roundId);
     if(!state.commitments[commitKey]){
      const wwTrial = {
       recordVersion: 2,
       ...evaluation,
       questId: state.questId,
       challengeId: reviewRun ? roundId + ':review:' + reviewRun : roundId,
       trialId,
       person: q.residents?.[0] || 'tangtang',
       item: q.item || '',
       excluded: !evaluation.eligible,
       exclusionReason: evaluation.exclusionReason || null
      };
      state.commitments[commitKey] = wwTrial;
      const alreadyObs = state.observations.some(o => o.trialId && o.trialId === trialId);
      const obs = alreadyObs ? null : Assessment.evaluateWhoWhoseTrial(wwTrial, null);
      if(obs) state.observations.push(obs);
     }
    }
    const total = q.rounds?.length || 1;
    $('count').textContent = Math.min(state.mailRound, total) + ' / ' + total + ' ' + (q.tallyUnit || 'letters');
    store();
   },
   onAllDone: () => {
    const runIdDone = activeRunId(state.questId);
    event('delivery', {
     person: q.residents?.[0] || 'duck',
     questId: state.questId,
     item: q.item,
     orderText: q.completeItemsLabel || 'family mailboxes',
     ...(runIdDone ? {reviewRun: runIdDone} : {})
    });
    finishQuest();
    state.phase = 'complete';
    state.mailRound = 0;
    note = '';
    update();
    sayDefaultGuidance();
   }
  });
  return;
 }
 if(mainDesk && window.NearFarDesk){
  const q = activeQuest();
  const tierCfg = GameState.tierConfig(state.learningTier);
  const runId = activeRunId(q.id);
  const scopeKey = q.id + ':' + (runId || 'main');
  NearFarDesk.mount(container, {
   deskConfig: q,
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   hideWarmup: Boolean(state.dailyReview),
   warmupCollapsed: !tierCfg.showWarmup,
   onWarmupHeard: card => { event('warmup_heard', {word: card.word, cardId: card.id, questId: state.questId}); store(); },
   startRoundIndex: state.deskRound || 0,
   isMainline: true,
   savedRounds: state.deskProgress?.[scopeKey] || null,
   onSessionChange: (roundId, snap) => {
    state.deskProgress ??= {};
    state.deskProgress[scopeKey] ??= {};
    state.deskProgress[scopeKey][roundId] = snap;
    store();
   },
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => {
    state.deskRound = (state.deskRound || 0) + 1;
    event('desk_task_done', {
     questId: state.questId,
     roundId,
     taskKind: evaluation?.taskKind || '',
     instruction: evaluation?.instruction || '',
     targetWords: Array.isArray(evaluation?.targetWords) ? [...evaluation.targetWords] : [],
     inputType: evaluation?.inputType || null
    });
    if(evaluation && !state.bagRun){
     const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
     const commitKey = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':' + roundId;
     const trialId = GameState.trialKey(state, questData, roundId);
     if(!state.commitments[commitKey]){
      const deskTrial = {
       recordVersion: 2,
       ...evaluation,
       questId: state.questId,
       challengeId: reviewRun ? roundId + ':review:' + reviewRun : roundId,
       trialId,
       person: q.residents?.[0] || 'tangtang',
       item: q.item || '',
       excluded: !evaluation.eligible,
       exclusionReason: evaluation.exclusionReason || null
      };
      state.commitments[commitKey] = deskTrial;
      const alreadyObs = state.observations.some(o => o.trialId && o.trialId === trialId);
      const obs = alreadyObs ? null : Assessment.evaluateDeskTrial(deskTrial, null);
      if(obs) state.observations.push(obs);
     }
    }
    const total = q.rounds?.length || 1;
    $('count').textContent = Math.min(state.deskRound, total) + ' / ' + total + ' ' + (q.tallyUnit || 'tasks');
    store();
   },
   onAllDone: () => {
    const runIdDone = activeRunId(state.questId);
    event('delivery', {
     person: q.residents?.[0] || 'duck',
     questId: state.questId,
     item: q.item,
     orderText: q.completeItemsLabel || 'studio desk tasks',
     ...(runIdDone ? {reviewRun: runIdDone} : {})
    });
    finishQuest();
    state.phase = 'complete';
    state.deskRound = 0;
    note = '';
    update();
    sayDefaultGuidance();
   }
  });
  return;
 }
 if(mainSearch && window.SceneSearch){
  const q = activeQuest();
  const tierCfg = GameState.tierConfig(state.learningTier);
  const runId = activeRunId(q.id);
  const scopeKey = q.id + ':' + (runId || 'main');
  SceneSearch.mount(container, {
   sceneConfig: q,
   questData,
   scaffoldOn: scaffoldOn(),
   hideSpotLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   hideWarmup: Boolean(state.dailyReview),
   warmupCollapsed: !tierCfg.showWarmup,
   onWarmupHeard: card => { event('warmup_heard', {word: card.word, cardId: card.id, questId: state.questId}); store(); },
   startRoundIndex: state.searchRound || 0,
   isMainline: true,
   savedRounds: state.searchProgress?.[scopeKey] || null,
   onSessionChange: (roundId, snap) => {
    state.searchProgress ??= {};
    state.searchProgress[scopeKey] ??= {};
    state.searchProgress[scopeKey][roundId] = snap;
    store();
   },
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => {
    state.searchRound = (state.searchRound || 0) + 1;
    const item = evaluation?.target?.item || q.item;
    const preposition = evaluation?.target?.preposition || null;
    const landmark = evaluation?.target?.landmark || null;
    const action = evaluation?.target?.action || null;
    const resident = evaluation?.target?.resident || null;
    const place = evaluation?.target?.place || null;
    const timeSlot = evaluation?.target?.timeSlot || null;
    const guest = evaluation?.target?.guest || null;
    const trait = evaluation?.target?.trait || null;
    event('search_found', {
     questId: state.questId, roundId, item,
     ...(preposition ? {preposition, landmark} : {}),
     ...(action ? {action, resident} : {}),
     ...(timeSlot ? {place, timeSlot} : {}),
     ...(guest ? {guest, trait} : {})
    });
    if(evaluation && !state.bagRun){
     const reviewRun = state.dailyReview?.questId === state.questId ? state.dailyReview.runId : null;
     const commitKey = (reviewRun ? 'review:' + reviewRun + ':' : '') + state.questId + ':' + roundId;
     const trialId = GameState.trialKey(state, questData, roundId);
     const traitWords = trait && window.SceneSearch?.traitMeta ? SceneSearch.traitMeta(trait).words : [];
     const searchWords = timeSlot
      ? [item, place, timeSlot].filter(Boolean)
      : guest
       ? [item, guest, ...traitWords].filter(Boolean)
       : action
        ? [item, action, resident].filter(Boolean)
        : [item, String(preposition || '').replace('_', ' '), landmark].filter(Boolean);
     if(!state.commitments[commitKey]){
      const searchTrial = {
       recordVersion: 2,
       ...evaluation,
       questId: state.questId,
       challengeId: reviewRun ? roundId + ':review:' + reviewRun : roundId,
       trialId,
       person: resident || 'duck',
       item,
       searchWords,
       excluded: !evaluation.eligible,
       exclusionReason: evaluation.exclusionReason || null
      };
      state.commitments[commitKey] = searchTrial;
      const alreadyObs = state.observations.some(o => o.trialId && o.trialId === trialId);
      const obs = alreadyObs ? null : Assessment.evaluateSearchTrial(searchTrial, null);
      if(obs) state.observations.push(obs);
     }
    }
    const total = q.rounds?.length || 3;
    $('count').textContent = Math.min(state.searchRound, total) + ' / ' + total + ' found';
    store();
   },
   onAllDone: () => {
    if(q.mode === 'search_review'){
     const hasMore = Array.isArray(state.dailyReview?.queue) && state.dailyReview.queue.length > 0;
     state = GameState.advanceTargetReview ? GameState.advanceTargetReview(state, questData, {today: GameState.dateKey()}) : GameState.returnToMainTrip(state, questData);
     mountedProto = null;
     note = hasMore
      ? '下一项跨日复习准备好啦，仔细听一听再选吧！'
      : '单题寻物复习完成，已回到主线航程！';
     update();
     if(!['search', 'desk', 'who_whose', 'dialogue'].includes(state.phase)) sayDefaultGuidance();
     return;
    }
    const runId = activeRunId(state.questId);
    event('delivery', {
     person: q.residents?.[0] || 'duck', questId: state.questId, item: q.item,
     orderText: q.completeItemsLabel || 'clock, radio and flower',
     ...(runId ? {reviewRun: runId} : {})
    });
    finishQuest();
    state.phase = 'complete';
    state.searchRound = 0;
    note = '';
    update();
    sayDefaultGuidance();
   }
  });
  return;
 }
 if(protoMode === 'basket-proto' && window.BasketBuilder){
  BasketBuilder.mount(container, {
   questData,
   scaffoldOn: scaffoldOn(),
   listenOnly: Boolean(state.listenOnly),
   saySequence: (keys, rate = 1) => {
    if(window.PhraseAudio) PhraseAudio.playKeys(keys, {rate});
    else saySequence(keys);
   },
   sfx,
   onRoundDone: ({roundId, resident}) => { event('proto_basket_round', {roundId, resident}); store(); },
   onAllDone: () => { note = '多件野餐篮原型已完成！'; $('status').textContent = note; },
   onExit: exitToMain
  });
 } else if(protoMode === 'preposition-proto' && window.SceneSearch){
  const tierCfg = GameState.tierConfig(state.learningTier);
  SceneSearch.mount(container, {
   questData,
   scaffoldOn: scaffoldOn(),
   hideSpotLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   warmupCollapsed: !tierCfg.showWarmup,
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => { event('proto_search_round', {roundId, level: evaluation?.level}); store(); },
   onAllDone: () => { note = '方位找物小屋原型已完成！'; $('status').textContent = note; },
   onExit: exitToMain
  });
 } else if(protoMode === 'desk-proto' && window.NearFarDesk){
  const tierCfg = GameState.tierConfig(state.learningTier);
  NearFarDesk.mount(container, {
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   warmupCollapsed: !tierCfg.showWarmup,
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => { event('proto_desk_round', {roundId, level: evaluation?.level, inputType: evaluation?.inputType || null}); store(); },
   onAllDone: () => { note = '近远整理台与邮戳画板原型已完成！'; $('status').textContent = note; },
   onExit: exitToMain
  });
 } else if(protoMode === 'who-whose-proto' && window.WhoWhoseMail){
  const tierCfg = GameState.tierConfig(state.learningTier);
  WhoWhoseMail.mount(container, {
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   warmupCollapsed: !tierCfg.showWarmup,
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => { event('proto_ww_round', {roundId, level: evaluation?.level}); store(); },
   onAllDone: () => { note = '小镇家庭邮筒与失物招领原型已完成！'; $('status').textContent = note; },
   onExit: exitToMain
  });
 } else if(protoMode === 'dialogue-proto' && window.DialogueReply){
  const tierCfg = GameState.tierConfig(state.learningTier);
  DialogueReply.mount(container, {
   questData,
   scaffoldOn: scaffoldOn(),
   hideLabels: Boolean(tierCfg.hideSpotLabels || state.listenOnly),
   warmupCollapsed: !tierCfg.showWarmup,
   say,
   sfx,
   onRoundDone: ({roundId, evaluation}) => { event('proto_dlg_round', {roundId, level: evaluation?.level, method: evaluation?.replyMethod}); store(); },
   onAllDone: () => { note = '码头回信对话站原型已完成！'; $('status').textContent = note; },
   onExit: exitToMain
  });
 }
}
const NATURAL_WARNING_PHASES = new Set(['mail', 'complete', 'thanks', 'intro', 'invitation', 'strap']);
function flushTimeWarningIfNatural(forceQuiet = false){
 if(!pendingTimeWarning || timeGuard?.isLocked?.()) return;
 const canShow = NATURAL_WARNING_PHASES.has(state.phase) || (forceQuiet && !isAudioSpeaking());
 if(!canShow) return;
 note = pendingTimeWarning.type === 'daily'
  ? '月光邮局快要打烊啦，完成这一站今天就可以休息咯。'
  : '小船再过一会儿就要靠岸休息啦，送完这一站我们就歇歇眼睛哦。';
 pendingTimeWarning = null;
 clearTimeout(warningFallbackTimer);
 warningFallbackTimer = 0;
 const statusEl = $('status');
 if(statusEl) statusEl.textContent = storageOK ? note : '浏览器无法保存，当前进度仅在本页有效。';
}

function buildEyeRestTip(){
 const todayKey = GameState.dateKey();
 const words = [];
 const addWord = raw => {
  const w = String(raw || '').trim().toLowerCase();
  if(!w || !/^[a-z][a-z\s-]{1,18}$/.test(w)) return;
  if(!words.includes(w)) words.push(w);
 };
 const recentObs = (state.observations || []).filter(o => (o.localDate || String(o.time || '').slice(0, 10)) === todayKey);
 for(let i = recentObs.length - 1; i >= 0 && words.length < 2; i--){
  addWord(recentObs[i]?.word);
 }
 if(words.length < 2){
  const recentMem = (state.memories || []).filter(m => m.type === 'delivery' && String(m.time || '').slice(0, 10) === todayKey);
  for(let i = recentMem.length - 1; i >= 0 && words.length < 2; i--){
   addWord(recentMem[i]?.color);
   if(words.length < 2) addWord(recentMem[i]?.item);
  }
 }
 if(words.length){
  return '护眼小游戏：远眺窗外歇歇眼睛，顺便找找家里有没有 ' + words.join(' 或 ') + ' 的东西吧！';
 }
 return '护眼小游戏：起身看看窗外远处的树叶或天空，也可以和爸爸妈妈聊聊刚才帮了哪位动物朋友！';
}

function renderRestGuardContent(){
 const dlg = $('restGuard');
 if(!dlg || !timeGuard) return;
 const snap = timeGuard.getSnapshot();
 const daily = snap.lockReason === 'daily_limit';
 dlg.dataset.lockReason = snap.lockReason || '';

 const todayKey = GameState.dateKey();
 const todayDeliveries = (state.memories || []).filter(e => e.type === 'delivery' && String(e.time || '').slice(0, 10) === todayKey).length;
 const dailyLimitMin = Math.round(snap.dailyLimitMs / 60000);

 $('restGuardKicker').textContent = daily ? 'Goodnight, Moonlight Post' : 'Time for a Short Rest';
 $('restGuardTitle').textContent = daily ? '月光邮局今日打烊啦' : '小船靠岸歇一歇';
 $('restGuardLead').textContent = daily
  ? ('今天已经累计送信满 ' + dailyLimitMin + ' 分钟' + (todayDeliveries > 0 ? '，完成了 ' + todayDeliveries + ' 份投递' : '') + '！小动物们都回小屋睡觉啦，明天再来月光森林吧。')
  : ('你已经连续送信 ' + snap.config.sessionLimitMin + ' 分钟啦！糖糖和小船在码头等你，先看看远处放松眼睛，进度已经自动收进手帐了。');

 const meter = $('restGuardMeter');
 if(daily){
  meter.hidden = true;
  meter.replaceChildren();
 } else {
  const totalMin = Math.max(1, snap.config.cooldownMin);
  const remMin = Math.max(1, snap.restRemainingMin);
  const doneMin = Math.max(0, totalMin - remMin);
  const pct = Math.min(100, Math.max(8, Math.round((doneMin / totalMin) * 100)));
  meter.hidden = false;
  meter.innerHTML =
   '<p class="rest-guard-wait">预计休息约 <strong>' + remMin + ' 分钟</strong>后就能再次启航（无需盯着屏幕等待）</p>' +
   '<div class="rest-guard-track" aria-hidden="true"><div class="rest-guard-fill" style="width:' + pct + '%"></div></div>';
 }

 $('restGuardTip').textContent = buildEyeRestTip();

 const actions = $('restGuardActions');
 actions.replaceChildren();
 if(window.NativeBridge?.isNative?.()){
  actions.append(action('收好平板去休息', () => {
   timeGuard.flush();
   window.NativeBridge.ui.confirmExit();
  }, 'primary rest-exit-btn'));
 }
 const parentBtn = action('家长验证', () => openAdultPanel(), 'rest-parent-btn');
 parentBtn.lang = 'zh-CN';
 actions.append(parentBtn);
}

function syncRestGuard(){
 const dlg = $('restGuard');
 if(!dlg || !timeGuard) return;
 if(timeGuard.isLocked()){
  renderRestGuardContent();
  // Avoid stacking #restGuard on top of an already-open Parent Panel; it will appear immediately on close.
  if(!dlg.open && !$('dialog')?.open){
   dlg.showModal();
   $('restGuardTitle')?.focus?.({preventScroll: true});
  }
 } else if(dlg.open){
  dlg.close();
 }
}

function render(){
 renderPhaseCopy();
 flushTimeWarningIfNatural(false);
 $('status').textContent = storageOK ? note : '浏览器无法保存，当前进度仅在本页有效。';
 const totalHouses = firstQuest.residents.length;
 const qNow = activeQuest();
 const upriver = qNow.region === 'upriver';
 $('world').classList.toggle('upriver', upriver);
 document.querySelector('.map-title h2').textContent = protoMode === 'basket-proto'
  ? 'Picnic Basket Lab'
  : protoMode === 'preposition-proto'
   ? 'Cottage Search Lab'
   : (upriver ? qNow.name : 'Moonlight Forest');
 let tallyText = modeOf(qNow)?.tally?.(qNow, state, {available, firstQuestResidents: firstQuest.residents}) || (state.lit.length + ' / ' + totalHouses + ' lit');
 if(protoMode === 'basket-proto') tallyText = 'Ch4.2 Lab';
 else if(protoMode === 'preposition-proto') tallyText = 'Ch5 Lab';
 $('count').textContent = tallyText;
 $('choices').replaceChildren();
 $('answerHint').hidden = Boolean(protoMode) || (!['load','route'].includes(state.phase) && !(state.phase === 'cove' && !state.cove.returned));
 $('answerHint').setAttribute('aria-label', state.phase === 'route' ? 'Hear an example' : 'Hear an answer clue');
 const listenBtn = $('listenToggle');
 if(listenBtn){
  listenBtn.hidden = Boolean(protoMode) || state.phase !== 'load';
  listenBtn.classList.toggle('is-on', Boolean(state.listenOnly));
  listenBtn.setAttribute('aria-pressed', String(Boolean(state.listenOnly)));
  const span = listenBtn.querySelector('span');
  if(span) span.textContent = state.listenOnly ? '纯听辨·开' : '纯听辨';
 }
 $('choices').classList.toggle('mail-ready', !protoMode && state.phase === 'mail');
 delete $('choices').dataset.choiceCount;
 delete $('dockGoods').dataset.choiceCount;
 $('dockGoods').hidden = Boolean(protoMode) || state.phase !== 'load' || multiBasket();
 $('world').dataset.phase = protoMode ? 'proto' : state.phase;
 syncProtoStage();
 syncCove();
 syncEcho();
 if(protoMode){
  const label = protoMode === 'basket-proto' ? 'Multi-Item Picnic Basket (Ch4.2)' : 'Preposition Search Cottage (Ch5)';
  $('speaker').textContent = 'Tangtang · Lab';
  $('heading').textContent = label;
  $('prompt').textContent = protoMode === 'basket-proto'
   ? 'Listen and pack every item into the basket.'
   : 'Check in, on, under, and next to each spot to find the parcel.';
  $('promptZh').textContent = protoMode === 'basket-proto'
   ? '听听需要几份食物，点击下方水果装进藤编野餐篮，再送出校验。'
   : '听线索，点点桌子下面、木箱里面、椅子上面或旁边，找出藏好的物件交给糖糖。';
  $('promptZh').hidden = !scaffoldOn();
  choose('Back to main trip', () => {
   const url = new URL(location.href);
   url.searchParams.delete('preview');
   location.href = url.href;
  });
  noteActivity();
  return;
 }
 renderStoryArt();
 const crossing = state.phase === 'bridge';
 $('world').classList.toggle('in-crossing', crossing);
 if(crossing){
  state.crossing ??= Crossing.initial();
  Crossing.open(state.crossing, {
   cargoImage:combo() || activeQuest().mode === 'fixed_parcel' ? $('cargoDot') : null,
   save: store, hasStamp: () => state.stamp, arrive, stamp: collect,
   path: way => { event('bridge', {path: way === 'wheel' ? 'shore' : 'boat'}); store(); },
   guide: key => { render(); sayCrossingGuide(key); }
  });
 } else Crossing.close();
 const positions = {home:[38,83], bridge:[44,60], under:[52,56]};
 for(const [id, r] of Object.entries(residentsMap())) positions[id] = r.mapPos;
 if(qNow.dockSlots){
  for(const [id, slot] of Object.entries(qNow.dockSlots)) if(slot?.mapPos) positions[id] = slot.mapPos;
 }
 let pos = 'home';
 if(['bridge','under'].includes(state.phase)) pos = state.phase;
 if(['deliver','mismatch','thanks'].includes(state.phase)) pos = state.dest;
 const [x, y] = positions[pos] || positions.home;
 WorldView.sailVessel($('vessel'), x, y);
 const cargoDot = $('cargoDot');
 if(state.cargo){
  cargoDot.hidden = false;
  cargoDot.src = combo() ? candidate(state.cargo).art : (multiBasket() ? (itemsMap()[state.cargo]?.art || itemsMap()[state.item].art) : itemsMap()[state.item].art);
  cargoDot.className = combo() || multiBasket() || activeQuest().mode === 'fixed_parcel' ? 'direct' : state.cargo;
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
 syncPlaces(state, peopleList(), available);
 renderCoplayBar();
 if(state.phase === 'mail'){
  if(window.WordWarmup){
   const tierCfg = GameState.tierConfig(state.learningTier);
   WordWarmup.renderBar($('choices'), {
    quest: qNow,
    questData,
    scaffoldOn: scaffoldOn(),
    defaultCollapsed: !tierCfg.showWarmup,
    testFirst: Boolean(state.dailyReview),
    testCompleted: Boolean(state.dailyReview && Object.keys(state.corrected || {}).length > 0),
    onCardHeard: card => { event('warmup_heard', {word: card.word, cardId: card.id, questId: state.questId}); store(); },
    sfx
   });
  }
  const letters = qNow.sealed ? state.letterOrder : peopleList();
  for(const p of letters.filter(available)){
   if(qNow.sealed){
    const label = 'Letter ' + (letters.indexOf(p) + 1);
    choose(label, () => selectLetter(p), 'letter', icon('mail') + label);
    continue;
   }
   choose(residentName(p) + '’s letter', () => selectLetter(p), 'letter', face(p) + icon('mail') + '<span>' + residentName(p) + '’s letter</span>');
  }
 } else if(state.phase === 'load'){
  if(multiBasket() && window.BasketBuilder){
   const round = basketRound(state.sender);
   const basket = state.basket || [];
   const showOrderEn = Boolean(state.basketTextRevealed?.[state.sender] || state.exposed?.[state.sender]);
   const panel = document.createElement('div');
   panel.className = 'main-basket-panel';
   if(round){
    const orderBar = document.createElement('div');
    orderBar.className = 'mb-order';
    const orderEn = BasketBuilder.formatNaturalOrderEn
     ? BasketBuilder.formatNaturalOrderEn(round.order, questData, round)
     : BasketBuilder.formatOrderEn(round.order, questData);
    const orderZh = BasketBuilder.formatOrderZh(round.order, questData, round);
    const mealMeta = BasketBuilder.mealInfo?.(round.meal);
    const cap = basketCapacity(state.sender);
    const showHintZh = Boolean(state.exposed[state.sender]);
    const subCopy = showHintZh
     ? '答案提示：' + orderZh
     : '听一听要哪几样食物与数量，再点货架装进野餐篮（卡住可点「查看英文」或底栏灯泡提示）。';
    const textWrap = document.createElement('div');
    textWrap.className = 'mb-order-head';
    if(mealMeta){
     const mealTag = document.createElement('span');
     mealTag.className = 'mb-meal-chip';
     mealTag.textContent = mealMeta.en + (scaffoldOn() ? ' · ' + mealMeta.zh : '');
     textWrap.append(mealTag);
    }
    const enStrong = document.createElement('strong');
    enStrong.className = 'mb-order-en' + (showOrderEn ? '' : ' is-masked');
    enStrong.textContent = showOrderEn ? ('“' + orderEn + '”') : 'Listen to the kitchen order…';
    textWrap.append(enStrong);
    if(!showOrderEn){
     const revealBtn = document.createElement('button');
     revealBtn.type = 'button';
     revealBtn.className = 'mb-show-text-btn';
     revealBtn.textContent = scaffoldOn() ? 'Show text · 查看英文' : 'Show text';
     revealBtn.onclick = () => {
      state.basketTextRevealed ??= {};
      state.basketTextRevealed[state.sender] = true;
      sfx('tap');
      store();
      render();
     };
     textWrap.append(revealBtn);
    }
    orderBar.append(textWrap);
    if(scaffoldOn() || showHintZh){
     const zhSmall = document.createElement('small');
     zhSmall.className = 'mb-order-zh';
     zhSmall.lang = 'zh-CN';
     zhSmall.textContent = subCopy;
     orderBar.append(zhSmall);
    }
    panel.append(orderBar);

    const basketRow = document.createElement('div');
    basketRow.className = 'woven-basket main-woven-basket';
    basketRow.innerHTML = '<div class="basket-meta"><span class="basket-meta-title">' + icon('basket') + 'Basket (' + basket.length + '/' + cap + ')</span>' + (scaffoldOn() ? '<small lang="zh-CN">点篮中食物可取出</small>' : '') + '</div>';
    const slots = document.createElement('div');
    slots.className = 'basket-slots';
    for(let i = 0; i < cap; i++){
     const id = basket[i];
     if(id){
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'basket-slot filled';
      b.dataset.basketIndex = String(i);
      b.dataset.item = id;
      b.setAttribute('aria-label', 'Remove ' + itemName(id) + ' from basket');
      b.innerHTML = '<img src="' + (itemsMap()[id]?.art || 'assets/art/' + id + '.webp') + '" alt=""><span>' + itemName(id) + '</span>';
      b.onclick = () => removeBasketItem(i);
      slots.append(b);
     } else {
      const empty = document.createElement('span');
      empty.className = 'basket-slot empty';
      empty.setAttribute('aria-hidden', 'true');
      slots.append(empty);
     }
    }
    basketRow.append(slots);
    panel.append(basketRow);

    const shelf = document.createElement('div');
    shelf.className = 'basket-shelf main-basket-shelf';
    for(const itemId of round.shelf || []){
     const meta = itemsMap()[itemId] || {name: itemId, zhName: itemId};
     const unit = BasketBuilder.itemUnitHint?.(itemId, questData);
     const masked = Boolean(state.listenOnly) && !basket.includes(itemId) && !state.exposed[state.sender];
     const btn = document.createElement('button');
     btn.type = 'button';
     btn.className = 'shelf-item' + (masked ? ' is-masked' : '');
     btn.dataset.shelfItem = itemId;
     btn.disabled = basket.length >= cap;
     btn.setAttribute('aria-label', 'Add ' + meta.name);
     btn.innerHTML =
      '<img src="' + (meta.art || 'assets/art/' + itemId + '.webp') + '" alt="">' +
      (masked
       ? '<span class="shelf-mask" aria-hidden="true">♪</span>'
       : '<span class="shelf-name">' + meta.name + (scaffoldOn() ? ' <small lang="zh-CN">' + (unit ? unit.zhLabel : meta.zhName) + '</small>' : (unit ? ' <small>' + unit.enLabel + '</small>' : '')) + '</span>');
     btn.onclick = () => addBasketItem(itemId);
     shelf.append(btn);
    }
    panel.append(shelf);
   }
   $('choices').append(panel);
   choose('Set sail', sail, 'primary').disabled = !basket.length;
   choose('Listen again', listenAgain);
   choose('Slow', listenSlow);
   if(basket.length) choose('Clear basket', clearMainBasket);
   if(basket.length) choose(echoOpen ? 'Hide echo' : 'Echo with Tangtang', toggleEcho, 'echo-trigger' + (echoOpen ? ' is-open' : ''));
   choose('Open mailbag', () => { stopSound(); state.phase = 'mail'; note = ''; update(); });
  } else {
  const order = combo() ? state.comboChoices[state.sender].map(c => c.id) : state.order;
  const goods = order.map(c => ({
   id:c, label:cargoLabel(c), art:cargoArt(c), revealed:state.exposed[state.sender] && state.requests[state.sender] === c
  }));
  $('choices').dataset.choiceCount = String(goods.length);
  $('dockGoods').dataset.choiceCount = String(goods.length);
  WorldView.dock($('dockGoods'), goods, loadCargo);
  for(const {id:c, label:name, art, revealed} of goods){
   const label = name[0].toUpperCase() + name.slice(1);
   const selected = state.cargo === c;
   const masked = Boolean(state.listenOnly) && !selected && !revealed;
   const cls = [selected && 'selected', masked && 'listen-masked', Boolean(state.listenOnly) && !masked && 'cargo-revealed'].filter(Boolean).join(' ');
   const textHtml = masked
    ? '<span class="cargo-masked-badge" aria-hidden="true">♪</span><span class="cargo-word is-masked">' + label + '</span>'
    : '<span class="cargo-word">' + label + (revealed ? ' ☜' : '') + '</span>';
   const el = choose(label, () => loadCargo(c), cls, art + textHtml);
   el.setAttribute("aria-pressed", String(selected));
   el.draggable = true; el.ondragstart = e => e.dataTransfer.setData('text/plain', c);
  }
  choose('Set sail', sail, 'primary').disabled = !state.cargo;
  choose('Listen again', listenAgain);
  choose('Slow', listenSlow);
  if(state.cargo) choose(echoOpen ? 'Hide echo' : 'Echo with Tangtang', toggleEcho, 'echo-trigger' + (echoOpen ? ' is-open' : ''));
  choose('Open mailbag', () => { stopSound(); state.phase = 'mail'; note = ''; update(); });
  }
 } else if(state.phase === 'route'){
  const pending = peopleList().filter(available);
  if(window.CaptainSpeech?.isSupported()){
   choose(micListening ? 'Listening…' : 'Say it', () => {
    if(micListening){ CaptainSpeech.stop(); micListening = false; render(); return; }
    stopSound();
    sfx('tap');
    CaptainSpeech.listen({
     candidates: pending,
     lang: GameAudio.accent(),
     onState: on => { micListening = on; render(); },
     onMatch: (person) => {
      const level = Assessment.SPEECH_HELP_ORDER[Math.min(state.speechHelp || 0, Assessment.SPEECH_HELP_ORDER.length - 1)] || 'independent';
      note = 'Captain heard ' + residentName(person) + '!';
      depart(person, level, 'auto_match');
     },
     onNoMatch: () => {
      note = 'Captain didn’t quite catch that — try again or tap a friend!';
      render();
     },
     onError: () => {
      note = 'Microphone unavailable — tap a friend to set sail.';
      render();
     }
    });
   }, 'primary mic-btn' + (micListening ? ' listening' : ''));
  }
  for(const p of pending){
   choose(residentName(p), () => depart(p, 'gesture'), 'letter', face(p) + residentName(p));
  }
  if(qNow.sealed) choose('Listen again', () => playLetter(state.sender, true));
  choose('Change cargo', () => { window.CaptainSpeech?.stop(); micListening = false; state.phase = 'load'; note = ''; update(); });
 } else if(state.phase === 'bridge'){
  // All bridge actions are attached to objects in the playable scene.
  if(state.memories.some(e => e.type === 'bridge')){
   choose('Quick sail', () => { sfx('sail'); arrive(); }, 'quick-sail');
  }
 } else if(state.phase === 'deliver'){
  choose('Give it to ' + residentName(state.dest), deliver, 'primary');
 } else if(state.phase === 'mismatch'){
  choose('Back to port', home, 'primary');
  for(const alt of peopleList().filter(p => p !== state.dest && available(p))) choose('Visit ' + residentName(alt), () => depart(alt, 'reroute'));
  choose('Listen again', () => say(requestVoice(activeQuest().uniqueOrders ? state.sender : state.dest, true)));
  choose('Slow', () => say(requestVoice(activeQuest().uniqueOrders ? state.sender : state.dest, true), null, null, 0.8));
 } else if(state.phase === 'thanks'){
  choose('Read your letter', journal);
  if(window.EchoSpeak?.canInviteReverseOrder?.(activeQuest(), state, questData)){
   choose(reverseOrderOpen ? 'Hide tell' : 'Tell Tangtang', toggleReverseOrder, 'reverse-trigger' + (reverseOrderOpen ? ' is-open' : ''));
  }
  choose(echoOpen ? 'Hide echo' : 'Echo with Tangtang', toggleEcho, 'echo-trigger' + (echoOpen ? ' is-open' : ''));
  if(activeQuest().lightsHouses && coveQuest() && state.lit.length === totalHouses && !state.strapSeen){
   choose('Look in the reeds', inspectStrap);
  }
  if(activeQuest().mode === 'fixed_parcel') choose('Open parcel letters', advanceDelivery, 'primary');
  else choose('Sail home', home, 'primary');
 } else if(state.phase === 'strap'){
  choose('Sail home', home, 'primary');
 } else if(state.phase === 'intro'){
  choose('Go to Reed Cove', enterCove, 'primary');
  choose('Listen again', () => say(activeQuest().voices.intro[state.reviewPerson]));
 } else if(state.phase === 'cove'){
  choose('Back to the bank', () => { stopSound(); state.phase = 'intro'; note = ''; update(); });
 } else if(state.phase === 'search'){
  if(activeQuest().mode === 'search_review'){
   choose('Back to main trip', () => {
    stopSound();
    state = GameState.returnToMainTrip(state, questData);
    mountedProto = null;
    note = '';
    update();
   }, 'primary');
  }
  choose('River Map', openRiverMap);
  choose('Journal', journal);
 } else if(state.phase === 'desk' || state.phase === 'who_whose' || state.phase === 'dialogue'){
  choose('River Map', openRiverMap);
  choose('Journal', journal);
 } else if(state.phase === 'invitation'){
  if(nextQuest()) choose('Sail to Bird', advanceDelivery, 'primary');
  choose('Journal', journal); choose('Play again', restartDialog);
 } else {
  const adaptiveReturn = (activeQuest().mode === 'adaptive_mix' || state.dailyReview?.reviewKind) ? state.dailyReview?.returnQuest : null;
  if(adaptiveReturn){
   choose('Back to main trip', () => {
    stopSound();
    state = GameState.returnToMainTrip(state, questData);
    mountedProto = null;
    note = '';
    update();
   }, 'primary');
  } else if(state.revisitReturnQuest && state.revisitReturnQuest !== state.questId){
   choose('Back to main trip', () => sailToQuest(state.revisitReturnQuest), 'primary');
  } else if(nextQuest()?.entryLabel && state.completedQuests.includes(activeQuest().id)) choose(nextQuest().entryLabel, advanceDelivery, 'primary');
  if(hasDailyReviewAvailable() && state.completedQuests.includes(activeQuest().id)) choose('Daily Post', startDailyReview, 'primary');
  if(window.AdaptivePost?.buildMixedExpress?.(state, questData)) choose('Daily Express 2.0', startAdaptiveExpress);
  if(!state.dailyReview && activeQuest().mode === 'combo_delivery' && state.completedQuests.includes(activeQuest().id)) choose('Deliver this bag again', replayBag);
  if(state.reviewDone && activeQuest().mode === 'review_single' && coveQuest()) choose('Meet Frog', introduceFrog, 'primary');
  if(activeQuest().lightsHouses && (!state.postDay || state.postDay < GameState.dateKey())) choose('Open new mail', review, 'primary');
  choose('River Map', openRiverMap);
  choose('Journal', journal); choose('Play again', restartDialog);
 }
 noteActivity();
}
function renderStoryArt(){
 const q = coveQuest();
 const world = $('world');
 const strap = $('reedStrap');
 const finalLight = activeQuest().lightsHouses && state.lit.length === firstQuest.residents.length;
 if(state.phase !== 'thanks'){
  for(const el of [strap, $('riverLight')]){
   for(const animation of el.getAnimations()) animation.cancel();
  }
 }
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
function collect(){ if(state.crossing?.stage !== 'under' || state.stamp) return; sfx('stamp'); state.stamp = true; event('stamp'); note = 'Stamp added to your journal.'; update(); }
function show(title, body, actions = []){
 const d = $('dialog'); d.lang = /[\u3400-\u9fff]/.test(title) ? 'zh-CN' : 'en';
 $('dialogTitle').textContent = title;
 $('dialogBody').className = '';
 $('dialogBody').replaceChildren();
 for(const entry of [].concat(body || [])){
  const line = typeof entry === 'string' ? {text: entry} : entry || {};
  if(!line.text) continue;
  const p = document.createElement('p'); p.textContent = line.text;
  if(line.className) p.className = line.className;
  $('dialogBody').append(p);
 }
 $('dialogBody').append(...actions);
 if(!d.open) d.showModal();
}
function journal(){
 if(window.JournalView){
  JournalView.render({
   state, questData, storyData, startersVocab, vocabPlan, assessment: Assessment,
   voiceKeys: window.MoonlightData?.voiceIndex?.keys || null,
   scaffoldOn: scaffoldOn(),
   show, say, sfx,
   dialogBody: $('dialogBody'),
   residentName, itemName, itemReply, colorPigment, cargoName: GameState.cargoName
  });
  return;
 }
 const replies = state.memories.filter(e => e.type === 'delivery');
 show('Journal', replies.length ? 'Letters from your friends' : 'Your first letter will go here.');
}
function sailToQuest(questId){
 const next = GameState.jumpToQuest(state, questData, questId, window.ReedCove?.initial());
 if(!next) return;
 stopSound();
 const quest = questData.quests.find(q => q.id === next.questId);
 preloadFor(quest);
 state = next;
 if(quest?.mode === 'fixed_parcel'){
  state.crossing = Crossing.initial();
  event('depart', {cargo: state.cargo, destination: state.dest, method: 'only_route'});
 }
 note = ''; update(); playCurrentPhase();
}
function openRiverMap(){
 if(!window.RiverMapView) return;
 sfx('map');
 RiverMapView.render({
  state, storyData, questData, vocabPlan, engine: GameState,
  dialogBody: $('dialogBody'),
  show, sfx,
  closeDialog: () => $('dialog').close(),
  onSelectQuest: sailToQuest
 });
}
function restartDialog(){
 show('Start a new trip?', 'This will start a fresh journal. 家长可先导出本轮观察。', [
  action('Keep this trip', () => $('dialog').close()),
  action('Start again', () => { const level = state.englishLevel; stopSound(); state = GameState.newTrip(questData, preview, level); note = ''; $('dialog').close(); update(); playCurrentPhase(); })
 ]);
}
function renderCoplayBar(){
 const foot = document.querySelector('.desk-foot');
 if(!foot) return;
 foot.querySelector('.coplay-quick')?.remove();
 if(!coplayMode) return;
 const pending = peopleList().filter(available);
 const wrap = document.createElement('span');
 wrap.className = 'coplay-quick';
 wrap.lang = 'zh-CN';
 if(state.phase === 'route' && pending.length > 1){
  const level = Assessment.SPEECH_HELP_ORDER[Math.min(state.speechHelp || 0, Assessment.SPEECH_HELP_ORDER.length - 1)] || 'independent';
  for(const p of pending){
   const b = document.createElement('button');
   b.type = 'button';
   b.className = 'coplay-tag';
   b.textContent = '✓ 说了' + residentZh(p);
   b.title = '家长 1-Tap 确认孩子口语表达';
   b.onclick = () => { sfx('tap'); depart(p, level, 'parent_confirm'); };
   wrap.append(b);
  }
 } else if((state.phase === 'bridge' && pending.length === 1) || (state.phase === 'thanks' && activeQuest().mode === 'fixed_parcel')){
  const person = state.dest;
  const item = activeQuest().candidates?.find(c => c.id === state.cargo)?.item || state.item;
  const recorded = state.memories.some(e => e.type === 'spontaneous_word' && e.person === person && e.item === item && (!e.questId || e.questId === state.questId));
  if(person && !recorded){
   const b = document.createElement('button');
   b.type = 'button';
   b.className = 'coplay-tag';
   b.textContent = '✓ 自发说了 ' + person;
   b.onclick = () => { sfx('tap'); event('spontaneous_word', {person, item, questId: state.questId}); store(); renderCoplayBar(); };
   wrap.append(b);
  }
 }
 if(wrap.childElementCount) $('adult').before(wrap);
}
function openAdultPanel(){
 timeGuard?.setPauseReason?.('parent_panel', true);
 ParentPanel.openGate({
  state, questData, storyData, startersVocab, vocabPlan, assessment: Assessment, timeGuard,
  voiceKeys: window.MoonlightData?.voiceIndex?.keys || null,
  dialogBody: $('dialogBody'),
  show, action, store, depart, review, restartDialog, activeQuest, residentZh,
  recordEvent: event,
  closeDialog: () => $('dialog').close(),
  availablePeople: () => peopleList().filter(available),
  accentNames:GameAudio.accentNames, availableAccents:GameAudio.availableAccents,
  currentAccent:GameAudio.accent, setAccent:GameAudio.setAccent,
  season2Unlocked: () => GameState.isSeason2Unlocked(state, questData),
  setSeason2Unlocked: enabled => {
   state.season2Unlocked = Boolean(enabled);
   store();
  },
  learningTier: () => GameState.tierOr(state.learningTier),
  setLearningTier: (tier, opts = {}) => {
   const cfg = GameState.tierConfig(tier);
   stopSound();
   Object.assign(state, GameState.applyTier(state, cfg.id, {manual: Boolean(opts.manual)}));
   note = '已切换到「' + cfg.label + '」。';
   mountedProto = null;
   update();
  },
  tierRecommendation: () => GameState.recommendTier(state),
  englishLevel: () => state.englishLevel,
  setEnglishLevel: level => {
   const next = level === 'basic' ? 'basic' : 'zero';
   if(state.englishLevel === next) return;
   stopSound();
   state.englishLevel = next;
   note = next === 'zero' ? '已切换到零基础档：中文脚手架已开启。' : '已切换到简单问答档：以英文为主。';
   update();
  },
  scaffoldInfo: () => {
   const config = GameState.scaffoldConfig(questData);
   const streaks = GameState.operationStreaks(state, questData);
   return {threshold:config.fadeAfter, operations:config.operations, labels:config.labels, streaks,
    status:GameState.scaffoldStatus(state, questData, state.phase)};
  },
  dateKey: GameState.dateKey,
  startDailyReview: state.phase === 'complete' ? startDailyReview : null,
  startAdaptiveExpress: state.phase === 'complete' ? startAdaptiveExpress : null,
  coplayMode: () => coplayMode,
  setCoplayMode: enabled => { coplayMode = Boolean(enabled); render(); },
  listenOnly: () => Boolean(state.listenOnly),
  setListenOnly: enabled => {
   state.listenOnly = Boolean(enabled);
   note = state.listenOnly ? '已开启纯听辨模式：装货时先隐藏英文词，选中后揭示。' : '已关闭纯听辨模式：显示完整英文标签。';
   update();
  },
  importState: parsed => {
   const migrated = GameState.migrateSaved(parsed, questData);
   if(!migrated) return false;
   stopSound();
   state = migrated;
   preloadFor(activeQuest());
   note = '已导入存档并恢复进度。';
   update();
   playCurrentPhase();
   return true;
  }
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
const listenToggle = $('listenToggle');
if(listenToggle){
 listenToggle.onclick = () => {
  state.listenOnly = !state.listenOnly;
  sfx('tap');
  note = state.listenOnly ? '已开启纯听辨模式：选中货物后揭示英文词。' : '已关闭纯听辨模式：显示完整英文标签。';
  update();
 };
}
const sfxToggle = $('sfxToggle');
function syncSfxButton(){
 if(!sfxToggle || !window.GameSFX) return;
 const muted = GameSFX.isMuted();
 sfxToggle.setAttribute('aria-label', muted ? 'Unmute sound effects' : 'Mute sound effects');
 sfxToggle.title = muted ? '开启音效' : '静音音效';
 sfxToggle.classList.toggle('muted', muted);
 sfxToggle.querySelector('i').innerHTML = icon(muted ? 'sfxOff' : 'sfxOn');
}
if(sfxToggle){
 syncSfxButton();
 sfxToggle.onclick = () => { GameSFX.toggleMute(); syncSfxButton(); };
}
const fullscreen = $('fullscreen');
function syncFullscreen(){
 const active = Boolean(document.fullscreenElement);
 fullscreen.setAttribute('aria-label', active ? 'Exit full screen' : 'Full screen');
 fullscreen.title = active ? '退出全屏' : '全屏';
 fullscreen.querySelector('i').innerHTML = icon(active ? 'shrink' : 'fullscreen');
}
fullscreen.hidden = !document.fullscreenEnabled || Boolean(window.NativeBridge?.capabilities?.().immersiveUI);
fullscreen.onclick = async () => {
 try {
  if(document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
 } catch {
  note = '浏览器未允许全屏，游戏已铺满当前窗口。'; render();
 }
};
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('pointerdown', () => { noteActivity(); window.GameSFX?.startAmbience?.(); }, true);
document.addEventListener('keydown', () => { noteActivity(); window.GameSFX?.startAmbience?.(); }, true);
document.addEventListener('visibilitychange', () => {
 timeGuard?.setPauseReason?.('hidden', document.hidden);
 if(document.hidden) clearIdleHint(); else noteActivity();
});
document.addEventListener('moonlight:audio-idle', () => {
 timeGuard?.notifyAudioIdle?.();
 flushTimeWarningIfNatural(true);
});
window.addEventListener('storage', e => {
 if(timeGuard && e.key === timeGuard.STORAGE_KEY){
  timeGuard.syncFromStorage(e.newValue);
  syncRestGuard();
 }
});
const restGuardEl = $('restGuard');
if(restGuardEl){
 restGuardEl.addEventListener('cancel', e => {
  if(timeGuard?.isLocked?.()) e.preventDefault();
 });
 restGuardEl.addEventListener('close', () => {
  if(timeGuard?.isLocked?.() && !$('dialog')?.open){
   restGuardEl.showModal();
  }
 });
}
$('riverMap').onclick = openRiverMap;
$('journal').onclick = journal; $('partner').onclick = hint; $('help').onclick = hint; $('adult').onclick = openAdultPanel;
$('promptPeek').onclick = () => { peekZh = !peekZh; renderPhaseCopy(); };
$('pause').onclick = () => {
 stopSound();
 timeGuard?.setPauseReason?.('manual_pause', true);
 const lines = [storageOK ? 'Your trip is saved on this device.' : '当前浏览器无法存档，请保留此页。'];
 if(timeGuard){
  const snap = timeGuard.getSnapshot();
  if(snap.enabled && !snap.exempt){
   lines.push('本次已玩 ' + snap.sessionPlayedMin + ' / ' + snap.config.sessionLimitMin + ' 分钟 · 今日累计 ' + snap.dailyPlayedMin + ' / ' + Math.round(snap.dailyLimitMs / 60000) + ' 分钟');
  }
 }
 show('Game paused', lines, [
  action('Keep sailing', () => $('dialog').close(), 'primary')
 ]);
};
$('dialog').querySelector('.close').onclick = () => $('dialog').close();
$('dialog').onclose = () => {
 ParentPanel.close();
 timeGuard?.setPauseReason?.('invite', false);
 timeGuard?.setPauseReason?.('manual_pause', false);
 timeGuard?.setPauseReason?.('parent_panel', false);
 syncRestGuard();
 noteActivity();
};
document.querySelectorAll('[data-place]').forEach(el => el.onclick = () => {
 const p = el.dataset.place;
 if(p !== 'home' && state.phase === 'route' && available(p)){ depart(p, 'gesture'); return; }
 if(!activeQuest().sealed && p !== 'home' && ['mail','load'].includes(state.phase) && available(p)){ selectLetter(p); return; }
 if(p !== 'home' && p !== state.dest && state.phase === 'mismatch' && available(p)){ depart(p, 'reroute'); return; }
 if(p === 'home' && ['mismatch','thanks','strap'].includes(state.phase)){ home(); return; }
 if(p === state.dest && state.phase === 'deliver'){ deliver(); return; }
 show(el.textContent.trim(), p === 'home' ? 'Your journey starts here.' : state.lit.includes(p) ? 'Your lamp lights up the river.' : 'Someone is waiting for the post boat.');
});

if(state.phase === 'route' && peopleList().filter(available).length === 1){
 state.phase = 'load';
}

function playCurrentPhase(){
 if(state.phase === 'load'){
  if(combo() && state.heard[state.sender]) sayDefaultGuidance();
  else playLetter(state.sender, false, combo());
 }
 else if(state.phase === 'route') sayDefaultGuidance();
 else if(state.phase === 'intro') sayIntroGuidance();
 else if(state.phase === 'cove'){
  if(state.cove.returned) say(phaseScaffoldOn('cove') ? 'zh-thanks' : 'guide-thanks');
  else sayCoveGuidance();
 }
 else if(state.phase === 'strap') say(coveQuest().voices.peek);
 else if(state.phase === 'invitation') say(coveQuest().voices.reveal);
 else if(state.phase === 'desk' || state.phase === 'who_whose' || state.phase === 'dialogue') return;
 else sayDefaultGuidance();
}

// Copy lives in data/quests.json (ui.invite / ui.previewInvite); a preview quest may override single fields.
// check-consistency keeps those fields non-empty, so the renderer carries no copy of its own.
function inviteCopy(){
 const ui = questData.ui || {};
 const base = ui[preview ? 'previewInvite' : 'invite'] || {};
 const invite = preview ? {...base, ...(activeQuest().ui?.invite || {})} : base;
 return {
  title: invite.title || '',
  body: invite.body || '',
  button: invite.button || '',
  buttonEn: invite.buttonEn || '',
  voice: invite.voice || ''
 };
}
// Text-first voice: while the clip is pending, GameAudio finishes immediately and the invitation stays readable.
function playInviteVoice(){
 if(!scaffoldOn()) return;
 const {voice} = inviteCopy();
 if(!voice) return;
 if(GameAudio.current && GameAudio.lastKey === voice) return;
 GameAudio.play(voice, null, () => { inviteSpoken = true; });
}
// Play closes the invitation instead of repeating it: a clip already heard or still playing is cut.
// Only a blocked autoplay gets one playback, then hands over to the phase.
function startFromInvite(){
 const {voice} = inviteCopy();
 const playing = Boolean(voice && GameAudio.current && GameAudio.lastKey === voice);
 if(!voice || inviteSpoken || playing){ playCurrentPhase(); return; }
 GameAudio.play(voice, playCurrentPhase, () => { inviteSpoken = true; playCurrentPhase(); });
}
function openInviteDialog(){
 if(protoMode){
  const title = protoMode === 'basket-proto'
   ? '野餐篮拼装工坊（Ch4.2 原型）'
   : protoMode === 'desk-proto'
    ? '近远整理台与邮戳画板（P31 原型）'
    : protoMode === 'who-whose-proto'
     ? '小镇家庭邮筒与失物招领（P41 原型）'
     : protoMode === 'dialogue-proto'
      ? '码头回信对话站（P43 原型）'
      : '小屋方位找物（Ch5 原型）';
  const body = protoMode === 'basket-proto'
   ? '听听动物们点了几份水果，点按下方水果装进野餐篮，装满后送出校验吧！'
   : protoMode === 'desk-proto'
    ? '听听画室指令，体验 this/that/these/those 近远单复整理、OPPO Pencil/手指邮戳画板、数数加法与拼词！'
    : protoMode === 'who-whose-proto'
     ? '听听小镇广场的失物招领线索，分辨 he/she/they/him/her/them/we/us、mine/yours/his/hers/ours/theirs 与 who/whose！'
     : protoMode === 'dialogue-proto'
      ? '听听码头朋友的问候与提问，点选礼貌回信气泡，或用端侧离线语音直接开口回答！'
      : '听听线索，点按桌子下面、木箱里面、椅子上面或旁边，找出藏好的物件交给糖糖！';
  const noteText = protoMode === 'desk-proto'
   ? 'Phase 3 互动引擎原型 · 进度不影响主线存档。'
   : (protoMode === 'who-whose-proto' || protoMode === 'dialogue-proto')
    ? 'Phase 4 互动引擎原型 · 进度不影响主线存档。'
    : '阶段二互动原型 · 进度不影响主线存档。';
  show(title, [body, {text: noteText, className: 'invite-preview'}], [
   action('Play', () => { $('dialog').close(); render(); }, 'primary start-trip', '<span class="start-zh">开始体验</span><span aria-hidden="true">▶</span><span class="start-en">Play</span>')
  ]);
  $('dialogBody').querySelector('.start-trip')?.focus();
  return;
 }
 const previewNote = preview ? ((preview === 'reed-cove' ? '芦苇湾试玩' : activeQuest().name) + ' · 进度保存在本标签页。') : '';
 if(!scaffoldOn()){
  show('Moonlight Post', previewNote, [action('Play', () => {
   $('dialog').close();
   playCurrentPhase();
  }, 'primary start-trip', '<span aria-hidden="true">▶</span> Play')]);
  $('dialogBody').querySelector('.start-trip')?.focus();
  return;
 }
 const invite = inviteCopy();
 const body = [invite.body, previewNote && {text: previewNote, className: 'invite-preview'}].filter(Boolean);
 show(invite.title, body, [action('Play', () => {
  $('dialog').close();
  startFromInvite();
 }, 'primary start-trip', '<span class="start-zh">' + invite.button + '</span><span aria-hidden="true">▶</span><span class="start-en">' + invite.buttonEn + '</span>')]);
 $('dialogBody').querySelector('.start-trip')?.focus();
}

const MUTE_REMINDER = '平板当前静音啦，调大音量就能听见糖糖说话哦。';
function syncNativeAudioNotice(audioState){
 if(!audioState || audioState.source !== 'android') return;
 if(audioState.muted){
  note = MUTE_REMINDER;
  render();
 } else if(note === MUTE_REMINDER){
  note = '';
  render();
 }
}
if(window.NativeBridge){
 window.NativeBridge.ui.registerBackHandler(() => {
  const dlg = $('dialog');
  if(dlg?.open){ dlg.close(); return true; }
  if(timeGuard?.isLocked?.()){ return true; }
  $('pause').click();
  return true;
 });
 window.NativeBridge.on('audio_state', syncNativeAudioNotice);
 window.NativeBridge.on('app_lifecycle', ev => {
  if(ev?.state === 'pause') timeGuard?.setPauseReason?.('app_background', true);
  else if(ev?.state === 'resume') timeGuard?.setPauseReason?.('app_background', false);
 });
 if(window.NativeBridge.capabilities().audioVolume){
  const initialAudio = window.NativeBridge.getAudioState();
  if(initialAudio.source === 'android' && initialAudio.muted) note = MUTE_REMINDER;
 }
}

window.addEventListener('focus', () => { if(state.phase === 'complete') render(); });
preloadFor(activeQuest());
store(); render();
if(timeGuard?.isLocked?.()){
 timeGuard.setPauseReason('invite', false);
 syncRestGuard();
} else {
 openInviteDialog();
 playInviteVoice();
}
timeGuard?.start?.();
