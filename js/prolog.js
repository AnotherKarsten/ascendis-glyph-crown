// Ascendis: Glyph Crown – Prolog „Nachtpatrouille“: Der Spieler fliegt einen Jäger im eigenen System, findet im
// Trümmergürtel einen Glyphenstein, entkommt den Schwarzflaggen und erfährt nach der Heimkehr, warum ihm die Welt gehört.
// Rein erzählerisch: Der Prolog ändert nichts am Spielstand (kein Vorteil, die KI spielt nach denselben Regeln).
(function () {
  const T = (k, p) => ST.T(k, p), G=ST.Game;
  const I = (n, c) => ST.icon(n, c);
  const UI = () => ST.UI, Rn = () => ST.Render;
  const esc = s => ST.UI.esc(s);
  const TAU = Math.PI * 2;
  const SKIP = 'prolog-skip';
  const P = { on: false, sys: null, k: 1, kT: 1 };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const guard = p => Promise.race([p, P.abortP]);

  // ---------- Bühne auf der Karte ----------
  // Lokale Koordinaten in Einheiten der Planetenbahnen (Bahn i = 18 + 11·i), Mittelpunkt = Stern; Bildschirm = Mitte + lokal · sz
  function homeLocal() {
    const pl = UI().state.planets[P.home], i = Math.max(0, P.hIdx), orbit = 18 + i * 11;
    const ang = Rn().R.time * (0.12 / (i + 1)) + pl.seed;
    return { x: Math.cos(ang) * orbit, y: Math.sin(ang) * orbit };
  }
  
  function newShip(pos) { return { x: pos.x, y: pos.y, ang: Math.atan2(pos.y, pos.x), trail: [], a: 1 }; }

  function update(dt) {
    const lead = P.ships[0], wing = P.ships[1];
    if (!lead) return;
    // Ziel des Führungsjägers: Punkt (oder Funktion, z. B. die wandernde Heimatwelt)
    const tgt = typeof P.to === 'function' ? P.to() : P.to;
    if (tgt) {
      const dx = tgt.x - lead.x, dy = tgt.y - lead.y, d = Math.hypot(dx, dy);
      const sp = Math.min(P.speed || 34, 6 + d * 2.4);
      if (d > 0.4) { lead.x += dx / d * Math.min(d, sp * dt); lead.y += dy / d * Math.min(d, sp * dt); turn(lead, Math.atan2(dy, dx), dt); }
      if (d < (P.arriveR || 2.5) && P.arrive) { const a = P.arrive; P.arrive = null; a(); }
    } else {
      // Warten: sanftes Kreisen um den Ankerpunkt
      const c = P.anchor || { x: lead.x, y: lead.y }, a = Rn().R.time * 0.7;
      const ax = c.x + Math.cos(a) * 3, ay = c.y + Math.sin(a) * 3;
      lead.x += (ax - lead.x) * Math.min(1, dt * 1.5); lead.y += (ay - lead.y) * Math.min(1, dt * 1.5); turn(lead, a + Math.PI / 2, dt);
    }
    // Kade folgt versetzt hinter dem Heck
    if (wing) {
      const bx = lead.x - Math.cos(lead.ang) * 7 - Math.sin(lead.ang) * 5, by = lead.y - Math.sin(lead.ang) * 7 + Math.cos(lead.ang) * 5;
      const dx = bx - wing.x, dy = by - wing.y, d = Math.hypot(dx, dy);
      wing.x += dx * Math.min(1, dt * 2.6); wing.y += dy * Math.min(1, dt * 2.6);
      turn(wing, d > 0.6 ? Math.atan2(dy, dx) : lead.ang, dt);
    }
    for (const s of P.ships) { s.trail.unshift({x:s.x,y:s.y}); if (s.trail.length>18) s.trail.pop(); }
  }
  function turn(s, want, dt) { let d = want - s.ang; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; s.ang += d * Math.min(1, dt * 5); }

  // Wird von der Karte aufgerufen, nachdem die Planeten des Heimatsystems gezeichnet sind
  function draw(ctx, state, p, sz, t, planets) {
    if (!P.on && !P.fading) return;
    const dt = Math.max(0, Math.min(0.05, t - (P.lastT || t))); P.lastT = t;
    P.k += (P.kT - P.k) * Math.min(1, dt * (P.kT < P.k ? 1.1 : 1.6));
    if (P.fading && Math.abs(P.k - 1) < 0.015) { P.k = 1; P.fading = false; Rn().R.pro = null; }
    P.hIdx = planets.findIndex(x => x.id === P.home);
    P.belt = 18 + Math.max(0, planets.length - 1) * 11 + 30;
    if (!P.on) return;
    update(dt);
    if(P.departing){
      const h=homeLocal(), map=ctx.canvas.getBoundingClientRect();
      P.match={x:map.left+p.x+h.x*sz,y:map.top+p.y+h.y*sz,r:(2.2+P.planet.size*.75)*sz};
    }
    if(P.scene!=='map')return;
    const S = (x, y) => ({ x: p.x + x * sz, y: p.y + y * sz });
    // Trümmergürtel: viele Brocken auf einem breiten Ring, langsam kreisend
    const rnd = Rn().mulberry(4711);
    for (let i = 0; i < 190; i++) {
      const a = rnd() * TAU + t * 0.006, r = P.belt + (rnd() + rnd() - 1) * 9, s = (0.35 + rnd() * 0.75) * Math.min(2.4, sz * 0.5), b = 120 + Math.floor(rnd() * 60);
      const q = S(Math.cos(a) * r, Math.sin(a) * r);
      ctx.fillStyle = `rgba(${b},${b - 12},${b - 26},${0.55 + rnd() * 0.35})`;
      ctx.beginPath(); ctx.ellipse(q.x, q.y, s * 1.4, s, a, 0, TAU); ctx.fill();
    }
    // Signal bzw. Stein
    if (P.sig) {
      const q = S(P.sig.x, P.sig.y);
      if (!P.stone) {
        const ph = (t * 0.9) % 1, bl = 0.5 + 0.5 * Math.sin(t * 6 + Math.sin(t * 3));
        ctx.strokeStyle = `rgba(200,160,255,${0.9 * (1 - ph)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 6 + ph * 34, 0, TAU); ctx.stroke();
        glowAt(ctx, q.x, q.y, 22, '200,160,255', 0.5 + 0.4 * bl);
        ctx.fillStyle = '#efe4ff'; ctx.beginPath(); ctx.arc(q.x, q.y, 3.2, 0, TAU); ctx.fill();
      } else if (!P.dust || t - P.dust < 2.5) {
        // Der Stein: dunkler Brocken mit violett glimmenden Zeichen, zerfällt nach dem Strahl zu Staub
        const k = P.dust ? Math.min(1, (t - P.dust) / 2.5) : 0, r = 9 * Math.min(1.6, sz * 0.35);
        // Aufglühen: Der Stein erwacht und vertreibt die Schwarzflaggen
        if (P.flare != null && !P.dust) {
          const ft = t - P.flare, up = Math.min(1, ft / 0.6);
          glowAt(ctx, q.x, q.y, r * (4 + 3 * up) + 6 * Math.sin(t * 7), '215,185,255', 0.35 + 0.45 * up);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 3; i++) { const ph = ((ft * 0.8) + i / 3) % 1; ctx.strokeStyle = `rgba(215,185,255,${0.7 * (1 - ph) * up})`; ctx.lineWidth = 2.5 - ph * 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, r + ph * 90, 0, TAU); ctx.stroke(); }
          ctx.restore();
        }
        ctx.save(); ctx.globalAlpha = 1 - k;
        glowAt(ctx, q.x, q.y, r * 3, '190,140,255', 0.35 + 0.25 * Math.sin(t * 3));
        ctx.fillStyle = '#2a2433'; ctx.strokeStyle = '#4a405a'; ctx.lineWidth = 1; ctx.beginPath();
        const rr = Rn().mulberry(99); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, d = r * (0.75 + rr() * 0.35); ctx[i ? 'lineTo' : 'moveTo'](q.x + Math.cos(a) * d * 1.3, q.y + Math.sin(a) * d); } ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = `rgba(215,180,255,${0.5 + 0.5 * Math.sin(t * 4)})`; ctx.lineWidth = 1.2; ctx.beginPath();
        const rg = Rn().mulberry(7); for (let i = 0; i < 6; i++) { const x = q.x + (rg() - 0.5) * r * 1.6, y = q.y + (rg() - 0.5) * r; ctx.moveTo(x, y); ctx.lineTo(x + (rg() - 0.5) * r * 0.7, y + (rg() - 0.5) * r * 0.5); } ctx.stroke();
        ctx.restore();
        if (k > 0) { const rp = Rn().mulberry(5); for (let i = 0; i < 40; i++) { const a = rp() * TAU, d = k * (10 + rp() * 40); ctx.fillStyle = `rgba(200,180,230,${0.7 * (1 - k)})`; ctx.fillRect(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, 1.6, 1.6); } }
      }
      if (P.want === 'signal') { P.hit = { x: q.x, y: q.y, r: 30 }; ring(ctx, q.x, q.y, 18, t); tag(ctx, q.x, q.y - 28, T('proSignal')); }
    }
    // Lichtstrahl vom Stein zur Hauptstadt
    if (P.beam != null && t - P.beam < 2.6) {
      const k = (t - P.beam) / 2.6, a = Math.sin(Math.min(1, k * 1.4) * Math.PI), q0 = S(P.sig.x, P.sig.y), h = homeLocal(), q1 = S(h.x, h.y);
      const grow = Math.min(1, (t - P.beam) / 0.35), qx = q0.x + (q1.x - q0.x) * grow, qy = q0.y + (q1.y - q0.y) * grow;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const [w, al] of [[14, 0.12], [6, 0.35], [2, 0.95]]) { ctx.strokeStyle = `rgba(215,185,255,${al * a})`; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q0.x, q0.y); ctx.lineTo(qx, qy); ctx.stroke(); }
      if (grow >= 1) glowAt(ctx, q1.x, q1.y, 40, '215,185,255', 0.8 * a);
      ctx.restore();
    }
    // Schiffe mit Triebwerksspur
    const fSz = Math.max(9, Math.min(19, 2.8 * sz + 4));
    const col = state.factions[0].color;
    P.ships.forEach(s => shipAt(ctx, S, s, fSz, col, 'fighter'));
    // Heimkehr: die Heimatwelt leuchtet als Ziel
    if (P.want === 'home') { const h = homeLocal(), q = S(h.x, h.y), pr = (2.2 + state.planets[P.home].size * 0.75) * sz; P.hit = { x: q.x, y: q.y, r: pr + 16 }; ring(ctx, q.x, q.y, pr + 9, t); tag(ctx, q.x, q.y - pr - 18, state.planets[P.home].name); }
  }
  function glowAt(ctx, x, y, r, rgb, a) {
    if (r <= 0 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function ring(ctx, x, y, r, t) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save(); ctx.strokeStyle = `rgba(240,180,41,${0.6 + 0.4 * pulse})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * 10;
    ctx.beginPath(); ctx.arc(x, y, r + pulse * 3, 0, TAU); ctx.stroke(); ctx.restore();
  }
  function tag(ctx, x, y, text) {
    if (!text) return;
    ctx.font = '600 12px system-ui, sans-serif'; const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = 'rgba(10,14,26,0.85)'; ctx.strokeStyle = 'rgba(240,180,41,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - 10, w, 20, 10) : ctx.rect(x - w / 2, y - 10, w, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd27a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function shipAt(ctx, S, s, size, col, cls) {
    if (s.a <= 0.01 || s.hidden) return;
    ctx.save(); ctx.globalAlpha = s.a; ctx.globalCompositeOperation = 'lighter';
    s.trail.forEach((q, i) => { if (i % 2) return; const v = S(q.x, q.y); glowAt(ctx, v.x, v.y, 2 + i * 0.45, cls === 'fighter' ? '255,190,120' : '255,110,80', 0.28 * (1 - i / s.trail.length)); });
    ctx.restore();
    ctx.save(); ctx.globalAlpha = s.a;
    const v = S(s.x, s.y), moving = s.trail.length > 2 && Math.hypot(s.trail[0].x - s.trail[2].x, s.trail[0].y - s.trail[2].y) > 0.15;
    Rn().drawShipIcon(ctx, v.x, v.y, size, col, s.ang, cls, { thrust: moving ? 1 : 0.3 });
    ctx.restore();
  }

  // Ein Dialogschritt kann mehrere kurze Antworten enthalten. Zeilennummern entsprechen den beiden Sprachfassungen.
  const speakers = 'FDFFDFKDK-KDKKDK--DKDKDKXKXKDKDKDDKDKDKDKDDKDSDSS--KFDFDFDFDFFDFFDFDDVDVVKSDSSVKDK-D-VVSDSDVDKDKKDK-KDKD' + 'DSSSSVD';
  const names = { F:'npFather', D:'npYou', K:'proKade', S:'cnName', V:'varoName', X:'npUnknown' };
  const line = i => T('np'+i, {planet:P.planet.name});
  // Eigenes Visier statt eines vorgegebenen Gesichts. Der fremde Sender bleibt anonym.
  function portrait(k,active) {
    const talk='data-bare="1" data-talk="'+(active?'1':'0')+'"';
    if (k==='V') return UI().figure('varo',52,talk);
    if(k==='D')return '<svg viewBox="0 0 56 60" aria-hidden="true"><path fill="#475a78" d="M1 60v-7l17-10h20l17 10v7"/><path fill="#101c33" stroke="#d3ae70" d="M14 35h28l-3 15-11 7-11-7z"/><path fill="#a8bdce" d="M9 29V19Q10 3 28 3t19 16v14l-8 9-11 6-12-6z"/><path d="M11 20Q28 13 45 20v9l-8 8H19l-8-8z" fill="#121e37" stroke="#ffe0a2" stroke-width="2"/><path fill="#417e9f" d="M13 21q14-5 30 0l-20 1-10 6z"/><path fill="#ffd379" d="M25 4h6v10h-6zM6 22h5v13H6zM45 22h5v13h-5z"/><path stroke="#203041" stroke-width="2" d="M23 41h10M25 44h6"/></svg>';
    if(k==='X')return '<svg viewBox="0 0 56 60" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="28" cy="30" r="22" opacity=".45"/><path stroke-width="2" d="M2 30h8l4-9 5 18 6-28 6 38 6-28 4 16 4-7h9"/></g></svg>';
    const attr={F:'data-elder="1" data-seed="5"',K:'data-advisor="1"',S:'data-who="solen" data-seed="4"'}[k];
    return '<canvas class="face" width="52" height="60" data-species="human" data-color="'+(k==='F'?'#9d7242':P.color)+'" '+talk+' '+attr+'></canvas>';
  }
  function hud(s) {
    const el = P.el = document.createElement('div');
    el.id='prolog-hud';
    el.innerHTML = '<div class="pro-click"></div><i class="pro-bar top"></i><i class="pro-bar bot"></i>'+
      '<div class="np-stage"><canvas width="1360" height="640" aria-hidden="true"></canvas></div>'+
      '<div class="pro-cap"><small></small><b></b></div><button class="btn pro-skip">'+T('proSkip')+'</button>'+
      '<button class="pro-goal" hidden><span class="pro-goal-ico">'+I('goal')+'</span><span><b></b><small></small></span></button>'+
      '<section class="np-card" hidden><div class="np-content" aria-live="polite"></div><div class="np-nav"><button type="button" class="btn small np-auto" aria-pressed="true">'+T('npAuto')+'</button><div class="np-buttons"></div></div></section>'+
      '<div class="pro-title" hidden></div>';
    document.body.append(el);
    P.screen=el.querySelector('.np-stage');
    P.card=el.querySelector('.np-card');
    P.buttons=el.querySelector('.np-buttons');
    P.goal=el.querySelector('.pro-goal');
    P.auto=!P.still;
    const auto=P.mode=el.querySelector('.np-auto');
    const sync=()=>{ auto.setAttribute('aria-pressed',String(P.auto));el.classList.toggle('np-autoplay',P.auto); };
    sync();
    auto.onclick=()=>{P.auto=!P.auto;sync();auto.blur();};
    const click=el.querySelector('.pro-click');
    const hit=e=>{
      const r=document.getElementById('map').getBoundingClientRect();
      return P.want && P.hit && Math.hypot(e.clientX-r.left-P.hit.x,e.clientY-r.top-P.hit.y)<=P.hit.r;
    };
    click.onmousemove=e=>{click.style.cursor=hit(e)?'pointer':'default';};
    click.onclick=e=>{if(hit(e)) P.goal.click();};
    el.querySelector('.pro-skip').onclick=()=>P.abort();
    P.key=e=>{
      if (!P.on || e.repeat || !['Enter',' '].includes(e.key) || el.contains(e.target) && e.target.tagName==='BUTTON') return;
      e.preventDefault();
      if (P.want && !P.goal.disabled) P.goal.click();
      else if (!P.card.hidden && P.buttons.childElementCount===1) P.buttons.firstElementChild.click();
    };
    window.addEventListener('keydown',P.key);
    const cv=P.screen.firstElementChild, ctx=cv.getContext('2d');
    ctx.scale(2,2);
    const prev=P.prev=document.createElement('canvas');
    prev.width=cv.width;prev.height=cv.height;
    let last=-1,previous=performance.now();
    P.clock=previous;
    const frame=stamp=>{
      if(!P.on || P.el!==el)return;
      // Dialog und Film teilen die sichtbare Spielzeit. Keine nachgeholten Sätze
      // bei einem Tabwechsel oder einem langsamen Bild.
      const dt=document.hidden?0:Math.min(120,Math.max(0,stamp-previous));
      previous=stamp;
      const now=P.clock+=dt;
      P.speaking?.(dt);
      if(P.waiting && now>=P.waiting.until){
        const done=P.waiting.done;
        P.waiting=null;
        done();
      }
      if(P.scene && P.scene!=='map' && !P.departing && now-last>=22){
        last=now;
        try{
          ST.Patrol.draw(ctx,P,now/1000);
          const blend=1-(now/1000-P.since)/P.dissolve;
          if(blend>0 && P.dissolve){
            ctx.save();ctx.globalAlpha=Math.min(1,blend*blend*(3-2*blend));
            ctx.drawImage(prev,0,0,680,320);ctx.restore();
          }
        } catch(e){ console.error(e); P.abort();return; }
      }
      P.raf=requestAnimationFrame(frame);
    };
    P.raf=requestAnimationFrame(frame);
  }
  function scene(id, act, place) {
    if (act) P.act=act;
    const now=P.clock/1000;
    if(id!==P.scene){
      const cut= !P.scene || id==='map' || P.scene==='map' || P.still;
      P.dissolve=cut?0.001:['hit','gap','loop','place','crowned','rise','reply','greet'].includes(id)?.16:.72;
      if(!cut)P.prev.getContext('2d').drawImage(P.screen.firstElementChild,0,0);
      P.since=now;
    }
    P.scene=id;
    P.el.dataset.scene=id;
    P.el.querySelector('.pro-cap small').textContent=T('proTitle')+'   ·   '+P.act+' / 5';
    P.el.querySelector('.pro-cap b').textContent=T(place || 'npAct'+P.act,{planet:P.planet.name});
  }
  // Ein Klick schaltet genau eine Zeile weiter. Aktionen dürfen dabei zu Ende spielen.
  const readingTime=words=>Math.max(3300,1250+words.trim().split(/\s+/).length*440+(words.match(/[.…?!]/g)||[]).length*285);
  const minimumShot={0:2100,2:2450,6:1600,8:1100,18:950,19:2650,26:950,31:1400,36:1650,
    37:2350,42:2150,61:1750,62:1800,63:1650,69:2050,71:1650,72:2700,77:2400,90:1250,91:2800,92:1700,104:1700,105:4600,106:4600,107:3500,108:3100,109:3000,110:2400,npLast:5100};
  function timer(dt,duration){
    if(!P.auto)return false;
    P.reading+=dt;
    P.el.style.setProperty('--reading',Math.min(1,P.reading/duration));
    return P.reading>=duration;
  }
  async function page(start,end=start,action='proNext') {
    for(let i=start;i<=end;i++){
      const k=speakers[i], words=line(i), side=k==='D'?' np-mine':'';
      const body='<div class="np-row np-'+k+side+'"><div class="np-portrait" aria-hidden="true">'+portrait(k,true)+
        '</div><div class="np-speech"><b>'+T(names[k])+'</b><span>'+esc(words)+'</span></div></div>';
      const result=await promptPage(i,body,i===end?action:'proNext',readingTime(words));
      if(i===end)return result;
    }
  }
  function promptPage(id,body,action,duration=0) {
    const content=P.card.querySelector('.np-content');
    content.innerHTML=body;
    content.scrollTop=0;
    P.el.dataset.page=id;
    P.card.hidden=false;
    P.card.classList.toggle('np-short',typeof id==='string');
    UI().faces=[...document.querySelectorAll('canvas.face')];
    P.buttons.replaceChildren();
    const face=content.querySelector('canvas');
    P.lineAt=P.clock/1000;
    P.reading=0;
    const choice=action==='choose';
    const min=P.still?360:Math.max(480,minimumShot[id]||0);
    P.mode.hidden=choice;
    return guard(new Promise(resolve=>{
      const finish=(key,manual)=>{
        if(P.card.hidden || !P.on || !P.speaking) return;
        P.speaking=null;
        if(manual) ST.Audio.sfx('click');
        P.card.hidden=true; resolve(key);
      };
      let elapsed=0,ready=false;
      P.speaking=dt=>{
        elapsed+=dt;
        if(!ready && elapsed>=min){
          ready=true;
          for(const b of P.buttons.children)b.disabled=false;
        }
        if(face && elapsed>Math.max(1200,content.textContent.length*49))face.dataset.talk='0';
        if(!choice && timer(dt,duration) && ready)finish(action,false);
      };
      P.buttons.classList.toggle('np-timed',!choice);
      P.el.style.setProperty('--reading','0');
      for(const key of choice?['npA','npB']:[action]){
        const b=document.createElement('button');
        b.className='btn '+(choice?'np-choice':'primary pro-next');
        b.disabled=true;
        b.textContent=T(key==='proNext'?'npNextLine':key);
        b.dataset.step=key;
        b.onclick=e=>{if(ready && e.detail<=1)finish(key,true);};
        P.buttons.append(b);
      }
    }));
  }
  function goal(id,want) {
    const g=P.goal;
    g.querySelector('b').textContent=line(id);
    g.querySelector('small').textContent=line(id+1);
    g.hidden=false; g.disabled=true; P.want=want; P.hit=null;
    P.mode.hidden=false; P.el.append(P.mode);
    P.reading=0; P.el.style.setProperty('--reading','0');
    const duration=Math.max(4800,readingTime(g.textContent));
    return guard(new Promise(resolve=>{
      let elapsed=0;
      const finish=manual=>{
        if(!P.want || g.disabled)return;
        g.hidden=true; g.onclick=null; P.want=null; P.hit=null; P.speaking=null;
        P.card.querySelector('.np-nav').prepend(P.mode);
        if(manual)ST.Audio.sfx('select');
        resolve();
      };
      g.onclick=e=>{if(e.detail<=1)finish(true);};
      P.speaking=dt=>{
        elapsed+=dt;
        if(elapsed>=550 && P.hit)g.disabled=false;
        if(timer(dt,duration))finish(false);
      };
    }));
  }
  function fly(to,speed=38,r=2.5) {
    P.to=to; P.arriveR=r; P.speed=speed;
    return guard(new Promise(resolve=>{
      P.arrive=()=>{P.to=null; P.anchor=typeof to==='function'?to():to; resolve();};
    }));
  }
  const pause=ms=>guard(new Promise(done=>{
    P.waiting={until:P.clock+(P.still?Math.min(ms,140):ms),done};
  }));
  const caption=(key,button='proNext')=>promptPage(key,'<p class="np-caption">'+T(key)+'</p>',button,readingTime(T(key)));
  async function patrol() {
    scene('bed',1);
    await page(0,1);
    scene('hands'); await page(2);
    scene('bed');
    await page(3,5);
    scene('orbit',1,'npHome');
    ST.Audio.jingle('launch',true);
    await page(6,7);
    scene('window');
    await page(8,8,'np9');
    scene('greet');
    await pause(3100);
    if(P.still) await caption('npBlink');
    scene('orbit',1,'npHome');
    await page(10,11);
    await page(12);
    const home=homeLocal(), br=P.belt||80, ang=(home.x>0?Math.PI:0)+(home.y>0?-0.22:0.22);
    P.ships=[newShip(home),newShip(home)];
    P.sig={x:br*Math.cos(ang),y:br*Math.sin(ang)};
    scene('map',2);
    ST.Audio.sfx('incoming');
    await page(13,15);
    await goal(16,'signal');
    await fly({x:P.sig.x*0.87,y:P.sig.y*0.87});
    P.stone=true;
    ST.Audio.jingle('discovery',true);
    scene('stone');
    await page(18); await page(19);
    scene('memory'); await pause(2400);
    scene('glyph');
    await page(20,22); await page(23);

    ST.Audio.setMood('tension');
    scene('pirates',3);
    await page(24,25);
    await page(26);
    ST.Audio.sfx('explosion');
    scene('hit'); await pause(950);
    P.path=await page(27,29,'choose');
    ST.Audio.sfx('pursuit');
    if(P.path==='npA'){
      scene('cover'); await page(30,32);
      scene('gap');
      if(!P.still) ST.Audio.sfx('npRush');
      await pause(3350); await page(33);
      scene('answer'); await pause(3250);
      await page(34);
    }else{
      scene('bait'); await page(35,36);
      scene('loop');
      if(!P.still) ST.Audio.sfx('npRush');
      await pause(1450); await page(37,38);
      scene('answer'); await pause(3250);
      await page(39);
    }
    scene('break');
    await pause(1200); await page(40,41);
    scene('map',4);
    P.flare=Rn().R.time;
    await pause(850);
    P.beam=Rn().R.time;
    ST.Audio.jingle('window',true);
    await pause(1350);
    P.dust=Rn().R.time; await pause(1200);
    ST.Audio.setMood('calm');
    scene('impact');
    await page(42,44);
    await page(45);
    scene('districts',4,'npDistricts');
    await page(104,105);
    scene('underhall',4,'npHall');
    await page(106);
    scene('allclear',4,'npDistricts');
    await page(46); await page(47,48);
    scene('map');
    await goal(49,'home');
    await page(51,51,'npFly');
    await fly(homeLocal,40,3);
    P.ships=[];
    scene('landing',5,'npPalace');
    if(!P.still)ST.Audio.sfx('npApproach');
    await pause(5050);
    if(!P.still)ST.Audio.sfx('npTouch');
    await pause(2150);
  }

  // Der letzte Bildausschnitt bleibt stehen, während sich darunter die echte Karte ausrichtet.
  async function returnHome() {
    if(P.still)return;
    const cv=document.createElement('canvas');
    const ctx=cv.getContext('2d'), picture=P.screen.firstElementChild;
    cv.className='np-return';
    P.el.append(cv);
    P.departing=true;
    document.body.classList.add('np-returning');
    Rn().resize();
    const sys=UI().state.systems[P.sys];
    Rn().centerOn(sys.x,sys.y); P.kT=1;
    UI().view=P.planet.owner===0?{type:'planet',id:P.planet.id}:null;
    Rn().R.sel={type:'system',id:P.sys};
    UI().refresh(); ST.Main.paintShipIcons(document);
    const start=performance.now();
    return guard(new Promise(resolve=>{
      function paint(now){
        if(!P.on || !P.departing)return;
        try {
          const t=Math.max(0,(now-start)/1000);
          const w=innerWidth,h=innerHeight,dpr=Math.min(2,devicePixelRatio||1);
          if(cv.width!==Math.floor(w*dpr)||cv.height!==Math.floor(h*dpr)){
            cv.width=Math.floor(w*dpr);cv.height=Math.floor(h*dpr);
          }
          ctx.setTransform(dpr,0,0,dpr,0,0);
          ctx.clearRect(0,0,w,h);
          ST.Film.retreat(ctx,P,picture,t,w,h);
          if(t>1.25)P.el.classList.add('np-revealing');
          if(t<5.4)P.departFrame=requestAnimationFrame(paint);
          else resolve();
        }catch(e){console.error(e);P.abort();}
      }
      paint(start);
    }));
  }
  async function succession() {
    scene('bed',5,'npPalace');
    await page(52,54); await page(55,56); await page(57,58); await page(59,60);
    scene('bridge',5,'npPalace');
    await page(61,63);
    scene('bed',5,'npPalace');
    await page(64); await page(65,66); await page(67,68);
    scene('door',5,'npPalace');
    await pause(2350);
    scene('farewell',5,'npPalace');
    // Die Glocken laufen durch den Übergang zum nächsten Morgen.
    ST.Audio.sfx('knell');
    let strikes=1;
    P.knell=setInterval(()=>{ ST.Audio.sfx('knell'); if(++strikes===8) clearInterval(P.knell); },1850);
    await caption('npLast','npMorning');
    scene('stairs',5,'npBelow');
    await page(69,70); await page(71);
    scene('threshold',5,'npBelow');
    await page(72,73);
    scene('council',5);
    await page(74,76); await page(77);
    scene('socket');
    await page(78); await page(79,81,'np82');
    scene('place'); await pause(1480); ST.Audio.sfx('npTouch'); await pause(940);
    await page(83,83,'np84');
    scene('crowned'); await pause(2540); ST.Audio.jingle('rank',true); await pause(2890);
    await page(85,86); await page(87,88); await page(89,90);
    scene('rise'); await pause(1550);
    scene('plans',5,'npShift');
    await page(91,92);
    await page(107,110);
    scene('square',5,'npSquare');
    if(P.path==='npA') await page(93,95);
    else await page(96,98);
    scene('child',5,'npSquare'); await pause(1100);
    await caption('npChild','np99');
    scene('reply',5,'npSquare'); await pause(2750);
    await page(100,101); await page(102,103,'npEnd');
    scene('leave',5,'npSquare'); await pause(1950);
    await returnHome();
  }
  async function run(s) {
    const f=s.factions[0], h=s.planets[f.home];
    if(!h || P.on) return;
    Object.assign(P,{on:true,fading:false,planet:h,color:f.color,sys:h.systemId,home:h.id,hIdx:-1,ships:[],
      sig:null,stone:false,beam:null,flare:null,dust:null,want:null,hit:null,anchor:null,to:null,arrive:null,
      screen:null,scene:null,path:null,lineAt:0,lastT:null,k:1,kT:1,still:window.matchMedia('(prefers-reduced-motion: reduce)').matches});
    P.abortP=new Promise((_,reject)=>{ P.abort=()=>reject(SKIP); });
    P.abortP.catch(()=>{});
    document.body.classList.add('prolog');
    const R=Rn().R, sys=s.systems[P.sys];
    Rn().resize(); R.sel=null; UI().view=null;
    Rn().centerOn(sys.x,sys.y); R.cam.zoom=1.1; R.pro=P;
    ST.Audio.setMood('calm');
    let skipped=false;
    try {
      hud(s);
      const planets=G.visiblePlanets(s,0,sys);
      P.hIdx=planets.findIndex(p=>p.id===h.id);
      P.belt=48+Math.max(0,planets.length-1)*11;
      P.kT=Math.max(1.35,Math.min(7,0.40*Math.min(R.w,R.h)/(P.belt*Math.sqrt(R.cam.zoom))));
      await patrol();
      await succession();
    } catch (e) {
      if(e!==SKIP) console.error(e);
      skipped=true;
    } finally {
      P.on=false; P.speaking=P.waiting=P.mode=null; P.departing=false; P.prev=P.match=null;
      cancelAnimationFrame(P.departFrame);
      ST.Film.clear();
      document.body.classList.remove('np-returning');
      cancelAnimationFrame(P.raf); clearInterval(P.knell);
      window.removeEventListener('keydown',P.key);
      P.want=P.hit=P.arrive=P.to=P.path=null; P.ships=[];
      s.prolog={done:true,skipped};
      if(!skipped) f.chamberIntro=s.turn;
      document.body.classList.remove('prolog');
      document.body.classList.add('prolog-out');
      Rn().resize(); Rn().centerOn(sys.x,sys.y); R.cam.zoom=1.1;
      P.kT=1; P.fading=true;
      if(skipped || P.still){ P.k=1; P.fading=false; Rn().R.pro=null; }
      UI().view=h.owner===0?{type:'planet',id:h.id}:null;
      R.sel={type:'system',id:P.sys};
      UI().refresh(); ST.Main.paintShipIcons(document);
      ST.Audio.setMood('calm');
      if(P.el){
        P.el.classList.add('out');
        if(!skipped){
          const title=P.el.querySelector('.pro-title');
          title.innerHTML='<b>'+esc(T('npAfter',{planet:h.name}))+'</b>'; title.hidden=false;
          await sleep(P.still?300:2350);
        }
        P.el.remove(); P.el=null;
      }
      P.screen=P.card=P.buttons=P.goal=P.abort=P.abortP=P.key=P.planet=null;
      UI().faces=[...document.querySelectorAll('canvas.face')];
      document.body.classList.remove('prolog-out');
      ST.UI.autosave(s);
    }
  }
  ST.Prolog={run,draw,active:()=>P.on,P};
})();
