// Gemeinsame Flugaufträge. Die Vorschau prüft jede Route mit der normalen Fluglogik.
(function () {
  const G = ST.Game, T = (k, args) => ST.T(k, args);
  function matches(fl, key) {
    switch (key) {
      case 'idle': return fl.dest == null;
      case 'moving': return fl.dest != null;
      case 'worn': return G.fleetWear(fl) >= 70;
      case 'colony': return !!fl.ships.colony;
      case 'transport': return !!(fl.ships.transport || fl.ships.freighter);
      case 'scout': return !!fl.ships.scout;
      default: return true;
    }
  }
  function preview(s, ids, target) {
    const sys = s.systems[target];
    if (!sys || !Number.isInteger(target) || !ST.Home.inSky(s, 0, target)) return [];
    const rows = [];
    for (const id of new Set(ids)) {
      const fl = s.fleets.find(f => f.id === id && f.owner === 0);
      if (!fl) return [];
      const row = { id, target, previous: fl.dest, status: 'here' };
      if (fl.dest === target) row.status = 'same';
      else if (fl.systemId !== target) {
        const copy = { ...fl };
        const result = G.setDestination(s, copy, target);
        row.status = !result.ok ? 'blocked' : fl.dest == null ? 'ready' : 'change';
        if (result.ok) {
          row.eta = result.eta;
          row.arrival = s.turn + result.eta;
        }
      }
      rows.push(row);
    }
    return rows;
  }
  function chosen(rows, changes) {
    return rows.filter(r => r.status === 'ready' || (r.status === 'change' && changes.has(r.id)));
  }
  function apply(s, ids, target, shown, changes) {
    if (s.over) return 0;
    const rows = preview(s, ids, target);
    if (!rows.length || JSON.stringify(rows) !== JSON.stringify(shown)) return 0;
    const orders = chosen(rows, changes);
    for (const row of orders) G.setDestination(s, s.fleets.find(f => f.id === row.id), target);
    return orders.length;
  }
  function mount(root, s, fleets, selected) {
    if (!fleets.length) return;
    const { esc } = ST.UI, find = sel => root.querySelector(sel);
    const filters = ['all', 'idle', 'moving', 'worn', 'colony', 'transport', 'scout'];
    const sorts = ['power', 'speed', 'foArrival', 'empWhere', 'fleet', 'wear'];
    const bar = find('.fo-bar'), tbody = find('tbody');
    const rows = fleets.map((fl, i) => {
      const el = tbody.children[i], check = el.querySelector('.fo-check');
      check.checked = Array.isArray(selected) && selected.includes(fl.id);
      const input = el.querySelector('.fo-name');
      check.onclick = input.onclick = e => e.stopPropagation();
      input.onkeydown = e => { if (e.key === 'Enter') input.blur(); };
      input.onchange = () => {
        fl.name = input.value.trim().slice(0, 30) || fl.name;
        input.value = fl.name;
        check.setAttribute('aria-label', fl.name);
        ST.UI.refresh();
      };
      return { el, fl, check, power: G.fleetPower(s, fl), speed: G.fleetSpeed(s, fl), wear: G.fleetWear(fl),
        empWhere: s.systems[fl.dest ?? fl.systemId]?.name || '',
        foArrival: fl.dest == null ? null : G.etaTurns(s, fl, s.systems[fl.dest]) };
    });
    bar.innerHTML = `<select id="fo-filter" aria-label="${T('foFilter')}">${filters.map(k => `<option value="${k}">${T('fo_' + k)} · ${rows.filter(r => matches(r.fl, k)).length}</option>`).join('')}</select>
      <select id="fo-sort" aria-label="${T('foSort')}">${sorts.map(k => `<option value="${k}">${T(k)}</option>`).join('')}</select>
      <button class="btn small" id="fo-direction" aria-label="${T('foReverse')}">↓</button>
      <span class="sub grow" id="fo-count"></span><button class="btn small primary" id="fo-order">${ST.icon('send')} ${T('foOrder')}</button>`;
    const filter = find('#fo-filter'), sort = find('#fo-sort'), dir = find('#fo-direction');
    const all = find('#fo-all'), order = find('#fo-order');
    const visible = () => rows.filter(r => !r.el.hidden);
    const selection = () => visible().filter(r => r.check.checked).map(r => r.fl.id);
    function count() {
      const n = selection().length, total = visible().length;
      find('#fo-count').textContent = T('bpCount', { n, total });
      find('.fo-empty').hidden = !!total;
      all.checked = total > 0 && n === total;
      all.indeterminate = n > 0 && n < total;
      all.disabled = !total;
      order.disabled = !n;
    }
    let direction = -1;
    function arrange() {
      const k = sort.value;
      const value = r => k === 'fleet' ? r.fl.name : r[k];
      rows.sort((a, b) => {
        const x = value(a), y = value(b);
        if (x == null || y == null) return Number(x == null) - Number(y == null) || a.fl.id - b.fl.id;
        return direction * (typeof x === 'string' ? x.localeCompare(y, ST.i18n.lang, { numeric: true }) : x - y) || a.fl.id - b.fl.id;
      });
      for (const row of rows) tbody.appendChild(row.el);
      dir.textContent = direction > 0 ? '↑' : '↓';
      root.scrollTop = 0;
    }
    sort.onchange = () => { direction = ['speed', 'power', 'wear'].includes(sort.value) ? -1 : 1; arrange(); };
    dir.onclick = () => { direction *= -1; arrange(); };
    filter.onchange = () => {
      if (filter.value === 'worn') ST.Tutorial?.used(s, 'wear');
      for (const r of rows) { r.el.hidden = !matches(r.fl, filter.value); r.check.checked = false; }
      count();
      root.scrollTop = 0;
    };
    all.onchange = () => { for (const r of visible()) r.check.checked = all.checked; count(); };
    tbody.onchange = count;
    order.onclick = () => show(s, selection(), null);
    count();
  }

  // Ein neues Ziel ändert unterwegs erteilte Befehle nur nach einzelner Freigabe.
  function show(s, ids, target) {
    const UI = ST.UI, { esc } = UI, me = s.factions[0];
    const known = id => me.explored.includes(id);
    const place = id => id == null ? '—' : known(id) ? s.systems[id].name : T('unexploredShort');
    const systems = s.systems.filter(sys => known(sys.id)).sort((a, b) => a.name.localeCompare(b.name, ST.i18n.lang));
    if (target != null && !known(target) && ST.Home.inSky(s, 0, target)) systems.unshift(s.systems[target]);
    const modal = UI.openModal(`${UI.modalHead(T('foOrder'), 'fleet')}
      <div class="fo-top"><button class="btn small" id="fo-back">‹ ${T('fleets')}</button>
      <select class="grow" id="fo-target" aria-label="${T('foTarget')}"><option value="">${T('foTarget')}</option>
      ${systems.map(sys => `<option value="${sys.id}">${esc(place(sys.id))}</option>`).join('')}</select>
      <button class="btn small" id="fo-map">${ST.icon('send')} ${T('foMap')}</button></div>
      <p class="sub">${T('foHint')}</p>
      <div class="fo-scroll"><table class="table"><thead><tr>${['fleet','empWhere','foTime','foArrival','foAction'].map(k => `<th>${T(k)}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <div class="fo-footer"><span class="grow" role="status"></span>
      <button class="btn" id="fo-cancel">${T('cancel')}</button>
      <button class="btn primary" id="fo-confirm">${T('foSend')}</button></div>`, 'wide fo-modal');
    const find = sel => modal.querySelector(sel);
    const picker = find('#fo-target'), body = find('tbody'), confirm = find('#fo-confirm');
    const changes = new Set();
    let shown = [];
    function summary() {
      const n = chosen(shown, changes).length;
      confirm.disabled = n === 0;
      find('[role=status]').textContent = T('foSummary', { n, total: ids.length });
    }
    function draw() {
      changes.clear();
      shown = preview(s, ids, target);
      body.innerHTML = ids.map(id => {
        const fl = s.fleets.find(f => f.owner === 0 && f.id === id);
        if (!fl) return '';
        const r = shown.find(row => row.id === id);
        const status = !r ? '—' : r.status === 'change' ?
          `<label><input type="checkbox" value="${id}"> ${T('fo_change')}</label>` :
          `<span class="${r.status === 'ready' ? 'pos' : r.status === 'blocked' ? 'neg' : 'sub'}">${T('fo_' + r.status)}</span>`;
        return `<tr><td><b>${esc(fl.name)}</b></td><td>${fl.dest == null ? '' : '→ '}${esc(place(fl.dest ?? fl.systemId))}</td>
          <td>${r?.eta ? T('turnsLeft', { n: r.eta }) : '—'}</td><td>${r?.arrival ?? '—'}</td><td>${status}</td></tr>`;
      }).join('');
      summary();
    }
    picker.value = target == null ? '' : String(target);
    picker.onchange = () => { target = picker.value === '' ? null : Number(picker.value); draw(); };
    body.onchange = e => {
      if (e.target.checked) changes.add(Number(e.target.value));
      else changes.delete(Number(e.target.value));
      summary();
    };
    find('#fo-back').onclick = () => UI.openEmpire('fleets', ids);
    find('#fo-cancel').onclick = () => UI.closeModal();
    find('#fo-map').onclick = () => ST.Main.chooseFleetTarget(ids);
    confirm.onclick = () => {
      const n = apply(s, ids, target, shown, changes);
      if (!n) { draw(); find('[role=status]').textContent = T('foChanged'); return; }
      if (ids.length > 1) ST.Tutorial?.used(s, 'shared');
      UI.pick = null;
      UI.closeModal();
      UI.refresh();
      ST.Main.paintShipIcons(document);
      UI.toast(T('foSent', { n, dest: place(target) }), 'good', 'fleet');
    };
    draw();
  }
  // Ein Entwurf für Karte und Liste. Der laufende Flug ändert sich erst beim Bestätigen.
  const pathOf = fl => fl.dest == null ? [] : [fl.dest, ...(fl.waypoints || [])];
  const routeName = (s, sys) => s.factions[0].explored.includes(sys.id)
    ? sys.name : T('unexploredShort') + ' #' + (sys.id + 1);

  function stopPlan(s, fl) {
    if (!fl || s.over || fl.owner !== 0 || !s.fleets.includes(fl) || fl.dest == null) return null;
    if (fl.systemId != null) return { id: fl.systemId, here: true };
    const nearest = s.systems.reduce((a,b) => G.dist(fl, b) < G.dist(fl, a) ? b : a);
    if (G.dist(fl, nearest) < 1) return { id: nearest.id, here: true };
    if (!G.setDestination(s, { ...fl }, nearest.id).ok) return null;
    return { id: nearest.id, here: false };
  }
  function stop(s, fl) {
    const plan = stopPlan(s, fl);
    if (!plan) return false;
    if (!plan.here) return G.setDestination(s, fl, plan.id).ok;
    fl.systemId = plan.id;
    fl.dest = null;
    delete fl.waypoints;
    delete fl.colonyTarget;
    return true;
  }
  function routePlan(s, fl) {
    const original = pathOf(fl), turn = s.turn;
    let points = original.slice(), clearing = false;
    const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
    const valid = () => !s.over && fl.owner === 0 && s.fleets.includes(fl) &&
      turn === s.turn && same(pathOf(fl), original);
    const keep = ids => fl.dest != null && ids[0] === fl.dest;
    const legs = ids => G.routePreview(s, fl, keep(ids) ? ids.slice(1) : ids, !keep(ids));
    function preview() {
      if (!valid()) return null;
      if (clearing) {
        const halt = stopPlan(s, fl);
        return halt && { halt, legs: [], changed: true };
      }
      const plan = legs(points);
      return plan && { legs: plan, changed: points.length > 0 && !same(points, original) };
    }
    function commit(shown) {
      if (!shown?.changed || !same(shown, preview())) return false;
      if (clearing) return stop(s, fl);
      return G.setRoute(s, fl, keep(points) ? points.slice(1) : points, !keep(points));
    }
    function change(next) {
      if (!valid() || !legs(next)) return false;
      points = next; clearing = false;
      return true;
    }
    return {
      get points() { return points.slice(); },
      get clearing() { return clearing; },
      preview, commit,
      reset(remove) { points = []; clearing = !!remove && !!original.length; },
      add(id) { return change([...points, id]); },
      remove(i) {
        if (i < 0 || i >= points.length) return false;
        const next = points.slice();
        next.splice(i, 1);
        // Bei A – B – A führt das Entfernen von B nur einmal nach A.
        if (i && next[i] === next[i-1]) next.splice(i, 1);
        if (next.length && next[0] === fl.systemId) next.shift();
        return change(next);
      },
      move(i, j) {
        if (i < 0 || j < 0 || i >= points.length || j >= points.length) return false;
        const next = points.slice();
        [next[i], next[j]] = [next[j], next[i]];
        return change(next);
      },
      reverse() {
        const next = points.slice().reverse();
        if (next[0] === fl.systemId) next.push(next.shift());
        return change(next);
      }
    };
  }

  function mapRoute(s, id, first) {
    const fl = s.fleets.find(f => f.owner === 0 && f.id === id);
    if (!fl || s.over) return;
    const plan = routePlan(s, fl), { esc } = ST.UI;
    if (first != null && (fl.dest != null || !plan.add(first))) return;
    const draft = { path: [], mount };
    const title = () => plan.clearing ? T('rtConfirmClear') : T(fl.dest == null ? 'rtStart' : 'rtSave');
    function confirm(shown, draw, close) {
      if (s !== ST.Main.state || !plan.commit(shown)) { draw(T('foChanged')); return; }
      if (fl.waypoints?.length) ST.Tutorial?.used(s, 'route');
      close();
      ST.UI.pick = null;
      ST.UI.refresh(); ST.Main.paintShipIcons(document);
      ST.UI.toast(T(plan.clearing ? 'rtCleared' : 'rtSaved', { fleet: fl.name }), 'good', 'fleet');
    }
    function summary(shown) {
      if (plan.clearing) return !shown ? T('rtNoStop') : shown.halt.here ? T('rtStay') :
        T('rtReturn', { name: routeName(s, s.systems[shown.halt.id]) });
      if (!shown) return T('rtInvalid');
      const last = shown.legs.at(-1);
      return last ? T('rtTotal', { n: last.arrival - s.turn, turn: last.arrival }) : T('rtMapHelp');
    }
    function mount(strip, close) {
      strip.className = 'rt-picker';
      strip.innerHTML = `<div class="rt-heading">${ST.icon('fleet')}<strong>${T('rtTitle')}</strong></div>
        <div class="rt-fleet">${esc(fl.name)}</div>
        <div class="rt-controls">
          <strong id="rt-step"></strong><div role="status"></div>
          <button class="btn primary" id="rt-apply"></button>
          <div class="rt-actions">
            <button class="btn small" id="rt-undo">${T('rtUndo')}</button>
            <button class="btn small" id="rt-list">${T('rtList')}</button>
            <button class="btn small" id="rt-leave">${T('cancel')}</button>
          </div>
        </div>
        <div class="rt-actions">
          <button class="btn small" id="rt-new">${T('rtNew')}</button>
          <button class="btn small" id="rt-reverse">${T('rtReverse')}</button>
          ${fl.dest != null ? `<button class="btn small" id="rt-clear">${T('rtClear')}</button>` : ''}
        </div>
        ${fl.dest != null ? `<div class="sub rt-replace">${T('rtReplace')}</div>` : ''}
        <ol class="rt-stops" aria-label="${esc(T('rtTitle'))}"></ol>`;
      const find = sel => strip.querySelector(sel);
      const list = find('.rt-stops');
      let shown;
      function draw(note) {
        const points = draft.path = plan.points;
        shown = plan.preview();
        find('#rt-step').textContent = plan.clearing ? T('rtClear') : points.length ? T('rtReady') : T('rtPick', { n: 1 });
        const status = find('[role=status]');
        status.classList.toggle('neg', !!note || !shown);
        status.textContent = note || summary(shown);
        find('#rt-undo').disabled = !points.length;
        find('#rt-reverse').disabled = points.length < 2;
        find('#rt-list').disabled = plan.clearing;
        const save = find('#rt-apply');
        save.disabled = !shown?.changed;
        save.textContent = title();
        list.innerHTML = points.map((sid, i) => {
          const leg = shown?.legs[i];
          return `<li><b>${i + 1}</b><div class="grow">${esc(routeName(s, s.systems[sid]))}
            ${!i && sid === fl.dest ? `<div class="sub">${T('rtFixed')}</div>` : ''}</div>
            <span class="sub">${leg ? T('rtArrival', { turn: leg.arrival }) : '—'}</span>
            <button class="btn small" data-rt-remove="${i}" aria-label="${esc(T('rtRemove') + ' ' + (i+1))}">×</button></li>`;
        }).join('');
      }
      const update = ok => draw(ok ? '' : T('rtInvalid'));
      draft.add = sys => { update(plan.add(sys)); list.scrollTop = list.scrollHeight; };
      list.onclick = e => {
        const b = e.target.closest('[data-rt-remove]');
        if (b) update(plan.remove(+b.dataset.rtRemove));
      };
      find('#rt-undo').onclick = () => update(plan.remove(plan.points.length - 1));
      find('#rt-new').onclick = () => { plan.reset(false); draw(); };
      find('#rt-reverse').onclick = () => update(plan.reverse());
      if (find('#rt-clear')) find('#rt-clear').onclick = () => { plan.reset(true); draw(); };
      find('#rt-leave').onclick = close;
      find('#rt-list').onclick = () => { close(); editRoute(); };
      find('#rt-apply').onclick = () => confirm(shown, draw, close);
      draw();
    }
    function editRoute() {
      const UI = ST.UI;
      const systems = s.systems.filter(sys => s.factions[0].explored.includes(sys.id))
        .sort((a,b) => a.name.localeCompare(b.name, ST.i18n.lang));
      const modal = UI.openModal(`${UI.modalHead(T('rtTitle') + ' · ' + esc(fl.name), 'fleet')}
        <p class="sub">${T('rtHelp')}</p>
        <div class="fo-top"><select class="grow" id="rt-add" aria-label="${T('rtAdd')}"></select>
        <button class="btn small" id="rt-map">${ST.icon('send')} ${T('foMap')}</button></div>
        <div class="fo-scroll"><table class="table"><thead><tr><th>#</th><th>${T('rtStop')}</th>
        <th>${T('foTime')}</th><th>${T('foArrival')}</th><th></th></tr></thead><tbody></tbody></table></div>
        <div class="fo-footer"><span class="grow" role="status"></span>
        <button class="btn" id="rt-cancel">${T('cancel')}</button>
        <button class="btn primary" id="rt-save">${title()}</button></div>`, 'wide fo-modal rt-modal');
      const find = sel => modal.querySelector(sel), body = find('tbody'), add = find('#rt-add');
      const status = find('[role=status]'), save = find('#rt-save');
      let shown;
      function draw(note) {
        const ids = plan.points;
        shown = plan.preview();
        add.innerHTML = `<option value="">${T('rtAdd')}</option>` + systems.map(sys =>
          `<option value="${sys.id}" ${sys.id === (ids.at(-1) ?? fl.systemId) || !G.inRange(s, 0, sys) ? 'disabled' : ''}>${esc(sys.name)}</option>`).join('');
        body.innerHTML = ids.map((sys, i) => {
          const leg = shown?.legs[i];
          const btn = (op, label, icon, disabled) => `<button class="btn small" data-op="${op}" aria-label="${T(label)}" title="${T(label)}" ${disabled ? 'disabled' : ''}>${icon}</button>`;
          return `<tr data-k="${i}"><td class="sub">${i + 1}</td><td><b>${esc(routeName(s, s.systems[sys]))}</b></td>
            <td>${leg ? T(leg.eta === 1 ? 'turnsOne' : 'turns', { n: leg.eta }) : '—'}</td><td>${leg?.arrival ?? '—'}</td>
            <td class="num">${btn('up', 'rtUp', '↑', !i) + btn('down', 'rtDown', '↓', i === ids.length - 1) + btn('remove', 'rtRemove', '×')}</td></tr>`;
        }).join('');
        status.textContent = note || summary(shown);
        save.disabled = !shown?.changed;
      }
      add.onchange = () => {
        if (add.value === '') return;
        draw(plan.add(+add.value) ? '' : T('rtInvalid'));
        const scroll = find('.fo-scroll');
        scroll.scrollTop = scroll.scrollHeight;
      };
      body.onclick = e => {
        const b = e.target.closest('button[data-op]');
        if (!b || b.disabled) return;
        const i = Number(b.closest('tr').dataset.k);
        const ok = b.dataset.op === 'remove' ? plan.remove(i) : plan.move(i, i + (b.dataset.op === 'up' ? -1 : 1));
        draw(ok ? '' : T('rtInvalid'));
      };
      find('#rt-map').onclick = () => ST.Main.chooseFleetTarget([id], draft);
      find('#rt-cancel').onclick = () => UI.closeModal();
      save.onclick = () => confirm(shown, draw, () => UI.closeModal());
      draw();
    }
    ST.Main.chooseFleetTarget([id], draft);
  }
  ST.FleetOrders = { matches, preview, apply, mount, show, mapRoute, routeName, routePlan, stop };
})();
