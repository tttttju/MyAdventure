// One shared bank, with the same finds within reach from the path and the water.
window.ReedCove = (() => {
  const dock = 11;
  const lastStop = 89;
  const reach = 4;
  const root = new URL('../', document.currentScript.src);
  let active = null;

  function initial() {
    return {x: dock, facing: 1, route: null, heldId: null, discovered: []};
  }

  function make(tag, className, parent) {
    const element = document.createElement(tag);
    element.className = className;
    parent.append(element);
    return element;
  }

  function picture(parent, art, fallback = '') {
    const span = make('span', 'rc-picture', parent);
    span.setAttribute('aria-hidden', 'true');
    span.textContent = fallback;
    if (art) {
      const img = make('img', '', span);
      img.alt = '';
      img.draggable = false;
      // A content entry may supply an art key or a project-relative image path.
      img.src = new URL(art.includes('/') ? art : 'assets/art/' + art + '.webp', root);
      img.onload = () => span.classList.add('rc-loaded');
      img.onerror = () => img.remove();
    }
    return span;
  }

  function itemPicture(parent, item) {
    const wrap = make('span', 'rc-item-art', parent);
    wrap.dataset.item = item.item;
    wrap.dataset.color = item.color;
    make('span', 'rc-felt', wrap);
    picture(wrap, item.art);
    return wrap;
  }

  function reeds(parent, count) {
    const tuft = make('span', 'rc-reeds', parent);
    tuft.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const stem = make('i', '', tuft);
      stem.style.setProperty('--tilt', (i * 13 % 41 - 20) + 'deg');
      stem.style.height = (58 + i * 19 % 43) + '%';
    }
  }

  function close() {
    if (!active) return;
    const previous = active;
    active = null;
    previous.dispose();
  }

  function open(container, snapshot, config, callbacks) {
    // The host can render again after every change, including inside a callback.
    if (active?.matches(container, snapshot, config)) {
      active.update(config, callbacks);
      return;
    }
    close();
    const state = {...initial(), ...snapshot, discovered: [...(snapshot?.discovered || [])]};
    let lastPublished = snapshot;
    const items = config.candidates;
    const scene = make('section', 'reed-cove', container);
    scene.setAttribute('aria-label', 'Reed Cove');
    scene.tabIndex = 0;
    const controller = new AbortController();
    const listen = (node, type, handler) => node.addEventListener(type, handler, {signal: controller.signal});
    const field = make('div', 'rc-field', scene);
    const art = config.quest?.art || {};
    if (art.cove) {
      const background = new URL(art.cove.includes('/') ? art.cove : 'assets/art/' + art.cove + '.webp', root);
      field.style.setProperty('--cove-art', 'url(' + JSON.stringify(background.href) + ')');
    }
    make('div', 'rc-bank', field);
    make('div', 'rc-pier', field);

    function spot(action, label, x, y) {
      const button = make('button', 'rc-spot', field);
      button.type = 'button';
      button.dataset.action = action;
      button.setAttribute('aria-label', label);
      button.style.left = x + '%';
      button.style.top = y + '%';
      return button;
    }

    const frog = spot('frog', 'Hear Frog’s message', dock, 43);
    picture(frog, art.frog, '🐸');
    const frogBadge = make('span', 'rc-badge', frog);
    frogBadge.textContent = '🔊';
    const offerBadge = make('span', 'rc-handoff', frog);
    offerBadge.setAttribute('aria-hidden', 'true');
    const offer = make('span', 'rc-offer', offerBadge);
    make('span', 'rc-palm', offerBadge).textContent = '🫴';
    const replay = spot('listen', 'Hear Frog’s message again', dock, 43);
    replay.textContent = '🔊';
    const shore = spot('shore', 'Walk the bank', 28, 66);
    picture(shore, null, '👣');
    const boat = spot('boat', 'Board the boat', 15, 84);
    picture(boat, 'boat');
    const finds = items.map((item, index) => {
      const x = items.length === 1 ? 65 : 36 + index * 49 / (items.length - 1);
      const b = spot('find-' + item.id, 'Look for ' + item.color + ' ' + item.item, x, 47);
      itemPicture(b, item);
      reeds(b, 7);
      const hand = make('span', 'rc-badge', b);
      hand.textContent = '🖐';
      return {item, x, b};
    });
    const player = make('span', 'rc-player', field);
    player.setAttribute('aria-hidden', 'true');
    picture(make('span', 'rc-hull', player), 'boat');
    picture(make('span', 'rc-body', player), 'postie');
    const hand = make('span', 'rc-carry', player);
    const bag = spot('open-bag', 'Open Frog’s bag', 53, 50);
    itemPicture(bag, config.target);
    const flap = make('span', 'rc-tab', bag);
    flap.textContent = '☝';
    const card = make('div', 'rc-card', field);
    card.setAttribute('role', 'img');
    card.setAttribute('aria-label', 'Bird’s birthday invitation with a birthday cake');
    picture(card, art.invitation, '🐦 🎂');
    let accepted = Boolean(config.invitation);
    let opened = false;
    let returning = false;

    const status = make('span', 'rc-sr', scene);
    status.setAttribute('role', 'status');

    let timer = 0;
    let heldArrow = '';
    let goal = state.x;
    let renderedHeld;
    const near = x => Math.abs(state.x - x) <= reach;
    const enabled = () => !document.hidden && !document.querySelector('dialog[open]');

    function paint() {
      scene.dataset.phase = opened ? 'invitation' : accepted ? 'returned' : 'search';
      bag.hidden = !accepted || opened;
      card.hidden = !opened;
      const carrying = Boolean(state.heldId) && !accepted;
      const ready = carrying && near(dock) && !timer;
      frog.dataset.handoff = carrying ? (ready ? 'ready' : 'approach') : '';
      frog.setAttribute('aria-label', carrying
        ? (ready ? 'Give the held item to Frog' : 'Bring the held item to Frog')
        : (near(dock) ? 'Hear Frog’s message' : 'Approach Frog'));
      offerBadge.hidden = !carrying;
      frogBadge.hidden = carrying;
      frogBadge.textContent = scene.dataset.reaction === 'retry' ? '🙅' : '🔊';
      replay.hidden = !carrying || !near(dock) || Boolean(timer);
      frog.disabled = accepted;
      scene.dataset.route = state.route || 'dock';
      scene.dataset.moving = String(Boolean(timer));
      player.style.left = state.x + '%';
      player.dataset.facing = state.facing === -1 ? 'left' : 'right';
      player.style.setProperty('--face', state.facing);
      shore.hidden = accepted || state.route === 'shore' || !near(dock);
      boat.hidden = accepted || state.route === 'boat' || !near(dock);
      for (const {item, x, b} of finds) {
        b.dataset.near = String(Boolean(state.route) && near(x));
        b.dataset.seen = String(state.discovered.includes(item.id));
        b.hidden = accepted || state.heldId === item.id;
        const verb = near(x) ? (state.heldId ? 'Swap for ' : 'Pick up ') : 'Approach ';
        b.setAttribute('aria-label', verb + item.color + ' ' + item.item);
      }
      if (renderedHeld !== state.heldId) {
        hand.replaceChildren();
        const held = items.find(item => item.id === state.heldId);
        offer.replaceChildren();
        if (held) {
          itemPicture(hand, held);
          itemPicture(offer, held);
        }
        renderedHeld = state.heldId;
      }
    }

    function publish() {
      paint();
      lastPublished = {...state, discovered: [...state.discovered]};
      callbacks.onChange(lastPublished);
    }

    function stop() {
      clearInterval(timer);
      timer = 0;
      goal = state.x;
      heldArrow = '';
      paint();
    }

    function step() {
      if (!enabled()) { stop(); return; }
      const dx = goal - state.x;
      state.facing = Math.sign(dx) || state.facing;
      state.x += state.facing * Math.min(Math.abs(dx), 1.75);
      for (const {x, item} of finds) {
        if (near(x) && !state.discovered.includes(item.id)) state.discovered.push(item.id);
      }
      if (state.x === goal) stop();
      publish();
    }

    function travel(x, route = 'shore') {
      if (accepted || !enabled()) return;
      delete scene.dataset.reaction;
      state.route ||= route;
      goal = Math.min(lastStop, Math.max(dock, x));
      if (Math.abs(goal - state.x) < .5) { stop(); publish(); return; }
      if (!timer) timer = setInterval(step, 65);
      step();
    }

    function confirm() {
      if (!state.heldId || !near(dock) || timer || returning) return;
      stop();
      const id = state.heldId;
      returning = true;
      try {
        accepted = callbacks.onConfirm(id);
      } finally {
        returning = false;
      }
      if (controller.signal.aborted) return;
      state.heldId = null;
      if (accepted) {
        status.textContent = 'Frog hugs the bag. Open it!';
      } else {
        // Frog gently shakes its head; the item sails back to its original reeds.
        scene.dataset.reaction = 'retry';
        const find = finds.find(({item}) => item.id === id);
        const flight = itemPicture(field, find.item);
        flight.classList.add('rc-flight');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const hop = flight.animate([
          {left: dock + '%', top: '42%', opacity: 1},
          {left: (dock + find.x) / 2 + '%', top: '23%', opacity: .95},
          {left: find.x + '%', top: '47%', opacity: 0}
        ], {duration: reduced ? 1 : 620, easing: 'ease-out'});
        hop.onfinish = () => flight.remove();
        status.textContent = 'Frog shakes its head. Try another find.';
      }
      publish();
      (accepted ? bag : frog).focus({preventScroll: true});
    }

    function act(action) {
      if (!enabled()) return;
      if (accepted) {
        if (action === 'open-bag' && !opened) {
          opened = true;
          paint();
          status.textContent = 'Bird has invited Frog to a birthday party!';
          callbacks.onOpenInvitation();
        }
        return;
      }
      delete scene.dataset.reaction;
      if (action === 'shore' || action === 'boat') {
        state.route = action;
        travel(dock + 12);
      } else if (action === 'listen' || action === 'frog') {
        if (!near(dock) || timer) {
          if (goal !== dock || !timer) travel(dock);
          return;
        }
        if (action === 'frog' && state.heldId) { confirm(); return; }
        stop();
        callbacks.onListen();
      } else {
        const find = finds.find(({b}) => b.dataset.action === action);
        if (!find) return;
        if (!near(find.x)) { travel(find.x); return; }
        stop();
        state.heldId = find.item.id;
        status.textContent = 'Holding ' + find.item.color + ' ' + find.item.item;
        publish();
        // The just-picked prop leaves the bank. Keep keyboard movement in the scene.
        scene.focus({preventScroll: true});
      }
    }

    listen(field, 'click', event => {
      const button = event.target.closest('button');
      if (button) { act(button.dataset.action); return; }
      const rect = field.getBoundingClientRect();
      const x = (event.clientX - rect.left) * 100 / rect.width;
      if (timer && near(x)) { stop(); return; }
      travel(x, (event.clientY - rect.top) / rect.height > .74 ? 'boat' : 'shore');
    });
    listen(scene, 'keydown', event => {
      if (!enabled()) return;
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
      if (accepted) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        if (event.repeat) return;
        heldArrow = event.key;
        travel(event.key === 'ArrowLeft' ? dock : lastStop);
      } else if (event.key === ' ' && event.target === scene) {
        event.preventDefault();
        stop();
      }
    });
    listen(window, 'keyup', event => { if (event.key === heldArrow) stop(); });
    listen(window, 'blur', stop);
    listen(document, 'visibilitychange', stop);
    active = {
      matches(node, next, options) {
        return node === container && next === lastPublished
          && options.target.id === config.target.id
          && options.candidates.map(i => i.id).join('|') === items.map(i => i.id).join('|');
      },
      update(options, handlers) {
        config = options;
        callbacks = handlers;
        accepted ||= Boolean(options.invitation);
        paint();
      },
      dispose() { stop(); controller.abort(); scene.remove(); }
    };
    paint();
  }

  return {initial, open, close};
})();
