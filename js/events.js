// Ascendis: Glyph Crown – Zufallsereignisse mit Entscheidungen (nur für den Spieler)
// Grundsatz: Jede Option hat einen echten Preis. Welche besser ist, hängt von der Lage ab
// (volle Bauliste? viele Credits? Abwehr vorhanden?). Die Werte skalieren mit dem Reich und
// werden beim Auslösen festgelegt, damit der Dialog genau das anzeigt, was passiert.
(function () {
  const G = ST.Game, D = ST.DATA;
  const mine = s => s.planets.filter(p => p.owner === 0);
  const pickPl = (s, list) => list.length ? list[Math.floor(G.rand(s) * list.length)] : null;
  const f0 = s => s.factions[0];
  const r1 = v => Math.round(v * 10) / 10;
  // Einkommen pro Runde (für mitwachsende Beträge)
  const income = s => { const t = G.factionTotals(s, 0); return { credits: Math.max(10, t.credits - t.upkeep), ore: Math.max(4, t.ore), crystal: Math.max(1, t.crystal), research: Math.max(5, t.research) }; };
  const levelCost = s => { const f = f0(s); return f.research.current ? D.techCost(G.lvl(f, f.research.current)) : 0; };
  const research = (s, share) => Math.round(levelCost(s) * share);
  const publicationCredits = v => Math.round(v.rp * 0.6);
  const addResearch = (s, n) => { const f = f0(s); if (!f.research.current || !n) return false; f.research.progress += n; return true; };
  const plagueResist = (s, pl) => { const f = f0(s); return Math.min(0.6, 0.07 * G.lvl(f, 'bio')) + (G.ebl(pl, 'shield') ? 0.25 : 0) + G.tfx(f, 'plagueRes') * 0.5; };
  const QUARANTINE_TURNS = 3, SETTLE_TURNS = 3;
  // Labor: laufende Erfindungen des Spielers und ihr Name (für Text und Folgen)
  const labNow = s => G.labList ? G.labList(f0(s), false, s) : [];
  const invName = (kind, id) => ST.T ? ST.T(({ building: 'b_', ship: 's_', project: 'pj_', tech: 'tc_' })[kind] + id) : id;
  const labPlanet = s => { const m = mine(s); if (!m.length) return null; const top = Math.max(...m.map(p => G.bl(p, 'lab') + G.bl(p, 'academy'))); return pickPl(s, m.filter(p => G.bl(p, 'lab') + G.bl(p, 'academy') === top)); };
  const pickLab = (s, filt) => { const l = labNow(s).filter(filt || (() => true)); return l.length ? l[Math.floor(G.rand(s) * l.length)] : null; };
  const addProg = (s, key, d) => { const f = f0(s); f.invProg = f.invProg || {}; const v = Math.max(0, Math.min(0.95, (f.invProg[key] || 0) + d)); const real = Math.round((v - (f.invProg[key] || 0)) * 100); f.invProg[key] = v; return real; };
  const rivalOf = s => { const f = f0(s); const r = s.factions.filter(o => o.id !== 0 && o.alive && f.contacts.includes(o.id)); return r.length ? r[Math.floor(G.rand(s) * r.length)] : null; };

  // Jedes Ereignis: when() wählt den Planeten, vals() legt die Zahlen fest,
  // fx() beschreibt jede Option als Liste von Effekten (gut/schlecht/Risiko), apply() setzt sie um.
  const EVENTS = {
    derelict: {
      when: s => pickPl(s, mine(s)),
      vals: s => { const i = income(s); return { ore: Math.max(40, Math.round(i.ore * 4)), crystal: Math.max(25, Math.round(i.crystal * 5)), rp: research(s, 0.35), cr: Math.max(40, Math.round(i.credits * 3)) }; },
      opts: {
        salvage: { fx: v => [['+', 'ore', v.ore], ['+', 'crystal', v.crystal]],
          apply: (s, pl, v) => { f0(s).ore += v.ore; f0(s).crystal += v.crystal; return { ore: v.ore, crystal: v.crystal }; } },
        study: { fx: (v, s) => f0(s).research.current ? [['+', 'research', v.rp]] : [['+', 'credits', v.cr]],
          apply: (s, pl, v) => { if (!addResearch(s, v.rp)) { f0(s).credits += v.cr; return { variant: 'credits', n: v.cr }; } return { n: v.rp }; } },
      },
    },
    traders: {
      when: s => pickPl(s, mine(s).filter(p => p.pop >= 3)),
      vals: s => { const i = income(s); const c = Math.max(60, Math.round(i.credits * 4)); return { cost: c, ore: Math.max(90, Math.round(i.ore * 6)), crystal: Math.max(40, Math.round(i.crystal * 6)), toll: Math.round(c * 0.7), mor: 12 }; },
      opts: {
        trade: { can: (s, v) => f0(s).credits >= v.cost, fx: v => [['-', 'credits', v.cost], ['+', 'ore', v.ore], ['+', 'crystal', v.crystal]],
          apply: (s, pl, v) => { const f = f0(s); f.credits -= v.cost; f.ore += v.ore; f.crystal += v.crystal; return { ore: v.ore, crystal: v.crystal }; } },
        tax: { fx: v => [['+', 'credits', v.toll], ['-', 'morale', v.mor]],
          apply: (s, pl, v) => { f0(s).credits += v.toll; pl.morale = Math.max(0, pl.morale - v.mor); return { n: v.toll }; } },
      },
    },
    pirates: {
      when: s => s.turn > 8 ? pickPl(s, mine(s).filter(p => !p.home)) || pickPl(s, mine(s)) : null,
      // Dieselbe echte Schlacht wie beim angekündigten Überfall; Siegchance aus durchgespielten Gefechten
      vals: (s, pl) => { const i = income(s); const t = Math.max(50, Math.round(i.credits * 5)); return ST.Home.pirVals(s, f0(s), pl, t); },
      opts: {
        pay: { can: (s, v) => f0(s).credits >= v.tribute, fx: v => [['-', 'credits', v.tribute], ['=', 'safe']],
          apply: (s, pl, v) => { f0(s).credits -= v.tribute; return { n: v.tribute }; } },
        fight: { fx: v => [['?', 'chance', v.chance], ['+', 'loot', v.loot], ['!', 'raidCity', v.loss, v.plunder], ['=', 'raidBattle']],
          apply: (s, pl, v) => { (s.pirAttacks = s.pirAttacks || []).push({ fid: 0, planetId: pl.id, tribute: v.tribute }); return {}; } },
      },
    },
    // Angekündigter Piratenüberfall auf die Heimatwelt (wird nie zufällig gezogen, Regeln und Zahlen in ST.Home)
    raid: {
      when: () => null,
      vals: s => ST.Home.raidVals(s, f0(s)),
      opts: {
        pay: { can: (s, v) => ST.Home.raidCan(s, f0(s), v, 'pay'), fx: v => [['-', 'credits', v.tribute], ['=', 'safe']],
          apply: (s, pl, v) => ST.Home.raidApply(s, f0(s), 'pay', v) },
        fight: { fx: v => [['?', 'chance', v.chance], ['+', 'loot', v.loot], ['!', 'raidCity', v.loss, v.plunder], ['=', 'raidBattle']],
          apply: (s, pl, v) => ST.Home.raidApply(s, f0(s), 'fight', v) },
      },
    },
    plague: {
      when: s => pickPl(s, mine(s).filter(p => p.pop >= 4 && !(p.quarantine > 0))),
      vals: (s, pl) => ({ loss: r1(pl.pop * 0.2 * (1 - plagueResist(s, pl))), turns: QUARANTINE_TURNS, mor: 10 }),
      opts: {
        quarantine: { fx: v => [['=', 'noDeaths'], ['-', 'quarantine', v.turns], ['-', 'morale', v.mor]],
          apply: (s, pl, v) => { pl.quarantine = v.turns; pl.morale = Math.max(0, pl.morale - v.mor); return { n: v.turns }; } },
        ignore: { fx: v => [['=', 'fullOutput'], ['-', 'pop', v.loss]], out: (v, r) => [['=', 'fullOutput'], ['-', 'pop', r.n]],
          apply: (s, pl, v) => { const loss = Math.min(v.loss, pl.pop - 0.5); pl.pop -= loss; return { n: r1(loss) }; } },
      },
    },
    anomaly: {
      // Die Sonde kostet etwa drei Runden Einnahmen, aber nie mehr als zwei Drittel der Kasse: die Wahl bleibt immer offen
      when: s => f0(s).research.current && f0(s).credits >= 45 ? pickPl(s, mine(s)) : null,
      vals: s => { const i = income(s); return { cost: Math.max(30, Math.min(Math.round(i.credits * 3), Math.floor(f0(s).credits * 0.66))), chance: 70, big: research(s, 0.7), small: research(s, 0.2) }; },
      opts: {
        probe: { can: (s, v) => f0(s).credits >= v.cost, fx: v => [['-', 'credits', v.cost], ['?', 'chance', v.chance], ['?', 'researchWin', v.big]],
          out: (v, r) => r.variant === 'lost' ? [['-', 'credits', v.cost], ['-', 'probeLost']] : [['+', 'research', v.big], ['-', 'credits', v.cost]],
          apply: (s, pl, v) => { f0(s).credits -= v.cost; if (G.rand(s) * 100 >= v.chance) return { variant: 'lost' }; addResearch(s, v.big); return { n: v.big }; } },
        ignore: { fx: v => [['=', 'free'], ['+', 'research', v.small]],
          apply: (s, pl, v) => { addResearch(s, v.small); return { n: v.small }; } },
      },
    },
    refugees: {
      when: s => pickPl(s, mine(s).filter(p => G.maxPop(s, p) - p.pop >= 1)),
      vals: (s, pl) => ({ pop: r1(Math.min(2.5, G.maxPop(s, pl) - pl.pop)), mor: 12, turns: SETTLE_TURNS, few: r1(Math.min(0.5, G.maxPop(s, pl) - pl.pop)), rp: Math.max(research(s, 0.3), Math.round(income(s).research * 2)), cr: Math.max(30, Math.round(income(s).credits * 2)) }),
      opts: {
        accept: { fx: v => [['+', 'pop', v.pop], ['-', 'morale', v.mor], ['-', 'noGrowth', v.turns]],
          apply: (s, pl, v) => { pl.pop += v.pop; pl.morale = Math.max(0, pl.morale - v.mor); pl.settle = v.turns; return { n: v.pop }; } },
        reject: { fx: (v, s) => [['+', 'pop', v.few], f0(s).research.current ? ['+', 'research', v.rp] : ['+', 'credits', v.cr]],
          apply: (s, pl, v) => { pl.pop += v.few; if (!addResearch(s, v.rp)) f0(s).credits += v.cr; return { n: v.few }; } },
      },
    },
    orevein: {
      when: s => pickPl(s, mine(s).filter(p => G.bl(p, 'mine') < D.BUILDINGS.mine.max)),
      vals: (s, pl) => { const i = income(s); return { ore: Math.max(70, Math.round(i.ore * 5)), crystal: Math.max(20, Math.round(i.crystal * 5)), lvl: G.bl(pl, 'mine') + 1, turns: 2 }; },
      opts: {
        quick: { fx: v => [['+', 'ore', v.ore], ['+', 'crystal', v.crystal]],
          apply: (s, pl, v) => { f0(s).ore += v.ore; f0(s).crystal += v.crystal; return { ore: v.ore, crystal: v.crystal }; } },
        expand: { fx: v => [['+', 'mine', v.lvl], ['-', 'drill', v.turns]],
          apply: (s, pl, v) => { pl.buildings.mine = G.bl(pl, 'mine') + 1; pl.drill = Math.max(pl.drill || 0, v.turns); return { n: pl.buildings.mine }; } },
      },
    },
    // ---------- Labor ----------
    // Geistesblitz: Material hineinstecken oder die Idee mit der Fachwelt teilen (bringt Forschung, aber ein Rivale holt auf)
    eureka: {
      when: s => s.turn > 6 && pickLab(s, x => x.prog < 0.7) ? labPlanet(s) : null,
      vals: s => { const x = pickLab(s, y => y.prog < 0.7), i = income(s), rv = rivalOf(s);
        return { inv: x.key, item: invName(x.kind, x.id), crystal: Math.max(30, Math.round(i.crystal * 4)), boost: 35, rp: Math.max(20, research(s, 0.25)), rival: rv ? rv.id : null, rname: rv ? rv.name : '', rboost: 30 }; },
      opts: {
        push: { can: (s, v) => f0(s).crystal >= v.crystal, fx: v => [['-', 'crystal', v.crystal], ['+', 'labProg', v.boost, v.item]],
          apply: (s, pl, v) => { f0(s).crystal -= v.crystal; return { n: addProg(s, v.inv, v.boost / 100) }; } },
        publish: { fx: (v, s) => [f0(s).research.current ? ['+', 'research', v.rp] : ['+', 'credits', publicationCredits(v)], ...(v.rival != null ? [['-', 'rivalProg', v.rboost, v.rname]] : [['=', 'noRival']])],
          apply: (s, pl, v) => {
            const credited = !addResearch(s, v.rp);
            if (credited) f0(s).credits += publicationCredits(v);
            const o = v.rival != null && s.factions[v.rival]; if (o && o.alive) { o.invProg = o.invProg || {}; if (!(o.inv && o.inv[v.inv])) o.invProg[v.inv] = Math.min(0.95, (o.invProg[v.inv] || 0) + v.rboost / 100); else o.research.progress += v.rp; }
            return credited ? { n: publicationCredits(v), messageKey: 'evr_eureka_publish_credits' } : { n: v.rp }; } },
      },
    },
    // Laborunfall: räumen (Fortschritt geht verloren) oder teuer eindämmen
    labfire: {
      when: s => s.turn > 8 && pickLab(s, x => x.prog >= 0.25) ? labPlanet(s) : null,
      vals: s => { const x = pickLab(s, y => y.prog >= 0.25), i = income(s); return { inv: x.key, item: invName(x.kind, x.id), loss: 30, cost: Math.max(60, Math.round(i.credits * 4)), mor: 6 }; },
      opts: {
        evacuate: { fx: v => [['=', 'noDeaths'], ['-', 'labProg', v.loss, v.item]],
          apply: (s, pl, v) => ({ n: -addProg(s, v.inv, -v.loss / 100) }) },
        contain: { can: (s, v) => f0(s).credits >= v.cost, fx: v => [['-', 'credits', v.cost], ['-', 'morale', v.mor], ['=', 'labKept', 0, v.item]],
          apply: (s, pl, v) => { f0(s).credits -= v.cost; pl.morale = Math.max(0, pl.morale - v.mor); return { n: v.cost }; } },
      },
    },
    // Abwerbeversuch: ein fremdes Volk will einen Spitzenforscher holen
    poach: {
      when: s => s.turn > 10 && rivalOf(s) && pickLab(s, x => x.prog >= 0.2) ? labPlanet(s) : null,
      // Gegenangebot: teuer und nicht sicher (er kann trotzdem gehen). Ziehen lassen: Fortschritt weg, dafür Ablöse und Ansehen beim Rivalen.
      vals: s => { const x = pickLab(s, y => y.prog >= 0.2), rv = rivalOf(s), i = income(s);
        return { inv: x.key, item: invName(x.kind, x.id), rival: rv.id, rname: rv.name, cost: Math.max(150, Math.round(i.credits * 8)), chance: 70, loss: 25, rboost: 30, fee: Math.max(60, Math.round(i.credits * 3)), att: 15 }; },
      opts: {
        pay: { can: (s, v) => f0(s).credits >= v.cost, fx: v => [['-', 'credits', v.cost], ['?', 'stayChance', v.chance], ['!', 'leaveAnyway', v.loss, v.item]],
          out: (v, r) => r.variant === 'left' ? [['-', 'credits', v.cost], ['-', 'labProg', v.loss, v.item]] : [['-', 'credits', v.cost], ['=', 'labKept', 0, v.item]],
          apply: (s, pl, v) => { f0(s).credits -= v.cost; if (G.rand(s) * 100 < v.chance) return { n: v.cost };
            const n = -addProg(s, v.inv, -v.loss / 100); return { variant: 'left', n, show: true }; } },
        release: { fx: v => [['-', 'labProg', v.loss, v.item], ['-', 'rivalProg', v.rboost, v.rname], ['+', 'credits', v.fee], ['+', 'rivalAtt', v.att, v.rname]],
          apply: (s, pl, v) => { const n = -addProg(s, v.inv, -v.loss / 100); const o = s.factions[v.rival];
            if (o && o.alive) { o.invProg = o.invProg || {}; if (!(o.inv && o.inv[v.inv])) o.invProg[v.inv] = Math.min(0.95, (o.invProg[v.inv] || 0) + v.rboost / 100); G.adjustAttitude(s, o.id, 0, v.att); }
            f0(s).credits += v.fee;
            return { n }; } },
      },
    },
    // Händler mit einem Stück ithranischer Schrift: teuer kaufen oder ein Gerücht hören
    ithtrader: {
      when: s => ST.Ithran && s.ithran && ST.Ithran.nextSplinter(s) ? pickPl(s, mine(s).filter(p => p.pop >= 2)) : null,
      vals: s => ({ cost: Math.max(100, Math.round(income(s).credits * 5)) }),
      opts: {
        buy: { can: (s, v) => f0(s).credits >= v.cost && !!ST.Ithran.nextSplinter(s), fx: v => [['-', 'credits', v.cost], ['+', 'splinter']],
          apply: (s, pl, v) => { f0(s).credits -= v.cost; ST.Ithran.findSplinter(s, 0, 'trader', { planetId: pl.id }); return { n: v.cost }; } },
        rumor: { fx: () => [['=', 'free'], ['?', 'newRumor']],
          apply: (s) => { ST.Ithran.spawnRumor(s); return {}; } },
      },
    },
  };

  // Wendungen: Gelegentlich kommt es anders als gedacht, mal besser, mal schlechter.
  // Die angezeigten Folgen der Option bleiben gültig; die Wendung kommt obendrauf und wird im Ergebnis eigens gezeigt.
  const giveRes = (s, n) => { if (addResearch(s, n)) return ['+', 'research', n]; const c = Math.round(n * 0.6); f0(s).credits += c; return ['+', 'credits', c]; };
  const reveal = (s, pl, mult) => { const f = f0(s), sys0 = s.systems[pl.systemId], rr = G.sensorRange(s, 0) * mult; let n = 0; for (const sy of s.systems) if (G.dist(sy, sys0) <= rr && G.chart(s, f, sy.id, 'event', pl.name)) n++; return n; };
  const canReveal = (s, pl, mult) => { const sys0 = s.systems[pl.systemId], rr = G.sensorRange(s, 0) * mult; return s.systems.some(sy => G.dist(sy, sys0) <= rr && !f0(s).explored.includes(sy.id)); };
  const hurt = (pl, pop, mor) => { const l = r1(Math.min(pop, Math.max(0, pl.pop - 0.5))); pl.pop -= l; pl.morale = Math.max(0, pl.morale - (mor || 0)); return l; };
  const TWISTS = {
    ithtrader_buy: [{ k: 'bonus', good: true, run: (s) => { f0(s).crystal += 30; return [['+', 'crystal', 30]]; } }],
    eureka_push: [
      { k: 'double', good: true, run: (s, pl, v) => [['+', 'labProg', addProg(s, v.inv, 0.15), v.item]] },
      { k: 'fizzle', run: (s, pl, v) => [['-', 'labProg', -addProg(s, v.inv, -0.1), v.item]] }],
    eureka_publish: [{ k: 'fame', good: true, run: (s, pl) => { pl.morale = Math.min(100, pl.morale + 6); return [['+', 'morale', 6]]; } }],
    labfire_evacuate: [{ k: 'saved', good: true, run: (s, pl, v) => [['+', 'labProg', addProg(s, v.inv, 0.15), v.item]] }],
    labfire_contain: [{ k: 'damage', can: (s, pl) => G.bl(pl, 'lab') > 0 && !(pl.dmg && pl.dmg.lab > 0), run: (s, pl) => { const d = G.damageBuildings(s, pl, 1, ['lab']); return d.map(b => ['-', 'dmgB', b, G.DAMAGE_TURNS]); } }],
    poach_pay_left: [{ k: 'spy', good: true, run: (s, pl, v) => [giveRes(s, research(s, 0.15) || 20)] }],
    poach_pay: [{ k: 'loyal', good: true, run: (s, pl, v) => [['+', 'labProg', addProg(s, v.inv, 0.1), v.item]] }],
    poach_release: [{ k: 'spy', good: true, run: (s, pl, v) => [giveRes(s, research(s, 0.15) || 20)] }],
    derelict_salvage: [
      { k: 'cache', good: true, run: (s, pl, v) => { f0(s).credits += v.cr; return [['+', 'credits', v.cr]]; } },
      { k: 'trap', run: (s, pl) => { const l = hurt(pl, 0.3, 6); return [['-', 'pop', l], ['-', 'morale', 6]]; } }],
    derelict_study: [
      { k: 'logbook', good: true, can: (s, pl) => canReveal(s, pl, 2.2), run: (s, pl) => { reveal(s, pl, 2.2); return [['=', 'twMap']]; } },
      { k: 'virus', can: (s, pl, v) => f0(s).credits >= v.cr * 0.5, run: (s, pl, v) => { const c = Math.round(v.cr * 0.5); f0(s).credits -= c; return [['-', 'credits', c]]; } }],
    traders_trade: [
      { k: 'bonus', good: true, run: (s, pl, v) => { const c = Math.round(v.crystal * 0.5); f0(s).crystal += c; return [['+', 'crystal', c]]; } },
      { k: 'swindle', run: (s, pl, v) => { const o = Math.min(f0(s).ore, Math.round(v.ore * 0.35)); f0(s).ore -= o; return [['-', 'ore', o]]; } }],
    traders_tax: [
      { k: 'smuggler', good: true, run: (s, pl, v) => { const o = Math.round(v.ore * 0.3); f0(s).ore += o; return [['+', 'ore', o]]; } },
      { k: 'unrest', run: (s, pl) => { pl.morale = Math.max(0, pl.morale - 6); return [['-', 'morale', 6]]; } }],
    pirates_pay: [
      { k: 'informant', good: true, can: (s, pl) => canReveal(s, pl, 2), run: (s, pl) => { reveal(s, pl, 2); return [['=', 'twMap']]; } },
      { k: 'greedy', can: (s, pl, v) => f0(s).credits >= v.tribute * 0.3, run: (s, pl, v) => { const c = Math.round(v.tribute * 0.3); f0(s).credits -= c; return [['-', 'credits', c]]; } }],
    plague_quarantine: [
      { k: 'cure', good: true, run: (s, pl) => { pl.quarantine = Math.max(1, (pl.quarantine || 1) - 1); return [giveRes(s, research(s, 0.15) || 20)]; } },
      { k: 'breach', run: (s, pl, v) => { const l = hurt(pl, Math.max(0.2, v.loss * 0.3)); return [['-', 'pop', l]]; } }],
    plague_ignore: [
      { k: 'immune', good: true, can: (s, pl, v, r) => r.n > 0.2, run: (s, pl, v, r) => { const p = r1(r.n * 0.5); pl.pop += p; return [['+', 'pop', p]]; } },
      { k: 'spread', can: (s, pl) => mine(s).some(p => p !== pl && p.pop > 2), run: (s, pl, v) => { const o = pickPl(s, mine(s).filter(p => p !== pl && p.pop > 2)); const l = hurt(o, Math.max(0.2, v.loss * 0.5)); return [['-', 'popAt', l, o.name]]; } }],
    anomaly_probe: [{ k: 'artifact', good: true, run: (s, pl, v) => { const c = Math.max(15, Math.round(v.cost * 0.5)); f0(s).crystal += c; return [['+', 'crystal', c]]; } }],
    anomaly_probe_lost: [{ k: 'lastdata', good: true, run: (s, pl, v) => [giveRes(s, v.small || 20)] }],
    anomaly_ignore: [
      { k: 'echo', good: true, run: (s, pl, v) => [giveRes(s, v.small || 20)] },
      { k: 'surge', can: (s, pl) => pl.def > 0, run: (s, pl) => { pl.def = 0; return [['-', 'defLost']]; } }],
    refugees_accept: [
      { k: 'scientists', good: true, run: (s, pl, v) => [giveRes(s, v.rp)] },
      { k: 'tension', run: (s, pl) => { pl.morale = Math.max(0, pl.morale - 6); return [['-', 'morale', 6]]; } }],
    refugees_reject: [
      { k: 'gratitude', good: true, run: (s, pl, v) => { f0(s).credits += v.cr; return [['+', 'credits', v.cr]]; } },
      { k: 'raid', run: (s, pl, v) => { const o = Math.min(f0(s).ore, Math.max(20, Math.round(income(s).ore * 2))); f0(s).ore -= o; return [['-', 'ore', o]]; } }],
    orevein_quick: [
      { k: 'motherlode', good: true, run: (s, pl, v) => { const o = Math.round(v.ore * 0.5); f0(s).ore += o; return [['+', 'ore', o]]; } },
      { k: 'cavein', run: (s, pl) => { const l = hurt(pl, 0.2, 5); return [['-', 'pop', l], ['-', 'morale', 5]]; } }],
    orevein_expand: [{ k: 'crystal', good: true, run: (s, pl, v) => { const c = Math.round(v.crystal * 0.6); f0(s).crystal += c; return [['+', 'crystal', c]]; } }],
  };
  const TWIST_CHANCE = 0.25;
  function twist(state, ev, opt, pl, v, res) {
    const list = (TWISTS[ev.id + '_' + opt + (res.variant ? '_' + res.variant : '')] || []).filter(w => !w.can || w.can(state, pl, v, res));
    if (!list.length || G.rand(state) >= TWIST_CHANCE) return null;
    // gute Wendungen etwas häufiger als schlechte
    const good = list.filter(w => w.good), bad = list.filter(w => !w.good);
    const w = (good.length && (!bad.length || G.rand(state) < 0.6)) ? good[Math.floor(G.rand(state) * good.length)] : bad[Math.floor(G.rand(state) * bad.length)];
    const fx = w.run(state, pl, v, res);
    return { k: w.k, good: !!w.good, fx, key: 'evw_' + ev.id + '_' + w.k };
  }

  // Nach der Wirtschaftsphase: gelegentlich ein Ereignis auslösen
  function roll(state) {
    if (state.pendingEvent || state.turn < 4 || !state.factions[0].alive) return;
    if (state.turn - (state.lastEventTurn || 0) < 4) return;
    if (G.rand(state) > 0.18) return;
    // Der angekündigte Überfall ist der erste Piratenkontakt: vorher und kurz danach keine zufälligen Piraten
    const rd = state.factions[0].raid, calm = state.turn < (ST.Home ? ST.Home.RAID.at : 20) + 10 || (rd && (rd.done == null || state.turn - rd.done < 10));
    const ids = Object.keys(EVENTS).filter(id => id !== 'raid' && !(id === 'pirates' && calm));
    for (let tries = 0; tries < 4; tries++) {
      const id = ids[Math.floor(G.rand(state) * ids.length)];
      const pl = EVENTS[id].when(state);
      if (pl) { state.pendingEvent = { id, planetId: pl.id, turn: state.turn, v: EVENTS[id].vals(state, pl) }; state.lastEventTurn = state.turn; return; }
    }
  }
  // Werte des offenen Ereignisses (ältere Spielstände haben noch keine)
  function vals(state) {
    const ev = state.pendingEvent; if (!ev) return null;
    if (!ev.v) ev.v = EVENTS[ev.id].vals(state, state.planets[ev.planetId]);
    return ev.v;
  }
  function options(state) {
    const ev = state.pendingEvent; if (!ev) return [];
    const v = vals(state);
    const f = f0(state);
    return Object.entries(EVENTS[ev.id].opts).filter(([, o]) => !o.hide || !o.hide(state, v)).map(([k, o]) => {
      const ok = !o.can || o.can(state, v), fx = o.fx(v, state);
      // Warum gesperrt: der erste Rohstoff, der nicht reicht (sichtbar auf dem Knopf)
      const miss = ok ? null : (fx.map(([sg, r, n]) => sg === '-' && ['credits', 'ore', 'crystal'].includes(r) && f[r] < n ? [r, Math.ceil(n - f[r])] : null).find(Boolean) || ['other', 0]);
      return { key: k, ok, fx, v, miss };
    });
  }
  function choose(state, opt) {
    const ev = state.pendingEvent; if (!ev) return null;
    const v = vals(state);
    const o = EVENTS[ev.id].opts[opt]; if (!o || (o.can && !o.can(state, v))) return null;
    const pl = state.planets[ev.planetId];
    if (pl.owner !== 0) { state.pendingEvent = null; return null; }
    const res = o.apply(state, pl, v) || {};
    const tw = twist(state, ev, opt, pl, v, res);
    // Tatsächliche Folgen für das Ergebnisbild (Chancen und Risiken sind jetzt entschieden)
    const fx = o.out ? o.out(v, res) : o.fx(v, state).filter(e => e[0] !== '?' && e[0] !== '!');
    const key = res.messageKey || 'evr_' + ev.id + '_' + opt + (res.variant ? '_' + res.variant : '');
    const variant = res.variant, show = res.show;
    delete res.variant; delete res.show; delete res.messageKey;
    const params = Object.assign({ planet: pl.name }, v, res);
    G.message(state, 0, key, params, { planetId: pl.id, event: true });
    if (tw) G.message(state, 0, tw.key, { planet: pl.name, other: (tw.fx.find(e => e[1] === 'popAt') || [])[3] || '' }, { planetId: pl.id, event: true });
    state.pendingEvent = null;
    return { key, params, id: ev.id, opt, variant, show: !!show, planetId: pl.id, fx, twist: tw, chance: !!(v.chance && (opt === 'fight' || opt === 'probe')) };
  }

  ST.Events = { EVENTS, TWISTS, roll, options, choose };
})();
