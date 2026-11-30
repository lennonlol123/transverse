/* The opponent as an actor (2026-11-29, user: "the opponent should not be just a picture; it should have its own
 * actions and different states once hurt"; the site is now a game visualization, the human port has ended).
 * Everything is read from the Record as it grows, the same lines the player reads:
 *   - the opponent's health is the Universe's lowercase b label (U1 b1, U2 b2, U3 b1, U4 b3, U5 b3); its full value
 *     is the first value it is seen to change from in the Encounter;
 *   - the player's health is the table-7 label (U1 a3, U2 a2, U3 a2, U4 a2, U5 a3);
 *   - the opponent's states are its uppercase B labels.
 * What it shows: an idle loop of its own per Universe; a flinch, a flash and an impact when it is hurt (a heavy hit
 * shakes the scene); a lunge, a shaken scene and a red edge when it hurts the player; a glow when it gains a state and
 * a soft aura while one is on; three wound stages (posture, colour, claw marks, a quicker idle, trembling near the
 * end); and a fall when its health reaches 0. No health bar and no numbers (user, 2026-11-29: the status bar below
 * stays as it is; only the figure reacts).
 * The figure's boxes are built in skin-adapter.js (opponentImage). All motion is Web Animations, which survive the
 * GUI re-inserting the figure on every step. Reduced motion keeps the wound stages, without movement. */
