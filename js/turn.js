// Ascendis: Glyph Crown – Rundenablauf: Spieler zieht, danach jede KI nacheinander, dann Wirtschaft
(function () {
  const G = ST.Game, C = ST.Combat;

  // resolver(battle, humanSide) → Promise; bei KI-gegen-KI wird automatisch gekämpft
  async function runBattlesFor(state, fid, resolver, onProgress) {
    for (const pb of C.pendingBattles(state, fid)) {
      // Lage kann sich durch vorherige Kämpfe geändert haben
      if (!G.hostile(state, pb.a, pb.d)) continue;
      const b = C.createBattle(state, pb.sysId, pb.a, pb.d);
      if (!C.battleNeeded(b)) continue;
      const humanSide = pb.a === 0 ? 'A' : pb.d === 0 ? 'D' : null;
      if (pb.a !== 0) C.aiTactics(state, b, 'A');
      if (pb.d !== 0) C.aiTactics(state, b, 'D');
      if (humanSide) await resolver(b, humanSide);
      else C.runAll(state, b);
      const report = C.applyBattle(state, b);
      // Die KI landet wie der Spieler direkt nach einem gewonnenen Raumkampf
      if (pb.a !== 0 && ST.AI.afterBattle) ST.AI.afterBattle(state, state.factions[pb.a], pb.sysId);
      if (humanSide && onProgress) await onProgress({ type: 'report', report });
    }
  }

  async function endTurn(state, hooks) {
    hooks = hooks || {};
    const resolver = hooks.resolveBattle || ((b) => { C.runAll(state, b); return Promise.resolve(); });
    const progress = hooks.onProgress || (() => {});
    const phase = hooks.onPhase || (() => {});
    const startMsg = state.msgSeq || 0;

    // 1. Spielerflotten bewegen sich, Kämpfe des Spielers
    await phase(0);
    // Ankünfte merken, damit die Oberfläche sie deutlich zeigen kann
    const me = state.factions[0];
    me.visited = me.visited || [];
    state.lastArrivals = G.moveFleets(state, 0).map(fl => {
      const n = Object.values(fl.ships).reduce((a, b) => a + b, 0);
      G.message(state, 0, fl.waypoints?.length ? 'msgWaypoint' : 'msgFleetArrived', { sys: state.systems[fl.systemId].name, n }, { sysId: fl.systemId });
      // Erster Besuch eines Systems: die Oberfläche feiert das als Entdeckung
      const first = !me.visited.includes(fl.systemId);
      // Reise: woher und wie lange unterwegs (Abflug in Runde depT, Ankunft in diesem Zug)
      const from = fl.fromId != null && fl.fromId !== fl.systemId ? fl.fromId : null;
      const days = fl.depT != null ? Math.max(1, state.turn - fl.depT + 1) : null;
      if (first) {
        me.visited.push(fl.systemId);
        G.noteDisc(state, me, fl.systemId, 'fleet', fl.name, true);
        me.disc[fl.systemId].v = { t: state.turn, n: fl.name };
      }
      return { fleetId: fl.id, sysId: fl.systemId, n, ships: Object.assign({}, fl.ships), first, name: fl.name, from, days };
    });
    await runBattlesFor(state, 0, resolver, progress);
    // Angekündigter Piratenüberfall: Schlachten über den Heimatwelten, die kämpfen wollen
    if (ST.Home) await ST.Home.raidBattles(state, resolver, progress);
    // Wächter der Ithraner: Angriff, wenn befohlen
    if (ST.Story) await ST.Story.guardianBattles(state, 0, resolver, progress);
    if (ST.Story) await ST.Story.sealBattles(state, 0, resolver, progress);

    // 2. KI-Völker nacheinander
    for (const f of state.factions) {
      if (f.isHuman || !f.alive) continue;
      await phase(f.id);
      const snap = ST.Intel ? ST.Intel.snapshot(state, f.id) : null;
      ST.AI.takeTurn(state, f);
      G.moveFleets(state, f.id);
      await runBattlesFor(state, f.id, resolver, progress);
      if (ST.Story) await ST.Story.guardianBattles(state, f.id, resolver, progress);
      if (ST.Story) await ST.Story.sealBattles(state, f.id, resolver, progress);
      const seen = snap ? ST.Intel.diff(state, snap) : [];
      if (hooks.afterFaction) await hooks.afterFaction(f, seen);
    }

    // 3. Bodenkämpfe, dann Wirtschaft, Forschung, Wachstum
    G.groundTick(state);
    // Erst nach allen Spielerbefehlen und Besitzwechseln, vor der Produktion.
    ST.Governor.run(state);
    G.processEconomy(state);
    ST.Embassy?.tick(state);
    if (ST.Story) ST.Story.tick(state);
    if (ST.Ithran) ST.Ithran.tick(state);
    if (ST.Home) ST.Home.tick(state);
    if (ST.Path) ST.Path.tick(state);
    state.turn++;
    if (ST.Home) ST.Home.raidTick(state);
    if (ST.Firsts) { ST.Firsts.settle(state); ST.Firsts.tick(state); }
    if (ST.Events) ST.Events.roll(state);
    for (const f of state.factions) if (f.alive) G.updateExploration(state, f);
    G.continueRoutes(state);
    G.flushDiscoveries(state);
    G.recordHistory(state);
    if (ST.Progress) state.pendingEvents = (state.pendingEvents || []).concat(ST.Progress.check(state));
    G.checkVictory(state);
    return state.messages.filter(m => m.seq > startMsg && m.fid === 0);
  }

  ST.Turn = { endTurn };
})();
