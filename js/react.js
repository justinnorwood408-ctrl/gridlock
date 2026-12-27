// Body language: what a person does with his hands, his weight and his feet when something happens to him, and when nothing does.
// rig.js can put a hand anywhere on the body; this file decides where, when and for how long.
import { THREE, game, clamp, lerp, damp, rand, pick, v3, wrapAngle, smoothstep } from './core.js';
import { map } from './world.js';
import { bob } from './bob.js';

const _a = v3(), _b = v3(), _q = new THREE.Quaternion(), LR = ['L', 'R'], sgn = k => (k === 'L' ? 1 : -1);
// how wide the trunk is and how far its front stands out, every 10 cm from 0.8 to 1.5 m (with clothes on)
const WIDE = [0.18, 0.193, 0.194, 0.193, 0.192, 0.194, 0.173, 0.145], DEEP = [0.157, 0.19, 0.212, 0.212, 0.196, 0.186, 0.155, 0.098], look = (T, y) => { const f = clamp((y - 0.8) * 10, 0, 6.999), i = f | 0; return lerp(T[i], T[i + 1], f - i); };
/** A hand laid flat on a point s, palm facing n, fingers along f; everything as it is on the resting body, moving with bone b. */
const flat = (b, s, f, n, o = {}) => { const F = v3(...f).normalize(), N = v3(...n); N.addScaledVector(F, -N.dot(F)).normalize(); return { b, p: v3(...s).addScaledVector(F, -0.082).addScaledVector(N, -0.03), f: F, n: N, curl: 0.22, thumb: 0.2, out: 0.09, up: b === 'head' || b === 'neck2' ? clamp((s[1] - 1.36) * 2.4, 0, 1) : s[1] > 1.5 ? 1 : 0, ...o }; };
const both = f => ({ L: f('L', 1), R: f('R', -1) });

