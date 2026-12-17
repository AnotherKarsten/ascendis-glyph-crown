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
    if (!obj || obj.version !== 1 || !Number.isSafeInteger(obj.turn) || obj.turn < 1 ||
        !obj.settings || !obj.attitude || !obj.diplo) return false;
    for (const key of ['systems', 'planets', 'factions', 'fleets', 'messages', 'reports', 'history']) {
      if (!Array.isArray(obj[key])) return false;
    }
    const { systems, planets, factions, fleets } = obj;
    const validId = (list, id) => Number.isInteger(id) && id >= 0 && id < list.length;
    if (obj.surveys!=null) {
      if (typeof obj.surveys!=='object' || Array.isArray(obj.surveys)) return false;
      for (const [key,q] of Object.entries(obj.surveys)) {
        if (!q || !validId(factions,q.a) || !validId(factions,q.b) || q.a===q.b ||
            key!==Math.min(q.a,q.b)+'-'+Math.max(q.a,q.b) || !validId(systems,q.sys) ||
            !['joint','solo'].includes(q.mode) || ![undefined,'done','lost'].includes(q.status) ||
            !Number.isSafeInteger(q.started) || !Number.isSafeInteger(q.limit) || q.limit<q.started ||
            !Array.isArray(q.team) || q.team.length!==(q.mode==='joint'?2:1) ||
            !q.team.every((x,i)=>x && x.owner===(i?q.b:q.a) && Number.isSafeInteger(x.id) && typeof x.done==='boolean')) return false;
      }
    }
    return factions.length > 0 && factions[0]?.isHuman === true &&
      factions.every((f, i) => f && f.id === i && typeof f.name === 'string' &&
        f.research && f.research.levels && validId(planets, f.home) &&
        (f.deliveries === undefined || (Array.isArray(f.deliveries) && f.deliveries.every(d =>
          d && validId(planets, d.from) && validId(planets, d.to) && d.from !== d.to &&
          Number.isSafeInteger(d.turn) && d.turn > obj.turn && d.turn <= obj.turn + ST.DATA.TRANSIT_TURNS &&
          Number.isSafeInteger(d.ore) && d.ore >= 0 && Number.isSafeInteger(d.crystal) &&
          d.crystal >= 0 && (d.ore > 0 || d.crystal > 0))))) &&
      systems.every((s, i) => s && s.id === i && Number.isFinite(s.x) && Number.isFinite(s.y) &&
        Array.isArray(s.planets) && s.planets.every(id => validId(planets, id) && planets[id]?.systemId === i)) &&
      planets.every((p, i) => p && p.id === i && validId(systems, p.systemId) &&
        (p.owner == null || validId(factions, p.owner)) && Array.isArray(p.queue)) &&
      fleets.every(fl => fl && fl.ships && (fl.systemId == null || validId(systems, fl.systemId)) &&
        (fl.dest == null || validId(systems, fl.dest)) &&
        (fl.colonyTarget == null || (validId(planets, fl.colonyTarget) &&
          planets[fl.colonyTarget].systemId === (fl.dest ?? fl.systemId))) &&
        (fl.waypoints == null || (fl.dest != null && Array.isArray(fl.waypoints) &&
          fl.waypoints.every((id, i, list) => validId(systems, id) && id !== (i ? list[i - 1] : fl.dest)))));
  }
  function deserialize(text) {
    return checkedState(JSON.parse(text));
  }
  function checkedState(obj) {
    const state = obj && obj.game ? obj.game : obj;
    if (!validate(state)) throw new Error('invalid');
    if (ST.Home && ST.Home.ensurePirates) ST.Home.ensurePirates(state);
    return state;
  }

  // Lokales Format lz1. Kurze Rückverweise auf wiederholte Textstücke, direkt in
  // UTF-16. Synchron, damit ein früherer Autosave nie einen späteren überholt.
  // Nur intern lesen. Exporte und Importe bleiben unverändertes JSON.
  const MAX_CHARS = 16 * 1024 * 1024;
  const MATCH = 0x8000, ESC = 0xc000;
  function asText(words, size) {
    const parts = [];
    for (let i = 0; i < size; i += 8192) {
      parts.push(String.fromCharCode(...words.subarray(i, Math.min(size, i + 8192))));
    }
    return parts.join('');
  }
  function checksum(text) {
    const mul = Math.imul;
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = mul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function pack(text) {
    const n = text.length, min = Math.min;
    if (n < 256 || n > MAX_CHARS) return null;
    const table = new Int32Array(65536), words = new Uint16Array(n);
    let used = 0;
    for (let i = 0; i < n;) {
      if (used + 2 >= n) return null;
      const a = text.charCodeAt(i);
      if (i + 3 < n) {
        const hash = (((a * 31 + text.charCodeAt(i + 1)) * 31 + text.charCodeAt(i + 2)) * 31 + text.charCodeAt(i + 3)) & 65535;
        const prev = table[hash] - 1;
        table[hash] = i + 1;
        if (prev >= 0 && i - prev <= 32768) {
          const end = min(n - i, ESC - MATCH + 3);
          let len = 0;
          while (len < end && text.charCodeAt(prev + len) === text.charCodeAt(i + len)) len++;
          if (len >= 4) {
            words[used++] = MATCH + len - 4;
            // Der Abstand liegt oberhalb der JSON-Steuerzeichen.
            words[used++] = i - prev + 255;
            i += len;
            continue;
          }
        }
      }
      if (a >= MATCH) words[used++] = ESC;
      words[used++] = a & 0x7fff;
      i++;
    }
    return { codec: 'lz1', length: n, hash: checksum(text), data: asText(words, used) };
  }
  function unpack(record) {
    const { length, data } = record;
    if (record.codec !== 'lz1' || !Number.isSafeInteger(length) || length < 1 || length > MAX_CHARS ||
        typeof data !== 'string' || data.length >= length) throw new Error('invalid');
    const words = new Uint16Array(length);
    let pos = 0;
    for (let i = 0; i < data.length; i++) {
      if (pos >= length) throw new Error('invalid');
      const code = data.charCodeAt(i);
      if (code < MATCH) { words[pos++] = code; continue; }
      const arg = data.charCodeAt(++i);
      if (code === ESC && arg < MATCH) { words[pos++] = arg + MATCH; continue; }
      if (code >= ESC || !(arg >= 256 && arg < 32768 + 256)) throw new Error('invalid');
      const len = code - MATCH + 4, start = pos - (arg - 255);
      if (start < 0 || pos + len > length) throw new Error('invalid');
      // Überlappende Kopien sind bei langen Wiederholungen beabsichtigt.
      for (let j = 0; j < len; j++) words[pos++] = words[start + j];
    }
    if (pos !== length) throw new Error('invalid');
    const text = asText(words, pos);
    if (checksum(text) !== record.hash) throw new Error('invalid');
    return text;
  }
  function readGame(key) {
    const text = safeGet(key);
    if (!text) return null;
    const record = JSON.parse(text);
    return record?.codec !== undefined ? deserialize(unpack(record)) : checkedState(record);
  }
  function writeGame(key, state, name) {
    try {
      const info = meta(state, name), text = serialize(state);
      if (!text) return false;
      let value;
      try {
        const packed = pack(text);
        if (packed) value = JSON.stringify({ meta: info, ...packed });
      } catch (e) { /* Ohne Kompression das bisherige Format verwenden. */ }
      if (!value || value.length >= text.length) {
        value = '{"meta":' + JSON.stringify(info) + ',"game":' + text + '}';
      }
      // Kein vorheriges Löschen. Bei Platzmangel bleibt der alte Wert erhalten.
      return safeSet(key, value);
    } catch (e) { return false; }
  }
  function autosave(state) { return writeGame('autosave', state, 'Autosave'); }
  function loadAutosave() { return readGame('autosave'); }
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
  function saveSlot(state, i, name) { return writeGame('slot' + i, state, name); }
  function loadSlot(i) { return readGame('slot' + i); }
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

  function getPref(k, def) { const v = safeGet('pref.' + k); try { return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function setPref(k, v) { return safeSet('pref.' + k, JSON.stringify(v)); }

  ST.Save = { autosave, loadAutosave, autosaveMeta, listSlots, saveSlot, loadSlot, deleteSlot, exportFile, importFile, serialize, deserialize, getPref, setPref };
})();
