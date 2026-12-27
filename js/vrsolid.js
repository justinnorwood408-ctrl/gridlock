// What your fingers feel in VR: the shape of a held thing as a block of little cells, each knowing how far it is from the surface
// (below zero inside). Made from the model itself, a bit at a time, so that nothing stutters.
import { THREE, v3 } from './core.js';

const _a = v3(), _b = v3(), _c = v3(), _m = new THREE.Matrix4(), FAR = 1e6;

/** The triangles of a group, in the frame of `root`, as one long list of numbers (nine for each). */
export function soup(root, group = root, keep = null) {
  root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), out = [];
  group.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || (keep && !keep(o))) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; _m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i + 2 < n; i += 3) for (let k = 0; k < 3; k++) { _a.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(_m); out.push(_a.x, _a.y, _a.z); }
  });
  return new Float32Array(out);
}

/** The distance along one line of cells to the nearest marked one (squared), after Felzenszwalb and Huttenlocher. */
const V = new Int32Array(1024), Zz = new Float64Array(1025), G = new Float64Array(1024);
function line(f, at, step, n) {
  let k = 0; V[0] = 0; Zz[0] = -FAR; Zz[1] = FAR; for (let q = 0; q < n; q++) G[q] = f[at + q * step];
  for (let q = 1; q < n; q++) { let s; do { const r = V[k]; s = (G[q] + q * q - G[r] - r * r) / (2 * q - 2 * r); } while (s <= Zz[k] && --k > -1); k++; V[k] = q; Zz[k] = s; Zz[k + 1] = FAR; }
  k = 0; for (let q = 0; q < n; q++) { while (Zz[k + 1] < q) k++; const d = q - V[k]; f[at + q * step] = d * d + G[V[k]]; }
}

