// Ascendis: Glyph Crown – Prolog „Nachtpatrouille“: Der Spieler fliegt einen Jäger im eigenen System, findet im
// Trümmergürtel einen Glyphenstein, wehrt Schwarzflaggen ab und erfährt nach der Heimkehr, warum ihm die Welt gehört.
// Rein erzählerisch: Der Prolog ändert nichts am Spielstand (kein Vorteil, die KI spielt nach denselben Regeln).
(function () {
  const T = (k, p) => ST.T(k, p), G = ST.Game;
  const I = (n, c) => ST.icon(n, c);
  const UI = () => ST.UI, Rn = () => ST.Render;
  const esc = s => ST.UI.esc(s);
  const TAU = Math.PI * 2;
  const SKIP = 'prolog-skip';
  const P = { on: false, sys: null, k: 1, kT: 1 };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const guard = p => Promise.race([p, P.abortP]);

  // ---------- Bühne auf der Karte ----------
  // Lokale Koordinaten in Einheiten der Planetenbahnen (Bahn i = 18 + 11·i), Mittelpunkt = Stern; Bildschirm = Mitte + lokal · sz
  function homeLocal() {
    const pl = UI().state.planets[P.home], i = Math.max(0, P.hIdx), orbit = 18 + i * 11;
    const ang = Rn().R.time * (0.12 / (i + 1)) + pl.seed;
    return { x: Math.cos(ang) * orbit, y: Math.sin(ang) * orbit };
  }
  const len = v => Math.hypot(v.x, v.y) || 1;
  function newShip(pos) { return { x: pos.x, y: pos.y, ang: Math.atan2(pos.y, pos.x), trail: [], a: 1 }; }

  function update(dt) {
    const lead = P.ships[0], wing = P.ships[1];
    if (!lead) return;
    // Ziel des Führungsjägers: Punkt (oder Funktion, z. B. die wandernde Heimatwelt)
    const tgt = typeof P.to === 'function' ? P.to() : P.to;
    if (tgt) {
      const dx = tgt.x - lead.x, dy = tgt.y - lead.y, d = Math.hypot(dx, dy);
      const sp = Math.min(P.speed || 34, 6 + d * 2.4);
      if (d > 0.4) { lead.x += dx / d * Math.min(d, sp * dt); lead.y += dy / d * Math.min(d, sp * dt); turn(lead, Math.atan2(dy, dx), dt); }
      if (d < (P.arriveR || 2.5) && P.arrive) { const a = P.arrive; P.arrive = null; a(); }
    } else {
      // Warten: sanftes Kreisen um den Ankerpunkt
      const c = P.anchor || { x: lead.x, y: lead.y }, a = Rn().R.time * 0.7;
      const ax = c.x + Math.cos(a) * 3, ay = c.y + Math.sin(a) * 3;
      lead.x += (ax - lead.x) * Math.min(1, dt * 1.5); lead.y += (ay - lead.y) * Math.min(1, dt * 1.5); turn(lead, a + Math.PI / 2, dt);
    }
    // Kade folgt versetzt hinter dem Heck
    if (wing) {
      const bx = lead.x - Math.cos(lead.ang) * 7 - Math.sin(lead.ang) * 5, by = lead.y - Math.sin(lead.ang) * 7 + Math.cos(lead.ang) * 5;
      const dx = bx - wing.x, dy = by - wing.y, d = Math.hypot(dx, dy);
      wing.x += dx * Math.min(1, dt * 2.6); wing.y += dy * Math.min(1, dt * 2.6);
      turn(wing, d > 0.6 ? Math.atan2(dy, dx) : lead.ang, dt);
    }
    for (const s of P.ships.concat(P.pir || [])) { s.trail.unshift({ x: s.x, y: s.y }); if (s.trail.length > 18) s.trail.pop(); }
    // Schwarzflaggen: auf Abstand zum Führungsjäger, nach dem Gefecht entweder zerstört oder auf der Flucht
    for (const q of P.pir || []) {
      if (q.flee) { const v = q.fs || 30; q.x += Math.cos(q.fa) * v * dt; q.y += Math.sin(q.fa) * v * dt; q.a = Math.max(0, q.a - dt * 0.5); turn(q, q.fa, dt); continue; }
      const dx = q.tx - q.x, dy = q.ty - q.y; q.x += dx * Math.min(1, dt * 1.2); q.y += dy * Math.min(1, dt * 1.2);
      // Nach gewonnenem Gefecht der Piraten: sie bleiben beim Stein und wenden sich ihm zu
      turn(q, q.guard ? Math.atan2(P.sig.y - q.y, P.sig.x - q.x) : Math.atan2(lead.y - q.y, lead.x - q.x), dt);
    }
  }
  function turn(s, want, dt) { let d = want - s.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; s.ang += d * Math.min(1, dt * 5); }

  // Wird von der Karte aufgerufen, nachdem die Planeten des Heimatsystems gezeichnet sind
  function draw(ctx, state, p, sz, t, planets) {
    if (!P.on && !P.fading) return;
    const dt = Math.max(0, Math.min(0.05, t - (P.lastT || t))); P.lastT = t;
    P.k += (P.kT - P.k) * Math.min(1, dt * (P.kT < P.k ? 1.1 : 1.6));
    if (P.fading && Math.abs(P.k - 1) < 0.015) { P.k = 1; P.fading = false; Rn().R.pro = null; }
    P.hIdx = planets.findIndex(x => x.id === P.home);
    P.belt = 18 + Math.max(0, planets.length - 1) * 11 + 30;
    if (!P.on) return;
    update(dt);
    const S = (x, y) => ({ x: p.x + x * sz, y: p.y + y * sz });
    // Trümmergürtel: viele Brocken auf einem breiten Ring, langsam kreisend
    const rnd = Rn().mulberry(4711);
    for (let i = 0; i < 190; i++) {
      const a = rnd() * TAU + t * 0.006, r = P.belt + (rnd() + rnd() - 1) * 9, s = (0.35 + rnd() * 0.75) * Math.min(2.4, sz * 0.5), b = 120 + Math.floor(rnd() * 60);
      const q = S(Math.cos(a) * r, Math.sin(a) * r);
      ctx.fillStyle = `rgba(${b},${b - 12},${b - 26},${0.55 + rnd() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, s * 1.4, s, a, 0, TAU); ctx.fill();
    }
    // Signal bzw. Stein
    if (P.sig) {
      const q = S(P.sig.x, P.sig.y);
      if (!P.stone) {
        const ph = (t * 0.9) % 1, bl = 0.5 + 0.5 * Math.sin(t * 6);
        ctx.strokeStyle = `rgba(200,160,255,${0.9 * (1 - ph)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 6 + ph * 34, 0, TAU); ctx.stroke();
        glowAt(ctx, q.x, q.y, 22, '200,160,255', 0.5 + 0.4 * bl);
        ctx.fillStyle = '#efe4ff'; ctx.beginPath(); ctx.arc(q.x, q.y, 3.2, 0, TAU); ctx.fill();
      } else if (!P.dust || t - P.dust < 2.5) {
        // Der Stein: dunkler Brocken mit violett glimmenden Zeichen, zerfällt nach dem Strahl zu Staub
        const k = P.dust ? Math.min(1, (t - P.dust) / 2.5) : 0, r = 9 * Math.min(1.6, sz * 0.35);
        // Aufglühen: Der Stein erwacht und vertreibt die Schwarzflaggen (nur nach verlorenem Gefecht)
        if (P.flare != null && !P.dust) {
          const ft = t - P.flare, up = Math.min(1, ft / 0.6);
          glowAt(ctx, q.x, q.y, r * (4 + 3 * up) + 6 * Math.sin(t * 7), '215,185,255', 0.35 + 0.45 * up);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 3; i++) { const ph = ((ft * 0.8) + i / 3) % 1; ctx.strokeStyle = `rgba(215,185,255,${0.7 * (1 - ph) * up})`; ctx.lineWidth = 2.5 - ph * 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, r + ph * 90, 0, TAU); ctx.stroke(); }
          ctx.restore();
        }
        ctx.save(); ctx.globalAlpha = 1 - k;
        glowAt(ctx, q.x, q.y, r * 3, '190,140,255', 0.35 + 0.25 * Math.sin(t * 3));
        ctx.fillStyle = '#2a2433'; ctx.strokeStyle = '#4a405a'; ctx.lineWidth = 1; ctx.beginPath();
        const rr = Rn().mulberry(99); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, d = r * (0.75 + rr() * 0.35); ctx[i ? 'lineTo' : 'moveTo'](q.x + Math.cos(a) * d * 1.3, q.y + Math.sin(a) * d); } ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = `rgba(215,180,255,${0.5 + 0.5 * Math.sin(t * 4)})`; ctx.lineWidth = 1.2; ctx.beginPath();
        const rg = Rn().mulberry(7); for (let i = 0; i < 6; i++) { const x = q.x + (rg() - 0.5) * r * 1.6, y = q.y + (rg() - 0.5) * r; ctx.moveTo(x, y); ctx.lineTo(x + (rg() - 0.5) * r * 0.7, y + (rg() - 0.5) * r * 0.5); } ctx.stroke();
        ctx.restore();
        if (k > 0) { const rp = Rn().mulberry(5); for (let i = 0; i < 40; i++) { const a = rp() * TAU, d = k * (10 + rp() * 40); ctx.fillStyle = `rgba(200,180,230,${0.7 * (1 - k)})`; ctx.fillRect(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, 1.6, 1.6); } }
      }
      if (P.want === 'signal') { P.hit = { x: q.x, y: q.y, r: 30 }; ring(ctx, q.x, q.y, 18, t); tag(ctx, q.x, q.y - 28, T('proSignal')); }
    }
    // Lichtstrahl vom Stein zur Hauptstadt
    if (P.beam != null && t - P.beam < 2.6) {
      const k = (t - P.beam) / 2.6, a = Math.sin(Math.min(1, k * 1.4) * Math.PI), q0 = S(P.sig.x, P.sig.y), h = homeLocal(), q1 = S(h.x, h.y);
      const grow = Math.min(1, (t - P.beam) / 0.35), qx = q0.x + (q1.x - q0.x) * grow, qy = q0.y + (q1.y - q0.y) * grow;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [w, al] of [[14, 0.12], [6, 0.35], [2, 0.95]]) { ctx.strokeStyle = `rgba(215,185,255,${al * a})`; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(qx, qy); ctx.stroke(); }
      if (grow >= 1) glowAt(ctx, q1.x, q1.y, 40, '215,185,255', 0.8 * a);
      ctx.restore();
    }
    // Schiffe mit Triebwerksspur
    const fSz = Math.max(9, Math.min(19, 2.8 * sz + 4));
    const col = state.factions[0].color;
    (P.pir || []).forEach((q, i) => shipAt(ctx, S, q, fSz, '#d03a2f', i ? 'gunboat' : 'fighter'));
    P.ships.forEach(s => shipAt(ctx, S, s, fSz, col, 'fighter'));
    // Explosionen
    P.fx = (P.fx || []).filter(e => t - e.t0 < 1.4);
    for (const e of P.fx) { const k = Math.max(0, (t - e.t0) / 1.4), q = S(e.x, e.y); glowAt(ctx, q.x, q.y, 10 + k * 40, '255,170,90', 0.9 * (1 - k)); ctx.strokeStyle = `rgba(255,210,150,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 4 + k * 30, 0, TAU); ctx.stroke(); }
    // Heimkehr: die Heimatwelt leuchtet als Ziel
    if (P.want === 'home') { const h = homeLocal(), q = S(h.x, h.y), pr = (2.2 + state.planets[P.home].size * 0.75) * sz; P.hit = { x: q.x, y: q.y, r: pr + 16 }; ring(ctx, q.x, q.y, pr + 9, t); tag(ctx, q.x, q.y - pr - 18, state.planets[P.home].name); }
  }
  function glowAt(ctx, x, y, r, rgb, a) {
    if (r <= 0 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function ring(ctx, x, y, r, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save(); ctx.strokeStyle = `rgba(240,180,41,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * 10;
    ctx.beginPath(); ctx.arc(x, y, r + pulse * 3, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function tag(ctx, x, y, text) {
    if (!text) return;
    ctx.font = '600 12px system-ui, sans-serif'; const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(10,14,26,0.85)'; ctx.strokeStyle = 'rgba(240,180,41,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 10, w, 20, 10) : ctx.rect(x - w / 2, y - 10, w, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd27a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function shipAt(ctx, S, s, size, col, cls) {
    if (s.a <= 0.01 || s.hidden) return;
    ctx.save(); ctx.globalAlpha = s.a; ctx.globalCompositeOperation = 'lighter';
    s.trail.forEach((q, i) => { if (i % 2) return; const v = S(q.x, q.y); glowAt(ctx, v.x, v.y, 2 + i * 0.45, cls === 'fighter' ? '255,190,120' : '255,110,80', 0.28 * (1 - i / s.trail.length)); });
    ctx.restore();
    ctx.save(); ctx.globalAlpha = s.a;
    const v = S(s.x, s.y), moving = s.trail.length > 2 && Math.hypot(s.trail[0].x - s.trail[2].x, s.trail[0].y - s.trail[2].y) > 0.15;
    Rn().drawShipIcon(ctx, v.x, v.y, size, col, s.ang, cls, { thrust: moving ? 1 : 0.3 });
    ctx.restore();
  }

  // ---------- Oberfläche: Kinoränder, Funk, Ziel ----------
  function hud(s) {
    const f = s.factions[0], hs = s.systems[P.sys];
    const el = document.createElement('div'); el.id = 'prolog-hud';
    el.innerHTML = `<div class="pro-click"></div><i class="pro-bar top"></i><i class="pro-bar bot"></i>
      <div class="pro-cap"><small>${T('proWhen')}</small><b>${esc(T('proSys', { sys: hs.name }))}</b></div>
      <div class="pro-goal" hidden><span class="pro-goal-ico">${I('goal')}</span><div><b></b><small></small></div></div>
      <div class="pro-radio" hidden><canvas class="face advisor" width="64" height="74" data-species="human" data-color="${f.color}" data-advisor="1" data-bare="1"></canvas>
        <div class="grow"><div class="pro-who"><b>${T('proKade')}</b><small>${I('send')} ${T('proKadeRole')}</small></div><p class="pro-text"></p></div>
        <button class="btn primary pro-next">${I('next')} ${T('proNext')}</button></div>
      <button class="btn pro-skip">${T('proSkip')} ${I('next')}</button>
      <div class="pro-title" hidden></div>`;
    document.body.appendChild(el);
    P.el = el;
    UI().faces = [...document.querySelectorAll('canvas.face')];
    const click = el.querySelector('.pro-click');
    const at = e => { const r = document.getElementById('map').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const onTarget = e => { const q = at(e); return P.want && P.hit && Math.hypot(q.x - P.hit.x, q.y - P.hit.y) <= P.hit.r; };
    click.addEventListener('mousemove', e => { click.style.cursor = onTarget(e) ? 'pointer' : 'default'; });
    click.addEventListener('click', e => {
      if (!P.want) { if (!el.querySelector('.pro-radio').hidden) next(); return; }
      if (onTarget(e)) { const w = P.wantDone; P.want = null; P.hit = null; click.style.cursor = 'default'; ST.Audio.sfx('select'); w && w(); }
      else ST.Audio.sfx('click');
    });
    el.querySelector('.pro-next').onclick = () => next();
    el.querySelector('.pro-skip').onclick = () => { ST.Audio.sfx('click'); P.abort && P.abort(); };
    P.key = e => { if (e.key === 'Enter' || e.key === ' ') { if (document.getElementById('modal-root').classList.contains('open')) return; e.preventDefault(); next(); } };
    window.addEventListener('keydown', P.key);
  }
  // Funkspruch abtippen; Weiter zeigt erst den ganzen Text, dann geht es weiter
  function say(key, o) {
    o = o || {};
    const box = P.el.querySelector('.pro-radio'), p = box.querySelector('.pro-text'), face = box.querySelector('canvas.face'), nb = box.querySelector('.pro-next');
    const txt = T(key, o.p);
    box.hidden = false; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    nb.hidden = !!o.auto; nb.innerHTML = o.btn || `${I('next')} ${T('proNext')}`;
    clearInterval(P.typer); let i = 0; p.textContent = ''; face.dataset.talk = '1';
    ST.Audio.sfx('tip');
    P.typer = setInterval(() => { i += 2; p.textContent = txt.slice(0, i); if (i >= txt.length) { clearInterval(P.typer); face.dataset.talk = '0'; } }, 26);
    return new Promise(res => {
      P.next = () => { if (p.textContent.length < txt.length) { clearInterval(P.typer); p.textContent = txt; face.dataset.talk = '0'; return; } P.next = null; if (!o.keep) box.hidden = true; res(); };
      if (o.auto) setTimeout(() => { if (P.next) { clearInterval(P.typer); p.textContent = txt; face.dataset.talk = '0'; } }, Math.min(9000, txt.length * 26 + 400));
      if (o.auto) res();
    });
  }
  function next() { if (P.next) { ST.Audio.sfx('click'); P.next(); } }
  function hideRadio() { if (P.el) { P.el.querySelector('.pro-radio').hidden = true; P.next = null; } }
  function goal(key, hint, want, par) {
    const g = P.el.querySelector('.pro-goal');
    g.querySelector('b').textContent = T(key, par); g.querySelector('small').textContent = hint ? T(hint, par) : '';
    g.hidden = false; g.classList.remove('in'); void g.offsetWidth; g.classList.add('in');
    if (!want) return Promise.resolve();
    P.want = want;
    return new Promise(res => { P.wantDone = res; });
  }
  const clearGoal = () => { if (P.el) P.el.querySelector('.pro-goal').hidden = true; };
  function fly(to, speed, arriveR) { P.to = to; P.speed = speed || 34; P.arriveR = arriveR || 2.5; return new Promise(res => { P.arrive = () => { P.to = null; P.anchor = typeof to === 'function' ? to() : to; res(); }; }); }

  // ---------- Szenenfenster ----------
  function opening(s) {
    const f = s.factions[0], pl = s.planets[P.home];
    return new Promise(res => {
      let choice = 'go';
      const m = UI().openModal(`<div class="event-modal moment-modal story-modal pro-open">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="300" data-scene="ev:prolog" data-planet="${pl.id}" data-color="${f.color}"></canvas>
          <div class="disc-badge m-badge story-badge">${T('proKicker')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('fleet')} ${T('proWhen')}</div><h2>${T('proTitle')}</h2></div></div></div>
        <p class="lead">${T('proOpen', { planet: esc(pl.name) })}</p><p class="pro-hook">${T('proOpenHook')}</p>
        <div class="arr-foot"><button class="btn pro-skip-b">${T('proSkip')}</button><button class="btn primary pro-go">${I('next')} ${T('proStart')}</button></div></div>`, 'event moment story locked');
      const bd = document.querySelector('#modal-root .modal-backdrop'); if (bd) bd.removeAttribute('data-action');
      UI().modalCleanup = () => res(choice);
      m.querySelector('.pro-go').onclick = () => { choice = 'go'; UI().closeModal(); };
      m.querySelector('.pro-skip-b').onclick = () => { choice = 'skip'; UI().closeModal(); };
      ST.Audio.jingle('launch', true) || ST.Audio.sfx('fanfare');
    });
  }
  const solenFig = sz => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="4" data-who="solen" data-color="#6fa8dc" data-talk="1" data-bare="1"></canvas>`;
  function solenCall() {
    const fr = sub => UI().vframe({ bg: 'ev:vmbg', kind: 'council', person: solenFig(170), tag: `${I('goal')} ${T('cnName')} · ${T('proSTag')}`, sub, big: true });
    return UI().vmCall({ cls: 'council-call no-chr', top: T('vmIncoming'), who: T('cnName'), role: T('cnRole'), connect: true,
      steps: [fr(T('proS1')), fr(T('proS2'))], btns: [`${I('next')} ${T('proNext')}`, `${I('home')} ${T('proGoHome')}`] });
  }
  // Abschied am Sterbebett und Krönung unter dem Ratssaal: Bühnenbild wechselt je Schritt, Sprecher mit Untertitel
  const CROWN = ['narr', 'aurel', 'narr', 'narr', 'varo', 'solen', 'kade', 'narr', 'narr', 'varo', 'solen', 'kade'].map(who => ({ who }));
  function crown(s) {
    const f = s.factions[0];
    const fig = w => w === 'aurel' ? `<canvas class="face fig" width="58" height="67" data-species="human" data-seed="5" data-elder="1" data-color="#8a6a3a" data-bare="1" data-talk="1"></canvas>` : w === 'varo' ? UI().figure('varo', 58, 'data-talk="1" data-bare="1"') : w === 'solen' ? solenFig(58) : w === 'kade' ? `<canvas class="face advisor" width="58" height="67" data-species="human" data-color="${f.color}" data-advisor="1" data-bare="1" data-talk="1"></canvas>` : '';
    const who = w => w === 'aurel' ? [T('crAurel'), T('crAurelRole')] : w === 'varo' ? [T('varoName'), T('crVaroRole')] : w === 'solen' ? [T('cnName'), T('crSolenRole')] : w === 'kade' ? [T('proKade'), T('crKadeRole')] : [T('crNarr'), ''];
    return new Promise(res => {
      const m = UI().openModal(`<div class="event-modal moment-modal story-modal crown-modal">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="320" data-scene="ev:crown" data-kind="0" data-color="${f.color}" data-nofade="1"></canvas>
          <div class="disc-badge m-badge story-badge cr-badge">${T('crPalace')}</div></div>
        <div class="cr-sub"><div class="cr-fig"></div><div class="grow"><div class="cr-who"></div><p class="cr-text"></p></div></div>
        <div class="arr-foot"><span class="cr-dots">${CROWN.map(() => '<i></i>').join('')}</span><button class="btn primary cr-next"></button></div></div>`, 'event moment story locked');
      const bd = document.querySelector('#modal-root .modal-backdrop'); if (bd) bd.removeAttribute('data-action');
      const cv = m.querySelector('canvas.scene'), sub = m.querySelector('.cr-sub'), txt = m.querySelector('.cr-text'), nb = m.querySelector('.cr-next');
      let step = -1, typer = null, full = '', knell = null;
      const show = () => {
        const c = CROWN[step], [name, role] = who(c.who);
        // Die Glocke des Ratssaals schlägt nur beim Abschied, bis es weitergeht
        clearInterval(knell); knell = null;
        cv.dataset.kind = step; delete cv.dataset.t0;
        sub.classList.toggle('narr', c.who === 'narr'); sub.classList.remove('in'); void sub.offsetWidth; sub.classList.add('in');
        m.querySelector('.cr-fig').innerHTML = fig(c.who);
        m.querySelector('.cr-who').innerHTML = `<b>${name}</b>${role ? `<small>${role}</small>` : ''}`;
        m.querySelectorAll('.cr-dots i').forEach((d, i) => d.classList.toggle('on', i <= step));
        nb.innerHTML = step === CROWN.length - 1 ? `${I('rank')} ${T('crBegin')}` : `${I('next')} ${T('proNext')}`;
        UI().faces = [...document.querySelectorAll('canvas.face')];
        full = T('cr' + step); let i = 0; txt.textContent = ''; clearInterval(typer);
        typer = setInterval(() => { i += 2; txt.textContent = full.slice(0, i); if (i >= full.length) clearInterval(typer); }, 24);
        m.querySelector('.cr-badge').textContent = T(step < 3 ? 'crPalace' : 'crTitle');
        if (step === 8) ST.Audio.jingle('rank', true) || ST.Audio.sfx('fanfare');
        else if (step === 7) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research');
        else if (step === 2) { ST.Audio.sfx('knell'); knell = setInterval(() => ST.Audio.sfx('knell'), 4200); }
        else ST.Audio.sfx('select');
      };
      const adv = () => {
        if (step >= 0 && txt.textContent.length < full.length) { clearInterval(typer); txt.textContent = full; return; }
        if (step >= CROWN.length - 1) { UI().closeModal(); return; }
        step++; show();
      };
      nb.onclick = adv; m.querySelector('.event-stage').onclick = adv;
      UI().modalCleanup = () => { clearInterval(typer); clearInterval(knell); P.crownNext = null; res(); };
      P.crownNext = adv;
      adv();
    });
  }

  // ---------- Kampf gegen die Schwarzflaggen in der echten Kampfansicht ----------
  // Läuft auf einer Kopie der Flottenliste: Der Prolog verändert den Spielstand nicht.
  async function fight(s) {
    const H = ST.Home, C = ST.Combat;
    H.ensurePirates(s);
    const pf = s.factions[H.PIRATES], f = s.factions[0];
    const keep = { fleets: s.fleets, rng: s.rng, nextId: s.nextId, pfc: pf.fleetCounter, fc: f.fleetCounter, reports: s.reports && s.reports.length };
    const mine = s.fleets.find(x => x.owner === 0 && x.systemId === P.sys && (x.ships.fighter || 0) > 0);
    s.fleets = [];
    const me = G.createFleet(s, 0, P.sys, { fighter: 2 }); if (mine) me.name = mine.name;
    const pir = G.createFleet(s, H.PIRATES, P.sys, { gunboat: 1, fighter: 1 }); pir.name = T('pirFleet');
    let won = true;
    try {
      const b = C.createBattle(s, P.sys, 0, H.PIRATES);
      C.aiTactics(s, b, 'D');
      await ST.CombatUI.resolve(s, b, 'A');
      won = b.winner === 'A' || b.retreated === 'D';
    } finally {
      s.fleets = keep.fleets; s.rng = keep.rng; s.nextId = keep.nextId; pf.fleetCounter = keep.pfc; f.fleetCounter = keep.fc;
      if (s.reports && keep.reports != null) s.reports.length = keep.reports;
    }
    return won;
  }

  // ---------- Ablauf ----------
  async function run(s) {
    const f = s.factions[0], h = s.planets[f.home];
    if (!h || P.on) return;
    P.on = true; P.fading = false; P.sys = h.systemId; P.home = h.id; P.hIdx = -1; P.ships = []; P.pir = []; P.fx = []; P.sig = null; P.stone = false; P.beam = null; P.flare = null; P.dust = null; P.want = null; P.to = null; P.anchor = null;
    P.abortP = new Promise((_, rej) => { P.abort = () => rej(SKIP); }); P.abortP.catch(() => {});
    document.body.classList.add('prolog');
    const R = Rn().R, sys = s.systems[P.sys];
    Rn().resize(); R.sel = null; UI().view = null;
    Rn().centerOn(sys.x, sys.y); R.cam.zoom = 1.1;
    P.k = 1; P.kT = 1; R.pro = P;
    ST.Audio.setMood('calm');
    let skipped = false;
    try {
      const c = await opening(s);
      if (c === 'skip') throw SKIP;
      hud(s);
      // Kamera taucht ins Heimatsystem ein
      const fit = () => Math.max(2.4, Math.min(7, 0.42 * Math.min(R.w, R.h) / ((P.belt || 80) * Math.sqrt(R.cam.zoom))));
      P.kT = fit();
      await guard(sleep(1600));
      // Start von der Heimatwelt
      const h0 = homeLocal(); P.ships = [newShip(h0), newShip(h0)];
      // Das Signal liegt seitlich im Gürtel (links oder rechts, weg von Ziel- und Funkkasten), fern der Heimatwelt
      const br = P.belt || 80, ha = h0.x > 0 ? Math.PI + (h0.y > 0 ? -0.25 : 0.25) : (h0.y > 0 ? -0.25 : 0.25), sig = { x: Math.cos(ha) * br, y: Math.sin(ha) * br };
      // Wartepunkt nach dem Start: zwischen Heimatwelt und Gürtel, in Richtung Bildmitte
      const ma = Math.atan2(h0.y, h0.x) + Math.sign(Math.sin(ha - Math.atan2(h0.y, h0.x)) || 1) * 0.7, mr = (len(h0) + br) / 2;
      await guard(fly({ x: Math.cos(ma) * mr * 0.8, y: Math.sin(ma) * mr * 0.55 }, 26));
      await guard(say('proK1'));
      P.sig = sig;
      ST.Audio.sfx('incoming');
      await guard(say('proK2'));
      await guard(goal('proGoalSignal', 'proGoalSignalH', 'signal'));
      clearGoal();
      const d = len(P.sig), stop = { x: P.sig.x / d * (d - 10), y: P.sig.y / d * (d - 10) };
      await guard(fly(stop, 38));
      P.stone = true; ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research');
      await guard(say('proK3'));
      // Schwarzflaggen aus dem Schatten des Gürtels
      const ang = Math.atan2(P.sig.y, P.sig.x), px = Math.cos(ang + Math.PI / 2), py = Math.sin(ang + Math.PI / 2);
      P.pir = [-1, 1].map(sd => { const sx = P.sig.x * 1.22 + px * sd * 12, sy = P.sig.y * 1.22 + py * sd * 12, q = { x: sx, y: sy, ang: ang + Math.PI, trail: [], a: 1 };
        q.tx = P.sig.x * 1.02 + px * sd * 9; q.ty = P.sig.y * 1.02 + py * sd * 9; return q; });
      ST.Audio.setMood('tension'); ST.Audio.jingle('threat', true) || ST.Audio.sfx('alarm');
      await guard(sleep(900));
      await guard(say('proK4', { btn: `${I('sword')} ${T('proFight')}` }));
      goal('proGoalFight');
      const won = await guard(fight(s));
      clearGoal();
      ST.Audio.setMood('tension');
      const t0 = Rn().R.time;
      if (won) {
        for (const q of P.pir) { P.fx.push({ x: q.x, y: q.y, t0: t0 + Math.random() * 0.3 }); q.a = 0; } ST.Audio.sfx('explosion');
        await guard(sleep(900));
        await guard(say('proK5w'));
      } else {
        // Verloren: Wir ziehen uns sichtbar zurück, die Schwarzflaggen bleiben am Stein. Dann erwacht der Stein und vertreibt sie.
        for (const q of P.pir) { q.guard = true; q.tx = P.sig.x + (q.tx - P.sig.x) * 0.7; q.ty = P.sig.y + (q.ty - P.sig.y) * 0.7; }
        const ds = len(P.sig), back = { x: P.sig.x / ds * Math.max(ds * 0.45, ds - 42), y: P.sig.y / ds * Math.max(ds * 0.45, ds - 42) };
        await guard(Promise.all([fly(back, 30), say('proK5l')]));
        P.flare = Rn().R.time; ST.Audio.sfx('alarm');
        await guard(sleep(1100));
        for (const q of P.pir) { q.flee = true; q.fs = 46; q.fa = Math.atan2(q.y - P.sig.y, q.x - P.sig.x) + (Math.random() - 0.5) * 0.5; }
        await guard(sleep(800));
        await guard(say('proK5l2'));
      }
      P.pir = [];
      // Der Stein feuert auf die Hauptstadt und zerfällt
      P.beam = Rn().R.time; ST.Audio.jingle('window', true) || ST.Audio.sfx('research');
      await guard(sleep(1400));
      P.dust = Rn().R.time;
      await guard(sleep(1400));
      await guard(say('proK6'));
      ST.Audio.setMood('calm');
      await guard(solenCall());
      await guard(goal('proGoalHome', 'proGoalHomeH', 'home', { planet: esc(h.name) }));
      clearGoal();
      say('proK7', { auto: true, keep: true });
      await guard(fly(() => homeLocal(), 40, 3));
      hideRadio();
      for (const q of P.ships) q.hidden = true;
      ST.Audio.sfx('colonize');
      await guard(sleep(700));
      ST.Audio.setMood('bright');
      await guard(crown(s));
    } catch (e) {
      if (e !== SKIP) { console.error(e); }
      skipped = true;
      if (document.getElementById('modal-root').classList.contains('open')) { UI().modalCleanup = null; UI().closeModal(); }
    }
    await finish(s, skipped);
  }

  async function finish(s, skipped) {
    const f = s.factions[0], h = s.planets[f.home];
    clearInterval(P.typer);
    if (P.key) window.removeEventListener('keydown', P.key);
    P.on = false; P.want = null; P.next = null; P.ships = []; P.pir = [];
    s.prolog = { done: true, skipped: !!skipped };
    // Varo hat sich im Prolog schon vorgestellt: die Vorstellung der Kammer entfällt
    if (!skipped) f.chamberIntro = s.turn;
    document.body.classList.remove('prolog');
    document.body.classList.add('prolog-out');
    Rn().resize();
    const sys = s.systems[P.sys]; Rn().centerOn(sys.x, sys.y); Rn().R.cam.zoom = 1.1;
    P.kT = 1; P.fading = true;
    if (!P.el) Rn().R.pro = null;
    UI().view = h && h.owner === 0 ? { type: 'planet', id: h.id } : null;
    Rn().R.sel = { type: 'system', id: P.sys };
    UI().refresh();
    ST.Main.paintShipIcons(document);
    ST.Audio.setMood('calm');
    if (P.el) {
      const tt = P.el.querySelector('.pro-title');
      tt.innerHTML = `<b>${T('crAfter', { planet: esc(h.name) })}</b>`; tt.hidden = false;
      P.el.classList.add('out');
      await sleep(3000);
      P.el.remove(); P.el = null;
    }
    document.body.classList.remove('prolog-out');
    ST.Save.autosave(s);
  }

  ST.Prolog = { run, draw, active: () => P.on, P };
})();
