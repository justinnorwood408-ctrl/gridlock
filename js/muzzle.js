// The flash at the end of the barrel. The flame is worked out on the spot, so no two are alike, and its shape fits the gun: a ball for a pistol, a star for a rifle, jets to the sides where there is a muzzle brake.
import { THREE, rand, rawLight } from './core.js';

/** For each sort of gun: how wide the ball is, how many rays it has and how long they are, how far the flame reaches forward, and the jets of a brake (length, how far back they lean). */
const SHAPES = {
  pistol: { r: 0.085, rays: 3, ray: 0.35, on: 0.1 }, smg: { r: 0.1, rays: 5, ray: 0.55, on: 0.13 }, rifle: { r: 0.12, rays: 5, ray: 0.9, on: 0.2 }, ak: { r: 0.145, rays: 4, ray: 0.7, on: 0.24, up: 0.13 },
  shotgun: { r: 0.2, rays: 7, ray: 0.35, on: 0.36 }, sniper: { r: 0.15, rays: 4, ray: 0.4, on: 0.24, jet: 0.26, lean: 0.35 }, lmg: { r: 0.15, rays: 5, ray: 1, on: 0.27 }, rocket: { r: 0.3, rays: 9, ray: 0.3, on: 0.5 },
};
export const KIND = { glock: 'pistol', p250: 'pistol', deagle: 'pistol', mp9: 'smg', fennec: 'smg', ump: 'smg', xm1014: 'shotgun', m249: 'lmg', negev: 'lmg', xm250: 'lmg', galil: 'rifle', ak47: 'ak', m4a4: 'rifle', aug: 'rifle', ssg08: 'sniper', xm2010: 'sniper', awp: 'sniper', gustaf: 'rocket' };

const VERT = 'attribute vec3 aQ; varying vec3 q; void main(){ q = aQ; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = `uniform float seed, age, power, rays, ray, raw; varying vec3 q;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
float fb(vec2 p){ return n(p) * 0.55 + n(p * 2.1 + 7.3) * 0.3 + n(p * 4.3 + 3.1) * 0.15; }
void main(){ float I, s = seed * 37.0;
  if (q.z < 0.5) {
    float r = length(q.xy), a = atan(q.y, q.x) / 6.28318 + 0.5 + seed; vec2 dir = q.xy / max(r, 1e-3); float rag = fb(dir * 2.6 + s) - 0.45, f = a * rays, i = mod(floor(f), rays), l = 0.32 + (0.3 + 0.7 * h(vec2(i, s))) * 0.66 * ray, w = (1.0 - r / l) * 0.42;
    float star = r < l ? smoothstep(w, w * 0.15, abs(fract(f) - 0.5 + rag * 0.16)) * (1.0 - r / l) : 0.0, ball = smoothstep(0.42 + rag * 0.55 + age * 0.12, 0.05, r);
    I = ball * (1.25 - age * 0.6) + star * (1.15 - age) + exp(-r * r * 26.0) * 1.2 * (1.0 - age * 0.7) + exp(-r * 5.0) * smoothstep(1.0, 0.6, r) * 0.22; I *= 1.0 - age * 0.35 * fb(q.xy * 7.0 + s);
  } else {
    float x = q.x, e = fb(vec2(x * 3.2 - age * 1.4, q.y * 1.7) + s) - 0.42, w = (0.2 + 0.75 * sqrt(max(x, 0.0))) * (1.05 - x) + e * 0.45; I = smoothstep(w, w * 0.25, abs(q.y)) * smoothstep(1.0, 0.45, x + e * 0.55 + age * 0.25) * smoothstep(-0.02, 0.06, x) * (1.0 - age * 0.45); I *= 0.75 + 0.5 * fb(vec2(x * 9.0, q.y * 4.0) + s); if (q.z > 1.5) I *= 0.8;
  }
  I *= power; if (I < 0.004) discard; vec3 c = mix(vec3(0.92, 0.2, 0.03), vec3(1.0, 0.55, 0.16), smoothstep(0.02, 0.4, I)); c = mix(c, vec3(1.0, 0.92, 0.72), smoothstep(0.4, 1.0, I)); float k = min(I, 1.6);
  gl_FragColor = vec4(mix(c * min(k, 1.0), pow(c, vec3(2.2)) * k * k * 9.0, raw), 1.0); }`;

export class Muzzle {
  constructor(layer = 1) {
    this.group = new THREE.Group(); this.group.visible = false; this.layer = layer; this.shapes = {}; this.t = 0; this.now = null;
    this.u = { seed: { value: 0 }, age: { value: 0 }, power: { value: 1 }, rays: { value: 5 }, ray: { value: 1 }, raw: rawLight };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  }
  _shape(k) {
    if (this.shapes[k]) return this.shapes[k]; const S = SHAPES[k] || SHAPES.rifle, P = [], Q = [], I = [], v = (x, y, z, a, b, c) => { P.push(x, y, z); Q.push(a, b, c); return P.length / 3 - 1; }, R = S.r;
    // a quad from `from` along `dir`, `len` long and `wide` to each side along `out`
    const face = (from, dir, out, len, wide, z) => { const c = [[0, -1], [1, -1], [1, 1], [0, 1]].map(([x, y]) => v(...[0, 1, 2].map(i => from[i] + dir[i] * x * len + out[i] * y * wide), x, y, z)); I.push(c[0], c[1], c[2], c[0], c[2], c[3]); };
    { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => v(x * R, y * R, -0.018, x, y, 0)); I.push(c[0], c[1], c[2], c[0], c[2], c[3]); }
    for (const a of [0.4, 1.45, 2.5]) face([0, 0, 0.004], [0, 0, -1], [Math.cos(a), Math.sin(a), 0], S.on, S.on * 0.36, 1);
    if (S.jet) for (const s of [-1, 1]) for (const o of [[0, 1, 0], [0, 0, 1]]) face([s * 0.012, 0, 0.012], [s * Math.cos(S.lean), 0.05, Math.sin(S.lean)], o, S.jet, S.jet * 0.34, 2);
    if (S.up) for (const o of [[0.8, -0.5, 0], [0, 0, 1]]) face([0.004, 0.008, 0], [0.45, 0.85, -0.25], o, S.up, S.up * 0.36, 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I);
    const m = this.shapes[k] = new THREE.Mesh(g, this.mat); m.layers.set(this.layer); m.frustumCulled = false; m.renderOrder = 30; m.visible = false; this.group.add(m); return m;
  }
  /** Fire: which gun, how big (1 is normal). */
  go(id, size = 1) {
    const k = KIND[id] || 'rifle', S = SHAPES[k], m = this._shape(k); if (this.now) this.now.visible = false; this.now = m; m.visible = true; m.scale.setScalar(rand(0.82, 1.22) * size); m.rotation.z = k === 'sniper' || k === 'ak' ? rand(-0.12, 0.12) : rand(6.28);
    const U = this.u; U.seed.value = Math.random(); U.rays.value = S.rays; U.ray.value = S.ray; U.power.value = Math.random() < 0.16 ? rand(0.35, 0.6) : rand(0.85, 1.15); this.t = 0.036; this.first = true;
  }
  update(dt) { this.t -= dt; this.group.visible = this.t > 0; if (this.first) { this.u.age.value = 0; this.first = false; } else this.u.age.value = 1; }
}
