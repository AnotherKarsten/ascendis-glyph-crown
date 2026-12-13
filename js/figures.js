// Ascendis: Glyph Crown – feste Figuren als fein gezeichnete Vektorbilder (eigene Entwürfe).
// Jede Hauptfigur hat ihr eigenes Gesicht passend zum Charakter; Kapitäne entstehen aus Bausteinen im selben Stil.
// Zeichenfläche 200 × 230. Blinzeln, Sprechen und Atmen legt portraits.js auf das fertige Bild.
(function () {
  const ST = window.ST || (window.ST = {});
  const f1 = v => Math.round(v * 10) / 10;

  // ---------- Bausteine ----------
  function defs(P) {
    const [s0, s1, s2] = P.skin, [h0, h1, h2] = P.hair;
    return `<defs>
<linearGradient id="sk" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="${s0}"/><stop offset="0.55" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient>
<linearGradient id="nk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s2}"/><stop offset="0.7" stop-color="${s1}"/></linearGradient>
<linearGradient id="hr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${h0}"/><stop offset="0.5" stop-color="${h1}"/><stop offset="1" stop-color="${h2}"/></linearGradient>
<linearGradient id="hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="bl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#e88a86" stop-opacity="${P.blush || 0}"/><stop offset="1" stop-color="#e88a86" stop-opacity="0"/></radialGradient>
<radialGradient id="ir" cx="42%" cy="38%" r="62%"><stop offset="0" stop-color="${P.iris[0]}"/><stop offset="0.7" stop-color="${P.iris[1]}"/><stop offset="1" stop-color="${P.iris[2]}"/></radialGradient>
<linearGradient id="lp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.lip || '#a8645c'}"/><stop offset="1" stop-color="${P.lip2 || P.lip || '#8a4a44'}"/></linearGradient>
<linearGradient id="ct" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.coat[0]}"/><stop offset="1" stop-color="${P.coat[1]}"/></linearGradient>
<radialGradient id="rm" cx="88%" cy="28%" r="60%"><stop offset="0" stop-color="${P.col}" stop-opacity="0.28"/><stop offset="1" stop-color="${P.col}" stop-opacity="0"/></radialGradient>
${eyeClips(P)}</defs>`;
  }
  // Augenform (mandelförmig); lid senkt das Oberlid (müde, kühl), tilt hebt den äußeren Winkel
  function eyeGeo(P, s) {
    const ey = 94 + (P.eyeY || 0), xo = 100 + s * (P.eyeOut || 24), xi = 100 + s * (P.eyeIn || 6);
    const up = (P.open || 5.4) * 1.3 * (1 - (P.lid || 0) * 0.45), lo = (P.lo || 3.4), yo = ey + 0.6 - (P.tilt || 0);
    const a = (k) => xo + (xi - xo) * k;
    return { ey, xo, xi, yo, up, lo, a, cx: (xo + xi) / 2 + s * (P.gaze || 0) * 0 + (P.gazeX || 0) };
  }
  const eyePath = g => `M${g.xo},${g.yo} C${f1(g.a(0.25))},${f1(g.ey - g.up)} ${f1(g.a(0.75))},${f1(g.ey - g.up)} ${g.xi},${g.ey} C${f1(g.a(0.7))},${f1(g.ey + g.lo)} ${f1(g.a(0.3))},${f1(g.ey + g.lo)} ${g.xo},${g.yo}Z`;
  function eyeClips(P) {
    return [-1, 1].map(s => `<clipPath id="ec${s < 0 ? 'l' : 'r'}"><path d="${eyePath(eyeGeo(P, s))}"/></clipPath>`).join('');
  }
  function eyes(P) {
    let o = '';
    for (const s of [-1, 1]) {
      const g = eyeGeo(P, s), id = s < 0 ? 'l' : 'r', ic = g.cx, iy = g.ey - 0.4;
      const ir = P.irisR || 3.9;
      o += `<path d="${eyePath(g)}" fill="${P.white || '#f8f1ea'}"/>
<g clip-path="url(#ec${id})"><circle cx="${f1(ic)}" cy="${f1(iy)}" r="${ir}" fill="url(#ir)"/><circle cx="${f1(ic)}" cy="${f1(iy)}" r="${f1(ir * 0.44)}" fill="#0d1014"/>
<circle cx="${f1(ic - 1.2)}" cy="${f1(iy - 1.3)}" r="0.95" fill="#fff"/><path d="M${g.xo},${g.yo} C${f1(g.a(0.25))},${f1(g.ey - g.up)} ${f1(g.a(0.75))},${f1(g.ey - g.up)} ${g.xi},${g.ey} L${g.xi},${g.ey - 9} L${g.xo},${g.ey - 9}Z" fill="#000" opacity="0.18" transform="translate(0,1.6)"/></g>`;
      if (P.shadowLid) o += `<path d="M${g.xo},${g.yo} C${f1(g.a(0.25))},${f1(g.ey - g.up)} ${f1(g.a(0.75))},${f1(g.ey - g.up)} ${g.xi},${g.ey} C${f1(g.a(0.8))},${f1(g.ey - g.up - 3.6)} ${f1(g.a(0.25))},${f1(g.ey - g.up - 4.2)} ${g.xo},${g.yo}Z" fill="${P.shadowLid}" opacity="0.45"/>`;
      // Oberlid-Linie
      o += `<path d="M${g.xo - s * 1},${g.yo + 0.4} C${f1(g.a(0.25))},${f1(g.ey - g.up - 0.4)} ${f1(g.a(0.75))},${f1(g.ey - g.up - 0.4)} ${g.xi + s * 1},${g.ey - 0.2}" fill="none" stroke="${P.lash || '#2a1a14'}" stroke-width="${P.fem ? 1.8 : 1.5}" stroke-linecap="round"/>`;
      if (P.fem) o += `<path d="M${g.xo},${g.yo} l${-s * 3},${-2.2} M${f1(g.a(0.12))},${f1(g.yo - g.up * 0.55)} l${-s * 2.6},${-2.6}${P.fem > 1 ? ` M${f1(g.a(0.28))},${f1(g.ey - g.up * 0.82)} l${-s * 1.6},${-2.8}` : ''}" stroke="${P.lash || '#2a1a14'}" stroke-width="${P.fem > 1 ? 1.1 : 0.9}" stroke-linecap="round"/>`;
      // Lidfalte und Unterlid
      o += `<path d="M${f1(g.a(0.08))},${f1(g.yo - 3.4)} C${f1(g.a(0.3))},${f1(g.ey - g.up - 3.4 + (P.lid || 0) * 2)} ${f1(g.a(0.75))},${f1(g.ey - g.up - 3)} ${f1(g.a(0.95))},${f1(g.ey - 3.2)}" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" opacity="0.6"/>`;
      o += `<path d="M${f1(g.a(0.12))},${f1(g.yo + 2.6)} C${f1(g.a(0.4))},${f1(g.ey + g.lo + 1)} ${f1(g.a(0.75))},${f1(g.ey + g.lo + 0.6)} ${f1(g.a(0.95))},${f1(g.ey + 1.6)}" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.6" opacity="0.6"/>`;
      if (P.bags) for (let k = 1; k <= P.bags; k++) o += `<path d="M${f1(g.a(0.18))},${f1(g.ey + g.lo + 2.4 * k)} C${f1(g.a(0.45))},${f1(g.ey + g.lo + 2.4 * k + 1.6)} ${f1(g.a(0.75))},${f1(g.ey + g.lo + 2.4 * k + 1)} ${f1(g.a(0.92))},${f1(g.ey + g.lo + 2.4 * k - 1)}" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.7" opacity="0.65"/>`;
      if (P.crow) o += `<path d="M${g.xo - s * 2},${g.yo + 1} l${-s * 4},-1.5 M${g.xo - s * 2},${g.yo + 2.6} l${-s * 4},1.2" stroke="${P.crease || '#a8705a'}" stroke-width="0.6" opacity="0.6"/>`;
    }
    return o;
  }
  function brows(P) {
    let o = '';
    const B = P.brow || {};
    for (const s of [-1, 1]) {
      const ey = 94 + (P.eyeY || 0), xi = 100 + s * 6, xo = 100 + s * 25, xm = 100 + s * 18;
      const raise = (s < 0 ? B.l : B.r) || 0, th = B.th || (P.fem ? 2.1 : 3.1), inner = B.inner || 0, arch = B.arch != null ? B.arch : (P.fem ? 5 : 3);
      const yi = ey - 11 + inner + raise * 0.4, yo = ey - 10 + raise, ym = ey - 11 - arch + raise;
      o += `<path d="M${xi},${f1(yi)} Q${xm},${f1(ym)} ${xo},${f1(yo)} Q${xm},${f1(ym + th)} ${xi},${f1(yi + th)}Z" fill="${P.browCol || P.hair[2]}"/>`;
    }
    if (B.furrow) o += `<path d="M98,${83 + (P.eyeY || 0)} l0.6,6 M102,${83 + (P.eyeY || 0)} l-0.6,6" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" opacity="0.7"/>`;
    return o;
  }
  function nose(P) {
    const n = P.nose || 0, sh = P.crease || '#a8705a';
    return `<path d="M101,${96 + (P.eyeY || 0)} C102,104 ${104 + n},110 ${105 + n},${114 + n}" fill="none" stroke="${sh}" stroke-width="1" opacity="0.65"/>
<path d="M${95 - n},${116.5 + n} C97,${119 + n} 100,${119.6 + n} 102,${118.6 + n} C104,${119.6 + n} 106,${119 + n} ${107 + n},${116.8 + n}" fill="none" stroke="${P.nostril || '#9a6450'}" stroke-width="1.1" stroke-linecap="round"/>
<ellipse cx="101" cy="${113 + n}" rx="2.4" ry="1.4" fill="#fff" opacity="0.22"/>`;
  }
  // Mund: smile hebt beide Winkel, smirk nur den rechten; lip = geschminkte/volle Lippen; grin zeigt Zähne
  function mouth(P) {
    const M = P.mouth || {}, my = M.y || 129, w = M.w || 11.5, sm = M.smile || 0, sk = M.smirk || 0;
    const lx = 100 - w, rx = 100 + w, ly = my - sm * 2.4, ry = my - sm * 2.4 - sk * 3;
    let o = '';
    if (M.grin) {
      const d = M.grin;
      o += `<path d="M${lx},${ly} C${lx + 6},${my + 0.4} ${rx - 6},${my + 0.4} ${rx},${ry} C${rx - 5},${my + d + 1} ${lx + 5},${my + d + 1} ${lx},${ly}Z" fill="#3a1416"/>
<path d="M${lx + 2},${ly + 0.6} C${lx + 7},${my + 1} ${rx - 7},${my + 1} ${rx - 2},${ry + 0.4} C${rx - 4},${my + d * 0.62} ${lx + 4},${my + d * 0.62} ${lx + 2},${ly + 0.6}Z" fill="#f4efe6"/>
<path d="M${lx},${ly} C${lx + 6},${my + 0.4} ${rx - 6},${my + 0.4} ${rx},${ry}" fill="none" stroke="${P.lipLine || '#7a3a34'}" stroke-width="1" stroke-linecap="round"/>
<path d="M${lx + 2},${ly + 1.4} C${lx + 6},${my + d + 3.4} ${rx - 6},${my + d + 3.4} ${rx - 2},${ry + 1.4}" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.9" opacity="0.6"/>`;
    } else if (P.lip) {
      o += `<path d="M${lx},${ly} C${lx + 4},${my - 2.6 - (M.full ? 0.8 : 0)} ${97},${my - 3 - (M.full ? 0.8 : 0)} 100,${my - 1.8} C103,${my - 3 - (M.full ? 0.8 : 0)} ${rx - 4},${my - 2.8 - (M.full ? 0.8 : 0)} ${rx},${ry} C${rx - 5},${my + 0.6} ${lx + 6},${my + 1.2} ${lx},${ly}Z" fill="url(#lp)"/>
<path d="M${lx},${ly} C${lx + 5},${my + (M.full || 7)} ${rx - 5},${my + (M.full || 7) - 1} ${rx},${ry} C${rx - 5},${my + 1.4} ${lx + 6},${my + 1.6} ${lx},${ly}Z" fill="${P.lipLow || P.lip}"/>
<path d="M${lx},${ly} C${lx + 6},${my + 1.6} ${rx - 6},${my + 1.2} ${rx},${ry}" fill="none" stroke="${P.lipLine || '#6a2228'}" stroke-width="0.9" stroke-linecap="round"/>
<ellipse cx="101" cy="${my + 3.6}" rx="3.4" ry="1" fill="#fff" opacity="0.22"/>`;
    } else {
      o += `<path d="M${lx},${ly} C${lx + 5},${my - 1.2} 97,${my - 1.6} 100,${my - 0.8} C103,${my - 1.6} ${rx - 5},${my - 1.2} ${rx},${ry} C${rx - 6},${my + 0.4} ${lx + 6},${my + 0.4} ${lx},${ly}Z" fill="${P.lipPale || '#b07a68'}" opacity="0.8"/>
<path d="M${lx},${ly} C${lx + 6},${my + 0.8} ${rx - 6},${my + 0.8} ${rx},${ry}" fill="none" stroke="${P.lipLine || '#6a3a32'}" stroke-width="1.2" stroke-linecap="round"/>
<path d="M${lx + 3},${my + 4} C97,${my + 6} 103,${my + 6} ${rx - 3},${my + 4}" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" opacity="0.6"/>`;
    }
    if (sk > 0) o += `<path d="M${rx},${ry} c1.6,-0.8 2.6,-2 3,-3" fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" stroke-linecap="round"/>`;
    if (sm < -0.3) o += `<path d="M${lx},${ly} l-1.6,2.6 M${rx},${ry} l1.6,2.6" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" opacity="0.7"/>`;
    return o;
  }
  function face(P) {
    const cw = P.cw || 33, jw = P.jw || 18, cy = P.chin || 149, R = 100 + cw, L = 100 - cw;
    const path = `M100,44 C${f1(100 + cw * 0.64)},44 ${R},60 ${R},86 C${R},108 ${R - 5},124 ${100 + jw},136 C${f1(100 + jw * 0.6)},${cy - 5} 104,${cy} 100,${cy} C96,${cy} ${f1(100 - jw * 0.6)},${cy - 5} ${100 - jw},136 C${L + 5},124 ${L},108 ${L},86 C${L},60 ${f1(100 - cw * 0.64)},44 100,44Z`;
    let o = `<path d="M${R - 1},90 C${R + 6},88 ${R + 7},102 ${R + 1},108Z" fill="${P.skin[1]}"/><path d="M${L + 1},90 C${L - 6},88 ${L - 7},102 ${L - 1},108Z" fill="${P.skin[1]}"/>`;
    o += `<path d="${path}" fill="url(#sk)"/>`;
    o += `<path d="M${100 + jw},136 C${f1(100 + jw * 0.6)},${cy - 5} 104,${cy} 100,${cy} C107,${cy - 3} ${100 + jw + 3},${cy - 16} ${R - 5},118 C${R - 2},106 ${R - 1},96 ${R - 1},90 C${R},108 ${R - 5},124 ${100 + jw},136Z" fill="${P.shadow || '#000'}" opacity="${P.shadow ? 0.45 : 0.12}"/>`;
    o += `<ellipse cx="82" cy="114" rx="10" ry="6" fill="url(#bl)"/><ellipse cx="119" cy="114" rx="10" ry="6" fill="url(#bl)"/>`;
    if (P.stubble) o += `<path d="M${100 - jw - 4},124 C${100 - jw},${cy - 6} 94,${cy} 100,${cy} C106,${cy} ${100 + jw},${cy - 6} ${100 + jw + 4},124 C${100 + jw - 2},134 110,138 100,138 C90,138 ${100 - jw + 2},134 ${100 - jw - 4},124Z" fill="${P.stubble}" opacity="0.3"/>`;
    if (P.lines) o += `<g fill="none" stroke="${P.crease || '#a8705a'}" stroke-width="0.8" opacity="0.6" stroke-linecap="round"><path d="M84,66 C94,63 106,63 116,66"/><path d="M86,72 C95,69.5 105,69.5 114,72"/><path d="M91,116 C86,122 85,128 86,134"/><path d="M111,116 C116,122 117,128 116,134"/></g>`;
    return o;
  }
  function neck(P) {
    const nw = P.nw || 12;
    return `<path d="M${100 - nw},132 C${101 - nw},148 ${100 - nw},160 ${97 - nw},176 L${103 + nw},176 C${100 + nw},160 ${99 + nw},148 ${100 + nw},132Z" fill="url(#nk)"/>
<path d="M${100 - nw},142 C94,152 106,152 ${100 + nw},142 L${100 + nw},136 L${100 - nw},136Z" fill="${P.skin[2]}" opacity="0.5"/>`;
  }

  // ---------- Kleidung ----------
  const torso = (c, y) => `<path d="M12,230 C14,${y + 24} 36,${y + 8} 70,${y + 2} L86,${y - 4} C92,${y + 4} 108,${y + 4} 114,${y - 4} L130,${y + 2} C164,${y + 8} 186,${y + 24} 188,230Z" fill="${c}"/>`;
  const OUTFIT = {
    admiral: P => torso('url(#ct)', 182) + `<path d="M80,176 L100,214 L120,176 L130,184 L100,230 L70,184Z" fill="#16233b"/><path d="M80,176 L100,214 L120,176" fill="none" stroke="#e9c46a" stroke-width="1.6"/>
<path d="M84,168 C90,174 110,174 116,168 L120,180 C110,186 90,186 80,180Z" fill="#1c2b48"/><path d="M84,168 C90,174 110,174 116,168" fill="none" stroke="#e9c46a" stroke-width="1"/>
<path d="M24,206 C40,196 56,192 68,190 M176,206 C160,196 144,192 132,190" fill="none" stroke="#e9c46a" stroke-width="2.2"/>
<g fill="#e9c46a"><path d="M140,205 l3,-6 l3,6 l-6,-3.8 h6z"/><path d="M150,208 l3,-6 l3,6 l-6,-3.8 h6z"/></g>`,
    officer: P => torso('url(#ct)', 182) + `<path d="M84,168 C90,174 110,174 116,168 L120,180 C110,186 90,186 80,180Z" fill="${P.coat[1]}"/><path d="M84,168 C90,174 110,174 116,168" fill="none" stroke="${P.col}" stroke-width="1.2"/>
<path d="M100,184 L100,230" stroke="${P.coat[1]}" stroke-width="2"/><path d="M28,204 C42,196 56,192 68,190 M172,204 C158,196 144,192 132,190" fill="none" stroke="${P.col}" stroke-width="1.6" opacity="0.9"/>
<g fill="#e9c46a">${[0, 1, 2].slice(0, P.rank || 2).map(i => `<rect x="${136 + i * 7}" y="200" width="4" height="7" rx="1"/>`).join('')}</g>`,
    intel: P => torso('url(#ct)', 170) + `<path d="M84,164 L100,196 L116,164 L124,172 L100,230 L76,172Z" fill="#e6e2da"/><path d="M95,176 L100,182 L105,176 L103,230 L97,230Z" fill="#7a2a26"/>
<path d="M76,172 L100,230 L64,230 L58,176Z M124,172 L100,230 L136,230 L142,176Z" fill="${P.coat[1]}" opacity="0.8"/><circle cx="150" cy="194" r="4.5" fill="${P.col}"/><circle cx="150" cy="194" r="2" fill="#2a2526"/>`,
    labcoat: P => torso('#e9ecef', 182) + `<path d="M84,176 L100,200 L116,176 L118,230 L82,230Z" fill="${P.coat[0]}"/><path d="M86,172 C92,178 108,178 114,172 L116,180 L100,196 L84,180Z" fill="${P.coat[1]}"/>
<path d="M82,180 L100,230 M118,180 L100,230" stroke="#c8ced6" stroke-width="1.4"/><path d="M70,186 L84,180 L92,230 M130,186 L116,180 L108,230" fill="none" stroke="#c8ced6" stroke-width="1.2"/>
<rect x="136" y="200" width="18" height="3" rx="1" fill="#c8ced6"/><rect x="140" y="190" width="2.6" height="12" rx="1" fill="${P.col}"/><rect x="145" y="192" width="2.6" height="10" rx="1" fill="#2a2f3a"/>`,
    field: P => torso('url(#ct)', 182) + `<path d="M82,170 C90,182 110,182 118,170 C122,180 116,190 100,194 C84,190 78,180 82,170Z" fill="${P.scarf || '#b8643a'}"/><path d="M88,178 C94,184 106,184 112,178" fill="none" stroke="#8a4424" stroke-width="1"/>
<path d="M100,194 L100,230" stroke="#4a3a24" stroke-width="1.6"/><rect x="128" y="202" width="22" height="16" rx="2" fill="#6a5634" stroke="#4a3a24"/><path d="M128,207 h22" stroke="#4a3a24"/><rect x="50" y="202" width="22" height="16" rx="2" fill="#6a5634" stroke="#4a3a24"/>`,
    council: P => torso('url(#ct)', 182) + `<path d="M82,156 C88,166 112,166 118,156 L124,182 C112,190 88,190 76,182Z" fill="${P.coat[1]}"/><path d="M82,156 C88,166 112,166 118,156" fill="none" stroke="#c8d2e0" stroke-width="1.2"/>
<path d="M76,182 C88,190 112,190 124,182" fill="none" stroke="#c8d2e0" stroke-width="1.6"/><path d="M60,192 L100,230 L140,192" fill="none" stroke="#c8d2e0" stroke-width="1" opacity="0.6"/>
<circle cx="100" cy="196" r="5" fill="#c8d2e0"/><circle cx="100" cy="196" r="3" fill="${P.col}"/>`,
    merchant: P => torso('url(#ct)', 182) + `<path d="M84,176 L100,206 L116,176 L120,230 L80,230Z" fill="#f0e6d2"/><path d="M84,176 L100,206 L116,176" fill="none" stroke="#c8b898" stroke-width="1"/>
<path d="M78,182 L96,230 L62,230 L60,190Z M122,182 L104,230 L138,230 L140,190Z" fill="${P.vest || '#7a2a3a'}"/><g fill="#e9c46a"><circle cx="90" cy="214" r="1.6"/><circle cx="91" cy="222" r="1.6"/></g>
<path d="M92,184 C96,196 104,196 108,184" fill="none" stroke="#e9c46a" stroke-width="1.2"/><circle cx="100" cy="194" r="2.4" fill="#e9c46a"/><path d="M134,196 l6,0 l-1,10 l-4,0z" fill="${P.col}"/>`,
    robe: P => torso('url(#ct)', 178) + `<path d="M74,174 C86,190 114,190 126,174 L134,184 C118,200 82,200 66,184Z" fill="#e9c46a" opacity="0.9"/><path d="M80,182 C90,192 110,192 120,182" fill="none" stroke="#8a6a3a" stroke-width="1"/>
<path d="M100,198 L100,230" stroke="#e9c46a" stroke-width="1.4" opacity="0.7"/>`,
    overall: P => torso('url(#ct)', 182) + `<path d="M84,170 C90,178 110,178 116,170 L120,182 L100,190 L80,182Z" fill="${P.coat[1]}"/><path d="M100,190 L100,230" stroke="#5a6470" stroke-width="2"/>
<rect x="130" y="198" width="18" height="12" rx="2" fill="${P.col}" opacity="0.9"/><path d="M134,204 h10" stroke="#1a2028" stroke-width="1.4"/><path d="M54,206 l8,-4 M58,212 l8,-4" stroke="#2a2f36" stroke-width="1.2" opacity="0.6"/>`,
    diplomat: P => torso('url(#ct)', 182) + `<path d="M86,172 L100,190 L114,172 L118,182 L100,200 L82,182Z" fill="#efe8f4"/><path d="M60,186 L140,230 L124,230 L48,194Z" fill="${P.col}" opacity="0.85"/>
<circle cx="74" cy="198" r="4" fill="#e9c46a"/><circle cx="74" cy="198" r="2" fill="#7a4a9a"/>`,
  };

  // ---------- Frisuren: [hinter dem Kopf, vor dem Gesicht] ----------
  const HAIR = {
    sideLong: () => [`<path d="M64,96 C56,56 76,28 104,28 C134,28 150,54 142,98 C146,128 150,160 140,184 C132,178 128,170 124,160 L80,160 C74,172 66,180 58,184 C52,160 58,126 64,96Z" fill="url(#hr)"/>`,
      `<path d="M110,30 C88,26 66,40 63,68 C61,84 64,100 66,112 C68,100 68,88 72,78 C78,64 92,56 104,52 C112,58 122,64 130,74 C134,82 134,94 134,104 C138,94 141,82 140,68 C138,48 126,34 110,30Z" fill="url(#hr)"/>
<path d="M104,52 C92,54 80,62 74,76 C78,68 88,62 98,60 C94,66 88,74 84,82 C94,70 104,62 116,58 C110,56 106,54 104,52Z" fill="#000" opacity="0.12"/>
<path d="M70,60 C78,42 96,34 112,36" fill="none" stroke="url(#hl)" stroke-width="3" stroke-linecap="round"/>
<g fill="none" stroke-linecap="round" opacity="0.45" stroke-width="0.9"><path d="M98,36 C84,40 72,54 68,74" stroke="#fff"/><path d="M114,40 C124,48 130,60 132,76" stroke="#fff"/><path d="M62,104 C60,128 60,150 62,176" stroke="#000"/><path d="M138,110 C144,134 146,156 142,180" stroke="#fff"/></g>
<path d="M131,82 C136,96 137,110 133,124" fill="none" stroke="url(#hr)" stroke-width="2" stroke-linecap="round"/>`],
    waves: () => [`<path d="M62,92 C52,52 76,24 104,26 C136,26 152,54 144,96 C150,120 156,146 148,172 C152,184 146,194 136,198 C134,188 130,178 126,170 L78,170 C72,180 66,190 60,198 C50,192 46,180 52,168 C44,144 50,118 62,92Z" fill="url(#hr)"/>
<g fill="none" stroke-linecap="round" stroke-width="1" opacity="0.5"><path d="M58,120 C52,140 60,156 54,176" stroke="#fff"/><path d="M146,118 C152,140 144,156 150,176" stroke="#fff"/><path d="M64,130 C60,150 66,166 62,186" stroke="#000"/><path d="M138,130 C142,150 136,166 140,186" stroke="#000"/></g>`,
      `<path d="M112,28 C86,22 64,38 60,66 C58,86 62,104 66,118 C68,104 68,90 72,80 C78,66 92,58 104,52 C112,60 124,66 130,78 C134,88 134,100 134,110 C140,98 144,84 142,68 C140,46 128,32 112,28Z" fill="url(#hr)"/>
<path d="M104,52 C90,54 78,64 72,80 C76,72 86,64 96,62 C92,68 86,78 84,86 C94,72 106,64 118,60 C112,58 107,55 104,52Z" fill="#000" opacity="0.14"/>
<path d="M68,62 C76,42 96,32 114,34" fill="none" stroke="url(#hl)" stroke-width="3.4" stroke-linecap="round"/><path d="M118,38 C130,46 136,58 138,72" fill="none" stroke="url(#hl)" stroke-width="2.4" stroke-linecap="round"/>
<g fill="none" stroke-linecap="round" opacity="0.45" stroke-width="0.9"><path d="M98,34 C84,40 72,54 67,74" stroke="#fff"/><path d="M114,40 C124,48 130,60 132,76" stroke="#fff"/></g>
<path d="M66,118 C62,128 66,138 62,150 M134,110 C140,122 136,134 140,146" fill="none" stroke="url(#hr)" stroke-width="2.6" stroke-linecap="round"/>`],
    bun: P => [`<circle cx="${P.bunX || 100}" cy="${P.bunY || 30}" r="${P.bunR || 13}" fill="url(#hr)"/><path d="M${(P.bunX || 100) - 9},${(P.bunY || 30) - 4} C${(P.bunX || 100) - 2},${(P.bunY || 30) - 10} ${(P.bunX || 100) + 6},${(P.bunY || 30) - 8} ${(P.bunX || 100) + 10},${(P.bunY || 30) - 2}" fill="none" stroke="url(#hl)" stroke-width="2"/>`,
      `<path d="M66,94 C60,60 76,36 100,36 C124,36 140,60 134,94 C132,80 128,68 120,60 C112,54 106,52 100,54 C94,52 88,54 80,60 C72,68 68,80 66,94Z" fill="url(#hr)"/>
<path d="M100,40 L100,54" stroke="#000" stroke-width="0.8" opacity="0.3"/><path d="M76,58 C84,46 96,42 100,42 M124,58 C116,46 104,42 100,42" fill="none" stroke="url(#hl)" stroke-width="2.4"/>
${P.streak ? `<path d="M118,48 C126,54 132,64 134,80" fill="none" stroke="${P.streak}" stroke-width="3" stroke-linecap="round" opacity="0.85"/>` : ''}`],
    messyBun: P => [`<path d="M84,34 C78,18 96,10 106,14 C122,10 128,28 118,36 C112,30 92,30 84,34Z" fill="url(#hr)"/><path d="M90,20 C96,14 108,14 114,22" fill="none" stroke="url(#hl)" stroke-width="2"/>
<path d="M66,96 C62,112 62,124 66,134 M134,96 C138,110 138,122 134,132" fill="none" stroke="url(#hr)" stroke-width="2.4" stroke-linecap="round"/>`,
      `<path d="M66,92 C60,60 76,34 100,34 C126,34 140,60 134,92 C130,74 124,62 114,56 C104,60 96,58 86,56 C76,62 70,74 66,92Z" fill="url(#hr)"/>
<g fill="none" stroke-linecap="round" stroke-width="1.1"><path d="M80,58 C74,64 72,74 74,84" stroke="url(#hr)"/><path d="M118,56 C126,64 128,74 127,84" stroke="url(#hr)"/><path d="M76,48 C86,38 100,36 112,40" stroke="url(#hl)" stroke-width="2.4"/></g>`],
    bob: P => [`<path d="M62,98 C56,58 76,32 100,32 C124,32 144,58 138,98 C140,114 140,128 134,138 L66,138 C60,128 60,114 62,98Z" fill="url(#hr)"/>`,
      `<path d="M100,32 C76,32 60,54 62,82 C64,96 66,110 70,126 C70,104 70,90 72,80 C80,74 92,72 102,72 C112,72 122,74 128,80 C130,90 130,104 130,126 C134,110 136,96 138,82 C140,54 124,32 100,32Z" fill="url(#hr)"/>
<path d="M72,80 C80,74 92,72 102,72 C112,72 122,74 128,80" fill="none" stroke="#000" stroke-width="0.8" opacity="0.3"/><path d="M74,52 C84,40 98,36 112,38" fill="none" stroke="url(#hl)" stroke-width="3"/>
<g stroke="#000" stroke-width="0.6" opacity="0.25"><path d="M86,72 l-1,-10 M96,72 l0,-12 M108,72 l1,-12 M118,74 l2,-10"/></g>`],
    receding: () => ['', `<path d="M66,88 C62,58 74,34 100,32 C126,34 138,58 134,88 C132,74 130,64 124,58 C118,54 112,56 106,52 C98,48 88,52 80,56 C72,62 68,74 66,88Z" fill="url(#hr)"/>
<g stroke="#fff" stroke-width="0.7" opacity="0.35" fill="none"><path d="M74,60 C80,46 92,40 104,40"/><path d="M120,46 C128,52 132,62 133,74"/></g>`],
    slick: () => ['', `<path d="M66,90 C60,58 72,28 102,26 C130,26 142,52 134,90 C132,74 128,62 120,56 C110,50 96,50 84,54 C76,60 70,72 66,90Z" fill="url(#hr)"/>
<path d="M78,48 C88,34 108,30 124,40 M84,54 C94,40 112,38 128,50" fill="none" stroke="url(#hl)" stroke-width="2.2"/><path d="M80,56 C90,46 104,44 118,48" fill="none" stroke="#000" stroke-width="0.8" opacity="0.25"/>`],
    elder: () => [`<path d="M66,100 C64,120 66,140 72,150 M134,100 C136,120 134,140 128,150" fill="none" stroke="url(#hr)" stroke-width="5" stroke-linecap="round"/>`,
      `<path d="M66,92 C62,72 66,56 76,50 C72,60 70,72 72,84Z M134,92 C138,72 134,56 124,50 C128,60 130,72 128,84Z" fill="url(#hr)"/><path d="M80,48 C90,40 110,40 120,48" fill="none" stroke="url(#hr)" stroke-width="1.6" opacity="0.7"/>`],
    crop: P => ['', `<path d="M66,90 C60,58 76,32 100,32 C126,32 140,58 134,90 C132,76 128,66 122,60 C114,62 106,60 98,56 C92,62 84,64 76,62 C70,70 67,80 66,90Z" fill="url(#hr)"/>
<path d="M76,62 C80,56 86,52 92,52 M98,56 C102,50 110,48 118,52" fill="none" stroke="url(#hl)" stroke-width="1.8"/>
${P.band ? `<path d="M64,74 C70,52 130,52 136,74 L134,80 C128,60 72,60 66,80Z" fill="${P.band}"/><path d="M134,78 l8,6 l-2,6 l-7,-8z" fill="${P.band}"/>` : ''}`],
    braid: P => [`<path d="M64,96 C58,60 76,32 100,32 C124,32 142,60 136,96 C134,110 132,120 128,128 L72,128 C68,120 66,110 64,96Z" fill="url(#hr)"/>
<g fill="url(#hr)" stroke="#000" stroke-opacity="0.25" stroke-width="0.7">${[0, 1, 2, 3, 4].map(i => `<ellipse cx="${f1(132 - i * 1.2)}" cy="${136 + i * 11}" rx="6.4" ry="6.6"/>`).join('')}</g><path d="M124,190 l8,-2 l-2,8z" fill="${P.col}"/>`,
      `<path d="M100,32 C76,32 62,54 63,84 C68,70 76,58 92,52 C100,50 112,52 120,56 C128,62 134,72 137,84 C138,54 124,32 100,32Z" fill="url(#hr)"/>
<path d="M72,56 C82,42 96,38 110,40" fill="none" stroke="url(#hl)" stroke-width="3"/><path d="M92,52 C88,58 84,66 82,74" fill="none" stroke="url(#hr)" stroke-width="1.6"/>`],
    short: () => ['', `<path d="M66,88 C60,58 76,32 100,32 C126,32 140,58 134,88 C132,74 126,62 116,58 C106,56 94,56 84,58 C74,64 68,76 66,88Z" fill="url(#hr)"/>
<path d="M78,50 C88,40 106,38 120,46" fill="none" stroke="url(#hl)" stroke-width="2.4"/>`],
    pony: P => [`<path d="M118,40 C140,44 148,80 140,120 C138,140 132,154 124,162 C128,140 132,110 128,80 C126,62 122,50 118,40Z" fill="url(#hr)"/>`,
      `<path d="M66,92 C60,60 76,34 100,34 C126,34 140,60 134,92 C130,74 124,62 112,58 C102,56 90,58 82,62 C74,68 68,80 66,92Z" fill="url(#hr)"/>
<path d="M76,52 C86,40 102,38 116,44" fill="none" stroke="url(#hl)" stroke-width="2.6"/><path d="M82,62 C78,70 76,80 76,88" fill="none" stroke="url(#hr)" stroke-width="1.6"/>`],
  };
  function beard(P) {
    if (P.beard === 'full') return `<path d="M68,104 C68,130 80,160 100,166 C120,160 132,130 132,104 C128,118 122,128 116,132 C110,128 106,128 100,130 C94,128 90,128 84,132 C78,128 72,118 68,104Z" fill="url(#hr)"/>
<path d="M86,128 C92,124 98,124 100,126 C102,124 108,124 114,128 C108,130 92,130 86,128Z" fill="url(#hr)"/><g stroke="#000" stroke-opacity="0.18" stroke-width="0.7" fill="none"><path d="M86,140 C88,150 94,158 100,160 M114,140 C112,150 106,158 100,160 M100,134 L100,158"/></g>`;
    if (P.beard === 'goatee') return `<path d="M92,138 C94,146 106,146 108,138 C106,141 94,141 92,138Z" fill="url(#hr)"/><path d="M88,127 C92,124 98,124 100,125.5 C102,124 108,124 112,127 C108,126.4 92,126.4 88,127Z" fill="url(#hr)"/>`;
    if (P.beard === 'mustache') return `<path d="M88,127 C92,123.5 98,123.5 100,125 C102,123.5 108,123.5 112,127 C108,126 104,126.6 100,127 C96,126.6 92,126 88,127Z" fill="${P.hair[1]}"/>`;
    return '';
  }

  // ---------- Zubehör ----------
  const EXTRA = {
    headset: P => `<path d="M136,100 C140,112 136,124 128,130" fill="none" stroke="${P.col}" stroke-width="1.4" opacity="0.85"/><circle cx="129" cy="130.4" r="1.5" fill="${P.col}"/>`,
    earring: P => `<circle cx="134" cy="112" r="1.8" fill="#e9c46a"/>`,
    earringL: P => `<circle cx="66" cy="112" r="1.8" fill="#e9c46a"/>`,
    hoops: P => `<circle cx="67" cy="114" r="3.4" fill="none" stroke="#e9c46a" stroke-width="1"/><circle cx="133" cy="114" r="3.4" fill="none" stroke="#e9c46a" stroke-width="1"/>`,
    glasses: P => `<g fill="rgba(200,230,255,0.12)" stroke="#2a2f3a" stroke-width="1.3"><rect x="74" y="87" width="22" height="13" rx="2.5"/><rect x="104" y="87" width="22" height="13" rx="2.5"/></g>
<path d="M96,92 C98,90 102,90 104,92 M74,90 L66,88 M126,90 L134,88" fill="none" stroke="#2a2f3a" stroke-width="1.2"/><path d="M78,89 l5,0" stroke="#fff" stroke-width="0.8" opacity="0.5"/><path d="M108,89 l5,0" stroke="#fff" stroke-width="0.8" opacity="0.5"/>`,
    goggles: P => `<path d="M62,66 C80,58 120,58 138,66 L138,72 C120,64 80,64 62,72Z" fill="#3a2a1a"/>
${[-1, 1].map(s => `<ellipse cx="${100 + s * 15}" cy="64" rx="11" ry="7.5" fill="#6b5434"/><ellipse cx="${100 + s * 15}" cy="64" rx="8" ry="5.4" fill="rgba(120,200,255,0.8)"/><path d="M${100 + s * 15 - 5},61.4 l4,-1.4" stroke="#fff" stroke-width="1.1" opacity="0.8"/>`).join('')}`,
    scar: P => `<path d="M118,104 C120,108 121,112 121,116" fill="none" stroke="#9a5a4a" stroke-width="0.9" opacity="0.7"/>`,
    smudge: P => `<ellipse cx="117" cy="112" rx="5" ry="2.2" fill="#3a3430" opacity="0.35" transform="rotate(-18 117 112)"/>`,
    freckles: P => `<g fill="#a8664a" opacity="0.45">${[[82, 108], [86, 111], [79, 112], [114, 108], [118, 111], [121, 107], [96, 109], [104, 110]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.7"/>`).join('')}</g>`,
    dust: P => `<g fill="#c8a878" opacity="0.35"><circle cx="76" cy="122" r="2"/><circle cx="80" cy="126" r="1.2"/><circle cx="126" cy="72" r="1.6"/></g>`,
  };

  // ---------- Hautfarben ----------
  const SKIN = {
    fair: ['#f3cdb0', '#e8b896', '#c88e6e'], light: ['#eec3a2', '#dfac8a', '#bb8466'], olive: ['#d9a87e', '#c69168', '#9c6c4a'],
    tan: ['#c8946a', '#b47e56', '#8a5a3a'], brown: ['#a8724e', '#94603e', '#6a4028'], deep: ['#82563a', '#6e462e', '#4a2e1c'], aged: ['#e8c0a4', '#d4a88c', '#a87a62'],
  };
  const HAIRC = {
    auburn: ['#8a3a26', '#5a2418', '#2e120c'], black: ['#3a3236', '#1e181a', '#0c0a0c'], dark: ['#5a4030', '#3b2b22', '#1e1612'], brown: ['#8a5a3a', '#6a4028', '#3a2216'],
    blond: ['#e0c080', '#c9a35a', '#8a6a34'], grey: ['#a8a29a', '#857e76', '#4a443e'], silver: ['#e4e0da', '#c4bfb8', '#8a857e'], white: ['#f4f2ee', '#dcd8d0', '#a8a49c'], red: ['#c05a30', '#9a3c1e', '#5a2010'],
  };

  // ---------- Die Figuren ----------
  // Jede Figur: Aussehen passend zum Charakter (docs/texte.md Abschnitt 4)
  const FIG = {
    // Tessa Kade, Admiralin: junge Frau, wacher Blick, schiefes spöttisches Lächeln, eine Braue hochgezogen
    kade: { fem: 2, skin: SKIN.fair, hair: HAIRC.auburn, style: 'waves', iris: ['#9ccaa4', '#4b7d5e', '#2a4636'], lip: '#c25660', lip2: '#a03e4a', lipLow: '#cc6a72', blush: 0.55,
      open: 6.3, eyeOut: 24.5, shadowLid: '#9a6a7a', nose: -0.8, brow: { r: -2.6, l: 0, th: 1.8, arch: 5.6 }, mouth: { smirk: 0.7, smile: 0.25, w: 11, full: 8.4 },
      outfit: 'admiral', coat: ['#2a3f63', '#0f1a2e'], extras: ['earring', 'earringL', 'headset'], shadow: '#c48a6c', cw: 31.5, jw: 15, chin: 147, nw: 10 },
    // Dr. Ilen Varo, Expeditionsleiterin: ältere Forscherin, leuchtende weite Augen, offenes Lächeln, Brille auf der Stirn, Staub
    varo: { fem: 1, skin: SKIN.olive, hair: HAIRC.silver, style: 'messyBun', iris: ['#c8a060', '#8a5a2a', '#4a2a10'], lip: '#a8625a', lipLow: '#b47068', blush: 0.3, open: 6.4, crow: 1,
      brow: { l: -2, r: -2.4, arch: 6 }, mouth: { grin: 6.5, w: 12, smile: 0.9 }, outfit: 'field', coat: ['#8a7a50', '#4a3e26'], scarf: '#b8643a', extras: ['goggles', 'scar', 'dust'], shadow: '#8a5a3a', cw: 33, jw: 19, nw: 11 },
    // Prof. Anouk Meral, Laborleiterin: streng, prüfender Blick über die Brille, eine Braue skeptisch hoch, schmaler Mund
    meral: { fem: 1, skin: SKIN.brown, hair: HAIRC.black, style: 'bob', iris: ['#8a6a50', '#4a3424', '#22160e'], lip: '#8a4a44', lipLow: '#9a5650', blush: 0.15, lid: 0.35,
      brow: { l: -3.4, r: 1, inner: 1, th: 2.4 }, mouth: { w: 9.5, smile: -0.4 }, outfit: 'labcoat', coat: ['#2a6a6a', '#1a4a4a'], extras: ['glasses', 'earringL'], shadow: '#5a3420', crease: '#6a4028', nostril: '#5a3420', cw: 32, jw: 17, nw: 10.5 },
    // Oberst Ruben Haas, Nachrichtendienst: ergraut, Sorgenfalten, schwere Lider, Mundwinkel nach unten
    haas: { skin: SKIN.light, hair: HAIRC.grey, style: 'receding', iris: ['#8a9aa8', '#56626e', '#3a4652'], lid: 0.5, bags: 2, lines: 1, browCol: '#4a433c',
      brow: { inner: 2.4, furrow: 1, th: 3.4, arch: 2 }, mouth: { smile: -0.9, w: 10.5 }, beard: 'mustache', stubble: '#6a5a50', outfit: 'intel', coat: ['#3a3434', '#151214'], shadow: '#8e5c44', nose: 1.4, open: 4.4, cw: 35, jw: 24, nw: 15 },
    // Mira Solen, Ratsvorsitzende: aufrecht, glattes Haar zum Knoten, ruhiger kühler Blick, gerader Mund
    solen: { fem: 1, skin: SKIN.deep, hair: HAIRC.black, style: 'bun', streak: '#b8b4ae', iris: ['#a08a5a', '#5a4428', '#2a1e10'], lip: '#7a3a3a', lipLow: '#884848', blush: 0.1, lid: 0.55, tilt: 0.8,
      brow: { th: 2, arch: 3.4, l: -0.6, r: -0.6 }, mouth: { w: 10.5 }, outfit: 'council', coat: ['#24345a', '#121a30'], extras: ['hoops'], shadow: '#3a2414', crease: '#4a2e1c', nostril: '#3a2414', lipLine: '#4a1a1a', cw: 31, jw: 17, nw: 10.5 },
    // Teo Brandt, Handelsattaché: breites Verkäufergrinsen, hochgezogene Brauen, zurückgegeltes Haar, Ziegenbart, Goldkette
    brandt: { skin: SKIN.tan, hair: HAIRC.brown, style: 'slick', iris: ['#9abf6a', '#5a7a34', '#2a3a14'], crow: 1, browCol: '#3a2216',
      brow: { l: -2.6, r: -3.6, th: 3.6, arch: 2.6 }, mouth: { grin: 7.5, w: 13.5, smile: 1, smirk: 0.5 }, beard: 'goatee', stubble: '#3a2416', outfit: 'merchant', coat: ['#5a4a30', '#2a2216'], vest: '#7a2a3a', extras: ['earringL'], shadow: '#7a4a2a', cw: 35, jw: 23, nw: 15 },
    // Aurel, der alte Herrscher im Prolog: weißes Haar und Bart, gütige müde Augen
    aurel: { skin: SKIN.aged, hair: HAIRC.white, style: 'elder', iris: ['#9ab0c8', '#5a7088', '#2a3a4a'], lid: 0.45, bags: 2, lines: 1, crow: 1,
      brow: { inner: -1.4, th: 3.4, arch: 2 }, mouth: { smile: 0.3, w: 10 }, beard: 'full', outfit: 'robe', coat: ['#6a4a2a', '#2a1a0e'], shadow: '#a87a62', cw: 33, jw: 20, nw: 12 },
    // Jola Kerr, Werftmeisterin: kurzes Haar mit Kopftuch, Sommersprossen, Ölfleck, zupackendes Lächeln
    jola: { fem: 1, skin: SKIN.fair, hair: HAIRC.red, style: 'crop', band: '#3a5a8a', iris: ['#8ab0d0', '#4a7090', '#24384a'], lipPale: '#c07a70', blush: 0.35,
      brow: { l: -1, r: -1 }, mouth: { smile: 0.6, w: 11 }, outfit: 'overall', coat: ['#5a6470', '#2a3038'], extras: ['freckles', 'smudge'], shadow: '#b97d5f', cw: 33, jw: 19, nw: 11.5 },
    // Nadia Orsen, Botschafterin: geflochtenes Haar, freundlich-förmliches Lächeln, Schärpe
    nadia: { fem: 1, skin: SKIN.olive, hair: HAIRC.dark, style: 'braid', iris: ['#7a9a7a', '#4a6a4a', '#24342a'], lip: '#a8505a', lipLow: '#b8606a', blush: 0.3, lid: 0.15,
      brow: { l: -0.6, r: -0.6 }, mouth: { smile: 0.5, w: 11 }, outfit: 'diplomat', coat: ['#4a3a6a', '#22183a'], extras: ['hoops'], shadow: '#8a5a3a', cw: 32, jw: 18, nw: 11 },
  };
  // Kapitäne und sonstige Menschen: Baukasten (gerade Zahl = Frau, wie bisher)
  const KIT_F = [
    { skin: SKIN.light, hair: HAIRC.blond, style: 'pony', iris: ['#8ab0d0', '#4a7090', '#24384a'] },
    { skin: SKIN.brown, hair: HAIRC.black, style: 'bob', iris: ['#8a6a50', '#4a3424', '#22160e'], shadow: '#5a3420', crease: '#6a4028' },
    { skin: SKIN.olive, hair: HAIRC.dark, style: 'bun', iris: ['#7a9a7a', '#4a6a4a', '#24342a'] },
    { skin: SKIN.fair, hair: HAIRC.red, style: 'pony', iris: ['#8fbf9a', '#4b7d5e', '#2a4636'] },
  ];
  const KIT_M = [
    { skin: SKIN.light, hair: HAIRC.dark, style: 'short', iris: ['#8a9aa8', '#56626e', '#3a4652'] },
    { skin: SKIN.tan, hair: HAIRC.black, style: 'crop', iris: ['#8a6a50', '#4a3424', '#22160e'], stubble: '#3a2a20' },
    { skin: SKIN.deep, hair: HAIRC.black, style: 'crop', iris: ['#8a6a50', '#4a3424', '#22160e'], shadow: '#3a2414', crease: '#4a2e1c', nostril: '#3a2414' },
    { skin: SKIN.fair, hair: HAIRC.blond, style: 'short', iris: ['#8ab0d0', '#4a7090', '#24384a'], beard: 'goatee' },
  ];
  function kit(seed) {
    const sd = Math.abs(Math.round(seed || 0)), fem = sd % 2 === 0, k = Math.floor(sd / 2);
    const base = fem ? KIT_F[k % KIT_F.length] : KIT_M[(k + (sd % 7 === 3 ? 1 : 0)) % KIT_M.length];
    const P = Object.assign({ fem: fem ? 1 : 0, outfit: 'officer', coat: ['#2a3a52', '#121a28'], rank: 1 + (sd % 3), cw: fem ? 32.5 : 34.5, jw: fem ? 18 : 22, nw: fem ? 11 : 14,
      brow: fem ? { l: -0.6 } : { th: 3.2 }, mouth: { smile: [0.2, 0, 0.35, -0.2][sd % 4], w: fem ? 10.5 : 11.5 }, extras: ['headset'] }, base);
    if (fem) Object.assign(P, { lip: '#a8585a', lipLow: '#b8686a', blush: 0.3 });
    if (!P.shadow) P.shadow = fem ? '#b97d5f' : '#9a6a4e';
    return P;
  }

  // ---------- Fremdwesen mit fester Rolle ----------
  // Oruneth, Archivarin der Ithraner: schmal, hoch, durchscheinend, leuchtende Glyphe, traurige ruhige Augen
  function oruneth(col) {
    const gold = '#e9c46a';
    return `<defs><radialGradient id="os" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#eef3ff"/><stop offset="0.6" stop-color="#b8c6ea"/><stop offset="1" stop-color="#7a88c0"/></radialGradient>
<linearGradient id="ob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4078"/><stop offset="1" stop-color="#16122c"/></linearGradient>
<radialGradient id="og" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${col}" stop-opacity="0.9"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>
<radialGradient id="oi" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#f4eaff"/><stop offset="0.5" stop-color="${col}"/><stop offset="1" stop-color="#3a2a6a"/></radialGradient>
<clipPath id="ocl"><path d="M76,96 C80,90 90,89 95,95 C90,99 81,99 76,96Z"/></clipPath><clipPath id="ocr"><path d="M124,96 C120,90 110,89 105,95 C110,99 119,99 124,96Z"/></clipPath></defs>
<path d="M66,30 C50,4 32,-2 20,6 M134,30 C150,4 168,-2 180,6" fill="none" stroke="${gold}" stroke-width="2" opacity="0.85"/>
<path d="M10,230 C14,196 40,178 72,172 L100,186 L128,172 C160,178 186,196 190,230Z" fill="url(#ob)"/>
<path d="M72,172 C84,198 116,198 128,172 L138,176 C124,212 76,212 62,176Z" fill="#2a2450"/><path d="M68,176 C82,206 118,206 132,176" fill="none" stroke="${gold}" stroke-width="1.6"/>
<path d="M90,130 C91,150 90,164 88,180 L112,180 C110,164 109,150 110,130Z" fill="#9aa8d8" opacity="0.9"/>
<path d="M100,26 C122,26 132,50 132,84 C132,112 124,132 112,146 C107,152 104,154 100,154 C96,154 93,152 88,146 C76,132 68,112 68,84 C68,50 78,26 100,26Z" fill="url(#os)" opacity="0.97"/>
<path d="M112,146 C107,152 104,154 100,154 C108,148 120,132 126,112 C129,100 130,90 131,80 C132,112 124,132 112,146Z" fill="#5a6aa8" opacity="0.4"/>
<g fill="none" stroke="${gold}" stroke-width="1.6" opacity="0.9"><path d="M80,46 C70,30 64,20 66,30 C68,40 74,50 80,56"/><path d="M120,46 C130,30 136,20 134,30 C132,40 126,50 120,56"/></g>
<circle cx="100" cy="58" r="14" fill="url(#og)"/><path d="M100,48 L105,58 L100,68 L95,58Z" fill="${col}"/><path d="M100,52 L102.6,58 L100,64 L97.4,58Z" fill="#fff" opacity="0.8"/>
<path d="M76,96 C80,90 90,89 95,95 C90,99 81,99 76,96Z" fill="#1a1630"/><path d="M124,96 C120,90 110,89 105,95 C110,99 119,99 124,96Z" fill="#1a1630"/>
<g clip-path="url(#ocl)"><circle cx="85.5" cy="95" r="4.6" fill="url(#oi)"/><circle cx="84" cy="93.4" r="1" fill="#fff"/></g><g clip-path="url(#ocr)"><circle cx="114.5" cy="95" r="4.6" fill="url(#oi)"/><circle cx="113" cy="93.4" r="1" fill="#fff"/></g>
<path d="M75,96.4 C79,89.6 90,88.4 96,94.6 M125,96.4 C121,89.6 110,88.4 104,94.6" fill="none" stroke="#3a3468" stroke-width="1.5" stroke-linecap="round"/>
<path d="M78,84 C84,80 90,80 95,82 M122,84 C116,80 110,80 105,82" fill="none" stroke="#6a72b0" stroke-width="1.4" stroke-linecap="round"/>
<path d="M94,82 L95,79 M106,82 L105,79" stroke="#6a72b0" stroke-width="1" opacity="0.6"/>
<path d="M100,98 C101,106 102,112 102,116 M97,118 C99,119 101,119 103,118" fill="none" stroke="#6a72b0" stroke-width="0.9" opacity="0.7"/>
<path d="M90,130 C94,128 98,128 100,128.6 C102,128 106,128 110,130 C106,133 94,133 90,130Z" fill="#6a5a9a"/><path d="M90,130 C95,131.6 105,131.6 110,130" fill="none" stroke="#3a2a6a" stroke-width="0.9"/>
<path d="M90,130 l-1.4,2 M110,130 l1.4,2" stroke="#6a72b0" stroke-width="0.7" opacity="0.7"/>
<g fill="${col}" opacity="0.5"><circle cx="76" cy="112" r="0.9"/><circle cx="73" cy="118" r="0.7"/><circle cx="124" cy="112" r="0.9"/><circle cx="127" cy="118" r="0.7"/></g>`;
  }
  // Brix Ottavan, Sprecher der Galaktischen Nachrichten: Zirr mit drei Augen, Stirnkamm, Showmaster-Grinsen, Anzug, Mikrofon
  function ottavan(col) {
    return `<defs><linearGradient id="zs" x1="0" y1="0" x2="1" y2="0.3"><stop offset="0" stop-color="#7ad0b8"/><stop offset="0.6" stop-color="#5cb09a"/><stop offset="1" stop-color="#3a7a6a"/></linearGradient>
<linearGradient id="zc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3550"/><stop offset="1" stop-color="#121828"/></linearGradient>
<radialGradient id="ze" cx="45%" cy="40%" r="60%"><stop offset="0" stop-color="#fff6c0"/><stop offset="0.6" stop-color="#f0c840"/><stop offset="1" stop-color="#a0701a"/></radialGradient></defs>
<path d="M8,230 C12,200 36,184 70,178 L86,172 C92,180 108,180 114,172 L130,178 C164,184 188,200 192,230Z" fill="url(#zc)"/>
<path d="M84,172 L100,200 L116,172 L122,180 L100,230 L78,180Z" fill="#e8ecf4"/><path d="M96,184 L104,184 L106,222 L100,230 L94,222Z" fill="${col}"/><path d="M96,184 L100,190 L104,184Z" fill="#fff" opacity="0.4"/>
<path d="M78,180 L100,230 L60,230 L56,184Z M122,180 L100,230 L140,230 L144,184Z" fill="#1c2438"/><path d="M138,192 l10,-2 l-1,6z" fill="#e8ecf4"/>
<circle cx="66" cy="196" r="4.2" fill="#111"/><rect x="64.6" y="199" width="2.8" height="7" fill="${col}"/>
<path d="M86,130 C87,148 86,160 84,174 L116,174 C114,160 113,148 114,130Z" fill="#3a8a76"/>
${[-2, -1, 0, 1, 2].map(i => `<path d="M${100 + i * 12 - 7},52 L${100 + i * 14},${24 + Math.abs(i) * 8} L${100 + i * 12 + 7},52Z" fill="${col}" opacity="${0.95 - Math.abs(i) * 0.15}"/>`).join('')}
<path d="M64,104 C58,100 56,112 62,116 M136,104 C142,100 144,112 138,116" fill="#4a9a86"/>
<path d="M100,44 C124,44 136,62 136,90 C136,114 128,130 116,140 C110,146 105,150 100,150 C95,150 90,146 84,140 C72,130 64,114 64,90 C64,62 76,44 100,44Z" fill="url(#zs)"/>
<path d="M116,140 C110,146 105,150 100,150 C110,144 122,130 128,112 C132,102 134,94 135,86 C136,114 128,130 116,140Z" fill="#1a4a3e" opacity="0.4"/>
<g fill="#2a6a5a" opacity="0.5"><circle cx="80" cy="60" r="1.6"/><circle cx="120" cy="60" r="1.6"/><circle cx="86" cy="54" r="1.2"/><circle cx="114" cy="54" r="1.2"/></g>
${[[84, 96, 5.6], [116, 96, 5.6], [100, 72, 4.4]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.5}" ry="${r}" fill="#1a3a32"/><ellipse cx="${x}" cy="${y}" rx="${r * 1.3}" ry="${r * 0.86}" fill="url(#ze)"/><ellipse cx="${x}" cy="${y}" rx="${r * 0.22}" ry="${r * 0.7}" fill="#111"/><circle cx="${x - r * 0.4}" cy="${y - r * 0.35}" r="${r * 0.18}" fill="#fff"/>`).join('')}
<path d="M72,84 C78,78 88,78 94,82 M128,84 C122,78 112,78 106,82" fill="none" stroke="#2a6a5a" stroke-width="2.6" stroke-linecap="round"/>
<path d="M98,104 C99,110 100,114 102,116 M95,118 l3,1 M105,118 l-3,1" fill="none" stroke="#2a6a5a" stroke-width="1.1" stroke-linecap="round"/>
<path d="M80,124 C88,128 112,128 120,124 C116,138 84,138 80,124Z" fill="#2a1014"/><path d="M82,124.6 C90,128.4 110,128.4 118,124.6 C116,129 84,129 82,124.6Z" fill="#f4f0e0"/>
<path d="M80,124 C88,128 112,128 120,124" fill="none" stroke="#1a4a3e" stroke-width="1.2" stroke-linecap="round"/><path d="M80,124 c-2,-1 -3,-2.6 -3.4,-4 M120,124 c2,-1 3,-2.6 3.4,-4" fill="none" stroke="#2a6a5a" stroke-width="0.9"/>`;
  }

  // ---------- Bild zusammensetzen ----------
  function build(P) {
    const [back, front] = HAIR[P.style](P);
    const ex = (P.extras || []).map(e => EXTRA[e](P)).join('');
    const pre = (P.extras || []).includes('glasses') ? ex.replace(EXTRA.glasses(P), '') : ex;
    return defs(P) + back + neck(P) + OUTFIT[P.outfit](P) + face(P) + beard(P) + brows(P) + eyes(P) + nose(P) + mouth(P)
      + (P.beard === 'full' || P.beard === 'mustache' ? beard(P) : '') + front + pre + ((P.extras || []).includes('glasses') ? EXTRA.glasses(P) : '')
      + `<rect width="200" height="230" fill="url(#rm)"/>`;
  }
  const svgDoc = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 230" width="400" height="460">${inner}</svg>`;

  // Animationsdaten: Augenmitte, Lidfarbe, Mundmitte
  function spec(who, seed) {
    if (who === 'oruneth') return { eyes: [[85.5, 95, 10, 4.6], [114.5, 95, 10, 4.6]], lid: '#c4cff0', lash: '#3a3468', mouth: [100, 130.4, 9], inner: '#2a1a40', bob: 0.8 };
    if (who === 'ottavan') return { eyes: [[84, 96, 8.4, 5.6], [116, 96, 8.4, 5.6], [100, 72, 6.6, 4.4]], lid: '#5cb09a', lash: '#1a4a3e', mouth: [100, 127, 17], inner: '#2a1014', bob: 1.1 };
    const P = who === 'kit' ? kit(seed) : FIG[who];
    const ey = 94 + (P.eyeY || 0), M = P.mouth || {};
    const sk = P.skin[1];
    return { eyes: [-1, 1].map(s => { const g = eyeGeo(P, s); return [(g.xo + g.xi) / 2, ey - 0.6, Math.abs(g.xo - g.xi) / 2 + 1, g.up * 0.8 + 1.2]; }), lid: sk, lash: P.lash || '#2a1a14',
      mouth: [100, (M.y || 129) + 0.6 - (M.smile || 0) * 1.2, (M.w || 11.5) * 0.72], inner: '#3a1416', bob: 1.2, glasses: (P.extras || []).includes('glasses') };
  }
  function svg(who, col, seed) {
    if (who === 'oruneth') return svgDoc(oruneth(col));
    if (who === 'ottavan') return svgDoc(ottavan(col));
    const P = Object.assign({}, who === 'kit' ? kit(seed) : FIG[who], { col: col || '#4da3ff' });
    return svgDoc(build(P));
  }
  ST.Figures = { svg, spec, FIG, has: who => who === 'oruneth' || who === 'ottavan' || who === 'kit' || !!FIG[who] };
})();
