// Only what you can see is drawn. Everything that never moves is gathered into a few big meshes that are cut into blocks. For every picture, and for exactly
// the camera that takes it, a block is left out when it lies outside the view or wholly behind walls. Nothing is remembered from the picture before,
// so nothing can be missing when you turn round.
import { THREE, game, lite } from './core.js';

export const MAIN = 0, SIDE = 1, TILE = 2, SUN = 3, ALL = 4, GUN = 5;
const CELL = 10, TALL = 5, WIDE = 44, MOST = 900;           // size of a block in metres, of the blocks for big things, and the most triangles in one go

// ---------------------------------------------------------------- what the blocks hold
/** Fixed things of one material: one mesh, of which any number of stretches can be drawn at once. */
class Cut extends THREE.Mesh {
  constructor(g, m, n) { super(g, m); this.isCut = true; this.matrixAutoUpdate = false; this.bytes = g.index.array.BYTES_PER_ELEMENT; this._multiDrawStarts = new Int32Array(n); this._multiDrawCounts = new Int32Array(n); this._multiDrawCount = 0; this.end = -1; this.boundingSphere = new THREE.Sphere(); this.whole = g.index.count; }
  begin() { this._multiDrawCount = 0; this.end = -1; }
  add(s, n) { let k = this._multiDrawCount; if (this.end === s) this._multiDrawCounts[k - 1] += n; else { this._multiDrawStarts[k] = s * this.bytes; this._multiDrawCounts[k] = n; this._multiDrawCount = k + 1; } this.end = s + n; }
  finish() {}
  all() { this.begin(); this.add(0, this.whole); }
  intersectsFrustum() { return see.pass !== SUN && this._multiDrawCount > 0; }
}
const darks = {};
/** The shadows of bodies and of heaps of copies get a material of their own: one for all would have to be set up anew at every change from one to the other. */
export function dark(o) { const m = o.material, k = o.isSkinnedMesh ? 'skin' : o.isInstancedMesh ? (o.instanceColor || o.K ? 'tint' : 'copy') : ''; if (!k || Array.isArray(m) || m.alphaTest > 0 || m.alphaToCoverage || m.alphaMap || m.displacementMap) return undefined; return darks[k] ||= new THREE.MeshDepthMaterial(); }
/** Many copies of one shape: those in the blocks you see are gathered at the front of the list. */
export class Herd extends THREE.InstancedMesh {
  constructor(g, m, n, tint) { super(g, m, 1); this.isHerd = true; this.matrixAutoUpdate = false; this.M = new Float32Array(n * 16); this.K = tint ? new Float32Array(n * 3) : null; this.total = n; this.boundingSphere = new THREE.Sphere(); this.S = []; this.N = []; this.slots = []; this.k = 1; this.count = 0; this.turn = 0; this.customDepthMaterial = dark(this); }
  put(i, m) { m.toArray(this.M, i * 16); this.turn++; }
  slot(i) { return this.slots[i] ||= { m: new THREE.InstancedBufferAttribute(new Float32Array(this.total * 16), 16).setUsage(THREE.DynamicDrawUsage), c: this.K && new THREE.InstancedBufferAttribute(new Float32Array(this.total * 3), 3).setUsage(THREE.DynamicDrawUsage), key: '', n: 0 }; }
  begin() { this.S.length = this.N.length = 0; }
  add(s, n) { n = this.k < 1 ? Math.ceil(n * this.k) : n; const L = this.S.length; if (L && this.S[L - 1] + this.N[L - 1] === s) this.N[L - 1] += n; else { this.S.push(s); this.N.push(n); } }
  finish(pass) {
    const q = this.slot(pass === MAIN ? 0 : pass === TILE ? 1 : 2), key = this.turn + '|' + this.S.join() + '|' + this.N.join(); this.instanceMatrix = q.m; if (this.K) this.instanceColor = q.c;
    if (key !== q.key) { let n = 0; for (let i = 0; i < this.S.length; i++) { const s = this.S[i], c = this.N[i]; q.m.array.set(this.M.subarray(s * 16, (s + c) * 16), n * 16); if (this.K) q.c.array.set(this.K.subarray(s * 3, (s + c) * 3), n * 3); n += c; } q.key = key; q.n = n; for (const [a, w] of [[q.m, 16], [q.c, 3]]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } }
    this.count = q.n;
  }
  all() { this.begin(); const k = this.k; this.k = 1; this.add(0, this.total); this.k = k; this.finish(see.pass === TILE ? TILE : SIDE); }
  intersectsFrustum() { return see.pass !== SUN && this.count > 0; }
  dispose() { const L = [...(this._listeners?.dispose || [])]; for (const q of this.slots) if (q) { this.instanceMatrix = q.m; this.instanceColor = q.c || null; for (const f of L) f.call(this, { type: 'dispose', target: this }); } this.slots.length = 0; return this; }
}

// ---------------------------------------------------------------- the picture of what stands in the way
// A small picture of how far away the nearest wall is. A wall only fills the squares it covers wholly, at the distance of its farthest corner there, and a thing
// is only left out when its nearest corner is behind the wall in every square it touches: when in doubt, it is drawn.
const FULL = lite ? 8192 : 14400, buf = new Float32Array(FULL * 2), blk = new Float32Array(1024); let BW = 160, BH = 90, KW = 20, KH = 12, walls = false;
const PL = new Float64Array(20), PA = new Float64Array(20), E = new Float64Array(3), R0 = new Float64Array(4), R1 = new Float64Array(4), R3 = new Float64Array(4), AX = new Float64Array(9), PR = new Float64Array(4);
const _m = new THREE.Matrix4(), _p = new Float64Array(24), _q = new Float64Array(24);

