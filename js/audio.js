// Ascendis: Glyph Crown – generative mehrstimmige Musik und Soundeffekte (Web Audio, ohne Dateien)
(function () {
  const A = {
    ctx: null, master: null, musicBus: null, sfxBus: null, reverb: null, delay: null,
    vol: { master: 0.8, music: 0.6, sfx: 0.8 }, mood: 'calm', playing: false,
    nextTime: 0, step: 0, bar: 0, timer: null, live: new Set(), mel: null, jingleEnd: 0, lastHit: 0,
  };

  function init() {
    if (A.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = A.ctx = new AC();
    A.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3;
    A.master.connect(comp); comp.connect(ctx.destination);
    A.musicBus = ctx.createGain(); A.sfxBus = ctx.createGain();
    // Musik hat eine eigene Blende (A.musicFade) für Hauptsignal UND Hallanteil: so verstummt beim
    // Absenken wirklich alles, auch Hallfahnen und Echos der Hintergrundmusik
    A.musicFade = ctx.createGain(); A.musicSend = ctx.createGain(); A.musicSendFade = ctx.createGain();
    // Zweite Stufe (A.musicDim): Musik leiser, solange ein Kampf, eine Szene oder eine Botschaft offen ist
    A.musicDim = ctx.createGain(); A.musicSendDim = ctx.createGain();
    A.musicBus.connect(A.musicFade); A.musicFade.connect(A.musicDim); A.musicDim.connect(A.master); A.sfxBus.connect(A.master);
    // Wiederverwendbares Rauschen (2 s) für alle Geräusche
    const nl = ctx.sampleRate * 2;
    A.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = A.noise.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    // Hall: dunkle, gedämpfte Impulsantwort mit Vorverzögerung und frühen Reflexionen.
    // Eingangsfilter halten Bässe und Zischen aus der Hallfahne heraus.
    A.reverb = ctx.createGain();
    const rvHp = ctx.createBiquadFilter(); rvHp.type = 'highpass'; rvHp.frequency.value = 170;
    const rvLp = ctx.createBiquadFilter(); rvLp.type = 'lowpass'; rvLp.frequency.value = 5200;
    const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 3.6, 2.6);
    const rvGain = ctx.createGain(); rvGain.gain.value = 0.6;
    A.reverb.connect(rvHp); rvHp.connect(rvLp); rvLp.connect(conv); conv.connect(rvGain); rvGain.connect(A.master);
    // Echo für Arpeggio
    A.delay = ctx.createDelay(1.5); A.delay.delayTime.value = 0.375;
    const fb = ctx.createGain(); fb.gain.value = 0.34;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    A.delay.connect(dl); dl.connect(fb); fb.connect(A.delay); dl.connect(A.musicBus); dl.connect(A.musicSend);
    A.musicSend.connect(A.musicSendFade); A.musicSendFade.connect(A.musicSendDim); A.musicSendDim.connect(A.reverb);
    A.musicDim.gain.value = A.musicSendDim.gain.value = A.dim != null ? A.dim : 1;
    if (A.hold) { A.musicFade.gain.value = 0; A.musicSendFade.gain.value = 0; }
    applyVolumes();
  }
  // Impulsantwort: Rauschen, das mit der Zeit immer dunkler wird (Luft-/Wanddämpfung),
  // je Kanal unabhängig für breites Stereo, auf gleiche Energie normiert
  function impulse(ctx, secs, decay) {
    const sr = ctx.sampleRate, len = Math.floor(sr * secs), pre = Math.floor(sr * 0.022);
    const buf = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let y = 0, e = 0;
      for (let i = pre; i < len; i++) {
        const p = (i - pre) / (len - pre);
        const a = 0.55 * Math.pow(1 - p, 1.6) + 0.035; // Glättung: anfangs hell, später dumpf
        y += a * ((Math.random() * 2 - 1) - y);
        d[i] = y * Math.pow(1 - p, decay) * (1 + 1.5 * (1 - p) * (1 - p));
      }
      // frühe Reflexionen
      for (let k = 0; k < 7; k++) { const i = pre + Math.floor(sr * (0.004 + Math.random() * 0.07)); d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - k * 0.05); }
      for (let i = 0; i < len; i++) e += d[i] * d[i];
      const norm = Math.sqrt((len / 3) / (2 * decay + 1) / (e || 1)) * 0.8;
      for (let i = 0; i < len; i++) d[i] *= norm;
    }
    return buf;
  }
  function applyVolumes() {
    if (!A.ctx) return;
    const t = A.ctx.currentTime;
    A.master.gain.setTargetAtTime(A.vol.master, t, 0.1);
    A.musicBus.gain.setTargetAtTime(A.vol.music * 0.5 * (MOOD_LVL[A.mood] || 1), t, 0.1);
    A.musicSend.gain.setTargetAtTime(A.vol.music / 0.6, t, 0.1);
    A.sfxBus.gain.setTargetAtTime(A.vol.sfx * 0.6, t, 0.1);
  }
  function setVolume(kind, v) { A.vol[kind] = v; applyVolumes(); }

  // ---------- Pegelabgleich ----------
  // Gemessen mit tools/sound-levels.js (Lautheit nach EBU R128). Ziel: Hintergrundmusik etwa −30 LUFS,
  // Kampfgeräusche klar darüber (Mischung etwa −24 LUFS, Musik ist im Kampf aus), Jingles einheitlich um −22 LUFS (kurzzeitig),
  // Bedienklänge leise, Alarm und eingehende Nachrichten deutlich hörbar.
  const SFX_LVL = { click: 2.2, select: 1.4, endturn: 0.63, research: 1.33, laser: 10, torpedo: 2, hit: 3.6, explosion: 1.8,
    shieldhit: 6, incoming: 1.9, tip: 1.6, pursuit: 2.5, alarm: 3.4, knell: 1.6 };
  const JINGLE_LVL = { research: 1.75, discovery: 1.85, milestone: 1.9, colony: 7, rank: 1.1, launch: 1.15, victory: 1.2, defeat: 1.3,
    breaking: 0.8, window: 0.85, title: 0.78, ascend: 0.82 };
  // Stimmungen klingen unterschiedlich dicht; so bleibt die Musik in allen Lagen gleich laut
  const MOOD_LVL = { calm: 1, bright: 0.97, tension: 1.3, battle: 0.9 };
  // eigener Pegelregler je Klang, hängt am Effektbus
  function levelBus(f) {
    if (!f || f === 1) return A.sfxBus;
    const g = A.ctx.createGain(); g.gain.value = f; g.connect(A.sfxBus); return g;
  }

  // ---------- Harmonik ----------
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // Akkordfolgen (Grundton MIDI + Intervalle); ruhig: weit und schwebend, Kampf: treibend
  const PROG = {
    calm: [[45, [0, 7, 12, 15, 19]], [41, [0, 7, 12, 16, 19]], [48, [0, 7, 12, 16, 23]], [43, [0, 7, 14, 17, 22]],
           [45, [0, 7, 12, 15, 22]], [38, [0, 7, 12, 15, 19]], [41, [0, 7, 11, 16, 19]], [40, [0, 7, 12, 16, 22]]],
    battle: [[45, [0, 7, 12, 15]], [45, [0, 7, 12, 15]], [41, [0, 7, 12, 16]], [43, [0, 7, 12, 16]],
             [45, [0, 7, 12, 15]], [48, [0, 7, 12, 16]], [46, [0, 7, 12, 16]], [40, [0, 7, 12, 16]]],
    // Bedrohung: dunkel, chromatische Bässe
    tension: [[45, [0, 7, 12, 15]], [46, [0, 6, 12, 15]], [45, [0, 7, 12, 15]], [44, [0, 7, 11, 15]],
              [45, [0, 7, 12, 15]], [41, [0, 6, 12, 16]], [40, [0, 7, 13, 16]], [40, [0, 7, 12, 16]]],
    // Aufschwung: hell, lydisch-dur
    bright: [[48, [0, 7, 12, 16, 19]], [43, [0, 7, 14, 16, 19]], [45, [0, 7, 12, 15, 19]], [41, [0, 7, 12, 18, 21]],
             [48, [0, 7, 12, 16, 23]], [40, [0, 7, 12, 15, 19]], [41, [0, 7, 12, 16, 21]], [43, [0, 7, 14, 17, 19]]],
  };
  const BPM = { calm: 72, bright: 80, tension: 86, battle: 112 };
  // Tonvorrat je Stimmung (Tonklassen): a-Moll bzw. C-Dur, Grundton der Tonart
  const KEY = { calm: { tonic: 57, pcs: [9, 11, 0, 2, 4, 5, 7] }, battle: { tonic: 57, pcs: [9, 11, 0, 2, 4, 5, 7] },
    tension: { tonic: 57, pcs: [9, 11, 0, 2, 4, 5, 7] }, bright: { tonic: 60, pcs: [0, 2, 4, 5, 7, 9, 11] } };
  // Leitmotiv (Halbtöne über dem Grundton) – dasselbe wie in den Jingles
  const LEIT = [0, 7, 12, 10, 7, 5, 7];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  // nächstgelegener Ton aus einer Tonklassen-Menge
  function snap(n, pcs) {
    for (let d = 0; d < 7; d++) { if (pcs.includes(((n - d) % 12 + 12) % 12)) return n - d; if (pcs.includes(((n + d) % 12 + 12) % 12)) return n + d; }
    return n;
  }

  function voice(type, freq, t, dur, gain, opts) {
    opts = opts || {};
    const ctx = A.ctx;
    const g = ctx.createGain(); g.gain.value = 0; g._t0 = t;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.cutoff || 2000; f.Q.value = opts.q || 0.7;
    const det = opts.detune || [0];
    const r = opts.release || 0.3, end = t + dur + r + 0.1;
    let last;
    for (const d of det) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = d;
      if (opts.glide) { o.frequency.setValueAtTime(freq * opts.glide, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.06); }
      if (opts.vibrato) {
        // Vibrato setzt verzögert ein, wie bei Sängern oder Streichern
        const lfo = ctx.createOscillator(), lg = ctx.createGain();
        lfo.frequency.value = rnd(4.8, 5.6); lg.gain.setValueAtTime(opts.vibDelay ? 0 : opts.vibrato, t);
        if (opts.vibDelay) lg.gain.linearRampToValueAtTime(opts.vibrato, t + opts.vibDelay);
        lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(end);
      }
      o.connect(f); o.start(t); o.stop(end); last = o;
    }
    if (opts.filterEnv) { f.frequency.setValueAtTime(opts.cutoff * 0.3, t); f.frequency.linearRampToValueAtTime(opts.cutoff, t + (opts.attack || 0.01) + 0.1); f.frequency.linearRampToValueAtTime(opts.cutoff * 0.5, t + dur); }
    if (opts.breathe) {
      // langsam atmender Filter für Flächen (klingt nach Streichern statt nach starrem Synthesizer)
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = rnd(0.07, 0.19); lg.gain.value = opts.cutoff * opts.breathe;
      lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); lfo.stop(end);
    }
    const a = opts.attack || 0.01;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain / det.length, t + a);
    g.gain.setValueAtTime(gain / det.length, t + Math.max(a, dur - 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    f.connect(g);
    const bus = opts.bus || A.musicBus;
    let out = g;
    if (opts.pan != null && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = opts.pan; g.connect(p); out = p; }
    out.connect(bus); if (opts.send) out.connect(sendFor(bus, opts.send));
    // laufende Musikstimmen merken, damit Stimmungswechsel sie ausblenden können
    if (bus === A.musicBus) { A.live.add(g); last.onended = () => A.live.delete(g); }
    return g;
  }
  // Hallanteil der Hintergrundmusik läuft über die Musikblende, nicht direkt in den Hall
  function sendFor(bus, send) { return bus === A.musicBus && send === A.reverb ? A.musicSend : send; }
  // Ausgang mit Stereoposition (für Effekte)
  function outAt(pan, bus) {
    bus = bus || A.sfxBus;
    if (pan == null || !A.ctx.createStereoPanner) return bus;
    const p = A.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(bus); return p;
  }
  function noiseHit(t, dur, gain, freq, type, bus, opts) {
    opts = opts || {};
    const ctx = A.ctx;
    const src = ctx.createBufferSource(); src.buffer = A.noise; src.loop = true;
    if (opts.rate) src.playbackRate.value = opts.rate;
    const f = ctx.createBiquadFilter(); f.type = type || 'highpass'; f.frequency.value = freq; if (opts.q) f.Q.value = opts.q;
    if (opts.sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur); }
    const g = ctx.createGain();
    if (opts.attack) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + opts.attack); }
    else g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus || A.musicBus); if (opts.send) g.connect(sendFor(bus || A.musicBus, opts.send));
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    return g;
  }
  function kick(t, gain, bus, from, to, len) {
    const ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    len = len || 0.5;
    o.frequency.setValueAtTime(from || 110, t); o.frequency.exponentialRampToValueAtTime(to || 38, t + len * 0.5);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(bus || A.musicBus); o.start(t); o.stop(t + len + 0.05);
  }
  // Glocke mit unharmonischen Teiltönen wie bei echtem Metall
  function bell(freq, t, len, gain, bus, send) {
    [[1, 1, 1], [2.0, 0.35, 0.6], [2.76, 0.25, 0.4], [5.4, 0.1, 0.2]].forEach(([m, gm, lm]) =>
      voice('sine', freq * m, t, 0.005, gain * gm, { attack: 0.003, release: Math.max(0.15, len * lm), bus, send }));
  }

  // ---------- Melodie: Phrasen aus dem Leitmotiv, an den Akkord angepasst ----------
  const RHYTHMS = [
    [[0, 6], [6, 2], [8, 4], [12, 4]],
    [[0, 3], [3, 1], [4, 4], [8, 8]],
    [[0, 8], [8, 2], [10, 2], [12, 4]],
    [[2, 2], [4, 4], [8, 2], [10, 6]],
    [[0, 4], [4, 4], [8, 8]],
    [[0, 12], [12, 4]],
  ];
  function motifVariant() {
    const m = LEIT.slice();
    switch (Math.floor(Math.random() * 5)) {
      case 1: return m.reverse();
      case 2: return m.map(x => 12 - x);
      case 3: return m.slice(0, 4).concat(m.slice(0, 3).map(x => x + 2));
      case 4: return m.map((x, i) => i % 2 ? x - 2 : x);
      default: return m;
    }
  }
  function melodyBar(mood, root, ints, lastBar) {
    const key = KEY[mood] || KEY.calm;
    if (!A.mel || A.mel.i >= A.mel.notes.length) A.mel = { notes: motifVariant(), i: 0, shift: pick([0, 0, -5, 2, 5]) };
    const chordPcs = ints.map(i => (root + i) % 12);
    const rhythm = lastBar ? pick([[[0, 4], [4, 12]], [[0, 16]], [[0, 2], [2, 2], [4, 12]]]) : pick(RHYTHMS);
    return rhythm.map(([st, len], k) => {
      let n = key.tonic + 12 + A.mel.shift + A.mel.notes[A.mel.i++ % A.mel.notes.length];
      const strong = st === 0 || st === 8 || (lastBar && k === rhythm.length - 1);
      // betonte Töne auf Akkordtöne, Phrasenende auf den Grundton des Akkords
      if (lastBar && k === rhythm.length - 1) n = snap(n, [root % 12]);
      else n = snap(n, strong ? chordPcs : key.pcs);
      while (n > 83) n -= 12; while (n < 64) n += 12;
      return { st, len, n };
    });
  }
  function melodyNote(t, n, len, stepDur, mood) {
    const dur = stepDur * len * 0.92, g = rnd(0.036, 0.05) * (mood === 'bright' ? 1.1 : 1);
    const o = { attack: 0.09, release: 1.1, vibrato: 11, vibDelay: Math.min(0.5, dur * 0.6), send: A.reverb, pan: 0.15, cutoff: 2600 };
    voice('triangle', midi(n), t, dur, g, o);
    voice('sine', midi(n + 12), t, dur, g * 0.22, Object.assign({}, o, { pan: -0.1 }));
  }

  // ---------- Sequenzer (16tel-Schritte) ----------
  function fadeLive(secs) {
    const t = A.ctx.currentTime;
    for (const g of A.live) {
      const p = g.gain;
      // noch nicht begonnene Stimmen ganz streichen, klingende sanft ausblenden
      if (g._t0 > t) { p.cancelScheduledValues(0); p.setValueAtTime(0, t); continue; }
      if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
      p.setTargetAtTime(0.0001, t, secs / 3);
    }
    A.live.clear();
  }
  function switchMood(m) {
    const fromBattle = A.mood === 'battle', toBattle = m === 'battle';
    if (fromBattle || toBattle) fadeLive(toBattle ? 0.5 : 1.4);
    A.mood = m; A.bar = 0; A.step = 0; A.mel = null;
    applyVolumes();
  }
  function schedule() {
    const ctx = A.ctx;
    while (A.nextTime < ctx.currentTime + 0.25) {
      // Stimmungswechsel am Taktanfang; Kampf schon auf dem nächsten Schlag
      const pend = A.pendingMood;
      if (pend && pend !== A.mood && (A.step % 16 === 0 || (pend === 'battle' && A.step % 4 === 0))) switchMood(pend);
      const mood = A.mood, battle = mood === 'battle', tension = mood === 'tension', bright = mood === 'bright';
      const stepDur = 60 / (BPM[mood] || 72) / 4;
      // leichte menschliche Ungenauigkeit im Timing
      const t = A.nextTime, s = A.step % 16, hum = () => t + Math.random() * 0.012;
      const prog = PROG[mood] || PROG.calm;
      if (tension) { scheduleTension(t, s, prog, stepDur); A.nextTime += stepDur; A.step++; if (A.step % 16 === 0) A.bar++; continue; }
      const [root, ints] = prog[A.bar % prog.length];
      const barDur = stepDur * 16;
      // Flächenklang (Pad): zu Taktbeginn, lang und breit
      if (s === 0) {
        for (let i = 1; i < ints.length; i++) {
          voice('sawtooth', midi(root + 12 + ints[i]), t, barDur * 0.98, battle ? 0.05 : 0.06,
            { attack: battle ? 0.3 : 1.6, release: 2.2, cutoff: battle ? 1400 : 950, breathe: battle ? 0.2 : 0.35, detune: [-11, -4, 3, 10], send: A.reverb, pan: (i % 2 ? -0.4 : 0.4) * (0.6 + i * 0.1) });
        }
        // Streicherartige Oberstimme
        voice('triangle', midi(root + 24 + ints[ints.length - 1]), t, barDur, 0.025, { attack: 2, release: 3, cutoff: 3000, vibrato: 9, vibDelay: 1.2, send: A.reverb });
        // Melodiephrase für diesen Takt planen
        const melOn = !battle && A.bar % 8 >= (bright ? 2 : 4);
        A.melBar = melOn ? melodyBar(mood, root, ints, A.bar % 8 === 7) : null;
        if (!melOn) A.mel = null;
      }
      // Bass (Dreieck statt reinem Sinus, damit er auch aus kleinen Lautsprechern hörbar ist)
      const bassPat = battle ? [0, 3, 6, 8, 10, 12, 14] : [0, 10];
      if (bassPat.includes(s)) voice(battle ? 'sawtooth' : 'triangle', midi(root - 12 + (battle && s === 10 ? 7 : 0)), hum(), stepDur * (battle ? 1.6 : 6), (battle ? 0.16 : 0.2) * (s === 0 ? 1.1 : rnd(0.85, 1)), { attack: battle ? 0.01 : 0.04, release: 0.25, cutoff: battle ? 500 : 340, filterEnv: battle, bus: A.musicBus });
      // Arpeggio, betonte Schläge etwas lauter
      const arpOn = battle || bright ? true : (A.bar % 8 >= 2);
      if (arpOn && (battle || s % 2 === 0)) {
        const arp = [0, 2, 1, 3, 2, 4, 3, 1];
        const k = arp[(s / (battle ? 1 : 2)) % arp.length | 0] % ints.length;
        const acc = s % 4 === 0 ? 1.25 : rnd(0.75, 1);
        voice(battle ? 'square' : 'triangle', midi(root + 24 + ints[k]), hum(), stepDur * 0.9, (battle ? 0.02 : 0.032) * acc,
          { attack: 0.005, release: 0.25, cutoff: battle ? 2200 : 3000, send: A.delay, pan: Math.sin(A.step * 0.7) * 0.5 });
      }
      // Melodie aus dem Leitmotiv
      if (A.melBar) for (const e of A.melBar) if (e.st === s) melodyNote(hum(), e.n, e.len, stepDur, mood);
      if (battle && A.bar % 2 === 1 && [0, 4, 8].includes(s)) {
        const deg = [0, 3, 7][s / 4];
        voice('sawtooth', midi(root + 24 + deg), hum(), stepDur * 3.5, 0.03, { attack: 0.02, release: 0.4, cutoff: 2400, filterEnv: true, detune: [-6, 6], send: A.reverb });
      }
      // Schlagwerk
      if (battle) {
        if (s % 4 === 0) kick(t, s === 0 ? 0.55 : 0.45);
        if (s === 4 || s === 12) noiseHit(t, 0.18, 0.18, 1200, 'bandpass', A.musicBus, { send: A.reverb });
        if (s % 2 === 1) noiseHit(hum(), 0.04, rnd(0.03, 0.06), 7000);
        if (s === 14 && A.bar % 2) { kick(t, 0.35); kick(t + stepDur, 0.35); }
      } else {
        if (s === 0 && A.bar % 2 === 0) { kick(t, 0.16, null, 80, 36, 0.8); noiseHit(t, 2.5, 0.03, 400, 'lowpass', A.reverb); }
        if (s % 4 === 2 && A.bar % 8 >= 4) noiseHit(hum(), 0.05, rnd(0.012, 0.022), 8000);
      }
      A.nextTime += stepDur;
      A.step++;
      if (A.step % 16 === 0) A.bar++;
    }
  }

  // Bedrohung: pulsierender Bass, Pauken, Tremolo-Streicher, unheilvolles Zwei-Ton-Motiv
  function scheduleTension(t, s, prog, stepDur) {
    const [root, ints] = prog[A.bar % prog.length];
    const barDur = stepDur * 16;
    if (s === 0) {
      for (let i = 1; i < ints.length; i++) voice('sawtooth', midi(root + 12 + ints[i]), t, barDur * 0.98, 0.045, { attack: 0.8, release: 1.5, cutoff: 700, breathe: 0.3, detune: [-12, -3, 4, 11], send: A.reverb, pan: i % 2 ? -0.4 : 0.4 });
      kick(t, 0.32, null, 90, 34, 0.9); noiseHit(t, 1.6, 0.05, 220, 'lowpass', A.reverb);
    }
    if (s === 8) kick(t, 0.22, null, 90, 34, 0.7);
    if (s % 2 === 0) voice('sawtooth', midi(root - 12), t + Math.random() * 0.008, stepDur * 1.6, 0.11 * (s % 4 === 0 ? 1.1 : 0.85), { attack: 0.005, release: 0.12, cutoff: 380, filterEnv: true });
    if (A.bar % 2 === 1 && s >= 8) voice('triangle', midi(root + 24 + ints[2]), t, stepDur * 0.9, 0.012, { attack: 0.01, release: 0.1, cutoff: 3000, send: A.reverb, pan: 0.3 });
    if (A.bar % 4 === 2 && (s === 0 || s === 6)) voice('sine', midi(root + 24 + (s === 0 ? 3 : 2)), t, stepDur * (s === 0 ? 6 : 9), 0.05, { attack: 0.1, release: 1.4, vibrato: 14, vibDelay: 0.4, send: A.reverb });
    if (s === 14 && A.bar % 4 === 3) { kick(t, 0.25, null, 90, 34, 0.7); kick(t + stepDur, 0.3, null, 90, 34, 0.9); }
  }

  // ---------- Erkennungsmelodien (Leitmotiv), sparsam ----------
  // Musik unter Jingles leiser machen; während einer Sendung (A.hold) ganz aus und erst danach wieder einblenden
  // Blendet Musik samt Hall und Echo; ramp(g, t) bekommt jeden Blendregler einzeln
  function fades(fn) { if (A.musicFade) [A.musicFade.gain, A.musicSendFade.gain].forEach(g => { const t = A.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); fn(g, t); }); }
  function duck(t0, dur, depth) {
    const low = depth || 0;
    fades((g, t) => {
      g.linearRampToValueAtTime(low, Math.max(t + 0.25, t0)); g.setValueAtTime(low, t0 + dur);
      if (!A.hold) g.linearRampToValueAtTime(1, t0 + dur + 1.5);
    });
  }
  // Hintergrundmusik für offene Fenster absenken: lvl 1 = normal, 0 = aus
  function dimMusic(lvl) {
    if (A.dim === lvl) return;
    A.dim = lvl;
    if (!A.ctx || !A.musicDim) return;
    const t = A.ctx.currentTime;
    for (const g of [A.musicDim.gain, A.musicSendDim.gain]) { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(lvl, t + (lvl < 1 ? 0.5 : 1.8)); }
  }
  function musicHold(on) {
    A.hold = on;
    if (!A.ctx || !A.musicFade) return;
    fades((g, t) => {
      if (on) g.linearRampToValueAtTime(0, t + 0.4);
      else { const from = Math.max(t, A.jingleEnd || 0); g.setValueAtTime(g.value, from); g.linearRampToValueAtTime(1, from + 2); }
    });
  }
  // Jingles stehen in C-Dur (Dur-Jingles) bzw. a-Moll (Moll-Jingles) – den Tonarten der Hintergrundmusik
  function jingle(name, force) {
    if (!A.ctx || A.vol.sfx <= 0) return false;
    const now = A.ctx.currentTime;
    const big = ['rank', 'victory', 'defeat'].includes(name);
    if (!force && !big && A.lastJingle && now - A.lastJingle < 25) return false;
    // nie zwei Jingles übereinander: warten, bis das vorige verklungen ist
    let t = now + 0.05;
    // Der Anflug schneidet das Titelthema ab: das Thema blendet schnell aus, der Anflug beginnt sofort
    if (name === 'ascend' && A.titleBus) {
      const g = A.titleBus.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.5);
      A.titleBus = null; A.jingleEnd = 0;
    }
    if (A.jingleEnd > t) { if (A.jingleEnd - now > 6 && !big) return true; t = A.jingleEnd + 0.1; }
    A.lastJingle = now;
    const bus = levelBus(JINGLE_LVL[name]), rv = A.reverb;
    const horn = (n, d, len, g) => voice('sawtooth', midi(n), t + d, len, g || 0.06, { attack: 0.05, release: 0.6, cutoff: 1900, filterEnv: true, detune: [-7, 0, 7], vibrato: 6, vibDelay: 0.35, bus, send: rv });
    const bel = (n, d, len, g) => bell(midi(n), t + d, len + 1, g || 0.09, bus, rv);
    const pad = (root, ints, d, len) => ints.forEach((i, k) => voice('sawtooth', midi(root + i), t + d, len, 0.022, { attack: 0.35, release: 1.6, cutoff: 1200, detune: [-8, 8], pan: k % 2 ? -0.35 : 0.35, bus, send: rv }));
    const timp = (d, g) => { kick(t + d, g, bus, 95, 48, 0.9); noiseHit(t + d, 0.25, g * 0.15, 300, 'lowpass', bus); };
    let dur = 2;
    switch (name) {
      case 'research': [0, 4, 7, 12].forEach((k, i) => bel(72 + k, i * 0.11, 0.3)); bel(84, 0.5, 0.9, 0.05); dur = 1.6; break;
      case 'discovery': pad(48, [0, 7, 14, 19], 0, 2.6); [0, 7, 12, 14, 19, 24].forEach((k, i) => bel(72 + k, i * 0.12, i === 5 ? 1.2 : 0.25, 0.07)); horn(60, 0.75, 1.1, 0.04); dur = 2.6; break;
      case 'milestone': [0, 7, 12].forEach((k, i) => bel(72 + k, i * 0.14, i === 2 ? 0.8 : 0.2)); dur = 1.3; break;
      case 'colony': pad(48, [0, 7, 16, 19], 0, 2); LEIT.slice(0, 4).map(k => k === 10 ? 11 : k).forEach((k, i) => horn(60 + k, i * 0.22, i === 3 ? 1 : 0.2)); dur = 2.2; break;
      case 'rank': pad(48, [0, 7, 12, 16, 19], 0, 2.6); LEIT.map(k => k === 10 ? 11 : k).forEach((k, i) => horn(60 + k, i * 0.18, i === LEIT.length - 1 ? 1.2 : 0.16, 0.07));
        timp(0, 0.5); timp(0.72, 0.4); timp(1.08, 0.6); dur = 2.8; break;
      case 'launch': timp(0, 0.5); pad(48, [0, 7, 12, 16], 0.1, 2.4); [0, 5, 7, 12].forEach((k, i) => horn(55 + k, 0.15 + i * 0.2, i === 3 ? 1.1 : 0.18, 0.06)); bel(79, 0.95, 0.9, 0.06); timp(0.95, 0.55); dur = 2.5; break;
      case 'threat': pad(33, [0, 7, 12, 15], 0, 2.2); [12, 7, 6, 0].forEach((k, i) => horn(45 + k, i * 0.32, i === 3 ? 1 : 0.28, 0.07)); timp(0, 0.6); timp(0.96, 0.6); dur = 2.4; break;
      case 'victory': pad(48, [0, 7, 12, 16, 19, 24], 0, 4); LEIT.map(k => k === 10 ? 11 : k).forEach((k, i) => { horn(60 + k, i * 0.25, i === 6 ? 2 : 0.22, 0.08); bel(72 + k, i * 0.25, 0.2, 0.04); }); timp(0, 0.5); timp(1.5, 0.6); dur = 4; break;
      case 'defeat': pad(33, [0, 7, 12, 15], 0, 4); LEIT.slice().reverse().forEach((k, i) => horn(45 + k, i * 0.35, i === 6 ? 2 : 0.3, 0.06)); timp(2.1, 0.5); dur = 4; break;
      // Nachrichtensendung: heller Glocken-Auftakt mit Pauke; Eilmeldung: drängende Hörner im Stakkato
      // Nachrichten: Paukenwirbel, aufsteigende Fanfare, Akkord, dann vier kurze Zeitzeichen
      case 'news': {
        for (let k = 0; k < 8; k++) kick(t + k * 0.06, 0.12 + k * 0.03, bus, 110, 60, 0.4);
        pad(48, [0, 7, 12, 16], 0.5, 1.6);
        [0, 4, 7, 12].forEach((k, i) => horn(60 + k, 0.5 + i * 0.12, i === 3 ? 0.9 : 0.1, 0.06));
        timp(0.5, 0.55); timp(0.86, 0.6);
        for (let k = 0; k < 4; k++) voice('sine', k === 3 ? 1760 : 880, t + 1.7 + k * 0.28, k === 3 ? 0.35 : 0.09, 0.05, { attack: 0.003, release: 0.04, bus });
        dur = 2.9; break;
      }
      // Eilmeldung wie im echten Fernsehen: Rauschaufzug, harter Einschlag, treibender Puls mit Bläserstößen,
      // Fernschreiber-Piepen, Steigerung und ein lang ausklingender Schlussakkord in Moll (etwa 7 Sekunden)
      case 'breaking': {
        const st = 60 / 128 / 4, t0 = 0.85;
        noiseHit(t, 0.85, 0.12, 300, 'bandpass', bus, { sweep: 6000, attack: 0.8, q: 1.5 });
        voice('sawtooth', midi(33), t + 0.1, 0.75, 0.04, { attack: 0.7, release: 0.05, cutoff: 900, bus });
        const hit = (d, g) => { timp(d, g); noiseHit(t + d, 1.4, g * 0.22, 5000, 'highpass', bus, { send: rv }); };
        hit(t0, 0.7); pad(33, [0, 7, 12, 15, 19], t0, 1.2);
        horn(45, t0, 0.5, 0.08); horn(52, t0, 0.5, 0.06); horn(57, t0, 0.5, 0.06);
        // treibender Puls: Sechzehntel-Bass, Kick auf den Schlägen, Snare auf 2 und 4
        for (let k = 0; k < 32; k++) {
          const d = t0 + 0.47 + k * st;
          voice('sawtooth', midi(k % 8 === 6 ? 36 : 33), t + d, st * 0.6, 0.05, { attack: 0.004, release: 0.05, cutoff: 700, filterEnv: true, bus });
          if (k % 4 === 0) kick(t + d, 0.32, bus, 100, 42, 0.35);
          if (k % 8 === 4) noiseHit(t + d, 0.16, 0.12, 1800, 'bandpass', bus, { send: rv });
          if (k % 2 === 1) noiseHit(t + d, 0.03, 0.04, 8000, 'highpass', bus);
        }
        // Bläserstöße (Motiv A E F E, dann Aufstieg C D E)
        [[0, 57, 0.12], [3, 64, 0.12], [6, 65, 0.2], [10, 64, 0.35], [16, 57, 0.12], [19, 64, 0.12], [22, 65, 0.2], [24, 67, 0.2], [26, 69, 0.2], [28, 71, 0.4]].forEach(([k, n, len]) => { horn(n, t0 + 0.47 + k * st, len, 0.07); horn(n - 12, t0 + 0.47 + k * st, len, 0.04); });
        // Fernschreiber-Signal
        for (let k = 0; k < 6; k++) voice('square', k % 3 === 2 ? 1568 : 1319, t + t0 + 0.6 + k * 0.13 + (k > 2 ? 0.2 : 0), 0.05, 0.018, { attack: 0.002, release: 0.02, cutoff: 4000, bus });
        // Steigerung und Schlussakkord
        const end = t0 + 0.47 + 32 * st;
        for (let k = 0; k < 6; k++) kick(t + end - 0.36 + k * 0.06, 0.15 + k * 0.05, bus, 120, 60, 0.3);
        hit(end, 0.8); pad(33, [0, 7, 12, 15, 19, 24], end, 2.2);
        horn(45, end, 1.8, 0.08); horn(52, end, 1.8, 0.06); horn(57, end, 1.8, 0.07); horn(60, end, 1.8, 0.05); horn(64, end, 1.8, 0.05);
        bel(81, end, 1.6, 0.05);
        dur = end + 2.2; break;
      }
      // Fenster ins All: tiefes Anschwellen, Paukenwirbel, die Kuppel öffnet sich (Einschlag), dann das Leitmotiv
      // in vollen Hörnern über einem weiten Akkord, und Glocken für jeden Stern, der einen Namen bekommt (etwa 9 Sekunden)
      case 'window': {
        noiseHit(t, 3.0, 0.08, 120, 'bandpass', bus, { sweep: 2400, attack: 2.8, q: 0.8, send: rv });
        voice('sawtooth', midi(24), t, 3.2, 0.05, { attack: 2.6, release: 0.3, cutoff: 500, detune: [-6, 6], bus, send: rv });
        pad(36, [0, 7, 12], 0.4, 2.8);
        for (let k = 0; k < 18; k++) kick(t + 1.6 + k * 0.08, 0.08 + k * 0.025, bus, 100, 55, 0.35);
        const hit = 3.1;
        timp(hit, 0.85); noiseHit(t + hit, 2.2, 0.2, 4500, 'highpass', bus, { send: rv });
        pad(48, [0, 7, 12, 16, 19, 24], hit, 5.5); pad(36, [0, 7, 12], hit, 5.5);
        LEIT.map(k => k === 10 ? 11 : k).forEach((k, i) => { horn(60 + k, hit + 0.35 + i * 0.32, i === LEIT.length - 1 ? 2.6 : 0.3, 0.075); horn(48 + k, hit + 0.35 + i * 0.32, i === LEIT.length - 1 ? 2.6 : 0.3, 0.045); });
        timp(hit + 0.35 + 6 * 0.32, 0.6);
        [0, 4, 7, 12, 16, 19, 24, 28].forEach((k, i) => bel(72 + k, hit + 0.6 + i * 0.42, 0.6, 0.05));
        dur = hit + 6; break;
      }
      // Titelthema: tiefes Anschwellen, Paukenschlag, das Leitmotiv in Hörnern über weitem Akkord,
      // dazu Glocken wie die zündenden Glyphen der Krone (etwa 8 Sekunden)
      case 'title': {
        A.titleBus = bus;
        noiseHit(t, 2.0, 0.06, 140, 'bandpass', bus, { sweep: 1800, attack: 1.9, q: 0.8, send: rv });
        voice('sawtooth', midi(33), t, 2.2, 0.045, { attack: 1.8, release: 0.3, cutoff: 500, detune: [-6, 6], bus, send: rv });
        pad(45, [0, 7, 12], 0.2, 2.0);
        const hit = 2.0;
        timp(hit, 0.8); noiseHit(t + hit, 1.8, 0.16, 4500, 'highpass', bus, { send: rv });
        pad(45, [0, 7, 12, 15, 19], hit, 2.6); pad(41, [0, 7, 12, 16, 19], hit + 2.6, 3.2);
        LEIT.forEach((k, i) => { horn(57 + k, hit + 0.3 + i * 0.36, i === LEIT.length - 1 ? 2.4 : 0.32, 0.07); horn(45 + k, hit + 0.3 + i * 0.36, i === LEIT.length - 1 ? 2.4 : 0.32, 0.04); });
        timp(hit + 0.3 + 6 * 0.36, 0.55);
        [0, 7, 12, 15, 19, 24].forEach((k, i) => bel(69 + k, 0.5 + i * 0.22, 0.4, 0.035));
        dur = hit + 5.8; break;
      }
      // Anflug: Rauschen schwillt an wie Wind am Rumpf, Ton steigt, am Ende ein heller Schlag mit Akkord
      case 'ascend': {
        noiseHit(t, 1.7, 0.14, 200, 'bandpass', bus, { sweep: 7000, attack: 1.6, q: 1.2, send: rv });
        voice('sawtooth', midi(36), t, 1.7, 0.04, { attack: 1.5, release: 0.1, cutoff: 900, detune: [-10, 10], bus });
        voice('sine', midi(48), t + 0.2, 1.5, 0.05, { attack: 1.3, release: 0.1, bus });
        const hit = 1.75;
        timp(hit, 0.7); noiseHit(t + hit, 1.5, 0.18, 5000, 'highpass', bus, { send: rv });
        pad(48, [0, 7, 12, 16, 19], hit, 2.2);
        [0, 7, 12].forEach((k, i) => horn(60 + k, hit + i * 0.05, 1.4, 0.05));
        bel(84, hit + 0.1, 1.2, 0.05);
        dur = hit + 2.4; break;
      }
      default: return false;
    }
    A.jingleEnd = t + dur;
    // während jedes Jingles schweigt die Hintergrundmusik ganz und kommt danach sanft zurück
    duck(t, dur, 0);
    return true;
  }

  // ---------- Nachrichtensendung: eigene leise Studiomusik und Sprecherstimme ----------
  // Während der Sendung schweigt die Hintergrundmusik (musicHold). Nach dem Jingle läuft darunter ein eigenes
  // Nachrichtenbett: gedämpfter Puls, Ticken wie eine Studiouhr, weiche Akkorde und ab und zu Fernschreiber-Zirpen.
  function newsBed(on, breaking) {
    if (!A.ctx) return;
    if (!on) {
      if (A.news) { const n = A.news; clearInterval(n.timer); const t = A.ctx.currentTime; n.out.gain.cancelScheduledValues(t); n.out.gain.setValueAtTime(n.out.gain.value, t); n.out.gain.linearRampToValueAtTime(0, t + 0.8); setTimeout(() => n.out.disconnect(), 1200); A.news = null; }
      return;
    }
    if (A.news || A.vol.music <= 0) return;
    const ctx = A.ctx, out = ctx.createGain(), bpm = breaking ? 112 : 96, st = 60 / bpm / 4;
    out.connect(A.master);
    const start = Math.max(ctx.currentTime + 0.1, (A.jingleEnd || 0) - 0.4);
    out.gain.setValueAtTime(0, ctx.currentTime); out.gain.setValueAtTime(0, start); out.gain.linearRampToValueAtTime(A.vol.music * 0.84, start + 2.5);
    const n = A.news = { out, next: start, step: 0, timer: null };
    const prog = breaking ? [[45, [0, 3, 7]], [41, [0, 4, 7]], [43, [0, 4, 7]], [40, [0, 3, 7]]] : [[48, [0, 4, 7, 11]], [45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [43, [0, 4, 7, 9]]];
    const tick = () => {
      if (A.news !== n) return;
      while (n.next < ctx.currentTime + 0.25) {
        const t = n.next, k = n.step % 16, bar = Math.floor(n.step / 16), [root, ints] = prog[bar % 4];
        if (k === 0) ints.forEach((i, j) => voice('sawtooth', midi(root + 12 + i), t, st * 15.5, 0.016, { attack: 0.5, release: 0.8, cutoff: 900, breathe: 0.25, detune: [-6, 6], pan: j % 2 ? -0.35 : 0.35, bus: out, send: A.reverb }));
        if (k % 4 === 0) kick(t, 0.09, out, 80, 40, 0.3);
        if (k % 2 === 0) voice('triangle', midi(root - (k % 8 === 6 ? 5 : 0)), t, st * 1.4, 0.05, { attack: 0.005, release: 0.08, cutoff: 420, filterEnv: true, bus: out });
        noiseHit(t, 0.02, k % 4 === 2 ? 0.035 : 0.018, 7000, 'highpass', out);
        if (k === 8 && bar % 2 === 1) voice('sine', midi(root + 24 + ints[2]), t, st * 3, 0.02, { attack: 0.01, release: 0.4, bus: out, send: A.reverb });
        if (k === 12 && bar % 4 === 2) for (let q = 0; q < 5; q++) voice('square', q % 2 ? 1568 : 1319, t + q * 0.07, 0.03, 0.006, { attack: 0.002, release: 0.02, cutoff: 4000, bus: out });
        n.next += st; n.step++;
      }
    };
    tick(); n.timer = setInterval(tick, 60);
  }
  // Sprecher: leises Kunst-Gebrabbel aus Silben mit wechselnden Vokalfarben, wie eine fremde Sprache durch den Lautsprecher
  const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720], [440, 1020]];
  function babble(dur, opts) {
    babbleStop();
    if (!A.ctx || A.vol.sfx <= 0 || dur <= 0) return;
    opts = opts || {};
    const ctx = A.ctx, out = ctx.createGain(), t0 = ctx.currentTime + 0.03;
    const base = opts.pitch || 150;
    out.gain.value = 1.5; out.connect(A.sfxBus);
    // Lautsprecherklang: Bandbreite wie ein Studiomikrofon über Funk
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    hp.connect(lp); lp.connect(out);
    let t = t0; const end = t0 + Math.min(dur, 9);
    while (t < end - 0.08) {
      const syl = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < syl && t < end - 0.08; k++) {
        const len = rnd(0.07, 0.15), v = VOWELS[Math.floor(Math.random() * VOWELS.length)];
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        const f0 = base * rnd(0.92, 1.12) * (k === syl - 1 ? 0.9 : 1);
        o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * rnd(0.85, 1.1), t + len);
        // leichtes Gurgeln: die Stimme klingt nicht ganz menschlich
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = rnd(24, 34); lg.gain.value = f0 * 0.04; lfo.connect(lg); lg.connect(o.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t + 0.015); g.gain.setValueAtTime(0.4, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        v.forEach((fr, j) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr * rnd(0.95, 1.05); b.Q.value = 5; const bg = ctx.createGain(); bg.gain.value = j ? 0.6 : 1; o.connect(b); b.connect(bg); bg.connect(g); });
        // Konsonant: kurzes Zischen am Silbenanfang
        if (Math.random() < 0.45) noiseHit(t, 0.03, 0.02, rnd(2500, 5000), 'bandpass', hp, { q: 2 });
        g.connect(hp);
        o.start(t); o.stop(t + len + 0.02); lfo.start(t); lfo.stop(t + len + 0.02);
        t += len + rnd(0.0, 0.03);
      }
      t += rnd(0.07, 0.18); // Wortpause
    }
    A.babbleOut = out;
  }
  function babbleStop() {
    const out = A.babbleOut; if (!out || !A.ctx) return;
    A.babbleOut = null;
    const t = A.ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + 0.08);
    setTimeout(() => out.disconnect(), 200);
  }

  function start() {
    init();
    if (!A.ctx) return;
    if (A.ctx.state === 'suspended') A.ctx.resume();
    if (A.playing) return;
    A.playing = true;
    A.nextTime = A.ctx.currentTime + 0.1;
    A.timer = setInterval(schedule, 60);
  }
  function stop() { A.playing = false; clearInterval(A.timer); }
  function setMood(m) { A.pendingMood = m; }

  // ---------- Effekte ----------
  // opts.pan: Position links/rechts (-1..1), opts.size: Schiffsgröße für Explosionen
  function sfx(name, opts) {
    if (!A.ctx || A.vol.sfx <= 0) return;
    opts = opts || {};
    const ctx = A.ctx, t = ctx.currentTime, bus = levelBus(SFX_LVL[name]), rv = A.reverb;
    const pan = opts.pan;
    // Auffällige Effekte: Hintergrundmusik kurz leiser, danach wieder einblenden (nicht während eines Jingles oder einer Sendung)
    const DUCK = { fanfare: 1.8, research: 1.5, pursuit: 1.6, knell: 4.2 };
    if (DUCK[name] && !A.hold && !(A.jingleEnd > t + DUCK[name])) duck(t, DUCK[name], 0.1);
    switch (name) {
      // Bedienung: gedämpftes Tippen statt Piepton
      case 'click': noiseHit(t, 0.018, 0.12, 3200, 'bandpass', bus, { q: 1.2 }); voice('sine', 523, t, 0.012, 0.07, { release: 0.04, bus }); break;
      case 'select': voice('triangle', 587, t, 0.03, 0.08, { release: 0.12, cutoff: 2200, bus }); voice('triangle', 880, t + 0.05, 0.03, 0.06, { release: 0.16, cutoff: 2600, bus, send: rv }); noiseHit(t, 0.015, 0.06, 3500, 'bandpass', bus); break;
      case 'build': [523, 659, 784].forEach((f, i) => { voice('sine', f, t + i * 0.06, 0.02, 0.1, { release: 0.35, bus, send: rv }); voice('sine', f * 4, t + i * 0.06, 0.01, 0.02, { release: 0.08, bus }); }); break;
      case 'error': voice('triangle', 247, t, 0.07, 0.11, { release: 0.08, cutoff: 1000, bus }); voice('triangle', 196, t + 0.1, 0.1, 0.11, { release: 0.12, cutoff: 900, bus }); break;
      // Totenglocke: schwer, tief, mit kleiner Terz im Klang (traurig), langer Nachhall
      case 'npApproach':
        voice('sine',61,t,5.1,.07,{glide:2,attack:.9,release:.38,bus});
        noiseHit(t+.5,4.7,.095,460,'lowpass',bus);
        break;
      case 'npTouch':
        noiseHit(t,.14,.12,910,'lowpass',bus);
        kick(t,.34,bus,73,30,.38);
        break;
      case 'npRush':
        noiseHit(t,.82,.08,1320,'lowpass',bus);
        noiseHit(t+1.52,1.08,.12,880,'lowpass',bus);
        break;
      case 'knell': {
        const f0 = 98;
        [[0.5, 0.55, 7], [1, 1, 6], [1.19, 0.5, 4.5], [1.5, 0.3, 3.5], [2, 0.42, 3], [2.52, 0.18, 2.2], [3, 0.12, 1.6], [4.2, 0.06, 1.1]].forEach(([m, g, l]) =>
          voice('sine', f0 * m, t, 0.01, 0.17 * g, { attack: 0.004, release: l, bus, send: rv }));
        noiseHit(t, 0.09, 0.12, 900, 'lowpass', bus); kick(t, 0.5, bus, 70, 40, 0.6);
        break;
      }
      case 'endturn': voice('sine', 392, t, 0.2, 0.13, { release: 0.6, bus, send: rv }); voice('sine', 523, t + 0.12, 0.3, 0.11, { release: 0.8, bus, send: rv }); noiseHit(t, 0.6, 0.02, 1800, 'bandpass', bus, { attack: 0.25, sweep: 600, send: rv }); break;
      case 'research': bell(midi(72), t, 0.8, 0.09, bus, rv); bell(midi(76), t + 0.09, 0.8, 0.08, bus, rv); bell(midi(79), t + 0.18, 0.9, 0.08, bus, rv); bell(midi(84), t + 0.27, 1.4, 0.07, bus, rv); break;
      case 'fanfare': [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.6], [1047, 0.75]].forEach(([f, d]) => {
          voice('sawtooth', f, t + d, d >= 0.75 ? 0.9 : 0.14, 0.07, { release: 0.5, cutoff: 2800, filterEnv: true, detune: [-8, 8], bus, send: rv });
          voice('sine', f / 2, t + d, d >= 0.75 ? 0.9 : 0.14, 0.1, { release: 0.5, bus });
        }); kick(t, 0.4, bus, 95, 48, 0.9); kick(t + 0.75, 0.5, bus, 95, 48, 0.9); break;
      // Kampf: jeder Schuss klingt etwas anders und kommt aus der Richtung des Schützen
      case 'laser': {
        const out = outAt(pan, bus), f0 = rnd(1300, 2100), len = rnd(0.12, 0.2);
        const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * rnd(0.12, 0.18), t + len);
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(900, t + len);
        g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.02);
        o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.05);
        voice('sine', f0 * 0.5, t, 0.01, 0.03, { release: 0.06, glide: 1.6, bus: out });
        noiseHit(t, 0.05, 0.04, 4000, 'bandpass', out, { q: 2 });
        break;
      }
      case 'torpedo': {
        const out = outAt(pan, bus);
        kick(t, 0.32, out, 120, 45, 0.35);
        noiseHit(t, 0.45, 0.09, 400, 'bandpass', out, { attack: 0.04, sweep: 1800, q: 1.5, send: rv });
        break;
      }
      case 'hit': {
        if (t - A.lastHit < 0.05) return; A.lastHit = t;
        const out = outAt(pan, bus);
        noiseHit(t, 0.12, 0.14, rnd(1200, 2000), 'bandpass', out, { q: 1.4 });
        kick(t, 0.22, out, 140, 60, 0.18);
        voice('sine', rnd(310, 420), t, 0.005, 0.035, { release: 0.25, bus: out });
        voice('sine', rnd(700, 900), t, 0.005, 0.02, { release: 0.15, bus: out });
        break;
      }
      case 'explosion': {
        const sz = Math.max(1, Math.min(10, opts.size || 3)), k = sz / 10, out = outAt(pan, bus);
        const len = 0.6 + sz * 0.22;
        noiseHit(t, 0.08, 0.25, 2500, 'bandpass', out);                        // Knall
        kick(t, 0.45 + k * 0.35, out, 90 - k * 40, 28, 0.5 + k * 0.9);         // Druckwelle
        noiseHit(t, len, 0.3 + k * 0.15, 900 - k * 500, 'lowpass', out, { sweep: 120 }); // Grollen
        noiseHit(t, len * 1.6, 0.08 + k * 0.1, 260, 'lowpass', rv);            // Nachhall
        // Trümmer: bei großen Schiffen mehrere Nachexplosionen
        const n = Math.floor(sz / 3);
        for (let i = 0; i < n; i++) { const d = rnd(0.12, len * 0.8); noiseHit(t + d, 0.2, rnd(0.06, 0.12), rnd(600, 1400), 'bandpass', out); kick(t + d, 0.15, out, 70, 35, 0.3); }
        break;
      }
      case 'shieldhit': {
        const out = outAt(pan, bus), f0 = rnd(850, 1050);
        voice('sine', f0, t, 0.02, 0.035, { release: 0.3, vibrato: 60, glide: 1.4, bus: out, send: rv });
        voice('sine', f0 * 1.51, t, 0.02, 0.02, { release: 0.2, vibrato: 60, glide: 1.4, bus: out });
        noiseHit(t, 0.25, 0.04, 3000, 'bandpass', out, { q: 4, sweep: 6000 });
        break;
      }
      case 'colonize': [392, 523, 659, 784].forEach((f, i) => voice('triangle', f, t + i * 0.1, 0.3, 0.1, { release: 1, bus, send: rv })); break;
      // neuer Tipp der Admiralin: leiser, freundlicher Zweiklang
      case 'tip': voice('sine', 880, t, 0.08, 0.05, { attack: 0.01, release: 0.25, bus, send: rv }); voice('sine', 1319, t + 0.12, 0.12, 0.045, { attack: 0.01, release: 0.4, bus, send: rv }); break;
      // eingehende wichtige Nachricht: zwei helle Signaltöne und ein weicher Glockenton
      case 'incoming': [0, 0.16].forEach((d, i) => voice('sine', i ? 1568 : 1175, t + d, 0.1, 0.05, { attack: 0.004, release: 0.08, bus, send: rv })); bell(2093, t + 0.36, 0.9, 0.04, bus, rv); break;
      // Verfolgung: Triebwerke heulen auf (Rauschen steigt), zwei kurze Blechstöße
      case 'pursuit':
        noiseHit(t, 1.1, 0.16, 300, 'bandpass', bus, { q: 2.5, sweep: 3200, attack: 0.5, rate: 1 });
        voice('sawtooth', 110, t, 0.9, 0.04, { attack: 0.3, release: 0.3, cutoff: 900, bus });
        voice('sawtooth', 165, t + 0.25, 0.7, 0.03, { attack: 0.3, release: 0.3, cutoff: 1200, bus });
        [[0.75, 392], [0.95, 523]].forEach(([d, f]) => { voice('sawtooth', f, t + d, 0.12, 0.06, { cutoff: 2000, release: 0.2, bus, send: rv }); voice('square', f / 2, t + d, 0.12, 0.03, { cutoff: 1400, release: 0.2, bus }); });
        break;
      case 'alarm': [0, 0.3].forEach(d => { voice('sawtooth', 660, t + d, 0.12, 0.045, { cutoff: 1500, glide: 0.94, bus, send: rv }); voice('sawtooth', 494, t + d + 0.14, 0.12, 0.045, { cutoff: 1500, glide: 0.94, bus, send: rv }); }); break;
    }
  }

  ST.Audio = { start, stop, setMood, sfx, jingle, setVolume, musicHold, dimMusic, newsBed, babble, babbleStop, A, init };
})();
