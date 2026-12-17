// Freiwillige Bauverwaltung. Nur die bei der Zuweisung kopierten Zielstufen sind erlaubt.
(function () {
  const G = ST.Game, P = ST.Plans;
  const defaults = Object.freeze({ ore: 50, crystal: 20 });
  const amount = n => Number.isSafeInteger(n) && n >= 0;
  const validReserve = r => !!r && amount(r.ore) && amount(r.crystal);
  const reserve = s => s.buildReserve === undefined ? defaults : s.buildReserve;
  function setReserve(s, r) {
    if (!validReserve(r)) return false;
    s.buildReserve = { ore: r.ore, crystal: r.crystal };
    return true;
  }
  function options() {
    return Object.entries(P.presets).map(([preset, steps]) => ({ preset, steps })).concat(P.library());
  }
  function update(s, ids, action, plan) {
    let n = 0;
    for (const id of new Set(ids)) {
      const p = s.planets[id];
      if (!p || p.owner !== 0 || p.id !== id) continue;
      if (action === 'assign') {
        if (!plan || !P.valid(plan.steps)) continue;
        p.governor = { preset: plan.preset || '', name: plan.name || '', steps: plan.steps.slice(), paused: false };
      } else if (!p.governor) continue;
      else if (action === 'off') delete p.governor;
      else if (action === 'pause' || action === 'resume') p.governor.paused = action === 'pause';
      else continue;
      n++;
    }
    return n;
  }

  // Die erste baubare Stufe hat Vorrang. Bei knappen Mitteln darauf sparen.
  function next(s, p, a, funds) {
    if (a.paused) return { status: 'paused' };
    if (G.laneHead(p, 0)) return { status: 'busy' };
    if (!P.valid(a.steps)) return { status: 'invalid' };
    const r = reserve(s);
    if (!validReserve(r)) return { status: 'invalid' };
    let pending = false;
    for (const { b, level } of P.targets(a.steps)) {
      if (G.bl(p, b) >= level) continue;
      pending = true;
      const o = G.buildingOption(s, p, b);
      if (o.target !== level || !o.reqOk || o.maxed) continue;
      const { ore, crystal } = o.cost;
      const safe = funds.ore - ore >= r.ore && funds.crystal - crystal >= r.crystal;
      return { status: safe ? 'ready' : 'saving', b, level, ore, crystal };
    }
    return { status: pending ? 'locked' : 'done' };
  }

  // Dieselbe Reihenfolge und derselbe gemeinsame Vorrat für Anzeige und Rundenwechsel.
  function forecast(s, ids = [], plan = null) {
    const f = s.factions[0], funds = { ore: f.ore, crystal: f.crystal };
    const selected = new Set(ids), rows = new Map();
    const worlds = s.planets.filter(p => p.owner === 0 && (p.governor || (plan && selected.has(p.id))));
    worlds.sort((a, b) => b.pop - a.pop || a.id - b.id);
    for (const p of worlds) {
      const a = plan && selected.has(p.id) ? plan : p.governor;
      const row = next(s, p, a, funds);
      if (row.status === 'ready') { funds.ore -= row.ore; funds.crystal -= row.crystal; }
      rows.set(p.id, row);
    }
    return rows;
  }
  function run(s) {
    if (s.over || !s.factions[0].isHuman || !s.factions[0].alive || s.governorTurn === s.turn ||
        !s.planets.some(p => p.owner === 0 && p.governor && !p.governor.paused)) return 0;
    s.governorTurn = s.turn;
    let n = 0;
    for (const [id, row] of forecast(s)) {
      if (row.status !== 'ready') continue;
      const p = s.planets[id];
      if (G.enqueue(s, p, 'building', row.b, undefined, true)) n++;
    }
    if (n && ST.Attention) ST.Attention.invalidate();
    return n;
  }

  const T = (k, args) => ST.T(k, args);
  function name(a) {
    if (a.preset && Object.prototype.hasOwnProperty.call(P.presets, a.preset)) return T('bp_' + a.preset);
    return String(a.name || T('gvTitle'));
  }
  function describe(row) {
    let text = T('gv_' + row.status);
    if (row.b) text += ' · ' + ST.bName(row.b, row.level) + (row.b === 'shipyard' ? '' : ' ' + row.level);
    return text;
  }
  function badge(p) {
    const a = p.governor;
    if (!a) return '';
    return `<span class="gv-badge ellipsis ${a.paused ? 'paused' : ''}">${T(a.paused ? 'gv_paused' : 'gvTitle')} · ${ST.UI.esc(name(a))}</span>`;
  }
  function side(s, p) {
    if (!p.governor && !s.factions[0].launched) return '';
    const a = p.governor;
    return `<div class="gv-side">
      <button class="btn small" data-action="gov-open" data-id="${p.id}">${T('gvTitle')}</button>
      ${a ? `<span class="grow ellipsis">${ST.UI.esc(name(a))}</span>
      <button class="btn small" data-action="gov-toggle" data-id="${p.id}">${T(a.paused ? 'gvResume' : 'gvPause')}</button>
      <button class="btn small" data-action="gov-off" data-id="${p.id}">${T('gvOff')}</button>` : ''}
      </div>`;
  }

  function panel(root, s, ids, back) {
    const { esc, costHtml } = ST.UI, templates = options();
    const find = sel => root.querySelector(sel);
    const button = (k, label, cls = '') => `<button type="button" class="btn small ${cls}" data-gov="${k}">${T(label)}</button>`;
    const r = reserve(s);
    root.innerHTML = `<div class="bp-line bp-top">${button('back', 'empProduction')}
      <b class="grow">${T('gvTitle')}</b><span>${T('gvSelected', { n: ids.length })}</span></div>
      <div class="bp-columns">
        <div class="bp-box">
          <b>${T('gvMin')}</b>
          <div class="gv-reserve">${['ore', 'crystal'].map(k => `<label>${T(k)}
            <input id="gv-${k}" type="number" min="0" step="1" required value="${validReserve(r) ? r[k] : ''}"></label>`).join('')}
            ${button('save', 'gvSave')}</div>
          <p class="sub">${T('gvReserveHelp')}</p>
          <div id="gv-feedback" role="status"></div>
          <b>${T('bpPlans')}</b>
          <select id="gv-template" aria-label="${T('bpPlans')}"><option value="">${T('gvPick')}</option>
            ${templates.map((a, i) => `<option value="${i}">${esc(name(a))}</option>`).join('')}</select>
          <div id="gv-steps" class="sub"></div>
          <p class="sub">${T('gvHelp')}</p>
          ${button('assign', 'gvAssign', 'primary')}
        </div>
        <div class="bp-box">
          <div class="bp-line"><b class="grow" id="gv-heading"></b>${costHtml({ ore: s.factions[0].ore, crystal: s.factions[0].crystal })}</div>
          <ul id="gv-worlds"></ul>
          <p class="sub">${T('gvManual')}</p>
          <div class="bp-line">${button('pause', 'gvPause') + button('resume', 'gvResume') + button('off', 'gvOff')}</div>
        </div>
      </div>`;
    const select = find('#gv-template'), feedback = find('#gv-feedback');
    const inputs = [find('#gv-ore'), find('#gv-crystal')];
    const draft = () => ({ ore: inputs[0].valueAsNumber, crystal: inputs[1].valueAsNumber });
    const target = () => select.value === '' ? null : templates[Number(select.value)];
    function refresh() {
      const proposed = draft(), current = reserve(s), plan = target();
      const ok = validReserve(proposed) && inputs.every(el => el.validity.valid);
      const dirty = !validReserve(current) || proposed.ore !== current.ore || proposed.crystal !== current.crystal;
      const records = ids.map(id => s.planets[id].governor).filter(Boolean);
      find('[data-gov=save]').disabled = !ok || !dirty;
      find('[data-gov=assign]').disabled = !plan || !ids.length || dirty || !ok;
      find('[data-gov=pause]').disabled = !records.some(a => !a.paused);
      find('[data-gov=resume]').disabled = dirty || !ok || !records.some(a => a.paused);
      find('[data-gov=off]').disabled = !records.length;
      feedback.textContent = !ok ? T('gvInvalid') : dirty ? T('gvUnsaved') : '';
      find('#gv-heading').textContent = T(plan ? 'gvPreview' : 'gvCurrent');
      find('#gv-steps').textContent = plan ? P.targets(plan.steps).map(q =>
        ST.bName(q.b, q.level) + (q.b === 'shipyard' ? '' : ' ' + q.level)).join(' → ') : '';
      const rows = forecast(s, ids, plan);
      find('#gv-worlds').innerHTML = !ids.length ? T('bpSelectFirst') : ids.map(id => {
        const p = s.planets[id], row = rows.get(id);
        return `<li><div class="bp-line"><b class="grow ellipsis">${esc(p.name)}</b>${row ? costHtml(row) : ''}</div>
          <div class="sub">${p.governor ? esc(name(p.governor)) : T('gvManualOnly')}${plan ? ' → ' + esc(name(plan)) : ''}</div>
          ${row ? `<div class="${row.status === 'ready' ? 'pos' : 'sub'}">${esc(describe(row))}</div>` : ''}</li>`;
      }).join('');
    }
    inputs.forEach(el => { el.oninput = refresh; });
    select.onchange = refresh;
    root.onclick = e => {
      const b = e.target.closest('button[data-gov]');
      if (!b || b.disabled) return;
      const action = b.dataset.gov;
      if (action === 'back') { back(); return; }
      if (action === 'save') {
        if (!setReserve(s, draft())) return;
        refresh();
        feedback.textContent = T('gvSaved');
        return;
      }
      const n = update(s, ids, action, target());
      select.value = '';
      ST.UI.refresh();
      refresh();
      feedback.textContent = T('gvUpdated', { n });
    };
    refresh();
  }
  ST.Governor = { reserve, setReserve, update, forecast, run, badge, side, panel };
})();
