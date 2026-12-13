// Ascendis: Glyph Crown – Kampfansicht: Wahl automatisch/manuell, animierte Schlacht, Kampfbericht
(function () {
  const D = ST.DATA, G = ST.Game, C = ST.Combat, T = (k, p) => ST.T(k, p), fmt = (n, d) => ST.i18n.fmt(n, d);
  const UI = ST.UI;

  function composition(counts, state, fid) {
    const color = state && fid != null ? state.factions[fid].color : '#9aa6bd', grd = state && fid != null && state.factions[fid] && state.factions[fid].guardian;
    const ico = c => c === 'planet' ? `<span class="comp-ico">${ST.icon('defense')}</span>` : c === 'missile' ? `<span class="comp-ico">${ST.icon('missile')}</span>` : `<canvas class="ship-ico" width="34" height="22" data-ship="${c}" data-color="${color}"></canvas>`;
    const rows = D.SHIP_ORDER.concat(['missile', 'planet']).filter(c => counts[c]).map(c => `<li>${ico(c)}<span class="grow">${grd && c === 'leviathan' ? T('grdCore') : grd ? T('grdEscort') : T('s_' + c)}</span><b>${counts[c]}×</b></li>`).join('');
    return `<ul class="comp">${rows || `<li class="muted">${T('none')}</li>`}</ul>`;
  }
  function sidePower(b, side) {
    return C.alive(b, side).reduce((s, u) => s + u.atk * 2 + (u.hull + u.shield) * 0.5, 0);
  }

  const vetOf = (b, side) => Math.max(0, ...b.units.filter(u => u.side === side && u.vet != null).map(u => u.vet));
  // Lagehinweise: Stellung und Rückzugstempo
  function postureLine(b, humanSide) {
    if (!b.posture) return '';
    const mine = humanSide === 'D';
    return `<span class="posture">${ST.icon(b.posture === 'outpost' ? 'sensors' : 'planets')} ${T((mine ? 'postureMine_' : 'postureFoe_') + b.posture, { n: C.OUTPOST_JOIN })}</span>`;
  }
  function chaseLine(b, humanSide) {
    const p = C.retreatPreview(b, humanSide);
    if (!p.chase) return `<span class="pos">${ST.icon('drive')} ${T('chaseNone')}</span>`;
    return `<span class="${p.caught ? 'warn' : 'pos'}">${ST.icon('drive')} ${T(p.caught ? 'chaseDanger' : 'chaseSafe', { f: fmt(p.flee), c: fmt(p.chase) })}</span>`;
  }

  let lastVictory = 0;
  // Der Wächter der Ithraner im Gefecht: Kern mit drei kreisenden Ringen (wie in seiner Szene), dreht langsamer, je mehr er abbekommt
  function drawGuardian(ctx, x, y, t, flash, life) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 70); g.addColorStop(0, `rgba(170,120,255,${0.35 * life + 0.08})`); g.addColorStop(1, 'rgba(170,120,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 70, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (0.2 + i * 0.12) * (0.3 + 0.7 * life) + i);
      ctx.strokeStyle = `rgba(190,150,255,${0.75 - i * 0.15})`; ctx.lineWidth = 4 - i;
      const r = 40 - i * 8; ctx.beginPath(); ctx.ellipse(0, 0, r, r * (0.35 + i * 0.2), 0, 0.3, Math.PI * 2 - 0.3); ctx.stroke(); ctx.restore();
    }
    const m = ctx.createLinearGradient(x - 20, y - 16, x + 20, y + 16); m.addColorStop(0, '#d8d2f0'); m.addColorStop(1, '#4a4466');
    ctx.fillStyle = m; ctx.beginPath(); ctx.moveTo(x - 24, y); ctx.lineTo(x, y - 15); ctx.lineTo(x + 24, y); ctx.lineTo(x, y + 15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(235,215,255,${0.5 + 0.4 * Math.sin(t * 3) * life})`; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`; ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.fill(); }
  }
  function resolve(state, b, humanSide) {
    return new Promise(done => {
      if (state.settings.autoCombat) { C.runAll(state, b); done(); return; }
      ST.Audio.setMood('battle'); ST.Audio.sfx('alarm');
      const sys = state.systems[b.sysId];
      const pa = sidePower(b, 'A'), pd = sidePower(b, 'D');
      const mine = humanSide === 'A' ? pa : pd, theirs = humanSide === 'A' ? pd : pa;
      // Siegchance: die Schlacht mehrmals durchgespielt (wie im Gefecht selbst)
      const odds = C.winChance(state, b, humanSide);
      const oddsTxt = odds > 0.65 ? T('oddsGood') : odds > 0.4 ? T('oddsEven') : T('oddsBad');
      const sideHtml = (side, fid) => `<div class="battle-side ${side === humanSide ? 'mine' : ''}" style="--c:${state.factions[fid].color}">
        <div class="bs-head">${UI.face(state.factions[fid], 64)}<div class="grow ellipsis">${UI.factionChip(state, fid)}<div class="sub">${side === 'A' ? T('attacker') : T('defender')}${side === humanSide ? ' · ' + T('you') : ''}${vetOf(b, side) ? ' · ' + UI.starsHtml(vetOf(b, side)) : ''}</div></div></div>
        ${composition(b.before[side], state, fid)}<div class="bs-power">${ST.icon('sword')} ${T('power')}: <b>${fmt(side === 'A' ? pa : pd)}</b></div></div>`;
      const m = UI.openModal(`<div class="modal-head"><h2>${ST.icon('sword')}${T('battleAt', { name: UI.esc(sys.name) })}</h2></div>
        <div class="battle-sides">${sideHtml('A', b.a)}<div class="vs">VS</div>${sideHtml('D', b.d)}</div>
        <div class="odds"><span class="sub">${T('odds')}</span><div class="odds-bar"><i style="width:${odds * 100}%;background:${state.factions[0].color}"></i></div><b class="${odds > 0.65 ? 'pos' : odds > 0.4 ? 'warn' : 'neg'}">${oddsTxt}</b></div>
        <div class="battle-intel">${postureLine(b, humanSide)}${chaseLine(b, humanSide)}</div>
        <div class="choice-row">
          <button class="choice" data-c="auto">${ST.icon('next')}<b>${T('auto')}</b><span>${T('autoHint')}</span></button>
          <button class="choice primary" data-c="manual">${ST.icon('fleet')}<b>${T('manual')}</b><span>${T('manualHint')}</span></button>
        </div>`, 'battle-pre locked');
      m.querySelector('[data-c=auto]').onclick = () => { UI.closeModal(); C.runAll(state, b); done(); };
      m.querySelector('[data-c=manual]').onclick = () => setup(state, b, humanSide, done);
    });
  }

  function setup(state, b, humanSide, done) {
    const sys = state.systems[b.sysId];
    const opts = C.sanitize(b, humanSide);
    let formation = b.formation[humanSide] || 'line';
    let order = b.order[humanSide] || 'attack';
    const other = humanSide === 'A' ? 'D' : 'A';
    const compAdv = b.computer[humanSide] - b.computer[other], psiAdv = b.psi[humanSide] - b.psi[other];
    let posture = b.posture;
    const postureBox = humanSide === 'D' && b.posture ? `<h3>${T('stanceTitle')}</h3>
      <div class="order-grid posture-grid">${['orbit', 'outpost'].map(p => `<button class="order-btn ${p === posture ? 'on' : ''}" data-p="${p}"><b>${ST.icon(p === 'outpost' ? 'sensors' : 'planets')} ${T(p === 'orbit' ? 'stance2_attack' : 'stance2_outpost')}</b><span>${T('postureMine_' + p, { n: C.OUTPOST_JOIN })}</span></button>`).join('')}</div>` : '';
    const m = UI.openModal(`<div class="modal-head"><h2>${T('battleAt', { name: UI.esc(sys.name) })}</h2></div>
      ${postureBox}
      <h3>${T('formation')}</h3>
      <div class="formation-grid">${opts.formations.map(f => `<button class="formation ${f === formation ? 'on' : ''}" data-f="${f}">
        <canvas width="120" height="70" data-fp="${f}"></canvas><b>${T('f_' + f)}</b><span>${T('fd_' + f)}</span></button>`).join('')}</div>
      <h3>${T('battleOrder')}</h3>
      <div class="order-grid">${opts.orders.map(o => `<button class="order-btn ${o === order ? 'on' : ''}" data-o="${o}"><b>${T('o_' + o)}</b><span>${T('od_' + o)}</span></button>`).join('')}</div>
      <div class="battle-intel">
        <span ${UI.tip ? '' : ''}>${ST.icon('sensors')} ${T('hitChance')}: <b>${Math.round(C.hitChance(b, humanSide) * 100)} %</b> · ${T('enemy')}: <b>${Math.round(C.hitChance(b, other) * 100)} %</b></span>
        <span>${ST.icon('drive')} ${C.retreatRound(b, humanSide) === 0 ? T('retreatEarly') : T('retreatLater')}</span>
        ${chaseLine(b, humanSide)}
        ${psiAdv !== 0 ? `<span class="${psiAdv > 0 ? 'pos' : 'neg'}">${ST.icon('psi')} ${psiAdv > 0 ? T('psiAdvantage') : T('psiDisadvantage')}</span>` : ''}
        ${b.neutron[humanSide] ? `<span class="pos">${ST.icon('weapons')} ${T('neutronArmed')}</span>` : ''}
      </div>
      <div class="slider-row"><label>${T('priority')}</label><select id="prio">${opts.priorities.map(p => `<option value="${p}" ${b.priority[humanSide] === p ? 'selected' : ''}>${T('p_' + p)}</option>`).join('')}</select></div>
      <div class="actions"><button class="btn primary" id="go">${T('startBattle')}</button></div>`, 'battle-setup locked');
    m.querySelectorAll('canvas[data-fp]').forEach(c => drawFormationPreview(c, c.dataset.fp, state.factions[0].color));
    m.querySelectorAll('.formation').forEach(btn => btn.onclick = () => {
      formation = btn.dataset.f;
      m.querySelectorAll('.formation').forEach(x => x.classList.toggle('on', x === btn));
    });
    m.querySelectorAll('.order-btn[data-o]').forEach(btn => btn.onclick = () => {
      order = btn.dataset.o;
      m.querySelectorAll('.order-btn[data-o]').forEach(x => x.classList.toggle('on', x === btn));
    });
    m.querySelectorAll('[data-p]').forEach(btn => btn.onclick = () => {
      posture = btn.dataset.p;
      m.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x === btn));
    });
    m.querySelector('#go').onclick = () => {
      if (posture && posture !== b.posture) C.setPosture(b, posture);
      b.order[humanSide] = order;
      b.formation[humanSide] = formation;
      b.priority[humanSide] = m.querySelector('#prio').value;
      battleView(state, b, humanSide, done);
    };
  }

  function drawFormationPreview(c, f, color) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    const fake = [];
    for (let i = 0; i < 9; i++) fake.push({ cls: i < 2 ? 'transport' : i < 5 ? 'fighter' : 'cruiser', civil: i < 2, size: i < 2 ? 2 : i < 5 ? 1 : 3 });
    const pos = layout(fake, f, 'A', 120, 70, 0.32);
    fake.forEach((u, i) => ST.Render.drawShipIcon(ctx, pos[i].x, pos[i].y, 4 + u.size * 1.3, u.civil ? '#9aa6bd' : color, 0, u.cls));
  }

  // Positionen je Formation (Seite A links, D rechts gespiegelt)
  function layout(units, formation, side, W, H, spread) {
    const n = units.length;
    const dir = side === 'A' ? 1 : -1;
    const baseX = side === 'A' ? W * spread : W * (1 - spread);
    const cy = H / 2;
    const res = [];
    const civ = units.map((u, i) => [u, i]).filter(([u]) => u.civil);
    const war = units.map((u, i) => [u, i]).filter(([u]) => !u.civil);
    const put = (i, x, y) => { res[i] = { x, y }; };
    const colGap = Math.min(42, W * 0.06), rowGap = Math.min(38, (H - 40) / Math.max(1, Math.min(n, 12)));
    if (formation === 'wedge') {
      units.forEach((u, i) => {
        const k = Math.ceil(i / 2), s = i % 2 ? -1 : 1;
        put(i, baseX + dir * (W * 0.08 - k * colGap * 0.7), cy + s * k * rowGap * 0.8);
      });
    } else if (formation === 'pincer') {
      units.forEach((u, i) => {
        const g = i % 2 ? -1 : 1, k = Math.floor(i / 2);
        put(i, baseX + dir * (W * 0.04 - (k % 4) * colGap * 0.6), cy + g * (H * 0.28 + Math.floor(k / 4) * rowGap * 0.7) - g * (k % 4) * 4);
      });
    } else if (formation === 'ring') {
      civ.forEach(([u, i], k) => put(i, baseX - dir * k * colGap * 0.5, cy + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * rowGap * 0.6));
      war.forEach(([u, i], k) => {
        const a = (k / Math.max(1, war.length)) * Math.PI * 2;
        const r = Math.min(H * 0.38, 26 + war.length * 4);
        put(i, baseX + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r);
      });
    } else {
      const perCol = Math.max(1, Math.ceil(n / Math.ceil(n / 10)));
      units.forEach((u, i) => {
        const col = Math.floor(i / perCol), row = i % perCol;
        const rows = Math.min(perCol, n - col * perCol);
        put(i, baseX - dir * col * colGap, cy + (row - (rows - 1) / 2) * rowGap);
      });
    }
    // In den sichtbaren Bereich einpassen (große Flotten)
    const ys = res.map(p => p.y), xs = res.map(p => p.x);
    const spanY = Math.max(...ys) - Math.min(...ys), maxY = H * 0.84;
    if (spanY > maxY) { const k = maxY / spanY, mid = (Math.max(...ys) + Math.min(...ys)) / 2; res.forEach(p => { p.y = cy + (p.y - mid) * k; }); }
    const lo = side === 'A' ? W * 0.05 : W * 0.55, hi = side === 'A' ? W * 0.45 : W * 0.95;
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    if (n && (minX < lo || maxX > hi)) {
      const k = Math.min(1, (hi - lo) / Math.max(1, maxX - minX)), mid = (minX + maxX) / 2, c = (lo + hi) / 2;
      res.forEach(p => { p.x = c + (p.x - mid) * k; });
    }
    return res;
  }

  // Kampftempo: frei wählbar und gespeichert; die Schüsse einer Runde verteilen sich über einige Sekunden,
  // nach jeder Runde hält die Schlacht kurz für einen Lagebericht an
  const SPEEDS = [0.5, 1, 2, 4];
  const LAGE_S = 3.4; // Lagebericht ab 2×: 3,4 s (2×), 1,7 s (4× wird übersprungen); Maus darüber hält ihn
  const CMD_ICON = { attack: 'sword', focus: 'sensors', guard: 'shield' };
  const haasFig = sz => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="3" data-who="haas" data-color="#c97a6a" data-talk="1" data-bare="1"></canvas>`;
  // Oberst Haas: ein Satz je Runde, je nach Lage und Verlauf (mehrere Fassungen, zufällig gewählt)
  function haasLine(chance, prev, round) {
    const d = chance - prev;
    let k = chance > 0.8 ? 'great' : chance > 0.6 ? 'ahead' : chance > 0.4 ? 'even' : chance > 0.2 ? 'behind' : 'bad';
    if (round > 1 && d >= 0.2 && chance > 0.4) k = 'turn';
    else if (round > 1 && d <= -0.2 && chance < 0.6) k = 'slip';
    return T('haas_' + k + (1 + Math.floor(Math.random() * 3)));
  }
  function battleView(state, b, humanSide, done) {
    const sys = state.systems[b.sysId];
    let pace = ST.Save.getPref('battleSpeed', 1); if (!SPEEDS.includes(pace)) pace = 1;
    const m = UI.openModal(`<div class="battle-top"><h2>${T('battleAt', { name: UI.esc(sys.name) })}</h2><span id="round-lbl"></span></div>
      <div class="battle-stage"><canvas id="battle-canvas"></canvas>
        <div class="round-report" hidden>
          <div class="rr-top"><span class="rr-head"></span><span class="rr-nums"></span></div>
          <div class="rr-mood"></div>
          <div class="rr-voice">${haasFig(44)}<div class="grow"><b>${T('mlIntelName')}</b><p class="rr-say"></p></div></div>
          <div class="rr-cmd"><span class="sub rr-cmd-lbl"></span><div class="seg">${Object.keys(C.CMDS).map(k => `<button class="seg-btn" data-cmd="${k}"><i class="rr-tick">${ST.icon('check')}</i>${ST.icon(CMD_ICON[k])} ${T('cmd_' + k)}</button>`).join('')}</div></div>
          <div class="rr-cmd-txt sub"></div>
          <div class="rr-go"><button class="btn primary small" data-l="next">${ST.icon('play')} <span></span></button><i class="rr-timer"><b></b></i></div>
          <div class="rr-ask"></div>
        </div></div>
      <div class="battle-controls">
        <button class="btn" id="b-pause" title="${UI.esc(T('pauseTip'))}">${ST.icon('pause')}</button>
        <div class="seg speed-seg"><span class="sub">${T('speedLbl')}</span>${SPEEDS.map(s => `<button class="seg-btn ${s === pace ? 'on' : ''}" data-speed="${s}">${s === 0.5 ? '½' : s}×</button>`).join('')}</div>
        <select id="b-form">${C.sanitize(b, humanSide).formations.map(f => `<option value="${f}" ${b.formation[humanSide] === f ? 'selected' : ''}>${T('formation')}: ${T('f_' + f)}</option>`).join('')}</select>
        <select id="b-prio">${C.choices(b, humanSide).priorities.map(p => `<option value="${p}" ${b.priority[humanSide] === p ? 'selected' : ''}>${T('p_' + p)}</option>`).join('')}</select>
        <span class="grow"></span>
        <button class="btn" id="b-skip">${T('skip')}</button>
        <button class="btn warn" id="b-allout" title="${UI.esc(T('tipAllout'))}">${ST.icon('sword')} ${T('allout')}</button>
        <button class="btn danger" id="b-retreat" disabled>${T('retreat')}</button>
      </div>`, 'battle-modal locked');
    const canvas = m.querySelector('#battle-canvas');
    const stage = m.querySelector('.battle-stage');
    const lage = stage.querySelector('.round-report');
    const onKey = e => { if (!m.isConnected) { document.removeEventListener('keydown', onKey); return; } const nb = lage.querySelector('.rr-go:not([hidden]) [data-l=next]'); if (!lage.hidden && nb && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nb.click(); } };
    document.addEventListener('keydown', onKey);
    lage.addEventListener('mouseenter', () => { hover = true; });
    lage.addEventListener('mouseleave', () => { hover = false; });
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const panOf = x => W ? Math.max(-0.8, Math.min(0.8, (x / W - 0.5) * 1.6)) : 0;
    function fit() {
      dpr = window.devicePixelRatio || 1;
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = W * dpr; canvas.height = H * dpr;
    }
    fit();
    let speed = pace, skipping = false, finished = false, paused = false, held = false, hover = false, asked = false, picked = false, roundShots = [];
    // Siegchance: zu Beginn und nach jeder Runde durchgespielt; angezeigt wird sie erst, wenn man die Runde gesehen hat
    let chance = C.winChance(state, b, humanSide), shownChance = chance, nextChance = chance, prevChance = chance;
    const chanceHist = [chance];
    const pauseBtn = m.querySelector('#b-pause');
    const setHeld = v => { held = v; pauseBtn.innerHTML = ST.icon(v ? 'play' : 'pause'); pauseBtn.classList.toggle('on', v); };
    pauseBtn.onclick = () => setHeld(!held);
    // Beim ersten Kampf: kurzer Hinweis, dass sich das Tempo einstellen lässt
    if (!ST.Save.getPref('battleSpeedHint', false)) {
      ST.Save.setPref('battleSpeedHint', true);
      const seg = m.querySelector('.speed-seg');
      seg.insertAdjacentHTML('beforeend', `<div class="speed-hint">${ST.icon('info')} ${T('battleSpeedHint')}</div>`);
      const hint = seg.querySelector('.speed-hint');
      setTimeout(() => hint.classList.add('gone'), 9000);
      seg.addEventListener('click', () => hint.classList.add('gone'));
    }
    const unitsBy = {};
    b.units.forEach(u => { unitsBy[u.uid] = u; u.alpha = 1; u.flash = 0; });
    function relayout(animate) {
      for (const side of ['A', 'D']) {
        const ships = b.units.filter(u => u.side === side && u.cls !== 'planet' && !u.missile && u.hull > 0 && !u.fled);
        // geflohene Schiffe verlassen das Feld
        b.units.filter(u => u.side === side && u.fled).forEach(u => { u.tx = side === 'A' ? -80 : W + 80; if (u.x == null) { u.x = u.tx; u.y = H / 2; } u.ty = u.y; });
        // Vorposten: die Verteidiger stehen weit vor dem Planeten, bis die Abwehr eingreift
        const forward = side === 'D' && b.posture === 'outpost' && b.units.some(u => u.join && b.round < u.join);
        const pos = layout(ships, b.formation[side], side, W, H, forward ? 0.42 : 0.27);
        const dir = side === 'A' ? -1 : 1;
        ships.forEach((u, i) => {
          u.tx = pos[i].x; u.ty = pos[i].y;
          if (!animate || u.x == null) { u.x = side === 'A' ? -40 : W + 40; u.y = u.ty; }
          // Rückzug: Entkommene verlassen das Feld, Eingeholte bleiben zurück, Verfolger setzen nach
          if (b.retreated === side) u.tx = u.escaped ? (dir < 0 ? -90 : W + 90) : u.tx + dir * W * 0.12;
          else if (b.retreated && b.pursuit && b.pursuit.caught) u.tx += -dir * W * 0.14;
        });
        b.units.filter(u => u.cls === 'planet' && u.side === side).forEach((u, i) => { u.tx = W - 120; u.ty = H / 2 + i * 120 - 0; if (u.x == null) { u.x = u.tx; u.y = u.ty; } });
        // Raketen schweben in Reihen neben ihrem Planeten
        b.units.filter(u => u.missile && u.side === side).forEach((u, i) => { u.tx = W - 190 - Math.floor(i / 8) * 16; u.ty = H / 2 - 60 + (i % 8) * 16; if (u.x == null) { u.x = u.tx; u.y = u.ty; } });
      }
    }
    relayout(false);
    const fx = []; // Strahlen, Explosionen, Partikel
    let queue = []; // geplante Schüsse der laufenden Runde
    let phase = 'approach', phaseT = 0;
    const roundLbl = m.querySelector('#round-lbl');
    const color = u => state.factions[u.fid].color;
    const stars = Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + 0.2, a: Math.random() * 0.7 + 0.2 }));

    m.querySelectorAll('[data-speed]').forEach(btn => btn.onclick = () => {
      speed = +btn.dataset.speed; ST.Save.setPref('battleSpeed', speed); m.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === btn));
    });
    m.querySelector('#b-form').onchange = e => { b.formation[humanSide] = e.target.value; relayout(true); };
    m.querySelector('#b-prio').onchange = e => { b.priority[humanSide] = e.target.value; };
    m.querySelector('#b-skip').onclick = () => { skipping = true; };
    const retreatBtn = m.querySelector('#b-retreat'), alloutBtn = m.querySelector('#b-allout');
    const updateButtons = () => {
      retreatBtn.disabled = !C.canRetreat(b, humanSide); alloutBtn.disabled = b.over || b.allout[humanSide];
      // Wenn es schlecht steht, leuchtet der Rückzug
      retreatBtn.classList.toggle('pulse', !retreatBtn.disabled && chance < 0.3);
    };
    // Rundenbefehl: gilt ab der nächsten Runde; darunter Vor- und Nachteil in Zahlen
    const cmdBtns = lage.querySelectorAll('[data-cmd]'), cmdTxt = lage.querySelector('.rr-cmd-txt');
    // Ein Klick wählt nur aus (Häkchen); ausgeführt wird ab der nächsten Runde. Nach einer Wahl wartet der Bericht auf „Weiter“.
    const cmdTextOf = (k, preview) => T(preview ? 'cmdPreview' : 'cmdChosen', { name: T('cmd_' + k), fx: T('cmdd_' + k) });
    const showCmd = () => { cmdBtns.forEach(x => x.classList.toggle('on', x.dataset.cmd === b.cmd[humanSide])); cmdTxt.textContent = cmdTextOf(b.cmd[humanSide]); cmdTxt.classList.remove('preview'); };
    cmdBtns.forEach(btn => {
      btn.onclick = () => { b.cmd[humanSide] = btn.dataset.cmd; picked = true; lage.classList.add('picked'); showCmd(); ST.Audio.sfx('select'); };
      btn.onmouseenter = () => { if (btn.dataset.cmd !== b.cmd[humanSide]) { cmdTxt.textContent = cmdTextOf(btn.dataset.cmd, true); cmdTxt.classList.add('preview'); } };
      btn.onmouseleave = showCmd;
    });
    // Lagebericht nach jeder Runde: Abschüsse, Verluste, wie es steht und ein Satz von Oberst Haas
    function showLage() {
      prevChance = chance; chance = nextChance; chanceHist.push(chance);
      const kills = roundShots.filter(s => s.kill && unitsBy[s.to].side !== humanSide && !unitsBy[s.to].wing).length;
      const lost = roundShots.filter(s => s.kill && unitsBy[s.to].side === humanSide && !unitsBy[s.to].wing).length;
      const mood = chance > 0.8 ? 'lageGreat' : chance > 0.6 ? 'lageAhead' : chance > 0.4 ? 'lageEven' : chance > 0.2 ? 'lageBehind' : 'lageBad';
      const cls = chance > 0.6 ? 'pos' : chance > 0.4 ? 'warn' : 'neg';
      const canFlee = C.canRetreat(b, humanSide);
      // Einmal je Schlacht: steht es schlecht, hält die Schlacht an und fragt nach
      const crit = chance <= 0.25 && !asked && !b.over;
      if (crit) asked = true;
      const hasShips = C.alive(b, humanSide).some(u => !u.missile && u.cls !== 'planet');
      lage.className = 'round-report ' + cls + (crit ? ' crit' : '');
      lage.querySelector('.rr-head').textContent = T('roundOf', { a: b.round, b: b.maxRounds });
      lage.querySelector('.rr-nums').innerHTML = `<span class="pos">${ST.icon('sword')} ${T('lageKills' + (kills < 2 ? kills : ''), { n: kills })}</span><span class="${lost ? 'neg' : 'sub'}">${ST.icon('close')} ${T('lageLost' + (lost < 2 ? lost : ''), { n: lost })}</span>`;
      const mo = lage.querySelector('.rr-mood'); mo.className = 'rr-mood ' + cls; mo.textContent = T(mood);
      lage.querySelector('.rr-say').textContent = haasLine(chance, prevChance, b.round);
      lage.querySelector('.rr-cmd-lbl').textContent = T('cmdLbl', { n: b.round + 1 });
      lage.querySelector('.rr-go span').textContent = T('lageNext', { n: b.round + 1 });
      lage.querySelector('.rr-go').hidden = crit;
      picked = false;
      showCmd();
      lage.querySelector('.rr-ask').innerHTML = crit ? `<div>${T(canFlee ? 'lageAsk' : hasShips ? 'lageAskLater' : 'lageNoFlee')}</div>
          <div class="rr-btns"><button class="btn small" data-l="go">${ST.icon('sword')} ${T('lageFight')}</button>${canFlee ? `<button class="btn small danger" data-l="flee">${ST.icon('drive')} ${T('retreat')}</button>` : ''}</div>` : '';
      lage.hidden = false;
      lage.querySelectorAll('[data-l]').forEach(btn => btn.onclick = () => {
        setHeld(false); lage.hidden = true; phase = 'pause'; phaseT = btn.dataset.l === 'flee' ? 0 : 1;
        if (btn.dataset.l === 'flee') retreatBtn.onclick();
      });
      updateButtons();
      if (crit) { setHeld(true); ST.Audio.sfx('alarm'); }
    }
    // Rückzug: Wahl zwischen „alle zusammen“ und „Schnelle retten“ (Langsame bleiben als Nachhut)
    retreatBtn.onclick = () => {
      if (!C.canRetreat(b, humanSide) || m.querySelector('.retreat-pick')) return;
      paused = true; lage.hidden = true; if (phase === 'lage' || phase === 'pause') { phase = 'pause'; phaseT = 0; }
      const p = C.retreatPreview(b, humanSide);
      const box = document.createElement('div');
      box.className = 'retreat-pick';
      box.innerHTML = `<b>${ST.icon('drive')} ${T('retreatHow')}</b>
        <p class="sub">${p.chase ? T(p.caught ? 'chaseDanger' : 'chaseSafe', { f: fmt(p.flee), c: fmt(p.chase) }) : T('chaseNone')}${p.risk > 0 ? ' · ' + T('wearRisk', { n: Math.round(p.risk * 100) }) : ''}</p>
        <div class="choice-row">
          <button class="choice" data-r="all">${ST.icon('fleet')}<b>${T('retreatAll')}</b><span>${T(p.caught ? 'retreatAllCaught' : 'retreatAllSafe')}</span></button>
          <button class="choice" data-r="fast" ${p.slow && p.fast ? '' : 'disabled'}>${ST.icon('split')}<b>${T('retreatFast')}</b><span>${p.slow && p.fast ? T('retreatFastHint', { fast: p.fast, slow: p.slow }) : T('retreatFastNo')}</span></button>
        </div>
        <button class="btn small" data-r="cancel">${T('cancel')}</button>`;
      stage.appendChild(box);
      box.querySelectorAll('[data-r]').forEach(btn => btn.onclick = () => {
        box.remove(); paused = false;
        if (btn.dataset.r === 'cancel' || b.over) return;
        C.retreat(b, humanSide, btn.dataset.r, state);
        for (const u of b.units) u.shownHull = u.shownHull == null ? u.hullMax : u.shownHull;
        relayout(true); updateButtons(); ST.Audio.sfx('alarm'); settleChance();
        if (!startPursuit()) { phase = 'end'; phaseT = 0; }
      });
    };
    alloutBtn.onclick = () => { C.allOut(b, humanSide); updateButtons(); ST.Audio.sfx('alarm'); };
    const aiSide = humanSide === 'A' ? 'D' : 'A';

    // Verfolgung als eigener kurzer Moment: Schriftzug, Klang, dann die Schüsse auf die Fliehenden
    let chased = false, banner = null;
    // Am Ende steht die Siegchance auf 100 % oder 0 %
    function settleChance() { if (!b.over) return; const c = b.winner === humanSide ? 1 : 0; if (chanceHist[chanceHist.length - 1] !== c) chanceHist.push(c); prevChance = chance; chance = c; }
    function startPursuit() {
      if (chased || !b.retreated) return false;
      chased = true;
      const shots = b.pursuitShots || [], weChase = b.retreated !== humanSide;
      banner = { t: 0, title: T(weChase ? 'pursuitBanner' : 'pursuitBannerFlee'), sub: T(shots.length ? (weChase ? 'pursuitSubChase' : 'pursuitSubFlee') : (weChase ? 'pursuitSubGone' : 'pursuitSubFree')), col: weChase ? '#ffb347' : '#9fd0ff' };
      ST.Audio.sfx('pursuit');
      roundLbl.textContent = T('pursuitLbl');
      queue = shots.map((sh, i) => ({ ...sh, at: 1.1 + (i / Math.max(1, shots.length)) * 1.1, done: false })); fightEnd = 2.6;
      phase = 'fight'; phaseT = 0;
      return true;
    }
    function startRound() {
      const shots = C.stepRound(state, b) || [];
      C.aiMidBattle(state, b, aiSide);
      nextChance = C.winChance(state, b, humanSide);
      relayout(true); updateButtons();
      // Schaden visuell erst beim Treffer anzeigen: aktuelle Werte merken
      roundShots = shots;
      // Schüsse über einige Sekunden verteilt, damit man einzelne Treffer und Abschüsse verfolgen kann
      const dur = Math.max(1.4, Math.min(3.2, 0.8 + shots.length * 0.16));
      queue = shots.map((s, i) => ({ ...s, at: (i / Math.max(1, shots.length)) * dur + Math.random() * 0.08, done: false }));
      fightEnd = dur + 0.7;
      phase = 'fight'; phaseT = 0;
      roundLbl.textContent = T('roundOf', { a: b.round, b: b.maxRounds });
      // Verborgene Lebenspunkte für Anzeige: Treffer werden zeitversetzt sichtbar
      for (const u of b.units) u.shownHull = u.shownHull == null ? u.hullMax : u.shownHull;
    }

    let last = performance.now(), lastSfx = 0, celebrated = false, fightEnd = 1.6;
    function frame(now) {
      if (finished) return;
      // Siegesfeier läuft auch bei langsamem Tempo nicht endlos
      const real = Math.min(0.05, (now - last) / 1000); last = now;
      // Pause (Knopf oder Nachfrage): Schüsse und Bewegung stehen still, der Bildschirm bleibt lebendig
      let dt = paused || held ? 0 : real * (phase === 'end' ? Math.max(speed, 0.75) : phase === 'lage' ? 1 : speed);
      if (skipping) {
        while (!b.over) { C.stepRound(state, b); C.aiMidBattle(state, b, aiSide); }
        for (const u of b.units) { u.shownHull = u.hull; if (u.hull <= 0) u.alpha = 0; }
        phase = 'end'; phaseT = 0.6; skipping = false; lage.hidden = true; setHeld(false); settleChance();
      }
      phaseT += dt;
      if (banner) banner.t += dt;
      if (phase === 'approach' && phaseT > 0.9) { if (b.over) { phase = 'end'; phaseT = 0; } else startRound(); }
      if (phase === 'fight') {
        for (const s of queue) {
          if (s.done || phaseT < s.at) continue;
          s.done = true;
          const a = unitsBy[s.from], t = unitsBy[s.to];
          const torp = (a.size || 0) >= 5 || a.cls === 'planet' || a.missile || a.ram;
          if (now - lastSfx > 70 / speed) { ST.Audio.sfx(torp ? 'torpedo' : 'laser', { pan: panOf(a.x) }); lastSfx = now; }
          const off = s.miss ? 24 + Math.random() * 20 : 8;
          fx.push({ type: torp ? 'torpedo' : 'beam', x1: a.x, y1: a.y, x2: t.x + (Math.random() - 0.5) * off, y2: t.y + (Math.random() - 0.5) * off, t: 0, life: 0.35, col: color(a), target: t, shot: s });
          if (a.ram) { a.tx = t.x; a.ty = t.y; }
        }
        if (queue.every(s => s.done) && !fx.some(f => f.type === 'beam' || f.type === 'torpedo') && phaseT > fightEnd) {
          if (b.over) { lage.hidden = true; settleChance(); if (!startPursuit()) { phase = 'end'; phaseT = 0; } }
          else if (speed >= 4 || chased) { prevChance = chance; chance = nextChance; chanceHist.push(chance); phase = 'pause'; phaseT = 0; }
          else { phase = 'lage'; phaseT = 0; showLage(); }
        }
      }
      // Lagebericht steht in echter Zeit (bei 2× halb so lang); bei einer Nachfrage wartet er auf eine Wahl
      // Nach einer Befehlswahl wartet der Bericht auf „Weiter“; sonst läuft er nach kurzer Zeit von selbst weiter (Leiste zeigt die Zeit)
      // Bei ½× und 1× wartet er immer auf „Weiter“ (in Ruhe lesen); ab 2× läuft er nach einigen Sekunden selbst weiter
      const lageMax = LAGE_S * 2 / speed, wait = picked || speed <= 1;
      if (phase === 'lage' && (hover || wait)) phaseT = Math.min(phaseT, wait ? 0 : 0.5);
      if (phase === 'lage') { lage.classList.toggle('waits', wait); const tb = lage.querySelector('.rr-timer b'); tb.style.width = (wait ? 0 : Math.max(0, 1 - phaseT / lageMax) * 100) + '%'; }
      if (phase === 'lage' && phaseT > lageMax) { lage.hidden = true; phase = 'pause'; phaseT = 0; }
      if (phase === 'pause' && phaseT > 0.35) startRound();
      // Sieg: Feuerwerk über dem Schlachtfeld, Siegesfanfare, etwas länger stehen lassen
      const won = b.winner === humanSide && !b.retreated;
      if (phase === 'end' && won) {
        if (!celebrated) { celebrated = true; lastVictory = Date.now(); ST.Audio.jingle('victory', true) || ST.Audio.sfx('fanfare'); }
        if (Math.random() < dt * 5) {
          const x = W * (0.15 + Math.random() * 0.7), y = H * (0.12 + Math.random() * 0.4), hue = [45, 130, 190, 280, 330][Math.floor(Math.random() * 5)];
          for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, v = 60 + Math.random() * 70; fx.push({ type: 'firework', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 1 + Math.random() * 0.5, hue }); }
          if (Math.random() < 0.6) ST.Audio.sfx('explosion', { pan: (x / W - 0.5) * 1.4, size: 1 });
        }
      }
      if (phase === 'end' && phaseT > (won ? 4.2 : 1.4)) { finish(); return; }

      // Bewegung zu Zielpositionen
      for (const u of b.units) {
        if (u.tx == null) continue;
        u.x += (u.tx - u.x) * Math.min(1, dt * 3);
        u.y += (u.ty - u.y) * Math.min(1, dt * 3) + Math.sin(now / 600 + u.uid) * 0.05;
        if (u.flash > 0) u.flash -= dt * 3;
        if (u.dead && u.alpha > 0) u.alpha = Math.max(0, u.alpha - dt * 1.5);
      }
      // Effekte
      for (const f of fx) {
        f.t += dt;
        if ((f.type === 'beam' || f.type === 'torpedo') && !f.hit && f.t >= f.life * 0.6) {
          f.hit = true;
          const t = f.target;
          if (f.shot.miss) { fx.push({ type: 'spark', x: f.x2, y: f.y2, vx: 0, vy: 0, t: 0, life: 0.3 }); continue; }
          if (f.shot.ram) { const a = unitsBy[f.shot.from]; a.dead = true; a.shownHull = 0; }
          t.flash = 1;
          t.shownHull = Math.max(t.hull, (t.shownHull || t.hullMax) - (f.shot.shieldHit ? 0 : f.shot.dmg));
          if (f.shot.kill) {
            t.shownHull = 0; t.dead = true; ST.Audio.sfx('explosion', { pan: panOf(t.x), size: t.cls === 'planet' ? 8 : (t.size || 1) });
            fx.push({ type: 'boom', x: t.x, y: t.y, t: 0, life: 0.9, r: 10 + (t.size || 1) * 5 });
            for (let i = 0; i < 14; i++) fx.push({ type: 'spark', x: t.x, y: t.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, t: 0, life: 0.6 + Math.random() * 0.5 });
          } else {
            if (f.shot.shieldHit) { if (Math.random() < 0.4) ST.Audio.sfx('shieldhit', { pan: panOf(t.x) }); } else ST.Audio.sfx('hit', { pan: panOf(t.x) });
            fx.push({ type: f.shot.shieldHit ? 'shield' : 'hit', x: f.x2, y: f.y2, t: 0, life: 0.35, r: 6 + (t.size || 1) * 3 });
          }
        }
        if (f.type === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; }
        if (f.type === 'firework') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 40 * dt; f.vx *= 0.985; }
      }
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i].t >= fx[i].life) fx.splice(i, 1);
      if (phase === 'end') for (const u of b.units) { if (u.hull <= 0) { u.dead = true; } }
      draw(now);
      requestAnimationFrame(frame);
    }

    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#050914'); g.addColorStop(1, '#0b0716');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (const s of stars) { ctx.fillStyle = `rgba(255,255,255,${s.a})`; ctx.fillRect(s.x * W, s.y * H, s.r, s.r); }
      const neb = ctx.createRadialGradient(W * 0.6, H * 0.3, 0, W * 0.6, H * 0.3, W * 0.5);
      neb.addColorStop(0, 'rgba(90,60,170,0.18)'); neb.addColorStop(1, 'rgba(90,60,170,0)');
      ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);
      // Einheiten
      for (const u of b.units) {
        if (u.alpha <= 0) continue;
        const waiting = u.join && b.round < u.join;
        ctx.globalAlpha = u.alpha * (waiting ? 0.35 : 1);
        if (u.cls === 'planet') {
          const pl = state.planets[u.planetId];
          ST.Render.drawPlanet(ctx, u.x + 30, u.y, 46, pl, now / 1000);
          if (u.shield > 0) { ctx.strokeStyle = `rgba(120,200,255,${0.25 + (u.flash > 0 ? u.flash * 0.5 : 0)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x + 30, u.y, 58, 0, Math.PI * 2); ctx.stroke(); }
        } else if (u.guardian) {
          drawGuardian(ctx, u.x, u.y, now / 1000, u.flash || 0, Math.max(0, u.hull / u.hullMax));
        } else {
          const s = 7 + u.size * 3.4;
          ST.Render.drawShipIcon(ctx, u.x, u.y, s, color(u), u.side === 'A' ? 0 : Math.PI, u.cls, { thrust: Math.abs(u.tx - u.x) > 3 ? 1 : 0.5, t: now / 1000 });
          if (u.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${u.flash * 0.5})`; ctx.beginPath(); ctx.arc(u.x, u.y, s * 0.8, 0, Math.PI * 2); ctx.fill(); }
        }
        // Lebensbalken
        const hb = u.cls === 'planet' ? 70 : 18 + u.size * 3;
        const hx = u.cls === 'planet' ? u.x - 5 : u.x - hb / 2, hy = u.cls === 'planet' ? u.y + 66 : u.y + 9 + u.size * 2;
        const frac = Math.max(0, (u.shownHull != null ? u.shownHull : u.hull) / u.hullMax);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(hx, hy, hb, 3);
        ctx.fillStyle = frac > 0.5 ? '#5fd38a' : frac > 0.25 ? '#f0b429' : '#ff5a5a'; ctx.fillRect(hx, hy, hb * frac, 3);
        // Schild als eigener blauer Balken über der Hülle
        if (u.shieldMax > 0) {
          const sf = Math.max(0, Math.min(1, u.shield / u.shieldMax));
          ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(hx, hy - 4, hb, 3);
          ctx.fillStyle = '#6cc4ff'; ctx.fillRect(hx, hy - 4, hb * sf, 3);
        }
        ctx.globalAlpha = 1;
      }
      // Effekte
      for (const f of fx) {
        const k = f.t / f.life;
        if (f.type === 'beam') {
          const p = Math.min(1, k / 0.6);
          ctx.strokeStyle = f.col; ctx.lineWidth = 2; ctx.globalAlpha = 1 - Math.max(0, (k - 0.6) / 0.4);
          ctx.shadowColor = f.col; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x1 + (f.x2 - f.x1) * p, f.y1 + (f.y2 - f.y1) * p); ctx.stroke();
          ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        } else if (f.type === 'torpedo') {
          const p = Math.min(1, k / 0.6);
          const x = f.x1 + (f.x2 - f.x1) * p, y = f.y1 + (f.y2 - f.y1) * p;
          const tg = ctx.createRadialGradient(x, y, 0, x, y, 7);
          tg.addColorStop(0, '#fff'); tg.addColorStop(0.4, f.col); tg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
        } else if (f.type === 'firework') {
          ctx.fillStyle = `hsla(${f.hue},90%,${60 + 30 * (1 - k)}%,${1 - k})`; ctx.beginPath(); ctx.arc(f.x, f.y, 2.2 * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
        } else if (f.type === 'hit') {
          ctx.fillStyle = `rgba(255,200,120,${1 - k})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.4 + k), 0, Math.PI * 2); ctx.fill();
        } else if (f.type === 'shield') {
          ctx.strokeStyle = `rgba(120,200,255,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.8 + k * 0.6), 0, Math.PI * 2); ctx.stroke();
        } else if (f.type === 'boom') {
          const r = f.r * (0.5 + k * 1.6);
          const bg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
          bg.addColorStop(0, `rgba(255,255,220,${1 - k})`); bg.addColorStop(0.35, `rgba(255,170,60,${0.9 * (1 - k)})`); bg.addColorStop(1, 'rgba(120,30,10,0)');
          ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fill();
        } else if (f.type === 'spark') {
          ctx.fillStyle = `rgba(255,${180 + Math.round(60 * (1 - k))},90,${1 - k})`; ctx.fillRect(f.x, f.y, 2, 2);
        }
      }
      // Planetenabwehr außer Reichweite (Vorposten)
      const wp = b.units.find(u => u.cls === 'planet' && u.join && b.round < u.join);
      if (wp) { ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#9fd0ff'; ctx.textAlign = 'right'; ctx.fillText(T('planetJoins', { n: wp.join }), W - 16, wp.y + 76); }
      drawStrength();
      // Seitenbeschriftung
      ctx.font = '600 13px system-ui, sans-serif'; ctx.textBaseline = 'top';
      ctx.fillStyle = state.factions[b.a].color; ctx.textAlign = 'left'; ctx.fillText(state.factions[b.a].name, 14, 12);
      ctx.fillStyle = state.factions[b.d].color; ctx.textAlign = 'right'; ctx.fillText(state.factions[b.d].name, W - 14, 12);
      if (banner && banner.t < 2.6 && phase !== 'end') {
        // Schriftzug „Verfolgung!“: springt auf, Speedlines, blendet nach gut zwei Sekunden aus
        const k = banner.t, a = Math.min(1, k * 4) * Math.min(1, (2.6 - k) * 2), z = 1 + 0.4 * Math.max(0, 1 - k * 4);
        ctx.save(); ctx.globalAlpha = a * 0.5; ctx.strokeStyle = banner.col; ctx.lineWidth = 2;
        for (let i = 0; i < 14; i++) { const y = H * 0.3 + (i * 37 % (H * 0.4)), x = ((k * 900 + i * 173) % (W + 300)) - 150; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120, y); ctx.stroke(); }
        ctx.globalAlpha = a; ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 48px system-ui, sans-serif'; ctx.shadowColor = banner.col; ctx.shadowBlur = 22; ctx.fillStyle = banner.col; ctx.fillText(banner.title, 0, -10);
        ctx.shadowBlur = 0; ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = '#e6ecf7'; ctx.fillText(banner.sub, 0, 30);
        ctx.restore();
      }
      if (phase === 'end') {
        const win = b.winner === humanSide;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = Math.min(1, phaseT * 2);
        if (win && !b.retreated) {
          // Sieg: goldener Schriftzug, der aufspringt und leuchtet
          const z = 1 + 0.35 * Math.max(0, 1 - phaseT * 3) + 0.03 * Math.sin(phaseT * 6);
          ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z);
          ctx.font = '800 64px system-ui, sans-serif'; ctx.shadowColor = '#ffcf5a'; ctx.shadowBlur = 28 + 10 * Math.sin(phaseT * 5);
          const gr = ctx.createLinearGradient(0, -32, 0, 32); gr.addColorStop(0, '#fff3c0'); gr.addColorStop(0.5, '#ffd24a'); gr.addColorStop(1, '#e09a20');
          ctx.fillStyle = gr; ctx.fillText(T('victory').toUpperCase(), 0, 0); ctx.restore(); ctx.shadowBlur = 0;
        } else {
          ctx.font = '700 34px system-ui, sans-serif';
          ctx.fillStyle = b.winner === 'draw' ? '#c9d3e6' : win ? '#7ef0a4' : '#ff7a7a';
          ctx.fillText(b.retreated ? T(b.retreated === humanSide ? 'retreated' : 'enemyFled') : b.winner === 'draw' ? T('draw') : win ? T('victory') : T('defeat'), W / 2, H / 2);
        }
        if (b.pursuit) { ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#c9d3e6'; ctx.fillText(pursuitText(b.pursuit), W / 2, H / 2 + 34); }
        ctx.globalAlpha = 1;
      }
    }

    // Siegchance: großer Balken oben in der Mitte, gleitet nach jeder Runde zum neuen Wert; darunter der Verlauf
    function drawStrength() {
      shownChance += (chance - shownChance) * 0.06;
      const bw = Math.min(340, W * 0.34), bx = W / 2 - bw / 2, by = 30, mine = state.factions[humanSide === 'A' ? b.a : b.d].color, foe = state.factions[humanSide === 'A' ? b.d : b.a].color;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx - 14, 6, bw + 28, 74, 10) : ctx.rect(bx - 14, 6, bw + 28, 74); ctx.fill();
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(220,230,250,0.85)';
      ctx.fillText(T('odds'), bx, by - 12);
      const pct = Math.round(shownChance * 100), col = shownChance > 0.6 ? '#7ef0a4' : shownChance > 0.4 ? '#f0c060' : '#ff7a7a';
      ctx.textAlign = 'right'; ctx.font = '800 18px system-ui, sans-serif'; ctx.fillStyle = col; ctx.fillText(pct + ' %', bx + bw, by - 12);
      // Veränderung seit der letzten Runde
      const dd = Math.round((chance - prevChance) * 100);
      if (dd && chanceHist.length > 1) { const w = ctx.measureText(pct + ' %').width; ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = dd > 0 ? '#7ef0a4' : '#ff7a7a'; ctx.fillText((dd > 0 ? '▲ +' : '▼ −') + Math.abs(dd), bx + bw - w - 10, by - 11); }
      ctx.fillStyle = foe; ctx.globalAlpha = 0.55; ctx.fillRect(bx, by, bw, 14); ctx.globalAlpha = 1;
      ctx.fillStyle = mine; ctx.fillRect(bx, by, bw * shownChance, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(bx + bw * shownChance - 1, by - 3, 2, 20);
      // Verlauf der Siegchance über die Runden
      const n = Math.max(b.maxRounds, chanceHist.length - 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(bx, by + 38); ctx.lineTo(bx + bw, by + 38); ctx.stroke();
      ctx.strokeStyle = mine; ctx.lineWidth = 2; ctx.beginPath();
      chanceHist.forEach((c, i) => { const x = bx + (i / n) * bw, y = by + 46 - c * 24; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    }

    function finish() {
      finished = true;
      UI.closeModal();
      done();
    }
    requestAnimationFrame(frame);
  }

  function pursuitText(p) {
    if (!p.caught) return T(p.broken ? 'pursuitBrokenSafe' : 'pursuitEscaped');
    return T(p.mode === 'fast' ? 'pursuitRear' : 'pursuitCaught', { n: p.caught, lost: p.lost, esc: p.escaped }) + (p.broken ? ' ' + T('pursuitBroken', { n: p.broken }) : '');
  }

  // Besonderheiten des Gefechts: Stellung, Verfolgung, Beförderungen
  function notes(state, r, human) {
    const out = [];
    if (r.posture) out.push(`${ST.icon(r.posture === 'outpost' ? 'sensors' : 'planets')}<span>${T('repPosture_' + r.posture, { name: UI.esc(state.factions[r.d].name), n: C.OUTPOST_JOIN })}</span>`);
    if (r.pursuit) out.push(`${ST.icon('drive')}<span>${UI.esc(state.factions[r.retreated === 'A' ? r.a : r.d].name)}: ${pursuitText(r.pursuit)} <small class="sub">(${T('chaseSpeeds', { f: fmt(r.pursuit.flee), c: fmt(r.pursuit.chase) })})</small></span>`);
    for (const p of r.promos || []) out.push(`${ST.icon('rank')}<span>${T('repPromo', { name: UI.esc(p.name), rank: T('vet_' + p.stars) })} ${UI.starsHtml(p.stars)}</span>`);
    return out.length ? `<div class="rep-notes">${out.map(x => `<div>${x}</div>`).join('')}</div>` : '';
  }
  function chartSvg(state, r) {
    const W = 600, H = 70, max = Math.max(1, ...r.hist.map(h => Math.max(h.A, h.D))), n = r.hist.length - 1;
    const line = side => r.hist.map((h, i) => `${(i / n * (W - 20) + 10).toFixed(1)},${(H - 8 - h[side] / max * (H - 16)).toFixed(1)}`).join(' ');
    const ticks = r.hist.map((h, i) => `<line x1="${i / n * (W - 20) + 10}" x2="${i / n * (W - 20) + 10}" y1="4" y2="${H - 6}" stroke="rgba(255,255,255,0.07)"/>`).join('');
    return `<svg class="rep-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${ticks}
      <polyline fill="none" stroke="${state.factions[r.a].color}" stroke-width="2.5" points="${line('A')}"/>
      <polyline fill="none" stroke="${state.factions[r.d].color}" stroke-width="2.5" points="${line('D')}"/></svg>`;
  }

  // ---------- Kampfbericht ----------
  // Landen nach dem Raumkampf: je feindlichem Planeten im System ein Knopf mit Kräften und Siegchance
  function landBox(state, report, human) {
    if (!human) return '';
    const sys = state.systems[report.sysId]; if (!sys) return '';
    const rows = [];
    for (const pl of sys.planets.map(id => state.planets[id])) {
      const fls = state.fleets.filter(f => f.owner === 0 && f.systemId === sys.id && G.invasionPossible(state, f, pl));
      if (!fls.length) continue;
      const n = fls.reduce((a, f) => a + G.invadeStrength(state, f), 0), c = Math.round(G.groundChance(state, pl, 0, n) * 100);
      const lbl = T('invade', { n: fmt((pl.ground && pl.ground.owner === 0 ? pl.ground.troops : 0) + n, 1), d: fmt(G.groundDefense(state, pl), 1), c });
      rows.push(`<div class="rep-land-row"><span class="grow">${ST.icon('planets')} <b>${UI.esc(pl.name)}</b></span><button class="btn danger" data-rep-land="${pl.id}" data-tip="${UI.esc(T('invadeTip'))}">${ST.icon('troops')} ${lbl}</button></div>`);
    }
    return rows.length ? `<div class="rep-land">${rows.join('')}</div>` : '';
  }
  function showReport(state, report) {
    return new Promise(resolve => {
      const human = report.a === 0 ? 'A' : report.d === 0 ? 'D' : null;
      const title = human ? (report.winner === human ? T('victory') : report.winner === 'draw' ? T('draw') : T('defeat')) : '';
      const cls = human ? (report.winner === human ? 'win' : report.winner === 'draw' ? 'draw' : 'lose') : 'draw';
      const col = side => {
        const fid = side === 'A' ? report.a : report.d;
        const before = report.before[side], after = report.after[side];
        const keys = D.SHIP_ORDER.concat(['missile', 'planet']).filter(c => before[c]);
        const lost = keys.reduce((s, c) => s + (c === 'planet' ? 0 : before[c] - (after[c] || 0)), 0);
        return `<div class="rep-side ${side === human ? 'mine' : ''}">
          <div class="rep-head">${UI.face(state.factions[fid], 48)}${UI.factionChip(state, fid)}<span class="sub">${side === 'A' ? T('attacker') : T('defender')}${side === human ? ' · ' + T('you') : ''}</span></div>
          <table class="table rep"><thead><tr><th></th><th>${T('before')}</th><th>${T('after')}</th><th>${T('losses')}</th></tr></thead><tbody>
          ${keys.map(c => { const a = before[c], z = after[c] || 0; return `<tr><td class="rep-name">${c === 'planet' ? `<span class="comp-ico">${ST.icon('defense')}</span>` : c === 'missile' ? `<span class="comp-ico">${ST.icon('missile')}</span>` : `<canvas class="ship-ico" width="40" height="26" data-ship="${c}" data-color="${state.factions[fid].color}"></canvas>`}<span>${T('s_' + c)}</span></td><td>${a}</td><td>${z}</td><td class="${a - z > 0 ? 'neg' : ''}">${a - z > 0 ? '−' + (a - z) : '–'}</td></tr>`; }).join('')}
          </tbody></table><div class="sub">${T('losses')}: <b class="${lost ? 'neg' : ''}">${lost}</b></div></div>`;
      };
      const total = Math.max(1, report.dealt.A + report.dealt.D);
      // Bühnenbild des Ausgangs (nur bei eigenen Gefechten): Sieg, Niederlage oder Patt, Bildaufbau per Zufall
      const big = side => { const b = report.before[side] || {}; return D.SHIP_ORDER.filter(c => b[c]).sort((x, y) => (D.SHIPS[y].size || 0) - (D.SHIPS[x].size || 0))[0] || 'cruiser'; };
      const foe = human === 'A' ? 'D' : 'A', sys = state.systems[report.sysId];
      const bpl = sys ? sys.planets.map(id => state.planets[id]).find(p => p.owner != null) || state.planets[sys.planets[0]] : null;
      const hero = report.mvp && report.mvp.side === human ? report.mvp.cls : big(human);
      let v = 1 + Math.floor(Math.random() * 9999);
      if (cls === 'lose' && report.retreated) v = v - (v % 3) + 2;
      const scene = human ? `<div class="event-stage rep-stage"><canvas class="scene fit ev-scene" width="680" height="200" data-scene="ev:battle" data-kind="${cls}" data-v="${v}" ${bpl ? `data-planet="${bpl.id}"` : ''} data-color="${state.factions[0].color}" data-ocolor="${state.factions[human === 'A' ? report.d : report.a].color}" data-cls="${hero}" data-ocls="${big(foe)}"></canvas>
        <div class="disc-badge m-badge">${title}</div></div>` : '';
      const m = UI.openModal(`<div class="report ${cls}">
        <div class="modal-head"><h2>${T('reportTitle', { name: UI.esc(report.system) })}</h2><span class="sub">${T('turn')} ${report.turn}</span></div>
        ${scene}
        ${title ? `<div class="rep-result">${ST.icon(cls === 'win' ? 'rank' : 'sword')} ${title}${report.retreated ? ` · ${T('retreated')}` : ''}</div>` : ''}
        <div class="rep-cols">${col('A')}${col('D')}</div>
        ${notes(state, report, human)}
        ${report.hist && report.hist.length > 1 ? `<h3>${T('strengthLbl')}</h3>${chartSvg(state, report)}` : ''}
        <h3>${T('damageDealt')}</h3>
        <div class="dmg-bar"><i style="width:${report.dealt.A / total * 100}%;background:${state.factions[report.a].color}"></i><i style="width:${report.dealt.D / total * 100}%;background:${state.factions[report.d].color}"></i></div>
        <div class="dmg-lbl"><span>${fmt(report.dealt.A)}</span><span>${fmt(report.dealt.D)}</span></div>
        <div class="kv">
          <div><span>${T('rounds')}</span><b>${report.rounds}</b></div>
          ${report.mvp ? `<div><span>${T('mvp')}</span><b>${T('s_' + report.mvp.cls)} (${state.factions[report.mvp.side === 'A' ? report.a : report.d].name}, ${fmt(report.mvp.dmg)})</b></div>` : ''}
          <div><span>${T('formation')}</span><b>${T('f_' + report.formation.A)} / ${T('f_' + report.formation.D)}</b></div>
          ${report.order ? `<div><span>${T('battleOrder')}</span><b>${T('o_' + report.order.A)}${report.allout && report.allout.A ? ' + ' + T('allout') : ''} / ${T('o_' + report.order.D)}${report.allout && report.allout.D ? ' + ' + T('allout') : ''}</b></div>` : ''}
          ${report.hit ? `<div><span>${T('hitChance')}</span><b>${report.hit.A} % / ${report.hit.D} %</b></div>` : ''}
          ${report.fled && (report.fled.A || report.fled.D) ? `<div><span>${T('psiFled')}</span><b>${report.fled.A} / ${report.fled.D}</b></div>` : ''}
        </div>
        ${report.planetsDown.length ? `<p class="warn">${T('planetDefDown', { list: report.planetsDown.map(UI.esc).join(', ') })}</p>` : ''}
        ${(report.planetHits || []).map(h => { const pl = state.planets.find(p => p.name === h.planet && p.owner === 0);
          return `<p class="warn">${ST.icon('repair')} ${T(h.lost > 0 ? 'repPlanetHitPop' : 'repPlanetHit', { planet: UI.esc(h.planet), t: h.taken, n: h.n, p: fmt(h.lost, 1) })}</p>${pl ? UI.damageBox(state, pl, G.damaged(pl)) : ''}`; }).join('')}
        ${landBox(state, report, human)}
        <div class="actions"><button class="btn primary" id="rep-ok">${T('continue')}</button></div></div>`, 'wide report-modal');
      ST.Main && ST.Main.paintShipIcons(m);
      if (human) {
        // Nachhall des Gefechts: Treffer und Explosionen im Takt der Szene, dann das Ergebnis
        const beats = [200, 650, 1000, 1500, 1900, 2400].map((ms, i) => setTimeout(() => m.isConnected && ST.Audio.sfx(i % 2 ? 'explosion' : 'laser'), ms));
        const fresh = Date.now() - lastVictory < 15000;
        setTimeout(() => m.isConnected && (cls === 'win' && fresh ? ST.Audio.sfx('fanfare') : ST.Audio.jingle(cls === 'win' ? 'victory' : cls === 'lose' ? 'threat' : 'research', true) || ST.Audio.sfx(cls === 'win' ? 'colonize' : 'error')), 2900);
        if (cls === 'win') { const st = m.querySelector('.rep-stage'); if (st) st.insertAdjacentHTML('beforeend', `<div class="confetti">${Array.from({ length: 36 }, (_, i) => `<i style="--x:${Math.random() * 100}%;--d:${(Math.random() * 1.2).toFixed(2)}s;--h:${[45, 130, 190, 280, 330][i % 5]};--r:${Math.round(Math.random() * 360)}deg"></i>`).join('')}</div>`); }
        const prevClean = () => beats.forEach(clearTimeout);
        m.addEventListener('click', e => { if (e.target.id === 'rep-ok') prevClean(); });
      }
      // Direkt nach dem Raumkampf landen: alle Truppen im System gehen hinunter, der Kasten zeigt danach den Brückenkopf
      m.querySelectorAll('[data-rep-land]').forEach(b => b.onclick = () => {
        const pl = state.planets[+b.dataset.repLand];
        const fresh = !pl.ground;
        for (const fl of state.fleets.filter(f => f.owner === 0 && f.systemId === pl.systemId)) if (G.invasionPossible(state, fl, pl)) G.invade(state, fl, pl);
        if (!pl.ground) return;
        ST.Audio.sfx(fresh ? 'launch' : 'build');
        const box = b.closest('.rep-land'); box.innerHTML = `<p class="good">${ST.icon('troops')} ${T('repLandDone', { planet: UI.esc(pl.name) })}</p>${UI.groundCard(state, pl)}`;
        ST.Main && ST.Main.paintShipIcons && ST.Main.paintShipIcons(document);
      });
      m.querySelector('#rep-ok').onclick = () => { UI.closeModal(); resolve(); };
      UI.modalCleanup = () => resolve();
    });
  }

  ST.CombatUI = { resolve, showReport };
})();
