// Ascendis: Glyph Crown – kleine animierte Szenen für Gebäude (Kacheln und Detailansicht)
(function () {
  const SKY = {
    terran: ['#0d2348', '#3a6ea8', '#f0b48a'], ocean: ['#071c3c', '#1d5a96', '#8fd0ff'], desert: ['#2a1630', '#b45a3a', '#ffc17a'],
    ice: ['#0b1d33', '#4d7ea8', '#d8f0ff'], lava: ['#12060a', '#5a1410', '#ff6a2a'], asteroid: ['#03050c', '#0c1226', '#3a4466'],
    gas: ['#1a0e08', '#6a3a1c', '#e6a15a'],
  };
  const GROUND = { terran: '#132216', ocean: '#0d1b26', desert: '#3a2214', ice: '#2a3a4a', lava: '#1a0a08', asteroid: '#1c1b1a', gas: '#24160e' };
  const rnd = seed => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

  let U = 1;
  const G = () => ST.PlanetView.gfx;
  const rod = (ctx, x0, y0, x1, y1, w0, w1, col, cap) => G().rod(ctx, x0, y0, x1, y1, w0, w1, col, 1, cap);
  function metal(ctx, x, y, w, h, sky, dark) {
    // Seitenwand für Tiefe
    const d = Math.min(w * 0.25, 4 * U);
    if (w > 3 * U && h > 3 * U) {
      ctx.fillStyle = dark ? '#0d121c' : '#1a2230';
      ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w + d, y - d * 0.6); ctx.lineTo(x + w + d, y + h - d * 0.6); ctx.lineTo(x + w, y + h); ctx.fill();
      ctx.fillStyle = dark ? '#3a4558' : '#7a889e';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d, y - d * 0.6); ctx.lineTo(x + w + d, y - d * 0.6); ctx.lineTo(x + w, y); ctx.fill();
    }
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, dark ? '#1b2230' : '#3e4a5e'); g.addColorStop(0.35, dark ? '#2e394c' : '#6a7a92'); g.addColorStop(0.7, dark ? '#232c3c' : '#4c5a70'); g.addColorStop(1, '#161c28');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    // Paneelfugen und Nieten
    if (w > 6 * U && h > 6 * U) {
      ctx.strokeStyle = 'rgba(5,8,14,0.35)'; ctx.lineWidth = Math.max(0.5, U * 0.25);
      const pw = Math.max(6 * U, w / Math.max(1, Math.round(w / (9 * U)))), ph = 7 * U;
      ctx.beginPath();
      for (let xx = x + pw; xx < x + w - 1; xx += pw) { ctx.moveTo(xx, y); ctx.lineTo(xx, y + h); }
      for (let yy = y + ph; yy < y + h - 1; yy += ph) { ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); }
      ctx.stroke();
    }
    // Himmelsreflex oben und linke Lichtkante
    ctx.fillStyle = sky; ctx.globalAlpha = 0.3; ctx.fillRect(x, y, w, Math.max(1, Math.min(h * 0.08, 1.5 * U)));
    ctx.globalAlpha = 0.18; ctx.fillRect(x, y, Math.max(1, U * 0.6), h); ctx.globalAlpha = 1;
  }
  function light(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  function windows(ctx, x, y, w, h, t, seed, col) {
    const r = rnd(seed);
    const cols = Math.max(1, Math.floor(w / (3.4 * U))), rows = Math.max(1, Math.floor(h / (4.2 * U)));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const on = r() < 0.55 + 0.15 * Math.sin(t * 0.5 + i + j * 3);
      if (!on) continue;
      ctx.fillStyle = col || 'rgba(255,214,140,0.85)';
      const wx = x + U * 0.6 + i * (w - U) / cols, wy = y + U * 0.6 + j * (h - U) / rows, ww = Math.max(1, (w - U) / cols * 0.55), wh = Math.max(1, (h - U) / rows * 0.5);
      ctx.fillRect(wx, wy, ww, wh); ctx.globalAlpha = 0.25; ctx.fillRect(wx - ww * 0.3, wy - wh * 0.3, ww * 1.6, wh * 1.6); ctx.globalAlpha = 1;
    }
  }

  // u = Skalierung (Breite/100)
  const DRAW = {
    shipyard(ctx, W, H, gy, u, t, sky) {
      const x0 = W * 0.18, x1 = W * 0.82, top = gy - 52 * u;
      metal(ctx, x0, top, 6 * u, gy - top, sky); metal(ctx, x1 - 6 * u, top, 6 * u, gy - top, sky);
      metal(ctx, x0 - 4 * u, top - 5 * u, x1 - x0 + 8 * u, 6 * u, sky);
      for (const [a, b] of [[x0 + 6 * u, x0 + 11 * u], [x1 - 6 * u, x1 - 11 * u]]) {
        for (let k = 0; k < 6; k++) { const yy = top + k * 8 * u; rod(ctx, a, yy, b, yy + 8 * u, 1.3 * u, 1.3 * u, '#6a788e', false); rod(ctx, a, yy + 8 * u, b, yy + 8 * u, 1.1 * u, 1.1 * u, '#5a687e', false); }
        rod(ctx, b, top, b, gy, 1.8 * u, 1.8 * u, '#7a889e', false);
      }
      // Kranlaufkatze mit Seil und Haken
      const cx = x0 + (x1 - x0) * (0.35 + 0.3 * Math.sin(t * 0.4));
      metal(ctx, cx - 5 * u, top + 1 * u, 10 * u, 5 * u, sky); ctx.fillStyle = 'rgba(240,180,41,0.85)'; ctx.fillRect(cx - 5 * u, top + 1 * u, 10 * u, 1.6 * u);
      for (const o of [-1.2, 1.2]) rod(ctx, cx + o * u, top + 6 * u, cx + o * u, gy - 31 * u, 0.7 * u, 0.7 * u, '#a8b2c2', false);
      metal(ctx, cx - 3 * u, gy - 32 * u, 6 * u, 3 * u, sky, true);
      // Schiffsrumpf im Dock
      ctx.save(); ctx.translate(W / 2, gy - 18 * u);
      const hg = ctx.createLinearGradient(0, -12 * u, 0, 12 * u); hg.addColorStop(0, '#9aa8bd'); hg.addColorStop(1, '#3a4558');
      // Triebwerke
      for (const yy of [-4 * u, 4 * u]) rod(ctx, -27 * u, yy, -34 * u, yy, 5 * u, 6 * u, '#5a6678', '#9fd0ff');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(-28 * u, -8 * u); ctx.lineTo(18 * u, -7 * u); ctx.lineTo(34 * u, 0); ctx.lineTo(18 * u, 7 * u); ctx.lineTo(-28 * u, 8 * u); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,22,0.6)'; ctx.lineWidth = Math.max(0.5, 0.4 * u); ctx.stroke();
      // Unterseite dunkler, Paneelfugen, Fensterreihe, Volksstreifen
      ctx.fillStyle = 'rgba(10,14,24,0.35)'; ctx.beginPath(); ctx.moveTo(-28 * u, 2 * u); ctx.lineTo(26 * u, 2 * u); ctx.lineTo(18 * u, 7 * u); ctx.lineTo(-28 * u, 8 * u); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,22,0.35)'; ctx.beginPath(); for (let k = -20; k < 20; k += 7) { ctx.moveTo(k * u, -7 * u); ctx.lineTo(k * u, 7.5 * u); } ctx.stroke();
      ctx.fillStyle = '#4da3ff'; ctx.fillRect(-24 * u, -5 * u, 36 * u, 2 * u);
      ctx.fillStyle = 'rgba(255,225,160,0.9)'; for (let k = 0; k < 8; k++) ctx.fillRect((-20 + k * 4.5) * u, 0, 1.6 * u, 1.2 * u);
      // Brückenaufbau und Geschützturm
      ctx.fillStyle = '#7a889e'; ctx.beginPath(); ctx.moveTo(-18 * u, -7.5 * u); ctx.lineTo(-16 * u, -12 * u); ctx.lineTo(-6 * u, -12 * u); ctx.lineTo(-4 * u, -7.2 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(140,220,255,0.9)'; ctx.fillRect(-14 * u, -11 * u, 7 * u, 1.3 * u);
      G().barrel(ctx, 8 * u, -8.5 * u, 0, 12 * u, 0.6 * u, '#8a96a8', 1);
      const tdg = ctx.createRadialGradient(6 * u, -10 * u, 0.5 * u, 7 * u, -8 * u, 4 * u); tdg.addColorStop(0, '#c8d0dc'); tdg.addColorStop(1, '#4a5668');
      ctx.fillStyle = tdg; ctx.beginPath(); ctx.ellipse(7 * u, -7 * u, 4 * u, 3 * u, 0, Math.PI, 0); ctx.fill();
      // halbfertige Spanten am Heck
      for (let k = 0; k < 3; k++) rod(ctx, (-26 + k * 3) * u, -8 * u, (-26 + k * 3) * u, 8 * u, 0.9 * u, 0.9 * u, '#f0b429', false);
      ctx.restore();
      // Schweißfunken
      if ((t * 3) % 1 < 0.5) { light(ctx, W / 2 + 18 * u * Math.sin(t * 2), gy - 26 * u, 7 * u, 'rgba(180,220,255,A)', 0.9); }
      metal(ctx, 0, gy - 3 * u, W, 3 * u, sky, true);
    },
    farm(ctx, W, H, gy, u, t, sky) {
      [[0.28, 20], [0.55, 26], [0.8, 16]].forEach(([fx, r], i) => {
        const x = W * fx, R = r * u;
        const g = ctx.createRadialGradient(x - R * 0.3, gy - R * 0.6, R * 0.1, x, gy, R);
        g.addColorStop(0, 'rgba(190,255,170,0.55)'); g.addColorStop(0.7, 'rgba(60,160,80,0.35)'); g.addColorStop(1, 'rgba(30,90,50,0.5)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, gy, R, Math.PI, 0); ctx.fill();
        // Pflanzenreihen
        for (let k = -3; k <= 3; k++) { const hh = (5 + 2 * Math.sin(t + k + i)) * u, px = x + k * R * 0.22;
          rod(ctx, px, gy, px, gy - hh * 0.7, 0.8 * u, 0.6 * u, '#3f8a3a', false);
          for (const [dx, dy, rr] of [[0, -hh, 2.2], [-1.3, -hh * 0.6, 1.6], [1.3, -hh * 0.75, 1.7]]) {
            const lg = ctx.createRadialGradient(px + dx * u - 0.6 * u, gy + dy - 0.8 * u, 0.2 * u, px + dx * u, gy + dy, rr * u);
            lg.addColorStop(0, '#b8f0a0'); lg.addColorStop(1, '#2f7a34'); ctx.fillStyle = lg; ctx.beginPath(); ctx.ellipse(px + dx * u, gy + dy, rr * u, rr * 0.75 * u, 0, 0, Math.PI * 2); ctx.fill(); } }
        // Glasrahmen: schattierte Sprossen
        for (const [lw, col] of [[Math.max(1.4, u * 1.3), 'rgba(40,70,60,0.55)'], [Math.max(0.6, u * 0.5), 'rgba(235,255,240,0.75)']]) {
          ctx.strokeStyle = col; ctx.lineWidth = lw; const off = col.startsWith('rgba(40') ? 0.4 * u : 0;
          ctx.beginPath(); ctx.arc(x + off, gy, R, Math.PI, 0); ctx.stroke();
          for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + off, gy, R * k / 4, R, 0, Math.PI, 0); ctx.stroke(); }
          ctx.beginPath(); ctx.ellipse(x + off, gy - R * 0.5, R * 0.87, R * 0.12, 0, Math.PI, 0); ctx.stroke(); }
        light(ctx, x, gy - R * 0.4, R * 1.4, 'rgba(140,255,140,A)', 0.12 + 0.05 * Math.sin(t * 2 + i));
      });
    },
    mine(ctx, W, H, gy, u, t, sky) {
      // Bohrturm
      const x = W * 0.42, top = gy - 62 * u;
      G().truss(ctx, [x - 14 * u, gy], [x - 2.5 * u, top + 3 * u], [x + 14 * u, gy], [x + 2.5 * u, top + 3 * u], 6, Math.max(1.2, 1.7 * u), '#8a98b0', 1);
      metal(ctx, x - 16 * u, gy - 4 * u, 32 * u, 4 * u, sky, true);
      metal(ctx, x - 4 * u, top - 4 * u, 8 * u, 6 * u, sky); ctx.fillStyle = 'rgba(240,180,41,0.9)'; ctx.fillRect(x - 4 * u, top - 4 * u, 8 * u, 1.5 * u);
      G().wheel(ctx, x, top - 6 * u, 3 * u, t * 3, '#c8d0dc', 1);
      light(ctx, x, top - 2 * u, 8 * u, 'rgba(255,80,60,A)', (Math.sin(t * 4) + 1) / 2);
      // Bohrkopf mit Staub
      const bob = Math.sin(t * 6) * 2 * u;
      rod(ctx, x, top + 4 * u, x, gy - 26 * u + bob, 0.7 * u, 0.7 * u, '#a8b2c2', false);
      rod(ctx, x, gy - 26 * u + bob, x, gy + bob, 4 * u, 3.2 * u, '#c0c8d6', '#5a4a3a');
      for (let k = 0; k < 4; k++) rod(ctx, x - 2.6 * u, gy - 22 * u + bob + k * 5 * u, x + 2.6 * u, gy - 20 * u + bob + k * 5 * u, 1 * u, 1 * u, '#8a96a8', false);
      for (let k = 0; k < 6; k++) { const a = t * 2 + k; light(ctx, x + Math.sin(a * 1.7) * 14 * u, gy - ((a * 7) % 14) * u, 5 * u, 'rgba(200,160,110,A)', 0.25); }
      // Erzhalde und Förderband
      ctx.fillStyle = '#7a5a3e'; ctx.beginPath(); ctx.moveTo(W * 0.62, gy); ctx.quadraticCurveTo(W * 0.74, gy - 22 * u, W * 0.88, gy); ctx.fill();
      ctx.fillStyle = '#e0a173'; for (let k = 0; k < 8; k++) ctx.fillRect(W * 0.66 + k * 3 * u, gy - 8 * u - (k % 3) * 3 * u, 2 * u, 2 * u);
      for (const fx of [0.56, 0.68]) { const bx2 = W * fx, by2 = gy - 14 * u - (bx2 - x - 6 * u) / (W * 0.74 - x - 6 * u) * 6 * u; rod(ctx, bx2 - 1.5 * u, gy, bx2 - 0.5 * u, by2 + 1.5 * u, 1.2 * u, 1 * u, '#6a788e', false); rod(ctx, bx2 + 1.5 * u, gy, bx2 + 0.5 * u, by2 + 1.5 * u, 1.2 * u, 1 * u, '#6a788e', false); }
      rod(ctx, x + 6 * u, gy - 14 * u, W * 0.74, gy - 20 * u, 2.6 * u, 2.6 * u, '#3a4558', '#8a96a8');
      for (let k = 0; k <= 8; k++) { const q = k / 8; ctx.fillStyle = '#9aa6b8'; ctx.beginPath(); ctx.arc(x + 6 * u + (W * 0.74 - x - 6 * u) * q, gy - 14 * u - 6 * u * q, 0.8 * u, 0, Math.PI * 2); ctx.fill(); }
      const bx = x + 6 * u + ((t * 20 * u) % ((W * 0.74) - x - 6 * u));
      ctx.fillStyle = '#e0a173'; ctx.fillRect(bx, gy - 17 * u - (bx - x) * 0.02, 3 * u, 2 * u);
    },
    factory(ctx, W, H, gy, u, t, sky) {
      const x = W * 0.16, w = W * 0.62, h = 26 * u;
      metal(ctx, x, gy - h, w, h, sky);
      // Sägezahndach
      ctx.fillStyle = '#2a3446';
      for (let k = 0; k < 5; k++) { const sx = x + k * w / 5; ctx.beginPath(); ctx.moveTo(sx, gy - h); ctx.lineTo(sx + w / 5, gy - h); ctx.lineTo(sx + w / 5, gy - h - 9 * u); ctx.fill(); ctx.fillStyle = 'rgba(255,200,120,0.5)'; ctx.fillRect(sx + w / 5 - 2 * u, gy - h - 8 * u, 1.5 * u, 7 * u); ctx.fillStyle = '#2a3446'; }
      windows(ctx, x + 3 * u, gy - h + 6 * u, w - 6 * u, h - 10 * u, t, 7, 'rgba(255,190,110,0.9)');
      // Schornsteine mit Rauch
      [0.7, 0.8].forEach((fx, i) => {
        const cx = W * fx, top = gy - 58 * u + i * 8 * u;
        metal(ctx, cx, top, 7 * u, gy - top, sky, true);
        ctx.fillStyle = '#ff5a3a'; ctx.fillRect(cx, top + 4 * u, 7 * u, 2 * u);
        for (let k = 0; k < 5; k++) {
          const ph = ((t * 0.35 + k / 5 + i * 0.3) % 1);
          ctx.fillStyle = `rgba(160,160,170,${0.35 * (1 - ph)})`;
          ctx.beginPath(); ctx.arc(cx + 3.5 * u + ph * 16 * u, top - ph * 30 * u, (3 + ph * 8) * u, 0, Math.PI * 2); ctx.fill();
        }
      });
      light(ctx, W * 0.45, gy - h / 2, w * 0.6, 'rgba(255,170,80,A)', 0.1);
    },
    lab(ctx, W, H, gy, u, t, sky) {
      const x = W * 0.42;
      metal(ctx, x - 26 * u, gy - 18 * u, 52 * u, 18 * u, sky);
      windows(ctx, x - 24 * u, gy - 15 * u, 48 * u, 10 * u, t, 3, 'rgba(140,230,255,0.9)');
      const dg = ctx.createRadialGradient(x - 6 * u, gy - 30 * u, 2 * u, x, gy - 18 * u, 22 * u);
      dg.addColorStop(0, '#d6e2f2'); dg.addColorStop(1, '#4a5870');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(x, gy - 18 * u, 20 * u, Math.PI, 0); ctx.fill();
      { const ta = -0.5 + Math.sin(t * 0.3) * 0.25 - Math.PI / 2; ctx.save(); ctx.beginPath(); ctx.arc(x, gy - 18 * u, 20 * u, Math.PI, 0); ctx.clip();
        ctx.fillStyle = 'rgba(10,16,32,0.85)'; ctx.beginPath(); ctx.moveTo(x, gy - 18 * u); ctx.arc(x, gy - 18 * u, 21 * u, ta - 0.22, ta + 0.22); ctx.fill();
        rod(ctx, x + Math.cos(ta) * 4 * u, gy - 18 * u + Math.sin(ta) * 4 * u, x + Math.cos(ta) * 17 * u, gy - 18 * u + Math.sin(ta) * 17 * u, 5 * u, 4 * u, '#c8d0dc', '#203048');
        ctx.restore(); }
      // Antennenschüssel
      const ax = W * 0.75, ay = gy - 34 * u;
      metal(ctx, ax - 5 * u, gy - 5 * u, 10 * u, 5 * u, sky);
      G().truss(ctx, [ax - 3.5 * u, gy - 5 * u], [ax - 1.2 * u, ay + 4 * u], [ax + 3.5 * u, gy - 5 * u], [ax + 1.2 * u, ay + 4 * u], 5, Math.max(1, 1.2 * u), '#8a98b0', 1);
      G().dishShape(ctx, ax, ay, 13 * u, -0.45 + Math.sin(t * 0.6) * 0.35, '#d8e0ec', 1);
      light(ctx, ax, ay - 2 * u, 9 * u, 'rgba(95,211,211,A)', 0.4 + 0.3 * Math.sin(t * 3));
      // Energiekern mit Ringen
      const cx = W * 0.2, cy = gy - 30 * u;
      light(ctx, cx, cy, 16 * u, 'rgba(95,211,211,A)', 0.55);
      ctx.strokeStyle = 'rgba(160,240,255,0.8)'; ctx.lineWidth = Math.max(1, u);
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(cx, cy, 11 * u, 4 * u, t * (0.6 + k * 0.3) + k, 0, Math.PI * 2); ctx.stroke(); }
      rod(ctx, cx, gy, cx, cy + 5 * u, 3 * u, 2 * u, '#7f8ca3', false); metal(ctx, cx - 5 * u, gy - 3 * u, 10 * u, 3 * u, sky, true);
    },
    spaceport(ctx, W, H, gy, u, t, sky) {
      ctx.fillStyle = '#2a3446'; ctx.beginPath(); ctx.ellipse(W * 0.4, gy - 2 * u, 34 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; ctx.fillStyle = (Math.floor(t * 4) % 8) === k ? '#ffe08a' : '#4da3ff'; ctx.fillRect(W * 0.4 + Math.cos(a) * 30 * u - u, gy - 2 * u + Math.sin(a) * 4 * u - u, 2 * u, 2 * u); }
      // Shuttle schwebt
      const sy = gy - 16 * u - (Math.sin(t * 0.8) + 1) * 12 * u;
      ctx.save(); ctx.translate(W * 0.4, sy);
      const sg = ctx.createLinearGradient(0, -6 * u, 0, 6 * u); sg.addColorStop(0, '#e6edf7'); sg.addColorStop(1, '#5a6880');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(-14 * u, 3 * u); ctx.lineTo(-10 * u, -4 * u); ctx.lineTo(10 * u, -4 * u); ctx.lineTo(16 * u, 2 * u); ctx.lineTo(-14 * u, 4 * u); ctx.fill();
      ctx.fillStyle = '#4da3ff'; ctx.fillRect(4 * u, -3 * u, 5 * u, 2 * u);
      ctx.restore();
      light(ctx, W * 0.4, sy + 6 * u, 10 * u, 'rgba(120,200,255,A)', 0.7);
      // Kontrollturm
      const tx = W * 0.78;
      metal(ctx, tx - 3 * u, gy - 48 * u, 6 * u, 48 * u, sky);
      metal(ctx, tx - 10 * u, gy - 56 * u, 20 * u, 9 * u, sky);
      ctx.fillStyle = 'rgba(140,220,255,0.9)'; ctx.fillRect(tx - 9 * u, gy - 54 * u, 18 * u, 3 * u);
      light(ctx, tx, gy - 60 * u, 6 * u, 'rgba(255,80,60,A)', (Math.sin(t * 3) + 1) / 2);
    },
    habitat(ctx, W, H, gy, u, t, sky) {
      [[0.2, 10, 40], [0.33, 13, 62], [0.48, 11, 50], [0.62, 15, 74], [0.78, 10, 44]].forEach(([fx, w, h], i) => {
        const x = W * fx - w * u / 2, top = gy - h * 0.85 * u; h *= 0.85;
        metal(ctx, x, top, w * u, h * u, sky);
        ctx.fillStyle = '#2a3446'; ctx.beginPath(); ctx.arc(x + w * u / 2, top, w * u / 2, Math.PI, 0); ctx.fill();
        windows(ctx, x + u, top + 3 * u, w * u - 2 * u, h * u - 5 * u, t, 11 + i, 'rgba(255,220,150,0.9)');
        if (i === 3) light(ctx, x + w * u / 2, top - 8 * u, 6 * u, 'rgba(255,80,60,A)', (Math.sin(t * 2.5) + 1) / 2);
      });
      rod(ctx, W * 0.2, gy - 26 * u, W * 0.78, gy - 30 * u, 3 * u, 3 * u, '#9ab8d8', false);
      ctx.fillStyle = 'rgba(255,225,160,0.8)'; for (let k = 1; k < 12; k++) { const q = k / 12; ctx.fillRect(W * 0.2 + W * 0.58 * q - 0.6 * u, gy - 26.6 * u - 4 * u * q, 1.2 * u, 0.9 * u); }
      light(ctx, W * 0.5, gy - 30 * u, W * 0.4, 'rgba(255,200,120,A)', 0.08);
    },
    shield(ctx, W, H, gy, u, t, sky) {
      DRAW.habitat(ctx, W, H, gy, u * 0.7, t, sky);
      const R = W * 0.44;
      const g = ctx.createRadialGradient(W / 2, gy, R * 0.6, W / 2, gy, R);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2);
      g.addColorStop(0, 'rgba(90,170,255,0.02)'); g.addColorStop(0.85, `rgba(90,170,255,${0.12 + pulse * 0.08})`); g.addColorStop(1, `rgba(170,220,255,${0.5 + pulse * 0.2})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(W / 2, gy, R, Math.PI, 0); ctx.fill();
      // Wabenmuster
      ctx.strokeStyle = `rgba(170,220,255,${0.18 + pulse * 0.1})`; ctx.lineWidth = Math.max(0.6, 0.6 * u);
      for (let k = 1; k < 6; k++) { ctx.beginPath(); ctx.ellipse(W / 2, gy, R * k / 6, R, 0, Math.PI, 0); ctx.stroke(); }
      for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(W / 2, gy, R, R * k / 4, 0, Math.PI, 0); ctx.stroke(); }
      const hit = (t * 0.7) % 1;
      if (hit < 0.25) light(ctx, W / 2 + R * 0.6 * Math.cos(2.3), gy - R * 0.6 * Math.sin(2.3) * 0.95, 14 * u, 'rgba(200,240,255,A)', 1 - hit * 4);
    },
    battery(ctx, W, H, gy, u, t, sky) {
      const x = W * 0.45;
      // Sockel
      ctx.fillStyle = '#2a3446'; ctx.beginPath(); ctx.moveTo(x - 26 * u, gy); ctx.lineTo(x - 18 * u, gy - 14 * u); ctx.lineTo(x + 18 * u, gy - 14 * u); ctx.lineTo(x + 26 * u, gy); ctx.fill();
      metal(ctx, x - 14 * u, gy - 26 * u, 28 * u, 13 * u, sky);
      const ang = -0.5 - 0.35 * (Math.sin(t * 0.5) + 1) / 2;
      ctx.save(); ctx.translate(x + 4 * u, gy - 22 * u); ctx.rotate(ang);
      for (const yy of [-3.8 * u, 3.4 * u]) G().barrel(ctx, 0, yy, 0, 40 * u, 1.5 * u, '#8a96a8', 1);
      const fire = (t * 0.8) % 1;
      if (fire < 0.08) { light(ctx, 44 * u, 0, 14 * u, 'rgba(255,200,120,A)', 1); ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.fillRect(44 * u, -1 * u, 60 * u, 2 * u); }
      ctx.restore();
      const dg = ctx.createRadialGradient(x - 4 * u, gy - 30 * u, 2 * u, x, gy - 24 * u, 14 * u); dg.addColorStop(0, '#c0c8d6'); dg.addColorStop(1, '#3a4558');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(x, gy - 24 * u, 11 * u, Math.PI, 0); ctx.fill();
      light(ctx, x + 6 * u, gy - 28 * u, 4 * u, 'rgba(255,80,60,A)', 0.9);
    },
    forge(ctx, W, H, gy, u, t, sky) {
      // Reaktorhalle, Kühltürme, Schmiedekern mit Ringen und Blitzen
      metal(ctx, W * 0.12, gy - 24 * u, W * 0.3, 24 * u, sky, true);
      windows(ctx, W * 0.13, gy - 20 * u, W * 0.28, 10 * u, t, 5, 'rgba(140,220,255,0.9)');
      for (const fx of [0.68, 0.82]) {
        const cx = W * fx, g = ctx.createLinearGradient(cx - 9 * u, 0, cx + 9 * u, 0); g.addColorStop(0, '#9aa4b4'); g.addColorStop(0.35, '#d6dce6'); g.addColorStop(1, '#4a5262');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - 10 * u, gy); ctx.quadraticCurveTo(cx - 5 * u, gy - 22 * u, cx - 7 * u, gy - 40 * u); ctx.lineTo(cx + 7 * u, gy - 40 * u); ctx.quadraticCurveTo(cx + 5 * u, gy - 22 * u, cx + 10 * u, gy); ctx.fill();
        for (let k = 0; k < 4; k++) { const ph = (t * 0.25 + k / 4 + fx) % 1; ctx.fillStyle = `rgba(230,236,245,${0.4 * (1 - ph)})`; ctx.beginPath(); ctx.arc(cx + ph * 8 * u, gy - 42 * u - ph * 24 * u, (4 + ph * 8) * u, 0, Math.PI * 2); ctx.fill(); }
      }
      const cx = W * 0.5, top = gy - 58 * u, pulse = 0.6 + 0.4 * Math.sin(t * 3);
      light(ctx, cx, gy - 34 * u, 40 * u, 'rgba(120,200,255,A)', 0.35 * pulse);
      metal(ctx, cx - 10 * u, gy - 8 * u, 20 * u, 8 * u, sky);
      const cg = ctx.createLinearGradient(cx - 5 * u, 0, cx + 5 * u, 0); cg.addColorStop(0, '#e8fbff'); cg.addColorStop(0.5, `rgba(120,200,255,${0.8 + 0.2 * pulse})`); cg.addColorStop(1, '#2a5ab8');
      ctx.fillStyle = cg; ctx.fillRect(cx - 4 * u, top, 8 * u, gy - 8 * u - top);
      for (const yy of [top + 10 * u, top + 24 * u, top + 38 * u]) rod(ctx, cx - 11 * u, yy, cx + 11 * u, yy, 3 * u, 3 * u, '#9aa4b4', false);
      for (const xx of [cx - 9 * u, cx + 9 * u]) rod(ctx, xx, gy - 8 * u, xx, top - 2 * u, 2.2 * u, 2.2 * u, '#7a8494', false);
      metal(ctx, cx - 8 * u, top - 6 * u, 16 * u, 6 * u, sky);
      if ((t * 1.3) % 1 < 0.15) { ctx.strokeStyle = 'rgba(200,240,255,0.9)'; ctx.lineWidth = Math.max(1, 0.8 * u); ctx.beginPath(); ctx.moveTo(cx, top - 6 * u); let x = cx, y = top - 6 * u; for (let k = 0; k < 6; k++) { x += (Math.sin(t * 50 + k * 7) * 6) * u; y -= 5 * u; ctx.lineTo(x, y); } ctx.stroke(); }
    },
    dock(ctx, W, H, gy, u, t, sky) {
      // Zwei offene Hellinge mit Kranbrücke und einem Rumpf im Bau
      for (const [fx, w] of [[0.3, 34], [0.7, 30]]) {
        const cx = W * fx, x0 = cx - w * u / 2, x1 = cx + w * u / 2;
        G().truss(ctx, [x0, gy], [x0, gy - 40 * u], [x0 + 4 * u, gy], [x0 + 4 * u, gy - 40 * u], 8, Math.max(1, 1.1 * u), '#8a96a8', 1);
        G().truss(ctx, [x1 - 4 * u, gy], [x1 - 4 * u, gy - 40 * u], [x1, gy], [x1, gy - 40 * u], 8, Math.max(1, 1.1 * u), '#8a96a8', 1);
        G().truss(ctx, [x0, gy - 40 * u], [x1, gy - 40 * u], [x0, gy - 36 * u], [x1, gy - 36 * u], 10, Math.max(1, 1 * u), '#9aa6b8', 1);
        // Laufkatze und Seil
        const kx = cx + Math.sin(t * 0.5 + fx * 5) * w * 0.3 * u;
        metal(ctx, kx - 3 * u, gy - 38 * u, 6 * u, 4 * u, sky, true);
        rod(ctx, kx, gy - 34 * u, kx, gy - 22 * u, 0.6 * u, 0.6 * u, '#c8d0dc', false);
        // Rumpf
        const hg = ctx.createLinearGradient(0, gy - 18 * u, 0, gy - 6 * u); hg.addColorStop(0, '#c4ccd8'); hg.addColorStop(1, '#3a4558');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(x0 + 6 * u, gy - 8 * u); ctx.lineTo(x0 + 8 * u, gy - 17 * u); ctx.lineTo(x1 - 10 * u, gy - 17 * u); ctx.lineTo(x1 - 5 * u, gy - 12 * u); ctx.lineTo(x1 - 8 * u, gy - 8 * u); ctx.fill();
        ctx.fillStyle = 'rgba(10,16,30,0.6)'; for (let k = 0; k < 4; k++) ctx.fillRect(x0 + (10 + k * 5) * u, gy - 15 * u, 3 * u, 5 * u);
        metal(ctx, x0 + 4 * u, gy - 6 * u, (w - 8) * u, 6 * u, sky, true);
        if ((t * 2 + fx * 3) % 1 < 0.2) light(ctx, x0 + (8 + ((t * 7) % 1) * (w - 16)) * u, gy - 12 * u, 5 * u, 'rgba(160,220,255,A)', 0.9);
      }
    },
    genelab(ctx, W, H, gy, u, t, sky) {
      // Gewächskuppeln mit leuchtenden Pflanzen und ein Labortrakt mit Doppelhelix
      metal(ctx, W * 0.56, gy - 22 * u, W * 0.34, 22 * u, sky);
      windows(ctx, W * 0.57, gy - 19 * u, W * 0.32, 8 * u, t, 21, 'rgba(160,255,200,0.9)');
      for (const [fx, r] of [[0.22, 18], [0.44, 13]]) {
        const cx = W * fx;
        for (let k = 0; k < 7; k++) { const px = cx + (k - 3) * r * 0.26 * u, ph = (6 + (k % 3) * 3 + Math.sin(t + k) * 1.2) * u; rod(ctx, px, gy, px, gy - ph, 1.2 * u, 0.6 * u, '#3fa860', false); light(ctx, px, gy - ph, 3 * u, 'rgba(140,255,170,A)', 0.6); }
        const g = ctx.createRadialGradient(cx - r * 0.4 * u, gy - r * 0.7 * u, 1, cx, gy, r * u);
        g.addColorStop(0, 'rgba(220,255,235,0.35)'); g.addColorStop(0.8, 'rgba(120,220,170,0.12)'); g.addColorStop(1, 'rgba(180,255,210,0.45)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, gy, r * u, Math.PI, 0); ctx.fill();
        for (let k = 1; k < 4; k++) { const a = Math.PI * k / 4; rod(ctx, cx, gy - r * u, cx + Math.cos(Math.PI - a) * r * u, gy - Math.sin(a) * r * u * 0.02, 0.7 * u, 0.7 * u, '#a8b8c8', false); }
      }
      // Helix-Säule
      const hx = W * 0.74, top = gy - 52 * u;
      rod(ctx, hx, gy - 22 * u, hx, top, 2 * u, 1.4 * u, '#7a889e', false);
      for (let k = 0; k < 14; k++) {
        const y = gy - 24 * u - k * 2 * u, a = t * 1.5 + k * 0.6, dx = Math.sin(a) * 5 * u;
        ctx.fillStyle = Math.cos(a) > 0 ? '#e88fc8' : 'rgba(232,143,200,0.4)'; ctx.beginPath(); ctx.arc(hx + dx, y, 1.1 * u, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = Math.cos(a) < 0 ? '#7ef0a4' : 'rgba(126,240,164,0.4)'; ctx.beginPath(); ctx.arc(hx - dx, y, 1.1 * u, 0, Math.PI * 2); ctx.fill();
      }
      light(ctx, hx, gy - 38 * u, 14 * u, 'rgba(232,143,200,A)', 0.25);
    },
    academy(ctx, W, H, gy, u, t, sky) {
      // Säulenhalle mit Kuppel und schwebendem Psi-Kristall
      const cx = W * 0.5;
      ctx.fillStyle = '#2a3446'; ctx.fillRect(cx - 34 * u, gy - 4 * u, 68 * u, 4 * u); ctx.fillRect(cx - 30 * u, gy - 7 * u, 60 * u, 3 * u);
      for (let k = 0; k < 7; k++) { const x = cx - 27 * u + k * 9 * u; rod(ctx, x, gy - 7 * u, x, gy - 26 * u, 3 * u, 2.6 * u, '#c8ccd8', false); }
      metal(ctx, cx - 32 * u, gy - 30 * u, 64 * u, 4 * u, sky);
      const dg = ctx.createRadialGradient(cx - 8 * u, gy - 44 * u, 2 * u, cx, gy - 30 * u, 24 * u); dg.addColorStop(0, '#e6e0f6'); dg.addColorStop(1, '#4a4070');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.ellipse(cx, gy - 30 * u, 22 * u, 16 * u, 0, Math.PI, 0); ctx.fill();
      const py = gy - 58 * u + Math.sin(t * 1.2) * 3 * u, pulse = 0.6 + 0.4 * Math.sin(t * 2.5);
      light(ctx, cx, py, 22 * u, 'rgba(190,140,255,A)', 0.45 * pulse);
      ctx.save(); ctx.translate(cx, py); ctx.rotate(t * 0.6);
      const cg = ctx.createLinearGradient(-5 * u, -8 * u, 5 * u, 8 * u); cg.addColorStop(0, '#f4e8ff'); cg.addColorStop(1, '#8a5ad8');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(0, -9 * u); ctx.lineTo(5 * u, 0); ctx.lineTo(0, 9 * u); ctx.lineTo(-5 * u, 0); ctx.fill(); ctx.restore();
      ctx.strokeStyle = `rgba(210,180,255,${0.25 + 0.2 * pulse})`; ctx.lineWidth = Math.max(0.8, 0.8 * u);
      for (let k = 0; k < 3; k++) { const ph = (t * 0.5 + k / 3) % 1; ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.ellipse(cx, py, (8 + ph * 26) * u, (3 + ph * 8) * u, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    },
    radar(ctx, W, H, gy, u, t, sky) {
      // Antennenfeld: eine große drehbare Schüssel und zwei kleine
      const ax = W * 0.48, ay = gy - 40 * u;
      metal(ctx, ax - 12 * u, gy - 8 * u, 24 * u, 8 * u, sky);
      G().truss(ctx, [ax - 9 * u, gy - 8 * u], [ax - 2 * u, ay + 6 * u], [ax + 9 * u, gy - 8 * u], [ax + 2 * u, ay + 6 * u], 6, Math.max(1, 1.4 * u), '#8a98b0', 1);
      G().dishShape(ctx, ax, ay, 26 * u, -0.3 + Math.sin(t * 0.25) * 0.4, '#dfe6f0', 1);
      rod(ctx, ax, ay, ax + Math.cos(-1.9 + Math.sin(t * 0.25) * 0.4) * 16 * u, ay + Math.sin(-1.9 + Math.sin(t * 0.25) * 0.4) * 16 * u, 1.2 * u, 0.8 * u, '#b8c4d4', false);
      for (const [fx, r] of [[0.16, 9], [0.82, 11]]) { const x = W * fx; rod(ctx, x, gy, x, gy - 14 * u, 2 * u, 1.6 * u, '#7f8ca3', false); G().dishShape(ctx, x, gy - 16 * u, r * u, -0.6 + Math.sin(t * 0.4 + fx * 9) * 0.3, '#cfd8e4', 1); }
      // Peilwellen
      for (let k = 0; k < 3; k++) { const ph = (t * 0.4 + k / 3) % 1; ctx.strokeStyle = `rgba(95,211,211,${0.5 * (1 - ph)})`; ctx.lineWidth = Math.max(1, u); ctx.beginPath(); ctx.arc(ax, ay - 6 * u, (8 + ph * 40) * u, -2.4, -0.8); ctx.stroke(); }
      light(ctx, ax, gy - 60 * u, 4 * u, 'rgba(255,80,60,A)', (Math.sin(t * 3) + 1) / 2);
    },
    jumpgate(ctx, W, H, gy, u, t, sky) {
      // Großer Ring auf zwei Pylonen, im Inneren wirbelt das Sprungfeld
      const cx = W * 0.5, cy = gy - 38 * u, R = 30 * u;
      for (const s of [-1, 1]) { const x = cx + s * 22 * u; G().truss(ctx, [x - 3 * u, gy], [x - 2 * u, cy + 18 * u], [x + 3 * u, gy], [x + 2 * u, cy + 18 * u], 5, Math.max(1, 1.3 * u), '#8a96a8', 1); }
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      fg.addColorStop(0, 'rgba(230,250,255,0.85)'); fg.addColorStop(0.4, 'rgba(120,190,255,0.45)'); fg.addColorStop(1, 'rgba(60,90,200,0.15)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.86, R * 0.86, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(200,235,255,0.55)'; ctx.lineWidth = Math.max(1, 0.9 * u);
      for (let k = 0; k < 5; k++) { const a = t * 1.4 + k * 1.25; ctx.beginPath(); ctx.arc(cx, cy, R * (0.2 + k * 0.13), a, a + 2.2); ctx.stroke(); }
      // Ring mit Spulen
      ctx.lineWidth = 7 * u; ctx.strokeStyle = '#4a5468'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3 * u; ctx.strokeStyle = '#a8b4c6'; ctx.beginPath(); ctx.arc(cx, cy, R - 1.5 * u, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, on = (Math.floor(t * 6) % 10) === k; ctx.fillStyle = on ? '#e8fbff' : '#4da3ff'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 2.2 * u, 0, Math.PI * 2); ctx.fill(); if (on) light(ctx, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 8 * u, 'rgba(160,220,255,A)', 0.8); }
      light(ctx, cx, cy, R * 1.5, 'rgba(120,190,255,A)', 0.18);
    },
    platform(ctx, W, H, gy, u, t, sky) {
      // Orbitalplattform am Himmel, darunter die Bodenverankerung
      const cx = W * 0.5, cy = gy * 0.42 + Math.sin(t * 0.6) * 2 * u;
      metal(ctx, cx - 10 * u, gy - 10 * u, 20 * u, 10 * u, sky, true);
      ctx.strokeStyle = 'rgba(160,220,255,0.25)'; ctx.lineWidth = Math.max(1, u); ctx.setLineDash([3 * u, 3 * u]); ctx.lineDashOffset = -t * 10 * u;
      ctx.beginPath(); ctx.moveTo(cx, gy - 10 * u); ctx.lineTo(cx, cy + 8 * u); ctx.stroke(); ctx.setLineDash([]);
      const hg = ctx.createLinearGradient(0, cy - 6 * u, 0, cy + 8 * u); hg.addColorStop(0, '#d0d8e4'); hg.addColorStop(1, '#3a4558');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(cx - 40 * u, cy); ctx.lineTo(cx - 30 * u, cy - 6 * u); ctx.lineTo(cx + 30 * u, cy - 6 * u); ctx.lineTo(cx + 40 * u, cy); ctx.lineTo(cx + 26 * u, cy + 8 * u); ctx.lineTo(cx - 26 * u, cy + 8 * u); ctx.fill();
      windows(ctx, cx - 24 * u, cy + 1 * u, 48 * u, 4 * u, t, 31, 'rgba(140,220,255,0.9)');
      metal(ctx, cx - 10 * u, cy - 14 * u, 20 * u, 8 * u, sky);
      for (const s of [-1, 1]) {
        const tx = cx + s * 22 * u, ang = -Math.PI / 2 + s * (0.5 + 0.3 * Math.sin(t * 0.5 + s));
        G().barrel(ctx, tx, cy - 7 * u, ang, 16 * u, 1 * u, '#8a96a8', 1);
        const dg = ctx.createRadialGradient(tx - 2 * u, cy - 10 * u, 1, tx, cy - 7 * u, 5 * u); dg.addColorStop(0, '#c0c8d6'); dg.addColorStop(1, '#3a4558');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(tx, cy - 6 * u, 4.5 * u, Math.PI, 0); ctx.fill();
      }
      light(ctx, cx - 40 * u, cy, 4 * u, 'rgba(255,80,60,A)', (Math.sin(t * 3) + 1) / 2);
      light(ctx, cx + 40 * u, cy, 4 * u, 'rgba(120,255,140,A)', (Math.cos(t * 3) + 1) / 2);
      for (const s of [-1, 1]) light(ctx, cx + s * 14 * u, cy + 9 * u, 6 * u, 'rgba(120,200,255,A)', 0.6);
    },
    weather(ctx, W, H, gy, u, t, sky) {
      // Wetterturm mit Ionisationskranz, darüber Wolken und Regen
      const cx = W * 0.46, top = gy - 46 * u;
      ctx.fillStyle = 'rgba(160,200,255,0.35)';
      for (let k = 0; k < 14; k++) { const x = W * 0.1 + ((k * 37 + t * 8) % 80) * W / 100, ph = (t * 1.5 + k * 0.37) % 1; ctx.fillRect(x, gy * 0.3 + ph * (gy * 0.55), Math.max(0.6, 0.5 * u), 4 * u); }
      for (let k = 0; k < 5; k++) { const x = W * (0.15 + k * 0.18) + Math.sin(t * 0.2 + k) * 4 * u, y = gy * 0.26 + (k % 2) * 4 * u; const g = ctx.createRadialGradient(x, y, 1, x, y, 16 * u); g.addColorStop(0, 'rgba(220,230,245,0.55)'); g.addColorStop(1, 'rgba(160,180,210,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 18 * u, 8 * u, 0, 0, Math.PI * 2); ctx.fill(); }
      G().truss(ctx, [cx - 8 * u, gy], [cx - 2.5 * u, top + 6 * u], [cx + 8 * u, gy], [cx + 2.5 * u, top + 6 * u], 9, Math.max(1, 1.3 * u), '#8a96a8', 1);
      for (const yy of [top + 8 * u, top + 2 * u]) rod(ctx, cx - 12 * u, yy, cx + 12 * u, yy, 2.4 * u, 2.4 * u, '#b8c4d4', false);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      light(ctx, cx, top - 4 * u, 14 * u, 'rgba(140,230,255,A)', 0.5 * pulse);
      ctx.fillStyle = '#e8fbff'; ctx.beginPath(); ctx.arc(cx, top - 3 * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
      if ((t * 0.9) % 1 < 0.1) { ctx.strokeStyle = 'rgba(220,245,255,0.9)'; ctx.lineWidth = Math.max(1, 0.7 * u); ctx.beginPath(); let x = cx, y = top - 4 * u; ctx.moveTo(x, y); for (let k = 0; k < 6; k++) { x += Math.sin(t * 40 + k * 3) * 5 * u; y -= 4 * u; ctx.lineTo(x, y); } ctx.stroke(); }
      metal(ctx, W * 0.66, gy - 14 * u, 22 * u, 14 * u, sky); windows(ctx, W * 0.665, gy - 11 * u, 20 * u, 6 * u, t, 41);
    },
    depot(ctx, W, H, gy, u, t, sky) {
      // Lagerhalle: Rundsilos für Erz, Kristallbunker, Containerstapel und ein Portalkran
      for (const [fx, h, r] of [[0.14, 34, 8], [0.27, 40, 9]]) {
        const x = W * fx, g = ctx.createLinearGradient(x - r * u, 0, x + r * u, 0); g.addColorStop(0, '#4e5668'); g.addColorStop(0.4, '#b8c0cc'); g.addColorStop(1, '#2a3040');
        ctx.fillStyle = g; ctx.fillRect(x - r * u, gy - h * u, 2 * r * u, h * u);
        ctx.fillStyle = '#c9d1dc'; ctx.beginPath(); ctx.ellipse(x, gy - h * u, r * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(30,36,48,0.5)'; for (let k = 1; k < 4; k++) ctx.fillRect(x - r * u, gy - h * u * k / 4, 2 * r * u, 1.2 * u);
        const lv = 0.45 + 0.35 * Math.sin(t * 0.5 + fx * 9);
        ctx.fillStyle = 'rgba(224,161,115,0.85)'; ctx.fillRect(x + (r - 2.5) * u, gy - h * u * lv, 1.6 * u, h * u * lv);
      }
      // Kristallbunker mit leuchtendem Inhalt
      const bx = W * 0.42; metal(ctx, bx - 12 * u, gy - 16 * u, 24 * u, 16 * u, sky, true);
      ctx.fillStyle = 'rgba(120,220,255,0.85)'; ctx.fillRect(bx - 9 * u, gy - 12 * u, 18 * u, 3 * u);
      light(ctx, bx, gy - 11 * u, 12 * u, 'rgba(120,220,255,A)', 0.35 + 0.2 * Math.sin(t * 2));
      // Containerstapel
      const cols = ['#c48c46', '#5a96be', '#aa5046', '#7a9a5a'];
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
        const x = W * 0.56 + (i * 13 + row * 6.5) * u, y = gy - (row + 1) * 8 * u;
        ctx.fillStyle = cols[(i + row) % 4]; ctx.fillRect(x, y, 12 * u, 7.5 * u);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let q = 1; q < 4; q++) ctx.fillRect(x + q * 3 * u, y + 0.8 * u, 0.6 * u, 6 * u);
      }
      // Portalkran fährt hin und her
      const cx = W * 0.62 + (Math.sin(t * 0.6) + 1) * 14 * u;
      rod(ctx, W * 0.55, gy - 34 * u, W * 0.95, gy - 34 * u, 2.4 * u, 2.4 * u, '#f0c060', false);
      rod(ctx, W * 0.56, gy, W * 0.56, gy - 34 * u, 2 * u, 2 * u, '#d8a840', false); rod(ctx, W * 0.94, gy, W * 0.94, gy - 34 * u, 2 * u, 2 * u, '#d8a840', false);
      rod(ctx, cx, gy - 34 * u, cx, gy - 26 * u + Math.sin(t * 1.3) * 3 * u, 0.8 * u, 0.8 * u, '#8a94a8', false);
      ctx.fillStyle = '#5a96be'; ctx.fillRect(cx - 6 * u, gy - 26 * u + Math.sin(t * 1.3) * 3 * u, 12 * u, 6 * u);
      light(ctx, W * 0.95, gy - 37 * u, 4 * u, 'rgba(255,80,60,A)', (Math.sin(t * 3) + 1) / 2);
    },
    refinery(ctx, W, H, gy, u, t, sky) {
      // Destillationstürme, Tanks und leuchtende Kristallsilos
      for (const [fx, h, r] of [[0.18, 46, 5], [0.3, 38, 4]]) {
        const x = W * fx; rod(ctx, x, gy, x, gy - h * u, r * 2 * u, r * 1.8 * u, '#9aa4b4', false);
        for (let k = 1; k < 5; k++) rod(ctx, x - r * 1.4 * u, gy - h * u * k / 5, x + r * 1.4 * u, gy - h * u * k / 5, 1.2 * u, 1.2 * u, '#6a7486', false);
        light(ctx, x, gy - h * u - 3 * u, 5 * u, 'rgba(255,180,90,A)', 0.4 + 0.4 * Math.sin(t * 5 + fx * 10));
      }
      rod(ctx, W * 0.18, gy - 30 * u, W * 0.5, gy - 30 * u, 1.6 * u, 1.6 * u, '#7a8494', false);
      for (const fx of [0.52, 0.68]) {
        const x = W * fx, g = ctx.createLinearGradient(x - 8 * u, 0, x + 8 * u, 0); g.addColorStop(0, '#5a6478'); g.addColorStop(0.35, '#c8d0dc'); g.addColorStop(1, '#2e3644');
        ctx.fillStyle = g; ctx.fillRect(x - 8 * u, gy - 24 * u, 16 * u, 24 * u); ctx.beginPath(); ctx.ellipse(x, gy - 24 * u, 8 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
        const lv = 0.5 + 0.4 * Math.sin(t * 0.7 + fx * 8);
        ctx.fillStyle = 'rgba(120,220,255,0.85)'; ctx.fillRect(x - 1.5 * u, gy - 22 * u + (1 - lv) * 18 * u, 3 * u, lv * 18 * u);
      }
      // Kristallhaufen
      for (let k = 0; k < 5; k++) { const x = W * (0.8 + k * 0.03), h = (6 + (k % 3) * 4) * u; ctx.fillStyle = k % 2 ? '#7fe0ff' : '#c8f4ff'; ctx.beginPath(); ctx.moveTo(x - 2.5 * u, gy); ctx.lineTo(x, gy - h); ctx.lineTo(x + 2.5 * u, gy); ctx.fill(); }
      light(ctx, W * 0.86, gy - 6 * u, 14 * u, 'rgba(120,220,255,A)', 0.4);
    },
    arcology(ctx, W, H, gy, u, t, sky) {
      // Eine riesige gestufte Pyramidenstadt mit Gärten und Lichterbändern
      const cx = W * 0.5;
      const levels = 6;
      for (let k = 0; k < levels; k++) {
        const w = (70 - k * 10) * u, y = gy - (k + 1) * 10 * u;
        metal(ctx, cx - w / 2, y, w, 10 * u, sky);
        windows(ctx, cx - w / 2 + u, y + 2 * u, w - 2 * u, 5 * u, t, 51 + k, 'rgba(255,225,160,0.9)');
        ctx.fillStyle = 'rgba(80,170,90,0.75)'; ctx.fillRect(cx - w / 2, y - 1.2 * u, w, 1.4 * u);
      }
      rod(ctx, cx, gy - 60 * u, cx, gy - 80 * u, 2 * u, 0.8 * u, '#c8d0dc', false);
      light(ctx, cx, gy - 80 * u, 5 * u, 'rgba(255,80,60,A)', (Math.sin(t * 2.5) + 1) / 2);
      light(ctx, cx, gy - 30 * u, 50 * u, 'rgba(255,200,120,A)', 0.1);
      // Gleiter umkreisen die Spitze
      for (let k = 0; k < 3; k++) { const a = t * 0.8 + k * 2.1, x = cx + Math.cos(a) * 30 * u, y = gy - 52 * u + Math.sin(a) * 6 * u; ctx.fillStyle = '#e6edf7'; ctx.fillRect(x - 2 * u, y - 0.6 * u, 4 * u, 1.2 * u); light(ctx, x, y, 3 * u, 'rgba(255,240,200,A)', 0.5); }
    },
    beacon(ctx, W, H, gy, u, t, sky) {
      // Schlanker Obelisk, an der Spitze ein pulsierendes Psi-Feuer, Wellen über das Land
      const cx = W * 0.5, top = gy - 64 * u;
      const og = ctx.createLinearGradient(cx - 6 * u, 0, cx + 6 * u, 0); og.addColorStop(0, '#3a3058'); og.addColorStop(0.4, '#9a8cc8'); og.addColorStop(1, '#1e1830');
      ctx.fillStyle = og; ctx.beginPath(); ctx.moveTo(cx - 8 * u, gy); ctx.lineTo(cx - 3 * u, top); ctx.lineTo(cx + 3 * u, top); ctx.lineTo(cx + 8 * u, gy); ctx.fill();
      ctx.fillStyle = 'rgba(210,180,255,0.8)'; for (let k = 1; k < 7; k++) ctx.fillRect(cx - 0.6 * u, gy - k * 9 * u, 1.2 * u, 4 * u);
      metal(ctx, cx - 16 * u, gy - 5 * u, 32 * u, 5 * u, sky, true);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3);
      light(ctx, cx, top - 4 * u, 26 * u, 'rgba(190,140,255,A)', 0.35 + 0.35 * pulse);
      ctx.fillStyle = '#f4e8ff'; ctx.beginPath(); ctx.arc(cx, top - 4 * u, 3.5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = Math.max(1, u);
      for (let k = 0; k < 4; k++) { const ph = (t * 0.35 + k / 4) % 1; ctx.strokeStyle = `rgba(200,160,255,${0.5 * (1 - ph)})`; ctx.beginPath(); ctx.ellipse(cx, top - 4 * u, (6 + ph * 60) * u, (3 + ph * 22) * u, 0, 0, Math.PI * 2); ctx.stroke(); }
    },
    jammer(ctx, W, H, gy, u, t, sky) {
      // Gittermast mit Störantennen und flackernden Störsignalen
      const cx = W * 0.44, top = gy - 62 * u;
      G().truss(ctx, [cx - 9 * u, gy], [cx - 1.5 * u, top], [cx + 9 * u, gy], [cx + 1.5 * u, top], 12, Math.max(1, 1.2 * u), '#8a96a8', 1);
      for (const [yy, w] of [[top + 10 * u, 14], [top + 22 * u, 18], [top + 34 * u, 22]]) { rod(ctx, cx - w * u, yy, cx + w * u, yy, 1.6 * u, 1.6 * u, '#a8b4c6', false); for (const s of [-1, 1]) { rod(ctx, cx + s * w * u, yy, cx + s * w * u, yy + 6 * u, 1.2 * u, 0.8 * u, '#c8d0dc', false); light(ctx, cx + s * w * u, yy + 6 * u, 3 * u, 'rgba(255,90,90,A)', 0.4 + 0.5 * Math.abs(Math.sin(t * 7 + yy))); } }
      metal(ctx, W * 0.64, gy - 16 * u, 24 * u, 16 * u, sky, true); windows(ctx, W * 0.645, gy - 13 * u, 22 * u, 6 * u, t, 61, 'rgba(255,120,120,0.85)');
      // Störrauschen als Zickzackwellen
      ctx.lineWidth = Math.max(1, 0.8 * u);
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.6 + k / 3) % 1, R = (10 + ph * 50) * u; ctx.strokeStyle = `rgba(255,120,120,${0.45 * (1 - ph)})`;
        ctx.beginPath(); for (let a = -2.6; a <= -0.5; a += 0.08) { const rr = R + ((Math.round(a * 25) % 2) ? 1.5 : -1.5) * u; const x = cx + Math.cos(a) * rr, y = top + Math.sin(a) * rr * 0.6; a === -2.6 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke();
      }
    },
    barracks(ctx, W, H, gy, u, t, sky) {
      // Bunker
      ctx.fillStyle = '#2a3446'; ctx.beginPath(); ctx.moveTo(W * 0.15, gy); ctx.lineTo(W * 0.22, gy - 20 * u); ctx.lineTo(W * 0.7, gy - 20 * u); ctx.lineTo(W * 0.77, gy); ctx.fill();
      metal(ctx, W * 0.22, gy - 22 * u, W * 0.48, 4 * u, sky);
      ctx.fillStyle = 'rgba(255,190,110,0.9)'; for (let k = 0; k < 5; k++) ctx.fillRect(W * 0.26 + k * W * 0.085, gy - 13 * u, 6 * u, 2.5 * u);
      // Fahne
      const fx = W * 0.82;
      metal(ctx, fx - 3 * u, gy - 3 * u, 6 * u, 3 * u, sky, true);
      rod(ctx, fx, gy - 2 * u, fx, gy - 53 * u, 1.8 * u, 1.1 * u, '#c8d0dc', false);
      ctx.fillStyle = '#f0d070'; ctx.beginPath(); ctx.arc(fx, gy - 54 * u, 1.3 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ST.Main && ST.Main.state ? ST.Main.state.factions[0].color : '#4da3ff';
      ctx.beginPath(); ctx.moveTo(fx, gy - 52 * u);
      for (let k = 0; k <= 8; k++) ctx.lineTo(fx + k * 2.5 * u, gy - 52 * u + Math.sin(t * 4 + k * 0.8) * 1.6 * u);
      for (let k = 8; k >= 0; k--) ctx.lineTo(fx + k * 2.5 * u, gy - 40 * u + Math.sin(t * 4 + k * 0.8) * 1.6 * u);
      ctx.fill();
      // Suchscheinwerfer
      const a = -Math.PI / 2 + Math.sin(t * 0.7) * 0.7;
      const sx = W * 0.3, sy = gy - 22 * u;
      const bg = ctx.createLinearGradient(sx, sy, sx + Math.cos(a) * 90 * u, sy + Math.sin(a) * 90 * u);
      bg.addColorStop(0, 'rgba(255,250,210,0.35)'); bg.addColorStop(1, 'rgba(255,250,210,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - 0.12) * 90 * u, sy + Math.sin(a - 0.12) * 90 * u); ctx.lineTo(sx + Math.cos(a + 0.12) * 90 * u, sy + Math.sin(a + 0.12) * 90 * u); ctx.fill();
    },
  };

  function draw(ctx, W, H, id, t, opts) {
    opts = opts || {};
    const type = opts.ptype || 'terran';
    const sky = SKY[type] || SKY.terran;
    const gy = H * 0.8, u = Math.min(W / 100, H / 100); U = u;
    // Himmel
    const g = ctx.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, sky[0]); g.addColorStop(0.75, sky[1]); g.addColorStop(1, sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = rnd(id.length * 31 + type.length);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * gy * 0.6; ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.8 + i)); ctx.fillRect(x, y, Math.max(0.6, u * 0.5), Math.max(0.6, u * 0.5)); }
    ctx.globalAlpha = 1;
    // Mond
    const mx = W * (0.12 + r() * 0.2), my = gy * 0.28, mr = 9 * u;
    const mg = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.1, mx, my, mr);
    mg.addColorStop(0, 'rgba(240,240,250,0.85)'); mg.addColorStop(1, 'rgba(120,130,160,0.25)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    // Hügel im Hintergrund
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.moveTo(0, gy);
    for (let x = 0; x <= W; x += W / 12) ctx.lineTo(x, gy - (6 + 7 * Math.sin(x * 0.07 + id.length)) * u);
    ctx.lineTo(W, gy); ctx.fill();
    // Boden
    const gg = ctx.createLinearGradient(0, gy, 0, H);
    gg.addColorStop(0, GROUND[type] || GROUND.terran); gg.addColorStop(1, '#05070c');
    ctx.fillStyle = gg; ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = sky[2]; ctx.globalAlpha = 0.25; ctx.fillRect(0, gy, W, Math.max(1, u * 0.6)); ctx.globalAlpha = 1;
    // ferne Siedlung mit Lichtern am Horizont
    const r2 = rnd(id.length * 7 + 3);
    ctx.fillStyle = 'rgba(8,12,22,0.55)';
    for (let x = 0; x < W; x += (3 + r2() * 5) * u) { const hh = (2 + r2() * 9) * u, ww = (2 + r2() * 4) * u; ctx.fillRect(x, gy - hh, ww, hh); if (r2() < 0.5) { ctx.fillStyle = 'rgba(255,210,140,0.55)'; ctx.fillRect(x + ww * 0.4, gy - hh * 0.7, Math.max(0.6, u * 0.5), Math.max(0.6, u * 0.5)); ctx.fillStyle = 'rgba(8,12,22,0.55)'; } }
    // Bodenstruktur: Platte mit Fugen in Perspektive
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let k = -10; k <= 10; k++) { ctx.beginPath(); ctx.moveTo(W / 2 + k * W * 0.06, gy); ctx.lineTo(W / 2 + k * W * 0.2, H); ctx.stroke(); }
    for (let k = 1; k < 5; k++) { const yy = gy + (H - gy) * Math.pow(k / 5, 1.6); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); }
    // Straße mit Fahrzeugen und Laternen
    const ry = gy + (H - gy) * 0.45;
    ctx.fillStyle = 'rgba(10,14,22,0.7)'; ctx.fillRect(0, ry - 2.2 * u, W, 4.4 * u);
    ctx.fillStyle = 'rgba(240,200,90,0.5)'; for (let x = (t * 6 * u) % (8 * u) - 8 * u; x < W; x += 8 * u) ctx.fillRect(x, ry - 0.25 * u, 3.5 * u, 0.5 * u);
    for (let i = 0; i < 3; i++) {
      const dir = i % 2 ? -1 : 1, sp = (10 + i * 4) * u, x = ((t * sp + i * W * 0.37) % (W + 20 * u)) - 10 * u, vx = dir > 0 ? x : W - x, vy = ry + (dir > 0 ? 0.8 : -1.6) * u;
      ctx.fillStyle = ['#c9d3e6', '#f0b429', '#7fa8d8'][i]; ctx.fillRect(vx - 2.5 * u, vy - 1.2 * u, 5 * u, 1.6 * u);
      ctx.fillStyle = 'rgba(255,250,220,0.9)'; ctx.fillRect(vx + dir * 2.5 * u - (dir < 0 ? 0.6 * u : 0), vy - 0.9 * u, 0.6 * u, 0.6 * u);
      light(ctx, vx + dir * 4 * u, vy - 0.6 * u, 3 * u, 'rgba(255,240,200,A)', 0.35);
    }
    for (let x = W * 0.06; x < W; x += W * 0.22) {
      rod(ctx, x, ry - 2.4 * u, x, ry - 9 * u, 0.8 * u, 0.55 * u, '#8a96a8', false); rod(ctx, x, ry - 9 * u, x + 1.8 * u, ry - 9.4 * u, 0.55 * u, 0.5 * u, '#8a96a8', false);
      light(ctx, x + 1.6 * u, ry - 9 * u, 4 * u, 'rgba(255,220,150,A)', 0.55);
      light(ctx, x + 1.6 * u, ry - 2 * u, 6 * u, 'rgba(255,220,150,A)', 0.12);
    }
    // Kontaktschatten unter dem Bauwerk
    const sh = ctx.createRadialGradient(W * 0.5, gy, 0, W * 0.5, gy, W * 0.45);
    sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(0, gy); ctx.scale(1, 0.12); ctx.translate(0, -gy); ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(W * 0.5, gy, W * 0.45, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.save();
    if (opts.locked) ctx.filter = 'grayscale(1) brightness(0.6)';
    (DRAW[id] || DRAW.factory)(ctx, W, H, gy, u, t, sky[2]);
    ctx.restore();
    // Dunst über dem Horizont
    const hz = ctx.createLinearGradient(0, gy - 14 * u, 0, gy + 2 * u);
    hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(1, sky[2].length === 7 ? sky[2] + '22' : 'rgba(255,255,255,0.08)');
    ctx.fillStyle = hz; ctx.fillRect(0, gy - 14 * u, W, 16 * u);
    // Vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  ST.Scenes = { draw };
})();
