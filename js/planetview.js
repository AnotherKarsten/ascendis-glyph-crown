// Ascendis: Glyph Crown – Planetenansicht: drehender Planet mit sichtbaren, anklickbaren Bauwerken
(function () {
  const L = (() => { const l = [-0.62, -0.42, 0.66], m = Math.hypot(...l); return l.map(x => x / m); })();
  // Feste Breitengrade der Bauplätze (Längengrad kommt aus dem Planetenseed)
  // Bauplätze auf der zugewandten Seite: [Längengrad, Breitengrad] in Radiant
  const SITES = { farm: [-0.75, 0.42], mine: [0.55, -0.3], factory: [-0.2, 0.12], lab: [-0.5, -0.5], habitat: [0.35, 0.5], barracks: [0.95, 0.15], battery: [0.1, -0.62], forge: [-0.95, -0.15],
    dock: [0.3, -0.05], genelab: [-0.45, 0.75], academy: [-0.55, -0.08], radar: [-0.15, -0.88], jumpgate: [0.75, -0.7], platform: [0.62, 0.18], weather: [0.05, 0.8], refinery: [0.8, 0.58], depot: [0.42, -0.62], arcology: [-0.05, 0.42], beacon: [-0.85, -0.65], jammer: [-1.05, 0.32] };
  const SURFACE = Object.keys(SITES);
  const COL = { farm: '#9fd36a', mine: '#e0a173', factory: '#f0c060', lab: '#7fe3ff', habitat: '#b8d4ff', barracks: '#c9b28a', battery: '#ff8a7a', shipyard: '#cfd8e6', spaceport: '#ffd86b', shield: '#6fb6ff', forge: '#8fd8ff',
    dock: '#cfd8e6', genelab: '#e88fc8', academy: '#b99bff', radar: '#5fd3d3', jumpgate: '#9fd0ff', platform: '#ff9a7a', weather: '#a8d8ff', refinery: '#7fe0ff', depot: '#e0a173', arcology: '#ffd8a0', beacon: '#c9a0ff', jammer: '#ff8080' };

  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  const VIEWS = new WeakMap();

  // Pro Leinwand: eigene Uhr (hält beim Überfahren an), Maus, Treffpunkte
  function viewOf(canvas) {
    let v = VIEWS.get(canvas);
    if (!v) {
      v = { clock: 0, last: performance.now(), mouse: null, spots: [], hover: null };
      canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); v.mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; });
      canvas.addEventListener('mouseleave', () => { v.mouse = null; v.hover = null; canvas.style.cursor = ''; });
      canvas.addEventListener('click', e => {
        const r = canvas.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
        const hit = pick(v.spots, mx, my);
        if (hit && PV.onPick) PV.onPick(+canvas.dataset.planet, hit);
      });
      VIEWS.set(canvas, v);
    }
    return v;
  }
  function pick(spots, x, y) {
    let best = null, bd = 1e9;
    for (const s of spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < s.r && d < bd) { bd = d; best = s; } }
    return best;
  }

  function stars(ctx, W, H, seed, t) {
    const rnd = ST.Render.mulberry(seed);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = rnd() * H, r = rnd() * 1.1 + 0.2, ph = rnd() * 6.28, sp = 0.6 + rnd() * 2;
      const a = 0.25 + 0.5 * rnd() * (0.6 + 0.4 * Math.sin(t * sp + ph));
      ctx.fillStyle = `rgba(220,232,255,${a})`; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Projektion eines Oberflächenpunkts (Texturlängengrad lonT, Breite lat) auf den Bildschirm
  function project(cx, cy, R, lam, lat) {
    const nx = Math.cos(lat) * Math.sin(lam), ny = Math.sin(lat), nz = Math.cos(lat) * Math.cos(lam);
    return { x: cx + nx * R, y: cy + ny * R, nx, ny, nz, lit: nx * L[0] + ny * L[1] + nz * L[2] };
  }

  // Farbhilfen für die Bauwerke
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const tone = (h, k, a) => { const c = rgb(h); return `rgba(${c.map(v => Math.min(255, Math.round(v * k))).join(',')},${a == null ? 1 : a})`; };
  // Modellierter Stab (Rohr, Mast, Träger) in Pixeln: Breite w0→w1, quer schattiert, runde Endkappe
  function rod(ctx, x0, y0, x1, y1, w0, w1, col, k, cap) {
    const dx = x1 - x0, dy = y1 - y0, L0 = Math.hypot(dx, dy) || 1, nx = -dy / L0, ny = dx / L0;
    const a = w0 / 2, b = (w1 == null ? w0 : w1) / 2;
    // Licht kommt von links oben: die Seite, deren Normale nach oben/links zeigt, ist hell
    const sgn = (nx * -0.6 + ny * -0.8) > 0 ? 1 : -1;
    const g = ctx.createLinearGradient(x0 + nx * a * sgn, y0 + ny * a * sgn, x0 - nx * a * sgn, y0 - ny * a * sgn);
    g.addColorStop(0, tone(col, k * 0.75)); g.addColorStop(0.28, tone(col, k * 1.25)); g.addColorStop(0.55, tone(col, k * 0.9)); g.addColorStop(1, tone(col, k * 0.42));
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(x0 + nx * a, y0 + ny * a); ctx.lineTo(x1 + nx * b, y1 + ny * b); ctx.lineTo(x1 - nx * b, y1 - ny * b); ctx.lineTo(x0 - nx * a, y0 - ny * a); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,22,0.5)'; ctx.lineWidth = Math.max(0.35, Math.min(a, b) * 0.25); ctx.stroke();
    if (cap !== false) { ctx.fillStyle = cap || tone(col, k * 0.6); ctx.beginPath(); ctx.ellipse(x1, y1, Math.max(0.3, b * 0.45), Math.max(0.4, b), Math.atan2(dy, dx), 0, Math.PI * 2); ctx.fill(); }
  }
  // Geschützrohr: Blende, verjüngtes Rohr, Ring, Mündungsbremse, dunkle Mündung
  function barrel(ctx, x, y, ang, len, r, col, k) {
    const P = f => [x + Math.cos(ang) * len * f, y + Math.sin(ang) * len * f];
    let [a0, b0] = P(-0.05), [a1, b1] = P(0.2); rod(ctx, a0, b0, a1, b1, r * 3.6, r * 3.2, col, k * 1.05, false);
    [a0, b0] = P(0.2); [a1, b1] = P(0.86); rod(ctx, a0, b0, a1, b1, r * 2.3, r * 1.9, col, k * 0.85, false);
    [a0, b0] = P(0.5); [a1, b1] = P(0.56); rod(ctx, a0, b0, a1, b1, r * 2.7, r * 2.7, col, k, false);
    [a0, b0] = P(0.86); [a1, b1] = P(1); rod(ctx, a0, b0, a1, b1, r * 3, r * 2.8, col, k * 0.95, 'rgba(10,12,18,0.95)');
  }
  // Rad/Seilscheibe: Kranz als schattierter Ring, Speichen als Stäbe, Nabe
  function wheel(ctx, x, y, r, ang, col, k) {
    for (let i = 0; i < 3; i++) { const a = ang + i * Math.PI / 3; rod(ctx, x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.16, r * 0.16, col, k * 0.8, false); }
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, tone(col, k * 1.25)); g.addColorStop(1, tone(col, k * 0.45));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.arc(x, y, r * 0.82, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.fillStyle = tone(col, k * 1.1); ctx.beginPath(); ctx.arc(x, y, r * 0.24, 0, Math.PI * 2); ctx.fill();
  }
  // Fachwerkträger zwischen zwei Gurten (Gitterturm, Kranausleger, Dock)
  function truss(ctx, A0, A1, B0, B1, n, w, col, k) {
    rod(ctx, A0[0], A0[1], A1[0], A1[1], w, w, col, k, false); rod(ctx, B0[0], B0[1], B1[0], B1[1], w, w, col, k, false);
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = Math.min(1, (i + 1) / n);
      const pa = [A0[0] + (A1[0] - A0[0]) * u, A0[1] + (A1[1] - A0[1]) * u], pb = [B0[0] + (B1[0] - B0[0]) * u, B0[1] + (B1[1] - B0[1]) * u];
      const pb2 = [B0[0] + (B1[0] - B0[0]) * v, B0[1] + (B1[1] - B0[1]) * v];
      rod(ctx, pa[0], pa[1], pb[0], pb[1], w * 0.6, w * 0.6, col, k * 0.85, false);
      if (i < n) rod(ctx, pa[0], pa[1], pb2[0], pb2[1], w * 0.45, w * 0.45, col, k * 0.7, false);
    }
  }
  // Parabolspiegel: Schale mit Verlauf, Innenfläche, Speisehorn mit Streben
  function dishShape(ctx, x, y, r, ang, col, k) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, -r * 0.5, 0, r * 0.2); g.addColorStop(0, tone(col, k * 1.2)); g.addColorStop(1, tone(col, k * 0.5));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.fillStyle = tone(col, k * 0.85); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,22,0.5)'; ctx.lineWidth = Math.max(0.4, r * 0.04); ctx.stroke();
    rod(ctx, -r * 0.75, 0, 0, -r * 0.62, r * 0.06, r * 0.05, col, k * 0.8, false); rod(ctx, r * 0.75, 0, 0, -r * 0.62, r * 0.06, r * 0.05, col, k * 0.8, false);
    rod(ctx, 0, r * 0.05, 0, -r * 0.62, r * 0.12, r * 0.08, col, k);
    ctx.fillStyle = tone(col, k * 1.2); ctx.beginPath(); ctx.arc(0, -r * 0.66, r * 0.1, 0, Math.PI * 2); ctx.fill();
    rod(ctx, 0, r * 0.38, 0, r * 0.62, r * 0.22, r * 0.26, col, k * 0.8);
    ctx.restore();
  }

  // Ein Bauwerk, aufrecht auf der Oberfläche (lokal: -y = nach außen, Einheit s)
  // Schräge Kavaliersprojektion: Vorderseite, Dach und rechte Seitenwand, Licht von links oben
  function structure(ctx, b, s, lit, t, seed) {
    const night = lit < 0.08;
    const k = Math.max(0.35, Math.min(1.1, lit + 0.55));
    const ox = 0.45, oy = -0.32; // Tiefenversatz pro Tiefeneinheit
    const glow = (x, y, r, c) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    const poly = (pts, fill, stroke) => { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke(); } };
    const edge = 'rgba(8,12,22,0.55)';
    // Quader: links unten vorn (x, y), Breite w, Höhe h, Tiefe d
    const prism = (x, y, w, h, d, col, roofCol) => {
      const dx = d * ox, dy = d * oy;
      poly([[x + w, y], [x + w + dx, y + dy], [x + w + dx, y - h + dy], [x + w, y - h]], tone(col, k * 0.62), edge);
      poly([[x, y - h], [x + w, y - h], [x + w + dx, y - h + dy], [x + dx, y - h + dy]], roofCol || tone(col, k * 1.12), edge);
      poly([[x, y], [x + w, y], [x + w, y - h], [x, y - h]], tone(col, k * 0.88), edge);
    };
    // senkrechter Zylinder mit Deckel
    const cylV = (x, y, r, h, col, cap) => {
      const ry = r * 0.38;
      const g = ctx.createLinearGradient((x - r) * s, 0, (x + r) * s, 0);
      g.addColorStop(0, tone(col, k * 1.05)); g.addColorStop(0.45, tone(col, k * 0.95)); g.addColorStop(1, tone(col, k * 0.5));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo((x - r) * s, (y - h) * s); ctx.lineTo((x - r) * s, y * s);
      ctx.ellipse(x * s, y * s, r * s, ry * s, 0, Math.PI, 0, true); ctx.lineTo((x + r) * s, (y - h) * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke();
      ctx.fillStyle = cap || tone(col, k * 1.15); ctx.beginPath(); ctx.ellipse(x * s, (y - h) * s, r * s, ry * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };
    // Kuppel (Glas oder Metall) mit Glanzlicht
    const dome = (x, y, r, inner, outer, ribs) => {
      const g = ctx.createRadialGradient((x - r * 0.35) * s, (y - r * 0.6) * s, r * 0.05 * s, x * s, y * s, r * 1.05 * s);
      g.addColorStop(0, inner); g.addColorStop(1, outer);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x * s, y * s, r * s, r * 0.95 * s, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(230,245,255,0.55)'; ctx.lineWidth = Math.max(0.4, s * 0.03);
      for (let i = 1; i < (ribs || 0); i++) { const a = Math.PI * i / ribs; ctx.beginPath(); ctx.ellipse(x * s, y * s, Math.abs(Math.cos(a)) * r * s, r * 0.95 * s, 0, Math.PI, 0); ctx.stroke(); }
      if (ribs) { ctx.beginPath(); ctx.ellipse(x * s, (y - r * 0.45) * s, r * 0.88 * s, r * 0.16 * s, 0, Math.PI, 0); ctx.stroke(); }
      ctx.strokeStyle = edge; ctx.beginPath(); ctx.ellipse(x * s, y * s, r * s, r * 0.95 * s, 0, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse((x - r * 0.38) * s, (y - r * 0.62) * s, r * 0.16 * s, r * 0.09 * s, -0.6, 0, Math.PI * 2); ctx.fill();
    };
    const windows = (x, y, w, h, cols, rows, on) => {
      const cw = w / cols, rh = h / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const lit2 = night ? (hash(seed, r * 17 + c) < on) : false;
        ctx.fillStyle = lit2 ? 'rgba(255,214,130,0.95)' : night ? 'rgba(40,50,70,0.9)' : 'rgba(150,200,240,0.75)';
        ctx.fillRect((x + c * cw + cw * 0.2) * s, (y - h + r * rh + rh * 0.25) * s, cw * 0.6 * s, rh * 0.5 * s);
      }
    };
    const pad = (w, col) => { ctx.fillStyle = col || 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(0.1 * s, 0.05 * s, w * s, w * 0.3 * s, 0, 0, Math.PI * 2); ctx.fill(); };
    const beacon = (x, y, c, ph) => { const on = Math.sin(t * 3 + ph) > 0.2; ctx.fillStyle = on ? c : 'rgba(80,40,40,0.8)'; ctx.beginPath(); ctx.arc(x * s, y * s, Math.max(0.8, s * 0.06), 0, Math.PI * 2); ctx.fill(); if (on) glow(x * s, y * s, s * 0.35, c.replace(/[\d.]+\)$/, '0.6)')); };
    const R = (x0, y0, x1, y1, w0, w1, col, cap) => rod(ctx, x0 * s, y0 * s, x1 * s, y1 * s, w0 * s, (w1 == null ? w0 : w1) * s, col, k, cap);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    switch (b) {
      case 'farm': {
        // Feldraster mit Reihen, zwei Gewächshaustunnel, Silo
        const fields = ['#7fb24a', '#c9b257', '#5f9a3c', '#a8c457', '#8fbf50', '#d6be62'];
        const gp = (x, d) => [x + d * ox * 2.2, d * oy * 2.2];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
          const x0 = -1.5 + i * 0.75, d0 = j * 0.5, fc = fields[(i * 2 + j + seed) % 6];
          const q = [gp(x0 + 0.03, d0 + 0.03), gp(x0 + 0.72, d0 + 0.03), gp(x0 + 0.72, d0 + 0.47), gp(x0 + 0.03, d0 + 0.47)];
          poly(q, tone(fc, k * (night ? 0.45 : 0.9)), 'rgba(40,60,20,0.45)');
          ctx.strokeStyle = tone(fc, k * (night ? 0.3 : 0.68), 0.9); ctx.lineWidth = Math.max(0.4, s * 0.03);
          for (let r = 1; r < 5; r++) { const d = d0 + 0.03 + r * 0.088; const A = gp(x0 + 0.05, d), B = gp(x0 + 0.7, d); ctx.beginPath(); ctx.moveTo(A[0] * s, A[1] * s); ctx.lineTo(B[0] * s, B[1] * s); ctx.stroke(); }
        }
        for (const gx of [-0.55, 0.0]) {
          const gy = -0.62;
          const g = ctx.createLinearGradient(0, (gy - 0.32) * s, 0, gy * s);
          g.addColorStop(0, night ? 'rgba(255,225,150,0.95)' : 'rgba(225,248,255,0.95)'); g.addColorStop(1, night ? 'rgba(200,150,70,0.9)' : 'rgba(120,180,210,0.85)');
          poly([[gx + 0.42, gy], [gx + 0.42 + 0.2, gy - 0.14], [gx + 0.62, gy - 0.46], [gx + 0.42, gy - 0.32]], night ? 'rgba(180,130,60,0.9)' : 'rgba(100,150,180,0.9)', edge);
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(gx * s, gy * s); ctx.lineTo((gx + 0.42) * s, gy * s); ctx.lineTo((gx + 0.42) * s, (gy - 0.32) * s);
          ctx.quadraticCurveTo((gx + 0.21) * s, (gy - 0.48) * s, gx * s, (gy - 0.32) * s); ctx.closePath(); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke();
          for (let r = 1; r < 4; r++) R(gx + r * 0.105, gy, gx + r * 0.105, gy - 0.33 - (r === 2 ? 0.06 : 0.02), 0.035, 0.035, '#e8eef6', false);
        }
        cylV(0.75, -0.55, 0.16, 0.85, '#d8dee8');
        dome(0.75, -1.4, 0.16, '#ffffff', tone('#9aa8bc', k));
        ctx.fillStyle = tone('#b04030', k); ctx.fillRect(0.6 * s, -1.0 * s, 0.3 * s, 0.07 * s);
        break;
      }
      case 'mine': {
        pad(1.4, 'rgba(60,40,25,0.4)');
        // Abraumhalde
        const hg = ctx.createLinearGradient(0, -0.6 * s, 0, 0);
        hg.addColorStop(0, tone('#c88a58', k)); hg.addColorStop(1, tone('#6e4a30', k));
        ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(0.35 * s, 0); ctx.quadraticCurveTo(0.85 * s, -0.95 * s, 1.45 * s, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = tone('#e0a173', k * 1.1); for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc((0.6 + i * 0.16) * s, (-0.12 - (i % 3) * 0.12) * s, s * 0.05, 0, Math.PI * 2); ctx.fill(); }
        // Förderband mit laufendem Erz
        for (const lx of [0.15, 0.5]) { R(lx - 0.06, -0.05, lx - 0.02, -0.8 + (lx + 0.15) * 0.35, 0.05, 0.04, '#7a8494', false); R(lx + 0.06, -0.05, lx + 0.02, -0.8 + (lx + 0.15) * 0.35, 0.05, 0.04, '#7a8494', false); R(lx - 0.05, -0.35, lx + 0.05, -0.35, 0.03, 0.03, '#7a8494', false); }
        poly([[-0.15, -0.95], [0.85, -0.6], [0.85, -0.5], [-0.15, -0.85]], tone('#4a5262', k), edge);
        poly([[-0.15, -0.95], [0.85, -0.6], [0.85 + 0.1 * ox, -0.6 + 0.1 * oy], [-0.15 + 0.1 * ox, -0.95 + 0.1 * oy]], tone('#2e333d', k), edge);
        for (let i = 0; i <= 5; i++) { const u = i / 5; ctx.fillStyle = tone('#9aa3b2', k); ctx.beginPath(); ctx.arc((-0.15 + u) * s, (-0.9 + u * 0.35) * s, s * 0.04, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = tone('#e0a173', k * 1.15);
        for (let i = 0; i < 4; i++) { const u = (t * 0.35 + i / 4 + seed * 0.1) % 1; ctx.beginPath(); ctx.arc((-0.15 + u) * s, (-0.98 + u * 0.35) * s, s * 0.045, 0, Math.PI * 2); ctx.fill(); }
        // Fördergebäude
        prism(-1.1, 0, 0.8, 0.55, 0.45, '#7d8796');
        windows(-1.05, -0.1, 0.7, 0.3, 4, 1, 0.8);
        // Förderturm: Gitter-A mit Seilscheibe
        // Förderturm: zwei Fachwerkbeine, Strebe, Maschinenhaus oben
        const top = [-0.25, -1.75], sc2 = (p) => [p[0] * s, p[1] * s];
        truss(ctx, sc2([-0.6, -0.55]), sc2([-0.32, -1.68]), sc2([-0.38, -0.55]), sc2([-0.2, -1.68]), 5, Math.max(1, s * 0.055), '#b8c2d0', k);
        R(0.1, -0.55, -0.16, -1.5, 0.08, 0.06, '#9aa4b4', false);
        prism(-0.4, -1.62, 0.3, 0.12, 0.18, '#8c96a6');
        // Seilscheibe dreht sich
        const wr = 0.2, wa = t * 2 + seed;
        wheel(ctx, top[0] * s, (top[1] - 0.08) * s, wr * s, wa, '#dfe6ef', k);
        // Förderkorb bewegt sich am Seil
        const bob = (Math.sin(t * 1.5 + seed) * 0.5 + 0.5) * 0.7;
        R(top[0] + wr, top[1] - 0.08, top[0] + wr, -1.4 + bob, 0.022, 0.022, '#c8ccd4', false);
        prism(top[0] + wr - 0.08, -1.22 + bob, 0.16, 0.18, 0.1, '#f0c060');
        beacon(top[0], top[1] - wr - 0.16, 'rgba(255,90,60,1)', seed);
        break;
      }
      case 'factory': {
        pad(1.5);
        // Sheddachhalle: Vorderseite, Sägezahn-Dach mit Oberlichtern
        const x0 = -1.2, w = 1.7, h = 0.6, d = 0.7;
        prism(x0, 0, w, h, d, '#8b95a5', tone('#6f7888', k));
        const teeth = 4, tw = w / teeth;
        for (let i = 0; i < teeth; i++) {
          const xa = x0 + i * tw;
          poly([[xa, -h], [xa + tw, -h], [xa + tw + d * ox, -h + d * oy], [xa + d * ox, -h + d * oy]], tone('#7a8494', k * 1.05));
          poly([[xa + tw, -h], [xa + tw, -h - 0.25], [xa + tw + d * ox, -h - 0.25 + d * oy], [xa + tw + d * ox, -h + d * oy]], night ? 'rgba(255,200,110,0.9)' : 'rgba(170,215,245,0.85)', edge);
          poly([[xa, -h], [xa + tw, -h - 0.25], [xa + tw + d * ox, -h - 0.25 + d * oy], [xa + d * ox, -h + d * oy]], tone('#a3acba', k * 1.05), edge);
        }
        // Tor und Fensterband
        windows(x0 + 0.08, -0.32, w - 0.16, 0.18, 7, 1, 0.9);
        ctx.fillStyle = tone('#3c4452', k); ctx.fillRect((x0 + 0.55) * s, -0.26 * s, 0.4 * s, 0.26 * s);
        ctx.fillStyle = 'rgba(240,192,96,0.9)'; for (let i = 0; i < 3; i++) ctx.fillRect((x0 + 0.55 + i * 0.15) * s, -0.27 * s, 0.08 * s, 0.03 * s);
        // Schornsteine mit Warnringen und Rauch
        for (const [cx2, ch] of [[0.75, 1.6], [1.02, 1.25]]) {
          cylV(cx2, -0.1, 0.1, ch, '#b8bec8');
          ctx.fillStyle = tone('#c04a3a', k); ctx.fillRect((cx2 - 0.1) * s, (-0.1 - ch + 0.12) * s, 0.2 * s, 0.08 * s); ctx.fillRect((cx2 - 0.1) * s, (-0.1 - ch + 0.3) * s, 0.2 * s, 0.08 * s);
          for (let i = 0; i < 4; i++) {
            const p = (t * 0.4 + i / 4 + seed * 0.13 + cx2) % 1;
            ctx.fillStyle = night ? `rgba(120,110,100,${0.4 * (1 - p)})` : `rgba(215,218,225,${0.55 * (1 - p)})`;
            ctx.beginPath(); ctx.arc((cx2 + p * 0.7) * s, (-0.1 - ch - 0.1 - p * 1.1) * s, s * (0.1 + p * 0.3), 0, Math.PI * 2); ctx.fill();
          }
        }
        if (night) glow(-0.3 * s, -0.4 * s, s * 1.1, 'rgba(255,170,80,0.35)');
        break;
      }
      case 'lab': {
        pad(1.4);
        // Flachbau mit Fensterband, große gerippte Glaskuppel, Parabolantenne
        prism(-1.25, 0, 0.75, 0.35, 0.5, '#dfe6ef');
        windows(-1.2, -0.06, 0.65, 0.22, 4, 1, 0.9);
        ctx.fillStyle = tone('#c4ccd8', k); ctx.fillRect(-0.55 * s, -0.42 * s, 1.3 * s, 0.42 * s);
        ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.strokeRect(-0.55 * s, -0.42 * s, 1.3 * s, 0.42 * s);
        ctx.fillStyle = 'rgba(127,227,255,0.85)'; ctx.fillRect(-0.55 * s, -0.25 * s, 1.3 * s, 0.05 * s);
        dome(0.1, -0.42, 0.62, night ? 'rgba(210,255,255,1)' : 'rgba(230,252,255,0.98)', night ? 'rgba(40,130,170,0.95)' : 'rgba(70,160,210,0.92)', 6);
        // Teleskop im Inneren angedeutet
        ctx.fillStyle = 'rgba(30,60,90,0.5)'; ctx.save(); ctx.translate(0.1 * s, -0.55 * s); ctx.rotate(-0.7 + Math.sin(t * 0.3 + seed) * 0.2); ctx.fillRect(-0.05 * s, -0.35 * s, 0.1 * s, 0.35 * s); ctx.restore();
        // Antennenmast und Schüssel, die langsam schwenkt
        cylV(1.05, 0, 0.14, 0.16, '#9aa4b4');
        R(1.05, -0.12, 1.05, -1.12, 0.12, 0.07, '#dfe8f5', false);
        for (const yy of [-0.45, -0.8]) R(0.97, yy, 1.13, yy, 0.05, 0.05, '#b8c2d0', false);
        cylV(1.05, -1.1, 0.09, 0.1, '#c4ccd8');
        const da = -0.5 + Math.sin(t * 0.5 + seed) * 0.35;
        dishShape(ctx, 1.05 * s, -1.3 * s, 0.38 * s, da, '#eef3fa', k);
        glow(1.05 * s + Math.sin(da) * 0.26 * s, -1.3 * s - Math.cos(da) * 0.26 * s, s * 0.3, `rgba(120,240,255,${0.4 + 0.4 * Math.sin(t * 4 + seed)})`);
        break;
      }
      case 'habitat': {
        pad(1.5);
        // Wohntürme unterschiedlicher Höhe mit Fensterraster, Kuppelpark, Verbindungsröhre
        const towers = [[-1.15, 0.42, 1.35], [-0.6, 0.48, 2.0], [0.0, 0.4, 1.55]];
        towers.forEach(([x, w, h], i) => {
          prism(x, 0, w, h, 0.38, i === 1 ? '#c9d6e8' : '#b5c3d6');
          windows(x + 0.02, -0.05, w - 0.04, h - 0.12, 3, Math.round(h * 5), 0.65);
          ctx.fillStyle = tone('#8794a8', k); ctx.fillRect((x + w * 0.35) * s, (-h - 0.12) * s, w * 0.3 * s, 0.12 * s);
        });
        beacon(-0.6 + 0.24 + 0.08, -2.12, 'rgba(255,80,80,1)', seed);
        // Röhre zur Kuppel
        ctx.fillStyle = tone('#d8e2ee', k); ctx.fillRect(0.38 * s, -0.42 * s, 0.32 * s, 0.14 * s);
        dome(0.95, 0, 0.55, night ? 'rgba(255,240,190,1)' : 'rgba(230,248,255,1)', night ? 'rgba(180,140,70,0.9)' : 'rgba(110,170,120,0.9)', 4);
        // Bäume in der Kuppel
        ctx.fillStyle = night ? 'rgba(70,110,60,0.8)' : 'rgba(70,140,70,0.85)';
        for (const tx of [0.75, 0.95, 1.15]) { ctx.beginPath(); ctx.arc(tx * s, -0.12 * s, 0.09 * s, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'barracks': {
        pad(1.5);
        // Landeplattform mit H, Bunker mit Sehschlitzen, Fahnenmast, Radfahrzeuge
        poly([[0.15, 0.02], [1.35, 0.02], [1.35 + 0.5 * ox, 0.02 + 0.5 * oy], [0.15 + 0.5 * ox, 0.02 + 0.5 * oy]], tone('#5d6675', k), edge);
        const hx = 0.85, hy = -0.07, hc = 'rgba(240,210,90,0.9)';
        poly([[hx - 0.15, hy - 0.01], [hx - 0.09, hy - 0.01], [hx - 0.02, hy - 0.13], [hx - 0.08, hy - 0.13]], hc);
        poly([[hx + 0.09, hy - 0.01], [hx + 0.15, hy - 0.01], [hx + 0.22, hy - 0.13], [hx + 0.16, hy - 0.13]], hc);
        poly([[hx - 0.09, hy - 0.05], [hx + 0.14, hy - 0.05], [hx + 0.16, hy - 0.09], [hx - 0.07, hy - 0.09]], hc);
        for (const lx of [0.2, 1.3]) beacon(lx, 0, 'rgba(120,255,140,1)', lx * 3 + seed);
        // Bunker als Trapez mit Dachkante
        poly([[-1.3, 0], [0.1, 0], [-0.05, -0.62], [-1.15, -0.62]], tone('#8c8470', k * 0.9), edge);
        poly([[0.1, 0], [0.1 + 0.4 * ox, 0.4 * oy], [-0.05 + 0.4 * ox, -0.62 + 0.4 * oy], [-0.05, -0.62]], tone('#8c8470', k * 0.6), edge);
        poly([[-1.15, -0.62], [-0.05, -0.62], [-0.05 + 0.4 * ox, -0.62 + 0.4 * oy], [-1.15 + 0.4 * ox, -0.62 + 0.4 * oy]], tone('#a59c84', k * 1.05), edge);
        ctx.fillStyle = night ? 'rgba(255,200,110,0.9)' : 'rgba(25,30,40,0.9)';
        for (let i = 0; i < 4; i++) ctx.fillRect((-1.05 + i * 0.26) * s, -0.42 * s, 0.17 * s, 0.06 * s);
        ctx.fillStyle = tone('#3a3a32', k); ctx.fillRect(-0.72 * s, -0.25 * s, 0.32 * s, 0.25 * s);
        // Fahne in Fraktionsfarbe
        R(-0.5, -0.66, -0.5, -1.72, 0.07, 0.045, '#dfe8f5', false);
        ctx.fillStyle = tone('#f0d070', k); ctx.beginPath(); ctx.arc(-0.5 * s, -1.76 * s, 0.05 * s, 0, Math.PI * 2); ctx.fill();
        const col = PV.color || '#4da3ff';
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-0.5 * s, -1.7 * s);
        for (let i = 0; i <= 6; i++) { const u = i / 6; ctx.lineTo((-0.5 + u * 0.6) * s, (-1.7 + Math.sin(t * 5 + u * 4 + seed) * 0.06 * u) * s); }
        for (let i = 6; i >= 0; i--) { const u = i / 6; ctx.lineTo((-0.5 + u * 0.6) * s, (-1.35 + Math.sin(t * 5 + u * 4 + seed) * 0.06 * u) * s); }
        ctx.fill();
        // Truppentransporter auf der Plattform
        prism(0.55, -0.12, 0.5, 0.18, 0.25, '#6a7a5a');
        ctx.fillStyle = '#1b1f26'; for (const wx of [0.65, 0.95]) { ctx.beginPath(); ctx.arc(wx * s, -0.1 * s, 0.06 * s, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'forge': {
        pad(1.5, 'rgba(40,80,140,0.35)');
        // Reaktorhalle, Kühlturm, Schmiedekern mit Einschlussringen und Energieleitung
        prism(-1.3, 0, 0.9, 0.5, 0.5, '#5a6274');
        windows(-1.25, -0.08, 0.8, 0.28, 5, 1, 0.9);
        const tg = ctx.createLinearGradient(0.55 * s, 0, 1.25 * s, 0); tg.addColorStop(0, tone('#c8ccd4', k)); tg.addColorStop(1, tone('#5a6070', k));
        ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(0.6 * s, 0); ctx.quadraticCurveTo(0.78 * s, -0.55 * s, 0.68 * s, -1.05 * s); ctx.lineTo(1.12 * s, -1.05 * s); ctx.quadraticCurveTo(1.02 * s, -0.55 * s, 1.2 * s, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke();
        for (let i = 0; i < 3; i++) { const p = (t * 0.3 + i / 3 + seed * 0.1) % 1; ctx.fillStyle = `rgba(225,235,245,${0.5 * (1 - p)})`; ctx.beginPath(); ctx.arc((0.9 + p * 0.3) * s, (-1.15 - p * 0.8) * s, s * (0.14 + p * 0.25), 0, Math.PI * 2); ctx.fill(); }
        cylV(0.05, 0, 0.32, 0.25, '#4a5262');
        const pulse = 0.6 + 0.4 * Math.sin(t * 3 + seed);
        glow(0.05 * s, -0.85 * s, s * 0.9, `rgba(130,210,255,${0.45 * pulse})`);
        const cg = ctx.createLinearGradient(-0.15 * s, 0, 0.25 * s, 0); cg.addColorStop(0, 'rgba(220,250,255,1)'); cg.addColorStop(0.5, `rgba(120,200,255,${0.8 + 0.2 * pulse})`); cg.addColorStop(1, 'rgba(40,90,200,1)');
        ctx.fillStyle = cg; ctx.fillRect(-0.12 * s, -1.4 * s, 0.34 * s, 1.15 * s);
        for (const yy of [-0.45, -0.8, -1.15]) R(-0.28, yy, 0.38, yy, 0.09, 0.09, '#9aa4b4', false);
        for (const xx of [-0.22, 0.32]) R(xx, -0.25, xx, -1.42, 0.07, 0.07, '#7a8494', false);
        cylV(0.05, -1.4, 0.24, 0.12, '#8a94a4');
        beacon(0.05, -1.6, 'rgba(120,220,255,1)', seed);
        break;
      }
      case 'dock': {
        pad(1.3);
        // offene Helling mit Portalkran und einem Rumpf im Bau
        for (const xx of [-0.9, 0.7]) R(xx, 0, xx, -1.1, 0.1, 0.08, '#8a96a8', false);
        R(-0.95, -1.1, 0.75, -1.1, 0.12, 0.12, '#9aa6b8', false);
        const kx = -0.1 + Math.sin(t * 0.5 + seed) * 0.5; prism(kx - 0.12, -1.0, 0.24, 0.12, 0.15, '#5a6274'); R(kx, -1.0, kx, -0.55, 0.025, 0.025, '#c8d0dc', false);
        poly([[-0.75, -0.08], [-0.6, -0.45], [0.35, -0.45], [0.6, -0.28], [0.45, -0.08]], tone('#b8c2d0', k), edge);
        windows(-0.5, -0.18, 0.8, 0.18, 5, 1, 0.8);
        prism(-0.8, 0, 1.4, 0.08, 0.3, '#4a5262');
        break;
      }
      case 'genelab': {
        pad(1.2, 'rgba(80,160,100,0.3)');
        prism(0.15, 0, 0.8, 0.45, 0.4, '#8a94a6'); windows(0.2, -0.08, 0.7, 0.25, 4, 1, 0.9);
        for (let i = 0; i < 5; i++) R(-0.85 + i * 0.13, 0, -0.85 + i * 0.13, -0.18 - (i % 2) * 0.1, 0.05, 0.02, '#5fbf70', false);
        dome(-0.6, 0, 0.42, 'rgba(220,255,235,0.55)', 'rgba(90,200,140,0.3)', 4);
        // Doppelhelix
        for (let i = 0; i < 9; i++) { const y = -0.55 - i * 0.1, a = t * 1.5 + i * 0.7, dx = Math.sin(a) * 0.13; ctx.fillStyle = '#e88fc8'; ctx.beginPath(); ctx.arc((0.55 + dx) * s, y * s, 0.04 * s, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7ef0a4'; ctx.beginPath(); ctx.arc((0.55 - dx) * s, y * s, 0.04 * s, 0, Math.PI * 2); ctx.fill(); }
        glow(0.55 * s, -0.95 * s, s * 0.5, 'rgba(232,143,200,0.35)');
        break;
      }
      case 'academy': {
        pad(1.2);
        prism(-0.85, 0, 1.6, 0.12, 0.45, '#7a8296');
        for (let i = 0; i < 6; i++) R(-0.75 + i * 0.28, -0.12, -0.75 + i * 0.28, -0.6, 0.11, 0.1, '#cfd3de', false);
        prism(-0.9, -0.6, 1.7, 0.1, 0.45, '#8a92a6');
        dome(0.0, -0.7, 0.55, '#ece4fa', '#5a4a80', 0);
        const py = -1.65 + Math.sin(t * 1.2 + seed) * 0.08, pulse = 0.6 + 0.4 * Math.sin(t * 2.5 + seed);
        glow(0, py * s, s * 0.8, `rgba(190,140,255,${0.5 * pulse})`);
        ctx.fillStyle = '#e8d8ff'; ctx.beginPath(); ctx.moveTo(0, (py - 0.22) * s); ctx.lineTo(0.13 * s, py * s); ctx.lineTo(0, (py + 0.22) * s); ctx.lineTo(-0.13 * s, py * s); ctx.closePath(); ctx.fill();
        break;
      }
      case 'radar': {
        pad(1.0);
        prism(-0.35, 0, 0.7, 0.2, 0.35, '#6a7486');
        R(-0.2, -0.2, -0.04, -1.05, 0.08, 0.06, '#8a98b0', false); R(0.2, -0.2, 0.04, -1.05, 0.08, 0.06, '#8a98b0', false);
        dishShape(ctx, 0, -1.15 * s, 0.75 * s, -0.35 + Math.sin(t * 0.3 + seed) * 0.4, '#e2e8f2', k);
        beacon(0, -1.65, 'rgba(255,90,60,1)', seed);
        for (let i = 0; i < 2; i++) { const p = (t * 0.5 + i / 2 + seed * 0.1) % 1; ctx.strokeStyle = `rgba(95,211,211,${0.6 * (1 - p)})`; ctx.lineWidth = Math.max(0.6, s * 0.05); ctx.beginPath(); ctx.arc(0, -1.3 * s, (0.3 + p * 1.1) * s, -2.5, -0.6); ctx.stroke(); }
        break;
      }
      case 'jumpgate': {
        pad(1.2, 'rgba(60,120,220,0.3)');
        for (const xx of [-0.65, 0.65]) R(xx, 0, xx * 0.8, -0.55, 0.14, 0.1, '#8a96a8', false);
        const cy = -1.05, rr = 0.85;
        const fg = ctx.createRadialGradient(0, cy * s, 0, 0, cy * s, rr * s); fg.addColorStop(0, 'rgba(230,250,255,0.9)'); fg.addColorStop(0.5, 'rgba(120,190,255,0.45)'); fg.addColorStop(1, 'rgba(60,90,200,0.1)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, cy * s, rr * 0.86 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(210,240,255,0.6)'; ctx.lineWidth = Math.max(0.5, s * 0.04); for (let i = 0; i < 3; i++) { const a = t * 1.5 + i * 2; ctx.beginPath(); ctx.arc(0, cy * s, rr * (0.25 + i * 0.2) * s, a, a + 2.4); ctx.stroke(); }
        ctx.strokeStyle = tone('#5a6478', k); ctx.lineWidth = 0.2 * s; ctx.beginPath(); ctx.arc(0, cy * s, rr * s, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = tone('#b8c4d6', k); ctx.lineWidth = 0.07 * s; ctx.beginPath(); ctx.arc(0, cy * s, (rr - 0.04) * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, on = (Math.floor(t * 5) % 8) === i; ctx.fillStyle = on ? '#e8fbff' : '#4da3ff'; ctx.beginPath(); ctx.arc(Math.cos(a) * rr * s, (cy + Math.sin(a) * rr) * s, 0.07 * s, 0, Math.PI * 2); ctx.fill(); }
        break;
      }
      case 'platform': {
        pad(1.0);
        // Bodenanker und schwebende Plattform darüber
        prism(-0.3, 0, 0.6, 0.25, 0.3, '#4a5262');
        const py = -1.5 + Math.sin(t * 0.7 + seed) * 0.06;
        ctx.strokeStyle = 'rgba(160,220,255,0.35)'; ctx.lineWidth = Math.max(0.5, s * 0.03); ctx.setLineDash([0.08 * s, 0.08 * s]); ctx.beginPath(); ctx.moveTo(0, -0.25 * s); ctx.lineTo(0, (py + 0.2) * s); ctx.stroke(); ctx.setLineDash([]);
        poly([[-1.0, py], [-0.75, py - 0.15], [0.75, py - 0.15], [1.0, py], [0.65, py + 0.2], [-0.65, py + 0.2]], tone('#b8c2d0', k), edge);
        windows(-0.6, py + 0.14, 1.2, 0.1, 6, 1, 0.9);
        for (const xx of [-0.5, 0.5]) { barrel(ctx, xx * s, (py - 0.18) * s, -Math.PI / 2 + Math.sign(xx) * (0.5 + 0.2 * Math.sin(t * 0.6 + xx)), 0.5 * s, 0.03 * s, '#7a8494', k); dome(xx, py - 0.14, 0.14, tone('#c8d0dc', k), tone('#4a5262', k), 0); }
        glow(0, (py + 0.25) * s, s * 0.4, 'rgba(120,200,255,0.5)');
        break;
      }
      case 'weather': {
        pad(0.9);
        R(-0.35, 0, -0.08, -1.3, 0.09, 0.07, '#8a96a8', false); R(0.35, 0, 0.08, -1.3, 0.09, 0.07, '#8a96a8', false);
        for (const yy of [-0.45, -0.9]) R(-0.3 + (yy + 0.45) * -0.2, yy, 0.3 - (yy + 0.45) * -0.2, yy, 0.05, 0.05, '#8a96a8', false);
        R(-0.4, -1.3, 0.4, -1.3, 0.1, 0.1, '#b8c4d4', false);
        const pulse = 0.5 + 0.5 * Math.sin(t * 4 + seed);
        glow(0, -1.45 * s, s * 0.6, `rgba(140,230,255,${0.55 * pulse})`);
        ctx.fillStyle = 'rgba(225,235,248,0.7)'; for (const [x, r] of [[-0.4, 0.25], [0, 0.32], [0.4, 0.24]]) { ctx.beginPath(); ctx.arc(x * s, -2.0 * s, r * s, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = 'rgba(160,200,255,0.6)'; for (let i = 0; i < 5; i++) { const p = (t * 1.2 + i * 0.37) % 1; ctx.fillRect((-0.5 + i * 0.25) * s, (-1.8 + p * 0.6) * s, Math.max(0.5, 0.03 * s), 0.12 * s); }
        break;
      }
      case 'depot': {
        pad(1.2);
        cylV(-0.7, 0, 0.2, 0.75, '#b8c0cc'); cylV(-0.3, 0, 0.22, 0.9, '#b8c0cc');
        const cc = ['#c48c46', '#5a96be', '#aa5046'];
        for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) prism(0.05 + i * 0.3 + r * 0.15, -r * 0.2, 0.28, 0.2, 0.22, cc[(i + r) % 3]);
        R(0.0, -0.75, 1.05, -0.75, 0.06, 0.06, '#f0c060', false); R(0.02, 0, 0.02, -0.75, 0.05, 0.05, '#d8a840', false); R(1.03, 0, 1.03, -0.75, 0.05, 0.05, '#d8a840', false);
        beacon(1.05, -0.82, 'rgba(255,90,60,1)', seed);
        break;
      }
      case 'refinery': {
        pad(1.2);
        cylV(-0.65, 0, 0.16, 1.2, '#9aa4b4'); cylV(-0.3, 0, 0.13, 0.9, '#9aa4b4');
        R(-0.65, -0.7, 0.3, -0.7, 0.06, 0.06, '#7a8494', false);
        cylV(0.35, 0, 0.26, 0.55, '#c8d0dc'); cylV(0.85, 0, 0.2, 0.4, '#c8d0dc');
        glow(0.35 * s, -0.3 * s, s * 0.35, 'rgba(120,220,255,0.6)');
        glow(-0.65 * s, -1.3 * s, s * 0.25, `rgba(255,180,90,${0.4 + 0.4 * Math.sin(t * 5 + seed)})`);
        for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#7fe0ff' : '#c8f4ff'; const x = 1.1 + i * 0.12; ctx.beginPath(); ctx.moveTo((x - 0.07) * s, 0); ctx.lineTo(x * s, -0.28 * s); ctx.lineTo((x + 0.07) * s, 0); ctx.fill(); }
        break;
      }
      case 'arcology': {
        pad(1.3);
        for (let i = 0; i < 5; i++) { const w = 1.6 - i * 0.28; prism(-w / 2, -i * 0.32, w, 0.32, 0.4 - i * 0.04, '#8a94a8'); windows(-w / 2, -i * 0.32 - 0.04, w, 0.2, Math.max(2, 7 - i), 1, 0.85); ctx.fillStyle = tone('#5faa66', k); ctx.fillRect(-w / 2 * s, (-i * 0.32 - 0.34) * s, w * s, 0.04 * s); }
        R(0, -1.6, 0, -2.2, 0.06, 0.02, '#c8d0dc', false); beacon(0, -2.25, 'rgba(255,90,60,1)', seed);
        break;
      }
      case 'beacon': {
        pad(0.9, 'rgba(150,100,230,0.3)');
        prism(-0.45, 0, 0.9, 0.12, 0.4, '#4a4466');
        poly([[-0.22, -0.12], [-0.08, -1.8], [0.08, -1.8], [0.22, -0.12]], tone('#8a7cba', k), edge);
        ctx.fillStyle = 'rgba(220,190,255,0.85)'; for (let i = 1; i < 6; i++) ctx.fillRect(-0.02 * s, (-0.12 - i * 0.28) * s, 0.04 * s, 0.12 * s);
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + seed);
        glow(0, -1.95 * s, s * (0.6 + 0.3 * pulse), `rgba(190,140,255,${0.45 + 0.3 * pulse})`);
        ctx.fillStyle = '#f4e8ff'; ctx.beginPath(); ctx.arc(0, -1.92 * s, 0.1 * s, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'jammer': {
        pad(0.9);
        R(-0.3, 0, -0.05, -1.7, 0.08, 0.06, '#8a96a8', false); R(0.3, 0, 0.05, -1.7, 0.08, 0.06, '#8a96a8', false);
        for (let i = 1; i < 6; i++) { const y = -i * 0.3, w = 0.3 - i * 0.045; R(-w, y, w, y - 0.15, 0.03, 0.03, '#8a96a8', false); }
        for (const [y, w] of [[-1.5, 0.45], [-1.1, 0.6]]) { R(-w, y, w, y, 0.06, 0.06, '#b8c4d6', false); for (const sx of [-1, 1]) beacon(sx * w, y + 0.08, 'rgba(255,90,90,1)', seed + y * 3 + sx); }
        prism(0.4, 0, 0.5, 0.35, 0.3, '#3e4658');
        for (let i = 0; i < 2; i++) { const p = (t * 0.7 + i / 2 + seed * 0.1) % 1; ctx.strokeStyle = `rgba(255,120,120,${0.55 * (1 - p)})`; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.beginPath(); for (let a = -2.6, j = 0; a <= -0.5; a += 0.12, j++) { const rr = (0.3 + p * 1.0 + (j % 2 ? 0.05 : -0.05)) * s; const x = Math.cos(a) * rr, y = -1.75 * s + Math.sin(a) * rr * 0.6; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
        break;
      }
      case 'battery': {
        pad(1.3);
        // achteckiger Panzersockel, drehbarer Turm mit Doppelrohr, Radar
        poly([[-0.85, 0], [0.85, 0], [0.7, -0.35], [-0.7, -0.35]], tone('#7e8796', k * 0.85), edge);
        poly([[-0.7, -0.35], [0.7, -0.35], [0.7 + 0.3 * ox, -0.35 + 0.3 * oy], [-0.7 + 0.3 * ox, -0.35 + 0.3 * oy]], tone('#9aa3b2', k * 1.05), edge);
        ctx.fillStyle = 'rgba(240,200,80,0.85)'; for (let i = 0; i < 5; i++) ctx.fillRect((-0.7 + i * 0.32) * s, -0.15 * s, 0.16 * s, 0.06 * s);
        const a = -Math.PI / 2 + 0.55 + Math.sin(t * 0.6 + seed) * 0.5;
        const recoil = Math.max(0, Math.sin(t * 2.3 + seed * 3) - 0.97) * 8;
        ctx.save(); ctx.translate(0.05 * s, -0.55 * s);
        for (const off of [-0.13, 0.13]) barrel(ctx, Math.cos(a + Math.PI / 2) * off * s, Math.sin(a + Math.PI / 2) * off * s, a, (1.2 - recoil * 0.1) * s, 0.045 * s, '#7a8494', k);
        const tg = ctx.createRadialGradient(-0.15 * s, -0.15 * s, 0, 0, 0, 0.42 * s); tg.addColorStop(0, tone('#c8d0dc', k)); tg.addColorStop(1, tone('#5e6676', k));
        ctx.fillStyle = tg; ctx.beginPath(); ctx.ellipse(0, 0, 0.42 * s, 0.32 * s, 0, Math.PI, 0); ctx.lineTo(0.42 * s, 0.12 * s); ctx.lineTo(-0.42 * s, 0.12 * s); ctx.closePath(); ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.5, s * 0.04); ctx.stroke();
        if (recoil > 0) glow(Math.cos(a) * 1.45 * s, Math.sin(a) * 1.45 * s, s * 0.6, 'rgba(255,170,110,1)');
        ctx.restore();
        // Radar dreht sich
        R(-0.6, -0.4, -0.6, -0.98, 0.1, 0.07, '#c4ccd8', false);
        const rw = Math.cos(t * 2.5 + seed) * 0.3, rwa = Math.max(0.05, Math.abs(rw));
        const rgr = ctx.createLinearGradient(0, -1.12 * s, 0, -0.96 * s); rgr.addColorStop(0, tone('#f2f6fb', k)); rgr.addColorStop(1, tone('#7d8796', k));
        ctx.fillStyle = rgr; ctx.beginPath(); ctx.moveTo((-0.6 - rwa) * s, -1.0 * s); ctx.lineTo((-0.6 - rwa * 0.9) * s, -1.12 * s); ctx.lineTo((-0.6 + rwa * 0.9) * s, -1.12 * s); ctx.lineTo((-0.6 + rwa) * s, -1.0 * s); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.4, s * 0.03); ctx.stroke();
        for (let i = -2; i <= 2; i++) { ctx.fillStyle = 'rgba(40,50,70,0.6)'; ctx.fillRect((-0.6 + i * rwa * 0.36 - 0.01) * s, -1.1 * s, 0.02 * s, 0.08 * s); }
        beacon(-0.6, -1.15, 'rgba(255,90,60,1)', seed);
        break;
      }
    }
  }

  // Schwebende Symbol-Plakette über einem Bauwerk (immer aufrecht, gut lesbar)
  const PIN_IMG = {};
  function pinImg(name, col) {
    const key = name + col;
    if (!PIN_IMG[key]) {
      const img = new Image();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48" fill="${col}" color="${col}" style="color:${col}">${(ST.Icons.P[name] || '').replace(/currentColor/g, col)}</svg>`;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      PIN_IMG[key] = img;
    }
    return PIN_IMG[key];
  }
  function pin(ctx, x, y, ax, ay, icon, col, n, hover) {
    const r = hover ? 11 : 9.5;
    ctx.strokeStyle = 'rgba(220,232,255,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(x, y + r); ctx.stroke();
    ctx.fillStyle = 'rgba(8,14,28,0.88)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = hover ? 2 : 1.5; ctx.stroke();
    const img = pinImg(icon, col);
    if (img.complete && img.naturalWidth) ctx.drawImage(img, x - r * 0.68, y - r * 0.68, r * 1.36, r * 1.36);
    if (n) {
      const tx = String(n); ctx.font = '700 8px system-ui, sans-serif';
      const bw = Math.max(9, ctx.measureText(tx).width + 5);
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + r * 0.45, y + r * 0.2, bw, 9, 4.5) : ctx.rect(x + r * 0.45, y + r * 0.2, bw, 9); ctx.fill();
      ctx.fillStyle = '#0b1020'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tx, x + r * 0.45 + bw / 2, y + r * 0.2 + 4.8);
    }
  }

  const D = () => ST.DATA;
  // Ruinen: Bogen und Obelisken, die violett leuchten, je weiter die Grabung ist
  function ruins(ctx, s, t, stage) {
    const glow = 0.25 + stage * 0.25 + 0.15 * Math.sin(t * 2);
    const g = ctx.createRadialGradient(0, -s * 0.8, 0, 0, -s * 0.8, s * 2.2);
    g.addColorStop(0, `rgba(190,130,255,${glow})`); g.addColorStop(1, 'rgba(190,130,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -s * 0.8, s * 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a8296'; ctx.strokeStyle = '#c9bfe0'; ctx.lineWidth = Math.max(0.6, s * 0.08);
    // Bogen
    ctx.beginPath(); ctx.moveTo(-s * 0.9, 0); ctx.lineTo(-s * 0.9, -s * 1.1); ctx.arc(0, -s * 1.1, s * 0.9, Math.PI, 0); ctx.lineTo(s * 0.9, 0);
    ctx.lineTo(s * 0.55, 0); ctx.lineTo(s * 0.55, -s * 1.1); ctx.arc(0, -s * 1.1, s * 0.55, 0, Math.PI, true); ctx.lineTo(-s * 0.55, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Obelisken
    for (const [x, h] of [[-1.5, 1.6], [1.5, 1.2]]) { ctx.beginPath(); ctx.moveTo(x * s - s * 0.2, 0); ctx.lineTo(x * s, -h * s); ctx.lineTo(x * s + s * 0.2, 0); ctx.fill(); }
    // Glyphe im Bogen
    ctx.fillStyle = `rgba(220,180,255,${0.5 + 0.5 * Math.sin(t * 3)})`;
    ctx.beginPath(); ctx.moveTo(0, -s * 1.5); ctx.lineTo(s * 0.22, -s * 1.1); ctx.lineTo(0, -s * 0.7); ctx.lineTo(-s * 0.22, -s * 1.1); ctx.fill();
  }

  // Weltwunder: schlanker Turm mit Ring und Lichtsäule
  function spire(ctx, s, t, col) {
    const g = ctx.createLinearGradient(0, -s * 4, 0, 0);
    g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#8c94a8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-s * 0.7, 0); ctx.lineTo(-s * 0.18, -s * 3.6); ctx.lineTo(0, -s * 4.2); ctx.lineTo(s * 0.18, -s * 3.6); ctx.lineTo(s * 0.7, 0); ctx.fill();
    const beam = ctx.createLinearGradient(0, -s * 4.2, 0, -s * 9);
    beam.addColorStop(0, col.replace('A', '0.7')); beam.addColorStop(1, col.replace('A', '0'));
    ctx.fillStyle = beam; ctx.fillRect(-s * 0.15, -s * 9, s * 0.3, s * 4.8);
    ctx.strokeStyle = col.replace('A', String(0.6 + 0.4 * Math.sin(t * 2))); ctx.lineWidth = Math.max(1, s * 0.12);
    ctx.beginPath(); ctx.ellipse(0, -s * 2.6, s * 1.0, s * 0.3, 0, 0, Math.PI * 2); ctx.stroke();
    const h = ctx.createRadialGradient(0, -s * 4.2, 0, 0, -s * 4.2, s * 1.2);
    h.addColorStop(0, col.replace('A', '1')); h.addColorStop(1, col.replace('A', '0'));
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, -s * 4.2, s * 1.2, 0, Math.PI * 2); ctx.fill();
  }

  // Baugerüst mit schwenkendem Kran und Warnlicht
  function scaffold(ctx, s, t, prog) {
    const sw0 = Math.max(1, s * 0.11);
    for (const xx of [-0.8, 0, 0.8]) rod(ctx, xx * s, 0, xx * s, -s * 1.3, sw0, sw0, '#f0c050', 1, false);
    for (const yy of [0, -0.65, -1.3]) rod(ctx, -s * 0.8, yy * s, s * 0.8, yy * s, sw0 * 0.8, sw0 * 0.8, '#e0b040', 1, false);
    rod(ctx, -s * 0.8, 0, 0, -s * 0.65, sw0 * 0.6, sw0 * 0.6, '#d0a030', 1, false); rod(ctx, 0, -s * 0.65, s * 0.8, -s * 1.3, sw0 * 0.6, sw0 * 0.6, '#d0a030', 1, false);
    // Fortschritt wächst von unten
    ctx.fillStyle = 'rgba(200,215,235,0.75)'; ctx.fillRect(-s * 0.7, -s * 1.2 * prog, s * 1.4, s * 1.2 * prog);
    const sw = Math.sin(t * 0.9) * 0.35, cw = Math.max(1.2, s * 0.12);
    truss(ctx, [-s * 1.08, 0], [-s * 1.08, -s * 2.3], [-s * 0.92, 0], [-s * 0.92, -s * 2.3], 6, cw * 0.7, '#e8c050', 1);
    const ex = -s * 1.0 + Math.cos(sw) * s * 1.9, ey = -s * 2.3 + Math.sin(sw) * s * 0.3;
    truss(ctx, [-s * 1.0, -s * 2.38], [ex, ey - s * 0.06], [-s * 1.0, -s * 2.22], [ex, ey + s * 0.04], 6, cw * 0.6, '#e8c050', 1);
    rod(ctx, ex, ey, ex, ey + s * 0.9, Math.max(0.6, s * 0.035), Math.max(0.6, s * 0.035), '#c8ccd4', 1, false);
    ctx.fillStyle = '#7a8494'; ctx.fillRect(ex - s * 0.12, ey + s * 0.9, s * 0.24, s * 0.12);
    if (Math.sin(t * 6) > 0) { ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.arc(-s * 1.0, -s * 2.4, Math.max(1, s * 0.16), 0, Math.PI * 2); ctx.fill(); }
    // Funken
    for (let i = 0; i < 3; i++) {
      const p = (t * 1.7 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(255,230,140,${1 - p})`;
      ctx.fillRect((i - 1) * s * 0.4 + p * s * 0.3, -s * 1.2 * prog - p * s * 0.7, 1.4, 1.4);
    }
  }

  // Raumstation (Werft) im Orbit, optional mit Schiff im Bau
  function station(ctx, x, y, s, t, building, prog, color, cls) {
    ctx.save(); ctx.translate(x, y);
    // Wohnring (gekippt, dreht sich) mit Fensterpunkten
    const rr = s * 1.25, ry = rr * 0.42;
    const back = (a0, a1) => { ctx.beginPath(); ctx.ellipse(0, 0, rr, ry, 0, a0, a1); ctx.stroke(); };
    ctx.lineWidth = Math.max(1.5, s * 0.28); ctx.strokeStyle = '#5d6a80'; back(Math.PI, Math.PI * 2);
    // Speichen
    for (let i = 0; i < 4; i++) { const a = t * 0.4 + i * Math.PI / 2; rod(ctx, 0, 0, Math.cos(a) * rr, Math.sin(a) * ry, s * 0.16, s * 0.12, '#9aa7bb', 1, false); }
    // Nabe: Zylinder mit Verlauf
    const hg = ctx.createLinearGradient(-s * 0.4, 0, s * 0.4, 0); hg.addColorStop(0, '#e4ebf5'); hg.addColorStop(1, '#5b6678');
    ctx.fillStyle = hg; ctx.fillRect(-s * 0.32, -s * 0.75, s * 0.64, s * 1.5);
    ctx.fillStyle = '#eef3fa'; ctx.beginPath(); ctx.ellipse(0, -s * 0.75, s * 0.32, s * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7fe3ff'; for (let i = 0; i < 3; i++) ctx.fillRect(-s * 0.18, -s * 0.5 + i * s * 0.35, s * 0.36, s * 0.08);
    ctx.lineWidth = Math.max(1.5, s * 0.28); const rg = ctx.createLinearGradient(-rr, 0, rr, 0); rg.addColorStop(0, '#e8eef8'); rg.addColorStop(1, '#6d7a90');
    ctx.strokeStyle = rg; back(0, Math.PI);
    ctx.fillStyle = 'rgba(255,220,140,0.9)';
    for (let i = 0; i < 10; i++) { const a = (t * 0.4 + i * Math.PI / 5) % (Math.PI * 2); if (a > Math.PI) continue; ctx.fillRect(Math.cos(a) * rr - 0.8, Math.sin(a) * ry - 0.8, 1.6, 1.6); }
    // Dock: Gitterrahmen aus zwei Trägern mit Streben
    const dx0 = s * 1.6, dw = s * 2.3, dh = s * 0.62;
    rod(ctx, s * 0.32, 0, dx0, 0, s * 0.2, s * 0.2, '#b8c4d6', 1, false);
    const bw = Math.max(1.2, s * 0.13);
    truss(ctx, [dx0, -dh], [dx0 + dw, -dh], [dx0, -dh * 0.72], [dx0 + dw, -dh * 0.72], 6, bw, '#c8d4e4', 1);
    truss(ctx, [dx0, dh * 0.72], [dx0 + dw, dh * 0.72], [dx0, dh], [dx0 + dw, dh], 6, bw, '#c8d4e4', 0.85);
    rod(ctx, dx0, -dh, dx0, dh, bw * 1.3, bw * 1.3, '#b8c4d6', 1, false); rod(ctx, dx0 + dw, -dh, dx0 + dw, dh, bw * 1.1, bw * 1.1, '#b8c4d6', 0.8, false);
    for (const [xx, yy] of [[dx0, -dh], [dx0 + dw, -dh], [dx0, dh], [dx0 + dw, dh]]) { ctx.fillStyle = Math.sin(t * 4 + xx) > 0 ? '#ff7060' : '#5a2a2a'; ctx.fillRect(xx - 1, yy - 1, 2, 2); }
    if (building) {
      // Schiff entsteht: Umriss, der sich mit Fortschritt füllt, dazu Schweißfunken
      ctx.save(); ctx.beginPath(); ctx.rect(s * 1.6, -s * 0.6, s * 2.3 * Math.max(0.15, prog), s * 1.2); ctx.clip();
      ST.ShipGfx.draw(ctx, s * 2.7, 0, s * 1.1, color, 0, cls, { t });
      ctx.restore();
      ctx.globalAlpha = 0.35; ST.ShipGfx.draw(ctx, s * 2.7, 0, s * 1.1, color, 0, cls, { t }); ctx.globalAlpha = 1;
      const wx = s * 1.6 + s * 2.3 * Math.max(0.15, prog);
      for (let i = 0; i < 4; i++) {
        const p = (t * 2.2 + i * 0.25) % 1;
        ctx.fillStyle = `rgba(160,220,255,${1 - p})`;
        ctx.fillRect(wx + Math.cos(i * 1.7) * p * s * 0.6, Math.sin(i * 2.3) * p * s * 0.6, 1.5, 1.5);
      }
      const g = ctx.createRadialGradient(wx, 0, 0, wx, 0, s * 0.6); g.addColorStop(0, `rgba(180,230,255,${0.6 + 0.4 * Math.sin(t * 20)})`); g.addColorStop(1, 'rgba(180,230,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(wx, 0, s * 0.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Ausbreitender Ring bei Fertigstellung
  // Planetenprojekte: dauerhafte Spuren der vollendeten Großprojekte und eine Fertigstellungs-Animation
  function projectLayer(ctx, pl, cx, cy, R, wall, fx) {
    const done = pl.done || {}, TAU = Math.PI * 2;
    const glowAt = (x, y, r, rgb, a) => { if (a <= 0) return; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    const hexRing = (rr, a, n) => { ctx.strokeStyle = `rgba(150,200,255,${a})`; ctx.lineWidth = 1; for (let i = 0; i < n; i++) { const an = i / n * TAU + wall * 0.05, x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr * 0.98, h = R * 0.07; ctx.beginPath(); for (let k = 0; k < 6; k++) { const q = k / 6 * TAU; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(q) * h, y + Math.sin(q) * h); } ctx.closePath(); ctx.stroke(); } };
    // dauerhaft
    if (done.fortress) hexRing(R * 1.12, 0.12 + 0.05 * Math.sin(wall * 1.5), 28);
    if (done.orbitalcity) { ctx.strokeStyle = 'rgba(200,215,240,0.45)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.45, R * 0.32, -0.15, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke(); for (let i = 0; i < 14; i++) { const an = Math.PI * (0.08 + i * 0.06), x = cx + Math.cos(an) * R * 1.45, y = cy + Math.sin(an) * R * 0.32; glowAt(x, y - (x - cx) * 0.15, 3, '255,230,170', 0.7 + 0.3 * Math.sin(wall * 3 + i)); } }
    if (done.dyson) for (let i = 0; i < 10; i++) { const an = wall * 0.12 + i / 10 * TAU, x = cx + Math.cos(an) * R * 1.7, y = cy + Math.sin(an) * R * 0.55; ctx.fillStyle = 'rgba(255,210,120,0.75)'; ctx.fillRect(x - 3, y - 1, 6, 2); glowAt(x, y, 6, '255,210,120', 0.3 + 0.3 * Math.sin(wall * 2 + i)); }
    if (done.deepcore) glowAt(cx, cy, R * 0.5, '255,140,60', 0.12 + 0.06 * Math.sin(wall * 2));
    if (done.ecumenopolis || done.paradise) glowAt(cx, cy, R * 1.25, done.paradise ? '120,255,170' : '255,220,150', 0.07);
    // Fertigstellung: je Projekt ein eigener Effekt, 6 Sekunden lang
    for (const e of fx) {
      if (e.kind !== 'project') continue;
      const age = wall - e.t0, k = Math.min(1, age / 4), fade = Math.max(0, 1 - Math.max(0, age - 4) / 2);
      switch (e.b) {
        case 'fortress': { const n = Math.floor(28 * k); hexRing(R * (1.5 - 0.38 * k), 0.8 * fade, n); if (k >= 1) glowAt(cx, cy, R * 1.3, '150,200,255', 0.3 * fade); break; }
        case 'extend': for (let i = 0; i < 4; i++) { const p = ((age * 0.5 + i / 4) % 1); ctx.strokeStyle = `rgba(140,230,255,${(1 - p) * 0.7 * fade})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R * (1 + p * 0.5), 0, TAU); ctx.stroke(); } for (let i = 0; i < 16; i++) { const an = i / 16 * TAU + wall * 0.6; glowAt(cx + Math.cos(an) * R * 1.03, cy + Math.sin(an) * R * 1.03, 5, '255,220,140', 0.8 * fade * (0.5 + 0.5 * Math.sin(wall * 8 + i))); } break;
        case 'probe': { const p = Math.min(1, age / 2.5), x = cx + R * 0.4 + p * R * 2.2, y = cy - R * 0.5 - p * R * 1.4; ctx.strokeStyle = `rgba(160,230,255,${0.8 * fade})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + R * 0.4, cy - R * 0.5); ctx.lineTo(x, y); ctx.stroke(); glowAt(x, y, 10, '200,245,255', fade); for (let i = 0; i < 3; i++) { const q = ((age * 0.4 + i / 3) % 1); ctx.strokeStyle = `rgba(160,230,255,${(1 - q) * 0.5 * fade})`; ctx.beginPath(); ctx.arc(x, y, q * R * 2.5, 0, TAU); ctx.stroke(); } break; }
        case 'deepcore': for (let i = 0; i < 9; i++) { const an = i / 9 * TAU + 0.3, len = R * 0.9 * k; ctx.strokeStyle = `rgba(255,${140 + i * 8},60,${0.8 * fade})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(an) * len * 0.5 + Math.sin(i) * 6, cy + Math.sin(an) * len * 0.5); ctx.lineTo(cx + Math.cos(an) * len, cy + Math.sin(an) * len); ctx.stroke(); } glowAt(cx, cy, R * 0.7, '255,150,60', 0.5 * fade); break;
        case 'orbitalcity': { ctx.strokeStyle = `rgba(255,230,170,${0.9 * fade})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, R * 1.45, R * 0.32, -0.15, 0, TAU * k); ctx.stroke(); break; }
        case 'dyson': for (let i = 0; i < 30 * k; i++) { const an = wall * 0.3 + i / 30 * TAU, d = R * (2.4 - 0.7 * k); glowAt(cx + Math.cos(an) * d, cy + Math.sin(an) * d * 0.4, 6, '255,210,120', 0.8 * fade); } break;
        case 'paradise': case 'ecumenopolis': { const col = e.b === 'paradise' ? '120,255,170' : '255,220,150'; ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip(); const x = cx - R + 2 * R * k; const g = ctx.createLinearGradient(x - R * 0.4, 0, x, 0); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${0.5 * fade})`); ctx.fillStyle = g; ctx.fillRect(x - R * 0.4, cy - R, R * 0.4, 2 * R); ctx.restore(); glowAt(cx, cy, R * 1.3, col, 0.25 * fade * k); break; }
        case 'missiles': for (let i = 0; i < 4; i++) { const p = Math.min(1, Math.max(0, (age - i * 0.4) / 1.6)); if (p <= 0 || p >= 1) continue; const x = cx - R * 0.5 + i * R * 0.33, y = cy - R * 0.6 - p * R * 0.9; ctx.fillStyle = '#e8eef8'; ctx.fillRect(x - 1, y - 4, 2, 8); glowAt(x, y + 6, 8, '255,170,80', 0.9); } break;
        default: burst(ctx, cx, cy - R * 0.6, age, 'rgba(255,215,110,A)');
      }
    }
  }
  // Brand an einem beschädigten Gebäude (lokale Koordinaten, Fuß bei 0,0): Flammen, Glut, Funken und Rauchsäule.
  // k = 0..1 Stärke (nimmt ab, je näher die Reparatur rückt)
  function fire(ctx, s, t, k, seed) {
    const r = i => hash(seed, i);
    // Glutschein am Boden
    const gl = ctx.createRadialGradient(0, -s * 0.2, 0, 0, -s * 0.2, s * 1.6);
    gl.addColorStop(0, `rgba(255,120,40,${0.45 * k + 0.1 * Math.sin(t * 9 + seed)})`); gl.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 1.6, 0, Math.PI * 2); ctx.fill();
    // Rauchsäule: Ballen steigen auf, werden größer und blasser
    const n = 3 + Math.round(4 * k);
    for (let i = 0; i < n; i++) {
      const p = (t * 0.32 + i / n + r(i) * 0.2) % 1;
      const x = (r(i + 9) - 0.5) * s * 0.8 + p * s * (0.9 + r(i + 3)) + Math.sin(t * 1.3 + i) * s * 0.15;
      const y = -s * 0.9 - p * s * (3.2 + 2 * k);
      const rr = s * (0.28 + p * 0.85);
      ctx.fillStyle = `rgba(${38 + p * 40},${36 + p * 40},${40 + p * 40},${(0.7 * k + 0.2) * (1 - p * 0.85)})`;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
    }
    // Flammenzungen
    const fl = 2 + Math.round(2 * k);
    for (let i = 0; i < fl; i++) {
      const fx = (i - (fl - 1) / 2) * s * 0.38 + (r(i + 20) - 0.5) * s * 0.2;
      const h = s * (0.55 + 0.5 * k) * (0.75 + 0.35 * Math.sin(t * 11 + i * 2.1 + seed));
      const fy = -s * (0.25 + r(i + 30) * 0.5);
      const g = ctx.createLinearGradient(fx, fy, fx, fy - h);
      g.addColorStop(0, 'rgba(255,240,170,0.95)'); g.addColorStop(0.45, 'rgba(255,140,40,0.85)'); g.addColorStop(1, 'rgba(200,40,10,0)');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(fx - s * 0.16, fy); ctx.quadraticCurveTo(fx - s * 0.2, fy - h * 0.5, fx + Math.sin(t * 7 + i) * s * 0.1, fy - h);
      ctx.quadraticCurveTo(fx + s * 0.2, fy - h * 0.5, fx + s * 0.16, fy); ctx.closePath(); ctx.fill();
    }
    // Funken
    for (let i = 0; i < 4; i++) {
      const p = (t * 1.1 + i * 0.27 + r(i + 40)) % 1;
      ctx.fillStyle = `rgba(255,210,120,${(1 - p) * k})`;
      ctx.fillRect((r(i + 50) - 0.5) * s + Math.sin(t * 3 + i) * s * 0.2, -s * 0.6 - p * s * 1.8, 1.3, 1.3);
    }
  }
  // Instandsetzung: Gerüst-Funkenregen und grüner Ring
  function repairFx(ctx, x, y, age, s) {
    const p = Math.min(1, age / 2.6);
    ctx.save(); ctx.translate(x, y);
    if (p < 0.7) { ctx.globalAlpha = 1 - p / 0.7; scaffold(ctx, s * 0.9, age * 3, Math.min(1, p / 0.6)); ctx.globalAlpha = 1; }
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i - 4.5) * 0.28, d = p * s * 3;
      ctx.fillStyle = `rgba(255,236,150,${1 - p})`; ctx.fillRect(Math.cos(a) * d, -s + Math.sin(a) * d + p * p * s * 2, 1.6, 1.6);
    }
    ctx.restore();
    for (let i = 0; i < 2; i++) {
      const q = p - i * 0.15; if (q < 0 || q > 1) continue;
      ctx.strokeStyle = `rgba(124,255,154,${0.9 * (1 - q)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - s * 0.6, 6 + q * 34, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function burst(ctx, x, y, age, col) {
    for (let i = 0; i < 3; i++) {
      const p = age / 2.5 - i * 0.12; if (p < 0 || p > 1) continue;
      ctx.strokeStyle = col.replace('A', String(0.9 * (1 - p))); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 6 + p * 46, 0, Math.PI * 2); ctx.stroke();
    }
    const p = Math.min(1, age / 2.5);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      ctx.fillStyle = `rgba(255,230,150,${1 - p})`;
      ctx.fillRect(x + Math.cos(a) * p * 40, y + Math.sin(a) * p * 40 - p * p * 10, 2, 2);
    }
  }

  // Zeichnet die Ansicht; gibt Treffpunkte zurück
  function draw(canvas, ctx, W, H, s, pl) {
    const v = viewOf(canvas);
    const now = performance.now();
    const dt = Math.min(0.1, (now - v.last) / 1000); v.last = now;
    const wall = now / 1000;
    if (!v.hover) v.clock += dt;
    const t = v.clock;
    const f = s.factions[0];
    PV.color = f.color;
    // Hintergrund
    const bg = ctx.createRadialGradient(W * 0.2, H * 0.1, 10, W * 0.5, H * 0.5, W * 0.9);
    bg.addColorStop(0, '#16223f'); bg.addColorStop(0.5, '#080d1c'); bg.addColorStop(1, '#03050b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    stars(ctx, W, H, pl.seed, wall);
    const sun = ctx.createRadialGradient(-W * 0.05, -H * 0.1, 0, -W * 0.05, -H * 0.1, W * 0.6);
    sun.addColorStop(0, 'rgba(255,240,200,0.35)'); sun.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);

    const cx = W * 0.5, cy = H * 0.55, R = Math.min(W * 0.3, H * 0.38);
    const spin = 2;
    const spinRate = spin * 0.004 * (1 + (pl.seed % 7) / 7);
    const steps = 720;
    const rot = t * spinRate;
    const ro = Math.floor(((rot % 1) + 1) % 1 * steps) / steps;
    const lvl = b => (pl.buildings && pl.buildings[b]) || 0;
    const q0 = pl.queue[0];
    const y = ST.Game.planetYield(s, pl);
    const prog = q0 ? Math.min(1, q0.progress / q0.cost.ind) : 0;
    const spots = [];
    // Fertigstellungen starten, sobald der Planet zum ersten Mal zu sehen ist
    if (PV.pending[pl.id]) { PV.pending[pl.id].forEach(e => PV.fx.push(Object.assign({ planetId: pl.id, t0: wall + 0.3 }, e))); delete PV.pending[pl.id]; }
    PV.fx = PV.fx.filter(e => wall - e.t0 < (e.kind === 'project' ? 6 : 3));
    const dmgT = b => (pl.dmg && pl.dmg[b] > 0 && lvl(b) && pl.owner != null) ? pl.dmg[b] : 0;
    const DT = ST.Game.DAMAGE_TURNS || 4;
    const fx = PV.fx.filter(e => e.planetId === pl.id && wall >= e.t0);

    // Orbit: Werft und Raumhafen
    const orbits = [];
    if (lvl('shipyard') || (q0 && q0.kind === 'ship')) orbits.push({ b: 'shipyard', ro: R * 1.55, sp: 0.18, ph: 0.4 });
    if (lvl('spaceport') || (q0 && q0.kind === 'building' && q0.id === 'spaceport')) orbits.push({ b: 'spaceport', ro: R * 1.3, sp: -0.26, ph: 2.2 });
    const orbPos = o => { const a = t * o.sp + o.ph; return { x: cx + Math.cos(a) * o.ro, y: cy + Math.sin(a) * o.ro * 0.28, back: Math.sin(a) < 0 }; };
    const drawOrbit = (o, back) => {
      const p = orbPos(o); if (p.back !== back) return;
      ctx.strokeStyle = 'rgba(180,200,240,0.12)'; ctx.lineWidth = 1;
      const sc = R * 0.11;
      if (o.b === 'shipyard') {
        const shipQ = q0 && q0.kind === 'ship';
        station(ctx, p.x, p.y, sc, t, shipQ, prog, f.color, shipQ ? q0.id : null);
        spots.push({ x: p.x + (shipQ ? sc * 1.5 : 0), y: p.y, r: sc * (shipQ ? 3.2 : 1.8), b: 'shipyard', label: ST.bName('shipyard', lvl('shipyard')), sub: shipQ ? ST.T('s_' + q0.id) : null });
      } else {
        ctx.save(); ctx.translate(p.x, p.y);
        // Orbitalhafen: Solarflügel mit Zellraster, Mittelturm, Andockring, Positionslichter
        for (const sd of [-1, 1]) {
          ctx.fillStyle = '#8a96a8'; ctx.fillRect(sd > 0 ? sc * 0.3 : -sc * 0.75, -sc * 0.05, sc * 0.45, sc * 0.1);
          const x0 = sd > 0 ? sc * 0.75 : -sc * 1.95;
          const pg = ctx.createLinearGradient(x0, -sc * 0.35, x0 + sc * 1.2, sc * 0.35); pg.addColorStop(0, '#2c5aa8'); pg.addColorStop(0.5, '#4f86d8'); pg.addColorStop(1, '#1d3d78');
          ctx.fillStyle = pg; ctx.fillRect(x0, -sc * 0.35, sc * 1.2, sc * 0.7);
          ctx.strokeStyle = 'rgba(180,210,255,0.55)'; ctx.lineWidth = 0.5;
          for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x0 + sc * 0.3 * i, -sc * 0.35); ctx.lineTo(x0 + sc * 0.3 * i, sc * 0.35); ctx.stroke(); }
          ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + sc * 1.2, 0); ctx.stroke();
          ctx.strokeStyle = '#c9d3e6'; ctx.strokeRect(x0, -sc * 0.35, sc * 1.2, sc * 0.7);
        }
        const tg = ctx.createLinearGradient(-sc * 0.35, 0, sc * 0.35, 0); tg.addColorStop(0, '#f2f5fa'); tg.addColorStop(1, '#6b778a');
        ctx.fillStyle = tg; ctx.fillRect(-sc * 0.3, -sc * 0.85, sc * 0.6, sc * 1.7);
        ctx.fillStyle = COL.spaceport; ctx.fillRect(-sc * 0.3, -sc * 0.2, sc * 0.6, sc * 0.12);
        ctx.strokeStyle = '#dfe6f0'; ctx.lineWidth = Math.max(0.8, sc * 0.1); ctx.beginPath(); ctx.ellipse(0, sc * 0.85, sc * 0.45, sc * 0.15, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(255,230,160,0.95)'; for (let i = 0; i < 3; i++) ctx.fillRect(-sc * 0.12, -sc * 0.65 + i * sc * 0.28, sc * 0.24, sc * 0.07);
        if (Math.sin(wall * 5) > 0) { ctx.fillStyle = '#7cff9a'; ctx.fillRect(sc * 1.95 - 1, -1, 2, 2); ctx.fillStyle = '#ff6a5a'; ctx.fillRect(-sc * 1.95 - 1, -1, 2, 2); }
        if (q0 && q0.kind === 'building' && q0.id === 'spaceport') scaffold(ctx, sc * 0.8, wall, prog);
        if (dmgT('spaceport')) { ctx.translate(sc * 0.2, sc * 0.4); fire(ctx, sc * 0.6, wall, Math.min(1, 0.35 + 0.65 * dmgT('spaceport') / DT), pl.seed + 77); }
        ctx.restore();
        for (const e of fx) if (e.kind === 'repair' && e.b === 'spaceport') repairFx(ctx, p.x, p.y, wall - e.t0, sc);
        spots.push({ x: p.x, y: p.y, r: sc * 1.8, b: 'spaceport', label: ST.T('b_spaceport') + ' · ' + ST.T('level') + ' ' + lvl('spaceport'), sub: dmgT('spaceport') ? ST.T('pvDamaged', { n: dmgT('spaceport') }) : null });
        // Fähren zwischen Planet und Hafen
        for (let i = 0; i < 2; i++) {
          const k = (wall * 0.25 + i * 0.5) % 1;
          const sx = cx + (p.x - cx) * k, sy = cy - R * 0.3 + (p.y - cy + R * 0.3) * k;
          ctx.fillStyle = `rgba(255,220,140,${Math.sin(k * Math.PI)})`; ctx.fillRect(sx, sy, 2, 2);
        }
      }
    };
    orbits.forEach(o => drawOrbit(o, true));

    // Planet
    ST.PlanetGfx.draw(ctx, cx, cy, R, pl, t, { dpr: window.devicePixelRatio || 1, spin, force: true });

    // Oberflächenbauwerke (nur sichtbare Seite), hinten zuerst
    const items = [];
    for (const b of SURFACE) {
      const n = lvl(b);
      const building = q0 && q0.kind === 'building' && q0.id === b;
      if (!n && !building) continue;
      const copies = Math.max(1, Math.min(3, n));
      for (let c = 0; c < copies; c++) {
        // Bauwerke bleiben der Kamera zugewandt und schwanken leicht mit der Drehung
        const sway = Math.sin(t * 0.12 + pl.seed) * 0.12;
        const lam = SITES[b][0] + sway + c * 0.2 + (hash(pl.seed, SURFACE.indexOf(b) + 1) - 0.5) * 0.15;
        const lat = SITES[b][1] + (c ? (c % 2 ? 0.1 : -0.1) : 0);
        const p = project(cx, cy, R, lam, lat);
        if (p.nz < 0.12) continue;
        items.push({ b, p, main: c === 0, building: building && c === 0, n });
      }
    }
    // Weltwunder: hoher Turm mit Lichtsäule
    const wq = q0 && q0.kind === 'wonder';
    if (pl.wonder || wq) {
      const sway = Math.sin(t * 0.12 + pl.seed) * 0.12;
      const p = project(cx, cy, R, 0.3 + sway, -0.92);
      if (p.nz > 0.12) items.push({ b: 'wonder', p, main: true, building: wq, n: pl.wonder ? 1 : 0 });
    }
    // Ruinen der Ithraner
    if (pl.ruin) {
      const sway = Math.sin(t * 0.12 + pl.seed) * 0.12;
      const p = project(cx, cy, R, -0.95 + sway, -0.2);
      if (p.nz > 0.12) items.push({ b: 'ruin', p, main: true, building: q0 && q0.kind === 'dig', n: 1 });
    }
    // Kammer unter der Hauptstadt (Heimatwelt)
    if (pl.chamber && !pl.ruin) {
      const sway = Math.sin(t * 0.12 + pl.seed) * 0.12;
      const p = project(cx, cy, R, -0.95 + sway, -0.2);
      if (p.nz > 0.12) items.push({ b: 'chamber', p, main: true, building: q0 && q0.kind === 'chamber', n: 1 });
    }
    items.sort((a, b) => a.p.nz - b.p.nz);
    const pins = [];
    for (const it of items) {
      const { p } = it;
      const sz = R * 0.12 * (0.55 + 0.45 * p.nz) * (it.main ? 1 : 0.7);
      ctx.save(); ctx.translate(p.x, p.y);
      // Bauwerke stehen aufrecht wie ein Diorama und neigen sich nur leicht mit der Oberfläche
      ctx.rotate(p.nx * 0.35);
      ctx.globalAlpha = Math.min(1, (p.nz - 0.12) * 5);
      if (it.b === 'ruin' || it.b === 'chamber') { ruins(ctx, sz, wall, (pl.ruin || pl.chamber).stage); if (it.building) scaffold(ctx, sz * 0.8, wall, prog); }
      else if (it.b === 'wonder') { if (it.n) spire(ctx, sz, wall, PV.wonderCol(pl)); else { ctx.globalAlpha *= 0.35 + prog * 0.65; spire(ctx, sz * (0.4 + prog * 0.6), wall, PV.wonderCol(pl)); ctx.globalAlpha = 1; scaffold(ctx, sz * 1.1, wall, prog); } }
      else if (it.building && !it.n) scaffold(ctx, sz, wall, prog);
      else { structure(ctx, it.b, sz, p.lit, wall, pl.seed + SURFACE.indexOf(it.b)); if (it.building) scaffold(ctx, sz * 0.8, wall, prog); }
      // Beschädigt: es brennt und qualmt, je näher die Reparatur, desto schwächer
      const dm = it.b !== 'ruin' && it.b !== 'chamber' && it.b !== 'wonder' ? dmgT(it.b) : 0;
      if (dm) fire(ctx, sz * (it.main ? 1.5 : 1), wall, Math.min(1, 0.35 + 0.65 * dm / DT), pl.seed + SURFACE.indexOf(it.b) * 7 + (it.main ? 0 : 3));
      ctx.restore();
      // Forschungsstrahl aus dem Labor
      if (it.b === 'lab' && it.main && it.n && f.research.current) {
        const len = R * 0.9, ox = p.nx / Math.hypot(p.nx, p.ny || 1e-6), oy = p.ny / Math.hypot(p.nx, p.ny || 1e-6);
        const pulse = (wall * 0.8) % 1;
        const g = ctx.createLinearGradient(p.x, p.y, p.x + ox * len, p.y + oy * len);
        g.addColorStop(0, 'rgba(120,240,255,0.6)'); g.addColorStop(1, 'rgba(120,240,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2 * p.nz; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + ox * len, p.y + oy * len); ctx.stroke();
        ctx.fillStyle = `rgba(190,250,255,${1 - pulse})`; ctx.beginPath(); ctx.arc(p.x + ox * len * pulse, p.y + oy * len * pulse, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      if (it.main && p.nz > 0.3) {
        const ax = p.x + sz * 0.3, ay = p.y - sz * 2.3;
        const dmP = it.b !== 'ruin' && it.b !== 'chamber' && it.b !== 'wonder' ? dmgT(it.b) : 0;
        pins.push({ x: ax, y: ay - 13, ax, ay, icon: dmP ? 'repair' : it.b === 'chamber' ? 'ruin' : it.b, col: dmP ? '#ff7a5a' : it.b === 'ruin' || it.b === 'chamber' ? '#c79bff' : it.b === 'wonder' ? '#ffd86b' : COL[it.b], n: dmP ? dmP : it.b === 'ruin' || it.b === 'chamber' || it.b === 'wonder' ? 0 : it.n, b: it.b, dmg: !!dmP });
      }
      if (it.main && p.nz > 0.3) spots.push({ x: p.x, y: p.y, r: Math.max(12, sz * 2.2), b: it.b, label: it.b === 'ruin' ? ST.T('ruinTitle') : it.b === 'chamber' ? ST.T('chamberTitle') : it.b === 'wonder' ? ST.T('w_' + D().WONDERS[pl.type].id) : ST.T('b_' + it.b) + (it.n ? ' · ' + ST.T('level') + ' ' + it.n : ''), sub: it.building ? ST.T('underConstruction') : dmgT(it.b) && it.b !== 'ruin' && it.b !== 'chamber' && it.b !== 'wonder' ? ST.T('pvDamaged', { n: dmgT(it.b) }) : null });
      for (const e of fx) if (e.kind === 'repair' && e.b === it.b && it.main) repairFx(ctx, p.x, p.y, wall - e.t0, sz);
      for (const e of fx) if ((e.kind === 'building' || e.kind === 'wonder') && e.b === it.b && it.main) burst(ctx, p.x, p.y, wall - e.t0, 'rgba(255,215,110,A)');
    }

    // Plaketten über allen Bauwerken (nach den Bauwerken, damit sie oben liegen)
    for (const pn of pins) {
      const sp = spots.find(q => q.b === pn.b);
      if (pn.dmg) { const q = (wall * 0.8) % 1; ctx.strokeStyle = `rgba(255,110,80,${0.7 * (1 - q)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(pn.x, pn.y, 10 + q * 10, 0, Math.PI * 2); ctx.stroke(); }
      pin(ctx, pn.x, pn.y, pn.ax, pn.ay, pn.icon, pn.col, pn.n, v.hover && v.hover.b === pn.b);
      if (sp) spots.push(Object.assign({}, sp, { x: pn.x, y: pn.y, r: 12 }));
    }
    // Schild als Leuchthülle
    if (lvl('shield')) {
      const sd = dmgT('shield'), a = (0.12 + 0.05 * lvl('shield') + Math.sin(wall * 2) * 0.04) * (sd ? (Math.sin(wall * 23) > 0.2 ? 0.85 : 0.25) : 1);
      const g = ctx.createRadialGradient(cx, cy, R * 0.95, cx, cy, R * 1.16);
      g.addColorStop(0, 'rgba(110,180,255,0)'); g.addColorStop(0.7, `rgba(110,180,255,${a})`); g.addColorStop(1, 'rgba(110,180,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.16, 0, Math.PI * 2); ctx.fill();
      // wandernde Wabenlinie
      ctx.strokeStyle = `rgba(160,210,255,${a * 1.6})`; ctx.lineWidth = 1;
      const sa = wall * 0.6;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.08, sa, sa + 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.08, sa + Math.PI, sa + Math.PI + 0.6); ctx.stroke();
      spots.push({ x: cx + Math.cos(-2.3) * R * 1.08, y: cy + Math.sin(-2.3) * R * 1.08, r: 14, b: 'shield', label: ST.T('b_shield') + ' · ' + ST.T('level') + ' ' + lvl('shield'), sub: sd ? ST.T('pvDamaged', { n: sd }) : null });
    }
    projectLayer(ctx, pl, cx, cy, R, wall, fx);
    orbits.forEach(o => drawOrbit(o, false));
    for (const e of fx) if (e.kind === 'ship') { const o = orbits.find(o => o.b === 'shipyard'); if (o) { const p = orbPos(o); burst(ctx, p.x, p.y, wall - e.t0, 'rgba(140,210,255,A)'); } }

    // Hover: Ring und Beschriftung
    v.spots = spots;
    v.hover = v.mouse ? pick(spots, v.mouse.x, v.mouse.y) : null;
    canvas.style.cursor = v.hover ? 'pointer' : '';
    if (v.hover) {
      const h = v.hover;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.lineDashOffset = -wall * 10;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 0.8, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      const txt = h.label + (h.sub ? ' · ' + h.sub : '');
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      const w = ctx.measureText(txt).width + 14;
      const lx = Math.max(4, Math.min(W - w - 4, h.x - w / 2)), ly = Math.max(4, h.y - h.r - 24);
      ctx.fillStyle = 'rgba(6,10,20,0.88)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx, ly, w, 18, 9) : ctx.rect(lx, ly, w, 18); ctx.fill();
      ctx.fillStyle = '#e8eef8'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(txt, lx + 7, ly + 9);
    }
    // Statuszeile unten
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    let status = '';
    if (q0) status = `${ST.T('underConstruction')}: ${q0.kind === 'building' ? ST.bName(q0.id, q0.level) : q0.kind === 'wonder' ? ST.T('w_' + q0.id) : q0.kind === 'dig' ? ST.T('digItem', { n: q0.level }) : q0.kind === 'chamber' ? ST.T('chamberItem', { n: q0.level }) : q0.kind === 'tier' ? ST.T('tierItem', { name: ST.T('tierName' + q0.level) }) : q0.kind === 'project' ? ST.T('pj_' + q0.id) : ST.T('s_' + q0.id)} · ${Math.round(prog * 100)} %`;
    if (status) {
      const w = ctx.measureText(status).width + 16;
      ctx.fillStyle = 'rgba(6,10,20,0.75)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(8, H - 26, w, 18, 9) : ctx.rect(8, H - 26, w, 18); ctx.fill();
      ctx.fillStyle = '#ffd27a'; ctx.fillText(status, 16, H - 17);
    }
    const nd = ST.Game.damaged ? ST.Game.damaged(pl).length : 0;
    if (nd && pl.owner != null) {
      const txt = ST.T('pvDamagedN', { n: nd }), w = ctx.measureText(txt).width + 16;
      ctx.fillStyle = 'rgba(40,8,6,0.8)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W - w - 8, H - 26, w, 18, 9) : ctx.rect(W - w - 8, H - 26, w, 18); ctx.fill();
      ctx.fillStyle = '#ff9a7a'; ctx.textAlign = 'left'; ctx.fillText(txt, W - w, H - 17);
    }
    if (!spots.length && !q0) { ctx.fillStyle = 'rgba(200,210,230,0.7)'; ctx.textAlign = 'center'; ctx.fillText(ST.T('pvEmpty'), W / 2, H - 16); }
    void y;
    return spots;
  }

  const WCOL = { pop: '159,208,255', research: '95,211,211', credits: '255,216,107', sensor: '196,228,255', industry: '255,154,90', mining: '224,161,115', shield: '111,182,255' };
  const PV = { gfx: { rod, barrel, wheel, truss, dishShape }, draw, structure, fx: [], pending: {}, onPick: null, color: null, wonderCol: pl => `rgba(${WCOL[ST.DATA.WONDERS[pl.type].effect]},A)` };
  ST.PlanetView = PV;
})();
