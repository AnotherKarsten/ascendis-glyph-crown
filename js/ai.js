// Ascendis: Glyph Crown – KI-Völker (spielen nach denselben Regeln wie der Spieler)
(function () {
  const D = ST.DATA, G = ST.Game;

  const RESEARCH_WEIGHTS = {
    aggressive: { weapons: 3, defense: 2.5, drive: 1.5, planetary: 1.5, sensors: 0.7 },
    expansive: { planetary: 3, drive: 2.5, defense: 1.2, weapons: 1.2, sensors: 0.8 },
    scientist: { planetary: 2, weapons: 1.8, defense: 1.8, drive: 1.5, sensors: 1.5 },
    trader: { planetary: 2.5, drive: 1.5, defense: 1.8, weapons: 1.2, sensors: 1.2 },
    human: { planetary: 2, weapons: 2, defense: 2, drive: 1.5, sensors: 1 },
  };
  const ALLOC = {
    aggressive: { farm: 0.3, mine: 0.24, industry: 0.32, research: 0.14 },
    expansive: { farm: 0.35, mine: 0.25, industry: 0.28, research: 0.12 },
    scientist: { farm: 0.3, mine: 0.2, industry: 0.25, research: 0.25 },
    trader: { farm: 0.3, mine: 0.3, industry: 0.25, research: 0.15 },
    human: { farm: 0.3, mine: 0.25, industry: 0.3, research: 0.15 },
  };
  const DIFF = { easy: 0.8, normal: 1.0, hard: 1.15, brutal: 1.3 };
  // Forschungsgewichte nach Strategie (alle acht Wissenschaften)
  const STRAT_RESEARCH = {
    industrialist: { construct: 2.6, planetary: 2.2, weapons: 1.5, defense: 1.6, drive: 1.3, sensors: 1.0, bio: 1.1, psi: 0.7 },
    technologist: { sensors: 1.8, psi: 1.5, construct: 2.0, weapons: 1.7, defense: 1.5, planetary: 2.2, drive: 1.5, bio: 1.4 },
    ecologist: { bio: 2.6, planetary: 2.5, psi: 1.5, defense: 1.5, construct: 1.3, drive: 1.2, sensors: 1.0, weapons: 0.9 },
    militarist: { weapons: 2.4, defense: 2.0, drive: 1.6, construct: 2.0, sensors: 1.3, planetary: 2.0, psi: 1.0, bio: 1.0 },
    expansionist: { planetary: 3.0, drive: 2.6, construct: 1.4, defense: 1.2, weapons: 1.2, bio: 1.4, sensors: 1.0, psi: 0.7 },
  };
  const STRAT_ALLOC = { industrialist: 'trader', technologist: 'scientist', ecologist: 'expansive', militarist: 'trader', expansionist: 'expansive' };
  // Vorlieben für Schiffsklassen nach Strategie und Taktik
  const SHIP_BIAS = {
    industrialist: { cruiser: 1.3, carrier: 1.3, siege: 1.2, destroyer: 1.2 },
    technologist: { destroyer: 1.3, lancer: 1.3, phantom: 1.6, drone: 1.2 },
    ecologist: { escort: 1.3, sporeship: 1.5, destroyer: 1.2 },
    militarist: { battleship: 1.4, cruiser: 1.2, lancer: 1.2, siege: 1.1, leviathan: 1.8, assault: 1.2 },
    expansionist: { raider: 1.4, lancer: 1.5, escort: 1.2 },
    cautious: { gunboat: 1.5, destroyer: 1.3, carrier: 1.3 },
    prudent: { cruiser: 1.2 },
    reckless: { raider: 1.3, lancer: 1.2, drone: 1.2 },
    manic: { drone: 1.8, raider: 1.4, fighter: 1.3 },
  };
  const LIMIT = { drone: 4, sporeship: 2, citadel: 1, gunboat: 6, assault: 3 };
  const unitValue = c => { const s = D.SHIPS[c]; return (s.atk * 2 + (s.hull + s.shield) * 0.5 + (s.wings || 0) * 9) / 13; };
  const trait = (f, k, d) => (f.traits && f.traits[k]) || d;

  function takeTurn(state, f) {
    const pers = f.personality;
    // Steuern
    // Steuern so wählen, dass die Zufriedenheit über 60 bleibt (sonst sinken alle Erträge); nur in Geldnot höher
    const moraleRoom = 85 + G.lvl(f, 'psi') * 2 + G.tfx(f, 'morale') - 63;
    const safeTax = Math.max(0.1, Math.min(0.3, moraleRoom / 110));
    f.taxRate = f.credits < 0 ? 0.3 : f.credits < 40 ? Math.min(0.3, safeTax + 0.05) : f.credits > 300 ? Math.min(0.15, safeTax) : safeTax;

    // Forschung
    const warNow = state.factions.some(o => o.alive && o.id !== f.id && f.contacts.includes(o.id) && state.diplo[f.id][o.id] === 'war');
    if (!f.research.current || !G.canResearch(f, f.research.current) || f.research.justDone || state.turn === 1) {
      f.research.justDone = false;
      const w = STRAT_RESEARCH[trait(f, 'strategy', '')] || Object.assign({ construct: 1.5, bio: 1.2, psi: 1 }, RESEARCH_WEIGHTS[pers] || RESEARCH_WEIGHTS.human);
      let best = null, bestScore = -1;
      for (const b of D.TECH_BRANCHES) {
        if (!G.canResearch(f, b)) continue;
        const n = G.lvl(f, b) + 1;
        // Lohnende Stufen bevorzugen: Freischaltungen, Tore für andere Zweige, im Krieg Waffen und Panzer
        const unl = unlockCount(f, b, n);
        const gate = D.TECH_BRANCHES.some(o => { const q = G.techReq(o, G.lvl(f, o) + 1); return q && q[b] === n; }) ? 1.35 : 1;
        const war = warNow && (b === 'weapons' || b === 'defense') ? 1.3 : 1;
        // Heimatwelt-Epoche: der Weg ins All (Planetentechnik 1) hat Vorrang
        const H = ST.Home, space = H && !f.launched && b === 'planetary' && G.lvl(f, b) < H.RULE.colonyLevel ? 3 : H && !H.windowOpen(f) && b === 'sensors' && G.lvl(f, b) < H.winSensors(f) ? 3 : 1;
        const sc = space * w[b] / (1 + G.lvl(f, b)) * (1 + 0.25 * unl) * gate * war * (0.85 + G.rand(state) * 0.3);
        if (sc > bestScore) { bestScore = sc; best = b; }
      }
      f.research.current = best;
    }

    const myPlanets = state.planets.filter(p => p.owner === f.id);
    { const tt = G.factionTotals(state, f.id); f.aiInd = tt.industry; f.aiNet = tt.credits - tt.upkeep; }
    const atWar = state.factions.some(o => o.alive && o.id !== f.id && f.contacts.includes(o.id) && state.diplo[f.id][o.id] === 'war');

    // Planeten: Arbeitsverteilung und Bauaufträge
    const sup = G.foodSupply(state, f.id);
    const strategy = trait(f, 'strategy', '');
    const earlyIndustry = !f.isHuman && strategy === 'industrialist' && myPlanets.length < 5;
    for (const pl of myPlanets) {
      const base = Object.assign({}, ALLOC[STRAT_ALLOC[strategy] || pers] || ALLOC.human);
      // Etablierte Welten forschen anfangs mehr. Die Nahrungsversorgung behält Vorrang.
      if (earlyIndustry && pl.pop >= 3) { base.mine -= 0.05; base.research += 0.05; }
      const y = G.planetYield(state, pl, base);
      if (y.food + Math.max(0, sup[pl.id] || 0) < y.foodNeed * 1.05) { base.farm += 0.12; base.research = Math.max(0.03, base.research - 0.06); base.mine -= 0.06; }
      // Kleine Welten: fruchtbare bauen Nahrung an, karge Bergbauwelten graben und werden versorgt
      if (pl.pop < 3) { if (D.PLANET_TYPES[pl.type].food >= 0.5) { base.farm += 0.1; base.industry -= 0.05; } else { base.farm = 0.1; base.mine += 0.15; } base.research = 0.05; }
      normalize(base); pl.alloc = base;
      // Zwei Bauschlangen: plant nach, wenn die Bauwerk-Schlange kurz oder die Werft-Schlange leer ist
      { const nb = pl.queue.filter(q => G.laneOf(pl, q) === 0).length, ns = pl.queue.length - nb;
        if (nb < 2 || (G.twoLanes(pl) && ns < 1 && f.credits > 200 && f.ore > 80)) { planQueue(state, f, pl, atWar); if (G.twoLanes(pl) && !pl.queue.some(q => G.laneOf(pl, q) === 1) && f.credits > 200 && f.ore > 80 && G.rand(state) < 0.5) planQueue(state, f, pl, atWar); } }
      // Schäden nach Angriffen: sofort reparieren, wenn die Kasse es locker hergibt; im Krieg zählt die Abwehr doppelt
      const dmg = G.damaged(pl);
      if (dmg.length && f.credits > 150) {
        const cost = G.repairCost(state, pl), defHit = dmg.some(b => ['battery', 'shield', 'platform', 'barracks'].includes(b));
        if (cost < f.credits * (atWar && defHit ? 0.5 : 0.3) && (f.aiNet || 0) > 0) G.repair(state, pl);
      }
    }

    // Nur freie Überschüsse nach den eigenen Bauaufträgen verlagern.
    if (myPlanets.length > 1 && ST.Supply) ST.Supply.planAI(state, f);

    // Ausgewachsene Ökologie-Welten nutzen freie Arbeitskräfte für Forschung.
    // Erst nach der normalen Verteilung stehen die Nahrungslieferungen aller Welten fest.
    if (!f.isHuman && strategy === 'ecologist') {
      const deliveries = G.foodSupply(state, f.id), shift = 0.1;
      for (const pl of myPlanets) {
        if (pl.pop < 3 || pl.pop < G.maxPop(state, pl)) continue;
        const next = { ...pl.alloc, farm: pl.alloc.farm - shift, research: pl.alloc.research + shift };
        const y = G.planetYield(state, pl, next);
        const outgoing = Math.max(0, -(deliveries[pl.id] || 0));
        if (y.food >= y.foodNeed * 1.1 + outgoing) pl.alloc = next;
      }
    }

    // Nach den Strategieanpassungen verteilen, damit auch die Ökologie keine Forschung zurückschiebt.
    if (!f.isHuman) {
      for (const { pl, alloc } of G.workforcePlan(state, f)) pl.alloc = alloc;
    }

    // Gegen den Spitzenreiter verbünden: ist ein Volk (nach bekannten Planeten) weit vorn, wird es zum Hauptgegner
    const known = state.factions.filter(o => o.alive && o.id !== f.id && f.contacts.includes(o.id))
      .map(o => ({ o, n: state.planets.filter(p => p.owner === o.id && f.explored.includes(p.systemId)).length })).sort((a, b) => b.n - a.n);
    const mine = myPlanets.length;
    f.aiLeader = null;
    if (known.length && known[0].n > Math.max(mine, (known[1] || { n: 0 }).n) * 1.6 && known[0].n >= 12) {
      f.aiLeader = f.aiFocus = known[0].o.id;
      if (state.diplo[f.id][known[0].o.id] === 'peace' && G.rand(state) < 0.03 && trait(f, 'stance', '') !== 'peaceful') G.propose(state, f.id, known[0].o.id, 'war');
    }
    // Im Pakt: der gemeinsame Gegner ist der Hauptgegner
    const leader = state.supremacy && state.supremacy.leader;
    if (leader != null && f.contacts.includes(leader) && G.hostile(state, f.id, leader)) {
      f.aiLeader = f.aiFocus = leader;
    }
    const pv = G.pactVs(state, f.id);
    if (pv != null) f.aiLeader = f.aiFocus = pv;
    // Nach eigenen Kriegstaten: verärgerte Nachbarn mit Geschenken beschwichtigen, wenn die Kasse es hergibt
    for (const rec of G.echoOpen(state, f.id)) { const c = G.calmCostOf(rec); if (c >= 30 && f.credits > c * 3) G.calm(state, f.id, rec); }
    // Diplomatie
    aiDiplomacy(state, f);

    // Flotten
    manageFleets(state, f, atWar);
  }

  // Wie viele Erfindungen eine Forschungsstufe sofort möglich macht
  function unlockCount(f, b, n) {
    let c = 0;
    for (const set of [D.SHIPS, D.BUILDINGS, D.PROJECTS, D.TECHS]) for (const d of Object.values(set)) if (d.req && d.req[b] === n && Object.entries(d.req).every(([k, v]) => k === b || G.lvl(f, k) >= v)) c++;
    return c;
  }
  function normalize(a) {
    for (const k in a) a[k] = Math.max(0.02, a[k]);
    const s = a.farm + a.mine + a.industry + a.research;
    for (const k in a) a[k] /= s;
  }

  function countShips(state, fid, cls, includeQueue) {
    let n = 0;
    for (const fl of state.fleets) if (fl.owner === fid) n += fl.ships[cls] || 0;
    if (includeQueue) for (const pl of state.planets) if (pl.owner === fid) n += pl.queue.filter(q => q.id === cls).length;
    return n;
  }

  function colonyTargets(state, f) {
    const targeted = new Set(state.fleets.filter(fl => fl.owner === f.id && fl.order && fl.order.type === 'colonize').map(fl => fl.order.planetId));
    const list = [], reachable = G.rangeTest(state, f.id);
    for (const sid of f.explored) {
      const sys = state.systems[sid];
      if (!reachable(sys)) continue;
      if (state.fleets.some(fl => fl.systemId === sid && G.hostile(state, f.id, fl.owner) && G.fleetArmed(fl) && G.isVisible(state, f.id, fl))) continue;
      for (const pid of sys.planets) {
        const pl = state.planets[pid];
        if (G.canColonize(state, f.id, pl) && !targeted.has(pid)) list.push(pl);
      }
    }
    return list;
  }

  // Völker, die lieber ihre Welten ausbauen als neue zu gründen
  const BUILDERS = ['industrialist', 'technologist', 'ecologist'];
  function planQueue(state, f, pl, atWar) {
    // Vor dem ersten Aufbruch der Militär-KI darf eine freie Werft die Bauliste
    // der Heimatwelt nicht weiter füllen. Schiffe nutzen ihre eigene Schlange.
    const buildFull = !f.isHuman && trait(f, 'strategy', '') === 'militarist' &&
      !f.launched && pl.id === f.home && G.twoLanes(pl) &&
      pl.queue.filter(q => G.laneOf(pl, q) === 0).length >= 2;
    const queueBuild = (kind, id) => !buildFull && G.enqueue(state, pl, kind, id);
    const tryB = id => queueBuild('building', id);
    // Kolonieschiff-Ladung: große Welten schicken volle Schiffe (mehr Siedler, Startvorrat), kleine leichte
    const aiLoad = () => (pl.pop >= 8 || (trait(f, 'strategy', '') === 'expansionist' && pl.pop >= 5)) && f.ore > 160 ? 'full' : 'light';
    const tryS = id => G.enqueue(state, pl, 'ship', id, id === 'colony' ? aiLoad() : undefined);
    const hasYard = G.bl(pl, 'shipyard') > 0;
    const pers = f.personality;
    let military = 0;
    for (const c of D.SHIP_ORDER) if (D.SHIPS[c].atk > 0 || D.SHIPS[c].wings) military += countShips(state, f.id, c, true) * unitValue(c);
    const planets = state.planets.filter(p => p.owner === f.id).length;
    const strat = trait(f, 'strategy', ''), tac = trait(f, 'tactics', 'prudent'), stance = trait(f, 'stance', '');
    // Militaristen rüsten erst nach der Aufbauphase richtig auf
    const early = state.turn < 45;
    const milBias = early ? (strat === 'ecologist' ? 0.85 : 1) : (strat === 'militarist' ? 1.35 : strat === 'ecologist' ? 0.85 : 1) * (tac === 'manic' ? 1.1 : 1) * (stance === 'xenophobic' ? 1.1 : 1);
    // Sollstärke wächst mit Reich, Spielzeit und Wirtschaftskraft; volle Lager drängen zum Rüsten
    const econ = (f.aiInd || 0) / 40;
    const wantMil = Math.round((4 + planets * 2.2 + state.turn / 8 + econ) * milBias * (atWar ? 1.3 : 0.8) * DIFF[state.settings.difficulty]);

    // Kammer unter der Hauptstadt: früh ausgraben (dieselben Kosten und Regeln wie für den Spieler)
    if (pl.chamber && pl.chamber.stage < 3 && ST.Home && G.rand(state) < 0.6) { const c = ST.Home.chamberOption(state, pl); if (c && c.possible && c.affordable && queueBuild('chamber', 'chamber')) return; }
    // Planetenausbau (gleiche Kosten und Regeln wie für den Spieler): wenn Grundbauten an der Stufengrenze stehen
    // oder die jüngste Kolonie für das nächste Kolonieschiff ausgebaut sein muss
    { const o = G.tierOption(state, pl);
      if (o && o.possible && o.affordable) {
        const cap = D.tierCap(G.queuedTier(pl)), atCap = ['farm', 'mine', 'factory', 'lab', 'shipyard'].some(b => G.queuedLevel(pl, b) >= cap && G.queuedLevel(pl, b) > 0);
        const gate = f.lastColony === pl.id;
        // Neigung nach Strategie: Aufbauvölker bauen früh aus, auch vor der Grenze; Expansionisten nur, wenn es sein muss
        const builder = BUILDERS.includes(strat), expander = strat === 'expansionist';
        const want = gate || (atCap && G.rand(state) < (expander ? 0.35 : 0.7)) || (builder && pl.pop >= o.pop * 1.3 && G.rand(state) < 0.3);
        if (want && queueBuild('tier', 'tier')) { if (gate) pl.queue.unshift(pl.queue.pop()); return; }
      } }
    // Ruinen ausgraben
    // Die dritte Grabung weckt einen Wächter: nur, wenn eine eigene Flotte ihn wahrscheinlich schlägt
    const sealOk = () => pl.ruin.stage < 2 || !ST.Story || !ST.Story.sealStrength || Math.max(0, ...state.fleets.filter(x => x.owner === f.id && G.fleetArmed(x)).map(x => G.fleetPower(state, x))) >= ST.Story.sealStrength(state) * 1.2;
    if (pl.ruin && pl.ruin.stage < 3 && G.rand(state) < 0.5 && sealOk()) { const d = G.digOption(state, pl); if (d && d.possible && d.affordable && queueBuild('dig', 'dig')) return; }
    // Weltwunder: reiche, friedliche Planeten bauen gelegentlich eines
    if (pl.pop >= 6 && G.bl(pl, 'factory') >= 1 && (!atWar || G.rand(state) < 0.4)) {
      const w = G.wonderOption(state, pl);
      if (w && w.possible && w.affordable && G.rand(state) < 0.25 && queueBuild('wonder', w.id)) return;
    }
    // Heimatwelt-Epoche: vor dem Aufbruch zuerst die Grundbauten der Heimat (Rüstung nur bei echtem Mangel)
    // Fenster ins All: Sternwarte bauen, sobald sie geht
    if (ST.Home && pl.home && !ST.Home.windowOpen(f) && !ST.Home.hasObservatory(state, f) && G.rand(state) < 0.7) { const o = G.buildingOption(state, pl, 'radar'); if (o.reqOk && !o.maxed && o.affordable && !G.queuedLevel(pl, 'radar') && tryB('radar')) return; }
    // Piraten angekündigt: die Heimat mit Batterien sichern (wie der Spieler, nach derselben Warnung)
    if (ST.Home && pl.home && ST.Home.raidOn(f) && G.queuedLevel(pl, 'battery') < 2 && G.rand(state) < 0.5 && tryB('battery')) return;
    // Aufträge des Rates: vor dem Fenster gezielt drei Aufträge erfüllen, Reihenfolge nach Strategie (gleiche Regeln wie für den Spieler)
    if (ST.Home && pl.home && !ST.Home.windowOpen(f) && f.sky && ST.Home.tasksDone(f) < ST.Home.RULE.tasks && G.rand(state) < 0.6) {
      const pref = { militarist: ['guard', 'wall'], technologist: ['scholar', 'works'], industrialist: ['works', 'wall'], ecologist: ['growth', 'works'], expansionist: ['works', 'guard'] }[strat] || ['works', 'wall'];
      const open = ST.Home.taskList(state, f).filter(t => t.done == null).sort((a, b) => (pref.indexOf(b.id) >= 0 ? 2 - pref.indexOf(b.id) : 0) - (pref.indexOf(a.id) >= 0 ? 2 - pref.indexOf(a.id) : 0));
      for (const t of open) {
        if (t.id === 'growth' && G.queuedLevel(pl, 'farm') < 2 && tryB('farm')) return;
        if (t.id === 'wall' && G.queuedLevel(pl, 'battery') < 3 && tryB('battery')) return;
        if (t.id === 'works') for (const [b, n] of [['factory', 3], ['mine', 3]]) if (G.queuedLevel(pl, b) < n && tryB(b)) return;
        if (t.id === 'guard' && hasYard && t.have + pl.queue.filter(q => q.kind === 'ship' && !D.SHIPS[q.id].civil).length < t.need) { const cls = pickWarship(state, f, pl, atWar); if (cls && tryS(cls)) return; }
      }
    }
    // Nach dem Fenster: Raumhafen für das erste Kolonieschiff
    if (ST.Home && pl.home && ST.Home.windowOpen(f) && !G.bl(pl, 'spaceport') && G.rand(state) < 0.7) { const o = G.buildingOption(state, pl, 'spaceport'); if (o.reqOk && o.affordable && !G.queuedLevel(pl, 'spaceport') && tryB('spaceport')) return; }
    if (ST.Home && !f.launched && pl.home && military >= wantMil * 0.4) {
      // Aufbruch: früh (Expansion) oder erst nach etwas Ausbau – dieselbe Abwägung wie für den Spieler
      const eager = trait(f, 'strategy', '') === 'expansionist' || pers === 'expansive' ? 0.9 : 0.55;
      if (G.lvl(f, 'planetary') >= ST.Home.RULE.colonyLevel && countShips(state, f.id, 'colony', true) === 0 && colonyTargets(state, f).length && G.rand(state) < eager && tryS('colony')) { pl.queue.unshift(pl.queue.pop()); return; }
      const yy = G.planetYield(state, pl), cap = Math.ceil(pl.pop / 4) + 1;
      const eco = (yy.food < yy.foodNeed * 1.15 ? ['farm'] : []).concat(['mine', 'factory', 'lab', 'farm']);
      for (const id of eco) { const o = G.buildingOption(state, pl, id); if (!o.maxed && o.reqOk && o.affordable && G.queuedLevel(pl, id) < cap && G.rand(state) < 0.8 && tryB(id)) return; }
    }
    if (hasYard) {
      const colonies = countShips(state, f.id, 'colony', true);
      const targets = colonyTargets(state, f).length;
      if (countShips(state, f.id, 'scout', true) < 1 + (state.turn < 30 ? 1 : 0) && state.systems.length > f.explored.length) { if (tryS('scout')) return; }
      // Expansionisten halten mehr Kolonieschiffe bereit, Aufbauvölker siedeln nur von ausgebauten Welten aus
      const colCap = (pers === 'expansive' ? 3 : 2) + (strat === 'expansionist' ? 1 : 0);
      const colOk = BUILDERS.includes(strat) ? G.tier(pl) >= 3 || pl.home : pl.pop >= 3;
      if (targets > colonies && colonies < colCap && pl.pop >= 3 && colOk) { if (tryS('colony')) return; }
      // Kunstwelt: reiche Völker bauen gelegentlich eine
      if (G.shipOption(state, pl, 'citadel').reqOk && countShips(state, f.id, 'citadel', true) < 1 && state.planets.filter(q => q.artificial && q.owner === f.id).length < 2 && f.ore > 400 && G.rand(state) < 0.15) { if (tryS('citadel')) return; }
      // Werft ausbauen, sobald erforschte große Schiffe hier noch nicht baubar sind (Heimatwelt und große Kernwelten)
      if ((pl.home || pl.pop >= 8) && wantedYard(state, f) > G.queuedLevel(pl, 'shipyard') && G.rand(state) < 0.6) {
        const o = G.buildingOption(state, pl, 'shipyard');
        if (!o.maxed && o.reqOk && o.affordable && tryB('shipyard')) return;
      }
      // Wirtschaft nicht verhungern lassen: fehlen Grundbauten, wird nur bei echtem Mangel an Schiffen gerüstet
      const ecoGap = ['farm', 'mine', 'factory', 'lab'].some(b => G.queuedLevel(pl, b) < Math.min(D.BUILDINGS[b].max, Math.ceil(pl.pop / 4)));
      const broke = (f.aiNet || 0) < 0 && f.credits < 150;
      if (military < wantMil && !broke && (!ecoGap || military < wantMil * 0.6 || G.rand(state) < 0.35)) {
        const cls = pickWarship(state, f, pl, atWar);
        if (cls && tryS(cls)) return;
        if (tryS('fighter')) return;
      }
      if (atWar && military >= wantMil * 0.7) {
        const troops = countShips(state, f.id, 'transport', true) * 5 + countShips(state, f.id, 'assault', true) * 4;
        if (troops < Math.max(10, (f.aiTroopNeed || 15 + state.turn / 8) * 1.15)) { if (G.shipOption(state, pl, 'assault').reqOk && G.rand(state) < 0.4 && countShips(state, f.id, 'assault', true) < LIMIT.assault) { if (tryS('assault')) return; } if (tryS('transport')) return; }
        if (['aggressive', 'xenophobic'].includes(stance) && countShips(state, f.id, 'sporeship', true) < 1 && G.shipOption(state, pl, 'sporeship').reqOk && G.rand(state) < 0.3) { if (tryS('sporeship')) return; }
      }
      // Handel lohnt sich für jedes Volk mit Friedenspartnern; Händlervölker betreiben mehr Frachter
      if (countShips(state, f.id, 'freighter', true) < (pers === 'trader' ? 3 : 2) && state.factions.some(o => ['peace', 'alliance'].includes(state.diplo[f.id][o.id]))) { if (tryS('freighter')) return; }
    }
    // Projekte: Raketen, Terraforming, Erweiterung
    const proj = id => { const o = G.projectOption(state, pl, id); return o.reqOk && o.possible && o.affordable && queueBuild('project', id); };
    if ((atWar && pl.pop >= 4 || pl.home) && (pl.missiles || 0) < G.maxMissiles(state, pl) * (tac === 'cautious' ? 0.9 : 0.5) && G.rand(state) < 0.5 && proj('missiles')) return;
    if (pl.pop >= 3 && D.TERRAFORM[pl.type] && G.rand(state) < (strat === 'ecologist' ? 0.5 : 0.2) && proj('terraform')) return;
    if (pl.pop >= G.maxPop(state, pl) * 0.85 && G.rand(state) < (strat === 'expansionist' || strat === 'industrialist' ? 0.4 : 0.2) && proj('extend')) return;
    // Große Einmalprojekte auf gut entwickelten Welten
    if (pl.pop >= 6 && G.rand(state) < 0.25) {
      const big = pl.home || pl.pop >= 15 ? ['dyson', 'fortress', 'deepcore', 'orbitalcity', 'paradise', 'ecumenopolis'] : ['deepcore', 'orbitalcity', 'paradise', 'fortress', 'ecumenopolis'];
      if (atWar) big.sort((a, b) => (b === 'fortress') - (a === 'fortress'));
      for (const id of big) { if (id === 'ecumenopolis' && pl.pop < G.maxPop(state, pl) * 0.9) continue; if (proj(id)) return; }
    }
    if (state.systems.length > f.explored.length + 4 && G.rand(state) < 0.06 && proj('probe')) return;
    // Gebäude
    const prio = [];
    if (G.isNeutron(state, pl)) prio.push('lab', 'forge');
    if (!hasYard && pl.pop >= 5 && G.queuedLevel(pl, 'shipyard') === 0) prio.push('shipyard');
    const y = G.planetYield(state, pl);
    if (y.food < y.foodNeed * 1.1) prio.push('farm');
    if (pl.pop < G.maxPop(state, pl) * 0.7) prio.push('genelab');
    // Schwerpunkt der Strategie: dessen Gebäude früh und eine Stufe höher bauen (gleiche Regeln wie für den Spieler)
    const fg = D.STRATEGY_FOCUS[strat] || { scientist: 'science', aggressive: 'war', trader: 'trade', expansive: 'expansion' }[pers];
    const fset = fg ? D.FOCUS[fg].w : {};
    // ausgebaute Welten bauen ihn vor den Grundbauten, junge Kolonien danach
    const fList = fg ? Object.keys(fset).sort((a, b) => fset[b] - fset[a]) : [];
    if (fg && (pl.pop >= 6 || pl.home) && G.rand(state) < 0.6) prio.push(...fList);
    prio.push('factory', 'lab', 'mine');
    if (fg && pl.pop >= 3) prio.push(...fList);
    if (hasYard && (atWar || military < wantMil)) prio.push('dock');
    if (atWar || pl.home) prio.push('battery', 'shield', 'platform');
    if (pl.home || pl.pop >= 8) prio.push('academy', 'weather', 'radar');
    if (atWar && pl.pop >= 6) prio.push('jammer', 'beacon', 'jumpgate');
    if (pl.type === 'gas' || pl.type === 'asteroid' || f.crystal < 60) prio.push('refinery');
    if (pl.pop >= G.maxPop(state, pl) * 0.85) prio.push('arcology');
    // Lager fast voll: Lagerhalle, damit nichts verfällt
    if (pl.store && Math.max(pl.store.ore, pl.store.crystal) >= G.storeCap(state, pl) * 0.8) prio.unshift('depot');
    prio.push('habitat', 'farm', 'spaceport', 'barracks', 'academy', 'refinery', 'genelab');
    for (const id of prio) {
      const o = G.buildingOption(state, pl, id);
      if (o.maxed || !o.reqOk) continue;
      if (G.queuedLevel(pl, id) >= Math.ceil(pl.pop / 3) + (id === 'battery' || id === 'shield' ? 1 : 0) + (fset[id] ? 2 : 0)) continue;
      if (tryB(id)) return;
    }
    // Nichts mehr zu bauen und volle Kassen: Überschuss in die Flotte stecken
    if (hasYard && !pl.queue.length && f.credits > 200 && f.ore > 150 && (f.aiNet || 0) > 10 && military < wantMil * 1.5) { const cls = pickWarship(state, f, pl, atWar); if (cls && G.shipOption(state, pl, cls).affordable && tryS(cls)) return; }
    // Überschuss an Credits: Bauauftrag beschleunigen
    if (pl.queue.length && f.credits > 250 && G.rushCost(G.laneHead(pl, 0) || pl.queue[0]) < f.credits * 0.3) G.rush(state, pl, G.laneHead(pl, 0) ? 0 : 1);
  }

  // Höchste Werftstufe, die die erforschten Kriegsschiffe verlangen
  function wantedYard(state, f) {
    let need = 1;
    for (const c of D.SHIP_ORDER) {
      const s = D.SHIPS[c];
      if (s.civil || s.anchor || s.forge) continue;
      if (G.reqMet(f, s.req) && G.invented(f, 'ship', c)) need = Math.max(need, D.yardLevel(c));
    }
    return need;
  }

  // Kriegsschiff nach Vorlieben wählen (nur was an diesem Planeten baubar ist)
  function pickWarship(state, f, pl, atWar) {
    const strat = trait(f, 'strategy', ''), tac = trait(f, 'tactics', 'prudent');
    let best = null, bestScore = -1;
    for (const c of D.SHIP_ORDER) {
      const s = D.SHIPS[c];
      if (s.civil || s.bio || s.anchor || c === 'assault') continue;
      const o = G.shipOption(state, pl, c);
      if (!o.reqOk) continue;
      if (LIMIT[c] && countShips(state, f.id, c, true) >= LIMIT[c]) continue;
      if (c === 'gunboat' && atWar) continue;
      const cost = s.ind + s.ore * 1.5 + s.crystal * 2;
      let sc = unitValue(c) * 13 / cost * (1 + s.size * 0.12);
      sc *= ((SHIP_BIAS[strat] || {})[c] || 1) * ((SHIP_BIAS[tac] || {})[c] || 1);
      if (s.speed >= 1.8) sc *= 1.1;
      sc *= 0.75 + G.rand(state) * 0.5;
      if (!o.affordable) sc *= 0.3;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best;
  }

  function aiDiplomacy(state, f) {
    // Zweifrontenkrieg vermeiden: mit allen außer dem Hauptgegner Waffenruhe suchen
    const enemies = state.factions.filter(o => o.alive && o.id !== f.id && f.contacts.includes(o.id) && state.diplo[f.id][o.id] === 'war');
    if (enemies.length >= 2 && G.rand(state) < 0.12) {
      const focus = enemies.find(o => o.id === f.aiFocus) || enemies.slice().sort((a, b) => G.knownStrength(state, f.id, a.id) - G.knownStrength(state, f.id, b.id))[0];
      const other = enemies.filter(o => o !== focus && !G.isFeud(state, f.id, o.id) && !G.pactAgainst(state, o.id).some(k => k.members.includes(f.id))).sort((a, b) => G.knownStrength(state, f.id, b.id) - G.knownStrength(state, f.id, a.id))[0];
      if (other) G.propose(state, f.id, other.id, 'ceasefire');
    }
    for (const o of state.factions) {
      if (!o.alive || o.id === f.id || !f.contacts.includes(o.id)) continue;
      const rel = state.diplo[f.id][o.id];
      const att = state.attitude[f.id][o.id];
      const r = G.rand(state);
      if (r > 0.06) continue;
      const myS = G.strength(state, f.id), theirS = G.knownStrength(state, f.id, o.id);
      const st = trait(f, 'stance', f.personality === 'aggressive' ? 'aggressive' : 'defensive');
      const hawk = st === 'aggressive' || st === 'xenophobic';
      if (G.isFeud(state, f.id, o.id)) continue;
      // Solange der Pakt hält, keine Verhandlungen mit dem gemeinsamen Gegner
      if (G.pactAgainst(state, o.id).some(k => k.members.includes(f.id))) continue;
      if (rel === 'war' && state.supremacy && state.supremacy.leader === o.id) continue;
      if (rel === 'war' && (theirS > myS * 1.3 || att > 10 || (st === 'peaceful' && att > -20)) && !hawk) G.propose(state, f.id, o.id, 'ceasefire');
      else if (rel === 'ceasefire' && att > (st === 'peaceful' ? -15 : -5) && st !== 'xenophobic') G.propose(state, f.id, o.id, 'peace');
      else if (rel === 'peace' && att > (st === 'isolationist' ? 70 : 40) && st !== 'xenophobic') G.propose(state, f.id, o.id, 'alliance');
      // Neue Kriege nur, wenn gerade keine andere Front offen ist
      else if (rel === 'peace' && !enemies.length && att < (hawk ? -20 : -40) && myS > theirS * (hawk ? 1.2 : 1.5) && st !== 'peaceful') G.propose(state, f.id, o.id, 'war');
      else if (rel === 'ceasefire' && hawk && enemies.length <= 1 && myS > theirS * 1.8) G.propose(state, f.id, o.id, 'war');
    }
  }

  function nearest(list, p) { return list.slice().sort((a, b) => G.dist(a, p) - G.dist(b, p))[0]; }

  function manageFleets(state, f, atWar) {
    ST.Embassy?.ai(state,f);
    const myFleets = state.fleets.filter(fl => fl.owner === f.id);
    const homeSys = state.systems[(state.planets[f.home] && state.planets[f.home].owner === f.id) ? state.planets[f.home].systemId : (G.ownedSystems(state, f.id)[0] || {}).id];
    const scoutTargets = new Set();

    for (const fl of myFleets) {
      if (G.fleetShipCount(fl) === 0) continue;
      // Kolonieschiffe abtrennen und einzeln führen
      if (fl.ships.colony && G.fleetShipCount(fl) > fl.ships.colony && fl.systemId != null) G.splitFleet(state, fl, { colony: fl.ships.colony });
      if (fl.ships.scout && G.fleetShipCount(fl) > fl.ships.scout && fl.systemId != null) G.splitFleet(state, fl, { scout: fl.ships.scout });
    }

    for (const fl of state.fleets.filter(x => x.owner === f.id)) {
      if (fl.dest != null) continue;
      const here = fl.systemId != null ? state.systems[fl.systemId] : null;
      if (!here) continue;
      // Kolonisieren
      if (fl.ships.colony) {
        const local = here.planets.map(pid => state.planets[pid]).filter(p => G.canColonize(state, f.id, p))
          .sort((a, b) => G.maxPop(state, b) - G.maxPop(state, a))[0];
        if (local && (!fl.order || fl.order.planetId === local.id || fl.systemId === state.planets[fl.order.planetId].systemId)) { G.colonize(state, fl, local); continue; }
        const targets = colonyTargets(state, f);
        if (targets.length) {
          const best = targets.sort((a, b) => scorePlanet(state, b, fl) - scorePlanet(state, a, fl))[0];
          fl.order = { type: 'colonize', planetId: best.id };
          G.setDestination(state, fl, best.systemId);
        } else if (f.explored.length < state.systems.length) {
          exploreWith(state, f, fl, scoutTargets);
        }
        continue;
      }
      // Erkunden
      if (fl.ships.scout && !G.fleetArmed(fl)) { if (storyGo(state, f, fl, scoutTargets)) continue; exploreWith(state, f, fl, scoutTargets); continue; }
      // Handelsschiffe zu Partnern
      if (fl.ships.freighter && !G.fleetArmed(fl)) {
        if (G.tradeIncome(state, fl) > 0) continue;
        const partners = state.planets.filter(p => p.owner != null && p.owner !== f.id && ['peace', 'alliance'].includes(state.diplo[f.id][p.owner]) && f.explored.includes(p.systemId) && G.inRange(state, f.id, state.systems[p.systemId]));
        if (partners.length) G.setDestination(state, fl, nearest(partners.map(p => state.systems[p.systemId]), here).id);
        continue;
      }
    }

    // Militär: an Invasion vor Ort denken
    for (const sysId of new Set(state.fleets.filter(x => x.owner === f.id && x.systemId != null).map(x => x.systemId))) afterBattle(state, f, sysId);
    G.removeEmptyFleets(state);

    const military = state.fleets.filter(x => x.owner === f.id && G.fleetArmed(x));
    const transports = state.fleets.filter(x => x.owner === f.id && G.fleetTroops(x) > 0 && !G.fleetArmed(x));
    // Kunstwelten verankern
    for (const fl of state.fleets.filter(x => x.owner === f.id && x.ships.citadel && x.dest == null)) {
      if (G.anchorPossible(state, fl) && fl.systemId !== (homeSys && homeSys.id)) { G.anchor(state, fl); continue; }
      const t = G.ownedSystems(state, f.id).filter(s => s.planets.length < 4 && s.id !== (homeSys && homeSys.id))[0] || state.systems.find(s => f.explored.includes(s.id) && !s.planets.length && G.inRange(state, f.id, s));
      if (t && t.id !== fl.systemId) G.setDestination(state, fl, t.id); else if (G.anchorPossible(state, fl)) G.anchor(state, fl);
    }
    // Seuchenschiffe einsetzen
    for (const fl of state.fleets.filter(x => x.owner === f.id && x.ships.sporeship && x.systemId != null)) {
      const tgt = state.systems[fl.systemId].planets.map(pid => state.planets[pid]).find(pl => G.plaguePossible(state, fl, pl) && pl.pop >= 3);
      if (tgt) G.plague(state, fl, tgt);
    }
    // Bedrohte eigene Systeme verteidigen
    // Verbände im selben System zusammenlegen (keine Kleinstflotten)
    for (const sid of new Set(military.filter(x => x.dest == null && x.systemId != null).map(x => x.systemId))) G.mergeFleets(state, f.id, sid, x => G.fleetArmed(x) && !(x.order && x.order.type === 'attack'));
    // Bedrohung je System: sichtbare feindliche Kriegsflotten in der Nähe
    const myMil = () => state.fleets.filter(x => x.owner === f.id && G.fleetArmed(x));
    const threats = [];
    for (const s of G.ownedSystems(state, f.id)) {
      const tp = state.fleets.filter(fl => G.hostile(state, f.id, fl.owner) && G.fleetArmed(fl) && G.dist(fl, s) < 120 && G.isVisible(state, f.id, fl)).reduce((a, fl) => a + G.fleetPower(state, fl), 0);
      if (tp > 0) threats.push({ s, tp, val: state.planets.filter(p => p.systemId === s.id && p.owner === f.id).reduce((a, p) => a + p.pop + (p.home ? 30 : 0), 0) });
    }
    threats.sort((a, b) => b.val - a.val);
    // Nur so viel zur Verteidigung schicken, wie nötig ist; der Rest bleibt verfügbar
    const threatened = [];
    for (const th of threats) {
      let have = myMil().filter(x => (x.systemId === th.s.id && x.dest == null) || x.dest === th.s.id).reduce((a, x) => a + G.fleetPower(state, x), 0);
      have += state.planets.filter(p => p.systemId === th.s.id && p.owner === f.id).reduce((a, p) => a + G.maxDef(state, p) * 0.5 + G.planetAtk(state, p) * 2, 0);
      if (have >= th.tp * 1.3) continue;
      const free = myMil().filter(x => x.dest == null && !(x.order && x.order.type === 'attack') && x.systemId !== th.s.id && !threatened.some(t => t.id === x.systemId))
        .sort((a, b) => G.dist(a, th.s) - G.dist(b, th.s));
      for (const fl of free) { if (have >= th.tp * 1.3) break; G.setDestination(state, fl, th.s.id); fl.order = { type: 'defend', sysId: th.s.id }; have += G.fleetPower(state, fl); }
      threatened.push(th.s);
    }
    // Verteidiger ohne Bedrohung werden wieder frei
    for (const fl of myMil()) if (fl.order && fl.order.type === 'defend' && fl.dest == null && !threats.some(t => t.s.id === fl.order.sysId)) fl.order = null;

    // Angriffsflotten: Ziel erobert, verloren oder zu stark → zurück
    for (const fl of state.fleets.filter(x => x.owner === f.id && x.order && x.order.type === 'attack' && x.dest == null)) {
      const pl = state.planets[fl.order.planetId];
      const est = estimateDefense(state, f, pl);
      const weak = G.fleetPower(state, fl) < est * 0.5;
      if (pl.owner === f.id || !G.hostile(state, f.id, pl.owner) || weak || (!G.fleetTroops(fl) && pl.def <= 0)) {
        if (!weak && pl.def <= 0 && !G.fleetTroops(fl) && G.hostile(state, f.id, pl.owner) && ['aggressive', 'xenophobic'].includes(trait(f, 'stance', f.personality))) G.bombard(state, fl, pl);
        fl.order = null;
      }
    }

    // Wartung: stark abgenutzte, freie Kampfflotten fliegen zum nächsten eigenen System mit Werft (gleiche Regeln wie beim Spieler)
    for (const fl of myMil()) {
      if (fl.dest != null || fl.order || G.fleetWear(fl) < 70 || G.maintenanceAt(state, fl) === 2) continue;
      const yards = G.ownedSystems(state, f.id).filter(sy => sy.planets.some(id => state.planets[id].owner === f.id && G.ebl(state.planets[id], 'shipyard') > 0));
      if (yards.length) G.setDestination(state, fl, nearest(yards, fl).id);
    }

    // Der Wächter der Ithraner: nur mit klarer Übermacht angreifen
    for (const fl of myMil()) if (fl.order && fl.order.type === 'guardian' && fl.dest == null) fl.order = null;
    const mo = ST.Story && ST.Story.openMission(state);
    if (mo && mo.id === 'guardian' && G.inRange(state, f.id, state.systems[mo.sysId]) && !myMil().some(x => x.order && x.order.type === 'guardian')) {
      const k = { cautious: 1.6, prudent: 1.3, reckless: 1.05, manic: 0.9 }[trait(f, 'tactics', 'prudent')] || 1.3;
      const best = myMil().filter(x => x.dest == null && !x.order && x.systemId != null).sort((a, b) => G.fleetPower(state, b) - G.fleetPower(state, a))[0];
      if (best && G.fleetPower(state, best) >= mo.hp * k && !threats.length) { best.order = { type: 'guardian', sysId: mo.sysId }; G.setDestination(state, best, mo.sysId); }
    }

    // Wächter an geöffneten Siegeln: mit guter Siegchance angreifen (stehen bleiben heißt kämpfen), sonst Abstand halten
    if (ST.Story && ST.Story.sealGuards) {
      const guards = ST.Story.sealGuards(state).filter(p => f.explored.includes(p.systemId));
      for (const fl of myMil()) if (fl.order && fl.order.type === 'sealguard' && !guards.some(p => p.systemId === fl.order.sysId)) fl.order = null;
      for (const pl of guards) {
        const here = state.fleets.filter(x => x.owner === f.id && x.systemId === pl.systemId && x.dest == null && !(x.order && x.order.type === 'sealguard'));
        const odds = (here.length || myMil().some(x => x.order && x.order.type === 'sealguard' && x.order.sysId === pl.systemId)) ? null : 0;
        const need = { cautious: 0.75, prudent: 0.6, reckless: 0.45, manic: 0.35 }[trait(f, 'tactics', 'prudent')] || 0.6;
        if (here.length && ST.Story.sealOdds(state, f.id, pl) < need) {
          const away = G.ownedSystems(state, f.id).filter(sy => sy.id !== pl.systemId && !ST.Story.sealGuardAt(state, sy.id));
          for (const x of here) { if (away.length) G.setDestination(state, x, nearest(away, x).id); x.order = null; }
        } else if (odds === 0 && !threats.length && G.inRange(state, f.id, state.systems[pl.systemId])) {
          const k = { cautious: 1.6, prudent: 1.3, reckless: 1.05, manic: 0.9 }[trait(f, 'tactics', 'prudent')] || 1.3;
          const best = myMil().filter(x => x.dest == null && !x.order && x.systemId != null).sort((a, b) => G.fleetPower(state, b) - G.fleetPower(state, a))[0];
          if (best && G.fleetPower(state, best) >= pl.ruin.guard.hp * k) { best.order = { type: 'sealguard', sysId: pl.systemId }; G.setDestination(state, best, pl.systemId); }
        }
      }
    }

    // Auftrag der Chronik „Wache halten“: eine freie Kampfflotte bezieht Posten
    const vg = ST.Ithran && state.ithran && state.ithran.tasks.vigil;
    if (vg && vg.done == null && vg.sysId != null && !threats.length && G.inRange(state, f.id, state.systems[vg.sysId]) && !myMil().some(x => x.order && x.order.type === 'vigil')) {
      const fl = myMil().filter(x => x.dest == null && !x.order && x.systemId != null && G.fleetArmed(x)).sort((a, b) => G.fleetPower(state, a) - G.fleetPower(state, b))[0];
      if (fl && G.rand(state) < 0.5) { fl.order = { type: 'vigil', sysId: vg.sysId }; G.setDestination(state, fl, vg.sysId); }
    }
    for (const fl of myMil()) if (fl.order && fl.order.type === 'vigil' && (!vg || vg.done != null)) fl.order = null;
    // Hauptflotte sammeln
    if (!homeSys) return;
    const idle = myMil().filter(fl => fl.dest == null && !fl.order);
    for (const fl of idle) if (fl.systemId != null && fl.systemId !== homeSys.id) G.setDestination(state, fl, homeSys.id);
    const main = G.mergeFleets(state, f.id, homeSys.id, x => !x.ships.colony && !x.ships.scout && !x.ships.freighter && !x.order);
    f.aiTroopNeed = 0;
    if (!main || !G.fleetArmed(main) || !atWar) return;
    // Transporter in die Hauptflotte holen
    for (const t of transports) if (t.systemId != null && t.systemId !== homeSys.id && t.dest == null) G.setDestination(state, t, homeSys.id);
    const mainNow = state.fleets.find(x => x.owner === f.id && x.systemId === homeSys.id && G.fleetArmed(x) && !x.order);
    if (!mainNow) return;
    const power = G.fleetPower(state, mainNow);
    const tacK = { cautious: 1.9, prudent: 1.55, reckless: 1.4, manic: 1.3 }[trait(f, 'tactics', f.personality === 'aggressive' ? 'reckless' : 'prudent')];
    // Angriffsziel suchen – nur mit dem, was das Volk sehen kann (keine verborgenen Flotten)
    const challenger = state.supremacy && state.supremacy.leader !== f.id ? state.supremacy.leader : null;
    let best = null, bestScore = -Infinity, bestNeed = 0;
    for (const pl of state.planets) {
      if (!G.hostile(state, f.id, pl.owner) || !f.explored.includes(pl.systemId)) continue;
      if (challenger != null && !G.planetVisible(state, f.id, pl)) continue;
      const sys = state.systems[pl.systemId];
      if (!G.inRange(state, f.id, sys)) continue;
      const defense = estimateDefense(state, f, pl);
      const need = defense * tacK / DIFF[state.settings.difficulty];
      if (power < need + 15) continue;
      // Wert: Bevölkerung, Platz, reiche Welt, Heimatwelt; Kosten: Weg und Gegenwehr
      const value = pl.pop * 3 + G.maxPop(state, pl) + (pl.rich > 0 ? 15 : 0) + (pl.home ? 20 : 0) + (pl.wonder ? 25 : 0);
      const sc = value - G.dist(sys, homeSys) / 25 - defense / 15 + (f.aiFocus === pl.owner ? 20 : 0) + (f.aiLeader === pl.owner ? 25 : 0);
      // Unter den erreichbaren Zielen zuerst die Serie brechen, ohne andere Paktziele aufzugeben.
      if (challenger != null && f.aiLeader === challenger && best && (pl.owner === challenger) !== (best.owner === challenger)) {
        if (best.owner === challenger) continue;
        bestScore = -Infinity;
      }
      if (sc > bestScore) { bestScore = sc; best = pl; bestNeed = G.planetTroops(state, pl) * 1.25 + 1; }
    }
    if (!best) return;
    f.aiFocus = f.aiLeader != null ? f.aiLeader : best.owner;
    f.aiTroopNeed = bestNeed;
    // Erst los, wenn genug Truppen an Bord sind (oder die Welt ohne Bevölkerung nur geräumt werden muss)
    const ready = G.invadeStrength(state, mainNow) >= bestNeed;
    const waited = (f.aiWait = (f.aiWait || 0) + 1);
    if (ready || waited > 8) {
      f.aiWait = 0;
      mainNow.order = { type: 'attack', planetId: best.id };
      G.setDestination(state, mainNow, best.systemId);
    }
  }
  // Landen, wenn die Siegchance im Bodenkampf gut ist (gleiche Regel wie für den Spieler, gleiche Anzeige)
  function afterBattle(state, f, sysId) {
    if (!f || f.isHuman || !f.alive) return;
    for (const pid of state.systems[sysId].planets) {
      const pl = state.planets[pid];
      for (const fl of state.fleets.filter(x => x.owner === f.id && x.systemId === sysId)) {
        if (!G.invasionPossible(state, fl, pl)) continue;
        if (G.groundChance(state, pl, f.id, G.invadeStrength(state, fl)) >= 0.6) G.invade(state, fl, pl);
      }
    }
  }
  // Geschätzte Gegenwehr eines Planeten: Abwehr, Raketen und sichtbare Flotten im System
  function estimateDefense(state, f, pl) {
    const fleets = state.fleets.filter(fl => fl.systemId === pl.systemId && G.hostile(state, f.id, fl.owner) && G.isVisible(state, f.id, fl)).reduce((s, fl) => s + G.fleetPower(state, fl), 0);
    return (G.maxDef(state, pl) + G.planetShield(state, pl)) * 0.5 + G.planetAtk(state, pl) * 2 + (pl.missiles || 0) * D.MISSILE.atk * 2 + fleets;
  }

  function scorePlanet(state, pl, fl) {
    return G.maxPop(state, pl) * 2 + (D.PLANET_TYPES[pl.type].ore + D.PLANET_TYPES[pl.type].crystal) * 2 - G.dist(state.systems[pl.systemId], fl) / 50;
  }

  // Spuren der Ithraner: Späher fliegen offene Missionsziele und bekannte Fundstellen an
  function storyGo(state, f, fl, taken) {
    if (!ST.Story) return false;
    const list = ST.Story.targets(state, f.id).filter(t => !t.armed && !taken.has('s' + t.sysId) && t.sysId !== fl.systemId && G.inRange(state, f.id, state.systems[t.sysId]));
    if (!list.length) return false;
    const t = list.sort((a, b) => G.dist(state.systems[a.sysId], fl) - G.dist(state.systems[b.sysId], fl))[0];
    taken.add('s' + t.sysId);
    G.setDestination(state, fl, t.sysId);
    return true;
  }
  function exploreWith(state, f, fl, taken) {
    const known = new Set(f.explored);
    const options = state.systems.filter(s => !known.has(s.id) && !taken.has(s.id) && G.inRange(state, f.id, s) && (!ST.Home || ST.Home.inSky(state, f.id, s.id)));
    if (!options.length) return;
    const t = nearest(options, fl);
    taken.add(t.id);
    G.setDestination(state, fl, t.id);
  }

  // Schwerpunkt im Labor: dieselben Regeln wie für den Spieler, Wahl nach Strategie (Krieg: Schiffe zuerst)
  const INV_PREF = {
    militarist: { ship: 3, tech: 2, building: 1.5, project: 1 },
    technologist: { tech: 3, building: 2, ship: 1.5, project: 1.5 },
    industrialist: { building: 3, project: 2, tech: 1.5, ship: 1.2 },
    ecologist: { project: 3, building: 2, tech: 1.5, ship: 1 },
    expansionist: { project: 2.6, ship: 2, building: 1.8, tech: 1.2 },
  };
  // Laborreihe nach Strategie ordnen (laufende mit Fortschritt bleiben vorn, damit nichts dauernd pausiert),
  // Schwerpunkt auf die wichtigste laufende Erfindung
  function chooseInventionFocus(state, f) {
    const q = G.labQueue(state, f);
    if (!q.length) { f.invFocus = null; return; }
    const war = state.factions.some(o => o.alive && o.id !== f.id && f.contacts.includes(o.id) && state.diplo[f.id][o.id] === 'war');
    const pref = INV_PREF[trait(f, 'strategy', '')] || INV_PREF.industrialist;
    const sc = x => (pref[x.kind] || 1) * (war && x.kind === 'ship' ? 1.8 : 1) / (1 + G.invTier(x.kind, x.id) * 0.25) + ((f.invProg && f.invProg[x.key]) || 0) * 3;
    const order = q.slice().sort((a, b) => sc(b) - sc(a));
    f.invOrder = order.map(x => x.key);
    // Der Schwerpunkt kostet 25 % Forschung: nur wenn es sich lohnt, also im Patent-Wettlauf mit einem bekannten Volk
    // oder bei Schiffen im Krieg. Ein laufender Schwerpunkt bleibt, solange der Grund besteht.
    const worth = x => x && !(G.patentHolder(state, x.key) != null) && (G.rivalsOn(state, f.id, x.key).some(r => !r.done) || (war && x.kind === 'ship'));
    const cur = f.invFocus && q.find(x => x.key === f.invFocus);
    if (cur && worth(cur)) return;
    f.invFocus = worth(order[0]) ? order[0].key : null;
  }
  ST.AI = { takeTurn, chooseInventionFocus, afterBattle };
})();
