// Effects: particles, tracers, bullet marks, shell casings, flashes of light and explosions.
import { THREE, game, rand, clamp, lerp, v3, pick, UP, rawLight, lite } from './core.js';
import { GROUP } from './physics.js';
import { Gore } from './gore.js';
import { SORTS, stuffAt, isSoft } from './stuff.js';
import { Blasts } from './blast.js';
import { Casings } from './shells.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = v3(), _s = v3(), _v = v3(), _n = v3(), Z = v3(0, 0, 1);
export const ORANGE = [1, 0.56, 0.2], CYAN = [0.3, 0.85, 1], WHITE = [1, 1, 1], GREY = [0.62, 0.65, 0.7];
const SHAPE = { glow: 0, smoke: 1, square: 2, ring: 3 }, SMOKE = [0.74, 0.74, 0.76], SPARK = [[1, 0.8, 0.45], [1, 0.62, 0.25]];

/** Pictures for the particles, four by two: 0 glow, 1 and 4-7 billows of smoke, 2 a square, 3 a ring. Red and green hold which way the smoke bulges, blue how thick it is. */
function atlas() {
  const C = lite ? 128 : 256, W = C * 4, D = new Uint8Array(W * C * 2 * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const put = (n, f) => { const X = (n % 4) * C, Y = (n >> 2) * C; for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const q = f((x + 0.5) / C * 2 - 1, (y + 0.5) / C * 2 - 1, x, y), o = ((Y + y) * W + X + x) * 4; D[o] = q[1] ?? 128; D[o + 1] = q[2] ?? 128; D[o + 2] = q[3] ?? 255; D[o + 3] = clamp(q[0], 0, 1) * 255; } };
  const G = [[0, 1], [0.12, 0.85], [0.35, 0.28], [0.7, 0.05], [1, 0]]; put(0, (x, y) => { const r = Math.min(1, Math.hypot(x, y) / 0.97); let k = 1; while (k < 4 && r > G[k][0]) k++; const [a, A] = G[k - 1], [b, B] = G[k]; return [lerp(A, B, (r - a) / (b - a))]; });
  put(2, (x, y) => [Math.max(Math.abs(x), Math.abs(y)) < 0.625 ? 1 : 0]); put(3, (x, y) => { const r = Math.hypot(x, y); return [0.9 * (1 - st(0.05, 0.075, Math.abs(r - 0.81))) + 0.18 * (1 - st(0.12, 0.15, Math.abs(r - 0.72)))]; });
  const net = new Float32Array(64 * 64).map(() => rnd()), noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (i, j) => net[((Y + j) & 63) * 64 + ((X + i) & 63)]; return lerp(lerp(g(0, 0), g(1, 0), a), lerp(g(0, 1), g(1, 1), a), b); };
  for (const n of [1, 4, 5, 6, 7]) {
    const balls = [], H = new Float32Array(C * C).fill(-0.5), T = new Float32Array(C * C), XX = new Float32Array(C * C), YY = new Float32Array(C * C); for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * 0.56, r = (0.36 - d * 0.26) * (0.6 + rnd() * 0.6); balls.push([Math.cos(a) * d, Math.sin(a) * d, (rnd() - 0.3) * 0.5 * (1 - d), r]); }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const wx = (noise(x / C * 9 + n * 7, y / C * 9) - 0.5) * 0.13, wy = (noise(x / C * 9, y / C * 9 + n * 5) - 0.5) * 0.13, o = y * C + x; XX[o] = (x + 0.5) / C * 2 - 1 + wx; YY[o] = (y + 0.5) / C * 2 - 1 + wy; }
    for (const [bx, by, bz, r] of balls) { const px = (v, d) => clamp(Math.round((v + d + 1) / 2 * C), 0, C), x1 = px(bx, r + 0.07), y1 = px(by, r + 0.07); for (let y = px(by, -r - 0.07); y < y1; y++) for (let x = px(bx, -r - 0.07); x < x1; x++) { const o = y * C + x, dx = XX[o] - bx, dy = YY[o] - by, q = r * r - dx * dx - dy * dy; if (q > 0) { const c = Math.sqrt(q), z = bz + c, h = H[o], k = Math.max(0, 0.1 - Math.abs(h - z)); T[o] += c; H[o] = Math.max(h, z) + k * k * 2.5; } } }
    const e = Math.max(1, C >> 6), at = (x, y) => H[clamp(y, 0, C - 1) * C + clamp(x, 0, C - 1)]; put(n, (u, v, x, y) => { const gx = (at(x + e, y) - at(x - e, y)) * C / (4 * e), gy = (at(x, y + e) - at(x, y - e)) * C / (4 * e), l = 1 / Math.hypot(gx * 0.75, gy * 0.75, 1), r = Math.hypot(u, v), t = T[y * C + x], f = noise(x / C * 22, y / C * 22 + n * 3) * 0.6 + noise(x / C * 47 + 9, y / C * 47) * 0.4; return [(1 - Math.exp(-t * 2.5)) * (1 - st(0.62, 0.97, r)) * lerp(1, 0.45 + 0.75 * f, st(0.15, 0.7, r)), 128 - gx * 0.75 * l * 127, 128 - gy * 0.75 * l * 127, Math.min(1, t * 0.62) * 255]; });
  }
  const t = new THREE.DataTexture(D, W, C * 2); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}
