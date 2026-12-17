// Hinweise lesen dieselben Optionen wie die Auftragsknöpfe. Keine Reservierung, kein Auftrag.
(function () {
  const G = ST.Game, D = ST.DATA, H = ST.Home, T = (k,p) => ST.T(k,p);
  const number = n => ST.i18n.fmt(n, Number.isInteger(n) ? 0 : 1);
  function budget(s) {
    return {
      stock:s.factions[0], rate:G.factionTotals(s,0),
      cap:s.planets.reduce((n,p) => n + (p.owner === 0 ? G.storeCap(s,p) : 0), 0),
      arrivals:(s.factions[0].deliveries || []).slice().sort((a,b) => a.turn-b.turn),
      turn:s.turn
    };
  }
  // Nur Materialverfügbarkeit bei konstantem Ertrag, vor Transport zur Baustelle und Bau.
  function material(b, cost, k) {
    const need = cost[k] || 0, gap = Math.max(0, need - b.stock[k]);
    if (!gap) return { gap, turns:0 };
    if (need > b.cap) return { gap, turns:null, capacity:true };
    const rate = b.rate[k];
    let left = gap;
    for (const d of b.arrivals) {
      const dt = Math.max(1, d.turn - b.turn);
      if (rate > 0 && left <= dt * rate) return { gap, turns:Math.ceil(left / rate) };
      left -= d[k] || 0;
      if (left <= dt * rate) return { gap, turns:dt };
    }
    return { gap, turns:rate > 0 ? Math.ceil(left / rate) : null };
  }
  // Nur bei längerem Warten eine Alternative anbieten. Beide Rohstoffe müssen
  // früher reichen. Lagergrenzen, Lieferungen und Nahrung bleiben berücksichtigt.
  const LONG_WAIT = 10;
  function shortage(s,p,cost,b = budget(s)) {
    const keys = ['ore','crystal'];
    const needs = keys.map(k => ({k,...material(b,cost,k)})).filter(x => x.gap);
    if (!needs.length) return null;
    const cap = needs.find(x => x.capacity);
    if (cap) return {text:T('reqCap',{n:number(b.cap)}),target:'prod',key:cap.k};
    const slow = needs.sort((x,y) => (y.turns ?? Infinity) - (x.turns ?? Infinity))[0];
    const short = T('reqLack',{n:number(Math.ceil(slow.gap*10)/10),resource:T(slow.k)});
    const time = slow.turns == null ? '' : T('guideWait',{time:slow.turns===1 ? T('turnsOne') : T('turns',{n:slow.turns})})+' ';
    const result = {key:slow.k,turns:slow.turns,text:short+'. '+time,target:'prod'};
    if (slow.turns != null && slow.turns <= LONG_WAIT) return {...result,text:result.text.trim()};
    // Alle Karten einer geöffneten Liste nutzen dieselbe Vorschau.
    const options = (b.previews ||= new Map());
    if (!options.has(p.id)) options.set(p.id, miningPreview(s,p,b));
    const option = options.get(p.id);
    if (option) {
      const {n,rate}=option;
      const turns = Math.max(...keys.map(k => material({...b,rate},cost,k).turns ?? Infinity));
      if (turns < (slow.turns ?? Infinity))
        return {...result,target:'mine',percent:n,faster:turns,
          text:short+'. '+T(slow.turns == null ? 'guideStartMine' : 'guideMine',{n,now:slow.turns,then:turns})};
    }
    const queued = G.queuedLevel(p,'mine') > G.bl(p,'mine');
    const mineOption = G.buildingOption(s,p,'mine');
    if (p.alloc.mine>0 && (queued || (mineOption.reqOk && mineOption.affordable && !mineOption.maxed))) {
      result.target = queued ? 'queue' : 'building';
      result.key = 'mine';
      result.text += T(queued ? 'guideMineQueued' : 'guideDrill');
    } else result.text += T('guideProduction');
    return result;
  }

  function miningPreview(s,p,b) {
    const before = G.planetYield(s,p);
    const mine = Math.round(p.alloc.mine*100);
    for (let n=Math.min(95,mine+10); n>mine; n--) {
      const alloc = {...p.alloc};
      G.setAlloc(alloc,'mine',n/100);
      const after = G.planetYield(s,p,alloc);
      if (after.food < after.foodNeed) continue;
      const rate = {...b.rate};
      for (const k of ['ore','crystal']) rate[k] += after[k]-before[k];
      return {n,rate};
    }
    return null;
  }

  function link(next, label, id = '', key = '') {
    return `<button type="button" class="btn small" data-action="req-go" data-next="${next}" data-id="${id}" data-key="${key}">${label}</button>`;
  }
  const tech = k => link('tech', T('btnResearch') + ' · ' + T('t_' + k), '', k);
  function building(p,k) {
    // Die Einführung blendet noch nicht erforschte Bauten aus. Dort zuerst die Technik zeigen.
    const s = ST.UI?.state;
    if (s && ST.HomeUI && !ST.HomeUI.buildFilter(s,p,k)) {
      const o = G.buildingOption(s,p,k), f = s.factions[0];
      const branch = Object.keys(o.req || {}).find(x => G.lvl(f,x) < o.req[x]);
      if (branch) return tech(branch);
      if (o.req && !G.invented(f,'building',k)) return link('lab',T('btnResearch'));
    }
    return link('build',T('b_' + k),p.id,k);
  }
  function details(s,p,o,kind,b) {
    if (o.maxed || (o.reqOk && o.affordable)) return '';
    const f = b.stock, rows = [], missing = [];
    let action = '', turns = 0, note = '';
    function check(ok, text, next = '', short = text) {
      rows.push(`<li class="${ok ? 'pos' : 'warn'}">${ok ? '✓' : '–'} ${text}</li>`);
      if (!ok) { missing.push(short); if (!action) action = next; }
    }
    function level(name, now, need, next) {
      check(now >= need, name + ' ' + number(now) + ' / ' + number(need), next);
    }
    function research(k,n) { level(T('t_' + k),G.lvl(f,k),n,tech(k)); }
    function structure(pl,k,n) {
      const count = G.bl(pl,k), planned = count < n && G.queuedLevel(pl,k) >= n;
      level(T('b_' + k) + (planned ? ' · ' + T('reqQueued') : ''), count,n, building(pl,k));
    }
    const w = o.colonyWait, stage = H.STAGED[o.id];
    if (o.guardBlock) check(false,T('sgYardTip'),link('prod',T('planets')),T('sgYard'));
    if (w?.why === 'window' || (stage === 'launch' && !H.windowOpen(f) && !H.introduced(f,o.id))) {
      check(H.hasObservatory(s,f),T('b_radar'),building(p,'radar'));
      research('sensors', H.winSensors(f));
      level(T('reqCouncil'),H.tasksDone(f),H.RULE.tasks,link('tasks',T('reqCouncil')));
      if (H.windowReady(s,f)) check(false,T('reqNextTurn'));
    } else if (stage && !G.bl(p,o.id) && !H.introduced(f,o.id)) {
      check(false,T('stagedTip_' + stage),'',T('stagedShort_' + stage));
    }
    if (w?.why === 'port') structure(p,'spaceport',1);
    if (w?.why === 'pending') check(false,T('cwTip_pending'),link('fleets',T('fleets')),T('cwShort_pending'));
    if (w?.why === 'grow') check(false,T('cwTip_grow',{planet:ST.UI.esc(w.planet),pop:number(w.pop),need:w.need,name:w.name}),
      link('build',ST.UI.esc(w.planet),f.lastColony,'tier'),T('cwShort_grow'));
    for (const [k,n] of Object.entries(o.req || {})) research(k,n);
    if (o.req && G.reqMet(f,o.req)) check(G.invented(f,kind,o.id),T('reqLab'),link('lab',T('btnResearch')));
    if (o.yardNeed) structure(p,'shipyard',o.yardNeed);
    if (o.forgeMissing) structure(p,'forge',1);
    if (o.neutronOnly) structure(p,'lab',2);
    if (o.tierNeed) level(T('reqTier'),G.queuedTier(p),o.tierNeed,link('build',T('reqTier'),p.id,'tier'));
    if (o.popNeed) level(T('reqPop'),Math.floor(p.pop*10)/10,o.popNeed,link('overview',ST.UI.esc(p.name),p.id));
    for (const k of ['ore','crystal']) {
      if (!o.cost[k]) continue;
      const m = material(b,o.cost,k);
      const shortage = T('reqLack',{n:number(Math.ceil(m.gap*10)/10),resource:T(k)});
      const line = T(k) + ' ' + number(Math.floor(f[k]*10)/10) + ' / ' + o.cost[k];
      check(!m.gap,m.gap ? line + ' · ' + shortage : line,link('prod',T('reqProd')),shortage);
      if (m.capacity) note = T('reqCap',{n:number(b.cap)});
      else if (m.turns == null && !note) note = T('reqYield',{resource:T(k)});
      else turns = Math.max(turns,m.turns);
    }
    if (!missing.length) return '';
    if (turns > LONG_WAIT || note) {
      const alt = shortage(s,p,o.cost,b);
      if (alt) {
        note = alt.text;
        if (alt.target !== 'prod') {
          const jump = alt.target === 'mine' ? link('overview',T('workforce'),p.id,'mine') : building(p,'mine');
          if (action.includes('data-next="prod"')) action = jump;
          else if (action !== jump) action += ' ' + jump;
        }
      }
    }
    if (!note && turns) note = T('reqEta',{time:turns === 1 ? T('turnsOne') : T('turns',{n:turns})});
    return `<details class="req-info"><summary>${missing[0]}${missing.length > 1 ? ' (+' + (missing.length-1) + ')' : ''}</summary>
      <ul>${rows.join('')}</ul>${note ? '<p>' + note + '</p>' : ''}${action}</details>`;
  }

  function go(s,el) {
    const {next,key,id} = el.dataset, ui = ST.UI;
    if (next === 'prod' || next === 'fleets') return ui.openEmpire(next);
    if (next === 'tasks') return ui.openBook('side');
    if (next === 'lab') return ui.openResearch();
    if (next === 'tech') {
      ui.researchView = 'tree'; ui.treeFocus = true;
      return ui.openResearch(key,Math.min(D.TECH_MAX,G.lvl(s.factions[0],key)+1));
    }
    const p = s.planets[+id];
    if (!p || p.owner !== 0) return;
    const sys = s.systems[p.systemId], side = ui.$('#side');
    ST.Render.centerOn(sys.x,sys.y);
    ST.Render.R.sel = {type:'system',id:sys.id};
    ui.view = {type:'planet',id:p.id}; ui.planetTab = next;
    ui.renderSide(); ST.Main.paintShipIcons(side); side.scrollTop = 0;
    if (next === 'overview' && key === 'mine') {
      const slider = side.querySelector('[data-action=alloc][data-key=mine]');
      slider?.scrollIntoView({block:'center'});
      slider?.focus({preventScroll:true});
      return;
    }
    const selector = key === 'tier' ? '.tier-strip' : next === 'ships' ?
      '[data-action="detail-ship"][data-c="colony"]' : `[data-action="detail-building"][data-b="${key}"]`;
    const row = side.querySelector(selector)?.closest('.ship-card,.b-row,.tier-strip');
    if (row) {
      const info = row.querySelector('.req-info');
      if (info) info.open = true;
      row.scrollIntoView({block:'center'});
    }
  }

  function expansion(s,sys,planets) {
    if (!H.inSky(s,0,sys.id) || !G.isExplored(s,0,sys.id)) return '';
    if (planets.some(p => G.canColonize(s,0,p))) return '<section id="xp-panel"></section>';
    const need = Math.min(...planets.filter(p => p.owner == null).map(p => D.PLANET_TYPES[p.type].tech));
    if (!(need <= D.TECH_MAX)) return '';
    const now = G.lvl(s.factions[0],'planetary');
    return `<div class="req-xp">${T('t_planetary')} ${now} / ${need} · ${T('reqWorld')} ${tech('planetary')}</div>`;
  }
  function noOffer(s,sys) {
    const f = s.factions[0], own = s.planets.filter(p => p.owner === 0);
    if (!G.inRange(s,0,sys)) {
      const distance = Math.min(...G.ownedSystems(s,0).map(x => G.dist(x,sys)));
      const gap = Math.ceil(distance - G.fleetRange(s,0));
      return (Number.isFinite(gap) ? T('reqRange',{n:gap}) + ' ' : '') + T('rangeHint') +
        (G.lvl(f,'drive') < D.TECH_MAX ? tech('drive') : '');
    }
    const queued = own.find(p => p.queue.some(q => q.kind === 'ship' && q.id === 'colony'));
    if (queued) return T('reqShipQueue',{planet:ST.UI.esc(queued.name)}) + link('ships',ST.UI.esc(queued.name),queued.id);
    if (s.fleets.some(fl => fl.owner === 0 && fl.ships.colony > 0)) return T('xpNone') + link('fleets',T('fleets'));
    const yards = own.filter(p => G.bl(p,'shipyard') && !G.yardGuarded(s,p));
    const p = yards.find(x => G.shipOption(s,x,'colony','light').reqOk) || yards.find(x => G.bl(x,'spaceport')) || yards[0] || own[0];
    if (!p) return T('xpNone');
    return T('reqShip') + (yards.length ? link('ships',T('s_colony') + ' · ' + ST.UI.esc(p.name),p.id) : building(p,'shipyard'));
  }

  ST.Requirements = { budget, material, shortage, details, go, expansion, noOffer };
})();
