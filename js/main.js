// Ascendis: Glyph Crown – Start, Eingaben, Spielschleife
(function () {
  const D = ST.DATA, G = ST.Game, UI = ST.UI, Rn = ST.Render, T = (k, p) => ST.T(k, p);
  const $ = UI.$;
  const M = { state: null, last: 0, drag: null, turnRunning: false };

  // ---------- Titelbildschirm ----------
  function showTitle() {
    UI.resetMapVisit();
    cancelDest();
    M.state = null; UI.state = null;
    document.body.classList.remove('in-game');
    const tut = document.getElementById('tutorial'); if (tut) tut.remove();
    if (ST.Tutorial) { ST.Tutorial.reset(); document.querySelectorAll('.tut-hl').forEach(e => e.classList.remove('tut-hl')); }
    UI.mapTip && UI.mapTip(null);
    const auto = ST.Save.autosaveMeta();
    const colors = D.PLAYER_COLORS;
    const esc = UI.esc, I = ST.icon;
    const pref = (k, d) => ST.Save.getPref(k, d);
    const myColor = pref('playerColor', colors[0]);
    const stratNow = pref('strategy', '');
    const slots = ST.Save.listSlots().filter(x => x.meta).length;
    // Kachel-Auswahl: eine Gruppe, ein verstecktes Feld mit der ID, die newGameFromForm liest
    const tiles = (id, value, items, cls) => `<input type="hidden" id="${id}" value="${value}"><div class="tiles ${cls || ''}" data-for="${id}">${items.map(it =>
      `<button class="tile ${String(it.v) === String(value) ? 'on' : ''}" data-v="${it.v}" ${it.tip ? UI.tip(it.tip) : ''} style="${it.c ? '--tc:' + it.c : ''}">${it.html}</button>`).join('')}</div>`;
    const STRAT_ICON = { '': 'star', industrialist: 'industry', technologist: 'research', ecologist: 'food', militarist: 'sword', expansionist: 'planets' };
    const DIFF = [['easy', '#5fd38a', 1], ['normal', '#4da3ff', 2], ['hard', '#f0b429', 3], ['brutal', '#ff5a5a', 4]];
    const GOAL_ICON = { standard: 'goal', score: 'stats', conquest: 'sword' };
    const rivals = D.FACTIONS.slice().sort(() => Math.random() - 0.5).slice(0, 5);
    const date = d => { try { return new Date(d).toLocaleDateString(ST.i18n.lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    $('#title').innerHTML = `
      <div class="title-card" data-view="menu">
        <div class="title-head">
          <h1 class="logo">ASCENDIS<span>GLYPH CROWN</span></h1>
          <p class="tagline">${T('tagline')}</p>
          <div class="setup-head"><button class="icon-btn" data-action="title-back" ${UI.tip(T('back'))}>${I('back')}</button><h2>${T('newGame')}</h2></div>
          <div class="lang-seg">${I('globe')}${[['de', 'Deutsch'], ['en', 'English']].map(([v, n]) => `<button class="${ST.i18n.lang === v ? 'on' : ''}" data-action="lang-set" data-v="${v}">${n}</button>`).join('')}</div>
        </div>
        <section class="tv tv-menu">
          ${auto ? `<button class="continue-card" data-action="continue" style="--c:${auto.color || myColor}">
            <canvas class="face" width="76" height="88" data-species="human" data-color="${auto.color || myColor}"></canvas>
            <span class="cc-text"><small>${T('continueGame')}</small><b>${esc(auto.faction)}</b>
              <span class="cc-meta">${I('next')} ${T('turn')} ${auto.turn}${auto.planets != null ? ` · ${I('planets')} ${T('tmPlanets', { n: auto.planets })}` : ''}${auto.date ? ` · ${date(auto.date)}` : ''}</span></span>
            <span class="cc-go">${I('next')}</span>
          </button>` : ''}
          <nav class="menu-list">
            <button class="menu-item ${auto ? '' : 'primary'}" data-action="title-new">${I('star')}<span><b>${T('newGame')}</b><small>${T('tmNewSub')}</small></span></button>
            <button class="menu-item" data-action="title-load" ${slots ? '' : 'disabled'}>${I('menu')}<span><b>${T('loadGame')}</b><small>${slots ? T('tmLoadSub', { n: slots }) : T('tmLoadNone')}</small></span></button>
            <label class="menu-item">${I('send')}<span><b>${T('importGame')}</b><small>${T('tmImportSub')}</small></span><input type="file" accept=".json,application/json" data-action="import" hidden></label>
          </nav>
          <div class="title-foot">
            <button class="btn small about-btn" data-action="about">${I('info')} ${T('tmAbout')}</button>
            <span class="sub">${T('tmLocal')}</span>
          </div>
        </section>
        <section class="tv tv-setup">
          <div class="setup-grid">
            <div class="sbox species-box" style="--c:${myColor}">
              <canvas class="face" id="ng-face" width="104" height="120" data-species="human" data-color="${myColor}"></canvas>
              <div class="grow">
                <h3>${T('tmYourSpecies')}</h3>
                <input id="ng-name" class="name-input" value="${esc(pref('playerName', T('defaultPlayerName')))}" maxlength="28" aria-label="${T('playerName')}">
                <div class="colors">${colors.map(c => `<button class="color ${c === myColor ? 'on' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}</div>
              </div>
            </div>
            <div class="sbox">
              <h3>${I('star')} ${T('mapSize')}</h3>
              ${tiles('ng-size', pref('mapSize', 'medium'), ['small', 'medium', 'large'].map(k => ({ v: k, html: `<canvas class="galaxy" width="112" height="56" data-n="${D.MAP_SIZES[k].systems}"></canvas><b>${T(k)}</b><small>${T('tmSystems', { n: D.MAP_SIZES[k].systems })}</small>` })), 'three')}
            </div>
            <div class="sbox">
              <h3>${I('diplomacy')} ${T('opponents')}</h3>
              <input type="hidden" id="ng-ai" value="${pref('aiCount', 3)}">
              <div class="rivals">${rivals.map((f, i) => `<button class="rival" data-n="${i + 1}" style="--c:${f.color}"><canvas class="face" width="50" height="58" data-species="${f.species}" data-color="${f.color}"></canvas><q>?</q><i>${i + 1}</i></button>`).join('')}</div>
              <p class="sub" id="ng-ai-desc"></p>
              <div class="traits-pick" ${UI.tip(T('tipTraitsMode'))}><small>${T('rivalPersona')}</small>${tiles('ng-traits', pref('traitsMode', 'classic'), [['classic', 'lock'], ['random', 'star']].map(([k, ic]) => ({ v: k, html: `<span>${I(ic)}<b>${T('traitsMode_' + k)}</b></span><small>${T('traitsModeSub_' + k)}</small>` })), 'two')}</div>
            </div>
            <div class="sbox">
              <h3>${I('shield')} ${T('difficulty')}</h3>
              ${tiles('ng-diff', pref('difficulty', 'normal'), DIFF.map(([k, c, n]) => ({ v: k, c, html: `<span class="pips">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span><b>${T(k)}</b>` })), 'four')}
              <p class="sub" id="ng-diff-desc"></p>
            </div>
            <div class="sbox wide">
              <h3 ${UI.tip(T('tipStrategy'))}>${I('rank')} ${T('ownStrategy')}</h3>
              ${tiles('ng-strat', stratNow, [''].concat(D.TRAITS.strategy).map(k => ({ v: k, html: `${I(STRAT_ICON[k])}<b>${k ? T('tr_' + k) : T('tmBalanced')}</b><small class="pro">${T('pro_' + (k || 'none'))}</small><small class="con">${T('con_' + (k || 'none'))}</small>` })), 'six strat')}
              <p class="sub" id="ng-strat-desc"></p>
            </div>
            <div class="sbox wide">
              <h3 ${UI.tip(T('tipGoal'))}>${I('goal')} ${T('gameGoal')}</h3>
              <div class="goal-row">
                ${tiles('ng-goal', pref('goal2', 'conquest'), ['conquest', 'standard', 'score'].map(k => ({ v: k, html: `${I(GOAL_ICON[k])}<b>${T('goal_' + k)}</b>` })), 'three compact')}
                <label class="switch" id="ng-supremacy-l"><input type="checkbox" id="ng-supremacy" ${pref('supremacy', false) ? 'checked' : ''}><i></i>${T('supremacy')}</label>
                <div class="limit" id="ng-limit-l"><small>${T('turnLimit')}</small>${tiles('ng-limit', pref('turnLimit3', 350), [150, 250, 350, 500].map(n => ({ v: n, html: `<b>${n}</b>` })), 'segs')}</div>
              </div>
              <p class="sub" id="ng-goal-desc"></p>
            </div>
          </div>
          <div class="mission-sum" id="ng-sum"></div>
          <div class="setup-foot">
            <label class="switch" ${UI.tip(T('tipHiddenPlanets'))}><input type="checkbox" id="ng-hidden" ${pref('hidden', false) ? 'checked' : ''}><i></i>${T('hiddenPlanets')}</label>
            <label class="switch"><input type="checkbox" id="ng-prolog" ${pref('withProlog', true) ? 'checked' : ''}><i></i>${T('tmProlog')}</label>
            <label class="switch"><input type="checkbox" id="ng-tutorial" ${pref('withTutorial', true) ? 'checked' : ''}><i></i>${T('tmTutorial')}</label>
            <button class="btn primary big launch" data-action="new-game">${I('next')} ${T('startGame')}</button>
          </div>
        </section>
      </div>`;
    const card = $('#title .title-card');
    const intro = ST.TitleScene.mount($('#title'));
    ST.TitleScene.tint(myColor);
    $('#title').classList.toggle('intro', intro);
    $('#title').classList.remove('enter'); void $('#title').offsetWidth; $('#title').classList.add('enter');
    // Beschreibungen zu den gewählten Kacheln
    const desc = {
      'ng-strat': v => { $('#ng-strat-desc').innerHTML = v ? `<b class="pos">${T('perk_' + v)}.</b> <b class="neg">${T('weak_' + v)}.</b> ${T('stratDesc_' + v)}` : T('stratDesc_none'); },
      'ng-diff': v => { $('#ng-diff-desc').textContent = T('diffDesc_' + v); },
      'ng-goal': v => {
        const unlimited = v === 'conquest';
        $('#ng-limit-l').style.display = unlimited ? 'none' : '';
        $('#ng-supremacy-l').style.display = unlimited ? '' : 'none';
        $('#ng-goal-desc').textContent = T(unlimited && $('#ng-supremacy').checked ? 'supremacyRules' : 'goalDesc_' + v);
      },
      'ng-traits': () => {},
      'ng-size': () => {}, 'ng-limit': () => {},
    };
    // Einsatzübersicht: alle Entscheidungen in einer Zeile, bevor es losgeht
    const sum = () => {
      const v = id => $('#' + id).value, c = (card.querySelector('.color.on') || {}).dataset;
      const goal = v('ng-goal'), strat = v('ng-strat');
      const chips = [
        `<span class="ms-name"><i style="background:${c ? c.color : myColor}"></i>${esc($('#ng-name').value.trim() || T('defaultPlayerName'))}</span>`,
        `<span>${I('star')}${T(v('ng-size'))}</span>`,
        `<span>${I('diplomacy')}${T('tmSumRivals', { n: v('ng-ai') })}</span>`,
        `<span>${I('shield')}${T(v('ng-diff'))}</span>`,
        `<span>${I(STRAT_ICON[strat])}${strat ? T('tr_' + strat) : T('tmBalanced')}</span>`,
        `<span>${I(GOAL_ICON[goal])}${T(goal === 'conquest' && $('#ng-supremacy').checked ? 'supremacy' : 'goal_' + goal)}${goal === 'conquest' ? '' : ' · ' + T('tmSumTurns', { n: v('ng-limit') })}</span>`,
      ];
      $('#ng-sum').innerHTML = chips.join('');
    };
    card.querySelectorAll('.tiles').forEach(g => {
      const id = g.dataset.for;
      g.querySelectorAll('.tile').forEach(b => b.onclick = () => {
        g.querySelectorAll('.tile').forEach(x => x.classList.toggle('on', x === b));
        $('#' + id).value = b.dataset.v; desc[id](b.dataset.v); sum(); ST.Audio.sfx('select');
      });
      desc[id]($('#' + id).value);
    });
    $('#ng-supremacy').onchange = () => { desc['ng-goal']($('#ng-goal').value); sum(); };
    $('#ng-name').addEventListener('input', sum);
    const setAi = n => {
      $('#ng-ai').value = n;
      card.querySelectorAll('.rival').forEach(r => r.classList.toggle('off', +r.dataset.n > n));
      $('#ng-ai-desc').textContent = n === 1 ? T('tmRivals1') : T('tmRivals', { n });
      sum();
    };
    card.querySelectorAll('.rival').forEach(r => r.onclick = () => { setAi(+r.dataset.n); ST.Audio.sfx('select'); });
    setAi(+$('#ng-ai').value || 3);
    card.querySelectorAll('.color').forEach(b => b.onclick = () => {
      card.querySelectorAll('.color').forEach(x => x.classList.toggle('on', x === b));
      $('#ng-face').dataset.color = b.dataset.color; card.querySelector('.species-box').style.setProperty('--c', b.dataset.color);
      ST.TitleScene.tint(b.dataset.color); sum();
      ST.Audio.sfx('select');
    });
    card.querySelectorAll('canvas.galaxy').forEach(c => drawGalaxyPreview(c, 0));
    UI.faces = [...card.querySelectorAll('canvas.face')];
  }
  function showTitleView(v) {
    const card = $('#title .title-card'); if (!card) return;
    card.dataset.view = v;
    card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
    if (v === 'setup') { const n = $('#ng-name'); if (n) n.focus({ preventScroll: true }); }
  }
  // Kleine Spiralgalaxie als Vorschau der Kartengröße; die gewählte dreht sich langsam
  function drawGalaxyPreview(c, ang) {
    const dpr = window.devicePixelRatio || 1, n = +c.dataset.n;
    if (!c._g) {
      const w = c.width, h = c.height;
      c.style.width = w + 'px'; c.style.height = h + 'px'; c.width = w * dpr; c.height = h * dpr;
      let s = n * 7919;
      const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const scale = 0.55 + n / 64 * 0.42, dust = [], stars = [];
      for (let i = 0; i < 260 * scale; i++) {
        const arm = i % 2, r = Math.pow(rnd(), 0.7), a = arm * Math.PI + r * 4.2 + (rnd() - 0.5) * 0.6;
        dust.push([a, r * scale, 0.15 + rnd() * 0.3]);
      }
      for (let i = 0; i < n; i++) {
        const arm = i % 2, r = 0.12 + Math.pow(rnd(), 0.8) * 0.88, a = arm * Math.PI + r * 4.2 + (rnd() - 0.5) * 0.5;
        stars.push([a, r * scale, ['#fff', '#cfe2ff', '#ffe3b0', '#ffb08a'][Math.floor(rnd() * 4)], 1.1 + rnd() * 0.6]);
      }
      c._g = { w, h, dust, stars };
    }
    const { w, h, dust, stars } = c._g;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.45);
    g.addColorStop(0, 'rgba(255,220,180,0.55)'); g.addColorStop(0.25, 'rgba(150,120,255,0.22)'); g.addColorStop(1, 'rgba(60,80,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w * 0.46, h * 0.46, 0, 0, Math.PI * 2); ctx.fill();
    for (const [a, r, al] of dust) {
      ctx.fillStyle = `rgba(200,210,255,${al})`;
      ctx.fillRect(w / 2 + Math.cos(a + ang) * r * w * 0.45, h / 2 + Math.sin(a + ang) * r * h * 0.42, 1, 1);
    }
    for (const [a, r, col, sz] of stars) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a + ang) * r * w * 0.45, h / 2 + Math.sin(a + ang) * r * h * 0.42, sz, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Pro Bild (nur auf dem Titel): die gewählte Galaxie dreht sich, etwa 30-mal pro Sekunde
  function spinGalaxies(now) {
    if (now - (M.galAt || 0) < 33) return; M.galAt = now;
    const c = document.querySelector('#title .tile.on canvas.galaxy');
    if (!c || !c.offsetParent) return;
    drawGalaxyPreview(c, -now / 1000 * 0.25);
  }

  function startGame(state) {
    UI.resetMapVisit();
    cancelDest();
    G.migrate(state);
    if (state.momentSeq == null) state.momentSeq = state.msgSeq || 0;
    M.state = state; UI.state = state;
    ST.StrategyMap.mount(true);
    Rn.R.focus = null; Rn.R.focusBack = null; const svc = document.getElementById('sv-chip'); if (svc) svc.remove();
    if (ST.Tutorial) ST.Tutorial.reset();
    document.body.classList.add('in-game');
    $('#title').innerHTML = '';
    UI.closeModal();
    Rn.resize();
    Rn.R.nebula = null; Rn.R.lanes = null;
    ST.Audio.setMood(situationMood(state));
    const home = state.planets[state.factions[0].home];
    const hs = home && home.owner === 0 ? state.systems[home.systemId] : (G.ownedSystems(state, 0)[0] || state.systems[0]);
    Rn.centerOn(hs.x, hs.y); Rn.R.cam.zoom = 1.1;
    Rn.R.sel = { type: 'system', id: hs.id };
    UI.view = home && home.owner === 0 ? { type: 'planet', id: home.id } : null;
    UI.refresh();
    paintShipIcons(document);
    if (state.over) UI.showGameOver();
    // Ein Spielstand mitten im Prolog: Prolog von vorn
    if (state.prolog && !state.prolog.done && ST.Prolog) M.prologRun = ST.Prolog.run(state);
  }

  async function newGameFromForm() {
    if (M.launching) return;
    const color = ($('#title .color.on') || {}).dataset ? $('#title .color.on').dataset.color : D.PLAYER_COLORS[0];
    const name = $('#ng-name').value.trim() || T('defaultPlayerName');
    ST.Save.setPref('playerName', name); ST.Save.setPref('strategy', $('#ng-strat').value); ST.Save.setPref('playerColor', color);
    for (const [k, id] of [['mapSize', 'ng-size'], ['aiCount', 'ng-ai'], ['difficulty', 'ng-diff'], ['goal2', 'ng-goal'], ['turnLimit3', 'ng-limit']]) ST.Save.setPref(k, $('#' + id).value);
    ST.Save.setPref('supremacy', $('#ng-supremacy').checked);
    ST.Save.setPref('hidden', $('#ng-hidden').checked);
    ST.Save.setPref('traitsMode', $('#ng-traits').value);
    const state = G.newGame({
      size: $('#ng-size').value, aiCount: +$('#ng-ai').value, difficulty: $('#ng-diff').value,
      turnLimit: +$('#ng-limit').value, playerName: name, playerColor: color, strategy: $('#ng-strat').value || null, goal: $('#ng-goal').value, supremacy: $('#ng-supremacy').checked, hidden: $('#ng-hidden').checked, randomTraits: $('#ng-traits').value === 'random',
    });
    const tut = $('#ng-tutorial').checked, pro = !!($('#ng-prolog') && $('#ng-prolog').checked);
    ST.Save.setPref('withTutorial', tut); ST.Save.setPref('withProlog', pro);
    state.tutorial = tut ? { active:true, step:0 } : {active:false,tipsOff:true,seen:{},q:[]};
    // Prolog: Nachtpatrouille im eigenen System, danach die Krönung (erzählt, wer der Spieler ist)
    if (pro && ST.Prolog) state.prolog = { done: false };
    M.launching = true;
    await ST.TitleScene.dive();
    M.launching = false;
    startGame(state);
    UI.autosave(state);
    if (M.prologRun) { await M.prologRun; M.prologRun = null; }
    if (ST.HomeUI) await ST.HomeUI.showIntro();
    if (tut) ST.Tutorial.start(state);
  }

  // ---------- Zug beenden ----------
  // Nur die offene Zielwahl verwerfen, niemals einen bereits erteilten Befehl.
  function confirmUnsent() {
    if ($('#turn-choice')) return;
    const box = document.createElement('div');
    box.id = 'turn-choice';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-labelledby', 'turn-question');
    box.innerHTML = `<p id="turn-question">${T(Rn.R.routeDraft ? 'turnRouteHint' : 'turnTargetHint')}</p>
      <button type="button" class="btn primary" id="turn-keep">${T('turnKeep')}</button>
      <button type="button" class="btn" id="turn-discard">${T('turnDiscard')}</button>`;
    $('#end-turn-box').appendChild(box);
    $('#turn-keep').onclick = () => { box.remove(); $('#btn-end-turn').focus(); };
    $('#turn-discard').onclick = () => { cancelDest(); endTurn(); };
    $('#turn-keep').focus({ preventScroll:true });
  }
  async function endTurn() {
    if (M.turnRunning || !M.state || M.state.over) return;
    if (Rn.R.destMode) { confirmUnsent(); return; }
    if (UI.returnToMessage()) return;
    UI.seqHold = false;
    // Noch wartende Meldungen der letzten Runde zuerst zeigen
    if (UI.seqRelease()) return;
    if (UI.urgentGate && (await UI.urgentGate()) !== 'go') return;
    M.turnRunning = true;
    UI.updateTurnButton();
    document.body.classList.add('turn-running');
    const s = M.state;
    const overlay = $('#turn-overlay');
    ST.Audio.sfx('endturn');
    // Nach laufender Nummer, nicht nach Position: Der Speicher hält nur die letzten 600 Meldungen, ab etwa Runde 60 verschob die Position alles
    const msgStart = s.msgSeq || 0;
    Rn.R.intel = [];
    UI.reportHit = new Set();
    // Was das Rundenende meldet, sammelt sich ab jetzt fürs Lagezentrum (links stehen nur Antworten auf eigene Klicks)
    UI.notes = [];
    try {
      await ST.Turn.endTurn(s, {
        resolveBattle: (b, side) => { overlay.classList.remove('show'); return ST.CombatUI.resolve(s, b, side); },
        onProgress: async ev => { if (ev.type === 'report') { overlay.classList.remove('show'); for (const h of ev.report.planetHits || []) UI.reportHit.add(h.planet); await ST.CombatUI.showReport(s, ev.report); paintShipIcons(document); } },
        onPhase: async fid => {
          const f = s.factions[fid];
          overlay.innerHTML = `<span class="dot" style="background:${f.color}"></span>${UI.esc(T('aiThinking', { name: f.name }))}`;
          overlay.classList.add('show');
          await sleep(fid === 0 ? 10 : 140);
        },
        // Beobachtungen in Sichtweite sofort auf der Karte zeigen
        afterFaction: async (f, seen) => {
          if (!seen || !seen.length) return;
          const t0 = Rn.R.time;
          seen.forEach((e, i) => Rn.R.intel.push(Object.assign({ t0: t0 + i * 0.15 }, e)));
          const threat = seen.some(e => e.threat || e.type === 'lost');
          overlay.innerHTML = `<span class="dot" style="background:${f.color}"></span>${UI.esc(T('intelOverlay', { name: f.name, n: seen.length }))}`;
          overlay.classList.add('show');
          if (threat) ST.Audio.sfx('alarm');
          await sleep(Math.min(1600, 650 + seen.length * 120));
        },
      });
    } catch (e) {
      console.error(e);
      UI.notes = null; UI.toast('Fehler: ' + e.message, 'bad');
      // Ein abgebrochener Zug darf den letzten vollständigen Spielstand nicht ersetzen.
      overlay.classList.remove('show');
      M.turnRunning = false;
      UI.updateTurnButton();
      document.body.classList.remove('turn-running');
      return;
    }
    overlay.classList.remove('show');
    ST.Audio.setMood(situationMood(s));
    // Bereits gemeldete Anflüge auch im automatischen Spielstand merken.
    if (!s.over) (UI.notes ||= []).unshift(...ST.Defense.alerts(s).map(r=>ST.Defense.note(s,r)));
    UI.autosave(s);
    M.presenting = true;
    M.turnRunning = false;
    UI.updateTurnButton();
    document.body.classList.remove('turn-running');
    if (UI.view && UI.view.type === 'fleet' && !s.fleets.find(f => f.id === UI.view.id)) UI.view = null;
    if (UI.view && UI.view.type === 'planet' && s.planets[UI.view.id].owner !== 0 && !G.isExplored(s, 0, s.planets[UI.view.id].systemId)) UI.view = null;
    UI.refresh(); paintShipIcons(document);
    M.turnAll = s.messages.filter(m => m.seq > msgStart);
    const myMsgs = M.turnAll.filter(m => m.fid === 0);
    const modals0 = UI.modalCount || 0;
    // Ab hier sammeln sich die kurzen Meldungen für den Lagebericht am Ende der Folge
    UI.notes = UI.notes || []; UI.momentShown = new Set();
    try { await afterTurn(s, myMsgs, modals0); }
    finally {
      UI.notes = null;
      M.presenting = false;
      if (M.state===s) ST.Tutorial?.update();
    }
  }
  async function afterTurn(s, myMsgs, modals0) {
    turnSounds(myMsgs);
    UI.showNews(s, myMsgs);
    for (const m of myMsgs) if (m.key==='msgSurveyDone' || m.key==='msgSurveyLost')
      UI.toast(UI.messageText(s,m),m.key==='msgSurveyDone'?'good':'warn','sensors');
    for (const m of myMsgs) if ((m.key === 'msgBuilt' || m.key === 'msgShipBuilt') && m.planetId != null) {
      (ST.PlanetView.pending[m.planetId] = ST.PlanetView.pending[m.planetId] || []).push(m.key === 'msgBuilt' ? { kind: 'building', b: m.params.building } : { kind: 'ship', b: m.params.ship });
    }
    // Planetenprojekte: Animation in der Planetenansicht, Lichtsignal auf der Karte und kurze Meldung
    const PROJ = { msgProjectDone: m => m.params.project, msgExtended: () => 'extend', msgProbe: () => 'probe', msgProbeFound: () => 'probe', msgAnchored: () => 'anchor', msgHiddenFound: () => 'hidden' };
    for (const m of myMsgs) if (PROJ[m.key] && m.planetId != null) {
      const b = PROJ[m.key](m), pl = s.planets[m.planetId], sy = s.systems[pl.systemId];
      (ST.PlanetView.pending[m.planetId] = ST.PlanetView.pending[m.planetId] || []).push({ kind: 'project', b });
      Rn.R.effects.push({ x: sy.x, y: sy.y, t: 0, life: 3, col: '255,214,120', big: true });
      if (m.key !== 'msgHiddenFound' || pl.owner === 0) UI.toast(UI.messageText(s, m), 'gold', m.key === 'msgHiddenFound' ? 'sensors' : 'planetary');
    }
    // Neu erfasste Systeme: kurzes Aufleuchten auf der Karte und eine Textmeldung mit der Quelle
    for (const m of myMsgs) if (m.key === 'msgCharted' || m.key === 'msgChartedOne' || m.key === 'msgProbeFound') {
      for (const id of m.charted || []) { const sy = s.systems[id]; if (sy) Rn.R.effects.push({ x: sy.x, y: sy.y, t: 0, life: 2.2, col: '120,210,255' }); }
    }
    { const ch = myMsgs.filter(m => m.key === 'msgCharted' || m.key === 'msgChartedOne').slice(0, 2); for (const m of ch) UI.toast(UI.messageText(s, m), 'good', 'sensors'); }
    // Schäden: Reparatur abgeschlossen (Funken in der Planetenansicht, kurze Meldung)
    // Pfad „Nächster Schritt“: geschaffte Ziele als kurze Meldung mit Belohnung
    // Pfadziel erreicht: keine Kurzmeldung, die Pfad-Box unten links springt zum nächsten Ziel und leuchtet auf
    if (myMsgs.some(m => m.key === 'msgPathDone')) ST.Audio.sfx('select');
    for (const m of myMsgs) if (m.key === 'msgRepaired' && m.planetId != null && s.planets[m.planetId].owner === 0) {
      (ST.PlanetView.pending[m.planetId] = ST.PlanetView.pending[m.planetId] || []).push(...(m.repaired || []).map(b => ({ kind: 'repair', b })));
      UI.toast(UI.messageText(s, m), 'good', 'repair');
    }
    // Diplomatie: Beistand, Waffenhilfe und Pakte als Zeile im Lagezentrum, Knopf öffnet die Diplomatie
    const DIP = { msgAllyJoined: 'good', msgAidJoined: 'good', msgAllyRefused: 'bad', msgAllyBroke: '', msgPactFormed: '', msgPactJoined: '', msgPactJoinedVs: 'bad', msgPactEnd: '', msgPactEndVs: 'good' };
    for (const m of myMsgs) if (DIP[m.key] != null) UI.toast(UI.messageText(s, m), DIP[m.key], m.key.startsWith('msgPact') ? 'sword' : 'diplomacy', UI.replayAct(() => UI.openDiplomacy('peoples'), 'diplomacy'));
    for (const m of myMsgs) if (m.key === 'msgWonderBuilt') (ST.PlanetView.pending[m.planetId] = ST.PlanetView.pending[m.planetId] || []).push({ kind: 'wonder', b: 'wonder' });
    if (s.over) { UI.notes = null; await processEvents(); UI.showGameOver(); return; }
    // Verluste zuerst: Bühnenbilder (Verlust, Überfall, Schaden vor allem anderen), dann Ehrungen
    await showMoments(s);
    await processEvents();
    // Forschungserfolge feiern, mit dem, was jetzt möglich ist
    // Ruhigere Runden: höchstens ein Routinefenster (Forschungsstufe oder Durchbruch) je Runde, der Rest kommt in den Lagebericht
    // Erfolge der Forschung: Zeile im Lagezentrum (oder Kurzmeldung) mit Knopf, der das Fenster mit allem Neuen öffnet
    UI.shownInv = new Set();
    for (const m of myMsgs) if (m.key === 'msgResearchDone') UI.toast(UI.messageText(s, m), 'gold', 'research', UI.replayAct(() => UI.showUnlock(m.params.branch, m.params.level), 'research'));
    for (const m of myMsgs) if (m.key === 'msgInvented') UI.toast(UI.messageText(s, m), 'gold', 'flask', UI.replayAct(() => UI.showInventions([[m.params.kind, m.params.item, m.patent, m.holder]]), 'flask'));
    // Laborbericht: Zwischenergebnisse und Lizenzen als kurze Meldung; nur ein verlorener Wettlauf um ein Patent bekommt ein Fenster
    for (const m of myMsgs) if (m.key === 'msgInterim' || m.key === 'msgLicense') {
      const fx = m.key === 'msgInterim' && m.interim && m.interim.fx && m.interim.fx.length ? ' ' + m.interim.fx.map(([k, n]) => `+${n} ${T(k)}`).join(', ') + '.' : '';
      UI.toast(UI.messageText(s, m) + fx, 'good', m.key === 'msgLicense' ? 'credits' : 'flask');
    }
    for (const m of myMsgs.filter(m => m.key === 'msgPatentLost').slice(-6)) UI.toast(UI.messageText(s, m), '', 'flask');
    // Hinweis: Durchbruch in der nächsten Runde (einmal je Erfindung, nicht doppelt zur Stufenkarte)
    UI.nearShown = UI.nearShown || new Set();
    const near = G.labList(s.factions[0]).filter(x => x.eta <= 1 && !UI.nearShown.has(x.key));
    near.forEach(x => UI.nearShown.add(x.key));
    const nearNew = near.filter(x => !(UI.labAnnounced && UI.labAnnounced.has(x.key)));
    if (nearNew.length) UI.toast(T('invNear', { list: nearNew.map(x => UI.unlockName(x)).join(', ') }), 'gold', 'flask');
    UI.labAnnounced = new Set();
    for (const m of myMsgs) if (m.key === 'msgWonderBuilt') UI.toast(UI.messageText(s, m), 'gold', 'wonder', UI.replayAct(() => UI.showWonder(m.planetId), 'wonder'));
    for (const m of myMsgs) if (m.ruin && m.planetId != null && (m.key === 'msgDig3' || m.key === 'msgSealGuardWin')) await UI.showLore(m.planetId, 3);
    // Heimatwelt-Epoche: Kammer unter der Hauptstadt, neue Menüpunkte und Bauwerke
    if (ST.HomeUI) {
      for (const m of myMsgs) if (m.chamber) await ST.HomeUI.showChamber(m.chamber);
      await ST.HomeUI.taskToasts(s, myMsgs);
      await ST.HomeUI.showCouncil();
      await ST.HomeUI.showRaidWarn(s, myMsgs);
      await ST.HomeUI.showFirsts(s);
      await ST.HomeUI.showWindow();
      await ST.HomeUI.showIntros(s, myMsgs);
    }
    // Die Chronik beginnt frühestens eine Runde nach dem Fenster ins All, damit nicht alles auf einmal kommt,
    // und nie in derselben Runde wie die Botschaft des Rates oder nach schon drei Fenstern; vor Runde 5 auch nicht
    const f0 = s.factions[0], winFresh = f0.window != null && s.turn <= f0.window + 1;
    if (!winFresh && f0.councilIntro !== s.turn && s.turn >= 5 && (UI.modalCount || 0) - modals0 < 3) { await UI.showActTrailer(); await UI.showBriefing(); }
    const tv0 = UI.modalCount || 0;
    await UI.maybeBroadcast(s, myMsgs);
    const tvShown = (UI.modalCount || 0) > tv0;
    await showStory(s, myMsgs);
    if (s.pendingEvent) await UI.showEvent();
    await showArrivals(s);
    // Lagebericht: alle gesammelten Meldungen der Runde an einem Ort
    const notes = UI.notes || []; UI.notes = null;
    notes.unshift(...UI.finalPhaseNotes(s, myMsgs));
    // Sternenkurier: die Zeitung erscheint bei großen Ereignissen oder alle paar Runden (nicht direkt nach der Nachrichtensendung)
    if (ST.Paper) { ST.Paper.collect(s, myMsgs, M.turnAll); if (ST.Paper.due(s, tvShown)) await ST.Paper.show(s, UI.reportPlan(s, notes, myMsgs).show); }
    await UI.turnReport(s, notes, myMsgs);
    if (s===M.state && !s.over) for (const m of myMsgs) {
      if (m.key!=='msgTaskDone' || m.params.by===0 || m.params.late) continue;
      UI.toast(T('taskOutpaced',{task:T('tsk_'+m.params.task)}),'','ruin',UI.replayAct(() => {
        UI.openBook('story'); ST.Tutorial.flash('.task-archive');
      },'ruin'));
    }
    const props = s.proposals.filter(p => p.to === 0);
    if (props.length || UI.wantDiplo) { await UI.seqGate(); UI.wantDiplo = false; UI.openDiplomacy('peoples'); }
    // Das Logbuch öffnet sich nur, wenn so eingestellt; sonst zeigt der Knopf oben die Zahl (der Lagebericht hat einen Knopf dorthin)
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Chronik der Ithraner: Missionen, neue Kapitel und die Wahl in der Reihenfolge, in der sie geschahen
  async function showStory(s, msgs) {
    if (!s.story) return;
    for (const m of msgs) {
      if (m.key === 'msgSplinter' && m.params.by === 0) await UI.showSplinter(m);
      else if (m.key === 'msgInterlude') await UI.showInterlude(m.interlude);
      else if (m.key === 'msgTaskDone' && m.params.by === 0) await UI.showTask(m);
      else if (m.key === 'msgRumorDone' && m.params.by === 0) await UI.showRumorDone(m);
      else if ((m.key === 'msgMissionDone' || m.key === 'msgGuardianFail') && m.params.by === 0) await UI.showMission(m);
      else if (m.key === 'msgGuardianHere') await UI.showGuardianAsk(m);
      else if (m.key === 'msgSealGuard') await UI.showSealGuard(m);
      else if (m.key === 'msgChapter' && m.params.by === 0) await UI.showChapter(m.chapter);
      else if (m.key === 'msgChoice' && m.params.by !== 0) await UI.showChoiceResult();
      else if ((m.key === 'msgFragment' || m.key === 'msgFragmentSite') && m.waiting) UI.toast(UI.messageText(s, m), 'good', 'ruin');
    }
    // Schriftliches kommt als Post ins Kommunikationszentrum; Wichtiges öffnet sich gleich
    const mail = UI.mailFromMsgs(s, msgs), imp = mail.filter(x => x.prio > 1);
    // Erster Brief: erst die Post vorstellen (das Kärtchen schlägt den Brief auf)
    if (mail.length && ST.HomeUI && await ST.HomeUI.introMenu(s, 'comm')) { /* vorgestellt */ }
    else if (imp.length) await UI.mailBanner(imp);
    else if (mail.length) UI.toast(ST.T('mlToast', { n: mail.length }), 'good', 'mail');
    if (s.story.pendingChoice === 0) await UI.showChoice();
  }
  // Ankünfte: Leuchtring auf der Karte, dazu Fenster (abschaltbar) oder kurze Meldung
  async function showArrivals(s) {
    let list = (s.lastArrivals || []).filter(a => s.systems[a.sysId]); s.lastArrivals = [];
    if (!list.length) return;
    for (const a of list) { const sy = s.systems[a.sysId]; Rn.R.effects.push({ x: sy.x, y: sy.y, t: 0, life: 2.4, col: '120,210,255', big: true }); }
    ST.Audio.sfx('select');
    // Erstbesuche eines Systems als Entdeckung feiern (immer, auch wenn das Ankunftsfenster abgeschaltet ist)
    const firstSys = [...new Set(list.filter(a => a.first).map(a => a.sysId))];
    // Ein eigenes Fenster nur für die ersten Entdeckungen und für Systeme mit Spuren der Ithraner; sonst Zeile mit Knopf
    for (const sid of firstSys) {
      const here = list.filter(a => a.sysId === sid), special = UI.discoverySpecial(s, sid);
      s.discN = (s.discN || 0) + 1;
      if (special) await UI.showDiscovery(sid, here);
      else UI.toast(T('trDiscovered', { sys: s.systems[sid].name, fleet: here[0].name || T('fleet') }), 'gold', 'star', UI.replayAct(() => UI.showDiscovery(sid, here), 'star'));
    }
    list = list.filter(a => !firstSys.includes(a.sysId));
    if (!list.length) return;
    // Weitere Ankünfte sind Routine: je System eine Zeile im Lagebericht mit Knopf zur Karte
    for (const sid of [...new Set(list.map(a => a.sysId))]) {
      const here = list.filter(a => a.sysId === sid);
      UI.toast(here.length === 1 ? T('trArrived', { fleet: here[0].name || T('fleet'), sys: s.systems[sid].name }) : T('trArrivedMany', { n: here.length, sys: s.systems[sid].name }), 'good', 'fleet', { action: 'moment-system', id: sid, icon: 'star' });
    }
  }

  // Musikstimmung aus der Lage: Bedrohung > Aufschwung > Ruhe
  function situationMood(s) {
    const mine = G.ownedSystems(s, 0);
    const r = G.sensorRange(s, 0);
    const threat = s.fleets.some(fl => fl.owner !== 0 && G.hostile(s, 0, fl.owner) && G.fleetArmed(fl) && G.isVisible(s, 0, fl)
      && mine.some(sys => G.dist(sys, fl) < r * 0.9));
    const lost = s.messages.some(m => m.fid === 0 && m.turn === s.turn - 1 && (m.key === 'msgPlanetLost' || m.key === 'msgWarDeclared' || m.key === 'msgIntelThreat'));
    if (threat || lost) return 'tension';
    const recent = s.history.length > 4 ? s.history[s.history.length - 1].f[0].planets - s.history[s.history.length - 5].f[0].planets : 0;
    const atWar = s.factions.some(f => f.id && f.alive && s.diplo[0][f.id] === 'war' && s.factions[0].contacts.includes(f.id));
    if (recent > 0 && !atWar) return 'bright';
    return 'calm';
  }

  // Soundhinweise für wichtige Ereignisse der letzten Runde
  function turnSounds(msgs) {
    const keys = new Set(msgs.map(m => m.key));
    // Erkennungsmelodien nur für Wichtiges, höchstens eine pro Runde
    if (keys.has('msgPlanetLost') || keys.has('msgWarDeclared') || keys.has('msgIntelThreat')) setTimeout(() => ST.Audio.jingle('threat') || ST.Audio.sfx('alarm'), 500);
    else if (keys.has('msgResearchDone')) setTimeout(() => ST.Audio.jingle('research') || ST.Audio.sfx('research'), 500);
    else if (keys.has('msgBombarded')) setTimeout(() => ST.Audio.sfx('alarm'), 500);
    else if (keys.has('msgBuilt') || keys.has('msgShipBuilt')) setTimeout(() => ST.Audio.sfx('build'), 500);
  }

  // Ränge und Meilensteine: nach Aktionen prüfen und anzeigen
  async function processEvents(checkNow) {
    const s = M.state; if (!s) return;
    if (checkNow) s.pendingEvents = (s.pendingEvents || []).concat(ST.Progress.check(s));
    const evs = s.pendingEvents || []; s.pendingEvents = [];
    if (!evs.length) return;
    // Ordensverleihung: Rangaufstieg und alle neuen Meilensteine zusammen in einem Fenster
    const ms = evs.filter(e => e.type === 'milestone').map(e => e.m), ranks = evs.filter(e => e.type === 'rank').map(e => e.rank);
    UI.refresh(); paintShipIcons(document);
    // Ehrungen sind Erfolge: Zeile mit Knopf zur Ordensverleihung statt eigenem Fenster
    if (ranks.length) { const r = Math.max(...ranks); UI.toast(T('trRank', { rank: T('rank_' + r) }), 'gold', 'rank', UI.replayAct(() => UI.showHonors(r, ms), 'rank')); }
    else if (ms.length) UI.toast(ms.length === 1 ? T('trMilestone', { name: T('ms_' + ms[0].id), rw: UI.rewardWords(ms[0].reward) }) : T('trMilestones', { list: ms.map(m => T('ms_' + m.id) + ' (' + UI.rewardWords(m.reward) + ')').join(', ') }), 'gold', 'goal', UI.replayAct(() => UI.showHonors(null, ms), 'goal'));
    for (const e of evs.filter(e => e.type === 'patmedal')) UI.toast(T('trPatMedal'), 'gold', 'patent', UI.replayAct(() => UI.showPatentMedal(e.tier), 'patent'));
  }
  // Besondere Momente aus den neuen Nachrichten: Erstkontakt, Krieg, Verlust, Untergang eines Volkes, Terraforming
  async function showMoments(s, standalone) {
    if (!s || s.over) return;
    const since = s.momentSeq == null ? (s.msgSeq || 0) : s.momentSeq;
    const msgs = s.messages.filter(m => m.fid === 0 && m.seq > since);
    s.momentSeq = s.msgSeq || 0;
    const list = [], seen = new Set();
    const add = (key, m) => { if (!seen.has(key)) { seen.add(key); list.push(m); } };
    for (const m of msgs) if (m.key === 'msgContact' && m.other != null && s.factions[m.other].alive) add('c' + m.other, { kind: 'contact', other: m.other });
    for (const m of msgs) if (m.key === 'msgWarDeclared' && m.other != null && s.diplo[0][m.other] === 'war' && m.why !== 'pact') add('w' + m.other, { kind: 'war', other: m.other, why: m.why, ref: m.ref });
    // Pakt gegen uns: ein Bild mit allen Mitgliedern
    for (const m of msgs) if (m.key === 'msgPactVs' && (s.pacts || []).some(k => k.id === m.pact)) add('p' + m.pact, { kind: 'pact', pact: m.pact });
    const lost = msgs.filter(m => (m.key === 'msgPlanetLost' || m.key === 'msgPlanetDefected') && m.planetId != null && s.planets[m.planetId].owner !== 0);
    if (lost.length) add('lost', { kind: 'lost', planetId: lost[0].planetId, other: s.planets[lost[0].planetId].owner, defected: lost[0].key === 'msgPlanetDefected', more: [...new Set(lost.slice(1).map(m => m.planetId))].filter(id => id !== lost[0].planetId) });
    for (const m of msgs) if (m.key === 'msgBombarded' && m.planetId != null && s.planets[m.planetId].owner === 0) add('b' + m.planetId, { kind: 'bombarded', planetId: m.planetId, other: m.other, lost: m.lost, hit: m.hit, dmg: m.dmg });
    // Piratenüberfall verloren: Plünderung und Schäden in einem Bild
    for (const m of msgs) if (m.key === 'msgRaidLost' && m.planetId != null && s.planets[m.planetId].owner === 0 && !(UI.reportHit && UI.reportHit.has(s.planets[m.planetId].name))) {
      const d = msgs.find(x => (x.key === 'msgDamaged' || x.key === 'msgDamagedPop') && x.planetId === m.planetId);
      add('d' + m.planetId, { kind: 'damaged', planetId: m.planetId, other: d ? d.other : null, dmg: d ? d.dmg : null, lost: d ? d.lost : 0, raid: m.params });
    }
    for (const m of msgs) if ((m.key === 'msgDamaged' || m.key === 'msgDamagedPop') && m.planetId != null && s.planets[m.planetId].owner === 0 && !msgs.some(x => (x.key === 'msgBombarded' || x.key === 'msgRaidLost') && x.planetId === m.planetId) && !(UI.reportHit && UI.reportHit.has(s.planets[m.planetId].name))) add('d' + m.planetId, { kind: 'damaged', planetId: m.planetId, other: m.other, dmg: m.dmg, lost: m.lost });
    // Bodenkampf: gewonnene Eroberung am Rundenende, feindliche Landung auf unserer Welt
    for (const m of msgs) if (m.key === 'msgInvadeWin' && m.planetId != null && s.planets[m.planetId].owner === 0) add('cq' + m.planetId, { kind: 'conquest', planetId: m.planetId, other: m.other, att: m.att, def: m.def, lost: m.lost, rounds: m.params && m.params.n });
    for (const m of msgs) if (m.key === 'msgGroundLanded' && m.planetId != null && s.planets[m.planetId].owner === 0 && s.planets[m.planetId].ground) add('gl' + m.planetId, { kind: 'landing', foe: true, planetId: m.planetId, other: m.other });
    for (const m of msgs) if (m.key === 'msgInvadeRepelled' && m.planetId != null && s.planets[m.planetId].owner === 0) add('r' + m.planetId, { kind: 'repelled', planetId: m.planetId, other: m.other, att: m.att, def: m.def, dmg: m.dmg });
    for (const m of msgs) if (m.key === 'msgEliminated' && m.other != null && s.factions[0].contacts.includes(m.other)) { const x = { kind: 'eliminated', other: m.other }; UI.toast(UI.messageText(s, m), '', 'sword', UI.replayAct(() => UI.showMoment(x), 'sword')); }
    // Planet ausgebaut: Städte wachsen, höhere Gebäudestufen frei
    for (const m of msgs) if (m.key === 'msgTierUp' && m.planetId != null && s.planets[m.planetId].owner === 0) add('t' + m.planetId, { kind: 'tierup', planetId: m.planetId, level: m.tierUp });
    // Werft ausgebaut (Stufe 2 oder 3): neue Halle, neue Schiffsklassen
    for (const m of msgs) if (m.key === 'msgBuilt' && m.params && m.params.building === 'shipyard' && m.params.level >= 2 && m.planetId != null && s.planets[m.planetId].owner === 0) add('y' + m.planetId, { kind: 'yardup', planetId: m.planetId, level: Math.min(3, m.params.level) });
    // Schwerpunkt eine Stufe höher: Säulen-Szene auf der Heimatwelt (bzw. größten Welt)
    for (const m of msgs) if (m.key === 'msgFocusUp' && m.focus) { const home = s.planets.filter(p => p.owner === 0).sort((a, b) => (b.home ? 1 : 0) - (a.home ? 1 : 0) || b.pop - a.pop)[0]; add('fo' + m.focus, { kind: 'focusup', focus: m.focus, step: m.step, planetId: home ? home.id : null }); }
    for (const m of msgs) if (m.key === 'msgTerraformed' && m.planetId != null && s.planets[m.planetId].owner === 0) add('t' + m.planetId, { kind: 'terraform', planetId: m.planetId, from: m.params.from });
    // Nicht mehr als drei Bühnenbilder auf einmal, Verluste und Schäden immer zuerst; der Rest steht im Lagebericht und Logbuch
    // Erfolge (Stadtausbau, Werfthalle, Schwerpunkt, Terraforming) bekommen kein eigenes Fenster mehr: Zeile mit Knopf, Bild in der Zeitung
    const SHOW = { tierup: 'msgTierUp', yardup: 'msgBuilt', focusup: 'msgFocusUp', terraform: 'msgTerraformed' };
    for (const x of list.filter(x => SHOW[x.kind])) {
      const src = msgs.find(mm => mm.key === SHOW[x.kind] && (x.kind === 'focusup' ? mm.focus === x.focus : mm.planetId === x.planetId));
      UI.toast(src ? UI.messageText(s, src) : T('m_' + x.kind), 'gold', x.kind === 'yardup' ? 'shipyard' : x.kind === 'focusup' ? 'focus' : 'planets', UI.replayAct(() => UI.showMoment(x)));
    }
    for (let i = list.length - 1; i >= 0; i--) if (SHOW[list[i].kind]) list.splice(i, 1);
    const PRIO = { lost: 0, damaged: 1, bombarded: 1, landing: 1, conquest: 2, repelled: 2, threat: 3, pact: 4, war: 4, contact: 5, eliminated: 6 };
    list.sort((a, b) => (PRIO[a.kind] ?? 9) - (PRIO[b.kind] ?? 9));
    for (const m of list.slice(0, 3)) { await UI.showMoment(m); if (UI.momentShown && m.planetId != null) { UI.momentShown.add(m.planetId); for (const id of m.more || []) UI.momentShown.add(id); } }
    // Beförderung: alle beförderten Flotten der Runde in einem Fenster (zählt nicht zu den drei), beim ersten Mal erklärt Kade
    const promos = msgs.filter(m => m.key === 'msgFleetPromoted' && m.fleetId != null && s.fleets.some(f => f.id === m.fleetId && f.owner === 0));
    if (promos.length) {
      const fleets = []; for (const m of promos) { const e = fleets.find(x => x.id === m.fleetId); if (e) e.stars = Math.max(e.stars, m.stars || 1); else fleets.push({ id: m.fleetId, stars: m.stars || 1 }); }
      fleets.sort((a, b) => b.stars - a.stars);
      const first = !s.promoSeen; s.promoSeen = true;
      await UI.showMoment({ kind: 'promo', fleets, first });
      if (first) await UI.showPromoIntro(fleets[0].id);
    }
    // Stapellauf: alle in dieser Runde fertigen Schiffe in einem Fenster (zählt nicht zu den drei)
    const lift = msgs.find(m => m.key === 'msgLiftoff');
    if (lift && ST.HomeUI) await ST.HomeUI.showLiftoff(lift.planetId);
    const built0 = msgs.filter(m => m.key === 'msgShipBuilt' && m.planetId != null && m.params && D.SHIPS[m.params.ship] && !(lift && m.params.ship === 'colony'));
    // Stapellauf als Szene nur für die erste Klasse ihrer Art, alle weiteren Schiffe als kurze Meldung
    s.launchSeen = s.launchSeen || [];
    // Stapellauf: Kurzmeldung je Schiff, die erste Schiffsklasse ihrer Art mit Knopf zur Szene im Dock (das Bild kommt in die Zeitung)
    for (const m of built0) {
      const first = !s.launchSeen.includes(m.params.ship);
      UI.toast(UI.messageText(s, m), first ? 'gold' : 'good', 'shipyard', first ? UI.replayAct(() => UI.showMoment({ kind: 'launch', ships: { [m.params.ship]: 1 }, planets: [m.planetId], planetId: m.planetId }), 'shipyard') : null);
      if (first) s.launchSeen.push(m.params.ship);
    }
    if (standalone && UI.wantDiplo) { UI.wantDiplo = false; UI.openDiplomacy('peoples'); }
  }

  // ---------- Schiffssymbole in HTML zeichnen ----------
  function paintShipIcons(root) {
    root.querySelectorAll('canvas.ship-ico').forEach(c => {
      const dpr = window.devicePixelRatio || 1;
      if (!c.dataset.w) { c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; }
      c.width = c.dataset.w * dpr; c.height = c.dataset.h * dpr;
      const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
      const cls = c.dataset.ship;
      const color = c.dataset.color || (M.state ? M.state.factions[0].color : '#4da3ff');
      const w = +c.dataset.w, h = +c.dataset.h;
      const sz = Math.min(w * 0.46, h * 0.95) * (0.62 + 0.38 * Math.min(1, D.SHIPS[cls].size / 5));
      Rn.drawShipIcon(ctx, w / 2, h / 2, sz, color, 0, cls, { thrust: 0.6 });
    });
  }

  function setLang(v) {
    const s = M.state;
    ST.i18n.lang = v; ST.Save.setPref('lang', v);
    document.documentElement.lang = v;
    applyStaticTexts();
    if (s) { ST.StrategyMap.mount(false); UI.refresh(); paintShipIcons(document); UI.openMenu(); } else showTitle();
  }

  // ---------- Aktionen (Klicks auf data-action) ----------
  function colonyFounded(s, id) {
    ST.Audio.jingle('colony') || ST.Audio.sfx('colonize'); UI.view = { type: 'planet', id };
    const sy = s.systems[s.planets[id].systemId]; for (let i = 0; i < 3; i++) Rn.R.effects.push({ x: sy.x, y: sy.y, t: -i * 0.35, life: 2.4, col: '95,211,138', big: true });
    UI.refresh(); paintShipIcons($('#side'));
    UI.showColony(id).then(() => processEvents(true));
  }
  function handleAction(el, ev) {
    const a = el.dataset.action, s = M.state;
    const id = el.dataset.id != null ? +el.dataset.id : null;
    switch (a) {
      case 'replay': {
        // Aus dem Lagezentrum: das gezeigte Fenster legt sich darüber, danach geht es zurück ins Lagezentrum
        const f = UI.replay.get(id); if (!f) return;
        const inReport = !!el.closest('.vb-modal');
        let keep = null, html = null;
        if (inReport) { el.classList.add('seen'); keep = UI.modalCleanup; UI.modalCleanup = null; html = $('#modal-root .modal').innerHTML; }
        else if (el.closest('#modal-root')) UI.closeModal();
        const acting = UI.acting; UI.acting = true; let p; try { p = f(); } finally { UI.acting = acting; }
        if (inReport) Promise.resolve(p).then(() => setTimeout(() => {
          if ($('#modal-root').classList.contains('open')) { keep && keep(); return; }
          UI.openModal(html, 'vb-modal'); UI.modalCleanup = keep;
        }, 0));
        return;
      }
      case 'msg-older': UI.toggleToastHist(false); UI.openMessages(); return;
      case 'req-go': ST.Requirements.go(s, el); return;
      case 'map-order': ST.StrategyMap.openOrder(s,id,el.dataset.mode); return;
      case 'sit-open': ST.Situation.open(s); return;
      case 'sit-go': ST.Situation.go(s, el.dataset.kind, id); return;
      case 'df-open': {
        if (M.turnRunning) return;
        UI.toggleToastHist(false);
        if (el.closest('#modal-root')) UI.peekModal();
        if (Rn.R.destMode) cancelDest();
        ST.Defense.open(s,id); return;
      }
      case 'msg-open': {
        // Die Meldungen bleiben offen: Details legen sich darüber, danach geht es zurück
        const m = s.messages.find(x => x.seq === id); if (!m) return;
        if (m.key==='msgIntelThreat' && m.sysId!=null) {
          UI.toggleToastHist(false);
          if (el.closest('#modal-root')) UI.peekModal();
          if (Rn.R.destMode) cancelDest();
          ST.Defense.open(s,m.sysId); return;
        }
        const inList = !!el.closest('#modal-root');
        el.classList.add('seen');
        const f = UI.msgDetail(s, m);
        if (f) {
          const acting = UI.acting; UI.acting = true; let p; try { p = f(); } finally { UI.acting = acting; }
          if (inList) Promise.resolve(p).then(() => setTimeout(() => { if (!$('#modal-root').classList.contains('open')) UI.openMessages(); }, 0));
          return;
        }
        const b = document.createElement('button');
        if (m.planetId != null) { b.dataset.action = 'select-planet'; b.dataset.id = m.planetId; } else if (m.sysId != null) { b.dataset.action = 'goto-sys'; b.dataset.id = m.sysId; } else return;
        if (inList) UI.peekModal();
        else if (!$('#modal-root.peek')) UI.closeModal();
        handleAction(b); return;
      }
      case 'toast-close': UI.dismissToast(el.closest('.toast')); return;
      case 'toast-hist': UI.toggleToastHist(); return;
      case 'close-modal': if (el.classList.contains('modal-backdrop') && $('#modal-root .modal.locked')) return; UI.closeTop(); return;
      case 'new-game': newGameFromForm(); return;
      case 'continue': { let st = null; try { st = ST.Save.loadAutosave(); } catch (e) { UI.toast(T('importFailed'), 'bad'); } if (st && !M.launching) { M.launching = true; ST.TitleScene.dive().then(() => { M.launching = false; startGame(st); }); } return; }
      case 'title-load': openTitleLoad(); return;
      case 'title-new': showTitleView('setup'); return;
      case 'title-back': showTitleView('menu'); return;
      case 'about': UI.openAbout(); return;
      case 'lang-set': if (el.dataset.v !== ST.i18n.lang) setLang(el.dataset.v); return;
      case 'quit': UI.closeModal(); showTitle(); return;
      case 'quit-now': UI.closeModal(); showTitle(); return;
      case 'open-research': UI.openResearch(); return;
      case 'ship-register': UI.openShipRegister(el.dataset.c || null, el.dataset.id != null ? +el.dataset.id : null); return;
      case 'reg-filter': UI.regFilter = el.dataset.f; { const c = UI.regCtx || {}; UI.openShipRegister(c.cur, c.plId); } return;
      case 'reg-sort': { const k = el.dataset.k || null, o = UI.regSort || {}; UI.regSort = !k ? null : { k, dir: o.k === k ? -o.dir : (['name', 'yard', 'upkeep', 'ind'].includes(k) ? 1 : -1) }; const c = UI.regCtx || {}; UI.openShipRegister(c.cur, c.plId); } return;
      case 'guide-open': ST.HomeUI.openMenu(el.dataset.id, el); return;
      case 'guide-build': {
        const pl=s.planets[id], b=el.dataset.b;
        if (!pl || pl.owner!==0) return;
        UI.peekModal();
        const sy=s.systems[pl.systemId];
        Rn.centerOn(sy.x,sy.y); Rn.R.sel={type:'system',id:sy.id};
        UI.view={type:'planet',id,guideBuilding:b}; UI.planetTab='build'; UI.refresh();
        if (b && D.BUILDINGS[b]) ST.Tutorial.flash('#side .b-row:has(.b-name[data-b="'+b+'"])');
        return;
      }
      case 'goto-planet': UI.peekModal(); { const pl = s.planets[id]; const sy = s.systems[pl.systemId]; Rn.centerOn(sy.x, sy.y); Rn.R.sel = { type: 'system', id: sy.id }; UI.view = { type: 'planet', id }; UI.planetTab = 'overview'; UI.refresh(); } return;
      case 'peek-back': UI.unpeekModal(); ST.Audio.sfx('click'); return;
      case 'unlock-go': {
        const pl = s.planets[id]; UI.peekModal();
        const sys = s.systems[pl.systemId]; Rn.centerOn(sys.x, sys.y); Rn.R.sel = { type: 'system', id: sys.id };
        UI.view = { type: 'planet', id }; UI.planetTab = el.dataset.tab; UI.renderSide(); paintShipIcons($('#side')); $('#side').scrollTop = 0; return;
      }
      case 'overview': UI.view = null; Rn.R.sel = null; UI.renderSide(); paintShipIcons($('#side')); return;
      case 'planet-tab': UI.planetTab = el.dataset.tab; UI.renderSide(); paintShipIcons($('#side')); $('#side').scrollTop = 0; return;
      case 'open-stats': UI.openStats(); return;
      case 'select-planet': {
        const pl = s.planets[id];
        UI.peekModal();
        const sy = s.systems[pl.systemId]; Rn.centerOn(sy.x, sy.y);
        UI.view = { type: 'planet', id }; Rn.R.sel = { type: 'system', id: pl.systemId };
        if (el.dataset.tab) UI.planetTab = el.dataset.tab;
        UI.renderSide(); paintShipIcons($('#side')); if (el.dataset.tab) $('#side').scrollTop = 0; return;
      }
      case 'select-system': UI.peekModal(); UI.view = { type: 'system', id }; Rn.R.sel = { type: 'system', id }; UI.renderSide(); paintShipIcons($('#side')); return;
      case 'select-fleet': UI.peekModal(); UI.view = { type: 'fleet', id }; Rn.R.sel = { type: 'fleet', id }; UI.renderSide(); paintShipIcons($('#side')); return;
      case 'build': if (G.enqueue(s, s.planets[id], 'building', el.dataset.b)) { ST.Audio.sfx('build'); if (el.dataset.close) UI.closeModal(); UI.refresh(); } else ST.Audio.sfx('error'); paintShipIcons($('#side')); return;
      case 'event-choose': {
        const r = ST.Events.choose(s, el.dataset.opt);
        // Ausgang im selben Fenster: kurze Zwischenszene, dann das Ergebnis; der Rundenablauf wartet aufs Schließen
        if (!r) { UI.closeModal(); UI.refresh(); paintShipIcons(document); return; }
        // Piratenüberfall: Kämpfen heißt Schlacht beim Rundenende, also zurück zur Heimat und vorbereiten
        if (r.id === 'raid' && r.opt === 'fight') { UI.closeModal(); UI.toast(T('rdFightToast'), 'gold', 'weapons'); ST.HomeUI.focusHome('.raid-card'); paintShipIcons(document); return; }
        if (r.id === 'pirates' && r.opt === 'fight') { UI.closeModal(); UI.toast(T('pirFightToast', { planet: UI.esc(r.params.planet) }), 'gold', 'weapons'); const pl = s.planets[r.planetId]; UI.view = { type: 'planet', id: pl.id }; Rn.R.sel = { type: 'planet', id: pl.id }; UI.refresh(); paintShipIcons(document); return; }
        UI.refresh(); paintShipIcons(document);
        UI.playEvent(r);
        return;
      }
      case 'event-skip': UI.evSkip && UI.evSkip(); return;
      case 'chamber-dig': if (G.enqueue(s, s.planets[id], 'chamber', 'chamber')) { ST.Audio.sfx('build'); UI.refresh(); } else ST.Audio.sfx('error'); return;
      case 'chamber-show': ST.HomeUI.showChamber(+el.dataset.stage); return;
      case 'chamber-pick': ST.HomeUI.pickChamber(el.dataset.opt); return;
      case 'window-show': UI.closeModal(); setTimeout(() => ST.HomeUI.showWindow(), 50); return;
      case 'dig': if (G.enqueue(s, s.planets[id], 'dig', 'dig')) { ST.Audio.sfx('build'); UI.refresh(); } else ST.Audio.sfx('error'); return;
      case 'lore': UI.openLore(id); return;
      case 'interlude': UI.showInterlude(id, true); return;
      case 'task-pay': { if (ST.Ithran.payTribute(s, 0)) { UI.closeModal(); UI.renderTopbar(); const m = s.messages.filter(x => x.fid === 0 && x.key === 'msgTaskDone').pop(); if (m) UI.showTask(m); } return; }
      case 'open-chronicle': UI.openChronicle(); return;
      case 'council-show': ST.Tutorial.go('councilDo'); return;
      case 'open-book': UI.openBook(el.dataset.tab); return;
      case 'book-tab': UI.openBook(el.dataset.tab); ST.Audio.sfx('select'); return;
      case 'book-pin': UI.togglePin(el.dataset.id); return;
      case 'bk-fold': { const f = UI.bookFold || (UI.bookFold = {}); f[el.dataset.id] = !f[el.dataset.id]; UI.openBook('story'); ST.Audio.sfx('click'); return; }
      case 'tc-open': el.classList.toggle('open'); ST.Audio.sfx('click'); return;
      case 'dip-tab': UI.openDiplomacy(el.dataset.tab); ST.Audio.sfx('select'); return;
      case 'story-goto': { UI.peekModal(); const sy = s.systems[id]; UI.view = { type: 'system', id }; Rn.R.sel = { type: 'system', id }; Rn.centerOn(sy.x, sy.y); UI.renderSide(); paintShipIcons($('#side')); return; }
      case 'vm-next': UI.vmNext && UI.vmNext(); return;
      case 'trl-next': UI.trlNext && UI.trlNext(); return;
      case 'trl-skip': UI.trlSkip && UI.trlSkip(); return;
      case 'act-trailer': UI.showActTrailer(+id); return;
      case 'comm-post': UI.openComm(); return;
      case 'mail-banner-open': UI.bannerOpen = id; UI.closeModal(); return;
      case 'urgent-go': UI.urgentPick && UI.urgentPick('go'); return;
      case 'urgent-read': UI.urgentPick && UI.urgentPick('read'); return;
      case 'mail-arch': UI.mailArch(id); return;
      case 'mail-allread': UI.mailAllRead(); return;
      case 'mail-open': UI.mailOpen(id); return;
      case 'mail-att': UI.mailAtt(id); return;
      case 'ns-next': UI.nsNext && UI.nsNext(); return;
      case 'ns-skip': UI.nsSkip && UI.nsSkip(); return;
      case 'first-pick': ST.HomeUI.pickFirst(el.dataset.opt); return;
      case 'story-pick': UI.pickChapter(el.dataset.id, el.dataset.opt); return;
      case 'news-pick': { const v = el.dataset.mode; ST.Save.setPref('newsMode', v); ST.Save.setPref('news', true); ST.Audio.sfx('click'); UI.closeModal(); UI.toast(T('nmSet_' + v), 'good', 'messages'); return; }
      case 'news-replay': UI.closeModal(); UI.replayNews(); return;
      case 'grd-attack': UI.pickGuardian(true); return;
      case 'grd-wait': UI.pickGuardian(false); return;
      case 'grd-toggle': { const m = s.story.missions.guardian; ST.Story.orderGuardian(s, 0, !(m.order && m.order[0] != null)); ST.Audio.sfx('click'); UI.openChronicle && document.querySelector('#modal-root .chronicle-modal') ? UI.openChronicle() : UI.refresh(); return; }
      case 'story-decide': UI.closeModal(); UI.showChoice(); return;
      case 'story-choice-show': UI.showChoiceResult(); return;
      case 'story-choose': {
        ST.Story.choose(s, 0, el.dataset.opt);
        const done = UI.modalCleanup; UI.modalCleanup = null;
        UI.closeModal(); UI.refresh();
        UI.showChoiceResult().then(() => done && done());
        return;
      }
      case 'build-wonder': if (G.enqueue(s, s.planets[id], 'wonder', el.dataset.w)) { ST.Audio.sfx('build'); UI.refresh(); } else ST.Audio.sfx('error'); paintShipIcons($('#side')); return;
      case 'system-view': ST.SysView.open(id); return;
      case 'sv-close': ST.SysView.close(); return;
      case 'map-zoom': M.zoomMap(+el.dataset.dir > 0 ? 1.4 : 1 / 1.4); return;
      case 'tier-up': if (G.enqueue(s, s.planets[id], 'tier', 'tier')) { ST.Audio.sfx('build'); UI.refresh(); } else ST.Audio.sfx('error'); return;
      case 'colony-load': UI.colonyLoad = el.dataset.load; ST.Save.setPref('colonyLoad', UI.colonyLoad); UI.refresh(); paintShipIcons($('#side')); return;
      case 'build-ship': if (G.enqueue(s, s.planets[id], 'ship', el.dataset.c, el.dataset.load)) { ST.Audio.sfx('build'); if (el.dataset.close) UI.closeModal(); UI.refresh(); } else ST.Audio.sfx('error'); paintShipIcons($('#side')); return;
      case 'detail-building': UI.backTo = el.dataset.from === 'research' ? { b: UI.researchSel, n: UI.researchN } : null; UI.openBuildingDetail(id, el.dataset.b); return;
      case 'detail-ship': UI.backTo = el.dataset.from === 'research' ? { b: UI.researchSel, n: UI.researchN } : null; UI.openShipDetail(el.dataset.c, id, el.dataset.color3d); return;
      case 'queue-up': if (G.queueUp(s, s.planets[id], +el.dataset.idx)) { ST.Audio.sfx('click'); UI.refresh(); paintShipIcons($('#side')); } return;
      case 'dequeue': G.dequeue(s, s.planets[id], +el.dataset.idx); UI.refresh(); paintShipIcons($('#side')); return;
      case 'rush': G.rush(s, s.planets[id], +(el.dataset.lane || 0)); UI.refresh(); paintShipIcons($('#side')); return;
      case 'repair': {
        const pl = s.planets[id], was = G.damaged(pl);
        if (G.repair(s, pl)) {
          ST.Audio.sfx('build'); el.disabled = true; el.innerHTML = ST.icon('check');
          (ST.PlanetView.pending[id] = ST.PlanetView.pending[id] || []).push(...was.map(b => ({ kind: 'repair', b })));
          UI.toast(T('toastRepaired', { list: was.map(b => T('b_' + b)).join(', '), planet: pl.name }), 'good', 'repair');
          document.querySelectorAll('.dmg-list').forEach(e => e.classList.add('fixed'));
          UI.refresh();
        } else ST.Audio.sfx('error');
        return;
      }
      case 'colonize': {
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        if (el.dataset.close) UI.closeModal();
        if (fl && G.colonize(s, fl, s.planets[id])) {
          colonyFounded(s, id);
          return;
        }
        UI.refresh(); paintShipIcons($('#side')); processEvents(true); return;
      }
      case 'invade': {
        // Landen: Truppen bilden einen Brückenkopf, gekämpft wird am Rundenende
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        if (el.dataset.close) UI.closeModal();
        const res = fl && G.invade(s, fl, s.planets[id]);
        UI.view = { type: 'planet', id }; UI.refresh(); paintShipIcons($('#side'));
        if (!res) { ST.Audio.sfx('error'); return; }
        if (!res.fresh) { ST.Audio.sfx('build'); UI.toast(T('msgGroundReinforced', { planet: s.planets[id].name, n: ST.i18n.fmt(res.landed, 1) }), '', 'troops'); return; }
        UI.showMoment({ kind: 'landing', planetId: id, other: s.planets[id].owner }).then(() => processEvents(true));
        return;
      }
      case 'bombard': {
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        if (fl && G.bombard(s, fl, s.planets[id])) UI.toast(T('msgBombardDone', { planet: s.planets[id].name }));
        UI.refresh(); return;
      }
      case 'build-project': if (G.enqueue(s, s.planets[id], 'project', el.dataset.p)) { ST.Audio.sfx('build'); UI.refresh(); } else ST.Audio.sfx('error'); return;
      case 'plague': {
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        const r = fl && G.plague(s, fl, s.planets[id]);
        if (r) { ST.Audio.sfx('alarm'); UI.toast(T('msgPlagueDone', { planet: s.planets[id].name, n: ST.i18n.fmt(r.lost, 1) })); }
        UI.refresh(); paintShipIcons($('#side')); return;
      }
      case 'anchor': {
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        const pl = fl && G.anchor(s, fl);
        if (pl) { ST.Audio.sfx('colonize'); UI.toast(T('msgAnchored', { planet: pl.name })); select({ type: 'planet', id: pl.id }); }
        UI.refresh(); return;
      }
      case 'load-missiles': case 'unload-missiles': {
        const fl = s.fleets.find(f => f.id === +el.dataset.fleet);
        const n = fl ? (a === 'load-missiles' ? G.loadMissiles(s, fl, s.planets[id]) : G.unloadMissiles(s, fl, s.planets[id])) : 0;
        if (n) { ST.Audio.sfx('click'); UI.toast(T(a === 'load-missiles' ? 'missilesLoaded' : 'missilesUnloaded', { n })); }
        UI.refresh(); return;
      }
      case 'open-wartable': UI.openWarTable(); return;
      case 'open-goals': UI.openBook('goals'); return;
      case 'next-idle': {
        const group = el.dataset.group;
        const curId = UI.view?.type === 'planet' ? UI.view.id : -1;
        const row = ST.Attention.next(s, group, curId);
        if (!row) { UI.refresh(); return; }
        ST.Tutorial?.used(s, 'attention');
        if (group === 'idleOnly' && UI.canPlan(s)) {
          UI.openEmpire('prod', null, group);
          return;
        }
        const pl = row.pl, sys = s.systems[pl.systemId];
        UI.closeModal();
        if (Rn.R.focus) {
          Object.assign(Rn.R.focus.back, { x: sys.x, y: sys.y });
          ST.SysView.close();
        } else Rn.centerOn(sys.x, sys.y);
        Rn.R.sel = { type: 'system', id: sys.id };
        UI.view = { type: 'planet', id: pl.id };
        UI.planetTab = group === 'idleOnly' ? 'build' : 'overview';
        UI.renderSide(); paintShipIcons($('#side')); $('#side').scrollTop = 0;
        return;
      }
      case 'gov-open': UI.openEmpire('prod', id); return;
      case 'gov-toggle':
      case 'gov-off': {
        const p = s.planets[id];
        if (p && p.owner === 0 && p.governor) {
          ST.Governor.update(s, [id], a === 'gov-off' ? 'off' : p.governor.paused ? 'resume' : 'pause');
          UI.refresh();
          paintShipIcons($('#side'));
        }
        return;
      }
      case 'empire-tab': UI.openEmpire(el.dataset.tab); return;
      case 'build-sort': {
        const k = el.dataset.key, cur = UI.buildSort || { key: 'pop', dir: -1 };
        UI.buildSort = cur.key === k ? { key: k, dir: -cur.dir } : { key: k, dir: k === 'pop' ? -1 : 1 };
        const sc = $('.bm-wrap') ? $('.bm-wrap').scrollTop : 0;
        UI.openEmpire('build'); if ($('.bm-wrap')) $('.bm-wrap').scrollTop = sc; return;
      }
      case 'goto-fleet': {
        const fl = s.fleets.find(f => f.id === id); if (!fl) return; UI.peekModal();
        Rn.centerOn(fl.x, fl.y); Rn.R.sel = { type: 'fleet', id }; UI.view = { type: 'fleet', id }; UI.renderSide(); paintShipIcons($('#side')); return;
      }
      case 'goto-sys': {
        const sys = s.systems[id]; UI.peekModal();
        Rn.centerOn(sys.x, sys.y); Rn.R.sel = { type: 'system', id }; UI.view = { type: 'system', id };
        Rn.flash(sys.x, sys.y); UI.renderSide(); paintShipIcons($('#side')); return;
      }
      case 'restart-tutorial': UI.closeModal(); ST.Tutorial.start(s); return;
      case 'send-scout': {
        const sys = s.systems[+el.dataset.sys];
        const cand = s.fleets.filter(f => f.owner === 0 && f.ships.scout && f.dest == null)
          .sort((a, b) => G.dist(a, sys) - G.dist(b, sys));
        for (const fl of cand) {
          // Späher allein losschicken, damit die Hauptflotte bleibt
          const solo = G.fleetShipCount(fl) === fl.ships.scout ? fl : G.splitFleet(s, fl, { scout: 1 });
          const r = G.setDestination(s, solo, sys.id);
          if (r.ok) { UI.toast(T('scoutSent', { name: sys.name || T('unexplored') }), 'good', 'sensors'); ST.Audio.sfx('select'); UI.refresh(); paintShipIcons($('#side')); return; }
        }
        UI.toast(T('outOfRange', { r: ST.i18n.fmt(G.fleetRange(s, 0)) }), 'bad'); if (ST.Tutorial.rangeHit) ST.Tutorial.rangeHit(s); return;
      }
      case 'send-all': {
        const ids = s.fleets.filter(f => f.owner === 0 && f.systemId === +el.dataset.sys && f.dest == null).map(f => f.id);
        if (ids.length) chooseFleetTarget(ids);
        return;
      }
      case 'split-open': { const fl = s.fleets.find(f => f.id === id); if (!fl) return; UI.pick = { id: fl.id, ships: Object.assign({}, fl.ships), open: true }; ST.Audio.sfx('click'); UI.renderSide(); paintShipIcons($('#side')); return; }
      case 'split-cancel': UI.pick = null; ST.Audio.sfx('click'); UI.renderSide(); paintShipIcons($('#side')); return;
      case 'split-fill': case 'pick-step': {
        const fl = UI.pick && s.fleets.find(f => f.id === UI.pick.id); if (!fl) return;
        const cur = UI.fleetPickOf(fl);
        if (a === 'split-fill') for (const c in cur) cur[c] = el.dataset.v === 'all' ? fl.ships[c] : 0;
        else { const c = el.dataset.cls; cur[c] = Math.max(0, Math.min(fl.ships[c], cur[c] + +el.dataset.d)); }
        UI.pick.ships = cur; ST.Audio.sfx('click'); UI.renderSide(); paintShipIcons($('#side')); return;
      }
      case 'route': ST.FleetOrders.mapRoute(s, id); return;
      case 'dest-mode': {
        const fl = s.fleets.find(f => f.id === id);
        if (fl && fl.systemId != null && !UI.pickLabels(fl).n) { UI.toast(T('pickNoneToast'), 'bad'); return; }
        if (ST.SysView.isOpen()) ST.SysView.close(); Rn.R.destMode = true; document.body.classList.add('dest-mode'); UI.updateTurnButton(); UI.toast(T('setDestHint')); return;
      }
      case 'stop-fleet': {
        const fl = s.fleets.find(f => f.id === id);
        if (!ST.FleetOrders.stop(s, fl)) UI.toast(T('rtNoStop'), 'bad');
        UI.refresh(); return;
      }
      case 'split': {
        const fl = s.fleets.find(f => f.id === id);
        if (!fl) return;
        const ships = {}, pick = UI.fleetPickOf(fl);
        for (const c in pick) if (pick[c] > 0) ships[c] = pick[c];
        const n = Object.values(ships).reduce((a, b) => a + b, 0);
        if (!n || n === G.fleetShipCount(fl)) return;
        UI.pick = null;
        ST.Tutorial?.used(s, 'assembly');
        const nf = G.splitFleet(s, fl, ships);
        UI.view = { type: 'fleet', id: nf.id }; Rn.R.sel = { type: 'fleet', id: nf.id };
        UI.refresh(); paintShipIcons($('#side')); return;
      }
      case 'merge': { ST.Tutorial?.used(s, 'assembly'); UI.pick = null; const main = G.mergeFleets(s, 0, +el.dataset.sys); if (main) { UI.view = { type: 'fleet', id: main.id }; Rn.R.sel = { type: 'fleet', id: main.id }; } UI.refresh(); paintShipIcons($('#side')); return; }
      case 'research-back':
        if (ST.Tutorial.researchIntro()) ST.Tutorial.next();
        else UI.closeTop();
        return;
      case 'research-full': ST.Tutorial.flags.fullResearch=true; UI.openResearch(); return;
      case 'set-research': {
        // Fortschritt bleibt pro Zweig erhalten
        const r = s.factions[0].research;
        r.saved = r.saved || {};
        if (r.current) r.saved[r.current] = r.progress;
        if (!G.canResearch(s.factions[0], el.dataset.b)) { ST.Audio.sfx('error'); return; }
        r.current = el.dataset.b; r.progress = r.saved[r.current] || 0;
        UI.openResearch(el.dataset.b, ST.Tutorial.researchIntro()?undefined:G.lvl(s.factions[0], el.dataset.b) + 1); UI.renderTopbar(); ST.Audio.sfx('select');
        UI.toast(T('researchSwitched', { b: T('t_' + r.current), n: G.lvl(s.factions[0], r.current) + 1 }), 'good'); return;
      }
      case 'alloc-reset': { const pl = s.planets[id]; pl.alloc = G.defaultAlloc(s, pl); ST.Audio.sfx('click'); UI.refresh(); paintShipIcons($('#side')); return; }
      case 'tech-node': UI.treeFocus = true; if (el.dataset.view) UI.researchView = el.dataset.view; UI.openResearch(el.dataset.b, +el.dataset.n); return;
      case 'arrivals-pref': ST.Save.setPref('arrivals', el.checked); return;
      case 'tr-log': {
        // Logbuch aus dem Lagezentrum: legt sich darüber, ✕ oder Esc führen zurück ins Lagezentrum
        const keep = UI.modalCleanup, html = $('#modal-root .modal').innerHTML; UI.modalCleanup = null;
        UI.reportKeep = keep; UI.modalStack.length = 0; UI.modalStack.push({ name: 'reopenReport', args: [html] });
        UI.msgAll = false; UI.openMessages();
        // Wer das Logbuch anders verlässt (etwa zur Karte), lässt die Meldungsfolge trotzdem weiterlaufen
        const t = setInterval(() => { if ($('#modal-root .vb-modal')) { clearInterval(t); return; } if (!$('#modal-root').classList.contains('open')) { clearInterval(t); UI.reportKeep = null; keep && keep(); } }, 500);
        return;
      }
      case 'stance-set': { const fl = s.fleets.find(f => f.id === id); if (fl) { fl.stance = el.dataset.v; ST.Audio.sfx('click'); UI.renderSide(); paintShipIcons($('#side')); } return; }
      case 'launch-fleet': {
        const fl=s.fleets.find(f=>f.id===id);
        if (!fl) return;
        UI.peekModal();
        Rn.centerOn(fl.x,fl.y); Rn.flash(fl.x,fl.y);
        UI.view={type:'fleet',id}; Rn.R.sel={...UI.view};
        UI.refresh(); paintShipIcons($('#side')); $('#side').scrollTop=0; return;
      }
      case 'yard-ships':
      case 'colony-go': {
        const pl=s.planets[id], sys=pl && s.systems[pl.systemId];
        if (!sys) return;
        UI.peekModal();
        Rn.centerOn(sys.x,sys.y); Rn.flash(sys.x,sys.y);
        UI.view={type:'planet',id}; UI.planetTab=a==='yard-ships'?'ships':'build';
        Rn.R.sel={type:'system',id:sys.id};
        UI.refresh(); paintShipIcons($('#side')); $('#side').scrollTop=0; return;
      }
      case 'work-preview':
      case 'work-cancel':
      case 'work-apply': {
        if (a === 'work-apply') {
          const plan = G.workforcePlan(s, s.factions[0]);
          for (const { pl, alloc } of plan) pl.alloc = alloc;
          if (plan.length) {
            UI.refresh(); paintShipIcons($('#side'));
            UI.toast(T('workDone'), 'good', 'industry');
          }
        }
        ST.Audio.sfx('click');
        UI.openResearch(UI.researchSel, UI.researchN, a === 'work-preview');
        return;
      }
      case 'research-view': UI.researchView = el.dataset.v; ST.Save.setPref('researchView', el.dataset.v); ST.Audio.sfx('click'); UI.openResearch(UI.researchSel, UI.researchN); return;
      case 'lab-slots-info': { UI.labSlotInfo = !UI.labSlotInfo; ST.Audio.sfx('click'); if (document.querySelector('#modal-root .research-modal')) { UI.researchUnlockKeep = true; UI.openResearch(UI.researchSel, UI.researchN); } else UI.refreshLab && UI.refreshLab(); return; }
      case 'inv-front': { const f0 = s.factions[0]; if (G.invToFront(s, f0, el.dataset.key)) { ST.Audio.sfx('click'); const [kind, id] = el.dataset.key.split(':'); UI.toast(T('invFrontDone', { item: UI.unlockName({ kind, id }) }), 'gold', 'flask'); } if (document.querySelector('#modal-root .research-modal')) { UI.researchUnlockKeep = true; UI.openResearch(UI.researchSel, UI.researchN); } UI.renderTopbar(); return; }
      case 'inv-focus': { const f0 = s.factions[0]; const on = G.setInventionFocus(f0, el.dataset.key); ST.Audio.sfx('click'); if (on) { const [kind, id] = on.split(':'); const inf = G.inventionInfo(f0, kind, id); UI.toast(T(inf.state === 'locked' ? 'invFocusPreSet' : 'invFocusSet', Object.assign({ item: UI.unlockName({ kind, id }), eta: inf.eta }, UI.focusCostArgs())), 'gold', 'focus'); } if (document.querySelector('#modal-root .research-modal')) { UI.researchUnlockKeep = true; UI.openResearch(UI.researchSel, UI.researchN); UI.renderTopbar(); } else { UI.updateLabBits(); UI.syncPreMarks(); UI.renderTopbar(); } return; }
      case 'unlock-info': UI.treeFocus = true; if (el.dataset.view) UI.researchView = el.dataset.view; UI.researchUnlock = { kind: el.dataset.kind, id: el.dataset.uid, also: [] }; UI.researchUnlockKeep = true; UI.openResearch(el.dataset.b, +el.dataset.n); ST.Audio.sfx('click'); return;
      case 'tree-unfocus': UI.treeFocus = false; UI.researchUnlock = null; ST.Audio.sfx('click'); UI.openResearch(UI.researchSel, UI.researchN); return;
      case 'unlock-info-close': UI.researchUnlock = null; UI.openResearch(UI.researchSel, UI.researchN); return;
      case 'research-sel': { UI.openResearch(el.dataset.b); return;
      }
      case 'propose': {
        const to = +el.dataset.to, type = el.dataset.type;
        const r = G.propose(s, 0, to, type);
        const name = s.factions[to].name;
        // Antwort des Gesandten: Satz nach Haltung des Volks, Grund und Folge stehen in der Diplomatietafel
        UI.dipReply = { to, type, war: type === 'war', ok: type === 'war' || !!r.accepted, why: r.why, n: r.n, delta: r.delta, v: 1 + Math.floor(Math.random() * 2), text: type === 'war' ? T('dipWarSaid', { name }) : r.accepted ? T('accepted', { name }) : T('declined', { name }) };
        if (r.accepted && (type === 'peace' || type === 'alliance')) { const rep = UI.dipReply; UI.showMoment({ kind: 'treaty', other: to, type }).then(() => { UI.dipReply = rep; UI.openDiplomacy('peoples'); UI.dipReply = null; }); return; }
        ST.Audio.sfx(type === 'war' ? 'alarm' : r.accepted ? 'fanfare' : 'error');
        UI.openDiplomacy('peoples'); UI.dipReply = null; return;
      }
      case 'answer': {
        const p = s.proposals[+el.dataset.idx], yes = el.dataset.yes === '1';
        const res = G.answerProposal(s, +el.dataset.idx, yes);
        if (p && ['call', 'aid', 'pact'].includes(p.type)) {
          const P = { name: s.factions[p.from].name, enemy: s.factions[p.against].name };
          UI.toast(T(res && res.stale ? 'reqStale' : 'reqDone_' + p.type + (yes ? 'Y' : 'N') + (res && res.broke ? 'B' : ''), P), yes && res && res.ok ? 'good' : '', 'diplomacy');
          ST.Audio.sfx(yes && res && res.ok ? (p.type === 'aid' ? 'select' : 'alarm') : 'click'); UI.refresh(); UI.openDiplomacy('peoples'); return;
        }
        if (p && yes && (p.type === 'peace' || p.type === 'alliance')) { UI.showMoment({ kind: 'treaty', other: p.from, type: p.type }).then(() => UI.openDiplomacy('peoples')); return; }
        UI.openDiplomacy('peoples'); return;
      }
      case 'env-resume':
        UI.closeModal();
        ST.HomeUI.showFirsts(s);
        return;
      case 'env-talk':
        UI.peekModal();
        UI.openDiplomacy('peoples',id);
        return;
      case 'env-star': {
        const sys=s.systems[id];
        if (!sys || !s.factions[0].explored.includes(id)) return;
        UI.peekModal(); Rn.centerOn(sys.x,sys.y); Rn.flash(sys.x,sys.y);
        UI.view={type:'system',id}; Rn.R.sel={...UI.view}; UI.renderSide(); return;
      }
      case 'env-trade': case 'env-survey':
        UI.previewEmbassy(s,id,+el.dataset.sys,a==='env-survey'); return;
      case 'open-diplomacy': UI.openDiplomacy('peoples'); return;
      case 'echo-calm': {
        const ml = (s.mail || []).find(x => x.id === id), rec = ml && ((s.echo && s.echo[0]) || []).find(x => x.t === ml.ref.t);
        const c = rec && G.calm(s, 0, rec);
        if (c) { UI.toast(T('echoCalmDone', { c }), 'good', 'credits'); ST.Audio.sfx('select'); } else ST.Audio.sfx('error');
        UI.mailOpen(id); UI.refresh(); return;
      }
      case 'news-go': { const sy = s.systems[id]; if (!sy) return; Rn.centerOn(sy.x, sy.y); UI.view = { type: 'system', id }; Rn.R.sel = { type: 'system', id }; UI.renderSide(); paintShipIcons($('#side')); ST.Audio.sfx('select'); return; }
      case 'news-close': { const b = $('#news-ticker'); if (b) b.classList.add('off'); return; }
      case 'moment-system': { UI.peekModal(); const sy = s.systems[id]; Rn.centerOn(sy.x, sy.y); UI.view = { type: 'system', id }; Rn.R.sel = { type: 'system', id }; UI.renderSide(); paintShipIcons($('#side')); return; }
      case 'moment-diplo': UI.wantDiplo = true; UI.closeModal(); return;
      case 'show-report': { const rep = s.reports.find(r => r.id === id); if (rep) ST.CombatUI.showReport(s, rep).then(() => UI.openMessages()); return; }
      case 'stat': UI.openStats(el.dataset.m); return;
      case 'save-slot': {
        const slot = +el.dataset.slot;
        if (!ST.Save.saveSlot(s, slot, s.factions[0].name)) { UI.openMenu(slot); return; }
        UI.toast(T('saved'), 'good'); UI.openMenu(); return;
      }
      case 'load-slot': {
        if (!s) { try { startGame(ST.Save.loadSlot(+el.dataset.slot)); UI.toast(T('loaded'), 'good'); } catch (e) { UI.toast(T('importFailed'), 'bad'); } return; }
        try { const st = ST.Save.loadSlot(+el.dataset.slot); if (st) { startGame(st); UI.toast(T('loaded'), 'good'); } } catch (e) { UI.toast(T('importFailed'), 'bad'); }
        return;
      }
      case 'export': ST.Save.exportFile(s); return;
    }
    if (a === 'menu') { UI.openMenu(); return; }
  }

  function openTitleLoad() {
    const slots = ST.Save.listSlots().filter(x => x.meta);
    UI.openModal(`${UI.modalHead(T('loadGame'))}<ul class="list">${slots.map(sl => `<li class="row"><div class="grow"><b>${T('slot', { n: sl.slot })}</b>
      <div class="sub">${UI.esc(sl.meta.name || sl.meta.faction)} · ${T('turn')} ${sl.meta.turn}</div></div>
      <button class="btn small" data-action="load-slot" data-slot="${sl.slot}">${T('load')}</button></li>`).join('') || `<li class="muted">${T('emptySlot')}</li>`}</ul>`);
  }

  function onChange(el) {
    const a = el.dataset.action, s = M.state;
    if (a === 'alloc') {
      const pl = s.planets[+el.dataset.id];
      G.setAlloc(pl.alloc, el.dataset.key, +el.value / 100);
      UI.refresh(); paintShipIcons($('#side'));
    } else if (a === 'tax') {
      s.factions[0].taxRate = +el.value / 100; UI.refresh(); paintShipIcons($('#side'));
    } else if (a === 'stance') {
      const fl = s.fleets.find(f => f.id === +el.dataset.id); if (fl) fl.stance = el.value;
    } else if (a === 'rename-fleet') {
      const fl = s.fleets.find(f => f.id === +el.dataset.id); if (fl) fl.name = el.value.slice(0, 30) || fl.name; UI.refresh();
    } else if (a === 'volume') {
      ST.Audio.setVolume(el.dataset.k, +el.value / 100); ST.Save.setPref('vol_' + el.dataset.k, +el.value / 100);
      ST.Audio.sfx('click');
    } else if (a === 'news-mode') {
      ST.Save.setPref('newsMode', el.value); ST.Save.setPref('news', el.value !== 'off');
      if (el.value === 'off') { const b = $('#news-ticker'); if (b) b.remove(); }
    } else if (a === 'news-auto') {
      ST.Save.setPref('newsAuto', el.checked);
    } else if (a === 'log-auto') {
      ST.Save.setPref('logAuto', el.checked);
    } else if (a === 'kade-tips') {
      ST.Tutorial.setTips(s,el.checked);
    } else if (a === 'guide') {
      ST.Save.setPref('guide', el.checked); UI.refresh();
    } else if (a === 'tooltips') {
      ST.Save.setPref('tooltips', el.checked); if (UI.tipsPref) UI.tipsPref();
    } else if (a === 'always-auto') {
      s.settings.autoCombat = el.checked;
    } else if (a === 'lang') {
      setLang(el.value);
    } else if (a === 'import') {
      const file = el.files[0]; if (!file) return;
      ST.Save.importFile(file).then(st => { startGame(st); if (UI.autosave(st)) UI.toast(T('loaded'), 'good'); })
        .catch(() => UI.toast(T('importFailed'), 'bad'));
    }
  }
  // Ein Regler wird gesetzt, die anderen passen sich anteilig an (Summe 100 %)
  // ---------- Karte: Maus und Tastatur ----------
  function setupMapInput() {
    const c = $('#map');
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('mousedown', e => {
      Rn.R.camTarget = null;
      M.drag = { x: e.clientX, y: e.clientY, cx: Rn.R.cam.x, cy: Rn.R.cam.y, moved: false, button: e.button };
    });
    window.addEventListener('mousemove', e => {
      const r = c.getBoundingClientRect();
      Rn.R.mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (M.drag) {
        const dx = e.clientX - M.drag.x, dy = e.clientY - M.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) M.drag.moved = true;
        if (M.drag.moved && !Rn.R.focus) {
          Rn.R.cam.x = M.drag.cx - dx / Rn.R.cam.zoom; Rn.R.cam.y = M.drag.cy - dy / Rn.R.cam.zoom;
          if (M.state) Rn.clampCam(M.state);
        }
      } else if (M.state && e.target === c) {
        Rn.R.hover = Rn.hitTest(M.state, Rn.R.mouse.x, Rn.R.mouse.y);
        const h = Rn.R.hover;
        if (h && h.type === 'system' && ST.Save.getPref('tooltips', true)) UI.mapTip(UI.systemTipHtml(M.state, M.state.systems[h.id]), e.clientX, e.clientY);
        else if (h && h.type === 'planet') UI.mapTip(planetMapTip(M.state.planets[h.id]), e.clientX, e.clientY);
        else if (h && h.type === 'idle') UI.mapTip(`<b>${UI.esc(M.state.planets[h.id].name)}</b><div>${ST.T('attnMapTip')}</div>`, e.clientX, e.clientY);
        else UI.mapTip(null);
      } else if (UI.mapTip) UI.mapTip(null);
    });
    window.addEventListener('mouseup', e => {
      if (!M.drag) return;
      const d = M.drag; M.drag = null;
      if (d.moved || !M.state || e.target !== c) return;
      const hit = Rn.hitTest(M.state, Rn.R.mouse.x, Rn.R.mouse.y);
      if (d.button === 2 || Rn.R.destMode) { sendSelectedTo(hit); return; }
      // Systemansicht: ein Klick neben das System zoomt zurück
      if (!hit && ST.SysView.isOpen()) { if (ST.SysView.outside(Rn.R.mouse.x, Rn.R.mouse.y)) ST.SysView.close(); return; }
      select(hit);
    });
    // Doppelklick auf ein System oder einen Planeten: Systemansicht
    c.addEventListener('dblclick', () => { if (M.state && !Rn.R.destMode) openSysAt(Rn.hitTest(M.state, Rn.R.mouse.x, Rn.R.mouse.y)); });
    function zoomMap(f) {
      if (Rn.R.focus) { if (f < 1) ST.SysView.close(); return; }
      const r = c.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2;
      const before = Rn.toWorld(mx, my);
      Rn.R.camTarget = null; Rn.R.cam.zoom *= f;
      if (M.state) Rn.clampCam(M.state);
      const after = Rn.toWorld(mx, my);
      Rn.R.cam.x += before.x - after.x; Rn.R.cam.y += before.y - after.y;
    }
    M.zoomMap = zoomMap;
    function openSysAt(hit) {
      if (!M.state || Rn.R.destMode || document.body.classList.contains('prolog')) return;
      const sid = hit && (hit.type === 'system' ? hit.id : (hit.type === 'planet' || hit.type === 'idle') ? M.state.planets[hit.id].systemId : null);
      if (sid != null && !ST.SysView.isOpen()) ST.SysView.open(sid);
    }
    c.addEventListener('wheel', e => {
      e.preventDefault(); Rn.R.camTarget = null;
      if (Rn.R.focus) { if (e.deltaY > 0) ST.SysView.close(); return; }
      const before = Rn.toWorld(Rn.R.mouse.x, Rn.R.mouse.y);
      Rn.R.cam.zoom *= Math.exp(-e.deltaY * 0.0015);
      if (M.state) Rn.clampCam(M.state);
      const after = Rn.toWorld(Rn.R.mouse.x, Rn.R.mouse.y);
      Rn.R.cam.x += before.x - after.x; Rn.R.cam.y += before.y - after.y;
    }, { passive: false });
    // Touch: ein Finger verschiebt, Tippen wählt
    // Touch: ein Finger verschiebt, zwei Finger zoomen (Zusammenziehen in der Systemansicht führt zurück zur Karte)
    const local = t => { const r = c.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
    const pinchOf = e => { const a = local(e.touches[0]), b = local(e.touches[1]); return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }; };
    c.addEventListener('touchstart', e => {
      Rn.R.camTarget = null;
      if (e.touches.length >= 2) {
        const p = pinchOf(e);
        M.drag = { pinch: true, d0: p.d, z0: Rn.R.cam.zoom, w: Rn.toWorld(p.m.x, p.m.y), moved: true };
        return;
      }
      const t = e.touches[0]; M.drag = { x: t.clientX, y: t.clientY, cx: Rn.R.cam.x, cy: Rn.R.cam.y, moved: false, button: 0 }; Rn.R.mouse = local(t);
    }, { passive: true });
    c.addEventListener('touchmove', e => {
      const d = M.drag; if (!d) return;
      if (d.pinch) {
        if (e.touches.length < 2) return;
        const p = pinchOf(e);
        if (Rn.R.focus) { if (p.d < d.d0 * 0.7) { ST.SysView.close(); M.drag = null; } return; }
        Rn.R.cam.zoom = d.z0 * p.d / d.d0;
        if (M.state) Rn.clampCam(M.state);
        const now = Rn.toWorld(p.m.x, p.m.y);
        Rn.R.cam.x += d.w.x - now.x; Rn.R.cam.y += d.w.y - now.y;
        if (M.state) Rn.clampCam(M.state);
        return;
      }
      const t = e.touches[0]; if (Rn.R.focus) return;
      const dx = t.clientX - d.x, dy = t.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 6) d.moved = true;
      Rn.R.cam.x = d.cx - dx / Rn.R.cam.zoom; Rn.R.cam.y = d.cy - dy / Rn.R.cam.zoom;
      if (M.state) Rn.clampCam(M.state);
    }, { passive: true });
    // Tippen erledigt alles selbst: ohne preventDefault schickt der Browser danach noch Maus-Ereignisse,
    // die dasselbe System ein zweites Mal wählen und einen Hinweis stehen lassen. Doppeltippen öffnet die Systemansicht.
    let lastTap = null;
    c.addEventListener('touchend', e => {
      const d = M.drag;
      if (d && d.pinch) { if (e.touches.length === 0) M.drag = null; if (e.cancelable) e.preventDefault(); return; }
      M.drag = null;
      if (!d || d.moved || !M.state) return;
      if (e.cancelable) e.preventDefault();
      const { x, y } = Rn.R.mouse, now = performance.now();
      const hit = Rn.hitTest(M.state, x, y);
      if (Rn.R.destMode) { sendSelectedTo(hit); lastTap = null; return; }
      const dbl = lastTap && now - lastTap.t < 400 && Math.hypot(x - lastTap.x, y - lastTap.y) < 30;
      lastTap = dbl ? null : { t: now, x, y };
      if (dbl) { openSysAt(hit); return; }
      if (!hit && ST.SysView.isOpen()) { if (ST.SysView.outside(x, y)) ST.SysView.close(); return; }
      select(hit);
    }, { passive: false });

    window.addEventListener('keydown', e => {
      if (!M.state || e.target.tagName === 'SELECT') return;
      if (e.target.tagName === 'INPUT' && !(e.key === 'Escape' && e.target.type === 'checkbox' &&
          e.target.closest('#modal-root .modal'))) return;
      if (document.body.classList.contains('prolog')) return;
      const peek = $('#modal-root').classList.contains('peek');
      const open = $('#modal-root').classList.contains('open') && !peek;
      if (UI.evSkip && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); UI.evSkip(); return; }
      if (!open && e.key === 'Escape' && ST.Supply.pick(null)) return;
      if (e.target.closest?.('#tr-panel,#df-panel') && (e.key === 'Enter' || e.key === ' ')) return;
      if (e.key === 'Escape') {
        if ($('#turn-choice')) { $('#turn-keep').click(); return; }
        if ($('#toasts.review')) { UI.setNoticeList(false); return; }
        if ($('#toast-hist') && !$('#toast-hist').hidden) { UI.toggleToastHist(false); return; }
        if (Rn.R.destMode) { cancelDest(); return; }
        if (peek) { UI.unpeekModal(); return; }
        if (!open && ST.SysView.isOpen()) { ST.SysView.close(); return; }
        if (open) { if (!$('#modal-root .modal.locked')) UI.closeTop(); }
        else if (UI.view) { UI.view = null; UI.pick = null; Rn.R.sel = null; ST.Audio.sfx('click'); UI.renderSide(); paintShipIcons($('#side')); }
        else UI.openMenu();
        return;
      }
      if (open || M.turnRunning || (Rn.R.groupIds && e.key !== 'Enter')) return;
      if (e.key === 'Enter' && (e.repeat || e.target.closest('button, a, summary'))) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Enter') endTurn();
      else if (k === 'f') UI.openResearch();
      else if (k === 'd') UI.openDiplomacy('peoples');
      else if (k === 'n') { UI.msgAll = false; UI.openMessages(); }
      else if (k === 's') UI.openStats();
      else if (k === 'i') UI.openEmpire();
      else if (k === 'h') { const pl = M.state.planets[M.state.factions[0].home]; if (pl) { Rn.centerOn(M.state.systems[pl.systemId].x, M.state.systems[pl.systemId].y); } }
    });
  }
  function chooseFleetTarget(ids, draft = null) {
    cancelDest();
    if (!$('#modal-root.peek')) UI.closeModal();
    if (ST.SysView.isOpen()) ST.SysView.close();
    Rn.R.groupIds = ids.slice();
    Rn.R.routeDraft = draft;
    Rn.R.destMode = true;
    document.body.classList.add('dest-mode');
    UI.updateTurnButton();
    const strip = document.createElement('div');
    if (draft) {
      draft.panel = strip;
      draft.mount(strip, cancelDest);
      UI.renderSide();
      $('#side').scrollTop = 0;
      return;
    }
    strip.id = 'fo-pick';
    strip.innerHTML = `<b>${T('foPick', { n: ids.length })}</b><button class="btn small">${T('cancel')}</button>`;
    strip.querySelector('button').onclick = cancelDest;
    document.body.appendChild(strip);
  }
  function cancelDest() {
    const draft = Rn.R.routeDraft;
    Rn.R.groupIds = null;
    Rn.R.routeDraft = null;
    $('#fo-pick')?.remove();
    $('#turn-choice')?.remove();
    Rn.R.destMode = false;
    UI.updateTurnButton();
    document.body.classList.remove('dest-mode'); document.querySelectorAll('#toasts [data-hint=dest]').forEach(e => UI.dismissToast(e));
    if (draft) { UI.renderSide(); paintShipIcons($('#side')); }
  }
  // Tooltip für einen Planeten auf der Karte
  function planetMapTip(pl) {
    const s = M.state, own = pl.owner != null ? s.factions[pl.owner] : null;
    return `<b>${UI.esc(pl.name)}</b><div>${UI.esc(T('planetType_' + pl.type))}${own ? ' · ' + UI.esc(own.name) : ''}</div><div>${T(pl.owner === 0 ? 'planetMapTipOwn' : 'planetMapTip')}</div>`;
  }
  // Gewähltes System ganz ins Bild holen, falls es (vergrößert) am Rand läge
  function keepInView(sys) {
    const p = Rn.toScreen(sys.x, sys.y), m = 150;
    if (p.x < m || p.y < m || p.x > Rn.R.w - m || p.y > Rn.R.h - m) Rn.glideTo(sys.x, sys.y);
  }
  function select(hit) {
    const s = M.state;
    if (ST.StrategyMap.economy() && Rn.R.layerHits && ST.Supply.pick(hit)) return;
    if (hit && hit.type === 'planet') {
      // Planet direkt aus der Karte öffnen (eigene: Verwaltung, fremde: Steckbrief)
      const pl = s.planets[hit.id];
      Rn.R.sel = { type: 'system', id: pl.systemId };
      UI.view = { type: 'planet', id: pl.id };
      keepInView(s.systems[pl.systemId]);
      ST.Audio.sfx('select');
      UI.renderSide(); paintShipIcons($('#side')); $('#side').scrollTop = 0;
      return;
    }
    if (hit && hit.type === 'idle') {
      // Wartender Planet: direkt öffnen und zum Bau springen
      const pl = s.planets[hit.id];
      Rn.R.sel = { type: 'system', id: pl.systemId };
      UI.view = { type: 'planet', id: pl.id };
      ST.Audio.sfx('select');
      UI.renderSide(); paintShipIcons($('#side'));
      return;
    }
    Rn.R.sel = hit;
    if (!hit) UI.view = null;
    else if (hit.type === 'fleet') UI.view = { type: 'fleet', id: hit.id };
    else {
      // Bei eigenem Einzelplaneten direkt den Planeten öffnen
      const sys = s.systems[hit.id];
      const mine = sys.planets.map(id => s.planets[id]).filter(p => p.owner === 0);
      UI.view = !ST.StrategyMap.defense() && !ST.StrategyMap.economy() && mine.length === 1 && sys.planets.length === 1 ? { type: 'planet', id: mine[0].id } : { type: 'system', id: hit.id };
      keepInView(sys);
    }
    if (hit) ST.Audio.sfx('select');
    UI.renderSide(); paintShipIcons($('#side'));
  }
  function sendSelectedTo(hit) {
    const s = M.state, group = Rn.R.groupIds, draft = Rn.R.routeDraft;
    const sel = Rn.R.sel;
    if (hit && (hit.type === 'idle' || hit.type === 'planet')) hit = { type: 'system', id: s.planets[hit.id].systemId };
    if (draft) {
      $('#turn-choice')?.remove();
      if (hit?.type === 'system') draft.add(hit.id);
      return;
    }
    cancelDest();
    if (group) {
      if (hit && hit.type === 'system') ST.FleetOrders.show(s, group, hit.id);
      return;
    }
    if (!sel || sel.type !== 'fleet' || !hit || hit.type !== 'system') return;
    const fl = s.fleets.find(f => f.id === sel.id);
    if (!fl || fl.owner !== 0) return;
    // Nur die gewählten Schiffe fliegen; der Rest bleibt als eigene Flotte zurück
    const pick = fl.systemId != null ? UI.fleetPickOf(fl) : null;
    const n = pick ? Object.values(pick).reduce((a, b) => a + b, 0) : 0;
    if (pick && !n) { UI.toast(T('pickNoneToast'), 'bad'); ST.Audio.sfx('error'); return; }
    const r = G.setDestination(s, fl, hit.id);
    if (!r.ok) { UI.toast(T('outOfRange', { r: ST.i18n.fmt(G.fleetRange(s, 0)) }), 'bad'); if (ST.Tutorial.rangeHit) ST.Tutorial.rangeHit(s); ST.Audio.sfx('error'); }
    else {
      ST.Audio.sfx('select');
      UI.justSent = fl.id; setTimeout(() => { if (UI.justSent === fl.id) UI.justSent = null; }, 1200);
      const total = G.fleetShipCount(fl);
      if (pick && fl.dest != null && n < total) {
        const rest = {};
        for (const c in fl.ships) if (fl.ships[c] - pick[c] > 0) rest[c] = fl.ships[c] - pick[c];
        ST.Tutorial?.used(s, 'assembly');
        const stay = G.splitFleet(s, fl, rest);
        stay.dest = null;
        UI.toast(T('pickSent', { n, rest: total - n }), 'good', 'fleet');
      } else if (fl.dest != null) UI.toast(T('sentToast', { name: fl.name, dest: s.systems[fl.dest].name }), 'good', 'check');
      UI.pick = null;
    }
    UI.refresh(); paintShipIcons($('#side'));
  }

  // ---------- Spielschleife ----------
  function loop(now) {
    const dt = Math.min(0.1, (now - M.last) / 1000 || 0); M.last = now;
    if (M.state) {
      Rn.draw(M.state, dt);
      const dpr = window.devicePixelRatio || 1;
      for (const c of UI.visiblePortraits) {
        if (!c.isConnected) continue;
        const planet = M.state.planets[+c.dataset.planet];
        if (!planet) continue;
        if (!c.dataset.w) {
          c.dataset.w = c.width; c.dataset.h = c.height;
          c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
        }
        if (c.width !== Math.round(+c.dataset.w * dpr) || c.height !== Math.round(+c.dataset.h * dpr)) {
          c.width = Math.round(+c.dataset.w * dpr);
          c.height = Math.round(+c.dataset.h * dpr);
        }
        const ctx = c.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, c.dataset.w, c.dataset.h);
        const w = +c.dataset.w;
        Rn.drawPlanet(ctx, w / 2, w / 2, w * (planet.type === 'gas' ? 0.3 : 0.4), planet, Rn.R.time, { spin: 3, dpr });
      }
    }
    // Porträts (Völker, Beraterin) leben: Blinzeln, Leuchten
    if (M.state || UI.faces.length) drawFaces(Rn.R.time || now / 1000);
    if (UI.scenes && UI.scenes.length) drawScenes(now / 1000);
    if (M.state && UI.planetViews && UI.planetViews.length) drawPlanetViews();
    if (!M.state) { ST.TitleScene.frame(now); spinGalaxies(now); }
    ST.Tutorial && ST.Tutorial.drawPortrait(Rn.R.time || now / 1000);
    if (ST.Tutorial && M.state && now - (M.tutAt || 0) > 600) { M.tutAt = now; ST.Tutorial.update(); UI.placeDock(); }
    requestAnimationFrame(loop);
  }

  function drawPlanetViews() {
    const dpr = window.devicePixelRatio || 1;
    for (const c of UI.planetViews) {
      if (!c.isConnected) continue;
      if (!c.dataset.w) {
        const pw = c.parentElement && c.parentElement.clientWidth > 50 ? c.parentElement.clientWidth : c.width;
        c.height = Math.round(pw * c.height / c.width); c.width = pw;
        c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; c.width *= dpr; c.height *= dpr;
      }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ST.PlanetView.draw(c, ctx, +c.dataset.w, +c.dataset.h, M.state, M.state.planets[+c.dataset.planet]);
    }
  }
  // Klick auf ein Bauwerk in der Planetenansicht
  ST.PlanetView.onPick = (plId, spot) => {
    ST.Audio.sfx('select');
    if (spot.b === 'lab') { UI.openResearch(); return; }
    if (spot.b === 'chamber') { const c = document.querySelector('#side .chamber-card'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (spot.b === 'ruin') { const c = document.querySelector('#side .ruin-card'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (spot.b === 'wonder') { UI.closeModal(); UI.planetTab = 'build'; UI.renderSide(); paintShipIcons($('#side')); const w = document.querySelector('#side .wonder-card'); if (w) w.scrollIntoView({ block: 'center' }); return; }
    if (spot.b === 'shipyard') { UI.planetTab = 'ships'; UI.renderSide(); paintShipIcons($('#side')); $('#side').scrollTop = 0; return; }
    UI.openBuildingDetail(plId, spot.b);
  };
  function drawScenes(t) {
    const dpr = window.devicePixelRatio || 1;
    for (const c of UI.scenes) {
      if (!c.isConnected) continue;
      if (!c.dataset.w && c.classList.contains('fit') && c.parentElement && c.parentElement.clientWidth > 50) {
        // An Containerbreite anpassen, Seitenverhältnis beibehalten
        const w = c.parentElement.clientWidth; c.height = Math.round(w * c.height / c.width); c.width = w;
      }
      if (!c.dataset.w) { c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; c.width *= dpr; c.height *= dpr; }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (c.dataset.scene.startsWith('ev:')) {
        if (!c.dataset.t0) c.dataset.t0 = t;
        // Jede Szene bekommt beim ersten Zeichnen eine Zufallsvariante (Hintergrund, Bildaufbau, Ablauf)
        if (!c.dataset.v) c.dataset.v = 1 + Math.floor(Math.random() * 9999);
        ST.EventScenes.draw(ctx, +c.dataset.w, +c.dataset.h, c.dataset.scene.slice(3), t, { planet: M.state && M.state.planets[+c.dataset.planet], age: t - +c.dataset.t0, cls: c.dataset.cls, color: c.dataset.color, ocolor: c.dataset.ocolor, ocls: c.dataset.ocls, from: c.dataset.from, kind: c.dataset.kind, extra: c.dataset.extra, star: c.dataset.star, v: +c.dataset.v, tw: c.dataset.tw, tone: c.dataset.tone, nofade: !!c.dataset.nofade, hl: c.dataset.hl != null ? +c.dataset.hl : null, planets: c.dataset.planets && M.state ? c.dataset.planets.split(',').map(i => M.state.planets[+i]).filter(Boolean) : null });
      } else ST.Scenes.draw(ctx, +c.dataset.w, +c.dataset.h, c.dataset.scene, t, { ptype: c.dataset.ptype, locked: !!c.dataset.locked });
    }
  }

  function drawFaces(t) {
    const dpr = window.devicePixelRatio || 1;
    for (const c of UI.faces) {
      if (!c.isConnected) continue;
      if (!c.dataset.w) { c.dataset.w = c.width; c.dataset.h = c.height; c.style.width = c.width + 'px'; c.style.height = c.height + 'px'; c.width *= dpr; c.height *= dpr; }
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (c.dataset.bare) ctx.clearRect(0, 0, +c.dataset.w, +c.dataset.h);
      ST.Portraits.draw(ctx, +c.dataset.w, +c.dataset.h, c.dataset.species || 'human', c.dataset.color || '#4da3ff', t, { advisor: !!c.dataset.advisor, varo: !!c.dataset.varo, elder: !!c.dataset.elder, who: c.dataset.who || null, bare: !!c.dataset.bare, seed: c.dataset.seed != null ? +c.dataset.seed : null, talk: c.dataset.talk === '1' || (c.dataset.talk === 'news' && UI.newsTalking) });
    }
  }

  function applyStaticTexts() {
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
    document.querySelectorAll('[data-icon]').forEach(el => {
      if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', ST.icon(el.dataset.icon));
      el.title = el.dataset.tTitle ? T(el.dataset.tTitle) : el.textContent.trim();
    });
    document.title = T('appTitle');
  }

  function boot() {
    ST.i18n.lang = ST.Save.getPref('lang', /^de\b/i.test(navigator.language || '') ? 'de' : 'en');
    document.documentElement.lang = ST.i18n.lang;
    applyStaticTexts();
    for (const k of ['master', 'music', 'sfx']) ST.Audio.A.vol[k] = ST.Save.getPref('vol_' + k, ST.Audio.A.vol[k]);
    UI.setupTooltips();
    // Audio darf erst nach einer Nutzeraktion starten
    const startAudio = () => { ST.Audio.start(); if (!M.state) ST.Audio.jingle('title', true); window.removeEventListener('pointerdown', startAudio); window.removeEventListener('keydown', startAudio); };
    window.addEventListener('pointerdown', startAudio); window.addEventListener('keydown', startAudio);
    Rn.init($('#map'));
    setupMapInput();
    document.addEventListener('click', e => {
      if (!e.target.closest('#toast-dock') && $('#toasts.review')) UI.setNoticeList(false);
      if (!e.target.closest('#toast-dock') && !e.target.closest('#modal-root') && $('#toast-hist') && !$('#toast-hist').hidden) UI.toggleToastHist(false);
      const el = e.target.closest('[data-action]');
      if (!el || el.tagName === 'INPUT' || el.tagName === 'SELECT') return;
      if (el.id === 'btn-end-turn') { endTurn(); return; }
      // Beim Planen den Entwurf nicht durch fremde Aktionen stillschweigend verwerfen.
      if (Rn.R.routeDraft && el.dataset.action !== 'map-zoom') {
        UI.toast(T('rtPending'));
        return;
      }
      if (Rn.R.groupIds && !Rn.R.routeDraft) cancelDest();
      if (el.tagName === 'BUTTON' && !['build', 'build-ship', 'select-planet', 'select-fleet', 'select-system'].includes(el.dataset.action)) ST.Audio.sfx('click');
      UI.seqHold = false;
      // Nur ein echter Klick auf den Knopf oben beendet das Leuchten (nicht das Öffnen aus dem Einführungskärtchen)
      if (el.dataset.action === 'top' && ST.HomeUI && e.isTrusted) ST.HomeUI.markSeen(M.state, el);
      if (el.dataset.action === 'seq-continue') { UI.seqRelease(); return; }
      if (el.id === 'btn-research') { UI.openResearch(); return; }
      if (el.id === 'btn-diplomacy') { UI.openDiplomacy('peoples'); return; }
      if (el.id === 'btn-messages') { UI.openComm(); return; }
      if (el.id === 'btn-ships') { UI.openShipRegister(); return; }
      if (el.id === 'btn-chronicle') { UI.openBook('main'); return; }
      if (el.id === 'btn-empire') { UI.openEmpire(); return; }
      if (el.id === 'btn-menu') { UI.openMenu(); return; }
      if (el.id === 'btn-overview') { UI.view = null; Rn.R.sel = null; UI.renderSide(); paintShipIcons($('#side')); return; }
      UI.seqClick(el, () => handleAction(el, e));
    });
    document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.action) onChange(e.target); });
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset && (el.dataset.action === 'alloc' || el.dataset.action === 'tax' || el.dataset.action === 'volume')) {
        const v = el.parentElement.querySelector('.val'); if (v) v.textContent = el.value + ' %';
        if (el.dataset.action === 'volume') ST.Audio.setVolume(el.dataset.k, +el.value / 100);
      }
    });
    showTitle();
    requestAnimationFrame(loop);
  }

  M.colonyFounded = colonyFounded;
  M.chooseFleetTarget = chooseFleetTarget;
  M.processEvents = processEvents;
  M.endTurn = endTurn; M.startGame = startGame; M.paintShipIcons = paintShipIcons; M.showTitle = showTitle; M.showMoments = showMoments;
  ST.Main = M;
  window.addEventListener('DOMContentLoaded', boot);
})();