(function () {
  'use strict';
  const PLAYER_HP = {1: 'a3', 2: 'a2', 3: 'a2', 4: 'a2', 5: 'a3'};
  const ENEMY_HP = {1: 'b1', 2: 'b2', 3: 'b1', 4: 'b3', 5: 'b3'};
  // Idle per Universe: one loop of its own, the same through the Universe.
  const IDLE = {
    1: {ms: 3600, frames: [{transform: 'rotate(-1.2deg) scaleY(1)'}, {transform: 'rotate(1.2deg) scaleY(1.012)'}, {transform: 'rotate(-1.2deg) scaleY(1)'}]},
    2: {ms: 4800, frames: [{transform: 'translateY(0)'}, {transform: 'translateY(-1.6%)'}, {transform: 'translateY(0)'}]},
    3: {ms: 3000, frames: [{transform: 'skewX(-1.5deg) rotate(-1deg)'}, {transform: 'skewX(1.5deg) rotate(1.4deg)'}, {transform: 'skewX(-1.5deg) rotate(-1deg)'}]},
    4: {ms: 3200, frames: [{transform: 'scale(1,1)'}, {transform: 'scale(1.012,1.022)'}, {transform: 'scale(1,1)'}]},
    5: {ms: 5000, frames: [{transform: 'translateY(0) scaleY(1)'}, {transform: 'translateY(-0.8%) scaleY(1.016)'}, {transform: 'translateY(0) scaleY(1)'}]},
  };
  const REDUCED = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('tv-reduced');
  const universe = () => Number(document.body.dataset.universe) || 1;
  const EASE = 'cubic-bezier(.45,0,.25,1)';

  // Encounter state, rebuilt from the Record.
  let st = fresh();
  function fresh() { return {cur: null, max: null, status: {}, dead: false}; }
  let lastRect = null, lastActor = null;

  const actorEl = () => { const a = document.querySelector('#idol:not([hidden]) .tv-actor'); return a && a.getBoundingClientRect().width ? a : null; };
  const scene = () => document.getElementById('viewport');
  function fx() {
    const v = scene(); if (!v) return null;
    let layer = v.querySelector(':scope > .tv-fx');
    if (!layer) { layer = document.createElement('div'); layer.className = 'tv-fx'; layer.setAttribute('aria-hidden', 'true'); v.append(layer); }
    return layer;
  }
  function remember() {
    const a = actorEl(), v = scene();
    if (!a || !v) return;
    const r = a.getBoundingClientRect(), b = v.getBoundingClientRect();
    lastRect = {left: r.left - b.left, top: r.top - b.top, width: r.width, height: r.height};
    lastActor = a;
  }

  // ---- what the Record says ----
  const LINE = /^\s*(.+?)\s{2,}->\s{2,}(.*)$/;
  const CHANGE = /\b([A-Za-z]\d+): (-?\d+)->(-?\d+)/g;
  function parse(text) {
    const events = [];
    for (const raw of text.split('\n')) {
      if (/encounter begins/.test(raw)) { events.push({begin: true}); continue; }
      const m = LINE.exec(raw);
      if (!m) continue;
      const who = m[1].trim(), changes = [];
      for (const [, label, a, b] of m[2].matchAll(CHANGE)) changes.push({label, from: Number(a), to: Number(b)});
      if (changes.length) events.push({who, endTurn: /^end turn$/i.test(who), changes});
    }
    return events;
  }
  // Apply one line to the state; return what happened in it.
  function apply(ev) {
    if (ev.begin) { st = fresh(); return {begin: true}; }
    const u = universe(), out = {enemyLoss: 0, enemyGain: 0, playerLoss: 0, statusUp: false, died: false, playerDied: false, endTurn: ev.endTurn};
    for (const c of ev.changes) {
      if (c.label === ENEMY_HP[u]) {
        if (st.max === null) st.max = Math.max(c.from, c.to);
        st.max = Math.max(st.max, c.from, c.to);
        st.cur = c.to;
        if (c.to < c.from) out.enemyLoss += c.from - c.to; else out.enemyGain += c.to - c.from;
        if (c.to <= 0 && c.from > 0) { out.died = true; st.dead = true; }
      } else if (c.label === PLAYER_HP[u]) {
        if (c.to < c.from) out.playerLoss += c.from - c.to;
        if (c.to <= 0 && c.from > 0) out.playerDied = true;
      } else if (/^B\d+$/.test(c.label)) {
        if (c.to > c.from) out.statusUp = true;
        st.status[c.label] = c.to;
      }
    }
    return out;
  }

  // ---- the actor's looks ----
  function stage() {
    if (st.max === null || st.cur === null || st.max <= 0) return 0;
    const f = st.cur / st.max;
    return f > 0.66 ? 0 : f > 0.33 ? 1 : f > 0 ? 2 : 3;
  }
  const idleRuns = new WeakMap();
  function paint() {
    const a = document.querySelector('#idol .tv-actor');
    if (!a) return;
    const s = stage();
    a.dataset.hurt = String(Math.min(s, 2));
    // A wide figure (a four-legged beast) gets a wider box, so it is not shrunk to fit a tall one.
    const im0 = a.querySelector('img.tv-monster');
    if (im0 && !a.dataset.shape) {
      const mark = () => { if (!im0.naturalWidth) return; const r = im0.naturalWidth / im0.naturalHeight; a.dataset.shape = r > 1.7 ? 'long' : r > 1.05 ? 'wide' : 'tall'; };
      if (im0.complete) mark(); else im0.addEventListener('load', mark, {once: true});
    }
    // Drawn wound stages: the figure itself changes (and the flash follows its outline).
    if (a.dataset.staged) {
      const want = a.dataset['stage' + (Math.min(s, 2) + 1)] || a.dataset.stage1, img = a.querySelector('img.tv-monster');
      if (img && img.getAttribute('src') !== want) { img.setAttribute('src', want); a.style.setProperty('--tv-actor-src', `url("${want}")`); }
    }
    a.dataset.charged = Object.values(st.status).some(v => v > 0) ? '1' : '';
    // Idle: started once per actor; it quickens with the wounds, and trembles near the end.
    const idle = a.querySelector('.tv-actor-idle');
    if (idle && !REDUCED()) {
      let run = idleRuns.get(idle);
      if (!run) {
        const spec = IDLE[Number(a.dataset.universe)] || IDLE[1];
        run = {loop: idle.animate(spec.frames, {duration: spec.ms, iterations: Infinity, easing: 'ease-in-out'}), tremble: null};
        idleRuns.set(idle, run);
      }
      run.loop.playbackRate = s >= 2 ? 1.8 : s === 1 ? 1.3 : 1;
      if (s >= 2 && !run.tremble) {
        run.tremble = idle.animate([{translate: '0 0'}, {translate: '0.6% 0'}, {translate: '-0.5% 0'}, {translate: '0 0'}],
          {duration: 260, iterations: Infinity, composite: 'add'});
      } else if (s < 2 && run.tremble) { run.tremble.cancel(); run.tremble = null; }
    }
    const aura = a.querySelector('.tv-actor-aura');
    if (aura && !aura.dataset.pulsing && !REDUCED()) {
      aura.dataset.pulsing = '1';
      aura.animate([{transform: 'scale(.92)', filter: 'blur(10px)'}, {transform: 'scale(1.04)', filter: 'blur(14px)'}, {transform: 'scale(.92)', filter: 'blur(10px)'}],
        {duration: 1800, iterations: Infinity, easing: 'ease-in-out'});
    }
  }

  // ---- one-off actions ----
  function act(a) { return a && a.querySelector('.tv-actor-act'); }
  // No screen shake (user, 2026-11-30: the screen shook and showed white edges on every card); kept as a no-op.
  function shake(power) {
    return;
    const v = scene(); if (!v || REDUCED()) return;
    const d = 4 * power;
    v.animate([{translate: '0 0'}, {translate: `${d}px ${-d / 2}px`}, {translate: `${-d}px ${d / 3}px`}, {translate: `${d / 2}px ${d / 2}px`}, {translate: '0 0'}],
      {duration: 320, easing: 'ease-out', composite: 'add'});
  }
  function burst(cls) {
    const layer = fx(); if (!layer) return;
    const e = document.createElement('div'); e.className = 'tv-fx-edge ' + cls;
    layer.append(e);
    e.animate([{opacity: 0}, {opacity: 1, offset: .2}, {opacity: 0}], {duration: 650, easing: 'ease-out', fill: 'forwards'}).finished.then(() => e.remove(), () => e.remove());
  }
  function impact(x, y, big) {
    const layer = fx(); if (!layer || REDUCED()) return;
    const e = document.createElement('div'); e.className = 'tv-fx-impact' + (big ? ' big' : '');
    e.style.left = x + 'px'; e.style.top = y + 'px';
    layer.append(e);
    e.animate([{opacity: 0, transform: 'translate(-50%,-50%) scale(.3) rotate(-20deg)'}, {opacity: 1, transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', offset: .25},
      {opacity: 0, transform: 'translate(-50%,-50%) scale(1.4) rotate(12deg)'}], {duration: 420, easing: 'ease-out', fill: 'forwards'})
      .finished.then(() => e.remove(), () => e.remove());
  }
  // Where on the scene the actor stands (from the last time it was on screen).
  function spot(fy = 0.35) {
    const r = lastRect; if (!r) { const v = scene(); return v ? {x: v.clientWidth / 2, y: v.clientHeight * .4} : {x: 0, y: 0}; }
    return {x: r.left + r.width / 2, y: r.top + r.height * fy};
  }
  function hurt(a, loss) {
    const big = st.max ? loss >= st.max * 0.2 : loss >= 15;
    const p = spot(0.5);
    impact(p.x, p.y, big);
    if (big) shake(1.4);
    const box = act(a); if (!box || REDUCED()) return;
    box.animate([{transform: 'none'}, {transform: `translateX(${big ? 4 : 2.5}%) rotate(${big ? 4 : 2.5}deg) scale(.97,1.02)`, offset: .18},
      {transform: 'translateX(-1%) rotate(-1deg)', offset: .55}, {transform: 'none'}], {duration: big ? 520 : 420, easing: 'ease-out', composite: 'add'});
    const flash = a.querySelector('.tv-actor-flash');
    if (flash) flash.animate([{opacity: 0}, {opacity: .32, offset: .15}, {opacity: 0}], {duration: 320, easing: 'ease-out'});   // a light flash, not a white silhouette
  }
  function heal(a) {
    const box = act(a); if (!box || REDUCED()) return;
    box.animate([{filter: 'none'}, {filter: 'brightness(1.15) saturate(1.3)', offset: .4}, {filter: 'none'}], {duration: 600, easing: EASE});
  }
  function strike(a, loss, quick) {
    const box = act(a);
    const hit = () => {};   // no red frame around the screen (user, 2026-11-30); the traveller's recoil shows the hit
    if (!box || REDUCED()) { hit(); return; }
    box.animate([{transform: 'none'}, {transform: 'translateY(-2%) scale(.98)', offset: quick ? .2 : .3},
      {transform: 'translateY(5%) scale(1.14)', offset: quick ? .45 : .55}, {transform: 'none'}],
      {duration: quick ? 480 : 640, easing: EASE, composite: 'add'});
    setTimeout(hit, quick ? 210 : 340);
  }
  function powerUp(a) {
    const box = act(a); if (!box || REDUCED()) return;
    box.animate([{transform: 'none', filter: 'none'}, {transform: 'translateY(-3%) scale(1.04)', filter: 'brightness(1.25) drop-shadow(0 0 16px var(--tv-accent))', offset: .45},
      {transform: 'none', filter: 'none'}], {duration: 700, easing: EASE});
  }
  // The fall: played on a copy where the actor last stood, since the GUI takes the figure away as the Encounter ends.
  function fall() {
    const layer = fx(), a = lastActor, r = lastRect;
    if (!layer || !a || !r) return;
    document.body.dataset.tvFell = '1';
    setTimeout(() => { delete document.body.dataset.tvFell; }, REDUCED() ? 0 : 1100);   // the notes sheet waits for the fall
    document.querySelectorAll('#viewport > .tv-ghost').forEach(g => g.remove());
    if (REDUCED()) return;
    const copy = a.cloneNode(true);
    copy.classList.add('tv-actor-fallen');
    Object.assign(copy.style, {position: 'absolute', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'});
    layer.append(copy);
    const box = copy.querySelector('.tv-actor-act');
    copy.animate([{opacity: 1}, {opacity: 1, offset: .78}, {opacity: 0}], {duration: 1100, fill: 'forwards'}).finished.then(() => copy.remove(), () => copy.remove());
    // Struck (bright, thrown back) → sags → falls over and darkens; each leg has its own easing.
    box.animate([
      {transform: 'none', filter: 'none', easing: 'cubic-bezier(.2,.7,.3,1)'},
      {transform: 'translateX(3%) rotate(-6deg) scale(1.03,.97)', filter: 'brightness(1.9)', offset: .14, easing: 'ease-in-out'},
      {transform: 'translateY(5%) rotate(3deg) scale(1.04,.86)', filter: 'brightness(.85) saturate(.6)', offset: .42, easing: 'cubic-bezier(.55,0,.8,.3)'},
      {transform: 'translateY(18%) translateX(-4%) rotate(14deg) scale(1.1,.6)', filter: 'brightness(.35) saturate(0)'}],
      {duration: 1100, fill: 'forwards'});
    const p = spot(0.55);
    impact(p.x, p.y, true); shake(1.8);
  }
  const beat = (kind, extra = {}) => document.dispatchEvent(new CustomEvent('tv-beat', {detail: {kind, ...extra}}));
  function play(out, a) {
    if (out.begin) { beat('begin'); return; }
    const big = st.max ? out.enemyLoss >= st.max * 0.2 : out.enemyLoss >= 15;
    if (out.died) beat('fall');
    else if (out.enemyLoss) beat('hurt', {big});
    else if (out.playerLoss) beat('strike', {quick: !out.endTurn});
    else if (out.statusUp) beat('power');
    else if (!out.endTurn) beat('act');
    if (out.enemyLoss) hurt(a, out.enemyLoss);
    if (out.enemyGain) heal(a, out.enemyGain);
    if (out.playerLoss) strike(a, out.playerLoss, !out.endTurn);
    if (out.statusUp) setTimeout(() => powerUp(actorEl()), out.playerLoss ? 520 : 0);
    if (out.died) setTimeout(fall, out.enemyLoss ? 160 : 0);
  }

  // ---- reading the Record ----
  const done = new WeakSet();
  function rebuild() {
    // Silent: the state of the current Encounter from the Record as it stands (a reload, a saved game).
    st = fresh();
    for (const item of document.querySelectorAll('#transcript .transcript-item')) {
      done.add(item);
      for (const ev of parse(item.textContent || '')) apply(ev);
    }
    paint();
  }
  function onRecord(mutations) {
    const added = [];
    for (const m of mutations) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('transcript-item') && !done.has(n)) added.push(n);
    if (!added.length) { paint(); return; }
    if (added.length > 3) { rebuild(); return; }        // the whole Record redrawn: nothing to play
    remember();
    const a = actorEl() || lastActor;
    for (const item of added) {
      done.add(item);
      for (const ev of parse(item.textContent || '')) {
        const out = apply(ev);
        paint();
        play(out, a);
      }
    }
  }
  function start() {
    const t = document.getElementById('transcript');
    if (!t) return;
    rebuild();
    new MutationObserver(onRecord).observe(t, {childList: true});
    // Keep the last place of the actor and its looks current as the GUI redraws the figure.
    const idol = document.getElementById('idol');
    if (idol) new MutationObserver(() => { paint(); requestAnimationFrame(remember); }).observe(idol, {childList: true, attributes: true, attributeFilter: ['hidden']});
    addEventListener('resize', () => requestAnimationFrame(remember));
  }
  document.addEventListener('DOMContentLoaded', start);
  window.TVActor = Object.freeze({state: () => ({...st, stage: stage()})});
})();
