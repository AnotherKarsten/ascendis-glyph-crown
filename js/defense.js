// Verteidigung auf der Sternenkarte. Nur der gegenwärtig sichtbare Anflug zählt.
(function () {
  const G = ST.Game, T = (k,args) => ST.T(k,args);
  const sum = rows => rows.reduce((a,r) => a+r.power,0);
  const byTime = (a,b) => a.eta-b.eta || b.power-a.power || a.id-b.id;

  // Planetare Einheiten wie zu Beginn eines Gefechts, ohne eine Schlacht zu erzeugen.
  function planetary(s,p) {
    const m=G.techMult(s,0), d=ST.DATA.MISSILE;
    const fixed=p.def>0 ? 2*G.planetAtk(s,p)+(p.def+G.planetShield(s,p))/2 : 0;
    return fixed+(p.missiles||0)*(2*d.atk*m.atk+d.hull*m.hull/2);
  }
  function collect(s) {
    const map=new Map();
    for (const p of s.planets) {
      if (p.owner!==0 || !G.isExplored(s,0,p.systemId) || !ST.Home.inSky(s,0,p.systemId)) continue;
      const id=p.systemId;
      if (!map.has(id)) map.set(id,{id,planet:0,station:0,enemies:[],help:[]});
      map.get(id).planet+=planetary(s,p);
    }
    for (const fl of s.fleets) {
      const row=map.get(fl.dest ?? fl.systemId);
      if (!row || !G.fleetArmed(fl)) continue;
      if (fl.owner!==0 && (!G.hostile(s,0,fl.owner) || !G.isVisible(s,0,fl))) continue;
      const power=G.fleetPower(s,fl);
      if (fl.owner===0 && fl.dest==null) { row.station+=power; continue; }
      const eta=fl.dest==null ? 0 : G.etaTurns(s,fl,s.systems[row.id]);
      (fl.owner===0 ? row.help : row.enemies).push({
        id:fl.id, owner:fl.owner, x:fl.x, y:fl.y, power, eta, onward:!!fl.waypoints?.length && fl.owner===0
      });
    }
    for (const r of map.values()) {
      r.enemies.sort(byTime); r.help.sort(byTime);
      r.eta=r.enemies[0]?.eta ?? null;
      r.wave=sum(r.enemies.filter(e=>e.eta===r.eta));
      r.timely=sum(r.help.filter(h=>h.eta===r.eta || (!h.onward && h.eta<r.eta)));
    }
    return map;
  }
  function example(s) {
    if (s.over || !s.fleets.some(fl=>G.hostile(s,0,fl.owner) && G.fleetArmed(fl))) return null;
    return [...collect(s).values()].filter(r=>r.enemies.length).sort((a,b)=>a.eta-b.eta || b.wave-a.wave)[0];
  }
  function alerts(s) {
    const old=new Set(Array.isArray(s.defenseAlerts)?s.defenseAlerts:[]), next=[], notices=[];
    for (const r of collect(s).values()) {
      const keys=r.enemies.map(e=>r.id+'/'+e.id);
      if (keys.some(key=>!old.has(key))) notices.push(r);
      next.push(...keys);
    }
    if (next.length) s.defenseAlerts=next;
    else delete s.defenseAlerts;
    return notices.sort((a,b)=>a.eta-b.eta || b.wave-a.wave);
  }
  function plan(s,id,systems=collect(s)) {
    const r=systems.get(id);
    if (!r || !r.enemies.length || s.over) return null;
    const available=s.fleets.filter(fl=>fl.owner===0 && fl.systemId!=null && fl.systemId!==id &&
      fl.dest==null && !fl.order && !fl.waypoints?.length && fl.colonyTarget==null && G.fleetArmed(fl));
    const orders=ST.FleetOrders.preview(s,available.map(fl=>fl.id),id);
    const choices=[];
    for (let i=0;i<orders.length;i++) {
      const fl=available[i], order=orders[i];
      if (order.status!=='ready') continue;
      choices.push({id:fl.id, name:fl.name, from:fl.systemId, power:G.fleetPower(s,fl),
        eta:order.eta, order, ships:{...fl.ships}, risk:!!systems.get(fl.systemId)?.enemies.length});
    }
    return {turn:s.turn, row:r, choices:choices.sort(byTime)};
  }
  function assess(p,ids) {
    const r=p.row, chosen=p.choices.filter(o=>ids.has(o.id) && o.eta<=r.eta);
    const own=r.planet+r.station+r.timely+sum(chosen);
    return {own, wave:r.wave, label:own<r.wave*.9?'dfBehind':own>r.wave*1.1?'dfAhead':'dfEven'};
  }
  function send(s,shown,ids) {
    if (!shown || !ids.size) return 0;
    const now=plan(s,shown.row.id);
    if (!now || JSON.stringify(now)!==JSON.stringify(shown)) return 0;
    const rows=now.choices.filter(o=>ids.has(o.id));
    if (rows.length!==ids.size) return 0;
    return ST.FleetOrders.apply(s,rows.map(o=>o.id),now.row.id,rows.map(o=>o.order),new Set());
  }
  let drafts=[];
  function reset() { drafts=[]; }
  function open(s,id) {
    const sys=s.systems[id];
    if (!sys || !G.isExplored(s,0,id) || !ST.Home.inSky(s,0,id)) return;
    const R=ST.Render.R;
    if (R.focus) { Object.assign(R.focus.back,{x:sys.x,y:sys.y}); ST.SysView.close(); }
    else ST.Render.centerOn(sys.x,sys.y);
    ST.UI.view={type:'system',id}; R.sel={type:'system',id};
    ST.StrategyMap.setMode('defense');
    document.getElementById('side').scrollTop=0;
    ST.Render.flash(sys.x,sys.y);
  }
  function when(s,eta) { return eta ? T('smFlight',{turn:s.turn+eta}) : T('dfHere'); }
  function note(s,r) {
    return {text:T('dfAlarm',{sys:s.systems[r.id].name, n:r.enemies.length, when:when(s,r.eta)}),
      icon:'shield',kind:'bad',act:{action:'df-open',id:r.id,icon:'shield'}};
  }
  function mount(root,s,id) {
    const esc=ST.UI.esc, p=plan(s,id), fmt=Math.round;
    if (!p) { root.innerHTML=`<div class="sub">${T('dfClear')}</div>`; return; }
    ST.Tutorial?.used(s,'defenseMap');
    const r=p.row, chosen=new Set();
    const entry=(e,own) => {
      const who=own ? s.fleets.find(fl=>fl.id===e.id).name :
        (s.factions[0].contacts.includes(e.owner) ? s.factions[e.owner].name : T('dfUnknown'));
      const late=own && (e.eta>r.eta || (e.onward && e.eta<r.eta));
      return `<div class="df-line${late?' warn':''}"><span class="ellipsis">${esc(who)}${e.onward?' · '+T('dfPassing'):''}</span>
        <b>${fmt(e.power)}</b><span>${when(s,e.eta)}</span></div>`;
    };
    root.innerHTML=`<h3>${ST.icon('shield')} ${T('dfAttack')}</h3>
      <div class="df-group neg">${r.enemies.map(e=>entry(e,false)).join('')}</div>
      <h3>${T('dfGuard')}</h3>
      <div class="df-local"><span>${T('dfStation')} <b>${fmt(r.station)}</b></span><span>${T('dfPlanet')} <b>${fmt(r.planet)}</b></span></div>
      ${r.help.length?`<div class="df-group pos">${r.help.map(e=>entry(e,true)).join('')}</div>`:''}
      <h3>${T('dfChoose')}</h3>
      <div class="xp-options">${p.choices.map(o=>`<button type="button" class="xp-option" aria-pressed="false" data-df-id="${o.id}">
        <span><b>${esc(o.name)} · ${fmt(o.power)}</b>
        <small>${esc(s.systems[o.from].name)} · ${T('dfShips',{n:Object.values(o.ships).reduce((a,b)=>a+b,0)})}</small>
        ${o.risk?`<small class="neg">${T('dfRisk')}</small>`:''}</span>
        <span class="df-eta ${o.eta>r.eta?'warn':'pos'}">${when(s,o.eta)}
        <small>${T(o.eta>r.eta?'dfLate':'dfOnTime')}</small></span></button>`).join('') || `<p class="sub">${T('dfNone')}</p>`}</div>
      <div class="df-result" role="status"></div>
      ${p.choices.length?`<button id="df-send" class="btn primary" type="button" disabled></button>`:''}
      <div class="sub">${T('dfHint')}</div>`;
    const buttons=[...root.querySelectorAll('[data-df-id]')], sendBtn=root.querySelector('#df-send');
    function preview(hover) {
      drafts=p.choices.filter(o=>chosen.has(o.id) || hover===o.id).map(o=>({from:o.from,to:id}));
    }
    function update() {
      preview();
      const a=assess(p,chosen);
      root.querySelector('.df-result').innerHTML=`<span>${T('dfFirst')} · ${when(s,r.eta)}</span>
        <strong class="${a.label==='dfBehind'?'neg':a.label==='dfAhead'?'pos':'warn'}">${T(a.label)} · ${fmt(a.own)} / ${fmt(a.wave)}</strong>`;
      if (sendBtn) { sendBtn.disabled=!chosen.size; sendBtn.textContent=T('dfSend',{n:chosen.size}); }
    }
    for (const b of buttons) {
      const key=Number(b.dataset.dfId);
      b.onclick=()=>{
        if (chosen.has(key)) chosen.delete(key); else chosen.add(key);
        b.setAttribute('aria-pressed',chosen.has(key)); update();
      };
      b.onmouseenter=b.onfocus=()=>preview(key);
      b.onmouseleave=b.onblur=()=>preview();
    }
    if (sendBtn) sendBtn.onclick=()=>{
      if (!root.isConnected || s!==ST.Main.state || ST.Main.turnRunning) return;
      const n=send(s,p,chosen);
      if (n) ST.UI.pick=null;
      ST.UI.refresh(); ST.Main.paintShipIcons(document.getElementById('side'));
      ST.UI.toast(n?T('dfSent',{n,sys:s.systems[id].name}):T('foChanged'),n?'good':'bad','fleet');
    };
    update();
  }
  ST.Defense={collect,example,alerts,plan,assess,send,open,note,mount,reset,preview:()=>drafts};
})();
