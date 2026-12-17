// Ascendis: Glyph Crown – Kampfsystem (Raumkampf mit Planetenabwehr, Formationen, Zielprioritäten)
(function () {
  const D = ST.DATA, G = ST.Game;

  // Baut eine Schlacht zwischen Angreifer a und Verteidiger d im System sysId
  function createBattle(state, sysId, a, d) {
    const units = [];
    let uid = 1;
    const addFleetUnits = (fid, side) => {
      const m = G.techMult(state, fid);
      for (const fl of state.fleets) {
        if (fl.owner !== fid || fl.systemId !== sysId) continue;
        for (const cls of D.SHIP_ORDER) {
          const n = fl.ships[cls] || 0;
          const s = D.SHIPS[cls];
          for (let i = 0; i < n; i++) {
            units.push({
              uid: uid++, side, fid, fleetId: fl.id, cls, civil: !!s.civil, size: s.size,
              speed: 55 * s.speed * m.speed, vet: G.fleetStars(fl), wear: G.fleetWear(fl), outpost: fl.stance === 'outpost',
              atk: s.atk * m.atk, hullMax: s.hull * m.hull, hull: s.hull * m.hull,
              shieldMax: s.shield * m.shield, shield: s.shield * m.shield, dealt: 0,
              bomb: s.bomb == null ? 1 : s.bomb, flak: !!s.flak, raid: !!s.raid, ram: !!s.ram,
            });
            // Jägerstaffeln der Träger (werden zwischen den Schlachten ersetzt)
            for (let w = 0; w < (s.wings || 0); w++) units.push({
              uid: uid++, side, fid, fleetId: fl.id, cls: 'wing', wing: true, civil: false, size: 1,
              atk: D.WING.atk * m.atk, hullMax: D.WING.hull * m.hull, hull: D.WING.hull * m.hull, shieldMax: 0, shield: 0, dealt: 0, bomb: 0.5,
            });
          }
        }
      }
    };
    addFleetUnits(a, 'A');
    addFleetUnits(d, 'D');
    // Planetenabwehr des Verteidigers
    for (const pid of state.systems[sysId].planets) {
      const pl = state.planets[pid];
      if (pl.owner !== d) continue;
      const pm = G.techMult(state, d);
      // Abwehrraketen: jede Rakete ein kleines Ziel, das jede Runde feuert
      for (let k = 0; k < (pl.missiles || 0); k++) units.push({
        uid: uid++, side: 'D', fid: d, planetId: pid, cls: 'missile', missile: true, civil: false, size: 1,
        atk: D.MISSILE.atk * pm.atk, hullMax: D.MISSILE.hull * pm.hull, hull: D.MISSILE.hull * pm.hull, shieldMax: 0, shield: 0, dealt: 0,
      });
      if (pl.def <= 0) continue;
      units.push({
        uid: uid++, side: 'D', fid: d, planetId: pid, cls: 'planet', civil: false, size: 6,
        atk: G.planetAtk(state, pl), hullMax: G.maxDef(state, pl), hull: pl.def,
        shieldMax: G.planetShield(state, pl), shield: G.planetShield(state, pl), dealt: 0,
      });
    }
    const snapshot = side => countBy(units.filter(u => u.side === side && !u.wing));
    // Stellung der verteidigenden Flotte: Vorposten, wenn der Großteil der Kampfkraft so steht
    const uPow = u => u.atk + D.wingAtk(D.SHIPS[u.cls]);
    const dShips = units.filter(u => u.side === 'D' && u.planetId == null && !u.wing && uPow(u) > 0);
    const outPow = dShips.filter(u => u.outpost).reduce((t, u) => t + uPow(u), 0), allPow = dShips.reduce((t, u) => t + uPow(u), 0);
    // Kampfrechner (Sensorik) und Psi: Vorteil gegenüber dem Gegner
    const ma = G.techMult(state, a), md = G.techMult(state, d);
    const b = {
      sysId, a, d, units, round: 0, maxRounds: MAX_ROUNDS, over: false, winner: null, retreated: null,
      formation: { A: 'line', D: 'line' }, priority: { A: 'biggest', D: 'biggest' },
      order: { A: 'attack', D: 'attack' }, allout: { A: false, D: false }, cmd: { A: 'attack', D: 'attack' }, humanFid: 0,
      computer: { A: ma.computer, D: md.computer }, psi: { A: ma.psi, D: md.psi }, neutron: { A: ma.neutron, D: md.neutron },
      // Erfindungen: Feuerleitung/Vorahnung (Treffer), Störsender des Gegners im System, Psi-Techniken
      hitBonus: { A: ma.hit - (jam(state, sysId, d) ? 0.1 : 0), D: md.hit - (jam(state, sysId, a) ? 0.1 : 0) },
      early: { A: G.tfx(G.faction(state, a), 'earlyRetreat') > 0, D: G.tfx(G.faction(state, d), 'earlyRetreat') > 0 },
      noFlee: { A: G.tfx(G.faction(state, a), 'noFlee') > 0, D: G.tfx(G.faction(state, d), 'noFlee') > 0 },
      storm: { A: G.tfx(G.faction(state, a), 'flee') > 0, D: G.tfx(G.faction(state, d), 'flee') > 0 },
      before: { A: snapshot('A'), D: snapshot('D') }, rounds: [],
    };
    b.hasPlanet = units.some(u => u.side === 'D' && u.planetId != null);
    setPosture(b, b.hasPlanet && dShips.length && outPow > allPow / 2 ? 'outpost' : 'orbit');
    b.hist = [{ A: power(b, 'A'), D: power(b, 'D') }];
    return b;
  }
  // Stellung: Im Orbit kämpfen Flotte und Planet ab Runde 1 zusammen; als Vorposten fängt die Flotte allein ab,
  // die Planetenabwehr greift erst ab Runde OUTPOST_JOIN ein
  const OUTPOST_JOIN = 4;
  // Gefechtsdauer: in jeder Runde kommt nur ein Teil der Einheiten zum Schuss (jede im eigenen Takt,
  // im Schnitt 3 von 5 Runden), dafür gibt es mehr Runden. Jeder Schuss bleibt so stark wie zuvor.
  // So kippt ein Gefecht über mehrere Runden, man sieht den Verlauf und hat Zeit für einen Rückzug.
  // Schildladung und Psi-Flucht je Runde sind im selben Maß verringert, damit das Kräfteverhältnis gleich bleibt.
  const ROUND_DMG = 0.6, MAX_ROUNDS = 8, OPENING = 2;
  // Rundenbefehl: in jeder Lagepause wählbar, gilt ab der nächsten Runde (KI nach denselben Regeln)
  const CMDS = {
    attack: { atk: 1, taken: 1, hit: 0 },
    focus: { atk: 1, taken: 1.1, hit: -0.1, focus: true },  // alle auf das gefährlichste Ziel, Trefferchance −10 %
    guard: { atk: 0.75, taken: 0.65, hit: 0 },           // Schilde hoch: −35 % erlittener, −25 % eigener Schaden
  };
  const cmdOf = (b, side) => CMDS[(b.cmd && b.cmd[side]) || 'attack'];
  function setPosture(b, p) {
    b.posture = b.hasPlanet ? p : null;
    for (const u of b.units) if (u.side === 'D' && u.planetId != null) u.join = b.posture === 'outpost' ? OUTPOST_JOIN : 0;
  }
  function power(b, side) {
    return b.units.filter(u => u.side === side && u.hull > 0 && !u.fled).reduce((t, u) => t + u.atk * 2 + (u.hull + u.shield) * 0.5, 0);
  }
  const inPlay = (b, u) => !u.join || b.round >= u.join;
  // Störsender: ein Planet des Volkes fid mit Störsender in diesem System
  function jam(state, sysId, fid) {
    return state.systems[sysId].planets.some(pid => { const p = state.planets[pid]; return p.owner === fid && (p.buildings.jammer || 0) > 0; });
  }
  // Trefferchance: 85 % Grundwert, ±6 % je Stufe Kampfrechner-Vorsprung, dazu Erfindungen und Störsender
  function hitChance(b, side) {
    const o = side === 'A' ? 'D' : 'A';
    const hb = b.hitBonus ? b.hitBonus[side] : 0;
    return Math.max(0.5, Math.min(0.98, 0.85 + 0.06 * (b.computer[side] - b.computer[o]) + hb + cmdOf(b, side).hit));
  }
  // Ab welcher Runde ein Rückzug möglich ist: mit besserem Kampfrechner oder Vorahnung sofort, sonst ab Runde 2
  function retreatRound(b, side) { const o = side === 'A' ? 'D' : 'A'; return b.computer[side] > b.computer[o] || (b.early && b.early[side]) ? 0 : 1; }
  function canRetreat(b, side) { return !b.over && b.round >= retreatRound(b, side) && alive(b, side).some(u => !u.missile && u.cls !== 'planet'); }
  function countBy(list) {
    const c = {};
    for (const u of list) c[u.cls] = (c[u.cls] || 0) + 1;
    return c;
  }
  const alive = (b, side) => b.units.filter(u => u.side === side && u.hull > 0 && !u.fled);
  const sideArmed = (b, side) => alive(b, side).some(u => u.atk > 0);

  // Kampf überhaupt nötig? (mindestens eine Seite bewaffnet und beide Seiten vorhanden)
  function battleNeeded(b) {
    return alive(b, 'A').length > 0 && alive(b, 'D').length > 0 && (sideArmed(b, 'A') || sideArmed(b, 'D'));
  }

  // Welche Befehle, Formationen und Ziele hier überhaupt Sinn ergeben (z. B. kein Durchbruch ohne gegnerischen Planeten)
  function choices(b, side) {
    const other = side === 'A' ? 'D' : 'A';
    const foe = b.units.filter(u => u.side === other && !u.wing), mine = b.units.filter(u => u.side === side && !u.wing);
    const foePlanet = foe.some(u => u.cls === 'planet' || u.missile), foeCivil = foe.some(u => u.civil), ownCivil = mine.some(u => u.civil);
    const ok = { breach: foePlanet, evade: ownCivil, ring: ownCivil, civil: foeCivil, defenses: foePlanet };
    const fit = k => ok[k] !== false;
    return { orders: Object.keys(D.ORDERS).filter(fit), formations: Object.keys(D.FORMATIONS).filter(fit), priorities: D.PRIORITIES.filter(fit) };
  }
  // Ungültige Wahl auf den Standard zurücksetzen (gilt für Spieler und KI gleich)
  function sanitize(b, side) {
    const c = choices(b, side);
    if (!c.orders.includes(b.order[side])) b.order[side] = 'attack';
    if (!c.formations.includes(b.formation[side])) b.formation[side] = 'line';
    if (!c.priorities.includes(b.priority[side])) b.priority[side] = 'biggest';
    return c;
  }

  function chooseTarget(state, b, side, enemies, u) {
    const pr = b.priority[side];
    let list = enemies;
    const enemySide = side === 'A' ? 'D' : 'A';
    // Ausweichen: Zivilschiffe des Gegners bleiben verborgen, solange andere Ziele da sind
    if (D.ORDERS[b.order[enemySide]].hideCivil) { const c = list.filter(x => !x.civil); if (c.length) list = c; }
    // Durchbruch: zuerst Planetenabwehr und Raketen
    if (D.ORDERS[b.order[side]].planetFirst) { const c = list.filter(x => x.cls === 'planet' || x.missile); if (c.length) list = c; }
    // Flak sucht kleine Ziele, Rammdrohnen die größten
    if (u && u.flak) { const c = list.filter(x => x.size <= 1); if (c.length && G.rand(state) < 0.7) list = c; }
    if (u && u.ram) return list.reduce((m, x) => (x.hullMax + x.shieldMax > m.hullMax + m.shieldMax ? x : m));
    // Feuer bündeln: alle auf das gefährlichste Ziel, bei Gleichstand das angeschlagenste
    if (cmdOf(b, side).focus) return list.reduce((m, x) => (x.atk > m.atk || (x.atk === m.atk && x.hull + x.shield < m.hull + m.shield) ? x : m));
    if (pr === 'civil') { const c = enemies.filter(u => u.civil); if (c.length) list = c; }
    if (pr === 'defenses') { const c = enemies.filter(u => u.cls === 'planet'); if (c.length) list = c; }
    if (pr === 'weakest') return list.reduce((m, u) => (u.hull + u.shield < m.hull + m.shield ? u : m));
    if (pr === 'biggest') {
      // größte Ziele zuerst, aber Feuer etwas streuen
      const sorted = list.slice().sort((x, y) => y.hullMax + y.shieldMax - (x.hullMax + x.shieldMax));
      const top = sorted.filter(u => u.hullMax + u.shieldMax >= (sorted[0].hullMax + sorted[0].shieldMax) * 0.8);
      return G.pick(state, top);
    }
    return G.pick(state, list);
  }

  // Ein Schuss von u auf t (mult: Zusatzfaktor, z. B. bei der Verfolgung)
  function fireShot(state, b, u, t, mult, shots) {
      const enemySide = u.side === 'A' ? 'D' : 'A';
      const fm = D.FORMATIONS[b.formation[u.side]];
      const tf = D.FORMATIONS[b.formation[enemySide]];
      const om = D.ORDERS[b.order[u.side]], ot = D.ORDERS[b.order[enemySide]];
      // Fehlschuss nach Kampfrechner
      if (!u.ram && G.rand(state) > hitChance(b, u.side) + 0.03 * (u.vet || 0)) { shots.push({ from: u.uid, to: t.uid, dmg: 0, miss: true }); return; }
      let dmg = u.atk * (0.8 + G.rand(state) * 0.4) * (b.storm && b.storm[enemySide] ? 0.9 : 1) * fm.atk * om.atk * (b.allout[u.side] ? D.ALLOUT.atk : 1);
      if (fm.firstRound && b.round <= OPENING) dmg *= fm.firstRound;
      dmg *= mult * (1 + 0.05 * (u.vet || 0));
      // Vorposten: Abfangvorteil in der ersten Runde; im Orbit deckt der Planetenschild die eigenen Schiffe
      if (b.posture === 'outpost' && u.side === 'D' && b.round <= OPENING && u.planetId == null) dmg *= 1.2;
      if (b.posture === 'orbit' && t.side === 'D' && t.planetId == null && b.units.some(x => x.cls === 'planet' && x.side === 'D' && x.hull > 0 && x.shield > 0)) dmg *= 0.88;
      dmg *= tf.dmgTaken * ot.taken * (b.allout[enemySide] ? D.ALLOUT.taken : 1) * cmdOf(b, u.side).atk * cmdOf(b, enemySide).taken;
      if (t.civil && tf.civilTaken) dmg *= tf.civilTaken;
      if (t.cls === 'planet' || t.missile) dmg *= (u.bomb == null ? 1 : u.bomb) * (om.bomb || 1);
      if (u.flak && t.size <= 1) dmg *= 2;
      if (u.raid && t.civil) dmg *= 1.5;
      // Neutronenwaffen durchschlagen einen Teil der Schilde
      const pierce = b.neutron[u.side] && !t.civil ? dmg * 0.3 : 0;
      const absorbed = Math.min(t.shield, dmg - pierce);
      t.shield -= absorbed;
      const hullDmg = dmg - absorbed;
      // Planeten: was durch den Schild in die Abwehr schlägt, trifft auch Gebäude und Städte (wird nach dem Gefecht abgerechnet)
      if (t.cls === 'planet') t.taken = (t.taken || 0) + Math.min(hullDmg, t.hull);
      t.hull = Math.max(0, t.hull - hullDmg);
      u.dealt += dmg;
      shots.push({ from: u.uid, to: t.uid, dmg, kill: t.hull <= 0, shieldHit: absorbed > 0 && hullDmg <= 0, ram: !!u.ram });
      // Rammdrohne vergeht beim Einschlag
      if (u.ram) u.hull = 0;
  }

  // Eine Kampfrunde; liefert die Schüsse für die Animation
  function stepRound(state, b) {
    if (b.over) return null;
    b.round++;
    const shots = [];
    // Ist die Vorpostenflotte schon zerschlagen, greift die Planetenabwehr sofort ein
    if (b.posture === 'outpost' && !alive(b, 'D').some(u => u.planetId == null)) for (const u of b.units) if (u.join) u.join = 0;
    const order = b.units.filter(u => u.hull > 0 && u.atk > 0 && !u.fled && inPlay(b, u));
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(G.rand(state) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (const u of order) {
      if (u.hull <= 0) continue;
      // Feuertakt: Ladung wächst je Runde um ROUND_DMG, bei voller Ladung schießt die Einheit
      if (u.charge == null) u.charge = G.rand(state);
      u.charge += ROUND_DMG;
      if (u.charge < 1) continue;
      u.charge -= 1;
      const enemySide = u.side === 'A' ? 'D' : 'A';
      const enemies = alive(b, enemySide).filter(x => inPlay(b, x));
      if (!enemies.length) continue;
      const t = chooseTarget(state, b, u.side, enemies, u);
      fireShot(state, b, u, t, 1, shots);
    }

    // Psi-Schock: kleine Schiffe der Seite mit schwächerer Psi-Wissenschaft fliehen gelegentlich aus dem Gefecht
    for (const side of ['A', 'D']) {
      const o = side === 'A' ? 'D' : 'A', diff = b.psi[o] - b.psi[side];
      // Gedankenschild schützt vor Flucht; Psi-Sturm des Gegners verdoppelt sie
      if (diff <= 0 || (b.noFlee && b.noFlee[side])) continue;
      const pf = diff * 0.03 * ROUND_DMG * (b.storm && b.storm[o] ? 2 : 1);
      for (const v of alive(b, side)) if (!v.missile && v.cls !== 'planet' && !v.wing && v.size <= 3 && G.rand(state) < pf) { v.fled = true; b.fled = b.fled || { A: 0, D: 0 }; b.fled[side]++; }
    }
    // Schilde laden zur Hälfte nach
    for (const u of b.units) if (u.hull > 0) u.shield = Math.min(u.shieldMax, u.shield + u.shieldMax * 0.5 * ROUND_DMG);
    b.rounds.push(shots);
    b.hist.push({ A: power(b, 'A'), D: power(b, 'D') });
    const aAlive = alive(b, 'A').length, dAlive = alive(b, 'D').length;
    if (!aAlive || !dAlive || b.round >= b.maxRounds || !(sideArmed(b, 'A') || sideArmed(b, 'D'))) endBattle(b);
    return shots;
  }
  function endBattle(b) {
    b.over = true;
    const aAlive = alive(b, 'A'), dAlive = alive(b, 'D');
    if (b.retreated) b.winner = b.retreated === 'A' ? 'D' : 'A';
    else if (!aAlive.length && dAlive.length) b.winner = 'D';
    else if (!dAlive.length && aAlive.length) b.winner = 'A';
    else if (!dAlive.some(u => u.atk > 0) && aAlive.some(u => u.atk > 0)) b.winner = 'A';
    else if (!aAlive.some(u => u.atk > 0) && dAlive.some(u => u.atk > 0)) b.winner = 'D';
    else b.winner = 'draw';
  }
  // ---------- Rückzug und Verfolgung ----------
  // Jede Gruppe ist so schnell wie ihr langsamstes Schiff. Ist der Verfolger schneller, holt er die Fliehenden ein.
  // Bei „Schnelle retten“ bleiben die Langsamen als Nachhut zurück und kämpfen eine Runde, die Schnellen entkommen.
  // Abgenutzte Schiffe (Verschleiß) können durch Triebwerksausfall liegen bleiben.
  const shipsOf = (b, side) => alive(b, side).filter(u => u.planetId == null && !u.wing);
  const minSpeed = list => list.length ? Math.min(...list.map(u => u.speed || 0)) : 0;
  function chaseSpeed(b, side) {
    const o = side === 'A' ? 'D' : 'A';
    const ch = shipsOf(b, o).filter(u => u.atk > 0);
    return ch.length ? minSpeed(ch) : 0;
  }
  function retreatPreview(b, side) {
    const fl = shipsOf(b, side), chase = chaseSpeed(b, side);
    const flee = minSpeed(fl);
    const slow = fl.filter(u => (u.speed || 0) <= chase), fast = fl.filter(u => (u.speed || 0) > chase);
    const risk = fl.length ? fl.reduce((t, u) => t + G.failRisk(u.wear || 0), 0) / fl.length : 0;
    return { flee, chase, caught: chase > 0 && chase > flee, slow: slow.length, fast: fast.length, risk };
  }
  function retreat(b, side, mode, state) {
    b.retreated = side;
    if (state && !b.over) pursue(state, b, side, mode || 'all');
    endBattle(b);
  }
  function pursue(state, b, side, mode) {
    const o = side === 'A' ? 'D' : 'A';
    const fleeing = shipsOf(b, side), chase = chaseSpeed(b, side);
    const chasers = shipsOf(b, o).filter(u => u.atk > 0);
    const pr = { mode, flee: Math.round(minSpeed(fleeing)), chase: Math.round(chase), caught: 0, lost: 0, broken: 0, escaped: 0 };
    b.pursuit = pr;
    if (!fleeing.length) return;
    // Triebwerksausfall bei abgenutzten Schiffen
    for (const u of fleeing) if (G.rand(state) < G.failRisk(u.wear || 0)) { u.broken = true; pr.broken++; }
    let caught;
    if (!chasers.length) caught = [];
    else if (mode === 'fast') caught = fleeing.filter(u => u.broken || (u.speed || 0) <= chase);
    else caught = chase > minSpeed(fleeing.filter(u => !u.broken)) ? fleeing : fleeing.filter(u => u.broken);
    for (const u of fleeing) if (!caught.includes(u)) u.escaped = true;
    pr.caught = caught.length; pr.escaped = fleeing.length - caught.length;
    if (!caught.length) return;
    const shots = [];
    // Verfolger feuern; die Nachhut wehrt sich, wer flieht, nicht
    const shooters = chasers.concat(mode === 'fast' ? caught.filter(u => u.atk > 0) : []);
    for (let i = shooters.length - 1; i > 0; i--) { const j = Math.floor(G.rand(state) * (i + 1)); [shooters[i], shooters[j]] = [shooters[j], shooters[i]]; }
    for (const u of shooters) {
      if (u.hull <= 0) continue;
      const targets = (u.side === o ? caught : chasers).filter(x => x.hull > 0);
      if (!targets.length) continue;
      fireShot(state, b, u, chooseTarget(state, b, u.side, targets, u), mode === 'fast' ? 1 : 0.7, shots);
    }
    pr.lost = caught.filter(u => u.hull <= 0).length;
    b.pursuitShots = shots;
    b.rounds.push(shots);
    b.hist.push({ A: power(b, 'A'), D: power(b, 'D') });
  }
  // KI wählt die Rückzugsart: Schnelle retten, wenn sie den wertvolleren Teil ausmachen
  function aiRetreatMode(b, side) {
    const fl = shipsOf(b, side), chase = chaseSpeed(b, side);
    const val = l => l.reduce((t, u) => t + u.atk * 2 + u.hullMax * 0.5, 0);
    const slow = fl.filter(u => (u.speed || 0) <= chase), fast = fl.filter(u => (u.speed || 0) > chase);
    return slow.length && fast.length && val(fast) >= val(slow) ? 'fast' : 'all';
  }
  function allOut(b, side) { b.allout[side] = true; }
  function runAll(state, b) {
    while (!b.over) {
      stepRound(state, b);
      for (const side of ['A', 'D']) {
        if (b.over) continue;
        if ((side === 'A' ? b.a : b.d) !== b.humanFid) aiMidBattle(state, b, side);
        // Automatisch geführte Spielerseite: Rundenbefehl nach derselben Regel wie die KI (nicht in der Vorschau der Siegchance)
        else if (!b.fixedCmd && b.round >= 1) b.cmd[side] = aiCmd('prudent', sideRatio(b, side));
      }
    }
  }

  // KI-Wahl für Formation/Priorität
  function aiTactics(state, b, side) {
    const mine = alive(b, side), theirs = alive(b, side === 'A' ? 'D' : 'A');
    const pow = l => l.reduce((s, u) => s + u.atk * 2 + (u.hull + u.shield) * 0.5, 0);
    const ratio = pow(mine) / Math.max(1, pow(theirs));
    b.formation[side] = mine.some(u => u.civil) && ratio < 2 ? 'ring' : ratio > 1.3 ? 'wedge' : ratio > 0.9 ? 'pincer' : 'line';
    b.priority[side] = theirs.some(u => u.cls === 'planet') && side === 'A' ? 'biggest' : theirs.some(u => u.civil) && ratio > 1.5 ? 'civil' : 'biggest';
    const tac = G.traitOf(state, side === 'A' ? b.a : b.d, 'tactics') || 'prudent';
    // Stellung der KI-Verteidiger: starke Flotte fängt als Vorposten ab und schont den Planeten, schwache bleibt im Orbit
    if (side === 'D' && b.hasPlanet) {
      const ships = mine.filter(u => u.planetId == null), sp = pow(ships);
      setPosture(b, ships.length && sp / Math.max(1, pow(theirs)) > (tac === 'cautious' ? 1.4 : tac === 'prudent' ? 1.15 : 0.95) ? 'outpost' : 'orbit');
    }
    b.order[side] = mine.some(u => u.civil) && ratio < 1.2 ? 'evade' : side === 'A' && theirs.some(u => u.cls === 'planet' || u.missile) && ratio > 1.2 ? 'breach'
      : tac === 'manic' ? 'ram' : tac === 'cautious' || ratio < 0.8 ? 'defend' : 'attack';
    sanitize(b, side);
  }
  // KI entscheidet während der Schlacht: Rückzug oder Großangriff je nach Taktik
  function aiMidBattle(state, b, side) {
    if (b.over || b.round < 1) return;
    const mine = alive(b, side), theirs = alive(b, side === 'A' ? 'D' : 'A');
    const pow = l => l.reduce((s, u) => s + u.atk * 2 + (u.hull + u.shield) * 0.5, 0);
    const ratio = pow(mine) / Math.max(1, pow(theirs));
    const tac = G.traitOf(state, side === 'A' ? b.a : b.d, 'tactics') || 'prudent';
    const limit = { cautious: 0.8, prudent: 0.55, reckless: 0.42, manic: 0.3 }[tac];
    if (ratio < limit && canRetreat(b, side)) { retreat(b, side, aiRetreatMode(b, side), state); return; }
    if (!b.allout[side] && ((tac === 'manic' && ratio > 0.8) || (tac === 'reckless' && ratio > 1.1) || ratio > 2.5)) allOut(b, side);
    b.cmd[side] = aiCmd(tac, ratio);
  }
  function sideRatio(b, side) {
    const pow = l => l.reduce((t, u) => t + u.atk * 2 + (u.hull + u.shield) * 0.5, 0);
    return pow(alive(b, side)) / Math.max(1, pow(alive(b, side === 'A' ? 'D' : 'A')));
  }
  // Rundenbefehl der KI: unterlegen Schilde hoch (Vorsichtige früher), überlegen Feuer bündeln
  function aiCmd(tac, ratio) {
    if (ratio < ({ cautious: 1, prudent: 0.85, reckless: 0.6, manic: 0 }[tac] || 0.85)) return 'guard';
    if (ratio > 1.3) return 'focus';
    return 'attack';
  }
  // Geschätzte Siegchance der Seite side: den Rest der Schlacht mehrmals durchspielen, ohne etwas zu verändern
  function winChance(state, b, side, sims) {
    if (b.over) return b.winner === side ? 1 : 0;
    const rng = state.rng, keep = JSON.stringify(b);
    let won = 0; sims = sims || 24;
    for (let i = 0; i < sims; i++) {
      const c = JSON.parse(keep);
      c.humanFid = side === 'A' ? c.a : c.d; c.fixedCmd = true;
      runAll(state, c);
      if (c.winner === side) won++;
    }
    state.rng = rng;
    return won / sims;
  }

  // Ergebnis auf den Spielstand übertragen und Bericht erzeugen
  function applyBattle(state, b) {
    const sys = state.systems[b.sysId];
    const lossesBy = {};
    for (const u of b.units) {
      if (u.cls === 'planet') {
        const pl = state.planets[u.planetId];
        // Treffer durch den Schild beschädigen Gebäude: je PLANET_HIT Punkte eines (mit Zufall), höchstens vier.
        // Fällt die Abwehr, trifft es zuerst eine Abwehranlage. Schwerer Beschuss (mehr als die halbe Abwehr) kostet auch Einwohner.
        const taken = u.taken || 0;
        if (taken > 0 && pl.owner != null) {
          const n = Math.min(4, Math.floor(taken / D.PLANET_HIT + G.rand(state)));
          const fell = u.hull <= 0 && pl.def > 0;
          let hit = fell ? G.damageBuildings(state, pl, 1, ['battery', 'platform', 'shield']) : [];
          if (n - hit.length > 0) hit = hit.concat(G.damageBuildings(state, pl, n - hit.length));
          let lost = 0;
          if (taken >= u.hullMax * 0.5) { lost = Math.round(Math.min(pl.pop * 0.12, taken / 200) * 10) / 10; pl.pop = Math.max(0.5, pl.pop - lost); }
          const by = b.a === pl.owner ? b.d : b.a;
          u.hits = { n: hit.length, lost, taken: Math.round(taken) };
          if (hit.length || lost > 0) G.message(state, pl.owner, lost > 0 ? 'msgDamagedPop' : 'msgDamaged', { planet: pl.name, list: hit.join(','), n: lost }, { planetId: pl.id, dmg: hit, other: by, lost });
        }
        pl.def = Math.max(0, u.hull);
        continue;
      }
      if (u.wing) continue;
      if (u.missile) { if (u.hull <= 0) { const pl = state.planets[u.planetId]; pl.missiles = Math.max(0, (pl.missiles || 0) - 1); } continue; }
      if (u.hull <= 0) {
        const fl = state.fleets.find(f => f.id === u.fleetId);
        if (fl && fl.ships[u.cls]) { fl.ships[u.cls]--; if (!fl.ships[u.cls]) delete fl.ships[u.cls]; }
        lossesBy[u.fid] = (lossesBy[u.fid] || 0) + 1;
      }
    }
    G.removeEmptyFleets(state);
    // Erfahrung: überlebende Kampfflotten lernen dazu, Sieger mehr
    const promos = [];
    const fleetIds = new Set(b.units.filter(u => u.fleetId != null && !u.wing && u.atk > 0).map(u => u.fleetId + ':' + u.side));
    for (const key of fleetIds) {
      const [id, side] = key.split(':');
      const fl = state.fleets.find(f => f.id === +id);
      if (!fl) continue;
      const before = G.fleetStars(fl);
      fl.xp = (fl.xp || 0) + (b.winner === side ? 2 : 1);
      const now = G.fleetStars(fl);
      if (now > before) promos.push({ fid: fl.owner, fleetId: fl.id, name: fl.name, stars: now, side });
    }
    // Rückzug: Überlebende fliegen zum nächsten eigenen System
    if (b.retreated) {
      const fid = b.retreated === 'A' ? b.a : b.d;
      const home = G.ownedSystems(state, fid).filter(s => s.id !== b.sysId)
        .sort((x, y) => G.dist(x, sys) - G.dist(y, sys))[0];
      for (const fl of state.fleets) {
        if (fl.owner !== fid || fl.systemId !== b.sysId) continue;
        delete fl.waypoints;
        delete fl.colonyTarget;
        if (home) { fl.dest = home.id; fl.fromId = b.sysId; fl.order = null; }
      }
    }
    const dealt = side => b.units.filter(u => u.side === side).reduce((s, u) => s + u.dealt, 0);
    const mvpUnit = b.units.filter(u => u.dealt > 0).sort((x, y) => y.dealt - x.dealt)[0];
    const planetsDown = state.systems[b.sysId].planets.map(pid => state.planets[pid])
      .filter(p => p.owner === b.d && G.maxDef(state, p) > 0 && p.def <= 0).map(p => p.name);
    const report = {
      id: state.nextId++, turn: state.turn, sysId: b.sysId, system: sys.name, a: b.a, d: b.d,
      before: b.before, after: { A: countBy(b.units.filter(u => u.side === 'A' && u.hull > 0 && !u.wing)), D: countBy(b.units.filter(u => u.side === 'D' && u.hull > 0 && !u.wing)) },
      dealt: { A: Math.round(dealt('A')), D: Math.round(dealt('D')) }, rounds: b.round,
      winner: b.winner, retreated: b.retreated,
      mvp: mvpUnit ? { side: mvpUnit.side, cls: mvpUnit.cls, dmg: Math.round(mvpUnit.dealt) } : null,
      planetHits: b.units.filter(u => u.cls === 'planet' && u.hits).map(u => ({ planet: state.planets[u.planetId].name, n: u.hits.n, lost: u.hits.lost, taken: u.hits.taken })),
      planetsDown, formation: Object.assign({}, b.formation), order: Object.assign({}, b.order), allout: Object.assign({}, b.allout),
      fled: b.fled || null, posture: b.posture || null, pursuit: b.pursuit || null, promos: promos.length ? promos : null,
      hist: b.hist ? b.hist.map(h => ({ A: Math.round(h.A), D: Math.round(h.D) })) : null, hit: { A: Math.round(hitChance(b, 'A') * 100), D: Math.round(hitChance(b, 'D') * 100) },
    };
    state.reports.push(report);
    if (state.stats && ((b.a === 0 && b.winner === 'A') || (b.d === 0 && b.winner === 'D'))) state.stats.battlesWon++;
    if (state.reports.length > 200) state.reports.shift();
    for (const fid of [b.a, b.d]) if (fid >= 0) G.message(state, fid, 'msgBattle', { system: sys.name }, { reportId: report.id });
    for (const pr of promos) if (pr.fid === 0) G.message(state, 0, 'msgFleetPromoted', { name: pr.name, rank: 'vet_' + pr.stars }, { reportId: report.id, fleetId: pr.fleetId, stars: pr.stars });
    // Piraten (Index −1) haben weder Ansehen noch Welten
    if (b.a >= 0) { G.adjustAttitude(state, b.d, b.a, -5); if (b.d >= 0) G.deed(state, b.a, 'battle', b.d, sys.id); }
    for (const fid of [b.a, b.d]) if (fid >= 0) G.checkElimination(state, fid);
    return report;
  }

  // Alle Gefechte, die durch die Präsenz von Volk fid ausgelöst werden
  function pendingBattles(state, fid) {
    const list = [];
    const systems = new Set(state.fleets.filter(f => f.owner === fid && f.systemId != null && f.stance !== 'evade').map(f => f.systemId));
    for (const sid of systems) {
      const enemies = new Set();
      for (const f of state.fleets) if (f.systemId === sid && G.hostile(state, fid, f.owner)) enemies.add(f.owner);
      for (const pid of state.systems[sid].planets) {
        const pl = state.planets[pid];
        if (G.hostile(state, fid, pl.owner) && (pl.def > 0 || pl.missiles > 0)) enemies.add(pl.owner);
      }
      for (const e of enemies) list.push({ sysId: sid, a: fid, d: e });
    }
    return list;
  }

  ST.Combat = { choices, sanitize, ROUND_DMG, MAX_ROUNDS, CMDS, winChance, aiCmd, setPosture, retreatPreview, chaseSpeed, power, OUTPOST_JOIN, createBattle, battleNeeded, stepRound, runAll, retreat, allOut, aiTactics, aiMidBattle, applyBattle, pendingBattles, alive, hitChance, canRetreat, retreatRound };
})();