/** Places hands can go. Left is +x, front is +z, sizes in metres on the resting body. */
const AT = {
  cross: { L: flat('chest', [-0.1, 1.2, 0.235], [-0.93, 0.22, -0.3], [0.1, 0, -1], { pole: [0.75, -0.6, 0.25], curl: 0.35 }), R: flat('chest', [0.115, 1.165, 0.205], [0.93, 0.1, -0.35], [-0.1, 0.1, -1], { pole: [-0.75, -0.6, 0.25], curl: 0.45 }) },
  hips: both((k, s) => flat('root', [s * 0.178, 1.035, 0.035], [-s * 0.3, -0.5, 0.82], [-s, 0.1, -0.2], { pole: [s, -0.1, -0.5], curl: 0.42 })),
  scratch: both((k, s) => flat('head', [s * 0.05, 1.735, -0.05], [-s * 0.55, 0.1, -0.83], [-s * 0.5, -0.86, -0.1], { pole: [s, -0.05, 0.35], curl: 0.55, wag: [0.012, 0.003, 0.016], hz: 15 })),
  nape: both((k, s) => flat('neck2', [s * 0.03, 1.56, -0.075], [-s * 0.95, 0.1, -0.1], [0, 0.1, 1], { pole: [s, 0.25, 0.3], curl: 0.35, wag: [0.02, 0.006, 0], hz: 8 })),
  chin: { R: flat('head', [-0.004, 1.522, 0.15], [0.45, 0.72, -0.3], [0.2, 0.6, -0.75], { pole: [-0.35, -1, 0.3], curl: 0.72 }), L: flat('chest', [-0.09, 1.135, 0.215], [-0.96, 0.08, -0.15], [0, 0.35, -1], { pole: [0.7, -0.7, 0.1], curl: 0.4 }) },
  watch: { L: flat('chest', [-0.03, 1.31, 0.33], [-0.92, 0.12, 0.05], [0.05, -0.75, -0.55], { pole: [0.85, -0.55, 0.1], curl: 0.6 }), R: flat('chest', [0.035, 1.27, 0.33], [0.75, 0.55, -0.05], [0.1, 0.1, -1], { pole: [-0.7, -0.75, 0], curl: 0.45, late: 0.35 }) },
  brow: both((k, s) => flat('head', [s * 0.01, 1.705, 0.135], [-s * 0.96, 0.2, -0.1], [0, 0.05, -1], { pole: [s, -0.1, 0.4], curl: 0.3, wag: [0.045, 0.004, 0], hz: 5.2 })),
  rub: both((k, s) => flat('chest', [s * 0.004, 1.2, 0.3], [-s * 0.18, 0.42, 0.88], [-s, 0, -0.1], { pole: [s * 0.7, -0.75, -0.1], curl: 0.15, wag: [0, 0.012 * s, 0.03 * s], hz: 13 })),
  blow: both((k, s) => flat('head', [s * 0.02, 1.565, 0.2], [-s * 0.42, 0.86, 0.05], [-s * 0.5, 0, -0.85], { pole: [s * 0.55, -0.85, 0.2], curl: 0.5 })),
  phone: { R: flat('chest', [-0.035, 1.27, 0.33], [0.1, 0.78, 0.5], [0.16, 0.5, -0.82], { pole: [-0.5, -0.9, 0], curl: 0.5, thumb: 0.5 }), L: null },
  typing: { R: flat('chest', [-0.03, 1.25, 0.32], [0.1, 0.78, 0.5], [0.16, 0.5, -0.82], { pole: [-0.5, -0.9, 0], curl: 0.5, thumb: 0.5 }), L: flat('chest', [0.045, 1.25, 0.335], [-0.3, 0.74, 0.5], [-0.35, 0.45, -0.75], { pole: [0.5, -0.9, 0], curl: 0.5, thumb: 0.6, wag: [0.006, 0.006, 0], hz: 9 }) },
  stretch: both((k, s) => flat('chest', [s * 0.05, 2.0, -0.02], [-s * 0.6, 0.75, 0], [0, 0.75, 0.6], { pole: [s, 0.25, -0.35], curl: 0.35, out: 0.2 })),
  talk: both((k, s) => flat('chest', [s * 0.2, 1.17, 0.35], [s * 0.18, 0.3, 0.93], [-s * 0.45, 0.85, -0.2], { pole: [s * 0.55, -0.85, -0.2], curl: 0.22, wag: [0.02, 0.05, 0.03], hz: 5.6 })),
  shrug: both((k, s) => flat('chest', [s * 0.33, 1.2, 0.27], [s * 0.62, 0.2, 0.75], [s * 0.1, 0.95, 0.1], { pole: [s * 0.35, -0.9, -0.2], curl: 0.15 })),
  gasp: both((k, s) => flat('head', [s * 0.018, 1.575, 0.155], [-s * 0.4, 0.9, -0.1], [-s * 0.12, 0, -1], { pole: [s * 0.65, -0.75, 0.2], curl: 0.2 })),
  hold: both((k, s) => flat('head', [s * 0.07, 1.7, 0.06], [-s * 0.25, 0.75, -0.6], [-s * 0.85, -0.3, -0.35], { pole: [s, -0.1, 0.45], curl: 0.3 })),
  ears: both((k, s) => flat('head', [s * 0.088, 1.625, 0.02], [s * 0.05, 0.86, -0.5], [-s, 0, -0.1], { pole: [s, -0.35, 0.35], curl: 0.2 })),
  shield: both((k, s) => flat('head', [s * 0.05, 1.67 + (s > 0 ? 0.05 : -0.01), 0.27 - (s > 0 ? 0 : 0.04)], [-s * 0.55, 0.8, 0.1], [s * 0.1, 0.1, 1], { pole: [s * 0.7, -0.65, 0.4], curl: 0.15, out: 0.02 })),
  balance: both((k, s) => flat('chest', [s * 0.62, 1.32, 0.16], [s * 0.85, 0.1, 0.5], [0, -1, 0.1], { pole: [s * 0.3, -0.75, -0.5], curl: 0.12, wag: [0.02, 0.07 * s, 0.03], hz: 9 })),
  dust: both((k, s) => flat('root', [s * 0.13, 0.9, 0.2], [s * 0.1, -0.9, 0.35], [-s * 0.15, 0, -1], { pole: [s * 0.75, -0.2, -0.6], curl: 0.15, wag: [0.012, 0.09, 0.012], hz: 8.5 })),
  knee: both((k, s) => flat('hip' + k, [s * 0.115, 0.62, 0.14], [-s * 0.15, -0.95, 0.1], [0, -0.1, -1], { pole: [s * 0.8, 0.1, -0.5], curl: 0.35 })),
  pin: { L: flat('chest', [0.03, 1.2, 0.3], [-0.75, 0.35, 0.45], [-0.25, 0.75, -0.5], { pole: [0.7, -0.75, 0], curl: 0.62, thumb: 0.5 }) },
  cock: { L: flat('chest', [0.36, 1.66, -0.2], [0.05, 0.8, -0.6], [-0.25, 0.55, 0.8], { pole: [1, 0.1, -0.15], curl: 0.62, thumb: 0.5 }) },
  down: { L: flat('chest', [0.13, 1.14, 0.44], [-0.35, -0.5, 0.8], [-0.35, -0.8, -0.4], { pole: [0.9, -0.3, -0.2], curl: 0.25 }) },
  lob: { L: flat('chest', [0.1, 1.5, 0.56], [-0.1, 0.12, 1], [-0.1, -1, 0.1], { pole: [0.8, 0.2, 0.1], curl: 0.2 }) },
  cradle: both((k, s) => flat('chest', [-s * 0.03, 1.13, 0.225], [-s * 0.95, 0.12, 0.05], [0, 0.1, -1], { pole: [s * 0.45, -0.95, 0.05], curl: 0.4 })),
};
/** Pressing on a wound in the trunk: the palm lies on the clothes right over it. */
function onTrunk(b, at, k) {
  const s = sgn(k), y = clamp(at.y, 0.92, 1.46), a = look(WIDE, y), d = look(DEEP, y) - 0.02, t = clamp(Math.atan2(at.x / a, Math.max(at.z, 0.03) / 0.16), -1.25, 1.25), n = [-Math.sin(t) / a, 0, -Math.cos(t) / d];
  const S = [a * Math.sin(t), y, 0.02 + d * Math.cos(t)], f = [-s * Math.cos(t), S[0] * s > 0.1 ? 0.5 : 0.16, s * Math.sin(t) * d / a]; return flat(b === 'head' ? 'chest' : b, S, f, n, { pole: [s * 0.8, -0.55, S[0] * s > 0 ? -0.35 : 0.2], curl: 0.3, quick: 1 });
}
/** Holding an arm that was hit: s is the hurt side, u how far down it. */
function onArm(n, bone, at) {
  const r = n.rig.M.rest, s = bone.slice(-1), g = sgn(s), up = bone.startsWith('shoulder'), A = r[up ? 'shoulder' + s : 'elbow' + s].p, B = r[up ? 'elbow' + s : 'wrist' + s].p, d = _a.subVectors(B, A), l = d.length(); d.divideScalar(l); const u = clamp(_b.copy(at).sub(A).dot(d), 0.09, l - 0.06), c = _b.copy(A).addScaledVector(d, u);
  return flat(up ? 'shoulder' + s : 'elbow' + s, [c.x, c.y, c.z + (up ? 0.088 : 0.066)], [g * 0.84, 0.5, -0.2], [-g * 0.16, 0, -1], { pole: [-g * 0.6, -0.8, 0.25], curl: 0.62, thumb: 0.5, quick: 1 });
}

