// Ascendis: Glyph Crown – Porträts der Völker und der Beraterin (prozedural gezeichnet, eigene Entwürfe)
(function () {
  function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mix = (c, k) => c.map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));

  function background(ctx, w, h, col, t) {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.5, w * 0.8);
    g.addColorStop(0, rgba(mix(col, -0.35), 1)); g.addColorStop(1, '#05070e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Lichtstreifen / Hologramm-Linien
    ctx.strokeStyle = rgba(col, 0.08); ctx.lineWidth = 1;
    for (let y = (t * 12) % 4; y < h; y += 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }
  function shoulders(ctx, w, h, col, style) {
    const base = mix(col, -0.55);
    const g = ctx.createLinearGradient(0, h * 0.7, 0, h);
    g.addColorStop(0, rgba(mix(base, 0.15), 1)); g.addColorStop(1, rgba(mix(base, -0.4), 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h); ctx.bezierCurveTo(w * 0.08, h * 0.78, w * 0.3, h * 0.72, w * 0.5, h * 0.72);
    ctx.bezierCurveTo(w * 0.7, h * 0.72, w * 0.92, h * 0.78, w * 0.95, h); ctx.closePath(); ctx.fill();
    // Abzeichen / Kragen
    ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = w * 0.02;
    ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.74); ctx.lineTo(w * 0.5, h * 0.86); ctx.lineTo(w * 0.64, h * 0.74); ctx.stroke();
    if (style === 'officer') {
      ctx.fillStyle = '#e9c46a';
      for (let i = 0; i < 3; i++) ctx.fillRect(w * (0.18 + i * 0.045), h * 0.82, w * 0.03, h * 0.05);
    }
  }
  function eyes(ctx, x1, x2, y, r, col, t, slit) {
    const blink = (Math.sin(t * 0.9) > 0.985) ? 0.15 : 1;
    for (const x of [x1, x2]) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
      g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(mix(col, 0.5), 1);
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7 * blink, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#05070e';
      ctx.beginPath(); slit ? ctx.ellipse(x, y, r * 0.18, r * 0.6 * blink, 0, 0, Math.PI * 2) : ctx.arc(x, y, r * 0.35 * blink, 0, Math.PI * 2); ctx.fill();
    }
  }
  function shade(ctx, x, y, rx, ry) {
    const g = ctx.createRadialGradient(x - rx * 0.4, y - ry * 0.4, 0, x, y, Math.max(rx, ry) * 1.1);
    g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
    return g;
  }

  const SPECIES = {
    human(ctx, w, h, col, t, o) {
      // Feste Figuren (Kapitäne, Laborleiterin …): Aussehen aus einer Zahl, damit dieselbe Person immer gleich aussieht
      const sd = o.seed != null ? Math.abs(Math.round(o.seed)) : null;
      const SKINS = [[214, 172, 140], [176, 124, 92], [120, 84, 60], [232, 196, 170], [150, 105, 75], [198, 160, 118]];
      const HAIRS = ['#1e1612', '#3b2b22', '#7a4a2a', '#c9a35a', '#d0ccc4', '#8a2a1a', '#2b2b38'];
      const skin = o.varo ? [168, 118, 88] : sd != null ? SKINS[sd % SKINS.length] : o.advisor ? [196, 150, 120] : [214, 172, 140];
      const hair = o.elder ? '#dcd8d0' : o.varo ? '#cfc9c0' : sd != null ? HAIRS[(sd * 3 + Math.floor(sd / 2)) % HAIRS.length] : o.advisor ? '#2a1d18' : '#3b2b22';
      if (sd != null && o.long == null) { o = Object.assign({}, o, { advisor: sd % 2 === 0, beard: sd % 4 === 1 }); }
      const cx = w * 0.5, cy = h * 0.42 + Math.sin(t * 1.2) * h * 0.004;
      shoulders(ctx, w, h, o.varo ? [150, 112, 60] : col, o.varo ? null : 'officer');
      ctx.fillStyle = rgba(mix(skin, -0.15), 1); ctx.fillRect(cx - w * 0.07, cy + h * 0.14, w * 0.14, h * 0.16);
      // Haare hinten
      ctx.fillStyle = hair;
      if (!o.varo) { ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.02, w * 0.2, h * 0.24, 0, 0, Math.PI * 2); ctx.fill(); }
      if (o.advisor) { ctx.beginPath(); ctx.ellipse(cx + w * 0.02, cy + h * 0.12, w * 0.19, h * 0.14, 0, 0, Math.PI); ctx.fill(); }
      ctx.fillStyle = rgba(skin, 1);
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.155, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.155, h * 0.2); ctx.fill();
      // Haaransatz
      ctx.fillStyle = hair;
      ctx.beginPath(); ctx.ellipse(cx - w * 0.02, cy - h * 0.15, w * 0.17, h * 0.08, -0.15, Math.PI, Math.PI * 2.05); ctx.fill();
      if (o.varo) { // Schutzbrille auf der Stirn, Narbe an der Wange
        ctx.fillStyle = '#3a2a1a'; ctx.fillRect(cx - w * 0.17, cy - h * 0.135, w * 0.34, h * 0.03);
        for (const sx of [-1, 1]) { ctx.fillStyle = 'rgba(120,200,255,0.75)'; ctx.strokeStyle = '#6b5434'; ctx.lineWidth = w * 0.01; ctx.beginPath(); ctx.ellipse(cx + sx * w * 0.065, cy - h * 0.12, w * 0.05, h * 0.03, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(110,60,50,0.6)'; ctx.lineWidth = w * 0.006; ctx.beginPath(); ctx.moveTo(cx + w * 0.09, cy + h * 0.02); ctx.lineTo(cx + w * 0.11, cy + h * 0.07); ctx.stroke();
      }
      // Augen, Brauen, Mund
      ctx.fillStyle = '#f4f4f4';
      for (const ex of [cx - w * 0.06, cx + w * 0.06]) { ctx.beginPath(); ctx.ellipse(ex, cy - h * 0.01, w * 0.03, h * 0.016, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#3a5a7a';
      for (const ex of [cx - w * 0.06, cx + w * 0.06]) { ctx.beginPath(); ctx.arc(ex, cy - h * 0.01, w * 0.013, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = '#2a1d18'; ctx.lineWidth = w * 0.012;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.095, cy - h * 0.05); ctx.lineTo(cx - w * 0.03, cy - h * 0.055); ctx.moveTo(cx + w * 0.03, cy - h * 0.055); ctx.lineTo(cx + w * 0.095, cy - h * 0.05); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,60,60,0.8)'; ctx.lineWidth = w * 0.01;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.04, cy + h * 0.1); ctx.quadraticCurveTo(cx, cy + h * 0.115, cx + w * 0.04, cy + h * 0.1); ctx.stroke();
      if (o.beard) { ctx.fillStyle = hair; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.13, w * 0.12, h * 0.07, 0, 0, Math.PI); ctx.fill(); ctx.globalAlpha = 1; }
      if (o.talk) mouth(ctx, cx, cy + h * 0.105, w * 0.03, t, true);
      ctx.strokeStyle = 'rgba(120,80,60,0.5)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - w * 0.012, cy + h * 0.05); ctx.lineTo(cx + w * 0.01, cy + h * 0.055); ctx.stroke();
      // Headset
      if (o.varo) return;
      ctx.strokeStyle = rgba(col, 0.9); ctx.lineWidth = w * 0.015;
      ctx.beginPath(); ctx.moveTo(cx + w * 0.15, cy); ctx.quadraticCurveTo(cx + w * 0.14, cy + h * 0.1, cx + w * 0.06, cy + h * 0.11); ctx.stroke();
      ctx.fillStyle = rgba(col, 1); ctx.beginPath(); ctx.arc(cx + w * 0.155, cy, w * 0.025, 0, Math.PI * 2); ctx.fill();
    },
    vael(ctx, w, h, col, t) { // kristallin
      const cx = w * 0.5, cy = h * 0.42;
      shoulders(ctx, w, h, col);
      const facets = [[0, -0.3], [0.17, -0.15], [0.16, 0.12], [0, 0.26], [-0.16, 0.12], [-0.17, -0.15]];
      const c2 = mix(col, 0.2);
      for (let i = 0; i < facets.length; i++) {
        const a = facets[i], b = facets[(i + 1) % facets.length];
        ctx.fillStyle = rgba(mix(c2, (i % 3 - 1) * 0.25), 0.95);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + a[0] * w, cy + a[1] * h); ctx.lineTo(cx + b[0] * w, cy + b[1] * h); ctx.closePath(); ctx.fill();
      }
      for (const [dx, dy, s] of [[-0.2, -0.32, 0.12], [0.2, -0.3, 0.1], [0, -0.42, 0.14]]) {
        ctx.fillStyle = rgba(mix(c2, 0.35), 0.9);
        ctx.beginPath(); ctx.moveTo(cx + dx * w, cy + (dy + s) * h); ctx.lineTo(cx + (dx + 0.03) * w, cy + dy * h); ctx.lineTo(cx + (dx + 0.06) * w, cy + (dy + s) * h); ctx.fill();
      }
      eyes(ctx, cx - w * 0.065, cx + w * 0.065, cy - h * 0.02, w * 0.03, [255, 255, 255], t);
      const pulse = 0.4 + Math.sin(t * 2) * 0.2;
      ctx.fillStyle = rgba([255, 255, 255], pulse); ctx.beginPath(); ctx.arc(cx, cy + h * 0.12, w * 0.02, 0, Math.PI * 2); ctx.fill();
    },
    orrin(ctx, w, h, col, t) { // gepanzert, reptilienhaft
      const cx = w * 0.5, cy = h * 0.44;
      shoulders(ctx, w, h, col);
      const skin = [96, 120, 80];
      ctx.fillStyle = rgba(skin, 1);
      ctx.beginPath(); ctx.moveTo(cx - w * 0.16, cy - h * 0.12); ctx.quadraticCurveTo(cx, cy - h * 0.3, cx + w * 0.16, cy - h * 0.12);
      ctx.lineTo(cx + w * 0.13, cy + h * 0.14); ctx.quadraticCurveTo(cx, cy + h * 0.26, cx - w * 0.13, cy + h * 0.14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.16, h * 0.22); ctx.fill();
      // Schuppen
      ctx.strokeStyle = 'rgba(30,40,20,0.35)'; ctx.lineWidth = 1;
      for (let i = 0; i < 18; i++) { const x = cx + (Math.sin(i * 7.3) * 0.12) * w, y = cy + (Math.cos(i * 3.1) * 0.16) * h; ctx.beginPath(); ctx.arc(x, y, w * 0.015, 0, Math.PI); ctx.stroke(); }
      // Helm / Panzer
      ctx.fillStyle = rgba(mix(col, -0.2), 1);
      ctx.beginPath(); ctx.moveTo(cx - w * 0.2, cy - h * 0.08); ctx.quadraticCurveTo(cx, cy - h * 0.36, cx + w * 0.2, cy - h * 0.08); ctx.lineTo(cx + w * 0.12, cy - h * 0.1); ctx.quadraticCurveTo(cx, cy - h * 0.24, cx - w * 0.12, cy - h * 0.1); ctx.closePath(); ctx.fill();
      eyes(ctx, cx - w * 0.06, cx + w * 0.06, cy - h * 0.03, w * 0.028, [255, 200, 60], t, true);
      ctx.strokeStyle = 'rgba(20,20,10,0.8)'; ctx.lineWidth = w * 0.012;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.07, cy + h * 0.13); ctx.lineTo(cx + w * 0.07, cy + h * 0.13); ctx.stroke();
    },
    sythari(ctx, w, h, col, t) { // hochgewachsen, psionisch, mit Kamm
      const cx = w * 0.5, cy = h * 0.43;
      shoulders(ctx, w, h, col);
      const skin = [150, 130, 200];
      ctx.fillStyle = rgba(mix(col, 0.25), 0.9);
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.42); ctx.quadraticCurveTo(cx + w * 0.22, cy - h * 0.3, cx + w * 0.12, cy - h * 0.08); ctx.lineTo(cx - w * 0.12, cy - h * 0.08); ctx.quadraticCurveTo(cx - w * 0.22, cy - h * 0.3, cx, cy - h * 0.42); ctx.fill();
      ctx.fillStyle = rgba(skin, 1);
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.12, h * 0.23, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.12, h * 0.23); ctx.fill();
      eyes(ctx, cx - w * 0.05, cx + w * 0.05, cy - h * 0.03, w * 0.032, [170, 255, 255], t);
      const p = 0.5 + Math.sin(t * 1.6) * 0.3;
      ctx.fillStyle = rgba([180, 255, 255], p); ctx.beginPath(); ctx.arc(cx, cy - h * 0.13, w * 0.018, 0, Math.PI * 2); ctx.fill();
    },
    kordan(ctx, w, h, col, t) { // gedrungen, mit Hauern
      const cx = w * 0.5, cy = h * 0.47;
      shoulders(ctx, w, h, col);
      const skin = [150, 110, 80];
      ctx.fillStyle = rgba(skin, 1);
      ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.21, h * 0.19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.21, h * 0.19); ctx.fill();
      ctx.fillStyle = rgba(mix(skin, -0.3), 1);
      ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.06, w * 0.2, h * 0.05, 0, Math.PI, 0); ctx.fill();
      eyes(ctx, cx - w * 0.075, cx + w * 0.075, cy - h * 0.03, w * 0.024, [255, 160, 60], t);
      ctx.fillStyle = '#efe6d2';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * w * 0.08, cy + h * 0.08); ctx.quadraticCurveTo(cx + s * w * 0.12, cy - h * 0.0, cx + s * w * 0.1, cy - h * 0.04); ctx.lineTo(cx + s * w * 0.06, cy + h * 0.09); ctx.fill(); }
      ctx.fillStyle = rgba(col, 1); ctx.fillRect(cx - w * 0.2, cy - h * 0.2, w * 0.4, h * 0.035);
    },
    ixxen(ctx, w, h, col, t) { // insektoid
      const cx = w * 0.5, cy = h * 0.44;
      shoulders(ctx, w, h, col);
      const shell = [40, 70, 40];
      ctx.fillStyle = rgba(shell, 1);
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.25); ctx.quadraticCurveTo(cx + w * 0.22, cy - h * 0.15, cx + w * 0.1, cy + h * 0.2); ctx.lineTo(cx - w * 0.1, cy + h * 0.2); ctx.quadraticCurveTo(cx - w * 0.22, cy - h * 0.15, cx, cy - h * 0.25); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.18, h * 0.22); ctx.fill();
      // Facettenaugen
      for (const s of [-1, 1]) {
        const g = ctx.createRadialGradient(cx + s * w * 0.09, cy - h * 0.04, 0, cx + s * w * 0.09, cy - h * 0.04, w * 0.07);
        g.addColorStop(0, rgba(mix(col, 0.5), 1)); g.addColorStop(1, rgba(mix(col, -0.4), 1));
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx + s * w * 0.09, cy - h * 0.04, w * 0.065, h * 0.075, s * 0.4, 0, Math.PI * 2); ctx.fill();
      }
      // Fühler und Mandibeln
      ctx.strokeStyle = rgba(mix(shell, 0.3), 1); ctx.lineWidth = w * 0.012;
      const sway = Math.sin(t * 1.5) * w * 0.02;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + s * w * 0.04, cy - h * 0.2); ctx.quadraticCurveTo(cx + s * w * 0.12, cy - h * 0.4, cx + s * w * 0.2 + sway, cy - h * 0.38); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + s * w * 0.04, cy + h * 0.15); ctx.quadraticCurveTo(cx + s * w * 0.1, cy + h * 0.24, cx + s * w * 0.02, cy + h * 0.27); ctx.stroke();
      }
    },
    lumen(ctx, w, h, col, t) { // Energiewesen
      const cx = w * 0.5, cy = h * 0.45;
      for (let i = 5; i > 0; i--) {
        const r = w * (0.08 + i * 0.045) * (1 + Math.sin(t * 2 + i) * 0.03);
        ctx.fillStyle = rgba(mix(col, 0.3), 0.08 + (5 - i) * 0.05);
        ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 1.25, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = rgba(mix(col, 0.6), 0.6); ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const a = t * 0.6 + i * Math.PI / 3;
        ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.26, h * 0.08, a, 0, Math.PI * 2); ctx.stroke();
      }
      eyes(ctx, cx - w * 0.05, cx + w * 0.05, cy - h * 0.03, w * 0.025, [255, 255, 255], t);
    },
  };

  // Figuren der Geschichte: die Archivarin Seht (Ithranerin), die Expeditionsleiterin Varo, der Sprecher der Nachrichten
  function mouth(ctx, x, y, mw, t, talk, col) {
    const open = talk ? Math.abs(Math.sin(t * 13) * Math.sin(t * 4.7)) : 0;
    ctx.fillStyle = col || '#2a0f14';
    ctx.beginPath(); ctx.ellipse(x, y, mw, Math.max(mw * 0.12, mw * 0.55 * open), 0, 0, Math.PI * 2); ctx.fill();
  }
  Object.assign(SPECIES, {
    // Ithranerin: schmal, hoch, durchscheinend, eine leuchtende Glyphe auf der Stirn
    ithran(ctx, w, h, col, t, o) {
      const cx = w * 0.5, cy = h * 0.4 + Math.sin(t * 0.8) * h * 0.006, gold = [233, 196, 106];
      // Gewand mit hohem Kragen
      const g = ctx.createLinearGradient(0, h * 0.62, 0, h);
      g.addColorStop(0, 'rgba(70,60,110,1)'); g.addColorStop(1, 'rgba(20,16,40,1)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w * 0.08, h); ctx.bezierCurveTo(w * 0.12, h * 0.74, w * 0.3, h * 0.62, w * 0.5, h * 0.64);
      ctx.bezierCurveTo(w * 0.7, h * 0.62, w * 0.88, h * 0.74, w * 0.92, h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(gold, 0.8); ctx.lineWidth = w * 0.012;
      ctx.beginPath(); ctx.moveTo(w * 0.32, h * 0.66); ctx.quadraticCurveTo(w * 0.5, h * 0.8, w * 0.68, h * 0.66); ctx.stroke();
      // Hals und langer Kopf
      ctx.fillStyle = 'rgba(176,196,230,0.85)'; ctx.fillRect(cx - w * 0.045, cy + h * 0.12, w * 0.09, h * 0.16);
      const skin = ctx.createRadialGradient(cx - w * 0.05, cy - h * 0.1, 0, cx, cy, w * 0.3);
      skin.addColorStop(0, 'rgba(226,236,255,0.98)'); skin.addColorStop(1, 'rgba(120,140,190,0.95)');
      ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.03, w * 0.13, h * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      // Kopfschmuck: zwei geschwungene Bögen nach hinten
      ctx.strokeStyle = rgba(gold, 0.9); ctx.lineWidth = w * 0.014;
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + sx * w * 0.1, cy - h * 0.16); ctx.quadraticCurveTo(cx + sx * w * 0.3, cy - h * 0.34, cx + sx * w * 0.2, cy - h * 0.4); ctx.stroke(); }
      // Glyphe auf der Stirn, pulsierend
      const pulse = 0.55 + Math.sin(t * 1.7) * 0.35;
      ctx.fillStyle = rgba(col, pulse); ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = w * 0.06;
      ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.2); ctx.lineTo(cx + w * 0.025, cy - h * 0.15); ctx.lineTo(cx, cy - h * 0.1); ctx.lineTo(cx - w * 0.025, cy - h * 0.15); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      // große, ruhige Augen
      eyes(ctx, cx - w * 0.055, cx + w * 0.055, cy - h * 0.02, w * 0.026, col, t);
      mouth(ctx, cx, cy + h * 0.12, w * 0.025, t, o.talk, 'rgba(60,50,100,0.9)');
    },
    // Sprecher der Galaktischen Nachrichten: Zirr mit drei Augen, Stirnkamm und Mikrofon
    anchor(ctx, w, h, col, t, o) {
      const cx = w * 0.5, cy = h * 0.42 + Math.sin(t * 1.1) * h * 0.005, skin = [92, 170, 150];
      // Anzug mit Krawatte
      const g = ctx.createLinearGradient(0, h * 0.68, 0, h);
      g.addColorStop(0, '#2c3550'); g.addColorStop(1, '#141a2b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(w * 0.04, h); ctx.bezierCurveTo(w * 0.08, h * 0.76, w * 0.3, h * 0.7, w * 0.5, h * 0.7);
      ctx.bezierCurveTo(w * 0.7, h * 0.7, w * 0.92, h * 0.76, w * 0.96, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.71); ctx.lineTo(w * 0.5, h * 0.84); ctx.lineTo(w * 0.58, h * 0.71); ctx.fill();
      ctx.fillStyle = rgba(col, 1); ctx.beginPath(); ctx.moveTo(w * 0.48, h * 0.74); ctx.lineTo(w * 0.52, h * 0.74); ctx.lineTo(w * 0.535, h * 0.92); ctx.lineTo(w * 0.5, h * 0.96); ctx.lineTo(w * 0.465, h * 0.92); ctx.fill();
      // Hals und Kopf
      ctx.fillStyle = rgba(mix(skin, -0.2), 1); ctx.fillRect(cx - w * 0.06, cy + h * 0.13, w * 0.12, h * 0.15);
      ctx.fillStyle = rgba(skin, 1); ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.17, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = shade(ctx, cx, cy, w * 0.17, h * 0.2); ctx.fill();
      // Stirnkamm
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = rgba(mix(col, 0.1 - Math.abs(i) * 0.1), 1);
        ctx.beginPath(); ctx.moveTo(cx + i * w * 0.05 - w * 0.025, cy - h * 0.16); ctx.lineTo(cx + i * w * 0.06, cy - h * (0.3 - Math.abs(i) * 0.04) + Math.sin(t * 2 + i) * h * 0.005); ctx.lineTo(cx + i * w * 0.05 + w * 0.025, cy - h * 0.16); ctx.fill();
      }
      // drei Augen
      eyes(ctx, cx - w * 0.07, cx + w * 0.07, cy - h * 0.02, w * 0.026, [250, 230, 120], t, true);
      eyes(ctx, cx, cx, cy - h * 0.1, w * 0.018, [250, 230, 120], t + 0.4, true);
      mouth(ctx, cx, cy + h * 0.1, w * 0.05, t, o.talk);
      // Mikrofon am Kragen
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(w * 0.36, h * 0.78, w * 0.022, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(col, 0.9); ctx.fillRect(w * 0.35, h * 0.8, w * 0.02, h * 0.03);
    },
  });

  // Feste Figuren: fein gezeichnete Vektorbilder aus figures.js, darüber Atmen, Blinzeln und Sprechen
  const FIG_IMG = {};
  function whoOf(species, o) {
    if (o.who) return o.who;
    if (species === 'ithran') return 'oruneth';
    if (species === 'anchor') return 'ottavan';
    if (species !== 'human') return null;
    return o.advisor ? 'kade' : o.varo ? 'varo' : o.elder ? 'aurel' : 'kit';
  }
  function figure(ctx, w, h, who, color, t, o) {
    const seed = o.seed != null ? o.seed : 1, key = who + '|' + color + '|' + (who === 'kit' ? seed : '');
    let f = FIG_IMG[key];
    if (!f) {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ST.Figures.svg(who, color, seed));
      let hsh = 0; for (const ch of key) hsh = (hsh * 31 + ch.charCodeAt(0)) % 997;
      f = FIG_IMG[key] = { img, spec: ST.Figures.spec(who, seed), off: hsh / 97 };
    }
    if (!f.img.complete || !f.img.naturalWidth) return;
    const sp = f.spec, sx = w / 200, sy = h / 230;
    ctx.save();
    ctx.translate(0, Math.sin(t * 1.2 + f.off) * sp.bob * sy);
    ctx.drawImage(f.img, 0, 0, w, h);
    ctx.scale(sx, sy);
    // Blinzeln: etwa alle vier Sekunden kurz, je Figur versetzt
    const bp = (t + f.off) % 4.3;
    if (bp < 0.16) {
      const k = Math.sin(bp / 0.16 * Math.PI);
      for (const [ex, ey, rx, ry] of sp.eyes) {
        ctx.fillStyle = sp.lid; ctx.beginPath(); ctx.ellipse(ex, ey - ry * (1 - k) * 0.5, rx + 0.4, ry * (0.5 + k * 0.6), 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = sp.lash; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ex - rx, ey + 0.4); ctx.quadraticCurveTo(ex, ey + ry * 0.55 * k + 0.6, ex + rx, ey + 0.4); ctx.stroke();
      }
    }
    // Sprechen: Mund öffnet sich im Rhythmus der Silben
    if (o.talk) {
      const v = Math.max(0, Math.sin(t * 11) * 0.55 + Math.sin(t * 6.7 + 1) * 0.45) * (Math.sin(t * 1.4) > -0.5 ? 1 : 0.2);
      if (v > 0.05) {
        const [mx, my, mw] = sp.mouth, oh = 1 + v * 3.6;
        ctx.save(); ctx.beginPath(); ctx.ellipse(mx, my + oh * 0.4, mw, oh, 0, 0, Math.PI * 2); ctx.fillStyle = sp.inner; ctx.fill(); ctx.clip();
        ctx.fillStyle = '#efe8de'; ctx.fillRect(mx - mw, my - oh, mw * 2, oh * 0.75);
        ctx.fillStyle = 'rgba(200,90,100,0.55)'; ctx.beginPath(); ctx.ellipse(mx, my + oh * 1.2, mw * 0.6, oh * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function draw(ctx, w, h, species, color, t, opts) {
    opts = opts || {};
    const col = hexRgb(color);
    ctx.save();
    if (!opts.bare) background(ctx, w, h, col, t || 0);
    const who = ST.Figures && whoOf(species, opts);
    if (who && ST.Figures.has(who)) figure(ctx, w, h, who, color, t || 0, opts);
    else (SPECIES[species] || SPECIES.human)(ctx, w, h, col, t || 0, opts);
    // Rahmenlicht
    if (opts.bare) { ctx.restore(); return; }
    const v = ctx.createRadialGradient(w / 2, h / 2, w * 0.35, w / 2, h / 2, w * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  ST.Portraits = { draw, SPECIES };
})();