export class Solid {
  /** tris: from soup(). cell: how fine, in metres. box: only this part of it, if given. */
  constructor(tris, cell = 0.004, box = null) { this.ready = false; this.cell = cell; this.job = this._make(tris, cell, box); }
  /** Work on it for so many milliseconds; true when it is done. */
  work(ms = 1e9) { if (this.ready) return true; const t = performance.now(); while (performance.now() - t < ms) if (this.job.next().done) { this.job = null; return (this.ready = true); } return false; }
  *_make(T, h, box) {
    const lo = _b.set(1e9, 1e9, 1e9).clone(), hi = _c.set(-1e9, -1e9, -1e9).clone(); for (let i = 0; i < T.length; i += 3) { lo.min(_a.set(T[i], T[i + 1], T[i + 2])); hi.max(_a); } if (!T.length) { lo.set(0, 0, 0); hi.set(0, 0, 0); } if (box) { lo.max(box.min); hi.min(box.max); }
    const pad = 3 * h; this.min = lo.subScalar(pad); hi.addScalar(pad); const nx = this.nx = Math.max(4, Math.min(1000, Math.ceil((hi.x - lo.x) / h) + 1)), ny = this.ny = Math.max(4, Math.min(1000, Math.ceil((hi.y - lo.y) / h) + 1)), nz = this.nz = Math.max(4, Math.min(1000, Math.ceil((hi.z - lo.z) / h) + 1)), N = nx * ny * nz, S = new Uint8Array(N), sx = nx, sy = nx * ny;
    this.size = v3((nx - 1) * h, (ny - 1) * h, (nz - 1) * h);
    // mark every cell the skin of the thing passes through
    let work = 0; for (let i = 0; i < T.length; i += 9) {
      const ax = (T[i] - lo.x) / h, ay = (T[i + 1] - lo.y) / h, az = (T[i + 2] - lo.z) / h, bx = (T[i + 3] - lo.x) / h, by = (T[i + 4] - lo.y) / h, bz = (T[i + 5] - lo.z) / h, cx = (T[i + 6] - lo.x) / h, cy = (T[i + 7] - lo.y) / h, cz = (T[i + 8] - lo.z) / h;
      if (Math.max(ax, bx, cx) < 0 || Math.max(ay, by, cy) < 0 || Math.max(az, bz, cz) < 0 || Math.min(ax, bx, cx) > nx || Math.min(ay, by, cy) > ny || Math.min(az, bz, cz) > nz) continue;
      const e = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz)), n = Math.max(1, Math.min(400, Math.ceil(e / 0.55)));
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const p = u / n, q = v / n, r = 1 - p - q, x = Math.round(ax * r + bx * p + cx * q), y = Math.round(ay * r + by * p + cy * q), z = Math.round(az * r + bz * p + cz * q); if (x > 0 && y > 0 && z > 0 && x < nx - 1 && y < ny - 1 && z < nz - 1) S[x + y * sx + z * sy] = 1; }
      if ((work += n * n * 0.5 + 4) > 9000) { work = 0; yield; }
    }
    // the outside is what can be reached from the edge; the rest is inside (2: outside)
    const Q = new Int32Array(N); let a = 0, b = 0; Q[b++] = 0; S[0] = 2; while (a < b) { const c = Q[a++], x = c % sx, y = ((c / sx) | 0) % ny, z = (c / sy) | 0; if (x > 0 && !S[c - 1]) { S[c - 1] = 2; Q[b++] = c - 1; } if (x < nx - 1 && !S[c + 1]) { S[c + 1] = 2; Q[b++] = c + 1; } if (y > 0 && !S[c - sx]) { S[c - sx] = 2; Q[b++] = c - sx; } if (y < ny - 1 && !S[c + sx]) { S[c + sx] = 2; Q[b++] = c + sx; } if (z > 0 && !S[c - sy]) { S[c - sy] = 2; Q[b++] = c - sy; } if (z < nz - 1 && !S[c + sy]) { S[c + sy] = 2; Q[b++] = c + sy; } if ((a & 16383) === 0) yield; }
    // how far each cell is from the other side
    const o = new Float32Array(N), n = new Float32Array(N); for (let i = 0; i < N; i++) { const out = S[i] === 2; o[i] = out ? FAR : 0; n[i] = out ? 0 : FAR; } yield;
    for (const f of [o, n]) { for (let z = 0; z < nz; z++) { for (let y = 0; y < ny; y++) line(f, y * sx + z * sy, 1, nx); for (let x = 0; x < nx; x++) line(f, x + z * sy, sx, ny); if ((z & 7) === 7) yield; } for (let y = 0; y < ny; y++) { for (let x = 0; x < nx; x++) line(f, x + y * sx, sy, nz); if ((y & 7) === 7) yield; } }
    const d = this.d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = (S[i] === 2 ? Math.sqrt(o[i]) - 0.5 : 0.5 - Math.sqrt(n[i])) * h; this.sx = sx; this.sy = sy;
  }
  /** How far a point is from the surface; below zero inside. Outside the block: roughly. */
  at(x, y, z) {
    const h = this.cell, m = this.min; let a = (x - m.x) / h, b = (y - m.y) / h, c = (z - m.z) / h, far = 0; const X = this.nx - 1.001, Y = this.ny - 1.001, W = this.nz - 1.001;
    if (a < 0) { far += a * a; a = 0; } else if (a > X) { far += (a - X) * (a - X); a = X; } if (b < 0) { far += b * b; b = 0; } else if (b > Y) { far += (b - Y) * (b - Y); b = Y; } if (c < 0) { far += c * c; c = 0; } else if (c > W) { far += (c - W) * (c - W); c = W; }
    const i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, q = i + j * this.sx + k * this.sy, D = this.d, sx = this.sx, sy = this.sy, u1 = 1 - u;
    const lo = (D[q] * u1 + D[q + 1] * u) * (1 - v) + (D[q + sx] * u1 + D[q + sx + 1] * u) * v, hi = (D[q + sy] * u1 + D[q + sy + 1] * u) * (1 - v) + (D[q + sy + sx] * u1 + D[q + sy + sx + 1] * u) * v, d = lo * (1 - w) + hi * w; return far ? d + Math.sqrt(far) * h : d;
  }
  /** The way out from a point: the direction in which the distance grows. */
  out(x, y, z, o) { const e = this.cell * 0.75; o.set(this.at(x + e, y, z) - this.at(x - e, y, z), this.at(x, y + e, z) - this.at(x, y - e, z), this.at(x, y, z + e) - this.at(x, y, z - e)); const l = o.length(); return l > 1e-9 ? o.divideScalar(l) : o.set(0, 1, 0); }
}