/** Gestures for when nothing is going on: [name, shortest, longest, how often]. `one`: a single hand, picked at random. */
const IDLE = [['cross', 6, 15, 3], ['hips', 5, 11, 2.4], ['scratch', 1.3, 2.2, 1.3], ['nape', 1.6, 2.8, 1], ['chin', 4, 8, 1.2], ['watch', 1.7, 2.6, 0.9], ['brow', 0.9, 1.4, 0.8], ['typing', 7, 18, 2.2], ['stretch', 1.8, 2.6, 0.5], ['shrug', 0.9, 1.3, 0.4]], COLD = [['rub', 2.4, 4.5, 4], ['blow', 1.8, 2.8, 2.6], ['cross', 6, 14, 3], ['ears', 1.6, 2.6, 0.8]], GUARD = [['brow', 0.9, 1.4, 1], ['scratch', 1.3, 2, 0.8], ['watch', 1.6, 2.4, 0.7], ['nape', 1.5, 2.5, 0.8]], ONE = new Set(['scratch', 'nape', 'brow', 'phone']);
const draw = L => { let s = 0; for (const g of L) s += g[3]; let r = Math.random() * s; for (const g of L) if ((r -= g[3]) <= 0) return g; return L[0]; };

export class Act {
  constructor(n) {
    this.n = n; this.hand = { L: { w: 0, on: null, t: 0 }, R: { w: 0, on: null, t: 0 } }; this.limp = { L: 0, R: 0 }; this.weak = { L: 0, R: 0 }; this.press = null; this.stag = v3(); this.stagT = 0; this.stagD = 1; this.duckT = 0; this.duck = 0; this.shieldT = 0; this.earsT = 0; this.gaspT = 0; this.balT = 0; this.dazeT = 0; this.dustT = 0; this.dip = 0; this.tense = 0; this.hunch = 0;
    this.side = Math.random() < 0.5 ? -1 : 1; this.shift = 0; this.sideT = rand(1.5, 6); this.g = null; this.gT = rand(2, 10); this.gW = 0; this.stand = n.pos.clone(); this.standYaw = n.yaw; this.sup = 0; this.t = rand(20); this.lookT = 0; this.scanY = 0; this.scanT = 0; this.shoveT = 0;
    // everybody walks and stands a little differently
    n.rig.gait = { wide: rand(0.9, 1.14), arm: rand(0.75, 1.3), lean: rand(-0.03, 0.055), bounce: rand(0.75, 1.35), toe: rand(-0.03, 0.14), roll: rand(0.75, 1.5), step: rand(0.93, 1.07) };
  }
  /** How fast he can still go. */
  get pace() { return (this.n.slow || 1) - 0.5 * Math.max(this.limp.L, this.limp.R) - (this.dazeT > 0 ? 0.35 : 0) - (this.press ? 0.12 : 0); }
  /** How far his aim is off, on top of everything else. */
  get shaky() { return this.sup * 1.1 + (this.press ? 0.35 : 0) + (this.weak.R > 0 || this.weak.L > 0 ? 0.8 : 0) + Math.max(this.limp.L, this.limp.R) * 0.3; }
  /** Off balance: pushed along a direction for a moment. */
  push(x, z, speed, time) { const l = Math.hypot(x, z); if (l < 0.01) return; if (this.stagT > 0 && speed < this.stag.length() * this.stagT / this.stagD) return; this.stag.set(x / l * speed, 0, z / l * speed); this.stagT = this.stagD = time; }

