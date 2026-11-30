/* 2.5D stage (prototype, 2026-11-30; user: "make it 3D, like a modern turn-based battle", agreed on 2.5D first).
 * The scene box becomes a small 3D set: the Universe's painting is split into depth planes (the far scene, softly out
 * of focus; the ground, sharp; blurred dark framing at the edges, nearest), the opponent stands on its own plane, and
 * motes and mist float between them. A camera drifts slowly so the planes move against each other, and moves with the
 * fight: a nudge when a card is played, a push-in when the opponent is hurt, a jolt back when it strikes, a slow push
 * on a state, a close slow push when it falls, and a dolly-in when a new opponent arrives. actor.js sends the beats.
 * Plain CSS 3D (perspective + preserve-3d) and Web Animations; no library. Off under reduced motion (the flat scene
 * stays). Prototype: Universe 1 only; ?stage=all shows it in every Universe, ?stage=flat turns it off. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search).get('stage');
  const ON = u => q === 'flat' ? false : q === 'all' ? true : u === 1;
  const REDUCED = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('tv-reduced');
  const P = 900;                                   // perspective (px); a plane at depth z is scaled by (P - z) / P to keep its size
  const fit = z => (P - z) / P;
  // Motes per Universe: fireflies, ash in fog, ink specks, dust, sparks.
  const MOTES = {1: {n: 26, cls: 'firefly'}, 2: {n: 30, cls: 'ash'}, 3: {n: 18, cls: 'ink'}, 4: {n: 22, cls: 'dust'}, 5: {n: 20, cls: 'spark'}};

  let built = null, drift = null, mode = null;
  const viewport = () => document.getElementById('viewport');
  function build(v, u) {
    const stage = document.createElement('div'); stage.className = 'tv-stage3d'; stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = `<div class="tv-cam-drift"><div class="tv-cam">
      <div class="tv-plane tv-plane-far" style="transform:translateZ(-520px) scale(${fit(-520) * 1.22})"></div>
      <div class="tv-plane tv-plane-ground" style="transform:translateZ(-160px) scale(${fit(-160) * 1.18})"></div>
      <div class="tv-plane tv-plane-mist" style="transform:translateZ(-60px) scale(${fit(-60) * 1.18})"></div>
      <div class="tv-plane tv-plane-actor"></div>
      <div class="tv-plane tv-plane-hero" style="transform:translateZ(120px) scale(${fit(120)})"></div>
      <div class="tv-plane tv-plane-motes" style="transform:translateZ(90px) scale(${fit(90)})"></div>
      <div class="tv-plane tv-plane-near" style="transform:translateZ(230px) scale(${fit(230) * 1.16})"><i class="l"></i><i class="r"></i></div>
    </div></div>`;
    v.prepend(stage);
    const motes = stage.querySelector('.tv-plane-motes'), spec = MOTES[u] || MOTES[1];
    for (let i = 0; i < spec.n; i++) {
      const m = document.createElement('b'); m.className = 'tv-mote ' + spec.cls;
      const x = Math.random() * 100, y = 10 + Math.random() * 85, s = 0.5 + Math.random();
      Object.assign(m.style, {left: x + '%', top: y + '%', transform: `scale(${s})`});
      motes.append(m);
      if (!REDUCED()) m.animate([{translate: '0 0', opacity: 0}, {translate: `${(Math.random() - .5) * 60}px ${-20 - Math.random() * 50}px`, opacity: .9, offset: .5},
        {translate: `${(Math.random() - .5) * 90}px ${-50 - Math.random() * 80}px`, opacity: 0}],
        {duration: 5000 + Math.random() * 7000, delay: -Math.random() * 9000, iterations: Infinity, easing: 'ease-in-out'});
    }
    if (!REDUCED()) stage.querySelector('.tv-plane-mist').animate([{backgroundPosition: '0% 100%'}, {backgroundPosition: '100% 100%'}], {duration: 40000, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out'});
    return stage;
  }
  // The opponent's host (#idol) moves onto the actor plane; the GUI keeps its own reference to the element.
  function adopt() {
    const idol = document.getElementById('idol'), plane = built && built.querySelector('.tv-plane-actor');
    if (idol && plane && idol.parentElement !== plane) plane.append(idol);
  }
  function release() {
    const idol = document.getElementById('idol'), v = viewport();
    if (idol && v && idol.parentElement !== v) v.insertBefore(idol, v.querySelector(':scope > .title-card'));
  }
  // No drift (user, 2026-11-30: the background moved and twitched). The stage holds still; only motes move.
  function startDrift() {
    return;
    if (!built || REDUCED() || drift) return;
    drift = built.querySelector('.tv-cam-drift').animate([
      {transform: 'translate3d(0,0,0) rotateY(0deg) rotateX(0deg)'},
      {transform: 'translate3d(-1.6%,0.4%,12px) rotateY(1.4deg) rotateX(-0.4deg)', offset: .3},
      {transform: 'translate3d(1.2%,-0.3%,4px) rotateY(-1.2deg) rotateX(0.3deg)', offset: .7},
      {transform: 'translate3d(0,0,0) rotateY(0deg) rotateX(0deg)'}], {duration: 16000, iterations: Infinity, easing: 'ease-in-out'});
  }
  function sync() {
    const v = viewport(), u = Number(document.body.dataset.universe) || 0;
    const want = !!(v && u && ON(u) && !REDUCED());
    if (want && (!built || mode !== u)) {
      if (built) { release(); built.remove(); drift = null; }
      built = build(v, u); mode = u; document.body.dataset.stage = '25d';
      startDrift();
    } else if (!want && built) {
      release(); built.remove(); built = null; drift = null; mode = null; delete document.body.dataset.stage;
    }
    if (built) adopt();
  }

  // ---- camera beats ----
  const EASE = 'cubic-bezier(.45,0,.25,1)';
  function cam(frames, ms) {
    const c = built && built.querySelector('.tv-cam');
    if (!c || REDUCED()) return;
    c.animate(frames, {duration: ms, easing: EASE, composite: 'add'});
  }
  // No camera moves at all on beats (user, 2026-11-30: the dolly-in on a new opponent showed a black zooming frame; hits
  // showed a frame too). The camera only drifts slowly; every plane is oversized so no edge ever shows.
  const BEATS = {};
  document.addEventListener('tv-beat', e => { sync(); const f = BEATS[e.detail && e.detail.kind]; if (f) f(e.detail || {}); });

  // Pointer parallax on wide screens: the camera leans a little toward the pointer.
  let lean = null;
  // No pointer lean: each move restarted the lean from rest, so the background twitched (fixed 2026-11-30 by removing it).
  document.addEventListener('pointermove', e => {
    return;
    const v = viewport(); if (!built || !v || REDUCED() || e.pointerType !== 'mouse') return;
    const r = v.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    const t = built.querySelector('.tv-cam-drift').parentElement === built ? built : null;
    if (!t) return;
    if (lean) lean.cancel();
    lean = built.animate([{transform: `rotateY(${-x * 1.2}deg) rotateX(${y * .8}deg)`}], {duration: 600, fill: 'forwards', easing: 'ease-out'});
  });

  document.addEventListener('DOMContentLoaded', () => {
    const body = document.body;
    new MutationObserver(sync).observe(body, {attributes: true, attributeFilter: ['data-universe', 'data-phase']});
    const idol = document.getElementById('idol');
    if (idol) new MutationObserver(() => built && adopt()).observe(idol.parentElement || body, {childList: true});
    sync();
  });
  window.TVStage3D = Object.freeze({sync});
})();
