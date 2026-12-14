// Ascendis: Glyph Crown – Die Chronik der Ithraner, zweite Ebene: Splitter, Zwischenspiele, Aufträge, Gerüchte, Relikte und Vorboten.
// Grundregel wie in story.js: Was gefunden wird, gehört der Geschichte aller (jeder kann es lesen), der Vorteil nur dem Finder.
(function () {
  const G = ST.Game, D = ST.DATA;
  const GROUPS = 9, PER = 3;
  // Splitter je Zwischenspiel (nach Hauptkapitel k): Art und Belohnung (slot = Laborplatz, cache = Kristalllager,
  // map = Sternkarte, tech = Laborfortschritt, research = Forschungspunkte, relic:<id> = Relikt)
  const SPLINTERS = [
    ['log', 'cache'], ['prayer', null], ['map', 'map'],
    ['letter', null], ['log', 'research'], ['plan', 'slot'],
    ['song', 'research'], ['log', null], ['map', 'map'],
    ['letter', null], ['log', 'cache'], ['relic', 'relic:choir_shard'],
    ['letter', null], ['letter', 'research'], ['log', 'tech'],
    ['log', null], ['plan', 'slot'], ['map', 'map'],
    ['song', null], ['log', 'research'], ['relic', 'relic:seed_glass'],
    ['log', 'cache'], ['letter', null], ['plan', 'relic:warden_veil'],
    ['song', null], ['letter', 'cache'], ['log', 'tech'],
  ].map(([type, reward], i) => ({ id: 's' + (Math.floor(i / PER) + 1) + '_' + (i % PER + 1), g: Math.floor(i / PER) + 1, type, reward }));

  // Relikte: drei Sammlungen zu je drei Stücken. Jedes Stück wirkt einzeln, eine volle Sammlung deutlich stärker.
  const RELICS = {
    seed_glass: { set: 'garden', fx: { growth: 0.08 } }, rain_stone: { set: 'garden', fx: { food: 0.06 } }, garden_key: { set: 'garden', fx: { growth: 0.06 } },
    choir_shard: { set: 'choir', fx: { research: 0.03 } }, song_bowl: { set: 'choir', fx: { research: 0.03 } }, voice_mask: { set: 'choir', fx: { research: 0.03 } },
    warden_veil: { set: 'warden', fx: { shield: 0.08 } }, sleep_lamp: { set: 'warden', fx: { def: 0.08 } }, seal_fragment: { set: 'warden', fx: { shield: 0.08 } },
  };
  const SETS = { garden: { fx: { growth: 0.2, food: 0.1 } }, choir: { fx: { research: 0.1 } }, warden: { fx: { shield: 0.25, def: 0.15 } } };
  const SET_ORDER = ['garden', 'choir', 'warden'];

  // Aufträge der Chronik: öffnen mit dem genannten Hauptkapitel, wer zuerst erfüllt, bekommt den Vorteil
  const TASKS = {
    measure: { ch: 1, kind: 'research', need: { sensors: 2 }, reward: ['splinter', 'research'] },
    garden: { ch: 2, kind: 'build', b: 'genelab', lv: 1, reward: ['relic:rain_stone'] },
    tribute: { ch: 3, kind: 'deliver', reward: ['slot'] },
    vigil: { ch: 5, kind: 'hold', turns: 3, reward: ['relic:sleep_lamp', 'splinter'] },
    wardshield: { ch: 6, kind: 'build', b: 'shield', lv: 3, reward: ['relic:seal_fragment'] },
    kin: { ch: 7, kind: 'research', need: { bio: 4, psi: 4 }, reward: ['relic:song_bowl', 'research'] },
    listen: { ch: 8, kind: 'buildres', b: 'radar', lv: 1, need: { sensors: 5 }, reward: ['relic:voice_mask', 'slot'] },
  };
  const TASK_ORDER = Object.keys(TASKS);

  // Gerüchte: was angeblich bei einem System zu finden ist
  const RUMOR_KINDS = ['wreck', 'cache', 'relic', 'splinter'];
  const RUMOR_LIFE = 14;
  // Vorboten der Hörenden (Akt III, bis zur Wahl)
  const OMENS = ['static', 'silent', 'whisper'];
  const OMEN_TURNS = 3;

  const rand = s => G.rand(s);
  const pickR = (s, a) => a[Math.floor(rand(s) * a.length)];
  const known = s => (s.story ? s.story.chapters.length : 0);
  const msgAll = (state, key, params, extra) => {
    for (const f of state.factions) if (f.alive) {
      const p = Object.assign({}, params);
      if (p.by != null) { p.name = f.id === p.by || f.contacts.includes(p.by) ? G.faction(state, p.by).name : '?'; p.self = p.by === f.id ? 1 : 0; }
      G.message(state, f.id, key, p, Object.assign({ story: true }, extra));
    }
  };

  // ---------- Aufbau ----------
  function init(state) {
    const it = state.ithran = { splinters: {}, interludes: {}, tasks: {}, rumors: [], relics: {}, echoes: [], omen: null, lastRumor: 0, lastOmen: 0, rumorSeq: 0 };
    const st = state.story;
    const homes = new Set(state.factions.map(f => state.planets[f.home]).filter(Boolean).map(p => p.systemId));
    const used = new Set([...(st ? st.sites.map(x => x.sysId) : []), ...(st ? Object.values(st.missions).map(m => m.sysId) : [])]);
    const pool = state.systems.filter(s => !homes.has(s.id) && !used.has(s.id));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand(state) * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const n = Math.max(4, Math.min(12, Math.round(state.systems.length * 0.2)));
    // Heimatwelt-Epoche: Echos bevorzugt jenseits des anfangs bekannten Himmels
    const near = ST.Home ? ST.Home.SKY.base + 15 : 0, hs = [...homes].map(id => state.systems[id]);
    pool.sort((a, b) => (hs.every(h => G.dist(h, a) > near) ? 0 : 1) - (hs.every(h => G.dist(h, b) > near) ? 0 : 1));
    it.echoes = pool.slice(0, n).map(s => ({ sysId: s.id, by: null }));
    return it;
  }
  function migrate(state) {
    if (state.ithran) return;
    const it = init(state);
    // Aufträge, deren Kapitel schon bekannt ist, sind sofort offen
    for (const id of TASK_ORDER) if (known(state) >= TASKS[id].ch) it.tasks[id] = openTask(state, id);
  }

  // ---------- Splitter ----------
  // Zwischenspiel 9 erzählt die Zeit nach der Wahl: erst lesbar, wenn im Archiv entschieden ist
  const unlocked = state => SPLINTERS.filter(x => x.g <= known(state) && (x.g < GROUPS || (state.story && state.story.choice)));
  function nextSplinter(state) { const it = state.ithran; return unlocked(state).find(x => !it.splinters[x.id]); }
  // Ein Volk findet einen Splitter: Text für alle, Belohnung für den Finder
  function findSplinter(state, fid, src, where) {
    const it = state.ithran; if (!it) return null;
    const sp = nextSplinter(state); if (!sp) return null;
    const f = G.faction(state, fid);
    const gain = grant(state, f, sp.reward ? [sp.reward] : ['research-small'], src);
    it.splinters[sp.id] = Object.assign({ by: fid, turn: state.turn, src, gain }, where || {});
    const w = where || {}, sysId = w.sysId != null ? w.sysId : w.planetId != null ? state.planets[w.planetId].systemId : null;
    msgAll(state, 'msgSplinter', { by: fid, sp: sp.id, g: sp.g, how: src, sys: sysId != null ? state.systems[sysId].name : '', planet: w.planetId != null ? state.planets[w.planetId].name : '', fleet: w.fleet || '', cls: w.cls || '', branch: w.branch || '', level: w.level || 0, task: w.task || '', ch: w.chapter || 0 }, Object.assign({ splinter: sp.id, sysId }, w));
    // Zwischenspiel vollständig?
    const grp = SPLINTERS.filter(x => x.g === sp.g);
    if (grp.every(x => it.splinters[x.id]) && !it.interludes[sp.g]) {
      it.interludes[sp.g] = { turn: state.turn };
      msgAll(state, 'msgInterlude', { g: sp.g }, { interlude: sp.g });
    }
    return sp;
  }

  // ---------- Belohnungen ----------
  const lvlCost = f => (f.research.current && G.lvl(f, f.research.current) < D.TECH_MAX ? D.techCost(G.lvl(f, f.research.current)) : 0);
  function grant(state, f, list, src, where) {
    const out = [];
    for (const r of list) {
      if (r === 'research' || r === 'research-small') {
        const c = lvlCost(f), n = Math.round(c * (r === 'research' ? 0.3 : 0.12));
        if (n) { f.research.progress += n; out.push(['rp', n]); } else { const cr = r === 'research' ? 120 : 50; f.credits += cr; out.push(['credits', cr]); }
      } else if (r === 'cache') { const c = 60 + 15 * known(state); f.crystal += c; out.push(['crystal', c]); }
      else if (r === 'slot') { f.slotBonus = (f.slotBonus || 0) + 1; out.push(['slot', 1]); }
      else if (r === 'tech') {
        const lab = G.labQueue(state, f).filter(x => !(f.inv && f.inv[x.key]));
        if (lab.length) { const x = lab[0]; f.invProg = f.invProg || {}; f.invProg[x.key] = Math.min(0.95, (f.invProg[x.key] || 0) + 0.4); out.push(['tech', 40, x.key]); }
        else { const c = lvlCost(f), n = Math.round(c * 0.25) || 0; f.research.progress += n; if (n) out.push(['rp', n]); }
      } else if (r === 'map') {
        const unk = state.systems.filter(s => !f.explored.includes(s.id));
        if (unk.length) { const c = pickR(state, unk); let k = 0; for (const s of state.systems) if (G.dist(s, c) <= 260 && G.chart(state, f, s.id, 'ithran', '')) k++; out.push(['map', k]); }
        else { f.crystal += 40; out.push(['crystal', 40]); }
      } else if (r === 'splinter') { const sp = findSplinter(state, f.id, src || 'task', where); if (sp) out.push(['splinter', 1, sp.id]); }
      else if (r.startsWith('relic:')) {
        const id = r.slice(6);
        if (state.ithran.relics[id] == null) { state.ithran.relics[id] = f.id; out.push(['relic', 1, id]); const set = RELICS[id].set; if (setOwned(state, f.id, set)) { out.push(['set', 1, set]); msgAll(state, 'msgRelicSet', { by: f.id, set }, { relicSet: set }); } }
        else { const c = 80 + 10 * known(state); f.crystal += c; out.push(['crystal', c]); }
      }
    }
    return out;
  }
  const setOwned = (state, fid, set) => Object.entries(RELICS).filter(([, r]) => r.set === set).every(([id]) => state.ithran && state.ithran.relics[id] === fid);
  // Wirkung der Relikte für ein Volk (growth, food, research über perk; shield/def über story.js)
  function relicFx(state, f, k) {
    const it = state && state.ithran; if (!it || !f) return 0;
    let v = 0;
    for (const [id, owner] of Object.entries(it.relics)) if (owner === f.id && RELICS[id]) v += RELICS[id].fx[k] || 0;
    for (const set of SET_ORDER) if (setOwned(state, f.id, set)) v += SETS[set].fx[k] || 0;
    return v;
  }

  // ---------- Aufträge ----------
  // Ziel beim Erscheinen: eine Stufe über dem besten Stand aller Völker (mindestens die Grundforderung, höchstens das Maximum),
  // damit jeder Auftrag ein offenes Rennen ist und nicht schon erledigt ankommt
  function goalFor(state, id) {
    const T0 = TASKS[id], alive = state.factions.filter(f => f.alive), out = {};
    if (T0.need) { out.need = {}; for (const [b, v] of Object.entries(T0.need)) out.need[b] = Math.min(D.TECH_MAX, Math.max(v, 1 + Math.max(0, ...alive.map(f => G.lvl(f, b))))); }
    if (T0.b) { const max = D.BUILDINGS[T0.b].max || T0.lv; out.lv = Math.min(max, Math.max(T0.lv, 1 + Math.max(0, ...state.planets.filter(p => p.owner != null).map(p => G.bl(p, T0.b))))); }
    return out;
  }
  const needOf = (state, id) => { const t = state.ithran.tasks[id]; return (t && t.need) || TASKS[id].need; };
  const lvOf = (state, id) => { const t = state.ithran.tasks[id]; return (t && t.lv) || TASKS[id].lv; };
  function openTask(state, id) { return Object.assign({ open: state.turn, done: null, by: null, hold: {} }, goalFor(state, id)); }
  function taskMet(state, f, id) {
    const T0 = TASKS[id], mine = state.planets.filter(p => p.owner === f.id), need = needOf(state, id);
    const resOk = !need || Object.entries(need).every(([b, v]) => G.lvl(f, b) >= v);
    if (T0.kind === 'research') return resOk;
    if (T0.kind === 'build' || T0.kind === 'buildres') return resOk && mine.some(p => G.bl(p, T0.b) >= lvOf(state, id));
    if (T0.kind === 'hold') { const t = state.ithran.tasks[id]; return ((t.hold || {})[f.id] || 0) >= T0.turns; }
    return false;
  }
  const tributeCost = state => Math.round(120 + 6 * state.turn);
  function holdSys(state) {
    const st = state.story; if (!st) return null;
    // ein Echo, also ein Sender der Ithraner, der noch arbeitet (nicht das Wächtersystem, dort würde eine Flotte den Wächter angreifen)
    const g = st.missions.guardian ? st.missions.guardian.sysId : null, ec = state.ithran.echoes.filter(e => e.sysId !== g);
    const e0 = ec.find(e => e.by == null) || ec[0];
    return e0 ? e0.sysId : st.sites.length ? st.sites[0].sysId : null;
  }
  function completeTask(state, id, fid) {
    const t = state.ithran.tasks[id]; if (!t || t.done != null) return;
    t.done = state.turn; t.by = fid;
    const f = G.faction(state, fid);
    // Bauaufträge: auf welcher Welt steht das Bauwerk (für den Brief)
    const T0 = TASKS[id];
    if (T0.b) { const pl = state.planets.filter(p => p.owner === fid).sort((a, b) => G.bl(b, T0.b) - G.bl(a, T0.b))[0]; if (pl) t.planetId = pl.id; }
    t.gain = grant(state, f, T0.reward, 'task', { task: id, sysId: t.sysId });
    // late: der Auftrag war in derselben Runde neu, der Finder hatte schon alles beisammen (Kristallopfer zählt nie dazu, das ist eine bewusste Zahlung)
    t.late = T0.kind !== 'deliver' && t.open === state.turn ? 1 : 0;
    msgAll(state, 'msgTaskDone', { by: fid, task: id, late: t.late }, { task: id });
  }
  // Tribut zahlen (Spieler über die Chronik, KI automatisch)
  function payTribute(state, fid) {
    const t = state.ithran && state.ithran.tasks.tribute, f = G.faction(state, fid), c = tributeCost(state);
    if (!t || t.done != null || f.crystal < c) return false;
    f.crystal -= c; completeTask(state, 'tribute', fid); return true;
  }

  // ---------- Gerüchte ----------
  // Angezeigte Glaubwürdigkeit: wahre Gerüchte wirken eher glaubwürdig; je besser die Sensorik, desto genauer die Einschätzung
  function credibility(state, f, r) {
    const spread = Math.max(0.06, 0.34 - 0.035 * G.lvl(f, 'sensors'));
    const base = r.truth ? 0.68 : 0.42;
    return Math.max(0.05, Math.min(0.95, base + r.noise * spread));
  }
  function spawnRumor(state) {
    const it = state.ithran;
    const homes = new Set(state.factions.map(f => state.planets[f.home]).filter(Boolean).map(p => p.systemId));
    const taken = new Set(it.rumors.filter(r => r.done == null).map(r => r.sysId));
    const pool = state.systems.filter(s => !homes.has(s.id) && !taken.has(s.id));
    if (!pool.length) return;
    const sys = pickR(state, pool), kind = pickR(state, RUMOR_KINDS);
    const r = { id: ++it.rumorSeq, sysId: sys.id, kind, truth: rand(state) < 0.6, noise: rand(state) * 2 - 1, src: Math.floor(rand(state) * 3), turn: state.turn, done: null, by: null, seen: {} };
    it.rumors.push(r); it.lastRumor = state.turn;
    for (const f of state.factions) if (f.alive && f.isHuman) G.chart(state, f, sys.id, 'rumor', '', true);
    msgAll(state, 'msgRumor', { kind, sys: sys.name, src: r.src }, { rumor: r.id, sysId: sys.id });
  }
  function resolveRumor(state, r, fid, fleets) {
    r.done = state.turn; r.by = fid;
    const f = G.faction(state, fid), sys = state.systems[r.sysId];
    let gain = [], outcome;
    if (r.truth) {
      outcome = 'true';
      if (r.kind === 'wreck') { const cls = known(state) >= 5 ? 'cruiser' : 'destroyer'; G.addShipsToSystem(state, fid, r.sysId, cls, 1); gain.push(['ship', 1, cls]); gain = gain.concat(grant(state, f, ['research-small'])); }
      else if (r.kind === 'cache') gain = grant(state, f, ['cache', 'cache']);
      else if (r.kind === 'relic') gain = grant(state, f, [state.ithran.relics.garden_key == null ? 'relic:garden_key' : 'cache']);
      else gain = nextSplinter(state) ? grant(state, f, ['splinter'], 'rumor', Object.assign({ sysId: r.sysId }, ST.Story.fleetCtx(fleets))) : grant(state, f, ['research']);
    } else if (rand(state) < 0.5) outcome = 'empty';
    else {
      outcome = 'trap'; let lost = 0;
      for (const fl of fleets) for (const [c, n] of Object.entries(fl.ships)) { const k = Math.min(n, Math.max(lost ? 0 : 1, Math.round(n * 0.3))); fl.ships[c] = n - k; lost += k; }
      G.removeEmptyFleets(state);
      gain.push(['lost', lost]);
    }
    r.outcome = outcome; r.gain = gain;
    msgAll(state, 'msgRumorDone', { by: fid, sys: sys.name, kind: r.kind, outcome }, { rumor: r.id, sysId: r.sysId });
  }

  // ---------- Nach jeder Bewegung: Echos, Gerüchte, Wache ----------
  function check(state, fid) {
    const it = state.ithran; if (!it) return;
    const f = G.faction(state, fid); if (!f.alive) return;
    const here = sysId => state.fleets.filter(fl => fl.owner === fid && fl.systemId === sysId && fl.dest == null && G.fleetShipCount(fl) > 0);
    for (const e of it.echoes) {
      if (e.by != null || !nextSplinter(state) || !here(e.sysId).length || (ST.Home && !ST.Home.launched(f))) continue;
      e.by = fid; e.turn = state.turn;
      findSplinter(state, fid, 'echo', Object.assign({ sysId: e.sysId }, ST.Story.fleetCtx(here(e.sysId))));
    }
    for (const r of it.rumors) {
      if (r.done != null || r.expired) continue;
      const fl = here(r.sysId); if (fl.length) resolveRumor(state, r, fid, fl);
    }
  }

  // ---------- Einmal je Runde ----------
  function tick(state) {
    const it = state.ithran; if (!it) return;
    const n = known(state);
    // Aufträge öffnen
    // Neue Aufträge werden erst gemeldet, wenn feststeht, dass nicht schon jemand alles erfüllt hat (sonst käme Auftrag und „zu spät“ in einem Atemzug)
    const fresh = [];
    for (const id of TASK_ORDER) if (!it.tasks[id] && n >= TASKS[id].ch) {
      it.tasks[id] = openTask(state, id);
      if (id === 'vigil') it.tasks[id].sysId = holdSys(state);
      fresh.push(id);
    }
    // Wache halten: bewaffnete Flotte im Zielsystem
    const vg = it.tasks.vigil;
    if (vg && vg.done == null && vg.sysId != null) for (const f of state.factions) if (f.alive) {
      const ok = state.fleets.some(fl => fl.owner === f.id && fl.systemId === vg.sysId && fl.dest == null && G.fleetArmed(fl));
      vg.hold[f.id] = ok ? (vg.hold[f.id] || 0) + 1 : 0;
    }
    // Aufträge prüfen (Reihenfolge zufällig, damit niemand bei Gleichstand bevorzugt ist)
    const order = state.factions.filter(f => f.alive).sort(() => rand(state) - 0.5);
    for (const id of TASK_ORDER) {
      const t = it.tasks[id]; if (!t || t.done != null) continue;
      if (TASKS[id].kind === 'deliver') { for (const f of order) if (!f.isHuman && f.crystal >= tributeCost(state) * 1.6 && rand(state) < 0.3) { payTribute(state, f.id); break; } continue; }
      const w = order.find(f => taskMet(state, f, id));
      if (w) completeTask(state, id, w.id);
    }
    for (const id of fresh) if (it.tasks[id].done == null) msgAll(state, 'msgTaskOpen', { task: id }, { task: id });
    // Forschungsstufen: manchmal entziffern die Forscher einen Splitter im Rauschen
    it.lvls = it.lvls || {};
    for (const f of state.factions) if (f.alive) {
      const sum = Object.values(f.research.levels).reduce((a, b) => a + b, 0);
      it.lvb = it.lvb || {};
      const prev = it.lvb[f.id] || {}, up = Object.keys(f.research.levels).find(k => prev[k] != null && f.research.levels[k] > prev[k]);
      if (it.lvls[f.id] != null && sum > it.lvls[f.id] && rand(state) < 0.15) findSplinter(state, f.id, 'research', up ? { branch: up, level: f.research.levels[up] } : {});
      it.lvls[f.id] = sum; it.lvb[f.id] = Object.assign({}, f.research.levels);
    }
    // Gerüchte: neue entstehen, alte verstummen; KI-Aufbrüche werden dem Spieler gemeldet
    for (const r of it.rumors) if (r.done == null && !r.expired && state.turn - r.turn > RUMOR_LIFE) { r.expired = true; msgAll(state, 'msgRumorGone', { sys: state.systems[r.sysId].name }, { rumor: r.id }); }
    const open = it.rumors.filter(r => r.done == null && !r.expired).length;
    if (n >= 1 && open < 2 && state.turn - it.lastRumor >= 6 && rand(state) < 0.3) spawnRumor(state);
    const me = state.factions[0];
    for (const r of it.rumors) if (r.done == null && !r.expired) for (const f of state.factions) {
      if (f.isHuman || !f.alive || r.seen[f.id] || !me.contacts.includes(f.id)) continue;
      if (state.fleets.some(fl => fl.owner === f.id && fl.dest != null && fl.dest === r.sysId)) { r.seen[f.id] = 1; G.message(state, 0, 'msgRumorRace', { name: f.name, sys: state.systems[r.sysId].name }, { story: true, rumor: r.id, sysId: r.sysId, other: f.id }); }
    }
    // Vorboten der Hörenden: Akt III, bis die Wahl gefallen ist
    if (it.omen && state.turn >= it.omen.until) it.omen = null;
    const choice = state.story && state.story.choice;
    if (!choice && n >= 7 && !it.omen && state.turn - it.lastOmen >= 8 && rand(state) < 0.35) omen(state);
  }
  function omen(state) {
    const it = state.ithran, kind = pickR(state, OMENS);
    it.omen = { kind, turn: state.turn, until: state.turn + OMEN_TURNS }; it.lastOmen = state.turn;
    let lost = 0;
    if (kind === 'silent') for (const f of state.factions) if (f.alive) {
      const pl = state.planets.filter(p => p.owner === f.id).sort((a, b) => b.pop - a.pop)[0];
      if (pl) { const l = Math.round(pl.pop * 0.04 * 10) / 10; pl.pop = Math.max(0.5, pl.pop - l); pl.morale = Math.max(0, pl.morale - 6); if (f.id === 0) { lost = l; it.omen.planet = pl.id; } }
    }
    it.omen.lost = lost;
    msgAll(state, 'msgOmen', { kind, n: lost }, { omen: kind });
  }
  // Wirkungen der Vorboten
  const omenActive = (state, k) => !!(state && state.ithran && state.ithran.omen && state.ithran.omen.kind === k && state.turn < state.ithran.omen.until);
  function sensorMult(state) { return omenActive(state, 'static') ? 0.7 : 1; }
  function researchBonus(state) { return omenActive(state, 'whisper') ? 0.15 : 0; }

  // ---------- KI-Ziele ----------
  function targets(state, fid) {
    const it = state.ithran; if (!it) return [];
    const f = G.faction(state, fid), out = [];
    if (nextSplinter(state)) for (const e of it.echoes) if (e.by == null && f.explored.includes(e.sysId)) out.push({ sysId: e.sysId, kind: 'echo' });
    for (const r of it.rumors) if (r.done == null && !r.expired && credibility(state, f, r) > 0.5) out.push({ sysId: r.sysId, kind: 'rumor' });
    return out;
  }
  // Für die Karte
  const echoAt = (state, sysId) => state.ithran ? state.ithran.echoes.find(e => e.sysId === sysId) : null;
  const rumorAt = (state, sysId) => state.ithran ? state.ithran.rumors.find(r => r.sysId === sysId && r.done == null && !r.expired) : null;
  const openTasks = state => state.ithran ? TASK_ORDER.filter(id => state.ithran.tasks[id] && state.ithran.tasks[id].done == null) : [];
  // Fortschritt eines Auftrags für die Anzeige: [aktuell, Ziel]
  function taskProgress(state, f, id) {
    const T0 = TASKS[id], mine = state.planets.filter(p => p.owner === f.id), need = needOf(state, id), L = lvOf(state, id);
    if (T0.kind === 'research') { const e = Object.entries(need); return [e.reduce((a, [b, v]) => a + Math.min(v, G.lvl(f, b)), 0), e.reduce((a, [, v]) => a + v, 0)]; }
    if (T0.kind === 'build' || T0.kind === 'buildres') { const lv = Math.max(0, ...mine.map(p => G.bl(p, T0.b))); const e = Object.entries(need || {}); return [Math.min(L, lv) + e.reduce((a, [b, v]) => a + Math.min(v, G.lvl(f, b)), 0), L + e.reduce((a, [, v]) => a + v, 0)]; }
    if (T0.kind === 'hold') return [(state.ithran.tasks[id].hold || {})[f.id] || 0, T0.turns];
    if (T0.kind === 'deliver') return [Math.min(f.crystal, tributeCost(state)), tributeCost(state)];
    return [0, 1];
  }

  ST.Ithran = {
    SPLINTERS, GROUPS, PER, RELICS, SETS, SET_ORDER, TASKS, TASK_ORDER, RUMOR_KINDS, RUMOR_LIFE, OMENS,
    init, migrate, tick, check, findSplinter, spawnRumor, nextSplinter, relicFx, setOwned, credibility, payTribute, tributeCost, taskProgress, taskMet,
    targets, echoAt, rumorAt, openTasks, needOf, lvOf, goalFor, sensorMult, researchBonus, omenActive, holdSys,
  };
})();
