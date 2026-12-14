'use strict';
window.WorldView = (() => {
 function position(el, coords){
  const [x,y] = coords.landscape;
  const [px,py] = coords.portrait;
  for(const [key,value] of Object.entries({x,y,px,py})) el.style.setProperty('--' + key, value + '%');
 }
 function trophyArt(delivery, questData){
  const directId = delivery.color && delivery.item ? delivery.color + '-' + delivery.item : null;
  if(directId && questData){
   for(const q of questData.quests || []){
    const cand = (q.candidates || []).find(c => c.id === directId);
    if(cand?.art) return {src: cand.art, direct: true};
   }
  }
  const base = questData?.items?.[delivery.item]?.art || ('assets/art/' + delivery.item + '.webp');
  return {src: base, direct: delivery.item === 'invitation'};
 }
 function mount(world, residents, questData){
  const anchor = world.querySelector('.place.home');
  const places = [];
  for(const r of Object.values(residents)){
   const button = document.createElement('button');
   button.className = 'place resident-place ' + r.id;
   button.dataset.place = r.id;
   const img = document.createElement('img');
   img.className = 'map-face'; img.src = r.art; img.alt = '';
   button.append(img);
   let shine;
   if(r.light){
    const beacon = document.createElement('b');
    beacon.className = 'beacon'; button.append(beacon);
    shine = document.createElement('span');
    shine.className = 'shine ' + r.id + '-light';
    shine.setAttribute('aria-hidden','true');
    position(shine, r.light); anchor.before(shine);
   }
   const label = document.createElement('span');
   label.className = 'place-name';
   label.textContent = r.place;
   button.append(label);
   const trophies = document.createElement('span');
   trophies.className = 'dock-trophies';
   trophies.setAttribute('aria-hidden', 'true');
   button.append(trophies);
   position(button, r.pin); anchor.after(button);
   places.push({id:r.id, button, shine, trophies, lastKey:''});
  }
  return (state, activeResidents, availableFn) => {
   const deliveries = (state.memories || []).filter(e => e.type === 'delivery');
   const festivalDone = (state.completedQuests || []).includes('voyage-8-festival-finale');
   world.classList.toggle('festival-ready', festivalDone);
   for(const item of places){
    const {id, button, shine, trophies} = item;
    const lit = state.lit.includes(id);
    button.hidden = !state.unlockedResidents.includes(id) && !activeResidents.includes(id);
    button.classList.toggle('active', state.dest === id);
    button.classList.toggle('lit', lit);
    const waiting = ['mail','route'].includes(state.phase) && activeResidents.includes(id) && (!availableFn || availableFn(id));
    button.classList.toggle('waiting', waiting);
    const mine = deliveries.filter(d => d.person === id && d.item !== 'lamp').slice(-3);
    const key = mine.map(d => (d.color || '') + '-' + d.item).join('|');
    if(key !== item.lastKey){
     item.lastKey = key;
     trophies.replaceChildren();
     for(const d of mine){
      const art = trophyArt(d, questData);
      const badge = document.createElement('img');
      badge.className = 'trophy-art ' + (art.direct ? 'direct' : (d.color || ''));
      badge.src = art.src;
      badge.alt = '';
      trophies.append(badge);
     }
    }
    if(shine){
     world.classList.toggle(id + '-lit', lit);
     shine.classList.toggle('lit', lit); shine.hidden = button.hidden;
    }
   }
  };
 }
 function dock(container, goods, select){
  container.replaceChildren();
  for(const good of goods){
   const button = document.createElement('button');
   button.setAttribute('aria-label','Load ' + good.label + ' at the dock');
   button.classList.toggle('revealed', good.revealed);
   button.innerHTML = good.art; button.onclick = () => select(good.id);
   container.append(button);
  }
 }
 return {mount, dock};
})();
