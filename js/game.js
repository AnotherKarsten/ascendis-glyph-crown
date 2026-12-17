// Ascendis: Glyph Crown – Spiellogik ohne Darstellung: Galaxie, Wirtschaft, Forschung, Flotten, Diplomatie
(function () {
  const D = ST.DATA;

  // ---------- Zufall (im Spielstand gespeichert, damit Laden reproduzierbar bleibt) ----------
  function rand(state) {
    let t = (state.rng = (state.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const randInt = (s, a, b) => a + Math.floor(rand(s) * (b - a + 1));
  const pick = (s, arr) => arr[Math.floor(rand(s) * arr.length)];
  function weighted(s, pairs) {
    const total = pairs.reduce((a, p) => a + p[1], 0);
    let r = rand(s) * total;
    for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; }
    return pairs[pairs.length - 1][0];
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

  function makeName(state, used) {
    for (let i = 0; i < 200; i++) {
      let n = pick(state, D.SYLLABLES_A) + pick(state, D.SYLLABLES_B) + (rand(state) < 0.7 ? pick(state, D.SYLLABLES_C) : '');
      n = n.charAt(0).toUpperCase() + n.slice(1);
      if (!used.has(n) && n.length >= 4) { used.add(n); return n; }
    }
    return 'System ' + used.size;
  }

  // ---------- Neues Spiel ----------
  function newGame(opts) {
    const size = D.MAP_SIZES[opts.size] || D.MAP_SIZES.medium;
    const state = {
      version: 1,
      rng: (opts.seed >>> 0) || ((Date.now() * 2654435761) >>> 0),
      turn: 1,
      settings: {
        size: opts.size, aiCount: opts.aiCount, difficulty: opts.difficulty || 'normal',
        turnLimit: opts.turnLimit || 350, autoCombat: false, goal: opts.goal || 'conquest', hidden: !!opts.hidden,
      },
      width: size.w, height: size.h,
      systems: [], planets: [], fleets: [], factions: [],
      diplo: {}, attitude: {}, proposals: [],
      messages: [], reports: [], history: [],
      nextId: 1, over: null,
      progress: { done: [], rankSeen: 0 }, patents: {}, stats: { battlesWon: 0, conquered: 0, battleshipsBuilt: 0 },
    };

    if (state.settings.goal === 'conquest' && opts.supremacy) state.settings.supremacy = true;

    // Systeme verteilen (Mindestabstand)
    const used = new Set();
    const margin = 60;
    let tries = 0;
    while (state.systems.length < size.systems && tries < 20000) {
      tries++;
      const p = { x: margin + rand(state) * (size.w - 2 * margin), y: margin + rand(state) * (size.h - 2 * margin) };
      if (state.systems.some(s => dist(s, p) < 105)) continue;
      const star = rand(state) < D.NEUTRON_SHARE ? 'neutron' : weighted(state, D.STAR_TYPES.filter(st => st.w > 0).map(st => [st.id, st.w]));
      state.systems.push({ id: state.systems.length, name: makeName(state, used), x: p.x, y: p.y, star, planets: [] });
    }
    // Faire Karte: alle Systeme mit Startreichweite verbunden, jeder Start mit genug Nachbarn
    const homes = pickHomes(state, size, 1 + opts.aiCount);
    // mindestens zwei Neutronensterne, damit Superschiffe erreichbar sind
    while (state.systems.filter(s => s.star === 'neutron').length < Math.max(2, Math.round(size.systems * 0.05))) { const sy = state.systems[randInt(state, 0, state.systems.length - 1)]; if (!homes.includes(sy)) sy.star = 'neutron'; }
    for (const sys of state.systems) {
      const n = weighted(state, [[1, 2], [2, 4], [3, 3], [4, 1]]);
      for (let i = 0; i < n; i++) {
        const type = sys.star === 'neutron' ? weighted(state, [['lava', 2], ['asteroid', 3], ['ice', 2]]) : weighted(state, D.PLANET_TYPE_WEIGHTS);
        const pl = addPlanet(state, sys, type, randInt(state, 1, 5));
        // reiche und arme Welten
        const r = rand(state); pl.rich = r < 0.12 ? 1 : r < 0.27 ? -1 : 0;
      }
    }

    // Völker
    const count = 1 + opts.aiCount;
    const human = {
      id: 0, name: opts.playerName || 'Terranische Union', color: opts.playerColor || '#4da3ff',
      isHuman: true, personality: 'human', species: 'human',
    };
    // Eigene Strategie des Spielers: gibt dieselbe Stärke wie bei den KI-Völkern
    if (opts.strategy && D.PERKS[opts.strategy]) human.traits = { strategy: opts.strategy };
    const factions = [human];
    // Gegner jedes Spiel neu auslosen: andere Mischung aus Persönlichkeiten
    const aiPool = D.FACTIONS.filter(f => f.color !== human.color);
    if (opts.shuffleRivals !== false) for (let i = aiPool.length - 1; i > 0; i--) { const j = Math.floor(rand(state) * (i + 1)); [aiPool[i], aiPool[j]] = [aiPool[j], aiPool[i]]; }
    for (let i = 0; i < opts.aiCount; i++) {
      const f = aiPool[i % aiPool.length];
      factions.push({ id: i + 1, name: f.name, color: f.color, isHuman: false, personality: f.personality, species: f.species, traits: Object.assign({}, f.traits) });
      // Wahlweise beim Spielstart ausgewürfelt, danach fest
      if (opts.randomTraits) factions[i + 1].traits = { strategy: pick(state, D.TRAITS.strategy), tactics: pick(state, D.TRAITS.tactics), stance: pick(state, D.TRAITS.stance) };
    }
    for (const f of factions) {
      Object.assign(f, {
        alive: true, credits: 100, ore: 50, crystal: 20, taxRate: 0.2,
        research: { current: 'planetary', progress: 0, levels: Object.fromEntries(D.TECH_BRANCHES.map(b => [b, 0])) }, inv: {}, invProg: {}, invFocus: null, invOrder: [],
        explored: [], contacts: [], fleetCounter: 0,
      });
      state.factions.push(f);
    }
    for (const a of factions) {
      state.diplo[a.id] = {}; state.attitude[a.id] = {};
      for (const b of factions) if (a.id !== b.id) { state.diplo[a.id][b.id] = 'war'; state.attitude[a.id][b.id] = 0; }
    }

    factions.forEach((f, i) => {
      const sys = homes[i];
      // Heimatplanet erzeugen
      const pl = addPlanet(state, sys, 'terran', 4);
      pl.name = sys.name + ' Prime';
      Object.assign(pl, { owner: f.id, pop: 8, morale: 80, rich: 0, missiles: 8, tier: 2 });
      pl.buildings.shipyard = 1; pl.buildings.factory = 1; pl.buildings.lab = 1; pl.buildings.battery = 1;
      pl.def = maxDef(state, pl);
      pl.home = true;
      f.home = pl.id;
      // Einen zweiten, gut besiedelbaren Planeten in der Nähe sicherstellen
      const near = state.systems.filter(s => s !== sys && !homes.includes(s)).sort((a, b) => dist(a, sys) - dist(b, sys))[0];
      if (near && !near.planets.some(pid => ['terran', 'ocean'].includes(state.planets[pid].type))) addPlanet(state, near, 'ocean', 3);
      createFleet(state, f.id, sys.id, { scout: 1 });
      createFleet(state, f.id, sys.id, { fighter: 2 });
    });
    for (const f of factions) f.visited = [state.planets[f.home].systemId];
    placeRuins(state, homes);
    if (ST.Story) ST.Story.init(state);
    if (ST.Ithran) ST.Ithran.init(state);
    if (ST.Home) ST.Home.init(state);
    // Versteckte Planeten: ein Teil der Welten zeigt sich erst Spähern oder guter Sensorik
    if (state.settings.hidden) for (const pl of state.planets) if (pl.owner == null && !homes.includes(state.systems[pl.systemId]) && rand(state) < 0.3) pl.hidden = true;
    // Startvorteil je nach Schwierigkeit
    const startBonus = { easy: 1.5, normal: 1, hard: 0.85, brutal: 0.7 }[state.settings.difficulty] || 1;
    human.credits = Math.round((human.credits || 0) * startBonus);
    for (const f of factions) updateExploration(state, f, true);
    checkFocus(state, true);
    recordHistory(state);
    return state;
  }

  // ---------- Karte: Verbindung und faire Startpositionen ----------
  // Sicherheitsabstand unter der Startreichweite (230 Lj), damit jedes Ziel sicher anfliegbar ist
  const LINK = 205, MIN_GAP = 105, NEAR_MIN = 3, NEAR_MAX = 5;
  function freeSpot(state, size, p) {
    const m = 60;
    return p.x >= m && p.y >= m && p.x <= size.w - m && p.y <= size.h - m && !state.systems.some(s => dist(s, p) < MIN_GAP);
  }
  function addSystem(state, p) {
    const used = new Set(state.systems.map(s => s.name));
    const star = weighted(state, D.STAR_TYPES.filter(st => st.w > 0).map(st => [st.id, st.w]));
    const sys = { id: state.systems.length, name: makeName(state, used), x: p.x, y: p.y, star, planets: [] };
    state.systems.push(sys);
    return sys;
  }
  // Ein neues System um 'from' herum (Abstand 120..LINK), möglichst in Richtung 'toward'
  function spawnNear(state, size, from, toward) {
    const base = toward ? Math.atan2(toward.y - from.y, toward.x - from.x) : rand(state) * Math.PI * 2;
    for (let i = 0; i < 80; i++) {
      const ang = base + (rand(state) - 0.5) * (toward ? 0.4 + i * 0.05 : Math.PI * 2);
      const r = 120 + rand(state) * (LINK - 125);
      const p = { x: from.x + Math.cos(ang) * r, y: from.y + Math.sin(ang) * r };
      if (freeSpot(state, size, p)) return addSystem(state, p);
    }
    return null;
  }
  const nearCount = (state, sys) => state.systems.filter(s => s !== sys && dist(s, sys) <= LINK).length;
  // Alle Systeme zu einem Netz verbinden, das mit Startreichweite durchflogen werden kann
  function connectGalaxy(state, size) {
    for (let guard = 0; guard < 60; guard++) {
      const comp = new Set([0]), q = [0];
      while (q.length) { const i = q.pop(); for (const o of state.systems) if (!comp.has(o.id) && dist(o, state.systems[i]) <= LINK) { comp.add(o.id); q.push(o.id); } }
      if (comp.size === state.systems.length) return;
      let best = null;
      for (const a of state.systems) if (comp.has(a.id)) for (const b of state.systems) if (!comp.has(b.id)) { const d = dist(a, b); if (!best || d < best.d) best = { a, b, d }; }
      // Brücke vom verbundenen Teil in Richtung der Lücke (falls blockiert, von der anderen Seite)
      if (!spawnNear(state, size, best.a, best.b) && !spawnNear(state, size, best.b, best.a)) {
        // keine Brücke möglich: isoliertes System an den Rand des Netzes verschieben
        const ang = Math.atan2(best.b.y - best.a.y, best.b.x - best.a.x);
        best.b.x = best.a.x + Math.cos(ang) * (LINK - 10); best.b.y = best.a.y + Math.sin(ang) * (LINK - 10);
      }
    }
  }
  // Heimatsysteme: weit auseinander, aber jedes mit 3–5 erreichbaren Nachbarn
  function pickHomes(state, size, count) {
    connectGalaxy(state, size);
    const homes = [];
    for (const [lo, hi] of [[NEAR_MIN, NEAR_MAX], [NEAR_MIN - 1, NEAR_MAX + 1], [0, 99]]) {
      const cand = state.systems.filter(s => { const n = nearCount(state, s); return n >= lo && n <= hi; });
      if (cand.length < count) continue;
      homes.push(cand.splice(randInt(state, 0, cand.length - 1), 1)[0]);
      while (homes.length < count) {
        let best = null, bestD = -1;
        for (const s of cand) { const d = Math.min(...homes.map(h => dist(h, s))); if (d > bestD) { bestD = d; best = s; } }
        homes.push(best); cand.splice(cand.indexOf(best), 1);
      }
      break;
    }
    // Wer zu wenige Nachbarn hat, bekommt zusätzliche Systeme in Reichweite
    for (const h of homes) {
      for (let i = 0; i < 8 && nearCount(state, h) < NEAR_MIN; i++) {
        const far = homes.filter(o => o !== h).sort((a, b) => dist(a, h) - dist(b, h));
        // bevorzugt weg vom nächsten Rivalen, damit niemand dadurch Vorteile beim Gegner schafft
        const away = far[0] ? { x: 2 * h.x - far[0].x, y: 2 * h.y - far[0].y } : null;
        if (!spawnNear(state, size, h, i % 2 === 0 ? away : null)) spawnNear(state, size, h, null);
      }
    }
    return homes;
  }

  function addPlanet(state, sys, type, size) {
    const pl = {
      id: state.planets.length, systemId: sys.id, name: sys.name + ' ' + ROMAN[sys.planets.length] || '',
      type, size, owner: null, pop: 0, morale: 70,
      alloc: { farm: 0.3, mine: 0.25, industry: 0.3, research: 0.15 },
      buildings: {}, queue: [], def: 0, missiles: 0, rich: 0, seed: Math.floor(rand(state) * 1e6),
    };
    state.planets.push(pl); sys.planets.push(pl.id);
    return pl;
  }

  // ---------- Hilfsfunktionen ----------
  const faction = (state, id) => state.factions[id];
  const lvl = (f, b) => f.research.levels[b] || 0;
  const bl = (pl, b) => pl.buildings[b] || 0;
  // Wirksame Stufe: ein beschädigtes Gebäude arbeitet eine Stufe schwächer, bis es repariert ist
  const ebl = (pl, b) => { const l = pl.buildings[b] || 0; return pl.dmg && pl.dmg[b] > 0 && l > 0 ? l - 1 : l; };

  // Weltwunder: aktiv, solange der Planet mit dem Wunder dem Volk gehört
  function wonderFx(state, fid, effect) {
    if (!state.wonders) return 0;
    for (const [type, w] of Object.entries(D.WONDERS)) {
      if (w.effect !== effect) continue;
      const pid = state.wonders[w.id];
      if (pid != null && state.planets[pid].owner === fid) return D.WONDER_FX[effect];
    }
    return 0;
  }
  function wonderOption(state, pl) {
    const w = D.WONDERS[pl.type];
    if (!w || pl.owner == null) return null;
    const f = faction(state, pl.owner);
    const builtAt = state.wonders && state.wonders[w.id] != null ? state.wonders[w.id] : null;
    const queuedAt = state.planets.find(p => p.queue.some(q => q.kind === 'wonder' && q.id === w.id));
    return { id: w.id, def: w, cost: w.cost, builtAt, queuedAt: queuedAt ? queuedAt.id : null, reqOk: reqMet(f, w.req), req: w.req, affordable: canAfford(f, w.cost),
      possible: builtAt == null && !queuedAt && reqMet(f, w.req) };
  }
  // ---------- Ruinen der Ithraner (Artefakte einer alten Zivilisation) ----------
  const RUIN_REWARDS = ['weapons', 'ship', 'drive', 'defense', 'cache', 'planetary', 'ship', 'weapons', 'cache'];
  const LORE_CHAPTERS = 6;
  function placeRuins(state, homes) {
    const cand = state.planets.filter(p => p.owner == null && !homes.some(h => h.id === p.systemId) && p.type !== 'gas');
    const n = Math.max(4, Math.min(9, Math.round(state.systems.length * 0.17)));
    const rewards = RUIN_REWARDS.slice();
    for (let i = rewards.length - 1; i > 0; i--) { const j = Math.floor(rand(state) * (i + 1)); [rewards[i], rewards[j]] = [rewards[j], rewards[i]]; }
    for (let i = 0; i < n && cand.length; i++) {
      const pl = cand.splice(Math.floor(rand(state) * cand.length), 1)[0];
      pl.ruin = { reward: rewards[i % rewards.length], stage: 0 };
    }
  }
  // Ein erwachter Siegelwächter sperrt die Werft seiner Welt. Hat das Volk keine andere Werft, bleibt sie offen,
  // damit es nie ohne Möglichkeit dasteht, Schiffe gegen ihn zu bauen (neue Schiffe stehen dann aber im System des Wächters)
  function yardGuarded(state, pl) {
    if (!pl.ruin || !pl.ruin.guard) return false;
    return state.planets.some(p => p !== pl && p.owner === pl.owner && bl(p, 'shipyard') > 0 && !(p.ruin && p.ruin.guard));
  }
  function digCost(pl) { return { ind: 50 + 45 * pl.ruin.stage, ore: 10 + 10 * pl.ruin.stage, crystal: 5 * pl.ruin.stage }; }
  function digOption(state, pl) {
    if (!pl.ruin || pl.owner == null || pl.ruin.stage >= 3) return null;
    const f = faction(state, pl.owner), cost = digCost(pl);
    const queued = pl.queue.some(q => q.kind === 'dig');
    return { cost, queued, affordable: canAfford(f, cost), possible: !queued };
  }
  // Abschluss einer Grabungsstufe: Stufe 1 und 2 liefern Bruchstücke der Chronik, Stufe 3 birgt das Artefakt
  function completeDig(state, f, pl) {
    const r = pl.ruin; r.stage++;
    const extra = { planetId: pl.id, ruin: true };
    if (r.stage === 3) {
      // Die dritte Stufe öffnet ein Siegel: Ein Wächter erwacht und gibt das Artefakt erst nach seinem Sieg frei
      if (ST.Story && state.story) ST.Story.wakeSealGuard(state, f, pl);
      else ruinArtifact(state, f, pl);
    } else if (ST.Story) ST.Story.onDig(state, f, pl);
    else message(state, f.id, 'msgDig1', { planet: pl.name, reward: r.reward }, extra);
  }

  // Das Artefakt einer Ruine geht an den, der es birgt (bei einem Siegel: wer den Wächter bezwingt)
  function ruinArtifact(state, f, pl, key) {
    const r = pl.ruin; let detail = '';
    if (['weapons', 'drive', 'defense', 'planetary'].includes(r.reward)) {
      f.research.levels[r.reward] = Math.min(D.TECH_MAX, lvl(f, r.reward) + 1); detail = r.reward;
    } else if (r.reward === 'ship') {
      addShipsToSystem(state, f.id, pl.systemId, 'battleship', 1); addShipsToSystem(state, f.id, pl.systemId, 'cruiser', 1);
    } else { f.ore += 200; f.crystal += 150; }
    r.by = f.id;
    message(state, f.id, key || 'msgDig3', { planet: pl.name, reward: r.reward, branch: detail || undefined }, { planetId: pl.id, ruin: true });
  }
  // Empfohlene Arbeitsverteilung: ausgewogen, aber genug Nahrung für die Bevölkerung
  // Der Regler und seine Vorschau verteilen die übrigen Arbeitskräfte identisch.
  function setAlloc(alloc, key, v) {
    v = Math.max(0, Math.min(1, v));
    const others = Object.keys(alloc).filter(k => k !== key);
    const rest = others.reduce((s, k) => s + alloc[k], 0);
    alloc[key] = v;
    for (const k of others) alloc[k] = rest > 0 ? alloc[k] / rest * (1 - v) : (1 - v) / others.length;
  }

  function defaultAlloc(state, pl) {
    const a = { farm: 0.3, mine: 0.25, industry: 0.3, research: 0.15 };
    for (let i = 0; i < 12; i++) {
      const y = planetYield(state, pl, a);
      if (!y || y.food >= y.foodNeed * 1.05 || a.farm >= 0.85) break;
      a.farm += 0.05; const take = 0.05 / 3; a.mine -= take; a.industry -= take; a.research -= take;
    }
    for (const k in a) a[k] = Math.max(0, Math.round(a[k] * 100) / 100);
    return a;
  }
  // ---------- Erfindungen ----------
  // Jedes Bauwerk, Schiff und Projekt mit Voraussetzungen muss nach Erreichen der Stufen erst entdeckt werden.
  function inventionList() {
    const out = [];
    for (const [id, b] of Object.entries(D.BUILDINGS)) if (b.req) out.push({ kind: 'building', id, req: b.req });
    for (const [id, sh] of Object.entries(D.SHIPS)) if (sh.req) out.push({ kind: 'ship', id, req: sh.req });
    for (const [id, pr] of Object.entries(D.PROJECTS)) if (pr.req) out.push({ kind: 'project', id, req: pr.req });
    for (const [id, t] of Object.entries(D.TECHS)) out.push({ kind: 'tech', id, req: t.req });
    return out;
  }
  const invKey = (kind, id) => kind + ':' + id;
  function invented(f, kind, id) {
    const def = kind === 'ship' ? D.SHIPS[id] : kind === 'building' ? D.BUILDINGS[id] : kind === 'tech' ? D.TECHS[id] : D.PROJECTS[id];
    if (!def || !def.req) return true;
    return !!(f.inv && f.inv[invKey(kind, id)]);
  }
  // Die letzte Stufe kann noch Erfindungen freischalten. labQueue würde beim Prüfen die Reihenfolge ändern.
  function researchFinished(f) {
    return D.TECH_BRANCHES.every(b => lvl(f, b) >= D.TECH_MAX) &&
      inventionList().every(it => !reqMet(f, it.req) || invented(f, it.kind, it.id));
  }
  // Versorgung und Spezialisierung erhalten. Ohne bisherige Gewichtung hilft Industrie auf jeder Welt.
  function afterResearch(a) {
    const total = a.mine + a.industry;
    const toMine = total > 0 ? a.research * (a.mine / total) : 0;
    return { ...a, mine: a.mine + toMine, industry: a.industry + (a.research - toMine), research: 0 };
  }
  // Eine Welt kann erst nach dem KI-Zug hinzukommen. Dann vor ihrem ersten Ertrag umstellen.
  function assignNewWorld(f, pl) {
    if (!f.isHuman && pl.alloc.research > 0 && researchFinished(f)) pl.alloc = afterResearch(pl.alloc);
  }
  function workforcePlan(state, f) {
    if (!researchFinished(f)) return [];
    return state.planets.filter(p => p.owner === f.id && p.alloc.research > 0)
      .map(pl => ({ pl, alloc: afterResearch(pl.alloc) }));
  }
  // Erfindungen im Labor: Fortschritt 0..1, jede Runde ein fester Schritt (sichtbar und planbar).
  // Laborzeit nach Größe: klein 4, mittel 6, groß 9 Runden. Es laufen nur so viele gleichzeitig, wie es Laborplätze gibt,
  // die übrigen warten in der Reihe. Der Schwerpunkt-Stern holt eine Erfindung nach vorn und verdoppelt ihr Tempo.
  const INV_TURNS = [4, 6, 9];
  // Der Schwerpunkt hat einen Preis: Solange er im Labor läuft, fehlen der Wissenschaft 25 % der Forschungspunkte.
  const INV_FOCUS_MULT = 2, INV_AHEAD_MULT = 1.5, LAB_PER_SLOT = 8, RANK_SLOT = 6, LAB_FOCUS_COST = 0.25;
  function invDef(kind, id) { return kind === 'ship' ? D.SHIPS[id] : kind === 'building' ? D.BUILDINGS[id] : kind === 'tech' ? D.TECHS[id] : D.PROJECTS[id]; }
  // Größe einer Erfindung: 0 klein (bis Stufe 2), 1 mittel (bis Stufe 5), 2 groß
  function invTier(kind, id) { const def = invDef(kind, id); const m = def && def.req ? Math.max(...Object.values(def.req)) : 1; return m <= 2 ? 0 : m <= 5 ? 1 : 2; }
  const invTurns = (kind, id) => INV_TURNS[invTier(kind, id)];
  // Laborplätze: 2 zu Beginn, +1 je 8 Stufen Labor/Akademie im Reich (höchstens +2), +1 ab Rang 6, dazu Funde (f.slotBonus)
  function labSlotParts(state, f) {
    let lv = 0; for (const p of state.planets) if (p.owner === f.id) lv += ebl(p, 'lab') + ebl(p, 'academy');
    const rank = f.rank || 0;
    return { base: 2, labs: Math.min(2, Math.floor(lv / LAB_PER_SLOT)), labLv: lv, rank: rank >= RANK_SLOT ? 1 : 0, bonus: f.slotBonus || 0 };
  }
  function labSlots(state, f) { const p = labSlotParts(state, f); return p.base + p.labs + p.rank + p.bonus; }
  // Reihenfolge im Labor: Schwerpunkt zuerst, dann die gespeicherte Reihenfolge (neue hinten an)
  function labQueue(state, f) {
    f.invOrder = f.invOrder || [];
    const avail = [];
    for (const it of inventionList()) { const k = invKey(it.kind, it.id); if (!(f.inv && f.inv[k]) && reqMet(f, it.req)) avail.push(Object.assign({ key: k }, it)); }
    for (const a of avail) if (!f.invOrder.includes(a.key)) f.invOrder.push(a.key);
    f.invOrder = f.invOrder.filter(k => avail.some(a => a.key === k));
    const pos = k => (k === f.invFocus ? -1 : f.invOrder.indexOf(k));
    return avail.sort((a, b) => pos(a.key) - pos(b.key));
  }
  function activeKeys(state, f) { return labQueue(state, f).slice(0, labSlots(state, f)).map(a => a.key); }
  // Liegt der Schwerpunkt gerade auf einer Erfindung im Labor?
  function focusActive(f) {
    const k = f.invFocus; if (!k || (f.inv && f.inv[k])) return false;
    const [kind, id] = k.split(':'), def = invDef(kind, id);
    return !!(def && def.req && reqMet(f, def.req));
  }
  // Tempo je Runde; state ist nötig, um zu wissen, ob die Erfindung einen Laborplatz hat
  function inventionRate(f, kind, id, state) {
    const def = invDef(kind, id);
    if (!def || !def.req || !reqMet(f, def.req)) return 0;
    const key = invKey(kind, id);
    if (state && !activeKeys(state, f).includes(key)) return 0;
    let r = 1 / invTurns(kind, id);
    if (f.invFocus === key) r *= INV_FOCUS_MULT;
    else if (Object.entries(def.req).every(([k, v]) => lvl(f, k) > v)) r *= INV_AHEAD_MULT;
    return r;
  }
  // Stand einer Erfindung: done, lab (läuft), queue (wartet auf einen Platz) oder locked
  function inventionInfo(f, kind, id, state) {
    state = state || ST.UI && ST.UI.state || null;
    const key = invKey(kind, id), focus = f.invFocus === key, turns = invTurns(kind, id), tier = invTier(kind, id);
    if (invented(f, kind, id)) return { key, state: 'done', prog: 1, eta: 0, focus: false, turns, tier };
    const def = invDef(kind, id), prog = (f.invProg && f.invProg[key]) || 0;
    if (!def || !def.req || !reqMet(f, def.req)) return { key, state: 'locked', prog: 0, eta: 0, focus, turns, tier };
    const rate = inventionRate(f, kind, id, state);
    if (!rate) {
      const q = state ? labQueue(state, f) : [], i = q.findIndex(a => a.key === key);
      return { key, state: 'queue', prog, rate: 0, eta: Math.max(1, Math.ceil((1 - prog) * turns - 1e-9)), focus, turns, tier, place: i >= 0 && state ? i - labSlots(state, f) + 1 : 1 };
    }
    return { key, state: 'lab', prog, rate, eta: Math.max(1, Math.ceil((1 - prog) / rate - 1e-9)), focus, turns, tier };
  }
  // Alle Erfindungen im Labor (laufend); mit all=true auch die wartenden
  function labList(f, all, state) {
    state = state || ST.UI && ST.UI.state;
    if (!state) return [];
    return labQueue(state, f).map(it => Object.assign({ kind: it.kind, id: it.id, req: it.req }, inventionInfo(f, it.kind, it.id, state))).filter(x => all ? x.state !== 'done' : x.state === 'lab');
  }
  // Schwerpunkt setzen oder lösen (auch für Erfindungen, deren Stufen noch fehlen: vormerken)
  function setInventionFocus(f, key) { f.invFocus = f.invFocus === key ? null : key; return f.invFocus; }
  // Eine wartende Erfindung nach vorn holen (sie bekommt einen Laborplatz, die letzte laufende pausiert)
  function invToFront(state, f, key) {
    labQueue(state, f);
    const i = f.invOrder.indexOf(key); if (i < 0) return false;
    f.invOrder.splice(i, 1); f.invOrder.unshift(key);
    return true;
  }
  // Alte Schnittstelle: Wahrscheinlichkeit/Tempo je Runde (0 = Stufen fehlen)
  function discoveryChance(f, req) {
    if (!reqMet(f, req)) return 0;
    return Object.entries(req).every(([k, v]) => lvl(f, k) > v) ? 1 : D.DISCOVERY_CHANCE;
  }
  // Patente: Wer eine Erfindung als Erster in der Galaxis macht, baut sie 20 % billiger
  // und erhält Lizenzgebühren, wenn ein anderes Volk sie später erfindet.
  const PATENT_CUT = 0.2;
  // Patent-Sammlung: Ruhm je Patent, Medaillen Bronze/Silber/Gold ab 3/6/10 Patenten (für alle Völker gleich)
  const PATENT_PTS = 5, PATENT_MEDALS = [3, 6, 10], MEDAL_PTS = [20, 40, 80];
  const patentKeys = (state, fid) => Object.keys(state.patents || {}).filter(k => state.patents[k] === fid);
  const patentMedal = n => PATENT_MEDALS.filter(m => n >= m).length; // 0 keine, 1 Bronze, 2 Silber, 3 Gold
  function patentScore(state, fid) { const n = patentKeys(state, fid).length, m = patentMedal(n); return n * PATENT_PTS + MEDAL_PTS.slice(0, m).reduce((a, b) => a + b, 0); }
  function patentHolder(state, key) { return state.patents ? state.patents[key] : undefined; }
  function patentMult(state, f, kind, id) { return state && f && state.patents && state.patents[invKey(kind, id)] === f.id ? 1 - PATENT_CUT : 1; }
  const licenseFee = (kind, id) => [30, 60, 110][invTier(kind, id)];
  // Zwischenergebnis bei 50 %: je nach Art eine kleine Belohnung, manchmal ein Funke für eine andere Erfindung
  function interimReward(state, f, it, k) {
    const tier = invTier(it.kind, it.id), r = f.research, out = { kind: it.kind, id: it.id, key: k, fx: [] };
    const curCost = r.current && lvl(f, r.current) < D.TECH_MAX ? D.techCost(lvl(f, r.current)) : 0;
    if ((it.kind === 'ship' || it.kind === 'tech') && curCost) { const n = Math.round(curCost * (0.08 + 0.04 * tier)); r.progress += n; out.fx.push(['research', n]); }
    else if (it.kind === 'building') { const o = 25 + 25 * tier, c = 10 + 15 * tier; f.ore += o; f.crystal += c; out.fx.push(['ore', o], ['crystal', c]); }
    else { const c = 50 + 50 * tier; f.credits += c; out.fx.push(['credits', c]); }
    // Querverbindung: Die Erkenntnis bringt eine andere Erfindung voran
    if (rand(state) < 0.35) {
      const others = labQueue(state, f).filter(a => a.key !== k);
      if (others.length) { const o = others[Math.floor(rand(state) * others.length)]; f.invProg[o.key] = Math.min(0.95, (f.invProg[o.key] || 0) + 0.2); out.spark = o.key; }
    }
    return out;
  }
  function rollDiscoveries(state, f) {
    f.inv = f.inv || {}; f.invProg = f.invProg || {};
    state.patents = state.patents || {};
    if (!f.isHuman && ST.AI && ST.AI.chooseInventionFocus) ST.AI.chooseInventionFocus(state, f);
    // Tempo vor dem Fortschreiben bestimmen, damit ein fertiger Schwerpunkt die anderen nicht in derselben Runde beschleunigt
    const steps = [];
    for (const it of labQueue(state, f)) {
      const rate = inventionRate(f, it.kind, it.id, state);
      if (rate > 0) steps.push([it, it.key, rate]);
    }
    for (const [it, k, rate] of steps) {
      const p0 = f.invProg[k] || 0, p = p0 + rate;
      if (p0 < 0.5 && p >= 0.5 && p < 1 - 1e-9) {
        const res = interimReward(state, f, it, k);
        if (f.id === 0) message(state, 0, 'msgInterim', { kind: it.kind, item: it.id }, { interim: res });
      }
      if (p >= 1 - 1e-9) {
        f.inv[k] = state.turn; delete f.invProg[k];
        if (f.invFocus === k) f.invFocus = null;
        const holder = state.patents[k];
        let patent = null;
        if (holder == null) { state.patents[k] = f.id; patent = 'won'; }
        else if (holder !== f.id) {
          const h = faction(state, holder), fee = licenseFee(it.kind, it.id);
          if (h && h.alive) { h.credits += fee; (h.licIn = h.licIn || {})[k] = (h.licIn[k] || 0) + fee; f.credits = Math.max(0, f.credits - Math.round(fee / 2)); if (holder === 0) message(state, 0, 'msgLicense', { name: f.name, kind: it.kind, item: it.id, n: fee }, { invention: k }); }
          patent = 'lost';
        }
        message(state, f.id, 'msgInvented', { kind: it.kind, item: it.id }, { invention: k, patent, holder: holder != null ? holder : f.id });
        // Wettlauf verloren: Hinweis an den Spieler, wenn er selbst daran forscht
        if (patent === 'won' && f.id !== 0 && state.factions[0].alive && state.factions[0].contacts.includes(f.id) && state.factions[0].invProg && state.factions[0].invProg[k] != null)
          message(state, 0, 'msgPatentLost', { name: f.name, kind: it.kind, item: it.id }, { invention: k, other: f.id });
      } else f.invProg[k] = p;
    }
  }
  // Wer sonst noch daran forscht (nur bekannte Völker): für die Anzeige des Wettlaufs
  function rivalsOn(state, fid, key) {
    const me = faction(state, fid), out = [];
    for (const o of state.factions) {
      if (o.id === fid || !o.alive || !me.contacts.includes(o.id)) continue;
      if (o.inv && o.inv[key]) { out.push({ id: o.id, done: true, prog: 1 }); continue; }
      const p = o.invProg && o.invProg[key];
      if (p != null && p > 0) out.push({ id: o.id, done: false, prog: p });
    }
    return out.sort((a, b) => b.prog - a.prog);
  }
  function hasForge(state, fid) { return state.planets.some(p => p.owner === fid && bl(p, 'forge') > 0); }
  const isNeutron = (state, pl) => state.systems[pl.systemId].star === 'neutron';
  function maxMissiles(state, pl) { return D.MISSILE.base + ebl(pl, 'battery') * D.MISSILE.perBattery + ebl(pl, 'platform') * 4; }
  function projectOption(state, pl, id) {
    const f = faction(state, pl.owner), def = D.PROJECTS[id];
    const c0 = def.cost(pl), pm = patentMult(state, f, 'project', id);
    const cost = pm < 1 ? { ind: Math.round(c0.ind * pm), ore: Math.round(c0.ore * pm), crystal: Math.round(c0.crystal * pm) } : c0;
    const queued = pl.queue.some(q => q.kind === 'project' && q.id === id);
    let possible = true, why = null;
    if (id === 'missiles') { const m = (pl.missiles || 0) + pl.queue.filter(q => q.kind === 'project' && q.id === 'missiles').length * D.MISSILE.batch; if (m >= maxMissiles(state, pl)) { possible = false; why = 'missilesFull'; } }
    if (id === 'terraform' && !D.TERRAFORM[pl.type]) { possible = false; why = 'terraformNone'; }
    if (id === 'terraform' && queued) possible = false;
    if (id === 'extend' && (pl.size >= D.MAX_SIZE || queued)) { possible = false; why = pl.size >= D.MAX_SIZE ? 'extendMax' : null; }
    if (def.once && ((pl.done && pl.done[id] != null) || queued)) { possible = false; why = pl.done && pl.done[id] != null ? 'projDone' : null; }
    if (def.types && !def.types.includes(pl.type)) { possible = false; why = 'projType'; }
    return { id, cost, possible, why, reqOk: reqMet(f, def.req) && invented(f, 'project', id), req: def.req, affordable: canAfford(f, cost), queued };
  }

  // Forschungsvoraussetzungen aus anderen Zweigen
  function techReq(b, n) { return (D.TECH_REQ[b] && D.TECH_REQ[b][n]) || null; }
  // Ist die nächste Stufe des laufenden Zweigs gesperrt, wechselt die Forschung zur fehlenden Voraussetzung.
  // So geht nie eine Runde Forschung verloren.
  function redirectResearch(state, f) {
    const r = f.research, b = r.current;
    if (!b || lvl(f, b) >= D.TECH_MAX || canResearch(f, b)) return null;
    const req = techReq(b, lvl(f, b) + 1) || {};
    const need = Object.keys(req).filter(k => lvl(f, k) < req[k]);
    const to = need.find(k => canResearch(f, k)) || D.TECH_BRANCHES.find(k => canResearch(f, k));
    r.saved = r.saved || {};
    r.saved[b] = r.progress;
    r.current = to || null; r.progress = to ? (r.saved[to] || 0) : 0;
    if (to) message(state, f.id, 'msgResearchRedirect', { from: b, level: lvl(f, b) + 1, to, need: need.map(k => k + ':' + req[k]).join(',') }, { tech: to });
    return to;
  }
  function canResearch(f, b) { const n = lvl(f, b) + 1; return n <= D.TECH_MAX && reqMet(f, techReq(b, n)); }

  function maxPop(state, pl) {
    if (pl.owner == null) return pl.size * 4 * D.PLANET_TYPES[pl.type].pop;
    const f = faction(state, pl.owner);
    const wonder = state.wonders && pl.wonder && D.WONDERS[pl.type] && D.WONDERS[pl.type].effect === 'pop' ? D.WONDER_FX.pop : 0;
    const done = pl.done || {};
    // Boni addieren sich (statt sich zu multiplizieren), damit späte Welten nicht explodieren
    const bonus = 0.1 * lvl(f, 'planetary') + 0.04 * lvl(f, 'bio') + 0.2 * ebl(pl, 'habitat') + wonder + (done.paradise ? 0.25 : 0) + (done.ecumenopolis ? 0.4 : 0) + tfx(f, 'maxPop') + D.TIER_ROOM * (tier(pl) - 1);
    const flat = ebl(pl, 'arcology') * 3 + (done.orbitalcity ? 4 : 0);
    return pl.size * 4 * D.PLANET_TYPES[pl.type].pop * (1 + bonus) + flat;
  }
  // Summe einer Wirkung aller erfundenen Technologien eines Volks
  // Nur die festen Definitionen gruppieren. Neue Erfindungen wirken sofort.
  const techEffects = new Map();
  for (const [id, tech] of Object.entries(D.TECHS)) {
    for (const [key, bonus] of Object.entries(tech.fx)) {
      if (!bonus) continue;
      if (!techEffects.has(key)) techEffects.set(key, []);
      techEffects.get(key).push(['tech:' + id, bonus]);
    }
  }
  function tfx(f, key) {
    if (!f || !f.inv) return 0;
    let v = 0;
    for (const [id, bonus] of techEffects.get(key) || []) if (f.inv[id]) v += bonus;
    return v;
  }
  // Schwerpunkte des Reichs: Punkte aus Gebäudestufen (Expansion auch aus Kolonien), Stufe 0..3.
  // Der stärkste Schwerpunkt darf Stufe 3 erreichen, der zweite 2, die übrigen 1. Ergebnis je Runde zwischengespeichert.
  const focusCache = new WeakMap();
  function focusDirty(state) { focusCache.delete(state); }
  function computeFocus(state) {
    const res = {};
    for (const f of state.factions) {
      const pts = {}; for (const g of D.FOCUS_ORDER) pts[g] = 0;
      let cols = 0;
      for (const p of state.planets) {
        if (p.owner !== f.id) continue;
        if (!p.home) cols++;
        for (const g of D.FOCUS_ORDER) { const w = D.FOCUS[g].w; for (const b in w) if (p.buildings[b]) pts[g] += p.buildings[b] * w[b]; }
      }
      pts.expansion += cols * D.FOCUS.expansion.colony;
      // Bisherige Rangfolge hält einen kleinen Vorsprung, damit Schwerpunkte bei Gleichstand nicht hin- und herspringen
      const keep = g => pts[g] * (g === f.focusMain ? 1.12 : g === f.focusSecond ? 1.06 : 1);
      const rank = D.FOCUS_ORDER.slice().sort((a, b) => keep(b) - keep(a) || D.FOCUS_ORDER.indexOf(a) - D.FOCUS_ORDER.indexOf(b));
      const groups = {};
      for (const g of D.FOCUS_ORDER) {
        const cap = rank[0] === g ? 3 : rank[1] === g ? 2 : 1;
        let raw = 0; while (raw < 3 && pts[g] >= D.FOCUS_STEPS[raw]) raw++;
        const step = Math.min(raw, cap);
        groups[g] = { pts: Math.round(pts[g] * 10) / 10, raw, cap, step, place: rank.indexOf(g), next: step < cap ? D.FOCUS_STEPS[step] : null };
      }
      res[f.id] = { groups, main: rank[0], second: rank[1] };
    }
    return res;
  }
  function focusAll(state) {
    let c = focusCache.get(state);
    if (!c || c.turn !== state.turn) { c = { turn: state.turn, data: computeFocus(state) }; focusCache.set(state, c); }
    return c.data;
  }
  // Stufenwechsel melden (f.focusSeen merkt sich die zuletzt gemeldeten Stufen)
  function checkFocus(state, quiet) {
    focusDirty(state);
    const all = focusAll(state);
    for (const f of state.factions) {
      if (!f.alive || !all[f.id]) continue;
      const seen = f.focusSeen || (f.focusSeen = {});
      f.focusMain = all[f.id].main; f.focusSecond = all[f.id].second;
      for (const g of D.FOCUS_ORDER) {
        const st = all[f.id].groups[g].step, old = seen[g] || 0;
        if (st !== old && !quiet) message(state, f.id, st > old ? 'msgFocusUp' : 'msgFocusDown', { focus: g, n: st, main: all[f.id].main === g }, { focus: g, step: st });
        seen[g] = st;
      }
    }
  }
  function focusOf(state, fid) { return state && fid != null ? focusAll(state)[fid] : null; }
  // Bonus eines Schwerpunkt-Effekts für ein Volk (0, wenn keine Stufe)
  function focusFx(state, f, k) {
    if (!state || !f || !state.planets) return 0;
    const fo = focusOf(state, f.id); if (!fo) return 0;
    let v = 0;
    for (const g of D.FOCUS_ORDER) { const st = fo.groups[g].step, fx = D.FOCUS[g].fx[k]; if (st && fx) v += fx[st - 1]; }
    return v;
  }
  // Stärke der Strategie eines Volks (Spieler ohne Strategie: 0), dazu Relikte und Schwerpunkte
  const perk = (f, k, state) => ((f && f.traits && D.PERKS[f.traits.strategy] && D.PERKS[f.traits.strategy][k]) || 0) + (ST.Ithran && f ? ST.Ithran.relicFx(state, f, k) : 0) + focusFx(state, f, k) + (ST.Home ? ST.Home.perk(f, k) : 0);
  const hasTech = (f, id) => !!(f && f.inv && f.inv['tech:' + id]);
  function techMult(state, fid) {
    const f = faction(state, fid);
    const def = 1 + 0.15 * lvl(f, 'defense');
    return {
      atk: (1 + 0.15 * lvl(f, 'weapons')) * (1 + tfx(f, 'atk')) * (1 + focusFx(state, f, 'equip')),
      def,
      hull: def * (1 + tfx(f, 'hull')),
      shield: def * (1 + tfx(f, 'shield')) * (1 + focusFx(state, f, 'equip')),
      speed: (1 + 0.2 * lvl(f, 'drive')) * (1 + tfx(f, 'speed')),
      range: (1 + 0.25 * lvl(f, 'drive')) * (1 + tfx(f, 'range') + perk(f, 'range', state)),
      sensor: (1 + 0.2 * lvl(f, 'sensors')) * (1 + wonderFx(state, fid, 'sensor')) * (1 + tfx(f, 'sensor') + focusFx(state, f, 'sensor')),
      yield: (1 + 0.1 * lvl(f, 'planetary')) * (1 + tfx(f, 'yield')),
      computer: lvl(f, 'sensors'),
      hit: tfx(f, 'hit'),
      psi: lvl(f, 'psi'),
      neutron: hasForge(state, fid),
    };
  }
  function maxDef(state, pl) {
    if (pl.owner == null) return 0;
    const m = techMult(state, pl.owner), f = faction(state, pl.owner);
    return (ebl(pl, 'battery') * 40 + ebl(pl, 'platform') * 60) * m.def * (pl.done && pl.done.fortress ? 1.5 : 1) * (1 + tfx(f, 'planetDef') + focusFx(state, f, 'planetDef') + (ST.Home ? ST.Home.perk(f, 'planetDef') : 0)) * (ST.Story ? ST.Story.defMult(f, state) : 1);
  }
  function planetShield(state, pl) {
    if (pl.owner == null) return 0;
    return ebl(pl, 'shield') * 60 * techMult(state, pl.owner).def * (1 + wonderFx(state, pl.owner, 'shield') + focusFx(state, faction(state, pl.owner), 'planetDef')) * (ST.Story ? ST.Story.shieldMult(faction(state, pl.owner), state) : 1);
  }
  function planetAtk(state, pl) {
    if (pl.owner == null || pl.def <= 0) return 0;
    return ebl(pl, 'battery') * 8 * techMult(state, pl.owner).atk;
  }
  function planetTroops(state, pl) {
    const f = pl.owner != null ? faction(state, pl.owner) : null;
    return (pl.pop * 0.5 + ebl(pl, 'barracks') * 5) * (1 + tfx(f, 'troops') + tfx(f, 'invDef') + focusFx(state, f, 'militia')) * (pl.done && pl.done.fortress ? 1.5 : 1) / (ebl(pl, 'beacon') ? 0.7 : 1);
  }

  // Versteckte Planeten: sichtbar für Besitzer oder wer sie gefunden hat
  function planetVisible(state, fid, pl) {
    if (!pl.hidden || pl.owner === fid) return true;
    const f = faction(state, fid); return !!(f && f.found && f.found.includes(pl.id));
  }
  const visiblePlanets = (state, fid, sys) => sys.planets.map(id => state.planets[id]).filter(pl => planetVisible(state, fid, pl));
  function canColonize(state, fid, pl) {
    return pl.owner == null && planetVisible(state, fid, pl) && D.PLANET_TYPES[pl.type].tech <= lvl(faction(state, fid), 'planetary');
  }

  // Ertrag eines Planeten pro Runde (für Anzeige und Wirtschaft)
  function planetYield(state, pl, allocOverride, buildingOverride) {
    if (pl.owner == null) return null;
    const f = faction(state, pl.owner);
    const t = D.PLANET_TYPES[pl.type];
    const a = allocOverride || pl.alloc;
    const b = k => (buildingOverride && buildingOverride[k] != null ? buildingOverride[k] : ebl(pl, k));
    const m = techMult(state, pl.owner);
    const moraleMult = pl.morale < 30 ? 0.5 : pl.morale < 60 ? 0.85 : 1;
    // Bodenkampf auf dem Planeten: alles läuft nur halb
    const war = pl.ground ? D.GROUND.prodCut : 1;
    const w = pl.pop * moraleMult * war;
    const done = pl.done || {};
    const food = w * a.farm * 3 * t.food * m.yield * (1 + 0.2 * b('farm') + 0.06 * lvl(f, 'bio') + 0.05 * b('genelab') + (b('weather') ? 0.3 : 0) + (done.paradise ? 0.5 : 0) + perk(f, 'food', state)) * (done.ecumenopolis ? 0.8 : 1);
    const rich = pl.rich > 0 ? 2 : pl.rich < 0 ? 0.5 : 1, richInd = pl.rich > 0 ? 1.25 : pl.rich < 0 ? 0.8 : 1;
    const mineW = 1 + wonderFx(state, pl.owner, 'mining');
    const deep = done.deepcore ? 1.5 : 1;
    const ore = w * a.mine * 1.5 * t.ore * (1 + 0.2 * b('mine')) * m.yield * mineW * rich * deep;
    const crystal = w * a.mine * 0.8 * t.crystal * (1 + 0.2 * b('mine')) * m.yield * mineW * rich * deep + b('refinery') * 2 * (pl.type === 'gas' || pl.type === 'asteroid' ? 2 : 1) * m.yield;
    const rk = ST.Progress ? ST.Progress.rankMult(state, pl.owner) : 1;
    // Gebäude-, Technik- und Wunderboni addieren sich je Ertragsart
    const industry = (2 + w * a.industry * 2.5 * (1 + 0.25 * b('factory') + wonderFx(state, pl.owner, 'industry') + 0.06 * lvl(f, 'construct') + (done.dyson ? 0.5 : 0) + perk(f, 'industry', state))) * rk * richInd;
    const research = w * a.research * 3 * (1 + 0.25 * b('lab') + wonderFx(state, pl.owner, 'research') + (ST.Story ? ST.Story.researchBonus(state, f) : 0) + 0.1 * b('academy') + (done.dyson ? 0.25 : 0) + perk(f, 'research', state)) * rk;
    const credits = pl.pop * war * f.taxRate * 3 * (1 + 0.2 * b('spaceport')) * (1 + wonderFx(state, pl.owner, 'credits') + focusFx(state, f, 'credits'));
    // Schwierigkeit: KI-Völker wirtschaften etwas schwächer oder stärker
    const dk = f.isHuman ? 1 : ({ easy: 0.6, normal: 1, hard: 1.15, brutal: 1.35 }[state.settings.difficulty] || 1);
    // Quarantäne (Seuchen-Ereignis) oder Bohrarbeiten (Erzader-Ereignis) halbieren die Industrie
    const halt = pl.quarantine > 0 || pl.drill > 0 ? 0.5 : 1;
    return { food, foodNeed: pl.pop, ore, crystal, industry: industry * dk * halt, research: research * dk, credits };
  }

  function factionTotals(state, fid) {
    const tot = { food: 0, ore: 0, crystal: 0, industry: 0, research: 0, credits: 0, pop: 0, planets: 0, upkeep: 0, trade: 0 };
    for (const pl of state.planets) {
      if (pl.owner !== fid) continue;
      const y = planetYield(state, pl);
      for (const k of ['ore', 'crystal', 'industry', 'research', 'credits']) tot[k] += y[k];
      tot.pop += pl.pop; tot.planets++;
    }
    for (const fl of state.fleets) {
      if (fl.owner !== fid) continue;
      for (const [cls, n] of Object.entries(fl.ships)) tot.upkeep += D.SHIPS[cls].upkeep * n * Math.max(0.2, 1 - tfx(state.factions[fid], 'upkeep') - focusFx(state, state.factions[fid], 'upkeep'));
      if (fl.ships.freighter && fl.systemId != null) tot.trade += tradeIncome(state, fl);
    }
    tot.credits += tot.trade;
    // Laborfokus: ein Viertel der Forschungspunkte geht ins Labor statt in die Wissenschaft
    const fac = state.factions[fid];
    tot.researchGross = tot.research; tot.labCost = 0;
    if (fac && focusActive(fac)) { tot.labCost = tot.research * LAB_FOCUS_COST; tot.research -= tot.labCost; }
    return tot;
  }

  function tradeIncome(state, fl) {
    const sys = state.systems[fl.systemId];
    const partner = sys.planets.map(pid => state.planets[pid]).find(p => p.owner != null && p.owner !== fl.owner &&
      ['peace', 'alliance'].includes(state.diplo[fl.owner][p.owner]));
    return partner ? 3 * fl.ships.freighter * (1 + focusFx(state, faction(state, fl.owner), 'trade') + (ST.Home ? ST.Home.perk(faction(state, fl.owner), 'trade') : 0)) : 0;
  }

  function fleetPower(state, fl) {
    const m = techMult(state, fl.owner);
    let p = 0;
    for (const [cls, n] of Object.entries(fl.ships)) {
      const s = D.SHIPS[cls];
      p += n * (s.atk * m.atk * 2 + (s.hull + s.shield) * m.def * 0.5);
      // Jagdstaffeln der Träger kämpfen mit
      if (s.wings) p += n * s.wings * (D.WING.atk * m.atk * 2 + D.WING.hull * m.def * 0.5);
    }
    return p;
  }
  function fleetSpeed(state, fl) {
    let sp = 99;
    for (const [cls, n] of Object.entries(fl.ships)) if (n > 0) sp = Math.min(sp, D.SHIPS[cls].speed * (cls === 'colony' && loadedOf(fl) > 0 ? D.COLONY_LOAD.full.speed : 1));
    const gate = fl.dest != null && fl.fromId != null && state.systems[fl.fromId].planets.some(id => state.planets[id].owner === fl.owner && ebl(state.planets[id], 'jumpgate') > 0);
    return 55 * sp * techMult(state, fl.owner).speed * (gate ? 1.5 : 1);
  }
  // ---------- Erfahrung und Verschleiß der Flotten ----------
  const VET_XP = [3, 8, 16];
  function fleetStars(fl) { const x = (fl && fl.xp) || 0; return VET_XP.filter(v => x >= v).length; }
  function nextStarXp(fl) { const x = (fl && fl.xp) || 0; return VET_XP.find(v => x < v) || null; }
  // Verschleiß 0–100: wächst fern der eigenen Systeme, sinkt bei Rast im eigenen System (mit Werft/Raumhafen schneller)
  function fleetWear(fl) { return Math.round((fl && fl.wear) || 0); }
  function failRisk(wear) { return wear < 40 ? 0 : Math.min(0.2, (wear - 40) / 300); }
  function maintenanceAt(state, fl) {
    if (fl.systemId == null || fl.dest != null) return 0;
    let best = 0;
    for (const id of state.systems[fl.systemId].planets) {
      const pl = state.planets[id];
      if (pl.owner !== fl.owner) continue;
      best = Math.max(best, ebl(pl, 'shipyard') > 0 || ebl(pl, 'spaceport') > 0 || ebl(pl, 'dock') > 0 ? 2 : 1);
    }
    return best;
  }
  function updateWear(state, fid, moved) {
    for (const fl of state.fleets) {
      if (fl.owner !== fid) continue;
      const m = maintenanceAt(state, fl);
      const before = fl.wear || 0;
      fl.wear = Math.max(0, Math.min(100, before + (m === 2 ? -40 : m === 1 ? -15 : moved && moved.has(fl.id) ? 2.5 : 1)));
      if (fl.wear >= 70 && before < 70 && fid === 0) message(state, 0, 'msgFleetWorn', { name: fl.name }, { fleetId: fl.id });
    }
  }

  function fleetRange(state, fid) { return 230 * techMult(state, fid).range; }
  function sensorRange(state, fid) { return 140 * techMult(state, fid).sensor * (ST.Ithran ? ST.Ithran.sensorMult(state) : 1); }
  function fleetShipCount(fl) { return Object.values(fl.ships).reduce((a, b) => a + b, 0); }
  function fleetArmed(fl) { return Object.entries(fl.ships).some(([c, n]) => n > 0 && (D.SHIPS[c].atk > 0 || D.SHIPS[c].wings > 0)); }

  function ownedSystems(state, fid) {
    const ids = new Set();
    for (const pl of state.planets) if (pl.owner === fid) ids.add(pl.systemId);
    return [...ids].map(i => state.systems[i]);
  }
  // Ein Ziel ist erreichbar, wenn es in Reichweite eines eigenen Systems liegt
  // Nur während einer Zielsuche ohne Änderungen an Reich oder Technik verwenden.
  function rangeTest(state, fid) {
    const r = fleetRange(state, fid), origins = ownedSystems(state, fid);
    return sys => origins.some(s => dist(s, sys) <= r);
  }
  function inRange(state, fid, sys) { return rangeTest(state, fid)(sys); }

  // ---------- Flotten ----------
  function createFleet(state, fid, systemId, ships) {
    const f = faction(state, fid);
    f.fleetCounter++;
    const sys = state.systems[systemId];
    const fl = {
      id: state.nextId++, owner: fid, name: (f.isHuman ? 'Flotte ' : '') + f.fleetCounter,
      systemId, x: sys.x, y: sys.y, dest: null, fromId: systemId, ships: {}, stance: 'attack', order: null,
    };
    for (const [k, v] of Object.entries(ships)) if (v > 0) fl.ships[k] = v;
    state.fleets.push(fl);
    return fl;
  }
  function addShipsToSystem(state, fid, systemId, cls, n) {
    let fl = state.fleets.find(f => f.owner === fid && f.systemId === systemId && f.dest == null && !f.order);
    if (!fl) fl = createFleet(state, fid, systemId, {});
    // Neue Schiffe sind unerfahren: die Erfahrung der Flotte verteilt sich
    const had = fleetShipCount(fl);
    if (fl.xp) fl.xp = fl.xp * had / Math.max(1, had + n);
    fl.ships[cls] = (fl.ships[cls] || 0) + n;
    return fl;
  }
  function removeEmptyFleets(state) { state.fleets = state.fleets.filter(f => fleetShipCount(f) > 0); }

  function setDestination(state, fl, sysId) {
    if (sysId === fl.systemId && fl.dest == null) return { ok: true };
    const sys = state.systems[sysId];
    if (!inRange(state, fl.owner, sys)) return { ok: false, reason: 'outOfRange' };
    if (ST.Home && !ST.Home.inSky(state, fl.owner, sysId)) return { ok: false, reason: 'outOfSky' };
    delete fl.waypoints;
    delete fl.colonyTarget;
    fl.dest = sysId;
    // Herkunft und Abflugrunde merken: die Entdeckungsszene nennt beides
    if (fl.systemId != null) { fl.fromId = fl.systemId; fl.depT = state.turn; }
    return { ok: true, eta: etaTurns(state, fl, sys) };
  }
  function etaTurns(state, fl, sys) { return Math.max(1, Math.ceil(dist(fl, sys) / fleetSpeed(state, fl))); }

  // Normalerweise bleibt die laufende Etappe erhalten. Beim Neuplanen vom jetzigen Ort aus rechnen.
  function routePreview(state, fl, points, replace = false) {
    const copy = { ...fl }, legs = [];
    let arrival = state.turn;
    function leg(id, eta) {
      arrival += eta;
      legs.push({ id, eta, arrival });
      const sys = state.systems[id];
      Object.assign(copy, { systemId: id, dest: null, x: sys.x, y: sys.y });
    }
    if (!replace && fl.dest != null) leg(fl.dest, etaTurns(state, fl, state.systems[fl.dest]));
    for (const id of points) {
      if (!Number.isInteger(id) || !state.systems[id] || id === copy.systemId) return null;
      const r = setDestination(state, copy, id);
      if (!r.ok) return null;
      leg(id, r.eta);
    }
    return legs;
  }

  function setRoute(state, fl, points, replace = false) {
    if (state.over || !state.fleets.includes(fl) || !Array.isArray(points) ||
        !routePreview(state, fl, points, replace)?.length) return false;
    const rest = points.slice();
    if ((replace || fl.dest == null) && !setDestination(state, fl, rest.shift()).ok) return false;
    if (rest.length) fl.waypoints = rest;
    else delete fl.waypoints;
    return true;
  }

  // Nach Kämpfen und Besitzwechseln für die neue Planungsrunde bereitstellen.
  function continueRoutes(state) {
    for (const fl of state.fleets) {
      if (fl.dest != null || fl.systemId == null || !fl.waypoints?.length) continue;
      const [next, ...rest] = fl.waypoints;
      delete fl.waypoints;
      if (!Number.isInteger(next) || !state.systems[next] || next === fl.systemId ||
          !setDestination(state, fl, next).ok) {
        message(state, fl.owner, 'msgRouteStopped', { fleet: fl.name, sys: state.systems[fl.systemId].name }, { sysId: fl.systemId });
      } else if (rest.length) fl.waypoints = rest;
    }
  }

  function splitFleet(state, fl, ships, lightColony = false) {
    const newFl = createFleet(state, fl.owner, fl.systemId != null ? fl.systemId : fl.fromId, {});
    if (fl.waypoints) newFl.waypoints = fl.waypoints.slice();
    newFl.x = fl.x; newFl.y = fl.y; newFl.systemId = fl.systemId; newFl.dest = fl.dest; newFl.fromId = fl.fromId; newFl.depT = fl.depT;
    for (const [c, n] of Object.entries(ships)) {
      const k = Math.min(n, fl.ships[c] || 0);
      if (k <= 0) continue;
      // Die direkte Expansion kann gezielt ein leichtes Schiff abtrennen.
      if (c === 'colony') {
        const full = loadedOf(fl);
        const lk = lightColony ? Math.max(0, k - (fl.ships.colony - full)) : Math.min(k, full);
        if (lk) { fl.loaded -= lk; newFl.loaded = lk; }
        if (fl.colonyTarget != null && k === fl.ships.colony) {
          newFl.colonyTarget = fl.colonyTarget;
          delete fl.colonyTarget;
        }
      }
      // Landungsschiffe ohne Truppen an Bord gehen ebenfalls zuerst mit
      const sk = Math.min(k, spentOf(fl, c)); if (sk > 0) { fl.spent[c] -= sk; newFl.spent = newFl.spent || {}; newFl.spent[c] = sk; }
      fl.ships[c] -= k; if (!fl.ships[c]) delete fl.ships[c];
      newFl.ships[c] = k;
    }
    // Ganze Frachteinheiten im Verhältnis der verbleibenden Laderäume verteilen.
    if (fl.cargo) {
      const moved = cargoCap(newFl), total = moved + cargoCap(fl);
      if (moved) {
        newFl.cargo = Math.min(moved, Math.round(fl.cargo * moved / total));
        fl.cargo -= newFl.cargo;
      }
    }
    newFl.xp = fl.xp || 0; newFl.wear = fl.wear || 0; newFl.stance = fl.stance || 'attack';
    removeEmptyFleets(state);
    return newFl;
  }
  function mergeFleets(state, fid, systemId, filter) {
    const list = state.fleets.filter(f => f.owner === fid && f.systemId === systemId && f.dest == null && (!filter || filter(f)));
    if (list.length < 2) return list[0];
    const main = list[0];
    for (const o of list.slice(1)) {
      // Erfahrung und Verschleiß nach Schiffszahl mitteln
      const nm = fleetShipCount(main), no = fleetShipCount(o), tot = Math.max(1, nm + no);
      main.xp = ((main.xp || 0) * nm + (o.xp || 0) * no) / tot;
      main.wear = ((main.wear || 0) * nm + (o.wear || 0) * no) / tot;
      if (o.cargo) { main.cargo = (main.cargo || 0) + o.cargo; o.cargo = 0; }
      if (loadedOf(o) > 0) main.loaded = loadedOf(main) + loadedOf(o);
      for (const c of Object.keys(o.spent || {})) { const k = spentOf(o, c); if (k > 0) { main.spent = main.spent || {}; main.spent[c] = spentOf(main, c) + k; } }
      for (const [c, n] of Object.entries(o.ships)) main.ships[c] = (main.ships[c] || 0) + n;
      o.ships = {};
    }
    removeEmptyFleets(state);
    return main;
  }

  // Bewegt alle Flotten eines Volks; gibt Liste der Ankünfte zurück
  function moveFleets(state, fid) {
    const arrivals = [], moved = new Set();
    for (const fl of state.fleets) {
      if (fl.owner !== fid || fl.dest == null) continue;
      moved.add(fl.id);
      const target = state.systems[fl.dest];
      const sp = fleetSpeed(state, fl);
      const d = dist(fl, target);
      fl.systemId = null;
      if (d <= sp) {
        fl.x = target.x; fl.y = target.y; fl.systemId = fl.dest; fl.dest = null;
        arrivals.push(fl);
      } else {
        fl.x += (target.x - fl.x) / d * sp; fl.y += (target.y - fl.y) / d * sp;
      }
    }
    updateWear(state, fid, moved);
    updateExploration(state, faction(state, fid));
    if (ST.Story) ST.Story.check(state, fid);
    if (ST.Ithran) ST.Ithran.check(state, fid);
    return arrivals;
  }

  // ---------- Sicht und Erkundung ----------
  // Entdeckung mit Ursache: f.disc[sysId] = { t: Runde, k: Art der Quelle, n: Name der Quelle, v: erster Besuch einer eigenen Flotte }
  // Arten: start, fleet, planet, radar, tech, window, chamber, probe, spy, event, story, ithran
  function noteDisc(state, f, sysId, k, n, quiet) {
    f.disc = f.disc || {};
    if (f.disc[sysId]) return;
    const start = state.turn <= 1;
    f.disc[sysId] = { t: state.turn, k: start ? 'start' : k, n: n || '' };
    // Für den Spieler sammeln; am Ende der Runde wird je Quelle eine kurze Meldung daraus
    if (f.id === 0 && !quiet && !start) (state.discPend = state.discPend || []).push({ s: sysId, k, n: n || '' });
  }
  // System bekannt machen und die Ursache merken (gibt true zurück, wenn es neu war)
  function chart(state, f, sysId, k, n, quiet) {
    if (f.explored.includes(sysId)) return false;
    f.explored.push(sysId);
    noteDisc(state, f, sysId, k, n, quiet);
    return true;
  }
  // Gesammelte Entdeckungen des Spielers als Meldungen: eine je Quelle, mit den Namen der Systeme
  function flushDiscoveries(state) {
    const pend = state.discPend || []; state.discPend = [];
    const groups = new Map();
    const me = state.factions[0];
    for (const d of pend) {
      // Systeme, die eine eigene Flotte gerade zum ersten Mal besucht hat, feiert die Entdeckungsszene
      if (me.disc && me.disc[d.s] && me.disc[d.s].v) continue;
      const key = d.k + '|' + d.n;
      if (!groups.has(key)) groups.set(key, { k: d.k, n: d.n, ids: [] });
      if (!groups.get(key).ids.includes(d.s)) groups.get(key).ids.push(d.s);
    }
    for (const g of groups.values()) {
      const names = g.ids.map(id => state.systems[id].name);
      message(state, 0, names.length === 1 ? 'msgChartedOne' : 'msgCharted', { srcK: g.k, srcN: g.n, n: names.length, systems: names.join(', ') }, { sysId: g.ids[0], charted: g.ids });
    }
  }
  // Gleicher Sichtkreis für die Kartenvorschau und die tatsächliche Entdeckung.
  const chartRadius = (r, eye) => (eye.scout ? r * 1.3 : r) * (eye.k == null ? 1 : eye.k) * 0.8;
  function updateExploration(state, f, quiet) {
    const known = new Set(f.explored);
    const r = sensorRange(state, f.id);
    const eyes = [];
    // Heimatwelt-Epoche: Vor dem „Fenster ins All“ sehen Planeten und Flotten nur ihr eigenes System; nahe Sterne sind namenlose Lichtpunkte
    const blind = ST.Home && !ST.Home.windowOpen(f);
    // Jedes Auge kennt seine Quelle, damit jede Entdeckung ihre Ursache behält (Sternwarte, Sensoren einer Welt, Flotte)
    for (const pl of state.planets) if (pl.owner === f.id) { const sy = state.systems[pl.systemId], radar = ebl(pl, 'radar'); eyes.push({ x: sy.x, y: sy.y, k: blind ? 0 : radar ? 2 : 1, src: radar && !blind ? 'radar' : 'planet', n: pl.name }); }
    if (tfx(f, 'mapAll')) for (const s of state.systems) if (!known.has(s.id)) { known.add(s.id); noteDisc(state, f, s.id, 'tech', '', quiet); }
    for (const fl of state.fleets) if (fl.owner === f.id) eyes.push({ x: fl.x, y: fl.y, scout: !!fl.ships.scout, k: blind ? 0 : 1, src: 'fleet', n: fl.name, fleetId: fl.id });
    for (const s of state.systems) {
      if (known.has(s.id)) continue;
      const see = eyes.filter(e => dist(e, s) <= chartRadius(r, e) || (e.x === s.x && e.y === s.y));
      if (!see.length) continue;
      known.add(s.id);
      const e = see.sort((a, b) => dist(a, s) - dist(b, s))[0];
      noteDisc(state, f, s.id, e.src, e.n, quiet);
    }
    f.explored = [...known];
    // Versteckte Planeten finden: Späher im System, eigene Welt im System oder Sensorik ab Stufe 3 in Sensorreichweite
    if (state.settings.hidden) {
      const found = new Set(f.found || []), sens = lvl(f, 'sensors');
      for (const pl of state.planets) {
        if (!pl.hidden || found.has(pl.id) || !known.has(pl.systemId)) continue;
        const sys = state.systems[pl.systemId];
        const scoutHere = state.fleets.some(fl => fl.owner === f.id && fl.systemId === sys.id && fl.ships.scout);
        const ownHere = sys.planets.some(id => state.planets[id].owner === f.id);
        const sensed = (sens >= 3 || tfx(f, 'findHidden')) && eyes.some(e => dist(e, sys) <= r * (e.k || 1) * 0.6);
        if (scoutHere || ownHere || sensed) {
          found.add(pl.id);
          if (f.id === 0 && state.turn > 1) {
            // Wer hat ihn gefunden? Späher vor Ort, eigene Welt im System oder Fernsensoren
            const sc = scoutHere && state.fleets.find(fl => fl.owner === f.id && fl.systemId === sys.id && fl.ships.scout);
            const ow = !sc && ownHere && sys.planets.map(id => state.planets[id]).find(p => p.owner === f.id);
            const e = !sc && !ow && eyes.filter(e => dist(e, sys) <= r * (e.k || 1) * 0.6).sort((a, b) => dist(a, sys) - dist(b, sys))[0];
            const by = sc ? { srcK: 'scout', srcN: sc.name } : ow ? { srcK: 'planet', srcN: ow.name } : e ? { srcK: e.src, srcN: e.n } : { srcK: 'tech', srcN: '' };
            message(state, 0, 'msgHiddenFound', Object.assign({ planet: pl.name }, by), { planetId: pl.id });
          }
        }
      }
      f.found = [...found];
    }
    // Kontakte: fremde Planeten in erkundeten Systemen oder sichtbare Flotten
    const contacts = new Set(f.contacts);
    for (const sid of f.explored) for (const pid of state.systems[sid].planets) {
      const o = state.planets[pid].owner; if (o != null && o !== f.id) contacts.add(o);
    }
    // Ein fremder Späher in der Ferne ist nur ein Lichtpunkt; Kontakt gibt es erst, wenn er bei uns auftaucht oder wir ihm begegnen
    const near = fl => fl.systemId != null && (state.systems[fl.systemId].planets.some(id => state.planets[id].owner === f.id) || state.fleets.some(o => o.owner === f.id && o.systemId === fl.systemId));
    for (const fl of state.fleets) if (fl.owner !== f.id && isVisible(state, f.id, fl) && (!onlyScouts(fl) || near(fl))) contacts.add(fl.owner);
    if (f.id === 0 && !quiet) for (const o of contacts) if (!f.contacts.includes(o)) message(state, 0, 'msgContact', { name: faction(state, o).name }, { other: o });
    f.contacts = [...contacts];
  }
  const onlyScouts = fl => Object.keys(fl.ships).every(k => k === 'scout');
  function isVisible(state, fid, obj) {
    const me = faction(state, fid);
    if (obj.owner === fid) return true;
    if (obj.ships && tfx(me, 'seeAll')) return true;
    // Tarnfeld: getarnte Flotten sieht man nur mit Zielverfolgung oder im eigenen System
    if (obj.ships && obj.owner != null && tfx(faction(state, obj.owner), 'cloak') && !tfx(me, 'seeCloak')) {
      return obj.systemId != null && state.systems[obj.systemId].planets.some(id => state.planets[id].owner === fid);
    }
    // Vor dem Fenster ins All sieht man fremde Flotten nur dort, wo man selbst ist
    if (ST.Home && !ST.Home.windowOpen(me)) {
      const at = obj.systemId != null ? state.systems[obj.systemId] : obj;
      return state.planets.some(pl => pl.owner === fid && pl.systemId === obj.systemId) || state.fleets.some(fl => fl.owner === fid && fl.x === at.x && fl.y === at.y);
    }
    const r = sensorRange(state, fid);
    for (const pl of state.planets) if (pl.owner === fid && dist(state.systems[pl.systemId], obj) <= r) return true;
    for (const fl of state.fleets) if (fl.owner === fid && dist(fl, obj) <= r * (fl.ships.scout ? 1.3 : 1)) return true;
    return false;
  }
  function isExplored(state, fid, sysId) { return faction(state, fid).explored.includes(sysId); }

  // ---------- Bauen ----------
  function canAfford(f, c) { return f.ore >= (c.ore || 0) && f.crystal >= (c.crystal || 0); }
  function reqMet(f, req) { return !req || Object.entries(req).every(([k, v]) => lvl(f, k) >= v); }

  // ---------- Planetenstufen ----------
  const tier = pl => (pl && pl.tier) || 1;
  const queuedTier = pl => tier(pl) + pl.queue.filter(q => q.kind === 'tier').length;
  // Einwohner, die der Ausbau auf Stufe t braucht (kleine Welten: ein Anteil ihres Platzes)
  function tierPop(state, pl, t) { const d = D.TIERS[t]; return d ? Math.round(Math.min(d.pop, maxPop(state, pl) * d.share) * 10) / 10 : 0; }
  function tierOption(state, pl) {
    if (pl.owner == null) return null;
    const t = tier(pl) + 1; if (t > D.TIER_MAX) return null;
    const f = faction(state, pl.owner), d = D.TIERS[t];
    const cost = { ind: d.ind, ore: d.ore, crystal: d.crystal }, pop = tierPop(state, pl, t);
    const queued = pl.queue.some(q => q.kind === 'tier');
    return { tier: t, cost, pop, queued, popOk: pl.pop >= pop, possible: !queued && pl.pop >= pop, affordable: canAfford(f, cost) };
  }
  // Voll beladene Kolonieschiffe einer Flotte
  const loadedOf = fl => Math.min((fl && fl.loaded) || 0, (fl && fl.ships.colony) || 0);
  // Landungsschiffe, die ihre Truppen schon abgesetzt haben (füllen sich an einer eigenen Welt wieder auf)
  const spentOf = (fl, c) => Math.min((fl && fl.spent && fl.spent[c]) || 0, (fl && fl.ships[c]) || 0);
  function queuedLevel(pl, bId) {
    return bl(pl, bId) + pl.queue.filter(q => q.kind === 'building' && q.id === bId).length;
  }
  function buildingOption(state, pl, bId) {
    const f = faction(state, pl.owner);
    const def = D.BUILDINGS[bId];
    const target = queuedLevel(pl, bId) + 1;
    const pf = (1 - tfx(f, 'buildCost')) * patentMult(state, f, 'building', bId);
    const c0 = def.cost(target), cost = { ind: Math.round(c0.ind * pf), ore: Math.round(c0.ore * pf), crystal: Math.round(c0.crystal * pf) };
    let reqOk = reqMet(f, def.req) && invented(f, 'building', bId) && (!ST.Home || bl(pl, bId) > 0 || ST.Home.introduced(f, bId));
    if (def.neutron && (!isNeutron(state, pl) || bl(pl, 'lab') < 2)) reqOk = false;
    // Planetenstufe begrenzt die Gebäudestufe (eingeplanter Ausbau zählt schon mit)
    const tierNeed = target <= def.max && target > D.tierCap(queuedTier(pl)) ? target - 1 : 0;
    if (tierNeed) reqOk = false;
    return { id: bId, target, cost, maxed: target > def.max, reqOk, req: def.req, affordable: canAfford(f, cost), neutronOnly: !!def.neutron, tierNeed };
  }
  function shipOption(state, pl, cls, load) {
    const f = faction(state, pl.owner);
    const s = D.SHIPS[cls];
    const ld = cls === 'colony' ? D.COLONY_LOAD[load === 'full' ? 'full' : 'light'] : null;
    const cut = (s.civil ? (cls === 'colony' ? perk(f, 'colonyCost', state) + (ST.Home ? ST.Home.colonyCut(f) : 0) : 0) : perk(f, 'warCost', state)) + D.yardBonus(bl(pl, 'shipyard')).cost;
    const pm = (1 - cut) * patentMult(state, f, 'ship', cls);
    const cost = { ind: Math.round(s.ind * pm), ore: Math.round(s.ore * pm) + (ld ? ld.ore : 0), crystal: Math.round(s.crystal * pm) + (ld ? ld.crystal : 0) };
    // Siedler kommen von der Bauwelt: dort muss mindestens 1 Mio. bleiben
    // Truppen ebenso: jede Bodentruppe ist ein Teil der Bevölkerung (Transporter 1 Mio.)
    const crew = ld ? ld.pop : troopPop(cls);
    const popNeed = crew ? crew + 1 : 0, popShort = crew ? pl.pop < popNeed : false;
    const forgeOk = !s.forge || bl(pl, 'forge') > 0;
    const yardNeed = D.yardLevel(cls), yardOk = bl(pl, 'shipyard') >= yardNeed;
    // Ruhiger Aufbau: ein Kolonieschiff nach dem anderen, und erst wenn die jüngste Kolonie gewachsen ist
    const colonyWait = cls === 'colony' && ST.Home ? ST.Home.colonyWait(state, f, pl) : null;
    const guardBlock = yardGuarded(state, pl);
    return { id: cls, cost, reqOk: reqMet(f, s.req) && invented(f, 'ship', cls) && yardOk && forgeOk && !colonyWait && !popShort && !guardBlock, guardBlock, req: s.req, affordable: canAfford(f, cost), forgeMissing: !forgeOk,
      yardNeed, yardMissing: bl(pl, 'shipyard') > 0 && !yardOk, colonyWait, load: ld ? (load === 'full' ? 'full' : 'light') : null, settlers: crew, popNeed, popShort };
  }
  function pauseGovernor(pl, q) {
    if (pl.governor && pl.owner === 0 && laneOf(pl, q) === 0) pl.governor.paused = true;
  }
  function enqueue(state, pl, kind, id, load, automated = false) {
    if (!enqueueOrder(state, pl, kind, id, load)) return false;
    const q = pl.queue[pl.queue.length - 1];
    if (automated) q.automated = true;
    else pauseGovernor(pl, q);
    return true;
  }
  function enqueueOrder(state, pl, kind, id, load) {
    const f = faction(state, pl.owner);
    if (kind === 'tier') {
      const o = tierOption(state, pl);
      if (!o || !o.possible || !o.affordable) return false;
      const wait = payMaterials(state, f, pl, o.cost);
      pl.queue.push({ kind, id: 'tier', level: o.tier, progress: 0, cost: o.cost, wait: wait ? D.TRANSIT_TURNS : 0 });
      return true;
    }
    if (kind === 'dig') {
      const o = digOption(state, pl);
      if (!o || !o.possible || !o.affordable) return false;
      const wait = payMaterials(state, f, pl, o.cost);
      pl.queue.push({ kind, id: 'dig', level: pl.ruin.stage + 1, progress: 0, cost: o.cost, wait: wait ? D.TRANSIT_TURNS : 0 });
      return true;
    }
    if (kind === 'chamber') {
      const o = ST.Home && ST.Home.chamberOption(state, pl);
      if (!o || !o.possible || !o.affordable) return false;
      const wait = payMaterials(state, f, pl, o.cost);
      pl.queue.push({ kind, id: 'chamber', level: o.stage, progress: 0, cost: o.cost, wait: wait ? D.TRANSIT_TURNS : 0 });
      return true;
    }
    if (kind === 'wonder') {
      const o = wonderOption(state, pl);
      if (!o || o.id !== id || !o.possible || !o.affordable) return false;
      const wait = payMaterials(state, f, pl, o.cost);
      pl.queue.push({ kind, id, level: 1, progress: 0, cost: Object.assign({}, o.cost), wait: wait ? D.TRANSIT_TURNS : 0 });
      return true;
    }
    if (kind === 'project') {
      const o = projectOption(state, pl, id);
      if (!o.reqOk || !o.possible || !o.affordable) return false;
      const wait = payMaterials(state, f, pl, o.cost);
      pl.queue.push({ kind, id, level: 1, progress: 0, cost: o.cost, wait: wait ? D.TRANSIT_TURNS : 0 });
      return true;
    }
    const opt = kind === 'building' ? buildingOption(state, pl, id) : shipOption(state, pl, id, load);
    if (!opt.reqOk || opt.maxed || !opt.affordable) return false;
    const wait = payMaterials(state, f, pl, opt.cost);
    pl.queue.push({ kind, id, level: opt.target, progress: 0, cost: opt.cost, wait: wait ? D.TRANSIT_TURNS : 0 });
    // Siedler steigen gleich ein und fehlen der Bauwelt (beim Abbruch kehren sie zurück)
    if (opt.settlers) { const q = pl.queue[pl.queue.length - 1]; if (opt.load) q.load = opt.load; q.settlers = opt.settlers; pl.pop = Math.max(0.5, pl.pop - opt.settlers); }
    if (kind === 'ship' && ST.Home) ST.Home.useSeedPlan(f, id);
    return true;
  }
  function dequeue(state, pl, idx) {
    const f = faction(state, pl.owner);
    const q = pl.queue[idx]; if (!q) return;
    pauseGovernor(pl, q);
    // Rohstoffe zurück, Bauleistung verfällt; höhere Stufen desselben Gebäudes ebenfalls entfernen
    const removed = q.kind === 'building' ? pl.queue.filter(x => x.kind === 'building' && x.id === q.id && x.level >= q.level) : [q];
    syncStores(state, f);
    for (const r of removed) { f.ore += r.cost.ore || 0; f.crystal += r.cost.crystal || 0; pl.store.ore += r.cost.ore || 0; pl.store.crystal += r.cost.crystal || 0; if (r.settlers) pl.pop += r.settlers; }
    // Ausbau abgebrochen: darauf wartende höhere Gebäudestufen bleiben, sind aber erst nach erneutem Ausbau baubar
    pl.queue = pl.queue.filter(x => !removed.includes(x));
  }
  // Bauliste umsortieren: einen Auftrag eine Stelle nach vorn; Fortschritt bleibt am Auftrag.
  // Stufen desselben Gebäudes behalten ihre Reihenfolge (Stufe 3 nie vor Stufe 2)
  // Bauschlangen: 0 = Bauwerke, Projekte, Kammer usw.; 1 = Schiffe, sobald der Planet eine Werft hat
  const twoLanes = pl => bl(pl, 'shipyard') > 0;
  const laneOf = (pl, q) => (twoLanes(pl) && q.kind === 'ship' ? 1 : 0);
  const lanes = pl => (twoLanes(pl) ? [0, 1] : [0]);
  const laneHead = (pl, lane) => pl.queue.find(q => laneOf(pl, q) === (lane || 0)) || null;
  // Vorgänger in derselben Schlange
  function prevInLane(pl, idx) { const a = pl.queue[idx]; if (!a) return -1; for (let i = idx - 1; i >= 0; i--) if (laneOf(pl, pl.queue[i]) === laneOf(pl, a)) return i; return -1; }
  function canQueueUp(pl, idx) {
    const j = prevInLane(pl, idx), a = pl.queue[idx], b = pl.queue[j];
    return !!(a && b && !(a.kind === 'building' && b.kind === 'building' && a.id === b.id));
  }
  function queueUp(state, pl, idx) {
    if (!canQueueUp(pl, idx)) return false;
    pauseGovernor(pl, pl.queue[idx]);
    const q = pl.queue, j = prevInLane(pl, idx); [q[j], q[idx]] = [q[idx], q[j]];
    return true;
  }
  function rushCost(q) { return Math.ceil((q.cost.ind - q.progress) * 2); }
  // Sofort fertigstellen: den vordersten Auftrag einer Schlange
  function rush(state, pl, lane) {
    const f = faction(state, pl.owner); const q = laneHead(pl, lane);
    if (!q) return false;
    const c = rushCost(q); if (f.credits < c) return false;
    pauseGovernor(pl, q);
    f.credits -= c; q.progress = q.cost.ind; q.rushed = true;
    return true;
  }

  // ---------- Lager pro Planet ----------
  // Erz und Kristall liegen dort, wo sie gefördert werden. Die Summe aller Lager ist der Reichsvorrat (f.ore, f.crystal).
  // Fehlt einem Planeten Material für einen Auftrag, wird es automatisch von anderen Welten gebracht:
  // das dauert TRANSIT_TURNS Runden, mit Raumhafen am Zielplanet oder der Erfindung Logistiknetz geht es sofort.
  const RES = ['ore', 'crystal'];
  function takeFrom(list, k, amt) {
    for (const p of list.slice().sort((a, b) => b.store[k] - a.store[k])) { if (amt <= 1e-9) break; const t = Math.min(p.store[k], amt); p.store[k] -= t; amt -= t; }
    return amt;
  }
  function syncStores(state, f) {
    const mine = state.planets.filter(p => p.owner === f.id);
    for (const p of state.planets) if (p.owner == null && p.store) p.store = null;
    balanceStores(mine, f);
  }
  // Die Vorschau nutzt den gleichen Abgleich wie eine Bestellung, ohne Lager anzutasten.
  function storeSnapshot(state, f) {
    const mine = state.planets.filter(p => p.owner === f.id)
      .map(p => ({ id: p.id, store: p.store && { ...p.store } }));
    balanceStores(mine, f);
    return new Map(mine.map(p => [p.id, p.store]));
  }
  function balanceStores(mine, f) {
    if (!mine.length) return;
    for (const p of mine) if (!p.store) p.store = { ore: 0, crystal: 0 };
    const cap = mine.find(p => p.id === f.home) || mine[0];
    for (const k of RES) {
      const diff = (f[k] || 0) - mine.reduce((a, p) => a + p.store[k], 0);
      if (diff > 1e-6) cap.store[k] += diff; else if (diff < -1e-6) takeFrom(mine, k, -diff);
    }
  }
  // Lagergrenze je Rohstoff: wächst mit der Planetengröße, jede Stufe Lagerhalle verdoppelt die Grundmenge
  const storeCap = (state, pl) => (40 + 20 * pl.size) * (1 + ebl(pl, 'depot')) + (pl.home ? 100 : 0);
  // Volle Lager geben ihren Überschuss an Welten mit freiem Platz ab; verloren geht nur, was im ganzen Reich keinen Platz hat
  function overflowStores(state, f) {
    syncStores(state, f);
    const mine = state.planets.filter(p => p.owner === f.id);
    const lost = { ore: 0, crystal: 0 };
    for (const k of RES) {
      let extra = 0;
      for (const p of mine) { const c = storeCap(state, p); if (p.store[k] > c) { extra += p.store[k] - c; p.store[k] = c; } }
      if (extra <= 1e-6) continue;
      for (const p of mine.slice().sort((a, b) => (storeCap(state, b) - b.store[k]) - (storeCap(state, a) - a.store[k]))) {
        if (extra <= 1e-6) break; const room = Math.max(0, storeCap(state, p) - p.store[k]); const t = Math.min(room, extra); p.store[k] += t; extra -= t;
      }
      if (extra > 1e-6) { lost[k] = extra; f[k] -= extra; }
    }
    if (lost.ore + lost.crystal >= 1) message(state, f.id, 'msgStoreFull', { ore: Math.round(lost.ore), crystal: Math.round(lost.crystal) });
    return lost;
  }
  const instantTransport = (state, pl) => tfx(faction(state, pl.owner), 'logistics') > 0 || bl(pl, 'spaceport') > 0;
  // Was ein Auftrag an Transport bräuchte: 'local' | 'instant' | 'delay'
  function transportInfo(state, pl, cost) {
    if (pl.owner == null) return 'local';
    syncStores(state, faction(state, pl.owner));
    const st = pl.store || { ore: 0, crystal: 0 };
    const short = RES.some(k => (cost[k] || 0) > st[k] + 1e-6);
    return !short ? 'local' : instantTransport(state, pl) ? 'instant' : 'delay';
  }
  // Bezahlt Erz/Kristall zuerst aus dem eigenen Lager, den Rest aus den anderen Welten; liefert true, wenn Transportzeit nötig ist
  function payMaterials(state, f, pl, cost) {
    syncStores(state, f);
    const mine = state.planets.filter(p => p.owner === f.id && p !== pl);
    let moved = false;
    for (const k of RES) {
      const need = cost[k] || 0; if (!need) continue;
      const local = Math.min(pl.store[k], need); pl.store[k] -= local;
      if (need - local > 1e-6) { moved = true; takeFrom(mine, k, need - local); }
      f[k] -= need;
    }
    return moved && !instantTransport(state, pl);
  }

  // ---------- Kolonisieren, Invasion, Bombardement ----------
  function colonize(state, fl, pl, lightColony = false) {
    if (!fl.ships.colony || fl.systemId !== pl.systemId || !canColonize(state, fl.owner, pl)) return false;
    // Ladung: voll beladene Schiffe bringen mehr Siedler und einen Startvorrat mit
    const full = loadedOf(fl) > 0 && (!lightColony || loadedOf(fl) === fl.ships.colony);
    const load = D.COLONY_LOAD[full ? 'full' : 'light'];
    delete fl.colonyTarget;
    if (full) fl.loaded--;
    fl.ships.colony--; if (!fl.ships.colony) delete fl.ships.colony;
    if (fl.loaded > (fl.ships.colony || 0)) fl.loaded = fl.ships.colony || 0;
    delete pl.governor;
    Object.assign(pl, { owner: fl.owner, pop: load.pop, morale: 75, buildings: {}, queue: [], def: 0, dmg: {}, tier: 1 }); focusDirty(state);
    const fc = faction(state, fl.owner);
    pl.store = { ore: load.ore, crystal: load.crystal }; fc.ore += load.ore; fc.crystal += load.crystal;
    pl.alloc = { farm: 0.4, mine: 0.25, industry: 0.25, research: 0.1 };
    assignNewWorld(fc, pl);
    removeEmptyFleets(state);
    const f = faction(state, fl.owner); f.lastColony = pl.id;
    message(state, fl.owner, full ? 'msgColonizedFull' : 'msgColonized', { planet: pl.name, n: load.pop, ore: load.ore, crystal: load.crystal }, { planetId: pl.id });
    updateExploration(state, f);
    return true;
  }
  function hostile(state, a, b) { return a !== b && a != null && b != null && state.diplo[a][b] === 'war'; }
  function enemyArmedInSystem(state, fid, sysId) {
    return state.fleets.some(f => f.systemId === sysId && hostile(state, fid, f.owner) && fleetArmed(f));
  }
  function fleetTroops(fl) { return Object.entries(fl.ships).reduce((a, [c, n]) => a + (D.SHIPS[c].troops || 0) * (n - spentOf(fl, c)), 0); }
  const troopPop = cls => (D.SHIPS[cls].troops || 0) * D.GROUND.popPerTroop;
  // Belagerung: bewaffnete feindliche Schiffe im System (nicht ausweichend) verhindern, dass sich die Planetenabwehr wieder auflädt
  function besieged(state, pl) {
    return pl.owner != null && state.fleets.some(f => f.systemId === pl.systemId && f.stance !== 'evade' && hostile(state, pl.owner, f.owner) && fleetArmed(f));
  }
  // Was einer Invasion durch Volk fid noch fehlt (leer = möglich, sobald eine Flotte mit Truppen im System steht)
  function invasionNeeds(state, fid, pl) {
    const need = [];
    if (pl.def > 0) need.push(['def', Math.ceil(pl.def)]);
    if (pl.missiles > 0) need.push(['mis', pl.missiles]);
    if (enemyArmedInSystem(state, fid, pl.systemId)) need.push(['ships']);
    if (!state.fleets.some(f => f.owner === fid && f.systemId === pl.systemId && fleetTroops(f) > 0)) need.push(['troops']);
    return need;
  }
  function invasionPossible(state, fl, pl) {
    return fl.systemId === pl.systemId && fleetTroops(fl) > 0 && hostile(state, fl.owner, pl.owner) &&
      pl.def <= 0 && !(pl.missiles > 0) && !enemyArmedInSystem(state, fl.owner, pl.systemId) && !(pl.ground && pl.ground.owner !== fl.owner);
  }
  function bombardPossible(state, fl, pl) {
    return fl.systemId === pl.systemId && fleetArmed(fl) && hostile(state, fl.owner, pl.owner) &&
      pl.def <= 0 && !(pl.missiles > 0) && !enemyArmedInSystem(state, fl.owner, pl.systemId);
  }
  function troopMult(state, fid) { const f = faction(state, fid); return techMult(state, fid).atk * (1 + 0.05 * lvl(f, 'psi')) * (1 + tfx(f, 'troops') + perk(f, 'troops', state)); }
  function invadeStrength(state, fl) { return fleetTroops(fl) * troopMult(state, fl.owner); }
  // ---------- Bodenkampf: Brückenkopf über mehrere Runden ----------
  // Landen setzt die Truppen ab (Transporter gehen mit hinunter, Landungsschiffe bleiben leer im Orbit).
  // Am Rundenende kämpfen beide Seiten: jede verliert 15–55 % der gegnerischen Stärke. Nachschub landet automatisch.
  // Ohne eigene Kriegsschiffe im System (Versorgung abgeschnitten) verlieren die Truppen zusätzlich 30 % je Runde.
  function groundDefense(state, pl) { return Math.max(0, planetTroops(state, pl) - (pl.hurt || 0)); }
  function groundSupplied(state, pl, fid) {
    return state.fleets.some(f => f.owner === fid && f.systemId === pl.systemId && fleetArmed(f)) && !enemyArmedInSystem(state, fid, pl.systemId);
  }
  // Siegchance per Simulation mit festem Zufall (gleiches Bild bei jedem Aufruf); extra = zusätzliche Truppen, die landen würden
  function groundChance(state, pl, fid, extra) {
    const G0 = D.GROUND, att0 = (pl.ground && pl.ground.owner === fid ? pl.ground.troops : 0) + (extra || 0), def0 = groundDefense(state, pl);
    if (att0 <= 0) return 0; if (def0 <= 0) return 1;
    const cut = groundSupplied(state, pl, fid) ? 0 : G0.cutOff;
    let seed = 12345, wins = 0; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 120; k++) {
      let a = att0, d = def0;
      for (let i = 0; i < 12 && a > 0.05 && d > 0; i++) {
        const la = d * (G0.lossMin + r() * (G0.lossMax - G0.lossMin)) + a * cut, ld = a * (G0.lossMin + r() * (G0.lossMax - G0.lossMin));
        a -= la; d -= ld;
      }
      if (d <= 0 && a > 0.05) wins++;
    }
    return wins / 120;
  }
  // Truppen einer Flotte absetzen; gibt die gelandete Stärke zurück
  function landTroops(state, fl, pl) {
    const n = invadeStrength(state, fl);
    for (const c of Object.keys(fl.ships)) {
      if (!D.SHIPS[c].troops) continue;
      if (D.SHIPS[c].consumed) delete fl.ships[c];
      else { fl.spent = fl.spent || {}; fl.spent[c] = fl.ships[c]; }
    }
    removeEmptyFleets(state);
    const g = pl.ground || (pl.ground = { owner: fl.owner, troops: 0, landed: 0, lostA: 0, lostD: 0, rounds: 0, t: state.turn, def0: groundDefense(state, pl) });
    g.troops += n; g.landed += n;
    return n;
  }
  function invade(state, fl, pl) {
    if (!invasionPossible(state, fl, pl)) return null;
    const fresh = !pl.ground;
    const n = landTroops(state, fl, pl);
    const chance = groundChance(state, pl, fl.owner);
    if (fresh) {
      message(state, fl.owner, 'msgGroundLandedOwn', { planet: pl.name, n: +n.toFixed(1), d: +groundDefense(state, pl).toFixed(1), c: Math.round(chance * 100) }, { planetId: pl.id, other: pl.owner });
      message(state, pl.owner, 'msgGroundLanded', { planet: pl.name, by: faction(state, fl.owner).name, n: +n.toFixed(1), d: +groundDefense(state, pl).toFixed(1) }, { planetId: pl.id, other: fl.owner, att: +n.toFixed(1), def: +groundDefense(state, pl).toFixed(1) });
    }
    return { landed: n, chance, troops: pl.ground.troops, def: groundDefense(state, pl), fresh };
  }
  function conquer(state, pl, fid, g) {
    const prevOwner = pl.owner;
    delete pl.governor;
    focusDirty(state); pl.owner = fid; pl.pop = Math.max(0.5, pl.pop * 0.85); pl.morale = 25; pl.queue = []; pl.def = 0; pl.missiles = 0; pl.hurt = 0;
    assignNewWorld(faction(state, fid), pl);
    // Der Besitzer kann erst nach diesem Wirtschaftslauf handeln.
    pl.conqueredTurn = state.turn;
    // Überlebende Truppen bleiben und zählen als Einwohner
    const settle = Math.max(0, g.troops) / troopMult(state, fid) * D.GROUND.popPerTroop;
    pl.pop += settle;
    if (pl.buildings.barracks) pl.buildings.barracks = Math.max(0, pl.buildings.barracks - 1);
    pl.home = false;
    // Kriegsschäden: der neue Besitzer übernimmt eine angeschlagene Welt
    pl.dmg = {}; damageBuildings(state, pl, 2);
    delete pl.ground;
    if (fid === 0 && state.stats) state.stats.conquered++;
    message(state, fid, 'msgInvadeWin', { planet: pl.name, n: g.rounds, s: +settle.toFixed(1) }, { planetId: pl.id, other: prevOwner, att: +g.landed.toFixed(1), def: +g.def0.toFixed(1), lost: +g.lostA.toFixed(1) });
    message(state, prevOwner, 'msgPlanetLost', { planet: pl.name, by: faction(state, fid).name }, { planetId: pl.id, other: fid });
    adjustAttitude(state, prevOwner, fid, -25);
    deed(state, fid, 'conquest', prevOwner, pl.systemId, pl.name);
    checkElimination(state, prevOwner);
    updateExploration(state, faction(state, fid));
  }
  // Am Rundenende: Nachschub landen, eine Runde Bodenkampf, leere Landungsschiffe auffüllen, Garnisonen erholen sich
  function groundTick(state) {
    const G0 = D.GROUND;
    for (const pl of state.planets) {
      const g = pl.ground;
      if (!g) {
        if (pl.hurt > 0) pl.hurt = Math.max(0, pl.hurt - Math.max(1, planetTroops(state, pl) * 0.2));
        continue;
      }
      if (pl.owner == null || !hostile(state, g.owner, pl.owner) || !faction(state, g.owner).alive) {
        message(state, g.owner, 'msgGroundEnded', { planet: pl.name }, { planetId: pl.id });
        delete pl.ground; continue;
      }
      // Nachschub: Truppen eigener Flotten im System landen von selbst
      for (const fl of state.fleets.filter(f => f.owner === g.owner && f.systemId === pl.systemId && fleetTroops(f) > 0)) {
        if (invasionPossible(state, fl, pl)) { const n = landTroops(state, fl, pl); message(state, g.owner, 'msgGroundReinforced', { planet: pl.name, n: +n.toFixed(1) }, { planetId: pl.id }); }
      }
      const supplied = groundSupplied(state, pl, g.owner);
      const att = g.troops, def = groundDefense(state, pl);
      const la = def * (G0.lossMin + rand(state) * (G0.lossMax - G0.lossMin)) + (supplied ? 0 : att * G0.cutOff);
      const ld = Math.min(def, att * (G0.lossMin + rand(state) * (G0.lossMax - G0.lossMin)));
      g.troops = Math.max(0, att - la); g.lostA += Math.min(att, la); g.lostD += ld; g.rounds++;
      pl.hurt = (pl.hurt || 0) + ld;
      // Kämpfe in den Städten kosten auch Zivilisten und drücken die Stimmung
      pl.pop = Math.max(0.5, pl.pop - ld * G0.popPerTroop * 0.5);
      pl.morale = Math.max(0, pl.morale - 4);
      g.supplied = supplied;
      if (groundDefense(state, pl) <= 0.05 && g.troops > 0.05) { conquer(state, pl, g.owner, g); continue; }
      if (g.troops <= 0.05) {
        const dmg = damageBuildings(state, pl, 1, ['barracks']);
        delete pl.ground;
        message(state, g.owner, 'msgInvadeFail', { planet: pl.name, n: g.rounds }, { planetId: pl.id, other: pl.owner });
        message(state, pl.owner, 'msgInvadeRepelled', { planet: pl.name }, { planetId: pl.id, other: g.owner, att: +g.landed.toFixed(1), def: +g.def0.toFixed(1), dmg });
        continue;
      }
      const c = Math.round(groundChance(state, pl, g.owner) * 100);
      message(state, g.owner, supplied ? 'msgGroundRound' : 'msgGroundCut', { planet: pl.name, a: +g.troops.toFixed(1), d: +groundDefense(state, pl).toFixed(1), c }, { planetId: pl.id });
      message(state, pl.owner, 'msgGroundRoundDef', { planet: pl.name, a: +g.troops.toFixed(1), d: +groundDefense(state, pl).toFixed(1) }, { planetId: pl.id, other: g.owner });
    }
    // Leere Landungsschiffe nehmen an einer eigenen Welt neue Truppen an Bord (kostet dort Einwohner)
    for (const fl of state.fleets) {
      if (!fl.spent || fl.systemId == null) continue;
      const home = state.systems[fl.systemId].planets.map(id => state.planets[id]).filter(p => p.owner === fl.owner).sort((a, b) => b.pop - a.pop)[0];
      if (!home) continue;
      for (const c of Object.keys(fl.spent)) {
        let k = spentOf(fl, c);
        while (k > 0 && home.pop - troopPop(c) >= 1) { home.pop -= troopPop(c); k--; }
        fl.spent[c] = k; if (!k) delete fl.spent[c];
      }
      if (!Object.keys(fl.spent).length) delete fl.spent;
    }
  }
  // Seuchenangriff mit einem Sporenschiff: kostet Bevölkerung und Moral, stoppt Wachstum
  function plaguePossible(state, fl, pl) {
    return fl.systemId === pl.systemId && (fl.ships.sporeship || 0) > 0 && hostile(state, fl.owner, pl.owner) && !enemyArmedInSystem(state, fl.owner, pl.systemId);
  }
  function plague(state, fl, pl) {
    if (!plaguePossible(state, fl, pl)) return false;
    fl.ships.sporeship--; if (!fl.ships.sporeship) delete fl.ships.sporeship;
    removeEmptyFleets(state);
    const resist = Math.min(0.6, 0.07 * lvl(faction(state, pl.owner), 'bio')) + (ebl(pl, 'shield') ? 0.25 : 0);
    const vac = tfx(faction(state, pl.owner), 'plagueRes');
    const lost = pl.pop * 0.35 * (1 - resist) * (1 - vac);
    pl.pop = Math.max(0.3, pl.pop - lost);
    pl.morale = Math.max(0, pl.morale - 20);
    pl.plague = vac ? 2 : 4;
    adjustAttitude(state, pl.owner, fl.owner, -35);
    deed(state, fl.owner, 'plague', pl.owner, pl.systemId, pl.name);
    message(state, pl.owner, 'msgPlagued', { planet: pl.name, by: faction(state, fl.owner).name }, { planetId: pl.id });
    message(state, fl.owner, 'msgPlagueDone', { planet: pl.name, n: Math.round(lost * 10) / 10 });
    return { lost };
  }
  // Kunstwelt verankern: wird in einem System zu einem eigenen kleinen Planeten
  function anchorPossible(state, fl) {
    return fl.systemId != null && (fl.ships.citadel || 0) > 0 && state.systems[fl.systemId].planets.length < 5 && !enemyArmedInSystem(state, fl.owner, fl.systemId);
  }
  function anchor(state, fl) {
    if (!anchorPossible(state, fl)) return null;
    const sys = state.systems[fl.systemId];
    fl.ships.citadel--; if (!fl.ships.citadel) delete fl.ships.citadel;
    const pl = addPlanet(state, sys, 'asteroid', 3);
    Object.assign(pl, { owner: fl.owner, pop: 2, morale: 80, artificial: true, rich: 0, missiles: 12, name: sys.name + ' Ω' });
    assignNewWorld(faction(state, fl.owner), pl);
    pl.buildings = { shipyard: 1, battery: 3, shield: 2 }; focusDirty(state);
    pl.def = maxDef(state, pl);
    removeEmptyFleets(state);
    message(state, fl.owner, 'msgAnchored', { planet: pl.name }, { planetId: pl.id });
    updateExploration(state, faction(state, fl.owner));
    return pl;
  }
  // Abwehrraketen mit Frachtern oder Transportern verlegen
  function cargoCap(fl) { return Object.entries(fl.ships).reduce((a, [c, n]) => a + (D.SHIPS[c].cargo || 0) * n, 0); }
  function loadMissiles(state, fl, pl) {
    if (fl.systemId !== pl.systemId || pl.owner !== fl.owner) return 0;
    const n = Math.min(pl.missiles || 0, cargoCap(fl) - (fl.cargo || 0));
    if (n <= 0) return 0;
    pl.missiles -= n; fl.cargo = (fl.cargo || 0) + n; return n;
  }
  function unloadMissiles(state, fl, pl) {
    if (fl.systemId !== pl.systemId || pl.owner !== fl.owner || !fl.cargo) return 0;
    const n = Math.min(fl.cargo, maxMissiles(state, pl) - (pl.missiles || 0));
    if (n <= 0) return 0;
    pl.missiles = (pl.missiles || 0) + n; fl.cargo -= n; return n;
  }

  // ---------- Gebäudeschäden nach Angriffen ----------
  // Ein beschädigtes Gebäude arbeitet eine Stufe schwächer und repariert sich in DAMAGE_TURNS Runden von selbst.
  // Gegen Credits geht es sofort. Werft und Schmiede bleiben verschont, damit niemand ganz ohne Schiffbau dasteht.
  const DAMAGE_TURNS = 4;
  const NO_DAMAGE = ['shipyard', 'forge'];
  function damaged(pl) { return pl.dmg ? Object.keys(pl.dmg).filter(b => pl.dmg[b] > 0 && bl(pl, b) > 0) : []; }
  // n Gebäude beschädigen, bevorzugt aus prefer (z. B. Abwehr), sonst zufällig; gibt die Liste der getroffenen zurück
  function damageBuildings(state, pl, n, prefer) {
    const hit = [];
    pl.dmg = pl.dmg || {};
    const free = b => bl(pl, b) > 0 && !NO_DAMAGE.includes(b) && !(pl.dmg[b] > 0) && !hit.includes(b);
    for (let i = 0; i < n; i++) {
      const pref = (prefer || []).filter(free);
      const pool = pref.length ? pref : Object.keys(pl.buildings).filter(free);
      if (!pool.length) break;
      const b = pick(state, pool);
      pl.dmg[b] = DAMAGE_TURNS; hit.push(b);
    }
    // Schon beschädigte Gebäude nicht doppelt bestrafen, aber die Reparatur beginnt von vorn
    if (!hit.length) for (const b of damaged(pl)) pl.dmg[b] = DAMAGE_TURNS;
    pl.def = Math.min(pl.def, maxDef(state, pl));
    pl.missiles = Math.min(pl.missiles || 0, maxMissiles(state, pl));
    return hit;
  }
  // Sofortreparatur: richtet sich nach Bauwert des Gebäudes und Einkommen, anteilig nach der verbleibenden Zeit
  function repairCost(state, pl) {
    const empire = state.planets.reduce((a, p) => a + (p.owner === pl.owner ? planetYield(state, p).credits : 0), 0);
    let c = 0;
    for (const b of damaged(pl)) {
      const k = D.BUILDINGS[b].cost(bl(pl, b));
      c += Math.max((k.ind + k.ore + k.crystal) * 0.5, empire * 1.2) * pl.dmg[b] / DAMAGE_TURNS;
    }
    return Math.ceil(c / 5) * 5;
  }
  function repair(state, pl) {
    const f = faction(state, pl.owner);
    if (!damaged(pl).length) return false;
    const c = repairCost(state, pl);
    if (f.credits < c) return false;
    f.credits -= c; pl.dmg = {};
    return c;
  }
  function tickDamage(state, pl) {
    if (!pl.dmg) return;
    const done = [];
    for (const b of Object.keys(pl.dmg)) { pl.dmg[b]--; if (!(pl.dmg[b] > 0) || !bl(pl, b)) { if (bl(pl, b)) done.push(b); delete pl.dmg[b]; } }
    if (done.length) message(state, pl.owner, 'msgRepaired', { planet: pl.name, list: done.join(',') }, { planetId: pl.id, repaired: done });
  }

  function bombard(state, fl, pl) {
    if (!bombardPossible(state, fl, pl)) return false;
    const lost = pl.pop * 0.3 * (1 + tfx(faction(state, fl.owner), 'bombard'));
    pl.pop = Math.max(0.3, pl.pop - lost);
    const bs = Object.keys(pl.buildings).filter(k => pl.buildings[k] > 0 && k !== 'shipyard');
    let hit = null;
    if (bs.length) { hit = pick(state, bs); pl.buildings[hit]--; focusDirty(state); if (pl.dmg && !pl.buildings[hit]) delete pl.dmg[hit]; }
    const dmg = damageBuildings(state, pl, 2);
    pl.morale = Math.max(0, pl.morale - 20);
    adjustAttitude(state, pl.owner, fl.owner, -30);
    deed(state, fl.owner, 'bombard', pl.owner, pl.systemId, pl.name);
    message(state, pl.owner, 'msgBombarded', { planet: pl.name, by: faction(state, fl.owner).name }, { planetId: pl.id, other: fl.owner, lost: +lost.toFixed(1), hit, dmg });
    message(state, fl.owner, 'msgBombardDone', { planet: pl.name });
    return { lost, hit, dmg };
  }

  function checkElimination(state, fid) {
    const f = faction(state, fid);
    if (!f.alive) return;
    const hasPlanet = state.planets.some(p => p.owner === fid);
    const hasColony = state.fleets.some(fl => fl.owner === fid && fl.ships.colony);
    if (!hasPlanet && !hasColony) {
      f.alive = false;
      delete f.deliveries;
      state.fleets = state.fleets.filter(fl => fl.owner !== fid);
      for (const o of state.factions) if (o.id !== fid) message(state, o.id, 'msgEliminated', { name: f.name }, { other: fid });
    }
  }

  // ---------- Diplomatie ----------
  function adjustAttitude(state, a, b, v) {
    if (a == null || b == null || a === b) return;
    state.attitude[a][b] = Math.max(-100, Math.min(100, (state.attitude[a][b] || 0) + v));
  }
  function setRelation(state, a, b, rel) {
    state.diplo[a][b] = rel; state.diplo[b][a] = rel;
    // Ein Vertrag ersetzt noch offene Gegenangebote zum selben Verhältnis.
    state.proposals=state.proposals.filter(p=>!(['ceasefire','peace','alliance'].includes(p.type) &&
      ((p.from===a && p.to===b) || (p.from===b && p.to===a))));
    if (rel!=='ceasefire' && state.ceasefire) delete state.ceasefire[key(a,b)];
    if (rel==='war' || rel==='ceasefire') ST.Embassy?.breakTreaty(state,a,b);
    if (rel === 'ceasefire') { state.ceasefire = state.ceasefire || {}; state.ceasefire[key(a, b)] = state.turn + 10; }
  }
  const key = (a, b) => Math.min(a, b) + '-' + Math.max(a, b);
  function strength(state, fid) {
    let p = 0;
    for (const fl of state.fleets) if (fl.owner === fid) p += fleetPower(state, fl);
    for (const pl of state.planets) if (pl.owner === fid) p += pl.pop * 3 + maxDef(state, pl) * 0.3;
    return p;
  }
  // Nahrungsausgleich im Reich: Planeten mit Überschuss geben ab (20 % Transportverlust), hungernde Welten erhalten.
  // Liefert je Planet die Änderung der Nahrungsbilanz (+ Einfuhr, − Ausfuhr).
  function foodSupply(state, fid) {
    const rows = [];
    for (const pl of state.planets) if (pl.owner === fid) { const y = planetYield(state, pl); rows.push({ id: pl.id, bal: y.food - y.foodNeed }); }
    const out = {};
    const pool = rows.reduce((a, r) => a + Math.max(0, r.bal), 0) * 0.8;
    const need = rows.reduce((a, r) => a + Math.max(0, -r.bal), 0);
    if (!pool || !need) return out;
    const k = Math.min(1, pool / need), used = need * k / 0.8;
    const share = used / (pool / 0.8);
    for (const r of rows) out[r.id] = r.bal < 0 ? -r.bal * k : -r.bal * share;
    return out;
  }
  // Stärke eines anderen Volks, wie fid sie kennt: sichtbare Flotten, erkundete Planeten, Unbekanntes vorsichtig geschätzt
  function knownStrength(state, fid, oid) {
    const f = faction(state, fid);
    let p = 0;
    for (const fl of state.fleets) if (fl.owner === oid && isVisible(state, fid, fl)) p += fleetPower(state, fl);
    for (const pl of state.planets) if (pl.owner === oid && f.explored.includes(pl.systemId)) p += pl.pop * 3 + maxDef(state, pl) * 0.3;
    return p * 1.25;
  }
  // KI entscheidet über einen Vorschlag; why nennt den ausschlaggebenden Grund (für die Antwort des Gesandten)
  function aiDecide(state, aiId, fromId, type) {
    const att = state.attitude[aiId][fromId] || 0;
    const ratio = knownStrength(state, aiId, fromId) / Math.max(1, strength(state, aiId));
    const p = faction(state, aiId).personality;
    if (isFeud(state, aiId, fromId)) return { ok: false, why: 'feud' };
    // Wer in einem Pakt gegen den Anfragenden steht, verhandelt nicht, solange der Pakt hält
    if (type !== 'trade' && pactAgainst(state, fromId).some(k => k.members.includes(aiId))) return { ok: false, why: 'pact' };
    const st = traitOf(state, aiId, 'stance');
    const stanceMod = { peaceful: 20, isolationist: type === 'alliance' ? -25 : 5, defensive: 5, aggressive: type === 'ceasefire' ? -5 : -20, xenophobic: type === 'ceasefire' ? -15 : -35 }[st] || 0;
    // Kluge Fronten: Waffenruhe an einer Nebenfront ist willkommen, wenn ohnehin anderswo Krieg herrscht
    const me = faction(state, aiId);
    const otherWars = state.factions.filter(o => o.alive && o.id !== aiId && o.id !== fromId && me.contacts.includes(o.id) && state.diplo[aiId][o.id] === 'war').length;
    const cur = state.diplo[aiId][fromId];
    if (type === 'alliance' && cur !== 'peace') return { ok: false, why: 'peace' };
    const parts = { att, power: (ratio - 1) * 40, trade: p === 'trader' ? 15 : 0, stance: stanceMod, front: type === 'ceasefire' && otherWars > 0 && me.aiFocus !== fromId ? 30 : 0, war: type === 'peace' && cur === 'war' ? -15 : 0 };
    const score = Object.values(parts).reduce((a, b) => a + b, 0);
    const need = { ceasefire: -10, peace: 10, alliance: 45, trade: 0 }[type];
    const ok = score >= need;
    // Ausschlaggebend: bei Zusage der stärkste Grund dafür, bei Absage der stärkste dagegen (sonst: es reicht knapp nicht)
    const keys = Object.keys(parts).sort((a, b) => ok ? parts[b] - parts[a] : parts[a] - parts[b]);
    const why = ok ? (parts[keys[0]] > 0 ? keys[0] : 'need') : (parts[keys[0]] < 0 ? keys[0] : 'need');
    return { ok, why, n: Math.round(att) };
  }
  function aiConsider(state, aiId, fromId, type) { return aiDecide(state, aiId, fromId, type).ok; }
  // Persönlichkeit eines Volks (für den Spieler leer)
  function traitOf(state, fid, k) { const f = faction(state, fid); return f.traits ? f.traits[k] : null; }
  // Erzfeindschaft: Krieg mit tiefstem Ansehen, keine Verhandlungen mehr
  function isFeud(state, a, b) { return state.diplo[a][b] === 'war' && Math.min(state.attitude[a][b] || 0, state.attitude[b][a] || 0) <= -60; }
  function propose(state, from, to, type) {
    if (type === 'war') { declareWar(state, from, to); return { accepted: true, delta: -40 }; }
    const toF = faction(state, to);
    if (toF.isHuman) {
      state.proposals.push({ from, to, type, turn: state.turn });
      return { pending: true };
    }
    const d = aiDecide(state, to, from, type), ok = d.ok;
    if (ok) {
      setRelation(state, from, to, type);
      adjustAttitude(state, to, from, 10);
    } else adjustAttitude(state, to, from, -3);
    return { accepted: ok, why: d.why, n: d.n, delta: ok ? 10 : -3 };
  }
  function answerProposal(state, idx, accept) {
    const p = state.proposals[idx]; if (!p) return;
    state.proposals.splice(idx, 1);
    if (['call', 'aid', 'pact'].includes(p.type) && !proposalValid(state, p)) return { ok: false, stale: true };
    if (p.type === 'call') return callResult(state, p.to, p.from, p.against, accept);
    if (p.type === 'aid') return aidResult(state, p.from, p.to, p.against, p.price, accept);
    if (p.type === 'pact') return pactJoin(state, p.pact, p.to, accept);
    if (accept) { setRelation(state, p.from, p.to, p.type); adjustAttitude(state, p.from, p.to, 10); }
    else adjustAttitude(state, p.from, p.to, -8);
  }

  // ---------- Echo, Beistand und Pakte: wie andere Völker auf Kriegstaten reagieren ----------
  // Grundwert je Tat (Haltung der Zuschauer zum Täter), Gewicht für die Bedrohung, Faktoren nach Nähe und Haltung
  const ECHO = {
    base: { conquest: -8, plague: -10, bombard: -5, breach: -12, war: -3, battle: -2 },
    threat: { conquest: 1, plague: 0.6, bombard: 0.3, breach: 0.5 },
    prox: { near: 1.5, mid: 1, far: 0.4 },
    stance: { peaceful: 1.3, defensive: 1, isolationist: 0.6, aggressive: 0.5, xenophobic: 1.2 },
    calmCost: 4, calmTurns: 3, pactTurns: 15, pactNeed: 2.5, pactCool: 10, threatTurns: 25, callCool: 20, aidCool: 25, aidChance: 0.1, propTurns: 4,
  };
  function homeSysOf(state, fid) {
    const f = faction(state, fid), hp = f.home != null ? state.planets[f.home] : null;
    if (hp && hp.owner === fid) return hp.systemId;
    const pl = state.planets.find(p => p.owner === fid);
    return pl ? pl.systemId : null;
  }
  // Wie nah liegt ein System bei einem Volk: near (in Flottenreichweite), mid (doppelte), sonst far
  function proximity(state, fid, sysId) {
    if (sysId == null) return 'mid';
    const sys = state.systems[sysId], r = fleetRange(state, fid);
    let d = 1e9;
    for (const pl of state.planets) if (pl.owner === fid) { const o = state.systems[pl.systemId]; d = Math.min(d, dist(o, sys)); }
    return d <= r ? 'near' : d <= r * 2 ? 'mid' : 'far';
  }
  function attLog(state, o, a, e) {
    state.attLog = state.attLog || {};
    const k = o + '-' + a, cur = state.attLog[k];
    if (cur && cur.t === e.t && cur.k === e.k) { cur.d += e.d; cur.n = (cur.n || 1) + 1; } else state.attLog[k] = e;
  }
  // Eine Kriegstat: alle Völker, die den Täter kennen, ändern ihre Haltung, stärker je näher; Feinde des Opfers freuen sich
  function deed(state, actor, kind, victim, sysId, planet) {
    if (actor == null || actor < 0 || victim == null || victim < 0 || actor === victim) return;
    const base = ECHO.base[kind]; if (!base) return;
    if (sysId == null) sysId = homeSysOf(state, victim);
    state.deeds = state.deeds || [];
    if (ECHO.threat[kind]) {
      state.deeds.push({ t: state.turn, a: actor, k: kind, v: victim, sys: sysId, pl: planet || null });
      if (state.deeds.length > 120) state.deeds.splice(0, state.deeds.length - 120);
      if (kind === 'conquest') for (const k of pactAgainst(state, actor)) k.last = state.turn;
    }
    const voices = {};
    for (const o of state.factions) {
      if (!o.alive || o.isHuman || o.id === actor || o.id === victim || !o.contacts.includes(actor)) continue;
      const px = proximity(state, o.id, sysId);
      if (kind === 'battle' && px !== 'near') continue;
      const rv = state.diplo[o.id][victim], ra = state.diplo[o.id][actor];
      let d = base * ECHO.prox[px] * (ECHO.stance[traitOf(state, o.id, 'stance')] || 1);
      if (rv === 'war') d = -d * 0.6;
      else if (rv === 'alliance') d *= 2;
      else if (rv === 'peace') d *= 1.2;
      if (ra === 'alliance' && d < 0) d *= 0.5;
      d = Math.round(d);
      if (!d) continue;
      adjustAttitude(state, o.id, actor, d);
      voices[o.id] = d;
      attLog(state, o.id, actor, { t: state.turn, d, k: kind, pl: planet || null, v: victim });
    }
    // Größere Taten bleiben als Echo stehen: Brief an den Täter, Beschwichtigen möglich
    if (ECHO.threat[kind] && Object.keys(voices).length) {
      state.echo = state.echo || {};
      const list = state.echo[actor] = state.echo[actor] || [];
      let rec = list[list.length - 1];
      if (!rec || rec.t !== state.turn) { rec = { t: state.turn, deeds: [], v: {}, calmed: 0, mailed: 0 }; list.push(rec); if (list.length > 4) list.shift(); }
      if (rec.deeds.length < 6) rec.deeds.push({ k: kind, v: victim, pl: planet || null, sys: sysId });
      for (const [id, d] of Object.entries(voices)) rec.v[id] = (rec.v[id] || 0) + d;
    }
    if (kind === 'conquest' || kind === 'plague' || kind === 'bombard') callAllies(state, victim, actor);
  }
  const echoNeg = r => Object.values(r.v).reduce((a, d) => a + (d < 0 ? -d : 0), 0);
  const calmCostOf = r => Math.round(echoNeg(r) * ECHO.calmCost / 5) * 5;
  // Offene Echos, die sich noch beschwichtigen lassen
  function echoOpen(state, fid) {
    const list = (state.echo && state.echo[fid]) || [];
    return list.filter(r => !r.calmed && state.turn - r.t <= ECHO.calmTurns && calmCostOf(r) > 0);
  }
  // Beschwichtigen: Geschenke an die verärgerten Höfe, die Hälfte des Ärgers ist vergessen
  function calm(state, fid, rec) {
    const f = faction(state, fid), c = calmCostOf(rec);
    if (!rec || rec.calmed || !c || f.credits < c || state.turn - rec.t > ECHO.calmTurns) return false;
    f.credits -= c; rec.calmed = state.turn;
    for (const [id, d] of Object.entries(rec.v)) if (d < 0 && faction(state, +id).alive) { const n = Math.ceil(-d / 2); adjustAttitude(state, +id, fid, n); attLog(state, +id, fid, { t: state.turn, d: n, k: 'calm' }); }
    return c;
  }
  // Bedrohung: Eroberungen und andere Taten eines Volks in den letzten Runden, gewichtet nach Nähe zum Betrachter
  function threatOf(state, oid, actor) {
    // Eine laufende Serie vereint bereits kämpfende Gegner über die normalen Paktregeln.
    let t = state.supremacy && state.supremacy.leader === actor && hostile(state, oid, actor) ? ECHO.pactNeed : 0;
    for (const x of state.deeds || []) {
      if (x.a !== actor || state.turn - x.t > ECHO.threatTurns) continue;
      const w = ECHO.threat[x.k] || 0; if (!w) continue;
      if (x.v === oid) { t += w * 1.5; continue; }
      const px = proximity(state, oid, x.sys);
      t += w * (px === 'near' ? 1 : px === 'mid' ? 0.5 : 0);
    }
    return t;
  }
  const pactAgainst = (state, x) => (state.pacts || []).filter(k => k.vs === x);
  const pactOf = (state, fid) => (state.pacts || []).filter(k => k.members.includes(fid));
  function pactVs(state, fid) { const k = pactOf(state, fid)[0]; return k ? k.vs : null; }
  // Kriegserklärung; why: Grund (ally, aid, pact), dann ohne Echo, weil sie einem anderen beisteht
  function declareWar(state, from, to, why, ref) {
    if (state.diplo[from][to] === 'war') return false;
    const treaty = ['peace', 'alliance'].includes(state.diplo[from][to]);
    setRelation(state, from, to, 'war');
    adjustAttitude(state, to, from, why ? -20 : -40);
    if (!why) deed(state, from, treaty ? 'breach' : 'war', to, null);
    message(state, to, 'msgWarDeclared', { name: faction(state, from).name }, Object.assign({ other: from }, why ? { why, ref } : {}));
    if (why !== 'pact' && why !== 'ally') callAllies(state, to, from);
    return true;
  }
  // Bündnispflicht: wird ein Volk angegriffen, fragt es seine Verbündeten um Beistand
  function callAllies(state, a, x) {
    if (a == null || x == null || a < 0 || x < 0 || !faction(state, a).alive) return;
    state.calls = state.calls || {};
    for (const b of state.factions) {
      if (!b.alive || b.id === a || b.id === x || state.diplo[b.id][a] !== 'alliance' || state.diplo[b.id][x] === 'war') continue;
      const key = b.id + ':' + a + ':' + x;
      if (state.calls[key] != null && state.turn - state.calls[key] < ECHO.callCool) continue;
      state.calls[key] = state.turn;
      if (b.isHuman) { if (!state.proposals.some(p => p.type === 'call' && p.to === b.id && p.from === a && p.against === x)) state.proposals.push({ from: a, to: b.id, type: 'call', against: x, turn: state.turn }); }
      else callResult(state, b.id, a, x, callDecide(state, b.id, a, x).ok);
    }
  }
  // Tritt b an der Seite von a gegen x in den Krieg? why nennt den Ausschlag
  function callDecide(state, b, a, x) {
    const myS = strength(state, b), xs = Math.max(1, knownStrength(state, b, x));
    const otherWars = state.factions.some(o => o.alive && ![a, b, x].includes(o.id) && faction(state, b).contacts.includes(o.id) && state.diplo[b][o.id] === 'war');
    const st = traitOf(state, b, 'stance');
    const parts = { att: (state.attitude[b][a] || 0) * 0.5, power: Math.max(-25, Math.min(25, (myS / xs - 1) * 25)), stance: { aggressive: 15, xenophobic: 5, defensive: 5, peaceful: -15, isolationist: -20 }[st] || 0, grudge: (state.attitude[b][x] || 0) < -20 ? 10 : 0, front: otherWars ? -20 : 0, cost: -15 };
    const score = Object.values(parts).reduce((s, v) => s + v, 0), ok = score >= 0;
    const keys = Object.keys(parts).filter(k => k !== 'cost').sort((p, q) => ok ? parts[q] - parts[p] : parts[p] - parts[q]);
    return { ok, why: keys[0] };
  }
  // Folgen einer Antwort auf den Ruf um Beistand (b antwortet a, Gegner x)
  function callResult(state, b, a, x, ok) {
    const B = faction(state, b), A = faction(state, a), X = faction(state, x);
    if (!B.alive || !A.alive || !X.alive) return { ok: false };
    if (ok) {
      declareWar(state, b, x, 'ally', a);
      adjustAttitude(state, a, b, 10); attLog(state, a, b, { t: state.turn, d: 10, k: 'helped', v: x });
      message(state, a, 'msgAllyJoined', { name: B.name, enemy: X.name }, { other: b, enemy: x });
      return { ok: true };
    }
    adjustAttitude(state, a, b, -15); attLog(state, a, b, { t: state.turn, d: -15, k: 'refused', v: x });
    // Ein Volk, das im Stich gelassen wurde, kündigt das Bündnis, wenn das Vertrauen nicht mehr reicht
    const broke = !A.isHuman && state.diplo[a][b] === 'alliance' && (state.attitude[a][b] || 0) < 40;
    if (broke) setRelation(state, a, b, 'peace');
    message(state, a, 'msgAllyRefused', { name: B.name, enemy: X.name }, { other: b, enemy: x, why: B.isHuman ? null : callDecide(state, b, a, x).why });
    if (broke) message(state, b, 'msgAllyBroke', { name: A.name, enemy: X.name }, { other: a });
    return { ok: false, broke };
  }
  // Waffenhilfe gegen Bezahlung: b tritt an der Seite von a gegen x in den Krieg
  function aidPrice(state, b) { const n = state.planets.filter(p => p.owner === b).length; return Math.max(60, Math.min(300, Math.round(n * 15 / 10) * 10)); }
  function aidResult(state, b, a, x, price, ok) {
    const A = faction(state, a), B = faction(state, b), X = faction(state, x);
    if (!A.alive || !B.alive || !X.alive) return { ok: false };
    if (ok && A.credits >= price && state.diplo[b][x] !== 'war') {
      A.credits -= price; B.credits += price;
      declareWar(state, b, x, 'aid', a);
      adjustAttitude(state, b, a, 5); attLog(state, b, a, { t: state.turn, d: 5, k: 'aidYes', v: x });
      message(state, a, 'msgAidJoined', { name: B.name, enemy: X.name, n: price }, { other: b, enemy: x });
      return { ok: true };
    }
    adjustAttitude(state, b, a, -3); attLog(state, b, a, { t: state.turn, d: -3, k: 'aidNo', v: x });
    return { ok: false };
  }
  // Pakt gründen: die Mitglieder legen ihre Streitigkeiten bei und erklären dem Bedroher gemeinsam den Krieg
  function formPact(state, x, members) {
    state.pacts = state.pacts || [];
    const k = { id: (state.pactSeq = (state.pactSeq || 0) + 1), vs: x, members: members.slice(), t: state.turn, last: state.turn };
    state.pacts.push(k);
    for (const a of members) for (const b of members) if (a !== b) { if (state.diplo[a][b] === 'war') setRelation(state, a, b, 'ceasefire'); adjustAttitude(state, a, b, 10); }
    for (const a of members) declareWar(state, a, x, 'pact', k.id);
    const list = members.map(id => faction(state, id).name).join(', ');
    message(state, x, 'msgPactVs', { list }, { pact: k.id, members: members.slice() });
    for (const o of state.factions) if (o.alive && o.id !== x && !members.includes(o.id) && o.contacts.includes(x)) {
      message(state, o.id, 'msgPactFormed', { list, name: faction(state, x).name }, { pact: k.id, other: x });
      if (o.isHuman && state.diplo[o.id][x] !== 'alliance' && threatOf(state, o.id, x) >= 1) state.proposals.push({ from: members[0], to: o.id, type: 'pact', against: x, pact: k.id, turn: state.turn });
    }
    return k;
  }
  function pactJoin(state, pid, fid, accept) {
    const k = (state.pacts || []).find(q => q.id === pid);
    if (!k || !accept || k.members.includes(fid) || !faction(state, k.vs).alive) return { ok: false };
    for (const m of k.members) { if (state.diplo[fid][m] === 'war') setRelation(state, fid, m, 'ceasefire'); adjustAttitude(state, m, fid, 10); attLog(state, m, fid, { t: state.turn, d: 10, k: 'pact', v: k.vs }); }
    k.members.push(fid);
    declareWar(state, fid, k.vs, 'pact', k.id);
    for (const m of k.members) if (m !== fid) message(state, m, 'msgPactJoined', { name: faction(state, fid).name, enemy: faction(state, k.vs).name }, { other: fid });
    message(state, k.vs, 'msgPactJoinedVs', { name: faction(state, fid).name }, { other: fid });
    return { ok: true };
  }
  // Wer tritt einem Pakt bei: Einzelgänger nur bei großer Bedrohung
  function joinsPact(state, oid, x, t) {
    const st = traitOf(state, oid, 'stance');
    if (st === 'isolationist' && t < ECHO.pactNeed * 1.6) return false;
    return true;
  }
  // Gilt ein Vorschlag noch (Lage kann sich geändert haben)?
  function proposalValid(state, p) {
    const F = id => faction(state, id);
    if (p.type === 'call') return F(p.from).alive && F(p.against).alive && state.diplo[p.from][p.against] === 'war' && state.diplo[p.to][p.from] === 'alliance' && state.diplo[p.to][p.against] !== 'war';
    if (p.type === 'aid') return F(p.from).alive && F(p.against).alive && state.diplo[p.to][p.against] === 'war' && state.diplo[p.from][p.against] !== 'war';
    if (p.type === 'pact') { const k = (state.pacts || []).find(q => q.id === p.pact); return !!k && F(k.vs).alive && !k.members.includes(p.to); }
    return F(p.from).alive;
  }
  // Jede Runde: Pakte bilden, wachsen und zerfallen; Waffenhilfe anbieten; alte Anfragen verfallen
  function diploTick(state) {
    state.pacts = state.pacts || []; state.pactCool = state.pactCool || {}; state.aidSeen = state.aidSeen || {};
    const alive = state.factions.filter(f => f.alive);
    // Anfragen: ungültige fallen weg, unbeantwortete Rufe um Beistand gelten nach einigen Runden als Absage
    state.proposals = state.proposals.filter(p => {
      if (!['call', 'aid', 'pact'].includes(p.type)) return true;
      if (!proposalValid(state, p)) return false;
      if (state.turn - p.turn < ECHO.propTurns) return true;
      if (p.type === 'call') callResult(state, p.to, p.from, p.against, false);
      return false;
    });
    // Bestehende Pakte: wer Frieden schließt, tritt aus; nach langer Ruhe zerfällt der Pakt
    for (const k of state.pacts.slice()) {
      k.members = k.members.filter(m => faction(state, m).alive && state.diplo[m][k.vs] === 'war');
      const end = !faction(state, k.vs).alive || k.members.length < 1 || state.turn - k.last >= ECHO.pactTurns;
      if (!end) continue;
      state.pacts.splice(state.pacts.indexOf(k), 1);
      state.pactCool[k.vs] = state.turn + ECHO.pactCool;
      const list = k.members.map(id => faction(state, id).name).join(', ');
      if (faction(state, k.vs).alive) message(state, k.vs, 'msgPactEndVs', { list, n: ECHO.pactTurns }, { other: k.vs });
      for (const id of k.members) message(state, id, 'msgPactEnd', { name: faction(state, k.vs).name }, { other: k.vs });
    }
    for (const x of alive) {
      const cand = alive.filter(o => o.id !== x.id && !o.isHuman && o.contacts.includes(x.id) && state.diplo[o.id][x.id] !== 'alliance' && !pactOf(state, o.id).length)
        .map(o => ({ id: o.id, t: threatOf(state, o.id, x.id) })).filter(c => c.t >= ECHO.pactNeed && joinsPact(state, c.id, x.id, c.t))
        .sort((p, q) => q.t - p.t);
      const k = pactAgainst(state, x.id)[0];
      if (k) {
        // Weitere bedrohte Völker schließen sich an
        for (const c of cand) if (!k.members.some(m => isFeud(state, m, c.id))) pactJoin(state, k.id, c.id, true);
        continue;
      }
      if ((state.pactCool[x.id] || 0) > state.turn) continue;
      // Gründer dürfen nicht in Erzfeindschaft miteinander liegen
      const members = [];
      for (const c of cand) if (!members.some(m => isFeud(state, m, c.id))) members.push(c.id);
      if (members.length >= 2) formPact(state, x.id, members);
    }
    // Feind meines Feindes: ein Volk, das den Gegner nicht leiden kann, bietet gegen Bezahlung Waffenhilfe an
    for (const a of alive) for (const x of alive) {
      if (a.id === x.id || state.diplo[a.id][x.id] !== 'war' || !a.contacts.includes(x.id)) continue;
      for (const b of alive) {
        if (b.isHuman || b.id === a.id || b.id === x.id || !b.contacts.includes(a.id) || !b.contacts.includes(x.id)) continue;
        const rbx = state.diplo[b.id][x.id], rba = state.diplo[b.id][a.id];
        if (rbx === 'war' || rbx === 'alliance' || rba === 'war' || rba === 'alliance') continue;
        if ((state.attitude[b.id][x.id] || 0) > -30 || (state.attitude[b.id][a.id] || 0) < 0) continue;
        if (proximity(state, b.id, homeSysOf(state, x.id)) === 'far') continue;
        const key = b.id + ':' + a.id + ':' + x.id;
        if (state.aidSeen[key] != null && state.turn - state.aidSeen[key] < ECHO.aidCool) continue;
        if (rand(state) >= ECHO.aidChance) continue;
        state.aidSeen[key] = state.turn;
        const price = aidPrice(state, b.id);
        if (a.isHuman) { if (!state.proposals.some(p => p.type === 'aid' && p.to === a.id)) state.proposals.push({ from: b.id, to: a.id, type: 'aid', against: x.id, price, turn: state.turn }); }
        else aidResult(state, b.id, a.id, x.id, price, a.credits >= price * 2);
      }
    }
  }

  // ---------- Nachrichten ----------
  function message(state, fid, key, params, extra) {
    if (fid == null) return;
    state.msgSeq = (state.msgSeq || 0) + 1;
    state.messages.push(Object.assign({ turn: state.turn, fid, key, params: params || {}, seq: state.msgSeq }, extra || {}));
    if (state.messages.length > 600) state.messages.splice(0, state.messages.length - 600);
  }

  // ---------- Rundenwirtschaft (nachdem alle gezogen haben) ----------
  const HYPNOSIS_MORALE = 35;
  function processEconomy(state) {
    for (const f of state.factions) {
      if (!f.alive) continue;
      const totals = factionTotals(state, f.id);
      f.credits += totals.credits - totals.upkeep;
      syncStores(state, f);
      f.ore += totals.ore; f.crystal += totals.crystal;
      for (const pl of state.planets) if (pl.owner === f.id) { const yy = planetYield(state, pl); pl.store.ore += yy.ore; pl.store.crystal += yy.crystal; }
      if (f.deliveries?.length) ST.Supply.receive(state, f);
      overflowStores(state, f);
      if (f.credits < 0) {
        for (const pl of state.planets) if (pl.owner === f.id) pl.morale = Math.max(0, pl.morale - 5);
        message(state, f.id, 'msgBankrupt', {});
        f.credits = 0;
      }
      // Forschung
      const r = f.research;
      redirectResearch(state, f);
      if (r.current && lvl(f, r.current) < D.TECH_MAX && canResearch(f, r.current)) {
        r.progress += totals.research;
        const cost = D.techCost(lvl(f, r.current));
        if (r.progress >= cost) {
          r.progress -= cost;
          r.levels[r.current]++;
          r.justDone = true;
          message(state, f.id, 'msgResearchDone', { branch: r.current, level: r.levels[r.current] }, { tech: r.current });
          if (ST.Home) ST.Home.grantColonyShip(state, f);
          if (lvl(f, r.current) >= D.TECH_MAX) r.current = D.TECH_BRANCHES.find(b => lvl(f, b) < D.TECH_MAX) || null;
          for (const pl of state.planets) if (pl.owner === f.id) pl.def = Math.min(maxDef(state, pl), pl.def);
          redirectResearch(state, f);
        }
      }
      rollDiscoveries(state, f);
    }
    // Nahrungsversorgung: Überschüsse fließen im Reich zu hungernden Welten
    const supply = {};
    for (const f of state.factions) if (f.alive) Object.assign(supply, foodSupply(state, f.id));
    for (const pl of state.planets) {
      if (pl.owner == null) continue;
      const f = faction(state, pl.owner);
      const y = planetYield(state, pl);
      // Bevölkerung
      const mp = maxPop(state, pl);
      const surplus = y.food - y.foodNeed + (supply[pl.id] || 0);
      if (pl.quarantine > 0) pl.quarantine--;
      if (pl.drill > 0) pl.drill--;
      tickDamage(state, pl);
      const settling = pl.settle > 0; if (settling) pl.settle--;
      if (pl.plague > 0) pl.plague--;
      else if (surplus >= 0) { if (!settling) { const gk = (1 + 0.2 * ebl(pl, 'genelab')) * (1 + tfx(f, 'growth') + perk(f, 'growth', state)); pl.pop = Math.min(mp, pl.pop + Math.min((pl.pop * 0.04 + surplus * 0.05 + 0.05) * gk, mp * 0.1 * gk)); } }
      else pl.pop = Math.max(0.2, pl.pop + surplus * 0.15);
      if (pl.pop > mp) pl.pop = Math.max(mp, pl.pop * 0.97);
      // Moral
      const target = 85 - f.taxRate * 110 + ebl(pl, 'spaceport') * 3 + lvl(f, 'psi') * 2 + tfx(f, 'morale') + ebl(pl, 'academy') * 3 + (ebl(pl, 'weather') ? 5 : 0) + ebl(pl, 'arcology') * 3 + (ebl(pl, 'beacon') ? 5 : 0) + focusFx(state, f, 'morale') - (surplus < 0 ? 15 : 0) - (pl.plague > 0 ? 10 : 0);
      pl.morale += Math.sign(target - pl.morale) * Math.min(4, Math.abs(target - pl.morale));
      pl.morale = Math.max(0, Math.min(100, pl.morale));
      if (pl.morale < 15 && !pl.home) message(state, f.id, 'msgUnrest', { planet: pl.name });
      // Abwehr regenerieren
      // Unter Belagerung bleibt die Abwehr unten, sonst wäre eine Invasion nie möglich
      if (!besieged(state, pl)) pl.def = Math.min(maxDef(state, pl), pl.def + maxDef(state, pl) * 0.25);
      // Bauauftrag
      // Zwei Bauschlangen: mit Werft bauen Schiffe in einer eigenen Schlange, beide mit voller Industrie
      for (const lane of lanes(pl)) {
      let ind = y.industry;
      const Q = pl.queue.filter(x => laneOf(pl, x) === lane);
      while (Q.length && ind > 0) {
        const q = Q[0];
        // Ein erwachter Wächter im Orbit sperrt die Werft dieser Welt
        if (q.kind === 'ship' && yardGuarded(state, pl)) break;
        const qm = q.kind === 'ship' ? 1 + 0.25 * ebl(pl, 'dock') + D.yardBonus(bl(pl, 'shipyard')).speed + focusFx(state, f, 'buildSpeed') : 1;
        // Material noch unterwegs: Arbeit beginnt, fertig wird der Auftrag erst nach der Lieferung
        const capInd = q.wait > 0 ? q.cost.ind - 0.01 : q.cost.ind;
        const need = Math.max(0, (capInd - q.progress) / qm);
        const use = Math.min(need, ind);
        q.progress += use * qm; ind -= use;
        if (q.wait > 0) break;
        if (q.progress >= q.cost.ind - 1e-6) {
          Q.shift(); pl.queue.splice(pl.queue.indexOf(q), 1);
          if (q.kind === 'project') {
            if (q.id === 'missiles') pl.missiles = Math.min(maxMissiles(state, pl), (pl.missiles || 0) + D.MISSILE.batch);
            else if (q.id === 'terraform' && D.TERRAFORM[pl.type]) { const from = pl.type; pl.type = D.TERRAFORM[pl.type]; pl.terraformed = (pl.terraformed || 0) + 1; message(state, f.id, 'msgTerraformed', { planet: pl.name, from, to: pl.type }, { planetId: pl.id }); }
            else if (q.id === 'extend') { pl.size = Math.min(D.MAX_SIZE, pl.size + 1); message(state, f.id, 'msgExtended', { planet: pl.name, n: pl.size }, { planetId: pl.id }); }
            else if (q.id === 'probe') { const sys0 = state.systems[pl.systemId], rr = sensorRange(state, f.id) * 2.5; const got = state.systems.filter(sy => dist(sy, sys0) <= rr && chart(state, f, sy.id, 'probe', pl.name, true)); message(state, f.id, got.length ? 'msgProbeFound' : 'msgProbe', { planet: pl.name, n: got.length, systems: got.map(sy => sy.name).join(', ') }, { planetId: pl.id, charted: got.map(sy => sy.id) }); }
            else if (D.PROJECTS[q.id] && D.PROJECTS[q.id].once) { pl.done = pl.done || {}; pl.done[q.id] = state.turn; if (q.id === 'fortress') pl.def = maxDef(state, pl); message(state, f.id, 'msgProjectDone', { planet: pl.name, project: q.id }, { planetId: pl.id }); }
          } else if (q.kind === 'dig') {
            if (pl.ruin) completeDig(state, f, pl);
          } else if (q.kind === 'chamber') {
            if (pl.chamber && ST.Home) ST.Home.completeChamber(state, f, pl);
          } else if (q.kind === 'tier') {
            pl.tier = Math.min(D.TIER_MAX, tier(pl) + 1);
            message(state, f.id, 'msgTierUp', { planet: pl.name, tier: pl.tier, n: D.tierCap(pl.tier) }, { planetId: pl.id, tierUp: pl.tier });
          } else if (q.kind === 'wonder') {
            state.wonders = state.wonders || {};
            state.wonders[q.id] = pl.id; pl.wonder = q.id;
            for (const o of state.factions) if (o.alive) message(state, o.id, o.id === f.id ? 'msgWonderBuilt' : 'msgWonderOther', { planet: pl.name, wonder: q.id, name: f.name }, { planetId: pl.id, wonder: q.id });
          } else if (q.kind === 'building') {
            pl.buildings[q.id] = (pl.buildings[q.id] || 0) + 1; focusDirty(state);
            if (pl.dmg && pl.dmg[q.id]) delete pl.dmg[q.id]; // der Ausbau setzt das Gebäude gleich mit instand
            if (q.id === 'battery') pl.def = Math.min(maxDef(state, pl), pl.def + 40 * techMult(state, pl.owner).def);
            message(state, f.id, 'msgBuilt', { planet: pl.name, building: q.id, level: pl.buildings[q.id] }, { planetId: pl.id });
          } else {
            const nf = addShipsToSystem(state, f.id, pl.systemId, q.id, 1);
            if (q.load === 'full') nf.loaded = loadedOf(nf) + 1;
            if (f.id === 0 && q.id === 'battleship' && state.stats) state.stats.battleshipsBuilt++;
            message(state, f.id, 'msgShipBuilt', { planet: pl.name, ship: q.id }, { planetId: pl.id });
            if (ST.Home) ST.Home.onShipBuilt(state, f, pl, q.id);
          }
        } else break;
      }
      }
      for (const q of pl.queue) if (q.wait > 0) q.wait--;
    }
    checkFocus(state);
    // Waffenstillstände laufen aus
    if (state.ceasefire) for (const [k, t] of Object.entries(state.ceasefire)) {
      if (state.turn >= t) {
        const [a, b] = k.split('-').map(Number);
        if (state.diplo[a][b] === 'ceasefire') {
          setRelation(state, a, b, 'war');
          message(state, a, 'msgCeasefireEnd', { name: faction(state, b).name });
          message(state, b, 'msgCeasefireEnd', { name: faction(state, a).name });
        }
        delete state.ceasefire[k];
      }
    }
    // Ansehen nähert sich langsam 0
    for (const a of state.factions) for (const b of state.factions) if (a.id !== b.id) {
      const v = state.attitude[a.id][b.id];
      state.attitude[a.id][b.id] = v + (v > 0 ? -0.5 : v < 0 ? 0.5 : 0);
      if (['peace', 'alliance'].includes(state.diplo[a.id][b.id])) adjustAttitude(state, a.id, b.id, 0.7);
    }
    // Telepathie: andere Völker fassen langsam Vertrauen
    for (const f of state.factions) if (f.alive && tfx(f, 'attitude') > 0) for (const o of state.factions) if (o.id !== f.id && o.alive) adjustAttitude(state, o.id, f.id, tfx(f, 'attitude'));
    // Hypnose: unzufriedene feindliche Welten in Sensorreichweite laufen gelegentlich über
    for (const f of state.factions) {
      if (!f.alive || !hasTech(f, 'hypnosis')) continue;
      const own = ownedSystems(state, f.id), sr = sensorRange(state, f.id);
      for (const pl of state.planets) {
        if (pl.owner == null || pl.owner === f.id || pl.home || pl.conqueredTurn === state.turn || pl.morale >= HYPNOSIS_MORALE || state.diplo[f.id][pl.owner] !== 'war') continue;
        const sys = state.systems[pl.systemId];
        if (!own.some(o => dist(o, sys) <= sr) || rand(state) >= 0.08) continue;
        const prev = pl.owner;
        delete pl.governor;
        pl.owner = f.id; pl.queue = []; pl.morale = 50; pl.missiles = 0; focusDirty(state);
        assignNewWorld(f, pl);
        message(state, f.id, 'msgDefected', { planet: pl.name });
        message(state, prev, 'msgPlanetDefected', { planet: pl.name, by: f.name }, { planetId: pl.id, other: f.id });
        adjustAttitude(state, prev, f.id, -20);
        checkElimination(state, prev);
      }
    }
    for (const f of state.factions) checkElimination(state, f.id);
    diploTick(state);
  }

  function recordHistory(state) {
    const row = { turn: state.turn, f: {} };
    for (const f of state.factions) {
      if (!f.alive) { row.f[f.id] = null; continue; }
      const t = factionTotals(state, f.id);
      let fleet = 0;
      for (const fl of state.fleets) if (fl.owner === f.id) fleet += fleetPower(state, fl);
      row.f[f.id] = {
        pop: +t.pop.toFixed(1), planets: t.planets, industry: +t.industry.toFixed(1), research: +t.research.toFixed(1),
        credits: +(t.credits - t.upkeep).toFixed(1), fleet: Math.round(fleet), score: score(state, f.id),
      };
    }
    // Besitzverhältnisse aller Planeten (ein Zeichen je Planet) für den Zeitraffer im Finale
    row.o = state.planets.map(p => (p.owner == null ? '.' : String.fromCharCode(48 + p.owner))).join('');
    state.history.push(row);
  }
  function score(state, fid) {
    const f = faction(state, fid);
    let s = 0;
    for (const pl of state.planets) if (pl.owner === fid) s += 10 + pl.pop * 2;
    s += Object.values(f.research.levels).reduce((a, b) => a + b, 0) * 8;
    for (const fl of state.fleets) if (fl.owner === fid) s += fleetPower(state, fl) / 20;
    s += patentScore(state, fid);
    return Math.round(s);
  }

  // Unbesiedelte Planeten und neu verankerte Kunstwelten zählen wie im Standardmodus mit.
  const SUPREMACY = { percent: 80, turns: 10 };
  function supremacyTarget(state) {
    return Math.ceil(state.planets.length * SUPREMACY.percent / 100);
  }
  function checkSupremacy(state, alive) {
    // checkVictory läuft nach dem Rundenwechsel. Erneutes Prüfen (etwa nach Laden) zählt nicht doppelt.
    const prev = state.supremacy;
    if (state.turn <= 1 || prev && prev.turn === state.turn) return state.over;
    const target = supremacyTarget(state);
    const counts = state.factions.map(() => 0);
    for (const pl of state.planets) if (pl.owner != null) counts[pl.owner]++;
    const leader = alive.find(f => counts[f.id] >= target);
    const same = leader && prev && prev.leader === leader.id;
    function announce(key, who) {
      for (const f of alive) message(state, f.id, key, { who: who.name, pct: SUPREMACY.percent });
    }
    if (prev && !same) announce('msgSupremacyLost', faction(state, prev.leader));
    if (!leader) {
      if (prev) delete state.supremacy;
      return null;
    }
    const held = same ? prev.held + 1 : 1;
    state.supremacy = { leader: leader.id, held, turn: state.turn };
    if (!same) announce('msgSupremacyStart', leader);
    if (held >= SUPREMACY.turns) {
      state.over = { result: leader.id === 0 ? 'victory' : 'defeat', reason: 'supremacy', winner: leader.id };
    }
    return state.over;
  }
  function checkVictory(state) {
    const human = state.factions[0];
    const alive = state.factions.filter(f => f.alive);
    if (!human.alive) return (state.over = { result: 'defeat' });
    if (alive.length === 1) return (state.over = { result: 'victory', reason: 'conquest' });
    const goal = state.settings.goal || 'standard';
    if (goal === 'conquest' && state.settings.supremacy) return checkSupremacy(state, alive);
    const owned = state.planets.filter(p => p.owner === 0).length;
    if (goal === 'standard' && owned >= state.planets.length * 0.6) return (state.over = { result: 'victory', reason: 'dominance' });
    if (goal !== 'conquest' && state.turn > state.settings.turnLimit) {
      const best = alive.slice().sort((a, b) => score(state, b.id) - score(state, a.id))[0];
      return (state.over = { result: best.id === 0 ? 'victory' : 'defeat', reason: 'turns' });
    }
    return null;
  }

  // Ältere Spielstände auf den aktuellen Stand bringen
  function migrate(state) {
    for (const f of state.factions) {
      for (const b of D.TECH_BRANCHES) if (f.research.levels[b] == null) f.research.levels[b] = 0;
      if (!f.inv) {
        f.inv = {};
        // bisher Erreichtes gilt als entdeckt
        for (const it of inventionList()) if (reqMet(f, it.req)) f.inv[invKey(it.kind, it.id)] = state.turn;
      }
      // Laborfortschritt: Erfindungen, die nach altem Stand schon liefen, starten bei der Hälfte
      if (!f.invProg) { f.invProg = {}; for (const it of inventionList()) { const k = invKey(it.kind, it.id); if (!f.inv[k] && reqMet(f, it.req)) f.invProg[k] = 0.5; } }
      if (!f.invOrder) f.invOrder = [];
      // Besuchte Systeme: eigene Welten und Standorte eigener Flotten gelten als schon besucht
      if (!f.visited) f.visited = [...new Set([...state.planets.filter(p => p.owner === f.id).map(p => p.systemId), ...state.fleets.filter(fl => fl.owner === f.id && fl.systemId != null).map(fl => fl.systemId)])];
      if (!f.isHuman && !f.traits) { const d = D.FACTIONS.find(x => x.name === f.name); f.traits = d ? Object.assign({}, d.traits) : { strategy: 'industrialist', tactics: 'prudent', stance: 'defensive' }; }
    }
    // Patente: Wer eine Erfindung als Erster gemacht hat, hält sie (ältere Spielstände: nach Runde der Erfindung)
    if (!state.patents) {
      state.patents = {};
      for (const it of inventionList()) {
        const k = invKey(it.kind, it.id); let best = null;
        for (const f of state.factions) { const t = f.inv && f.inv[k]; if (t != null && (best == null || t < best[1])) best = [f.id, t]; }
        if (best) state.patents[k] = best[0];
      }
    }
    // Schwerpunkte: ältere Spielstände übernehmen die Stufen aus den vorhandenen Gebäuden ohne Meldung
    if (state.factions.some(f => !f.focusSeen)) checkFocus(state, true);
    if (ST.Story) ST.Story.migrate(state);
    if (ST.Ithran) ST.Ithran.migrate(state);
    for (const pl of state.planets) { if (pl.rich == null) pl.rich = 0; if (!pl.done) pl.done = {}; if (pl.missiles == null) pl.missiles = pl.owner != null ? Math.min(8, maxMissiles(state, pl)) : 0; }
    return state;
  }

  ST.Game = {
    noteDisc, chart, flushDiscoveries,
    migrate, focusOf, focusFx, focusDirty, checkFocus, inventionList, invented, discoveryChance, inventionInfo, inventionRate, labList, setInventionFocus, labQueue, labSlots, labSlotParts, LAB_PER_SLOT, RANK_SLOT, LAB_FOCUS_COST, focusActive, invToFront, invTier, invTurns, INV_TURNS,
    patentHolder, patentMult, PATENT_CUT, PATENT_PTS, PATENT_MEDALS, MEDAL_PTS, patentKeys, patentMedal, patentScore, licenseFee, rivalsOn, invDef, invKey, hasForge, isNeutron, maxMissiles, projectOption, fleetTroops, plaguePossible, plague,
    anchorPossible, anchor, cargoCap, loadMissiles, unloadMissiles, traitOf, isFeud,
    rand, randInt, pick, dist, newGame, faction, lvl, bl, wonderFx, wonderOption, digOption, ruinArtifact, yardGuarded, techReq, canResearch, redirectResearch, defaultAlloc, setAlloc, researchFinished, workforcePlan, maxPop, LORE_CHAPTERS, techMult, maxDef, planetShield, planetAtk, planetTroops,
    knownStrength, foodSupply, syncStores, storeSnapshot, instantTransport, transportInfo, storeCap, canColonize, planetVisible, tfx, perk, hasTech, invadeStrength, visiblePlanets, planetYield, factionTotals, tradeIncome, fleetPower, fleetSpeed, fleetRange, fleetStars, nextStarXp, fleetWear, failRisk, maintenanceAt, VET_XP, sensorRange, chartRadius, fleetShipCount,
    fleetArmed, ownedSystems, inRange, rangeTest, createFleet, addShipsToSystem, removeEmptyFleets, setDestination, etaTurns,
    splitFleet, mergeFleets, moveFleets, routePreview, setRoute, continueRoutes, updateExploration, isVisible, isExplored, canAfford, reqMet, buildingOption,
    shipOption, tier, queuedTier, tierOption, tierPop, loadedOf, enqueue, dequeue, canQueueUp, queueUp, rush, rushCost, twoLanes, laneOf, lanes, laneHead, colonize, hostile, enemyArmedInSystem, besieged, invasionNeeds, invasionPossible, bombardPossible,
    invade, groundTick, groundChance, groundDefense, groundSupplied, troopPop, spentOf, bombard, damageBuildings, damaged, repairCost, repair, DAMAGE_TURNS, ebl, checkElimination, adjustAttitude, setRelation, deed, declareWar, calm, calmCostOf, echoOpen, threatOf, pactAgainst, pactOf, pactVs, callDecide, aidPrice, proximity, diploTick, proposalValid, ECHO, strength, aiConsider, aiDecide, propose, answerProposal, message,
    processEconomy, recordHistory, score, checkVictory, HYPNOSIS_MORALE, SUPREMACY, supremacyTarget, queuedLevel,
  };
})();
