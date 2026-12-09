// Ascendis: Glyph Crown – detaillierte Schiffsgrafiken (Vektor, skaliert scharf), Blickrichtung +x
(function () {
  function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // Rumpfformen je Klasse (Einheitsgröße: Länge ≈ 2)
  const HULLS = {
    scout: [[1.0, 0], [0.2, -0.18], [-0.3, -0.42], [-0.55, -0.4], [-0.4, -0.1], [-0.6, 0], [-0.4, 0.1], [-0.55, 0.4], [-0.3, 0.42], [0.2, 0.18]],
    fighter: [[1.0, 0], [0.35, -0.14], [0.0, -0.62], [-0.32, -0.66], [-0.2, -0.18], [-0.62, -0.16], [-0.62, 0.16], [-0.2, 0.18], [-0.32, 0.66], [0.0, 0.62], [0.35, 0.14]],
    cruiser: [[1.0, 0], [0.7, -0.14], [0.3, -0.2], [0.1, -0.42], [-0.35, -0.45], [-0.5, -0.24], [-0.85, -0.22], [-0.85, 0.22], [-0.5, 0.24], [-0.35, 0.45], [0.1, 0.42], [0.3, 0.2], [0.7, 0.14]],
    battleship: [[1.0, 0], [0.82, -0.12], [0.55, -0.16], [0.4, -0.34], [0.05, -0.38], [-0.1, -0.56], [-0.55, -0.56], [-0.62, -0.3], [-0.95, -0.28], [-0.95, 0.28], [-0.62, 0.3], [-0.55, 0.56], [-0.1, 0.56], [0.05, 0.38], [0.4, 0.34], [0.55, 0.16], [0.82, 0.12]],
    colony: [[0.8, -0.12], [0.9, 0], [0.8, 0.12], [0.5, 0.2], [0.45, 0.42], [-0.35, 0.42], [-0.4, 0.22], [-0.8, 0.22], [-0.8, -0.22], [-0.4, -0.22], [-0.35, -0.42], [0.45, -0.42], [0.5, -0.2]],
    freighter: [[0.9, -0.1], [0.95, 0.1], [0.6, 0.22], [0.55, 0.36], [-0.6, 0.36], [-0.7, 0.2], [-0.85, 0.2], [-0.85, -0.2], [-0.7, -0.2], [-0.6, -0.36], [0.55, -0.36], [0.6, -0.22]],
    transport: [[1.0, 0], [0.6, -0.26], [0.2, -0.34], [-0.6, -0.34], [-0.8, -0.2], [-0.8, 0.2], [-0.6, 0.34], [0.2, 0.34], [0.6, 0.26]],
    gunboat: [[0.85, 0], [0.5, -0.2], [0.0, -0.34], [-0.55, -0.34], [-0.62, -0.18], [-0.62, 0.18], [-0.55, 0.34], [0.0, 0.34], [0.5, 0.2]],
    raider: [[1.0, 0], [0.5, -0.1], [0.1, -0.2], [-0.2, -0.68], [-0.42, -0.7], [-0.4, -0.16], [-0.72, -0.14], [-0.72, 0.14], [-0.4, 0.16], [-0.42, 0.7], [-0.2, 0.68], [0.1, 0.2], [0.5, 0.1]],
    destroyer: [[1.0, 0], [0.75, -0.1], [0.35, -0.18], [-0.1, -0.24], [-0.5, -0.3], [-0.86, -0.22], [-0.86, 0.22], [-0.5, 0.3], [-0.1, 0.24], [0.35, 0.18], [0.75, 0.1]],
    escort: [[0.95, 0], [0.7, -0.14], [0.35, -0.3], [-0.4, -0.38], [-0.86, -0.28], [-0.86, 0.28], [-0.4, 0.38], [0.35, 0.3], [0.7, 0.14]],
    assault: [[0.95, 0], [0.72, -0.2], [0.4, -0.4], [-0.5, -0.44], [-0.86, -0.32], [-0.86, 0.32], [-0.5, 0.44], [0.4, 0.4], [0.72, 0.2]],
    sporeship: [[0.9, 0], [0.65, -0.18], [0.3, -0.32], [-0.1, -0.4], [-0.45, -0.32], [-0.76, -0.16], [-0.76, 0.16], [-0.45, 0.32], [-0.1, 0.4], [0.3, 0.32], [0.65, 0.18]],
    lancer: [[1.15, 0], [1.0, -0.06], [0.4, -0.12], [-0.1, -0.2], [-0.25, -0.62], [-0.5, -0.64], [-0.45, -0.24], [-0.82, -0.2], [-0.82, 0.2], [-0.45, 0.24], [-0.5, 0.64], [-0.25, 0.62], [-0.1, 0.2], [0.4, 0.12], [1.0, 0.06]],
    drone: [[0.95, 0], [0.55, -0.16], [0.1, -0.24], [-0.3, -0.42], [-0.45, -0.42], [-0.62, -0.12], [-0.62, 0.12], [-0.45, 0.42], [-0.3, 0.42], [0.1, 0.24], [0.55, 0.16]],
    carrier: [[1.0, -0.1], [1.0, 0.1], [0.85, 0.2], [0.6, 0.5], [-0.6, 0.52], [-0.96, 0.42], [-0.96, -0.42], [-0.6, -0.52], [0.6, -0.5], [0.85, -0.2]],
    siege: [[0.92, -0.18], [0.92, 0.18], [0.55, 0.42], [0.35, 0.72], [-0.2, 0.72], [-0.6, 0.5], [-0.96, 0.4], [-0.96, -0.4], [-0.6, -0.5], [-0.2, -0.72], [0.35, -0.72], [0.55, -0.42]],
    phantom: [[1.05, 0], [0.55, -0.14], [0.15, -0.3], [-0.35, -0.8], [-0.55, -0.78], [-0.45, -0.3], [-0.78, -0.2], [-0.62, 0], [-0.78, 0.2], [-0.45, 0.3], [-0.55, 0.78], [-0.35, 0.8], [0.15, 0.3], [0.55, 0.14]],
    leviathan: [[1.0, 0], [0.85, -0.14], [0.6, -0.3], [0.2, -0.42], [-0.05, -0.74], [-0.6, -0.74], [-0.68, -0.4], [-0.98, -0.36], [-0.98, 0.36], [-0.68, 0.4], [-0.6, 0.74], [-0.05, 0.74], [0.2, 0.42], [0.6, 0.3], [0.85, 0.14]],
    citadel: Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, r = i % 2 ? 0.66 : 0.74; return [Math.cos(a) * r, Math.sin(a) * r]; }),
    wing: [[0.9, 0], [0.2, -0.2], [-0.2, -0.75], [-0.5, -0.7], [-0.4, 0], [-0.5, 0.7], [-0.2, 0.75], [0.2, 0.2]],
    missile: [[1.0, 0], [0.75, -0.12], [-0.6, -0.12], [-0.85, -0.38], [-0.95, -0.38], [-0.85, 0], [-0.95, 0.38], [-0.85, 0.38], [-0.6, 0.12], [0.75, 0.12]],
  };
  const ENGINES = {
    scout: [[-0.6, 0, 0.12]], fighter: [[-0.62, -0.08, 0.1], [-0.62, 0.08, 0.1]],
    cruiser: [[-0.85, -0.12, 0.11], [-0.85, 0.12, 0.11]], battleship: [[-0.95, -0.17, 0.12], [-0.95, 0, 0.13], [-0.95, 0.17, 0.12]],
    colony: [[-0.8, -0.1, 0.1], [-0.8, 0.1, 0.1]], freighter: [[-0.85, -0.1, 0.1], [-0.85, 0.1, 0.1]], transport: [[-0.8, -0.1, 0.11], [-0.8, 0.1, 0.11]],
    gunboat: [[-0.62, -0.1, 0.09], [-0.62, 0.1, 0.09]], raider: [[-0.72, -0.07, 0.08], [-0.72, 0.07, 0.08]], destroyer: [[-0.86, -0.1, 0.1], [-0.86, 0.1, 0.1]],
    escort: [[-0.86, -0.13, 0.11], [-0.86, 0.13, 0.11]], assault: [[-0.86, -0.18, 0.11], [-0.86, 0, 0.12], [-0.86, 0.18, 0.11]],
    sporeship: [[-0.76, -0.08, 0.09], [-0.76, 0.08, 0.09]], lancer: [[-0.82, -0.1, 0.12], [-0.82, 0.1, 0.12]], drone: [[-0.62, 0, 0.12]],
    carrier: [[-0.96, -0.3, 0.1], [-0.96, -0.1, 0.1], [-0.96, 0.1, 0.1], [-0.96, 0.3, 0.1]], siege: [[-0.96, -0.24, 0.12], [-0.96, 0, 0.13], [-0.96, 0.24, 0.12]],
    phantom: [[-0.72, -0.13, 0.1], [-0.72, 0.13, 0.1]], leviathan: [[-0.98, -0.27, 0.12], [-0.98, -0.09, 0.13], [-0.98, 0.09, 0.13], [-0.98, 0.27, 0.12]],
    citadel: [[-0.7, -0.2, 0.08], [-0.7, 0.2, 0.08]], wing: [[-0.45, 0, 0.08]], missile: [[-0.9, 0, 0.12]],
  };
  // Geschütztürme in Draufsicht [x, y, Größe]
  const TURRETS = {
    gunboat: [[0.15, 0, 0.8]], transport: [[0.1, 0, 0.8]], destroyer: [[0.5, 0, 0.8], [0.25, 0, 0.8]], cruiser: [[0.2, -0.22, 1], [0.2, 0.22, 1]],
    escort: [[0.45, 0, 0.8]], assault: [[0.45, 0, 1], [0.1, 0, 1]], carrier: [[0.7, -0.3, 0.7], [0.7, 0.3, 0.7]],
    battleship: [[0.25, -0.22, 1.1], [0.25, 0.22, 1.1], [-0.25, -0.38, 0.9], [-0.25, 0.38, 0.9]], siege: [[0.1, 0, 1.7]],
    leviathan: [[0.5, 0, 1.2], [0.15, -0.3, 1], [0.15, 0.3, 1], [-0.3, -0.5, 1], [-0.3, 0.5, 1]], citadel: [[0.4, -0.3, 1], [0.4, 0.3, 1], [-0.4, -0.3, 1], [-0.4, 0.3, 1]],
  };
  const DARK = { phantom: true };

  // Geschützturm in Draufsicht: Drehkranz, Panzerhaus mit Verlauf, zwei schattierte Rohre mit Mündung
  function turret(ctx, tx, ty, r, s, aim) {
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(aim || 0);
    for (const o of [-0.4, 0.4]) {
      const g = ctx.createLinearGradient(0, o * r - r * 0.22, 0, o * r + r * 0.22); g.addColorStop(0, '#c8d0dc'); g.addColorStop(0.5, '#7a8496'); g.addColorStop(1, '#3a4252');
      ctx.fillStyle = g; ctx.fillRect(r * 0.4, o * r - r * 0.2, r * 2.2, r * 0.4);
      ctx.fillRect(r * 2.4, o * r - r * 0.28, r * 0.45, r * 0.56);
      ctx.fillStyle = '#10141c'; ctx.fillRect(r * 2.8, o * r - r * 0.12, r * 0.06, r * 0.24);
    }
    const tg = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.1); tg.addColorStop(0, '#eef2f8'); tg.addColorStop(1, '#5e6878');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(r * 0.95, -r * 0.55); ctx.lineTo(r * 0.95, r * 0.55); ctx.lineTo(-r * 0.3, r * 0.95); ctx.lineTo(-r * 0.95, r * 0.5); ctx.lineTo(-r * 0.95, -r * 0.5); ctx.lineTo(-r * 0.3, -r * 0.95); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,24,0.8)'; ctx.lineWidth = 0.8 / s; ctx.stroke();
    ctx.restore();
  }

  // detail: 0 = Symbol (sehr klein), 1 = normal
  function draw(ctx, x, y, s, color, angle, cls, opts) {
    opts = opts || {};
    const hull = HULLS[cls] || HULLS.fighter;
    const fc = hexRgb(color);
    const detail = s >= 7;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle || 0); ctx.scale(s, s);
    // Triebwerksglühen
    const thrust = opts.thrust == null ? 0.8 : opts.thrust;
    if (thrust > 0) for (const [ex, ey, er] of ENGINES[cls] || []) {
      const len = er * (2.5 + thrust * 3 + Math.sin((opts.t || 0) * 30 + ey * 10) * 0.4);
      const g = ctx.createLinearGradient(ex, 0, ex - len, 0);
      g.addColorStop(0, 'rgba(220,240,255,0.95)'); g.addColorStop(0.25, 'rgba(120,190,255,0.7)'); g.addColorStop(1, 'rgba(60,120,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey - er); ctx.lineTo(ex - len, ey); ctx.lineTo(ex, ey + er); ctx.closePath(); ctx.fill();
    }
    // Rumpf
    ctx.beginPath(); hull.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.closePath();
    const hg = ctx.createLinearGradient(0, -0.6, 0, 0.6);
    if (DARK[cls]) { hg.addColorStop(0, '#6a7088'); hg.addColorStop(0.45, '#3a3f52'); hg.addColorStop(1, '#1a1d28'); }
    else { hg.addColorStop(0, '#e8edf5'); hg.addColorStop(0.45, '#9aa6ba'); hg.addColorStop(1, '#3c4456'); }
    ctx.fillStyle = hg; ctx.fill();
    ctx.lineWidth = 1.2 / s; ctx.strokeStyle = 'rgba(10,14,24,0.9)'; ctx.stroke();
    if (detail) {
      ctx.save(); ctx.clip();
      // Farbstreifen des Volks
      ctx.fillStyle = rgba(fc, 0.9);
      if (cls === 'colony' || cls === 'freighter' || cls === 'transport' || cls === 'carrier' || cls === 'citadel') ctx.fillRect(-0.35, -0.42, 0.18, 0.84);
      else { ctx.beginPath(); ctx.moveTo(0.55, -0.05); ctx.lineTo(-0.9, -0.08); ctx.lineTo(-0.9, 0.08); ctx.lineTo(0.55, 0.05); ctx.fill(); }
      // Paneelfugen
      ctx.strokeStyle = 'rgba(20,26,40,0.45)'; ctx.lineWidth = 0.6 / s;
      for (let i = -0.7; i < 0.8; i += 0.25) { ctx.beginPath(); ctx.moveTo(i, -0.7); ctx.lineTo(i, 0.7); ctx.stroke(); }
      // Schatten unten
      const sg = ctx.createLinearGradient(0, 0, 0, 0.7); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = sg; ctx.fillRect(-1, 0, 2, 0.8);
      ctx.restore();
      // Aufbauten: Geschütztürme mit modellierten Rohren
      for (const [tx, ty, sz] of TURRETS[cls] || []) turret(ctx, tx, ty, sz * 0.07, s, opts.aim);
      if (cls === 'battleship' || cls === 'cruiser' || cls === 'leviathan' || cls === 'destroyer' || cls === 'siege' || cls === 'assault') {
        ctx.fillStyle = '#dfe6f1'; ctx.strokeStyle = 'rgba(10,14,24,0.8)'; ctx.lineWidth = 0.8 / s;
        const bx = cls === 'destroyer' ? -0.35 : -0.5; ctx.fillRect(bx, -0.1, 0.25, 0.2); ctx.strokeRect(bx, -0.1, 0.25, 0.2);
        ctx.fillStyle = 'rgba(140,220,255,0.9)'; ctx.fillRect(bx + 0.19, -0.07, 0.04, 0.14);
      }
      if (cls === 'colony') { ctx.fillStyle = 'rgba(120,220,140,0.85)'; ctx.beginPath(); ctx.arc(0.08, 0, 0.24, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.03; ctx.stroke(); }
      if (cls === 'freighter') { ctx.fillStyle = '#b88a4a'; for (let i = 0; i < 3; i++) ctx.fillRect(-0.05 + i * 0.2 - 0.3, -0.28, 0.16, 0.56); }
      if (cls === 'transport' || cls === 'assault') { ctx.fillStyle = 'rgba(255,220,120,0.9)'; for (let i = 0; i < 5; i++) ctx.fillRect(-0.5 + i * 0.2, cls === 'assault' ? 0.3 : -0.04, 0.08, 0.08); }
      if (cls === 'carrier' || cls === 'escort') {
        // Flugdeck mit Mittellinie und Lichtern
        const L0 = cls === 'carrier' ? 0.8 : 0.3, L1 = cls === 'carrier' ? -0.85 : -0.5, hw = cls === 'carrier' ? 0.2 : 0.12;
        ctx.fillStyle = '#4a5262'; ctx.fillRect(L1, -hw, L0 - L1, hw * 2);
        ctx.fillStyle = 'rgba(240,210,90,0.9)'; for (let q = L1 + 0.05; q < L0 - 0.05; q += 0.16) ctx.fillRect(q, -0.012, 0.08, 0.024);
        ctx.fillStyle = 'rgba(255,170,80,0.9)'; ctx.fillRect(L0 - 0.04, -hw, 0.04, hw * 2);
        if (cls === 'carrier') { ctx.fillStyle = '#dfe6f1'; ctx.fillRect(-0.3, 0.26, 0.3, 0.14); ctx.strokeStyle = 'rgba(10,14,24,0.8)'; ctx.lineWidth = 0.8 / s; ctx.strokeRect(-0.3, 0.26, 0.3, 0.14); }
      }
      if (cls === 'sporeship') for (const [px, py, pr] of [[0.25, -0.18, 0.1], [0.25, 0.18, 0.1], [-0.08, -0.24, 0.12], [-0.08, 0.24, 0.12], [-0.4, -0.15, 0.09], [-0.4, 0.15, 0.09], [0.0, 0, 0.12]]) {
        const g = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr); g.addColorStop(0, '#c8ffb0'); g.addColorStop(1, '#2f7a34');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); }
      if (cls === 'lancer' || cls === 'phantom' || cls === 'leviathan') {
        // Spinalwaffe mit Spulen
        const x0 = cls === 'leviathan' ? 0.3 : -0.2, x1 = cls === 'lancer' ? 1.18 : cls === 'phantom' ? 1.08 : 1.12;
        ctx.fillStyle = '#5a6476'; ctx.fillRect(x0, -0.04, x1 - x0, 0.08);
        ctx.fillStyle = 'rgba(90,180,255,0.95)'; for (let q = x0 + 0.1; q < x1 - 0.1; q += 0.12) ctx.fillRect(q, -0.06, 0.035, 0.12);
      }
      if (cls === 'drone') { ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(0.45, 0, 0.07, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#6a7486'; ctx.beginPath(); ctx.moveTo(1.15, 0); ctx.lineTo(0.85, -0.1); ctx.lineTo(0.85, 0.1); ctx.fill(); }
      if (cls === 'siege') { ctx.fillStyle = '#3a4252'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) ctx.fillRect(-0.55 + i * 0.1, (j ? 0.3 : -0.4), 0.07, 0.1); }
      if (cls === 'citadel') {
        ctx.fillStyle = '#c8d0dc'; ctx.beginPath(); ctx.arc(0, 0, 0.36, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(10,14,24,0.8)'; ctx.lineWidth = 0.8 / s; ctx.stroke();
        ctx.fillStyle = 'rgba(140,220,255,0.95)'; for (const [cx2, cy2] of [[0.12, 0.18], [0.12, -0.18], [-0.15, 0]]) { ctx.beginPath(); ctx.arc(cx2, cy2, 0.08, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = 'rgba(255,220,140,0.9)'; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.fillRect(Math.cos(a) * 0.6 - 0.02, Math.sin(a) * 0.6 - 0.02, 0.04, 0.04); }
      }
      if (cls === 'missile') { ctx.fillStyle = '#ff5a3a'; ctx.fillRect(0.55, -0.12, 0.12, 0.24); }
      // Cockpit / Fensterlicht
      ctx.fillStyle = 'rgba(140,220,255,0.95)';
      ctx.beginPath(); ctx.ellipse(cls === 'battleship' || cls === 'leviathan' ? 0.7 : cls === 'citadel' ? 0 : 0.55, 0, 0.1, 0.05, 0, 0, Math.PI * 2); ctx.fill();
      // Positionslichter
      const blink = Math.sin((opts.t || 0) * 4 + x) > 0.6;
      if (blink) { ctx.fillStyle = '#ff5050'; ctx.beginPath(); ctx.arc(hull[2][0], hull[2][1], 0.04, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#50ff80'; ctx.beginPath(); ctx.arc(hull[hull.length - 2][0], hull[hull.length - 2][1], 0.04, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.fillStyle = rgba(fc, 0.85); ctx.fill();
    }
    ctx.restore();
  }

  ST.ShipGfx = { draw, HULLS, ENGINES };
})();
