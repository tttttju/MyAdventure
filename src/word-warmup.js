'use strict';
(function(global){
 // Non-blocking 10-second Pre-Voyage Discovery Cards (i + 1 comprehensible input).
 // Surfaces 2-4 focused new words/concepts per quest with felt art or crisp SVG diagrams
 // and instant audio playback without ever blocking gameplay clicks.

 const CONCEPT_ICONS = {
  on: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="21" width="24" height="9" rx="3" fill="currentColor" opacity="0.16"/><rect x="6" y="21" width="24" height="9" rx="3"/><circle cx="18" cy="13" r="5" fill="#c95b42" stroke="#853322"/></svg>',
  under: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="6" y="8" width="24" height="8" rx="3" fill="currentColor" opacity="0.16"/><rect x="6" y="8" width="24" height="8" rx="3"/><path d="M10 16v12M26 16v12"/><circle cx="18" cy="24" r="5" fill="#c95b42" stroke="#853322"/></svg>',
  in: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 14v14a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3V14"/><circle cx="18" cy="21" r="5" fill="#c95b42" stroke="#853322"/><path d="M18 6v7m-3-3 3 3 3-3"/></svg>',
  next_to: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="13" width="13" height="14" rx="3" fill="currentColor" opacity="0.16"/><rect x="5" y="13" width="13" height="14" rx="3"/><circle cx="26" cy="21" r="5" fill="#c95b42" stroke="#853322"/></svg>',
  run: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="21" cy="8" r="3"/><path d="M13 15l5-2 5 4 4-2M18 13l-2 8 6 4 2 5M16 21l-5 5M6 20h5M5 24h4"/></svg>',
  swim: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="23" cy="12" r="3"/><path d="M11 19l6-4 5 3"/><path d="M5 24c3-2 6-2 9 0s6 2 9 0 5-2 8 0"/><path d="M5 29c3-2 6-2 9 0s6 2 9 0 5-2 8 0" opacity="0.6"/></svg>',
  jump: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="8" r="3"/><path d="M11 16l7-3 7 3M18 13v7l-5 5M18 20l5 5"/><path d="M9 30h18" stroke-dasharray="3 3"/></svg>',
  sing: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 25V10l13-3v15"/><circle cx="11" cy="25" r="3.2" fill="currentColor" opacity="0.22"/><circle cx="24" cy="22" r="3.2" fill="currentColor" opacity="0.22"/></svg>',
  paint: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M24 7l5 5-12 12-6 1 1-6L24 7Z"/><path d="M9 28c2 0 3-1 3-3"/></svg>',
  kick: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="14" cy="9" r="3"/><path d="M14 12v8l-5 8M14 20l8 3"/><circle cx="27" cy="24" r="3.8" fill="#e59a4a" stroke="currentColor"/></svg>',
  throw: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="11" r="3"/><path d="M12 14v10l-4 6M12 24l4 6M12 17l7-4"/><path d="M21 11q5-4 9 0" stroke-dasharray="2 2"/><circle cx="29" cy="12" r="3" fill="#c95b42"/></svg>',
  catch: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="22" cy="11" r="3"/><path d="M22 14v10l-4 6M22 24l4 6M22 17l-9-1"/><circle cx="10" cy="14" r="3.2" fill="#e59a4a"/></svg>',
  hit: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><ellipse cx="22" cy="12" rx="6" ry="8" transform="rotate(28 22 12)" fill="currentColor" opacity="0.12"/><path d="M18 19l-8 10"/><circle cx="29" cy="9" r="3" fill="#d9c64a"/></svg>',
  bounce: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="13" r="5" fill="#e07b3c"/><path d="M12 28h12M18 20v6m-3-3 3 3 3-3"/></svg>',
  play: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="11" r="3"/><circle cx="24" cy="11" r="3"/><path d="M12 14v10M24 14v10M12 18h12"/><circle cx="18" cy="25" r="3.2" fill="#e59a4a"/></svg>',
  skateboarding: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 23h22"/><circle cx="12" cy="27" r="2.2"/><circle cx="24" cy="27" r="2.2"/><circle cx="18" cy="9" r="2.8"/><path d="M18 12v7l-4 4M18 19l4 4"/></svg>',
  fishing: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 26L22 9q4 4 4 12"/><path d="M5 29c4-2 8-2 12 0s8 2 14 0"/><ellipse cx="26" cy="24" rx="4" ry="2.2" fill="#5aa8c4"/></svg>',
  clap: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 25l5-10 4 4-4 9M25 25l-5-10-4 4 4 9"/><path d="M18 6v4M11 9l2 3M25 9l-2 3"/></svg>',
  wave: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="17" cy="10" r="3"/><path d="M17 13v11l-4 6M17 24l4 6M17 16l8-6"/><path d="M27 8q3 2 2 5"/></svg>',
  hold: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="10" r="3"/><rect x="13" y="16" width="10" height="9" rx="2.5" fill="#e8b85c" opacity="0.5"/><path d="M10 18l3 2M26 18l-3 2M15 25v5M21 25v5"/></svg>',
  sit: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="15" cy="10" r="3"/><path d="M15 13v8h9v8M11 21h10M11 21v8"/></svg>',
  stand: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="9" r="3"/><path d="M18 12v11M12 16h12M18 23l-3 7M18 23l3 7"/></svg>',
  walk: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="9" r="3"/><path d="M18 12v10l-4 8M18 22l5 8M13 17l5-2 5 3"/></svg>',
  morning: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 25h26"/><path d="M10 25a8 8 0 0 1 16 0" fill="#f3c15b" stroke="#b57a1c"/><path d="M18 9v4M9 14l3 2M27 14l-3 2"/></svg>',
  afternoon: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="18" r="6" fill="#f3c15b" stroke="#b57a1c"/><path d="M18 6v4M18 26v4M6 18h4M26 18h4M9.5 9.5l2.8 2.8M23.7 23.7l2.8 2.8M26.5 9.5l-2.8 2.8M12.3 23.7l-2.8 2.8"/></svg>',
  evening: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M24 22a9 9 0 1 1-10-12 7 7 0 0 0 10 12Z" fill="#e8c86c" stroke="#8a6220"/><circle cx="26" cy="11" r="1.5" fill="currentColor"/><circle cx="29" cy="16" r="1.2" fill="currentColor"/></svg>',
  shop: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15l3-7h18l3 7H6Z" fill="#c95b42" opacity="0.25"/><path d="M6 15l3-7h18l3 7H6Z"/><path d="M8 15v13h20V15"/><rect x="14" y="20" width="8" height="8"/></svg>',
  three_eyes: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="10" cy="18" r="4" fill="#fff"/><circle cx="10" cy="18" r="1.8" fill="currentColor"/><circle cx="18" cy="14" r="4" fill="#fff"/><circle cx="18" cy="14" r="1.8" fill="currentColor"/><circle cx="26" cy="18" r="4" fill="#fff"/><circle cx="26" cy="18" r="1.8" fill="currentColor"/></svg>',
  big_ears: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="8" cy="18" rx="4.5" ry="9" fill="#e5b378" opacity="0.45"/><ellipse cx="28" cy="18" rx="4.5" ry="9" fill="#e5b378" opacity="0.45"/><circle cx="18" cy="18" r="7"/></svg>',
  long_hair: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="14" r="6"/><path d="M12 13c-3 4-4 11-2 17M24 13c3 4 4 11 2 17M15 8c2-2 4-2 6 0"/></svg>',
  big_nose: '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13" cy="13" r="1.8" fill="currentColor"/><circle cx="23" cy="13" r="1.8" fill="currentColor"/><ellipse cx="18" cy="21" rx="5.5" ry="6.5" fill="#d97b62" opacity="0.4"/><ellipse cx="18" cy="21" rx="5.5" ry="6.5"/></svg>'
 };

 function conceptIcon(id){
  return CONCEPT_ICONS[id] || CONCEPT_ICONS.on;
 }

 function cardsForQuest(quest, questData){
  if(!quest || !questData) return [];
  const cards = [];
  const seen = new Set();
  const add = card => {
   if(!card || !card.id || seen.has(card.id) || cards.length >= 4) return;
   seen.add(card.id);
   cards.push(card);
  };

  if(quest.mode === 'preposition_search'){
   if(quest.clueKind === 'action'){
    const seenAct = new Set();
    for(const r of quest.rounds || []){
     for(const p of r.placements || []){
      if(p.action && !seenAct.has(p.action)){
       seenAct.add(p.action);
       const meta = global.SceneSearch?.actionMeta?.(p.action) || {ing: p.action, zh: p.action};
       add({id: p.action, word: meta.ing, zh: meta.zh, svg: conceptIcon(p.action), speak: meta.ing});
      }
     }
    }
    if(!cards.length){
     add({id: 'run', word: 'running', zh: '正在跑步', svg: conceptIcon('run'), speak: 'running'});
     add({id: 'swim', word: 'swimming', zh: '正在游泳', svg: conceptIcon('swim'), speak: 'swimming'});
     add({id: 'jump', word: 'jumping', zh: '正在跳高', svg: conceptIcon('jump'), speak: 'jumping'});
     add({id: 'sing', word: 'singing', zh: '正在唱歌', svg: conceptIcon('sing'), speak: 'singing'});
    }
    return cards;
   }
   if(quest.clueKind === 'place_time'){
    add({id: 'morning', word: 'morning', zh: '清晨', svg: conceptIcon('morning'), speak: 'in the morning'});
    add({id: 'afternoon', word: 'afternoon', zh: '下午', svg: conceptIcon('afternoon'), speak: 'in the afternoon'});
    add({id: 'evening', word: 'evening', zh: '傍晚', svg: conceptIcon('evening'), speak: 'in the evening'});
    add({id: 'shop', word: 'shop', zh: '小店', svg: conceptIcon('shop'), speak: 'the shop'});
    return cards;
   }
   if(quest.clueKind === 'item_state'){
    const seenSt = new Set();
    const stateMeta = {
     clean: {zh: '干净的', glyph: '✦'},
     dirty: {zh: '脏脏的', glyph: '☁'},
     open: {zh: '打开的', glyph: '▯'},
     closed: {zh: '关着的', glyph: '▮'},
     new: {zh: '崭新的', glyph: '★'},
     old: {zh: '旧旧的', glyph: '◌'},
     sleeping: {zh: '睡着的', glyph: '☾'},
     awake: {zh: '醒着的', glyph: '☀'}
    };
    for(const r of quest.rounds || []){
     for(const p of r.placements || []){
      if(p.itemState && !seenSt.has(p.itemState)){
       seenSt.add(p.itemState);
       const meta = stateMeta[p.itemState] || {zh: '', glyph: '✦'};
       add({
        id: 'st-' + p.itemState,
        word: p.itemState,
        zh: meta.zh,
        svg: '<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="15" fill="#fff4d6" stroke="#c89a4c" stroke-width="2"/><text x="18" y="23" text-anchor="middle" font-size="16" fill="#23574a">' + meta.glyph + '</text></svg>',
        speak: p.itemState
       });
      }
     }
    }
    return cards;
   }
   if(quest.clueKind === 'guest'){
    add({id: 'monster', word: 'monster', zh: '小怪兽', art: 'assets/art/monster.webp', direct: true, speak: 'monster'});
    add({id: 'alien', word: 'alien', zh: '小外星人', art: 'assets/art/alien.webp', direct: true, speak: 'alien'});
    add({id: 'three_eyes', word: 'three eyes', zh: '三只眼睛', svg: conceptIcon('three_eyes'), speak: 'three eyes'});
    add({id: 'big_ears', word: 'big ears', zh: '大耳朵', svg: conceptIcon('big_ears'), speak: 'big ears'});
    return cards;
   }
   // Default cottage prepositions
   add({id: 'on', word: 'on', zh: '在……上面', svg: conceptIcon('on'), speak: 'on the table'});
   add({id: 'under', word: 'under', zh: '在……下面', svg: conceptIcon('under'), speak: 'under the table'});
   add({id: 'in', word: 'in', zh: '在……里面', svg: conceptIcon('in'), speak: 'in the box'});
   add({id: 'next_to', word: 'next to', zh: '在……旁边', svg: conceptIcon('next_to'), speak: 'next to the box'});
   return cards;
  }

  if(quest.mode === 'multi_basket'){
   const shelf = [];
   const seenIds = new Set();
   for(const r of quest.rounds || []){
    for(const item of r.order || []){
     if(item?.item && !seenIds.has(item.item)){ seenIds.add(item.item); shelf.push(item.item); }
    }
   }
   const preferred = ['bread', 'milk', 'cake', 'juice', 'apple', 'banana'];
   const ordered = [
    ...preferred.filter(id => seenIds.has(id)),
    ...shelf.filter(id => !preferred.includes(id))
   ];
   for(const id of ordered){
    const meta = questData.items?.[id];
    if(!meta) continue;
    add({id, word: meta.name || id, zh: meta.zhName || '', art: meta.art || ('assets/art/one-' + id + '.webp'), direct: true, speak: meta.name || id});
   }
   return cards;
  }

  if(quest.mode === 'combo_delivery'){
   const items = quest.targetItems || [...new Set((quest.candidates || []).map(c => c.item))];
   for(const itemId of items){
    const meta = questData.items?.[itemId];
    const cand = (quest.candidates || []).find(c => c.item === itemId);
    if(!meta) continue;
    add({
     id: 'item-' + itemId,
     word: meta.name || itemId,
     zh: meta.zhName || '',
     art: cand?.art || meta.art,
     direct: true,
     speak: meta.name || itemId
    });
   }
   for(const colorId of quest.colors || []){
    const col = questData.colors?.[colorId];
    const cand = (quest.candidates || []).find(c => c.color === colorId);
    if(!col) continue;
    add({
     id: 'mod-' + colorId,
     word: col.name || colorId,
     zh: col.zhName || '',
     art: cand?.art,
     pigment: !col.dimension && !col.quantity ? col.pigment : null,
     direct: true,
     speak: col.name || colorId
    });
   }
   return cards;
  }

  if(quest.mode === 'all_residents' || quest.mode === 'review_single'){
   const itemMeta = questData.items?.[quest.item];
   for(const colorId of quest.colors || []){
    const col = questData.colors?.[colorId];
    if(!col) continue;
    add({
     id: 'c-' + colorId,
     word: (col.name || colorId) + ' ' + (itemMeta?.name || quest.item || ''),
     zh: (col.zhName || '') + (itemMeta?.zhName || ''),
     art: itemMeta?.art || 'assets/art/lamp.webp',
     tint: colorId,
     direct: false,
     speak: (col.name || colorId) + ' ' + (itemMeta?.name || quest.item || '')
    });
   }
   return cards;
  }

  return cards;
 }

 const heardSetByQuest = new Map();
 const collapsedByQuest = new Map();

 function renderBar(container, options){
  if(!container) return null;
  const {quest, questData, scaffoldOn = true, defaultCollapsed = false, testFirst = false, testCompleted = false, onCardHeard, sfx, audio = global.GameAudio} = options || {};
  // C05: In test-before-warmup review mode, defer warmup cards until after the test attempt completes!
  if(testFirst && !testCompleted) return null;
  const cards = cardsForQuest(quest, questData);
  if(!cards.length) return null;

  const qKey = quest.id || 'default';
  if(!heardSetByQuest.has(qKey)) heardSetByQuest.set(qKey, new Set());
  if(!collapsedByQuest.has(qKey)) collapsedByQuest.set(qKey, Boolean(defaultCollapsed));
  const heard = heardSetByQuest.get(qKey);
  let playingId = null;
  let silentNotice = '';

  const bar = document.createElement('section');
  bar.className = 'warmup-bar';
  bar.setAttribute('aria-label', 'New words warm-up');

  function paint(){
   bar.replaceChildren();
   const collapsed = Boolean(collapsedByQuest.get(qKey));
   bar.classList.toggle('is-collapsed', collapsed);

   const head = document.createElement('div');
   head.className = 'warmup-head';
   const title = document.createElement('span');
   title.className = 'warmup-title';
   title.innerHTML = '<strong>✦ Word Warm-up</strong>' +
    (scaffoldOn ? '<small lang="zh-CN">本趟新词热身 · 点一下听发音（' + heard.size + '/' + cards.length + '）</small>' : '<small>(' + heard.size + '/' + cards.length + ')</small>') +
    (silentNotice ? '<small class="warmup-notice" role="status" lang="zh-CN">' + silentNotice + '</small>' : '');
   const toggle = document.createElement('button');
   toggle.type = 'button';
   toggle.className = 'warmup-toggle';
   toggle.textContent = collapsed ? (scaffoldOn ? '展开新词卡' : 'Show') : (scaffoldOn ? '收起' : 'Hide');
   toggle.setAttribute('aria-expanded', String(!collapsed));
   toggle.onclick = () => {
    collapsedByQuest.set(qKey, !collapsed);
    sfx?.('tap');
    paint();
   };
   head.append(title, toggle);
   bar.append(head);

   if(collapsed) return;
   const row = document.createElement('div');
   row.className = 'warmup-cards';
   for(const card of cards){
    const isPlaying = playingId === card.id;
    const isHeard = heard.has(card.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'warmup-card' + (isPlaying ? ' is-playing' : '') + (isHeard ? ' is-heard' : '');
    btn.dataset.warmupId = card.id;
    btn.dataset.warmupState = isPlaying ? 'playing' : isHeard ? 'heard' : 'idle';
    btn.setAttribute('aria-label', 'Hear ' + card.word);
    const visual = card.svg
     ? '<span class="warmup-svg" aria-hidden="true">' + card.svg + '</span>'
     : card.art
      ? '<img class="warmup-art ' + (card.direct ? 'direct' : (card.tint || '')) + '" src="' + card.art + '" alt="">'
      : '<span class="warmup-svg" aria-hidden="true">✦</span>';
    const swatch = card.pigment ? '<span class="warmup-swatch" style="background:' + card.pigment + '" aria-hidden="true"></span>' : '';
    const badge = isPlaying
     ? '<span class="warmup-check is-playing" aria-hidden="true">♪</span>'
     : isHeard
      ? '<span class="warmup-check" aria-hidden="true">✓</span>'
      : '';
    btn.innerHTML =
     swatch + badge + visual +
     '<span class="warmup-copy"><strong>' + card.word + '</strong>' +
     (scaffoldOn && card.zh ? '<small lang="zh-CN">' + card.zh + '</small>' : '') +
     '</span>';
    btn.onclick = () => {
     sfx?.('tap');
     playingId = card.id;
     silentNotice = '';
     paint();
     const speaker = audio || global.GameAudio;
     if(!speaker?.speakPhrase){
      playingId = null;
      silentNotice = scaffoldOn ? '当前设备暂无语音，可看图文认读' : 'No speech engine available';
      paint();
      return;
     }
     let settledSync = false;
     speaker.speakPhrase(card.speak || card.word, {
      rate: 0.88,
      role: 'warmup',
      onResult: receipt => {
       settledSync = true;
       if(playingId === card.id) playingId = null;
       if(receipt?.status === 'completed'){
        heard.add(card.id);
        silentNotice = '';
        onCardHeard?.(card, receipt);
       } else if(receipt?.status === 'no_engine'){
        silentNotice = scaffoldOn ? '当前设备暂无语音，可看图文认读' : 'No speech engine available';
       } else if(receipt?.status === 'error' || receipt?.status === 'timeout'){
        silentNotice = scaffoldOn ? '刚才未能播音，可再点一次重试' : 'Playback failed — tap to retry';
       }
       paint();
      }
     });
     if(settledSync) return;
    };
    row.append(btn);
   }
   bar.append(row);
  }

  paint();
  container.append(bar);
  return bar;
 }

 const api = {conceptIcon, cardsForQuest, renderBar};
 if(typeof module !== 'undefined' && module.exports) module.exports = api;
 global.WordWarmup = api;
})(typeof window !== 'undefined' ? window : globalThis);
