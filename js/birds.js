// Birds: pigeons that peck about on a square, crows on roofs and wires. They take off when you run at them or when something bangs, circle, and come back when it is quiet.
import { THREE, game, v3, clamp, rand, lite } from './core.js';
import { Batch, at } from './shape.js';
import { GROUP } from './physics.js';

const PI = Math.PI, TAU = PI * 2, _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = v3(), _s = v3(), _a = v3(), _d = v3(), DOWN = v3(0, -1, 0);
const KINDS = {
  pigeon: { s: 1, back: '#8a9198', chest: '#6d7680', neck: '#4f6b62', head: '#5b646f', wing: '#a3a9ae', bar: '#3a3e44', tip: '#4d5258', tail: '#5a6067', beak: '#4a4648', leg: '#b8594a', walk: 0.4, speed: 8.5, beat: 7.5, call: 'coo', every: [5, 13], shy: 2.7, many: 0.12 },
  crow: { s: 1.45, back: '#17181c', chest: '#1b1c21', neck: '#17181d', head: '#15161a', wing: '#1c1d23', bar: '#131418', tip: '#101114', tail: '#131418', beak: '#1a1a1c', leg: '#1d1d1f', walk: 0.55, speed: 8, beat: 4.2, call: 'caw', every: [9, 24], shy: 7, many: 0.05 },
  sparrow: { s: 0.52, back: '#8a6a4a', chest: '#c9bba6', neck: '#a58a68', head: '#7a5c42', wing: '#7d5f42', bar: '#d8ccb8', tip: '#4a3a2c', tail: '#5a4632', beak: '#3a322a', leg: '#a8806a', walk: 0.5, speed: 7.5, beat: 13, call: 'chirp', every: [4, 11], shy: 3.4, many: 0.18 },
};
const shapes = {};
/** The body (looking along +z, feet at y = 0) and one wing, spread along +x from its shoulder. */
function build(k) {
  if (shapes[k]) return shapes[k]; const K = KINDS[k], B = new Batch(0, true), ball = (c, x, y, z, a, b, d, rx = 0) => B.dye(c).add(new THREE.SphereGeometry(1, 12, 9), at(x, y, z, 0, rx).multiply(_b.makeScale(a, b, d)));
  ball(K.back, 0, 0.135, -0.005, 0.056, 0.056, 0.118, -0.3); ball(K.chest, 0, 0.142, 0.055, 0.05, 0.055, 0.062, -0.2); ball(K.neck, 0, 0.19, 0.086, 0.032, 0.05, 0.034, 0.35); ball(K.head, 0, 0.235, 0.108, 0.025, 0.026, 0.031);
  B.dye(K.beak).rod(0.008, 0.002, 0.034, at(0, 0.231, 0.148, 0, PI / 2 + 0.15), { seg: 5 }); for (const s of [-1, 1]) { B.dye('#1a0f08').add(new THREE.SphereGeometry(0.0052, 5, 4), at(s * 0.022, 0.241, 0.119)); B.dye(K.leg).rod(0.0045, 0.0045, 0.075, at(s * 0.022, 0.042, 0.012), { seg: 4 }).box(0.016, 0.006, 0.045, at(s * 0.022, 0.003, 0.022)); }
  B.dye(K.tail).box(0.052, 0.008, 0.12, at(0, 0.118, -0.155, 0, 0.12)); B.dye(K.bar).box(0.05, 0.009, 0.022, at(0, 0.111, -0.212, 0, 0.12));
  const g = new THREE.BufferGeometry(), P = [], C = [], I = [], nu = 5, nv = 3, c = new THREE.Color(), col = [K.wing, K.bar, K.tip].map(q => new THREE.Color(q)); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, chord = 0.125 * (1 - Math.pow(u, 2.6) * 0.86), sweep = -0.05 * u * u - 0.02 * u; P.push(u * 0.29, 0.02 * Math.sin(u * PI) * (1 - v * 0.6), 0.055 + sweep - chord * v); c.copy(u > 0.72 ? col[2] : v > 0.6 && u < 0.6 ? col[1] : col[0]).multiplyScalar(0.9 + 0.2 * ((i + j) % 2)); C.push(c.r, c.g, c.b); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); const h = g.clone(), X = h.attributes.position; for (let i = 0; i < X.count; i++) X.setX(i, -X.getX(i)); h.index.array.reverse(); h.computeVertexNormals();
  return (shapes[k] = { body: B.mesh(null, { userData: {} })[0].geometry, right: g, left: h });
}