  // ---- things that happen to him
  /** Hit, and still on his feet. */
  hit(n, o, V) {
    const P = this.n, dmg = Math.min(n, 60), k = clamp(dmg / 30, 0.25, 1.7), { dir, bone = 'chest', part } = o; this.tense = 1; P.waveT = -99; this.g = null; this.gT = rand(5, 12); this.duckT = 0;
    if (dir) this.push(dir.x, dir.z, 0.7 + 1.15 * k + (o.kind === 'melee' || o.kind === 'crush' ? 0.7 : 0), 0.26 + 0.2 * k); if (o.kind !== 'bullet' && o.kind !== 'melee') return; const R = P.rig, at = V?.at || this._rest(o.point, bone), hold = V ? 9 : rand(2.6, 4.6) * clamp(k, 0.7, 1.4), armed = P.armed;
    if (/^(hip|knee|ankle)/.test(bone)) { const s = bone.slice(-1); this.limp[s] = Math.min(1, this.limp[s] + 0.45 + 0.4 * k); this.dip = 1; if (P.pos.y < 1e3) this.press = { t: hold, L: !armed || s === 'L' ? AT.knee.L : null, R: !armed && s === 'R' ? AT.knee.R : null, low: 1 }; if (!armed) this.press[s === 'L' ? 'R' : 'L'] = null; }
    else if (/^(shoulder|elbow|wrist)/.test(bone)) { const s = bone.slice(-1), other = s === 'L' ? 'R' : 'L'; this.weak[s] = rand(5, 9); if (armed && Math.random() < (s === 'R' ? 0.5 : 0.22) * clamp(k, 0.5, 1.4)) this._drop(dir); const h = { t: hold }; h[other] = P.armed && other === 'R' ? null : onArm(P, bone.replace('wrist', 'elbow'), at); h[s] = P.armed ? null : AT.cradle[s]; this.press = h; }
    else if (part === 'head') { const s = at.x > 0 ? 'L' : 'R', q = P.armed ? 'L' : s; this.press = { t: hold, [q]: AT.hold[q] }; this.dazeT = Math.max(this.dazeT, 1.2); }
    else { const s = P.armed ? 'L' : at.x > 0.03 ? (Math.random() < 0.7 ? 'L' : 'R') : at.x < -0.03 ? (Math.random() < 0.7 ? 'R' : 'L') : pick(LR), h = { t: hold, low: at.y < 1.24 ? 1 : 0.35 }; h[s] = onTrunk(bone === 'root' ? 'spine1' : at.y < 1.2 ? 'spine2' : 'chest', at, s); if (!P.armed && (k > 0.9 || V)) { const q = s === 'L' ? 'R' : 'L', u = at.clone(); u.y -= 0.035; h[q] = onTrunk(at.y < 1.2 ? 'spine2' : 'chest', u, q); h[q].p.addScaledVector(h[q].n, -0.022); h[q].late = 0.14; } this.press = h; }
    if (R.lod === 2) return; for (const q of LR) if (this.press[q]) this.hand[q].fast = 1;
  }
  _rest(p, bone) { const R = this.n.rig, r = R.M.rest[bone] ? bone : 'chest'; if (!p) return v3(rand(-0.08, 0.08), 1.2, 0.1); return v3().copy(p).sub(R.root.position).applyQuaternion(_q.copy(R.root.quaternion).invert()).sub(R.P[r]).applyQuaternion(_q.copy(R.R[r]).invert()).add(R.M.rest[r].p); }
  /** The gun flies out of a hand that was hit. */
  _drop(dir) { const P = this.n; if (!P.armed || P.kind === 'me') return; P.dropGun(dir); P.armed = false; P.aim = 0; P.burst = 0; if (!P.isBob || P.mode !== 'fight') return; if (!P.wave && !P.quitOnce && Math.random() < 0.55) { P.quitOnce = true; P.quitT = 0.7; } else P.fists = true; }
  /** A bullet goes past his head. */
  near(k, from) { const P = this.n; this.tense = Math.min(1, this.tense + 0.4); this.sup = Math.min(1, this.sup + 0.1 + 0.22 * k); if (game.time - (this.nearAt ?? -9) < 0.5) return; this.nearAt = game.time; P.waveT = -99; this.duckT = 0.22 + 0.4 * k; this.g = null; this.gT = Math.max(this.gT, 4); if (k > 0.45 && !P.armed && P.mode !== 'beg') this.shieldT = Math.max(this.shieldT, 0.35 + 0.3 * k); if (P.kind === 'dummy' || P.mode === 'calm') this._lookBack(from); }
  _lookBack(p) { const P = this.n; if (!p) return; P.lookPoint(p); this.lookT = game.time + 2.5; }
  /** A blast too far away to knock him down. k: 1 close, 0 far. */
  blast(p, k) { const P = this.n; this.tense = 1; P.waveT = -99; this.g = null; this.gT = 6; this.push(P.pos.x - p.x, P.pos.z - p.z, 0.6 + 2.4 * k, 0.35 + 0.35 * k); this.duckT = 0.5 + 0.6 * k; this.shieldT = 0.45 + 0.6 * k; if (k > 0.35 && Math.random() < 0.7) this.earsT = this.shieldT + rand(1, 2.2); P.rig.flinch(P.toBody(_a.subVectors(P.pos, p).setY(0).normalize(), _b), 0.5 + 1.4 * k); this.sup = 1; this._lookBack(p); }
  /** Somebody walks or runs into him. */
  shove(x, z, sp, by) {
    const P = this.n; if (this.shoveT > 0) return; this.shoveT = sp > 4 ? 0.7 : 0.4; const s = (Math.random() < 0.5 ? 1 : -1) * (sp > 4 ? 0.35 : 0.9); this.push(x - z * s, z + x * s, clamp(0.5 + sp * 0.42, 0.9, 3.1), sp > 4 ? 0.6 : 0.36); this.g = null; this.gT = Math.max(this.gT, 3); if (sp > 3.4) { this.balT = 0.75; this.tense = Math.max(this.tense, 0.5); P.rig.flinch(P.toBody(_a.set(x, 0, z), _b), clamp(sp * 0.22, 0.5, 1.5)); game.audio?.play('body', { gain: 0.3, pos: P.pos, ref: 4 }); } if (by && P.mode !== 'fight') this._lookBack(by.eyePos(_a));
  }
  /** He sees something terrible. */
  shock() { this.gaspT = rand(1.2, 2.4); this.g = null; this.gT = 6; this.tense = Math.max(this.tense, 0.8); }
  /** Back on his feet after lying down. */
  rose() { this.dazeT = rand(1.2, 2.4); if (this.n.mode !== 'fight' && Math.random() < 0.6) this.dustT = this.dazeT + rand(1, 1.8); this.sup = 0; }

