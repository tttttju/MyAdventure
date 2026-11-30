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
    let state = {...initial(), ...snapshot, discovered: [...(snapshot?.discovered || [])]};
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
    const buttons = new Map();

    function spot(action, label, x, y) {
      const button = make('button', 'rc-spot', field);
      button.type = 'button';
      button.dataset.action = action;
      button.setAttribute('aria-label', label);
      button.style.left = x + '%';
      button.style.top = y + '%';
      buttons.set(action, button);
      return button;
    }

    const frog = spot('frog', 'Hear Frog’s message', dock, 43);
    picture(frog, art.frog, '🐸');
    const frogBadge = make('span', 'rc-badge', frog);
    frogBadge.textContent = '🔊';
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
    const status = make('span', 'rc-sr', scene);
    status.setAttribute('role', 'status');

    let timer = 0;
    let heldArrow = '';
    let goal = state.x;
    let renderedHeld;
    const near = x => Math.abs(state.x - x) <= reach;
    const enabled = () => !document.hidden && !document.querySelector('dialog[open]');

    function paint() {
      scene.dataset.route = state.route || 'dock';
      scene.dataset.moving = String(Boolean(timer));
      player.style.left = state.x + '%';
      player.style.setProperty('--face', state.facing);
      shore.hidden = state.route === 'shore' || !near(dock);
      boat.hidden = state.route === 'boat' || !near(dock);
      for (const {item, x, b} of finds) {
        b.dataset.near = String(Boolean(state.route) && near(x));
        b.dataset.seen = String(state.discovered.includes(item.id));
        b.hidden = state.heldId === item.id;
      }
      if (renderedHeld !== state.heldId) {
        hand.replaceChildren();
        const held = items.find(item => item.id === state.heldId);
        if (held) itemPicture(hand, held);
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
      scene.dataset.moving = 'false';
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
      if (!enabled()) return;
      state.route ||= route;
      goal = Math.min(lastStop, Math.max(dock, x));
      if (Math.abs(goal - state.x) < .5) { stop(); publish(); return; }
      if (!timer) timer = setInterval(step, 65);
      step();
    }

    function act(action) {
      if (!enabled()) return;
      if (action === 'shore' || action === 'boat') {
        state.route = action;
        travel(dock + 12);
      } else if (action === 'frog') {
        if (!near(dock)) { travel(dock); return; }
        stop();
        callbacks.onListen();
      } else {
        const find = finds.find(({b}) => b.dataset.action === action);
        if (!find) return;
        travel(find.x);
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
      update(options, handlers) { config = options; callbacks = handlers; paint(); },
      dispose() { stop(); controller.abort(); scene.remove(); }
    };
    paint();
  }

  return {initial, open, close};
})();
