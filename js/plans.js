// Bauvorlagen sind einmalige Sammelaufträge. Die Vorschau verändert weder Lager noch Baulisten.
(function () {
  const G = ST.Game, D = ST.DATA;
  const presets = {
    growth: ['farm', 'habitat', 'genelab', 'weather'],
    industry: ['mine', 'factory', 'mine', 'factory', 'depot'],
    science: ['lab', 'academy', 'lab', 'spaceport'],
    border: ['battery', 'shield', 'barracks', 'platform'],
    recovery: ['spaceport', 'farm', 'academy', 'factory']
  };
  const valid = steps => Array.isArray(steps) && steps.length > 0 &&
    steps.every((b, i) => D.BUILDING_ORDER.includes(b) && steps.slice(0, i).filter(x => x === b).length < D.BUILDINGS[b].max);
  function library() {
    const saved = ST.Save.getPref('buildPlans', []);
    return Array.isArray(saved) ? saved.filter(p => p && typeof p.name === 'string' && p.name.trim() && valid(p.steps)) : [];
  }
  // Ein Eintrag je Zielstufe. Vorhandene und bereits bestellte Stufen werden angerechnet.
  function targets(steps) {
    const levels = {};
    return steps.map(b => {
      levels[b] = (levels[b] || 0) + 1;
      return { b, level: levels[b] };
    });
  }
  function preview(s, ids, steps) {
    const f = s.factions[0], cost = { ore: 0, crystal: 0 };
    const plan = { rows: [], count: 0, worlds: 0, cost };
    if (!valid(steps)) return plan;
    const goals = targets(steps);
    for (const id of new Set(ids)) {
      const p = s.planets[id];
      if (!p || p.owner !== 0 || p.id !== id) continue;
      const virtual = { ...p, queue: p.queue.slice() };
      const row = { id, add: [], skipped: [], ore: 0, crystal: 0 };
      for (const { b, level } of goals) {
        const o = G.buildingOption(s, virtual, b);
        // Bereits erledigt oder eine frühere Stufe wurde begründet übersprungen.
        if (o.target !== level) continue;
        const reason = o.tierNeed ? 'bpTier' : !o.reqOk || o.maxed ? 'bpLocked' :
          f.ore - cost.ore < o.cost.ore ? 'bpOre' : f.crystal - cost.crystal < o.cost.crystal ? 'bpCrystal' : '';
        if (reason) { row.skipped.push({ b, level, reason, tier: o.tierNeed }); continue; }
        row.add.push({ b, level });
        virtual.queue.push({ kind: 'building', id: b, level });
        for (const k of ['ore', 'crystal']) { cost[k] += o.cost[k]; row[k] += o.cost[k]; }
      }
      plan.rows.push(row);
      plan.count += row.add.length;
      if (row.add.length) plan.worlds++;
    }
    return plan;
  }
  function apply(s, ids, steps, shown) {
    const actual = preview(s, ids, steps);
    if (!actual.count || JSON.stringify(actual) !== JSON.stringify(shown)) return false;
    for (const row of actual.rows) for (const q of row.add)
      if (!G.enqueue(s, s.planets[row.id], 'building', q.b)) throw new Error('Bauauftrag weicht von der Vorschau ab');
    ST.Attention.invalidate();
    return true;
  }
  function categories(s, worlds) {
    const issues = ST.Attention.all(s).byId, supply = G.foodSupply(s, 0);
    return worlds.map(p => {
      const group = ST.Attention.groupOf(issues[p.id] || []), y = G.planetYield(s, p);
      return {
        all: true, managed: !!p.governor, paused: !!p.governor?.paused, critical: group === 'critical', idleOnly: group === 'idleOnly',
        loss: p.plague > 0 || p.pop > G.maxPop(s, p) || y.food - y.foodNeed + (supply[p.id] || 0) < -1e-6,
        captured: p.conqueredTurn != null && p.morale < G.HYPNOSIS_MORALE,
        idle: !G.laneHead(p, 0),
        upgrade: D.BUILDING_ORDER.some(b => {
          const o = G.buildingOption(s, p, b);
          return !o.maxed && o.reqOk && o.affordable;
        })
      };
    });
  }

  function mount(root, s, worlds, manageId, initialFilter) {
    const { esc, costHtml } = ST.UI, T = ST.T, I = ST.icon;
    const find = sel => root.querySelector(sel);
    const list = find('.bp-list'), rows = Array.from(list.children);
    const flags = categories(s, worlds);
    const bar = find('.bp-bar'), editor = find('.bp-editor');
    const filters = ['all', 'critical', 'loss', 'captured', 'idle', 'idleOnly', 'upgrade', 'managed', 'paused'];
    const option = (v, label) => `<option value="${v}">${esc(label)}</option>`;
    const btn = (id, label, cls = '') => `<button type="button" class="btn small ${cls}" data-plan="${id}">${label}</button>`;
    bar.innerHTML = `<select id="bp-filter" aria-label="${T('bpFilter')}">${filters.map(k => option(k, T('bp_' + k) + ' · ' + flags.filter(x => x[k]).length)).join('')}</select>
      <label><input id="bp-all" type="checkbox"> ${T('bpAll')}</label>
      <span class="sub grow" id="bp-count"></span>${btn('auto', T('gvTitle'))}${btn('open', I('factory') + T('bpPlans'), 'primary')}`;
    const filter = find('#bp-filter'), all = find('#bp-all'), status = find('.bp-status');
    const checks = rows.map(r => r.querySelector('input'));
    const selected = () => worlds.filter((p, i) => !rows[i].hidden && checks[i].checked).map(p => p.id);
    function count() {
      const n = selected().length, total = rows.filter(r => !r.hidden).length;
      all.disabled = !total;
      all.checked = total > 0 && n === total;
      all.indeterminate = n > 0 && n < total;
      find('#bp-count').textContent = T('bpCount', { n, total });
      status.textContent = total ? '' : T('bpNone');
    }
    function applyFilter() {
      rows.forEach((r, i) => { r.hidden = !flags[i][filter.value]; checks[i].checked = false; });
      root.scrollTop = 0;
      count();
    }
    filter.onchange = () => {
      if (filter.value !== 'all') ST.Tutorial?.used(s, 'filters');
      applyFilter();
    };
    all.onchange = () => { checks.forEach((c, i) => { c.checked = all.checked && !rows[i].hidden; }); count(); };
    list.onchange = count;
    if (filters.includes(initialFilter)) filter.value = initialFilter;
    applyFilter();

    let saved = library(), steps = [], key = 'growth', shown, ids, scroll;
    const label = q => ST.bName(q.b, q.level) + (q.b === 'shipyard' ? '' : ' ' + q.level);
    const entry = k => saved.find((p, i) => k === 'own' + i);
    function reason(q, id) {
      if (q.reason !== 'bpLocked') return T(q.reason, { n: q.tier });
      const f = s.factions[0], def = D.BUILDINGS[q.b];
      if (!G.reqMet(f, def.req)) return ST.UI.reqText(def.req);
      if (!G.invented(f, 'building', q.b)) return T('bpInvention');
      if (def.neutron) return G.isNeutron(s, s.planets[id]) ? T('forgeNeedsLab') : T('bpNeutron');
      const stage = ST.Home && ST.Home.STAGED[q.b];
      return stage ? T('stagedTip_' + stage) : T(q.reason);
    }
    function update() {
      shown = preview(s, ids, steps);
      find('#bp-steps').innerHTML = targets(steps).map((q, i) => `<li>
        ${I(q.b)}<span class="grow ellipsis">${esc(label(q))}</span>
        ${['up', 'down', 'remove'].map((a, j) => `<button type="button" class="btn small" data-plan="${a}" data-index="${i}" aria-label="${T('bp_' + a)}" ${(j === 0 && !i) || (j === 1 && i === steps.length - 1) ? 'disabled' : ''}>${['↑', '↓', '×'][j]}</button>`).join('')}</li>`).join('');
      const pick = find('#bp-building');
      for (const o of pick.options) o.disabled = !valid([...steps, o.value]);
      if (pick.selectedOptions[0]?.disabled) pick.value = Array.from(pick.options).find(o => !o.disabled)?.value || '';
      find('[data-plan=add]').disabled = !pick.value;
      find('[data-plan=save]').disabled = !steps.length;
      find('#bp-total').innerHTML = `<b>${T('bpSummary', { n: shown.count, w: shown.worlds, total: ids.length })}</b> ${costHtml(shown.cost)}`;
      find('[data-plan=apply]').disabled = !shown.count;
      find('#bp-preview').innerHTML = !ids.length ? T('bpSelectFirst') : !steps.length ? T('bpAddFirst') :
        shown.rows.map(r => `<li><div class="bp-line"><b class="grow ellipsis">${esc(s.planets[r.id].name)}</b>${costHtml(r)}</div>
          ${r.add.length ? `<div class="pos">${r.add.map(label).map(esc).join(' · ')}</div>` : ''}
          ${r.skipped.map(q => `<div class="sub">${esc(label(q))} — ${esc(reason(q, r.id))}</div>`).join('')}
          ${!r.add.length && !r.skipped.length ? `<div class="sub">${T('bpDone')}</div>` : ''}</li>`).join('');
    }
    function edit(k) {
      key = k;
      const custom = entry(k);
      steps = (custom ? custom.steps : presets[k] || []).slice();
      editor.innerHTML = `<div class="bp-line bp-top">${btn('back', '‹ ' + T('empProduction'))}
        <b class="grow">${T('bpPlans')}</b>
        <select id="bp-template" aria-label="${T('bpPlans')}">${option('new', T('bpNew'))}
        ${Object.keys(presets).map(v => option(v, T('bp_' + v))).join('')}
        ${saved.map((p, i) => option('own' + i, '★ ' + p.name)).join('')}</select></div>
        <div class="bp-columns"><div class="bp-box">
          <div class="bp-line"><input id="bp-name" type="text" maxlength="40" aria-label="${T('bpName')}" placeholder="${T('bpName')}" value="${esc(custom ? custom.name : '')}">
          ${btn('save', T('bpSave'))}${custom ? btn('delete', T('bpDelete')) : ''}</div>
          <div id="bp-feedback" role="status" class="sub"></div>
          <p class="sub">${T('bpLevels')}</p>
          <div class="bp-line"><select id="bp-building" aria-label="${T('bpBuilding')}">${D.BUILDING_ORDER.map(b => option(b, ST.bName(b, 1))).join('')}</select>
          ${btn('add', '+ ' + T('bpAdd'))}</div>
          <ol id="bp-steps"></ol>
        </div><div class="bp-box">
          <div class="bp-line"><b>${T('bpPreview')}</b><span class="grow"></span><span class="sub">${T('bpStock')}</span>${costHtml({ ore: s.factions[0].ore, crystal: s.factions[0].crystal })}</div>
          <p class="sub">${T('bpHint')}</p>
          <ul id="bp-preview"></ul>
          <div class="bp-line bp-foot"><div class="grow" id="bp-total"></div>${btn('apply', T('bpApply'), 'primary')}</div>
        </div></div>`;
      const template = find('#bp-template');
      template.value = k;
      template.onchange = () => edit(template.value);
      update();
    }
    function feedback(k) { find('#bp-feedback').textContent = T(k); }
    function persist(next, nextKey, msg) {
      if (!ST.Save.setPref('buildPlans', next)) return feedback('bpFailed');
      saved = next;
      edit(nextKey);
      feedback(msg);
    }
    function act(e) {
      const button = e.target.closest('button[data-plan]');
      if (!button || button.disabled) return;
      const action = button.dataset.plan, i = Number(button.dataset.index);
      if (action === 'auto') {
        ST.Tutorial?.used(s, 'automation');
        const panel = find('.gv-panel');
        bar.hidden = list.hidden = status.hidden = true;
        panel.hidden = false;
        ST.Governor.panel(panel, s, selected(), () => ST.UI.openEmpire('prod'));
        root.scrollTop = 0;
        return;
      }
      if (action === 'open') {
        ST.Tutorial?.used(s, 'templates');
        ids = selected();
        scroll = root.scrollTop;
        bar.hidden = list.hidden = status.hidden = true;
        editor.hidden = false;
        if (editor.childElementCount) update();
        else edit(key);
        root.scrollTop = 0;
        return;
      }
      if (action === 'back') {
        editor.hidden = true;
        bar.hidden = list.hidden = status.hidden = false;
        root.scrollTop = scroll;
        return;
      }
      if (action === 'save') {
        const name = find('#bp-name').value.trim();
        if (!name) return feedback('bpName');
        const index = saved.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
        if (index >= 0 && key !== 'own' + index) return feedback('bpExists');
        const next = saved.slice(), at = index < 0 ? saved.length : index;
        next[at] = { name, steps: steps.slice() };
        return persist(next, 'own' + at, 'bpSaved');
      }
      if (action === 'delete') {
        button.textContent = T('bpConfirm');
        button.dataset.plan = 'confirm';
        return;
      }
      if (action === 'confirm') return persist(saved.filter(p => p !== entry(key)), 'new', 'bpDeleted');
      if (action === 'apply') {
        if (!apply(s, ids, steps, shown)) { update(); return feedback('bpChanged'); }
        ST.Audio.sfx('build');
        ST.UI.refresh();
        ST.UI.openEmpire('prod');
        document.querySelector('.bp-status').textContent = T('bpApplied', { n: shown.count, w: shown.worlds });
        return;
      }
      if (action === 'add') steps.push(find('#bp-building').value);
      if (action === 'remove') steps.splice(i, 1);
      if (action === 'up' || action === 'down') {
        const j = i + (action === 'up' ? -1 : 1);
        [steps[i], steps[j]] = [steps[j], steps[i]];
      }
      find('#bp-feedback').textContent = '';
      update();
      if (action === 'add') find('#bp-steps').scrollTop = find('#bp-steps').scrollHeight;
    }
    bar.onclick = editor.onclick = act;
    if (manageId != null) {
      const i = worlds.findIndex(p => p.id === manageId);
      if (i !== -1) { checks[i].checked = true; find('[data-plan=auto]').click(); }
    }
  }
  ST.Plans = { presets, valid, targets, preview, apply, categories, library, mount };
})();
