// Buildings made from scratch: walls with real openings, windows with glass, doors, stairs, floors, roofs, gutters and chimneys.
// A Kit holds one heap of shapes per material; a Site is a spot on the ground, turned by quarters, with its own x (right), y (up) and z (towards you).
import { THREE, game, v3, clamp } from './core.js';
import { Batch, at, between, seeded } from './shape.js';
import { MADE } from './stuff.js';
import { Panes } from './panes.js';
import { RAPIER, GROUP } from './physics.js';

const PI = Math.PI, as = k => { game.phys.made = MADE[k] || null; return game.phys; };
/** What is left of a stretch of wall, L long and from y0 to y1 high, once the holes {x, y, w, h} are out: [from, to, bottom, top]. */
export function cut(L, y0, y1, holes) {
  const X = [...new Set([0, L, ...holes.flatMap(h => [clamp(h.x, 0, L), clamp(h.x + h.w, 0, L)])])].sort((a, b) => a - b), out = [];
  for (let i = 0; i < X.length - 1; i++) { const a = X[i], b = X[i + 1], m = (a + b) / 2; if (b - a < 1e-3) continue; let y = y0; for (const h of holes.filter(h => h.x < m && h.x + h.w > m).sort((p, q) => p.y - q.y)) { if (h.y > y + 1e-3) out.push([a, b, y, Math.min(h.y, y1)]); y = Math.max(y, h.y + h.h); } if (y < y1 - 1e-3) out.push([a, b, y, y1]); }
  return out;
}

