// The Fennec in your hands: animations, aiming, recoil, bullets, ammo, melee. The same model carries the physics gun and builder.
import { THREE, game, settings, clamp, lerp, smoothstep, damp, rand, DEG, v3, Spring } from './core.js';
import { calibre } from './flesh.js';
import { GROUP } from './physics.js';
import { input } from './input.js';
import { BEND } from './lens.js';
import { gunLift, GUNS, gunModel, magPart, EYE } from './guns.js';
import { modded, measure, fit, kitOf, loadout } from './loadout.js';
import { Toss } from './toss.js';
import { Phone } from './phone.js';
import { Rack, T as RT, LIFT } from './rack.js';
import { Muzzle, KIND } from './muzzle.js';
import { raw } from './raw.js';

/** How far the gun tips over during a reload: turn (radians), about which point, and how far it moves. */
export const TIP = { r: [0, 0, -0.75], at: [0.1, -0.12, -0.32], p: [-0.06, 0.07, 0] };
const _q3 = new THREE.Quaternion(), _e2 = new THREE.Quaternion(); const _v = v3(), _w = v3(), _d = v3(), _o = v3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), Y180 = new THREE.Quaternion(0, 1, 0, 0);
// aiming down the sights: turn the gun 2 degrees about its sight line, then bring that line to the middle of the screen
const SIGHT = v3(0.0608, -0.00705, 0), ADS_Q = new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), -0.0348), ADS_P = SIGHT.clone().negate().applyQuaternion(ADS_Q).add(v3(0, 0, 0.045));
// how the gun is carried while sprinting (offset in metres, turn in radians)
export const SPR = { x: -0.03, y: -0.015, z: 0, rx: 0.22, ry: 0.6, rz: 0.4 };
// moments inside each animation where something clicks (seconds of the original clip)
const EVENTS = {
  reload_rocket: [[0.15, 'cloth'], [0.72, 'rack', 0.8], [0.95, 'cloth'], [1.75, 'magOut', 0.8], [2.2, 'magIn', 1.4], [2.62, 'seat', 1.2], [2.64, '@fill'], [2.95, 'cloth']],
  reload: [[0.5, 'cloth'], [0.57, 'release', 0.6], [1.02, 'magOut'], [2.08, 'magIn'], [2.77, 'seat'], [2.8, '@fill'], [3.35, 'cloth']],
  reload_empty: [[0.2, 'cloth'], [0.6, 'magOut'], [1.63, 'magIn'], [2.27, 'seat'], [2.3, '@fill'], [3.08, 'rack'], [3.33, 'release'], [3.8, 'cloth']],
  draw_first: [[0.05, 'cloth'], [0.38, 'rack'], [0.64, 'release'], [1.0, 'cloth']],
  throw: [[0.02, 'cloth'], [0.3, 'rustle', 1.6], [0.67, '@pin'], [0.95, 'rustle', 1.4], [1.45, 'cloth']],
  raise: [[0.02, 'cloth']], holster: [[0.05, 'cloth']], semi_on: [[0.45, 'select']], semi_off: [[0.367, 'select']],
  inspect: [[0.3, 'cloth'], [1.6, 'cloth'], [3.1, 'cloth'], [5.2, 'cloth']], melee: [[0.02, 'whoosh'], [0.24, '@melee'], [0.95, 'cloth']],
};
EVENTS.reload_2 = EVENTS.reload; EVENTS.reload_empty_2 = EVENTS.reload_empty;
// where a hurried hand can miss: just before the magazine (or the round) goes in, in seconds of the clip
const MISS = { reload: 1.99, reload_2: 1.99, reload_empty: 1.55, reload_empty_2: 1.55, reload_rocket: 1.93 };
const NOV = { tip: 1, dr: [0, 0, 0], dp: [0, 0, 0] };
/** How worked up you are right now: 0 all quiet, 1 or more in the thick of it. */
export function stress(w) {
  const p = game.player, now = game.time; let s = 0; if (now - (p.shotAt ?? -99) < 5) s += 1; if (now - w.lastShot < 2.5) s += 0.45; if (p.health < 40) s += 0.4; s += (game.stress?.level || 0) * 1.2;
  for (const n of game.npcs?.alive || []) if (n.team === 'hostile' && n.root) { const d = n.root.position.distanceTo(p.pos); if (d < 35) { s += d < 15 ? 0.8 : 0.45; break; } }
  return s;
}
/** Each reload is put together from parts, and each part has a few ways of doing it, so no two in a row look the same.
 *  The mood (calm, normal, stressed) changes which ways are likely; chance does the rest, and the timing moves a little every time. */
const PARTS = {
  out: ['drop', 'rip', 'flick', 'look'],                 // the old magazine: let it fall, rip it out, flick the gun to throw it, look at it first
  hold: ['left', 'right', 'high', 'low'],                // where the gun is while you work: tipped left, tipped right, up by your face, down at your chest
  in: ['clean', 'miss', 'twice', 'rock', 'slam'],        // the new one: straight in, miss once, miss twice, rocked in from the front, slammed
  seat: ['push', 'slap', 'double', 'tug'],               // making sure: a push, a slap on the bottom, two slaps, a tug to check it is in
  rack: ['plain', 'slap', 'sling', 'check'],             // the handle (empty guns): pulled, slapped, held back and let fly, pulled then checked
  pace: ['even', 'rush', 'tired'],                       // the speed: even, fast then slowing, slowing towards the end
};
export const RELOAD_KINDS = Object.values(PARTS).reduce((n, a) => n * a.length, 1);   // 3840
const LIKES = {                                          // how much each mood likes each way (missing means 1)
  calm: { rip: 0.3, flick: 0.4, look: 2.2, high: 1.6, miss: 0.3, twice: 0.05, slam: 0.4, slap: 1.4, double: 1.2, tug: 1.8, sling: 1.4, check: 2, rush: 0.2, tired: 1.6 },
  normal: { look: 0.6, twice: 0.3 },
  stress: { drop: 1.4, rip: 2, flick: 1.6, look: 0.1, low: 1.8, high: 0.5, clean: 0.7, miss: 1.6, twice: 0.9, slam: 2, push: 1.5, tug: 0.3, slap: 1.3, check: 0.15, rush: 2.4, even: 0.6 },
};
const pick = (list, like) => { let sum = 0; const w = list.map(k => (sum += like[k] ?? 1)); const x = Math.random() * sum; return list[w.findIndex(v => v >= x)]; };
const HOLD = { left: [[0.02, 0.06, -0.22], [-0.012, 0.006, 0]], right: [[0.03, -0.05, 0.2], [0.012, 0.004, 0]], high: [[0.12, 0.03, 0.05], [0, 0.03, 0.03]], low: [[-0.12, 0, 0], [0, -0.028, -0.01]] };
// when things happen in each clip, in its own seconds: the old magazine leaves, the new one goes in, it is seated, the hand reaches for the handle
const AT = { reload: { out: 1.02, in: 2.08, seat: 2.77 }, reload_empty: { out: 0.6, in: 1.63, seat: 2.27, touch: 2.96, let: 3.32 }, reload_rocket: { out: 1.75, in: 2.2, seat: 2.62 } };
function style(w, clip) {
  const s = stress(w), mood = s >= 1.1 ? 'stress' : s <= 0.3 ? 'calm' : 'normal', r = (a, b) => rand(a, b), like = LIKES[mood], M = {
    calm: { speed: r(0.86, 0.97), tip: r(1.08, 1.28), shake: 0, loud: r(0.8, 0.95), cut: 0 },
    normal: { speed: r(0.95, 1.07), tip: r(0.9, 1.12), shake: r(0, 0.15), loud: r(0.95, 1.1), cut: 0.1 },
    stress: { speed: r(1.2, 1.4), tip: r(0.5, 0.75), shake: r(0.35, 0.7), loud: r(1.2, 1.45), cut: 0.4 },
  }[mood];
  const k = {}; for (const part in PARTS) k[part] = pick(PARTS[part], like); if (clip !== 'reload_empty') k.rack = 'plain';
  const T = AT[clip] || AT.reload, [hr, hp] = HOLD[k.hold], j = a => a.map(v => v * r(0.7, 1.3));
  const R = { mood, ...M, kind: k, misses: [], at: MISS[clip] ?? MISS.reload, back: 0, hold: 0, slow: 1, rate: r(0.95, 1.05), extra: [], pauses: [], fast: [],
    dr: j(hr).map((v, i) => v + r(-0.05, 0.05) * (i + 1) / 2), dp: j(hp).map(v => v + r(-0.008, 0.008)), nod: r(-0.6, 0.6), twist: r(-1, 1), pat: false };
  if (k.in === 'miss') R.misses.push(0); if (k.in === 'twice') R.misses.push(0, 0);
  if (k.out === 'look') R.pauses.push([T.out + 0.05, r(0.25, 0.45)]);                       // a look at the old magazine
  if (k.out === 'rip') R.fast.push([T.out - 0.25, T.out + 0.2, r(1.4, 1.7)]);
  if (k.in === 'rock') R.fast.push([T.in - 0.2, T.in + 0.1, r(0.6, 0.75)]);                  // eased in, front first
  if (k.in === 'slam') R.fast.push([T.in - 0.3, T.in, r(1.35, 1.6)]);
  if (k.seat === 'tug') R.pauses.push([T.seat + 0.08, r(0.18, 0.3)]);
  if (T.touch) { if (k.rack === 'sling') { R.pauses.push([T.touch + 0.05, r(0.15, 0.3)]); R.fast.push([T.touch + 0.06, T.let, r(1.5, 1.9)]); }
    if (k.rack === 'slap') R.fast.push([T.touch - 0.35, T.let, r(1.6, 2)]); if (k.rack === 'check') R.pauses.push([T.let + 0.1, r(0.3, 0.5)]); }
  R.pace = k.pace === 'rush' ? [r(1.15, 1.3), r(0.85, 0.95)] : k.pace === 'tired' ? [r(1, 1.08), r(0.75, 0.86)] : [1, 1];
  R.T = T; R.name = Object.values(k).join(' / '); return R;
}

