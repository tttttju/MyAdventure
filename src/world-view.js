'use strict';
window.WorldView = (() => {
 function position(el, coords){
  const [x,y] = coords.landscape;
  const [px,py] = coords.portrait;
  for(const [key,value] of Object.entries({x,y,px,py})) el.style.setProperty('--' + key, value + '%');
 }
 function mount(world, residents){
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
   button.append(r.place);
   position(button, r.pin); anchor.after(button);
   places.push({id:r.id, button, shine});
  }
  return (state, residents) => {
   for(const {id,button,shine} of places){
    const lit = state.lit.includes(id);
    button.hidden = !state.unlockedResidents.includes(id) && !residents.includes(id);
    button.classList.toggle('active', state.dest === id);
    button.classList.toggle('lit', lit);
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
