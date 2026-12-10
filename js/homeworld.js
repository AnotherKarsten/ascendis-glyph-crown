// Ascendis: Glyph Crown – Heimatwelt-Epoche: Jedes Volk beginnt auf seiner Heimatwelt.
// - Bekannter Himmel: Anfangs kennen die Astronomen nur die Sterne in der Nähe. Sensorik, Radar und die Sternendecke
//   der Kammer erweitern ihn, und jede eigene Welt bringt ihren eigenen Himmel mit. Was dahinter liegt, ist dunkel.
// - Die Kammer unter der Hauptstadt: eine Ithraner-Kammer auf jeder Heimatwelt, in drei Stufen ausgegraben.
//   Sie gehört nur dem eigenen Volk (Prolog der Chronik), deshalb gibt es kein Wettrennen um sie.
// - Aufbruch ins All: Kolonieschiffe gibt es erst ab Planetentechnik 1. Das erste fertige Kolonieschiff
//   beendet die Heimatwelt-Epoche (f.launched); erst danach zählen Glyphensteine und Echos der Chronik.
// Für KI und Spieler gelten dieselben Regeln.
(function () {
  const G = ST.Game, D = ST.DATA;
  const SKY = { chart: 4, base: 250, sensor: 40, radar: 1.2, pick: 80 };
  const CHAMBER_COST = [{ ind: 30, ore: 5, crystal: 0 }, { ind: 50, ore: 10, crystal: 0 }, { ind: 80, ore: 15, crystal: 10 }];
  const FX = { rp: 0.3, growth: 0.1, colony: 0.2 };
  // Sehr ruhiger Start: Fenster ins All mit Sensorik 2 und einer Sternwarte (Sternendecke: schon Sensorik 1),
  // Kolonieschiff mit Planetentechnik 2, danach ein Kolonieschiff nach dem anderen, bis das Reich 5 Welten hat
  const RULE = { winSensors: 2, winCeiling: 1, colonyLevel: 2, colonyTier: 2, colonyEra: 5, tasks: 3 };

  // ---------- Aufträge der Kammer ----------
  // Fünf Heimataufträge, je einer für Rüstung, Abwehr, Forschung, Industrie und Wachstum. Jeder bringt einen
  // dauerhaften kleinen Vorteil. Drei davon (welche, entscheidet jedes Volk selbst) braucht das Fenster ins All.
  const warAt = (state, f, sysId) => state.fleets.filter(x => x.owner === f.id && x.systemId === sysId && x.dest == null)
    .reduce((a, x) => a + Object.entries(x.ships).filter(([k]) => !D.SHIPS[k].civil).reduce((b, [, n]) => b + n, 0), 0);
  const TASKS = [
    { id: 'guard', icon: 'fleet', need: 5, fx: 'warCost', v: 0.05, val: (state, f, h) => warAt(state, f, h.systemId) },
    { id: 'wall', icon: 'battery', need: 3, fx: 'planetDef', v: 0.15, val: (state, f, h) => G.bl(h, 'battery') },
    { id: 'scholar', icon: 'research', need: 10, fx: 'research', v: 0.05, val: (state, f) => Object.values(f.research.levels).reduce((a, b) => a + b, 0) },
    { id: 'works', icon: 'factory', need: 6, fx: 'industry', v: 0.05, val: (state, f, h) => Math.min(3, G.bl(h, 'factory')) + Math.min(3, G.bl(h, 'mine')) },
    { id: 'growth', icon: 'farm', need: 3, fx: 'food', v: 0.1, val: (state, f, h) => Math.min(2, G.bl(h, 'farm')) + (h.pop >= 18 ? 1 : 0) },
  ];
  const tasksDone = f => (f && f.tasks ? Object.keys(f.tasks).length : 0);
  function taskList(state, f) {
    const h = state.planets[f.home];
    return TASKS.map(t => ({ id: t.id, icon: t.icon, need: t.need, fx: t.fx, v: t.v, done: f.tasks && f.tasks[t.id] != null ? f.tasks[t.id] : null,
      have: h && h.owner === f.id ? Math.min(t.need, t.val(state, f, h)) : 0 }));
  }
  function checkTasks(state, f) {
    const h = state.planets[f.home]; if (!h || h.owner !== f.id) return;
    f.tasks = f.tasks || {};
    for (const t of TASKS) if (f.tasks[t.id] == null && t.val(state, f, h) >= t.need) {
      f.tasks[t.id] = state.turn;
      f.homePerk = Object.assign({}, f.homePerk, { [t.fx]: ((f.homePerk && f.homePerk[t.fx]) || 0) + t.v });
      const n = tasksDone(f);
      G.message(state, f.id, 'msgHomeTask', { htask: t.id, n, need: RULE.tasks }, { planetId: h.id, homeTask: t.id });
    }
  }


  // ---------- Angekündigter Piratenüberfall (Lernmoment Militär) ----------
  // In Runde RAID.warn erfährt jedes Volk, dass Piraten in RAID.at über der Heimatwelt auftauchen. Bis dahin kann es
  // Batterien bauen, Kriegsschiffe heimholen oder Geld für Schutzgeld zurücklegen. Dann genau eine Entscheidung:
  // Schutzgeld zahlen oder kämpfen. Gekämpft wird beim Rundenende in der echten Kampfansicht (Stellung, Formation,
  // Rückzug wie gegen andere Völker). Die Stärke der Piraten richtet sich nach der Heimatwelt. KI und Spieler:
  // dieselben Regeln und Zahlen.
  const RAID = { warn: 16, at: 20, base: 70, perPop: 3, mult: 1.4, sims: 24 };
  const PIRATES = -1;
  const r1 = v => Math.round(v * 10) / 10;
  // Die Schwarzflaggen: ein Volk ohne Welten, nur für diese Schlacht (steht unter Index −1, zählt nirgends mit)
  function ensurePirates(state) {
    if (!state.factions[PIRATES]) state.factions[PIRATES] = { id: PIRATES, name: ST.T ? ST.T('pirName') : 'Schwarzflaggen', color: '#d03a2f', species: 'human', pirate: true,
      alive: false, research: { levels: {} }, inv: {}, traits: { tactics: 'manic' }, contacts: [], fleetCounter: 0, credits: 0, ore: 0, crystal: 0 };
    state.attitude[PIRATES] = state.attitude[PIRATES] || {};
    return state.factions[PIRATES];
  }
  const raidFleets = (state, f, h) => state.fleets.filter(x => x.owner === f.id && x.systemId === h.systemId && x.dest == null && G.fleetArmed(x));
  // Abwehr in derselben Rechnung wie die Kampfkraft im Gefecht (Angriff ×2 + (Hülle + Schild) ÷ 2)
  function raidDef(state, f, h) {
    const m = G.techMult(state, f.id), bat = G.ebl(h, 'battery');
    const planet = bat * 8 * m.atk * 2 + (G.maxDef(state, h) + G.planetShield(state, h)) * 0.5 + (h.missiles || 0) * (D.MISSILE.atk * m.atk * 2 + D.MISSILE.hull * m.def * 0.5);
    const fl = raidFleets(state, f, h), ships = {};
    for (const x of fl) for (const [c, k] of Object.entries(x.ships)) if (k > 0 && !D.SHIPS[c].civil) ships[c] = (ships[c] || 0) + k;
    return { planet, ships: fl.reduce((a, x) => a + G.fleetPower(state, x), 0), n: Object.values(ships).reduce((a, b) => a + b, 0) };
  }
  const raidPower = h => Math.round(RAID.base + RAID.perPop * h.pop);
  const raidTribute = h => Math.round(120 + 2 * h.pop);
  // Piratenflotte zur Stärke p: Kaperer und Zerstörer als Kern, Jäger und Kanonenboote als Schwarm
  const PIR_MIX = [['destroyer', 29.5], ['raider', 23.5], ['fighter', 13], ['gunboat', 10]];
  function raidShips(p) {
    const out = {}; let left = p, i = 0;
    while (left > 8 && i < 40) { const [c, v] = PIR_MIX[i % PIR_MIX.length]; if (v <= left + 5) { out[c] = (out[c] || 0) + 1; left -= v; } i++; }
    return out;
  }
  // Siegchance: dieselbe Schlacht mehrmals durchgespielt (mit KI-Taktik), ohne den Spielstand zu verändern
  const estCache = new Map();
  function raidChance(state, f, h, p, dsum) {
    const key = [state.seedId || '', f.id, h.id, state.turn, Math.round(dsum), p].join('|');
    if (estCache.has(key)) return estCache.get(key);
    const C = ST.Combat; if (!C) return 50;
    ensurePirates(state);
    const keep = { rng: state.rng, nextId: state.nextId, fc: state.factions[PIRATES].fleetCounter, fleets: state.fleets };
    state.fleets = state.fleets.concat();
    G.createFleet(state, PIRATES, h.systemId, raidShips(p));
    let won = 0;
    for (let i = 0; i < RAID.sims; i++) {
      const b = C.createBattle(state, h.systemId, PIRATES, f.id);
      C.aiTactics(state, b, 'A'); if (f.id !== 0) C.aiTactics(state, b, 'D'); C.runAll(state, b);
      if (b.winner === 'D' || b.retreated === 'A') won++;
    }
    state.fleets = keep.fleets; state.rng = keep.rng; state.nextId = keep.nextId; state.factions[PIRATES].fleetCounter = keep.fc;
    const c = Math.round(Math.max(3, Math.min(97, 100 * won / RAID.sims)));
    if (estCache.size > 200) estCache.clear();
    estCache.set(key, c);
    return c;
  }
  function raidVals(state, f) {
    const h = state.planets[f.home]; if (!h || h.owner !== f.id) return null;
    // p ist die echte Kampfkraft der Piratenflotte (so wie sie die Kampfansicht zeigt)
    const p = Math.round(((f.raid && f.raid.p) || raidPower(h)) * RAID.mult), d = raidDef(state, f, h);
    const tribute = (f.raid && f.raid.trib) || raidTribute(h);
    return { p, def: Math.round(d.planet + d.ships), tribute, loot: Math.round(tribute * 0.8), n: d.n,
      chance: raidChance(state, f, h, p, d.planet * 1000 + d.ships), loss: r1(h.pop * 0.12), mor: 10, plunder: Math.round(tribute * 0.5) };
  }
  const raidCan = (state, f, v, opt) => opt === 'pay' ? f.credits >= v.tribute : true;
  // Entscheidung: zahlen (sofort erledigt) oder kämpfen (Schlacht beim nächsten Rundenende)
  function raidApply(state, f, opt, v) {
    f.raid = Object.assign(f.raid || {}, { opt });
    if (opt === 'pay') { f.credits -= v.tribute; f.raid.done = state.turn; f.raid.won = null; return { n: v.tribute }; }
    f.raid.fight = state.turn;
    return {};
  }
  // KI: kämpfen, wenn die Chance gut steht, sonst zahlen, wenn das Geld reicht
  function aiRaidOpt(state, f, v) { return v.chance >= 50 || !raidCan(state, f, v, 'pay') ? 'fight' : 'pay'; }
  const raidOn = f => !!(f.raid && f.raid.done == null);
  function raidTick(state) {
    for (const f of state.factions) {
      if (!f.alive) continue;
      const h = state.planets[f.home]; if (!h || h.owner !== f.id) continue;
      if (!f.raid && state.turn >= RAID.warn && state.turn < RAID.at) {
        f.raid = { warn: state.turn, at: RAID.at, p: raidPower(h), trib: raidTribute(h) };
        G.message(state, f.id, 'msgRaidWarn', { n: RAID.at - state.turn, planet: h.name }, { planetId: h.id, raidWarn: true });
      }
      if (!raidOn(f) || f.raid.fight != null || state.turn < f.raid.at) continue;
      // Spieler: offenes Ereignis (zahlen oder kämpfen); bleibt es liegen (Simulation), entscheidet die KI
      if (f.id === 0 && !f.raid.pend) {
        if (state.pendingEvent) { f.raid.at++; continue; }
        state.pendingEvent = { id: 'raid', planetId: h.id, turn: state.turn, v: raidVals(state, f) };
        f.raid.pend = state.turn; continue;
      }
      if (f.id === 0 && state.pendingEvent && state.pendingEvent.id === 'raid') state.pendingEvent = null;
      const v = raidVals(state, f); if (!v) continue;
      raidApply(state, f, aiRaidOpt(state, f, v), v);
    }
  }
  // Eine echte Schlacht gegen die Schwarzflaggen über der Welt h (Werte v wie bei raidVals); gibt zurück, ob wir gewonnen haben
  async function pirateFight(state, f, h, v, resolver, progress) {
    const C = ST.Combat;
    ensurePirates(state);
    const pir = G.createFleet(state, PIRATES, h.systemId, raidShips(v.p));
    pir.name = ST.T ? ST.T('pirFleet') : 'Schwarzflaggen';
    const b = C.createBattle(state, h.systemId, PIRATES, f.id);
    C.aiTactics(state, b, 'A');
    if (f.id !== 0) C.aiTactics(state, b, 'D');
    if (f.id === 0 && resolver) await resolver(b, 'D'); else C.runAll(state, b);
    const report = C.applyBattle(state, b);
    state.fleets = state.fleets.filter(x => x.owner !== PIRATES);
    const won = b.winner === 'D' || b.retreated === 'A';
    const res = { planet: h.name };
    if (won) { f.credits += v.loot; res.n = v.loot; }
    else {
      const loss = Math.min(v.loss, Math.max(0, h.pop - 1)); h.pop = r1(h.pop - loss); h.morale = Math.max(0, h.morale - v.mor);
      const c = Math.min(Math.max(0, f.credits), v.plunder); f.credits -= c;
      Object.assign(res, { n: r1(loss), c, mor: v.mor });
    }
    G.message(state, f.id, won ? 'msgRaidWon' : 'msgRaidLost', res, { planetId: h.id, reportId: report.id, raidDone: won ? 'won' : 'lost' });
    if (f.id === 0 && progress) await progress({ type: 'report', report });
    return { won, report };
  }
  // Zufälliger Piratenangriff (Ereignis 'pirates') auf eine beliebige eigene Welt: Stärke wächst mit der Zeit und der Größe der Welt
  const pirPower = (state, pl) => Math.round(30 + state.turn * 1.2 + 2 * pl.pop);
  function pirVals(state, f, pl, tribute) {
    const p = Math.round(pirPower(state, pl) * RAID.mult), d = raidDef(state, f, pl);
    return { p, def: Math.round(d.planet + d.ships), tribute, loot: Math.round(tribute * 0.8), n: d.n,
      chance: raidChance(state, f, pl, p, d.planet * 1000 + d.ships), loss: r1(pl.pop * 0.12), mor: 10, plunder: Math.round(tribute * 0.5) };
  }
  // Beim Rundenende: Piraten erscheinen über jeder Heimat, die kämpfen will, und es kommt zur Schlacht
  async function raidBattles(state, resolver, progress) {
    // Zufällige Piratenangriffe, gegen die der Spieler kämpfen wollte
    for (const a of (state.pirAttacks || []).splice(0)) {
      const f = state.factions[a.fid || 0], pl = state.planets[a.planetId];
      if (!f || !pl || pl.owner !== f.id) continue;
      await pirateFight(state, f, pl, pirVals(state, f, pl, a.tribute), resolver, progress);
    }
    for (const f of state.factions) {
      if (!f.alive || !raidOn(f) || f.raid.fight == null) continue;
      const h = state.planets[f.home];
      if (!h || h.owner !== f.id) { f.raid.done = state.turn; continue; }
      const { won, report } = await pirateFight(state, f, h, raidVals(state, f), resolver, progress);
      f.raid.done = state.turn; f.raid.won = won; f.raid.reportId = report.id;
    }
  }

  function init(state) {
    for (const f of state.factions) {
      const pl = state.planets[f.home];
      if (pl) pl.chamber = { stage: 0 };
      f.sky = [];
    }
    for (const f of state.factions) updateSky(state, f, true);
  }

  // ---------- Bekannter Himmel ----------
  const skyR = (state, f) => SKY.base + SKY.sensor * G.lvl(f, 'sensors') + (f.skyBonus || 0);
  function skyEyes(state, f) {
    const r = skyR(state, f), eyes = [], seen = new Set();
    for (const pl of state.planets) if (pl.owner === f.id && !seen.has(pl.systemId)) {
      seen.add(pl.systemId);
      const sys = state.systems[pl.systemId];
      const radar = sys.planets.some(id => state.planets[id].owner === f.id && G.bl(state.planets[id], 'radar') > 0);
      eyes.push({ x: sys.x, y: sys.y, r: r * (radar ? SKY.radar : 1) });
    }
    return eyes;
  }
  // Neue Sterne am Himmel eintragen; gibt die Zahl der neuen zurück
  function updateSky(state, f, quiet) {
    if (!f.sky) f.sky = [];
    const known = new Set(f.sky), add = [];
    for (const e of skyEyes(state, f)) for (const s of state.systems) if (!known.has(s.id) && G.dist(e, s) <= e.r) { known.add(s.id); add.push(s.id); }
    if (add.length) f.sky.push(...add);
    const fresh = add.filter(id => !f.explored.includes(id)).length;
    if (!quiet && fresh && state.turn > 1) G.message(state, f.id, fresh === 1 ? 'msgSkyGrowOne' : 'msgSkyGrow', { n: fresh }, {});
    return fresh;
  }
  // Ist dieses System für das Volk überhaupt bekannt (am Himmel oder schon erkundet)?
  function inSky(state, fid, sysId) {
    const f = G.faction(state, fid); if (!f || !f.sky) return true;
    return f.sky.includes(sysId) || f.explored.includes(sysId);
  }
  function skySet(state, fid) {
    const f = G.faction(state, fid);
    if (!f || !f.sky) return null;
    return new Set(f.sky.concat(f.explored));
  }
  // Wie viele Sterne kämen mit einem größeren Himmel dazu (für die Anzeige bei der Wahl)
  function skyPreview(state, f, extra) {
    const known = skySet(state, f.id), r0 = skyR(state, f);
    let n = 0;
    for (const s of state.systems) if (!known.has(s.id) && skyEyes(state, f).some(e => G.dist(e, s) <= e.r * (r0 + extra) / r0)) n++;
    return n;
  }

  // ---------- Kammer unter der Hauptstadt ----------
  function chamberOption(state, pl) {
    const c = pl.chamber; if (!c || pl.owner == null || c.stage >= 3) return null;
    const f = G.faction(state, pl.owner), cost = Object.assign({}, CHAMBER_COST[c.stage]);
    const queued = pl.queue.some(q => q.kind === 'chamber');
    return { cost, stage: c.stage + 1, queued, possible: !queued && !c.pick0, affordable: G.canAfford(f, cost) };
  }
  // Nächste gute Welt in Reichweite der Heimat (für Stufe 3)
  function seedTarget(state, f, pl) {
    const home = state.systems[pl.systemId];
    return state.planets.filter(p => p.owner == null && D.PLANET_TYPES[p.type].tech === 0 && p.systemId !== pl.systemId && !p.artificial)
      .map(p => ({ p, d: G.dist(state.systems[p.systemId], home) - (p.type === 'terran' ? 40 : p.type === 'ocean' ? 25 : 0) - (p.rich > 0 ? 30 : 0) }))
      .sort((a, b) => a.d - b.d).map(x => x.p)[0] || null;
  }
  function completeChamber(state, f, pl) {
    const c = pl.chamber; c.stage++;
    if (c.stage === 1) {
      // Die Vorkammer: Wahl zwischen Sternendecke und Saatkapseln (KI wählt nach Strategie)
      if (f.isHuman) c.pick0 = 1;
      else pickChamber(state, f.id, ['expansionist', 'militarist'].includes((f.traits || {}).strategy) || G.rand(state) < 0.4 ? 'sky' : 'seed');
    } else if (c.stage === 2) {
      // Die Schreibstube: ein Teil der laufenden Forschungsstufe ist sofort geschafft
      const r = f.research;
      if (r.current && G.lvl(f, r.current) < D.TECH_MAX) { c.rp = Math.round(D.techCost(G.lvl(f, r.current)) * FX.rp) + 6; r.progress += c.rp; c.branch = r.current; }
      else { c.credits = 80; f.credits += 80; }
    } else if (c.stage === 3) {
      // Das Herz: eine Sternkarte zeigt die nächste gute Welt; die Baupläne machen das nächste Kolonieschiff billiger
      const t = seedTarget(state, f, pl);
      if (t) {
        c.target = t.id;
        G.chart(state, f, t.systemId, 'chamber', pl.name);
        if (!f.sky.includes(t.systemId)) f.sky.push(t.systemId);
        if (t.hidden) { f.found = f.found || []; if (!f.found.includes(t.id)) f.found.push(t.id); }
      }
      f.seedPlan = 1;
    }
    G.message(state, f.id, 'msgChamber' + c.stage, { planet: pl.name, rp: c.rp || 0, target: c.target != null ? state.planets[c.target].name : '' }, { planetId: pl.id, chamber: c.stage });
  }
  function pickChamber(state, fid, opt) {
    const f = G.faction(state, fid), pl = state.planets[f.home];
    const c = pl && pl.chamber; if (!c || c.pick) return null;
    c.pick = opt; delete c.pick0;
    let n = 0;
    if (opt === 'sky') { n = skyPreview(state, f, SKY.pick); f.skyBonus = (f.skyBonus || 0) + SKY.pick; updateSky(state, f, true); c.skyN = n; f.windowEarly = 1; }
    else { f.homePerk = Object.assign({}, f.homePerk, { growth: (f.homePerk && f.homePerk.growth || 0) + FX.growth }); }
    return { opt, n };
  }
  // Folgen der Wahl, sichtbar beziffert
  function pickFx(state, fid) {
    const f = G.faction(state, fid);
    return {
      sky: [windowOpen(f) ? null : ['+', 'hwWindow', 0], ['+', 'hwSkyStars', skyPreview(state, f, SKY.pick)], ['+', 'hwSkyRing', SKY.pick], ['-', 'hwNoGrowth', Math.round(FX.growth * 100)]].filter(Boolean),
      seed: [['+', 'hwGrowth', Math.round(FX.growth * 100)], ['-', 'hwNoSky', SKY.pick]],
    };
  }
  const perk = (f, k) => (f && f.homePerk && f.homePerk[k]) || 0;
  // Baupläne aus der Kammer: das nächste Kolonieschiff ist billiger (wird beim Auftrag verbraucht)
  const colonyCut = f => (f && f.seedPlan ? FX.colony : 0);
  function useSeedPlan(f, cls) { if (cls === 'colony' && f.seedPlan) f.seedPlan = 0; }

  // ---------- Aufbruch ins All ----------
  // Kolonieschiffe sind mit Planetentechnik 1 sofort baubar (keine Laborzeit): der Schritt ins All ist Forschung, keine Erfindung
  function grantColonyShip(state, f) {
    if (G.lvl(f, 'planetary') >= RULE.colonyLevel && f.inv && !f.inv['ship:colony']) {
      f.inv['ship:colony'] = state.turn;
      if (f.invProg) delete f.invProg['ship:colony'];
      if (f.invOrder) f.invOrder = f.invOrder.filter(k => k !== 'ship:colony');
      G.message(state, f.id, 'msgSpaceReady', {}, {});
    }
  }
  // Erstes Kolonieschiff fertig: die Heimatwelt-Epoche endet
  function onShipBuilt(state, f, pl, cls) {
    if (cls !== 'colony' || f.launched) return;
    const home = state.planets[f.home];
    f.launched = state.turn;
    f.eraStats = {
      turn: state.turn,
      levels: Object.values(f.research.levels).reduce((a, b) => a + b, 0),
      ships: state.fleets.filter(fl => fl.owner === f.id).reduce((a, fl) => a + Object.entries(fl.ships).filter(([k]) => !D.SHIPS[k].civil).reduce((x, [, n]) => x + n, 0), 0),
      buildings: home ? Object.values(home.buildings).reduce((a, b) => a + b, 0) : 0,
      pop: home ? Math.round(home.pop * 10) / 10 : 0,
    };
    G.message(state, f.id, 'msgLiftoff', { planet: pl.name }, { planetId: pl.id, liftoff: true });
  }
  const launched = f => !f || !f.sky || !!f.launched;

  // ---------- Fenster ins All ----------
  // Anfangs sehen die Astronomen nur das eigene System; die nahen Sterne sind namenlose Lichtpunkte (Späher dürfen hin).
  // Sensorik 1 oder die Sternendecke der Kammer öffnet den Blick: Ab dann wirken Sensoren wie gewohnt.
  const windowOpen = f => !f || !f.sky || f.window != null;
  function openWindow(state, f, how) {
    if (windowOpen(f)) return false;
    const before = f.explored.length;
    f.window = state.turn; f.windowHow = how;
    G.updateExploration(state, f, true);
    // Die Astronomen kartieren die nächsten Sterne des bekannten Himmels: sie bekommen Namen (gilt für alle Völker gleich)
    const hs = state.systems[state.planets[f.home] ? state.planets[f.home].systemId : 0], sky = skySet(state, f.id);
    const near = state.systems.filter(x => !f.explored.includes(x.id) && (!sky || sky.has(x.id))).sort((a, b) => G.dist(a, hs) - G.dist(b, hs)).slice(0, SKY.chart);
    for (const x of near) G.chart(state, f, x.id, 'window', state.planets[f.home] ? state.planets[f.home].name : '', true);
    f.windowNew = f.explored.length - before;
    G.message(state, f.id, 'msgWindow', { n: f.windowNew, how }, { window: how });
    return true;
  }

  // ---------- Neue Grundbauten nach und nach ----------
  // Anfangs kennt jedes Volk nur die Grundbauten. Drei weitere kommen mit einem Anlass dazu; Forschungsbauten kommen wie bisher mit ihrer Erfindung.
  const STAGED = { depot: 'store', spaceport: 'launch', barracks: 'contact' };
  const introduced = (f, b) => !STAGED[b] || !f || !f.sky || !!(f.bIntro && f.bIntro[b]);
  function stageCheck(state, f) {
    f.bIntro = f.bIntro || {};
    const own = state.planets.filter(p => p.owner === f.id);
    // Füllstand des vollsten Lagers (Prozent): steuert auch den Text der Einführung
    const fill = Math.round(Math.max(0, ...own.map(p => p.store ? Math.max(p.store.ore || 0, p.store.crystal || 0) / Math.max(1, G.storeCap(state, p)) : 0)) * 100);
    const why = {
      store: fill >= 60 || state.turn >= 14,
      launch: f.window != null,
      contact: f.contacts.length > 0,
    };
    for (const [b, k] of Object.entries(STAGED)) if (!f.bIntro[b] && why[k]) {
      f.bIntro[b] = state.turn;
      G.message(state, f.id, 'msgNewBuilding', { building: b, why: k, fill: Math.min(100, fill) }, { newBuilding: b, planetId: f.home });
    }
  }

  // Fenster ins All: Sternwarte auf einer eigenen Welt und genug Sensorik
  const winSensors = f => f.windowEarly ? RULE.winCeiling : RULE.winSensors;
  const hasObservatory = (state, f) => state.planets.some(p => p.owner === f.id && G.bl(p, 'radar') > 0);
  // Was fehlt jetzt noch für das erste Kolonieschiff? (Schlüssel: 'pt' Planetentechnik, 'port' Raumhafen)
  const colonyMissing = (state, f) => [G.lvl(f, 'planetary') < RULE.colonyLevel && 'pt', !state.planets.some(p => p.owner === f.id && G.bl(p, 'spaceport') > 0) && 'port'].filter(Boolean);
  const windowReady = (state, f) => G.lvl(f, 'sensors') >= winSensors(f) && hasObservatory(state, f) && tasksDone(f) >= RULE.tasks;
  // Warum gerade kein Kolonieschiff gebaut werden kann (null = frei)
  function colonyWait(state, f, pl) {
    if (!f || !f.sky) return null;
    if (!windowOpen(f)) return { why: 'window' };
    if (pl && !G.bl(pl, 'spaceport') && state.planets.filter(p => p.owner === f.id).length < RULE.colonyEra) return { why: 'port' };
    if (state.planets.filter(p => p.owner === f.id).length >= RULE.colonyEra) return null;
    if (state.fleets.some(fl => fl.owner === f.id && fl.ships.colony > 0) || state.planets.some(p => p.owner === f.id && p.queue.some(q => q.kind === 'ship' && q.id === 'colony'))) return { why: 'pending' };
    const c = f.lastColony != null ? state.planets[f.lastColony] : null;
    // Die jüngste Kolonie muss erst zur Kolonie (Stufe 2) ausgebaut sein
    if (c && c.owner === f.id && G.tier(c) < RULE.colonyTier) return { why: 'grow', planet: c.name, pop: c.pop, need: G.tierPop(state, c, RULE.colonyTier), name: ST.T ? ST.T('tierName' + RULE.colonyTier) : '' };
    return null;
  }
  function tick(state) { for (const f of state.factions) if (f.alive) { grantColonyShip(state, f); checkTasks(state, f); if (windowReady(state, f)) openWindow(state, f, f.windowEarly ? 'ceiling' : 'sensors'); updateSky(state, f); stageCheck(state, f); } }

  ST.Home = { RAID, PIRATES, ensurePirates, raidVals, pirVals, pirateFight, raidApply, raidCan, raidTick, raidBattles, raidOn, aiRaidOpt, TASKS, taskList, tasksDone, checkTasks, RULE, colonyWait, windowReady, winSensors, hasObservatory, colonyMissing, windowOpen, openWindow, STAGED, introduced, stageCheck, SKY, CHAMBER_COST, FX, init, skyR, updateSky, inSky, skySet, skyPreview, chamberOption, completeChamber, pickChamber, pickFx, perk, colonyCut, useSeedPlan, grantColonyShip, onShipBuilt, launched, tick, seedTarget };
})();