/** How big a scope's glass looks while you look through it: its radius, as a part of the screen's height (your photos: about half the height across). */
const LENS_ON_SCREEN = 0.265;
/** The same before the body camera's lens bends the picture: the glass's radius, where 1 is half the height. Less on a phone held upright. */
export const lensSize = A => { const s = 2 * LENS_ON_SCREEN * Math.min(1, A * 1.6), k = settings.bodycam ? BEND : 0; return s * (1 + k * s * s / (A * A + 1)) / (1 + k); };
/** How each kind of gun jumps: back into you, muzzle up from the hip, the same while aiming, twist, the nod it gives your head, and how fast it wanders from side to side. */
const FEEL = { pistol: [1.05, 4.2, 2.6, 2.6, 0.35, 0.5], smg: [1.05, 1.5, 1.3, 1.9, 0.25, 0.52], rifle: [1.25, 1.9, 1.5, 1.8, 0.45, 0.36], ak: [1.45, 2.3, 1.8, 2.5, 0.65, 0.26], shotgun: [1.75, 2.9, 3.2, 1.7, 1.5, 0.4], sniper: [1.4, 2.1, 2.2, 1.3, 1.7, 0.4], lmg: [1.15, 1.5, 1.6, 2.8, 0.55, 0.17], rocket: [1.2, 1.4, 1.5, 1, 1.5, 0.4] };
/** The right sleeve came pulled out over the wrist, torn and far too wide so close to the eye: push it up the arm, like the left one. */
function pushSleeve(o) {
  const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, J = g.attributes.skinIndex, K = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name), at = n => { const e = o.skeleton.boneInverses[names.indexOf(n)].clone().invert().elements; return v3(e[12], e[13], e[14]); };
  const E = at('j_elbow_ri'), A = at('j_wrist_ri').sub(E), L = A.length(), side = Math.sign(E.y), v = v3(), n = v3(), el = names.indexOf('j_elbow_ri'), tw = names.indexOf('j_wristfronttwist1_ri'); A.normalize(); if (el < 0 || tw < 0) return;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); if (Math.sign(v.y) !== side) continue; v.sub(E); const t = v.dot(A) / L; if (t < 0.08) continue; const f = 0.68, u = 0.08 + (t - 0.08) * f, thin = lerp(1, 0.8, smoothstep(u, 0.2, 0.62));
    v.addScaledVector(A, -t * L).multiplyScalar(thin).addScaledVector(A, u * L).add(E); P.setXYZ(i, v.x, v.y, v.z); if (N) { n.fromBufferAttribute(N, i); n.addScaledVector(A, n.dot(A) * (1 / f - 1)).normalize(); N.setXYZ(i, n.x, n.y, n.z); }
    if (u < 0.32) continue; const k = clamp((u - 0.32) / 0.55, 0, 1); J.setXYZW(i, el, tw, 0, 0); K.setXYZW(i, 1 - k, k, 0, 0);
  }
  P.needsUpdate = J.needsUpdate = K.needsUpdate = true; if (N) N.needsUpdate = true;
}
export class Weapon {
  constructor(gltf, scene) {
    this.scene = scene; this.inv = this._start(); this.gi = 0; this.slot = 0; this.nextSlot = 0; this.tool = 0; this.vis = 'fennec'; this.bolt = 0; this.slideX = 0; this.load = 0; this.ads = 0; this.sprint = 0; this.lower = 0; this.heat = 0; this.nextShot = 0; this.shots = 0; this.lastShot = -9; this.lookScale = 1; this.state = 'idle'; this.kills = 0;
    this.root = new THREE.Group(); this.pose = new THREE.Group(); this.root.add(this.pose); const m = this.model = gltf.scene; m.scale.setScalar(0.0254); m.quaternion.copy(Y180); this.pose.add(m);
    this.bones = {}; m.traverse(o => { o.layers.set(1); if (o.isBone || !o.isMesh) this.bones[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; if (o.isSkinnedMesh && /arms_otter/.test(o.material.name)) pushSleeve(o); } });
    const own = []; m.traverse(o => { if (o.material?.isMeshStandardMaterial) own.push(o.material); }); let lit = 1; game.viewEnv = (env, k) => { lit = k; this.dim = -1; for (const q of own) { q.envMap = env; q.envMapIntensity = k; } }; game.viewLift = q => { for (const o of own) o.envMapIntensity = lit * q; gunLift(q); };
    scene.add(this.root); this.mixer = new THREE.AnimationMixer(m); this.acts = {}; this.dur = {};
    for (const c of gltf.animations) this._act(c.name, c);
    this._act('idle', Object.assign(gltf.animations.find(c => c.name === 'fire').clone(), { name: 'idle' })); this.acts.idle.timeScale = 0;
    this._act('raise', Object.assign(gltf.animations.find(c => c.name === 'holster').clone(), { name: 'raise' }));
    this.cur = 'idle'; this.acts.idle.weight = 1; this.fade = 0.1; this.evI = 0; this.evT = 0;
    // resting pose of the animated camera bone, so only its movement is applied to the view
    this.mixer.update(0); this.root.updateMatrixWorld(true); const cam = this.bones.tag_camera; this.camRest = { q: cam.quaternion.clone().invert(), p: cam.position.clone(), parentQ: this._modelQuat(cam.parent, new THREE.Quaternion()) };
    this.camQ = new THREE.Quaternion(); this.camP = v3();
    this.k = { z: new Spring(420, 27), rx: new Spring(380, 24), ry: new Spring(300, 20), rz: new Spring(300, 18), y: new Spring(300, 22) };
    this.sway = { x: new Spring(120, 15), y: new Spring(120, 15), roll: new Spring(90, 13) }; this.drop = new Spring(150, 15);
    this.rec = { p: 0, y: 0, tp: 0, ty: 0 }; this._flash(); this._attachments(); this._guns(); this.rack = new Rack(this); this.toss = new Toss(this); this.phone = new Phone(this); this.play('draw_first', { fade: 0.001 });
  }
  _new(id) { return { id, ammo: modded(id).mag, auto: GUNS[id].auto }; }
  /** The two guns you start with: the saved loadout, or the Fennec and the Glock. */
  _start() { const L = loadout(), on = L.on !== false; return [this._new(on && GUNS[L.p]?.slot === 0 ? L.p : 'fennec'), this._new(on && GUNS[L.s]?.slot === 1 ? L.s : 'glock')]; }
  /** Hand over the loadout now, full of ammo. */
  equipLoadout() { const [a, b] = this._start(); this.inv[0] = a; this.inv[1] = b; this.gi = this.slot = this.nextSlot = 0; this.tool = 0; this._show(); this._showAttachment(); this.play('raise', { fade: 0.02 }); }
  /** A part was changed: no more rounds in a gun than its magazine now holds. */
  refit() { for (const g of this.inv) g.ammo = Math.min(g.ammo, modded(g.id).mag); }
  get cur0() { return this.inv[this.gi]; }
  get id() { return this.cur0.id; } get gun() { return modded(this.cur0.id); } get mag() { return this.gun.mag; }
  get ammo() { return this.cur0.ammo; } set ammo(v) { this.cur0.ammo = v; } get auto() { return this.cur0.auto; } set auto(v) { this.cur0.auto = v; }
  /** The slot in your hands, or the one on its way: 0 main gun, 1 pistol, 2 physics gun, 3 builder. */
  get shown() { return this.state === 'holster' ? this.nextSlot : this.slot; }
  get scoped() { return this.tool === 0 && !!this.gun.scope && this.ads > 0.92; }
  /** How far your eye is behind the scope: 0 from the hip, 1 looking through it. Everything about a scope follows this, so nothing jumps. */
  get through() { return this.tool === 0 && this.gun.scope ? THREE.MathUtils.smoothstep(this.ads, 0.42, 0.97) : 0; }
  /** The scope's power ring: what it is turned to, 1 is as it comes. It moves a little slower than you turn it. */
  get zoom() { return this.rings?.[this.id]?.now ?? 1; }
  /** Turn the ring one click, in (1) or out (-1). False: this gun has none, or you are not looking through it. */
  turnRing(s) {
    const g = this.gun, R = g.scope && g.ring; if (!R || !(this.through > 0.6)) return false; const Z = ((this.rings ||= {})[this.id] ||= { now: 1, want: 1 }), was = Z.want; Z.want = clamp(Z.want * Math.pow(1.19, s), R[0], R[1]);
    if (Math.abs(Z.want - was) > 1e-3) { game.audio?.play('click', { gain: 0.16, rate: rand(1.5, 1.75), wet: 0.02 }); this.ringT = 1.6; } return true;
  }
  /** What the glass blows up right now, 1 is nothing. */
  get power() { return this.gun.scope ? 1.32 / this.gun.scope * this.zoom : 1; }

