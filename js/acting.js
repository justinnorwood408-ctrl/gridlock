// Whole-body acting for the cutscenes. A performance is a list of moments; each says where some parts of the body are: the hips,
// how far the back bends, the head, both hands and both feet. Everything between the moments, and every joint that is not
// mentioned (knees, elbows, shoulders, fingers), is worked out here, on top of what the body does anyway: breathing, standing, walking.
import { THREE, v3, clamp, lerp, DEG, smoothstep } from './core.js';

// x to his left, y up, z ahead of him, in metres from the spot he stands on; angles in degrees, forward, left, over to the left
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = v3(), _b = v3(), _c = v3(), _d = v3(), _f = v3(), _n = v3(), _p = v3(), SIDES = ['L', 'R'];
const turn = (v, k, out) => out.setFromEuler(_e.set(v[0] * DEG * k, v[1] * DEG * k, v[2] * DEG * k, 'YXZ'));
const PARTS = ['hip', 'tilt', 'back', 'head', 'LH', 'RH', 'LF', 'RF', 'shrug'];

/** list: [[seconds, { hip, tilt, back, head, shrug, LH, RH, LF, RF }], ...]. A hand: { p, f, n, c, e, b }: where the wrist is, where the
 *  fingers point, where the palm faces, how closed it is (0 to 1), where the elbow points, and b: what it is measured from: a bone (then p is
 *  a place on the body standing upright), 'gun', or 'lies': the gun where it lay at the start. A foot: [x, y, z, turned out, heel up] and, if wanted, where the knee points.
 *  loop: starts again after so many seconds. gun: [[seconds, where], ...]: { p, r } lying there, 'R' in his right hand, 'own' the way he carries it. arm: from when he counts as armed. */
export function performance(list, { gun = null, arm = 1e9, loop = 0 } = {}) {
  const T = {}; let end = 0; for (const [t, pose] of list) { end = Math.max(end, t); for (const k of PARTS) if (pose[k] !== undefined) (T[k] ||= []).push([t, pose[k]]); } return { T, end, gun, arm, loop };
}
/** The right hand round the grip of a gun, and the left one in front of it, measured from the gun. */
export const GRIP = { b: 'gun', p: [0.0118, -0.0528, 0.0679], f: [0.22, -0.3, -0.93], n: [-0.96, -0.02, -0.24], c: 0.98, t: 0.7 }, FORE = { b: 'gun', p: [-0.0192, -0.0824, -0.043], f: [-0.2, -0.22, -0.95], n: [0.97, 0.02, -0.2], c: 0.62, t: 0.5 };
/** A smooth way through the moments of one part: it never shoots past a moment, and it rests where two moments are the same. read: turns a moment into numbers. */
function along(K, t, read, out) {
  let i = 0; while (i < K.length - 1 && t >= K[i + 1][0]) i++; const A = read(K[i][1]); out.length = A.length; if (t <= K[0][0] || i === K.length - 1) { for (let c = 0; c < A.length; c++) out[c] = A[c]; return out; }
  const B = read(K[i + 1][1]), Z = i > 0 ? read(K[i - 1][1]) : null, Y = i + 2 < K.length ? read(K[i + 2][1]) : null, t0 = K[i][0], t1 = K[i + 1][0], h = t1 - t0, u = (t - t0) / h, u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < A.length; c++) {
    const s = (B[c] - A[c]) / h; let ma = 0, mb = 0; if (Z) { const r = (A[c] - Z[c]) / (t0 - K[i - 1][0]); if (r * s > 0) ma = 2 * r * s / (r + s); } if (Y) { const r = (Y[c] - B[c]) / (K[i + 2][0] - t1); if (r * s > 0) mb = 2 * r * s / (r + s); }
    out[c] = (2 * u3 - 3 * u2 + 1) * A[c] + (u3 - 2 * u2 + u) * h * ma + (-2 * u3 + 3 * u2) * B[c] + (u3 - u2) * h * mb;
  } return out;
}
const plain = v => v, foot = v => (v.length >= 8 ? v : [v[0], v[1], v[2], v[3] || 0, v[4] || 0, 0, 0, 0]), one = v => [v];
const O = {}; for (const k of PARTS) O[k] = [];