/** The materials every house needs. Those with vertexColors take the colour that is given with each piece. */
export const houseMats = (W, k, o = {}) => {
  const c = { vertexColors: true }, plain = (name, p) => W.share(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }), { name })), once = (key, f) => (W.plain ||= {})[key] ||= f();
  k.use('brick', W.mat('brick', { ...c, macro: 0.35, mud: [0.25, 0.5, 0.35] })).use('render', W.mat('plaster', { ...c, macro: 0.3, mud: [0.3, 0.5, 0.45], name: 'render' })).use('siding', W.mat('siding', { ...c, macro: 0.25, mud: [0.3, 0.4, 0.4] })).use('stone', W.mat('concrete', { ...c, macro: 0.4, moss: o.moss ?? 0.15 })).use('rubble', W.mat('rubble', { ...c, macro: 0.35, moss: 0.1 }));
  k.use('tiles', W.mat('tiles', { ...c, macro: 0.4 })).use('slate', W.mat('slate', { ...c, macro: 0.35 })).use('pantile', W.mat('pantile', { ...c, macro: 0.4 })).use('felt', W.mat('asphalt', { ...c, macro: 0.3, name: 'felt' }));
  k.use('wall', W.mat('wall', { ...c, macro: 0.12 }), { cast: false }).use('floor', W.mat('laminate', { ...c, macro: 0.15 }), { cast: false }).use('wood', W.mat('laminate', { ...c, macro: 0.15, name: 'furniture', scale: 1.4 })).use('boards', W.mat('boards', { ...c, macro: 0.35 })).use('fence', W.mat('boards', { ...c, macro: 0.35, tint: [2.1, 2.0, 1.9], name: 'fence' })).use('carpet', W.mat('carpet', { ...c, macro: 0.15 }), { cast: false }).use('ceramic', W.mat('ceramic', { ...c, macro: 0.08 }), { cast: false });
  k.use('cloth', W.mat('cloth', { ...c, macro: 0.15, name: 'padding' })).use('drape', W.mat('cloth', { ...c, macro: 0.2, side: THREE.DoubleSide, name: 'drape' }));
  k.use('mirror', once('mirror', () => plain('mirror', { roughness: 0.03, metalness: 1 }))).use('lit', once('lit', () => W.share(new THREE.MeshStandardMaterial({ color: '#4a3a26', emissive: '#ffb765', emissiveIntensity: 0.85, roughness: 0.3, name: 'lit' }))), { cast: false });
  k.use('gloss', once('gloss', () => plain('gloss', { roughness: 0.4 }))).use('matte', once('matte', () => plain('matte', { roughness: 0.86 }))).use('metal', once('metal', () => plain('metal', { roughness: 0.34, metalness: 0.85 }))).use('screen', once('screen', () => plain('screen', { roughness: 0.07, metalness: 0.1 }))).use('glow', once('glow', () => W.share(new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffd9a0', emissiveIntensity: 2.6, roughness: 0.8, name: 'glow' }))), { cast: false });
  return k;
};

export class Kit {
  constructor(W, { cell = 40, seed = 5 } = {}) { this.W = W; this.cell = cell; this.B = {}; this.M = {}; this.O = {}; this.R = seeded(seed); this.panes = W.panes = new Panes(W); this.leaves = W.leaves = []; this.indoor = []; this.ways = []; this.spots = []; this.places = []; this.here = null; this.weak = W.kitWeak = (game.quality?.name || 'high') === 'low' || !!W.maxTex && W.maxTex < 1000 || /quest|oculus|pico/i.test(navigator.userAgent); }
  use(name, mat, o = {}) { this.M[name] = mat; this.O[name] = o; this.B[name] = new Batch(o.cell ?? this.cell, !!mat.vertexColors); return this; }
  site(x, z, r = 0, y = 0) { return new Site(this, x, y, z, r); }
  /** What stands inside a building is only drawn when you are near it: near(x, z) starts such a place, near() ends it. */
  near(x, z) { this.here = x === undefined ? null : { x, z, B: {} }; if (this.here) this.places.push(this.here); return this; }
  batch(mat) { const h = this.here; if (!h) return this.B[mat]; return h.B[mat] ||= this.M[mat] && new Batch(0, !!this.M[mat].vertexColors); }
  /** Turn everything into meshes. */
  finish() { game.phys.made = null; for (const k in this.B) if (this.B[k].count) this.B[k].mesh(this.W, this.M[k], { cast: this.O[k].cast !== false }); this.W.places = []; for (const h of this.places) { const g = new THREE.Group(), into = { put: m => g.add(m) }; for (const k in h.B) if (h.B[k]?.count) h.B[k].mesh(into, this.M[k], { cast: this.O[k].cast !== false }); if (!g.children.length) continue; g.matrixAutoUpdate = false; this.W.put(g); this.W.places.push({ x: h.x, z: h.z, g }); } this.panes.finish(); this.B = {}; this._stand(); }
  /** The places where people stand indoors: beside the furniture, not on it or in it. */
  _stand() {
    if (!this.spots.length) return; const P = game.phys, cap = new RAPIER.Capsule(0.5, 0.33), Q = { x: 0, y: 0, z: 0, w: 1 }, D = { x: 0, y: -1, z: 0 }, G = GROUP.walk; P.step();
    for (const s of this.spots) { const L = [], top = s[2] ?? 2.2; for (const r of [0, 0.35, 0.7, 1.05, 1.4, 1.8, 2.2]) for (let i = 0, n = r ? 12 : 1; i < n; i++) { const a = i / n * Math.PI * 2 + r, x = s[0] + Math.cos(a) * r, z = s[1] + Math.sin(a) * r, h = P.ray({ x, y: top, z }, D, 4, G); if (h) L.push([x, z, h.point.y]); } if (!L.length) continue; const y = Math.min(...L.map(q => q[2])), eye = { x: s[0], y: y + 1.75, z: s[1] };
      const q = L.find(([x, z, h]) => h < y + 0.1 && P.clear(eye, { x, y: y + 1.75, z }, G) && !P.world.intersectionWithShape({ x, y: h + 0.9, z }, Q, cap, undefined, G)); if (q) { s[0] = q[0]; s[1] = q[1]; } }
  }
}

export class Site {
  constructor(kit, x, y, z, r = 0) { this.k = kit; this.x = x; this.y = y; this.z = z; this.r = ((r % 4) + 4) % 4; this.c = [1, 0, -1, 0][this.r]; this.s = [0, 1, 0, -1][this.r]; this.M = at(x, y, z, this.r * PI / 2); }
  p(x, y, z) { return [this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c]; }
  m(N) { return new THREE.Matrix4().multiplyMatrices(this.M, N); }
  sub(x, y, z, r = 0) { const [a, b, c] = this.p(x, y, z); return new Site(this.k, a, b, c, this.r + r); }
  b(mat, dye = '#ffffff') { const B = this.k.batch(mat); if (!B) throw Error('no material ' + mat); return B.color ? B.dye(dye) : B; }
  /** Boxes by their two corners. o: dye, and what Batch.box takes. */
  box(mat, x0, y0, z0, x1, y1, z1, o = {}) { this.b(mat, o.dye).box(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), this.m(at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o.ry || 0, o.rx || 0, o.rz || 0)), o); return this; }
  soft(mat, x0, y0, z0, x1, y1, z1, r, o = {}) { this.b(mat, o.dye).soft(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0), r, this.m(at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o.ry || 0, o.rx || 0, o.rz || 0)), { seg: this.k.weak ? 1 : 2, ...o }); return this; }
  rod(mat, a, b, r0, r1 = r0, o = {}) { if (mat === 'boards' && o.turn === undefined) o = { u: 0.03, ...o, turn: true }; /* the grain runs along a pole */ const A = this.p(...a), B = this.p(...b); this.b(mat, o.dye).rod(r0, r1, Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), between(A, B), o); return this; }
  /** A pipe through several points. */
  pipe(mat, pts, r, o = {}) { for (let i = 0; i < pts.length - 1; i++) this.rod(mat, pts[i], pts[i + 1], r, r, { caps: i === 0 ? 1 : i === pts.length - 2 ? 2 : 0, seg: 6, ...o }); return this; }
  quad(mat, a, b, c, d, uv, dye) { this.b(mat, dye).quad(this.p(...a), this.p(...b), this.p(...c), this.p(...d), uv); return this; }
  tri(mat, a, b, c, uv, dye) { const n = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(v3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(), w = v3(n.x * this.c + n.z * this.s, n.y, -n.x * this.s + n.z * this.c); this.b(mat, dye).tri(this.p(...a), this.p(...b), this.p(...c), uv, [w.x, w.y, w.z]); return this; }
  /** A bent sheet in this site's own coordinates: f(s, t) gives [x, y, z, u, v]. */
  sheet(mat, nu, nv, f, dye) { this.b(mat, dye).grid(nu, nv, (s, t) => { const q = f(s, t), w = this.p(q[0], q[1], q[2]); return [w[0], w[1], w[2], q[3], q[4]]; }); return this; }
  solid(stuff, x0, y0, z0, x1, y1, z1, group) { const [a, b, c] = this.p((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hx = Math.abs(x1 - x0) / 2, hz = Math.abs(z1 - z0) / 2, odd = this.r % 2; as(stuff).staticBox(a, b, c, odd ? hz : hx, (y1 - y0) / 2, odd ? hx : hz, group); return this; }
  block(mat, stuff, x0, y0, z0, x1, y1, z1, o) { return this.box(mat, x0, y0, z0, x1, y1, z1, o).solid(stuff, x0, y0, z0, x1, y1, z1); }
  hull(stuff, pts) { as(stuff).staticHull(pts.flatMap(q => this.p(...q))); return this; }
  post(stuff, x, y0, y1, z, r) { const [a, b, c] = this.p(x, (y0 + y1) / 2, z); as(stuff).staticRod(a, b, c, (y1 - y0) / 2, r); return this; }
  lamp(x, y, z, o) { const [a, b, c] = this.p(x, y, z); return this.k.W.lamp(a, b, c, o); }

  // -------------------------------------------------------------- walls
  /** A wall from a to b, [x, z] each, left to right as seen from outside, t thick going inwards. holes: [{x, w, y, h, door?}], x from a. out, inn: materials; co, ci: their colours; i0, i1: how much shorter it is inside at each end; in0, in1: from floor to ceiling. */
  wall(a, b, y0, y1, o = {}) {
    const { t = 0.28, out = 'brick', inn = 'wall', holes = [], i0 = t, i1 = t, co, ci, stuff = 'brick', u = 0, in0 = y0, in1 = y1, split = 0.11, top = 0, ends = 0 } = o, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, nx = -dz, nz = dx, P = (s, y, k) => [a[0] + dx * s - nx * k, y, a[1] + dz * s - nz * k];
    for (const [s0, s1, l, h] of cut(L, y0, y1, holes)) { if (out) this.quad(out, P(s0, l, 0), P(s1, l, 0), P(s1, h, 0), P(s0, h, 0), [[u + s0, l], [u + s1, l], [u + s1, h], [u + s0, h]], co); const p = P(s0, l, 0), q = P(s1, h, t); if (stuff) this.solid(stuff, p[0], l, p[2], q[0], h, q[2]); }
    if (inn) for (const [s0, s1, l, h] of cut(L, in0, in1, holes)) { const A = Math.max(s0, i0), B = Math.min(s1, L - i1); if (B - A < 1e-3) continue; this.quad(inn, P(B, l, t), P(A, l, t), P(A, h, t), P(B, h, t), [[-B, l], [-A, l], [-A, h], [-B, h]], ci); }
    for (const q of holes) { const s0 = q.x, s1 = q.x + q.w, l = q.y, h = q.y + q.h; for (const [m, c, k0, k1] of [[out || inn, co, 0, Math.min(split, t)], [inn || out, ci, split, t]]) { if (k1 - k0 < 1e-3) continue; this.quad(m, P(s0, l, k0), P(s0, l, k1), P(s0, h, k1), P(s0, h, k0), [[k0, l], [k1, l], [k1, h], [k0, h]], c); this.quad(m, P(s1, l, k1), P(s1, l, k0), P(s1, h, k0), P(s1, h, k1), [[k1, l], [k0, l], [k0, h], [k1, h]], c); this.quad(m, P(s0, h, k1), P(s1, h, k1), P(s1, h, k0), P(s0, h, k0), [[s0, k1], [s1, k1], [s1, k0], [s0, k0]], c); this.quad(m, P(s0, l, k0), P(s1, l, k0), P(s1, l, k1), P(s0, l, k1), [[s0, k0], [s1, k0], [s1, k1], [s0, k1]], c); } }
    if (top) this.quad(out, P(0, y1, 0), P(L, y1, 0), P(L, y1, t), P(0, y1, t), [[0, 0], [L, 0], [L, t], [0, t]], co);
    if (ends & 1) this.quad(out, P(0, y0, t), P(0, y0, 0), P(0, y1, 0), P(0, y1, t), [[0, y0], [t, y0], [t, y1], [0, y1]], co); if (ends & 2) this.quad(out, P(L, y0, 0), P(L, y0, t), P(L, y1, t), P(L, y1, 0), [[0, y0], [t, y0], [t, y1], [0, y1]], co);
    return this;
  }
  /** Close the upper corners of an opening w wide so that it ends in an arch, its top at y. This site is the left edge of the opening, on the face of a wall t thick. k: 1 a half circle, less is flatter; ring: stones round it. */
  arch(w, y, t, mat, dye, o = {}) {
    const { k = 1, n = this.k.weak ? 6 : 12, ring = 'stone', ringC = '#d8cdb6', rw = 0.24, back = true, stuff = 'stone', inn = mat, ci = dye, u = 0, bump = 0.045 } = o, r = w / 2, h = r * k, P = a => [r - Math.cos(a) * r, y - h + Math.sin(a) * h];
    for (let i = 0; i < n; i++) { const [x0, y0] = P(PI * i / n), [x1, y1] = P(PI * (i + 1) / n), s = PI * r * i / n, e = PI * r * (i + 1) / n; this.quad(mat, [x0, y0, 0], [x1, y1, 0], [x1, y + 0.001, 0], [x0, y + 0.001, 0], [[u + x0, y0], [u + x1, y1], [u + x1, y], [u + x0, y]], dye); if (back) this.quad(inn, [x1, y1, -t], [x0, y0, -t], [x0, y + 0.001, -t], [x1, y + 0.001, -t], [[-x1, y1], [-x0, y0], [-x0, y], [-x1, y]], ci); this.quad(mat, [x0, y0, -t], [x1, y1, -t], [x1, y1, 0], [x0, y0, 0], [[t, s], [t, e], [0, e], [0, s]], dye); }
    if (stuff) for (let i = 0; i < 6; i++) { if (i === 2 || i === 3) continue; const [x0, y0] = P(PI * i / 6), [x1, y1] = P(PI * (i + 1) / 6); this.solid(stuff, x0, Math.max(y0, y1) - Math.abs(y1 - y0) * 0.35, -t, x1, y, 0); }
    if (ring) { const m = Math.max(5, Math.round(PI * r / 0.42) | 1); for (let i = 0; i < m; i++) { const a = PI * (i + 0.5) / m, cx = r - Math.cos(a) * (r + rw / 2), cy = y - h + Math.sin(a) * (h + rw / 2), l = PI * (r + rw / 2) * (k + 1) / 2 / m * 0.985, key = i === (m - 1) / 2 ? 1.25 : 1; this.box(ring, cx - l / 2, cy - rw / 2, -0.03, cx + l / 2, cy + rw / 2 * key, bump * key, { dye: ringC, rz: Math.atan2(Math.cos(a) * h, Math.sin(a) * r), skip: 'n', u: i * 0.7 }); } }
    return this;
  }
  /** The site of a hole in such a wall: its lower left corner on the outer face, looking out. */
  hole(a, b, q) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, r = Math.abs(dx) > 0.5 ? (dx > 0 ? 0 : 2) : dz < 0 ? 1 : 3; return this.sub(a[0] + dx * q.x, q.y, a[1] + dz * q.x, r); }

  // -------------------------------------------------------------- windows. This site is the lower left corner of the hole, on the outer face
  /** style: one, two, three, sash, cross, bars, shop, slot. */
  window(w, h, o = {}) {
    const { style = 'two', c = '#eceae4', deep = 0.28, back = 0.09, f = 0.055, sill = 'stone', sillC = '#ffffff', lintel, drapes, board = true, frost = false, open } = o, z1 = -back, z0 = z1 - 0.06, G = [], zg = (z0 + z1) / 2;
    const V = (x, y0, y1, t = f, d = 0) => this.box('gloss', x, y0, z0 - d, x + t, y1, z1 + d, { dye: c, skip: 'tb' }), H = (y, x0, x1, t = f, d = 0) => this.box('gloss', x0, y, z0 - d, x1, y + t, z1 + d, { dye: c, skip: 'ew' });
    V(0, 0, h); V(w - f, 0, h); H(0, f, w - f); H(h - f, f, w - f);
    const sash = (x0, y0, x1, y1, s = 0.042) => { V(x0, y0, y1, s, 0.012); V(x1 - s, y0, y1, s, 0.012); H(y0, x0 + s, x1 - s, s, 0.012); H(y1 - s, x0 + s, x1 - s, s, 0.012); G.push([x0 + s, y0 + s, x1 - s, y1 - s]); };
    if (style === 'one') sash(f, f, w - f, h - f);
    else if (style === 'two' || style === 'three') { const n = style === 'two' ? 2 : 3, step = (w - f) / n; for (let i = 0; i < n; i++) { const x0 = f + i * step, x1 = x0 + step - f; if (i) V(x0 - f, f, h - f); if (n === 3 ? i !== 1 : i === 1) { const y = h * 0.7; H(y, x0, x1); sash(x0, y + f, x1, h - f); G.push([x0, f, x1, y]); } else sash(x0, f, x1, h - f); } }
    else if (style === 'sash') { const y = h / 2; H(y - 0.022, f, w - f, 0.045, 0.012); for (const [a, b, d] of [[f, y - 0.022, -0.012], [y + 0.022, h - f, 0.012]]) { const m = Math.max(2, Math.round(w / 0.45)); for (let i = 1; i < m; i++) this.box('gloss', f + (w - 2 * f) * i / m - 0.011, a, z0 + 0.015 + d, f + (w - 2 * f) * i / m + 0.011, b, z1 - 0.015 + d, { dye: c, skip: 'tb' }); G.push([f, a, w - f, b]); } }
    else if (style === 'cross') { const m = w / 2; V(m - 0.04, f, h - f, 0.08, 0.01); for (const [a, b] of [[f, m - 0.04], [m + 0.04, w - f]]) { V(a, f, h - f, 0.045, 0.012); V(b - 0.045, f, h - f, 0.045, 0.012); const n = Math.max(2, Math.round(h / 0.45)); for (let i = 1; i < n; i++) this.box('gloss', a + 0.045, h * i / n - 0.012, z0 + 0.012, b - 0.045, h * i / n + 0.012, z1 - 0.012, { dye: c, skip: 'ew' }); G.push([a + 0.045, f, b - 0.045, h - f]); } }
    else if (style === 'bars') { const n = Math.max(2, Math.round(w / 0.4)), m = Math.max(2, Math.round(h / 0.45)); for (let i = 1; i < n; i++) this.box('gloss', w * i / n - 0.014, f, z0 + 0.012, w * i / n + 0.014, h - f, z1 - 0.012, { dye: c, skip: 'tb' }); for (let i = 1; i < m; i++) this.box('gloss', f, h * i / m - 0.014, z0 + 0.014, w - f, h * i / m + 0.014, z1 - 0.014, { dye: c, skip: 'ew' }); G.push([f, f, w - f, h - f]); }
    else if (style === 'shop') { const n = Math.max(1, Math.round(w / 1.5)), y = h > 2 ? h - 0.55 : h - f; if (h > 2) H(y - 0.02, f, w - f, 0.05); for (let i = 0; i < n; i++) { const a = f + (w - 2 * f) * i / n, b = f + (w - 2 * f) * (i + 1) / n; if (i) V(a - 0.022, f, h - f, 0.045); G.push([a + (i ? 0.022 : 0), f, b - (i < n - 1 ? 0.022 : 0), y - (h > 2 ? 0.02 : 0)]); if (h > 2) G.push([a, y + 0.03, b, h - f]); } }
    if (!open) for (const [x0, y0, x1, y1] of G) this.k.panes.add(this, x0, y0, x1, y1, zg, frost);
    if (sill) this.box(sill, -0.05, -0.065, z0, w + 0.05, 0, 0.045, { dye: sillC, skip: 'n' }); if (board) this.box('gloss', -0.03, -0.028, -deep - 0.045, w + 0.03, 0.002, z0, { dye: c });
    if (lintel) this.box(lintel, -0.13, h, -0.06, w + 0.13, h + 0.16, 0.012, { dye: sillC, skip: 'n' });
    if (drapes) this.drapes(w, h, -deep - 0.045, drapes, o.shut || 0.2, o.long);
    return this;
  }
  /** Curtains to the left and right of a window, on a rail. */
  drapes(w, h, z, dye, part = 0.2, long = 0.25) {
    const y0 = -long, y1 = h + 0.12; this.rod('metal', [-0.22, y1 + 0.02, z], [w + 0.22, y1 + 0.02, z], 0.012, 0.012, { seg: 6, dye: '#8d8a84' });
    for (const s of [0, 1]) { const x0 = s ? w * (1 - part) : -0.16, x1 = s ? w + 0.16 : w * part, L = x1 - x0, n = Math.max(4, Math.round(L / (this.k.weak ? 0.09 : 0.045))), ph = this.k.R() * 9; this.sheet('drape', n, 2, (a, b) => { const x = x0 + L * a; return [x + 0.02 * Math.sin(b * 3 + ph), y0 + (y1 - y0) * b, z + 0.026 * Math.sin(a * L * 46 + ph) * (1.15 - 0.35 * b), a * L * 1.8, b * (y1 - y0)]; }, dye); }
    return this;
  }

  // -------------------------------------------------------------- doors: a frame, and a leaf that swings (see doors.js)
  /** pair: one leaf of two that meet in the middle, so no post there. style: front, plain, glass, shop, shed. swing: +1 opens inwards, -1 outwards; hand: 0 hinges left, 1 right; open: how far, 0 to 1. */
  door(w, h, o = {}) {
    const { style = 'plain', c = '#eceae4', dye = '#7a2f2a', back = 0.1, hand = 0, swing = 1, open = this.k.R() < 0.55 ? 0.6 + this.k.R() * 0.3 : 0, deep = 0.28, step, pair } = o, f = 0.05, z1 = -back, z0 = -Math.min(deep, back + 0.12);
    if (!pair || !hand) this.box('gloss', 0, 0, z0, f, h, z1, { dye: c, skip: 'tb' }); if (!pair || hand) this.box('gloss', w - f, 0, z0, w, h, z1, { dye: c, skip: 'tb' }); this.box('gloss', pair && hand ? 0 : f, h - f, z0, pair && !hand ? w : w - f, h, z1, { dye: c, skip: 'ew' });
    if (step) this.box('stone', -0.06, -step, -deep, w + 0.06, 0.002, 0.34, { dye: '#d9d6cf' }).solid('stone', -0.06, -step, -deep, w + 0.06, 0, 0.34);
    const lw = w - (pair ? 1 : 2) * f - 0.006, H = this.sub(hand ? w - f - 0.003 : f + 0.003, 0, swing > 0 ? z0 + 0.024 : z1 - 0.024, hand ? 2 : 0); this.k.leaves.push({ x: H.x, y: H.y, z: H.z, r: H.r, w: lw, h: h - f - 0.008, style, dye, sign: (hand ? -1 : 1) * swing, open });
    return this;
  }
  /** Painted frame round a doorway inside, on both faces of a wall t thick. */
  casing(w, h, t = 0.1, c = '#eceae4') { for (const z of [0.012, -t - 0.012]) { const a = Math.min(z, z > 0 ? 0 : -t), b = Math.max(z, z > 0 ? 0 : -t); this.box('gloss', -0.07, 0, a, 0, h + 0.07, b, { dye: c }).box('gloss', w, 0, a, w + 0.07, h + 0.07, b, { dye: c }).box('gloss', 0, h, a, w, h + 0.07, b, { dye: c }); } return this; }
  /** An up-and-over garage door; open = 0 shut, 1 up under the roof. */
  garage(w, h, o = {}) {
    const { dye = '#dcdcd6', open = 0, back = 0.1 } = o; this.box('gloss', 0, 0, -back - 0.08, 0.06, h, -back, { dye: '#e8e6e0', skip: 'tb' }).box('gloss', w - 0.06, 0, -back - 0.08, w, h, -back, { dye: '#e8e6e0', skip: 'tb' }).box('gloss', 0.06, h - 0.06, -back - 0.08, w - 0.06, h, -back, { dye: '#e8e6e0' });
    const n = Math.round((h - 0.1) / 0.2), W = w - 0.13; if (open) { this.box('gloss', 0.065, h - 0.2, -back - 0.1 - h, w - 0.065, h - 0.15, -back - 0.1, { dye }).solid('metal', 0.065, h - 0.2, -back - 0.1 - h, w - 0.065, h - 0.15, -back - 0.1); return this; }
    for (let i = 0; i < n; i++) { const y = 0.02 + (h - 0.1) * i / n, d = (h - 0.1) / n; this.box('gloss', 0.065, y, -back - 0.05, 0.065 + W, y + d - 0.012, -back - 0.012, { dye, skip: 'n' }); } this.box('gloss', 0.065, 0.02, -back - 0.055, 0.065 + W, h - 0.08, -back - 0.03, { dye: '#8f8d88' }).solid('metal', 0.065, 0, -back - 0.055, w - 0.065, h, -back - 0.012).box('metal', w / 2 - 0.08, h * 0.42, -back - 0.012, w / 2 + 0.08, h * 0.42 + 0.03, -back + 0.02, { dye: '#9a9a98' });
    return this;
  }

  // -------------------------------------------------------------- floors, stairs
  /** A floor slab with its upper side at y, maybe with a hole [x0, z0, x1, z1]. up, under: materials. */
  slab(x0, z0, x1, z1, y, o = {}) {
    const { up = 'floor', under = 'wall', t = 0.2, hole, cu, cd, stuff = 'wood', turn = false } = o, P = hole ? [[x0, z0, x1, hole[1]], [x0, hole[3], x1, z1], [x0, hole[1], hole[0], hole[3]], [hole[2], hole[1], x1, hole[3]]] : [[x0, z0, x1, z1]];
    for (const [a, b, c, d] of P) { if (c - a < 0.01 || d - b < 0.01) continue; if (up) this.quad(up, [a, y, d], [c, y, d], [c, y, b], [a, y, b], turn ? [[-d, a], [-d, c], [-b, c], [-b, a]] : [[a, -d], [c, -d], [c, -b], [a, -b]], cu); if (under) this.quad(under, [a, y - t, b], [c, y - t, b], [c, y - t, d], [a, y - t, d], [[a, b], [c, b], [c, d], [a, d]], cd); if (stuff) this.solid(stuff, a, y - t, b, c, y, d); }
    if (hole) { const [a, b, c, d] = hole; this.quad('wall', [a, y - t, d], [a, y - t, b], [a, y, b], [a, y, d], undefined, cd).quad('wall', [c, y - t, b], [c, y - t, d], [c, y, d], [c, y, b], undefined, cd).quad('wall', [a, y - t, b], [c, y - t, b], [c, y, b], [a, y, b], undefined, cd).quad('wall', [c, y - t, d], [a, y - t, d], [a, y, d], [c, y, d], undefined, cd); }
    return this;
  }
  /** Stairs going away from you (towards -z), w wide, from the front left corner at this site. rail: 1 left side, 2 right side. */
  stairs(w, rise, run, o = {}) {
    const n = Math.round(rise / 0.19), h = rise / n, g = run / n, { mat = 'carpet', dye = '#8b8378', side = '#eceae4', rail = 0, under = true, stuff = 'wood', bare = 'gloss' } = o;
    for (let i = 0; i < n; i++) { const y = (i + 1) * h, z = -i * g; this.quad(mat, [0, y - h, z], [w, y - h, z], [w, y, z], [0, y, z], [[0, y - h], [w, y - h], [w, y], [0, y]], dye).box(mat, 0, y - 0.03, z - g, w, y, z + 0.022, { dye, skip: 'n' }).solid(stuff, 0, under ? 0 : y - 0.2, z - g, w, y, z); }
    for (const x of [0, w]) { const s = x ? 1 : -1, A = [[x + s * 0.002, 0, 0.03], [x + s * 0.002, under ? 0 : rise - 0.3, -run], [x + s * 0.002, rise + 0.02, -run], [x + s * 0.002, h + 0.02, 0.03]]; s > 0 ? this.quad(bare, A[0], A[1], A[2], A[3], undefined, side) : this.quad(bare, A[1], A[0], A[3], A[2], undefined, side); } if (under) this.quad(bare, [w, 0, -run], [0, 0, -run], [0, rise, -run], [w, rise, -run], undefined, side); else this.quad('wall', [0, 0, 0.03], [0, rise - 0.3, -run], [w, rise - 0.3, -run], [w, 0, 0.03], undefined, side);
    for (const [bit, x] of [[1, 0.03], [2, w - 0.03]]) if (rail & bit) this.banister([x, h, 0], [x, rise, -run + g], n - 1);
    return this;
  }
  /** Handrail with thin posts between two points on the floor, sloping or level. */
  banister(a, b, n, o = {}) {
    const { dye = '#eceae4', top = '#6f4a2c', h = 0.92, posts = true, mat = 'gloss', cap = 'wood' } = o, L = Math.hypot(b[0] - a[0], b[2] - a[2]); this.rod(cap, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.03, 0.03, { seg: 8, dye: top });
    for (let i = 0; i <= n; i++) { const k = i / n, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, z = a[2] + (b[2] - a[2]) * k, big = i === 0 || i === n, t = big ? 0.04 : 0.014; if (big && !posts) continue; this.box(mat, x - t, y - (big ? 0.18 : 0), z - t, x + t, y + h + (big ? 0.08 : 0), z + t, { dye, skip: big ? 'b' : 'tb' }); }
    const ex = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]) ? 0 : 0.02, ez = 0.02 - ex; this.hull('wood', [[a[0] - ex, a[1], a[2] - ez], [a[0] + ex, a[1], a[2] + ez], [b[0] - ex, b[1], b[2] - ez], [b[0] + ex, b[1], b[2] + ez], [a[0] - ex, a[1] + h, a[2] - ez], [a[0] + ex, a[1] + h, a[2] + ez], [b[0] - ex, b[1] + h, b[2] - ez], [b[0] + ex, b[1] + h, b[2] + ez]].slice(0, L > 0.05 ? 8 : 0)); return this;
  }

  // -------------------------------------------------------------- roofs. y is the top of the walls
  /** Two slopes. axis: which way the ridge runs. gable: [material, colour, thickness] of the pointed ends. */
  gable(x0, z0, x1, z1, y, o = {}) {
    const { axis = 'x', pitch = 0.62, over = 0.32, ends = 0.22, mat = 'tiles', dye, gable = ['brick'], trim = '#eceae4', gutter = '#2a2b2d', ridge = '#b06a4c', stuff = 'stone', solid = true } = o;
    const S = axis === 'x' ? this : this.sub(0, 0, 0, 1), [a0, b0, a1, b1] = axis === 'x' ? [x0, z0, x1, z1] : [-z1, x0, -z0, x1]; if (S !== this) return S.gable(a0, b0, a1, b1, y, { ...o, axis: 'x' });
    const half = (z1 - z0) / 2, zm = (z0 + z1) / 2, tan = Math.tan(pitch), top = y + half * tan, X0 = x0 - ends, X1 = x1 + ends, ye = y - over * tan, len = (half + over) / Math.cos(pitch), t = 0.09, L = X1 - X0;
    for (const s of [1, -1]) { const e = zm + s * (half + over), A = [X0, ye, e], B = [X1, ye, e], C = [X1, top, zm], D = [X0, top, zm], up = q => [q[0], q[1] + t, q[2]]; s > 0 ? this.quad(mat, up(A), up(B), up(C), up(D), [[0, 0], [L, 0], [L, len], [0, len]], dye) : this.quad(mat, up(B), up(A), up(D), up(C), [[0, 0], [L, 0], [L, len], [0, len]], dye); s > 0 ? this.quad('gloss', B, A, D, C, undefined, trim) : this.quad('gloss', A, B, C, D, undefined, trim);
      // the board along the eaves, the gutter and the sloping boards at the ends
      this.box('gloss', X0, ye - 0.1, e - s * 0.03, X1, ye + t, e, { dye: trim }); if (gutter) this.rod('gloss', [X0 - 0.02, ye + 0.02, e + s * 0.055], [X1 + 0.02, ye + 0.02, e + s * 0.055], 0.055, 0.055, { seg: 6, dye: gutter }); for (const x of [X0, X1]) { const w = x === X0 ? -0.025 : 0.025, P = [[x + w, ye - 0.08, e], [x + w, top - 0.08, zm], [x + w, top + t + 0.01, zm], [x + w, ye + t + 0.01, e]]; (x === X1) === (s > 0) ? this.quad('gloss', ...P, undefined, trim) : this.quad('gloss', P[1], P[0], P[3], P[2], undefined, trim); } }
    for (let i = 0, n = Math.round(L / 0.45); i < n; i++) this.rod(mat, [X0 + L * i / n, top + t - 0.01, zm], [X0 + L * (i + 1) / n - 0.012, top + t - 0.012, zm], 0.105, 0.098, { seg: this.k.weak ? 5 : 8, dye: ridge });
    if (gable) for (const [x, s] of [[x0, -1], [x1, 1]]) { const P = [[x, y, zm - s * -half], [x, y, zm - s * half], [x, top - 0.01, zm]], uv = [[0, y], [2 * half, y], [half, top]]; this.tri(gable[0], P[0], P[1], P[2], uv, gable[1]); }
    if (solid) this.hull(stuff, [[X0, ye + t, zm - half - over], [X1, ye + t, zm - half - over], [X0, ye + t, zm + half + over], [X1, ye + t, zm + half + over], [X0, top + t, zm], [X1, top + t, zm], [X0, ye, zm - half - over], [X1, ye, zm + half + over]]); this.top = top; return this;
  }
  /** Four slopes. */
  hip(x0, z0, x1, z1, y, o = {}) {
    const { pitch = 0.6, over = 0.35, mat = 'tiles', dye, trim = '#eceae4', gutter = '#2a2b2d', ridge = '#b06a4c', stuff = 'stone' } = o; if (z1 - z0 > x1 - x0) return this.sub(0, 0, 0, 1).hip(-z1, x0, -z0, x1, y, o);
    const half = (z1 - z0) / 2 + over, tan = Math.tan(pitch), t = 0.09, ye = y - over * tan, top = ye + half * tan, X0 = x0 - over, X1 = x1 + over, Z0 = z0 - over, Z1 = z1 + over, zm = (z0 + z1) / 2, r0 = X0 + half, r1 = X1 - half, len = half / Math.cos(pitch), up = q => [q[0], q[1] + t, q[2]];
    const A = [X0, ye, Z1], B = [X1, ye, Z1], C = [X1, ye, Z0], D = [X0, ye, Z0], E = [r0, top, zm], F = [r1, top, zm];
    this.quad(mat, up(A), up(B), up(F), up(E), [[X0, 0], [X1, 0], [r1, len], [r0, len]], dye).quad(mat, up(C), up(D), up(E), up(F), [[-X1, 0], [-X0, 0], [-r0, len], [-r1, len]], dye).tri(mat, up(B), up(C), up(F), [[-Z1, 0], [-Z0, 0], [-zm, len]], dye).tri(mat, up(D), up(A), up(E), [[Z0, 0], [Z1, 0], [zm, len]], dye);
    this.box('gloss', X0, ye - 0.1, Z0, X1, ye + t - 0.02, Z1, { dye: trim, skip: 't' }); if (gutter) this.pipe('gloss', [[X0 - 0.05, ye + 0.02, Z0 - 0.05], [X1 + 0.05, ye + 0.02, Z0 - 0.05], [X1 + 0.05, ye + 0.02, Z1 + 0.05], [X0 - 0.05, ye + 0.02, Z1 + 0.05], [X0 - 0.05, ye + 0.02, Z0 - 0.05]], 0.055, { dye: gutter });
    const cap = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.45)), P = k => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + t, a[2] + (b[2] - a[2]) * k]; for (let i = 0; i < n; i++) this.rod(mat, P(i / n), P((i + 0.97) / n), 0.1, 0.092, { seg: this.k.weak ? 5 : 7, dye: ridge }); }; for (const [a, b] of [[A, E], [D, E], [B, F], [C, F], [E, F]]) if (Math.abs(a[0] - b[0]) > 0.1) cap(a, b);
    this.hull(stuff, [A, B, C, D].flatMap(q => [q, up(q)]).concat([up(E), up(F)])); this.top = top; return this;
  }
  /** One slope, higher at the back (-z). */
  lean(x0, z0, x1, z1, y0, y1, o = {}) {
    const { mat = 'tiles', dye, over = 0.2, trim = '#eceae4', gutter = '#2a2b2d', stuff = 'stone' } = o, k = (y1 - y0) / (z1 - z0), Z1 = z1 + over, ye = y0 - over * k, X0 = x0 - 0.12, X1 = x1 + 0.12, len = Math.hypot(Z1 - z0, y1 - ye), t = 0.08; this.quad(mat, [X0, ye + t, Z1], [X1, ye + t, Z1], [X1, y1 + t, z0], [X0, y1 + t, z0], [[0, 0], [X1 - X0, 0], [X1 - X0, len], [0, len]], dye).quad('gloss', [X1, ye, Z1], [X0, ye, Z1], [X0, y1, z0], [X1, y1, z0], undefined, trim).box('gloss', X0, ye - 0.08, Z1 - 0.03, X1, ye + t, Z1, { dye: trim });
    for (const x of [X0, X1]) { const P = [[x, ye - 0.06, Z1], [x, y1 - 0.06, z0], [x, y1 + t, z0], [x, ye + t, Z1]]; x === X1 ? this.quad('gloss', ...P, undefined, trim) : this.quad('gloss', P[1], P[0], P[3], P[2], undefined, trim); } if (gutter) this.rod('gloss', [X0, ye + 0.01, Z1 + 0.05], [X1, ye + 0.01, Z1 + 0.05], 0.05, 0.05, { seg: 6, dye: gutter });
    this.hull(stuff, [[X0, ye, Z1], [X1, ye, Z1], [X0, y1, z0], [X1, y1, z0], [X0, ye + t, Z1], [X1, ye + t, Z1], [X0, y1 + t, z0], [X1, y1 + t, z0]]); return this;
  }
  /** A flat roof with a low wall round it. */
  flat(x0, z0, x1, z1, y, o = {}) {
    const { mat = 'felt', dye = '#8f8f8f', rim = 0.32, wall = 'brick', co, cap = 'stone', t = 0.2, stuff = 'stone', under = 'wall' } = o; this.slab(x0, z0, x1, z1, y, { up: mat, under, cu: dye, t, stuff }); if (!rim) { this.box('gloss', x0 - 0.12, y - 0.18, z0 - 0.12, x1 + 0.12, y - 0.005, z1 + 0.12, { dye: o.trim || '#eceae4', skip: 't' }).box(mat, x0 - 0.12, y - 0.01, z0 - 0.12, x1 + 0.12, y + 0.004, z1 + 0.12, { dye, skip: 'b' }); return this; }
    const w = 0.22, y1 = y + rim; for (const [a, b] of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]]) this.wall(a, b, y - t, y1, { t: w, out: wall, inn: wall, co, ci: co, i0: w, i1: w, in0: y, stuff }); for (const [a, b, c, d] of [[x0 - 0.04, z1 - w - 0.04, x1 + 0.04, z1 + 0.04], [x0 - 0.04, z0 - 0.04, x1 + 0.04, z0 + w + 0.04], [x0 - 0.04, z0 + w + 0.04, x0 + w + 0.04, z1 - w - 0.04], [x1 - w - 0.04, z0 + w + 0.04, x1 + 0.04, z1 - w - 0.04]]) this.block(cap, 'stone', a, y1, b, c, y1 + 0.06, d); return this;
  }
  /** A chimney with pots. */
  chimney(x, z, y0, y1, o = {}) { const { mat = 'brick', co, pots = 2, w = 0.34, d = 0.24 } = o; this.block(mat, 'brick', x - w, y0, z - d, x + w, y1 - 0.24, z + d, { dye: co }).box(mat, x - w - 0.04, y1 - 0.24, z - d - 0.04, x + w + 0.04, y1 - 0.08, z + d + 0.04, { dye: co }).box('stone', x - w - 0.02, y1 - 0.08, z - d - 0.02, x + w + 0.02, y1, z + d + 0.02, { dye: '#b8b2a6' }); for (let i = 0; i < pots; i++) { const px = x + (pots > 1 ? (i / (pots - 1) - 0.5) * w * 1.1 : 0); this.rod('matte', [px, y1, z], [px, y1 + 0.42, z], 0.115, 0.095, { seg: 9, dye: '#a35a3c' }).rod('matte', [px, y1 + 0.36, z], [px, y1 + 0.43, z], 0.118, 0.118, { seg: 9, dye: '#8f4c33' }).rod('matte', [px, y1 + 0.425, z], [px, y1 + 0.435, z], 0.08, 0.08, { seg: 9, dye: '#0b0a0a' }); } return this; }
  /** A rainwater pipe down a wall that faces +z. */
  downpipe(x, z, y1, y0 = 0.05, over = 0.35, dye = '#2a2b2d') { this.pipe('gloss', [[x, y1, z + over + 0.05], [x, y1 - 0.12, z + over], [x, y1 - 0.4, z + 0.07], [x, y0 + 0.1, z + 0.07], [x, y0, z + 0.16]], 0.036, { dye }); for (let y = y0 + 0.6; y < y1 - 0.5; y += 1.7) this.box('gloss', x - 0.055, y, z, x + 0.055, y + 0.035, z + 0.11, { dye }); const a = this.p(x, y0, z + 0.07), b = this.p(x, y1 - 0.4, z + 0.07); if (y1 - y0 > 2.6) (this.k.ladders ||= []).push({ x: a[0], z: a[2], y0: a[1], y1: b[1], nx: this.s, nz: this.c, lean: 0, pipe: true, over: over + 0.05 }); return this; }   // a good one bears your weight

  // -------------------------------------------------------------- what the path grid needs to know
  /** A floor under a roof: people look for the ground below height y here. */
  room(x0, z0, x1, z1, y) { const a = this.p(x0, y, z0), b = this.p(x1, y, z1); this.k.indoor.push({ x0: Math.min(a[0], b[0]), z0: Math.min(a[2], b[2]), x1: Math.max(a[0], b[0]), z1: Math.max(a[2], b[2]), y: a[1] }); return this; }
  /** A way through a wall that runs along x (or along z when ax = 'x'), centred on [x, z]. */
  way(x, z, ax = 'z', reach = 0.95) { const a = this.p(x - (ax === 'x' ? reach : 0), 0, z - (ax === 'z' ? reach : 0)), b = this.p(x + (ax === 'x' ? reach : 0), 0, z + (ax === 'z' ? reach : 0)), A = (ax === 'x') === !(this.r % 2) ? 'x' : 'z'; this.k.ways.push({ ax: A, x0: Math.min(a[0], b[0]), z0: Math.min(a[2], b[2]), x1: Math.max(a[0], b[0]), z1: Math.max(a[2], b[2]), m: A === 'x' ? a[2] : a[0] }); return this; }
  spot(x, z, top = 2.2) { const a = this.p(x, top, z); this.k.spots.push([a[0], a[2], a[1]]); return this; }
}