/** Does the box (middle and half sizes, from i on) touch the view? */
const inView = (B, i) => { const x = B[i], y = B[i + 1], z = B[i + 2], a = B[i + 3], b = B[i + 4], c = B[i + 5]; for (let p = 0; p < 20; p += 4) if (PL[p] * x + PL[p + 1] * y + PL[p + 2] * z + PL[p + 3] + PA[p] * a + PA[p + 1] * b + PA[p + 2] * c < 0) return false; return true; };
/** Is the box wholly behind walls? */
const behind = (B, i) => {
  const x = B[i], y = B[i + 1], z = B[i + 2], a = B[i + 3], b = B[i + 4], c = B[i + 5], w = R3[0] * x + R3[1] * y + R3[2] * z + R3[3], wa = R3[0] * a, wb = R3[1] * b, wc = R3[2] * c, near = w - Math.abs(wa) - Math.abs(wb) - Math.abs(wc); if (near < 0.3) return false;
  const X = R0[0] * x + R0[1] * y + R0[2] * z + R0[3], xa = R0[0] * a, xb = R0[1] * b, xc = R0[2] * c, Y = R1[0] * x + R1[1] * y + R1[2] * z + R1[3], ya = R1[0] * a, yb = R1[1] * b, yc = R1[2] * c; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let k = 0; k < 8; k++) { const s = k & 1 ? 1 : -1, t = k & 2 ? 1 : -1, u = k & 4 ? 1 : -1, iw = 1 / (w + s * wa + t * wb + u * wc), sx = (X + s * xa + t * xb + u * xc) * iw, sy = (Y + s * ya + t * yb + u * yc) * iw; if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy; }
  const i0 = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * BW)), i1 = Math.min(BW - 1, Math.floor((x1 * 0.5 + 0.5) * BW)), j0 = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * BH)), j1 = Math.min(BH - 1, Math.floor((y1 * 0.5 + 0.5) * BH)); if (i0 > i1 || j0 > j1) return true; const d = 1 / (near - 0.02);
  if ((i1 - i0) * (j1 - j0) > 80) { let ok = true; for (let j = j0 >> 3; j <= j1 >> 3 && ok; j++) for (let k = i0 >> 3; k <= i1 >> 3; k++) if (blk[j * KW + k] < d) { ok = false; break; } if (ok) return true; }
  for (let j = j0; j <= j1; j++) { const o = j * BW; for (let k = o + i0, e = o + i1; k <= e; k++) if (buf[k] < d) return false; } return true;
};

/** One wall into the small picture: middle c, half sides u and v, normal n (all from the eye), made m metres smaller all round. */
const wall = (cx, cy, cz, U, V, o, nx, ny, nz, m) => {
  let ux = U[o], uy = U[o + 1], uz = U[o + 2], vx = V[o], vy = V[o + 1], vz = V[o + 2]; if (m > 0) { const a = 1 - m / Math.hypot(ux, uy, uz), b = 1 - m / Math.hypot(vx, vy, vz); if (a <= 0 || b <= 0) return; ux *= a; uy *= a; uz *= a; vx *= b; vy *= b; vz *= b; }
  let n = 0; for (let k = 0; k < 4; k++) { const s = k === 1 || k === 2 ? 1 : -1, t = k > 1 ? 1 : -1, x = cx + s * ux + t * vx, y = cy + s * uy + t * vy, z = cz + s * uz + t * vz; _p[n++] = R0[0] * x + R0[1] * y + R0[2] * z; _p[n++] = R1[0] * x + R1[1] * y + R1[2] * z; _p[n++] = R3[0] * x + R3[1] * y + R3[2] * z; }
  // what lies nearer than the lens is cut off
  let q = 0; const NEAR = 0.06; for (let k = 0; k < 12; k += 3) { const j = (k + 3) % 12, a = _p[k + 2] - NEAR, b = _p[j + 2] - NEAR; if (a >= 0) { _q[q++] = _p[k]; _q[q++] = _p[k + 1]; _q[q++] = _p[k + 2]; } if (a >= 0 !== b >= 0) { const f = a / (a - b); _q[q++] = _p[k] + (_p[j] - _p[k]) * f; _q[q++] = _p[k + 1] + (_p[j + 1] - _p[k + 1]) * f; _q[q++] = NEAR; } } if (q < 9) return;
  let lo = 1e9, hi = -1e9, area = 0; for (let k = 0; k < q; k += 3) { const w = 1 / _q[k + 2]; _q[k] = (_q[k] * w * 0.5 + 0.5) * BW; _q[k + 1] = (_q[k + 1] * w * 0.5 + 0.5) * BH; if (_q[k + 1] < lo) lo = _q[k + 1]; if (_q[k + 1] > hi) hi = _q[k + 1]; }
  for (let k = 0; k < q; k += 3) { const j = (k + 3) % q; area += _q[k] * _q[j + 1] - _q[j] * _q[k + 1]; } const sg = area > 0 ? 1 : -1; if (Math.abs(area) < 2) return;
  // one over the distance runs evenly over the picture
  const K = 1 / (nx * cx + ny * cy + nz * cz), Nx = nx * K, Ny = ny * K, Nz = nz * K, al = (Nx * AX[0] + Ny * AX[1] + Nz * AX[2]) / PR[0], be = (Nx * AX[3] + Ny * AX[4] + Nz * AX[5]) / PR[1], ga = al * PR[2] + be * PR[3] - (Nx * AX[6] + Ny * AX[7] + Nz * AX[8]), dz = al * 2 / BW, dy = be * 2 / BH, z0 = ga - al - be + (dz + dy) * 0.5 - (Math.abs(dz) + Math.abs(dy)) * 0.5;
  for (let j = Math.max(0, Math.floor(lo)), J = Math.min(BH - 1, Math.floor(hi)); j <= J; j++) {
    const y = j + 0.5; let a = 0, b = BW - 1; for (let k = 0; k < q; k += 3) { const e = (k + 3) % q, A = (_q[k + 1] - _q[e + 1]) * sg, B = (_q[e] - _q[k]) * sg, C = -(A * _q[k] + B * _q[k + 1]), r = (Math.abs(A) + Math.abs(B)) * 0.5 + 1e-7 - C - B * y; if (A > 1e-9) { const x = Math.ceil(r / A - 0.5); if (x > a) a = x; } else if (A < -1e-9) { const x = Math.floor(r / A - 0.5); if (x < b) b = x; } else if (r > 0) { b = -1; break; } }
    const row = j * BW; let z = z0 + dy * j + dz * a; for (let x = a; x <= b; x++, z += dz) if (z > buf[row + x]) buf[row + x] = z;
  }
};

