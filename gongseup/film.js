// 오프닝: 우주 공습 (약 15초). Three.js r128.
// 튀어나오는 효과: 장면(레이어 0) → 테두리 → 테두리를 넘는 물체(레이어 1) 순서로 그린다.
const Film = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a = 1, b) => b === undefined ? (Math.random() - .5) * 2 * a : a + Math.random() * (b - a);
  const lerp = (a, b, k) => a + (b - a) * k, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = k => { k = cl(k); return k * k * (3 - 2 * k); };
  const END = 14, FRAME = 0xefe5d8;
  let ren, scene, cam, sky, planet, light, fire, smoke, popfx, tracers, debris, ship, allies, foes, planes, hero, torp, beams, ring, core, frame, pops, shots, chunks, emitters, fired, canvas, cues, onCue = () => {};
  let t = 0, last = 0, raf = 0, shake = 0, W = 0, H = 0, ix = 0, iy = 0, slow = 0, ratio = 1, speed = 1, cap = '', broke = 0, gk = 0, fk = 0;

  /* ---------- 소리: 전부 합성 ---------- */
  const Snd = {
    on: false, ac: null, log: null,
    init(ctx) {
      const ac = this.ac = ctx, n = ac.sampleRate;
      this.out = ac.createGain(); this.out.gain.value = 0;
      const c = ac.createDynamicsCompressor(); c.threshold.value = -20; c.ratio.value = 8; c.attack.value = .002; c.release.value = .18;
      const up = ac.createGain(); up.gain.value = 2.3; const sh = ac.createWaveShaper(), k = new Float32Array(1025); for (let i = 0; i < 1025; i++) k[i] = Math.tanh((i / 512 - 1) * 1.7) * .97; sh.curve = k;
      this.out.connect(c); c.connect(up); up.connect(sh); sh.connect(ac.destination);
      this.noise = ac.createBuffer(1, n * 3, n); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = ac.createBuffer(2, n * 2.6, n); for (const ch of [0, 1]) { const x = ir.getChannelData(ch); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 3); }
      this.rev = ac.createConvolver(); this.rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = .5; this.rev.connect(rg); rg.connect(this.out);
    },
    // 자동 재생이 허용된 환경이면 true
    async ready() { try { if (!this.ac) this.init(new (window.AudioContext || window.webkitAudioContext)()); await Promise.race([this.ac.resume(), new Promise(r => setTimeout(r, 250))]); return this.ac.state === 'running'; } catch { return false; } },
    set(on) { this.on = on; if (!this.ac) { if (!on) return false; try { this.init(new (window.AudioContext || window.webkitAudioContext)()); } catch { return this.on = false; } } if (on) this.ac.resume(); this.out.gain.setTargetAtTime(on ? 1 : 0, this.ac.currentTime, .03); return on; },
    toggle() { return this.set(!this.on); }, quiet() { this.on = false; if (this.ac) this.out.gain.setTargetAtTime(0, this.ac.currentTime, .15); },
    env(g, at, a, v, d) { g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(.0001, at + a + d); },
    nz(at, type, f0, f1, dur, v, { a = .004, q = .8, pan = 0, pan1 = pan, wet = 0 } = {}) {
      const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + a + dur); this.env(g, at, a, v, dur); s.connect(f); f.connect(g); this.end(g, at, dur + a, pan, pan1, wet); s.start(at, Math.random() * 2); s.stop(at + a + dur + .05);
    },
    os(at, type, f0, f1, dur, v, { a = .004, pan = 0, wet = 0 } = {}) { const o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + a + dur); this.env(g, at, a, v, dur); o.connect(g); this.end(g, at, dur, pan, pan, wet); o.start(at); o.stop(at + a + dur + .05); },
    end(g, at, dur, p0, p1, wet) { let x = g; if (this.ac.createStereoPanner) { x = this.ac.createStereoPanner(); x.pan.setValueAtTime(p0, at); x.pan.linearRampToValueAtTime(p1, at + dur); g.connect(x); } x.connect(this.out); if (wet) { const w = this.ac.createGain(); w.gain.value = wet; x.connect(w); w.connect(this.rev); } },
    hit(name, v = 1, pan = 0) { if (this.log) this.log.push([t, name, v, pan]); if (this.on && this.ac) this.make(name, v, pan, this.ac.currentTime + .005); },
    make(name, v, p, n) {
      const w = { pan: p, wet: .6 };
      if (name === 'boom') { this.nz(n, 'highpass', 2600, 900, .09, .9 * v, { pan: p }); this.nz(n, 'lowpass', 2400, 70, .9 + v * .5, 1.1 * v, w); this.os(n, 'sine', 130, 30, .8 + v * .4, 1.2 * v, w); this.nz(n + .08, 'bandpass', 500, 120, 1.2, .4 * v, w); }
      if (name === 'mega') { this.nz(n, 'highpass', 3500, 700, .16, 1.6); this.os(n, 'sine', 170, 22, 3.2, 2.2, { wet: .7 }); this.os(n, 'square', 68, 24, 1.4, .5, { wet: .5 }); this.nz(n, 'lowpass', 6000, 60, 3.4, 2.2, { wet: 1 }); this.nz(n + .5, 'lowpass', 420, 55, 4.5, 2.4, { a: .3, wet: .8 }); this.os(n + .4, 'sine', 52, 26, 4, 1.8, { a: .3 }); for (let i = 1; i < 14; i++) this.nz(n + i * .19 + Math.random() * .1, 'lowpass', 1600, 80, .7, .8, { pan: R(), wet: .7 }); }
      if (name === 'zap') { this.os(n, 'sawtooth', R(1700, 2500), 170, .17, .3 * v, { pan: p, wet: .25 }); this.os(n, 'square', 900, 90, .11, .14 * v, { pan: p }); }
      if (name === 'beam') { for (const f of [88, 132.7, 266, 531]) this.os(n, 'sawtooth', f, f * .82, 1.5, .26 * v, { a: .07, pan: p, wet: .5 }); this.nz(n, 'bandpass', 3200, 900, 1.4, .5 * v, { a: .05, q: 2, pan: p }); this.os(n, 'sine', 60, 34, 1.4, .8 * v); }
      if (name === 'fly') { this.nz(n, 'bandpass', 420, 2600, .32, 1.5 * v, { a: .3, q: 1.1, pan: p, pan1: 0, wet: .2 }); this.nz(n + .3, 'bandpass', 2400, 190, .9, 1.3 * v, { a: .02, q: 1.1, pan: 0, pan1: -p, wet: .4 }); this.os(n, 'sawtooth', 210, 70, 1.1, .4 * v, { a: .25, pan: p }); }
      if (name === 'metal') { for (const f of [311, 437, 742, 1190, 1873]) this.os(n, 'triangle', f * R(.94, 1.06), f * .7, R(.5, 1.5), .22 * v, { pan: p, wet: .8 }); this.nz(n, 'bandpass', 2600, 700, .8, .8 * v, { q: 6, pan: p, wet: .6 }); }
      if (name === 'groan') { for (const f of [47, 71, 113]) this.os(n, 'sawtooth', f, f * .55, 2, .42 * v, { a: .3, wet: .8 }); this.nz(n, 'bandpass', 900, 160, 2, .7 * v, { a: .3, q: 9, wet: .8 }); }
      if (name === 'rise') { this.nz(n, 'bandpass', 160, 5200, .1, 1.1 * v, { a: .85, q: 1.4 }); this.os(n, 'sawtooth', 60, 900, .08, .5 * v, { a: .85 }); }
      if (name === 'alarm') for (let i = 0; i < 4; i++) this.os(n + i * .24, 'square', 880, 620, .15, .13 * v, { pan: .3 });
      if (name === 'glass') for (let i = 0; i < 16; i++) this.os(n + Math.random() * .4, 'sine', R(2200, 7000), R(1800, 5000), R(.1, .5), .13 * v, { pan: R(), wet: .7 });
    }
  };
  const S = (...a) => Snd.hit(...a);

  /* ---------- 입자 ---------- */
  function puffTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 70; i++) { const a = Math.random() * 7, d = Math.random() * 34, r = R(6, 24), px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.26)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    return new THREE.CanvasTexture(c);
  }
  class Puffs {
    constructor(n, add, tex, layer = 0) {
      this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 })); const g = this.g = new THREE.BufferGeometry();
      for (const [k, s] of [['position', 3], ['c', 4], ['s', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
      this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { tx: { value: tex }, h: { value: 600 }, near: { value: layer ? .5 : 14 } },
        vertexShader: 'attribute vec4 c;attribute vec2 s;uniform float h,near;varying vec4 vc;varying float r;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=c.a<=0.?0.:min(900.,s.x*h/max(1.,-m.z));vc=c;vc.a*=smoothstep(near*.2,near,-m.z);r=s.y;}',
        fragmentShader: 'uniform sampler2D tx;varying vec4 vc;varying float r;void main(){vec2 p=gl_PointCoord-.5;p=mat2(cos(r),-sin(r),sin(r),cos(r))*p+.5;float x=texture2D(tx,p).a;float a=x*vc.a;if(a<.005)discard;gl_FragColor=vec4(vc.rgb*(.55+.75*x),a);}' });
      this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.layers.set(layer); scene.add(this.o);
    }
    add(pos, vel, size, grow, life, a, b, alpha = 1, drag = 1.1) { Object.assign(this.p[this.i = (this.i + 1) % this.n], { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, size, grow, life, max: life, a, b, alpha, drag, r: Math.random() * 6, vr: R(.7) }); }
    step(dt) {
      const P = this.g.attributes.position.array, C = this.g.attributes.c.array, Z = this.g.attributes.s.array;
      this.p.forEach((q, i) => {
        if (q.life <= 0) { C[i * 4 + 3] = 0; return; } const e = Math.exp(-q.drag * dt); q.life -= dt; q.vx *= e; q.vy *= e; q.vz *= e; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size += q.grow * dt; q.grow *= Math.exp(-.8 * dt); q.r += q.vr * dt;
        const k = 1 - Math.max(0, q.life / q.max), m = Math.min(1, k * 1.9); P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; for (let j = 0; j < 3; j++) C[i * 4 + j] = lerp(q.a[j], q.b[j], m); C[i * 4 + 3] = q.alpha * Math.min(1, k * 16) * Math.pow(1 - k, .9); Z[i * 2] = q.size; Z[i * 2 + 1] = q.r;
      }); for (const k of ['position', 'c', 's']) this.g.attributes[k].needsUpdate = true;
    }
    clear() { this.p.forEach(q => q.life = 0); }
  }
  const HOT = [1.25, 1, .6], ORG = [1.1, .42, .08], RED = [.5, .13, .04], BLK = [.06, .06, .07], CYN = [.4, 1.1, 1.15], O = () => V(0, 0, 0), dir = s => V(R(), R(), R()).normalize().multiplyScalar(s);
  function boom(p0, s = 1, snd = 1, pan = 0) {
    const p = p0.clone().add(cam.position.clone().sub(p0).normalize().multiplyScalar(Math.min(26, 8 * s))); // 선체에 파묻히지 않게 보는 쪽으로 당긴다
    fire.add(p, O(), 30 * s, 50 * s, .2, [1.3, 1.2, 1], HOT);
    for (let i = 0; i < 12 + 9 * s; i++) smoke.add(p, dir(R(6, 30) * s), R(7, 14) * s, 21 * s, R(.8, 2), HOT, RED, 1, 1.5);
    for (let i = 0; i < 10 + 5 * s; i++) fire.add(p, dir(R(6, 28) * s), R(5, 10) * s, 13 * s, R(.3, .8), HOT, ORG, .75, 1.6);
    for (let i = 0; i < 6 + 5 * s; i++) smoke.add(p, dir(R(4, 17) * s), R(7, 13) * s, 9 * s, R(1.4, 3), [.55, .2, .07], BLK, .75, 1.2);
    for (let i = 0; i < 16 + 8 * s; i++) fire.add(p, dir(R(40, 110) * Math.sqrt(s)), R(.8, 1.9), 0, R(.5, 1.4), HOT, ORG, 1, .5);
    for (let i = 0; i < 9 * s; i++) chunk(p, dir(R(14, 60) * Math.sqrt(s)), R(.4, 1.5) * Math.sqrt(s)); light.position.copy(p); light.intensity = Math.max(light.intensity, Math.min(6, 2.6 * s)); if (snd) S('boom', Math.min(1.4, .55 * snd * (.7 + s * .35)), pan);
  }
  const chunk = (p, v, s) => { const c = chunks[chunks.i = (chunks.i + 1) % chunks.length]; c.p.copy(p); c.v.copy(v); c.s = s; c.life = R(3, 6); c.r.set(R(4), R(4), R(4)); };
  const shot = (a, b, foe, sp = 620) => { const L = shots[+foe], s = L[L.i = (L.i + 1) % L.length], d = b.clone().sub(a); s.life = Math.min(1.5, d.length() / sp * 1.3); s.p.copy(a); s.v.copy(d.normalize().multiplyScalar(sp)); };

  /* ---------- 모형 ---------- */
  let panel, plate; const mat = (c, o = {}) => new THREE.MeshPhongMaterial({ color: c, flatShading: true, shininess: 34, specular: 0x55606a, ...o });
  function panelTex() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#a9a7a2'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) { const w = R(8, 90), h = R(6, 46), v = R(105, 205) | 0; x.fillStyle = `rgba(${v},${v - 3},${v - 8},.55)`; x.fillRect(R(0, 512) - 20, R(0, 512) - 20, w, h); }
    x.strokeStyle = 'rgba(25,28,34,.6)'; for (let i = 0; i < 100; i++) x.strokeRect(R(0, 512) | 0, R(0, 512) | 0, R(12, 110), R(8, 60)); for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(20,18,18,.28)'; x.fillRect(R(0, 512), R(0, 512), R(1, 4), R(20, 90)); }
    const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.repeat.set(1 / 60, 1 / 60); q.anisotropy = 4; return q;
  }
  const ext = (pts, th, y, bev = 1) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth: th, bevelEnabled: !!bev, bevelSize: bev, bevelThickness: bev, bevelSegments: 1 }); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; };
  function boxes(list, m) { const o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length), M = new THREE.Matrix4(), c = new THREE.Color(); list.forEach((b, i) => { M.makeScale(b[3], b[4], b[5]); M.setPosition(b[0], b[1], b[2]); o.setMatrixAt(i, M); if (b[6]) o.setColorAt(i, c.setScalar(b[6])); }); o.frustumCulled = false; return o; }
  // 한쪽 선체. poly는 위에서 본 외곽, 안쪽에 있는 점에만 구조물을 올린다
  const inside = (p, x, z) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
  function hull(poly, n, tint, k = 1) {
    const g = new THREE.Group(), sh = (f, d = 0) => poly.map(([x, z]) => [x * f, z * (1 - d)]), m = mat(tint, { map: panel }), dk = mat(0x34373d);
    g.add(new THREE.Mesh(ext(sh(.82, .02), 11 * k, -2 * k, k), m), new THREE.Mesh(ext(poly, 7 * k, 6 * k, k), m), new THREE.Mesh(ext(sh(1.02), 1.6 * k, 1.2 * k, 0), dk), new THREE.Mesh(ext(sh(.66, .06), 6 * k, 12.5 * k, k), m));
    const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), G = [], L = [];
    for (let i = 0; i < n * 9 && G.length < n; i++) { const x = R(x0, x1), z = R(z0, z1); if (!inside(sh(.93, .02), x, z)) continue; const top = inside(sh(.64, .07), x, z), h = R(.6, top ? 5 : 3) * k * (Math.random() < .06 ? 2.6 : 1); G.push([x, (top ? 13 : 6.6) * k + h / 2, z, R(1, 6) * k, h, R(1.5, 11) * k, R(.4, 1)]); if (Math.random() < .5) L.push([x + R(3) * k, (top ? 13.4 : 7) * k + h, z + R(4) * k, .5 * k, .5 * k, R(.5, 2.2) * k]); }
    for (let i = 0; i < n / 2; i++) { const j = Math.random() * poly.length | 0, a = poly[j], b = poly[(j + 1) % poly.length], q = Math.random(); L.push([lerp(a[0], b[0], q) * 1.01, R(-1, 6) * k, lerp(a[1], b[1], q), .8 * k, .5 * k, R(1, 3) * k]); G.push([lerp(a[0], b[0], q) * .97, R(-9, 4) * k, lerp(a[1], b[1], q) * .98, R(2, 5) * k, R(1, 5) * k, R(3, 11) * k, R(.35, .8)]); }
    g.add(boxes(G, mat(0x8a8a88)), boxes(L, new THREE.MeshBasicMaterial({ color: tint === 0x74808c ? 0xaef4ff : 0xffc27a }))); return g;
  }
  let glowT; const glow = (c, s) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); o.scale.set(s, s, 1); return o; };
  function engines(g, z, xs, c, k) { for (const x of xs) { const o = new THREE.Mesh(new THREE.CylinderGeometry(5 * k, 6.5 * k, 9 * k, 10).rotateX(Math.PI / 2), mat(0x2b2d32)); o.position.set(x, 0, z); const d = new THREE.Mesh(new THREE.CircleGeometry(4.6 * k, 12), new THREE.MeshBasicMaterial({ color: c })); d.position.set(x, 0, z + 4.7 * k); const s = glow(c, 34 * k); s.position.set(x, 0, z + 8 * k); g.add(o, d, s); } }
  function makeShip() { // 나태함: 앞이 두 갈래로 갈라진 거대 항모. 한가운데서 부러진다
    const g = new THREE.Group(), T = 0x9c8f86;
    const jag = [[46, 0], [30, 7], [20, -5], [6, 8], [-8, -6], [-22, 6], [-34, -4], [-46, 0]], back = [...jag].reverse();
    g.fore = hull([...back, [-50, -60], [-44, -150], [-30, -225], [-19, -228], [-14, -130], [14, -130], [19, -228], [30, -225], [44, -150], [50, -60]], 620, T);
    g.aft = hull([...jag, [-58, 45], [-66, 120], [-52, 190], [52, 190], [66, 120], [58, 45]], 560, T); engines(g.aft, 193, [-38, -13, 13, 38], 0xff8a4a, 1.5);
    const m = mat(0x7d736c, { map: plate }), red = mat(0x8a2416, { map: plate }), tw = (h, w, x, z, p, mm = m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 1.7), mm); o.position.set(x, 12 + h / 2, z); p.add(o); const B = [], Q = []; for (let i = 0; i < h * w / 14; i++) { const sx = Math.random() < .5 ? -1 : 1, y = R(14, 12 + h), f = Math.random() < .5; B.push(f ? [x + sx * w / 2, y, z + R(w * .8), R(1, 3), R(.6, 3), R(1, 7), R(.4, 1)] : [x + R(w / 2), y, z + sx * w * .85, R(1, 6), R(.6, 3), R(1, 3), R(.4, 1)]); Q.push(f ? [x + sx * (w / 2 + .3), y + 1.8, z + R(w * .8), .4, .5, R(.6, 2.5)] : [x + R(w / 2), y + 1.8, z + sx * (w * .85 + .3), R(.6, 2.5), .5, .4]); } for (let i = 0; i < 5; i++) B.push([x + R(w * .4), 12 + h + 3, z + R(w * .6), R(.4, 2.5), R(4, 12), R(.4, 2.5), .6]); p.add(boxes(B, mat(0x77706a)), boxes(Q, new THREE.MeshBasicMaterial({ color: 0xffc27a }))); };
    tw(32, 20, 26, 78, g.aft); tw(48, 9, 27, 76, g.aft); tw(5, 27, 26, 76, g.aft, red); tw(20, 14, -28, 96, g.aft); tw(17, 15, 24, -46, g.fore); tw(28, 6, 24, -46, g.fore, red);
    const strip = new THREE.Mesh(ext([[-9, -122], [9, -122], [9, -12], [-9, -12]], .6, 14.2, 0), mat(0x22252b)); g.fore.add(strip); g.fore.add(boxes(Array.from({ length: 22 }, (_, i) => [i % 2 ? 8 : -8, 14.8, -118 + i * 5, .7, .5, 1.8]), new THREE.MeshBasicMaterial({ color: 0xff5a36 })));
    const cut = new THREE.MeshBasicMaterial({ color: 0xff7a2a }); g.cuts = []; for (const [p, z] of [[g.fore, -3], [g.aft, 3]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(76, 13, 5), cut); o.position.set(0, 1, z); o.visible = false; p.add(o); g.cuts.push(o); for (let i = 0; i < 30; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(R(1, 3), R(1, 2.5), R(8, 24)), mat(0x25211f)); b.position.set(R(40), R(-8, 11), z * R(.4, 2.2)); b.rotation.set(R(.3), R(.3), 0); p.add(b); } }
    g.guns = []; for (const [p, zs] of [[g.fore, [-180, -140, -90, -60, -25]], [g.aft, [30, 60, 110, 150]]]) for (const z of zs) for (const s of [-1, 1]) { const x = s * (z < -130 ? 24 : 40), b = new THREE.Group(), q = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 4, 8), mat(0x5a5753)); b.add(q); for (const d of [-1.3, 1.3]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.5, .6, 12, 6).rotateX(.95), mat(0x2b2d32)); c.position.set(d, 4, 4); b.add(c); } b.position.set(x, 11, z); p.add(b); g.guns.push([p, V(x, 18, z + 9)]); }
    g.add(g.fore, g.aft); scene.add(g); return g;
  }
  const small = (tint, k, e) => { const g = hull([[7, -58], [13, -20], [17, 30], [12, 52], [-12, 52], [-17, 30], [-13, -20], [-7, -58]].map(p => [p[0] * k, p[1] * k]), 90, tint, k * .8); const b = new THREE.Mesh(new THREE.BoxGeometry(9 * k, 11 * k, 16 * k), mat(tint)); b.material.map = plate; b.position.set(0, 13 * k, 22 * k); g.add(b); engines(g, 53 * k, [-6 * k, 6 * k], e, k * .7); return g; };
  function fighter(foe) { // 앞으로 젖혀진 날개
    const g = new THREE.Group(), body = mat(foe ? 0x4a4442 : 0xb9bec2), dk = mat(0x25282d), red = mat(foe ? 0x6d5a3a : 0xd23a1e), a = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const sl = (p, th, y = 0) => ext(p, th, y, .07), f = new THREE.LatheGeometry([[0, -5.6], [.3, -4.7], [.75, -2.4], [.95, .2], [.9, 2.6], [.6, 3.4], [0, 3.4]].map(p => new THREE.Vector2(p[0], p[1])), 8); f.rotateX(Math.PI / 2); a(f, body).scale.set(1.1, .8, 1);
    const can = a(new THREE.SphereGeometry(.6, 8, 6), mat(foe ? 0xff9a3a : 0x5fd0e0, { shininess: 140, specular: 0xffffff, emissive: foe ? 0x552200 : 0x0a3a44 }), 0, .55, -1.7); can.scale.set(.75, .7, 2);
    const inn = s => sl([[s * .7, .2], [s * 3.4, -.7], [s * 3.4, 1.6], [s * .7, 3]], .26, .1), tip = s => sl([[s * 3.4, -.7], [s * 6.6, -3.2], [s * 6.9, -2.9], [s * 5.2, .9], [s * 3.4, 1.6]], .2, .08);
    a(inn(-1), body); a(inn(1), body); a(tip(-1), body); g.tip = a(tip(1), body); g.gl = [];
    for (const s of [-1, 1]) { a(new THREE.CylinderGeometry(.55, .7, 4, 8).rotateX(Math.PI / 2), dk, s * 1.45, 0, 1.9); a(new THREE.BoxGeometry(.75, .1, 2.2), red, s * 2.9, .2, .9); a(new THREE.CylinderGeometry(.09, .09, 3.2, 5).rotateX(Math.PI / 2), dk, s * 3.4, 0, -1.6); const fin = a(sl([[0, 1.6], [1.6, 3], [1.6, 3.9], [0, 3.8]], .12), red, s * 1.4, .2, 0); fin.rotation.z = Math.PI / 2 - s * .35; const d = a(new THREE.CircleGeometry(.5, 10), new THREE.MeshBasicMaterial({ color: foe ? 0xffb060 : 0x9ff6ff }), s * 1.45, 0, 3.95); const e = glow(foe ? 0xff7a30 : 0x46d8f0, 4.6); e.position.set(s * 1.45, 0, 4.4); g.add(e); g.gl.push(e); }
    g.scar = new THREE.Group(); for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.CircleGeometry(R(.08, .26), 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x100c0a })); o.position.set(R(3), .22, R(.6, 2)); g.scar.add(o); } g.add(g.scar); g.v = O(); scene.add(g); return g;
  }
  const layer = (o, n) => { if (o.ly !== n) { o.ly = n; o.traverse(c => c.layers.set(n)); } };

  function build() {
    ren = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); ren.autoClear = false; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(50, 1, .5, 12000); scene.add(cam); panel = panelTex(); plate = panelTex(); plate.repeat.set(.55, .55);
    { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.18, 'rgba(255,255,255,.65)'); g.addColorStop(.45, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); glowT = new THREE.CanvasTexture(c); }
    const hemi = new THREE.HemisphereLight(0x8fa6bd, 0x2f6fae, .62), sun = new THREE.DirectionalLight(0xfff0dc, 1.25), rim = new THREE.DirectionalLight(0x6fc2ff, .75); sun.position.set(-500, 420, 380); rim.position.set(300, 40, -900); light = new THREE.PointLight(0xff8a3a, 0, 520, 1.5); for (const l of [hemi, sun, rim, light]) { l.layers.enable(1); scene.add(l); }
    const N = 'float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}float fb(vec3 p){return ns(p)*.5+ns(p*2.1)*.26+ns(p*4.3)*.14+ns(p*8.9)*.07;}';
    sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 20), new THREE.ShaderMaterial({ side: 1, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: N + 'varying vec3 d;void main(){vec3 n=normalize(d);float a=fb(n*2.6+3.),b=fb(n*5.+9.);vec3 c=vec3(.012,.018,.035)+vec3(.09,.17,.26)*smoothstep(.42,.75,a)+vec3(.34,.17,.1)*smoothstep(.5,.8,b)*smoothstep(.4,.7,a);vec3 g=n*210.;vec3 i=floor(g);float s=hs(i);float q=step(.9955,s)*smoothstep(.5,.05,length(fract(g)-.5));c+=q*vec3(.9,.95,1.)*(.4+fract(s*977.));gl_FragColor=vec4(c,1.);}' })); scene.add(sky);
    planet = new THREE.Group(); const PR = 4200, pm = new THREE.Mesh(new THREE.SphereGeometry(PR, 128, 96), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, L: { value: V(-.62, .5, -.35).normalize() } }, vertexShader: 'varying vec3 n,w;void main(){n=normalize(position);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: N + 'uniform float t;uniform vec3 L;varying vec3 n,w;void main(){vec3 q=n*9.;float w1=fb(q*.8+t*.004);float cl=smoothstep(.44,.72,fb(q*2.2+vec3(w1*3.,0.,w1*2.)+t*.006));float ld=smoothstep(.5,.56,fb(q*.7+20.));vec3 c=mix(vec3(.02,.14,.36),vec3(.16,.23,.2),ld);c=mix(c,vec3(.82,.9,.98),cl);float d=max(dot(n,L),0.);c*=.2+1.15*d;vec3 v=normalize(cameraPosition-w);float f=pow(1.-max(dot(n,v),0.),3.);c+=vec3(.32,.66,1.)*f*1.15;gl_FragColor=vec4(c,1.);}' }));
    const at = new THREE.Mesh(new THREE.SphereGeometry(PR * 1.045, 96, 64), new THREE.ShaderMaterial({ side: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;void main(){float f=max(dot(-n,v),0.);gl_FragColor=vec4(vec3(.45,.78,1.)*pow(f,2.)*7.,1.);}' }));
    planet.add(pm, at); planet.position.set(500, -4460, -900); scene.add(planet); planet.pm = pm;
    const tx = puffTex(); smoke = new Puffs(2200, false, tx); fire = new Puffs(1500, true, tx); popfx = new Puffs(420, false, tx, 1); smoke.o.renderOrder = 2; fire.o.renderOrder = 3; popfx.o.renderOrder = 4;
    const pool = n => { const a = Array.from({ length: n }, () => ({ life: 0, p: O(), v: O(), r: O(), s: 1 })); a.i = 0; return a; }; shots = [pool(110), pool(130)]; chunks = pool(170);
    tracers = [0x7ff2ff, 0xffa24a].map((c, i) => { const o = new THREE.InstancedMesh(new THREE.BoxGeometry(.7, .7, 17), new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true }), shots[i].length); o.frustumCulled = false; scene.add(o); return o; });
    debris = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, .5, 1.6), mat(0x4a4643), 170); debris.frustumCulled = false; scene.add(debris);
    ship = makeShip(); const A = [small(0x74808c, 1.5, 0x5fe0ff), small(0x74808c, .8, 0x5fe0ff)], F = [small(0x7a6c62, 1.3, 0xff8a4a), small(0x7a6c62, .7, 0xff8a4a)];
    const mk = (src, l) => l.map(([k, x, y, z, ry]) => { const o = src[k].clone(); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; });
    allies = mk(A, [[0, -330, 60, 170, -1.1], [1, -430, 10, -60, -1.3], [0, -560, 120, -330, -1.4], [1, -260, 130, 420, -.7], [1, -190, -50, 330, -.9], [0, 330, 95, 560, .5], [1, 180, -40, 640, .2], [1, -90, 170, 700, 0]]);
    foes = mk(F, [[0, 240, 40, -140, 1.9], [1, 190, -45, 80, 1.6], [0, 420, 110, -360, 2.2], [1, 130, 95, -330, 2.6], [1, -150, 75, -310, 2.8], [0, -300, -60, -420, 3], [1, 330, -10, 180, 1.3], [1, 60, 120, -520, 3.1], [1, -90, -70, 190, 2.7]]);
    planes = [0, 0, 0, 0, 0, 1, 1, 1].map(fighter); hero = planes[0]; torp = glow(0xffe0a0, 26); scene.add(torp);
    beams = [0x5cf0ff, 0xffb35a].map(c => { const g = new THREE.Group(); for (const [r, o, k] of [[1.3, 1, 0xffffff], [3.6, .55, c], [9, .16, c]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: k, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: 2 }))); g.a = glow(c, 90); g.b = glow(c, 130); scene.add(g, g.a, g.b); return g; });
    ring = new THREE.Mesh(new THREE.RingGeometry(.965, 1, 96), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, side: 2, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(ring); core = glow(0xfff0d0, 1); scene.add(core);
    // 테두리를 넘어오는 잔해
    pops = Array.from({ length: 34 }, (_, i) => { const g = new THREE.Group(), m = mat(i % 4 ? 0x5a5450 : 0x8e2a19), dk = mat(0x2a2827); if (i % 5 === 0) { const w = new THREE.Mesh(ext([[0, .2], [3.2, -2.4], [3.6, -2.1], [1.9, 1.7], [0, 2.4]], .22, 0, .07), mat(0xb9bec2)); w.position.x = -1.7; g.add(w); } else { const n = 5 + i % 3, p = Array.from({ length: n }, (_, j) => { const a = j / n * 6.28; return [Math.cos(a) * R(1.1, 2.3), Math.sin(a) * R(.7, 1.7)]; }); g.add(new THREE.Mesh(ext(p, .4, .2, .08), m)); for (let j = 0; j < 7; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(R(.2, .9), R(.2, .7), R(.2, 1)), j % 2 ? dk : m); b.position.set(R(1), .4, R(.7)); g.add(b); } for (let j = 0; j < 3; j++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, R(1.5, 3), 5), dk); b.position.set(R(1), 0, R(1)); b.rotation.set(1.4, R(2), 0); g.add(b); } } layer(g, 1); g.visible = false; scene.add(g); return g; }); pops.i = 0;
    frame = { s: new THREE.Scene(), c: new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000), p: [] };
  }
  function layFrame() { // 테두리를 삼각형 조각으로 깔아 두었다가 마지막에 깨뜨린다
    frame.p.forEach(p => { frame.s.remove(p.m); p.m.geometry.dispose(); }); frame.p = []; frame.c.right = W; frame.c.top = H; frame.c.updateProjectionMatrix(); const port = W < H; ix = W * (port ? .035 : .045); iy = H * (port ? .16 : .115); if (!frame.mt) frame.mt = new THREE.MeshBasicMaterial({ color: FRAME, side: 2 });
    const bar = (x, y, w, h, n, v) => { for (let i = 0; i < n; i++) { const a = v ? [x, y + h * i / n, w, h / n] : [x + w * i / n, y, w / n, h], [p, q, r, s] = a, o = .6; for (const T of [[[p - o, q - o], [p + r + o, q - o], [p + r + o, q + s + o]], [[p - o, q - o], [p + r + o, q + s + o], [p - o, q + s + o]]]) { const cx = (T[0][0] + T[1][0] + T[2][0]) / 3, cy = (T[0][1] + T[1][1] + T[2][1]) / 3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(T.flatMap(z => [z[0] - cx, z[1] - cy, 0])), 3)); const m = new THREE.Mesh(g, frame.mt); m.position.set(cx, cy, 0); m.frustumCulled = false; frame.s.add(m); const d = V(cx - W / 2, cy - H / 2, 0).normalize(); frame.p.push({ m, v: d.multiplyScalar(Math.max(W, H) * R(.5, 1.3)), r: V(R(7), R(7), R(5)), x: cx, y: cy }); } } };
    bar(0, 0, W, iy, 9); bar(0, H - iy, W, iy, 9); bar(0, iy, ix, H - 2 * iy, 5, 1); bar(W - ix, iy, ix, H - 2 * iy, 5, 1);
  }
  // 화면 좌표(-1~1)와 거리로 위치를 정한다: 화면에서 원하는 곳을 정확히 뚫고 나온다
  const scr = (x, y, z) => { const h = Math.tan(cam.fov * Math.PI / 360) * z; return cam.localToWorld(V(x * h * cam.aspect, y * h, -z)); };
  function pop(x0, y0, x1, y1, dur = 1.1, size = 1, z0 = 130, z1 = 5, wait = 0) { const g = pops[pops.i = (pops.i + 1) % pops.length]; g.q = { x0, y0, x1, y1, dur, z0, z1, u: -wait }; g.scale.setScalar(size); g.rotation.set(R(3), R(3), R(3)); g.w = V(R(4), R(4), R(4)); g.visible = false; }
  const burst = (n, x, y, size, dur = 1.1) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R(.35), r = R(1.25, 1.9); pop(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, dur * R(.7, 1.3), size * R(.6, 1.35), 150, R(4.5, 9), R(0, .25)); } };

  function reset() {
    t = 0; shake = 0; gk = fk = 0; broke = 0; speed = 1; fired = new Set(); emitters = []; [smoke, fire, popfx].forEach(p => p.clear()); [...shots[0], ...shots[1], ...chunks].forEach(s => s.life = 0); light.intensity = 0; pops.forEach(p => { p.visible = false; p.q = null; });
    ship.fore.position.set(0, 0, 0); ship.fore.rotation.set(0, 0, 0); ship.aft.position.set(0, 0, 0); ship.aft.rotation.set(0, 0, 0); ship.cuts.forEach(c => c.visible = false); torp.visible = ring.visible = core.visible = false; W = 0;
    planes.forEach((p, i) => { layer(p, 0); p.visible = false; p.lost = p.burn = 0; p.tip.visible = true; p.scar.visible = false; p.scale.setScalar(1); });
    for (const [o, x, y, z, s] of [[foes[0], 0, 10, 10, 1], [foes[4], 0, 6, 0, .8], [foes[2], 0, 12, -20, 1.3], [allies[1], 0, 8, 5, .8], [allies[4], 0, 6, 0, .7], [ship.aft, -30, 14, 130, 1]]) emitters.push({ o, p: V(x, y, z), s });
    for (let i = 0; i < 45; i++) { emit(1 / 15); smoke.step(1 / 15); fire.step(1 / 15); }
  }
  const once = (k, at, f) => { if (t >= at && !fired.has(k)) { fired.add(k); f(); } };
  const emit = dt => { for (const e of emitters) for (let n = 0; n < 2; n++) if (Math.random() < dt * 17) { const p = e.o.localToWorld(e.p.clone().add(V(R(5), 0, R(6)).multiplyScalar(e.s))); smoke.add(p, V(R(4) + 6, R(4, 15) * e.s, R(4)), R(5, 9) * e.s, 6 * e.s, R(.8, 1.7), HOT, RED, .9); if (n) smoke.add(p, V(R(3) + 9, R(8, 20) * e.s, R(3)), R(7, 12) * e.s, 7 * e.s, R(2, 4), [.3, .13, .07], BLK, .55); else fire.add(p, V(R(3), R(4, 12) * e.s, R(3)), R(5, 9) * e.s, 3, R(.3, .7), HOT, ORG, .7); } };
  const look = (p, q, roll = 0) => { cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(q); cam.rotateZ(roll); cam.updateMatrixWorld(); };
  const gun = i => { const [p, v] = ship.guns[i ?? (Math.random() * ship.guns.length | 0)]; return p.localToWorld(v.clone()); };
  function beam(i, a, b, w) { const g = beams[i]; g.visible = g.a.visible = g.b.visible = w > .01; if (w <= .01) return; g.position.copy(a).lerp(b, .5); g.lookAt(b); g.scale.set(w * R(.85, 1.15), w * R(.85, 1.15), a.distanceTo(b)); g.a.position.copy(a); g.b.position.copy(b); g.a.scale.setScalar(70 * w); g.b.scale.setScalar(R(110, 160) * w); }
  const tear = (z, s, x = 0) => { const big = t > 8.7; if (big) s *= 1.45; const p = z < 0 ? ship.fore : ship.aft, l = V(x, 13, z); boom(p.localToWorld(l.clone()), s, 1, cl(-z / 150, -1, 1)); emitters.push({ o: p, p: l, s: s * .9 }); };
  // 카메라 기준으로 지나가는 전투기. out=true면 화면 밖으로 돌진, false면 뒤에서 앞으로
  function pass(p, k, x0, y0, z0, x1, y1, z1, roll, out) { p.visible = k > 0 && k < 1; if (!p.visible) return; const z = 1 / lerp(1 / z0, 1 / z1, k); p.position.copy(scr(lerp(x0, x1, k), lerp(y0, y1, k), z)); layer(p, z < 48 ? 1 : 0); const q = scr(lerp(x0, x1, k + .02), lerp(y0, y1, k + .02), 1 / lerp(1 / z0, 1 / z1, k + .02)); p.up.set(0, 1, 0); p.lookAt(p.position.clone().multiplyScalar(2).sub(q)); p.rotateZ(roll); }

  function step(dt) {
    t += dt; shake *= Math.exp(-2.9 * dt); light.intensity *= Math.exp(-4 * dt); let q = 1; beams.forEach(b => b.visible = b.a.visible = b.b.visible = false);
    planes.forEach(p => p.gl.forEach(g => g.scale.setScalar(R(3.8, 5.4))));
    const war = (rate, foe, c, r) => { gk -= dt; while (gk < 0) { gk += rate; const f = Math.random() < foe, a = f ? gun() : allies[Math.random() * allies.length | 0].position, b = f ? c.clone().add(dir(r)) : V(R(40), 10, R(190)); shot(a.clone(), b, f); if (Math.random() < .12) S('zap', .5, R()); } };
    if (t < 2.7) { // 1막: 함대전, 편대가 관객 뒤에서 테두리를 넘어 들어간다
      const k = t / 2.7; look(V(lerp(-250, -205, k), lerp(120, 84, k), lerp(430, 385, k)), V(lerp(-10, 14, k), -4, 0), lerp(.1, .02, k));
      war(.03, .5, V(-300, 60, 170), 130); once('f1', .12, () => S('fly', 1, .8)); once('f2', .7, () => S('fly', .9, -.8));
      [[.15, 1.7, 1.5, .1, .02], [.5, -1.8, 1.3, -.05, .06], [.75, 1.5, -1.6, .22, -.03], [.95, -1.4, -1.6, .02, -.06], [.3, -.3, 1.9, -.12, .1]].forEach(([s, x, y, a, b], i) => pass(planes[i], (t - s) / 1.7, x, y, 4.5, a, b, 260, Math.sin(t * 2 + i) * .5));
      const w = ease((t - 1.15) / .12) * (1 - ease((t - 2.45) / .2)); beam(0, allies[0].position.clone().add(V(40, 5, -20)), V(-20, 14, 60), w); once('b', 1.15, () => { S('beam', 1.2, -.4); shake = 1.6; }); if (w > .5 && Math.random() < dt * 9) boom(V(R(-34, 4), 15, R(45, 78)), R(.4, .8), .5); once('b1', 1.35, () => tear(62, 1.5, -18)); once('b2', 2, () => { boom(foes[4].position.clone(), 1.6); shake = 1.2; });
    } else if (t < 5.7) { // 2막: 돌파
      const u = t - 2.7, z = 860 - u * 140, c = V(Math.sin(u * 1.5) * 16 - 30 + u * 10, 62 - u * 6, z); planes.slice(5).forEach(p => p.visible = false);
      hero.position.copy(c); hero.rotation.set(-.04, 0, Math.sin(u * 1.5 + 1.7) * -.5); hero.visible = true; layer(hero, 0);
      look(c.clone().add(V(Math.sin(u * 1.1) * 5, 3.8, 17 - u)), c.clone().add(V(0, -2, -50)), Math.sin(u * 1.7) * .13);
      [[1, -13, 2, -13], [2, 14, -2, -19], [3, -30, 7, -38], [4, 31, 6, -34]].forEach(([i, x, y, d]) => { const p = planes[i]; layer(p, 0); if (p.lost) return; p.visible = true; p.position.set(c.x + x + Math.sin(t * 2 + i) * 1.5, c.y + y, z + d); p.rotation.set(0, 0, Math.sin(t * 1.8 + i) * .3); });
      war(.022, .75, c.clone().add(V(0, 0, -30)), 34); fk -= dt; if (fk < 0) { fk = R(.09, .2); boom(c.clone().add(V(R(50), R(28), -R(35, 130))), R(.16, .34), .35, R()); shake = Math.max(shake, .35); }
      if (u > .2) beam(1, V(170, 40, z - 420), V(-260, 90, z - 60), .5 * (1 - ease((u - 1.1) / .2)) * ease((u - .2) / .1)); once('e0', 2.92, () => S('beam', .8, .6));
      pass(planes[5], (t - 3.05) / .75, .06, .04, 300, -1.7, 1.2, 4, .6, 1); once('e1', 3.35, () => S('fly', 1.2, -.7));
      once('w1', 3.95, () => { const p = planes[1]; boom(p.position, .95, 1.6, -.5); p.lost = 1; p.visible = false; shake = 2.6; burst(8, -.35, .08, 1.15, .95); S('metal', 1, -.5); onCue('hit'); });
      pass(planes[6], (t - 4.45) / .7, -.05, .05, 300, 1.7, 1.35, 4, -.8, 1); once('e2', 4.75, () => S('fly', 1.2, .8));
      once('w2', 5.05, () => { const p = planes[2]; boom(p.position, .8, 1.4, .5); p.lost = 1; p.visible = false; shake = 2.2; burst(6, .38, -.02, 1, .9); });
    } else if (t < 8.7) { // 3막: 갑판 위 저공 돌격, 피탄
      const u = t - 5.7, k = u / 3, z = lerp(345, -8, Math.pow(k, .92)), hit = t > 7, c = V(Math.sin(u * 2.2) * 9 - 3, 37 - Math.sin(k * 3) * 6 + ease((u - 2.3) / .7) * 13, z); planes.forEach(p => { if (p !== hero) p.visible = false; });
      hero.position.copy(c); hero.rotation.set(-.03, 0, Math.sin(u * 2.2 + 1.6) * -.6 + (hit ? .16 + Math.sin(t * 21) * .07 : 0)); look(c.clone().add(V(Math.sin(u * 1.6) * 3, 4.4, 15.5)), c.clone().add(V(0, -5, -34)), Math.sin(u * 2.2) * .12);
      gk -= dt; while (gk < 0) { gk += .021; const a = gun(); if (a.z < z + 10) { shot(a, c.clone().add(V(R(11), R(8), R(-6, 26))), 1, 420); if (Math.random() < .2) S('zap', .8, cl(a.x / 40, -1, 1)); } if (Math.random() < .3) shot(hero.localToWorld(V(Math.random() < .5 ? 3.4 : -3.4, 0, -4)), V(c.x + R(22), 10, z - R(90, 190)), 0, 700); }
      fk -= dt; if (fk < 0) { fk = R(.13, .26); const zz = z - R(28, 100); tear(cl(zz, -120, 180), R(.35, .75), R(30)); shake = Math.max(shake, .6); }
      once('d1', 6.2, () => { burst(4, .3, -.2, .8, .9); S('fly', .9, .5); }); once('hit', 7, () => { hero.tip.visible = false; hero.scar.visible = true; hero.burn = 1; boom(hero.localToWorld(V(5, 0, 0)), .3, 2.4, .4); pop(.12, 0, 1.25, 1.5, 1.1, 1.5, 30, 4.5); pops[pops.i].children[0] && burst(7, .15, 0, .8, .9); shake = 3.4; S('metal', 1.5, .4); S('alarm', 1); onCue('crack'); });
      once('d2', 7.75, () => { boom(c.clone().add(V(-14, -8, -26)), .8, 1.5, -.4); burst(6, -.3, -.15, .95, .9); shake = 2.3; }); once('tp', 8.2, () => { torp.visible = true; torp.position.copy(c); S('fly', .8, 0); }); if (torp.visible) torp.position.add(V(0, -26 * dt, -95 * dt));
    } else if (t < 11.35) { // 4막: 명중, 연쇄 폭발, 함체가 부러진다
      const u = t - 8.7; q = u > .35 && u < 1 ? .62 : 1; hero.position.set(lerp(0, 60, u / 2.6), 48 + u * 34, -10 - u * 120); hero.rotation.set(.32, -.3, -.7); hero.visible = true; layer(hero, 0);
      look(V(lerp(-255, -190, ease(u / 2.6)), lerp(112, 84, u / 2.6), lerp(150, 205, u / 2.6)), V(0, 8, lerp(-14, 0, u)), -.07 + u * .03); if (u < .38) torp.position.set(0, lerp(70, 12, u / .38), lerp(50, 0, u / .38)); else torp.visible = false; war(.05, .4, V(-300, 60, 170), 120);
      once('x1', 9.08, () => { tear(4, 2.5); shake = 4; onCue('flash'); burst(9, 0, 0, 1.25, 1.1); S('metal', 1.3); }); once('x2', 9.5, () => { tear(-52, 1.7, 18); shake = 2.6; }); once('x3', 9.8, () => { tear(84, 1.9, -22); shake = 3; burst(6, .3, .05, 1.1, 1); }); once('x4', 10.12, () => { tear(-120, 1.7, -8); S('groan', 1.4); });
      once('x5', 10.45, () => { tear(136, 2, 15); shake = 2.8; }); once('x6', 10.75, () => { tear(-178, 1.5, 22); burst(7, -.2, .05, 1.2, 1); shake = 2.6; }); once('br', 9.95, () => { broke = t; ship.cuts.forEach(c => c.visible = true); for (const s of [-24, 0, 24]) emitters.push({ o: ship.fore, p: V(s, 4, -4), s: 1.1 }, { o: ship.aft, p: V(s, 4, 4), s: 1.1 }); S('groan', 1.5); });
    } else { // 5막: 원자로 폭발, 테두리가 깨지고 전투기가 화면을 뚫고 나온다
      const u = t - 11.35, o = Math.max(0, t - 13), a = -.79 - Math.sin(o * .05) * .5, d = lerp(285, 360, ease(o / 9)); look(V(Math.sin(a) * d, lerp(78, 96, ease(o / 9)), Math.cos(a) * d), V(lerp(0, 14, ease(o / 4)), lerp(8, 22, ease(o / 4)), 34), .02); torp.visible = false; q = u > .5 && u < .85 ? .5 : 1;
      once('ri', 11.36, () => { S('rise', 1.3); hero.visible = false; }); if (u < .5) { core.visible = true; core.position.set(0, 6, 0); core.scale.setScalar(20 + Math.pow(u / .5, 3) * 420); shake = Math.max(shake, u * 2.5); }
      once('mega', 11.85, () => { core.visible = false; boom(V(0, 8, 0), 4.6, 0); for (let i = 0; i < 9; i++) boom(V(R(50), R(24), R(120)), R(1.6, 3.2), 0); const to = cam.position.clone().normalize();
        for (let i = 0; i < 130; i++) { const d = dir(1), p = d.clone().multiplyScalar(R(8, 62)).add(to.clone().multiplyScalar(48)); p.z += R(70); smoke.add(p, d.multiplyScalar(R(18, 75)), R(30, 58), 48, R(1, 2.7), HOT, i % 3 ? [.75, .2, .04] : BLK, 1, 1.5); }
        for (let i = 0; i < 46; i++) fire.add(dir(R(5, 50)).add(to.clone().multiplyScalar(55)), dir(R(20, 70)), R(30, 60), 40, R(.4, 1.1), HOT, ORG, .6, 1.5);
        S('mega'); S('glass', 1.4); S('metal', 1.4); shake = 7; burst(20, 0, 0, 1.45, 1.15); frame.t = t; ring.visible = true; ring.position.set(0, 8, 0); onCue('flash'); });
      if (u > .5 && u < 2.4) { const k = (u - .5) / 1.9; ring.scale.setScalar(20 + k * 620); ring.material.opacity = .85 * (1 - k); ring.rotation.set(-1.25, .25, 0); } else ring.visible = false;
      if (u > .5) { const k = (u - .72) / 1.05; pass(hero, k > 0 ? Math.pow(k, .8) : 0, .02, .02, 240, .55, 1.1, 3.6, .5 + Math.sin(t * 13) * .12, 1); if (k >= 1) hero.visible = false; } once('g2', 12.7, () => S('groan', 1.5)); once('hf', 12.15, () => S('fly', 1.7, -.6));
      if (t > END) { fk -= dt; if (fk < 0) { fk = R(1.4, 3.4); const f = Math.random() < .5; boom((f ? ship.fore : ship.aft).localToWorld(V(R(30), 10, (f ? -1 : 1) * R(10, 170))), R(.6, 1.5), .5, R()); shake = Math.max(shake, .5); } gk -= dt; while (gk < 0) { gk += .16; shot(allies[Math.random() * 8 | 0].position.clone(), foes[Math.random() * 9 | 0].position.clone(), 0); shot(foes[Math.random() * 9 | 0].position.clone(), allies[Math.random() * 8 | 0].position.clone(), 1); } }
    }
    if (t > 9.1 && t < END + 4) for (const [o, d] of [[ship.fore, -1], [ship.aft, 1]]) if (Math.random() < dt * (t < 12 ? 9 : 5)) { const p = o.localToWorld(V(R(38), R(4, 14), d * R(4, 180))); for (let i = 0; i < 9; i++) smoke.add(p, dir(R(4, 20)), R(9, 18), 26, R(.7, 1.6), HOT, RED, 1, 1.4); fire.add(p, O(), 34, 40, .25, HOT, ORG); }
    if (broke) { const u = t - broke, k = Math.min(u, 2.2) * 5 + Math.max(0, u - 1.9) * 9 / (1 + u * .05); const e = Math.min(k * 1.5, 125); ship.fore.position.set(-e * .1, -e * .2, -e * .55); ship.fore.rotation.set(-e * .0042, e * .0022, -e * .0035); ship.aft.position.set(e * .1, e * .06, e * .5); ship.aft.rotation.set(-e * .0034, 0, e * .0045); }
    if (hero.burn && hero.visible) { const w = hero.localToWorld(V(3.3, 0, .8)), F = hero.ly ? popfx : smoke; for (let i = 0; i < 2; i++) F.add(w, dir(2), R(.9, 1.8), 3.4, R(.3, .8), HOT, RED, .85); F.add(w, dir(1.5), R(1, 2), 3.5, R(.5, 1.1), [.2, .1, .07], BLK, .5); }
    pops.forEach((g, i) => { const e = g.q; if (!e) return; e.u += dt; const k = Math.pow(cl(e.u / e.dur), 1.35); g.visible = e.u > 0 && k < 1; if (k >= 1) { g.q = null; return; } if (!g.visible) return; const z = 1 / lerp(1 / e.z0, 1 / e.z1, k); g.position.copy(scr(lerp(e.x0, e.x1, k), lerp(e.y0, e.y1, k), z)); g.rotation.x += g.w.x * dt; g.rotation.y += g.w.y * dt; g.rotation.z += g.w.z * dt; if (i % 2 && Math.random() < dt * 42) popfx.add(g.position, dir(.4), g.scale.x * 1.4, 2, R(.2, .45), HOT, RED, .75); });
    if (frame.t) { const u = t - frame.t; frame.p.forEach(p => { p.m.position.set(p.x + p.v.x * u, p.y + p.v.y * u, 0); p.m.rotation.set(p.r.x * u, p.r.y * u, p.r.z * u); p.m.scale.setScalar(1 + u * 1.6); }); }
    emit(dt); [smoke, fire, popfx].forEach(p => p.step(dt));
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), fw = V(0, 0, 1), one = V(1, 1, 1), nil = O();
    shots.forEach((L, j) => { L.forEach((s, i) => { s.life -= dt; if (s.life > 0) { s.p.addScaledVector(s.v, dt); qn.setFromUnitVectors(fw, s.v.clone().normalize()); m.compose(s.p, qn, one); } else m.compose(s.p, qn, nil); tracers[j].setMatrixAt(i, m); }); tracers[j].instanceMatrix.needsUpdate = true; });
    chunks.forEach((c, i) => { c.life -= dt; if (c.life > 0) c.p.addScaledVector(c.v, dt); m.compose(c.p, qn.setFromEuler(new THREE.Euler(c.r.x * t, c.r.y * t, 0)), c.life > 0 ? V(c.s, c.s, c.s) : nil); debris.setMatrixAt(i, m); }); debris.instanceMatrix.needsUpdate = true;
    cues(t > .5 && t < 2.5 ? '목표, 나태함.' : t > 7.25 && t < 8.9 ? '날개가 찢겨도 기수는 돌리지 않는다.' : ''); once('title', END, () => onCue('title')); return q;
  }
  const blk = () => blk.m ||= new THREE.MeshBasicMaterial({ color: 0x1a120c, transparent: true, opacity: .3, side: 2 });
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (w && (w !== W || h !== H)) { W = w; H = h; ren.setPixelRatio(ratio); ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 72 : 52; cam.updateProjectionMatrix(); const f = frame.t; layFrame(); frame.t = f; }
    [smoke, fire, popfx].forEach(p => p.m.uniforms.h.value = H * ratio / (2 * Math.tan(cam.fov * Math.PI / 360))); planet.pm.material.uniforms.t.value = t; sky.position.copy(cam.position);
    const sp = cam.position.clone(), sq = cam.quaternion.clone(); if (shake > .02) { cam.position.add(V(R(shake * .32), R(shake * .32), R(shake * .2))); cam.rotateZ(R(shake * .011)); }
    ren.clear(); cam.layers.set(0); ren.render(scene, cam);
    const on = !frame.t || t - frame.t < 1.6; if (on) ren.render(frame.s, frame.c);
    if (!frame.t) { // 테두리 위에 떨어지는 그림자
      cam.layers.set(1); popfx.o.visible = false; scene.overrideMaterial = blk(); cam.setViewOffset(W, H, -W * .012, -H * .028, W, H); ren.setScissorTest(true);
      for (const r of [[0, 0, W, iy], [0, H - iy, W, iy], [0, iy, ix, H - 2 * iy], [W - ix, iy, ix, H - 2 * iy]]) { ren.setScissor(...r); ren.clearDepth(); ren.render(scene, cam); } ren.setScissorTest(false); cam.clearViewOffset(); scene.overrideMaterial = null; popfx.o.visible = true;
    }
    ren.clearDepth(); cam.layers.set(1); ren.render(scene, cam); cam.position.copy(sp); cam.quaternion.copy(sq); cam.updateMatrixWorld();
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); if (document.hidden) { last = now; return; } const d = Math.min(.1, (now - last) / 1000 || .016); last = now;
    slow = slow * .94 + (d > .03 ? 1 : 0) * .06; if (slow > .6 && ratio > .7) { ratio = Math.max(.7, ratio * .75); W = 0; slow = 0; }
    for (let r = d * speed; r > 0; r -= .034) speed = step(Math.min(.034, r)); draw();
  }
  const begin = () => { reset(); frame.t = 0; cam.aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1); draw(); };
  return {
    Snd, END, get time() { return t; },
    // hold: 첫 장면만 그리고 멈춰 둔다(소리를 켜고 시작하기를 기다릴 때)
    play(cv, h, still, hold) {
      canvas = cv; onCue = h.onCue; cap = ''; cues = s => { if (s !== cap) { cap = s; h.onText(s); } }; if (!window.THREE) return false;
      try { if (!ren) { ratio = Math.min(1.5, devicePixelRatio || 1); build(); } begin(); } catch (e) { console.warn('film', e); ren = null; return false; }
      if (still) { this.warp(); return true; } if (hold) { while (t < .02) step(.02); draw(); return true; } last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); return true;
    },
    seek(s) { cancelAnimationFrame(raf); if (s < t) begin(); while (t < s) step(1 / 30); draw(); },
    warp() { if (!ren) return; const on = Snd.on, f = onCue; Snd.on = false; onCue = c => c === 'title' && f(c); while (t < END + .1) step(1 / 20); Snd.on = on; onCue = f; draw(); },
    stop() { cancelAnimationFrame(raf); raf = 0; Snd.quiet(); }
  };
})();
