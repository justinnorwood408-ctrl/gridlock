// What a blast does to the place it happens in: fire, smoke, earth or snow thrown up and raining back down, lumps that trail
// smoke, a burnt hollow that follows the ground, and bits left lying about.
import { THREE, game, rand, clamp, lerp, v3, pick, UP, lite } from './core.js';
import { GROUP } from './physics.js';
import { SORTS, stuffAt } from './stuff.js';
import { SHAPE } from './fx.js';

const _a = v3(), _b = v3(), _t = v3(), _s = v3(), _c = new THREE.Color(), _d = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), CELLS = lite ? 8 : 12;

/** The burnt hollow in soft ground (true), or the star of soot on something hard. */
function burnMaps(soft) {
  const N = lite ? 128 : 256, C = new Uint8Array(N * N * 4), M = new Uint8Array(N * N * 4), H = new Float32Array(N * N); let seed = soft ? 5 : 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const net = new Float32Array(4096).map(() => rnd()), noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (i, j) => net[((Y + j) & 63) * 64 + ((X + i) & 63)]; return lerp(lerp(g(0, 0), g(1, 0), a), lerp(g(0, 1), g(1, 1), a), b); }, fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.15 + noise(x * 8.9 + 3, y * 8.9) * 0.08;
  const lumps = []; for (let i = 0; i < (soft ? 90 : 40); i++) { const a = rnd() * 6.283, d = 0.28 + Math.pow(rnd(), 1.4) * 0.62; lumps.push([Math.cos(a) * d, Math.sin(a) * d, 0.008 + rnd() * rnd() * 0.045 * (1.1 - d), rnd()]); }
  const LL = new Float32Array(N * N), ll = new Float32Array(N * N); for (const [lx, ly, lr, lc] of lumps) { const px = (v, d) => clamp(Math.round((v + d + 1) / 2 * N), 0, N); for (let y = px(ly, -lr); y < px(ly, lr); y++) for (let x = px(lx, -lr); x < px(lx, lr); x++) { const X = (x + 0.5) / N * 2 - 1, Y = (y + 0.5) / N * 2 - 1, q = 1 - ((X - lx) * (X - lx) + (Y - ly) * (Y - ly)) / (lr * lr), o = y * N + x; if (q > 0) { LL[o] = Math.max(LL[o], Math.sqrt(q) * lr * 4); ll[o] = Math.max(ll[o], 0.5 + lc * 0.5); } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = (x + 0.5) / N * 2 - 1, Y = (y + 0.5) / N * 2 - 1, r = Math.hypot(X, Y), a = Math.atan2(Y, X), o = y * N + x, f = fbm(X * 7 + 20, Y * 7 + 20), ray = noise(Math.cos(a) * 9 + 30, Math.sin(a) * 9 + 30) * 0.6 + noise(Math.cos(a) * 21 + 10, Math.sin(a) * 21 + 40) * 0.4; const L = LL[o], l = ll[o];
    let v, A; if (soft) {
      const wob = fbm(X * 3.1 + 50, Y * 3.1 + 9), R = r / (0.82 + 0.36 * lerp(wob, ray, st(0.42, 0.75, r))), hole = 1 - st(0.02, 0.36, R), rim = Math.exp(-(((R - 0.4) / 0.085) ** 2)); H[o] = -hole * 0.5 + rim * 0.24 + (f - 0.5) * 0.22 * (1 - st(0.5, 0.95, R)) + L * 0.7;
      v = lerp(lerp(0.5, 0.17, st(0.3, 0.9, hole + (f - 0.5) * 0.5)), 0.92, rim * 0.75) * (0.72 + 0.56 * f); v = lerp(v, 0.85 * (0.6 + 0.6 * f), l * 0.7); const soot = (1 - st(0.1, 0.5 + 0.5 * lerp(0.5, ray, st(0.35, 0.7, r)), r)) * 0.45; v *= 1 - soot * (1 - rim * 0.6); A = Math.max(1 - st(0.42, 0.62 + 0.38 * ray, r + (f - 0.5) * 0.25), l > 0 ? 1 - st(0.8, 0.95, r) : 0);
    } else {
      const s = 1 - st(0.05, 0.42 + 0.58 * lerp(0.45, ray, st(0.3, 0.7, r)), r + (f - 0.5) * 0.18), pit = (1 - st(0.03, 0.17, r + (f - 0.5) * 0.3)) * st(0.42, 0.62, f + 0.12); H[o] = -pit * 0.12 - L * 0.25 + (f - 0.5) * 0.05 * s; v = lerp(0.06 + 0.1 * f, 0.42 * (0.6 + 0.6 * f), pit * 0.7); v = lerp(v, 0.4, l * 0.5); A = Math.max(s * (0.72 + 0.4 * f), l * 0.8 * (1 - st(0.7, 0.95, r)));
    }
    v = clamp(v, 0, 1); const w = o * 4; C[w] = v * 255; C[w + 1] = v * 249; C[w + 2] = v * 240; C[w + 3] = clamp(A, 0, 1) * (1 - st(0.9, 0.99, r)) * 255;
  }
  const at = (x, y) => H[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)], k = N * 0.055; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const gx = (at(x + 1, y) - at(x - 1, y)) * k, gy = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / Math.hypot(gx, gy, 1), w = (y * N + x) * 4; M[w] = 128 - gx * l * 127; M[w + 1] = 128 - gy * l * 127; M[w + 2] = 128 + l * 127; M[w + 3] = 255; }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }; return { map: tex(C, true), normalMap: tex(M) };
}

