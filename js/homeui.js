// Ascendis: Glyph Crown – Oberfläche der Heimatwelt-Epoche: Kammer unter der Hauptstadt, Aufbruch ins All,
// und die begleitende Einführung (Menüpunkte und Bauwerke erscheinen nach und nach, abschaltbar).
(function () {
  const D = ST.DATA, G = ST.Game, H = () => ST.Home, UI = () => ST.UI;
  const T = (k, p) => ST.T(k, p), fmt = (n, d) => ST.i18n.fmt(n, d), I = (n, c) => ST.icon(n, c);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = () => UI().state;
  const scene = (name, extra) => `<canvas class="scene fit ev-scene" width="680" height="240" data-scene="ev:${name}" data-color="${S().factions[0].color}" ${extra || ''}></canvas>`;
  const varo = (text, small) => UI().voiceBox(UI().figure('varo', small ? 48 : 64, 'data-talk="1"'), T('varoName'), T('varoRoleFull'), text, small ? 'small' : '');
  const fxList = fx => `<ul class="ev-fx">${fx.map(UI().eventFx).join('')}</ul>`;

  // ---------- Kammer unter der Hauptstadt: Karte im Planetenfenster ----------
  function firstShift(s, pl) {
    return s.turn === 1 && s.prolog?.done && !s.prolog.skipped && pl?.id === s.factions[0].home &&
      pl.owner === 0 && pl.chamber?.stage === 0 && !pl.chamber.pick0;
  }
  function shiftChoice(s, pl) {
    if (!firstShift(s, pl) || pl.queue.length || G.bl(pl, 'mine')) return false;
    const mine = G.buildingOption(s, pl, 'mine');
    return mine.reqOk && !mine.maxed;
  }
  function shiftCard(s, pl) {
    // Beide Knöpfe benutzen die normale Auftragsvergabe samt Materialprüfung.
    const dig = H().chamberOption(s, pl), mine = G.buildingOption(s, pl, 'mine');
    const order = (key, action, o) => `<div class="shift-order">
      <b>${T(key === 'Dig' ? 'npFirstVaro' : 'npFirstSolen')}</b>
      <p>${T('np' + key + 'Plan')}</p>
      <div class="cost">${UI().costHtml(o.cost, s.factions[0], pl)}</div>
      <button class="btn small" ${action} data-id="${pl.id}" ${o.affordable ? '' : 'disabled'}>${T('np' + key + 'Order')}</button></div>`;
    return `<div class="ruin-card chamber-card first-shift">
      <div class="ruin-head">${I('industry')}<b>${T('npShift')}</b></div>
      ${order('Dig', 'data-action="chamber-dig"', dig)}
      ${order('Mine', 'data-action="build" data-b="mine"', mine)}
      <p>${T(dig.affordable || mine.affordable ? 'npOrderRule' : 'tooExpensive')}</p></div>`;
  }
  function chamberCard(s, pl) {
    const c = pl.chamber; if (!c || pl.owner !== 0) return '';
    if (shiftChoice(s, pl)) return shiftCard(s, pl);
    const steps = [1, 2, 3].map(i => `<span class="dig-step ${c.stage >= i ? 'done' : ''}">${I(i === 3 ? 'star' : i === 2 ? 'research' : 'ruin')}<small>${T('chStep_' + i)}</small></span>`).join('<i class="dig-line"></i>');
    let body;
    if (c.pick0) body = `<p>${T('chPickWait')}</p><div class="actions"><button class="btn ruin" data-action="chamber-show" data-stage="1">${I('next')} ${T('chPickBtn')}</button></div>`;
    else if (c.stage >= 3) body = `<p>${T('chDone')}</p>`;
    else {
      const o = H().chamberOption(s, pl);
      const place = pl.queue.findIndex(q => q.kind === 'chamber');
      const status = place > 0 ? T('npWait', { n: place + 1 }) : pl.queue[0]?.wait > 0 ? T('npMaterials') : T('digRunning');
      let text = T('chNext_' + (c.stage + 1));
      if (firstShift(s, pl)) {
        if (place === 0 && !pl.queue[0].wait) text = T('npDigFirst');
        else if (!o.queued) text = T(pl.queue[0]?.id === 'mine' ? 'npMineFirst' : 'npChamber');
      }
      body = `<p>${text}</p>
        ${o.queued ? `<span class="sub">${I('industry')} ${status}</span>` : `<div class="cost">${UI().costHtml(o.cost, s.factions[0], pl)}</div><div class="actions"><button class="btn ruin" data-action="chamber-dig" data-id="${pl.id}" ${o.affordable ? '' : 'disabled'}>${I('ruin')} ${T('chDig', { n: c.stage + 1 })}</button></div>`}`;
    }
    const reread = c.stage ? `<div class="ch-reread">${[0, 1, 2, 3].filter(i => i <= c.stage).map(i => `<button class="link" data-action="chamber-show" data-stage="${i}">${I('messages')} ${T('chStepShort_' + i)}</button>`).join('')}</div>` : '';
    return `<div class="ruin-card chamber-card"><div class="ruin-head">${I('ruin')}<div class="grow"><b>${T('chamberTitle')}</b><div class="sub">${T('chamberSub')}</div></div></div>
      <div class="dig-steps">${steps}</div>${body}${reread}</div>`;
  }

  // ---------- Aufträge des Rates: fünf Heimataufträge, drei davon öffnen das Fenster ins All ----------
  const pct = v => Math.round(v * 100);
  function taskGoal(s, f, h, t) {
    if (t.id === 'works') return T('htG_works', { a: Math.min(3, G.bl(h, 'factory')), b: Math.min(3, G.bl(h, 'mine')) });
    if (t.id === 'growth') return T('htG_growth', { a: Math.min(2, G.bl(h, 'farm')), b: fmt(Math.floor(Math.min(18, h.pop)*10)/10, 1) });
    return T('htG_' + t.id, { a: t.have, n: t.need });
  }
  // Gemeinsame Hinweise für das Pfadziel, das Fragezeichen und „Zeigen“.
  function pathAdvice(s,id) {
    const f=s.factions[0], h=s.planets[f.home];
    if (!h || h.owner!==0) return null;
    const queued=(kind,key) => h.queue.find(q=>q.kind===kind && (!key || key===q.id));
    const warship=h.queue.find(q=>q.kind==='ship' && D.SHIPS[q.id] && !D.SHIPS[q.id].civil);
    const b={observatory:'radar',port:'spaceport',defend:'battery'}[id];
    const ship=id==='yard' ? 'fighter' : id==='colonyShip' ? 'colony' : null;
    const q=b ? queued('building',b) : id==='yard' ? warship :
      id==='build' ? queued('building') : ship ? queued('ship',ship) : null;
    if (q) {
      const item=T((q.kind==='ship'?'s_':'b_')+q.id);
      return {text:T('tipInQueue',{item})+' '+T('guideNoRepeat'),short:T('guideQueued',{item}),
        target:q.kind==='ship'?'ships':'queue',key:q.id,passive:true};
    }
    const need=ST.Path.need(s,f,id);
    if (need?.inv) return {text:T('pathInvTip',{item:T((need.inv==='ship'?'s_':'b_')+need.id)}),
      short:T('pathInLab'),target:'lab',key:need.id,passive:true};
    if (need?.b) {
      const active=f.research.current===need.b && G.canResearch(f,need.b);
      const n=G.lvl(f,need.b)+1, label=T('t_'+need.b)+' '+n;
      const goal=T('ps_'+id);
      return {text:T(active?'guideStudying':'guideStudy',{label,goal})+
        (n<need.n?' '+T('guideThen',{label:T('t_'+need.b)+' '+need.n}):''),
        short:active?T('guideOngoing',{label}):label,target:'tech',key:need.b,passive:active};
    }
    if (id==='window' && !H().hasObservatory(s,f)) return pathAdvice(s,'observatory') ||
      {text:T('tut_p_observatoryReady'),target:'building',key:'radar'};
    if (id==='chamber' && queued('chamber')) return {text:T('tipDigWait'),short:T('tipDigQueued'),target:'queue',key:'chamber',passive:true};
    if (id==='research' && f.research.current && G.canResearch(f,f.research.current)) {
      const label=T('t_'+f.research.current)+' '+(G.lvl(f,f.research.current)+1);
      return {text:T('guideOngoing',{label})+'. '+T('tut_p_research'),short:T('guideOngoing',{label}),target:'research'};
    }
    if (id==='window' && H().windowReady(s,f)) return {text:T('reqNextTurn'),target:'turn',passive:true};
    if (id==='colonyShip' && !G.bl(h,'spaceport') && H().colonyWait(s,f,h)?.why==='port')
      return pathAdvice(s,'port') || {text:T('cwTip_port'),target:'building',key:'spaceport'};
    if (id==='build' || b || ship || id==='chamber') {
      const o=ship ? G.shipOption(s,h,ship,UI().colonyLoad || ST.Save.getPref('colonyLoad','light')) :
        id==='chamber' ? H().chamberOption(s,h) : G.buildingOption(s,h,b || 'mine');
      if (!o || o.maxed) return null;
      if (ship && !G.bl(h,'shipyard')) {
        const planned=queued('building','shipyard');
        return {text:planned?T('tipInQueue',{item:T('b_shipyard')}):T('needShipyard'),
          target:planned?'queue':'building',key:'shipyard',passive:!!planned};
      }
      if (o.popShort) return {text:T('guideCrew',{n:fmt(o.popNeed,1),have:fmt(h.pop,1)}),target:'home'};
      if (!o.affordable && (o.reqOk || o.possible)) {
        const alt=ST.Requirements.shortage(s,h,o.cost);
        if (alt) return {...alt,text:T('ps_'+id)+'. '+alt.text};
      }
    }
    return null;
  }

  // Ein möglicher nächster Schritt. Nur die vorhandenen Bau- und Auftragsregeln abfragen.
  function taskAdvice(s) {
    const f=s.factions[0], h=s.planets[f.home];
    if (!h || h.owner!==0 || !f.sky) return null;
    const open=H().taskList(s,f).filter(t=>t.done==null);
    const candidates=[], blocked=[];
    function shortage(t,o,item) {
      blocked.push({t,o,item});
    }
    function suggest(t, score, text, target, key) {
      candidates.push({id:t.id,score,text,target,key});
    }
    function building(t,b,level,follow) {
      const o=G.buildingOption(s,h,b);
      if (G.bl(h,b)>=level) return;
      if (h.queue.some(q=>q.kind==='building' && q.id===b)) {
        suggest(t,0,T('tipInQueue',{item:T('b_'+b)})+' '+follow,'queue',b); return;
      }
      if (o.tierNeed) {
        const tier=G.tierOption(s,h);
        if (tier?.possible && tier.affordable)
          suggest(t,3,T('tipRaiseTier',{tier:T('tierName'+tier.tier),item:T('b_'+b),n:o.target}),'tier');
        else if (tier?.possible) shortage(t,tier,T('tierName'+tier.tier));
        else if (tier && !tier.popOk) suggest(t,4,T('guideTierPop',{n:fmt(tier.pop,1),have:fmt(h.pop,1)}),'home');
      } else if (o.reqOk && !o.maxed) {
        if (!o.affordable) shortage(t,o,T('b_'+b));
        else suggest(t,t.need-t.have===1 ? 1 : 2,T('tipBuildHere',{item:T('b_'+b),n:o.target})+' '+follow,'building',b);
      }
    }
    for (const t of open) {
      if (t.have>=t.need) { suggest(t,-1,T('tipFinishTurn'),'turn'); continue; }
      if (t.id==='wall') building(t,'battery',3,T(G.queuedTier(h)>=2?'tipBatteryGoal':'tipBatteryNext'));
      if (t.id==='works') {
        building(t,'mine',3,T('tipWorksNext'));
        building(t,'factory',3,T('tipWorksNext'));
      }
      if (t.id==='growth') {
        if (G.bl(h,'farm')<2) building(t,'farm',2,T('tipFoodNext'));
        else suggest(t,4,T('tipGrowthWait'),'home');
      }
      if (t.id==='guard') {
        const queued=h.queue.find(q=>q.kind==='ship' && D.SHIPS[q.id] && !D.SHIPS[q.id].civil);
        if (queued) suggest(t,0,T('tipGuardWait'),'ships',queued.id);
        else {
          const fighter=G.shipOption(s,h,'fighter');
          if (fighter.reqOk && fighter.affordable)
            suggest(t,t.have===4 ? 1 : 2,T('tipGuardNext',{n:t.need-t.have}),'fighter');
          else if (fighter.reqOk) shortage(t,fighter,T('s_fighter'));
        }
      }
      if (t.id==='scholar') suggest(t,5,T('tipScholarNext',{n:t.need-t.have}),'research');
    }
    // Erst abschließbare Aufgaben und akute Abwehr, dann die kürzeste freie Aufgabe.
    const threat=H().raidOn(f);
    const urgent=a=>threat && ['wall','guard'].includes(a.id) && a.score<=3;
    const rank=a=>a.score<0 ? -2 : urgent(a) ? -1 : a.score;
    const first=candidates.sort((a,b)=>rank(a)-rank(b) || a.score-b.score || Number(b.id==='wall')-Number(a.id==='wall'))[0];
    if (first?.score===0 && G.twoLanes(h) && !urgent(first)) {
      const lane=first.target==='ships'?0:1;
      const other=candidates.find(a=>a.score>0 && a.score<=3 &&
        (lane===1 ? a.target==='fighter' : ['building','tier'].includes(a.target)));
      if (other && !G.laneHead(h,lane) && H().tasksDone(f)+1<H().RULE.tasks)
        return {...other,text:T('guideParallel',{item:T('htN_'+first.id)})+' '+other.text};
    }
    if (first && first.score<4) return first;
    if (blocked.length) {
      const budget=ST.Requirements.budget(s);
      const best=blocked.map(({t,o,item})=>({t,item,alt:ST.Requirements.shortage(s,h,o.cost,budget)}))
        .filter(x=>x.alt).sort((a,b)=>(a.alt.turns??Infinity)-(b.alt.turns??Infinity))[0];
      if (best) return {...best.alt,id:best.t.id,text:T('guideFor',{item:best.item})+' '+best.alt.text};
    }
    return first || (open.length ? {id:open[0].id,text:T('tipCouncilWait'),target:'home'} : null);
  }
  // Auf der Heimatwelt nur eine Zeile; die Aufträge selbst stehen im Auftragsbuch
  function tasksCard(s, pl) {
    const f = s.factions[0];
    if (!f.sky || pl.owner !== 0 || pl.id !== f.home) return '';
    const list = H().taskList(s, f), done = H().tasksDone(f), need = H().RULE.tasks;
    if (done >= list.length) return '';
    const head = H().windowOpen(f) ? T('htShort', { n: done, m: list.length }) : T('htShort', { n: Math.min(done, need), m: need });
    return `<button class="bk-line tasks-line" data-action="open-book" data-tab="side">${I('goal')}<b class="ellipsis">${T('htTitle')}</b><span class="sub grow ellipsis">${head}</span>${I('next')}</button>`;
  }
  // Aufträge des Rates im Auftragsbuch: Zeilen mit Fortschritt, Vorteil und Anheften
  function tasksBook(s) {
    const f = s.factions[0], h = s.planets[f.home];
    const list = H().taskList(s, f), done = H().tasksDone(f), need = H().RULE.tasks;
    const head = H().windowOpen(f) ? T('htHeadOpen', { n: done, m: list.length }) : T('htHead', { n: Math.min(done, need), m: need });
    const pick=taskAdvice(s);
    const guide=pick ? `<div class="council-guide"><div><small>${T('councilPick')}</small>
      <b>${T('htN_'+pick.id)}</b><p>${pick.text}</p></div>
      <button class="btn small" data-action="council-show">${I('next')} ${T('pathGo')}</button></div>` : '';
    const cards = list.sort((a,b)=>Number(b.id===pick?.id)-Number(a.id===pick?.id) ||
      Number(a.done!=null)-Number(b.done!=null)).map(t => UI().taskCard({ icon: t.icon, name: T('htN_' + t.id), goalTxt: h ? taskGoal(s, f, h, t) : '', cur: Math.min(t.have, t.need), goal: t.need, done: t.done != null,
      reward: `<span class="tc-fx">${T('htFx_' + t.fx, { n: pct(t.v) })}</span>`, pin: 'ht:' + t.id, cls: 'tc-council'+(t.id===pick?.id?' tc-pick':'') })).join('');
    return `<h3>${I('goal')} ${T('htTitle')}<span class="count" ${UI().tip(head + '<br><br>' + T('htHelp', { n: need }))}>${H().windowOpen(f) ? done : Math.min(done, need)} / ${H().windowOpen(f) ? list.length : need}</span></h3>
      ${guide}<div class="tc-list">${cards}</div>`;
  }

  // ---------- Rat der Hauptstadt: Mira Solen stellt die Aufträge vor und kommentiert sie ----------
  const solenFig = sz => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="4" data-who="solen" data-color="#6fa8dc" data-talk="1" data-bare="1"></canvas>`;
  const haasFig = sz => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="3" data-who="haas" data-color="#c97a6a" data-talk="1" data-bare="1"></canvas>`;
  const cnFrame = (sub, extra) => UI().vframe(Object.assign({ bg: 'ev:vmbg', kind: 'council', person: solenFig(170), tag: `${I('goal')} ${T('cnName')} · ${T('cnTag')}`, sub, big: true }, extra || {}));
  // Heimatwelt im Seitenfeld öffnen und eine Karte kurz aufleuchten lassen
  function focusHome(sel) {
    const s = S(), h = s.planets[s.factions[0].home]; if (!h || h.owner !== 0) return;
    UI().view = { type: 'planet', id: h.id }; UI().planetTab = 'overview'; ST.Render.R.sel = { type: 'system', id: h.systemId }; UI().renderSide();
    const el = document.querySelector('#side ' + sel); if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('card-pulse'); setTimeout(() => el.classList.remove('card-pulse'), 4200);
  }
  // Einmal in Runde 3: Videobotschaft der Ratsvorsitzenden mit den fünf Aufträgen
  function showCouncil() {
    const s = S(), f = s.factions[0], h = s.planets[f.home];
    if (!f.sky || f.councilIntro != null || s.turn < 3 || !h || h.owner !== 0 || H().windowOpen(f) || H().tasksDone(f) >= H().RULE.tasks) return Promise.resolve();
    f.councilIntro = s.turn;
    const rows = H().taskList(s, f).map(t => `<div class="cn-row">${I(t.icon)}<b>${T('htN_' + t.id)}</b><span class="sub ellipsis">${taskGoal(s, f, h, t)}</span><span class="tag good">${T('htFx_' + t.fx, { n: pct(t.v) })}</span></div>`).join('');
    const steps = [cnFrame(T('cnIntro1')), cnFrame(T('cnIntro2')) + `<div class="cn-list"><div class="vm-reply-head">${I('goal')} ${T('cnListHead')}</div>${rows}</div>`];
    return UI().vmCall({ cls: 'council-call no-chr', top: T('vmIncoming'), who: T('cnName'), role: T('cnRole'), steps, btns: [`${I('next')} ${T('continue')}`, `${I('home')} ${T('cnToHome')}`], connect: true })
      .then(() => focusHome('.tasks-line'));
  }
  // Auftrag erfüllt: ein Satz der Ratsvorsitzenden mit Klang; beim dritten meldet sie sich per Videobotschaft
  async function taskToasts(s, msgs) {
    const f = s.factions[0], need = H().RULE.tasks;
    for (const m of msgs) if (m.homeTask) {
      const n = m.params.n, t = H().TASKS.find(x => x.id === m.homeTask), fx = T('htFx_' + t.fx, { n: pct(t.v) });
      if (n === need && !H().windowOpen(f)) {
        const miss = [];
        if (!H().hasObservatory(s, f)) miss.push(T('b_radar'));
        if (G.lvl(f, 'sensors') < H().winSensors(f)) miss.push(T('t_sensors') + ' ' + H().winSensors(f));
        const say = `${T('cnDone')} ${miss.length ? T('cnDoneMiss', { list: miss.join(', ') }) : T('cnDoneReady')}`;
        await UI().vmCall({ cls: 'council-call no-chr', top: T('vmIncoming'), who: T('cnName'), role: T('cnRole'), connect: true, btns: [T('continue')],
          steps: [cnFrame(say, { tag: `${I('goal')} ${T('cnDoneTag')}` }) + `<div class="story-gain vm-gain"><b>${T('htToast', { task: T('htN_' + t.id), fx })}</b></div>`],
          onStep: () => ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare') });
        continue;
      }
      UI().toast(T('cnToast', { name: T('cnName'), say: T('cnSay_' + t.id), task: T('htN_' + t.id), fx }) + (n < need && !H().windowOpen(f) ? ' ' + T('htToastN', { n, m: need }) : ''), 'gold', 'goal');
      ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare');
    }
  }

  // ---------- Angekündigter Piratenüberfall: Warnung von Oberst Haas, Karte auf der Heimat ----------
  function raidCard(s, pl) {
    const f = s.factions[0];
    if (pl.owner !== 0 || pl.id !== f.home || !H().raidOn(f)) return '';
    const v = H().raidVals(s, f); if (!v) return '';
    const left = Math.max(0, f.raid.at - s.turn);
    return `<div class="ruin-card raid-card"><div class="ruin-head">${I('weapons')}<div class="grow"><b>${T('rdCardT')}</b><div class="sub">${left ? T('rdCardSub', { n: left, c: v.chance }) : T('rdCardSubNow')}</div></div>
      <details class="ht-help"><summary>${I('help')}</summary></details></div><div class="ht-helptext sub">${T('rdCardTip')}</div>
      <div class="rd-vs"><span>${I('event')} ${T('rdPir')} <b>${fmt(v.p)}</b></span><span class="rd-bar"><i style="width:${v.chance}%"></i></span><span>${T('rdOurs')} <b>${fmt(v.def)}</b> ${I('defense')}</span></div></div>`;
  }
  async function showRaidWarn(s, msgs) {
    // Ausgang der Schlacht (der Bericht kam schon): Beute als kurze Meldung; eine Niederlage zeigt die Szene „Überfall“ und der Lagebericht
    for (const x of msgs) if (x.raidDone === 'won') { UI().toast(T(x.key, Object.assign({}, x.params, { planet: esc(x.params.planet) })), x.raidDone === 'won' ? 'gold' : 'bad', 'weapons'); }
    const m = msgs.find(x => x.raidWarn); if (!m) return;
    const f = s.factions[0], h = s.planets[f.home], v = H().raidVals(s, f); if (!v) return;
    const stat = (icon, label, val) => `<div class="col-stat">${I(icon)}<span class="sub">${label}</span><b>${val}</b></div>`;
    const lage = `<div class="col-stats rd-stats">${stat('event', T('rdPir'), fmt(v.p))}${stat('defense', T('rdOurs'), fmt(v.def))}${stat('weapons', T('rdChance'), v.chance + ' %')}</div>
      <div class="rd-helps"><span class="vm-reply-head">${I('help')} ${T('rdHelps')}</span><span class="tag">${I('battery')} ${T('rdHelp_bat')}</span><span class="tag">${I('fleet')} ${T('rdHelp_ships')}</span><span class="tag">${I('credits')} ${T('rdHelp_money')}</span></div>`;
    const steps = [
      UI().vframe({ bg: 'ev:raid', attrs: `data-planet="${h.id}"`, pip: haasFig(84), tag: `${I('sensors')} ${T('rdWarnTag', { planet: esc(h.name) })}`, sub: T('rdWarn', { n: m.params.n }), big: true }),
      UI().vframe({ bg: 'ev:vmbg', kind: 'bridge', person: haasFig(170), tag: `${I('weapons')} ${T('mlIntelName')} · ${T('mlIntelRole')}`, sub: T('rdWarn2'), big: true }) + lage,
    ];
    await UI().vmCall({ cls: 'raid-call urgent no-chr', top: T('vmUrgent'), who: T('mlIntelName'), role: T('mlIntelRole'), steps, btns: [`${I('next')} ${T('continue')}`, `${I('home')} ${T('cnToHome')}`], connect: true, sfx: 'alarm' });
    focusHome('.raid-card');
  }


  // ---------- Erste Male: kurze Videobotschaft einer festen Person mit genau einer Wahl ----------
  const FS_WHO = { trade: { who: 'brandt', seed: 5, col: '#f0c060', bg: 'trade', icon: 'credits' }, patent: { who: 'meral', seed: 8, col: '#5fd3d3', bg: 'lab', icon: 'flask' },
    wear: { who: 'jola', seed: 10, col: '#9fb4c8', bg: 'bridge', icon: 'repair' }, contact: { who: 'nadia', seed: 13, col: '#b48ce0', bg: 'office', icon: 'diplomacy' } };
  const fsFig = (k, sz) => `<canvas class="face fig" width="${sz}" height="${Math.round(sz * 1.15)}" data-species="human" data-seed="${FS_WHO[k].seed}" data-who="${FS_WHO[k].who}" data-color="${FS_WHO[k].col}" data-talk="1" data-bare="1"></canvas>`;
  const invName = key => { const [kind, id] = key.split(':'); return T(({ building: 'b_', ship: 's_', project: 'pj_', tech: 'tc_' })[kind] + id); };
  function fsParams(s, p) {
    const f = s.factions[0], fl = p.fleet != null ? s.fleets.find(x => x.id === p.fleet) : null;
    return { ore:ST.Firsts.N.fieldOre, item: p.key ? invName(p.key) : '', fleet: fl ? esc(fl.name) : '', w: fl ? G.fleetWear(fl) : 0, r: fl ? G.failRisk(G.fleetWear(fl)) * 100 : 0,
      name: p.other != null ? esc(s.factions[p.other].name) : '' };
  }
  const fsFrame = (k, sub, tag) => UI().vframe({ bg: 'ev:vmbg', kind: FS_WHO[k].bg, person: fsFig(k, 170), tag: `${I(FS_WHO[k].icon)} ${tag}`, sub, big: true });
  function greeting(s,p) {
    const b=p.other, other=s.factions[b], rel=s.diplo[0][b];
    const stance=other.traits?.stance || 'defensive';
    const intro=T('envHello',{name:esc(other.name)});
    const advice=ST.Embassy.incoming(s,b) ? T('envIncoming') :
      rel==='war' ? T('env_'+stance) : T('envTalk');
    return [intro,T('envRel_'+rel,{turn:ST.Embassy.truce(s,b)}),advice].join(' ');
  }
  function contactNext(s,p) {
    if (p.kind!=='contact') return '';
    const button=(act,id,label,icon)=>`<button class="btn small" data-action="${act}" data-id="${id}">${I(icon)} ${label}</button>`;
    const systems=(p.systems || []).map(id=>button('env-star',id,esc(s.systems[id].name),'star'));
    const talk=button('env-talk',p.other,T(ST.Embassy.incoming(s,p.other)?'envSeeOffer':'envTalkBtn',
      {name:esc(s.factions[p.other].name)}),'diplomacy');
    return `<div class="env-next">${systems.join('')}${talk}</div>`;
  }
  async function showFirsts(s) {
    const f = s.factions[0];
    while (f.firstPend && f.firstPend.length) {
      const p = f.firstPend[0], k = p.kind, par = fsParams(s, p);
      if (k==='contact' && !s.factions[p.other]?.alive) { f.firstPend.shift(); continue; }
      const opts = ST.Firsts.options(s, f, p);
      const reply = UI().replyBox(T('fsAskHead'), opts.map(o => ({ action: 'first-pick', data: `data-opt="${o.opt}" ${o.can ? '' : 'disabled'}`, label: T('fs' + o.opt.toUpperCase() + '_' + k), hint: !o.can ? '' : T('fsH' + o.opt.toUpperCase() + '_' + k), fx: o.fx })));
      // Verschleiß: Text nach der echten Ausfallgefahr, die Zahlen stehen darunter
      const say = k === 'wear' && par.r > 0 ? 'fsSay_wearHi' : 'fsSay_' + k;
      const stats = k === 'wear' ? `<div class="col-stats" ${UI().tip(T('fsStatTip'))}><div class="col-stat"><span class="sub">${I('repair')} ${T('fsStatWear')}</span><b class="warn">${par.w} %</b></div><div class="col-stat"><span class="sub">${I('fleet')} ${T('fsStatFail')}</span><b class="${par.r ? 'neg' : ''}">${par.r ? T('fsStatFailV', { r: fmt(par.r, 1) }) : T('fsNoRisk')}</b></div></div>` : '';
      const ask = k==='contact' && ST.Embassy.incoming(s,p.other) ? 'envOfferFirst' :
        k==='contact' && opts.some(o=>o.known) ? 'fsKnownContact' :
        opts.some(o => o.opt !== 'c' && o.can) ? 'fsAsk_' + k : 'fsBlocked_' + k;
      const steps = [fsFrame(k, k==='contact'?greeting(s,p):T(say, par), `${T('fsName_' + k)} · ${T('fsTag_' + k)}`) + stats, fsFrame(k, T(ask, par), `${I('help')} ${T('fsFirst_' + k)}`) + reply];
      await UI().vmCall({ cls: 'first-call no-chr', top: T('vmIncoming'), who: T('fsName_' + k), role: T('fsRole_' + k), steps, btns: [`${I('next')} ${T('continue')}`, T('continue')], connect: true,
        onStep: st => { if (st === 0) ST.Audio.jingle('discovery', true) || ST.Audio.sfx('research'); } });
      // Ohne Antwort geschlossen: die Wahl bleibt offen und kommt in der nächsten Runde wieder (beim Kontakt danach kostenlos abwarten)
      if (f.firstPend[0] === p) break;
    }
  }
  function pickFirst(opt) {
    const s = S(), f = s.factions[0], p = f.firstPend && f.firstPend[0]; if (!p) return;
    const fx = ST.Firsts.apply(s, f, p, opt); if (!fx) { ST.Audio.sfx('error'); return; }
    f.firstPend.shift();
    ST.Audio.sfx(opt === 'c' ? 'click' : 'fanfare');
    const par = fsParams(s, p);
    UI().vmReplace && UI().vmReplace(fsFrame(p.kind, T('fsR_' + p.kind + '_' + opt, par), `${I('check')} ${T('fs' + opt.toUpperCase() + '_' + p.kind)}`)
      + `<div class="story-gain vm-gain"><b>${T('fsResult')}</b>${fxList(fx)}</div>` + contactNext(s,p));
    UI().refresh();
  }

  // ---------- Szenen der Kammer (0 = Vorstellung durch Dr. Varo) ----------
  function chamberGain(s, c, st) {
    const f = s.factions[0];
    if (st === 1 && c.pick) return c.pick === 'sky' ? [['+', 'hwSkyStars', c.skyN || 0], ['+', 'hwSkyRing', H().SKY.pick]] : [['+', 'hwGrowth', Math.round(H().FX.growth * 100)]];
    if (st === 2) return c.rp ? [['+', 'rpGain', c.rp]] : c.credits ? [['+', 'creditsGain', c.credits]] : [];
    if (st === 3) return [c.target != null ? ['+', 'hwTarget', esc(s.planets[c.target].name)] : null, ['+', 'hwPlan', Math.round(H().FX.colony * 100)], ['=', f.inv && f.inv['ship:colony'] ? 'hwSpaceOk' : 'hwSpace', 0]].filter(Boolean);
    return [];
  }
  function showChamber(st) {
    const s = S(), f = s.factions[0], pl = s.planets[f.home], c = pl && pl.chamber; if (!c) return Promise.resolve();
    const canPick = st === 1 && c.pick0;
    let tail = '';
    if (canPick) {
      const fx = H().pickFx(s, 0);
      tail = `<div class="pick-q">${I('next')} ${T('chPickQ')}</div><div class="event-opts two pick-opts">${['sky', 'seed'].map(k => `<button class="event-opt" data-action="chamber-pick" data-opt="${k}"><b>${T('chPick_' + k)}</b>${fxList(fx[k])}</button>`).join('')}</div>`;
    } else {
      const gain = chamberGain(s, c, st);
      if (st === 1 && c.pick) tail += `<p class="sub pick-done">${I('check')} ${T('pickDone', { opt: T('chPick_' + c.pick) })}</p><p class="lead story-after">${T('chPickR_' + c.pick)}</p>`;
      if (gain.length) tail += `<div class="story-gain"><b>${T('chrReward')}</b>${fxList(gain)}</div>`;
      if (st === 0) tail += `<div class="why-box">${I('goal')}<div><b>${T('chIntroWhatT')}</b><p>${T('chIntroWhat')}</p></div></div>`;
      tail += `<div class="arr-foot"><span>${st === 0 || st === 3 ? `<button class="btn" data-action="goto-planet" data-id="${pl.id}">${I('planets')} ${esc(pl.name)}</button>` : ''}</span><button class="btn primary" data-action="close-modal">${T('continue')}</button></div>`;
    }
    const target = c.target != null ? esc(s.planets[c.target].name) : '';
    return UI().seqPromise(res => {
      UI().openModal(`<div class="event-modal moment-modal story-modal chamber-modal">
        <div class="event-stage">${scene('chamber', `data-kind="${st}" data-planet="${pl.id}"`)}<div class="disc-badge m-badge story-badge">${T('chBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('ruin')} ${T('chamberTitle')}${st ? ' · ' + T('chStageOf', { n: st }) : ''}</div><h2>${T('chT_' + st)}</h2></div></div></div>
        ${varo(T(st === 3 && !target ? 'chV_3b' : 'chV_' + st, { planet: esc(pl.name), target }))}${tail}</div>`, 'event');
      if (canPick) { const bd = document.querySelector('#modal-root .modal-backdrop'); if (bd) bd.removeAttribute('data-action'); }
      UI().modalCleanup = res;
      ST.Audio.jingle(st === 3 ? 'milestone' : 'discovery', true) || ST.Audio.sfx('research');
    });
  }
  function pickChamber(opt) {
    const s = S(), r = H().pickChamber(s, 0, opt); if (!r) return;
    ST.Audio.sfx('fanfare');
    const box = document.querySelector('#modal-root .chamber-modal'); if (!box) return;
    const c = s.planets[s.factions[0].home].chamber;
    const q = box.querySelector('.pick-q'), opts = box.querySelector('.pick-opts');
    if (q) q.remove();
    if (opts) opts.outerHTML = `<p class="sub pick-done">${I('check')} ${T('pickDone', { opt: T('chPick_' + opt) })}</p><p class="lead story-after">${T('chPickR_' + opt)}</p>
      <div class="story-gain"><b>${T('chrReward')}</b>${fxList(chamberGain(s, c, 1))}</div>
      <div class="arr-foot"><span></span><button class="btn primary" data-action="${s.factions[0].window != null && !s.factions[0].windowSeen ? 'window-show' : 'close-modal'}">${T('continue')}</button></div>`;
    const bd = document.querySelector('#modal-root .modal-backdrop'); if (bd) bd.setAttribute('data-action', 'close-modal');
    UI().refresh();
  }
  // Zu Beginn eines neuen Spiels (einmal)
  function showIntro() {
    const s = S(), f = s.factions[0];
    if (!s.factions[0].sky || f.chamberIntro || s.turn > 1) return Promise.resolve();
    f.chamberIntro = s.turn;
    return showChamber(0);
  }

  // ---------- Fenster ins All ----------
  // Ein Satz, der nur nennt, was zu diesem Zeitpunkt wirklich noch fehlt
  function colonyNext(s, f) {
    const miss = H().colonyMissing(s, f);
    return miss.length ? T('colMiss' + miss.length, { list: miss.map(k => T('colMiss_' + k)).join(T('nsAnd')) }) : T('colReady');
  }
  function showWindow() {
    const s = S(), f = s.factions[0]; if (f.window == null || f.windowSeen) return Promise.resolve();
    f.windowSeen = s.turn;
    const pl = s.planets[f.home], stat = (icon, label, v) => `<div class="col-stat">${I(icon)}<span class="sub">${label}</span><b>${v}</b></div>`;
    const sky = H().skySet(s, 0), hs = s.systems[pl.systemId];
    const names = s.systems.filter(x => x.id !== hs.id && f.explored.includes(x.id)).sort((a, b) => G.dist(a, hs) - G.dist(b, hs)).slice(0, 7).map(x => x.name);
    return UI().seqPromise(res => {
      UI().openModal(`<div class="event-modal moment-modal m-launch window-modal">
        <div class="event-stage">${scene('window', `data-extra="${esc(names.join('|'))}" data-nofade="1"`).replace('height="240"', 'height="330"')}<div class="disc-badge m-badge">${T('winBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('sensors')} ${T('winKicker_' + (f.windowHow || 'sensors'))}</div><h2>${T('winTitle')}</h2></div></div></div>
        ${varo(T('winVaro'))}<p class="lead">${T('winLead_' + (f.windowHow || 'sensors'))}</p>
        <div class="col-stats">${stat('star', T('winKnown'), sky ? sky.size : 0)}${stat('check', T('winNamed'), f.explored.length)}${stat('next', T('winNew'), f.windowNew || 0)}${stat('sensors', T('winRange'), Math.round(G.sensorRange(s, 0)))}</div>
        <div class="why-box">${I('goal')}<div><b>${T('liftNextT')}</b><p>${T('winNext')} ${colonyNext(s, f)}</p></div></div>
        <div class="arr-foot"><span></span><button class="btn primary" data-action="close-modal">${T('arrOk')}</button></div></div>`, 'event moment m-launch');
      UI().modalCleanup = res;
      ST.Audio.jingle('window', true) || ST.Audio.sfx('fanfare');
    });
  }

  // ---------- Aufbruch ins All ----------
  function showLiftoff(planetId) {
    const s = S(), f = s.factions[0], e = f.eraStats || {}, pl = s.planets[planetId] || s.planets[f.home];
    const stat = (icon, label, v) => `<div class="col-stat">${I(icon)}<span class="sub">${label}</span><b>${v}</b></div>`;
    const fl = s.fleets.find(x => x.owner === 0 && x.systemId === pl.systemId && x.dest == null && x.ships.colony > 0);
    const c = s.planets[f.home].chamber, tgt = c && c.target != null && s.planets[c.target].owner == null ? s.planets[c.target] : null;
    return UI().seqPromise(res => {
      UI().openModal(`<div class="event-modal moment-modal m-launch liftoff-modal">
        <div class="event-stage">${scene('liftoff', `data-planet="${pl.id}"`)}<div class="disc-badge m-badge">${T('liftBadge')}</div>
          <div class="event-hero"><div class="grow"><div class="sub">${I('planets')} ${T('liftKicker')}</div><h2>${T('liftTitle')}</h2></div></div></div>
        <p class="lead">${T('liftLead', { planet: esc(pl.name) })}</p>
        <div class="col-stats">${stat('next', T('liftTurn'), e.turn || s.turn)}${stat('research', T('liftLevels'), e.levels || 0)}${stat('factory', T('liftBuildings'), e.buildings || 0)}${stat('fleet', T('liftShips'), e.ships || 0)}</div>
        <div class="why-box">${I('goal')}<div><b>${T('liftNextT')}</b><p>${tgt ? T('liftNextTarget', { target: esc(tgt.name) }) : T('liftNext')}</p></div></div>
        <div class="arr-foot"><span></span><span>${fl ? `<button class="btn" data-action="close-modal">${T('arrOk')}</button> <button class="btn primary" data-action="launch-fleet" data-id="${fl.id}">${I('fleet')} ${T('mLaunchGo')}</button>` : `<button class="btn primary" data-action="close-modal">${T('arrOk')}</button>`}</span></div></div>`, 'event moment m-launch');
      UI().modalCleanup = res;
      ST.Audio.jingle('milestone', true) || ST.Audio.sfx('fanfare');
    });
  }

  // ---------- Begleitende Einführung: Menüpunkte nach und nach ----------
  const guideOn = () => ST.Save.getPref('guide', true);
  // Knopf -> wann er erscheint
  const MENUS = [
    { id: 'diplomacy', btn: '#btn-diplomacy', icon: 'diplomacy', when: (s, f) => f.contacts.length > 0 },
    { id: 'empire', btn: '#btn-empire', icon: 'fleet', when: (s, f) => !!f.launched },
    { id: 'overview', btn: '#btn-overview', icon: 'planets', when: (s, f) => s.planets.filter(p => p.owner === 0).length >= 2 },
    // Auftragsbuch: sobald der Rat seine Aufträge vorgestellt hat oder die Chronik beginnt
    { id: 'chronicle', btn: '#btn-chronicle', icon: 'goal', when: (s, f) => (!!f.sky && s.turn >= 3) || !!(s.story && (s.story.briefed || s.story.chapters.length)) },
    // Post erst mit dem ersten Brief
    { id: 'comm', btn: '#btn-messages', icon: 'mail', when: (s, f) => (s.mail || []).length > 0 },
    { id: 'ships', btn: '#btn-ships', icon: 'shipyard', when: (s, f) => s.planets.some(p => p.owner === 0 && ST.Game.bl(p, 'shipyard')) },
  ];
  const menuOpen = (s, id) => !guideOn() || !s.guide || !!s.guide.menus[id];
  // Nach jedem Neuzeichnen der Leiste: noch nicht eingeführte Knöpfe ausblenden
  function applyMenus(s) {
    if (!s) return;
    if (!s.guide) s.guide = { menus: {}, pend: [] };
    const f = s.factions[0];
    for (const m of MENUS) {
      if (!s.guide.menus[m.id] && m.when(s, f)) { s.guide.menus[m.id] = s.turn; if (s.turn > 1) s.guide.pend.push({ kind: 'menu', id: m.id }); }
      const b = document.querySelector(m.btn); if (!b) continue;
      const open = menuOpen(s, m.id);
      b.classList.toggle('guide-hidden', !open);
      // Erstes Erscheinen merken; was nicht schon beim Start da war, hat einen goldenen Rahmen, bis er zum ersten Mal angeklickt wird.
      // Das gilt auch mit abgeschalteter Einführung.
      const shown = s.guide.shown = s.guide.shown || {};
      if (open && shown[m.id] == null) shown[m.id] = s.turn;
      b.classList.toggle('guide-new', open && shown[m.id] > 1 && !(s.guide.seen && s.guide.seen[m.id]));
    }
    ST.UI.fitTopbar && ST.UI.fitTopbar();
  }
  function markSeen(s, btn) {
    const m = s && s.guide && MENUS.find(q => btn.matches(q.btn)); if (!m) return;
    (s.guide.seen = s.guide.seen || {})[m.id] = s.turn; btn.classList.remove('guide-new');
  }
  // Ein Einführungs-Kärtchen: Symbol, Name, zwei Sätze, ein Knopf
  // Zeiger auf den neuen Knopf oben: leuchtender Ring um den Knopf und ein hüpfender Pfeil, über dem Fenster
  function pointAt(btn) {
    unpoint();
    if (!btn || btn.classList.contains('guide-hidden')) return;
    const r = btn.getBoundingClientRect(); if (!r.width) return;
    const el = document.createElement('div'); el.id = 'guide-pointer';
    el.style.left = (r.left - 4) + 'px'; el.style.top = (r.top - 4) + 'px'; el.style.width = (r.width + 8) + 'px'; el.style.height = (r.height + 8) + 'px';
    el.innerHTML = `<i class="gp-ring"></i><span class="gp-arrow">${I('up')}<b>${T('guideHere')}</b></span>`;
    document.body.appendChild(el);
  }
  function unpoint() { const o = document.getElementById('guide-pointer'); if (o) o.remove(); }
  // Lichtpunkt fliegt vom Knopf im Fenster zum Knopf oben
  function flyTo(fromEl, btn) {
    return new Promise(done => {
      if (!fromEl || !btn) return done();
      const a = fromEl.getBoundingClientRect(), b = btn.getBoundingClientRect();
      const o = document.createElement('div'); o.className = 'guide-fly';
      o.style.left = (a.left + a.width / 2) + 'px'; o.style.top = (a.top + a.height / 2) + 'px';
      document.body.appendChild(o);
      requestAnimationFrame(() => requestAnimationFrame(() => { o.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(0.6)`; }));
      setTimeout(() => { o.remove(); done(); }, 700);
    });
  }
  function introCard(icon, kicker, title, text, go, sceneHtml, pointBtn) {
    return UI().seqPromise(res => {
      UI().openModal(`<div class="event-modal guide-modal">
        ${sceneHtml ? `<div class="guide-scene">${sceneHtml}</div>` : ''}
        <div class="guide-head"><span class="guide-ico">${I(icon)}</span><div class="grow"><div class="sub">${kicker}</div><h2>${title}</h2></div></div>
        <p class="lead">${text}</p>
        <p class="sub guide-off">${I('info')} ${T('guideOffHint')}</p>
        <div class="arr-foot"><span></span><span>${go ? `<button class="btn" data-action="close-modal">${T('arrOk')}</button> ${go}` : `<button class="btn primary" data-action="close-modal">${T('arrOk')}</button>`}</span></div></div>`, 'event guide');
      UI().modalCleanup = () => { unpoint(); res(); };
      const card = document.querySelector('#modal-root .guide-modal');
      if (pointBtn) setTimeout(() => { if (card && card.isConnected) pointAt(pointBtn); }, 350);
      ST.Audio.sfx('discovery');
    });
  }
  // Nach dem Zug: neue Menüpunkte und Bauwerke vorstellen (höchstens drei Kärtchen, der Rest als kurze Meldung)
  async function showIntros(s, msgs) {
    if (!s.guide) applyMenus(s);
    const list = s.guide.pend.splice(0);
    for (const m of msgs) if (m.key === 'msgNewBuilding' && m.newBuilding) list.push({ kind: 'building', id: m.newBuilding, why: m.params.why, fill: m.params.fill });
    if (!list.length) return;
    if (!guideOn()) { for (const x of list.filter(x => x.kind === 'building')) UI().toast(T('newBuildingToast', { b: T('b_' + x.id) }), 'good', x.id); return; }
    let shown = 0;
    for (const x of list) {
      if (shown >= 3) { UI().toast(x.kind === 'menu' ? T('guideMenuToast', { m: T('gm_' + x.id) }) : T('newBuildingToast', { b: T('b_' + x.id) }), 'good', 'info'); continue; }
      shown++;
      if (x.kind === 'menu') {
        const m = MENUS.find(q => q.id === x.id);
        await introCard(m.icon, T('guideKicker'), T('gm_' + x.id), T('gmText_' + x.id), `<button class="btn primary" data-action="guide-open" data-id="${x.id}">${I(m.icon)} ${T('guideOpen')}</button>`, null, document.querySelector(m.btn));
      } else {
        const home = s.planets[s.factions[0].home];
        const sc = `<canvas class="scene" width="120" height="120" data-scene="${x.id}" data-ptype="${home ? home.type : 'terran'}"></canvas>`;
        await introCard(x.id, T('guideBKicker'), T('b_' + x.id), T('gbWhy_' + x.why, { p: x.fill || 0 }) + ' ' + T('gbText_' + x.id + (x.id === 'depot' && x.fill >= 85 ? '_full' : '')), home && home.owner === 0 ? `<button class="btn primary" data-action="guide-build" data-id="${home.id}" data-b="${x.id}">${I('factory')} ${T('guideToBuild')}</button>` : '', sc);
      }
    }
  }
  // Einen gerade erschienenen Menüpunkt sofort vorstellen (z. B. die Post mit dem ersten Brief); true, wenn ein Kärtchen kam
  async function introMenu(s, id) {
    applyMenus(s);
    const i = s.guide.pend.findIndex(x => x.kind === 'menu' && x.id === id);
    if (i < 0) return false;
    s.guide.pend.splice(i, 1);
    if (!guideOn()) return false;
    const m = MENUS.find(q => q.id === id);
    await introCard(m.icon, T('guideKicker'), T('gm_' + id), T('gmText_' + id), `<button class="btn primary" data-action="guide-open" data-id="${id}">${I(m.icon)} ${T('guideOpen')}</button>`, null, document.querySelector(m.btn));
    return true;
  }
  // Aus dem Kärtchen öffnen: erst fliegt ein Lichtpunkt nach oben zum Knopf, dann öffnet er sich.
  // Das Leuchten oben bleibt, bis der Spieler den Knopf selbst anklickt.
  async function openMenu(id, fromEl) {
    const m = MENUS.find(q => q.id === id); const b = m && document.querySelector(m.btn);
    unpoint();
    await flyTo(fromEl, b);
    UI().closeModal();
    if (!b) return;
    b.classList.add('guide-pop'); setTimeout(() => b.classList.remove('guide-pop'), 900);
    // Post: gleich den neuesten ungelesenen Brief aufschlagen
    const s = S(), un = id === 'comm' && (s.mail || []).filter(x => !x.read);
    if (un && un.length) UI().openComm(un[un.length - 1].id, true); else b.click();
  }

  // Bauliste: gesperrte Bauwerke stehen nur im Forschungsbaum; hier nur ein Hinweis, wie viele noch kommen
  // Bauliste: Gesperrtes ausblenden (Bauwerke, Projekte, Schiffe). Schiffe, denen nur die Werftstufe fehlt, bleiben sichtbar.
  function shown(s, pl, b, kind) {
    if (!guideOn()) return true;
    const f = s.factions[pl.owner];
    if (kind === 'project') { const o = G.projectOption(s, pl, b); return o.reqOk || o.queued || !!(pl.done && pl.done[b] != null); }
    if (kind === 'ship') { const d = D.SHIPS[b]; return (G.reqMet(f, d.req) && G.invented(f, 'ship', b)) || pl.queue.some(q => q.kind === 'ship' && q.id === b) || s.fleets.some(fl => fl.owner === pl.owner && fl.ships[b] > 0); }
    const o = G.buildingOption(s, pl, b);
    return o.reqOk || G.bl(pl, b) > 0 || pl.queue.some(q => q.kind === 'building' && q.id === b);
  }
  const buildFilter = (s, pl, b, kind) => shown(s, pl, b, kind);
  function lockedLine(s, pl, list, kind) {
    if (!guideOn()) return '';
    const hidden = list.filter(b => !shown(s, pl, b, kind)).length;
    const tag = kind === 'ship' ? 'div' : 'li';
    return hidden ? `<${tag} class="b-more${kind === 'ship' ? ' b-more-grid' : ''}"><span class="b-more-ico">${I('lock')}</span><span class="grow sub">${T(kind === 'ship' ? 'bMoreShip' : kind === 'project' ? 'bMoreProj' : 'bMore', { n: hidden })}</span><button class="btn small fixed" data-action="open-research">${I('research')} ${T('btnResearch')}</button></${tag}>` : '';
  }

  ST.HomeUI = { colonyNext, showFirsts, pickFirst, raidCard, showRaidWarn, showCouncil, focusHome, tasksCard, tasksBook, taskAdvice, pathAdvice, taskToasts, showWindow, shiftChoice, chamberCard, showChamber, pickChamber, showIntro, showLiftoff, applyMenus, markSeen, showIntros, introMenu, openMenu, buildFilter, lockedLine, guideOn, MENUS };
})();
