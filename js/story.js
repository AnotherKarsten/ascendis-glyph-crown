// Ascendis: Glyph Crown – Die Chronik der Ithraner: eine Geschichte für die ganze Galaxis.
// Grundregel: Die Geschichte gehört allen (jedes Kapitel wird allen Völkern bekannt), der Vorteil nur dem Entdecker.
(function () {
  const G = ST.Game, D = ST.DATA;
  const CHAPTERS = 9;
  // Reihenfolge der Kapitel: 'f' = Bruchstück (Grabung oder Fundstelle), sonst eine Mission
  const SEQ = ['f', 'f', 'f', 'beacon', 'f', 'f', 'guardian', 'f', 'archive'];
  const MISSIONS = ['beacon', 'guardian', 'archive'];
  const act = n => (n <= 3 ? 1 : n <= 6 ? 2 : 3);
  const CHOICES = ['awaken', 'seal', 'share'];
  const FX = { awakenRes: 0.2, awakenPop: 0.1, awakenAtt: -25, kinSeal: 0.1, sealShield: 0.4, sealDef: 0.2, shareRes: 0.08, shareAtt: 30 };

  // ---------- Aufbau ----------
  function init(state) {
    const st = state.story = { frags: [], chapters: [], missions: {}, sites: [], choice: null, lastReveal: null };
    const homes = state.factions.map(f => state.planets[f.home]).filter(Boolean).map(p => state.systems[p.systemId]);
    const ruinSys = new Set(state.planets.filter(p => p.ruin).map(p => p.systemId));
    // Missionsorte: möglichst weit von allen Heimatwelten entfernt, damit niemand einen Vorsprung hat
    const far = state.systems.filter(s => !homes.includes(s) && !ruinSys.has(s.id))
      .map(s => ({ s, d: Math.min(...homes.map(h => G.dist(h, s))) })).sort((a, b) => b.d - a.d);
    const picked = [];
    for (const id of ['archive', 'guardian', 'beacon']) {
      const c = far.find(o => !picked.some(p => G.dist(p, o.s) < 160)) || far.find(o => !picked.includes(o.s));
      if (!c) continue;
      picked.push(c.s); far.splice(far.indexOf(c), 1);
      st.missions[id] = { sysId: c.s.id, open: null, done: null, by: null };
    }
    // Fundstellen: Glyphensteine, bevorzugt in Systemen ohne Planeten
    const n = Math.max(2, Math.min(5, Math.round(state.systems.length * 0.08)));
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(G.rand(state) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pool = state.systems.filter(s => !homes.includes(s) && !picked.includes(s) && !ruinSys.has(s.id));
    // Heimatwelt-Epoche: Glyphensteine liegen jenseits des Himmels, den die Astronomen anfangs kennen (die Chronik beginnt mit dem Aufbruch)
    const near = ST.Home ? ST.Home.SKY.base + 15 : 0, farOut = s => homes.every(h => G.dist(h, s) > near);
    const order = shuffle(pool.filter(s => farOut(s) && !s.planets.length)).concat(shuffle(pool.filter(s => farOut(s) && s.planets.length)), shuffle(pool.filter(s => !farOut(s))));
    for (const s of order.slice(0, n)) st.sites.push({ sysId: s.id, by: null, turn: null });
    return st;
  }
  // Ältere Spielstände: Geschichte nachträglich anlegen, bisherige Grabungen zählen als Bruchstücke
  function migrate(state) {
    if (state.story) return;
    const st = init(state);
    for (const pl of state.planets) if (pl.ruin) for (let i = 1; i <= Math.min(2, pl.ruin.stage); i++) st.frags.push({ by: pl.owner, src: 'dig', planetId: pl.id, turn: state.turn });
  }

  // ---------- Fortschritt ----------
  const fragsNeeded = n => SEQ.slice(0, n).filter(x => x === 'f').length;
  const known = state => state.story ? state.story.chapters.length : 0;
  const nextEntry = state => SEQ[known(state)];
  // Welche Mission gerade offen ist (Ziel bekannt, noch nicht erfüllt)
  function openMission(state) {
    const st = state.story; if (!st) return null;
    const id = MISSIONS.find(m => st.missions[m] && st.missions[m].open != null && st.missions[m].done == null);
    return id ? Object.assign({ id }, st.missions[id]) : null;
  }
  function factionName(state, viewer, fid) {
    if (fid == null) return null;
    return fid === viewer || G.faction(state, viewer).contacts.includes(fid) ? G.faction(state, fid).name : null;
  }
  function broadcast(state, key, params, extra) {
    for (const f of state.factions) if (f.alive) {
      const p = Object.assign({}, params);
      if (p.by != null) { p.name = factionName(state, f.id, p.by) || '?'; p.self = p.by === f.id ? 1 : 0; }
      G.message(state, f.id, key, p, Object.assign({ story: true }, extra));
    }
  }

  // Wer war vor Ort: Name und häufigster Schiffstyp der ersten Flotte (für die Fundmeldung)
  // Jede Flotte hat einen festen Kapitän (Name und Gesicht aus der Flottennummer)
  const CAPT_F = ['Mara', 'Ilka', 'Sanna', 'Neve', 'Yara', 'Tilde', 'Oona', 'Rhea', 'Lio', 'Kaja'];
  const CAPT_M = ['Jonas', 'Arvid', 'Teo', 'Bram', 'Kasimir', 'Davor', 'Emil', 'Rune', 'Silas', 'Odin'];
  const CAPT_L = ['Ostin', 'Varga', 'Halden', 'Morrow', 'Kestrel', 'Ibsen', 'Duran', 'Solberg', 'Achterberg', 'Lindqvist', 'Navarro', 'Tamura'];
  function captainOf(fl) {
    if (!fl.captain) {
      const k = fl.id * 7919 + 17, fem = k % 2 === 0;
      fl.captain = { name: (fem ? CAPT_F : CAPT_M)[Math.floor(k / 2) % 10] + ' ' + CAPT_L[Math.floor(k / 3) % CAPT_L.length], fem, seed: fem ? (k % 3) * 2 : (k % 3) * 2 + 1 };
    }
    return fl.captain;
  }
  function fleetCtx(fleets) {
    const fl = fleets && fleets[0]; if (!fl) return {};
    const cls = Object.entries(fl.ships).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])[0];
    const cap = captainOf(fl);
    return { fleet: fl.name, cls: cls ? cls[0] : null, capt: cap.name, captFem: cap.fem ? 1 : 0, captSeed: cap.seed + fl.id * 2 };
  }
  // Ein Bruchstück wurde gefunden: Vorteil sofort für den Finder, das Kapitel folgt für alle
  function addFragment(state, fid, src, where) {
    const st = state.story; if (!st) return;
    const f = G.faction(state, fid);
    // Erkenntnis: ein Teil der laufenden Forschung ist sofort geschafft
    const r = f.research;
    let rp = 0, cr = src === 'site' ? 40 + 10 * st.frags.length : 0, credits = 0;
    if (r.current && G.lvl(f, r.current) < D.TECH_MAX) { rp = Math.round(D.techCost(G.lvl(f, r.current)) * 0.3); r.progress += rp; }
    else { credits = 120; f.credits += credits; }
    f.crystal += cr;
    st.frags.push(Object.assign({ by: fid, src, turn: state.turn, rp, cr, credits }, where));
    const waiting = nextEntry(state) !== 'f' || st.frags.length > fragsNeeded(known(state) + 1);
    const name = where.planetId != null ? state.planets[where.planetId].name : state.systems[where.sysId].name;
    G.message(state, fid, src === 'site' ? 'msgFragmentSite' : 'msgFragment', { where: name, rp, cr }, Object.assign({ story: true, frag: true, waiting: waiting ? 1 : 0 }, where));
  }

  // Ein Kapitel wird allen bekannt
  function reveal(state, n, src) {
    const st = state.story;
    st.chapters.push(Object.assign({ n, turn: state.turn }, src));
    st.lastReveal = state.turn;
    const where = src.planetId != null ? state.planets[src.planetId].name : src.sysId != null ? state.systems[src.sysId].name : '';
    broadcast(state, 'msgChapter', { n, by: src.by, where, how: src.src, stage: src.stage, mission: src.mission }, { chapter: n, sysId: src.sysId != null ? src.sysId : src.planetId != null ? state.planets[src.planetId].systemId : null, planetId: src.planetId });
    const fnd = src.by != null ? G.faction(state, src.by) : null;
    if (fnd && !fnd.isHuman) aiPick(state, fnd, n);
    // Folgt eine Mission, wird ihr Ziel allen bekannt
    const next = SEQ[n];
    if (next && next !== 'f' && st.missions[next] && st.missions[next].open == null) {
      const m = st.missions[next];
      m.open = state.turn;
      if (next === 'guardian') {
        // Stärke des Wächters: gemessen an den Flotten der Galaxis, damit er spät nicht zum Spaziergang wird
        const tot = state.factions.filter(f => f.alive).map(f => state.fleets.filter(fl => fl.owner === f.id).reduce((a, fl) => a + G.fleetPower(state, fl), 0));
        const avg = tot.reduce((a, b) => a + b, 0) / Math.max(1, tot.length);
        m.hp = m.max = Math.round(Math.max(240, avg * 0.37));
      }
      for (const f of state.factions) if (f.alive) G.chart(state, f, m.sysId, 'story', '', true);
    }
  }

  // Einmal je Runde (nach der Wirtschaft): höchstens ein neues Kapitel, damit sich die Geschichte entfalten kann
  function tick(state) {
    const st = state.story; if (!st) return;
    for (const f of state.factions) if (f.isHuman && f.alive) raceWarnings(state, f.id);
    if (st.lastReveal === state.turn) return;
    const n = known(state) + 1;
    if (n > CHAPTERS || SEQ[n - 1] !== 'f') return;
    const need = fragsNeeded(n);
    if (st.frags.length >= need) { const fr = st.frags[need - 1]; reveal(state, n, { by: fr.by, src: fr.src, planetId: fr.planetId, sysId: fr.sysId, rp: fr.rp, cr: fr.cr, credits: fr.credits, stage: fr.stage, fleet: fr.fleet, cls: fr.cls, fturn: fr.turn }); }
  }

  // Grabung abgeschlossen (aus game.js): Stufe 1 und 2 liefern Bruchstücke
  function onDig(state, f, pl) {
    if (!state.story) return;
    if (pl.ruin.stage <= 2) addFragment(state, f.id, 'dig', { planetId: pl.id, stage: pl.ruin.stage });
  }

  // ---------- Missionen und Fundstellen: nach jeder Bewegung eines Volks prüfen ----------
  function check(state, fid) {
    const st = state.story; if (!st) return;
    const f = G.faction(state, fid); if (!f.alive) return;
    const here = sysId => state.fleets.filter(fl => fl.owner === fid && fl.systemId === sysId && fl.dest == null && G.fleetShipCount(fl) > 0);
    // Vor dem Aufbruch ins All liest niemand Glyphensteine: Die Chronik beginnt draußen zwischen den Sternen
    for (const site of st.sites) {
      if (site.by != null || !here(site.sysId).length || (ST.Home && !ST.Home.launched(f))) continue;
      site.by = fid; site.turn = state.turn;
      addFragment(state, fid, 'site', Object.assign({ sysId: site.sysId }, fleetCtx(here(site.sysId))));
    }
    const mo = openMission(state);
    if (!mo) return;
    const fl = here(mo.sysId);
    if (!fl.length) return;
    // Der Wächter: Ankunft melden, gekämpft wird in einer echten Schlacht (guardianBattles), nicht schon beim Eintreffen
    if (mo.id === 'guardian') return guardianArrive(state, fid, fl);
    completeMission(state, mo.id, fid, null, fleetCtx(fl));
  }

  function completeMission(state, id, fid, extra, fctx) {
    const st = state.story, m = st.missions[id], f = G.faction(state, fid);
    m.done = state.turn; m.by = fid;
    const reward = {};
    if (id === 'beacon') {
      // Sternkarte: alle Orte der Ithraner werden sichtbar, die Sensorik steigt
      f.research.levels.sensors = Math.min(D.TECH_MAX, G.lvl(f, 'sensors') + 1); reward.sensors = G.lvl(f, 'sensors');
      const ids = new Set([...state.planets.filter(p => p.ruin).map(p => p.systemId), ...st.sites.map(x => x.sysId), ...MISSIONS.map(k => st.missions[k] && st.missions[k].sysId).filter(x => x != null)]);
      for (const sid of ids) G.chart(state, f, sid, 'story', '');
      reward.map = ids.size;
    } else if (id === 'guardian') {
      f.research.levels.weapons = Math.min(D.TECH_MAX, G.lvl(f, 'weapons') + 1); reward.weapons = G.lvl(f, 'weapons');
      G.addShipsToSystem(state, fid, m.sysId, 'leviathan', 1);
    } else if (id === 'archive') {
      st.pendingChoice = fid;
    }
    m.reward = reward;
    broadcast(state, 'msgMissionDone', Object.assign({ mission: id, by: fid, sys: state.systems[m.sysId].name }, extra || {}), { mission: id, sysId: m.sysId });
    reveal(state, SEQ.indexOf(id) + 1, Object.assign({ by: fid, src: 'mission', sysId: m.sysId, mission: id }, fctx || {}));
    if (id === 'archive' && !f.isHuman) choose(state, fid, aiChoice(state, f));
  }

  // ---------- Der Wächter: ein uraltes Schiff der Ithraner, bekämpft in einer echten Schlacht ----------
  // Wer stark genug ist, bezwingt ihn; wer scheitert, schwächt ihn für die Nächsten. Für alle Völker dieselben Regeln.
  const GUARDIAN = -2;
  const GRD_ESC = 'phantom';
  // Anteil des Kerns an der Kraft: so steht eine gleich starke Flotte etwa bei gleichen Chancen
  const GRD_CORE = 0.4;
  function ensureGuardian(state) {
    if (!state.factions[GUARDIAN]) state.factions[GUARDIAN] = { id: GUARDIAN, name: ST.T ? ST.T('grdName') : 'Wächter', color: '#b48cff', species: 'ithran', guardian: true,
      alive: false, research: { levels: {} }, inv: {}, traits: { tactics: 'prudent' }, contacts: [], fleetCounter: 0, credits: 0, ore: 0, crystal: 0 };
    state.attitude[GUARDIAN] = state.attitude[GUARDIAN] || {};
    return state.factions[GUARDIAN];
  }
  const armedAt = (state, fid, sysId) => state.fleets.filter(fl => fl.owner === fid && fl.systemId === sysId && fl.dest == null && G.fleetArmed(fl));
  // Eintreffen einer bewaffneten Flotte: der Spieler bekommt eine Meldung mit der Frage, ob er angreift
  function guardianArrive(state, fid, fleets) {
    const m = state.story.missions.guardian;
    const armed = fleets.filter(fl => G.fleetArmed(fl)); if (!armed.length) return;
    m.seen = m.seen || {};
    const ids = armed.map(fl => fl.id).sort().join(',');
    if (m.seen[fid] && m.seen[fid].ids === ids) return;
    m.seen[fid] = { ids, turn: state.turn };
    if (G.faction(state, fid).isHuman) G.message(state, fid, 'msgGuardianHere', { sys: state.systems[m.sysId].name, fleet: armed[0].name }, { sysId: m.sysId, guardianAsk: 1 });
  }
  // Der Wächter als Flotte: ein großer Kern und Begleiter, zusammen so stark wie seine verbliebene Kraft
  const basePow = cls => { const s = D.SHIPS[cls]; return s.atk * 2 + (s.hull + s.shield) * 0.5; };
  function guardianBattle(state, fid) { const m = state.story.missions.guardian; return battleVs(state, fid, m.sysId, m.hp); }
  function battleVs(state, fid, sysId, hp) {
    const C = ST.Combat;
    ensureGuardian(state);
    const esc = Math.max(2, Math.min(6, Math.round(hp / 150)));
    const gfl = G.createFleet(state, GUARDIAN, sysId, { leviathan: 1, [GRD_ESC]: esc });
    gfl.name = ST.T ? ST.T('grdFleet') : 'Wächter';
    const b = C.createBattle(state, sysId, fid, GUARDIAN);
    b.units = b.units.filter(u => !(u.side === 'D' && u.wing));
    for (const u of b.units) {
      if (u.side !== 'D') continue;
      const share = u.cls === 'leviathan' ? GRD_CORE : (1 - GRD_CORE) / esc, k = hp * share / basePow(u.cls);
      u.atk *= k; u.hullMax *= k; u.hull *= k; u.shieldMax *= k; u.shield *= k;
      if (u.cls === 'leviathan') { u.guardian = true; u.speed *= 0.5; }
    }
    b.guardian = true;
    return { b, gfl };
  }
  // Siegchance für die Oberfläche und die KI (die Schlacht mehrmals durchgespielt), ohne den Spielstand zu ändern
  function guardianOdds(state, fid) {
    const mo = openMission(state); if (!mo || mo.id !== 'guardian' || !armedAt(state, fid, mo.sysId).length) return null;
    const C = ST.Combat, keep = state.nextId, cnt = ensureGuardian(state).fleetCounter;
    const { b, gfl } = guardianBattle(state, fid);
    C.aiTactics(state, b, 'D'); C.aiTactics(state, b, 'A');
    const odds = C.winChance(state, b, 'A', 16);
    state.fleets = state.fleets.filter(x => x !== gfl); state.nextId = keep; state.factions[GUARDIAN].fleetCounter = cnt;
    return { odds, mine: armedAt(state, fid, mo.sysId).reduce((a, fl) => a + G.fleetPower(state, fl), 0), hp: state.story.missions.guardian.hp, max: state.story.missions.guardian.max };
  }
  // Angriff befehlen (Spieler über die Meldung oder die Chronik): die Schlacht folgt beim Rundenende
  function orderGuardian(state, fid, on) {
    const m = state.story.missions.guardian; if (!m) return;
    m.order = m.order || {};
    if (on) m.order[fid] = state.turn; else delete m.order[fid];
  }
  // Beim Rundenende, nach den übrigen Schlachten des Volks: angreifen, wenn befohlen (Spieler) oder aussichtsreich (KI)
  async function guardianBattles(state, fid, resolver, progress) {
    const mo = openMission(state); if (!mo || mo.id !== 'guardian') return;
    const m = state.story.missions.guardian, f = G.faction(state, fid);
    const fleets = armedAt(state, fid, m.sysId);
    m.order = m.order || {};
    if (!fleets.length) { delete m.order[fid]; return; }
    m.tried = m.tried || {};
    if (m.tried[fid] === state.turn) return;
    if (f.isHuman) { if (m.order[fid] == null) return; }
    else {
      // KI: greift an, wenn die Chancen gut stehen, nach längerem Warten auch bei mäßigen Chancen
      const o = guardianOdds(state, fid), waited = state.turn - ((m.seen && m.seen[fid] && m.seen[fid].turn) || state.turn);
      if (!o || !(o.odds >= 0.5 || (o.odds >= 0.25 && waited >= 3))) return;
    }
    delete m.order[fid];
    m.tried[fid] = state.turn;
    const fctx = fleetCtx(fleets);
    const { win, left, full, lost, report } = await fight(state, f, m.sysId, m.hp, resolver);
    const sys = state.systems[m.sysId].name;
    if (win) { m.hp = 0; completeMission(state, 'guardian', fid, { lost, reportId: report.id }, fctx); }
    else {
      const before = m.hp;
      m.hp = Math.max(Math.round(m.max * 0.25), Math.round(m.hp * Math.min(1, left / Math.max(1, full))));
      broadcast(state, 'msgGuardianFail', { by: fid, sys, lost, dmg: Math.round((before - m.hp) / m.max * 100), fled: report.retreated === 'A' ? 1 : 0 }, { mission: 'guardian', sysId: m.sysId, lost, reportId: report.id });
    }
    if (f.isHuman && progress) await progress({ type: 'report', report });
  }

  // Eine Schlacht gegen einen Wächter (Missionsziel oder Siegel): Restkraft aus seinen überlebenden Einheiten
  async function fight(state, f, sysId, hp, resolver) {
    const C = ST.Combat, fid = f.id;
    const { b, gfl } = battleVs(state, fid, sysId, hp);
    C.aiTactics(state, b, 'D');
    if (f.isHuman && resolver) await resolver(b, 'A'); else { C.aiTactics(state, b, 'A'); C.runAll(state, b); }
    const gu = b.units.filter(u => u.side === 'D'), full = gu.reduce((a, u) => a + u.hullMax + u.shieldMax, 0), left = gu.reduce((a, u) => a + Math.max(0, u.hull) + Math.max(0, u.shield), 0);
    const report = C.applyBattle(state, b);
    state.fleets = state.fleets.filter(x => x !== gfl && x.owner !== GUARDIAN);
    const lost = report.losses ? (report.losses[fid] || 0) : Object.entries(b.before.A).reduce((a, [c, n]) => a + n - ((report.after.A || {})[c] || 0), 0);
    return { win: b.winner === 'A', left, full, lost, report };
  }

  // ---------- Wächter an geöffneten Siegeln ----------
  // Die dritte Grabungsstufe öffnet ein Siegel. Ein Wächter erwacht im Orbit: Er sperrt die Werft dieser Welt und greift
  // jede Flotte an, die im System steht. Das Artefakt gibt es erst nach seinem Sieg, Treffer bleiben. Je später, desto stärker.
  const avgPower = state => { const tot = state.factions.filter(f => f.alive).map(f => state.fleets.filter(fl => fl.owner === f.id).reduce((a, fl) => a + G.fleetPower(state, fl), 0)); return tot.reduce((a, b) => a + b, 0) / Math.max(1, tot.length); };
  const sealStrength = state => Math.round(Math.max(120, avgPower(state) * Math.min(0.35, 0.12 + 0.0015 * state.turn)));
  function wakeSealGuard(state, f, pl) {
    const hp = sealStrength(state);
    pl.ruin.guard = { hp, max: hp, turn: state.turn, by: f.id, tried: {} };
    for (const o of state.factions) if (o.alive && (o.id === f.id || o.explored.includes(pl.systemId)))
      G.message(state, o.id, o.id === f.id ? 'msgSealGuard' : 'msgSealGuardOther', { planet: pl.name, hp, by: f.id, name: factionName(state, o.id, f.id) || '?' }, { story: true, planetId: pl.id, sysId: pl.systemId, sealGuard: 1 });
  }
  const sealGuards = state => state.planets.filter(p => p.ruin && p.ruin.guard);
  const sealGuardAt = (state, sysId) => state.planets.find(p => p.systemId === sysId && p.ruin && p.ruin.guard) || null;
  // Beim Rundenende: jede Flotte eines Volks im System eines erwachten Wächters muss kämpfen
  async function sealBattles(state, fid, resolver, progress) {
    const f = G.faction(state, fid); if (!f || !f.alive) return;
    for (const pl of sealGuards(state)) {
      const g = pl.ruin.guard; g.tried = g.tried || {};
      const fleets = state.fleets.filter(fl => fl.owner === fid && fl.systemId === pl.systemId && fl.dest == null && G.fleetShipCount(fl) > 0);
      if (!fleets.length || g.tried[fid] === state.turn) continue;
      g.tried[fid] = state.turn;
      const { win, left, full, lost, report } = await fight(state, f, pl.systemId, g.hp, resolver);
      if (win) {
        delete pl.ruin.guard;
        G.ruinArtifact(state, f, pl, 'msgSealGuardWin');
        for (const o of state.factions) if (o.alive && o.id !== fid && (o.id === pl.owner || o.explored.includes(pl.systemId)))
          G.message(state, o.id, 'msgSealGuardWon', { planet: pl.name, name: factionName(state, o.id, fid) || '?', lost }, { story: true, planetId: pl.id, sysId: pl.systemId });
      } else {
        const before = g.hp;
        g.hp = Math.max(Math.round(g.max * 0.1), Math.round(g.hp * Math.min(1, left / Math.max(1, full))));
        G.message(state, fid, 'msgSealGuardFail', { planet: pl.name, lost, dmg: Math.round((before - g.hp) / g.max * 100) }, { story: true, planetId: pl.id, sysId: pl.systemId, lost, reportId: report.id });
      }
      if (f.isHuman && progress) await progress({ type: 'report', report });
    }
  }
  // KI: Siegchance gegen einen Siegelwächter (ohne den Spielstand zu ändern)
  function sealOdds(state, fid, pl) {
    const C = ST.Combat, keep = state.nextId, cnt = ensureGuardian(state).fleetCounter;
    const { b, gfl } = battleVs(state, fid, pl.systemId, pl.ruin.guard.hp);
    C.aiTactics(state, b, 'D'); C.aiTactics(state, b, 'A');
    const odds = C.winChance(state, b, 'A', 12);
    state.fleets = state.fleets.filter(x => x !== gfl); state.nextId = keep; state.factions[GUARDIAN].fleetCounter = cnt;
    return odds;
  }

  // ---------- Die Wahl im Archiv ----------
  // Wer Kapitel 5 gefunden hat, hat sich dort für Auun oder Oruneth entschieden. Passt die Wahl im Archiv dazu, wirkt sie stärker.
  function kinPick(state, fid) { const c = state.story && state.story.chapters.find(x => x.n === 5); return c && c.by === fid ? c.pick || null : null; }
  const popLossRate = (state, fid) => FX.awakenPop * (kinPick(state, fid) === 'a' ? 0.5 : 1);
  const sealExtra = (state, fid) => (kinPick(state, fid) === 'b' ? FX.kinSeal : 0);
  function choiceFx(state, fid) {
    const f = G.faction(state, fid);
    const mine = state.planets.filter(p => p.owner === fid);
    const pop = mine.reduce((a, p) => a + p.pop, 0);
    const closed = state.planets.filter(p => p.ruin && p.ruin.stage < 3).length;
    const rivals = state.factions.filter(o => o.alive && o.id !== fid).length;
    const k5 = kinPick(state, fid);
    const aw = [['+', 'resPct', FX.awakenRes * 100], ['-', 'popLoss', pop * popLossRate(state, fid)], ['-', 'attAll', -FX.awakenAtt]];
    const se = [['+', 'shieldPct', (FX.sealShield + sealExtra(state, fid)) * 100], ['+', 'defPct', FX.sealDef * 100], ['-', 'ruinsClosed', closed]];
    if (k5 === 'a') aw.splice(2, 0, ['+', 'kinAwaken']);
    if (k5 === 'b') se.splice(1, 0, ['+', 'kinSeal', FX.kinSeal * 100]);
    return {
      awaken: aw,
      seal: se,
      share: [['+', 'resPct', FX.shareRes * 100], ['!', 'rivalsRes', rivals, FX.shareRes * 100], ['+', 'attAllUp', FX.shareAtt]],
      _f: f,
    };
  }
  function choose(state, fid, opt) {
    const st = state.story; if (!st || st.choice || !CHOICES.includes(opt)) return;
    st.choice = { by: fid, opt, turn: state.turn };
    st.pendingChoice = null;
    const f = G.faction(state, fid);
    if (opt === 'awaken') {
      f.storyRes = (f.storyRes || 0) + FX.awakenRes;
      for (const p of state.planets) if (p.owner === fid) p.pop = Math.max(0.2, p.pop * (1 - popLossRate(state, fid)));
      for (const o of state.factions) if (o.id !== fid && o.alive) G.adjustAttitude(state, o.id, fid, FX.awakenAtt);
    } else if (opt === 'seal') {
      f.storySeal = true;
      f.storySealExtra = sealExtra(state, fid);
      for (const p of state.planets) if (p.ruin && (p.ruin.stage < 3 || p.ruin.guard)) { p.ruin.stage = 3; p.ruin.sealed = true; delete p.ruin.guard; p.queue = p.queue.filter(q => q.kind !== 'dig'); }
      for (const p of state.planets) if (p.owner === fid) p.def = Math.min(G.maxDef(state, p), p.def * (1 + FX.sealDef));
    } else {
      st.shared = true;
      for (const o of state.factions) if (o.id !== fid && o.alive) G.adjustAttitude(state, o.id, fid, FX.shareAtt);
    }
    broadcast(state, 'msgChoice', { by: fid, opt }, { choice: opt });
  }
  // KI entscheidet nach ihrer Haltung
  function aiChoice(state, f) {
    const stance = (f.traits && f.traits.stance) || 'defensive', strat = f.traits && f.traits.strategy;
    if (stance === 'peaceful') return 'share';
    // Passt die eigene Antwort aus Kapitel 5 zu einer Seite, nutzt das Volk den Vorteil, wenn es seiner Haltung nicht widerspricht
    const k5 = kinPick(state, f.id);
    if (k5 === 'a' && stance !== 'isolationist') return 'awaken';
    if (k5 === 'b' && stance !== 'aggressive') return 'seal';
    if (stance === 'aggressive' || stance === 'xenophobic' || strat === 'technologist') return 'awaken';
    if (stance === 'isolationist' || stance === 'defensive') return 'seal';
    return 'share';
  }
  // Wirkungen für die Spielwerte
  function researchBonus(state, f) { return (f.storyRes || 0) + (state.story && state.story.shared ? FX.shareRes : 0) + (ST.Ithran ? ST.Ithran.researchBonus(state) : 0); }
  // Relikte der Wächter verstärken Schilde und Abwehr
  const relic = (state, f, k) => (ST.Ithran && state ? ST.Ithran.relicFx(state, f, k) : 0);
  function shieldMult(f, state) { return (f && f.storySeal ? 1 + FX.sealShield + (f.storySealExtra || 0) : 1) + relic(state, f, 'shield'); }
  function defMult(f, state) { return (f && f.storySeal ? 1 + FX.sealDef : 1) + relic(state, f, 'def'); }

  // ---------- Kleine Entscheidungen beim eigenen Fund (je Kapitel zwei Wege) ----------
  // Jede Wahl gibt einen anderen Vorteil und taucht später in der Geschichte wieder auf.
  const PICKS = {
    1: { a: ['rp:0.35'], b: ['popHome:0.6'] },
    2: { a: ['popAll:0.15'], b: ['splinter', 'rp:0.1'] },
    3: { a: ['rp:0.3'], b: ['map', 'cr:1'] },
    4: { a: ['credits:4', 'att:10'], b: ['rp:0.6', 'popHome:-0.4'] },
    5: { a: ['rp:0.4'], b: ['att:15', 'cr:1'] },
    6: { a: ['att:10', 'cr:1.5'], b: ['rp:0.5', 'att:-10'] },
    7: { a: ['att:20', 'popAll:0.1'], b: ['rp:0.4', 'credits:3'] },
    8: { a: ['cr:2', 'credits:3'], b: ['def:0.3', 'att:5'] },
  };
  const income = (state, fid) => { const t = G.factionTotals(state, fid); return Math.max(10, t.credits - t.upkeep); };
  // Werte für die Anzeige und die Anwendung: [Vorzeichen, Art, Zahl]
  function pickFx(state, fid, n) {
    const P = PICKS[n]; if (!P) return null;
    const f = G.faction(state, fid), r = f.research, out = {};
    const tc = r.current && G.lvl(f, r.current) < D.TECH_MAX ? D.techCost(G.lvl(f, r.current)) : null;
    const mine = state.planets.filter(p => p.owner === fid);
    for (const k of ['a', 'b']) out[k] = P[k].map(e => {
      const [kind, v] = e.split(':'), x = +v;
      switch (kind) {
        case 'rp': return tc ? ['+', 'rpGain', Math.round(tc * x)] : ['+', 'creditsGain', Math.round(income(state, fid) * x * 8)];
        case 'cr': return ['+', 'crGain', Math.round((30 + 8 * n) * x)];
        case 'credits': return ['+', 'creditsGain', Math.round(Math.max(60, income(state, fid) * x))];
        case 'popHome': return [x > 0 ? '+' : '-', x > 0 ? 'popHome' : 'popHomeLoss', Math.abs(x)];
        case 'popAll': return ['+', 'popColonies', Math.round(Math.max(0.5, mine.length * x) * 10) / 10, mine.length];
        case 'att': return [x > 0 ? '+' : '-', x > 0 ? 'attAllUp' : 'attAll', Math.abs(x)];
        case 'def': return ['+', 'defPct', Math.round(x * 100)];
        case 'map': return ['+', 'mapNear', 1];
        case 'splinter': return ['+', 'splinterGain', 1];
      }
      return null;
    }).filter(Boolean);
    return out;
  }
  function pick(state, fid, n, opt) {
    const st = state.story; if (!st) return null;
    const c = st.chapters.find(x => x.n === n);
    if (!c || c.by !== fid || c.pick || !PICKS[n] || !['a', 'b'].includes(opt)) return null;
    const fx = pickFx(state, fid, n)[opt], f = G.faction(state, fid);
    const home = state.planets[f.home] && state.planets[f.home].owner === fid ? state.planets[f.home] : state.planets.find(p => p.owner === fid);
    const mine = state.planets.filter(p => p.owner === fid);
    let splinter = null;
    for (const e of PICKS[n][opt]) {
      const [kind, v] = e.split(':'), x = +v;
      if (kind === 'rp') { if (f.research.current && G.lvl(f, f.research.current) < D.TECH_MAX) f.research.progress += Math.round(D.techCost(G.lvl(f, f.research.current)) * x); else f.credits += Math.round(income(state, fid) * x * 8); }
      else if (kind === 'cr') f.crystal += Math.round((30 + 8 * n) * x);
      else if (kind === 'credits') f.credits += Math.round(Math.max(60, income(state, fid) * x));
      else if (kind === 'popHome' && home) home.pop = Math.max(0.2, Math.min(Math.max(home.pop, G.maxPop(state, home)), home.pop + x));
      else if (kind === 'popAll') { const per = Math.max(0.5, mine.length * x) / Math.max(1, mine.length); for (const p of mine) p.pop = Math.min(G.maxPop(state, p), p.pop + per); }
      else if (kind === 'att') { for (const o of state.factions) if (o.alive && o.id !== fid && f.contacts.includes(o.id)) G.adjustAttitude(state, o.id, fid, x); }
      else if (kind === 'def') { for (const p of mine) p.def = Math.min(G.maxDef(state, p), p.def + G.maxDef(state, p) * x); }
      else if (kind === 'map') {
        const mo = openMission(state), ref = mo ? state.systems[mo.sysId] : null;
        if (ref) for (const sy of state.systems) if (G.dist(sy, ref) <= 220) G.chart(state, f, sy.id, 'story', '');
      } else if (kind === 'splinter' && ST.Ithran) { splinter = ST.Ithran.findSplinter(state, fid, 'chapter', { chapter: n, planetId: c.planetId, sysId: c.planetId == null ? c.sysId : undefined }); if (!splinter) f.crystal += 40; }
    }
    c.pick = opt; c.pickFx = fx;
    return { fx, splinter };
  }
  // Die KI wählt ohne Fenster
  function aiPick(state, f, n) { if (PICKS[n]) pick(state, f.id, n, G.rand(state) < 0.5 ? 'a' : 'b'); }
  // Frühere eigene Wahl, die in einem späteren Kapitel wieder auftaucht (einmal je Wahl)
  function echoFor(state, fid, n) {
    const st = state.story; if (!st) return null;
    return st.chapters.find(c => c.n < n && c.by === fid && c.pick && !c.echoed) || null;
  }

  // ---------- Wettlauf: Vorwarnung, wenn ein anderes Volk kurz vor einem Fund steht ----------
  function raceWarnings(state, fid) {
    const st = state.story; if (!st || known(state) >= CHAPTERS) return;
    const f = G.faction(state, fid); if (!f || !f.alive) return;
    st.warned = st.warned || {};
    const warn = (key, by, what, where, n, extra) => {
      if (st.warned[key] != null) return;
      st.warned[key] = state.turn;
      G.message(state, fid, 'msgStoryRace', { by, name: factionName(state, fid, by) || '?', what, where, n }, Object.assign({ story: true, race: what }, extra));
    };
    const fragNext = nextEntry(state) === 'f';
    // Grabung kurz vor dem Ziel (Stufe 1 oder 2 liefert ein Bruchstück)
    if (fragNext) for (const pl of state.planets) {
      if (!pl.ruin || pl.owner == null || pl.owner === fid || pl.ruin.stage >= 2) continue;
      const q = pl.queue && ST.Game.laneHead(pl, 0);
      if (!q || q.kind !== 'dig' || q.wait > 0 || q.progress < q.cost.ind * 0.5) continue;
      if (!f.explored.includes(pl.systemId)) continue;
      warn('dig' + pl.id + '_' + pl.ruin.stage, pl.owner, 'dig', pl.name, 1, { planetId: pl.id });
    }
    // Flotten auf dem Weg zu einem Glyphenstein oder zur offenen Mission
    const mo = openMission(state);
    for (const fl of state.fleets) {
      if (fl.owner === fid || fl.dest == null) continue;
      const sy = state.systems[fl.dest]; if (!sy) continue;
      const isSite = fragNext && st.sites.some(x => x.sysId === fl.dest && x.by == null && f.explored.includes(x.sysId));
      const isMission = mo && mo.sysId === fl.dest && (mo.id !== 'guardian' || G.fleetArmed(fl));
      if (!isSite && !isMission) continue;
      const eta = G.etaTurns(state, fl, sy); if (eta > 2) continue;
      warn((isMission ? 'mis' + mo.id : 'site' + fl.dest) + '_' + fl.owner, fl.owner, isMission ? 'mission' : 'site', sy.name, eta, { sysId: sy.id });
    }
  }
  // Rangliste im Wettlauf um das Erbe
  function race(state) {
    const st = state.story, it = state.ithran; if (!st) return [];
    return state.factions.filter(f => f.alive || st.chapters.some(c => c.by === f.id)).map(f => {
      const ch = st.chapters.filter(c => c.by === f.id).length;
      const mis = MISSIONS.filter(m => st.missions[m] && st.missions[m].by === f.id).length;
      const spl = it ? Object.values(it.splinters).filter(x => x.by === f.id).length : 0;
      const rel = it ? Object.values(it.relics).filter(x => x === f.id).length : 0;
      return { fid: f.id, ch, mis, spl, rel, pts: ch * 3 + mis * 3 + spl + rel * 2 };
    }).sort((a, b) => b.pts - a.pts);
  }

  // ---------- Für KI und Oberfläche ----------
  // Ziele, die ein Volk gerade anfliegen sollte: offene Mission (wenn bekannt) und bekannte Fundstellen
  function targets(state, fid) {
    const st = state.story; if (!st) return [];
    const f = G.faction(state, fid), out = [];
    const mo = openMission(state);
    if (mo) out.push({ sysId: mo.sysId, kind: mo.id, armed: mo.id === 'guardian', hp: mo.hp });
    for (const s of st.sites) if (s.by == null && f.explored.includes(s.sysId)) out.push({ sysId: s.sysId, kind: 'site' });
    if (ST.Ithran) out.push(...ST.Ithran.targets(state, fid));
    return out;
  }
  function siteAt(state, sysId) { return state.story ? state.story.sites.find(s => s.sysId === sysId) : null; }
  function missionAt(state, sysId) {
    const st = state.story; if (!st) return null;
    const id = MISSIONS.find(m => st.missions[m] && st.missions[m].sysId === sysId && st.missions[m].open != null);
    return id ? Object.assign({ id }, st.missions[id]) : null;
  }
  // Wer hat wie viel beigetragen (Bruchstücke, Missionen)
  function standings(state) {
    const st = state.story; if (!st) return [];
    return state.factions.map(f => ({ fid: f.id, frags: st.frags.filter(x => x.by === f.id).length, missions: MISSIONS.filter(m => st.missions[m] && st.missions[m].by === f.id) }));
  }
  // Was als Nächstes gebraucht wird
  function nextStep(state) {
    const n = known(state) + 1;
    if (n > CHAPTERS) return null;
    const e = SEQ[n - 1];
    if (e === 'f') return { n, kind: 'frag', have: state.story.frags.length - fragsNeeded(n - 1), banked: state.story.frags.length >= fragsNeeded(n) };
    return { n, kind: 'mission', mission: e, sysId: state.story.missions[e] && state.story.missions[e].sysId };
  }

  ST.Story = {
    CHAPTERS, SEQ, MISSIONS, CHOICES, FX, act, init, migrate, tick, onDig, check, choose, choiceFx, kinPick, aiChoice, openMission, targets,
    siteAt, missionAt, standings, nextStep, known, researchBonus, shieldMult, defMult,
    PICKS, pickFx, pick, echoFor, raceWarnings, race, fleetCtx, captainOf,
    GUARDIAN, ensureGuardian, guardianOdds, orderGuardian, guardianBattles,
    wakeSealGuard, sealGuards, sealGuardAt, sealBattles, sealOdds, sealStrength,
  };
})();
