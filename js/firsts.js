// Ascendis: Glyph Crown – „Erste Male“: Beim ersten Handel, ersten Patent, ersten abgenutzten Flotte und beim Erstkontakt
// meldet sich eine feste Person mit einer kurzen Videobotschaft und genau einer Wahl.
// So lernt man jede Mechanik in dem Moment, in dem man sie braucht. Die KI trifft dieselben Wahlen nach festen Regeln.
(function () {
  const G = ST.Game, D = ST.DATA;
  const KINDS = ['trade', 'patent', 'wear', 'contact'];
  const N = { tradeCost: 60, tradeFx: 0.25, tradeCash: 50, patentCost: 40, patentProg: 0.15, patentCash: 60, wearAt: 40, fieldOre: 25, fieldFix: 20, giftCost: 50, giftAtt: 15, spyCost: 20 };

  // Eigene Werft oder Raumhafen am nächsten an einem System
  function nearestYard(state, f, sysId) {
    const from = state.systems[sysId];
    const yards = state.planets.filter(p => p.owner === f.id && (G.bl(p, 'shipyard') > 0 || G.bl(p, 'spaceport') > 0)).map(p => state.systems[p.systemId]);
    return yards.sort((a, b) => G.dist(a, from) - G.dist(b, from))[0] || null;
  }
  const wornFleet = (state, f) => state.fleets.filter(fl => fl.owner === f.id && G.fleetWear(fl) >= N.wearAt).sort((a, b) => G.fleetWear(b) - G.fleetWear(a))[0] || null;
  const enemyWorlds = (state, f, o) => [...new Set(state.planets.filter(p => p.owner === o).map(p => p.systemId))].filter(id => !f.explored.includes(id));

  // Was gerade zum ersten Mal passiert (Daten für Text und Wahl)
  function detect(state, f, kind) {
    if (kind === 'trade') return G.factionTotals(state, f.id).trade > 0 ? {} : null;
    if (kind === 'patent') { const k = Object.keys(state.patents || {}).find(x => state.patents[x] === f.id); return k ? { key: k } : null; }
    if (kind === 'wear') { const fl = wornFleet(state, f); return fl ? { fleet: fl.id } : null; }
    if (kind === 'contact') return f.contacts.length ? { other: f.contacts[0] } : null;
    return null;
  }

  // Die Wahl darf weder eine Zahlung noch eine Umleitung erzwingen.
  function options(state, f, p) {
    const rows = choices(state, f, p);
    if (p.kind === 'wear' || p.kind === 'contact')
      rows.push({ opt: 'c', can: true, fx: [['=', 'fsUnchanged']] });
    return rows;
  }
  function choices(state, f, p) {
    const k = p.kind;
    if (k === 'trade') return [
      { opt: 'a', can: f.credits >= N.tradeCost, fx: [['-', 'credits', N.tradeCost], ['+', 'fsTrade', Math.round(N.tradeFx * 100)]] },
      { opt: 'b', can: true, fx: [['+', 'credits', N.tradeCash]] }];
    if (k === 'patent') return [
      { opt: 'a', can: f.credits >= N.patentCost, fx: [['-', 'credits', N.patentCost], ['+', 'fsLab', Math.round(N.patentProg * 100)]] },
      { opt: 'b', can: true, fx: [['+', 'credits', N.patentCash]] }];
    if (k === 'wear') {
      const fl = state.fleets.find(x => x.id === p.fleet && x.owner === f.id);
      const y = fl && fl.systemId != null ? nearestYard(state, f, fl.systemId) : null;
      const eta = fl && y ? G.etaTurns(state, fl, y) : null;
      return [
        { opt: 'a', can: !!(fl && y && fl.systemId != null), fx: y ? [['=', 'fsYard', y.name], ['=', 'fsYardFix', 40], ['-', eta === 1 ? 'fsEta1' : 'fsEta', eta || 0]] : [['=', fl && fl.systemId == null ? 'fsInFlight' : 'fsNoYard']] },
        { opt: 'b', can: !!fl && f.ore >= N.fieldOre, fx: [['-', 'ore', N.fieldOre], ['=', 'fsFieldFix', N.fieldFix], ['=', 'fsStays']] }];
    }
    if (k === 'contact') {
      if (!state.factions[p.other]?.alive) return [];
      const n = enemyWorlds(state, f, p.other).length;
      return [
        { opt: 'a', can: f.credits >= N.giftCost, fx: [['-', 'credits', N.giftCost], ['+', 'fsAtt', N.giftAtt]] },
        { opt: 'b', can: n>0 && f.credits >= N.spyCost, known: !n,
          fx: n ? [['-', 'credits', N.spyCost], ['+', 'fsSpy', n]] : [['=', 'fsSpyNone']] }];
    }
    return [];
  }

  // Wahl anwenden; liefert die Folgen für die Anzeige
  function apply(state, f, p, opt) {
    const o = options(state, f, p).find(x => x.opt === opt); if (!o || !o.can) return null;
    if (opt === 'c') { p.pick = opt; return o.fx; }
    const k = p.kind;
    if (k === 'trade') { if (opt === 'a') { f.credits -= N.tradeCost; f.homePerk = Object.assign({}, f.homePerk, { trade: ((f.homePerk && f.homePerk.trade) || 0) + N.tradeFx }); } else f.credits += N.tradeCash; }
    if (k === 'patent') {
      if (opt === 'a') { f.credits -= N.patentCost; f.invProg = f.invProg || {}; for (const x of G.labList(f, false, state)) { const key = x.kind + ':' + x.id; f.invProg[key] = Math.min(0.95, (f.invProg[key] || 0) + N.patentProg); } }
      else f.credits += N.patentCash;
    }
    if (k === 'wear') {
      const fl = state.fleets.find(x => x.id === p.fleet);
      if (opt === 'a') { const y = nearestYard(state, f, fl.systemId); fl.order = null; G.setDestination(state, fl, y.id); }
      else { f.ore -= N.fieldOre; fl.wear = Math.max(0, (fl.wear || 0) - N.fieldFix); }
    }
    if (k === 'contact') {
      if (opt === 'a') { f.credits -= N.giftCost; G.adjustAttitude(state, p.other, f.id, N.giftAtt); }
      else { f.credits -= N.spyCost; p.systems=enemyWorlds(state,f,p.other); for (const id of p.systems) G.chart(state, f, id, 'spy', state.factions[p.other].name); }
    }
    p.pick = opt;
    return o.fx;
  }

  // KI: feste, nachvollziehbare Regeln
  function aiPick(state, f, p) {
    const strat = f.traits && f.traits.strategy, opts = options(state, f, p), ok = x => (opts.find(o => o.opt === x) || {}).can;
    let want;
    if (p.kind === 'trade') want = f.credits >= 160 ? 'a' : 'b';
    else if (p.kind === 'patent') want = strat === 'technologist' || f.credits >= 200 ? 'a' : 'b';
    else if (p.kind === 'wear') { const fl = state.fleets.find(x => x.id === p.fleet); want = fl && fl.dest == null ? 'a' : 'b'; }
    else want = ['aggressive', 'xenophobic'].includes(f.traits && f.traits.stance) ? 'b' : 'a';
    // Kein teureres Geschenk als Ersatz für eine Aufklärung ohne neue Erkenntnisse.
    if (p.kind === 'contact' && want === 'b' && !ok('b')) return 'c';
    return ok(want) ? want : ok(want === 'a' ? 'b' : 'a') ? (want === 'a' ? 'b' : 'a') : null;
  }

  // Jede Runde: neue erste Male erkennen. Der Spieler bekommt eine Botschaft, die KI entscheidet sofort.
  function tick(state) {
    for (const f of state.factions) {
      if (!f.alive) continue;
      f.firsts = f.firsts || {};
      for (const kind of KINDS) {
        if (f.firsts[kind] != null) continue;
        const d = detect(state, f, kind); if (!d) continue;
        f.firsts[kind] = state.turn;
        const p = Object.assign({ kind, turn: state.turn }, d);
        if (f.isHuman) { f.firstPend = (f.firstPend || []).concat([p]); continue; }
        const o = aiPick(state, f, p); if (o) apply(state, f, p, o);
      }
    }
  }
  // Ein unbeantworteter Erstkontakt darf nie Geld des Spielers ausgeben.
  function settle(state) {
    const f = state.factions[0]; if (!f || !f.firstPend) return;
    f.firstPend = f.firstPend.filter(p => {
      if (p.kind==='contact' && !state.factions[p.other]?.alive) return false;
      if (state.turn-p.turn<2) return true;
      const o=p.kind==='contact' && f.isHuman ? 'c' : aiPick(state,f,p);
      if (o) apply(state,f,p,o);
      return false;
    });
  }

  ST.Firsts = { KINDS, N, tick, settle, options, apply, aiPick, detect, nearestYard };
})();
