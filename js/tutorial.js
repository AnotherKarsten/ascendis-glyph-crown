// Ascendis: Glyph Crown – Einführung mit Beraterin Admiralin Kade:
// 1. Kurzstart: wenige Schritte in Runde 1 (Planet, Bauen, Forschen, Späher, Zug beenden).
// 2. Tipps zur rechten Zeit: Kade erklärt ein Thema erst, wenn es dran ist (erste Forschungsstufe, Piraten, Warnungen …).
// 3. Pfad „Nächster Schritt“: unten links steht immer genau ein nahes Ziel mit Belohnung (Regeln in path.js).
(function () {
  const T = (k, p) => ST.T(k, p);

  // manual: Weiter-Knopf; done: Bedingung, die den Schritt abschließt
  const STEPS = [
    { id: 'welcome', manual: true },
    { id: 'planet', manual: true, hl: '#side, .nav-home', before: () => { ST.UI.planetTab = 'overview'; openHome(); } },
    { id: 'sysview', hl: '#map, .sys-star.sv-open', before: () => { ST.UI.planetTab = 'overview'; openHome(); }, done: () => !!ST.Tutorial.flags.sysview },
    { id: 'build', hl: '.ptab[data-tab=build], [data-action=build][data-b=mine], [data-action=build][data-b=farm]', before: () => { ST.UI.planetTab = 'overview'; openHome(); }, done: s => { const h = s.planets[s.factions[0].home]; return h && h.queue.length > 0; } },
    { id: 'research', hl: '#btn-research', before: () => ST.UI.closeModal(), done: s => ST.Tutorial.flags.research },
    { id: 'researchPick', manual: true, hl: '.tree' },
    { id: 'scout', hl: '[data-action=dest-mode]', before: () => { ST.UI.closeModal(); selectFleet('scout'); }, done: s => s.fleets.some(f => f.owner === 0 && f.dest != null) },
    { id: 'endturn', hl: '#btn-end-turn', done: s => s.turn >= 2 },
  ];

  // Tipps zur rechten Zeit: when(s) sagt, ob das Thema jetzt dran ist. Die Schritte des Pfads bringen ihren eigenen Tipp (p_<id>).
  const guideOn = () => !ST.HomeUI || ST.HomeUI.guideOn();
  const HINTS = [
    { id: 'path', when: s => s.turn >= 2 },
    { id: 'sciences', when: s => Object.values(s.factions[0].research.levels).some(v => v > 0) },
    { id: 'battle', go: 'battery', when: s => !!s.factions[0].raid || (s.reports || []).some(r => r.a === 0 || r.d === 0) },
    { id: 'attention', when: s => s.turn >= 4 && ST.Attention && ST.Attention.all(s).some(x => x.issues.some(i => i.id !== 'idle')) },
    { id: 'goals', when: s => (s.factions[0].rank || 0) >= 1 },
    { id: 'news', when: () => ST.UI.newsShowTurn != null },
    { id: 'hidden', when: s => s.settings.hidden && s.factions[0].research.levels.sensors >= 3 },
    { id: 'comm', when: s => !guideOn() && s.turn >= 2 },
    { id: 'empireHint', when: s => !guideOn() && ST.Home && ST.Home.windowOpen(s.factions[0]) },
    { id: 'rivals', when: s => !guideOn() && s.factions[0].contacts.length > 0 },
    { id: 'chronicle', when: s => !guideOn() && s.story && s.story.briefed != null },
    { id: 'pathDone', when: s => ST.Path && ST.Path.finished(s.factions[0]) },
  ];

  const TU = { flags: {}, el: null, portrait: null, pathEl: null };

  function openHome() {
    const s = ST.Main.state; const h = s.planets[s.factions[0].home];
    if (h && h.owner === 0) { ST.UI.view = { type: 'planet', id: h.id }; ST.Render.R.sel = { type: 'system', id: h.systemId }; ST.UI.renderSide(); ST.Main.paintShipIcons(document.getElementById('side')); }
  }
  function selectFleet(kind) {
    const s = ST.Main.state;
    const fl = s.fleets.find(f => f.owner === 0 && f.ships[kind] > 0 && f.dest == null) || s.fleets.find(f => f.owner === 0 && f.ships[kind] > 0);
    if (!fl) return false;
    ST.UI.view = { type: 'fleet', id: fl.id }; ST.Render.R.sel = { type: 'fleet', id: fl.id };
    const sy = s.systems[fl.systemId]; if (sy && ST.Render.centerOn) ST.Render.centerOn(sy.x, sy.y);
    ST.UI.refresh(); ST.Main.paintShipIcons(document);
    return true;
  }
  // „Zeigen“: führt zur passenden Stelle und hebt sie kurz hervor
  const GO = {
    build: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build]'; },
    research: () => { ST.UI.openResearch(); return '.tree'; },
    lag: () => { const s = state(), t = s.tutorial, lg = t.lagInfo && t.lagInfo[t.q[0] || ''] || Object.values(t.lagInfo || {}).pop(); if (!lg) { ST.UI.openResearch(); return '.tree'; } ST.UI.openResearch(); return `[data-action=set-research][data-b=${lg.b}]`; },
    sensors: () => { ST.UI.openResearch(); return '.tree'; },
    scout: () => { ST.UI.closeModal(); selectFleet('scout'); return '[data-action=dest-mode]'; },
    chamber: () => { ST.UI.planetTab = 'overview'; openHome(); return '.chamber-card'; },
    tasks: () => { ST.UI.planetTab = 'overview'; openHome(); return '.tasks-card'; },
    yard: () => { ST.UI.planetTab = 'ships'; openHome(); return '[data-action=build-ship]'; },
    battery: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=battery]'; },
    radar: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=radar]'; },
    spaceport: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=spaceport]'; },
    colony: () => { ST.UI.closeModal(); selectFleet('colony'); return '[data-action=colonize]'; },
  };
  function go(key) {
    const fn = GO[key]; if (!fn) return;
    if (key !== 'research' && key !== 'sensors' && key !== 'lag') ST.UI.closeModal();
    const sel = fn();
    setTimeout(() => flash(sel), 120);
  }
  function flash(sel) {
    const el = sel && document.querySelector(sel);
    if (!el) return;
    el.classList.add('tut-hl'); if (el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => el.classList.remove('tut-hl'), 5000);
  }

  function state() { return ST.Main.state; }
  function cur() { const s = state(); return s && s.tutorial && s.tutorial.active ? STEPS[s.tutorial.step] : null; }
  const tips = s => !!(s && s.tutorial && !s.tutorial.tipsOff);

  function start(s) { s.tutorial = { active: true, step: 0, seen: {}, q: [] }; TU.flags = {}; render(); }
  // Einführung beenden: Kurzstart und Tipps sind aus; das ? am Pfad zeigt den Tipp zum aktuellen Ziel trotzdem
  function stop() { const s = state(); if (s && s.tutorial) { s.tutorial.active = false; s.tutorial.tipsOff = true; s.tutorial.q = []; } clearHighlight(); if (TU.el) TU.el.remove(); TU.el = null; }
  function tipsOff() { const s = state(); if (s && s.tutorial) { s.tutorial.tipsOff = true; s.tutorial.q = []; } closeBox(); update(); }
  function next() {
    const s = state(); if (!s || !s.tutorial) return;
    s.tutorial.step++;
    if (s.tutorial.step >= STEPS.length) { s.tutorial.active = false; closeBox(); ST.UI.toast(T('tutDone'), 'good'); update(); return; }
    const st = STEPS[s.tutorial.step];
    if (st.before) st.before();
    ST.Audio && ST.Audio.sfx('select');
    render();
  }

  // ---------- Tipps zur rechten Zeit ----------
  const LAGGOAL = { observatory: 'lagGoal_observatory', window: 'lagGoal_window', port: 'lagGoal_colony', colonyShip: 'lagGoal_colony' };
  function hintText(id) {
    const s = state(), f = s && s.factions[0];
    if (id.startsWith('lag_')) {
      const lg = (ST.Path && ST.Path.lagging(s, f)) || (s.tutorial.lagInfo && s.tutorial.lagInfo[id]);
      if (!lg) return '';
      return T('tut_lag', { need: `<b>${T('t_' + lg.b)} ${lg.n}</b>`, goal: T(LAGGOAL[lg.step] || 'lagGoal_colony'), by: lg.by });
    }
    if (f && ST.Home && (id === 'p_port' || id === 'p_colonyShip')) return T('tut_' + id) + ' ' + ST.HomeUI.colonyNext(s, f);
    if (f && id === 'p_observatory' && G().lvl(f, 'sensors') >= ((ST.DATA.BUILDINGS.radar.req || {}).sensors || 0)) return T('tut_p_observatoryReady');
    return T('tut_' + id);
  }
  const G = () => ST.Game;
  function queueHints(s) {
    const t = s.tutorial; t.seen = t.seen || {}; t.q = t.q || [];
    const add = id => { if (!t.seen[id] && !t.q.includes(id)) t.q.push(id); };
    for (const h of HINTS) { try { if (h.when(s)) add(h.id); } catch (e) { /* Thema noch nicht vorhanden */ } }
    const c = ST.Path && ST.Path.current(s, s.factions[0]);
    if (c && c.ready) add('p_' + c.st.id);
    // An der nötigen Forschung vorbeigeforscht: Kade sagt es einmal je Ziel
    const lg = ST.Path && ST.Path.lagging(s, s.factions[0]);
    if (lg) { const id = 'lag_' + lg.b + lg.n; t.lagInfo = t.lagInfo || {}; t.lagInfo[id] = lg; add(id); }
  }
  function hintGo(id) { if (id.startsWith('lag_')) return 'lag'; if (id.startsWith('p_')) { const st = ST.Path.STEPS.find(x => 'p_' + x.id === id); return st && st.go; } const h = HINTS.find(x => x.id === id); return h && h.go; }
  function showHint(s) {
    const id = s.tutorial.q[0]; if (!id) return false;
    if (TU.el && TU.el.dataset.hint === id) return true;
    ensureBox(); TU.el.dataset.hint = id;
    // Neuer Tipp: kurz hereingleiten und dreimal aufleuchten, dazu ein leiser Ton, damit er nicht untergeht
    TU.el.classList.remove('tut-new'); void TU.el.offsetWidth; TU.el.classList.add('tut-new');
    ST.Audio && ST.Audio.sfx('tip');
    const g = hintGo(id);
    TU.el.innerHTML = `
      <canvas class="tut-portrait" width="88" height="104"></canvas>
      <div class="tut-body">
        <div class="tut-head"><b>${T('advisorName')}</b><span class="sub">${ST.icon('help')} ${T('tutTip')}</span></div>
        <div class="tut-text">${hintText(id)}</div>
        <div class="tut-actions">
          <button class="btn primary small" data-tut="ok">${T('tutOk')}</button>
          ${g ? `<button class="btn small" data-tut="go">${ST.icon('next')} ${T('pathGo')}</button>` : ''}
          <span class="grow"></span>
          <button class="link" data-tut="off">${T('tutTipsOff')}</button>
        </div>
      </div>`;
    TU.el.querySelectorAll('[data-tut]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const k = b.dataset.tut;
      if (k === 'off') return tipsOff();
      s.tutorial.seen[id] = s.turn; s.tutorial.q.shift(); s.tutorial.forced = null; closeBox();
      if (k === 'go') go(g);
      update();
    });
    TU.portrait = TU.el.querySelector('canvas');
    ST.Audio && ST.Audio.sfx('select');
    return true;
  }
  function closeBox() { if (TU.el) TU.el.remove(); TU.el = null; clearHighlight(); }
  const busy = () => (ST.Main && ST.Main.turnRunning) || !!document.querySelector('#modal-root .modal');

  // ---------- Pfad „Nächster Schritt“: kleine Karte unten links ----------
  function rewardChips(r) { return Object.entries(r).map(([k, v]) => `<span class="pb-rw">${ST.icon(k === 'credits' ? 'credits' : k)}+${v}</span>`).join(''); }
  function renderPath(s) {
    const f = s && s.factions && s.factions[0];
    const c = f && ST.Path && !ST.Path.finished(f) ? ST.Path.current(s, f) : null;
    const show = c && !(s.tutorial && s.tutorial.active) && !TU.el && !s.over;
    if (!show) { if (TU.pathEl) { TU.pathEl.remove(); TU.pathEl = null; } return; }
    if (!TU.pathEl) { TU.pathEl = document.createElement('div'); TU.pathEl.id = 'path-box'; document.getElementById('main').appendChild(TU.pathEl); }
    const key = [c.idx, c.cur, c.goal, c.ready].join('|');
    if (TU.pathEl.dataset.key === key) return;
    const fresh = TU.pathEl.dataset.idx != null && +TU.pathEl.dataset.idx !== c.idx;
    TU.pathEl.dataset.key = key; TU.pathEl.dataset.idx = c.idx;
    const txt = c.ready ? T('psT_' + c.st.id) : T('pathWait');
    TU.pathEl.innerHTML = `<div class="pb-ico">${ST.icon(c.st.icon)}</div>
      <div class="pb-body"><div class="pb-kick">${T('pathKicker')} <span>${c.idx + 1}/${c.n}</span></div>
        <b class="pb-name" data-tip="${txt}">${T('ps_' + c.st.id)}</b>
        <div class="pb-meta"><span class="pb-bar"><i style="width:${Math.round(100 * c.cur / c.goal)}%"></i></span><span class="pb-num">${c.cur}/${c.goal}</span>${rewardChips(c.st.reward)}</div></div>
      <div class="pb-btns"><button class="btn small" data-path="go" ${c.ready ? '' : 'disabled'}>${ST.icon('next')} ${T('pathGo')}</button><button class="btn small icon" data-path="help">${ST.icon('help')}</button></div>`;
    TU.pathEl.querySelector('[data-path=go]').onclick = e => { e.stopPropagation(); go(c.st.go); };
    TU.pathEl.querySelector('[data-path=help]').onclick = e => {
      e.stopPropagation();
      const t = s.tutorial || (s.tutorial = { active: false, step: STEPS.length, seen: {}, q: [] });
      t.seen = t.seen || {}; t.forced = 'p_' + c.st.id; t.q = [t.forced].concat((t.q || []).filter(x => x !== t.forced)); delete t.seen[t.forced];
      update();
    };
    if (fresh) { TU.pathEl.classList.remove('pb-new'); void TU.pathEl.offsetWidth; TU.pathEl.classList.add('pb-new'); }
  }

  // Wird nach jeder Aktualisierung der Oberfläche aufgerufen
  function update() {
    const s = state(); if (!s) return;
    if (s.prolog && !s.prolog.done) return;
    const st = cur();
    if (st) { if (st.done && st.done(s)) { next(); return; } if (!TU.el || TU.el.dataset.hint) render(); else highlight(st.hl); renderPath(s); return; }
    const forced = s.tutorial && s.tutorial.forced;
    if (tips(s) || forced) {
      if (!busy()) { if (tips(s)) queueHints(s); if (!showHint(s) && TU.el) closeBox(); }
    } else if (TU.el) closeBox();
    renderPath(s);
  }

  function ensureBox() { if (!TU.el) { TU.el = document.createElement('div'); TU.el.id = 'tutorial'; document.body.appendChild(TU.el); } }
  function render() {
    const s = state(); const st = cur();
    if (!st) return;
    ensureBox(); delete TU.el.dataset.hint;
    const idx = s.tutorial.step;
    TU.el.innerHTML = `
      <canvas class="tut-portrait" width="88" height="104"></canvas>
      <div class="tut-body">
        <div class="tut-head"><b>${T('advisorName')}</b><span class="sub">${T('tutStep', { a: idx + 1, b: STEPS.length })}</span></div>
        <div class="tut-text">${T('tut_' + st.id + (st.id === 'welcome' && s.prolog && s.prolog.done && !s.prolog.skipped ? 'P' : ''))}</div>
        <div class="tut-actions">
          ${st.manual ? `<button class="btn primary small" data-tut="next">${T('tutNext')}</button>` : `<span class="tut-wait">${ST.icon('goal')} ${T('tutWaiting')}</span>`}
          <span class="grow"></span>
          <button class="link" data-tut="stop">${T('tutSkip')}</button>
        </div>
      </div>`;
    TU.el.querySelectorAll('[data-tut]').forEach(b => b.onclick = e => { e.stopPropagation(); b.dataset.tut === 'next' ? next() : (stop(), update()); });
    TU.portrait = TU.el.querySelector('canvas');
    highlight(st.hl);
  }
  function clearHighlight() { document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl')); }
  function highlight(sel) {
    clearHighlight();
    if (!sel) return;
    // Je Teil der Liste das erste Element hervorheben (z. B. Knopf und Karte zugleich)
    sel.split(',').map(x => document.querySelector(x.trim())).filter(Boolean).forEach((el, i) => { const fresh = !el.classList.contains('tut-hl-seen'); el.classList.add('tut-hl', 'tut-hl-seen'); if (!i && fresh && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
  }
  function drawPortrait(t) {
    if (!TU.portrait || !TU.portrait.isConnected) return;
    const c = TU.portrait, dpr = window.devicePixelRatio || 1;
    if (!c.dataset.w) { c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; c.width *= dpr; c.height *= dpr; }
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ST.Portraits.draw(ctx, +c.dataset.w, +c.dataset.h, 'human', '#4da3ff', t, { advisor: true });
  }
  // Nach dem Laden eines Spielstands: Kästen neu aufbauen
  function reset() { TU.el = null; if (TU.pathEl) TU.pathEl.remove(); TU.pathEl = null; }

  Object.assign(TU, { STEPS, HINTS, start, stop, next, update, drawPortrait, go, reset, active: () => !!cur() });
  ST.Tutorial = TU;
})();