// ---------------------------------------------------------------- everything together
const cam3 = new Float64Array(3), sorted = [];
const own = new Float32Array(6), aim = THREE.Mesh.prototype.intersectsFrustum, any = (n, B, i) => { for (let k = 0; k < n; k++) if (see.test.box(B, k * 6)) return true; return false; };
/** Boxes of a thing from its shape and where it stands, a little too large. */
const boxOf = (o, B, i = 0) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, e = o.matrixWorld.elements, x = (b.min.x + b.max.x) / 2, y = (b.min.y + b.max.y) / 2, z = (b.min.z + b.max.z) / 2, p = b.max.x - x, q = b.max.y - y, r = b.max.z - z; for (let a = 0; a < 3; a++) { B[i + a] = e[a] * x + e[4 + a] * y + e[8 + a] * z + e[12 + a]; B[i + 3 + a] = Math.abs(e[a]) * p + Math.abs(e[4 + a]) * q + Math.abs(e[8 + a]) * r + 0.03; } };
/** A thing of its own in the world, still or moving: left out when it is out of view or behind walls. */
function alone(f) { const p = see.pass; if (p === MAIN || p === SIDE) { boxOf(this, own); return see.test.box(own); } return p === ALL || p === GUN || aim.call(this, f); }
/** Copies that are looked after somewhere else: with none of them there is nothing to draw. */
function some() { return this.count > 0; }
/** Things that stand still but are not in the blocks, like cars: drawn if one of n boxes can be seen, and their shadow is kept with the others. */
export function still(o, n, B) { o.userData.still = true; o.frustumCulled = true; o.intersectsFrustum = () => { const p = see.pass; return p !== SUN && (p === ALL || p === GUN || any(n, B)); }; }

class See {
  constructor() { this.shots = 0; this.dim = false; this.movers = []; this.test = null; this.pass = MAIN; this.off = false; this.owners = []; this.crowds = []; this.L = null; this.D = null; this.stat = {}; this.shrink = 0; this.tick = 1; }