  /** Hang the other guns on the Fennec's bones, so its hands and animations carry them. */
  _guns() {
    const B = this.bones, k = 1 / 0.0254, sl = B.tag_sling, mg = B.j_mag1, q = sl.getWorldQuaternion(new THREE.Quaternion()), best = { d: -1, q: null }, ax = [v3(1, 0, 0), v3(-1, 0, 0), v3(0, 1, 0), v3(0, -1, 0), v3(0, 0, 1), v3(0, 0, -1)], m = new THREE.Matrix4();
    for (const x of ax) for (const y of ax) { if (Math.abs(x.dot(y)) > 0.1) continue; m.makeBasis(x, y, v3().crossVectors(x, y)); const r = q.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(m)), d = Math.abs(r.w); if (d > best.d) { best.d = d; best.q = r; } }
    const F = this.frameQ = best.q, at = sl.getWorldPosition(v3()), W = new THREE.Matrix4().compose(at, F, v3(1, 1, 1)), hang = (bone, o) => { m.copy(bone.matrixWorld).invert().multiply(W).decompose(o.position, o.quaternion, o.scale); bone.add(o); };
    this.fennec = { meshes: [], tip: B.tag_flash, adsP: ADS_P, adsQ: ADS_Q, info: { load: [0, 0, 0], hold: [0, 0, 0] } }; this.model.traverse(o => { if (o.isMesh && /victor/.test(o.material.name)) this.fennec.meshes.push(o); });
    this.views = {}; for (const id in GUNS) {
      if (id === 'fennec') continue; const g = gunModel(id), h = new THREE.Group(), mh = new THREE.Group(), I = g.info, tip = new THREE.Object3D(), E = EYE[id]; if (E) { I.side = E[0]; I.sight = E[1]; } h.add(g.body, g.slide, tip); tip.position.set(0, I.muzzle[1], -I.muzzle[0]); mh.add(g.mag); hang(sl, h); hang(mg, mh);
      for (const o of [h, mh]) { o.visible = false; o.traverse(x => { x.layers.set(1); if (x.isMesh) { x.frustumCulled = false; x.castShadow = false; x.receiveShadow = true; } }); }
      const adsQ = new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), I.pitch || 0).multiply(F.clone().invert()), s = v3(I.side || 0, I.sight, 0).applyQuaternion(F).add(at).applyQuaternion(adsQ), adsP = v3(-s.x, -s.y, I.eye); this.views[id] = { h, mh, slide: g.slide, tip, info: I, adsP, adsQ, ocular: E ? { p: v3(E[0], E[1], E[2]), r: E[3] } : null };
    }
    // where the bottom of each magazine is, so the left hand can hold it there
    const toF = W.clone().invert(), low = (o, bone) => { const P = o.geometry.attributes.position, S = o.geometry.attributes.skinIndex, bi = bone && o.skeleton.bones.indexOf(bone), pts = []; for (const i of o.geometry.index ? new Set(o.geometry.index.array) : P.array.keys()) { if (i >= P.count || (bone && S.getX(i) !== bi)) continue; if (bone) o.getVertexPosition(i, _v); else _v.fromBufferAttribute(P, i); pts.push(_v.applyMatrix4(o.matrixWorld).applyMatrix4(toF).clone()); } return pts; };
    const bottom = pts => { if (!pts.length) return null; let y = 9; for (const q of pts) y = Math.min(y, q.y); const c = v3(); let n = 0; for (const q of pts) if (q.y < y + 0.02) { c.add(q); n++; } return c.divideScalar(n).setY(y); };
    const mine = []; for (const o of this.fennec.meshes) if (o.isSkinnedMesh) mine.push(...low(o, mg)); const base = this.magEnd = bottom(mine); if (base) for (const id in this.views) { const V = this.views[id], pts = []; V.mh.updateWorldMatrix(true, true); V.mh.traverse(o => { if (o.isMesh) pts.push(...low(o)); }); const e = bottom(pts); if (e) { V.end = e; const short = clamp((e.y - base.y) / 0.08, 0, 1); V.info.load = [e.x - base.x, e.y - base.y - 0.034 * short, e.z - base.z]; } }
    hang(mg, this.fennec.frame = new THREE.Group()); this.clav = B.j_clavicle_le; this.unit = this.clav.parent.getWorldScale(v3()).x; this.clavOff = v3(); this._show();
    // where each gun takes a muzzle device, a grip and a rail part; the parts themselves are built when fitted
    this.model.updateMatrixWorld(true); this.kits = {}; for (const id in GUNS) { if (GUNS[id].rocket) continue; const V = id === 'fennec' ? null : this.views[id], meshes = []; if (V) V.h.traverse(o => o.isMesh && meshes.push(o)); else meshes.push(...this.fennec.meshes);
      const mz = (V ? V.tip.position.clone() : B.tag_flash.getWorldPosition(v3()).applyMatrix4(toF)).toArray(), g = new THREE.Group(); g.visible = false; hang(sl, g); this.kits[id] = { g, spot: measure(meshes, toF, F, mz, GUNS[id].slot), key: '' }; }
  }
  get view() { return this.views[this.vis] || this.fennec; }
  _show() { this.vis = this.tool ? 'fennec' : this.id; for (const m of this.fennec.meshes) m.visible = this.vis === 'fennec'; for (const id in this.views) this.views[id].h.visible = this.views[id].mh.visible = id === this.vis; this.slideX = 0; this.bolt = 0; }
  /** Move the whole left arm so its hand meets this gun's grip, or its magazine while reloading. */
  _leftArm(dt) {
    const I = this.view.info, c = this.clav; this.load = damp(this.load, this.state.startsWith('reload') && this.state !== 'reload_rocket' && this.t > 0.2 && this.t < (this.state === 'reload_empty' ? 2.45 : 2.95) ? 1 : 0, 9, dt); this.clavOff.set(0, 0, 0); const h = I.hold, l = I.load, k = this.load; if (!h[2] && !l[2]) return;
    // the hand follows whatever it holds: the gun's body, or the magazine wherever the animation has it
    const V = this.view; _v.set(...h).applyQuaternion(V.h ? this._modelQuat(V.h, _q) : _q.identity()).multiplyScalar(1 - k); _w.set(...l).applyQuaternion(V.mh ? this._modelQuat(V.mh, _q) : _q.identity()).multiplyScalar(k); _v.add(_w).applyQuaternion(this._modelQuat(c.parent, _q2).invert()).multiplyScalar(1 / this.unit); this.clavOff.copy(_v); c.position.add(_v);
  }
  /** A new gun from the buy menu or the floor. The old one is dropped. */
  give(id, ammo) {
    const g = GUNS[id], s = g.slot, old = this.inv[s]; if (old && old.id !== id) this._toss(old); this.inv[s] = this._new(id); if (ammo !== undefined) this.inv[s].ammo = ammo; game.tools?.drop(); this.nextSlot = s; if (this.state !== 'holster') this.play('holster', { fade: 0.06, speed: 2 }); this.ads = Math.min(this.ads, 0.4); game.ui?.tool(s);
  }
  _toss(old) { const p = game.player, f = p.forward(_d); const g = game.props?.spawnGun(p.eyePos(_o).addScaledVector(f, 0.5).add(_v.set(0, -0.35, 0)), _q.setFromAxisAngle(_v.set(0, 1, 0), p.yaw), _w.copy(f).multiplyScalar(2.5).add(p.vel), old.id); if (g) g.ammo = old.ammo; }

  _act(name, clip) { const a = this.mixer.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.enabled = true; a.play(); a.weight = 0; a.paused = true; this.acts[name] = a; this.dur[name] = clip.duration; }
  _modelQuat(o, out) { out.identity(); while (o && o !== this.model) { out.premultiply(o.quaternion); o = o.parent; } return out; }

  play(name, { fade = 0.08, speed = 1, state = name } = {}) {
    if (this.state === 'throw' && state !== 'throw') this.toss.stop(); const a = this.acts[name]; this.cur = name; this.fade = fade; this.speed = speed; this.state = state; this.t = 0; this.evI = 0;
    a.time = name === 'raise' ? this.dur.raise : 0; a.paused = false;
  }
  idle(fade = 0.22) { this.cur = 'idle'; this.fade = fade; this.state = 'idle'; this.t = 0; }
  get busy() { return this.state !== 'idle' && this.state !== 'fire'; }
  get blocksSprint() { return this.ads > 0.3 || this.state === 'melee' || (this.tool === 0 && input.fire && this.ammo > 0 && !this.busy) || (this.tool === 1 && game.tools?.held); }

  _animate(dt) {
    if (this.state.startsWith('reload') && this.rv) this._fumble(dt); else this.t += dt * (this.speed || 1); const A = this.acts, cur = this.cur, a = A[cur];
    let w = Math.min(1, a.weight + (this.fade > 0 ? dt / this.fade : 1)), rest = 0; for (const n in A) if (n !== cur) rest += A[n].weight;
    if (rest < 1e-4) w = 1; for (const n in A) if (n !== cur && A[n].weight) { A[n].weight *= (1 - w) / (rest || 1); if (A[n].weight < 1e-3) { A[n].weight = 0; A[n].paused = true; } } a.weight = w;
    if (cur !== 'idle') a.time = cur === 'raise' ? Math.max(0, this.dur.raise - this.t) : Math.min(this.t, this.dur[cur]);
    for (const n in A) if (A[n].weight > 0) A[n].paused = true;      // times are set by hand above
    this.toss.clear(); this.phone.clear(); this.rack.clear(); this.clav.position.sub(this.clavOff); this.clavOff.set(0, 0, 0); this.mixer.update(0); this._leftArm(dt); if (this.state === 'throw') this.toss.tick(); if (this.state === 'throw') this.toss.update(); else if (this.phone.k > 0) this.phone.update(); else this.rack.update(dt);
    if (this.state === 'reload_rocket' && this.t >= RT.tube) { this.idle(0.1); return; }
    const ev = EVENTS[this.state] || EVENTS[cur]; while (ev && this.evI < ev.length && this.t >= ev[this.evI][0]) { const [, n, g] = ev[this.evI++]; if (n === '@fill') { this.ammo = this.mag; } else if (n === '@pin') game.audio?.play(this.toss.k === 'fire' ? 'toggle' : 'bounce', { gain: 0.35, rate: 1.7, wet: 0.05 }); else if (n === '@melee') this._meleeHit(); else { const R = this.state.startsWith('reload') ? this.rv : null, hard = R && (n === 'seat' || n === 'magIn') ? R.loud : 1; game.audio?.play(n, { gain: 0.5 * (g || 1) * hard, rate: R ? R.rate * rand(0.97, 1.03) : 1, wet: 0.08 }); if (R) this._beat(n, R); } if (this.cur !== cur) return; }
    // when may the hands do something else again?
    const early = { reload: 3.45, reload_2: 3.45, reload_empty: 3.95, reload_empty_2: 3.95, draw_first: 1.3, 'melee_hit_01': 0.95, 'melee_hit_02': 0.95, 'melee_hit_03': 0.95, semi_on: 0.8, semi_off: 0.7, raise: 0.5, inspect: 6.3, fire: this.dur.fire - 0.02 }[cur];
    if (early && this.t >= early - (cur.startsWith('reload') && this.rv ? this.rv.cut : 0)) { if (this.t >= this.dur[cur] - 0.25 || cur === 'raise' || this.state === 'melee' || (this.state !== 'fire' && (input.fire || input.aim || game.player.sprinting))) this.idle(cur === 'fire' ? 0.05 : 0.22); else if (cur !== 'fire' && cur !== 'inspect') this.soft = true; }
    if (cur === 'holster' && this.t >= this.dur.holster * 0.92) { this.slot = this.nextSlot; this.tool = this.slot < 2 ? 0 : this.slot - 1; if (this.slot < 2) this.gi = this.slot; this._show(); this._showAttachment(); this.play('raise', { fade: 0.02, speed: 1.35 }); game.tools?.onEquip(this.tool); }
  }

  /** 0 main gun, 1 pistol, 2 physics gun, 3 builder */
  equip(i) {
    if (game.player.dead) return; if (this.state === 'holster') { this.nextSlot = i; return; } if (i === this.slot) return; if (this.state === 'throw' && this.toss.pulled) { this.toss.then = i; return; }
    this.nextSlot = i; game.tools?.drop(); this.play('holster', { fade: 0.06, speed: 1.7 }); this.ads = Math.min(this.ads, 0.4); game.ui?.tool(i);
  }
  /** Reload time runs forward, except when the magazine misses the well: then the hand backs off, steadies, and goes again. */
  _fumble(dt) {
    const R = this.rv, sp = this.speed || 1;
    if (R.back > 0) { R.back -= dt; this.t = Math.max(0, this.t - dt * 1.35); if (R.back <= 0) R.hold = rand(0.08, 0.2); }
    else if (R.hold > 0) R.hold -= dt;
    else { const d = this.dur[this.cur] || 4, u = clamp(this.t / d, 0, 1); let f = lerp(R.pace[0], R.pace[1], u); for (const [a0, a1, m] of R.fast) if (this.t >= a0 && this.t < a1) f *= m; this.t += dt * sp * R.slow * f;
      for (const P of R.pauses) if (!P.done && this.t >= P[0]) { P.done = true; R.hold = P[1]; } }
    if (R.misses.length && this.t >= R.at) { R.misses.shift(); R.back = rand(0.16, 0.24); R.slow = rand(0.72, 0.88); const rocket = this.state === 'reload_rocket';
      game.audio?.play(rocket ? 'bounce' : 'magIn', { gain: rocket ? 0.4 : 0.32, rate: rand(1.25, 1.5), wet: 0.08 }); this.k.rz.kick(rand(-2.2, 2.2)); this.k.rx.kick(rand(0.6, 1.2)); this.k.y.kick(-0.25); if (R.mood === 'stress') game.player.punch?.y?.kick(rand(-0.15, 0.15)); if (R.mood !== 'calm') game.mine?.line('jam'); }
    if (R.shake > 0) { const j = R.shake * Math.min(1, dt * 60); this.k.rz.kick(rand(-0.45, 0.45) * j); this.k.rx.kick(rand(-0.3, 0.3) * j); this.k.ry.kick(rand(-0.25, 0.25) * j); }
    for (let i = R.extra.length - 1; i >= 0; i--) { const e = R.extra[i]; if ((e[0] -= dt) <= 0) { R.extra.splice(i, 1); game.audio?.play(e[1], { gain: e[2], rate: R.rate * rand(1.05, 1.2), wet: 0.08 }); this.k.rx.kick(e[3]); this.k.z.kick(-0.12); } }
  }
  /** Little moves that differ every time: a glance down as the old magazine comes out, a twist as the new one goes in, a slap or a pat once it is seated. */
  _beat(n, R) {
    const K = R.kind, st = R.mood === 'stress', k = this.k;
    if (n === 'magOut') { k.rx.kick(R.nod);
      if (K.out === 'rip') { k.rz.kick(rand(1.6, 2.4) * (Math.random() < 0.5 ? -1 : 1)); k.y.kick(-0.3); }
      else if (K.out === 'flick') { k.ry.kick(rand(2.2, 3)); k.rz.kick(rand(-2.6, -1.8)); }
      else if (K.out === 'look') { k.rx.kick(rand(1, 1.6)); k.rz.kick(rand(-0.8, 0.8)); } }
    else if (n === 'magIn') { k.rz.kick(R.twist * (st ? 2.2 : 1.2));
      if (K.in === 'rock') { k.rx.kick(rand(-1.4, -0.9)); R.extra.push([rand(0.12, 0.18), 'seat', 0.25, 0.5]); }
      else if (K.in === 'slam') { k.y.kick(0.45); k.rx.kick(-rand(1.2, 1.8)); } }
    else if (n === 'seat') {
      if (K.seat === 'slap') { k.rx.kick(-rand(1, 1.6)); k.z.kick(-0.3); R.extra.push([rand(0.16, 0.24), 'seat', 0.3, -0.5]); }
      else if (K.seat === 'double') { k.rx.kick(-rand(0.8, 1.2)); R.extra.push([rand(0.14, 0.2), 'seat', 0.28, -0.6], [rand(0.32, 0.42), 'seat', 0.24, -0.5]); }
      else if (K.seat === 'tug') { k.y.kick(-0.35); R.extra.push([rand(0.2, 0.28), 'cloth', 0.3, 0.4]); }
      else k.rx.kick(-rand(0.3, 0.7) * (st ? 2 : 1)); }
    else if (n === 'rack') { if (K.rack === 'slap') { k.rz.kick(rand(1.4, 2)); k.z.kick(-0.25); } else if (K.rack === 'sling') k.rx.kick(-rand(0.6, 1)); }
    else if (n === 'release' && K.rack === 'check') R.extra.push([rand(0.35, 0.5), 'rack', 0.12, 0.6]);
  }
  reload() {
    if (this.tool !== 0 || this.ammo >= this.mag || this.state.startsWith('reload') || this.state === 'holster' || this.state === 'raise' || this.state === 'melee' || this.state === 'throw' || (this.state === 'draw_first' && this.t < 1.3)) return;
    const clip = this.gun.rocket ? 'reload_rocket' : this.ammo ? 'reload' : 'reload_empty', R = this.rv = style(this, clip); this.reloadName = R.name; if (R.mood === 'stress' && !R.misses.length) game.mine?.line(this.ammo ? 'hurry' : 'load');
    if (this.gun.rocket) { this.play('idle', { fade: 0.12, speed: this.gun.reload * R.speed, state: 'reload_rocket' }); return; }
    const n = this.ammo ? 'reload' : 'reload_empty'; this.play(n, { fade: 0.12, speed: this.gun.reload * R.speed });
  }
  inspect() { if (this.tool === 0 && !this.busy && this.ads < 0.1) { this.play('inspect', { fade: 0.18 }); raw.look(this); } else if (this.state === 'inspect') this.idle(0.25); }
  toggleMode() { if (this.tool !== 0 || !this.gun.auto || this.gun.pellets || (this.busy && this.state !== 'inspect')) return; this.auto = !this.auto; this.play(this.auto ? 'semi_off' : 'semi_on', { fade: 0.1, speed: 1.35 }); this.semiHeld = true; game.ui?.mode(this.auto); }
  melee() { if (game.takedown?.tryStart() || game.moves?.tryKick()) return; if (this.state === 'melee' || this.state === 'throw' || this.state === 'holster' || game.player.dead) return; game.tools?.drop(); this.play('melee_hit_0' + (1 + ((this.meleeN = ((this.meleeN ?? -1) + 1)) % 3)), { fade: 0.06, state: 'melee', speed: 1.15 }); game.mine?.work(0.6, 0.45); game.player.punch.y.kick(rand(-0.6, 0.6)); }
  _meleeHit() {
    const p = game.player, o = p.eyePos(_o), f = p.forward(_d), hit = this._trace(o, f, 2.3, p) || this._near(o, f); if (!hit) return;
    p.shake(0.22); game.audio?.play('smack', { gain: 0.8 });
    if (hit.npc) { const was = hit.npc.dead; hit.npc.hurt(65, { dir: f, point: hit.point, part: hit.part, bone: hit.bone, force: 210, kind: 'melee', by: p }); if (!was) game.ui?.hitmark(hit.npc.dead, false); }
    else { game.fx.burst(hit.point, hit.normal, 8, [0.8, 0.82, 0.86], { life: 0.5, size: 0.03, v0: 1, v1: 4, grav: 13, shape: 2, spin: 12 }); this._push(hit, f, 130); }
  }
  _near(o, f) { const n = game.npcs?.nearest?.(o, 2.0, a => { _w.copy(a.pos).sub(o); _w.y = 0; return _w.normalize().dot(_v.set(f.x, 0, f.z).normalize()) > 0.75; }); return n ? { npc: n, part: 'chest', point: v3(n.pos.x, n.pos.y + 1.3, n.pos.z) } : null; }
  _push(hit, dir, j) { const b = hit.collider?.parent?.(); if (b?.isDynamic()) b.applyImpulseAtPoint({ x: dir.x * j * Math.min(1, b.mass() / 12), y: dir.y * j * Math.min(1, b.mass() / 12) + 0, z: dir.z * j * Math.min(1, b.mass() / 12) }, hit.point, true); hit.owner?.onHit?.(hit, dir, j, game.player); }

  /** First thing along a line: map, prop, body or character. */
  _trace(o, d, max, by = null) {
    const r = by ? game.phys.shot(o, d, max, GROUP.bullet, by) : game.phys.ray(o, d, max, GROUP.bullet); let out = r ? { t: r.t, point: r.point.clone(), normal: r.normal.clone(), collider: r.collider, owner: r.owner } : null; if (out?.owner?.npc) Object.assign(out, { npc: out.owner.npc, part: out.owner.part, bone: out.owner.bone });
    const n = game.npcs?.raycast(o, d, out ? out.t : max); if (n) out = { ...n, normal: _w.copy(d).negate().clone() }; return out;
  }

  shoot() {
    const p = game.player, now = game.time; if (!game.opts.bottomless) this.ammo--; this.shots++; this.lastShot = now;
    this.play('fire', { fade: 0.02 }); const G = this.gun, ads = this.ads, k = this.k, R = this.rec, kk = G.kick * (G.bipod && p.crouching ? 0.5 : 1), gk = Math.pow(kk, 0.55);
    const F = FEEL[KIND[this.id]] || FEEL.rifle, twist = rand(-1, 1); k.z.kick(lerp(0.62, 0.36, ads) * gk * F[0] * (1 + 0.3 * raw.k)); k.rx.kick(lerp(0.62 * F[1], (G.slot ? 0.4 : 0.12) * F[2], ads) * rand(0.85, 1.15) * gk); this.slideX = 1; if (G.bolt) this.bolt = 0.001; k.ry.kick((twist * 0.3 + rand(-0.15, 0.15)) * F[3] * 0.6 * lerp(1, 0.2, ads)); k.rz.kick(-twist * 0.8 * F[3] * lerp(1, 0.3, ads)); k.y.kick(lerp(0.05, 0.012, ads) * F[3]);
    // view recoil: climbs, drifts right then left, settles again when you let go
    const n = this.heat; R.tp += (0.0062 + 0.0022 * Math.min(1, n / 6)) * kk * rand(0.85, 1.15) * lerp(1, 0.8, ads) * (p.crouching ? 0.8 : 1); R.ty += (Math.sin(this.shots * F[5]) * 0.0026 + rand(-0.0014, 0.0014)) * G.drift * lerp(1, 0.8, ads); p.punch.z.kick(rand(-0.14, 0.14) * (0.7 + 0.3 * gk)); p.punch.x.kick(1.15 * F[4] * gk * lerp(1, 0.6, ads) * (1 + 0.55 * raw.k)); if (kk > 3 && !game.xr?.on) game.lens?.jolt(0.1 * gk);
    const spread = this.spread(), muzzle = this.muzzleWorld(v3()); let dir, marked = 0, killed = false, crit1 = false, soft = 1; this.heat = Math.min(14, this.heat + 1);
    if (G.rocket) { const a = Math.random() * 6.283, s = Math.sqrt(Math.random()) * Math.tan(spread); game.heavy.fire(_o.copy(game.xr?.aim?.o || game.camera.position), _d.set(Math.cos(a) * s, Math.sin(a) * s, -1).normalize().applyQuaternion(game.xr?.aim?.q || p.aimQ).clone()); dir = _d.clone(); }
    else for (let i = 0; i < (G.pellets || 1); i++) {
    const a = Math.random() * 6.283, s = Math.sqrt(Math.random()) * Math.tan(spread); _d.set(Math.cos(a) * s, Math.sin(a) * s, -1).normalize().applyQuaternion(game.xr?.aim?.q || p.aimQ); _o.copy(game.xr?.aim?.o || game.camera.position);   // in VR: from the gun in your hand
    dir = _d.clone(); const hit = this._trace(_o, dir, 400, p); game.night?.bullet(_o, dir, hit ? hit.t : 200); const end = hit ? hit.point : _o.clone().addScaledVector(dir, 200); if (i < 2) game.npcs?.whizz(_o, dir, hit ? hit.t : 200, hit?.npc);
    if (hit) {
      if (hit.npc) { const crit = hit.part === 'head', was = hit.npc.dead, O = { dir, point: hit.point, part: hit.part, bone: hit.bone, force: G.pow, kind: 'bullet', by: p, gun: G.name, cal: calibre(this.id), win: G.win }, n = G.dmg * raw.bite * (crit ? G.head : hit.part === 'limb' ? 0.74 : 1) * (G.pellets ? clamp(1.3 - _o.distanceTo(hit.point) / 34, 0.35, 1.2) : 1); hit.npc.hurt(n, O); if (!O.stopped) { game.fx.hitFord(hit.point, dir, crit || G.dmg > 60); soft = 0; } if (!was) { marked = 1; killed ||= hit.npc.dead; crit1 ||= crit && !O.stopped; } }
      else { game.fx.impact(hit.point, hit.normal, hit.owner, hit.owner?.metal); this._push(hit, dir, G.pow); }
    }
    if (this.shots % 2 === 0 || !this.auto || G.pellets) game.fx.tracer(muzzle, end);
    }
    if (marked) game.ui?.hitmark(killed, crit1, soft);
    if (!G.quiet) game.fx.flash(_w.copy(muzzle).addScaledVector(dir, 0.7).addScaledVector(v3(0, 1, 0), 0.12), '#ffb368', 15 * G.flashK, 0.05); this.glow.intensity = G.quiet ? 0.04 : 0.55; if (!G.quiet) this.flash.go(this.id, G.flashK || 1); this._smoke(muzzle, dir, G); this.hot = Math.min(1.6, this.hot + 0.05 + 0.03 * kk); game.audio?.shot(G.snd, G.quiet); game.noise?.(p.pos, G.noise ?? 42, p); if (!G.bolt && !G.rocket && !game.xr?.aim) this._eject(); if (kk > 3) p.shake(0.1 + kk * 0.03); p.rig.shot(kk, ads);
    if (this.ammo <= 0 && !game.opts.bottomless) { this.ammo = 0; this.emptyT = 0.18; }
  }
  spread() {
    const G = this.gun, p = game.player, mv = clamp(Math.hypot(p.vel.x, p.vel.z) / 7, 0, 1), hip = (G.hip + mv * 1.5 + (p.grounded ? 0 : 2) - (p.crouching && !p.sliding ? 0.5 : 0) + Math.min(1.9, this.heat * 0.24)) * DEG;
    return lerp(hip, (G.aim + mv * 0.18 + (p.grounded ? 0 : 0.8)) * DEG, this.ads * this.ads);
  }
  /** Where a point of the gun appears in the world (the gun is drawn with its own lens, so shift it to match). */
  toWorld(v) { const c = game.camera, vc = game.viewCamera; v.applyMatrix4(vc.matrixWorldInverse); const k = Math.tan(c.fov * DEG / 2) / Math.tan(vc.fov * DEG / 2); v.x *= k; v.y *= k; return v.applyMatrix4(c.matrixWorld); }
  muzzleWorld(out) { if (game.xr?.aim) return out.copy(game.xr.aim.o); this.view.tip.getWorldPosition(out); return this.toWorld(out); }
  /** What comes out with the bullet, and what is still coming off a hot barrel afterwards. */
  _smoke(p, d, G) { const k = KIND[this.id], big = k === 'shotgun' ? 1.7 : k === 'sniper' ? 1.9 : k === 'rocket' ? 2.6 : k === 'lmg' ? 1.25 : k === 'pistol' ? 0.75 : k === 'smg' ? 0.8 : 1; if (!game.xr?.aim) game.fx.muzzle(p, d, big * (G.quiet ? 0.7 : 1), k === 'sniper' || G.kit?.muzzle === 'brake' ? 1 : 0, (G.quiet ? 0.7 : 1) * lerp(1, 0.55, this.ads) * (1 - 0.4 * Math.min(1, this.hot)), G.quiet ? 0 : 1); }
  _wisp(dt) {
    this.hot = Math.max(0, this.hot - dt * (this.hot > 0.4 ? 0.3 : 0.12)); if (this.hot < 0.22 || game.time - this.lastShot < 0.14 || this.tool !== 0 || game.xr?.aim || !this.root.visible || (this.wispT = (this.wispT || 0) - dt) > 0) return;
    this.wispT = 0.035; const p = this.muzzleWorld(_v); game.fx.parts.emit(p.x, p.y, p.z, rand(-0.05, 0.05), rand(0.16, 0.34), rand(-0.05, 0.05), [0.8, 0.8, 0.82], { life: rand(0.7, 1.5), size: 0.012, size1: rand(0.09, 0.2), drag: 0.8, grav: -0.12, spin: rand(-1, 1), stretch: 0.12, shape: 1, alpha: 0.16 * Math.min(1, this.hot) * lerp(1, 0.5, this.ads) });
  }
  _eject() { const p = this.toWorld(this.bones.tag_brass.getWorldPosition(_v)), q = game.camera.quaternion; _w.set(rand(2.2, 3.4), rand(1.1, 2.1), rand(-0.2, 0.8)).applyQuaternion(q).add(game.player.vel); game.fx.casings.add(this.id, p, _w, _q2.copy(q).multiply(_q.setFromAxisAngle(v3(1, 0, 0), Math.PI / 2))); }
  land(v) { this.drop.kick(-Math.min(v, 18) * 0.035); }

  _flash() {
    // as many lamps for the gun as for the world: then its picture can use the same settings. The second one is what a dark room throws back at the gun
    this.flash = new Muzzle(1); this.glow = new THREE.PointLight('#ffb368', 0, 3, 1.5); this.glow.layers.set(1); this.scene.add(this.glow); { const f = this.fill = new THREE.PointLight('#e6e0d4', 0, 3, 1); f.layers.set(1); this.scene.add(f); } this.flashHolder = new THREE.Group(); this.flashHolder.add(this.flash.group); this.scene.add(this.flashHolder); this.hot = 0;
  }
  /** Coils for the physics gun and a small hologram for the builder, fixed to the gun's muzzle. */
  _attachments() {
    const mk = (color, build) => { const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color, toneMapped: false }), dark = new THREE.MeshStandardMaterial({ color: '#23272d', metalness: 0.8, roughness: 0.35 }); build(g, glow, dark); g.traverse(o => o.layers.set(1)); g.visible = false; this.scene.add(g); return g; };
    const ring = (r, t) => new THREE.TorusGeometry(r, t, 10, 40);
    this.att = [null,
      mk('#45dcff', (g, glow, dark) => { [[0.024, -0.05], [0.028, -0.022], [0.033, 0.01]].forEach(([r, z]) => { const a = new THREE.Mesh(ring(r, 0.0032), glow), b = new THREE.Mesh(ring(r + 0.005, 0.0042), dark); a.position.z = b.position.z = z; g.add(a, b); }); for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.085), dark), a = i * 2.094 + 0.52; f.position.set(Math.cos(a) * 0.034, Math.sin(a) * 0.034, -0.02); f.rotation.z = a - Math.PI / 2; g.add(f); } const c = g.core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.011, 2), glow); c.position.z = -0.012; g.add(c); }),
      mk('#ff9a3c', (g, glow, dark) => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), dark); b.position.z = 0.012; b.scale.z = 0.7; const r = new THREE.Mesh(new THREE.BoxGeometry(0.053, 0.053, 0.006), glow); r.position.z = -0.004; g.add(b, r); const h = g.core = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.04, 0.04, 0.04)), new THREE.LineBasicMaterial({ color: '#ffb871', toneMapped: false })); h.position.z = -0.07; g.add(h); }),
    ];
  }
  _showAttachment() { this.att.forEach((g, i) => { if (g) g.visible = i === this.tool; }); }

  /** Runs once per picture, after the player has moved. dt is game time, rdt real time. */
  update(dt, rdt, look) {
    const p = game.player, cam = game.camera, vc = game.viewCamera; this.soft = false; this.phone.tick(rdt); this._animate(dt);
    const gun = this.tool === 0, canAds = gun && input.aim && !p.dead && !this.state.startsWith('reload') && this.state !== 'holster' && this.state !== 'raise' && !(this.state === 'draw_first' && this.t < 1.1) && this.state !== 'melee' && this.state !== 'throw' && !p.busy && !(this.bolt > 0.12);
    if (canAds && (this.state === 'inspect' || this.state.startsWith('semi'))) this.idle(0.15);
    this._cycle(dt); this._oldMag(); this.ads = clamp(this.ads + (canAds ? dt / ((this.gun.scope ? 0.26 : 0.19) * (this.gun.adsK || 1) * (1 + 0.4 * raw.k)) : -dt / 0.16), 0, 1); const a = THREE.MathUtils.smootherstep(this.ads, 0, 1);
    if (input.fire && gun && this.state === 'inspect') this.idle(0.1);
    this.sprint = damp(this.sprint, p.sprinting && !this.busy && this.ads < 0.1 && game.time - this.lastShot > 0.25 ? 1 : 0, 11, dt); this.lower = damp(this.lower, p.busy || p.dead ? 1 : 0, game.moves?.hands ? 24 : 12, dt);
    // trigger
    this.heat = Math.max(0, this.heat - dt * (game.time - this.lastShot > 0.12 ? 16 : 2)); if (!input.fire) this.semiHeld = false;
    if (gun && input.fire && !p.dead && this.phone.k < 0.35 && this.sprint < 0.5 && (!this.busy || this.soft) && !p.busy) {
      if (this.bolt > 0) { /* working the bolt */ } else if (this.ammo > 0 && (this.auto || !this.semiHeld)) { const step = 60 / this.gun.rpm; if (this.nextShot < game.time - Math.max(0.1, dt)) this.nextShot = game.time; let n = 0; while (this.nextShot <= game.time && this.ammo > 0 && n++ < 3) { this.shoot(); this.nextShot += this.auto || !this.gun.auto ? step : 0.09; if (!this.auto) { this.semiHeld = true; break; } } }
      else if (this.ammo <= 0 && !this.semiHeld) { this.semiHeld = true; game.audio?.gun('dry'); this.reload(); }
    }
    if (this.emptyT > 0 && (this.emptyT -= dt) <= 0 && this.ammo <= 0) this.reload();
    // recoil moves the actual aim, then lets it come back; pulling the mouse down counts against it
    const R = this.rec; if (look && look[1] > 0 && R.tp > 0) { const c = Math.min(R.tp, look[1]); R.tp -= c; R.p = Math.max(0, R.p - c); }
    if (game.time - this.lastShot > 0.1) { R.tp = damp(R.tp, 0, 6.5, dt); R.ty = damp(R.ty, 0, 6.5, dt); } const dp = (R.tp - R.p) * (1 - Math.exp(-28 * dt)), dy = (R.ty - R.y) * (1 - Math.exp(-28 * dt)); R.p += dp; R.y += dy; p.pitch = clamp(p.pitch + dp, -89 * DEG, 89 * DEG); p.yaw -= dy;

    // camera movement baked into the animations (reload nods, melee swings)
    const tc = this.bones.tag_camera, C = this.camRest; _q2.copy(C.parentQ); this.camQ.copy(Y180).multiply(_q2).multiply(tc.quaternion).multiply(C.q).multiply(_q2.invert()).multiply(_q.copy(Y180).invert());
    { const q = Math.round((game.xr?.on ? 0 : game.lens?.u.inn.value || 0) * 10) / 10; if (q !== this.dim) { this.dim = q; game.viewLift(1 + 1.4 * q); } this.fill.intensity = damp(this.fill.intensity, 1.7 * q, 5, rdt); this.fill.position.set(-0.4, 0.5, 0.2).applyQuaternion(cam.quaternion).add(cam.position); }
    const cam2 = settings.bodycam, glass = cam2 ? 1 + BEND : 1, base = _q2.copy(cam.quaternion), t = performance.now() * 0.001, S = this.sway;
    if (look) { const q = cam2 ? 0.45 : 1; S.x.kick(clamp(-look[0], -0.12, 0.12) * 5.5 * q); S.y.kick(clamp(-look[1], -0.12, 0.12) * 5.5 * q); S.roll.kick(clamp(-look[0], -0.12, 0.12) * 7); }
    for (const s in S) S[s].update(rdt); const K = this.k; for (const s in K) K[s].update(dt); this.drop.update(dt);
    const calm = 1 - a * 0.88, bob = p.bobA * calm, bt = p.bobT, sp = this.sprint * (1 - a), lw = this.lower, cr = damp(this.cr || 0, p.crouching && !p.sliding ? 1 : 0, 9, dt), sl = damp(this.sl || 0, p.sliding ? 1 : 0, 10, dt); this.cr = cr; this.sl = sl;
    const pp = this.pose.position, sideV = (p.vel.x * Math.cos(p.yaw) - p.vel.z * Math.sin(p.yaw)) * 0.0011 * calm; this.sv = damp(this.sv || 0, sideV, 8, dt);
    // hip position, plus everything that moves the gun about
    _v.set(0.004 * (1 - a) - this.sv + Math.sin(bt) * 0.0085 * bob * (1 + sp * 1.6) + Math.sin(t * 0.9) * 0.0012 * calm, -0.004 * (1 - a) - Math.abs(Math.cos(bt)) * 0.0085 * bob * (1 + sp * 1.4) + Math.sin(t * 1.7) * 0.0016 * calm + this.drop.x * 0.06 + clamp(p.vel.y, -8, 8) * (p.grounded ? 0 : -0.0018) * calm, 0);
    _v.x += S.x.x * 0.05 * calm; _v.y += -S.y.x * 0.05 * calm; _v.y += -0.012 * cr * calm; _v.x -= 0.02 * cr * calm;
    _v.x += SPR.x * sp - 0.05 * sl * calm; _v.y += SPR.y * sp - 0.02 * sl * calm - 0.26 * lw; _v.z += SPR.z * sp + 0.05 * lw + K.z.x; _v.y += K.y.x;
    pp.lerpVectors(this.view.info.at ? _w.fromArray(this.view.info.at) : _w.set(0, 0, 0), this.view.adsP, a).add(_v);
    _e.set((S.y.x * 0.35 * calm) - this.drop.x * 0.05 * calm + SPR.rx * sp - 0.55 * lw + K.rx.x + Math.cos(bt * 2) * 0.006 * bob * (1 + sp * 2), S.x.x * 0.42 * calm + SPR.ry * sp + K.ry.x + Math.sin(bt) * 0.012 * bob * (1 + sp * 2.5), S.roll.x * 0.3 * calm + SPR.rz * sp + 0.055 * cr * calm + 0.42 * sl * calm + K.rz.x + this.sv * 3 + Math.sin(bt) * 0.01 * bob, 'YXZ');
    // reloading: roll the gun onto its side and lift it to the middle, so you watch your hand bring the magazine to it
    const L = this._side(dt);
    // turn about the grip, not the eye
    _q.setFromEuler(_e); const g = _o.set(0.075, -0.13, -0.28).lerp(_w.set(0, 0, -0.3), a); pp.add(g).sub(_w.copy(g).applyQuaternion(_q)); if (L > 0.001) { const T = this.view.info.tip || TIP, X = this.rv || NOV, k = X.tip; _q3.setFromEuler(_e.set((T.r[0] * k + X.dr[0]) * L, (T.r[1] * k + X.dr[1]) * L, (T.r[2] * k + X.dr[2]) * L, 'ZYX')); g.set(...T.at); pp.sub(g).applyQuaternion(_q3).add(g).add(_w.set(T.p[0] * k + X.dp[0], T.p[1] * k + X.dp[1], T.p[2] * k + X.dp[2]).multiplyScalar(L)); _q.premultiply(_q3); }
    const R2 = this._cant(dt); if (Math.abs(R2) > 0.001) { const T = this.rack.T; _q3.setFromEuler(_e.set(T.r[0] * R2, T.r[1] * R2, T.r[2] * R2, 'ZYX')); g.set(0.075, -0.13, -0.28); pp.sub(g).applyQuaternion(_q3).add(g).add(_w.set(...T.p).multiplyScalar(R2)); _q.premultiply(_q3); }
    this.pose.quaternion.identity().slerp(this.view.adsQ, a).premultiply(_q); const calmed = this.phone.k > 0 ? THREE.MathUtils.smoothstep(this.phone.k, 0, 0.9) : 0; if (calmed) { pp.multiplyScalar(1 - calmed); this.pose.quaternion.slerp(_q3.identity(), calmed); }

    // the body camera trails the gun: turn the gun to where it really points, allowing for its own lens
    if (cam2) { _q.copy(base).invert().multiply(p.aimQ); base.multiply(_e2.identity().slerp(_q, Math.tan(vc.fov * DEG / 2) / Math.tan(cam.fov * DEG / 2))); }
    this.root.position.copy(cam.position); cam.quaternion.multiply(this.camQ); this.root.quaternion.copy(base); if (calmed) this.root.quaternion.slerp(cam.quaternion, calmed); cam.updateMatrixWorld();
    const wide = 2 * Math.atan(Math.tan(Math.min(118, settings.fov + 7 * raw.k) * DEG / 2) / (16 / 9)), zoom = 2 * Math.atan(Math.tan(settings.fov * (this.tool === 0 && this.gun.scope ? 0.8 : 0.76) * DEG / 2) / (16 / 9)), run = p.sprinting ? 1 : 0; this.fovRun = damp(this.fovRun || 0, run, 7, rdt); const lens = f => 2 * Math.atan(Math.tan(f / 2) * glass);
    const flat = lerp(wide, zoom, a) * (1 + this.fovRun * (cam2 ? 0 : 0.05) * (1 - a)), fov = lens(flat) / DEG; if (Math.abs(cam.fov - fov) > 0.001) { cam.fov = fov; cam.updateProjectionMatrix(); } this.lookScale = Math.tan(flat / 2) / Math.tan(wide / 2) * lerp(1, Math.pow(this.power, -0.78), this.through); this._steady(rdt);
    vc.position.copy(cam.position); vc.quaternion.copy(cam.quaternion); vc.fov = lens(lerp(50 + 3.5 * raw.k, 41, a) * DEG) / DEG; vc.updateProjectionMatrix(); vc.updateMatrixWorld(); if (this.phone.k > 0 || this.phone.want) this.phone.page();
    this.root.visible = (!p.dead || lw < 0.98) && !(this.scoped && !this.view.ocular); this.root.updateMatrixWorld(true);
    // a scope is held with its eyepiece a little way from your eye, as a real one is, so you see the scope round its glass
    const O = this.tool === 0 && this.view.ocular; if (O && a > 0.01) { this.view.h.localToWorld(_w.copy(O.p)).applyMatrix4(vc.matrixWorldInverse); const want = O.r / (lensSize(vc.aspect) * Math.tan(vc.fov * DEG / 2)), fix = (-_w.z - want) * THREE.MathUtils.smoothstep(a, 0.3, 1); if (Math.abs(fix) > 1e-4) { this.root.position.addScaledVector(_w.set(0, 0, 1).applyQuaternion(cam.quaternion), fix); this.root.updateMatrixWorld(true); } }

    const tip = this.view.tip; tip.getWorldPosition(this.flashHolder.position); tip.getWorldQuaternion(_q); this.flashHolder.quaternion.copy(this.root.quaternion).multiply(this.pose.quaternion); this._kit(); this.flash.update(dt); this.flash.group.position.z = -0.012 - (this.tool === 0 ? this.muzzleLen || 0 : 0); this.flashHolder.updateMatrixWorld(true);
    this._wisp(dt); this.glow.intensity = damp(this.glow.intensity, 0, 38, dt); this.glow.position.set(-0.22, 0.34, -0.3).applyQuaternion(cam.quaternion).add(cam.position);
    this._beam(rdt);
    const at = this.att[this.tool]; if (at) { at.position.copy(this.flashHolder.position); at.quaternion.copy(this.flashHolder.quaternion); at.core.rotation.y += rdt * 2.2; at.core.rotation.x += rdt * 1.3; const hold = game.tools?.held ? 1.6 : 1; at.core.scale.setScalar(hold * (1 + 0.12 * Math.sin(t * 9))); at.updateMatrixWorld(true); }
  }
  /** Holding your breath: the picture in the scope lies nearly still for a few seconds, then you need air. */
  _steady(rdt) {
    const Z = this.rings?.[this.id]; if (Z) Z.now = damp(Z.now, Z.want, 13, rdt); if (this.ringT > 0) this.ringT -= rdt; const T = this.through, want = T > 0.9 && (input.held('ShiftLeft') || input.held('ShiftRight')) && !this.gasp;
    this.air = clamp((this.air ?? 1) + (want ? -rdt / 5 : rdt / (this.gasp ? 3.2 : 2.4)), 0, 1); if (this.air <= 0) this.gasp = true; else if (this.gasp && this.air > 0.55 && !input.held('ShiftLeft')) this.gasp = false;
    this.hold = damp(this.hold || 0, want ? 1 : this.gasp ? -0.8 * (1 - this.air) : 0, want ? 7 : 4, rdt);
  }
  _kit() {
    const id = this.tool === 0 ? this.vis : null; for (const k in this.kits) this.kits[k].g.visible = k === id; this.muzzleLen = 0; const K = id && this.kits[id]; if (!K) return;
    const want = JSON.stringify(kitOf(id)); if (K.key !== want) { K.key = want; K.len = fit(K.g, K.spot, id); } this.muzzleLen = K.len || 0;
  }
  /** The red laser's line and dot, and the torch's beam, both out in the world. */
  _beam(rdt) {
    const G = this.gun, p = game.player, on = this.tool === 0 && !p.dead && this.root.visible && this.lower < 0.5 && !game.xr?.aim, las = on && G.laser, tor = this.lit = on && (!!G.torch || !!game.world?.night) !== !!this.lamp && !this.lampWait;
    if (las && !this.laser) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ff2414', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); line.frustumCulled = false;
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,60,40,1)'); r.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: '#ff3020', transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: false })); dot.scale.setScalar(0.016); this.laser = { line, dot }; this.scene.add(line, dot); }
    if (this.laser) { const { line, dot } = this.laser; line.visible = dot.visible = !!las; if (las) { const o = _o.copy(game.camera.position), d = _d.set(0, 0, -1).applyQuaternion(p.aimQ), h = this._trace(o, d, 300), end = h ? h.point : _w.copy(o).addScaledVector(d, 300); dot.position.copy(end).addScaledVector(d, -0.02); dot.material.opacity = 0.75 + Math.random() * 0.25;
      const m = this.muzzleWorld(_v), P = line.geometry.attributes.position; P.setXYZ(0, m.x, m.y, m.z); P.setXYZ(1, end.x, end.y, end.z); P.needsUpdate = true; line.material.opacity = 0.18 * (1 - this.ads * 0.7); } }
    if (tor && !this.torch) { const L = this.torch = new THREE.SpotLight('#fff3dc', 0, 52, 0.5, 1, 1.25); this.scene.add(L, L.target); }
    if (this.torch) { const L = this.torch; { let k = 1; if (tor) { const h = game.phys.ray(game.camera.position, _d.set(0, 0, -1).applyQuaternion(p.aimQ), 9, GROUP.bullet); k = this.beamK = damp(this.beamK ?? 1, h ? clamp(Math.pow(h.t / 9, game.world?.night ? 1.55 : 1.15), game.world?.night ? 0.025 : 0.05, 1) : 1, 9, rdt); } L.intensity = damp(L.intensity, tor ? 58 * k * (game.world?.night ? 0.62 : 1) : 0, 18, rdt); } if (L.intensity > 0.05) { const d = _d.set(0, 0, -1).applyQuaternion(p.aimQ); L.position.copy(game.camera.position).addScaledVector(_v.set(0.12, -0.12, 0).applyQuaternion(p.aimQ), 1); L.target.position.copy(game.camera.position).addScaledVector(d, 12); L.target.updateMatrixWorld(); } }
  }
  /** Night falls: have the light there from the start. */
  torchReady() { if (this.torch) return; const L = this.torch = new THREE.SpotLight('#fff3dc', 0, 52, 0.5, 1, 1.25); this.scene.add(L, L.target); }
  /** The light on the gun, on or off. The first time its shaders are made ready beforehand, so nothing stops for it. */
  async light() {
    if (this.tool !== 0 || this.lampWait) return; game.audio?.play('click', { gain: 0.5, rate: 1.5 }); if (!this.torch) { const L = this.torch = new THREE.SpotLight('#fff3dc', 0, 52, 0.5, 1, 1.25); this.scene.add(L, L.target); this.lampWait = true; const busy = game.ready?.(); if (busy) { L.visible = false; await Promise.race([busy, new Promise(r => setTimeout(r, 4000))]); L.visible = true; } this.lampWait = false; } this.lamp = !this.lamp;
  }
  /** 0 held normally, 1 lying on its side for a new magazine. Quick over, a hold, quick back. */
  _side(dt) {
    const s = this.state, t = this.t, end = s === 'reload_empty' && this.vis !== 'fennec' ? 2.3 : s.startsWith('reload_empty') ? 2.75 : 3.0, on = s.startsWith('reload') && s !== 'reload_rocket' && t > 0.16 && t < end; this.tipS ||= new Spring(62, 13.5); this.tipS.target = on ? 1 : 0; return Math.max(0, this.tipS.update(dt * Math.max(1, (this.speed || 1) * 0.9)));
  }
  /** Tilts the gun so you can see your hand on the handle while you cock it. */
  _cant(dt) {
    const s = this.rack.tip, V = this.views[this.vis], b = this.bolt; s.target = V && this.state === 'reload_rocket' ? (this.t > 0.08 && this.t < RT.tube - 0.75 ? 1 : 0) : V && this.state === 'reload_empty' ? (this.t > RT.reach - 0.1 && this.t < RT.let + 0.1 ? 1 : 0) : V && b > 0.04 && b < 0.74 ? 0.6 : 0; return s.update(dt * Math.max(1, (this.speed || 1) * 0.9));
  }
  /** Slides jump back with each shot; bolts are worked by hand. */
  /** The old magazine: it drops out by itself, is flicked out sideways, or is thrown away by the hand that took it. One you look at first goes back in a pocket. */
  _oldMag() {
    const R = this.rv, V = this.view, on = (this.state === 'reload' || this.state === 'reload_empty') && R && this.vis === this.id && !game.xr?.aim, own = on && (R.kind.out === 'drop' || R.kind.out === 'flick'), T = R?.T;
    if (on && !R.gone && this.t >= (own ? T.out - 0.1 : R.kind.out === 'rip' ? T.out + 0.3 : 99)) { R.gone = true; this._letGo(R.kind.out); }
    const show = !(own && R.gone && this.t < (T.out + T.in) / 2); if (V.mh) V.mh.visible = show; else if (this.vis === 'fennec') for (const m of this.fennec.meshes) if (/mag|bullet/.test(m.material.name)) m.visible = show;
  }
  _letGo(how) {
    const F = this.vis === 'fennec', g = F ? this._fennecMag() : magPart(this.id), f = F ? this.fennec.frame : this.view.mh, q = game.camera.quaternion; if (!g) return; f.updateWorldMatrix(true, false); if (!g.geo.boundingBox) g.geo.computeBoundingBox();
    const c = g.geo.boundingBox.getCenter(v3()), Q = f.getWorldQuaternion(new THREE.Quaternion()), at = this.toWorld(f.localToWorld(c.clone())), o = game.player.eyePos(v3()), d = at.clone().sub(o), l = d.length(), h = game.phys.ray(o, d.divideScalar(l || 1), l + 0.08, GROUP.staticOnly); if (h) at.copy(o).addScaledVector(d, Math.max(0.05, h.t - 0.08));
    const v = how === 'flick' ? v3(-2.4, 0.7, -0.5) : how === 'rip' ? v3(-1.5, 0.2, -0.4) : v3(rand(-0.4, 0.1), -0.9, rand(-0.2, 0.2)); v.applyQuaternion(q).add(game.player.vel); game.fx.casings.mag(g.geo, g.mat, at.sub(c.applyQuaternion(Q)), Q, v, how === 'flick' ? 9 : how === 'rip' ? 6 : 2.5);
  }
  /** The Fennec's magazine on its own, taken off the animated model the first time it is needed. */
  _fennecMag() {
    if (this.fmag) return this.fmag; const o = this.fennec.meshes.find(m => m.isSkinnedMesh && /_mag/.test(m.material.name)), i = o?.skeleton.bones.indexOf(this.bones.j_mag1); if (!o || i < 0) return null; this.root.updateMatrixWorld(true);
    const m = new THREE.Matrix4().copy(this.fennec.frame.matrixWorld).invert().multiply(o.matrixWorld).multiply(o.bindMatrixInverse).multiply(this.bones.j_mag1.matrixWorld).multiply(o.skeleton.boneInverses[i]).multiply(o.bindMatrix), geo = new THREE.BufferGeometry(), S = o.geometry; for (const k of ['position', 'normal', 'uv', 'tangent']) if (S.attributes[k]) geo.setAttribute(k, S.attributes[k].clone()); geo.setIndex(S.index); geo.applyMatrix4(m); return (this.fmag = { geo, mat: o.material });
  }
  _cycle(dt) {
    const V = this.view, G = this.gun, s = V.slide; this.slideX = damp(this.slideX, 0, 26, dt); if (this.bolt > 0) {
      const was = this.bolt, T = 60 / G.rpm * 0.86, b = this.bolt = was + dt / T, at = t => was < t && b >= t; if (at(0.3)) { game.audio?.play('rack', { gain: 0.55, wet: 0.08 }); this.k.rz.kick(-2.6); this.k.rx.kick(-0.9); this._eject(); } if (at(0.64)) { game.audio?.play('release', { gain: 0.5, wet: 0.08 }); this.k.rz.kick(1.6); this.k.z.kick(-0.3); } if (b >= 1) this.bolt = 0;
      const [z, r] = this.rack.shot(b); this._bolt(s, V, z, r); return;
    }
    if (s && this.vis === this.id && this.state === 'reload_empty') {       // cocked by hand, together with the hand that does it
      const st = this.rack.style(this.id), [z, r] = this.rack.travel(st, this.t), was = this.rackWas || 0; if (st === 'bolt') this._bolt(s, V, z, r); else s.position.z = V.info.slide * (st === 'slide' && this.t < RT.let ? 1 + 0.1 * z : z);
      if (was < RT.let && this.t >= RT.let) { this.k.z.kick(st === 'slide' ? -0.35 : -0.25); this.k.rx.kick(-0.5); this.k.rz.kick(0.9); } if (was < RT.pull && this.t >= RT.pull) { this.k.z.kick(0.22); this.k.rx.kick(0.5); } this.rackWas = this.t; return;
    }
    if (G.rocket && this.vis === this.id) { this.rack.tube(V, this.state === 'reload_rocket' ? this.t : -1, this.ammo); return; }
    this.rackWas = 0; if (s && G.bolt) this._bolt(s, V, 0, 0); if (s && V.info.still) { s.position.z = 0; return; }
    if (s) s.position.z = V.info.slide * (G.slot && this.ammo <= 0 && !this.state.startsWith('raise') && this.vis === this.id ? 1 : Math.min(1, this.slideX * 1.6)) * (G.bolt ? 0 : 1);
  }
  /** Put a sniper's bolt somewhere: back by z, and turned about the bore by r. */
  _bolt(s, V, z, r) { const u = V.info.muzzle[1], a = r * LIFT; s.position.set(Math.sin(a) * u, u - Math.cos(a) * u, V.info.slide * z); s.rotation.z = a; }
  reset() { this.toss.thrown = true; const L = loadout(); if (L.on !== false && !game.xr?.on) { const [a, b] = this._start(); this.inv[0] = a; this.inv[1] = b; this._show(); } for (const g of this.inv) g.ammo = modded(g.id).mag; this.bolt = 0; this.ads = 0; this.heat = 0; this.rec = { p: 0, y: 0, tp: 0, ty: 0 }; this.emptyT = 0; this.play('raise', { fade: 0.001 }); }
}
