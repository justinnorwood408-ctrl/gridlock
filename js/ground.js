// The ground of a town, painted with rectangles: the last one painted wins. Kerbs and steps between different heights are filled in by themselves.
import { THREE, clamp } from './core.js';

export class Ground {
  constructor(kit) { this.k = kit; this.R = []; }
  /** mat: a material of the kit; o: y = height, dye, stuff = what it is made of, side = material of its edge, patch(x, z) = how much of the second surface shows (0 to 1), wet(x, z), grass = how much grass grows on it, turn */
  paint(x0, z0, x1, z1, mat, o = {}) { this.R.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), mat, y: 0, stuff: 'stone', ...o }); return this; }
  at(x, z) { for (let i = this.R.length - 1; i >= 0; i--) { const r = this.R[i]; if (x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1) return r; } return null; }
  build() {
    const R = this.R, X = [...new Set(R.flatMap(r => [r.x0, r.x1]))].sort((a, b) => a - b), Z = [...new Set(R.flatMap(r => [r.z0, r.z1]))].sort((a, b) => a - b), nx = X.length - 1, nz = Z.length - 1, G = new Int16Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (X[i] + X[i + 1]) / 2, z = (Z[j] + Z[j + 1]) / 2; for (let k = R.length - 1; k >= 0; k--) { const r = R[k]; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) { G[i + j * nx] = k; break; } } }
    const S = this.k.site(0, 0), done = new Uint8Array(nx * nz), get = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : G[i + j * nx]);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = G[i + j * nx]; if (k < 0 || done[i + j * nx]) continue; let a = i + 1; while (a < nx && G[a + j * nx] === k && !done[a + j * nx]) a++; let b = j + 1; grow: while (b < nz) { for (let q = i; q < a; q++) if (G[q + b * nx] !== k || done[q + b * nx]) break grow; b++; } for (let v = j; v < b; v++) for (let u = i; u < a; u++) done[u + v * nx] = 1; this._face(R[k], X[i], Z[j], X[a], Z[b]); S.solid(R[k].stuff, X[i], R[k].y - 1.2, Z[j], X[a], R[k].y, Z[b]); }
    const edge = (r, o, a, b) => { if (!r || (o && o.y > r.y - 0.004)) return; const y0 = o ? o.y : r.y - 0.4; S.quad(r.side || r.mat, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], r.y, b[1]], [a[0], r.y, a[1]], [[a[0] + a[1], y0], [b[0] + b[1], y0], [b[0] + b[1], r.y], [a[0] + a[1], r.y]], r.sideDye || r.dye); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const r = R[get(i, j)]; if (!r) continue; edge(r, R[get(i, j + 1)], [X[i], Z[j + 1]], [X[i + 1], Z[j + 1]]); edge(r, R[get(i, j - 1)], [X[i + 1], Z[j]], [X[i], Z[j]]); edge(r, R[get(i + 1, j)], [X[i + 1], Z[j + 1]], [X[i + 1], Z[j]]); edge(r, R[get(i - 1, j)], [X[i], Z[j]], [X[i], Z[j + 1]]); }
    return this;
  }
  _face(r, x0, z0, x1, z1) {
    const B = this.k.B[r.mat]; if (B.color) B.dye(r.dye || '#ffffff'); const soft = r.patch || r.wet, step = soft ? 1.6 : 12, nx = Math.max(1, Math.ceil((x1 - x0) / step)), nz = Math.max(1, Math.ceil((z1 - z0) / step)), mix = B.mix;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx, c = z0 + (z1 - z0) * j / nz, d = z0 + (z1 - z0) * (j + 1) / nz, C = [[a, d], [b, d], [b, c], [a, c]]; B.quad([a, r.y, d], [b, r.y, d], [b, r.y, c], [a, r.y, c], r.turn ? C.map(([x, z]) => [z, x]) : C.map(([x, z]) => [x, -z])); if (soft) { const P = B._part(a, d), n = P.x.length; C.forEach(([x, z], q) => { P.x[n - 16 + q * 4] = clamp(r.patch ? r.patch(x, z) : 0, 0, 1); P.x[n - 15 + q * 4] = clamp(r.wet ? r.wet(x, z) : 0, 0, 1); }); } }
    B.mix = mix;
  }
  /** A picture of where grass grows (red), how high it is (green), how dry (blue) and the height of the ground (alpha), for the blades. */
  mask(half, n = 512) { const D = new Uint16Array(n * n * 4), H = THREE.DataUtils.toHalfFloat, c = 2 * half / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -half + (i + 0.5) * c, z = -half + (j + 0.5) * c, r = this.at(x, z), o = (i + j * n) * 4; if (!r) continue; D[o + 3] = H(r.y); if (!r.grass || (this.no && this.no(x, z))) continue; const p = r.patch ? clamp(r.patch(x, z), 0, 1) : 0; D[o] = H(clamp(1.2 - p * 1.5, 0, 1)); D[o + 1] = H(r.grass * (r.tall ? r.tall(x, z) : 1)); D[o + 2] = H(clamp(r.dry || 0, 0, 1)); } const t = new THREE.DataTexture(D, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
}
