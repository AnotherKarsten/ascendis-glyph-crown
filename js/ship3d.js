// Ascendis: Glyph Crown – 3D-Ansicht eines Schiffs (eigene kleine Software-3D, flach schattiert, drehbar)
(function () {
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // Schiffsbaupläne: Rumpf aus Querschnitten (x, halbe Breite, halbe Höhe, z-Versatz) und Anbauten.
  // turrets: [x, y, Größe, Rohre]; guns: feste Bugkanonen [x, y, z]; mast: [x, Höhe, y]
  const DESIGNS = {
    scout: { body: [[1, 0, 0, 0], [0.7, 0.07, 0.05, 0], [0.25, 0.13, 0.09, 0], [-0.35, 0.12, 0.09, 0], [-0.6, 0.08, 0.07, 0]],
      wings: [[0.05, -0.35, -0.5, 0.42, 0.02, -0.02]], fins: [[-0.2, -0.55, 0.22]], engines: [[-0.6, 0, 0, 0.07]], sensorDish: [0.0, 0.17], canopy: 0.55, stripe: [1, 2] },
    colony: { body: [[0.9, 0, 0, 0], [0.72, 0.09, 0.09, 0], [0.4, 0.13, 0.13, 0], [-0.5, 0.13, 0.13, 0], [-0.8, 0.11, 0.11, 0]],
      ring: [0.0, 0.42, 0.05], dome: [0.42, 0.13], engines: [[-0.8, -0.07, 0, 0.06], [-0.8, 0.07, 0, 0.06]], windows: 4, stripe: [1, 2] },
    freighter: { body: [[0.95, 0, 0, 0], [0.78, 0.11, 0.09, 0], [0.55, 0.13, 0.11, 0], [-0.7, 0.09, 0.07, 0], [-0.85, 0.09, 0.07, 0]],
      containers: true, engines: [[-0.85, -0.07, 0, 0.06], [-0.85, 0.07, 0, 0.06]], canopy: 0.72, stripe: [1, 2] },
    transport: { body: [[1, 0, 0, 0], [0.72, 0.16, 0.1, 0], [0.3, 0.28, 0.16, 0], [-0.55, 0.28, 0.16, 0], [-0.8, 0.21, 0.13, 0]],
      engines: [[-0.8, -0.12, 0, 0.07], [-0.8, 0.12, 0, 0.07]], turrets: [[0.1, 0, 0.8, 2]], windows: 7, canopy: 0.62, stripe: [2, 3], ramp: true, droppods: 3 },
    gunboat: { body: [[0.85, 0, 0, 0], [0.6, 0.1, 0.07, 0], [0.15, 0.17, 0.11, 0], [-0.4, 0.17, 0.11, 0], [-0.6, 0.13, 0.09, 0]],
      turrets: [[0.22, 0, 0.9, 2]], racks: [[-0.05, 0.12], [-0.05, -0.12]], fins: [[-0.3, -0.58, 0.16]], engines: [[-0.6, -0.07, 0, 0.06], [-0.6, 0.07, 0, 0.06]], canopy: 0.55, stripe: [2, 3] },
    fighter: { body: [[1, 0, 0, 0], [0.65, 0.06, 0.05, 0], [0.2, 0.11, 0.08, 0], [-0.35, 0.13, 0.08, 0], [-0.62, 0.1, 0.07, 0]],
      wings: [[0.15, -0.4, -0.38, 0.66, 0.025, 0]], tipPods: 0.66, fins: [[-0.25, -0.6, 0.2]], engines: [[-0.62, -0.06, 0, 0.055], [-0.62, 0.06, 0, 0.055]], guns: [[0.2, 0.4, -0.01], [0.2, -0.4, -0.01]], canopy: 0.45, stripe: [1, 2] },
    raider: { body: [[1, 0, 0, 0], [0.7, 0.06, 0.04, 0], [0.2, 0.11, 0.07, 0], [-0.4, 0.12, 0.07, 0], [-0.7, 0.1, 0.06, 0]],
      wings: [[0.05, -0.48, -0.66, 0.52, 0.02, -0.01]], fins: [[-0.32, -0.68, 0.2]], guns: [[0.3, 0.16, -0.01], [0.3, -0.16, -0.01]], tipPods: 0.52,
      engines: [[-0.7, -0.07, 0, 0.05], [-0.7, 0.07, 0, 0.05], [-0.7, 0, 0.04, 0.045]], canopy: 0.5, stripe: [1, 3] },
    destroyer: { body: [[1, 0, 0, 0], [0.82, 0.06, 0.05, 0], [0.5, 0.14, 0.1, 0], [0.0, 0.17, 0.12, 0], [-0.55, 0.17, 0.12, 0], [-0.85, 0.13, 0.1, 0]],
      turrets: [[0.58, 0, 0.85, 1], [0.34, 0, 0.85, 2]], flak: [[-0.12, 0.12], [-0.12, -0.12], [-0.62, 0.1], [-0.62, -0.1]], cells: [[0.1, 0, 3, 2]],
      bridge: [-0.3, 0.12], mast: [-0.42, 0.3], fins: [[-0.5, -0.82, 0.2]], engines: [[-0.85, -0.07, 0, 0.06], [-0.85, 0.07, 0, 0.06]], windows: 5, stripe: [2, 3] },
    cruiser: { body: [[1, 0, 0, 0], [0.8, 0.07, 0.05, 0], [0.45, 0.17, 0.11, 0], [0.05, 0.23, 0.14, 0], [-0.5, 0.23, 0.14, 0], [-0.85, 0.17, 0.11, 0]],
      sponsons: [[-0.1, -0.6, 0.34, 0.06, 0.05]], fins: [[-0.45, -0.82, 0.24]], engines: [[-0.85, -0.1, 0, 0.075], [-0.85, 0.1, 0, 0.075]],
      turrets: [[0.38, 0, 1, 2], [0.05, 0, 1, 2]], bridge: [-0.4, 0.14], windows: 6, stripe: [2, 3], mast: [-0.47, 0.3] },
    escort: { body: [[0.95, 0, 0, 0], [0.75, 0.1, 0.07, 0], [0.4, 0.2, 0.12, 0], [-0.5, 0.22, 0.13, 0], [-0.85, 0.17, 0.1, 0]],
      hangar: [0.25, -0.35], turrets: [[0.55, 0, 0.85, 2]], flak: [[-0.6, 0.12], [-0.6, -0.12]], bridge: [-0.4, 0.13], mast: [-0.5, 0.26],
      engines: [[-0.85, -0.09, 0, 0.065], [-0.85, 0.09, 0, 0.065]], windows: 5, stripe: [1, 2] },
    assault: { body: [[0.95, 0, 0, 0], [0.75, 0.14, 0.1, 0], [0.4, 0.26, 0.15, 0], [-0.5, 0.27, 0.16, 0], [-0.85, 0.21, 0.13, 0]],
      turrets: [[0.52, 0, 0.95, 2], [0.18, 0, 0.95, 2]], droppods: 5, bombbay: [0.1, -0.45], ramp: true, bridge: [-0.45, 0.14], mast: [-0.55, 0.26],
      engines: [[-0.85, -0.13, 0, 0.07], [-0.85, 0, 0.02, 0.075], [-0.85, 0.13, 0, 0.07]], windows: 6, stripe: [2, 3] },
    sporeship: { body: [[0.9, 0, 0, 0], [0.7, 0.1, 0.1, 0], [0.3, 0.16, 0.16, 0], [-0.4, 0.15, 0.15, 0], [-0.75, 0.1, 0.1, 0]],
      spores: [[0.25, 0.17, 0.07, 0.075], [0.25, -0.17, 0.07, 0.075], [-0.05, 0.19, 0.09, 0.085], [-0.05, -0.19, 0.09, 0.085], [-0.33, 0.16, 0.07, 0.07], [-0.33, -0.16, 0.07, 0.07], [0.05, 0, 0.18, 0.08]],
      dome: [0.6, 0.09], engines: [[-0.75, -0.06, 0, 0.055], [-0.75, 0.06, 0, 0.055]], fins: [[-0.35, -0.65, 0.16]], stripe: [1, 2] },
    lancer: { body: [[1, 0, 0, 0], [0.85, 0.05, 0.04, 0], [0.4, 0.1, 0.08, 0], [-0.3, 0.18, 0.1, 0], [-0.8, 0.16, 0.09, 0]],
      lance: [-0.25, 1.18, -0.09, 0.035], wings: [[-0.1, -0.5, -0.7, 0.42, 0.02, 0]], bridge: [-0.45, 0.09], fins: [[-0.45, -0.75, 0.2]],
      engines: [[-0.8, -0.09, 0, 0.075], [-0.8, 0.09, 0, 0.075]], stripe: [1, 3] },
    drone: { body: [[0.8, 0, 0, 0], [0.55, 0.1, 0.1, 0], [0.1, 0.14, 0.14, 0], [-0.4, 0.12, 0.12, 0], [-0.6, 0.08, 0.08, 0]],
      ram: true, xfins: [-0.25, -0.58, 0.16], eye: 0.62, engines: [[-0.6, 0, 0, 0.075]], stripe: [1, 2] },
    carrier: { body: [[1, 0, 0, 0], [0.85, 0.12, 0.06, 0], [0.55, 0.3, 0.1, 0], [-0.6, 0.32, 0.11, 0], [-0.95, 0.26, 0.1, 0]],
      deck: [0.82, -0.88], hangar: [0.4, -0.5], island: [-0.25, 0.2], turrets: [[0.6, 0.18, 0.7, 2], [0.6, -0.18, 0.7, 2]], flak: [[-0.75, 0.22], [-0.75, -0.22]],
      engines: [[-0.95, -0.2, 0, 0.07], [-0.95, -0.07, 0, 0.07], [-0.95, 0.07, 0, 0.07], [-0.95, 0.2, 0, 0.07]] },
    battleship: { body: [[1, 0, 0, 0], [0.85, 0.09, 0.06, 0], [0.55, 0.2, 0.13, 0], [0.15, 0.28, 0.17, 0], [-0.5, 0.3, 0.17, 0], [-0.95, 0.24, 0.14, 0]],
      sponsons: [[0.0, -0.7, 0.44, 0.09, 0.06]], fins: [[-0.55, -0.92, 0.3]], engines: [[-0.95, -0.15, 0, 0.08], [-0.95, 0, 0.02, 0.09], [-0.95, 0.15, 0, 0.08]],
      turrets: [[0.55, 0, 1.15, 2], [0.27, 0, 1.15, 2], [-0.12, 0.2, 0.9, 2], [-0.12, -0.2, 0.9, 2]], bridge: [-0.55, 0.2], windows: 9, stripe: [2, 4], mast: [-0.62, 0.42] },
    siege: { body: [[0.9, 0, 0, 0], [0.8, 0.2, 0.12, 0], [0.5, 0.3, 0.17, 0], [-0.6, 0.32, 0.18, 0], [-0.95, 0.26, 0.15, 0]],
      bigGun: [0.15, 0], bombbay: [0.3, -0.6], cells: [[-0.35, 0.17, 3, 3], [-0.35, -0.17, 3, 3]], sponsons: [[0.35, -0.75, 0.38, 0.07, 0.08]],
      bridge: [-0.65, 0.16], mast: [-0.72, 0.36], engines: [[-0.95, -0.16, 0, 0.085], [-0.95, 0, 0.02, 0.09], [-0.95, 0.16, 0, 0.085]], windows: 8, stripe: [2, 3] },
    phantom: { body: [[1, 0, 0, 0], [0.75, 0.08, 0.04, 0], [0.3, 0.2, 0.07, 0], [-0.4, 0.24, 0.08, 0], [-0.75, 0.18, 0.06, 0]],
      dark: true, wings: [[0.2, -0.5, -0.8, 0.72, 0.02, 0]], tipPods: 0.72, lance: [-0.1, 1.08, -0.07, 0.025], glowlines: true, canopy: 0.55,
      fins: [[-0.4, -0.72, 0.16]], engines: [[-0.75, -0.1, 0, 0.07], [-0.75, 0.1, 0, 0.07]], stripe: [2, 3] },
    leviathan: { body: [[1, 0, 0, 0], [0.88, 0.1, 0.07, 0], [0.6, 0.24, 0.15, 0], [0.2, 0.32, 0.19, 0], [-0.5, 0.34, 0.2, 0], [-0.95, 0.28, 0.17, 0]],
      turrets: [[0.6, 0, 1.2, 3], [0.33, 0, 1.2, 3], [0.0, 0.22, 0.95, 2], [0.0, -0.22, 0.95, 2], [-0.3, 0.22, 0.95, 2], [-0.3, -0.22, 0.95, 2]],
      lance: [0.3, 1.15, -0.13, 0.04], hangar: [-0.1, -0.55], sponsons: [[-0.2, -0.75, 0.5, 0.08, 0.07]], bridge: [-0.62, 0.22], mast: [-0.7, 0.46],
      fins: [[-0.6, -0.92, 0.3]], engines: [[-0.95, -0.21, 0, 0.08], [-0.95, -0.07, 0.02, 0.09], [-0.95, 0.07, 0.02, 0.09], [-0.95, 0.21, 0, 0.08]], windows: 10, stripe: [2, 4] },
    citadel: { body: [[0.72, 0, 0, 0], [0.62, 0.3, 0.24, 0], [0.32, 0.46, 0.32, 0], [-0.32, 0.46, 0.32, 0], [-0.62, 0.3, 0.24, 0], [-0.72, 0.02, 0.02, 0]],
      hring: [0.78, 0.035], towers: [[0.15, 0.25, 0.22], [0.15, -0.25, 0.22], [-0.2, 0, 0.3]], turrets: [[0.5, 0.15, 0.9, 2], [0.5, -0.15, 0.9, 2], [-0.45, 0.2, 0.9, 2], [-0.45, -0.2, 0.9, 2]],
      cells: [[0.25, 0, 4, 3]], mast: [-0.2, 0.62], engines: [[-0.66, -0.15, 0, 0.06], [-0.66, 0.15, 0, 0.06]], windows: 9, stripe: [1, 2] },
  };

  function seeded(n) { let a = n; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };

  function buildMesh(cls) {
    const d = DESIGNS[cls] || DESIGNS.fighter;
    const faces = [], parts = [], partOf = new Map();
    // Jedes Bauteil (gleicher Bezugspunkt c) bildet eine Gruppe; der Rumpf ist eine eigene Gruppe
    let hullPart = null;
    const add = (v, mat, c, seam, hull) => {
      let pid;
      if (hull) { if (hullPart == null) { hullPart = parts.length; parts.push({ hull: true, c: [0, 0, 0] }); } pid = hullPart; }
      else if (partOf.has(c)) pid = partOf.get(c);
      else { pid = parts.length; parts.push({ hull: false, c }); partOf.set(c, pid); }
      faces.push({ v, mat, c, seam, part: pid });
    };
    const zTop = x => (d.body.find(b => b[0] <= x) || d.body[d.body.length - 1])[2];
    const hwAt = x => (d.body.find(b => b[0] <= x) || d.body[d.body.length - 1])[1];
    // Halbe Rumpfbreite, zwischen den Querschnitten interpoliert (für Teile, die außen auf der Bordwand sitzen)
    const hwI = x => { const B = d.body; for (let i = 0; i < B.length - 1; i++) if (x <= B[i][0] && x >= B[i + 1][0]) { const t = (B[i][0] - x) / (B[i][0] - B[i + 1][0] || 1); return B[i][1] + (B[i + 1][1] - B[i][1]) * t; } return x > B[0][0] ? 0 : B[B.length - 1][1]; };
    // Rumpf: 12-eckige, leicht kantige Querschnitte
    const SEG = 12, ex = 2.6;
    const ring = ([x, hw, hh, zc]) => Array.from({ length: SEG }, (_, k) => {
      const a = k / SEG * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      return [x, hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), zc + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / ex) * (s < 0 ? 0.8 : 1)];
    });
    const rings = d.body.map(ring);
    for (let i = 0; i < rings.length - 1; i++) {
      const A = rings[i], B = rings[i + 1], cx = (d.body[i][0] + d.body[i + 1][0]) / 2, cz = (d.body[i][3] + d.body[i + 1][3]) / 2;
      for (let k = 0; k < SEG; k++) {
        const k2 = (k + 1) % SEG, ang = (k + 0.5) / SEG * Math.PI * 2, up = Math.sin(ang);
        let mat = up > 0.35 ? 'hull' : up < -0.35 ? 'under' : 'side';
        if (d.stripe && i >= d.stripe[0] && i < d.stripe[1] && up > 0.55) mat = 'stripe';
        add([A[k], A[k2], B[k2], B[k]], mat, [cx, 0, cz], true, true);
      }
    }
    const tail = rings[rings.length - 1], tb = d.body[d.body.length - 1];
    add(tail.slice().reverse(), 'engine', [tb[0] + 0.1, 0, tb[3]], false, true);
    const box = (cx, cy, cz, sx, sy, sz, mat) => {
      const P = (a, b, c) => [cx + a * sx, cy + b * sy, cz + c * sz];
      const c = [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)];
      [[4, 5, 6, 7], [3, 2, 1, 0], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]].forEach(q => add(q.map(k => c[k]), mat, [cx, cy, cz]));
    };
    // Zylinder/Kegel zwischen zwei beliebigen Punkten (Rohre, Masten, Streben)
    const cylP = (p0, p1, r0, r1, mat, capMat, n = 12) => {
      const w = norm(sub(p1, p0)), ref = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = norm(cross(w, ref)), v = cross(w, u);
      const ringAt = (p, r) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s]; });
      const A = ringAt(p0, r0), B = ringAt(p1, r1), mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
      for (let k = 0; k < n; k++) add([A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]], mat, mid, true);
      const caps = Array.isArray(capMat) ? capMat : [capMat || mat, capMat || mat];
      if (r0 > 1e-4) add(A.slice().reverse(), caps[0], mid);
      if (r1 > 1e-4) add(B.slice(), caps[1], mid);
    };
    const cyl = (x0, x1, y, z, r0, r1, mat, capMat, n = 12) => cylP([x0, y, z], [x1, y, z], r0, r1, mat, capMat, n);
    const vcyl = (x, y, z0, z1, r, mat, n = 12, r1) => cylP([x, y, z0], [x, y, z1], r, r1 == null ? r : r1, mat, mat, n);
    const ball = (x, y, z, r, mat, n = 10, m = 6, half) => {
      for (let j = half ? m / 2 : 0; j < m; j++) for (let k = 0; k < n; k++) {
        const p = (jj, kk) => { const t = -Math.PI / 2 + jj / m * Math.PI, a = kk / n * Math.PI * 2; return [x + Math.cos(a) * Math.cos(t) * r, y + Math.sin(a) * Math.cos(t) * r, z + Math.sin(t) * r]; };
        add([p(j, k), p(j, k + 1), p(j + 1, k + 1), p(j + 1, k)], mat, [x, y, z], true);
      }
    };
    const dome = (x, y, z, r, mat) => ball(x, y, z, r, mat, 12, 8, true);
    // Kegelstumpf aus einem Grundriss (Geschützhäuser, Aufbauten); Deckfläche skaliert und verschoben
    const frustum = (poly, cx, cy, z0, z1, k, dx, mat, topMat) => {
      const Bt = poly.map(([x, y]) => [cx + x, cy + y, z0]), Tp = poly.map(([x, y]) => [cx + x * k + dx, cy + y * k, z1]), n = poly.length, c = [cx, cy, (z0 + z1) / 2];
      for (let i = 0; i < n; i++) add([Bt[i], Bt[(i + 1) % n], Tp[(i + 1) % n], Tp[i]], mat, c);
      add(Tp.slice(), topMat || mat, c); add(Bt.slice().reverse(), mat, c);
    };
    // Parabolantenne: Schale, Innenfläche, Speisehorn mit Streben
    const dish = (c, dir, r) => {
      const w = norm(dir), ref = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u = norm(cross(w, ref)), v = cross(w, u), n = 14;
      const rim = Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * r); });
      const mid = Array.from({ length: n }, (_, k) => { const a = (k + 0.5) / n * Math.PI * 2; return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * r * 0.55 - w[i] * r * 0.22); });
      const back = c.map((q, i) => q - w[i] * r * 0.34);
      for (let k = 0; k < n; k++) { add([back, mid[k], rim[(k + 1) % n], rim[k]], 'turret', c); add([back, mid[(k + n - 1) % n], rim[k], mid[k]], 'turret', c); }
      add(rim.slice().reverse(), 'dishIn', c.map((q, i) => q - w[i] * r));
      const feed = c.map((q, i) => q + w[i] * r * 0.75);
      cylP(c.map((q, i) => q - w[i] * r * 0.05), feed, r * 0.07, r * 0.05, 'detail', 'detail', 6);
      ball(feed[0], feed[1], feed[2], r * 0.12, 'detail', 8, 4);
      cylP(back, back.map((q, i) => q - w[i] * r * 0.35), r * 0.12, r * 0.14, 'detail', 'detail', 8);
    };
    // Geschütz: Blende, verjüngtes Rohr, Verstärkungsring, Mündungsbremse mit dunkler Mündung
    const gun = (x, y, z, len, r) => {
      cyl(x - len * 0.04, x + len * 0.2, y, z, r * 1.9, r * 1.7, 'turret', 'detail');
      cyl(x + len * 0.2, x + len * 0.86, y, z, r * 1.2, r, 'barrel', 'barrel');
      cyl(x + len * 0.5, x + len * 0.56, y, z, r * 1.4, r * 1.4, 'detail', 'detail');
      cyl(x + len * 0.86, x + len, y, z, r * 1.55, r * 1.45, 'barrel', ['barrel', 'bore']);
    };
    // Geschützturm: Drehkranz, abgeschrägtes Panzerhaus, Entfernungsmesser, 1-3 Rohre
    const turret = (x, y, z, s, nb) => {
      vcyl(x, y, z - 0.02 * s, z + 0.012 * s, 0.058 * s, 'detail', 14);
      const poly = [[0.055, -0.032], [0.055, 0.032], [0.01, 0.052], [-0.06, 0.05], [-0.075, 0.02], [-0.075, -0.02], [-0.06, -0.05], [0.01, -0.052]].map(([a, b]) => [a * s, b * s]);
      frustum(poly, x, y, z + 0.012 * s, z + 0.056 * s, 0.8, -0.008 * s, 'turret', 'hull');
      for (const sd of [1, -1]) { cyl(x - 0.045 * s, x - 0.005 * s, y + sd * 0.054 * s, z + 0.04 * s, 0.009 * s, 0.009 * s, 'detail', ['detail', 'glass'], 8); }
      box(x - 0.03 * s, y, z + 0.06 * s, 0.018 * s, 0.022 * s, 0.006 * s, 'detail');
      const offs = nb === 3 ? [-0.026, 0, 0.026] : nb === 2 ? [-0.017, 0.017] : [0];
      for (const o of offs) gun(x + 0.045 * s, y + o * s, z + 0.032 * s, 0.17 * s, 0.0085 * s);
    };
    // Mast mit Plattform, Querträger, Parabolspiegel und Positionslicht
    const mast = (x, y, z0, h) => {
      cylP([x, y, z0], [x, y, z0 + h], 0.016, 0.007, 'detail', 'detail', 10);
      vcyl(x, y, z0 + h * 0.45, z0 + h * 0.45 + 0.014, 0.032, 'turret', 12);
      cylP([x, y - 0.055, z0 + h * 0.72], [x, y + 0.055, z0 + h * 0.72], 0.006, 0.006, 'detail', 'detail', 8);
      for (const sd of [1, -1]) ball(x, y + sd * 0.055, z0 + h * 0.72, 0.008, 'light', 6, 4);
      dish([x + 0.04, y, z0 + h * 0.3], [0.8, 0, 0.6], 0.045);
      ball(x, y, z0 + h + 0.008, 0.011, 'red', 8, 4);
    };
    // Flügel als flaches Prisma
    const wing = ([xr0, xr1, xtip, span, th, z], side) => {
      const s = side, w = [[xr0, 0.08 * s], [xtip + 0.12, span * s], [xtip - 0.06, span * s], [xr1, 0.08 * s]];
      const T = w.map(([x, y]) => [x, y, z + th]), Bt = w.map(([x, y]) => [x, y, z - th]);
      add(T, 'hull', [xr0, span * s * 0.5, z]); add(Bt.slice().reverse(), 'under', [xr0, span * s * 0.5, z]);
      for (let k = 0; k < 4; k++) add([T[k], T[(k + 1) % 4], Bt[(k + 1) % 4], Bt[k]], 'side', [(xr0 + xr1) / 2, span * s * 0.5, z]);
      add([[xtip + 0.12, span * s, z + th * 1.1], [xtip - 0.06, span * s, z + th * 1.1], [xtip - 0.04, span * s * 0.86, z + th * 1.1], [xtip + 0.1, span * s * 0.86, z + th * 1.1]], 'stripe', [xtip, span * s, z]);
      if (d.glowlines) add([[xr0 - 0.02, 0.1 * s, z + th * 1.15], [xtip + 0.08, span * s * 0.84, z + th * 1.15], [xtip + 0.05, span * s * 0.84, z + th * 1.15], [xr0 - 0.06, 0.1 * s, z + th * 1.15]], 'glowline', [xr0, span * s * 0.5, z]);
    };
    const fin = ([x0, x1, h]) => {
      const zb = zTop(x0) * 0.8;
      const P = [[x0, 0, zb], [x1, 0, zb], [x1 + 0.04, 0, zb + h], [x1 + 0.14, 0, zb + h]];
      const L = P.map(([x, y, z]) => [x, -0.014, z]), R = P.map(([x, y, z]) => [x, 0.014, z]);
      add(L, 'hull', [x0, -1, zb]); add(R.slice().reverse(), 'hull', [x0, 1, zb]);
      add([L[3], L[2], R[2], R[3]], 'stripe', [x0, 0, zb]); add([L[0], L[3], R[3], R[0]], 'side', [x0 + 1, 0, zb]);
      ball(x1 + 0.09, 0, zb + h + 0.006, 0.01, 'red', 6, 4);
    };
    (d.wings || []).forEach(w => { wing(w, 1); wing(w, -1); });
    if (d.tipPods) {
      const w = d.wings[0];
      for (const s of [1, -1]) { cyl(w[2] - 0.12, w[2] + 0.12, d.tipPods * s, w[5], 0.026, 0.022, 'turret', 'engine'); gun(w[2] + 0.1, d.tipPods * s, w[5], 0.16, 0.007); }
    }
    (d.fins || []).forEach(fin);
    if (d.xfins) { const [x0, x1, h] = d.xfins; for (const a of [0.8, 2.35, 3.95, 5.5]) { const c = Math.cos(a), sn = Math.sin(a), r0 = hwAt(x0) * 0.9;
      const P = [[x0, r0, 0], [x1, r0 * 0.8, 0], [x1 + 0.04, r0 + h, 0], [x1 + 0.14, r0 + h, 0]].map(([x, r]) => [x, c * r, sn * r]);
      const off = [0, -sn * 0.012, c * 0.012];
      const A = P.map(p => [p[0] + off[0], p[1] + off[1], p[2] + off[2]]), B = P.map(p => [p[0] - off[0], p[1] - off[1], p[2] - off[2]]);
      add(A, 'hull', [x0, c * r0 - off[1] * 9, sn * r0 - off[2] * 9]); add(B.slice().reverse(), 'side', [x0, c * r0 + off[1] * 9, sn * r0 + off[2] * 9]);
      add([A[3], A[2], B[2], B[3]], 'stripe', [x0, 0, 0]); } }
    // Seitliche Ausleger (Hangars, Geschützgalerien)
    for (const [x, x1, y, h, th] of (d.sponsons || [])) for (const s of [1, -1]) {
      box((x + x1) / 2, y * s, 0, (x - x1) / 2, h, th, 'side');
      box((x + x1) / 2 + 0.02, (y - h) * s * 0.8, 0, (x - x1) / 2 * 0.55, (y - h) * 0.25, th * 0.55, 'hull');
      box((x + x1) / 2, y * s, th + 0.012, (x - x1) / 2 * 0.9, h * 0.7, 0.012, 'hull');
      for (let k = 0; k < 4; k++) box(x - 0.05 - k * ((x - x1) / 4.2), y * s + h * s * 1.02, 0, 0.025, 0.006, 0.012, 'light');
      turret((x + x1) / 2 + 0.05, y * s, th + 0.024, 0.7, 2);
    }
    // Brücke
    if (d.bridge) {
      const [bx, bh] = d.bridge, zt = zTop(bx), by = d.bridge[2] || 0;
      const poly = [[0.12, -0.05], [0.12, 0.05], [0.06, 0.075], [-0.11, 0.075], [-0.11, -0.075], [0.06, -0.075]];
      frustum(poly, bx, by, zt - 0.01, zt + bh, 0.82, -0.01, 'bridge', 'hull');
      frustum(poly.map(([a, b]) => [a * 0.8, b * 1.15]), bx + 0.01, by, zt + bh, zt + bh + 0.045, 0.85, -0.005, 'bridge', 'hull');
      box(bx + 0.098, by, zt + bh + 0.026, 0.004, 0.072, 0.01, 'light');
      for (let k = 0; k < 4; k++) box(bx + 0.103 - 0.002, by - 0.045 + k * 0.03, zt + bh * 0.62, 0.004, 0.01, 0.008, 'light');
    }
    if (d.island) {
      const [ix, iy] = d.island, zt = zTop(ix);
      for (const s of [iy]) {
        frustum([[0.14, -0.035], [0.14, 0.035], [-0.14, 0.045], [-0.14, -0.045]], ix, s, zt - 0.01, zt + 0.12, 0.85, -0.01, 'bridge', 'hull');
        box(ix + 0.12, s, zt + 0.095, 0.004, 0.035, 0.012, 'light');
        mast(ix - 0.05, s, zt + 0.12, 0.2);
      }
    }
    if (d.mast) { const [ax, ah] = d.mast, my = d.mast[2] || 0; mast(ax, my, zTop(ax) + (d.bridge ? d.bridge[1] + 0.04 : 0), ah); }
    if (d.sensorDish) { const [x, h] = d.sensorDish; cylP([x, 0, zTop(x) * 0.9], [x, 0, zTop(x) + h * 0.7], 0.014, 0.01, 'detail', 'detail', 10); dish([x, 0, zTop(x) + h], [0.45, 0, 0.9], 0.075); }
    // Geschütztürme
    for (const [x, y, sz, nb] of (d.turrets || [])) turret(x, y, zTop(x) * 0.95, sz || 1, nb || 1);
    for (const [x, y, z] of (d.guns || [])) { cyl(x - 0.12, x + 0.02, y, z, 0.022, 0.018, 'turret', 'detail'); gun(x, y, z, 0.18, 0.008); }
    // Flugabwehr: Vierlingslafetten
    for (const [x, y] of (d.flak || [])) {
      const z = zTop(x) * 0.92;
      vcyl(x, y, z - 0.01, z + 0.018, 0.035, 'detail', 10);
      ball(x, y, z + 0.018, 0.03, 'turret', 10, 6, true);
      for (const o of [-0.012, 0.012]) for (const q of [0.008, 0.024]) cyl(x + 0.01, x + 0.085, y + o, z + q, 0.0045, 0.004, 'barrel', ['barrel', 'bore'], 8);
    }
    // Raketenzellen (Senkrechtstarter)
    for (const [x, y, nx, ny] of (d.cells || [])) {
      const z = zTop(x) * 0.98;
      box(x, y, z + 0.006, nx * 0.024 + 0.008, ny * 0.024 + 0.008, 0.012, 'detail');
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const cx = x - (nx - 1) * 0.024 + i * 0.048, cy = y - (ny - 1) * 0.024 + j * 0.048;
        box(cx, cy, z + 0.02, 0.019, 0.019, 0.004, 'turret'); box(cx, cy, z + 0.025, 0.012, 0.012, 0.002, (i + j) % 3 ? 'bore' : 'stripe');
      }
    }
    // Schwere Belagerungskanone
    if (d.bigGun) {
      const [x, y] = d.bigGun, z = zTop(x);
      vcyl(x, y, z - 0.02, z + 0.025, 0.12, 'detail', 16);
      frustum([[0.1, -0.06], [0.1, 0.06], [0.02, 0.1], [-0.13, 0.1], [-0.15, 0], [-0.13, -0.1], [0.02, -0.1]], x, y, z + 0.025, z + 0.1, 0.8, -0.015, 'turret', 'hull');
      cyl(x + 0.05, x + 0.2, y, z + 0.065, 0.045, 0.04, 'turret', 'detail');
      cyl(x + 0.2, x + 0.75, y, z + 0.065, 0.028, 0.022, 'barrel', 'barrel');
      for (const q of [0.32, 0.45, 0.58]) cyl(q + x, q + x + 0.03, y, z + 0.065, 0.034, 0.034, 'detail', 'detail');
      cyl(x + 0.75, x + 0.84, y, z + 0.065, 0.036, 0.033, 'barrel', ['barrel', 'bore']);
      for (const sd of [1, -1]) cyl(x - 0.12, x + 0.04, y + sd * 0.08, z + 0.07, 0.018, 0.018, 'detail', ['detail', 'glass']);
    }
    // Spinalwaffe (Lanze) mit Spulenringen und Emitter
    if (d.lance) {
      const [x0, x1, z, r] = d.lance;
      cyl(x0, x1 - 0.12, 0, z, r, r * 0.9, 'barrel', 'detail', 14);
      for (let q = x0 + 0.12; q < x1 - 0.2; q += 0.11) cyl(q, q + 0.035, 0, z, r * 1.45, r * 1.45, 'coil', 'detail', 14);
      cyl(x1 - 0.12, x1, 0, z, r * 1.2, r * 0.6, 'detail', ['detail', 'glow'], 14);
      for (const sd of [1, -1]) cylP([x0 + 0.25, sd * hwAt(x0 + 0.25) * 0.5, zTop(x0 + 0.25) * -0.3], [x0 + 0.4, sd * r * 0.8, z], 0.01, 0.01, 'detail', 'detail', 6);
    }
    // Rammsporn und Sensorauge der Drohne
    if (d.ram) {
      const nose = d.body[0][0];
      cyl(nose - 0.28, nose + 0.18, 0, 0, 0.1, 0.0, 'stripe', 'detail', 12);
      for (const a of [0, 1.57, 3.14, 4.71]) cylP([nose - 0.2, Math.cos(a) * 0.09, Math.sin(a) * 0.09], [nose + 0.04, Math.cos(a) * 0.15, Math.sin(a) * 0.15], 0.04, 0, 'barrel', 'barrel', 8);
    }
    if (d.eye) { ball(d.eye - 0.12, 0, 0.08, 0.04, 'eye', 10, 6); }
    // Kampfdeck und Hangartore
    if (d.deck) {
      const [x0, x1] = d.deck, z = Math.max(...d.body.map(b => b[2])) * 0.98 + 0.012;
      const hw = Math.min(hwAt(x0 - 0.3), hwAt(x1 + 0.1)) * 0.9;
      frustum([[x0 - x0, -hw * 0.5], [0, hw * 0.5], [x1 - x0, hw], [x1 - x0, -hw]], x0, 0, z - 0.02, z, 1, 0, 'side', 'deck');
      for (let q = x0 - 0.1; q > x1 + 0.05; q -= 0.14) box(q, 0, z + 0.002, 0.04, 0.006, 0.002, 'light');
      for (const sd of [1, -1]) box((x0 + x1) / 2, sd * hw * 0.85, z + 0.002, (x0 - x1) / 2 * 0.85, 0.004, 0.002, 'stripe');
    }
    if (d.hangar) {
      const [x0, x1] = d.hangar;
      for (const s of [1, -1]) { const y = (Math.max(hwI(x0), hwI(x1)) + 0.004) * s;
        box((x0 + x1) / 2, y, -0.01, (x0 - x1) / 2, 0.006, 0.045, 'hangar');
        box((x0 + x1) / 2, y + 0.004 * s, 0.04, (x0 - x1) / 2, 0.006, 0.005, 'light');
        for (let q = x1 + 0.08; q < x0; q += 0.09) box(q, y + 0.004 * s, -0.01, 0.005, 0.006, 0.045, 'detail'); }
    }
    // Abwurfkapseln und Bombenschacht
    if (d.droppods) {
      const st = d.body[2], st2 = d.body[d.body.length - 2];
      for (const s of [1, -1]) for (let k = 0; k < d.droppods; k++) {
        const x = st[0] - 0.12 - k * ((st[0] - st2[0] - 0.1) / d.droppods), y = s * hwI(x) * 0.97;
        cylP([x, y, -0.04], [x, y + s * 0.035, -0.04], 0.035, 0.03, 'turret', ['turret', 'stripe'], 10);
      }
    }
    if (d.bombbay) {
      const [x0, x1] = d.bombbay, z = -Math.min(...d.body.slice(1).map(b => b[2])) * 0.8;
      box((x0 + x1) / 2, 0, z - 0.004, (x0 - x1) / 2, 0.07, 0.006, 'hangar');
      for (let q = x1 + 0.06; q < x0; q += 0.1) for (const sd of [1, -1]) cyl(q - 0.035, q + 0.035, sd * 0.035, z - 0.01, 0.014, 0.012, 'barrel', 'stripe', 8);
    }
    if (d.racks) for (const [x, y] of d.racks) { const z = -0.1;
      box(x, y, z + 0.025, 0.08, 0.01, 0.01, 'detail');
      cyl(x - 0.09, x + 0.08, y, z, 0.02, 0.016, 'barrel', 'stripe', 10);
      for (const a of [0.5, 2.1, 3.7, 5.3]) box(x - 0.08, y + Math.cos(a) * 0.022, z + Math.sin(a) * 0.022, 0.015, 0.003 + Math.abs(Math.cos(a)) * 0.01, 0.003 + Math.abs(Math.sin(a)) * 0.01, 'stripe'); }
    // Sporenkapseln
    for (const [x, y, z, r] of (d.spores || [])) { ball(x, y, z, r, 'bio', 12, 8); ball(x + r * 0.35, y, z + r * 0.45, r * 0.4, 'biolight', 8, 4); cylP([x, y * 0.4, z * 0.4], [x, y, z], 0.015, 0.02, 'detail', 'detail', 6); }
    // Stationsring und Türme der Zitadelle
    if (d.hring) {
      const [R, r] = d.hring, n = 28, m = 6;
      for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
        const P = (ii, kk) => { const a = ii / n * Math.PI * 2, b = kk / m * Math.PI * 2, rr = R + Math.cos(b) * r; return [Math.cos(a) * rr, Math.sin(a) * rr, Math.sin(b) * r]; };
        const ac = (i + 0.5) / n * Math.PI * 2;
        add([P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)], k === 0 && i % 2 ? 'light' : k === 1 ? 'hull' : 'side', [Math.cos(ac) * R, Math.sin(ac) * R, 0], true);
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; cylP([Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0], [Math.cos(a) * (R - r), Math.sin(a) * (R - r), 0], 0.022, 0.018, 'side', 'detail', 8); }
    }
    for (const [x, y, h] of (d.towers || [])) { const z = zTop(x) * 0.95; vcyl(x, y, z - 0.02, z + h, 0.07, 'hull', 14, 0.055); vcyl(x, y, z + h * 0.4, z + h * 0.4 + 0.02, 0.08, 'detail', 14); dome(x, y, z + h, 0.055, 'glass');
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; box(x + Math.cos(a) * 0.066, y + Math.sin(a) * 0.066, z + h * 0.7, 0.006, 0.006, 0.012, 'light'); } }
    // Cockpit / Kuppel
    if (d.canopy) { const st = d.body.find(b => b[0] <= d.canopy) || d.body[1]; dome(d.canopy - 0.06, 0, st[2] * 0.8, Math.max(0.035, st[1] * 0.55), 'glass'); }
    if (d.dome) dome(d.dome[0], 0, d.dome[1] * 0.9, d.dome[1] * 0.85, 'glass');
    // Wohnring der Kolonieschiffe
    if (d.ring) {
      const [x, R, r] = d.ring, n = 20, m = 6;
      for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
        const P = (ii, kk) => { const a = ii / n * Math.PI * 2, b = kk / m * Math.PI * 2; const rr = R + Math.cos(b) * r; return [x + Math.sin(b) * r, Math.cos(a) * rr, Math.sin(a) * rr]; };
        add([P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)], k === 0 && i % 2 ? 'light' : k === 0 ? 'glass' : 'hull', [x, Math.cos((i + 0.5) / n * Math.PI * 2) * R, Math.sin((i + 0.5) / n * Math.PI * 2) * R], true);
      }
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; cylP([x, Math.cos(a) * 0.12, Math.sin(a) * 0.12], [x, Math.cos(a) * (R - r), Math.sin(a) * (R - r)], 0.02, 0.016, 'side', 'detail', 8); }
    }
    // Container der Frachter
    if (d.containers) {
      const cols = ['cargo', 'cargo2', 'cargo3', 'cargo'];
      for (let i = 0; i < 5; i++) for (const s of [1, -1]) for (let l = 0; l < 2; l++) {
        const cx = 0.38 - i * 0.22, cy = s * 0.17, cz = -0.05 + l * 0.11;
        box(cx, cy, cz, 0.095, 0.075, 0.05, cols[(i + l + (s > 0 ? 1 : 0)) % 4]);
        for (const q of [-0.06, -0.02, 0.02, 0.06]) box(cx + q, cy + s * 0.077, cz, 0.006, 0.002, 0.044, 'detail');
      }
    }
    if (d.ramp) box(0.25, 0, -0.17, 0.2, 0.12, 0.012, 'under');
    // Fensterreihen
    if (d.windows) {
      const st = d.body[2], st2 = d.body[d.body.length - 2];
      for (const s of [1, -1]) for (let k = 0; k < d.windows; k++) {
        const x = st[0] - 0.06 - k * ((st[0] - st2[0]) / d.windows);
        box(x, s * (hwI(x) + 0.006), 0.015, 0.018, 0.006, 0.01, 'light');
      }
    }
    // Kleinteile auf der Oberseite
    const rnd = seeded(cls.length * 977 + 13);
    const mid = d.body[Math.floor(d.body.length / 2)];
    const nDet = Math.round(3 + mid[1] * 25);
    for (let k = 0; k < nDet; k++) {
      const x = mid[0] + 0.3 - rnd() * 0.75, y = (rnd() - 0.5) * mid[1] * 0.9;
      box(x, y, zTop(x) * 0.97, 0.02 + rnd() * 0.03, 0.012 + rnd() * 0.02, 0.008 + rnd() * 0.012, 'detail');
    }
    // Triebwerke mit Düsen, Kühlrippen
    const engines = [];
    for (const [x, y, z, r] of d.engines) {
      cyl(x + 0.12, x - 0.02, y, z, r * 0.95, r, 'engine', 'engine', 14);
      for (const q of [0.08, 0.03]) cyl(x + q, x + q - 0.015, y, z, r * 1.08, r * 1.08, 'detail', 'detail', 14);
      cyl(x - 0.02, x - 0.07, y, z, r, r * 1.15, 'nozzle', ['nozzle', 'glow'], 14);
      engines.push([x - 0.08, y, z, r]);
    }
    if (d.dark) for (const f of faces) if (DARK[f.mat]) f.mat = DARK[f.mat];
    // Lage jedes Bauteils relativ zur Rumpfachse: entscheidet, ob es vor oder hinter dem Rumpf liegt
    const xs = d.body.map(b => b[0]), xMax = Math.max(...xs), xMin = Math.min(...xs);
    for (const p of parts) {
      if (p.hull) continue;
      p.o = [p.c[0] - Math.max(xMin, Math.min(xMax, p.c[0])), p.c[1], p.c[2]];
    }
    return { faces, engines, parts };
  }
  const DARK = { hull: 'dhull', side: 'dside', under: 'dunder', turret: 'dside', bridge: 'dhull', detail: 'dunder' };

  const MAT = {
    hull: [200, 208, 222], side: [132, 142, 160], under: [78, 86, 104], stripe: null, bridge: [218, 224, 236], light: [170, 230, 255],
    turret: [168, 178, 194], barrel: [96, 104, 118], glass: [110, 200, 255], cargo: [196, 140, 70], cargo2: [90, 150, 190], cargo3: [170, 80, 70],
    engine: [64, 70, 86], nozzle: [90, 96, 112], glow: [170, 215, 255], detail: [150, 160, 178],
    bore: [14, 16, 22], dishIn: [214, 220, 232], red: [255, 70, 60], coil: [80, 170, 255], eye: [255, 60, 50], deck: [70, 76, 90], hangar: [255, 170, 80],
    bio: [96, 170, 92], biolight: [190, 255, 150], glowline: [140, 110, 255], dhull: [70, 74, 92], dside: [48, 52, 66], dunder: [30, 32, 42],
  };
  const EMISSIVE = { light: 1.0, glass: 0.35, glow: 1.2, red: 0.9, coil: 0.6, eye: 1.0, hangar: 0.55, biolight: 0.8, glowline: 1.0, bio: 0.1 };

  function setupGL(gl, mesh) {
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec3 p; attribute vec4 c; varying vec4 v; void main(){ v = c; gl_Position = vec4(p, 1.0); }'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec4 v; void main(){ gl_FragColor = vec4(v.rgb * v.a, v.a); }'));
    gl.linkProgram(prog);
    let tris = 0, lines = 0;
    for (const f of mesh.faces) { tris += (f.v.length - 2) * 3; if (!f.seam) lines += f.v.length * 2; }
    return { prog, aP: gl.getAttribLocation(prog, 'p'), aC: gl.getAttribLocation(prog, 'c'), bp: gl.createBuffer(), bc: gl.createBuffer(),
      pos: new Float32Array(tris * 3), col: new Float32Array(tris * 4), lpos: new Float32Array(lines * 3 + 3), lcol: new Float32Array(lines * 4 + 4) };
  }
  function create(canvas, cls, color) {
    const mesh = buildMesh(cls);
    const fc = hexRgb(color || '#4da3ff');
    const V = { yaw: -0.7, pitch: 0.45, drag: null, auto: true, t0: performance.now() };
    const dpr = window.devicePixelRatio || 1;
    // Breite an den Container anpassen, Seitenverhältnis beibehalten
    const pw = canvas.parentElement ? canvas.parentElement.clientWidth : 0;
    const W = pw > 50 ? pw : canvas.width, H = Math.round(W * canvas.height / canvas.width);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; canvas.width = W * dpr; canvas.height = H * dpr;
    const base = canvas.getContext('2d');
    let ctx = base;
    // Schiff mit WebGL und Tiefenpuffer zeichnen: keine Reihenfolgefehler, kein Flackern beim Drehen.
    // Ohne WebGL bleibt der alte Weg (Malerverfahren) als Rückfall.
    let gl = null, fx = null, glc = null, fxc = null;
    try {
      if (canvas.parentElement) {
        glc = document.createElement('canvas'); fxc = document.createElement('canvas');
        for (const c of [glc, fxc]) { c.width = W * dpr; c.height = H * dpr; c.className = 's3d-layer'; c.style.width = W + 'px'; c.style.height = H + 'px'; canvas.insertAdjacentElement('afterend', c); }
        canvas.parentElement.insertBefore(fxc, glc.nextSibling);
        gl = glc.getContext('webgl', { antialias: true, premultipliedAlpha: true, alpha: true });
        fx = fxc.getContext('2d');
        if (!gl) { glc.remove(); fxc.remove(); fx = null; }
      }
    } catch (e) { gl = null; }
    const G3 = gl ? setupGL(gl, mesh) : null;
    function drawGL(rot, proj, cy, sy, cp, sp) {
      const { pos, col, lpos, lcol } = G3;
      let vi = 0, li = 0;
      for (const f of mesh.faces) {
        const r = f.v.map(rot);
        let nx = 0, ny = 0, nz = 0;
        for (let q = 0; q < r.length; q++) { const a = r[q], b = r[(q + 1) % r.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
        const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
        let gx = 0, gy = 0, gz = 0; for (const p of r) { gx += p[0]; gy += p[1]; gz += p[2]; } gx /= r.length; gy /= r.length; gz /= r.length;
        // Beidseitig beleuchten: die sichtbare Seite zeigt immer zum Betrachter (bei y = -3)
        if (nx * gx + ny * (gy + 3) + nz * gz > 0) { nx = -nx; ny = -ny; nz = -nz; }
        const base = f.mat === 'stripe' ? fc : MAT[f.mat];
        const dif = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const sky = 0.12 * Math.max(0, nz), rim = Math.pow(1 - Math.abs(ny), 3) * 0.35;
        const k = 0.22 + 0.78 * dif + sky + (EMISSIVE[f.mat] || 0);
        const spec = Math.pow(dif, 24) * (f.mat === 'glass' ? 160 : 80);
        const cr = Math.min(255, base[0] * k + spec + rim * 60) / 255, cg = Math.min(255, base[1] * k + spec + rim * 90) / 255, cb = Math.min(255, base[2] * k + spec + rim * 140) / 255;
        const P = f.v.map(proj).map(p => [p.x / W * 2 - 1, 1 - p.y / H * 2, p.z / 4]);
        for (let t = 1; t < P.length - 1; t++) for (const q of [P[0], P[t], P[t + 1]]) {
          pos[vi * 3] = q[0]; pos[vi * 3 + 1] = q[1]; pos[vi * 3 + 2] = q[2];
          col[vi * 4] = cr; col[vi * 4 + 1] = cg; col[vi * 4 + 2] = cb; col[vi * 4 + 3] = 1; vi++;
        }
        // feine Panellinien an Anbauten (wie bisher), Rumpf nahtlos
        if (!f.seam) for (let q = 0; q < P.length; q++) for (const e of [P[q], P[(q + 1) % P.length]]) {
          lpos[li * 3] = e[0]; lpos[li * 3 + 1] = e[1]; lpos[li * 3 + 2] = e[2];
          lcol[li * 4] = 0.04 * 0.45; lcol[li * 4 + 1] = 0.055 * 0.45; lcol[li * 4 + 2] = 0.094 * 0.45; lcol[li * 4 + 3] = 0.45; li++;
        }
      }
      gl.viewport(0, 0, glc.width, glc.height);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(G3.prog);
      const draw = (P, C, n, mode) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, G3.bp); gl.bufferData(gl.ARRAY_BUFFER, P.subarray(0, n * 3), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(G3.aP, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(G3.aP);
        gl.bindBuffer(gl.ARRAY_BUFFER, G3.bc); gl.bufferData(gl.ARRAY_BUFFER, C.subarray(0, n * 4), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(G3.aC, 4, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(G3.aC);
        gl.drawArrays(mode, 0, n);
      };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
      draw(pos, col, vi, gl.TRIANGLES);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      draw(lpos, lcol, li, gl.LINES);
      gl.depthMask(true);
    }
    canvas.addEventListener('pointerdown', e => { V.drag = { x: e.clientX, y: e.clientY, yaw: V.yaw, pitch: V.pitch }; V.auto = false; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!V.drag) return; V.yaw = V.drag.yaw + (e.clientX - V.drag.x) * 0.01; V.pitch = Math.max(-1.2, Math.min(1.2, V.drag.pitch + (e.clientY - V.drag.y) * 0.01)); });
    canvas.addEventListener('pointerup', () => { V.drag = null; setTimeout(() => { if (!V.drag) V.auto = true; }, 2500); });
    const stars = Array.from({ length: 90 }, () => [Math.random() * W, Math.random() * H, Math.random() * 1.2 + 0.2]);
    const L = (() => { const l = [-0.5, -0.6, 0.65], m = Math.hypot(...l); return l.map(x => x / m); })();
    let last = performance.now();
    function frame(now) {
      if (!canvas.isConnected) return;
      const dt = (now - last) / 1000; last = now;
      if (V.auto) V.yaw += dt * 0.45;
      const t = (now - V.t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.7);
      bg.addColorStop(0, '#16213d'); bg.addColorStop(1, '#04060d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      for (const [x, y, r] of stars) { ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.4 * Math.abs(Math.sin(t + x))})`; ctx.fillRect(x, y, r, r); }
      // Bodengitter für Raumgefühl
      ctx.strokeStyle = 'rgba(77,163,255,0.1)'; ctx.lineWidth = 1;
      const cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), cp = Math.cos(V.pitch), sp = Math.sin(V.pitch);
      const S = Math.min(W * 0.4, H * 0.56);
      const proj = ([x, y, z]) => {
        // Schiff: +x vorn, y seitlich, z oben → Weltdrehung
        let X = x * cy - y * sy, Y = x * sy + y * cy, Z = z;
        const Y2 = Y * cp - Z * sp, Z2 = Y * sp + Z * cp;
        const persp = 3 / (3 + Y2);
        return { x: W / 2 + X * S * persp, y: H / 2 - Z2 * S * persp, z: Y2 };
      };
      // ferner Planet und Schatten auf dem Gitter
      const pg = ctx.createRadialGradient(W * 0.86, H * 0.95, 0, W * 0.86, H * 0.95, H * 0.55);
      pg.addColorStop(0, 'rgba(70,120,200,0.35)'); pg.addColorStop(0.6, 'rgba(40,70,140,0.12)'); pg.addColorStop(1, 'rgba(40,70,140,0)');
      ctx.fillStyle = pg; ctx.fillRect(0, 0, W, H);
      for (let g = -2; g <= 2; g++) {
        const a = proj([g * 0.5, -1.2, -0.6]), b = proj([g * 0.5, 1.2, -0.6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const c = proj([-1.2, g * 0.5, -0.6]), e = proj([1.2, g * 0.5, -0.6]); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      }
      { const c0 = proj([0, 0, -0.6]); const sh = ctx.createRadialGradient(c0.x, c0.y, 0, c0.x, c0.y, S * 0.9);
        sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh;
        ctx.save(); ctx.translate(c0.x, c0.y); ctx.scale(1, 0.25 + 0.5 * Math.abs(sp)); ctx.beginPath(); ctx.arc(0, 0, S * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      const rot = ([x, y, z]) => { const X = x * cy - y * sy, Y = x * sy + y * cy; return [X, Y * cp - z * sp, Y * sp + z * cp]; };
      if (gl) drawGL(rot, proj, cy, sy, cp, sp);
      else {
      const list = [];
      const groups = mesh.parts.map(() => []);
      for (const f of mesh.faces) {
        const r = f.v.map(rot);
        // Normale (im gedrehten Raum)
        // Normale nach Newell (robust auch bei entarteten Vierecken)
        let nx = 0, ny = 0, nz = 0;
        for (let q = 0; q < r.length; q++) { const a = r[q], b = r[(q + 1) % r.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
        const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
        // nach außen ausrichten (Bezug: Mittelpunkt des Bauteils)
        const ctr = rot(f.c || [0, 0, 0]);
        const fcx = r.reduce((s, p) => s + p[0], 0) / r.length - ctr[0], fcy = r.reduce((s, p) => s + p[1], 0) / r.length - ctr[1], fcz = r.reduce((s, p) => s + p[2], 0) / r.length - ctr[2];
        if (nx * fcx + ny * fcy + nz * fcz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        // Rückseiten weglassen, perspektivisch korrekt: Betrachter sitzt bei y = -3
        const gx = fcx + ctr[0], gy = fcy + ctr[1], gz = fcz + ctr[2];
        if (nx * gx + ny * (gy + 3) + nz * gz > 0.002) continue;
        groups[f.part].push({ f, r, n: [nx, ny, nz], depth: gy });
      }
      // Malerreihenfolge nach Bauteilen: Anbauten hinter dem Rumpf, dann Rumpf, dann Anbauten davor.
      // So verdeckt eine große Rumpfplatte nie einen Aufbau, der auf der sichtbaren Seite sitzt.
      const back = [], front = [];
      let hullG = null;
      mesh.parts.forEach((p, i) => {
        const g = groups[i]; if (!g.length) return;
        g.sort((a, b) => b.depth - a.depth);
        if (p.hull) { hullG = g; return; }
        // Tiefe des Bauteils; der Abstand von der Rumpfachse zählt dreifach, damit Aufbauten auf Auslegern
        // (z. B. ein Turm auf einer Seitengalerie) immer nach ihrem Träger gezeichnet werden
        const side = rot(p.o)[1], rad = rot([0, p.c[1], p.c[2]])[1];
        (side < 0 ? front : back).push({ g, d: rot(p.c)[1] + 2 * rad });
      });
      back.sort((a, b) => b.d - a.d); front.sort((a, b) => b.d - a.d);
      for (const x of back) list.push(...x.g);
      if (hullG) list.push(...hullG);
      for (const x of front) list.push(...x.g);
      for (const it of list) {
        const pts = it.f.v.map(proj);
        const base = it.f.mat === 'stripe' ? fc : MAT[it.f.mat];
        const dif = Math.max(0, it.n[0] * L[0] + it.n[1] * L[1] + it.n[2] * L[2]);
        // Licht: Sonne, Himmelslicht von oben, bläuliches Randlicht
        const sky = 0.12 * Math.max(0, it.n[2]);
        const rim = Math.pow(1 - Math.abs(it.n[1]), 3) * 0.35;
        const k = 0.22 + 0.78 * dif + sky + (EMISSIVE[it.f.mat] || 0);
        const spec = Math.pow(Math.max(0, dif), 24) * (it.f.mat === 'glass' ? 160 : 80);
        const col = [base[0] * k + spec + rim * 60, base[1] * k + spec + rim * 90, base[2] * k + spec + rim * 140].map(v => Math.min(255, Math.round(v)));
        ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill();
        // Rumpfsegmente nahtlos, Anbauten mit feinen Panellinien
        if (it.f.seam) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8; } else { ctx.strokeStyle = 'rgba(10,14,24,0.45)'; ctx.lineWidth = 0.6; }
        ctx.stroke();
      }
      }
      // Triebwerksglühen (bei WebGL auf einer eigenen Ebene über dem Schiff)
      const ectx = gl ? fx : ctx;
      if (gl) { fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, W, H); }
      ctx = ectx;
      ctx.globalCompositeOperation = 'lighter';
      for (const [x, y, z, r] of mesh.engines) {
        const p = proj([x, y, z]);
        const fl = 1 + 0.15 * Math.sin(t * 30 + y * 9);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * S * 2.2 * fl);
        g.addColorStop(0, 'rgba(230,245,255,0.95)'); g.addColorStop(0.3, 'rgba(110,180,255,0.6)'); g.addColorStop(1, 'rgba(40,90,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * S * 2.2 * fl, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx = base;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  ST.Ship3D = { create, buildMesh };
})();
