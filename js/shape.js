// Building blocks for the maps: many boxes, posts, pipes and sheets gathered into a few meshes, with texture coordinates in metres.
import { THREE, v3 } from './core.js';

const clampTo = (e, l) => (e < -l ? -l : e > l ? l : e);
const _v = v3(), _n = v3(), _m3 = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = v3(1, 1, 1), _p = v3();
/** A place and a turn as a matrix. Turns in radians, y first. */
export const at = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
/** A matrix that lays the y axis of a shape along the line from a to b. */
export const between = (a, b) => { const d = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); return new THREE.Matrix4().compose(v3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.multiplyScalar(1 / (l || 1))), v3(1, 1, 1)); };
export const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

const WHITE = new THREE.Color(1, 1, 1), DYES = new Map();
export class Batch {
  /** cell: size of the squares the shapes are sorted into (0 = one mesh), so what is behind you is not drawn. */
  constructor(cell = 0, color = false) { this.cell = cell; this.parts = new Map(); this.mix = [0, 0, 0, 1]; this.color = color; this.tint = WHITE; }
  /** The colour of what comes next (only with color = true). */
  dye(c) { this.tint = DYES.get(c) || (DYES.set(c, new THREE.Color(c)), DYES.get(c)); return this; }
  _part(x, z) { const k = this.cell ? Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell) : ''; let p = this.parts.get(k); if (!p) this.parts.set(k, p = { p: [], n: [], u: [], x: [], i: [], t: [], last: null }); if (this.color && p.last !== this.tint) { p.t.push([p.p.length / 3, this.tint]); p.last = this.tint; } return p; }
  /** A box w wide, h high, d deep. o: u, v = where on the texture it starts; skip = letters of the sides to leave out (n s e w t b); turn = texture turned by 90 degrees; end = scale for the end faces; round = size of the bevel along its edges. */
  box(w, h, d, M, o = {}) {
    const E = M.elements, P = this._part(E[12], E[14]), { u = 0, v = 0, skip = '', turn = false, taper = 0 } = o, x = w / 2, y = h / 2, z = d / 2, k = 1 - taper; _m3.getNormalMatrix(M);
    const F = [['s', [-x, -y, z], [x, -y, z], [x * k, y, z * k], [-x * k, y, z * k], [0, 0, 1], w, h], ['n', [x, -y, -z], [-x, -y, -z], [-x * k, y, -z * k], [x * k, y, -z * k], [0, 0, -1], w, h], ['e', [x, -y, z], [x, -y, -z], [x * k, y, -z * k], [x * k, y, z * k], [1, 0, 0], d, h], ['w', [-x, -y, -z], [-x, -y, z], [-x * k, y, z * k], [-x * k, y, -z * k], [-1, 0, 0], d, h], ['t', [-x * k, y, z * k], [x * k, y, z * k], [x * k, y, -z * k], [-x * k, y, -z * k], [0, 1, 0], w, d], ['b', [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0], w, d]];
    for (const [id, a, b, c, e, n, fw, fh] of F) { if (skip.includes(id)) continue; const o0 = P.p.length / 3; _n.set(...n).applyMatrix3(_m3).normalize(); const long = turn; for (const [q, s, t] of [[a, 0, 0], [b, fw, 0], [c, fw, fh], [e, 0, fh]]) { _v.set(...q).applyMatrix4(M); P.p.push(_v.x, _v.y, _v.z); P.n.push(_n.x, _n.y, _n.z); long ? P.u.push(u + t, v + s) : P.u.push(u + s, v + t); P.x.push(...this.mix); } P.i.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3); }
    return this;
  }
  /** A box with round edges, r = how round; puff = how far its big faces bulge (cushions). */
  soft(w, h, d, r, M, o = {}) {
    const E = M.elements, P = this._part(E[12], E[14]), { u = 0, v = 0, puff = 0, seg = 2, skip = '' } = o, H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]) * 0.999; _m3.getNormalMatrix(M);
    const line = (a, n) => { const L = []; for (let i = 0; i < n; i++) L.push(-a + r * (1 - Math.tan((1 - i / n) * Math.PI / 4))); const m = puff ? 4 : 1; for (let i = 0; i <= m; i++) L.push(-(a - r) + 2 * (a - r) * i / m); for (let i = 1; i <= n; i++) L.push(a - r * (1 - Math.tan(i / n * Math.PI / 4))); return L; };
    for (const [id, a, b, c, s] of [['s', 0, 1, 2, 1], ['n', 0, 1, 2, -1], ['e', 2, 1, 0, 1], ['w', 2, 1, 0, -1], ['t', 0, 2, 1, 1], ['b', 0, 2, 1, -1]]) { if (skip.includes(id)) continue; const A = line(H[a], seg), B = line(H[b], seg), o0 = P.p.length / 3, flip = (c === 2 ? s < 0 : c === 0 ? s > 0 : s > 0);
      for (const y of B) for (const x of A) { const q = [0, 0, 0]; q[a] = x; q[b] = y; q[c] = H[c] * s; const k = q.map((e, i) => clampTo(e, H[i] - r)); let nx = q[0] - k[0], ny = q[1] - k[1], nz = q[2] - k[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const bul = puff ? puff * (1 - (x / H[a]) ** 2) * (1 - (y / H[b]) ** 2) * (c === 1 || H[c] < 0.12 ? 1 : 0.35) : 0; _v.set(k[0] + nx * (r + bul), k[1] + ny * (r + bul), k[2] + nz * (r + bul)).applyMatrix4(M); if (bul) { const g = [nx, ny, nz]; g[a] += 2 * puff * x / H[a] / H[a] * (1 - (y / H[b]) ** 2); g[b] += 2 * puff * y / H[b] / H[b] * (1 - (x / H[a]) ** 2); [nx, ny, nz] = g; } _n.set(nx, ny, nz).applyMatrix3(_m3).normalize(); P.p.push(_v.x, _v.y, _v.z); P.n.push(_n.x, _n.y, _n.z); P.u.push(u + x + H[a], v + y + H[b]); P.x.push(...this.mix); }
      const n = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < n - 1; i++) { const k = o0 + j * n + i, m = k + n; flip ? P.i.push(k, m + 1, k + 1, k, m, m + 1) : P.i.push(k, k + 1, m + 1, k, m + 1, m); } }
    return this;
  }
  /** A post, pipe or log along y. */
  rod(r0, r1, h, M, o = {}) {
    const E = M.elements, P = this._part(E[12], E[14]), { seg = 8, caps = 3, u = 0, v = 0, wob = 0, rings = 1, bend = 0, seed = 1, turn = false } = o, R = wob ? seeded(Math.floor(seed * 7919) + 3) : null, W = []; _m3.getNormalMatrix(M); const o0 = P.p.length / 3, C = Math.PI * (r0 + r1), wrap = Math.max(1, Math.round(C));
    if (wob) for (let i = 0; i < seg * (rings + 1); i++) W.push(1 + (R() - 0.5) * wob);
    for (let j = 0; j <= rings; j++) { const t = j / rings, r = r0 + (r1 - r0) * t, bx = bend * Math.sin(t * Math.PI); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, k = wob ? W[j * seg + (i % seg)] : 1; _v.set(Math.cos(a) * r * k + bx, (t - 0.5) * h, Math.sin(a) * r * k).applyMatrix4(M); _n.set(Math.cos(a), (r0 - r1) / h, Math.sin(a)).applyMatrix3(_m3).normalize(); P.p.push(_v.x, _v.y, _v.z); P.n.push(_n.x, _n.y, _n.z); turn ? P.u.push(v + t * h, u + i / seg * C) : P.u.push(u + i / seg * wrap * (C / wrap), v + t * h); P.x.push(...this.mix); } }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = o0 + j * (seg + 1) + i, b = a + seg + 1; P.i.push(a, b, a + 1, a + 1, b, b + 1); }
    for (const [bit, y, r, s] of [[1, -h / 2, r0, -1], [2, h / 2, r1, 1]]) if (caps & bit && r > 0.001) { const c = P.p.length / 3; _n.set(0, s, 0).applyMatrix3(_m3).normalize(); for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; _v.set(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(M); P.p.push(_v.x, _v.y, _v.z); P.n.push(_n.x, _n.y, _n.z); P.u.push(u + Math.cos(a) * r, v + Math.sin(a) * r); P.x.push(...this.mix); } for (let i = 1; i < seg - 1; i++) s > 0 ? P.i.push(c, c + i + 1, c + i) : P.i.push(c, c + i, c + i + 1); }
    return this;
  }
  /** Four corners, going round so that the face looks at you when they run against the clock. uv in metres unless given. */
  quad(a, b, c, d, uv) {
    const P = this._part(a[0], a[2]), o = P.p.length / 3; const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; _n.set(f[1] * e2[2] - f[2] * e2[1] + e1[1] * f[2] - e1[2] * f[1], f[2] * e2[0] - f[0] * e2[2] + e1[2] * f[0] - e1[0] * f[2], f[0] * e2[1] - f[1] * e2[0] + e1[0] * f[1] - e1[1] * f[0]).normalize(); const l1 = Math.hypot(...e1), l2 = Math.hypot(...e2); const U = uv || [[0, 0], [l1, 0], [l1, l2], [0, l2]];
    [a, b, c, d].forEach((q, i) => { P.p.push(...q); P.n.push(_n.x, _n.y, _n.z); P.u.push(...U[i]); P.x.push(...this.mix); }); P.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return this;
  }
  tri(a, b, c, uv, nrm) { const P = this._part(a[0], a[2]), o = P.p.length / 3; if (nrm) _n.set(...nrm); else _n.set(...a).sub(_v.set(...b)).cross(_p.set(...c).sub(_v)).normalize().negate(); [a, b, c].forEach((q, i) => { P.p.push(...q); P.n.push(_n.x, _n.y, _n.z); P.u.push(...(uv ? uv[i] : [q[0], -q[2]])); P.x.push(...this.mix); }); P.i.push(o, o + 1, o + 2); return this; }
  /** A bent sheet: f(s, t) gives [x, y, z, u, v] for s and t from 0 to 1. It faces you when s runs to the right and t upwards. */
  grid(nu, nv, f) {
    const a = f(0.5, 0.5), P = this._part(a[0], a[2]), o = P.p.length / 3, e = 0.01, A = v3(), B = v3(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const s = i / nu, t = j / nv, q = f(s, t), l = f(Math.max(0, s - e), t), r = f(Math.min(1, s + e), t), d = f(s, Math.max(0, t - e)), u = f(s, Math.min(1, t + e)); _n.crossVectors(A.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]), B.set(u[0] - d[0], u[1] - d[1], u[2] - d[2])); if (_n.lengthSq() < 1e-14) _n.set(0, 1, 0); _n.normalize(); P.p.push(q[0], q[1], q[2]); P.n.push(_n.x, _n.y, _n.z); P.u.push(q[3], q[4]); P.x.push(...this.mix); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = o + j * (nu + 1) + i, m = k + nu + 1; P.i.push(k, k + 1, m + 1, k, m + 1, m); } return this;
  }
  /** A finished geometry, moved into place. */
  add(g, M, o = {}) { const E = M.elements, P = this._part(E[12], E[14]), o0 = P.p.length / 3, a = g.attributes, { u = 0, v = 0, su = 1, sv = 1 } = o; _m3.getNormalMatrix(M); for (let i = 0; i < a.position.count; i++) { _v.fromBufferAttribute(a.position, i).applyMatrix4(M); _n.fromBufferAttribute(a.normal, i).applyMatrix3(_m3).normalize(); P.p.push(_v.x, _v.y, _v.z); P.n.push(_n.x, _n.y, _n.z); P.u.push(u + (a.uv ? a.uv.getX(i) * su : 0), v + (a.uv ? a.uv.getY(i) * sv : 0)); P.x.push(...this.mix); } if (g.index) for (let i = 0; i < g.index.count; i++) P.i.push(o0 + g.index.getX(i)); else for (let i = 0; i < a.position.count; i++) P.i.push(o0 + i); return this; }
  /** Turn it into meshes. */
  mesh(W, mat, { cast = true, receive = true } = {}) { const out = []; for (const P of this.parts.values()) { if (!P.i.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.p, 3)); const n = P.p.length / 3, N = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(P.n[i * 3 + k] * 127); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.u, 2)); if (mat.userData.mix || P.x.some((v, i) => v !== (i % 4 === 3 ? 1 : 0))) g.setAttribute('aMix', new THREE.BufferAttribute(Uint8Array.from(P.x, v => clampTo(v * 255, 255)), 4, true)); if (this.color) { const C = new Uint8Array(n * 4); P.t.forEach(([a, c], j) => { const b = P.t[j + 1]?.[0] ?? n, r = Math.round(c.r * 255), e = Math.round(c.g * 255), l = Math.round(c.b * 255); for (let i = a; i < b; i++) { C[i * 4] = r; C[i * 4 + 1] = e; C[i * 4 + 2] = l; C[i * 4 + 3] = 255; } }); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); } g.setIndex(P.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(P.i, 1) : new THREE.Uint16BufferAttribute(P.i, 1)); const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; W?.put(m); out.push(m); } return out; }
  get count() { let n = 0; for (const P of this.parts.values()) n += P.i.length / 3; return n; }
}

