// Ascendis: Glyph Crown – Pfad „Nächster Schritt“
// Eine Leiter aus nahen Zielen für die ersten Dutzend Runden. Jedes Ziel führt genau eine neue Funktion ein
// (Bauen, Forschen, Erkunden, Kammer, Rat, Werft, Abwehr, Sternwarte, Fenster, Raumhafen, Kolonieschiff, Kolonie, Kontakt)
// und bringt eine kleine Belohnung. Es zählt immer nur das aktuelle Ziel; ist es schon erfüllt, rückt der Pfad sofort weiter.
// Für alle Völker gleich: die KI läuft denselben Pfad mit denselben Belohnungen, nur ohne Anzeige.
(function () {
  const G = ST.Game, D = ST.DATA;
  const H = () => ST.Home;
  const home = (state, f) => { const h = state.planets[f.home]; return h && h.owner === f.id ? h : null; };
  const lv = h => h ? Object.values(h.buildings).reduce((a, b) => a + (b || 0), 0) : 0;
  const tech = f => Object.values(f.research.levels).reduce((a, b) => a + b, 0);
  const warships = (state, f) => state.fleets.filter(x => x.owner === f.id).reduce((a, x) => a + Object.entries(x.ships).filter(([k]) => !D.SHIPS[k].civil).reduce((b, [, n]) => b + n, 0), 0);
  const warHome = (state, f, h) => h ? state.fleets.filter(x => x.owner === f.id && x.systemId === h.systemId && x.dest == null).reduce((a, x) => a + Object.entries(x.ships).filter(([k]) => !D.SHIPS[k].civil).reduce((b, [, n]) => b + n, 0), 0) : 0;
  const owned = (state, f) => state.planets.filter(p => p.owner === f.id).length;
  const hasColonyShip = (state, f) => state.fleets.some(x => x.owner === f.id && x.ships.colony > 0);

  // p: [aktuell, Ziel]; ready: erst ab dann zeigen und zählen (z. B. Rat erst nach seiner Botschaft in Runde 3)
  const STEPS = [
    { id: 'build', icon: 'factory', p: (s, f, h) => [lv(h) - 4, 1], reward: { ore: 20 }, go: 'build' },
    { id: 'research', icon: 'research', p: (s, f) => [tech(f), 1], reward: { credits: 30 }, go: 'research' },
    { id: 'explore', icon: 'sensors', p: (s, f) => [Math.max(0, (f.visited || []).length - 1), 1], reward: { crystal: 15 }, go: 'scout' },
    { id: 'chamber', icon: 'ruin', p: (s, f, h) => [h && h.chamber ? Math.min(1, h.chamber.stage) : 1, 1], reward: { ore: 20 }, go: 'chamber' },
    { id: 'task', icon: 'goal', ready: s => s.turn >= 3, p: (s, f) => [Math.min(1, H().tasksDone(f)), 1], reward: { credits: 40 }, go: 'tasks' },
    { id: 'yard', icon: 'shipyard', p: (s, f) => [Math.max(0, warships(s, f) - 2), 1], reward: { ore: 25 }, go: 'yard' },
    { id: 'defend', icon: 'battery', p: (s, f, h) => [Math.max(Math.min(2, G.bl(h, 'battery')), Math.floor(Math.min(4, warHome(s, f, h)) / 2)), 2], reward: { credits: 40 }, go: 'battery' },
    { id: 'tasks3', icon: 'goal', ready: s => s.turn >= 3, p: (s, f) => [Math.min(3, H().tasksDone(f)), 3], reward: { credits: 60 }, go: 'tasks' },
    { id: 'observatory', icon: 'sensors', p: (s, f) => [H().hasObservatory(s, f) ? 1 : 0, 1], reward: { crystal: 20 }, go: 'radar' },
    { id: 'window', icon: 'sensors', p: (s, f) => [H().windowOpen(f) ? 1 : 0, 1], reward: { credits: 50 }, go: 'sensors' },
    { id: 'port', icon: 'planets', p: (s, f) => [s.planets.some(p => p.owner === f.id && G.bl(p, 'spaceport') > 0) ? 1 : 0, 1], reward: { ore: 30 }, go: 'spaceport' },
    { id: 'colonyShip', icon: 'planets', p: (s, f) => [H().launched(f) || hasColonyShip(s, f) || owned(s, f) > 1 ? 1 : 0, 1], reward: { ore: 30, crystal: 15 }, go: 'colonyShip' },
    { id: 'colony', icon: 'planets', p: (s, f) => [Math.min(2, owned(s, f)), 2], reward: { credits: 80 }, go: 'colony' },
    { id: 'contact', icon: 'diplomacy', p: (s, f) => [Math.min(1, f.contacts.length), 1], reward: { credits: 50 }, go: 'scout' },
  ];

  function ensure(f) { if (f.path == null) f.path = { i: 0, done: {} }; return f.path; }
  const finished = f => !!f && ensure(f).i >= STEPS.length;
  function current(state, f) {
    const pa = ensure(f); const st = STEPS[pa.i]; if (!st) return null;
    const h = home(state, f);
    const [cur, goal] = st.p(state, f, h);
    return { st, idx: pa.i, n: STEPS.length, cur: Math.max(0, Math.min(cur, goal)), goal, ready: !st.ready || st.ready(state, f) };
  }
  function grant(f, r) {
    if (r.credits) f.credits += r.credits;
    if (r.ore) f.ore += r.ore;
    if (r.crystal) f.crystal += r.crystal;
  }
  // Nach jeder Runde und nach Aktionen des Spielers: erfüllte Ziele abhaken, Belohnung gutschreiben
  function check(state, f) {
    if (!f || !f.alive || f.pirate) return [];
    const done = [];
    for (let k = 0; k < STEPS.length; k++) {
      const c = current(state, f); if (!c || !c.ready || c.cur < c.goal) break;
      const pa = ensure(f);
      pa.done[c.st.id] = state.turn; pa.i++;
      grant(f, c.st.reward);
      G.message(state, f.id, 'msgPathDone', { pstep: 'ps_' + c.st.id }, { pathStep: c.st.id });
      done.push(c.st);
    }
    return done;
  }
  // Welche Forschungsstufe braucht das aktuelle Ziel noch? {b, n} oder null
  function need(state, f, id) {
    const lv = b => G.lvl(f, b);
    if (id === 'observatory' && !H().hasObservatory(state, f)) { const r = D.BUILDINGS.radar.req || {}; for (const b in r) if (lv(b) < r[b]) return { b, n: r[b] }; }
    if (id === 'window' && !H().windowOpen(f) && lv('sensors') < H().winSensors(f)) return { b: 'sensors', n: H().winSensors(f) };
    if ((id === 'port' || id === 'colonyShip') && lv('planetary') < H().RULE.colonyLevel) return { b: 'planetary', n: H().RULE.colonyLevel };
    // Stufe erreicht, aber das Labor entwickelt das Schiff oder Gebäude noch
    if (id === 'colonyShip' && !G.invented(f, 'ship', 'colony') && G.reqMet(f, D.SHIPS.colony.req)) return { inv: 'ship', id: 'colony' };
    if (id === 'observatory' && !H().hasObservatory(state, f) && !G.invented(f, 'building', 'radar') && G.reqMet(f, D.BUILDINGS.radar.req)) return { inv: 'building', id: 'radar' };
    return null;
  }
  // Forscht man an der nötigen Stufe vorbei? Gezählt werden Stufen in anderen Zweigen, seit das Ziel auf diese Forschung wartet.
  const LAG = 3;
  function lagTrack(state, f) {
    const c = current(state, f), nd = c && c.ready ? need(state, f, c.st.id) : null, pa = ensure(f);
    if (!nd || nd.inv) { pa.lag = null; return; }
    const key = nd.b + nd.n;
    if (!pa.lag || pa.lag.key !== key) pa.lag = { key, b: nd.b, n: nd.n, base: tech(f) - G.lvl(f, nd.b), step: c.st.id };
  }
  function lagging(state, f) {
    const pa = f && ensure(f), lg = pa && pa.lag; if (!lg) return null;
    if (G.lvl(f, lg.b) >= lg.n || f.research.current === lg.b) return null;
    const by = tech(f) - G.lvl(f, lg.b) - lg.base;
    return by >= LAG ? Object.assign({ by }, lg) : null;
  }
  function tick(state) {
    for (const f of state.factions) if (f && f.alive) {
      // Besuchte Systeme: beim Spieler führt der Zug Buch (Entdeckungsfenster), bei der KI zählen die Standorte ihrer Flotten
      if (f.id !== 0) { f.visited = f.visited || []; for (const fl of state.fleets) if (fl.owner === f.id && fl.systemId != null && !f.visited.includes(fl.systemId)) f.visited.push(fl.systemId); }
      check(state, f);
      if (f.id === 0) lagTrack(state, f);
    }
  }

  ST.Path = { STEPS, ensure, current, check, tick, finished, need, lagging, lagTrack, LAG };
})();
