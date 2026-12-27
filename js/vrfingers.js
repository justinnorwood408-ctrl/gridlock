// The fingers of your hands in VR. Every finger is three bones that bend in one plane, as real ones do: they lie apart in an open
// hand and side by side in a fist. A finger that closes stops joint by joint on what it meets, and one that is pushed against
// something bends backwards or curls up until it fits.
import { THREE, clamp, lerp, smoothstep, v3, DEG } from './core.js';

// Everything here is worked out for the right hand, in the frame of its fist (vrhands.js): +x out of the back of the hand, -y where
// the fingers point, -z the thumb's side. The left hand is the same hand in a mirror.
const Q = () => new THREE.Quaternion(), ONE = Q(), _m = new THREE.Matrix4(), _a = v3(), _b = v3(), _c = v3(), _q = Q(), _q2 = Q(), _s = v3();
export const LONG = ['index', 'middle', 'ring', 'pinky'];
/** For each long finger: which way it points when folded (degrees towards the thumb), how far it leans to its neighbours on the way, and how thick each bone is: radius and how far its middle lies towards the palm. */
const SHAPE = [
  { t: 17, lat: 0.075, r: [0.0098, 0.0076, 0.0068], o: [0.0060, 0.0034, 0.0026] },
  { t: 11, lat: 0.02, r: [0.0098, 0.0080, 0.0072], o: [0.0058, 0.0044, 0.0036] },
  { t: 4, lat: -0.045, r: [0.0094, 0.0076, 0.0066], o: [0.0046, 0.0042, 0.0026] },
  { t: -5, lat: -0.13, r: [0.0084, 0.0066, 0.0060], o: [0.0030, 0.0040, 0.0028] },
];
/** Where on each bone it can touch something: [bone, how far along]. */
const SPOTS = [[0, 0.5], [0, 0.95], [1, 0.55], [1, 1], [2, 0.42], [2, 0.8]], NS = SPOTS.length;
/** How far joints go: bent back, and closed. */
export const BACK = [-58 * DEG, -5 * DEG, -22 * DEG], SHUT = [[80, 103, 56], [80, 105, 58], [81, 104, 58], [83, 100, 58]].map(a => a.map(x => x * DEG));
const STEPS = 12, SKIN = 0.0012;

/** The angles of a finger that is `c` closed: 0 straight, about 0.2 at rest, 1 a fist. The last is how far it is spread. */
export function bend(i, c, out = [0, 0, 0, 0]) { const S = SHUT[i]; if (c < 0) { out[0] = lerp(-8 * DEG, BACK[0], -c); out[1] = 5 * DEG * (1 + c); out[2] = lerp(3 * DEG, BACK[2], -c); out[3] = 1; return out; } out[0] = lerp(-8 * DEG, S[0], Math.pow(c, 1.1)); out[1] = lerp(5 * DEG, S[1], Math.pow(c, 0.85)); out[2] = lerp(3 * DEG, S[2], c); out[3] = 1 - smoothstep(c, 0, 0.45); return out; }

