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
      let detail = '';
      if (['weapons', 'drive', 'defense', 'planetary'].includes(r.reward)) {
        f.research.levels[r.reward] = Math.min(D.TECH_MAX, lvl(f, r.reward) + 1); detail = r.reward;
      } else if (r.reward === 'ship') {
        addShipsToSystem(state, f.id, pl.systemId, 'battleship', 1); addShipsToSystem(state, f.id, pl.systemId, 'cruiser', 1);
      } else { f.ore += 200; f.crystal += 150; }
      message(state, f.id, 'msgDig3', { planet: pl.name, reward: r.reward, branch: detail || undefined }, extra);
    } else if (ST.Story) ST.Story.onDig(state, f, pl);
    else message(state, f.id, 'msgDig1', { planet: pl.name, reward: r.reward }, extra);
  }

  // Empfohlene Arbeitsverteilung: ausgewogen, aber genug Nahrung für die Bevölkerung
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
  function tfx(f, key) {
    if (!f || !f.inv) return 0;
    let v = 0;
    for (const [id, t] of Object.entries(D.TECHS)) if (t.fx[key] && f.inv['tech:' + id]) v += t.fx[key];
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
    const w = pl.pop * moraleMult;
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
    const credits = pl.pop * f.taxRate * 3 * (1 + 0.2 * b('spaceport')) * (1 + wonderFx(state, pl.owner, 'credits') + focusFx(state, f, 'credits'));
    // Schwierigkeit: KI-Völker wirtschaften etwas schwächer oder stärker
    const dk = f.isHuman ? 1 : ({ easy: 0.85, normal: 1, hard: 1.15, brutal: 1.35 }[state.settings.difficulty] || 1);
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
  function inRange(state, fid, sys) {
    const r = fleetRange(state, fid);
    return ownedSystems(state, fid).some(s => dist(s, sys) <= r);
  }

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
    fl.dest = sysId;
    // Herkunft und Abflugrunde merken: die Entdeckungsszene nennt beides
    if (fl.systemId != null) { fl.fromId = fl.systemId; fl.depT = state.turn; }
    return { ok: true, eta: etaTurns(state, fl, sys) };
  }
  function etaTurns(state, fl, sys) { return Math.max(1, Math.ceil(dist(fl, sys) / fleetSpeed(state, fl))); }

  function splitFleet(state, fl, ships) {
    const newFl = createFleet(state, fl.owner, fl.systemId != null ? fl.systemId : fl.fromId, {});
    newFl.x = fl.x; newFl.y = fl.y; newFl.systemId = fl.systemId; newFl.dest = fl.dest; newFl.fromId = fl.fromId; newFl.depT = fl.depT;
    for (const [c, n] of Object.entries(ships)) {
      const k = Math.min(n, fl.ships[c] || 0);
      if (k <= 0) continue;
      // Voll beladene Kolonieschiffe gehen zuerst mit
      if (c === 'colony' && loadedOf(fl) > 0) { const lk = Math.min(k, loadedOf(fl)); fl.loaded -= lk; newFl.loaded = lk; }
      fl.ships[c] -= k; if (!fl.ships[c]) delete fl.ships[c];
      newFl.ships[c] = k;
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
      if (loadedOf(o) > 0) main.loaded = loadedOf(main) + loadedOf(o);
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
      const see = eyes.filter(e => dist(e, s) <= (e.scout ? r * 1.3 : r) * (e.k == null ? 1 : e.k) * 0.8 || (e.x === s.x && e.y === s.y));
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
    const popNeed = ld ? ld.pop + 1 : 0, popShort = ld ? pl.pop < popNeed : false;
    const forgeOk = !s.forge || bl(pl, 'forge') > 0;
    const yardNeed = D.yardLevel(cls), yardOk = bl(pl, 'shipyard') >= yardNeed;
    // Ruhiger Aufbau: ein Kolonieschiff nach dem anderen, und erst wenn die jüngste Kolonie gewachsen ist
    const colonyWait = cls === 'colony' && ST.Home ? ST.Home.colonyWait(state, f, pl) : null;
    return { id: cls, cost, reqOk: reqMet(f, s.req) && invented(f, 'ship', cls) && yardOk && forgeOk && !colonyWait && !popShort, req: s.req, affordable: canAfford(f, cost), forgeMissing: !forgeOk,
      yardNeed, yardMissing: bl(pl, 'shipyard') > 0 && !yardOk, colonyWait, load: ld ? (load === 'full' ? 'full' : 'light') : null, settlers: ld ? ld.pop : 0, popNeed, popShort };
  }
  function enqueue(state, pl, kind, id, load) {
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
    if (opt.settlers) { const q = pl.queue[pl.queue.length - 1]; q.load = opt.load; q.settlers = opt.settlers; pl.pop = Math.max(0.5, pl.pop - opt.settlers); }
    if (kind === 'ship' && ST.Home) ST.Home.useSeedPlan(f, id);
    return true;
  }
  function dequeue(state, pl, idx) {
    const f = faction(state, pl.owner);
    const q = pl.queue[idx]; if (!q) return;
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
    const q = pl.queue, j = prevInLane(pl, idx); [q[j], q[idx]] = [q[idx], q[j]];
    return true;
  }
  function rushCost(q) { return Math.ceil((q.cost.ind - q.progress) * 2); }
  // Sofort fertigstellen: den vordersten Auftrag einer Schlange
  function rush(state, pl, lane) {
    const f = faction(state, pl.owner); const q = laneHead(pl, lane);
    if (!q) return false;
    const c = rushCost(q); if (f.credits < c) return false;
    f.credits -= c; q.progress = q.cost.ind; q.rushed = true;
    return true;
  }

  // ---------- Lager pro Planet ----------
  // Erz und Kristall liegen dort, wo sie gefördert werden. Die Summe aller Lager ist der Reichsvorrat (f.ore, f.crystal).
  // Fehlt einem Planeten Material für einen Auftrag, wird es automatisch von anderen Welten gebracht:
  // das dauert eine Runde, mit Raumhafen am Zielplanet oder der Erfindung Logistiknetz geht es sofort.
  const RES = ['ore', 'crystal'];
  function takeFrom(list, k, amt) {
    for (const p of list.slice().sort((a, b) => b.store[k] - a.store[k])) { if (amt <= 1e-9) break; const t = Math.min(p.store[k], amt); p.store[k] -= t; amt -= t; }
    return amt;
  }
  function syncStores(state, f) {
    const mine = state.planets.filter(p => p.owner === f.id);
    for (const p of state.planets) if (p.owner == null && p.store) p.store = null;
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
  // Bezahlt Erz/Kristall zuerst aus dem eigenen Lager, den Rest aus den anderen Welten; liefert true, wenn eine Runde Transport nötig ist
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
  function colonize(state, fl, pl) {
    if (!fl.ships.colony || fl.systemId !== pl.systemId || !canColonize(state, fl.owner, pl)) return false;
    // Ladung: voll beladene Schiffe bringen mehr Siedler und einen Startvorrat mit
    const full = loadedOf(fl) > 0, load = D.COLONY_LOAD[full ? 'full' : 'light'];
    if (full) fl.loaded--;
    fl.ships.colony--; if (!fl.ships.colony) delete fl.ships.colony;
    if (fl.loaded > (fl.ships.colony || 0)) fl.loaded = fl.ships.colony || 0;
    Object.assign(pl, { owner: fl.owner, pop: load.pop, morale: 75, buildings: {}, queue: [], def: 0, dmg: {}, tier: 1 }); focusDirty(state);
    const fc = faction(state, fl.owner);
    pl.store = { ore: load.ore, crystal: load.crystal }; fc.ore += load.ore; fc.crystal += load.crystal;
    pl.alloc = { farm: 0.4, mine: 0.25, industry: 0.25, research: 0.1 };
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
  function fleetTroops(fl) { return Object.entries(fl.ships).reduce((a, [c, n]) => a + (D.SHIPS[c].troops || 0) * n, 0); }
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
      pl.def <= 0 && !(pl.missiles > 0) && !enemyArmedInSystem(state, fl.owner, pl.systemId);
  }
  function bombardPossible(state, fl, pl) {
    return fl.systemId === pl.systemId && fleetArmed(fl) && hostile(state, fl.owner, pl.owner) &&
      pl.def <= 0 && !(pl.missiles > 0) && !enemyArmedInSystem(state, fl.owner, pl.systemId);
  }
  function invadeStrength(state, fl) { const f = faction(state, fl.owner); return fleetTroops(fl) * techMult(state, fl.owner).atk * (1 + 0.05 * lvl(f, 'psi')) * (1 + tfx(f, 'troops') + perk(f, 'troops', state)); }
  function invade(state, fl, pl) {
    if (!invasionPossible(state, fl, pl)) return null;
    const att = invadeStrength(state, fl);
    const defTroops = planetTroops(state, pl);
    const prevOwner = pl.owner;
    // Transporter landen mit, Landungsschiffe und Leviathane setzen nur ihre Truppen ab
    for (const c of Object.keys(fl.ships)) if (D.SHIPS[c].consumed) delete fl.ships[c];
    removeEmptyFleets(state);
    let result;
    if (att > defTroops) {
      focusDirty(state); pl.owner = fl.owner; pl.pop = Math.max(0.5, pl.pop * 0.7); pl.morale = 25; pl.queue = []; pl.def = 0; pl.missiles = 0;
      if (pl.buildings.barracks) pl.buildings.barracks = Math.max(0, pl.buildings.barracks - 1);
      pl.home = false;
      // Kriegsschäden: der neue Besitzer übernimmt eine angeschlagene Welt
      pl.dmg = {}; damageBuildings(state, pl, 2);
      result = { success: true, att, def: defTroops };
      if (fl.owner === 0 && state.stats) state.stats.conquered++;
      message(state, fl.owner, 'msgInvadeWin', { planet: pl.name }, { planetId: pl.id, other: prevOwner });
      message(state, prevOwner, 'msgPlanetLost', { planet: pl.name, by: faction(state, fl.owner).name }, { planetId: pl.id, other: fl.owner });
      adjustAttitude(state, prevOwner, fl.owner, -25);
      checkElimination(state, prevOwner);
    } else {
      pl.pop = Math.max(0.3, pl.pop - att / 0.5 * 0.3);
      // Bodenkämpfe beschädigen ein Gebäude, bevorzugt die Kaserne
      const dmg = damageBuildings(state, pl, 1, ['barracks']);
      result = { success: false, att, def: defTroops, dmg };
      message(state, fl.owner, 'msgInvadeFail', { planet: pl.name });
      message(state, prevOwner, 'msgInvadeRepelled', { planet: pl.name }, { planetId: pl.id, other: fl.owner, att: +att.toFixed(1), def: +defTroops.toFixed(1), dmg: result.dmg });
    }
    updateExploration(state, faction(state, fl.owner));
    return result;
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
    for (const f of state.factions) if (f.id !== fl.owner) adjustAttitude(state, f.id, fl.owner, f.id === pl.owner ? -35 : -12);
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
    for (const f of state.factions) if (f.id !== fl.owner) adjustAttitude(state, f.id, fl.owner, f.id === pl.owner ? -30 : -10);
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
    if (type === 'war') {
      const wasTreaty = ['peace', 'alliance'].includes(state.diplo[from][to]);
      setRelation(state, from, to, 'war');
      adjustAttitude(state, to, from, -40);
      if (wasTreaty) for (const f of state.factions) if (f.id !== from && f.id !== to) adjustAttitude(state, f.id, from, -15);
      message(state, to, 'msgWarDeclared', { name: faction(state, from).name }, { other: from });
      return { accepted: true, delta: -40 };
    }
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
    if (accept) { setRelation(state, p.from, p.to, p.type); adjustAttitude(state, p.from, p.to, 10); }
    else adjustAttitude(state, p.from, p.to, -8);
  }

  // ---------- Nachrichten ----------
  function message(state, fid, key, params, extra) {
    if (fid == null) return;
    state.msgSeq = (state.msgSeq || 0) + 1;
    state.messages.push(Object.assign({ turn: state.turn, fid, key, params: params || {}, seq: state.msgSeq }, extra || {}));
    if (state.messages.length > 600) state.messages.splice(0, state.messages.length - 600);
  }

  // ---------- Rundenwirtschaft (nachdem alle gezogen haben) ----------
  function processEconomy(state) {
    for (const f of state.factions) {
      if (!f.alive) continue;
      const totals = factionTotals(state, f.id);
      f.credits += totals.credits - totals.upkeep;
      syncStores(state, f);
      f.ore += totals.ore; f.crystal += totals.crystal;
      for (const pl of state.planets) if (pl.owner === f.id) { const yy = planetYield(state, pl); pl.store.ore += yy.ore; pl.store.crystal += yy.crystal; }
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
        if (pl.owner == null || pl.owner === f.id || pl.home || pl.morale >= 35 || state.diplo[f.id][pl.owner] !== 'war') continue;
        const sys = state.systems[pl.systemId];
        if (!own.some(o => dist(o, sys) <= sr) || rand(state) >= 0.08) continue;
        const prev = pl.owner;
        pl.owner = f.id; pl.queue = []; pl.morale = 50; pl.missiles = 0; focusDirty(state);
        message(state, f.id, 'msgDefected', { planet: pl.name });
        message(state, prev, 'msgPlanetDefected', { planet: pl.name, by: f.name }, { planetId: pl.id, other: f.id });
        adjustAttitude(state, prev, f.id, -20);
        checkElimination(state, prev);
      }
    }
    for (const f of state.factions) checkElimination(state, f.id);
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

  function checkVictory(state) {
    const human = state.factions[0];
    const alive = state.factions.filter(f => f.alive);
    if (!human.alive) return (state.over = { result: 'defeat' });
    if (alive.length === 1) return (state.over = { result: 'victory', reason: 'conquest' });
    const goal = state.settings.goal || 'standard';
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
    rand, randInt, pick, dist, newGame, faction, lvl, bl, wonderFx, wonderOption, digOption, techReq, canResearch, redirectResearch, defaultAlloc, maxPop, LORE_CHAPTERS, techMult, maxDef, planetShield, planetAtk, planetTroops,
    knownStrength, foodSupply, syncStores, transportInfo, storeCap, canColonize, planetVisible, tfx, perk, hasTech, invadeStrength, visiblePlanets, planetYield, factionTotals, tradeIncome, fleetPower, fleetSpeed, fleetRange, fleetStars, nextStarXp, fleetWear, failRisk, maintenanceAt, VET_XP, sensorRange, fleetShipCount,
    fleetArmed, ownedSystems, inRange, createFleet, addShipsToSystem, removeEmptyFleets, setDestination, etaTurns,
    splitFleet, mergeFleets, moveFleets, updateExploration, isVisible, isExplored, canAfford, reqMet, buildingOption,
    shipOption, tier, queuedTier, tierOption, tierPop, loadedOf, enqueue, dequeue, canQueueUp, queueUp, rush, rushCost, twoLanes, laneOf, lanes, laneHead, colonize, hostile, enemyArmedInSystem, besieged, invasionNeeds, invasionPossible, bombardPossible,
    invade, bombard, damageBuildings, damaged, repairCost, repair, DAMAGE_TURNS, ebl, checkElimination, adjustAttitude, setRelation, strength, aiConsider, aiDecide, propose, answerProposal, message,
    processEconomy, recordHistory, score, checkVictory, queuedLevel,
  };
})();
