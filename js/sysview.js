// Ascendis: Glyph Crown – Systemansicht: ein Sternsystem zoomt auf der Karte groß auf (wie im Prolog) und lebt:
// Pendelverkehr zwischen den Welten, Frachter zum Gürtel, Flotten kreisen in Formation. Rechts bleibt die Auswahl offen.
// Ein Klick daneben, Esc oder das Mausrad zoomen zurück.
(function () {
  const T = (k, p) => ST.T(k, p), G = ST.Game;
  const I = (n, c) => ST.icon(n, c);
  const UI = () => ST.UI, Rn = () => ST.Render;
  const esc = s => ST.UI.esc(s);
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const beltOf = n => 18 + Math.max(0, n - 1) * 11 + 30;
  const ZOOM = 1.1;            // Kamerazoom in der Systemansicht
  const DUR = 0.9;             // Sekunden für Hinein- und Herauszoomen
  // Vergrößerung, bei der der Gürtel knapp in die Karte passt
  function fullK(state, sysId) {
    const R = Rn().R, n = G.visiblePlanets(state, 0, state.systems[sysId]).length;
    return clamp(0.47 * Math.min(R.w, R.h) / ((beltOf(n) + 8) * Math.sqrt(ZOOM)), 1.6, 9);
  }
  const camNow = R => ({ x: R.cam.x, y: R.cam.y, zoom: R.cam.zoom, k: R.focus ? R.focus.k : 1 });

  // Öffnen und Schließen sind eine gleitende Fahrt: Kamera, Zoom und Vergrößerung wandern gemeinsam (weich ein- und ausgeblendet)
  function open(sysId) {
    const s = UI().state, sys = s && s.systems[sysId], R = Rn().R;
    if (!sys || !G.isExplored(s, 0, sysId) || R.pro) return;
    const back = R.focus ? R.focus.back : { x: R.cam.x, y: R.cam.y, zoom: R.cam.zoom };
    R.focus = { sys: sysId, back, from: camNow(R), m: 0, e: R.focus ? R.focus.e : 0, k: R.focus ? R.focus.k : 1, closing: false, lastT: null };
    R.focus.full = fullK(s, sysId);
    R.camTarget = null;
    const n = G.visiblePlanets(s, 0, sys).length;
    R.sel = { type: 'system', id: sysId }; R.hover = null; if (UI().mapTip) UI().mapTip(null);
    chip(sys, n);
    if (ST.Tutorial && ST.Tutorial.flags) ST.Tutorial.flags.sysview = true;
    ST.Audio.sfx('select');
  }

  function close() {
    const R = Rn().R; if (!R.focus || R.focus.closing) return;
    Object.assign(R.focus, { closing: true, from: camNow(R), m: 0 });
    const el = document.querySelector('#sv-chip'); if (el) el.remove();
  }
  const isOpen = () => { const f = Rn().R.focus; return !!f && !f.closing; };

  // Kleine Leiste oben links: welches System, wie man zurückkommt
  function chip(sys, n) {
    let el = document.querySelector('#sv-chip');
    if (!el) { el = document.createElement('div'); el.id = 'sv-chip'; document.querySelector('#main').appendChild(el); }
    el.innerHTML = `<span class="star-dot star-${sys.star}"></span><b>${esc(sys.name)}</b>
      <span class="sub">${T('star_' + sys.star)} · ${T(n === 1 ? 'svPlanetsOne' : 'svPlanets', { n })}</span>
      <span class="sub sv-hint">${T('svHint')}</span>
      <button class="btn small" data-action="sv-close" ${UI().tip(T('svCloseTip'))}>${I('star')} ${T('svToMap')}</button>`;
  }

  // Jedes Bild: die Fahrt weiterführen; danach bleibt die Kamera auf dem System bzw. die Ansicht endet
  function step(state, t) {
    const R = Rn().R, F = R.focus, sys = state.systems[F.sys];
    const dt = F.lastT == null ? 0 : clamp(t - F.lastT, 0, 0.1); F.lastT = t;
    F.full = fullK(state, F.sys);
    F.m = Math.min(1, F.m + dt / DUR);
    const e = F.m * F.m * (3 - 2 * F.m), to = F.closing ? Object.assign({ k: 1 }, F.back) : { x: sys.x, y: sys.y, zoom: ZOOM, k: F.full };
    const lerp = (a, b) => a + (b - a) * e;
    R.cam.x = lerp(F.from.x, to.x); R.cam.y = lerp(F.from.y, to.y); R.camTarget = null;
    // Zoom logarithmisch überblenden, damit die Fahrt gleichmäßig wirkt
    R.cam.zoom = Math.exp(lerp(Math.log(F.from.zoom), Math.log(to.zoom)));
    F.k = lerp(F.from.k, to.k);
    F.e = F.closing ? 1 - e : Math.max(F.e || 0, e);
    if (F.closing && F.m >= 1) { R.focus = null; Rn().clampCam(state); }
  }

  // Bildschirmlage der Planeten (gleiche Bahnen wie die Karte)
  function planetPos(p, sz, t, planets) {
    return planets.map((pl, i) => {
      const o = (18 + i * 11) * sz, a = t * (0.12 / (i + 1)) + pl.seed;
      return { pl, x: p.x + Math.cos(a) * o, y: p.y + Math.sin(a) * o, pr: (2.2 + pl.size * 0.75) * sz };
    });
  }
  // Sichtbarkeit von Verkehr, Gürtel und Beschriftung: wächst mit dem Zoom, voll ab gut drei Vierteln des Wegs
  const fade = () => { const F = Rn().R.focus, full = Math.max(1.3, F.full || 2); return clamp(((F.k - 1) / (full - 1) - 0.25) / 0.5, 0, 1); };

  function drawSystem(ctx, state, p, sz, t, planets) {
    const al = fade(); if (al <= 0) return;
    const sys = state.systems[Rn().R.focus.sys], pos = planetPos(p, sz, t, planets), belt = beltOf(planets.length) * sz;
    ctx.save(); ctx.globalAlpha = al;
    // Trümmergürtel am Rand
    const rb = Rn().mulberry(sys.id * 31 + 7);
    for (let i = 0; i < 200; i++) {
      const a = rb() * TAU + t * 0.006, r = belt + (rb() + rb() - 1) * 9 * sz * 0.4, z = (0.35 + rb() * 0.75) * Math.min(2.4, sz * 0.5), b = 120 + Math.floor(rb() * 60);
      ctx.fillStyle = `rgba(${b},${b - 12},${b - 26},${0.5 + rb() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, z * 1.4, z, a, 0, TAU); ctx.fill();
    }
    // Ziviler Verkehr: Pendler zwischen den Welten eines Volkes, Frachter zum Gürtel, Abflüge ins All
    for (const q of pos) {
      const pl = q.pl; if (pl.owner == null || !(pl.pop > 0)) continue;
      const col = Rn().shade(state.factions[pl.owner].color, 0.35), mates = pos.filter(o => o !== q && o.pl.owner === pl.owner);
      const n = Math.min(5, 1 + Math.floor(pl.pop / 4));
      for (let j = 0; j < n; j++) {
        const kind = mates.length && j % 2 === 0 ? 'mate' : (j % 3 === 1 ? 'belt' : 'out');
        const sp = 0.035 + 0.012 * ((j + pl.id) % 3), u = (t * sp + j * 0.37 + pl.id * 0.11) % 1;
        let B;
        if (kind === 'mate') B = mates[j % mates.length];
        else { const a = pl.seed * 7 + j * 1.9 + (kind === 'belt' ? t * 0.004 : 0), d = kind === 'belt' ? belt : belt * 1.5; B = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }; }
        const at = e => {
          const bend = Math.sin(e * Math.PI) * (j % 2 ? 1 : -1) * 0.18, dx = B.x - q.x, dy = B.y - q.y;
          return { x: q.x + dx * e - dy * bend, y: q.y + dy * e + dx * bend };
        };
        const f = u < 0.5 ? u * 2 : 2 - u * 2, e = f * f * (3 - 2 * f), back = u >= 0.5;
        const a0 = at(e), a1 = at(clamp(e + (back ? -0.02 : 0.02), 0, 1)), tail = at(clamp(e + (back ? 0.07 : -0.07), 0, 1));
        let vis = Math.min(1, Math.min(e, 1 - e) * 12);
        if (kind === 'out') vis = Math.min(vis, clamp((1 - e) * 4, 0, 1));
        if (vis <= 0.02) continue;
        ctx.globalAlpha = al * vis;
        const g = ctx.createLinearGradient(tail.x, tail.y, a0.x, a0.y); g.addColorStop(0, 'rgba(160,200,255,0)'); g.addColorStop(1, 'rgba(190,220,255,0.55)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(a0.x, a0.y); ctx.stroke();
        Rn().drawShipIcon(ctx, a0.x, a0.y, Math.max(4, Math.min(7, sz * 1.1)), col, Math.atan2(a1.y - a0.y, a1.x - a0.x), kind === 'belt' ? 'freighter' : 'transport', { thrust: 0.7, t });
      }
    }
    ctx.globalAlpha = al;
    // Beschriftung unter jedem Planeten: Name, darunter Stufe und Einwohner oder „frei“
    for (const q of pos) {
      const pl = q.pl, own = pl.owner != null, col = own ? Rn().shade(state.factions[pl.owner].color, 0.45) : '#aeb8cc';
      const sub = own ? `${T('tierName' + G.tier(pl))} · ${ST.i18n.fmt(pl.pop, 1)} ${T('mio')}` : G.canColonize(state, 0, pl) ? T('svFree') : T('planetType_' + pl.type);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(pl.name, q.x + 1, q.y + q.pr + 21);
      ctx.fillStyle = col; ctx.fillText(pl.name, q.x, q.y + q.pr + 20);
      ctx.font = '11px "Segoe UI", system-ui, sans-serif'; ctx.fillStyle = 'rgba(200,210,230,0.8)';
      ctx.fillText(sub, q.x, q.y + q.pr + 34);
    }
    ctx.restore();
  }

  // Flotten im System: kreisen in Formation um die eigene Welt ihres Volkes, sonst auf einer Bahn am Gürtel
  function drawFleets(ctx, state, t) {
    const R = Rn().R, F = R.focus, sys = state.systems[F.sys], p = F.p, sz = F.sz, al = fade();
    if (al <= 0) return;
    const planets = G.visiblePlanets(state, 0, sys), pos = planetPos(p, sz, t, planets), belt = beltOf(planets.length) * sz;
    const fleets = state.fleets.filter(f => f.systemId === F.sys && (f.owner === 0 || G.isVisible(state, 0, f)));
    const seen = {};
    ctx.save(); ctx.globalAlpha = al;
    for (const fl of fleets) {
      const j = seen[fl.owner] = (seen[fl.owner] || 0) + 1, col = state.factions[fl.owner] ? state.factions[fl.owner].color : '#d03a2f';
      const home = pos.filter(q => q.pl.owner === fl.owner).sort((a, b) => b.pl.pop - a.pl.pop)[0];
      const dir = j % 2 ? 1 : -1;
      let cx, cy, rad, ang;
      if (home) { cx = home.x; cy = home.y; rad = home.pr + 26 + (j - 1) * 17; ang = t * 0.3 * dir + fl.id; }
      else { cx = p.x; cy = p.y; rad = belt * 0.86 - (j - 1) * 16; ang = t * 0.04 + fl.id * 1.3 + (fl.owner === 0 ? 0 : Math.PI); }
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad, head = ang + dir * Math.PI / 2;
      const hx = Math.cos(head), hy = Math.sin(head), s = clamp(sz * 1.9, 7, 13);
      const cls = []; for (const c of ST.DATA.SHIP_ORDER.slice().reverse()) if (fl.ships[c] > 0) cls.push(c);
      const count = G.fleetShipCount(fl), shown = Math.min(5, count);
      for (let m = shown - 1; m >= 0; m--) {
        const row = Math.ceil(m / 2), side = m === 0 ? 0 : (m % 2 ? 1 : -1);
        const sx = x - hx * row * s * 1.5 - hy * side * row * s * 1.1, sy = y - hy * row * s * 1.5 + hx * side * row * s * 1.1;
        ctx.strokeStyle = Rn().hexA(col, 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - hx * s * 2.2, sy - hy * s * 2.2); ctx.stroke();
        Rn().drawShipIcon(ctx, sx, sy, m === 0 ? s : s * 0.8, col, head, cls[Math.min(m, cls.length - 1)] || 'fighter', { thrust: 0.5, t });
      }
      const sel = R.sel && R.sel.type === 'fleet' && R.sel.id === fl.id;
      if (sel || (UI().view && UI().view.type === 'fleet' && UI().view.id === fl.id)) Rn().brackets(ctx, x, y, s + 8, '#fff', t);
      Rn().badge(ctx, x + s, y - s, String(count), col);
      R.fleetPos.push({ id: fl.id, x, y, r: s + 8 });
    }
    ctx.restore();
  }

  // Klick auf leere Karte: außerhalb des Gürtels zoomt zurück, innerhalb bleibt die Ansicht
  function outside(mx, my) {
    const F = Rn().R.focus; if (!F || !F.p) return true;
    const s = UI().state, n = G.visiblePlanets(s, 0, s.systems[F.sys]).length;
    return Math.hypot(mx - F.p.x, my - F.p.y) > beltOf(n) * F.sz + 14;
  }

  ST.SysView = { open, close, isOpen, step, drawSystem, drawFleets, outside };
})();