// ---------------------------------------------------------------- the thumb
const dirs = L => L.map(([u, n]) => { const y = v3(...u).normalize(), x = v3(...n).addScaledVector(y, -v3(...n).dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, v3().crossVectors(x, y))); });
/** How the thumb's three bones lie: where each points, and which way its nail looks. */
export const THUMB = {
  up: dirs([[[0.2, -0.32, -0.92], [0.9, 0.35, 0.1]], [[0.1, -0.12, -0.98], [0.72, 0.68, 0]], [[0.12, 0.1, -0.98], [0.7, 0.7, 0.1]]]),
  wrap: dirs([[[-0.3, -0.42, -0.85], [0.72, 0.4, -0.5]], [[-0.72, -0.62, -0.3], [0.1, 0.3, -0.95]], [[-0.62, -0.78, 0.1], [-0.35, 0.3, -0.88]]]),
  over: dirs([[[-0.45, -0.45, -0.77], [0.55, 0.35, -0.75]], [[-0.88, -0.47, 0.1], [-0.25, 0.25, -0.93]], [[-0.25, -0.5, 0.83], [-0.85, 0.15, -0.4]]]),
  press: dirs([[[-0.05, -0.55, -0.83], [0.85, 0.3, -0.35]], [[-0.38, -0.86, -0.33], [0.4, 0.15, -0.9]], [[-0.34, -0.93, 0.02], [0.2, -0.05, -0.97]]]),
  flat: dirs([[[0.22, -0.62, -0.75], [0.93, 0.3, 0.05]], [[-0.02, -0.86, -0.5], [0.86, 0.2, -0.45]], [[-0.05, -0.93, -0.36], [0.82, 0.15, -0.5]]]),
  // round the back of a handle, at four heights: over the top of it, under what is above it; then in against its far side
  out: dirs([[[-0.55, 0.15, -0.82], [0.6, 0.45, -0.6]], [[-0.85, -0.45, -0.28], [-0.1, 0.6, -0.8]], [[-0.5, -0.85, -0.12], [-0.6, 0.4, -0.7]]]),
  low: dirs([[[-0.7, 0.22, -0.66], [0.5, 0.5, -0.7]], [[-0.82, -0.55, 0], [-0.2, 0.45, -0.87]], [[-0.42, -0.9, 0.08], [-0.7, 0.35, -0.62]]]),
  under: dirs([[[-0.8, 0.3, -0.48], [0.42, 0.5, -0.75]], [[-0.78, -0.6, 0.14], [-0.25, 0.45, -0.86]], [[-0.35, -0.92, 0.16], [-0.75, 0.35, -0.55]]]),
  lower: dirs([[[-0.88, 0.32, -0.3], [0.35, 0.45, -0.82]], [[-0.78, -0.58, 0.22], [-0.3, 0.45, -0.84]], [[-0.35, -0.9, 0.26], [-0.75, 0.35, -0.55]]]),
  wide: dirs([[[-0.7, 0.5, -0.5], [0.45, 0.6, -0.65]], [[-0.97, 0.12, -0.2], [0, 0.85, -0.5]], [[-0.92, -0.36, -0.1], [-0.3, 0.8, -0.5]]]),
  round: dirs([[[-0.45, -0.42, -0.75], [0.6, 0.45, -0.6]], [[-0.55, -0.83, -0.1], [-0.2, 0.25, -0.95]], [[0.05, -0.98, 0.2], [-0.85, 0.05, -0.5]]]),
  // up along the side of something flat, and pressed against that side
  edge: dirs([[[0.08, -0.34, -0.93], [0.88, 0.35, 0]], [[-0.12, -0.16, -0.97], [0.6, 0.75, -0.15]], [[-0.05, 0.04, -1], [0.5, 0.85, 0]]]),
  press2: dirs([[[0.05, -0.62, -0.78], [0.88, 0.35, 0]], [[-0.12, -0.66, -0.74], [0.6, 0.6, -0.5]], [[-0.1, -0.52, -0.85], [0.5, 0.75, -0.4]]]),
  side: dirs([[[-0.02, -0.4, -0.92], [0.88, 0.2, -0.3]], [[-0.36, -0.42, -0.83], [0.55, 0.45, -0.6]], [[-0.3, -0.25, -0.92], [0.4, 0.75, -0.5]]]),
};
const TR = [0.0108, 0.0092, 0.0084], TSPOTS = [[1, 0.35], [1, 0.95], [2, 0.45], [2, 0.8]];

