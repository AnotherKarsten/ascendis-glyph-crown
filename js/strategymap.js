// Strategische Ansichten. Nur Sternenpositionen, bekannte Welten und sichtbare Flotten auswerten.
(function () {
  const G = ST.Game, T = (k, args) => ST.T(k, args);
  const modes = ['normal', 'owners', 'power', 'defense', 'economy', 'flights', 'expansion'];
  const colors = { own: '#70c7ff', hostile: '#ff7771', other: '#aeb8ca', industry: '#e4acff',
    reachable: '#68e6aa', distant: '#ffce79', flight: '#76e5f5' };
  let mode = 'normal', cache, box, select, key;
  function collect(s, layer) {
    const stars = new Map(), paths = [], space = [], f = s.factions[0];
    const sky = ST.Home.skySet(s, 0), known = new Set(f.explored);
    const stocks = layer === 'economy' ? ST.Supply.inventory(s,f) : null;
    for (const sys of s.systems) {
      if (sky && !sky.has(sys.id)) continue;
      const row = { id: sys.id, x: sys.x, y: sys.y };
      stars.set(sys.id, row);
      if (!known.has(sys.id)) continue;
      row.name = sys.name;
      const worlds = G.visiblePlanets(s, 0, sys);
      if (layer === 'owners') {
        row.owners = new Map();
        for (const p of worlds) if (p.owner != null) row.owners.set(p.owner, (row.owners.get(p.owner) || 0) + 1);
      } else if (layer === 'economy') {
        for (const p of worlds) if (p.owner === 0) {
          const y = G.planetYield(s, p);
          const store = stocks.get(p.id);
          if (store?.low) (row.low ||= []).push(p.name);
          if (store?.incoming.length) row.incoming = true;
          const sum = row.output ||= { industry: 0, research: 0, ore: 0, crystal: 0 };
          for (const k in sum) sum[k] += y[k];
        }
      } else if (layer === 'expansion') {
        row.count = worlds.filter(p => G.canColonize(s, 0, p)).length;
        if (row.count) row.reachable = G.inRange(s, 0, sys);
      }
    }
    if (stocks) for (const d of f.deliveries || []) {
      const start = stars.get(s.planets[d.from].systemId), to = stars.get(s.planets[d.to].systemId);
      if (start?.name && to?.name && start !== to && stocks.has(d.to)) paths.push({x:start.x,y:start.y,to});
    }
    if (layer === 'defense') for (const [id,r] of ST.Defense.collect(s)) {
      const row=stars.get(id);
      if (!row) continue;
      row.defense=r;
      for (const e of r.enemies) if (e.eta) paths.push({x:e.x,y:e.y,to:row,hostile:true});
      for (const h of r.help) paths.push({x:h.x,y:h.y,to:row});
    }
    if (layer === 'power') {
      const groups = new Map();
      for (const fl of s.fleets) {
        if (fl.owner !== 0 && !G.isVisible(s, 0, fl)) continue;
        let row = stars.get(fl.systemId);
        if (!row) {
          const pos = fl.x + ',' + fl.y;
          if (!groups.has(pos)) groups.set(pos, { fleet: fl.id, x: fl.x, y: fl.y });
          row = groups.get(pos);
        }
        const side = fl.owner === 0 ? 'own' : G.hostile(s, 0, fl.owner) ? 'hostile' : 'other';
        const power = row.power ||= {};
        power[side] = (power[side] || 0) + G.fleetPower(s, fl);
      }
      space.push(...groups.values());
    }
    if (layer === 'flights') {
      for (const fl of s.fleets) {
        if (fl.owner !== 0 || fl.dest == null) continue;
        const to = stars.get(fl.dest);
        if (!to) continue;
        const turn = s.turn + G.etaTurns(s, fl, s.systems[fl.dest]);
        (to.arrivals ||= []).push({ name: fl.name, turn });
        paths.push({ x: fl.x, y: fl.y, to });
      }
      for (const row of stars.values()) row.arrivals?.sort((a, b) => a.turn - b.turn);
    }
    return { stars, space, paths };
  }

  function invalidate() { cache = null; ST.Supply.reset(); ST.Defense.reset(); if (ST.Expansion) ST.Expansion.clearPreview(); }
  function mount(reset) {
    box = document.getElementById('map-views');
    select = document.getElementById('map-layer');
    key = document.getElementById('map-key');
    if (reset) mode = 'normal';
    select.setAttribute('aria-label', T('smLabel'));
    select.innerHTML = modes.map(k => `<option value="${k}">${T('sm_' + k)}</option>`).join('');
    select.value = mode;
    select.onchange = () => setMode(select.value);
    key.textContent = '';
    invalidate();
  }
  // Die Systemansicht öffnet dieselben Planer wie die Kartenwahl, ohne einen Auftrag zu erteilen.
  function actions(s,sys) {
    if (!sys || s.over || !G.isExplored(s,0,sys.id) || !ST.Home.inSky(s,0,sys.id)) return [];
    const result=[];
    if (sys.planets.some(id=>s.planets[id].owner===0)) {
      if (mode!=='defense' && ST.Defense.collect(s).get(sys.id)?.enemies.length) result.push('defense');
      if (mode!=='economy' && s.planets.filter(p=>p.owner===0 && G.isExplored(s,0,p.systemId) &&
        ST.Home.inSky(s,0,p.systemId)).length>1) result.push('economy');
    }
    if (mode!=='expansion' && ST.Expansion.worlds(s,sys).length) result.push('expansion');
    return result;
  }
  function shortcuts(s,sys) {
    const view=ST.UI.view;
    const items=view?.mapReturn ? ['back'] : actions(s,sys);
    if (!items.length) return '';
    const icon={defense:'shield',economy:'depot',expansion:'planets',back:'back'};
    return `<div class="map-orders">${items.map(k=>`<button type="button" class="btn small" data-action="map-order"
      data-id="${sys.id}" data-mode="${k}">${ST.icon(icon[k])} ${T('mapOrder_'+k)}</button>`).join('')}</div>`;
  }
  function openOrder(s,id,next) {
    const v=ST.UI.view;
    if (s!==ST.Main.state || s.over || ST.Main.turnRunning || ST.Render.R.destMode || v?.type!=='system' || v.id!==id) return;
    if (next==='back' && v.mapReturn) setMode(v.mapReturn);
    else if (!v.mapReturn && actions(s,s.systems[id]).includes(next)) {
      if (ST.SysView.isOpen()) {
        const sys=s.systems[id];
        Object.assign(ST.Render.R.focus.back,{x:sys.x,y:sys.y});
        ST.SysView.close();
      }
      if (next==='economy') ST.Tutorial?.used(s,'supply');
      setMode(next,mode);
    } else return;
    document.getElementById('side').scrollTop=0;
  }
  function setMode(value,previous) {
    const v=ST.UI.view;
    if (v) {
      if (previous) v.mapReturn=previous;
      else delete v.mapReturn;
    }
    mode = value;
    select.value = mode;
    if (mode !== 'normal') ST.Tutorial?.used(ST.Main.state, 'layers');
    select.blur();
    ST.UI.mapTip(null);
    invalidate();
    key.textContent = '';
    ST.UI.renderSide();
    ST.Main.paintShipIcons(document.getElementById('side'));
  }
  function detail(s, id) {
    const row = cache?.state === s && cache.stars.get(id);
    if (!row || !ST.Render.R.layerHits) return '';
    const esc = ST.UI.esc;
    let items = [];
    if (row.defense) {
      const r=row.defense;
      items.push(T('dfGuard') + ' ' + Math.round(r.planet+r.station));
      if (r.enemies.length) items.push(T('dfAttack') + ' ' + Math.round(r.wave));
    }
    if (row.output) items = Object.entries(row.output).map(([k, v]) => T(k) + ' ' + ST.i18n.fmt(v, 1));
    if (row.low) items.push(T('trLow') + ' · ' + row.low.map(esc).join(', '));
    if (row.incoming) items.push(T('trComing'));
    if (row.owners) items = [...row.owners].map(([fid, n]) => esc(s.factions[fid].name) + ' · ' + n);
    if (row.power) items = Object.keys(row.power).map(k => T({own:'smOwn',hostile:'smHostile',other:'smOther'}[k]) + ' ' + Math.round(row.power[k]));
    if (row.arrivals) items = row.arrivals.map(a => esc(a.name) + ' · ' + T('smFlight', { turn: a.turn }));
    return items.length ? `<div class="pos">${items.join(' · ')}</div>` : '';
  }
  function draw(ctx, s, R, screen, label, alpha, dt) {
    const hidden = !!(R.focus || R.pro || R.destMode || ST.Main.turnRunning);
    if (box && box.hidden !== hidden) box.hidden = hidden;
    R.layerHits = null;
    if (hidden || mode === 'normal') return false;
    if (!cache || cache.state !== s || cache.turn !== s.turn || cache.mode !== mode) {
      cache = { ...collect(s, mode), state: s, turn: s.turn, mode };
      const empty = mode === 'defense' && ![...cache.stars.values()].some(r=>r.defense?.enemies.length) ? 'dfQuiet' :
        mode === 'flights' && !cache.paths.length ? 'smNoFlights' :
        mode === 'expansion' && ![...cache.stars.values()].some(r => r.count) ? 'smNo' : '';
      key.textContent = T(empty || 'smKey_' + mode);
    }
    const { stars, paths, space } = cache;
    R.layerHits = []; R.attnPos = []; R.fleetPos = []; R.planetPos = [];
    R.effects = R.effects.filter(e => (e.t += dt) < e.life);
    ctx.save();
    ctx.fillStyle = 'rgba(3,8,19,.43)'; ctx.fillRect(0, 0, R.w, R.h);
    function circle(p, r, color) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (mode === 'owners') for (const row of stars.values()) {
      if (!row.owners?.size) continue;
      const p = screen(row.x, row.y), radius = Math.max(26, 95 * R.cam.zoom);
      for (const id of row.owners.keys()) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        g.addColorStop(0, alpha(s.factions[id].color, .42)); g.addColorStop(1, alpha(s.factions[id].color, 0));
        circle(p, radius, g);
      }
    }
    ctx.lineWidth = 1.7; ctx.strokeStyle = colors.flight;
    const preview = mode === 'economy' && ST.Supply.preview();
    const planned = preview && preview.from !== preview.to && stars.has(preview.from) && stars.has(preview.to);
    const routes = planned ? paths.concat({ ...stars.get(preview.from), to:stars.get(preview.to), draft:true }) : paths;
    const lines = mode === 'defense' ? paths.slice() : routes;
    if (mode === 'defense') for (const d of ST.Defense.preview()) {
      if (stars.has(d.from) && stars.has(d.to)) lines.push({...stars.get(d.from),to:stars.get(d.to),draft:true});
    }
    for (const path of lines) {
      ctx.strokeStyle = path.hostile ? colors.hostile : colors.flight;
      ctx.lineWidth = path.hostile ? 2.2 : 1.7;
      const a = screen(path.x, path.y), b = screen(path.to.x, path.to.y);
      if (path.draft) {
        label(ctx,a.x,a.y-35,T('trFrom'),'#ffda83','center',true,11);
        ctx.strokeStyle = '#ffda83'; ctx.lineWidth = 2.4;
      }
      circle(a, 4, path.hostile ? colors.hostile : '#ffffff');
      ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.save(); ctx.translate((a.x+b.x)/2, (a.y+b.y)/2); ctx.rotate(Math.atan2(b.y-a.y, b.x-a.x));
      ctx.beginPath(); ctx.moveTo(-5,-4); ctx.lineTo(2,0); ctx.lineTo(-5,4); ctx.stroke(); ctx.restore();
    }
    if (mode === 'expansion') ST.Expansion.draw(ctx, s, screen, label);
    const names = [];
    for (const row of [...stars.values(), ...space]) {
      const p = screen(row.x, row.y);
      if (p.x < -90 || p.x > R.w+90 || p.y < -50 || p.y > R.h+50) continue;
      const hit = row.fleet == null ? { type: 'system', id: row.id } : { type: 'fleet', id: row.fleet };
      const focused = [R.sel, R.hover].some(x => x && x.type === hit.type && x.id === hit.id);
      let color = row.name ? '#91a5bd' : '#546179', r = row.name ? 4 : 2;
      if (row.owners?.size) {
        let start = -Math.PI / 2;
        const total = [...row.owners.values()].reduce((a,b) => a+b, 0);
        r = 11 + Math.min(total, 8);
        for (const [fid,n] of row.owners) {
          const end = start + 2 * Math.PI * n / total;
          color = s.factions[fid].color;
          ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x,p.y,r,start,end); ctx.stroke();
          start = end;
        }
        label(ctx,p.x,p.y,String(total),'#fff','center',true,12);
      } else if (row.defense) {
        const d=row.defense, threat=d.enemies.length;
        color=threat ? colors.hostile : colors.own;
        r=threat ? 19 : 12;
        circle(p,r,alpha(color,.24));
        ctx.lineWidth=1.6; ctx.strokeStyle=color;
        ctx.beginPath(); ctx.arc(p.x,p.y,r,0,Math.PI*2); ctx.stroke();
        const value=threat ? (d.eta ? T('smFlight',{turn:s.turn+d.eta}) : '!') : String(Math.round(d.planet+d.station));
        label(ctx,p.x,p.y,value,color,'center',true,12);
      } else if (row.power) {
        const sides = Object.keys(row.power);
        sides.forEach((side,i) => label(ctx,p.x,p.y + (i-(sides.length-1)/2)*17,
          String(Math.round(row.power[side])),colors[side],'center',true,13));
        r = 10 * sides.length;
      } else if (row.count || row.output || row.arrivals) {
        color = row.arrivals ? colors.flight : row.output ? colors.industry : row.reachable ? colors.reachable : colors.distant;
        r = row.output ? 12 + Math.min(15,Math.sqrt(row.output.industry)) : 13;
        circle(p, r, alpha(color,.24));
        const text = row.arrivals ? T('smFlight', {turn:row.arrivals[0].turn}) : String(row.count || Math.round(row.output.industry));
        label(ctx,p.x,p.y,text,color,'center',true,12);
      } else circle(p,r,color);
      if (row.low || row.incoming) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = row.low ? colors.distant : colors.flight;
        ctx.beginPath(); ctx.arc(p.x,p.y,r+2,0,Math.PI*2); ctx.stroke();
        if (row.low) label(ctx,p.x+r+4,p.y-r,'!',colors.distant,'center',true,14);
      }
      if (focused) {
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.arc(p.x,p.y,r+6,0,Math.PI*2); ctx.stroke();
      }
      R.layerHits.push({ ...hit, x:p.x, y:p.y, r:Math.max(11,r+3) });
      if (row.name && (focused || r >= 10 || R.cam.zoom >= 1.2)) names.push({p,r,name:row.name,focused});
    }
    const placed = [];
    for (const {p,r,name,focused} of names.sort((a,b) => Number(b.focused)-Number(a.focused))) {
      if (p.x < 0 || p.x > R.w || p.y < 0 || p.y > R.h) continue;
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      const w = ctx.measureText(name).width / 2 + 8;
      const x = Math.max(w, Math.min(R.w - w, p.x));
      const y = p.y + r + 24 > R.h ? p.y - r - 14 : p.y + r + 14;
      if (!focused && (placed.some(q => Math.abs(q.x-x)<q.w+w && Math.abs(q.y-y)<16) ||
        R.layerHits.some(h => Math.abs(h.x-x)<w+h.r && Math.abs(h.y-y)<h.r+6))) continue;
      label(ctx,x,y,name,'#e1ebff','center',true,11);
      placed.push({x,y,w});
    }
    ctx.restore();
    return true;
  }
  ST.StrategyMap = { collect, actions, shortcuts, openOrder, mount, invalidate, draw, detail, setMode, defense: () => mode === 'defense', economy: () => mode === 'economy', expansion: () => mode === 'expansion' };
})();
