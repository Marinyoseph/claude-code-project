// 오프닝 전투 장면. Three.js r128. Film.play(canvas, {onCue}) / Film.stop() / Film.seek(초)
const Film = (() => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = (a = 1, b) => b === undefined ? (Math.random() - .5) * 2 * a : a + Math.random() * (b - a);
  const lerp = (a, b, k) => a + (b - a) * k, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = k => { k = cl(k); return k * k * (3 - 2 * k); };
  const HZ = 0xe08a4c, END = 25.5;
  let ren, scene, cam, sea, sky, light, fire, smoke, tracers, debris, carrier, planes, hero, bomb, ships, t = 0, last = 0, raf = 0, wrecks, shake = 0, cues, onCue = () => {}, fired, chunks, shots, emitters, W = 0, H = 0, slow = 0, ratio = 1, canvas;

  /* ---------- 소리 ---------- */
  let ac, out, engine, noise;
  const Snd = {
    on: false,
    toggle() {
      this.on = !this.on;
      try {
        if (!ac) {
          ac = new (window.AudioContext || window.webkitAudioContext)();
          out = ac.createGain(); out.gain.value = 0;
          const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
          noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
          const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          engine = ac.createGain(); engine.gain.value = .16; engine.connect(out);
          const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(engine);
          for (const f of [58, 61.5, 117]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }
          const w = ac.createBufferSource(); w.buffer = noise; w.loop = true; const wg = ac.createGain(); wg.gain.value = .5; w.connect(wg); wg.connect(lp); w.start();
        }
        ac.resume(); out.gain.setTargetAtTime(this.on ? .8 : 0, ac.currentTime, .08);
      } catch (e) { this.on = false; }
      return this.on;
    },
    burst(freq, dur, vol, drop) {
      if (!this.on || !ac) return;
      const n = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, n); f.frequency.exponentialRampToValueAtTime(60, n + dur);
      g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.001, n + dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(n, Math.random()); s.stop(n + dur);
      if (drop) { const o = ac.createOscillator(), h = ac.createGain(); o.frequency.setValueAtTime(110, n); o.frequency.exponentialRampToValueAtTime(28, n + dur * .7); h.gain.setValueAtTime(vol, n); h.gain.exponentialRampToValueAtTime(.001, n + dur * .8); o.connect(h); h.connect(out); o.start(n); o.stop(n + dur); }
    },
    quiet() { this.on = false; if (out) out.gain.setTargetAtTime(0, ac.currentTime, .15); }
  };

  /* ---------- 입자 ---------- */
  function puffTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 7, d = Math.random() * 30, r = R(12, 30), px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d;
      const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(c);
  }
  class Puffs {
    constructor(n, add, tex) {
      this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 }));
      const g = this.g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('c', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      g.setAttribute('s', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      this.m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { tx: { value: tex }, h: { value: 600 }, fog: { value: new THREE.Color(HZ) }, fk: { value: add ? 0 : 1 } },
        vertexShader: 'attribute vec4 c;attribute vec2 s;uniform float h;varying vec4 vc;varying float r;varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=c.a<=0.?0.:min(1000.,s.x*h/max(1.,-m.z));vc=c;vc.a*=smoothstep(3.,16.,-m.z);r=s.y;f=clamp((-m.z-150.)/2400.,0.,.75);}',
        fragmentShader: 'uniform sampler2D tx;uniform vec3 fog;uniform float fk;varying vec4 vc;varying float r;varying float f;void main(){vec2 p=gl_PointCoord-.5;p=mat2(cos(r),-sin(r),sin(r),cos(r))*p+.5;vec4 x=texture2D(tx,p);float a=x.a*vc.a;if(a<.004)discard;gl_FragColor=vec4(mix(vc.rgb*(1.12-.35*p.y),fog,f*fk),a);}'
      });
      this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false;
    }
    add(pos, vel, size, grow, life, a, b, alpha = 1, up = 0) {
      const q = this.p[this.i = (this.i + 1) % this.n];
      Object.assign(q, { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, size, grow, life, max: life, a, b, alpha, up, r: Math.random() * 6, vr: R(.5) });
    }
    step(dt) {
      const P = this.g.attributes.position.array, C = this.g.attributes.c.array, S = this.g.attributes.s.array, drag = Math.exp(-1.1 * dt);
      this.p.forEach((q, i) => {
        if (q.life <= 0) { C[i * 4 + 3] = 0; return; }
        q.life -= dt; q.vx *= drag; q.vy = q.vy * drag + q.up * dt; q.vz *= drag;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.size += q.grow * dt; q.r += q.vr * dt;
        const k = 1 - Math.max(0, q.life / q.max), m = Math.min(1, k * 2.2);
        P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z;
        for (let j = 0; j < 3; j++) C[i * 4 + j] = lerp(q.a[j], q.b[j], m);
        C[i * 4 + 3] = q.alpha * Math.min(1, k * 14) * Math.pow(1 - k, 1.1); S[i * 2] = q.size; S[i * 2 + 1] = q.r;
      });
      for (const k of ['position', 'c', 's']) this.g.attributes[k].needsUpdate = true;
    }
    clear() { this.p.forEach(q => q.life = 0); }
  }
  const HOT = [1, .82, .45], ORG = [.95, .3, .06], BLK = [.07, .055, .05], GRY = [.3, .24, .21], WHT = [.93, .86, .78];

  function boom(pos, s = 1, loud = 1) {
    fire.add(pos, V(0, 0, 0), 34 * s, 60 * s, .22, [1, .95, .8], HOT, 1);
    for (let i = 0; i < 16 + 8 * s; i++) { const d = V(R(), R(.9) + .35, R()).multiplyScalar(R(8, 26) * s); fire.add(pos, d, R(5, 11) * s, 14 * s, R(.35, 1), HOT, ORG, .9, 6); }
    for (let i = 0; i < 12 + 8 * s; i++) { const d = V(R(), R(.7) + .55, R()).multiplyScalar(R(4, 17) * s); smoke.add(pos, d, R(6, 13) * s, 9 * s, R(1.8, 4.2), [.5, .18, .07], BLK, .85, 3); }
    for (let i = 0; i < 9 * s; i++) chunk(pos, V(R(), R(.3, 1.5), R()).multiplyScalar(R(14, 42) * Math.sqrt(s)), R(.3, 1.1) * s);
    light.position.copy(pos); light.intensity = 5 * s; Snd.burst(900, 1.1 + s * .5, Math.min(1, .35 * loud * (1 + s * .3)), s > .7);
  }
  function splash(pos, s = 1) { for (let i = 0; i < 16 * s; i++) smoke.add(V(pos.x + R(3 * s), 1, pos.z + R(3 * s)), V(R(4), R(12, 40) * s, R(4)), R(4, 8) * s, 6, R(.9, 1.9), WHT, [.7, .6, .54], .75, -26); }
  function flak(pos, s = 1) {
    fire.add(pos, V(0, 0, 0), 9 * s, 26, .16, HOT, ORG, 1);
    for (let i = 0; i < 7; i++) smoke.add(pos, V(R(7), R(7), R(7)), R(5, 9) * s, 5, R(1.6, 3.2), [.22, .12, .09], BLK, .85, .5);
    Snd.burst(500, .35, .16);
  }
  function chunk(pos, vel, s) { const c = chunks[chunks.i = (chunks.i + 1) % chunks.length]; c.p.copy(pos); c.v.copy(vel); c.s = s; c.life = 3.5; c.r.set(R(3), R(3), R(3)); }
  function shot(from, to, sp = 420) { const s = shots[shots.i = (shots.i + 1) % shots.length], d = to.clone().sub(from); s.life = Math.min(1.6, d.length() / sp * 1.15); s.p.copy(from); s.v.copy(d.normalize().multiplyScalar(sp)); }

  /* ---------- 모형 ---------- */
  const mat = (c, o = {}) => new THREE.MeshPhongMaterial({ color: c, flatShading: true, shininess: 18, specular: 0x553322, ...o });
  function slab(pts, th) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: .08, bevelThickness: .07, bevelSegments: 1 }); g.rotateX(Math.PI / 2); return g; }
  function plane() {
    const g = new THREE.Group(), body = mat(0x4e6260), belly = mat(0x8fa09a), dark = mat(0x1d1a19), red = mat(0xc62d17);
    const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    const prof = [[0, 4.9], [.16, 4.7], [.42, 3], [.72, .8], [.86, -1.2], [.9, -2.6], [.86, -3.3], [.62, -3.55], [0, -3.6]].map(p => new THREE.Vector2(p[0], p[1]));
    const fg = new THREE.LatheGeometry(prof.reverse(), 12); fg.rotateX(Math.PI / 2); add(fg, body).scale.y = 1.12;
    add(new THREE.CylinderGeometry(.93, .9, .5, 12).rotateX(Math.PI / 2), red, 0, 0, -2.85);
    add(new THREE.ConeGeometry(.3, .8, 8).rotateX(-Math.PI / 2), belly, 0, 0, -3.9);
    const can = add(new THREE.SphereGeometry(.6, 10, 6), mat(0x9fc0bd, { shininess: 120, specular: 0xffffff, transparent: true, opacity: .8 }), 0, .82, -.3); can.scale.set(.8, .8, 2);
    for (const z of [-1.1, -.4, .35]) add(new THREE.TorusGeometry(.5, .035, 4, 10, Math.PI), body, 0, .82, z);
    const inner = s => slab([[0, -1.7], [s * 3.4, -1.45], [s * 3.4, .75], [0, 1.1]], .2), tip = s => slab([[s * 3.4, -1.45], [s * 6, -1.0], [s * 6.5, -.5], [s * 6.2, .35], [s * 3.4, .75]], .15);
    add(inner(-1), body, 0, -.2, 0); add(inner(1), body, 0, -.2, 0); add(tip(-1), body, 0, -.2, 0);
    g.tip = add(tip(1), body, 0, -.2, 0);
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(1.3, .03, .5), red, s * 4.6, -.08, -.35); add(new THREE.CylinderGeometry(.06, .06, 1.2).rotateX(Math.PI / 2), dark, s * 2.6, -.3, -2); }
    add(slab([[-2.3, 3.8], [-1.9, 3.3], [1.9, 3.3], [2.3, 3.8], [2, 4.6], [-2, 4.6]], .1), body, 0, .15, 0);
    const fin = new THREE.Mesh(slab([[0, 3.2], [1.1, 3.7], [1.9, 4.1], [1.9, 4.8], [0, 4.8]], .1), red); fin.rotation.z = Math.PI / 2; g.add(fin);
    g.prop = add(new THREE.CircleGeometry(2, 20), new THREE.MeshBasicMaterial({ color: 0x2a1d18, transparent: true, opacity: .22, side: 2, depthWrite: false }), 0, 0, -3.75);
    g.blade = add(new THREE.BoxGeometry(3.9, .2, .05), dark, 0, 0, -3.78);
    g.bomb = add(new THREE.CylinderGeometry(.32, .2, 2.2, 8).rotateX(Math.PI / 2), dark, 0, -1.15, -.4);
    g.scars = new THREE.Group(); g.scars.visible = false; g.add(g.scars);
    for (let i = 0; i < 16; i++) { const h = new THREE.Mesh(new THREE.CircleGeometry(R(.07, .24), 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120c0a })); h.position.set(R(3), -.02, R(-1.2, .6)); g.scars.add(h); }
    const stump = new THREE.Mesh(new THREE.ConeGeometry(.7, 1.1, 5).rotateZ(-Math.PI / 2), dark); stump.scale.set(1, .22, 1.3); stump.position.set(3.6, -.3, -.3); g.scars.add(stump);
    g.v = V(0, 0, 0); g.burn = 0; scene.add(g); return g;
  }
  function hull(len, w, h, bow) {
    const s = new THREE.Shape(); s.moveTo(-w * .42, len / 2); s.lineTo(w * .42, len / 2); s.lineTo(w / 2, len * .3); s.lineTo(w / 2, -len * .25); s.quadraticCurveTo(w * .4, -len * .42, 0, -len / 2 - bow); s.quadraticCurveTo(-w * .4, -len * .42, -w / 2, -len * .25); s.lineTo(-w / 2, len * .3);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 }); g.rotateX(Math.PI / 2); g.translate(0, h, 0);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = cl(p.getY(i) / h); p.setX(i, p.getX(i) * lerp(.7, 1, k)); p.setZ(i, p.getZ(i) * lerp(.93, 1, k)); } g.computeVertexNormals(); return g;
  }
  function deckTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 1792; const x = c.getContext('2d');
    x.fillStyle = '#5b4a3e'; x.fillRect(0, 0, 256, 1792);
    for (let y = 0; y < 1792; y += 7) { x.fillStyle = `rgba(${y % 14 ? '20,12,8' : '190,150,110'},${R(.05, .22)})`; x.fillRect(0, y, 256, 5); }
    x.fillStyle = '#e6d8c4'; for (let y = 60; y < 1740; y += 86) x.fillRect(122, y, 12, 48);
    x.fillRect(14, 20, 6, 1750); x.fillRect(236, 20, 6, 1750);
    x.strokeStyle = 'rgba(20,14,10,.8)'; x.lineWidth = 5; for (const y of [330, 860, 1390]) x.strokeRect(70, y, 116, 120);
    x.fillStyle = '#c62d17'; x.beginPath(); x.arc(128, 190, 58, 0, 7); x.fill(); x.fillStyle = '#e6d8c4'; x.font = '900 60px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('懶', 128, 194);
    return new THREE.CanvasTexture(c);
  }
  function makeCarrier() {
    const g = new THREE.Group(), st = mat(0x5a5552), dk = mat(0x35302e), lt = mat(0x7a716a);
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    add(hull(240, 27, 15, 8), st, 0, -2, 0); add(hull(241, 27.6, 3, 8), mat(0x6b2417), 0, -2, 0);
    for (let z = -95; z <= 100; z += 13) for (const s of [-1, 1]) add(new THREE.BoxGeometry(.6, 4, 7), dk, s * 13.4, 10.5, z);
    const top = mat(0xffffff, { map: deckTex(), shininess: 4 }); add(new THREE.BoxGeometry(34, 1.4, 236), [dk, dk, top, dk, dk, dk], 0, 14.6, 0);
    add(new THREE.BoxGeometry(6, 9, 26), lt, 14.5, 19.5, -12); add(new THREE.BoxGeometry(7, 3, 14), st, 14.2, 25.4, -17); add(new THREE.BoxGeometry(5, 4, 8), lt, 14.4, 28.6, -17);
    add(new THREE.BoxGeometry(7.1, .8, 11), dk, 14.2, 26.6, -17.5);
    const fu = add(new THREE.CylinderGeometry(2.6, 3.1, 11, 10), dk, 14.8, 28, 0); fu.scale.z = 1.7; fu.rotation.z = -.15;
    add(new THREE.CylinderGeometry(.25, .4, 20, 5), dk, 14.5, 38, -11); add(new THREE.BoxGeometry(9, .3, .3), dk, 14.5, 41, -11); add(new THREE.BoxGeometry(6, .3, .3), dk, 14.5, 44, -11);
    g.guns = [];
    for (const z of [-85, -58, 32, 60, 88]) for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(3, 2.2, 1.6, 8), st, s * 18, 13, z); const b = add(new THREE.CylinderGeometry(.22, .28, 6, 5), dk, s * 18.6, 16, z); b.rotation.z = -s * .6; g.guns.push(V(s * 20, 18, z)); }
    for (let i = 0; i < 7; i++) { const p = new THREE.Group(); p.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 8), dk), new THREE.Mesh(new THREE.BoxGeometry(9, .3, 2), st)); p.position.set(-9 + (i % 2) * 9, 16.4, 48 + i * 9); p.rotation.y = .5; g.add(p); }
    g.holes = []; for (const [x, z, r] of [[-3, -20, 9], [4, 30, 7], [-5, 70, 8], [2, -72, 6]]) { const o = add(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d0806 }), x, 15.45, z); o.visible = false; g.holes.push(o); for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(1.3, R(3, 6), 4), dk); const a = i * 1.26; s.position.set(Math.cos(a) * r * .9, 1, Math.sin(a) * r * .9); s.rotation.set(R(.7), 0, -Math.cos(a) * .8); o.add(s); } }
    scene.add(g); return g;
  }
  function escort(x, z, ry) {
    const g = new THREE.Group(), st = mat(0x554f4c), dk = mat(0x302b2a), a = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); };
    a(hull(100, 11, 8, 6), st, 0, -1.5, 0); a(new THREE.BoxGeometry(6, 6, 14), st, 0, 9.5, -16); a(new THREE.BoxGeometry(5, 3, 7), dk, 0, 14, -17);
    for (const z of [0, 14]) a(new THREE.CylinderGeometry(1.7, 2, 9, 8), dk, 0, 11, z); a(new THREE.CylinderGeometry(.2, .3, 14, 4), dk, 0, 20, -13);
    for (const z of [-34, 30, 40]) { a(new THREE.BoxGeometry(4, 2.6, 5), st, 0, 7.6, z); a(new THREE.CylinderGeometry(.25, .3, 7, 5).rotateX(1.2), dk, 0, 9, z - 4); }
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); return g;
  }

  function build() {
    ren = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(HZ, 250, 3200);
    cam = new THREE.PerspectiveCamera(50, 1, .5, 9000);
    scene.add(new THREE.HemisphereLight(0xffb98a, 0x1d3a3c, .75)); const sun = new THREE.DirectionalLight(0xffc48a, 1.5); sun.position.set(-500, 260, -900); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9a5a48, .5); rim.position.set(300, 200, 600); scene.add(rim);
    light = new THREE.PointLight(0xff8a3a, 0, 420, 1.6); scene.add(light);
    const S = '.normalize(vec3(-.42,.1,-.9))';
    const SK = `vec3 skyc(vec3 d){float h=max(d.y,0.);vec3 c=mix(vec3(.97,.66,.36),vec3(.74,.27,.15),smoothstep(0.,.2,h));c=mix(c,vec3(.24,.13,.14),smoothstep(.14,.62,h));float s=max(dot(d,normalize(vec3(-.42,.085,-.9))),0.);c+=vec3(1.,.62,.3)*(pow(s,14.)*.42+pow(s,1400.)*1.6);return c;}`;
    const NS = 'float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return ns(p)*.5+ns(p*2.1)*.27+ns(p*4.3)*.15+ns(p*8.7)*.08;}';
    sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 20), new THREE.ShaderMaterial({ side: 1, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SK + NS + 'uniform float t;varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=skyc(n);float h=max(n.y,.0);vec2 u=n.xz/(h+.16);float k=smoothstep(.5,.78,fb(u*1.3+t*.012))*smoothstep(.015,.12,h);float e=smoothstep(.5,.62,fb(u*1.3+t*.012));c=mix(c,vec3(.2,.1,.1),k*.75);c+=vec3(.5,.19,.07)*e*(1.-k)*smoothstep(.02,.1,h)*.5;gl_FragColor=vec4(c,1.);}' }));
    scene.add(sky);
    sea = new THREE.Mesh(new THREE.PlaneGeometry(6400, 6400, 150, 150).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, glow: { value: 0 }, gp: { value: V(0, 0, 0) } },
      vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: SK + NS + `uniform float t;uniform float glow;uniform vec3 gp;varying vec3 w;float hh(vec2 p){return fb(p*.035+vec2(t*.12,t*.35))*5.+fb(p*.16-vec2(t*.5,t*.2))*1.5+fb(p*.6+t*.6)*.35;}
      void main(){vec3 v=cameraPosition-w;float D=length(v);v/=D;float e=.6+D*.004;vec2 p=w.xz;float h=hh(p);vec3 n=normalize(vec3(h-hh(p+vec2(e,0.)),e*1.35,h-hh(p+vec2(0.,e))));n=normalize(mix(n,vec3(0,1,0),clamp(D/3800.,0.,.8)));
      float fr=pow(1.-max(dot(n,v),0.),4.);vec3 r=reflect(-v,n);r.y=abs(r.y);vec3 c=mix(vec3(.03,.13,.145),vec3(.09,.25,.25),smoothstep(2.,5.,h)*.7);c=mix(c,skyc(r),clamp(fr*.85+.08,0.,1.));
      float s=max(dot(r,normalize(vec3(-.42,.085,-.9))),0.);c+=vec3(1.,.6,.3)*pow(s,90.)*.9;c+=vec3(.85,.72,.62)*smoothstep(4.55,5.4,h)*.45*(1.-clamp(D/900.,0.,1.));
      float g=glow/(1.+dot(w-gp,w-gp)*.00012);c+=vec3(1.,.36,.08)*g*(.15+max(0.,1.-n.y)*2.4);
      c=mix(c,vec3(.9,.52,.29),smoothstep(500.,3100.,D));gl_FragColor=vec4(c,1.);}`
    })); scene.add(sea);
    const tx = puffTex(); smoke = new Puffs(2600, false, tx); fire = new Puffs(1100, true, tx); scene.add(smoke.o, fire.o); smoke.o.renderOrder = 2; fire.o.renderOrder = 3;
    shots = Array.from({ length: 150 }, () => ({ life: 0, p: V(0, 0, 0), v: V(0, 0, 0) })); shots.i = 0;
    tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(.32, .32, 11), new THREE.MeshBasicMaterial({ color: 0xffd08a, fog: false }), 150); tracers.frustumCulled = false;
    chunks = Array.from({ length: 110 }, () => ({ life: 0, p: V(0, 0, 0), v: V(0, 0, 0), r: V(0, 0, 0), s: 1 })); chunks.i = 0;
    debris = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.3), mat(0x2a211e), 110); debris.frustumCulled = false; scene.add(tracers, debris);
    carrier = makeCarrier(); ships = [escort(-190, -170, .12), escort(230, 60, -.1), escort(-330, 260, .2), escort(150, -420, 0)];
    wrecks = Array.from({ length: 26 }, (_, i) => { const a = Math.random() * 6.3, d = R(45, 150), w = new THREE.Mesh(i % 3 ? new THREE.BoxGeometry(R(2, 7), .7, R(1, 4)) : slab([[0, -1.7], [6, -1], [6.4, .4], [0, 1.1]], .25), mat(i % 3 ? 0x2a1f1a : 0x4e6260)); w.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); w.rotation.y = a * 3; scene.add(w); return w; });
    planes = Array.from({ length: 6 }, plane); hero = planes[0];
    bomb = new THREE.Mesh(new THREE.CylinderGeometry(.55, .3, 3, 8).rotateX(Math.PI / 2), mat(0x1a1614)); scene.add(bomb);
  }
  function reset() {
    wrecks.forEach(w => w.visible = false);
    t = 0; shake = 0; fired = new Set(); emitters = []; smoke.clear(); fire.clear(); [...shots, ...chunks].forEach(s => s.life = 0);
    carrier.rotation.set(0, 0, 0); carrier.position.set(0, 0, 0); carrier.holes.forEach(h => h.visible = false); light.intensity = 0; bomb.visible = false;
    planes.forEach(p => { p.visible = true; p.burn = 0; p.lost = 0; p.tip.visible = true; p.scars.visible = false; p.bomb.visible = true; p.rotation.set(0, 0, 0); });
    // 함대 곳곳에서 이미 연기가 오른다
    emitters.push({ o: ships[0], p: V(0, 12, 10), s: 1.2 }, { o: ships[3], p: V(0, 12, 0), s: 1.5 });
    for (let i = 0; i < 90; i++) emit(1 / 12, 6 - i / 15);
  }
  const once = (k, at, f) => { if (t >= at && !fired.has(k)) { fired.add(k); f(); } };
  function emit(dt) {
    for (const e of emitters) if (Math.random() < dt * 13) {
      const p = e.o.localToWorld(e.p.clone()); p.x += R(3 * e.s); p.z += R(3 * e.s);
      smoke.add(p, V(R(3) + 9, R(18, 32) * Math.sqrt(e.s), R(3)), R(6, 11) * e.s, 7.5 * e.s, R(5, 10), [.46, .15, .06], BLK, .8, 7);
      fire.add(p, V(R(2), R(6, 14), R(2)), R(6, 10) * e.s, 3, R(.4, .8), HOT, ORG, .8, 5);
      if (e.s > 1) fire.add(p, V(R(3), R(3, 8), R(3)), R(9, 13) * e.s, 2, .5, ORG, ORG, .5, 5);
    }
  }
  const look = (p, q, roll = 0) => { cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(q); cam.rotateZ(roll); };
  const hurt = () => { hero.tip.visible = false; hero.scars.visible = true; hero.burn = 1; };
  const wreck = (i, k) => { carrier.holes[i].visible = true; const h = carrier.holes[i].position; const w = carrier.localToWorld(h.clone()); boom(w.setY(w.y + 4), k); emitters.push({ o: carrier, p: V(h.x, 16, h.z), s: 1 + k * .55 }); shake = Math.max(shake, k * 1.3); };
  let fk = 0, gk = 0;
  const form = [[0, 0, 0], [-15, 3, -17], [17, -3, -26], [-38, 7, 32], [33, 5, -44], [2, 11, 46]];

  function step(dt) {
    t += dt; shake *= Math.exp(-2.6 * dt); light.intensity *= Math.exp(-4.5 * dt); let q = 1;
    planes.forEach((p, i) => { p.blade.rotation.z += dt * 47; });
    if (t < 9.6) { // 1·2막: 편대 접근, 대공포화
      const z = 1150 - t * 62, y = 128;
      planes.forEach((p, i) => { if (p.lost) return; const f = form[i], a = t * 1.3 + i * 2; p.position.set(f[0] + Math.sin(a) * 1.5, y + f[1] + Math.cos(a * .8) * 1.3, z + f[2]); p.rotation.set(0, 0, Math.sin(a) * .07); });
      if (t < 4.2) { const k = ease(t / 4.2); look(V(lerp(-30, -15, k), y + lerp(7, 14, k), z + lerp(92, 74, k)), V(lerp(8, 2, k), y - 12, z - 160), .03); }
      else { const k = (t - 4.2) / 5.4; look(V(lerp(15, -14, ease(k)), y + lerp(5, 2.5, k), z + lerp(23, 19, k)), V(lerp(-7, 5, ease(k)), y - 1.5, z - 30), lerp(-.06, .08, k)); }
      if (t > 2.4) { fk -= dt; if (fk < 0) { fk = t > 4.2 ? R(.04, .1) : .2; flak(V(R(85), y + R(34), z - R(-15, 130)), R(.8, 1.4)); if (t > 4.2) shake = Math.max(shake, .22); } }
      if (t > 3.4) { gk -= dt; while (gk < 0) { gk += .035; const a = V(R(300), 12, z - R(420, 700)); shot(a, V(R(48), y + R(26), z + R(-20, 40)), 520); } }
      once('w1', 5.7, () => { const p = planes[1]; p.lost = 1; p.v.set(-7, -3, -60); boom(p.position, .85); shake = 1.2; p.burn = 2.4; p.tip.visible = false; onCue('hit'); });
      once('w2', 7.7, () => { const p = planes[2]; p.lost = 1; p.v.set(8, -2, -62); boom(p.position, .7); shake = 1; p.burn = 2.4; p.tip.visible = false; });
      once('w3', 8.7, () => { const p = planes[4]; p.lost = 1; p.v.set(4, 4, -56); boom(p.position, 1.1); p.visible = false; p.burn = 0; shake = .9; });
    } else if (t < 15.2) { // 3막: 급강하, 피탄
      const k = (t - 9.6) / 5.6, a = V(6, 300, 520), b = V(-3, 62, 34), e = Math.pow(k, 1.15);
      hero.position.lerpVectors(a, b, e); hero.position.x += Math.sin(t * 2.1) * 3; const hit = t > 11.9;
      hero.rotation.set(-.46 - Math.sin(t * 3) * .02, 0, Math.sin(t * 2.1 + 1) * .16 + (hit ? .22 + Math.sin(t * 17) * .05 : 0));
      const back = V(lerp(5, 2.5, k), 5.2, lerp(21, 15, k)).applyEuler(new THREE.Euler(-.46, 0, 0)).add(hero.position);
      look(back, hero.position.clone().add(V(-1, -13 + 4 * k, -30)), (hit ? .1 : 0) + Math.sin(t * 2.1) * .06);
      planes.forEach((p, i) => { if (i && !p.lost) p.visible = false; });
      fk -= dt; if (fk < 0) { fk = R(.05, .12); flak(hero.position.clone().add(V(R(42), R(20) - 14, -R(20, 110))), R(.7, 1.2)); shake = Math.max(shake, .25); }
      gk -= dt; while (gk < 0) { gk += .026; const g = carrier.guns[Math.random() * 10 | 0]; shot(g, hero.position.clone().add(V(R(16), R(12), R(-6, 30))), 460); if (Math.random() < .25) { fire.add(g, V(0, 5, 0), 4, 5, .12, HOT, ORG, 1); Snd.burst(1800, .09, .12); } }
      once('hit', 11.9, () => { hurt(); const w = hero.localToWorld(V(4, 0, 0)); boom(w, .32, 1.6); for (let i = 0; i < 8; i++) chunk(w, V(R(12), R(12), R(6, 26)), R(.2, .6)); shake = 2; onCue('crack'); });
      once('hit2', 13.1, () => { boom(hero.localToWorld(V(-2.5, -.6, 0)), .2, 1.4); shake = 1.5; onCue('hit'); });
      once('drop', 14.5, () => { hero.bomb.visible = false; bomb.visible = true; bomb.position.copy(hero.position).add(V(0, -2, 0)); });
      if (t > 14.5) { bomb.position.add(V(0, -30 * dt, -52 * dt)); bomb.rotation.x = -.7; }
    } else if (t < 19.4) { // 4막: 명중
      const u = t - 15.2; q = u > .8 && u < 1.7 ? .5 : 1;
      hero.position.set(lerp(-3, -60, ease(u / 4)), 52 + u * u * 5, 60 - u * 78); hero.rotation.set(lerp(-.3, .28, ease(u / 1.6)), .2, lerp(0, .75, ease(u / 2)));
      if (u < .95) bomb.position.set(-3, lerp(62, 15, Math.pow(u / .95, 1.3)), lerp(30, -20, u / .95));
      look(V(-58 - u * 3, 24 + u * 2.4, 78 + u * 7), V(-2, lerp(38, 22, ease(u / 1.1)), -16), -.05);
      once('b1', 16.15, () => { bomb.visible = false; wreck(0, 2.3); shake = 3; onCue('flash'); });
      once('b2', 16.9, () => { wreck(1, 1.5); shake = 2.2; }); once('b3', 17.6, () => { wreck(2, 1.9); shake = 2.6; onCue('hit'); }); once('b4', 18.5, () => { wreck(3, 1.4); shake = 1.8; });
      gk -= dt; while (gk < 0) { gk += .06; shot(carrier.guns[Math.random() * 10 | 0], hero.position.clone().add(V(R(20), R(14), R(20)))); }
    } else { // 5막: 불타는 바다
      const u = t - 19.4;
      once('oil', 19.4, () => {
        for (const [x, z, k] of [[70, 40, .8], [52, -70, .7], [-60, 90, .8], [-78, -20, .7], [95, 110, 1]]) emitters.push({ o: scene, p: V(x, 1, z), s: k });
        emitters.push({ o: carrier, p: V(0, 16, 100), s: 1.5 }, { o: carrier, p: V(8, 20, -20), s: 1.4 }, { o: ships[2], p: V(0, 10, 0), s: 1.6 });
        for (let i = 0; i < 26; i++) { const w = wrecks[i]; w.visible = true; }
      });
      wrecks.forEach((w, i) => { w.position.y = Math.sin(u * 1.3 + i) * .5; w.rotation.z = Math.sin(u + i * 2) * .16 + (i % 3 ? 0 : .6); });
      carrier.rotation.z = -.17 * ease(u / 9); carrier.rotation.x = -.028 * ease(u / 9); carrier.position.y = -4.5 * ease(u / 12);
      const a = 2.62 + Math.sin(u * .045) * .42, far = lerp(150, 205, ease(u / 7)); look(V(Math.sin(a) * far * -1, lerp(9, 27, ease(u / 7)), -Math.cos(a) * far), V(0, lerp(24, 40, ease(u / 7)), 0), .02);
      const c = cam.position;
      if (u < 7) { const k = u / 5.6; hero.visible = true; hero.position.lerpVectors(V(-28, 58, -30), c.clone().add(V(10, 7, 22)), Math.pow(cl(k, 0, 1.25), 1.25)); hero.lookAt(hero.position.clone().multiplyScalar(2).sub(c.clone().add(V(10, 7, 22)))); hero.rotateZ(.25 + Math.sin(u * 5) * .09); if (k > 1.1) hero.visible = false; }
      const p = planes[3]; if (u < .1) { p.position.set(130, 95, 10); p.v.set(-34, -4, 15); p.lost = 1; p.visible = true; p.burn = 2.4; p.tip.visible = false; }
      once('s1', 21.3, () => { const e = ships[1]; boom(e.position.clone().setY(14), 1.8); emitters.push({ o: e, p: V(0, 12, 0), s: 1.7 }); shake = 1.4; });
      once('c2', 23, () => { boom(carrier.localToWorld(V(10, 24, -8)), 1.6); shake = 1.3; });
      if (u > 5) { gk -= dt; if (gk < 0) { gk = R(1.8, 4.2); boom(carrier.localToWorld(V(R(12), 16, R(95))), R(.5, 1.3), .5); shake = Math.max(shake, .5); } }
      else { gk -= dt; while (gk < 0) { gk += .09; shot(carrier.guns[Math.random() * 10 | 0], V(R(160), R(60, 190), R(160))); } }
    }
    // 격추된 기체는 연기를 끌며 떨어진다
    planes.forEach(p => {
      if (p.lost && p.visible) { p.v.y -= 15 * dt; p.position.addScaledVector(p.v, dt); p.rotation.z += dt * 3.4; p.rotation.x = Math.max(-1.1, p.rotation.x - dt * .35); if (p.position.y < 0) { p.visible = false; p.burn = 0; splash(p.position, 2.2); boom(p.position.clone().setY(3), .8); } }
      if (p.burn && p.visible) { const w = p.localToWorld(V(p === hero ? 3.4 : 1, 0, .6)); for (let i = 0; i < 2; i++) smoke.add(w, V(R(1.5), R(1.5), R(1.5)), R(1.2, 2.2) * p.burn, 4.5 * p.burn, R(1, 2.1), [.35, .13, .07], BLK, .6, 1); fire.add(w, V(R(1), R(1), 2), R(1.6, 3) * p.burn, 1, .28, HOT, ORG, .95); }
    });
    if (carrier.holes[0].visible) sea.material.uniforms.glow.value = .55 + Math.sin(t * 9) * .08 + light.intensity * .12; else sea.material.uniforms.glow.value = light.intensity * .05;
    emit(dt); smoke.step(dt); fire.step(dt);
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), fw = V(0, 0, 1), one = V(1, 1, 1), nil = V(0, 0, 0);
    shots.forEach((s, i) => { s.life -= dt; if (s.life > 0) { s.p.addScaledVector(s.v, dt); qn.setFromUnitVectors(fw, s.v.clone().normalize()); m.compose(s.p, qn, one); } else m.compose(s.p, qn, nil); tracers.setMatrixAt(i, m); }); tracers.instanceMatrix.needsUpdate = true;
    chunks.forEach((c, i) => { c.life -= dt; if (c.life > 0) { c.v.y -= 26 * dt; c.p.addScaledVector(c.v, dt); if (Math.random() < dt * 14) smoke.add(c.p, nil, 1.5 * c.s, 3, .8, ORG, BLK, .6); if (c.p.y < 0) { c.life = 0; splash(c.p, .25); } } qn.setFromEuler(new THREE.Euler(c.r.x * t * 3, c.r.y * t * 3, 0)); m.compose(c.p, qn, c.life > 0 ? V(c.s, c.s * .4, c.s * 1.5) : nil); debris.setMatrixAt(i, m); }); debris.instanceMatrix.needsUpdate = true;
    if (t < 4.2) { cues('목표, 나태함.'); } else if (t < 9.6) cues(t < 6 ? '' : '셋이 떨어졌다.'); else if (t < 15.2) cues(t < 12.1 ? '' : '날개가 찢겨도 기수는 돌리지 않는다.'); else if (t < 19.4) cues(''); else if (t < END - .6) cues(t < 20.4 ? '' : '처절하게 싸운 만큼 남는다.'); else cues('');
    once('title', END, () => onCue('title'));
    return q;
  }
  let speed = 1, cap = '';
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (w && (w !== W || h !== H)) { W = w; H = h; ren.setPixelRatio(ratio); ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 68 : 48; cam.updateProjectionMatrix(); }
    const px = H * ratio / (2 * Math.tan(cam.fov * Math.PI / 360)); smoke.m.uniforms.h.value = fire.m.uniforms.h.value = px;
    if (shake > .02) { cam.position.add(V(R(shake * .5), R(shake * .5), R(shake * .3))); cam.rotateZ(R(shake * .012)); }
    sea.position.set(Math.round(cam.position.x / 50) * 50, 0, Math.round(cam.position.z / 50) * 50); sea.material.uniforms.t.value = sky.material.uniforms.t.value = t; sky.position.copy(cam.position);
    ren.render(scene, cam);
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); if (document.hidden) { last = now; return; }
    const d = Math.min(.1, (now - last) / 1000 || .016); last = now;
    slow = slow * .95 + (d > .034 ? 1 : 0) * .05; if (slow > .7 && ratio > .6) { ratio = Math.max(.6, ratio * .75); W = 0; slow = 0; }
    for (let r = d * speed; r > 0; r -= .034) speed = step(Math.min(.034, r)); draw();
  }
  return {
    Snd, END, get time() { return t; },
    play(cv, h, still) {
      canvas = cv; onCue = h.onCue; cues = s => { if (s !== cap) { cap = s; h.onText(s); } }; cap = '';
      if (!window.THREE) return false;
      try { if (!ren) { ratio = Math.min(1.5, devicePixelRatio || 1); build(); } } catch (e) { console.warn('film', e); ren = null; return false; }
      reset(); W = 0; if (still) { this.seek(END + 1); return true; }
      last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); return true;
    },
    seek(s) { cancelAnimationFrame(raf); if (s < t) reset(); while (t < s) step(1 / 30); draw(); },
    warp() { while (t < END + .1) step(1 / 30); draw(); }, // 마지막 장면으로 건너뛴 뒤 계속 재생
    stop() { cancelAnimationFrame(raf); raf = 0; Snd.quiet(); }
  };
})();