/** The lengths, joints and resting turns of the hand model, and what the fingers do with them. */
export class Skeleton {
  /** K: the right hand of the model with every joint at rest and the hand itself unturned at the origin. */
  constructor(K) {
    const inv = K.glove.matrixWorld.clone().invert(), at = b => { const p = v3(), q = Q(); _m.multiplyMatrices(inv, b.matrixWorld).decompose(p, q, _s); return { p, q }; };
    this.f = LONG.map((n, i) => {
      const J = K.J[n], A = J.map(j => at(j.b)), T = at(K.tip[n]).p, S = SHAPE[i], p = [A[0].p, A[1].p, A[2].p, T], F = { i, base: at(J[0].b.parent).q.invert(), p0: A[0].p, L: [0, 1, 2].map(k => p[k + 1].distanceTo(p[k])), t0: Math.atan2(-(p[1].z - p[0].z), -(p[1].y - p[0].y)), t1: S.t * DEG, lat: S.lat, r: S.r, o: S.o, rest: [0, 0, 0, 1], E: [], fx: v3(), px: v3() };
      this.plane(F, 1); let was = 0; for (let k = 0; k < 3; k++) { const u = p[k + 1].clone().sub(p[k]).normalize(), a = Math.atan2(u.dot(F.px), u.dot(F.fx)); F.rest[k] = a - was; was = a; F.E.push(this.turn(F, a, Q()).invert().multiply(A[k].q)); } F.sum = was; return F;
    });
    const J = K.J.thumb, A = J.map(j => at(j.b)), T = at(K.tip.thumb).p; this.t = { base: at(J[0].b.parent).q.invert(), p0: A[0].p, L: [A[1].p.distanceTo(A[0].p), A[2].p.distanceTo(A[1].p), T.distanceTo(A[2].p)], rest: A.map(a => a.q), W: [Q(), Q(), Q()] }; THUMB.open ||= this.t.rest;
    this.P = [v3(), v3(), v3(), v3()]; this.S = new Float64Array(NS * 4); this.others = new Float64Array(4 * 6 * 4); this.g = [0, 0, 0]; this.tp = [v3(), v3(), v3(), v3()];
  }
  /** The plane a finger bends in: forwards (fx) and into the palm (px), when it is spread by s. */
  plane(F, s) { const t = lerp(F.t1, F.t0, s), c = Math.cos(t), n = Math.sin(t), l = F.lat, k = l * n; F.fx.set(0, -c, -n); F.px.set(-1, -c * k, l - n * k).normalize(); return F; }
  /** The turn of a bone that points `a` round in that plane. */
  turn(F, a, out) { const c = Math.cos(a), s = Math.sin(a), y = _a.copy(F.fx).multiplyScalar(c).addScaledVector(F.px, s), x = _b.copy(F.fx).multiplyScalar(s).addScaledVector(F.px, -c); return out.setFromRotationMatrix(_m.makeBasis(x, y, _c.crossVectors(x, y))); }
  /** Where the joints of finger i are (P: knuckle, two joints, tip) and what can touch (S: x, y, z, radius for each spot). */
  place(i, a) {
    const F = this.plane(this.f[i], a[3]), P = this.P, S = this.S; P[0].copy(F.p0); let t = 0, n = 0; for (let k = 0; k < 3; k++) { t += a[k]; const c = Math.cos(t), s = Math.sin(t), L = F.L[k], ux = F.fx.x * c + F.px.x * s, uy = F.fx.y * c + F.px.y * s, uz = F.fx.z * c + F.px.z * s, vx = F.px.x * c - F.fx.x * s, vy = F.px.y * c - F.fx.y * s, vz = F.px.z * c - F.fx.z * s, b = P[k], o = F.o[k], r = F.r[k];
      for (; n < NS && SPOTS[n][0] === k; n++) { const l = SPOTS[n][1] * L, j = n * 4; S[j] = b.x + ux * l + vx * o; S[j + 1] = b.y + uy * l + vy * o; S[j + 2] = b.z + uz * l + vz * o; S[j + 3] = r; } P[k + 1].set(b.x + ux * L, b.y + uy * L, b.z + uz * L); }
    return this;
  }
  /** How much room each bone of finger i has with these angles: below zero, it is in something. */
  room(i, a, feel) { this.place(i, a); const g = this.g, S = this.S; g[0] = g[1] = g[2] = 1; for (let n = 0; n < NS; n++) { const j = n * 4, k = SPOTS[n][0], d = feel.at(S[j], S[j + 1], S[j + 2]) - S[j + 3] + SKIN; if (d < g[k]) g[k] = d; } return g; }