/** A number of birds of one kind. low: [[x, z, radius, y?]] places on the ground, high: [[ax, ay, az, bx, by, bz]] ridges, walls and wires. */
export class Flock {
  constructor(W, kind, n, low, high) {
    this.K = KINDS[kind]; this.kind = kind; this.low = low; this.high = high; const G = build(kind), M = (W.plain ||= {}), body = M.bird ||= W.share(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }), { name: 'bird' })), wing = M.birdwing ||= W.share(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }), { name: 'birdwing' }));
    if (lite || game.quality?.name === 'low') n = Math.ceil(n * 0.55); this.n = n; const I = (g, m) => { const q = new THREE.InstancedMesh(g, m, n); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.userData.keep = true; q.userData.moves = true; W.put(q); return q; }; this.m = [I(G.body, body), I(G.right, wing), I(G.left, wing)];
    this.list = []; for (let i = 0; i < n; i++) { const b = { i, p: v3(), v: v3(), yaw: rand(TAU), pitch: 0, roll: 0, s: this.K.s * rand(0.92, 1.08), flap: rand(9), open: 0, mode: 'walk', t: rand(2), peck: 0, fear: 0, wait: -1, spot: null }; this._land(b, this._pick(b, !low.length || Math.random() < 0.25)); this.list.push(b); } this.callT = rand(3, 8); this.busy = 0; W.flocks.push(this); this.step(0.016);
  }
  /** For one picture: is any of them to be seen? */
  show(test) { const on = !test || this.list.some(b => test.ball(b.p.x, b.p.y + 0.12, b.p.z, 0.42 * b.s)); for (const m of this.m) m.visible = on; }
  /** Somewhere to stand, away from a danger. */
  _pick(b, up, from) {
    let best = null, score = -1e9; for (let i = 0; i < 6; i++) { let x, y, z, spot; const L = up && this.high.length ? this.high : this.low.length ? this.low : this.high; spot = L[(Math.random() * L.length) | 0]; if (L === this.high) { const t = Math.random(); x = spot[0] + (spot[3] - spot[0]) * t; y = spot[1] + (spot[4] - spot[1]) * t; z = spot[2] + (spot[5] - spot[2]) * t; } else { const a = rand(TAU), r = Math.sqrt(Math.random()) * spot[2]; x = spot[0] + Math.cos(a) * r; z = spot[1] + Math.sin(a) * r; y = spot[3] ?? 0; } const d = from ? Math.hypot(x - from.x, z - from.z) : 0, own = Math.hypot(x - b.p.x, z - b.p.z), s = Math.min(d, 24) - own * 0.12 + rand(6) - (this.list || []).reduce((q, o) => q + (o !== b && o.to && o.to.distanceToSquared(_a.set(x, y, z)) < 0.12 ? 9 : 0), 0); if (s > score) { score = s; best = { x, y, z, high: L === this.high, spot }; } }
    const h = game.phys.ray(_a.set(best.x, best.y + 0.9, best.z), DOWN, best.high ? 1.8 : 6, GROUP.staticOnly); if (h && !best.spot[6]) best.y = h.point.y; return best;
  }
  _land(b, q) { b.p.set(q.x, q.y, q.z); b.to = b.p.clone(); b.perch = q; b.mode = 'walk'; b.t = rand(0.3, 1.5); b.pitch = b.roll = 0; }
  _fly(b, from, up) {
    const q = this._pick(b, up, from), A = b.p.clone(), B = v3(q.x, q.y, q.z), away = _d.set(from ? A.x - from.x : rand(-1, 1), 0, from ? A.z - from.z : rand(-1, 1)).normalize().clone(), l = A.distanceTo(B), top = Math.max(A.y, B.y) + 2.5 + Math.min(7, l * 0.22) + rand(2), side = v3(-away.z, 0, away.x).multiplyScalar(rand(-7, 7));
    b.path = [A, A.clone().addScaledVector(away, 3.5 + l * 0.12).setY(Math.min(A.y + 4.5, top)), B.clone().lerp(A, 0.35).add(side).setY(top), B]; b.dur = Math.max(1.1, (l + 7) / this.K.speed); b.t = 0; b.mode = 'fly'; b.perch = q; b.to = B; b.wait = -1; if (game.time - this.busy > 0.09) { this.busy = game.time; game.audio?.play('flap', { gain: 0.42 * this.K.s, pos: A, ref: 4, rate: rand(0.9, 1.15) * (this.K.s > 1.2 ? 0.75 : this.K.s < 0.7 ? 1.4 : 1) }); }
  }
  /** Something bangs or runs: those within r go up, and take their neighbours with them. */
  scare(p, r) { for (const b of this.list) { const d = Math.hypot(b.p.x - p.x, (b.p.y - p.y) * 0.6, b.p.z - p.z); if (d > r) continue; b.fear = Math.max(b.fear, rand(9, 19)); if (b.mode === 'walk' && b.wait < 0) { b.wait = rand(0.02, 0.28) + d * 0.004; b.from = { x: p.x, z: p.z }; } } }
  step(dt) {
    const K = this.K, me = game.player, fast = me?.pos && !me.dead ? Math.hypot(me.vel.x, me.vel.z) : 0, N = game.npcs?.list || []; let k = 0; this.lookT = (this.lookT || 0) - dt; const look = this.lookT <= 0; if (look) this.lookT = 0.18;
    for (const b of this.list) {
      b.fear = Math.max(0, b.fear - dt); if (b.mode === 'walk') {
        if (look && b.wait < 0 && me?.pos) { const d = Math.hypot(b.p.x - me.pos.x, b.p.z - me.pos.z), near = Math.abs(b.p.y - me.pos.y) < 3 ? K.shy * (fast > 5.5 ? 2.1 : fast > 1 ? 1.15 : 0.6) : 0; let who = d < near ? me.pos : null; if (!who) for (const n of N) if (!n.gone && !n.dead && Math.abs(n.pos.y - b.p.y) < 2 && Math.hypot(b.p.x - n.pos.x, b.p.z - n.pos.z) < 0.75) { who = n.pos; break; } if (who) { b.wait = rand(0, 0.12); b.from = { x: who.x, z: who.z }; b.fear = Math.max(b.fear, rand(2, 6)); for (const o of this.list) if (o !== b && o.mode === 'walk' && o.wait < 0 && o.p.distanceToSquared(b.p) < 5 && Math.random() < 0.75) { o.wait = rand(0.08, 0.45); o.from = b.from; } } }
        if (b.wait >= 0 && (b.wait -= dt) < 0) { this._fly(b, b.from, b.fear > 7 || Math.random() < 0.45); }
        else { b.t -= dt; if (b.t <= 0) { const high = b.perch.high; if (!high && b.fear < 6 && Math.random() < K.many * 0.12) { this._fly(b, null, Math.random() < 0.3); } else if (high && b.fear <= 0 && this.low.length && Math.random() < 0.3) this._fly(b, null, false); else if (!high && Math.random() < 0.55) { const s = b.perch.spot, a = rand(TAU), r = Math.sqrt(Math.random()) * s[2]; b.go = v3(s[0] + Math.cos(a) * r, b.p.y, s[1] + Math.sin(a) * r); const L = b.go.distanceTo(b.p); if (L > 1.6) b.go.lerp(b.p, 1 - 1.6 / L); const h = game.phys.ray(_a.set(b.go.x, b.p.y + 0.6, b.go.z), DOWN, 1.4, GROUP.staticOnly); if (!h || Math.abs(h.point.y - b.p.y) > 0.16) b.go = null; else b.go.y = h.point.y; b.t = 5; } else { b.peck = !high && Math.random() < 0.75 ? 1 + ((Math.random() * 4) | 0) : 0; b.turn = rand(-1.4, 1.4); b.t = rand(0.5, high ? 4 : 1.8); } }
          if (b.go) { _d.subVectors(b.go, b.p); const l = Math.hypot(_d.x, _d.z), v = K.walk * dt; if (l < v * 1.5) { b.p.copy(b.go); b.go = null; b.t = rand(0.1, 0.7); } else { const y = Math.atan2(_d.x, _d.z); b.yaw += clamp(Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw)), -7 * dt, 7 * dt); b.p.addScaledVector(_d, v / l); b.step = (b.step || 0) + dt * 9; b.pitch = Math.sin(b.step) * 0.07; } }
          else { if (b.turn) { const q = clamp(b.turn, -5 * dt, 5 * dt); b.yaw += q; b.turn -= q; if (Math.abs(b.turn) < 0.02) b.turn = 0; } if (b.peck > 0) { b.pk = (b.pk || 0) + dt * 5.5; b.pitch = Math.max(0, Math.sin(b.pk * PI)) * 0.85; if (b.pk >= 1) { b.pk = 0; b.peck--; } } else b.pitch *= Math.exp(-9 * dt); } b.roll = 0; } b.open = Math.max(0, b.open - dt * 6);
      }
      if (b.mode === 'fly') {
        b.t += dt / b.dur; const t = Math.min(1, b.t), e = t < 0.2 ? t * (0.55 + t * 2.25) : t, [A, B, C, D] = b.path, u = 1 - e; _p.set(0, 0, 0).addScaledVector(A, u * u * u).addScaledVector(B, 3 * u * u * e).addScaledVector(C, 3 * u * e * e).addScaledVector(D, e * e * e); _d.subVectors(_p, b.p); const l = _d.length(); if (l > 1e-4) { const y = Math.atan2(_d.x, _d.z), dy = Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw)), go = clamp(dy, -8 * dt, 8 * dt); b.yaw += go; b.roll += (clamp(-go / Math.max(dt, 1e-3) * 0.35, -0.9, 0.9) - b.roll) * Math.min(1, dt * 6); b.pitch += (clamp(-Math.asin(clamp(_d.y / l, -1, 1)) * 0.8 - (t > 0.88 ? 0.8 : 0), -1.1, 0.9) - b.pitch) * Math.min(1, dt * 7); } b.p.copy(_p); b.open = Math.min(1, b.open + dt * 9);
        const glide = t > 0.4 && t < 0.86 && Math.sin(b.t * 13 + b.i * 2.1) > 0.35; b.beat = (b.beat ?? 1) + ((glide ? 0.12 : t < 0.25 || t > 0.86 ? 1.15 : 0.8) - (b.beat ?? 1)) * Math.min(1, dt * 7); b.flap += dt * K.beat * TAU * (t < 0.2 ? 1.2 : 1); if (b.t >= 1) { this._land(b, b.perch); b.step = 0; if (b.fear > 0) b.t = rand(1, 4); }
      }
      // body and wings
      _e.set(b.pitch, b.yaw, b.roll); _q.setFromEuler(_e); _m.compose(b.p, _q, _s.setScalar(b.s)); this.m[0].setMatrixAt(k, _m); const o = b.open, w = Math.sin(b.flap) * 0.95 * (b.beat ?? 1) * o;
      for (const s of [1, -1]) { _e.set(-(1 - o) * 0.2, s * (1 - o) * 1.42, s * ((1 - o) * -0.12 + w + 0.12 * o), 'YZX'); _w.makeRotationFromEuler(_e); _w.setPosition(s * (0.03 + 0.021 * (1 - o)), 0.162 + 0.006 * (1 - o), 0.012 + (1 - o) * 0.03); if (o < 1) _w.multiply(_b.makeScale(1 - (1 - o) * 0.28, 1, 1 - (1 - o) * 0.45)); this.m[s > 0 ? 1 : 2].setMatrixAt(k, _b.multiplyMatrices(_m, _w)); } _e.order = 'YXZ'; k++;
    }
    for (const q of this.m) q.instanceMatrix.needsUpdate = true; if ((this.callT -= dt) < 0) { this.callT = rand(...K.every); const L = this.list.filter(b => b.mode === 'walk' && b.fear < 3); if (L.length) game.audio?.play(K.call, { gain: 0.5, pos: L[(Math.random() * L.length) | 0].p, ref: K.s > 1.2 ? 9 : 5, rate: rand(0.92, 1.08) }); }
  }
}
