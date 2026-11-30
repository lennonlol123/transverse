/* Arena layout (2026-11-30, user: "no dock box, no card box: an immersive battle like a modern turn-based RPG —
 * the traveller bottom-left, the opponent upper-right, the hand laid out next to the traveller, each side's values
 * beside it, the notes on the right, pinned or folded away"). The CSS (skin-adapter.css, "Arena") places the GUI's
 * own panels over a full-window scene; this file adds what CSS cannot: the traveller on the stage, the fan of the
 * hand, and the Record drawer (folded by default; its state kept in this browser). Wide screens only (>= 900 x 560); phones
 * keep the one-column layout. */
(function () {
  'use strict';
  const KEY = 'tv-panel';
  const wide = () => matchMedia('(min-width: 900px) and (min-height: 560px)').matches;
  const REDUCED = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('tv-reduced');
  const zh = () => window.TVi18n && TVi18n.lang === 'zh';

  // ---- the Record drawer (2026-11-30, user: "the Record should be a button I open myself, folded away the rest of
  // the time"): RECORD in the top bar opens it over the scene from the right; ›, Esc or RECORD again folds it. Folded is
  // the default. While folded, the latest feedback floats at the upper left, and a dot on RECORD marks new entries.
  const panelState = () => { try { return localStorage.getItem(KEY) === 'open' ? 'open' : 'closed'; } catch (_) { return 'closed'; } };
  function setPanel(state) {
    document.body.dataset.panel = state;
    try { localStorage.setItem(KEY, state); } catch (_) {}
    const btn = document.getElementById('tvRecordBtn');
    if (btn) { btn.setAttribute('aria-expanded', String(state === 'open')); if (state === 'open') btn.classList.remove('tv-has-new'); }
    if (state === 'open') { const t = document.getElementById('transcript'); if (t) t.scrollTop = t.scrollHeight; }
  }
  function panelControls() {
    const latest = document.getElementById('scrollLatest');
    if (latest && !document.getElementById('tvPanelFold')) {
      const b = document.createElement('button');
      b.id = 'tvPanelFold'; b.type = 'button'; b.className = 'key small tv-button tv-panel-fold';
      b.setAttribute('aria-label', zh() ? '收起记录' : 'Fold the Record away'); b.textContent = '\u203A';
      b.onclick = () => setPanel('closed');
      latest.after(b);
    }
    const bar = document.querySelector('.topbar-actions');
    if (bar && !document.getElementById('tvRecordBtn')) {
      const r = document.createElement('button');
      r.id = 'tvRecordBtn'; r.type = 'button'; r.className = 'key tv-button tv-record-btn'; r.textContent = zh() ? '记录' : 'Record';
      r.setAttribute('aria-controls', 'transcript');
      r.onclick = () => setPanel(document.body.dataset.panel === 'open' ? 'closed' : 'open');
      bar.prepend(r);
    }
    setPanel(document.body.dataset.panel || panelState());
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('tv-arena') && document.body.dataset.panel === 'open' && !document.querySelector('.tv-guide')) setPanel('closed');
  });
  function watchRecord() {
    const t = document.getElementById('transcript');
    if (!t) return;
    new MutationObserver(m => {
      if (document.body.dataset.panel === 'open') return;
      if (m.some(x => [...x.addedNodes].some(n => n.nodeType === 1 && n.classList.contains('transcript-item')))) {
        const btn = document.getElementById('tvRecordBtn'); if (btn) btn.classList.add('tv-has-new');
      }
    }).observe(t, {childList: true});
  }

  // ---- the working note (2026-11-30, user: the always-open note was in the way): NOTE above the keys opens a small
  // sheet just above them; NOTE again, Esc or a click elsewhere closes it. A dot on NOTE when the note holds text.
  function noteControls() {
    const consoleEl = document.querySelector('.console');
    if (!consoleEl || document.getElementById('tvNoteBtn')) return;
    const b = document.createElement('button');
    b.id = 'tvNoteBtn'; b.type = 'button'; b.className = 'key tv-button tv-note-btn';
    b.textContent = zh() ? '便签' : 'Note'; b.setAttribute('aria-controls', 'workNote'); b.setAttribute('aria-expanded', 'false');
    b.onclick = e => { e.stopPropagation(); setNote(document.body.dataset.note === 'open' ? '' : 'open'); };
    consoleEl.prepend(b);
    const area = document.getElementById('workNote');
    if (area) area.addEventListener('input', noteDot);
  }
  function setNote(state) {
    if (state) document.body.dataset.note = state; else delete document.body.dataset.note;
    const b = document.getElementById('tvNoteBtn'); if (b) b.setAttribute('aria-expanded', String(state === 'open'));
    if (state === 'open') { const area = document.getElementById('workNote'); if (area) setTimeout(() => area.focus({preventScroll: true}), 30); }
    noteDot();
  }
  function noteDot() {
    const b = document.getElementById('tvNoteBtn'), area = document.getElementById('workNote');
    if (b) b.classList.toggle('tv-has-new', !!(area && area.value.trim()));
  }
  document.addEventListener('click', e => {
    if (document.body.dataset.note !== 'open') return;
    if (e.target.closest && (e.target.closest('#workNoteBox') || e.target.closest('#tvNoteBtn'))) return;
    setNote('');
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.dataset.note === 'open') setNote(''); });

  // ---- labels for the two parts of the Record (2026-11-30, user: the upper and lower parts were hard to tell apart) ----
  function recordLabels() {
    const fb = document.getElementById('context'), tr = document.getElementById('transcript');
    const L = zh() ? {fb: '最新反馈', tr: '完整记录 · 最新的在最下面'} : {fb: 'Latest feedback', tr: 'Full record · newest at the bottom'};
    if (fb && fb.dataset.label !== L.fb) fb.dataset.label = L.fb;
    if (tr && tr.dataset.label !== L.tr) tr.dataset.label = L.tr;
  }

  // ---- the hand as a fan ----
  function fan() {
    const cards = [...document.querySelectorAll('#choices > .choice')];
    const n = cards.length;
    cards.forEach((c, i) => {
      const t = n > 1 ? i / (n - 1) - .5 : 0;               // -0.5 .. 0.5
      c.style.setProperty('--fan-r', (t * Math.min(16, 4 * n)).toFixed(2) + 'deg');
      c.style.setProperty('--fan-y', (Math.abs(t) * Math.abs(t) * 46).toFixed(1) + 'px');
      c.style.setProperty('--fan-z', String(i));
    });
  }

  // ---- the traveller on the stage ----
  function traveller() {
    const v = document.getElementById('viewport');
    if (!v) return null;
    let hero = document.getElementById('tvHero');
    const host = v.querySelector('.tv-plane-hero') || v.querySelector('.tv-stage3d .tv-cam') || v;
    if (!hero) {
      hero = document.createElement('div'); hero.id = 'tvHero'; hero.className = 'tv-hero'; hero.setAttribute('aria-hidden', 'true');
      hero.innerHTML = '<div class="tv-hero-act"><img src="art/traveller.webp" alt=""></div>';
      if (!REDUCED()) hero.querySelector('img').animate([{transform: 'translateY(0) scaleY(1)'}, {transform: 'translateY(-0.6%) scaleY(1.012)'}, {transform: 'translateY(0) scaleY(1)'}],
        {duration: 3400, iterations: Infinity, easing: 'ease-in-out'});
    }
    if (hero.parentElement !== host) host.append(hero);
    return hero;
  }
  // The traveller answers the beats: a step forward when a card is played or lands, a recoil and a red flash when hurt.
  document.addEventListener('tv-beat', e => {
    if (!document.body.classList.contains('tv-arena')) return;
    const hero = traveller(); if (!hero || REDUCED()) return;
    const box = hero.querySelector('.tv-hero-act'), k = e.detail && e.detail.kind;
    if (k === 'act' || k === 'hurt' || k === 'fall') {
      box.animate([{transform: 'none'}, {transform: 'translateX(6%) translateY(-1%) rotate(2deg)', offset: .35}, {transform: 'none'}], {duration: 420, easing: 'cubic-bezier(.45,0,.25,1)', composite: 'add'});
    } else if (k === 'strike') {
      setTimeout(() => {
        box.animate([{transform: 'none', filter: 'none'}, {transform: 'translateX(-5%) rotate(-4deg)', filter: 'brightness(1.8) sepia(1) saturate(4) hue-rotate(-30deg)', offset: .2},
          {transform: 'translateX(-2%) rotate(-1deg)', filter: 'none', offset: .6}, {transform: 'none', filter: 'none'}], {duration: 600, easing: 'ease-out', composite: 'add'});
      }, e.detail.quick ? 210 : 340);
    }
  });

  function sync() {
    document.body.classList.toggle('tv-arena', wide());
    panelControls(); noteControls(); noteDot(); recordLabels();
    if (wide()) { traveller(); fan(); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    const choices = document.getElementById('choices');
    watchRecord();
    const tr = document.getElementById('transcript'); if (tr) new MutationObserver(noteDot).observe(tr, {childList: true});
    if (choices) new MutationObserver(fan).observe(choices, {childList: true});
    new MutationObserver(() => { if (wide()) traveller(); }).observe(document.body, {attributes: true, attributeFilter: ['data-universe', 'data-stage']});
    addEventListener('resize', sync);
    sync();
  });
  window.TVArena = Object.freeze({setPanel});
})();
