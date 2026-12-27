// Your hands in VR: the model, where each hand is (its palm stops at walls, lies flat on them and slides along them), how fast it is
// moving, and what its fingers do (how they bend is in vrfingers.js).
import { THREE, game, clamp, lerp, damp, smoothstep, v3, DEG } from './core.js';
import { loadModel } from './assets.js';
import { cloneSkinned } from '../vendor/three.bundle.js';
import { GROUP, M, RAPIER } from './physics.js';
import { Skeleton, Feel, THUMB, LONG, bend, Bar } from './vrfingers.js';
import { Solid, soup } from './vrsolid.js';

const Q = () => new THREE.Quaternion(), _a = v3(), _b = v3(), _c = v3(), _d = v3(), _e = v3(), _n = v3(), _q = Q(), _q2 = Q(), _q3 = Q(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), S1 = v3(1, 1, 1);
/** The palm as six soft balls: where, and how thick. */
const PADS = [[0.036, -0.004, -0.018, 0.0115], [0.037, -0.006, 0.012, 0.0115], [0.038, 0.004, 0.034, 0.0105], [0.027, 0.028, -0.018, 0.0145], [0.036, 0.04, 0.03, 0.0125], [0.031, 0.05, 0.004, 0.0135]];
const NONE = { x: 0, y: 0, z: 0, w: 1 }, FISTS = 6, WRIST = v3(0.04, 0.068, 0.02);
const SOLID = ((0xffff << 16) | M.STATIC | M.STEPS | M.GLASS | M.PROP) >>> 0, FEEL = ((0xffff << 16) | M.STATIC | M.STEPS | M.GLASS | M.PROP | M.DOOR | M.LEAF | M.RAG) >>> 0;
export const SIDE = { right: 1, left: -1 }, FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb'];

// ---------------------------------------------------------------- how a hand sits on things
// The hand's own frame is the controller's grip: the middle of the fist at 0, -z up along a held handle (the trigger-finger
// side), +x out of the back of the right hand and out of the palm of the left one, fingers along -y, the wrist at +y.
export const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(...x), v3(...y), v3(...z)));
/** Round a handle that leans back by so many degrees. */
export const onHandle = a => basis([1, 0, 0], [0, Math.sin(a * DEG), Math.cos(a * DEG)], [0, -Math.cos(a * DEG), Math.sin(a * DEG)]);
export const HAND_ON_GRIP = onHandle(18);
export const HAND_ON_FRONT = basis([0, -1, 0], [1, 0, 0], [0, 0, 1]), HAND_ON_TOP = basis([0, 1, 0], [1, 0, 0], [0, 0, -1]);      // from below, and from above, each from the hand's own side
/** A hold made for the right hand, for the left: the mirror image across the thing's middle. */
export const mirrorQ = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);
/** The palm's middle and which way it faces, for a hand as it is held. */
export const PALM = v3(0.02, -0.03, -0.004);

/** How far each finger closes (trigger finger, middle, ring, little, then thumb up and thumb around), from open (0) to a fist (1). */
export const POSE = {
  around: [0.78, 0.8, 0.82, 0.84, 0, 0.75], cup: [0.6, 0.62, 0.62, 0.62, 0, 0.5], mag: [0.8, 0.83, 0.86, 0.9, 0, 0.78], phone: [0.5, 0.55, 0.6, 0.65, 0, 0.45], rack: [0.9, 0.92, 0.92, 0.92, 0, 0.9], pinch: [0.62, 0.74, 0.86, 0.94, 0, 0.62],
  prop: [0.72, 0.74, 0.76, 0.78, 0, 0.6], point: [0, 1, 1, 1, 0, 0.7], nade: [0.55, 0.6, 0.64, 0.7, 0, 0.5], knife: [0.92, 0.94, 0.95, 0.96, 0, 0.92], bar: [0.86, 0.88, 0.9, 0.92, 0, 0.8], edge: [0.34, 0.34, 0.36, 0.4, 0, 0.12], cloth: [0.88, 0.9, 0.92, 0.94, 0, 0.85], open: [0, 0, 0, 0, 0, 0],
};
/** Which way the palm looks, as it would lie flat on a table (the ball of the thumb is thicker than the rest). */
const FACE = v3(-0.955, -0.155, 0.25).normalize();