  /** Close finger i from one pose towards another. Each bone stops where it meets something; the bones beyond it go on. */
  close(i, from, to, feel, out) {
    const cur = out; for (let k = 0; k < 4; k++) cur[k] = from[k]; let on = 0, last = 0; const nx = [0, 0, 0, 0], mix = (t, o) => { for (let k = 0; k < 4; k++) o[k] = k < on ? cur[k] : k === 3 && on ? cur[3] : from[k] + (to[k] - from[k]) * t; return o; };
    for (let n = 1; n <= STEPS && on < 3; n++) {
      const t = n / STEPS; mix(t, nx); let g = this.room(i, nx, feel);
      while (on < 3) {
        let bad = -1; for (let k = on; k < 3; k++) if (g[k] < 0) { bad = k; break; } if (bad < 0) break;
        // this bone has met something: find where exactly, and stop it and those before it there
        let lo = last, hi = t; for (let z = 0; z < 4; z++) { const m = (lo + hi) / 2; mix(m, nx); g = this.room(i, nx, feel); let ok = true; for (let k = on; k <= bad; k++) if (g[k] < 0) ok = false; if (ok) lo = m; else hi = m; }
        mix(lo, nx); for (let k = on; k <= bad; k++) cur[k] = nx[k]; if (!on) cur[3] = nx[3]; on = bad + 1; mix(t, nx); g = this.room(i, nx, feel);
      }
      last = t;
    }
    mix(1, nx); for (let k = 0; k < 4; k++) cur[k] = nx[k]; return on;
  }
  /** Finger i is in something: bend it back (way 1) or curl it up (way -1) until it is out. Gives back how far it had to go, 0 to 1. */
  give(i, a, feel, way, out) {
    const S = SHUT[i], nx = [0, 0, 0, 0], mix = e => { const f = Math.min(1, e * 1.7); if (way > 0) { nx[0] = lerp(a[0], Math.min(a[0], BACK[0]), e); nx[1] = lerp(a[1], Math.min(a[1], BACK[1]), f); nx[2] = lerp(a[2], Math.min(a[2], BACK[2] * (0.35 + 0.65 * e)), f); nx[3] = lerp(a[3], 1.15, Math.min(1, e * 1.2)); } else { nx[0] = lerp(a[0], Math.max(a[0], S[0]), e); nx[1] = lerp(a[1], Math.max(a[1], S[1]), f); nx[2] = lerp(a[2], Math.max(a[2], S[2]), f); nx[3] = lerp(a[3], 0, e); } return nx; }, low = g => Math.min(g[0], g[1], g[2]);
    let best = -1, be = 1, was = 0; for (let n = 1; n <= 14; n++) { const e = n / 14, g = low(this.room(i, mix(e), feel)); if (g >= 0) { let lo = was, hi = e; for (let z = 0; z < 4; z++) { const m = (lo + hi) / 2; if (low(this.room(i, mix(m), feel)) >= 0) hi = m; else lo = m; } mix(hi); for (let k = 0; k < 4; k++) out[k] = nx[k]; return hi; } if (g > best) { best = g; be = e; } was = e; }
    mix(be); for (let k = 0; k < 4; k++) out[k] = nx[k]; return be;
  }
  /** Which way is out for finger i as it stands: above zero towards the back of the hand, below zero towards the palm. */
  side(i, a, feel) { this.place(i, a); const S = this.S; let low = 0, at = -1; for (let n = 1; n < NS; n++) { const j = n * 4, d = feel.at(S[j], S[j + 1], S[j + 2]) - S[j + 3]; if (d < low) { low = d; at = n; } } if (at < 0) return 0; const F = this.f[i]; let t = 0; for (let k = 0; k <= SPOTS[at][0]; k++) t += a[k]; const c = Math.cos(t), s = Math.sin(t), v = _c.copy(F.px).multiplyScalar(c).addScaledVector(F.fx, -s); feel.way(S[at * 4], S[at * 4 + 1], S[at * 4 + 2], _a); return -v.dot(_a); }

