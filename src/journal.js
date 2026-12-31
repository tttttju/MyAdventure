'use strict';
window.JournalView = (() => {
 function itemArtPath(item, color, questData){
  const directKey = color && item ? color + '-' + item : null;
  for(const q of questData.quests || []){
   const cand = (q.candidates || []).find(c => c.id === directKey);
   if(cand?.art) return {src: cand.art, direct: true};
  }
  const base = questData.items?.[item]?.art || ('assets/art/' + item + '.webp');
  return {src: base, direct: item === 'invitation' || /\/(one|two|three|food|home|zoo|school|sport|transit|fam|grey|red|green|blue|yellow)-/.test(base) || /\/(clock|radio|flower|ball|camera|shell|monster|alien)\.webp$/.test(base)};
 }

 function voiceForDelivery(r, questData){
  const q = questData.quests.find(item => item.id === r.questId);
  if(q?.mode === 'fixed_parcel' && q.voices?.thanks) return q.voices.thanks;
  if(q?.voices?.thanks?.[r.person]) return q.voices.thanks[r.person];
  return r.person + '-thanks';
 }

 function render(ctx){
  const {state, questData, show, say, sfx, residentName, itemName, itemReply, colorPigment} = ctx;
  const replies = (state.memories || []).filter(e => e.type === 'delivery');
  const stamps = [];
  for(const q of questData.quests){
   if(q.stamp && state.completedQuests.includes(q.id)) stamps.push({icon:'★', label:q.stamp, voice:q.voices.complete});
  }
  if(state.stamp) stamps.push({icon: '✦', label: 'Moon Bridge', voice: 'guide-under'});
  if(state.strapSeen) stamps.push({icon: '☾', label: 'Reed Strap', voice: 'reed-peek'});
  if(state.invitationOpened) stamps.push({icon: '✦', label: 'Bird’s Birthday Card', voice: 'bird-letter'});

  show('Stamp Album · 邮差手帐', '');
  const body = ctx.dialogBody;
  body.classList.add('journal-body');

  let activeTab = 'letters';
  const tabs = document.createElement('div');
  tabs.className = 'journal-tabs';
  tabs.setAttribute('role', 'tablist');
  const pane = document.createElement('div');
  pane.className = 'journal-pane';

  function renderLetters(){
   pane.replaceChildren();
   const summary = document.createElement('div');
   summary.className = 'journal-summary';
   summary.innerHTML =
    '<span class="js-metric"><b>' + replies.length + '</b> ' + (replies.length === 1 ? 'postcard' : 'postcards') + '</span>' +
    '<span class="js-divider" aria-hidden="true">·</span>' +
    '<span class="js-metric"><b>' + (replies.length + stamps.length) + '</b> wax stamps</span>';
   pane.append(summary);

   if(!replies.length && !stamps.length){
    const empty = document.createElement('div');
    empty.className = 'journal-empty';
    empty.innerHTML =
     '<div class="empty-envelope" aria-hidden="true">' +
      '<svg viewBox="0 0 120 82" fill="none">' +
       '<rect x="6" y="10" width="108" height="64" rx="7" fill="#fffaf0" stroke="#c3a46e" stroke-width="2"/>' +
       '<path d="M10 14 L60 48 L110 14" stroke="#c3a46e" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
       '<circle cx="60" cy="46" r="11" fill="#9a4530"/>' +
       '<text x="60" y="51" text-anchor="middle" fill="#ffe7a8" font-size="13" font-family="Georgia,serif">☾</text>' +
      '</svg>' +
     '</div>' +
     '<p class="empty-title">Your first postcard &amp; wax stamp will glow here</p>' +
     '<p class="empty-zh" lang="zh-CN">每送出一份包裹，朋友的回信与邮戳就会收藏进这本手帐里。</p>';
    pane.append(empty);
    return;
   }

   if(stamps.length){
    const strip = document.createElement('div');
    strip.className = 'stamp-strip';
    for(const s of stamps){
     const btn = document.createElement('button');
     btn.type = 'button';
     btn.className = 'stamp-badge';
     btn.innerHTML = '<span class="stamp-glyph" aria-hidden="true">' + s.icon + '</span><span>' + s.label + '</span>';
     btn.onclick = () => { sfx?.('stamp'); if(s.voice) say(s.voice); };
     strip.append(btn);
    }
    pane.append(strip);
   }

   const grid = document.createElement('div');
   grid.className = 'postcard-list';
   for(const r of [...replies].reverse()){
    const q = questData.quests.find(item => item.id === r.questId);
    const text = (q?.mode === 'multi_basket' || q?.mode === 'preposition_search') && r.orderText
     ? (q.mode === 'preposition_search' ? 'You found my ' + r.orderText + '!' : 'Thank you for my ' + r.orderText + '!')
     : q?.mode === 'combo_delivery' || q?.mode === 'adaptive_mix'
      ? 'Thank you for my ' + (ctx.cargoName ? ctx.cargoName(questData, r.color, r.item) : r.color + ' ' + itemName(r.item)) + '!'
      : itemReply(r.item);
    const art = itemArtPath(r.item, r.color, questData);
    const residentArt = questData.residents?.[r.person]?.art || ('assets/art/' + r.person + '.webp');
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'postcard';
    card.setAttribute('aria-label', 'Hear ' + residentName(r.person) + '’s reply');
    const edgeColor = r.color && r.color !== 'white' && colorPigment ? colorPigment(r.color) : '';
    const stampStyle = edgeColor ? ' style="--stamp-edge:' + edgeColor + '"' : '';
    card.innerHTML =
     '<span class="postcard-portrait"><img class="postcard-face" src="' + residentArt + '" alt=""></span>' +
     '<div class="postcard-copy"><strong>' + residentName(r.person) + '</strong><span>' + text + '</span></div>' +
     '<span class="postcard-stamp"' + stampStyle + '><img class="cargo-art ' + (art.direct ? 'direct' : (r.color || '')) + '" src="' + art.src + '" alt=""></span>';
    card.onclick = () => {
     sfx?.('tap');
     say(voiceForDelivery(r, questData));
    };
    grid.append(card);
   }
   pane.append(grid);
  }

  function paintTabs(){
   tabs.replaceChildren();
   const defs = [
    {id: 'letters', label: 'Letters & Stamps · 信件与邮票'},
    ...(window.WordbookView && ctx.startersVocab && ctx.assessment ? [{id: 'words', label: 'Sticker Word Book · 有声词典'}] : [])
   ];
   for(const def of defs){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'journal-tab' + (activeTab === def.id ? ' active' : '');
    btn.dataset.tab = def.id;
    btn.setAttribute('aria-selected', String(activeTab === def.id));
    btn.textContent = def.label;
    btn.onclick = () => {
     if(activeTab === def.id) return;
     sfx?.('tap');
     activeTab = def.id;
     paintTabs();
    };
    tabs.append(btn);
   }
   if(activeTab === 'words' && window.WordbookView){
    WordbookView.renderInto(pane, ctx);
   } else {
    renderLetters();
   }
  }

  body.append(tabs, pane);
  paintTabs();
 }

 return {render};
})();
