// Ascendis: Glyph Crown – Lagebild: was der Spieler während der KI-Züge in Sichtweite beobachtet
(function () {
  const G = ST.Game;

  // Momentaufnahme vor dem Zug eines Volks
  function snapshot(state, fid) {
    const fleets = {};
    for (const fl of state.fleets) {
      if (fl.owner !== fid) continue;
      fleets[fl.id] = { x: fl.x, y: fl.y, vis: G.isVisible(state, 0, fl) };
    }
    const owners = {};
    const explored = new Set(state.factions[0].explored);
    for (const p of state.planets) if (explored.has(p.systemId)) owners[p.id] = p.owner;
    return { fid, fleets, owners, reports: state.reports.length ? state.reports[state.reports.length - 1].id : -1 };
  }

  function nearestSystem(state, x, y) {
    let best = null, bd = 1e9;
    for (const s of state.systems) { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  const sysName = (state, sys) => (G.isExplored(state, 0, sys.id) ? sys.name : null);

  // Vergleicht nach dem Zug; erzeugt Ereignisse und Nachrichten
  function diff(state, snap) {
    const fid = snap.fid, f = state.factions[fid];
    const events = [];
    const mySystems = new Set(G.ownedSystems(state, 0).map(s => s.id));
    let moves = 0;
    for (const fl of state.fleets) {
      if (fl.owner !== fid) continue;
      const before = snap.fleets[fl.id];
      const visNow = G.isVisible(state, 0, fl);
      // Nach Sichtverlust weder den neuen Standort noch den weiteren Kurs melden.
      if (!visNow) continue;
      const armed = G.fleetArmed(fl);
      const power = Math.round(G.fleetPower(state, fl));
      if (!before) {
        if (visNow) events.push({ type: 'new', fid, x: fl.x, y: fl.y, power, armed, sysId: fl.systemId });
        continue;
      }
      if (before.x === fl.x && before.y === fl.y) continue;
      moves++;
      const destSys = fl.dest != null ? state.systems[fl.dest] : fl.systemId != null ? state.systems[fl.systemId] : null;
      const threat = armed && destSys && mySystems.has(destSys.id) && G.hostile(state, 0, fid);
      events.push({ type: 'move', fid, fleetId: fl.id, x1: before.vis ? before.x : fl.x, y1: before.vis ? before.y : fl.y, x2: fl.x, y2: fl.y, dest: destSys ? { x: destSys.x, y: destSys.y } : null,
        destId: destSys ? destSys.id : null, power, armed, threat, eta: fl.dest != null ? G.etaTurns(state, fl, destSys) : 0 });
    }
    // Besiedlung und Eroberung in bekannten Systemen
    for (const [pid, old] of Object.entries(snap.owners)) {
      const p = state.planets[+pid];
      if (p.owner === old || p.owner !== fid) continue;
      events.push({ type: old == null ? 'colony' : old === 0 ? 'lost' : 'conquest', fid, planetId: p.id, from: old, sysId: p.systemId });
    }
    // Gefechte anderer Völker in Sichtweite
    for (const r of state.reports) {
      if (r.id <= snap.reports || r.a === 0 || r.d === 0) continue;
      const sys = state.systems[r.sysId];
      if (G.isVisible(state, 0, sys)) events.push({ type: 'battle', fid, sysId: r.sysId, a: r.a, d: r.d, winner: r.winner, reportId: r.id });
    }
    // Nachrichten: Bedrohungen einzeln, sonstige Bewegungen gebündelt
    for (const e of events) {
      if (e.type === 'move' && e.threat) G.message(state, 0, 'msgIntelThreat', { name: f.name, system: state.systems[e.destId].name, power: e.power, n: e.eta }, { sysId: e.destId, intel: true, other: fid, fleetId: e.fleetId, eta: e.eta, power: e.power });
      else if (e.type === 'colony') G.message(state, 0, 'msgIntelColony', { name: f.name, planet: state.planets[e.planetId].name }, { planetId: e.planetId, intel: true });
      else if (e.type === 'conquest') G.message(state, 0, 'msgIntelConquest', { name: f.name, planet: state.planets[e.planetId].name, other: state.factions[e.from].name }, { planetId: e.planetId, intel: true });
      else if (e.type === 'battle') G.message(state, 0, 'msgIntelBattle', { a: state.factions[e.a].name, d: state.factions[e.d].name, system: sysName(state, state.systems[e.sysId]) || '?' }, { reportId: e.reportId, sysId: e.sysId, intel: true });
    }
    const quiet = events.filter(e => e.type === 'move' && !e.threat).length + events.filter(e => e.type === 'new').length;
    if (quiet) {
      const anchor = events.find(e => e.type === 'move' || e.type === 'new');
      const near = nearestSystem(state, anchor.x2 != null ? anchor.x2 : anchor.x, anchor.y2 != null ? anchor.y2 : anchor.y);
      G.message(state, 0, 'msgIntelMoves', { name: f.name, n: quiet, system: sysName(state, near) || '?' }, { sysId: near.id, intel: true });
    }
    return events;
  }

  ST.Intel = { snapshot, diff };
})();