  // ---- 60 times a second: where his feet go. Returns true while he has no say in it.
  step(dt) {
    const n = this.n; this.t += dt; this.shoveT -= dt; this.sup = Math.max(0, this.sup - dt * 0.42); this.tense = Math.max(0, this.tense - dt * (n.mode === 'fight' ? 0.05 : 0.12)); for (const k of LR) { this.limp[k] = Math.max(0, this.limp[k] - dt * 0.028); this.weak[k] -= dt; } if (this.press && (this.press.t -= dt) <= 0) this.press = null;
    if (n.quitT > 0 && (n.quitT -= dt) <= 0 && !n.dead && !n.rag) bob.quit(n);
    if (this.stagT > 0) { this.stagT -= dt; const u = clamp(this.stagT / this.stagD, 0, 1), k = u * (2 - u); n.wish.set(this.stag.x * k, 0, this.stag.z * k); if (n.grounded) { n.vel.x = lerp(n.vel.x, n.wish.x, 0.35); n.vel.z = lerp(n.vel.z, n.wish.z, 0.35); } return true; }
    if (n.kind === 'dummy') { const dx = this.stand.x - n.pos.x, dz = this.stand.z - n.pos.z, d = Math.hypot(dx, dz); if (d > 6 || Math.abs(this.stand.y - n.pos.y) > 0.6) this.stand.copy(n.pos); else if (d > (this.back ? 0.06 : 0.3) && !this.press && n.up <= 0) { this.back = true; const s = Math.min(1.15, d * 2.2); n.wish.set(dx / d * s, 0, dz / d * s); this.backT = (this.backT || 0) + dt; if (this.backT > 6) { this.stand.copy(n.pos); this.backT = 0; } } else { this.back = false; this.backT = 0; n.face = this.standYaw; } }
    return false;
  }

