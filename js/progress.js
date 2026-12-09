// Ascendis: Glyph Crown – Fortschritt: Ränge mit dauerhaften Boni und Meilensteine mit Belohnungen
(function () {
  const G = ST.Game, D = ST.DATA;

  // Ruhm = Punktzahl. Jeder Rang gibt +4 % Industrie und Forschung (für alle Völker gleich).
  const RANKS = [0, 50, 110, 190, 300, 440, 620, 850, 1150, 1550, 2100];
  const RANK_BONUS = 0.04;
  function rankOf(score) { let r = 0; for (let i = 0; i < RANKS.length; i++) if (score >= RANKS[i]) r = i; return r; }
  function rankInfo(state, fid) {
    const s = G.score(state, fid);
    const r = rankOf(s);
    const next = RANKS[r + 1];
    return { rank: r, score: s, cur: RANKS[r], next, frac: next ? (s - RANKS[r]) / (next - RANKS[r]) : 1 };
  }
  function rankMult(state, fid) { const f = state.factions[fid]; return 1 + RANK_BONUS * (f.rank || 0); }

  // Meilensteine nur für den Spieler; jede Bedingung liefert [aktuell, Ziel]
  const own = (s) => s.planets.filter(p => p.owner === 0);
  const techSum = (s) => Object.values(s.factions[0].research.levels).reduce((a, b) => a + b, 0);
  const pop = (s) => own(s).reduce((a, p) => a + p.pop, 0);
  const fleetPow = (s) => s.fleets.filter(f => f.owner === 0).reduce((a, f) => a + G.fleetPower(s, f), 0);
  const st = (s, k) => (s.stats && s.stats[k]) || 0;
  const patents = s => Object.values(s.patents || {}).filter(x => x === 0).length;
  const MILESTONES = [
    { id: 'firstColony', icon: 'planets', p: s => [own(s).length, 2], reward: { credits: 80, ore: 30 } },
    { id: 'explore6', icon: 'sensors', p: s => [s.factions[0].explored.length, 6], reward: { crystal: 40 } },
    { id: 'research3', icon: 'research', p: s => [techSum(s), 3], reward: { research: 60 } },
    { id: 'patent1', icon: 'patent', p: s => [patents(s), 1], reward: { credits: 80, crystal: 30 } },
    { id: 'pop20', icon: 'pop', p: s => [Math.floor(pop(s)), 20], reward: { crystal: 50 } },
    { id: 'shipyard2', icon: 'shipyard', p: s => [own(s).filter(p => p.buildings.shipyard).length, 2], reward: { ore: 100 } },
    { id: 'firstWin', icon: 'sword', p: s => [st(s, 'battlesWon'), 1], reward: { credits: 100 } },
    { id: 'planets5', icon: 'planets', p: s => [own(s).length, 5], reward: { credits: 150, crystal: 40 } },
    { id: 'fleet300', icon: 'fleet', p: s => [Math.floor(fleetPow(s)), 300], reward: { credits: 120 } },
    { id: 'treaty', icon: 'diplomacy', p: s => [s.factions.some(f => f.id && ['peace', 'alliance'].includes(s.diplo[0][f.id])) ? 1 : 0, 1], reward: { credits: 100 } },
    { id: 'tech5', icon: 'research', p: s => [Math.max(...Object.values(s.factions[0].research.levels)), 5], reward: { research: 150 } },
    { id: 'conquer', icon: 'troops', p: s => [st(s, 'conquered'), 1], reward: { ore: 150, credits: 100 } },
    { id: 'battleship', icon: 'fleet', p: s => [Math.max(st(s, 'battleshipsBuilt'), s.fleets.filter(f => f.owner === 0).reduce((a, f) => a + (f.ships.battleship || 0), 0)), 1], reward: { ore: 150 } },
    { id: 'planets10', icon: 'planets', p: s => [own(s).length, 10], reward: { credits: 250, crystal: 100 } },
    { id: 'pop100', icon: 'pop', p: s => [Math.floor(pop(s)), 100], reward: { research: 250 } },
    { id: 'wins10', icon: 'sword', p: s => [st(s, 'battlesWon'), 10], reward: { credits: 250 } },
    { id: 'alltech4', icon: 'research', p: s => [Math.min(...Object.values(s.factions[0].research.levels)), 4], reward: { research: 300 } },
    { id: 'eliminate', icon: 'rank', p: s => [s.factions.filter(f => f.id && !f.alive).length, 1], reward: { credits: 300, ore: 150 } },
    { id: 'planets20', icon: 'planets', p: s => [own(s).length, 20], reward: { credits: 500, crystal: 200 } },
  ];

  function ensure(state) {
    state.progress = state.progress || { done: [], rankSeen: 0 };
    state.stats = state.stats || { battlesWon: 0, conquered: 0, battleshipsBuilt: 0 };
  }

  function grant(state, reward) {
    const f = state.factions[0];
    if (reward.credits) f.credits += reward.credits;
    if (reward.ore) f.ore += reward.ore;
    if (reward.crystal) f.crystal += reward.crystal;
    if (reward.research) f.research.progress += reward.research;
  }

  // Prüft Meilensteine und Ränge; liefert neu erreichte Ereignisse
  function check(state) {
    ensure(state);
    const events = [];
    for (const m of MILESTONES) {
      if (state.progress.done.includes(m.id)) continue;
      const [cur, goal] = m.p(state);
      if (cur >= goal) {
        state.progress.done.push(m.id);
        grant(state, m.reward);
        G.message(state, 0, 'msgMilestone', { name: 'ms_' + m.id }, { milestone: m.id });
        events.push({ type: 'milestone', m });
      }
    }
    // Patent-Medaille: eigenes Szenenfenster
    const pm = G.patentMedal(G.patentKeys(state, 0).length);
    if (pm > (state.progress.patMedal || 0)) { for (let k = (state.progress.patMedal || 0) + 1; k <= pm; k++) events.push({ type: 'patmedal', tier: k }); state.progress.patMedal = pm; G.message(state, 0, 'msgPatMedal', { medal: 'pm_' + pm }); }
    for (const f of state.factions) if (f.alive) f.rank = rankOf(G.score(state, f.id));
    const r = state.factions[0].rank || 0;
    if (r > state.progress.rankSeen) {
      for (let k = state.progress.rankSeen + 1; k <= r; k++) events.push({ type: 'rank', rank: k });
      state.progress.rankSeen = r;
      G.message(state, 0, 'msgRankUp', { rank: 'rank_' + r });
    }
    return events;
  }

  function active(state, n) {
    ensure(state);
    return MILESTONES.filter(m => !state.progress.done.includes(m.id)).slice(0, n || 3).map(m => {
      const [cur, goal] = m.p(state);
      return { m, cur: Math.min(cur, goal), goal };
    });
  }

  ST.Progress = { RANKS, RANK_BONUS, MILESTONES, rankOf, rankInfo, rankMult, check, active, ensure };
})();
