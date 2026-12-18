// Ascendis: Glyph Crown – Darstellung der Sternenkarte (Canvas, HiDPI-scharf, lebendiger Hintergrund)
(function () {
  const D = ST.DATA, G = ST.Game;

  const R = {
    canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
    cam: { x: 0, y: 0, zoom: 1 },
    lens: {}, camTarget: null, planetPos: [],
    bg: null, nebula: null, nebula2: null, time: 0,
    hover: null, sel: null, // {type:'system'|'fleet', id}
    destMode: false, mouse: { x: 0, y: 0 },
    effects: [], comets: [], nextComet: 4,
  };

  function init(canvas) {
    R.canvas = canvas; R.ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }
  function resize() {
    R.dpr = Math.max(1, window.devicePixelRatio || 1);
    const rect = R.canvas.getBoundingClientRect();
    R.w = rect.width; R.h = rect.height;
    R.canvas.width = Math.round(rect.width * R.dpr); R.canvas.height = Math.round(rect.height * R.dpr);
    if (!R.bg) buildBackground();
  }

  // Sternenhimmel in drei Ebenen für Parallaxe
  function buildBackground() {
    const layers = [];
    const rnd = mulberry(1234);
    for (let l = 0; l < 3; l++) {
      const c = document.createElement('canvas');
      const size = 1024;
      c.width = size; c.height = size;
      const x = c.getContext('2d');
      const n = [900, 300, 70][l];
      for (let i = 0; i < n; i++) {
        const px = rnd() * size, py = rnd() * size;
        const r = [0.45, 0.8, 1.3][l] * (0.6 + rnd() * 0.8);
        const tint = rnd();
        const col = tint < 0.15 ? '170,200,255' : tint < 0.25 ? '255,220,180' : tint < 0.3 ? '255,180,170' : '255,255,255';
        const a = 0.3 + rnd() * 0.6;
        if (l === 2) {
          const g = x.createRadialGradient(px, py, 0, px, py, r * 4);
          g.addColorStop(0, `rgba(${col},${a * 0.5})`); g.addColorStop(1, `rgba(${col},0)`);
          x.fillStyle = g; x.beginPath(); x.arc(px, py, r * 4, 0, Math.PI * 2); x.fill();
        }
        x.fillStyle = `rgba(${col},${a})`;
        x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
      }
      layers.push(c);
    }
    R.bg = layers;
  }

  // Funkelnde Sterne, Sternschnuppen und gelegentlich ein Komet
  function drawSky(ctx, t, z) {
    if (!R.twinkles) {
      const rnd = mulberry(777);
      R.twinkles = Array.from({ length: 46 }, () => ({ x: rnd() * 1024, y: rnd() * 1024, ph: rnd() * 100, sp: 0.15 + rnd() * 0.35, r: 0.8 + rnd() * 1.2,
        col: rnd() < 0.3 ? '170,205,255' : rnd() < 0.5 ? '255,225,190' : '255,255,255' }));
      R.nextMeteor = t + 3; R.nextComet = t + 25;
    }
    const f = 0.26;
    const ox = -(((R.cam.x * f * z) % 1024) + 1024) % 1024, oy = -(((R.cam.y * f * z) % 1024) + 1024) % 1024;
    for (const s of R.twinkles) {
      // kurzes, seltenes Aufblitzen
      const v = Math.sin(t * s.sp + s.ph);
      const a = Math.pow(Math.max(0, v), 14);
      if (a < 0.03) continue;
      for (let x = ox + s.x; x < R.w; x += 1024) for (let y = oy + s.y; y < R.h; y += 1024) {
        const L = s.r * (3 + a * 6);
        const g = ctx.createRadialGradient(x, y, 0, x, y, L);
        g.addColorStop(0, `rgba(${s.col},${0.9 * a})`); g.addColorStop(1, `rgba(${s.col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, L, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = `rgba(${s.col},${0.7 * a})`; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(x - L * 1.4, y); ctx.lineTo(x + L * 1.4, y); ctx.moveTo(x, y - L * 1.4); ctx.lineTo(x, y + L * 1.4); ctx.stroke();
      }
    }
    // Sternschnuppe
    if (t > R.nextMeteor && !R.meteor) {
      const a = Math.PI * (0.15 + Math.random() * 0.25) * (Math.random() < 0.5 ? 1 : -1) + (Math.random() < 0.5 ? 0 : Math.PI);
      R.meteor = { x: Math.random() * R.w, y: Math.random() * R.h * 0.7, a, t0: t, life: 0.7 + Math.random() * 0.5, sp: 500 + Math.random() * 300 };
      R.nextMeteor = t + 6 + Math.random() * 10;
    }
    if (R.meteor) {
      const m = R.meteor, p = (t - m.t0) / m.life;
      if (p > 1) R.meteor = null;
      else {
        const d = (t - m.t0) * m.sp, hx = m.x + Math.cos(m.a) * d, hy = m.y + Math.sin(m.a) * d;
        const tail = 90 * Math.sin(p * Math.PI);
        const g = ctx.createLinearGradient(hx, hy, hx - Math.cos(m.a) * tail, hy - Math.sin(m.a) * tail);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * Math.sin(p * Math.PI)})`); g.addColorStop(1, 'rgba(170,200,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx - Math.cos(m.a) * tail, hy - Math.sin(m.a) * tail); ctx.stroke(); ctx.lineCap = 'butt';
      }
    }
    // Komet: langsam, mit breitem Schweif
    if (t > R.nextComet && !R.comet) {
      const fromLeft = Math.random() < 0.5;
      R.comet = { x: fromLeft ? -60 : R.w + 60, y: R.h * (0.1 + Math.random() * 0.5), vx: (fromLeft ? 1 : -1) * (22 + Math.random() * 14), vy: 6 + Math.random() * 8, t0: t };
      R.nextComet = t + 70 + Math.random() * 60;
    }
    if (R.comet) {
      const c = R.comet, dt = t - c.t0, x = c.x + c.vx * dt, y = c.y + c.vy * dt;
      if (x < -120 || x > R.w + 120 || y > R.h + 120) R.comet = null;
      else {
        const ang = Math.atan2(c.vy, c.vx), L = 110;
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        const g = ctx.createLinearGradient(0, 0, -L, 0);
        g.addColorStop(0, 'rgba(190,230,255,0.55)'); g.addColorStop(1, 'rgba(120,170,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -2); ctx.quadraticCurveTo(-L * 0.5, -10, -L, -14); ctx.lineTo(-L, 14); ctx.quadraticCurveTo(-L * 0.5, 10, 0, 2); ctx.fill();
        const h = ctx.createRadialGradient(0, 0, 0, 0, 0, 7); h.addColorStop(0, 'rgba(255,255,255,0.95)'); h.addColorStop(1, 'rgba(160,210,255,0)');
        ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  // Nebel aus 3D-Rauschen: zwei Schichten, die sich gegeneinander langsam bewegen
  function buildNebula(state) {
    const N = ST.PlanetGfx.makeNoise(state.systems.length * 31 + Math.round(state.systems[0].x));
    const make = (scale, seedOff, palette, alpha) => {
      const w = Math.ceil(state.width * 2 / 6), h = Math.ceil(state.height * 2 / 6);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); const img = x.createImageData(w, h); const d = img.data;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const u = i / w * scale, v = j / h * scale * (h / w);
        const n = N.fbm(u + seedOff, v, seedOff * 0.3, 5, 2.1, 0.55);
        const n2 = N.fbm(u * 2.2 + 40, v * 2.2, seedOff, 4);
        const dens = Math.max(0, n * 1.6 + 0.08) * (0.7 + n2 * 0.6);
        const dust = Math.max(0, N.fbm(u * 3 + 9, v * 3, 2, 4) * 2 - 0.15);
        const k = Math.max(0, dens - dust * 0.6);
        const ci = Math.max(0, Math.min(palette.length - 1.001, (n2 + 0.5) * (palette.length - 1)));
        const a0 = palette[Math.floor(ci)], a1 = palette[Math.ceil(ci)], f = ci - Math.floor(ci);
        const o = (j * w + i) * 4;
        // Ränder ausblenden
        const edge = Math.min(1, Math.min(i, j, w - i, h - j) / (w * 0.08));
        d[o] = a0[0] + (a1[0] - a0[0]) * f; d[o + 1] = a0[1] + (a1[1] - a0[1]) * f; d[o + 2] = a0[2] + (a1[2] - a0[2]) * f;
        d[o + 3] = Math.min(255, k * 255 * alpha * edge);
      }
      x.putImageData(img, 0, 0);
      return c;
    };
    R.nebula = make(3.2, 1.7, [[70, 50, 170], [40, 110, 190], [150, 60, 150], [40, 150, 150]], 0.55);
    R.nebula2 = make(5.5, 7.3, [[200, 90, 140], [90, 70, 200], [60, 160, 200]], 0.3);
    // Verkehr zwischen Systemen eines Volks vorbereiten
    R.lanes = null;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const toScreen = (x, y) => ({ x: (x - R.cam.x) * R.cam.zoom + R.w / 2, y: (y - R.cam.y) * R.cam.zoom + R.h / 2 });
  const toWorld = (sx, sy) => ({ x: (sx - R.w / 2) / R.cam.zoom + R.cam.x, y: (sy - R.h / 2) / R.cam.zoom + R.cam.y });

  function centerOn(x, y) { R.cam.x = x; R.cam.y = y; R.camTarget = null; }
  // Sanft zu einem Punkt gleiten (z. B. wenn ein gewähltes System am Rand liegt)
  function glideTo(x, y) { R.camTarget = { x, y }; }
  // Lupe: das gewählte System wird sanft vergrößert, damit die Planeten gut anklickbar sind
  function lensOf(id) {
    const k = R.lens[id];
    if (!k) return 1;
    const e = k * k * (3 - 2 * k);
    const amt = Math.max(0.15, Math.min(0.9, 2 / Math.sqrt(R.cam.zoom) - 1));
    return 1 + amt * e;
  }
  function updateLens(dt) {
    const fid = R.sel && R.sel.type === 'system' ? R.sel.id : null;
    if (fid != null && !R.lens[fid]) R.lens[fid] = 0.001;
    for (const id in R.lens) {
      if (+id === fid) R.lens[id] = Math.min(1, R.lens[id] + dt * 4);
      else if ((R.lens[id] -= dt * 5) <= 0) delete R.lens[id];
    }
  }
  function clampCam(state) {
    R.cam.x = Math.max(-100, Math.min(state.width + 100, R.cam.x));
    R.cam.y = Math.max(-100, Math.min(state.height + 100, R.cam.y));
    R.cam.zoom = Math.max(0.35, Math.min(3.2, R.cam.zoom));
  }

  function drawPlanet(ctx, x, y, r, pl, t, opts) {
    ST.PlanetGfx.draw(ctx, x, y, r, pl, t, Object.assign({ dpr: R.dpr }, opts || {}));
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  function drawShipIcon(ctx, x, y, s, color, angle, cls, opts) { ST.ShipGfx.draw(ctx, x, y, s, color, angle, cls, Object.assign({ t: R.time }, opts || {})); }

  // ---------- Sterne ----------
  function drawStar(ctx, p, star, size, known, t, id) {
    const tw = 1 + Math.sin(t * 1.7 + id * 1.3) * 0.05;
    const core = size * 0.5;
    // Korona
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 5 * tw);
    g.addColorStop(0, star.glow + (known ? 0.65 : 0.3) + ')');
    g.addColorStop(0.25, star.glow + (known ? 0.2 : 0.08) + ')');
    g.addColorStop(1, star.glow + '0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, size * 5 * tw, 0, Math.PI * 2); ctx.fill();
    if (known) {
      // Strahlen
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.translate(p.x, p.y); ctx.rotate(0.3 + t * 0.01);
      for (let i = 0; i < 4; i++) {
        const len = size * (i % 2 ? 3.2 : 4.6) * tw;
        const sg = ctx.createLinearGradient(0, 0, len, 0);
        sg.addColorStop(0, star.glow + '0.5)'); sg.addColorStop(1, star.glow + '0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, -size * 0.12); ctx.lineTo(len, 0); ctx.lineTo(0, size * 0.12); ctx.fill();
        ctx.rotate(Math.PI / 2);
      }
      ctx.restore();
    }
    if (star.id === 'neutron' && known) {
      // Neutronenstern: rotierende Strahlungskegel und Akkretionsscheibe
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(p.x, p.y);
      ctx.save(); ctx.scale(1, 0.32); ctx.rotate(t * 0.6);
      const dg = ctx.createRadialGradient(0, 0, size * 0.5, 0, 0, size * 2.6);
      dg.addColorStop(0, 'rgba(160,220,255,0)'); dg.addColorStop(0.45, 'rgba(160,220,255,0.35)'); dg.addColorStop(1, 'rgba(120,160,255,0)');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, size * 2.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.rotate(t * 2.2 + id);
      for (const dir of [1, -1]) {
        const len = size * 7, bg = ctx.createLinearGradient(0, 0, 0, -len * dir);
        bg.addColorStop(0, 'rgba(210,240,255,0.75)'); bg.addColorStop(1, 'rgba(120,190,255,0)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-size * 0.15, 0); ctx.lineTo(-size * 0.9, -len * dir); ctx.lineTo(size * 0.9, -len * dir); ctx.lineTo(size * 0.15, 0); ctx.fill();
      }
      ctx.restore();
    }
    const cg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, core);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.5, known ? star.color : 'rgba(200,210,230,0.7)'); cg.addColorStop(1, star.glow + '0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(p.x, p.y, core, 0, Math.PI * 2); ctx.fill();
  }

  // ---------- Hauptzeichnung ----------
  function draw(state, dt) {
    if (R.camTarget) {
      const k = Math.min(1, dt * 7);
      R.cam.x += (R.camTarget.x - R.cam.x) * k; R.cam.y += (R.camTarget.y - R.cam.y) * k;
      if (Math.hypot(R.camTarget.x - R.cam.x, R.camTarget.y - R.cam.y) < 0.5) R.camTarget = null;
    }
    updateLens(dt);
    const ctx = R.ctx, z = R.cam.zoom, sz = Math.sqrt(z), baseSz = sz;
    R.time += dt;
    const t = R.time;
    ST.PlanetGfx.pump(6);
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    const bgG = ctx.createLinearGradient(0, 0, R.w, R.h);
    bgG.addColorStop(0, '#03050c'); bgG.addColorStop(1, '#070512');
    ctx.fillStyle = bgG; ctx.fillRect(0, 0, R.w, R.h);
    // Parallaxe-Sterne
    R.bg.forEach((layer, i) => {
      const f = [0.06, 0.14, 0.26][i];
      const ox = -(((R.cam.x * f * z) % 1024) + 1024) % 1024 - 0, oy = -(((R.cam.y * f * z) % 1024) + 1024) % 1024;
      for (let x = ox; x < R.w; x += 1024) for (let y = oy; y < R.h; y += 1024) ctx.drawImage(layer, x, y);
    });
    drawSky(ctx, t, z);
    if (!R.nebula) buildNebula(state);
    // Nebel (zwei Schichten mit leichter Eigenbewegung)
    const o = toScreen(-state.width / 2, -state.height / 2);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.drawImage(R.nebula, o.x, o.y, state.width * 2 * z, state.height * 2 * z);
    ctx.globalAlpha = 0.7 + Math.sin(t * 0.15) * 0.15;
    ctx.globalCompositeOperation = 'lighter';
    const drift = Math.sin(t * 0.03) * 30 * z;
    ctx.drawImage(R.nebula2, o.x + drift, o.y - drift * 0.5, state.width * 2 * z, state.height * 2 * z);
    ctx.restore();

    const me = state.factions[0];
    const explored = new Set(me.explored);

    if (R.focus && ST.SysView) ST.SysView.step(state, t);
    if (ST.StrategyMap.draw(ctx, state, R, toScreen, label, hexA, dt)) return;

    // Einflussgebiete der Völker
    for (const sys of state.systems) {
      if (!explored.has(sys.id)) continue;
      const owners = new Set(G.visiblePlanets(state, 0, sys).map(pl => pl.owner).filter(x => x != null));
      for (const oid of owners) {
        const p = toScreen(sys.x, sys.y);
        const r = 95 * z;
        const g = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r);
        g.addColorStop(0, hexA(state.factions[oid].color, 0.13)); g.addColorStop(1, hexA(state.factions[oid].color, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Systemansicht: ein System ist groß aufgezoomt (wie im Prolog), die weite Karte tritt zurück
    const foc = R.pro || R.focus;
    // Die weite Karte blendet beim Hineinzoomen weich aus und beim Herauszoomen weich ein (Prolog: hart)
    const wideA = !foc ? 1 : R.pro && !foc.departing ? (foc.k > 1.25 ? 0 : 1) : Math.max(0, Math.min(1, (2.2 - foc.k) / 1.0)), wide = wideA > 0.01;
    ctx.globalAlpha = wideA;
    // Reichweite der gewählten eigenen Flotte
    const selFleet = R.sel && R.sel.type === 'fleet' ? state.fleets.find(f => f.id === R.sel.id) : null;
    if (wide && (R.groupIds || selFleet && selFleet.owner === 0)) {
      const r = G.fleetRange(state, 0) * z;
      ctx.save();
      ctx.fillStyle = 'rgba(77,163,255,0.05)';
      ctx.beginPath();
      for (const s of G.ownedSystems(state, 0)) { const p = toScreen(s.x, s.y); ctx.moveTo(p.x + r, p.y); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); }
      ctx.fill();
      ctx.restore();
    }

    // Ziviler Verkehr zwischen eigenen bzw. bekannten Systemen (Atmosphäre, keine Spielwirkung)
    if (wide) drawTraffic(ctx, state, explored, z, t);

    // Beim Bearbeiten nur den Entwurf der gewählten Flotte zeigen.
    for (const fl of state.fleets) {
      if (fl.dest == null || !wide || (R.routeDraft && fl === selFleet)) continue;
      if (fl.owner !== 0 && !G.isVisible(state, 0, fl)) continue;
      const a = toScreen(fl.x, fl.y), b = toScreen(state.systems[fl.dest].x, state.systems[fl.dest].y);
      ctx.save();
      ctx.strokeStyle = hexA(state.factions[fl.owner].color, fl.owner === 0 ? 0.75 : 0.45);
      ctx.lineWidth = selFleet === fl ? 2 : 1.2; ctx.setLineDash([4, 6]); ctx.lineDashOffset = -t * 20;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // Nur die ausgewählte eigene Route einzeichnen. Beim Planen den Entwurf zeigen.
    const draft = R.routeDraft;
    const route = draft ? draft.path : selFleet?.owner === 0 && selFleet.waypoints?.length ? [selFleet.dest, ...selFleet.waypoints] : [];
    if (wide && route.length && selFleet) {
      ctx.save();
      ctx.strokeStyle = '#ffda83'; ctx.lineWidth = 1.8; ctx.setLineDash([6, 5]);
      const start = toScreen(selFleet.x, selFleet.y);
      ctx.beginPath(); ctx.moveTo(start.x, start.y);
      for (const id of route) {
        const sys = state.systems[id], at = toScreen(sys.x, sys.y);
        ctx.lineTo(at.x, at.y);
      }
      ctx.stroke(); ctx.restore();
    }
    // Zielvorschau
    const hovSys = R.hover && (R.hover.type === 'system' ? R.hover.id : (R.hover.type === 'planet' || R.hover.type === 'idle') ? state.planets[R.hover.id].systemId : null);
    if (wide && R.groupIds && hovSys != null) {
      const sys = state.systems[hovSys], b = toScreen(sys.x, sys.y);
      ctx.save();
      ctx.strokeStyle = G.inRange(state, 0, sys) ? 'rgba(120,220,140,.8)' : 'rgba(255,90,90,.8)';
      ctx.lineWidth = 1.6; ctx.setLineDash([2, 4]); ctx.beginPath();
      for (const f of state.fleets) if (f.owner === 0 && R.groupIds.includes(f.id)) {
        const from = state.systems[draft?.path.at(-1)] || f;
        const a = toScreen(from.x, from.y);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke(); ctx.restore();
    } else if (wide && selFleet && selFleet.owner === 0 && hovSys != null) {
      const sys = state.systems[hovSys];
      const a = toScreen(selFleet.x, selFleet.y), b = toScreen(sys.x, sys.y);
      const ok = G.inRange(state, 0, sys);
      ctx.save(); ctx.strokeStyle = ok ? 'rgba(120,220,140,0.85)' : 'rgba(255,90,90,0.85)'; ctx.lineWidth = 1.6; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
      if (R.destMode) {
        const eta = G.etaTurns(state, selFleet, sys);
        label(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, ok ? (eta === 1 ? ST.T('turnsOne') : ST.T('turns', { n: eta })) : ST.T('outOfRangeShort'), ok ? '#bfffc8' : '#ff9a9a', 'center', true);
      }
    }

    // Systeme
    R.attnPos = []; R.planetPos = [];
    // Vergrößerte Systeme zuletzt zeichnen, damit sie über den Nachbarn liegen
    const sysOrder = state.systems.filter(q => !R.lens[q.id]).concat(state.systems.filter(q => R.lens[q.id]));
    if (foc) sysOrder.sort((a, b) => (a.id === foc.sys) - (b.id === foc.sys));
    // Heimatwelt-Epoche: Sterne jenseits des bekannten Himmels bleiben dunkel
    const sky = ST.Home ? ST.Home.skySet(state, 0) : null, blindSky = ST.Home && !ST.Home.windowOpen(state.factions[0]);
    // Prolog: das Heimatsystem ist stark vergrößert, die übrigen Sterne bleiben verborgen, bis es wieder klein wird
    const pro = R.pro;
    for (const sys of sysOrder) {
      if (sky && !sky.has(sys.id)) continue;
      if (foc && sys.id !== foc.sys && !wide) continue;
      ctx.globalAlpha = foc && sys.id !== foc.sys ? wideA : 1;
      const p = toScreen(sys.x, sys.y);
      const pk = foc && sys.id === foc.sys ? foc.k : 1;
      if (p.x < -200 * pk || p.y < -200 * pk || p.x > R.w + 200 * pk || p.y > R.h + 200 * pk) continue;
      // In der Systemansicht weicht die Hover-Lupe des Systems sanft der festen Vergrößerung
      const lens = R.focus && sys.id === R.focus.sys ? 1 + (lensOf(sys.id) - 1) * (1 - (R.focus.e || 0)) : lensOf(sys.id), sz = baseSz * lens * pk;
      const star = D.STAR_TYPES.find(s => s.id === sys.star);
      const known = explored.has(sys.id);
      const planets = G.visiblePlanets(state, 0, sys);
      const outer = (18 + Math.max(0, planets.length - 1) * 11) * sz;
      const idle = [];
      if (!known && blindSky) {
        // Vor dem „Fenster ins All“: nur ein namenloser Lichtpunkt
        drawStar(ctx, p, star, 3.2 * sz, false, t, sys.id);
      } else if (!known) {
        // Sensorschleier: schwaches Leuchten, Nebelfetzen, Sonarpuls
        const fogR = 34 * sz;
        const fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, fogR);
        fg.addColorStop(0, 'rgba(120,140,190,0.16)'); fg.addColorStop(1, 'rgba(120,140,190,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(p.x, p.y, fogR, 0, Math.PI * 2); ctx.fill();
        drawStar(ctx, p, star, 5 * sz, false, t, sys.id);
        const ph = ((t * 0.35 + sys.id * 0.37) % 1);
        ctx.strokeStyle = `rgba(140,180,255,${0.35 * (1 - ph)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 8 * sz + ph * 26 * sz, 0, Math.PI * 2); ctx.stroke();
        if (z > 0.45) label(ctx, p.x, p.y + 26 * sz, ST.T('unexploredShort'), '#7d8aa8', 'center', false, 10);
      } else {
        if (lens > 1.01) {
          // Dunkler Hof hinter dem vergrößerten System
          const k = Math.min(1, (lens - 1) / 0.3), hr = outer + 34 * sz;
          const hg = ctx.createRadialGradient(p.x, p.y, outer * 0.6, p.x, p.y, hr);
          hg.addColorStop(0, `rgba(3,6,14,${0.78 * k})`); hg.addColorStop(1, 'rgba(3,6,14,0)');
          ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(p.x, p.y, hr, 0, Math.PI * 2); ctx.fill();
        }
        drawStar(ctx, p, star, 8 * sz, true, t, sys.id);
        if (ST.Story && state.story) drawStoryMark(ctx, state, sys, p, outer, sz, z, t);
        planets.forEach((pl, i) => {
          const orbit = (18 + i * 11) * sz;
          if (z > 0.55) { ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, orbit, 0, Math.PI * 2); ctx.stroke(); }
          const ang = t * (0.12 / (i + 1)) + pl.seed;
          const px = p.x + Math.cos(ang) * orbit, py = p.y + Math.sin(ang) * orbit;
          if (pl.type === 'asteroid') {
            // Asteroidengürtel
            ctx.fillStyle = 'rgba(170,160,145,0.55)';
            const rnd = mulberry(pl.seed);
            for (let k = 0; k < 40; k++) {
              const a = rnd() * Math.PI * 2 + t * 0.02, rr = orbit + (rnd() - 0.5) * 6 * sz;
              ctx.fillRect(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 1.2, 1.2);
            }
          }
          const pr = (2.2 + pl.size * 0.75) * sz;
          drawPlanet(ctx, px, py, pr, pl, t);
          R.planetPos.push({ x: px, y: py, r: Math.max(pr + 4, 9), planetId: pl.id });
          // Hover über einem Planeten: heller Ring, ab Lupe auch der Name
          const viewed = ST.UI && ST.UI.view && ST.UI.view.type === 'planet' && ST.UI.view.id === pl.id;
          if (viewed) brackets(ctx, px, py, pr + 7, 'rgba(120,200,255,0.95)', t);
          else if (R.hover && (R.hover.type === 'planet' || R.hover.type === 'idle') && R.hover.id === pl.id) {
            ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(px, py, pr + 4, 0, Math.PI * 2); ctx.stroke();
          }
          if (!foc && lens > 1.3 && z > 0.3 && !(pl.owner === 0 && !pl.queue.length)) label(ctx, px, py + pr + 9, pl.name, pl.owner != null ? shade(state.factions[pl.owner].color, 0.45) : '#aeb8cc', 'center', false, 10);
          // Ruinen: kleines violettes Zeichen
          if (pl.ruin && pl.ruin.stage < 3 && z > 0.45) {
            const a = 0.6 + 0.4 * Math.sin(t * 2.5 + pl.id);
            const rx = px + pr + 3, ry = py - pr - 3, rs = 3.2 * sz;
            ctx.fillStyle = `rgba(200,150,255,${a})`; ctx.strokeStyle = 'rgba(20,10,40,0.9)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(rx, ry - rs); ctx.lineTo(rx + rs * 0.7, ry); ctx.lineTo(rx, ry + rs); ctx.lineTo(rx - rs * 0.7, ry); ctx.closePath(); ctx.fill(); ctx.stroke();
          }
          if (pl.owner != null) {
            ctx.strokeStyle = hexA(state.factions[pl.owner].color, 0.9); ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(px, py, pr + 3, 0, Math.PI * 2); ctx.stroke();
            // Raumstation bei Werften
            if (pl.buildings && pl.buildings.shipyard && z > 0.6) {
              const sa = t * 0.8 + pl.id, sx = px + Math.cos(sa) * (pr + 6), sy = py + Math.sin(sa) * (pr + 6);
              ctx.save(); ctx.translate(sx, sy); ctx.rotate(t);
              ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 2.2 * sz, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(-3 * sz, 0); ctx.lineTo(3 * sz, 0); ctx.stroke();
              ctx.restore();
            }
          }
          // Eigener Planet ohne Bauauftrag: pulsierender Ring und Name
          if (pl.owner === 0 && !pl.queue.length && !pro) {
            const pulse = 0.5 + 0.5 * Math.sin(t * 4 + pl.id);
            ctx.save();
            ctx.strokeStyle = `rgba(240,180,41,${0.55 + pulse * 0.45})`; ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]); ctx.lineDashOffset = -t * 8;
            ctx.beginPath(); ctx.arc(px, py, pr + 6 + pulse * 2, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
            idle.push({ pl, px, py, pr });
          }
        });
        if (R.focus && sys.id === R.focus.sys && ST.SysView) { R.focus.p = p; R.focus.sz = sz; ST.SysView.drawSystem(ctx, state, p, sz, t, planets); }
        if (pro && sys.id === pro.sys && ST.Prolog) { try { ST.Prolog.draw(ctx, state, p, sz, t, planets); } catch (e) { if (!R.proErr) { R.proErr = 1; console.error(e); } } }
      }
      // Auswahl / Hover: Eckklammern
      const isSel = R.sel && R.sel.type === 'system' && R.sel.id === sys.id;
      const isHov = R.hover && ((R.hover.type === 'system' && R.hover.id === sys.id) || ((R.hover.type === 'idle' || R.hover.type === 'planet') && state.planets[R.hover.id].systemId === sys.id));
      if ((isSel || isHov) && !(foc && foc.sys === sys.id)) brackets(ctx, p.x, p.y, (known ? outer : 18 * sz) + 10, isSel ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)', isSel ? t : 0);
      if (known && z > 0.42 && !foc) {
        const ownerIds = [...new Set(planets.filter(q => q.owner != null).map(q => q.owner))];
        const col = ownerIds.length ? state.factions[ownerIds[0]].color : null;
        label(ctx, p.x, p.y + outer + 10 + (lens > 1.3 ? 8 * sz : 0), sys.name, col ? shade(col, 0.35) : '#c9d3e6', 'center', !!col);
      }
      // Wartet auf Befehl: eigener Planet ohne Bauauftrag
      if (known && idle.length && !(foc && foc.sys === sys.id)) {
        const bx = p.x + outer * 0.75 + 6, by = p.y - outer * 0.75 - 6;
        drawAttention(ctx, bx, by, t, sys.id);
        // Namen der wartenden Planeten neben dem Symbol
        if (z > 0.3) idle.forEach((q, k) => {
          label(ctx, bx + 13, by + k * 17, q.pl.name, '#ffd27a', 'left', true, 10);
          R.attnPos.push({ x: bx + 13 + ctx.measureText(q.pl.name).width / 2, y: by + k * 17, r: ctx.measureText(q.pl.name).width / 2 + 6, planetId: q.pl.id });
        });
        R.attnPos.push({ x: bx, y: by, r: 12, planetId: idle[0].pl.id });
        idle.forEach((q, k) => R.attnPos.push({ x: q.px, y: q.py, r: q.pr + 8, planetId: q.pl.id }));
      }
    }

    ctx.globalAlpha = 1;
    // Flotten
    const groups = {};
    for (const fl of state.fleets) {
      if (fl.owner !== 0 && !G.isVisible(state, 0, fl)) continue;
      const k = Math.round(fl.x) + ',' + Math.round(fl.y);
      (groups[k] = groups[k] || []).push(fl);
    }
    R.fleetPos = [];
    if (pro || !wide) for (const k in groups) delete groups[k];
    if (R.focus && R.focus.p && ST.SysView) ST.SysView.drawFleets(ctx, state, t);
    ctx.globalAlpha = wideA;
    for (const k in groups) {
      const list = groups[k];
      list.forEach((fl, i) => {
        const base = toScreen(fl.x, fl.y);
        let px = base.x, py = base.y;
        if (fl.systemId != null) {
          const a = -Math.PI / 2 - 0.5 + (i - (list.length - 1) / 2) * 0.5;
          const rr = (24 + Math.max(0, state.systems[fl.systemId].planets.length - 1) * 11) * sz * lensOf(fl.systemId) + 12;
          px += Math.cos(a) * rr; py += Math.sin(a) * rr;
        } else { py += i * 16; }
        const col = state.factions[fl.owner].color;
        let ang = -Math.PI / 2 + Math.sin(t + fl.id) * 0.05;
        if (fl.dest != null) { const d = state.systems[fl.dest]; ang = Math.atan2(d.y - fl.y, d.x - fl.x); }
        const main = mainClass(fl);
        const s = (7 + Math.min(4, Math.log2(1 + G.fleetShipCount(fl)))) * Math.min(1.4, Math.max(0.8, sz));
        drawShipIcon(ctx, px, py + (fl.dest == null ? Math.sin(t * 1.5 + fl.id) * 1.2 : 0), s, col, ang, main, { thrust: fl.dest != null ? 1 : 0.15 });
        const isSel = R.sel && R.sel.type === 'fleet' && R.sel.id === fl.id;
        if (isSel) brackets(ctx, px, py, s + 7, '#fff', t);
        if (z > 0.5) badge(ctx, px + s * 0.9, py - s * 0.8, String(G.fleetShipCount(fl)), col);
        // Wartung nötig: kleines Schraubenschlüssel-Zeichen an eigenen, stark abgenutzten Flotten
        if (fl.owner === 0 && G.fleetWear(fl) >= 70) {
          const wx = px - s * 1.1, wy = py - s * 0.8, pulse = 0.6 + 0.4 * Math.sin(t * 4);
          ctx.fillStyle = `rgba(255,140,60,${pulse})`; ctx.beginPath(); ctx.arc(wx, wy, 6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#1a0d05'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(wx - 2.5, wy + 2.5); ctx.lineTo(wx + 1.5, wy - 1.5); ctx.stroke();
          ctx.beginPath(); ctx.arc(wx + 2, wy - 2, 1.8, 0, Math.PI * 2); ctx.stroke();
        }
        R.fleetPos.push({ id: fl.id, x: px, y: py, r: s + 6 });
      });
    }
    ctx.globalAlpha = 1;

    // Nummern über den Sternen, auch bei einer Rückkehr zum gleichen System.
    if (wide && route.length) {
      const stops = new Map();
      route.forEach((id, i) => stops.set(id, stops.has(id) ? stops.get(id) + ' · ' + (i + 1) : String(i + 1)));
      for (const [id, nums] of stops) {
        const sys = state.systems[id], at = toScreen(sys.x, sys.y);
        label(ctx, at.x, at.y - 22, nums, '#ffda83', 'center', true, 14);
      }
    }
    // Kometen
    R.nextComet -= dt;
    if (R.nextComet <= 0) {
      R.nextComet = 7 + Math.random() * 12;
      const fromLeft = Math.random() < 0.5;
      R.comets.push({ x: fromLeft ? -50 : R.w + 50, y: Math.random() * R.h * 0.7, vx: (fromLeft ? 1 : -1) * (160 + Math.random() * 120), vy: 40 + Math.random() * 60, life: 6 });
    }
    R.comets = R.comets.filter(c => (c.life -= dt) > 0);
    for (const c of R.comets) {
      c.x += c.vx * dt; c.y += c.vy * dt;
      const len = 70, n = Math.hypot(c.vx, c.vy);
      const g = ctx.createLinearGradient(c.x, c.y, c.x - c.vx / n * len, c.y - c.vy / n * len);
      g.addColorStop(0, 'rgba(220,240,255,0.8)'); g.addColorStop(1, 'rgba(120,180,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x - c.vx / n * len, c.y - c.vy / n * len); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(c.x, c.y, 1.4, 0, Math.PI * 2); ctx.fill();
    }

    drawIntel(ctx, state, t, z);

    // Effekte (z. B. Gefechtsblitze)
    R.effects = R.effects.filter(e => (e.t += dt) < e.life);
    for (const e of R.effects) {
      const p = toScreen(e.x, e.y);
      const k = e.t / e.life;
      if (e.big) {
        // Ankunft: drei Ringe nacheinander
        for (let i = 0; i < 3; i++) { const kk = Math.max(0, Math.min(1, k * 1.6 - i * 0.25)); if (kk <= 0 || kk >= 1) continue; ctx.strokeStyle = `rgba(${e.col},${(1 - kk) * 0.9})`; ctx.lineWidth = 3 - i; ctx.beginPath(); ctx.arc(p.x, p.y, 12 + kk * 55, 0, Math.PI * 2); ctx.stroke(); }
        continue;
      }
      ctx.strokeStyle = `rgba(255,${Math.round(200 - 120 * k)},80,${1 - k})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 10 + k * 40, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Beobachtungen aus den KI-Zügen: Bewegungsspuren und Markierungen, verblassen bis zum nächsten Zug auf einen Rest
  function drawIntel(ctx, state, t, z) {
    if (!R.intel || !R.intel.length) return;
    for (const e of R.intel) {
      const age = t - e.t0;
      if (age < 0) continue;
      const fade = Math.max(0.35, 1 - age / 8);
      const col = state.factions[e.fid].color;
      ctx.save();
      if (e.type === 'move') {
        const a = toScreen(e.x1, e.y1), b = toScreen(e.x2, e.y2);
        const k = Math.min(1, age / 1.2);
        const ex = a.x + (b.x - a.x) * k, ey = a.y + (b.y - a.y) * k;
        const g = ctx.createLinearGradient(a.x, a.y, ex, ey);
        g.addColorStop(0, hexA(col, 0)); g.addColorStop(1, hexA(col, 0.9 * fade));
        ctx.strokeStyle = g; ctx.lineWidth = e.threat ? 3 : 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(ex, ey); ctx.stroke();
        // Pfeilspitze
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.fillStyle = hexA(col, fade);
        ctx.beginPath(); ctx.moveTo(ex + Math.cos(ang) * 7, ey + Math.sin(ang) * 7);
        ctx.lineTo(ex + Math.cos(ang + 2.5) * 6, ey + Math.sin(ang + 2.5) * 6); ctx.lineTo(ex + Math.cos(ang - 2.5) * 6, ey + Math.sin(ang - 2.5) * 6); ctx.fill();
        if (e.threat && e.dest) {
          const d = toScreen(e.dest.x, e.dest.y);
          const pr = 18 + ((age * 30) % 26);
          ctx.strokeStyle = `rgba(255,80,80,${0.8 * fade * (1 - ((age * 30) % 26) / 26)})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(d.x, d.y, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([3, 5]); ctx.strokeStyle = `rgba(255,90,90,${0.55 * fade})`; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(d.x, d.y); ctx.stroke(); ctx.setLineDash([]);
        }
      } else {
        const sys = e.sysId != null ? state.systems[e.sysId] : null;
        const p = sys ? toScreen(sys.x, sys.y) : toScreen(e.x, e.y);
        const ring = (age * 24) % 30;
        ctx.strokeStyle = hexA(e.type === 'battle' ? '#ffb347' : col, fade * (1 - ring / 30)); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 14 * Math.max(0.6, Math.sqrt(z)) + ring, 0, Math.PI * 2); ctx.stroke();
        if (age < 6) label(ctx, p.x, p.y - 26 * Math.max(0.7, Math.sqrt(z)) - 8, ST.T('intelTag_' + e.type), hexA(e.type === 'battle' ? '#ffcf8a' : col, Math.min(1, fade + 0.2)), 'center', true);
      }
      ctx.restore();
    }
  }

  // Pulsierende Markierung mit Hammer-Symbol (Bauauftrag fehlt)
  function drawAttention(ctx, x, y, t, seed) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4 + seed);
    const r = 8;
    ctx.save();
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, `rgba(255,190,60,${0.35 + pulse * 0.3})`); g.addColorStop(1, 'rgba(255,190,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0b429'; ctx.strokeStyle = '#1a1206'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Hammer
    ctx.translate(x, y); ctx.rotate(-0.6);
    ctx.fillStyle = '#1a1206';
    ctx.fillRect(-0.9, -2, 1.8, 6.5);
    ctx.fillRect(-3.6, -4.4, 7.2, 3);
    ctx.restore();
  }

  // Orte der Ithraner: Glyphenstein (violette Raute im Kreis), offenes Missionsziel (pulsierende Doppelringe mit Namen)
  function drawStoryMark(ctx, state, sys, p, outer, sz, z, t) {
    const site = ST.Story.siteAt(state, sys.id), mis = ST.Story.missionAt(state, sys.id);
    if (site && site.by == null) {
      const r = outer + 7 * sz, a = 0.55 + 0.35 * Math.sin(t * 2.2 + sys.id);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(t * 0.4);
      ctx.strokeStyle = `rgba(200,150,255,${a})`; ctx.lineWidth = 1.2; ctx.setLineDash([3 * sz, 5 * sz]); ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      const gx = p.x + r * 0.72, gy = p.y - r * 0.72, gs = 4 * sz;
      ctx.fillStyle = `rgba(200,150,255,${a + 0.1})`; ctx.strokeStyle = 'rgba(20,10,40,0.9)';
      ctx.beginPath(); ctx.moveTo(gx, gy - gs); ctx.lineTo(gx + gs * 0.7, gy); ctx.lineTo(gx, gy + gs); ctx.lineTo(gx - gs * 0.7, gy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (mis && mis.done == null) {
      const ph = (t * 0.5) % 1, r = outer + 10 * sz;
      for (const k of [0, 0.5]) { const q = (ph + k) % 1; ctx.strokeStyle = `rgba(255,214,140,${0.7 * (1 - q)})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, r + q * 18 * sz, 0, Math.PI * 2); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(200,150,255,0.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
      if (z > 0.3) label(ctx, p.x, p.y - r - 8 * sz, '✦ ' + ST.T('misT_' + mis.id), '#ffd98c', 'center', true, 11);
    }
    // Erwachter Wächter an einem geöffneten Siegel: rot-violetter Doppelring mit Namen
    const sg = ST.Story.sealGuardAt && G.isExplored(state, 0, sys.id) && ST.Story.sealGuardAt(state, sys.id);
    if (sg) {
      const r = outer + 12 * sz, a = 0.6 + 0.3 * Math.sin(t * 3 + sys.id);
      ctx.strokeStyle = `rgba(255,90,140,${a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(200,150,255,${a * 0.7})`; ctx.lineWidth = 1.2; ctx.setLineDash([4 * sz, 4 * sz]); ctx.beginPath(); ctx.arc(p.x, p.y, r + 4 * sz, t * 0.3, t * 0.3 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (z > 0.3) label(ctx, p.x, p.y + r + 14 * sz, '✦ ' + ST.T('sgMark'), '#ff8fb0', 'center', true, 11);
    }
    if (!ST.Ithran || !state.ithran) return;
    // Echo der Ithraner: drei Wellenbögen links oben (blass, solange kein Splitter entschlüsselt werden kann)
    const echo = ST.Ithran.echoAt(state, sys.id);
    if (echo && echo.by == null) {
      const live = !!ST.Ithran.nextSplinter(state), x = p.x - outer - 4 * sz, y = p.y - outer * 0.5;
      for (let i = 0; i < 3; i++) { const q = live ? ((t * 0.6 + i / 3) % 1) : i / 3; ctx.strokeStyle = `rgba(150,220,255,${(live ? 0.85 : 0.35) * (1 - q)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, (3 + q * 9) * sz, Math.PI * 0.75, Math.PI * 1.25); ctx.stroke(); }
    }
    // Gerücht: pulsierendes Fragezeichen rechts unten
    const rum = ST.Ithran.rumorAt(state, sys.id);
    if (rum) {
      const x = p.x + outer + 6 * sz, y = p.y + outer * 0.6, a = 0.65 + 0.35 * Math.sin(t * 3 + sys.id);
      ctx.fillStyle = `rgba(255,190,90,${0.25 * a})`; ctx.beginPath(); ctx.arc(x, y, 8 * sz, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,200,110,${a})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 8 * sz, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `bold ${Math.round(11 * sz)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = `rgba(255,225,160,${a})`; ctx.fillText('?', x, y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }
  function drawTraffic(ctx, state, explored, z, t) {
    if (z < 0.4) return;
    if (!R.lanes || R.lanesTurn !== state.turn) {
      R.lanesTurn = state.turn; R.lanes = [];
      for (const f of state.factions) {
        if (!f.alive) continue;
        const sys = G.ownedSystems(state, f.id).filter(s => explored.has(s.id));
        for (let i = 0; i < sys.length; i++) for (let j = i + 1; j < sys.length; j++) {
          if (G.dist(sys[i], sys[j]) < 260) R.lanes.push({ a: sys[i], b: sys[j], col: f.color, n: 2 + ((sys[i].id + sys[j].id) % 3), seed: sys[i].id * 13 + sys[j].id });
        }
      }
    }
    for (const L of R.lanes) {
      const a = toScreen(L.a.x, L.a.y), b = toScreen(L.b.x, L.b.y);
      ctx.strokeStyle = hexA(L.col, 0.06); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      for (let k = 0; k < L.n; k++) {
        const dirF = k % 2 ? 1 : -1;
        let f = ((t * 0.04 * (1 + (k % 3) * 0.3) + k / L.n + L.seed * 0.17) % 1);
        if (dirF < 0) f = 1 - f;
        const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 4);
        g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, hexA(L.col, 0.5)); g.addColorStop(1, hexA(L.col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function brackets(ctx, x, y, r, col, t) {
    const l = Math.max(6, r * 0.35);
    const rr = r + Math.sin(t * 3) * 1.5;
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.6;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath(); ctx.moveTo(x + sx * rr, y + sy * (rr - l)); ctx.lineTo(x + sx * rr, y + sy * rr); ctx.lineTo(x + sx * (rr - l), y + sy * rr); ctx.stroke();
    }
    ctx.restore();
  }
  function badge(ctx, x, y, text, col) {
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    const w = Math.max(14, ctx.measureText(text).width + 8);
    ctx.fillStyle = 'rgba(6,10,20,0.9)'; ctx.strokeStyle = col; ctx.lineWidth = 1;
    roundRect(ctx, x - w / 2, y - 7, w, 14, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5);
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function mainClass(fl) {
    const D2 = ST.DATA; let best = null;
    for (const c of D2.SHIP_ORDER) if (fl.ships[c] && (!best || D2.SHIPS[c].size + (D2.SHIPS[c].civil ? 0 : 0.5) >= D2.SHIPS[best].size + (D2.SHIPS[best].civil ? 0 : 0.5))) best = c;
    return best || 'fighter';
  }
  function label(ctx, x, y, text, color, align, pill, size) {
    ctx.font = `600 ${size || 11}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (pill) {
      const w = ctx.measureText(text).width + 12;
      const x0 = align === 'left' ? x - 6 : x - w / 2;
      ctx.fillStyle = 'rgba(6,10,20,0.75)'; roundRect(ctx, x0, y - 8, w, 16, 8); ctx.fill();
    }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,4,10,0.85)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  // Treffertest für Mausklicks
  function hitTest(state, sx, sy) {
    if (R.layerHits && !R.destMode && !R.focus) {
      let best = null, nearest = Infinity;
      for (const point of R.layerHits) {
        const d = Math.hypot(sx - point.x, sy - point.y);
        if (d <= point.r && d < nearest) { best = point; nearest = d; }
      }
      return best && { type: best.type, id: best.id };
    }
    // Beim Planen bleibt der Stern auch bei überlagernden Flottensymbolen anklickbar.
    if (R.routeDraft && !R.focus) {
      let closest = null, radius = 10;
      for (const sys of state.systems) {
        if (!ST.Home.inSky(state, 0, sys.id)) continue;
        const p = toScreen(sys.x, sys.y), d = Math.hypot(sx - p.x, sy - p.y);
        if (d < radius) { radius = d; closest = sys; }
      }
      if (closest) return { type: 'system', id: closest.id };
    }
    if (R.fleetPos) {
      for (let i = R.fleetPos.length - 1; i >= 0; i--) {
        const f = R.fleetPos[i];
        if (Math.hypot(f.x - sx, f.y - sy) <= f.r) return { type: 'fleet', id: f.id };
      }
    }
    if (R.attnPos) {
      for (const a of R.attnPos) if (Math.hypot(a.x - sx, a.y - sy) <= a.r) return { type: 'idle', id: a.planetId };
    }
    // Planeten: der nächstgelegene innerhalb seines Trefferradius
    let bp = null, bpd = 1e9;
    for (const q of R.planetPos || []) { const d = Math.hypot(q.x - sx, q.y - sy); if (d <= q.r && d < bpd) { bpd = d; bp = q; } }
    if (bp) return { type: 'planet', id: bp.planetId };
    // Systemansicht: außer dem großen System ist nichts anwählbar, der Stern selbst wählt das System
    const foc = R.pro || R.focus;
    if (foc && foc.k > 1.25) {
      if (!R.focus || !R.focus.p) return null;
      return Math.hypot(R.focus.p.x - sx, R.focus.p.y - sy) <= 8 * R.focus.sz + 6 ? { type: 'system', id: R.focus.sys } : null;
    }
    let best = null, bd = 1e9;
    const sz = Math.sqrt(R.cam.zoom);
    const sky = ST.Home ? ST.Home.skySet(state, 0) : null;
    for (const sys of state.systems) {
      if (sky && !sky.has(sys.id)) continue;
      const p = toScreen(sys.x, sys.y);
      const d = Math.hypot(p.x - sx, p.y - sy);
      const lim = (22 + Math.max(0, sys.planets.length - 1) * 11) * sz * lensOf(sys.id) + 8;
      if (d < lim && d < bd) { bd = d; best = sys; }
    }
    return best ? { type: 'system', id: best.id } : null;
  }

  function flash(x, y) { R.effects.push({ x, y, t: 0, life: 1.2 }); }

  ST.Render = { R, init, resize, draw, toScreen, toWorld, centerOn, glideTo, lensOf, clampCam, hitTest, drawPlanet, drawShipIcon, drawStar, hexA, flash, mulberry, shade, brackets, badge };
})();
