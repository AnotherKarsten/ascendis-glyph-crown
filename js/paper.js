// Sternenkurier: die öffentliche Zeitung des eigenen Volkes. Sammelt Nachrichten aus den Runden und erscheint,
// wenn es etwas Großes gibt oder genug zusammengekommen ist. Schlagzeile mit Bild, Spalten, eine Anzeige, ab und zu ein Schmunzler.
(function () {
  const ST = window.ST;
  const G = ST.Game, T = (k, p) => ST.T(k, p);
  const UI = () => ST.UI, esc = s => ST.UI.esc(String(s == null ? '' : s)), I = (n, c) => ST.icon(n, c);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // Welche eigenen Meldungen eine Zeitung wert sind: Wichtigkeit (Schlagzeile ab 8), Bild, Rubrik
  const KINDS = {
    msgWarDeclared: { pr: 10, sc: 'war', sec: 'pol' },
    msgPlanetLost: { pr: 10, sc: 'lost', sec: 'pol' },
    msgRaidLost: { pr: 10, sc: 'damaged', sec: 'loc' },
    msgBombarded: { pr: 9, sc: 'bombarded', sec: 'loc' },
    msgInvadeWin: { pr: 9, sc: 'conquest', sec: 'pol' },
    msgWonderBuilt: { pr: 9, sc: 'medal', sec: 'cul' },
    msgContact: { pr: 8, sc: 'contact', sec: 'pol' },
    msgColonized: { pr: 8, sc: 'colony', sec: 'loc' }, msgColonizedFull: { pr: 8, sc: 'colony', sec: 'loc' },
    msgInvadeRepelled: { pr: 8, sc: 'repelled', sec: 'loc' },
    msgRaidWon: { pr: 8, sc: 'pirates_won', sec: 'loc' },
    msgPlagued: { pr: 7, sc: 'plague', sec: 'loc' },
    msgTierUp: { pr: 6, sc: 'tierup', sec: 'loc' },
    msgTerraformed: { pr: 6, sc: 'terraform', sec: 'sci' },
    msgDamaged: { pr: 5, sc: 'damaged', sec: 'loc' }, msgDamagedPop: { pr: 6, sc: 'damaged', sec: 'loc' },
    msgInvented: { pr: 5, sc: 'eureka', sec: 'sci' },
    msgIntelConquest: { pr: 5, sc: 'conquest', sec: 'gal' },
    msgUnrest: { pr: 4, sc: 'refugees', sec: 'loc' },
    msgResearchDone: { pr: 4, sc: 'lab', sec: 'sci' },
    msgIntelColony: { pr: 3, sc: 'colony', sec: 'gal' },
    msgIntelBattle: { pr: 3, sc: 'battle', sec: 'gal' },
    msgFirstShip: { pr: 5, sc: 'launch', sec: 'eco' },
    msgYard: { pr: 5, sc: 'yardup', sec: 'eco' },
  };
  // Aus den Meldungen einer Runde die Zeitungsthemen machen (Namen schon aufgelöst, damit sie auch später stimmen)
  function collect(s, msgs, all) {
    const p = s.paper = s.paper || { last: 0, pend: [], n: 0, seen: [] };
    const f0 = s.factions[0];
    for (const m of msgs) {
      let key = m.key;
      if (key === 'msgBuilt' && m.params && m.params.building === 'shipyard' && m.params.level >= 2) key = 'msgYard';
      if (key === 'msgShipBuilt' && m.params && !p.seen.includes(m.params.ship) && !['scout', 'colony', 'freighter', 'transport'].includes(m.params.ship)) { key = 'msgFirstShip'; p.seen.push(m.params.ship); }
      const k = KINDS[key]; if (!k) continue;
      if (key === 'msgIntelColony' || key === 'msgIntelConquest' || key === 'msgIntelBattle') { if (m.other != null && !f0.contacts.includes(m.other)) continue; }
      const P = Object.assign({}, m.params || {});
      const pl = m.planetId != null ? s.planets[m.planetId] : null;
      if (pl && !P.planet) P.planet = pl.name;
      const o = m.other != null ? s.factions[m.other] : null;
      if (o && !P.name) P.name = o.name;
      if (P.by == null && o) P.by = o.name;
      if (key === 'msgInvented') P.item = UI().unlockName({ kind: P.kind, id: P.item });
      if (P.branch) P.branch = T('t_' + P.branch);
      if (P.ship) P.ship = T('s_' + P.ship);
      if (P.wonder) P.wonder = T('w_' + P.wonder);
      if (P.tier) P.tierN = T('tierName' + P.tier);
      if (P.list) P.list = String(P.list).split(',').filter(Boolean).map(b => T('b_' + b)).join(', ');
      for (const a of ['n', 'c']) if (typeof P[a] === 'number') P[a] = ST.i18n.fmt(P[a], Number.isInteger(P[a]) ? 0 : 1);
      if (key === 'msgYard') P.hall = ST.bName('shipyard', P.level);
      const id = key + ':' + (m.planetId != null ? m.planetId : P.name || P.item || P.branch || '');
      if (p.pend.some(x => x.id === id)) continue;
      p.pend.push({ id, key, pr: k.pr, sc: k.sc, sec: k.sec, P, pl: m.planetId, oc: o ? o.color : null, t: s.turn });
    }
    events(s);
    rivals(s, all);
    p.pend.sort((a, b) => b.pr - a.pr || b.t - a.t);
    p.pend = p.pend.slice(0, 8);
  }
  // Ereignisse auf eigenen Welten (Brand im Labor, Seuche, Flüchtlinge …): die Entscheidung fällt im Fenster, die Zeitung berichtet danach
  const EV_SC = { poach: 'pirates', ithtrader: 'traders' };
  const EV_PR = { labfire: 7, plague: 7, raid: 7, pirates: 7, refugees: 7, derelict: 6, anomaly: 6 };
  function events(s) {
    const p = s.paper, since = p.evSeq || 0;
    for (const m of s.messages) {
      if (m.fid !== 0 || !m.event || !(m.seq > since) || !/^evr_/.test(m.key)) continue;
      const key = 'ev_' + m.key.slice(4), id = m.key.slice(4).split('_')[0];
      if (!has('skS_' + key)) continue;
      const pl = m.planetId != null ? s.planets[m.planetId] : null;
      const P = { planet: pl ? pl.name : (m.params && m.params.planet) || '' };
      p.pend.push({ id: key + ':' + m.seq, key, pr: EV_PR[id] || 5, sc: EV_SC[id] || id, sec: 'loc', P, pl: m.planetId, oc: null, t: s.turn });
    }
    p.evSeq = s.msgSeq || since;
  }
  // Was über fremde Völker zu hören ist: Unbekannte bleiben namenlos („ein fremdes Volk jenseits von X“),
  // manchmal schnappen Händler den Namen auf, nach dem Kontakt berichten Frachterpiloten mit Namen
  function nearName(s, sysId) {
    const sky = (ST.Home && ST.Home.skySet && ST.Home.skySet(s, 0)) || new Set(s.factions[0].explored);
    const ok = id => sky.has(id) || G.isExplored(s, 0, id);
    if (ok(sysId)) return s.systems[sysId].name;
    const t = s.systems[sysId]; let best = null, bd = 1e9;
    for (const x of s.systems) if (ok(x.id)) { const d = G.dist(x, t); if (d < bd) { bd = d; best = x; } }
    return best ? best.name : t.name;
  }
  const GAL = { msgColonized: ['colony', 3], msgColonizedFull: ['colony', 3], msgInvadeWin: ['conquest', 5], msgWonderBuilt: ['wonder', 6] };
  function know(s, fid) {
    const p = s.paper, f0 = s.factions[0];
    if (f0.contacts.includes(fid)) return 'k';
    p.heard = p.heard || [];
    if (p.heard.includes(fid)) return 'h';
    // Ab und zu schnappen Händler den Namen auf, den andere Händler weitererzählt haben
    if (Math.random() < 0.25) { p.heard.push(fid); return 'h'; }
    return 'u';
  }
  function rivals(s, all) {
    const p = s.paper, out = [];
    for (const m of all || []) {
      const g = m.fid > 0 && GAL[m.key]; if (!g || m.planetId == null) continue;
      const f = s.factions[m.fid], pl = s.planets[m.planetId]; if (!f || !pl) continue;
      out.push({ g, f, pl, sysId: pl.systemId });
    }
    for (const m of all || []) if (m.fid === 0 && m.key === 'msgEliminated' && m.other != null) {
      const f = s.factions[m.other], home = s.planets.find(x => x.id === f.home) || s.planets[0];
      out.push({ g: ['elim', 7], f, pl: home, sysId: home.systemId });
    }
    for (const x of out.sort(() => Math.random() - 0.5).slice(0, 2)) {
      const k = know(s, x.f.id), key = 'gal_' + x.g[0] + '_' + k;
      const id = key + ':' + x.f.id; if (p.pend.some(y => y.id === id)) continue;
      const P = { name: x.f.name, near: nearName(s, x.sysId), planet: k === 'k' && G.isExplored(s, 0, x.sysId) ? x.pl.name : nearName(s, x.sysId) };
      p.pend.push({ id, key, pr: x.g[1], sc: x.g[0] === 'wonder' ? 'medal' : x.g[0] === 'elim' ? 'eliminated' : x.g[0], sec: 'gal', P, pl: null, oc: k === 'u' ? null : x.f.color, t: s.turn });
    }
  }
  // Erscheint eine Ausgabe? Gleich bei großen Dingen, sonst alle paar Runden, wenn genug Stoff da ist
  function due(s, quiet) {
    const p = s.paper; if (!p || !p.pend.length) return false;
    const top = p.pend[0].pr, fresh = p.pend.some(x => x.t === s.turn && x.pr >= 8);
    if (fresh && (!quiet || top >= 9)) return true;
    return !quiet && s.turn - p.last >= 4 && p.pend.length >= 2 && top >= 4;
  }
  // Text mit Variante: Schlüssel skH_<key>, skH_<key>2 … (so viele, wie es gibt)
  function vary(base, P) {
    const keys = [];
    for (let i = 1; i <= 12; i++) { const k = base + (i === 1 ? '' : i); if (!ST.i18n.has(k)) break; keys.push(k); }
    if (!keys.length) return '';
    const q = {}; for (const [k, v] of Object.entries(P)) q[k] = esc(v);
    return T(fresh(keys), q);
  }
  // Nichts wiederholt sich wörtlich, solange es noch Unverbrauchtes gibt: die zuletzt gedruckten Texte merkt sich die Zeitung
  let paperState = null;
  function fresh(keys) {
    const used = (paperState && paperState.used) || [];
    const k = pick(keys.filter(x => !used.includes(x))) || keys.slice().sort((a, b) => used.indexOf(a) - used.indexOf(b))[0];
    if (paperState) { paperState.used = used.filter(x => x !== k).concat(k).slice(-80); }
    return k;
  }
  const has = k => ST.i18n.has(k);
  function filler(s, used) {
    const f0 = s.factions[0], home = s.planets.find(p => p.owner === 0 && p.home) || s.planets.find(p => p.owner === 0);
    const unk = s.factions.filter(f => f.id > 0 && f.alive && !f0.contacts.includes(f.id));
    const uh = unk.length ? s.planets.find(x => x.id === unk[0].home) : null;
    const P = { near: uh ? nearName(s, uh.systemId) : '', planet: home ? home.name : '', fleet: (s.fleets.find(x => x.owner === 0) || {}).name || 'Flotte 1', name: f0.name };
    const pool = [];
    for (let i = 1; has('skC' + i); i++) if (!used.has('skC' + i)) {
      const need = has('skCneed' + i) ? T('skCneed' + i) : '';
      if (need === 'contact' && !f0.contacts.length) continue;
      if (need === 'varo' && !(s.story && s.turn >= 8)) continue;
      if (need === 'unknown' && !unk.length) continue;
      pool.push('skC' + i);
    }
    const k = pool.length ? fresh(pool) : 'skC1'; used.add(k);
    const q = {}; for (const [a, v] of Object.entries(P)) q[a] = esc(v);
    return { h: T(k + 'h'), b: T(k, q), sec: T(k + 's') };
  }
  function ad(s) {
    const f0 = s.factions[0], pls = s.planets.filter(p => p.owner === 0), pl = pick(pls) || {};
    const pool = [];
    for (let i = 1; has('skA' + i); i++) {
      const need = has('skAneed' + i) ? T('skAneed' + i) : '';
      if (need === 'contact' && !f0.contacts.length) continue;
      if (need === 'yard' && !pls.some(p => G.bl(p, 'shipyard') > 0)) continue;
      if (need === 'colony' && pls.length < 2) continue;
      pool.push(i);
    }
    const i = pool.length ? +fresh(pool.map(n => 'skA' + n)).slice(3) : 1;
    const yard = pls.find(p => G.bl(p, 'shipyard') > 0) || pl;
    const q = { planet: esc(pl.name || ''), yard: esc(yard.name || '') };
    const icon = has('skAico' + i) ? T('skAico' + i) : 'credits';
    const pic = icon.startsWith('ship:') ? `<canvas class="ship-ico" width="70" height="38" data-ship="${icon.slice(5)}" data-color="#3a3226"></canvas>` : `<span class="sk-adico">${I(icon)}</span>`;
    return `<div class="sk-ad"><span class="sk-adlbl">${T('skAd')}</span>${pic}<b>${T('skA' + i + 'h', q)}</b><span>${T('skA' + i, q)}</span></div>`;
  }
  const BAD = new Set(['ev_labfire_contain', 'ev_labfire_evacuate', 'ev_plague_ignore', 'ev_plague_quarantine', 'ev_pirates_fight_lost', 'ev_pirates_pay', 'ev_raid_pay', 'ev_raid_fight', 'ev_poach_pay', 'ev_poach_pay_left', 'ev_anomaly_probe_lost', 'gal_elim_u', 'gal_elim_h', 'gal_elim_k', 'gal_conquest_u', 'gal_conquest_h', 'gal_conquest_k', 'msgWarDeclared', 'msgPlanetLost', 'msgRaidLost', 'msgBombarded', 'msgPlagued', 'msgDamaged', 'msgDamagedPop', 'msgUnrest', 'msgEliminated', 'msgIntelConquest']);
  // Die Ausgabe zusammensetzen
  function html(s) {
    paperState = s.paper;
    const p = s.paper, f0 = s.factions[0], ti = Math.max(0, p.pend.findIndex(x => has('skH_' + x.key))), top = p.pend[ti], rest = p.pend.filter((x, i) => i !== ti);
    const home = s.planets.find(x => x.owner === 0 && x.home) || s.planets.find(x => x.owner === 0);
    const used = new Set();
    // Spalten aus verschiedenen Rubriken, damit die Ausgabe abwechslungsreich bleibt
    const secs = new Set(), pickCols = [];
    for (const x of rest) if (pickCols.length < 3 && !secs.has(x.sec)) { secs.add(x.sec); pickCols.push(x); }
    const cols = pickCols.map(x => ({ h: vary('skS_' + x.key, x.P), b: vary('skB_' + x.key, x.P), sec: T('skSec_' + x.sec), sc: x.sc, pl: x.pl }));
    while (cols.length < 3) cols.push(filler(s, used));
    const pic = (sc, pl, w, h, cls) => `<canvas class="scene fit ev-scene ${cls || ''}" width="${w}" height="${h}" data-scene="ev:${sc}" ${pl != null ? `data-planet="${pl}"` : ''} data-color="${f0.color}" ${top.oc ? `data-ocolor="${top.oc}"` : ''}></canvas>`;
    // Ein kleines Bild in einer Spalte, damit nicht jede Ausgabe gleich aussieht
    const smallAt = cols.findIndex(c => c.sc);
    const colHtml = cols.map((c, i) => `<div class="sk-col"><span class="sk-sec">${c.sec}</span><h4>${c.h}</h4>${i === smallAt ? pic(c.sc, c.pl, 220, 90, 'sk-small') : ''}<p>${c.b}</p></div>`).join('');
    const weather = T(fresh(['skW1', 'skW2', 'skW3', 'skW4', 'skW5', 'skW6', 'skW7', 'skW8'].filter(has)));
    const stamp = top.pr >= 9 ? `<div class="sk-stamp">${T('skBreaking')}</div>` : '';
    const out = `<div class="sk-sheet" style="--rot:${(Math.random() * 1.4 - 0.7).toFixed(2)}deg">
      <div class="sk-mast"><span class="l">${T('skMotto')}</span><span class="t">${T('skName')}</span><span class="r">${T('skIssue', { n: p.n + 1, t: s.turn })}</span></div>
      <div class="sk-strip"><span>${esc(f0.name)}</span><span>${T('skCapital', { planet: esc(home ? home.name : '') })}</span><span>${weather}</span></div>
      <div class="sk-top"><div><div class="sk-h">${vary(has('skH_' + top.key) ? 'skH_' + top.key : 'skS_' + top.key, top.P)}</div><div class="sk-lead">${vary(has('skL_' + top.key) ? 'skL_' + top.key : 'skB_' + top.key, top.P)}</div><p class="sk-quote">${vary(has('skQ_' + top.key) && Math.random() < 0.6 ? 'skQ_' + top.key : /^gal_.*_k$/.test(top.key) ? 'skQk' : /^gal_/.test(top.key) ? 'skQr' : BAD.has(top.key) ? 'skQb' : 'skQg', /^gal_/.test(top.key) ? Object.assign({}, top.P, { planet: home ? home.name : '' }) : Object.assign({ planet: home ? home.name : '' }, top.P))}</p></div>
        <div class="sk-photo">${pic(top.sc, top.pl, 400, 200)}${stamp}<div class="sk-cap">${(has('skP_' + top.key) ? vary('skP_' + top.key, top.P) : T('skPic'))}</div></div></div>
      <div class="sk-cols">${colHtml}${ad(s)}</div></div>`;
    p.last = s.turn; p.n++; p.pend = [];
    return out;
  }
  function show(s, report) {
    const body = html(s);
    return UI().seqPromise(res => {
      UI().openModal(`${body}<div class="sk-foot"><button class="btn primary" data-action="close-modal">${report === false ? T('skClose') + ' ' + I('check') : T('skNext') + ' ' + I('next')}</button></div>`, 'sk-modal');
      UI().modalCleanup = res;
      ST.Audio.sfx('select');
    });
  }
  ST.Paper = { collect, due, show, html };
})();
