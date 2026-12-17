// Ascendis: Glyph Crown – Bedienoberfläche (Menüleiste, Seitenleiste, Dialoge, Tooltips)
(function () {
  const D = ST.DATA, G = ST.Game, T = (k, p) => ST.T(k, p), fmt = (n, d) => ST.i18n.fmt(n, d);
  const I = (n, c) => ST.icon(n, c);
  const $ = (sel, root) => (root || document).querySelector(sel);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tip = html => `data-tip="${esc(html)}"`;

  const UI = { state: null, view: null, visiblePortraits: new Set(), faces: [], busy: false };

  // ---------- Hilfen ----------
  function costHtml(c, f, pl) {
    const parts = [];
    // Transport: fehlt Material auf diesem Planeten, kommt es von anderen Welten (sofort oder nach TRANSIT_TURNS Runden)
    let tr = '';
    if (pl && pl.owner === 0 && (c.ore || c.crystal) && (!f || (f.ore >= (c.ore || 0) && f.crystal >= (c.crystal || 0)))) {
      const ti = G.transportInfo(UI.state, pl, c);
      if (ti === 'delay') tr = `<span class="tag transit" ${tip(T('tipTransitDelay'))}>${I('fleet')} ${T('transitDelay')}</span>`;
      else if (ti === 'instant') tr = `<span class="tag transit ok" ${tip(T('tipTransitInstant'))}>${I('fleet')} ${T('transitInstant')}</span>`;
    }
    if (c.ind) parts.push(`<span class="res ind" ${tip(T('tipCostInd'))}>${I('industry')}${fmt(c.ind)}</span>`);
    if (c.ore) parts.push(`<span class="res ore ${f && f.ore < c.ore ? 'short' : ''}" ${tip(T('ore'))}>${I('ore')}${fmt(c.ore)}</span>`);
    if (c.crystal) parts.push(`<span class="res crystal ${f && f.crystal < c.crystal ? 'short' : ''}" ${tip(T('crystal'))}>${I('crystal')}${fmt(c.crystal)}</span>`);
    return parts.join('') + tr;
  }
  function reqText(req) { return Object.entries(req || {}).map(([k, v]) => `${T('t_' + k)} ${v}`).join(', '); }
  function factionChip(state, fid) {
    const f = state.factions[fid];
    return `<span class="chip" style="--c:${f.color}"><i></i>${esc(f.name)}</span>`;
  }
  function face(f, size, cls) {
    return `<canvas class="face ${cls || ''}" width="${size}" height="${Math.round(size * 1.15)}" data-species="${f.species || speciesOf(f)}" data-color="${f.color}"></canvas>`;
  }
  function speciesOf(f) {
    if (f.isHuman) return 'human';
    const m = D.FACTIONS.find(x => x.name === f.name);
    return m ? m.species : 'vael';
  }
  // Nach dem Rundenende sammelt UI.notes alle kurzen Meldungen für den Lagebericht; was ein Klick auslöst, erscheint sofort
  // Kurzmeldungen stehen gestapelt links über dem Pfad-Kasten, alle gleich breit. Sie bleiben je nach Länge 7 bis 12 Sekunden,
  // unter der Maus halten sie an. Was verschwunden ist, steht im Verlauf hinter der Glocke.
  const TOAST_MAX = 4, LOG_MAX = 40;
  function paintBell() {
    const b = $('#toast-bell'); if (!b || !UI.state) return;
    const n = bellUnread(UI.state);
    b.hidden = false;
    b.querySelector('b').textContent = n > 9 ? '9+' : n || '';
    b.classList.toggle('unread', n > 0);
    if (!$('#toast-hist').hidden) renderToastHist();
  }
  // Die Glocke ist das Meldungsarchiv: neueste zuerst, ein Klick öffnet das Detail, unten geht es zu älteren Meldungen
  const bellMsgs = s => s.messages.filter(m => m.fid === 0);
  function bellUnread(s) { const r = s.msgReadSeq || 0; return s.messages.filter(m => m.fid === 0 && !m.intel && (m.seq || 0) > r).length; }
  function renderToastHist() {
    const s = UI.state, h = $('#toast-hist'), r = s.msgReadSeq || 0;
    const list = bellMsgs(s).slice(-30).reverse();
    h.innerHTML = `<div class="th-head">${I('bell')}<b>${T('toastHist')}</b><button class="t-x" data-action="toast-hist" ${tip(T('close'))}>${I('close')}</button></div>
      <ul>${list.map(m => `<li class="th-row ${(m.seq || 0) > r ? 'new' : ''}" data-action="msg-open" data-id="${m.seq}"><span class="t-ico">${I(MSG_ICON[m.key] || (m.intel ? 'sensors' : 'info'))}</span><span class="t-txt">${esc(messageText(s, m))}</span><small>${T('turn')} ${m.turn}</small></li>`).join('') || `<li class="th-row"><span></span><span class="t-txt">${T('bellEmpty')}</span><small></small></li>`}</ul>
      <button class="th-more" data-action="msg-older">${T('bellOlder')} ${I('next')}</button>`;
  }
  // Was ein Klick auf eine Meldung zeigt: Kampfbericht, Forschungsstufe, Erfindung, Weltwunder, sonst Planet oder System
  function msgDetail(s, m) {
    const p = m.params || {};
    if (m.reportId) { const rep = s.reports.find(r => r.id === m.reportId); if (rep) return () => ST.CombatUI.showReport(s, rep); }
    if (m.key === 'msgSplinter' && p.by === 0 && s.ithran?.splinters[m.splinter]) return () => showSplinter(m);
    if (m.key === 'msgResearchDone' && p.branch) return () => showUnlock(p.branch, p.level);
    if (m.key === 'msgInvented' && p.item) return () => showInventions([[p.kind, p.item, m.patent, m.holder]]);
    if (m.key === 'msgWonderBuilt' && m.planetId != null) return () => showWonder(m.planetId);
    return null;
  }
  function toggleToastHist(force) {
    const h = $('#toast-hist'); if (!h) return;
    const show = force != null ? force : h.hidden;
    h.hidden = !show;
    if (show) setNoticeList(false);
    if (show) { renderToastHist(); UI.state.msgReadSeq = UI.state.msgSeq || 0; paintBell(); renderTopbar(); }
    placeDock();
  }
  // Freier Streifen auf der Karte zwischen Kartenwahl, Kade und Rundensteuerung.
  function placeDock() {
    const dock=$('#toast-dock'), map=$('#map');
    if (!dock || !map || !UI.state) return;
    const rect=map.getBoundingClientRect();
    if (!rect.width) return;
    const back=$('#modal-root.peek .peek-back'), tut=$('#tutorial');
    const width=Math.max(0,rect.width-32);
    let top=Math.max(rect.top,$('#map-views').getBoundingClientRect().bottom,
      $('#sv-chip')?.getBoundingClientRect().bottom || 0,
      $('#fo-pick')?.getBoundingClientRect().bottom || 0,
      $('#news-ticker.show:not(.off)')?.getBoundingClientRect().bottom || 0)+10;
    if (back && !document.body.classList.contains('dest-mode')) {
      back.style.top=Math.round(top)+'px';
      top+=back.offsetHeight+10;
    }
    const end=$('#end-turn-box').getBoundingClientRect();
    let bottom=end.left<Math.min(width+24,438) ? end.top-10 : rect.bottom-16;
    if (tut) {
      tut.style.setProperty('--map-safe-top',Math.round(top)+'px');
      if (tut.classList.contains('tut-up')) top+=tut.offsetHeight+10;
    }
    for (const box of [$('#path-box'),tut]) {
      if (!box || box.classList.contains('tut-up') || !box.offsetHeight) continue;
      bottom=Math.min(bottom,box.getBoundingClientRect().top-10);
    }
    dock.style.maxWidth=width+'px';
    dock.style.bottom=Math.round(innerHeight-bottom)+'px';
    const room=Math.max(0,Math.floor(bottom-top)-($('#toast-bell').hidden?0:40));
    dock.style.setProperty('--notice-room',room+'px');
    const box=$('#toasts'), list=[...box.querySelectorAll('.toast:not([data-gone])')];
    let toggle=$('#toast-more');
    if (!toggle && list.length<2) return;
    if (!toggle) {
      toggle=document.createElement('button');
      toggle.id='toast-more'; toggle.className='btn small';
      toggle.setAttribute('aria-controls','toasts');
      toggle.onclick=()=>setNoticeList(!box.classList.contains('review'));
      dock.appendChild(toggle);
    }
    const compact=list.length>1 && (!!back || rect.width<560 || Math.min(innerHeight*.34,room)<list.length*84);
    if (!compact && box.classList.contains('review')) { setNoticeList(false); return; }
    const expanded=box.classList.contains('review');
    const first=list.filter(e=>e.classList.contains('bad')).at(-1) || list.at(-1);
    for (const e of list) e.classList.toggle('notice-first',e===first);
    box.classList.toggle('compact',compact && !expanded);
    toggle.hidden=!compact || !$('#toast-hist').hidden;
    toggle.setAttribute('aria-expanded',String(expanded));
    if (compact) toggle.textContent=expanded ? T('mapNoticesLess') : T('mapNoticesMore',{n:list.length-1});
  }
  function setNoticeList(show) {
    const box=$('#toasts');
    if (box.classList.contains('review')===show) return;
    box.classList.toggle('review',show);
    for (const e of box.children) e.noticeTimer?.();
    placeDock();
    if (show) box.scrollTop=0;
  }
  window.addEventListener('resize',placeDock);
  if (typeof ResizeObserver==='function' && $('#map-views')) {
    const observer=new ResizeObserver(placeDock);
    observer.observe($('#map-views'));
    observer.observe($('#map'));
  }
  // Erfolge öffnen ihr Fenster nur noch auf Wunsch: Knopf in der Kurzmeldung bzw. im Lagezentrum
  UI.replay = new Map(); let replayN = 0;
  function replayAct(fn, icon) { const id = ++replayN; UI.replay.set(id, fn); if (UI.replay.size > 60) UI.replay.delete(UI.replay.keys().next().value); return { action: 'replay', id, icon: icon || 'next' }; }
  function dismissToast(el) {
    if (!el || el.dataset.gone) return;
    el.dataset.gone = 1; clearTimeout(el._t); el.classList.add('out');
    setTimeout(() => { el.remove(); placeDock(); }, 450);
    if ($('#toast-more')) placeDock();
  }
  function toast(text, kind, icon, act) {
    if (UI.notes && !UI.acting) { if (!UI.notes.some(n => n.text === text)) UI.notes.push({ text, kind: kind || '', icon, act }); return; }
    const box = $('#toasts'); if (!box) return;
    if ([...box.children].some(x => !x.dataset.gone && x.dataset.text === text)) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.dataset.text = text;
    const ab = act ? `<button class="t-act" data-action="${act.action}" data-id="${act.id}" ${tip(T('trShow'))}>${I(act.icon || 'next')}</button>` : '<span></span>';
    el.innerHTML = `<span class="t-ico">${I(icon || 'event')}</span><span class="t-txt">${esc(text)}</span>${ab}<button class="t-x" data-action="toast-close" ${tip(T('close'))}>${I('close')}</button><i class="t-bar"></i>`;
    // Der Hinweis „Ziel wählen“ verschwindet, sobald der Befehl angenommen oder abgebrochen ist
    if (text === T('setDestHint')) el.dataset.hint = 'dest';
    const ms = Math.min(12000, 6500 + text.length * 50);
    el.style.setProperty('--dur', ms + 'ms');
    let left = ms, t0 = 0;
    el.noticeTimer = () => {
      if (el.dataset.gone) return;
      const paused=box.classList.contains('review') || el.matches(':hover');
      if (paused && el._t) {
        clearTimeout(el._t); el._t=null;
        left=Math.max(800,left-(Date.now()-t0));
      } else if (!paused && !el._t) {
        t0=Date.now(); el._t=setTimeout(()=>dismissToast(el),left);
      }
      el.classList.toggle('paused',paused);
    };
    el.addEventListener('mouseenter',el.noticeTimer);
    el.addEventListener('mouseleave',el.noticeTimer);
    box.appendChild(el);
    el.noticeTimer();
    const live = [...box.children].filter(x => !x.dataset.gone);
    while (live.length > TOAST_MAX) dismissToast(live.shift());
    placeDock();
    box.scrollTop=box.scrollHeight;
  }
  function bar(frac, cls) { return `<span class="bar ${cls || ''}"><i style="width:${Math.max(0, Math.min(100, frac * 100))}%"></i></span>`; }
  const rewardHtml = r => Object.entries(r).map(([k, v]) => `<span class="res ${k === 'credits' ? 'cr' : k === 'research' ? 'resr' : k}">${I(k === 'credits' ? 'credits' : k)}+${v}</span>`).join('');

  // ---------- Menüleiste ----------
  function supremacyText(s) {
    const run = s.supremacy;
    if (!run) return '';
    const left = G.SUPREMACY.turns - run.held;
    return T(left === 1 ? 'supremacyLast' : 'supremacyStatus', {
      who: s.factions[run.leader].name, n: run.held, total: G.SUPREMACY.turns, left
    });
  }
  function finalPhaseNotes(s, msgs) {
    const out = [];
    for (const m of msgs) if (m.key === 'msgSupremacyLost')
      out.push({ text: messageText(s, m), kind: 'warn', icon: 'goal' });
    if (s.supremacy) {
      const mine = s.supremacy.leader === 0;
      out.push({ text: supremacyText(s) + ' ' + T(mine ? 'supremacyHold' : 'supremacyContest'), kind: mine ? 'gold' : 'bad', icon: 'goal' });
    }
    for (const m of msgs) if (m.key === 'msgInvadeWin') {
      const pl = s.planets[m.planetId];
      if (pl && pl.owner === 0 && pl.conqueredTurn === s.turn - 1 && pl.morale < G.HYPNOSIS_MORALE)
        out.push({ text: T('occupationRisk', { planet: pl.name }), kind: 'warn', icon: 'shield', act: { action: 'colony-go', id: pl.id } });
    }
    return out;
  }
  function researchPercent(points,cost) {
    return `<span class="rs-percent">${Math.max(0,Math.min(100,Math.floor(points * 100 / cost)))} %</span>`;
  }
  function updateTurnButton() {
    const btn = $('#btn-end-turn');
    if (!btn) return;
    btn.disabled = !!ST.Main?.turnRunning;
    const r = ST.Render.R;
    const key = btn.disabled ? 'turnBusy' : r.routeDraft ? 'turnRoute' :
      r.destMode ? 'turnTarget' : pendingMessage() ? 'turnMessage' :
      UI.seqWait.length ? 'turnReports' : 'btnEndTurn';
    const label = btn.querySelector('[data-t]');
    label.dataset.t = key;
    label.textContent = btn.title = T(key);
    btn.classList.toggle('pending', !btn.disabled && key !== 'btnEndTurn');
  }
  function renderTopbar() {
    updateTurnButton();
    $('#btn-menu').classList.toggle('save-error', failedAuto.has(UI.state));
    const s = UI.state, f = s.factions[0];
    const t = G.factionTotals(s, 0);
    const r = f.research;
    const cost = r.current ? D.techCost(G.lvl(f, r.current)) : 0;
    const net = t.credits - t.upkeep;
    const attnList = ST.Attention.all(s);
    const rk = ST.Progress.rankInfo(s, 0);
    const canResearch = D.TECH_BRANCHES.some(b => G.lvl(f, b) < D.TECH_MAX);
    const turnsRes = r.current ? Math.max(1, Math.ceil((cost - r.progress) / Math.max(0.1, t.research))) : 0;
    const researchTip = r.current ? T('tipResearch', { n: fmt(t.research, 1), t: turnsRes })
      : T(canResearch ? 'noResearch' : 'tipResearchComplete');
    const run = s.supremacy;
    const rankTip = T('tipRank', { score: rk.score, next: rk.next || '–', bonus: Math.round(ST.Progress.RANK_BONUS * 100 * rk.rank) });
    $('#res-bar').innerHTML = `
      <div class="stat turn" ${tip(s.settings.goal === 'conquest' ? T('tipTurnNoLimit', { n: s.turn }) : T('tipTurn', { n: s.turn, max: s.settings.turnLimit }))}><span class="lbl">${T('turn')}</span><b>${s.turn}</b></div>
      <div class="stat" ${tip(T('tipCredits', { tax: fmt(t.credits - t.trade, 1), trade: fmt(t.trade, 1), upkeep: fmt(t.upkeep, 1), net: fmt(net, 1) }))}>${I('credits', 'cr')}<b>${fmt(f.credits)}</b><span class="cr-flow"><small class="pos">+${fmt(t.credits, 1)}</small><small class="neg">−${fmt(t.upkeep, 1)}</small></span><small class="cr-net ${net < 0 ? 'neg' : 'pos'}">= ${net >= 0 ? '+' : ''}${fmt(net, 1)}</small></div>
      <div class="stat" ${tip(T('tipOre', { n: fmt(t.ore, 1) }) + '<br>' + T('tipStoreAll'))}>${I('ore', 'ore')}<b>${fmt(f.ore)}</b><small class="pos">+${fmt(t.ore, 1)}</small></div>
      <div class="stat" ${tip(T('tipCrystal', { n: fmt(t.crystal, 1) }) + '<br>' + T('tipStoreAll'))}>${I('crystal', 'crystal')}<b>${fmt(f.crystal)}</b><small class="pos">+${fmt(t.crystal, 1)}</small></div>
      <div class="stat" ${tip(T('tipPop', { n: fmt(t.pop, 1), p: t.planets }))}>${I('pop', 'popc')}<b>${fmt(t.pop, 1)}</b><small>${T('mio')}</small></div>
      <div class="stat research-stat" data-action="open-research" ${tip(researchTip + (r.current && t.labCost ? '<br>' + T('tipLabFocusCost', { n: fmt(t.labCost, 1) }) : ''))}>
        ${I(r.current || 'research', 'resc')}<span class="rs-name">${r.current ? T('t_' + r.current) + ' ' + (G.lvl(f, r.current) + 1) : (canResearch ? '–' : T('maxLevel'))}</span>
        ${bar(cost ? r.progress / cost : (canResearch ? 0 : 1))}${cost ? researchPercent(r.progress,cost) : ''}</div>${labStat(f)}
      <div class="stat research-stat rank-stat" id="rank-box" data-action="open-goals" ${tip(run ? esc(supremacyText(s)) + '<br>' + rankTip : rankTip)}>
        ${I(run ? 'goal' : 'rank', 'rankc')}<span class="rs-name">${run ? `<span class="${run.leader === 0 ? 'pos' : 'neg'}">${T(run.leader === 0 ? 'supremacyUs' : 'supremacyThem')} ${run.held}/${G.SUPREMACY.turns}</span>` : T('rank_' + rk.rank)}</span>
        ${bar(run ? run.held / G.SUPREMACY.turns : rk.frac, 'gold')}</div>`;
    const unread = unreadCount(s);

    const mu = mailUnread(s), mImp = (s.mail || []).some(m => !m.read && m.prio > 1);
    const bm = $('#btn-messages');
    bm.dataset.count = mu ? (mu > 99 ? '99+' : mu) : ''; bm.classList.toggle('pulse', mu > 0); bm.classList.toggle('imp', mImp);
    bm.dataset.tip = T('tipComm', { m: mu, l: unread });
    paintBell();
    const props = s.proposals.filter(p => p.to === 0).length;
    $('#btn-diplomacy').dataset.count = props || '';
    // Offene Chronik-Punkte: Mission, Aufträge, Gerüchte
    const chrM = ST.Story && ST.Story.openMission(s) ? 1 : 0;
    const chrT = ST.Ithran ? ST.Ithran.openTasks(s).length : 0;
    const chrR = s.ithran ? s.ithran.rumors.filter(r => r.done == null && !r.expired).length : 0;
    const chrN = chrM + chrT + chrR;
    $('#btn-chronicle').dataset.count = chrN || '';
    $('#btn-chronicle').dataset.tip = chrN ? T('tipChrOpen', { m: chrM, t: chrT, r: chrR }) : T('bkTitle');
    // Was wartet auf den Spieler? Deutlich neben dem Zug-Knopf
    const noRes = !r.current && canResearch;
    const groups = attnList.groups;
    const hint = (group, icon, label, description) => {
      const n = groups[group].length;
      if (!n) return '';
      const title = T(label), help = T(description);
      return `<button class="attn ${group}" data-action="next-idle" data-group="${group}" aria-label="${esc(title + ' ' + n + '. ' + help)}" ${tip(help)}>${I(icon)}<span>${title}</span><b>${n}</b></button>`;
    };
    $('#idle-hint').innerHTML = hint('critical', 'event', 'attnCritical', 'attnCriticalTip')
      + hint('warning', 'info', 'attnWarning', 'attnWarningTip')
      + hint('idleOnly', 'industry', 'attnIdle', canPlan(s) ? 'attnIdleTip' : 'attnBuildTip')
      + (noRes ? `<button class="attn" data-action="open-research" aria-label="${esc(T('noResearch'))}" ${tip(T('noResearch'))}>${I('research')}<span>${T('noResearch')}</span></button>` : '');
    $('#idle-hint').style.display = attnList.length || noRes ? '' : 'none';
    $('.research-stat') && $('.research-stat').classList.toggle('attn-stat', noRes);
    fitTopbar();
  }

  // Kolben in der oberen Leiste: Anzahl laufender Erfindungen, Balken der weitesten
  function labStat(f) {
    const lab = G.labList(f);
    if (!lab.length) return '';
    lab.sort((a, b) => (b.focus - a.focus) || (a.eta - b.eta));
    const near = lab.some(x => x.eta <= 1);
    const lines = lab.map(x => `${x.focus ? '★ ' : ''}${unlockName(x)}: ${Math.round(x.prog * 100)} % · ${labEta(x)}`).join('<br>');
    const wait = G.labList(f, true).filter(x => x.state === 'queue').length;
    return `<div class="stat lab-stat ${near ? 'near' : ''}" data-action="open-research" ${tip('<b>' + T('labTitle') + '</b><br>' + lines + (wait ? '<br>' + T('labWaitingN', { n: wait }) : '') + '<br><span class="sub">' + T('labTipClick') + '</span>')}>${I('flask', 'labc')}<b>${lab.length}${wait ? `<small>+${wait}</small>` : ''}</b>${bar(Math.max(...lab.map(x => x.prog)))}</div>`;
  }

  // ---------- Seitenleiste ----------
  function renderSide() {
    ST.StrategyMap.invalidate();
    const s = UI.state, v = UI.view;
    const draft = ST.Render.R.routeDraft;
    if (draft?.panel) {
      const side = $('#side');
      if (!side.contains(draft.panel)) side.replaceChildren(draft.panel);
      collectCanvases();
      return;
    }
    let html = '';
    if (!v) html = overviewPanel(s);
    else if (v.type === 'situation') html = ST.Situation.panel(s);
    else if (v.type === 'system') html = systemPanel(s, s.systems[v.id]);
    else if (v.type === 'planet') html = planetPanel(s, s.planets[v.id]);
    else if (v.type === 'fleet') {
      const fl = s.fleets.find(f => f.id === v.id);
      html = fl ? fleetPanel(s, fl) : overviewPanel(s);
    }
    const side = $('#side');
    const key = v ? v.type + v.id + (v.type === 'planet' ? UI.planetTab || '' : '') : 'overview';
    const scroll = side.dataset.key === key ? side.scrollTop : 0;
    side.innerHTML = html;
    const defense = side.querySelector('#df-panel');
    if (defense) ST.Defense.mount(defense,s,v.id);
    const supply = side.querySelector('#tr-panel');
    if (supply) ST.Supply.mount(supply,s,s.systems[v.id]);
    const expansion = side.querySelector('#xp-panel');
    if (expansion) ST.Expansion.mount(expansion, s, s.systems[v.id]);
    side.dataset.key = key;
    side.scrollTop = scroll;
    collectCanvases();
    ST.Tutorial && ST.Tutorial.update();
  }
  // Der Browser berücksichtigt auch die Ausschnitte verschachtelter Scrollbereiche.
  // Nur eine sichtbare Fläche zählt, keine bloße Berührung an der Kante.
  let observedPortraits = new Set();
  const portraitObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio > 0 && observedPortraits.has(target)) UI.visiblePortraits.add(target);
      else UI.visiblePortraits.delete(target);
    }
  }, { threshold: 0.000001 }) : null;

  function collectPortraits() {
    const next = new Set(document.querySelectorAll('canvas.portrait'));
    if (!portraitObserver) {
      UI.visiblePortraits = next;
      return;
    }
    // Bestehende Bilder beim Öffnen eines Fensters weiterzeichnen. Späte Meldungen
    // für bereits ersetzte Bilder dürfen sie nicht wieder in die Schleife aufnehmen.
    for (const c of observedPortraits) {
      if (next.has(c)) continue;
      portraitObserver.unobserve(c);
      UI.visiblePortraits.delete(c);
    }
    for (const c of next) if (!observedPortraits.has(c)) portraitObserver.observe(c);
    observedPortraits = next;
  }

  function collectCanvases() {
    collectPortraits();
    UI.faces = [...document.querySelectorAll('canvas.face')];
    UI.scenes = [...document.querySelectorAll('canvas.scene')];
    UI.planetViews = [...document.querySelectorAll('canvas.planet-view')];
  }

  function canPlan(s) {
    return !ST.HomeUI?.guideOn() || !!s.guide?.menus?.empire || !!s.factions[0].launched;
  }

  function waitingCard(s) {
    const list = ST.Attention.all(s);
    const f = s.factions[0];
    const noRes = !f.research.current && D.TECH_BRANCHES.some(b => G.lvl(f, b) < D.TECH_MAX);
    if (!list.length && !noRes) return '';
    const MAX = 8;
    const idle = list.length > MAX && canPlan(s) ? list.groups.idleOnly.length : 0;
    const visible = idle ? list.groups.critical.concat(list.groups.warning) : list;
    const more = visible.length - MAX;
    return `<div class="card waiting-card"><div class="card-head">${I('info')}<h3>${T('waitingTitle')}</h3>${list.length ? `<span class="count">${list.length}</span>` : ''}</div>
      ${noRes ? `<div class="wait-row" data-action="open-research">${I('research')}<span class="grow">${T('noResearch')}</span><span class="link">${T('choose')}</span></div>` : ''}
      ${visible.slice(0, MAX).map(({ pl, issues }) => {
        const top = issues[0];
        return `<div class="wait-row ${top.lvl}" data-action="select-planet" data-id="${pl.id}" data-tab="${top.id === 'idle' ? 'build' : 'overview'}"><canvas class="portrait mini" width="26" height="26" data-planet="${pl.id}"></canvas>
          <span class="grow ellipsis"><b>${esc(pl.name)}</b> <span class="sub ${top.lvl === 'crit' ? 'neg' : ''}">${issueLabel(top)}</span></span>${issueIcons(s, pl, issues)}${fixButton(s, pl, top, true)}</div>`;
      }).join('')}
      ${more > 0 ? `<div class="wait-more sub">${T('attnMore', { n: more })}</div>` : ''}
      ${idle ? `<button class="wait-idle" data-action="next-idle" data-group="idleOnly" ${tip(T('attnIdleTip'))}>${I('industry')}${T('attnIdle')} <b>${idle}</b>${I('next')}</button>` : ''}</div>`;
  }

  // ---------- Handlungsbedarf je Planet ----------
  function issueLabel(x) { return T('at_' + x.id + (x.threat ? '_threat' : ''), { n: fmt(x.n || 0, x.id === 'food' ? 1 : 0) }); }
  function tipText(pl, x) {
    if (x.id === 'damage') return T('atTip_damage', { list: x.dmg.map(b => T('b_' + b)).join(', '), m: x.turns, c: fmt(x.repair.cost) });
    return T('atTip_' + x.id + (x.threat ? '_threat' : ''), { n: fmt(x.n || 0, 1) });
  }
  function issueTip(s, pl, x) {
    const fixName = x.fix ? T('b_' + x.fix.b) : '';
    const req = x.fix && x.fix.locked && x.fix.opt.req ? Object.entries(x.fix.opt.req).map(([k, v]) => `${T('t_' + k)} ${v}`).join(', ') : '';
    let t = `<b>${issueLabel(x)}</b><br>` + tipText(pl, x);
    if (x.fix && !x.fix.locked) t += '<br>' + T('atHelp', { b: fixName });
    else if (x.fix && x.fix.locked) t += '<br>' + T('atLocked', { b: fixName, req });
    return t;
  }
  function issueIcons(s, pl, issues, max) {
    max = max || 3;
    return `<span class="iss-icons">${issues.slice(0, max).map(x => `<span class="iss ${x.lvl}" ${tip(issueTip(s, pl, x))}>${I(x.icon)}</span>`).join('')}${issues.length > max ? `<span class="iss more">+${issues.length - max}</span>` : ''}</span>`;
  }
  // Ein-Klick-Lösung: passendes Gebäude direkt in die Bauliste
  function fixButton(s, pl, x, small) {
    if (x.id === 'idle') return `<button class="btn small" data-action="select-planet" data-id="${pl.id}" data-tab="build">${T('giveOrder')}</button>`;
    if (x.id === 'damage') return repairButton(pl, x.repair, small);
    if (!x.fix || x.fix.locked) return '';
    const o = x.fix.opt;
    return `<button class="btn small ${x.lvl === 'crit' ? 'primary' : ''}" data-action="build" data-id="${pl.id}" data-b="${x.fix.b}" ${o.affordable ? '' : 'disabled'} ${tip(T('atBuildTip', { b: ST.bName(x.fix.b, o.target), l: o.target }) + (o.affordable ? '' : '<br>' + T('tooExpensive')))}>${I(x.fix.b)}${small ? '' : ' ' + T('b_' + x.fix.b)}</button>`;
  }
  // Was ein beschädigtes Gebäude gerade kostet: Vergleich mit dem Planeten, wenn nur dieses Gebäude heil wäre
  function damageLoss(s, pl, b) {
    const dmg = Object.assign({}, pl.dmg); delete dmg[b];
    const ok = Object.assign({}, pl, { dmg });
    const y0 = G.planetYield(s, pl), y1 = G.planetYield(s, ok);
    const out = [];
    const add = (icon, label, d, dec) => { if (d > 0.04) out.push(`<span class="neg">${I(icon)} −${fmt(d, dec == null ? 1 : dec)} ${label}</span>`); };
    add('food', T('food'), y1.food - y0.food); add('ore', T('ore'), y1.ore - y0.ore); add('crystal', T('crystal'), y1.crystal - y0.crystal);
    add('industry', T('industry'), y1.industry - y0.industry); add('research', T('research'), y1.research - y0.research); add('credits', T('credits'), y1.credits - y0.credits);
    add('defense', T('defense'), G.maxDef(s, ok) - G.maxDef(s, pl), 0); add('shield', T('shieldLabel'), G.planetShield(s, ok) - G.planetShield(s, pl), 0);
    add('troops', T('troops'), G.planetTroops(s, ok) - G.planetTroops(s, pl)); add('pop', T('pop') + ' max.', G.maxPop(s, ok) - G.maxPop(s, pl));
    add('depot', T('storeCapLbl'), G.storeCap(s, ok) - G.storeCap(s, pl), 0);
    return out.slice(0, 3).join(' ') || `<span class="sub">${T('dmgLossOther')}</span>`;
  }
  // Schadensbericht: jedes beschädigte Gebäude mit Bild, Stufe, Verlust und Restrunden
  function damageList(s, pl, ids) {
    return `<ul class="dmg-list">${ids.filter(b => pl.dmg && pl.dmg[b] > 0).map(b => { const l = G.bl(pl, b); return `<li><canvas class="scene dmg-scene" width="44" height="44" data-scene="${b}" data-ptype="${pl.type}"></canvas>
      <div class="grow"><b>${T('b_' + b)}</b> <span class="sub">${T('dmgLevel', { a: l, b: l - 1 })}</span><div class="dmg-loss">${damageLoss(s, pl, b)}</div></div>
      <span class="dmg-badge" ${tip(T('tipDamagedOne', { n: pl.dmg[b] }))}>${I('repair')} ${T('turnsN', { n: pl.dmg[b] })}</span></li>`; }).join('')}</ul>`;
  }
  // Schadensmeldung im Szenenfenster nach einem Angriff (nur solange noch etwas beschädigt ist)
  function damageBox(s, pl, hit) {
    const dmg = G.damaged(pl);
    if (!hit || !hit.length || !dmg.length || pl.owner !== 0) return '';
    const cost = G.repairCost(s, pl), show = hit.filter(b => dmg.includes(b)).concat(dmg.filter(b => !hit.includes(b)));
    return `<div class="why-box warn dmg-box"><div class="grow"><div class="dmg-head"><b>${T('mDmgTitle', { n: dmg.length })}</b>${repairButton(pl, { cost, affordable: s.factions[0].credits >= cost })}</div>
      ${damageList(s, pl, show)}<p class="sub">${T('mDmgText', { m: Math.max(...dmg.map(b => pl.dmg[b])) })}</p></div></div>`;
  }
  // Sofort reparieren: alle beschädigten Gebäude des Planeten gegen Credits
  function repairButton(pl, r, small) {
    return `<button class="btn small" data-action="repair" data-id="${pl.id}" ${r.affordable ? '' : 'disabled'} ${tip(T('repairTip', { c: fmt(r.cost) }) + (r.affordable ? '' : '<br>' + T('tooExpensive')))}>${I('repair')}${small ? '' : ' ' + T('repairNow', { c: fmt(r.cost) })}</button>`;
  }
  // Banner in der Planetenansicht: alle Punkte mit Erklärung und Knopf
  function issueBanner(s, pl) {
    const iss = ST.Attention.of(s, pl).filter(x => x.id !== 'idle');
    if (!iss.length) return '';
    return `<div class="iss-banner">${iss.map(x => `<div class="iss-line ${x.lvl}"><span class="iss ${x.lvl}">${I(x.icon)}</span><div class="grow"><b>${issueLabel(x)}</b><div class="sub">${tipText(pl, x)}${x.fix && x.fix.locked ? ' ' + T('atLocked', { b: T('b_' + x.fix.b), req: Object.entries(x.fix.opt.req || {}).map(([k, v]) => `${T('t_' + k)} ${v}`).join(', ') }) : ''}</div></div>${fixButton(s, pl, x)}</div>`).join('')}</div>`;
  }

  function goalsCard(s) {
    // Solange der Pfad „Nächster Schritt“ läuft, zeigt er das nächste Ziel; danach eine Zeile zum Auftragsbuch
    if (ST.Path && !ST.Path.finished(s.factions[0])) return '';
    const c = bookCounts(s);
    return `<button class="bk-line" data-action="open-book" data-tab="goals">${I('rank')}<b class="grow ellipsis">${T('bkGoals')}</b><span class="sub">${T('bkMsN', { n: c.ms, m: c.msN })}</span>${I('next')}</button>`;
  }
  function overviewPanel(s) {
    const att = ST.Attention.all(s).byId;
    const sc = p => (att[p.id] || []).reduce((a, x) => a + (x.lvl === 'crit' ? 10 : 1), 0);
    const mine = s.planets.filter(p => p.owner === 0).sort((a, b) => sc(b) - sc(a) || b.pop - a.pop);
    const fleets = s.fleets.filter(f => f.owner === 0);
    const me = s.factions[0];
    return `<div class="panel">
      <div class="empire-head">${face(me, 64)}<div class="grow"><h2>${esc(me.name)}</h2><div class="sub">${T('rank_' + (me.rank || 0))} · ${T('stat_score')} ${G.score(s, 0)}</div></div></div>
      ${waitingCard(s)}
      ${goalsCard(s)}
      <h3>${I('planets')} ${T('planetList')} <span class="count">${mine.length}</span></h3>
      <ul class="list">${mine.map(p => planetRow(s, p)).join('')}</ul>
      <h3>${I('fleet')} ${T('fleets')} <span class="count">${fleets.length}</span></h3>
      <ul class="list">${fleets.map(fl => fleetRow(s, fl)).join('') || `<li class="empty">${T('none')}</li>`}</ul>
    </div>`;
  }
  function planetRow(s, p) {
    const q = G.laneHead(p, 0) || p.queue[0];
    const mineP = p.owner === 0;
    let right = '';
    if (mineP) {
      const y = G.planetYield(s, p);
      const iss = ST.Attention.of(s, p).filter(x => x.id !== 'idle');
      right = `<div class="row-right">${iss.length ? issueIcons(s, p, iss) : ''}${q ? `<span class="q-chip">${esc(itemName(q))}</span>` : `<span class="q-chip warn">${T('idle')}</span>`}<span class="sub">${I('industry')}${fmt(y.industry, 1)}</span></div>`;
    } else if (p.owner != null) right = `<div class="row-right">${factionChip(s, p.owner)}</div>`;
    else right = `<div class="row-right"><span class="sub ${G.canColonize(s, 0, p) ? 'pos' : ''}">${G.canColonize(s, 0, p) ? T('colonizable') : T('free')}</span></div>`;
    const lvl = mineP ? (ST.Attention.of(s, p)[0] || {}).lvl : null;
    return `<li class="row clickable ${lvl ? 'needs ' + lvl : ''}" data-action="select-planet" data-id="${p.id}">
      <canvas class="portrait mini" width="30" height="30" data-planet="${p.id}"></canvas>
      <div class="grow ellipsis"><b>${esc(p.name)}</b>${p.home ? ` <span class="tag">${T('homeworld')}</span>` : ''}${p.ruin && p.ruin.stage < 3 ? ` <span class="tag ruin-tag">${I('ruin')} ${T('ruinShort')}</span>` : ''}
        <div class="sub">${T('planetType_' + p.type)} · ${p.owner != null ? T('popVal', { n: fmt(p.pop, 1) }) : T('size') + ' ' + p.size}</div></div>
      ${right}</li>`;
  }
  function itemName(q) { return q.kind === 'building' ? (q.id === 'shipyard' ? ST.bName(q.id, q.level) : `${T('b_' + q.id)} ${q.level}`) : q.kind === 'wonder' ? T('w_' + q.id) : q.kind === 'dig' ? T('digItem', { n: q.level }) : q.kind === 'chamber' ? T('chamberItem', { n: q.level }) : q.kind === 'tier' ? T('tierItem', { name: T('tierName' + q.level) }) : q.kind === 'project' ? T('pj_' + q.id) : T('s_' + q.id) + (q.load === 'full' ? ' · ' + T('loadFull') : ''); }
  // Kennzeichen eines Planeten: reich/arm, Neutronenstern, Kunstwelt, Seuche
  function planetTags(s, pl) {
    const t = [];
    if (pl.rich > 0) t.push(`<span class="tag rich" ${tip(T('tipRich'))}>${I('crystal')} ${T('richWorld')}</span>`);
    if (pl.rich < 0) t.push(`<span class="tag poor" ${tip(T('tipPoor'))}>${I('ore')} ${T('poorWorld')}</span>`);
    if (G.isNeutron(s, pl)) t.push(`<span class="tag neutron" ${tip(T('tipNeutron'))}>${I('star')} ${T('neutronStar')}</span>`);
    if (pl.artificial) t.push(`<span class="tag" ${tip(T('tipArtificial'))}>${I('planetary')} ${T('artificialWorld')}</span>`);
    if (pl.terraformed) t.push(`<span class="tag" ${tip(T('tipTerraformed'))}>${I('planets')} ${T('terraformedTag')}</span>`);
    for (const id of Object.keys(pl.done || {})) if (D.PROJECTS[id]) t.push(`<span class="tag done-proj" ${tip(T('pjd_' + id))}>${I(PROJ_ICON[id] || 'planetary')} ${T('pj_' + id)}</span>`);
    if (pl.quarantine > 0) t.push(`<span class="tag poor" ${tip(T('tipQuarantine', { n: pl.quarantine }))}>${I('event')} ${T('quarantineTag')}</span>`);
    if (pl.drill > 0) t.push(`<span class="tag poor" ${tip(T('tipDrill', { n: pl.drill }))}>${I('ore')} ${T('drillTag')}</span>`);
    if (pl.settle > 0) t.push(`<span class="tag" ${tip(T('tipSettle', { n: pl.settle }))}>${I('event')} ${T('settleTag')}</span>`);
    if (pl.plague > 0) t.push(`<span class="tag poor" ${tip(T('tipPlague', { n: pl.plague }))}>${I('event')} ${T('plagueTag')}</span>`);
    const dmg = G.damaged(pl);
    if (dmg.length) t.push(`<span class="tag poor" ${tip(T('tipDamaged', { list: dmg.map(b => `${T('b_' + b)} (${T('turnsN', { n: pl.dmg[b] })})`).join(', ') }))}>${I('repair')} ${T('damagedTag', { n: dmg.length })}</span>`);
    return t.length ? `<div class="pl-tags">${t.join('')}</div>` : '';
  }
  const PROJ_ICON = { missiles: 'missile', terraform: 'planets', extend: 'planetary', probe: 'probe', fortress: 'fortress', deepcore: 'deepcore', orbitalcity: 'orbitalcity', paradise: 'paradise', ecumenopolis: 'ecumenopolis', dyson: 'dyson' };
  function projectRow(s, pl, id) {
    const o = G.projectOption(s, pl, id);
    const f = s.factions[0];
    let info = '';
    if (id === 'missiles') info = T('missilesHave', { n: pl.missiles || 0, m: G.maxMissiles(s, pl) });
    if (id === 'terraform') info = D.TERRAFORM[pl.type] ? T('terraformTo', { a: T('planetType_' + pl.type), b: T('planetType_' + D.TERRAFORM[pl.type]) }) : T('terraformNone');
    if (id === 'extend') info = pl.size < D.MAX_SIZE ? T('extendTo', { a: pl.size, b: pl.size + 1 }) : T('extendMax');
    const pdef = D.PROJECTS[id], isDone = pdef.once && pl.done && pl.done[id] != null;
    if (pdef.types && !pdef.types.includes(pl.type)) info = T('projTypeOnly', { types: pdef.types.map(t => T('planetTypePl_' + t)).join(', ') });
    if (isDone) info = T('projDoneSince', { n: pl.done[id] });
    let action;
    if (!o.reqOk) { const def = D.PROJECTS[id]; const ist = def.req && G.reqMet(f, def.req) && !G.invented(f, 'project', id); action = ist ? labBadge(f, 'project', id) : `<span class="badge-lock" ${tip(T('requires', { req: reqText(def.req) }))}>${I('lock')} ${reqText(def.req)}</span>`; }
    else if (isDone) action = `<span class="tag pos">${I('check')} ${T('projDone')}</span>`;
    else if (o.queued && id !== 'missiles') action = `<span class="tag">${T('inQueue')}</span>`;
    else action = `<button class="btn small fixed" data-action="build-project" data-id="${pl.id}" data-p="${id}" ${o.possible && o.affordable ? '' : 'disabled'}>${T('build')}</button>`;
    return `<li class="b-row ${o.reqOk ? '' : 'locked'}"><span class="proj-ico">${I(PROJ_ICON[id])}</span>
      <div class="grow"><div class="b-top"><b>${T('pj_' + id)}</b></div><div class="sub">${T('pjd_' + id)}</div><div class="effect">${info}</div>
        ${o.reqOk && o.possible ? `<div class="cost">${costHtml(o.cost, f, pl)}</div>` : ''}</div><div class="b-act">${action}</div></li>`;
  }
  function fleetRow(s, fl) {
    const count = G.fleetShipCount(fl);
    const where = fl.dest != null ? T('inTransit', { name: s.systems[fl.dest].name }) : T('inSystem', { name: s.systems[fl.systemId].name });
    return `<li class="row clickable" data-action="select-fleet" data-id="${fl.id}">
      <canvas class="ship-ico" width="40" height="28" data-ship="${mainClass(fl)}" data-color="${s.factions[fl.owner].color}"></canvas>
      <div class="grow ellipsis"><b>${esc(fl.owner === 0 ? fl.name : T('foreignFleet'))}</b><div class="sub ellipsis">${esc(where)}</div></div>
      <div class="row-right"><span class="sub">${count} ${T(count === 1 ? 'shipShort' : 'shipsShort')}</span><span class="sub">${I('sword')}${fmt(G.fleetPower(s, fl))}</span></div></li>`;
  }
  function mainClass(fl) { let best = null; for (const c of D.SHIP_ORDER) if (fl.ships[c] && (!best || D.SHIPS[c].size + (D.SHIPS[c].civil ? 0 : 0.5) >= D.SHIPS[best].size + (D.SHIPS[best].civil ? 0 : 0.5))) best = c; return best || 'fighter'; }

  // Wächter im System und eigene Kampfflotte vor Ort: Angriff befehlen oder zurücknehmen
  function grdSide(s, sys) {
    const mo = ST.Story && ST.Story.openMission(s);
    if (!mo || mo.id !== 'guardian' || mo.sysId !== sys.id || !s.fleets.some(fl => fl.owner === 0 && fl.systemId === sys.id && fl.dest == null && G.fleetArmed(fl))) return '';
    const on = mo.order && mo.order[0] != null;
    return `<div class="actions grd-side"><span class="sub ellipsis">${I('ruin')} ${T(on ? 'grdOrdered' : 'grdThere')}</span><button class="btn small ${on ? '' : 'primary'}" data-action="grd-toggle">${I(on ? 'close' : 'weapons')} ${T(on ? 'grdCancel' : 'grdAtk')}</button></div>`;
  }
  function systemPanel(s, sys) {
    const known = G.isExplored(s, 0, sys.id);
    const ownSystems = G.ownedSystems(s, 0);
    const nearest = ownSystems.reduce((m, o) => Math.min(m, G.dist(o, sys)), 1e9);
    const starTxt = `<span class="star-dot star-${sys.star}"></span>${T('star_' + sys.star)}`;
    if (!known) {
      const myFleets = s.fleets.filter(f => f.owner === 0);
      const scouts = myFleets.filter(f => f.ships.scout && f.dest == null);
      const best = myFleets.filter(f => f.dest == null).map(f => ({ f, eta: G.etaTurns(s, f, sys) })).sort((a, b) => a.eta - b.eta)[0];
      const inR = G.inRange(s, 0, sys);
      return `<div class="panel">${sideNav({ action: 'overview', label: T('tabOverview') }, T('unexplored'))}
        <div class="unexplored-hero"><div class="sonar"></div><div><h2>${T('unexplored')}</h2><div class="sub">${starTxt}</div></div></div>
        <p class="lead">${T('unexploredText')}</p>
        <div class="kv">
          <div ${tip(T('tipDistance'))}><span>${T('distance')}</span><b>${fmt(nearest)} ${T('ly')}</b></div>
          <div><span>${T('range')}</span><b class="${inR ? 'pos' : 'warn'}">${inR ? T('inRange') : T('outOfRangeShort')}</b></div>
          ${best ? `<div><span>${T('nearestFleet')}</span><b>${best.eta === 1 ? T('turnsOne') : T('turns', { n: best.eta })}</b></div>` : ''}
        </div>
        ${inR && scouts.length ? `<div class="actions"><button class="btn primary" data-action="send-scout" data-sys="${sys.id}">${I('sensors')} ${T('sendScout')}</button></div>` : ''}
        ${!inR ? `<p class="hint">${I('info')} ${T('rangeHint')}</p>` : ''}
      </div>`;
    }
    const planets = G.visiblePlanets(s, 0, sys);
    const fleets = s.fleets.filter(f => f.systemId === sys.id && (f.owner === 0 || G.isVisible(s, 0, f)));
    const own = fleets.filter(f => f.owner === 0);
    // Nur Flotten ohne Befehl zählen als „noch zu senden“; Flotten mit Ziel werden als angenommen angezeigt
    const idle = own.filter(f => f.dest == null), moving = own.filter(f => f.dest != null);
    return `<div class="panel">${sideNav({ action: 'overview', label: T('tabOverview') }, sys.name)}
      <div class="panel-head"><div><h2>${esc(sys.name)}</h2><div class="sub">${starTxt} · ${T('distance')} ${fmt(nearest)} ${T('ly')}</div>${discLine(s, sys.id) ? `<div class="sub disc-line ellipsis">${I('sensors')} ${discLine(s, sys.id)}</div>` : ''}</div><button class="btn small fixed" data-action="system-view" data-id="${sys.id}" ${tip(T('svOpenTip'))}>${I('planets')} ${T('svOpen')}</button></div>
      ${ST.StrategyMap.shortcuts(s,sys)}
      ${ST.StrategyMap.defense() ? '<section id="df-panel"></section>' : ''}
      ${ST.StrategyMap.economy() && planets.some(p => p.owner === 0) ? '<section id="tr-panel"></section>' : ''}
      ${ST.StrategyMap.expansion() ? ST.Requirements.expansion(s,sys,planets) : ''}
      <p class="hint">${I('info')} ${T('starDesc_' + sys.star)}</p>
      ${storyTip(s, sys) ? `<div class="sys-story">${storyTip(s, sys)}</div>` : ''}${grdSide(s, sys)}
      <h3>${I('planets')} ${T('planets')} <span class="count">${planets.length}</span></h3>
      <ul class="list">${planets.length ? planets.map(p => planetRow(s, p)).join('') : `<li class="empty">${T('noPlanets')}</li>`}</ul>
      <h3>${I('fleet')} ${T('fleetsHere')} <span class="count">${fleets.length}</span></h3>
      <ul class="list">${fleets.map(fl => fleetRow(s, fl)).join('') || `<li class="empty">${T('none')}</li>`}</ul>
      ${moving.length ? `<div class="sent-note">${I('check')}<span>${moving.length === 1 ? T('sentFleetsOne', { name: esc(s.systems[moving[0].dest].name) }) : T('sentFleets', { n: moving.length })}</span></div>` : ''}
      ${idle.length ? `<div class="actions"><button class="btn small primary" data-action="send-all" data-sys="${sys.id}" ${tip(T('tipSendAll'))}>${I('send')} ${idle.length > 1 ? T('sendAllFleets', { n: idle.length }) : moving.length ? T('sendRestFleet') : T('sendFleet')}</button>${idle.length > 1 ? `<button class="btn small" data-action="merge" data-sys="${sys.id}" ${tip(mergeTip(s, sys.id))}>${I('merge')} ${T('merge')}</button>` : ''}</div>` : ''}
    </div>`;
  }

  // Feste Kopfzeile der Seitenleiste: Zurück, Titel, Blättern
  function sideNav(back, title, extra) {
    // Haus-Knopf immer ganz links: springt aus jeder Unteransicht zur Planetenübersicht (auch Esc)
    const home = `<button class="nav-home" data-action="overview" ${tip(T('navHomeTip'))}>${I('home')}</button>`;
    const backBtn = back.action === 'overview' ? '' : `<button class="nav-back" data-action="${back.action}" ${back.id != null ? `data-id="${back.id}"` : ''} ${tip(back.label)}>${I('back')}<span class="ellipsis">${esc(back.label)}</span></button>`;
    return `<div class="side-nav">${home}${backBtn}
      <b class="nav-title ellipsis">${esc(title)}</b>${extra || ''}</div>`;
  }
  function planetNavExtra(s, pl) {
    const mine = s.planets.filter(p => p.owner === 0);
    if (pl.owner !== 0 || mine.length < 2) return '';
    const i = mine.indexOf(pl);
    const prev = mine[(i - 1 + mine.length) % mine.length], next = mine[(i + 1) % mine.length];
    return `<span class="nav-step"><button class="icon-btn" data-action="select-planet" data-id="${prev.id}" ${tip(esc(prev.name))}>‹</button><span class="sub">${i + 1}/${mine.length}</span><button class="icon-btn" data-action="select-planet" data-id="${next.id}" ${tip(esc(next.name))}>›</button></span>`;
  }
  // Kompakte Draufsicht des Sternsystems: alle bekannten Planeten nebeneinander, der aktuelle hervorgehoben
  function systemStrip(s, pl) {
    const sys = s.systems[pl.systemId];
    const list = G.visiblePlanets(s, 0, sys);
    if (list.length < 2) return '';
    const star = (D.STAR_TYPES.find(x => x.id === sys.star) || {}).color || '#ffd27a';
    return `<div class="sys-strip"><button class="sys-star sv-open" data-action="system-view" data-id="${sys.id}" style="--c:${star}" ${tip(`<b>${esc(sys.name)}</b><br>${T('svOpenTip')}`)}></button>${list.map(p => {
      const d = Math.round(18 + p.size * 2.6), col = p.owner != null ? s.factions[p.owner].color : 'transparent';
      return `<button class="sys-pl ${p === pl ? 'on' : ''}" data-action="select-planet" data-id="${p.id}" style="--o:${col}" ${tip(`<b>${esc(p.name)}</b><br>${T('planetType_' + p.type)}${p.owner != null ? ' · ' + esc(s.factions[p.owner].name) : ''}`)}>
        <canvas class="portrait" width="${d}" height="${d}" data-planet="${p.id}"></canvas><span class="ellipsis">${esc(p.name)}</span>${p.owner === 0 && !p.queue.length ? '<i class="dot-badge"></i>' : ''}</button>`;
    }).join('')}</div>`;
  }
  function planetTabs(pl) {
    const tab = UI.planetTab || 'overview';
    const idle = !pl.queue.length;
    const t = (id, icon, label, badge) => `<button class="ptab ${tab === id ? 'on' : ''}" data-action="planet-tab" data-tab="${id}">${I(icon)} ${label}${badge ? `<i class="dot-badge"></i>` : ''}</button>`;
    return `<div class="ptabs">${t('overview', 'planets', T('tabPlanet'))}${t('build', 'factory', T('tabBuild'), idle)}${t('ships', 'shipyard', T('tabShips'))}</div>`;
  }

  // ---------- Planet ----------
  function planetHead(s, pl) {
    const sys = s.systems[pl.systemId];
    return `<div class="planet-head">
      <canvas class="portrait big" width="120" height="120" data-planet="${pl.id}"></canvas>
      <div class="grow"><h2 class="ellipsis">${esc(pl.name)}</h2>
        <div class="sub">${T('planetType_' + pl.type)} · ${T('size')} ${pl.size} · ${T('maxPop', { n: fmt(G.maxPop(s, pl), 1) })}</div>
        ${pl.owner != null ? `<div class="owner-line">${factionChip(s, pl.owner)}${pl.home ? `<span class="tag">${T('homeworld')}</span>` : ''}<span class="tag" ${tip(T('tierSubTip', { n: D.tierCap(G.tier(pl)), r: Math.round(D.TIER_ROOM * (G.tier(pl) - 1) * 100) }))}>${I('planets')} ${T('tierName' + G.tier(pl))}</span></div>` : ''}${planetTags(s, pl)}</div></div>
      <p class="hint">${I('info')} ${T('typeDesc_' + pl.type)}</p>`;
  }
  // Feste Kopfleiste eines eigenen Planeten: Zustand und Erträge pro Runde, mit Grenzen und Erklärungen im Tooltip
  function planetStrip(s, pl, y, o) {
    const f = s.factions[0], pc = v => Math.round(v * 100) + '\u00a0%';
    const morale = pl.morale < 30 ? 0.5 : pl.morale < 60 ? 0.85 : 1;
    const cell = (icon, cls, val, cap, tipTxt, extra) => `<div class="ps-cell ${extra || ''}" ${tip(tipTxt)}>${I(icon, cls)}<b>${val}</b><small>${cap}</small></div>`;
    const lim = (v, m) => `${v}<span class="ps-lim">/${m}</span>`;
    const defMax = G.maxDef(s, pl), misMax = G.maxMissiles(s, pl);
    const state = [
      cell('pop', 'popc', lim(fmt(pl.pop, 1), fmt(o.mp, 1)), T('psPop'), T('psTipPop', { p: fmt(pl.pop, 1), m: fmt(o.mp, 1), g: (o.growth >= 0 ? '+' : '') + fmt(o.growth, 2) }), pl.pop >= o.mp - 0.05 ? 'full' : ''),
      cell('morale', '', `<span class="${pl.morale < 30 ? 'neg' : pl.morale < 60 ? 'warn' : 'pos'}">${fmt(pl.morale)}\u00a0%</span>`, T('psMorale'), T('psTipMorale', { m: pc(morale) })),
      cell('defense', '', lim(fmt(pl.def), fmt(defMax)), T('psDef'), T('tipDefense')),
      cell('shield', '', fmt(G.planetShield(s, pl)), T('psShield'), T('tipShield')),
      cell('troops', '', fmt(G.groundDefense(s, pl), 1), T('psTroops'), T('tipTroops')),
      cell('missile', '', lim(pl.missiles || 0, misMax), T('psMissiles'), T('tipMissiles')),
    ].join('');
    const a = pl.alloc;
    G.syncStores(s, f);
    const cap = G.storeCap(s, pl);
    const st = pl.store || { ore: 0, crystal: 0 }, inst = G.tfx(f, 'logistics') > 0 || G.bl(pl, 'spaceport') > 0;
    const yields = [
      cell('food', 'food', `<span class="${o.foodBal < 0 ? 'neg' : 'pos'}">${o.foodBal >= 0 ? '+' : ''}${fmt(o.foodBal, 1)}</span>`, T('food'),
        T('psTipFood', { y: fmt(y.food, 1), need: fmt(y.foodNeed, 1), sup: (o.foodIn >= 0 ? '+' : '') + fmt(o.foodIn, 1), bal: (o.foodBal >= 0 ? '+' : '') + fmt(o.foodBal, 1), w: pc(a.farm) })),
      cell('ore', 'ore', '+' + fmt(y.ore, 1), T('psStore', { n: fmt(st.ore), c: fmt(cap) }), T('psTipMine', { n: fmt(y.ore, 1), w: pc(a.mine), k: T('ore') }) + T('psTipStore', { n: fmt(st.ore), c: fmt(cap), all: fmt(f.ore), inst: T(inst ? 'psInstant' : 'psDelay') }), st.ore >= cap - 0.5 ? 'full' : ''),
      cell('crystal', 'crystal', '+' + fmt(y.crystal, 1), T('psStore', { n: fmt(st.crystal), c: fmt(cap) }), T('psTipMine', { n: fmt(y.crystal, 1), w: pc(a.mine), k: T('crystal') }) + T('psTipStore', { n: fmt(st.crystal), c: fmt(cap), all: fmt(f.crystal), inst: T(inst ? 'psInstant' : 'psDelay') }), st.crystal >= cap - 0.5 ? 'full' : ''),
      cell('industry', 'ind', fmt(y.industry, 1), T('industry'), T('psTipInd', { n: fmt(y.industry, 1), w: pc(a.industry) })),
      cell('research', 'resc', fmt(y.research, 1), T('research'), T('psTipRes', { n: fmt(y.research, 1), w: pc(a.research) })),
      cell('credits', 'cr', '+' + fmt(y.credits, 1), T('psTax'), T('psTipTax', { n: fmt(y.credits, 1), t: pc(f.taxRate) })),
    ].join('');
    return `<div class="planet-strip"><div class="ps-row">${state}</div><div class="ps-row ps-yield"><span class="ps-lbl">${T('psPerTurn')}</span>${yields}</div></div>`;
  }
  function planetPanel(s, pl) {
    if (pl.owner !== 0) return `<div class="panel">${sideNav({ action: 'select-system', id: pl.systemId, label: s.systems[pl.systemId].name }, pl.name)}${systemStrip(s, pl)}${planetHead(s, pl)}${foreignPlanetBody(s, pl)}</div>`;
    const f = s.factions[0];
    const y = G.planetYield(s, pl);
    const foodIn = G.foodSupply(s, 0)[pl.id] || 0;
    const foodBal = y.food - y.foodNeed + foodIn;
    const mp = G.maxPop(s, pl);
    const icons = { farm: 'food', mine: 'ore', industry: 'industry', research: 'research' };
    const allocRows = ['farm', 'mine', 'industry', 'research'].map(k => `
      <div class="slider-row" ${tip(T('tipAlloc_' + k))}><label>${I(icons[k])}${T('alloc_' + k)}</label>
        <input type="range" min="0" max="100" step="1" value="${Math.round(pl.alloc[k] * 100)}" data-action="alloc" data-key="${k}" data-id="${pl.id}">
        <span class="val">${Math.round(pl.alloc[k] * 100)}&nbsp;%</span></div>`).join('');
    const q = pl.queue;
    // Zwei Bauschlangen: Bauwerke und (mit Werft) Schiffe, jede mit eigener Zeitrechnung und eigenem Sofortbau
    const shipQm = 1 + 0.25 * G.ebl(pl, 'dock') + D.yardBonus(G.bl(pl, 'shipyard')).speed + G.focusFx(s, f, 'buildSpeed');
    const laneHtml = lane => {
      let acc = 0;
      const items = q.map((item, i) => ({ item, i })).filter(o => G.laneOf(pl, o.item) === lane);
      const first = items.length ? items[0].i : -1;
      return items.length ? items.map(({ item, i }) => {
        acc += (item.cost.ind - item.progress) / (item.kind === 'ship' ? shipQm : 1);
        const turns = Math.max(1, Math.ceil(acc / Math.max(0.1, y.industry)));
        return `<li class="q-item" data-q-kind="${item.kind}" data-q-id="${item.id}">${I(item.kind === 'building' ? item.id : item.kind === 'wonder' ? 'wonder' : item.kind === 'dig' || item.kind === 'chamber' ? 'ruin' : item.kind === 'tier' ? 'planets' : item.kind === 'project' ? PROJ_ICON[item.id] : 'fleet', 'q-ico')}<div class="grow"><div class="q-top"><b class="ellipsis">${item.automated ? T('gvAuto') + ' · ' : ''}${esc(itemName(item))}</b><span class="sub">${item.wait > 0 ? `<span class="tag transit" ${tip(T('tipTransitDelay'))}>${I('fleet')} ${T('transitOnWay')}</span> ` : ''}${T('turnsLeft', { n: Math.max(turns, item.wait > 0 ? item.wait + 1 : 1) })}</span></div>
        ${bar(item.progress / item.cost.ind)}</div>
        ${i !== first ? `<button class="icon-btn q-up" ${G.canQueueUp(pl, i) ? tip(T('queueUpTip')) : `disabled ${tip(T('queueUpBlocked'))}`} data-action="queue-up" data-id="${pl.id}" data-idx="${i}">${I('up')}</button>` : '<span class="q-up-gap"></span>'}
        <button class="icon-btn" ${tip(T('removeTip'))} data-action="dequeue" data-id="${pl.id}" data-idx="${i}">✕</button></li>`;
      }).join('') : `<li class="empty ${lane ? '' : 'warn'}">${I('info')} ${T(lane ? 'laneYardEmpty' : 'queueEmpty')}</li>`;
    };
    const rushBtnL = lane => { const h = G.laneHead(pl, lane); return h ? `<button class="btn small" data-action="rush" data-id="${pl.id}" data-lane="${lane}" ${f.credits < G.rushCost(h) ? 'disabled' : ''} ${tip(T('tipRush'))}>${I('credits')} ${T('rush', { n: fmt(G.rushCost(h)) })}</button>` : ''; };
    const rushBtn = rushBtnL(0);
    const growth = foodBal >= 0 ? Math.min((pl.pop * 0.04 + foodBal * 0.05 + 0.05) * (1 + 0.2 * G.bl(pl, 'genelab')) * (1 + G.tfx(f, 'growth') + G.perk(f, 'growth', s)), mp * 0.1, mp - pl.pop) : foodBal * 0.15;
    const sys = s.systems[pl.systemId];
    const tab = UI.planetTab || 'overview';
    const budget = tab === 'ships' || tab === 'build' ? ST.Requirements.budget(s) : null;
    const nav = sideNav({ action: 'select-system', id: sys.id, label: sys.name }, pl.name, planetNavExtra(s, pl)) + systemStrip(s, pl) + `<div class="pt-sticky">${planetTabs(pl)}${planetStrip(s, pl, y, { foodIn, foodBal, mp, growth })}</div>`;
    const two = G.twoLanes(pl);
    const laneBlock = lane => { const r = rushBtnL(lane); return `<div class="section">${I(lane ? 'shipyard' : 'industry')}<h3>${T(two ? (lane ? 'laneYard' : 'laneBuild') : 'queue')}</h3>${two && !lane ? `<span class="sub sec-link" ${tip(T('laneTip'))}>${I('help')}</span>` : ''}</div><ul class="list queue">${laneHtml(lane)}</ul>${r ? `<div class="actions">${r}</div>` : ''}`; };
    const queueBlock = laneBlock(0) + (two ? laneBlock(1) : '');
    const attn = !q.length ? `<div class="attn-banner">${I('industry')}<div class="grow"><b>${T('queueEmptyShort')}</b><div class="sub">${T('queueEmptyHint', { n: fmt(y.industry, 1) })}</div></div>${tab !== 'build' ? `<button class="btn small primary" data-action="planet-tab" data-tab="build">${T('giveOrder')}</button>` : ''}</div>` : '';
    let body;
    if (tab === 'build') {
      body = `${ST.Governor.side(s, pl)}${attn}${issueBanner(s, pl)}${q.length ? queueBlock : ''}
      <div class="section">${I('factory')}<h3>${T('buildings')}</h3></div>${tierStrip(s, pl)}<ul class="list buildings">${(() => { const all = D.BUILDING_ORDER.filter(b => !D.BUILDINGS[b].neutron || G.isNeutron(s, pl) || G.bl(pl, b)); const HU = ST.HomeUI; return all.filter(b => b===UI.view?.guideBuilding || !HU || HU.buildFilter(s, pl, b)).map(b => buildingRow(s, pl, b, budget)).join('') + (HU ? HU.lockedLine(s, pl, all) : ''); })()}</ul>
      <div class="section">${I('planetary')}<h3>${T('projects')}</h3></div><ul class="list buildings">${(() => { const all = Object.keys(D.PROJECTS), HU = ST.HomeUI; return all.filter(id => !HU || HU.buildFilter(s, pl, id, 'project')).map(id => projectRow(s, pl, id)).join('') + (HU ? HU.lockedLine(s, pl, all, 'project') : ''); })()}</ul>
      ${wonderCard(s, pl)}`;
    } else if (tab === 'ships') {
      body = `${queueBlock}
      <div class="section">${I('shipyard')}<h3>${T('buildShips')}</h3><button class="link sec-link" data-action="ship-register" data-id="${pl.id}">${I('stats')} ${T('regTitle')}</button></div>
      ${G.bl(pl, 'shipyard') ? yardStrip(s, pl) : ''}
      ${G.bl(pl, 'shipyard') ? `<div class="ship-grid">${D.SHIP_ORDER.filter(c => !ST.HomeUI || ST.HomeUI.buildFilter(s, pl, c, 'ship')).map(c => shipCard(s, pl, c, budget)).join('')}${ST.HomeUI ? ST.HomeUI.lockedLine(s, pl, D.SHIP_ORDER, 'ship') : ''}</div>` : `<p class="hint">${I('info')} ${T('needShipyard')}</p><div class="actions"><button class="btn" data-action="planet-tab" data-tab="build">${I('factory')} ${T('b_shipyard')}</button></div>`}`;
    } else {
      body = `${groundCard(s, pl)}<div class="pv-wrap"><canvas class="planet-view" width="378" height="290" data-planet="${pl.id}"></canvas>
        <div class="pv-cap">${I('info')} ${T('pvHint')}</div></div>
      <div class="pv-meta"><div class="sub">${T('planetType_' + pl.type)} · ${T('size')} ${pl.size} · ${T('maxPop', { n: fmt(G.maxPop(s, pl), 1) })}</div>
        <div class="owner-line">${factionChip(s, pl.owner)}${pl.home ? `<span class="tag">${T('homeworld')}</span>` : ''}<span class="tag" ${tip(T('tierSubTip', { n: D.tierCap(G.tier(pl)), r: Math.round(D.TIER_ROOM * (G.tier(pl) - 1) * 100) }))}>${I('planets')} ${T('tierName' + G.tier(pl))}</span></div>${planetTags(s, pl)}</div>
      ${attn}${issueBanner(s, pl)}${q.length ? queueBlock : ''}
      ${ST.HomeUI ? ST.HomeUI.raidCard(s, pl) + ST.HomeUI.chamberCard(s, pl) + ST.HomeUI.tasksCard(s, pl) : ''}${ruinCard(s, pl)}
      <div class="section alloc-head">${I('pop')}<h3>${T('workforce')}</h3><button class="btn small sec-link" data-action="alloc-reset" data-id="${pl.id}" ${tip(T('tipAllocReset'))}>↺ ${T('allocReset')}</button></div><div class="alloc-box">${allocRows}</div>
      <div class="section">${I('credits')}<h3>${T('taxRate')}</h3></div>
      <div class="slider-row" ${tip(T('taxHint'))}><label>${I('credits')}${T('taxRate')}</label><input type="range" min="0" max="50" step="1" value="${Math.round(f.taxRate * 100)}" data-action="tax"><span class="val">${Math.round(f.taxRate * 100)}&nbsp;%</span></div>`;
    }
    return `<div class="panel">${nav}${body}</div>`;
  }

  // Ruinen der Ithraner: Ausgrabung in drei Stufen
  function ruinCard(s, pl) {
    if (!pl.ruin || !G.isExplored(s, 0, pl.systemId)) return '';
    const r = pl.ruin;
    const steps = [1, 2, 3].map(i => `<span class="dig-step ${r.stage >= i ? 'done' : ''}">${I(i === 3 ? 'wonder' : i === 2 ? 'messages' : 'ruin')}<small>${T('dig_' + i)}</small></span>`).join('<i class="dig-line"></i>');
    let body;
    if (r.sealed) body = `<p>${T('ruinSealed')}</p>`;
    else if (r.guard) body = `<p class="warn">${T('ruinGuard')}</p><p class="sub">${T('ruinGuardPow', { hp: fmt(r.guard.hp), mine: fmt(Math.max(0, ...s.fleets.filter(fl => fl.owner === 0 && G.fleetArmed(fl)).map(fl => G.fleetPower(s, fl)))) })}</p>`;
    else if (r.stage >= 3) body = `<p>${T('ruinDone', { reward: T('rw_' + r.reward) })}</p>`;
    else if (pl.owner !== 0) body = `<p>${T('ruinForeign')}</p>`;
    else {
      const o = G.digOption(s, pl);
      body = `<p>${r.stage ? T('ruinHint_' + r.reward) : T('ruinUnknown')}</p><p class="sub">${T('ruinFrag')}</p>
        ${o.queued ? `<span class="sub">${I('industry')} ${T('digRunning')}</span>` : `<div class="cost">${costHtml(o.cost, s.factions[0], pl)}</div><div class="actions"><button class="btn ruin" data-action="dig" data-id="${pl.id}" ${o.affordable ? '' : 'disabled'}>${I('ruin')} ${T('digStart', { n: r.stage + 1 })}</button></div>`}`;
    }
    const lore = s.story ? `<button class="link" data-action="open-chronicle">${I('messages')} ${T('chrOpen')}</button>` : '';
    return `<div class="ruin-card"><div class="ruin-head">${I('ruin')}<div class="grow"><b>${T('ruinTitle')}</b><div class="sub">${T('ruinSub')}</div></div></div>
      <div class="dig-steps">${steps}</div>${body}${lore}</div>`;
  }
  // ---------- Chronik der Ithraner ----------
  const SY = () => ST.Story;
  const whoName = (s, fid) => (fid === 0 ? esc(s.factions[0].name) : s.factions[0].contacts.includes(fid) ? esc(s.factions[fid].name) : T('chrUnknown'));
  const storyScene = (scene, extra) => `<canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:${scene}" data-color="${UI.state.factions[0].color}" ${extra || ''}></canvas>`;
  function sealCount(s) { const all = s.planets.filter(p => p.ruin); return [all.filter(p => p.ruin.stage >= 3 && !p.ruin.sealed).length, all.length]; }
  function chapterWhere(s, c) { return c.planetId != null ? esc(s.planets[c.planetId].name) : c.sysId != null ? esc(s.systems[c.sysId].name) : ''; }
  function missionBox(s, id) {
    const m = s.story.missions[id]; if (!m) return '';
    const sys = s.systems[m.sysId], reach = G.inRange(s, 0, sys);
    let extra = '';
    if (id === 'guardian' && m.hp) {
      const mine = Math.max(0, ...s.fleets.filter(fl => fl.owner === 0 && G.fleetArmed(fl)).map(fl => G.fleetPower(s, fl)));
      extra = `<p class="sub">${T('misStrength', { hp: fmt(m.hp), mine: fmt(mine) })}</p>`;
      // Eigene Flotte vor Ort: Angriff befehlen oder zurücknehmen
      if (m.open != null && m.done == null && s.fleets.some(fl => fl.owner === 0 && fl.systemId === m.sysId && fl.dest == null && G.fleetArmed(fl))) {
        const on = m.order && m.order[0] != null;
        extra += `<p class="${on ? 'warn' : 'sub'}">${T(on ? 'grdOrdered' : 'grdThere')}</p><button class="btn small ${on ? '' : 'primary'}" data-action="grd-toggle">${I(on ? 'close' : 'weapons')} ${T(on ? 'grdCancel' : 'grdAtk')}</button> `;
      }
    }
    return `<div class="why-box story-mission">${I('goal')}<div class="grow"><b>${T('misOpenTitle', { mission: T('misT_' + id) })}</b><p>${T('misD_' + id, { sys: esc(sys.name) })}</p>
      <p class="pos">${T('misR_' + id)}</p>${extra}${reach ? '' : `<p class="sub">${T('misOutOfRange')}</p>`}
      <button class="btn small" data-action="story-goto" data-id="${m.sysId}">${I('star')} ${T('misGoto')}</button></div></div>`;
  }
  // ---------- Chronik, zweite Ebene: Splitter, Zwischenspiele, Aufträge, Gerüchte, Relikte, Vorboten ----------
  const IT = () => ST.Ithran;
  const SPL_ICON = { log: 'messages', prayer: 'psi', map: 'star', letter: 'send', plan: 'construct', song: 'sound', relic: 'wonder' };
  const SET_ICON = { garden: 'bio', choir: 'psi', warden: 'shield' };
  const splDef = id => IT().SPLINTERS.find(x => x.id === id);
  function gainHtml(s, gain) {
    if (!gain || !gain.length) return '';
    const li = gain.map(([k, n, x]) => {
      let item = '';
      if (k === 'tech' && x) { const [kind, id] = x.split(':'); item = unlockName({ kind, id }); }
      if (k === 'relic') item = T('rel_' + x); if (k === 'set') item = T('relSet_' + x); if (k === 'ship') item = T('s_' + x);
      return `<li class="${k === 'lost' ? 'bad' : 'good'}">${T('gain_' + k, { n: fmt(n), item })}</li>`;
    }).join('');
    return `<div class="story-gain"><b>${T(gain.every(g => g[0] === 'lost') ? 'gainTitleLoss' : 'gainTitle')}</b><ul class="ev-fx">${li}</ul></div>`;
  }
  function relicLine(s, gain) {
    const r = (gain || []).find(g => g[0] === 'relic'); if (!r) return '';
    const def = IT().RELICS[r[2]], set = def.set, ids = Object.keys(IT().RELICS).filter(id => IT().RELICS[id].set === set);
    return `<div class="relic-line">${relicCase(s, r[2], true)}<div class="grow"><b>${T('rel_' + r[2])}</b><div class="sub">${relFxText(def.fx)}</div>
      <div class="rel-set-mini">${I(SET_ICON[set])} ${T('relSet_' + set)}: ${ids.map(id => relicCase(s, id)).join('')}</div></div></div>`;
  }
  const relFxText = fx => Object.entries(fx).map(([k, v]) => T('relFx_' + k, { n: Math.round(v * 100) })).join(', ');
  function relicCase(s, id, big) {
    const o = s.ithran.relics[id], set = IT().RELICS[id].set, col = o != null ? s.factions[o].color : null;
    return `<span class="rel-case ${big ? 'big' : ''} ${o == null ? 'empty' : o === 0 ? 'mine' : 'other'} set-${set}" style="${col ? `--c:${col}` : ''}" ${tip(`<b>${T('rel_' + id)}</b><br>${relFxText(IT().RELICS[id].fx)}<br><span class="sub">${o == null ? T('relUnknown') : o === 0 ? T('relOurs') : T('relOwned', { name: esc(whoName(s, o)) })}</span>`)}>${I(SET_ICON[set])}</span>`;
  }
  // ---------- Eigener Fund als Videobotschaft: Funkruf vom Finder, Fundstück, Einordnung durch Dr. Varo ----------
  function vmCaller(s, rec) {
    const src = rec.src, face = (seed, col, who) => `<canvas class="face fig" width="170" height="196" data-species="human" data-seed="${seed}"${who ? ` data-who="${who}"` : ''} data-color="${col}" data-talk="1" data-bare="1"></canvas>`;
    if ((src === 'echo' || src === 'rumor') && rec.capt) return { fig: face(rec.captSeed || 0, s.factions[0].color), bg: 'bridge', bgFrom: rec.captSeed || 0,
      name: T(rec.captFem ? 'vmCaptF' : 'vmCaptM', { name: esc(rec.capt) }), role: T('vmRoleCapt', { fleet: esc(rec.fleet || ''), cls: rec.cls ? T('s_' + rec.cls) : '' }) };
    if (src === 'research') return { fig: face(8, '#5fd3d3', 'meral'), bg: 'lab', name: T('vmLabName'), role: T('vmLabRole') };
    if (src === 'trader') return { fig: face(5, '#f0c060', 'brandt'), bg: 'trade', name: T('vmTradeName'), role: T('vmTradeRole', { planet: rec.planetId != null ? esc(s.planets[rec.planetId].name) : '' }) };
    return { fig: figure('varo', 170, 'data-talk="1" data-bare="1"'), bg: 'office', name: T('varoName'), role: T('varoRoleFull'), varo: true };
  }
  // Bild einer Videobotschaft: animierter Hintergrund, Sprecher davor (oder als kleines Bild im Bild), Untertitel
  // o: { bg: 'ev:<szene>', kind, from, color, attrs, person, pip, tag, sub (Text zum Abtippen), cap (fester Bildtext), big }
  function vframe(o) {
    return `<div class="vf ${o.pip ? 'has-pip' : ''} ${o.big ? 'big' : ''} ${o.person ? 'has-person' : ''} ${o.sub && String(o.sub).replace(/<[^>]+>/g, '').length > 430 ? 'vf-long' : ''}"><canvas class="scene fit ev-scene vf-bg" width="680" height="${o.big ? 250 : 230}" data-scene="${o.bg}" data-kind="${o.kind == null ? '' : o.kind}" data-from="${o.from == null ? '' : o.from}" data-color="${o.color || UI.state.factions[0].color}" ${o.attrs || ''}></canvas>
      ${o.person ? `<div class="vf-person">${o.person}</div>` : ''}${o.pip ? `<div class="vf-pip">${o.pip}<i class="vm-scan"></i></div>` : ''}
      <i class="vm-scan"></i><i class="vm-rec">● REC</i><span class="vf-sig"><i></i><i></i><i></i><i></i></span>${o.tag ? `<span class="vf-tag">${o.tag}</span>` : ''}
      ${o.sub != null ? `<div class="vf-sub"><p class="vm-text" data-type="${esc(o.sub)}"></p></div>` : ''}${o.cap ? `<div class="vf-cap">${o.cap}</div>` : ''}</div>`;
  }
  // Schritte einer Videobotschaft nacheinander zeigen; Text wird abgetippt, Klick zeigt ihn ganz bzw. geht weiter
  // Ein Schritt mit Antwortknöpfen (.vm-reply) blendet „Weiter“ aus, bis geantwortet ist; UI.vmReplace tauscht den Schritt aus
  function vmPlayer(box, steps, btns, onStep) {
    const body = box.querySelector('.vm-body'), nb = box.querySelector('[data-action=vm-next]'), foot = box.querySelector('.arr-foot');
    let step = 0, typer = null;
    const show = () => {
      body.innerHTML = steps[step]; body.classList.remove('in'); void body.offsetWidth; body.classList.add('in');
      nb.innerHTML = btns[step]; nb.disabled = false; collectCanvases();
      const ask = !!body.querySelector('.vm-reply');
      if (foot) foot.classList.toggle('asking', ask);
      const bd = document.querySelector('#modal-root .modal-backdrop'); if (bd) { if (ask) bd.removeAttribute('data-action'); else bd.setAttribute('data-action', 'close-modal'); }
      const p = body.querySelector('.vm-text');
      if (p) { const txt = p.dataset.type; let i = 0; clearInterval(typer); typer = setInterval(() => { i += 2; p.textContent = txt.slice(0, i); if (i >= txt.length) clearInterval(typer); }, 24); }
      onStep && onStep(step);
    };
    UI.vmNext = () => { const p = body.querySelector('.vm-text'); if (p && p.textContent.length < p.dataset.type.length) { clearInterval(typer); p.textContent = p.dataset.type; return; } if (body.querySelector('.vm-reply')) return; if (step < steps.length - 1) { step++; ST.Audio.sfx('select'); show(); } else closeModal(); };
    UI.vmReplace = html => { steps[step] = html; show(); };
    const conn = box.querySelector('.vm-connect');
    setTimeout(() => { if (!box.isConnected) return; if (conn) conn.classList.add('out'); show(); }, conn ? 1300 : 0);
    return () => { clearInterval(typer); UI.vmNext = UI.vmReplace = null; };
  }
  const vmShell = (cls, top, who, role, firstBtn, connect) => `<div class="event-modal story-modal vm-modal ${cls}">
        <div class="vm-top"><span class="vm-live">${I('send')} ${top}</span><b>${who}</b><small>${role}</small></div>
        <div class="vm-stage">${connect ? `<div class="vm-connect"><i class="vm-noise"></i><b>${top}</b><span>${T('vmLinking')}</span><small>${who} · ${role}</small></div>` : ''}<div class="vm-body"></div></div>
        <div class="arr-foot"><button class="btn" data-action="open-chronicle">${I('ruin')} ${T('chrTitle')}</button><button class="btn primary" data-action="vm-next" ${connect ? 'disabled' : ''}>${firstBtn}</button></div></div>`;
  // Videobotschaft öffnen und abspielen; o: { cls, top, who, role, steps, btns, connect, onStep, sfx }
  function vmCall(o) {
    return seqPromise(res => {
      openModal(vmShell(o.cls || '', o.top, o.who, o.role, o.btns[0], o.connect), 'event moment story');
      const box = document.querySelector('#modal-root .vm-modal');
      const stop = vmPlayer(box, o.steps, o.btns, o.onStep);
      UI.modalCleanup = () => { stop(); res(); };
      ST.Audio.sfx(o.sfx || (o.connect ? 'incoming' : 'select'));
    });
  }
  // Sprecher der Story-Botschaften als großes Bild (vor dem Hintergrund) oder kleines Bild im Bild
  const varoFig = sz => figure('varo', sz, 'data-talk="1" data-bare="1"');
  const haasFig = sz => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="3" data-who="haas" data-color="#c97a6a" data-talk="1" data-bare="1"></canvas>`;
  const mapRow = (s, sysId, label) => sysId != null ? `<div class="vc-map"><button class="btn" data-action="story-goto" data-id="${sysId}">${I('star')} ${label || T('ctxMap')}: ${esc(s.systems[sysId].name)}</button></div>` : '';
  // Antwortknöpfe am Ende einer Botschaft: jede Antwort mit ihren Folgen
  const replyBox = (head, opts) => `<div class="vm-reply"><div class="vm-reply-head">${I('send')} ${head}</div>${opts.map(o => `<button class="vm-ans" data-action="${o.action}" ${o.data}>
      <span class="vm-ans-t"><b>${o.label}</b>${o.hint ? `<small>${o.hint}</small>` : ''}</span><ul class="ev-fx">${o.fx.map(eventFx).join('')}</ul></button>`).join('')}</div>`;
  const gainList = (fx, head) => fx.length ? `<div class="story-gain vm-gain"><b>${head || T('chrReward')}</b><ul class="ev-fx">${fx.map(eventFx).join('')}</ul></div>` : '';
  function showSplinter(m) {
    const s = UI.state, it = s.ithran, id = m.splinter, sp = splDef(id), rec = it && it.splinters[id];
    if (!sp || !rec) return Promise.resolve();
    const grp = IT().SPLINTERS.filter(x => x.g === sp.g), have = grp.filter(x => it.splinters[x.id]).length;
    const pips = grp.map(x => `<i class="${it.splinters[x.id] ? 'on' : ''} ${x.id === id ? 'now' : ''}" style="${it.splinters[x.id] ? `--c:${s.factions[it.splinters[x.id].by].color}` : ''}"></i>`).join('');
    const who = vmCaller(s, rec), sys = rec.sysId != null ? esc(s.systems[rec.sysId].name) : '';
    const obj = T('vmObj_' + sp.type);
    // Splitter als Lohn eines Auftrags: Text des Auftrags (Takt aus der Kammer, Inschrift am Glyphenstein)
    const vk = rec.src === 'task' && rec.task && ST.i18n.has('vm_task_' + rec.task) ? 'vm_task_' + rec.task
      : 'vm_' + (['echo', 'rumor', 'research', 'trader', 'task', 'chapter'].includes(rec.src) ? rec.src : 'task') + (rec.src === 'research' && !rec.branch ? 'X' : '');
    const homeP = s.planets[s.factions[0].home];
    const msg = T(vk, { name: who.name, role: who.role, sys, obj, branch: rec.branch ? T('t_' + rec.branch) : '', task: rec.task ? T('tsk_' + rec.task) : '', home: homeP ? esc(homeP.name) : '' });
    // Varos Einordnung: was ist das, wohin gehört es, was bringt es uns
    const kinds = [...new Set((rec.gain || []).map(g => g[0]))];
    const varoTxt = [T('varoSpl_' + sp.type), T('vmFits', { title: T('ilT_' + sp.g) }), have >= grp.length ? T('vmComplete') : grp.length - have === 1 ? T('vmLeft1') : T('vmLeft', { n: grp.length - have }), ...kinds.map(k => T('vmGain_' + k))].join(' ');
    const steps = [
      vframe({ bg: 'ev:vmbg', kind: who.bg, from: who.bgFrom, person: who.fig, tag: `${who.name} · ${who.role}${sys ? ' · ' + sys : ''}`, sub: msg }),
      `${vframe({ bg: 'ev:ithimg', kind: id, pip: who.fig.replace(/width="170" height="196"/, 'width="84" height="97"'), tag: `${I(SPL_ICON[sp.type])} ${T('splT_' + sp.type)} · ${T('splKicker', { g: sp.g, title: T('ilT_' + sp.g) })}` })}
        <div class="vm-doc"><p class="lore-text">${T('spl_' + id)}</p><div class="spl-prog"><span class="spl-pips">${pips}</span><span>${have >= grp.length ? T('ilDone') : T('ilOf', { n: have, m: grp.length })}</span></div></div>`,
      `${voiceBox(figure('varo', 64, 'data-talk="1"'), T('varoName'), T('vmVaroHead'), varoTxt)}
        <p class="sub vm-sysline">${I('ruin')} ${T('vmFitsSys', { g: sp.g, title: T('ilT_' + sp.g), n: have, m: grp.length })}</p>
        ${relicLine(s, rec.gain)}${gainHtml(s, (rec.gain || []).filter(g => g[0] !== 'relic'))}${findCtx(s, rec.by, rec)}`,
    ];
    const btn = [`${I('next')} ${T('vmShow')}`, `${I('next')} ${T('vmVaroBtn')}`, T('continue')];
    return seqPromise(res => {
      openModal(vmShell('', T('vmIncoming'), who.name, who.role, btn[0], true), 'event moment story');
      const box = document.querySelector('#modal-root .vm-modal');
      const stop = vmPlayer(box, steps, btn, st => { if (st === 2) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research'); });
      UI.modalCleanup = () => { stop(); res(); };
      ST.Audio.sfx('select');
    });
  }
  // Ein Zwischenspiel ist vollständig (oder nachlesen aus der Chronik)
  function showInterlude(g, reread) {
    const s = UI.state, it = s.ithran; if (!it) return Promise.resolve();
    const grp = IT().SPLINTERS.filter(x => x.g === g), have = grp.filter(x => it.splinters[x.id]), done = !!it.interludes[g];
    const title = T('ilT_' + g), varo = (sz, extra) => figure('varo', sz, 'data-talk="1" data-bare="1" ' + (extra || ''));
    const pip = varo(84), role = T('ilVidRole', { g });
    const intro = T(done ? 'ilV' : 'ilVpart', { title, n: have.length, m: grp.length, theme: T('ilTheme_' + g) });
    const steps = [vframe({ bg: 'ev:vmbg', kind: 'office', person: varo(170), tag: `${T('varoName')} · ${role}`, sub: intro, big: true })];
    grp.forEach((x, k) => {
      const r = it.splinters[x.id], piece = T('ilPiece', { k: k + 1, m: grp.length });
      if (!r) { steps.push(`${vframe({ bg: 'ev:splinter', kind: 'single', from: g, pip, tag: `${I('lock')} ${piece} · ${T('ilMissing')}` })}${voiceBox(figure('varo', 48, 'data-talk="1"'), T('varoName'), T('splT_' + x.type), T('vcMissing'), 'small')}`); return; }
      const src = r.by === 0 ? T('ilSrcUs') : s.factions[0].contacts.includes(r.by) ? T('ilSrcThem', { name: esc(s.factions[r.by].name) }) : T('ilSrcAnon');
      steps.push(`${vframe({ bg: 'ev:ithimg', kind: x.id, pip, tag: `${I(SPL_ICON[x.type])} ${piece} · ${T('splT_' + x.type)}`, cap: `<span class="lore-text">${T('spl_' + x.id)}</span>` })}
        <div class="il-src" style="--c:${s.factions[r.by].color}"><span class="dot"></span><b>${src}</b><small class="sub">${esc(howText(s, r.by, r))}</small></div>
        <div class="voice small il-vc">${figure('varo', 48, 'data-talk="1"')}<div class="grow"><div class="voice-name"><b>${T('varoName')}</b><small>${T('vmVaroHead')}</small></div><p class="vm-text" data-type="${esc(T('vc_' + x.id))}"></p></div></div>`);
    });
    if (done) {
      const share = grp.filter(x => it.splinters[x.id].by === 0).length;
      const dots = grp.map(x => `<i class="on" style="--c:${s.factions[it.splinters[x.id].by].color}"></i>`).join('');
      steps.push(`${vframe({ bg: 'ev:splinter', kind: 'interlude', from: g, pip, tag: `${I('ruin')} ${T('ilConcl')} · ${title}`, cap: `<span class="story-glyph">${T('ilE_' + g)}</span>` })}
        <div class="voice small il-vc">${figure('varo', 48, 'data-talk="1"')}<div class="grow"><div class="voice-name"><b>${T('varoName')}</b><small>${T('ilConcl')}</small></div><p class="vm-text" data-type="${esc(T('ilM_' + g))}"></p></div></div>
        <div class="spl-prog"><span class="spl-pips">${dots}</span><span>${T('ilShare', { n: share, m: grp.length })}</span></div>`);
    }
    const btns = steps.map((_, k) => k === steps.length - 1 ? T('continue') : k === 0 ? `${I('next')} ${T('ilStart')}` : done && k === steps.length - 2 ? `${I('next')} ${T('ilToConcl')}` : `${I('next')} ${T('ilNext')}`);
    return seqPromise(res => {
      openModal(vmShell('il-modal', T('ilVidTop'), T('varoName'), `${T('ilKicker', { g })}: ${title}`, btns[0], !reread), 'event moment story');
      const box = document.querySelector('#modal-root .vm-modal');
      const stop = vmPlayer(box, steps, btns, st => { if (st === steps.length - 1 && done && !reread) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research'); });
      UI.modalCleanup = () => { stop(); res(); };
      if (!reread) ST.Audio.sfx('select');
    });
  }
  // ---------- Akt-Trailer: kurze Kinosequenz mit Erzähler, dann was der Akt bringt ----------
  const TRL_IMG = { 1: [['lore', 2], ['lore', 1], ['splinter', 'interlude'], ['ithimg', 's8_1']], 2: [['lore', 3], ['lore', 4], ['lore', 5], ['ithimg', 's6_1']], 3: [['lore', 7], ['ithimg', 's7_2'], ['ithimg', 's8_2'], ['lore', 9]] };
  const TRL_ROWS = { 1: ['ruin', 'messages', 'goal', 'rank'], 2: ['wonder', 'help', 'sword'], 3: ['psi', 'lock', 'goal'] };
  function trailerDue(s) {
    const st = s.story; if (!st) return 0;
    const seen = st.trailers || {};
    if (!seen[1] && (briefingTrigger(s) || st.chapters.length)) return 1;
    for (const a of [2, 3]) if (!seen[a] && st.chapters.some(c => SY().act(c.n) === a)) return a;
    return 0;
  }
  async function showActTrailer(act) {
    const s = UI.state; if (!s.story) return;
    if (act) return playTrailer(act);
    let a; while ((a = trailerDue(s))) { (s.story.trailers = s.story.trailers || {})[a] = s.turn; await playTrailer(a); }
  }
  function playTrailer(a) {
    const imgs = TRL_IMG[a], cards = imgs.map(([sc, k], i) => ({ sc, k, txt: T(`trl_${a}_${i + 1}`) }));
    const rows = TRL_ROWS[a].map((ic, i) => `<li>${I(ic)}<b>${T(`trlL_${a}_${i + 1}`)}</b><span>${T(`trlT_${a}_${i + 1}`)}</span></li>`).join('');
    let i = 0, timer = null;
    return seqPromise(res => {
      openModal(`<div class="event-modal story-modal trl-modal"><div class="trl-screen"><div class="trl-bar top"></div>
          <canvas class="scene fit ev-scene trl-bg" width="680" height="300" data-scene="ev:lore" data-kind="1" data-color="${UI.state.factions[0].color}"></canvas>
          <div class="trl-text"></div><div class="trl-bar bot"></div></div>
        <div class="trl-info" hidden><h3>${I('ruin')} ${T('trlWhat')}</h3><ul class="trl-rows">${rows}</ul><p class="trl-rule">${I('info')} ${T('trlRule')}</p></div>
        <div class="arr-foot"><button class="btn" data-action="trl-skip">${T('trlSkip')}</button><span class="trl-dots">${cards.map(() => '<i></i>').join('')}<i></i></span><button class="btn primary" data-action="trl-next">${I('next')} ${T('continue')}</button></div></div>`, 'event moment story');
      const box = document.querySelector('#modal-root .trl-modal'), cv = box.querySelector('.trl-bg'), tx = box.querySelector('.trl-text'), dots = box.querySelectorAll('.trl-dots i');
      const card = () => {
        clearTimeout(timer); dots.forEach((d, k) => d.classList.toggle('on', k <= i));
        if (i < cards.length) {
          const c = cards[i]; cv.dataset.scene = 'ev:' + c.sc; cv.dataset.kind = c.k; cv.dataset.from = c.sc === 'splinter' ? '1' : '0/0'; delete cv.dataset.t0;
          tx.className = 'trl-text'; void tx.offsetWidth; tx.innerHTML = `<p>${c.txt}</p>`; tx.classList.add('in');
          timer = setTimeout(() => { if (box.isConnected && UI.trlNext) UI.trlNext(); }, 5200 + c.txt.length * 30);
        } else if (i === cards.length) {
          cv.dataset.scene = 'ev:splinter'; cv.dataset.kind = 'interlude'; cv.dataset.from = String(a * 3); delete cv.dataset.t0;
          tx.className = 'trl-text title'; void tx.offsetWidth; tx.innerHTML = `<small>${T('chrTitle')}</small><b>${T('trlNum_' + a)}</b><span>${T('trlName_' + a)}</span>`; tx.classList.add('in');
          ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research');
        } else {
          box.querySelector('.trl-screen').classList.add('small'); box.querySelector('.trl-info').hidden = false;
          box.querySelector('[data-action=trl-skip]').hidden = true; box.querySelector('[data-action=trl-next]').innerHTML = `${I('check')} ${T('trlGo')}`;
        }
      };
      UI.trlNext = () => { if (i > cards.length) return closeModal(); i++; card(); };
      UI.trlSkip = () => { i = cards.length + 1; card(); };
      UI.modalCleanup = () => { clearTimeout(timer); UI.trlNext = UI.trlSkip = null; res(); };
      card(); ST.Audio.sfx('select');
    });
  }
  // Auftrag: Beschreibung, was zu tun ist, Belohnung und unser Stand
  // Werte für alle Auftragstexte: Kosten, Runden, Zielsystem, unsere Hauptstadt (Kammer), Welt mit dem Bauwerk
  function taskP(s, id) {
    const t = s.ithran.tasks[id] || {}, def = IT().TASKS[id], f = s.factions[0], home = s.planets[f.home];
    return { n: fmt(IT().tributeCost(s)), turns: def.turns || 0, sys: t.sysId != null ? esc(s.systems[t.sysId].name) : '',
      home: home ? esc(home.name) : '', planet: t.planetId != null ? esc(s.planets[t.planetId].name) : '', task: T('tsk_' + id), reward: taskReward(id),
      lv: IT().lvOf(s, id) || 1, sens: (IT().needOf(s, id) || {}).sensors || 0, bio: (IT().needOf(s, id) || {}).bio || 0, psi: (IT().needOf(s, id) || {}).psi || 0 };
  }
  const taskReward = id => IT().TASKS[id].reward.map(r => r.startsWith('relic:') ? T('rr_relic', { item: T('rel_' + r.slice(6)) }) : T('rr_' + r)).join(', ');
  function taskBox(s, id, big) {
    const t = s.ithran.tasks[id], def = IT().TASKS[id], f = s.factions[0];
    const p = taskP(s, id);
    const rw = taskReward(id);
    const [a, b] = IT().taskProgress(s, f, id);
    const pay = def.kind === 'deliver' && t && t.done == null ? `<button class="btn small primary" data-action="task-pay" ${f.crystal >= IT().tributeCost(s) ? '' : 'disabled'}>${I('crystal')} ${T('tskPay', p)}</button>` : '';
    const go = t && t.sysId != null && t.done == null ? `<button class="btn small" data-action="story-goto" data-id="${t.sysId}">${I('star')} ${T('tskGoto')}</button>` : '';
    return `<div class="why-box story-task">${I('goal')}<div class="grow">${big ? `<p>${T('tskD_' + id, p)}</p>` : `<b>${T('tsk_' + id)}</b>`}
      <p class="task-need">${I('next')} ${T('tskN_' + id, p)}</p><p class="pos">${T('tskReward')}: ${rw}</p>
      <div class="task-prog">${bar(b ? a / b : 0)}<small class="sub">${T('tskProg', { a: fmt(a), b: fmt(b) })}</small></div>${pay}${go}</div></div>`;
  }
  // Auftrag erfüllt: Dr. Varo meldet sich per Videobotschaft (ein neuer Auftrag kommt sonst als Post)
  function showTask(m) {
    const s = UI.state, it = s.ithran, id = m.task, t = it && it.tasks[id]; if (!t) return Promise.resolve();
    const won = m.key === 'msgTaskDone', mine = won && t.by === 0;
    if (won && !mine) return Promise.resolve();
    const def = IT().TASKS[id], p = taskP(s, id);
    // Erfüllt: Einstieg (schon erfüllt: Fund, Grund und was wir längst hatten / sonst: was wir getan haben), dann das Ergebnis, das die Belohnung erklärt
    // Erfüllt in zwei Bildern: erst, wie es dazu kam, dann das Ergebnis mit der Belohnung
    const tag = `${I('goal')} ${won ? T('tskDoneSelf') : T('tskNew')} · ${T('tsk_' + id)}`;
    const frame = sub => vframe({ bg: 'ev:lore', kind: def.ch, from: '0/0', pip: varoFig(84), tag, sub, big: true });
    const steps = won ? [frame(T((t.late ? 'tskL_' : 'tskW_') + id, p)), frame(T('tskR_' + id, p)) + relicLine(s, t.gain) + gainHtml(s, (t.gain || []).filter(g => g[0] !== 'relic'))]
      : [frame(strip(T('tskM_' + id, p))) + taskBox(s, id, false)];
    return vmCall({ cls: 'task-call', top: T('vmIncoming'), who: T('varoName'), role: T('varoRoleFull'), steps, btns: steps.map(() => T('continue')), connect: true,
      onStep: i => { if (!i) ST.Audio.jingle(won ? 'milestone' : 'discovery', true) || ST.Audio.sfx(won ? 'fanfare' : 'research'); } });
  }
  // Gerücht aufgeklärt (nur, wenn unsere Flotte zuerst da war): Oberst Haas meldet das Ergebnis
  function showRumorDone(m) {
    const s = UI.state, r = s.ithran && s.ithran.rumors.find(x => x.id === m.rumor);
    if (!r || r.by !== 0) return Promise.resolve();
    const sys = s.systems[r.sysId], lead = r.outcome === 'true' ? T('rumL_true_' + r.kind) : T('rumL_' + r.outcome, { sys: esc(sys.name) });
    const step = vframe({ bg: 'ev:rumor', kind: r.outcome, from: r.kind, pip: haasFig(84), tag: `${I('help')} ${T('rumO_' + r.outcome)} · ${esc(sys.name)}`, sub: `${T('vmRumHaas_' + r.outcome, { sys: esc(sys.name) })} ${lead}`, big: true })
      + relicLine(s, r.gain) + gainHtml(s, (r.gain || []).filter(g => g[0] !== 'relic'));
    return vmCall({ cls: 'rumor-call ' + (r.outcome === 'trap' ? 'lost' : ''), top: T('vmIncoming'), who: T('mlIntelName'), role: T('mlIntelRole'), steps: [step], btns: [T('continue')], connect: true,
      onStep: () => { if (r.outcome === 'true') ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare'); else ST.Audio.sfx(r.outcome === 'trap' ? 'explosion' : 'select'); } });
  }
  // Vorboten der Hörenden: eine gestörte Übertragung ohne Absender
  function showOmen(m) {
    const s = UI.state, o = s.ithran && s.ithran.omen, kind = m.params.kind, turns = 3;
    const step = vframe({ bg: 'ev:omen', kind, tag: `${I('psi')} ${T('omT_' + kind)}`, sub: T('omL_' + kind, { turns }).replace(/<[^>]+>/g, ''), big: true })
      + `<ul class="ev-fx big"><li class="${kind === 'whisper' ? 'good' : 'bad'}">${T('omFx_' + kind, { turns, n: fmt((o && o.lost) || m.params.n || 0, 1) })}</li></ul><p class="sub vm-note">${T('omNote')}</p>`;
    return vmCall({ cls: 'omen-call', top: T('vmDisturbed'), who: T('omKicker'), role: T('vmOmenRole'), steps: [step], btns: [T('continue')], connect: true, sfx: 'alarm' });
  }
  // Teile der Chronik-Ansicht
  function chrSideRow(s, g) {
    const it = s.ithran; if (!it || g > (s.story ? s.story.chapters.length : 0)) return '';
    const grp = IT().SPLINTERS.filter(x => x.g === g), have = grp.filter(x => it.splinters[x.id]);
    const pips = grp.map(x => `<i class="${it.splinters[x.id] ? 'on' : ''}" style="${it.splinters[x.id] ? `--c:${s.factions[it.splinters[x.id].by].color}` : ''}"></i>`).join('');
    return `<button class="chr-row chr-side-row ${it.interludes[g] ? 'known' : ''}" data-action="interlude" data-id="${g}" ${have.length ? '' : 'disabled'}><span class="chr-n il">${I('ruin')}</span><span class="grow"><b>${T('ilKicker', { g })}${it.interludes[g] ? ': ' + T('ilT_' + g) : ''}</b><small class="sub">${T('ilOf', { n: have.length, m: grp.length })}</small></span><span class="spl-pips">${pips}</span>${have.length ? `<span class="link">${T('chrSideRead')}</span>` : ''}</button>`;
  }
  function chrExtras(s) {
    const it = s.ithran; if (!it) return '';
    const sets = IT().SET_ORDER.map(set => { const ids = Object.keys(IT().RELICS).filter(id => IT().RELICS[id].set === set), full = IT().setOwned(s, 0, set);
      return `<div class="rel-set ${full ? 'full' : ''}"><div class="rel-set-head">${I(SET_ICON[set])}<b>${T('relSet_' + set)}</b></div><div class="rel-cases">${ids.map(id => relicCase(s, id, true)).join('')}</div><small class="sub">${T('relSetBonus')}: ${relFxText(IT().SETS[set].fx)}</small></div>`; }).join('');
    const echoes = it.echoes.filter(e => e.by != null).length;
    return `<div class="rel-sets">${sets}</div><p class="sub">${T('chrEchoes', { n: echoes, m: it.echoes.length })}</p>`;
  }
  // Nebenaufträge der Chronik: offene Aufträge und Gerüchte (im Auftragsbuch)
  function chrSide(s, parts) {
    const it = s.ithran; if (!it) return parts ? { tasks: '', rum: '', n: 0, rumN: 0 } : '';
    const f = s.factions[0], open = IT().openTasks(s);
    const tasks = open.map(id => {
      const t = it.tasks[id], def = IT().TASKS[id], p = taskP(s, id), [a, b] = IT().taskProgress(s, f, id);
      const pay = def.kind === 'deliver' && t && t.done == null ? `<button class="btn small primary" data-action="task-pay" ${f.crystal >= IT().tributeCost(s) ? '' : 'disabled'}>${I('crystal')} ${T('tskPay', p)}</button>` : '';
      const go = !pay && t && t.sysId != null && t.done == null ? `<button class="btn small" data-action="story-goto" data-id="${t.sysId}">${I('star')} ${T('tskGoto')}</button>` : '';
      const RW_ICON = r => r.startsWith('relic:') ? 'wonder' : ({ splinter: 'ruin', research: 'research', slot: 'flask' }[r] || 'star');
      const rw = def.reward.map(r => I(RW_ICON(r))).join('');
      return taskCard({ icon: 'ruin', name: T('tsk_' + id), goalTxt: strip(T('tskN_' + id, p)) + (go && !G.inRange(s,0,s.systems[t.sysId]) ? ' · '+T('taskBeyond') : ''), detail: `${T('tskReward')}: ${p.reward}`, cur: Math.min(a, b), goal: b || 1, reward: `<span class="tc-rwi">${rw}</span>`, rwTip: `${T('tskReward')}: ${p.reward}`, extra: pay || go, pin: 'it:' + id, cls: 'tc-chr' });
    }).join('') || `<p class="sub tc-empty">${T('chrNoTasks')}</p>`;
    const rum = it.rumors.filter(r => r.done == null && !r.expired).map(r => {
      const c = IT().credibility(s, f, r), lv = c < 0.45 ? 0 : c < 0.65 ? 1 : 2, sys = s.systems[r.sysId], txt = T('rum_' + r.kind + '_' + r.src, { sys: esc(sys.name) });
      return taskCard({ icon: 'help', name: T('rumName', { sys: esc(sys.name) }), goalTxt: txt, detail: T('rumHint'), cur: c, goal: 1, num: `${Math.round(c * 100)} %`, barCls: 'cred-' + lv,
        reward: T('rumLeft', { n: Math.max(0, IT().RUMOR_LIFE - (s.turn - r.turn)) }), rwTip: T('rumCredTip'), act: `<button class="btn small icon" data-action="story-goto" data-id="${r.sysId}" ${tip(T('tskGoto'))}>${I('star')}</button>`, cls: 'tc-rum' });
    }).join('') || `<p class="sub tc-empty">${T('chrNoRumors')}</p>`;
    const nR = it.rumors.filter(r => r.done == null && !r.expired).length;
    if (parts) return { tasks: open.length ? tasks : '', rum, n: open.length, rumN: nR };
    return `<h3>${I('ruin')} ${T('chrTasks')}<span class="count">${open.length}</span></h3><div class="tc-list">${tasks}</div><h3>${I('help')} ${T('chrRumors')}<span class="count">${nR}</span></h3><div class="tc-list">${rum}</div>`;
  }

  // ---------- Fundort und Fundweg: wer, wo und wie etwas von den Ithranern gefunden wurde ----------
  // r: Fundeintrag (Splitter, Kapitel) oder Meldungsparameter; Namen als Text oder per planetId/sysId
  function howText(s, by, r) {
    const how = r.how || r.src;
    const planet = r.planet || (r.planetId != null ? s.planets[r.planetId].name : '');
    const sysId = r.sysId != null ? r.sysId : r.planetId != null ? s.planets[r.planetId].systemId : null;
    const sys = r.sys || (sysId != null ? s.systems[sysId].name : '');
    const cls = r.cls ? ` (${T('s_' + r.cls)})` : '';
    const fleet = by === 0 && r.fleet ? `„${r.fleet}“${cls}` : T('ctxFleetAny') + cls;
    const p = { planet, sys, fleet, stage: r.stage || 1, branch: r.branch ? T('t_' + r.branch) : '', level: r.level || '', task: r.task ? T('tsk_' + r.task) : '', n: r.chapter || r.ch || '', mission: r.mission ? T('misT_' + r.mission) : '' };
    if (how === 'research' && !r.branch) return T('how_researchX');
    if (how === 'dig' && !planet) return T('how_digX');
    const k = 'how_' + how;
    return ['dig', 'site', 'mission', 'echo', 'research', 'rumor', 'task', 'trader', 'chapter'].includes(how) ? T(k, p) : '';
  }
  function findWhere(s, r) {
    const sysId = r.sysId != null ? r.sysId : r.planetId != null ? s.planets[r.planetId].systemId : null;
    if (r.planetId != null) return { txt: T('ctxPlanet', { planet: esc(s.planets[r.planetId].name), sys: esc(s.systems[sysId].name) }), sysId };
    if (sysId != null) return { txt: T('ctxSystem', { sys: esc(s.systems[sysId].name) }), sysId };
    return { txt: by0 => by0 ? T('ctxLab') : '–', sysId: null };
  }
  function findCtx(s, by, r) {
    const w = findWhere(s, r), col = by != null && s.factions[by] ? s.factions[by].color : '#888';
    const where = typeof w.txt === 'function' ? (r.src === 'research' || r.how === 'research' ? T('ctxLab') : r.src === 'task' || r.how === 'task' ? T('ctxChronicle') : '–') : w.txt;
    const who = by === 0 ? T('ctxWe') : by != null && s.factions[0].contacts.includes(by) ? esc(s.factions[by].name) : T('chrUnknown');
    const how = howText(s, by, r);
    return `<div class="find-ctx" style="--c:${col}"><span class="dot"></span><div class="grow"><div class="fc-top"><b>${who}</b><span class="fc-where">${I('star')} ${where}</span></div>${how ? `<small>${esc(how)}</small>` : ''}</div>
      ${w.sysId != null ? `<button class="btn small" data-action="story-goto" data-id="${w.sysId}" ${tip(T('ctxMapTip'))}>${I('star')} ${T('ctxMap')}</button>` : ''}</div>`;
  }
  // Figuren der Geschichte als lebende Porträts
  function figure(kind, size, extra) {
    const h = Math.round(size * 1.15), f0 = UI.state.factions[0];
    if (kind === 'seht') return `<canvas class="face fig" width="${size}" height="${h}" data-species="ithran" data-color="#b48cff" ${extra || ''}></canvas>`;
    if (kind === 'varo') return `<canvas class="face fig" width="${size}" height="${h}" data-species="human" data-varo="1" data-color="${f0.color}" ${extra || ''}></canvas>`;
    if (kind === 'anchor') return `<canvas class="face fig" width="${size}" height="${h}" data-species="anchor" data-color="#4da3ff" ${extra || ''}></canvas>`;
    return '';
  }
  // Ein Volk prahlt mit seinem Erfolg (Text nach Volk, zufällige Variante)
  function boast(s, fid, what) {
    const f = s.factions[fid]; if (!f) return '';
    const sp = f.species || speciesOf(f), k = 1 + Math.floor(Math.random() * 3);
    return T('boast_' + (['vael', 'orrin', 'sythari', 'kordan', 'ixxen'].includes(sp) ? sp : 'any') + '_' + k, { what, name: esc(f.name) });
  }
  function voiceBox(who, name, role, text, cls, color) {
    return `<div class="voice ${cls || ''}" ${color ? `style="--c:${color}"` : ''}>${who}<div class="grow"><div class="voice-name"><b>${name}</b><small>${role}</small></div><p>${text}</p></div></div>`;
  }
  // ---------- Erster Kontakt mit den Ithranern: Dr. Varo stellt sich vor (einmal je Spiel) ----------
  // Auslöser: eine Ruine oder ein Glyphenstein in einem erkundeten System, oder das erste Kapitel
  function briefingTrigger(s) {
    const st = s.story, f = s.factions[0]; if (!st || st.briefed) return null;
    const ruin = s.planets.find(p => p.ruin && f.explored.includes(p.systemId));
    if (ruin) return { kind: 'ruin', planet: ruin.name, sysId: ruin.systemId };
    const site = st.sites.find(x => f.explored.includes(x.sysId));
    if (site) return { kind: 'site', sys: s.systems[site.sysId].name, sysId: site.sysId };
    const c = st.chapters[0];
    if (c) { const sysId = c.sysId != null ? c.sysId : c.planetId != null ? s.planets[c.planetId].systemId : null; return { kind: 'chapter', where: chapterWhere(s, c), sysId }; }
    return null;
  }
  function showBriefing() {
    const s = UI.state, tr = briefingTrigger(s); if (!tr) return Promise.resolve();
    s.story.briefed = s.turn;
    const pages = [T('brf1_' + tr.kind, { planet: esc(tr.planet || ''), sys: esc(tr.sys || ''), where: tr.where || '' }), T('brf2'), T('brf3')].map(p => p.replace(/<[^>]+>/g, ''));
    const steps = pages.map((p, k) => vframe({ bg: 'ev:vmbg', kind: k ? 'office' : 'dig', from: 1, person: varoFig(170), tag: `${I('ruin')} ${T('varoName')} · ${T('varoRoleFull')}`, sub: p, big: true }) + (k === 0 ? mapRow(s, tr.sysId) : ''));
    const btns = pages.map((_, k) => k < pages.length - 1 ? `${I('next')} ${T('continue')}` : T('continue'));
    return vmCall({ cls: 'brf-call', top: T('vmIncoming'), who: T('varoName'), role: T('varoRoleFull'), steps, btns, connect: true,
      onStep: k => { if (k === 0) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research'); } });
  }
  // ---------- Ein neues Kapitel als Botschaft ----------
  // Eigener Fund: dringende Videobotschaft von Dr. Varo aus der Grabung, Sehts Tagebuch als Anhang, am Ende unsere Antwort (Wahl).
  // Fremder Fund oder Nachlesen: Abschrift mit Tagebuch und Einordnung, ohne Formularzeilen.
  function chResult(s, c, n, echo) {
    const fx = [];
    if (c.src !== 'mission') { if (c.rp) fx.push(['+', 'rpGain', c.rp]); if (c.cr) fx.push(['+', 'crGain', c.cr]); if (c.credits) fx.push(['+', 'creditsGain', c.credits]); }
    // Gleiche Folgen zusammenfassen (z. B. Forschungspunkte aus Fund und Antwort)
    for (const e of c.pickFx || []) { const same = fx.find(x => x[0] === e[0] && x[1] === e[1] && typeof x[2] === 'number' && typeof e[2] === 'number' && x[3] == null && e[3] == null); if (same) same[2] += e[2]; else fx.push(e.slice()); }
    const say = c.pick ? T('pickR_' + n + c.pick) : `${echo ? echo + ' ' : ''}${T('vmChGain')}`;
    const tag = c.pick ? `${I('check')} ${T('vmAnswered', { opt: T('pick_' + n + c.pick) })}` : `${I('ruin')} ${T('varoName')} · ${T('vmChFound')}`;
    return vframe({ bg: 'ev:vmbg', kind: 'dig', from: n, person: varoFig(170), tag, sub: say, big: true }) + gainList(fx);
  }
  function showChapter(n, reread) {
    const s = UI.state, st = s.story; if (!st) return Promise.resolve();
    const c = st.chapters.find(x => x.n === n); if (!c) return Promise.resolve();
    const where = chapterWhere(s, c), self = c.by === 0, live = self && !reread;
    const known = c.by != null && (self || s.factions[0].contacts.includes(c.by));
    const introSeht = !st.sehtIntro;
    if (introSeht) st.sehtIntro = s.turn;
    if (c.unread) delete c.unread;
    // Frühere eigene Wahl taucht wieder auf
    const ec = !reread ? SY().echoFor(s, 0, n) : null;
    if (ec) ec.echoed = n;
    const echoC = reread ? st.chapters.find(x => x.echoed === n) : ec;
    const echo = echoC ? T('echo_' + echoC.n + echoC.pick) : '';
    const canPick = live && !c.pick && !!SY().PICKS[n];
    const [o, m] = sealCount(s), title = T('loreT_' + n), sysId = findWhere(s, c).sysId;
    // Anhang: Sehts Tagebuch mit dem Bild des Kapitels
    const diary = vframe({ bg: 'ev:lore', kind: n, from: `${o}/${m}`, pip: figure('seht', 84, 'data-talk="1"'), tag: `${I('clip')} ${T('vmDiaryTag', { n, title })}`, cap: `<span class="lore-text">${T('lore_' + n)}</span>`, big: true })
      + (n === 8 ? `<p class="sub vm-note">${T('sealedOpen', { n: o, m })}</p>` : '');
    const steps = [], btns = [];
    if (self) {
      // 1 Dr. Varo aus der Grabung (beim ersten Kapitel stellt sie Seht gleich mit vor)
      // Ein Glyphenstein hat keine Kammern: Er sendet seine Inschrift und zerfällt
      const stone = c.src === 'site';
      const say = (stone ? T('varoSite', { where }) : T('varo_' + n)) + (introSeht ? ' ' + T(n === 1 && !stone ? 'vmSehtHook1' : 'vmSehtHook') : '') + (live ? ' ' + T('vmDiaryAtt') : '');
      steps.push(vframe({ bg: 'ev:vmbg', kind: 'dig', from: n, person: varoFig(170), tag: `${I('ruin')} ${T(stone ? 'vmSiteAt' : 'vmDigAt', { where })}`, sub: say, big: true }) + mapRow(s, sysId));
      btns.push(`${I('clip')} ${T('vmOpenAtt')}`);
      // 2 Anhang
      steps.push(diary);
      btns.push(`${I('next')} ${T('vmBackToVaro')}`);
      // 3 Ihre Antwort an Dr. Varo, oder was der Fund gebracht hat
      if (canPick) {
        const fx = SY().pickFx(s, 0, n);
        steps.push(vframe({ bg: 'ev:vmbg', kind: 'dig', from: n, person: varoFig(170), tag: `${I('help')} ${T('vmNeedAnswer')}`, sub: `${echo ? echo + ' ' : ''}${T('vmPickAsk', { q: T('pickQ_' + n) })}`, big: true })
          + replyBox(T('vmReplyHead'), ['a', 'b'].map(k => ({ action: 'story-pick', data: `data-id="${n}" data-opt="${k}"`, label: `„${T('pick_' + n + k)}“`, fx: fx[k] }))));
      } else steps.push(chResult(s, c, n, echo));
      // 4 Wie es weitergeht (offene Mission)
      const next = SY().SEQ[n], mo = !reread && next && next !== 'f' && st.missions[next] && st.missions[next].done == null ? st.missions[next] : null;
      if (mo) {
        btns.push(`${I('next')} ${T('vmWhatNext')}`);
        steps.push(vframe({ bg: 'ev:vmbg', kind: 'office', person: varoFig(170), tag: `${I('goal')} ${T('misOpenTitle', { mission: T('misT_' + next) })}`, sub: T('vmMisNext', { d: T('misD_' + next, { sys: s.systems[mo.sysId].name }) }), big: true }) + mapRow(s, mo.sysId, T('misGoto')));
      }
      btns.push(T('continue'));
    } else {
      // Fremder Fund: Abschrift über alle Frequenzen
      const who = known ? esc(s.factions[c.by].name) : T('nsUnknownCap');
      if (introSeht) { steps.push(vframe({ bg: 'ev:vmbg', kind: 'office', person: varoFig(170), tag: `${I('ruin')} ${T('varoName')} · ${T('varoRoleFull')}`, sub: T('sehtIntro'), big: true })); btns.push(`${I('clip')} ${T('vmOpenAtt')}`); }
      const gain = c.src !== 'mission' ? gainStory(s, c, who) : '';
      steps.push(diary + `<div class="il-src" style="--c:${c.by != null ? s.factions[c.by].color : '#888'}"><span class="dot"></span><b>${T('vmFoundBy', { name: who })}</b><small class="sub">${esc(howText(s, c.by, c))}</small></div>${gain ? `<p class="sub rival-gain">${I('info')} ${gain}</p>` : ''}${mapRow(s, sysId)}`);
      btns.push(T('continue'));
    }
    const top = live ? T('vmUrgent') : self ? T('vmArchive') : T('vmTranscript');
    const role = self ? T(c.src === 'site' ? 'vmSiteAt' : 'vmDigAt', { where }) : T('sehtRole', { n });
    return vmCall({ cls: `ch-call ${live ? 'urgent' : ''}`, top, who: self ? T('varoName') : T('sehtName'), role, steps, btns, connect: live,
      onStep: k => { if (live && k === 0) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research'); } });
  }
  // Unsere Antwort an Dr. Varo: anwenden, ihre Reaktion und die Folgen in derselben Botschaft zeigen
  function pickChapter(n, opt) {
    const s = UI.state, r = SY().pick(s, 0, +n, opt); if (!r) return;
    ST.Audio.sfx('fanfare');
    const c = s.story.chapters.find(x => x.n === +n);
    if (UI.vmReplace && c) UI.vmReplace(chResult(s, c, +n, ''));
    UI.refresh();
    // Ein dabei gefundener Splitter bekommt danach seine eigene Botschaft
    if (r.splinter) { const m = s.messages.filter(x => x.fid === 0 && x.key === 'msgSplinter').pop(); const done = UI.modalCleanup; UI.modalCleanup = () => { if (m) showSplinter(m).then(() => done && done()); else if (done) done(); }; }
  }
  // Mission erfüllt (von uns oder anderen) oder Wächter-Angriff gescheitert
  function showMission(msg) {
    const s = UI.state, id = msg.mission, p = msg.params || {}, by = p.by, self = by === 0, st = s.story, m = st.missions[id];
    const name = whoName(s, by), fail = msg.key === 'msgGuardianFail', col = s.factions[by].color;
    let title, lead, fx = [], bg, kind = '', attrs = '';
    if (fail) {
      title = self ? T('misFailSelf') : T('misFailOther', { name });
      lead = T('misFailLead', { sys: esc(p.sys), lost: p.lost, dmg: p.dmg });
      if (self) fx.push(['-', 'shipsLost', p.lost]);
      fx.push(['+', 'guardianDmg', p.dmg]);
      bg = 'ev:guardian'; kind = 'lost';
    } else {
      title = self ? T('misWonSelf', { mission: T('misT_' + id) }) : T('misWonOther', { mission: T('misT_' + id), name });
      lead = T('misLead_' + id);
      const rw = m.reward || {};
      if (self && id === 'beacon') fx = [['+', 'sensorsUp', rw.sensors], ['+', 'mapAll', rw.map]];
      if (self && id === 'guardian') { fx = [['+', 'weaponsUp', rw.weapons], ['+', 'leviathan']]; if (p.lost) fx.push(['-', 'shipsLost', p.lost]); }
      if (!self) lead += ' ' + T('misOtherNote', { name });
      if (id === 'beacon') { bg = 'ev:beacon'; attrs = 'data-cls="scout"'; } else if (id === 'guardian') { bg = 'ev:guardian'; kind = 'won'; } else { bg = 'ev:lore'; kind = 9; }
    }
    const say = `${self ? T(fail ? 'vmMisFail' : 'vmMisWon') + ' ' : ''}${lead}`.replace(/<[^>]+>/g, '');
    const step = vframe({ bg, kind, attrs, color: col, pip: varoFig(84), tag: `${I('ruin')} ${title} · ${esc(s.systems[m.sysId].name)}`, sub: say, big: true }) + gainList(fx, self ? T('chrReward') : T('chYourFx'));
    return vmCall({ cls: 'mis-call', top: self ? T('vmIncoming') : T('vmTranscript'), who: T('varoName'), role: T('misKicker', { mission: T('misT_' + id) }), steps: [step], btns: [T('continue')], connect: self,
      onStep: () => ST.Audio.sfx(fail ? 'explosion' : 'fanfare') });
  }
  // Ein Siegel ist geöffnet und sein Wächter erwacht: Dr. Varo meldet sich von der Grabung
  function showSealGuard(msg) {
    const s = UI.state, p = msg.params || {}, pl = s.planets[msg.planetId]; if (!pl) return Promise.resolve();
    const mine = Math.max(0, ...s.fleets.filter(fl => fl.owner === 0 && G.fleetArmed(fl)).map(fl => G.fleetPower(s, fl)));
    const fx = [['-', 'sgYard'], ['!', 'sgFleets'], ['=', 'grdPow', Math.round(mine), p.hp], ['+', 'sgPrize']];
    const say = T('vmSealGuard', { planet: esc(pl.name) });
    const step = vframe({ bg: 'ev:guardian', kind: '', color: s.factions[0].color, pip: varoFig(84), tag: `${I('ruin')} ${T('sgTitle')} · ${esc(pl.name)}`, sub: say, big: true }) + gainList(fx, T('sgFxHead'));
    return vmCall({ cls: 'mis-call', top: T('vmIncoming'), who: T('varoName'), role: T('sgRole'), steps: [step], btns: [T('continue')], connect: true, onStep: () => ST.Audio.sfx('explosion') });
  }
  // Der Wächter ist erreicht: Kade meldet die Lage mit Siegchance, der Spieler greift an oder wartet ab
  const kadeFig = sz => `<canvas class="face advisor" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-color="${UI.state.factions[0].color}" data-advisor="1" data-bare="1" data-talk="1"></canvas>`;
  function grdReply(s) {
    const o = SY().guardianOdds(s, 0); if (!o) return '';
    const pct = Math.round(o.odds * 100);
    const fxA = [[pct >= 50 ? '+' : '?', 'grdOdds', pct], ['=', 'grdPow', Math.round(o.mine), Math.round(o.hp)], ['+', 'weaponsUp', G.lvl(s.factions[0], 'weapons') + 1], ['+', 'leviathan'], ['!', 'grdRisk']];
    const fxW = [['=', 'grdWaitFx'], ['?', 'grdWaitRisk']];
    return replyBox(T('grdAskHead'), [{ action: 'grd-attack', data: '', label: T('grdAtk'), hint: T('grdAtkH'), fx: fxA }, { action: 'grd-wait', data: '', label: T('grdWait'), hint: T('grdWaitH'), fx: fxW }]);
  }
  function showGuardianAsk(msg) {
    const s = UI.state, m = s.story.missions.guardian, mo = SY().openMission(s);
    if (!m || !mo || mo.id !== 'guardian') return Promise.resolve();
    const reply = grdReply(s); if (!reply) return Promise.resolve();
    const p = msg.params || {}, sys = esc(s.systems[m.sysId].name), col = s.factions[0].color;
    const tried = m.tried && m.tried[0] != null;
    const steps = [
      vframe({ bg: 'ev:guardian', kind: 'watch', color: col, pip: kadeFig(84), tag: `${I('ruin')} ${T('grdTag', { sys })}`, sub: T(tried ? 'grdAsk1b' : 'grdAsk1', { fleet: esc(p.fleet || ''), sys }), big: true }),
      vframe({ bg: 'ev:vmbg', kind: 'bridge', person: kadeFig(170), tag: `${I('weapons')} ${T('advisorName')} · ${T('kdRole')}`, sub: T('grdAsk2'), big: true }) + reply,
    ];
    return vmCall({ cls: 'grd-call urgent no-chr', top: T('vmUrgent'), who: T('advisorName'), role: T('kdRole'), steps, btns: [`${I('next')} ${T('continue')}`, T('continue')], connect: true, sfx: 'alarm' });
  }
  function pickGuardian(on) {
    const s = UI.state; SY().orderGuardian(s, 0, on);
    ST.Audio.sfx(on ? 'alarm' : 'click');
    UI.vmReplace && UI.vmReplace(vframe({ bg: 'ev:vmbg', kind: 'bridge', person: kadeFig(170), tag: `${I(on ? 'weapons' : 'check')} ${T(on ? 'grdAtk' : 'grdWait')}`, sub: T(on ? 'grdAtkR' : 'grdWaitR'), big: true }));
    UI.refresh();
  }
  // Unsere Entscheidung im Archiv: Seht spricht, dann antworten wir
  function showChoice() {
    const s = UI.state; if (!s.story || s.story.pendingChoice !== 0) return Promise.resolve();
    const fx = SY().choiceFx(s, 0);
    const c5 = s.story.chapters.find(x => x.n === 5 && x.by === 0 && x.pick);
    const steps = [
      vframe({ bg: 'ev:lore', kind: 9, person: figure('seht', 170, 'data-talk="1" data-bare="1"'), tag: `${I('ruin')} ${T('sehtName')} · ${T('sehtRoleFinal')}`, sub: T('sehtFinal'), big: true }),
      vframe({ bg: 'ev:lore', kind: 9, pip: figure('seht', 84), tag: `${I('help')} ${T('chTitle')}`, sub: `${T('chLead')}${c5 ? ' ' + T('chEcho5' + c5.pick) : ''}`.replace(/<[^>]+>/g, ''), big: true })
        + replyBox(T('vmChoiceHead'), SY().CHOICES.map(k => ({ action: 'story-choose', data: `data-opt="${k}"`, label: T('chT_' + k), hint: T('chH_' + k), fx: fx[k] }))),
    ];
    return vmCall({ cls: 'choice-call urgent', top: T('vmUrgent'), who: T('sehtName'), role: T('sehtRoleFinal'), steps, btns: [`${I('next')} ${T('vmToDecide')}`, T('continue')], connect: true,
      onStep: k => { if (k === 0) ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare'); } });
  }
  // Ausgang der Wahl (für alle sichtbar)
  function showChoiceResult() {
    const s = UI.state, c = s.story && s.story.choice; if (!c) return Promise.resolve();
    const name = whoName(s, c.by), self = c.by === 0, f = s.factions[0];
    const mine = [];
    if (c.opt === 'awaken') { if (self) mine.push(['+', 'resPct', SY().FX.awakenRes * 100], ['-', 'attAll', -SY().FX.awakenAtt]); }
    else if (c.opt === 'seal') { if (self) mine.push(['+', 'shieldPct', (SY().FX.sealShield + (f.storySealExtra || 0)) * 100], ['+', 'defPct', SY().FX.sealDef * 100]); mine.push(['-', 'ruinsClosed', s.planets.filter(p => p.ruin && p.ruin.sealed).length]); }
    else { mine.push(['+', 'resPct', SY().FX.shareRes * 100]); }
    const head = self ? T('chDoneSelf', { opt: T('chT_' + c.opt) }) : T('chDoneOther', { name, opt: T('chT_' + c.opt) });
    const step = vframe({ bg: 'ev:choice', kind: c.opt, color: s.factions[c.by].color, pip: varoFig(84), tag: `${I('ruin')} ${head}`, sub: T('chEnd_' + c.opt, { name: self ? f.name : name }).replace(/<[^>]+>/g, ''), big: true }) + gainList(mine, T('chYourFx'));
    return vmCall({ cls: 'choice-call', top: self ? T('vmArchive') : T('vmTranscript'), who: T('varoName'), role: T('chKicker'), steps: [step], btns: [T('continue')], connect: false,
      onStep: () => ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare') });
  }
  // Übersicht: alle Kapitel, aktuelle Mission, wer was gefunden hat
  // Reiter Geschichte: oben alle offenen Aufträge als Kärtchen, darunter Kapitel, Wettlauf und Relikte zum Aufklappen
  function storyOpenCards(s) {
    const st = s.story, Y = SY(), cards = [];
    if (st.pendingChoice === 0) cards.push(taskCard({ icon: 'ruin', name: T('chTitle'), goalTxt: T('chLead'), cur: 0, goal: 1, num: '', noBar: true, cls: 'tc-story',
      act: `<button class="btn small icon primary" data-action="story-decide" ${tip(T('chTitle'))}>${I('next')}</button>` }));
    for (const c of st.chapters.filter(x => x.unread)) cards.push(taskCard({ icon: 'mail', name: T('loreT_' + c.n), goalTxt: `„${T('loreG_' + c.n)}“`, cur: 1, goal: 1, num: '', noBar: true, reward: `<span class="tag new-tag">${T('chrNew')}</span>`, cls: 'tc-story',
      act: `<button class="btn small icon primary" data-action="lore" data-id="${c.n}" ${tip(T('chrRead'))}>${I('next')}</button>` }));
    const mo = Y.openMission(s), nx = Y.nextStep(s);
    if (mo) {
      const m = st.missions[mo.id], sys = s.systems[m.sysId], reach = G.inRange(s, 0, sys);
      let extra = `<button class="btn small" data-action="story-goto" data-id="${m.sysId}">${I('star')} ${T('misGoto')}</button>`, det = T('misR_' + mo.id) + (reach ? '' : '<br>' + T('misOutOfRange'));
      if (mo.id === 'guardian' && m.hp) {
        const mine = Math.max(0, ...s.fleets.filter(fl => fl.owner === 0 && G.fleetArmed(fl)).map(fl => G.fleetPower(s, fl)));
        det += '<br>' + T('misStrength', { hp: fmt(m.hp), mine: fmt(mine) });
        if (m.open != null && m.done == null && s.fleets.some(fl => fl.owner === 0 && fl.systemId === m.sysId && fl.dest == null && G.fleetArmed(fl))) {
          const on = m.order && m.order[0] != null;
          extra = `<button class="btn small ${on ? '' : 'primary'}" data-action="grd-toggle">${I(on ? 'close' : 'weapons')} ${T(on ? 'grdCancel' : 'grdAtk')}</button>` + extra;
        }
      }
      cards.push(taskCard({ icon: 'goal', name: T('misT_' + mo.id), goalTxt: T('misD_' + mo.id, { sys: esc(sys.name) }), detail: det, cur: 0, goal: 1, num: esc(sys.name), noBar: true, extra, pin: 'mis:' + mo.id, cls: 'tc-story' }));
    } else if (nx && st.pendingChoice !== 0) {
      const txt = nx.kind === 'frag' ? (nx.banked ? T('chrNeedBanked') : T('chrNeedFrag')) : T('chrNeedMission', { mission: T('misT_' + nx.mission) });
      cards.push(taskCard({ icon: 'ruin', name: T('bkNextCh'), goalTxt: txt, cur: nx.banked ? 1 : 0, goal: 1, num: '', noBar: true, cls: 'tc-story' }));
    }
    return cards;
  }
  function taskHistory(s) {
    const tasks = s.ithran?.tasks;
    if (!tasks) return '';
    const done = IT().TASK_ORDER.filter(id => tasks[id]?.done != null).sort((a,b) => tasks[b].done - tasks[a].done);
    if (!done.length) return '';
    return `<details class="task-archive" open><summary>${T('taskArchive')} · ${done.length}</summary>${done.map(id => {
      const t = tasks[id];
      const result = t.by===0 ? T('taskOurs') : T(t.late?'taskAlready':'taskLost')+' · '+whoName(s,t.by);
      return `<div><b>${T('tsk_'+id)}</b><span>${result}</span><small>${T('turn')} ${t.done}</small></div>`;
    }).join('')}</details>`;
  }
  function chronicleHtml(s) {
    const st = s.story, Y = SY(), known = st.chapters.length;
    const open = storyOpenCards(s), chr = chrSide(s, true);
    const fold = UI.bookFold || (UI.bookFold = {});
    const sec = (id, icon, label, count, body) => `<button class="bk-fold ${fold[id] ? 'on' : ''}" data-action="bk-fold" data-id="${id}">${I(icon)}<b class="grow">${label}</b><span class="count">${count}</span>${I(fold[id] ? 'up' : 'next', 'bk-fold-arr')}</button>${fold[id] ? `<div class="bk-fold-body">${body}</div>` : ''}`;
    // Kapitel: je Akt die bekannten Kapitel und Zwischenspiele als Kärtchen, verborgene als eine Zeile
    let chapters = '';
    for (let a = 1; a <= 3; a++) {
      const rows = []; let hidden = 0;
      for (let n = 1; n <= Y.CHAPTERS; n++) {
        if (Y.act(n) !== a) continue;
        const c = st.chapters.find(x => x.n === n);
        if (!c) { hidden++; continue; }
        const col = c.by != null ? s.factions[c.by].color : '#888';
        rows.push(taskCard({ icon: 'ruin', name: T('loreT_' + n), goalTxt: `„${T('loreG_' + n)}“`, detail: T('bkFoundBy', { who: whoName(s, c.by) }), cur: 1, goal: 1, num: '', noBar: true, reward: `<span class="chr-by" style="--c:${col}"><span class="dot"></span></span>`, rwTip: T('bkFoundBy', { who: whoName(s, c.by) }), cls: 'tc-ch',
          act: `<button class="btn small icon" data-action="lore" data-id="${n}" ${tip(T('chrRead'))}>${I('next')}</button>` }));
        const it = s.ithran;
        if (it) {
          const grp = IT().SPLINTERS.filter(x => x.g === n), have = grp.filter(x => it.splinters[x.id]).length;
          rows.push(taskCard({ icon: 'star', name: T('ilKicker', { g: n }) + (it.interludes[n] ? ': ' + T('ilT_' + n) : ''), cur: have, goal: grp.length, reward: '', cls: 'tc-il',
            act: have ? `<button class="btn small icon" data-action="interlude" data-id="${n}" ${tip(T('chrSideRead'))}>${I('next')}</button>` : '' }));
        }
      }
      const trl = (st.trailers || {})[a] ? `<button class="btn small" data-action="act-trailer" data-id="${a}">${I('next')} ${T('chrTrailer')}</button>` : '';
      chapters += `<div class="bk-act"><span>${T('chrAct_' + a)}</span><span class="grow"></span>${hidden ? `<span class="bk-hidden">${I('lock')} ${T('bkChHidden', { n: hidden })}</span>` : ''}${trl}</div>${rows.length ? `<div class="tc-list tc-grid">${rows.join('')}</div>` : ''}`;
    }
    const rc = Y.race(s), top = rc.length ? rc[0].pts : 0;
    const stand = rc.map((x, i) => `<li class="${x.fid === 0 ? 'me' : ''}" style="--c:${s.factions[x.fid].color}"><span class="rk-n">${i + 1}</span><span class="dot"></span><b class="grow ellipsis">${whoName(s, x.fid)}</b>
      <span class="rc-v" ${tip(T('raceCh'))}>${I('ruin')}${x.ch}</span><span class="rc-v" ${tip(T('raceSpl'))}>${I('star')}${x.spl}</span><span class="rc-v" ${tip(T('raceRel'))}>${I('wonder')}${x.rel}</span><b class="rc-pts" ${tip(T('racePts'))}>${x.pts}</b>
      <i class="rc-bar" style="width:${top ? Math.round(x.pts / top * 100) : 0}%"></i></li>`).join('');
    const sitesDone = st.sites.filter(x => x.by != null).length, [o, m] = sealCount(s);
    const choice = st.choice ? `<button class="btn small" data-action="story-choice-show">${I('ruin')} ${T('chT_' + st.choice.opt)} · ${whoName(s, st.choice.by)}</button>` : '';
    const myRank = rc.findIndex(x => x.fid === 0) + 1;
    const relN = s.ithran ? Object.keys(s.ithran.relics || {}).filter(k => s.ithran.relics[k] === 0).length : 0;
    return `<div class="bk-story">
      <h3>${I('goal')} ${T('bkOpenStory')}<span class="count">${open.length + chr.n}</span><button class="btn small icon bk-help" ${tip(T('chrIntro'))}>${I('help')}</button></h3>
      <div class="tc-list tc-grid">${open.join('')}${chr.tasks}</div>${chr.n ? '' : open.length ? '' : `<p class="sub tc-empty">${known >= Y.CHAPTERS ? T('chrDone') : T('chrNoMission')}</p>`}
      ${taskHistory(s)}
      ${chr.rumN ? `<h3>${I('help')} ${T('chrRumors')}<span class="count">${chr.rumN}</span></h3><div class="tc-list tc-grid">${chr.rum}</div>` : ''}
      <div class="bk-folds">
      ${sec('ch', 'ruin', T('bkChapters'), `${known} / ${Y.CHAPTERS}`, chapters)}
      ${sec('race', 'rank', T('raceTitle'), myRank ? T('bkPlace', { n: myRank }) : '–', `<ul class="chr-stand race-board">${stand || `<li class="sub">–</li>`}</ul><p class="sub">${T('chrSites', { n: sitesDone, m: st.sites.length })} · ${T('sealedOpen', { n: o, m })}</p>${choice}`)}
      ${s.ithran ? sec('rel', 'wonder', T('relTitle'), relN, chrExtras(s)) : ''}
      </div></div>`;
  }
  function openChronicle() { return openBook('story'); }
  function showLore(plId, stage) {
    const s = UI.state, pl = s.planets[plId], r = pl.ruin, f = s.factions[0];
    let inner;
    if (stage !== 3) return Promise.resolve();
    inner = `<div class="sub">${T('dig_3')} · ${esc(pl.name)}</div><h2>${T('rw_' + r.reward)}</h2><p class="lore-text">${T('rwd_' + r.reward)}</p>`;
    return seqPromise(res => {
      openModal(`<div class="celebrate lore"><div class="rays"></div><div class="lore-glyph">${I('ruin')}</div>${inner}
        <div class="actions center"><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'celebrate-modal unlock-modal lore-modal');
      UI.modalCleanup = res;
      ST.Audio.jingle(stage === 3 ? 'milestone' : 'research', true) || ST.Audio.sfx('research');
    });
  }
  function openLore(n) { showChapter(+n, true); }

  // Eine Folge einer Ereignis-Option: + gut, - schlecht, ? Chance, ! Risiko, = Hinweis
  function eventFx([sign, kind, n, m]) {
    const cls = { '+': 'good', '-': 'bad', '?': 'risk', '!': 'bad risk', '=': 'info' }[sign];
    const num = v => (v == null || typeof v !== 'number' ? v : fmt(v, 1));
    let txt = T('fx_' + kind, { n: kind === 'dmgB' ? T('b_' + n) : num(n), m: num(m) });
    // Vorzeichen setzt das CSS-Symbol davor (+ grün, − rot)
    return `<li class="${cls}">${txt}</li>`;
  }
  // Ereignis mit zwei Entscheidungen
  function showEvent() {
    const s = UI.state, ev = s.pendingEvent; if (!ev) return Promise.resolve();
    const pl = s.planets[ev.planetId];
    if (!pl || pl.owner !== 0) { s.pendingEvent = null; return Promise.resolve(); }
    const opts = ST.Events.options(s), ep = Object.assign({}, ev.v || {}, { planet: esc(pl.name) });
    return seqPromise(res => {
      openModal(`<div class="event-modal">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="250" data-scene="ev:${ev.id}" data-planet="${pl.id}"></canvas>
          <div class="event-hero"><canvas class="portrait" width="64" height="64" data-planet="${pl.id}"></canvas>
          <div class="grow"><div class="sub">${I('event')} ${T('eventTitle')} · ${esc(pl.name)}</div><h2>${T('ev_' + ev.id)}</h2></div></div></div>
        <p class="lead">${T('evt_' + ev.id, ep)}</p>
        <div class="event-opts">${opts.map(o => `<button class="event-opt" data-action="event-choose" data-opt="${o.key}" ${o.ok ? '' : 'disabled'}>
          <b>${T('evo_' + ev.id + '_' + o.key, ep)}</b><span class="sub">${T('evh_' + ev.id + '_' + o.key, ep)}</span>
          <ul class="ev-fx">${o.fx.map(eventFx).join('')}</ul>${o.miss ? `<span class="ev-miss">${I('lock')} ${o.miss[0] === 'other' ? T('evMissOther') : T('evMiss', { what: T('fx_' + o.miss[0], { n: fmt(o.miss[1]) }) })}</span>` : ''}</button>`).join('')}</div></div>`, opts.length > 2 ? 'event event3' : 'event');
      UI.modalCleanup = res;
      ST.Audio.sfx('select');
    });
  }

  // Ausgang eines Ereignisses im selben Fenster: erst eine kurze animierte Zwischenphase
  // (Sonde unterwegs, Gefecht, Bergung …), dann das Ergebnis mit Bild, Belohnungen zum Hochzählen und Jingle.
  // Ein Klick aufs Bild, „Überspringen“, Leertaste oder Esc springt sofort zum Ergebnis.
  const EV_RES = ['credits', 'ore', 'crystal', 'research', 'pop', 'morale'];
  function eventTone(r) {
    if (r.variant === 'lost') return 'bad';
    return r.fx.some(e => e[0] === '+') ? 'good' : 'calm';
  }
  function playEvent(r) {
    const s = UI.state, pl = s.planets[r.planetId];
    let modal = $('#modal-root .modal.event');
    if (!modal || !modal.querySelector('.event-modal')) {
      // Kein offenes Ereignisfenster (z. B. Aufruf von außen): Grundgerüst neu aufbauen
      openModal(`<div class="event-modal"><div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="250" data-scene="ev:${r.id}" data-planet="${pl.id}"></canvas>
        <div class="event-hero"><canvas class="portrait" width="64" height="64" data-planet="${pl.id}"></canvas><div class="grow"><div class="sub"></div><h2></h2></div></div></div><p class="lead"></p><div class="event-opts"></div></div>`, 'event');
      modal = $('#modal-root .modal.event');
    }
    const box = modal.querySelector('.event-modal'), cv = box.querySelector('canvas.ev-scene');
    const sub = box.querySelector('.event-hero .sub'), h2 = box.querySelector('.event-hero h2');
    const ep = Object.assign({}, r.params || {}, { planet: esc(pl.name) });
    const optLabel = T('evo_' + r.id + '_' + r.opt, ep);
    cv.dataset.color = s.factions[0].color;
    const setScene = (scene, kind, extra) => {
      cv.dataset.scene = 'ev:' + scene; cv.dataset.kind = kind; delete cv.dataset.t0;
      cv.dataset.nofade = '1'; if (extra) Object.assign(cv.dataset, extra); else delete cv.dataset.tone;
    };
    // Angekündigter Überfall (raid) nutzt die Bilder der Piraten. Kämpfen führt bei beiden zur echten Schlacht am Rundenende und kommt nicht hierher
    const scId = r.id === 'raid' ? 'pirates' : r.id, scOpt = r.opt;
    delete cv.dataset.extra;
    // Phase 1: Zwischenszene
    const dur = r.chance ? 3400 : 2300;
    modal.classList.add('locked');
    box.classList.add('phase');
    sub.innerHTML = `${I('event')} ${optLabel} · ${esc(pl.name)}`;
    box.querySelector('.lead').outerHTML = `<p class="lead ev-phase-text"><span class="ev-live"></span>${T('evp_' + r.id + '_' + r.opt, ep)}</p>`;
    box.querySelector('.event-opts').outerHTML = `<div class="ev-phase-bar"><div class="ev-progress"><i style="animation-duration:${dur}ms"></i></div>
      <button class="btn small ghost" data-action="event-skip">${I('next')} ${T('evSkip')}</button></div>`;
    setScene('phase', scId + '_' + scOpt);
    cv.dataset.action = 'event-skip';
    ST.Audio.sfx('select');
    const beats = [];
    if (r.id === 'anomaly' && r.opt === 'probe') [600, 1500, 2400].forEach(ms => beats.push(setTimeout(() => ST.Audio.sfx('select'), ms)));
    return seqPromise(res => {
      const prev = UI.modalCleanup;
      UI.modalCleanup = () => { stop(); prev && prev(); res(); };
      let shown = false;
      const timer = setTimeout(reveal, dur);
      function stop() { clearTimeout(timer); beats.forEach(clearTimeout); UI.evSkip = null; }
      UI.evSkip = reveal;
      // Phase 2: Ergebnis
      function reveal() {
        if (shown || !box.isConnected) return; shown = true; stop();
        const tone = eventTone(r) === 'calm' && r.twist && r.twist.good ? 'good' : eventTone(r), p = r.params;
        modal.classList.remove('locked');
        box.classList.remove('phase'); box.classList.add('result-modal', tone === 'bad' ? 'lost' : 'won', 'tone-' + tone);
        delete cv.dataset.action;
        setScene('outcome', scId + '_' + scOpt + (r.variant ? '_' + r.variant : ''), { tone, tw: r.twist ? (r.twist.good ? 'good' : 'bad') : '' });
        sub.innerHTML = `${I('event')} ${T('eventOutcome')} · ${esc(pl.name)}`;
        h2.innerHTML = T('evx_' + r.id + '_' + r.opt + (r.variant ? '_' + r.variant : ''), ep);
        const chips = r.fx.filter(e => EV_RES.includes(e[1]) && e[2] != null && (e[0] === '+' || e[0] === '-'));
        const rest = r.fx.filter(e => !chips.includes(e));
        box.querySelector('.ev-phase-text').outerHTML = `<p class="lead">${T(r.key, p)}</p>`;
        box.querySelector('.ev-phase-bar').outerHTML = `${chips.length ? `<div class="ev-rewards">${chips.map((e, i) => `<div class="ev-chip ${e[0] === '+' ? 'good' : 'bad'}" style="animation-delay:${120 + i * 140}ms">
            ${I(e[1])}<b data-count="${e[2]}" data-sign="${e[0] === '+' ? '+' : '−'}">${e[0] === '+' ? '+' : '−'}0</b><small>${T(e[1] === 'pop' ? 'evPopUnit' : e[1])}</small></div>`).join('')}</div>` : ''}
          ${rest.length ? `<ul class="ev-fx big">${rest.map(eventFx).join('')}</ul>` : ''}
          ${r.twist ? `<div class="ev-twist ${r.twist.good ? 'good' : 'bad'}"><div class="tw-head">${I(r.twist.good ? 'rank' : 'event')}<b>${T(r.twist.good ? 'twGood' : 'twBad')}</b></div><p>${T('evw_' + r.id + '_' + r.twist.k, ep)}</p><ul class="ev-fx">${r.twist.fx.map(eventFx).join('')}</ul></div>` : ''}
          <div class="arr-foot"><span></span><button class="btn primary" data-action="close-modal">${T('arrOk')}</button></div>`;
        // Zahlen zählen hoch
        box.querySelectorAll('.ev-chip b[data-count]').forEach((b, i) => {
          const n = +b.dataset.count, t0 = performance.now() + 120 + i * 140, d = 900;
          const step = now => { if (!b.isConnected) return; const k = Math.max(0, Math.min(1, (now - t0) / d)), e = 1 - Math.pow(1 - k, 3);
            b.textContent = b.dataset.sign + fmt(n * e, n % 1 ? 1 : 0); if (k < 1) requestAnimationFrame(step); };
          requestAnimationFrame(step);
        });
        if (tone === 'good') { ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare'); }
        else if (tone === 'bad') ST.Audio.sfx('explosion');
        else ST.Audio.sfx('build');
        if (r.twist) setTimeout(() => box.isConnected && ST.Audio.sfx(r.twist.good ? 'fanfare' : 'alarm'), 1500);
        const btn = box.querySelector('.arr-foot .btn'); btn && btn.focus({ preventScroll: true });
      }
    });
  }
  function showEventResult(r) { return playEvent(r); }

  // Flotten am Ziel: Bühnenbild der Ankunft, dazu pro Flotte die Lage vor Ort und passende Knöpfe
  function arrivalInfo(s, a) {
    const fl = s.fleets.find(x => x.id === a.fleetId && x.owner === 0);
    const sys = s.systems[a.sysId];
    const pls = sys.planets.map(id => s.planets[id]).filter(pl => G.planetVisible ? G.planetVisible(s, 0, pl) : true);
    const acts = [], rowActs = {};
    let txt, cls = '';
    if (!fl) { txt = T('arrLost'); cls = 'neg'; }
    else {
      const own = pls.filter(p => p.owner === 0), enemy = pls.filter(p => p.owner != null && p.owner !== 0), free = pls.filter(p => p.owner == null);
      const parts = [];
      if (own.length) parts.push(T('arrOwn', { list: own.map(p => esc(p.name)).join(', ') }));
      if (enemy.length) parts.push(T('arrEnemy', { list: enemy.map(p => `${esc(p.name)} (${esc(s.factions[p.owner].name)})`).join(', ') }));
      if (free.length) parts.push(T('arrFree', { n: free.length }));
      if (!pls.length) parts.push(T('arrEmpty'));
      txt = parts.join(' ');
      // Aktionen stehen direkt in der jeweiligen Planetenzeile, nicht mehr als lose Knöpfe darunter
      for (const pl of pls) {
        const a = [];
        if (fl.ships.colony && G.canColonize(s, 0, pl)) a.push(`<button class="btn primary small" data-action="colonize" data-close="1" data-fleet="${fl.id}" data-id="${pl.id}">${I('planets')} ${T('colonize')}</button>`);
        if (G.invasionPossible(s, fl, pl)) { const iv = invadeInfo(s, fl, pl); a.push(`<button class="btn danger small" data-action="invade" data-close="1" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(iv.tip)}>${I('troops')} ${T('invadeShort')} ${iv.c}\u00a0%</button>`); }
        if (a.length) rowActs[pl.id] = a.join('');
      }
      if (fl.ships.colony && free.length && !Object.keys(rowActs).length) txt += ' ' + T('arrNeedTech');
      acts.push(`<button class="btn small" data-action="select-fleet" data-id="${fl.id}">${I('fleet')} ${T('arrShowFleet')}</button>`);
    }
    const ships = Object.entries(a.ships).map(([c, n]) => `<span class="arr-ship"><canvas class="ship-ico" width="26" height="18" data-ship="${c}" data-color="${s.factions[0].color}"></canvas>${n}×</span>`).join('');
    const main = Object.keys(a.ships).sort((x, y) => (D.SHIPS[y].size || 0) - (D.SHIPS[x].size || 0))[0];
    // Draufsicht des Systems und kurze Liste der Planeten, damit sofort klar ist, wo die Flotte steht
    const plRow = p => {
      const st = p.owner === 0 ? `<span class="pos">${T('discYours')}</span>` : p.owner != null ? `<span style="color:${s.factions[p.owner].color}">${esc(s.factions[p.owner].name)}</span>`
        : G.canColonize(s, 0, p) ? `<span class="pos">${T('colonizable')}</span>` : `<span class="sub">${I('lock')} ${T('free')}</span>`;
      return `<li data-hl="${p.id}" class="${rowActs[p.id] ? 'has-act' : ''}"><canvas class="portrait" width="26" height="26" data-planet="${p.id}"></canvas><span class="grow"><b>${esc(p.name)}</b>${p.ruin && p.ruin.stage < 3 ? ' <span class="tip-ruin">◆</span>' : ''}<small class="sub"> ${T('planetType_' + p.type)} · ${T('discSize', { n: p.size })}</small></span>${rowActs[p.id] ? `<span class="pl-acts">${rowActs[p.id]}</span>` : st}</li>`;
    };
    const map = `<div class="arr-body"><canvas class="scene sysmap" width="250" height="140" data-scene="ev:sysmap" data-star="${sys.star}" data-planets="${pls.map(p => p.id).join(',')}" data-cls="${main || 'fighter'}" data-color="${s.factions[0].color}"></canvas>
      <ul class="arr-planets">${pls.length ? pls.map(plRow).join('') : `<li class="sub">${T('arrEmpty')}</li>`}</ul></div>`;
    return `<div class="arr-row ${cls}"><div class="arr-top"><b>${I('star')} ${esc(sys.name)} <small class="sub">· ${T('star_' + sys.star)}</small></b><span class="arr-ships">${ships}</span></div>${map}<p>${txt}</p>${acts.length ? `<div class="arr-acts">${acts.join('')}</div>` : ''}</div>`;
  }
  function showArrivals(list) {
    const s = UI.state; if (!list || !list.length) return Promise.resolve();
    const a0 = list[0], sys = s.systems[a0.sysId];
    const pl = sys.planets.map(id => s.planets[id]).sort((x, y) => (y.owner === 0) - (x.owner === 0) || (y.owner != null) - (x.owner != null))[0];
    const main = Object.entries(a0.ships).sort((x, y) => (D.SHIPS[y[0]].size || 0) - (D.SHIPS[x[0]].size || 0))[0];
    return seqPromise(res => {
      openModal(`<div class="event-modal arrival-modal">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="150" data-scene="ev:arrival" ${pl ? `data-planet="${pl.id}"` : ''} data-cls="${main ? main[0] : 'fighter'}" data-color="${s.factions[0].color}"></canvas>
          <div class="event-hero"><div class="grow"><div class="sub">${I('fleet')} ${T('arrKicker')}</div><h2>${list.length === 1 ? T('arrTitleOne', { sys: esc(sys.name) }) : T('arrTitleMany', { n: list.length })}</h2></div></div></div>
        <div class="arr-list">${list.map(a => arrivalInfo(s, a)).join('')}</div>
        <div class="arr-foot"><label class="check sub"><input type="checkbox" data-action="arrivals-pref" ${ST.Save.getPref('arrivals', true) ? 'checked' : ''}> ${T('arrPref')}</label><button class="btn primary" data-action="close-modal">${T('arrOk')}</button></div></div>`, 'event');
      UI.modalCleanup = res;
      ST.Audio.sfx('select');
    });
  }

  // Ursache einer Entdeckung als kurzer Name: „Flotte 2“, „Sternwarte Terra“, „Spione bei Vesk“ …
  function discSrc(k, n) { return T('dsrc_' + k, { n: n || '' }); }
  // Eine Zeile für das Systemfeld: wer hat es wann entdeckt (Besuch) oder erfasst (Sensoren, Karten, Hinweise)
  function discLine(s, sysId) {
    const d = (s.factions[0].disc || {})[sysId]; if (!d) return '';
    if (d.v) return T('discFoundBy', { t: d.v.t, by: esc(d.v.n) });
    if (d.k === 'start') return T('discKnownStart');
    return T('discChartedBy', { t: d.t, by: esc(discSrc(d.k, d.n)) });
  }
  // Entdecker-Zeile der Szene: Flotte mit Schiffen, Herkunft und Reisedauer
  function discoverer(s, arrivals) {
    const a = arrivals[0]; if (!a) return '';
    const col = s.factions[0].color;
    const main = Object.keys(a.ships).sort((x, y) => (D.SHIPS[y].size || 0) - (D.SHIPS[x].size || 0))[0] || 'scout';
    const ships = Object.entries(a.ships).sort((x, y) => (D.SHIPS[y[0]].size || 0) - (D.SHIPS[x[0]].size || 0)).map(([c, n]) => `${n} ${T('s_' + c)}`).join(', ');
    const bits = [ships];
    if (a.from != null && s.systems[a.from]) bits.push(T('discFrom', { sys: esc(s.systems[a.from].name) }));
    if (a.days) bits.push(a.days === 1 ? T('discDaysOne') : T('discDays', { n: a.days }));
    const more = arrivals.length > 1 ? ` <span class="sub">${T('discMore', { n: arrivals.length - 1 })}</span>` : '';
    return `<div class="disc-by"><canvas class="ship-ico" width="34" height="22" data-ship="${main}" data-color="${col}"></canvas><b>${esc(a.name || '')}</b><span class="sub ellipsis">${bits.join(' · ')}</span>${more}</div>`;
  }
  // Entdeckung: erster Besuch eines Systems, mit allem, was die Sensoren dort finden
  function discoveryPlanet(s, pl) {
    const pt = D.PLANET_TYPES[pl.type];
    const rich = pl.rich > 0 ? 2 : pl.rich < 0 ? 0.5 : 1;
    const tags = [];
    if (pl.rich > 0) tags.push(`<span class="d-tag gold">${I('star')} ${T('richWorld')}</span>`);
    if (pl.rich < 0) tags.push(`<span class="d-tag dim">${T('poorWorld')}</span>`);
    if (pl.ruin && pl.ruin.stage < 3) tags.push(`<span class="d-tag ruin">◆ ${T('ruinShort')}</span>`);
    if (pl.hidden) tags.push(`<span class="d-tag">${I('sensors')} ${T('discHiddenTag')}</span>`);
    if (pl.artificial) tags.push(`<span class="d-tag">${T('artificialWorld')}</span>`);
    let status;
    if (pl.owner === 0) status = `<span class="pos">${I('check')} ${T('discYours')}</span>`;
    else if (pl.owner != null) status = `<span>${factionChip(s, pl.owner)}</span>`;
    else if (G.canColonize(s, 0, pl)) status = `<span class="pos">${I('planets')} ${T('colonizable')}</span>`;
    else status = `<span class="sub">${I('lock')} ${T('notColonizable', { n: pt.tech })}</span>`;
    const res = (icon, label, v) => `<span class="d-res ${v >= 1.4 ? 'hi' : v < 0.5 ? 'lo' : ''}" ${tip(label)}>${I(icon)}×${fmt(v, 1)}</span>`;
    return `<div class="d-planet ${pl.rich > 0 ? 'rich' : ''} ${pl.ruin && pl.ruin.stage < 3 ? 'ruin' : ''}">
      <canvas class="portrait" width="56" height="56" data-planet="${pl.id}"></canvas>
      <div class="grow"><div class="d-head"><b>${esc(pl.name)}</b>${tags.join('')}</div>
        <div class="sub">${T('planetType_' + pl.type)} · ${T('discSize', { n: pl.size })} · ${T('pop')} max. ${fmt(G.maxPop(s, pl), 1)} ${T('mio')}</div>
        <div class="d-resrow">${res('food', T('food'), pt.food)}${res('ore', T('ore'), pt.ore * rich)}${res('crystal', T('crystal'), pt.crystal * rich)}<span class="d-status">${status}</span></div></div></div>`;
  }
  // Lohnt die Entdeckung ein eigenes Fenster? Ja, wenn dort Spuren der Ithraner oder eine Ruine liegen
  function discoverySpecial(s, sysId) {
    const sys = s.systems[sysId];
    if (ST.Story && (ST.Story.siteAt(s, sysId) || ST.Story.missionAt(s, sysId))) return true;
    const echo = ST.Ithran && ST.Ithran.echoAt(s, sysId); if (echo && echo.by === 0 && echo.turn === s.turn) return true;
    return G.visiblePlanets(s, 0, sys).some(p => p.ruin && p.ruin.stage < 3);
  }
  function showDiscovery(sysId, arrivals) {
    const s = UI.state, sys = s.systems[sysId], f = s.factions[0];
    const pls = G.visiblePlanets(s, 0, sys);
    const hl = [];
    if (sys.star === 'neutron') hl.push(['neutron', T('discHlNeutron')]);
    const site = ST.Story && ST.Story.siteAt(s, sysId), mis = ST.Story && ST.Story.missionAt(s, sysId);
    if (site) hl.push(['ruin', site.by === 0 ? T('discHlSite') : T('discHlSiteTaken')]);
    if (mis) hl.push(['ruin', T('discHlMission', { mission: T('misT_' + mis.id) })]);
    const echo = ST.Ithran && ST.Ithran.echoAt(s, sysId);
    if (echo && echo.by === 0 && echo.turn === s.turn) hl.push(['ruin', T('discHlEcho')]);
    for (const p of pls) if (p.ruin && p.ruin.stage < 3) hl.push(['ruin', T('discHlRuin', { planet: esc(p.name) })]);
    for (const p of pls) if (p.rich > 0) hl.push(['gold', T('discHlRich', { planet: esc(p.name) })]);
    for (const p of pls) if (p.owner == null && ['terran', 'ocean'].includes(p.type) && p.size >= 3) hl.push(['green', T('discHlGarden', { planet: esc(p.name) })]);
    const col = pls.filter(p => G.canColonize(s, 0, p));
    if (col.length) hl.push(['green', col.length === 1 ? T('discHlColOne') : T('discHlCol', { n: col.length })]);
    else if (pls.some(p => p.owner == null)) hl.push(['', T('discHlLater')]);
    for (const o of [...new Set(pls.filter(p => p.owner != null && p.owner !== 0).map(p => p.owner))]) hl.push(['warn', T('discHlForeign', { name: esc(s.factions[o].name) })]);
    if (!hl.length) hl.push(['', T('discHlQuiet')]);
    const hlIcon = { neutron: 'star', ruin: 'ruin', gold: 'star', green: 'planets', warn: 'sword', '': 'info' };
    const visited = (f.visited || []).length, total = s.systems.length;
    const a0 = arrivals[0], main = a0 ? Object.entries(a0.ships).sort((x, y) => (D.SHIPS[y[0]].size || 0) - (D.SHIPS[x[0]].size || 0))[0] : null;
    const lead = `${T('discStar', { star: T('star_' + sys.star) })} ${pls.length ? (pls.length === 1 ? T('discPlanetsOne') : T('discPlanets', { n: pls.length })) : T('discPlanetsNone')}`;
    return seqPromise(res => {
      openModal(`<div class="event-modal arrival-modal discovery-modal">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:discovery" data-star="${sys.star}" data-planets="${pls.map(p => p.id).join(',')}" data-cls="${main ? main[0] : 'scout'}" data-color="${f.color}"></canvas>
          <div class="disc-badge">✦ ${T('discBadge')} ✦</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('sensors')} ${T('discKicker', { n: visited, total })}</div><h2>${T('discTitle', { sys: esc(sys.name) })}</h2></div></div></div>
        ${discoverer(s, arrivals)}
        <p class="lead">${lead}</p>
        <div class="disc-hl">${hl.map(([c, txt]) => `<span class="d-hl ${c}">${I(hlIcon[c])} ${txt}</span>`).join('')}</div>
        ${pls.length ? `<div class="d-planets">${pls.map(p => discoveryPlanet(s, p)).join('')}</div>` : `<p class="sub">${T('starDesc_' + sys.star) !== 'starDesc_' + sys.star ? T('starDesc_' + sys.star) : ''}</p>`}
        <div class="arr-list">${arrivals.map(a => arrivalInfo(s, a)).join('')}</div>
        <div class="arr-foot"><span></span><button class="btn primary" data-action="close-modal">${T('arrOk')}</button></div></div>`, 'event discovery');
      UI.modalCleanup = res;
      ST.Audio.jingle('discovery', true) || ST.Audio.sfx('fanfare');
    });
  }

  // Neue Kolonie feiern: Landung im Bild, die wichtigsten Werte und der nächste Schritt
  function showColony(plId) {
    const s = UI.state, pl = s.planets[plId]; if (!pl) return Promise.resolve();
    const pt = D.PLANET_TYPES[pl.type];
    const n = s.planets.filter(p => p.owner === 0).length;
    const stat = (icon, label, v) => `<div class="col-stat">${I(icon)}<span class="sub">${label}</span><b>${v}</b></div>`;
    return seqPromise(res => {
      openModal(`<div class="event-modal colony-modal">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:colony" data-planet="${pl.id}" data-color="${s.factions[0].color}"></canvas>
          <div class="event-hero"><div class="grow"><div class="sub">${I('planets')} ${T('colKicker', { n })}</div><h2>${T('colTitle', { planet: esc(pl.name) })}</h2></div></div></div>
        <p class="lead">${T('colLead', { type: T('planetType_' + pl.type) })} ${T('typeDesc_' + pl.type)}</p>
        <div class="col-stats">${stat('pop', T('pop'), `${fmt(pl.pop, 1)} / ${fmt(G.maxPop(s, pl), 1)} ${T('mio')}`)}${stat('food', T('food'), '×' + fmt(pt.food, 1))}${stat('ore', T('ore'), '×' + fmt(pt.ore, 1))}${stat('crystal', T('crystal'), '×' + fmt(pt.crystal, 1))}</div>
        <div class="why-box">${I('goal')}<div><b>${T('colNextTitle')}</b><p>${T('colNext')}</p></div></div>
        <div class="arr-foot"><span></span><span><button class="btn" data-action="close-modal">${T('arrOk')}</button> <button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('colGo')}</button></span></div></div>`, 'event');
      UI.modalCleanup = res;
    });
  }

  // Besondere Momente (Erstkontakt, Krieg, Eroberung, Verlust, Untergang eines Volkes, Verträge, Terraforming) als Bühnenbild
  const MOMENT = {
    contact: { icon: 'diplomacy', sound: 'discovery', tone: 'm-contact' },
    war: { icon: 'sword', sound: 'threat', tone: 'm-war' },
    conquest: { icon: 'troops', sound: 'colony', tone: 'm-conquest' },
    lost: { icon: 'troops', sound: 'threat', tone: 'm-lost' },
    eliminated: { icon: 'sword', sound: 'milestone', tone: 'm-elim' },
    treaty: { icon: 'diplomacy', sound: 'milestone', tone: 'm-treaty' },
    terraform: { icon: 'planets', sound: 'colony', tone: 'm-terra' },
    launch: { icon: 'shipyard', sound: 'launch', tone: 'm-launch' },
    promo: { icon: 'rank', sound: 'milestone', tone: 'm-launch' },
    yardup: { icon: 'shipyard', sound: 'milestone', tone: 'm-launch' },
    tierup: { icon: 'planets', sound: 'milestone', tone: 'm-launch' },
    focusup: { icon: 'goal', sound: 'milestone', tone: 'm-launch' },
    bombarded: { icon: 'weapons', sound: 'threat', tone: 'm-lost' },
    repelled: { icon: 'shield', sound: 'milestone', tone: 'm-conquest' },
    landing: { icon: 'troops', sound: 'threat', tone: 'm-war' },
    damaged: { icon: 'repair', sound: 'threat', tone: 'm-lost' },
    threat: { icon: 'sword', sound: 'threat', tone: 'm-war' },
    pact: { icon: 'sword', sound: 'threat', tone: 'm-war' },
  };
  function biggestShip(s, fid) {
    const n = {};
    for (const fl of s.fleets) if (fl.owner === fid) for (const [c, k] of Object.entries(fl.ships)) if (k > 0) n[c] = 1;
    const list = Object.keys(n).filter(c => !['colony', 'freighter', 'transport', 'scout'].includes(c)).sort((a, b) => (D.SHIPS[b].size || 0) - (D.SHIPS[a].size || 0));
    return list[0] || 'cruiser';
  }
  function showMoment(m) {
    const s = UI.state, me = s.factions[0], def = MOMENT[m.kind]; if (!def) return Promise.resolve();
    if (m.kind === 'threat' && m.planetId == null) { const own = s.systems[m.sysId].planets.map(id => s.planets[id]).filter(p => p.owner === 0).sort((a, b) => b.pop - a.pop)[0]; if (own) m.planetId = own.id; }
    const o = m.other != null ? s.factions[m.other] : null, pl = m.planetId != null ? s.planets[m.planetId] : null;
    const name = o ? esc(o.name) : '', pname = pl ? esc(pl.name) : '';
    const mine = s.planets.filter(p => p.owner === 0).length;
    const stat = (icon, label, v) => `<div class="col-stat">${I(icon)}<span class="sub">${label}</span><b>${v}</b></div>`;
    let kicker, title, lead, body = '', go = '', badge = '';
    const quote = mood => o && o.personality && T('quote_' + o.personality + '_' + mood) !== 'quote_' + o.personality + '_' + mood ? `<p class="dip-quote">„${T('quote_' + o.personality + '_' + mood)}“</p>` : '';
    const who = (mood, extra) => o ? `<div class="m-who" style="--c:${o.color}">${face(o, 74)}<div class="grow"><b>${name}</b><div class="sub">${T('rank_' + (o.rank || 0))}${o.traits && o.traits.strategy ? ' · ' + T('tr_' + o.traits.strategy) : ''}</div>${quote(mood)}${extra || ''}</div></div>` : '';
    const ratio = o ? G.knownStrength(s, 0, o.id) / Math.max(1, G.strength(s, 0)) : 1;
    const cmp = `<span class="${ratio > 1.33 ? 'neg' : ratio < 0.75 ? 'pos' : ''}">${ratio < 0.75 ? T('weaker') : ratio > 1.33 ? T('stronger') : T('similar')}</span>`;
    switch (m.kind) {
      case 'contact':
        badge = T('mContactBadge'); kicker = T('mContactKicker', { n: me.contacts.length }); title = T('mContactTitle', { name });
        lead = T('mContactLead', { name });
        body = who('neu', `<div class="sub">${T('strengthCmp')}: <b>${cmp}</b></div>`) + `<div class="why-box">${I('diplomacy')}<div><b>${T('mContactNextTitle')}</b><p>${T('mContactNext')}</p></div></div>`;
        go = `<button class="btn primary" data-action="moment-diplo">${I('diplomacy')} ${T('diplomacyTitle')}</button>`;
        break;
      case 'war': {
        badge = T('mWarBadge'); kicker = T('mWarKicker'); title = T('mWarTitle', { name });
        const near = s.planets.filter(p => p.owner === o.id && G.isExplored(s, 0, p.systemId)).length;
        lead = T('mWarLead', { name }) + (m.why && m.ref != null && s.factions[m.ref] ? ' ' + T('mWarWhy_' + m.why, { name, ally: esc(s.factions[m.ref].name) }) : '');
        body = who('neg', `<div class="sub">${T('strengthCmp')}: <b>${cmp}</b> · ${T('knownPlanets')}: <b>${near}</b></div>`) + `<div class="why-box warn">${I('shield')}<div><b>${T('mWarNextTitle')}</b><p>${T('mWarNext')}</p></div></div>`;
        go = `<button class="btn" data-action="moment-diplo">${I('diplomacy')} ${T('diplomacyTitle')}</button>`;
        break;
      }
      case 'pact': {
        const k = (s.pacts || []).find(q => q.id === m.pact); if (!k) return Promise.resolve();
        const mem = k.members.map(id => s.factions[id]).filter(Boolean);
        m.sceneExtra = mem.map(f => f.color).join(',');
        if (m.planetId == null) { const hp = s.planets[me.home]; if (hp && hp.owner === 0) m.planetId = hp.id; }
        const conq = [...new Set((s.deeds || []).filter(x => x.a === 0 && x.k === 'conquest' && s.turn - x.t <= G.ECHO.threatTurns && x.pl).map(x => x.pl))].slice(-3).map(esc);
        badge = T('mPactBadge'); kicker = T('mPactKicker'); title = T('mPactTitle', { n: mem.length });
        lead = T(conq.length ? 'mPactLead' : 'mPactLead0', { list: mem.map(f => esc(f.name)).join(', '), planets: conq.join(', ') });
        body = `<div class="pact-mem">${mem.map(f => `<div class="m-who" style="--c:${f.color}">${face(f, 54)}<div class="grow"><b>${esc(f.name)}</b><div class="sub">${T('tr_' + ((f.traits && f.traits.stance) || 'defensive'))}</div></div></div>`).join('')}</div>
          <div class="why-box warn">${I('shield')}<div><b>${T('mPactNextTitle')}</b><p>${T('mPactNext', { n: G.ECHO.pactTurns })}</p></div></div>`;
        go = `<button class="btn" data-action="moment-diplo">${I('diplomacy')} ${T('diplomacyTitle')}</button>`;
        break;
      }
      case 'conquest':
        badge = T('mConquestBadge'); kicker = T('mConquestKicker', { n: mine }); title = T('mConquestTitle', { planet: pname });
        lead = T('mConquestLead', { planet: pname, name, att: fmt(m.att || 0, 1), def: fmt(m.def || 0, 1) });
        body = `<div class="col-stats">${stat('pop', T('pop'), `${fmt(pl.pop, 1)} / ${fmt(G.maxPop(s, pl), 1)} ${T('mio')}`)}${stat('morale', T('morale'), Math.round(pl.morale))}${stat('factory', T('mBuildings'), Object.values(pl.buildings || {}).reduce((a, b) => a + (b || 0), 0))}${m.rounds ? stat('sword', T('mGroundLost'), fmt(m.lost || 0, 1)) : stat('troops', T('mTroopsLeft'), fmt(Math.max(0, (m.att || 0) - (m.def || 0)), 1))}</div>
          ${damageBox(s, pl, G.damaged(pl))}<div class="why-box">${I('morale')}<div><b>${T('colNextTitle')}</b><p>${T('mConquestNext')}</p></div></div>`;
        go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
        break;
      case 'lost': {
        badge = T('mLostBadge'); kicker = T('mLostKicker'); title = T('mLostTitle', { planet: pname });
        lead = (m.defected ? T('mLostLeadDef', { planet: pname, name }) : T('mLostLead', { planet: pname, name })) + ' ' + (mine ? T(mine === 1 ? 'mLostLeftOne' : 'mLostLeft', { n: mine }) : '');
        if (m.more && m.more.length) lead += ' ' + T('mLostMore', { list: m.more.map(id => esc(s.planets[id].name)).join(', ') });
        body = who('neg') + `<div class="why-box warn">${I('troops')}<div><b>${T('mLostNextTitle')}</b><p>${T('mLostNext')}</p></div></div>`;
        go = `<button class="btn" data-action="select-planet" data-id="${pl.id}">${I('star')} ${T('mShowMap')}</button>`;
        break;
      }
      case 'eliminated': {
        const left = s.factions.filter(f => f.alive && f.id !== 0).length;
        badge = T('mElimBadge'); kicker = T('mElimKicker'); title = T('mElimTitle', { name });
        lead = T('mElimLead', { name }) + ' ' + (left ? T(left === 1 ? 'mElimLeftOne' : 'mElimLeft', { n: left }) : '');
        body = o ? `<div class="m-who fallen" style="--c:${o.color}">${face(o, 74)}<div class="grow"><b>${name}</b><div class="sub">${T('mElimEpitaph')}</div></div></div>` : '';
        break;
      }
      case 'treaty':
        badge = T(m.type === 'alliance' ? 'mAllyBadge' : 'mPeaceBadge'); kicker = T('mTreatyKicker'); title = T(m.type === 'alliance' ? 'mAllyTitle' : 'mPeaceTitle', { name });
        lead = T('propHint_' + m.type);
        body = who('pos');
        break;
      case 'terraform': {
        const tmp = Object.assign({}, pl, { type: m.from }), oldMax = G.maxPop(s, tmp), ptA = D.PLANET_TYPES[m.from], ptB = D.PLANET_TYPES[pl.type];
        badge = T('mTerraBadge'); kicker = T('mTerraKicker'); title = T('mTerraTitle', { planet: pname, to: T('planetType_' + pl.type) });
        lead = T('mTerraLead', { from: T('planetType_' + m.from), to: T('planetType_' + pl.type) }) + ' ' + T('typeDesc_' + pl.type);
        const ar = (a, b, d) => `${fmt(a, d)} → <b class="${b > a ? 'pos' : b < a ? 'neg' : ''}">${fmt(b, d)}</b>`;
        body = `<div class="col-stats">${stat('pop', T('pop') + ' max.', ar(oldMax, G.maxPop(s, pl), 1))}${stat('food', T('food'), ar(ptA.food, ptB.food, 1))}${stat('ore', T('ore'), ar(ptA.ore, ptB.ore, 1))}${stat('crystal', T('crystal'), ar(ptA.crystal, ptB.crystal, 1))}</div>`;
        go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
        break;
      }
      case 'bombarded': {
        badge = T('mBombBadge'); kicker = T('mBombKicker'); title = T('mBombTitle', { planet: pname });
        lead = T('mBombLead', { name, planet: pname, n: fmt(m.lost || 0, 1) }) + (m.hit ? ' ' + T('mBombHit', { b: T('b_' + m.hit) }) : '');
        body = `<div class="col-stats">${stat('pop', T('pop'), `${fmt(pl.pop, 1)} ${T('mio')}`)}${stat('morale', T('morale'), Math.round(pl.morale))}${stat('shield', T('b_shield'), G.ebl(pl, 'shield') || '–')}${stat('defense', T('b_battery'), G.ebl(pl, 'battery') || '–')}</div>
          ${damageBox(s, pl, m.dmg)}<div class="why-box warn">${I('shield')}<div><b>${T('mBombNextTitle')}</b><p>${T('mBombNext')}</p></div></div>`;
        m.sceneKind = G.bl(pl, 'shield') ? 'shield' : '';
        go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
        break;
      }
      case 'damaged':
        if (m.raid) {
          // Piratenüberfall verloren: Plünderung und Schäden in einer Meldung
          const r = m.raid, pop = r.n + (m.lost || 0);
          badge = T('mRaidBadge'); kicker = T('mRaidKicker'); title = T('mRaidTitle', { planet: pname });
          lead = T('mRaidLead', { planet: pname });
          body = `<div class="col-stats">${stat('pop', T('mRaidPop'), `<span class="neg">−${fmt(pop, 1)} ${T('mio')}</span>`)}${stat('credits', T('mRaidCr'), `<span class="neg">−${fmt(r.c || 0)}</span>`)}${stat('morale', T('mRaidMor'), `<span class="neg">−${fmt(r.mor || 0)}</span>`)}${stat('defense', T('b_battery'), G.ebl(pl, 'battery') || '–')}</div>
            ${damageBox(s, pl, m.dmg)}<div class="why-box warn">${I('shield')}<div><b>${T('mRaidNextTitle')}</b><p>${T('mRaidNext')}</p></div></div>`;
          go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
          break;
        }
        badge = T('mDmgBadge'); kicker = T('mDmgKicker'); title = T('mDmgHeadline', { planet: pname });
        lead = T('mDmgLead', { planet: pname, name }) + (m.lost > 0 ? ' ' + T('mDmgPop', { n: fmt(m.lost, 1) }) : '');
        body = damageBox(s, pl, m.dmg) || `<p class="sub">${T('mDmgAllFixed')}</p>`;
        go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
        break;
      case 'landing': {
        // Landung: eigene (foe false) oder feindliche Truppen auf unserer Welt; Kräfte, Chance und Versorgung wie auf der Planetenkarte
        const foe = !!m.foe, g = pl.ground;
        m.sceneKind = foe ? 'foe' : 'own';
        badge = T(foe ? 'mLandFoeBadge' : 'mLandBadge'); kicker = T(foe ? 'mLandFoeKicker' : 'mLandKicker'); title = T(foe ? 'mLandFoeTitle' : 'mLandTitle', { planet: pname, name });
        lead = T(foe ? 'mLandFoeLead' : 'mLandLead', { planet: pname, name });
        body = (foe ? who('neg') : '') + (g ? groundCard(s, pl) : '') + `<div class="why-box ${foe ? 'warn' : ''}">${I(foe ? 'shield' : 'fleet')}<div><b>${T('mLandNextTitle')}</b><p>${T(foe ? 'mLandFoeNext' : 'mLandNext')}</p></div></div>`;
        go = `<button class="btn primary" data-action="${foe ? 'colony-go' : 'select-planet'}" data-id="${pl.id}">${I('planets')} ${T('mViewPlanet')}</button>`;
        break;
      }
      case 'repelled':
        badge = T('mRepBadge'); kicker = T('mRepKicker'); title = T('mRepTitle', { planet: pname });
        lead = T('mRepLead', { name, planet: pname, att: fmt(m.att || 0, 1), def: fmt(m.def || 0, 1) });
        body = `<div class="col-stats">${stat('troops', T('mRepDef'), fmt(m.def || 0, 1))}${stat('sword', T('mRepAtt'), fmt(m.att || 0, 1))}${stat('pop', T('pop'), `${fmt(pl.pop, 1)} ${T('mio')}`)}${stat('morale', T('morale'), Math.round(pl.morale))}</div>
          ${damageBox(s, pl, m.dmg)}<div class="why-box">${I('troops')}<div><b>${T('mRepNextTitle')}</b><p>${T('mRepNext')}</p></div></div>`;
        break;
      case 'threat': {
        const sys = s.systems[m.sysId], fl = s.fleets.find(f => f.id === m.fleetId);
        const ownPow = Math.round(s.fleets.filter(f => f.owner === 0 && f.systemId === m.sysId).reduce((a, f) => a + G.fleetPower(s, f), 0));
        const n = fl ? Object.values(fl.ships).reduce((a, b) => a + b, 0) : 0;
        badge = T('mThreatBadge'); kicker = T('mThreatKicker'); title = T('mThreatTitle', { name, sys: esc(sys.name) });
        lead = T((m.eta || 1) === 1 ? 'mThreatLeadOne' : 'mThreatLead', { name, sys: esc(sys.name), power: fmt(m.power || 0), n: m.eta || 1 }) + (m.more ? ' ' + T('mThreatMore', { n: m.more }) : '');
        body = who('neg') + `<div class="col-stats">${stat('sword', T('mThreatPower'), fmt(m.power || 0))}${stat('fleet', T('mThreatOwn'), `<span class="${ownPow >= (m.power || 0) ? 'pos' : 'neg'}">${fmt(ownPow)}</span>`)}${stat('drive', T('mThreatEta'), T(m.eta === 1 ? 'mThreatTurn' : 'mThreatTurns', { n: m.eta || 1 }))}${stat('fleet', T('mThreatShips'), n || '?')}</div>
          <div class="why-box warn">${I('shield')}<div><b>${T('mThreatNextTitle')}</b><p>${T('mThreatNext')}</p></div></div>`;
        m.sceneKind = String(m.eta || 1); m.sceneExtra = String(Math.max(3, Math.min(9, n || 5)));
        go = `<button class="btn primary" data-action="df-open" data-id="${m.sysId}">${I('star')} ${T('mThreatGo')}</button>`;
        break;
      }
      case 'tierup': {
        // Planet ausgebaut: welche Gebäude jetzt eine Stufe höher können, mehr Platz, was die nächste Stufe braucht
        const l = m.level, cap = D.tierCap(l), nx = G.tierOption(s, pl);
        const freed = D.BUILDING_ORDER.filter(b => G.bl(pl, b) > 0 && D.BUILDINGS[b].max >= cap && G.bl(pl, b) < cap);
        m.sceneKind = String(l);
        badge = T('mTierBadge'); kicker = T('mTierKicker', { planet: pname, n: l }); title = T('mTierTitle', { planet: pname, name: T('tierName' + l) });
        lead = T('mTierLead' + l, { planet: pname });
        body = `<div class="col-stats">${stat('planets', T('level'), `${l} / ${D.TIER_MAX}`)}${stat('factory', T('mTierCap'), T('mTierCapV', { n: cap }))}${stat('pop', T('mTierRoom'), '+' + Math.round(D.TIER_ROOM * (l - 1) * 100) + ' %')}${stat('pop', T('pop'), `${fmt(pl.pop, 1)} ${T('mio')}`)}</div>
          ${freed.length ? `<div class="launch-list">${freed.map(b => `<span class="launch-chip">${I(b)} ${ST.bName(b, G.bl(pl, b))} → ${G.bl(pl, b) + 1}</span>`).join('')}</div>` : ''}
          <div class="why-box">${I('goal')}<div><b>${T('mTierNextTitle')}</b><p>${nx ? T('mTierNext', { name: T('tierName' + nx.tier), n: fmt(nx.pop, 1), cap: D.tierCap(nx.tier) }) : T('mTierMaxed')}</p></div></div>`;
        go = `<button class="btn primary" data-action="colony-go" data-id="${pl.id}">${I('factory')} ${T('mTierGo')}</button>`;
        break;
      }
      case 'yardup': {
        // Neue Werfthalle: die jetzt baubaren Klassen erscheinen als Hologramm im Dock
        const l = m.level, f = me, cls = D.SHIP_ORDER.filter(c => D.yardLevel(c) === l);
        const known = cls.filter(c => G.reqMet(f, D.SHIPS[c].req) && G.invented(f, 'ship', c)), open = cls.filter(c => !known.includes(c));
        const bo = D.yardBonus(l);
        m.hero = (known.length ? known : cls).slice().sort((a, b) => (D.SHIPS[b].size || 0) - (D.SHIPS[a].size || 0))[0];
        m.extra = cls.filter(c => c !== m.hero).slice(0, 4); m.sceneKind = String(l);
        badge = T('mYardBadge'); kicker = T('mYardKicker', { planet: pname, n: l }); title = T('mYardTitle', { name: T('yardName' + l) });
        lead = T('mYardLead', { planet: pname, name: T('yardName' + l) }) + ' ' + (known.length ? T('mYardReady', { list: known.map(c => T('s_' + c)).join(', ') }) : T('mYardNoneYet', { name: T('yardName' + l) }));
        body = `<div class="col-stats">${stat('shipyard', T('level'), `${l} / 3`)}${stat('drive', T('mYardSpeed'), '+' + Math.round(bo.speed * 100) + ' %')}${stat('credits', T('mYardCost'), bo.cost ? '−' + Math.round(bo.cost * 100) + ' %' : '–')}${stat('fleet', T('mYardClasses'), `${known.length} / ${cls.length}`)}</div>
          <div class="launch-list">${cls.map(c => `<span class="launch-chip ${known.includes(c) ? '' : 'unknown'}"><canvas class="ship-ico" width="34" height="20" data-ship="${c}" data-color="${me.color}"></canvas>${T('s_' + c)}${known.includes(c) ? '' : ' ' + I('lock')}</span>`).join('')}</div>
          ${open.length ? `<div class="why-box">${I('research')}<div><b>${T('mYardOpenTitle')}</b><p>${T('mYardOpen', { name: T('yardName' + l), list: open.map(c => T('s_' + c)).join(', ') })}</p></div></div>` : ''}
          ${l < 3 ? `<div class="why-box">${I('goal')}<div><b>${T('mYardNextTitle')}</b><p>${T('mYardNext', { name: yn(3), list: D.SHIP_ORDER.filter(c => D.yardLevel(c) === 3).slice(0, 3).map(c => T('s_' + c)).join(', ') })}</p></div></div>` : ''}`;
        go = `<button class="btn primary" data-action="yard-ships" data-id="${pl.id}">${I('shipyard')} ${T('mYardGo')}</button>`;
        break;
      }
      case 'focusup': {
        // Schwerpunkt aufgestiegen: Säule lädt sich auf, darunter was die neue Stufe bringt und was als Nächstes kommt
        const g = m.focus, fo = G.focusOf(s, 0), q = fo.groups[g], name2 = T('fc_' + g);
        m.sceneKind = g; m.sceneExtra = String(m.step);
        badge = T('mFocusBadge'); kicker = T('mFocusKicker', { role: focusRole(q) }); title = T('mFocusTitle', { name: name2, n: m.step });
        lead = T('mFocusLead', { name: name2, n: m.step, fx: focusFxText(g, m.step - 1) });
        const nextHint = q.step >= 3 ? T('focMax') : q.step >= q.cap ? T('focCapped', { n: q.cap + 1 }) : T('focToNext', { a: fmt(q.pts, 1), b: D.FOCUS_STEPS[q.step], n: q.step + 1 });
        body = `<div class="col-stats">${stat('goal', T('level'), `${q.step} / 3`)}${stat('rank', T('focRole'), focusRole(q))}${stat('factory', T('focPoints'), fmt(q.pts, 1))}${stat('next', T('focNextStep'), q.step < 3 ? D.FOCUS_STEPS[q.step] : '–')}</div>
          <div class="why-box">${I('next')}<div><b>${T('focNextTitle')}</b><p>${nextHint} ${T('focBalance')}</p></div></div>`;
        go = `<button class="btn primary" data-action="empire-tab" data-tab="focus">${I('goal')} ${T('mFocusGo')}</button>`;
        break;
      }
      case 'promo': {
        // Beförderung: Flotte in Formation, der neue Stern fliegt ein; darunter Bonus, nächster Stern und wie der Rang erhalten bleibt
        const fls = m.fleets.map(x => Object.assign({ fl: s.fleets.find(f => f.id === x.id) }, x)).filter(x => x.fl), top = fls[0];
        if (!top) return Promise.resolve();
        const fl = top.fl, n = G.fleetStars(fl), next = G.nextStarXp(fl);
        const cls = D.SHIP_ORDER.filter(c => fl.ships[c] && !D.SHIPS[c].civil).sort((a, b) => (D.SHIPS[b].size || 0) - (D.SHIPS[a].size || 0));
        m.hero = cls[0] || mainClass(fl); m.extra = cls.slice(1).concat(fl.ships[m.hero] > 1 ? [m.hero] : []).slice(0, 4); m.sceneKind = String(n);
        badge = T('mPromoBadge'); kicker = fls.length > 1 ? T('mPromoKickerMany', { n: fls.length }) : T('mPromoKicker');
        title = T('mPromoTitle', { name: esc(fl.name), n });
        lead = T('mPromoLead', { rank: T('vet_' + n), hit: 3 * n, dmg: 5 * n });
        body = `<div class="col-stats">${stat('rank', T('mPromoRank'), `${starsHtml(n)} ${T('vet_' + n)}`)}${stat('weapons', T('mPromoHit'), `<span class="pos">+${3 * n} %</span>`)}${stat('sword', T('mPromoDmg'), `<span class="pos">+${5 * n} %</span>`)}${stat('next', T('mPromoNext'), next ? `${fmt(fl.xp || 0, 1)} / ${next}` : T('mPromoMax'))}</div>`;
        if (fls.length > 1) body += `<div class="launch-list">${fls.map(x => `<span class="launch-chip">${starsHtml(G.fleetStars(x.fl))} ${esc(x.fl.name)}</span>`).join('')}</div>`;
        body += `<div class="why-box">${I('merge')}<div><b>${T('mPromoKeepTitle')}</b><p>${T('mPromoKeep')}</p></div></div>`;
        go = `<button class="btn primary" data-action="launch-fleet" data-id="${fl.id}">${I('fleet')} ${T('mLaunchGo')}</button>`;
        break;
      }
      case 'launch': {
        // Größtes Schiff ist der Star der Szene, die übrigen fliegen Begleitschutz
        const cls = Object.keys(m.ships).sort((a, b) => (D.SHIPS[b].size || 0) - (D.SHIPS[a].size || 0) || D.SHIPS[b].ind - D.SHIPS[a].ind);
        const hero = cls[0], n = Object.values(m.ships).reduce((a, b) => a + b, 0), sd = D.SHIPS[hero], sys = s.systems[pl.systemId];
        m.hero = hero; m.extra = cls.slice(1).concat(m.ships[hero] > 1 ? [hero] : []).slice(0, 4);
        badge = T('mLaunchBadge');
        kicker = m.planets.length > 1 ? T('mLaunchKickerMany', { n: m.planets.length }) : T('mLaunchKicker', { planet: pname });
        title = n === 1 ? T('mLaunchTitle', { ship: T('s_' + hero) }) : cls.length === 1 ? T('mLaunchTitleN', { n, ship: T('s_' + hero) }) : T('mLaunchTitleMany', { n });
        lead = T('sw_' + hero) + ' ' + T(n === 1 ? 'mLaunchWaits' : 'mLaunchWaitsMany', { sys: esc(sys.name) });
        body = `<div class="col-stats">${stat('weapons', T('mLaunchAtk'), fmt(sd.atk, 0))}${stat('shield', T('mLaunchShield'), fmt(sd.shield, 0))}${stat('defense', T('mLaunchHull'), fmt(sd.hull, 0))}${stat('drive', T('mLaunchSpeed'), fmt(sd.speed, 1))}</div>`;
        if (n > 1) body += `<div class="launch-list">${cls.map(c => `<span class="launch-chip"><canvas class="ship-ico" width="34" height="20" data-ship="${c}" data-color="${me.color}"></canvas><b>${m.ships[c]}×</b> ${T('s_' + c)}</span>`).join('')}</div>`;
        const fl = s.fleets.find(f => f.owner === 0 && f.systemId === pl.systemId && f.dest == null && f.ships[hero] > 0);
        if (fl) go = `<button class="btn primary" data-action="launch-fleet" data-id="${fl.id}">${I('fleet')} ${T('mLaunchGo')}</button>`;
        break;
      }
    }
    const scene = `<canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:${m.kind === 'treaty' ? 'treaty' : m.kind}" ${pl ? `data-planet="${pl.id}"` : ''} data-color="${me.color}" ${o ? `data-ocolor="${o.color}" data-ocls="${biggestShip(s, o.id)}"` : ''} data-cls="${m.hero || biggestShip(s, 0)}" ${m.sceneExtra ? `data-extra="${m.sceneExtra}"` : m.extra && m.extra.length ? `data-extra="${m.extra.join(',')}"` : ''} ${m.kind === 'threat' ? `data-from="${m.sceneKind}"` : m.from ? `data-from="${m.from}"` : ''} ${m.type ? `data-kind="${m.type}"` : m.sceneKind && m.kind !== 'threat' ? `data-kind="${m.sceneKind}"` : ''}></canvas>`;
    return seqPromise(res => {
      openModal(`<div class="event-modal moment-modal ${def.tone}">
        <div class="event-stage">${scene}${badge ? `<div class="disc-badge m-badge">${badge}</div>` : ''}
          <div class="event-hero"><div class="grow"><div class="sub">${I(def.icon)} ${kicker}</div><h2>${title}</h2></div></div></div>
        <p class="lead">${lead}</p>${body}
        <div class="arr-foot"><span></span><span>${go ? `<button class="btn" data-action="close-modal">${T('arrOk')}</button> ${go}` : `<button class="btn primary" data-action="close-modal">${T('arrOk')}</button>`}</span></div></div>`, 'event moment ' + def.tone);
      UI.modalCleanup = res;
      ST.Audio.jingle(def.sound, true) || ST.Audio.sfx(m.kind === 'war' || m.kind === 'lost' ? 'alarm' : 'fanfare');
    });
  }

  // Erste Beförderung: Admiralin Kade gratuliert per Videobotschaft und erklärt, wie Erfahrung wächst und verloren geht
  function showPromoIntro(fid) {
    const s = UI.state, f = s.factions[0], fl = s.fleets.find(x => x.id === fid); if (!fl) return Promise.resolve();
    const kade = sz => `<canvas class="face advisor" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-color="${f.color}" data-advisor="1" data-bare="1" data-talk="1"></canvas>`;
    const cls = D.SHIP_ORDER.filter(c => fl.ships[c] && !D.SHIPS[c].civil).sort((a, b) => (D.SHIPS[b].size || 0) - (D.SHIPS[a].size || 0));
    const row = k => `<div class="col-stat"><span class="sub">${starsHtml(k)} ${T('vet_' + k)}</span><b class="pos">+${3 * k} % · +${5 * k} %</b></div>`;
    const steps = [
      vframe({ bg: 'ev:promo', kind: String(Math.max(1, G.fleetStars(fl))), attrs: `data-cls="${cls[0] || mainClass(fl)}" data-extra="${cls.slice(1, 4).join(',')}"`, pip: kade(84), tag: `${I('rank')} ${T('kdPromoTag')}`, sub: T('kdPromo1', { name: fl.name }), big: true }),
      vframe({ bg: 'ev:vmbg', kind: 'bridge', person: kade(170), tag: `${I('rank')} ${T('advisorName')}`, sub: T('kdPromo2'), big: true })
        + `<div class="vm-reply-head">${I('rank')} ${T('kdPromoStars')}</div><div class="col-stats">${row(1)}${row(2)}${row(3)}</div>`,
    ];
    return vmCall({ cls: 'no-chr', top: T('kdPromoTag'), who: T('advisorName'), role: T('kdRole'), steps, btns: [`${I('next')} ${T('continue')}`, `${I('check')} ${T('arrOk')}`], connect: true });
  }
  // ---------- Lagebericht am Rundenende ----------
  // Verluste und Schäden zuerst (rot, mit Knöpfen), dann Erfolge, unten die Routine eingeklappt. Wenig los: kurze Meldungen wie bisher.
  const TR_LOSS = new Set(['msgPlanetLost', 'msgRaidLost', 'msgBombarded', 'msgDamaged', 'msgDamagedPop', 'msgPlanetDefected', 'msgInvadeRepelled', 'msgInvadeFail', 'msgGroundCut', 'msgPlagued', 'msgBankrupt', 'msgUnrest']);
  // Was ins Lagezentrum gehört: Verluste, die noch kein eigenes Szenenfenster hatten, dazu die gesammelten Kurzmeldungen
  function reportPlan(s, notes, msgs) {
    const loss = [], seen = new Set();
    const order = [...TR_LOSS], lmsgs = msgs.filter(m => TR_LOSS.has(m.key)).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    for (const m of lmsgs) {
      const pl = m.planetId != null ? s.planets[m.planetId] : null, k = m.key + ':' + m.planetId;
      if (seen.has(k)) continue; seen.add(k);
      // Schon als eigenes Fenster gezeigt (dort auch repariert): nicht noch einmal melden
      if (pl && UI.momentShown && UI.momentShown.has(pl.id)) continue;
      // Schon repariert (zum Beispiel direkt im Kampfbericht): nichts mehr zu tun
      if (pl && pl.owner === 0 && m.key === 'msgDamaged' && !G.damaged(pl).length) continue;
      // Opfer bleiben eine Meldung wert, die Schadensliste aber nicht mehr, wenn schon repariert wurde
      const fixed = pl && pl.owner === 0 && m.key === 'msgDamagedPop' && !G.damaged(pl).length;
      let act = null;
      if (pl && pl.owner === 0 && !fixed) {
        const dmg = G.damaged(pl);
        act = dmg.length && /Damaged|Bombarded|Repelled/.test(m.key) && !seen.has('rep' + pl.id) ? (seen.add('rep' + pl.id), { repair: pl }) : { action: 'colony-go', id: pl.id };
      }
      loss.push({ text: fixed ? T('msgDamagedPopFixed', { planet: pl.name, n: fmt(m.params.n, 1) }) : messageText(s, m), kind: 'bad', icon: MSG_ICON[m.key] || 'event', act, key: m.key, planetId: m.planetId });
    }
    const all = loss.concat(notes.filter(n => n.kind === 'bad')), good = notes.filter(n => n.kind === 'gold'), rout = notes.filter(n => n.kind !== 'gold' && n.kind !== 'bad');
    // Das Lagezentrum kommt immer, wenn das Rundenende etwas zu melden hat
    return { loss, all, good, rout, show: all.length + good.length + rout.length > 0 };
  }
  function turnReport(s, notes, msgs) {
    const { loss, all, good, rout, show } = reportPlan(s, notes, msgs);
    const lmsgs = loss;
    if (!show) { const acting = UI.acting; UI.acting = true; for (const n of good.concat(rout)) toast(n.text, n.kind, n.icon, n.act); UI.acting = acting; return Promise.resolve(); }
    const btn = a => !a ? '' : a.repair ? (() => { const c = G.repairCost(s, a.repair), ok = s.factions[0].credits >= c; return `<button class="btn small" data-action="repair" data-id="${a.repair.id}" ${ok ? '' : 'disabled'} ${tip(T('repairTip', { c: fmt(c) }) + (ok ? '' : '<br>' + T('tooExpensive')))}>${I('repair')} ${fmt(c)}</button>`; })()
      : `<button class="btn small" data-action="${a.action}" data-id="${a.id}">${I(a.icon || 'next')} ${T('trShow')}</button>`;
    const row = n => `<li class="tr-row ${n.kind}"><span class="tr-ico">${I(n.icon || 'event')}</span><span class="grow">${esc(n.text)}</span><span class="tr-act">${btn(n.act)}</span></li>`;
    // Wer berichtet: Militärisches meldet Admiralin Kade, alles andere Mira Solen vom Rat
    const FLT = new Set(['fleet', 'weapons', 'repair', 'shield', 'sword', 'troops', 'shipyard', 'sensors', 'star', 'probe']);
    const RAT_LOSS = new Set(['msgBankrupt', 'msgUnrest', 'msgPlagued']);
    const rank = n => n.kind === 'bad' ? 0 : n.kind === 'gold' ? 1 : 2;
    const fl = [], rt = [];
    for (const n of loss) (RAT_LOSS.has(n.key) ? rt : fl).push(n);
    for (const n of notes) (FLT.has(n.icon) ? fl : rt).push(n);
    fl.sort((a, b) => rank(a) - rank(b)); rt.sort((a, b) => rank(a) - rank(b));
    // Was die beiden sagen, richtet sich nach dem Wichtigsten in ihrer Spalte
    const k0 = lmsgs[0], kpl = k0 && k0.planetId != null ? esc(s.planets[k0.planetId].name) : '';
    const has = key => lmsgs.some(m => m.key === key);
    const rp = (lmsgs.find(m => m.key === 'msgRaidLost') || {}).planetId, repairNeed = loss.some(n => n.act && n.act.repair);
    // Angekündigter Piratenüberfall auf die Heimat: Kade und der Rat sprechen die Gefahr an, bis er vorbei ist
    const me0 = s.factions[0], hp = s.planets[me0.home], rw = ST.Home && ST.Home.raidOn(me0) && hp && hp.owner === 0 ? me0.raid : null;
    const raidStage = !rw ? null : rw.pend != null || rw.fight != null || s.turn >= rw.at ? 'Here' : rw.at - s.turn <= 1 ? 'Near' : 'Soon';
    const raid = raidStage ? { key: 'vbK_raid' + raidStage, planet: esc(hp.name) } : null;
    const kSay = rp != null && G.damaged(s.planets[rp]).length ? T('vbK_raid', { planet: esc(s.planets[rp].name) }) : rp != null ? T('vbK_raidFixed', { planet: esc(s.planets[rp].name) })
      : has('msgPlanetLost') ? T('vbK_lost', { planet: kpl }) : has('msgBombarded') ? T('vbK_bomb', { planet: kpl })
      : has('msgInvadeRepelled') ? T('vbK_repelled', { planet: kpl }) : raid ? T(raid.key, { planet: raid.planet })
      : repairNeed ? T('vbK_damage', { planet: kpl }) : fl.some(n => n.kind === 'bad') ? T('vbK_bad')
      : fl.some(n => n.icon === 'shipyard') ? T('vbK_ships') : fl.some(n => n.icon === 'fleet') ? T('vbK_arrive') : fl.some(n => n.icon === 'sensors') ? T('vbK_map')
      : T(Math.random() < 0.5 ? 'vbK_quiet' : 'vbK_quiet2');
    const upl = m => m && m.planetId != null ? esc(s.planets[m.planetId].name) : '';
    const mSay = has('msgBankrupt') ? T('vbM_bankrupt') : has('msgUnrest') ? T('vbM_unrest', { planet: upl(msgs.find(m => m.key === 'msgUnrest')) })
      : has('msgPlagued') ? T('vbM_plague', { planet: upl(msgs.find(m => m.key === 'msgPlagued')) })
      : raidStage ? T(raidStage === 'Here' ? 'vbM_raidHere' : 'vbM_raidSoon', { planet: esc(hp.name) })
      : rt.some(n => n.icon === 'research' || n.icon === 'flask') ? T('vbM_research') : rt.some(n => n.icon === 'goal') ? T('vbM_task')
      : rt.length && rt.every(n => n.icon === 'messages') ? T('vbM_news') : rt.length ? T('vbM_build') : T(Math.random() < 0.5 ? 'vbM_quiet' : 'vbM_quiet2');
    const me = s.factions[0];
    const kade = `<canvas class="face advisor" width="150" height="172" data-species="human" data-color="${me.color}" data-advisor="1" data-bare="1" data-talk="1"></canvas>`;
    const mira = `<canvas class="face fig" width="150" height="172" data-species="human" data-seed="4" data-who="solen" data-color="#6fa8dc" data-bare="1" data-talk="1"></canvas>`;
    const col = (who, list, alert) => `<div class="vb-col ${alert ? 'alert' : ''}">${who}<ul class="tr-list">${list.length ? list.map(row).join('') : `<li class="tr-row none"><span class="tr-ico">${I('check')}</span><span class="grow sub">${T('vbNone')}</span><span></span></li>`}</ul></div>`;
    const clock = `${String(8 + (s.turn % 12)).padStart(2, '0')}:${String((s.turn * 17) % 60).padStart(2, '0')}`;
    return seqPromise(res => {
      openModal(`<div class="vb-head"><div class="vb-ttl">${I('goal')}<b>${T('vbTitle')}</b><span class="sub">${T('vbSub', { n: s.turn })}</span></div><span class="vb-meta"><i class="vb-dot"></i>${T('vbLine')} · ${clock}</span><button class="icon-btn" data-action="close-modal">✕</button></div>
        <div class="vb-grid">${col(vframe({ bg: 'ev:vmbg', kind: 'council', person: mira, tag: `${I('goal')} ${T('vbRat')}`, sub: mSay }), rt, rt.some(n => n.kind === 'bad'))}
          ${col(vframe({ bg: 'ev:vmbg', kind: 'bridge', person: kade, tag: `${I('rank')} ${T('vbFlt')}`, sub: kSay }), fl, fl.some(n => n.kind === 'bad'))}</div>
        <div class="arr-foot"><button class="btn" data-action="tr-log">${I('mail')} ${T('trLog')}</button><button class="btn primary" data-action="close-modal">${T('trOk')}</button></div>`, 'vb-modal');
      UI.modalCleanup = res;
      // Untertitel abtippen wie bei einer Videobotschaft
      $('#modal-root').querySelectorAll('.vm-text').forEach(p => { const full = p.dataset.type; let i = 0; p.textContent = ''; const t = setInterval(() => { if (!p.isConnected || i >= full.length) { clearInterval(t); if (p.isConnected) p.textContent = full; return; } p.textContent = full.slice(0, i += 3); }, 20); });
      ST.Audio.sfx(all.length ? 'incoming' : 'select');
    });
  }

  // Weltwunder des Planetentyps
  const WONDER_COL = { pop: '#9fd0ff', research: '#5fd3d3', credits: '#ffd86b', sensor: '#c4e4ff', industry: '#ff9a5a', mining: '#e0a173', shield: '#6fb6ff' };
  function wonderCard(s, pl) {
    const o = G.wonderOption(s, pl); if (!o) return '';
    if (!o.reqOk && o.builtAt == null && o.queuedAt == null && ST.HomeUI && ST.HomeUI.guideOn()) return '';
    const w = o.def, f = s.factions[0];
    let state;
    if (o.builtAt === pl.id) state = `<span class="badge-done">${I('check')} ${T('wonderHere')}</span>`;
    else if (o.builtAt != null) { const bp = s.planets[o.builtAt]; state = `<span class="sub">${T('wonderBuiltAt', { planet: esc(bp.name), name: esc(s.factions[bp.owner] ? s.factions[bp.owner].name : '?') })}</span>`; }
    else if (o.queuedAt != null) state = `<span class="sub">${I('industry')} ${T('wonderQueued', { planet: esc(s.planets[o.queuedAt].name) })}</span>`;
    else if (!o.reqOk) state = `<span class="badge-lock">${I('lock')} ${T('requires', { req: reqText(w.req) })}</span>`;
    else state = `<button class="btn gold" data-action="build-wonder" data-id="${pl.id}" data-w="${w.id}" ${o.affordable ? '' : 'disabled'}>${I('wonder')} ${T('build')}</button>${o.affordable ? '' : ` <span class="sub neg">${T('tooExpensive')}</span>`}`;
    void f;
    return `<div class="section">${I('wonder')}<h3>${T('wonderTitle')}</h3></div>
      <div class="wonder-card ${o.builtAt === pl.id ? 'built' : ''}" style="--wc:${WONDER_COL[w.effect]}">
        <div class="wonder-ico">${I('wonder')}</div>
        <div class="grow"><b>${T('w_' + w.id)}</b><p>${T('wd_' + w.id)}</p>
          <div class="effect">${I('next')} ${T('wfx_' + w.effect, { n: Math.round(D.WONDER_FX[w.effect] * 100) })}</div>
          ${o.builtAt == null ? `<div class="cost">${costHtml(w.cost, s.factions[0], pl)}</div>` : ''}
          <div class="actions">${state}</div>
          <p class="sub">${T('wonderUnique')}</p></div></div>`;
  }
  function showWonder(plId) {
    const s = UI.state, pl = s.planets[plId], w = D.WONDERS[pl.type];
    return seqPromise(res => {
      openModal(`<div class="celebrate wonder" style="--wc:${WONDER_COL[w.effect]}">
        <div class="rays"></div>
        <div class="pv-wrap wonder-hero"><canvas class="planet-view" width="440" height="240" data-planet="${pl.id}"></canvas></div>
        <div class="sub">${T('wonderDoneTitle')}</div>
        <h1>${I('wonder', 'big-rank')} ${T('w_' + w.id)}</h1>
        <p>${T('wd_' + w.id)}</p>
        <p class="unl-effect"><b>${T('wfx_' + w.effect, { n: Math.round(D.WONDER_FX[w.effect] * 100) })}</b></p>
        <div class="actions center"><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'celebrate-modal unlock-modal');
      UI.modalCleanup = res;
      ST.Audio.jingle('victory', true) || ST.Audio.sfx('fanfare');
    });
  }

  function buildingEffect(s, pl, b) {
    const cur = G.bl(pl, b), next = cur + 1;
    const y0 = G.planetYield(s, pl);
    const y1 = G.planetYield(s, pl, null, { [b]: next });
    const m = G.techMult(s, 0);
    const pair = (a, c, d) => `${fmt(a, d == null ? 1 : d)} → <b>${fmt(c, d == null ? 1 : d)}</b>`;
    switch (b) {
      case 'depot': { const c0 = G.storeCap(s, pl), c1 = c0 + (40 + 20 * pl.size); return `${T('storeCapLbl')}: ${pair(c0, c1, 0)}`; }
      case 'farm': return `${T('food')}: ${pair(y0.food, y1.food)}`;
      case 'mine': return `${T('ore')}: ${pair(y0.ore, y1.ore)} · ${T('crystal')}: ${pair(y0.crystal, y1.crystal)}`;
      case 'factory': return `${T('industry')}: ${pair(y0.industry, y1.industry)}`;
      case 'lab': return `${T('research')}: ${pair(y0.research, y1.research)}`;
      case 'spaceport': return `${T('credits')}: ${pair(y0.credits, y1.credits)}`;
      case 'habitat': { const a = G.maxPop(s, pl); return `${T('pop')} max.: ${pair(a, a / (1 + 0.2 * cur) * (1 + 0.2 * next))}`; }
      case 'shield': return `${T('shieldLabel')}: ${pair(cur * 60 * m.def, next * 60 * m.def, 0)}`;
      case 'battery': return `${T('defense')}: ${pair(cur * 40 * m.def, next * 40 * m.def, 0)} · ${T('attack')}: ${pair(cur * 8 * m.atk, next * 8 * m.atk, 0)}`;
      case 'barracks': return `${T('troops')}: ${pair(G.planetTroops(s, pl), G.planetTroops(s, pl) + 5)}`;
      case 'shipyard': return yardUnlockText(G.queuedLevel(pl, b) + 1);
      case 'radar': { const f = s.factions[0], H = ST.Home; if (H && !H.windowOpen(f)) return `${T('winBadgeShort')}: ${T('t_sensors')} <b>${G.lvl(f, 'sensors')}/${H.winSensors(f)}</b>`; const r = G.sensorRange(s, 0); return `${T('winRange')}: ${pair(r, r * 2, 0)}`; }
      default: return T('bd_' + b);
    }
  }
  // Wert eines Gebäudes auf Stufe l (für die Stufentabelle der Detailansicht)
  function buildingValueAt(s, pl, b, l) {
    const y = G.planetYield(s, pl, null, { [b]: l });
    const m = G.techMult(s, 0);
    switch (b) {
      case 'farm': return `${I('food', 'food')} ${fmt(y.food, 1)}`;
      case 'mine': return `${I('ore', 'ore')} ${fmt(y.ore, 1)} · ${I('crystal', 'crystal')} ${fmt(y.crystal, 1)}`;
      case 'factory': return `${I('industry', 'ind')} ${fmt(y.industry, 1)}`;
      case 'lab': return `${I('research', 'resc')} ${fmt(y.research, 1)}`;
      case 'spaceport': return `${I('credits', 'cr')} ${fmt(y.credits, 1)} · ${I('morale')} +${3 * l}`;
      case 'habitat': { const a = G.maxPop(s, pl) / (1 + 0.2 * G.bl(pl, 'habitat')); return `${I('pop', 'popc')} ${fmt(a * (1 + 0.2 * l), 1)} ${T('mio')}`; }
      case 'shield': return `${I('shield')} ${fmt(l * 60 * m.def)}`;
      case 'battery': return `${I('defense')} ${fmt(l * 40 * m.def)} · ${I('weapons')} ${fmt(l * 8 * m.atk)}`;
      case 'barracks': return `${I('troops')} ${fmt(G.planetTroops(s, pl) + 5 * (l - G.bl(pl, 'barracks')), 1)}`;
      case 'shipyard': return l ? `${I('check')} ${T('yardTier' + Math.min(3, l))}` : '–';
      case 'depot': { const base = 40 + 20 * pl.size; return `${I('depot')} ${fmt(base * (1 + l) + (pl.home ? 100 : 0))}`; }
    }
    return '';
  }
  function openBuildingDetail(plId, b) {
    const s = UI.state, pl = s.planets[plId], def = D.BUILDINGS[b];
    const o = G.buildingOption(s, pl, b);
    const cur = G.bl(pl, b);
    const ql = G.queuedLevel(pl, b);
    const rows = Array.from({ length: def.max + 1 }, (_, l) => {
      const c = l ? def.cost(l) : null;
      return `<tr class="${l === cur ? 'cur' : l < cur ? 'past' : l <= ql ? 'plan' : ''}"><td>${l === cur ? `<span class="tag">${T('now')}</span>` : l > cur && l <= ql ? `<span class="tag plan">${T('plannedTag')}</span>` : ''} ${T('level')} ${l}</td><td>${buildingValueAt(s, pl, b, l)}</td><td>${c ? costHtml(c) : '–'}</td></tr>`;
    }).join('');
    let action = '';
    if (o.maxed) action = cur < def.max ? plannedBadge(pl, b) : `<span class="badge-done">${I('check')} ${T('maxed')}</span>`;
    else if (!o.reqOk) action = `<span class="badge-lock">${I('lock')} ${T('requires', { req: reqText(o.req) })}</span>`;
    else action = `<button class="btn primary" data-action="build" data-id="${pl.id}" data-b="${b}" data-close="1" ${o.affordable ? '' : 'disabled'}>${I('factory')} ${cur || o.target > 1 ? T('upgrade') : T('build')} → ${T('level')} ${o.target}</button>${o.affordable ? '' : ` <span class="sub neg">${T('tooExpensive')}</span>`}`;
    openModal(`${modalHead(ST.bName(b, cur), b)}${backToResearch()}
      <div class="detail-hero"><canvas class="scene fit" width="560" height="220" data-scene="${b}" data-ptype="${pl.type}"></canvas>
        <div class="hero-cap"><b>${esc(pl.name)}</b> · ${T('level')} ${cur} / ${def.max}${ql > cur ? ` · ${T('plannedHero', { n: ql })}` : ''}</div></div>
      <div class="detail-cols"><div>
        <p class="lead">${T('bd_' + b)}</p>
        <div class="why-box">${I('goal')}<div><b>${T('whyGood')}</b><p>${T('bw_' + b)}</p></div></div>${focusBuildingLine(b)}
        ${!o.maxed && o.reqOk ? `<div class="effect big-effect">${I('next')} ${buildingEffect(s, pl, b)}</div>` : ''}
        <div class="actions">${action}</div>${b === 'shipyard' ? yardBestLine(s, pl) : ''}</div>
        <div>${b === 'shipyard' ? `<div class="sub td-sub">${T('yardLadder')}</div>${yardLadder(s, pl)}` : `<table class="table lvl"><thead><tr><th>${T('level')}</th><th>${T('effectPreview')}</th><th>${T('cost')}</th></tr></thead><tbody>${rows}</tbody></table>`}</div></div>`, 'wide detail-modal');
  }
  // Schiffsregister: alle Klassen nebeneinander; je Spalte wird der beste Wert hervorgehoben.
  // Vollständig: Kampfwerte, Tempo (Lj./Runde), Unterhalt, Kosten in allen drei Rohstoffen, nötige Werftstufe, Fähigkeiten, Stand (gesperrt/baubar)
  // Spaltenkopf anklicken sortiert (nochmal: umgekehrt), Filter Alle/Kampf/Zivil/Baubar
  const REG_FILTERS = ['all', 'combat', 'civil', 'build'];
  function shipKnown(f, x) { const sd = D.SHIPS[x]; return !sd.req || (G.reqMet(f, sd.req) && G.invented(f, 'ship', x)); }
  // Baubar = auf mindestens einer eigenen Welt mit Werft jetzt in Auftrag zu geben (Forschung, Werftstufe, Schmiede erfüllt)
  function shipBuildable(s, x) { return s.planets.some(p => p.owner === 0 && G.bl(p, 'shipyard') && G.shipOption(s, p, x).reqOk); }
  function shipCompareTable(cur, plId) {
    const s = UI.state, f = s.factions[0], m = G.techMult(s, 0);
    const sort = UI.regSort || { k: null, dir: 1 }, filt = UI.regFilter || 'all';
    const cols = [['atk', 'weapons', T('attack'), (v, sd) => fmt(v * m.atk, 1) + (sd.wings ? `<em class="wing-add">+${fmt(D.wingAtk(sd) * m.atk, 1)}</em>` : '')], ['hull', 'defense', T('hull'), v => fmt(v * m.def)], ['shield', 'shield', T('shieldLabel'), v => fmt(v * m.def)],
      ['speed', 'drive', T('cmpSpeed'), v => fmt(v * 55 * m.speed), false, 'tipSpeed'], ['upkeep', 'credits', T('upkeep'), v => fmt(v, 1), true, 'tipCmpUpkeep'], ['ind', 'industry', T('cost'), (v, sd) => `<span class="cmp-cost">${fmt(v)}<i class="ore">${I('ore')}${fmt(sd.ore || 0)}</i><i class="crystal">${sd.crystal ? I('crystal') + fmt(sd.crystal) : ''}</i></span>`, true, 'tipCmpCost']];
    const best = {};
    const val = (x, k) => k === 'atk' ? x.atk + D.wingAtk(x) : x[k];
    for (const [k, , , , low] of cols) { const vs = D.SHIP_ORDER.map(x => val(D.SHIPS[x], k)).filter(v => v > 0); best[k] = low ? Math.min(...vs) : Math.max(...vs); }
    const pl = plId != null ? s.planets[plId] : null, yardHere = pl && pl.owner === 0 ? G.bl(pl, 'shipyard') : null;
    const extras = sd => {
      const t = [];
      if (sd.wings) t.push([T('spWings', { n: sd.wings }), 'tipWings', { a: D.WING.atk, h: D.WING.hull, w: D.wingAtk(sd) }]);
      if (sd.troops) t.push([T('spTroops', { n: sd.troops }), sd.consumed ? 'tipTroopsGone' : 'tipTroopsShip']);
      if (sd.cargo) t.push([T('spCargo', { n: sd.cargo }), 'tipCargo']);
      if (sd.bomb && sd.bomb > 1) t.push([T('spBomb', { n: fmt(sd.bomb, 1) }), 'tipBombShip']);
      for (const k of ['flak', 'raid', 'ram', 'bio', 'anchor', 'forge']) if (sd[k]) t.push([T('sp' + k[0].toUpperCase() + k.slice(1)), 'tip' + k[0].toUpperCase() + k.slice(1)]);
      return t.map(([l, k, p]) => `<span class="sp" ${tip(T(k, p))}>${l}</span>`).join('');
    };
    const yardCell = x => { const l = D.yardLevel(x), miss = yardHere != null && yardHere < l;
      return `<td class="cmp-yard ${miss ? 'warn' : ''}" ${tip(miss ? T('tipYardNeed', { name: yn(l) }) : T('tipCmpYard', { name: yn(l) }))}><span class="yl-dot l${l}">${l}</span>${yn(l)}</td>`; };
    // Zeilen filtern und sortieren
    const pass = x => { const sd = D.SHIPS[x]; return filt === 'combat' ? !sd.civil : filt === 'civil' ? !!sd.civil : filt === 'build' ? shipBuildable(s, x) : true; };
    let rows = D.SHIP_ORDER.filter(pass);
    if (sort.k) {
      const key = sort.k === 'name' ? x => T('s_' + x) : sort.k === 'yard' ? x => D.yardLevel(x) * 1000 + D.SHIPS[x].size : x => val(D.SHIPS[x], sort.k) || 0;
      rows = rows.slice().sort((p, q) => { const a = key(p), b = key(q); return (typeof a === 'string' ? a.localeCompare(b, 'de') : a - b) * sort.dir || D.SHIP_ORDER.indexOf(p) - D.SHIP_ORDER.indexOf(q); });
    }
    const arrow = k => sort.k === k ? `<span class="sort-ar">${sort.dir > 0 ? '▲' : '▼'}</span>` : '';
    const th = (k, inner, cls, tk) => `<th class="sortable ${cls || ''} ${sort.k === k ? 'sorted' : ''}" data-action="reg-sort" data-k="${k}" ${tk ? tip(T(tk)) : ''}>${inner}${arrow(k)}</th>`;
    const head = th('name', T('cmpName')) + cols.map(([k, ic, l, , , tk]) => th(k, `${I(ic)} ${l}`, 'num', tk)).join('') + th('yard', `${I('shipyard')} ${T('cmpYard')}`, '', 'tipCmpYardHead');
    const body = rows.length ? rows.map(x => {
      const sd = D.SHIPS[x], kn = shipKnown(f, x);
      return `<tr class="${x === cur ? 'cur' : ''} ${kn ? '' : 'unknown'} clickable" data-action="detail-ship" data-c="${x}" ${plId != null ? `data-id="${plId}"` : ''}><td class="rep-name" ${kn ? '' : tip(T('requires', { req: reqText(sd.req) }))}><canvas class="ship-ico" width="34" height="20" data-ship="${x}"></canvas><b>${T('s_' + x)}</b>${kn ? '' : I('lock')}</td>
        ${cols.map(([k, , , fn]) => `<td class="num ${k !== 'ind' && val(sd, k) && val(sd, k) === best[k] ? 'best' : ''} ${!val(sd, k) ? 'muted' : ''}">${fn(sd[k] || 0, sd)}</td>`).join('')}${yardCell(x)}<td class="cmp-sp">${extras(sd)}</td><td class="sub">${T('role_' + x)}</td></tr>`;
    }).join('') : `<tr><td colspan="11" class="sub">${I('info')} ${T('regEmpty')}</td></tr>`;
    return `<table class="table cmp"><thead><tr>${head}<th>${T('cmpExtras')}</th><th>${T('role')}</th></tr></thead><tbody>${body}</tbody></table><p class="sub cmp-foot">${I('drive')} ${T('cmpFoot', { r: fmt(G.fleetRange(s, 0)) })}</p>`;
  }
  // Eigenes Fenster: Knopf oben, Werft-Reiter, Schiffsdetail und Forschung führen hierher
  function openShipRegister(cur, plId) {
    const s = UI.state, filt = UI.regFilter || 'all';
    const n = k => D.SHIP_ORDER.filter(x => { const sd = D.SHIPS[x]; return k === 'combat' ? !sd.civil : k === 'civil' ? !!sd.civil : k === 'build' ? shipBuildable(s, x) : true; }).length;
    const bar = `<div class="reg-bar"><div class="res-tabs">${REG_FILTERS.map(k => `<button class="res-tab ${filt === k ? 'on' : ''}" data-action="reg-filter" data-f="${k}" ${tip(T('regTip_' + k))}>${I({ all: 'menu', combat: 'weapons', civil: 'credits', build: 'shipyard' }[k])} ${T('regF_' + k)} <span class="sub">${n(k)}</span></button>`).join('')}</div>
      ${UI.regSort && UI.regSort.k ? `<button class="btn small" data-action="reg-sort" data-k="">${I('menu')} ${T('regSortReset')}</button>` : ''}<details class="tree-help reg-help"><summary ${tip(T('regHelpTip'))}>${I('help')}</summary><div class="sub">${T('regHelp')}</div></details></div>`;
    openModal(`${modalHead(T('regTitle'), 'shipyard')}${bar}<div class="reg-body">${shipCompareTable(cur, plId)}</div>`, 'wide detail-modal reg-modal');
    UI.regCtx = { cur, plId };
  }
  function openShipDetail(c, plId, color) {
    const s = UI.state, sd = D.SHIPS[c], m = G.techMult(s, 0);
    const pl = plId != null ? s.planets[plId] : null;
    const o = pl ? G.shipOption(s, pl, c) : null;
    const vals = k => D.SHIP_ORDER.map(x => D.SHIPS[x][k]);
    const statBar = (label, icon, v, max, txt) => `<div class="stat-row"><span class="sub">${I(icon)} ${label}</span><span class="sbar"><i style="width:${v ? Math.max(3, v / max * 100) : 0}%"></i></span><b>${txt}</b></div>`;
    const totAtk = x => x.atk + D.wingAtk(x), maxAtk = Math.max(...D.SHIP_ORDER.map(x => totAtk(D.SHIPS[x])));
    const stats = (sd.wings ? `<div class="stat-row" ${tip(wingAtkTip(sd, m))}><span class="sub">${I('weapons')} ${T('attack')}</span><span class="sbar"><i style="width:${Math.max(3, sd.atk / maxAtk * 100)}%"></i><i class="wing" style="width:${D.wingAtk(sd) / maxAtk * 100}%"></i></span><b>${fmt(sd.atk * m.atk, 1)}<em class="wing-add">+${fmt(D.wingAtk(sd) * m.atk, 1)}</em></b></div>`
      : statBar(T('attack'), 'weapons', sd.atk, maxAtk, fmt(sd.atk * m.atk, 1)))
      + statBar(T('hull'), 'defense', sd.hull, Math.max(...vals('hull')), fmt(sd.hull * m.def))
      + statBar(T('shieldLabel'), 'shield', sd.shield, Math.max(...vals('shield')), fmt(sd.shield * m.def))
      + statBar(T('speed'), 'drive', sd.speed, Math.max(...vals('speed')), fmt(sd.speed * 55 * m.speed) + ' ' + T('ly'))
      + statBar(T('troops'), 'troops', sd.troops || 0, Math.max(...vals('troops').map(v => v || 0)), fmt(sd.troops || 0))
      + statBar(T('upkeep'), 'credits', sd.upkeep, Math.max(...vals('upkeep')), fmt(sd.upkeep, 1));
    const action = !o ? '' : !o.reqOk ? (pl && G.bl(pl, 'shipyard') ? shipLock(s, pl, c, o) : `<span class="badge-lock">${I('lock')} ${T('requires', { req: reqText(sd.req) || T('b_shipyard') })}</span>`)
      : `<button class="btn primary" data-action="build-ship" data-id="${pl.id}" data-c="${c}" data-close="1" ${o.affordable ? '' : 'disabled'}>${I('shipyard')} ${T('build')}</button>`;
    openModal(`${modalHead(T('s_' + c), 'fleet')}${backToResearch()}
      <div class="detail-hero ship"><canvas id="ship3d" width="600" height="280"></canvas><div class="hero-cap">${I('info')} ${T('dragToRotate')}</div></div>
      <div class="detail-cols"><div>
        <p class="lead">${T('sd_' + c)}</p>
        <div class="why-box">${I('goal')}<div><b>${T('whyGood')}</b><p>${T('sw_' + c)}</p></div></div>
        ${sd.req && (!o || o.reqOk) ? `<p class="sub">${I('lock')} ${T('requires', { req: reqText(sd.req) })}</p>` : ''}
        ${D.yardLevel(c) > 1 ? `<p class="sub">${I('shipyard')} ${T('yardNeed', { name: yn(D.yardLevel(c)) })}</p>` : ''}
        <div class="cost">${costHtml({ ind: sd.ind, ore: sd.ore, crystal: sd.crystal }, s.factions[0])}</div>${upkeepLine(s, c)}
        <div class="actions">${action}</div></div>
        <div class="ship-stat-box">${stats}${sd.troops ? `<p class="sub">${I('troops')} ${T('troopsCarried', { n: sd.troops })}</p>` : ''}</div></div>
      <div class="actions reg-link"><button class="btn" data-action="ship-register" data-c="${c}" ${plId != null ? `data-id="${plId}"` : ''}>${I('stats')} ${T('regOpen')}</button></div>`, 'wide detail-modal');
    ST.Ship3D.create(document.getElementById('ship3d'), c, color || s.factions[0].color);
  }

  // Alles bis zur Höchststufe liegt schon in der Bauschlange: zeigen, bis wohin geplant ist (gebaut ist erst cur)
  function plannedBadge(pl, b) {
    const q = G.queuedLevel(pl, b), cur = G.bl(pl, b);
    return `<span class="badge-plan" ${tip(T('plannedTip', { cur, n: q, name: ST.bName(b, q) }))}>${I('factory')} ${T('plannedTo', { n: q })}</span>`;
  }
  function buildingRow(s, pl, b, budget) {
    const o = G.buildingOption(s, pl, b);
    const cur = G.bl(pl, b);
    const def = D.BUILDINGS[b];
    let action;
    if (o.maxed) action = cur < def.max ? plannedBadge(pl, b) : `<span class="badge-done">${I('check')} ${T('maxed')}</span>`;
    else if (!o.reqOk) {
      const f = s.factions[0];
      if (def.req && G.reqMet(f, def.req) && !G.invented(f, 'building', b)) action = labBadge(f, 'building', b);
      else if (def.neutron && G.reqMet(f, def.req)) action = `<span class="badge-lock" ${tip(T('forgeNeedsLab'))}>${I('lock')} ${T('b_lab')} 2</span>`;
      else if (ST.Home && ST.Home.STAGED[b] === 'launch' && !ST.Home.introduced(f, b) && !ST.Home.windowOpen(f)) action = windowBadge(s, f);
      else if (ST.Home && ST.Home.STAGED[b] && !ST.Home.introduced(f, b)) action = `<span class="badge-lock" ${tip(T('stagedTip_' + ST.Home.STAGED[b]))}>${I('lock')} ${T('stagedShort_' + ST.Home.STAGED[b])}</span>`;
      else if (o.tierNeed) action = tierBadge(o.tierNeed, o.target);
      else action = `<span class="badge-lock" ${tip(T('requires', { req: reqText(o.req) }))}>${I('lock')} ${reqText(o.req)}</span>`;
    }
    else action = `<button class="btn small fixed" data-action="build" data-id="${pl.id}" data-b="${b}" ${o.affordable ? '' : 'disabled'} ${o.affordable ? '' : tip(T('tooExpensive'))}>${cur || o.target > 1 ? T('upgrade') : T('build')}</button>`;
    const queued = G.queuedLevel(pl, b) - cur;
    const dmgT = pl.dmg && pl.dmg[b] > 0 && cur ? pl.dmg[b] : 0;
    const pips = Array.from({ length: def.max }, (_, i) => `<i class="${dmgT && i === cur - 1 ? 'on dmg' : i < cur ? 'on' : i < cur + queued ? 'q' : ''}"></i>`).join('');
    return `<li class="b-row ${o.reqOk ? '' : 'locked'}">
      <canvas class="scene b-scene" width="56" height="56" data-scene="${b}" data-ptype="${pl.type}" ${o.reqOk ? '' : 'data-locked="1"'} data-action="detail-building" data-id="${pl.id}" data-b="${b}" ${tip(T('tipDetails'))}></canvas>
      <div class="grow"><div class="b-top"><button class="link b-name" data-action="detail-building" data-id="${pl.id}" data-b="${b}">${ST.bName(b, cur)} ${I('info')}</button><span class="pips small">${pips}</span>${dmgT ? `<span class="dmg-badge" ${tip(T('tipDamagedOne', { n: dmgT }))}>${I('repair')} ${T('turnsN', { n: dmgT })}</span>` : ''}</div>
        <div class="sub">${T('bd_' + b)}</div>
        ${!o.maxed && o.reqOk ? `<div class="effect">${buildingEffect(s, pl, b)}</div><div class="cost">${costHtml(o.cost, s.factions[0], pl)}</div>` : ''}
      </div><div class="b-act">${action}</div>
      ${ST.Requirements.details(s,pl,o,'building',budget)}</li>`;
  }
  const curLoad = () => (UI.colonyLoad || (UI.colonyLoad = ST.Save.getPref('colonyLoad', 'light'))) === 'full' ? 'full' : 'light';
  // Kolonieschiff: Ladung wählen (leicht = schnell, voll = mehr Siedler und Startvorrat, aber langsamer)
  function loadSeg(s, pl) {
    const cur = curLoad();
    const btn = k => { const L = D.COLONY_LOAD[k]; return `<button class="seg-btn ${k === cur ? 'on' : ''}" data-action="colony-load" data-load="${k}" data-id="${pl.id}" ${tip(T('loadTip_' + k, { n: L.pop, ore: L.ore, crystal: L.crystal, sp: Math.round((1 - L.speed) * 100) }))}>${T(k === 'full' ? 'loadFull' : 'loadLight')} · ${L.pop} ${T('mio')}</button>`; };
    return `<div class="load-row"><span class="sub">${I('pop')} ${T('loadLbl')}</span><div class="seg">${btn('light')}${btn('full')}</div></div>`;
  }
  // Planetenstufe nötig: Abzeichen an der Gebäudezeile
  function tierBadge(t, lvl) {
    return `<span class="badge-lock" ${tip(T('tipTierNeed', { lvl, name: T('tierName' + t) }))}>${I('planets')} ${T('tierName' + t)}</span>`;
  }
  // Kopfleiste im Bauen-Reiter: Planetenstufe, was sie erlaubt, Ausbau mit Kosten und Einwohnerbedarf
  function tierStrip(s, pl) {
    const t = G.tier(pl), o = G.tierOption(s, pl), f = s.factions[0];
    const blocked = D.BUILDING_ORDER.filter(b => { const x = G.buildingOption(s, pl, b), d = D.BUILDINGS[b]; return x.tierNeed && G.reqMet(f, d.req) && (!d.req || G.invented(f, 'building', b)); });
    const pips = [1, 2, 3, 4].map(k => `<i class="${k <= t ? 'on' : ''}">${k}</i>`).join('');
    let right, next = '';
    if (!o) right = `<span class="badge-done">${I('check')} ${T('maxed')}</span>`;
    else {
      next = `<div class="sub ts-next">${I('next')} ${T('tierNext', { name: T('tierName' + o.tier), n: fmt(o.pop, 1) })}${o.popOk ? '' : ` <b class="neg">(${fmt(pl.pop, 1)})</b>`}</div><div class="cost">${costHtml(o.cost, f, pl)}</div>`;
      right = o.queued ? `<span class="sub">${I('industry')} ${T('tierRunning')}</span>`
        : `<button class="btn small fixed ${blocked.length ? 'primary' : ''}" data-action="tier-up" data-id="${pl.id}" ${o.possible && o.affordable ? '' : 'disabled'} ${tip(o.popOk ? (o.affordable ? T('tierUpTip', { name: T('tierName' + o.tier), n: D.tierCap(o.tier) }) : T('tooExpensive')) : T('tierPopTip', { n: fmt(o.pop, 1) }))}>${I('up')} ${T('tierUpBtn', { name: T('tierName' + o.tier) })}</button>`;
    }
    return `<div class="yard-strip tier-strip ${blocked.length && o ? 'wants' : ''}"><span class="ys-pips">${pips}</span><div class="grow"><b>${T('tierName' + t)} <span class="sub ts-help" ${tip(T('tierHelp'))}>${I('help')}</span></b>
      <div class="sub" ${tip(T('tierSubTip', { n: D.tierCap(t), r: Math.round(D.TIER_ROOM * (t - 1) * 100) }))}>${T('tierSub', { n: D.tierCap(t) })}</div>
      ${blocked.length && o ? `<div class="sub warn" ${tip(T('tierWaitTip', { name: T('tierName' + t), list: blocked.map(b => T('b_' + b)).join(', ') }))}>${I('lock')} ${T(blocked.length === 1 ? 'tierWaitOne' : 'tierWait', { n: blocked.length })}</div>` : ''}${next}</div>
      ${right}</div>`;
  }
  function shipCard(s, pl, c, budget) {
    const o = G.shipOption(s, pl, c, c === 'colony' ? curLoad() : undefined);
    const sd = D.SHIPS[c];
    const m = G.techMult(s, 0);
    return `<div class="ship-card ${o.reqOk ? '' : 'locked'}">
      <canvas class="ship-ico big clickable" width="64" height="40" data-ship="${c}" data-action="detail-ship" data-c="${c}" data-id="${pl.id}" ${tip(T('tipDetails3d'))}></canvas>
      <div class="grow"><button class="link b-name" data-action="detail-ship" data-c="${c}" data-id="${pl.id}">${T('s_' + c)} ${I('info')}</button> <span class="tag role">${T('role_' + c)}</span><div class="sub">${T('sd_' + c)}</div>
        <div class="ship-stats">${shipStatChips(sd, m)}</div>
        ${shipSpecials(sd)}${c === 'colony' ? loadSeg(s, pl) : ''}
        <div class="cost">${costHtml(o.cost, s.factions[0], pl)}${sd.troops ? `<span class="cost-pop" ${tip(T('sdTroopPop', { n: fmt(o.settlers, 1) }))}>${I('pop')} −${fmt(o.settlers, 1)}</span>` : ''}</div>${upkeepLine(s, c, true)}</div>
      <div class="b-act">${o.reqOk ? `<button class="btn small fixed" data-action="build-ship" data-id="${pl.id}" data-c="${c}" ${c === 'colony' ? `data-load="${o.load}"` : ''} ${o.affordable ? '' : 'disabled'}>${T('build')}</button>`
        : shipLock(s, pl, c, o)}</div>
      ${ST.Requirements.details(s,pl,o,'ship',budget)}
    </div>`;
  }

  // Laufende Kosten: Unterhalt pro Runde (mit Technik-Rabatt) und was danach vom Einkommen bleibt
  function upkeepLine(s, c, short) {
    const up = D.SHIPS[c].upkeep * Math.max(0.2, 1 - G.tfx(s.factions[0], 'upkeep') - G.focusFx(s, s.factions[0], 'upkeep'));
    const t = G.factionTotals(s, 0), after = t.credits - t.upkeep - up;
    const aft = `<b class="${after < 0 ? 'neg' : 'pos'}">${after >= 0 ? '+' : ''}${fmt(after, 1)}</b>`;
    return `<div class="upkeep-line ${short ? 'short' : ''}" ${tip(T('tipUpkeepLine', { now: fmt(t.credits - t.upkeep, 1) }))}>${I('credits', 'cr')}${short
      ? `<span>${T('upkeepShort', { n: fmt(up, 1) })}</span><span class="sub">→</span>${aft}`
      : `<span>${T('upkeepPerTurn', { n: fmt(up, 1) })}</span><span class="sub">· ${T('incomeAfter')}</span>${aft}`}</div>`;
  }
  // Besondere Fähigkeiten einer Klasse als kleine Marken
  // Alle Grundwerte eines Schiffs, immer vollständig (auch 0), mit Namen im Tooltip
  function shipStatChips(sd, m) {
    const c = (k, icon, v) => `<span class="${+v === 0 ? 'zero' : ''}" ${tip(T(k))}>${I(icon)}${v}</span>`;
    // Träger: eigene Waffen plus Angriff der Jagdstaffeln, getrennt sichtbar
    const atk = sd.wings ? `<span ${tip(wingAtkTip(sd, m))}>${I('weapons')}${fmt((sd.atk || 0) * m.atk, 1)}<em class="wing-add">+${fmt(D.wingAtk(sd) * m.atk, 1)}</em></span>`
      : c('attack', 'weapons', fmt((sd.atk || 0) * m.atk, 1));
    return atk + c('hull', 'defense', fmt(sd.hull * m.def)) + c('shieldLabel', 'shield', fmt((sd.shield || 0) * m.def))
      + c('troops', 'troops', sd.troops || 0) + c('speed', 'drive', fmt(sd.speed * 55 * m.speed) + '\u00a0' + T('ly'));
  }
  function wingAtkTip(sd, m) {
    return T('tipAtkWings', { own: fmt((sd.atk || 0) * m.atk, 1), n: sd.wings, a: fmt(D.WING.atk * m.atk, 1), w: fmt(D.wingAtk(sd) * m.atk, 1), tot: fmt(((sd.atk || 0) + D.wingAtk(sd)) * m.atk, 1) });
  }
  function shipSpecials(sd) {
    const t = [];
    if (sd.wings) t.push([T('spWings', { n: sd.wings }), 'tipWings', { a: D.WING.atk, h: D.WING.hull, w: D.wingAtk(sd) }]);
    if (sd.troops) t.push([T('spTroops', { n: sd.troops }), sd.consumed ? 'tipTroopsGone' : 'tipTroopsShip']);
    if (sd.bomb && sd.bomb > 1) t.push([T('spBomb', { n: fmt(sd.bomb, 1) }), 'tipBombShip']);
    if (sd.bomb != null && sd.bomb < 1) t.push([T('spNoBomb'), 'tipNoBomb']);
    if (sd.flak) t.push([T('spFlak'), 'tipFlak']);
    if (sd.raid) t.push([T('spRaid'), 'tipRaid']);
    if (sd.ram) t.push([T('spRam'), 'tipRam']);
    if (sd.bio) t.push([T('spBio'), 'tipBio']);
    if (sd.anchor) t.push([T('spAnchor'), 'tipAnchor']);
    if (sd.forge) t.push([T('spForge'), 'tipForge']);
    if (sd.cargo) t.push([T('spCargo', { n: sd.cargo }), 'tipCargo']);
    return t.length ? `<div class="sp-tags">${t.map(([l, k, p]) => `<span class="sp" ${tip(T(k, p))}>${l}</span>`).join('')}</div>` : '';
  }
  const yn = l => T('yardName' + Math.min(3, Math.max(1, l)));
  // Welche Schiffe eine Werftstufe neu freigibt (Klassen, die genau diese Stufe brauchen)
  function yardUnlockText(l) {
    const names = D.SHIP_ORDER.filter(c => D.yardLevel(c) === l).map(c => T('s_' + c)).join(', ');
    return l > 1 ? `${T('yardUnlocks', { list: names })} · ${yardBonusText(l)}` : T('bd_shipyard');
  }
  // Boni einer Werftstufe als kurzer Text
  function yardBonusText(l) {
    const b = D.yardBonus(l), out = [];
    if (b.speed) out.push(T('yardBonusSpeed', { n: Math.round(b.speed * 100) }));
    if (b.cost) out.push(T('yardBonusCost', { n: Math.round(b.cost * 100) }));
    return out.length ? out.join(' · ') : T('yardBase');
  }
  // Größte eigene Werft (für Hinweise in der Forschung)
  function bestYard(s) {
    let pl = null;
    for (const p of s.planets) if (p.owner === 0 && G.bl(p, 'shipyard') && (!pl || G.bl(p, 'shipyard') > G.bl(pl, 'shipyard'))) pl = p;
    return { pl, l: pl ? G.bl(pl, 'shipyard') : 0 };
  }
  // Bedingungen außerhalb der Forschung: Werftstufe, Neutronenschmiede, Neutronenstern
  function extraNeeds(s, u) {
    const out = [];
    if (u.kind === 'ship' && D.SHIPS[u.id]) {
      const need = D.yardLevel(u.id), by = bestYard(s);
      if (need > 1) out.push({ icon: 'shipyard', need, ok: by.l >= need, short: String(need), tip: T('yardChipTip', { name: yn(need) }),
        txt: by.l >= need ? T('yardHave', { name: yn(need), planet: esc(by.pl.name) }) : T('yardMiss', { name: yn(need), have: by.l ? yn(by.l) : '–' }), pl: by.pl });
      if (D.SHIPS[u.id].forge) { const ok = s.planets.some(p => p.owner === 0 && G.bl(p, 'forge')); out.push({ icon: 'forge', ok, short: '', tip: T('needForge'), txt: T(ok ? 'forgeHave' : 'forgeMiss') }); }
    }
    if (u.kind === 'building' && D.BUILDINGS[u.id] && D.BUILDINGS[u.id].neutron) out.push({ icon: 'star', ok: s.planets.some(p => p.owner === 0 && s.systems[p.systemId].star === 'neutron'), short: '', tip: T('neutronNeed'), txt: T('neutronNeed') });
    return out;
  }
  const needPips = (s, u) => extraNeeds(s, u).map(x => `<i class="need-pip ${x.ok ? 'ok' : 'miss'}" ${tip(x.tip)}>${I(x.icon)}${x.short}</i>`).join('');
  function needLines(s, u) {
    const ns = extraNeeds(s, u); if (!ns.length) return '';
    return `<div class="need-box"><div class="sub td-sub">${T('buildNeeds')}</div>${ns.map(x => `<div class="need-line ${x.ok ? 'ok' : 'miss'}">${I(x.icon)}<span class="grow">${x.txt}</span>${x.ok ? I('check') : x.icon === 'shipyard' && x.pl ? `<button class="btn small" data-action="detail-building" data-from="research" data-id="${x.pl.id}" data-b="shipyard">${I('shipyard')} ${T('yardOpen')}</button>` : I('lock')}</div>`).join('')}</div>`;
  }
  function yardBestLine(s, pl) {
    const by = bestYard(s);
    return by.pl && by.pl.id !== pl.id && by.l > G.bl(pl, 'shipyard') ? `<p class="sub">${I('shipyard')} ${T('yardBest', { planet: esc(by.pl.name), name: yn(by.l) })}</p>` : '';
  }
  // Kopfleiste im Schiffe-Reiter: Stufe als drei Felder, Boni, Hinweis auf gesperrte Schiffe, Knopf zur Werft
  function yardStrip(s, pl) {
    const l = G.bl(pl, 'shipyard'), f = s.factions[0];
    const waiting = D.SHIP_ORDER.filter(c => { const o = G.shipOption(s, pl, c); return o.yardMissing && G.reqMet(f, D.SHIPS[c].req) && G.invented(f, 'ship', c); });
    const ql = G.queuedLevel(pl, 'shipyard');
    const pips = [1, 2, 3].map(k => `<i class="${k <= l ? 'on' : k <= ql ? 'q' : ''}">${k}</i>`).join('');
    // „Ausbau“ nur anbieten, wenn der Ausbau jetzt auch möglich ist; sonst führt der Knopf nur zur Werft.
    // Liegt schon ein Ausbau in der Schlange, gilt der nächste Schritt danach (yo.target)
    const yo = l < 3 ? G.buildingOption(s, pl, 'shipyard') : null, canUp = !!(yo && yo.reqOk && yo.affordable && !yo.maxed);
    return `<div class="yard-strip ${waiting.length ? 'wants' : ''}"><span class="ys-pips">${pips}</span><div class="grow"><b>${T('yardName' + Math.min(3, l))}</b><div class="sub">${yardBonusText(l)}</div>
      ${ql > l ? `<div class="sub plan" ${tip(T('yardPlannedTip', { name: yn(ql) }))}>${I('factory')} ${yn(ql)}</div>` : ''}
      ${waiting.length && ql <= l ? `<div class="sub warn" ${tip(T('yardWaitTip', { name: yn(l + 1), list: waiting.map(c => T('s_' + c)).join(', ') }))}>${I('lock')} ${T(waiting.length === 1 ? 'yardWaitingOne' : 'yardWaiting', { n: waiting.length, ship: T('s_' + waiting[0]), name: yn(l + 1) })}</div>` : ''}</div>
      <button class="btn small ${waiting.length && canUp && ql <= l ? 'primary' : ''}" data-action="detail-building" data-id="${pl.id}" data-b="shipyard">${I('shipyard')} ${l < 3 && canUp ? T('yardUpgradeBtn', { name: yn(yo.target) }) : l < 3 ? T('yardOpen') : T('details')}</button></div>`;
  }
  // Werft als Leiter: drei Stufen mit Schiffen, Boni und Kosten
  function yardLadder(s, pl) {
    const cur = G.bl(pl, 'shipyard'), ql = G.queuedLevel(pl, 'shipyard'), f = s.factions[0], def = D.BUILDINGS.shipyard;
    const steps = [1, 2, 3].map(l => {
      const st = l <= cur ? 'got' : l <= ql ? 'plan' : l === ql + 1 ? 'next' : 'later';
      const ships = D.SHIP_ORDER.filter(c => D.yardLevel(c) === l).map(c => {
        const known = G.reqMet(f, D.SHIPS[c].req) && G.invented(f, 'ship', c);
        return `<span class="yl-ship ${known ? '' : 'unknown'}" data-action="detail-ship" data-c="${c}" data-id="${pl.id}" ${tip(`<b>${T('s_' + c)}</b><br>${T('role_' + c)}${known ? '' : '<br>' + T('yardNotResearched')}`)}><canvas class="ship-ico" width="44" height="26" data-ship="${c}"></canvas><small>${T('s_' + c)}</small></span>`;
      }).join('');
      return `<div class="yl-step ${st}"><div class="yl-head"><span class="yl-num">${l}</span><div class="grow"><b>${T('yardName' + l)}</b><div class="sub">${T('yardSize' + l)}</div></div>
        <span class="tag ${st}">${st === 'got' ? `${I('check')} ${T('yardGot')}` : st === 'plan' ? `${I('factory')} ${T('plannedTag')}` : st === 'next' ? T('yardNextTag') : `${I('lock')} ${T('yardLaterTag')}`}</span></div>
        <div class="yl-ships">${ships}</div>
        <div class="yl-foot"><span class="yl-bonus">${I('next')} ${yardBonusText(l)}</span>${st === 'got' ? '' : `<span class="cost">${costHtml(def.cost(l), f, pl)}</span>`}</div></div>`;
    }).join('<div class="yl-arrow">' + I('next') + '</div>');
    return `<div class="yard-ladder">${steps}</div>`;
  }
  function yardBadge(o) {
    return `<span class="badge-lock" ${tip(T('tipYardNeed', { name: yn(o.yardNeed) }))}>${I('lock')} ${T('yardShort', { name: yn(o.yardNeed) })}</span>`;
  }
  // Fenster ins All: nennt genau, was noch fehlt (Bauwerk Sternwarte, Forschung Sensorik), Erklärung im Hinweis
  function windowBadge(s, f) {
    const H = ST.Home, need = H.winSensors(f), lv = G.lvl(f, 'sensors'), obs = H.hasObservatory(s, f);
    const tn = H.tasksDone(f), tneed = H.RULE.tasks, tok = tn >= tneed;
    const miss = [obs ? null : T('b_radar'), lv >= need ? null : T('t_sensors') + ' ' + need, tok ? null : T('winNeedTasksShort', { n: tn, m: tneed })].filter(Boolean);
    const row = (ok, txt) => `<br>${ok ? '✓' : '✗'} ${txt}`;
    const t = `<b>${T('winBadgeShort')}</b><br>${T('winWhatTip')}${row(obs, T('winNeedObs'))}${row(lv >= need, T('winNeedSens', { n: need, lv }))}${row(tok, T('winNeedTasks', { n: tn, m: tneed }))}`;
    return `<span class="badge-lock" ${tip(t)}>${I('lock')} ${miss[0] || T('winBadgeShort')}${miss.length > 1 ? ' +' + (miss.length - 1) : ''}</span>`;
  }
  function shipLock(s, pl, c, o) {
    const sd = D.SHIPS[c], f = s.factions[0];
    if (!G.bl(pl, 'shipyard')) return `<span class="badge-lock">${I('lock')} ${T('b_shipyard')}</span>`;
    if (o.guardBlock) return `<span class="badge-lock" ${tip(T('sgYardTip'))}>${I('lock')} ${T('sgYard')}</span>`;
    if (sd.req && G.reqMet(f, sd.req) && !G.invented(f, 'ship', c)) return labBadge(f, 'ship', c);
    if (o.forgeMissing && G.reqMet(f, sd.req)) return `<span class="badge-lock" ${tip(T('needForge'))}>${I('lock')} ${T('b_forge')}</span>`;
    if (o.yardMissing && G.reqMet(f, sd.req)) return yardBadge(o);
    if (o.colonyWait && o.colonyWait.why === 'window') return windowBadge(s, f);
    if (o.popShort && !o.colonyWait) return `<span class="badge-lock" ${tip(T(sd.troops ? 'troopPopTip' : 'loadPopTip', { n: fmt(o.popNeed, 1) }))}>${I('pop')} ${T('loadPopShort', { n: o.popNeed })}</span>`;
    if (o.colonyWait) { const w = o.colonyWait; return `<span class="badge-lock" ${tip(T('cwTip_' + w.why, { planet: esc(w.planet || ''), pop: fmt(w.pop || 0, 1), need: w.need, name: w.name || '' }))}>${I('lock')} ${T('cwShort_' + w.why, { pop: fmt(w.pop || 0, 1), need: w.need, name: w.name || '' })}</span>`; }
    return `<span class="badge-lock" ${tip(T('requires', { req: reqText(sd.req) }))}>${I('lock')} ${reqText(sd.req)}</span>`;
  }

  // Landen: Stärke gegen Garnison und Siegchance im Bodenkampf
  function invadeInfo(s, fl, pl) {
    const n = G.invadeStrength(s, fl), c = Math.round(G.groundChance(s, pl, fl.owner, n) * 100);
    const lbl = T('invade', { n: fmt((pl.ground && pl.ground.owner === fl.owner ? pl.ground.troops : 0) + n, 1), d: fmt(G.groundDefense(s, pl), 1), c });
    return { n, c, label: lbl, tip: lbl + '<br>' + T('invadeTip') };
  }
  // Laufender Bodenkampf: Kräfteverhältnis, Siegchance, Versorgung; gleiche Karte für Angreifer und Verteidiger
  function groundCard(s, pl) {
    const g = pl.ground; if (!g) return '';
    const mine = g.owner === 0, a = g.troops, d = G.groundDefense(s, pl), tot = Math.max(0.1, a + d);
    const c = Math.round(G.groundChance(s, pl, g.owner) * 100), sup = G.groundSupplied(s, pl, g.owner);
    const ac = s.factions[g.owner].color, dc = s.factions[pl.owner].color;
    const good = mine ? c >= 50 : c < 50, supGood = mine ? sup : !sup;
    return `<div class="ground-card ${mine ? 'mine' : 'foe'}">
      <div class="gc-head">${I('troops')}<b>${T('gcTitle')}</b><span class="sub">${T('gcRound', { n: g.rounds + 1 })}</span><span class="grow"></span><span class="sub gc-help" ${tip(T(mine ? 'gcHelp' : 'gcHelpFoe'))}>${I('help')}</span></div>
      <div class="gc-bar"><i style="width:${a / tot * 100}%;background:${ac}"></i><i style="width:${d / tot * 100}%;background:${dc}"></i></div>
      <div class="gc-lbl"><span>${T('gcAtt')} <b>${fmt(a, 1)}</b></span><span class="gc-c ${good ? 'pos' : 'neg'}">${T(mine ? 'gcChance' : 'gcChanceFoe', { c })}</span><span>${T('gcDef')} <b>${fmt(d, 1)}</b></span></div>
      <div class="gc-notes"><span class="${supGood ? 'pos' : 'neg'}">${I(sup ? 'fleet' : 'warn')} ${T(mine ? (sup ? 'gcSupplied' : 'gcCut') : (sup ? 'gcCutFoe' : 'gcCutFoeNo'))}</span><span class="neg">${I('industry')} ${T('gcHalf')}</span></div>
    </div>`;
  }
  function foreignPlanetBody(s, pl) {
    const t = D.PLANET_TYPES[pl.type];
    let html = groundCard(s, pl) + ruinCard(s, pl) + '<div class="kv">';
    if (pl.owner != null) {
      html += `<div><span>${I('pop')}${T('pop')}</span><b>${fmt(pl.pop, 1)}</b></div>
        <div ${tip(T('tipDefense'))}><span>${I('defense')}${T('defense')}</span><b>${fmt(pl.def)} / ${fmt(G.maxDef(s, pl))}</b></div>
        <div><span>${I('shield')}${T('shieldLabel')}</span><b>${fmt(G.planetShield(s, pl))}</b></div>
        <div ${tip(T('tipTroops'))}><span>${I('troops')}${T('troops')}</span><b>${fmt(G.groundDefense(s, pl), 1)}</b></div>
        <div ${tip(T('tipMissiles'))}><span>${I('missile')}${T('missiles')}</span><b>${pl.missiles || 0}</b></div>`;
    } else {
      const ok = G.canColonize(s, 0, pl);
      html += `<div><span>${I('food')}${T('food')}</span><b>${fmt(t.food * 100)}&nbsp;%</b></div><div><span>${I('ore')}${T('ore')}</span><b>${fmt(t.ore * 100)}&nbsp;%</b></div>
        <div><span>${I('crystal')}${T('crystal')}</span><b>${fmt(t.crystal * 100)}&nbsp;%</b></div><div><span>${I('pop')}${T('popMaxS')}</span><b>${fmt(G.maxPop(s, pl), 1)}</b></div>`;
      html += `</div><p class="hint ${ok ? 'good' : ''}">${I(ok ? 'check' : 'lock')} ${ok ? T('colonizeHint') : T('notColonizable', { n: t.tech })}</p><div>`;
    }
    html += '</div>';
    const myFleets = s.fleets.filter(fl => fl.owner === 0 && fl.systemId === pl.systemId);
    const actions = [];
    for (const fl of myFleets) {
      if (fl.ships.colony && G.canColonize(s, 0, pl)) actions.push(`<button class="btn primary" data-action="colonize" data-fleet="${fl.id}" data-id="${pl.id}">${I('planets')} ${T('colonize')}</button>`);
      if (G.invasionPossible(s, fl, pl)) { const iv = invadeInfo(s, fl, pl); actions.push(`<button class="btn danger" data-action="invade" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(T('invadeTip'))}>${I('troops')} ${pl.ground ? T('invadeMore', { n: fmt(iv.n, 1) }) : iv.label}</button>`); }
      if (G.bombardPossible(s, fl, pl)) actions.push(`<button class="btn" data-action="bombard" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(T('tipBombard'))}>${I('weapons')} ${T('bombard')}</button>`);
      if (G.plaguePossible(s, fl, pl)) actions.push(`<button class="btn danger" data-action="plague" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(T('tipPlagueAct'))}>${I('event')} ${T('plagueAct')}</button>`);
    }
    if (pl.owner != null && pl.owner !== 0 && G.hostile(s, 0, pl.owner) && !actions.length) {
      const need = G.invasionNeeds(s, 0, pl);
      const list = need.map(([k, n]) => T('invNeed_' + k, { n: fmt(n) })).join(', ');
      html += `<p class="hint">${I('info')} ${need.length ? T('invadeNeed', { list }) : T('invadeHint')}${G.besieged(s, pl) ? ' ' + T('invSiege') : ''}</p>`;
    }
    return html + (actions.length ? `<div class="actions">${actions.join('')}</div>` : '');
  }

  // ---------- Flotte ----------
  // Auswahl, welche Schiffe losfliegen: standardmäßig alle. Teilen nur, wenn der Spieler es ausdrücklich öffnet.
  function fleetPick(fl) {
    const p = UI.pick && UI.pick.id === fl.id ? UI.pick.ships : {};
    const o = {};
    for (const c in fl.ships) o[c] = p[c] == null ? fl.ships[c] : Math.max(0, Math.min(fl.ships[c], p[c]));
    return o;
  }
  function pickLabels(fl) {
    const pick = fleetPick(fl), total = G.fleetShipCount(fl), n = Object.values(pick).reduce((a, b) => a + b, 0);
    return { n, total, rest: total - n };
  }
  function fleetPanel(s, fl) {
    const own = fl.owner === 0;
    const canSplit = own && fl.systemId != null && G.fleetShipCount(fl) > 1;
    const splitOpen = canSplit && UI.pick && UI.pick.id === fl.id && UI.pick.open;
    const pick = fleetPick(fl), L = pickLabels(fl);
    const where = fl.dest != null ? T('inTransit', { name: esc(s.systems[fl.dest].name) }) : T('inSystem', { name: esc(s.systems[fl.systemId].name) });
    const eta = fl.dest != null ? G.etaTurns(s, fl, s.systems[fl.dest]) : null;
    const rows = D.SHIP_ORDER.filter(c => fl.ships[c]).map(c => `<li class="row ${splitOpen && !pick[c] ? 'stays' : ''}">
      <canvas class="ship-ico big clickable" width="64" height="40" data-ship="${c}" data-color="${s.factions[fl.owner].color}" data-action="detail-ship" data-c="${c}" data-color3d="${s.factions[fl.owner].color}" ${tip(T('tipDetails3d'))}></canvas>
      <div class="grow"><b>${T('s_' + c)}</b><div class="sub">${T('sd_' + c)}</div></div>
      ${splitOpen ? `<div class="stepper" ${tip(T('tipStepper'))}><button class="btn small icon" data-action="pick-step" data-cls="${c}" data-d="-1" ${pick[c] ? '' : 'disabled'}>${I('minus')}</button><b>${pick[c]}<small>/${fl.ships[c]}</small></b><button class="btn small icon" data-action="pick-step" data-cls="${c}" data-d="1" ${pick[c] < fl.ships[c] ? '' : 'disabled'}>${I('plus')}</button></div>` : `<b class="cnt">${fl.ships[c]}×</b>`}</li>`).join('');
    const others = own && fl.systemId != null ? s.fleets.filter(f => f.owner === 0 && f.systemId === fl.systemId && f !== fl && f.dest == null) : [];
    const back = fl.systemId != null && G.isExplored(s, 0, fl.systemId) ? { action: 'select-system', id: fl.systemId, label: s.systems[fl.systemId].name } : { action: 'overview', label: T('tabOverview') };
    const sent = own && fl.dest != null && !splitOpen;
    const sendLbl = !canSplit ? T('sendFleet') : L.n === L.total ? T('sendAllShips', { n: L.total }) : L.n ? T('sendSomeShips', { n: L.n, total: L.total }) : T('setDestNone');
    return `<div class="panel">${sideNav(back, own ? fl.name : T('foreignFleet'))}
      <div class="fleet-hero"><canvas class="ship-ico hero" width="120" height="70" data-ship="${mainClass(fl)}" data-color="${s.factions[fl.owner].color}"></canvas>
        <div class="grow">${own ? `<input class="title-input" value="${esc(fl.name)}" data-action="rename-fleet" data-id="${fl.id}" ${tip(T('rename'))}>` : `<h2>${T('foreignFleet')}</h2><div>${factionChip(s, fl.owner)}</div>`}
        <div class="sub">${where}${eta ? ` · ${T('eta')} ${eta === 1 ? T('turnsOne') : T('turns', { n: eta })}` : ''}</div></div></div>
      <div class="kv"><div ${tip(T('tipPower'))}><span>${I('sword')}${T('power')}</span><b>${fmt(G.fleetPower(s, fl))}</b></div>
        <div ${tip(T('tipSpeed'))}><span>${I('drive')}${T('speed')}</span><b>${fmt(G.fleetSpeed(s, fl))} ${T('ly')}</b></div>
        ${own ? `<div ${tip(T('tipRange'))}><span>${I('sensors')}${T('range')}</span><b>${fmt(G.fleetRange(s, 0))} ${T('ly')}</b></div>` : ''}
        ${G.fleetArmed(fl) ? vetRow(fl) : ''}
        ${own ? wearRow(s, fl) : ''}
        ${G.fleetTroops(fl) ? `<div><span>${I('troops')}${T('troops')}</span><b>${G.fleetTroops(fl)}</b></div>` : ''}
        ${own && G.cargoCap(fl) ? `<div ${tip(T('tipCargo'))}><span>${I('missile')}${T('cargoMissiles')}</span><b>${fl.cargo || 0} / ${G.cargoCap(fl)}</b></div>` : ''}</div>
      ${own && fl.ships.colony && fl.colonyTarget != null && G.isExplored(s,0,s.planets[fl.colonyTarget].systemId) &&
        G.planetVisible(s,0,s.planets[fl.colonyTarget]) ? `<p class="hint">${T('xpPlan',{planet:esc(s.planets[fl.colonyTarget].name)})}</p>` : ''}
      ${own ? `<div class="order-card ${splitOpen ? 'splitting' : sent ? 'sent' : ''}">
        ${sent ? `<div class="sent-status ${UI.justSent === fl.id ? 'fresh' : ''}"><span class="sent-check">${I('check')}</span><div class="grow"><b>${T('orderTaken')}</b><div>${T('inTransit', { name: esc(s.systems[fl.dest].name) })}</div><div class="sub">${T('eta')} ${eta === 1 ? T('turnsOne') : T('turns', { n: eta })} · ${T('sentHint')}</div></div></div>
        <div class="order-row"><button class="btn" data-action="dest-mode" data-id="${fl.id}" ${tip(T('tipChangeDest'))}>${I('send')} ${T('changeDest')}</button>` : `<button class="btn primary big-send" data-action="dest-mode" data-id="${fl.id}" ${tip(T('tipSend'))} ${L.n ? '' : 'disabled'}>${I('send')} <span>${sendLbl}</span></button>
        <p class="sub order-hint">${splitOpen ? T('splitSummary', { n: L.n, rest: L.rest }) : T('sendHint')}</p>
        <div class="order-row">`}
          ${fl.dest != null ? `<button class="btn" data-action="stop-fleet" data-id="${fl.id}" ${tip(T('tipStop'))}>${I('stop')} ${T('stopFleet')}</button>` : ''}
          ${canSplit && !splitOpen ? `<button class="btn" data-action="split-open" data-id="${fl.id}" ${tip(T('tipSplitOpen'))}>${I('split')} ${T('splitOpen')}</button>` : ''}
          ${splitOpen ? `<button class="btn" data-action="split" data-id="${fl.id}" ${L.n && L.rest ? '' : 'disabled'} ${tip(T('tipSplitSel'))}>${I('split')} ${T('splitOff')}</button><button class="btn" data-action="split-cancel" ${tip(T('tipSplitCancel'))}>${I('close')} ${T('cancel')}</button>` : ''}
        </div>
        ${splitOpen ? '' : `<button class="btn small rt-open" data-action="route" data-id="${fl.id}" ${tip(T('rtTip'))}>${I('next')} ${T('rtTitle')}${fl.waypoints?.length ? ' · ' + fl.waypoints.length : ''}</button>`}
        </div>` : ''}
      <div class="section">${I('fleet')}<h3>${T('ships')}</h3>${splitOpen ? `<span class="split-quick"><button class="btn small" data-action="split-fill" data-v="all">${T('selectAll')}</button><button class="btn small" data-action="split-fill" data-v="none">${T('selectNone')}</button></span>` : ''}</div><ul class="list fleet-ships">${rows}</ul>
      ${others.length ? `<div class="merge-box">${I('fleet')}<span class="grow">${others.length === 1 ? T('othersHereOne') : T('othersHere', { n: others.length })}</span><button class="btn small" data-action="merge" data-sys="${fl.systemId}" ${tip(mergeTip(s, fl.systemId))}>${I('merge')} ${T('merge')}</button></div>` : ''}
      ${own ? `${fl.systemId != null ? planetActionsForFleet(s, fl) : ''}
      <div class="section">${I('weapons')}<h3>${T('stanceTitle')}</h3></div>
      <div class="stance-box"><div class="seg">${['attack', 'outpost', 'evade'].map(st => `<button class="seg-btn ${(fl.stance || 'attack') === st ? 'on' : ''}" data-action="stance-set" data-id="${fl.id}" data-v="${st}" ${tip(T('stanceExpl_' + st))}>${I(STANCE_ICON[st])} ${T('stance2_' + st)}</button>`).join('')}</div>
        <p class="sub">${T('stanceExpl_' + (fl.stance || 'attack'))}</p></div>` : ''}
    </div>`;
  }
  // Hinweis zum Zusammenlegen: Vorschau der Erfahrung danach
  function mergeTip(s, sysId) {
    const list = s.fleets.filter(f => f.owner === 0 && f.systemId === sysId && f.dest == null);
    let t = T('tipMerge');
    if (list.length < 2 || !list.some(f => f.xp)) return t;
    let xs = 0, n = 0;
    for (const f of list) { const k = G.fleetShipCount(f); xs += (f.xp || 0) * k; n += k; }
    const xp = xs / Math.max(1, n), st = G.fleetStars({ xp });
    t += ' ' + T('mergeXp', { stars: '★'.repeat(st) + '☆'.repeat(3 - st), rank: T('vet_' + st), xp: fmt(xp, 1) });
    const loser = list.find(f => G.fleetStars(f) > st);
    if (loser) t += ' ' + T('mergeXpLoss', { name: loser.name });
    return t;
  }
  const STANCE_ICON = { attack: 'planets', outpost: 'sensors', evade: 'shield' };
  // Erfahrungssterne als Text (★★☆)
  function vetBonusText(n) { return n ? T('vetBonus', { rank: T('vet_' + n), hit: 3 * n, dmg: 5 * n }) : T('vetNone'); }
  function starsHtml(n) { return `<em class="vet-stars" ${tip(vetBonusText(n))}>${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</em>`; }
  function vetRow(fl) {
    const n = G.fleetStars(fl), next = G.nextStarXp(fl);
    return `<div class="kv-wide" ${tip(vetBonusText(n) + '. ' + T('tipVet'))}><span>${I('rank')}${T('vetTitle')}</span><b>${starsHtml(n)} ${T('vet_' + n)}${next ? ` <small class="sub">${fmt(fl.xp || 0, 1)}/${next}</small>` : ''}</b></div>`;
  }
  function wearRow(s, fl) {
    const w = G.fleetWear(fl), m = G.maintenanceAt(s, fl), risk = G.failRisk(w);
    const cls = w >= 70 ? 'neg' : w >= 40 ? 'warn' : 'pos';
    const hint = m === 2 ? T('wearYard') : m === 1 ? T('wearRest') : T('wearAway');
    return `<div class="kv-wide" ${tip(T('tipWear'))}><span>${I('repair')}${T('wear')}</span><b class="${cls}"><em class="wear-bar"><i style="width:${w}%"></i></em> ${w} %${risk > 0 ? ` · ${T('wearRisk', { n: fmt(risk * 100, 1) })}` : ''}</b><small class="sub">${hint}</small></div>`;
  }

  function planetActionsForFleet(s, fl) {
    const sys = s.systems[fl.systemId];
    const rows = [], acts = [];
    // Jede Planetenzeile trägt ihre eigenen Knöpfe, damit man nicht beim falschen Planeten landet
    for (const pl of G.visiblePlanets(s, 0, sys)) {
      const a = [];
      if (fl.ships.colony && G.canColonize(s, 0, pl)) a.push(`<button class="btn primary small" data-action="colonize" data-fleet="${fl.id}" data-id="${pl.id}">${I('planets')} ${T('colonize')}</button>`);
      if (G.invasionPossible(s, fl, pl)) { const iv = invadeInfo(s, fl, pl); a.push(`<button class="btn danger small" data-action="invade" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(iv.tip)}>${I('troops')} ${T('invadeShort')} ${iv.c}\u00a0%</button>`); }
      if (G.bombardPossible(s, fl, pl)) a.push(`<button class="btn small" data-action="bombard" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(T('tipBombard'))}>${I('weapons')} ${T('bombard')}</button>`);
      if (G.plaguePossible(s, fl, pl)) a.push(`<button class="btn danger small" data-action="plague" data-fleet="${fl.id}" data-id="${pl.id}" ${tip(T('tipPlagueAct'))}>${I('event')} ${T('plagueAct')}</button>`);
      // Raketen verladen
      if (pl.owner === 0 && G.cargoCap(fl) > 0) {
        if ((pl.missiles || 0) > 0 && (fl.cargo || 0) < G.cargoCap(fl)) a.push(`<button class="btn small" data-action="load-missiles" data-fleet="${fl.id}" data-id="${pl.id}">${I('missile')} ${T('loadMissiles')}</button>`);
        if (fl.cargo > 0 && (pl.missiles || 0) < G.maxMissiles(s, pl)) a.push(`<button class="btn small" data-action="unload-missiles" data-fleet="${fl.id}" data-id="${pl.id}">${I('missile')} ${T('unloadMissiles')}</button>`);
      }
      if (!a.length) continue;
      const st = pl.owner === 0 ? T('discYours') : pl.owner != null ? esc(s.factions[pl.owner].name) : T('free');
      rows.push(`<li class="fl-pl"><canvas class="portrait" width="30" height="30" data-planet="${pl.id}"></canvas><div class="grow"><b>${esc(pl.name)}</b><div class="sub">${T('planetType_' + pl.type)} · ${T('discSize', { n: pl.size })} · <span ${pl.owner != null ? `style="color:${s.factions[pl.owner].color}"` : ''}>${st}</span></div></div><div class="pl-acts">${a.join('')}</div></li>`);
    }
    if (G.anchorPossible(s, fl)) acts.push(`<button class="btn primary" data-action="anchor" data-fleet="${fl.id}" ${tip(T('tipAnchor'))}>${I('planetary')} ${T('anchorAct')}</button>`);
    return (rows.length ? `<div class="section">${I('planets')}<h3>${T('planetsHere')}</h3></div><ul class="list fleet-planets">${rows.join('')}</ul>` : '')
      + (acts.length ? `<div class="actions col">${acts.join('')}</div>` : '');
  }

  // ---------- Dialoge ----------
  // Ein Detailfenster über der Karte darf die pausierte Botschaft nicht bestätigen.
  // Die ursprünglichen Elemente behalten Klickziele, Videostufe und Entscheidungen.
  let savedMessage = null;
  function resetMapVisit() {
    // Ein versteckter Bericht gehört nur zur gerade gespielten Partie.
    if (!savedMessage && !$('#modal-root.peek')) return;
    savedMessage=null;
    UI.modalCleanup=UI.vmNext=UI.vmReplace=null;
    clearModal(true);
  }
  function pendingMessage() {
    return !!(savedMessage || $('#modal-root.peek .peek-message'));
  }
  function saveMessage() {
    const root=$('#modal-root');
    if (savedMessage || !root.matches('.peek') || !root.querySelector('.peek-message')) return;
    savedMessage={state:UI.state,nodes:[...root.childNodes],stack:UI.modalStack.splice(0),
      cleanup:UI.modalCleanup,next:UI.vmNext,replace:UI.vmReplace};
    UI.modalCleanup=UI.vmNext=UI.vmReplace=null;
    root.replaceChildren();
    root.classList.remove('open','peek');
  }
  function restoreMessage(root) {
    const m=savedMessage;
    if (!m || root.classList.contains('open')) return;
    savedMessage=null;
    if (!UI.state || m.state!==UI.state || UI.state.over) return;
    UI.modalStack.splice(0,UI.modalStack.length,...m.stack);
    UI.modalCleanup=m.cleanup; UI.vmNext=m.next; UI.vmReplace=m.replace;
    root.replaceChildren(...m.nodes);
    root.classList.add('open','peek');
    updateTurnButton(); placeDock();
  }
  function returnToMessage() {
    if (!pendingMessage()) return false;
    if (savedMessage && !$('#modal-root.peek .peek-message')) closeModal();
    if ($('#modal-root.peek')) unpeekModal();
    return true;
  }
  function openModal(html, cls) {
    saveMessage();
    clearModal(true);
    UI.modalCount = (UI.modalCount || 0) + 1;
    const root = $('#modal-root');
    root.classList.remove('peek');
    root.innerHTML = `<div class="modal-backdrop" data-action="close-modal"></div><div class="modal ${cls || ''}">${html}</div>`;
    root.classList.add('open');
    // Kämpfe, Szenen und Botschaften: Hintergrundmusik deutlich leiser, normale Fenster lassen sie in Ruhe
    const c = cls || '';
    ST.Audio.dimMusic && ST.Audio.dimMusic(/battle/.test(c) ? 0 : /event|moment|celebrate|report-modal|finale|news|banner/.test(c) ? 0.3 : 1);
    if (UI.mapTip) UI.mapTip(null);
    collectCanvases();
    ST.Main && ST.Main.paintShipIcons(root);
    ST.Tutorial && ST.Tutorial.update();
    return root.querySelector('.modal');
  }
  // Hinsehen ohne zu schließen: Fenster wird ausgeblendet, ein Knopf holt es zurück
  function peekModal() {
    const root = $('#modal-root');
    if (!root.classList.contains('open')) return;
    if (root.classList.contains('peek') || root.querySelector('.modal.locked')) return;
    const message = !!(UI.modalCleanup || root.querySelector('.vm-modal,.vb-modal,.msgs,.moment-modal'));
    root.classList.add('peek');
    root.insertAdjacentHTML('beforeend', `<button class="btn primary peek-back ${message ? 'peek-message' : ''}" data-action="peek-back">${I('back')} ${T(message ? 'peekMessage' : 'peekBack')}</button>`);
    updateTurnButton(); placeDock();
  }
  function unpeekModal() {
    const root = $('#modal-root');
    root.classList.remove('peek');
    root.querySelector('.peek-back')?.remove();
    updateTurnButton(); placeDock();
  }
  function closeModal() { clearModal(false); }
  function clearModal(replacing) {
    const root = $('#modal-root');
    if (!UI.inStack && UI.modalStack) UI.modalStack.length = 0;
    const peek = root.classList.contains('peek');
    root.classList.remove('open', 'peek'); root.innerHTML = '';
    if (peek) updateTurnButton();
    ST.Audio.dimMusic && ST.Audio.dimMusic(1);
    const c = UI.modalCleanup; UI.modalCleanup = null; c && c();
    if (!replacing) restoreMessage(root);
    if (UI.state) collectCanvases();
    // Wartende Meldungen: Hat die Aktion ein eigenes Fenster geöffnet, geht es weiter, sobald es zu ist
    if (UI.seqWait.length && UI.seqAuto) setTimeout(() => { if (!$('#modal-root').classList.contains('open') && UI.seqAuto) seqRelease(); }, 0);
  }

  // ---------- Meldungsfolge nach dem Rundenende ----------
  // Ein Knopf in einem Meldungsfenster, der etwas anderes öffnet oder zeigt („Forschung“, „Auf Karte zeigen“),
  // wirkt sofort. Die übrigen Meldungen warten so lange: Hat die Aktion ein Fenster geöffnet, kommen sie, wenn es
  // geschlossen ist; sonst über den Knopf „Weitere Meldungen“ (oder beim Beenden der Runde).
  UI.seqHold = false; UI.seqAuto = false; UI.seqWait = []; UI.acting = false;
  function seqPromise(exec) {
    if (!UI.seqHold || UI.acting) return new Promise(exec);
    UI.seqAuto = $('#modal-root').classList.contains('open');
    return new Promise(go => { UI.seqWait.push(go); seqPill(); }).then(() => new Promise(exec));
  }
  const seqGate = () => seqPromise(res => res());
  function seqPill() {
    updateTurnButton();
    let p = $('#seq-pill');
    if (!UI.seqWait.length) { p && p.remove(); return; }
    if (!p) { document.body.insertAdjacentHTML('beforeend', `<button id="seq-pill" class="btn primary seq-pill" data-action="seq-continue">${I('mail')} ${T('seqMore')} ${I('next')}</button>`); }
  }
  function seqRelease() {
    if (!UI.seqWait.length) return false;
    UI.seqHold = false; UI.seqAuto = false;
    const w = UI.seqWait.splice(0); seqPill();
    w.forEach(go => go());
    return true;
  }
  // Knöpfe, die ein Meldungsfenster nur weiterschalten oder beantworten (danach geht die Folge normal weiter)
  const SEQ_CONTINUE = new Set(['close-modal', 'vm-next', 'trl-next', 'trl-skip', 'ns-next', 'ns-skip', 'news-close', 'news-auto', 'news-mode',
    'event-choose', 'event-skip', 'answer', 'chamber-pick', 'interlude', 'act-trailer', 'unlock-info', 'unlock-info-close', 'peek-back', 'arrivals-pref',
    'always-auto', 'news-pick', 'mail-banner-open', 'urgent-read', 'urgent-go', 'task-pay', 'window-show', 'pick-step', 'seq-continue']);
  // Um jeden Klick: Wird dabei ein wartendes Meldungsfenster durch eine andere Aktion geschlossen, hält die Folge an
  function seqClick(el, fn) {
    UI.seqHold = false;
    const root = $('#modal-root'), modal = root.querySelector('.modal');
    const watch = !!(modal && UI.modalCleanup && modal.contains(el) && !SEQ_CONTINUE.has(el.dataset.action));
    UI.acting = true;
    try { fn(); } finally { UI.acting = false; }
    if (watch && !modal.isConnected) UI.seqHold = true;
  }
  const modalHead = (title, icon) => `<div class="modal-head"><h2>${icon ? I(icon) : ''}${title}</h2><button class="icon-btn" data-action="close-modal">✕</button></div>`;

  // ---------- Forschungsbaum ----------
  const BRANCH_COL = { drive: '#9fd0ff', weapons: '#ff9a7a', defense: '#7ef0a4', planetary: '#8ed36a', sensors: '#5fd3d3', construct: '#f0c060', bio: '#e88fc8', psi: '#b99bff' };
  const PROJECT_ICON = PROJ_ICON;
  // Zweig einer Erfindung: die höchste Voraussetzung
  const techBranch = id => Object.entries(D.TECHS[id].req).sort((a, b) => b[1] - a[1])[0][0];
  // Was eine Stufe freischaltet: Gebäude, Schiffe, Planetentypen (mit Zusatzbedingungen)
  function unlocksAt(b, lv) {
    const list = [];
    for (const [id, def] of Object.entries(D.BUILDINGS)) if (def.req && def.req[b] === lv) list.push({ kind: 'building', id, also: Object.entries(def.req).filter(([k]) => k !== b) });
    for (const [id, def] of Object.entries(D.SHIPS)) if (def.req && def.req[b] === lv) list.push({ kind: 'ship', id, also: Object.entries(def.req).filter(([k]) => k !== b) });
    for (const [id, def] of Object.entries(D.PROJECTS)) if (def.req && def.req[b] === lv) list.push({ kind: 'project', id, also: Object.entries(def.req).filter(([k]) => k !== b) });
    for (const [id, def] of Object.entries(D.TECHS)) if (def.req[b] === lv) list.push({ kind: 'tech', id, also: Object.entries(def.req).filter(([k]) => k !== b) });
    if (b === 'planetary') for (const [id, t] of Object.entries(D.PLANET_TYPES)) if (t.tech === lv) list.push({ kind: 'planet', id, also: [] });
    return list;
  }
  const unlockName = u => u.kind === 'building' ? T('b_' + u.id) : u.kind === 'ship' ? T('s_' + u.id) : u.kind === 'project' ? T('pj_' + u.id) : u.kind === 'tech' ? T('tc_' + u.id) : T('unlockColonize', { type: T('planetTypePl_' + u.id) });
  const unlockWhy = u => u.kind === 'building' ? T('bw_' + u.id) : u.kind === 'ship' ? T('sw_' + u.id) : u.kind === 'project' ? T('pjw_' + u.id) : u.kind === 'tech' ? T('tcw_' + u.id) : T('unlockColonizeWhy', { type: T('planetTypePl_' + u.id) }) + ' ' + T('typeDesc_' + u.id);
  const unlockKind = u => T(u.kind === 'building' ? 'kindBuildingNew' : u.kind === 'ship' ? 'kindShipNew' : u.kind === 'project' ? 'kindProjectNew' : u.kind === 'tech' ? 'kindTechNew' : 'kindPlanetNew');
  // Stand der Erfindung: entdeckt, Entdeckung läuft (Chance je Runde) oder Stufen fehlen
  function inventionState(f, u, noStar) {
    if (u.kind === 'planet') return null;
    const inf = G.inventionInfo(f, u.kind, u.id), star = noStar ? (inf.focus ? `<span class="inv-star on">${I('focus')}</span>` : '') : focusBtn(inf);
    if (inf.state === 'done') return { cls: 'pos', txt: `${I('check')} ${T('invDone')}` };
    if (inf.state === 'lab') return { cls: 'warn', txt: `${labLine(inf)} ${star}` };
    if (inf.state === 'queue') return { cls: 'sub', txt: `${labLine(inf)} ${star}` };
    return { cls: 'sub', txt: `${I('lock')} ${T('invLocked')} ${star}` };
  }
  // Laborzeile: Kolben, Fortschrittsbalken, Prozent und verbleibende Runden (data-inv hält sie aktuell)
  function labLine(inf) {
    return `<span class="lab-line" data-inv="${inf.key}">${I('flask')}<span class="bar lab"><i style="width:${Math.round(inf.prog * 100)}%"></i></span><span class="lab-eta">${labEta(inf)}</span></span>`;
  }
  const labEta = inf => inf.state === 'lab' ? (inf.eta <= 1 ? T('invEtaNext') : T('invEta', { n: inf.eta })) : inf.state === 'queue' ? T('invWaiting', { n: inf.place || 1 }) : inf.state === 'done' ? T('invDone') : T('invLocked');
  // Wettlauf und Patent: farbige Punkte bekannter Völker, die auch daran forschen; Patent frei oder vergeben
  function raceBits(s, f, key) {
    const holder = G.patentHolder(s, key), riv = G.rivalsOn(s, f.id, key);
    const dots = riv.slice(0, 3).map(r => { const o = s.factions[r.id]; return `<span class="race-dot ${r.done ? 'done' : ''}" style="--fc:${o.color}" ${tip(r.done ? T('raceDone', { name: esc(o.name) }) : T('raceOn', { name: esc(o.name), p: Math.round(r.prog * 100) }))}><i style="height:${Math.round(r.prog * 100)}%"></i></span>`; }).join('');
    const pat = holder == null ? `<span class="pat-tag free" ${tip(T('patentFreeTip', { n: Math.round(G.PATENT_CUT * 100) }))}>${I('patent')}</span>`
      : holder === f.id ? `<span class="pat-tag mine" ${tip(T('patentMineTip'))}>${I('patent')}</span>`
      : `<span class="pat-tag taken" style="--fc:${s.factions[holder].color}" ${tip(T('patentTakenTip', { name: esc(f.contacts.includes(holder) ? s.factions[holder].name : T('chrUnknown')) }))}>${I('patent')}</span>`;
    return `<span class="race">${dots}${pat}</span>`;
  }
  // Preis des Schwerpunkts in Forschungspunkten je Runde (für Tipps und Meldungen)
  function focusCostArgs() {
    const s = UI.state, t = s ? G.factionTotals(s, 0) : { researchGross: 0 };
    return { pct: Math.round(G.LAB_FOCUS_COST * 100), n: fmt((t.researchGross || 0) * G.LAB_FOCUS_COST, 1) };
  }
  UI.focusCostArgs = focusCostArgs;
  // Stern: Schwerpunkt der Forscher (vorgemerkt, falls die Stufen noch fehlen)
  function focusBtn(inf) {
    if (inf.state === 'locked') return `<button class="pre-mark ${inf.focus ? 'on' : ''}" data-action="inv-focus" data-key="${inf.key}" ${tip(inf.focus ? T('invFocusOff', focusCostArgs()) : T('invFocusPre', focusCostArgs()))}>${I('focus')}<span>${T(inf.focus ? 'preMarked' : 'preMark')}</span></button>`;
    return `<button class="inv-star ${inf.focus ? 'on' : ''}" data-action="inv-focus" data-key="${inf.key}" ${tip(inf.focus ? T('invFocusOff', focusCostArgs()) : T('invFocusTip', focusCostArgs()))}>${I('focus')}</button>`;
  }
  // Vormerken direkt in Bau- und Schiffslisten: gesperrt, weil Forschung fehlt -> Stern-Knopf daneben
  function preMarkBtn(f, kind, id) {
    const key = G.invKey(kind, id), on = f.invFocus === key;
    return `<button class="pre-mark ${on ? 'on' : ''}" data-action="inv-focus" data-key="${key}" ${tip(on ? T('invFocusOff', focusCostArgs()) : T('invFocusPre', focusCostArgs()))}>${I('focus')}<span>${T(on ? 'preMarked' : 'preMark')}</span></button>`;
  }
  const preMarkable = (f, kind, id, def) => def && def.req && !G.reqMet(f, def.req) && !G.invented(f, kind, id);
  const lockWithMark = (f, kind, id, def, lockHtml) => preMarkable(f, kind, id, def) ? `<span class="lock-mark">${lockHtml}${preMarkBtn(f, kind, id)}</span>` : lockHtml;
  // Stern-Knöpfe nach dem Umschalten überall im offenen Fenster angleichen (ohne alles neu zu zeichnen)
  UI.syncPreMarks = () => {
    const f = UI.state && UI.state.factions[0]; if (!f) return;
    document.querySelectorAll('.pre-mark[data-key]').forEach(b => { const on = f.invFocus === b.dataset.key; b.classList.toggle('on', on); const sp = b.querySelector('span'); if (sp) sp.textContent = T(on ? 'preMarked' : 'preMark'); });
  };
  // Abzeichen in Bau- und Schiffslisten: im Labor, noch N Runden
  function labBadge(f, kind, id) {
    const inf = G.inventionInfo(f, kind, id);
    return `<span class="badge-lock lab-badge" ${tip(T('invLabTip', { p: Math.round(inf.prog * 100), eta: labEta(inf) }))}>${I('flask')} ${labEta(inf)}</span>`;
  }
  // Zweig und Stufe, unter der eine Erfindung im Forschungsbaum steht
  function invHome(req) { if (!req) return { b: 'construct', n: 1 }; const [b, n] = Object.entries(req).sort((a, c) => c[1] - a[1])[0]; return { b, n }; }
  // Leiste „Im Labor“: alle laufenden Erfindungen mit Balken, Runden und Schwerpunkt-Stern
  function labPanel(s, f, compact) {
    const all = G.labList(f, true, s), lab = all.filter(x => x.state === 'lab'), waitL = all.filter(x => x.state === 'queue');
    const slots = G.labSlots(s, f), parts = G.labSlotParts(s, f);
    let pre = null;
    if (f.invFocus && !lab.some(x => x.key === f.invFocus)) { const [kind, id] = f.invFocus.split(':'); const inf = G.inventionInfo(f, kind, id); if (inf.state === 'locked') pre = Object.assign({ kind, id, req: G.invDef(kind, id).req }, inf); }
    const row = x => { const h = invHome(x.req), u = { kind: x.kind, id: x.id };
      return `<div class="lab-row ${x.focus ? 'focus' : ''} ${x.state}" style="--bc:${BRANCH_COL[h.b]}">
        <button class="lab-name" data-action="unlock-info" data-view="tree" data-b="${h.b}" data-n="${h.n}" data-kind="${x.kind}" data-uid="${x.id}" ${tip(T('tipUnlockInfo'))}>${unlockIcon(u)}<span><b>${unlockName(u)}</b><small class="sub">${T('kind' + x.kind.charAt(0).toUpperCase() + x.kind.slice(1))} · ${T('t_' + h.b)} ${h.n}</small></span></button>
        ${x.state === 'lab' || x.state === 'queue' ? labLine(x) : `<span class="lab-line sub">${I('lock')} ${T('invPreMarked')}</span>`}${x.state !== 'locked' ? raceBits(s, f, x.key) : ''}${x.state === 'queue' ? `<button class="inv-star inv-up" data-action="inv-front" data-key="${x.key}" ${tip(T('invFrontTip'))}>${I('up')}</button>` : ''}${focusBtn(x)}</div>`; };
    const body = lab.length || pre || waitL.length ? lab.map(row).join('') + (pre ? row(pre) : '') + waitL.map(row).join('') : `<div class="sub lab-empty">${T('labEmpty')}</div>`;
    const slotTip = T('labSlotsTip', { base: parts.base, labs: parts.labs, lv: parts.labLv, per: G.LAB_PER_SLOT, rank: parts.rank, rk: G.RANK_SLOT, bonus: parts.bonus }) + `<br><span class="sub">${T('lsClick')}</span>`;
    const pips = Array.from({ length: slots }, (_, i) => `<i class="${i < lab.length ? 'on' : ''}"></i>`).join('');
    return `<div class="lab-panel ${compact ? 'compact' : ''}"><div class="lab-head">${I('flask')}<b>${T('labTitle')}</b><button class="lab-slots ${UI.labSlotInfo ? 'on' : ''}" data-action="lab-slots-info" ${tip(slotTip)}>${pips}<small>${T('labSlotsN', { n: lab.length, m: slots })}</small>${I('help')}</button>${waitL.length ? `<span class="count wait" ${tip(T('labWaitingTip'))}>${T('labWaitingN', { n: waitL.length })}</span>` : ''}<span class="sub grow">${T('labHint', focusCostArgs())}</span>${(() => { const t = G.factionTotals(s, 0); return t.labCost ? `<span class="lab-cost" ${tip(T('labCostTip', { n: fmt(t.labCost, 1), pct: Math.round(G.LAB_FOCUS_COST * 100) }))}>${I('research')}−${fmt(t.labCost, 1)}</span>` : ''; })()}${(() => { const n = G.patentKeys(s, 0).length, m = G.patentMedal(n); return `<button class="lab-pats t${m}" data-action="empire-tab" data-tab="patents" ${tip(T('pmLabTip', { n }) + (m ? ' · ' + T('pm_' + m) : ''))}>${I('patent')}<b>${n}</b></button>`; })()}<button class="btn small icon lab-help" ${tip(T('invExplain'))}>${I('help')}</button></div>${UI.labSlotInfo ? labSlotInfo(s, f, parts, slots) : ''}<div class="lab-rows">${body}</div></div>`;
  }
  // Aufklappbare Erklärung der Laborplätze: woher sie kommen, was schon erreicht ist, was als Nächstes fehlt
  function labSlotInfo(s, f, parts, slots) {
    const per = G.LAB_PER_SLOT, lv = parts.labLv, rk = f.rank || 0;
    const ok = `<span class="ls-ok">${I('check')}</span>`, todo = `<span class="ls-todo">${I('up')}</span>`;
    const labNote = parts.labs >= 2 ? T('lsLabsMax') : T('lsLabsNext', { lv, need: (parts.labs + 1) * per, rest: (parts.labs + 1) * per - lv });
    const rankNote = parts.rank ? T('lsRankDone', { r: T('rank_' + rk) }) : T('lsRankNext', { need: T('rank_' + G.RANK_SLOT), r: T('rank_' + rk) });
    const row = (ic, name, val, note, done) => `<div class="ls-row">${I(ic)}<b>${name}</b><span class="ls-val">${val}</span>${done ? ok : todo}<span class="sub">${note}</span></div>`;
    return `<div class="lab-sinfo"><div class="ls-head">${T('lsHead', { m: slots })}</div>
      ${row('flask', T('lsBase'), '+' + parts.base, T('lsBaseNote'), true)}
      ${row('lab', T('lsLabs'), `+${parts.labs}/2`, labNote, parts.labs >= 2)}
      ${row('rank', T('lsRank'), `+${parts.rank}/1`, rankNote, parts.rank > 0)}
      ${row('ruin', T('lsFinds'), '+' + parts.bonus, T('lsFindsNote'), parts.bonus > 0)}
      <div class="sub ls-foot">${T('lsFoot')}</div></div>`;
  }
  // Nach einem Klick auf einen Stern: Sterne, Balken und Runden überall aktualisieren
  function updateLabBits() {
    const f = UI.state.factions[0];
    document.querySelectorAll('[data-action="inv-focus"]').forEach(b => { const on = f.invFocus === b.dataset.key; b.classList.toggle('on', on); b.closest('.lab-row') && b.closest('.lab-row').classList.toggle('focus', on); });
    document.querySelectorAll('.lab-panel').forEach(el => { el.outerHTML = labPanel(UI.state, f, el.classList.contains('compact')); });
    document.querySelectorAll('[data-inv]').forEach(el => { const [kind, id] = el.dataset.inv.split(':'); const inf = G.inventionInfo(f, kind, id, UI.state); const i = el.querySelector('.bar i'); if (i) i.style.width = Math.round(inf.prog * 100) + '%'; const e = el.querySelector('.lab-eta'); if (e) e.textContent = labEta(inf); });
    renderTopbar();
  }
  function unlockIcon(u, big) {
    if (u.kind === 'project') return I(PROJECT_ICON[u.id] || 'planets');
    if (u.kind === 'tech') return `<span class="tech-ico tech-inv t-${techBranch(u.id)}">${I(techBranch(u.id))}</span>`;
    if (u.kind === 'ship') return `<canvas class="ship-ico" width="${big ? 56 : 30}" height="${big ? 34 : 18}" data-ship="${u.id}"></canvas>`;
    if (u.kind === 'planet') return `<span class="pl-dot pl-${u.id}"></span>`;
    return I(u.id);
  }
  // Wert eines Zweigs auf Stufe lv (für Verlauf und Tooltips)
  function branchValue(b, lv) {
    const p = v => fmt(v * 100) + ' %';
    switch (b) {
      case 'drive': return `${T('speed')} ${fmt(55 * (1 + 0.2 * lv))} · ${T('range')} ${fmt(230 * (1 + 0.25 * lv))}`;
      case 'weapons': return `${T('attack')} ${p(1 + 0.15 * lv)}`;
      case 'defense': return `${T('hull')} ${p(1 + 0.15 * lv)}`;
      case 'planetary': return `${T('yields')} ${p(1 + 0.1 * lv)}`;
      case 'sensors': return `${T('sensorRange')} ${fmt(140 * (1 + 0.2 * lv))} ${T('ly')} · ${T('computerLvl', { n: lv })}`;
      case 'construct': return `${T('industry')} ${p(1 + 0.06 * lv)}`;
      case 'bio': return `${T('food')} ${p(1 + 0.06 * lv)} · ${T('maxPopShort')} ${p(1 + 0.04 * lv)}`;
      case 'psi': return `${T('morale')} +${2 * lv} · ${T('troops')} ${p(1 + 0.05 * lv)}`;
    }
    return '';
  }
  const backToResearch = () => UI.backTo ? `<button class="btn small back-res" data-action="tech-node" data-b="${UI.backTo.b}" data-n="${UI.backTo.n}">${I('back')} ${T('backToResearch')}</button>` : '';
  const reqList = req => Object.entries(req || {}).map(([k, v]) => ({ k, v }));
  // Forschungsbaum: oben laufende Forschung und Detail der gewählten Stufe, darunter der Baum mit
  // Verbindungslinien zwischen Zweigen (eine Stufe, die eine andere voraussetzt, ist per Pfeil verbunden)
  function researchHead(intro) {
    return `<div class="modal-head"><h2>${I('research')} ${T('researchTitle')}</h2>
      <button class="btn small" data-action="${intro?'research-back':'close-modal'}">${T(intro?'tutToMap':'close')} ${I('close')}</button></div>`;
  }
  function openResearch(sel, selN, previewWork = false) {
    const s = UI.state, f = s.factions[0];
    const t = G.factionTotals(s, 0);
    ST.Tutorial && (ST.Tutorial.flags.research = true);
    const intro=ST.Tutorial?.researchIntro();
    if (intro && !ST.Tutorial.flags.fullResearch && f.research.current && !selN && !previewWork) {
      const current=f.research.current;
      const change=current!=='sensors' && G.canResearch(f,'sensors');
      openModal(`${modalHead(T('researchTitle'),'research')}
        ${researchStatus(s,f,t)}
        <p class="lead">${T('tutResearchNow',{branch:T('t_'+current)})}</p>
        ${change?`<p class="sub">${T('tutSensorOption')}</p>`:''}
        <div class="actions">
          <button class="btn primary" data-action="research-back">${I('back')} ${T('tutToMap')}</button>
          ${change?`<button class="btn" data-action="set-research" data-b="sensors">${T('tutSensorSwitch')}</button>`:''}
          <button class="link" data-action="research-full">${T('tutResearchFull')}</button>
        </div>`, 'research-modal intro-research');
      return;
    }
    const oldTree = document.querySelector('#modal-root .research-modal .tree-scroll');
    const keepScroll = oldTree ? oldTree.scrollTop : (UI.researchScroll || 0);
    const keep = UI.researchUnlockKeep; UI.researchUnlockKeep = false;
    if (!sel) UI.treeFocus = false;
    sel = sel || UI.researchSel || f.research.current || 'drive';
    if (selN == null) selN = Math.min(D.TECH_MAX, G.lvl(f, sel) + 1);
    if (!keep && (sel !== UI.researchSel || selN !== UI.researchN)) UI.researchUnlock = null;
    UI.researchSel = sel;
    UI.researchN = selN;
    const cur = f.research.current;
    const fx = UI.treeFocus ? treeFocusSet(sel, selN, UI.researchUnlock) : null;
    const rows = D.TECH_BRANCHES.map(b => {
      const lv = G.lvl(f, b), active = cur === b;
      const rowLit = !fx || Array.from({ length: D.TECH_MAX }, (_, i) => fx.nodes.has(b + ':' + (i + 1))).some(Boolean);
      const prog = active ? f.research.progress : ((f.research.saved || {})[b] || 0);
      const frac = lv < D.TECH_MAX ? prog / D.techCost(lv) : 0;
      const nodes = Array.from({ length: D.TECH_MAX }, (_, i) => {
        const n = i + 1;
        const req = G.techReq(b, n);
        const reqOk = !req || reqList(req).every(r => G.lvl(f, r.k) >= r.v);
        const st = n <= lv ? 'done' : n === lv + 1 ? (!reqOk ? 'blocked' : active ? 'active' : 'next') : 'future';
        const un = unlocksAt(b, n);
        const picked = sel === b && selN === n;
        const reqTxt = req ? reqList(req).map(r => T('t_' + r.k) + ' ' + r.v).join(', ') : '';
        const tipTxt = `<b>${T('t_' + b)} ${n}</b><br>${T('tgain_' + b)}${n > lv ? `<br>${I('research')} ${T('costLine', { n: fmt(D.techCost(n - 1)), turns: turnsShort(n === lv + 1 ? D.techCost(n - 1) - prog : D.techCost(n - 1), t.research) })}` : ''}${req ? `<br>${reqOk ? I('check') : I('lock')} ${T(reqOk ? 'lockTipOk' : 'lockTip', { req: reqTxt })}` : ''}`;
        const dim = fx && !fx.nodes.has(b + ':' + n) ? 'dim' : '';
        const chipDim = u => fx && !fx.chips.has(u.kind + ':' + u.id) ? 'dim' : '';
        return `<div class="node-wrap">
          <button class="node ${st} ${picked ? 'picked' : ''} ${dim}" data-action="tech-node" data-b="${b}" data-n="${n}" ${tip(tipTxt)} style="--p:${st === 'active' || st === 'next' ? Math.round(frac * 100) : 0}">${n}${req && !reqOk ? `<i class="gate">${I('lock')}</i>` : ''}</button>
          ${n > lv ? `<span class="node-cost ${st} ${dim}">${fmtPts(D.techCost(n - 1))}${n === lv + 1 ? ' · ' + turnsShort(D.techCost(n - 1) - prog, t.research) : ''}</span>` : `<span class="node-cost done ${dim}">${I('check')}</span>`}
          ${un.length ? `<div class="unl">${un.map(u => `<button class="unl-chip ${chipDim(u)} ${n <= lv ? (G.invented(f, u.kind, u.id) ? 'got' : 'pending') : ''} ${u.kind !== 'planet' && f.invFocus === G.invKey(u.kind, u.id) ? 'starred' : ''} ${UI.researchUnlock && UI.researchUnlock.kind === u.kind && UI.researchUnlock.id === u.id ? 'picked' : ''}" data-action="unlock-info" data-b="${b}" data-n="${n}" data-kind="${u.kind}" data-uid="${u.id}" ${tip((u.also.length ? T('alsoNeeds', { req: u.also.map(([k, v]) => T('t_' + k) + ' ' + v).join(', ') }) + '<br>' : '') + T('tipUnlockInfo'))} ${chipProg(f, u)}>${(bd => bd ? `<b class="chip-badges">${bd}</b>` : '')(depMarks(f, u) + needPips(s, u))}${unlockIcon(u)}<span>${u.kind === 'planet' ? T('planetTypePl_' + u.id) : unlockName(u)}</span></button>`).join('')}</div>` : ''}
        </div>`;
      }).join('');
      return `<div class="tree-row ${sel === b ? 'sel' : ''} ${active ? 'active' : ''} ${rowLit ? '' : 'dim'}" style="--bc:${BRANCH_COL[b]}">
        <button class="branch" data-action="tech-node" data-b="${b}" data-n="${Math.min(D.TECH_MAX, lv + 1)}"><span class="tech-ico t-${b}">${I(b)}</span><span class="grow"><b>${T('t_' + b)}</b><span class="sub">${T('level')} ${lv} / ${D.TECH_MAX}${active ? ` · <span class="pos">${T('researching')}</span>` : ''}</span></span></button>
        <div class="track"><div class="rail"><i style="width:${Math.min(100, (lv + frac) / D.TECH_MAX * 100)}%"></i></div>${nodes}</div></div>`;
    }).join('');
    const view = UI.researchView || ST.Save.getPref('researchView', 'list');
    const tabs = `<div class="res-tabs">${['list', 'tree'].map(v => `<button class="res-tab ${view === v ? 'on' : ''}" data-action="research-view" data-v="${v}">${I(v === 'list' ? 'menu' : 'research')} ${T('resView_' + v)}</button>`).join('')}<button class="res-tab res-reg" data-action="ship-register" ${tip(T('regTipResearch'))}>${I('shipyard')} ${T('regTitle')}</button></div>`;
    if (view === 'list') {
      openModal(`${researchHead(intro)}
        ${researchStatus(s, f, t, previewWork)}${labPanel(s, f)}${tabs}${researchList(s, f, t)}`, 'wide research-modal');
      return;
    }
    const m = openModal(`${researchHead(intro)}
      ${researchStatus(s, f, t, previewWork)}${labPanel(s, f, true)}${tabs}
      <div class="res-body">${techDetail(s, sel, selN, t)}
      <div class="tree-scroll">${treeBar(sel, selN, fx)}<div class="tree ${fx ? 'focus' : ''}">${rows}</div></div></div>`, 'wide research-modal');
    const tree = m.querySelector('.tree-scroll');
    tree.scrollTop = keepScroll;
    tree.addEventListener('scroll', () => { UI.researchScroll = tree.scrollTop; });
    window.onresize = () => { const mm = document.querySelector('#modal-root .research-modal'); if (mm) { fitTreeChips(mm); drawTreeLinks(mm, UI.researchSel, fx); } };
    fitTreeChips(m);
    requestAnimationFrame(() => { fitTreeChips(m); drawTreeLinks(m, sel, fx); });
    document.fonts && document.fonts.ready.then(() => m.isConnected && fitTreeChips(m));
    if (fx && UI.treeFocusScroll !== sel + selN) { UI.treeFocusScroll = sel + selN; requestAnimationFrame(() => { const pk = m.querySelector('.tree .unl-chip.picked') || m.querySelector('.tree .node.picked'); pk && pk.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); }
    const det = m.querySelector('.tree-detail'); det && det.classList.add('flash');
    // Info zur gewählten Freischaltung sichtbar machen, auch wenn sie unterhalb liegt
    const ui = keep && m.querySelector('.unlock-info');
    if (ui) requestAnimationFrame(() => { ui.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); ui.classList.add('ui-flash'); });
  }
  const fmtPts = n => `${fmt(n)} ${T('rpAbbr')}`;
  // Abhängige Erfindung: kleines Symbol des anderen Zweigs mit Stufe (grün = schon erreicht, gelb = fehlt noch)
  const depMarks = (f, u) => u.also.map(([k, v]) => `<i class="chip-dep ${G.lvl(f, k) >= v ? 'ok' : ''}" style="--dc:${BRANCH_COL[k]}">${I(k)}${v}</i>`).join('');
  const chipProg = (f, u) => { if (u.kind === 'planet') return ''; const inf = G.inventionInfo(f, u.kind, u.id); return inf.state === 'lab' ? `style="--p:${Math.round(inf.prog * 100)}%"` : ''; };
  const turnsShort = (left, rate) => { const n = Math.max(1, Math.ceil(Math.max(0, left) / Math.max(0.1, rate))); return T('turnsAbbr', { n }); };
  // Einfache Übersicht: pro Zweig eine Zeile mit der nächsten Stufe, ihren Kosten und einem Knopf
  function researchList(s, f, t) {
    const cur = f.research.current;
    const rows = D.TECH_BRANCHES.map(b => {
      const lv = G.lvl(f, b), n = lv + 1, maxed = lv >= D.TECH_MAX;
      const prog = cur === b ? f.research.progress : ((f.research.saved || {})[b] || 0);
      const pips = Array.from({ length: D.TECH_MAX }, (_, i) => `<i class="${i < lv ? 'on' : i === lv && cur === b ? 'act' : ''}"></i>`).join('');
      const head = `<div class="rl-name"><span class="tech-ico t-${b}">${I(b)}</span><div><b>${T('t_' + b)}</b><div class="rl-pips">${pips}</div><span class="sub">${T('level')} ${lv} / ${D.TECH_MAX}</span></div></div>`;
      if (maxed) return `<div class="rl-row done" style="--bc:${BRANCH_COL[b]}">${head}<div class="rl-next sub">${T('noMoreUnlocks', { v: branchValue(b, D.TECH_MAX) })}</div><div></div><div class="rl-act"><span class="act-state pos">${I('check')} ${T('techDone')}</span></div></div>`;
      const cost = D.techCost(lv);
      const req = G.techReq(b, n);
      const miss = reqList(req).filter(r => G.lvl(f, r.k) < r.v);
      const un = unlocksAt(b, n);
      const chips = un.map(u => `<span class="unl-chip" ${tip('<b>' + unlockName(u) + '</b><br>' + unlockWhy(u))}>${unlockIcon(u)}<span>${u.kind === 'planet' ? T('planetTypePl_' + u.id) : unlockName(u)}</span>${needPips(s, u)}</span>`).join('');
      let act;
      if (cur === b) act = `<span class="act-state pos">${I('research')} ${T('researchingNow')}</span>`;
      else if (miss.length) act = `<span class="act-state warn">${I('lock')} ${T('needsFirst', { req: miss.map(r => T('t_' + r.k) + ' ' + G.lvl(f, r.k) + ' / ' + r.v).join(', ') })}</span>${miss.filter(r => G.canResearch(f, r.k) && cur !== r.k).slice(0, 1).map(r => `<button class="btn small" data-action="set-research" data-b="${r.k}">${T('researchThat', { b: T('t_' + r.k) })}</button>`).join('')}`;
      else act = `<button class="btn primary" data-action="set-research" data-b="${b}">${I('research')} ${T('researchBtn')}</button>`;
      return `<div class="rl-row ${cur === b ? 'active' : ''} ${miss.length ? 'blocked' : ''}" style="--bc:${BRANCH_COL[b]}">${head}
        <div class="rl-next"><div class="sub">${T('nextLevel', { n })}</div><div class="rl-gain">${T('tgain_' + b)}</div>${chips ? `<div class="rl-chips">${chips}</div>` : ''}</div>
        <div class="rl-cost"><b>${fmtPts(cost)}</b><span>${T('approx')} ${turnsShort(cost - prog, t.research)}</span>${prog > 0 ? `${bar(prog / cost)}<span class="sub">${T('progSaved', { n: fmt(prog) })}</span>` : ''}</div>
        <div class="rl-act">${act}<button class="btn small ghost" data-action="tech-node" data-view="tree" data-b="${b}" data-n="${n}">${I('info')} ${T('details')}</button></div></div>`;
    }).join('');
    return `<div class="res-list"><div class="rl-hint sub">${T('rlHint', { n: fmt(t.research, 1) })}</div>${rows}</div>`;
  }
  function workforcePreview(s, plan) {
    const gain = { industry: 0, ore: 0, crystal: 0 };
    for (const { pl, alloc } of plan) {
      const before = G.planetYield(s, pl), after = G.planetYield(s, pl, alloc);
      for (const k in gain) gain[k] += after[k] - before[k];
    }
    const gains = Object.keys(gain).map(k => `${I(k)} +${fmt(gain[k], 1)} ${T(k)}`).join(' · ');
    return `<div class="res-status">
      <div class="grow"><b>${T(plan.length === 1 ? 'workGainOne' : 'workGain', { n: plan.length })} · ${gains}</b>
      <span class="sub">${T('workSplit')}</span></div>
      <button class="btn small" data-action="work-cancel">${T('cancel')}</button>
      <button class="btn small primary" data-action="work-apply">${T('workApply')}</button></div>`;
  }
  // Laufende Forschung, oben immer sichtbar
  function researchStatus(s, f, t, previewWork) {
    const cur = f.research.current;
    if (!cur) {
      const any = D.TECH_BRANCHES.some(b => G.canResearch(f, b));
      const plan = any ? [] : G.workforcePlan(s, f);
      if (previewWork && plan.length) return workforcePreview(s, plan);
      const points = any || t.research > 0 ? T(any ? 'rpPerTurn' : 'rpUnused', { n: fmt(t.research, 1) }) : '';
      return `<div class="res-status none">${I('info')} <span class="grow">${any ? T('noResearchPick') : T('allResearched')}</span><span class="sub">${points}</span>
        ${plan.length ? `<button class="btn small" data-action="work-preview">${T('workPreview')}</button>` : ''}</div>`;
    }
    const cost = D.techCost(G.lvl(f, cur));
    const turns = Math.max(1, Math.ceil((cost - f.research.progress) / Math.max(0.1, t.research)));
    return `<div class="res-status" style="--bc:${BRANCH_COL[cur]}"><span class="tech-ico t-${cur}">${I(cur)}</span>
      <div class="grow"><div class="sub">${T('currentResearch')}</div><b>${T('t_' + cur)} · ${T('level')} ${G.lvl(f, cur) + 1} · ${researchPercent(f.research.progress,cost)}</b>${bar(f.research.progress / cost)}</div>
      <div class="rs-right"><b class="rs-pts">${fmt(f.research.progress)} / ${fmtPts(cost)}</b><span>${T('stillTurns', { n: turns })} · <span class="sub">${T('rpPerTurn', { n: fmt(t.research, 1) })}</span></span></div>
      <button class="btn small" data-action="tech-node" data-view="tree" data-b="${cur}" data-n="${G.lvl(f, cur) + 1}">${T('showCurrent')}</button></div>`;
  }
  // Fokus im Baum: was zur gewählten Stufe/Erfindung hinführt (alle Voraussetzungen, auch über andere Zweige)
  // und was sie direkt freischaltet; alles andere wird blass
  function unlockReq(u) {
    const def = u.kind === 'building' ? D.BUILDINGS[u.id] : u.kind === 'ship' ? D.SHIPS[u.id] : u.kind === 'project' ? D.PROJECTS[u.id] : u.kind === 'tech' ? D.TECHS[u.id] : null;
    if (def) return def.req || {};
    const pt = u.kind === 'planet' && D.PLANET_TYPES[u.id];
    return pt && pt.tech ? { planetary: pt.tech } : {};
  }
  function treeFocusSet(b, n, u) {
    const nodes = new Set(), chips = new Set();
    // nur was noch fehlt, wird verfolgt: erfüllte Voraussetzungen anderer Zweige bleiben blass, damit der Weg kurz bleibt
    const f = UI.state.factions[0];
    const need = (k, v) => { for (let i = 1; i <= v; i++) { const key = k + ':' + i; if (nodes.has(key)) continue; nodes.add(key); if (i > G.lvl(f, k)) for (const r of reqList(G.techReq(k, i))) if (G.lvl(f, r.k) < r.v) need(r.k, r.v); } };
    if (u) {
      for (const [k, v] of Object.entries(unlockReq(u))) need(k, v);
      chips.add(u.kind + ':' + u.id);
      return { nodes, chips, b, n, u };
    }
    need(b, n);
    // direkt danach: was diese Stufe freischaltet und welche Stufen anderer Zweige auf sie warten
    for (const x of unlocksAt(b, n)) chips.add(x.kind + ':' + x.id);
    for (const k of D.TECH_BRANCHES) for (let i = 1; i <= D.TECH_MAX; i++) {
      const r = G.techReq(k, i); if (r && r[b] === n) nodes.add(k + ':' + i);
      for (const x of unlocksAt(k, i)) if (x.also.some(([kk, vv]) => kk === b && vv === n)) chips.add(x.kind + ':' + x.id);
    }
    return { nodes, chips, b, n, u: null };
  }
  // Leiste über dem Baum: Fokus anzeigen und aufheben, Erklärung hinter dem ?-Knopf
  function treeBar(b, n, fx) {
    const what = fx ? (fx.u ? unlockName(fx.u) : `${T('t_' + b)} ${n}`) : '';
    return `<div class="tree-bar">${fx ? `<span class="tf-on">${I('focus')} ${T('treeFocusOn', { what: `<b>${what}</b>` })}</span><button class="btn small" data-action="tree-unfocus">${I('menu')} ${T('treeShowAll')}</button>` : `<span class="sub">${I('info')} ${T('treeFocusHint')}</span>`}
      <details class="tree-help"><summary ${tip(T('treeHelpTip'))}>${I('help')}</summary><div class="sub">${T('treeLegend')}</div></details></div>`;
  }
  // Namen im Baum immer einzeilig: ist einer zu lang, wird nur seine Schrift etwas kleiner
  function fitTreeChips(m) {
    for (const sp of m.querySelectorAll('.tree .unl-chip > span:last-child')) {
      sp.style.fontSize = '';
      for (let fs = 10.5; fs >= 9 && sp.scrollWidth > sp.clientWidth + 1; fs -= 0.5) sp.style.fontSize = fs + 'px';
    }
  }
  // Pfeile zwischen Zweigen: nur im Fokus, und nur entlang des hervorgehobenen Wegs
  function drawTreeLinks(m, sel, fx) {
    const tree = m.querySelector('.tree'); if (!tree) return;
    const f = UI.state.factions[0];
    const box = tree.getBoundingClientRect();
    const W = tree.scrollWidth, H = tree.scrollHeight;
    const pos = (b, n) => { const el = tree.querySelector(`.node[data-b="${b}"][data-n="${n}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, r: r.width / 2 }; };
    let paths = '', ends = '', tips = '';
    for (const b of D.TECH_BRANCHES) for (let n = 1; n <= D.TECH_MAX; n++) {
      const req = G.techReq(b, n); if (!req) continue;
      for (const { k, v } of reqList(req)) {
        if (!fx || !fx.nodes.has(k + ':' + v) || !fx.nodes.has(b + ':' + n)) continue;
        const ok = G.lvl(f, k) >= v, hot = true;
        if (ok && !(fx.b === b && fx.n === n && !fx.u)) continue; // erfüllte Voraussetzungen nur zur gewählten Stufe selbst zeigen
        const a = pos(k, v), z = pos(b, n); if (!a || !z) continue;
        const dir = z.y > a.y ? 1 : -1;
        const y0 = a.y + dir * a.r, y1 = z.y - dir * (z.r + 3);
        const my = (y0 + y1) / 2;
        paths += `<path class="tl ${ok ? 'ok' : ''} ${hot ? 'hot' : ''}" d="M${a.x},${y0} C${a.x},${my} ${z.x},${my} ${z.x},${y1}"/>`;
        // Spitze getrennt: liegt über den Kärtchen, die Linie selbst darunter
        tips += `<path class="tl-tip ${ok ? 'ok' : ''} ${hot ? 'hot' : ''}" d="M${z.x},${y1 - dir * 7} L${z.x},${y1}" marker-end="url(#tl-arrow${ok ? '-ok' : ''}${hot ? '-hot' : ''})"/>`;
        ends += `<circle class="tl-end ${ok ? 'ok' : ''} ${hot ? 'hot' : ''}" cx="${z.x}" cy="${z.y}" r="${z.r + 3}"/>`;
      }
    }
    const mk = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`;
    tree.querySelectorAll('svg.tree-links, svg.tree-tips').forEach(o => o.remove());
    // Linien unter den Kärtchen, Spitzen und Zielringe darüber
    tree.insertAdjacentHTML('afterbegin', `<svg class="tree-links" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${paths}</svg>`);
    tree.insertAdjacentHTML('beforeend', `<svg class="tree-tips" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${mk('tl-arrow', 'rgba(240,180,41,0.55)')}${mk('tl-arrow-hot', 'rgba(240,180,41,0.85)')}${mk('tl-arrow-ok', 'rgba(95,211,138,0.5)')}${mk('tl-arrow-ok-hot', 'rgba(95,211,138,0.85)')}</defs>${tips}${ends}</svg>`);
  }
  // Detail einer Stufe: Status und Aktion zuerst, dann Gewinn, Freischaltungen, Sperre
  function techDetail(s, b, n, t) {
    const f = s.factions[0], lv = G.lvl(f, b), cur = f.research.current;
    const req = G.techReq(b, n);
    const reqOk = !req || reqList(req).every(r => G.lvl(f, r.k) >= r.v);
    const status = n <= lv ? 'done' : n === lv + 1 ? (reqOk ? (cur === b ? 'active' : 'next') : 'blocked') : 'future';
    const prog = cur === b ? f.research.progress : ((f.research.saved || {})[b] || 0);
    const cost = D.techCost(n - 1);
    const turns = Math.max(1, Math.ceil(((n === lv + 1 ? cost - prog : cost)) / Math.max(0.1, t.research)));
    const un = unlocksAt(b, n);
    const unCards = un.map(u => {
      const ist = inventionState(f, u, true);
      const picked = UI.researchUnlock && UI.researchUnlock.kind === u.kind && UI.researchUnlock.id === u.id;
      return `<div role="button" tabindex="0" class="unl-detail unl-row ${picked ? 'picked' : ''}" data-action="unlock-info" data-b="${b}" data-n="${n}" data-kind="${u.kind}" data-uid="${u.id}" ${tip(T('tipUnlockInfo'))}>${unlockIcon(u)}<span class="tag">${unlockKind(u)}</span><b class="ur-name">${unlockName(u)}</b><span class="ur-badges">${depMarks(f, u)}${needPips(s, u)}</span>${ist ? `<span class="inv-st ${ist.cls}">${ist.txt}</span>` : ''}${I('next')}</div>`;
    }).join('');
    // Aktion oben rechts: starten / läuft / gesperrt / erst vorherige Stufe
    let action;
    if (status === 'next') action = `<button class="btn primary big-act" data-action="set-research" data-b="${b}">${I('research')} ${cur ? T('switchResearch', { b: T('t_' + b) }) : T('startResearch')}</button><span class="sub">${cur ? T('switchHint', { cur: T('t_' + cur) }) : ''}</span>`;
    else if (status === 'active') action = `<span class="act-state pos">${I('research')} ${T('researchingNow')}</span>`;
    else if (status === 'done') action = `<span class="act-state pos">${I('check')} ${T('techDone')}</span>`;
    else if (status === 'blocked') action = `<span class="act-state warn">${I('lock')} ${T('lockedShort')}</span>`;
    else action = `<span class="act-state sub">${T('techFirst', { n: lv + 1 })}</span><button class="btn small" data-action="tech-node" data-b="${b}" data-n="${lv + 1}">${T('showLevel', { n: lv + 1 })}</button>`;
    // Sperre erklären: was fehlt und wie man es aufhebt
    let lockBox = '';
    if (req && !reqOk && n > lv) {
      const miss = reqList(req).filter(r => G.lvl(f, r.k) < r.v);
      lockBox = `<div class="lock-box">${I('lock')}<div class="grow"><b>${T('lockWhyTitle')}</b>
        <p>${T('lockWhy', { b: T('t_' + b), n, req: miss.map(r => `<b>${T('t_' + r.k)} ${r.v}</b>`).join(` ${T('and')} `) })}</p>
        <div class="lock-acts">${miss.map(r => { const can = G.canResearch(f, r.k) && G.lvl(f, r.k) + 1 <= r.v; return `<span class="lock-need"><span class="tech-ico t-${r.k}">${I(r.k)}</span>${T('t_' + r.k)}: ${G.lvl(f, r.k)} / ${r.v}</span>${can && cur !== r.k ? `<button class="btn small primary" data-action="set-research" data-b="${r.k}">${T('researchThat', { b: T('t_' + r.k) })}</button>` : cur === r.k ? `<span class="tag">${T('researching')}</span>` : `<button class="btn small" data-action="tech-node" data-b="${r.k}" data-n="${G.lvl(f, r.k) + 1}">${T('showLevel', { n: G.lvl(f, r.k) + 1 })}</button>`}`; }).join('')}</div></div></div>`;
    } else if (req && n > lv) {
      lockBox = `<div class="sub req-ok">${I('check')} ${T('lockMet', { req: reqList(req).map(r => T('t_' + r.k) + ' ' + r.v).join(', ') })}</div>`;
    }
    // Rechte Spalte: Info zur gewählten Freischaltung oder Ausblick des Zweigs
    let right;
    const ru = UI.researchUnlock;
    if (ru) right = `<button class="btn small" data-action="unlock-info-close">${I('back')} ${T('leadsTo')}</button>${unlockInfo(s, ru)}`;
    else {
      const ahead = [];
      for (let k = n + 1; k <= D.TECH_MAX; k++) for (const u of unlocksAt(b, k)) ahead.push({ k, u });
      right = `<div class="sub td-ahead-h">${T('leadsTo')}</div>${ahead.length ? ahead.map(({ k, u }) => `<div role="button" tabindex="0" class="ahead-card" data-action="unlock-info" data-b="${b}" data-n="${k}" data-kind="${u.kind}" data-uid="${u.id}">${unlockIcon(u, true)}<div class="grow"><b>${unlockName(u)}</b> <span class="tag">${T('level')} ${k}</span>${needPips(s, u)}
          <div class="sub">${unlockWhy(u)}</div></div>${u.kind !== 'planet' && G.inventionInfo(f, u.kind, u.id).state === 'locked' ? preMarkBtn(f, u.kind, u.id) : ''}</div>`).join('') : `<p class="sub">${T('noMoreUnlocks', { v: branchValue(b, D.TECH_MAX) })}</p>`}`;
    }
    return `<div class="tree-detail" style="--bc:${BRANCH_COL[b]}">
      <div class="td-main"><div class="tech-head"><span class="tech-ico t-${b}">${I(b)}</span><div class="grow"><div class="sub">${T('selectedLevel')}</div><h3 class="td-title">${T('t_' + b)} · ${T('level')} ${n}</h3></div><div class="td-act">${action}</div></div>
        ${status !== 'done' ? `<div class="td-cost">${I('research')} <b>${fmtPts(cost)}</b> <span>${status === 'active' || prog > 0 && n === lv + 1 ? T('costProg', { p: fmt(prog), turns: turns === 1 ? T('turnsOne') : T('turns', { n: turns }) }) : `${T('approx')} ${turns === 1 ? T('turnsOne') : T('turns', { n: turns })}`}</span></div>` : ''}
        ${lockBox}
        <p class="tech-desc">${T('td_' + b)}</p>
        <div class="gain-line">${I('next')} <span><b>${T('techGives')}:</b> ${T('tgain_' + b)} <span class="sub">(${T('techTotal')}: ${branchValue(b, n - 1)} → <b>${branchValue(b, n)}</b>)</span></span></div>
        ${un.length ? `<div class="sub td-sub">${T('newlyUnlocked')}</div><div class="unl-details">${unCards}</div>` : ''}
</div>
      <div class="td-ahead">${right}</div></div>`;
  }
  // Ausführliche Erklärung einer Freischaltung (Planetentyp, Erfindung, Projekt, Gebäude, Schiff)
  // Status einer Freischaltung oben rechts im Kopf (gesperrt + Vormerken, im Labor, erfunden), nur hier einmal
  const uiState = ist => ist ? `<div class="ui-state inv-st ${ist.cls}">${ist.txt}</div>` : '';
  function unlockInfo(s, u) {
    const f = s.factions[0];
    const home = s.planets.find(p => p.owner === 0 && p.home) || s.planets.find(p => p.owner === 0);
    const reqRow = req => req ? `<div class="ui-req">${reqList(req).map(r => { const ok = G.lvl(f, r.k) >= r.v; return `<span class="req ${ok ? 'ok' : ''}"><span class="tech-ico t-${r.k}">${I(r.k)}</span>${T('t_' + r.k)} ${r.v} ${ok ? I('check') : `<span class="sub">(${T('youHave', { n: G.lvl(f, r.k) })})</span>`}</span>`; }).join('')}</div>` : '';
    let body = '';
    if (u.kind === 'planet') {
      const pt = D.PLANET_TYPES[u.id];
      const stat = (k, label, icon) => `<div class="ui-stat"><span>${I(icon)} ${label}</span>${bar(Math.min(1, pt[k] / 2))}<b>×${fmt(pt[k], 1)}</b></div>`;
      const free = s.planets.filter(p => p.owner == null && p.type === u.id && G.isExplored(s, 0, p.systemId));
      const own = s.planets.filter(p => p.owner === 0 && p.type === u.id).length;
      const w = D.WONDERS[u.id];
      const strong = ['food', 'ore', 'crystal'].filter(k => pt[k] >= 1.2).map(k => T(k)), weak = ['pop', 'food'].filter(k => pt[k] <= 0.5).map(k => k === 'pop' ? T('pop') : T(k));
      body = `<div class="ui-head"><span class="pl-dot big pl-${u.id}"></span><div class="grow"><span class="tag">${T('kindPlanetNew')}</span><h3>${T('planetType_' + u.id)}</h3></div></div>
        <p>${T('typeDesc_' + u.id)}</p>
        <p>${T('ptHow', { req: T('t_planetary') + ' ' + pt.tech })}</p>
        <div class="ui-stats">${stat('pop', T('pop'), 'pop')}${stat('food', T('food'), 'food')}${stat('ore', T('ore'), 'ore')}${stat('crystal', T('crystal'), 'crystal')}</div>
        <p class="sub">${T('ptCompare')}</p>
        ${strong.length || weak.length ? `<p>${strong.length ? T('ptStrong', { list: strong.join(', ') }) + ' ' : ''}${weak.length ? T('ptWeak', { list: weak.join(', ') }) : ''}</p>` : ''}
        ${w ? `<div class="ui-wonder">${I('rank')}<div class="grow"><b>${T('ptWonder', { w: T('w_' + w.id) })}</b><div class="sub">${T('wd_' + w.id)}</div></div></div>` : ''}
        <div class="sub">${I('planets')} ${T('ptKnown', { n: free.length, own })}</div>
        ${free.length ? `<div class="unl-where">${free.slice(0, 4).map(p => `<button class="btn small" data-action="goto-sys" data-id="${p.systemId}">${I('next')} ${esc(p.name)}</button>`).join('')}</div>` : ''}`;
    } else if (u.kind === 'tech') {
      const def = D.TECHS[u.id], ist = inventionState(f, u);
      body = `<div class="ui-head">${unlockIcon(u, true)}<div class="grow"><span class="tag">${T('kindTechNew')}</span><h3>${T('tc_' + u.id)}</h3></div>${uiState(ist)}</div>
        <p>${T('tcw_' + u.id)}</p>
        <div class="sub td-sub">${T('techRequires')}</div>${reqRow(def.req)}
        `;
    } else if (u.kind === 'project') {
      const def = D.PROJECTS[u.id], ist = inventionState(f, u);
      body = `<div class="ui-head"><span class="proj-ico">${unlockIcon(u, true)}</span><div class="grow"><span class="tag">${T('kindProjectNew')}</span><h3>${T('pj_' + u.id)}</h3></div>${uiState(ist)}</div>
        <p>${T('pjw_' + u.id)}</p><div class="gain-line">${I('next')} <b>${T('pjd_' + u.id)}</b></div>
        ${home ? `<div class="sub">${T('costAt', { planet: esc(home.name) })}</div><div class="cost">${costHtml(def.cost(home), f)}</div>` : ''}
        <div class="sub td-sub">${T('techRequires')}</div>${reqRow(def.req)}
        <p class="sub">${T('projWhere')}</p>`;
    } else {
      const isB = u.kind === 'building', def = isB ? D.BUILDINGS[u.id] : D.SHIPS[u.id], ist = inventionState(f, u);
      const act = isB ? (home ? `data-action="detail-building" data-from="research" data-id="${home.id}" data-b="${u.id}"` : '') : `data-action="detail-ship" data-from="research" data-c="${u.id}" ${home ? `data-id="${home.id}"` : ''}`;
      body = `<div class="ui-head">${isB ? `<canvas class="scene unl-scene" width="76" height="76" data-scene="${u.id}" data-ptype="${home ? home.type : 'terran'}"></canvas>` : unlockIcon(u, true)}<div class="grow"><span class="tag">${unlockKind(u)}</span><h3>${unlockName(u)}</h3></div>${uiState(ist)}</div>
        <p>${isB ? T('bw_' + u.id) : T('sw_' + u.id)}</p>
        ${isB ? `<div class="gain-line">${I('next')} <b>${T('bd_' + u.id)}</b></div>` : `<div class="sub">${T('sd_' + u.id)}</div>`}
        <div class="sub td-sub">${T('techRequires')}</div>${reqRow(def.req)}${needLines(s, u)}
        
        ${act ? `<button class="btn" ${act}>${I('info')} ${isB ? T('openBuildingDetail') : T('openShipDetail')}</button>` : ''}`;
    }
    return `<div class="unlock-info">${body}</div>`;
  }
  function techEffect(s, b, lv) {
    const p = v => fmt(v * 100) + '\u00a0%';
    switch (b) {
      case 'drive': return T('te_drive', { a: fmt(55 * (1 + 0.2 * lv)), b: `<b>${fmt(55 * (1 + 0.2 * (lv + 1)))}</b>`, c: fmt(230 * (1 + 0.25 * lv)), d: `<b>${fmt(230 * (1 + 0.25 * (lv + 1)))}</b>` });
      case 'weapons': return T('te_weapons', { a: p(1 + 0.15 * lv), b: `<b>${p(1 + 0.15 * (lv + 1))}</b>` });
      case 'defense': return T('te_defense', { a: p(1 + 0.15 * lv), b: `<b>${p(1 + 0.15 * (lv + 1))}</b>` });
      case 'planetary': return T('te_planetary', { a: p(1 + 0.1 * lv), b: `<b>${p(1 + 0.1 * (lv + 1))}</b>` });
      case 'sensors': return T('te_sensors', { a: fmt(140 * (1 + 0.2 * lv)), b: `<b>${fmt(140 * (1 + 0.2 * (lv + 1)))}</b>` });
      case 'construct': return T('te_construct', { a: p(1 + 0.06 * lv), b: `<b>${p(1 + 0.06 * (lv + 1))}</b>` });
      case 'bio': return T('te_bio', { a: p(1 + 0.06 * lv), b: `<b>${p(1 + 0.06 * (lv + 1))}</b>` });
      case 'psi': return T('te_psi', { a: 2 * lv, b: `<b>${2 * (lv + 1)}</b>` });
    }
    return '';
  }
  function techUnlocks(b, lv) {
    const list = [];
    for (const [id, def] of Object.entries(D.BUILDINGS)) if (def.req && def.req[b] === lv) list.push(T('b_' + id));
    for (const [id, def] of Object.entries(D.SHIPS)) if (def.req && def.req[b] === lv) list.push(T('s_' + id));
    if (b === 'planetary') for (const [id, t] of Object.entries(D.PLANET_TYPES)) if (t.tech === lv) list.push(T('planetType_' + id));
    return list.length ? `<div class="unlock">${I('lock')} ${T('unlocks', { list: list.join(', ') })}</div>` : '';
  }

  // Antwort des Gesandten auf unser Angebot: Bild, ein Satz nach Haltung des Volks, der Grund in klaren Worten, die Folge beziffert
  function dipReplyHtml(s, f, r) {
    const st = (f.traits && f.traits.stance) || 'defensive';
    const say = r.why === 'feud' ? T('dpR_feud') : T('dpR_' + st + '_' + (r.war ? 'war' : r.ok ? 'yes' : 'no') + (r.war ? '' : r.v || 1));
    const why = r.war ? T('dpWar') : r.why ? T('dpWhy_' + r.why + '_' + (r.ok ? 'yes' : 'no'), { n: r.n }) : esc(r.text);
    const fx = r.delta ? `<span class="dr-fx ${r.delta > 0 ? 'pos' : 'neg'}">${T('dpFx', { n: (r.delta > 0 ? '+' : '−') + Math.abs(r.delta) })}</span>` : '';
    return `<div class="dip-reply ${r.ok && !r.war ? 'ok' : 'no'}">${face(f, 44)}<div class="grow"><q>${say}</q><div class="dr-why">${I(r.ok && !r.war ? 'check' : 'close')}<span>${why}</span>${fx}</div></div></div>`;
  }
  // Warum sich die Haltung zuletzt geändert hat (letzte 15 Runden)
  function attWhy(s, f) {
    const lg = s.attLog && s.attLog[f.id + '-0'];
    if (!lg || s.turn - lg.t > 15 || !lg.d) return '';
    const vn = lg.v != null && s.factions[lg.v] ? esc(s.factions[lg.v].name) : '';
    return `<div class="att-why ${lg.d < 0 ? 'is-neg' : 'is-pos'}" ${tip(T('tipAttWhy'))}>${I(lg.d < 0 ? 'minus' : 'plus')}<span class="grow ellipsis">${T('alog_' + lg.k, { planet: esc(lg.pl || ''), name: vn })}${lg.n > 1 ? ' ×' + lg.n : ''}</span><b>${lg.d > 0 ? '+' : '−'}${Math.abs(lg.d)}</b><small>${T('turn')} ${lg.t}</small></div>`;
  }
  // Anfragen anderer Völker: Beistand, Waffenhilfe, Pakt; mit Satz des Gesandten und bezifferten Folgen
  function reqRow(s, p, i) {
    const f = s.factions[p.from], x = s.factions[p.against], st = (f.traits && f.traits.stance) || 'defensive';
    const name = esc(f.name), enemy = esc(x.name);
    let title, yes, no, ok = true;
    if (p.type === 'call') {
      title = T('reqCall', { name, enemy });
      const broke = (s.attitude[p.from][0] || 0) - 15 < 40;
      yes = T('reqCallYes', { enemy }); no = T(broke ? 'reqCallNoBreak' : 'reqCallNo');
    } else if (p.type === 'aid') {
      title = T('reqAid', { name, enemy });
      ok = s.factions[0].credits >= p.price;
      yes = T('reqAidYes', { n: fmt(p.price) }); no = T('reqAidNo');
    } else {
      const k = (s.pacts || []).find(q => q.id === p.pact) || { members: [p.from] };
      title = T('reqPact', { list: k.members.map(id => esc(s.factions[id].name)).join(', '), enemy });
      yes = T('reqPactYes', { enemy }); no = T('reqPactNo', { n: G.ECHO.pactTurns });
    }
    return `<div class="proposal req">${face(f, 54)}<div class="grow"><b class="ellipsis">${title}</b><q>${T('reqQ_' + p.type + '_' + st, { enemy })}</q>
      <div class="req-fx"><span class="pos">${I('check')} ${yes}</span><span class="neg">${I('close')} ${no}</span></div></div>
      <button class="btn small primary" data-action="answer" data-idx="${i}" data-yes="1" ${ok ? '' : `disabled ${tip(T('tooExpensive'))}`}>${T('accept')}</button>
      <button class="btn small" data-action="answer" data-idx="${i}" data-yes="0">${T('decline')}</button></div>`;
  }
  function embassyCard(s,id) {
    const E=ST.Embassy, until=E.truce(s,id);
    if (until!=null) return `<div class="env-line env-clock">${I('diplomacy')}${T('envDeadline',{turn:until})}</div>`;
    if (!E.partner(s,0,id)) return '';
    const trade=E.trade(s,id), q=E.record(s,0,id), plan=E.offer(s,0,id);
    const route=(act,label,sys)=>`<button class="btn small" data-action="${act}" data-id="${id}" data-sys="${sys}">${label}</button>`;
    const tradeInfo=trade.why ? T('envTrade_'+trade.why) :
      `${T('envTradeTo',{sys:esc(s.systems[trade.sys].name)})} · ${T('envIncome',{n:fmt(trade.income,1),turn:s.turn+trade.eta})}
      ${route('env-trade',T('envPreview'),trade.sys)}`;
    let survey=T('envNeed');
    if (q) {
      const sys=esc(s.systems[q.sys].name);
      survey=q.status ? T('env_'+q.status,{sys,n:E.reward[q.mode]}) :
        T('envProgress',{sys,n:q.team.filter(x=>x.done).length,total:q.team.length,turn:q.limit});
    } else if (plan) {
      survey=T('envInvite',{sys:esc(s.systems[plan.sys].name),n:E.reward.joint})+
        ' '+route('env-survey',T('envPreview'),plan.sys);
    }
    return `<div class="env-line"><b>${I('credits')} ${T('mid_trade')}</b><div>${tradeInfo}</div></div>
      <div class="env-line"><b>${I('sensors')} ${T('envMission')}</b><div>${survey}</div></div>`;
  }
  function previewEmbassy(s,b,sys,survey) {
    if (s!==UI.state || s.over || ST.Main.turnRunning || ST.Render.R.destMode) return;
    const E=ST.Embassy;
    const plan=survey ? E.offer(s,0,b) : E.trade(s,b);
    if (!plan || plan.sys!==sys) { UI.openDiplomacy('peoples',b); return; }
    closeModal();
    if (!survey) return ST.Tutorial.previewFlight(s,plan);
    const draft={path:[sys],add:()=>toast(T('envFixed')),mount(panel,close) {
      const fl=s.fleets.find(x=>x.id===plan.fleet);
      panel.className='rt-picker env-trip';
      panel.innerHTML=`<div class="rt-heading">${I('sensors')} ${T('envMission')}</div>
        <div class="rt-fleet">${esc(s.systems[sys].name)}</div>
        <p>${T('envTrip',{name:esc(s.factions[b].name),fleet:esc(fl.name),turn:s.turn+plan.eta})}</p>
        <p class="sub">${T('envRule')}</p>
        <button class="btn primary" data-survey="joint">${T('envJoint',{n:E.reward.joint})}</button>
        <p class="sub">${T('envShare',{turn:s.turn+plan.otherEta})}</p>
        <button class="btn" data-survey="solo">${T('envSolo',{n:E.reward.solo})}</button>
        <p class="sub">${T('envAlone')}</p>
        <button class="btn small" data-survey="back">${T('cancel')}</button>`;
      panel.onclick=e=>{
        const mode=e.target.closest('[data-survey]')?.dataset.survey;
        if (!mode || ST.Render.R.routeDraft!==draft || s!==UI.state) return;
        if (mode==='back') { close(); UI.openDiplomacy('peoples',b); return; }
        const ok=E.launch(s,plan,mode);
        close(); refresh();
        toast(T(ok?'envStarted':'foChanged'),ok?'good':'warn','sensors');
      };
    }};
    ST.Tutorial.previewFlight(s,plan,draft);
  }

  function openDiplomacy(tab, focus=UI.dipReply?.to) {
    const s = UI.state, me = s.factions[0];
    tab = tab || UI.dipTab || 'peoples'; UI.dipTab = tab;
    const dtabs = `<div class="tabs bk-tabs"><button class="tab bk-tab ${tab === 'peoples' ? 'on' : ''}" data-action="dip-tab" data-tab="peoples">${I('diplomacy')}<span>${T('dipPeoples')}</span></button><button class="tab bk-tab ${tab === 'intel' ? 'on' : ''}" data-action="dip-tab" data-tab="intel">${I('sensors')}<span>${T('dipIntel')}</span></button></div>`;
    if (tab === 'intel') {
      const metric = UI.statMetric || 'score'; UI.statMetric = metric;
      const m = openModal(`${modalHead(T('diplomacyTitle'), 'diplomacy')}${dtabs}${intelHtml(s, metric)}`, 'wide');
      drawChart(m.querySelector('#stats-canvas'), s, metric);
      return;
    }
    const myS = G.strength(s, 0);
    const openContact=me.firstPend?.find(p=>p.kind==='contact' && s.factions[p.other]?.alive);
    const resume=openContact && !pendingMessage() ? `<button class="btn small" data-action="env-resume">${I('diplomacy')} ${T('envResume',{name:esc(s.factions[openContact.other].name)})}</button>` : '';
    const props = s.proposals.map((p, i) => p.to !== 0 ? '' : ['call', 'aid', 'pact'].includes(p.type) ? (G.proposalValid(s, p) ? reqRow(s, p, i) : '') : `<div class="proposal">${face(s.factions[p.from], 54)}<div class="grow"><b>${esc(s.factions[p.from].name)}</b><div>${T('proposalFrom', { name: '', type: T('rel_' + p.type) })}</div><div class="sub">${T('propHint_' + p.type)}</div></div>
      <button class="btn small primary" data-action="answer" data-idx="${i}" data-yes="1">${T('accept')}</button>
      <button class="btn small" data-action="answer" data-idx="${i}" data-yes="0">${T('decline')}</button></div>`).join('');
    // Pakte, die uns betreffen: gegen uns oder mit uns
    const pacts = (s.pacts || []).filter(k => k.vs === 0 || k.members.includes(0)).map(k => {
      const left = Math.max(1, G.ECHO.pactTurns - (s.turn - k.last)), list = k.members.filter(id => id !== 0).map(id => esc(s.factions[id].name)).join(', ');
      return `<div class="pact-line ${k.vs === 0 ? 'pact-vs' : 'pact-mine'}">${I(k.vs === 0 ? 'sword' : 'diplomacy')}<span class="grow ellipsis">${k.vs === 0 ? T('pactVsUs', { list }) : T('pactWithUs', { list, name: esc(s.factions[k.vs].name) })}</span><small ${tip(T(k.vs === 0 ? 'tipPactVs' : 'tipPactMine', { n: G.ECHO.pactTurns }))}>${T('pactLeft', { n: left })}</small></div>`;
    }).join('');
    const TRAIT_ICON = { strategy: v => ({ industrialist: 'industry', technologist: 'research', ecologist: 'food', militarist: 'sword', expansionist: 'planets' }[v] || 'star'), tactics: () => 'fleet', stance: v => ({ peaceful: 'diplomacy', isolationist: 'lock', defensive: 'shield', aggressive: 'sword', xenophobic: 'stop' }[v] || 'diplomacy') };
    const cards = s.factions.filter(f => f.id !== 0 && f.alive && me.contacts.includes(f.id))
      .sort((a,b)=>Number(b.id===focus)-Number(a.id===focus)).map(f => {
      const rel = s.diplo[0][f.id];
      const att = s.attitude[f.id][0];
      const ratio = G.knownStrength(s, 0, f.id) / Math.max(1, myS);
      const attTxt = att < -30 ? T('att_hostile') : att < -5 ? T('att_cool') : att < 25 ? T('att_neutral') : T('att_friendly');
      const btns = [];
      if (rel === 'war') btns.push(['ceasefire', T('propCeasefire')], ['peace', T('propPeace')]);
      if (rel === 'ceasefire') btns.push(['peace', T('propPeace')]);
      if (rel === 'peace') btns.push(['alliance', T('propAlliance')]);
      if (rel !== 'war') btns.push(['war', T('declareWar')]);
      const planets = s.planets.filter(p => p.owner === f.id && me.explored.includes(p.systemId)).length;
      return `<div class="dip-card${f.id===focus?' env-focus':''}" data-people="${f.id}" style="--c:${f.color}">
        ${face(f, 92)}
        <div class="grow">
          <div class="dip-top"><b>${esc(f.name)}</b>${G.isFeud(s, 0, f.id) ? `<span class="rel rel-feud" ${tip(T('tipFeud'))}>${T('rel_feud')}</span>` : `<span class="rel rel-${rel}">${T('rel_' + rel)}</span>`}${G.pactAgainst(s, 0).some(k => k.members.includes(f.id)) ? `<span class="rel rel-pact" ${tip(T('tipPactVs', { n: G.ECHO.pactTurns }))}>${T('rel_pact')}</span>` : ''}</div>
          <div class="sub">${T('rank_' + (f.rank || 0))}</div>
          ${f.traits ? `<div class="persona" ${tip(T('tipPersona'))}>
            <div class="box-h">${I('lock')} ${T('personaTitle')}<small>${T('personaFixed')}</small></div>
            <div class="pchips">${Object.keys(D.TRAITS).map(k => `<span class="pchip" ${tip(T('tipTrait_' + k) + ' ' + T('td_' + f.traits[k]))}>${I(TRAIT_ICON[k](f.traits[k]))}<span><small>${T('trait_' + k)}</small><b>${T('tr_' + f.traits[k])}</b></span></span>`).join('')}</div>
            <div class="sub perk">${I('rank')} ${T('perk_' + f.traits.strategy)} · ${T('weak_' + f.traits.strategy)}</div>
          </div>` : ''}
          <p class="dip-quote">„${T('quote_' + f.personality + '_' + (att < -10 ? 'neg' : att > 20 ? 'pos' : 'neu'))}“</p>
          <div class="relbox">
          <div class="box-h">${I('diplomacy')} ${T('dipRelTitle')}<small>${T('relChanges')}</small></div>
          <div class="dip-stats">
            <div ${tip(T('tipAttitude'))}><span class="sub">${T('attitude')}</span><b>${attTxt}</b><div class="att-bar"><i style="left:${50 + att / 2}%"></i></div></div>
            <div ${tip(T('tipStrength'))}><span class="sub">${T('strengthCmp')}</span><b class="${ratio > 1.33 ? 'neg' : ratio < 0.75 ? 'pos' : ''}">${ratio < 0.75 ? T('weaker') : ratio > 1.33 ? T('stronger') : T('similar')}</b></div>
            <div><span class="sub">${T('knownPlanets')}</span><b>${planets}</b></div>
          </div>
          ${attWhy(s, f)}
          </div>
          ${UI.dipReply && UI.dipReply.to === f.id ? dipReplyHtml(s, f, UI.dipReply) : ''}
          <div class="actions">${btns.map(([t, l]) => `<button class="btn small ${t === 'war' ? 'danger' : ''}" data-action="propose" data-to="${f.id}" data-type="${t}">${l}</button>`).join('')}</div>
          ${embassyCard(s,f.id)}
        </div></div>`;
    }).join('');
    openModal(`${modalHead(T('diplomacyTitle'), 'diplomacy')}${dtabs}<p class="lead">${T('diplomacyIntro')}</p>
      <div class="dip-bar"><p class="sub own-strat">${I('rank')} ${me.traits && me.traits.strategy ? T('yourStrategy', { s: T('tr_' + me.traits.strategy), perk: T('perk_' + me.traits.strategy), weak: T('weak_' + me.traits.strategy) }) : T('yourStrategyNone')}</p>
      <button class="btn small" data-action="open-wartable">${I('sword')} ${T('warTable')}</button></div>${pacts}${props}${resume}
      ${cards ? `<div class="dip-grid">${cards}</div>` : `<p class="empty">${T('noContacts')}</p>`}`, 'wide');
  }

  // Kriegstabelle: Beziehungen aller bekannten Völker untereinander
  function openWarTable() {
    const s = UI.state, me = s.factions[0];
    const known = s.factions.filter(f => f.alive && (f.id === 0 || me.contacts.includes(f.id)));
    const cell = (a, b) => {
      if (a.id === b.id) return `<td class="wt-self"></td>`;
      const feud = G.isFeud(s, a.id, b.id), rel = feud ? 'feud' : s.diplo[a.id][b.id];
      return `<td><span class="rel rel-${rel}" ${tip(`${esc(a.name)} – ${esc(b.name)}: ${T('rel_' + rel)}`)}>${T('rel_' + rel)}</span></td>`;
    };
    openModal(`${modalHead(T('warTable'), 'sword')}<p class="lead">${T('warTableIntro')}</p>
      <div class="wt-wrap"><table class="table war-table"><thead><tr><th></th>${known.map(f => `<th><span class="dot" style="background:${f.color}"></span>${esc(f.name)}</th>`).join('')}</tr></thead>
      <tbody>${known.map(a => `<tr><th><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</th>${known.map(b => cell(a, b)).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="actions"><button class="btn" data-action="open-diplomacy">${I('back')} ${T('diplomacyTitle')}</button></div>`, 'wide');
  }

  const MSG_ICON = { msgSealGuard: 'ruin', msgSealGuardOther: 'ruin', msgSealGuardWin: 'wonder', msgSealGuardWon: 'ruin', msgSealGuardFail: 'sword', msgCharted: 'sensors', msgChartedOne: 'sensors', msgProbeFound: 'probe', msgPathDone: 'goal', msgStoryRace: 'ruin', msgSplinter: 'ruin', msgInterlude: 'ruin', msgTaskOpen: 'goal', msgTaskDone: 'goal', msgRumor: 'help', msgRumorDone: 'help', msgRumorRace: 'help', msgRumorGone: 'help', msgRelicSet: 'wonder', msgOmen: 'psi', msgContact: 'diplomacy', msgFleetArrived: 'fleet', msgWaypoint: 'fleet', msgRouteStopped: 'fleet', msgProbe: 'probe', msgProjectDone: 'planetary', msgDefected: 'psi', msgPlanetDefected: 'psi', msgHiddenFound: 'sensors', msgInvented: 'research', msgInterim: 'flask', msgLicense: 'credits', msgPatentLost: 'flask', msgPlagued: 'event', msgPlagueDone: 'event', msgAnchored: 'planetary', msgTerraformed: 'planets', msgExtended: 'planetary', msgColonized: 'planets', msgInvadeWin: 'troops', msgPlanetLost: 'troops', msgInvadeFail: 'troops', msgInvadeRepelled: 'shield', msgGroundLanded: 'troops', msgGroundLandedOwn: 'troops', msgGroundReinforced: 'troops', msgGroundRound: 'troops', msgGroundCut: 'troops', msgGroundRoundDef: 'troops', msgGroundEnded: 'troops', msgBombarded: 'weapons', msgDamaged: 'repair', msgDamagedPop: 'repair', msgRaidLost: 'weapons', msgRaidWon: 'weapons', msgTierUp: 'planets', msgColonizedFull: 'planets', msgRepaired: 'repair', msgBombardDone: 'weapons', msgEliminated: 'sword', msgWarDeclared: 'sword', msgBankrupt: 'credits', msgResearchDone: 'research', msgResearchRedirect: 'lock', msgDelivered: 'depot', msgReturned: 'depot', msgStoreFull: 'depot', msgBuilt: 'factory', msgShipBuilt: 'shipyard', msgCeasefireEnd: 'diplomacy', msgFocusUp: 'goal', msgFocusDown: 'goal', msgUnrest: 'morale', msgBattle: 'sword', msgMilestone: 'goal', msgRankUp: 'rank', msgPatMedal: 'patent', msgIntelThreat: 'sword', msgIntelColony: 'planets', msgIntelConquest: 'troops', msgIntelBattle: 'sword', msgIntelMoves: 'sensors', msgAllyJoined: 'diplomacy', msgAllyRefused: 'diplomacy', msgAllyBroke: 'diplomacy', msgAidJoined: 'diplomacy', msgPactVs: 'sword', msgPactFormed: 'sword', msgPactJoined: 'sword', msgPactJoinedVs: 'sword', msgPactEnd: 'diplomacy', msgPactEndVs: 'diplomacy' };
  // Belohnung in Worten: „20 Erz, 30 Credits“
  function rewardWords(r) { return Object.entries(r || {}).filter(([, v]) => v).map(([k, v]) => `${fmt(v)} ${k === 'research' ? T('rpShort') : T(k)}`).join(', '); }
  function messageText(s, m) {
    const p = Object.assign({}, m.params);
    if (p.branch) p.branch = T('t_' + p.branch);
    const yardMsg = m.key === 'msgBuilt' && p.building === 'shipyard';
    if (p.building) p.building = ST.bName(p.building, p.building === 'shipyard' ? p.level : 1);
    if (p.list) p.list = String(p.list).split(',').filter(Boolean).map(b => T('b_' + b)).join(', ');
    if (p.ship) p.ship = T('s_' + p.ship);
    if (p.wonder) p.wonder = T('w_' + p.wonder);
    if (p.reward) p.reward = T('rw_' + p.reward);
    if (p.event) p.event = T('ev_' + p.event);
    if (p.type) p.type = T('rel_' + p.type);
    if (p.name && String(p.name).startsWith('ms_')) p.name = T(p.name);
    if (p.rank) p.rank = T(p.rank);
    if (p.medal) p.medal = T(p.medal);
    if (p.project) p.project = T('pj_' + p.project);
    if (p.htask) p.htask = T('htN_' + p.htask);
    if (p.tier) p.tierN = T('tierName' + p.tier);
    for (const k of ['n', 'c']) if (typeof p[k] === 'number' && !Number.isInteger(p[k])) p[k] = fmt(p[k], 1);
    if (p.srcK) { p.src = discSrc(p.srcK, p.srcN); p.say = T('srcSay_' + p.srcK, { n: p.srcN || '' }); }
    if (p.pstep) p.pstep = T(p.pstep);
    if (m.pathStep && ST.Path) { const st = ST.Path.STEPS.find(x => x.id === m.pathStep); p.rw = st ? rewardWords(st.reward) : ''; }
    if (['msgInvented', 'msgInterim', 'msgLicense', 'msgPatentLost'].includes(m.key)) p.item = unlockName({ kind: p.kind, id: p.item });
    if (m.key === 'msgResearchRedirect') { p.from = T('t_' + p.from); p.to = T('t_' + p.to); p.need = String(p.need || '').split(',').filter(Boolean).map(x => { const [k, v] = x.split(':'); return T('t_' + k) + ' ' + v; }).join(', '); }
    if (p.mission) p.mission = T('misT_' + p.mission);
    if (p.opt) p.opt = T('chT_' + p.opt);
    if (m.key === 'msgChapter') p.title = T('loreT_' + p.n);
    if (m.key === 'msgSplinter' || m.key === 'msgInterlude') p.title = T('ilT_' + p.g);
    if (p.task) p.task = T('tsk_' + p.task);
    if (p.focus) p.focus = T('fc_' + p.focus);
    if (m.key === 'msgRumor') p.text = T('rum_' + p.kind + '_' + p.src, { sys: p.sys });
    if (m.key === 'msgRumorDone') p.outcome = T('rumOs_' + p.outcome);
    if (m.key === 'msgRelicSet') p.set = T('relSet_' + p.set);
    if (m.key === 'msgOmen') p.kind = T('omT_' + p.kind);
    if (m.key === 'msgSplinter' || m.key === 'msgChapter') { const by = m.params.by; p.howTxt = by != null && (by === m.fid || s.factions[m.fid] && s.factions[m.fid].contacts.includes(by)) ? howText(s, by === m.fid ? 0 : by, Object.assign({}, m.params, { planetId: m.planetId, sysId: m.sysId, fleet: by === m.fid ? m.params.fleet : '' })) : ''; if (p.howTxt) p.howTxt = ' ' + p.howTxt + '.'; }
    // Unbekannte Völker ausformulieren statt „?“; eigene Funde in der Wir-Form
    const unk = p.name === '?';
    if (m.key === 'msgStoryRace') { if (unk) p.name = T(p.what === 'dig' ? 'nsUnknownCap' : 'mlUnkDat'); p.whatTxt = T('race_' + p.what, p); }
    if (m.story && p.name != null) { p.Name = unk ? T('nsUnknownCap') : p.name; if (unk) p.name = T('nsUnknown'); }
    if (m.key === 'msgTaskDone' && m.params.late) return T(p.self ? 'msgTaskLateSelf' : 'msgTaskLate', p);
    if (m.story && p.self && ['msgChapter', 'msgSplinter', 'msgMissionDone', 'msgGuardianFail', 'msgChoice', 'msgTaskDone', 'msgRumorDone', 'msgRelicSet'].includes(m.key)) return T(m.key + 'Self', p);
    if (m.story && p.self) p.name = T('chrWe');
    if (m.key === 'msgTerraformed') { p.from = T('planetType_' + p.from); p.to = T('planetType_' + p.to); }
    if (m.key==='msgIntelThreat' && m.eta===0) return T('dfOrbit',p);
    if (yardMsg) return T('msgYardBuilt', p);
    return T(+(m.params || {}).n === 1 && ST.i18n.LANGS.de[m.key + 'One'] != null ? m.key + 'One' : m.key, p);
  }
  // Ungelesen: alles nach der zuletzt geöffneten Nachrichtenansicht
  function unreadCount(s) { const r = s.msgReadSeq || 0; return s.messages.filter(m => m.fid === 0 && (m.seq || 0) > r).length; }
  function msgItem(s, m, readSeq) {
    const isNew = (m.seq || 0) > readSeq;
    const target = m.key === 'msgIntelThreat' && m.sysId != null ? `<button class="btn small" data-action="df-open" data-id="${m.sysId}">${T('sm_defense')}</button>`
      : m.planetId != null ? `<button class="btn small" data-action="select-planet" data-id="${m.planetId}">${T('goTo')}</button>`
      : m.sysId != null ? `<button class="btn small" data-action="goto-sys" data-id="${m.sysId}">${T('goTo')}</button>` : '';
    return `<li class="msg ${m.key} ${isNew ? 'new' : ''}"><span class="msg-ico">${I(MSG_ICON[m.key] || 'info')}</span>
      <div class="grow">${esc(messageText(s, m))}<div class="sub">${T('turn')} ${m.turn}${isNew ? ` · <span class="new-tag">${T('newTag')}</span>` : ''}</div></div>
      ${m.reportId ? `<button class="btn small" data-action="show-report" data-id="${m.reportId}">${T('showReport')}</button>` : msgDetail(s, m) ? `<button class="btn small" data-action="msg-open" data-id="${m.seq}">${T('trShow')}</button>` : ''}${target}</li>`;
  }
  // Alle Meldungen in groß (aus der Glocke oder dem Lagezentrum)
  function openMessages() {
    const s = UI.state, readSeq = s.msgReadSeq || 0;
    const mine = s.messages.filter(m => m.fid === 0);
    const body = `<ul class="list msgs">${mine.slice().reverse().slice(0, 300).map(m => msgItem(s, m, readSeq)).join('') || `<li class="empty">${T('noMessages')}</li>`}</ul>`;
    openModal(`${modalHead(T('messagesTitle'), 'bell')}${body}`, 'wide');
    s.msgReadSeq = s.msgSeq || 0;
    renderTopbar();
  }
  // Was hat sich seit der letzten Runde verändert?
  function turnSummary(s) {
    const h = s.history; if (h.length < 2) return '';
    const a = h[h.length - 2].f[0], b = h[h.length - 1].f[0];
    if (!a || !b) return '';
    const d = (k, icon, label, dec) => { const v = b[k] - a[k]; return `<div class="sum ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${I(icon)}<span class="sub">${label}</span><b>${fmt(b[k], dec)}</b><small>${v > 0 ? '▲' : v < 0 ? '▼' : '•'} ${fmt(Math.abs(v), dec)}</small></div>`; };
    return `<div class="summary">${d('score', 'rank', T('stat_score'))}${d('pop', 'pop', T('pop'), 1)}${d('planets', 'planets', T('planets'))}${d('industry', 'industry', T('industry'), 1)}${d('research', 'research', T('research'), 1)}${d('fleet', 'sword', T('stat_fleet'))}</div>`;
  }

  function openStats(metric) { if (metric) UI.statMetric = metric; return UI.openDiplomacy('intel'); }
  // Geheimdienstbericht: Verlauf der bekannten Völker, mit unserem Platz je Wert
  function intelHtml(s, metric) {
    const metrics = ['score', 'pop', 'planets', 'industry', 'research', 'fleet', 'credits'];
    const me = s.factions[0], known = s.factions.filter(f => f.alive && (f.id === 0 || me.contacts.includes(f.id)));
    const last = s.history[s.history.length - 1];
    const val = f => (last && last.f[f.id] ? last.f[f.id][metric] : 0) || 0;
    const place = known.slice().sort((a, b) => val(b) - val(a)).findIndex(f => f.id === 0) + 1;
    return `<div class="intel-head">${I('sensors')}<div class="grow"><b>${T('intelTitle', { t: s.turn })}</b><div class="sub">${known.length > 1 ? T('intelLead', { n: known.length - 1, m: T('stat_' + metric), p: place, k: known.length }) : T('intelLeadNone')}</div></div></div>
      <div class="tabs">${metrics.map(k => `<button class="tab ${k === metric ? 'on' : ''}" data-action="stat" data-m="${k}">${T('stat_' + k)}</button>`).join('')}</div>
      <canvas id="stats-canvas" width="760" height="360"></canvas><p class="sub">${T('statsHint')}</p>`;
  }
  function drawChart(canvas, s, metric) {
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth || 760, H = 360;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const known = s.factions.filter(f => f.id === 0 || s.factions[0].contacts.includes(f.id));
    const hist = s.history;
    let maxV = 1;
    for (const row of hist) for (const f of known) { const v = row.f[f.id]; if (v) maxV = Math.max(maxV, v[metric]); }
    const pad = { l: 50, r: 150, t: 14, b: 28 };
    const x = i => pad.l + (hist.length > 1 ? i / (hist.length - 1) : 0) * (W - pad.l - pad.r);
    const y = v => H - pad.b - (v / maxV) * (H - pad.t - pad.b);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#7f8aa3'; ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i <= 4; i++) {
      const v = maxV * i / 4; const yy = y(v);
      ctx.beginPath(); ctx.moveTo(pad.l, yy); ctx.lineTo(W - pad.r, yy); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(fmt(v), pad.l - 6, yy + 4);
    }
    ctx.textAlign = 'center';
    const step = Math.max(1, Math.ceil(hist.length / 8));
    hist.forEach((row, i) => { if (i % step === 0) ctx.fillText(row.turn, x(i), H - 8); });
    const ends = [];
    for (const f of known) {
      ctx.strokeStyle = f.color; ctx.lineWidth = f.id === 0 ? 2.5 : 1.6; ctx.beginPath();
      let started = false, last = null;
      hist.forEach((row, i) => { const v = row.f[f.id]; if (!v) return; const px = x(i), py = y(v[metric]); if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py); last = { px, py, v: v[metric] }; });
      ctx.stroke();
      if (last) ends.push({ f, ...last });
    }
    ends.sort((a, b) => a.py - b.py);
    let prevY = -100;
    for (const e of ends) {
      const ly = Math.max(e.py, prevY + 15); prevY = ly;
      ctx.fillStyle = e.f.color; ctx.textAlign = 'left';
      ctx.fillText(`${e.f.name.slice(0, 18)}  ${fmt(e.v)}`, W - pad.r + 8, ly + 4);
    }
  }

  // ---------- Ausbau: alle Planeten × Gebäude, Stufe je Zelle ----------
  const BUILD_GROUPS = [
    { id: 'econ', icon: 'industry', b: ['farm', 'mine', 'factory', 'lab', 'depot', 'refinery', 'spaceport'] },
    { id: 'pop', icon: 'pop', b: ['habitat', 'arcology', 'genelab', 'weather', 'academy'] },
    { id: 'def', icon: 'defense', b: ['battery', 'shield', 'platform', 'barracks', 'radar', 'jammer', 'beacon'] },
    { id: 'fleet', icon: 'shipyard', b: ['shipyard', 'dock', 'jumpgate', 'forge'] },
  ];
  function buildMatrix(s, planets) {
    if (!planets.length) return `<p class="empty">${T('none')}</p>`;
    // Nur Gebäude, die du bauen kannst oder irgendwo schon hast
    const groups = BUILD_GROUPS.map(g => Object.assign({}, g, { b: g.b.filter(b => planets.some(p => G.bl(p, b) > 0 || G.queuedLevel(p, b) > 0 || G.buildingOption(s, p, b).reqOk)) })).filter(g => g.b.length);
    const qd = (p, b) => G.queuedLevel(p, b) - G.bl(p, b);
    const sum = (p, g) => g.b.reduce((a, b) => a + G.bl(p, b) / D.BUILDINGS[b].max, 0);
    const fill = p => p.pop / Math.max(0.1, G.maxPop(s, p));
    const srt = UI.buildSort || { key: 'pop', dir: -1 };
    const val = p => srt.key === 'name' ? p.name : srt.key === 'pop' ? fill(p) : srt.key.startsWith('g:') ? sum(p, groups.find(g => g.id === srt.key.slice(2)) || { b: [] }) : G.bl(p, srt.key) + qd(p, srt.key) * 0.5;
    const rows = planets.slice().sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * srt.dir || b.pop - a.pop; });
    const arrow = k => srt.key === k ? `<span class="sort-arr">${srt.dir > 0 ? '▲' : '▼'}</span>` : '';
    const head1 = `<tr class="grp"><th colspan="2"></th>${groups.map(g => `<th colspan="${g.b.length}" class="g-${g.id} sortable" data-action="build-sort" data-key="g:${g.id}" ${tip(T('bmSortGroup', { g: T('bmGroup_' + g.id) }))}>${I(g.icon)} ${T('bmGroup_' + g.id)}${arrow('g:' + g.id)}</th>`).join('')}</tr>`;
    const head2 = `<tr><th class="sortable pl-col" data-action="build-sort" data-key="name">${T('planet')}${arrow('name')}</th><th class="sortable" data-action="build-sort" data-key="pop" ${tip(T('bmPopTip'))}>${I('pop')}${arrow('pop')}</th>${groups.map(g => g.b.map((b, i) => `<th class="bcol g-${g.id} ${i === 0 ? 'gstart' : ''} sortable" data-action="build-sort" data-key="${b}" ${tip(`<b>${T('b_' + b)}</b><br>${T('bmSortTip')}`)}>${I(b)}${arrow(b)}</th>`).join('')).join('')}</tr>`;
    const body = rows.map(p => {
      const mp = G.maxPop(s, p), fr = fill(p);
      const iss = ST.Attention.of(s, p).filter(x => x.id !== 'idle');
      const cells = groups.map(g => g.b.map((b, i) => {
        const l = G.bl(p, b), q = qd(p, b), max = D.BUILDINGS[b].max;
        const o = G.buildingOption(s, p, b);
        const na = !l && !q && !o.reqOk;
        const t = na ? T('bmNotHere', { b: T('b_' + b) }) : T('bmCellTip', { b: ST.bName(b, l), l, max }) + (q ? '<br>' + T('bmQueued', { n: q }) : '') + (l < max && !q ? '<br>' + T('bmClick') : '');
        return `<td class="bcell ${i === 0 ? 'gstart' : ''} ${na ? 'na' : l >= max ? 'full' : l ? 'some' : 'zero'}" ${na ? '' : `data-action="select-planet" data-id="${p.id}" data-tab="build"`} ${tip(t)}>${na ? '' : `<span class="lv" style="--f:${l / max}">${l || '·'}</span>${q ? `<sup>+${q}</sup>` : ''}`}</td>`;
      }).join('')).join('');
      return `<tr><td class="pl-col clickable" data-action="select-planet" data-id="${p.id}"><div class="bm-pl"><canvas class="portrait mini" width="24" height="24" data-planet="${p.id}"></canvas><b class="ellipsis">${esc(p.name)}</b>${iss.length ? issueIcons(s, p, iss, 2) : ''}</div></td>
        <td class="popc" ${tip(T('bmPopCell', { n: fmt(p.pop, 1), m: fmt(mp, 1) }))}>${bar(fr, fr >= 0.95 ? 'warn' : '')}<small>${fmt(p.pop, 0)}/${fmt(mp, 0)}</small></td>${cells}</tr>`;
    }).join('');
    return `<p class="sub bm-hint">${I('info')} ${T('bmHint')}</p><div class="bm-wrap"><table class="table bm">${head1}${head2}${body}</table></div>`;
  }

  // ---------- Imperium: Flotten und Produktion auf einen Blick ----------
  // Schwerpunkte des Reichs: je Gruppe Stufe, Punkte, Rolle (Haupt-/Nebenschwerpunkt) und Boni je Stufe
  function focusRole(q) { return T(q.place === 0 ? 'focMain' : q.place === 1 ? 'focSecond' : 'focSide'); }
  function focusFxText(g, i) {
    const fx = D.FOCUS[g].fx;
    return Object.keys(fx).map(k => T('ffx_' + k, { n: k === 'morale' ? fx[k][i] : Math.round(fx[k][i] * 100) })).join(', ');
  }
  function focusPanel(s) {
    const fo = G.focusOf(s, 0), me = s.factions[0];
    const rows = D.FOCUS_ORDER.map(g => {
      const d = D.FOCUS[g], q = fo.groups[g];
      const pips = [0, 1, 2].map(i => `<span class="fpip ${i < q.step ? 'on' : i < q.cap ? '' : 'lock'}" ${i >= q.cap ? tip(T('focCapTip')) : ''}>${i >= q.cap ? I('lock') : i + 1}</span>`).join('');
      const nextPts = q.raw < 3 ? D.FOCUS_STEPS[q.raw] : null, prevPts = q.raw ? D.FOCUS_STEPS[q.raw - 1] : 0;
      const frac = nextPts ? Math.max(0, Math.min(1, (q.pts - prevPts) / (nextPts - prevPts))) : 1;
      const hint = q.raw > q.step ? T('focCapped', { n: q.cap + 1 }) : nextPts ? T('focToNext', { a: fmt(q.pts, 1), b: nextPts, n: q.raw + 1 }) : T('focMax');
      const fx = [0, 1, 2].map(i => `<li class="${i < q.step ? 'on' : i >= q.cap ? 'lock' : ''}"><b>${i + 1}</b><span>${focusFxText(g, i)}</span></li>`).join('');
      const chips = Object.keys(d.w).map(b => `<span class="fb-chip" ${tip(T('b_' + b) + ' · ' + T('focPerLevel', { n: d.w[b] }))}>${I(b)}<small>${d.w[b]}</small></span>`).join('')
        + (d.colony ? `<span class="fb-chip" ${tip(T('focPerColony', { n: d.colony }))}>${I('planets')}<small>${d.colony}</small></span>` : '');
      return `<div class="focus-row ${q.place === 0 ? 'main' : q.place === 1 ? 'second' : ''}" style="--fc:${d.color}">
        <div class="fr-ico">${I(d.icon)}</div>
        <div class="fr-main"><div class="fr-head"><b>${T('fc_' + g)}</b><span class="fr-role">${focusRole(q)}</span><span class="fpips">${pips}</span></div>
          <div class="sub">${T('fcd_' + g)}</div>${bar(frac)}<div class="sub fr-hint">${hint}</div><div class="fb-chips">${chips}</div></div>
        <ul class="fr-fx">${fx}</ul></div>`;
    }).join('');
    const rivals = s.factions.filter(o => o.id !== 0 && o.alive && me.contacts.includes(o.id)).map(o => {
      const r = G.focusOf(s, o.id); const q = r.groups[r.main];
      return `<span class="focus-rival" style="--c:${o.color}"><i></i>${esc(o.name)}: <b>${T('fc_' + r.main)} ${q.step}</b> · ${T('fc_' + r.second)} ${r.groups[r.second].step}</span>`;
    }).join('');
    return `<p class="sub focus-intro">${I('info')} ${T('focIntro', { a: D.FOCUS_STEPS[0], b: D.FOCUS_STEPS[1], c: D.FOCUS_STEPS[2] })}</p>
      <div class="focus-list">${rows}</div>${rivals ? `<div class="focus-rivals"><span class="sub">${T('focRivals')}</span>${rivals}</div>` : ''}`;
  }
  // Gebäudedetail: für welchen Schwerpunkt das Gebäude zählt
  function focusBuildingLine(b) {
    const g = D.FOCUS_ORDER.find(k => D.FOCUS[k].w[b]); if (!g) return '';
    return `<div class="why-box focus-why" style="--fc:${D.FOCUS[g].color}">${I('goal')}<div><b>${T('focCounts', { name: T('fc_' + g) })}</b><p>${T(D.FOCUS[g].w[b] === 1 ? 'focCountsTextOne' : 'focCountsText', { n: D.FOCUS[g].w[b], name: T('fc_' + g), fx: focusFxText(g, 0) })}</p></div></div>`;
  }
  function openEmpire(tab, manageId, initialFilter) {
    const s = UI.state;
    tab = tab || UI.empireTab || 'fleets'; UI.empireTab = tab;
    const fleets = s.fleets.filter(f => f.owner === 0).sort((a, b) => G.fleetPower(s, b) - G.fleetPower(s, a));
    const planets = s.planets.filter(p => p.owner === 0).sort((a, b) => b.pop - a.pop);
    const totalPow = fleets.reduce((a, f) => a + G.fleetPower(s, f), 0);
    const moving = fleets.filter(f => f.dest != null).length;
    const shipsQueued = planets.reduce((a, p) => a + p.queue.filter(q => q.kind === 'ship').length, 0);
    const idle = planets.filter(p => !G.laneHead(p, 0)).length;
    // Drei große Reiter, jeder mit Kurzinfo: so fällt sofort auf, dass man umschalten kann
    const attn = ST.Attention.all(s).length;
    // Fünf Reiter nebeneinander: Name und Kurzinfo einzeilig, große Zahl rechts, Beschreibung im Hinweis
    const card = (id, icon, title, desc, big, sub, warn) => `<button class="etab ${tab === id ? 'on' : ''}" data-action="empire-tab" data-tab="${id}" ${tip(`<b>${title}</b><br>${desc}`)}>
      <span class="etab-ico">${I(icon)}</span><span class="etab-txt"><b>${title}</b><small class="${warn ? 'neg' : ''}">${sub}</small></span>
      <span class="etab-num"><b>${big}</b></span></button>`;
    const head = `<div class="etabs">
      ${card('fleets', 'fleet', T('fleets'), T('etabFleetsDesc'), fleets.length, T('power') + ' ' + fmt(totalPow))}
      ${card('build', 'factory', T('empBuild'), T('etabBuildDesc'), planets.length, attn ? T('etabAttn', { n: attn }) : T('planets'), attn)}
      ${card('prod', 'industry', T('empProduction'), T('etabProdDesc'), shipsQueued, idle ? T('etabIdle', { n: idle }) : T('etabShipsQueued'), idle)}
      ${(() => { const fo = G.focusOf(s, 0), q = fo.groups[fo.main]; return card('focus', 'goal', T('etabFocus'), T('etabFocusDesc'), q.step, T('fc_' + fo.main)); })()}
      ${(() => { const n = G.patentKeys(s, 0).length, m = G.patentMedal(n); return card('patents', 'patent', T('empPatents'), T('etabPatDesc'), n, m ? T('pm_' + m) : T('pmNone')); })()}</div>`;
    let body;
    if (tab === 'fleets') {
      body = fleets.length ? `<div class="fo-bar"></div><table class="table emp fo-list"><thead><tr><th><input type="checkbox" id="fo-all" aria-label="${T('bpAll')}" ${tip(T('bpAll'))}></th><th>${T('fleet')}</th><th>${T('ships')}</th><th>${T('empWhere')}</th><th class="num">${T('speed')}</th><th class="num">${T('power')}</th><th></th></tr></thead><tbody>${fleets.map(fl => {
        const comp = D.SHIP_ORDER.filter(c => fl.ships[c]).map(c => `<span class="comp-chip" ${tip(T('s_' + c))}><canvas class="ship-ico" width="26" height="16" data-ship="${c}"></canvas>${fl.ships[c]}</span>`).join('');
        const where = fl.dest != null
          ? `${I('next')} ${esc(s.systems[fl.dest].name)} <span class="sub">· ${T('turnsLeft', { n: G.etaTurns(s, fl, s.systems[fl.dest]) })}${fl.waypoints?.length ? ' · +' + fl.waypoints.length : ''}</span>`
          : `${I('star')} ${esc(s.systems[fl.systemId].name)}`;
        return `<tr class="clickable" data-action="select-fleet" data-id="${fl.id}"><td><input class="fo-check" type="checkbox" aria-label="${esc(fl.name)}"></td><td><input class="fo-name" type="text" maxlength="30" aria-label="${T('rename')}" value="${esc(fl.name)}" ${tip(T('rename'))}> ${G.fleetArmed(fl) && G.fleetStars(fl) ? starsHtml(G.fleetStars(fl)) : ''}<div class="sub">${T('stance2_' + (fl.stance || 'attack'))}${G.fleetWear(fl) >= 40 ? ` · <span class="${G.fleetWear(fl) >= 70 ? 'neg' : 'warn'}">${I('repair')} ${G.fleetWear(fl)} %</span>` : ''}</div></td>
          <td><div class="comp-chips">${comp}</div></td><td class="where">${where}</td><td class="num">${fmt(G.fleetSpeed(s, fl))} ${T('ly')}</td><td class="num">${fmt(G.fleetPower(s, fl))}</td>
          <td><button class="btn small" data-action="goto-fleet" data-id="${fl.id}">${T('goTo')}</button></td></tr>`;
      }).join('')}</tbody></table><p class="empty fo-empty" hidden>${T('foEmpty')}</p>` : `<p class="empty">${T('none')}</p>`;
    } else if (tab === 'build') {
      body = buildMatrix(s, planets);
    } else if (tab === 'patents') {
      body = patentPanel(s);
    } else if (tab === 'focus') {
      body = focusPanel(s);
    } else {
      body = `<div class="bp-bar"></div><div class="bp-status pos" role="status"></div><div class="bp-editor" hidden></div><div class="gv-panel" hidden></div>
        <ul class="list bp-list">${planets.map(p => {
        const y = G.planetYield(s, p);
        let acc = 0;
        const items = p.queue.map(q => {
          acc += q.cost.ind - q.progress;
          const turns = Math.max(1, Math.ceil(acc / Math.max(0.1, y.industry)));
          return `<span class="q-pill ${q.kind}" ${tip(T('turnsLeft', { n: turns }))}>${q.kind === 'ship' ? `<canvas class="ship-ico" width="26" height="16" data-ship="${q.id}"></canvas>` : I(q.kind === 'wonder' ? 'wonder' : q.kind === 'dig' || q.kind === 'chamber' ? 'ruin' : q.kind === 'tier' ? 'planets' : q.id)}<span>${q.automated ? T('gvAuto') + ' · ' : ''}${esc(itemName(q))}</span><small>${turns} R.</small><i style="width:${q.progress / q.cost.ind * 100}%"></i></span>`;
        }).join('');
        return `<li class="bp-world"><label><input type="checkbox" aria-label="${esc(p.name)}" value="${p.id}"></label>
          <div class="row clickable" data-action="select-planet" data-id="${p.id}"><canvas class="portrait mini" width="30" height="30" data-planet="${p.id}"></canvas>
          <div class="emp-pl"><b class="ellipsis">${esc(p.name)}</b><div class="sub">${I('industry')}${fmt(y.industry, 1)} ${issueIcons(s, p, ST.Attention.of(s, p))}</div>${ST.Governor.badge(p)}</div>
          <div class="q-pills">${items || `<span class="q-chip warn">${I('info')} ${T('queueEmpty')}</span>`}</div></div></li>`;
      }).join('')}</ul>`;
    }
    const myF = UI.state.factions[0];
    openModal(`${modalHead(T('empireTitle'), 'fleet')}${turnSummary(s)}<p class="sub own-strat">${I('rank')} ${myF.traits && myF.traits.strategy ? T('yourStrategy', { s: T('tr_' + myF.traits.strategy), perk: T('perk_' + myF.traits.strategy), weak: T('weak_' + myF.traits.strategy) }) : T('yourStrategyNone')}</p>${head}<div class="etab-body">${body}</div>`, 'wide emp-modal' + (document.querySelector('#modal-root .emp-modal') ? ' noanim' : ''));
    if (tab === 'fleets') ST.FleetOrders.mount($('#modal-root .etab-body'), s, fleets, manageId);
    if (tab === 'prod') {
      ST.Tutorial?.used(s, 'production');
      ST.Plans.mount($('#modal-root .etab-body'), s, planets, manageId, initialFilter);
    }
    if (ST.Tutorial) { ST.Tutorial.flags.empire = true; ST.Tutorial.update(); }
  }

  // Patent-Sammlung: Medaillen oben, darunter jedes eigene Patent als gleich großes Kärtchen
  function medalHtml(tier, got, n) {
    const need = G.PATENT_MEDALS[tier - 1];
    return `<div class="pm-medal t${tier} ${got ? 'got' : ''}" ${tip(`<b>${T('pm_' + tier)}</b><br>${T('pmTip', { n: need, p: G.MEDAL_PTS[tier - 1] })}${got ? '' : '<br>' + T('pmLeft', { n: need - n })}`)}>
      <span class="pm-disc">${I('patent')}</span><b>${T('pm_' + tier)}</b><small>${got ? T('pmGot') : T('pmNeed', { n: need })}</small></div>`;
  }
  function patentPanel(s) {
    const f = s.factions[0], keys = G.patentKeys(s, 0), n = keys.length, m = G.patentMedal(n);
    const medals = [1, 2, 3].map(t => medalHtml(t, m >= t, n)).join('');
    const cards = keys.map(k => {
      const [kind, id] = k.split(':'), u = { kind, id }, lic = (f.licIn && f.licIn[k]) || 0;
      const kindT = T('kind' + kind.charAt(0).toUpperCase() + kind.slice(1));
      return `<div class="pat-card">${unlockIcon(u)}<div class="grow"><b class="ellipsis">${unlockName(u)}</b><small class="sub ellipsis">${kindT}${f.inv[k] != null ? ' · ' + T('pmSince', { n: f.inv[k] }) : ''}</small></div>
        <span class="pat-fx" ${tip(T('pmCardTip', { n: Math.round(G.PATENT_CUT * 100), c: fmt(lic) }))}><b>−${Math.round(G.PATENT_CUT * 100)} %</b><small>${lic ? '+' + fmt(lic) + ' ' + I('credits') : '&nbsp;'}</small></span></div>`;
    }).join('');
    const rivals = s.factions.filter(o => o.id && o.alive && f.contacts.includes(o.id)).map(o => ({ o, n: G.patentKeys(s, o.id).length })).sort((a, b) => b.n - a.n)
      .map(r => `<span class="focus-rival" style="--c:${r.o.color}"><i></i>${esc(r.o.name)}: <b>${r.n}</b></span>`).join('');
    return `<p class="sub focus-intro">${I('info')} ${T('pmIntro', { p: G.PATENT_PTS, n: Math.round(G.PATENT_CUT * 100) })}</p>
      <div class="pm-medals">${medals}<div class="pm-score"><b>+${fmt(G.patentScore(s, 0))}</b><small>${T('pmScore')}</small></div></div>
      ${n ? `<div class="pat-grid">${cards}</div>` : `<p class="empty">${T('pmEmpty')}</p>`}
      ${rivals ? `<div class="focus-rivals"><span class="sub">${T('pmRivals')}</span>${rivals}</div>` : ''}`;
  }
  // Neue Patent-Medaille: Szenenfenster mit allen bisherigen Medaillen
  function showPatentMedal(tier) {
    const s = UI.state, me = s.factions[0], n = G.patentKeys(s, 0).length;
    return seqPromise(res => {
      openModal(`<div class="event-modal moment-modal m-honor">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="230" data-scene="ev:medal" data-kind="pat" data-from="${tier}" data-color="${me.color}"></canvas>
          <div class="disc-badge m-badge">${T('pmBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('patent')} ${T('pmKicker', { n })}</div><h2>${T('pm_' + tier)}</h2></div></div></div>
        <p class="lead">${T('pmText_' + tier, { n, p: G.MEDAL_PTS[tier - 1] })}</p>
        <div class="arr-foot"><button class="btn" data-action="empire-tab" data-tab="patents">${I('patent')} ${T('pmOpen')}</button><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'event moment m-honor');
      UI.modalCleanup = res;
      ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare');
    });
  }
  // Einheitliches Aufgaben-Kärtchen: Symbol | Name und Ziel | Belohnung und Fortschritt | zwei Knopfplätze. Alle gleich hoch.
  function taskCard(o) {
    const pct = o.goal ? Math.round(100 * Math.min(1, o.cur / o.goal)) : 0;
    const showGoal = o.goalTxt && !o.done;
    const det = [showGoal ? '' : o.goalTxt, o.detail].filter(Boolean).join('<br>');
    const can = det || o.extra;
    return `<div class="tcard ${o.done ? 'done' : ''} ${can ? 'has-det' : ''} ${o.cls || ''}" ${can ? 'data-action="tc-open"' : ''}>
      <span class="tc-ico">${I(o.done ? 'check' : o.icon)}</span>
      <b class="tc-name">${o.name}</b>
      <span class="tc-prog">${o.noBar ? '' : `<span class="tc-bar ${o.barCls || ''}"><i style="width:${pct}%"></i></span>`}<span class="tc-num ${o.noBar ? 'wide' : ''}">${o.num != null ? o.num : o.done ? '' : `${fmt(o.cur)}/${fmt(o.goal)}`}</span></span>
      <span class="tc-rw" ${o.rwTip ? tip(o.rwTip) : ''}>${o.reward || ''}</span>
      <span class="tc-act">${!o.done && o.pin ? pinBtn(UI.state, o.pin) : o.act || '<span class="tc-gap"></span>'}</span>
      ${showGoal ? `<div class="tc-objective">${o.goalTxt}</div>` : ''}
      ${det || o.extra ? `<div class="tc-det sub"><span class="grow">${det}</span>${o.extra || ''}</div>` : ''}</div>`;
  }

  // ---------- Auftragsbuch: Geschichte, Nebenaufträge und Erfolge an einem Ort ----------
  const hasStory = s => !!(s.story && (s.story.briefed || s.story.chapters.length));
  function bookCounts(s) {
    const f = s.factions[0], H = ST.Home;
    const story = (hasStory(s) ? storyOpenCards(s).length : 0)
      + (ST.Ithran && s.ithran ? ST.Ithran.openTasks(s).length + s.ithran.rumors.filter(r => r.done == null && !r.expired).length : 0);
    const council = f.sky && H ? H.taskList(s, f).filter(t => t.done == null).length : 0;
    const side = council;
    ST.Progress.ensure(s);
    return { story, side, council, ms: s.progress.done.length, msN: ST.Progress.MILESTONES.length };
  }
  function openBook(tab) {
    const s = UI.state, story = hasStory(s);
    // 'main' (Knopf Aufträge): zuletzt offener Reiter, aber nie die Erfolge; die öffnet das Rangfeld
    if (tab === 'main') tab = (UI.bookTab !== 'goals' && UI.bookTab) || (story ? 'story' : 'side');
    tab = tab || UI.bookTab || (story ? 'story' : 'side');
    if (tab === 'story' && !story) tab = 'side';
    UI.bookTab = tab;
    const c = bookCounts(s);
    const btn = (id, icon, label, n, sub) => `<button class="tab bk-tab ${tab === id ? 'on' : ''}" data-action="book-tab" data-tab="${id}">${I(icon)}<span>${label}</span>${n ? `<b class="bk-n">${n}</b>` : sub ? `<small>${sub}</small>` : ''}</button>`;
    const tabs = `<div class="tabs bk-tabs">${story ? btn('story', 'ruin', T('bkStory'), c.story) : ''}${btn('side', 'goal', T('bkSide'), c.side)}${btn('goals', 'rank', T('bkGoals'), 0, `${c.ms}/${c.msN}`)}</div>`;
    const body = tab === 'story' ? chronicleHtml(s) : tab === 'side' ? sideHtml(s) : goalsHtml(s);
    openModal(`${modalHead(T('bkTitle'), 'goal')}${tabs}${body}`, 'wide chronicle-modal book-modal');
  }
  // Angeheftete Aufgabe: steht unten links statt des Pfads
  function pinBtn(s, key) {
    const on = s.factions[0].pin === key;
    return `<button class="btn small icon bk-pin ${on ? 'on' : ''}" data-action="book-pin" data-id="${key}" ${tip(T(on ? 'bkUnpinTip' : 'bkPinTip'))}>${I('pin')}</button>`;
  }
  function togglePin(key) {
    const f = UI.state.factions[0];
    f.pin = f.pin === key ? null : key;
    ST.Audio.sfx('click');
    openBook(UI.bookTab);
    ST.Tutorial && ST.Tutorial.update && ST.Tutorial.update();
  }
  // Was ist angeheftet und wie weit? null, wenn nichts (mehr) offen ist
  function pinInfo(s) {
    const f = s.factions[0], key = f.pin; if (!key) return null;
    const [k, id] = key.split(':');
    let r = null;
    if (k === 'ms') {
      ST.Progress.ensure(s);
      const m = ST.Progress.MILESTONES.find(x => x.id === id);
      if (m && !s.progress.done.includes(id)) { const [cur, goal] = m.p(s); r = { icon: m.icon, name: T('ms_' + id), cur: Math.min(cur, goal), goal, tab: 'goals', reward: m.reward }; }
    } else if (k === 'ht' && ST.Home && f.sky) {
      const t = ST.Home.taskList(s, f).find(x => x.id === id);
      if (t && t.done == null) r = { icon: t.icon, name: T('htN_' + id), cur: Math.min(t.have, t.need), goal: t.need, tab: 'side' };
    } else if (k === 'it' && s.ithran && ST.Ithran.openTasks(s).includes(id)) {
      const [a, b] = ST.Ithran.taskProgress(s, f, id);
      r = { icon: 'ruin', name: T('tsk_' + id), cur: Math.min(a, b), goal: b || 1, tab: 'story' };
    } else if (k === 'mis' && s.story && ST.Story.openMission(s) && ST.Story.openMission(s).id === id) {
      r = { icon: 'goal', name: T('misT_' + id), cur: 0, goal: 1, tab: 'story' };
    }
    if (!r) f.pin = null;
    return r;
  }
  function sideHtml(s) {
    const f = s.factions[0];
    const council = ST.HomeUI && f.sky && s.planets[f.home] && s.planets[f.home].owner === 0 ? ST.HomeUI.tasksBook(s) : '';
    if (!council) return `<p class="sub bk-empty">${T('bkSideEmpty')}</p>`;
    return `<div class="bk-grid bk-tasks"><div class="bk-col book-council">${council}</div></div>`;
  }
  function goalsHtml(s) {
    ST.Progress.ensure(s);
    const f = s.factions[0], rk = ST.Progress.rankInfo(s, 0);
    const extraGoal = s.settings.goal === 'conquest' && s.settings.supremacy;
    const ladder = ST.Progress.RANKS.map((v, i) => `<div class="rank-step ${i < rk.rank ? 'done' : i === rk.rank ? 'cur' : ''}" ${tip(`<b>${T('rank_' + i)}</b><br>` + T('tipRankStep', { n: v, b: Math.round(ST.Progress.RANK_BONUS * 100 * i) }))}>
      <span class="rs-ico">${I('rank')}</span><span class="rs-name">${T('rank_' + i)}</span><span class="sub">${fmt(v)}</span></div>`).join('');
    // offene Meilensteine zuerst, erreichte danach
    const msAll = ST.Progress.MILESTONES.map(m => ({ m, done: s.progress.done.includes(m.id), p: m.p(s) }));
    const ms = msAll.filter(x => !x.done).concat(msAll.filter(x => x.done)).map(({ m, done, p: [cur, goal] }) =>
      taskCard({ icon: m.icon, name: T('ms_' + m.id), goalTxt: '', cur: Math.min(cur, goal), goal, done, reward: rewardHtml(m.reward), pin: 'ms:' + m.id, cls: 'tc-ms' })).join('');
    const c = ST.Path && !ST.Path.finished(f) ? ST.Path.current(s, f) : null;
    const path = c ? `<h3>${I('next')} ${T('pathKicker')} <span class="count">${c.idx + 1} / ${c.n}</span></h3><div class="tc-list tc-grid">${taskCard({ icon: c.st.icon, name: ST.Tutorial.pathText(s,c.st.id,false), goalTxt: c.ready ? ST.Tutorial.pathText(s,c.st.id,true) : T('pathWait'), cur: c.cur, goal: c.goal, reward: rewardHtml(c.st.reward), cls: 'tc-path' })}</div>` : '';
    return `<div class="game-goal">${I('goal')}<div><b>${T('gameGoal')}: ${T(extraGoal ? 'supremacy' : 'goal_' + (s.settings.goal || 'standard'))}</b><div class="sub">${T(extraGoal ? 'supremacyRules' : 'goalDesc_' + (s.settings.goal || 'standard'))}${(s.settings.goal || 'standard') !== 'conquest' ? ' ' + T('goalTurnsLeft', { n: Math.max(0, s.settings.turnLimit - s.turn + 1) }) : ''}${s.settings.hidden ? ' · ' + T('hiddenPlanets') : ''} · ${T('difficulty')}: ${T(s.settings.difficulty)}</div>
      ${extraGoal ? `<div class="sub">${T('supremacyTarget', { n: s.planets.filter(p => p.owner === 0).length, need: G.supremacyTarget(s) })}</div>` : ''}
      ${s.supremacy ? `<b class="${s.supremacy.leader === 0 ? 'pos' : 'neg'}">${esc(supremacyText(s))}</b>` : ''}</div></div>
      <div class="rank-hero">${I('rank', 'big-rank')}<div class="grow"><div class="sub">${T('yourRank')}</div><h2>${T('rank_' + rk.rank)}</h2>${bar(rk.frac, 'gold')}
        <div class="sub">${rk.next ? T('toNextRank', { a: fmt(rk.score), b: fmt(rk.next), r: T('rank_' + (rk.rank + 1)) }) : T('maxRank')}</div></div>
        <div class="rank-bonus"><b>+${Math.round(ST.Progress.RANK_BONUS * 100 * rk.rank)}&nbsp;%</b><span class="sub">${T('rankBonus')}</span></div>
        <button class="btn small icon bk-help" ${tip(T('goalsIntro', { b: Math.round(ST.Progress.RANK_BONUS * 100) }))}>${I('help')}</button></div>
      <div class="rank-ladder">${ladder}</div>${path}
      <h3>${I('goal')} ${T('milestones')} <span class="count">${s.progress.done.length} / ${ST.Progress.MILESTONES.length}</span></h3>
      <div class="tc-list tc-grid">${ms}</div>`;
  }
  function openGoals() { return UI.openBook('goals'); }

  // Ordensverleihung: Orden schwingen herab, darunter die Meilensteine mit ihren Belohnungen
  function showHonors(rank, ms) {
    ms = ms || [];
    const me = UI.state.factions[0], isRank = rank != null, n = isRank ? 1 : Math.min(5, ms.length);
    const title = isRank ? T('rank_' + rank) : ms.length === 1 ? T('ms_' + ms[0].id) : T('honMany', { n: ms.length });
    const list = ms.map((m, i) => `<div class="hon-row" style="animation-delay:${0.6 + i * 0.35}s">${I(m.icon)}<b class="grow">${T('ms_' + m.id)}</b><span class="hon-rw">${rewardHtml(m.reward)}</span></div>`).join('');
    return seqPromise(res => {
      openModal(`<div class="event-modal moment-modal m-honor">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="230" data-scene="ev:medal" data-kind="${isRank ? 'rank' : 'ms'}" data-from="${n}" data-color="${me.color}"></canvas>
          <div class="disc-badge m-badge">${isRank ? T('honRankBadge') : T('honBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I(isRank ? 'rank' : 'goal')} ${isRank ? T('rankUpTitle') : T('honKicker')}</div><h2>${title}</h2></div></div></div>
        ${isRank ? `<p class="lead">${T('rankUpText', { b: Math.round(ST.Progress.RANK_BONUS * 100 * rank) })}</p>` : ''}
        ${list ? `${isRank ? `<h3>${T('honAlso')}</h3>` : ''}<div class="hon-list">${list}</div>` : ''}
        <div class="arr-foot"><span></span><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'event moment m-honor');
      UI.modalCleanup = res;
      ST.Audio.jingle(isRank ? 'rank' : 'milestone', true) || ST.Audio.sfx('fanfare');
    });
  }
  function showRankUp(rank) {
    return seqPromise(res => {
      const m = openModal(`<div class="celebrate">
        <div class="rays"></div>
        <canvas class="face advisor" width="110" height="126" data-species="human" data-color="#4da3ff" data-advisor="1"></canvas>
        <div class="sub">${T('rankUpTitle')}</div>
        <h1>${I('rank', 'big-rank')} ${T('rank_' + rank)}</h1>
        <p>${T('rankUpText', { b: Math.round(ST.Progress.RANK_BONUS * 100 * rank) })}</p>
        <div class="actions center"><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'celebrate-modal');
      UI.modalCleanup = res;
      ST.Audio.jingle('rank', true) || ST.Audio.sfx('fanfare');
    });
  }

  // Forschungsstufe erreicht: zeigen, was jetzt wo möglich ist
  function unlockWhere(s, u) {
    const mine = s.planets.filter(p => p.owner === 0);
    if (u.kind === 'building') return mine.filter(p => { const o = G.buildingOption(s, p, u.id); return o.reqOk && !o.maxed && !G.bl(p, u.id); });
    if (u.kind === 'ship') return mine.filter(p => G.bl(p, 'shipyard') && G.shipOption(s, p, u.id).reqOk);
    if (u.kind === 'project') return mine.filter(p => { const o = G.projectOption(s, p, u.id); return o.reqOk && o.possible; });
    if (u.kind === 'tech') return [];
    return s.planets.filter(p => p.owner == null && p.type === u.id && G.isExplored(s, 0, p.systemId));
  }
  function showUnlock(b, lv) {
    const s = UI.state;
    const f0 = s.factions[0];
    const list = unlocksAt(b, lv).filter(u => !u.also.length || u.also.every(([k, v]) => G.lvl(f0, k) >= v));
    return showUnlockCards(list, {
      badge: `<div class="unl-badge" style="--bc:${BRANCH_COL[b]}">${I(b)}<span>${lv}</span></div>`, kicker: T('researchDoneTitle'), title: `${T('t_' + b)} ${lv}`,
      effect: `<p class="unl-effect">${branchValue(b, lv - 1)} → <b>${branchValue(b, lv)}</b></p>`,
    });
  }
  // Neue Erfindungen, die ohne gleichzeitige Forschungsstufe entdeckt wurden
  function showInventions(items) {
    const list = items.map(([kind, id, patent, holder]) => ({ kind, id, also: [], patent, holder }));
    if (!list.length) return Promise.resolve();
    const s = UI.state, me = s.factions[0], u0 = list[0], h = invHome(G.invDef(u0.kind, u0.id).req);
    const home = s.planets.find(p => p.owner === 0 && p.home) || s.planets.find(p => p.owner === 0);
    UI.shownInv = UI.shownInv || new Set();
    const cards = list.map(u => {
      UI.shownInv.add(G.invKey(u.kind, u.id));
      const where = unlockWhere(s, u);
      const icon = u.kind === 'project' ? `<span class="proj-ico">${unlockIcon(u, true)}</span>` : u.kind === 'tech' ? unlockIcon(u, true) : u.kind === 'building' ? `<canvas class="scene unl-scene" width="76" height="76" data-scene="${u.id}" data-ptype="${(where[0] || home || {}).type || 'terran'}"></canvas>` : `<canvas class="ship-ico" width="76" height="46" data-ship="${u.id}"></canvas>`;
      const go = u.kind === 'tech' ? `<div class="sub pos">${I('check')} ${T('techActive')}</div>` : where.length ? `<div class="unl-where">${where.slice(0, 3).map(p => `<button class="btn small" data-action="unlock-go" data-id="${p.id}" data-tab="${u.kind === 'ship' ? 'ships' : 'build'}">${I('factory')} ${esc(p.name)}</button>`).join('')}${where.length > 3 ? `<span class="sub">+${where.length - 3}</span>` : ''}</div>` : `<div class="sub">${u.kind === 'ship' ? (D.SHIPS[u.id].forge ? T('needForge') : T('needShipyard')) : T('unlockNoneYet')}</div>`;
      const pat = u.patent === 'won' ? `<div class="pat-line won">${I('patent')} <b>${T('patentWon')}</b> ${T(u.kind === 'tech' ? 'patentWonTech' : 'patentWonTxt', { n: Math.round(G.PATENT_CUT * 100) })}</div>`
        : u.patent === 'lost' && s.factions[u.holder] ? `<div class="pat-line lost">${I('patent')} ${T('patentPaid', { name: esc(me.contacts.includes(u.holder) ? s.factions[u.holder].name : T('chrUnknown')), n: Math.round(G.licenseFee(u.kind, u.id) / 2) })}</div>` : '';
      return `<div class="unl-card">${icon}<div class="grow"><b>${unlockName(u)}</b> <span class="tag">${T(u.kind === 'building' ? 'kindBuilding' : u.kind === 'ship' ? 'kindShip' : u.kind === 'project' ? 'kindProject' : 'kindTech')}</span><p>${unlockWhy(u)}</p>${pat}${go}</div></div>`;
    }).join('');
    const next = G.labList(me).sort((a, b) => a.eta - b.eta).slice(0, 3);
    return seqPromise(res => {
      openModal(`<div class="event-modal moment-modal m-invent">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:lab" data-kind="${u0.kind}" data-cls="${u0.kind === 'ship' ? u0.id : ''}" data-from="${h.b}" data-extra="${BRANCH_COL[h.b]}" data-color="${me.color}"></canvas>
          <div class="disc-badge m-badge">${T('inventionKicker')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('flask')} ${T('inventionIntro')}</div><h2>${list.length === 1 ? unlockName(u0) : T('inventionMany', { n: list.length })}</h2></div></div></div>
        <div class="unl-list">${cards}</div>
        ${next.length ? `<div class="lab-announce small">${I('flask')}<div class="grow"><div class="sub">${T('labNext')}</div><b>${next.map(x => unlockName(x) + ' (' + labEta(x) + ')').join(', ')}</b></div></div>` : ''}
        <div class="arr-foot"><button class="btn" data-action="open-research">${I('research')} ${T('nextResearch')}</button><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'event moment m-invent');
      UI.modalCleanup = res;
      ST.Audio.jingle('research', true) || ST.Audio.sfx('research');
    });
  }
  // Zwischenbericht aus dem Labor: Halbzeit-Ergebnisse, verlorene Wettläufe und Lizenzeinnahmen in einem Fenster
  const INTERIM_KEY = { ship: 'interimShip', building: 'interimBuilding', tech: 'interimTech', project: 'interimProject' };
  function showLabReport(msgs) {
    const s = UI.state, me = s.factions[0];
    if (!msgs.length) return Promise.resolve();
    const nm = (kind, id) => unlockName({ kind, id });
    const chips = fx => fx.map(([k, n]) => `<span class="ev-chip good small">${I(k)}<b>+${fmt(n)}</b><small>${T(k)}</small></span>`).join('');
    const rows = msgs.map((m, i) => {
      const p = m.params, d = `style="animation-delay:${0.5 + i * 0.25}s"`;
      if (m.key === 'msgInterim') { const r = m.interim || { fx: [] }; const [sk, si] = r.spark ? r.spark.split(':') : [];
        return `<div class="lr-row" ${d}>${unlockIcon({ kind: p.kind, id: p.item })}<div class="grow"><b>${nm(p.kind, p.item)}</b><div class="sub">${T(INTERIM_KEY[p.kind] || 'interimTech')}</div>${r.spark ? `<div class="sub pos">${I('next')} ${T('interimSpark', { item: nm(sk, si) })}</div>` : ''}</div><div class="lr-chips">${chips(r.fx || [])}</div></div>`; }
      if (m.key === 'msgPatentLost') return `<div class="lr-row bad" ${d}>${I('patent')}<div class="grow"><b>${nm(p.kind, p.item)}</b><div class="sub">${T('patentLostTxt', { name: esc(p.name) })}</div></div></div>`;
      return `<div class="lr-row" ${d}>${I('credits')}<div class="grow"><b>${nm(p.kind, p.item)}</b><div class="sub">${T('licenseTxt', { name: esc(p.name) })}</div></div><div class="lr-chips">${chips([['credits', p.n]])}</div></div>`;
    }).join('');
    const first = msgs.find(m => m.key === 'msgInterim') || msgs[0], h = invHome(G.invDef(first.params.kind, first.params.item).req);
    return seqPromise(res => {
      openModal(`<div class="event-modal moment-modal m-labreport">
        <div class="event-stage"><canvas class="scene fit ev-scene" width="680" height="200" data-scene="ev:lab" data-tone="half" data-kind="${first.params.kind}" data-cls="${first.params.kind === 'ship' ? first.params.item : ''}" data-from="${h.b}" data-extra="${BRANCH_COL[h.b]}" data-color="${me.color}"></canvas>
          <div class="disc-badge m-badge">${T('labReportBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('flask')} ${T('labReportKicker')}</div><h2>${T('labReportTitle')}</h2></div></div></div>
        <div class="lr-list">${rows}</div>
        <div class="arr-foot"><button class="btn" data-action="open-research">${I('research')} ${T('labTitle')}</button><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'event moment m-labreport');
      UI.modalCleanup = res;
      ST.Audio.sfx('research');
    });
  }
  function showUnlockCards(list, head) {
    const s = UI.state, f0 = s.factions[0];
    const startNow = list.filter(u => u.kind !== 'planet' && G.inventionInfo(f0, u.kind, u.id).state === 'lab');
    UI.labAnnounced = UI.labAnnounced || new Set();
    startNow.forEach(u => UI.labAnnounced.add(G.invKey(u.kind, u.id)));
    UI.shownInv = UI.shownInv || new Set();
    const cards = list.map(u => {
      const ist = inventionState(f0, u);
      if (u.kind !== 'planet' && G.invented(f0, u.kind, u.id)) UI.shownInv.add(G.invKey(u.kind, u.id));
      const where = !ist || ist.cls === 'pos' ? unlockWhere(s, u) : [];
      const icon = u.kind === 'project' ? `<span class="proj-ico">${unlockIcon(u, true)}</span>` : u.kind === 'tech' ? unlockIcon(u, true) : u.kind === 'building' ? `<canvas class="scene unl-scene" width="76" height="76" data-scene="${u.id}" data-ptype="${(where[0] || s.planets[s.factions[0].home] || {}).type || 'terran'}"></canvas>`
        : u.kind === 'ship' ? `<canvas class="ship-ico" width="76" height="46" data-ship="${u.id}"></canvas>` : `<span class="pl-dot big pl-${u.id}"></span>`;
      let whereHtml;
      if (ist && ist.cls !== 'pos') whereHtml = `<div class="inv-st ${ist.cls}">${ist.txt}</div>`;
      else if (u.kind === 'tech') whereHtml = `<div class="sub pos">${I('check')} ${T('techActive')}</div>`;
      else if (u.kind === 'planet') whereHtml = where.length ? `<div class="sub">${I('planets')} ${T('unlockColonizable', { n: where.length })}</div><button class="btn small" data-action="goto-sys" data-id="${where[0].systemId}">${I('next')} ${esc(where[0].name)}</button>` : `<div class="sub">${T('unlockNoneYet')}</div>`;
      else whereHtml = where.length ? `<div class="sub">${I('planets')} ${T('unlockWhere')}</div><div class="unl-where">${where.slice(0, 3).map(p => `<button class="btn small" data-action="unlock-go" data-id="${p.id}" data-tab="${u.kind === 'ship' ? 'ships' : 'build'}">${I('factory')} ${esc(p.name)}</button>`).join('')}${where.length > 3 ? `<span class="sub">+${where.length - 3}</span>` : ''}</div>`
        : `<div class="sub">${u.kind === 'ship' ? (D.SHIPS[u.id].forge ? T('needForge') : T('needShipyard')) : T('unlockNoneYet')}</div>`;
      return `<div class="unl-card">${icon}<div class="grow"><b>${unlockName(u)}</b> <span class="tag">${T(u.kind === 'building' ? 'kindBuilding' : u.kind === 'ship' ? 'kindShip' : u.kind === 'project' ? 'kindProject' : u.kind === 'tech' ? 'kindTech' : 'kindPlanet')}</span><p>${unlockWhy(u)}</p>${whereHtml}</div></div>`;
    }).join('');
    return seqPromise(res => {
      openModal(`<div class="celebrate unlock">
        <div class="rays"></div>
        ${head.badge}
        <div class="sub">${head.kicker}</div>
        <h1>${head.title}</h1>
        ${head.effect}
        ${startNow.length ? `<div class="lab-announce">${I('flask')}<div class="grow"><b>${T('labStarts', { list: startNow.map(unlockName).join(', ') })}</b><div class="sub">${T(startNow.length > 1 ? 'labStartsHintMany' : 'labStartsHint')}</div></div></div>` : ''}
        ${list.length ? `<div class="section">${I('check')}<h3>${T('newlyUnlocked')}</h3></div><div class="unl-list">${cards}</div>` : ''}
        <div class="actions center"><button class="btn" data-action="open-research">${I('research')} ${T('nextResearch')}</button><button class="btn primary" data-action="close-modal">${T('continue')}</button></div></div>`, 'celebrate-modal unlock-modal');
      UI.modalCleanup = res;
      ST.Audio.jingle('research', true) || ST.Audio.sfx('research');
    });
  }

  // Unabhängig vom gespeicherten Zustand. Eine Warnung bleibt bis zum nächsten erfolgreichen Versuch.
  const failedAuto = new WeakSet();
  function autosave(s) {
    const ok = ST.Save.autosave(s);
    if (!ok && !failedAuto.has(s)) toast(T('autosaveFailed'), 'bad');
    if (ok) failedAuto.delete(s); else failedAuto.add(s);
    $('#btn-menu').classList.toggle('save-error', !ok);
    return ok;
  }

  function openMenu(failedSlot) {
    const s = UI.state;
    const problem = failedSlot ? (failedAuto.has(s) ? 'bothSavesFailed' : 'saveFailed')
      : failedAuto.has(s) ? 'autosaveFailed' : null;
    const vol = ST.Audio.A.vol;
    const slots = ST.Save.listSlots().map(sl => `<li class="row">
      <div class="grow ellipsis"><b>${T('slot', { n: sl.slot })}</b>
        <div class="sub ellipsis">${sl.meta ? `${esc(sl.meta.name || sl.meta.faction)} · ${T('turn')} ${sl.meta.turn} · ${new Date(sl.meta.date).toLocaleString(ST.i18n.lang === 'de' ? 'de-DE' : 'en-GB')}` : T('emptySlot')}</div></div>
      <button class="btn small fixed" data-action="save-slot" data-slot="${sl.slot}">${T('save')}</button>
      <button class="btn small fixed" data-action="load-slot" data-slot="${sl.slot}" ${sl.meta ? '' : 'disabled'}>${T('load')}</button></li>`).join('');
    const volRow = (k, label) => `<div class="slider-row"><label>${I('sound')}${label}</label><input type="range" min="0" max="100" value="${Math.round(vol[k] * 100)}" data-action="volume" data-k="${k}"><span class="val">${Math.round(vol[k] * 100)}&nbsp;%</span></div>`;
    openModal(`${modalHead(T('menuTitle'), 'menu')}
      <div class="menu-cols"><div>
        <div class="section">${I('messages')}<h3>${T('save')} / ${T('load')}</h3></div>
        ${problem ? `<p class="neg" role="alert">${T(problem, { n: failedSlot })}</p>
          <button class="btn" data-action="export">${T('exportSave')}</button>` : `<p class="sub">${T('autosaveInfo')}</p>`}
        <ul class="list">${slots}</ul>
        <div class="actions">${problem ? '' : `<button class="btn" data-action="export">${T('exportSave')}</button>`}
          <label class="btn">${T('importSave')}<input type="file" accept=".json,application/json" data-action="import" hidden></label></div>
      </div><div>
        <div class="section">${I('sound')}<h3>${T('audio')}</h3></div>
        ${volRow('master', T('volMaster'))}${volRow('music', T('volMusic'))}${volRow('sfx', T('volSfx'))}
        <div class="section">${I('menu')}<h3>${T('settings')}</h3></div>
        <label class="check"><input type="checkbox" data-action="always-auto" ${s.settings.autoCombat ? 'checked' : ''}> ${T('alwaysAuto')}</label>
        <label class="check"><input type="checkbox" data-action="tooltips" ${ST.Save.getPref('tooltips', true) ? 'checked' : ''}> ${T('showTooltips')}</label>
        <label class="check"><input type="checkbox" data-action="guide" ${ST.Save.getPref('guide', true) ? 'checked' : ''}> ${T('guidePref')}</label>
        <label class="check"><input type="checkbox" data-action="kade-tips" ${s.tutorial && !s.tutorial.tipsOff ? 'checked' : ''}> ${T('sitTips')}</label>
        <div class="slider-row"><label>${I('messages')}${T('newsModeLbl')}</label><select data-action="news-mode">${['show', 'breaking', 'center', 'simple', 'off'].map(k => `<option value="${k}" ${newsMode() === k ? 'selected' : ''}>${T('newsMode_' + k)}</option>`).join('')}</select></div>
        <label class="check"><input type="checkbox" data-action="news-auto" ${ST.Save.getPref('newsAuto', false) ? 'checked' : ''}> ${T('newsAuto')}</label>
        <div class="slider-row"><label>${T('language')}</label><select data-action="lang">
          <option value="de" ${ST.i18n.lang === 'de' ? 'selected' : ''}>Deutsch</option><option value="en" ${ST.i18n.lang === 'en' ? 'selected' : ''}>English</option></select></div>
        <div class="actions"><button class="btn" data-action="restart-tutorial">${I('help')} ${T('restartTutorial')}</button><button class="btn" data-action="about">${I('info')} ${T('tmAbout')}</button></div>
        <div class="section">${I('help')}<h3>${T('help')}</h3></div><div class="help">${T('helpText')}</div>
        <div class="actions"><button class="btn danger" data-action="quit">${T('quitToTitle')}</button></div>
      </div></div>`, 'wide');
  }

  // ---------- Über das Spiel: Version, Steuerung, Spielstände, Datenschutz ----------
  function openAbout() {
    const keys = [['kMap', 'kMapH'], ['kSel', 'kSelH'], ['kSys', 'kSysH'], ['kSend', 'kSendH'], ['kEnd', 'kEndH'], ['kWin', 'F, D, N, S'], ['kHome', 'H, I'], ['kEsc', 'kEscH']];
    const url = 'https://anotherkarsten.github.io/ascendis-glyph-crown/';
    openModal(`${modalHead(T('tmAbout'), 'info')}
      <div class="about">
        <p class="about-ver"><b>Ascendis: Glyph Crown</b> <span class="tag">${T('aboutVersion', { v: ST.VERSION || '?' })}</span></p>
        <p>${T('aboutIntro')}</p>
        <div class="section">${I('menu')}<h3>${T('aboutKeys')}</h3></div>
        <table class="about-keys">${keys.map(([a, b]) => `<tr><td>${T(a)}</td><td><kbd>${/^k[A-Z]/.test(b) ? T(b) : b}</kbd></td></tr>`).join('')}</table>
        <div class="section">${I('messages')}<h3>${T('aboutSaves')}</h3></div>
        <p>${T('aboutSavesText')}</p>
        <div class="section">${I('lock')}<h3>${T('aboutPrivacy')}</h3></div>
        <p>${T('aboutPrivacyText')}</p>
        <p class="sub">${I('globe')} ${T('aboutWeb')}: <a href="${url}" target="_blank" rel="noopener">${url.replace('https://', '')}</a></p>
      </div>
      <div class="actions"><button class="btn primary" data-action="close-modal">${T('continue')}</button></div>`, 'about-modal');
  }

  // ---------- Finale: Abspann mit Szene, Zeitraffer des Reichs, größten Momenten und Bilanz ----------
  function finaleHighlights(s) {
    const msgs = s.messages.filter(m => m.fid === 0 && !(m.key === 'msgChapter' && m.params.name === '?'));
    const fac = id => (id != null && s.factions[id] ? s.factions[id].color : null);
    const scene = {
      msgContact: m => ({ sc: 'contact', o: fac(m.other) }), msgWarDeclared: m => ({ sc: 'war', o: fac(m.other) }),
      msgInvadeWin: m => ({ sc: 'conquest', pl: m.planetId, o: fac(m.other) }), msgPlanetLost: m => ({ sc: 'lost', pl: m.planetId, o: fac(m.other) }),
      msgEliminated: m => ({ sc: 'eliminated', o: fac(m.other) }), msgTerraformed: m => ({ sc: 'terraform', pl: m.planetId }),
      msgChapter: m => ({ sc: 'lore', kind: m.chapter }), msgWonderBuilt: m => ({ sc: 'colony', pl: m.planetId }), msgColonized: m => ({ sc: 'colony', pl: m.planetId }),
      msgRankUp: () => ({ sc: 'medal', kind: 'rank' }),
    };
    const prio = ['msgEliminated', 'msgWonderBuilt', 'msgInvadeWin', 'msgContact', 'msgWarDeclared', 'msgChapter', 'msgPlanetLost', 'msgTerraformed', 'msgColonized', 'msgRankUp'];
    const pick = [];
    // je Art zuerst ein Moment, danach auffüllen; höchstens sechs, zeitlich geordnet
    for (const k of prio) { const m = msgs.find(x => x.key === k && !pick.includes(x)); if (m) pick.push(m); if (pick.length >= 6) break; }
    for (const k of prio) for (const m of msgs) { if (pick.length >= 6) break; if (m.key === k && !pick.includes(m) && pick.filter(x => x.key === k).length < 2) pick.push(m); }
    return pick.sort((a, b) => a.turn - b.turn || a.seq - b.seq).map(m => Object.assign({ m }, scene[m.key](m)));
  }
  // Zeitraffer: Systeme färben sich Runde für Runde in der Farbe ihres Besitzers
  function finaleMap(canvas, s) {
    const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth || 600, H = 220;
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    const rows = s.history.filter(r => r.o), xs = s.systems.map(y => y.x), ys = s.systems.map(y => y.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const sc = Math.min((W - 40) / Math.max(1, x1 - x0), (H - 40) / Math.max(1, y1 - y0));
    const px = x => 20 + (x - x0) * sc + ((W - 40) - (x1 - x0) * sc) / 2, py = y => 20 + (y - y0) * sc + ((H - 40) - (y1 - y0) * sc) / 2;
    const known = new Set(s.factions[0].explored);
    const DUR = Math.min(9000, 2500 + rows.length * 45), t0 = performance.now();
    const draw = now => {
      if (!canvas.isConnected) return;
      const k = Math.min(1, (now - t0) / DUR), row = rows[Math.min(rows.length - 1, Math.floor(k * rows.length))];
      ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, W, H);
      for (const sys of s.systems) {
        const cnt = {};
        if (row) for (const pid of sys.planets) { const c = row.o[pid]; if (c && c !== '.') cnt[c] = (cnt[c] || 0) + 1; }
        const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
        const f = top ? s.factions[top[0].charCodeAt(0) - 48] : null, mine = f && f.id === 0;
        const vis = known.has(sys.id) || mine, x = px(sys.x), y = py(sys.y);
        if (f && (vis || s.factions[0].contacts.includes(f.id))) {
          const rr = Math.max(mine ? 14 : 11, Math.min(26, sc * (mine ? 70 : 55))), g = ctx.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, f.color + (mine ? 'cc' : '88')); g.addColorStop(1, f.color + '00');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = vis ? '#dfe6f5' : '#5a6480'; ctx.beginPath(); ctx.arc(x, y, vis ? 1.8 : 1.3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = '#9fb0cf'; ctx.textAlign = 'left';
      ctx.fillText(row ? `${T('turn')} ${row.turn}` : '', 10, H - 10);
      if (row && row.f && row.f[0]) { ctx.textAlign = 'right'; ctx.fillStyle = s.factions[0].color; ctx.fillText(`${T('planets')}: ${row.f[0].planets}`, W - 10, H - 10); }
      if (k < 1) requestAnimationFrame(draw);
    };
    if (rows.length) requestAnimationFrame(draw);
    else { canvas.style.display = 'none'; }
    canvas.onclick = () => finaleMap(canvas, s);
  }
  function showGameOver() {
    const s = UI.state, o = s.over, me = s.factions[0];
    const win = o.result === 'victory';
    ST.Audio.jingle(win ? 'victory' : 'defeat', true);
    const home = s.planets[me.home] && s.planets[me.home].owner === 0 ? s.planets[me.home] : s.planets.filter(p => p.owner === 0).sort((a, b) => b.pop - a.pop)[0] || s.planets[me.home];
    const hl = finaleHighlights(s), st = s.stats || {};
    const planets = s.planets.filter(p => p.owner === 0).length, score = G.score(s, 0);
    const card = (h, i) => `<figure class="fin-card" style="animation-delay:${1.2 + i * 0.25}s">${h.sc === 'medal' ? `<div class="fin-medal">${I('rank')}</div>` : `<canvas class="scene fit ev-scene" width="220" height="104" data-scene="ev:${h.sc}" data-nofade="1" data-color="${me.color}" ${h.pl != null ? `data-planet="${h.pl}"` : ''} ${h.o ? `data-ocolor="${h.o}"` : ''} ${h.kind != null ? `data-kind="${h.kind}"` : ''}></canvas>`}
      <figcaption><span class="sub">${T('turn')} ${h.m.turn}</span>${esc(messageText(s, h.m))}</figcaption></figure>`;
    const fact = (icon, label, v, i) => `<div class="col-stat fin-stat" style="animation-delay:${2.6 + i * 0.15}s">${I(icon)}<span class="sub">${label}</span><b>${v}</b></div>`;
    const m = openModal(`<div class="gameover finale ${win ? 'win' : 'lose'}">
      <div class="event-stage"><canvas class="scene fit ev-scene" width="760" height="230" data-scene="ev:finale" data-kind="${win ? 'win' : 'lose'}" ${home ? `data-planet="${home.id}"` : ''} data-color="${me.color}" data-cls="${biggestShip(s, 0)}"></canvas>
        <div class="event-hero"><div class="grow"><div class="sub">${I(win ? 'rank' : 'sword')} ${T('finKicker', { n: s.turn })}</div><h1>${win ? T('gameOverWin') : T('gameOverLose')}</h1></div></div></div>
      <p class="lead">${o.reason === 'supremacy' ? esc(T('reason_supremacy', { who: s.factions[o.winner].name })) : T('reason_' + (o.reason || 'defeat'))}</p>
      <h3>${T('finTimelapse')}</h3><canvas class="fin-map" width="760" height="220" ${tip(T('finReplay'))}></canvas>
      ${hl.length ? `<h3>${T('finMoments')}</h3><div class="fin-gallery">${hl.map(card).join('')}</div>` : ''}
      <div class="col-stats fin-stats">${fact('rank', T('stat_score'), `<span data-count="${score}">0</span>`, 0)}${fact('goal', T('finRank'), T('rank_' + (me.rank || 0)), 1)}${fact('planets', T('planets'), planets, 2)}${fact('sword', T('finBattles'), st.battlesWon || 0, 3)}${fact('troops', T('finConquered'), st.conquered || 0, 4)}</div>
      <div class="actions center"><button class="btn" data-action="open-stats">${T('btnStats')}</button><button class="btn primary" data-action="quit-now">${T('quitToTitle')}</button></div></div>`, 'wide finale-modal');
    finaleMap(m.querySelector('.fin-map'), s);
    const b = m.querySelector('[data-count]'), t0 = performance.now() + 2600;
    const step = now => { if (!b.isConnected) return; const k = Math.max(0, Math.min(1, (now - t0) / 1400)); b.textContent = fmt(score * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---------- Galaktischer Kurier: Laufband mit Nachrichten anderer Völker und Lokalem ----------
  const NEWS_KEYS = { msgStoryRace: 'nwMystery', msgWonderOther: 'nwCulture', msgIntelConquest: 'nwWar', msgIntelBattle: 'nwWar', msgIntelColony: 'nwExpansion', msgCeasefireEnd: 'nwPolitics', msgEliminated: 'nwWar', msgChapter: 'nwMystery', msgSplinter: 'nwMystery', msgInterlude: 'nwMystery', msgTaskOpen: 'nwMystery', msgTaskDone: 'nwMystery', msgRumor: 'nwRumor', msgRumorDone: 'nwRumor', msgRumorRace: 'nwRumor', msgRumorGone: 'nwRumor', msgRelicSet: 'nwMystery', msgOmen: 'nwMystery' };
  function newsItems(s, msgs) {
    const items = [], me = s.factions[0], pick = a => a[Math.floor(Math.random() * a.length)];
    for (const m of msgs) {
      const cat = NEWS_KEYS[m.key]; if (!cat) continue;
      if ((m.key === 'msgChapter' || m.key === 'msgSplinter') && m.params.by === 0) continue;
      const sysId = m.sysId != null ? m.sysId : m.planetId != null ? s.planets[m.planetId].systemId : null;
      items.push({ cat, text: messageText(s, m), sysId, hot: m.key !== 'msgIntelColony' });
    }
    // Wenige echte Meldungen: das Laufband mit Lokalem und Gerüchten füllen (rein erzählerisch, ohne Spielwirkung)
    const known = s.factions.filter(f => f.alive && f.id && me.contacts.includes(f.id));
    const mine = s.planets.filter(p => p.owner === 0);
    const fill = [];
    if (known.length) {
      const top = known.concat([me]).sort((a, b) => G.score(s, b.id) - G.score(s, a.id))[0];
      fill.push({ cat: 'nwPolitics', text: top.id === 0 ? T('nwLeaderYou') : T('nwLeader', { name: esc(top.name) }) });
      const f = pick(known), st = s.diplo[0][f.id];
      fill.push({ cat: 'nwPolitics', text: T('nwRel_' + (st === 'war' ? 'war' : st === 'alliance' ? 'alliance' : st === 'peace' ? 'peace' : 'none'), { name: esc(f.name) }) });
    }
    if (mine.length) {
      const big = mine.slice().sort((a, b) => b.pop - a.pop)[0], p = pick(mine);
      fill.push({ cat: 'nwLocal', text: T('nwBigCity', { planet: esc(big.name), n: fmt(big.pop, 1) }), sysId: big.systemId });
      fill.push({ cat: 'nwLocal', text: T('nwFluff' + (1 + Math.floor(Math.random() * 8)), { planet: esc(p.name), n: 2 + Math.floor(Math.random() * 18) }), sysId: p.systemId });
      fill.push({ cat: 'nwEconomy', text: T(Math.random() < 0.5 ? 'nwMarketUp' : 'nwMarketDown', { res: T(pick(['ore', 'crystal', 'food'])), n: 2 + Math.floor(Math.random() * 14) }) });
    }
    fill.sort(() => Math.random() - 0.5);
    while (items.length < 4 && fill.length) items.push(fill.pop());
    return items.slice(0, 7);
  }
  function showNews(s, msgs) {
    let box = $('#news-ticker');
    if (newsMode() === 'off') { if (box) box.remove(); return; }
    const items = newsItems(s, msgs);
    if (!items.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'news-ticker'; $('#main').appendChild(box); }
    const html = items.map(it => `<span class="nw-item ${it.hot ? 'hot' : ''}" ${it.sysId != null ? `data-action="news-go" data-id="${it.sysId}"` : ''}><b class="nw-cat">${T(it.cat)}</b>${it.text}</span>`).join('<i class="nw-dot">◆</i>');
    const len = items.reduce((a, it) => a + it.text.length + 12, 0);
    box.innerHTML = `<div class="nw-label">${I('messages')}<span>${T('nwTitle')}</span><small>${T('turn')} ${s.turn}</small></div>
      <div class="nw-track"><div class="nw-run" style="animation-duration:${Math.max(18, len * 0.16)}s">${html}<i class="nw-dot">◆</i>${html}</div></div>
      <button class="nw-close" data-action="news-close" ${tip(T('nwClose'))}>✕</button>`;
    box.classList.remove('off'); void box.offsetWidth; box.classList.add('show');
  }

  // ---------- Galaktische Nachrichten: animierte Sendung mit Sprecher, Eilmeldungen mit eigenem Jingle ----------
  // Modus: 'show' (Sendung), 'simple' (nur Laufband), 'off'
  function newsMode() { const m = ST.Save.getPref('newsMode', null); return m || (ST.Save.getPref('news', true) ? 'show' : 'off'); }
  const SHOW_KEYS = { msgChapter: 'b', msgMissionDone: 'b', msgChoice: 'b', msgStoryRace: 'b', msgEliminated: 'b', msgTaskDone: 'n', msgRelicSet: 'n', msgGuardianFail: 'b', msgRumorRace: 'n', msgWonderOther: 'n', msgIntelConquest: 'n', msgPatentLost: 'n' };
  // Jede Meldung bekommt eine Schlagzeile und einen eigenen Nachrichtentext (wer, was, wo), nicht die Protokollzeile
  function broadcastItems(s, msgs) {
    const out = [], byName = n => { const f = s.factions.find(x => x.name === n); return f ? f.id : null; };
    for (const m of msgs) {
      const k = SHOW_KEYS[m.key]; if (!k) continue;
      const P = m.params || {};
      let by = P.by != null ? P.by : null;
      if (by == null && m.key !== 'msgEliminated') by = m.other != null ? m.other : P.name ? byName(P.name) : null;
      if (by === 0) continue;
      const known = by != null && s.factions[0].contacts.includes(by);
      const who = known ? esc(s.factions[by].name) : T('nsUnknown'), Who = known ? esc(s.factions[by].name) : T('nsUnknownCap');
      const q = Object.assign({}, P, { who, Who, sys: esc(P.sys || ''), where: esc(P.where || P.planet || ''), planet: esc(P.planet || '') });
      let what = '', key = m.key;
      if (m.key === 'msgChapter') { what = T('loreT_' + P.n); q.title = what; const h = howText(s, by, Object.assign({}, P, { planetId: m.planetId, sysId: m.sysId, fleet: '' })); q.how = h ? h + '.' : ''; q.gain = gainStory(s, s.story.chapters.find(x => x.n === P.n), Who); }
      else if (m.key === 'msgMissionDone') { what = T('misT_' + P.mission); q.mission = what; q.reward = T('nsMisR_' + P.mission); }
      else if (m.key === 'msgChoice') { what = T('chT_' + P.opt); q.opt = what; }
      else if (m.key === 'msgTaskDone') { what = T('tsk_' + P.task); q.task = what; q.reward = ST.Ithran.TASKS[P.task].reward.map(r => r.startsWith('relic:') ? T('rr_relic', { item: T('rel_' + r.slice(6)) }) : T('rr_' + r)).join(', '); }
      else if (m.key === 'msgRelicSet') { what = T('relSet_' + P.set); q.set = what; q.fx = relFxText(ST.Ithran.SETS[P.set].fx); }
      else if (m.key === 'msgWonderOther') { what = T('w_' + P.wonder); q.wonder = what; }
      else if (m.key === 'msgPatentLost') { what = unlockName({ kind: P.kind, id: P.item }); q.item = what; }
      else if (m.key === 'msgIntelConquest') { what = esc(P.planet); q.other = esc(P.other || ''); }
      else if (m.key === 'msgEliminated') q.name = esc(P.name);
      else if (m.key === 'msgStoryRace') key = 'msgStoryRace_' + P.what;
      const sysId = m.sysId != null ? m.sysId : m.planetId != null ? s.planets[m.planetId].systemId : null;
      const item = { breaking: k === 'b', key: m.key, head: T('nsH_' + key, q), text: T('nsB_' + key, q).replace(/\s{2,}/g, ' ').trim(), by: known ? by : null, what, sysId, race: m.key === 'msgStoryRace', chapter: m.key === 'msgChapter' ? P.n : null };
      // Gefecht am Wächter: Live-Bilder vom Kampf (Sieg oder abgewehrter Angriff)
      if (m.key === 'msgGuardianFail' || (m.key === 'msgMissionDone' && P.mission === 'guardian')) item.scene = { scene: 'guardian', kind: m.key === 'msgGuardianFail' ? 'lost' : 'won', color: by != null ? s.factions[by].color : '#9aa6bd' };
      out.push(item);
      // Dr. Varo ordnet wichtige Meldungen ein: was bedeutet das für uns, was können wir tun
      const adv = varoAdvice(s, m, by);
      if (adv) item.advice = adv;
    }
    out.sort((a, b) => b.breaking - a.breaking);
    return out.slice(0, 5);
  }
  // Was der Finder vor Ort zusätzlich geborgen hat, als kleine Geschichte
  function gainStory(s, c, Who) {
    if (!c) return '';
    if (c.src === 'mission') return '';
    const parts = [];
    if (c.rp) parts.push(T('nsGain_rp'));
    if (c.cr) parts.push(T('nsGain_cr'));
    if (c.credits) parts.push(T('nsGain_credits'));
    return parts.length ? T('nsGainLead', { Who, list: parts.join(T('nsAnd')) }) : '';
  }
  // Nächstes erreichbares Ziel für uns: freier Glyphenstein, eigene Ruine, offene Mission
  function nearestTarget(s) {
    const f = s.factions[0], st = s.story; if (!st) return null;
    const eta = sysId => { const sy = s.systems[sysId]; const fl = s.fleets.filter(x => x.owner === 0 && G.fleetShipCount(x) > 0); return fl.length ? Math.min(...fl.map(x => G.etaTurns(s, x, sy))) : null; };
    const mo = SY().openMission(s);
    if (mo) return { kind: mo.id === 'guardian' ? 'guardian' : 'mission', sysId: mo.sysId, sys: s.systems[mo.sysId].name, n: eta(mo.sysId), mission: T('misT_' + mo.id) };
    const sites = st.sites.filter(x => x.by == null && f.explored.includes(x.sysId)).map(x => ({ x, n: eta(x.sysId) })).filter(o => o.n != null).sort((a, b) => a.n - b.n);
    if (sites.length) return { kind: 'site', sysId: sites[0].x.sysId, sys: s.systems[sites[0].x.sysId].name, n: sites[0].n };
    const ruin = s.planets.find(p => p.owner === 0 && p.ruin && p.ruin.stage < 2);
    if (ruin) return { kind: ruin.queue.some(q => q.kind === 'dig') ? 'digging' : 'dig', sysId: ruin.systemId, planet: ruin.name };
    return null;
  }
  function varoAdvice(s, m, by) {
    const ADV = ['msgChapter', 'msgMissionDone', 'msgTaskDone', 'msgRelicSet', 'msgStoryRace', 'msgRumorRace'];
    if (!ADV.includes(m.key) || !s.story) return null;
    const rc = SY().race(s), me = rc.findIndex(x => x.fid === 0) + 1, P = m.params || {};
    const who = by != null && s.factions[0].contacts.includes(by) ? esc(s.factions[by].name) : T('nsUnknown');
    const lines = [];
    if (m.key === 'msgChapter') lines.push(T('advChapter', { who, rank: me, n: rc.length }));
    else if (m.key === 'msgMissionDone') lines.push(T('advMission', { who }));
    else if (m.key === 'msgTaskDone') { const open = ST.Ithran.openTasks(s); lines.push(open.length ? T('advTaskOpen', { list: open.map(id => '„' + T('tsk_' + id) + '“').join(', ') }) : T('advTaskNone')); }
    else if (m.key === 'msgRelicSet') lines.push(T('advRelic', { who }));
    else if (m.key === 'msgRumorRace') lines.push(T('advRumor', { sys: esc(P.sys) }));
    let sysId = m.sysId != null ? m.sysId : m.planetId != null ? s.planets[m.planetId].systemId : null;
    if (m.key === 'msgStoryRace' || m.key === 'msgRumorRace') {
      const fl = s.fleets.filter(x => x.owner === 0 && G.fleetShipCount(x) > 0), sy = sysId != null ? s.systems[sysId] : null;
      const n = sy && fl.length ? Math.min(...fl.map(x => G.etaTurns(s, x, sy))) : null;
      if (m.key === 'msgStoryRace' && P.what === 'dig') lines.push(T('advRaceDig'));
      else if (n != null) lines.push(n <= (P.n || 99) ? T('advRaceCan', { n }) : T('advRaceLate', { n }));
    } else {
      const t = nearestTarget(s);
      if (t) { lines.push(T('advT_' + t.kind, { sys: esc(t.sys || ''), planet: esc(t.planet || ''), n: t.n || '?', mission: t.mission || '' })); sysId = t.sysId; }
      else lines.push(T('advT_none'));
    }
    return { text: lines.join(' '), sysId };
  }
  // Nach einem Zug: Sendung zeigen, wenn es Eilmeldungen gibt oder genug Neues zusammenkam.
  // Modus 'breaking': nur Eilmeldungen als Sendung; 'center': alles nur als Zeile im Lagezentrum (mit Knopf zum Ansehen)
  function maybeBroadcast(s, msgs) {
    const mode = newsMode();
    if (mode !== 'show' && mode !== 'breaking' && mode !== 'center') return Promise.resolve();
    const all = broadcastItems(s, msgs);
    UI.newsPend = (UI.newsPend || []).concat(all.filter(x => !x.breaking)).slice(-4);
    const brk = all.filter(x => x.breaking);
    const due = UI.newsPend.length >= 2 && s.turn - (UI.newsShowTurn || -99) >= 6;
    if (!brk.length && !due) return Promise.resolve();
    // Ins Lagezentrum: alles (Modus center) oder die gesammelten Meldungen ohne Eilmeldung (Modus breaking)
    const toCenter = mode === 'center' || (mode === 'breaking' && !brk.length);
    const items = brk.concat(UI.newsPend).slice(0, 5); UI.newsPend = []; UI.newsShowTurn = s.turn;
    if (toCenter) { newsToCenter(items, brk.length > 0); return Promise.resolve(); }
    const shows = ST.Save.getPref('newsShows', 0) + 1; ST.Save.setPref('newsShows', shows);
    return showBroadcast(items, brk.length > 0).then(() => showVaroCall(items)).then(() => shows >= 2 && !ST.Save.getPref('newsAsked', false) ? askNewsMode() : null);
  }
  // Eine Zeile im Lagezentrum: Schlagzeile und Knopf, der die Sendung nachträglich zeigt
  function newsToCenter(items, breaking) {
    UI.newsCenter = { items, breaking };
    const text = items.length === 1 ? T('trNewsOne', { head: items[0].head.replace(/<[^>]+>/g, '') }) : T('trNews', { n: items.length, head: items[0].head.replace(/<[^>]+>/g, '') });
    const n = { text, kind: breaking ? 'gold' : '', icon: 'messages', act: { action: 'news-replay', id: '', icon: 'messages' } };
    if (UI.notes) UI.notes.push(n); else toast(text, n.kind, 'messages', n.act);
  }
  function replayNews() {
    const c = UI.newsCenter; if (!c || !c.items.length) return Promise.resolve();
    return showBroadcast(c.items, c.breaking);
  }
  // Nach der zweiten Sendung einmal fragen, wie die Nachrichten künftig erscheinen sollen
  function askNewsMode() {
    ST.Save.setPref('newsAsked', true);
    const opt = (k, icon) => `<button class="choice ${k === 'show' ? 'primary' : ''}" data-action="news-pick" data-mode="${k}">${I(icon)}<b>${T('nmAsk_' + k)}</b><span>${T('nmAskH_' + k)}</span></button>`;
    return seqPromise(res => {
      openModal(`<div class="modal-head"><h2>${I('messages')}${T('nsTitle')}</h2></div><p class="lead">${T('nmAskLead')}</p>
        <div class="choice-row nm-ask">${opt('show', 'messages')}${opt('breaking', 'event')}${opt('center', 'goal')}</div><p class="sub">${T('nmAskNote')}</p>`, 'nm-ask-modal');
      UI.modalCleanup = res;
    });
  }
  // Nach der Sendung: Dr. Varo meldet sich über die interne Leitung mit ihrer Einschätzung (nicht im öffentlichen Fernsehen)
  const vcText = (txt, first) => { const t = txt.replace(/^(Kommandant|Commander), (\S)/, (_, a, c) => c.toUpperCase()); return first ? T('vcHello') + ' ' + t : t; };
  function showVaroCall(items) {
    const adv = items.filter(x => x.advice && !['msgChapter', 'msgMissionDone', 'msgTaskDone', 'msgRelicSet'].includes(x.key)); if (!adv.length) return Promise.resolve();
    const varo = figure('varo', 170, 'data-talk="1" data-bare="1"');
    const steps = adv.map((it, k) => `${vframe({ bg: 'ev:vmbg', kind: 'office', person: varo, tag: `${I('messages')} ${T('vcAbout', { head: it.head })}`, sub: vcText(it.advice.text, !k), big: true })}
      ${it.advice.sysId != null ? `<div class="vc-map"><button class="btn" data-action="story-goto" data-id="${it.advice.sysId}">${I('star')} ${T('ctxMap')}: ${esc(UI.state.systems[it.advice.sysId].name)}</button></div>` : ''}`);
    const btns = steps.map((_, k) => k === steps.length - 1 ? T('continue') : `${I('next')} ${T('vcNext')}`);
    return seqPromise(res => {
      openModal(vmShell('vc-modal', T('vcTop'), T('varoName'), T('varoRoleFull'), btns[0], true), 'event moment story');
      const box = document.querySelector('#modal-root .vm-modal');
      const stop = vmPlayer(box, steps, btns);
      UI.modalCleanup = () => { stop(); res(); };
      ST.Audio.sfx('select');
    });
  }
  // Ablauf: Vorspann (Logo oder Unterbrechung), Begrüßung, Meldungen mit Schlagzeile und Sprechertext, Abspann
  function showBroadcast(items, breaking) {
    const s = UI.state; if (!items.length) return Promise.resolve();
    const body = items.slice();
    const seq = [{ intro: true, text: breaking ? T('nsHelloBreak') : T('nsHello', { turn: s.turn }) }].concat(body, [{ outro: true, text: T(breaking ? 'nsByeBreak' : 'nsBye') }]);
    const auto = ST.Save.getPref('newsAuto', false);
    let idx = 0, typer = null, timer = null, tStart = null;
    return seqPromise(res => {
      openModal(`<div class="news-show ${breaking ? 'breaking' : ''}">
        <div class="ns-studio"><div class="ns-rings"><i></i><i></i><i></i></div><div class="ns-logo">${I('messages')}<b>${T('nsTitle')}</b><small>${T('turn')} ${s.turn}</small><i class="ns-onair">${T('nsOnAir')}</i></div>
          <div class="ns-anchor">${figure('anchor', 190, 'data-talk="news" data-bare="1"')}<div class="ns-desk"><span>${T('nsTitle')}</span></div></div>
          <div class="ns-live"></div>
          <div class="ns-lower"><div class="ns-tag"></div><div class="ns-head"></div></div>
          <div class="ns-crawl"><span>${items.map(x => x.head).join('  ◆  ')}</span></div>
          <div class="ns-intro ${breaking ? 'brk' : ''}">${breaking ? `<div class="ns-flash"></div><div class="ns-brk-card"><b>${T('nsBreaking')}</b><span>${T('nsInterrupt')}</span></div>` : `<div class="ns-logo-big">${I('messages')}<b>${T('nsTitle')}</b><small>${T('nsSlogan')}</small></div>`}</div></div>
        <p class="ns-text"></p>
        <div class="ns-foot"><span class="ns-dots">${seq.map((_, i) => `<i data-i="${i}"></i>`).join('')}</span><span class="sub">${T('nsAnchor')}</span>
          <span><span class="ns-extra"></span><button class="btn" data-action="ns-skip">${T('nsSkip')}</button><button class="btn primary" data-action="ns-next">${I('next')} ${T('continue')}</button></span></div></div>`, 'news-modal');
      const root = document.querySelector('#modal-root .news-show');
      const finish = () => { clearInterval(typer); clearTimeout(timer); clearTimeout(tStart); UI.newsTalking = false; UI.nsNext = UI.nsSkip = null; ST.Audio.babbleStop(); ST.Audio.newsBed(false); ST.Audio.musicHold(false); };
      UI.modalCleanup = () => { finish(); res(); };
      const play = () => {
        const it = seq[idx];
        clearInterval(typer); clearTimeout(timer);
        root.classList.toggle('varo-on', !!it.varo);
        root.querySelectorAll('.ns-dots i').forEach((d, i) => d.classList.toggle('on', i <= idx));
        const tag = root.querySelector('.ns-tag'), head = root.querySelector('.ns-head'), live = root.querySelector('.ns-live'), extra = root.querySelector('.ns-extra');
        if (it.varo) {
          tag.innerHTML = `<b>${T('nsVaroTag')}</b>`; head.innerHTML = `<b>${T('nsVaroHead')}</b><small>${T('varoName')}</small>`;
          live.innerHTML = `<div class="ns-inset varo" style="--c:${s.factions[0].color}">${figure('varo', 92, 'data-talk="news"')}<div><b>${T('varoName')}</b><p>${T('varoRoleFull')}</p></div></div>`;
          extra.innerHTML = it.sysId != null ? `<button class="btn" data-action="story-goto" data-id="${it.sysId}">${I('star')} ${T('ctxMap')}</button>` : '';
        } else if (it.intro || it.outro) { tag.innerHTML = `<b>${T('nsTitle')}</b>`; head.innerHTML = it.intro ? `<b>${breaking ? T('nsBreaking') : T('nsTonight')}</b><small>${breaking ? '' : T('nsTopics', { n: items.length })}</small>` : `<b>${T('nsEnd')}</b>`; live.innerHTML = ''; extra.innerHTML = ''; }
        else {
          tag.innerHTML = it.breaking ? `<b class="brk">${T('nsBreakingShort')}</b>` : `<b>${T(it.race ? 'nsRace' : 'nsNews')}</b>`;
          head.innerHTML = `<b>${it.head}</b>${it.sysId != null ? `<small>${I('star')} ${esc(s.systems[it.sysId].name)}</small>` : ''}`;
          head.classList.remove('in'); void head.offsetWidth; head.classList.add('in');
          if (it.by != null) {
            const f = s.factions[it.by];
            live.innerHTML = `<div class="ns-inset ${it.race ? 'warn' : ''}" style="--c:${f.color}"><span class="live-wrap">${face(f, it.scene ? 60 : 92, 'fig')}<i class="live">${T('nwLive')}</i></span><div><b>${esc(f.name)}</b>${it.race ? `<p>${T('nsRaceHint')}</p>` : it.what ? `<p>„${boast(s, it.by, it.what)}“</p>` : `<p>${T('nsNoComment')}</p>`}</div></div>`;
          } else live.innerHTML = '';
          if (it.scene) live.insertAdjacentHTML('afterbegin', `<div class="ns-feed"><canvas class="scene fit ev-scene" width="280" height="84" data-scene="ev:${it.scene.scene}" data-kind="${it.scene.kind}" data-color="${it.scene.color}"></canvas><i class="live">${T('nwLive')}</i></div>`);
          extra.innerHTML = '';
          if (idx > 1) ST.Audio.sfx(it.breaking ? 'alarm' : 'select');
        }
        collectCanvases();
        const p = root.querySelector('.ns-text'); let i = 0; p.textContent = ''; UI.newsTalking = true;
        const txt = it.text, plain = txt.replace(/<[^>]+>/g, '');
        const done = () => { clearInterval(typer); p.innerHTML = txt; UI.newsTalking = false; if (auto) timer = setTimeout(next, 2500 + plain.length * 45); };
        // Der Sprecher spricht leise mit, etwa so lange, wie man zum Lesen braucht (Dr. Varo mit hellerer Stimme)
        ST.Audio.babble(Math.min(7, 1 + plain.length * 0.028), { pitch: it.varo ? 215 : 135 });
        typer = setInterval(() => { i += 4; p.textContent = plain.slice(0, i); if (i >= plain.length) done(); }, 22);
        UI.nsDone = done;
      };
      const next = () => { if (idx < seq.length - 1) { idx++; play(); } else closeModal(); };
      UI.nsNext = () => { if (UI.newsTalking) UI.nsDone(); else next(); };
      UI.nsSkip = () => closeModal();
      ST.Audio.musicHold(true);
      ST.Audio.jingle(breaking ? 'breaking' : 'news', true) || ST.Audio.sfx(breaking ? 'alarm' : 'select');
      ST.Audio.newsBed(true, breaking);
      // Vorspann: Logo oder rote Unterbrechung, dann übernimmt der Sprecher
      tStart = setTimeout(() => { if (!root.isConnected) return; root.querySelector('.ns-intro').classList.add('out'); play(); }, breaking ? 3400 : 2000);
    });
  }

  // ---------- Kommunikationszentrum: Post an den Kommandanten mit Absender, Betreff und Anhängen ----------
  // Schriftliche Story-Meldungen (fremde Funde, Aufträge, Gerüchte, Vorboten ...) kommen als Nachricht; eigene große Momente bleiben Fenster oder Videobotschaft.
  const MAIL_FROM = {
    varo: () => ({ face: figure('varo', 44), name: T('varoName'), role: T('mlRoleVaro') }),
    intel: () => ({ face: `<canvas class="face fig" width="44" height="51" data-species="human" data-seed="3" data-who="haas" data-color="#c97a6a"></canvas>`, name: T('mlIntelName'), role: T('mlIntelRole') }),
    solen: () => ({ face: `<canvas class="face fig" width="44" height="51" data-species="human" data-seed="4" data-who="solen" data-color="#6fa8dc"></canvas>`, name: T('mlSolenName'), role: T('mlSolenRole') }),
  };
  const strip = t => String(t || '').replace(/^(Kommandant|Commander), (\S)/, (_, a, c) => c.toUpperCase());
  function addMail(s, kind, ref, prio) {
    s.mail = s.mail || []; s.mailSeq = (s.mailSeq || 0) + 1;
    const m = { id: s.mailSeq, turn: s.turn, kind, ref, prio, read: false };
    s.mail.push(m); if (s.mail.length > 150) s.mail.splice(0, s.mail.length - 150);
    return m;
  }
  // Aus den Meldungen eines Zuges Post machen; gibt die neuen Nachrichten zurück
  function mailFromMsgs(s, msgs) {
    const out = [];
    for (const m of msgs) {
      const P = m.params || {};
      if (m.key === 'msgChapter' && P.by !== 0 && m.chapter) {
        const first = !s.story.sehtIntro; if (first) s.story.sehtIntro = s.turn;
        out.push(addMail(s, 'chapter', { n: m.chapter, by: P.by, first, adv: (varoAdvice(s, m, P.by) || {}).text || '' }, 2));
      } else if (m.key === 'msgTaskOpen') out.push(addMail(s, 'task', { id: m.task }, 2));
      else if (m.key === 'msgTaskDone' && P.by !== 0) out.push(addMail(s, 'taskOther', { id: m.task, by: P.by, late: P.late ? 1 : 0 }, P.late ? 2 : 1));
      else if (m.key === 'msgRumor') out.push(addMail(s, 'rumor', { rid: m.rumor }, 1));
      else if (m.key === 'msgRumorDone' && P.by !== 0) out.push(addMail(s, 'rumorOther', { rid: m.rumor, by: P.by }, 1));
      else if ((m.key === 'msgMissionDone' || m.key === 'msgGuardianFail') && P.by !== 0) out.push(addMail(s, 'mission', { id: m.mission, by: P.by, fail: m.key === 'msgGuardianFail', sys: P.sys, lost: P.lost, dmg: P.dmg }, 2));
      else if (m.key === 'msgOmen') out.push(addMail(s, 'omen', { kind: P.kind, n: P.n }, 2));
      else if (m.key === 'msgRelicSet' && P.by !== 0) out.push(addMail(s, 'relicSet', { set: m.relicSet || P.set, by: P.by }, 1));
    }
    // Echo eigener Kriegstaten: höchstens ein Brief je Runde, Mira Solen fasst zusammen, was die Gesandten sagen
    for (const r of (s.echo && s.echo[0]) || []) if (!r.mailed && Object.keys(r.v).length) {
      r.mailed = 1;
      const warn = echoWarn(s);
      out.push(addMail(s, 'echo', { t: r.t, deeds: r.deeds.slice(), v: Object.assign({}, r.v), warn }, G.calmCostOf(r) >= 40 || warn != null ? 2 : 1));
    }
    return out;
  }
  const mailUnread = s => (s.mail || []).filter(m => !m.read).length;
  // Droht ein Pakt gegen uns? Das Volk mit der größten Sorge, wenn sie schon spürbar ist und noch kein Pakt besteht
  function echoWarn(s) {
    if (G.pactAgainst(s, 0).length) return null;
    const list = s.factions.filter(f => f.alive && f.id && f.contacts.includes(0) && s.diplo[f.id][0] !== 'alliance').map(f => ({ id: f.id, t: G.threatOf(s, f.id, 0) })).sort((a, b) => b.t - a.t);
    return list[0] && list[0].t >= G.ECHO.pactNeed * 0.6 ? list[0].id : null;
  }
  // Stimmen der Gesandten: Gesicht, Satz nach Haltung des Volks, Änderung der Haltung
  function echoVoices(s, v, victim) {
    const rows = Object.entries(v).map(([id, d]) => [+id, d]).filter(([id]) => s.factions[id]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const top = rows.slice(0, 4), rest = rows.slice(4);
    const vName = victim != null ? esc(s.factions[victim].name) : '';
    const html = top.map(([id, d]) => {
      const f = s.factions[id], st = (f.traits && f.traits.stance) || 'defensive';
      return `<div class="echo-v ${d < 0 ? 'is-neg' : 'is-pos'}">${face(f, 40)}<div class="grow"><b>${esc(f.name)}</b><q>${T('echoQ_' + st + '_' + (d < 0 ? 'neg' : 'pos'), { name: vName })}</q></div><span class="echo-d" ${tip(T('tipEchoD'))}>${T('dpFx', { n: (d > 0 ? '+' : '−') + Math.abs(d) })}</span></div>`;
    }).join('');
    const more = rest.length ? `<div class="echo-more sub">${T('echoMore', { list: rest.map(([id, d]) => `${esc(s.factions[id].name)} ${d > 0 ? '+' : '−'}${Math.abs(d)}`).join(', ') })}</div>` : '';
    return `<div class="echo-voices">${html}${more}</div>`;
  }
  // Reiter oben im Kommunikationsfenster: Post (Briefe mit Anhängen) und Logbuch (Zugbericht)
  function commTabs() { return ''; }
  // Inhalt einer Nachricht: Absender, Betreff, Absätze, Anhänge
  function mailView(s, m) {
    const r = m.ref || {}, who = r.by != null ? (s.factions[0].contacts.includes(r.by) ? esc(s.factions[r.by].name) : T('nsUnknown')) : '';
    const Who = r.by != null && !s.factions[0].contacts.includes(r.by) ? T('nsUnknownCap') : who;
    let from = 'varo', subj = '', body = [], att = [], act = '';
    const map = sysId => sysId != null ? [{ k: 'map', sysId, label: T('mlAttMap', { sys: esc(s.systems[sysId].name) }) }] : [];
    if (m.kind === 'chapter') {
      const c = s.story.chapters.find(x => x.n === r.n) || {}, sysId = c.sysId != null ? c.sysId : c.planetId != null ? s.planets[c.planetId].systemId : null;
      subj = T('mlSubjChapter', { title: T('loreT_' + r.n) });
      const how = howText(s, r.by, c), whoD = s.factions[0].contacts.includes(r.by) ? who : T('mlUnkDat');
      body.push(T(how ? 'mlCh1' : 'mlCh1b', { who: whoD, How: esc(how) }));
      if (r.first) body.push(strip(T('sehtIntro')));
      body.push(T('mlChHook_' + r.n));
      const g = []; if (c.src !== 'mission') { if (c.rp) g.push(T('nsGain_rp')); if (c.cr) g.push(T('nsGain_cr')); if (c.credits) g.push(T('nsGain_credits')); }
      if (g.length) body.push(T('mlChGain', { list: g.join(T('nsAnd')) }));
      if (r.adv) body.push(strip(r.adv));
      att = [{ k: 'diary', n: r.n, label: T('mlAttDiary', { n: r.n }) }, { k: 'img', scene: 'lore', kind: r.n, label: T('mlAttImg') }, ...map(sysId)];
    } else if (m.kind === 'task') {
      const t = s.ithran.tasks[r.id] || {}, def = IT().TASKS[r.id];
      subj = T('mlSubjTask', { task: T('tsk_' + r.id) });
      body.push(T('tskM_' + r.id, taskP(s, r.id)), T('mlTask2'));
      att = [{ k: 'task', id: r.id, label: T('mlAttTask') }, ...map(t.sysId)];
    } else if (m.kind === 'taskOther') {
      subj = T('mlSubjTaskOther', { task: T('tsk_' + r.id) });
      const open = IT().openTasks(s);
      body.push(T(r.late ? 'mlTaskLate' : 'mlTaskOther', Object.assign(taskP(s, r.id), { Who, desc: T('tskD_' + r.id, taskP(s, r.id)) })), open.length ? T('mlTaskOpen', { list: open.map(id => '„' + T('tsk_' + id) + '“').join(', ') }) : T('mlTaskNone'));
    } else if (m.kind === 'rumor' || m.kind === 'rumorOther') {
      from = 'intel';
      const ru = s.ithran.rumors.find(x => x.id === r.rid) || {}, sys = ru.sysId != null ? esc(s.systems[ru.sysId].name) : '';
      subj = T(m.kind === 'rumor' ? 'mlSubjRumor' : 'mlSubjRumorOther', { sys });
      if (m.kind === 'rumor') {
        const c = IT().credibility(s, s.factions[0], ru), lv = c < 0.45 ? 0 : c < 0.65 ? 1 : 2;
        body.push(T('mlRumor1'), `<q>${T('rum_' + ru.kind + '_' + ru.src, { sys })}</q>`, T('mlRumor2', { p: Math.round(c * 100), lv: T('rumCred_' + lv), sys }));
      } else body.push(T('mlRumorOther', { Who, sys, outcome: T('rumOs_' + ru.outcome) }));
      att = map(ru.sysId);
    } else if (m.kind === 'mission') {
      const mi = s.story.missions[r.id] || {};
      subj = r.fail ? T('misFailOther', { name: who }) : T('misWonOther', { mission: T('misT_' + r.id), name: who });
      // Gefecht am Wächter: Oberst Haas berichtet, was der Lauschposten mitgehört hat
      if (r.id === 'guardian') { from = 'intel'; body.push(T(r.fail ? 'mlGrdFail' : 'mlGrdWon', { Who, who, sys: esc(r.sys || ''), lost: r.lost || 0, dmg: r.dmg || 0 })); }
      else body.push(T(r.fail ? 'mlMisFailIntro' : 'mlMisIntro'), r.fail ? T('misFailLead', { sys: esc(r.sys || ''), lost: r.lost, dmg: r.dmg }) : T('misLead_' + r.id) + ' ' + T('misOtherNote', { name: who }));
      const t = r.id === 'guardian' ? null : nearestTarget(s); if (t) body.push(T('advT_' + t.kind, { sys: esc(t.sys || ''), planet: esc(t.planet || ''), n: t.n || '?', mission: t.mission || '' }));
      att = [{ k: 'img', scene: r.id === 'beacon' ? 'beacon' : r.id === 'guardian' ? 'guardian' : 'lore', kind: r.id === 'guardian' ? (r.fail ? 'lost' : 'won') : r.id === 'archive' ? 9 : '', color: s.factions[r.by].color, label: T('mlAttImg') }, ...map(mi.sysId)];
    } else if (m.kind === 'omen') {
      const o = s.ithran.omen, turns = 3;
      subj = T('mlSubjOmen', { title: T('omT_' + r.kind) });
      body.push(T('omM_' + r.kind), T('omL_' + r.kind, { turns }), T('mlOmFx', { fx: T('omFx_' + r.kind, { turns, n: fmt((o && o.lost) || r.n || 0, 1) }) }), T('mlOmNote'));
      att = [{ k: 'img', scene: 'omen', kind: r.kind, label: T('mlAttImg') }];
    } else if (m.kind === 'echo') {
      from = 'solen';
      const ds = r.deeds || [], d0 = ds[0] || {}, many = ds.length > 1, vals = Object.values(r.v || {});
      const P = x => ({ planet: esc(x.pl || ''), name: x.v != null && s.factions[x.v] ? esc(s.factions[x.v].name) : '' });
      subj = many ? T('mlSubjEchoMany', { n: ds.length }) : T('mlSubjEcho_' + d0.k, P(d0));
      body.push(many ? T('mlEcho1Many', { list: ds.map(x => T('echoDeed_' + x.k, P(x))).join(', ') }) : T('mlEcho1_' + d0.k, P(d0)));
      body.push(echoVoices(s, r.v || {}, d0.v));
      const neg = vals.filter(d => d < 0).length, pos = vals.filter(d => d > 0).length;
      body.push(T(neg && pos ? 'mlEcho2mix' : neg ? 'mlEcho2neg' : 'mlEcho2pos', P(d0)));
      if (r.warn != null && s.factions[r.warn]) body.push(T('mlEchoWarn', { name: esc(s.factions[r.warn].name) }));
      const rec = ((s.echo && s.echo[0]) || []).find(x => x.t === r.t), c = rec ? G.calmCostOf(rec) : 0;
      if (rec && rec.calmed) body.push(T('mlEchoCalmed'));
      else if (rec && c && G.echoOpen(s, 0).includes(rec)) {
        const ok = s.factions[0].credits >= c;
        body.push(T('mlEchoCalm', { left: rec.t + G.ECHO.calmTurns - s.turn + 1 }));
        act = `<button class="btn" data-action="echo-calm" data-id="${m.id}" ${ok ? '' : 'disabled'} ${tip(T('tipEchoCalm', { c: fmt(c), left: rec.t + G.ECHO.calmTurns - s.turn + 1 }) + (ok ? '' : '<br>' + T('tooExpensive')))}>${I('credits')} ${T('echoCalmBtn', { c: fmt(c) })}</button>`;
      } else if (neg) body.push(T('mlEchoLate'));
    } else if (m.kind === 'relicSet') {
      subj = T('mlSubjRelic', { set: T('relSet_' + r.set) });
      body.push(T('mlRelic', { Who, set: T('relSet_' + r.set) }), T('mlRelic2'));
    }
    return { from: MAIL_FROM[from](), subj, body, att, act };
  }
  function mailAttHtml(s, a) {
    if (a.k === 'diary') return `<div class="ml-doc">${voiceBox(figure('seht', 64), T('sehtName'), T('sehtRole', { n: a.n }), T('lore_' + a.n), 'diary')}</div>`;
    if (a.k === 'img') return `<div class="ml-img"><canvas class="scene fit ev-scene" width="560" height="200" data-scene="ev:${a.scene}" data-kind="${a.kind}" data-from="0/0" data-color="${a.color || s.factions[0].color}"></canvas></div>`;
    if (a.k === 'task') return `<div class="ml-doc">${taskBox(s, a.id, false)}</div>`;
    return '';
  }
  const ATT_ICON = { diary: 'ruin', img: 'image', task: 'goal', map: 'star' };
  // Gelesene Post wandert nach 5 Runden von selbst ins Archiv
  const archived = (s, m) => m.read && s.turn - (m.readTurn != null ? m.readTurn : m.turn) >= 5;
  const markRead = (s, m) => { if (!m.read) { m.read = true; m.readTurn = s.turn; } };
  function commHtml(s, sel) {
    const all = (s.mail || []).slice().reverse(), arch = !!UI.commArch;
    const list = all.filter(m => archived(s, m) === arch), nArch = all.filter(m => archived(s, m)).length, nIn = all.length - nArch;
    const bar = `<div class="ml-bar"><div class="ml-seg"><button class="${arch ? '' : 'on'}" data-action="mail-arch" data-id="0">${I('mail')} ${T('mlInbox')} <small>${nIn}</small></button><button class="${arch ? 'on' : ''}" data-action="mail-arch" data-id="1">${I('depot')} ${T('mlArchive')} <small>${nArch}</small></button></div>
      <button class="btn small" data-action="mail-allread" ${mailUnread(s) ? '' : 'disabled'}>${I('check')} ${T('mlAllRead')}</button></div>`;
    if (!list.length) return `${modalHead(T('mlTitle'), 'mail')}${commTabs(s, 'post')}${bar}<p class="sub">${T(arch ? 'mlArchEmpty' : 'mlEmpty')}</p>`;
    const cur = list.find(m => m.id === sel) || list[0]; markRead(s, cur); UI.commSel = cur.id;
    const v = mailView(s, cur);
    const rows = list.map(m => { const mv = mailView(s, m); return `<button class="ml-row ${m.id === cur.id ? 'on' : ''} ${m.read ? '' : 'unread'} ${m.prio > 1 ? 'imp' : ''}" data-action="mail-open" data-id="${m.id}">
      <span class="ml-dot"></span><span class="grow"><b class="ellipsis">${m.prio > 1 ? `<span class="ml-urg">${T('mlUrgent')}</span>` : ''}${mv.subj}</b><small class="ellipsis">${mv.from.name} · ${T('turn')} ${m.turn}</small></span>${mv.att.length ? I('clip') : ''}</button>`; }).join('');
    const atts = v.att.map((a, i) => a.k === 'map' ? `<button class="ml-att" data-action="story-goto" data-id="${a.sysId}">${I('star')} ${a.label}</button>` : `<button class="ml-att" data-action="mail-att" data-id="${i}">${I(ATT_ICON[a.k])} ${a.label}</button>`).join('');
    return `${modalHead(T('mlTitle'), 'mail')}${commTabs(s, 'post')}${bar}
      <div class="ml-wrap"><div class="ml-list">${rows}</div>
        <div class="ml-read"><div class="ml-head">${v.from.face}<div class="grow"><div class="ml-from"><b>${v.from.name}</b><small>${v.from.role}</small></div>
          <div class="ml-meta"><span>${T('mlTo')}</span> · <span>${T('turn')} ${cur.turn}</span> · <span class="ml-sec">${I('lock')} ${T('mlSecure')}</span></div></div></div>
          <h3 class="ml-subj">${v.subj}</h3>
          <div class="ml-body"><p>${T('mlHello')}</p>${v.body.map(p => p.startsWith('<div') ? p : `<p>${p}</p>`).join('')}${v.act ? `<div class="ml-act">${v.act}</div>` : ''}<p class="ml-sig">${v.from.name}<br><small>${v.from.role}</small></p></div>
          ${atts ? `<div class="ml-atts"><small>${T('mlAtts', { n: v.att.length })}</small>${atts}</div>` : ''}<div class="ml-view"></div></div></div>`;
  }
  const urgentMail = s => (s.mail || []).filter(m => !m.read && m.prio > 1);
  // Eingehende wichtige Nachricht: Banner mit Absender und Betreff, Signalton, Öffnen oder Später
  function mailBanner(list) {
    const s = UI.state; if (!list.length) return Promise.resolve();
    const m = list[list.length - 1], v = mailView(s, m), more = list.length - 1;
    return seqPromise(res => {
      openModal(`<div class="mail-banner"><div class="mb-glow"></div><div class="mb-top"><span class="mb-live">${I('mail')} ${T('mbIncoming')}</span><span class="mb-urg">${T('mlUrgent')}</span></div>
        <div class="mb-body">${v.from.face.replace(/width="44" height="51"/, 'width="72" height="83"').replace(/width="44" height="50"/, 'width="72" height="83"')}<div class="grow"><small>${v.from.name} · ${v.from.role}</small><b>${v.subj}</b>${more ? `<span class="sub">${T('mbMore', { n: more })}</span>` : ''}</div></div>
        <div class="mb-foot"><button class="btn" data-action="close-modal">${T('mbLater')}</button><button class="btn primary" data-action="mail-banner-open" data-id="${m.id}">${I('mail')} ${T('mbOpen')}</button></div></div>`, 'banner');
      UI.modalCleanup = () => { const go = UI.bannerOpen; UI.bannerOpen = null; renderTopbar(); if (go != null) openComm(go, true).then(res); else res(); };
      collectCanvases(); ST.Audio.sfx('incoming');
    });
  }
  // Zugende mit ungelesener dringender Post: nachfragen
  function urgentGate() {
    const s = UI.state, list = urgentMail(s); if (!list.length) return Promise.resolve('go');
    return new Promise(res => {
      let choice = 'stay';
      openModal(`${modalHead(T('ugTitle'), 'mail')}<p>${T('ugText', { n: list.length })}</p><ul class="ug-list">${list.map(m => `<li>${I('mail')} <b>${mailView(s, m).subj}</b></li>`).join('')}</ul>
        <div class="actions"><button class="btn" data-action="urgent-go">${T('ugGo')}</button><button class="btn primary" data-action="urgent-read">${I('mail')} ${T('ugRead')}</button></div>`);
      UI.urgentPick = c => { choice = c; closeModal(); };
      UI.modalCleanup = () => { UI.urgentPick = null; if (choice === 'read') openComm(list[list.length - 1].id, true).then(() => res('read')); else res(choice); };
      ST.Audio.sfx('incoming');
    });
  }
  function openComm(sel, auto) {
    const s = UI.state; UI.commArch = false;
    return new Promise(res => {
      openModal(`<div class="comm-modal">${commHtml(s, sel)}</div>`, 'wide');
      UI.modalCleanup = () => { UI.commSel = null; renderTopbar(); res(); };
      // erster Anhang (Dokument) gleich geöffnet, wenn die Nachricht automatisch aufging
      if (auto) mailAtt(0, true);
      collectCanvases(); renderTopbar();
      ST.Audio.sfx('select');
    });
  }
  function mailArch(on) { UI.commArch = !!+on; mailOpen(null); }
  function mailAllRead() { const s = UI.state; (s.mail || []).forEach(m => markRead(s, m)); mailOpen(UI.commSel); }
  function mailOpen(id) {
    const s = UI.state, box = document.querySelector('#modal-root .comm-modal'); if (!box) return;
    box.innerHTML = commHtml(s, id); collectCanvases(); renderTopbar(); ST.Audio.sfx('select');
  }
  function mailAtt(i, quiet) {
    const s = UI.state, box = document.querySelector('#modal-root .comm-modal'); if (!box) return;
    const list = (s.mail || []).slice().reverse(), cur = list.find(m => m.id === UI.commSel) || list[0]; if (!cur) return;
    const a = mailView(s, cur).att[i]; if (!a || a.k === 'map') return;
    box.querySelectorAll('.ml-att').forEach((b, k) => b.classList.toggle('on', k === i));
    const v = box.querySelector('.ml-view'); v.innerHTML = mailAttHtml(s, a); v.classList.remove('in'); void v.offsetWidth; v.classList.add('in');
    collectCanvases(); if (!quiet) ST.Audio.sfx('select');
  }
  // ---------- Tooltips ----------
  function setupTooltips() {
    const box = document.createElement('div'); box.id = 'tip'; document.body.appendChild(box);
    let cur = null;
    document.addEventListener('mouseover', e => {
      const iconBtn = null;
      const el = iconBtn || (e.target.closest && e.target.closest('[data-tip]'));
      if (el === cur) return;
      cur = el;
      const label = iconBtn ? `<b>${esc(iconBtn.textContent.trim())}</b>` : '';
      const tipTxt = el && el.dataset.tip && ST.Save.getPref('tooltips', true) ? el.dataset.tip : '';
      // Der Hinweis gehört jetzt dieser Stelle, nicht mehr der Karte: sonst blendet ihn die nächste
      // Mausbewegung als „Kartenhinweis“ wieder aus und es bleibt nur das Fragezeichen am Zeiger.
      delete box.dataset.map;
      if (!el || (!label && !tipTxt)) { box.classList.remove('show'); return; }
      box.innerHTML = label && tipTxt ? `${label}<br>${tipTxt}` : label || tipTxt; box.classList.add('show');
      placeTip(e.clientX, e.clientY);
    });
    // Planetenzeile unter der Maus leuchtet in der kleinen Systemkarte daneben auf
    let hlRow = null;
    document.addEventListener('mouseover', e => {
      const row = e.target.closest ? e.target.closest('[data-hl]') : null;
      if (row === hlRow) return;
      const clear = r => { const m = r && r.closest('.arr-row'); const c = m && m.querySelector('canvas.sysmap'); if (c) delete c.dataset.hl; };
      clear(hlRow); hlRow = row;
      const m = row && row.closest('.arr-row'), c = m && m.querySelector('canvas.sysmap');
      if (c) c.dataset.hl = row.dataset.hl;
    });
    const placeTip = (cx, cy) => {
      const r = box.getBoundingClientRect();
      let x = cx + 14, y = cy + 16;
      if (x + r.width > window.innerWidth - 8) x = cx - r.width - 14;
      if (y + r.height > window.innerHeight - 8) y = cy - r.height - 12;
      box.style.left = x + 'px'; box.style.top = y + 'px';
    };
    document.addEventListener('mousemove', e => { if (box.classList.contains('show') && !box.dataset.map) placeTip(e.clientX, e.clientY); });
    // Touch: ein Tippen zeigt den Hinweis, das nächste Tippen irgendwo schließt ihn; nach 5 s geht er von selbst
    let tipTimer = null;
    document.addEventListener('touchstart', () => { box.classList.remove('show'); delete box.dataset.map; cur = null; clearTimeout(tipTimer); }, { passive: true, capture: true });
    document.addEventListener('touchend', () => { clearTimeout(tipTimer); tipTimer = setTimeout(() => { box.classList.remove('show'); cur = null; }, 5000); }, { passive: true, capture: true });
    // Ohne Hilfetexte (Einstellungen) zeigt der Zeiger auch kein Fragezeichen
    const tipsPref = () => document.body.classList.toggle('no-tips', !ST.Save.getPref('tooltips', true));
    tipsPref(); UI.tipsPref = tipsPref;
    UI.tipBox = box;
  }
  function mapTip(html, x, y) {
    const box = UI.tipBox; if (!box) return;
    if (!html) { if (box.dataset.map) { box.classList.remove('show'); delete box.dataset.map; } return; }
    box.innerHTML = html; box.dataset.map = '1'; box.classList.add('show');
    const r = box.getBoundingClientRect();
    let px = x + 18, py = y + 18;
    if (px + r.width > window.innerWidth - 8) px = x - r.width - 18;
    if (py + r.height > window.innerHeight - 8) py = y - r.height - 12;
    box.style.left = px + 'px'; box.style.top = py + 'px';
  }
  function storyTip(s, sys) {
    if (!ST.Story) return '';
    const site = ST.Story.siteAt(s, sys.id), mis = ST.Story.missionAt(s, sys.id), out = [];
    if (mis) out.push(`<div class="tip-story">${mis.done != null ? T('tipMissionDone', { mission: T('misT_' + mis.id), name: whoName(s, mis.by) }) : T('tipMission', { mission: T('misT_' + mis.id) })}</div>`);
    if (site) out.push(`<div class="tip-story">${site.by == null ? T('tipSite') : T('tipSiteTaken', { name: whoName(s, site.by) })}</div>`);
    if (ST.Ithran && s.ithran) {
      const e = ST.Ithran.echoAt(s, sys.id), r = ST.Ithran.rumorAt(s, sys.id);
      if (e && e.by == null) out.push(`<div class="tip-story">${ST.Ithran.nextSplinter(s) ? T('tipEcho') : T('tipEchoQuiet')}</div>`);
      if (r) { const c = ST.Ithran.credibility(s, s.factions[0], r); out.push(`<div class="tip-story">${T('tipRumor', { text: T('rum_' + r.kind + '_' + r.src, { sys: esc(sys.name) }) })}<br>${T('rumCred')}: ${Math.round(c * 100)} %</div>`); }
    }
    return out.join('');
  }
  function systemTipHtml(s, sys) {
    const known = G.isExplored(s, 0, sys.id);
    const nearest = G.ownedSystems(s, 0).reduce((m, o) => Math.min(m, G.dist(o, sys)), 1e9);
    if (!known) return `<b>${T('unexplored')}</b><div class="sub">${T('star_' + sys.star)} · ${fmt(nearest)} ${T('ly')}</div><div>${T('unexploredTip')}</div>`;
    const pls = G.visiblePlanets(s, 0, sys);
    return `<b>${esc(sys.name)}</b><div class="sub">${T('star_' + sys.star)} · ${pls.length} ${T('planets')}</div>` +
      ST.StrategyMap.detail(s, sys.id) + storyTip(s, sys) + pls.map(p => `<div class="tip-row"><span>${p.owner === 0 && !p.queue.length ? '<span class="tip-attn">⚒</span> ' : ''}${p.ruin && p.ruin.stage < 3 ? '<span class="tip-ruin">◆</span> ' : ''}${esc(p.name)}</span><span class="sub">${T('planetType_' + p.type)}</span><span style="color:${p.owner != null ? s.factions[p.owner].color : '#8592ad'}">${p.owner != null ? esc(s.factions[p.owner].name) : (G.canColonize(s, 0, p) ? T('colonizable') : T('free'))}</span></div>`).join('') +
      `<div class="sub tip-foot">${ST.icon('planets')} ${T('svDblTip')}</div>`;
  }

  function refresh() { if (!UI.state) return; ST.Attention.invalidate(); renderTopbar(); if (ST.HomeUI) ST.HomeUI.applyMenus(UI.state); renderSide(); }
  // Obere Leiste passend machen: erst Beiwerk ausblenden, dann auf zwei Zeilen umbrechen; nie abschneiden oder überlappen.
  // Hängt davon ab, wie viele Menüpunkte schon da sind, darum hier statt nur per Bildschirmbreite.
  const TB_STEPS = ['', 'tb-1', 'tb-1 tb-2', 'tb-1 tb-2 tb-3', 'tb-wrap tb-1', 'tb-wrap tb-1 tb-2', 'tb-wrap tb-1 tb-2 tb-3', 'tb-wrap tb-1 tb-2 tb-3 tb-wrap-all'];
  function fitTopbar() {
    const tb = $('#topbar'), rb = $('#res-bar'); if (!tb || !rb || !tb.getClientRects().length) return;
    const over = () => rb.scrollWidth > rb.clientWidth + 1 || tb.scrollWidth > tb.clientWidth + 1;
    for (const step of TB_STEPS) {
      tb.classList.remove('tb-1', 'tb-2', 'tb-3', 'tb-wrap', 'tb-wrap-all');
      if (step) tb.classList.add(...step.split(' '));
      if (!over()) break;
    }
    document.documentElement.style.setProperty('--tb-h', tb.offsetHeight + 'px');
  }
  UI.fitTopbar = fitTopbar;
  window.addEventListener('resize', () => { if (UI.state) fitTopbar(); });

  ST.UI = Object.assign(UI, {
    $, esc, sideNav, issueLabel, finalPhaseNotes, toast, dismissToast, msgDetail, turnSummary, reportPlan, rewardWords, replayAct, damageBox, groundCard, discoverySpecial, toggleToastHist, setNoticeList, placeDock, updateTurnButton, renderTopbar, renderSide, refresh, openModal, closeModal, seqPromise, seqGate, seqRelease, seqClick, peekModal, unpeekModal, resetMapVisit, returnToMessage, modalHead, openResearch, openDiplomacy,
    canPlan, autosave, openMessages, turnReport, openStats, drawChart, openMenu, openAbout, showGameOver, showNews, maybeBroadcast, showBroadcast, replayNews, newsMode, showUnlock, showInventions, showLabReport, updateLabBits, labPanel, unlockName, showWonder, showEvent, showEventResult, playEvent, showArrivals, showDiscovery, fleetPickOf: fleetPick, pickLabels, showColony, showMoment, showLore, openLore, showChapter, pickChapter, showBriefing, showActTrailer, mailFromMsgs, mailBanner, urgentGate, openComm, mailArch, mailAllRead, mailOpen, mailAtt, mailUnread, showSplinter, showInterlude, showTask, showRumorDone, showOmen, showMission, showSealGuard, showGuardianAsk, pickGuardian, showChoice, showChoiceResult, openChronicle, openBook, pinInfo, togglePin, pinBtn, taskCard, factionChip, messageText, costHtml, openGoals, showRankUp, showHonors, openEmpire, openBuildingDetail, openShipDetail, openShipRegister,
    vmCall, vframe, replyBox, showPromoIntro, showPatentMedal, setupTooltips, mapTip, systemTipHtml, face, speciesOf, collectCanvases, tip, unreadCount, starsHtml, openWarTable, figure, voiceBox, eventFx, reqText,
  });
  // Fensterstapel: ein Fenster, das aus einem anderen geöffnet wird, legt sich darüber.
  // Escape oder ✕ schließen nur das oberste und zeigen wieder das darunterliegende.
  UI.previewEmbassy=previewEmbassy;
  UI.modalStack = [];
  const stacked = (name, fn) => (...args) => {
    saveMessage();
    const st = UI.modalStack, open = $('#modal-root').classList.contains('open');
    if (!open) st.length = 0;
    const idx = st.findIndex(e => e.name === name);
    if (idx >= 0) { st.length = idx + 1; st[idx].args = args; } else st.push({ name, args });
    UI.inStack = true;
    try { return fn(...args); } finally { UI.inStack = false; }
  };
  for (const n of ['openResearch', 'openDiplomacy', 'openMessages', 'openMenu', 'openEmpire', 'openBuildingDetail', 'openShipDetail', 'openShipRegister', 'openWarTable', 'openLore', 'openBook']) UI[n] = stacked(n, UI[n]);
  UI.reopenReport = html => { openModal(html, 'vb-modal'); UI.modalCleanup = UI.reportKeep; UI.reportKeep = null; };
  UI.closeTop = () => {
    const st = UI.modalStack;
    st.pop();
    const prev = st[st.length - 1];
    if (prev) { UI.backTo = null; UI[prev.name](...prev.args); ST.Audio && ST.Audio.sfx && ST.Audio.sfx('click'); }
    else closeModal();
  };
})();
