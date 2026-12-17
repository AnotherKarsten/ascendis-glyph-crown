// Diplomatie nach dem Erstkontakt. Vorschauen bleiben ohne Wirkung bis zur Bestätigung.
(function () {
  const G=ST.Game;
  const pair=(a,b)=>Math.min(a,b)+'-'+Math.max(a,b);
  const partner=(s,a,b)=>a!==b && s.factions[a]?.alive && s.factions[b]?.alive &&
    ['peace','alliance'].includes(s.diplo[a][b]);
  const truce=(s,b)=>s.diplo[0][b]==='ceasefire' ? s.ceasefire?.[pair(0,b)] : null;
  const incoming=(s,b)=>s.proposals.some(p=>p.from===b && p.to===0 && G.proposalValid(s,p));
  function reminder(s) {
    const rows=s.factions[0].contacts.filter(id=>s.factions[id]?.alive)
      .map(id=>({id,end:truce(s,id)})).filter(x=>x.end!=null && x.end>=s.turn && x.end-s.turn<=2);
    return rows.sort((a,b)=>a.end-b.end)[0];
  }
  function free(s,id,cls) {
    return s.fleets.filter(fl=>fl.owner===id && fl.systemId!=null && fl.dest==null &&
      !fl.order && !fl.waypoints?.length && fl.ships[cls] && G.fleetShipCount(fl)===fl.ships[cls]);
  }
  function safe(s,id,sys) {
    return !G.visiblePlanets(s,id,sys).some(p=>G.hostile(s,id,p.owner)) &&
      !s.fleets.some(fl=>(fl.dest??fl.systemId)===sys.id && G.hostile(s,id,fl.owner) &&
        G.fleetArmed(fl) && G.isVisible(s,id,fl));
  }
  function trade(s,b) {
    if (!partner(s,0,b)) return null;
    const f=s.factions[0], know=new Set(f.explored);
    const ports=s.systems.filter(y=>know.has(y.id) && G.visiblePlanets(s,0,y).some(p=>p.owner===b));
    if (!ports.length) return {why:'unknown'};
    const freighters=s.fleets.filter(fl=>fl.owner===0 && fl.ships.freighter);
    if (freighters.some(fl=>ports.some(y=>y.id===(fl.dest??fl.systemId))))
      return {why:freighters.some(fl=>fl.dest==null && ports.some(y=>y.id===fl.systemId))?'trading':'sent'};
    const reachable=ports.filter(y=>G.inRange(s,0,y));
    if (!reachable.length) return {why:'range'};
    const targets=reachable.filter(y=>safe(s,0,y));
    if (!targets.length) return {why:'risk'};
    const ships=free(s,0,'freighter').filter(fl=>!G.tradeIncome(s,fl));
    if (!ships.length) return {why:freighters.length?'busy':'build'};
    let best;
    for (const fl of ships) for (const sys of targets) {
      const eta=G.etaTurns(s,fl,sys);
      if (!best || eta<best.eta) best={kind:'trade',other:b,sys:sys.id,fleet:fl.id,eta,
        income:G.tradeIncome(s,{...fl,systemId:sys.id})};
    }
    return best;
  }

  // Eine Messung pro Völkerpaar. Beide Forschungsgruppen müssen das Ziel bereits kennen.
  const reward={joint:30,solo:15};
  const record=(s,a,b)=>s.surveys?.[pair(a,b)];
  function offer(s,a,b) {
    if (s.over || !partner(s,a,b) || record(s,a,b)) return null;
    const A=s.factions[a], B=s.factions[b];
    if (!A.contacts.includes(b) || !B.contacts.includes(a) ||
        !A.research.current || !B.research.current) return null;
    const ours=free(s,a,'scout'), theirs=free(s,b,'scout');
    if (!ours.length || !theirs.length) return null;
    const reach=G.rangeTest(s,a), near=G.rangeTest(s,b), shared=new Set(B.explored);
    let best=null;
    for (const id of A.explored) {
      if (!shared.has(id)) continue;
      const sys=s.systems[id];
      if (!reach(sys)||!near(sys)||!safe(s,a,sys)||!safe(s,b,sys)) continue;
      for (const x of ours) for (const y of theirs) {
        if (x.systemId===id || y.systemId===id) continue;
        const eta=G.etaTurns(s,x,sys), otherEta=G.etaTurns(s,y,sys), duration=Math.max(eta,otherEta);
        if (!best || duration<best.duration || (duration===best.duration && eta<best.eta))
          best={a,b,sys:id,fleet:x.id,ally:y.id,eta,otherEta,duration,turn:s.turn};
      }
    }
    return best;
  }
  function launch(s,plan,mode) {
    if (!plan || !['joint','solo'].includes(mode)) return false;
    const {a,b,sys,fleet,ally}=plan;
    if (s.factions[b]?.isHuman || JSON.stringify(offer(s,a,b))!==JSON.stringify(plan)) return false;
    const ids=mode==='joint'?[fleet,ally]:[fleet];
    const ships=ids.map(id=>s.fleets.find(fl=>fl.id===id));
    if (!ships.every(fl=>G.setDestination(s,{...fl},sys).ok)) return false;
    for (const fl of ships) G.setDestination(s,fl,sys);
    (s.surveys||={})[pair(a,b)]={a,b,sys,mode,started:s.turn,
      limit:s.turn+(mode==='joint'?plan.duration:plan.eta)+3,
      team:ships.map(fl=>({id:fl.id,owner:fl.owner,done:false}))};
    return true;
  }
  function finish(s,q,success) {
    q.status=success?'done':'lost';
    for (const m of q.team) {
      const f=s.factions[m.owner], amount=reward[q.mode];
      if (success) f.research.progress+=amount;
      G.message(s,m.owner,success?'msgSurveyDone':'msgSurveyLost',
        {sys:s.systems[q.sys].name,n:amount},{sysId:q.sys});
    }
  }
  function tick(s) {
    for (const q of Object.values(s.surveys||{})) {
      if (q.status) continue;
      if (!partner(s,q.a,q.b)) { finish(s,q,false); continue; }
      for (const m of q.team) {
        if (m.done) continue;
        const fl=s.fleets.find(x=>x.id===m.id && x.owner===m.owner && x.ships.scout);
        if (fl?.systemId===q.sys && fl.dest==null) m.done=true;
      }
      if (q.team.every(m=>m.done)) finish(s,q,true);
      else if (s.turn>=q.limit) finish(s,q,false);
    }
  }
  function breakTreaty(s,a,b) {
    const q=record(s,a,b);
    if (q && !q.status) finish(s,q,false);
  }
  function ai(s,f) {
    if (f.isHuman) return;
    for (const b of f.contacts) {
      if (s.factions[b].isHuman || !partner(s,f.id,b)) continue;
      const choice=offer(s,f.id,b);
      if (!choice) continue;
      const solo=['xenophobic','isolationist'].includes(f.traits?.stance) || s.attitude[f.id][b]<0;
      if (launch(s,choice,solo?'solo':'joint')) return;
    }
  }
  ST.Embassy={partner,truce,incoming,reminder,trade,reward,record,offer,launch,ai,tick,breakTreaty};
})();