  // ---- once per picture
  /** What is he doing with his hands right now? */
  _want(sp, dt) {
    const n = this.n, h = this.now ||= {}; h.L = h.R = null; if (n.rag || n.tk || n.up > 0.15 || n.kneeling || n.kind === 'me') return h; const S = n.tac?.toss; if (S) { h.L = lob(S); return h; } const a = n.armed, put = (S, only) => { if (!S) return; for (const k of LR) if (!h[k] && S[k] && !(a && k === 'R') && (!only || only === k)) h[k] = S[k]; };
    if (n.reloadT > 0 && a) return h; if (this.shieldT > 0) put(AT.shield); if (this.press) { if (this.press.L && !h.L) h.L = this.press.L; if (this.press.R && !h.R && !a) h.R = this.press.R; if (h.L || h.R) return h; } if (this.earsT > 0 && this.shieldT <= 0) put(AT.ears); if (this.balT > 0 || (this.stagT > 0.12 && this.stag.length() > 1.7)) put(AT.balance); if (n.begging || n.fists || n.state === 'cower' || n.waveT > game.time - 2) return h; if (this.gaspT > 0) put(AT.gasp); if (this.dazeT > 0 && sp < 1.5) put(AT.hold, this.side > 0 ? 'L' : 'R'); else if (this.dustT > 0 && sp < 0.5) put(AT.dust); if (h.L || h.R) return h;
    if (n.said && n.mode === 'calm' && sp < 1.9) { put(AT.talk, this.talkBoth ? undefined : this.side > 0 ? 'L' : 'R'); return h; } this.talkBoth = Math.random() < 0.5; if (sp > 0.35 || n.state === 'fight' || n.target) { if (this.g?.[0] !== 'typing' || sp > 1.9) this.g = null; }
    if (this.g) { const G = this.g; if ((this.gW -= dt) <= 0) { this.g = null; this.gT = rand(2.5, 9); } else put(AT[G[0]], ONE.has(G[0]) || a ? this.gH : undefined); }
    else if ((this.gT -= dt) <= 0 && n.kind !== 'dummy' && !n.hero && n.dist < 32 && (n.state === 'idle' || n.state === 'stand') && this.tense < 0.35) { const G = draw(a ? GUARD : map.snowy && Math.random() < 0.75 ? COLD : IDLE); this.g = G; this.gW = rand(G[1], G[2]); this.gH = a ? 'L' : pick(LR); n.stateT = Math.max(n.stateT, Math.min(this.gW, 7)); }
    return h;
  }
  frame(dt, sp) {
    const n = this.n, R = n.rig, calm = 1 - this.tense; for (const t of ['duckT', 'shieldT', 'earsT', 'gaspT', 'balT', 'dazeT', 'dustT']) if (this[t] > 0) this[t] -= dt; this.dip = Math.max(0, this.dip - dt * 2.1);
    const want = this._want(sp, dt); for (const k of LR) {
      const H = this.hand[k], w = want[k]; if (w !== H.on) { if (w?.late && !H.wait) H.wait = w.late; if (H.wait > 0 && w) { H.wait -= dt; } else if (H.w <= 0.03 || !H.on) { H.on = w; H.w = 0; H.t = 0; H.wait = 0; } if (H.on !== w) H.w = Math.max(0, H.w - dt * (H.fast ? 9 : 4.2)); } else { H.wait = 0; if (w) H.w = Math.min(1, H.w + dt * (w.quick ? 6.5 : 3)); }
      H.t += dt; const L = R.lay[k]; L.at = H.on; L.w = H.on ? H.w * H.w * (3 - 2 * H.w) : 0; L.t = H.t; if (H.w >= 1) H.fast = 0;
    }
    // weight on one leg, then the other
    if ((this.sideT -= dt) <= 0) { this.sideT = rand(4, 11) * (n.kind === 'dummy' ? 1.8 : 1); this.side = Math.random() < 0.82 ? -this.side : 0; } this.shift = damp(this.shift, sp < 0.25 && !n.begging && n.up <= 0 ? this.side * (0.35 + 0.65 * calm) * (n.kind === 'dummy' ? 0.6 : 1) : 0, 2.6, dt); R.shift = this.shift;
    this.duck = damp(this.duck, this.duckT > 0 ? 1 : 0, this.duckT > 0 ? 19 : 5, dt); this.hunch = damp(this.hunch, this.press?.low ? this.press.low * 0.9 : this.dustT > 0 && this.dazeT <= 0 ? 0.55 : 0, 7, dt); R.hunch = this.hunch; R.tense = damp(R.tense, this.tense, 5, dt); R.limp.L = damp(R.limp.L, this.limp.L, 6, dt); R.limp.R = damp(R.limp.R, this.limp.R, 6, dt); R.duck = this.duck + Math.sin(Math.min(1, this.dip) * Math.PI) * 0.75;
    // an idle head looks about; a phone holds the eyes
    this.lookDown = this.g && !n.said && (this.g[0] === 'typing' || this.g[0] === 'watch') && this.hand.R.w + this.hand.L.w > 0.5 ? (this.g[0] === 'watch' ? [0.12, -0.55] : [-0.04, -0.6]) : this.press?.low && this.press.t > 1 && n.state !== 'fight' ? [0, -0.5] : null; this._prop(want, dt);
  }
  /** The phone he is looking at, or the full magazine on its way into the gun. */
  _prop(want, dt) { const R = this.n.rig, rel = R.rel; if (rel > 0.42 && rel < 0.7 && R.lod < 2) { if (!this.mag) { this.mag = new THREE.Mesh(clip.geo, slab.mat); this.mag.castShadow = true; R.root.add(this.mag); } this.mag.visible = true; } else if (this.mag) this.mag.visible = false; this._phone(); }
  _phone() { const on = this.g?.[0] === 'typing' && this.hand.R.on === AT.typing.R && this.hand.R.w > 0.35; if (!on) { if (this.phone) this.phone.visible = false; return; } const R = this.n.rig; if (!this.phone) { const g = new THREE.Group(), m = new THREE.Mesh(slab.geo, slab.mat), s = new THREE.Mesh(slab.screen, slab.lit); g.add(m, s); m.castShadow = true; R.root.add(g); this.phone = g; } this.phone.visible = R.lod < 2; }
  /** After the pose: put the phone into the hand. */
  after() { const R = this.n.rig, m = this.mag, S = this.n.tac?.toss; if (S && !S.gone && this.hand.L.on === S.at) { S.seen = true; R.root.updateMatrixWorld(); S.obj.position.copy(_a.copy(R.M.rest.f21L.p).sub(R.M.rest.wristL.p).applyQuaternion(R.R.wristL)).add(R.P.wristL).applyMatrix4(R.root.matrixWorld); S.obj.quaternion.multiplyQuaternions(R.root.quaternion, R.R.wristL); } if (m?.visible) { m.quaternion.copy(R.R.wristL); m.position.copy(_a.copy(R.M.rest.f21L.p).sub(R.M.rest.wristL.p).applyQuaternion(R.R.wristL)).add(R.P.wristL); } const p = this.phone; if (!p?.visible) return; const L = AT.typing.R; p.quaternion.copy(R.R.chest).multiply(slab.turn); p.position.copy(_a.copy(L.n).multiplyScalar(0.046).addScaledVector(L.f, 0.1).applyQuaternion(R.R.chest)).add(R.P.wristR); }
}
/** Throwing a grenade: the hand goes from the pin, back over the shoulder, and over the top. */
function lob(S) {
  const P = AT.pin.L, C = AT.cock.L, L = AT.lob.L, D = AT.down.L, c = smoothstep(S.t, 0.72, 0.98), o = S.at ||= { ...P, p: P.p.clone(), f: P.f.clone(), n: P.n.clone(), quick: 1, out: 0.02 }, a = smoothstep(S.t, 0.2, 0.44), b = smoothstep(S.t, 0.5, 0.68);
  for (const k of ['p', 'f', 'n']) o[k].copy(P[k]).lerp(C[k], a).lerp(L[k], b).lerp(D[k], c); o.f.normalize(); o.n.addScaledVector(o.f, -o.n.dot(o.f)).normalize(); o.pole = P.pole.map((v, i) => lerp(lerp(v, C.pole[i], a), L.pole[i], b)); o.up = a * (1 - 0.3 * b); o.curl = lerp(0.62, 0.15, b); return o;
}
const slab = (() => { const L = AT.typing.R, x = v3().crossVectors(L.f, L.n), m = new THREE.Matrix4().makeBasis(x, L.f, L.n), geo = new THREE.BoxGeometry(0.071, 0.146, 0.008); return { geo, screen: new THREE.PlaneGeometry(0.064, 0.138).translate(0, 0, 0.0046), mat: new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.35, metalness: 0.4 }), lit: new THREE.MeshBasicMaterial({ color: '#8fb4d8' }), turn: new THREE.Quaternion().setFromRotationMatrix(m) }; })();
/** A magazine across the left palm: fingers go one way, the box the other. */
const clip = { geo: new THREE.BoxGeometry(0.026, 0.15, 0.062).rotateZ(0.65).translate(-0.01, -0.035, 0.03) };
export { AT };