  /** Bend finger i so that the pad of its tip lies at `at` and presses along `dir`, going round what is in the way. */
  reach(i, at, dir, feel) {
    const F = this.f[i], P = this.P, S = this.S, a = [0, 0, 0, 0], best = [0, 0, 0, 0]; let low = 1e9; const lim = [[-0.45, 1.35], [0, 1.85], [-0.1, 1.15], [-0.7, 1.5]];
    const cost = () => {
      this.place(i, a); const t = a[0] + a[1] + a[2], c = Math.cos(t), s = Math.sin(t), vx = F.px.x * c - F.fx.x * s, vy = F.px.y * c - F.fx.y * s, vz = F.px.z * c - F.fx.z * s, k = F.r[2] + F.o[2] - 0.0012, x = lerp(P[2].x, P[3].x, 0.6) + vx * k - at.x, y = lerp(P[2].y, P[3].y, 0.6) + vy * k - at.y, z = lerp(P[2].z, P[3].z, 0.6) + vz * k - at.z; let e = x * x + y * y + z * z + 7e-5 * (1 - vx * dir.x - vy * dir.y - vz * dir.z) + 1.2e-5 * (a[2] - a[1] * 0.5) ** 2 + 4e-6 * (a[3] - 0.6) ** 2; if (e > low) return e;
      for (let n = 0; n < NS - 1; n++) { const j = n * 4, d = feel.at(S[j], S[j + 1], S[j + 2]) - S[j + 3] + 0.0015; if (d < 0) e += d * d * 3; } return e; };
    const take = () => { const e = cost(); if (e < low) { low = e; for (let k = 0; k < 4; k++) best[k] = a[k]; return true; } return false; };
    for (let w = -0.6; w < 1.5; w += 0.4) for (let u = -0.35; u < 1.3; u += 0.2) for (let v = 0; v < 1.8; v += 0.2) for (const q of [0.3, 0.7]) { a[0] = u; a[1] = v; a[2] = v * q; a[3] = w; take(); }
    for (let st = 0.1; st > 0.004; st /= 2) for (let n = 0, go = true; go && n < 6; n++) { go = false; for (let k = 0; k < 4; k++) for (const d of [st, -st]) { for (let q = 0; q < 4; q++) a[q] = best[q]; a[k] = clamp(a[k] + d * (k === 3 ? 2 : 1), lim[k][0], lim[k][1]); if (take()) go = true; } }
    best.off = Math.sqrt(low); return best;
  }

