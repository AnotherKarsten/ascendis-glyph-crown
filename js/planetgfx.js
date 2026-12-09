// Ascendis: Glyph Crown – realistische Planeten: prozedurale Oberflächen (3D-Rauschen), Kugelprojektion, Licht, Wolken, Stadtlichter
(function () {
  // ---------- Rauschen ----------
  function makeNoise(seed) {
    const perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed >>> 0 || 1;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const grad = (h, x, y, z) => {
      const u = h & 15;
      const a = u < 8 ? x : y, b = u < 4 ? y : (u === 12 || u === 14 ? x : z);
      return ((u & 1) ? -a : a) + ((u & 2) ? -b : b);
    };
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    function noise(x, y, z) {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
      return lerp(lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
        lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
        lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
          lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
    }
    function fbm(x, y, z, oct, lac, gain) {
      let a = 0.5, f = 1, sum = 0, norm = 0;
      for (let i = 0; i < oct; i++) { sum += a * noise(x * f, y * f, z * f); norm += a; a *= gain || 0.5; f *= lac || 2.0; }
      return sum / norm;
    }
    return { noise, fbm };
  }

  // Farbverläufe: [Wert, r, g, b]
  function ramp(stops, t) {
    if (t <= stops[0][0]) return stops[0].slice(1);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]);
        return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
      }
    }
    return stops[stops.length - 1].slice(1);
  }

  const RAMPS = {
    terran: [[-1, 8, 28, 70], [-0.08, 18, 60, 120], [0.0, 40, 110, 160], [0.02, 196, 186, 140], [0.06, 70, 130, 60], [0.22, 46, 98, 44], [0.34, 120, 104, 74], [0.46, 150, 140, 130], [0.55, 240, 244, 250]],
    ocean: [[-1, 6, 22, 60], [0.1, 14, 58, 120], [0.24, 30, 110, 170], [0.27, 210, 200, 160], [0.31, 80, 140, 80], [0.45, 60, 110, 60]],
    desert: [[-1, 110, 64, 34], [-0.2, 160, 98, 52], [0.0, 204, 150, 90], [0.15, 226, 186, 124], [0.3, 180, 120, 70], [0.5, 240, 220, 190]],
    ice: [[-1, 90, 130, 170], [-0.15, 150, 190, 220], [0.0, 210, 230, 245], [0.2, 245, 250, 255], [0.4, 180, 210, 235]],
    lava: [[-1, 30, 12, 10], [-0.1, 55, 25, 20], [0.1, 80, 40, 30], [0.4, 110, 70, 55]],
    asteroid: [[-1, 70, 64, 58], [0, 120, 112, 100], [0.4, 160, 150, 138]],
    gas: [[-1, 150, 92, 52], [-0.4, 200, 150, 96], [-0.1, 232, 206, 160], [0.15, 196, 128, 76], [0.4, 240, 222, 188], [0.7, 170, 100, 60], [1, 220, 180, 130]],
  };
  const GAS_VARIANTS = [
    [[-1, 150, 92, 52], [-0.4, 200, 150, 96], [-0.1, 232, 206, 160], [0.15, 196, 128, 76], [0.4, 240, 222, 188], [0.7, 170, 100, 60], [1, 220, 180, 130]],
    [[-1, 40, 80, 140], [-0.4, 90, 140, 200], [-0.1, 170, 210, 240], [0.2, 70, 120, 190], [0.5, 200, 230, 250], [1, 60, 100, 170]],
    [[-1, 120, 90, 150], [-0.3, 170, 130, 190], [0.0, 220, 190, 230], [0.3, 140, 100, 170], [1, 200, 170, 220]],
  ];

  const TW = 224, TH = 112;
  const texCache = new Map();

  // Oberfläche als Equirektangular-Textur (nahtlos durch 3D-Rauschen auf der Kugel)
  function texture(pl) {
    const key = pl.seed + ':' + pl.type;
    if (texCache.has(key)) return texCache.get(key);
    const N = makeNoise(pl.seed * 7 + 13);
    const C = makeNoise(pl.seed * 3 + 101);
    const col = new Uint8ClampedArray(TW * TH * 3);
    const spec = new Uint8Array(TW * TH);      // Glanz (Wasser)
    const emit = new Uint8Array(TW * TH);      // Eigenleuchten (Lava)
    const cloud = new Uint8Array(TW * TH);     // Wolkendichte
    const city = new Uint8Array(TW * TH);      // mögliche Stadtlichter
    const type = pl.type;
    const rampStops = type === 'gas' ? GAS_VARIANTS[pl.seed % GAS_VARIANTS.length] : RAMPS[type];
    const seaLevel = type === 'terran' ? 0.0 : type === 'ocean' ? 0.24 : -9;
    for (let y = 0; y < TH; y++) {
      const lat = (y / TH - 0.5) * Math.PI;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < TW; x++) {
        const lon = (x / TW) * Math.PI * 2;
        const px = cl * Math.cos(lon), py = sl, pz = cl * Math.sin(lon);
        const i = y * TW + x;
        let h, c;
        if (type === 'gas') {
          const turb = N.fbm(px * 2, py * 2, pz * 2, 4) * 0.6;
          const bands = Math.sin(py * 14 + turb * 4 + N.fbm(px * 6, py * 1.5, pz * 6, 3) * 2.5);
          h = bands * 0.8 + turb * 0.5;
          c = ramp(rampStops, h);
          // großer Sturm
          const sx = Math.cos(1.2), sz = Math.sin(1.2);
          const d = Math.hypot(px - sx * Math.cos(0.35), (py + 0.35) * 1.8, pz - sz * Math.cos(0.35));
          if (d < 0.22) { const k = 1 - d / 0.22; c = [c[0] + (200 - c[0]) * k * 0.7, c[1] + (90 - c[1]) * k * 0.6, c[2] + (60 - c[2]) * k * 0.6]; }
        } else if (type === 'asteroid') {
          h = N.fbm(px * 4, py * 4, pz * 4, 5);
          const crater = Math.abs(N.noise(px * 9, py * 9, pz * 9));
          c = ramp(rampStops, h - crater * 0.4);
        } else {
          const scale = type === 'desert' ? 2.4 : type === 'lava' ? 3.0 : 1.8;
          h = N.fbm(px * scale, py * scale, pz * scale, 6, 2.1, 0.52);
          if (type === 'desert') h += Math.sin((px + pz) * 30 + N.noise(px * 5, py * 5, pz * 5) * 6) * 0.03;
          if (type === 'terran' || type === 'ice') h += Math.max(0, Math.abs(py) - 0.78) * 2.2; // Polkappen
          c = ramp(rampStops, h);
          if (seaLevel > -9 && h < seaLevel) spec[i] = 200;
          if (type === 'lava') {
            const crack = 1 - Math.abs(N.fbm(px * 4, py * 4, pz * 4, 4) * 2);
            const glow = Math.max(0, (crack - 0.82) / 0.18);
            emit[i] = Math.min(255, glow * 255);
            if (glow > 0) c = [c[0] + 230 * glow, c[1] + 90 * glow, c[2] + 20 * glow];
          }
          if ((type === 'terran' && h > seaLevel && h < 0.3) || (type === 'ocean' && h > seaLevel) || (type === 'desert' && h < 0.2) || type === 'ice') {
            const cn = N.noise(px * 12, py * 12, pz * 12);
            city[i] = cn > 0.25 ? Math.min(255, (cn - 0.25) * 600) : 0;
          }
        }
        if (type === 'terran' || type === 'ocean' || type === 'ice' || type === 'gas') {
          const cv = C.fbm(px * 2.5 + 3, py * 4, pz * 2.5, 5, 2.2, 0.55);
          const dens = type === 'gas' ? 0 : type === 'ice' ? 0.6 : 1;
          cloud[i] = Math.max(0, Math.min(255, (cv - 0.02) * 520 * dens));
        }
        if (type === 'lava') {
          const cv = C.fbm(px * 2, py * 3, pz * 2, 4);
          cloud[i] = Math.max(0, Math.min(140, (cv + 0.05) * 300));
        }
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
    }
    const t = { col, spec, emit, cloud, city, atmosphere: ATMOS[type] };
    texCache.set(key, t);
    return t;
  }
  const ATMOS = {
    terran: [110, 170, 255, 0.55], ocean: [90, 160, 255, 0.6], desert: [240, 190, 130, 0.35], ice: [190, 225, 255, 0.45],
    lava: [255, 110, 50, 0.4], asteroid: null, gas: [230, 200, 160, 0.35],
  };

  // Vorberechnete Kugelgeometrie je Pixelgröße
  const geoCache = new Map();
  function geometry(d) {
    if (geoCache.has(d)) return geoCache.get(d);
    const n = d * d;
    const u = new Float32Array(n), v = new Float32Array(n), shade = new Float32Array(n), mask = new Float32Array(n), rim = new Float32Array(n), specA = new Float32Array(n);
    const L = norm([-0.62, -0.42, 0.66]);
    const H = norm([L[0], L[1], L[2] + 1]);
    const r = d / 2;
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      const i = y * d + x;
      const nx = (x + 0.5 - r) / r, ny = (y + 0.5 - r) / r;
      const rr = nx * nx + ny * ny;
      if (rr > 1) { mask[i] = 0; continue; }
      const edge = Math.min(1, (1 - Math.sqrt(rr)) * r * 1.2); // weiche Kante
      const nz = Math.sqrt(1 - rr);
      mask[i] = edge;
      const lat = Math.asin(ny);
      const lon = Math.atan2(nx, nz);
      u[i] = (lon / (Math.PI * 2) + 1) % 1;
      v[i] = lat / Math.PI + 0.5;
      const dif = nx * L[0] + ny * L[1] + nz * L[2];
      shade[i] = dif;
      rim[i] = Math.pow(1 - nz, 2.2);
      const sp = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);
      specA[i] = Math.pow(sp, 40);
    }
    const g = { u, v, shade, mask, rim, specA };
    geoCache.set(d, g);
    return g;
  }
  function norm(a) { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }

  // Texturen werden schrittweise erzeugt (max. ~8 ms pro Bild), damit nichts ruckelt
  const pending = [];
  const pendingKeys = new Set();
  function ready(pl) { return texCache.has(pl.seed + ':' + pl.type); }
  function request(pl) {
    const key = pl.seed + ':' + pl.type;
    if (texCache.has(key) || pendingKeys.has(key)) return;
    pendingKeys.add(key); pending.push(pl);
  }
  function pump(budgetMs) {
    const t0 = performance.now();
    while (pending.length && performance.now() - t0 < (budgetMs || 8)) {
      const pl = pending.shift();
      texture(pl);
      pendingKeys.delete(pl.seed + ':' + pl.type);
    }
  }

  // Rendert einen Planeten auf eine Leinwand der Größe d×d
  const renderCache = new Map();
  function render(pl, d, rot, cityLevel, fineSteps) {
    d = Math.max(4, Math.round(d));
    const steps = fineSteps || (d > 60 ? 720 : d > 24 ? 240 : 90);
    const q = Math.floor(((rot % 1) + 1) % 1 * steps);
    const key = pl.id + ':' + pl.seed + ':' + d;
    let entry = renderCache.get(key);
    const cl = Math.round((cityLevel || 0) * 10);
    if (entry && entry.q === q && entry.cl === cl) return entry.canvas;
    if (!entry) {
      const c = document.createElement('canvas'); c.width = d; c.height = d;
      entry = { canvas: c, ctx: c.getContext('2d'), img: null };
      entry.img = entry.ctx.createImageData(d, d);
      renderCache.set(key, entry);
      if (renderCache.size > 600) renderCache.delete(renderCache.keys().next().value);
    }
    entry.q = q; entry.cl = cl;
    const tex = texture(pl), g = geometry(d);
    const data = entry.img.data;
    const ro = q / steps, co = ro * 1.35;
    const cityK = (cityLevel || 0);
    const atm = tex.atmosphere;
    const smooth = d > 56;
    for (let i = 0, n = d * d; i < n; i++) {
      const m = g.mask[i];
      const o = i * 4;
      if (m <= 0) { data[o + 3] = 0; continue; }
      let r, gg, b, cloudA, ti, spV, emV, ciV;
      if (smooth) {
        // Bilineare Abtastung: weiche Küsten und Wolken bei großen Darstellungen
        let fx = ((g.u[i] + ro) % 1) * TW - 0.5; if (fx < 0) fx += TW;
        let fy = g.v[i] * TH - 0.5; if (fy < 0) fy = 0; if (fy > TH - 1) fy = TH - 1;
        const x0 = Math.floor(fx) % TW, x1 = (x0 + 1) % TW, y0 = Math.floor(fy), y1 = Math.min(TH - 1, y0 + 1);
        const ax = fx - Math.floor(fx), ay = fy - y0;
        const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
        const i00 = (y0 * TW + x0) * 3, i10 = (y0 * TW + x1) * 3, i01 = (y1 * TW + x0) * 3, i11 = (y1 * TW + x1) * 3;
        const col = tex.col;
        r = col[i00] * w00 + col[i10] * w10 + col[i01] * w01 + col[i11] * w11;
        gg = col[i00 + 1] * w00 + col[i10 + 1] * w10 + col[i01 + 1] * w01 + col[i11 + 1] * w11;
        b = col[i00 + 2] * w00 + col[i10 + 2] * w10 + col[i01 + 2] * w01 + col[i11 + 2] * w11;
        ti = (ay < 0.5 ? y0 : y1) * TW + (ax < 0.5 ? x0 : x1);
        const j00 = i00 / 3, j10 = i10 / 3, j01 = i01 / 3, j11 = i11 / 3;
        const bl = a => a[j00] * w00 + a[j10] * w10 + a[j01] * w01 + a[j11] * w11;
        spV = bl(tex.spec); emV = bl(tex.emit); ciV = bl(tex.city);
        let cfx = ((g.u[i] + co) % 1) * TW - 0.5; if (cfx < 0) cfx += TW;
        const c0 = Math.floor(cfx) % TW, c1 = (c0 + 1) % TW, cax = cfx - Math.floor(cfx), cl = tex.cloud;
        cloudA = ((cl[y0 * TW + c0] * (1 - cax) + cl[y0 * TW + c1] * cax) * (1 - ay) + (cl[y1 * TW + c0] * (1 - cax) + cl[y1 * TW + c1] * cax) * ay) / 255;
      } else {
        const tx = Math.floor(((g.u[i] + ro) % 1) * TW) % TW;
        const ty = Math.min(TH - 1, Math.floor(g.v[i] * TH));
        ti = ty * TW + tx;
        r = tex.col[ti * 3]; gg = tex.col[ti * 3 + 1]; b = tex.col[ti * 3 + 2];
        const cx = Math.floor(((g.u[i] + co) % 1) * TW) % TW;
        cloudA = tex.cloud[ty * TW + cx] / 255;
        spV = tex.spec[ti]; emV = tex.emit[ti]; ciV = tex.city[ti];
      }
      if (cloudA > 0) { r += (245 - r) * cloudA; gg += (248 - gg) * cloudA; b += (255 - b) * cloudA; }
      const dif = g.shade[i];
      const light = Math.max(0, dif);
      const amb = 0.06;
      // weicher Terminator
      const lit = amb + (1 - amb) * Math.pow(light, 0.85);
      r *= lit; gg *= lit; b *= lit;
      // Glanzlicht auf Wasser
      if (spV && cloudA < 0.5) { const s = g.specA[i] * 220 * (1 - cloudA) * Math.min(1, spV / 200); r += s * 0.9; gg += s * 0.95; b += s; }
      // Nachtseite: Lava und Städte leuchten
      const night = Math.max(0, Math.min(1, (0.12 - dif) * 4));
      if (night > 0) {
        if (emV) { const e = emV / 255 * night; r += 255 * e; gg += 110 * e; b += 30 * e; }
        if (cityK > 0 && ciV) { const e = ciV / 255 * night * cityK * (1 - cloudA * 0.7); r += 255 * e; gg += 200 * e; b += 120 * e; }
      }
      // Atmosphäre am Rand
      if (atm) { const k = g.rim[i] * atm[3] * (0.25 + Math.max(0, dif + 0.3)); r += (atm[0] - r) * k; gg += (atm[1] - gg) * k; b += (atm[2] - b) * k; }
      data[o] = r; data[o + 1] = gg; data[o + 2] = b; data[o + 3] = 255 * m;
    }
    entry.ctx.putImageData(entry.img, 0, 0);
    return entry.canvas;
  }

  // Zeichnet Planet inkl. Atmosphärenschein und Ringen
  function draw(ctx, x, y, r, pl, t, opts) {
    opts = opts || {};
    const dpr = opts.dpr || 1;
    // Textur hat ~112 Texel pro sichtbarer Halbkugel: darüber glatt hochskalieren statt Blockpixel
    const px = Math.max(4, Math.min(320, Math.round(r * 2 * dpr)));
    const spin = (opts.spin || 1) * 0.004 * (1 + (pl.seed % 7) / 7);
    const cityLevel = pl.owner != null ? Math.min(1, 0.25 + (pl.pop || 0) / 14) : 0;
    const atm = ATMOS[pl.type];
    if (atm && r > 2.5) {
      const g = ctx.createRadialGradient(x, y, r * 0.92, x, y, r * 1.28);
      g.addColorStop(0, `rgba(${atm[0]},${atm[1]},${atm[2]},${atm[3] * 0.55})`);
      g.addColorStop(1, `rgba(${atm[0]},${atm[1]},${atm[2]},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.28, 0, Math.PI * 2); ctx.fill();
    }
    const hasRing = pl.type === 'gas' && pl.seed % 3 !== 0;
    if (hasRing && r > 3) drawRing(ctx, x, y, r, pl, true);
    if (ready(pl) || opts.force) {
      const c = render(pl, px, t * spin, cityLevel, opts.steps);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
    } else {
      request(pl);
      const base = RAMPS[pl.type] || RAMPS.asteroid;
      const mid = base[Math.floor(base.length / 2)];
      const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, `rgb(${mid[1] + 40},${mid[2] + 40},${mid[3] + 40})`); g.addColorStop(1, 'rgb(10,12,20)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (hasRing && r > 3) drawRing(ctx, x, y, r, pl, false);
  }
  function drawRing(ctx, x, y, r, pl, back) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.35);
    ctx.beginPath();
    if (back) ctx.rect(-r * 2.4, -r * 2, r * 4.8, r * 2); else ctx.rect(-r * 2.4, 0, r * 4.8, r * 2);
    ctx.clip();
    for (let i = 0; i < 4; i++) {
      const rr = r * (1.45 + i * 0.16);
      ctx.strokeStyle = `rgba(${210 - i * 15},${190 - i * 10},${160 - i * 5},${back ? 0.35 : 0.6 - i * 0.08})`;
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  ST.PlanetGfx = { draw, render, texture, makeNoise, pump, request, ready };
})();
