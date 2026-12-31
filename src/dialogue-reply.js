'use strict';
(function(global){
 // Phase 4 · P43: Harbour Reply Dock (dialogue_reply).
 // Audio-first 2-3 choice communicative reply engine with optional on-device offline ASR
 // (via CaptainSpeech / NativeBridge.asr hotwords). Zero forced speaking, zero pronunciation
 // grading, zero audio/transcript persistence, and 100% playable without a microphone.

 const REPLY_ICONS = {
  wave: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="17" cy="12" r="4"/><path d="M17 16v10M12 20l5-2 7-7M26 9q3 2 2 5"/></svg>',
  hug: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="18" r="11" fill="#e8f5ee" stroke="#2c7a5f"/><path d="M13 19l3.5 3.5L23.5 14" stroke="#2c7a5f" stroke-width="2.6"/></svg>',
  heart: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 28s-9-5.6-9-12.2A5.3 5.3 0 0 1 18 12a5.3 5.3 0 0 1 9 3.8C27 22.4 18 28 18 28Z" fill="#e27a82" stroke="#9e3d46"/></svg>',
  cake: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="8" y="18" width="20" height="10" rx="3" fill="#f3d28e" stroke="#9e6d24"/><path d="M14 18v-5M18 18v-6M22 18v-5"/><circle cx="18" cy="9" r="2" fill="#e67e3c" stroke="none"/></svg>',
  star: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polygon points="18,6 21.5,14 30,14.8 23.5,20.5 25.5,29 18,24.4 10.5,29 12.5,20.5 6,14.8 14.5,14" fill="#f3ca64" stroke="#9e6d24"/></svg>',
  bye: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 25c4-2 8-2 12 0s8 2 12 0" stroke="#3c9cb5"/><path d="M10 21h16l-2 4H12l-2-4Z" fill="#d99a54" stroke="#7c5224"/><path d="M18 10v11l7-4-7-7Z" fill="#fff5d6" stroke="#9e6d24"/></svg>',
  ask: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="18" r="11" fill="#fff4d6" stroke="#b5894b"/><path d="M14.8 14.5a3.4 3.4 0 0 1 6.4 1.5c0 2-3.2 2.4-3.2 4.5"/><circle cx="18" cy="24.5" r="1.2" fill="currentColor"/></svg>',
  mail: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="10" width="24" height="16" rx="3" fill="#fff7e2" stroke="#b5894b"/><path d="M7 12l11 8 11-8"/></svg>'
 };

 const DEFAULT_PROTOTYPE_DIALOGUE = {
  id: 'dialogue-reply-proto',
  title: 'Harbour Reply Dock',
  zhTitle: '码头回信对话站（P43 原型）',
  rounds: [
   {
    id: 'dlg-proto-1-hello',
    speaker: 'duck',
    speakerArt: 'assets/art/duck.webp',
    promptEn: 'Hello! Hi there! Welcome to the Starlight Harbour!',
    promptZh: '小鸭子在热情地跟你打招呼！听一听并选一句打招呼的回应吧！',
    keywordTip: 'hello / hi = 你好 · 打招呼要回以友好的问候哦',
    correctOptionId: 'opt-hi',
    targetWords: ['hello', 'hi'],
    options: [
     {id: 'opt-hi', icon: 'wave', text: 'Hi! Hello, Duck!', zh: '嗨！你好，小鸭子！', keywords: ['hello', 'hi']},
     {id: 'opt-bye', icon: 'bye', text: 'Goodbye! See you!', zh: '再见！下次见！', keywords: ['goodbye', 'bye', 'see you']},
     {id: 'opt-sorry', icon: 'hug', text: 'Oh dear, sorry!', zh: '哎呀，对不起！', keywords: ['sorry', 'oh dear']}
    ]
   },
   {
    id: 'dlg-proto-2-sorry',
    speaker: 'frog',
    speakerArt: 'assets/art/frog.webp',
    promptEn: 'Oh dear! I dropped the letter in the sand. Sorry!',
    promptZh: '小青蛙不小心把信掉在了沙滩上，正在说对不起（sorry）！安慰一下它吧！',
    keywordTip: 'oh dear = 哎呀 · sorry = 对不起 · don’t worry = 别担心 · OK = 没关系',
    correctOptionId: 'opt-dont-worry',
    targetWords: ['sorry', 'oh dear', 'don’t worry', 'ok'],
    options: [
     {id: 'opt-dont-worry', icon: 'hug', text: 'Don’t worry! It is OK!', zh: '别担心！没关系的！', keywords: ['dont worry', 'don t worry', 'worry', 'ok', 'okay']},
     {id: 'opt-how-old', icon: 'cake', text: 'How old are you?', zh: '你几岁啦？', keywords: ['how old']},
     {id: 'opt-bye-2', icon: 'bye', text: 'Bye! See you soon!', zh: '拜拜！回头见！', keywords: ['bye', 'see you']}
    ]
   },
   {
    id: 'dlg-proto-3-like',
    speaker: 'monkey',
    speakerArt: 'assets/art/monkey.webp',
    promptEn: 'I love starlight cakes! Do you like cakes?',
    promptZh: '小猴子说它最喜欢星光蛋糕（love / like）！给出热情的共鸣回信吧！',
    keywordTip: 'love = 喜爱 · like = 喜欢 · me too = 我也是',
    correctOptionId: 'opt-me-too',
    targetWords: ['love', 'like', 'me too'],
    options: [
     {id: 'opt-me-too', icon: 'heart', text: 'Yes! Me too! I love cakes!', zh: '是的！我也是！我也爱吃蛋糕！', keywords: ['me too', 'love', 'like', 'yes']},
     {id: 'opt-pardon', icon: 'ask', text: 'Pardon? Where is the boat?', zh: '请再说一遍？小船在哪里？', keywords: ['pardon', 'where']},
     {id: 'opt-sorry-3', icon: 'hug', text: 'Sorry, goodbye!', zh: '对不起，再见！', keywords: ['sorry', 'goodbye']}
    ]
   },
   {
    id: 'dlg-proto-4-how-old',
    speaker: 'bear',
    speakerArt: 'assets/art/bear.webp',
    promptEn: 'Happy birthday! Ask me a question — how old are you today?',
    promptZh: '大熊在祝你生日快乐并问你几岁啦（how old）！礼貌回应大熊吧！',
    keywordTip: 'ask = 问 · how old = 几岁 · thank you = 谢谢你',
    correctOptionId: 'opt-age',
    targetWords: ['ask', 'how old', 'how', 'thank you', 'be'],
    options: [
     {id: 'opt-age', icon: 'cake', text: 'Thank you! I am seven!', zh: '谢谢你！我七岁啦！', keywords: ['thank you', 'thanks', 'seven', 'six']},
     {id: 'opt-worry-4', icon: 'hug', text: 'Don’t worry, Bear!', zh: '别担心，大熊！', keywords: ['dont worry', 'worry']},
     {id: 'opt-where-4', icon: 'ask', text: 'Where is the shop?', zh: '小店在哪里？', keywords: ['where', 'shop']}
    ]
   },
   {
    id: 'dlg-proto-5-which',
    speaker: 'bird',
    speakerArt: 'assets/art/bird.webp',
    promptEn: 'What colour lantern would you like? Which one? Tell me!',
    promptZh: '小鸟问你想要哪种颜色的灯笼（what / which / tell）！礼貌选一个吧！',
    keywordTip: 'what = 什么 · which = 哪一个 · tell = 告诉 · please = 请',
    correctOptionId: 'opt-please',
    targetWords: ['what', 'which', 'tell', 'please', 'say'],
    options: [
     {id: 'opt-please', icon: 'star', text: 'The blue lantern, please!', zh: '请给我蓝色的灯笼！', keywords: ['please', 'blue', 'lantern']},
     {id: 'opt-bye-5', icon: 'bye', text: 'Goodbye, Bird!', zh: '再见，小鸟！', keywords: ['goodbye', 'bye']},
     {id: 'opt-pardon-5', icon: 'ask', text: 'Pardon? Who is there?', zh: '请再说一遍？谁在那里？', keywords: ['pardon', 'who']}
    ]
   },
   {
    id: 'dlg-proto-6-goodbye',
    speaker: 'duck',
    speakerArt: 'assets/art/duck.webp',
    promptEn: 'Well done! Now we know and understand! Let’s say goodbye — see you!',
    promptZh: '小鸭子在夸你做得太棒啦（well done）并跟你道别（goodbye / see you）！开心道别吧！',
    keywordTip: 'well done = 做得真棒 · know = 知道 · understand = 明白 · hooray = 太棒了 · see you = 再见',
    correctOptionId: 'opt-hooray-bye',
    targetWords: ['well done', 'know', 'understand', 'let’s', 'hooray', 'wow', 'bye', 'goodbye', 'see you', 'talk'],
    options: [
     {id: 'opt-hooray-bye', icon: 'bye', text: 'Hooray! Wow, goodbye! See you!', zh: '耶！哇，再见！下次见！', keywords: ['hooray', 'wow', 'goodbye', 'bye', 'see you']},
     {id: 'opt-sorry-6', icon: 'hug', text: 'Oh dear, sorry!', zh: '哎呀，对不起！', keywords: ['sorry', 'oh dear']},
     {id: 'opt-what-6', icon: 'ask', text: 'What is your name?', zh: '你叫什么名字？', keywords: ['what', 'name']}
    ]
   }
  ]
 };

 function normalizeSpeech(text){
  return String(text || '')
   .toLowerCase()
   .replace(/[’‘`]/g, "'")
   .replace(/[^a-z0-9'\s]/g, ' ')
   .replace(/\s+/g, ' ')
   .trim();
 }

 function buildReplyHints(round){
  const hints = new Set();
  for(const opt of round?.options || []){
   for(const kw of opt.keywords || []) hints.add(String(kw).toLowerCase());
   if(opt.text) hints.add(opt.text.replace(/[!?.,]/g, '').trim());
  }
  return [...hints].slice(0, 12);
 }

 function matchSpokenReply(transcript, round){
  const clean = normalizeSpeech(transcript);
  const noApos = clean.replace(/'/g, '');
  if(!clean || !round?.options?.length) return {matched: false, optionId: null, isCorrect: false, matchedKeyword: null};

  const correctOpt = round.options.find(o => o.id === round.correctOptionId);
  const ordered = correctOpt
   ? [correctOpt, ...round.options.filter(o => o.id !== round.correctOptionId)]
   : round.options;

  for(const opt of ordered){
   const kws = Array.isArray(opt.keywords) ? opt.keywords : [];
   for(const rawKw of kws){
    const kw = normalizeSpeech(rawKw);
    const kwNoApos = kw.replace(/'/g, '');
    if(!kw) continue;
    const hit = clean.includes(kw) || noApos.includes(kwNoApos);
    if(hit){
     return {
      matched: true,
      optionId: opt.id,
      isCorrect: opt.id === round.correctOptionId,
      matchedKeyword: rawKw
     };
    }
   }
  }
  return {matched: false, optionId: null, isCorrect: false, matchedKeyword: null};
 }

 function formatPromptHighlightedHtml(round){
  const raw = String(round?.promptEn || '');
  const kws = Array.isArray(round?.targetWords) ? round.targetWords.slice(0, 4) : [];
  let html = raw;
  for(const kw of kws){
   const clean = String(kw || '').replace(/[’‘]/g, "'").trim();
   if(!clean) continue;
   const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]");
   html = html.replace(new RegExp('\\b(' + escaped + ')\\b', 'i'), '<mark class="clue-kw">$1</mark>');
  }
  return html;
 }

 function validateRound(round){
  const errors = [];
  if(!round || !round.id) return {valid: false, roundId: round?.id || 'unknown', hasContrasts: false, errors: ['missing_round']};
  if(!round.promptEn) errors.push('missing_prompt');
  const opts = Array.isArray(round.options) ? round.options : [];
  if(opts.length < 2 || opts.length > 3) errors.push('invalid_option_count:' + opts.length);
  const seen = new Set();
  for(const o of opts){
   if(!o.id || seen.has(o.id)) errors.push('duplicate_or_missing_option_id');
   seen.add(o.id);
   if(!o.text) errors.push('missing_option_text:' + o.id);
  }
  const correct = opts.find(o => o.id === round.correctOptionId);
  if(!correct) errors.push('missing_correct_option:' + round.correctOptionId);
  const hasContrasts = opts.length >= 2 && Boolean(correct);
  return {
   valid: errors.length === 0,
   roundId: round.id,
   hasContrasts,
   errors
  };
 }

 function auditDialogueQuest(quest){
  const rounds = Array.isArray(quest?.rounds) ? quest.rounds : [];
  const reports = rounds.map(r => validateRound(r));
  const errors = reports.flatMap(r => r.errors.map(e => r.roundId + ':' + e));
  return {
   ok: errors.length === 0 && rounds.length > 0,
   validCount: reports.filter(r => r.valid).length,
   totalCount: rounds.length,
   rounds: reports,
   errors
  };
 }

 function createSession(dialogueConfig = DEFAULT_PROTOTYPE_DIALOGUE, roundIndex = 0, savedRound = null){
  const rounds = dialogueConfig?.rounds || DEFAULT_PROTOTYPE_DIALOGUE.rounds;
  const idx = Math.max(0, Math.min(Number(roundIndex) || 0, Math.max(0, rounds.length - 1)));
  const round = rounds[idx];
  const saved = savedRound && typeof savedRound === 'object' ? savedRound : null;
  const validation = validateRound(round);
  const restoredStatus = saved?.audioStatus === 'playing'
   ? (saved?.heard ? 'completed' : 'idle')
   : (saved?.audioStatus || 'idle');

  return {
   dialogueId: dialogueConfig?.id || 'dialogue-reply',
   roundId: round.id,
   roundIndex: idx,
   round,
   voiceKey: round.voiceKey || null,
   hasContrasts: validation.hasContrasts,
   selectedOptionId: null,
   previewedOptionIds: [],
   replyMethod: 'tap',
   asrListening: false,
   asrMessage: '',
   completed: false,
   plays: Number(saved?.plays) || 0,
   heard: Boolean(saved?.heard),
   audioStatus: restoredStatus,
   audioSource: saved?.audioSource || 'none',
   audioPlayId: saved?.audioPlayId || null,
   activePlayId: null,
   playbackFailed: Boolean(saved?.playbackFailed),
   audioNotice: '',
   slowPlay: Boolean(saved?.slowPlay),
   clueRevealed: Boolean(saved?.clueRevealed),
   textRevealed: Boolean(saved?.textRevealed),
   hintLevel: Number(saved?.hintLevel) || 0,
   misses: Number(saved?.misses) || 0,
   answerShown: Boolean(saved?.answerShown),
   firstAudio: saved?.firstAudio ? {...saved.firstAudio} : null,
   firstAttempt: saved?.firstAttempt ? {...saved.firstAttempt} : null
  };
 }

 function snapshotSession(session){
  if(!session) return null;
  return {
   roundId: session.roundId,
   plays: session.plays || 0,
   heard: Boolean(session.heard),
   audioStatus: session.audioStatus || 'idle',
   audioSource: session.audioSource || 'none',
   audioPlayId: session.audioPlayId || null,
   playbackFailed: Boolean(session.playbackFailed),
   slowPlay: Boolean(session.slowPlay),
   clueRevealed: Boolean(session.clueRevealed),
   textRevealed: Boolean(session.textRevealed),
   hintLevel: session.hintLevel || 0,
   misses: session.misses || 0,
   answerShown: Boolean(session.answerShown),
   firstAudio: session.firstAudio ? {...session.firstAudio} : null,
   firstAttempt: session.firstAttempt ? {...session.firstAttempt} : null
  };
 }

 function freezeDialogueAudio(session, now = new Date().toISOString()){
  if(!session || session.firstAudio) return session;
  const heard = Boolean(session.heard);
  const status = heard ? 'completed' : (session.audioStatus || 'idle');
  const playbackFailed = !heard && (Boolean(session.playbackFailed) || ['no_engine', 'error', 'timeout'].includes(status));
  return {
   ...session,
   firstAudio: {
    heard,
    playbackFailed,
    status,
    source: session.audioSource || 'none',
    playId: session.audioPlayId || null,
    frozenAt: now
   }
  };
 }

 function selectOption(session, optionId, method = 'tap'){
  if(!session || session.completed) return session;
  if(!(session.round.options || []).some(o => o.id === optionId)) return session;
  const base = freezeDialogueAudio(session);
  const previewed = base.previewedOptionIds.includes(optionId)
   ? base.previewedOptionIds
   : [...base.previewedOptionIds, optionId];
  return {...base, selectedOptionId: optionId, previewedOptionIds: previewed, replyMethod: method};
 }

 function evaluateDialogueTrial(trial){
  if(!trial?.round) return null;
  const exact = Boolean(trial.exact);
  const heard = Boolean(trial.heard);
  const playbackFailed = Boolean(trial.playbackFailed);
  const audioStatus = trial.audioStatus || (heard ? 'completed' : 'idle');
  const hasContrasts = trial.hasContrasts !== false;

  let eligible = true;
  let exclusionReason = null;
  if(playbackFailed){
   eligible = false;
   exclusionReason = audioStatus && audioStatus !== 'completed' ? audioStatus : 'playback_failed';
  } else if(audioStatus !== 'completed' || !heard){
   eligible = false;
   exclusionReason = audioStatus === 'idle' ? 'not_heard' : audioStatus;
  } else if(!hasContrasts){
   eligible = false;
   exclusionReason = 'invalid_contrast';
  }

  let level = 'independent';
  if(!exact) level = 'incorrect';
  else if(!eligible) level = 'excluded';
  else if(trial.answerShown || trial.clueRevealed) level = 'after_hint';
  else if(trial.textRevealed) level = 'text_assisted';
  else if(trial.slowPlay) level = 'after_slow';
  else if(trial.repeat) level = 'after_repeat';

  const contrasted = [];
  const exposure = [];
  const seen = new Set();
  for(const w of trial.round.targetWords || []){
   const key = String(w || '').toLowerCase().trim();
   if(!key || seen.has(key)) continue;
   seen.add(key);
   contrasted.push({word: key, part: 'dialogue', correct: exact, tested: true});
  }

  return {
   skill: 'listen',
   mode: 'dialogue_reply',
   level,
   exact,
   errorType: exact ? 'none' : 'reply_context',
   replyMethod: trial.replyMethod || 'tap',
   eligible,
   exclusionReason,
   heard,
   playbackFailed,
   audioStatus,
   audioSource: trial.audioSource || 'none',
   audioPlayId: trial.audioPlayId || null,
   hasContrasts,
   repeat: Boolean(trial.repeat),
   slowPlay: Boolean(trial.slowPlay),
   clueRevealed: Boolean(trial.clueRevealed),
   textRevealed: Boolean(trial.textRevealed),
   answerShown: Boolean(trial.answerShown),
   word: (trial.round.targetWords || [])[0] || '',
   targetWords: Array.isArray(trial.round.targetWords) ? [...trial.round.targetWords] : [],
   wordEvidence: {contrasted, exposure},
   time: trial.time || new Date().toISOString()
  };
 }

 function submitReply(session){
  if(!session) return {session, ok: false, evaluation: null, zhFeedback: '', enFeedback: ''};
  const base = freezeDialogueAudio(session);
  const exact = base.selectedOptionId === base.round.correctOptionId;
  const audioSnap = base.firstAudio || {
   heard: Boolean(base.heard),
   playbackFailed: Boolean(base.playbackFailed),
   status: base.heard ? 'completed' : (base.audioStatus || 'idle'),
   source: base.audioSource || 'none',
   playId: base.audioPlayId || null
  };
  const evaluation = evaluateDialogueTrial({
   round: base.round,
   exact,
   replyMethod: base.replyMethod,
   heard: audioSnap.heard,
   playbackFailed: audioSnap.playbackFailed,
   audioStatus: audioSnap.status,
   audioSource: audioSnap.source,
   audioPlayId: audioSnap.playId,
   hasContrasts: base.hasContrasts,
   repeat: (base.plays || 0) > 1,
   slowPlay: Boolean(base.slowPlay),
   clueRevealed: Boolean(base.clueRevealed),
   textRevealed: Boolean(base.textRevealed),
   answerShown: Boolean(base.answerShown)
  });
  const firstAttempt = base.firstAttempt || evaluation;
  const next = {...base, completed: exact, firstAttempt};
  const zhFeedback = exact
   ? (base.replyMethod !== 'tap' ? '开口回信太棒啦！朋友听懂了你的回应，开心地挥挥手！' : '礼貌回信寄出啦！朋友开心地听懂了你的回应！')
   : '再听听朋友刚才说了什么，点点每张回信卡的小喇叭试听后换一句回应试试！';
  const enFeedback = exact
   ? 'Wonderful reply! Your friend smiles warmly!'
   : 'Listen to your friend again and preview each reply card to pick the best match!';
  return {session: next, ok: exact, evaluation, zhFeedback, enFeedback};
 }

 // ---- DOM Mount ----
 let activeStage = null;
 function close(){
  if(!activeStage) return;
  global.CaptainSpeech?.stop?.();
  global.GameAudio?.stop?.('left_dialogue');
  global.PhraseAudio?.stop?.('left_dialogue');
  activeStage.remove();
  activeStage = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   dialogueConfig = DEFAULT_PROTOTYPE_DIALOGUE,
   questData,
   scaffoldOn = true,
   hideLabels = false,
   hideWarmup = false,
   warmupCollapsed = false,
   onWarmupHeard,
   startRoundIndex = 0,
   isMainline = false,
   savedRounds = null,
   onSessionChange,
   say,
   sfx,
   onRoundDone,
   onAllDone,
   onExit
  } = options || {};

  const rounds = dialogueConfig?.rounds || DEFAULT_PROTOTYPE_DIALOGUE.rounds;
  let roundIndex = Math.max(0, Math.min(Number(startRoundIndex) || 0, rounds.length));
  const roundAt = idx => {
   const r = rounds[idx];
   if(!r) return null;
   return createSession(dialogueConfig, idx, savedRounds?.[r.id] || null);
  };
  let session = roundIndex < rounds.length ? roundAt(roundIndex) : null;
  let feedbackText = '';
  let feedbackState = '';
  let visualOnly = Boolean(hideLabels);
  const results = [];

  const stage = document.createElement('section');
  stage.className = 'proto-stage dlg-stage';
  stage.setAttribute('aria-label', dialogueConfig?.title || 'Harbour Reply Dock');
  container.append(stage);
  activeStage = stage;

  function persistSession(){
   if(session) onSessionChange?.(session.roundId, snapshotSession(session));
  }

  function playLine(voiceKey, text, rate, onResult){
   const ga = global.GameAudio;
   if(ga?.play && voiceKey && (!ga.isPending?.(voiceKey) || ga.pendingText?.(voiceKey))){
    return ga.play(voiceKey, null, null, {rate, role: 'prompt', onResult});
   }
   if(ga?.speakPhrase){
    return ga.speakPhrase(text, {key: voiceKey || 'dlg-line', rate: rate === 1 ? 0.92 : rate, role: 'prompt', onResult});
   }
   if(voiceKey && say){
    say(voiceKey, () => onResult?.({status: 'error', source: 'none'}), () => onResult?.({status: 'completed', source: 'mp3'}), rate, 'prompt');
    return null;
   }
   onResult?.({status: 'no_engine', source: 'none'});
   return null;
  }

  function playPrompt(rate = 1, isSlow = false){
   if(!session) return;
   const targetRoundId = session.roundId;
   session = {
    ...session,
    slowPlay: Boolean(session.slowPlay || isSlow),
    audioNotice: '',
    audioStatus: session.heard ? session.audioStatus : 'playing'
   };
   persistSession();
   render();

   const handleReceipt = receipt => {
    if(!session || session.roundId !== targetRoundId) return;
    if(session.activePlayId && receipt?.playId && receipt.playId !== session.activePlayId) return;
    const status = receipt?.status || 'error';
    const source = receipt?.source || 'none';
    const playId = receipt?.playId || session.activePlayId || null;
    if(session.firstAudio){
     session = {...session, activePlayId: null};
     persistSession();
     render();
     return;
    }
    if(status === 'completed'){
     session = {
      ...session,
      plays: (session.plays || 0) + 1,
      heard: true,
      playbackFailed: false,
      audioStatus: 'completed',
      audioSource: source,
      audioPlayId: playId,
      activePlayId: null,
      audioNotice: ''
     };
    } else if(status === 'no_engine' || status === 'error' || status === 'timeout'){
     session = {
      ...session,
      playbackFailed: !session.heard,
      audioStatus: session.heard ? 'completed' : status,
      audioSource: session.heard ? session.audioSource : source,
      audioPlayId: playId || session.audioPlayId,
      activePlayId: null,
      audioNotice: scaffoldOn ? '当前未能完整播音，可再点 Hear 重试，或点「看英文」继续。' : 'Audio did not finish — tap Hear to retry.'
     };
    } else {
     session = {...session, audioStatus: session.heard ? 'completed' : 'cancelled', activePlayId: null};
    }
    persistSession();
    render();
   };

   let settledSync = false;
   const wrapped = r => { settledSync = true; handleReceipt(r); };
   const playId = playLine(session.voiceKey, session.round.promptEn, rate, wrapped);
   if(!settledSync && session && session.roundId === targetRoundId){
    session = {...session, activePlayId: playId || session.activePlayId, audioPlayId: playId || session.audioPlayId};
    persistSession();
   }
  }

  function startOptionalSpeak(){
   if(!session) return;
   const cs = global.CaptainSpeech;
   if(!cs || !cs.isSupported?.()){
    session = {
     ...session,
     asrListening: false,
     asrMessage: scaffoldOn ? '当前设备无需麦克风，直接点选下方回信卡即可通关哦！' : 'No mic needed — simply tap a reply card below!'
    };
    render();
    return;
   }
   if(session.asrListening){
    cs.stop?.();
    session = {...session, asrListening: false, asrMessage: ''};
    render();
    return;
   }
   const offline = Boolean(cs.isOfflineAvailable?.());
   const roundSnap = session.round;
   session = {
    ...session,
    asrListening: true,
    asrMessage: offline
     ? (scaffoldOn ? '离线语音倾听中（纯内存不落盘），请说出你的回信…' : 'Listening offline (in-RAM only)…')
     : (scaffoldOn ? '正在倾听，请说出你的回信，随时也可直接点卡…' : 'Listening — speak your reply or tap a card…')
   };
   render();

   const startFn = cs.listenUtterance || cs.listen;
   startFn({
    lang: global.GameAudio?.accent?.() || 'en-GB',
    hints: buildReplyHints(roundSnap),
    maxDurationMs: 6000,
    onResult: (payload, meta) => {
     if(!session || session.roundId !== roundSnap.id) return;
     const alts = Array.isArray(payload)
      ? payload
      : [typeof payload === 'string' ? payload : (payload?.transcript || payload?.text || '')];
     let hit = {matched: false, optionId: null, matchedPhrase: null};
     for(const candidate of alts){
      const res = matchSpokenReply(candidate, roundSnap);
      if(res.matched && res.optionId){ hit = res; break; }
     }
     if(hit.matched && hit.optionId){
      const src = meta?.source || (offline ? 'offline_asr' : 'web_speech');
      session = {
       ...selectOption(session, hit.optionId, src),
       asrListening: false,
       asrMessage: scaffoldOn ? '糖糖听懂你的回信啦！点「寄出回信」发给朋友吧！' : 'Tangtang caught your reply! Tap Send Reply!'
      };
      sfx?.('load');
     } else {
      session = {
       ...session,
       asrListening: false,
       asrMessage: scaffoldOn ? '刚才没听清没关系，可以再说一次，或直接点选下方回信卡！' : 'Didn’t quite catch that — try again or tap a card!'
      };
     }
     render();
    },
    onNoMatch: () => {
     if(!session || session.roundId !== roundSnap.id) return;
     session = {
      ...session,
      asrListening: false,
      asrMessage: scaffoldOn ? '刚才没听清没关系，可以再说一次，或直接点选下方回信卡！' : 'Didn’t quite catch that — try again or tap a card!'
     };
     render();
    },
    onError: err => {
     if(!session || session.roundId !== roundSnap.id) return;
     const info = (err && typeof err === 'object' && err.zh)
      ? err
      : (cs.classifyError ? cs.classifyError(err?.code || err) : {zh: '已切回免麦模式，直接点选回信卡即可继续！', en: 'Continue by tapping any reply card!'});
     session = {...session, asrListening: false, asrMessage: scaffoldOn ? info.zh : info.en};
     render();
    }
   });
  }

  function render(){
   stage.replaceChildren();
   const total = rounds.length;
   const doneAll = roundIndex >= total;

   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = isMainline
    ? (dialogueConfig?.title || dialogueConfig?.name || 'Harbour Reply Dock')
    : 'P43 Engine · Harbour Reply Dock';
   const progress = document.createElement('span');
   progress.className = 'proto-progress';
   progress.textContent = Math.min(roundIndex + 1, total) + ' / ' + total;
   const visToggle = document.createElement('button');
   visToggle.type = 'button';
   visToggle.className = 'proto-chip' + (visualOnly ? ' is-on' : '');
   visToggle.setAttribute('aria-pressed', String(visualOnly));
   visToggle.innerHTML = (typeof global.icon === 'function' ? global.icon('ear') : '') + '<span>' + (visualOnly ? '防抄词 ON' : '防抄词') + '</span>';
   visToggle.onclick = () => { visualOnly = !visualOnly; sfx?.('tap'); render(); };
   head.append(badge, progress, visToggle);
   stage.append(head);

   if(doneAll){
    const independentCount = results.filter(r => r?.level === 'independent').length;
    const finish = document.createElement('div');
    finish.className = 'proto-complete';
    finish.innerHTML =
     '<h3>Harbour Replies Complete!</h3>' +
     '<p>' + (scaffoldOn
      ? '码头回信对话全部完成！首次无提示独立回应 ' + independentCount + ' / ' + total + ' 位好朋友。'
      : 'All ' + total + ' friendly replies sent! Independent first tries: ' + independentCount + ' / ' + total + '.') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再聊一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; results.length = 0; feedbackText = ''; feedbackState = '';
     session = createSession(dialogueConfig, 0);
     render();
    };
    actions.append(again);
    if(onExit){
     const back = document.createElement('button');
     back.type = 'button';
     back.className = 'action';
     back.textContent = scaffoldOn ? 'Back to post · 返回邮局' : 'Back to post';
     back.onclick = onExit;
     actions.append(back);
    }
    finish.append(actions);
    stage.append(finish);
    return;
   }

   if(global.WordWarmup && (!hideWarmup || (session.misses || 0) > 0)){
    global.WordWarmup.renderBar(stage, {
     quest: {...dialogueConfig, mode: 'dialogue_reply'},
     questData,
     scaffoldOn,
     defaultCollapsed: warmupCollapsed,
     onCardHeard: onWarmupHeard,
     sfx
    });
   }

   // Speaker bubble bar
   const clueBar = document.createElement('div');
   clueBar.className = 'search-clue-bar dlg-speaker-bar';
   const speakerArt = session.round.speakerArt || questData?.residents?.[session.round.speaker]?.art || 'assets/art/duck.webp';
   const avatar = document.createElement('img');
   avatar.className = 'basket-avatar';
   avatar.src = speakerArt;
   avatar.alt = session.round.speaker || 'friend';
   clueBar.append(avatar);

   const clueCopy = document.createElement('div');
   clueCopy.className = 'search-clue-copy';
   const clueEn = document.createElement('strong');
   const hLevel = session.hintLevel || 0;
   const showText = Boolean(session.textRevealed || hLevel >= 1);
   if(hLevel >= 1){
    clueEn.innerHTML = formatPromptHighlightedHtml(session.round);
   } else if(showText){
    clueEn.textContent = session.round.promptEn;
   } else {
    clueEn.className = 'clue-masked';
    clueEn.textContent = session.audioStatus === 'playing'
     ? (scaffoldOn ? '好朋友正在跟你说话，认真听哦…' : 'Your friend is speaking…')
     : session.heard
      ? (scaffoldOn ? '听完啦！点下方回信卡试听并选出最礼貌的回应' : 'Heard it! Preview & pick the best reply below.')
      : (scaffoldOn ? '点右侧 Hear 听听朋友说了什么，再选一句回信' : 'Tap Hear to listen to your friend!');
   }
   const clueZh = document.createElement('small');
   clueZh.lang = 'zh-CN';
   clueZh.hidden = !scaffoldOn && hLevel < 1 && !session.audioNotice;
   if(session.audioNotice){
    clueZh.className = 'clue-tip search-audio-notice';
    clueZh.setAttribute('role', 'status');
    clueZh.textContent = session.audioNotice;
   } else if(hLevel >= 2){
    clueZh.className = 'clue-tip is-guided';
    clueZh.textContent = '回信提示已亮起：' + (session.round.keywordTip || session.round.promptZh || '');
   } else if(hLevel === 1){
    clueZh.className = 'clue-tip';
    clueZh.textContent = '关键词小贴士：' + (session.round.keywordTip || session.round.promptZh || '');
   } else {
    clueZh.textContent = '先点 Hear 听朋友说话，再点下方回信卡试听并选出合适回应（也可自选开口说）。';
   }
   clueCopy.append(clueEn, clueZh);

   const clueBtns = document.createElement('div');
   clueBtns.className = 'search-clue-btns';
   const hearBtn = document.createElement('button');
   hearBtn.type = 'button';
   hearBtn.className = 'proto-hear' + (session.audioStatus === 'playing' ? ' is-playing' : '');
   hearBtn.dataset.action = 'hear';
   hearBtn.setAttribute('aria-label', 'Hear');
   hearBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Hear</span>';
   hearBtn.onclick = () => playPrompt(1, false);

   const slowBtn = document.createElement('button');
   slowBtn.type = 'button';
   slowBtn.className = 'proto-chip' + (session.slowPlay ? ' is-on' : '');
   slowBtn.dataset.action = 'slow';
   slowBtn.setAttribute('aria-label', 'Slow');
   slowBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('slow') : '') + '<span>Slow</span>';
   slowBtn.onclick = () => playPrompt(0.78, true);

   const textBtn = document.createElement('button');
   textBtn.type = 'button';
   textBtn.className = 'proto-chip' + (session.textRevealed ? ' is-on' : '');
   textBtn.dataset.action = 'show-text';
   textBtn.setAttribute('aria-label', 'Show text');
   textBtn.setAttribute('aria-expanded', String(showText));
   textBtn.innerHTML = '<span>' + (session.textRevealed ? (scaffoldOn ? '已看英文' : 'Text ON') : (scaffoldOn ? '看英文' : 'Show text')) + '</span>';
   textBtn.onclick = () => {
    if(!session.textRevealed){
     session = {...session, textRevealed: true};
     persistSession();
    }
    sfx?.('tap');
    render();
   };

   const hintBtn = document.createElement('button');
   hintBtn.type = 'button';
   hintBtn.className = 'proto-chip' + (hLevel > 0 ? ' is-on' : '');
   hintBtn.dataset.action = 'clue';
   hintBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('lamp') : '') +
    '<span>' + (hLevel === 0 ? 'Clue' : hLevel === 1 ? 'Locate' : 'Guided') + '</span>';
   hintBtn.onclick = () => {
    const nextLevel = Math.min(2, (session.hintLevel || 0) + 1);
    session = {
     ...session,
     hintLevel: nextLevel,
     clueRevealed: true,
     answerShown: session.answerShown || nextLevel >= 2
    };
    persistSession();
    sfx?.('tap');
    if(nextLevel >= 2) playPrompt(0.8, false);
    else render();
   };
   clueBtns.append(hearBtn, slowBtn, textBtn, hintBtn);
   clueBar.append(clueCopy, clueBtns);
   stage.append(clueBar);

   // 2-3 reply option cards (each audio-previewable, zero text leak in visualOnly)
   const optList = document.createElement('div');
   optList.className = 'dlg-options';
   const guided = hLevel >= 2 || session.answerShown;

   (session.round.options || []).forEach((opt, idx) => {
    const row = document.createElement('div');
    row.className = 'dlg-option-row' +
     (session.selectedOptionId === opt.id ? ' is-selected' : '') +
     (guided && opt.id === session.round.correctOptionId ? ' is-guided' : '');
    row.dataset.option = opt.id;

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'dlg-preview-btn';
    previewBtn.dataset.previewOption = opt.id;
    previewBtn.setAttribute('aria-label', 'Hear reply ' + (idx + 1));
    previewBtn.innerHTML = typeof global.icon === 'function' ? global.icon('speaker') : '🔊';
    previewBtn.onclick = () => {
     playLine(opt.voiceKey, opt.text, 0.94);
     sfx?.('tap');
    };

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'dlg-pick-btn';
    pickBtn.dataset.pickOption = opt.id;
    pickBtn.setAttribute('aria-label', opt.text);
    const svg = REPLY_ICONS[opt.icon] || REPLY_ICONS.mail;
    const revealCardText = !visualOnly || session.selectedOptionId === opt.id || guided;
    pickBtn.innerHTML =
     '<span class="dlg-opt-icon" aria-hidden="true">' + svg + '</span>' +
     '<span class="dlg-opt-copy">' +
      (revealCardText
       ? '<strong>' + opt.text + '</strong>' + (scaffoldOn && opt.zh ? '<small lang="zh-CN">' + opt.zh + '</small>' : '')
       : '<strong>Reply ' + (idx + 1) + '</strong>' + (scaffoldOn ? '<small lang="zh-CN">点左侧小喇叭试听回信</small>' : '')) +
     '</span>';
    pickBtn.onclick = () => {
     session = selectOption(session, opt.id, 'tap');
     feedbackText = ''; feedbackState = '';
     persistSession();
     playLine(opt.voiceKey, opt.text, 0.95);
     sfx?.('load');
     render();
    };

    row.append(previewBtn, pickBtn);
    optList.append(row);
   });
   stage.append(optList);

   if(session.asrMessage){
    const noteEl = document.createElement('p');
    noteEl.className = 'proto-feedback dlg-asr-note';
    noteEl.setAttribute('role', 'status');
    noteEl.textContent = session.asrMessage;
    stage.append(noteEl);
   }

   if(feedbackText){
    const fb = document.createElement('p');
    fb.className = 'proto-feedback ' + (feedbackState || '');
    fb.setAttribute('role', 'status');
    fb.textContent = feedbackText;
    stage.append(fb);
   }

   const actions = document.createElement('div');
   actions.className = 'proto-actions';
   const confirmBtn = document.createElement('button');
   confirmBtn.type = 'button';
   confirmBtn.className = 'action primary';
   confirmBtn.dataset.action = 'dlg-submit';
   confirmBtn.disabled = !session.selectedOptionId;
   confirmBtn.textContent = scaffoldOn ? 'Send Reply · 寄出回信' : 'Send Reply';
   confirmBtn.onclick = () => {
    const res = submitReply(session);
    session = res.session;
    persistSession();
    if(res.ok){
     global.CaptainSpeech?.stop?.();
     global.GameAudio?.stop?.('dlg_round_done');
     global.PhraseAudio?.stop?.('dlg_round_done');
     sfx?.('deliver');
     feedbackState = 'ok';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     results.push(session.firstAttempt);
     onRoundDone?.({roundId: session.roundId, evaluation: session.firstAttempt, session: snapshotSession(session)});
     roundIndex++;
     if(roundIndex < total){
      session = roundAt(roundIndex);
     } else {
      onAllDone?.({results});
     }
     render();
    } else {
     sfx?.('mismatch');
     const nextMisses = (session.misses || 0) + 1;
     const nextHint = Math.min(2, Math.max(session.hintLevel || 0, nextMisses));
     session = {
      ...session,
      misses: nextMisses,
      hintLevel: nextHint,
      clueRevealed: session.clueRevealed || nextHint >= 1,
      answerShown: session.answerShown || nextHint >= 2
     };
     persistSession();
     feedbackState = 'retry';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     render();
    }
   };

   const speakBtn = document.createElement('button');
   speakBtn.type = 'button';
   speakBtn.className = 'action dlg-speak-btn' + (session.asrListening ? ' is-listening' : '');
   speakBtn.dataset.action = 'dlg-speak';
   const offlineReady = Boolean(global.CaptainSpeech?.isOfflineAvailable?.());
   speakBtn.textContent = session.asrListening
    ? (scaffoldOn ? '正在听 · 点此停止' : 'Listening… Tap to stop')
    : offlineReady
     ? (scaffoldOn ? '离线开口回信（可选）' : 'Speak reply offline (optional)')
     : (scaffoldOn ? '开口回信（可选）' : 'Speak reply (optional)');
   speakBtn.onclick = startOptionalSpeak;

   actions.append(confirmBtn, speakBtn);
   stage.append(actions);
  }

  render();
  return stage;
 }

 const api = {
  REPLY_ICONS,
  DEFAULT_PROTOTYPE_DIALOGUE,
  buildReplyHints,
  matchSpokenReply,
  formatPromptHighlightedHtml,
  validateRound,
  auditDialogueQuest,
  createSession,
  snapshotSession,
  freezeDialogueAudio,
  selectOption,
  evaluateDialogueTrial,
  submitReply,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.DialogueReply = api;
})(typeof window !== 'undefined' ? window : globalThis);