  // ---------------------------------------------------------------- the thumb
  /** Where the thumb is with its three bones turned like this. */
  thumbAt(W) { const T = this.t, P = this.tp; P[0].copy(T.p0); for (let k = 0; k < 3; k++) P[k + 1].set(0, T.L[k], 0).applyQuaternion(W[k]).add(P[k]); return P; }
  thumbRoom(W, feel, self) {
    const P = this.thumbAt(W); let g1 = 1, g2 = 1; for (let n = 0; n < TSPOTS.length; n++) { const [k, l] = TSPOTS[n], r = TR[k], u = P[k], w = P[k + 1], q = W[k], ox = -(2 * (q.x * q.x + q.w * q.w) - 1) * 0.0035, oy = -2 * (q.x * q.y + q.z * q.w) * 0.0035, oz = -2 * (q.x * q.z - q.y * q.w) * 0.0035, x = lerp(u.x, w.x, l) + ox, y = lerp(u.y, w.y, l) + oy, z = lerp(u.z, w.z, l) + oz; let d = feel ? feel.at(x, y, z) - r + SKIN : 1;
      if (self) { const O = this.others; for (let j = 0; j < 12; j++) { const e = Math.hypot(O[j * 4] - x, O[j * 4 + 1] - y, O[j * 4 + 2] - z) - r - O[j * 4 + 3] + 0.002; if (e < d) d = e; } } if (k === 1) g1 = Math.min(g1, d); else g2 = Math.min(g2, d); }
    this.g[0] = 1; this.g[1] = g1; this.g[2] = g2; return this.g;
  }
  /** Remember where the first two fingers lie, so that the thumb can rest on them. A: all four fingers' angles. */
  lay(A) { for (let i = 0; i < 2; i++) { this.place(i, A[i]); for (let n = 0; n < NS; n++) for (let k = 0; k < 4; k++) this.others[(i * NS + n) * 4 + k] = this.S[n * 4 + k]; } return this; }
  /** Bring the thumb from one way to lie to another, until it meets something. W: where the answer goes. */
  thumb(from, to, feel, self, W) {
    const mix = (t, t2) => { W[0].slerpQuaternions(from[0], to[0], t); W[1].slerpQuaternions(from[1], to[1], t); W[2].slerpQuaternions(from[2], to[2], t2); return this.thumbRoom(W, feel, self); };
    let g = mix(0, 0), t = 0, stop = false; const l1 = Math.min(0, g[1] - 5e-4), l2 = Math.min(0, g[2] - 5e-4), hit = () => g[1] < l1 || g[2] < l2, N = 12;      // pressed a little into it at the start: no deeper than that
    for (let n = 1; n <= N && !stop; n++) { g = mix(n / N, n / N); if (hit()) { let lo = (n - 1) / N, hi = n / N; for (let z = 0; z < 4; z++) { const m = (lo + hi) / 2; g = mix(m, m); if (hit()) hi = m; else lo = m; } t = lo; stop = true; } else t = n / N; }
    // the last bone goes on until its pad lies on it too
    let u = t; if (stop) for (let n = 1; n <= 8; n++) { const m = t + (1.35 - t) * n / 8; g = mix(t, m); if (g[2] < l2) break; u = m; } mix(t, u); return t;
  }

  // ---------------------------------------------------------------- onto the model
  /** Turn the bones of a hand: A the four fingers' angles, W the thumb's bones. */
  set(J, A, W) {
    for (let i = 0; i < 4; i++) { const F = this.plane(this.f[i], A[i][3]), B = J[LONG[i]]; let t = 0; _q2.copy(F.base); for (let k = 0; k < 3; k++) { t += A[i][k]; const e = smoothstep(t - F.sum, 0.2, 2.1), w = this.turn(F, t, _q); if (e < 1) w.multiply(e > 0 ? _h.copy(F.E[k]).slerp(ONE, e) : F.E[k]); B[k].b.quaternion.copy(_q2).multiply(w); _q2.copy(w).invert(); } }
    _q2.copy(this.t.base); for (let k = 0; k < 3; k++) { J.thumb[k].b.quaternion.copy(_q2).multiply(W[k]); _q2.copy(W[k]).invert(); }
  }
}
const _h = Q();

