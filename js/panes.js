// Window glass: clear panes that mirror the sky, burst into shards when something goes through them and leave a jagged rim in the frame.
import { THREE, game, v3, clamp, rand, lerp } from './core.js';
import { GROUP } from './physics.js';
import { seeded } from './shape.js';
import { still } from './see.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = v3(), _s = v3(), _a = v3(), UP = v3(0, 1, 0), DOWN = v3(0, -1, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Clear glass: what it mirrors is added to what is behind it. Each pane knows its size, its own number and whether it is frosted. */
export function glassMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#8fa09c', roughness: 0.035, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 2.1, name: 'glass' });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP; varying vec4 vPn; varying vec2 vGl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPn = aP; vGl = uv * aP.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vPn; varying vec2 vGl; float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }
float gDirt = 0.0;`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ vec2 g = vGl + vPn.z * 7.3, e = min(vGl, vPn.xy - vGl); float rim = 1.0 - smoothstep(0.0, 0.16, min(e.x, e.y)), film = gN(g * 2.1) * 0.55 + gN(g * vec2(9.0, 2.5)) * 0.45; gDirt = clamp(rim * 0.55 * film + smoothstep(0.52, 0.95, film) * 0.3 + 0.05, 0.0, 1.0); roughnessFactor = mix(roughnessFactor, 0.55, gDirt * 0.35); if (vPn.w > 0.5) roughnessFactor = 0.42; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 g = vGl * 1.7 + vPn.z * 3.1; vec2 w = vec2(gN(g + 0.31) - gN(g - 0.31), gN(g.yx + 4.7) - gN(g.yx + 4.1)); float k = vPn.w > 0.5 ? 0.0 : 0.012; normal = normalize(normal + k * (w.x * normalize(dFdx(vViewPosition) + 1e-5) + w.y * normalize(dFdy(vViewPosition) + 1e-5))); }`)
      .replace('#include <opaque_fragment>', `
float gF = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 4.0), gA = clamp(0.055 + 0.6 * gF + gDirt * 0.2 + vPn.w * 0.62, 0.0, 0.96); outgoingLight = totalSpecular / gA + totalDiffuse * clamp((gDirt * 0.2 + vPn.w * 0.6) / gA, 0.0, 1.0) * 1.35; diffuseColor.a = gA;
#include <opaque_fragment>`);
  };
  return m;
}

/** Triangles of glass that fly, tumble, land and stay for a while. */
class Shards {
  constructor(max) {
    this.max = max; this.i = 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.34, 0.012, 0.52, -0.28, 0.012, 0.06, 0.5, 0.012, -0.5, -0.34, -0.012, 0.52, -0.28, -0.012, 0.06, 0.5, -0.012], 3)); g.setIndex([0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#cfe0dd', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.5, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 2.4, name: 'shards' }), max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = false; this.mesh.userData.keep = true;
    this.L = Array.from({ length: max }, () => ({ p: v3(), v: v3(), q: new THREE.Quaternion(), ax: v3(1, 0, 0), w: 0, s: 0.1, k: 1, y: 0, life: 0, rest: true })); this.busy = false;
  }
  add(p, v, size, floor) { const s = this.L[this.i]; this.i = (this.i + 1) % this.max; this.mesh.count = Math.max(this.mesh.count, this.i || this.max); s.p.copy(p); s.v.copy(v); s.q.setFromAxisAngle(_a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rand(6.28)); s.ax.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); s.w = rand(4, 20); s.s = size; s.k = rand(0.55, 1.5); s.y = floor; s.life = rand(14, 22); s.rest = false; this.busy = true; return this; }
  step(dt) {
    if (!this.busy) return; let any = false, snd = 0;
    for (let i = 0; i < this.mesh.count; i++) { const s = this.L[i]; if (s.life <= 0) continue; any = true; s.life -= dt; if (s.rest && s.life > 1) continue;
      if (!s.rest) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.q.premultiply(_q.setFromAxisAngle(s.ax, s.w * dt)); if (s.p.y < s.y + 0.006) { s.p.y = s.y + 0.006; if (s.v.y < -2.2) { snd++; s.v.y *= -0.22; s.v.x *= 0.5; s.v.z *= 0.5; s.w *= 0.5; if (s.s > 0.14) { s.s *= 0.62; } } else { s.rest = true; _q.setFromUnitVectors(v3(0, 0, 1), UP); s.q.copy(_q.multiply(_q2.setFromAxisAngle(v3(0, 0, 1), rand(6.28)))); } } }
      const k = s.s * Math.min(1, s.life); _m.compose(s.p, s.q, _s.set(k * s.k, k, 0.3)); this.mesh.setMatrixAt(i, _m); }
    this.mesh.instanceMatrix.needsUpdate = true; this.busy = any; if (snd > 1 && game.audio) { const p = game.player.pos; let b = null, d = 1e9; for (const s of this.L) if (!s.rest && s.life > 0) { const e = s.p.distanceToSquared(p); if (e < d) { d = e; b = s; } } if (b) game.audio.play('glass', { gain: 0.16, pos: b.p, ref: 3, rate: rand(1.5, 2.1), gap: 0.09 }); }
  }
}

