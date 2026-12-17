// Ascendis: Glyph Crown – animierte Bühnenbilder für Ereignisse (eigene Grafik, alles per Canvas gezeichnet)
(function () {
  const rnd = seed => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  const TAU = Math.PI * 2;
  const hexRgb = h => { const n = parseInt(String(h || '#888888').slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
  const glow = (ctx, x, y, r, rgb, a) => {
    if (r <= 0 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  };
  const ship = (ctx, x, y, s, col, ang, cls, thrust) => { if (ST.ShipGfx) ST.ShipGfx.draw(ctx, x, y, s * 10, col, ang, cls, { thrust: thrust == null ? 0.9 : thrust, t: performance.now() / 1000 }); };
  const planet = (ctx, x, y, r, pl, t) => {
    if (pl && ST.PlanetGfx) ST.PlanetGfx.draw(ctx, x, y, r, pl, t, { dpr: window.devicePixelRatio || 1 });
    else { const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#6a8ab8'); g.addColorStop(1, '#0a0e18'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
    // Schattenseite für Tiefe
    const sh = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,8,0.55)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  };

  // Weltraum: Verlauf, Nebel in der Stimmungsfarbe, Sterne in zwei Ebenen (Parallaxe)
  let VAR = 0;
  function space(ctx, W, H, t, seed, neb) {
    seed += VAR * 7919;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#03050d'); g.addColorStop(1, '#070b18');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = rnd(seed);
    for (let i = 0; i < 5; i++) {
      const x = r() * W, y = r() * H, rr = (0.25 + r() * 0.35) * W, c = neb[i % neb.length];
      glow(ctx, x + Math.sin(t * 0.05 + i) * 10, y, rr, c, 0.09 + r() * 0.06);
    }
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 50 : 110, sp = layer ? 5 : 1.6;
      for (let i = 0; i < n; i++) {
        const x = ((r() * W - t * sp) % W + W) % W, y = r() * H, b = r();
        ctx.globalAlpha = (layer ? 0.5 : 0.3) + 0.4 * Math.abs(Math.sin(t * (0.6 + b) + i));
        ctx.fillStyle = b > 0.85 ? '#ffd9a8' : b > 0.7 ? '#a8c8ff' : '#ffffff';
        const s = layer ? 1.4 + b : 0.8;
        ctx.fillRect(x, y, s, s);
      }
    }
    ctx.globalAlpha = 1;
  }
  function vignette(ctx, W, H, a) {
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a || 0.55})`);
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  // Trümmerstücke, die sich langsam drehen
  function debris(ctx, W, H, t, seed, n, col, cx, cy, spread) {
    const r = rnd(seed);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = r() * spread, sz = 2 + r() * 6, rot = t * (r() - 0.5) * 1.4;
      const x = cx + Math.cos(a + t * 0.02) * d + Math.sin(t * 0.3 + i) * 3, y = cy + Math.sin(a + t * 0.02) * d * 0.55;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(-sz, -sz * 0.3); ctx.lineTo(sz * 0.4, -sz * 0.6); ctx.lineTo(sz, sz * 0.2); ctx.lineTo(-sz * 0.2, sz * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-sz * 0.5, -sz * 0.35, sz * 0.8, sz * 0.12);
      ctx.restore();
    }
  }
  function metalGrad(ctx, x0, y0, x1, y1, dark) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, dark ? '#2a3140' : '#7a8698'); g.addColorStop(0.45, dark ? '#1a1f2a' : '#4a5466'); g.addColorStop(1, '#0c0f16');
    return g;
  }

  // ---------- Bausteine der Ithraner ----------
  // Eine kantige Glyphe (jede Saat sieht anders aus)
  function glyph(ctx, x, y, s, a, seed, col) {
    if (a <= 0) return;
    const r = rnd(seed * 31 + 7);
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = `rgba(${col || '220,190,255'},${a})`; ctx.lineWidth = Math.max(1, s * 0.22); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, s, r() * TAU, r() * TAU + 3.5); ctx.stroke();
    for (let i = 0; i < 3; i++) { const a0 = r() * TAU, a1 = a0 + 1 + r() * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a0) * s * r(), Math.sin(a0) * s * r()); ctx.lineTo(Math.cos(a1) * s, Math.sin(a1) * s); ctx.stroke(); }
    ctx.restore();
  }
  // Schlankes Sichelschiff der Ithraner
  function ithShip(ctx, x, y, s, ang, a) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalAlpha = a == null ? 1 : a;
    glow(ctx, -s * 1.4, 0, s * 1.6, '190,150,255', 0.5);
    const g = ctx.createLinearGradient(0, -s, 0, s); g.addColorStop(0, '#d8ccff'); g.addColorStop(1, '#4a3a80');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(s * 1.6, 0); ctx.quadraticCurveTo(-s * 0.2, -s * 1.1, -s, -s * 0.9); ctx.quadraticCurveTo(-s * 0.1, -s * 0.2, -s * 0.6, 0); ctx.quadraticCurveTo(-s * 0.1, s * 0.2, -s, s * 0.9); ctx.quadraticCurveTo(-s * 0.2, s * 1.1, s * 1.6, 0); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // Herz der Ithraner: Kristallkugel mit innerem Licht
  function heart(ctx, x, y, r, t, rgb, a) {
    glow(ctx, x, y, r * 3.2, rgb, 0.4 * a);
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); g.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); g.addColorStop(0.5, `rgba(${rgb},${0.8 * a})`); g.addColorStop(1, `rgba(40,20,80,${0.9 * a})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.35 * a})`; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.35, t * 0.4 + i * 1.05, 0, TAU); ctx.stroke(); }
  }
  // Netz aus Sternen (der Chor); dim(i) 0..1 lässt Knoten verlöschen, tint(i) färbt sie
  function choirNet(ctx, W, H, t, seed, dim, tint, shift) {
    const r = rnd(seed), nodes = [];
    for (let i = 0; i < 20; i++) nodes.push([W * (0.06 + r() * 0.88), H * (0.1 + r() * 0.8)]);
    const pos = i => { const s = shift ? shift(i, nodes[i]) : 0; return [nodes[i][0] + s, nodes[i][1]]; };
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const [ax, ay] = pos(i), [bx, by] = pos(j), d = Math.hypot(ax - bx, ay - by);
      if (d > W * 0.2) continue;
      const a = Math.min(1 - dim(i), 1 - dim(j)) * 0.5;
      if (a <= 0.02) continue;
      ctx.strokeStyle = `rgba(${tint(i)},${a})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      const p = (t * 0.4 + i * 0.13 + j * 0.07) % 1; glow(ctx, ax + (bx - ax) * p, ay + (by - ay) * p, 5, tint(i), a * 1.6);
    }
    nodes.forEach((n, i) => { const [x, y] = pos(i), a = 1 - dim(i); glow(ctx, x, y, 14, a > 0.1 ? tint(i) : '90,90,110', 0.3 + 0.6 * a); ctx.fillStyle = a > 0.1 ? '#fff' : '#555a6a'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); });
    return nodes;
  }
  // Ein Bild je Kapitel
  const LORE = {
    // 1 Das Erwachen: sterbende rote Sonne, Schiffe falten den Raum und entkommen
    1(ctx, W, H, t, age) {
      space(ctx, W, H, t, 401, ['255,90,60', '120,40,40', '150,110,200']);
      const sx = -W * 0.08, sy = H * 0.55, sr = H * (0.75 + 0.03 * Math.sin(t * 0.8));
      glow(ctx, sx, sy, sr * 1.8, '255,90,40', 0.5);
      const g = ctx.createRadialGradient(sx + sr * 0.2, sy, sr * 0.1, sx, sy, sr); g.addColorStop(0, '#ffcf8a'); g.addColorStop(0.5, '#e0502a'); g.addColorStop(1, '#5a1208');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) { const a = -0.8 + i * 0.3 + Math.sin(t * 0.5 + i) * 0.05, f = 1 + 0.12 * Math.sin(t * 1.3 + i * 2); glow(ctx, sx + Math.cos(a) * sr * f, sy + Math.sin(a) * sr * f, 30, '255,140,70', 0.35); }
      // Faltungsringe und Schiffe
      for (let i = 0; i < 5; i++) {
        const p = ((t * 0.18 + i / 5) % 1), x = W * (0.3 + p * 0.75), y = H * (0.25 + (i % 3) * 0.22);
        ithShip(ctx, x, y, 9, -0.05, Math.min(1, (1 - p) * 3));
        if (p > 0.75) { const q = (p - 0.75) * 4; ctx.strokeStyle = `rgba(200,170,255,${1 - q})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x + 14, y, 4 + q * 16, 10 + q * 30, 0, 0, TAU); ctx.stroke(); }
      }
    },
    // 2 Die Saat: ein Saatschiff lässt leuchtende Keime auf leere Welten sinken, die Welten ergrünen
    2(ctx, W, H, t, age) {
      space(ctx, W, H, t, 402, ['90,200,140', '80,120,200', '160,120,220']);
      const k = Math.min(1, age / 5);
      const worlds = [[W * 0.18, H * 0.72, 26], [W * 0.42, H * 0.8, 34], [W * 0.68, H * 0.74, 24], [W * 0.88, H * 0.82, 30]];
      worlds.forEach(([x, y, r], i) => {
        const green = Math.max(0, Math.min(1, k * 4 - i * 0.7));
        const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 2, x, y, r);
        g.addColorStop(0, green > 0.5 ? '#8ee0a0' : '#a8a090'); g.addColorStop(0.6, green > 0.5 ? '#2f7a55' : '#5a5348'); g.addColorStop(1, '#10140f');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        glow(ctx, x, y, r * 1.6, '120,230,160', 0.35 * green);
      });
      const sx = W * (0.1 + ((t * 0.05) % 1) * 0.85), sy = H * 0.22;
      ithShip(ctx, sx, sy, 14, 0, 1);
      const r = rnd(9);
      for (let i = 0; i < 18; i++) { const p = (t * 0.25 + r()) % 1, x = W * (0.12 + r() * 0.8), y = sy + 10 + p * H * 0.55; glow(ctx, x, y, 6, '150,255,190', 0.9 * (1 - p)); }
    },
    // 3 Der Chor: Netz der Gedanken, eine Glyphe zeigt auf einen Stern
    3(ctx, W, H, t, age) {
      space(ctx, W, H, t, 403, ['170,120,255', '90,80,200', '120,200,255']);
      const nodes = choirNet(ctx, W, H, t, 55, () => 0, () => '200,160,255');
      const tgt = nodes[7], a = Math.min(1, Math.max(0, (age - 2) / 1.5));
      if (a > 0) { glow(ctx, tgt[0], tgt[1], 40 + 6 * Math.sin(t * 3), '255,214,120', 0.8 * a); ctx.strokeStyle = `rgba(255,214,120,${a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tgt[0], tgt[1], 18 + 3 * Math.sin(t * 3), 0, TAU); ctx.stroke(); glyph(ctx, tgt[0] - 40, tgt[1] - 30, 10, a, 3); }
    },
    // 4 Das Signal: Wellen von jenseits des Randes, die Knoten verstummen einer nach dem anderen
    4(ctx, W, H, t, age) {
      space(ctx, W, H, t, 404, ['120,140,200', '60,60,100', '200,200,255']);
      const front = W * 1.15 - ((age * 0.12) % 1.5) * W;
      choirNet(ctx, W, H, t, 55, i => 0, () => '200,160,255', null);
      ctx.fillStyle = 'rgba(3,5,13,0.55)'; ctx.fillRect(Math.max(0, front), 0, W, H);
      for (let i = 0; i < 6; i++) { const x = front + i * 26; ctx.strokeStyle = `rgba(220,230,255,${0.55 - i * 0.08})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(W * 1.6, H * 0.5, W * 1.6 - x, H * 1.1, 0, Math.PI * 0.75, Math.PI * 1.25); ctx.stroke(); }
    },
    // 5 Der Riss: der Chor zerbricht in Hörende (gold) und Wächter (blau)
    5(ctx, W, H, t, age) {
      space(ctx, W, H, t, 405, ['255,200,110', '110,180,255', '120,80,180']);
      const sp = Math.min(1, age / 3) * 40;
      choirNet(ctx, W, H, t, 55, () => 0, i => (i % 2 ? '255,200,110' : '120,190,255'), (i, n) => (n[0] < W / 2 ? -sp : sp));
      ctx.strokeStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(t * 9)})`; ctx.lineWidth = 2; ctx.beginPath();
      const r = rnd(Math.floor(t * 6)); ctx.moveTo(W / 2, 0); for (let y = 0; y <= H; y += 20) ctx.lineTo(W / 2 + (r() - 0.5) * 22, y); ctx.stroke();
      glow(ctx, W / 2, H / 2, 80, '255,255,255', 0.15);
    },
    // 6 Die Wächter: Ringe aus Glyphen schließen sich um den Kern des Signals
    6(ctx, W, H, t, age) {
      space(ctx, W, H, t, 406, ['170,120,255', '60,40,120', '90,140,220']);
      // Horizont mit Obelisken
      const g = ctx.createLinearGradient(0, H * 0.75, 0, H); g.addColorStop(0, '#1a1430'); g.addColorStop(1, '#07050e');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, H * 0.82); ctx.quadraticCurveTo(W / 2, H * 0.7, W, H * 0.82); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      for (let i = 0; i < 7; i++) { const x = W * (0.08 + i * 0.14), hh = 22 + (i % 3) * 14, y = H * 0.78 - Math.sin(i / 6 * Math.PI) * H * 0.05; ctx.fillStyle = '#120d22'; ctx.fillRect(x - 4, y - hh, 8, hh + 10); glow(ctx, x, y - hh, 6, '200,150,255', 0.6 + 0.3 * Math.sin(t * 2 + i)); }
      const cx = W * 0.5, cy = H * 0.4, k = Math.min(1, age / 4);
      heart(ctx, cx, cy, 18, t, '140,170,255', 1);
      for (let i = 0; i < 3; i++) { const rr = 90 - 40 * k + i * 14; ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * (i % 2 ? -0.25 : 0.25) + i); ctx.strokeStyle = 'rgba(200,160,255,0.75)'; ctx.lineWidth = 2.5; for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.arc(0, 0, rr, j * TAU / 5, j * TAU / 5 + TAU / 5 * (0.35 + 0.6 * k)); ctx.stroke(); } ctx.restore(); }
      ithShip(ctx, W * 0.84, H * 0.2 + Math.sin(t * 0.5) * 3, 18, Math.PI, 0.5);
    },
    // 7 Die Gärtner: Spiralgalaxie, die Gärten leuchten auf, einer davon in unserer Farbe
    7(ctx, W, H, t, age, o) {
      space(ctx, W, H, t, 407, ['150,120,255', '90,200,160', '255,200,140']);
      const cx = W * 0.5, cy = H * 0.5, r = rnd(17), rot = t * 0.04;
      glow(ctx, cx, cy, 70, '255,230,190', 0.5);
      for (let i = 0; i < 420; i++) { const arm = i % 2, d = Math.pow(r(), 0.7) * W * 0.42, a = arm * Math.PI + d / 60 + rot + (r() - 0.5) * 0.6; ctx.fillStyle = `rgba(${r() > 0.8 ? '255,220,180' : '190,200,255'},${0.35 + r() * 0.5})`; ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.42, 1.4, 1.4); }
      const k = Math.min(1, age / 3), own = hexRgb(o.color || '#4da3ff');
      for (let i = 0; i < 7; i++) {
        if (k < i / 7) continue;
        const d = W * (0.12 + i * 0.045), a = (i % 2) * Math.PI + d / 60 + rot, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.42, me = i === 4;
        ctx.strokeStyle = `rgba(${me ? own : '150,255,190'},0.25)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
        ctx.strokeStyle = `rgba(${me ? own : '150,255,190'},${me ? 0.9 : 0.6})`; ctx.lineWidth = me ? 2 : 1.2; ctx.beginPath(); ctx.arc(x, y, (me ? 9 : 6) + (me ? 2 * Math.sin(t * 4) : 0), 0, TAU); ctx.stroke();
        glow(ctx, x, y, me ? 26 : 12, me ? own : '150,255,190', 0.6);
      }
    },
    // 8 Der Schlüssel: ein großes Siegel, dessen Segmente aufgebrochen sind
    8(ctx, W, H, t, age, o) {
      space(ctx, W, H, t, 408, ['170,120,255', '255,120,120', '90,80,160']);
      const [n, m] = String(o.from || '3/9').split('/').map(Number), cx = W * 0.5, cy = H * 0.52, R = H * 0.38, seg = Math.max(3, m || 9);
      glow(ctx, cx, cy, R * 1.6, '170,120,255', 0.25 + 0.1 * Math.sin(t * 2));
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU - Math.PI / 2, a1 = a0 + TAU / seg * 0.86, open = i < n, push = open ? Math.min(1, age / 2) * 10 : 0;
        const mx = Math.cos((a0 + a1) / 2) * push, my = Math.sin((a0 + a1) / 2) * push;
        ctx.strokeStyle = open ? `rgba(255,170,150,${0.5 + 0.3 * Math.sin(t * 5 + i)})` : 'rgba(200,160,255,0.85)'; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(cx + mx, cy + my, R, a0, a1); ctx.stroke();
        glyph(ctx, cx + mx + Math.cos((a0 + a1) / 2) * R, cy + my + Math.sin((a0 + a1) / 2) * R, 4, open ? 0.4 : 0.9, i + 40);
        if (open) glow(ctx, cx + Math.cos((a0 + a1) / 2) * (R + 6), cy + Math.sin((a0 + a1) / 2) * (R + 6), 18, '255,150,130', 0.5);
      }
      heart(ctx, cx, cy, 16 + 2 * Math.sin(t * 6), t, '255,170,150', 0.9);
      for (let i = 0; i < 3; i++) { const p = (t * 0.5 + i / 3) % 1; ctx.strokeStyle = `rgba(255,170,150,${0.4 * (1 - p)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, 20 + p * R * 0.8, 0, TAU); ctx.stroke(); }
    },
    // 9 Die Wahl: Saal des Archivs, das Herz schwebt zwischen drei Lichtern
    9(ctx, W, H, t, age) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#06040e'); g.addColorStop(1, '#120c24'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Säulen in Perspektive
      for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, k = i % 3, x = W / 2 + s * (W * 0.12 + k * W * 0.13), w = 10 + k * 8; const gg = ctx.createLinearGradient(x - w, 0, x + w, 0); gg.addColorStop(0, '#0a0718'); gg.addColorStop(0.5, '#2a2050'); gg.addColorStop(1, '#0a0718'); ctx.fillStyle = gg; ctx.fillRect(x - w / 2, H * (0.1 - k * 0.05), w, H); glyph(ctx, x, H * 0.5, 5 + k, 0.4 + 0.3 * Math.sin(t * 2 + i), 60 + i); }
      ctx.fillStyle = 'rgba(170,120,255,0.07)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.95, W * 0.4, H * 0.12, 0, 0, TAU); ctx.fill();
      const cx = W / 2, cy = H * 0.45 + Math.sin(t * 0.8) * 4, a = Math.min(1, age / 2.5);
      [['255,210,120', -0.5], ['170,120,255', 0], ['150,220,255', 0.5]].forEach(([c, d], i) => { ctx.save(); ctx.globalAlpha = a * (0.5 + 0.2 * Math.sin(t * 2 + i)); const bg = ctx.createLinearGradient(cx, cy, cx + d * W * 0.6, 0); bg.addColorStop(0, `rgba(${c},0.6)`); bg.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + d * W * 0.6 - 30, 0); ctx.lineTo(cx + d * W * 0.6 + 30, 0); ctx.lineTo(cx + 6, cy); ctx.fill(); ctx.restore(); });
      heart(ctx, cx, cy, 26, t, '210,180,255', 1);
      const r = rnd(5); for (let i = 0; i < 30; i++) { const p = (t * 0.1 + r()) % 1; ctx.fillStyle = `rgba(220,200,255,${0.6 * (1 - p)})`; ctx.fillRect(W * (0.3 + r() * 0.4), H * (1 - p), 1.5, 1.5); }
    },
  };

  // Piratenschiffe im Überfall: Lage und Größe (gemeinsam für Grundbild und Gefecht)
  const PIR = [[0.72, 0.28, 3], [0.82, 0.5, 3.4], [0.7, 0.72, 2.6], [0.92, 0.3, 2.2], [0.9, 0.78, 2.2]];
  const pirXY = (W, H, t, i) => ({ x: W * PIR[i][0] + Math.sin(t * 0.8 + i) * 6 - ((t * 8) % 20), y: H * PIR[i][1] + Math.cos(t * 0.7 + i * 2) * 5 });
  const DRAW = {
    // Stapellauf: Schiff gleitet aus dem Orbitaldock, Klammern lösen sich, Triebwerke zünden, Lichtsalut
    launch(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', crgb = hexRgb(col), cls = o.cls || 'cruiser';
      const SH = ST.DATA && ST.DATA.SHIPS, size = (SH && SH[cls] && SH[cls].size) || 2, hs = 4.4 + Math.min(4, size) * 0.8;
      space(ctx, W, H, t, 191, [crgb, '90,170,255', '60,60,120']);
      if (pl) planet(ctx, W * 0.86, H * 1.18, H * 0.78, pl, t);
      // Zeitplan: 0–1.3 s Schweißfunken im Dock, 1.3–2.1 s Klammern lösen, danach Ausfahrt
      const rel = Math.min(1, Math.max(0, (age - 1.3) / 0.8)), go = Math.max(0, age - 2.1);
      const out = 1 - Math.pow(Math.max(0, 1 - go / 2.4), 3);
      const dockX = W * 0.3, dockY = H * 0.4, endX = W * 0.64;
      const sx = dockX + (endX - dockX) * out + (out >= 1 ? Math.sin(t * 0.6) * 3 : 0), sy = dockY + (out >= 1 ? Math.sin(t * 0.8) * 3 : 0);
      // Begleitschiffe (weitere fertige Schiffe dieser Runde) haben schon abgelegt
      const extra = (o.extra || '').split(',').filter(Boolean);
      const slots = [[0.8, 0.24], [0.82, 0.76], [0.93, 0.36], [0.94, 0.64]];
      extra.forEach((c, i) => {
        const a = Math.min(1, Math.max(0, (age - 2.4 - i * 0.25) / 0.8)), e = 1 - Math.pow(1 - a, 3);
        if (a <= 0) return;
        const [fx, fy] = slots[i], x = W * (fx - 0.12 * (1 - e)) + Math.sin(t * 0.7 + i) * 2, y = H * fy + Math.cos(t * 0.6 + i) * 2;
        ctx.save(); ctx.globalAlpha = e; ship(ctx, x, y, 2.2, col, 0, c, 0.5); ctx.restore();
      });
      // Werft: hinterer Gitterträger
      const x0 = W * 0.02, x1 = W * 0.52, top = dockY - H * 0.27, bot = dockY + H * 0.25;
      const truss = (y, h, back) => {
        ctx.fillStyle = metalGrad(ctx, 0, y, 0, y + h, back); ctx.fillRect(x0, y, x1 - x0, h);
        ctx.strokeStyle = back ? 'rgba(20,26,38,0.9)' : 'rgba(30,38,54,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let x = x0; x < x1 - 2; x += 18) { ctx.moveTo(x, y); ctx.lineTo(x + 18, y + h); ctx.moveTo(x + 18, y); ctx.lineTo(x, y + h); }
        ctx.stroke(); ctx.strokeStyle = 'rgba(200,215,235,0.35)'; ctx.strokeRect(x0, y, x1 - x0, h);
      };
      // Pylone
      for (let x = x0 + 30; x < x1; x += 110) { ctx.fillStyle = metalGrad(ctx, x, 0, x + 10, 0, true); ctx.fillRect(x, top, 10, bot - top); }
      // Hallenrückwand mit erleuchteten Fenstern
      ctx.fillStyle = 'rgba(14,18,28,0.75)'; ctx.fillRect(x0, top + 10, x1 - x0 - 40, bot - top - 20);
      { const r = rnd(9); for (let x = x0 + 8; x < x1 - 50; x += 14) for (let y = top + 18; y < bot - 16; y += 12) if (r() > 0.72) { ctx.fillStyle = `rgba(255,${200 + r() * 40 | 0},140,${0.25 + 0.15 * Math.sin(t * 2 + x)})`; ctx.fillRect(x, y, 6, 3); } }
      truss(top - 4, 18, true);
      // Kranarm über dem Dock mit Haken
      { const kx = x0 + 120 + 30 * Math.sin(t * 0.3); ctx.fillStyle = metalGrad(ctx, 0, top - 22, 0, top - 10, true); ctx.fillRect(x0 + 40, top - 22, 200, 10); ctx.fillStyle = '#9aa6b8'; ctx.fillRect(kx, top - 12, 4, 14 + 8 * Math.sin(t * 0.7)); }
      // Scheinwerferkegel auf das Schiff
      for (const [lx, ly] of [[x0 + 70, top + 10], [x0 + 260, top + 10], [x0 + 70, bot - 10], [x0 + 260, bot - 10]]) {
        const g = ctx.createLinearGradient(lx, ly, sx, sy); g.addColorStop(0, `rgba(220,235,255,${0.22 - 0.12 * out})`); g.addColorStop(1, 'rgba(220,235,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(lx - 4, ly); ctx.lineTo(sx - 30, sy - 26); ctx.lineTo(sx + 30, sy + 26); ctx.lineTo(lx + 4, ly); ctx.fill();
      }
      // Das neue Schiff
      const thrust = go > 0 ? 0.6 + 0.4 * Math.min(1, go / 0.5) : 0.05;
      if (go > 0 && go < 1.2) glow(ctx, sx - hs * 10, sy, 90 * (1 - go / 1.2), '180,220,255', 0.6);
      ship(ctx, sx, sy, hs, col, 0, cls, thrust);
      // Schweißfunken am Rumpf, solange das Schiff im Dock liegt
      if (age < 1.6) {
        const r = rnd(Math.floor(t * 14)), fa = age < 1.3 ? 1 : 1 - (age - 1.3) / 0.3;
        for (let i = 0; i < 3; i++) {
          const px = sx + (r() - 0.5) * hs * 16, py = sy + (r() < 0.5 ? -1 : 1) * hs * 3;
          glow(ctx, px, py, 10, '255,220,150', 0.8 * fa);
          for (let j = 0; j < 6; j++) { const a = r() * TAU, l = 4 + r() * 10; ctx.strokeStyle = `rgba(255,${180 + r() * 60 | 0},120,${0.8 * fa})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l + l * 0.5); ctx.stroke(); }
        }
      }
      // Halteklammern fahren auseinander
      const cg = hs * 4 + 6 + rel * 26;
      for (const dir of [-1, 1]) for (const cx of [dockX - hs * 5, dockX + hs * 3]) {
        const y = dir < 0 ? dockY - cg : dockY + cg;
        ctx.fillStyle = metalGrad(ctx, cx, 0, cx + 16, 0); ctx.fillRect(cx, dir < 0 ? top + 10 : y, 14, dir < 0 ? y - top - 10 : bot - 10 - y);
        ctx.fillStyle = '#c8d2e0'; ctx.fillRect(cx - 4, y - 3, 22, 6);
      }
      // Vorderer Gitterträger
      truss(bot - 10, 18, false);
      // Positionslichter: rot im Dock, grün nach dem Lösen
      const ready = rel >= 1, blink = Math.sin(t * 5) > 0;
      for (let x = x0 + 14; x < x1; x += 46) for (const y of [top + 5, bot - 1]) {
        const on = ready ? true : blink === (Math.round(x / 46) % 2 === 0);
        if (on) { ctx.fillStyle = ready ? '#7dffb0' : '#ff6a5a'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); glow(ctx, x, y, 9, ready ? '125,255,176' : '255,106,90', 0.5); }
      }
      // Lichtsalut nach der Ausfahrt
      if (go > 0.8) {
        for (let k = 0; k < 4; k++) {
          const p = ((go - 0.8) * 0.45 + k * 0.25) % 1, r = rnd(k * 31 + Math.floor((go - 0.8) * 0.45 + k * 0.25));
          const bx = W * (0.45 + r() * 0.45), by = H * (0.12 + r() * 0.35), rr = 10 + p * 42, tone = [crgb, '255,215,120', '140,220,255', '255,255,255'][k];
          for (let j = 0; j < 14; j++) { const a = j / 14 * TAU; ctx.fillStyle = `rgba(${tone},${0.9 * (1 - p)})`; ctx.fillRect(bx + Math.cos(a) * rr, by + Math.sin(a) * rr + p * p * 10, 2, 2); }
          glow(ctx, bx, by, 18 * (1 - p), tone, 0.5 * (1 - p));
        }
      }
    },
    // Werft ausgebaut: ein neues Hallenmodul gleitet heran und rastet ein, Lichter laufen an,
    // die jetzt baubaren Klassen erscheinen als Hologramm im Dock, das größte wird zum echten Rumpf
    yardup(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', crgb = hexRgb(col), lvl = Math.max(2, Math.min(3, +o.kind || 2));
      const cls = o.cls || (lvl === 3 ? 'battleship' : 'cruiser');
      space(ctx, W, H, t, 233 + lvl, [crgb, '90,170,255', '70,60,130']);
      if (pl) planet(ctx, W * 0.9, H * 1.2, H * 0.8, pl, t);
      const top = H * 0.08, bot = H * 0.72, x0 = W * 0.03, seg = W * 0.28;
      const oldEnd = x0 + seg * (lvl === 3 ? 1.6 : 1.25), newEnd = oldEnd + seg;
      // Zeitplan: 0.2–1.6 s Modul fährt heran, 1.6 s Einrasten, ab 2 s Lichter und Hologramme
      const slide = Math.min(1, Math.max(0, (age - 0.2) / 1.4)), e = 1 - Math.pow(1 - slide, 3);
      const modX = oldEnd + (W * 1.05 - oldEnd) * (1 - e);
      const hall = (xa, xb, dark, lit) => {
        ctx.fillStyle = 'rgba(14,18,28,0.8)'; ctx.fillRect(xa, top + 12, xb - xa, bot - top - 24);
        const r = rnd(Math.round(xa)); for (let x = xa + 8; x < xb - 10; x += 14) for (let y = top + 20; y < bot - 18; y += 12) if (r() > 0.75 && lit) { ctx.fillStyle = `rgba(255,${200 + r() * 40 | 0},140,${(0.2 + 0.15 * Math.sin(t * 2 + x)) * lit})`; ctx.fillRect(x, y, 6, 3); }
        for (const [y, h] of [[top, 16], [bot - 16, 16]]) {
          ctx.fillStyle = metalGrad(ctx, 0, y, 0, y + h, dark); ctx.fillRect(xa, y, xb - xa, h);
          ctx.strokeStyle = 'rgba(30,38,54,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath();
          for (let x = xa; x < xb - 2; x += 16) { ctx.moveTo(x, y); ctx.lineTo(Math.min(xb, x + 16), y + h); ctx.moveTo(Math.min(xb, x + 16), y); ctx.lineTo(x, y + h); }
          ctx.stroke(); ctx.strokeStyle = 'rgba(200,215,235,0.35)'; ctx.strokeRect(xa, y, xb - xa, h);
        }
        ctx.fillStyle = metalGrad(ctx, xa, 0, xa + 10, 0, true); ctx.fillRect(xa, top, 10, bot - top);
      };
      hall(x0, oldEnd, true, 1);
      // Neues Modul (heller, frisch) mit Schleppern an den Ecken, solange es fährt
      const lit = Math.min(1, Math.max(0, (age - 2) / 1.2));
      hall(modX, modX + seg, false, lit);
      ctx.fillStyle = metalGrad(ctx, modX + seg - 10, 0, modX + seg, 0); ctx.fillRect(modX + seg - 10, top, 10, bot - top);
      if (slide < 1) for (const y of [top - 10, bot + 10]) { ship(ctx, modX + seg + 22, y, 1.3, '#9aa6b8', Math.PI, 'freighter', 0.8); }
      // Einrasten: Lichtblitz und Funken an der Fuge
      const snap = age - 1.6;
      if (snap > 0 && snap < 1) {
        glow(ctx, oldEnd, (top + bot) / 2, H * 0.5 * (1 - snap), '200,230,255', 0.5 * (1 - snap));
        const r = rnd(Math.floor(t * 16));
        for (let i = 0; i < 10; i++) { const y = top + r() * (bot - top), a = r() * TAU, l = 6 + r() * 16; ctx.strokeStyle = `rgba(255,${190 + r() * 60 | 0},120,${1 - snap})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(oldEnd, y); ctx.lineTo(oldEnd + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
      }
      // Positionslichter laufen nacheinander an
      for (let x = x0 + 14, i = 0; x < newEnd; x += 40, i++) {
        const on = x < oldEnd ? true : lit * 12 > (x - oldEnd) / 40;
        if (!on || (x >= modX + seg)) continue;
        for (const y of [top + 4, bot - 4]) { ctx.fillStyle = '#7dffb0'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); glow(ctx, x, y, 8, '125,255,176', 0.45); }
      }
      // Hologramme der neuen Klassen im Dock, das Flaggschiff verfestigt sich
      const holo = Math.min(1, Math.max(0, (age - 2.2) / 0.8)), solid = Math.min(1, Math.max(0, (age - 3.6) / 1.2));
      const cx = (x0 + newEnd) / 2, cy = (top + bot) / 2 - H * 0.04;
      const size = (ST.DATA && ST.DATA.SHIPS[cls] && ST.DATA.SHIPS[cls].size) || 3, hs = 3.4 + Math.min(5, size) * 0.55;
      if (holo > 0) {
        const fl = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7);
        ctx.save(); ctx.globalAlpha = holo * (1 - solid) * 0.75 * fl; ctx.globalCompositeOperation = 'lighter';
        ship(ctx, cx, cy, hs, '#7fe3ff', 0, cls, 0); ctx.restore();
        if (solid > 0) { ctx.save(); ctx.globalAlpha = solid; ship(ctx, cx, cy, hs, col, 0, cls, 0.15); ctx.restore(); }
        // Projektorkegel und Scanlinie
        const g = ctx.createLinearGradient(0, bot - 16, 0, cy); g.addColorStop(0, `rgba(127,227,255,${0.25 * holo * (1 - solid)})`); g.addColorStop(1, 'rgba(127,227,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 8, bot - 16); ctx.lineTo(cx - hs * 9, cy); ctx.lineTo(cx + hs * 9, cy); ctx.lineTo(cx + 8, bot - 16); ctx.fill();
        const sy = cy - hs * 5 + ((t * 0.7) % 1) * hs * 10; ctx.fillStyle = `rgba(160,240,255,${0.5 * holo * (1 - solid)})`; ctx.fillRect(cx - hs * 9, sy, hs * 18, 1.5);
        // weitere Klassen klein darunter
        const extra = (o.extra || '').split(',').filter(Boolean);
        extra.forEach((c, i) => { const a = Math.min(1, Math.max(0, (age - 2.6 - i * 0.2) / 0.6)); if (a <= 0) return;
          const ex = cx + (i - (extra.length - 1) / 2) * W * 0.11, ey = bot - H * 0.1;
          ctx.save(); ctx.globalAlpha = a * 0.7; ctx.globalCompositeOperation = 'lighter'; ship(ctx, ex, ey, 1.8, '#7fe3ff', 0, c, 0); ctx.restore(); });
      }
      // Stufenzeichen oben rechts
      const em = Math.min(1, Math.max(0, (age - 2) / 0.6));
      if (em > 0) {
        const ex = W * 0.88, ey = H * 0.2, rr = 24 + 4 * Math.sin(t * 2);
        glow(ctx, ex, ey, rr * 2.4, crgb, 0.35 * em);
        ctx.strokeStyle = `rgba(255,215,120,${em})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, rr, 0, TAU); ctx.stroke();
        ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = `rgba(255,235,190,${em})`; ctx.fillText(lvl === 3 ? 'III' : 'II', ex, ey + 1);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      }
    },
    // Treibendes, uraltes Wrack, eigener Späher tastet es mit einem Scanstrahl ab
    derelict(ctx, W, H, t, pl) {
      space(ctx, W, H, t, 11, ['120,140,200', '60,80,140', '150,110,180']);
      planet(ctx, W * 0.1, H * 1.05, H * 0.62, pl, t);
      const cx = W * 0.56, cy = H * 0.5 + Math.sin(t * 0.4) * 4, ang = -0.18 + Math.sin(t * 0.15) * 0.04;
      debris(ctx, W, H, t, 5, 22, '#3a4252', cx, cy, W * 0.32);
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      const L = W * 0.36, B = H * 0.17;
      // Rumpf, in zwei Teile zerbrochen
      for (const [x0, x1, off] of [[-L * 0.5, L * 0.05, 0], [L * 0.12, L * 0.5, 6]]) {
        ctx.save(); ctx.translate(0, off); ctx.rotate(off ? 0.08 : 0);
        ctx.fillStyle = metalGrad(ctx, 0, -B, 0, B);
        ctx.beginPath(); ctx.moveTo(x0, -B * 0.5); ctx.lineTo(x0 + L * 0.06, -B); ctx.lineTo(x1 - L * 0.03, -B * 0.85); ctx.lineTo(x1, -B * 0.2);
        ctx.lineTo(x1 - L * 0.04, B * 0.1); ctx.lineTo(x1, B * 0.6); ctx.lineTo(x0 + L * 0.08, B * 0.9); ctx.lineTo(x0, B * 0.4); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1;
        for (let x = x0 + 10; x < x1 - 4; x += 14) { ctx.beginPath(); ctx.moveTo(x, -B * 0.9); ctx.lineTo(x, B * 0.8); ctx.stroke(); }
        // Rippen und Schrammen
        ctx.fillStyle = 'rgba(160,175,200,0.25)'; ctx.fillRect(x0 + 6, -B * 0.55, (x1 - x0) - 12, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x0 + 12, B * 0.15, (x1 - x0) * 0.5, B * 0.12);
        ctx.restore();
      }
      // Bruchkante mit glimmenden Leitungen
      for (let i = 0; i < 6; i++) { const y = -B * 0.7 + i * B * 0.28; ctx.strokeStyle = `rgba(255,${120 + i * 15},60,${0.4 + 0.3 * Math.sin(t * 3 + i)})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(L * 0.05, y); ctx.lineTo(L * 0.09 + Math.sin(t * 2 + i) * 3, y + 4); ctx.stroke(); }
      glow(ctx, L * 0.08, 0, B * 0.9, '255,140,60', 0.18 + 0.08 * Math.sin(t * 2.3));
      // Flackernde Positionslichter, eines fällt immer wieder aus
      const lights = [[-L * 0.4, -B * 0.6], [-L * 0.2, B * 0.5], [L * 0.3, -B * 0.5], [L * 0.45, B * 0.3]];
      lights.forEach(([x, y], i) => { const on = Math.sin(t * (1.3 + i * 0.7) + i * 2) > (i === 2 ? 0.6 : -0.2); if (on) glow(ctx, x, y, 7, i % 2 ? '120,220,255' : '255,90,80', 0.9); });
      // Fremde Schriftzeichen am Rumpf
      ctx.fillStyle = 'rgba(140,230,255,0.35)';
      for (let i = 0; i < 7; i++) { const x = -L * 0.38 + i * 9; ctx.fillRect(x, -B * 0.25, 5, 1.5); ctx.fillRect(x + (i % 2) * 3, -B * 0.25 + 3, 2, 4); }
      ctx.restore();
      // Späher mit Scanstrahl
      const sx = W * 0.86 + Math.sin(t * 0.5) * 8, sy = H * 0.22 + Math.cos(t * 0.6) * 5;
      const sweep = Math.sin(t * 0.9) * 0.35;
      const tx = cx + Math.cos(Math.PI * 0.95 + sweep) * -W * 0.05 + sweep * W * 0.35, ty = cy + sweep * H * 0.2;
      const bg = ctx.createLinearGradient(sx, sy, tx, ty);
      bg.addColorStop(0, 'rgba(110,220,255,0.45)'); bg.addColorStop(1, 'rgba(110,220,255,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx - 6, ty - H * 0.22); ctx.lineTo(tx + 6, ty + H * 0.22); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(160,240,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(tx - 2, ty - H * 0.2); ctx.lineTo(tx + 2, ty + H * 0.2); ctx.stroke();
      ship(ctx, sx, sy, 2.2, '#4da3ff', Math.PI + Math.atan2(ty - sy, tx - sx) + Math.PI, 'scout', 0.5);
    },
    // Handelsstation mit Ring und eine Karawane von Frachtern
    traders(ctx, W, H, t, pl) {
      space(ctx, W, H, t, 23, ['255,190,90', '200,120,60', '90,110,180']);
      planet(ctx, W * 0.86, H * 0.86, H * 0.5, pl, t);
      // Station
      const cx = W * 0.32, cy = H * 0.48, R = H * 0.3;
      ctx.save(); ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(40,46,60,1)'; ctx.lineWidth = R * 0.18; ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.34, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,160,180,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -R * 0.03, R, R * 0.34, 0, Math.PI, TAU); ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU + t * 0.25, x = Math.cos(a) * R, y = Math.sin(a) * R * 0.34;
        if (Math.sin(a) < 0) continue;
        ctx.fillStyle = (i + Math.floor(t * 2)) % 5 ? 'rgba(255,214,140,0.9)' : 'rgba(120,220,255,0.9)'; ctx.fillRect(x - 1.5, y - 1, 3, 2);
      }
      // Speichen und Kern
      ctx.strokeStyle = 'rgba(90,100,120,0.9)'; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + t * 0.25; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R * 0.34); ctx.stroke(); }
      ctx.fillStyle = metalGrad(ctx, -R * 0.2, -R * 0.6, R * 0.2, R * 0.6);
      ctx.fillRect(-R * 0.12, -R * 0.7, R * 0.24, R * 1.3);
      ctx.fillStyle = metalGrad(ctx, -R * 0.3, 0, R * 0.3, 0); ctx.beginPath(); ctx.ellipse(0, 0, R * 0.3, R * 0.16, 0, 0, TAU); ctx.fill();
      for (let i = 0; i < 6; i++) { ctx.fillStyle = `rgba(255,210,130,${0.5 + 0.4 * Math.sin(t * 2 + i)})`; ctx.fillRect(-R * 0.08 + (i % 2) * R * 0.1, -R * 0.6 + Math.floor(i / 2) * R * 0.2, R * 0.05, R * 0.06); }
      glow(ctx, 0, -R * 0.72, 10, '255,80,80', 0.5 + 0.5 * Math.sin(t * 3));
      // vordere Ringhälfte
      ctx.strokeStyle = 'rgba(70,78,96,1)'; ctx.lineWidth = R * 0.18; ctx.beginPath(); ctx.ellipse(0, 0, R, R * 0.34, 0, 0.05, Math.PI - 0.05); ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * TAU + t * 0.25, x = Math.cos(a) * R, y = Math.sin(a) * R * 0.34;
        if (Math.sin(a) >= 0) { ctx.fillStyle = (i + Math.floor(t * 2)) % 5 ? 'rgba(255,214,140,0.9)' : 'rgba(120,220,255,0.9)'; ctx.fillRect(x - 1.5, y - 1, 3, 2); }
      }
      ctx.restore();
      // Karawane auf einer Bahn zur Station
      for (let i = 0; i < 5; i++) {
        const k = ((t * 0.06 + i * 0.2) % 1), x = W * 1.05 - k * W * 0.7, y = H * 0.2 + k * H * 0.22 + Math.sin(i) * 8;
        const s = 1.6 + (1 - k) * 0.8;
        ship(ctx, x, y, s, i % 2 ? '#f0b429' : '#d9a24a', Math.PI - 0.3, i === 2 ? 'transport' : 'freighter', 0.9);
        // Container im Schlepp
        ctx.fillStyle = ['#c0392b', '#2980b9', '#27ae60'][i % 3]; ctx.fillRect(x + 14 * s, y - 4 * s, 7 * s, 5 * s);
        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 14 * s, y - 4 * s, 7 * s, 1);
      }
      glow(ctx, W * 0.5, H * 0.3, W * 0.4, '255,190,90', 0.05);
    },
    // Piratenschiffe greifen an: rote Alarmstimmung, Laserbolzen, Schildflackern am Planeten
    pirates(ctx, W, H, t, pl, o) {
      const gone = (o && o.gone) || [];
      space(ctx, W, H, t, 37, ['200,40,40', '120,30,60', '60,40,90']);
      const px = W * 0.16, py = H * 0.62, pr = H * 0.42;
      planet(ctx, px, py, pr, pl, t);
      // Schild am Planeten flackert bei Treffern
      const hit = (t * 1.7) % 1 < 0.12;
      ctx.strokeStyle = `rgba(110,190,255,${hit ? 0.7 : 0.18})`; ctx.lineWidth = hit ? 3 : 1.5; ctx.beginPath(); ctx.arc(px, py, pr * 1.12, -1.2, 1.1); ctx.stroke();
      if (hit) glow(ctx, px + pr * 1.1, py - pr * 0.3, 30, '140,210,255', 0.6);
      // Angreifer in Formation
      PIR.forEach(([fx, fy, s], i) => {
        if (gone.includes(i)) return;
        const { x, y } = pirXY(W, H, t, i);
        ship(ctx, x, y, s, '#d03a2f', Math.PI, i === 1 ? 'destroyer' : 'raider', 1);
        // Laserbolzen Richtung Planet
        const ph = (t * 1.7 + i * 0.23) % 1;
        const bx = x - ph * (x - px - pr), by = y + ph * (py - y) * 0.6;
        ctx.strokeStyle = 'rgba(255,90,70,0.95)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 18, by - ph * 2); ctx.stroke();
        glow(ctx, bx, by, 8, '255,90,70', 0.6);
      });
      // Totenkopfflagge als Rumpfmarke wäre zu viel: stattdessen roter Alarm-Puls
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(200,20,20,${0.05 + pulse * 0.07})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255,60,60,${0.25 + pulse * 0.35})`; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);
    },
    // Piraten abgewehrt: eigene Schiffe vor dem Planeten, Piraten brennen und fliehen nach rechts
    pirates_won(ctx, W, H, t, pl, o) {
      space(ctx, W, H, t, 37, ['60,120,200', '40,80,140', '90,60,140']);
      const px = W * 0.14, py = H * 0.6, pr = H * 0.42;
      planet(ctx, px, py, pr, pl, t);
      // Schild hält: ruhiger blauer Bogen
      ctx.strokeStyle = 'rgba(110,190,255,0.45)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, pr * 1.12, -1.2, 1.1); ctx.stroke();
      glow(ctx, px + pr * 1.1, py - pr * 0.2, 40, '140,210,255', 0.25);
      const col = (o && o.color) || '#4da3ff';
      // Verteidiger halten Position und feuern
      // Wer wirklich gekämpft hat: eigene Schiffe im System, sonst die Batterien am Boden
      const f = pirForce(o || {}), known = !!f.ships;
      const def = known ? ownSprites(f).map(u => [u.fx, u.fy, u.sz, u.cls, u.n]) : [[0.36, 0.34, 2.8, 'destroyer'], [0.42, 0.6, 2.4, 'fighter'], [0.33, 0.8, 2.2, 'fighter']];
      if (known) for (let i = 0; i < Math.min(4, f.bat || 0); i++) {
        const an = -0.75 + i * 0.42, bx = px + Math.cos(an) * pr, by = py + Math.sin(an) * pr, cyc = (t * 0.8 + i * 0.29) % 1;
        ctx.fillStyle = '#9fb3cc'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, TAU); ctx.fill(); glow(ctx, bx, by, 9, '140,220,255', 0.6);
        if (cyc < 0.15) beam(ctx, bx, by, W * (0.75 + i * 0.05), H * (0.3 + i * 0.16), 2.5, '140,220,255', 0.7 * (1 - cyc / 0.15));
      }
      def.forEach(([fx, fy, sz, cls, n], i) => {
        const x = W * fx + Math.sin(t * 0.9 + i) * 4, y = H * fy + Math.cos(t * 0.8 + i) * 4;
        ship(ctx, x, y, sz, col, 0, cls, 0.6);
        if (n > 1) { ctx.font = 'bold 10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(220,235,255,0.85)'; ctx.fillText('×' + n, x - sz * 9, y + sz * 7 + 8); }
        if (D().SHIPS[cls] && D().SHIPS[cls].wings) for (let w = 0; w < 3; w++) { const a = t * 1.4 + w * TAU / 3; ship(ctx, x + 40 + Math.cos(a) * 30, y + Math.sin(a) * 18, 0.75, col, a + Math.PI / 2, 'fighter', 0.8); }
        const ph = (t * 1.4 + i * 0.31) % 1, bx = x + 30 + ph * W * 0.35, by = y + Math.sin(i) * ph * 20;
        ctx.strokeStyle = 'rgba(120,220,255,0.95)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20, by); ctx.stroke();
        glow(ctx, bx + 20, by, 7, '120,220,255', 0.7);
      });
      // Piraten auf der Flucht, einer explodiert in Schleife
      const run = (t * 22) % (W * 0.3);
      [[0.78, 0.3, 2.4], [0.88, 0.58, 2.2], [0.8, 0.82, 1.8]].forEach(([fx, fy, sz], i) => {
        const x = W * fx + run * (0.6 + i * 0.2), y = H * fy + Math.sin(t + i) * 5;
        if (x < W + 40) ship(ctx, x, y, sz, '#d03a2f', 0, 'raider', 1);
      });
      const ex = W * 0.66, ey = H * 0.46, cyc = (t * 0.6) % 1;
      glow(ctx, ex, ey, 20 + cyc * 60, '255,170,80', 0.8 * (1 - cyc));
      debris(ctx, W, H, t, 5, 14, '255,180,110', ex, ey, 20 + cyc * 80);
      glow(ctx, W * 0.5, H * 0.2, W * 0.45, '120,200,255', 0.06);
    },
    // Planet geplündert: Brände auf der Oberfläche, Rauch, Piraten ziehen mit Beute ab
    pirates_lost(ctx, W, H, t, pl) {
      space(ctx, W, H, t, 38, ['200,70,30', '120,40,30', '60,40,70']);
      const px = W * 0.3, py = H * 0.62, pr = H * 0.46;
      planet(ctx, px, py, pr, pl, t);
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
      const r = rnd(17);
      for (let i = 0; i < 8; i++) {
        const a = -0.4 + r() * 2.2, d = Math.sqrt(r()) * pr * 0.8, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d * 0.8;
        const fl = 0.6 + 0.4 * Math.sin(t * 6 + i * 2.1);
        glow(ctx, x, y, pr * 0.13 * fl, '255,120,40', 0.7);
        ctx.fillStyle = 'rgba(255,220,150,0.9)'; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = 'rgba(10,5,5,0.25)'; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      ctx.restore();
      // Rauchfahnen steigen auf
      for (let i = 0; i < 6; i++) {
        const k = (t * 0.12 + i / 6) % 1, x = px + pr * 0.2 + i * 8 + k * 40, y = py - pr * 0.55 - k * 70;
        ctx.fillStyle = `rgba(60,50,50,${0.35 * (1 - k)})`; ctx.beginPath(); ctx.arc(x, y, 10 + k * 26, 0, TAU); ctx.fill();
      }
      // Piraten ziehen mit Containern ab
      const run = (t * 16) % (W * 0.25);
      [[0.62, 0.3, 2.6, 'destroyer'], [0.72, 0.55, 2.2, 'raider'], [0.66, 0.8, 2, 'raider']].forEach(([fx, fy, sz, cls], i) => {
        const x = W * fx + run, y = H * fy + Math.sin(t * 0.8 + i) * 4;
        ship(ctx, x, y, sz, '#d03a2f', 0, cls, 1);
        ctx.fillStyle = ['#c0392b', '#d4a017', '#2980b9'][i]; ctx.fillRect(x - 22 * sz / 2.4, y - 4, 9, 7);
      });
      ctx.fillStyle = 'rgba(160,30,10,0.08)'; ctx.fillRect(0, 0, W, H);
    },
    // Seuche: Planet nah, grüne Herde breiten sich aus, Quarantäne-Bojen blinken
    plague(ctx, W, H, t, pl) {
      space(ctx, W, H, t, 41, ['80,200,120', '40,120,80', '90,90,140']);
      const px = W * 0.5, py = H * 0.58, pr = H * 0.46;
      planet(ctx, px, py, pr, pl, t);
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
      const r = rnd(9);
      for (let i = 0; i < 9; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * pr * 0.85, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d * 0.8;
        const grow = (Math.sin(t * 0.5 + i) * 0.5 + 0.5) * 0.6 + 0.4;
        glow(ctx, x, y, pr * 0.22 * grow, '120,255,110', 0.35);
        ctx.fillStyle = 'rgba(190,255,150,0.6)'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill();
      }
      ctx.restore();
      glow(ctx, px, py, pr * 1.35, '120,255,140', 0.08 + 0.04 * Math.sin(t * 1.3));
      // Quarantänering aus Bojen
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU + t * 0.12, x = px + Math.cos(a) * pr * 1.35, y = py + Math.sin(a) * pr * 0.42 - pr * 0.05;
        const front = Math.sin(a) > 0;
        ctx.fillStyle = front ? '#8a96a8' : '#4a5260'; ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
        if ((Math.floor(t * 2) + i) % 3 === 0) glow(ctx, x, y - 3, 7, '255,170,40', front ? 0.95 : 0.5);
        if (front) { ctx.strokeStyle = 'rgba(255,170,40,0.25)'; ctx.lineWidth = 1; const a2 = (i + 1) / 12 * TAU + t * 0.12; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px + Math.cos(a2) * pr * 1.35, py + Math.sin(a2) * pr * 0.42 - pr * 0.05); ctx.stroke(); }
      }
      // Sporenwolken treiben vorbei
      for (let i = 0; i < 26; i++) { const k = (t * 0.03 + i / 26) % 1, x = W * (1.1 - k * 1.2), y = H * (0.15 + (i * 37 % 70) / 100); ctx.globalAlpha = 0.25 * Math.sin(k * Math.PI); glow(ctx, x, y, 14, '150,255,140', 0.5); }
      ctx.globalAlpha = 1;
    },
    // Raumanomalie: wirbelnder Riss mit Blitzen, eine Sonde nähert sich
    anomaly(ctx, W, H, t, pl, o) {
      space(ctx, W, H, t, 53, ['170,90,255', '80,60,200', '255,90,200']);
      planet(ctx, W * 0.9, H * 0.15, H * 0.2, pl, t);
      const cx = W * 0.47, cy = H * 0.5, R = H * 0.42;
      glow(ctx, cx, cy, R * 1.6, '160,90,255', 0.25);
      // Spiralarme
      for (let arm = 0; arm < 4; arm++) {
        for (let i = 0; i < 70; i++) {
          const k = i / 70, a = arm / 4 * TAU + k * 5 - t * 0.9, d = R * (0.08 + k);
          const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.5;
          ctx.fillStyle = `rgba(${200 - k * 60},${140 - k * 60},255,${(1 - k) * 0.8})`;
          ctx.beginPath(); ctx.arc(x, y, (1 - k) * 4 + 0.8, 0, TAU); ctx.fill();
        }
      }
      glow(ctx, cx, cy, R * 0.3, '255,255,255', 0.9);
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.08, R * 0.05, 0, 0, TAU); ctx.fill();
      // Verzerrungsringe nach außen
      for (let i = 0; i < 3; i++) { const k = (t * 0.35 + i / 3) % 1; ctx.strokeStyle = `rgba(200,170,255,${0.4 * (1 - k)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(cx, cy, R * (0.2 + k * 1.2), R * (0.1 + k * 0.6), 0, 0, TAU); ctx.stroke(); }
      // Blitze
      if ((t * 1.3) % 1 < 0.25) {
        const r = rnd(Math.floor(t * 1.3) + 3);
        for (let b = 0; b < 2; b++) {
          let x = cx, y = cy; const a = r() * TAU;
          ctx.strokeStyle = 'rgba(230,210,255,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y);
          for (let s = 0; s < 8; s++) { x += Math.cos(a) * R * 0.12 + (r() - 0.5) * 18; y += Math.sin(a) * R * 0.08 + (r() - 0.5) * 14; ctx.lineTo(x, y); }
          ctx.stroke(); glow(ctx, x, y, 12, '230,210,255', 0.6);
        }
      }
      // Sonde
      if (o && o.noProbe) return;
      const k = (t * 0.05) % 1, sx = W * (0.95 - k * 0.3), sy = H * (0.8 - k * 0.15);
      ship(ctx, sx, sy, 2, '#4da3ff', Math.atan2(cy - sy, cx - sx), 'scout', 0.7);
      glow(ctx, sx, sy, 6, '120,220,255', 0.5 + 0.5 * Math.sin(t * 6));
    },
    // Flüchtlinge: beschädigter Konvoi, hinten eine brennende Welt
    refugees(ctx, W, H, t, pl) {
      space(ctx, W, H, t, 67, ['255,120,60', '120,80,160', '60,90,160']);
      // ferne zerstörte Welt
      const fx = W * 0.86, fy = H * 0.3, fr = H * 0.17;
      const fg = ctx.createRadialGradient(fx - fr * 0.3, fy - fr * 0.3, fr * 0.1, fx, fy, fr);
      fg.addColorStop(0, '#5a2a1a'); fg.addColorStop(1, '#120606'); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy, fr, 0, TAU); ctx.fill();
      const r = rnd(4);
      for (let i = 0; i < 7; i++) { const a = r() * TAU, d = r() * fr * 0.8; glow(ctx, fx + Math.cos(a) * d, fy + Math.sin(a) * d, 6 + r() * 6, '255,120,40', 0.5 + 0.3 * Math.sin(t * 2 + i)); }
      glow(ctx, fx, fy, fr * 1.8, '255,100,40', 0.15);
      // eigene Welt vorne
      planet(ctx, W * 0.05, H * 0.95, H * 0.55, pl, t);
      // Konvoi
      const convoy = [[0.62, 0.42, 3.2, 'colony'], [0.5, 0.56, 2.4, 'transport'], [0.72, 0.6, 2.2, 'freighter'], [0.58, 0.72, 1.8, 'transport'], [0.8, 0.48, 1.6, 'colony']];
      convoy.forEach(([x0, y0, s, cls], i) => {
        const x = W * x0 - (t * 3) % 40 + Math.sin(t * 0.5 + i) * 4, y = H * y0 + Math.cos(t * 0.6 + i) * 3;
        ship(ctx, x, y, s, '#9aa6b8', Math.PI + 0.25, cls, i % 2 ? 0.4 + 0.4 * Math.abs(Math.sin(t * 7 + i)) : 0.8);
        // Rauchfahne aus Schäden
        for (let k = 0; k < 7; k++) { const p = ((t * 0.6 + k / 7 + i * 0.13) % 1); ctx.globalAlpha = 0.35 * (1 - p); glow(ctx, x + p * 50 * (s / 2), y - 4 - p * 10, 4 + p * 10, '120,120,130', 0.6); }
        ctx.globalAlpha = 1;
        if (Math.sin(t * 5 + i * 3) > 0.92) glow(ctx, x + 4, y - 3, 10, '255,180,80', 0.9);
      });
    },
    // Erzader: Querschnitt durch den Boden, eine Ader glüht, ein Bohrturm frisst sich hinein
    orevein(ctx, W, H, t, pl) {
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.3);
      g.addColorStop(0, '#0b1020'); g.addColorStop(1, '#2a3550'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.3);
      const r0 = rnd(3); ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { ctx.globalAlpha = 0.3 + 0.4 * Math.abs(Math.sin(t + i)); ctx.fillRect(r0() * W, r0() * H * 0.25, 1, 1); } ctx.globalAlpha = 1;
      if (pl) planet(ctx, W * 0.84, H * 0.1, H * 0.07, pl, t);
      // Gesteinsschichten
      const layers = ['#4a3a2c', '#3a2e24', '#2e251e', '#241d18', '#1a1512'];
      layers.forEach((c, i) => {
        const y0 = H * (0.3 + i * 0.14);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += W / 30) ctx.lineTo(x, y0 + Math.sin(x * 0.02 + i * 2) * 6 + Math.sin(x * 0.07 + i) * 3);
        ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      });
      const r = rnd(12); ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 70; i++) { const x = r() * W, y = H * 0.34 + r() * H * 0.66; ctx.beginPath(); ctx.ellipse(x, y, 2 + r() * 6, 1 + r() * 3, r(), 0, TAU); ctx.fill(); }
      // Die Ader: verzweigter Riss mit pulsierendem Glühen und Kristallen
      const pulse = 0.6 + 0.4 * Math.sin(t * 2);
      const pts = []; for (let i = 0; i <= 24; i++) { const x = W * (0.12 + i / 24 * 0.8); pts.push([x, H * (0.68 + Math.sin(i * 0.7) * 0.07 + Math.sin(i * 2.1) * 0.025)]); }
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? `rgba(255,230,150,${pulse})` : `rgba(255,150,40,${0.35 * pulse})`; ctx.lineWidth = pass ? 2.5 : 14; ctx.lineJoin = 'round';
        ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      }
      // Lichtwelle entlang der Ader
      const wi = Math.floor(((t * 0.35) % 1) * pts.length); if (pts[wi]) glow(ctx, pts[wi][0], pts[wi][1], 40, '255,210,120', 0.55);
      pts.forEach(([x, y], i) => {
        if (i % 3) return;
        ctx.fillStyle = i % 2 ? '#9fd8ff' : '#ffd37a';
        ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill();
        glow(ctx, x, y, 12, i % 2 ? '160,220,255' : '255,210,120', 0.35 * pulse);
      });
      // Bohrturm an der Oberfläche
      const bx = W * 0.38, gy = H * 0.3;
      ctx.strokeStyle = '#8a96a8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx - 22, gy); ctx.lineTo(bx, gy - 60); ctx.lineTo(bx + 22, gy); ctx.stroke();
      for (let k = 1; k < 5; k++) { const y = gy - k * 12, w = 22 * (1 - k / 5); ctx.beginPath(); ctx.moveTo(bx - w, y); ctx.lineTo(bx + w, y); ctx.stroke(); }
      glow(ctx, bx, gy - 60, 8, '255,80,80', 0.5 + 0.5 * Math.sin(t * 3));
      // Bohrgestänge nach unten bis zur Ader
      const depth = H * 0.62;
      ctx.fillStyle = '#5a6476'; ctx.fillRect(bx - 2, gy, 4, depth - gy);
      const rot = t * 8;
      ctx.save(); ctx.translate(bx, depth); ctx.fillStyle = '#c9d3e6'; ctx.beginPath(); ctx.moveTo(-7, -6); ctx.lineTo(7, -6); ctx.lineTo(0, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; for (let k = 0; k < 3; k++) { const y = -4 + ((rot + k * 4) % 12); ctx.beginPath(); ctx.moveTo(-5 + y * 0.3, y - 2); ctx.lineTo(5 - y * 0.3, y); ctx.stroke(); }
      ctx.restore();
      // Funken an der Bohrspitze
      for (let i = 0; i < 10; i++) { const p = (t * 1.5 + i / 10) % 1, a = -Math.PI / 2 + (i / 10 - 0.5) * 2.4; ctx.fillStyle = `rgba(255,210,120,${1 - p})`; ctx.fillRect(bx + Math.cos(a) * p * 30, depth + Math.sin(a) * p * 24 + p * p * 20, 2, 2); }
      glow(ctx, bx, depth, 26, '255,190,90', 0.5);
      // Förderband mit Erzbrocken
      ctx.fillStyle = '#2a3140'; ctx.fillRect(bx + 24, gy - 8, W * 0.3, 5);
      for (let x = (t * 20) % 18; x < W * 0.3; x += 18) { ctx.fillStyle = x % 36 < 18 ? '#c48a5a' : '#9fd8ff'; ctx.beginPath(); ctx.arc(bx + 24 + x, gy - 11, 3, 0, TAU); ctx.fill(); }
    },
    // Ankunft: Flotte fällt aus dem Sprung, Lichtstreifen, Blitz, dann Formation vor dem Ziel
    arrival(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age;
      space(ctx, W, H, t, 71, ['90,150,255', '60,90,180', '140,120,220']);
      if (pl) planet(ctx, W * 0.8, H * 0.62, H * 0.5, pl, t);
      else { glow(ctx, W * 0.8, H * 0.5, H * 0.6, '255,220,150', 0.5); glow(ctx, W * 0.8, H * 0.5, H * 0.12, '255,255,240', 1); }
      // Sprungstreifen, die mit der Zeit kürzer werden
      const warp = Math.max(0, 1 - age / 1.6);
      if (warp > 0) {
        const r = rnd(5);
        for (let i = 0; i < 60; i++) {
          const y = r() * H, x = r() * W, len = (40 + r() * 160) * warp;
          const g = ctx.createLinearGradient(x - len, y, x, y);
          g.addColorStop(0, 'rgba(150,200,255,0)'); g.addColorStop(1, `rgba(200,230,255,${0.8 * warp})`);
          ctx.strokeStyle = g; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x, y); ctx.stroke();
        }
      }
      // Formation: Hauptschiff vorn, Begleiter daneben; sie bremsen nach dem Sprung ab
      const ease = 1 - Math.pow(Math.max(0, 1 - age / 1.8), 3);
      const fx = W * (-0.1 + 0.55 * ease) + Math.sin(t * 0.6) * 4, fy = H * 0.48 + Math.cos(t * 0.5) * 3;
      const col = o.color || '#4da3ff', cls = o.cls || 'cruiser';
      const wing = [[-60, -38, 1.6], [-60, 38, 1.6], [-110, -70, 1.2], [-110, 70, 1.2]];
      wing.forEach(([dx, dy, sc], i) => ship(ctx, fx + dx + Math.sin(t + i) * 2, fy + dy, sc, col, 0.04, i < 2 ? cls : 'fighter', 0.6 + 0.4 * warp));
      ship(ctx, fx, fy, 3.4, col, 0.04, cls, 0.7 + 0.3 * warp);
      // Sprungblitz am Austrittspunkt
      if (age < 1.2) { const k = age / 1.2; glow(ctx, fx + 20, fy, 160 * (0.4 + k), '190,225,255', 0.9 * (1 - k)); }
      // Zielmarkierung am Planeten
      if (pl && age > 1) {
        const a = Math.min(1, (age - 1) / 0.6);
        ctx.strokeStyle = `rgba(120,210,255,${0.7 * a})`; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 20;
        ctx.beginPath(); ctx.arc(W * 0.8, H * 0.62, H * 0.5 + 10, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
    },
    // Systemkarte in der Draufsicht: Stern in der Mitte, Umlaufbahnen, Planeten mit Namen und Besitzerfarbe, eigene Flotte am Rand
    sysmap(ctx, W, H, t, pl, o) {
      const STAR = { yellow: '255,214,120', white: '220,232,255', blue: '140,180,255', red: '255,120,90', orange: '255,170,90', neutron: '180,150,255' };
      const sc = STAR[o.star] || STAR.yellow, st = ST.Main && ST.Main.state;
      ctx.fillStyle = '#050812'; ctx.fillRect(0, 0, W, H);
      const r0 = rnd(13); for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + r0() * 0.35})`; ctx.fillRect(r0() * W, r0() * H, 1, 1); }
      const cx = W * 0.5, cy = H * 0.5, list = (o.planets || []).slice(0, 6), n = list.length;
      const maxR = W * 0.44, k = Math.min(0.55, H * 0.4 / maxR); // Ellipse für leichte Schrägsicht
      glow(ctx, cx, cy, H * 0.45, sc, 0.35); glow(ctx, cx, cy, H * 0.12, sc, 1); glow(ctx, cx, cy, H * 0.05, '255,255,250', 1);
      list.forEach((p, i) => {
        const R = maxR * (0.32 + 0.68 * (n === 1 ? 0.5 : i / (n - 1)));
        ctx.strokeStyle = 'rgba(150,180,230,0.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, R, R * k, 0, 0, TAU); ctx.stroke();
      });
      const pos = list.map((p, i) => {
        const R = maxR * (0.32 + 0.68 * (n === 1 ? 0.5 : i / (n - 1)));
        // gleichmäßig verteilte Winkel, damit sich Planeten und Namen nicht überdecken
        const a = 0.6 + i * (TAU / Math.max(1, n)) * 0.92 + t * 0.03 / (1 + i * 0.5);
        return { p, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R * k, r: 5 + (p.size || 3) * 1.7 };
      }).sort((a, b) => a.y - b.y);
      for (const q of pos) {
        const own = q.p.owner != null && st ? st.factions[q.p.owner].color : null;
        if (own) { ctx.strokeStyle = own; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 3, 0, TAU); ctx.stroke(); }
        const hl = o.hl != null && o.hl === q.p.id;
        if (hl) glow(ctx, q.x, q.y, q.r * 3, '120,220,255', 0.45 + 0.15 * Math.sin(t * 5));
        planet(ctx, q.x, q.y, q.r, q.p, t);
        if (hl) {
          // Zielklammern um den hervorgehobenen Planeten
          const b = q.r + 6, L = 5; ctx.strokeStyle = 'rgba(140,230,255,0.95)'; ctx.lineWidth = 1.5;
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(q.x + dx * b, q.y + dy * (b - L)); ctx.lineTo(q.x + dx * b, q.y + dy * b); ctx.lineTo(q.x + dx * (b - L), q.y + dy * b); ctx.stroke(); }
        }
        if (q.p.ruin && q.p.ruin.stage < 3) glow(ctx, q.x + q.r * 0.6, q.y - q.r * 0.6, 7, '200,140,255', 0.9);
        ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(q.p.name, q.x + 1, q.y + q.r + 13);
        ctx.fillStyle = hl ? '#bfefff' : own || '#c9d3e6'; ctx.fillText(q.p.name, q.x, q.y + q.r + 12);
      }
      if (!n) { ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#8592ad'; ctx.fillText('—', cx, cy + H * 0.3); }
      // eigene Flotte am Rand des Systems, mit Puls
      const fx = W * 0.1, fy = H * 0.2;
      ship(ctx, fx, fy, 1.3, o.color || '#4da3ff', 0.35, o.cls || 'fighter', 0.5);
      const pr = (t * 0.8) % 1; ctx.strokeStyle = `rgba(120,210,255,${1 - pr})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(fx, fy, 8 + pr * 14, 0, TAU); ctx.stroke();
    },
    // Entdeckung: Stern und Planeten tauchen nacheinander aus dem Sensorbild auf, Scanringe, goldener Funkenregen
    discovery(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age;
      const STAR = { yellow: '255,214,120', white: '220,232,255', blue: '140,180,255', red: '255,120,90', orange: '255,170,90', neutron: '180,150,255' };
      const sc = STAR[o.star] || STAR.yellow;
      space(ctx, W, H, t, 97, ['255,210,120', sc, '190,140,255']);
      // Zentralstern am linken Rand
      const sx = W * 0.06, sy = H * 0.5, pulse = 1 + 0.05 * Math.sin(t * 2);
      glow(ctx, sx, sy, H * 1.1 * pulse, sc, 0.35); glow(ctx, sx, sy, H * 0.35, sc, 0.9); glow(ctx, sx, sy, H * 0.12, '255,255,250', 1);
      if (o.star === 'neutron') {
        // Pulsarstrahlen
        const a = t * 1.6;
        for (const d of [0, Math.PI]) {
          const g = ctx.createLinearGradient(sx, sy, sx + Math.cos(a + d) * W, sy + Math.sin(a + d) * W * 0.3);
          g.addColorStop(0, 'rgba(200,180,255,0.6)'); g.addColorStop(1, 'rgba(200,180,255,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a + d) * W, sy + Math.sin(a + d) * W * 0.3); ctx.stroke();
        }
      }
      // Sensorwelle läuft einmal von links nach rechts
      const wave = age / 1.6;
      if (wave < 1.2) {
        const x = wave * W * 1.1; const g = ctx.createLinearGradient(x - 80, 0, x, 0);
        g.addColorStop(0, 'rgba(120,220,255,0)'); g.addColorStop(1, `rgba(120,220,255,${0.35 * (1.2 - wave)})`);
        ctx.fillStyle = g; ctx.fillRect(x - 80, 0, 80, H);
      }
      // Planeten auf ihren Bahnen, einer nach dem anderen erfasst
      const list = (o.planets && o.planets.length ? o.planets : pl ? [pl] : []).slice(0, 5);
      list.forEach((p, i) => {
        const n = list.length, x = W * (n === 1 ? 0.62 : 0.3 + 0.6 * i / (n - 1)), y = H * (0.5 + (i % 2 ? 0.1 : -0.06)) + Math.sin(t * 0.5 + i) * 3;
        const r = H * (0.06 + 0.03 * (p.size || 3)) * (n > 3 ? 0.85 : 1);
        const ti = 0.5 + i * 0.45, k = Math.max(0, Math.min(1, (age - ti) / 0.5));
        if (k <= 0) return;
        // Umlaufbahn
        ctx.strokeStyle = `rgba(160,190,240,${0.12 * k})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(sx, sy, x - sx, (x - sx) * 0.18 + 10, 0, -0.5, 0.5); ctx.stroke();
        ctx.globalAlpha = k; planet(ctx, x, y, r, p, t); ctx.globalAlpha = 1;
        // Scanring beim Erfassen
        const ra = age - ti;
        if (ra < 1.4) { ctx.strokeStyle = `rgba(140,230,255,${0.8 * (1 - ra / 1.4)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + ra * 50, 0, TAU); ctx.stroke(); }
        // Zielklammern
        const b = r + 8, L = 7; ctx.strokeStyle = `rgba(140,230,255,${0.6 * k})`; ctx.lineWidth = 1.5;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(x + dx * b, y + dy * (b - L)); ctx.lineTo(x + dx * b, y + dy * b); ctx.lineTo(x + dx * (b - L), y + dy * b); ctx.stroke(); }
        // Ruinen funkeln violett
        if (p.ruin && p.ruin.stage < 3) { const tw = 0.6 + 0.4 * Math.sin(t * 4 + i); glow(ctx, x + r * 0.4, y - r * 0.3, 14, '200,140,255', 0.8 * tw * k); ctx.fillStyle = `rgba(240,220,255,${tw * k})`; ctx.fillRect(x + r * 0.4 - 1.5, y - r * 0.3 - 1.5, 3, 3); }
        // reiche Welten glänzen golden
        if (p.rich > 0) glow(ctx, x, y, r * 1.6, '255,210,110', 0.18 * k * (0.7 + 0.3 * Math.sin(t * 2 + i)));
      });
      // Eigene Flotte vorn links, gerade aus dem Sprung
      const ease = 1 - Math.pow(Math.max(0, 1 - age / 1.4), 3), warp = Math.max(0, 1 - age / 1.2);
      const fx = W * (-0.05 + 0.3 * ease), fy = H * 0.22;
      if (warp > 0) { const r = rnd(9); for (let i = 0; i < 30; i++) { const y = r() * H, x = r() * W * 0.6, len = (30 + r() * 120) * warp; ctx.strokeStyle = `rgba(200,230,255,${0.6 * warp})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x, y); ctx.stroke(); } }
      ship(ctx, fx, fy, 2.2, o.color || '#4da3ff', -0.05, o.cls || 'scout', 0.6 + 0.4 * warp);
      // Goldener Funkenregen zur Feier
      const fa = age - 1.2;
      if (fa > 0) {
        const r = rnd(31);
        for (let i = 0; i < 70; i++) {
          const ang = r() * TAU, sp = 40 + r() * 160, life = 1.6 + r() * 1.4, p = ((fa + r() * 3) % 3.2) / life;
          if (p > 1 || (fa < 3 && fa * 1.2 < r() * 3)) continue;
          const cx = W * 0.55, cy = H * 0.4, x = cx + Math.cos(ang) * sp * p * 1.6, y = cy + Math.sin(ang) * sp * p + p * p * 40;
          const c = i % 3 ? '255,214,120' : '170,220,255';
          ctx.fillStyle = `rgba(${c},${1 - p})`; ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }
    },
    // Neue Kolonie: Kolonieschiff schwebt über dem Planeten, Landekapseln gehen nieder, Lichter gehen an, Leuchtkugeln steigen auf
    colony(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age;
      space(ctx, W, H, t, 83, ['95,211,138', '80,140,220', '240,200,110']);
      const px = W * 0.5, py = H * 1.45, pr = H * 1.05;
      planet(ctx, px, py, pr, pl, t);
      glow(ctx, px, py - pr, W * 0.45, '140,230,170', 0.12 + 0.05 * Math.sin(t * 1.4));
      const col = o.color || '#4da3ff';
      // Schiff über dem Horizont
      const sx = W * 0.5 + Math.sin(t * 0.4) * 10, sy = H * 0.22 + Math.cos(t * 0.5) * 3;
      ship(ctx, sx, sy, 3.6, col, 0, 'colony', 0.4);
      // Landekapseln mit Bremsflamme
      for (let i = 0; i < 5; i++) {
        const k = ((age * 0.45 + i * 0.21) % 1.4) / 1.4, x = sx + (i - 2) * 34 * k, y = sy + 14 + k * (py - pr - sy + 20);
        if (k > 0.95) continue;
        ctx.fillStyle = '#c9d3e6'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        glow(ctx, x, y + 5, 9, '255,190,90', 0.7);
      }
      // Lichter der Siedlung gehen nach und nach an
      const r = rnd(pl ? pl.seed || 7 : 7), on = Math.min(40, Math.floor(age * 10));
      for (let i = 0; i < on; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 1.1, d = pr - 2 - r() * 6, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d;
        glow(ctx, x, y, 5, '255,220,140', 0.6 + 0.3 * Math.sin(t * 3 + i)); ctx.fillStyle = '#fff3c4'; ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
      }
      // Leuchtkugeln zur Feier
      for (let i = 0; i < 6; i++) {
        const p = ((t * 0.4 + i / 6) % 1), bx = W * (0.15 + (i * 0.67 % 1) * 0.7), by = H * (0.75 - p * 0.55);
        const c = ['95,211,138', '255,207,90', '120,200,255'][i % 3];
        if (p < 0.7) { ctx.fillStyle = `rgba(${c},${0.9})`; ctx.fillRect(bx - 1, by - 1, 2, 2); glow(ctx, bx, by, 6, c, 0.5); }
        else { const q = (p - 0.7) / 0.3; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; ctx.fillStyle = `rgba(${c},${1 - q})`; ctx.fillRect(bx + Math.cos(a) * q * 26, H * (0.75 - 0.7 * 0.55) + Math.sin(a) * q * 26 + q * q * 8, 2, 2); } }
      }
    },
    // ---------- Besondere Momente ----------
    // Erstkontakt: ein fremdes Schiff taucht aus dem Dunkel auf, beide Seiten tasten sich mit Lichtsignalen ab
    contact(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, oc = o.ocolor || '#c070ff', orgb = hexRgb(oc);
      space(ctx, W, H, t, 131, [orgb, '70,90,160', '140,110,200']);
      if (pl) planet(ctx, W * 0.5, H * 1.25, H * 0.75, pl, t);
      // Fremdes Schiff schält sich aus dem Schatten
      const k = Math.min(1, age / 2.2), ease = 1 - Math.pow(1 - k, 3);
      const ax = W * (0.95 - 0.22 * ease) + Math.sin(t * 0.5) * 5, ay = H * 0.42 + Math.cos(t * 0.4) * 4;
      glow(ctx, ax, ay, H * 0.45, orgb, 0.18 * ease);
      ctx.globalAlpha = 0.25 + 0.75 * ease; ship(ctx, ax, ay, 4.2, oc, Math.PI, o.ocls || 'cruiser', 0.35); ctx.globalAlpha = 1;
      // Eigener Späher links
      const sx = W * (0.08 + 0.14 * Math.min(1, age / 1.4)) + Math.sin(t * 0.6) * 4, sy = H * 0.46 + Math.cos(t * 0.7) * 3;
      ship(ctx, sx, sy, 2.4, o.color || '#4da3ff', 0, 'scout', 0.4);
      // Lichtsignale hin und her: Wellenringe, die abwechselnd von beiden Seiten ausgehen
      if (age > 1.2) for (let i = 0; i < 4; i++) {
        const p = ((t * 0.55 + i * 0.25) % 1), fromUs = i % 2 === 0;
        const x0 = fromUs ? sx + 20 : ax - 30, x1 = fromUs ? ax - 30 : sx + 20, x = x0 + (x1 - x0) * p, y = sy + (ay - sy) * (fromUs ? p : 1 - p);
        const c = fromUs ? '120,210,255' : orgb;
        ctx.strokeStyle = `rgba(${c},${0.7 * Math.sin(p * Math.PI)})`; ctx.lineWidth = 1.5;
        for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.arc(x, y, 6 + r * 5, fromUs ? -0.7 : Math.PI - 0.7, fromUs ? 0.7 : Math.PI + 0.7); ctx.stroke(); }
      }
      // Fremde Schriftzeichen ziehen wie eine Übersetzung durchs Bild
      if (age > 2) {
        const a = Math.min(1, (age - 2) / 0.8), r = rnd(17);
        for (let i = 0; i < 18; i++) {
          const x = W * 0.34 + i * W * 0.018, y = H * 0.27 + Math.sin(t * 2 + i) * 2, on = r() > 0.25;
          if (!on) continue;
          ctx.fillStyle = `rgba(${orgb},${0.65 * a})`; ctx.fillRect(x, y, 5, 1.6); ctx.fillRect(x + (i % 3), y + 3, 1.6, 5); if (i % 2) ctx.fillRect(x + 3, y + 6, 3, 1.6);
        }
      }
    },
    // Kriegserklärung: feindliche Flotte fällt in Formation aus dem Sprung, rote Warnlage
    war(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, oc = o.ocolor || '#d03a2f', orgb = hexRgb(oc);
      space(ctx, W, H, t, 151, ['200,40,40', orgb, '60,40,90']);
      if (pl) planet(ctx, W * 0.12, H * 0.7, H * 0.5, pl, t);
      const ease = 1 - Math.pow(Math.max(0, 1 - age / 2), 3), warp = Math.max(0, 1 - age / 1.6);
      if (warp > 0) { const r = rnd(3); for (let i = 0; i < 50; i++) { const y = r() * H, x = W * 0.35 + r() * W * 0.7, len = (40 + r() * 160) * warp; ctx.strokeStyle = `rgba(255,170,150,${0.6 * warp})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke(); } }
      // Keilformation mit Flaggschiff an der Spitze
      const lead = [W * (1.15 - 0.5 * ease), H * 0.5];
      const wing = [[0, 0, 4.2, o.ocls || 'battleship'], [60, -48, 2.6, 'cruiser'], [60, 48, 2.6, 'cruiser'], [115, -92, 2, 'destroyer'], [115, 92, 2, 'destroyer'], [150, -20, 1.6, 'fighter'], [150, 24, 1.6, 'fighter'], [175, -58, 1.4, 'fighter'], [175, 62, 1.4, 'fighter']];
      wing.forEach(([dx, dy, s, c], i) => {
        const x = lead[0] + dx + Math.sin(t * 0.7 + i) * 2, y = lead[1] + dy + Math.cos(t * 0.6 + i) * 2;
        ship(ctx, x, y, s, oc, Math.PI, c, 0.6 + 0.4 * warp);
        if (age < 2.2 && age > 0.2 + i * 0.08) glow(ctx, x - 10, y, 50 * Math.max(0, 1 - (age - 0.2 - i * 0.08) / 0.8), '255,200,180', 0.7);
      });
      // Zielerfassung: rote Klammern um das Flaggschiff
      if (age > 1.6) {
        const a = Math.min(1, (age - 1.6) / 0.4), b = 40 + 6 * Math.sin(t * 4), x = lead[0], y = lead[1], L = 10;
        ctx.strokeStyle = `rgba(255,80,70,${0.9 * a})`; ctx.lineWidth = 2;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(x + dx * b, y + dy * (b - L)); ctx.lineTo(x + dx * b, y + dy * b); ctx.lineTo(x + dx * (b - L), y + dy * b); ctx.stroke(); }
      }
      // Alarm: roter Puls und Warnstreifen oben und unten
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(200,20,20,${0.04 + pulse * 0.08})`; ctx.fillRect(0, 0, W, H);
      for (const y of [0, H - 8]) for (let x = -20 + (t * 30) % 20; x < W; x += 20) { ctx.fillStyle = `rgba(255,70,50,${0.35 + pulse * 0.3})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y); ctx.lineTo(x + 18, y + 8); ctx.lineTo(x + 8, y + 8); ctx.closePath(); ctx.fill(); }
    },
    // Eroberung: Landekapseln in eigener Farbe gehen nieder, die Lichter der Städte wechseln die Farbe
    conquest(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', crgb = hexRgb(col), orgb = hexRgb(o.ocolor || '#d03a2f');
      space(ctx, W, H, t, 167, [crgb, '255,180,90', '90,90,140']);
      const px = W * 0.5, py = H * 1.4, pr = H * 1.0;
      planet(ctx, px, py, pr, pl, t);
      // Truppentransporter über dem Horizont
      const tx = W * 0.5 + Math.sin(t * 0.4) * 8, ty = H * 0.2;
      ship(ctx, tx - 90, ty + 10, 2.2, col, 0.1, 'cruiser', 0.5); ship(ctx, tx + 90, ty + 6, 2.2, col, -0.1, 'cruiser', 0.5);
      ship(ctx, tx, ty, 3.2, col, 0, 'transport', 0.5);
      // Landekapseln mit Bremsflamme
      for (let i = 0; i < 8; i++) {
        const k = ((age * 0.5 + i * 0.17) % 1.3) / 1.3, x = tx + (i - 3.5) * 22 * (0.3 + k), y = ty + 12 + k * (py - pr - ty + 10);
        if (k > 0.96) { glow(ctx, x, py - pr + 4, 16, '255,200,120', 0.7); continue; }
        ctx.fillStyle = '#c9d3e6'; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); glow(ctx, x, y + 5, 8, '255,170,80', 0.7);
      }
      // Städte: anfangs in Feindfarbe, nach und nach in eigener Farbe; dazwischen Rauch
      const r = rnd(pl ? pl.seed || 5 : 5), flip = Math.min(1, age / 3.5);
      for (let i = 0; i < 34; i++) {
        const a = -Math.PI / 2 + (r() - 0.5) * 1.1, d = pr - 2 - r() * 7, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d, ours = r() < flip;
        glow(ctx, x, y, 6, (ours ? crgb : orgb), 0.55 + 0.3 * Math.sin(t * 3 + i));
        if (!ours && r() < 0.4) { const sp = (t * 0.4 + i * 0.13) % 1; ctx.fillStyle = `rgba(70,70,80,${0.35 * (1 - sp)})`; ctx.beginPath(); ctx.arc(x + sp * 8, y - sp * 26, 3 + sp * 8, 0, TAU); ctx.fill(); }
      }
      // Banner in eigener Farbe steigt auf, wenn die Übernahme fast abgeschlossen ist
      if (age > 2.6) {
        const a = Math.min(1, (age - 2.6) / 0.8), bx = W * 0.64, by = py - Math.sqrt(pr * pr - (W * 0.14) ** 2) - 4;
        ctx.strokeStyle = `rgba(220,230,245,${a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 46 * a); ctx.stroke();
        const wv = Math.sin(t * 3) * 3; ctx.fillStyle = `rgba(${crgb},${a})`;
        ctx.beginPath(); ctx.moveTo(bx, by - 46 * a); ctx.quadraticCurveTo(bx + 14, by - 46 * a + wv, bx + 30, by - 42 * a); ctx.lineTo(bx + 30, by - 28 * a); ctx.quadraticCurveTo(bx + 14, by - 30 * a + wv, bx, by - 30 * a); ctx.closePath(); ctx.fill();
        glow(ctx, bx + 14, by - 38 * a, 30, crgb, 0.35 * a);
      }
    },
    // Planet verloren: feindliche Schiffe im Orbit, die eigenen Lichter erlöschen eines nach dem anderen
    lost(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, crgb = hexRgb(o.color || '#4da3ff'), oc = o.ocolor || '#d03a2f', orgb = hexRgb(oc);
      space(ctx, W, H, t, 173, ['120,30,40', orgb, '40,40,70']);
      const px = W * 0.38, py = H * 0.56, pr = H * 0.4;
      planet(ctx, px, py, pr, pl, t);
      // Brände und Rauch auf der Oberfläche
      const r = rnd(pl ? pl.seed || 9 : 9), out = Math.min(1, age / 3);
      for (let i = 0; i < 24; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * pr * 0.85, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d * 0.9, theirs = r() < out;
        if (Math.hypot(x - px - pr * 0.3, y - py) > pr * 1.05) continue;
        glow(ctx, x, y, 5, theirs ? orgb : crgb, theirs ? 0.6 : 0.6 * (1 - out * 0.6));
        if (i % 4 === 0) { glow(ctx, x, y, 12, '255,120,50', 0.35 + 0.2 * Math.sin(t * 5 + i)); const sp = (t * 0.35 + i * 0.1) % 1; ctx.fillStyle = `rgba(40,40,48,${0.4 * (1 - sp)})`; ctx.beginPath(); ctx.arc(x + sp * 12, y - sp * 30, 3 + sp * 9, 0, TAU); ctx.fill(); }
      }
      // Feindliche Schiffe kreisen über dem Planeten
      for (let i = 0; i < 5; i++) {
        const a = t * 0.25 + i * TAU / 5, x = px + Math.cos(a) * pr * 1.55, y = py + Math.sin(a) * pr * 0.45 - pr * 0.1;
        if (Math.sin(a) < 0) { ctx.globalAlpha = 0.6; }
        ship(ctx, x, y, i === 0 ? 2.8 : 1.8, oc, a + Math.PI / 2, i === 0 ? (o.ocls || 'cruiser') : 'fighter', 0.6); ctx.globalAlpha = 1;
      }
      // Eigene Flüchtlingsschiffe entkommen nach links
      for (let i = 0; i < 3; i++) { const p = ((t * 0.12 + i * 0.33) % 1), x = px - pr - p * W * 0.35, y = py - pr * 0.4 + i * 22; ctx.globalAlpha = 1 - p; ship(ctx, x, y, 1.3, o.color || '#4da3ff', Math.PI, 'freighter', 0.9); ctx.globalAlpha = 1; }
      // Feindliches Banner im Orbit
      if (age > 2) { const a = Math.min(1, (age - 2) / 0.8); glow(ctx, W * 0.78, H * 0.3, 60, orgb, 0.3 * a); ctx.fillStyle = `rgba(${orgb},${0.8 * a})`; ctx.font = `bold ${Math.round(H * 0.18)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('⚑', W * 0.78, H * 0.36); ctx.textAlign = 'left'; }
      // gedämpftes Rot, langsames Pulsieren
      ctx.fillStyle = `rgba(80,0,0,${0.12 + 0.06 * Math.sin(t * 2)})`; ctx.fillRect(0, 0, W, H);
    },
    // Ein Volk wird ausgelöscht: das letzte Flaggschiff zerbricht, Trümmer treiben, das Licht erlischt
    eliminated(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, oc = o.ocolor || '#c070ff', orgb = hexRgb(oc);
      space(ctx, W, H, t, 181, [orgb, '50,50,80', '90,60,110']);
      const cx = W * 0.5, cy = H * 0.5, split = Math.min(1, Math.max(0, (age - 0.6) / 3));
      // Explosionsblitz
      if (age > 0.5 && age < 2.2) { const k = (age - 0.5) / 1.7; glow(ctx, cx, cy, H * (0.3 + k * 0.9), '255,210,170', 0.9 * (1 - k)); ctx.strokeStyle = `rgba(255,220,190,${0.7 * (1 - k)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, H * k * 0.9, 0, TAU); ctx.stroke(); }
      // Zwei Hälften des Rumpfs treiben auseinander und drehen sich
      for (const side of [-1, 1]) {
        ctx.save(); ctx.translate(cx + side * split * W * 0.12, cy + side * split * 12); ctx.rotate(side * split * 0.5 + Math.sin(t * 0.3) * 0.02);
        ctx.beginPath(); ctx.rect(side < 0 ? -200 : 0, -100, 200, 200); ctx.clip();
        ctx.globalAlpha = 1 - split * 0.35; ship(ctx, 0, 0, 5, oc, Math.PI, o.ocls || 'battleship', 0); ctx.globalAlpha = 1;
        ctx.restore();
        glow(ctx, cx + side * split * W * 0.12, cy, 18, '255,140,60', 0.5 * (1 - split) + 0.2 * Math.sin(t * 6));
      }
      debris(ctx, W, H, t, 21, 34, `rgba(${orgb},0.55)`, cx, cy, W * 0.08 + split * W * 0.38);
      // Glühende Funken treiben davon
      const r = rnd(43);
      for (let i = 0; i < 50; i++) { const a = r() * TAU, sp = 20 + r() * 120, p = ((age * 0.25 + r()) % 1); ctx.fillStyle = `rgba(255,${150 + Math.floor(r() * 80)},90,${(1 - p) * Math.min(1, age)})`; ctx.fillRect(cx + Math.cos(a) * sp * p * 2, cy + Math.sin(a) * sp * p, 2, 2); }
      // Das Wappenlicht des Volkes verlischt langsam
      glow(ctx, cx, cy, H * 0.8, orgb, 0.25 * Math.max(0, 1 - age / 5));
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.3, age / 15)})`; ctx.fillRect(0, 0, W, H);
    },
    // Pakt gegen uns: Flotten mehrerer Völker sammeln sich rechts, Linien verbinden ihre Flaggschiffe zu einem Ring,
    // links steht unsere Flotte allein vor der Heimatwelt. o.extra: Farben der Mitglieder, durch Komma getrennt
    pact(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', cols = (o.extra || '').split(',').filter(c => c[0] === '#');
      if (!cols.length) cols.push('#d03a2f', '#c070ff');
      space(ctx, W, H, t, 233, ['200,60,50', ...cols.slice(0, 2).map(hexRgb)]);
      if (pl) planet(ctx, W * 0.1, H * 0.72, H * 0.48, pl, t);
      ship(ctx, W * 0.24, H * 0.46 + Math.sin(t * 0.6) * 3, 2.8, col, 0, o.cls || 'cruiser', 0.4);
      ship(ctx, W * 0.18, H * 0.3 + Math.sin(t * 0.7) * 2, 1.6, col, 0, 'destroyer', 0.4);
      // Jedes Mitglied kommt aus einer anderen Richtung, nacheinander
      const n = cols.length, pts = [];
      cols.forEach((c, i) => {
        const k = Math.max(0, Math.min(1, (age - i * 0.45) / 1.6)), ease = 1 - Math.pow(1 - k, 3);
        const ty = H * (n === 1 ? 0.5 : 0.2 + 0.6 * i / (n - 1)), tx = W * (0.7 + 0.08 * Math.abs(i - (n - 1) / 2));
        const sx = W * 1.2, sy = ty + (i - (n - 1) / 2) * 60;
        const x = sx + (tx - sx) * ease + Math.sin(t * 0.6 + i) * 2, y = sy + (ty - sy) * ease + Math.cos(t * 0.5 + i) * 2;
        pts.push([x, y, c, k]);
        ship(ctx, x, y, 2.6, c, Math.PI, 'battleship', 0.5);
        ship(ctx, x + 34, y - 22, 1.4, c, Math.PI, 'cruiser', 0.5);
        ship(ctx, x + 34, y + 22, 1.4, c, Math.PI, 'cruiser', 0.5);
        if (k > 0 && k < 1) glow(ctx, x + 20, y, 40 * (1 - k), '255,200,180', 0.6);
      });
      // Ring der Verbündeten: Linien zwischen allen Flaggschiffen, sobald alle da sind
      const all = Math.max(0, Math.min(1, (age - (n - 1) * 0.45 - 1.4) / 0.8));
      if (all > 0 && pts.length > 1) {
        ctx.lineWidth = 1.5;
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
          const [x1, y1, c1] = pts[i], [x2, y2, c2] = pts[j], g = ctx.createLinearGradient(x1, y1, x2, y2);
          g.addColorStop(0, `rgba(${hexRgb(c1)},${0.8 * all})`); g.addColorStop(1, `rgba(${hexRgb(c2)},${0.8 * all})`);
          ctx.strokeStyle = g; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      // Zielerfassung auf unser Schiff, wenn der Ring steht
      if (all > 0) {
        const x = W * 0.24, y = H * 0.46, b = 34 + 5 * Math.sin(t * 4), L = 9;
        ctx.strokeStyle = `rgba(255,80,70,${0.9 * all})`; ctx.lineWidth = 2;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(x + dx * b, y + dy * (b - L)); ctx.lineTo(x + dx * b, y + dy * b); ctx.lineTo(x + dx * (b - L), y + dy * b); ctx.stroke(); }
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.fillStyle = `rgba(160,20,20,${0.03 + pulse * 0.05})`; ctx.fillRect(0, 0, W, H);
    },
    // Vertrag: beide Flotten begegnen sich, Lichtbrücke zwischen den Flaggschiffen; beim Bündnis goldene Ringe
    treaty(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', crgb = hexRgb(col), oc = o.ocolor || '#c070ff', orgb = hexRgb(oc), ally = o.kind === 'alliance';
      space(ctx, W, H, t, 191, [crgb, orgb, ally ? '255,210,110' : '120,200,170']);
      if (pl) planet(ctx, W * 0.5, H * 1.3, H * 0.7, pl, t);
      const k = Math.min(1, age / 1.8), ease = 1 - Math.pow(1 - k, 3);
      const lx = W * (0.05 + 0.27 * ease), rx = W * (0.95 - 0.27 * ease), y = H * 0.44;
      for (const [dx, dy, s] of [[-60, -40, 1.5], [-60, 40, 1.5]]) { ship(ctx, lx + dx, y + dy + Math.sin(t + dy) * 2, s, col, 0, 'cruiser', 0.4); ship(ctx, rx - dx, y + dy + Math.cos(t + dy) * 2, s, oc, Math.PI, 'cruiser', 0.4); }
      ship(ctx, lx, y + Math.sin(t * 0.6) * 3, 3.2, col, 0, o.cls || 'battleship', 0.4);
      ship(ctx, rx, y + Math.cos(t * 0.6) * 3, 3.2, oc, Math.PI, o.ocls || 'battleship', 0.4);
      // Lichtbrücke: zwei Farben treffen sich in der Mitte
      if (age > 1.4) {
        const a = Math.min(1, (age - 1.4) / 0.7), mx = (lx + rx) / 2;
        const g = ctx.createLinearGradient(lx + 40, 0, rx - 40, 0);
        g.addColorStop(0, `rgba(${crgb},${0.8 * a})`); g.addColorStop(0.5, `rgba(255,255,255,${0.9 * a})`); g.addColorStop(1, `rgba(${orgb},${0.8 * a})`);
        ctx.strokeStyle = g; ctx.lineWidth = 2 + Math.sin(t * 4); ctx.beginPath(); ctx.moveTo(lx + 40, y); ctx.lineTo(rx - 40, y); ctx.stroke();
        glow(ctx, mx, y, 40 + 8 * Math.sin(t * 3), ally ? '255,214,120' : '200,240,255', 0.6 * a);
        // Ringe, die aus der Mitte aufsteigen
        for (let i = 0; i < 3; i++) { const p = (t * 0.5 + i / 3) % 1; ctx.strokeStyle = `rgba(${ally ? '255,214,120' : '170,230,255'},${a * (1 - p) * 0.7})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(mx, y, 20 + p * 90, (20 + p * 90) * 0.35, 0, 0, TAU); ctx.stroke(); }
      }
      // Beim Bündnis: goldener Funkenregen
      if (ally && age > 2) { const r = rnd(51); for (let i = 0; i < 40; i++) { const p = ((t * 0.3 + r()) % 1), x = W * (0.2 + r() * 0.6), yy = H * (0.05 + p * 0.9); ctx.fillStyle = `rgba(255,214,120,${0.8 * (1 - p)})`; ctx.fillRect(x, yy, 2, 2); } }
    },
    // Terraforming: Schockwelle der Atmosphärenwandler läuft über den Planeten, darunter erscheint die neue Welt
    terraform(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age;
      space(ctx, W, H, t, 199, ['95,211,138', '90,160,255', '200,170,110']);
      const px = W * 0.5, py = H * 0.55, pr = H * 0.4;
      const k = Math.max(0, Math.min(1, (age - 1.2) / 2.8));
      if (pl) {
        const old = o.from ? Object.assign({}, pl, { id: 'tf' + pl.id, type: o.from }) : pl;
        planet(ctx, px, py, pr, k < 1 ? old : pl, t);
        if (k > 0 && k < 1) {
          // neue Welt wird von links nach rechts sichtbar
          ctx.save(); ctx.beginPath(); ctx.rect(px - pr * 1.3, py - pr * 1.3, pr * 2.6 * k, pr * 2.6); ctx.clip(); planet(ctx, px, py, pr, pl, t); ctx.restore();
          const x = px - pr * 1.3 + pr * 2.6 * k;
          const g = ctx.createLinearGradient(x - 30, 0, x + 6, 0); g.addColorStop(0, 'rgba(160,255,200,0)'); g.addColorStop(1, 'rgba(200,255,220,0.8)');
          ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr * 1.02, 0, TAU); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(x - 30, py - pr * 1.1, 36, pr * 2.2); ctx.restore();
        }
      }
      // Atmosphärenwandler auf Umlaufbahnen, verbunden durch Energiestrahlen
      for (let i = 0; i < 4; i++) {
        const a = t * 0.35 + i * TAU / 4, x = px + Math.cos(a) * pr * 1.5, y = py + Math.sin(a) * pr * 0.42;
        ctx.strokeStyle = `rgba(140,255,200,${0.35 + 0.25 * Math.sin(t * 5 + i)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(px + Math.cos(a) * pr * 0.6, py + Math.sin(a) * pr * 0.25); ctx.stroke();
        ctx.fillStyle = '#c9d3e6'; ctx.fillRect(x - 4, y - 2, 8, 4); glow(ctx, x, y, 9, '140,255,200', 0.7);
      }
      // Wolkenschleier und ein grüner Schimmer, wenn die Umwandlung abgeschlossen ist
      if (k >= 1) glow(ctx, px, py, pr * 1.5, '140,255,190', 0.12 + 0.06 * Math.sin(t * 2));
    },
    // Planet ausgebaut: Lichter der Städte breiten sich aus, Stufe 3 bekommt einen Orbitalring, Stufe 4 Aufzüge ins All
    tierup(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, lvl = Math.max(2, Math.min(4, +o.kind || 2)), col = o.color || '#4da3ff', crgb = hexRgb(col);
      space(ctx, W, H, t, 271 + lvl, [crgb, '255,200,120', '90,140,255']);
      const px = W * 0.5, py = H * 0.56, pr = H * 0.36;
      // Aufstiegswellen hinter dem Planeten
      for (let k = 0; k < 3; k++) { const p = ((age - 0.4) * 0.5 + k / 3) % 1; if (age > 0.4) { ctx.strokeStyle = `rgba(${crgb},${0.35 * (1 - p)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py, pr * (1.05 + p * 1.2), pr * (1.05 + p * 1.2) * 0.42, 0, 0, TAU); ctx.stroke(); } }
      // Orbitalring (hinterer Teil)
      const ring = lvl >= 3 ? Math.min(1, Math.max(0, (age - 2.2) / 1.2)) : 0;
      const drawRing = front => {
        if (ring <= 0) return;
        ctx.save(); ctx.strokeStyle = `rgba(200,215,235,${0.75 * ring})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(px, py, pr * 1.45, pr * 0.38, -0.12, front ? 0 : Math.PI, (front ? Math.PI : TAU) * 1, false); ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * TAU + t * 0.08, onFront = Math.sin(a) > 0; if (onFront !== front || i / 10 > ring) continue;
          const x = px + Math.cos(a) * pr * 1.45 * Math.cos(-0.12) - Math.sin(a) * pr * 0.38 * Math.sin(-0.12), y = py + Math.cos(a) * pr * 1.45 * Math.sin(-0.12) + Math.sin(a) * pr * 0.38 * Math.cos(-0.12);
          ctx.fillStyle = '#c9d3e6'; ctx.fillRect(x - 5, y - 2.5, 10, 5); glow(ctx, x, y, 8, '255,220,150', 0.6 * ring);
        }
        ctx.restore();
      };
      drawRing(false);
      if (pl) planet(ctx, px, py, pr, pl, t);
      // Städte: Lichtpunkte breiten sich nacheinander aus (mehr je Stufe)
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr * 0.98, 0, TAU); ctx.clip();
      const r = rnd(97 + lvl), n = 40 + lvl * 35;
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * pr * 0.95, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d * 0.9;
        const on = Math.min(1, Math.max(0, (age - 0.8 - i / n * 2.4) / 0.4)); if (on <= 0) continue;
        const tw = 0.6 + 0.4 * Math.sin(t * 3 + i);
        glow(ctx, x, y, 3 + r() * 4, '255,210,130', 0.55 * on * tw); ctx.fillStyle = `rgba(255,235,190,${on})`; ctx.fillRect(x - 0.6, y - 0.6, 1.4, 1.4);
      }
      ctx.restore();
      drawRing(true);
      // Kernwelt: Weltraumaufzüge mit Kabinen
      if (lvl >= 4 && age > 3.2) {
        const k = Math.min(1, (age - 3.2) / 0.8);
        for (const a of [-0.9, 0.35, 1.9]) {
          const x0 = px + Math.cos(a) * pr * 0.95, y0 = py + Math.sin(a) * pr * 0.95, x1 = px + Math.cos(a) * pr * (0.95 + 0.9 * k), y1 = py + Math.sin(a) * pr * (0.95 + 0.9 * k);
          ctx.strokeStyle = 'rgba(220,235,255,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          const c = (t * 0.4 + a) % 1; glow(ctx, x0 + (x1 - x0) * c, y0 + (y1 - y0) * c, 6, '140,210,255', 0.9);
        }
      }
      // Aufleuchten beim Abschluss
      if (age > 0.3 && age < 1.5) glow(ctx, px, py, pr * 2 * (age - 0.3), '255,240,200', 0.35 * (1.5 - age));
      glow(ctx, px, py, pr * 1.3, '255,210,140', 0.06 + 0.03 * Math.sin(t * 2));
      vignette(ctx, W, H, 0.45);
    },
    // ---------- Chronik der Ithraner: ein Bild je Kapitel, dazu Missionen und Finale ----------
    lore(ctx, W, H, t, pl, o) { const n = +o.kind || 1; (LORE[n] || LORE[1])(ctx, W, H, t, o.age == null ? 9 : o.age, o); },
    beacon(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age;
      space(ctx, W, H, t, 307, ['150,100,255', '80,60,160', '60,120,200']);
      const px = W * 0.62, py = H * 0.5;
      // Sternkarte: neue Sterne erscheinen und verbinden sich
      const r = rnd(41), k = Math.min(1, Math.max(0, (age - 1.5) / 3));
      const pts = []; for (let i = 0; i < 26; i++) pts.push([r() * W, r() * H, r()]);
      ctx.lineWidth = 0.8;
      pts.forEach((p, i) => { if (p[2] > k) return; ctx.strokeStyle = `rgba(190,160,255,${0.25 * k})`; const q = pts[(i * 7 + 3) % pts.length]; if (q[2] <= k) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } glow(ctx, p[0], p[1], 7, '210,190,255', 0.8); ctx.fillStyle = '#efe6ff'; ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2); });
      // Lichtringe des Leuchtfeuers
      for (let i = 0; i < 4; i++) { const p = (t * 0.35 + i / 4) % 1; ctx.strokeStyle = `rgba(190,140,255,${0.6 * (1 - p)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py, 20 + p * W * 0.45, (20 + p * W * 0.45) * 0.32, 0, 0, TAU); ctx.stroke(); }
      glow(ctx, px, py, 70 + 10 * Math.sin(t * 2), '170,120,255', 0.45);
      // Pfeiler aus schwarzem Glas
      const h = H * 0.62, w = 16;
      const g = ctx.createLinearGradient(px - w, 0, px + w, 0); g.addColorStop(0, '#05030c'); g.addColorStop(0.5, '#2a1d4a'); g.addColorStop(1, '#05030c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(px, py - h / 2 - 14); ctx.lineTo(px + w, py - h / 2 + 10); ctx.lineTo(px + w * 0.7, py + h / 2); ctx.lineTo(px - w * 0.7, py + h / 2); ctx.lineTo(px - w, py - h / 2 + 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgba(200,160,255,${0.5 + 0.4 * Math.sin(t * 3)})`; ctx.lineWidth = 1.2; ctx.stroke();
      for (let i = 0; i < 6; i++) { const y = py - h / 2 + 20 + i * h / 7; glyph(ctx, px, y, 5, 0.5 + 0.5 * Math.sin(t * 2 - i), 9 + i); }
      // eigenes Schiff nähert sich
      const sk = Math.min(1, age / 2.5), sx = W * (0.02 + 0.3 * (1 - Math.pow(1 - sk, 3)));
      ship(ctx, sx, py + 30 + Math.sin(t) * 3, 2.2, o.color || '#4da3ff', 0, o.cls || 'scout', 0.7);
    },
    guardian(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, won = o.kind === 'won', watch = o.kind === 'watch', col = o.color || '#4da3ff';
      space(ctx, W, H, t, 313, ['120,80,200', '60,40,120', '200,120,90']);
      const gx = W * 0.7, gy = H * 0.5 + Math.sin(t * 0.4) * 3;
      const dead = won ? Math.min(1, Math.max(0, (age - 3) / 1.5)) : 0;
      // Wächterschiff: drei Ringe um einen Kern, uralt und geometrisch
      const life = 1 - dead;
      glow(ctx, gx, gy, 120, '170,120,255', 0.35 * life + 0.05);
      for (let i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(t * (0.2 + i * 0.12) * life + i);
        ctx.strokeStyle = `rgba(${dead > 0.5 ? '90,90,110' : '190,150,255'},${0.7 - i * 0.15})`; ctx.lineWidth = 6 - i * 1.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 70 - i * 14, (70 - i * 14) * (0.35 + i * 0.2), 0, 0.3, TAU - 0.3); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = metalGrad(ctx, gx - 30, gy - 30, gx + 30, gy + 30, true);
      ctx.beginPath(); ctx.moveTo(gx - 40, gy); ctx.lineTo(gx, gy - 26); ctx.lineTo(gx + 40, gy); ctx.lineTo(gx, gy + 26); ctx.closePath(); ctx.fill();
      glow(ctx, gx, gy, 22, '230,200,255', 0.9 * life);
      for (let i = 0; i < 4; i++) glyph(ctx, gx - 24 + i * 16, gy, 4, 0.7 * life, 20 + i);
      // Angreifende Flotte
      const fx = W * 0.2;
      for (let i = 0; i < 5; i++) {
        const y = H * (0.2 + i * 0.15), x = fx + (i % 2) * 30;
        if (!won && !watch && age > 2 + i * 0.4) { const b = Math.min(1, age - 2 - i * 0.4); if (b < 1) glow(ctx, x, y, 30 * b, '255,170,90', 1 - b); else continue; }
        ship(ctx, x, y + Math.sin(t + i) * 2, i === 2 ? 2.6 : 1.8, col, 0, i === 2 ? (o.cls || 'battleship') : 'cruiser', 0.5);
        // Schüsse
        if (!watch && age > 0.8 && life > 0.1 && (t * 2 + i) % 1.4 < 0.5) { ctx.strokeStyle = `rgba(${hexRgb(col)},0.8)`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 20, y); ctx.lineTo(gx - 30, gy + (i - 2) * 8); ctx.stroke(); }
      }
      // Gegenfeuer des Wächters
      if (life > 0.2 && !watch) for (let i = 0; i < 3; i++) { const p = (t * 0.8 + i / 3) % 1; if (p < 0.4) { ctx.strokeStyle = `rgba(210,170,255,${0.9 - p * 2})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(gx - 40, gy); ctx.lineTo(fx + 20, H * (0.2 + ((i * 2 + 1) % 5) * 0.15)); ctx.stroke(); } }
      if (won && age > 3) debris(ctx, W, H, t, 7, 10, '#3a3450', gx, gy, 90 * dead);
    },
    choice(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, kind = o.kind || 'share', col = o.color || '#4da3ff';
      const tone = { awaken: '255,210,120', seal: '170,120,255', share: '150,220,255' }[kind];
      space(ctx, W, H, t, 331, [tone, '60,50,120', '40,80,140']);
      const cx = W * 0.5, cy = H * 0.5;
      // Welten der Galaxis ringsum
      const r = rnd(77), worlds = [];
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, d = W * (0.26 + r() * 0.16); worlds.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.42, 5 + r() * 6]); }
      const k = Math.min(1, Math.max(0, (age - 1) / 2.5));
      worlds.forEach(([x, y, s], i) => {
        const g = ctx.createRadialGradient(x - s * 0.4, y - s * 0.4, 1, x, y, s); g.addColorStop(0, '#8aa0c8'); g.addColorStop(1, '#141a2a');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
        if (kind === 'share' && k > i / 9) { ctx.strokeStyle = `rgba(${tone},${0.5 + 0.3 * Math.sin(t * 3 + i)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); glow(ctx, x, y, s * 2.4, tone, 0.6); }
        if (kind === 'awaken' && k > 0.3) glow(ctx, x, y, s * (1.8 + Math.sin(t * 4 + i)), tone, 0.35);
        if (kind === 'seal' && k > i / 9) { ctx.strokeStyle = `rgba(${tone},0.8)`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, s + 4, 0, TAU); ctx.stroke(); }
      });
      // Herz der Ithraner
      heart(ctx, cx, cy, 30, t, tone, kind === 'seal' ? 1 - 0.6 * k : 1);
      if (kind === 'awaken') for (let i = 0; i < 5; i++) { const p = (t * 0.3 + i / 5) % 1; ctx.strokeStyle = `rgba(${tone},${0.55 * (1 - p)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, 30 + p * W * 0.5, (30 + p * W * 0.5) * 0.42, 0, 0, TAU); ctx.stroke(); }
      if (kind === 'seal') for (let i = 0; i < 3; i++) { const rr = 120 - 70 * k + i * 16; ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * (i % 2 ? -0.3 : 0.3)); ctx.strokeStyle = `rgba(${tone},0.7)`; ctx.lineWidth = 3; for (let j = 0; j < 6; j++) { ctx.beginPath(); ctx.arc(0, 0, rr, j * TAU / 6, j * TAU / 6 + TAU / 6 * (0.4 + 0.5 * k)); ctx.stroke(); } ctx.restore(); }
      glow(ctx, cx, cy, 60, hexRgb(col), 0.15);
    },
  };

  // ── Zwischenphase nach einer Ereignis-Entscheidung: Grundbild des Ereignisses plus Handlung ──
  const clamp = v => Math.max(0, Math.min(1, v));
  const easeIO = v => v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
  const LONG = { pirates_fight: 4.6, anomaly_probe: 3.4 };
  const crate = (ctx, x, y, s, c) => { ctx.fillStyle = c; ctx.fillRect(x - s, y - s * 0.7, s * 2, s * 1.4); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - s, y - s * 0.7, s * 2, 1.5); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x - s, y - s * 0.7, s * 2, s * 1.4); };
  const beam = (ctx, x0, y0, x1, y1, w, rgb, a) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},${a * 0.25})`); const ang = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + Math.cos(ang) * w, y1 + Math.sin(ang) * w); ctx.lineTo(x1 - Math.cos(ang) * w, y1 - Math.sin(ang) * w); ctx.closePath(); ctx.fill(); };
  const bolt = (ctx, x0, y0, x1, y1, p, rgb) => { const x = x0 + (x1 - x0) * p, y = y0 + (y1 - y0) * p, a = Math.atan2(y1 - y0, x1 - x0); ctx.strokeStyle = `rgba(${rgb},0.95)`; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 18, y - Math.sin(a) * 18); ctx.stroke(); glow(ctx, x, y, 8, rgb, 0.7); };
  const boom = (ctx, x, y, p, sz) => { if (p < 0 || p > 1) return; glow(ctx, x, y, sz * (0.4 + p * 1.6), '255,200,110', 0.9 * (1 - p)); glow(ctx, x, y, sz * 0.5 * (1 - p), '255,255,230', 0.9 * (1 - p)); const r = rnd(Math.round(x * 7 + y)); for (let i = 0; i < 10; i++) { const a = r() * TAU, d = p * sz * (1 + r() * 1.5); ctx.fillStyle = `rgba(255,${150 + r() * 80},90,${1 - p})`; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 2, 2); } };
  const pirForce = o => { try { return typeof o.extra === 'string' && o.extra[0] === '{' ? JSON.parse(o.extra) : {}; } catch (e) { return {}; } };
  const D = () => ST.DATA;
  // Welche Piraten wann fallen (Anteil der Gefechtsdauer): bei Sieg drei, bei Niederlage einer
  const pirKills = f => f.won === false ? [[3, 0.6]] : [[3, 0.42], [0, 0.62], [4, 0.8]];
  // Eigene Schiffe für die Piratenszene: größte Klassen zuerst, höchstens fünf Bilder, Rest als ×n
  const OWN_SLOTS = [[0.42, 0.44], [0.34, 0.28], [0.5, 0.62], [0.5, 0.24], [0.36, 0.62]];
  const ownSprites = f => Object.entries(f.ships || {}).filter(([, n]) => n > 0)
    .sort((a, b) => (D().SHIPS[b[0]].size || 1) - (D().SHIPS[a[0]].size || 1)).slice(0, OWN_SLOTS.length)
    .map(([cls, n], i) => { const sd = D().SHIPS[cls]; return { cls, n, fx: OWN_SLOTS[i][0], fy: OWN_SLOTS[i][1], sz: Math.min(3.2, 1.5 + (sd.size || 1) * 0.35), wings: Math.min(4, sd.wings || 0), armed: sd.atk > 0 }; });
  // Kleine Lageleiste unten links: Schild, Batterie, Raketen, Schiffe (+ Staffeln)
  const pirHud = (ctx, W, H, f, age) => {
    const T = ST.T, items = [];
    if (f.shd) items.push(['110,190,255', T('hudShieldLv', { n: f.shd })]);
    if (f.bat) items.push(['140,220,255', T('hudBattery', { n: f.bat })]);
    if (f.mis) items.push(['255,210,120', T('hudMissiles', { n: f.mis })]);
    const ships = Object.values(f.ships || {}).reduce((a, n) => a + n, 0);
    const wings = Object.entries(f.ships || {}).reduce((a, [c, n]) => a + n * (D().SHIPS[c].wings || 0), 0);
    if (ships) items.push(['160,255,190', T('hudShips', { n: ships }) + (wings ? ' · ' + T('hudWings', { n: wings }) : '')]);
    if (!items.length) items.push(['255,150,120', T('hudMilitia')]);
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    let x = 10; const y = 16;
    items.forEach(([rgb, txt], i) => {
      const a = clamp((age - 0.2 - i * 0.2) / 0.4); if (a <= 0) return;
      const w = ctx.measureText(txt).width + 22;
      ctx.globalAlpha = a; ctx.fillStyle = 'rgba(6,10,20,0.72)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y - 10, w, 20, 10) : ctx.rect(x, y - 10, w, 20); ctx.fill();
      ctx.strokeStyle = `rgba(${rgb},0.6)`; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = `rgb(${rgb})`; ctx.beginPath(); ctx.arc(x + 10, y, 3.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8eef8'; ctx.fillText(txt, x + 17, y + 0.5); ctx.globalAlpha = 1;
      x += w + 6;
    });
    ctx.textBaseline = 'alphabetic';
  };
  const PHASE = {
    // Schlepper docken am Wrack an, Schneidbrenner sprühen, Container werden per Traktorstrahl herausgezogen
    derelict_salvage(ctx, W, H, t, k, o) {
      const cx = W * 0.56, cy = H * 0.5, col = o.color || '#4da3ff';
      [[0.84, 0.24, -1], [0.86, 0.76, 1]].forEach(([fx, fy, sd], i) => {
        const a = clamp(k * 2.4 - i * 0.15), x = W * (1.15 - (1.15 - fx) * easeIO(a)), y = H * fy + Math.sin(t + i) * 3;
        ship(ctx, x, y, 2.3, col, Math.PI, 'freighter', a < 1 ? 1 : 0.25);
        if (a < 1) return;
        const p = clamp((k - 0.45) / 0.5);
        const sx = cx + (i ? 40 : -50), sy = cy + sd * 12, crX = sx + (x - 26 - sx) * easeIO(p), crY = sy + (y - sy) * easeIO(p);
        beam(ctx, x - 14, y, crX, crY, 10, '120,255,170', 0.3 + 0.1 * Math.sin(t * 8));
        crate(ctx, crX, crY, 7, i ? '#2980b9' : '#d4a017');
        if (p < 0.2) for (let j = 0; j < 6; j++) { const q = (t * 3 + j / 6) % 1; ctx.fillStyle = `rgba(255,220,140,${1 - q})`; ctx.fillRect(sx + Math.cos(j) * q * 16, sy + Math.sin(j * 2) * q * 12 + q * q * 8, 2, 2); }
        if (p < 0.25) glow(ctx, sx, sy, 14, '255,210,120', 0.6 + 0.4 * Math.sin(t * 30));
      });
    },
    // Messgitter läuft über das Wrack, Daten fließen zum Späher
    derelict_study(ctx, W, H, t, k) {
      const cx = W * 0.56, cy = H * 0.5, L = W * 0.4, B = H * 0.36;
      ctx.strokeStyle = 'rgba(120,230,255,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(cx - L / 2, cy - B / 2, L, B);
      const sx = cx - L / 2 + L * ((k * 2.2) % 1);
      const g = ctx.createLinearGradient(sx - 30, 0, sx, 0); g.addColorStop(0, 'rgba(120,230,255,0)'); g.addColorStop(1, 'rgba(120,230,255,0.4)'); ctx.fillStyle = g; ctx.fillRect(sx - 30, cy - B / 2, 30, B);
      ctx.strokeStyle = 'rgba(180,250,255,0.9)'; ctx.beginPath(); ctx.moveTo(sx, cy - B / 2); ctx.lineTo(sx, cy + B / 2); ctx.stroke();
      ctx.fillStyle = 'rgba(120,230,255,0.18)';
      for (let x = cx - L / 2; x < Math.min(sx, cx + L / 2); x += 12) for (let y = cy - B / 2; y < cy + B / 2; y += 12) if ((x * 7 + y * 3) % 5 < 2) ctx.fillRect(x, y, 10, 10);
      const r = rnd(3); for (let i = 0; i < 10; i++) { const q = (t * 0.8 + i / 10) % 1, x0 = cx + (r() - 0.5) * L * 0.6, y0 = cy + (r() - 0.5) * B * 0.6; ctx.fillStyle = `rgba(160,240,255,${1 - q})`; ctx.fillRect(x0 + (W * 0.86 - x0) * q, y0 + (H * 0.22 - y0) * q, 3, 2); }
      ctx.font = 'bold 12px monospace'; ctx.fillStyle = 'rgba(170,240,255,0.9)'; ctx.fillText(ST.T('hudScan') + ' ' + Math.round(k * 100) + ' %', cx - L / 2 + 6, cy - B / 2 - 6);
    },
    // Container wandern von der Karawane zur Station
    traders_trade(ctx, W, H, t, k) {
      const sx = W * 0.32, sy = H * 0.48;
      for (let i = 0; i < 7; i++) {
        const q = clamp(k * 1.6 - i * 0.09); if (q <= 0 || q >= 1) continue;
        const x0 = W * 0.78, y0 = H * 0.32, x = x0 + (sx + 30 - x0) * easeIO(q), y = y0 + (sy - y0) * easeIO(q) - Math.sin(q * Math.PI) * 30;
        beam(ctx, W * 0.78, H * 0.32, x, y, 4, '255,210,120', 0.12);
        crate(ctx, x, y, 6, ['#c0392b', '#2980b9', '#27ae60', '#d4a017'][i % 4]);
      }
      glow(ctx, sx, sy, 60, '255,200,110', 0.15 + 0.15 * k);
    },
    // Eigene Zollkutter stellen die Karawane, gelbe Scanstrahlen
    traders_tax(ctx, W, H, t, k, o) {
      const col = o.color || '#4da3ff';
      [[0.62, 0.18], [0.7, 0.46]].forEach(([fx, fy], i) => {
        const a = clamp(k * 2 - i * 0.2), x = W * (fx - 0.4 * (1 - easeIO(a))), y = H * fy;
        ship(ctx, x, y, 2, col, 0, 'fighter', a < 1 ? 1 : 0.3);
        if (a >= 1) { beam(ctx, x + 12, y, W * 0.86, H * (0.3 + i * 0.08), 16, '255,210,80', 0.22 + 0.1 * Math.sin(t * 6)); glow(ctx, x, y - 8, 6, (Math.floor(t * 4) + i) % 2 ? '255,80,80' : '80,160,255', 0.9); }
      });
      if (k > 0.55) for (let i = 0; i < 8; i++) { const q = clamp((k - 0.55) * 2.2 - i * 0.06); if (q <= 0 || q >= 1) continue; const x = W * 0.86 + (W * 0.32 - W * 0.86) * q, y = H * 0.3 + (H * 0.48 - H * 0.3) * q - Math.sin(q * Math.PI) * 24; ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.ellipse(x, y, 5, 5 * Math.abs(Math.cos(t * 8 + i)) + 1, 0, 0, TAU); ctx.fill(); }
    },
    // Tributkisten treiben zu den Piraten, danach drehen sie ab
    pirates_pay(ctx, W, H, t, k) {
      for (let i = 0; i < 5; i++) { const q = clamp(k * 1.7 - i * 0.12); if (q <= 0 || q >= 1) continue; const x = W * 0.25 + (W * 0.8 - W * 0.25) * q, y = H * 0.55 + (H * 0.48 - H * 0.55) * q - Math.sin(q * Math.PI) * 26; beam(ctx, W * 0.8, H * 0.5, x, y, 5, '255,120,110', 0.18); crate(ctx, x, y, 6, '#d4a017'); }
      ctx.fillStyle = `rgba(3,5,12,${0.15 * k})`; ctx.fillRect(0, 0, W, H);
    },
    // Abwehrgefecht: zeigt genau, wer mitkämpft – Schild, Batterien, Raketen und die eigenen Schiffe im System
    // (Träger setzen ihre Jagdstaffeln aus). Bei Sieg brennen nach und nach drei Piraten, bei Niederlage bricht der Schild.
    pirates_fight(ctx, W, H, t, k, o) {
      const f = pirForce(o), age = o.age || 0, won = f.won !== false;
      const px = W * 0.16, py = H * 0.62, pr = H * 0.42, col = o.color || '#4da3ff';
      const kills = pirKills(f);
      const live = i => !kills.some(([j, at]) => j === i && k >= at);
      const target = n => { const ids = [0, 1, 2, 3, 4].filter(live); const i = ids[n % ids.length]; return pirXY(W, H, t, i); };
      // Schild: Kuppel flackert bei Treffern, bricht bei Niederlage zum Schluss
      if (f.shd) {
        const broke = !won && k > 0.78, hit = (t * 1.7) % 1 < 0.12;
        const a = broke ? Math.max(0, 0.6 - (k - 0.78) * 3) * (Math.random() < 0.5 ? 1 : 0.3) : (0.25 + 0.07 * f.shd) + (hit ? 0.4 : 0);
        ctx.strokeStyle = `rgba(110,190,255,${a})`; ctx.lineWidth = 2 + f.shd; ctx.beginPath(); ctx.arc(px, py, pr * 1.16, -1.35, 1.25); ctx.stroke();
        glow(ctx, px + pr * 0.9, py - pr * 0.2, pr * 0.9, '110,190,255', a * 0.25);
        if (broke && k < 0.86) for (let i = 0; i < 8; i++) { const an = -1 + i * 0.28, q = (k - 0.78) * 8; ctx.fillStyle = `rgba(160,220,255,${1 - q})`; ctx.fillRect(px + Math.cos(an) * pr * (1.16 + q * 0.3), py + Math.sin(an) * pr * (1.16 + q * 0.3), 3, 3); }
      }
      // Bodenbatterien: Geschütze am Planetenrand feuern schwere Strahlen
      const nb = Math.min(4, f.bat || 0);
      for (let i = 0; i < nb; i++) {
        const an = -0.75 + i * 0.42, bx = px + Math.cos(an) * pr, by = py + Math.sin(an) * pr;
        ctx.fillStyle = '#9fb3cc'; ctx.beginPath(); ctx.arc(bx, by, 4, 0, TAU); ctx.fill();
        const cyc = (age * 0.9 + i * 0.29) % 1, on = !(!won && k > 0.85);
        glow(ctx, bx, by, 9, '140,220,255', on ? 0.5 + 0.5 * (cyc < 0.2 ? 1 : 0) : 0.15);
        if (on && cyc < 0.16 && age > 0.4) { const tg = target(i + Math.floor(age * 0.9 + i * 0.29)); beam(ctx, bx, by, tg.x, tg.y, 3, '140,220,255', 0.8 * (1 - cyc / 0.16)); glow(ctx, tg.x, tg.y, 16, '160,230,255', 0.8 * (1 - cyc / 0.16)); }
      }
      // Abwehrraketen steigen gestaffelt auf, ziehen Rauch hinter sich her und schlagen ein
      const nm = Math.min(6, f.mis || 0);
      for (let i = 0; i < nm; i++) {
        const t0 = 0.5 + i * 0.32, q = (age - t0) / 1.1;
        if (q < 0) continue;
        const an = -0.3 + (i % 3) * 0.3, sx = px + Math.cos(an) * pr, sy = py + Math.sin(an) * pr, tg = pirXY(W, H, t0 + 1.1, [0, 2, 1, 3, 4, 1][i]);
        const cx = (sx + tg.x) / 2, cy = Math.min(sy, tg.y) - H * 0.35;
        const at = u => ({ x: (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * cx + u * u * tg.x, y: (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * cy + u * u * tg.y });
        if (q <= 1) {
          for (let j = 1; j <= 8; j++) { const u = q - j * 0.035; if (u < 0) break; const p = at(u); ctx.fillStyle = `rgba(200,200,210,${0.35 * (1 - j / 8)})`; ctx.beginPath(); ctx.arc(p.x, p.y, 2 + j * 0.6, 0, TAU); ctx.fill(); }
          const p = at(q); glow(ctx, p.x, p.y, 7, '255,210,120', 0.9); ctx.fillStyle = '#fff3d0'; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        } else boom(ctx, tg.x, tg.y, (q - 1) * 1.6, 22);
      }
      // Eigene Schiffe springen ein und feuern; Träger setzen Jagdstaffeln aus
      const fleet = ownSprites(f);
      fleet.forEach((u, i) => {
        const a = clamp((age - 0.15 - i * 0.18) / 0.7), e = easeIO(a), x = W * (u.fx - 0.35 * (1 - e)), y = H * u.fy + Math.sin(t + i) * 3;
        if (a < 1) { ctx.strokeStyle = `rgba(180,220,255,${0.6 * (1 - a)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 80 * (1 - a) - 10, y); ctx.lineTo(x - 10, y); ctx.stroke(); }
        ship(ctx, x, y, u.sz, col, 0, u.cls, a < 1 ? 1 : 0.55);
        if (u.n > 1) { ctx.font = 'bold 10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(220,235,255,0.85)'; ctx.fillText('×' + u.n, x - u.sz * 9, y + u.sz * 7 + 8); }
        if (a < 1) return;
        if (u.armed) { const tg = target(i * 2 + 1); bolt(ctx, x + u.sz * 8, y, tg.x, tg.y, (t * 1.6 + i * 0.37) % 1, '120,220,255'); }
        for (let w = 0; w < u.wings; w++) {
          const lt = age - 0.9 - i * 0.18 - w * 0.22; if (lt < 0) continue;
          const tg = target(i + w), ph = (lt * 0.55 + w * 0.31) % 1, out = clamp(lt / 0.8);
          const wx = x + (tg.x - 40 - x) * easeIO(out) + Math.cos(ph * TAU) * 34, wy = y + (tg.y - y) * easeIO(out) + Math.sin(ph * TAU) * 22;
          ship(ctx, wx, wy, 0.75, col, Math.atan2(Math.cos(ph * TAU) * 22, -Math.sin(ph * TAU) * 34), 'fighter', 0.8);
          if (out >= 1 && ph % 0.5 < 0.08) { ctx.strokeStyle = 'rgba(255,230,140,0.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + (tg.x - wx) * 0.3, wy + (tg.y - wy) * 0.3); ctx.stroke(); }
        }
      });
      // Ohne jede Abwehr: nur Leuchtspur der Bürgerwehr vom Boden
      if (!nb && !nm && !f.shd && !fleet.length) for (let i = 0; i < 4; i++) { const q = (age * 1.3 + i * 0.25) % 1, an = -0.5 + i * 0.25, sx = px + Math.cos(an) * pr, sy = py + Math.sin(an) * pr; ctx.fillStyle = `rgba(255,220,120,${1 - q})`; ctx.fillRect(sx + q * W * 0.25, sy - q * H * 0.3, 3, 2); }
      // Abschüsse der Piraten
      for (const [j, at] of kills) { const tk = at * (LONG.pirates_fight), q = (age - tk) / 0.9; if (q >= 0 && q <= 1) { const p = pirXY(W, H, tk, j); boom(ctx, p.x, p.y, q, 34); debris(ctx, W, H, t, 5 + j, 10, 'rgba(255,180,110,0.9)', p.x, p.y, 10 + q * 60); } }
      // Lagebild: wer kämpft mit
      pirHud(ctx, W, H, f, age);
      if (k > 0.4) { ctx.fillStyle = `rgba(255,40,40,${0.04 + 0.04 * Math.sin(t * 10)})`; ctx.fillRect(0, 0, W, H); }
    },
    // Schutzkuppel schließt sich um den Planeten
    plague_quarantine(ctx, W, H, t, k) {
      const px = W * 0.5, py = H * 0.58, pr = H * 0.46, e = easeIO(clamp(k * 1.3));
      ctx.strokeStyle = `rgba(110,190,255,${0.3 + 0.4 * e})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, pr * 1.18, -Math.PI / 2 - Math.PI * e, -Math.PI / 2 + Math.PI * e); ctx.stroke();
      glow(ctx, px, py, pr * 1.3, '110,190,255', 0.18 * e);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.abs(((a + Math.PI / 2) % TAU) - Math.PI) > Math.PI * e) continue; glow(ctx, px + Math.cos(a) * pr * 1.18, py + Math.sin(a) * pr * 1.18, 8, '160,220,255', 0.7); }
      if (k > 0.8) { ctx.fillStyle = `rgba(110,190,255,${(k - 0.8) * 0.6})`; ctx.beginPath(); ctx.arc(px, py, pr * 1.18, 0, TAU); ctx.fill(); }
    },
    // Die Herde wachsen und wandern
    plague_ignore(ctx, W, H, t, k) {
      const px = W * 0.5, py = H * 0.58, pr = H * 0.46, r = rnd(19);
      ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
      for (let i = 0; i < 14; i++) { const a = r() * TAU, d = Math.sqrt(r()) * pr * 0.9, g = clamp(k * 1.4 - r() * 0.5); glow(ctx, px + Math.cos(a) * d, py + Math.sin(a) * d * 0.8, pr * 0.28 * g, '140,255,110', 0.4 * g); }
      ctx.restore();
      ctx.font = 'bold 12px monospace'; ctx.fillStyle = 'rgba(170,255,160,0.85)'; ctx.fillText(ST.T('hudInfect') + ' ' + Math.round(8 + k * 31) + ' %', W * 0.04, H * 0.12);
    },
    // Die Sonde stürzt in den Wirbel, Telemetrie flackert, kurz vor dem Ziel reißt das Bild fast ab
    anomaly_probe(ctx, W, H, t, k, o) {
      const cx = W * 0.47, cy = H * 0.5, e = Math.pow(k, 1.6);
      const sx = W * 0.95 + (cx - W * 0.95) * e + Math.sin(k * 9) * 20 * (1 - k), sy = H * 0.82 + (cy - H * 0.82) * e;
      ship(ctx, sx, sy, 2.2 * (1 - 0.6 * k), o.color || '#4da3ff', Math.atan2(cy - sy, cx - sx) + k * k * 6, 'scout', 1);
      glow(ctx, sx, sy, 10, '120,220,255', 0.6 + 0.4 * Math.sin(t * 12));
      for (let i = 0; i < 3; i++) { const q = (t * 1.5 + i / 3) % 1; ctx.strokeStyle = `rgba(120,220,255,${0.5 * (1 - q)})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(sx, sy, 6 + q * 30, 0, TAU); ctx.stroke(); }
      // Signalbalken oben links
      const sig = Math.max(0, 1 - k * 0.9 + 0.2 * Math.sin(t * 17));
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i / 5 < sig ? 'rgba(140,230,255,0.9)' : 'rgba(140,230,255,0.15)'; ctx.fillRect(W * 0.04 + i * 7, H * 0.14 - i * 3, 5, 4 + i * 3); }
      ctx.font = 'bold 12px monospace'; ctx.fillStyle = 'rgba(170,240,255,0.9)'; ctx.fillText(ST.T('hudSignal') + ' ' + Math.round(sig * 100) + ' %', W * 0.04 + 40, H * 0.14);
      if (k > 0.6 && Math.sin(t * 23) > 0.4) { const r = rnd(Math.floor(t * 30)); for (let i = 0; i < 6; i++) { ctx.fillStyle = `rgba(200,220,255,${0.08 + r() * 0.12})`; ctx.fillRect(0, r() * H, W, 1 + r() * 4); } }
    },
    // Messringe laufen vom Planeten zur Anomalie
    anomaly_ignore(ctx, W, H, t, k) {
      const x0 = W * 0.9, y0 = H * 0.15, cx = W * 0.47, cy = H * 0.5;
      for (let i = 0; i < 4; i++) { const q = (t * 0.6 + i / 4) % 1; ctx.strokeStyle = `rgba(140,230,255,${0.45 * (1 - q)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x0, y0, 10 + q * Math.hypot(cx - x0, cy - y0), Math.PI * 0.6, Math.PI * 0.95); ctx.stroke(); }
      ctx.font = 'bold 12px monospace'; ctx.fillStyle = 'rgba(170,240,255,0.85)'; ctx.fillText(ST.T('hudMeasure') + ' ' + Math.round(k * 100) + ' %', W * 0.04, H * 0.12);
    },
    // Fähren pendeln vom Konvoi zum Planeten
    refugees_accept(ctx, W, H, t, k) {
      for (let i = 0; i < 8; i++) { const q = clamp(k * 1.5 - i * 0.07); if (q <= 0 || q >= 1) continue; const x0 = W * (0.5 + (i % 4) * 0.08), y0 = H * (0.45 + (i % 3) * 0.1), x = x0 + (W * 0.2 - x0) * easeIO(q), y = y0 + (H * 0.82 - y0) * easeIO(q);
        ship(ctx, x, y, 1.1, '#cfd6e2', Math.atan2(H * 0.82 - y0, W * 0.2 - x0), 'transport', 0.8); glow(ctx, x, y, 6, '255,230,160', 0.6); }
      glow(ctx, W * 0.12, H * 0.85, 60, '255,220,140', 0.25 * k);
    },
    refugees_reject(ctx, W, H, t, k) {
      for (let i = 0; i < 2; i++) { const q = clamp(k * 1.6 - i * 0.2); if (q <= 0 || q >= 1) continue; const x0 = W * 0.55, y0 = H * 0.5, x = x0 + (W * 0.2 - x0) * easeIO(q), y = y0 + (H * 0.82 - y0) * easeIO(q); ship(ctx, x, y, 1.2, '#cfd6e2', Math.atan2(H * 0.82 - y0, W * 0.2 - x0), 'transport', 0.8); }
      ctx.strokeStyle = `rgba(255,200,120,${0.5 * k})`; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 30;
      ctx.beginPath(); ctx.moveTo(W * 0.6, H * 0.4); ctx.quadraticCurveTo(W * 0.8, H * 0.15, W * 1.02, H * 0.1); ctx.stroke(); ctx.setLineDash([]);
    },
    // Erzbrocken fliegen hoch, Halde wächst
    orevein_quick(ctx, W, H, t, k) {
      const bx = W * 0.38, gy = H * 0.3;
      for (let i = 0; i < 16; i++) { const q = (t * 0.9 + i / 16) % 1; ctx.fillStyle = i % 3 ? '#c48a5a' : '#9fd8ff'; ctx.beginPath(); ctx.arc(bx + (i % 2 ? 6 : -6), H * 0.62 - q * (H * 0.62 - gy), 3, 0, TAU); ctx.fill(); }
      const hx = bx + 24 + W * 0.32, hh = 6 + k * 30;
      ctx.fillStyle = '#a5714a'; ctx.beginPath(); ctx.moveTo(hx - hh * 1.4, gy); ctx.quadraticCurveTo(hx, gy - hh * 2, hx + hh * 1.4, gy); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 6; i++) glow(ctx, hx + (i - 2.5) * hh * 0.35, gy - hh * 0.5, 5, i % 2 ? '160,220,255' : '255,210,120', 0.6);
    },
    // Zweiter Bohrkopf geht tiefer, Funken und Beben
    orevein_expand(ctx, W, H, t, k) {
      const bx = W * 0.62, gy = H * 0.3, depth = H * 0.35 + (H * 0.58) * easeIO(k);
      ctx.strokeStyle = '#a8b4c8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - 26, gy); ctx.lineTo(bx, gy - 70); ctx.lineTo(bx + 26, gy); ctx.stroke();
      for (let j = 1; j < 6; j++) { const y = gy - j * 12, w = 26 * (1 - j / 6); ctx.beginPath(); ctx.moveTo(bx - w, y); ctx.lineTo(bx + w, y); ctx.stroke(); }
      glow(ctx, bx, gy - 70, 9, '255,80,80', 0.5 + 0.5 * Math.sin(t * 4));
      ctx.fillStyle = '#6a7486'; ctx.fillRect(bx - 3, gy, 6, depth - gy);
      ctx.fillStyle = '#e0e8f6'; ctx.beginPath(); ctx.moveTo(bx - 9, depth - 7); ctx.lineTo(bx + 9, depth - 7); ctx.lineTo(bx, depth + 10); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 14; i++) { const p = (t * 2 + i / 14) % 1, a = -Math.PI / 2 + (i / 14 - 0.5) * 2.6; ctx.fillStyle = `rgba(255,210,120,${1 - p})`; ctx.fillRect(bx + Math.cos(a) * p * 36, depth + Math.sin(a) * p * 26 + p * p * 22, 2, 2); }
      glow(ctx, bx, depth, 34, '255,190,90', 0.55);
    },
  };
  // ---------- Neue Bühnenbilder: Gefecht, Bombardement, Abwehr, Alarm, Finale ----------
  // Explosion: Blitz, Druckring und Funken; age in Sekunden seit der Zündung
  function blast(ctx, x, y, age, s, seed) {
    if (age < 0 || age > 2.4) return;
    const k = age / 2.4;
    glow(ctx, x, y, s * (2 + 4 * Math.min(1, age * 3)), '255,210,160', 0.95 * Math.max(0, 1 - age / 0.7));
    glow(ctx, x, y, s * 2.2, '255,120,50', 0.6 * (1 - k));
    ctx.strokeStyle = `rgba(255,220,190,${0.7 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, s * (1 + k * 6), 0, TAU); ctx.stroke();
    const r = rnd(seed || 7);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = s * (1 + r() * 5) * Math.min(1, age * 1.6); ctx.fillStyle = `rgba(255,${160 + Math.floor(r() * 90)},90,${1 - k})`; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 2, 2); }
  }
  function ray(ctx, x1, y1, x2, y2, rgb, a, w) {
    if (a <= 0) return;
    ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w || 2; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.8})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    glow(ctx, x2, y2, 10, rgb, a);
  }
  // Silhouette einer Stadt am Boden (für Bodenansichten)
  function skyline(ctx, W, H, t, seed, gy, lit, rgbLit) {
    const r = rnd(seed);
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, gy, W, H - gy);
    for (let x = 0; x < W;) {
      const w = 14 + r() * 34, h = 18 + r() * H * 0.3 * (0.4 + 0.6 * Math.sin(x / W * Math.PI));
      ctx.fillStyle = '#080b14'; ctx.fillRect(x, gy - h, w - 2, h);
      if (r() < 0.25) { ctx.fillRect(x + w / 2 - 1, gy - h - 12, 2, 12); glow(ctx, x + w / 2, gy - h - 12, 4, '255,80,80', 0.5 + 0.5 * Math.sin(t * 3 + x)); }
      for (let wy = gy - h + 5; wy < gy - 4; wy += 6) for (let wx = x + 3; wx < x + w - 5; wx += 5) if (r() < lit) { ctx.fillStyle = `rgba(${rgbLit},${0.35 + r() * 0.5})`; ctx.fillRect(wx, wy, 2, 2); }
      x += w;
    }
  }
  Object.assign(DRAW, {
    // Gefechtsausgang: Sieg, Niederlage oder Patt; drei Bildaufbauten je nach Zufall
    battle(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, res = o.kind || 'win', lay = v % 3;
      const col = o.color || '#4da3ff', crgb = hexRgb(col), oc = o.ocolor || '#d03a2f', orgb = hexRgb(oc);
      space(ctx, W, H, t, 211, [res === 'lose' ? '150,40,40' : crgb, orgb, '60,60,110']);
      if (pl) { if (lay === 1) planet(ctx, W * 0.5, H * 1.45, H * 0.8, pl, t); else planet(ctx, lay === 2 ? W * 0.92 : W * 0.08, H * 0.88, H * 0.42, pl, t); }
      const jr = rnd(300 + v), slots = [[0.27, 0.5, 3.6], [0.16, 0.28, 2.1], [0.16, 0.72, 2.1], [0.07, 0.4, 1.5], [0.07, 0.62, 1.5]];
      const clsU = [o.cls || 'cruiser', 'cruiser', 'destroyer', 'fighter', 'fighter'], clsT = [o.ocls || 'cruiser', 'cruiser', 'destroyer', 'fighter', 'fighter'];
      // Wer fällt wann: beim Sieg der Gegner, bei der Niederlage wir, beim Patt je zwei kleine Schiffe
      const doom = (side, i) => {
        const loser = res === 'win' ? 'T' : res === 'lose' ? 'U' : null;
        if (loser === side) return 0.7 + (4 - i) * 0.32 + jr() * 0.1 + (i === 0 && lay === 2 ? 0.6 : 0);
        if (!loser && i >= 3) return 0.9 + (side === 'U' ? 0.4 : 0) + i * 0.2;
        if (res === 'win' && side === 'U' && i === 4 && v % 2) return 1.3;
        if (res === 'lose' && side === 'T' && i === 4 && v % 2) return 1.5;
        return 99;
      };
      const ships = [];
      for (const side of ['U', 'T']) slots.forEach(([x, y, s], i) => {
        const td = doom(side, i), dir = side === 'U' ? 1 : -1;
        let px = side === 'U' ? x : 1 - x, py = y + (jr() - 0.5) * 0.06, sc = s;
        if (lay === 1) py += (px - 0.5) * -0.22;
        if (lay === 2 && side === 'T') { px = 0.62 + (px - 0.62) * 0.7; py = 0.42 + (py - 0.5) * 0.7; sc *= 0.72; }
        // nach dem Gefecht: Sieger rückt vor, Verlierer zieht ab; beim Patt trennen sich beide
        const after = Math.max(0, Math.min(1, (age - 2.6) / 2.5)), e = 1 - Math.pow(1 - after, 2);
        const adv = res === 'draw' ? -0.06 : (res === 'win') === (side === 'U') ? 0.07 : -0.05;
        px += dir * adv * e;
        ships.push({ side, i, x: px * W + Math.sin(t * 0.7 + i * 2) * 2.5, y: py * H + Math.cos(t * 0.6 + i) * 2.5, s: sc, td, cls: side === 'U' ? clsU[i] : clsT[i], col: side === 'U' ? col : oc, ang: side === 'U' ? 0 : Math.PI });
      });
      const alive = sh => age < sh.td;
      // Feuerwechsel: Strahlen zwischen lebenden Schiffen, im Zufallsrhythmus
      const fight = age < 3.4 ? 1 : Math.max(0, 1 - (age - 3.4) / 0.6);
      if (fight > 0) for (let i = 0; i < 9; i++) {
        const p = (t * 1.6 + i * 0.37 + v * 0.13) % 1; if (p > 0.22) continue;
        const fromU = (i + v) % 2 === 0, A = ships.filter(s => s.side === (fromU ? 'U' : 'T') && alive(s)), B = ships.filter(s => s.side === (fromU ? 'T' : 'U') && alive(s));
        if (!A.length || !B.length) continue;
        const a = A[(i * 7 + v) % A.length], b = B[(i * 3 + v) % B.length];
        ray(ctx, a.x + (fromU ? 14 : -14) * a.s / 2, a.y, b.x + (jr() - 0.5) * 8, b.y + (jr() - 0.5) * 8, fromU ? '120,210,255' : '255,120,90', fight * (1 - p / 0.22), 1.6);
      }
      // Entscheidungsschuss beim Sieg (Aufbau 3): schwerer Strahl vom Flaggschiff
      if (res === 'win' && lay === 2) { const h = ships.find(s => s.side === 'U' && s.i === 0), g = ships.find(s => s.side === 'T' && s.i === 0); if (age > g.td - 0.5 && age < g.td + 0.2) ray(ctx, h.x + 30, h.y, g.x, g.y, '170,230,255', 1, 5); }
      for (const sh of ships) {
        if (alive(sh)) {
          // brennende Treffer am Flaggschiff des Verlierers
          ctx.globalAlpha = 1; ship(ctx, sh.x, sh.y, sh.s, sh.col, sh.ang, sh.cls, 0.6);
          if (sh.i === 0 && sh.td < 99 && age > sh.td - 1.2) { glow(ctx, sh.x + (jr() - 0.5) * 20, sh.y + (jr() - 0.5) * 10, 12, '255,140,60', 0.6 + 0.3 * Math.sin(t * 9)); }
        } else {
          blast(ctx, sh.x, sh.y, age - sh.td, 5 + sh.s * 3, sh.i * 13 + (sh.side === 'U' ? 1 : 2) + v);
          debris(ctx, W, H, t, sh.i * 31 + v, 6 + sh.s * 2, `rgba(${sh.side === 'U' ? crgb : orgb},0.6)`, sh.x, sh.y, 10 + Math.min(1, (age - sh.td) / 3) * 40 * sh.s / 2);
          glow(ctx, sh.x, sh.y, 16, '255,120,50', 0.25 + 0.15 * Math.sin(t * 5 + sh.i));
        }
      }
      // Niederlage: Rettungskapseln fliegen nach links; Aufbau 3: Überlebende springen davon
      if (res === 'lose') {
        const h = ships.find(s => s.side === 'U' && s.i === 0);
        for (let i = 0; i < 6; i++) { const p = ((age - h.td) * 0.25 + i * 0.13); if (p < 0 || p > 1) continue; const x = h.x - p * W * 0.35, y = h.y + (i - 2.5) * 10 * p; glow(ctx, x, y, 5, '255,230,170', 0.9 * (1 - p)); ctx.fillStyle = '#dfe6f2'; ctx.fillRect(x - 1, y - 1, 2.5, 2.5); }
        if (lay === 2 && age > 3) { const k = Math.min(1, (age - 3) / 0.8); for (let i = 0; i < 12; i++) { const y = H * (0.3 + i * 0.04); ctx.strokeStyle = `rgba(160,210,255,${0.5 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(W * 0.2, y); ctx.lineTo(W * (0.2 - 0.4 * k), y); ctx.stroke(); } }
        ctx.fillStyle = `rgba(90,0,0,${0.1 + 0.05 * Math.sin(t * 2)})`; ctx.fillRect(0, 0, W, H);
      }
      if (res === 'draw') { const r = rnd(61); for (let i = 0; i < 14; i++) { const x = W * (0.4 + r() * 0.2) + Math.sin(t * 0.3 + i) * 10, y = H * (0.25 + r() * 0.5); ctx.fillStyle = `rgba(60,62,74,${0.25 * Math.min(1, age / 3)})`; ctx.beginPath(); ctx.arc(x, y, 16 + r() * 22, 0, TAU); ctx.fill(); } }
    },
    // Bombardement eines eigenen Planeten: Orbitalansicht oder Blick vom Boden
    bombarded(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, oc = o.ocolor || '#d03a2f', orgb = hexRgb(oc), shield = o.kind === 'shield';
      const shots = Math.min(12, Math.floor(age * 2.2));
      if (v % 2 === 0) {
        space(ctx, W, H, t, 221, ['150,40,30', orgb, '40,40,70']);
        const px = W * 0.34, py = H * 0.78, pr = H * 0.62;
        planet(ctx, px, py, pr, pl, t);
        const enemy = [[0.74, 0.2, 2.8], [0.86, 0.36, 1.8], [0.64, 0.12, 1.6]];
        enemy.forEach(([x, y, s], i) => ship(ctx, W * x + Math.sin(t * 0.5 + i) * 3, H * y, s, oc, Math.PI * 0.85, i ? 'destroyer' : (o.ocls || 'battleship'), 0.5));
        const r = rnd(222 + v), hits = [];
        for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (r() - 0.35) * 1.3, d = pr * (0.55 + r() * 0.4); hits.push([px + Math.cos(a) * d, py + Math.sin(a) * d]); }
        // Schild fängt die ersten Treffer, dann bricht er zusammen
        const sOn = shield && age < 2.4, sFlick = shield && age >= 2.4 && age < 3;
        if (sOn || sFlick) { ctx.strokeStyle = `rgba(120,190,255,${sFlick ? 0.5 * Math.abs(Math.sin(t * 40)) : 0.45})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, pr * 1.1, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); glow(ctx, px, py - pr * 0.95, pr * 0.5, '120,190,255', sOn ? 0.15 : 0.08); }
        for (let i = 0; i < shots; i++) {
          const [hx, hy] = hits[i], ti = i / 2.2, a = age - ti, src = enemy[i % 3], sx = W * src[0], sy = H * src[1];
          const blocked = shield && ti < 2.4, ex = blocked ? sx + (hx - sx) * 0.86 : hx, ey = blocked ? sy + (hy - sy) * 0.86 : hy;
          if (a < 0.25) ray(ctx, sx, sy, ex, ey, '255,120,90', 1 - a / 0.25, 2.4);
          if (blocked) { glow(ctx, ex, ey, 26 * Math.max(0, 1 - a), '150,210,255', 0.8 * Math.max(0, 1 - a)); continue; }
          blast(ctx, hx, hy, a, 4, i + v);
          glow(ctx, hx, hy, 10 + 3 * Math.sin(t * 6 + i), '255,120,40', 0.55);
          const sp = (t * 0.3 + i * 0.17) % 1; ctx.fillStyle = `rgba(40,40,46,${0.45 * (1 - sp)})`; ctx.beginPath(); ctx.arc(hx + sp * 14, hy - sp * 34, 3 + sp * 10, 0, TAU); ctx.fill();
        }
      } else {
        // Bodenansicht: Feuerstreifen fallen auf die Stadt, die Flak schießt zurück
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120408'); g.addColorStop(1, '#3a120c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const sr = rnd(225); for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + sr() * 0.4})`; ctx.fillRect(sr() * W, sr() * H * 0.6, 1, 1); }
        for (let i = 0; i < 3; i++) { const x = W * (0.3 + i * 0.22) + Math.sin(t * 0.2 + i) * 8; ctx.globalAlpha = 0.7; ship(ctx, x, H * (0.1 + (i % 2) * 0.06), 1.3, oc, Math.PI / 2, 'cruiser', 0.3); ctx.globalAlpha = 1; }
        const gy = H * 0.8, r = rnd(226 + v);
        for (let i = 0; i < 10; i++) {
          const x0 = W * (0.1 + r() * 0.8), ti = i * 0.45 + r() * 0.2, k = (age - ti) / 0.7;
          if (k < 0) continue;
          if (k < 1) { const y = H * 0.12 + k * (gy - H * 0.12), x = x0 - (1 - k) * 40; const tg = ctx.createLinearGradient(x + 40 * 0.25, y - 60, x, y); tg.addColorStop(0, 'rgba(255,150,80,0)'); tg.addColorStop(1, 'rgba(255,230,180,0.95)'); ctx.strokeStyle = tg; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 15, y - 60); ctx.lineTo(x, y); ctx.stroke(); glow(ctx, x, y, 10, '255,200,140', 0.8); }
          else { blast(ctx, x0, gy - 10, (k - 1) * 0.7, 8, i + v); glow(ctx, x0, gy, 40, '255,110,40', 0.4 + 0.15 * Math.sin(t * 7 + i)); }
        }
        skyline(ctx, W, H, t, 227, gy, Math.max(0.08, 0.5 - age * 0.06), '255,214,150');
        // Flak: Leuchtspur nach oben
        for (let i = 0; i < 8; i++) { const p = (t * 1.2 + i * 0.29) % 1, x = W * (0.08 + i * 0.12), y = gy - p * H * 0.7; ctx.fillStyle = `rgba(255,240,170,${1 - p})`; ctx.fillRect(x + p * 20, y, 2, 6); }
        ctx.fillStyle = `rgba(120,20,0,${0.1 + 0.08 * Math.sin(t * 3)})`; ctx.fillRect(0, 0, W, H);
      }
    },
    // Schäden nach dem Gefecht: Abwehrtürme und Hallen brennen, Rauch steigt auf, Reparaturdrohnen schwärmen aus
    damaged(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, oc = o.ocolor || '#d03a2f';
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0710'); g.addColorStop(0.7, '#2a120c'); g.addColorStop(1, '#3a160c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sr = rnd(241); for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + sr() * 0.4})`; ctx.fillRect(sr() * W, sr() * H * 0.55, 1, 1); }
      // Feindflotte zieht ab
      for (let i = 0; i < 3; i++) { const x = W * (0.62 + i * 0.1) + age * 14, y = H * (0.1 + (i % 2) * 0.07); ctx.globalAlpha = Math.max(0, 0.7 - age * 0.08); ship(ctx, x, y, 1.2, oc, -0.15, i ? 'destroyer' : 'cruiser', 0.3); ctx.globalAlpha = 1; }
      const gy = H * 0.8;
      skyline(ctx, W, H, t, 242, gy, 0.12, '255,200,140');
      // Brandherde mit Rauchsäulen
      const spots = [[0.16, 0.7], [0.4, 1], [0.63, 0.85], [0.84, 0.6]];
      spots.forEach(([fx, k], j) => {
        const x = W * fx, y = gy - 6;
        // Abwehrturm, abgeknickt
        if (j === 1) { ctx.save(); ctx.translate(x, gy); ctx.fillStyle = '#141824'; ctx.fillRect(-9, -46, 18, 46); ctx.translate(0, -46); ctx.rotate(0.5); ctx.fillRect(-4, -34, 8, 34); ctx.fillStyle = '#2a3040'; ctx.fillRect(-12, -38, 24, 8); ctx.restore(); }
        const r = rnd(250 + j);
        for (let i = 0; i < 9; i++) { const p = (t * 0.22 + i / 9 + r() * 0.1) % 1; ctx.fillStyle = `rgba(${40 + p * 50},${38 + p * 46},${44 + p * 46},${0.55 * k * (1 - p)})`; ctx.beginPath(); ctx.arc(x + p * 70 + Math.sin(t + i) * 6, y - 20 - p * H * 0.65, 8 + p * 34, 0, TAU); ctx.fill(); }
        for (let i = 0; i < 4; i++) {
          const fx2 = x + (i - 1.5) * 7, h = (22 + 16 * k) * (0.7 + 0.3 * Math.sin(t * 10 + i * 2 + j));
          const fg = ctx.createLinearGradient(fx2, y, fx2, y - h); fg.addColorStop(0, 'rgba(255,240,170,0.95)'); fg.addColorStop(0.5, 'rgba(255,130,40,0.8)'); fg.addColorStop(1, 'rgba(200,40,10,0)');
          ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(fx2 - 6, y); ctx.quadraticCurveTo(fx2 - 7, y - h / 2, fx2 + Math.sin(t * 7 + i) * 3, y - h); ctx.quadraticCurveTo(fx2 + 7, y - h / 2, fx2 + 6, y); ctx.fill();
        }
        glow(ctx, x, y, 40 + 8 * Math.sin(t * 6 + j), '255,110,40', 0.45 * k);
        for (let i = 0; i < 5; i++) { const p = (t * 0.9 + i * 0.21 + j * 0.1) % 1; ctx.fillStyle = `rgba(255,210,120,${1 - p})`; ctx.fillRect(x + Math.sin(i * 3 + t) * 16, y - 10 - p * 60, 1.5, 1.5); }
      });
      // Reparaturdrohnen fliegen ein (grüne Positionslichter, Schweißfunken)
      if (age > 1.5) {
        for (let i = 0; i < 5; i++) {
          const k = Math.min(1, (age - 1.5 - i * 0.25) / 1.6); if (k <= 0) continue;
          const tgt = spots[i % 4], tx = W * tgt[0] + (i - 2) * 8, ty = gy - 34 - (i % 2) * 14;
          const x = -20 + (tx + 20) * k + Math.sin(t * 2 + i) * 3 * k, y = H * 0.2 + (ty - H * 0.2) * k;
          ctx.fillStyle = '#9aa6b8'; ctx.fillRect(x - 5, y - 1.5, 10, 3); ctx.fillRect(x - 1.5, y - 4, 3, 8);
          glow(ctx, x, y, 6, '124,255,154', 0.6 + 0.4 * Math.sin(t * 8 + i));
          if (k >= 1 && Math.sin(t * 13 + i * 2) > 0.3) { glow(ctx, x, y + 8, 9, '200,240,255', 0.8); ray(ctx, x, y + 2, x + 2, y + 14, '200,240,255', 0.8, 1); }
        }
      }
      ctx.fillStyle = `rgba(120,20,0,${0.08 + 0.05 * Math.sin(t * 3)})`; ctx.fillRect(0, 0, W, H);
    },
    // Landung: Transporter setzen Kapseln ab, die Truppen graben sich am Boden ein, erste Feuergefechte (kind 'foe' = der Gegner landet bei uns)
    landing(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, foe = o.kind === 'foe';
      const ac = foe ? (o.ocolor || '#d03a2f') : (o.color || '#4da3ff'), dc = foe ? (o.color || '#4da3ff') : (o.ocolor || '#d03a2f');
      const argb = hexRgb(ac), drgb = hexRgb(dc), r = rnd(260 + v);
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#060a16'); g.addColorStop(0.6, '#1a2238'); g.addColorStop(1, '#2a2a30'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sr = rnd(261); for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + sr() * 0.45})`; ctx.fillRect(sr() * W, sr() * H * 0.55, 1, 1); }
      const gy = H * 0.6;
      skyline(ctx, W, H, t, 262 + (v % 3), gy, 0.4, drgb);
      ctx.fillStyle = '#16161c'; ctx.fillRect(0, gy, W, H - gy);
      // zwei bis drei Transporter oben, die nach dem Absetzen wieder steigen
      const nT = 2 + (v % 2);
      for (let k = 0; k < nT; k++) {
        const up = Math.max(0, age - 3.4) * 6, tx = W * (0.25 + k * 0.5 / (nT - 1 || 1)) + Math.sin(t * 0.7 + k) * 6, ty = H * (0.12 + 0.04 * (k % 2)) - up;
        ship(ctx, tx, ty, 2, ac, Math.PI * 0.5, 'transport', 0.6);
        for (let i = 0; i < 4; i++) {
          const t0 = 0.3 + i * 0.35 + k * 0.15, kk = (age - t0) / 1.5; if (kk < 0) continue;
          const x = tx + (i - 1.5) * 16, land = kk >= 1, y = land ? gy - 3 : ty + 10 + kk * kk * (gy - ty - 13);
          if (!land) { ctx.fillStyle = '#c9cfdc'; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill(); glow(ctx, x, y - 6, 8, '255,170,80', 0.7); }
          else {
            const dust = Math.max(0, 1 - (kk - 1) * 1.5); if (dust > 0) glow(ctx, x, gy - 2, 18 * (1 - dust) + 6, '180,170,150', 0.5 * dust);
            ctx.fillStyle = `rgb(${argb})`; ctx.fillRect(x - 3, gy - 6, 6, 5); glow(ctx, x, gy - 4, 7, argb, 0.5 + 0.3 * Math.sin(t * 5 + i));
          }
        }
      }
      // Feuergefecht am Stadtrand: Angreifer links und rechts, Verteidiger in der Mitte
      if (age > 2.2) for (let i = 0; i < 14; i++) {
        const side = i % 2, x0 = side ? W * (0.1 + r() * 0.2) : W * (0.7 + r() * 0.2), x1 = W * (0.4 + r() * 0.2), y = gy - 2 - r() * 6;
        const ph = (t * (1.2 + r()) + i * 0.37) % 1;
        if (ph < 0.18) { const atk = i % 3 !== 0; ray(ctx, atk ? x0 : x1, y, atk ? x1 : x0, y - 3, atk ? argb : drgb, 0.9 * (1 - ph / 0.18), 2); }
        if (ph > 0.9) blast(ctx, x1 + (r() - 0.5) * 30, gy - 10, (ph - 0.9) * 8, 4, i + v);
      }
      ctx.fillStyle = `rgba(${argb},${0.05 + 0.03 * Math.sin(t * 3)})`; ctx.fillRect(0, 0, W, H);
    },
    // Invasion abgewehrt: Landekapseln werden abgeschossen, der Truppentransporter dreht ab
    repelled(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, col = o.color || '#4da3ff', crgb = hexRgb(col), oc = o.ocolor || '#d03a2f';
      const ground = v % 2 === 1, r = rnd(230 + v);
      if (!ground) { space(ctx, W, H, t, 231, [crgb, hexRgb(oc), '60,60,110']); planet(ctx, W * 0.5, H * 1.5, H * 1.05, pl, t); }
      else { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#050914'); g.addColorStop(1, '#16223a'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const sr = rnd(232); for (let i = 0; i < 70; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + sr() * 0.5})`; ctx.fillRect(sr() * W, sr() * H * 0.7, 1, 1); } }
      const gy = ground ? H * 0.82 : H * 0.46 + 0 * H;
      const surf = x => ground ? gy : H * 1.5 - Math.sqrt(Math.max(0, (H * 1.05) ** 2 - (x - W * 0.5) ** 2));
      // Transporter oben, dreht nach dem Scheitern ab
      const away = Math.max(0, age - 3.2), tx = W * (0.62 + away * 0.08), ty = H * (0.13 - away * 0.02);
      ship(ctx, tx, ty, ground ? 1.6 : 3, oc, away > 0 ? -0.2 : Math.PI * 0.5 + 0.1, 'transport', 0.7);
      for (let i = 0; i < 9; i++) {
        const t0 = i * 0.28, k = (age - t0) / 2.2, x = tx + (i - 4) * 18 * (0.4 + Math.max(0, k)), kill = 0.35 + r() * 0.5;
        if (k < 0) continue;
        const y = ty + 10 + Math.min(k, kill) * (surf(x) - ty - 10);
        if (k < kill) {
          ctx.fillStyle = '#c9cfdc'; ctx.beginPath(); ctx.arc(x, y, ground ? 2.2 : 2.8, 0, TAU); ctx.fill(); glow(ctx, x, y + 5, 8, '255,170,80', 0.7);
          // Abwehrstrahl vom Boden kurz vor dem Treffer
          if (kill - k < 0.08) ray(ctx, x + (i % 2 ? -60 : 60), surf(x + (i % 2 ? -60 : 60)), x, y, crgb, 1, 2);
        } else blast(ctx, x, y, (k - kill) * 2.2, 4, i + v);
      }
      if (ground) skyline(ctx, W, H, t, 233, gy, 0.45, `${crgb}`);
      // Schutzschild der Kolonie blitzt in eigener Farbe
      const sh = Math.max(0, Math.sin(t * 2)) * 0.12 + (age > 3 ? 0.12 : 0);
      if (!ground) { ctx.strokeStyle = `rgba(${crgb},${0.3 + sh})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W * 0.5, H * 1.5, H * 1.13, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
      for (let i = 0; i < 6; i++) { const p = (t * 1.4 + i * 0.31) % 1, x = W * (0.12 + i * 0.15), y = (ground ? gy : surf(x)) - p * H * 0.5; ctx.fillStyle = `rgba(${crgb},${1 - p})`; ctx.fillRect(x + p * 14, y, 2, 6); }
    },
    // Alarm: feindliche Flotte im Anflug, als Lagebild auf dem Radar oder im Fernrohr
    threat(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, oc = o.ocolor || '#d03a2f', orgb = hexRgb(oc), pulse = 0.5 + 0.5 * Math.sin(t * 4);
      const eta = +o.from || 1, n = Math.max(3, Math.min(9, +o.extra || 5));
      if (v % 2 === 0) {
        ctx.fillStyle = '#02070a'; ctx.fillRect(0, 0, W, H);
        const cx = W * 0.3, cy = H * 0.4, R = H * 0.36;
        ctx.strokeStyle = 'rgba(90,255,190,0.18)'; ctx.lineWidth = 1;
        for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, R * i / 4, 0, TAU); ctx.stroke(); }
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); }
        // Radarstrahl
        const sw = t * 1.6;
        for (let i = 0; i < 18; i++) { const a = sw - i * 0.03; ctx.strokeStyle = `rgba(90,255,190,${0.35 * (1 - i / 18)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); }
        if (pl) planet(ctx, cx, cy, 13, pl, t); else glow(ctx, cx, cy, 14, '255,230,170', 0.9);
        // Anflugbahn und Feindsignaturen; Winkel je nach Zufall
        const a0 = -0.6 + (v % 7) * 0.5, d = R * (0.92 - Math.min(0.35, age * 0.05)), ex = cx + Math.cos(a0) * d, ey = cy + Math.sin(a0) * d;
        ctx.setLineDash([5, 5]); ctx.lineDashOffset = -t * 16; ctx.strokeStyle = `rgba(${orgb},0.8)`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(cx + Math.cos(a0) * 18, cy + Math.sin(a0) * 18); ctx.stroke(); ctx.setLineDash([]);
        const r = rnd(240 + v), hitA = ((sw - a0) % TAU + TAU) % TAU, lit = hitA < 0.6 ? 1 - hitA / 0.6 : 0;
        for (let i = 0; i < n; i++) { const x = ex + (r() - 0.5) * 34, y = ey + (r() - 0.5) * 26; glow(ctx, x, y, 9, orgb, 0.4 + 0.6 * lit); ctx.fillStyle = `rgba(255,200,190,${0.6 + 0.4 * lit})`; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
        // Zielmarke
        const b = 30 + 4 * Math.sin(t * 5); ctx.strokeStyle = `rgba(255,80,70,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 2;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.beginPath(); ctx.moveTo(ex + dx * b, ey + dy * (b - 8)); ctx.lineTo(ex + dx * b, ey + dy * b); ctx.lineTo(ex + dx * (b - 8), ey + dy * b); ctx.stroke(); }
        // Anzeige rechts
        ctx.font = 'bold 13px monospace'; ctx.fillStyle = `rgba(255,110,100,${0.7 + 0.3 * pulse})`;
        ctx.fillText(ST.T('hudContact'), W * 0.62, H * 0.2);
        ctx.fillStyle = 'rgba(150,255,210,0.9)'; ctx.font = 'bold 28px monospace'; ctx.fillText('T−' + eta, W * 0.62, H * 0.38);
        ctx.font = '12px monospace'; ctx.fillText(ST.T('hudSignatures', { n }), W * 0.62, H * 0.48);
      } else {
        // Blick durchs Fernrohr: Triebwerksleuchten wachsen aus der Ferne heran
        space(ctx, W, H, t, 245, ['150,40,40', orgb, '40,40,80']);
        const cx = W * 0.5, cy = H * 0.5, R = H * 0.44, grow = 0.6 + Math.min(1.2, age * 0.18), r = rnd(246 + v);
        for (let i = 0; i < n; i++) { const x = cx + (r() - 0.5) * 140 * grow, y = cy + (r() - 0.5) * 70 * grow; glow(ctx, x, y, 7 * grow, orgb, 0.6 + 0.3 * Math.sin(t * 6 + i)); glow(ctx, x, y, 3 * grow, '255,240,220', 0.95); }
        ship(ctx, cx + 10, cy, 1.6 * grow, oc, Math.PI, o.ocls || 'battleship', 0.9);
        // Fernrohrmaske
        ctx.save(); ctx.fillStyle = '#010205'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, R, 0, TAU, true); ctx.fill('evenodd'); ctx.restore();
        ctx.strokeStyle = 'rgba(255,90,80,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx - 14, cy); ctx.moveTo(cx + 14, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy - 14); ctx.moveTo(cx, cy + 14); ctx.lineTo(cx, cy + R); ctx.stroke();
        for (let i = -4; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(cx + i * R / 5, cy - 4); ctx.lineTo(cx + i * R / 5, cy + 4); ctx.stroke(); }
        ctx.font = 'bold 13px monospace'; ctx.fillStyle = `rgba(255,110,100,${0.7 + 0.3 * pulse})`; ctx.fillText(ST.T('hudContact'), W * 0.04, H * 0.14);
        ctx.fillStyle = 'rgba(255,220,200,0.9)'; ctx.fillText('T−' + eta + ' · ' + ST.T('hudSignatures', { n }), W * 0.04, H * 0.92);
      }
      // roter Alarmpuls und Warnstreifen
      ctx.fillStyle = `rgba(200,20,20,${0.04 + pulse * 0.08})`; ctx.fillRect(0, 0, W, H);
      for (const y of [0, H - 8]) for (let x = -20 + (t * 30) % 20; x < W; x += 20) { ctx.fillStyle = `rgba(255,70,50,${0.3 + pulse * 0.3})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 10, y); ctx.lineTo(x + 18, y + 8); ctx.lineTo(x + 8, y + 8); ctx.closePath(); ctx.fill(); }
    },
    // Finale: Sieg mit Flottenparade und Lichterfeuerwerk, Niederlage mit verlöschender Heimatwelt
    finale(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, col = o.color || '#4da3ff', crgb = hexRgb(col), win = o.kind !== 'lose';
      space(ctx, W, H, t, 251, win ? [crgb, '255,210,120', '120,90,200'] : ['90,30,40', '40,40,70', '60,50,90']);
      if (win) {
        if (pl) planet(ctx, W * 0.16, H * 0.82, H * 0.5, pl, t);
        const cls = ['battleship', 'cruiser', 'cruiser', 'destroyer', 'destroyer', 'fighter', 'fighter', 'fighter'];
        if (v % 2 === 0) {
          // Parade in Keilformation von links nach rechts
          const p = ((age * 0.05) % 1.25) - 0.1;
          cls.forEach((c, i) => { const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1, x = W * (p + 0.2) - row * 34, y = H * 0.42 + (i ? side * row * 22 : 0); ship(ctx, x, y, i ? 1.6 : 3, col, 0, i ? c : (o.cls || c), 0.9); });
        } else {
          // Ehrenformation im Orbit, Lichtsäulen von der Heimatwelt
          cls.forEach((c, i) => { const a = t * 0.15 + i / cls.length * TAU, x = W * 0.55 + Math.cos(a) * W * 0.3, y = H * 0.45 + Math.sin(a) * H * 0.18; if (Math.sin(a) < 0) ctx.globalAlpha = 0.55; ship(ctx, x, y, i ? 1.4 : 2.6, col, a + Math.PI / 2, i ? c : (o.cls || c), 0.6); ctx.globalAlpha = 1; });
          for (let i = 0; i < 4; i++) { const x = W * (0.3 + i * 0.16), a = 0.15 + 0.1 * Math.sin(t * 2 + i); const g = ctx.createLinearGradient(0, H, 0, 0); g.addColorStop(0, `rgba(${crgb},${a})`); g.addColorStop(1, `rgba(${crgb},0)`); ctx.fillStyle = g; ctx.fillRect(x - 6, 0, 12, H); }
        }
        // Lichterfeuerwerk: Kugeln aus Funken in Gold und eigener Farbe
        const r = rnd(252 + v);
        for (let i = 0; i < 7; i++) {
          const per = 2.2 + r() * 1.5, ph = r() * per, k = ((age + ph) % per) / per, x = W * (0.3 + r() * 0.65), y = H * (0.12 + r() * 0.4), c = i % 2 ? crgb : '255,214,120';
          if (k > 0.75) continue; const e = k / 0.75;
          for (let j = 0; j < 22; j++) { const a = j / 22 * TAU, d = e * 46; ctx.fillStyle = `rgba(${c},${1 - e})`; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d + e * e * 14, 2, 2); }
          glow(ctx, x, y, 30 * (1 - e), c, 0.6 * (1 - e));
        }
      } else {
        // Die Heimatwelt verdunkelt sich, ein letztes Schiff bricht in die Ferne auf
        const dim = Math.min(1, age / 4);
        if (pl) planet(ctx, W * 0.36, H * 0.6, H * 0.42, pl, t);
        ctx.fillStyle = `rgba(0,0,0,${0.5 * dim})`; ctx.beginPath(); ctx.arc(W * 0.36, H * 0.6, H * 0.43, 0, TAU); ctx.fill();
        const r = rnd(253); for (let i = 0; i < 14; i++) { const a = r() * TAU, d = Math.sqrt(r()) * H * 0.36, on = r() > dim; if (on) glow(ctx, W * 0.36 + Math.cos(a) * d, H * 0.6 + Math.sin(a) * d * 0.9, 4, crgb, 0.6); }
        const p = Math.min(1, age / 9), s = 2.2 * (1 - p * 0.8);
        ship(ctx, W * (0.55 + p * 0.35), H * (0.45 - p * 0.25), s, col, -0.4, o.cls || 'cruiser', 0.9);
        ctx.fillStyle = `rgba(20,0,10,${0.15 + 0.1 * dim})`; ctx.fillRect(0, 0, W, H);
      }
    },
  });
  Object.assign(DRAW, {
    // Ordensverleihung: Orden schwingen an Bändern in der eigenen Farbe herab; dazu Ehrensalut nach Zufall
    medal(ctx, W, H, t, pl, o) {
      const age = o.age == null ? 9 : o.age, v = o.v || 0, col = o.color || '#4da3ff', crgb = hexRgb(col), rank = o.kind === 'rank', pat = o.kind === 'pat', n = Math.max(1, Math.min(5, +o.from || 1));
      // Patent-Medaillen: Bronze, Silber, Gold nebeneinander (die neue zuletzt)
      const METAL = [['#ffd9b0', '#c07a3e', '#5e3412'], ['#ffffff', '#c4ccd8', '#5c6676'], ['#fff3c4', '#e8b54a', '#8a5a14']];
      space(ctx, W, H, t, 261, ['255,210,120', crgb, '120,90,200']);
      const cx = W / 2, cy = H * 0.5;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.1); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); const g = ctx.createLinearGradient(0, 0, W * 0.6, 0); g.addColorStop(0, 'rgba(255,215,120,0.13)'); g.addColorStop(1, 'rgba(255,215,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.6, -16); ctx.lineTo(W * 0.6, 16); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      const lay = v % 3;
      if (lay === 0) for (let i = 0; i < 3; i++) { const p = ((age * 0.12 + i * 0.12) % 1.3) - 0.15, x = W * p, y = H * (0.18 + i * 0.07); ctx.strokeStyle = `rgba(${i === 1 ? '255,214,120' : crgb},0.5)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 160, y); ctx.lineTo(x - 20, y); ctx.stroke(); ship(ctx, x, y, 1.4, col, 0, i === 1 ? 'cruiser' : 'fighter', 0.9); }
      else if (lay === 1) { const r = rnd(262); for (let i = 0; i < 5; i++) { const per = 2 + r() * 1.4, k = ((age + r() * per) % per) / per, x = W * (0.1 + r() * 0.8), y = H * (0.1 + r() * 0.35), c = i % 2 ? crgb : '255,214,120'; if (k > 0.7) continue; const e = k / 0.7; for (let j = 0; j < 18; j++) { const a = j / 18 * TAU; ctx.fillStyle = `rgba(${c},${1 - e})`; ctx.fillRect(x + Math.cos(a) * e * 38, y + Math.sin(a) * e * 38 + e * e * 10, 2, 2); } } }
      else for (let i = 0; i < 6; i++) { const x = W * (0.08 + i * 0.168), a = 0.12 + 0.08 * Math.sin(t * 2 + i); const g = ctx.createLinearGradient(0, H, 0, 0); g.addColorStop(0, `rgba(${i % 2 ? crgb : '255,214,120'},${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - 5, 0, 10, H); }
      // Orden: fallen nacheinander herab und federn nach
      const size = rank ? H * 0.2 : H * (n > 3 ? 0.12 : 0.15), gap = Math.min(W * 0.18, size * 2.8);
      for (let i = 0; i < n; i++) {
        const t0 = 0.3 + i * 0.35, k = Math.max(0, age - t0); if (k <= 0) continue;
        const drop = Math.min(1, k / 0.6), bounce = Math.exp(-k * 3) * Math.sin(k * 14) * 10 * (drop >= 1 ? 1 : 0);
        const x = cx + (i - (n - 1) / 2) * gap, ty = cy + size * 0.35, y = -size * 2 + (ty + size * 2) * (1 - Math.pow(1 - drop, 3)) + bounce, sw = Math.sin(t * 1.6 + i) * 0.04 * Math.min(1, k);
        ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
        // Band
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(-size * 0.45, -size * 1.9); ctx.lineTo(size * 0.45, -size * 1.9); ctx.lineTo(size * 0.25, -size * 0.6); ctx.lineTo(-size * 0.25, -size * 0.6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-size * 0.07, -size * 1.9, size * 0.14, size * 1.3);
        // Scheibe
        glow(ctx, 0, 0, size * 1.8, '255,214,120', 0.35);
        const g = ctx.createRadialGradient(-size * 0.3, -size * 0.3, size * 0.1, 0, 0, size); const mt = pat ? METAL[i] : METAL[2]; g.addColorStop(0, mt[0]); g.addColorStop(0.5, mt[1]); g.addColorStop(1, mt[2]);
        ctx.fillStyle = g; ctx.beginPath(); for (let j = 0; j < 16; j++) { const a = j / 16 * TAU, r = j % 2 ? size * 0.86 : size; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(${crgb},0.9)`; ctx.beginPath(); ctx.arc(0, 0, size * 0.55, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff3c4'; ctx.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j / 10 * TAU, r = j % 2 ? size * 0.18 : size * 0.42; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
        if (rank) { ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(0, size * 0.1, size * 1.25, Math.PI / 2 + s * 0.3, Math.PI / 2 + s * 1.6, s < 0); ctx.stroke(); for (let j = 0; j < 6; j++) { const a = Math.PI / 2 + s * (0.45 + j * 0.2); ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.ellipse(Math.cos(a) * size * 1.25, size * 0.1 + Math.sin(a) * size * 1.25, 6, 3, a + s, 0, TAU); ctx.fill(); } } }
        // Glanz läuft über die Scheibe
        const sh = ((age * 0.5 + i * 0.2) % 1.6) - 0.3; ctx.save(); ctx.beginPath(); ctx.arc(0, 0, size, 0, TAU); ctx.clip(); const sg = ctx.createLinearGradient((sh - 0.2) * size * 2 - size, 0, (sh + 0.2) * size * 2 - size, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fillRect(-size, -size, size * 2, size * 2); ctx.restore();
        ctx.restore();
        if (drop >= 1 && k < 1.2) glow(ctx, x, ty, size * 2.4 * (1 - (k - 0.6) / 0.6), '255,240,200', 0.6 * (1 - (k - 0.6) / 0.6));
      }
    },
  });
  // ---------- Labor: Durchbruch einer Erfindung ----------
  // Forscher an Konsolen, brodelnde Kolben, in der Mitte setzt sich das Hologramm der Erfindung zusammen,
  // dann Lichtblitz, Funken und Jubel. o.kind: ship/building/project/tech, o.cls: Schiffsklasse, o.extra: Zweigfarbe
  function scientist(ctx, x, y, s, col, cheer, t, i) {
    const bob = cheer ? Math.abs(Math.sin(t * 6 + i * 1.7)) * s * 0.25 : 0;
    ctx.save(); ctx.translate(x, y - bob);
    ctx.fillStyle = '#0a0f1c'; ctx.strokeStyle = `rgba(${col},0.55)`; ctx.lineWidth = 1.2;
    // Kittel
    ctx.beginPath(); ctx.moveTo(-s * 0.55, 0); ctx.lineTo(-s * 0.42, -s * 1.5); ctx.quadraticCurveTo(0, -s * 1.8, s * 0.42, -s * 1.5); ctx.lineTo(s * 0.55, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(220,235,255,0.14)'; ctx.fillRect(-s * 0.08, -s * 1.55, s * 0.16, s * 1.5);
    // Kopf mit Visor
    ctx.fillStyle = '#0a0f1c'; ctx.beginPath(); ctx.arc(0, -s * 2.0, s * 0.36, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(${col},0.8)`; ctx.fillRect(-s * 0.26, -s * 2.08, s * 0.52, s * 0.1);
    // Arme: an der Konsole oder jubelnd hochgereckt
    ctx.strokeStyle = '#0a0f1c'; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round';
    for (const sd of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(sd * s * 0.38, -s * 1.45);
      if (cheer) ctx.lineTo(sd * s * (0.75 + 0.1 * Math.sin(t * 6 + i)), -s * 2.6);
      else ctx.lineTo(sd * s * 0.2 + s * 0.55, -s * 0.95 + Math.sin(t * 3 + i + sd) * s * 0.05);
      ctx.stroke();
    }
    ctx.restore();
  }
  function flask(ctx, x, y, s, rgb, t, seed) {
    const r = rnd(seed);
    ctx.save(); ctx.translate(x, y);
    ctx.beginPath(); ctx.moveTo(-s * 0.18, -s); ctx.lineTo(-s * 0.18, -s * 0.45); ctx.lineTo(-s * 0.5, 0); ctx.lineTo(s * 0.5, 0); ctx.lineTo(s * 0.18, -s * 0.45); ctx.lineTo(s * 0.18, -s); ctx.closePath();
    ctx.fillStyle = 'rgba(180,210,255,0.08)'; ctx.fill(); ctx.strokeStyle = 'rgba(200,225,255,0.45)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.clip();
    const lvl = -s * (0.32 + 0.04 * Math.sin(t * 2 + seed));
    ctx.fillStyle = `rgba(${rgb},0.65)`; ctx.fillRect(-s, lvl, s * 2, s);
    ctx.restore();
    glow(ctx, x, y - s * 0.2, s * 0.9, rgb, 0.25 + 0.1 * Math.sin(t * 3 + seed));
    for (let i = 0; i < 4; i++) { const k = ((t * (0.5 + r() * 0.5) + r()) % 1), bx = x + (r() - 0.5) * s * 0.3, by = y - s * 0.2 - k * s * 1.3; ctx.fillStyle = `rgba(${rgb},${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(bx + Math.sin(k * 9 + i) * 2, by, 1 + r() * 1.5, 0, TAU); ctx.fill(); }
  }
  function holoThing(ctx, kind, cls, x, y, sz, rgb, col, t, solid) {
    if (kind === 'ship') { ship(ctx, x, y, sz / 6, solid ? col : `rgb(${rgb})`, -0.12 + Math.sin(t * 0.7) * 0.06, cls || 'cruiser', solid ? 0.9 : 0.2); return; }
    ctx.save(); ctx.strokeStyle = `rgba(${rgb},0.95)`; ctx.fillStyle = `rgba(${rgb},${solid ? 0.35 : 0.12})`; ctx.lineWidth = 1.6;
    if (kind === 'tech') {
      // Atommodell mit kreisenden Teilchen
      glow(ctx, x, y, sz * 0.45, rgb, 0.8);
      for (let i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(i * TAU / 3 + t * 0.25); ctx.beginPath(); ctx.ellipse(0, 0, sz, sz * 0.34, 0, 0, TAU); ctx.stroke();
        const a = t * (1.6 + i * 0.4) + i; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(Math.cos(a) * sz, Math.sin(a) * sz * 0.34, 3, 0, TAU); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = `rgba(${rgb},0.9)`; ctx.beginPath(); ctx.arc(x, y, sz * 0.16, 0, TAU); ctx.fill();
    } else if (kind === 'building') {
      // Kuppelbau mit Turm, langsam drehende Gitterlinien
      const w = sz * 1.3, h = sz * 0.9, by = y + sz * 0.45;
      ctx.beginPath(); ctx.ellipse(x, by, w, w * 0.22, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, by, w * 0.75, h, 0, Math.PI, TAU); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 5; i++) { const k = ((i / 5 + t * 0.08) % 1), rx = w * 0.75 * Math.cos(k * Math.PI); ctx.beginPath(); ctx.ellipse(x, by, Math.abs(rx), h, 0, Math.PI, TAU); ctx.globalAlpha = 0.35; ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.moveTo(x - sz * 0.08, by - h); ctx.lineTo(x, by - h - sz * 0.7); ctx.lineTo(x + sz * 0.08, by - h); ctx.stroke();
      glow(ctx, x, by - h - sz * 0.7, 8, rgb, 0.6 + 0.4 * Math.sin(t * 4));
    } else {
      // Planetenprojekt: Welt mit Orbitalring und Satelliten
      ctx.beginPath(); ctx.arc(x, y, sz * 0.7, 0, TAU); ctx.fill(); ctx.stroke();
      for (let i = -2; i <= 2; i++) { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(x, y + i * sz * 0.22, Math.sqrt(Math.max(0, 0.49 - (i * 0.22) ** 2)) * sz, sz * 0.05, 0, 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(x, y, sz * 1.25, sz * 0.3, -0.2, 0, TAU); ctx.stroke();
      for (let i = 0; i < 4; i++) { const a = t * 0.8 + i * TAU / 4, px = x + Math.cos(a) * sz * 1.25 * Math.cos(-0.2) - Math.sin(a) * sz * 0.3 * Math.sin(-0.2), py = y + Math.cos(a) * sz * 1.25 * Math.sin(-0.2) + Math.sin(a) * sz * 0.3 * Math.cos(-0.2); ctx.fillStyle = '#fff'; ctx.fillRect(px - 2, py - 2, 4, 4); }
    }
    ctx.restore();
  }
  Object.assign(DRAW, {
    lab(ctx, W, H, t, pl, o) {
      // tone 'half': Zwischenbericht, das Hologramm bleibt halb fertig und flackert
      const age = o.tone === 'half' ? Math.min(o.age == null ? 1.2 : o.age, 1.15 + 0.12 * Math.sin(t * 3)) : o.age == null ? 9 : o.age, v = o.v || 0, rgb = hexRgb(o.extra || '#ffd36b'), col = o.color || '#4da3ff', crgb = hexRgb(col);
      const T0 = 2.3, done = age >= T0, k = Math.min(1, age / T0), cx = W / 2, cy = H * 0.47;
      // Raum: dunkle Wand, Panoramafenster ins All
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1120'); g.addColorStop(1, '#05070e'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const wx = W * 0.14, wy = H * 0.06, ww = W * 0.72, wh = H * 0.5;
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      space(ctx, W, H, t, 271 + (v % 4), [rgb, crgb, '90,70,160']);
      if (v % 2 && pl) planet(ctx, wx + ww * 0.85, wy + wh * 1.1, wh * 0.75, pl, t);
      ctx.restore();
      ctx.strokeStyle = '#2a3346'; ctx.lineWidth = 6; ctx.strokeRect(wx, wy, ww, wh);
      ctx.lineWidth = 4; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(wx + ww * i / 4, wy); ctx.lineTo(wx + ww * i / 4, wy + wh); ctx.stroke(); }
      // Boden mit Lichtgitter in der Zweigfarbe
      ctx.strokeStyle = `rgba(${rgb},0.12)`; ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 18, H * 0.62); ctx.lineTo(cx + i * 90, H); ctx.stroke(); }
      for (let i = 0; i < 5; i++) { const y = H * 0.62 + (H * 0.38) * Math.pow(i / 5, 1.6); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // Konsolen links und rechts mit blinkenden Lampen
      const r = rnd(281);
      for (const sd of [-1, 1]) {
        const x0 = sd < 0 ? 0 : W * 0.8, w0 = W * 0.2;
        ctx.fillStyle = metalGrad(ctx, x0, H * 0.55, x0, H, true); ctx.fillRect(x0, H * 0.66, w0, H * 0.34);
        ctx.fillStyle = 'rgba(120,200,255,0.12)'; ctx.fillRect(x0 + w0 * 0.1, H * 0.68, w0 * 0.8, H * 0.08);
        for (let i = 0; i < 10; i++) { const on = Math.sin(t * (2 + r() * 4) + i * 1.3) > 0.2; ctx.fillStyle = on ? (i % 3 ? `rgba(${rgb},0.9)` : 'rgba(120,255,170,0.9)') : 'rgba(80,90,110,0.6)'; ctx.fillRect(x0 + w0 * (0.12 + (i % 5) * 0.16), H * (0.8 + Math.floor(i / 5) * 0.06), 4, 3); }
        // Kurven auf dem Bildschirm
        ctx.strokeStyle = `rgba(${rgb},0.7)`; ctx.beginPath(); for (let j = 0; j <= 20; j++) { const xx = x0 + w0 * (0.12 + j * 0.038), yy = H * 0.72 + Math.sin(j * 0.7 + t * 3 * sd) * H * 0.02 * (done ? 0.3 : 1); ctx[j ? 'lineTo' : 'moveTo'](xx, yy); } ctx.stroke();
      }
      // Kolbenregal
      const fr = [[0.05, 0.62], [0.1, 0.62], [0.89, 0.62], [0.94, 0.62]];
      fr.forEach(([fx, fy], i) => flask(ctx, W * fx, H * fy, H * 0.12, i % 2 ? rgb : '120,255,170', t, i + 3));
      // Projektorsockel und Lichtkegel
      const py = H * 0.86;
      ctx.fillStyle = '#141b2b'; ctx.beginPath(); ctx.ellipse(cx, py, W * 0.13, H * 0.05, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(${rgb},0.8)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, py - 2, W * 0.1, H * 0.035, 0, 0, TAU); ctx.stroke();
      const cone = ctx.createLinearGradient(0, py, 0, H * 0.1); cone.addColorStop(0, `rgba(${rgb},${0.28 + 0.12 * k})`); cone.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(cx - W * 0.1, py); ctx.lineTo(cx - W * 0.2, H * 0.08); ctx.lineTo(cx + W * 0.2, H * 0.08); ctx.lineTo(cx + W * 0.1, py); ctx.closePath(); ctx.fill();
      // Hologramm: Lichtpunkte fliegen spiralförmig zusammen, eine Scanlinie baut das Bild auf
      const sz = H * 0.22;
      if (!done) {
        const rr = rnd(291);
        for (let i = 0; i < 70; i++) {
          const a0 = rr() * TAU, d0 = (0.6 + rr()) * W * 0.35, e = Math.pow(k, 1.4), a = a0 + e * 3, d = d0 * (1 - e) + sz * 0.6 * rr() * e;
          ctx.fillStyle = `rgba(${rgb},${0.3 + 0.6 * e})`; ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.55, 2, 2);
        }
        ctx.save(); ctx.globalAlpha = 0.25 + 0.6 * k; ctx.beginPath(); ctx.rect(0, cy + sz * 1.2 - k * sz * 2.6, W, H); ctx.clip();
        holoThing(ctx, o.kind, o.cls, cx, cy, sz, rgb, col, t, false); ctx.restore();
        const sl = cy + sz * 1.2 - k * sz * 2.6; ctx.fillStyle = `rgba(${rgb},0.8)`; ctx.fillRect(cx - sz * 1.6, sl, sz * 3.2, 1.5); glow(ctx, cx, sl, sz * 0.6, rgb, 0.35);
        // Forscher an den Konsolen, Flackern wird schneller
        if (Math.sin(age * (8 + age * 10)) > 0.7) { ctx.fillStyle = `rgba(${rgb},0.06)`; ctx.fillRect(0, 0, W, H); }
      } else {
        const a2 = age - T0;
        glow(ctx, cx, cy, sz * 2.2, rgb, 0.45 + 0.1 * Math.sin(t * 2));
        holoThing(ctx, o.kind, o.cls, cx, cy, sz, rgb, col, t, true);
        // Funkenregen
        const rr = rnd(301 + (v % 5));
        for (let i = 0; i < 60; i++) { const a = rr() * TAU, sp = 40 + rr() * 140, e = Math.min(1.6, a2), x = cx + Math.cos(a) * sp * e, y = cy + Math.sin(a) * sp * e * 0.7 + e * e * 40; if (e < 1.5) { ctx.fillStyle = `rgba(${i % 3 ? rgb : '255,245,215'},${1 - e / 1.5})`; ctx.fillRect(x, y, 2, 2); } }
        // Ring aus Licht dehnt sich aus
        if (a2 < 1.2) { ctx.strokeStyle = `rgba(255,245,215,${0.8 * (1 - a2 / 1.2)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy, sz * (1 + a2 * 4), sz * (1 + a2 * 4) * 0.45, 0, 0, TAU); ctx.stroke(); }
        if (a2 < 0.5) { ctx.fillStyle = `rgba(255,250,235,${0.85 * (1 - a2 / 0.5)})`; ctx.fillRect(0, 0, W, H); }
      }
      // Forscher: an den Konsolen, nach dem Durchbruch jubelnd
      const lay = v % 3, pos = lay === 0 ? [0.66, 0.8, 0.93] : lay === 1 ? [0.72, 0.88] : [0.62, 0.76, 0.9];
      pos.forEach((px, i) => scientist(ctx, W * px, H * 0.98, H * 0.14, i % 2 ? rgb : crgb, done, t, i));
    },
  });
  // Laborereignisse: das Labor als Bühne, dazu Glühbirne, Alarm oder fremder Schatten
  const labBase = (ctx, W, H, t, pl, o, age) => DRAW.lab(ctx, W, H, t, pl, Object.assign({}, o, { age: age == null ? 1.2 + 0.25 * Math.sin(t * 0.7) : age, kind: 'tech', extra: o.extra && o.extra[0] === '#' ? o.extra : '#7fd8ff' }));
  Object.assign(DRAW, {
    eureka(ctx, W, H, t, pl, o) {
      labBase(ctx, W, H, t, pl, o);
      const x = W * 0.5, y = H * 0.2, p = 0.7 + 0.3 * Math.sin(t * 6);
      glow(ctx, x, y, 46 * p, '255,235,150', 0.55);
      ctx.fillStyle = `rgba(255,240,170,${0.9})`; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9aa6b8'; ctx.fillRect(x - 5, y + 9, 10, 7);
      ctx.strokeStyle = `rgba(255,240,170,${0.5 * p})`; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * 0.4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); ctx.lineTo(x + Math.cos(a) * 28, y + Math.sin(a) * 28); ctx.stroke(); }
    },
    labfire(ctx, W, H, t, pl, o) {
      labBase(ctx, W, H, t, pl, o);
      const a = 0.5 + 0.5 * Math.sin(t * 7);
      ctx.fillStyle = `rgba(255,40,30,${0.12 + 0.12 * a})`; ctx.fillRect(0, 0, W, H);
      for (const sx of [0.08, 0.92]) glow(ctx, W * sx, H * 0.1, 30 + 10 * a, '255,60,40', 0.7 * a);
      // Flammen und Rauch an der linken Konsole
      const fx = W * 0.12, fy = H * 0.68;
      for (let i = 0; i < 14; i++) { const q = (t * 1.3 + i / 14) % 1; ctx.globalAlpha = 0.5 * (1 - q); glow(ctx, fx + Math.sin(i * 3 + t * 2) * 14, fy - q * H * 0.4, 10 + q * 26, q < 0.35 ? '255,150,50' : '90,90,100', 0.8); }
      ctx.globalAlpha = 1;
    },
    poach(ctx, W, H, t, pl, o) {
      labBase(ctx, W, H, t, pl, o);
      // Fremder Schatten im Türrahmen, Datenstrom fließt zu ihm hin
      const dx = W * 0.9, dy = H * 0.98, rgb = o.ocolor ? hexRgb(o.ocolor) : '200,90,255';
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(dx - 34, H * 0.42, 68, H * 0.56);
      glow(ctx, dx, H * 0.7, 50, rgb, 0.35);
      ctx.fillStyle = '#05070c'; ctx.beginPath(); ctx.arc(dx, H * 0.55, 10, 0, TAU); ctx.fill(); ctx.fillRect(dx - 12, H * 0.6, 24, dy - H * 0.6);
      for (let i = 0; i < 16; i++) { const q = (t * 0.8 + i / 16) % 1, x = W * 0.5 + (dx - W * 0.5) * q, y = H * 0.47 + (H * 0.62 - H * 0.47) * q + Math.sin(q * 9 + i) * 6; ctx.fillStyle = `rgba(${rgb},${0.8 * (1 - q * 0.5)})`; ctx.fillRect(x, y, 3, 2); }
    },
  });
  Object.assign(PHASE, {
    eureka_push(ctx, W, H, t, k) { glow(ctx, W / 2, H * 0.47, H * (0.2 + 0.4 * k), '160,230,255', 0.5 * k); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + t, d = (1 - k) * W * 0.4; ctx.fillStyle = 'rgba(150,240,255,0.9)'; ctx.fillRect(W / 2 + Math.cos(a) * d, H * 0.47 + Math.sin(a) * d * 0.5, 3, 3); } },
    eureka_publish(ctx, W, H, t, k) { for (let i = 0; i < 6; i++) { const q = clamp(k * 1.4 - i * 0.08); ctx.strokeStyle = `rgba(255,230,160,${0.7 * (1 - q)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, H * 0.47, q * W * 0.6, 0, TAU); ctx.stroke(); } },
    labfire_evacuate(ctx, W, H, t, k) { for (let i = 0; i < 6; i++) { const x = W * (0.3 + 0.6 * clamp(k * 1.3 - i * 0.06)); scientistRun(ctx, x, H * 0.97, H * 0.12, i); } },
    labfire_contain(ctx, W, H, t, k) { const fx = W * 0.12, fy = H * 0.66; for (let i = 0; i < 30; i++) { const q = (t * 2 + i / 30) % 1; ctx.fillStyle = `rgba(220,240,255,${0.7 * (1 - q)})`; ctx.fillRect(fx + 120 * (1 - q) * (1 - k * 0.3), fy - 40 + i % 7 * 6 + q * 10, 3, 3); } glow(ctx, fx, fy, 60 * k, '200,230,255', 0.4 * k); },
    poach_pay(ctx, W, H, t, k) { for (let i = 0; i < 10; i++) { const q = clamp(k * 1.5 - i * 0.05); ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(W * 0.5 + (W * 0.35) * q, H * 0.7 - Math.sin(q * Math.PI) * H * 0.2, 4, 0, TAU); ctx.fill(); } },
    poach_release(ctx, W, H, t, k) { ctx.fillStyle = `rgba(0,0,0,${0.4 * k})`; ctx.fillRect(W * 0.8, 0, W * 0.2, H); },
  });
  function scientistRun(ctx, x, y, s, i) { ctx.fillStyle = '#cfd6e2'; ctx.beginPath(); ctx.arc(x, y - s * 0.85, s * 0.13, 0, TAU); ctx.fill(); ctx.fillRect(x - s * 0.1, y - s * 0.72, s * 0.2, s * 0.42); ctx.strokeStyle = '#cfd6e2'; ctx.lineWidth = 2; const l = Math.sin(i + x * 0.1) * s * 0.18; ctx.beginPath(); ctx.moveTo(x, y - s * 0.3); ctx.lineTo(x + l, y); ctx.moveTo(x, y - s * 0.3); ctx.lineTo(x - l, y); ctx.stroke(); }
  // ---------- Chronik, zweite Ebene ----------
  Object.assign(DRAW, {
    // Splitter: ein schwebendes Bruchstück aus schwarzem Glas, Glyphen steigen auf; Zwischenspiel: drei Splitter fügen sich zusammen
    splinter(ctx, W, H, t, pl, o) {
      const g = +o.from || 1, age = o.age == null ? 9 : o.age, k = Math.min(1, age / 1.6), e = 1 - Math.pow(1 - k, 3);
      space(ctx, W, H, t, 611 + g * 13, ['150,110,220', '60,40,120', g >= 7 ? '255,150,90' : '90,160,255']);
      const cx = W / 2, cy = H * 0.47, R = H * 0.2;
      glow(ctx, cx, cy, R * 3.2, '170,130,255', 0.25 + 0.08 * Math.sin(t * 1.5));
      const n = o.kind === 'interlude' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const a0 = n === 1 ? 0 : i / 3 * TAU + t * 0.25, d = n === 1 ? 0 : R * 1.25 * (1 - e * 0.55);
        const x = cx + Math.cos(a0) * d, y = cy + Math.sin(a0) * d * 0.6 + Math.sin(t * 1.2 + i) * 4;
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 0.6 + i) * 0.2 + i * 2.1);
        const s = R * (n === 1 ? 1 : 0.62), r = rnd(700 + g * 3 + i);
        const pts = []; for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + r() * 0.5; pts.push([Math.cos(a) * s * (0.55 + r() * 0.45), Math.sin(a) * s * (0.7 + r() * 0.5)]); }
        const gr = ctx.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, '#2a2140'); gr.addColorStop(0.5, '#0c0a16'); gr.addColorStop(1, '#3a2a5a');
        ctx.fillStyle = gr; ctx.strokeStyle = `rgba(200,160,255,${0.6 + 0.3 * Math.sin(t * 2 + i)})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); pts.forEach(([px, py], j) => j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath(); ctx.fill(); ctx.stroke();
        for (let j = 0; j < 3; j++) glyph(ctx, (r() - 0.5) * s * 0.8, (r() - 0.5) * s * 0.8, s * 0.16, 0.5 + 0.4 * Math.sin(t * 2 + j + i), 900 + g * 7 + j + i * 3);
        ctx.restore();
      }
      // aufsteigende Glyphen
      const rr = rnd(733 + g);
      for (let i = 0; i < 14; i++) { const q = (t * 0.12 + rr()) % 1, x = cx + (rr() - 0.5) * W * 0.6, y = H * 0.95 - q * H * 0.9; glyph(ctx, x, y, 5 + rr() * 6, 0.5 * Math.sin(q * Math.PI), 950 + i); }
      if (o.kind === 'interlude' && k >= 1) { const a2 = age - 1.6; if (a2 < 1) { ctx.strokeStyle = `rgba(255,235,200,${0.8 * (1 - a2)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, R * (0.6 + a2 * 3), 0, TAU); ctx.stroke(); } }
      // Lichtstrahl von oben beim Fund
      if (age < 1.2) { ctx.fillStyle = `rgba(230,210,255,${0.25 * (1 - age / 1.2)})`; ctx.beginPath(); ctx.moveTo(cx - 20, 0); ctx.lineTo(cx + 20, 0); ctx.lineTo(cx + R, cy); ctx.lineTo(cx - R, cy); ctx.closePath(); ctx.fill(); }
    },
    // Gerücht aufgeklärt: Schiff erreicht einen dunklen Ort; wahr = goldener Fund, leer = Trümmer, Falle = Piraten enttarnen sich
    rumor(ctx, W, H, t, pl, o) {
      const out = o.kind || 'true', age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff';
      space(ctx, W, H, t, 777, out === 'trap' ? ['255,80,60', '90,30,30', '120,90,160'] : out === 'true' ? ['255,210,120', '120,90,200', '90,160,255'] : ['100,110,140', '60,60,80', '90,90,120']);
      const cx = W * 0.6, cy = H * 0.48, k = Math.min(1, age / 2);
      const sx = W * (0.05 + 0.35 * (1 - Math.pow(1 - k, 2))), sy = H * 0.62 - k * H * 0.08;
      ship(ctx, sx, sy, 2.4, col, -0.15, 'scout', 0.9);
      if (out === 'true') {
        glow(ctx, cx, cy, H * (0.25 + 0.05 * Math.sin(t * 2)), '255,210,120', 0.5 * k + 0.15);
        if (o.from === 'wreck') ithShip(ctx, cx, cy, 2.2, Math.PI * 0.95 + Math.sin(t * 0.3) * 0.05, 0.9);
        else if (o.from === 'cache') for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = cx + Math.cos(a) * 26, y = cy + Math.sin(a) * 16; ctx.fillStyle = i % 2 ? '#9fe8ff' : '#c9a0ff'; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); }
        else { glyph(ctx, cx, cy, 26, 0.9, 41); ctx.strokeStyle = 'rgba(255,230,170,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy + 34, 40, 8, 0, 0, TAU); ctx.stroke(); }
        const r = rnd(5); for (let i = 0; i < 30; i++) { const a = r() * TAU, d = (t * 30 + r() * 120) % 120; ctx.fillStyle = `rgba(255,225,150,${1 - d / 120})`; ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, 2, 2); }
      } else if (out === 'empty') {
        const r = rnd(9); for (let i = 0; i < 18; i++) { const x = cx + (r() - 0.5) * 160, y = cy + (r() - 0.5) * 90 + Math.sin(t * 0.5 + i) * 3; ctx.fillStyle = '#5a6070'; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.2 * (r() - 0.5) + i); ctx.fillRect(-4 * r() - 2, -2, 6 + r() * 6, 3 + r() * 3); ctx.restore(); }
        ctx.font = `bold ${Math.round(H * 0.22)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = `rgba(180,190,210,${0.12 + 0.06 * Math.sin(t)})`; ctx.fillText('?', cx, cy + H * 0.08); ctx.textAlign = 'left';
      } else {
        for (let i = 0; i < 3; i++) { const q = Math.min(1, Math.max(0, (age - 0.6 - i * 0.25) / 0.6)); if (q <= 0) continue; const x = cx + (i - 1) * 60, y = cy + (i % 2 ? 26 : -20); ctx.globalAlpha = q; ship(ctx, x, y, 2, '#d04040', Math.PI + 0.2, i === 1 ? 'raider' : 'fighter', 0.8); ctx.globalAlpha = 1; if (q < 1) glow(ctx, x, y, 30 * (1 - q), '255,120,90', 0.7); }
        if (age > 1.2) for (let i = 0; i < 4; i++) { const p = ((t * 1.8 + i * 0.27) % 1); const x0 = cx + (i % 3 - 1) * 60, y0 = cy, x = x0 + (sx - x0) * p, y = y0 + (sy - y0) * p; ctx.fillStyle = 'rgba(255,120,90,0.9)'; ctx.fillRect(x, y, 6, 2); }
      }
    },
    // Vorboten: vom Rand der Galaxis rollen violette Wellen heran, Welten verstummen
    omen(ctx, W, H, t, pl, o) {
      const kind = o.kind || 'static';
      space(ctx, W, H, t, 881, ['150,80,220', '40,20,80', '200,120,255']);
      const ex = W * 1.05, ey = H * 0.4;
      for (let i = 0; i < 7; i++) { const q = ((t * 0.18 + i / 7) % 1); ctx.strokeStyle = `rgba(190,130,255,${0.5 * (1 - q)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, q * W * 1.1, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke(); }
      glow(ctx, ex, ey, H * 0.6, '170,110,255', 0.35);
      const r = rnd(3); for (let i = 0; i < 5; i++) { const x = W * (0.1 + r() * 0.55), y = H * (0.25 + r() * 0.55), rad = 8 + r() * 14; const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 1, x, y, rad); g.addColorStop(0, '#9fb7d8'); g.addColorStop(1, '#1a2238'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
        if (kind === 'silent') { const a = 0.4 + 0.4 * Math.sin(t * 2 + i); ctx.strokeStyle = `rgba(200,150,255,${a})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke(); } }
      if (kind === 'static') { for (let y = 0; y < H; y += 2) { if (Math.random() < 0.25) { ctx.fillStyle = `rgba(200,180,255,${Math.random() * 0.12})`; ctx.fillRect(0, y, W, 1); } } }
      if (kind === 'whisper') { const rr = rnd(4); for (let i = 0; i < 20; i++) { const q = (t * 0.2 + rr()) % 1; glyph(ctx, W * (1 - q * 1.1), H * (0.15 + rr() * 0.7), 6 + rr() * 5, 0.6 * Math.sin(q * Math.PI), 960 + i); } }
      // schemenhafte Gestalten am Horizont
      for (let i = 0; i < 4; i++) { const x = W * (0.72 + i * 0.07), y = H * 0.95, h = H * (0.22 + 0.03 * Math.sin(t + i)); ctx.fillStyle = `rgba(20,10,40,${0.7})`; ctx.beginPath(); ctx.ellipse(x, y - h, h * 0.12, h * 0.14, 0, 0, TAU); ctx.fill(); ctx.fillRect(x - h * 0.1, y - h * 0.88, h * 0.2, h * 0.88); glow(ctx, x, y - h, 10, '200,150,255', 0.5); }
    },
    ithtrader(ctx, W, H, t, pl, o) {
      (DRAW.traders || DRAW.anomaly)(ctx, W, H, t, pl, o);
      glow(ctx, W * 0.5, H * 0.35, 50 + 8 * Math.sin(t * 2), '190,140,255', 0.45);
      glyph(ctx, W * 0.5, H * 0.35, 18, 0.9, 77);
    },
  });
  // Ergebnisbilder mit eigener Szene; alle anderen: Grundbild plus Stimmung (Jubel, Ruhe, Verlust)
  const OUTCOME = {
    pirates_fight_won: (ctx, W, H, t, pl, o) => DRAW.pirates_won(ctx, W, H, t, pl, o),
    pirates_fight_lost: (ctx, W, H, t, pl, o) => DRAW.pirates_lost(ctx, W, H, t, pl, o),
    // Sonde kehrt mit leuchtendem Datenkern zurück, der Wirbel beruhigt sich
    anomaly_probe(ctx, W, H, t, pl, o) {
      DRAW.anomaly(ctx, W, H, t * 0.4, pl, { noProbe: true });
      const sx = W * 0.68 + Math.sin(t * 0.7) * 6, sy = H * 0.42 + Math.cos(t * 0.6) * 4;
      ship(ctx, sx, sy, 2.4, o.color || '#4da3ff', 0, 'scout', 0.8);
      const ox = sx + 34, oy = sy;
      glow(ctx, ox, oy, 46 + 6 * Math.sin(t * 3), '170,240,255', 0.55);
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(t * 0.8); ctx.fillStyle = 'rgba(220,250,255,0.95)'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 0); ctx.lineTo(0, 12); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + t * 0.4, d = 30 + ((t * 30 + i * 13) % 60); ctx.fillStyle = `rgba(190,245,255,${1 - (d - 30) / 60})`; ctx.fillRect(ox + Math.cos(a) * d, oy + Math.sin(a) * d * 0.7, 2, 2); }
    },
    // Signal verloren: die Sonde zerbricht im Wirbel, Störstreifen
    anomaly_probe_lost(ctx, W, H, t, pl, o) {
      DRAW.anomaly(ctx, W, H, t * 1.6, pl, { noProbe: true });
      const cx = W * 0.47, cy = H * 0.5;
      debris(ctx, W, H, t, 21, 12, '#8a96a8', cx + 30, cy - 10, 40 + (o.age || 0) * 12);
      ctx.fillStyle = 'rgba(120,0,40,0.12)'; ctx.fillRect(0, 0, W, H);
      const r = rnd(Math.floor(t * 12)); for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(220,220,255,${0.05 + r() * 0.12})`; ctx.fillRect(0, r() * H, W, 1 + r() * 3); }
      ctx.font = 'bold 13px monospace'; ctx.fillStyle = `rgba(255,120,140,${0.6 + 0.4 * Math.sin(t * 6)})`; ctx.fillText(ST.T('hudSignal') + ' 0 %', W * 0.04, H * 0.14);
    },
  };
  function mood(ctx, W, H, t, tone, age) {
    if (tone === 'good') {
      const cx = W / 2, cy = H * 0.45;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.15); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) { ctx.rotate(TAU / 14); const g = ctx.createLinearGradient(0, 0, W * 0.6, 0); g.addColorStop(0, 'rgba(255,215,120,0.16)'); g.addColorStop(1, 'rgba(255,215,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.6, -18); ctx.lineTo(W * 0.6, 18); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      const r = rnd(77); for (let i = 0; i < 40; i++) { const x = r() * W, sp = 20 + r() * 40, y = H - ((t * sp + r() * H) % (H + 20)); const tw = 0.5 + 0.5 * Math.sin(t * 5 + i); ctx.fillStyle = `rgba(255,${210 + r() * 40},${120 + r() * 100},${0.7 * tw})`; ctx.fillRect(x, y, 2, 2); if (i % 5 === 0) glow(ctx, x, y, 6, '255,220,140', 0.4 * tw); }
      // Konfetti-Funken in den ersten Sekunden
      if (age < 2.5) { const r2 = rnd(5); for (let i = 0; i < 50; i++) { const a = r2() * TAU, v = 80 + r2() * 220, d = v * age, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.7 + 60 * age * age; ctx.fillStyle = ['#ffd36b', '#9fe8ff', '#a6f0bd', '#ffffff'][i % 4]; ctx.globalAlpha = Math.max(0, 1 - age / 2.5); ctx.fillRect(x, y, 3, 2); } ctx.globalAlpha = 1; }
    } else if (tone === 'bad') { ctx.fillStyle = 'rgba(120,10,10,0.12)'; ctx.fillRect(0, 0, W, H); }
    else glow(ctx, W / 2, H * 0.4, W * 0.5, '120,190,255', 0.08);
  }

  // Schwerpunkt aufgestiegen: fünf Säulen der Reichsschwerpunkte, die gewählte lädt sich Stufe für Stufe auf,
  // ein Lichtstrahl schießt nach oben und ihr Sinnbild leuchtet groß auf (bei Abstieg verlischt ein Segment)
  const FOCUS_COL = { war: '226,92,92', science: '79,209,197', trade: '240,180,41', growth: '123,209,90', expansion: '176,126,240' };
  function focusGlyph(ctx, g, x, y, r, rgb, a, t, col) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.fillStyle = `rgba(${rgb},${a})`; ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.lineCap = 'round';
    if (g === 'war') { ctx.restore(); ship(ctx, x, y, r / 9, col || `rgb(${rgb})`, -Math.PI / 2 + Math.sin(t) * 0.05, 'cruiser', 0.6 * a); return; }
    if (g === 'science') { for (let k = 0; k < 3; k++) { ctx.save(); ctx.rotate(k * Math.PI / 3 + t * 0.4); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.38, 0, 0, TAU); ctx.stroke(); ctx.restore(); } ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill(); }
    else if (g === 'trade') { for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(0, r * 0.45 - k * r * 0.42, r * 0.7, r * 0.22, 0, 0, TAU); ctx.globalAlpha = 0.5 + k * 0.25; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); } }
    else if (g === 'growth') { ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, -r * 0.2); ctx.stroke(); for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, r * 0.1); ctx.quadraticCurveTo(sx * r * 0.9, -r * 0.1, sx * r * 0.7, -r * 0.8); ctx.quadraticCurveTo(sx * r * 0.2, -r * 0.5, 0, r * 0.1); ctx.fill(); } }
    else { ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.stroke(); ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      for (let k = 0; k < 4; k++) { const an = k * TAU / 4 + t * 0.6; ctx.beginPath(); ctx.moveTo(Math.cos(an) * r * 0.95, Math.sin(an) * r * 0.95); ctx.lineTo(Math.cos(an) * r * 1.25, Math.sin(an) * r * 1.25); ctx.stroke(); } }
    ctx.restore();
  }
  DRAW.focusup = (ctx, W, H, t, pl, o) => {
    const age = o.age == null ? 9 : o.age, g = o.kind || 'war', st = Math.max(0, Math.min(3, +o.extra || 1)), down = o.from === 'down';
    const order = ['war', 'science', 'trade', 'growth', 'expansion'], rgb = FOCUS_COL[g] || '120,190,255';
    space(ctx, W, H, t, 419, [rgb, '70,90,160', '40,30,80']);
    if (pl) planet(ctx, W * 0.66, H * 1.6, H * 1.0, pl, t);
    const base = H * 0.84, gap = W * 0.115, cx0 = W * 0.66;
    order.forEach((k, i) => {
      const x = cx0 + (i - 2) * gap, me = k === g, c = FOCUS_COL[k];
      const hgt = H * (me ? 0.42 : 0.24), w = me ? 46 : 30, top = base - hgt;
      // Sockel und Säule
      const gr = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      gr.addColorStop(0, 'rgba(20,26,40,0.95)'); gr.addColorStop(0.5, me ? 'rgba(70,82,104,0.95)' : 'rgba(44,52,68,0.9)'); gr.addColorStop(1, 'rgba(14,18,28,0.95)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x - w / 2, base); ctx.lineTo(x - w * 0.38, top); ctx.lineTo(x + w * 0.38, top); ctx.lineTo(x + w / 2, base); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgba(${c},${me ? 0.8 : 0.35})`; ctx.lineWidth = 1.2; ctx.stroke();
      // drei Segmente: die gewählte Säule füllt sich nacheinander (bei Abstieg erlischt das oberste)
      for (let j = 0; j < 3; j++) {
        const sy = base - (j + 0.5) * hgt / 3.3 - 6, on = me ? (down ? (j < st ? 1 : Math.max(0, 1 - (age - 0.8) / 0.8) * (j === st ? 1 : 0)) : clamp((age - 0.4 - j * 0.55) / 0.4) * (j < st ? 1 : 0)) : 0.25;
        ctx.fillStyle = `rgba(${c},${0.15 + 0.75 * on})`; ctx.fillRect(x - w * 0.3, sy - 5, w * 0.6, 10);
        if (me && on > 0.5 && !down) glow(ctx, x, sy, 26, c, 0.25 * on);
      }
      focusGlyph(ctx, k, x, top - (me ? 34 : 20), me ? 18 : 10, c, me ? 1 : 0.45, t, o.color);
    });
    // Lichtstrahl nach oben, sobald das neue Segment voll ist
    const bx = cx0 + (order.indexOf(g) - 2) * gap, ready = down ? 0 : clamp((age - 0.4 - (st - 1) * 0.55 - 0.35) / 0.4);
    if (ready > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createLinearGradient(0, 0, 0, base); bg.addColorStop(0, `rgba(${rgb},0)`); bg.addColorStop(1, `rgba(${rgb},${0.35 * ready})`);
      ctx.fillStyle = bg; ctx.fillRect(bx - 10 - 4 * Math.sin(t * 6), 0, 20 + 8 * Math.sin(t * 6), base - H * 0.42);
      const ringR = ((age * 90) % 140); ctx.strokeStyle = `rgba(${rgb},${0.6 * (1 - ringR / 140) * ready})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(bx, base - H * 0.42 - 34, ringR, ringR * 0.35, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      const r = rnd(31); for (let i = 0; i < 26; i++) { const sp = 30 + r() * 60, y = base - ((t * sp + r() * H) % H), x = bx + (r() - 0.5) * 60; ctx.fillStyle = `rgba(${rgb},${0.7 * ready})`; ctx.fillRect(x, y, 2, 2); }
    }
    if (down) { ctx.fillStyle = 'rgba(40,10,10,0.18)'; ctx.fillRect(0, 0, W, H); }
  };
  // Beförderung: Flotte in Formation, die bisherigen Sterne leuchten, der neue fliegt im Bogen ein und rastet mit Lichtring ein
  const star5 = (ctx, x, y, r, fill, a) => {
    ctx.save(); ctx.globalAlpha = a == null ? 1 : a; ctx.fillStyle = fill; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  DRAW.promo = (ctx, W, H, t, pl, o) => {
    const age = o.age == null ? 9 : o.age, col = o.color || '#4da3ff', crgb = hexRgb(col), n = Math.max(1, Math.min(3, +o.kind || 1)), cls = o.cls || 'cruiser';
    const SH = ST.DATA && ST.DATA.SHIPS, size = (SH && SH[cls] && SH[cls].size) || 2, hs = 3.6 + Math.min(4, size) * 0.7;
    space(ctx, W, H, t, 233, [crgb, '255,210,120', '60,50,110']);
    // Ehrenspalier: Lichtbahnen von unten
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = W * (0.2 + i * 0.15), a = 0.06 + 0.04 * Math.sin(t * 1.5 + i); const g = ctx.createLinearGradient(0, H, 0, 0); g.addColorStop(0, `rgba(255,210,120,${a})`); g.addColorStop(1, 'rgba(255,210,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 30, H); ctx.lineTo(x - 4, 0); ctx.lineTo(x + 4, 0); ctx.lineTo(x + 30, H); ctx.fill(); }
    ctx.restore();
    // Formation: Begleitschiffe links und rechts versetzt, das größte Schiff in der Mitte
    const cx = W * 0.64, cy = H * 0.66 + Math.sin(t * 0.7) * 3;
    const extra = String(o.extra || '').split(',').filter(c => c && SH && SH[c]).slice(0, 4);
    extra.forEach((c, i) => { const side = i % 2 ? 1 : -1, k = 1 + (i >> 1); ship(ctx, cx + side * W * 0.11 * k - 16 * k, cy - 22 * k + Math.sin(t * 0.9 + i) * 2, 2.2, col, 0, c, 0.5); });
    ship(ctx, cx, cy, hs, col, 0, cls, 0.7);
    // Sterne über der Flotte: bisherige leuchten schon, der neue fliegt ein (0,6–1,9 s) und rastet ein
    const sy = H * 0.34, gap = 54, x0 = cx - gap, SR = 19;
    for (let i = 0; i < 3; i++) {
      const x = x0 + i * gap;
      star5(ctx, x, sy, SR, 'rgba(255,255,255,0.12)');
      if (i < n - 1) { glow(ctx, x, sy, 36, '255,210,120', 0.35); star5(ctx, x, sy, SR, '#ffd36b'); }
    }
    const nx = x0 + (n - 1) * gap, p = clamp((age - 0.6) / 1.3), e = 1 - Math.pow(1 - p, 3);
    const fx = W * 0.95 + (nx - W * 0.95) * e, fy = H * 0.9 + (sy - H * 0.9) * e - Math.sin(e * Math.PI) * H * 0.35;
    if (p < 1) {
      for (let k = 1; k <= 8; k++) { const q = Math.max(0, e - k * 0.03); const tx = W * 0.95 + (nx - W * 0.95) * q, ty = H * 0.9 + (sy - H * 0.9) * q - Math.sin(q * Math.PI) * H * 0.35; glow(ctx, tx, ty, 10 - k, '255,220,140', 0.5 * (1 - k / 9) * (p > 0 ? 1 : 0)); }
      if (p > 0) { glow(ctx, fx, fy, 26, '255,220,140', 0.6); star5(ctx, fx, fy, 12 + 4 * e, '#ffe08a', p); }
    } else {
      const lock = age - 1.9;
      glow(ctx, nx, sy, 34 + 6 * Math.sin(t * 4), '255,210,120', 0.5);
      star5(ctx, nx, sy, SR + Math.max(0, 8 - lock * 14), '#ffd36b');
      if (lock < 1.2) { const r = SR + lock * 90; ctx.strokeStyle = `rgba(255,220,140,${0.8 * (1 - lock / 1.2)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(nx, sy, r, 0, TAU); ctx.stroke(); }
      // Funkenregen über der Formation
      const r = rnd(77); for (let i = 0; i < 34; i++) { const sp = 20 + r() * 40, y = (r() * H * 0.6 + (t * sp)) % (H * 0.8), x = cx + (r() - 0.5) * W * 0.6; ctx.fillStyle = `rgba(255,${200 + r() * 50},120,${0.5 * Math.min(1, lock)})`; ctx.fillRect(x, y, 2, 2); }
    }
  };
  // ---------- Heimatwelt-Epoche ----------
  // Kammer unter der Hauptstadt: 0 versiegeltes Tor, 1 Vorkammer (Sternendecke, Kapseln), 2 Schreibstube (Tafeln), 3 Herz (Sternkarte aus Licht)
  DRAW.chamber = (ctx, W, H, t, pl, o) => {
    const st = +o.kind || 0, age = o.age == null ? 9 : o.age, rgb = '190,150,255';
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b0818'); g.addColorStop(1, '#040308'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Gewölbe aus Stein
    const cx = W * 0.5, top = H * 0.08, base = H * 0.92, aw = W * 0.42;
    ctx.fillStyle = '#17121f'; ctx.beginPath(); ctx.moveTo(cx - aw, base); ctx.lineTo(cx - aw, H * 0.45); ctx.quadraticCurveTo(cx - aw, top, cx, top); ctx.quadraticCurveTo(cx + aw, top, cx + aw, H * 0.45); ctx.lineTo(cx + aw, base); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,160,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    const rr = rnd(77 + st);
    for (let i = 0; i < 26; i++) { const y = H * 0.2 + rr() * H * 0.65, x = cx + (rr() - 0.5) * aw * 1.8; ctx.strokeStyle = 'rgba(70,58,92,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(x, y, 22 + rr() * 26, 10); }
    // Boden
    ctx.fillStyle = '#0c0a12'; ctx.fillRect(0, base, W, H - base);
    const light = clamp(age / 1.6);
    if (st === 0) {
      // Versiegeltes Tor mit glimmenden Rissen
      const dw = W * 0.16, dh = H * 0.62, dx = cx - dw / 2, dy = base - dh;
      ctx.fillStyle = '#231b30'; ctx.fillRect(dx, dy, dw, dh); ctx.strokeStyle = 'rgba(160,130,210,0.6)'; ctx.strokeRect(dx, dy, dw, dh);
      ctx.strokeStyle = `rgba(${rgb},${0.4 + 0.5 * light * (0.7 + 0.3 * Math.sin(t * 3))})`; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(cx, dy + 6); ctx.lineTo(cx - 8, dy + dh * 0.3); ctx.lineTo(cx + 6, dy + dh * 0.5); ctx.lineTo(cx - 4, dy + dh * 0.8); ctx.lineTo(cx + 2, base); ctx.stroke();
      glow(ctx, cx, dy + dh * 0.45, dw * 1.4, rgb, 0.25 * light);
      for (const sx of [-1, 1]) { person(ctx, cx + sx * W * 0.2, base, H * 0.32, '#05040a', sx * 0.04); glow(ctx, cx + sx * W * 0.2 + sx * 10, base - H * 0.22, 26, '255,210,140', 0.6); }
    } else if (st === 1) {
      // Sternendecke und Regale voller Kapseln
      const r = rnd(311);
      for (let i = 0; i < 60; i++) { const a = r() * Math.PI, d = r(), x = cx + Math.cos(a) * aw * 0.9 * d, y = top + 12 + (1 - Math.sin(a)) * H * 0.05 + d * H * 0.25; ctx.fillStyle = `rgba(220,210,255,${(0.3 + 0.7 * r()) * light * (0.6 + 0.4 * Math.sin(t * 2 + i))})`; ctx.fillRect(x, y, 2, 2); }
      ctx.strokeStyle = `rgba(${rgb},${0.35 * light})`; ctx.beginPath(); const rp = rnd(19); for (let i = 0; i < 6; i++) { const x = cx + (rp() - 0.5) * aw * 1.4, y = top + 20 + rp() * H * 0.22; ctx[i ? 'lineTo' : 'moveTo'](x, y); } ctx.stroke();
      for (const sx of [-1, 1]) for (let row = 0; row < 3; row++) { const y = base - 20 - row * 28, x0 = cx + sx * aw * 0.55 - 50; ctx.fillStyle = '#2a2236'; ctx.fillRect(x0, y, 100, 4); for (let k = 0; k < 6; k++) { ctx.fillStyle = `rgba(150,230,170,${0.35 + 0.4 * Math.sin(t * 1.5 + k + row)})`; ctx.fillRect(x0 + 6 + k * 16, y - 14, 8, 14); } }
      person(ctx, cx, base, H * 0.3, '#05040a', 0.05);
    } else if (st === 2) {
      // Tafeln mit Zeichen, die nacheinander aufleuchten
      for (let i = 0; i < 5; i++) {
        const x = cx + (i - 2) * W * 0.13, y = H * 0.32, w = W * 0.09, h = H * 0.42, on = clamp((age - 0.3 - i * 0.35) / 0.4);
        ctx.fillStyle = '#211a2c'; ctx.fillRect(x - w / 2, y, w, h); ctx.strokeStyle = 'rgba(140,110,190,0.5)'; ctx.strokeRect(x - w / 2, y, w, h);
        const r = rnd(500 + i); ctx.strokeStyle = `rgba(${rgb},${0.15 + 0.75 * on})`; ctx.lineWidth = 1.5;
        for (let k = 0; k < 7; k++) { const yy = y + 10 + k * (h - 20) / 7; ctx.beginPath(); ctx.moveTo(x - w * 0.32, yy); for (let j = 1; j < 5; j++) ctx.lineTo(x - w * 0.32 + j * w * 0.16, yy + (r() - 0.5) * 8); ctx.stroke(); }
        if (on > 0) glow(ctx, x, y + h / 2, w, rgb, 0.18 * on);
      }
      person(ctx, cx - W * 0.3, base, H * 0.3, '#05040a', -0.05); person(ctx, cx + W * 0.31, base, H * 0.28, '#05040a', 0.08);
    } else {
      // Herz: Sockel mit Sternkarte aus Licht, eine Linie führt vom Heimatstern zu einer nahen Welt
      ctx.fillStyle = '#2a2236'; ctx.fillRect(cx - 34, base - 46, 68, 46); ctx.fillRect(cx - 46, base - 52, 92, 8);
      glow(ctx, cx, base - 120, 150, rgb, 0.3 * light);
      const r = rnd(900), pts = [];
      for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()); pts.push([cx + Math.cos(a) * d * W * 0.2, base - 120 + Math.sin(a) * d * H * 0.26]); }
      for (const [x, y] of pts) { ctx.fillStyle = `rgba(230,220,255,${0.4 * light + 0.3 * Math.sin(t * 2 + x)})`; ctx.fillRect(x - 1, y - 1, 2.4, 2.4); }
      const home = [cx - 14, base - 112], tgt = [cx + W * 0.11, base - 150], k = clamp((age - 0.8) / 1.2);
      glow(ctx, home[0], home[1], 18, '255,220,140', 0.9 * light); ctx.fillStyle = o.color || '#9fd0ff'; ctx.beginPath(); ctx.arc(home[0], home[1], 4, 0, TAU); ctx.fill();
      if (k > 0) { ctx.strokeStyle = 'rgba(255,230,170,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(home[0], home[1]); ctx.lineTo(home[0] + (tgt[0] - home[0]) * k, home[1] + (tgt[1] - home[1]) * k); ctx.stroke(); ctx.setLineDash([]); }
      if (k >= 1) { glow(ctx, tgt[0], tgt[1], 22 + 4 * Math.sin(t * 4), '150,230,170', 0.8); ctx.fillStyle = '#bff5c8'; ctx.beginPath(); ctx.arc(tgt[0], tgt[1], 4, 0, TAU); ctx.fill(); }
      person(ctx, cx - W * 0.22, base, H * 0.3, '#05040a', 0.06);
    }
    // Staub im Lampenlicht
    const rd = rnd(41); for (let i = 0; i < 30; i++) { const x = (rd() * W + t * 6 * (rd() - 0.5)) % W, y = (rd() * H + t * 4) % H; ctx.fillStyle = 'rgba(220,200,255,0.18)'; ctx.fillRect(x, y, 1.5, 1.5); }
  };
  // Fenster ins All (episch): Lichtspalt in der dunklen Kuppel, die Hälften gleiten auseinander, ein Lichtblitz,
  // dahinter das Band der Galaxis; dann bekommen die nahen Sterne nacheinander ihre Namen (data-extra)
  DRAW.window = (ctx, W, H, t, pl, o) => {
    const age = o.age == null ? 12 : o.age, names = String(o.extra || '').split('|').filter(Boolean);
    const open = clamp((age - 1.1) / 2.0), e = 1 - Math.pow(1 - open, 3), burst = clamp((age - 3.0) / 0.25) * (1 - clamp((age - 3.25) / 1.4));
    // Himmel hinter der Kuppel: Band der Galaxis mit langsamem Heranfahren
    const zoom = 1 + 0.06 * clamp((age - 3) / 8);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);
    space(ctx, W, H, t, 733, ['120,160,255', '150,100,220', '60,90,170']);
    const reveal = clamp((age - 2.6) / 1.6);
    if (reveal > 0) {
      ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.rotate(-0.32);
      for (let k = 0; k < 4; k++) { const g = ctx.createLinearGradient(0, -H * 0.22, 0, H * 0.22); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(${['190,170,255', '255,210,170', '150,190,255', '255,240,220'][k]},${(0.10 - k * 0.018) * reveal})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(-W, -H * (0.22 - k * 0.04), W * 2, H * (0.44 - k * 0.08)); }
      const r = rnd(4242); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 520; i++) { const x = (r() - 0.5) * W * 1.8, y = (r() + r() + r() - 1.5) * H * 0.16, b = r(); ctx.fillStyle = `rgba(${b > 0.8 ? '255,220,190' : '210,225,255'},${(0.25 + 0.6 * b) * reveal * (0.75 + 0.25 * Math.sin(t * (1 + b * 3) + i))})`; ctx.fillRect(x, y, b > 0.93 ? 2.2 : 1.2, b > 0.93 ? 2.2 : 1.2); }
      ctx.restore();
    }
    // Sterne mit Namen: Ping, Ring, Linie zur Heimat, Schrift
    const home = { x: W * 0.5, y: H * 0.88 };
    const rr = rnd(99), pts = names.slice(0, 7).map((n, i) => ({ n, x: W * (0.14 + (i % 2 ? 0.42 : 0) + rr() * 0.3), y: H * (0.1 + rr() * 0.38) }));
    pts.forEach((p, i) => {
      const on = clamp((age - 4.0 - i * 0.42) / 0.35); if (on <= 0) return;
      ctx.strokeStyle = `rgba(150,200,255,${0.22 * on})`; ctx.setLineDash([4, 6]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(home.x, home.y); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
      glow(ctx, p.x, p.y, 26, '200,225,255', 0.6 * on);
      const ping = clamp((age - 4.0 - i * 0.42) / 0.9); ctx.strokeStyle = `rgba(170,215,255,${0.9 * (1 - ping)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 6 + ping * 30, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(170,215,255,${0.8 * on})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill();
      ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = `rgba(225,238,255,${on})`; const tw = ctx.measureText(p.n).width, lx = p.x + 13 + tw > W * 0.92 ? p.x - 13 - tw : p.x + 13; ctx.fillText(p.n, lx, p.y + 4);
    });
    // Sternschnuppe
    const sp = (age * 0.37) % 1; if (age > 5 && sp < 0.18) { const k = sp / 0.18, x = W * (0.85 - k * 0.5), y = H * (0.05 + k * 0.25); ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y - 20); ctx.stroke(); }
    ctx.restore();
    // Kuppel: dunkel, mit Lichtspalt, gleitet auseinander
    const cx = W * 0.5, base = H * 1.02, R = H * 0.95, gap = e * W * 0.42;
    for (const sx of [-1, 1]) {
      ctx.save(); ctx.beginPath(); ctx.rect(sx < 0 ? 0 : cx, 0, W / 2, H); ctx.clip(); ctx.translate(sx * gap, 0);
      const g = ctx.createLinearGradient(cx - R, 0, cx + R, 0); g.addColorStop(0, '#0d111e'); g.addColorStop(0.5, '#1e2740'); g.addColorStop(1, '#0b0f1a');
      ctx.fillStyle = g; ctx.fillRect(sx < 0 ? 0 : cx, 0, W / 2, H);
      ctx.strokeStyle = 'rgba(120,150,210,0.22)'; ctx.lineWidth = 1.5;
      for (let j = 1; j < 6; j++) { ctx.beginPath(); ctx.arc(cx, base, R * j / 5, Math.PI, 0); ctx.stroke(); }
      for (let j = 0; j < 9; j++) { const a = Math.PI + j * Math.PI / 8; ctx.beginPath(); ctx.moveTo(cx, base); ctx.lineTo(cx + Math.cos(a) * R * 1.3, base + Math.sin(a) * R * 1.3); ctx.stroke(); }
      ctx.restore();
    }
    // Lichtspalt vor dem Öffnen
    const seam = clamp(age / 1.1) * (1 - open);
    if (seam > 0) { glow(ctx, cx, H * 0.45, H * 0.7, '170,200,255', 0.35 * seam); ctx.fillStyle = `rgba(230,240,255,${0.9 * seam})`; ctx.fillRect(cx - 1.5 - gap, 0, 3 + gap * 2, H); }
    // Teleskop richtet sich auf, Silhouetten der Astronomen
    const ang = -Math.PI / 2 - 0.65 + clamp((age - 1.5) / 2.5) * 0.45, tx = cx, ty = H * 0.9;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang); const tg = ctx.createLinearGradient(0, -12, 0, 12); tg.addColorStop(0, '#9fb4dc'); tg.addColorStop(1, '#4a5a80'); ctx.fillStyle = tg; ctx.fillRect(0, -11, H * 0.62, 22); ctx.fillStyle = '#d8e4ff'; ctx.fillRect(H * 0.6, -14, 14, 28); ctx.restore();
    ctx.fillStyle = '#05070d'; ctx.beginPath(); ctx.moveTo(tx - 40, H); ctx.lineTo(tx - 16, ty - 6); ctx.lineTo(tx + 16, ty - 6); ctx.lineTo(tx + 40, H); ctx.fill();
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, H * 0.96, W, H * 0.04);
    person(ctx, W * 0.24, H * 0.97, H * 0.26, '#05070d', 0.05); person(ctx, W * 0.77, H * 0.97, H * 0.24, '#05070d', -0.08);
    // Lichtblitz beim Öffnen
    if (burst > 0) { ctx.fillStyle = `rgba(235,242,255,${0.85 * burst})`; ctx.fillRect(0, 0, W, H); }
  };
  // Aufbruch ins All: das erste Kolonieschiff steigt über dem Horizont der Heimatwelt auf
  DRAW.liftoff = (ctx, W, H, t, pl, o) => {
    const age = o.age == null ? 9 : o.age;
    space(ctx, W, H, t, 512, ['90,140,230', '60,90,170', '40,30,90']);
    if (pl) planet(ctx, W * 0.5, H * 2.25, H * 1.55, pl, t * 0.3);
    else { ctx.fillStyle = '#1b3550'; ctx.beginPath(); ctx.arc(W * 0.5, H * 2.25, H * 1.55, 0, TAU); ctx.fill(); }
    glow(ctx, W * 0.5, H * 0.75, W * 0.6, '120,180,255', 0.18);
    const k = clamp(age / 3.2), e = 1 - Math.pow(1 - k, 2);
    const x = W * 0.42 + e * W * 0.16, y = H * 0.86 - e * H * 0.62;
    // Abgasspur
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) { const f = i / 26, px = x - (x - W * 0.42) * f * 1.05, py = y + (H * 0.86 - y) * f * 1.05; glow(ctx, px, py, 8 + f * 22, '255,190,120', 0.22 * (1 - f)); }
    ctx.restore();
    ship(ctx, x, y, 2.6, o.color || '#9fd0ff', -Math.PI / 2 + 0.35 - e * 0.2, 'colony', 1);
    // Ehrenrunde der beiden Jäger
    for (const sx of [-1, 1]) { const a = t * 1.3 + (sx > 0 ? Math.PI : 0); ship(ctx, x + Math.cos(a) * 46, y + 30 + Math.sin(a) * 14, 1.1, o.color || '#9fd0ff', -Math.PI / 2 + Math.cos(a) * 0.4, 'fighter', 0.8); }
    if (age < 0.5) { ctx.fillStyle = `rgba(255,240,220,${0.6 * (1 - age / 0.5)})`; ctx.fillRect(0, 0, W, H); }
  };
  // ---------- Prolog ----------
  // Eröffnung: Nachtseite der Heimatwelt mit Stadtlichtern, zwei Jäger steigen aus der Hauptstadt auf
  DRAW.prolog = (ctx, W, H, t, pl, o) => {
    const age = o.age == null ? 9 : o.age, col = o.color || '#9fd0ff';
    space(ctx, W, H, t, 2626, ['70,110,200', '50,40,110', '30,60,120']);
    // Mond oben links
    glow(ctx, W * 0.13, H * 0.2, 46, '200,215,255', 0.25);
    const mg = ctx.createRadialGradient(W * 0.13 - 6, H * 0.2 - 6, 2, W * 0.13, H * 0.2, 16); mg.addColorStop(0, '#e8ecf6'); mg.addColorStop(1, '#5a6278');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(W * 0.13, H * 0.2, 16, 0, TAU); ctx.fill();
    // Planet, nur die Nachtseite
    const px = W * 0.5, py = H * 2.15, pr = H * 1.5;
    glow(ctx, px, py, pr * 1.12, '90,150,255', 0.35);
    planet(ctx, px, py, pr, pl, t * 0.15);
    ctx.save(); ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.clip();
    const ng = ctx.createLinearGradient(W * 0.9, 0, W * 0.1, 0); ng.addColorStop(0, 'rgba(2,4,12,0.55)'); ng.addColorStop(0.35, 'rgba(2,4,12,0.9)'); ng.addColorStop(1, 'rgba(2,4,12,0.96)');
    ctx.fillStyle = ng; ctx.fillRect(0, 0, W, H);
    // Stadtlichter: Haufen um die Hauptstadt, verstreute Siedlungen
    const r = rnd(808), cap = { x: W * 0.42, y: H * 0.9 };
    for (let i = 0; i < 240; i++) {
      const near = i < 120, a = r() * TAU, d = near ? Math.pow(r(), 1.6) * W * 0.09 : r() * W * 0.5;
      const x = (near ? cap.x : W * (0.08 + r() * 0.84)) + Math.cos(a) * d * (near ? 1.4 : 0.25), y = (near ? cap.y : H * (0.8 + r() * 0.2)) + Math.sin(a) * d * 0.22;
      const tw = 0.55 + 0.45 * Math.sin(t * (1 + r() * 2) + i);
      ctx.fillStyle = `rgba(255,${200 + Math.floor(r() * 40)},${120 + Math.floor(r() * 60)},${(near ? 0.85 : 0.45) * tw})`;
      ctx.fillRect(x, y, near ? 1.6 : 1.1, near ? 1.6 : 1.1);
    }
    glow(ctx, cap.x, cap.y, 60, '255,200,130', 0.35);
    ctx.restore();
    // Rand der Atmosphäre
    ctx.strokeStyle = 'rgba(120,180,255,0.55)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(px, py, pr + 1, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    // Leuchtfeuer der Hauptstadt
    const bk = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.fillStyle = `rgba(255,120,90,${0.4 + 0.6 * bk})`; ctx.fillRect(cap.x - 1, cap.y - 18, 2, 18); glow(ctx, cap.x, cap.y - 18, 10, '255,120,90', 0.8 * bk);
    // Zwei Jäger steigen auf: Kurve aus der Stadt nach oben rechts, dann Formationsflug
    const k = clamp((age - 0.6) / 3.6), e = 1 - Math.pow(1 - k, 2.2);
    const path = (f, dx) => ({ x: cap.x + dx + f * W * 0.36 + Math.sin(f * 2.4) * 20, y: cap.y - 10 - f * H * 0.62 + Math.sin(t * 1.4 + dx) * 2 * f });
    for (const [dx, lag] of [[0, 0], [-26, 0.06]]) {
      const f = Math.max(0, e - lag); if (f <= 0) continue;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < 22; i++) { const q = path(Math.max(0, f - i * 0.018), dx); glow(ctx, q.x, q.y, 3 + i * 0.6, '255,190,120', 0.2 * (1 - i / 22)); }
      ctx.restore();
      const p = path(f, dx), p2 = path(Math.min(1, f + 0.01), dx);
      ship(ctx, p.x, p.y, 1.9, col, Math.atan2(p2.y - p.y, p2.x - p.x) || -1.2, 'fighter', 1);
    }
    if (age < 0.6) { ctx.fillStyle = `rgba(0,0,0,${1 - age / 0.6})`; ctx.fillRect(0, 0, W, H); }
  };
  // Krone: goldener Reif mit Zacken, violetten Steinen und eingeritzten Zeichen
  function crownShape(ctx, x, y, s, lit, t) {
    if (lit > 0) glow(ctx, x, y - s * 0.3, s * (2.4 + lit * 1.6), lit > 0.5 ? '255,210,120' : '200,160,255', 0.35 * lit + 0.08);
    const g = ctx.createLinearGradient(x - s, 0, x + s, 0); g.addColorStop(0, '#6a4a18'); g.addColorStop(0.35, '#e8c86a'); g.addColorStop(0.55, '#fff0b8'); g.addColorStop(1, '#7a5a20');
    ctx.fillStyle = g; ctx.strokeStyle = '#3a2808'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - s, y);
    for (let i = 0; i <= 5; i++) { const xx = x - s + i * s * 0.4; ctx.lineTo(xx, y - s * (i % 2 ? 0.55 : 0.95)); if (i < 5) ctx.lineTo(xx + s * 0.2, y - s * 0.45); }
    ctx.lineTo(x + s, y); ctx.quadraticCurveTo(x, y + s * 0.22, x - s, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Band mit Zeichen
    ctx.strokeStyle = `rgba(${lit > 0.2 ? '230,200,255' : '90,60,20'},${0.5 + 0.5 * lit})`; ctx.lineWidth = 1;
    const r = rnd(1717); ctx.beginPath();
    for (let i = 0; i < 9; i++) { const xx = x - s * 0.85 + i * s * 0.21, yy = y - s * 0.16; ctx.moveTo(xx, yy - s * 0.08 * r()); ctx.lineTo(xx + s * 0.08, yy + s * 0.06 * r()); }
    ctx.stroke();
    // Steine
    for (let i = 0; i < 3; i++) { const xx = x - s * 0.6 + i * s * 0.6, yy = y - s * (i === 1 ? 0.62 : 0.42), a = 0.4 + 0.6 * lit * (0.7 + 0.3 * Math.sin(t * 3 + i));
      glow(ctx, xx, yy, s * 0.35, '190,140,255', 0.6 * a); ctx.fillStyle = `rgba(${Math.round(150 + 90 * a)},${Math.round(100 + 90 * a)},255,1)`; ctx.beginPath(); ctx.arc(xx, yy, s * 0.1, 0, TAU); ctx.fill(); }
  }
  // Kopf, Kragen und Schultern bleiben auch beim Knien verbunden.
  function kneeler(c,x,y,h,col,k=0,dir=1) {
    const s=h*(1-.30*k);
    c.save(); c.translate(x,y); c.scale(s*dir,s);
    c.fillStyle=col;
    c.beginPath(); c.moveTo(-.18,0); c.lineTo(-.12,-.43);
    c.quadraticCurveTo(-.21,-.70,-.14,-.738);c.lineTo(-.045,-.78);
    c.lineTo(.047,-.78);c.lineTo(.14,-.738);c.quadraticCurveTo(.19,-.7,.12,-.44);
    c.lineTo(.19+.11*k,0);c.fill();
    c.save();c.translate(0,-.745);c.rotate(.65*k);
    c.fillRect(-.046,-.104,.092,.13);
    c.beginPath();c.ellipse(0,-.142,.081,.106,0,0,TAU);c.fill();
    c.restore();
    c.beginPath();c.moveTo(-.087,-.77);c.lineTo(0,-.71);c.lineTo(.087,-.77);
    c.lineWidth=.009;c.strokeStyle='#826950';c.stroke();
    if(k>0.3){c.fillStyle=col;c.beginPath();c.ellipse(.15,-.039,.18*k,.057,0,0,TAU);c.fill();}
    c.restore();
  }
  function patrolFigure(c,x,y,h,col,lean=0){
    c.save();c.translate(x,y);c.rotate(lean);kneeler(c,0,0,h,col);c.restore();
  }
  // 0–2 Palast, 3 Treppe, 4–6 Übergabe, 7 Fassung, 8 Krönung, 10 Aufstehen.
  DRAW.crown = (ctx, W, H, t, pl, o) => {
    const st = +o.kind || 0, age = o.age == null ? 9 : o.age, rgb = '190,150,255', gold = '255,206,110';
    const g0 = ctx.createLinearGradient(0, 0, 0, H); g0.addColorStop(0, '#0a0716'); g0.addColorStop(1, '#030207'); ctx.fillStyle = g0; ctx.fillRect(0, 0, W, H);
    if (st <= 2) {
      // Schlafzimmer: Fenster mit Nachthimmel und Stadtlichtern, Lampe, Bett, du an der Bettkante
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120e12'); g.addColorStop(1, '#070508'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const wx = W * 0.62, wy = H * 0.1, ww = W * 0.26, wh = H * 0.5;
      const sk = ctx.createLinearGradient(0, wy, 0, wy + wh); sk.addColorStop(0, st === 2 ? '#1a2440' : '#060a1a'); sk.addColorStop(1, st === 2 ? '#4a3a4a' : '#141a30');
      ctx.fillStyle = sk; ctx.fillRect(wx, wy, ww, wh);
      const r = rnd(61); for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * r()})`; ctx.fillRect(wx + r() * ww, wy + r() * wh * 0.6, 1.2, 1.2); }
      for (let i = 0; i < 50; i++) { ctx.fillStyle = `rgba(255,210,140,${0.4 + 0.4 * Math.sin(t + i)})`; ctx.fillRect(wx + r() * ww, wy + wh * (0.8 + r() * 0.18), 1.4, 1.4); }
      ctx.strokeStyle = '#2a2026'; ctx.lineWidth = 6; ctx.strokeRect(wx, wy, ww, wh); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh * 0.45); ctx.lineTo(wx + ww, wy + wh * 0.45); ctx.stroke();
      // Vorhänge
      ctx.fillStyle = '#3a1820'; ctx.fillRect(wx - 26, wy - 8, 24, wh + 30); ctx.fillRect(wx + ww + 2, wy - 8, 24, wh + 30);
      // Lampe: erlischt langsam in 2
      const lamp = st === 2 ? Math.max(0.15, 1 - age / 4) : 0.9 + 0.1 * Math.sin(t * 7);
      const lx = W * 0.16, ly = H * 0.5;
      glow(ctx, lx, ly, W * 0.4, '255,190,120', 0.35 * lamp);
      ctx.fillStyle = '#2a2018'; ctx.fillRect(lx - 4, ly, 8, H * 0.22); ctx.fillStyle = `rgba(255,215,160,${0.6 + 0.4 * lamp})`; ctx.beginPath(); ctx.moveTo(lx - 18, ly); ctx.lineTo(lx + 18, ly); ctx.lineTo(lx + 11, ly - 22); ctx.lineTo(lx - 11, ly - 22); ctx.fill();
      // Bett mit Kopfteil, Decke, Kissen, Gestalt
      const bx = W * 0.24, by = H * 0.62, bw = W * 0.42, bh = H * 0.14;
      ctx.fillStyle = '#2e2018'; ctx.fillRect(bx - 10, by - H * 0.22, 14, H * 0.36);
      ctx.fillStyle = '#3a2a20'; ctx.fillRect(bx, by + bh, bw, H * 0.12);
      const sh = ctx.createLinearGradient(0, by - 10, 0, by + bh); sh.addColorStop(0, `rgba(230,220,205,${0.55 + 0.35 * lamp})`); sh.addColorStop(1, 'rgba(120,110,100,0.9)');
      ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(bx, by + bh); ctx.lineTo(bx, by + 4); ctx.quadraticCurveTo(bx + bw * 0.35, by - 18, bx + bw * 0.6, by - 6); ctx.quadraticCurveTo(bx + bw * 0.85, by + 2, bx + bw, by + 10); ctx.lineTo(bx + bw, by + bh); ctx.fill();
      ctx.fillStyle = `rgba(240,232,220,${0.6 + 0.3 * lamp})`; ctx.beginPath(); ctx.ellipse(bx + 30, by - 4, 30, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d8c0a0'; ctx.beginPath(); ctx.arc(bx + 34, by - 14, 11, 0, TAU); ctx.fill(); ctx.fillStyle = '#dcd8d0'; ctx.beginPath(); ctx.arc(bx + 30, by - 18, 10, Math.PI, TAU); ctx.fill();
      // Hand auf der Decke, deine Silhouette an der Bettkante
      kneeler(ctx, bx + bw * 0.55, by + bh + H * 0.12, H * 0.5, '#0a0708', 0.45, -1);
      if (st === 2) { const k = clamp(age / 3); ctx.fillStyle = `rgba(4,3,6,${0.35 * k})`; ctx.fillRect(0, 0, W, H); }
    } else if (st === 3) {
      // Treppe in den Fels: Stufen in Fluchtpunktperspektive, unten violettes Licht
      const vx = W * 0.5, vy = H * 0.34;
      glow(ctx, vx, vy + 6, W * 0.22, rgb, 0.45 + 0.1 * Math.sin(t * 2));
      ctx.fillStyle = '#120d1c'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(vx - 26, vy - 22); ctx.lineTo(vx - 26, vy + 26); ctx.lineTo(0, H); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(vx + 26, vy - 22); ctx.lineTo(vx + 26, vy + 26); ctx.lineTo(W, H); ctx.fill();
      for (let i = 0; i < 14; i++) { const f = Math.pow(i / 14, 1.7), y = vy + 26 + f * (H - vy - 26), hw = 26 + f * W * 0.5;
        ctx.fillStyle = `rgb(${24 + i * 2},${18 + i * 2},${34 + i * 2})`; ctx.fillRect(vx - hw, y, hw * 2, 4 + f * 14);
        ctx.fillStyle = `rgba(${rgb},${0.18 * (1 - f)})`; ctx.fillRect(vx - hw, y, hw * 2, 1.5); }
      for (let i = 0; i < 5; i++) { const f = i / 5, x = W * 0.08 + f * (vx - 40 - W * 0.08), y = H * 0.18 + f * (vy - H * 0.18) * 0.9; glow(ctx, x, y, 22 - f * 10, '255,210,140', 0.55); ctx.fillStyle = '#ffe2b0'; ctx.fillRect(x - 2, y - 2, 4, 4); }
      ctx.strokeStyle = 'rgba(60,50,40,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(W * 0.08, H * 0.18); ctx.quadraticCurveTo(W * 0.3, H * 0.32, vx - 40, vy + 4); ctx.stroke();
      // Arbeiter an den Wänden, Varo mit Lampe vor dir
      for (const [x, s] of [[0.12, 0.42], [0.2, 0.36], [0.82, 0.4], [0.9, 0.44]]) person(ctx, W * x, H, H * s, '#050309', 0);
      person(ctx, vx + 4, vy + 30, H * 0.13, '#06040b', Math.sin(t * 2.2) * 0.04); glow(ctx, vx + 14, vy + 18, 18, '255,220,150', 0.8 + 0.2 * Math.sin(t * 9));
    } else {
      // Halle: Gewölbe, Wände voller Zeichenreihen, offenes Tor, Sockel
      const cx = W * 0.5, base = H * 0.9, aw = W * 0.47, top = H * 0.04;
      // Wie golden die Zeichen sind: erst violett gedämpft, bei der Berührung Reihe für Reihe golden, danach ganz
      const wake = st < 8 ? 0 : st === 8 ? clamp((age - 0.6) / 2.6) : 1;
      ctx.fillStyle = '#16111f'; ctx.beginPath(); ctx.moveTo(cx - aw, base); ctx.lineTo(cx - aw, H * 0.42); ctx.quadraticCurveTo(cx - aw, top, cx, top); ctx.quadraticCurveTo(cx + aw, top, cx + aw, H * 0.42); ctx.lineTo(cx + aw, base); ctx.closePath(); ctx.fill();
      if (wake > 0) glow(ctx, cx, H * 0.45, W * 0.6, gold, 0.22 * wake);
      const rows = 6;
      for (let row = 0; row < rows; row++) {
        const y = H * (0.2 + row * 0.11), on = clamp(wake * (rows + 1) - (rows - 1 - row) - 0.5);
        for (const sx of [-1, 1]) for (let k = 0; k < 7; k++) {
          const x = cx + sx * (W * 0.12 + k * W * 0.045), seed = row * 31 + k * 7 + (sx > 0 ? 500 : 0);
          if (on < 1) glyph(ctx, x, y, 5.5, (0.18 + 0.06 * Math.sin(t * 1.3 + row)) * (1 - on), seed);
          if (on > 0) { glyph(ctx, x, y, 5.5, on * (0.85 + 0.15 * Math.sin(t * 3 + k + row)), seed, gold); glow(ctx, x, y, 12, gold, 0.25 * on); }
        }
      }
      // Tor hinten: zwei Flügel zur Seite, dahinter Licht (violett, nach der Berührung golden)
      const gw = W * 0.13, gh = H * 0.5, gy = base - gh, lc = wake > 0.5 ? gold : rgb;
      glow(ctx, cx, gy + gh * 0.5, gw * 2.2, lc, 0.35 + 0.3 * wake);
      ctx.fillStyle = `rgba(${lc},${0.5 + 0.3 * wake})`; ctx.fillRect(cx - gw / 2, gy, gw, gh);
      ctx.fillStyle = '#241c32'; ctx.fillRect(cx - gw / 2 - gw * 0.42, gy, gw * 0.42, gh); ctx.fillRect(cx + gw / 2, gy, gw * 0.42, gh);
      ctx.strokeStyle = 'rgba(160,130,210,0.5)'; ctx.strokeRect(cx - gw / 2 - gw * 0.42, gy, gw * 0.42, gh); ctx.strokeRect(cx + gw / 2, gy, gw * 0.42, gh);
      // Lichtstrahl von oben (der Strahl aus dem Gürtel)
      const beam = st === 4 ? 0.25 + 0.1 * Math.sin(t * 2) : 0.12;
      const bg = ctx.createLinearGradient(0, 0, 0, base); bg.addColorStop(0, `rgba(230,210,255,${beam})`); bg.addColorStop(1, 'rgba(230,210,255,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(cx - 6, 0); ctx.lineTo(cx + 6, 0); ctx.lineTo(cx + 40, base); ctx.lineTo(cx - 40, base); ctx.fill();
      ctx.fillStyle = '#0b0912'; ctx.fillRect(0, base, W, H - base);
      ctx.fillStyle = `rgba(${wake > 0 ? gold : rgb},${0.08 + 0.14 * wake})`; ctx.beginPath(); ctx.ellipse(cx, base + 4, W * 0.34, 10, 0, 0, TAU); ctx.fill();
      // Sockel mit einer Fassung in Form der Krone; 5–6 hält Solen die Krone, 7 liegt sie in der Fassung und leuchtet, ab 8 trägst du sie
      const sockX = cx, sockY = base - H * 0.16;
      ctx.fillStyle = '#2a2236'; ctx.fillRect(sockX - 22, sockY, 44, H * 0.16); ctx.fillRect(sockX - 30, sockY - 6, 60, 7);
      if (st < 7) { const a = 0.35 + 0.25 * Math.sin(t * 2.5); glow(ctx, sockX, sockY - 4, 30, rgb, 0.3 * a); ctx.strokeStyle = `rgba(${rgb},${0.5 + 0.4 * a})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sockX - 17, sockY - 3); ctx.lineTo(sockX - 17, sockY - 12); ctx.lineTo(sockX - 9, sockY - 7); ctx.lineTo(sockX, sockY - 15); ctx.lineTo(sockX + 9, sockY - 7); ctx.lineTo(sockX + 17, sockY - 12); ctx.lineTo(sockX + 17, sockY - 3); ctx.stroke(); }
      if (st >= 5) kneeler(ctx, cx, base + 6, H * 0.42, '#05030a', 0);
      if (st === 5 || st === 6) {
        const slide = st===5 ? 0 : clamp(age/1.1);
        crownShape(ctx, cx + (W*0.2-16)*(1-slide), base - H*0.2-30*slide, 11+6*slide, 0.1+0.28*slide, t);
      }
      if (st === 7) { const k = clamp(age / 1.1); crownShape(ctx, sockX, sockY - 8 - 35*(1-k)*(1-k), 17, 0.2 + 0.8 * k, t); glow(ctx, sockX, sockY - 10, 40 + 60 * k, '235,225,255', 0.35 * k + 0.1 * Math.sin(t * 6) * k); }
      if (st >= 8) {
        const up = st===8 ? clamp(age/0.85) : 1;
        crownShape(ctx,cx,sockY-8+(base+6-H*0.42*0.98-sockY+8)*up-28*Math.sin(up*Math.PI),17-4*up,1,t);
      }
      if (st === 8 && age > 0.2 && age < 1.6) { const b = 1 - Math.abs(age - 0.8) / 0.8; ctx.fillStyle = `rgba(255,236,190,${0.45 * clamp(b)})`; ctx.fillRect(0, 0, W, H); }
      // Die anderen: Varo (Lampe), Solen (Robe), Kade, Ratsleute; ab der Berührung sinken sie nacheinander auf die Knie
      const crowd = [[-0.27, 0.34, 'varo'], [0.22, 0.36, 'solen'], [-0.16, 0.37, 'kade'], [-0.38, 0.3, 'c'], [0.34, 0.31, 'c'], [0.42, 0.28, 'c']];
      crowd.forEach(([dx, hs, who], i) => {
        if (st === 4 && who !== 'varo' && who !== 'kade' && who !== 'c') return;
        const delay = who==='solen'? 5 : who==='varo'? 4 : 5-i;
        const kk = st < 8 ? 0 : st === 8 ? clamp((age - 1.35 - delay*0.34)/0.7)
          : st===10 ? 1-clamp((age-i*0.10)/0.85) : 1;
        const x = cx + dx * W, sway = st < 8 ? Math.sin(t * 1.1 + i) * 0.02 : 0;
        if (kk <= 0) patrolFigure(ctx, x, base, H * hs, '#07050c', sway); else kneeler(ctx, x, base, H * hs, '#07050c', kk, dx < 0 ? 1 : -1);
        if (who === 'varo') glow(ctx, x + 14, base - H * hs * (0.6 - 0.2 * kk), 20, '255,220,150', 0.6);
      });
    }
    // Staub im Licht
    const rd = rnd(43), dc = st >= 6 ? '255,225,170' : '220,200,255'; for (let i = 0; i < 36; i++) { const x = (rd() * W + t * 5 * (rd() - 0.5) + W) % W, y = (rd() * H + t * 3) % H; ctx.fillStyle = `rgba(${dc},0.16)`; ctx.fillRect(x, y, 1.5, 1.5); }
  };
  DRAW.raid = (ctx, W, H, t, pl, o) => DRAW.pirates(ctx, W, H, t, pl, o);
  DRAW.phase = (ctx, W, H, t, pl, o) => {
    const kind = o.kind || '', id = kind.split('_')[0];
    const k = clamp((o.age || 0) / (LONG[kind] || 2.3));
    const gone = kind === 'pirates_fight' ? pirKills(pirForce(o)).filter(([, at]) => k >= at).map(([j]) => j) : [];
    (DRAW[id] || DRAW.anomaly)(ctx, W, H, t, pl, Object.assign({}, o, { noProbe: kind === 'anomaly_probe', gone }));
    PHASE[kind] && PHASE[kind](ctx, W, H, t, k, o);
  };
  DRAW.outcome = (ctx, W, H, t, pl, o) => {
    const kind = o.kind || '', id = kind.split('_')[0];
    if (OUTCOME[kind]) OUTCOME[kind](ctx, W, H, t, pl, o); else (DRAW[id] || DRAW.anomaly)(ctx, W, H, t, pl, o);
    mood(ctx, W, H, t, o.tone, o.age || 0);
    // Wendung: nach kurzer Pause blitzt ein Zeichen auf, golden bei Glück, rot bei Pech
    if (o.tw && (o.age || 0) > 1.2) {
      const k = Math.min(1, ((o.age || 0) - 1.2) / 0.5), x = W * 0.86, y = H * 0.24, rgb = o.tw === 'good' ? '255,214,120' : '255,90,80';
      glow(ctx, x, y, 60 * k + 6 * Math.sin(t * 4), rgb, 0.55 * k);
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.6); ctx.fillStyle = `rgba(${rgb},${k})`; ctx.beginPath();
      for (let j = 0; j < 16; j++) { const a = j / 16 * TAU, r = (j % 2 ? 7 : 20) * k; ctx[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fillText(ST.T(o.tw === 'good' ? 'twGood' : 'twBad').toUpperCase(), x, y + 38); ctx.textAlign = 'left';
    }
    // Aufblitzen beim Umschalten aufs Ergebnis
    const a = o.age || 0; if (a < 0.6) { ctx.fillStyle = o.tone === 'bad' ? `rgba(255,120,90,${0.7 * (1 - a / 0.6)})` : `rgba(255,245,215,${0.8 * (1 - a / 0.6)})`; ctx.fillRect(0, 0, W, H); }
  };

  // ---------- Bilder zu den Fundstücken der Chronik (je Splitter ein Motiv) und Hintergründe für Videobotschaften ----------
  const person = (ctx, x, y, h, col, lean) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(lean || 0); ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(0, -h * 0.88, h * 0.11, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-h * 0.16, 0); ctx.quadraticCurveTo(-h * 0.2, -h * 0.55, -h * 0.08, -h * 0.74); ctx.lineTo(h * 0.08, -h * 0.74); ctx.quadraticCurveTo(h * 0.2, -h * 0.55, h * 0.16, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  const ground = (ctx, W, H, y, col) => { ctx.fillStyle = col || '#0b0816'; ctx.beginPath(); ctx.moveTo(0, H * y); ctx.quadraticCurveTo(W * 0.5, H * (y - 0.08), W, H * y); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill(); };
  const redSun = (ctx, x, y, r, t) => {
    glow(ctx, x, y, r * 2, '255,90,40', 0.45);
    const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r); g.addColorStop(0, '#ffcf8a'); g.addColorStop(0.55, '#e0502a'); g.addColorStop(1, '#5a1208');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.02 * Math.sin(t)), 0, TAU); ctx.fill();
  };
  // Papier oder Schirm mit Rasterlinien (Baupläne, Listen)
  const sheet = (ctx, x, y, w, h, blue) => {
    ctx.fillStyle = blue ? 'rgba(20,50,90,0.85)' : 'rgba(40,30,22,0.9)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = blue ? 'rgba(120,200,255,0.18)' : 'rgba(255,220,170,0.08)'; ctx.lineWidth = 1;
    for (let gx = x; gx <= x + w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke(); }
    for (let gy = y; gy <= y + h; gy += 16) { ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke(); }
    ctx.strokeStyle = blue ? 'rgba(150,215,255,0.7)' : 'rgba(255,220,170,0.4)'; ctx.strokeRect(x, y, w, h);
  };
  const line = (ctx, rgb, a, w, pts) => { ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); };
  const waves = (ctx, x, y, n, rgb, t, spread, a0, a1) => { for (let i = 0; i < n; i++) { const p = (t * 0.35 + i / n) % 1; ctx.strokeStyle = `rgba(${rgb},${0.6 * (1 - p)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 10 + p * spread, a0 == null ? 0 : a0, a1 == null ? TAU : a1); ctx.stroke(); } };
  const IMG = {
    s1_1: (ctx, W, H, t, age, o) => LORE[1](ctx, W, H, t, age, o),
    s1_2(ctx, W, H, t) {
      space(ctx, W, H, t, 811, ['255,110,60', '120,40,60', '90,60,120']);
      redSun(ctx, W * 0.5, H * 0.86, H * 0.42, t); ground(ctx, W, H, 0.84, '#08050c');
      for (let i = 0; i < 9; i++) person(ctx, W * (0.2 + i * 0.075), H * (0.82 - Math.sin(i / 8 * Math.PI) * 0.06), H * (0.16 + (i % 3) * 0.02), '#050308');
      const r = rnd(12); for (let i = 0; i < 12; i++) { const p = (t * 0.06 + r()) % 1, x = W * (0.22 + r() * 0.6) + Math.sin(t + i) * 6, y = H * (0.7 - p * 0.65); glow(ctx, x, y, 7, '255,200,120', 0.8 * (1 - p)); }
    },
    s1_3(ctx, W, H, t, age) {
      ctx.fillStyle = '#100c08'; ctx.fillRect(0, 0, W, H); sheet(ctx, W * 0.2, H * 0.08, W * 0.6, H * 0.84);
      const cx = W * 0.5, cy = H * 0.5, k = Math.min(1, age / 2.5);
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU - Math.PI / 2, L = H * 0.36 * Math.min(1, k * 1.4 - i * 0.05); if (L <= 0) continue; line(ctx, '255,214,160', 0.75, 2, [[cx, cy], [cx + Math.cos(a) * L * 1.5, cy + Math.sin(a) * L]]); glyph(ctx, cx + Math.cos(a) * L * 1.55, cy + Math.sin(a) * L * 1.08, 6, 0.8, 70 + i); }
      glow(ctx, cx, cy, 26 + 3 * Math.sin(t * 3), '255,70,40', 0.9); ctx.fillStyle = '#ff6a40'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, TAU); ctx.fill();
    },
    s2_1(ctx, W, H, t) {
      space(ctx, W, H, t, 821, ['90,180,140', '80,120,200', '60,60,100']);
      const g = ctx.createLinearGradient(0, H * 0.6, 0, H); g.addColorStop(0, '#2a3a2a'); g.addColorStop(1, '#0a120c'); ctx.fillStyle = g; ctx.fillRect(0, H * 0.72, W, H * 0.28);
      for (let i = 0; i < 4; i++) { const x = W * (0.15 + i * 0.25) + Math.sin(t * 0.2 + i) * 14; ctx.fillStyle = 'rgba(70,80,100,0.75)'; ctx.beginPath(); ctx.ellipse(x, H * 0.18, W * 0.16, H * 0.1, 0, 0, TAU); ctx.fill(); }
      const r = rnd(5); ctx.strokeStyle = 'rgba(170,210,255,0.55)'; ctx.lineWidth = 1;
      for (let i = 0; i < 90; i++) { const x = r() * W, sp = 0.6 + r(), y = ((t * 160 * sp + r() * H) % (H * 0.6)) + H * 0.2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12); ctx.stroke(); }
      for (let i = 0; i < 6; i++) { const p = (t * 0.6 + i / 6) % 1; ctx.strokeStyle = `rgba(170,210,255,${0.5 * (1 - p)})`; ctx.beginPath(); ctx.ellipse(W * (0.1 + i * 0.16), H * 0.86, 4 + p * 16, 1 + p * 4, 0, 0, TAU); ctx.stroke(); }
      person(ctx, W * 0.72, H * 0.86, H * 0.2, '#0a0f0b');
    },
    s2_2(ctx, W, H, t, age) {
      space(ctx, W, H, t, 822, ['90,220,140', '40,90,60', '160,120,220']); ground(ctx, W, H, 0.9, '#08100a');
      const k = Math.min(1, age / 4);
      for (let i = 0; i < 9; i++) { const big = i === 4, x = W * (0.1 + i * 0.1), h = H * (big ? 0.75 : 0.22 + (i % 3) * 0.05) * k;
        ctx.strokeStyle = big ? 'rgba(170,255,120,0.9)' : 'rgba(120,230,160,0.7)'; ctx.lineWidth = big ? 4 : 2; ctx.beginPath(); ctx.moveTo(x, H * 0.9);
        for (let y = 0; y <= h; y += 6) ctx.lineTo(x + Math.sin(y * 0.05 + t + i) * (big ? 14 : 5), H * 0.9 - y); ctx.stroke();
        glow(ctx, x + Math.sin(h * 0.05 + t + i) * (big ? 14 : 5), H * 0.9 - h, big ? 22 : 8, big ? '200,255,120' : '120,230,160', 0.8); }
    },
    s2_3(ctx, W, H, t) {
      ctx.fillStyle = '#06101c'; ctx.fillRect(0, 0, W, H); sheet(ctx, W * 0.12, H * 0.1, W * 0.76, H * 0.8, true);
      [[0.36, '120,220,255'], [0.64, '180,160,255']].forEach(([fx, rgb], i) => { const x = W * fx, y = H * 0.5; ctx.strokeStyle = `rgba(${rgb},0.85)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, H * 0.22, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, H * 0.12, 0, TAU); ctx.stroke(); glow(ctx, x, y, 22 + 4 * Math.sin(t * 2 + i * 3), rgb, 0.7); });
      line(ctx, '150,215,255', 0.5, 1.5, [[W * 0.36 + H * 0.22, H * 0.5], [W * 0.64 - H * 0.22, H * 0.5]]);
      const sy = H * (0.1 + ((t * 0.25) % 1) * 0.8); line(ctx, '150,230,255', 0.35, 2, [[W * 0.12, sy], [W * 0.88, sy]]);
    },
    s3_1(ctx, W, H, t) {
      space(ctx, W, H, t, 831, ['170,120,255', '90,80,200', '255,200,140']);
      for (let s = 0; s < 3; s++) { const y0 = H * (0.25 + s * 0.25); for (let l = 0; l < 5; l++) line(ctx, '200,180,255', 0.25, 1, [[W * 0.06, y0 + l * 6 - 12], [W * 0.94, y0 + l * 6 - 12]]); }
      const r = rnd(31); for (let i = 0; i < 60; i++) { const s = i % 3, x = W * (0.08 + (i / 60) * 0.86), y = H * (0.25 + s * 0.25) + (r() - 0.5) * 24, lit = i % 20 === 7; const p = (t * 0.15) % 1, near = Math.abs(i / 60 - p) < 0.04;
        glow(ctx, x, y, lit ? 16 : 6, lit ? '255,214,120' : '200,170,255', lit ? 0.9 : near ? 0.7 : 0.25); ctx.fillStyle = lit ? '#ffd78a' : 'rgba(220,200,255,0.6)'; ctx.beginPath(); ctx.ellipse(x, y, 3.5, 2.6, -0.4, 0, TAU); ctx.fill(); }
    },
    s3_2(ctx, W, H, t) {
      space(ctx, W, H, t, 832, ['170,120,255', '60,50,120', '120,160,255']);
      choirNet(ctx, W, H, t, 55, i => (i === 9 ? 0.85 + 0.15 * Math.sin(t * 3) : 0), () => '200,160,255');
    },
    s3_3(ctx, W, H, t, age) {
      space(ctx, W, H, t, 833, ['170,120,255', '60,50,120', '255,214,120']);
      const vx = W * 0.78, vy = H * 0.4; ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.beginPath(); ctx.arc(vx, vy, H * 0.16, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(255,214,120,${0.5 + 0.3 * Math.sin(t * 3)})`; ctx.setLineDash([5, 6]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(vx, vy, H * 0.18, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      const k = Math.min(1, age / 2), ax = W * 0.18, ay = H * 0.66; glyph(ctx, ax, ay, 22, 0.9, 33);
      line(ctx, '255,214,120', 0.9, 3, [[ax + 26, ay - 8], [ax + 26 + (vx - ax - 26 - H * 0.2) * k, ay - 8 + (vy - ay + 8) * k]]);
    },
    s4_1(ctx, W, H, t) {
      space(ctx, W, H, t, 841, ['200,210,255', '60,60,100', '120,120,180']);
      glow(ctx, W * 1.02, H * 0.4, H * 0.9, '220,230,255', 0.35 + 0.05 * Math.sin(t)); waves(ctx, W * 1.02, H * 0.4, 5, '220,230,255', t * 0.5, W * 0.7, Math.PI * 0.7, Math.PI * 1.3);
      ground(ctx, W, H, 0.82); person(ctx, W * 0.3, H * 0.79, H * 0.24, '#05040a', 0.05);
    },
    s4_2(ctx, W, H, t) {
      const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#0c1016'); g.addColorStop(1, '#141c28'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.beginPath(); ctx.rect(W * 0.5, H * 0.1, W * 0.42, H * 0.62); ctx.clip(); space(ctx, W, H, t, 842, ['200,210,255', '60,60,100', '120,120,180']); glow(ctx, W * 0.95, H * 0.4, H * 0.5, '220,230,255', 0.4); ctx.restore();
      ctx.strokeStyle = '#2a3444'; ctx.lineWidth = 6; ctx.strokeRect(W * 0.5, H * 0.1, W * 0.42, H * 0.62);
      person(ctx, W * 0.42, H * 0.86, H * 0.42, '#06080c', 0.05);
      const y0 = H * 0.9, p = (t * 0.6) % 1; ctx.strokeStyle = 'rgba(120,255,170,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let x = 0; x <= W * 0.4; x += 4) { const q = x / (W * 0.4), b = Math.abs(q - p) < 0.02 ? -10 : 0; x ? ctx.lineTo(W * 0.04 + x, y0 + b) : ctx.moveTo(W * 0.04, y0); } ctx.stroke();
    },
    s4_3(ctx, W, H, t) {
      space(ctx, W, H, t, 843, ['170,140,255', '60,50,120', '220,230,255']);
      const cx = W * 0.5 + Math.sin(t * 40) * 1.2, cy = H * 0.5; glow(ctx, cx, cy, H * 0.4, '200,170,255', 0.4);
      ctx.fillStyle = 'rgba(210,190,255,0.85)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy - H * 0.3); ctx.lineTo(cx + H * 0.1, cy - H * 0.05); ctx.lineTo(cx + H * 0.05, cy + H * 0.28); ctx.lineTo(cx - H * 0.07, cy + H * 0.25); ctx.lineTo(cx - H * 0.11, cy - H * 0.04); ctx.closePath(); ctx.fill(); ctx.stroke();
      waves(ctx, cx, cy, 4, '220,200,255', t * 2, H * 0.45);
      line(ctx, '220,230,255', 0.4, 1, [[cx + H * 0.15, cy], [W * 0.98, cy]]);
    },
    s5_1: (ctx, W, H, t, age) => sisters(ctx, W, H, t, age, 1),
    s5_2: (ctx, W, H, t, age) => sisters(ctx, W, H, t, age, 2),
    s5_3(ctx, W, H, t, age) {
      space(ctx, W, H, t, 853, ['255,200,110', '110,180,255', '90,80,150']);
      const k = Math.min(100, Math.floor(age * 40));
      for (let i = 0; i < k; i++) { const c = i % 10, r = Math.floor(i / 10), x = W * 0.5 + (c - 4.5) * 22 + (i < 51 ? -14 : 14) * 0, y = H * 0.12 + r * H * 0.08, gold = i < 51; glow(ctx, x, y, 9, gold ? '255,200,110' : '120,190,255', 0.7); ctx.fillStyle = gold ? '#ffd27a' : '#8cc6ff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
    },
    s6_1(ctx, W, H, t) {
      space(ctx, W, H, t, 861, ['120,140,255', '40,40,100', '170,120,255']);
      const cx = W * 0.5, cy = H * 0.55; glow(ctx, cx, cy, H * 0.5, '140,170,255', 0.25 + 0.1 * Math.sin(t * 0.7));
      ctx.fillStyle = 'rgba(30,40,70,0.9)'; ctx.strokeStyle = 'rgba(160,190,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy, W * 0.24, H * 0.13, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 2); person(ctx, 0, W * 0.18, W * 0.34, 'rgba(150,180,255,0.45)'); ctx.restore();
      for (let j = 0; j < 12; j++) { const a = j / 12 * TAU + t * 0.08; glyph(ctx, cx + Math.cos(a) * W * 0.32, cy + Math.sin(a) * H * 0.3, 5, 0.6, 600 + j); }
    },
    s6_2(ctx, W, H, t) {
      ctx.fillStyle = '#06101c'; ctx.fillRect(0, 0, W, H); sheet(ctx, W * 0.08, H * 0.1, W * 0.84, H * 0.8, true);
      const xs = [0.25, 0.5, 0.75];
      ctx.save(); ctx.translate(W * xs[0], H * 0.5); ctx.rotate(-Math.PI / 2); person(ctx, 0, H * 0.14, H * 0.28, 'rgba(150,215,255,0.8)'); ctx.restore();
      ctx.strokeStyle = 'rgba(150,215,255,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = -40; x <= 40; x += 2) ctx.lineTo(W * xs[1] + x, H * 0.5 + Math.sin(x * 0.2 + t * 4) * 14); ctx.stroke();
      ctx.beginPath(); ctx.arc(W * xs[2] - 14, H * 0.5, 12, 0, TAU); ctx.moveTo(W * xs[2] - 2, H * 0.5); ctx.lineTo(W * xs[2] + 34, H * 0.5); ctx.lineTo(W * xs[2] + 34, H * 0.5 + 10); ctx.stroke();
      line(ctx, '150,215,255', 0.4, 1, [[W * 0.33, H * 0.5], [W * 0.42, H * 0.5]]); line(ctx, '150,215,255', 0.4, 1, [[W * 0.58, H * 0.5], [W * 0.68, H * 0.5]]);
      glow(ctx, W * 0.5, H * 0.5, 50 + 6 * Math.sin(t * 2), '150,215,255', 0.3);
    },
    s6_3(ctx, W, H, t) {
      ctx.fillStyle = '#0a0705'; ctx.fillRect(0, 0, W, H); sheet(ctx, W * 0.25, H * 0.06, W * 0.5, H * 0.88);
      for (let i = 0; i < 9; i++) { const y = H * (0.16 + i * 0.085), w = W * (0.18 + (i * 37 % 20) / 100); line(ctx, '255,220,170', i === 3 || i === 6 ? 0.9 : 0.45, 3, [[W * 0.3, y], [W * 0.3 + w, y]]); if (i === 3 || i === 6) glow(ctx, W * 0.3 + w / 2, y, w * 0.5, '255,214,120', 0.25); }
      const g = ctx.createLinearGradient(W * 0.55, 0, W * 0.78, 0); g.addColorStop(0, 'rgba(10,7,5,0)'); g.addColorStop(1, 'rgba(10,7,5,1)'); ctx.fillStyle = g; ctx.fillRect(W * 0.55, 0, W * 0.25, H);
      const r = rnd(4); for (let i = 0; i < 30; i++) { const p = (t * 0.3 + r()) % 1, x = W * (0.66 + r() * 0.1), y = H * (0.95 - p * 0.9 - r() * 0.05); glow(ctx, x + Math.sin(t * 3 + i) * 4, y, 5, '255,140,60', 0.9 * (1 - p)); }
    },
    s7_1(ctx, W, H, t) {
      space(ctx, W, H, t, 871, ['150,120,255', '90,200,160', '255,200,140']);
      const ps = [[0.18, 0.6, '#5a8ad8'], [0.5, 0.35, '#c78a5a'], [0.82, 0.62, '#6ab87a']];
      ps.forEach(([x, y, c]) => { const g = ctx.createRadialGradient(W * x - 8, H * y - 8, 2, W * x, H * y, 26); g.addColorStop(0, c); g.addColorStop(1, '#05060c'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W * x, H * y, 26, 0, TAU); ctx.fill(); });
      ctx.strokeStyle = 'rgba(255,220,170,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = W * 0.18; x <= W * 0.82; x += 3) { const q = (x - W * 0.18) / (W * 0.64), y = H * (0.6 - Math.sin(q * Math.PI) * 0.25 + (q > 0.5 ? (q - 0.5) * 0.04 : 0)) + Math.sin(q * 30 - t * 3) * 7; x === W * 0.18 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
    },
    s7_2(ctx, W, H, t) {
      space(ctx, W, H, t, 872, ['90,200,160', '60,90,140', '255,214,120']);
      for (let i = 0; i <= 40; i++) { const x = W * (0.06 + i / 40 * 0.88), a = i * 0.45 + t, y1 = H * 0.5 + Math.sin(a) * H * 0.25, y2 = H * 0.5 - Math.sin(a) * H * 0.25, hl = i === 23;
        line(ctx, hl ? '255,214,120' : '120,220,200', hl ? 0.95 : 0.35, hl ? 3 : 1.5, [[x, y1], [x, y2]]); if (hl) { glow(ctx, x, H * 0.5, 30 + 4 * Math.sin(t * 3), '255,214,120', 0.6); glyph(ctx, x, H * 0.14, 10, 0.9, 72); }
        ctx.fillStyle = '#8ee0d0'; ctx.fillRect(x - 2, y1 - 2, 4, 4); ctx.fillRect(x - 2, y2 - 2, 4, 4); }
    },
    s7_3(ctx, W, H, t) {
      space(ctx, W, H, t, 873, ['255,200,140', '90,200,160', '120,100,200']);
      const cx = W * 0.5, cy = H * 0.52; glow(ctx, cx, cy, H * 0.45, '255,210,150', 0.45 + 0.08 * Math.sin(t * 1.4));
      const g = ctx.createRadialGradient(cx - 8, cy - 10, 2, cx, cy, H * 0.16); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,220,170,0.7)'); g.addColorStop(1, 'rgba(120,200,160,0.4)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, H * 0.11, H * 0.16, 0.3, 0, TAU); ctx.fill();
      const r = rnd(8); for (let i = 0; i < 26; i++) { const p = (t * 0.5 + r()) % 1, x = cx + (r() - 0.5) * W * 0.6; ctx.fillStyle = `rgba(170,210,255,${0.6 * (1 - p)})`; ctx.fillRect(x, H * (0.05 + p * 0.9), 1.5, 6); }
    },
    s8_1(ctx, W, H, t, age) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0a08'); g.addColorStop(1, '#1d140c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const cx = W * 0.5, k = Math.min(1, age / 2.5); ctx.fillStyle = '#2a2018'; ctx.fillRect(cx - W * 0.2, H * 0.12, W * 0.4, H * 0.88);
      ctx.fillStyle = `rgba(255,170,110,${0.3 + 0.5 * k})`; ctx.fillRect(cx - W * 0.08 * k, H * 0.22, W * 0.16 * k, H * 0.78); glow(ctx, cx, H * 0.6, H * 0.5 * k, '255,150,90', 0.4 * k);
      for (let i = 0; i < 6; i++) { const y = H * (0.2 + i * 0.12); ctx.strokeStyle = `rgba(255,190,130,${0.15 + 0.1 * Math.sin(t * 3 + i)})`; ctx.lineWidth = 1; ctx.beginPath(); for (let x = 0; x <= W; x += 6) ctx.lineTo(x, y + Math.sin(x * 0.04 + t * 4 + i) * 3); ctx.stroke(); }
      person(ctx, W * 0.24, H * 0.96, H * 0.3, '#050302'); person(ctx, W * 0.78, H * 0.96, H * 0.28, '#050302');
    },
    s8_2(ctx, W, H, t) {
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#100d0b'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#3a322b'; ctx.fillRect(W * 0.3, H * 0.06, W * 0.4, H * 0.94); ctx.strokeStyle = '#18130f'; ctx.lineWidth = 4; ctx.strokeRect(W * 0.3, H * 0.06, W * 0.4, H * 0.94);
      const r = rnd(66); ctx.strokeStyle = 'rgba(230,215,190,0.55)'; ctx.lineWidth = 1.5;
      for (let row = 0; row < 3; row++) { let x = W * 0.35; const y = H * (0.36 + row * 0.12); while (x < W * 0.64) { const w = 6 + r() * 10; ctx.beginPath(); ctx.moveTo(x, y + r() * 6); ctx.lineTo(x + w * 0.5, y - 6 + r() * 4); ctx.lineTo(x + w, y + r() * 6); ctx.stroke(); x += w + 4; } }
      ctx.fillStyle = `rgba(255,150,90,${0.25 + 0.15 * Math.sin(t * 2)})`; ctx.fillRect(W * 0.3, H * 0.98, W * 0.4, H * 0.02); glow(ctx, W * 0.5, H, W * 0.25, '255,150,90', 0.25);
    },
    s8_3(ctx, W, H, t) {
      space(ctx, W, H, t, 883, ['150,120,255', '60,60,110', '120,200,255']);
      const cx = W * 0.5, cy = H * 0.52, R = H * 0.3, g = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.4, 4, cx, cy, R); g.addColorStop(0, '#7aa0c8'); g.addColorStop(1, '#0a1220');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
      const p = (Math.sin(t * 0.6) + 1) / 2; ctx.save(); ctx.beginPath(); ctx.rect(cx - R - 10, cy - R - 10, (2 * R + 20) * p, 2 * R + 20); ctx.clip();
      space(ctx, W, H, t, 883, ['150,120,255', '60,60,110', '120,200,255']); ctx.restore();
      ctx.strokeStyle = 'rgba(200,180,255,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); for (let y = -R; y <= R; y += 4) ctx.lineTo(cx - R - 10 + (2 * R + 20) * p + Math.sin(y * 0.1 + t * 5) * 4, cy + y); ctx.stroke();
    },
    s9_1(ctx, W, H, t) {
      space(ctx, W, H, t, 891, ['255,214,120', '150,120,255', '90,200,160']); ground(ctx, W, H, 0.8, '#0a0814');
      for (let i = 0; i < 5; i++) { const x = W * (0.15 + i * 0.18), h = H * (0.18 + (i % 2) * 0.1); ctx.fillStyle = '#16102a'; ctx.fillRect(x - 10, H * 0.8 - h, 20, h); waves(ctx, x, H * 0.8 - h, 3, i % 2 ? '255,214,120' : '170,230,200', t + i * 0.3, H * 0.3, Math.PI, TAU); }
    },
    s9_2(ctx, W, H, t) {
      space(ctx, W, H, t, 892, ['255,214,120', '120,160,255', '90,200,160']); ground(ctx, W, H, 0.85);
      [0.2, 0.5, 0.8].forEach((x, i) => { ctx.strokeStyle = '#3a4258'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W * x, H * 0.72, 22, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); line(ctx, '90,100,130', 1, 3, [[W * x, H * 0.72], [W * x, H * 0.86]]); });
      waves(ctx, W * 0.5, H * 0.1, 5, '255,214,120', t * 0.8, H * 0.7, 0, Math.PI);
      glyph(ctx, W * 0.5, H * 0.22, 16, 0.6 + 0.4 * Math.sin(t * 2), 99);
    },
    s9_3(ctx, W, H, t, age, o) { LORE[7](ctx, W, H, t, 9, o); heart(ctx, W * 0.5, H * 0.5, 20 + 2 * Math.sin(t * 2), t, '255,230,190', 0.8); },
  };
  function sisters(ctx, W, H, t, age, who) {
    space(ctx, W, H, t, 850 + who, ['255,200,110', '110,180,255', '90,80,150']);
    glow(ctx, W * 1.05, H * 0.35, H * 0.8, '255,210,140', 0.35); ground(ctx, W, H, 0.82, '#08070e');
    for (let i = 0; i < 6; i++) { const x = W * (0.04 + i * 0.05), h = 14 + (i % 3) * 8; line(ctx, '120,230,160', 0.8, 2, [[x, H * 0.8], [x + Math.sin(t + i) * 3, H * 0.8 - h]]); glow(ctx, x, H * 0.8 - h, 6, '120,230,160', 0.6); }
    const gap = Math.min(1, age / 3) * W * 0.12;
    person(ctx, W * 0.58 + gap, H * 0.8, H * 0.3, who === 1 ? '#3a2a10' : '#1c1608', 0.08); glow(ctx, W * 0.58 + gap, H * 0.55, 26, '255,200,110', who === 1 ? 0.7 : 0.35);
    person(ctx, W * 0.42 - gap * 0.4, H * 0.8, H * 0.3, who === 2 ? '#10223a' : '#0a1420', -0.06); glow(ctx, W * 0.42 - gap * 0.4, H * 0.55, 26, '120,190,255', who === 2 ? 0.7 : 0.35);
  }
  // Hintergrund einer Videobotschaft: Brücke (Kapitän), Labor, Handelsposten, Expeditionsbüro (Dr. Varo)
  const VMBG = {
    bridge(ctx, W, H, t, o) {
      space(ctx, W, H, t, 900 + (+o.from || 0), ['90,140,220', '60,60,120', '170,120,255']);
      glow(ctx, W * 0.85, H * 0.3, H * 0.35, '255,220,170', 0.4);
      ctx.fillStyle = '#0b0f18'; ctx.fillRect(0, H * 0.8, W, H * 0.2); ctx.fillRect(0, 0, W, H * 0.08);
      for (let i = 0; i < 4; i++) ctx.fillRect(W * (0.25 * i) - 4, 0, 8, H);
      for (let i = 0; i < 10; i++) { ctx.fillStyle = `rgba(${i % 3 ? '90,200,255' : '255,180,90'},${0.4 + 0.4 * Math.abs(Math.sin(t * (1 + i * 0.3) + i))})`; ctx.fillRect(W * (0.06 + i * 0.09), H * 0.86, 10, 4); }
    },
    lab(ctx, W, H, t) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a1418'); g.addColorStop(1, '#061012'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let s = 0; s < 3; s++) { const x = W * (0.06 + s * 0.32), y = H * 0.12; ctx.fillStyle = 'rgba(20,60,70,0.7)'; ctx.fillRect(x, y, W * 0.26, H * 0.4); ctx.strokeStyle = 'rgba(95,211,211,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath();
        for (let i = 0; i <= 40; i++) { const xx = x + i / 40 * W * 0.26, yy = y + H * 0.2 + Math.sin(i * 0.5 + t * (2 + s)) * H * 0.08 * Math.sin(i * 0.13 + s); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); }
      for (let i = 0; i < 6; i++) glow(ctx, W * (0.1 + i * 0.16), H * 0.8, 14, '95,211,211', 0.3 + 0.2 * Math.sin(t * 2 + i));
    },
    trade(ctx, W, H, t) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1208'); g.addColorStop(1, '#0a0704'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 7; i++) { const x = W * (0.05 + i * 0.14); glow(ctx, x, H * 0.15, 30, '255,190,90', 0.35 + 0.15 * Math.sin(t * 1.5 + i)); ctx.fillStyle = '#2a1c0c'; ctx.fillRect(x - 24, H * 0.55 + (i % 2) * 10, 48, 40); ctx.strokeStyle = 'rgba(240,192,96,0.4)'; ctx.strokeRect(x - 24, H * 0.55 + (i % 2) * 10, 48, 40); }
    },
    // Grabung: Kammer mit Glyphenwand, Gerüst, flackernden Arbeitslampen, Glut auf dem Sockel und Staub im Licht
    dig(ctx, W, H, t, o) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#140d08'); g.addColorStop(1, '#060403'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1e150e'; ctx.fillRect(W * 0.3, H * 0.1, W * 0.64, H * 0.66);
      const seed = 700 + (+o.from || 0) * 20;
      for (let j = 0; j < 14; j++) glyph(ctx, W * (0.36 + (j % 7) * 0.085), H * (0.24 + Math.floor(j / 7) * 0.26), 9, 0.22 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.3 + j * 0.7)), seed + j);
      ctx.strokeStyle = 'rgba(130,105,70,0.65)'; ctx.lineWidth = 3;
      [0.28, 0.96].forEach(x => { ctx.beginPath(); ctx.moveTo(W * x, H * 0.04); ctx.lineTo(W * x, H); ctx.stroke(); });
      ctx.beginPath(); ctx.moveTo(W * 0.28, H * 0.76); ctx.lineTo(W * 0.96, H * 0.76); ctx.moveTo(W * 0.28, H * 0.08); ctx.lineTo(W * 0.96, H * 0.08); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 4; i++) { const x = W * (0.28 + i * 0.17); ctx.moveTo(x, H * 0.08); ctx.lineTo(x + W * 0.17, H * 0.76); } ctx.stroke();
      [0.42, 0.64, 0.86].forEach((x, i) => { const f = 0.5 + 0.1 * Math.sin(t * 9 + i * 2) + 0.05 * Math.sin(t * 23 + i); glow(ctx, W * x, H * 0.1, H * 0.55, '255,200,120', f * 0.42); ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.arc(W * x, H * 0.1, 3, 0, TAU); ctx.fill(); });
      const px = W * 0.8, py = H * 0.84; ctx.fillStyle = '#2c2016'; ctx.fillRect(px - 24, py - 6, 48, H); ctx.fillStyle = '#3a2a1c'; ctx.fillRect(px - 30, py - 12, 60, 8);
      glow(ctx, px, py - 22, 36, '255,120,60', 0.45 + 0.2 * Math.sin(t * 2)); ctx.fillStyle = `rgba(255,${150 + 40 * Math.sin(t * 3) | 0},90,0.95)`; ctx.beginPath(); ctx.arc(px, py - 22, 7, 0, TAU); ctx.fill();
      const r = rnd(77); for (let i = 0; i < 46; i++) { const sp = 0.4 + r(), x = (r() * W + t * 7 * sp) % W, y = (r() * H * 0.9 + Math.sin(t * 0.7 + i) * 8); ctx.fillStyle = `rgba(255,225,180,${0.1 + 0.22 * r()})`; ctx.fillRect(x, y, 1.6, 1.6); }
      ctx.fillStyle = '#0a0705'; ctx.fillRect(0, H * 0.93, W, H * 0.07);
    },
    // Ratssaal: hohe Fenster mit Abendlicht, Banner in Volksfarbe, Lampen über dem Rednerpult
    council(ctx, W, H, t, o) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#16120c'); g.addColorStop(1, '#080605'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) { const x = W * (0.32 + i * 0.17), w = W * 0.09;
        const wg = ctx.createLinearGradient(0, H * 0.08, 0, H * 0.72); wg.addColorStop(0, 'rgba(255,170,110,0.55)'); wg.addColorStop(1, 'rgba(120,80,160,0.35)'); ctx.fillStyle = wg;
        ctx.beginPath(); ctx.moveTo(x, H * 0.72); ctx.lineTo(x, H * 0.2); ctx.arc(x + w / 2, H * 0.2, w / 2, Math.PI, 0); ctx.lineTo(x + w, H * 0.72); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(40,28,18,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w / 2, H * 0.14); ctx.lineTo(x + w / 2, H * 0.72); ctx.moveTo(x, H * 0.45); ctx.lineTo(x + w, H * 0.45); ctx.stroke();
        for (let k = 0; k < 3; k++) { const sx = x + w * (0.2 + 0.3 * k), sy = H * (0.25 + 0.08 * ((i + k) % 3)); ctx.fillStyle = `rgba(255,240,220,${0.4 + 0.4 * Math.sin(t * 1.5 + i + k)})`; ctx.fillRect(sx, sy, 1.6, 1.6); } }
      const col = o.color || '#4da3ff';
      for (const x of [0.27, 0.98]) { ctx.fillStyle = col; ctx.globalAlpha = 0.55; const sw = Math.sin(t * 0.8 + x * 9) * 3;
        ctx.beginPath(); ctx.moveTo(W * x - 18, H * 0.06); ctx.lineTo(W * x + 18, H * 0.06); ctx.lineTo(W * x + 18 + sw, H * 0.6); ctx.lineTo(W * x + sw, H * 0.52); ctx.lineTo(W * x - 18 + sw, H * 0.6); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
      for (let i = 0; i < 5; i++) glow(ctx, W * (0.34 + i * 0.15), H * 0.06, 40, '255,200,130', 0.25 + 0.08 * Math.sin(t * 3 + i));
      ctx.fillStyle = '#1c140d'; ctx.fillRect(0, H * 0.78, W, H * 0.22); ctx.fillStyle = '#2a1e13'; ctx.fillRect(W * 0.3, H * 0.74, W * 0.7, H * 0.06);
    },
    office(ctx, W, H, t, o) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c0a18'); g.addColorStop(1, '#06050c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const cx = W * 0.5, cy = H * 0.45; glow(ctx, cx, cy, H * 0.45, '170,130,255', 0.25);
      for (let j = 0; j < 9; j++) { const a = j / 9 * TAU + t * 0.15; glyph(ctx, cx + Math.cos(a) * W * 0.3, cy + Math.sin(a) * H * 0.25, 7, 0.4, 400 + j); }
      ctx.fillStyle = 'rgba(40,30,70,0.8)'; ctx.beginPath(); ctx.ellipse(cx, H * 0.9, W * 0.35, H * 0.08, 0, 0, TAU); ctx.fill();
    },
  };
  Object.assign(DRAW, {
    ithimg(ctx, W, H, t, pl, o) { const age = o.age == null ? 9 : o.age; if (IMG[o.kind]) IMG[o.kind](ctx, W, H, t, age, o); else DRAW.splinter(ctx, W, H, t, pl, o); },
    vmbg(ctx, W, H, t, pl, o) { (VMBG[o.kind] || VMBG.office)(ctx, W, H, t, o); },
  });
  // Aufdecken: Bild kommt aus dem Dunkel, leichter Zoom, Scanlinie läuft einmal durch
  function draw(ctx, W, H, id, t, opts) {
    opts = opts || {};
    VAR = opts.v || 0;
    const age = opts.age == null || opts.nofade ? 9 : opts.age;
    const k = Math.min(1, age / 1.4), ease = 1 - Math.pow(1 - k, 3);
    ctx.save();
    const z = 1.08 - 0.08 * ease;
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
    (DRAW[id] || DRAW.anomaly)(ctx, W, H, t, opts.planet, opts);
    ctx.restore();
    vignette(ctx, W, H, 0.6);
    // feine Bildschirmzeilen wie auf einem Sichtschirm
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    if (k < 1) {
      ctx.fillStyle = `rgba(2,4,10,${1 - ease})`; ctx.fillRect(0, 0, W, H);
      const sy = ease * H; const g = ctx.createLinearGradient(0, sy - 30, 0, sy);
      g.addColorStop(0, 'rgba(120,220,255,0)'); g.addColorStop(1, 'rgba(120,220,255,0.55)'); ctx.fillStyle = g; ctx.fillRect(0, sy - 30, W, 30);
    }
  }
  ST.EventScenes = { draw, ids: Object.keys(DRAW), patrol: { space, glow, ship, planet, person:patrolFigure, crownShape, glyph, rnd, orbit:DRAW.prolog, palace:DRAW.crown, vignette } };
})();
