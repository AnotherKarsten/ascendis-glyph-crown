// Direkte Expansion. Der Flugplan ist eine Vorschau, die Gründung ein eigener Befehl.
(function () {
  const G = ST.Game, D = ST.DATA, T = (k, args) => ST.T(k, args);
  let preview = null;
  function worlds(s, sys) {
    if (!sys || !G.isExplored(s, 0, sys.id) || !ST.Home.inSky(s, 0, sys.id)) return [];
    return G.visiblePlanets(s, 0, sys).filter(p => G.canColonize(s, 0, p));
  }
  function free(fl) {
    return fl.owner === 0 && fl.ships.colony > 0 && fl.systemId != null &&
      fl.dest == null && !fl.order && !fl.waypoints?.length;
  }
  function incoming(s, pid) {
    return s.fleets.find(f => f.owner === 0 && f.ships.colony && f.colonyTarget === pid &&
      f.dest != null && f.dest === s.planets[pid]?.systemId);
  }
  function offers(s, pid) {
    const pl = s.planets[pid], sys = pl && s.systems[pl.systemId];
    if (s.over || !Number.isInteger(pid) || !worlds(s, sys).includes(pl) || incoming(s, pid)) return [];
    const rows = [];
    for (const fl of s.fleets) {
      if (!free(fl)) continue;
      const full = G.loadedOf(fl), local = fl.systemId === sys.id;
      for (const load of ['full', 'light']) {
        const count = load === 'full' ? full : fl.ships.colony - full;
        if (!count) continue;
        // Für den Einzelflug zählt nur das Tempo des abgetrennten Schiffs.
        const solo = { ...fl, ships: { colony: 1 }, loaded: load === 'full' ? 1 : 0 };
        const leg = local ? { ok: true, eta: 0 } : G.setDestination(s, solo, sys.id);
        if (!leg.ok) continue;
        rows.push({ pid, id: fl.id, name: fl.name, from: fl.systemId, dest: sys.id,
          count, load, split: !local && G.fleetShipCount(fl) > 1, eta: leg.eta,
          arrival: s.turn + leg.eta, intended: local && fl.colonyTarget === pid });
      }
    }
    return rows.sort((a,b) => a.eta-b.eta || Number(b.intended)-Number(a.intended) || a.id-b.id);
  }

  function issue(s, shown) {
    if (!shown) return null;
    const row = offers(s, shown.pid).find(r => r.id === shown.id && r.load === shown.load);
    if (!row || JSON.stringify(row) !== JSON.stringify(shown)) return null;
    const fl = s.fleets.find(f => f.id === row.id), light = row.load === 'light';
    if (!row.eta) return G.colonize(s, fl, s.planets[row.pid], light) ? { founded: true } : null;
    // Das eben erneut geprüfte Ziel ist unabhängig von der Zusammensetzung erreichbar.
    const ship = row.split ? G.splitFleet(s, fl, { colony: 1 }, light) : fl;
    G.setDestination(s, ship, row.dest);
    ship.colonyTarget = row.pid;
    return { founded: false, id: ship.id };
  }

  // Ein fertiger Flug ist noch keine Gründung. Ein gewähltes Ziel nie still ersetzen.
  function ready(s) {
    if (s.over) return null;
    for (const fl of s.fleets) {
      if (!free(fl) || (fl.colonyTarget == null && (fl.fromId == null || fl.fromId === fl.systemId))) continue;
      const sys = s.systems[fl.systemId];
      const planet = worlds(s,sys).find(p => (fl.colonyTarget == null || p.id === fl.colonyTarget) && !incoming(s,p.id));
      if (planet) return {sys, planet};
    }
    return null;
  }
  function example(s) {
    if (s.over || !s.fleets.some(free)) return null;
    return ready(s)?.sys || s.systems.find(sys => G.isExplored(s,0,sys.id) && G.inRange(s,0,sys) &&
      worlds(s,sys).some(p => !incoming(s,p.id))) || null;
  }
  function clearPreview() { preview = null; }
  function draw(ctx, s, screen, label) {
    if (!preview?.eta) return;
    const from = s.systems[preview.from], to = s.systems[preview.dest];
    const a = screen(from.x,from.y), b = screen(to.x,to.y);
    ctx.save();
    ctx.strokeStyle = '#ffda83'; ctx.lineWidth = 2.4; ctx.setLineDash([7,4]);
    ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(a.x,a.y,17,0,2*Math.PI); ctx.stroke();
    ctx.translate((a.x+b.x)/2,(a.y+b.y)/2);
    ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    ctx.beginPath(); ctx.moveTo(-6,-5); ctx.lineTo(3,0); ctx.lineTo(-6,5); ctx.stroke();
    ctx.restore();
    label(ctx, a.x, a.y-30, T('xpOrigin'), '#ffda83', 'center', true, 11);
  }

  function mount(root, s, sys) {
    const { esc } = ST.UI, fmt = ST.i18n.fmt;
    const planets = worlds(s, sys);
    if (!planets.length) return;
    const preferred = s.fleets.find(f => free(f) && f.systemId === sys.id && planets.some(p => p.id === f.colonyTarget));
    // Bei zwei Flügen ins gleiche System die zuletzt gewählte Welt sichtbar lassen.
    const view = ST.UI.view;
    let pid = planets.find(p => p.id === view.expansionPid)?.id ??
      preferred?.colonyTarget ?? planets.find(p => incoming(s,p.id))?.id ?? planets[0].id;
    const planetBtn = p => {
      const type = D.PLANET_TYPES[p.type];
      const best = ['food','ore','crystal'].sort((a,b) => type[b]-type[a])[0];
      const trait = p.rich > 0 ? T('richWorld') : p.rich < 0 ? T('poorWorld') : T('xpFocus', { resource:T(best) });
      return `<button type="button" class="xp-option" data-xp-world="${p.id}">
        <canvas class="portrait mini" width="30" height="30" data-planet="${p.id}"></canvas>
        <span><b>${esc(p.name)}</b><small>${T('planetType_'+p.type)} · ${T('maxPop',{n:fmt(G.maxPop(s,p),1)})}</small>
        <small class="xp-trait">${trait}</small></span></button>`;
    };
    root.innerHTML = `<h3>${ST.icon('planets')} ${T('xpWorlds')}</h3>
      <div class="xp-options">${planets.map(planetBtn).join('')}</div>
      <div id="xp-offers"></div>`;
    const body = root.querySelector('#xp-offers');
    function list() {
      clearPreview();
      for (const b of root.querySelectorAll('[data-xp-world]')) b.setAttribute('aria-pressed', Number(b.dataset.xpWorld) === pid);
      const assigned = incoming(s,pid), rows = offers(s,pid);
      if (!rows.length) {
        const note = assigned ? T('xpIncoming', { name:esc(assigned.name), turn:s.turn+G.etaTurns(s,assigned,sys) }) :
          ST.Requirements.noOffer(s,sys);
        body.innerHTML = `<div class="hint req-xp" role="status">${note}</div>`;
        return;
      }
      body.innerHTML = `<h3>${ST.icon('fleet')} ${T('xpShips')}</h3>
        <div class="xp-options">${rows.map((r,i) => `<button type="button" class="xp-option" data-xp-ship="${i}" data-xp-fleet="${r.id}" data-xp-load="${r.load}">
          <span><b>${esc(s.systems[r.from].name)} · ${T(r.load === 'full' ? 'loadFull' : 'loadLight')}</b>
          <small>${esc(r.name)} · ${r.count} × ${T('s_colony')}</small></span>
          <span class="xp-time">${r.eta ? T(r.eta === 1 ? 'turnsOne':'turns',{n:r.eta}) : T('fo_here')}
          ${r.eta ? `<small>${T('smFlight',{turn:r.arrival})}</small>` : ''}</span></button>`).join('')}</div>
        <div class="xp-summary" role="status"></div><button id="xp-send" class="btn primary"></button>`;
      const buttons = [...body.querySelectorAll('[data-xp-ship]')], send = body.querySelector('#xp-send');
      let selected;
      function choose(i) {
        selected = rows[i]; preview = selected;
        buttons.forEach((b,j) => b.setAttribute('aria-pressed',i === j));
        const load = D.COLONY_LOAD[selected.load];
        const supply = T('xpSupply',{pop:load.pop,ore:load.ore,crystal:load.crystal});
        body.querySelector('.xp-summary').innerHTML = `<b>${esc(s.planets[pid].name)}</b> · ${supply}
          ${selected.eta ? `<div>${T(selected.split ? 'xpDetach':'xpManual')}</div>` : ''}`;
        send.textContent = T(selected.eta ? 'xpSend':'colonize');
      }
      buttons.forEach((b,i) => {
        b.onclick = () => choose(i);
        b.onmouseenter = b.onfocus = () => { preview = rows[i]; };
        b.onmouseleave = b.onblur = () => { preview = selected; };
      });
      choose(0);
      send.onclick = () => {
        if (s !== ST.Main.state || ST.Main.turnRunning || !root.isConnected) return;
        const result = issue(s, selected);
        if (!result) { ST.UI.refresh(); ST.UI.toast(T('foChanged'),'bad'); return; }
        if (result.founded) ST.Tutorial?.used(s,'p_colony');
        ST.UI.pick = null;
        if (result.founded) { ST.Main.colonyFounded(s,pid); return; }
        ST.UI.refresh(); ST.Main.paintShipIcons(document.getElementById('side'));
        ST.UI.toast(T('xpSent',{planet:s.planets[pid].name,turn:selected.arrival}),'good','fleet');
      };
    }
    root.querySelectorAll('[data-xp-world]').forEach(b => b.onclick = () => { pid = Number(b.dataset.xpWorld); view.expansionPid = pid; list(); });
    list();
  }
  ST.Expansion = { worlds, incoming, offers, issue, ready, example, mount, clearPreview, draw };
})();
