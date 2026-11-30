/* Guide to the play page (2026-11-29, user: players do not know what to click). It shows, one panel at a time, what
 * each part of the page is and how to use it: the scene, YOU | TURN | THEM, the hand, the keys and the typed line, the
 * working note and the Record. It explains the page only. It says nothing about what cards do, how opponents behave
 * or how to win; where it describes the game's own words (END, RESET, LEAVE, the working note) it repeats what the
 * game's prompt already says. Opens by itself once per playthrough, in the Universe 1 camp, when the game is first ready
 * for a move; GUIDE in the top bar opens it again. Esc or Skip closes it. */
(function () {
  'use strict';
  const KEY = 'tv-guide-v1';
  const zh = () => window.TVi18n && TVi18n.lang === 'zh';
  const STEPS = [
    {at: '#viewport',
     en: ['The scene', 'The Universe you are in. The tag in its corner says where you are: the camp, or which Episode and Encounter.'],
     zh: ['画面', '你所在的宇宙。画面角上的标签告诉你身在何处：营地（Camp），或第几世、第几场（Episode · Encounter）。']},
    {at: '#hud',
     en: ['You · Turn · Them', 'Your state, the turn number and your opponent’s state, as the game shows them. A value that changes is briefly highlighted.'],
     zh: ['你 · 回合 · 对手', '你的状态、回合数和对手的状态，以游戏显示的为准。数值变化时会短暂高亮。']},
    {at: '#choices',
     en: ['Your cards', 'Click a card to play it. Playing a card is the same as typing its name and pressing Enter.'],
     zh: ['手牌', '点一张牌就是打出它，和输入它的名字再按 Enter 完全一样。']},
    {at: '.console',
     en: ['Keys and typing', 'END (the dark key) ends your turn. In the camp, RESET starts the practice over and LEAVE leaves the camp. Instead of clicking, you can also type an operation name or a command in the line and press Enter.'],
     zh: ['按键与输入', 'END（深色的那个键）结束本回合。在营地里，RESET 重新开始练习，LEAVE 离开营地。不想点的话，也可以在输入行里输入操作名或指令，再按 Enter。']},
    {at: '#workNoteBox',
     en: ['Working note', 'A note to yourself during an Encounter. What you write here goes with your next move and replaces your previous note. It is shown to you at every step of the Encounter and cleared when the Encounter ends (at most 200 tokens; a longer note is cut).'],
     zh: ['工作便签', '一场战斗里写给自己的便签。这里写的内容会随你的下一步一起提交，并替换之前的便签；本场每一步都会显示给你，本场结束时清空（最多 200 个 token，超出的部分会被截掉）。']},
    {at: '.journal',
     en: ['Record', 'Everything the game tells you, in order. The newest entry is at the bottom; LATEST jumps to it. The box at the top shows the latest feedback.'],
     zh: ['记录', '游戏告诉你的一切，按时间排列。最新的在最下面，点“最新”可以跳过去。顶部的方框显示最近一次反馈。']},
    {at: null,
     en: ['Ready', 'That is all. GUIDE at the top shows this again. In the camp, press LEAVE when you are ready to go on.'],
     zh: ['出发', '就这些。顶部的“指引”可以随时再看一遍。在营地里准备好了，就按 LEAVE 出发。']},
  ];
  const UI = {en: {skip: 'Skip', back: 'Back', next: 'Next', done: 'Start', guide: 'Guide'},
              zh: {skip: '跳过', back: '上一步', next: '下一步', done: '开始', guide: '指引'}};
  const ui = k => UI[zh() ? 'zh' : 'en'][k];
  // Once per playthrough, in the Universe 1 camp (2026-11-30, user: the guide belongs in the camp). Remembered per run ID.
  const runKey = () => `${KEY}:${(window.TVLocal && TVLocal.runId && TVLocal.runId()) || 'local'}`;
  const seen = () => { try { return localStorage.getItem(runKey()) === 'done'; } catch (_) { return true; } };
  const markSeen = () => { try { localStorage.setItem(runKey(), 'done'); } catch (_) {} };
  const inCamp = () => /\bCamp\b/.test((document.querySelector('.tv-caption') || {}).textContent || '') && document.body.dataset.universe === '1';
  const visible = el => { if (!el || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4; };

  let root = null, dim = null, hole = null, card = null, steps = [], index = 0, opener = null;
  function build() {
    root = document.createElement('div');
    root.className = 'tv-guide'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'tvGuideTitle');
    root.innerHTML = '<div class="tv-guide-dim"></div><div class="tv-guide-hole"></div><div class="tv-guide-card"><p class="tv-guide-count"></p><h2 id="tvGuideTitle"></h2><p class="tv-guide-text"></p>'
      + '<div class="tv-guide-actions"><button type="button" class="tv-guide-skip"></button><span><button type="button" class="tv-guide-back"></button><button type="button" class="tv-guide-next"></button></span></div></div>';
    dim = root.querySelector('.tv-guide-dim'); hole = root.querySelector('.tv-guide-hole'); card = root.querySelector('.tv-guide-card');
    root.querySelector('.tv-guide-skip').onclick = close;
    root.querySelector('.tv-guide-back').onclick = () => go(index - 1);
    root.querySelector('.tv-guide-next').onclick = () => (index >= steps.length - 1 ? close() : go(index + 1));
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); root.querySelector('.tv-guide-next').click(); }
      else if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); go(index - 1); }
    });
    document.body.append(root);
  }
  // The page dims everywhere except the panel: a full-screen veil with the panel's rectangle cut out of it.
  function cut(l, t, r, b) {
    dim.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${t}px, ${l}px ${b}px, ${r}px ${b}px, ${r}px ${t}px, ${l}px ${t}px)`;
  }
  function place() {
    if (!root) return;
    const step = steps[index], target = step.at && document.querySelector(step.at);
    const W = innerWidth, H = innerHeight, pad = 6, gap = 14;
    const cw = Math.min(360, W - 24);
    card.style.width = cw + 'px';
    const ch = card.offsetHeight;
    let r = null;
    if (target && visible(target)) {
      const b = target.getBoundingClientRect();
      r = {left: Math.max(4, b.left - pad), top: Math.max(4, b.top - pad), right: Math.min(W - 4, b.right + pad), bottom: Math.min(H - 4, b.bottom + pad)};
    }
    if (!r) {                                    // no panel to point at: a soft centre, the card in the middle
      Object.assign(hole.style, {left: W / 2 + 'px', top: H / 2 + 'px', width: '0px', height: '0px'}); cut(W / 2, H / 2, W / 2, H / 2);
      Object.assign(card.style, {left: (W - cw) / 2 + 'px', top: Math.max(12, (H - ch) / 2) + 'px'});
      return;
    }
    Object.assign(hole.style, {left: r.left + 'px', top: r.top + 'px', width: (r.right - r.left) + 'px', height: (r.bottom - r.top) + 'px'});
    cut(r.left, r.top, r.right, r.bottom);
    const clampX = x => Math.min(W - cw - 12, Math.max(12, x)), clampY = y => Math.min(H - ch - 12, Math.max(12, y));
    const cx = clampX((r.left + r.right) / 2 - cw / 2);
    let pos;
    if (H - r.bottom >= ch + gap + 12) pos = {left: cx, top: r.bottom + gap};
    else if (r.top >= ch + gap + 12) pos = {left: cx, top: r.top - gap - ch};
    else if (r.left >= cw + gap + 12) pos = {left: r.left - gap - cw, top: clampY((r.top + r.bottom) / 2 - ch / 2)};
    else if (W - r.right >= cw + gap + 12) pos = {left: r.right + gap, top: clampY((r.top + r.bottom) / 2 - ch / 2)};
    else pos = {left: cx, top: clampY(H - ch - 16)};          // a tall panel on a small screen: the card sits over its lower part
    Object.assign(card.style, {left: pos.left + 'px', top: pos.top + 'px'});
  }
  function go(i) {
    index = Math.max(0, Math.min(steps.length - 1, i));
    const step = steps[index], text = step[zh() ? 'zh' : 'en'];
    root.querySelector('.tv-guide-count').textContent = `${index + 1} / ${steps.length}`;
    root.querySelector('#tvGuideTitle').textContent = text[0];
    root.querySelector('.tv-guide-text').textContent = text[1];
    root.querySelector('.tv-guide-skip').textContent = ui('skip');
    root.querySelector('.tv-guide-skip').hidden = index === steps.length - 1;
    const back = root.querySelector('.tv-guide-back'); back.textContent = ui('back'); back.hidden = index === 0;
    root.querySelector('.tv-guide-next').textContent = index === steps.length - 1 ? ui('done') : ui('next');
    const target = step.at && document.querySelector(step.at);
    if (target && target.scrollIntoView) target.scrollIntoView({block: 'nearest'});
    card.classList.remove('tv-guide-in'); void card.offsetWidth; card.classList.add('tv-guide-in');
    requestAnimationFrame(place);
    root.querySelector('.tv-guide-next').focus({preventScroll: true});
  }
  function open() {
    if (root) return;
    // In the arena the Record is a drawer, folded by default: point at its button instead.
    const arena = document.body.classList.contains('tv-arena') && document.body.dataset.panel !== 'open';
    const noteKey = document.body.classList.contains('tv-arena') && document.body.dataset.note !== 'open';
    // The arena spreads the panels over a full-window scene: point at the place tag, and at YOU and THEM separately.
    const ARENA = {
      '#viewport': [{at: '.tv-caption',
        en: ['Where you are', 'The tag at the upper left says where you are: the camp, or which Episode and Encounter. The world fills the screen; your opponent stands ahead of you, to the right.'],
        zh: ['身在何处', '左上角的标签告诉你身在何处：营地，或第几世、第几场。整个画面就是你所在的世界；对手站在你前方偏右。']}],
      '#hud': [
        {at: '.hud-you',
         en: ['You', 'Your state, as the game shows it, above the traveller. The turn number is at the top of the screen. A value that changes is briefly highlighted.'],
         zh: ['你', '你的状态，以游戏显示的为准，显示在旅人上方。回合数在屏幕顶部。数值变化时会短暂高亮。']},
        {at: '.hud-them',
         en: ['Them', 'Your opponent\u2019s name and state, as the game shows them.'],
         zh: ['对手', '对手的名字和状态，以游戏显示的为准。']}],
    };
    const arenaOn = document.body.classList.contains('tv-arena');
    steps = STEPS.flatMap(s => arenaOn && ARENA[s.at] ? ARENA[s.at] : [s]).map(s => noteKey && s.at === '#workNoteBox' ? {...s, at: '#tvNoteBtn',
      en: [s.en[0], s.en[1] + ' In this view it opens from NOTE above the keys.'],
      zh: [s.zh[0], s.zh[1] + '在这个画面里，点按键上方的\u201c便签\u201d打开。']} : s)
      .map(s => arena && s.at === '.journal' ? {...s, at: '#tvRecordBtn',
      en: [s.en[0], s.en[1] + ' In this view the Record is folded away: RECORD at the top opens it; the latest feedback also shows at the upper left.'],
      zh: [s.zh[0], s.zh[1] + '在这个画面里，记录平时收起：点顶部的\u201c记录\u201d打开；最近一次反馈也会显示在左上角。']} : s)
      .filter(s => !s.at || visible(document.querySelector(s.at)));
    if (steps.length < 2) return;
    opener = document.activeElement;
    build(); markSeen();
    document.body.classList.add('tv-guiding');
    go(0);
  }
  function close() {
    if (!root) return;
    root.remove(); root = null;
    document.body.classList.remove('tv-guiding');
    if (opener && opener.focus && document.contains(opener)) opener.focus({preventScroll: true});
  }
  addEventListener('resize', () => requestAnimationFrame(place));

  // GUIDE in the top bar, before EXPORT.
  function button() {
    const bar = document.querySelector('.topbar-actions');
    if (!bar || document.getElementById('tvGuide')) return;
    const b = document.createElement('button');
    b.id = 'tvGuide'; b.type = 'button'; b.className = 'key tv-button'; b.textContent = ui('guide');
    b.onclick = open;
    bar.prepend(b);
  }
  // First time the game waits for a move, with nothing else on screen (no consent page, no door, no reveal, no sheet).
  function ready() {
    const b = document.body;
    if (b.dataset.phase !== 'act' || b.classList.contains('tv-reveal') || b.dataset.sheet) return false;
    const welcome = document.getElementById('demoWelcome'), door = document.getElementById('threshold');
    if ((welcome && !welcome.hidden) || (door && !door.hidden)) return false;
    return visible(document.getElementById('choices')) || visible(document.getElementById('commands'));
  }
  let timer = null;
  function check() {
    button();
    if (seen() || root || timer) return;
    if (!ready()) return;
    // The caption may say "Camp" a moment after the first screen: look again for a few seconds.
    let tries = 0;
    const look = () => { timer = null; if (seen() || root || !ready()) return; if (inCamp()) open(); else if (++tries < 8) timer = setTimeout(look, 500); };
    timer = setTimeout(look, 900);   // let the panels settle first
  }
  document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(check).observe(document.body, {attributes: true, attributeFilter: ['data-phase', 'class', 'data-sheet'], subtree: false});
    const door = document.getElementById('threshold'), welcome = document.getElementById('demoWelcome');
    for (const el of [door, welcome]) if (el) new MutationObserver(check).observe(el, {attributes: true, attributeFilter: ['hidden']});
    check();
  });
  window.TVGuide = Object.freeze({open, close});
})();