const KNEE = 0.058;      // from the middle of a knee to the floor it rests on
/** Where a knee points that may not go into the floor: as close as it can to where it wanted to (in _c). */
function kneeUp(hp, an, g, floor, sg) {
  const u = _a.subVectors(an, hp), D = Math.min(u.length(), g.l1 + g.l2 - 0.001); u.normalize(); const a1 = (g.l1 * g.l1 - g.l2 * g.l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(1e-6, g.l1 * g.l1 - a1 * a1)), E = Math.sqrt(Math.max(1e-6, 1 - u.y * u.y)), up = clamp((floor + KNEE - hp.y - u.y * a1) / (h * E), -1, 1);
  _b.set(-u.x * u.y, 1 - u.y * u.y, -u.z * u.y).divideScalar(E); _f.crossVectors(u, _b); const d = _c.dot(_f); _c.copy(_b).multiplyScalar(up).addScaledVector(_f, (Math.abs(d) > 0.02 ? Math.sign(d) : Math.sign(sg * _f.x) || 1) * Math.sqrt(1 - up * up));
}
/** How far a foot has to come up so that it stands on the floor and not in it: on its front part, or, laid back, on the tip of the shoe. */
function footUp(q, y, g, toe, floor) {
  const b = _a.copy(g.ball).applyQuaternion(q).y, tip = b + _b.copy(toe).applyQuaternion(q).y, fy = _f.set(0, 0, 1).applyQuaternion(q).y, pitch = Math.atan2(-fy, _f.set(0, 1, 0).applyQuaternion(q).y), back = pitch < 0 ? 0 : smoothstep(pitch, 1.6, 1.95); return Math.max(0, floor - y - b, (floor + 0.02 - y - tip) * back);
}
/** The toes stay on the floor while the heel is up. */
function toes(rig, k, floor) {
  const { R, P, M } = rig, q = R['ankle' + k], B = R['ball' + k].copy(q); if (floor === null) return; const f = _a.set(0, 0, 1).applyQuaternion(q), u = _b.set(0, 1, 0).applyQuaternion(q), pitch = Math.atan2(-f.y, u.y); if (pitch < 0.05 || pitch > 1.95) return;
  const high = P['ankle' + k].y + _f.copy(M.leg[k].ball).applyQuaternion(q).y - floor, bend = Math.min(pitch, Math.asin(clamp((high + 0.004) / 0.0965, 0, 1))); B.slerp(_q2.setFromEuler(_e.set(bend, Math.atan2(f.x + u.x, f.z + u.z), 0, 'YXZ')), 1 - smoothstep(pitch, 1.6, 1.95));
}
/** Lay a performance over the pose the body already has. t: seconds into it, w: how much of it, 0 to 1. floor: how high a hard floor is, from where he
 *  stands: knees rest on it and toes bend on it. Without one (deep snow) he sinks in. Returns false when nothing of it is left. */