export class Blasts {
  constructor(fx, scene, phys) {
    this.fx = fx; this.phys = phys; this.lumps = []; this.due = []; this.i = this.b = 0;
    // hollows: each one a small net of its own, laid over the ground point by point
    const n = CELLS + 1, V = n * n, ix = []; for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) { const a = y * n + x; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const mats = [false, true].map(soft => { const m = new THREE.MeshStandardMaterial({ ...burnMaps(soft), transparent: true, depthWrite: false, roughness: 0.94, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); if (soft) m.normalScale.set(1.5, 1.5); return m; }); this.mats = mats;
    this.nets = Array.from({ length: lite ? 5 : 12 }, () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(V * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 4), 4)); g.setIndex(ix); const m = new THREE.Mesh(g, mats[0]); m.visible = false; m.frustumCulled = false; m.renderOrder = 1; m.receiveShadow = true; scene.add(m); return m; });
    // lumps of earth and stone that stay where they fell
    const g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position, key = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(q => q.toFixed(2)).join(); if (!key.has(k)) key.set(k, 0.66 + Math.random() * 0.6); const s = key.get(k); P.setXYZ(i, P.getX(i) * s, P.getY(i) * s * 0.8, P.getZ(i) * s); } g.computeVertexNormals();
    this.max = lite ? 50 : 170; this.bits = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 1 }), this.max); this.bits.count = 0; this.bits.frustumCulled = false; this.bits.castShadow = false; this.bits.receiveShadow = true; this.bits.setColorAt(0, _c.set('#fff')); scene.add(this.bits);
  }
  clear() { for (const m of this.nets) m.visible = false; this.bits.count = this.b = 0; this.lumps.length = this.due.length = 0; }

  /** Lay a hollow over whatever is there. */
  lay(p, n, size, soft, S, snow) {
    const m = this.nets[this.i = (this.i + 1) % this.nets.length], G = m.geometry.attributes, N = CELLS + 1, spin = rand(6.283), cs = Math.cos(spin), sn = Math.sin(spin); m.material = this.mats[soft ? 1 : 0]; _t.set(1, 0, 0); if (Math.abs(n.x) > 0.9) _t.set(0, 0, 1); _t.addScaledVector(n, -_t.dot(n)).normalize(); const u = _t.clone(), w = v3().crossVectors(n, u), up = v3().copy(n).negate(), inner = _c.set(snow ? '#8a7868' : S.tint || '#ffffff'), outer = _d.set(S.tint || '#ffffff');
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const x = k / CELLS * 2 - 1, y = j / CELLS * 2 - 1, r = Math.hypot(x, y); _a.copy(p).addScaledVector(u, x * size).addScaledVector(w, y * size); let on = 1; const h = r < 1.05 ? this.phys.ray(_b.copy(_a).addScaledVector(n, 0.75), up, 1.7, GROUP.staticOnly) : null;
      if (h && h.t > 0.01 && h.normal.dot(n) > 0.45) { _a.copy(h.point); _s.copy(h.normal); } else { on = 0; _s.copy(n); } _a.addScaledVector(_s, soft ? 0.035 : 0.012); G.position.setXYZ(i, _a.x, _a.y, _a.z); G.normal.setXYZ(i, _s.x, _s.y, _s.z); G.uv.setXY(i, 0.5 + (x * cs - y * sn) * 0.5, 0.5 + (x * sn + y * cs) * 0.5); const q = clamp((r - 0.25) / 0.35, 0, 1); G.color.setXYZW(i, lerp(inner.r, outer.r, q), lerp(inner.g, outer.g, q), lerp(inner.b, outer.b, q), on);
    }
    // no cliffs: a corner that lies far from its neighbours is left out
    const A = G.position.array, F = G.color.array; for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) if (F[i * 4 + 3]) for (const o of [k ? i - 1 : i, k < CELLS ? i + 1 : i, j ? i - N : i, j < CELLS ? i + N : i]) if (F[o * 4 + 3] && Math.abs((A[i * 3] - A[o * 3]) * n.x + (A[i * 3 + 1] - A[o * 3 + 1]) * n.y + (A[i * 3 + 2] - A[o * 3 + 2]) * n.z) > size * 0.3) F[i * 4 + 3] = 0.001;
    for (const k of ['position', 'normal', 'uv', 'color']) G[k].needsUpdate = true; m.visible = true;
  }
  /** Lumps that will be lying there once they have come down. */
  litter(p, R, S, soft) {
    const n = Math.round((lite ? 8 : 26) * clamp(R / 6, 0.5, 1.6)); for (let i = 0; i < n; i++) { const a = rand(6.283), d = (0.3 + Math.sqrt(Math.random())) * R * 0.7, h = this.phys.ray(_a.set(p.x + Math.cos(a) * d, p.y + 1.2, p.z + Math.sin(a) * d), _b.set(0, -1, 0), 3.2, GROUP.staticOnly); if (!h || h.t < 0.02 || h.normal.y < 0.6) continue; const s = rand(0.012, soft ? 0.08 : 0.042) * (Math.random() < 0.15 ? 1.5 : 1); this.due.push({ t: 0.45 + d / R * 0.9 + rand(0.3), p: h.point.clone().setY(h.point.y + s * 0.3), s, c: pick(S.bits), d: rand(0.35, 0.75) }); }
  }

  /** The blast itself. What goes up depends on what it lies on. */
  go(p, R) {
    const fx = this.fx, P = fx.parts, g = this.phys.ray(_a.copy(p).addScaledVector(UP, 0.4), _b.set(0, -1, 0), 2.5, GROUP.staticOnly), at = g ? g.point.clone() : p.clone(), n = g ? g.normal.clone() : UP.clone(), what = g ? stuffAt(at, n, g.owner) : null, S = SORTS[what] || SORTS.stone, soft = !!g && !!(S.clods || S.pour || S.flutter), wet = !!g && !!S.splash, k = Math.sqrt(R / 6), few = lite || game.quality?.name === 'low' || P.n > P.max * 0.45 ? 0.42 : 1, N = c => Math.round(c * few), { x, y, z } = p, snow = what === 'snow', D = snow ? [1.25, 1.25, 1.27] : S.dust[0], big = few < 1 ? 1.35 : 1;
    fx.flash(p, '#ffa040', 260, 0.34, 1, 34);
    // the flash and the fire, over in a third of a second
    P.emit(x, y + 0.5, z, 0, 0, 0, [1, 0.86, 0.62], { life: 0.1, size: R * 0.7, size1: R * 1.5, add: true, alpha: 1 });
    for (let i = 0; i < N(soft ? 12 : 22); i++) { const a = rand(6.28), s = rand(1, 9) * k; P.emit(x, y + 0.3, z, Math.cos(a) * s, rand(1, soft ? 10 : 8) * k, Math.sin(a) * s, pick([[1, 0.52, 0.16], [1, 0.62, 0.24], [1, 0.42, 0.12]]), { life: rand(0.16, 0.42), size: rand(0.6, 1.2) * k * big, size1: rand(1.7, 2.8) * k * big, add: true, drag: 5, shape: SHAPE.smoke, alpha: 0.9, spin: rand(-2, 2) }); }
    fx.burst(p, UP, N(soft ? 24 : 60), [[1, 0.8, 0.4], [1, 0.6, 0.2]], { life: 0.8, size: 0.026, v0: 8, v1: 28, grav: 14, drag: 1.5, stretch: 0.03, add: true, spread: soft ? 0.8 : 1.6 });
    // the dark smoke of it, rolling upwards
    for (let i = 0; i < N(soft ? 12 : 26); i++) { const a = rand(6.28), s = rand(0.5, 5), q = rand(0.1, 0.32); P.emit(x + Math.cos(a) * 0.3, y + 0.6, z + Math.sin(a) * 0.3, Math.cos(a) * s, rand(2, 8) * k, Math.sin(a) * s, [q, q * 0.96, q * 0.92], { life: rand(1.8, 4.6), size: rand(0.8, 1.5) * k * big, size1: rand(3, 5.4) * k * big, drag: 2, grav: -0.5, shape: SHAPE.smoke, alpha: 0.72, spin: rand(-0.5, 0.5) }); }
    if (soft || wet) {
      // jets of earth, straight up and leaning out, each one a string of puffs that thins as it climbs
      for (let j = 0; j < N(13); j++) { const a = rand(6.28), lean = rand(0.03, 0.55), v = rand(11, 21) * k * (1 - lean * 0.5); for (let i = 0; i < 6; i++) { const q = v * (0.35 + 0.65 * i / 5), d = 0.55 + rand(0.5), u = 0.25 * i / 5; P.emit(x + rand(-0.25, 0.25) + Math.cos(a) * lean * u, at.y + 0.2 + u, z + rand(-0.25, 0.25) + Math.sin(a) * lean * u, Math.cos(a) * q * lean, q, Math.sin(a) * q * lean, [D[0] * d, D[1] * d, D[2] * d], { life: rand(1, 1.9) * k, size: rand(0.3, 0.55) * k * big * (1.15 - i * 0.12), size1: rand(1.2, 2.2) * k * big * (1.15 - i * 0.1), drag: 1.15, grav: 10, shape: SHAPE.smoke, alpha: wet ? 0.6 : 0.95, stretch: 0.11 }); } }
      // clods and lumps, up and back down again
      for (let i = 0; i < N(130); i++) { const a = rand(6.28), s = rand(0.3, 6.5) * k, c = pick(S.bits), d = rand(0.6, 1.1); P.emit(x, at.y + 0.1, z, Math.cos(a) * s, rand(5, 17) * k, Math.sin(a) * s, [c[0] * d, c[1] * d, c[2] * d], { life: rand(1.2, 2.8), size: rand(0.04, snow ? 0.2 : 0.17) * k * (Math.random() < 0.2 ? 1.5 : 1), grav: 11.5, drag: 0.25, alpha: 1 }); }
      // a skirt that runs out along the ground, and what stays in the air a while
      for (let i = 0; i < N(16); i++) { const a = i / 16 * 6.28 + rand(0.4), s = rand(5, 11) * k, d = rand(0.6, 1); P.emit(x + Math.cos(a) * 0.4, at.y + 0.25, z + Math.sin(a) * 0.4, Math.cos(a) * s, rand(0.4, 2), Math.sin(a) * s, [D[0] * d, D[1] * d, D[2] * d], { life: rand(1.2, 2.6), size: rand(0.5, 0.9) * k * big, size1: rand(1.8, 3) * k * big, drag: 3, grav: 0.1, shape: SHAPE.smoke, alpha: wet ? 0.3 : 0.6, spin: rand(-0.8, 0.8) }); }
      for (let i = 0; i < N(22); i++) { const a = rand(6.28), s = rand(0.6, 5), d = snow || wet ? 1 : rand(0.55, 1); P.emit(x, at.y + rand(0.4, 2.6), z, Math.cos(a) * s, rand(1, 6), Math.sin(a) * s, [D[0] * d, D[1] * d, D[2] * d], { life: rand(2.2, 5), size: rand(0.8, 1.6) * k * big, size1: rand(3, 5.4) * k * big, drag: 2, grav: snow ? 0.3 : -0.08, shape: SHAPE.smoke, alpha: wet ? 0.28 : 0.55, spin: rand(-0.4, 0.4) }); }
      if (snow) for (let i = 0; i < N(70); i++) P.emit(x + rand(-R, R) * 0.6, y + rand(1, 6), z + rand(-R, R) * 0.6, rand(-1, 1), rand(-0.4, 1.6), rand(-1, 1), [1, 1, 1], { life: rand(1.5, 5), size: rand(0.012, 0.03), grav: 0.7, drag: 1, alpha: 0.9 });
      for (let i = 0; i < (few < 1 ? 2 : 6); i++) game.audio?.play(snow ? 'hitSnow' : wet ? 'hitWater' : 'hitDirt', { gain: rand(0.12, 0.32), pos: at, ref: 9, rate: rand(0.8, 1.3), delay: rand(0.8, 2.1) });
    } else {
      // stone and floors: chips, and a skirt of dust along the ground
      fx.burst(at, n, N(70), S.bits, { life: 1.4, size: 0.075, v0: 4, v1: 17, grav: 14, drag: 0.5, spread: 1.3 });
      if (g) for (let i = 0; i < N(24); i++) { const a = i / 24 * 6.28 + rand(0.3), s = rand(5, 12) * k, d = rand(0.6, 0.95); P.emit(x + Math.cos(a) * 0.5, at.y + 0.25, z + Math.sin(a) * 0.5, Math.cos(a) * s, rand(0.3, 2.4), Math.sin(a) * s, [D[0] * d, D[1] * d, D[2] * d], { life: rand(1.4, 3), size: rand(0.5, 1) * k * big, size1: rand(2, 3.6) * k * big, drag: 3, grav: -0.1, shape: SHAPE.smoke, alpha: 0.55, spin: rand(-0.8, 0.8) }); }
      for (let i = 0; i < (few < 1 ? 2 : 5); i++) game.audio?.play('stone', { gain: rand(0.08, 0.2), pos: at, ref: 8, rate: rand(1.1, 1.7), delay: rand(0.7, 1.7) });
    }
    // lumps that trail smoke behind them
    for (let i = 0; i < (few < 1 ? 3 : 8); i++) { const a = rand(6.28), s = rand(3, 9) * k; this.lumps.push({ p: p.clone().addScaledVector(UP, 0.3), v: v3(Math.cos(a) * s, rand(7, 14) * k, Math.sin(a) * s), t: rand(1, 1.8), n: 0, y: at.y, c: soft ? D : [0.42, 0.4, 0.38], hot: !snow && !wet && Math.random() < 0.6 }); }
    if (g && !wet) { this.lay(at, n, R * (soft ? 0.42 : 0.46), soft, S, snow); this.litter(at, R, S, soft); }
    game.audio?.explosion(p);   // the thump through you comes with the shockwave (shock.js)
  }
  update(dt) {
    const E = this.fx.parts;
    for (let i = this.lumps.length - 1; i >= 0; i--) { const L = this.lumps[i]; L.v.y -= 12 * dt; L.p.addScaledVector(L.v, dt); if ((L.t -= dt) <= 0 || L.p.y < L.y - 0.3) { this.lumps.splice(i, 1); continue; } if ((L.n -= dt) <= 0) { L.n = 0.013; const f = Math.min(1, L.t * 1.4), q = rand(0.6, 1); E.emit(L.p.x, L.p.y, L.p.z, L.v.x * 0.06, L.v.y * 0.06 + 0.2, L.v.z * 0.06, [L.c[0] * q, L.c[1] * q, L.c[2] * q], { life: rand(0.6, 1.5), size: 0.16, size1: rand(0.4, 0.85), drag: 1.5, grav: -0.15, shape: SHAPE.smoke, alpha: 0.34 * f, spin: rand(-1, 1) }); if (L.hot) E.emit(L.p.x, L.p.y, L.p.z, L.v.x, L.v.y, L.v.z, [1, 0.6, 0.22], { life: 0.05, size: 0.1 * f, add: true, alpha: 0.9 }); } }
    let done = false; for (let i = this.due.length - 1; i >= 0; i--) { const L = this.due[i]; if ((L.t -= dt) > 0) continue; this.due.splice(i, 1); const j = this.b; this.b = (j + 1) % this.max; this.bits.count = Math.max(this.bits.count, j + 1); _q.setFromEuler(new THREE.Euler(rand(6), rand(6), rand(6))); this.bits.setMatrixAt(j, _m.compose(L.p, _q, _s.set(L.s, L.s * rand(0.6, 1), L.s * rand(0.7, 1.2)))); this.bits.setColorAt(j, _c.setRGB(L.c[0] * L.d, L.c[1] * L.d, L.c[2] * L.d, THREE.SRGBColorSpace)); done = true; }
    if (done) { this.bits.instanceMatrix.needsUpdate = this.bits.instanceColor.needsUpdate = true; }
  }
}