export class Panes {
  constructor(W) { this.W = W; this.list = []; this.R = seeded(77); }
  /** A pane in a site's own coordinates, from corner to corner, at depth z. frost: bathroom glass. */
  add(site, x0, y0, x1, y1, z, frost = false) { const [x, y, Z] = site.p((x0 + x1) / 2, (y0 + y1) / 2, z); this.list.push({ x, y, z: Z, w: x1 - x0, h: y1 - y0, r: site.r, frost: frost ? 1 : 0, seed: this.R() * 40, broken: false }); return this; }
  finish() {
    if (!this.list.length) return; const mat = this.mat = this.W.glass ||= this.W.share(glassMaterial()), by = new Map(), P = game.phys; for (const p of this.list) { const k = Math.floor(p.x / 24) + ',' + Math.floor(p.z / 24); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
    for (const L of by.values()) { const g = new THREE.PlaneGeometry(1, 1), A = new Float32Array(L.length * 4), I = new THREE.InstancedMesh(g, mat, L.length); L.forEach((p, i) => { p.mesh = I; p.i = i; I.setMatrixAt(i, _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, p.r * Math.PI / 2), _s.set(p.w, p.h, 1))); A.set([p.w, p.h, p.seed, p.frost], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(A, 4)); I.renderOrder = 3; I.castShadow = false; I.receiveShadow = false; this.W.put(I); const B = new Float32Array(L.length * 6); L.forEach((p, i) => B.set([p.x, p.y, p.z, p.r % 2 ? 0.03 : p.w / 2 + 0.02, p.h / 2 + 0.02, p.r % 2 ? p.w / 2 + 0.02 : 0.03], i * 6)); still(I, L.length, B);
      for (const p of L) { const odd = p.r % 2, own = { stuff: 'glass', pane: p, smash: (pt, d, by) => this.smash(p, pt, d, by) }; p.col = P.staticBox(p.x, p.y, p.z, odd ? 0.012 : p.w / 2, p.h / 2, odd ? p.w / 2 : 0.012, GROUP.glass, null, own); } }
    this.shards = this.W.shards ||= new Shards(game.quality?.name === 'low' ? 90 : 240); this.shards.mesh.count = 0; this.shards.L.forEach(s => { s.life = 0; }); this.W.put(this.shards.mesh);
  }
  /** Break one. pt: where it was hit, d: which way the blow went, hard: how fast the pieces fly. */
  smash(p, pt, d, by, hard = 1) {
    if (p.broken) return; p.broken = true; p.col.setCollisionGroups(0); p.mesh.setMatrixAt(p.i, NONE); p.mesh.instanceMatrix.needsUpdate = true; const nx = Math.sin(p.r * Math.PI / 2), nz = Math.cos(p.r * Math.PI / 2), tx = nz, tz = -nx, side = d ? Math.sign(d.x * nx + d.z * nz) || 1 : 1, P = game.phys, floor = s => { const h = P.ray(_a.set(p.x + nx * 0.45 * s, p.y, p.z + nz * 0.45 * s), DOWN, 7, GROUP.staticOnly); return h ? h.point.y : p.y - 4; }, fA = floor(side), fB = floor(-side);
    const at = pt ? [(pt.x - p.x) * tx + (pt.z - p.z) * tz, pt.y - p.y] : [0, 0], n = Math.round(clamp(p.w * p.h * 26, 9, 44) * (game.quality?.name === 'low' ? 0.45 : 1)), v = v3(), q = v3();
    for (let i = 0; i < n; i++) { const a = rand(-0.5, 0.5) * p.w, b = rand(-0.5, 0.5) * p.h, l = Math.hypot(a - at[0], b - at[1]), f = Math.exp(-l * 2.2) * hard, s = Math.random() < 0.16 ? -1 : 1; q.set(p.x + tx * a, p.y + b, p.z + tz * a); v.set(nx * side * s * (0.35 + f * rand(1.5, 6)) + tx * (a - at[0]) * f * 3 + rand(-0.4, 0.4), f * rand(-0.5, 2.2) + (b - at[1]) * f * 2, nz * side * s * (0.35 + f * rand(1.5, 6)) + tz * (a - at[0]) * f * 3 + rand(-0.4, 0.4)); this.shards.add(q, v, lerp(0.05, 0.24, Math.random() ** 1.6) * (1 - 0.5 * Math.exp(-l * 4)), s > 0 ? fA : fB); }
    const c = pt || q.set(p.x, p.y, p.z); game.fx?.burst(c, _a.set(nx * side, 0.1, nz * side), 16, [[0.85, 0.93, 0.95], [1, 1, 1]], { life: 0.8, size: 0.02, v0: 1, v1: 6, grav: 11, shape: 2, spin: 14, spread: 0.9, alpha: 0.85 }); game.audio?.play('glass', { gain: clamp(0.6 + p.w * p.h * 0.25, 0.6, 1.1), pos: v3(p.x, p.y, p.z), ref: 7, rate: rand(0.86, 1.12) }); game.noise?.(v3(p.x, p.y, p.z), 17, by); this._rim(p, at);
  }
  /** What stays in the frame. */
  _rim(p, at) {
    const R = seeded(Math.floor(p.seed * 900) + 5), W = p.w / 2, H = p.h / 2, V = [], U = [], A = [], N = [], I = [], tri = (...q) => { const o = V.length / 3; for (const [x, y] of q) { V.push(x, y, 0); U.push(x / p.w + 0.5, y / p.h + 0.5); A.push(p.w, p.h, p.seed, p.frost); N.push(0, 0, 1); } I.push(o, o + 1, o + 2); };
    for (const [ax, ay, bx, by, L] of [[-W, -H, W, -H, p.w], [W, -H, W, H, p.h], [W, H, -W, H, p.w], [-W, H, -W, -H, p.h]]) { const n = Math.max(2, Math.round(L / 0.16)); let t = 0; for (let i = 0; i < n; i++) { const t1 = Math.min(1, t + (0.6 + R() * 0.8) / n); if (R() < 0.72) { const m = lerp(t, t1, 0.2 + R() * 0.6), mx = lerp(ax, bx, m), my = lerp(ay, by, m), far = Math.hypot(mx - at[0], my - at[1]), dp = Math.min(0.42, (0.05 + R() * R() * 0.34) * clamp(far * 1.3, 0.35, 1.3)), l = Math.hypot(mx, my) || 1; tri([lerp(ax, bx, t), lerp(ay, by, t)], [lerp(ax, bx, t1), lerp(ay, by, t1)], [mx - mx / l * dp, my - my / l * dp]); } t = t1; if (t >= 1) break; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); const m = new THREE.Mesh(g, this.mat); m.position.set(p.x, p.y, p.z); m.rotation.y = p.r * Math.PI / 2; m.renderOrder = 3; this.W.put(m); p.rim = m;
  }
  /** Everything within r of a point that moves in direction d. Gives back how many broke. */
  touch(c, r, d, by, hard = 1) {
    let n = 0; for (const p of this.list) { if (p.broken || Math.abs(p.y - c.y) > p.h / 2 + r) continue; const dx = c.x - p.x, dz = c.z - p.z; if (dx * dx + dz * dz > (p.w / 2 + r) ** 2) continue; const s = Math.sin(p.r * Math.PI / 2), k = Math.cos(p.r * Math.PI / 2), a = dx * k - dz * s, b = dx * s + dz * k; if (Math.abs(b) > r || Math.abs(a) > p.w / 2 + r * 0.6) continue; if (d && Math.abs(d.x * s + d.z * k) < 0.35) continue; this.smash(p, v3(p.x + k * clamp(a, -p.w / 2, p.w / 2), clamp(c.y, p.y - p.h / 2, p.y + p.h / 2), p.z - s * clamp(a, -p.w / 2, p.w / 2)), d, by, hard); n++; } return n;
  }
  blast(c, R, by) { for (const p of this.list) { if (p.broken) continue; const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d < R) this.smash(p, null, _p.set(p.x - c.x, 0, p.z - c.z).normalize().clone(), by, 1.6 * (1 - d / R) + 0.3); } }
  /** Whole again (map reset). */
  mend() { for (const p of this.list) if (p.broken) { p.broken = false; p.col.setCollisionGroups(GROUP.glass); p.mesh.setMatrixAt(p.i, _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, p.r * Math.PI / 2), _s.set(p.w, p.h, 1))); p.mesh.instanceMatrix.needsUpdate = true; if (p.rim) { p.rim.geometry.dispose(); p.rim.removeFromParent(); p.rim = null; } } if (this.shards) { this.shards.mesh.count = 0; this.shards.i = 0; this.shards.L.forEach(s => { s.life = 0; }); } }
  /** Fast things that come near a pane go through it. */
  step(dt) {
    this.shards?.step(dt); if (!this.list.length) return; const P = game.player, sp = Math.hypot(P.vel.x, P.vel.z), d = v3();
    if (!P.dead && (sp > 5.6 || game.moves?.vault)) { const V = game.moves?.vault; if (V) d.copy(V.d); else d.set(P.vel.x / sp, 0, P.vel.z / sp); for (const h of V ? [0.5, 1.1] : [0.8, 1.35]) if (this.touch(_p.set(P.pos.x + d.x * 0.42, P.pos.y + h, P.pos.z + d.z * 0.42), 0.36, d, P, 1.2)) { if (!V) { P.damage?.(4, null, 'glass'); P.shake(0.4); } } }
    for (const p of game.props?.list || []) { const v = p.body.linvel(), s = Math.hypot(v.x, v.y, v.z); if (s < 4 || p.frozen || p.body.isSleeping()) continue; d.set(v.x / s, v.y / s, v.z / s); this.touch(_p.set(p.p1.x + v.x * dt * 2, p.p1.y + v.y * dt * 2, p.p1.z + v.z * dt * 2), 0.3, d, P, 1); }
    for (const n of game.npcs?.list || []) if (n.rag && !n.gone) { const v = n.rag.bodies.chest?.body.linvel(); if (!v) continue; const s = Math.hypot(v.x, v.y, v.z); if (s < 3.6) continue; d.set(v.x / s, v.y / s, v.z / s); const c = n.rag.center; this.touch(_p.set(c.x + v.x * dt * 2, c.y + v.y * dt * 2, c.z + v.z * dt * 2), 0.42, d, P, 1); }
  }
}
