'use strict';
window.WorldView = (() => {
 // Positions use the two map illustrations, scaled with the same stretch as .scene-art.
 const nightMaps = {
  landscape: {
   size: [800, 400], post: [162, 242],
   duck: {windows: [[355,146,4,7],[370,146,6,8],[412,141,7,8],[438,146,4,8]], shore: [403,187], water: [395,229,48]},
   bear: {windows: [[684,81,4,7],[670,102,2,7],[684,124,4,7]], shore: [680,157], water: [673,217,29]}
  },
  portrait: {
   size: [400, 600], post: [86,382],
   duck: {windows: [[134,198,5,8],[168,198,5,6],[194,197,4,8]], shore: [166,237], water: [166,286,40]},
   bear: {windows: [[351,133,15,9],[358,172,4,7],[358,199,4,7]], shore: [330,250], water: [287,337,29]}
  }
 };

 function paintNight(canvas, portrait, lit){
  const map = portrait ? nightMaps.portrait : nightMaps.landscape;
  const [width,height] = map.size;
  canvas.width = width * 3;
  canvas.height = height * 3;
  const ctx = canvas.getContext('2d');
  ctx.scale(3,3);
  function glow(x,y,w,h,color){
   ctx.save();
   ctx.translate(x,y);
   ctx.scale(w,h);
   const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
   gradient.addColorStop(0,color);
   gradient.addColorStop(1,'transparent');
   ctx.fillStyle = gradient;
   ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  }
  ctx.fillStyle = '#10204d99';
  ctx.fillRect(0,0,width,height);
  glow(...map.post,29,33,'#ffb438ba');
  glow(...map.post,7,11,'#fff6ac');
  for(const id of ['duck','bear']){
   const on = lit.includes(id);
   const {windows,shore,water} = map[id];
   for(const [x,y,w,h] of windows){
    glow(x,y,w*4,h*3,on ? '#ffab23cc' : '#122138bb');
    ctx.fillStyle = on ? '#fff2a5' : '#182943';
    ctx.beginPath();
    ctx.roundRect(x-w,y-h,w*2,h*2,[w,w,1,1]);
    ctx.fill();
    ctx.fillStyle = on ? '#ae5a1a' : '#101c30';
    ctx.fillRect(x-.6,y-h,1.2,h*2);
    ctx.fillRect(x-w,y,w*2,1);
   }
   if(!on) continue;
   glow(...shore,55,19,'#ffb64866');
   const [x,y,r] = water;
   glow(x,y,r,40,'#ffa12f73');
   for(let i=0;i<26;i++){
    const spread = Math.sin(i*7)*r*.45;
    ctx.fillStyle = i%3 ? '#ffba4f80' : '#fff4b8cc';
    ctx.fillRect(x+spread-5,y-24+i*2,8+6*Math.cos(i*3),1);
   }
  }
 }

 function mountNight(world){
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  world.querySelector('.scene-art').append(canvas);
  const portrait = window.matchMedia('(orientation: portrait)');
  let lastFrame;
  let lights;
  function draw(){
   if(canvas.hidden) return;
   const frame = portrait.matches + ':' + lights.join(',');
   if(frame === lastFrame) return;
   paintNight(canvas, portrait.matches, lights);
   lastFrame = frame;
  }
  portrait.addEventListener('change', draw);
  return (night, lit) => {
   canvas.hidden = !night;
   lights = lit;
   draw();
  };
 }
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
 function mountAtmosphere(world){
  const layer = document.createElement('div');
  layer.className = 'atmosphere-layer';
  layer.setAttribute('aria-hidden', 'true');
  // Soft drifting twilight fireflies
  const specks = [[16,24,0],[34,18,1.2],[55,28,2.4],[72,20,.7],[86,32,1.9],[44,44,3.1]];
  for(const [x,y,delay] of specks){
   const dot = document.createElement('span');
   dot.className = 'firefly';
   dot.style.left = x + '%';
   dot.style.top = y + '%';
   dot.style.animationDelay = delay + 's';
   layer.append(dot);
  }
  // Handmade felt bunting garland for Ch2 festival progress
  const garland = document.createElement('div');
  garland.className = 'festival-garland';
  garland.hidden = true;
  garland.innerHTML =
   '<svg viewBox="0 0 800 90" preserveAspectRatio="none">' +
    '<path d="M 30 10 Q 400 78 770 12" fill="none" stroke="#8a6238" stroke-width="2.5"/>' +
    '<polygon points="110,27 132,33 116,52" fill="#e87461"/>' +
    '<polygon points="195,43 218,47 202,67" fill="#f3c15b"/>' +
    '<polygon points="285,53 308,55 294,76" fill="#5fb49c"/>' +
    '<polygon points="385,56 410,56 398,79" fill="#d97aa6"/>' +
    '<polygon points="485,53 508,51 499,73" fill="#6aa8d6"/>' +
    '<polygon points="575,44 598,39 592,62" fill="#f3c15b"/>' +
    '<polygon points="665,29 687,23 684,46" fill="#e87461"/>' +
    '<circle cx="158" cy="39" r="5" fill="#ffe799"/>' +
    '<circle cx="348" cy="56" r="5.5" fill="#ffe799"/>' +
    '<circle cx="538" cy="49" r="5" fill="#ffe799"/>' +
    '<circle cx="718" cy="21" r="4.5" fill="#ffe799"/>' +
   '</svg>';
  layer.append(garland);
  world.querySelector('.scene-art').after(layer);
  return {
   setGarland(show){ garland.hidden = !show; }
  };
 }

 function mount(world, residents, questData){
  const anchor = world.querySelector('.place.home');
  const places = [];
  const syncNight = mountNight(world);
  const atmosphere = mountAtmosphere(world);
  for(const r of Object.values(residents)){
   const button = document.createElement('button');
   button.className = 'place resident-place ' + r.id;
   button.dataset.place = r.id;
   if(r.region) button.setAttribute("aria-label", r.name + " Dock");
   const img = document.createElement('img');
   img.className = 'map-face'; img.src = r.art; img.alt = '';
   button.append(img);
   if(r.light){
    const beacon = document.createElement('b');
    beacon.className = 'beacon';
    button.append(beacon);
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
   places.push({id:r.id, button, trophies, lastKey:''});
  }
  return (state, activeResidents, availableFn) => {
   syncNight(Boolean(GameState.activeQuest(state, questData).lightsHouses), state.lit);
   const deliveries = (state.memories || []).filter(e => e.type === 'delivery');
   const festivalQuests = new Set(['voyage-5-jackets','voyage-6-costumes','voyage-7-dance-shoes','voyage-8-festival-finale']);
   const festivalDone = (state.completedQuests || []).includes('voyage-8-festival-finale');
   const hasFestivalDelivery = deliveries.some(d => festivalQuests.has(d.questId));
   const region = GameState.activeQuest(state, questData).region;
   world.classList.toggle('festival-ready', festivalDone && !region);
   atmosphere.setGarland(!region && (festivalDone || hasFestivalDelivery));
   for(const item of places){
    const {id, button, trophies} = item;
    const lit = state.lit.includes(id);
    button.hidden = region !== residents[id].region ||
     (!activeResidents.includes(id) && (Boolean(region) || !state.unlockedResidents.includes(id)));
    button.classList.toggle('active', state.dest === id);
    button.classList.toggle('lit', lit);
    const waiting = ['mail','route'].includes(state.phase) && activeResidents.includes(id) && (!availableFn || availableFn(id));
    button.classList.toggle('waiting', waiting);
    const mine = deliveries.filter(d => d.person === id && d.item !== 'lamp').slice(-3);
    button.classList.toggle('has-delivery', mine.length > 0);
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
 function sailVessel(vessel, toX, toY){
  if(!vessel) return;
  const fromX = parseFloat(vessel.dataset.vx);
  const fromY = parseFloat(vessel.dataset.vy);
  vessel.dataset.vx = String(toX);
  vessel.dataset.vy = String(toY);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const moved = Number.isFinite(fromX) && Number.isFinite(fromY) && (Math.abs(fromX - toX) > 1 || Math.abs(fromY - toY) > 1);
  vessel.style.left = toX + '%';
  vessel.style.top = toY + '%';
  if(!moved || reduced) return;
  // Pull control point toward river channel centerline so the boat follows the water arc.
  const midX = (fromX + toX) / 2;
  const riverCenterY = 66;
  const midY = Math.max(46, Math.min(82, (fromY + toY) / 2 + (riverCenterY - (fromY + toY) / 2) * 0.55));
  const facing = toX < fromX ? -1 : 1;
  vessel.classList.add('sailing');
  for(const anim of vessel.getAnimations()){
   if(anim.id === 'sail-arc') anim.cancel();
  }
  const steps = 10;
  const frames = [];
  for(let i = 0; i <= steps; i++){
   const t = i / steps;
   const inv = 1 - t;
   const x = inv * inv * fromX + 2 * inv * t * midX + t * t * toX;
   const y = inv * inv * fromY + 2 * inv * t * midY + t * t * toY;
   const bob = Math.sin(t * Math.PI * 3) * 2.5;
   const tilt = Math.sin(t * Math.PI) * 3.5 * facing;
   frames.push({
    left: x.toFixed(2) + '%',
    top: y.toFixed(2) + '%',
    transform: 'translate(-50%, calc(-75% + ' + bob.toFixed(1) + 'px)) rotate(' + tilt.toFixed(1) + 'deg)'
   });
  }
  const anim = vessel.animate(frames, {id: 'sail-arc', duration: 920, easing: 'ease-in-out'});
  anim.onfinish = anim.oncancel = () => vessel.classList.remove('sailing');
 }

 function celebrate(world, person, text = 'Thank you!'){
  if(!world || !person) return;
  const anchor = world.querySelector('.place[data-place="' + person + '"]');
  if(!anchor) return;
  world.querySelectorAll('.delivery-toast, .spark-burst').forEach(n => n.remove());
  const toast = document.createElement('div');
  toast.className = 'delivery-toast';
  toast.setAttribute('aria-hidden', 'true');
  toast.textContent = text;
  anchor.append(toast);
  setTimeout(() => toast.remove(), 2500);
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const burst = document.createElement('div');
  burst.className = 'spark-burst';
  burst.setAttribute('aria-hidden', 'true');
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  for(const deg of angles){
   const spark = document.createElement('span');
   spark.textContent = deg % 90 === 0 ? '✦' : '•';
   const rad = deg * Math.PI / 180;
   spark.style.setProperty('--dx', Math.round(Math.cos(rad) * 36) + 'px');
   spark.style.setProperty('--dy', Math.round(Math.sin(rad) * 30 - 10) + 'px');
   burst.append(spark);
  }
  anchor.append(burst);
  setTimeout(() => burst.remove(), 1100);
 }

 return {mount, dock, sailVessel, celebrate};
})();
