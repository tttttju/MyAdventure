'use strict';
(function(global){
 const NUMBER_WORDS = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five'};
 const NUMBER_ZH = {1: '一', 2: '两', 3: '三', 4: '四', 5: '五'};
 const QUANTIFIER_BOUNDS = {
  some: {min: 1, max: 2, defaultCount: 2, en: 'some', zh: '一些'},
  'a lot of': {min: 4, max: 5, defaultCount: 4, en: 'a lot of', zh: '很多'},
  'lots of': {min: 4, max: 5, defaultCount: 4, en: 'lots of', zh: '很多'}
 };
 const MEAL_META = {
  breakfast: {en: 'Breakfast', zh: '早餐', prep: 'For breakfast'},
  lunch: {en: 'Lunch', zh: '午餐', prep: 'For lunch'},
  dinner: {en: 'Dinner', zh: '晚餐', prep: 'For dinner'}
 };

 const DEFAULT_PROTOTYPE_ROUNDS = [
  {
   id: 'lunch-1',
   resident: 'monkey',
   shelf: ['apple', 'banana', 'orange', 'pear'],
   order: [{item: 'apple', count: 2}, {item: 'banana', count: 1}],
   voices: ['monkey-two-apple', 'monkey-one-banana']
  },
  {
   id: 'lunch-2',
   resident: 'elephant',
   shelf: ['apple', 'banana', 'orange', 'pear'],
   order: [{item: 'apple', count: 1}, {item: 'banana', count: 2}],
   voices: ['elephant-one-apple', 'elephant-two-banana']
  },
  {
   id: 'lunch-3',
   resident: 'cow',
   shelf: ['apple', 'banana', 'orange', 'pear'],
   order: [{item: 'orange', count: 2}, {item: 'pear', count: 2}],
   voices: ['cow-two-orange', 'cow-two-pear']
  }
 ];

 const SINGLE_ART = {
  apple: 'assets/art/one-apple.webp',
  banana: 'assets/art/one-banana.webp',
  orange: 'assets/art/two-orange.webp',
  pear: 'assets/art/two-pear.webp',
  bread: 'assets/art/one-bread.webp',
  milk: 'assets/art/one-milk.webp',
  cake: 'assets/art/one-cake.webp',
  juice: 'assets/art/one-juice.webp'
 };

 // B06/B07: Natural countable phrasing & visual unit hints aligned to actual felt artwork
 // so children do not overgeneralize "one bread / one milk" across all English contexts.
 const NATURAL_UNITS = {
  bread: {singular: 'loaf of bread', plural: 'loaves of bread', zhUnit: '1个'},
  milk: {singular: 'bottle of milk', plural: 'bottles of milk', zhUnit: '1瓶'},
  juice: {singular: 'cup of juice', plural: 'cups of juice', zhUnit: '1杯'},
  cake: {singular: 'small cake', plural: 'small cakes', zhUnit: '1个'},
  water: {singular: 'glass of water', plural: 'glasses of water', zhUnit: '1杯'},
  lemonade: {singular: 'glass of lemonade', plural: 'glasses of lemonade', zhUnit: '1杯'},
  rice: {singular: 'bowl of rice', plural: 'bowls of rice', zhUnit: '1碗'},
  meat: {singular: 'plate of meat', plural: 'plates of meat', zhUnit: '1盘'},
  chocolate: {singular: 'bar of chocolate', plural: 'bars of chocolate', zhUnit: '1块'},
  'ice-cream': {singular: 'scoop of ice cream', plural: 'scoops of ice cream', zhUnit: '1球'}
 };

 function mealInfo(meal){
  return MEAL_META[String(meal || '').toLowerCase()] || null;
 }

 function quantifierSpec(q){
  return QUANTIFIER_BOUNDS[String(q || '').toLowerCase().trim()] || null;
 }

 function orderCapacity(order, round){
  const list = createOrder(order);
  const needed = list.reduce((sum, e) => sum + (e.max || e.count || 0), 0);
  const explicit = Number(round?.maxSlots) || 0;
  return Math.min(8, Math.max(5, explicit, needed));
 }

 function itemUnitHint(itemId, questData){
  const u = NATURAL_UNITS[itemId];
  if(!u) return null;
  const zhName = questData?.items?.[itemId]?.zhName || itemId;
  return {
   item: itemId,
   singular: u.singular,
   plural: u.plural,
   zhUnit: u.zhUnit,
   zhLabel: u.zhUnit + zhName,
   enLabel: 'a ' + u.singular
  };
 }

 function naturalItemEn(itemId, count, questData, entry){
  if(entry?.quantifier){
   const meta = questData?.items?.[itemId];
   const singular = (meta?.name || itemId || '').toLowerCase();
   const plural = (meta?.plural || singular + 's').toLowerCase();
   const q = quantifierSpec(entry.quantifier);
   const qWord = q ? q.en : entry.quantifier;
   return qWord + ' ' + plural;
  }
  const u = NATURAL_UNITS[itemId];
  if(!u) return itemEn(itemId, count, questData);
  const numWord = NUMBER_WORDS[count] || String(count);
  return numWord + ' ' + (count > 1 ? u.plural : u.singular);
 }

 function formatNaturalOrderEn(order, questData, round){
  const parts = createOrder(order).map(e => naturalItemEn(e.item, e.count, questData, e));
  if(!parts.length) return '';
  const body = parts.length === 1 ? parts[0] : (parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1));
  const meal = mealInfo(round?.meal);
  if(meal) return meal.prep + ', ' + body + ', please.';
  return body[0].toUpperCase() + body.slice(1) + ', please.';
 }

 function createOrder(spec){
  const merged = new Map();
  for(const entry of spec || []){
   const item = String(entry?.item || '').trim();
   if(!item) continue;
   const q = quantifierSpec(entry?.quantifier);
   if(q){
    const min = Math.max(1, Math.floor(Number(entry.min ?? q.min) || q.min));
    const max = Math.max(min, Math.floor(Number(entry.max ?? q.max) || q.max));
    const count = Math.max(min, Math.min(max, Math.floor(Number(entry.count ?? q.defaultCount) || q.defaultCount)));
    merged.set(item, {item, count, quantifier: q.en, min, max});
    continue;
   }
   const count = Math.max(0, Math.floor(Number(entry?.count) || 0));
   if(!count) continue;
   const prev = merged.get(item);
   if(prev && !prev.quantifier){
    prev.count += count;
    prev.min = prev.count;
    prev.max = prev.count;
   } else {
    merged.set(item, {item, count, min: count, max: count});
   }
  }
  return [...merged.values()];
 }

 function addItem(basket, itemId, maxSlots = 5){
  const list = Array.isArray(basket) ? [...basket] : [];
  if(!itemId || list.length >= maxSlots) return list;
  list.push(itemId);
  return list;
 }

 function removeAt(basket, index){
  const list = Array.isArray(basket) ? [...basket] : [];
  if(index < 0 || index >= list.length) return list;
  list.splice(index, 1);
  return list;
 }

 function removeItem(basket, itemId){
  const list = Array.isArray(basket) ? [...basket] : [];
  const idx = list.lastIndexOf(itemId);
  return idx < 0 ? list : removeAt(list, idx);
 }

 function clearBasket(){ return []; }

 function countByItem(basket){
  const counts = {};
  for(const id of basket || []) counts[id] = (counts[id] || 0) + 1;
  return counts;
 }

 function itemEn(itemId, count, questData, entry){
  const meta = questData?.items?.[itemId];
  const singular = (meta?.name || itemId || '').toLowerCase();
  const plural = (meta?.plural || singular + 's').toLowerCase();
  if(entry?.quantifier){
   const q = quantifierSpec(entry.quantifier);
   return (q ? q.en : entry.quantifier) + ' ' + plural;
  }
  const numWord = NUMBER_WORDS[count] || String(count);
  return numWord + ' ' + (count > 1 ? plural : singular);
 }

 function itemZh(itemId, count, questData, entry){
  const meta = questData?.items?.[itemId];
  if(entry?.quantifier){
   const q = quantifierSpec(entry.quantifier);
   const rangeHint = entry.min === entry.max ? (entry.min + '份') : (entry.min + '–' + entry.max + '份');
   return (q ? q.zh : entry.quantifier) + (meta?.zhName || itemId) + '（' + rangeHint + '）';
  }
  const measure = meta?.measure || '个';
  const zhNum = count === 2 ? '两' : (NUMBER_ZH[count] || String(count));
  return zhNum + measure + (meta?.zhName || itemId);
 }

 function formatOrderEn(order, questData){
  const parts = createOrder(order).map(e => itemEn(e.item, e.count, questData, e));
  if(!parts.length) return '';
  if(parts.length === 1) return parts[0][0].toUpperCase() + parts[0].slice(1) + ', please.';
  const joined = parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1);
  return joined[0].toUpperCase() + joined.slice(1) + ', please.';
 }

 function formatOrderZh(order, questData, round){
  const parts = createOrder(order).map(e => itemZh(e.item, e.count, questData, e));
  const meal = mealInfo(round?.meal);
  return (meal ? meal.zh + '：' : '') + parts.join('和');
 }

 function evaluateBasket(basket, order, questData){
  const target = createOrder(order);
  const have = countByItem(basket);
  const targetMap = Object.fromEntries(target.map(e => [e.item, e]));
  const allItems = new Set([...Object.keys(targetMap), ...Object.keys(have)]);
  const missing = [];
  const extra = [];

  for(const item of allItems){
   const spec = targetMap[item];
   const min = spec ? (spec.min ?? spec.count) : 0;
   const max = spec ? (spec.max ?? spec.count) : 0;
   const need = spec ? spec.count : 0;
   const h = have[item] || 0;
   if(h < min) missing.push({item, need: min, have: h, diff: min - h, quantifier: spec?.quantifier || null});
   else if(h > max) extra.push({item, need: max, have: h, diff: h - max, quantifier: spec?.quantifier || null});
  }

  const exact = missing.length === 0 && extra.length === 0;
  let errorKind = 'none';
  if(!exact){
   const missingCompletely = missing.filter(m => m.have === 0);
   const shortQuantity = missing.filter(m => m.have > 0);
   const extraUnrequested = extra.filter(e => e.need === 0);
   const overQuantity = extra.filter(e => e.need > 0);
   if(missingCompletely.length && !shortQuantity.length && !extra.length) errorKind = 'missing_item';
   else if(extraUnrequested.length && !missing.length && !overQuantity.length) errorKind = 'extra_item';
   else if(!missingCompletely.length && !extraUnrequested.length && (shortQuantity.length || overQuantity.length)) errorKind = 'wrong_quantity';
   else if(!missing.length && extra.length) errorKind = 'extra_item';
   else errorKind = 'mixed';
  }

  let zhHint = '刚刚好！野餐篮装得完美无缺！';
  let enHint = 'Perfect basket! Ready to serve!';
  const stepHints = [];

  if(!exact){
   const zhParts = [];
   const enParts = [];
   if(missing.length){
    zhParts.push('还差 ' + missing.map(m => itemZh(m.item, m.diff, questData)).join('、'));
    enParts.push('Need ' + missing.map(m => itemEn(m.item, m.diff, questData)).join(' and '));
   }
   if(extra.length){
    zhParts.push('多放了 ' + extra.map(e => itemZh(e.item, e.diff, questData)).join('、'));
    enParts.push('Too many: ' + extra.map(e => itemEn(e.item, e.diff, questData)).join(' and '));
   }
   zhHint = zhParts.join('，') + '。点篮子里的食物可以拿出来，再听一次试试哦！';
   enHint = enParts.join('. ') + '. Tap any item in the basket to remove it, then listen again!';
   stepHints.push(
    '第 1 步：先确认种类（' + target.map(t => questData?.items?.[t.item]?.zhName || t.item).join('、') + '）',
    '第 2 步：再数清份数（' + target.map(t => itemZh(t.item, t.count, questData)).join(' + ') + '）'
   );
  }

  return {exact, errorKind, missing, extra, zhHint, enHint, stepHints};
 }

 function buildQuantityContrastPractice(itemId, missedCount = 2, questData, options = {}){
  const item = String(itemId || 'apple').toLowerCase();
  const baseCount = Math.max(1, Math.min(3, Math.floor(Number(missedCount) || 2)));
  const altCount = baseCount === 1 ? 2 : (baseCount === 2 ? 1 : 2);
  const counts = options.includeThree ? [1, 2, 3] : [Math.min(baseCount, altCount), Math.max(baseCount, altCount)];
  const targetCount = options.targetCount || baseCount;
  const order = [{item, count: targetCount}];
  const resident = options.resident || 'monkey';
  const countWords = counts.map(c => NUMBER_WORDS[c] || String(c));
  const choices = counts.map(c => ({
   id: (NUMBER_WORDS[c] || String(c)) + '-' + item,
   color: NUMBER_WORDS[c] || String(c),
   item,
   count: c,
   art: artFor(item, questData)
  }));
  return {
   id: 'qty-practice-' + item + '-' + targetCount,
   resident,
   item,
   targetCount,
   contrastCounts: counts,
   order,
   shelf: [item],
   choices,
   practiceScope: [item, ...countWords],
   orderEn: formatOrderEn(order, questData),
   naturalOrderEn: formatNaturalOrderEn(order, questData),
   orderZh: formatOrderZh(order, questData),
   voiceKey: resident + '-' + (NUMBER_WORDS[targetCount] || String(targetCount)) + '-' + item
  };
 }

 function createSubmissionTrial({person, questId, challengeId, trialId, order, meal, basket, firstChoice, destination, questData, audio = {}, help = {}, listenOnly = false, time}){
  const evalRes = evaluateBasket(basket || [], order || [], questData);
  const orderText = formatOrderEn(order || [], questData).replace(/, please\.$/i, '').toLowerCase();
  const wrongDestination = Boolean(destination && person && destination !== person);
  return {
   recordVersion: 2,
   person,
   questId,
   challengeId,
   trialId,
   ...(meal ? {meal} : {}),
   order: createOrder(order || []),
   orderText,
   firstChoice: firstChoice || (basket?.[0] || null),
   basket: [...(basket || [])],
   exact: Boolean(evalRes.exact && !wrongDestination),
   basketExact: Boolean(evalRes.exact),
   destination: destination || person || null,
   wrongDestination,
   missing: evalRes.missing,
   extra: evalRes.extra,
   heard: Boolean(audio.heard),
   playbackFailed: Boolean(audio.playbackFailed),
   audioStatus: audio.status || (audio.heard ? 'completed' : 'idle'),
   audioSource: audio.source || 'none',
   audioPlayId: audio.playId || null,
   repeat: Boolean(help.repeat),
   slowPlay: Boolean(help.slowPlay),
   answerShown: Boolean(help.answerShown),
   textRevealed: Boolean(help.textRevealed),
   listenOnly: Boolean(listenOnly),
   time: time || new Date().toISOString()
  };
 }

 function artFor(itemId, questData){
  return SINGLE_ART[itemId] || questData?.items?.[itemId]?.art || ('assets/art/' + itemId + '.webp');
 }

 let activeMount = null;
 function close(){
  if(!activeMount) return;
  activeMount.remove();
  activeMount = null;
 }

 function mount(container, options){
  close();
  if(!container) return null;
  const {
   questData,
   rounds = DEFAULT_PROTOTYPE_ROUNDS,
   scaffoldOn = true,
   listenOnly = false,
   saySequence,
   sfx,
   onRoundDone,
   onAllDone,
   onExit
  } = options || {};

  let roundIndex = 0;
  let basket = [];
  let completedRounds = 0;
  let revealedItems = new Set();
  let feedbackText = '';
  let feedbackState = '';
  let hintLevel = 0;
  let isListenOnly = Boolean(listenOnly);
  const maxSlots = 5;

  const stage = document.createElement('section');
  stage.className = 'proto-stage basket-stage';
  stage.setAttribute('aria-label', 'Multi-item Picnic Basket');
  container.append(stage);
  activeMount = stage;

  function playRoundVoices(round, rate = 1){
   if(round?.voices?.length && saySequence){
    saySequence(round.voices, rate);
    return;
   }
   if(round?.order && global.GameAudio?.speakPhrase){
    global.GameAudio.speakPhrase(formatOrderEn(round.order, questData), {rate});
   }
  }

  function render(){
   stage.replaceChildren();
   const doneAll = roundIndex >= rounds.length;
   const head = document.createElement('div');
   head.className = 'proto-head';
   const badge = document.createElement('span');
   badge.className = 'proto-pill';
   badge.textContent = 'Ch4.2 Prototype · Multi-Item Basket';
   const progress = document.createElement('span');
   progress.className = 'proto-progress';
   progress.textContent = Math.min(roundIndex + 1, rounds.length) + ' / ' + rounds.length;
   const modeBtn = document.createElement('button');
   modeBtn.type = 'button';
   modeBtn.className = 'proto-chip' + (isListenOnly ? ' is-on' : '');
   modeBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('ear') : '') + '<span>' + (isListenOnly ? 'Audio-only ON' : 'Audio-only') + '</span>';
   modeBtn.setAttribute('aria-pressed', String(isListenOnly));
   modeBtn.onclick = () => { isListenOnly = !isListenOnly; sfx?.('tap'); render(); };
   head.append(badge, progress, modeBtn);
   stage.append(head);

   if(doneAll){
    const finish = document.createElement('div');
    finish.className = 'proto-complete';
    finish.innerHTML =
     '<h3>Picnic Baskets Packed!</h3>' +
     '<p>' + (scaffoldOn ? '3 份多件组合野餐篮全部打包完成！已就绪接入第 4.2 章午餐快递。' : 'All 3 multi-item picnic baskets are ready for the river feast!') + '</p>';
    const actions = document.createElement('div');
    actions.className = 'proto-actions';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'action primary';
    again.textContent = scaffoldOn ? 'Play again · 再玩一轮' : 'Play again';
    again.onclick = () => {
     roundIndex = 0; basket = []; completedRounds = 0; hintLevel = 0; revealedItems.clear(); feedbackText = ''; feedbackState = '';
     render();
     playRoundVoices(rounds[0]);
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

   const round = rounds[roundIndex];
   const resident = questData?.residents?.[round.resident] || {name: round.resident, zhName: round.resident, art: 'assets/art/' + round.resident + '.webp'};
   const orderEn = formatOrderEn(round.order, questData);
   const orderZh = formatOrderZh(round.order, questData);

   const orderCard = document.createElement('div');
   orderCard.className = 'basket-order-card';
   const avatar = document.createElement('img');
   avatar.className = 'basket-avatar';
   avatar.src = resident.art;
   avatar.alt = resident.name;
   const orderText = document.createElement('div');
   orderText.className = 'basket-order-copy';
   const who = document.createElement('span');
   who.className = 'basket-who';
   who.textContent = resident.name + (scaffoldOn ? ' · ' + resident.zhName : '');
   const line = document.createElement('strong');
   line.className = 'basket-line';
   line.textContent = isListenOnly && feedbackState !== 'ok' && hintLevel < 1 ? 'Listen to the order…' : '“' + orderEn + '”';
   const sub = document.createElement('small');
   sub.className = 'basket-zh';
   sub.lang = 'zh-CN';
   sub.hidden = !scaffoldOn;
   if(hintLevel >= 2){
    sub.textContent = '小提示：' + orderZh;
   } else if(hintLevel === 1){
    const keys = createOrder(round.order).map(e => {
     const m = questData?.items?.[e.item];
     return (m?.name || e.item) + ' = ' + (m?.zhName || e.item);
    }).join(' · ');
    sub.textContent = '关键词提示：' + keys + '（再听数量放进篮子）';
   } else {
    sub.textContent = '听一听要哪两样食物与数量，再点货架装进野餐篮。';
   }
   orderText.append(who, line, sub);
   const hearBtns = document.createElement('div');
   hearBtns.className = 'search-clue-btns';
   const hearBtn = document.createElement('button');
   hearBtn.type = 'button';
   hearBtn.className = 'proto-hear';
   hearBtn.setAttribute('aria-label', 'Hear order');
   hearBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('speaker') : '') + '<span>Listen</span>';
   hearBtn.onclick = () => playRoundVoices(round, 1);
   const slowBtn = document.createElement('button');
   slowBtn.type = 'button';
   slowBtn.className = 'proto-chip';
   slowBtn.setAttribute('aria-label', 'Slow');
   slowBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('slow') : '') + '<span>Slow</span>';
   slowBtn.onclick = () => playRoundVoices(round, 0.8);
   const clueBtn = document.createElement('button');
   clueBtn.type = 'button';
   clueBtn.className = 'proto-chip' + (hintLevel > 0 ? ' is-on' : '');
   clueBtn.innerHTML = (typeof global.icon === 'function' ? global.icon('lamp') : '') + '<span>' + (hintLevel === 0 ? 'Clue' : hintLevel === 1 ? 'More' : 'Shown') + '</span>';
   clueBtn.onclick = () => { hintLevel = Math.min(2, hintLevel + 1); sfx?.('tap'); render(); };
   hearBtns.append(hearBtn, slowBtn, clueBtn);
   orderCard.append(avatar, orderText, hearBtns);
   stage.append(orderCard);

   // Woven picnic basket display
   const basketBox = document.createElement('div');
   basketBox.className = 'woven-basket';
   basketBox.setAttribute('aria-label', 'Picnic basket slots');
   const basketLabel = document.createElement('div');
   basketLabel.className = 'basket-meta';
   const basketIcon = typeof global.icon === 'function' ? global.icon('basket') : '';
   basketLabel.innerHTML = '<span class="basket-meta-title">' + basketIcon + 'Basket (' + basket.length + '/' + maxSlots + ')</span>' + (scaffoldOn ? '<small lang="zh-CN">点篮中水果可取出</small>' : '');
   const slots = document.createElement('div');
   slots.className = 'basket-slots';
   for(let i = 0; i < maxSlots; i++){
    const id = basket[i];
    if(id){
     const slotBtn = document.createElement('button');
     slotBtn.type = 'button';
     slotBtn.className = 'basket-slot filled';
     slotBtn.dataset.item = id;
     slotBtn.setAttribute('aria-label', 'Remove ' + id + ' from basket');
     slotBtn.innerHTML = '<img src="' + artFor(id, questData) + '" alt=""><span>' + (questData?.items?.[id]?.name || id) + '</span>';
     slotBtn.onclick = () => {
      basket = removeAt(basket, i);
      feedbackText = ''; feedbackState = '';
      sfx?.('tap');
      render();
     };
     slots.append(slotBtn);
    } else {
     const empty = document.createElement('span');
     empty.className = 'basket-slot empty';
     empty.setAttribute('aria-hidden', 'true');
     slots.append(empty);
    }
   }
   basketBox.append(basketLabel, slots);
   stage.append(basketBox);

   // Shelf of clickable items
   const shelf = document.createElement('div');
   shelf.className = 'basket-shelf';
   for(const itemId of round.shelf){
    const meta = questData?.items?.[itemId] || {name: itemId, zhName: itemId};
    const showText = !isListenOnly || revealedItems.has(itemId) || basket.includes(itemId);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'shelf-item' + (showText ? '' : ' is-masked');
    btn.dataset.shelfItem = itemId;
    btn.disabled = basket.length >= maxSlots;
    btn.setAttribute('aria-label', 'Add ' + meta.name);
    btn.innerHTML =
     '<img src="' + artFor(itemId, questData) + '" alt="">' +
     (showText
      ? '<span class="shelf-name">' + meta.name + (scaffoldOn ? ' <small lang="zh-CN">' + meta.zhName + '</small>' : '') + '</span>'
      : '<span class="shelf-mask" aria-hidden="true">?</span>');
    btn.onclick = () => {
     basket = addItem(basket, itemId, maxSlots);
     revealedItems.add(itemId);
     feedbackText = ''; feedbackState = '';
     sfx?.('load');
     render();
    };
    shelf.append(btn);
   }
   stage.append(shelf);

   if(feedbackText){
    const fb = document.createElement('p');
    fb.className = 'proto-feedback ' + (feedbackState || '');
    fb.setAttribute('role', 'status');
    fb.textContent = feedbackText;
    stage.append(fb);
   }

   const actions = document.createElement('div');
   actions.className = 'proto-actions';
   const packBtn = document.createElement('button');
   packBtn.type = 'button';
   packBtn.className = 'action primary';
   packBtn.disabled = basket.length === 0;
   packBtn.textContent = scaffoldOn ? 'Serve basket · 装好送出' : 'Serve basket';
   packBtn.onclick = () => {
    const res = evaluateBasket(basket, round.order, questData);
    if(res.exact){
     sfx?.('deliver');
     feedbackState = 'ok';
     feedbackText = scaffoldOn ? res.zhHint : res.enHint;
     completedRounds++;
     onRoundDone?.({roundId: round.id, resident: round.resident, order: round.order, result: res});
     roundIndex++;
     basket = [];
     hintLevel = 0;
     revealedItems.clear();
     render();
     if(roundIndex < rounds.length){
      setTimeout(() => { if(activeMount === stage) playRoundVoices(rounds[roundIndex]); }, 350);
     } else {
      onAllDone?.({completedRounds});
     }
    } else {
     sfx?.('mismatch');
     feedbackState = 'retry';
     feedbackText = scaffoldOn ? res.zhHint : res.enHint;
     render();
    }
   };

   const clearBtn = document.createElement('button');
   clearBtn.type = 'button';
   clearBtn.className = 'action';
   clearBtn.disabled = basket.length === 0;
   clearBtn.textContent = scaffoldOn ? 'Clear · 清空篮子' : 'Clear';
   clearBtn.onclick = () => { basket = clearBasket(); feedbackText = ''; feedbackState = ''; sfx?.('tap'); render(); };

   actions.append(packBtn, clearBtn);
   stage.append(actions);
  }

  render();
  playRoundVoices(rounds[0]);
  return stage;
 }

 const api = {
  DEFAULT_PROTOTYPE_ROUNDS,
  QUANTIFIER_BOUNDS,
  MEAL_META,
  mealInfo,
  quantifierSpec,
  orderCapacity,
  createOrder,
  addItem,
  removeAt,
  removeItem,
  clearBasket,
  countByItem,
  formatOrderEn,
  formatNaturalOrderEn,
  itemUnitHint,
  formatOrderZh,
  evaluateBasket,
  buildQuantityContrastPractice,
  createSubmissionTrial,
  mount,
  close
 };

 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.BasketBuilder = api;
})(typeof window !== 'undefined' ? window : globalThis);