/** A filled sack: flat below, puffed on top, pinched at the ends. Long side along x, half a metre by a third, about 0.17 high. */
export function sackShape(seed = 1, seg = 10, rows = 6) {
  const R = seeded(seed * 991 + 7), g = new THREE.SphereGeometry(1, seg, rows), P = g.attributes.position, U = g.attributes.uv, a = R() * 6, b = R() * 6; for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const sq = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k); x = sq(x, 0.55); z = sq(z, 0.62); y = sq(y, 0.75); const ear = Math.max(0, Math.abs(x) - 0.72) / 0.28; const pinch = 1 - 0.34 * ear * ear; z *= pinch; y *= 1 - 0.42 * ear * ear; const sag = 0.1 * Math.sin(x * 3.1 + a) + 0.08 * Math.sin(z * 4.2 + b); y = y < 0 ? y * 0.86 : y * (1 + sag); P.setXYZ(i, x * 0.255 * (1 + 0.05 * Math.sin(z * 5 + b)), y * 0.088, z * 0.155 * (1 + 0.06 * Math.sin(x * 4 + a))); U.setXY(i, P.getX(i) + R() * 0.002, P.getZ(i) + P.getY(i)); }
  g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j <= rows; j++) { const p = j * (seg + 1), q = p + seg; const x = N.getX(p) + N.getX(q), y = N.getY(p) + N.getY(q), z = N.getZ(p) + N.getZ(q), l = Math.hypot(x, y, z) || 1; N.setXYZ(p, x / l, y / l, z / l); N.setXYZ(q, x / l, y / l, z / l); } return g;
}
/** Many copies of one shape, sorted into squares. list: [Matrix4, tint?]. */
export function copies(W, g, mat, list, { cast = true, receive = true, cell = 24 } = {}) {
  const by = new Map(), out = []; for (const a of list) { const e = a[0].elements, k = Math.floor(e[12] / cell) + ',' + Math.floor(e[14] / cell); if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
  for (const L of by.values()) { const I = new THREE.InstancedMesh(g, mat, L.length); L.forEach(([m, c], i) => { I.setMatrixAt(i, m); if (c) I.setColorAt(i, c); }); I.castShadow = cast; I.receiveShadow = receive; I.userData.copies = true; W.put(I); out.push(I); } return out;
}
