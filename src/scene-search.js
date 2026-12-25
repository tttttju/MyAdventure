'use strict';
(function(global){
 // Generalized data-driven preposition & hidden-object search engine
 // (evolves ReedCove into a reusable engine for Ch5 in/on/under/next to & Ch6 beach search).
 const PREPOSITIONS = {
  on: {id: 'on', en: 'on', zh: '上面', phraseEn: 'on the {landmark}', phraseZh: '在{landmark}上面'},
  under: {id: 'under', en: 'under', zh: '下面', phraseEn: 'under the {landmark}', phraseZh: '在{landmark}下面'},
  in: {id: 'in', en: 'in', zh: '里面', phraseEn: 'in the {landmark}', phraseZh: '在{landmark}里面'},
  next_to: {id: 'next_to', en: 'next to', zh: '旁边', phraseEn: 'next to the {landmark}', phraseZh: '在{landmark}旁边'}
 };

 const ACTIONS = {
  run: {id: 'run', base: 'run', ing: 'running', zh: '正在跑步'},
  swim: {id: 'swim', base: 'swim', ing: 'swimming', zh: '正在游泳'},
  jump: {id: 'jump', base: 'jump', ing: 'jumping', zh: '正在跳高'},
  sing: {id: 'sing', base: 'sing', ing: 'singing', zh: '正在唱歌'},
  paint: {id: 'paint', base: 'paint', ing: 'painting', zh: '正在画画'}
 };

 const DEFAULT_PROTOTYPE_SCENE = {
  id: 'post-cottage-search',
  title: 'Find It in the Cottage',
  zhTitle: '小屋方位找物（Ch5 原型）',
  landmarks: {
   table: {id: 'table', name: 'table', zhName: '桌子'},
   chair: {id: 'chair', name: 'chair', zhName: '椅子'},
   box: {id: 'box', name: 'box', zhName: '木箱'},
   shelf: {id: 'shelf', name: 'shelf', zhName: '壁架'}
  },
  spots: [
   {id: 'under-table', landmark: 'table', preposition: 'under', x: 35, y: 78, depth: 'behind'},
   {id: 'on-table', landmark: 'table', preposition: 'on', x: 35, y: 40, depth: 'front'},
   {id: 'on-chair', landmark: 'chair', preposition: 'on', x: 64, y: 54, depth: 'front'},
   {id: 'in-box', landmark: 'box', preposition: 'in', x: 84, y: 69, depth: 'inside'},
   {id: 'next-to-box', landmark: 'box', preposition: 'next_to', x: 72, y: 80, depth: 'front'},
   {id: 'on-shelf', landmark: 'shelf', preposition: 'on', x: 52, y: 20, depth: 'front'}
  ],
  rounds: [
   {
    id: 'prep-1',
    targetSpotId: 'under-table',
    voiceKey: 'duck-blue-lamp',
    placements: [
     {spotId: 'under-table', item: 'lamp', color: 'blue', art: 'assets/art/lamp.webp'},
     {spotId: 'on-table', item: 'lamp', color: 'red', art: 'assets/art/lamp.webp'},
     {spotId: 'in-box', item: 'hat', color: 'blue', art: 'assets/art/hat.webp'},
     {spotId: 'on-chair', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'}
    ]
   },
   {
    id: 'prep-2',
    targetSpotId: 'in-box',
    voiceKey: 'bear-red-hat',
    placements: [
     {spotId: 'in-box', item: 'hat', color: 'red', art: 'assets/art/hat.webp'},
     {spotId: 'on-chair', item: 'hat', color: 'blue', art: 'assets/art/hat.webp'},
     {spotId: 'next-to-box', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'},
     {spotId: 'under-table', item: 'jacket', color: 'yellow', art: 'assets/art/yellow-jacket.webp'}
    ]
   },
   {
    id: 'prep-3',
    targetSpotId: 'next-to-box',
    voiceKey: 'frog-red-bag',
    placements: [
     {spotId: 'next-to-box', item: 'bag', color: 'red', art: 'assets/art/red-bag.webp'},
     {spotId: 'on-shelf', item: 'bag', color: 'yellow', art: 'assets/art/yellow-bag.webp'},
     {spotId: 'in-box', item: 'lamp', color: 'blue', art: 'assets/art/lamp.webp'},
     {spotId: 'on-chair', item: 'hat', color: 'red', art: 'assets/art/hat.webp'}
    ]
   }
  ]
 };

 function prepositionMeta(id){
  return PREPOSITIONS[id] || PREPOSITIONS.on;
 }

 function actionMeta(id){
  return ACTIONS[id] || ACTIONS.run;
 }

 function formatClueEn(placement, scene, questData){
  if(!placement) return '';
  const itemMeta = questData?.items?.[placement.item];
  const itemLabel = (itemMeta?.name || placement.item || 'item').toLowerCase();
  if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   const who = (res?.name || placement.resident || 'friend').toLowerCase();
   const act = actionMeta(placement.action);
   return 'Give the ' + itemLabel + ' to the ' + who + ' who is ' + act.ing + '!';
  }
  const landmarkMeta = scene?.landmarks?.[placement.landmark];
  const landmarkName = landmarkMeta?.name || placement.landmark || 'place';
  const prep = prepositionMeta(placement.preposition);
  return 'Find the ' + itemLabel + ' ' + prep.phraseEn.replace('{landmark}', landmarkName) + '!';
 }

 function formatClueZh(placement, scene, questData){
  if(!placement) return '';
  const itemMeta = questData?.items?.[placement.item];
  const itemZh = itemMeta?.zhName || placement.item;
  if(scene?.clueKind === 'action' || placement.action){
   const res = questData?.residents?.[placement.resident];
   const whoZh = res?.zhName || placement.resident || '小伙伴';
   const act = actionMeta(placement.action);
   return '把' + itemZh + '交给' + act.zh + '的' + whoZh + '！';
  }
  const landmarkMeta = scene?.landmarks?.[placement.landmark];
  const landmarkZh = landmarkMeta?.zhName || placement.landmark;
  const prep = prepositionMeta(placement.preposition);
  return '找找' + prep.phraseZh.replace('{landmark}', landmarkZh) + '的' + itemZh + '！';
 }

 function createSession(sceneConfig = DEFAULT_PROTOTYPE_SCENE, roundIndex = 0){
  const round = sceneConfig.rounds[roundIndex] || sceneConfig.rounds[0];
  const spotMap = new Map((sceneConfig.spots || []).map(s => [s.id, s]));
  const placements = (round.placements || []).map(p => {
   const spot = spotMap.get(p.spotId);
   return {
    ...p,
    landmark: spot?.landmark || p.landmark,
    preposition: spot?.preposition || p.preposition,
    x: spot?.x ?? 50,
    y: spot?.y ?? 50,
    depth: spot?.depth || 'front'
   };
  });
  const target = placements.find(p => p.spotId === round.targetSpotId) || placements[0];
  const isAction = sceneConfig.clueKind === 'action' || Boolean(target?.action);
  const hasSameItemDiffSpot = isAction
   ? placements.some(p => p.spotId !== target.spotId && p.resident === target.resident && p.action !== target.action)
   : placements.some(p => p.spotId !== target.spotId && p.item === target.item);
  const hasDiffItemOtherSpot = isAction
   ? placements.some(p => p.spotId !== target.spotId && p.resident !== target.resident)
   : placements.some(p => p.spotId !== target.spotId && p.item !== target.item);

  return {
   sceneId: sceneConfig.id,
   roundId: round.id,
   roundIndex,
   voiceKey: round.voiceKey || null,
   target,
   placements,
   hasContrasts: hasSameItemDiffSpot && hasDiffItemOtherSpot,
   discovered: [],
   heldSpotId: null,
   completed: false,
   plays: 0,
   heard: false,
   answerShown: false,
   firstAttempt: null
  };
 }

 function inspectSpot(session, spotId){
  if(!session || session.completed) return {session, found: null, picked: false};
  const found = session.placements.find(p => p.spotId === spotId) || null;
  if(!found) return {session, found: null, picked: false};
  const discovered = session.discovered.includes(spotId) ? [...session.discovered] : [...session.discovered, spotId];
  // First click reveals the hiding spot; clicking a revealed spot (or direct pickup) holds it.
  const picked = true;
  const next = {...session, discovered, heldSpotId: spotId};
  return {session: next, found, picked};
 }

 function evaluateSearchTrial(trial){
  if(!trial?.target || !trial?.selected) return null;
  const isAction = Boolean(trial.target.action);
  const exact = trial.selected.spotId === trial.target.spotId;

  let level = 'independent';
  if(!exact) level = 'incorrect';
  else if(trial.answerShown) level = 'after_hint';
  else if(trial.repeat) level = 'after_repeat';

  if(isAction){
   const residentMatched = trial.selected.resident === trial.target.resident;
   const actionMatched = trial.selected.action === trial.target.action;
   let errorType = 'none';
   if(!exact){
    if(residentMatched && !actionMatched) errorType = 'action';
    else if(!residentMatched && actionMatched) errorType = 'resident';
    else errorType = 'both';
   }
   return {
    skill: 'listen',
    mode: 'action_search',
    level,
    exact,
    residentMatched,
    actionMatched,
    errorType,
    word: trial.target.action + ' ' + trial.target.resident,
    target: {...trial.target},
    selected: {...trial.selected},
    time: trial.time || new Date().toISOString()
   };
  }

  const itemMatched = trial.selected.item === trial.target.item;
  const prepositionMatched = trial.selected.preposition === trial.target.preposition;
  const landmarkMatched = trial.selected.landmark === trial.target.landmark;

  let errorType = 'none';
  if(!exact){
   if(itemMatched && !prepositionMatched) errorType = 'preposition';
   else if(!itemMatched && prepositionMatched) errorType = 'item';
   else errorType = 'both';
  }

  return {
   skill: 'listen',
   mode: 'preposition_search',
   level,
   exact,
   itemMatched,
   prepositionMatched,
   landmarkMatched,
   errorType,
   word: trial.target.preposition.replace('_', ' ') + ' ' + trial.target.landmark,
   target: {...trial.target},
   selected: {...trial.selected},
   time: trial.time || new Date().toISOString()
  };
 }

 function submitHeld(session, sceneConfig = DEFAULT_PROTOTYPE_SCENE, questData){
  if(!session || !session.heldSpotId || session.completed) return {session, ok: false, evaluation: null};
  const selected = session.placements.find(p => p.spotId === session.heldSpotId);
  if(!selected) return {session, ok: false, evaluation: null};

  const trial = {
   target: session.target,
   selected,
   heard: session.heard,
   repeat: session.plays > 1,
   answerShown: session.answerShown
  };
  const evaluation = evaluateSearchTrial(trial);
  const ok = Boolean(evaluation?.exact);
  const next = {
   ...session,
   completed: ok,
   heldSpotId: ok ? session.heldSpotId : null,
   firstAttempt: session.firstAttempt || evaluation
  };

  let zhFeedback = '找到啦！真细心！';
  let enFeedback = 'You found it! Well done!';
  if(!ok){
   if(session.target.action){
    const act = actionMeta(session.target.action);
    const res = questData?.residents?.[session.target.resident];
    if(evaluation.errorType === 'action'){
     zhFeedback = '小动物选对啦，再看看动作：要找' + act.zh + '的' + (res?.zhName || session.target.resident) + '哦！';
     enFeedback = 'Right friend, different action! Find who is ' + act.ing + '.';
    } else {
     zhFeedback = '差一点点，再看看海滩上是谁' + act.zh + '！';
     enFeedback = 'Not quite that friend — check who is ' + act.ing + '!';
    }
   } else {
    const prep = prepositionMeta(session.target.preposition);
    const lm = sceneConfig?.landmarks?.[session.target.landmark];
    if(evaluation.errorType === 'preposition'){
     zhFeedback = '物品对啦，再看看方位：要找' + prep.phraseZh.replace('{landmark}', lm?.zhName || session.target.landmark) + '的那一件哦！';
     enFeedback = 'Right item, different place! Check ' + prep.phraseEn.replace('{landmark}', lm?.name || session.target.landmark) + '.';
    } else {
     zhFeedback = '差一点点，再听一次线索，换一个位置找找看！';
     enFeedback = 'Not quite that one — listen again and check another spot!';
    }
   }
  }
  return {session: next, ok, evaluation, zhFeedback, enFeedback};
 }

 let activeStage = null;
 function close(){
  if(!activeStage) return;
  activeStage.remove();
  activeStage = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   sceneConfig = DEFAULT_PROTOTYPE_SCENE,
   questData,
   scaffoldOn = true,
   startRoundIndex = 0,
   isMainline = false,
   say,
   sfx,
   onRoundDone,
   onAllDone,
   onExit
  } = options || {};

  let roundIndex = Math.max(0, Math.min(Number(startRoundIndex) || 0, (sceneConfig.rounds || []).length));
  let session = roundIndex < (sceneConfig.rounds || []).length ? createSession(sceneConfig, roundIndex) : null;
  let feedbackText = '';
  let feedbackState = '';
  const results = [];

  const stage = document.createElement('section');
  stage.className = 'proto-stage search-stage';
  stage.setAttribute('aria-label', sceneConfig.title || 'Preposition Search');
  container.append(stage);
  activeStage = stage;

  function playClue(){
   session = {...session, plays: session.plays + 1, heard: true};
   if(session.voiceKey && say) say(session.voiceKey);
  }

  function render(){
   stage.replaceChildren();
   const total = sceneConfig.rounds.length;
   const doneAll = roundIndex >= total;

   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = isMainline
    ? (sceneConfig.title || sceneConfig.name || 'Where Is the Clock?')
    : 'Ch5 Prototype · in / on / under / next to';
   const progress = document.createElement('span');
   progress.className = 'proto-progress';
   progress.textContent = Math.min(roundIndex + 1, total) + ' / ' + total;
   head.append(badge, progress);
   stage.append(head);

   if(doneAll){
    const independentCount = results.filter(r => r?.level === 'independent').length;
    const finish = document.createElement('div');
    finish.className = 'proto-complete';
    finish.innerHTML =
     '<h3>Cottage Search Complete!</h3>' +
     '<p>' + (scaffoldOn
      ? '小屋方位寻物通关！首次无提示独立找到 ' + independentCount + ' / ' + total + ' 处，通用寻物引擎已就绪支撑第 5～6 章。'
      : 'All ' + total + ' hidden objects found! Independent first tries: ' + independentCount + ' / ' + total + '.') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再找一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; results.length = 0; feedbackText = ''; feedbackState = '';
     session = createSession(sceneConfig, 0);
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

   const clueBar = document.createElement('div');
   clueBar.className = 'search-clue-bar';
   if(session.target?.action && session.target?.item){
    const giftImg = document.createElement('img');
    giftImg.className = 'basket-avatar';
    giftImg.src = questData?.items?.[session.target.item]?.art || ('assets/art/' + session.target.item + '.webp');
    giftImg.alt = session.target.item;
    clueBar.append(giftImg);
   }
   const clueCopy = document.createElement('div');
   clueCopy.className = 'search-clue-copy';
   const clueEn = document.createElement('strong');
   clueEn.textContent = formatClueEn(session.target, sceneConfig, questData);
   const clueZh = document.createElement('small');
   clueZh.lang = 'zh-CN';
   clueZh.hidden = !scaffoldOn;
   clueZh.textContent = formatClueZh(session.target, sceneConfig, questData);
   clueCopy.append(clueEn, clueZh);

   const clueBtns = document.createElement('div');
   clueBtns.className = 'search-clue-btns';
   const hearBtn = document.createElement('button');
   hearBtn.type = 'button';
   hearBtn.className = 'proto-hear';
   hearBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Hear</span>';
   hearBtn.onclick = playClue;

   const hintBtn = document.createElement('button');
   hintBtn.type = 'button';
   hintBtn.className = 'proto-chip' + (session.answerShown ? ' is-on' : '');
   hintBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('lamp') : '') + '<span>Clue</span>';
   hintBtn.onclick = () => {
    session = {...session, answerShown: true};
    sfx?.('tap');
    render();
   };
   clueBtns.append(hearBtn, hintBtn);
   clueBar.append(clueCopy, clueBtns);
   stage.append(clueBar);

   // Handmade miniature room or sunny beach SVG + interactive felt spots
   const isBeach = sceneConfig.sceneTheme === 'beach';
   const room = document.createElement('div');
   room.className = 'cottage-room' + (isBeach ? ' beach-scene' : '');
   room.innerHTML = isBeach
    ? '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
       '<defs>' +
        '<linearGradient id="skyB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#98d4e8"/><stop offset="100%" stop-color="#e9f4e2"/></linearGradient>' +
        '<linearGradient id="seaB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3c9cb5"/><stop offset="100%" stop-color="#69bfb8"/></linearGradient>' +
        '<linearGradient id="sandB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f3dca8"/><stop offset="100%" stop-color="#dfb978"/></linearGradient>' +
       '</defs>' +
       '<rect width="800" height="170" fill="url(#skyB)"/>' +
       '<circle cx="690" cy="68" r="36" fill="#ffd86b"/>' +
       '<circle cx="690" cy="68" r="50" fill="#ffe694" opacity="0.35"/>' +
       '<rect y="160" width="800" height="105" fill="url(#seaB)"/>' +
       '<path d="M0 245 Q120 225 250 245 T520 242 T800 248 L800 420 L0 420 Z" fill="url(#sandB)"/>' +
       '<path d="M0 245 Q120 225 250 245 T520 242 T800 248" fill="none" stroke="#fff8e8" stroke-width="6" opacity="0.72"/>' +
       // Beach umbrella
       '<line x1="142" y1="156" x2="152" y2="292" stroke="#8a5c30" stroke-width="6" stroke-linecap="round"/>' +
       '<path d="M72 182 Q142 108 212 182 Z" fill="#e16a54" stroke="#9e4332" stroke-width="3"/>' +
       '<path d="M108 182 Q142 118 176 182 Z" fill="#fff4d8"/>' +
       // Little clouds
       '<ellipse cx="220" cy="66" rx="44" ry="18" fill="#fffaf0" opacity="0.88"/>' +
       '<ellipse cx="470" cy="54" rx="52" ry="20" fill="#fffaf0" opacity="0.82"/>' +
      '</svg>'
    : '<svg class="cottage-bg" viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true">' +
       '<defs>' +
        '<linearGradient id="wallG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5e7ca"/><stop offset="100%" stop-color="#e8d2a9"/></linearGradient>' +
        '<linearGradient id="floorG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c89b67"/><stop offset="100%" stop-color="#9c7042"/></linearGradient>' +
        '<radialGradient id="winGlow" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#fff8d6" stop-opacity="0.9"/><stop offset="100%" stop-color="#6fa2be" stop-opacity="0.25"/></radialGradient>' +
       '</defs>' +
       '<rect width="800" height="295" fill="url(#wallG)"/>' +
       '<rect y="295" width="800" height="125" fill="url(#floorG)"/>' +
       '<line x1="0" y1="295" x2="800" y2="295" stroke="#855a30" stroke-width="4"/>' +
       '<rect x="64" y="54" width="122" height="132" rx="18" fill="#23415a" stroke="#7d5630" stroke-width="8"/>' +
       '<circle cx="112" cy="100" r="24" fill="url(#winGlow)"/>' +
       '<line x1="125" y1="54" x2="125" y2="186" stroke="#7d5630" stroke-width="5"/>' +
       '<line x1="64" y1="120" x2="186" y2="120" stroke="#7d5630" stroke-width="5"/>' +
       '<rect x="330" y="114" width="175" height="16" rx="6" fill="#9a6b3e" stroke="#6d4623" stroke-width="3"/>' +
       '<path d="M352 130v24M482 130v24" stroke="#6d4623" stroke-width="6" stroke-linecap="round"/>' +
       '<rect x="195" y="218" width="170" height="20" rx="7" fill="#a87442" stroke="#6e4621" stroke-width="3.5"/>' +
       '<rect x="212" y="238" width="15" height="106" rx="4" fill="#8d5d31"/>' +
       '<rect x="334" y="238" width="15" height="106" rx="4" fill="#8d5d31"/>' +
       '<ellipse cx="280" cy="342" rx="82" ry="12" fill="rgba(45,26,11,0.22)"/>' +
       '<rect x="468" y="176" width="16" height="164" rx="5" fill="#9a6838" stroke="#6a431f" stroke-width="2.5"/>' +
       '<rect x="472" y="256" width="84" height="16" rx="6" fill="#b37f4a" stroke="#6a431f" stroke-width="2.5"/>' +
       '<rect x="536" y="272" width="14" height="70" rx="4" fill="#8f5f32"/>' +
       '<rect x="618" y="274" width="102" height="72" rx="10" fill="#a97542" stroke="#65401e" stroke-width="3.5"/>' +
       '<line x1="618" y1="296" x2="720" y2="296" stroke="#65401e" stroke-width="3"/>' +
       '<circle cx="669" cy="316" r="6" fill="#e8c373" stroke="#65401e" stroke-width="2"/>' +
      '</svg>';

   for(const p of session.placements){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cottage-spot depth-' + p.depth +
     (session.heldSpotId === p.spotId ? ' is-held' : '') +
     (session.answerShown && p.spotId === session.target.spotId ? ' is-guided' : '');
    btn.dataset.spot = p.spotId;
    btn.style.left = p.x + '%';
    btn.style.top = p.y + '%';
    let badgeText;
    if(p.action){
     const act = actionMeta(p.action);
     const res = questData?.residents?.[p.resident];
     badgeText = act.ing;
     btn.setAttribute('aria-label', (res?.name || p.resident) + ' is ' + act.ing);
    } else {
     const prep = prepositionMeta(p.preposition);
     const lm = sceneConfig.landmarks?.[p.landmark];
     badgeText = prep.en;
     btn.setAttribute('aria-label', p.item + ' ' + prep.en + ' ' + (lm?.name || p.landmark));
    }
    const direct = !p.color || p.art.includes('red-') || p.art.includes('yellow-') || p.art.includes('green-') || p.art.includes('blue-') || /(clock|radio|flower|ball|camera|shell|dog|duck|frog|monkey)\.webp$/.test(p.art);
    btn.innerHTML =
     '<img class="spot-art ' + (direct ? 'direct' : (p.color || '')) + '" src="' + p.art + '" alt="">' +
     '<span class="spot-tag">' + badgeText + '</span>';
    btn.onclick = () => {
     const res = inspectSpot(session, p.spotId);
     session = res.session;
     feedbackText = ''; feedbackState = '';
     sfx?.('load');
     render();
    };
    room.append(btn);
   }
   stage.append(room);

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
   confirmBtn.disabled = !session.heldSpotId;
   confirmBtn.textContent = scaffoldOn ? 'Give to Tangtang · 交给糖糖' : 'Give to Tangtang';
   confirmBtn.onclick = () => {
    const res = submitHeld(session, sceneConfig, questData);
    session = res.session;
    if(res.ok){
     sfx?.('deliver');
     feedbackState = 'ok';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     results.push(session.firstAttempt);
     onRoundDone?.({roundId: session.roundId, evaluation: session.firstAttempt});
     roundIndex++;
     if(roundIndex < total){
      session = createSession(sceneConfig, roundIndex);
     } else {
      onAllDone?.({results});
     }
     render();
    } else {
     sfx?.('mismatch');
     feedbackState = 'retry';
     feedbackText = scaffoldOn ? res.zhFeedback : res.enFeedback;
     render();
    }
   };
   actions.append(confirmBtn);
   stage.append(actions);
  }

  render();
  return stage;
 }

 const api = {
  PREPOSITIONS,
  ACTIONS,
  DEFAULT_PROTOTYPE_SCENE,
  prepositionMeta,
  actionMeta,
  formatClueEn,
  formatClueZh,
  createSession,
  inspectSpot,
  evaluateSearchTrial,
  submitHeld,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.SceneSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
