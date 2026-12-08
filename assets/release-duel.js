/* Релиз и антирелиз на странице музыки.
   Две сцены в одном блоке: релиз — голубой снежный шторм, антирелиз — чёрно-красная гроза.
   «Антирелиз» сжигает сцену огнём, «Вернуться к релизу» — замораживает обратно.
   Фон, обложка и подсветка вокруг неё рисуются в WebGL; текст и кнопки — обычный HTML поверх,
   поэтому кнопки «Слушать» работают с общим плеером (data-track-index / data-track-play).
   Без WebGL или при «уменьшении движения» сцены просто сменяют друг друга. */
(() => {
  'use strict';
  const stage = document.querySelector('[data-duel]');
  if (!stage) return;
  const glCanvas = stage.querySelector('[data-duel-gl]');
  const fx = stage.querySelector('[data-duel-fx]');
  const fxc = fx.getContext('2d');
  const scenes = { release: stage.querySelector('[data-scene="release"]'), anti: stage.querySelector('[data-scene="anti"]') };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DURATION = 2300, T0 = -0.06, T1 = 1.28;
  let current = location.hash === `#${scenes.anti.id}` ? 'anti' : 'release';
  let busy = false, W = 0, H = 0, DPR = 1, ready = false, visible = true;
  const images = {}, textures = {}, sceneCanvases = {};

  /* ---------- шум ---------- */
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------- раскладка: высота блока по самой высокой сцене ---------- */
  const rectOf = (el) => { const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; };
  function fitStage() {
    Object.values(scenes).forEach((s) => { s.style.position = 'relative'; s.style.visibility = 'hidden'; s.style.display = 'grid'; });
    const content = Math.max(...Object.values(scenes).map((s) => s.offsetHeight));
    Object.values(scenes).forEach((s) => { s.style.position = ''; s.style.visibility = ''; s.style.display = ''; });
    const wide = stage.clientWidth >= 900;
    stage.style.height = `${Math.ceil(Math.max(content, wide ? stage.clientWidth * 9 / 16 * .86 : 0))}px`;
  }

  /* ---------- картинка сцены: фон, подсветка обложки, обложка ---------- */
  function drawFit(c, img, w, h, blur) {
    const sc = Math.max(w / img.width, h / img.height);
    if (blur) c.filter = `blur(${blur}px)`;
    c.drawImage(img, (w - img.width * sc) / 2, (h - img.height * sc) / 2, img.width * sc, img.height * sc);
    c.filter = 'none';
  }
  function drawAmbilight(c, img, r) {          // края обложки продолжаются наружу и мягко гаснут
    const pad = r.w * .42, size = r.w + pad * 2;
    const t = document.createElement('canvas'); t.width = Math.ceil(size * DPR); t.height = Math.ceil(size * DPR);
    const tc = t.getContext('2d'); tc.scale(DPR, DPR);
    tc.filter = `blur(${Math.round(r.w * .085)}px) saturate(1.7) brightness(1.15)`;
    const big = r.w * 1.3; tc.drawImage(img, (size - big) / 2, (size - big) / 2, big, big);
    tc.filter = 'none'; tc.globalCompositeOperation = 'destination-in';
    const g = tc.createRadialGradient(size / 2, size / 2, r.w * .42, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    tc.fillStyle = g; tc.fillRect(0, 0, size, size);
    c.save(); c.globalAlpha = .55; c.drawImage(t, r.x - pad, r.y - pad, size, size); c.restore();
  }
  function paintScene(name) {
    const scene = scenes[name];
    const cv = document.createElement('canvas'); cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const c = cv.getContext('2d'); c.scale(DPR, DPR);
    drawFit(c, W < 700 ? images[`${name}BgTall`] : images[`${name}Bg`], W, H, 1.5);
    c.fillStyle = name === 'anti' ? 'rgba(4,2,3,.28)' : 'rgba(3,8,16,.22)'; c.fillRect(0, 0, W, H);
    const copy = rectOf(scene.querySelector('.duel-copy'));
    const g = c.createRadialGradient(copy.x + copy.w * .45, copy.y + copy.h * .5, copy.w * .2, copy.x + copy.w * .45, copy.y + copy.h * .5, copy.w * 1.05);
    g.addColorStop(0, name === 'anti' ? 'rgba(0,0,0,.6)' : 'rgba(1,6,14,.58)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);                                // тень под текстом, чтобы он читался
    const r = rectOf(scene.querySelector('[data-cover-slot]'));
    drawAmbilight(c, images[`${name}Cover`], r);
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 22; c.fillStyle = '#000'; c.fillRect(r.x, r.y, r.w, r.h); c.restore();
    c.drawImage(images[`${name}Cover`], r.x, r.y, r.w, r.h);
    return cv;
  }

  /* ---------- WebGL: огонь, лёд, туман, молнии ---------- */
  const gl = glCanvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  let prog = null;
  const U = {};
  const FRAG = `precision highp float; varying vec2 vUv;
  uniform sampler2D uA, uB; uniform float uT, uAspect, uMode, uTime, uMaxD, uRelA, uRelB, uFlash, uFlashR; uniform vec4 uCoverR, uCoverA; uniform vec2 uOrigin;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= .5; } return v; }
  void main(){
    vec2 uv = vUv; vec2 q = vec2(uv.x * uAspect, uv.y);
    vec3 A = texture2D(uA, uv).rgb, B = texture2D(uB, uv).rgb;
    float d = length((uv - uOrigin) * vec2(uAspect, 1.)) / uMaxD;
    float n = fbm(q * 3.4 + uMode * 11.3);
    float v = d * .8 + n * .3 + fbm(q * 17. + vec2(0., uTime * .7)) * .06;
    float f = uT; vec3 col = A; float m = 0.;
    if (uMode < .5) {                                   // огонь
      float charZ = smoothstep(f + .09, f + .01, v);
      col = mix(col, col * vec3(.42, .24, .13), charZ * .85);
      col = mix(col, vec3(.05, .025, .015), smoothstep(f + .03, f + .004, v));
      float edge = 1. - smoothstep(0., .02, abs(v - f));
      vec3 glow = mix(vec3(1., .3, .04), vec3(1., .86, .45), edge * edge) * (.75 + .25 * noise(q * 22. + uTime * 4.));
      float burnt = smoothstep(f, f - .008, v); m = burnt;
      vec3 b = B + vec3(1., .2, .05) * smoothstep(f - .14, f, v) * burnt * .45 * (.5 + .5 * noise(q * 30. + uTime * 3.));
      col = mix(col, b, burnt) + glow * edge * 1.5;
    } else {                                            // лёд
      float cryst = .55 * fbm(q * 38.) + .45 * noise(q * 95.);
      col = mix(col, vec3(.74, .87, 1.) * (.55 + .45 * cryst), smoothstep(f + .13, f + .005, v) * .72);
      float edge = 1. - smoothstep(0., .022, abs(v - f));
      float done = smoothstep(f, f - .008, v); m = done;
      col = mix(col, B + vec3(.55, .78, 1.) * smoothstep(f - .12, f, v) * done * .3 * cryst, done) + vec3(.82, .94, 1.) * edge * 1.15;
    }
    float rel = mix(uRelA, uRelB, m);
    float ed = min(min(q.x, uAspect - q.x), min(uv.y, 1. - uv.y));
    float fog = fbm(q * 2.1 + vec2(uTime * .022, -uTime * .009)) * fbm(q * 1.2 - vec2(uTime * .012, uTime * .004));
    float fogW = .14 + (1. - smoothstep(0., .3, ed)) * .5;
    col += vec3(.6, .78, .95) * fog * fogW * rel;                                     // релиз: морозная дымка
    col += vec3(.5, .46, .5) * fog * fogW * .6 * (1. - rel);                           // антирелиз: дым грозы
    // обложка не вспыхивает: молния только в небе фона
    vec4 cr = mix(uCoverA, uCoverR, rel);
    vec2 cd = max(abs(uv - cr.xy) - cr.zw, 0.);
    float sky = smoothstep(0., .04, length(cd * vec2(uAspect, 1.)));
    float red = clamp((col.r - max(col.g, col.b) * 1.1) * 3., 0., 1.) * sky;          // вспышка молнии в красных облаках
    col += vec3(1., .16, .12) * red * uFlash * .9 * (1. - rel) + vec3(.35, .06, .06) * uFlash * .12 * (1. - rel);
    float blue = clamp((col.b - max(col.r, col.g) * 1.05) * 3.2, 0., 1.) * sky;        // вспышка в синих облаках метели
    col += vec3(.45, .72, 1.) * blue * uFlashR * .85 * rel + vec3(.1, .16, .26) * uFlashR * .14 * rel;
    gl_FragColor = vec4(col, 1.);
  }`;
  function initGL() {
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uA', 'uB', 'uT', 'uAspect', 'uMode', 'uTime', 'uMaxD', 'uOrigin', 'uRelA', 'uRelB', 'uFlash', 'uFlashR', 'uCoverR', 'uCoverA'].forEach((k) => { U[k] = gl.getUniformLocation(prog, k); });
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    return true;
  }
  function upload(name, canvas) {
    textures[name] = textures[name] || gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, textures[name]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, canvas);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  }
  // Молнии: короткая двойная вспышка. В грозе антирелиза — раз в 5–9 секунд, в метели релиза — реже, раз в 7–12.
  function flasher(first, min, spread) {
    let next = performance.now() + first, at = -1e9;
    return (now) => {
      if (now > next) { at = now; next = now + min + Math.random() * spread; }
      const k = (now - at) / 1000;
      return k < 0 || k > .9 ? 0 : Math.max(0, 1 - k / .12) + Math.max(0, .7 - Math.abs(k - .28) / .08) + Math.max(0, .35 * (1 - (k - .3) / .6));
    };
  }
  const flashAnti = flasher(2500, 5000, 4000), flashRelease = flasher(3500, 7000, 5000);
  function render(a, b, t, mode, origin, maxD, now) {
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[a]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures[b]);
    gl.uniform1f(U.uT, t); gl.uniform1f(U.uAspect, W / H); gl.uniform1f(U.uMode, mode);
    gl.uniform1f(U.uTime, now / 1000); gl.uniform1f(U.uMaxD, maxD); gl.uniform2f(U.uOrigin, origin[0], origin[1]);
    gl.uniform1f(U.uRelA, a === 'release' ? 1 : 0); gl.uniform1f(U.uRelB, b === 'release' ? 1 : 0);
    gl.uniform1f(U.uFlash, reduced ? 0 : flashAnti(now)); gl.uniform1f(U.uFlashR, reduced ? 0 : flashRelease(now));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  let ctx2d = null;
  function showIdle(now = performance.now()) {
    if (prog) { render(current, current, -1, 0, [0, 0], 1, now); return; }
    ctx2d = ctx2d || glCanvas.getContext('2d');
    if (ctx2d && sceneCanvases[current]) ctx2d.drawImage(sceneCanvases[current], 0, 0, glCanvas.width, glCanvas.height);
  }

  /* ---------- частицы: снег и снежинки у релиза, угли и искры у антирелиза ---------- */
  let parts = [];
  function makeFlake(kind) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'); c.translate(32, 32); c.lineCap = 'round';
    c.strokeStyle = kind === 1 ? '#f4fbff' : '#dcebfa'; c.lineWidth = kind === 2 ? 2.6 : 1.8;
    c.shadowColor = 'rgba(190,225,255,.8)'; c.shadowBlur = 4;
    for (let arm = 0; arm < 6; arm++) {
      c.save(); c.rotate(arm * Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -27);
      const br = kind === 0 ? [[-9, 6], [-17, 5], [-23, 3]] : kind === 1 ? [[-12, 8], [-20, 5]] : [[-8, 4], [-14, 7], [-20, 5], [-24, 3]];
      for (const [y, l] of br) { c.moveTo(0, y); c.lineTo(-l, y - l * .9); c.moveTo(0, y); c.lineTo(l, y - l * .9); }
      c.stroke(); c.restore();
    }
    return cv;
  }
  const FLAKES = [0, 1, 2].map(makeFlake);
  const count = (k) => parts.reduce((n, p) => n + (p.k === k), 0);
  const addSnow = (y) => parts.push({ k: 'snow', x: Math.random() * W, y: y ?? -6, vx: .15 + Math.random() * .35, vy: .45 + Math.random() * .6, r: .7 + Math.random() * 1.6, life: 1, decay: 0 });
  const addFlake = (y) => parts.push({ k: 'flake', spr: Math.random() * 3 | 0, x: Math.random() * W, y: y ?? -12, vx: .1 + Math.random() * .3, vy: .4 + Math.random() * .55, size: 9 + Math.random() * 11, rot: Math.random() * 6, vr: (Math.random() - .5) * .02, life: 1, decay: 0 });
  function seed() {
    if (reduced) return;
    parts = [];
    if (current === 'release') { for (let i = 0; i < 55; i++) addSnow(Math.random() * H); for (let i = 0; i < 12; i++) addFlake(Math.random() * H); }
  }
  function spawnAmbient() {
    if (busy) return;
    if (current === 'release') {
      if (Math.random() < .45) addSnow();
      if (Math.random() < .08 && count('flake') < 24) addFlake();
    } else {
      if (Math.random() < .25) parts.push({ k: 'ember', x: Math.random() * W, y: H + 4, vx: (Math.random() - .5) * .5, vy: -(.45 + Math.random() * .9), r: .7 + Math.random() * 1.5, life: 1, decay: .003 + Math.random() * .005 });
      if (Math.random() < .2) { const left = Math.random() < .5; parts.push({ k: 'ember', x: left ? Math.random() * W * .06 : W - Math.random() * W * .06, y: H * (.35 + Math.random() * .65), vx: (left ? 1 : -1) * Math.random() * .25, vy: -(.6 + Math.random() * .9), r: .7 + Math.random() * 1.4, life: 1, decay: .0025 + Math.random() * .003 }); }
      if (Math.random() < .05) parts.push({ k: 'spark', x: Math.random() * W, y: H + 4, vx: (Math.random() - .5) * 1.4, vy: -(2.2 + Math.random() * 2.4), r: .9 + Math.random(), life: 1, decay: .012 + Math.random() * .01 });
    }
  }
  function stepParts() {
    fxc.clearRect(0, 0, W, H);
    parts = parts.filter((p) => p.life > 0 && p.y > -80 && p.y < H + 60 && p.x > -40 && p.x < W + 40);
    for (const p of parts) {
      p.life -= p.decay;
      if (p.k === 'flake') {
        p.x += p.vx + Math.sin((p.y + p.x) * .02) * .25; p.y += p.vy; p.rot += p.vr;
        fxc.save(); fxc.globalAlpha = .82 * Math.min(1, p.life); fxc.translate(p.x, p.y); fxc.rotate(p.rot);
        fxc.drawImage(FLAKES[p.spr], -p.size / 2, -p.size / 2, p.size, p.size); fxc.restore(); continue;
      }
      const ox = p.x, oy = p.y;
      p.x += p.vx + Math.sin((p.y + p.x) * .03) * (p.k === 'ember' ? .35 : .15); p.y += p.vy;
      if (p.k === 'spark') {
        p.vy *= .985; fxc.strokeStyle = `rgba(255,${120 + 90 * p.life | 0},60,${p.life})`; fxc.lineWidth = p.r; fxc.shadowColor = '#ff3a00'; fxc.shadowBlur = 10;
        fxc.beginPath(); fxc.moveTo(ox - p.vx * 3, oy - p.vy * 3); fxc.lineTo(p.x, p.y); fxc.stroke(); continue;
      }
      if (p.k === 'smoke') { const g = fxc.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); g.addColorStop(0, `rgba(20,14,12,${p.life * .22})`); g.addColorStop(1, 'rgba(20,14,12,0)'); fxc.fillStyle = g; fxc.shadowBlur = 0; p.r += .35; fxc.beginPath(); fxc.arc(p.x, p.y, p.r, 0, 7); fxc.fill(); continue; }
      if (p.k === 'ember') { p.vy *= .995; fxc.fillStyle = `rgba(255,${90 + 110 * p.life | 0},40,${p.life})`; fxc.shadowColor = '#ff3a00'; fxc.shadowBlur = 8; }
      else if (p.k === 'ash') { fxc.fillStyle = `rgba(40,34,30,${p.life * .8})`; fxc.shadowBlur = 0; }
      else if (p.k === 'glint') { fxc.fillStyle = `rgba(230,248,255,${p.life})`; fxc.shadowColor = '#bfe9ff'; fxc.shadowBlur = 10; }
      else { fxc.fillStyle = `rgba(235,245,255,${.75 * p.life})`; fxc.shadowBlur = 0; }
      fxc.beginPath(); fxc.arc(p.x, p.y, p.r, 0, 7); fxc.fill();
    }
    fxc.shadowBlur = 0;
  }
  function spawnFront(mode, ox, oy, radius) {
    for (let i = 0; i < (mode ? 5 : 4); i++) {
      const a = Math.random() * Math.PI * 2, rr = radius * (.85 + Math.random() * .3);
      const x = ox + Math.cos(a) * rr, y = oy + Math.sin(a) * rr;
      if (x < 0 || y < 0 || x > W || y > H) continue;
      if (mode) { parts.push({ k: 'glint', x, y, vx: (Math.random() - .5) * .6, vy: (Math.random() - .5) * .6, r: .6 + Math.random() * 1.4, life: 1, decay: .02 + Math.random() * .02 }); continue; }
      if (Math.random() < .12) parts.push({ k: 'ember', x, y, vx: (Math.random() - .5) * .3, vy: -(.3 + Math.random() * .5), r: .6 + Math.random(), life: 1, decay: .02 + Math.random() * .015 });
      if (Math.random() < .14) parts.push({ k: 'ash', x, y, vx: (Math.random() - .5) * .4, vy: -(.3 + Math.random() * .5), r: 1 + Math.random() * 1.6, life: 1, decay: .01 });
      if (Math.random() < .1) parts.push({ k: 'smoke', x, y, vx: (Math.random() - .5) * .3, vy: -.5, r: 16, life: 1, decay: .008 });
    }
  }

  /* ---------- переход ---------- */
  function setActive(name) {
    Object.entries(scenes).forEach(([k, s]) => { s.classList.toggle('is-active', k === name); s.inert = k !== name; });
  }
  function go(target, button) {
    if (busy || target === current) return;
    if (!prog || reduced) { current = target; setActive(target); seed(); showIdle(); return; }
    busy = true;
    const mode = target === 'anti' ? 0 : 1;
    const from = current, fromScene = scenes[from], toScene = scenes[target];
    const btn = rectOf(button), ox = btn.x + btn.w / 2, oy = btn.y + btn.h / 2;
    const origin = [ox / W, 1 - oy / H];
    const maxD = Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => Math.hypot(x - ox, y - oy))) / H;
    parts.forEach((p) => { p.decay = Math.max(p.decay, .025); });
    button.classList.add(mode ? 'is-freezing' : 'is-igniting');
    if (!mode) { stage.classList.remove('is-shaking'); void stage.offsetWidth; stage.classList.add('is-shaking'); }
    const outEls = [...fromScene.querySelectorAll('.duel-copy > *')];
    const inEls = [...toScene.querySelectorAll('.duel-copy > *')];
    inEls.forEach((el) => { el.classList.remove('is-seared', 'is-frosted'); el.classList.add('is-hidden'); });
    toScene.classList.add('is-active');
    const reach = (el) => { const r = rectOf(el); const d = Math.hypot(r.x + r.w / 2 - ox, r.y + r.h / 2 - oy) / H / maxD; return (d * .8 + .15 - T0) / (T1 - T0); };
    const timers = [];
    outEls.forEach((el) => timers.push(setTimeout(() => el.classList.add(mode ? 'is-freezing' : 'is-burning'), Math.max(0, reach(el) * DURATION - 120))));
    inEls.forEach((el) => timers.push(setTimeout(() => { el.classList.remove('is-hidden'); el.classList.add(mode ? 'is-frosted' : 'is-seared'); }, reach(el) * DURATION + 160)));
    const t0 = performance.now();
    (function frame(now) {
      const k = Math.min(1, (now - t0) / DURATION);
      const e = .65 * k + .35 * (k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      const t = T0 + (T1 - T0) * e;
      render(from, target, t, mode, origin, maxD, now);
      spawnFront(mode, ox, oy, Math.max(0, (t - .15) / .8) * maxD * H);
      if (k < 1) { requestAnimationFrame(frame); return; }
      current = target; setActive(target);
      outEls.forEach((el) => el.classList.remove('is-burning', 'is-freezing'));
      button.classList.remove('is-igniting', 'is-freezing');
      busy = false; seed(); showIdle();
      toScene.querySelector('[data-duel-go]')?.focus({ preventScroll: true });
    })(t0);
  }

  /* ---------- запуск ---------- */
  function build() {
    fitStage();
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height; DPR = Math.min(2, devicePixelRatio || 1);
    glCanvas.width = Math.round(W * DPR); glCanvas.height = Math.round(H * DPR);
    fx.width = Math.round(W * DPR); fx.height = Math.round(H * DPR); fxc.setTransform(DPR, 0, 0, DPR, 0, 0);
    // Сцены рисуются с обеими раскладками: временно показываем обе, чтобы измерить места обложек.
    Object.values(scenes).forEach((s) => s.classList.add('is-measuring'));
    sceneCanvases.release = paintScene('release'); sceneCanvases.anti = paintScene('anti');
    Object.values(scenes).forEach((s) => s.classList.remove('is-measuring'));
    if (prog) {
      upload('release', sceneCanvases.release); upload('anti', sceneCanvases.anti);
      // центр и половинные размеры обложек в координатах шейдера (y снизу вверх)
      [['release', 'uCoverR'], ['anti', 'uCoverA']].forEach(([n, u]) => {
        const r = rectOf(scenes[n].querySelector('[data-cover-slot]'));
        gl.uniform4f(U[u], (r.x + r.w / 2) / W, 1 - (r.y + r.h / 2) / H, r.w / 2 / W, r.h / 2 / H);
      });
    }
    showIdle();
  }
  const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = fail; i.src = src; });
  const ds = (name) => scenes[name].dataset;
  setActive(current);
  Promise.all([
    load(ds('release').bg), load(ds('release').bgTall), load(ds('release').coverSrc),
    load(ds('anti').bg), load(ds('anti').bgTall), load(ds('anti').coverSrc), document.fonts.ready,
  ]).then(([rb, rbt, rc, ab, abt, ac]) => {
    Object.assign(images, { releaseBg: rb, releaseBgTall: rbt, releaseCover: rc, antiBg: ab, antiBgTall: abt, antiCover: ac });
    try { if (!initGL()) prog = null; } catch (e) { prog = null; }
    build(); seed(); ready = true; stage.classList.add('is-ready');
    let lastW = W, rt;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!busy && Math.abs(stage.clientWidth - lastW) > 2) { build(); seed(); lastW = W; } }, 200); });
    stage.querySelectorAll('details').forEach((d) => d.addEventListener('toggle', () => { if (!busy) build(); }));
    stage.querySelectorAll('[data-duel-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.duelGo, b)));
    // анимация идёт, только пока блок на экране — экономим батарею и видеокарту
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '100px' }).observe(stage);
    (function loop(now) {
      if (visible && !reduced) { spawnAmbient(); stepParts(); if (!busy) showIdle(now); }
      requestAnimationFrame(loop);
    })(performance.now());
  }).catch(() => stage.classList.add('is-ready'));   // картинки не загрузились — остаётся обычный HTML поверх тёмного фона
})();
