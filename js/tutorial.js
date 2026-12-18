// Ascendis: Glyph Crown – Einführung mit Beraterin Admiralin Kade:
// 1. Kurzstart: wenige Schritte in Runde 1 (Planet, Bauen, Forschen, Späher, Zug beenden).
// 2. Tipps zur rechten Zeit: Kade erklärt ein Thema erst, wenn es dran ist (erste Forschungsstufe, Piraten, Warnungen …).
// 3. Pfad „Nächster Schritt“: unten links steht immer genau ein nahes Ziel mit Belohnung (Regeln in path.js).
(function () {
  const T = (k, p) => ST.T(k, p);

  // manual: Weiter-Knopf; done: Bedingung, die den Schritt abschließt
  // show: stellt die passende Ansicht her (beim Start des Schritts und über „Zeigen“); hl: was hervorgehoben wird; scroll: wohin gescrollt wird
  const STEPS = [
    { id: 'welcome', manual: true, show: () => { ST.UI.closeModal(); mapView(homeSys()); } },
    { id: 'planet', manual: true, hl: '.alloc-box, .nav-home', show: () => { ST.UI.closeModal(); ST.UI.planetTab = 'overview'; openHome(); } },
    { id: 'sysview', hl: '#map, .sys-star.sv-open', show: () => { ST.UI.closeModal(); ST.UI.planetTab = 'overview'; mapView(homeSys()); openHome(); }, done: () => !!ST.Tutorial.flags.sysview },
    { id: 'build', hl: '.ptab[data-tab=build], [data-action=build][data-b=mine], [data-action=build][data-b=farm]', show: () => { ST.UI.closeModal(); if (ST.UI.planetTab !== 'build') ST.UI.planetTab = 'overview'; openHome(); }, done: s => { const h = s.planets[s.factions[0].home]; return h && h.queue.length > 0; } },
    { id: 'research', hl: '#btn-research', show: () => ST.UI.closeModal(), done: s => ST.Tutorial.flags.research },
    { id: 'researchPick', manual: true, hl: '.research-modal .res-status', show: () => { if (!document.querySelector('#modal-root .research-modal')) ST.UI.openResearch(); } },
    { id: 'scout', hl: '[data-action=dest-mode]', show: () => { ST.UI.closeModal(); selectFleet('scout'); }, done: s => s.fleets.some(f => f.owner === 0 && f.dest != null) },
    { id: 'endturn', hl: '#btn-end-turn', show: () => { ST.UI.closeModal(); mapView(); }, done: s => s.turn >= 2 },
  ];

  // Tipps zur rechten Zeit: when(s) sagt, ob das Thema jetzt dran ist. Die Schritte des Pfads bringen ihren eigenen Tipp (p_<id>).
  const guideOn = () => !ST.HomeUI || ST.HomeUI.guideOn();
  // Erst nach einem eigenen Flug und nur dann, wenn zwei weitere Ziele möglich sind.
  function routeFleet(s) {
    if (s.over || (s.factions[0].visited || []).length < 2) return null;
    const free = s.fleets.filter(f => f.owner === 0 && f.systemId != null && f.dest == null);
    return free.sort((a, b) => Number(!!b.ships.scout) - Number(!!a.ships.scout)).find(fl => {
      let count = 0;
      return s.systems.some(sys => sys.id !== fl.systemId && ST.Home.inSky(s, 0, sys.id) &&
        ST.Game.inRange(s, 0, sys) && ++count === 2);
    });
  }
  const empireReady = s => !guideOn() || !!s.guide?.menus?.empire;
  const colonies = s => s.planets.filter(p => p.owner === 0).length;
  const freeFleets = s => s.fleets.filter(f => f.owner === 0 && f.systemId != null && f.dest == null);
  function assemblyFleet(s) {
    const free = freeFleets(s);
    return free.find(fl => ST.Game.fleetShipCount(fl) > 1 && free.some(f => f !== fl && f.systemId === fl.systemId));
  }
  // Ein selbst genutztes Bedienelement braucht keine spätere Erklärung.
  function used(s, id, dismissed = false) {
    const t = s?.tutorial;
    if (!t) return;
    if (!dismissed && !t.seen?.[id] && !t.q?.includes(id)) t.independent = Math.min(3,(t.independent || 0)+1);
    (t.seen ||= {})[id] = s.turn;
    if (t.q?.includes(id)) t.q = t.q.filter(x => x !== id);
    if (t.forced === id) t.forced = null;
    if (TU.el?.dataset.hint === id) closeBox();
  }
  const HINTS = [
    { id: 'defenseMap', go: 'defenseMap', live: true, when: s => !!ST.Defense.example(s) },
    { id: 'path', go: 'path', when: s => s.turn >= 2 },
    { id: 'landed', go: 'colony', live: true, when: s => colonies(s) === 1 && !!ST.Expansion.ready(s) },
    { id: 'sciences', go: 'research', when: s => Object.values(s.factions[0].research.levels).some(v => v > 0) },
    { id: 'battle', go: 'battery', when: s => !!s.factions[0].raid || (s.reports || []).some(r => r.a === 0 || r.d === 0) },
    { id: 'situation', go: 'situation', live: true, when: s => s.turn >= 4 && !ST.Render.R.focus &&
      (colonies(s) >= 2 || s.factions[0].explored.length >= 3) &&
      (ST.Attention.all(s).some(x => x.issues.some(i => i.id !== 'idle')) || !!ST.Expansion.example(s) || !!ST.Situation.shortages(s,true).length) },
    { id: 'supply', go: 'supply', live: true, when: s => s.turn >= 5 && !ST.Render.R.focus &&
      colonies(s) >= 2 && !!ST.Situation.shortages(s,true).length },
    { id: 'attention', go: 'attention', live: true, when: s => s.turn >= 4 && ST.Attention && ST.Attention.all(s).some(x => x.issues.some(i => i.id !== 'idle')) },
    { id: 'goals', go: 'goals', when: s => (s.factions[0].rank || 0) >= 1 },
    { id: 'news', when: () => ST.UI.newsShowTurn != null },
    { id: 'hidden', when: s => s.settings.hidden && s.factions[0].research.levels.sensors >= 3 },
    { id: 'comm', go: 'comm', when: s => !guideOn() && (s.mail || []).length > 0 },
    { id: 'empireHint', go: 'empire', when: s => !guideOn() && ST.Home && ST.Home.windowOpen(s.factions[0]) },
    { id: 'rivals', go: 'rivals', when: s => !guideOn() && s.factions[0].contacts.length > 0 },
    { id: 'chronicle', go: 'chronicle', when: s => !guideOn() && s.story && s.story.briefed != null },
    { id: 'route', go: 'route', live: true, when: s => !s.tutorial.seen?.route && !!routeFleet(s) },
    { id: 'wear', go: 'wear', live: true, when: s => empireReady(s) &&
      s.fleets.some(f => f.owner === 0 && ST.Game.fleetWear(f) >= 70) },
    { id: 'production', go: 'production', live: true, when: s => empireReady(s) && colonies(s) >= 2 },
    { id: 'shared', go: 'shared', live: true, when: s => empireReady(s) &&
      s.factions[0].visited?.length > 1 && freeFleets(s).length >= 2 },
    { id: 'templates', go: 'templates', live: true, when: s => empireReady(s) && colonies(s) >= 3 },
    { id: 'assembly', go: 'assembly', live: true, when: s => s.factions[0].visited?.length > 1 && !!assemblyFleet(s) },
    { id: 'filters', go: 'filters', live: true, when: s => empireReady(s) && ST.Attention.all(s).length >= 3 },
    { id: 'automation', go: 'automation', live: true, when: s => empireReady(s) && colonies(s) >= 5 &&
      !s.planets.some(p => p.owner === 0 && p.governor) },
    { id: 'layers', go: 'layers', live: true, when: s => s.factions[0].explored.length >= 5 && !ST.Render.R.focus },
    { id: 'range', go: 'drive', when: s => !!s.tutorial.rangeHit },
    { id: 'pathDone', when: s => ST.Path && ST.Path.finished(s.factions[0]) },
  ];

  const TU = { flags: {}, el: null, portrait: null, pathEl: null };

  function openHome() {
    const s = ST.Main.state; const h = s.planets[s.factions[0].home];
    if (h && h.owner === 0) { ST.UI.view = { type: 'planet', id: h.id }; ST.Render.R.sel = { type: 'system', id: h.systemId }; ST.UI.renderSide(); ST.Main.paintShipIcons(document.getElementById('side')); }
  }
  function homeSys() { const s = ST.Main.state, h = s.planets[s.factions[0].home]; return h && s.systems[h.systemId]; }
  // Zur Sternenkarte: eine vergrößerte Systemansicht schließt, die Kamera fährt auf den Punkt (falls angegeben)
  function mapView(pt) {
    const R = ST.Render.R;
    if (R.focus && !R.focus.closing && ST.SysView) { if (pt) Object.assign(R.focus.back, { x: pt.x, y: pt.y }); ST.SysView.close(); }
    else if (R.focus && R.focus.closing) { if (pt) Object.assign(R.focus.back, { x: pt.x, y: pt.y }); }
    else if (pt && ST.Render.glideTo) ST.Render.glideTo(pt.x, pt.y);
  }
  function selectFleet(kind) {
    const s = ST.Main.state;
    const fl = s.fleets.find(f => f.owner === 0 && f.ships[kind] > 0 && f.dest == null) || s.fleets.find(f => f.owner === 0 && f.ships[kind] > 0);
    if (!fl) { mapView(); return false; }
    const sy = s.systems[fl.systemId];
    mapView(sy);
    ST.UI.view = { type: 'fleet', id: fl.id }; ST.Render.R.sel = { type: 'fleet', id: fl.id };
    ST.UI.refresh(); ST.Main.paintShipIcons(document);
    return true;
  }
  // „Zeigen“: führt zur passenden Stelle und hebt sie kurz hervor
  function production(sel) { ST.UI.openEmpire('prod'); return sel; }
  function fleetFilter(key) {
    ST.UI.openEmpire('fleets');
    const filter = document.querySelector('#fo-filter');
    if (filter) { filter.value = key; filter.onchange(); }
    return '#fo-filter';
  }
  const GO = {
    production: () => production('.bp-list'),
    templates: () => production('[data-plan=open]'),
    automation: () => production('[data-plan=auto]'),
    filters: () => production('#bp-filter'),
    shared: () => { fleetFilter('idle'); return '#fo-all'; },
    wear: () => fleetFilter('worn'),
    assembly: () => {
      const fl = assemblyFleet(state());
      if (!fl) return null;
      mapView(fl);
      ST.UI.view = { type: 'fleet', id: fl.id }; ST.Render.R.sel = { ...ST.UI.view };
      ST.UI.refresh(); ST.Main.paintShipIcons(document);
      return '#side [data-action=split-open]';
    },
    situation: () => { ST.Situation.open(state()); return '#map-hub'; },
    supply: () => {
      const s = state(), dest = ST.Situation.shortages(s,true)[0];
      if (!dest) { ST.Situation.open(s); return '#map-hub'; }
      ST.Situation.go(s,'supply',dest.id);
      return '#tr-panel';
    },
    defenseMap: () => {
      const s=state(), risk=ST.Defense.example(s);
      if (!risk) { mapView(); return '#map-layer'; }
      ST.Defense.open(s,risk.id);
      return '#df-panel';
    },
    layers: () => { mapView(); return '#map-layer'; },
    route: () => {
      const fl = routeFleet(state());
      if (!fl) return null;
      mapView(fl);
      ST.UI.view = { type: 'fleet', id: fl.id }; ST.Render.R.sel = { ...ST.UI.view };
      ST.UI.refresh(); ST.Main.paintShipIcons(document);
      return '#side [data-action=route]';
    },
    build: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build]'; },
    research: () => { ST.UI.openResearch(); return '.res-status'; },
    lag: () => { const s = state(), t = s.tutorial, lg = t.lagInfo && t.lagInfo[t.q[0] || ''] || Object.values(t.lagInfo || {}).pop(); if (!lg) { ST.UI.openResearch(); return '.res-list, .tree'; } ST.UI.openResearch(); return `[data-action=set-research][data-b=${lg.b}]`; },
    sensors: () => { ST.UI.openResearch(); return '.rl-row:has([data-b=sensors]), .tree'; },
    mid: () => '#path-box .pb-options',
    scout: () => { ST.UI.closeModal(); selectFleet('scout'); return '[data-action=dest-mode]'; },
    chamber: () => { ST.UI.planetTab = 'overview'; openHome(); return '.chamber-card'; },
    tasks: () => { ST.UI.openBook('side'); return '.council-guide, .book-council:not(:has(.council-guide))'; },
    councilDo: () => showAdvice(ST.HomeUI.taskAdvice(state())),
    pathDo: () => {
      const s=state(), c=ST.Path.current(s,s.factions[0]);
      if (!c) return '#path-box';
      const pick=ST.HomeUI.pathAdvice(s,c.st.id);
      return pick ? showAdvice(pick) : GO[c.st.go]();
    },
    yard: () => { ST.UI.planetTab = 'ships'; openHome(); return '.ship-card:has([data-action=build-ship]:not([data-c=scout]):not([data-c=colony]):not([data-c=freighter]))'; },
    colonyShip: () => { ST.UI.planetTab = 'ships'; openHome(); return '.ship-card:has([data-c=colony])'; },
    // Wartet ein Pfadziel auf eine Forschungsstufe, zeigt „Zeigen“ zuerst diese Forschung statt eines gesperrten Knopfs
    need: () => { const s = state(), f = s.factions[0], c = ST.Path.current(s, f), nd = c && ST.Path.need(s, f, c.st.id); ST.UI.openResearch(); return nd && nd.inv ? `.lab-row:has([data-uid=${nd.id}])` : nd ? `[data-action=set-research][data-b=${nd.b}]` : '.res-list, .tree'; },
    battery: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=battery]'; },
    radar: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=radar]'; },
    spaceport: () => { ST.UI.planetTab = 'build'; openHome(); return '[data-action=build][data-b=spaceport]'; },
    colony: () => {
      const here = ST.Expansion.ready(state()), sys = here?.sys || ST.Expansion.example(state());
      if (!sys) { selectFleet('colony'); return '[data-action=dest-mode]'; }
      mapView(sys);
      ST.UI.view = { type: 'system', id: sys.id }; ST.Render.R.sel = { ...ST.UI.view };
      if (here) ST.UI.view.expansionPid = here.planet.id;
      ST.StrategyMap.setMode('expansion');
      return here ? '#xp-send' : '#xp-panel';
    },
    path: () => { mapView(); return '#path-box'; },
    drive: () => { ST.UI.openResearch(); return '.rl-row:has([data-b=drive]), .tree'; },
    attention: () => { mapView(); return '#idle-hint .attn'; },
    goals: () => '#rank-box',
    comm: () => '#btn-messages',
    empire: () => '#btn-empire',
    rivals: () => '#btn-diplomacy',
    chronicle: () => '#btn-chronicle',
  };
  function showAdvice(pick) {
    if (!pick) return GO.tasks();
    if (pick.target==='turn') return '#btn-end-turn';
    if (pick.target==='prod') return GO.production();
    if (pick.target==='research') return GO.research();
    if (pick.target==='lab') return GO.need();
    if (pick.target==='tech') {
      const f=state().factions[0], k=pick.key;
      ST.UI.openResearch(k,G().lvl(f,k)+1);
      return f.research.current===k ? '.res-status' : `.rl-row:has([data-action=set-research][data-b=${k}]), .tree`;
    }
    const ships = ['fighter','ships'].includes(pick.target);
    ST.UI.planetTab = ships ? 'ships' : ['home','mine'].includes(pick.target) ? 'overview' : 'build';
    openHome();
    const target = {fighter:'[data-action=build-ship][data-c=fighter]',mine:'[data-action=alloc][data-key=mine]',
      building:`[data-action=build][data-b="${pick.key}"]`,tier:'[data-action=tier-up]',
      queue:`[data-q-id="${pick.key}"]`,ships:`[data-q-kind=ship][data-q-id="${pick.key}"]`}[pick.target];
    return target && document.querySelector('#side '+target) ? '#side '+target : '#side .ptab.on';
  }
  function pathKey(st) {
    const s=state();
    if (st.id==='contact') return 'mid';
    return s && ST.HomeUI.pathAdvice(s,st.id) ? 'pathDo' : st.go;
  }
  function go(key) {
    const fn = GO[key]; if (!fn) return;
    if (key !== 'research' && key !== 'sensors' && key !== 'lag' && key !== 'need') ST.UI.closeModal();
    const sel = fn();
    // Die Oberfläche baut sich nach dem Wechsel neu auf: kurz warten, dann zeigen (ein zweiter Versuch, falls das Element noch fehlt)
    setTimeout(() => { if (!flash(sel)) setTimeout(() => flash(sel), 400); }, 120);
  }
  function flash(sel) {
    const el = sel && document.querySelector(sel);
    if (!el) return false;
    el.classList.add('tut-hl'); reveal(el); markTarget(el); setTimeout(placeBox, 600);
    setTimeout(() => { el.classList.remove('tut-hl'); placeBox(); }, 5000);
    return true;
  }
  // Element sichtbar machen: in seiner Liste mittig scrollen (Seitenleiste, Fenster)
  function reveal(el) { if (el && el.scrollIntoView && el.id !== 'map' && el.id !== 'side') el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); }

  function state() { return ST.Main.state; }
  const firstOrder = { ...STEPS[3], id: 'buildP', hl: '.first-shift', show: STEPS[1].show };
  function cur() {
    const s = state(), st = s?.tutorial?.active ? STEPS[s.tutorial.step] : null;
    if (st?.id === 'build' && ST.HomeUI?.shiftChoice(s, s.planets[s.factions[0].home])) return firstOrder;
    return st;
  }
  const tips = s => !!(s && s.tutorial && !s.tutorial.tipsOff);

  function start(s) { s.tutorial = { active: true, step: 0, seen: {}, q: [] }; TU.flags = {}; if (STEPS[0].show) STEPS[0].show(); render(); }
  // Einführung beenden: Kurzstart und Tipps sind aus; das ? am Pfad zeigt den Tipp zum aktuellen Ziel trotzdem
  function stop() { const s = state(); if (s && s.tutorial) { s.tutorial.active = false; s.tutorial.tipsOff = true; s.tutorial.q = []; } clearHighlight(); if (TU.el) TU.el.remove(); TU.el = null; }
  function setTips(s, on) {
    const t = s.tutorial ||= {active:false, step:STEPS.length, seen:{}, q:[]};
    t.tipsOff = !on;
    if (!on) { t.q = []; t.forced = null; if (!t.active) closeBox(); }
    update();
  }
  function tipsOff() { setTips(state(), false); }
  function next() {
    const s = state(); if (!s || !s.tutorial) return;
    s.tutorial.step++;
    if (s.tutorial.step >= STEPS.length) { s.tutorial.active = false;
      s.tutorial.justFinished = true;
      closeBox(); update(); return; }
    const st = cur();
    if (st.show) st.show();
    ST.Audio && ST.Audio.sfx('select');
    render();
  }

  // ---------- Tipps zur rechten Zeit ----------
  const LAGGOAL = { observatory: 'lagGoal_observatory', window: 'lagGoal_window', port: 'lagGoal_colony', colonyShip: 'lagGoal_colony' };
  function pathText(s,id,detail,pick=ST.HomeUI.pathAdvice(s,id)) {
    return (detail ? pick?.text : pick?.short) || T((detail?'psT_':'ps_')+id);
  }
  function hintText(id) {
    const s = state(), f = s && s.factions[0];
    if (id.startsWith('lag_')) {
      const lg = (ST.Path && ST.Path.lagging(s, f)) || (s.tutorial.lagInfo && s.tutorial.lagInfo[id]);
      if (!lg) return '';
      return T('tut_lag', { need: `<b>${T('t_' + lg.b)} ${lg.n}</b>`, goal: T(LAGGOAL[lg.step] || 'lagGoal_colony'), by: lg.by });
    }
    if (id.startsWith('p_')) {
      const pick=ST.HomeUI.pathAdvice(s,id.slice(2));
      if (pick) return pick.text;
    }
    if (id==='path' && s.tutorial.justFinished) return T('tutDone')+' '+T('tut_path');
    if (id==='p_task' || id==='p_tasks3') {
      const a=ST.HomeUI.taskAdvice(s);
      if (a) return T('tipCouncil',{name:T('htN_'+a.id),next:a.text});
    }
    if (id === 'landed' || id === 'p_colony') {
      const here = ST.Expansion.ready(s);
      if (here) return T('tut_landed',{planet:ST.UI.esc(here.planet.name)});
    }
    if (id === 'p_colony' && ST.Expansion.example(s)) return T('xpLesson');
    if (f && ST.Home && (id === 'p_port' || id === 'p_colonyShip')) return T('tut_' + id) + ' ' + ST.HomeUI.colonyNext(s, f);
    if (f && id === 'p_observatory' && G().lvl(f, 'sensors') >= ((ST.DATA.BUILDINGS.radar.req || {}).sensors || 0)) return T('tut_p_observatoryReady');
    return T('tut_' + id);
  }
  const G = () => ST.Game;
  // Im Einstieg haben konkrete Entscheidungen Vorrang vor den weiteren Werkzeugen.
  const secondary = new Set(['shared','templates','assembly','filters','automation','layers','rivals','chronicle','empireHint']);
  function queueHints(s) {
    const t = s.tutorial; t.seen = t.seen || {}; t.q = t.q || [];
    const add = id => { if (!t.seen[id] && !t.q.includes(id)) t.q.push(id); };
    for (const h of HINTS) {
      if (t.seen[h.id]) continue;
      if (h.when(s)) add(h.id);
      else if (h.live && t.q.includes(h.id)) t.q = t.q.filter(id => id !== h.id);
    }
    const c = ST.Path && ST.Path.current(s, s.factions[0]);
    const goal = c && 'p_' + c.st.id;
    const relevant = c?.ready && !(goal==='p_colony' && ST.Expansion.ready(s)) && !(goal==='p_contact' && s.factions[0].pin) && c.cur<c.goal && (TU.el?.dataset.hint===goal ||
      (!t.seen[goal] && !ST.HomeUI.pathAdvice(s,c.st.id)?.passive));
    if (relevant) add(goal);
    // An der nötigen Forschung vorbeigeforscht: Kade sagt es einmal je Ziel
    const lg = ST.Path && ST.Path.lagging(s, s.factions[0]);
    const lag = lg && 'lag_' + lg.b + lg.n;
    if (lag) { t.lagInfo = t.lagInfo || {}; t.lagInfo[lag] = lg; add(lag); }
    t.q = t.q.filter(id => id === t.forced || (!t.seen[id] &&
      (!id.startsWith('p_') || (id === goal && relevant)) && (!id.startsWith('lag_') || id === lag)));
    if (t.forced || !t.q.length || (t.autoTurn === s.turn && t.autoHint === t.q[0])) return;
    const important = ['defenseMap', 'wear', 'landed', 'range', t.justFinished && 'path', lag, 'p_colony', 'route', 'situation', 'supply', goal];
    const next = important.find(id => id && t.q.includes(id)) || t.q.find(id => !secondary.has(id));
    if (next && t.q[0] !== next) t.q.unshift(t.q.splice(t.q.indexOf(next),1)[0]);
  }
  // Erstes Ziel außer Reichweite: Kade erklärt einmal, wie man weiter kommt (auch wenn die Einführung schon beendet ist, solange Tipps an sind)
  function rangeHit(s) {
    if (!tips(s)) return;
    const t = s.tutorial;
    if (t.rangeHit) return; t.rangeHit = s.turn;
    if (t.active) return;
    setTimeout(update, 1200);
  }
  function hintGo(id) { if (id.startsWith('lag_')) return 'lag'; if (id.startsWith('p_')) { const st = ST.Path.STEPS.find(x => 'p_' + x.id === id); return st && pathKey(st); } const h = HINTS.find(x => x.id === id); return h && h.go; }
  function showHint(s) {
    const t = s.tutorial, id = t.q[0];
    if (!id || s.over) return false;
    // Selbst entdeckte Werkzeuge und längere Partien brauchen weniger Einführung.
    const spacing = t.independent>=3 || s.turn>50 ? 4 : 2;
    if (!t.forced && secondary.has(id) && s.turn-t.autoTurn<spacing &&
        TU.el?.dataset.hint !== id) return false;
    // Eine noch offene Karte darf bleiben. Das Fragezeichen ist immer verfügbar.
    if (!t.forced && t.autoTurn === s.turn && t.autoHint !== id) return false;
    if (!t.forced && TU.el?.dataset.hint !== id) { t.autoTurn = s.turn; t.autoHint = id; }
    if (TU.el && TU.el.dataset.hint === id) {
      if (id==='landed' || id.startsWith('p_')) {
        const body=TU.el.querySelector('.tut-text'), text=hintText(id);
        if (body.innerHTML !== text) body.innerHTML=text;
      }
      return true;
    }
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
      s.tutorial.forced = null;
      used(s, id, true);
      if (k === 'go') { TU.quietUntil = Date.now() + 6000; go(hintGo(id)); }
      update();
    });
    TU.portrait = TU.el.querySelector('canvas');
    ST.Audio && ST.Audio.sfx('select');
    return true;
  }
  function closeBox() { if (TU.el) TU.el.remove(); TU.el = null; clearHighlight(); }
  // Nach „Zeigen“ ein paar Sekunden Ruhe, damit der nächste Tipp das Gezeigte nicht gleich wieder verdeckt
  const busy = () => ST.Render.R.destMode || ST.Main?.presenting || (ST.Main && ST.Main.turnRunning) || !!document.querySelector('#modal-root .modal') || Date.now() < (TU.quietUntil || 0);

  // ---------- Pfad „Nächster Schritt“: kleine Karte unten links ----------
  function rewardChips(r) { return Object.entries(r).map(([k, v]) => `<span class="pb-rw">${ST.icon(k === 'credits' ? 'credits' : k)}+${v}</span>`).join(''); }
  function choiceText(s, a) {
    if (a.kind==='survey') return [T('envMission'),T('envGoal',{name:s.factions[a.b].name,sys:s.systems[a.sys].name})];
    if (a.kind==='trade') return [T('envTradeTo',{sys:s.systems[a.sys].name}),
      T('envIncome',{n:ST.i18n.fmt(a.income,1),turn:s.turn+a.eta})];
    if (a.kind === 'flight') {
      const sys = ST.FleetOrders.routeName(s,s.systems[a.sys]);
      return [sys + ' · ' + T(a.eta===1?'midOneTurn':'midTurns',{n:a.eta}),
        T(a.n===1?'midOneStar':'midStars',{n:a.n})];
    }
    if (a.kind === 'research') return [T('tsk_'+a.task),
      T(a.active?'midActive':'midTech',{tech:T('t_'+a.b),level:a.level,n:a.need})];
    if (a.kind === 'expand') {
      const fmt = n => ST.i18n.fmt(n,1);
      return [s.planets[a.planet].name + ' · ' + T(a.status==='ship'?'s_colony':'tierName2'),
        T('mid_'+a.status,a.status==='population'?{pop:fmt(a.pop),need:fmt(a.need)}:{})];
    }
    if (a.kind === 'goal') return [a.name, a.cur+' / '+a.goal];
    return [T('ps_contact'),T('midWait')];
  }

  function options(s) {
    const list=ST.Path.choices(s,ST.UI.colonyLoad || ST.Save.getPref('colonyLoad','light'));
    const trade=s.factions[0].contacts.map(id=>ST.Embassy.trade(s,id)).filter(t=>t?.fleet!=null)
      .sort((a,b)=>a.eta-b.eta)[0];
    if (trade) list.push(trade);
    for (const id of s.factions[0].contacts) {
      const plan=ST.Embassy.offer(s,0,id);
      if (plan) { list.push({...plan,kind:'survey'}); break; }
    }
    return list;
  }
  function previewFlight(s,a,draft) {
    if (s!==state() || ST.Main.turnRunning || ST.Render.R.destMode || s.over) return;
    const R=ST.Render.R;
    const fl=s.fleets.find(x=>x.id===a.fleet), sys=s.systems[a.sys];
    ST.UI.view={type:'fleet',id:fl.id}; R.sel={...ST.UI.view};
    const zoom=Math.max(0.35,Math.min(R.cam.zoom,(R.w-90)/(Math.abs(sys.x-fl.x)||1),
      (R.h-150)/(Math.abs(sys.y-fl.y)||1)));
    if (R.focus) R.focus.back.zoom=zoom;
    else R.cam.zoom=zoom;
    mapView({x:(sys.x+fl.x)/2, y:(sys.y+fl.y)/2});
    if (draft) ST.Main.chooseFleetTarget([fl.id],draft);
    else ST.FleetOrders.mapRoute(s,fl.id,sys.id);
  }
  function showChoice(s,a) {
    if (s !== state() || s.over || ST.Main.turnRunning || ST.Render.R.destMode || ST.UI.pinInfo(s)) return;
    if (a.kind==='goal' || a.kind==='wait') { ST.UI.openBook('goals'); return; }
    // Eine veraltete Empfehlung darf keinen anderen Flug oder Auftrag öffnen.
    if (!options(s).some(x => JSON.stringify(x)===JSON.stringify(a))) { renderPath(s); return; }
    TU.quietUntil = Date.now()+6000;
    const R=ST.Render.R;
    if (a.kind==='survey') return ST.UI.previewEmbassy(s,a.b,a.sys,true);
    if (a.kind==='flight' || a.kind==='trade') return previewFlight(s,a);
    if (a.kind==='research') {
      ST.UI.openResearch(a.b,a.level+1);
      flash(a.active?'.res-status':'.rl-row:has([data-action=set-research][data-b='+a.b+']), .tree');
      return;
    }
    const p=s.planets[a.planet], ship=a.status==='ship';
    mapView(s.systems[p.systemId]);
    R.sel={type:'system',id:p.systemId};
    ST.UI.view={type:'planet',id:p.id};
    ST.UI.planetTab=ship?'ships':'build';
    ST.UI.renderSide(); ST.Main.paintShipIcons(document.getElementById('side'));
    flash(ship?'#side [data-action=build-ship][data-c=colony]':'#side .tier-strip');
  }

  function renderChoices(s, item, contact) {
    const list=options(s), box=TU.pathEl;
    if (!list.length && !contact) return false;
    if (item) list.push({kind:'goal',name:item.name,cur:item.cur,goal:item.goal});
    if (!list.length) list.push({kind:'wait'});
    const a=list.find(x=>x.kind===TU.choice) || list[0];
    const [title,detail]=choiceText(s,a);
    const key=JSON.stringify([s.turn,list,a.kind,title,detail]);
    if (box.dataset.key===key) return true;
    box.dataset.key=key;
    delete box.dataset.name; delete box.dataset.idx;
    box.classList.remove('pb-new');
    box.classList.add('pb-choices');
    const esc=ST.UI.esc;
    const book=a.kind==='goal'||a.kind==='wait';
    box.innerHTML=`<div class="pb-options">${list.map(x=>
      `<button type="button" data-choice="${x.kind}" aria-pressed="${a.kind===x.kind}">${T('mid_'+x.kind)}</button>`).join('')}</div>
      <div class="pb-line"><div class="pb-body" aria-live="polite">
        <b class="pb-name">${esc(title)}</b>
        <span class="pb-detail">${esc(detail)}</span></div>
        <div class="pb-btns">${a.kind==='research'?`<button class="btn small icon" data-path="pin" aria-label="${esc(T('bkPinTip'))}" ${ST.UI.tip(T('bkPinTip'))}>${ST.icon('pin')}</button>`:''}
        <button class="btn small" data-path="show">${T(book?'pinOpen':'pathGo')}</button></div>
      </div>`;
    box.onclick=e=>{
      const btn=e.target.closest('button');
      if (!btn || s!==state() || ST.Main.turnRunning || ST.Render.R.destMode) return;
      e.stopPropagation();
      if (btn.dataset.choice) { TU.choice=btn.dataset.choice; renderPath(s); }
      else if (btn.dataset.path==='pin') {
        if (!s.factions[0].pin && ST.Ithran.openTasks(s).includes(a.task)) s.factions[0].pin='it:'+a.task;
        renderPath(s);
      } else showChoice(s,a);
    };
    return true;
  }

  // Die Frist gilt auch bei einem Kontakt vor der ersten Kolonie.
  function showTruce(s,notice) {
    const box=TU.pathEl, {id,end}=notice;
    const key=['truce',id,end,s.turn].join('|');
    if (TU.hiddenTruce===key || ST.Defense.example(s)) return false;
    if (box.dataset.key===key) return true;
    box.dataset.key=key;
    box.classList.remove('pb-new');
    box.classList.add('pb-choices');
    box.innerHTML=`<div class="pb-line"><div class="pb-body">
      <b class="pb-name">${ST.UI.esc(s.factions[id].name)} · ${T('rel_ceasefire')}</b>
      <span class="pb-detail">${T('envDeadline',{turn:end})}</span></div>
      <div class="pb-btns"><button class="btn small" data-path="talk">${T('pathGo')}</button>
      <button class="btn small icon" data-path="later" aria-label="${T('close')}">${ST.icon('close')}</button></div></div>`;
    box.onclick=e=>{
      const b=e.target.closest('button');
      if (!b || state()!==s || ST.Main.turnRunning || ST.Render.R.destMode) return;
      e.stopPropagation();
      if (b.dataset.path==='talk' && ST.Embassy.truce(s,id)===end) ST.UI.openDiplomacy('peoples',id);
      else { TU.hiddenTruce=key; renderPath(s); }
    };
    return true;
  }
  function renderPath(s) {
    const f = s && s.factions && s.factions[0];
    // Angeheftete Aufgabe geht vor; ohne Pfad zeigt die Box den nächsten Erfolg
    const pin = f && ST.UI.pinInfo ? ST.UI.pinInfo(s) : null;
    const c = !pin && f && ST.Path && !ST.Path.finished(f) ? ST.Path.current(s, f) : null;
    const nextMs = !pin && !c && f && ST.Progress ? ST.Progress.active(s, 1)[0] : null;
    const item = pin ? Object.assign({ kick: T('pinKicker') }, pin) : nextMs ? { kick: T('pinNextMs'), icon: nextMs.m.icon, name: T('ms_' + nextMs.m.id), cur: nextMs.cur, goal: nextMs.goal, tab: 'goals', reward: nextMs.m.reward } : null;
    const notice=!pin && f && ST.Embassy.reminder(s);
    const show = (c || item || notice || (!c && f && options(s).length)) && !(s.tutorial && s.tutorial.active) && !TU.el && !s.over;
    if (!show) { if (TU.pathEl) { TU.pathEl.remove(); TU.pathEl = null; } return; }
    if (!TU.pathEl) { TU.pathEl = document.createElement('div'); TU.pathEl.id = 'path-box'; document.getElementById('main').appendChild(TU.pathEl); }
    if (notice && showTruce(s,notice)) return;
    if (!c && !item && !options(s).length) { TU.pathEl.remove(); TU.pathEl=null; return; }
    const contact=c?.st.id==='contact' && !f.contacts.length;
    if (!pin && (contact || !c) && renderChoices(s,item,contact)) return;
    TU.pathEl.classList.remove('pb-choices');
    TU.pathEl.onclick=null;
    if (item) {
      const key = ['it', item.kick, item.name, item.cur, item.goal].join('|');
      if (TU.pathEl.dataset.key === key) return;
      const fresh = TU.pathEl.dataset.name !== item.name;
      TU.pathEl.dataset.key = key; TU.pathEl.dataset.name = item.name; delete TU.pathEl.dataset.idx;
      TU.pathEl.innerHTML = `<div class="pb-ico">${ST.icon(item.icon)}</div>
        <div class="pb-body"><div class="pb-kick">${item.kick}</div><b class="pb-name">${item.name}</b>
          <div class="pb-meta"><span class="pb-bar"><i style="width:${Math.round(100 * Math.min(1, item.cur / item.goal))}%"></i></span><span class="pb-num">${item.cur}/${item.goal}</span>${item.reward ? rewardChips(item.reward) : ''}</div></div>
        <div class="pb-btns"><button class="btn small" data-path="book">${ST.icon('goal')} ${T('pinOpen')}</button>${pin ? `<button class="btn small icon" data-path="unpin" ${ST.UI.tip(T('bkUnpinTip'))}>${ST.icon('close')}</button>` : ''}</div>`;
      TU.pathEl.querySelector('[data-path=book]').onclick = e => { e.stopPropagation(); ST.UI.openBook(item.tab); };
      const un = TU.pathEl.querySelector('[data-path=unpin]');
      if (un) un.onclick = e => { e.stopPropagation(); f.pin = null; ST.Audio.sfx('click'); renderPath(s); };
      if (fresh) { TU.pathEl.classList.remove('pb-new'); void TU.pathEl.offsetWidth; TU.pathEl.classList.add('pb-new'); }
      return;
    }
    delete TU.pathEl.dataset.name;
    const pick=c.ready ? ST.HomeUI.pathAdvice(s,c.st.id) : null;
    const key = [c.idx, c.cur, c.goal, c.ready, pick?.text, pick?.short, JSON.stringify(ST.Path.need(s, f, c.st.id))].join('|');
    if (TU.pathEl.dataset.key === key) return;
    const fresh = TU.pathEl.dataset.idx != null && +TU.pathEl.dataset.idx !== c.idx;
    TU.pathEl.dataset.key = key; TU.pathEl.dataset.idx = c.idx;
    const nd = c.ready && !pick?.short && ST.Path.need(s, f, c.st.id), ndTxt = nd ? (nd.inv ? T('pathInLab') : `${T('t_' + nd.b)} ${nd.n}`) : '';
    const txt = c.ready ? pathText(s,c.st.id,true,pick) + (nd && !pick ? ' ' + (nd.inv ? T('pathInvTip', { item: ST.UI.unlockName({ kind: nd.inv, id: nd.id }) }) : T('pathNeedTip', { need: ndTxt })) : '') : T('pathWait');
    TU.pathEl.innerHTML = `<div class="pb-ico">${ST.icon(c.st.icon)}</div>
      <div class="pb-body"><div class="pb-kick">${T('pathKicker')} <span>${c.idx + 1}/${c.n}</span>${nd ? `<em class="pb-need">${ST.icon(nd && nd.inv ? 'flask' : 'lock')} ${ndTxt}</em>` : ''}</div>
        <b class="pb-name" data-tip="${txt}">${pathText(s,c.st.id,false,pick)}</b>
        <div class="pb-meta"><span class="pb-bar"><i style="width:${Math.round(100 * c.cur / c.goal)}%"></i></span><span class="pb-num">${c.cur}/${c.goal}</span>${rewardChips(c.st.reward)}</div></div>
      <div class="pb-btns"><button class="btn small" data-path="go" ${c.ready ? '' : 'disabled'}>${ST.icon('next')} ${T('pathGo')}</button><button class="btn small icon" data-path="help">${ST.icon('help')}</button></div>`;
    TU.pathEl.querySelector('[data-path=go]').onclick = e => { e.stopPropagation(); go(pathKey(c.st)); };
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
    // Die Meldungsfolge darf einen frisch geöffneten Hinweis nicht mehr überholen.
    if (ST.Main.turnRunning || ST.Main.presenting) {
      if (TU.el?.dataset.hint) closeBox();
      return;
    }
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
        <div class="tut-text">${T('tut_' + st.id + (st.id === 'welcome' && s.prolog && s.prolog.done && !s.prolog.skipped ? 'P' : ''), {planet:ST.UI.esc(s.planets[s.factions[0].home].name)})}</div>
        <div class="tut-actions">
          ${st.manual ? `<button class="btn primary small" data-tut="next">${T('tutNext')}</button>` : `<span class="tut-wait">${ST.icon('goal')} ${T('tutWaiting')}</span>`}
          ${st.hl ? `<button class="btn small" data-tut="show" ${ST.UI.tip(T('tutShowTip'))}>${ST.icon('next')} ${T('pathGo')}</button>` : ''}
          <span class="grow"></span>
          <button class="link" data-tut="stop">${T('tutSkip')}</button>
        </div>
      </div>`;
    TU.el.querySelectorAll('[data-tut]').forEach(b => b.onclick = e => { e.stopPropagation(); const k = b.dataset.tut; if (k === 'next') next(); else if (k === 'show') showStep(); else { stop(); update(); } });
    TU.portrait = TU.el.querySelector('canvas');
    highlight(st.hl);
  }
  // Die Markierung liegt neben dem Ziel und nimmt weder Klicks noch Tastaturfokus an.
  function markTarget(el) {
    document.getElementById('tut-target')?.remove();
    if (!el || el.id==='map' || el.id==='side') return;
    const tag=document.createElement('span');
    tag.id='tut-target'; tag.setAttribute('aria-hidden','true');
    document.body.appendChild(tag);
    const end=performance.now()+4600;
    function place() {
      if (!tag.isConnected) return;
      if (!el.isConnected || !el.classList.contains('tut-hl') || performance.now()>end) { tag.remove(); return; }
      const r=el.getBoundingClientRect(), above=r.top>48;
      const label=el.id==='map-layer'?T('smLabel'):el.matches('.res-status,[data-action=open-research],#btn-research')?T('btnResearch'):T('tipHere');
      tag.textContent=above ? label+' ↓' : '↑ '+label;
      tag.style.left=Math.max(6,Math.min(innerWidth-tag.offsetWidth-6,r.left+(r.width-tag.offsetWidth)/2))+'px';
      tag.style.top=(above ? r.top-tag.offsetHeight-7 : r.bottom+7)+'px';
      setTimeout(place,100);
    }
    place();
  }
  function clearHighlight() { document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl')); }
  // „Zeigen“ im Kurzstart: Ansicht wiederherstellen und das Gemeinte erneut in den Blick rücken
  function showStep() {
    const st = cur(); if (!st) return;
    if (st.id==='research') { ST.UI.openResearch(); return; }
    if (st.show) st.show();
    TU.revealed = null;
    setTimeout(() => {
      if (cur()!==st) return;
      highlight(st.hl);
      if (st.hl) markTarget(document.querySelector(st.hl));
    }, 150);
  }
  function highlight(sel) {
    clearHighlight();
    if (!sel) return;
    // Je Teil der Liste das erste Element hervorheben (z. B. Knopf und Karte zugleich).
    // Das erste gefundene Element wird einmal je Schritt in den Blick gescrollt (auch wenn es erst später auftaucht).
    const els = sel.split(',').map(x => document.querySelector(x.trim())).filter(Boolean);
    els.forEach(el => el.classList.add('tut-hl'));
    const s = state(), key = s && s.tutorial ? s.tutorial.step + ':' + sel : sel;
    const first = els.find(el => el.id !== 'map' && el.id !== 'side');
    if (first && TU.revealed !== key) { TU.revealed = key; reveal(first); setTimeout(placeBox, 600); }
    placeBox();
  }
  // Verdeckt der Einführungskasten das Gezeigte, rückt er nach oben (und wieder zurück, wenn unten frei ist)
  function placeBox() {
    const box = TU.el; if (!box || !box.isConnected) return;
    const up = box.classList.contains('tut-up');
    if (!up) TU.downRect = box.getBoundingClientRect();
    const d = TU.downRect; if (!d) return;
    const hit = [...document.querySelectorAll('.tut-hl')].some(el => {
      if (el.id === 'map' || el.id === 'side' || box.contains(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.left < d.right && r.right > d.left && r.top < d.bottom && r.bottom > d.top;
    });
    if (hit !== up) box.classList.toggle('tut-up', hit);
  }
  function drawPortrait(t) {
    if (!TU.portrait || !TU.portrait.isConnected) return;
    const c = TU.portrait, dpr = window.devicePixelRatio || 1;
    if (!c.dataset.w) { c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; c.width *= dpr; c.height *= dpr; }
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ST.Portraits.draw(ctx, +c.dataset.w, +c.dataset.h, 'human', '#4da3ff', t, { advisor: true });
  }
  // Nach dem Laden eines Spielstands: Kästen neu aufbauen
  function reset() { TU.flags={}; TU.hiddenTruce=null; TU.choice=null; TU.quietUntil = 0; if (TU.el) TU.el.remove(); TU.el = null; if (TU.pathEl) TU.pathEl.remove(); TU.pathEl = null; }

  Object.assign(TU, { researchIntro:()=>['research','researchPick'].includes(cur()?.id), flash, previewFlight, STEPS, HINTS, used, pathText, setTips, rangeHit, start, stop, next, update, drawPortrait, go, reset, active: () => !!cur() });
  ST.Tutorial = TU;
})();