/** The model ends right at the wrist, in a crumpled way. This makes the wrist longer and cuts it off flat, like a clean slice. */
const ARM = v3(-0.03, 0.961, 0.275).normalize(), WRISTS = [0.06, 0.0785, 0.106];
function trim(sk, inv) {
  const g = sk.geometry, n = g.attributes.position.count, at = v3(), e = v3(), T = new Float32Array(n), A = {}, I = [...g.index.array], [t0, t1, end] = WRISTS, k = (end - t0) / (t1 - t0); for (const a of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) { const B = g.attributes[a], z = B.itemSize, L = A[a] = []; for (let i = 0; i < n; i++) for (let c = 0; c < z; c++) L.push(B.getComponent(i, c)); }
  const hand = (i, p) => { sk.applyBoneTransform(i, p); return p.applyMatrix4(sk.matrixWorld).applyMatrix4(inv); }; let L = null, up = null, skin = 0, best = 9;
  for (let i = 0; i < n; i++) { const p = v3().fromArray(A.position, i * 3), q = hand(i, p.clone()), t = T[i] = q.dot(ARM); if (t < t0) continue;
    // from the hand's frame back to the model's own: the same for the whole wrist, which hangs on one bone
    if (!L) { const c = [0, 1, 2].map(a => hand(i, e.copy(p).setComponent(a, p.getComponent(a) + 1).clone()).sub(q)); L = new THREE.Matrix3().set(c[0].x, c[1].x, c[2].x, c[0].y, c[1].y, c[2].y, c[0].z, c[1].z, c[2].z).invert(); up = ARM.clone().applyMatrix3(L); } const to = Math.min(end, t0 + (t - t0) * k); p.addScaledVector(up, to - t).toArray(A.position, i * 3); if (Math.abs(t - 0.07) < best && q.x > 0.05) { best = Math.abs(t - 0.07); skin = i; } }
  // the slice itself: its own corners, so that its edge is sharp, in one plain colour of skin
  const own = new Map(), face = up.clone().normalize(); for (let t = 0; t < I.length; t += 3) if (T[I[t]] >= t1 && T[I[t + 1]] >= t1 && T[I[t + 2]] >= t1) for (let c = 0; c < 3; c++) { const i = I[t + c]; let m = own.get(i); if (m === undefined) { m = A.position.length / 3; own.set(i, m); for (let a = 0; a < 3; a++) { A.position.push(A.position[i * 3 + a]); A.normal.push(face.getComponent(a)); } A.uv.push(A.uv[skin * 2], A.uv[skin * 2 + 1]); for (let a = 0; a < 4; a++) { A.skinIndex.push(A.skinIndex[i * 4 + a]); A.skinWeight.push(A.skinWeight[i * 4 + a]); } } I[t + c] = m; }
  const o = new THREE.BufferGeometry(); for (const a in A) o.setAttribute(a, a === 'skinIndex' ? new THREE.Uint16BufferAttribute(A[a], 4) : new THREE.Float32BufferAttribute(A[a], g.attributes[a].itemSize)); o.setIndex(I); o.computeBoundingSphere(); sk.geometry = o;
}

/** A left hand is a right one in a mirror. */
export const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1), UNIT = new THREE.Matrix4();

export class Hands {
  constructor(vr) { this.vr = vr; this.kit = null; this.feel = new Feel(); this.near = null; }