  /** What was not taken into the blocks can still be left out when nobody sees it. Again whenever things were added. */
  tidy(root) { root.traverse(o => { if (!o.isMesh || o.isCut || o.isHerd || o.userData.still || o.isSkinnedMesh || Object.hasOwn(o, 'intersectsFrustum')) return; if (o.isInstancedMesh) { o.customDepthMaterial ??= dark(o); if (!o.frustumCulled) { o.frustumCulled = true; o.intersectsFrustum = some; } } else if (o.frustumCulled && !o.userData.bends) o.intersectsFrustum = alone; }); }
  /** Take what lies fixed in the world and put it into blocks. Call it once the map is built. */
  build(W) {
    this.lost(); if (this.off) return; const plain = new Map(), many = new Map(), kill = []; let id = 0; const key = new WeakMap(), of = o => { let k = key.get(o); if (!k) key.set(o, k = ++id); return k; };
    const take = (o, place) => {
      const m = o.material; if (!o.isMesh || o.isSkinnedMesh || Array.isArray(m) || !o.visible || !o.frustumCulled || o.renderOrder || o.children.length || o.userData.moves || o.userData.live || m.transparent) return;
      if (o.isInstancedMesh) { if (!o.userData.copies || o.userData.keep) return; const k = [of(o.geometry), of(m), +o.castShadow, +o.receiveShadow, +!!o.instanceColor, +!!o.userData.full].join(); if (!many.has(k)) many.set(k, []); many.get(k).push([o, place]); kill.push(o); return; }
      if (!o.geometry.index || o.matrixAutoUpdate || o.geometry.isInstancedBufferGeometry || Object.keys(o.geometry.morphAttributes).length) return; const A = o.geometry.attributes, k = [of(m), +o.castShadow, +o.receiveShadow, o.layers.mask, ...Object.keys(A).sort().map(n => n + A[n].itemSize + A[n].array.constructor.name + +A[n].normalized)].join(); if (!plain.has(k)) plain.set(k, []); plain.get(k).push([o, place]); kill.push(o);
    };
    const T = performance.now(), P = W.places || []; for (const o of [...W.group.children]) take(o, -1); P.forEach((p, i) => { for (const o of [...p.g.children]) take(o, i); p.i = i; p.on = true; }); this.on = new Uint8Array(P.length).fill(1);
    const cells = new Map(), C = [], cell = (place, lvl, x, y, z) => { const k = place * 64 + lvl + ',' + x + ',' + y + ',' + z; let c = cells.get(k); if (c === undefined) { cells.set(k, c = C.length); C.push(place); } return c; }, K = [];   // K: [cell, owner, start, how many, box…]
    this._walls([...plain.values()].flat());
    for (const L of plain.values()) this._cut(W, L, cell, K); for (const L of many.values()) this._herd(W, L, cell, K);
    for (const o of kill) o.removeFromParent(); for (const p of P) if (!p.g.children.length) p.g.removeFromParent();
    // blocks in order, each with its own list
    const n = C.length, m = K.length, first = new Int32Array(n + 1); for (const k of K) first[k[0] + 1]++; for (let i = 0; i < n; i++) first[i + 1] += first[i]; const at = first.slice(), own = new Int16Array(m), s = new Int32Array(m), c = new Int32Array(m), box = new Float32Array(m * 6), cb = new Float32Array(n * 6), lo = new Float64Array(n * 3).fill(1e9), hi = new Float64Array(n * 3).fill(-1e9);
    for (const k of K) { const i = at[k[0]]++; own[i] = k[1]; s[i] = k[2]; c[i] = k[3]; for (let a = 0; a < 3; a++) { const l = k[4 + a], h = k[7 + a], e = k[0] * 3 + a; box[i * 6 + a] = (l + h) / 2; box[i * 6 + 3 + a] = (h - l) / 2 + 0.004; if (l < lo[e]) lo[e] = l; if (h > hi[e]) hi[e] = h; } }
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const l = lo[i * 3 + a], h = hi[i * 3 + a]; cb[i * 6 + a] = (l + h) / 2; cb[i * 6 + 3 + a] = (h - l) / 2 + 0.005; }
    this.L = { n, m, first, own, s, c, box, cb, place: Int16Array.from(C), cast: Uint8Array.from(this.owners, o => +o.castShadow), hit: new Int32Array(n), far: new Float32Array(n) };
    this.crowds = W.crowds || []; this.stat.build = Math.round(performance.now() - T); this.stat.blocks = n; this.stat.parts = m; this.stat.walls = this.D?.n || 0; this.thin(game.quality?.name);
  }
  /** Fixed meshes of one kind become one, with their triangles sorted into blocks. */
  _cut(W, L, cell, K) {
    let nv = 0, ni = 0; const base = new Map(); for (const [o] of L) { const q = o.geometry.attributes.position; if (!base.has(q)) { base.set(q, -1); nv += q.count; } ni += o.geometry.index.count; } const A0 = L[0][0].geometry.attributes, G = {}, I = new Uint32Array(ni), who = new Int32Array(ni / 3), lo = new Float32Array(ni), hi = new Float32Array(ni); for (const k in A0) G[k] = new A0[k].array.constructor(nv * A0[k].itemSize); let next = 0, i = 0;
    for (const [o, place] of L) {
      const g = o.geometry, A = g.attributes, X = g.index.array, p = A.position.array, n = g.index.count, had = base.get(A.position) >= 0, v = had ? base.get(A.position) : next; if (!had) { base.set(A.position, v); next += A.position.count; } if (!had) for (const k in A0) G[k].set(A[k].array.length === A[k].count * A[k].itemSize ? A[k].array : A[k].array.subarray(0, A[k].count * A[k].itemSize), v * A0[k].itemSize);
      for (let t = 0; t < n; t += 3) { const j = i + t; let big = 0; for (let a = 0; a < 3; a++) { const x = p[X[t] * 3 + a], y = p[X[t + 1] * 3 + a], z = p[X[t + 2] * 3 + a], l = Math.min(x, y, z), h = Math.max(x, y, z); lo[j + a] = l; hi[j + a] = h; if (h - l > big) big = h - l; } for (let a = 0; a < 3; a++) I[j + a] = X[t + a] + v; const e = big < CELL * 1.3 ? 0 : 1, s = e ? WIDE : CELL, h = e ? 1e4 : TALL; who[j / 3] = place >= 0 ? cell(place, 0, 0, Math.floor((lo[j + 1] + hi[j + 1]) / 2 / 3.2), 0) : cell(-1, e, Math.floor((lo[j] + hi[j]) / 2 / s), Math.floor((lo[j + 1] + hi[j + 1] + 0.6) / 2 / h), Math.floor((lo[j + 2] + hi[j + 2]) / 2 / s)); }
      i += n; if (o.userData.keep !== true) g.dispose();
    }
    // sort the triangles by block, and big heaps once more into halves
    const nt = ni / 3, order = new Uint32Array(nt), by = new Map(); for (let t = 0; t < nt; t++) by.set(who[t], (by.get(who[t]) || 0) + 1); const start = new Map(); let s = 0; for (const [k, n] of [...by].sort((a, b) => a[0] - b[0])) { start.set(k, s); s += n; } const put = new Map(start); for (let t = 0; t < nt; t++) { const k = who[t], q = put.get(k); order[q] = t; put.set(k, q + 1); }
    const sway = L[0][0].material.name === 'leaf', no = this.owners.length, mid = (t, a) => lo[t * 3 + a] + hi[t * 3 + a], parts = [], split = (k, a, b) => {
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let q = a; q < b; q++) { const t = order[q] * 3; if (lo[t] < x0) x0 = lo[t]; if (lo[t + 1] < y0) y0 = lo[t + 1]; if (lo[t + 2] < z0) z0 = lo[t + 2]; if (hi[t] > x1) x1 = hi[t]; if (hi[t + 1] > y1) y1 = hi[t + 1]; if (hi[t + 2] > z1) z1 = hi[t + 2]; } const D = [x1 - x0, y1 - y0, z1 - z0], ax = D[0] >= D[1] && D[0] >= D[2] ? 0 : D[1] >= D[2] ? 1 : 2;
      if (b - a > MOST && D[ax] > 2.5) { const h = ([x0, y0, z0][ax] * 2 + D[ax]); let i = a, j = b - 1; while (i <= j) { if (mid(order[i], ax) < h) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } } if (i > a && i < b) { split(k, a, i); split(k, i, b); return; } } const w = sway ? 0.03 + y1 * y1 * 0.002 : 0; parts.push([k, no, a * 3, (b - a) * 3, x0 - w, y0 - w, z0 - w, x1 + w, y1 + w, z1 + w]);
    };
    for (const [k, a] of start) split(k, a, a + by.get(k)); const X = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); for (let q = 0; q < nt; q++) { const t = order[q] * 3, o = q * 3; X[o] = I[t]; X[o + 1] = I[t + 1]; X[o + 2] = I[t + 2]; }
    const g = new THREE.BufferGeometry(); for (const k in A0) g.setAttribute(k, new THREE.BufferAttribute(G[k], A0[k].itemSize, A0[k].normalized)); g.setIndex(new THREE.BufferAttribute(X, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e4, -1e4, -1e4), new THREE.Vector3(1e4, 1e4, 1e4));
    const o = L[0][0], q = new Cut(g, o.material, parts.length + 1); q.castShadow = o.castShadow; q.receiveShadow = o.receiveShadow; q.layers.mask = o.layers.mask; q.name = o.name || o.material.name; this.owners.push(q); W.put(q); K.push(...parts);
  }
  /** Copies of one shape: the same, one copy at a time. */
  _herd(W, L, cell, K) {
    let n = 0; for (const [o] of L) n += o.count; const o0 = L[0][0], g = o0.geometry, H = new Herd(g, o0.material, n, !!o0.instanceColor), no = this.owners.length; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5), rows = [];
    for (const [o] of L) { const M = o.instanceMatrix.array, T = o.instanceColor?.array; for (let i = 0; i < o.count; i++) { const e = M.subarray(i * 16, i * 16 + 16), x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12], y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13], z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14], hx = Math.abs(e[0]) * h.x + Math.abs(e[4]) * h.y + Math.abs(e[8]) * h.z, hy = Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z, hz = Math.abs(e[2]) * h.x + Math.abs(e[6]) * h.y + Math.abs(e[10]) * h.z; rows.push([cell(-1, 0, Math.floor(x / CELL), Math.floor((y + 0.3) / TALL), Math.floor(z / CELL)), e, T && T.subarray(i * 3, i * 3 + 3), x, y, z, hx, hy, hz]); } }
    // the order inside a block stays as it was, so that thinning out still takes the same ones
    rows.forEach((r, i) => r.push(i)); rows.sort((p, q) => p[0] - q[0] || p[9] - q[9]); for (let i = 0; i < n;) { let j = i, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (; j < n && rows[j][0] === rows[i][0]; j++) { const r = rows[j]; H.M.set(r[1], j * 16); if (H.K) H.K.set(r[2], j * 3); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], r[3 + a] - r[6 + a]); hi[a] = Math.max(hi[a], r[3 + a] + r[6 + a]); } } K.push([rows[i][0], no, i, j - i, ...lo, ...hi]); i = j; }
    H.castShadow = o0.castShadow; H.receiveShadow = o0.receiveShadow; H.userData.thin = !!o0.userData.full; H.name = o0.name || o0.material.name; if (H.K) { H.slot(0); H.instanceColor = H.slots[0].c; } this.owners.push(H); W.put(H); for (const [o] of L) o.dispose();
  }

  /** Flat pieces of wall, floor and ceiling that nothing shows through: side by side they are joined into rectangles as large as they can be. */
  _walls(L) {
    const planes = new Map(), low = game.world?.under ? -1e9 : 0.6; for (const [o, place] of L) {
      const m = o.material; if (place >= 0 || m.alphaTest > 0 || m.side === THREE.BackSide || /drape|cloth|flag|leaf|leaves/.test(m.name) || m.userData.sways) continue; const p = o.geometry.attributes.position.array, X = o.geometry.index.array, n = o.geometry.index.count;
      for (let t = 0; t + 5 < n; t += 3) {
        // two triangles in a row that make up one square piece
        const a = X[t] * 3, b = X[t + 1] * 3, c = X[t + 2] * 3; if (X[t + 3] !== X[t] || X[t + 4] !== X[t + 2]) continue; const d = X[t + 5] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2]; t += 3; const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz); if (lu * lv < 0.06 || lu < 0.05 || lv < 0.05) continue;
        if (Math.abs(ux * vx + uy * vy + uz * vz) > 0.002 * lu * lv || Math.hypot(p[a] + ux + vx - p[c], p[a + 1] + uy + vy - p[c + 1], p[a + 2] + uz + vz - p[c + 2]) > 0.003) continue; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const D = nx * p[a] + ny * p[a + 1] + nz * p[a + 2]; if (ny > 0.9 && p[a + 1] < low) continue;
        // sides that run level and upright, whichever way round the piece was made
        let hx, hy, hz; if (Math.abs(ny) > 0.95) { const q = Math.abs(ux) > Math.abs(uz) ? [ux / lu, uy / lu, uz / lu] : [vx / lv, vy / lv, vz / lv]; if (Math.abs(q[0]) < Math.abs(q[2])) continue; const s = q[0] < 0 ? -1 : 1; hx = q[0] * s; hy = q[1] * s; hz = q[2] * s; } else { const k = Math.hypot(nz, nx); hx = nz / k; hy = 0; hz = -nx / k; } const wx = ny * hz - nz * hy, wy = nz * hx - nx * hz, wz = nx * hy - ny * hx, along = Math.abs((ux * hx + uy * hy + uz * hz) / lu); if (along > 0.003 && along < 0.99999) continue;
        const k = [Math.round(nx * 500), Math.round(ny * 500), Math.round(nz * 500), Math.round(D * 200), Math.round(hx * 200)].join(); let q = planes.get(k); if (!q) planes.set(k, q = { n: [nx, ny, nz], D, h: [hx, hy, hz], w: [wx, wy, wz], r: [] }); if (Math.abs(q.D - D) > 0.004) continue;
        let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const e of [a, c]) { const u = p[e] * hx + p[e + 1] * hy + p[e + 2] * hz, v = p[e] * wx + p[e + 1] * wy + p[e + 2] * wz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } q.r.push([u0, u1, v0, v1]);
      }
    }
    const out = []; for (const q of planes.values()) for (const r of join(q.r)) { const [u0, u1, v0, v1] = r, a = (u0 + u1) / 2, b = (v0 + v1) / 2, x = q.n.map((n, i) => n * q.D + q.h[i] * a + q.w[i] * b); out.push([x, q.h.map(e => e * (u1 - u0) / 2), q.w.map(e => e * (v1 - v0) / 2), q.n, (u1 - u0) * (v1 - v0)]); }
    const n = out.length, D = this.D = { n, c: new Float32Array(n * 3), u: new Float32Array(n * 3), v: new Float32Array(n * 3), k: new Float32Array(n * 3), a: new Float32Array(n), r: new Float32Array(n), s: new Float32Array(n) }; out.forEach(([c, u, v, k, a], i) => { D.c.set(c, i * 3); D.u.set(u, i * 3); D.v.set(v, i * 3); D.k.set(k, i * 3); D.a[i] = a; D.r[i] = Math.hypot(...u) + Math.hypot(...v); });
  }

  lost() { this.owners.length = 0; this.crowds = []; this.L = this.D = null; walls = false; }
  thin(q) { const k = { low: 0.35, medium: 0.7 }[q] ?? 1; for (const o of this.owners) if (o.userData.thin) o.k = k; }
  place(p, on) { if (p.i === undefined) return; this.on[p.i] = +on; p.on = on; }

  /** Before a picture is taken: which blocks does this camera see? */
  look(cam) {
    if (this.pass === ALL || this.pass === TILE || (cam.isArrayCamera && !cam.cameras.length)) return; const t0 = performance.now(), eyes = cam.isArrayCamera; if (!eyes && !cam.layers.isEnabled(0)) { this.pass = GUN; return; } this.pass = eyes || cam === game.camera ? MAIN : SIDE; if (this.pass === MAIN) this.shots++; this.dim = cam.parent?.type === 'CubeCamera'; this._aim(cam); walls = false; if (cam.isOrthographicCamera !== true && !this.blind) this._shade(eyes); this.test = see_; const L = this.L; if (!L) return; const { cb, box, first, own, s, c, place, hit, far } = L, O = this.owners; let n = 0;
    for (const o of O) o.begin(); for (let i = 0; i < L.n; i++) { const b = i * 6, p = place[i]; if ((p >= 0 && !this.on[p]) || !inView(cb, b)) continue; const x = Math.max(0, Math.abs(cb[b] - E[0]) - cb[b + 3]), y = Math.max(0, Math.abs(cb[b + 1] - E[1]) - cb[b + 4]), z = Math.max(0, Math.abs(cb[b + 2] - E[2]) - cb[b + 5]); far[i] = x * x + y * y + z * z; hit[n++] = i; }
    // the nearest first, so that what is behind them costs the graphics card less
    sorted.length = 0; for (let k = 0; k < n; k++) if (!walls || !behind(cb, hit[k] * 6)) sorted.push(hit[k]); sorted.sort((a, b) => far[a] - far[b]); let used = 0; for (const i of sorted) { const one = first[i + 1] - first[i] === 1; for (let k = first[i]; k < first[i + 1]; k++) if (one || (inView(box, k * 6) && !(walls && behind(box, k * 6)))) { const o = O[own[k]]; if (o.fresh !== this.tick) { o.fresh = this.tick; const b = k * 6; o.boundingSphere.center.set(Math.max(box[b] - box[b + 3], Math.min(E[0], box[b] + box[b + 3])), Math.max(box[b + 1] - box[b + 4], Math.min(E[1], box[b + 1] + box[b + 4])), Math.max(box[b + 2] - box[b + 5], Math.min(E[2], box[b + 2] + box[b + 5]))); } o.add(s[k], c[k]); used++; } }
    this.tick = (this.tick | 0) + 1; for (const o of O) o.finish(this.pass); for (const q of this.crowds) q.show(see_, this.pass); for (const q of this.movers) q.show(see_, this.pass); const S = this.stat; S.ms = (S.ms || 0) * 0.9 + (performance.now() - t0) * 0.1; if (this.pass === MAIN) { S.inView = n; S.seen = sorted.length; S.used = used; }
  }
  /** The view as planes, and the numbers that turn a place in the world into a place in the picture. */
  _aim(cam) {
    const m = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, w = cam.matrixWorld.elements; for (let k = 0; k < 4; k++) { R0[k] = m[k * 4]; R1[k] = m[k * 4 + 1]; R3[k] = m[k * 4 + 3]; const z = m[k * 4 + 2]; PL[k] = R3[k] + R0[k]; PL[4 + k] = R3[k] - R0[k]; PL[8 + k] = R3[k] + R1[k]; PL[12 + k] = R3[k] - R1[k]; PL[16 + k] = R3[k] + z; } for (let k = 0; k < 20; k++) PA[k] = Math.abs(PL[k]); E[0] = w[12]; E[1] = w[13]; E[2] = w[14];
    if (cam.isArrayCamera) {                                 // two eyes: from the middle between them, with a view that holds both
      const A = cam.cameras, a = A[0].matrixWorld.elements, b = A[A.length - 1].matrixWorld.elements; for (let k = 0; k < 3; k++) { E[k] = (a[12 + k] + b[12 + k]) / 2; cam3[k] = b[12 + k] - a[12 + k]; } this.shrink = Math.hypot(...cam3) / 2 + 0.004; let l = 0, r = 0, u = 0, d = 0; for (const q of A) { const e = q.projectionMatrix.elements; l = Math.max(l, (1 - e[8]) / e[0]); r = Math.max(r, (1 + e[8]) / e[0]); u = Math.max(u, (1 + e[9]) / e[5]); d = Math.max(d, (1 - e[9]) / e[5]); } const h = Math.max(l, r) * 1.03, v = Math.max(u, d) * 1.03;
      for (let k = 0; k < 3; k++) { AX[k] = w[k]; AX[3 + k] = w[4 + k]; AX[6 + k] = w[8 + k]; } PR[0] = 1 / h; PR[1] = 1 / v; PR[2] = PR[3] = 0; for (let k = 0; k < 3; k++) { R0[k] = AX[k] / h; R1[k] = AX[3 + k] / v; R3[k] = -AX[6 + k]; } for (const R of [R0, R1, R3]) R[3] = -(R[0] * E[0] + R[1] * E[1] + R[2] * E[2]);
    } else { this.shrink = 0; const e = cam.projectionMatrix.elements; PR[0] = e[0]; PR[1] = e[5]; PR[2] = e[8]; PR[3] = e[9]; for (let k = 0; k < 3; k++) { AX[k] = w[k]; AX[3 + k] = w[4 + k]; AX[6 + k] = w[8 + k]; } }
  }
  /** Draw the walls that hide the most into the small picture. */
  _shade(eyes) {
    const D = this.D; if (!D?.n) return; const asp = PR[1] / PR[0], S = D.s, L = this.pick ||= []; L.length = 0; BW = Math.max(16, Math.min(256, Math.round(Math.sqrt((this.pass === SIDE ? FULL / 2 : FULL) * asp)))); BH = Math.max(16, Math.floor((this.pass === SIDE ? FULL / 2 : FULL) / BW)); KW = (BW + 7) >> 3; KH = (BH + 7) >> 3;
    for (let i = 0; i < D.n; i++) { const o = i * 3, x = D.c[o] - E[0], y = D.c[o + 1] - E[1], z = D.c[o + 2] - E[2], K = -(D.k[o] * x + D.k[o + 1] * y + D.k[o + 2] * z); if (K < 0.03) continue; const r = D.r[i], d2 = x * x + y * y + z * z, near = Math.max(d2 - r * r * 0.5, K * K, 0.09), s = D.a[i] * K / (near * Math.sqrt(near)); if (s < 0.004) continue; let out = false; for (let p = 0; p < 16; p += 4) if (PL[p] * D.c[o] + PL[p + 1] * D.c[o + 1] + PL[p + 2] * D.c[o + 2] + PL[p + 3] < -r * Math.hypot(PL[p], PL[p + 1], PL[p + 2])) { out = true; break; } if (out) continue; S[i] = s; L.push(i); }
    const most = (this.pass === SIDE ? 32 : lite ? 48 : 96) >> (eyes && lite ? 1 : 0); if (L.length > most) { L.sort((a, b) => S[b] - S[a]); L.length = most; } if (!L.length) return; buf.fill(0, 0, BW * BH);
    for (const i of L) { const o = i * 3, x = D.c[o] - E[0], y = D.c[o + 1] - E[1], z = D.c[o + 2] - E[2]; let m = 0; if (eyes) { const c = -(D.k[o] * x + D.k[o + 1] * y + D.k[o + 2] * z) / Math.hypot(x, y, z); if (c < 0.34) continue; m = this.shrink * (1 + Math.sqrt(1 - c * c) / c); } wall(x, y, z, D.u, D.v, o, D.k[o], D.k[o + 1], D.k[o + 2], m); }
    blk.fill(1e9, 0, KW * KH); for (let j = 0, k = 0; j < BH; j++) for (let i = 0, b = (j >> 3) * KW; i < BW; i++, k++) { const q = b + (i >> 3); if (buf[k] < blk[q]) blk[q] = buf[k]; } walls = true; this.stat.cards = L.length;
  }
  /** What throws a shadow into this oblong, measured along right and up across the sunlight. Gives back what was being drawn before. */
  tile(r, u, x0, y0, x1, y1) {
    const was = this.pass, L = this.L, { cb, box, first, own, s, c, cast } = L, O = this.owners, hit = (B, i) => { const x = B[i], y = B[i + 1], z = B[i + 2], a = B[i + 3], b = B[i + 4], c = B[i + 5], X = x * r.x + y * r.y + z * r.z, w = Math.abs(r.x) * a + Math.abs(r.y) * b + Math.abs(r.z) * c; if (X + w < x0 || X - w > x1) return false; const Y = x * u.x + y * u.y + z * u.z, h = Math.abs(u.x) * a + Math.abs(u.y) * b + Math.abs(u.z) * c; return Y + h >= y0 && Y - h <= y1; };
    this.pass = TILE; for (const o of O) o.begin(); for (let i = 0; i < L.n; i++) if (hit(cb, i * 6)) for (let k = first[i]; k < first[i + 1]; k++) if (cast[own[k]] && hit(box, k * 6)) O[own[k]].add(s[k], c[k]); for (const o of O) o.finish(TILE); this.test = { box: (B, i = 0) => hit(B, i) }; for (const q of this.crowds) q.show(this.test, TILE); return was;
  }
  /** Whose shadow falls into the sun's window? */
  sunlit(test) { this.test = test; for (const q of this.movers) q.show(test, SUN); }
  /** For a while everything is drawn, seen or not. */
  everything(f) { const was = this.pass; this.pass = ALL; for (const o of this.owners) o.all(); for (const q of this.crowds) q.show(null, ALL); for (const q of this.movers) q.show(null, ALL); try { return f(); } finally { this.pass = was; } }
}
/** For things that move: is this box, or this ball, seen by the camera that is taking the picture now? */
const _b = new Float32Array(6);
export const see_ = { box: (B, i = 0) => inView(B, i) && !(walls && behind(B, i)), ball: (x, y, z, r, h = r) => { _b[0] = x; _b[1] = y; _b[2] = z; _b[3] = _b[5] = r; _b[4] = h; return inView(_b, 0) && !(walls && behind(_b, 0)); } };