const BILLOW = [1, 4, 5, 6, 7];

/** All particles in one draw call. Colours are plain screen colours; "add" particles glow, the others cover. A big glow counts as nearer than it is, so the ground does not cut a straight line through it. */
class Particles {
  constructor(scene, max) {
    this.max = max; this.n = 0; const F = k => new Float32Array(max * k);
    this.p = F(3); this.v = F(3); this.d = F(13);                     // d: age life s0 s1 alpha add grav drag rot spin stretch shape fadeIn
    this.c = F(3); this.aP = F(4); this.aC = F(4); this.aD = F(4); this.aS = F(2);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, a, k) => { const b = new THREE.InstancedBufferAttribute(a, k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
    this.attrs = [A('aP', this.aP, 4), A('aC', this.aC, 4), A('aD', this.aD, 4), A('aS', this.aS, 2)];
    this.light = { value: 1 }; this.sun = { value: v3(0.3, 0.8, 0.5).normalize() }; this.sunC = { value: new THREE.Color(1, 1, 1) }; this.skyC = { value: new THREE.Color(1, 1, 1) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() }, uLight: this.light, uSun: this.sun, uSunC: this.sunC, uSkyC: this.skyC, raw: rawLight }, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      vertexShader: `attribute vec4 aP, aC, aD; attribute vec2 aS; uniform vec3 uSun; varying vec2 u, turn; varying vec4 c; varying vec3 sunV; varying float add, drop, smoke;
        void main(){ float k = floor(aS.x + 0.5); smoke = k > 3.5 || (k > 0.5 && k < 1.5) ? 1.0 : 0.0; drop = k < 0.5 && aS.y < 0.5 ? 1.0 : 0.0; vec4 mv = modelViewMatrix * vec4(aP.xyz, 1.0); vec2 q = position.xy; float L = length(aD.xyz); turn = vec2(1.0, 0.0); c = aC;
          if (L > 1e-3) { vec3 d = (modelViewMatrix * vec4(aD.xyz, 0.0)).xyz; vec3 s = normalize(cross(mv.xyz, d)); mv.xyz += d * q.y + s * q.x * aP.w; if (smoke > 0.5) { mv.xyz += normalize(d) * q.y * aP.w; vec2 e = normalize(d.xy + vec2(1e-4)); turn = vec2(e.y, -e.x); } }
          else { float a = aD.w; turn = vec2(cos(a), sin(a)); mv.xy += mat2(turn.x, turn.y, -turn.y, turn.x) * q * aP.w; }
          if (smoke > 0.5) c.a *= smoothstep(0.1, 0.1 + min(1.3, aP.w), -mv.z);
          gl_Position = projectionMatrix * mv; if (aS.y > 0.5 && smoke < 0.5 && aP.w > 1.0 && L < 1e-3) { vec4 f = projectionMatrix * vec4(mv.xyz * (1.0 - min(0.6, aP.w * 0.5 / max(0.1, -mv.z))), 1.0); gl_Position.z = f.z / f.w * gl_Position.w; } u = (q + 0.5 + vec2(mod(k, 4.0), floor(k * 0.25))) * vec2(0.25, 0.5); add = aS.y; sunV = mat3(viewMatrix) * uSun; }`,
      fragmentShader: `uniform sampler2D map; uniform float uLight, raw; uniform vec3 uSunC, uSkyC; varying vec2 u, turn; varying vec4 c; varying vec3 sunV; varying float add, drop, smoke;
        void main(){ vec4 t = texture2D(map, u); float m = t.a; m = mix(m, smoothstep(0.1, 0.34, m), drop) * c.a; if (m < 0.003) discard; vec3 L = vec3(uLight), base = c.rgb;
          if (smoke > 0.5) { vec2 g = t.rg * 2.0 - 1.0; vec3 n = vec3(turn.x * g.x - turn.y * g.y, turn.y * g.x + turn.x * g.y, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
            if (add > 0.5) { float hot = t.b * t.b; base = mix(c.rgb * vec3(1.0, 0.62, 0.35), min(vec3(1.0), c.rgb * 1.2 + vec3(0.12, 0.2, 0.16)), hot); m *= 0.5 + 1.5 * hot; }
            else { float s = clamp(dot(n, sunV) * 0.62 + 0.34, 0.0, 1.0); vec3 lit = uSkyC * (0.5 + 0.2 * n.y) + uSunC * s * (1.0 - 0.35 * t.b * (1.0 - s)); L *= mix(pow(lit, vec3(0.4545)), lit, raw); } }
          vec3 k = mix(base, pow(base, vec3(2.2)) * mix(1.1, 2.6, add), raw); gl_FragColor = vec4(k * m * mix(L, vec3(1.0), add), m * (1.0 - add)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, col, o) {
    let i = this.n; if (i >= this.max) i = (Math.random() * this.max) | 0; else this.n++;
    const a = i * 3, d = i * 13, D = this.d; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.v[a] = vx; this.v[a + 1] = vy; this.v[a + 2] = vz;
    this.c[a] = col[0]; this.c[a + 1] = col[1]; this.c[a + 2] = col[2];
    D[d] = 0; D[d + 1] = o.life || 0.5; D[d + 2] = o.size || 0.05; D[d + 3] = o.size1 ?? D[d + 2]; D[d + 4] = o.alpha ?? 1; D[d + 5] = o.add ? 1 : 0; D[d + 6] = o.grav || 0; D[d + 7] = o.drag || 0;
    D[d + 8] = o.rot ?? Math.random() * 6.28; D[d + 9] = o.spin || 0; D[d + 10] = o.stretch || 0; D[d + 11] = o.shape === 1 ? BILLOW[(Math.random() * 5) | 0] : o.shape || 0; D[d + 12] = o.tracer || 0;
  }
  update(dt) {
    const { p, v, c, d: D, aP, aC, aD, aS } = this;
    for (let i = 0; i < this.n; i++) {
      let a = i * 3, d = i * 13; D[d] += dt;
      if (D[d] >= D[d + 1]) {                                        // dead: the last one takes its place
        const l = --this.n; if (l !== i) { p.copyWithin(a, l * 3, l * 3 + 3); v.copyWithin(a, l * 3, l * 3 + 3); c.copyWithin(a, l * 3, l * 3 + 3); D.copyWithin(d, l * 13, l * 13 + 13); } i--; continue;
      }
      const k = D[d] / D[d + 1], b = i * 4, drag = Math.exp(-D[d + 7] * dt);
      v[a] *= drag; v[a + 1] = v[a + 1] * drag - D[d + 6] * dt; v[a + 2] *= drag; p[a] += v[a] * dt; p[a + 1] += v[a + 1] * dt; p[a + 2] += v[a + 2] * dt;
      aP[b + 3] = lerp(D[d + 2], D[d + 3], 1 - (1 - k) * (1 - k)); aC[b] = c[a]; aC[b + 1] = c[a + 1]; aC[b + 2] = c[a + 2]; aS[i * 2] = D[d + 11]; aS[i * 2 + 1] = D[d + 5];
      const st = D[d + 10], tr = D[d + 12];
      if (tr) {                                                      // tracer: a bright line that leaves the muzzle and runs to the hit
        const sp = Math.hypot(v[a], v[a + 1], v[a + 2]) || 1, len = Math.min(st, sp * D[d]), h = len / 2 / sp; aP[b] = p[a] - v[a] * h; aP[b + 1] = p[a + 1] - v[a + 1] * h; aP[b + 2] = p[a + 2] - v[a + 2] * h;
        aD[b] = v[a] / sp * len; aD[b + 1] = v[a + 1] / sp * len; aD[b + 2] = v[a + 2] / sp * len; aC[b + 3] = D[d + 4];
      } else {
        aP[b] = p[a]; aP[b + 1] = p[a + 1]; aP[b + 2] = p[a + 2]; aC[b + 3] = D[d + 4] * (k < 0.08 && !D[d + 5] ? k / 0.08 : 1) * (1 - k * k);
        aD[b] = v[a] * st; aD[b + 1] = v[a + 1] * st; aD[b + 2] = v[a + 2] * st; aD[b + 3] = D[d + 8] + D[d + 9] * D[d];
      }
    }
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const t of this.attrs) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * t.itemSize); t.needsUpdate = true; }
  }
}

/** Holes and stains, four by four: 0-2 stone, 3-4 wood, 5-6 metal, 7-8 soft ground, 9 cloth, 10 glass and ice, 12 scorched ground. */
function markTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cell = (n, f) => { x.save(); x.beginPath(); x.rect((n % 4) * 256, (n >> 2) * 256, 256, 256); x.clip(); x.translate((n % 4) * 256 + 128, (n >> 2) * 256 + 128); f(); x.restore(); }, blob = (r0, r1, n, col, sq = 1) => { x.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, r = r0 + rnd() * (r1 - r0); x.lineTo(Math.cos(a) * r, Math.sin(a) * r * sq); } x.closePath(); x.fillStyle = col; x.fill(); }, glow = (r, stops) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(-128, -128, 256, 256); };
  for (const n of [0, 1, 2]) cell(n, () => {
    glow(118, [[0, 'rgba(205,205,205,.4)'], [0.5, 'rgba(190,190,190,.16)'], [1, 'rgba(190,190,190,0)']]); for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, l = 46 + rnd() * 62; x.strokeStyle = `rgba(30,30,32,${0.2 + rnd() * 0.4})`; x.lineWidth = 0.8 + rnd() * 2.2; x.beginPath(); x.moveTo(0, 0); let q = a, X = 0, Y = 0; for (let k = 0; k < 5; k++) { q += (rnd() - 0.5) * 0.7; X += Math.cos(q) * l / 5; Y += Math.sin(q) * l / 5; x.lineTo(X, Y); } x.stroke(); }
    blob(34, 78, 19, 'rgba(196,196,195,.7)'); blob(30, 62, 17, 'rgba(158,158,157,.92)'); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = 24 + rnd() * 36; x.fillStyle = rnd() < 0.5 ? 'rgba(240,240,240,.5)' : 'rgba(90,90,92,.45)'; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + rnd() * 5, 0, 7); x.fill(); } blob(22, 36, 13, 'rgba(84,84,86,.96)'); blob(14, 24, 11, 'rgba(14,14,15,1)'); });
  for (const n of [3, 4]) cell(n, () => { for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, s = Math.abs(Math.cos(a)), l = 24 + rnd() * (22 + 62 * s), w = 2 + rnd() * 6; x.fillStyle = pick2([`rgba(214,178,124,${0.5 + rnd() * 0.5})`, `rgba(160,118,72,${0.5 + rnd() * 0.5})`, `rgba(70,46,26,${0.4 + rnd() * 0.5})`]); x.save(); x.rotate(a); x.beginPath(); x.moveTo(10, -w / 2); x.lineTo(l, 0); x.lineTo(10, w / 2); x.fill(); x.restore(); } blob(20, 34, 12, 'rgba(58,36,20,1)', 0.86); blob(13, 22, 11, 'rgba(10,7,5,1)', 0.9); });
  for (const n of [5, 6]) cell(n, () => { glow(84, [[0, 'rgba(20,20,22,.8)'], [0.55, 'rgba(30,30,32,.32)'], [1, 'rgba(30,30,32,0)']]); for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, l = 40 + rnd() * 34; x.strokeStyle = `rgba(235,235,238,${0.25 + rnd() * 0.5})`; x.lineWidth = 1 + rnd() * 2; x.beginPath(); x.moveTo(Math.cos(a) * 26, Math.sin(a) * 26); x.lineTo(Math.cos(a) * l, Math.sin(a) * l); x.stroke(); } blob(32, 40, 20, 'rgba(214,214,218,1)'); blob(26, 32, 18, 'rgba(112,112,116,1)'); const g = x.createLinearGradient(-22, -22, 22, 22); g.addColorStop(0, 'rgba(6,6,7,1)'); g.addColorStop(0.65, 'rgba(28,28,30,1)'); g.addColorStop(1, 'rgba(170,170,174,1)'); blob(20, 25, 18, g); });
  for (const n of [7, 8]) cell(n, () => { for (let i = 0; i < 70; i++) { const a = rnd() * 6.28, d = 30 + Math.pow(rnd(), 1.6) * 84, r = 2 + rnd() * 9 * (1 - d / 150), v = 90 + rnd() * 130 | 0; x.fillStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.5})`; x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, r, r * 0.8, a, 0, 7); x.fill(); } glow(70, [[0, 'rgba(20,20,20,1)'], [0.35, 'rgba(38,38,38,.95)'], [0.62, 'rgba(150,150,150,.75)'], [0.8, 'rgba(230,230,230,.4)'], [1, 'rgba(200,200,200,0)']]); });
  cell(9, () => { for (let i = 0; i < 22; i++) { const a = rnd() * 6.28, l = 16 + rnd() * 26; x.strokeStyle = `rgba(210,205,195,${0.3 + rnd() * 0.5})`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); x.lineTo(Math.cos(a + rnd() - 0.5) * l, Math.sin(a + rnd() - 0.5) * l); x.stroke(); } blob(11, 19, 11, 'rgba(12,11,10,1)'); });
  cell(10, () => { for (let i = 0; i < 24; i++) { const a = rnd() * 6.28, l = 40 + rnd() * 84; x.strokeStyle = `rgba(240,248,255,${0.35 + rnd() * 0.5})`; x.lineWidth = 0.7 + rnd() * 1.8; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5); x.lineTo(Math.cos(a + (rnd() - 0.5) * 0.3) * l, Math.sin(a + (rnd() - 0.5) * 0.3) * l); x.stroke(); } for (const r of [34, 58]) { x.strokeStyle = 'rgba(240,248,255,.45)'; x.lineWidth = 1.2; x.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832, q = r + (i % 14 ? (rnd() - 0.5) * 14 : 0); x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.stroke(); } blob(14, 26, 12, 'rgba(235,245,255,.85)'); blob(8, 15, 10, 'rgba(8,10,12,1)'); });
  cell(12, () => { for (let i = 0; i < 110; i++) { const a = rnd() * 6.28, d = rnd() * rnd() * 92, r = 12 + rnd() * 32; const X = Math.cos(a) * d, Y = Math.sin(a) * d, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(12,11,10,.24)'); g.addColorStop(1, 'rgba(12,11,10,0)'); x.fillStyle = g; x.fillRect(-126, -126, 252, 252); } for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, d = 40 + rnd() * 62; x.strokeStyle = `rgba(14,12,11,${0.15 + rnd() * 0.3})`; x.lineWidth = 1 + rnd() * 4; x.beginPath(); x.moveTo(Math.cos(a) * d * 0.4, Math.sin(a) * d * 0.4); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); x.stroke(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const pick2 = a => a[(Math.random() * a.length) | 0];

class Marks {
  constructor(scene, max = 220, look = null) {
    this.any = !!look; this.n = look ? 2 : 4;
    this.max = max; this.i = 0; this.list = new Array(max).fill(null); const g = new THREE.PlaneGeometry(1, 1); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('aCell', this.cell);
    const mat = look || new THREE.MeshLambertMaterial({ map: markTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    mat.customProgramCacheKey = () => 'marks' + (look ? 2 : 4); mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vMapUv * ${look ? 0.5 : 0.25} + aCell;`); };
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.count = 0; scene.add(this.mesh);
  }
  /** kind: true for a scorched patch, or the number of a picture; tint: colour of soft ground. */
  add(p, n, size, scorch, owner, tint) {
    const i = this.i; this.i = (i + 1) % this.max; this.mesh.count = Math.max(this.mesh.count, i + 1);
    _q.setFromUnitVectors(Z, n); _q2.setFromAxisAngle(n, Math.random() * 6.28); _q.premultiply(_q2); _m.compose(_p.copy(p).addScaledVector(n, 0.004), _q, _s.set(size, size, 1));
    const N = this.n, c = this.any ? scorch : scorch === true ? 12 : scorch || 0; this.cell.setXY(i, (c % N) / N, 1 - (Math.floor(c / N) + 1) / N); this.cell.needsUpdate = true; if (!this.any) { this.mesh.setColorAt(i, _c.set(tint || '#ffffff')); this.mesh.instanceColor.needsUpdate = true; }
    const body = owner?.body; let rec = null;
    if (body && !body.isFixed()) { const t = body.translation(), r = body.rotation(); rec = { owner, local: new THREE.Matrix4().compose(_v.set(t.x, t.y, t.z), _q2.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1)).invert().multiply(_m) }; }
    this.list[i] = rec || (owner ? { owner } : null); this.mesh.setMatrixAt(i, _m); this.mesh.instanceMatrix.needsUpdate = true; return i;
  }
  /** Make one mark bigger (pools of blood). */
  resize(i, size, o) { const M = this.list[i]?.local; if (M) { M.scale(_s.set(size / (o.now ||= 0.05), size / o.now, 1)); } else { this.mesh.getMatrixAt(i, _m); _m.scale(_s.set(size / (o.now ||= 0.05), size / o.now, 1)); this.mesh.setMatrixAt(i, _m); this.mesh.instanceMatrix.needsUpdate = true; } o.now = size; }
  update() {                                                          // marks ride along with the thing they were made on
    let dirty = false;
    for (let i = 0; i < this.mesh.count; i++) {
      const r = this.list[i]; if (!r) continue;
      if (r.owner.gone) { _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); this.list[i] = null; dirty = true; continue; }
      if (r.local && r.owner.matrix) { _m.multiplyMatrices(r.owner.matrix, r.local); this.mesh.setMatrixAt(i, _m); dirty = true; }
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.mesh.count = 0; this.i = 0; this.list.fill(null); }
}

export class FX {
  constructor(scene, phys) {
    this.scene = scene; this.phys = phys; this.parts = new Particles(scene, 5200); this.marks = new Marks(scene); this.casings = new Casings(scene, phys); this.gore = new Gore(scene, phys, Marks);
    // two lights that are always there (adding lights later would make the browser rebuild every material)
    this.blasts = new Blasts(this, scene, phys); this.leaks = []; this.lights = [0, 1].map(() => { const l = new THREE.PointLight('#ffb060', 0, 14, 1.8); scene.add(l); return { l, t: 0, dur: 1, i: 0 }; });
    game.onTheme = t => { this.parts.light.value = clamp((t.sun[1] * t.sun[2][1] / Math.PI + (t.air.hor[1] + t.air.top[1]) * 0.5 * t.env) / 1.35, 0.07, 1) * 0.96; const P = this.parts, sun = _c.set(t.sun[0]).clone(), hi = c => Math.max(c.r, c.g, c.b, 1e-3), k = t.sun[1] * t.sun[2][1] / Math.PI, a = t.air, sky = new THREE.Color().setRGB((a.top[0] + a.hor[0]) / 2, (a.top[1] + a.hor[1]) / 2, (a.top[2] + a.hor[2]) / 2), q = sky.g * t.env, day = clamp(k / (k + q), 0.25, 0.8); P.sun.value.set(...t.sun[2]).normalize(); P.sunC.value.copy(sun).multiplyScalar(2.3 * day / hi(sun)); P.skyC.value.copy(sky).multiplyScalar(1 / hi(sky)).lerp(_c.setRGB(0.92, 0.94, 1), 0.55).multiplyScalar(1.9 * (1 - day)); };
  }
  flash(p, color, intensity, dur = 0.06, slot = 0, dist = 14) { const L = this.lights[slot]; L.l.position.copy(p); L.l.color.set(color); L.l.distance = dist; L.i = intensity; L.t = L.dur = dur; }
  tracer(a, b, color = [1, 0.8, 0.5], width = 0.022, speed = 320) {
    _v.subVectors(b, a); const l = _v.length(); if (l < 2) return; _v.multiplyScalar(speed / l); this.parts.emit(a.x, a.y, a.z, _v.x, _v.y, _v.z, color, { life: l / speed, size: width, stretch: Math.min(9, l * 0.6), tracer: 1, add: true, alpha: 0.9 });
  }
  burst(p, n, count, col, o) {                                        // a cone of particles around direction n
    for (let i = 0; i < count; i++) {
      const s = rand(o.v0 ?? 1, o.v1 ?? 4), k = o.spread ?? 0.8; _n.set(n.x + rand(-k, k), n.y + rand(-k, k), n.z + rand(-k, k)).normalize().multiplyScalar(s);
      this.parts.emit(p.x + n.x * 0.02, p.y + n.y * 0.02, p.z + n.z * 0.02, _n.x, _n.y, _n.z, Array.isArray(col[0]) ? pick(col) : col, { ...o, life: rand(o.life * 0.5, o.life), size: rand(o.size * 0.6, o.size), spin: rand(-(o.spin || 0), o.spin || 0) });
    }
  }
  /** A bullet hits something that does not bleed: what flies off, the hole and the sound all depend on what it is made of. */
  impact(p, n, owner, metal = false, k = 1) {
    const what = metal ? 'metal' : stuffAt(p, n, owner), S = SORTS[what] || SORTS.stone, P = this.parts, D = S.dust, up = Math.max(0, n.y), few = P.n > P.max * 0.6 ? 0.5 : 1, N = Math.round(S.n * few * Math.min(1.6, k));
    if (S.mark) this.marks.add(p, n, (what === 'wood' || what === 'metal' ? rand(0.07, 0.09) : what === 'plaster' || what === 'brick' ? rand(0.12, 0.17) : S.clods || S.pour ? rand(0.12, 0.17) : what === 'glass' || what === 'ice' ? rand(0.2, 0.32) : rand(0.09, 0.13)) * Math.sqrt(k), pick(S.mark), owner, S.tint);
    if (S.spark) { this.burst(p, n, Math.round(S.spark * k), [[1, 0.8, 0.45], [1, 0.62, 0.25]], { life: 0.34, size: 0.013, v0: 3, v1: 13, grav: 12, drag: 2, stretch: 0.022, add: true, spread: 0.75 }); if (what === 'metal') P.emit(p.x + n.x * 0.03, p.y + n.y * 0.03, p.z + n.z * 0.03, 0, 0, 0, [1, 0.8, 0.5], { life: 0.05, size: 0.3, size1: 0.1, add: true, alpha: 0.9 }); }
    if (S.splash) { for (let i = 0; i < N; i++) { const a = rand(6.28), r = rand(0.2, 1.3); P.emit(p.x, p.y + 0.01, p.z, Math.cos(a) * r, rand(1.5, 5.2) * Math.sqrt(k), Math.sin(a) * r, pick(S.bits), { life: rand(0.4, 0.9), size: rand(0.012, 0.04), grav: 11, alpha: 0.7, stretch: 0.012 }); } for (let i = 0; i < 4; i++) P.emit(p.x, p.y + 0.05, p.z, rand(-0.3, 0.3), rand(0.8, 2.2), rand(-0.3, 0.3), D[0], { life: rand(0.35, 0.6), size: 0.1, size1: 0.42, shape: SHAPE.smoke, alpha: 0.35, grav: 3 }); }
    else if (S.clods) { // earth and snow go up in a column, and come down again
      for (let i = 0; i < N; i++) { const a = rand(6.28), r = rand(0.15, 1.5), h = rand(1.2, 5) * (0.5 + 0.5 * up) * Math.sqrt(k); P.emit(p.x + n.x * 0.03, p.y + n.y * 0.03, p.z + n.z * 0.03, Math.cos(a) * r + n.x * 2.4, h, Math.sin(a) * r + n.z * 2.4, pick(S.bits), { life: rand(0.5, 1.1), size: rand(0.014, what === 'snow' ? 0.05 : 0.045), grav: 11, drag: 0.4, alpha: 1 }); }
      for (let i = 0; i < Math.round(5 * S.cloud * few) + 1; i++) { const v = rand(0.5, 2.8) * (0.4 + 0.6 * up); P.emit(p.x, p.y + 0.04, p.z, n.x * rand(0.4, 1.6) + rand(-0.35, 0.35), v, n.z * rand(0.4, 1.6) + rand(-0.35, 0.35), D[0], { life: rand(0.6, 1.5), size: rand(0.12, 0.22), size1: rand(0.45, 0.95) * Math.sqrt(k), drag: 2.2, grav: 0.4, shape: SHAPE.smoke, alpha: what === 'mud' ? 0.4 : 0.5, spin: rand(-1, 1) }); } }
    else if (S.pour) { for (let i = 0; i < N; i++) { const s = rand(0.3, 2.4); P.emit(p.x + n.x * 0.02, p.y + rand(-0.02, 0.02), p.z + n.z * 0.02, n.x * s + rand(-0.35, 0.35), n.y * s + rand(-0.2, 0.7), n.z * s + rand(-0.35, 0.35), pick(S.bits), { life: rand(0.5, 1.2), size: rand(0.008, 0.022), grav: 9.5, alpha: 1 }); } this.leaks.push({ p: p.clone(), n: n.clone(), t: rand(1.2, 2.6), c: S.bits }); if (this.leaks.length > 8) this.leaks.shift(); }
    else {
      this.burst(p, n, N, S.bits, S.splinter ? { life: 0.75, size: 0.016, v0: 1.5, v1: 6.5, grav: 12, drag: 0.8, stretch: 0.018, shape: SHAPE.square, spread: 0.75 } : S.flutter ? { life: 1.8, size: 0.035, v0: 0.4, v1: 2, grav: 1.6, drag: 1.8, shape: SHAPE.square, spin: 6, spread: 1 } : { life: 0.8, size: what === 'glass' ? 0.022 : 0.032, v0: 1, v1: 4.6, grav: 13, shape: SHAPE.square, spin: 14, spread: 0.72 }); }
    if (!S.clods && !S.splash) for (let i = 0; i < Math.max(2, Math.round(8 * S.cloud * few)); i++) { const s = rand(0.4, 6.5) * (i % 3 ? 1 : 0.4), w = 0.1 + s * 0.09; P.emit(p.x + n.x * 0.03, p.y + n.y * 0.03, p.z + n.z * 0.03, n.x * s + rand(-w, w), n.y * s + rand(-w, w) + 0.1, n.z * s + rand(-w, w), D[0], { life: rand(0.35, 1.5), size: rand(0.04, 0.08), size1: rand(0.26, 0.72) * Math.sqrt(k), drag: rand(4, 7), grav: -0.08, shape: SHAPE.smoke, alpha: rand(0.14, 0.3), stretch: 0.05 }); }
    const A = game.audio; if (A) { A.impact(p, S.hit); if (Math.random() < S.ric) A.play('ric', { gain: 0.34, pos: p, ref: 8, gap: 0.09, rate: rand(0.8, 1.25) }); } return what;
  }
  hitFord(p, d, crit) {                                                // blood, or glowing squares when blood is switched off
    if (this.gore.on) { this.gore.bullet(p, d, crit); game.audio?.impact(p, 'body'); return; }
    _p.copy(d).multiplyScalar(-1); const c = crit ? [ORANGE, [1, 0.8, 0.4]] : [CYAN, [0.6, 0.95, 1]];
    this.burst(p, _p, crit ? 16 : 9, c, { life: 0.5, size: 0.045, size1: 0.01, v0: 0.8, v1: 4.2, grav: 7, drag: 1.5, shape: SHAPE.square, spin: 10, spread: 0.85, add: true, alpha: 0.95 });
    this.parts.emit(p.x, p.y, p.z, 0, 0, 0, c[0], { life: 0.09, size: 0.34, size1: 0.1, add: true, alpha: 0.7 }); game.audio?.impact(p, 'body');
  }
  ring(p, col, r, life = 0.45) { this.parts.emit(p.x, p.y, p.z, 0, 0, 0, col, { life, size: r * 0.2, size1: r * 2, shape: SHAPE.ring, add: true, alpha: 0.7, rot: 0 }); }
  puff(p, col = CYAN, n = 18, r = 0.5) { for (let i = 0; i < n; i++) this.parts.emit(p.x + rand(-r, r), p.y + rand(-r, r), p.z + rand(-r, r), rand(-0.6, 0.6), rand(0.2, 1.8), rand(-0.6, 0.6), col, { life: rand(0.3, 0.8), size: rand(0.02, 0.055), size1: 0, shape: SHAPE.square, add: true, spin: rand(-6, 6), alpha: 0.9 }); }
  /** Smoke, and powder still burning, out of a barrel: `p` where, `d` which way, `k` how big a bang, `side` how much a brake throws sideways, `thin` 0 to 1 for less smoke. */
  muzzle(p, d, k = 1, side = 0, thin = 1, fire = 1) {
    const P = this.parts; if (P.n > P.max * 0.75) return; const few = P.n > P.max * 0.4 || lite ? 0.5 : 1, rx = -d.z, rz = d.x, rl = Math.hypot(rx, rz) || 1;
    // two layers: quick puffs that burst out of the barrel, and a wide thin haze that hangs in the air behind them
    for (let i = 0, n = Math.round((7 + k * 4) * few); i < n; i++) { const haze = i % 2, s = (haze ? rand(0.5, 3.4) : rand(2, 9)) * (0.65 + 0.35 * k), w = 0.1 * s + 0.12, j = side && i % 3 === 1 ? (i % 2 ? 1 : -1) * rand(2, 6) * side : 0; P.emit(p.x + d.x * 0.02 * i, p.y + d.y * 0.02 * i, p.z + d.z * 0.02 * i, d.x * s + rand(-w, w) + rx / rl * j, d.y * s + rand(-w, w) + 0.12, d.z * s + rand(-w, w) + rz / rl * j, SMOKE, { life: haze ? rand(0.9, 2.1) * (0.75 + 0.25 * k) : rand(0.18, 0.5), size: haze ? rand(0.1, 0.2) : rand(0.04, 0.08), size1: (haze ? rand(0.6, 1.25) : rand(0.2, 0.42)) * Math.sqrt(k), drag: haze ? rand(3, 5) : rand(6, 9), grav: -0.16, spin: rand(-1.2, 1.2), stretch: haze ? 0 : 0.02, shape: SHAPE.smoke, alpha: (haze ? rand(0.045, 0.1) : rand(0.12, 0.26)) * thin }); }
    if (fire && Math.random() < 0.4 + 0.25 * k) this.burst(p, d, 1 + Math.round(rand(3.5) * k * few), SPARK, { life: 0.16, size: 0.007, v0: 7, v1: 26, grav: 5, drag: 4, stretch: 0.016, add: true, spread: 0.2 });
  }
  npcFlash(p, d) {
    const P = this.parts, a = rand(6.28); for (const k of [0, 0.07, 0.15]) P.emit(p.x + d.x * k, p.y + d.y * k, p.z + d.z * k, 0, 0, 0, [1, 0.78, 0.45], { life: 0.042, size: 0.27 - k, size1: 0.12, add: true, alpha: 1 });
    // a star of short flames round the barrel, turned differently every time
    _n.crossVectors(d, UP).normalize(); _s.crossVectors(_n, d); for (let i = 0; i < 5; i++) { const b = a + i * 1.2566 + rand(-0.3, 0.3), c = Math.cos(b), s = Math.sin(b), v = rand(2.5, 6); P.emit(p.x, p.y, p.z, (_n.x * c + _s.x * s) * v + d.x * 4, (_n.y * c + _s.y * s) * v + d.y * 4, (_n.z * c + _s.z * s) * v + d.z * 4, [1, 0.6, 0.22], { life: 0.04, size: 0.05, stretch: 0.035, add: true, alpha: 0.9 }); }
    this.muzzle(p, d, 0.8, 0, 0.9);
  }
  explode(p, R = 6) { this.blasts.go(p, R); }
  update(dt) {
    this.parts.update(dt); this.marks.update(); this.casings.update(dt); this.gore.update(dt);
    this.blasts.update(dt);
    for (let i = this.leaks.length - 1; i >= 0; i--) { const L = this.leaks[i]; if ((L.t -= dt) <= 0) { this.leaks.splice(i, 1); continue; } if (Math.random() < dt * 60) { const s = 0.25 * Math.min(1, L.t) + 0.1; this.parts.emit(L.p.x + L.n.x * 0.03, L.p.y, L.p.z + L.n.z * 0.03, L.n.x * s + rand(-0.06, 0.06), rand(-0.1, 0.1), L.n.z * s + rand(-0.06, 0.06), pick(L.c), { life: 0.7, size: rand(0.007, 0.016), grav: 9.5, alpha: 1 }); } }   // sand runs out of a hole for a while
    for (const L of this.lights) { if (L.held) continue; if (L.t > 0) { L.t -= dt; L.l.intensity = L.i * clamp(L.t / L.dur, 0, 1); } else L.l.intensity = 0; }
  }
}
export { SHAPE };
