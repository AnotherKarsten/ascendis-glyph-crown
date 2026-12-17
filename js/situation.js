// Lagezentrum auf der Karte. Nur Hinweise und Sprünge, keine Befehle.
(function () {
  const T = (k, p) => ST.T(k, p);
  function shortages(s, first = false) {
    const f = s.factions[0], rows = ST.Supply.inventory(s,f), list = [];
    if (rows.size < 2) return list;
    // Leere Lager nicht für jedes Ziel erneut als Lieferanten prüfen.
    const sources = [...rows.values()].filter(r => r.stock.ore >= 1 || r.stock.crystal >= 1);
    for (const r of rows.values()) {
      if (!r.low) continue;
      const best = ST.Supply.options(s,f,rows,r.id,sources).find(q =>
        (q.fill.ore || q.fill.crystal) && !ST.Supply.belowReserve(s,f,q,q.fill));
      if (first && !best) continue;
      list.push({ id:r.id, need:r.need, from:best?.from, fill:best?.fill });
      if (first) break;
    }
    return list.sort((a,b) => Number(b.from != null)-Number(a.from != null) ||
      b.need.ore+b.need.crystal-a.need.ore-a.need.crystal);
  }
  function collect(s) {
    const attack = [], critical = [], warning = [], expand = [];
    const systems = ST.Defense.collect(s);
    for (const r of systems.values()) {
      if (!r.enemies.length) continue;
      const p = ST.Defense.plan(s,r.id,systems);
      if (!p) continue;
      const {label} = ST.Defense.assess(p,new Set());
      const ready = p.choices.filter(o => !o.risk && o.eta <= r.eta).length;
      attack.push({ id:r.id, eta:r.eta, label, ready, count:r.enemies.length });
    }
    attack.sort((a,b) => a.eta-b.eta || Number(b.label==='dfBehind')-Number(a.label==='dfBehind'));
    for (const {pl,issues} of ST.Attention.all(s)) {
      const row = systems.get(pl.systemId);
      if (!row || pl.owner !== 0) continue;
      const problems = issues.filter(i => i.id !== 'idle' && !(row.enemies.length && i.id === 'defense'));
      if (problems.length) (problems[0].lvl === 'crit' ? critical : warning).push({ id:pl.id, problems });
    }
    if (s.fleets.some(fl => fl.owner===0 && fl.ships.colony && fl.dest==null)) {
      for (const sys of s.systems) for (const pl of ST.Expansion.worlds(s,sys)) {
        const best = ST.Expansion.offers(s,pl.id)[0];
        if (best) expand.push({id:pl.id, eta:best.eta, arrival:best.arrival,
          danger:!!systems.get(sys.id)?.enemies.length});
      }
      expand.sort((a,b) => Number(a.danger)-Number(b.danger) || a.eta-b.eta || a.id-b.id);
    }
    return { attack, critical, warning, supply:shortages(s), expand };
  }

  function panel(s) {
    const {esc,sideNav,issueLabel} = ST.UI;
    const groups = collect(s);
    function row(kind,r) {
      const p = kind === 'attack' ? null : s.planets[r.id];
      const sys = s.systems[p ? p.systemId : r.id];
      const title = p ? p.name + ' · ' + sys.name : sys.name;
      let note;
      if (kind === 'attack') {
        const time = r.eta ? T('rtArrival',{turn:s.turn+r.eta}) : T('dfHere');
        note = T('sitWave',{time,n:r.count}) + ' · ' + T(r.label) + ' · ' + T('sitHelp',{n:r.ready});
      } else if (kind === 'supply') {
        const full = r.fill && r.fill.ore===r.need.ore && r.fill.crystal===r.need.crystal;
        note = (full ? '' : T('sitNeed',{stock:T('trStock',r.need)}) + ' · ') +
          (r.from == null ? T('sitNone') : T('sitFrom',{name:s.planets[r.from].name,stock:T('trStock',r.fill)}));
      } else if (kind === 'expand') {
        note = r.eta ? T('rtArrival',{turn:r.arrival}) : T('dfHere');
        if (r.danger) note += ' · ' + T('sitDanger');
      } else note = r.problems.map(issueLabel).join(' · ');
      return `<button type="button" class="sit-row" data-action="sit-go" data-kind="${kind}" data-id="${r.id}">
        <b>${esc(title)} ›</b><small>${esc(note)}</small></button>`;
    }
    const items = Object.entries(groups).map(([kind,rows]) => {
      if (!rows.length) return '';
      const cards = rows.map(r => row(kind,r));
      const more = cards.length > 3 ? `<details><summary>${T('sitMore',{n:cards.length-3})}</summary>${cards.slice(3).join('')}</details>` : '';
      return `<section><h3>${T('sit_'+kind)} · ${rows.length}</h3>${cards.slice(0,3).join('')}${more}</section>`;
    }).join('');
    return `<div class="panel situation">${sideNav({action:'overview'},T('vbTitle'))}
      <p class="sub">${T(items?'sitGuide':'sitCalm')}</p>${items}</div>`;
  }
  function blocked(s) {
    return s!==ST.Main.state || s.over || ST.Main.turnRunning || ST.Render.R.destMode;
  }
  function open(s) {
    if (blocked(s)) return;
    ST.Tutorial?.used(s,'situation');
    ST.UI.view={type:'situation'}; ST.Render.R.sel=null;
    ST.UI.renderSide();
    document.getElementById('side').scrollTop=0;
  }
  function go(s,kind,id) {
    if (blocked(s)) return;
    ST.Attention.invalidate();
    const r = collect(s)[kind]?.find(x => x.id===id);
    if (!r) { open(s); return; }
    if (kind==='attack') { ST.Defense.open(s,id); return; }
    const sys = s.systems[s.planets[id].systemId];
    ST.Render.centerOn(sys.x,sys.y);
    ST.Render.R.sel={type:'system',id:sys.id};
    if (kind==='supply' || kind==='expand') {
      const supply = kind==='supply';
      if (supply) ST.Tutorial?.used(s,'supply');
      ST.UI.view={type:'system',id:sys.id,...(supply ? {supplyPid:id,supplyFrom:r.from} : {expansionPid:id})};
      ST.StrategyMap.setMode(supply?'economy':'expansion');
    } else {
      ST.UI.planetTab='overview';
      ST.UI.view={type:'planet',id};
      ST.UI.renderSide(); ST.Main.paintShipIcons(document.getElementById('side'));
    }
    document.getElementById('side').scrollTop=0;
    ST.Render.flash(sys.x,sys.y);
  }
  ST.Situation = {collect,shortages,panel,open,go};
})();
