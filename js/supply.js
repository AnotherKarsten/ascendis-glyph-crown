// Rohstoffe zwischen eigenen Lagern. Nur Ware in Zustellung fehlt im verfügbaren Reichsvorrat.
(function () {
  const G = ST.Game, keys = ['ore', 'crystal'], T = (k, args) => ST.T(k, args);
  const target = { ore: 20, crystal: 10 };
  const whole = n => Math.max(0, Math.floor(n));
  function inventory(s, f) {
    const rows = new Map(), stocks = G.storeSnapshot(s, f);
    for (const [id, stock] of stocks) {
      const p = s.planets[id];
      if (!G.isExplored(s, f.id, p.systemId) || !ST.Home.inSky(s, f.id, p.systemId)) continue;
      const incoming = (f.deliveries || []).filter(d => d.to === id);
      const eta = G.instantTransport(s, p) ? 0 : ST.DATA.TRANSIT_TURNS;
      const row = { id, stock, incoming, eta, cap: G.storeCap(s, p), need: {}, room: {} };
      for (const k of keys) {
        const planned = stock[k] + incoming.reduce((a, d) => a + d[k], 0);
        row.room[k] = whole(row.cap - planned);
        row.need[k] = Math.min(row.room[k], Math.max(0, target[k] - whole(planned)));
      }
      row.low = !!(row.need.ore || row.need.crystal);
      rows.set(id, row);
    }
    return rows;
  }
  function options(s, f, rows, to, sources = rows.values()) {
    const dest = rows.get(to), result = [];
    if (!dest || s.over || !f.alive) return result;
    for (const src of sources) {
      if (src.id === to) continue;
      const q = { from: src.id, to, turn: s.turn + dest.eta, max: {}, fill: {}, left: {}, stock: src.stock, dest: dest.stock };
      let score = 0;
      for (const k of keys) {
        q.max[k] = Math.min(whole(src.stock[k]), whole(f[k]), dest.room[k]);
        q.fill[k] = Math.min(q.max[k], dest.need[k]);
        q.left[k] = whole(src.stock[k]) - q.fill[k];
        score += q.fill[k] * 1000 + Math.min(100, q.left[k]);
      }
      if (q.max.ore || q.max.crystal) result.push({ ...q, score });
    }
    return result.sort((a,b) => b.score - a.score || a.from - b.from);
  }
  function valid(q, amounts) {
    return q && keys.every(k => Number.isSafeInteger(amounts[k]) && amounts[k] >= 0 &&
      amounts[k] <= q.max[k]) && (amounts.ore > 0 || amounts.crystal > 0);
  }
  function belowReserve(s, f, q, amounts) {
    if (!f.isHuman || q.turn === s.turn || (!s.buildReserve && !s.planets.some(p => p.owner === f.id && p.governor))) return false;
    return keys.some(k => amounts[k] > 0 && f[k] - amounts[k] < ST.Governor.reserve(s)[k]);
  }
  function send(s, f, shown, amounts, allowReserve = false) {
    if (!f || f !== s.factions[f.id] || !shown || !amounts || !valid(shown,amounts)) return false;
    const q = options(s,f,inventory(s,f),shown.to).find(r => r.from === shown.from);
    if (!q || !valid(q,amounts) || JSON.stringify(q) !== JSON.stringify(shown) ||
        (belowReserve(s,f,q,amounts) && !allowReserve)) return false;
    G.syncStores(s,f);
    for (const k of keys) {
      s.planets[q.from].store[k] -= amounts[k];
      if (q.turn === s.turn) s.planets[q.to].store[k] += amounts[k];
      else f[k] -= amounts[k];
    }
    if (q.turn !== s.turn) (f.deliveries ||= []).push({from:q.from, to:q.to, turn:q.turn,
      ore:amounts.ore, crystal:amounts.crystal});
    return true;
  }
  // Vor dem Lagerausgleich. Bei Besitzwechsel bleibt die Ware im eigenen Reich.
  function receive(s,f) {
    const next = [];
    for (const d of f.deliveries || []) {
      if (d.turn > s.turn + 1) { next.push(d); continue; }
      const p = [s.planets[d.to],s.planets[d.from],s.planets[f.home]].find(x => x.owner === f.id)
        || s.planets.find(x => x.owner === f.id);
      // Ein Volk kann mit einem Kolonieschiff ohne Heimatwelt überleben.
      if (!p) { next.push({ ...d, turn:s.turn+2 }); continue; }
      for (const k of keys) { p.store[k] += d[k]; f[k] += d[k]; }
      if (f.isHuman) G.message(s,f.id,p.id === d.to ? 'msgDelivered' : 'msgReturned',
        { planet:p.name, ore:d.ore, crystal:d.crystal },{planetId:p.id});
    }
    if (next.length) f.deliveries = next;
    else delete f.deliveries;
  }
  function planAI(s,f) {
    if (f.ore < 120 || f.crystal < 60 || f.deliveries?.length || G.tfx(f,'logistics') > 0) return;
    const rows = inventory(s,f);
    for (const r of rows.values()) {
      if (!r.low || !r.eta || !s.planets[r.id].queue.length) continue;
      const q = options(s,f,rows,r.id).find(o => keys.every(k => o.left[k] >= target[k]) && valid(o,o.fill));
      if (q) return send(s,f,q,q.fill);
    }
  }
  let route, pickSource;
  function reset() { route = pickSource = null; }
  function mount(root,s,sys) {
    const f = s.factions[0], rows = inventory(s,f), esc = ST.UI.esc;
    const fmt = n => ST.i18n.fmt(n,1);
    const stockText = r => T('trStock',{ore:fmt(r.ore),crystal:fmt(r.crystal)});
    const view = ST.UI.view;
    const worlds = sys.planets.map(id => rows.get(id)).filter(Boolean)
      .sort((a,b) => Number(b.low)-Number(a.low));
    if (!worlds.length) return;
    let dest = worlds.find(r => r.id === view.supplyPid) || worlds[0];
    const $ = sel => root.querySelector(sel);
    root.innerHTML = `<h3>${ST.icon('depot')} ${T('trDest')}</h3>
      <div class="xp-options">${worlds.map(r => `<button type="button" class="xp-option" data-tr-world="${r.id}" data-low="${r.low}">
      <span><b>${esc(s.planets[r.id].name)}</b><small>${stockText(r.stock)}</small></span>
      <span class="tr-mark">${r.low ? T('trLow') : r.incoming.length ? T('trComing') : T('trOkay')}</span></button>`).join('')}</div>
      <div id="tr-order"></div>`;
    function list() {
      reset();
      for (const b of root.querySelectorAll('[data-tr-world]')) b.setAttribute('aria-pressed', Number(b.dataset.trWorld) === dest.id);
      const opts = options(s,f,rows,dest.id), panel = $('#tr-order');
      panel.innerHTML = dest.incoming.map(d => `<div class="tr-in">${T('trArrival',{turn:d.turn})} · ${stockText(d)}</div>`).join('') +
        `<p class="sub">${T('trGuide',{ore:target.ore,crystal:target.crystal,cap:dest.cap})}</p>`;
      if (!opts.length) {
        panel.insertAdjacentHTML('beforeend',`<p class="hint">${T(!dest.room.ore && !dest.room.crystal ? 'trFull':'trNone')}</p>`);
        return;
      }
      panel.insertAdjacentHTML('beforeend',`<div class="tr-line"><label for="tr-from">${T('trFrom')}</label>
        <button type="button" class="btn small" id="tr-pick">${T('trPick')}</button></div>
        <select id="tr-from">${opts.map(o=>`<option value="${o.from}">${esc(s.planets[o.from].name)} · ${stockText(o.stock)}</option>`).join('')}</select>
        <div class="tr-amounts">${keys.map(k=>`<label>${ST.icon(k)} ${T(k)}
          <input type="number" step="1" min="0" required id="tr-${k}"></label>`).join('')}</div>
        <div role="status" id="tr-info"></div>
        <label id="tr-override" hidden><input type="checkbox"> ${T('trOverride')}</label>
        <button type="button" id="tr-send" class="btn primary">${T('trSend')}</button>
        <div class="sub">${T('trAuto')}</div>`);
      const from = $('#tr-from'), pick = $('#tr-pick'), sendBtn = $('#tr-send'), override = $('#tr-override'), allow = override.querySelector('input');
      const input = k => $('#tr-'+k);
      const amounts = () => ({ore:input('ore').valueAsNumber,crystal:input('crystal').valueAsNumber});
      let q;
      function update() {
        const a = amounts(), ok = valid(q,a), warn = ok && belowReserve(s,f,q,a);
        route = ok ? {from:s.planets[q.from].systemId, to:sys.id} : null;
        override.hidden = !warn;
        sendBtn.disabled = !ok || (warn && !allow.checked) || !!pickSource;
        const left = ok && {ore:q.stock.ore-a.ore, crystal:q.stock.crystal-a.crystal};
        $('#tr-info').textContent = pickSource ? T('trSelect') : ok ?
          T('trLeft',{stock:stockText(left)}) + ' · ' + (dest.eta ? T('trArrival',{turn:q.turn}) : T('trNow')) :
          T('trMax',q.max);
      }
      function choose() {
        pickSource = null; pick.textContent = T('trPick');
        q = opts.find(o=>o.from===Number(from.value));
        for (const k of keys) {
          input(k).max = q.max[k]; input(k).value = q.fill[k];
          input(k).disabled = !q.max[k];
        }
        allow.checked = false; update();
      }
      if (opts.some(o => o.from === view.supplyFrom)) from.value = view.supplyFrom;
      from.onchange = () => { delete view.supplyFrom; choose(); };
      pick.onclick = () => {
        if (pickSource) { pickSource = null; pick.textContent = T('trPick'); update(); return; }
        pick.textContent = T('cancel');
        pickSource = hit => {
          if (!hit) { pick.click(); return; }
          const option = opts.find(o=>s.planets[o.from].systemId === hit.id);
          if (!option) { ST.UI.toast(T('trOther'),'bad'); return; }
          from.value = option.from; choose();
        };
        update();
      };
      for (const k of keys) input(k).oninput = () => { allow.checked = false; update(); };
      allow.onchange = update;
      sendBtn.onclick = () => {
        if (!root.isConnected || ST.Main.state !== s || ST.Main.turnRunning || pickSource) return;
        view.supplyPid = dest.id;
        const ok = send(s,f,q,amounts(),allow.checked);
        if (ok) ST.Tutorial?.used(s, 'supply');
        ST.UI.refresh(); ST.Main.paintShipIcons(document.getElementById('side'));
        ST.UI.toast(ok ? (dest.eta ? T('trArrival',{turn:q.turn}) : T('trNow')) : T('foChanged'), ok?'good':'bad');
      };
      choose();
    }
    for (const b of root.querySelectorAll('[data-tr-world]')) b.onclick = () => {
      dest = rows.get(Number(b.dataset.trWorld)); view.supplyPid = dest.id; list();
    };
    list();
  }
  function pick(hit) {
    if (!pickSource) return false;
    ST.UI.mapTip(null);
    pickSource(hit); return true;
  }
  ST.Supply = { inventory, options, belowReserve, send, receive, planAI, mount, reset, pick, preview: () => pickSource ? null : route };
})();