/** What a hand can feel: flat pieces of the world near it, and the shapes of things. All in the hand's own (right-handed) frame. */
export class Feel {
  constructor() { this.planes = []; this.n = 0; this.solids = []; this.m = 0; }
  clear() { this.n = this.m = 0; return this; }
  get any() { return this.n + this.m > 0; }
  plane(nx, ny, nz, px, py, pz, reach = 0.05) { for (let i = 0; i < this.n; i++) { const o = this.planes[i]; if (o.x * nx + o.y * ny + o.z * nz > 0.985 && Math.abs(nx * px + ny * py + nz * pz - o.d) < 0.004) { o.reach = Math.max(o.reach, Math.hypot(px - o.px, py - o.py, pz - o.pz) + reach); return o; } } const o = (this.planes[this.n] ||= {}); this.n++; o.x = nx; o.y = ny; o.z = nz; o.d = nx * px + ny * py + nz * pz; o.px = px; o.py = py; o.pz = pz; o.reach = reach; return o; }
  /** S: a Solid. M: from the hand's frame to the solid's. dz: how far this part has slid back. */
  solid(S, M, dz = 0) { const o = (this.solids[this.m] ||= { e: new Float64Array(12) }), e = M.elements; this.m++; o.S = S; o.e[0] = e[0]; o.e[1] = e[4]; o.e[2] = e[8]; o.e[3] = e[12]; o.e[4] = e[1]; o.e[5] = e[5]; o.e[6] = e[9]; o.e[7] = e[13]; o.e[8] = e[2]; o.e[9] = e[6]; o.e[10] = e[10]; o.e[11] = e[14] - dz; return o; }
  /** How far this point is from anything; below zero inside. */
  at(x, y, z) {
    let d = 1; for (let i = 0; i < this.n; i++) { const p = this.planes[i], a = p.x * x + p.y * y + p.z * z - p.d; if (a < d) { const u = x - p.px - p.x * a, v = y - p.py - p.y * a, w = z - p.pz - p.z * a; if (u * u + v * v + w * w < p.reach * p.reach && a > -0.14) d = a; } }
    for (let i = 0; i < this.m; i++) { const o = this.solids[i], e = o.e, a = o.S.at(e[0] * x + e[1] * y + e[2] * z + e[3], e[4] * x + e[5] * y + e[6] * z + e[7], e[8] * x + e[9] * y + e[10] * z + e[11]); if (a < d) d = a; } return d;
  }
  way(x, y, z, o) { const e = 0.0025; o.set(this.at(x + e, y, z) - this.at(x - e, y, z), this.at(x, y + e, z) - this.at(x, y - e, z), this.at(x, y, z + e) - this.at(x, y, z - e)); const l = o.length(); return l > 1e-9 ? o.divideScalar(l) : o.set(0, 0, 0); }
}
/** Simple shapes with the same questions as a Solid. A bar along z; a slab's edge (the top at x = 0, its face at y = 0). */
export const Bar = r => ({ at: (x, y) => Math.hypot(x, y) - r });
export const Edge = () => ({ at: (x, y) => { const a = -x, b = -y; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); } });
/** A hand as something another hand can feel: its bones as thick lines, in the frame M takes it to. */
export class Flesh {
  constructor(sk, A, W, M) { const L = this.L = [], add = (a, b, r) => { const p = a.clone().applyMatrix4(M), q = b.clone().applyMatrix4(M).sub(p); L.push([p.x, p.y, p.z, q.x, q.y, q.z, 1 / Math.max(q.lengthSq(), 1e-9), r]); };
    for (let i = 0; i < 4; i++) { const F = sk.f[i], P = sk.place(i, A[i]).P; let t = 0; for (let k = 0; k < 3; k++) { t += A[i][k]; const v = _c.copy(F.px).multiplyScalar(Math.cos(t)).addScaledVector(F.fx, -Math.sin(t)).multiplyScalar(F.o[k]); add(P[k].clone().add(v), P[k + 1].clone().add(v).lerp(P[k].clone().add(v), k === 2 ? 0.2 : 0), F.r[k]); } add(F.p0.clone().add(_a.set(-0.004, 0, 0)), v3(0.038, 0.06, 0.02 + (i - 1.5) * 0.009), 0.0125); }
    const P = sk.thumbAt(W); add(P[0], P[1], 0.0125); add(P[1], P[2], TR[1]); add(P[2], P[3].clone().lerp(P[2], 0.25), TR[2]); }
  at(x, y, z) { let d = 1; for (const l of this.L) { const a = x - l[0], b = y - l[1], c = z - l[2], t = clamp((a * l[3] + b * l[4] + c * l[5]) * l[6], 0, 1), u = Math.hypot(a - l[3] * t, b - l[4] * t, c - l[5] * t) - l[7]; if (u < d) d = u; } return d; }
}
