// Ascendis: Glyph Crown – Titelszene: Planet, Mond, Sternenfeld und Nebel auf der Grafikkarte (WebGL)
// Die Oberfläche wird einmal in eine Textur "gebacken"; pro Bild werden nur noch Texturen abgetastet.
// Dadurch dreht sich der Planet stufenlos mit voller Bildrate. Ohne WebGL: 2D-Ersatz.
(function () {
  const S = {
    canvas: null, gl: null, ok: false, failed: false,
    progs: {}, tex: {}, bufs: {}, w: 0, h: 0, dpr: 1,
    t0: 0, introLen: 4.6, started: false, shown: 0,
    par: [0, 0], parT: [0, 0], last: 0,
    shoot: null, nextShoot: 4,
    // Vorspann (nur beim ersten Titelaufruf), Farbe der Heimatwelt, Anflug beim Spielstart
    film: false, filmEnd: 7.6, tint: [0.3, 0.64, 1], tintT: [0.3, 0.64, 1], dive: null, fx: null, fxCtx: null,
  };
  // Zeitplan des Vorspanns in Sekunden: Glyphen zünden um die ferne Welt, dann fährt die Kamera heran
  const FILM = { ring: 1.0, ringFull: 3.4, dollyA: 4.5, dollyB: 6.9 };
  const DIVE_LEN = 1.9;

  // ---------- GLSL-Bausteine ----------
  const NOISE = `
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) {
      vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    const mat3 ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
    float fbm(vec3 p, int oct) {
      float a = 0.5, s = 0.0, n = 0.0;
      for (int i = 0; i < 9; i++) { if (i >= oct) break; s += a * noise(p); n += a; p = ROT * p * 2.03 + 0.17; a *= 0.5; }
      return s / n;
    }`;

  const VS_QUAD = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

  // Oberfläche backen (Equirektangular): mode 0 = Farbe + Wasser-Glanzmaske, mode 1 = Wolken, Städte, Höhe
  const FS_BAKE = `precision highp float;
    uniform vec2 uSize; uniform float uMode;
    ${NOISE}
    void main() {
      vec2 uv = gl_FragCoord.xy / uSize;
      float lon = uv.x * 6.2831853, lat = (uv.y - 0.5) * 3.1415927;
      vec3 q = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
      vec3 w = vec3(fbm(q * 1.3 + 3.1, 4), fbm(q * 1.3 + 7.7, 4), fbm(q * 1.3 + 1.3, 4));
      float e = (fbm(q * 1.55 + (w - 0.5) * 1.6, 8) - 0.5) * 2.3;
      float ridge = 1.0 - abs(2.0 * fbm(q * 5.0 + 11.0, 5) - 1.0);
      float mount = pow(ridge, 4.0) * smoothstep(0.12, 0.42, e);
      float land = smoothstep(0.035, 0.05, e);
      float alt = max(e, 0.0) + mount * 0.35;
      float moist = fbm(q * 2.2 + 21.0, 5);
      float temp = 1.0 - pow(abs(q.y), 1.4) * 1.15 - alt * 0.7 + (fbm(q * 3.0 + 5.0, 3) - 0.5) * 0.35;
      if (uMode < 0.5) {
        vec3 deep = vec3(0.012, 0.045, 0.14), shallow = vec3(0.03, 0.2, 0.32), reef = vec3(0.08, 0.38, 0.45);
        vec3 ocean = mix(deep, shallow, smoothstep(-0.45, 0.0, e));
        ocean = mix(ocean, reef, smoothstep(-0.05, 0.035, e) * 0.6);
        vec3 desert = mix(vec3(0.72, 0.56, 0.36), vec3(0.62, 0.38, 0.22), fbm(q * 9.0, 3));
        vec3 grass = vec3(0.27, 0.4, 0.15), forest = vec3(0.07, 0.22, 0.07), tundra = vec3(0.4, 0.4, 0.33);
        vec3 lowland = mix(desert, grass, smoothstep(0.4, 0.48, moist));
        lowland = mix(lowland, forest, smoothstep(0.48, 0.58, moist));
        lowland = mix(tundra, lowland, smoothstep(0.22, 0.42, temp));
        lowland *= 0.85 + 0.3 * fbm(q * 24.0, 3);
        vec3 rock = mix(vec3(0.36, 0.32, 0.28), vec3(0.52, 0.47, 0.42), ridge);
        vec3 ground = mix(lowland, rock, smoothstep(0.28, 0.62, mount + alt * 0.18));
        ground = mix(ground, vec3(0.93, 0.95, 1.0), smoothstep(0.17, 0.08, temp));
        vec3 sea = mix(ocean, vec3(0.82, 0.88, 0.95), smoothstep(0.05, -0.02, temp + (e + 0.4) * 0.1));
        float iceSea = smoothstep(0.05, -0.02, temp + (e + 0.4) * 0.1);
        vec3 col = mix(sea, ground, land);
        float spec = (1.0 - land) * (1.0 - iceSea);
        gl_FragColor = vec4(col, spec);
      } else {
        vec3 cw = q * vec3(2.0, 3.2, 2.0);
        vec3 warp = vec3(fbm(cw * 1.2 + 31.0, 4), fbm(cw * 1.2 + 47.0, 4), fbm(cw * 1.2 + 13.0, 4));
        float c = fbm(cw + (warp - 0.5) * 2.2, 7);
        float band = 0.5 + 0.5 * cos(q.y * 9.0);
        float cloud = smoothstep(0.47 - band * 0.05, 0.72, c) * 0.95;
        cloud = max(cloud, smoothstep(0.62, 0.78, fbm(q * vec3(6.0, 14.0, 6.0) + 3.0, 5)) * 0.45);
        float cityZone = land * smoothstep(0.32, 0.0, e) * smoothstep(0.18, 0.4, temp) * smoothstep(0.3, 0.45, moist);
        float cl = smoothstep(0.55, 0.85, noise(q * 34.0)) * smoothstep(0.45, 0.7, noise(q * 8.0));
        float spark = step(0.8, hash(floor(q * 300.0))) * smoothstep(0.4, 0.6, noise(q * 12.0));
        float city = clamp(cityZone * (cl * 0.55 + spark * (0.5 + cl)), 0.0, 1.0);
        gl_FragColor = vec4(cloud, city, clamp(alt * 1.4, 0.0, 1.0), 1.0);
      }
    }`;

  // Nebel backen (einmalig)
  const FS_NEB = `precision highp float;
    uniform vec2 uSize;
    ${NOISE}
    void main() {
      vec2 uv = gl_FragCoord.xy / uSize; vec2 p = (uv - 0.5) * vec2(uSize.x / uSize.y, 1.0);
      vec3 q = vec3(p * 2.2, 0.7);
      vec3 w = vec3(fbm(q + 4.0, 4), fbm(q + 9.0, 4), 0.0);
      float n = fbm(q + (w - 0.5) * 1.8, 7);
      float m = fbm(q * 1.7 + 17.0, 5);
      float band = exp(-pow((p.y + p.x * 0.45 - 0.05) * 2.4, 2.0));
      float dust = smoothstep(0.42, 0.78, n) * (0.35 + band);
      vec3 violet = vec3(0.34, 0.16, 0.55), teal = vec3(0.05, 0.3, 0.42), rose = vec3(0.55, 0.16, 0.3);
      vec3 col = mix(violet, teal, smoothstep(0.35, 0.65, m));
      col = mix(col, rose, smoothstep(0.62, 0.8, fbm(q * 2.5 + 2.0, 4)) * 0.6);
      col *= dust * 0.55;
      float dark = smoothstep(0.55, 0.75, fbm(q * 3.0 + 40.0, 5)) * band;
      col *= 1.0 - dark * 0.7;
      col += vec3(0.02, 0.025, 0.05) * band;
      gl_FragColor = vec4(min(col * 4.0, 1.0), 1.0); // vierfach gespeichert: feinere Abstufung dunkler Töne
    }`;

  // Hintergrund pro Bild: Nebel, Sonnenschein, Sternschnuppe, Vignette
  const FS_BG = `precision highp float;
    uniform vec2 uRes; uniform sampler2D uNeb; uniform vec2 uPar; uniform vec2 uSun; uniform float uSunI; uniform float uFade;
    uniform vec4 uShoot; uniform float uShootA;
    void main() {
      vec2 uv = gl_FragCoord.xy / uRes;
      vec3 col = vec3(0.008, 0.012, 0.028);
      col += texture2D(uNeb, clamp(uv * 0.96 + 0.02 + uPar * 0.006, 0.0, 1.0)).rgb * 0.25 * uFade;
      vec2 sp = (gl_FragCoord.xy - uSun) / uRes.y;
      float sd = length(sp);
      col += vec3(1.0, 0.78, 0.55) * 0.22 * exp(-sd * 3.2) * uSunI;
      col += vec3(1.0, 0.9, 0.8) * 0.5 * exp(-sd * 9.0) * uSunI;
      if (uShootA > 0.0) {
        vec2 a = uShoot.xy, b = uShoot.zw, pa = gl_FragCoord.xy - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        float d = length(pa - ba * h);
        col += vec3(0.75, 0.85, 1.0) * exp(-d * d / (2.0 * uRes.y / 900.0)) * h * h * uShootA;
      }
      float v = smoothstep(1.25, 0.35, length((uv - 0.5) * vec2(1.25, 1.0)));
      col *= mix(0.55, 1.0, v);
      col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // Dithering gegen Farbstufen
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Sterne als Punkte mit Funkeln und Tiefenstaffelung
  const VS_STAR = `attribute vec4 aS; attribute vec4 aC;
    uniform vec2 uPar; uniform float uT; uniform float uDpr; uniform float uFade;
    varying vec3 vC; varying float vB; varying float vBig;
    void main() {
      vec2 p = fract(aS.xy + uPar * aS.z * 0.018 + vec2(uT * 0.0012 * aS.z, uT * 0.0004 * aS.z));
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
      float tw = 0.7 + 0.3 * sin(uT * (0.6 + aC.w * 2.2) + aC.w * 40.0);
      vBig = step(2.2, aS.w);
      gl_PointSize = aS.w * uDpr * (1.0 + vBig * 2.2);
      vC = aC.rgb; vB = tw * uFade * (0.35 + aS.z * 0.65);
    }`;
  const FS_STAR = `precision mediump float;
    varying vec3 vC; varying float vB; varying float vBig;
    void main() {
      vec2 c = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(c, c);
      float core = exp(-r2 * (vBig > 0.5 ? 22.0 : 4.5));
      float spikes = vBig * (exp(-abs(c.x) * 26.0) + exp(-abs(c.y) * 26.0)) * (1.0 - sqrt(min(r2, 1.0))) * 0.55;
      float a = (core + spikes) * vB;
      gl_FragColor = vec4(vC * a, 0.0);
    }`;

  // Planet: Kugel im Bildschirmraum, Textur drehen, Licht, Wolken, Städte, Atmosphäre
  const VS_BODY = `attribute vec2 a; uniform vec2 uC; uniform float uR; uniform vec2 uRes; uniform float uPad;
    void main() { vec2 px = uC + a * uR * uPad; gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS_PLANET = `precision highp float;
    uniform vec2 uC; uniform float uR; uniform vec3 uL; uniform float uRot; uniform float uCRot; uniform float uTilt; uniform float uAlpha; uniform vec3 uTint;
    uniform sampler2D uSurf; uniform sampler2D uAux; uniform vec2 uTexel;
    vec2 sph(vec3 q) { return vec2(fract(atan(q.z, q.x) / 6.2831853), asin(clamp(q.y, -1.0, 1.0)) / 3.1415927 + 0.5); }
    void main() {
      vec2 p = (gl_FragCoord.xy - uC) / uR;
      float d2 = dot(p, p), d = sqrt(d2);
      vec3 L = normalize(uL);
      float aa = 1.4 / uR;
      // Lichthof außerhalb der Kugel
      vec2 pd = p / max(d, 1e-4);
      float limbLit = clamp(dot(vec3(pd, 0.0), L) + 0.3, 0.0, 1.3);
      float back = pow(max(0.0, -L.z), 2.0) * 0.9;
      float g = max(d - 1.0, 0.0);
      float halo = (exp(-g * 11.0) * 0.55 + exp(-g * 38.0) * 0.6) * (limbLit + back * 0.7);
      vec3 haloC = mix(vec3(1.0, 0.55, 0.3), vec3(0.32, 0.58, 1.0), clamp(limbLit * 1.4 - back * 0.3, 0.0, 1.0));
      haloC = mix(haloC, uTint, 0.45 * clamp(limbLit, 0.0, 1.0));
      vec3 glow = haloC * halo;
      vec3 col = vec3(0.0); float m = 0.0;
      if (d < 1.0) {
        vec3 n = vec3(p, sqrt(1.0 - d2));
        float ct = cos(uTilt), st = sin(uTilt), cr = cos(uRot), sr = sin(uRot);
        vec3 q = vec3(n.x * ct - n.y * st, n.x * st + n.y * ct, n.z);
        q = vec3(q.x * cr + q.z * sr, q.y, -q.x * sr + q.z * cr);
        vec2 uv = sph(q);
        vec4 s = texture2D(uSurf, uv);
        vec4 ax = texture2D(uAux, uv);
        vec2 cuv = vec2(fract(uv.x + uCRot), uv.y);
        float cl = texture2D(uAux, cuv).r;
        float shadow = texture2D(uAux, cuv + vec2(-0.004, 0.003)).r;
        // Relief aus der Höhenkarte (Nachbartexel)
        float hx = texture2D(uAux, uv + vec2(uTexel.x, 0.0)).b - ax.b;
        float hy = texture2D(uAux, uv + vec2(0.0, uTexel.y)).b - ax.b;
        vec3 tE = normalize(vec3(-q.z, 0.0, q.x) + 1e-5);
        vec3 tN = cross(q, tE);
        vec3 qb = normalize(q - (tE * hx + tN * hy) * 4.5);
        // zurück in die Ansicht drehen
        vec3 nb = vec3(qb.x * cr - qb.z * sr, qb.y, qb.x * sr + qb.z * cr);
        nb = vec3(nb.x * ct + nb.y * st, -nb.x * st + nb.y * ct, nb.z);
        float dif = dot(nb, L), difS = dot(n, L);
        vec3 alb = s.rgb * (1.0 - shadow * 0.5 * smoothstep(-0.1, 0.3, difS));
        vec3 lit = alb * (max(dif, 0.0) * 1.25 + 0.012);
        float term = exp(-pow(difS * 5.0, 2.0)) * step(0.0, difS);
        lit *= mix(vec3(1.0), vec3(1.35, 0.8, 0.55), term * 0.7);
        vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
        float nh = max(dot(n, H), 0.0);
        float wet = s.a * (1.0 - cl);
        lit += vec3(1.0, 0.93, 0.8) * pow(nh, 90.0) * 1.6 * wet * step(0.0, difS);
        lit += vec3(0.35, 0.5, 0.7) * pow(nh, 9.0) * 0.12 * wet * max(difS, 0.0);
        vec3 cloudC = vec3(1.0, 0.99, 0.97) * (max(difS, 0.0) * 1.08 + 0.01);
        cloudC *= mix(vec3(1.0), vec3(1.3, 0.75, 0.5), term * 0.8);
        col = mix(lit, cloudC, cl);
        float night = smoothstep(0.06, -0.18, difS);
        col += mix(vec3(1.0, 0.7, 0.36), uTint, 0.55) * ax.g * night * (1.0 - cl * 0.85) * 1.6;
        float fres = pow(1.0 - n.z, 2.6);
        float atmLit = clamp(difS + 0.25, 0.0, 1.0);
        vec3 atmC = mix(vec3(1.0, 0.5, 0.25), vec3(0.35, 0.62, 1.0), smoothstep(0.0, 0.45, difS + 0.1));
        atmC = mix(atmC, uTint, 0.3 * smoothstep(0.0, 0.45, difS + 0.1));
        col += atmC * fres * (atmLit * 1.3 + back * 0.8);
        col = mix(col, vec3(0.32, 0.5, 0.9) * atmLit, 0.07 * atmLit);
        col = 1.0 - exp(-col * 1.5);
        m = smoothstep(1.0, 1.0 - aa, d);
      }
      vec3 outC = col * m + glow * (1.0 - m);
      outC += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * step(0.004, max(outC.b, m));
      gl_FragColor = vec4(outC * uAlpha, m * uAlpha);
    }`;
  const FS_MOON = `precision highp float;
    uniform vec2 uC; uniform float uR; uniform vec3 uL; uniform float uRot; uniform float uAlpha;
    ${NOISE}
    void main() {
      vec2 p = (gl_FragCoord.xy - uC) / uR;
      float d2 = dot(p, p);
      if (d2 > 1.0) discard;
      vec3 n = vec3(p, sqrt(1.0 - d2));
      float cr = cos(uRot), sr = sin(uRot);
      vec3 q = vec3(n.x * cr + n.z * sr, n.y, -n.x * sr + n.z * cr);
      float h = fbm(q * 2.5 + 7.0, 5);
      float crater = smoothstep(0.62, 0.7, noise(q * 7.0)) - smoothstep(0.7, 0.78, noise(q * 7.0)) * 0.6;
      vec3 alb = mix(vec3(0.33, 0.31, 0.3), vec3(0.62, 0.6, 0.57), h) * (1.0 + crater * 0.25);
      alb = mix(alb, vec3(0.22, 0.21, 0.22), smoothstep(0.55, 0.62, fbm(q * 1.3, 3)) * 0.6);
      float dif = max(dot(n, normalize(uL)), 0.0);
      vec3 col = alb * (dif * 1.2 + 0.015);
      col = 1.0 - exp(-col * 1.5);
      float m = smoothstep(1.0, 1.0 - 1.5 / uR, sqrt(d2));
      gl_FragColor = vec4(col * m * uAlpha, m * uAlpha);
    }`;

  // ---------- WebGL-Hilfen ----------
  function compile(gl, type, src) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  function makeTex(gl, w, h, repeat) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function bake(gl, prog, tex, w, h, uniforms) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.p);
    gl.uniform2f(prog.u.uSize, w, h);
    for (const k in uniforms || {}) gl.uniform1f(prog.u[k], uniforms[k]);
    quad(gl, prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
  }
  function quad(gl, prog) {
    gl.bindBuffer(gl.ARRAY_BUFFER, S.bufs.quad);
    const loc = gl.getAttribLocation(prog.p, 'a');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(loc);
  }

  function initGL() {
    if (S.ok || S.failed) return S.ok;
    try {
      const c = S.canvas;
      const gl = c.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' }) ||
        c.getContext('experimental-webgl');
      if (!gl) throw new Error('kein WebGL');
      S.gl = gl;
      S.bufs.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, S.bufs.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      S.progs.bake = program(gl, VS_QUAD, FS_BAKE);
      S.progs.neb = program(gl, VS_QUAD, FS_NEB);
      S.progs.bg = program(gl, VS_QUAD, FS_BG);
      S.progs.star = program(gl, VS_STAR, FS_STAR);
      S.progs.planet = program(gl, VS_BODY, FS_PLANET);
      S.progs.moon = program(gl, VS_BODY, FS_MOON);
      // Oberfläche: 2048×1024 reicht für eine scharfe, große Darstellung
      const TW = 2048, TH = 1024;
      S.tex.surf = makeTex(gl, TW, TH, true); bake(gl, S.progs.bake, S.tex.surf, TW, TH, { uMode: 0 });
      S.tex.aux = makeTex(gl, TW, TH, true); bake(gl, S.progs.bake, S.tex.aux, TW, TH, { uMode: 1 });
      S.texel = [1 / TW, 1 / TH];
      S.tex.neb = makeTex(gl, 1280, 720, false); bake(gl, S.progs.neb, S.tex.neb, 1280, 720);
      // Sterne
      const N = 2200, st = new Float32Array(N * 8);
      let seed = 1234567;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const tints = [[0.7, 0.8, 1.0], [0.85, 0.9, 1.0], [1, 1, 1], [1, 0.95, 0.85], [1, 0.85, 0.65], [1, 0.75, 0.6]];
      for (let i = 0; i < N; i++) {
        const depth = 0.15 + Math.pow(rnd(), 1.6) * 0.85;
        let size = 0.7 + Math.pow(rnd(), 7) * 2.6 + depth * 0.5;
        const tint = tints[Math.floor(rnd() * tints.length)], br = 0.55 + rnd() * 0.45;
        st.set([rnd(), rnd(), depth, size, tint[0] * br, tint[1] * br, tint[2] * br, rnd()], i * 8);
      }
      S.bufs.stars = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, S.bufs.stars); gl.bufferData(gl.ARRAY_BUFFER, st, gl.STATIC_DRAW);
      S.starCount = N;
      c.addEventListener('webglcontextlost', e => { e.preventDefault(); S.ok = false; S.failed = true; });
      S.ok = true;
    } catch (e) {
      console.info('Titelszene: WebGL nicht verfügbar, nutze 2D-Ersatz (' + e.message + ')');
      S.failed = true; S.ok = false;
    }
    return S.ok;
  }

  function resize() {
    const c = S.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    const maxPx = 3840 * 2160;
    let k = 1; if (w * h > maxPx) k = Math.sqrt(maxPx / (w * h));
    w = Math.round(w * k); h = Math.round(h * k);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    S.w = w; S.h = h; S.dpr = dpr * k;
  }

  const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Lage des Planeten: breite Fenster rechts neben der Karte, schmale dahinter und gedimmt
  function layout() {
    const cssW = window.innerWidth, cssH = window.innerHeight, k = S.w / cssW;
    const wide = cssW >= 1100;
    const card = document.querySelector('#title .title-card');
    const cardRight = card ? card.getBoundingClientRect().right : cssW * 0.5;
    let R, cx, cy;
    if (wide) {
      R = Math.min(cssH * 0.37, cssW * 0.23);
      cx = Math.max(cssW * 0.69, cardRight + R * 0.78);
      cy = cssH * 0.5;
    } else {
      R = Math.min(cssH, cssW) * 0.42; cx = cssW * 0.5; cy = cssH * 0.42;
    }
    return { R: R * k, cx: cx * k, cy: (cssH - cy) * k, alpha: wide ? 1 : 0.45 };
  }

  // ---------- pro Bild ----------
  function frame(now) {
    const c = S.canvas;
    if (!c || !c.isConnected) return;
    if (!S.ok) { if (S.failed) return fallback(now); if (!initGL()) return fallback(now); }
    if (!S.started) { S.t0 = now; S.started = true; }
    // Vorspann erst starten, wenn die Oberfläche gebacken ist: Bild, Schrift und Uhr laufen dann gleich
    // Vor dem ersten Klick (Startbildschirm) nur die Oberfläche backen, noch nichts zeigen
    if (S.gate) return;
    if (S.filmPending) { S.filmPending = false; S.t0 = now = performance.now(); startFilm(); }
    const gl = S.gl;
    resize();
    // S.hold / S.dive.p: feste Zeit bzw. feste Anflugstufe für Bildschirmfotos (tools/title-shots.js)
    const t = S.hold != null ? S.hold : (now - S.t0) / 1000;
    const dt = Math.min(0.1, (now - (S.last || now)) / 1000); S.last = now;
    // Mausparallaxe weich nachführen
    const f = 1 - Math.exp(-dt * 3);
    S.par[0] += (S.parT[0] - S.par[0]) * f; S.par[1] += (S.parT[1] - S.par[1]) * f;
    if (S.film && t > S.filmEnd + 0.6) endFilm();
    const it = t / S.introLen;
    // Kamerafahrt: im Vorspann klein und mittig, danach an den gewohnten Platz
    const dk = S.film ? smooth(FILM.dollyA, FILM.dollyB, t) : 1;
    // Anflug: die Kamera stürzt auf die Welt zu
    const dv = S.dive ? (S.dive.p != null ? S.dive.p : Math.min(1, (now - S.dive.t0) / 1000 / DIVE_LEN)) : 0;
    for (let i = 0; i < 3; i++) S.tint[i] += (S.tintT[i] - S.tint[i]) * (1 - Math.exp(-dt * 4));
    const fade = smooth(0, 0.35, it);
    // Sonnenaufgang: das Licht wandert von hinter dem Planeten nach vorn
    const sweep = (1 - ease(it * 1.05)) * -2.3;
    const L0 = [-0.62, 0.44, 0.65];
    const cs = Math.cos(sweep), sn = Math.sin(sweep);
    const L = [L0[0] * cs + L0[2] * sn, L0[1], -L0[0] * sn + L0[2] * cs];
    const lay = layout();
    // Planet gleitet weich zur Seite, wenn sich die Menübreite ändert
    if (S.cx == null || Math.abs(S.cx - lay.cx) > S.w) S.cx = lay.cx; else S.cx += (lay.cx - S.cx) * (1 - Math.exp(-dt * 4));
    lay.cx = S.cx;
    const fly = Math.pow(dv, 2.4);
    const R = lay.R * (0.93 + 0.07 * ease(it)) * (0.2 + 0.8 * dk) * (1 + fly * 4.5);
    const mid = smooth(0, 0.7, dv);
    const pc = [lay.cx * dk + S.w * 0.5 * (1 - dk), lay.cy * dk + S.h * 0.56 * (1 - dk)];
    pc[0] += (S.w * 0.5 - pc[0]) * mid; pc[1] += (S.h * 0.5 - pc[1]) * mid;
    pc[0] -= S.par[0] * 16 * S.dpr; pc[1] += S.par[1] * 10 * S.dpr;
    S.pc = pc; S.R = R;

    gl.viewport(0, 0, S.w, S.h);
    gl.disable(gl.BLEND);
    // Hintergrund
    const bg = S.progs.bg; gl.useProgram(bg.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex.neb); gl.uniform1i(bg.u.uNeb, 0);
    gl.uniform2f(bg.u.uRes, S.w, S.h); gl.uniform2f(bg.u.uPar, -S.par[0], S.par[1]);
    gl.uniform2f(bg.u.uSun, -0.04 * S.w, S.h * 1.02); gl.uniform1f(bg.u.uSunI, smooth(0.25, 0.9, it));
    gl.uniform1f(bg.u.uFade, fade);
    // gelegentliche Sternschnuppe
    if (t > S.nextShoot && !S.shoot) {
      const x = (0.15 + Math.random() * 0.7) * S.w, y = (0.55 + Math.random() * 0.4) * S.h, ang = Math.PI * (1.08 + Math.random() * 0.2), len = S.h * (0.18 + Math.random() * 0.15);
      S.shoot = { t: t, x, y, dx: Math.cos(ang) * len, dy: Math.sin(ang) * len * 0.6, dur: 0.9 };
    }
    let shootA = 0;
    if (S.shoot) {
      const k = (t - S.shoot.t) / S.shoot.dur;
      if (k >= 1) { S.shoot = null; S.nextShoot = t + 6 + Math.random() * 9; }
      else {
        const head = ease(k), tail = Math.max(0, head - 0.35);
        const s0 = S.shoot;
        gl.uniform4f(bg.u.uShoot, s0.x + s0.dx * tail, s0.y + s0.dy * tail, s0.x + s0.dx * head, s0.y + s0.dy * head);
        shootA = Math.sin(k * Math.PI) * 0.9;
      }
    }
    gl.uniform1f(bg.u.uShootA, shootA);
    quad(gl, bg);

    // Sterne (additiv)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const sp = S.progs.star; gl.useProgram(sp.p);
    const drift = (1 - dk) * 6 + fly * 30;
    gl.uniform2f(sp.u.uPar, -S.par[0] - drift, S.par[1] + drift * 0.25); gl.uniform1f(sp.u.uT, t); gl.uniform1f(sp.u.uDpr, S.dpr); gl.uniform1f(sp.u.uFade, smooth(0, 0.3, it));
    gl.bindBuffer(gl.ARRAY_BUFFER, S.bufs.stars);
    const la = gl.getAttribLocation(sp.p, 'aS'), lc = gl.getAttribLocation(sp.p, 'aC');
    gl.enableVertexAttribArray(la); gl.enableVertexAttribArray(lc);
    gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(lc, 4, gl.FLOAT, false, 32, 16);
    gl.drawArrays(gl.POINTS, 0, S.starCount);
    gl.disableVertexAttribArray(la); gl.disableVertexAttribArray(lc);

    // Mond auf geneigter Umlaufbahn: hinter oder vor dem Planeten
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const mAng = 0.9 + t * 0.04;
    const mx = Math.cos(mAng) * 1.55, mz = Math.sin(mAng) * 1.55, my = Math.sin(mAng) * 0.5;
    const mScale = 1 + mz * 0.06;
    const moon = { c: [pc[0] + mx * R - S.par[0] * 8 * S.dpr * mz, pc[1] + my * R], r: R * 0.14 * mScale };
    const moonAlpha = smooth(0.25, 0.6, it) * lay.alpha;
    if (mz < 0) drawMoon(gl, moon, L, t, moonAlpha);
    drawPlanet(gl, pc, R, L, t, smooth(0.02, 0.3, it) * lay.alpha);
    if (mz >= 0) drawMoon(gl, moon, L, t, moonAlpha);
    drawFx(t, dv);
  }

  // ---------- Zweite Ebene (2D): Glyphenring im Vorspann, Lichtstreifen beim Anflug ----------
  function fxCanvas() {
    if (!S.fx) { S.fx = document.createElement('canvas'); S.fx.id = 'title-fx'; S.fxCtx = S.fx.getContext('2d'); }
    const root = document.getElementById('title');
    if (root && S.fx.parentNode !== root) root.appendChild(S.fx);
    if (S.fx.width !== S.w || S.fx.height !== S.h) { S.fx.width = S.w; S.fx.height = S.h; }
    return S.fxCtx;
  }
  // Kantige Glyphe wie auf den Steinen der Ithraner (jede Saat anders)
  function glyph(ctx, x, y, s, a, seed) {
    let k = seed * 9301 + 49297;
    const r = () => { k = (k * 9301 + 49297) % 233280; return k / 233280; };
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a; ctx.lineWidth = Math.max(1, s * 0.2); ctx.lineCap = 'round';
    ctx.beginPath(); const a0 = r() * 6.283; ctx.arc(0, 0, s, a0, a0 + 3.4); ctx.stroke();
    for (let i = 0; i < 3; i++) { const b0 = r() * 6.283, b1 = b0 + 1 + r() * 2, q = r(); ctx.beginPath(); ctx.moveTo(Math.cos(b0) * s * q, Math.sin(b0) * s * q); ctx.lineTo(Math.cos(b1) * s, Math.sin(b1) * s); ctx.stroke(); }
    ctx.restore();
  }
  function drawFx(t, dv) {
    const ring = S.film && t < FILM.dollyB + 0.4, streak = dv > 0;
    if (!ring && !streak) { if (S.fx && S.fxUsed) { S.fxCtx.clearRect(0, 0, S.fx.width, S.fx.height); S.fxUsed = false; } return; }
    const ctx = fxCanvas(); S.fxUsed = true;
    ctx.clearRect(0, 0, S.w, S.h);
    const cx = S.pc[0], cy = S.h - S.pc[1];
    if (ring) {
      // Krone aus 24 Glyphen: zünden nacheinander, leuchten auf, weiten sich beim Heranfahren und verblassen
      const N = 24, open = smooth(FILM.dollyA, FILM.dollyB, t), rad = S.R * (1.75 + open * 1.6), spin = t * 0.05;
      const pulse = smooth(FILM.ringFull, FILM.ringFull + 0.3, t) * (1 - smooth(FILM.ringFull + 0.3, FILM.ringFull + 1.4, t));
      ctx.strokeStyle = '#ffd98a'; ctx.shadowColor = 'rgba(255,200,110,0.9)'; ctx.shadowBlur = 12 * S.dpr;
      for (let i = 0; i < N; i++) {
        const on = smooth(FILM.ring + i * 0.09, FILM.ring + i * 0.09 + 0.35, t);
        const a = on * (0.75 + 0.25 * Math.sin(t * 2.4 + i) + pulse * 0.6) * (1 - open);
        if (a <= 0.01) continue;
        const ang = -Math.PI / 2 + i / N * 6.283 + spin;
        glyph(ctx, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, (5 + (i % 3)) * S.dpr * (1 + pulse * 0.25), Math.min(1, a), 300 + i);
      }
      // feiner Kreis, der die Glyphen verbindet
      const ca = smooth(FILM.ringFull - 0.4, FILM.ringFull + 0.2, t) * (1 - open) * (0.35 + pulse * 0.5);
      if (ca > 0.01) { ctx.globalAlpha = ca; ctx.lineWidth = 1.2 * S.dpr; ctx.beginPath(); ctx.arc(cx, cy, rad * 0.86, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.shadowBlur = 0;
    }
    if (streak) {
      // Sterne ziehen zu Lichtstreifen aus, je näher die Welt kommt
      const k = Math.pow(dv, 1.6), n = 140;
      let seed = 77;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const ang = rnd() * 6.283, r0 = (0.15 + rnd() * 0.9) * Math.max(S.w, S.h) * 0.6, sp = 0.4 + rnd();
        const r1 = r0 * (1 + k * 1.8 * sp), r2 = r1 + k * k * S.h * 0.5 * sp;
        ctx.strokeStyle = `rgba(${200 + rnd() * 55 | 0},${215 + rnd() * 40 | 0},255,${Math.min(1, k * 1.4) * (0.35 + rnd() * 0.6)})`;
        ctx.lineWidth = (0.8 + rnd() * 1.6) * S.dpr;
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2); ctx.stroke();
      }
    }
  }

  // ---------- Vorspann steuern ----------
  function endFilm() {
    if (!S.film) return;
    S.film = false;
    const root = document.getElementById('title'); if (!root) return;
    root.classList.remove('film');
    const f = root.querySelector('.film-layer'); if (f) f.remove();
  }
  // Klick oder Taste: sofort zum Menü (Kamera springt ans Ende der Fahrt)
  function skip() {
    if (!S.film) return;
    S.filmPending = false;
    S.t0 = performance.now() - (S.filmEnd + 1) * 1000;
    const root = document.getElementById('title');
    endFilm();
    if (root) { root.classList.remove('enter', 'intro'); void root.offsetWidth; root.classList.add('enter'); }
  }
  // Farbe des Volkes auf die Heimatwelt legen (Lichthof, Stadtlichter, Atmosphäre)
  function tint(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); if (!m) return;
    S.tintT = [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
  }
  // Anflug auf die Heimat: Karte fliegt weg, Kamera stürzt auf die Welt, Lichtblitz; danach startet das Spiel
  function dive() {
    const root = document.getElementById('title');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!root || !S.canvas || !S.canvas.isConnected || reduce || S.dive) return Promise.resolve();
    endFilm();
    S.dive = { t0: performance.now() };
    root.classList.add('dive');
    let fl = document.getElementById('dive-flash');
    if (!fl) { fl = document.createElement('div'); fl.id = 'dive-flash'; document.body.appendChild(fl); }
    fl.className = 'on';
    if (ST.Audio) ST.Audio.jingle('ascend', true);
    return new Promise(res => setTimeout(() => {
      S.dive = null; root.classList.remove('dive');
      // Blitz klingt über dem Spiel aus
      fl.className = 'off'; setTimeout(() => fl.remove(), 1200);
      res();
    }, DIVE_LEN * 1000));
  }

  function drawPlanet(gl, c, R, L, t, alpha) {
    const p = S.progs.planet; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.tex.surf); gl.uniform1i(p.u.uSurf, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.tex.aux); gl.uniform1i(p.u.uAux, 1);
    gl.uniform2f(p.u.uRes, S.w, S.h); gl.uniform2f(p.u.uC, c[0], c[1]); gl.uniform1f(p.u.uR, R); gl.uniform1f(p.u.uPad, 1.45);
    gl.uniform3f(p.u.uL, L[0], L[1], L[2]);
    gl.uniform1f(p.u.uRot, 2.4 + t * (Math.PI * 2 / 150));
    gl.uniform1f(p.u.uCRot, t * 0.0011);
    gl.uniform1f(p.u.uTilt, 0.38);
    gl.uniform1f(p.u.uAlpha, alpha);
    gl.uniform3f(p.u.uTint, S.tint[0], S.tint[1], S.tint[2]);
    gl.uniform2f(p.u.uTexel, S.texel[0], S.texel[1]);
    quad(gl, p);
    gl.activeTexture(gl.TEXTURE0);
  }
  function drawMoon(gl, m, L, t, alpha) {
    if (alpha <= 0) return;
    const p = S.progs.moon; gl.useProgram(p.p);
    gl.uniform2f(p.u.uRes, S.w, S.h); gl.uniform2f(p.u.uC, m.c[0], m.c[1]); gl.uniform1f(p.u.uR, m.r); gl.uniform1f(p.u.uPad, 1.05);
    gl.uniform3f(p.u.uL, L[0], L[1], L[2]); gl.uniform1f(p.u.uRot, t * 0.02); gl.uniform1f(p.u.uAlpha, alpha);
    quad(gl, p);
  }

  // 2D-Ersatz ohne WebGL: alter Planet, aber stufenlos gedreht
  const FALLBACK_PLANET = { id: 9001, seed: 4242, type: 'terran', owner: 0, pop: 12 };
  function fallback(now) {
    const c = S.canvas; if (!c.isConnected) return;
    if (S.filmPending) { S.filmPending = false; endFilm(); }
    if (!S.ctx2d) { S.ctx2d = c.getContext('2d'); }
    if (!S.ctx2d) return;
    resize();
    const ctx = S.ctx2d, lay = layout();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04060d'; ctx.fillRect(0, 0, S.w, S.h);
    ctx.globalAlpha = lay.alpha;
    ST.PlanetGfx.draw(ctx, lay.cx, S.h - lay.cy, lay.R, FALLBACK_PLANET, now / 1000, { dpr: 1, spin: 1.2, steps: 20000 });
    ctx.globalAlpha = 1;
    ST.PlanetGfx.pump(8);
  }

  // Leinwand einhängen (bleibt über mehrere Titelaufrufe erhalten, Texturen werden nur einmal gebacken)
  function mount(root) {
    if (!S.canvas) {
      S.canvas = document.createElement('canvas');
      S.canvas.id = 'title-bg';
      window.addEventListener('pointermove', e => {
        S.parT[0] = (e.clientX / window.innerWidth - 0.5) * 2;
        S.parT[1] = (e.clientY / window.innerHeight - 0.5) * 2;
      }, { passive: true });
    }
    root.prepend(S.canvas);
    // Beim ersten Mal das ganze Intro, danach nur ein kurzes Einblenden
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    S.started = true; S.last = 0;
    const first = S.shown++ === 0 && !reduce;
    S.film = first; S.introLen = first ? FILM.dollyB : 4.6;
    S.t0 = performance.now() - (first ? 0 : S.introLen * 0.72 * 1000);
    S.nextShoot = first ? 9 : 5;
    root.classList.toggle('film', first);
    S.filmPending = first;
    if (first) openGate(root);
    return first;
  }
  // Startbildschirm: Browser erlauben Ton erst nach einem Klick. Erst mit diesem Klick beginnen Vorspann und Titelmusik
  // gemeinsam (die Musik startet main.js beim ersten Klick); bis dahin backt die Grafikkarte schon die Oberfläche
  function openGate(root) {
    S.gate = true;
    const g = document.createElement('div'); g.className = 'film-gate';
    g.innerHTML = `<div class="gate-ring"><i></i></div><b>${ST.T('tmClickStart')}</b><small>${ST.T('tmClickStartSub')}</small>`;
    root.appendChild(g);
    const open = e => {
      if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      window.removeEventListener('pointerdown', open, true); window.removeEventListener('keydown', open, true);
      S.gate = false;
      g.classList.add('out'); setTimeout(() => g.remove(), 700);
      // Erst ab dem nächsten Klick überspringt ein Klick den Vorspann
      setTimeout(() => armSkip(), 0);
    };
    window.addEventListener('pointerdown', open, true); window.addEventListener('keydown', open, true);
  }
  function armSkip() {
    {
      const go = e => { if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return; skip(); window.removeEventListener('pointerdown', go, true); window.removeEventListener('keydown', go, true); };
      window.addEventListener('pointerdown', go, true); window.addEventListener('keydown', go, true);
    }
  }
  // Breitbild-Balken, Titelschrift unter der Glyphenkrone, leiser Hinweis zum Überspringen; Karte neu einblenden (Zeitplan ab jetzt)
  function startFilm() {
    const root = document.getElementById('title'); if (!root || !S.film) return;
    {
      const f = document.createElement('div'); f.className = 'film-layer'; f.setAttribute('aria-hidden', 'true');
      f.innerHTML = `<i class="bar top"></i><i class="bar bot"></i><div class="film-logo"><b>${'ASCENDIS'.split('').map((c, i) => `<em style="--i:${i}">${c}</em>`).join('')}</b><span>GLYPH CROWN</span></div><small class="film-skip">${ST.T('tmSkip')}</small>`;
      root.appendChild(f);
      root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter');
    }
  }

  ST.TitleScene = { mount, frame, S, skip, tint, dive, film: () => S.film, gated: () => !!S.gate };
})();
