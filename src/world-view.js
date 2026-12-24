'use strict';
window.WorldView = (() => {
 // Positions use the two map illustrations, scaled with the same stretch as .scene-art.
 const nightMaps = {
  landscape: {
   size: [800, 400], post: [162, 242], moonbeam: [525, 255, 86, 118],
   duck: {windows: [[355,146,4,7],[370,146,6,8],[412,141,7,8],[438,146,4,8]], shore: [403,187], water: [395,229,48]},
   bear: {windows: [[684,81,4,7],[670,102,2,7],[684,124,4,7]], shore: [680,157], water: [673,217,29]}
  },
  portrait: {
   size: [400, 600], post: [86,382], moonbeam: [215, 390, 68, 130],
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
  // Layered Miyazaki twilight veil: deeper starry indigo above, translucent misty teal over water.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, 'rgba(13, 27, 62, 0.68)');
  sky.addColorStop(0.45, 'rgba(15, 34, 66, 0.54)');
  sky.addColorStop(1, 'rgba(12, 31, 52, 0.58)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Soft golden twilight horizon kiss & gentle silver moonbeam resting on the water.
  glow(width * 0.42, height * 0.14, width * 0.36, height * 0.18, 'rgba(242, 186, 128, 0.14)');
  const [mx, my, mw, mh] = map.moonbeam;
  glow(mx, my, mw, mh, 'rgba(196, 224, 246, 0.16)');
  for(let i = 0; i < 16; i++){
   const sy = my - mh * 0.45 + i * (mh * 0.065);
   const sx = mx + Math.sin(i * 2.7) * mw * 0.24;
   const sw = 12 + 10 * Math.cos(i * 1.9);
   ctx.fillStyle = i % 3 === 0 ? 'rgba(232, 244, 255, 0.26)' : 'rgba(194, 222, 242, 0.14)';
   ctx.fillRect(sx - sw / 2, sy, sw, 1.1);
  }

  // Warm welcoming amber porch lantern at the Post Office.
  glow(...map.post, 46, 48, 'rgba(255, 186, 72, 0.42)');
  glow(...map.post, 22, 26, 'rgba(255, 198, 92, 0.72)');
  glow(...map.post, 7, 11, '#fff8c4');

  for(const id of ['duck','bear']){
   const on = lit.includes(id);
   const {windows,shore,water} = map[id];
   for(const [x,y,w,h] of windows){
    glow(x,y,w*5.2,h*4,on ? 'rgba(255, 180, 56, 0.72)' : 'rgba(16, 30, 54, 0.72)');
    ctx.fillStyle = on ? '#fff3b0' : '#182943';
    ctx.beginPath();
    ctx.roundRect(x-w,y-h,w*2,h*2,[w,w,1,1]);
    ctx.fill();
    ctx.fillStyle = on ? '#ae5a1a' : '#101c30';
    ctx.fillRect(x-.6,y-h,1.2,h*2);
    ctx.fillRect(x-w,y,w*2,1);
   }
   if(!on) continue;
   glow(...shore, 68, 24, 'rgba(255, 190, 82, 0.46)');
   const [x,y,r] = water;
   glow(x, y, r * 1.15, 46, 'rgba(255, 172, 58, 0.46)');
   for(let i = 0; i < 28; i++){
    const spread = Math.sin(i * 7) * r * 0.46;
    ctx.fillStyle = i % 3 ? 'rgba(255, 194, 92, 0.56)' : 'rgba(255, 246, 194, 0.84)';
    ctx.fillRect(x + spread - 6, y - 26 + i * 2, 9 + 7 * Math.cos(i * 3), 1.15);
   }
  }
 }

 function mountNight(world){
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  world.querySelector('.scene-art').append(canvas);
  const portrait = window.matchMedia('(orientation: portrait)');
  let lastFrame;
  let lights = [];
  function draw(){
   if(canvas.hidden) return;
   const frame = portrait.matches + ':' + (lights || []).join(',');
   if(frame === lastFrame) return;
   paintNight(canvas, portrait.matches, lights);
   lastFrame = frame;
  }
  portrait.addEventListener('change', draw);
  return (night, lit) => {
   canvas.hidden = !night;
   world.classList.toggle('is-night', Boolean(night));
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

  // Subtle drifting valley mist across distant hills
  const mist = document.createElement('div');
  mist.className = 'valley-mist';
  layer.append(mist);

  // Soft twinkling water glints along the moonlight river surface
  const glints = [
   [33, 66, 38, 0.2], [49, 73, 52, 1.4], [61, 61, 34, 2.3],
   [74, 71, 46, 0.9], [42, 84, 42, 2.8], [58, 82, 36, 1.9]
  ];
  for(const [x, y, w, delay] of glints){
   const glint = document.createElement('span');
   glint.className = 'water-glint';
   glint.style.left = x + '%';
   glint.style.top = y + '%';
   glint.style.width = w + 'px';
   glint.style.animationDelay = delay + 's';
   layer.append(glint);
  }

  // Layered depth-of-field warm fireflies
  const specks = [
   [14, 24, 0, 'sm'], [28, 34, 1.5, 'bokeh'], [37, 19, 0.9, 'sm'],
   [52, 26, 2.4, 'md'], [66, 21, 0.6, 'bokeh'], [79, 28, 1.8, 'sm'],
   [88, 36, 2.9, 'md'], [45, 45, 3.2, 'sm'], [22, 46, 2.1, 'sm']
  ];
  for(const [x, y, delay, size] of specks){
   const dot = document.createElement('span');
   dot.className = 'firefly firefly-' + size;
   dot.style.left = x + '%';
   dot.style.top = y + '%';
   dot.style.animationDelay = delay + 's';
   layer.append(dot);
  }

  // Handmade wool-felt bunting garland & warm fairy lights for Ch2 festival progress
  const garland = document.createElement('div');
  garland.className = 'festival-garland';
  garland.hidden = true;
  garland.innerHTML =
   '<svg viewBox="0 0 800 96" preserveAspectRatio="none">' +
    '<defs><radialGradient id="bulbGlow"><stop offset="0%" stop-color="#fff8cc"/><stop offset="55%" stop-color="#ffd26a" stop-opacity="0.85"/><stop offset="100%" stop-color="#ffb845" stop-opacity="0"/></radialGradient></defs>' +
    '<path d="M 18 14 Q 400 84 782 14" fill="none" stroke="#7d5833" stroke-width="2.2" stroke-linecap="round"/>' +
    '<polygon points="105,29 128,35 112,55" fill="#d96b59"/>' +
    '<polygon points="190,44 214,49 198,69" fill="#ebb954"/>' +
    '<polygon points="282,55 306,57 292,78" fill="#5aa891"/>' +
    '<polygon points="384,59 409,59 396,82" fill="#cf769d"/>' +
    '<polygon points="486,55 510,53 500,75" fill="#689ec9"/>' +
    '<polygon points="578,45 602,40 595,63" fill="#ebb954"/>' +
    '<polygon points="668,30 691,24 687,47" fill="#d96b59"/>' +
    '<circle cx="156" cy="40" r="11" fill="url(#bulbGlow)"/><circle cx="156" cy="40" r="4" fill="#fff6c8"/>' +
    '<circle cx="348" cy="58" r="12" fill="url(#bulbGlow)"/><circle cx="348" cy="58" r="4.5" fill="#fff6c8"/>' +
    '<circle cx="540" cy="50" r="11" fill="url(#bulbGlow)"/><circle cx="540" cy="50" r="4" fill="#fff6c8"/>' +
    '<circle cx="722" cy="23" r="10" fill="url(#bulbGlow)"/><circle cx="722" cy="23" r="3.8" fill="#fff6c8"/>' +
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
   const currentQuest = GameState.activeQuest(state, questData);
   syncNight(Boolean(currentQuest.lightsHouses), state.lit);
   const deliveries = (state.memories || []).filter(e => e.type === 'delivery');
   const festivalQuests = new Set(['voyage-5-jackets','voyage-6-costumes','voyage-7-dance-shoes','voyage-8-festival-finale']);
   const festivalDone = (state.completedQuests || []).includes('voyage-8-festival-finale');
   const hasFestivalDelivery = deliveries.some(d => festivalQuests.has(d.questId));
   const region = currentQuest.region;
   const adaptive = currentQuest.mode === 'adaptive_mix';
   world.classList.toggle('festival-ready', festivalDone && !region);
   atmosphere.setGarland(!region && (festivalDone || hasFestivalDelivery));
   for(const item of places){
    const {id, button, trophies} = item;
    const lit = state.lit.includes(id);
    if(adaptive){
     const inExpress = activeResidents.includes(id);
     button.hidden = !inExpress;
     if(inExpress && currentQuest.dockSlots?.[id]?.pin){
      position(button, currentQuest.dockSlots[id].pin);
      button.classList.add('adaptive-slot');
     }
    } else {
     if(button.classList.contains('adaptive-slot')){
      position(button, residents[id].pin);
      button.classList.remove('adaptive-slot');
     }
     button.hidden = region !== residents[id].region ||
      (!activeResidents.includes(id) && (Boolean(region) || !state.unlockedResidents.includes(id)));
    }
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