  async load() {
    if (this.kit) return; const g = await loadModel('vr'); g.scene.updateMatrixWorld(true); const kit = {}, S = this.vr.scene;
    // the right hand as it was made, the left one its mirror image
    for (const side of ['right', 'left']) {
      const node = side === 'right' ? g.scene : cloneSkinned(g.scene), glove = new THREE.Group(), flip = new THREE.Group(), parts = []; let sk = null; flip.add(node); glove.add(flip); if (side === 'left') flip.scale.x = -1;
      node.traverse(o => { if (o.isMesh) { parts.push(o); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } if (o.isSkinnedMesh) sk = o; });
      glove.visible = false; S.add(glove); glove.updateMatrixWorld(true); const bone = n => sk.skeleton.getBoneByName(n), J = {}, tip = {};
      for (const f of FINGERS) { J[f] = [1, 2, 3].map(i => ({ b: bone(`${f}_0${i}R`) })); tip[f] = bone(`${f}_03R_end`); }
      const K = kit[side] = { glove, parts, J, tip }; if (side === 'right') { this.sk = new Skeleton(K); this._palm(sk, K); trim(sk, glove.matrixWorld.clone().invert()); } else sk.geometry = kit.right.parts.find(o => o.isSkinnedMesh).geometry;
    }
    this.kit = kit;
  }
  /** What is solid of a hand: the palm as it is, and with the fingers closed the whole fist. */
  _palm(sk, K) {
    const names = sk.skeleton.bones.map(b => b.name), P = sk.geometry.attributes.position, I = sk.geometry.attributes.skinIndex, W = sk.geometry.attributes.skinWeight, inv = K.glove.matrixWorld.clone().invert(), v = v3(), skin = {}, L = [];
    for (let i = 0; i < P.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > w) { w = W.getComponent(i, k); b = I.getComponent(i, k); } if (!/^hand|base/.test(names[b]) && names[b] !== 'thumb_01R') continue; v.fromBufferAttribute(P, i); sk.applyBoneTransform(i, v); v.applyMatrix4(sk.matrixWorld).applyMatrix4(inv); if (v.y < -0.021 || v.y > 0.066) continue; L.push(v.clone()); const key = Math.round(v.y * 90) + ',' + Math.round(v.z * 90), o = skin[key]; if (!o || v.x < o.x) skin[key] = v.clone(); }
    this.skin = Object.values(skin).filter(p => p.x < 0.036 && p.y < 0.058 && p.y > -0.019);      // the palm's skin, for laying it against things
    // skin is soft: the ball of the thumb gives most
    for (const p of L) if (p.x < 0.03) p.x += 0.0022 + 0.0035 * smoothstep(0.02 - p.x, 0, 0.011); const D = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996; D.push(v3(Math.cos(a) * r, y, Math.sin(a) * r)); } this.fists = { right: [], left: [] };
    for (let k = 0; k <= FISTS; k++) { const g = k / FISTS, B = []; if (g > 0.6) for (let i = 0; i < 4; i++) { const S = this.sk.place(i, bend(i, g)).S; for (let n = 0; n < S.length; n += 4) B.push([v3(S[n], S[n + 1], S[n + 2]), S[n + 3] - 0.0015]); }
      const seen = new Set(), O = []; for (const d of D) { let best = -9, at = null; for (const p of L) { const q = p.dot(d); if (q > best) { best = q; at = p; } } for (const [c, r] of B) { const q = c.dot(d) + r; if (q > best) { best = q; at = c.clone().addScaledVector(d, r); } } const key = at.toArray().map(x => Math.round(x * 2000)).join(); if (!seen.has(key)) { seen.add(key); O.push(at); } }
      for (const side of ['right', 'left']) this.fists[side].push(still(new RAPIER.ConvexPolyhedron(new Float32Array(O.flatMap(p => [p.x * SIDE[side], p.y, p.z])), null))); }
  }
  /** A controller has come on. */
  add(side, grip, ray, src) {
    const L = this.vr.hands, old = L[side]; if (old) { old.src = src; old.grip = grip; old.ray = ray; return old; }
    const K = this.kit[side], W = game.phys.world, body = W.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), s = SIDE[side], col = W.createCollider(RAPIER.ColliderDesc.convexHull(this.fists[side][0].vertices).setCollisionGroups(GROUP.hand), body); K.glove.visible = true;
    return (L[side] = { side, s, grip, ray, src, glove: K.glove, parts: K.parts, K, A: LONG.map((_, i) => bend(i, 0.15)), W: THUMB.open.map(w => w.clone()), T: LONG.map((_, i) => bend(i, 0.15)), TW: THUMB.open.map(w => w.clone()), free: bend(0, 0), back: 0, wall: v3(), g: 0, give: Q(), press: 0, rest: 0, body, col, to: v3(), rel: v3(), at: v3(), pos: v3(), q: Q(), aimQ: Q(), was: v3(), vel: v3(), spin: v3(), now: v3(), log: [], fresh: true, off: 0, hold: null, sq: 0, tr: 0, lo: false, hi: false, tight: false, touch: null, punchT: 0, pokeT: 0 });
  }
  /** A controller has gone to sleep, or VR is over. */
  remove(side) { const H = this.vr.hands[side]; if (!H) return; H.glove.visible = false; game.phys.removeBody(H.body); delete this.vr.hands[side]; }
  show(on) { for (const H of Object.values(this.vr.hands)) { H.glove.visible = on; if (!on) H.col.setEnabled(false); H.fresh = true; } }
  buzz(H, k, ms) { const r = this.vr.set.rumble; if (!r) return; try { H?.src?.gamepad?.hapticActuators?.[0]?.pulse?.(Math.min(1, k * r), ms); } catch { /* no rumble */ } }

  // ---------------------------------------------------------------- where the hand is
  /** Read the controller, and bring the hand to it as far as the walls allow. */
  read(H, rdt) {
    const b = H.src?.gamepad?.buttons || []; H.trWas = H.tr; H.tr = b[0]?.value || 0; H.sq = b[1]?.value || 0; H.loWas = H.lo; H.hiWas = H.hi; H.lo = !!b[4]?.pressed; H.hi = !!b[5]?.pressed; H.on3 = [3, 4, 5, 6].some(i => b[i]?.touched || b[i]?.pressed); H.onT = !!b[0]?.touched || H.tr > 0.05;
    // headsets turn the grip differently; the pointing ray is the same everywhere, and a hand on it is a hand on a gun
    H.grip.matrixWorld.decompose(H.to, _q, _a); H.ray.matrixWorld.decompose(_b, H.aimQ, _a); H.q.copy(H.aimQ).multiply(HAND_ON_GRIP); H.was.copy(H.pos); this._wrist(H, rdt);
    if (H.fresh) { this._straight(H); H.fresh = false; H.was.copy(H.pos); } else { this._slide(H, rdt); this._off(H); }
    this._speed(H, rdt);
  }
  /** Pressed against something flat, your wrist gives, until the palm lies on it. */
  _wrist(H, rdt) {
    const n = H.touch?.n || (H.back > 0.3 ? H.wall : null), G = _q2.identity(); if (n && !H.hold && H.g < 0.45) { const N = _a.copy(FACE); N.x *= H.s; N.applyQuaternion(H.q); const to = _b.copy(n).negate(), c = clamp(N.dot(to), -1, 1), a = Math.acos(c); if (a < 1.95) { const w = Math.max(smoothstep(H.press, 0.002, 0.04), 0.75 * smoothstep(H.back, 0.35, 0.95)), x = _d.crossVectors(N, to); if (x.lengthSq() > 1e-6 && w > 0) { x.normalize().applyQuaternion(_q.copy(H.q).invert()); G.setFromAxisAngle(x, Math.min(a, 1.35) * w); } } }
    H.give.slerp(G, 1 - Math.exp(-(G.w > 0.9999 ? 9 : 15) * rdt)); if (H.give.w > 0.99999) return; const w = _a.set(WRIST.x * H.s, WRIST.y, WRIST.z), at = _b.copy(w).applyQuaternion(H.q); H.q.multiply(H.give); H.to.add(at).sub(w.applyQuaternion(H.q));
  }
  /** Straight from your eyes: as far towards the controller as nothing is in the way. */
  _straight(H) { const o = this.vr.eye, l = _d.copy(H.to).sub(o).length(); H.pos.copy(H.to); if (l < 0.02) return; const h = game.phys.ray(o, _d.divideScalar(l), l + 0.03, GROUP.staticOnly); if (h && h.t < l + 0.03) H.pos.copy(o).addScaledVector(_d, Math.max(0.05, h.t - 0.05)); H.off = 0; H.touch = null; H.press = 0; }
  /** From where it was to where the controller is: it stops at what is solid and slides along it, like a real hand. */
  _slide(H, rdt) {
    const W = game.phys.world, at = H.pos, left = _d.copy(H.to).sub(at), hold = H.hold?.p?.body, heavy = c => { const p = c.parent(); if (!p || p === hold) return !p; return !p.isDynamic() || p.mass() > 70; }; H.touch = null; let into = 0;
    if (left.length() > 1.5) return this._straight(H); const F = this.fists[H.side][Math.round(H.g * FISTS)], q = H.q;
    // it has turned or closed, or something has come into it: out of it first
    for (let i = 0; i < 3; i++) { const L = (this.list ||= []); L.length = 0; W.intersectionsWithShape(at, q, F, c => { L.push(c); return L.length < 12; }, undefined, SOLID, undefined, undefined, heavy); let d = -1e-4, n = null; for (const c of L) { const k = c.contactShape(F, at, q, 0); if (k && k.distance < d) { d = k.distance; n = k.normal1; _n.set(n.x, n.y, n.z); H.touch = { n: _n.clone(), owner: game.phys.owners.get(c.handle) || null }; } } if (!n) break; at.addScaledVector(_n, Math.min(-d, 0.12) + 2e-4); }
    left.copy(H.to).sub(at); if (H.touch) { const k = H.touch.n.dot(left); if (k < 0) left.addScaledVector(H.touch.n, -k); }
    for (let i = 0; i < 4; i++) {
      const l = left.length(); if (l < 1e-5) break; const h = W.castShape(at, q, left, F, 0, 1, false, undefined, SOLID, undefined, undefined, heavy); if (!h) { at.add(left); break; }
      const t = Math.max(0, h.time_of_impact - 0.0006 / l); at.addScaledVector(left, t); left.multiplyScalar(1 - t); _n.set(h.normal1.x, h.normal1.y, h.normal1.z); if (_n.dot(left) > 0) _n.negate(); const k = _n.dot(left); into = Math.max(into, -k); left.addScaledVector(_n, -k).addScaledVector(_n, 0.0002);
      H.touch = { n: _n.clone(), owner: game.phys.owners.get(h.collider.handle) || null };
    }
    // glass gives way to a fast fist
    if (H.touch?.owner?.smash && H.vel.length() > 2.6) H.touch.owner.smash(H.pos.clone(), _a.copy(H.vel).normalize().clone(), game.player);
    if (H.touch && !H.touched && into > 0.004) this.buzz(H, clamp(H.vel.length() * 0.25, 0.12, 0.6), 18); H.touched = !!H.touch; H.press = H.touch ? Math.max(0, _a.copy(at).sub(H.to).dot(H.touch.n)) : 0;
    // left behind round a corner: after a moment it comes back to the controller
    H.off = at.distanceTo(H.to) > 0.4 ? H.off + rdt : 0; if (H.off > 0.3) this._straight(H);
  }
  /** How fast your own hand moves and turns, whatever your body does: over the last tenth of a second for throwing, and right now for hitting. */
  _speed(H, rdt) {
    const V = this.vr, L = H.log, t = V.clock, e = L.length > 14 ? L.shift() : { p: v3(), q: new THREE.Quaternion(), t: 0 }, was = L[L.length - 1]; e.p.copy(H.grip.position); e.q.copy(H.ray.quaternion).multiply(HAND_ON_GRIP); e.t = t; L.push(e); if (was && t > was.t) V.turned(H.now.copy(e.p).sub(was.p).divideScalar(t - was.t)); else H.now.set(0, 0, 0); if (H.now.lengthSq() > 900) H.now.setLength(30);
    let a = L[0]; for (const o of L) if (t - o.t <= 0.1) { a = o; break; } const dt = t - a.t; if (dt < 0.004) { H.vel.copy(H.now); H.spin.set(0, 0, 0); return; }
    V.turned(H.vel.copy(e.p).sub(a.p).divideScalar(dt)); if (H.vel.lengthSq() > 625) H.vel.setLength(25); _q.copy(a.q).invert().premultiply(e.q); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = Math.sqrt(Math.max(0, 1 - _q.w * _q.w)), an = 2 * Math.acos(clamp(_q.w, -1, 1)); if (s > 1e-4) V.turned(H.spin.set(_q.x, _q.y, _q.z).multiplyScalar(an / s / dt)); else H.spin.set(0, 0, 0);
  }
  /** The speed to throw with: people let go a moment after the fastest part of the swing, so that part counts. */
  fling(H, out = v3()) {
    const L = H.log, t = this.vr.clock, V = []; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], d = b.t - a.t; if (t - b.t > 0.13 || d < 0.002) continue; V.push(b.p.clone().sub(a.p).divideScalar(d)); } if (!V.length) return out.copy(H.vel);
    V.sort((a, b) => b.lengthSq() - a.lengthSq()); const n = Math.max(1, Math.ceil(V.length / 2)); out.set(0, 0, 0); for (let i = 0; i < n; i++) out.add(V[i]); this.vr.turned(out.divideScalar(n)); const l = out.length(); return out.setLength(Math.min(26, l * (l > 2 ? 1.25 : 1)));
  }
  /** What pushes things about goes where the hand is, unless the hand holds something. */
  place(H) { H.col.setEnabled(!H.hold && this.vr.on); H.body.setNextKinematicTranslation({ x: H.pos.x, y: H.pos.y, z: H.pos.z }); H.body.setNextKinematicRotation({ x: H.q.x, y: H.q.y, z: H.q.z, w: H.q.w }); }

  // ---------------------------------------------------------------- what the fingers do
  /** Holding something, they lie on it, and the trigger finger on the trigger; loosen your grip and they lift. Empty, they follow the
   *  controller: grip closes the last three, the trigger finger points unless it is on the trigger, and the thumb sticks up unless it
   *  is on a button or the stick. What they meet stops them; what they are pushed against bends them back. */
  fingers(H, rdt) {
    const h = H.hold, s = H.sq, K = this.sk, T = H.T, W = H.TW; let fast = 24, g = 0; H.back = damp(H.back, 0, 12, rdt);
    if (h?.fit) this._held(H, h, h.fit); else if (h) { const w = h.pose?.(H) || POSE[h.type] || POSE.prop; for (let i = 0; i < 4; i++) { bend(i, w[i], T[i]); T[i][3] *= 0.4; } this._thumbs(W, w[4], w[5]); g = 1; }
    else {
      const point = this.vr.pointing(H), on = H.onT, C = _w; if (H.open) C[0] = C[1] = C[2] = C[3] = 0; else if (point) { C[0] = 0; C[1] = C[2] = C[3] = 0.96; } else { C[0] = on ? 0.32 + H.tr * 0.68 : s > 0.4 ? 0 : 0.13; C[1] = lerp(0.19, 1, s); C[2] = lerp(0.23, 1, s); C[3] = lerp(0.26, 1, s); }
      const near = this._feel(H, C), F = this.feel; g = (C[1] + C[2]) / 2; bend(0, C[0], H.free); let back = 0; for (let i = 0; i < 4; i++) { bend(i, C[i], T[i]); if (near) { const b = this._meet(i, C[i], T[i], F); if (b > 0.1) { back = Math.max(back, b); fast = 48; } } } if (back > H.back) H.back = damp(H.back, back, 30, rdt);
      // the thumb: on a button, up, or at rest; across the fingers of a fist; and on what is under it
      let to = point ? THUMB.over : H.on3 ? (s > 0.5 ? THUMB.over : THUMB.press) : s > 0.5 && !H.open ? THUMB.up : THUMB.open; const over = to === THUMB.over; K.lay(T); if (!near && !over) for (let k = 0; k < 3; k++) W[k].copy(to[k]); else {
        let from = null, most = -9; for (const w of over ? [THUMB.press, THUMB.side, THUMB.up] : [THUMB.open, THUMB.side, THUMB.up, THUMB.flat]) { const r = Math.min(...K.thumbRoom(w, near ? F : null, over)); if (r >= 0) { from = w; most = 0; break; } if (r > most) { most = r; from = w; } } if (near && to === THUMB.open) to = THUMB.press; if (most < 0) for (let k = 0; k < 3; k++) W[k].copy(from[k]); else K.thumb(from, to, near ? F : null, over, W); }
    }
    H.g = damp(H.g, h ? 1 : clamp(g, 0, 1), 18, rdt); const k = 1 - Math.exp(-fast * rdt), A = H.A; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) A[i][j] += (T[i][j] - A[i][j]) * k; for (let j = 0; j < 3; j++) H.W[j].slerp(W[j], k); K.set(H.K.J, A, H.W);
  }
  /** The old way to say how a hand is closed, in six numbers, for the thumb: up, and round. */
  _thumbs(W, up, round) { for (let k = 0; k < 3; k++) W[k].copy(THUMB.open[k]).slerp(THUMB.up[k], up).slerp(THUMB.wrap[k], round); }
  /** Finger i of an empty hand near something, wanting to be `c` closed. Gives back how far it had to bend back, in radians. */
  _meet(i, c, to, F) {
    const K = this.sk, from = bend(i, 0, _f0), g = K.room(i, from, F); if (Math.min(g[0], g[1], g[2]) >= 0) { K.close(i, from, to.slice(), F, to); return 0; }
    if (c < 0.5 && K.side(i, from, F) > -0.35) { const was = from[0]; K.give(i, from, F, 1, to); return Math.max(0, was - to[0]); } const r = K.room(i, to, F); if (Math.min(r[0], r[1], r[2]) < 0) K.give(i, to.slice(), F, -1, to); return 0;
  }
  /** What is near an empty hand: flat pieces of the world where its fingers point, and what the other hand holds. True if there is anything. */
  _feel(H, C) {
    const F = this.feel.clear(), W = game.phys.world, s = H.s, q = H.glove.quaternion, p = H.glove.position, K = this.sk, inv = _q3.copy(q).invert(), mid = _a.set(0.03 * s, -0.05, -0.012).applyQuaternion(q).add(p); const O = this.vr.other(H);
    if (W.intersectionWithShape(mid, NONE, (this.reach ||= new RAPIER.Ball(0.125)), undefined, FEEL)) {
      const see = (o, d, l, k) => { const a = _b.set(o.x * s, o.y, o.z).applyQuaternion(q).add(p), v = _c.set(d.x * s, d.y, d.z).applyQuaternion(q), r = game.phys.ray(a, v, l, FEEL); if (!r || r.t < 1e-3) return 9; const t = r.t; const n = _d.copy(r.normal).applyQuaternion(inv), c = _e.copy(r.point).sub(p).applyQuaternion(inv); F.plane(n.x * s, n.y, n.z, c.x * s, c.y, c.z); if (k >= 0) { this._nudge(H, r, k); H.wall.copy(r.normal); } return t; };
      for (let i = 0; i < 4; i++) { const f = K.plane(K.f[i], 0.7); for (const [a, l] of RAYS) { const c = Math.cos(a), n = Math.sin(a), t = see(f.p0, _g.set(f.fx.x * c + f.px.x * n, f.fx.y * c + f.px.y * n, f.fx.z * c + f.px.z * n), l, a === 0 ? i : -1); if (a === 0 && t < 1 && C[i] < 0.45) C[i] *= smoothstep(t, f.L[0] + f.L[1] + f.L[2], 0.148); } }      // reaching for it, a finger straightens
      for (const w of [THUMB.open, THUMB.press]) { const P = K.thumbAt(w); see(P[1], _g.copy(P[3]).sub(P[1]).normalize(), 0.065, -1); }
    }
    if (O?.hold) this._other(O, p, q, H.side, F); return F.any;
  }
  /** What the other hand holds, if it is near: a gun, a magazine or the phone. */
  _other(O, p, q, side, F) {
    const h = O.hold, G = h.G; if (G?.S) { if (!G.S.body.ready || !G.obj.visible) return; const M = this.frame(side, p, q, G.obj.matrixWorld, _m3); _g.set(0.03, -0.05, -0.012).applyMatrix4(M); if (G.S.body.at(_g.x, _g.y, _g.z) < 0.14) this.vr.arms._touch(F, G, M, false); return; }
    if (h.solid?.ready && h.obj) { const M = this.frame(side, p, q, h.obj.matrixWorld, _m3); if (h.top) M.premultiply(_m.makeTranslation(h.top.x, h.top.y, h.top.z)); F.solid(h.solid, M); }
  }
  /** The palm does not go through it either: out to its surface. */
  _off(H) {
    const O = this.vr.other(H); if (!O?.hold || H.hold || H.sq > 0.35) return; const F = this.feel.clear(); this._other(O, H.pos, H.q, H.side, F); if (!F.m) return; let low = 0, at = null; for (const c of PADS) { const d = F.at(c[0], c[1], c[2]) - c[3]; if (d < low) { low = d; at = c; } } if (!at) return; F.way(at[0], at[1], at[2], _g); H.pos.add(_g.set(_g.x * H.s, _g.y, _g.z).applyQuaternion(H.q).multiplyScalar(Math.min(-low, 0.035)));
  }
  /** A finger against something loose pushes it a little. */
  _nudge(H, r, i) { const b = r.collider.parent(); if (!b?.isDynamic?.() || r.t > 0.088 || H.A[i][0] > 0.6) return; const k = clamp((0.092 - r.t) * 26, 0, 1) * 0.012 * Math.min(b.mass(), 6); b.applyImpulseAtPoint({ x: -r.normal.x * k, y: -r.normal.y * k, z: -r.normal.z * k }, r.point, true); }
  /** From the frame of a hand (always as if it were a right one) to that of a thing. */
  frame(side, p, q, M, out = _m2) { return out.copy(M).invert().multiply(_m.compose(p, q, S1)).multiply(side === 'left' ? MIRROR : UNIT); }

  // ---------------------------------------------------------------- holding
  /** Close a hand round what is in its Feel. to: how far each finger may close; from: how open it starts; thumb: how it comes down. */
  grasp({ to = [1, 1, 1, 1], from = 0, spread = 0.12, thumb = THUMB.round, start = [THUMB.wide, THUMB.out, THUMB.low, THUMB.side], touch = true, seek = false } = {}, F = this.feel) {
    const K = this.sk, A = [], bad = r => Math.min(r[0], r[1], r[2]) < 0; for (let i = 0; i < 4; i++) {
      const at = c => { const a = bend(i, c); a[3] = Math.min(a[3], spread); return a; }, o = [0, 0, 0, 0]; let c = Array.isArray(from) ? from[i] : from, a = at(c);
      // straight fingers do not always fit: they come in curled past what is in front, or bent back over what is thick
      if (bad(K.room(i, a, F))) { if (K.side(i, a, F) > 0.4) K.give(i, a.slice(), F, 1, a); else { let ok = false; for (let q = c + 0.06; q < 0.9; q += 0.06) if (!bad(K.room(i, at(q), F))) { a = at(q); ok = true; break; } if (!ok) K.give(i, a.slice(), F, 1, a); } }
      const b = bend(i, to[i]); b[3] = Math.min(b[3], spread); K.close(i, a, b, F, o);
      // in a narrow place a finger has to be half closed before it goes in: take the way that brings it furthest round
      if (seek && (i || to[0] > 0.9)) { let best = o[0] + o[1] + o[2]; const t = [0, 0, 0, 0]; for (let q = c + 0.15; q < 0.85; q += 0.15) { a = at(q); if (bad(K.room(i, a, F))) continue; K.close(i, a, b, F, t); const w = t[0] + t[1] + t[2]; if (w > best + 0.35) { best = w; for (let k = 0; k < 4; k++) o[k] = t[k]; } } }
      A.push(o); }
    K.lay(A); const W = [Q(), Q(), Q()], low = w => Math.min(...K.thumbRoom(w, F, touch)); let s = null, most = -9; for (const w of start) { const r = low(w); if (r >= 0) { s = w; most = 0; break; } if (r > most) { most = r; s = w; } } if (most < -0.0068) for (const w of [THUMB.side, THUMB.up, THUMB.open, THUMB.flat]) { const r = low(w); if (r > most) { most = r; s = w; } if (r >= 0) break; } K.thumb(s, thumb, F, touch, W); return { A, W };
  }
  /** A hold on things that stay as they are in the hand. list: [Solid, from the hand's frame to its own, how far it has slid]. The palm is
   *  laid against them first, if it may move (along). Gives back what _held needs. */
  fitTo(list, opts = {}, { along = null, most = 0.02, o = v3(), pull = 0.012 } = {}) {
    const F = this.feel, put = q => { F.clear(); for (const [S, M, dz] of list) F.solid(S, q ? M.clone().multiply(_m.makeTranslation(q.x, q.y, q.z)) : M, dz || 0); }; put(null); if (along) { o = this.settle(F, along, most, o, pull); put(o); } const f = this.grasp(opts, F); f.o = along ? o : null; return f;
  }
  /** The same thing in the same hand is worked out once. */
  known(key, make) { const K = (this.kept ||= new Map()); if (!K.has(key)) K.set(key, make()); return K.get(key); }
  /** The shape of a small thing, from its model. */
  solidOf(key, obj, cell = 0.003, keep = null) { return this.known('solid ' + key, () => { const S = new Solid(soup(obj, obj, keep), cell); S.work(); return S; }); }
  /** Things of the physics, in the world: M takes the hand's frame there. */
  bodies(cols, M) { return [[{ at: (x, y, z) => { let d = 1; for (const c of cols) { const q = c.projectPoint({ x, y, z }, false); if (!q) continue; const l = Math.hypot(q.point.x - x, q.point.y - y, q.point.z - z), e = q.isInside ? -l : l; if (e < d) d = e; } return d; } }, M, 0]]; }
  /** Round a bar of this thickness, through the fist; and flat on the top of an edge, with the fingers over it. */
  onBar(r) { return this.known('bar ' + r, () => this.fitTo([[Bar(r), UNIT]], { seek: true }, { along: [v3(1, 0, 0)], most: 0.02 })); }
  onEdge() { return this.known('edge', () => { this.feel.clear().plane(1, 0, 0, -0.012, 0, 0, 0.4); return this.grasp({ to: [0.75, 0.75, 0.75, 0.75], spread: 0.5, start: [THUMB.side], thumb: THUMB.press }, this.feel); }); }
  /** From the hand's frame to the world, with the hand here. */
  world(H, p = H.pos, q = H.q) { return new THREE.Matrix4().compose(p, q, S1).multiply(H.side === 'left' ? MIRROR : UNIT); }

  /** The fingers on what they hold: a looser grip lifts them a little, the trigger finger goes to the trigger, the thumb lifts off the buttons. */
  _held(H, h, fit) {
    const T = H.T, W = H.TW, s = H.sq, soft = h.stay ? 0.55 + 0.45 * s : 1 - 0.35 * (1 - smoothstep(s, 0.3, 0.75)); for (let i = 0; i < 4; i++) { const f = fit.A[i], o = bend(i, 0.1, _f0); let k = i ? soft : H.onT ? 1 : 0.72; if (!i && fit.trig) { const a = H.onT ? fit.trig[0] : fit.rest, b = fit.trig[1], t = H.onT ? H.tr : 0; for (let j = 0; j < 4; j++) T[0][j] = lerp(a[j], b[j], t); continue; } for (let j = 0; j < 4; j++) T[i][j] = lerp(o[j], f[j], j === 3 ? 1 : k); }
    if (fit.o) H.glove.position.add(_g.set(fit.o.x * H.s, fit.o.y, fit.o.z).applyQuaternion(H.glove.quaternion)); if (fit.q) H.glove.quaternion.multiply(H.s > 0 ? fit.q : _q.set(fit.q.x, -fit.q.y, -fit.q.z, fit.q.w));
    const lift = fit.up || THUMB.side, k = H.on3 || !fit.lift ? 1 : 0.55; for (let j = 0; j < 3; j++) W[j].copy(lift[j]).slerp(fit.W[j], k);
  }
  /** Lay the palm against a thing: how far to move the hand (its own frame) so that the skin touches and does not go in. along: only
   *  these ways; o: from here; most: no further than this; pull: skin further away than this is left alone. */
  settle(F, along = [v3(1, 0, 0)], most = 0.03, o = v3(), pull = 0.012, soft = 0.0025) {
    const o0 = o.clone(), cost = q => { let c = 0; for (const p of this.skin) { const d = F.at(p.x + q.x, p.y + q.y, p.z + q.z) + soft; c += d < 0 ? d * d * 40 : Math.min(d, pull) ** 2; } return c / this.skin.length; }; let best = cost(o); for (let st = most / 2; st > 0.0004; st /= 2) for (let again = true, n = 0; again && n < 8; n++) { again = false; for (const a of along) for (const s of [1, -1]) { const q = _g.copy(o).addScaledVector(a, s * st); if (q.distanceTo(o0) > most) continue; const c = cost(q); if (c < best - 1e-9) { best = c; o.copy(q); again = true; } } } o.cost = best; return o;
  }

  /** Where a hand's pointing fingertip would be in the world, if nothing had stopped it. */
  tip(H, out) { const P = this.sk.place(0, H.hold ? H.A[0] : H.free).P[3]; return out.set(P.x * H.s, P.y, P.z).applyQuaternion(H.glove.quaternion).add(H.glove.position); }
  /** The middle of the palm and the way it faces. */
  palm(H, at, dir) { at.set(PALM.x * H.s, PALM.y, PALM.z).applyQuaternion(H.q).add(H.pos); dir?.set(-H.s, 0, 0).applyQuaternion(H.q); return at; }
}
const _w = [0, 0, 0, 0], _f0 = [0, 0, 0, 0], _g = v3(), RAYS = [[-0.85, 0.1], [0, 0.15], [0.9, 0.105], [1.75, 0.075]];
/** A shape whose copy inside the physics is made once and kept. */
function still(s) { const r = s.intoRaw(), k = Object.create(Object.getPrototypeOf(r)); k.__wbg_ptr = r.__wbg_ptr; k.free = () => {}; s.keep = r; s.intoRaw = () => k; return s; }
