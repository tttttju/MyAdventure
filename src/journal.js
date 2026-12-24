'use strict';
window.JournalView = (() => {
 function itemArtPath(item, color, questData){
  const directKey = color && item ? color + '-' + item : null;
  for(const q of questData.quests || []){
   const cand = (q.candidates || []).find(c => c.id === directKey);
   if(cand?.art) return {src: cand.art, direct: true};
  }
  const base = questData.items?.[item]?.art || ('assets/art/' + item + '.webp');
  return {src: base, direct: item === 'invitation'};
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
  if(state.strapSeen) stamps.push({icon: '🌙', label: 'Reed Strap', voice: 'reed-peek'});
  if(state.invitationOpened) stamps.push({icon: '🎂', label: 'Bird’s Birthday Card', voice: 'bird-letter'});

  show('Stamp Album & Letters', '');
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
   summary.innerHTML = '<span>✉ ' + replies.length + ' ' + (replies.length === 1 ? 'letter' : 'letters') + '</span>' +
    '<span>✦ ' + (replies.length + stamps.length) + ' stamps</span>';
   pane.append(summary);

   if(!replies.length && !stamps.length){
    const empty = document.createElement('div');
    empty.className = 'journal-empty';
    empty.innerHTML = '<div class="stamp-ghost">✉</div><div class="stamp-ghost">✦</div><div class="stamp-ghost">🌙</div>' +
     '<p>Your first postcard &amp; stamp will glow here!</p>';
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
    const text = q?.mode === 'combo_delivery'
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
     '<img class="postcard-face" src="' + residentArt + '" alt="">' +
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
    {id: 'letters', label: '✉ Letters · 信件与邮票'},
    ...(window.WordbookView && ctx.startersVocab && ctx.assessment ? [{id: 'words', label: '★ Word Book · 有声词典'}] : [])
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