export function perform(rig, S, t, w = 1, floor = null) {
  if (!S || w <= 0.001) return false; if (S.loop) t %= S.loop; const { R, P, M, B } = rig, r = M.rest, T = S.T;
  // how every part sits on the one before it now: what is not mentioned keeps that
  const rel = rig._rel ||= {}, order = M.body; for (const k of order) { const p = r[k].parent; (rel[k] ||= new THREE.Quaternion()).copy(p ? R[p] : _q.identity()).invert().multiply(R[k]); } const keep = k => R[k].multiplyQuaternions(R[r[k].parent], rel[k]);
  const feet = rig._feet ||= { L: { p: v3(), q: new THREE.Quaternion() }, R: { p: v3(), q: new THREE.Quaternion() } }; for (const k of SIDES) { feet[k].p.copy(P['ankle' + k]); feet[k].q.copy(R['ankle' + k]); }
  const chest0 = (rig._ch ||= new THREE.Quaternion()).copy(R.chest).invert(), chestP = (rig._cp ||= v3()).copy(P.chest);
  if (T.hip) P.root.lerp(_a.fromArray(along(T.hip, t, plain, O.hip)), w); if (T.tilt) R.root.slerp(turn(along(T.tilt, t, plain, O.tilt), 1, _q), w); rig._put('root'); B.root.position.copy(P.root).applyMatrix4(M.rootParentInv);
  // back and head
  const back = T.back && along(T.back, t, plain, O.back), head = T.head && along(T.head, t, plain, O.head); let was = 0;
  for (const [k, s] of [['spine1', 0.3], ['spine2', 0.62], ['chest', 1]]) { rig._pos(k); keep(k); if (back) { _q2.copy(R.root).multiply(turn(back, s, _q)); R[k].slerp(_q2, w); } rig._put(k); was = s; } void was;
  for (const [k, s] of [['neck1', 0.3], ['neck2', 0.62], ['head', 1]]) { rig._pos(k); keep(k); if (head) { _q2.copy(R.chest).multiply(turn(head, s, _q)); R[k].slerp(_q2, w); } rig._put(k); } rig._pos('jaw'); rig._follow('headTop');
  // legs: the feet stay where they were unless the performance moves them
  for (const k of SIDES) {
    const F = T[k + 'F'], g = M.leg[k], an = P['ankle' + k], sg = k === 'L' ? 1 : -1; an.copy(feet[k].p); R['ankle' + k].copy(feet[k].q); _c.set(sg * 0.1, 0, 1).applyQuaternion(_q.copy(R.root)); _c.y = Math.max(_c.y, 0); if (_c.lengthSq() < 0.05) _c.set(0, 0, 1);
    if (F) { const f = along(F, t, foot, O[k + 'F']); an.lerp(_a.set(f[0], f[1], f[2]), w); R['ankle' + k].slerp(turn([f[4], f[3], 0], 1, _q), w); if (Math.abs(f[5]) + Math.abs(f[6]) + Math.abs(f[7]) > 0.01) _c.set(f[5], f[6], f[7]); }
    if (floor !== null) an.y += footUp(R['ankle' + k], an.y, g, M.toe ||= v3().subVectors(r.toeL.p, r.ballL.p).setX(0), floor) * w;
    const hp = P['hip' + k].copy(g.hip).applyQuaternion(R.root).add(P.root), leg = () => rig._limb(hp, _d.copy(an), _c, g.l1, g.l2, P['knee' + k], g.b1, g.b2, R['hip' + k], R['knee' + k], -1); leg(); if (floor !== null && P['knee' + k].y < floor + KNEE - 0.002) { kneeUp(hp, an, g, floor, sg); leg(); }
    rig._pos('ankle' + k); toes(rig, k, floor); rig._pos('ball' + k); for (const n of ['hip', 'knee', 'ankle', 'ball']) rig._put(n + k);
  }
  // the gun is carried by the chest unless a hand has it
  const G = rig.gunRoot, own = rig._own ||= { p: v3(), q: new THREE.Quaternion() }; _q.copy(R.chest).multiply(chest0); own.p.copy(G.position).sub(chestP).applyQuaternion(_q).add(P.chest); own.q.copy(G.quaternion).premultiply(_q);
  const lies = () => {   // where the gun is, once the right hand is where it should be
    const L = S.gun; if (!L) { G.position.copy(own.p); G.quaternion.copy(own.q); return; } let i = 0; while (i < L.length - 1 && t >= L[i + 1][0]) i++;
    const put = (x, o) => { if (x === 'R' && rig.grip) { _a.copy(rig.grip.p).applyQuaternion(R.wristR).add(P.wristR); o.p.copy(_a); o.q.copy(R.wristR).multiply(rig.grip.q); } else if (x.p) { o.p.fromArray(x.p); o.q.setFromEuler(_e.set(x.r[0] * DEG, x.r[1] * DEG, x.r[2] * DEG, 'YXZ')); } else { o.p.copy(own.p); o.q.copy(own.q); } return o; };
    const A = put(L[i][1], rig._ga ||= { p: v3(), q: new THREE.Quaternion() }), next = L[i + 1], u = next && next[2] ? smoothstep(t, next[0] - next[2], next[0]) : 0; if (u > 0) { const Z = put(next[1], rig._gb ||= { p: v3(), q: new THREE.Quaternion() }); A.p.lerp(Z.p, u); A.q.slerp(Z.q, u); } G.position.copy(A.p); G.quaternion.copy(A.q);
  }; if (S.gun?.[0][1].p) { const i = S.gun.findIndex(x => x[0] > t), now = S.gun[(i < 0 ? S.gun.length : i) - 1][1]; if (now.p) lies(); }
  const up = T.shrug ? along(T.shrug, t, one, O.shrug)[0] * w : 0;
  for (const k of ['R', 'L']) {
    if (k === 'L') lies(); const H = T[k + 'H'], A = M.arm[k]; keep('clav' + k); if (up) R['clav' + k].premultiply(_q.setFromAxisAngle(_a.set(0, 0, 1).applyQuaternion(R.chest), (k === 'L' ? 1 : -1) * up)); rig._pos('clav' + k); rig._put('clav' + k); P['shoulder' + k].copy(A.toShoulder).applyQuaternion(R['clav' + k]).add(P['clav' + k]);
    const hang = () => { for (const n of ['shoulder', 'upTwist', 'elbow', 'foreTwist', 'wrist']) { if (n !== 'shoulder') rig._pos(n + k); keep(n + k); } }; if (!H) { hang(); rig._armBones(k); continue; }
    const sg = k === 'L' ? 1 : -1, read = h => {
      const V = [], b = h.b; _p.fromArray(h.p); _f.fromArray(h.f || [0, -1, 0]); _n.fromArray(h.n || [-sg, 0, 0]); _a.fromArray(h.e || [sg * 0.6, -0.5, -0.6]);
      if (b === 'gun') { _p.applyQuaternion(G.quaternion).add(G.position); _f.applyQuaternion(G.quaternion); _n.applyQuaternion(G.quaternion); }
      else if (b === 'lies') { const L = S.gun[0][1]; _q.setFromEuler(_e.set(L.r[0] * DEG, L.r[1] * DEG, L.r[2] * DEG, 'YXZ')); _p.applyQuaternion(_q).add(_d.fromArray(L.p)); _f.applyQuaternion(_q); _n.applyQuaternion(_q); } else if (b) { _p.sub(r[b].p).applyQuaternion(R[b]).add(P[b]); _f.applyQuaternion(R[b]); _n.applyQuaternion(R[b]); _a.applyQuaternion(R.chest); }
      return V.concat(_p.toArray(), _f.toArray(), _n.toArray(), _a.toArray(), h.c ?? 0.3, h.t ?? 0.3);
    };
    // what the arm would do without the performance, to come in and go out softly
    hang(); const w0 = _b.copy(P['wrist' + k]).clone(), qw = R['wrist' + k].clone(), pole0 = P['elbow' + k].clone().sub(P['shoulder' + k]);
    const v = along(H, t, read, O[k + 'H']); _p.set(v[0], v[1], v[2]); _f.set(v[3], v[4], v[5]).normalize(); _n.set(v[6], v[7], v[8]); _n.addScaledVector(_f, -_n.dot(_f)).normalize(); _c.set(v[9], v[10], v[11]).normalize(); if (w < 1) { _p.lerpVectors(w0, _p, w); _c.lerpVectors(pole0.normalize(), _c, w).normalize(); }
    rig._reach(k, _p, _c, _f, _n); if (w < 1) { R['wrist' + k].slerpQuaternions(qw, R['wrist' + k].clone(), w); rig._armBones(k); } if (w > 0.35) rig._fingers(k, v[12], undefined, v[13]);
  }
  return true;
}
