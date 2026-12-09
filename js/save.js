// Ascendis: Glyph Crown – Speichern im Browser, Export und Import als Datei
(function () {
  const PREFIX = 'ascendis.';
  const SLOTS = 10;

  function safeGet(k) { try { return localStorage.getItem(PREFIX + k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(PREFIX + k, v); return true; } catch (e) { return false; } }
  function safeDel(k) { try { localStorage.removeItem(PREFIX + k); } catch (e) { /* ignorieren */ } }

  function meta(state, name) {
    const h = state.factions[0];
    return { name: name || '', turn: state.turn, faction: h.name, color: h.color, date: new Date().toISOString(),
      planets: state.planets.filter(p => p.owner === 0).length };
  }
  function serialize(state) { return JSON.stringify(state); }
  function validate(obj) {
    return obj && obj.version === 1 && Array.isArray(obj.systems) && Array.isArray(obj.planets) &&
      Array.isArray(obj.factions) && Array.isArray(obj.fleets) && typeof obj.turn === 'number';
  }
  function deserialize(text) {
    const obj = JSON.parse(text);
    const state = obj && obj.game ? obj.game : obj;
    if (!validate(state)) throw new Error('invalid');
    if (ST.Home && ST.Home.ensurePirates) ST.Home.ensurePirates(state);
    return state;
  }

  function autosave(state) { return safeSet('autosave', JSON.stringify({ meta: meta(state, 'Autosave'), game: state })); }
  function loadAutosave() { const t = safeGet('autosave'); return t ? deserialize(t) : null; }
  function autosaveMeta() { const t = safeGet('autosave'); try { return t ? JSON.parse(t).meta : null; } catch (e) { return null; } }

  function listSlots() {
    const out = [];
    for (let i = 1; i <= SLOTS; i++) {
      const t = safeGet('slot' + i);
      let m = null;
      if (t) { try { m = JSON.parse(t).meta; } catch (e) { m = null; } }
      out.push({ slot: i, meta: m });
    }
    return out;
  }
  function saveSlot(state, i, name) { return safeSet('slot' + i, JSON.stringify({ meta: meta(state, name), game: state })); }
  function loadSlot(i) { const t = safeGet('slot' + i); return t ? deserialize(t) : null; }
  function deleteSlot(i) { safeDel('slot' + i); }

  function exportFile(state) {
    const data = JSON.stringify({ app: 'ascendis-glyph-crown', meta: meta(state), game: state }, null, 0);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const safe = state.factions[0].name.replace(/[^a-z0-9äöüß_-]+/gi, '_');
    a.download = `ascendis_${safe}_${ST.T('turn').toLowerCase()}${state.turn}.json`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function importFile(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => { try { resolve(deserialize(r.result)); } catch (e) { reject(e); } };
      r.onerror = () => reject(r.error);
      r.readAsText(file);
    });
  }

  function getPref(k, def) { const v = safeGet('pref.' + k); return v == null ? def : JSON.parse(v); }
  function setPref(k, v) { safeSet('pref.' + k, JSON.stringify(v)); }

  ST.Save = { autosave, loadAutosave, autosaveMeta, listSlots, saveSlot, loadSlot, deleteSlot, exportFile, importFile, serialize, deserialize, getPref, setPref };
})();