/** Rectangles that lie next to each other in one plane, joined into the largest ones that are wholly covered. */
function join(R) {
  const out = [], line = k => { const L = R.flatMap(r => [r[k], r[k + 1]]).sort((a, b) => a - b), o = []; for (const v of L) if (!o.length || v - o[o.length - 1] > 0.004) o.push(v); return o; }, near = (L, v) => { let a = 0, b = L.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (L[m] <= v + 0.0041) a = m; else b = m - 1; } return a; };
  if (R.length > 1) { let u0 = 1e9, u1 = -1e9; for (const r of R) { u0 = Math.min(u0, r[0]); u1 = Math.max(u1, r[1]); } if (u1 - u0 > 60 && R.length > 40) { const by = new Map(); for (const r of R) { const k = Math.floor((r[0] + r[1]) / 2 / 48); if (!by.has(k)) by.set(k, []); by.get(k).push(r); } if (by.size > 1) { for (const L of by.values()) out.push(...join(L)); return out; } } }
  const U = line(0), V = line(2), nu = U.length - 1, nv = V.length - 1; if (nu < 1 || nv < 1) return out; if (nu * nv > 60000) { for (const r of R) if ((r[1] - r[0]) * (r[3] - r[2]) > 2) out.push(r); return out; }
  const w = nu + 1, d = new Int16Array(w * (nv + 1)); for (const r of R) { const a = near(U, r[0]), b = near(U, r[1]), c = near(V, r[2]), e = near(V, r[3]); d[c * w + a]++; d[c * w + b]--; d[e * w + a]--; d[e * w + b]++; } for (let j = 0; j <= nv; j++) for (let i = 1; i <= nu; i++) d[j * w + i] += d[j * w + i - 1]; for (let j = 1; j <= nv; j++) for (let i = 0; i <= nu; i++) d[j * w + i] += d[(j - 1) * w + i];
  // for every row: how far up is it covered, and how wide is each such stretch
  const h = new Int16Array(nu), C = []; for (let j = 0; j < nv; j++) { for (let i = 0; i < nu; i++) h[i] = d[j * w + i] > 0 ? h[i] + 1 : 0; const st = []; for (let i = 0; i <= nu; i++) { const q = i < nu ? h[i] : 0; let from = i; while (st.length && st[st.length - 1][1] >= q) { const [a, t] = st.pop(); from = a; if (t > q) { const s = (U[i] - U[a]) * (V[j + 1] - V[j + 1 - t]); if (s > 1.4) C.push([s, a, i, j + 1 - t, j + 1]); } } if (q) st.push([from, q]); } }
  if (C.length > 400) { C.sort((a, b) => b[0] - a[0]); C.length = 400; } else C.sort((a, b) => b[0] - a[0]); const done = new Uint8Array(nu * nv); for (const [s, a, b, c, e] of C) { let fresh = 0; for (let j = c; j < e; j++) for (let i = a; i < b; i++) if (!done[j * nu + i]) fresh += (U[i + 1] - U[i]) * (V[j + 1] - V[j]); if (fresh < Math.max(0.6, s * 0.12)) continue; for (let j = c; j < e; j++) done.fill(1, j * nu + a, j * nu + b); out.push([U[a], U[b], V[c], V[e]]); }
  return out;
}

export const see = new See();
