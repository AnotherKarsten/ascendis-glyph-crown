// Ascendis: Glyph Crown – Handlungsbedarf: was auf welchem eigenen Planeten zu tun ist
// (Wohnraum voll, Hunger, Abwehr fehlt, Stimmung, Seuche, kein Bauauftrag), mit passender Ein-Klick-Lösung
(function () {
  const G = ST.Game, D = ST.DATA;
  const RANK = { crit: 2, warn: 1 };
  // Reihenfolge innerhalb gleicher Dringlichkeit
  const ORDER = ['defense', 'food', 'plague', 'damage', 'morale', 'housing', 'idle'];
  const ICON = { defense: 'defense', food: 'food', plague: 'bio', morale: 'morale', housing: 'pop', idle: 'industry', damage: 'repair' };

  let cache = null, cacheAt = 0;

  // Erstes Gebäude aus der Liste, das hier gebaut werden kann (sonst das erste, das nur noch an Forschung scheitert)
  function pickFix(state, pl, ids) {
    let locked = null;
    for (const b of ids) {
      const o = G.buildingOption(state, pl, b);
      if (o.maxed || o.neutronOnly) continue;
      if (o.reqOk) return { b, opt: o };
      if (!locked && o.req) locked = { b, opt: o, locked: true };
    }
    return locked;
  }
  const queued = (pl, ids) => pl.queue.some(q => q.kind === 'building' && ids.includes(q.id));

  // Bedrohung: sichtbare feindliche Kampfflotten in der Nähe oder auf dem Weg hierher
  function threatAt(state, sys, r) {
    let power = 0;
    for (const fl of state.fleets) {
      if (fl.owner === 0 || !G.hostile(state, 0, fl.owner) || !G.fleetArmed(fl) || !G.isVisible(state, 0, fl)) continue;
      if (fl.dest === sys.id || G.dist(sys, fl) < r) power += G.fleetPower(state, fl);
    }
    return power;
  }
  // Grenzwelt: bekannter Planet eines Volks im Krieg mit uns in der Nähe
  function border(state, sys) {
    const me = state.factions[0];
    return state.planets.some(o => o.owner != null && o.owner !== 0 && me.contacts.includes(o.owner) && G.hostile(state, 0, o.owner)
      && me.explored.includes(o.systemId) && G.dist(state.systems[o.systemId], sys) < 330);
  }

  function issuesOf(state, pl, supply, sensor) {
    const out = [];
    const y = G.planetYield(state, pl);
    // Kein Bauauftrag
    if (!pl.queue.length) out.push({ id: 'idle', lvl: 'warn', tab: 'build' });
    // Hunger: Bevölkerung schrumpft, auch nach Lieferungen aus dem Reich
    const surplus = y.food - y.foodNeed + (supply[pl.id] || 0);
    if (surplus < -0.05 && !queued(pl, ['farm', 'genelab', 'weather'])) out.push({ id: 'food', lvl: 'crit', fix: pickFix(state, pl, ['farm', 'genelab', 'weather']), n: Math.abs(surplus) });
    // Beschädigte Gebäude nach einem Angriff: heilen von selbst, Sofortreparatur gegen Credits
    const dmg = G.damaged(pl);
    if (dmg.length) {
      const cost = G.repairCost(state, pl);
      out.push({ id: 'damage', lvl: 'warn', n: dmg.length, dmg, turns: Math.max(...dmg.map(b => pl.dmg[b])), repair: { cost, affordable: state.factions[0].credits >= cost } });
    }
    // Seuche
    if (pl.plague > 0) out.push({ id: 'plague', lvl: 'crit', n: pl.plague });
    // Wohnraum fast voll
    const mp = G.maxPop(state, pl);
    if (mp > 0 && pl.pop >= mp * 0.95 && !queued(pl, ['habitat', 'arcology'])) {
      const fix = pickFix(state, pl, ['habitat', 'arcology']);
      if (fix && !fix.locked) out.push({ id: 'housing', lvl: 'warn', fix });
    }
    // Stimmung
    if (pl.morale < 45) {
      const fix = queued(pl, ['beacon', 'weather', 'academy', 'arcology', 'spaceport']) ? null : pickFix(state, pl, ['spaceport', 'academy', 'weather', 'beacon', 'arcology']);
      out.push({ id: 'morale', lvl: pl.morale < G.HYPNOSIS_MORALE ? 'crit' : 'warn', fix: fix && !fix.locked ? fix : null, n: Math.round(pl.morale) });
    }
    // Abwehr
    const defIds = ['battery', 'shield', 'platform'];
    if (!queued(pl, defIds)) {
      const sys = state.systems[pl.systemId];
      const strength = G.maxDef(state, pl) + G.planetShield(state, pl) + G.planetTroops(state, pl) * 2;
      const threat = threatAt(state, sys, sensor * 0.9);
      const levels = defIds.reduce((a, b) => a + G.bl(pl, b), 0);
      if (threat > 0 && strength < threat) out.push({ id: 'defense', lvl: 'crit', fix: pickFix(state, pl, defIds), threat: true });
      else if (!levels && border(state, sys)) out.push({ id: 'defense', lvl: 'warn', fix: pickFix(state, pl, defIds) });
    }
    for (const x of out) { if (x.fix && x.fix.locked) x.fix = null; x.icon = ICON[x.id]; }
    out.sort((a, b) => (RANK[b.lvl] - RANK[a.lvl]) || (ORDER.indexOf(a.id) - ORDER.indexOf(b.id)));
    return out;
  }

  // Jede Welt zählt nur einmal, auch wenn zur Gefahr eine leere Bauliste kommt.
  function groupOf(issues) {
    if (!issues.length) return null;
    if (issues.some(x => x.lvl === 'crit')) return 'critical';
    return issues.some(x => x.id !== 'idle') ? 'warning' : 'idleOnly';
  }
  function next(state, group, currentId) {
    const rows = all(state).groups[group];
    if (!Array.isArray(rows) || !rows.length) return null;
    const i = rows.findIndex(row => row.pl.id === currentId);
    return rows[(i + 1) % rows.length];
  }

  // Alle eigenen Planeten mit Handlungsbedarf, dringendste zuerst. Kurz zwischengespeichert, weil Karte und Leiste oft fragen.
  function all(state) {
    const now = Date.now();
    if (cache && cache.state === state && cache.turn === state.turn && now - cacheAt < 400) return cache.list;
    const supply = G.foodSupply(state, 0), sensor = G.sensorRange(state, 0);
    const byId = {};
    const list = [];
    for (const pl of state.planets) {
      if (pl.owner !== 0) continue;
      const iss = issuesOf(state, pl, supply, sensor);
      byId[pl.id] = iss;
      if (iss.length) list.push({ pl, issues: iss, score: iss.reduce((a, x) => a + (x.lvl === 'crit' ? 10 : 1), 0) });
    }
    list.sort((a, b) => b.score - a.score || b.pl.pop - a.pl.pop);
    list.byId = byId;
    list.groups = { critical: [], warning: [], idleOnly: [] };
    for (const row of list) list.groups[groupOf(row.issues)].push(row);
    cache = { state, turn: state.turn, list }; cacheAt = now;
    return list;
  }
  function of(state, pl) { return all(state).byId[pl.id] || []; }
  function invalidate() { cache = null; }

  ST.Attention = { all, of, invalidate, groupOf, next };
})();
