// Everything your hands do in VR apart from guns: what hangs on your belt, picking things up with one hand or two and throwing them,
// pulling far things to you, grabbing and hitting people, doors by the handle, grenades, the knife, and climbing hand over hand.
import { THREE, game, clamp, lerp, damp, rand, v3, wrapAngle, smoothstep } from './core.js';
import { mergeGeometries } from '../vendor/three.bundle.js';
import { GUNS } from './guns.js';
import { GROUP, M, RAPIER } from './physics.js';
import { map } from './world.js';
import { onBar } from './bars.js';
import { POSE, basis, MIRROR } from './vrhands.js';
import { label } from './vrguns.js';

const Q = () => new THREE.Quaternion(), _a = v3(), _b = v3(), _c = v3(), _d = v3(), _e = v3(), _f = v3(), _t = v3(), _u = v3(), _q = Q(), _q2 = Q(), _q3 = Q(), _m = new THREE.Matrix4(), UP = v3(0, 1, 0), DOWN = v3(0, -1, 0), Z = v3(0, 0, 1);
/** Where things are on you, from your eyes, turned with your body (x right, y up, z back), and how near a hand has to come. */
export const SPOT = { backR: [0.17, -0.12, 0.14, 0.24], backL: [-0.17, -0.12, 0.14, 0.24], mags: [-0.21, -0.73, -0.01, 0.2], phone: [0.21, -0.73, -0.01, 0.19], he: [-0.125, -0.72, -0.15, 0.12], fire: [-0.035, -0.72, -0.165, 0.115], knife: [0.1, -0.7, -0.155, 0.125] };
const UP_IN_HAND = basis([1, 0, 0], [0, 0, -1], [0, 1, 0]), FLIP = Q().setFromAxisAngle(UP, Math.PI), HELD = ((M.PROP << 16) | M.STATIC | M.PROP | M.NPC | M.RAG | M.STEPS | M.GLASS | M.DOOR | M.LEAF) >>> 0, TOPS = ((0xffff << 16) | M.STATIC | M.STEPS) >>> 0;
const RUNG = 0.28, TUCK = 0.65, BLADE = 0.239, LIMBS = [['hip', 'knee', 0.08], ['knee', 'ankle', 0.06], ['shoulder', 'elbow', 0.058], ['elbow', 'wrist', 0.05]];
export const TAKE = { gun: 1, phone: 1, nade: 1, knife: 1, prop: 1, mag: 1 };       // what can stay in your hand without squeezing, if you choose that
const paint = (c, r = 0.9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
/** Many small pieces made into one, each in its own colour, so they are drawn in one go. */
function fuse(g, rough = 0.8) {
  const L = [], c = new THREE.Color(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(); g.traverse(o => { if (!o.isMesh) return; let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); if (!q.attributes.normal) q.computeVertexNormals(); q.morphAttributes = {}; q.applyMatrix4(inv.clone().multiply(o.matrixWorld)); const n = q.attributes.position.count, C = new Float32Array(n * 3), m = [].concat(o.material)[0]; c.set(m.map ? '#090b0f' : m.color || '#222222'); for (let i = 0; i < n; i++) c.toArray(C, i * 3); q.setAttribute('color', new THREE.BufferAttribute(C, 3)); for (const k of ['position', 'normal']) { const A = q.attributes[k]; if (A.isInterleavedBufferAttribute || !(A.array instanceof Float32Array) || A.normalized) { const F = new Float32Array(n * 3); for (let i = 0; i < n; i++) { F[i * 3] = A.getX(i); F[i * 3 + 1] = A.getY(i); F[i * 3 + 2] = A.getZ(i); } q.setAttribute(k, new THREE.BufferAttribute(F, 3)); } } L.push(q); });
  return new THREE.Mesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0.05, side: THREE.DoubleSide }));
}

export class Grab {
  constructor(vr) { this.vr = vr; this.fly = []; this.hung = false; this.hv = v3(); this.far = {}; this.zone = {}; this.blade = null; }
  other(H) { return this.vr.other(H); }

  // ---------------------------------------------------------------- places on you
  at(name, out) { const V = this.vr, S = SPOT[name], s = V.set.hand === 'left' ? -1 : 1, sit = V.seated; return V.body(out, S[0] * s * (sit && S[1] < -0.5 ? 1.3 : 1), S[1] * (sit && S[1] < -0.5 ? 0.76 : clamp(V.tall, 0.8, 1.1)), S[2]).add(V.eye); }
  gap(H, name) { return H.pos.distanceTo(this.at(name, _a)) / SPOT[name][3]; }
  near(H, name) { return name === 'back' ? this.near(H, 'backR') || this.near(H, 'backL') : this.gap(H, name) < 1; }
  /** The gun whose magazines you would want now. */
  get gunId() { return (this.vr.arms.held?.G.id) || game.weapon.inv[0].id; }

  // ---------------------------------------------------------------- the hand closes
  press(H) {
    const V = this.vr, A = V.arms, O = this.other(H), og = A.of(O), out = []; if (game.player.dead) return;
    if (this.far[H.side]?.at && !og) { const F = this.far[H.side]; if (this._first(H, og, out, true)[0] >= 1) { H.hold = { type: 'pull', what: F.at, t: 0, pose: () => [0.35, 0.4, 0.45, 0.5, 0.4, 0.2] }; V.rig.buzz(H, 0.35, 25); return; } }
    const best = this._first(H, og, out); if (best[0] < 1) best[1](); else { H.seekT = 0.3; (H.seekAt ||= v3()).copy(H.pos); }
  }
  /** A hand that closed a moment too early still takes what it meets next; in the air, anything to hold on to. */
  _late(H, rdt) {
    H.seekT = (H.seekT || 0) - rdt; if (!H.tight || game.player.dead || this.vr.halt) return; const soon = H.seekT > 0 && H.now.length() < 1.5, out = [];      // a fist on its way to hit somebody does not grab them
    if (!soon && (game.player.grounded || this.hung)) return; let b = [9]; if (soon) b = this._first(H, this.vr.arms.of(this.other(H)), out, true, H.pos.distanceTo(H.seekAt) > 0.14); else { this._holds(H, out); for (const o of out) if (o[0] < b[0]) b = o; } if (b[0] < 0.9) { H.seekT = 0; b[1](); }
  }
  /** Everything within reach, nearest first. */
  _first(H, og, out, quick, swung = false) {
    const V = this.vr, A = V.arms, O = this.other(H), S = game.shop, add = (n, f, k = -0.08) => { const g = this.gap(H, n); if (g < 1) out.push([Math.max(0, g + k), f]); };
    if (og) A.offers(H, og, out); if (O?.hold?.type === 'nade' && !O.hold.g.pin) { const top = _b.set(0, 0, -0.05).applyQuaternion(O.q).add(O.pos), d = H.pos.distanceTo(top); if (d < 0.13) out.push([d / 0.13 - 0.3, () => this._pin(H, O)]); }
    add('mags', () => this._mag(H)); add('phone', () => V.signs.takePhone(H)); for (const k of ['he', 'fire']) if (S.nades[k] > 0 || game.opts.bottomless) add(k, () => this._nade(H, k)); if (!this.blade?.out) add('knife', () => this._knife(H));
    for (const [n, slot] of [['backR', 0], ['backL', 1]]) if (A.of(O)?.slot !== slot) add(n, () => A.take(H, slot), 0); A.looseOffers(H, out); this._knifeOffer(H, out); this._nadeOffers(H, out);
    const palm = V.rig.palm(H, v3()); this._things(H, palm, out); if (!swung) this._people(H, palm, out); this._doors(H, out); if (!quick || !this.far[H.side]?.at) this._holds(H, out);
    let b = [9, null]; for (const o of out) if (o[0] < b[0]) b = o; return b;
  }
  /** The hand opens. */
  release(H, quiet) {
    const h = H.hold, V = this.vr; if (!h) return; const T = h.type;
    if (T === 'gun') return V.arms.drop(H, quiet); if (T === 'fore') return V.arms.loosen(H); if (T === 'rack') return V.arms.unrack(H); if (T === 'phone') return V.signs.dropPhone(H);
    H.hold = null; const v = V.rig.fling(H, v3()), own = v.length();
    if (T === 'mag') { if (h.rail && !quiet) { h.out = false; } if (!quiet && !this.near(H, 'mags')) V.arms.loosen_(h.obj, v.multiplyScalar(own > 2 ? 1.3 : 1).add(game.player.vel), V.arms.gun(h.id), h.n); else h.obj.removeFromParent(); }
    if (T === 'prop') this._throw(H, h, v, own, quiet); if (T === 'person') this._dropPerson(h, v, own); if (T === 'nade') this._throwNade(H, h, v, own, quiet); if (T === 'pin') { h.obj.removeFromParent(); game.audio?.play('bounce', { gain: 0.12, rate: 2.1, pos: H.pos, ref: 2 }); }
    if (T === 'knife') this._throwKnife(H, v, own, quiet); if (T === 'pull') this.far[H.side] = null;
  }
  /** A or X: what the thumb can do with what is in the hand. */
  lower(H) {
    const h = H.hold, V = this.vr; if (!h) return false; if (h.type === 'gun' || h.type === 'fore') { const g = h.type === 'gun' ? H : V.other(H); return V.arms.eject(g); }
    if (h.type === 'nade' && !h.g.pin) { this._pulled(H, h); return true; } return h.type === 'prop' || h.type === 'climb';
  }

  // ---------------------------------------------------------------- from the belt
  _mag(H) {
    const V = this.vr, A = V.arms, G = A.gun(this.gunId), O = this.other(H), st = A.of(O) && A.st(A.of(O).slot); if (G.rocket && st?.ch) return V.signs.note(H, 'LOADED'); A.fresh(H, G, null, null);
  }
  pouch() { game.audio?.play('cloth', { gain: 0.45, rate: 1.1, pos: this.at('mags', _a) }); }
  /** Two spare magazines, the phone, grenades, bottles and the knife, on a belt. */
  belt() {
    const V = this.vr, A = V.arms, B = this.B ||= this._make(), p = game.player, on = V.on && !p.dead, id = this.gunId, N = game.shop.nades, s = V.set.hand === 'left' ? -1 : 1; B.g.visible = on; if (!on) return;
    if (B.id !== id) { B.id = id; B.mags.clear(); const G = A.gun(id); for (const x of G.rocket ? [0] : [-0.034, 0.034]) { const m = A.piece(G); if (G.rocket) { m.rotation.x = -Math.PI / 2; m.position.set(0, -0.04, 0); } else { m.position.set(x, Math.min(0.105, G.magLen * 0.52 + 0.03), 0); m.rotation.y = Math.PI / 2; } B.mags.add(m); } see0(B.mags); }
    const turn = _q.setFromAxisAngle(UP, V.bodyYaw), put = (o, n, y = 0, x = 0, z = 0) => { this.at(n, o.position).add(V.body(_b, x, y, z)); o.quaternion.copy(turn); };
    this.at('mags', _c); this.at('phone', _d); B.strap.position.set(V.eye.x, _c.y + 0.03, V.eye.z).add(V.body(_b, 0, 0, 0.004)); B.strap.quaternion.copy(turn); const wide = _c.setY(0).distanceTo(_d.setY(0)) / 2 - 0.028; B.strap.scale.set(wide / 0.17, 1, 1);
    put(B.pouch, 'mags', 0, 0, 0); B.pouch.rotateY(s * 0.95); B.mags.position.copy(B.pouch.position); B.mags.quaternion.copy(B.pouch.quaternion);
    put(B.case, 'phone', 0, 0, 0); B.case.rotateY(-s * Math.PI / 2); if (B.phone) { B.phone.visible = !V.signs.phoneOn; B.phone.position.copy(B.case.position).add(_b.set(0, 0.045, 0.004).applyQuaternion(B.case.quaternion)); B.phone.quaternion.copy(B.case.quaternion); }
    for (const k of ['he', 'fire']) { const n = game.opts.bottomless ? 2 : N[k]; B[k].forEach((o, i) => { o.visible = n > i; put(o, k, 0.005, (i ? 0.032 : i === 0 && n > 1 ? -0.032 : 0) * (k === 'he' ? 1 : 0.9), i ? 0.012 : 0); }); }
    put(B.sheath, 'knife', -0.02); B.sheath.rotateZ(s * 0.16); if (B.knife) { B.knife.visible = !this.blade?.out; B.knife.position.copy(B.sheath.position).add(_b.set(0, 0.155, 0).applyQuaternion(B.sheath.quaternion)); B.knife.quaternion.copy(B.sheath.quaternion).multiply(_q2.setFromAxisAngle(Z, Math.PI)); }
  }
  _make() {
    const V = this.vr, g = new THREE.Group(), web = paint('#23262a', 0.95), dark = paint('#17191c', 0.85), leather = paint('#2c2119', 0.62), clip = paint('#0c0d0e', 0.45, 0.2), cut = (x, y, z, m, r = 0.006) => { const s = new THREE.Shape(), a = x / 2, b = z / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); const e = new THREE.ExtrudeGeometry(s, { depth: y, bevelEnabled: false, curveSegments: 3 }); e.rotateX(-Math.PI / 2); return new THREE.Mesh(e, m); };
    // the belt itself, open at the back
    const N = 40, P = [], I = [], a0 = -0.35, a1 = Math.PI + 0.35; for (let i = 0; i <= N; i++) { const a = lerp(a0, a1, i / N), x = Math.cos(a), z = -Math.sin(a); for (const [r, y] of [[1, -0.021], [1.02, -0.018], [1.02, 0.018], [1, 0.021]]) P.push(x * 0.17 * r, y, z * 0.125 * r); } for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { const k = i * 4 + j; I.push(k, k + 4, k + 1, k + 1, k + 4, k + 5); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); bg.setIndex(I); bg.computeVertexNormals(); const strap = new THREE.Group(), band = new THREE.Mesh(bg, web); band.material.side = THREE.DoubleSide; const buckle = cut(0.05, 0.05, 0.012, clip); buckle.position.set(0, -0.025, -0.131); strap.add(band, buckle);
    // an open pouch for the magazines, and one for the phone
    const box = (w, h, d, m) => { const o = new THREE.Group(), t = 0.004; for (const [x, z, a, b] of [[0, d / 2, w, t], [0, -d / 2, w, t], [w / 2, 0, t, d], [-w / 2, 0, t, d]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(a, h, b), m); q.position.set(x, 0, z); o.add(q); } const f = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m); f.position.y = -h / 2; o.add(f); return o; };
    const pouch = new THREE.Group(); for (const x of [-0.034, 0.034]) { const b = box(0.062, 0.1, 0.044, dark); b.position.set(x, -0.01, 0); pouch.add(b); } const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.018, 0.05), web); band2.position.y = 0.012; pouch.add(band2);
    const hold = new THREE.Group(), pb = box(0.082, 0.085, 0.02, dark); pb.position.y = -0.005; hold.add(pb);
    const sheath = new THREE.Group(), sh = cut(0.044, 0.15, 0.014, leather, 0.005); sh.position.y = -0.1; const loop = cut(0.03, 0.05, 0.02, leather, 0.005); loop.position.y = 0.03; sheath.add(sh, loop);
    const B = { g, strap: fuse(strap, 0.95), pouch: fuse(pouch, 0.85), mags: new THREE.Group(), case: fuse(hold, 0.85), sheath: fuse(sheath, 0.62), id: '', he: [0, 1].map(() => this._copy(game.shop.pool.he[0])), fire: [0, 1].map(() => this._copy(game.shop.pool.fire[0], true)), phone: null, knife: null }; g.add(B.strap, B.pouch, B.mags, B.case, B.sheath, ...B.he, ...B.fire); V.scene.add(g);
    const M0 = game.weapon.phone?.M; if (M0) { const o = M0.obj.clone(true); o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); B.phone = fuse(o, 0.25); g.add(B.phone); } const k = game.takedown?.knife; if (k) { B.knife = new THREE.Mesh(k.geometry, k.material); g.add(B.knife); } see0(g); return B;
  }
  _copy(o, cold) { const c = new THREE.Group(); for (const x of o.children) if (!(cold && x.isSprite)) c.add(x.clone()); return c; }

  // ---------------------------------------------------------------- things
  _things(H, palm, out) {
    const W = game.phys.world, seen = new Set(); W.intersectionsWithShape(palm, { x: 0, y: 0, z: 0, w: 1 }, (this.ball ||= new RAPIER.Ball(0.13)), c => {
      const o = game.phys.owners.get(c.handle); if (!o?.isProp || o.gone || seen.has(o)) return true; const q = c.projectPoint(palm, true), d = q ? (q.isInside ? 0 : Math.hypot(q.point.x - palm.x, q.point.y - palm.y, q.point.z - palm.z)) : 0.13; seen.add(o);
      out.push([0.12 + d / 0.13 * 0.85, () => (o.gun ? this.takeGun(H, o) : this.take(H, o, q && !q.isInside ? v3(palm.x - q.point.x, palm.y - q.point.y, palm.z - q.point.z) : null))]); return true;
    }, undefined, ((0xffff << 16) | M.PROP) >>> 0);
  }
  /** A gun from the ground takes the place of the one on your back, which falls. */
  takeGun(H, o) {
    const V = this.vr, W = game.weapon, id = o.gun, slot = GUNS[id].slot || 0, old = W.inv[slot], n = o.ammo ?? GUNS[id].mag; game.props.remove(o, false); const O = this.other(H), oh = V.arms.of(O);
    if (oh?.slot === slot) V.arms.drop(O, true); if (old && old.id !== id) { const g = game.props.spawnGun(this.at(slot ? 'backL' : 'backR', v3()).add(V.body(_b, 0, -0.35, 0.2)), Q().copy(V.headQ), v3(0, -0.5, 0).add(game.player.vel), old.id); if (g) g.ammo = V.arms.count(slot); }
    W.inv[slot] = { ...W._new(id), ammo: n }; V.arms.take(H, slot); game.audio?.play('buy', { gain: 0.35 }); V.signs.note(H, GUNS[id].name);
  }
  take(H, o, shift) {
    const V = this.vr, O = this.other(H), b = o.body; if (o.frozen) { b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); o.frozen = false; } if (game.tools.held?.owner === o) game.tools.drop(true); const oh = O?.hold?.type === 'prop' && O.hold.o === o ? O.hold : null, t = b.translation(), r = b.rotation(), inv = _q.copy(H.q).invert(), h = { type: 'prop', o, p: o, body: b, lq: inv.clone().multiply(_q2.set(r.x, r.y, r.z, r.w)), lp: v3(t.x, t.y, t.z).sub(H.pos).applyQuaternion(inv), shift: v3(), mate: oh ? O : null, dp: v3().copy(o.p1), dq: Q().copy(o.q1), late: 0, was: v3().copy(o.p1), hitT: 0 };
    if (shift && !oh) h.shift.copy(shift).applyQuaternion(inv).multiplyScalar(0.9); H.hold = h; if (oh) { oh.mate = H; const q = Q().set(r.x, r.y, r.z, r.w).invert(), P = v3(t.x, t.y, t.z); oh.g = O.pos.clone().sub(P).applyQuaternion(q); h.g = H.pos.clone().sub(P).applyQuaternion(q); }
    o.held = true; b.wakeUp(); o.by = game.player; if (!oh) { h.groups = []; for (let i = 0; i < b.numColliders(); i++) { const c = b.collider(i); h.groups.push(c.collisionGroups()); c.setCollisionGroups(HELD); } } else h.groups = oh.groups;
    const L = []; for (let i = 0; i < b.numColliders(); i++) L.push(b.collider(i)); h.fit = V.rig.fitTo(V.rig.bodies(L, V.rig.world(H, _a.copy(h.shift).applyQuaternion(H.q).negate().add(H.pos)))); h.pose = () => POSE.prop; game.audio?.play('cloth', { gain: 0.3, rate: 1.2, pos: H.pos }); if (o.metal || o.d?.mat === 'metal') game.audio?.play('bounce', { gain: 0.12, rate: 0.8, pos: H.pos, ref: 2 }); V.rig.buzz(H, clamp(0.2 + o.d.mass * 0.01, 0.25, 0.6), 30);
  }
  /** Where a held thing should be now: from one hand, or between two. */
  _goal(H, h, pos, q) {
    const O = h.mate, k = O?.hold?.type === 'prop' && O.hold.o === h.o ? O.hold : null; if (h.mate && !k) this._alone(H, h);
    if (!k || !h.g || !k.g) { q.copy(H.q).multiply(h.lq); return pos.copy(h.lp).add(h.shift).applyQuaternion(H.q).add(H.pos); }
    q.copy(H.q).multiply(h.lq); _q3.copy(O.q).multiply(k.lq); q.slerp(_q3, 0.5); const span = _t.copy(k.g).sub(h.g).applyQuaternion(q), now = _u.copy(O.pos).sub(H.pos); if (span.lengthSq() > 0.0016 && now.lengthSq() > 0.0016) q.premultiply(_q3.setFromUnitVectors(span.normalize(), now.normalize()));
    return pos.copy(h.g).add(k.g).multiplyScalar(-0.5).applyQuaternion(q).add(_t.copy(H.pos).add(O.pos).multiplyScalar(0.5));
  }
  /** One of two hands has let go: the other holds it as it is now. */
  _alone(H, h) { h.mate = null; h.g = null; const inv = _q3.copy(H.q).invert(), t = h.body.translation(), r = h.body.rotation(); h.lq.copy(inv).multiply(_q2.set(r.x, r.y, r.z, r.w)); h.lp.set(t.x, t.y, t.z).sub(H.pos).applyQuaternion(inv); h.shift.set(0, 0, 0); }
  _carry(H, h, dt) {
    const o = h.o, b = h.body, two = !!h.mate; if (o.gone) { H.hold = null; return; } if (two && h.mate.side === 'right' && h.mate.hold?.o === o) return;   // the right hand does it for both
    const q = _q, to = this._goal(H, h, _a, q), t = b.translation(), r = b.rotation(), m = o.d.mass || 5, n = two ? 2 : 1, max = clamp(170 * n / m, 2.4, 30), g = clamp(1.05 - Math.sqrt(m / n) * 0.085, 0.16, 0.92) / dt; let vx = (to.x - t.x) * g, vy = (to.y - t.y) * g, vz = (to.z - t.z) * g; const s = Math.hypot(vx, vy, vz); if (s > max) { vx *= max / s; vy *= max / s; vz *= max / s; }
    h.off = Math.hypot(to.x - t.x, to.y - t.y, to.z - t.z); const hit = h.off > 0.035 && h.off > (h.offWas || 0) + 0.012 && m < 60; if (hit && (h.knockT || 0) <= 0) { h.knockT = 0.16; game.audio?.knock?.(o.p1, clamp(h.off * 3, 0.06, 0.6), o); this.vr.rig.buzz(H, clamp(h.off * 4, 0.15, 0.7), 20); } h.knockT = (h.knockT || 0) - dt; h.offWas = h.off;
    b.setLinvel({ x: vx, y: vy, z: vz }, true); _q2.copy(q).multiply(_q3.set(r.x, r.y, r.z, r.w).invert()); if (_q2.w < 0) _q2.set(-_q2.x, -_q2.y, -_q2.z, -_q2.w); const si = Math.sqrt(Math.max(0, 1 - _q2.w * _q2.w)), an = 2 * Math.acos(clamp(_q2.w, -1, 1)), w = si > 1e-4 ? Math.min(an * g * 0.8, clamp(120 * n / m, 4, 30)) / si : 0; b.setAngvel({ x: _q2.x * w, y: _q2.y * w, z: _q2.z * w }, true);
    // stuck behind something: after a while your hand gives up
    h.late = h.off > 0.7 ? h.late + dt : 0; if (h.late > 0.5) this.release(H, true);
    // swung into somebody
    const d = _b.copy(o.p1).sub(h.was), l = d.length(), sp = l / dt; if ((h.hitT -= dt) <= 0 && l > 0.03 && l < 1 && sp > 3.2) { const x = game.npcs.raycast(h.was, d.divideScalar(l), l + o.d.r * 0.7); if (x?.npc) { h.hitT = 0.45; this.vr.strike(H, x, d, clamp(Math.sqrt(m) * sp * 1.7, 10, 90), clamp(m * sp * 5, 60, 330)); } } h.was.copy(o.p1);
  }
  /** A held thing is drawn in the hand itself, unless something solid keeps it away: then the hand stays on the thing. */
  _show(H, h) {
    const o = h.o; if (o.gone) { H.hold = null; return; } const q = _q, to = this._goal(H, h, _a, q), P = _b.setFromMatrixPosition(o.matrix), k = smoothstep(P.distanceTo(to), 0.015 + o.d.mass * 0.002, 0.07 + o.d.mass * 0.002); _q2.setFromRotationMatrix(_m.extractRotation(o.matrix)); h.dp.copy(to).lerp(P, k); h.dq.copy(q).slerp(_q2, k);
    const first = !h.mate || H.side === 'right'; if (first) { o.matrix.compose(h.dp, h.dq, _c.set(1, 1, 1)); if (o.obj) { o.obj.matrix.copy(o.matrix); o.obj.matrixWorldNeedsUpdate = true; } else { const m = o.set.mesh; m.setMatrixAt(o.i, o.matrix); m.instanceMatrix.needsUpdate = true; } }
    if (h.mate) { const D = h.mate.hold; if (!first && D?.dp) { h.dp.copy(D.dp); h.dq.copy(D.dq); } if (h.g) { H.glove.position.copy(h.g).applyQuaternion(h.dq).add(h.dp); H.glove.quaternion.copy(H.q); } } else { _q2.copy(h.lq).invert(); H.glove.quaternion.copy(h.dq).multiply(_q2); H.glove.position.copy(h.lp).add(h.shift).applyQuaternion(H.glove.quaternion).negate().add(h.dp); } h.set = true;
  }
  _free(h) { const b = h.body; if (h.o.gone) return; h.o.held = false; const G = h.groups; h.o.letT = 0.3; this.fly.push({ o: h.o, G, t: 0, at: h.o.p1.clone(), hit: false }); }
  _throw(H, h, v, own, quiet) {
    const o = h.o; if (o.gone) return; if (h.mate?.hold?.o === o) { this._alone(h.mate, h.mate.hold); return; } this._free(h); if (quiet) return; const m = o.d.mass, k = clamp(1.5 - Math.sqrt(m) * 0.1, 0.45, 1.4) * (own > 2 ? 1 : 0.8 / clamp(1.5 - Math.sqrt(m) * 0.1, 0.45, 1.4)), p = game.player; o.by = p;
    // it leaves from where you see it
    h.body.setTranslation({ x: h.dp.x, y: h.dp.y, z: h.dp.z }, true); h.body.setRotation({ x: h.dq.x, y: h.dq.y, z: h.dq.z, w: h.dq.w }, true); o.p0.copy(h.dp); o.p1.copy(h.dp); v.multiplyScalar(k).add(p.vel); h.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true); h.body.setAngvel({ x: H.spin.x, y: H.spin.y, z: H.spin.z }, true); if (own > 3.5) { game.audio?.play('swing', { gain: 0.3, pos: H.pos }); if (own > 6) game.mine?.work(0.4, 0.3); }
  }
  _flights(dt) {
    for (let i = this.fly.length - 1; i >= 0; i--) { const F = this.fly[i], o = F.o; F.t += dt; if (o.gone || o.held) { if (o.held && !o.gone) { const H = Object.values(this.vr.hands).find(x => x.hold?.o === o); if (H) H.hold.groups = F.G; } this.fly.splice(i, 1); continue; }
      // clear of you: it touches you again like everything else
      if (F.G && F.t > 0.25) { const p = game.player, d = Math.hypot(o.p1.x - p.pos.x, o.p1.z - p.pos.z); if (d > o.d.r + 0.5 || o.p1.y > p.pos.y + p.height + o.d.r || o.p1.y < p.pos.y - o.d.r || F.t > 3) { for (let j = 0; j < o.body.numColliders(); j++) o.body.collider(j).setCollisionGroups(F.G[j] ?? GROUP.prop); F.G = null; } }
      if (!F.hit && F.t < 4) { const d = _a.copy(o.p1).sub(F.at), l = d.length(), sp = l / dt; if (l > 0.03 && sp > 4.5 && l < 3) { const x = game.npcs.raycast(F.at, d.divideScalar(l), l + o.d.r * 0.6); if (x?.npc) { F.hit = true; this.vr.strike(null, x, d, clamp(Math.sqrt(o.d.mass) * sp * 1.9, 5, 95), clamp(o.d.mass * sp * 5, 50, 330)); } } } F.at.copy(o.p1); if (!F.G && (F.t > 4 || F.hit)) this.fly.splice(i, 1); }
  }

  // ---------------------------------------------------------------- pulling far things to you
  /** An open hand that points at something loose, out of reach: which? */
  _seek(H, rdt) {
    const F = this.far[H.side] ||= { at: null, t: 0 }; if ((F.t -= rdt) > 0) return; F.t = 0.05; if (H.hold || H.sq > 0.5 || game.player.dead || this.vr.pointing(H) || this.vr.halt) { F.at = null; return; } const o = H.pos, d = _a.set(0, 0, -1).applyQuaternion(H.aimQ), was = F.at; let best = null, bs = 0.985;
    const look = (p, r, what) => { const v = _b.copy(p).sub(o), l = v.length(); if (l < 0.55 || l > 11) return; const c = v.dot(d) / l, s = c + clamp(r / l, 0, 0.12) * 0.12 + (was && was.ref === what.ref ? 0.004 : 0); if (s > bs) { bs = s; best = what; best.p = p; best.r = r; } };
    for (const q of game.props.list) if (q.d.mass < 45 && !q.held) look(q.p1, q.d.r, { ref: q, kind: 'prop' }); for (const q of game.props.guns) if (!q.held) look(q.p1, 0.3, { ref: q, kind: 'gun' }); for (const L of this.vr.arms.loose) look(L.obj.position, 0.1, { ref: L, kind: 'mag' }); if (this.blade?.stuck) look(this.blade.obj.position, 0.12, { ref: this.blade, kind: 'knife' }); for (const g of game.shop.live) if (!g.hand) look(g.pos, 0.1, { ref: g, kind: 'nade' });
    if (best) { const v = _b.copy(best.p).sub(o), l = v.length(), h = game.phys.ray(o, v.divideScalar(l), Math.max(0.1, l - best.r - 0.12), GROUP.staticOnly); if (h) best = null; } F.at = best; if (best && was?.ref !== best.ref) this.vr.rig.buzz(H, 0.14, 12);
  }
  /** Locked on: a tug towards yourself and it jumps into your hand. */
  _pull(H, h, rdt) {
    const T = h.what, r = T.ref, p = T.kind === 'mag' ? r.obj.position : T.kind === 'knife' ? r.obj.position : T.kind === 'nade' ? r.pos : r.p1; if (r.gone || (T.kind === 'mag' && !this.vr.arms.loose.includes(r)) || (T.kind === 'nade' && !game.shop.live.includes(r))) { H.hold = null; return; } T.p = p; h.t += rdt; const away = _a.copy(p).sub(H.pos), l = away.length(); away.divideScalar(l || 1);
    if (!h.go) { const back = -H.now.dot(away), up = H.now.y, turn = H.spin.length(); if (back > 1.05 || up > 1.3 || (turn > 5.5 && back > 0.25)) { h.go = clamp(0.24 + l * 0.055, 0.3, 0.75); h.t = 0; game.audio?.play('whoosh', { gain: 0.35, rate: 1.25, pos: p, ref: 6 }); this.vr.rig.buzz(H, 0.7, 50); if (T.kind === 'knife') r.stuck = null; if (r.body) { r.body.wakeUp(); if (r.frozen) { r.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); r.frozen = false; } } } return; }
    // on its way: it always arrives, and closes into the hand
    const palm = this.vr.rig.palm(H, _b), d = palm.distanceTo(p); if (d < 0.16 + T.r * 0.55 || h.t > h.go + 0.12) { H.hold = null; if (d > 0.9) return; if (T.kind === 'prop') { const c = r.body.collider(0).projectPoint(palm, true); this.take(H, r, c && !c.isInside ? v3(palm.x - c.point.x, palm.y - c.point.y, palm.z - c.point.z) : null); } else if (T.kind === 'gun') this.takeGun(H, r); else if (T.kind === 'mag') this.vr.arms.pick(H, r); else if (T.kind === 'knife') this._knife(H); else this._catch(H, r); return; }
  }
  /** Steering what flies to a hand. */
  _steer(H, h) { if (!h.go) return; const T = h.what, r = T.ref, left = Math.max(h.go - h.t, 0.04), p = T.p, g = 12 * (T.kind === 'nade' ? 1.25 : 1), v = _a.copy(H.pos).sub(p).divideScalar(left); v.y += 0.5 * g * left * 0.9; if (v.length() > 34) v.setLength(34); if (r.body) r.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true); else if (r.vel) { r.vel.copy(v); if (T.kind === 'knife') r.free = true; } }
  /** A soft ring on what you would pull. */
  _marks(rdt) {
    let i = 0; this.rings ||= []; for (const H of Object.values(this.vr.hands)) { const F = this.far[H.side], T = H.hold?.type === 'pull' ? H.hold.what : !H.hold && F?.at, k = i++; let R = this.rings[k]; if (!R) { const L = label(128, 128), x = L.x; x.strokeStyle = 'rgba(255,190,90,0.95)'; x.lineWidth = 7; x.lineCap = 'round'; for (let j = 0; j < 3; j++) { x.beginPath(); x.arc(64, 64, 50, j * 2.094 + 0.35, j * 2.094 + 1.75); x.stroke(); } x.fillStyle = 'rgba(255,190,90,0.8)'; x.beginPath(); x.arc(64, 64, 6, 0, 7); x.fill(); R = this.rings[k] = new THREE.Sprite(new THREE.SpriteMaterial({ map: L.t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0 })); R.renderOrder = 20; this.vr.scene.add(R); }
      const on = T && !(H.hold?.go) && T.p; R.material.opacity = damp(R.material.opacity, on ? (H.hold ? 1 : 0.62) : 0, 14, rdt); R.visible = R.material.opacity > 0.02; if (on) { const l = T.p.distanceTo(this.vr.eye), s = clamp(T.r * 1.7, 0.1, 0.9) * (H.hold ? 0.8 + 0.05 * Math.sin(game.time * 14) : 1); R.position.copy(T.p); R.scale.setScalar(Math.max(s, l * 0.035)); R.material.rotation += rdt * (H.hold ? 3 : 0.7); } }
  }

  // ---------------------------------------------------------------- people
  _part(n, at, reach) {
    const q = _q.copy(n.rig.root.quaternion).invert(), p = _e.copy(at).sub(n.rig.root.position).applyQuaternion(q), P = n.rig.P; let best = null, bd = reach; const t = (a, b, r, bone) => { const ab = _c.copy(b).sub(a), k = clamp(_d.copy(p).sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1), d = Math.max(0, _d.copy(a).addScaledVector(ab, k).distanceTo(p) - r); if (d < bd) { bd = d; best = bone; } };
    t(P.spine1, P.chest, 0.17, 'chest'); t(P.hipL, P.hipR, 0.12, 'root'); _f.copy(P.head).add(_u.set(0, 0.1, 0.02)); t(P.head, _f.clone(), 0.11, 'head'); for (const s of ['L', 'R']) for (const [a, b, r] of LIMBS) t(P[a + s], P[b + s], r, a + s); return best && { bone: best, d: bd };
  }
  _people(H, palm, out) {
    for (const n of game.npcs.list) { if (n.gone || n.tk || n.hero || n.kind === 'me' || n.pieces) continue; const c = n.rag ? n.rag.center : _a.set(n.pos.x, n.pos.y + 0.95, n.pos.z); if (c.distanceTo(palm) > 1.7) continue; let bone = null, d = 0.13;
      if (n.rag) { for (const r of n.rag.list) { if (n.rag.loose.has(r.bone) || r.p1.distanceToSquared(palm) > 0.2) continue; const q = r.body.numColliders() && r.body.collider(0).projectPoint(palm, true); if (!q) continue; const l = q.isInside ? 0 : Math.hypot(q.point.x - palm.x, q.point.y - palm.y, q.point.z - palm.z); if (l < d) { d = l; bone = r.bone; } } } else { const b = this._part(n, palm, 0.13); if (b) { bone = b.bone; d = b.d; } }
      if (bone) out.push([0.2 + d / 0.13 * 0.75, () => this._seize(H, n, bone)]); }
  }
  _seize(H, n, bone) {
    const V = this.vr; if (!n.rag) { n.knock({ force: 0 }); n.alarm?.(game.player, game.player.pos, true); if (!n.rag) return; } const r = n.rag.bodies[bone] || n.rag.bodies.chest, inv = _q.copy(r.q1).invert(); n.held = true; const at = H.pos.clone().sub(r.p1).applyQuaternion(inv); if (at.length() > 0.2) at.setLength(0.12);
    const h = { type: 'person', n, r, at, late: 0 }; H.hold = h; h.pose = () => POSE.cloth; if (r.body.numColliders()) h.fit = V.rig.fitTo(V.rig.bodies([r.body.collider(0)], V.rig.world(H)), { seek: true }); game.audio?.play('cloth', { gain: 0.6, pos: H.pos }); V.rig.buzz(H, 0.5, 35);
  }
  _drag(H, h, dt) {
    const n = h.n, r = h.r; if (n.gone || !n.rag || n.rag.bodies[r.bone] !== r) { H.hold = null; n.held = false; return; } const b = r.body, q = b.rotation(), t = b.translation(), o = _a.copy(h.at).applyQuaternion(_q.set(q.x, q.y, q.z, q.w)); let vx = (H.pos.x - t.x - o.x) * 14, vy = (H.pos.y - t.y - o.y) * 14, vz = (H.pos.z - t.z - o.z) * 14; const s = Math.hypot(vx, vy, vz); if (s > 9) { vx *= 9 / s; vy *= 9 / s; vz *= 9 / s; } b.setLinvel({ x: vx, y: vy + 0.4, z: vz }, true); const w = b.angvel(); b.setAngvel({ x: w.x * 0.88, y: w.y * 0.88, z: w.z * 0.88 }, true); n.rag.still = 0; n.held = true;
    // some of the pull goes into the whole body, or it would hang from a wrist like a chain
    if (vy > 0.2) for (const k of ['chest', 'root']) if (k !== r.bone) { const c = n.rag.bodies[k].body, v = c.linvel(); c.setLinvel({ x: lerp(v.x, vx, 0.08), y: lerp(v.y, vy, 0.1), z: lerp(v.z, vz, 0.08) }, true); } h.late = s / 14 > 0.75 ? h.late + dt : 0; if (h.late > 0.6) this.release(H, true);
  }
  _dropPerson(h, v, own) { const n = h.n; if (Object.values(this.vr.hands).some(H => H.hold?.type === 'person' && H.hold.n === n)) return; n.held = false; if (n.gone || !n.rag) return; v.add(game.player.vel); if (v.length() > 11) v.setLength(11); if (own > 1.5) n.rag.impulseAll(() => _a.copy(v).multiplyScalar(0.55)); }
  /** A fast empty hand that meets somebody: a fist hits, an open hand pushes. */
  _punch(H, rdt) {
    if ((H.punchT -= rdt) > 0 || game.player.dead) return; const own = H.now.length(); if (own < 1.4) return; const d = _a.copy(H.now).divideScalar(own), len = Math.max(0.1, own * rdt * 1.5) + 0.08, from = _b.copy(H.pos).addScaledVector(d, -len + 0.07), fist = H.sq > 0.5, sp = own + Math.max(0, game.player.vel.dot(d)) * 0.5;
    if (fist && own > 2.3) { const hit = game.weapon._trace(from.clone(), d.clone(), len + 0.02); if (!hit) return; H.punchT = 0.32; if (hit.npc) this.vr.strike(H, hit, d.clone(), clamp(sp * 8.5, 14, 58), 70 + sp * 26); else if (hit.owner?.onHit || hit.collider?.parent?.()?.isDynamic?.()) { game.weapon._push(hit, d.clone(), 6 + sp * 5); game.audio?.play('smack', { gain: 0.3, rate: 0.8, pos: hit.point }); this.vr.rig.buzz(H, 0.6, 40); } if (own > 4) game.mine?.work(0.35, 0.25); return; }
    if (fist) return; const x = game.npcs.raycast(from, d, len + 0.02); if (!x?.npc) return; const n = x.npc, l = Math.hypot(d.x, d.z); if (l < 0.3) return; this.vr.rig.buzz(H, clamp(sp * 0.15, 0.15, 0.6), 25); if (sp > 3 && !n.tk && !n.hero) { H.punchT = 0.5; n.alarm?.(game.player, game.player.pos, false); n.knock({ dir: d.clone(), point: x.point, force: 60 + sp * 28, bone: x.bone, part: x.part }); game.audio?.play('body', { gain: 0.4, pos: x.point }); } else { H.punchT = 0.12; n.act?.shove?.(d.x / l, d.z / l, sp * 1.4, game.player); }
  }

  // ---------------------------------------------------------------- doors
  _handle(D, out, side) { const a = D.base + D.th, k = D.w - 0.075; out.set(D.x + Math.cos(a) * k, D.y + 1, D.z - Math.sin(a) * k); return side ? out.add(_u.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.055 * side)) : out; }
  _doors(H, out) {
    const L = game.world.doors?.list; if (!L) return; for (const D of L) { const dx = H.pos.x - D.x, dz = H.pos.z - D.z; if (dx * dx + dz * dz > (D.w + 0.3) ** 2) continue; const p = this._handle(D, _a), a = D.base + D.th, n = dx * Math.sin(a) + dz * Math.cos(a), al = Math.abs((H.pos.x - p.x) * Math.cos(a) - (H.pos.z - p.z) * Math.sin(a)), d = Math.hypot(Math.max(0, al - (D.style === 'shop' ? D.w * 0.4 : 0.03)), Math.max(0, Math.abs(H.pos.y - p.y) - 0.06), Math.max(0, Math.abs(n) - 0.05)); if (d < 0.12) out.push([0.1 + d / 0.13, () => { H.hold = { type: 'door', D, side: Math.sign(n) || 1, off: wrapAngle(Math.atan2(-dz, dx) - D.base - D.th), pose: () => POSE.bar, fit: this.vr.rig.onBar(0.011) }; this.vr.rig.buzz(H, 0.35, 25); }]); }
  }
  _swing(H, h) { const D = h.D, x = H.to.x - D.x, z = H.to.z - D.z, want = wrapAngle(Math.atan2(-z, x) - D.base - h.off), go = wrapAngle(want - D.th); if (D.gone || H.to.distanceTo(this._handle(D, _a)) > 0.5) { this.release(H); return; } if (Math.abs(go) > 0.012) { if (D.shut) { game.world.doors._open(D, false); this.vr.rig.buzz(H, 0.4, 30); } D.om = clamp(go * 15, -9, 9); } else D.om *= 0.6; }

  // ---------------------------------------------------------------- grenades
  _nade(H, k) {
    const S = game.shop, o = S.pool[k].find(x => !x.visible); if (!o) return; if (!game.opts.bottomless) S.nades[k]--; o.visible = true; const g = { k, obj: o, pos: H.pos.clone(), vel: v3(), t: k === 'he' ? 2.8 : 3, spin: v3(), lit: false, hand: H, pin: k === 'fire' }; S.live.push(g); H.hold = { type: 'nade', g, k, pose: () => POSE.nade, at: v3(), fit: this._round(H, k, o) }; game.audio?.play('cloth', { gain: 0.45, pos: H.pos }); this.vr.rig.buzz(H, 0.35, 25);
    if (k === 'he') { const pin = this._ring(); pin.position.set(-0.014, 0.047, 0); o.add(pin); g.ring = pin; this.vr.signs.once('nade', H, 'Pull the pin with your other hand (or press A or X), then throw'); } else { game.audio?.play('toggle', { gain: 0.4, rate: 1.5, pos: H.pos }); game.audio?.play('burn', { gain: 0.25, rate: 1.5, pos: H.pos, delay: 0.1 }); this.vr.signs.once('fire', H, 'It is lit: throw it'); }
  }
  _ring() { const p = game.weapon.toss?.pin?.clone() || new THREE.Group(); p.visible = true; p.traverse(x => { x.layers.set(0); x.visible = true; }); return p; }
  /** The hand round a grenade, a bottle or the knife: things that stand in the fist. flip: turned half round in this hand. */
  _round(H, k, obj, flip = H.side === 'right', opts = {}) { const R = this.vr.rig; return R.known(`${k} ${H.side}`, () => { const p = obj.position.clone(), q = obj.quaternion.clone(), v = obj.visible; obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.visible = true; const S = R.solidOf(k, obj, 0.003, x => !x.isSprite && ![].concat(x.material)[0].transparent); obj.position.copy(p); obj.quaternion.copy(q); obj.visible = v; const t = UP_IN_HAND.clone(); if (flip) t.multiply(FLIP); const M = new THREE.Matrix4().makeRotationFromQuaternion(t.invert()); if (H.side === 'left') M.multiply(MIRROR); return R.fitTo([[S, M]], opts, { along: [v3(1, 0, 0)], most: 0.02 }); }); }
  /** The other hand pulls the pin. */
  _pin(H, O) { const h = O.hold; this._pulled(O, h); const o = this._ring(); this.vr.scene.add(o); H.hold = { type: 'pin', obj: o, pose: () => POSE.pinch }; this.vr.rig.buzz(H, 0.6, 35); }
  _pulled(H, h) { const g = h.g; g.pin = true; if (g.ring) { g.ring.removeFromParent(); g.ring = null; } game.audio?.play('bounce', { gain: 0.4, rate: 1.7, pos: H.pos }); this.vr.rig.buzz(H, 0.5, 30); }
  /** Grenades lying about or flying past, theirs too. */
  _nadeOffers(H, out) { for (const g of game.shop.live) { if (g.hand) continue; const d = g.pos.distanceTo(H.pos); if (d < 0.17) out.push([d / 0.17 - 0.1, () => this._catch(H, g)]); } }
  _catch(H, g) { g.hand = H; g.pin = true; H.hold = { type: 'nade', g, k: g.k, pose: () => POSE.nade, at: v3(), fit: this._round(H, g.k, g.obj) }; game.audio?.play('smack', { gain: 0.35, pos: H.pos }); this.vr.rig.buzz(H, 0.8, 50); }
  _holdNade(H, h) { const g = h.g; if (!game.shop.live.includes(g)) { H.hold = null; return; } g.obj.quaternion.copy(H.q).multiply(UP_IN_HAND); if (H.side === 'right') g.obj.quaternion.multiply(FLIP); g.obj.position.copy(H.pos); g.pos.copy(H.pos); }
  _throwNade(H, h, v, own, quiet) {
    const g = h.g, S = game.shop; if (!S.live.includes(g)) return; if (g.ring) { g.ring.removeFromParent(); g.ring = null; }
    if (quiet || (!g.lit && (g.k === 'fire' ? own < 2 : !g.pin) && (this.near(H, 'he') || this.near(H, 'fire')))) { g.obj.visible = false; S.live.splice(S.live.indexOf(g), 1); if (!game.opts.bottomless) S.nades[g.k]++; return; }
    g.hand = null; const live = g.k === 'fire' || g.pin; v.multiplyScalar(own > 2 ? 1.75 : 1).add(game.player.vel); if (v.length() > 26) v.setLength(26); g.vel.copy(v); g.pos.copy(H.pos); g.spin.copy(H.spin).multiplyScalar(0.8); g.dud = !live; if (live && !g.lit) { g.lit = true; if (g.k === 'he') game.audio?.play('toggle', { gain: 0.5, rate: 1.6, pos: H.pos }); } if (!live) { g.t = 20; g.lit = false; this.vr.signs.once('dud', H, 'The pin was still in: grab the ring with your other hand first', true); } if (own > 3) { game.audio?.play('swing', { gain: 0.5, pos: H.pos }); game.mine?.work(0.6, 0.4); }
  }

  // ---------------------------------------------------------------- the knife
  _knife(H) {
    const k = game.takedown?.knife; if (!k) return; const B = this.blade ||= { obj: new THREE.Mesh(k.geometry, k.material), vel: v3(), spin: 0, axis: v3(1, 0, 0), tip: v3(), mid: v3(), red: k.red }; if (!B.obj.parent) { B.obj.castShadow = true; B.obj.frustumCulled = false; this.vr.scene.add(B.obj); } B.obj.visible = true; B.out = true; B.stuck = B.free = null; H.hold = { type: 'knife', pose: () => POSE.knife, fresh: true, cut: new Map(), fit: this._round(H, 'knife', new THREE.Mesh(k.geometry, k.material), H.side === 'left', { seek: true }) }; game.audio?.play('select', { gain: 0.5, rate: 1.5, pos: H.pos }); this.vr.rig.buzz(H, 0.4, 30);
  }
  _knifeOffer(H, out) { const B = this.blade; if (B?.out && (B.stuck || B.free)) { const d = H.pos.distanceTo(B.obj.position); if (d < 0.16) out.push([d / 0.16, () => this._knife(H)]); } }
  _hold(H, h, rdt) {
    const B = this.blade, o = B.obj; o.quaternion.copy(H.q).multiply(UP_IN_HAND); if (H.side === 'left') o.quaternion.multiply(FLIP); o.position.copy(H.pos); const tip = _a.set(0, BLADE, 0).applyQuaternion(o.quaternion).add(o.position), mid = _b.set(0, BLADE * 0.62, 0).applyQuaternion(o.quaternion).add(o.position); if (h.fresh) { h.fresh = false; B.tip.copy(tip); B.mid.copy(mid); return; }
    for (const [n, t] of h.cut) if ((t - rdt) <= 0) h.cut.delete(n); else h.cut.set(n, t - rdt); const along = _c.set(0, 1, 0).applyQuaternion(o.quaternion);
    for (const [now, was] of [[tip, B.tip], [mid, B.mid]]) { const d = _d.copy(now).sub(was), l = d.length(), own = _e.copy(d).divideScalar(Math.max(rdt, 0.004)).sub(game.player.vel).length(); if (l < 0.008 || l > 1 || own < 1.1 || game.player.dead) continue; d.divideScalar(l); const hit = game.weapon._trace(was, d, l + 0.02); if (!hit) continue;
      if (hit.npc) { if (h.cut.has(hit.npc)) continue; const deep = d.dot(along) > 0.6; if (!deep && own < 1.9) continue; h.cut.set(hit.npc, 0.3); this._stab(H, hit, d.clone(), own, deep); break; } if (own > 2.5 && (h.clinkT || 0) <= 0) { h.clinkT = 0.25; game.weapon._push(hit, d, 3); game.audio?.play('bounce', { gain: 0.3, rate: 1.5, pos: hit.point }); this.vr.rig.buzz(H, 0.4, 20); } } h.clinkT = (h.clinkT || 0) - rdt; B.tip.copy(tip); B.mid.copy(mid);
  }
  _stab(H, hit, d, sp, deep) {
    const n = hit.npc, p = game.player, fx = Math.sin(n.yaw), fz = Math.cos(n.yaw), dx = p.pos.x - n.pos.x, dz = p.pos.z - n.pos.z, l = Math.hypot(dx, dz) || 1, quiet = !n.rag && !n.dead && (n.aware || 0) < 0.35 && !(n.mode === 'fight' && n.sees) && (dx * fx + dz * fz) / l < 0.2, was = n.dead, dmg = quiet && deep ? 999 : clamp(sp * (deep ? 17 : 11), 18, 120) * (hit.part === 'head' ? 1.7 : 1);
    wound(n, hit.point.clone(), hit.bone, deep, d); this.blade.red.value = Math.min(1, this.blade.red.value + (deep ? 0.6 : 0.3)); n.hurt(dmg, { dir: d, point: hit.point.clone(), part: hit.part, bone: hit.bone, force: deep ? 40 : 60, kind: 'knife', by: p, stopped: false }); if (!was) game.ui?.hitmark(n.dead, hit.part === 'head'); if (H) this.vr.rig.buzz(H, 0.9, deep ? 90 : 50);
  }
  _throwKnife(H, v, own, quiet) {
    const B = this.blade; if (!B) return; if (quiet || own < 2.4) { if (quiet || this.near(H, 'knife') || own < 1.2) { B.out = false; B.obj.visible = false; game.audio?.play('cloth', { gain: 0.35, rate: 1.4, pos: H.pos }); return; } } B.free = true; B.stuck = null; B.t = 0; B.vel.copy(v).multiplyScalar(own > 2.4 ? 1.7 : 1).add(game.player.vel); B.spin = clamp(own * 2.6, 6, 22); B.axis.copy(_a.crossVectors(v, UP).normalize()).negate(); if (own > 2.4) game.audio?.play('swing', { gain: 0.45, rate: 1.3, pos: H.pos }); B.tip.copy(B.obj.position);
  }
  _bladeFly(dt) {
    const B = this.blade; if (!B?.out) return; if (B.stuck) { if ((B.t += dt) > 25 || B.stuck.n?.gone) { B.stuck = null; B.out = false; B.obj.visible = false; } return; } if (!B.free) return;
    B.t += dt; B.vel.y -= 11 * dt; const o = B.obj, st = _a.copy(B.vel).multiplyScalar(dt), l = st.length(); if (l < 1e-5) return; const d = st.divideScalar(l), hit = game.weapon._trace(o.position.clone(), d, l + 0.1); if (B.t > 6 || o.position.y < -20) { B.free = null; B.out = false; o.visible = false; return; }
    if (hit) { const sp = B.vel.length(); B.free = null; o.quaternion.setFromUnitVectors(UP, d); o.position.copy(hit.point).addScaledVector(d, -BLADE + 0.05); B.t = 0; if (hit.npc) { this._stab(null, hit, d.clone(), Math.max(4, sp * 0.6), true); const n = hit.npc, R = n.rig, k = R.P[hit.bone] ? hit.bone : 'chest', q = R.root.quaternion.clone().multiply(R.R[k]), inv = q.clone().invert(), at = v3().copy(R.P[k]).applyQuaternion(R.root.quaternion).add(R.root.position); B.stuck = { n, k, p: o.position.clone().sub(at).applyQuaternion(inv), q: inv.multiply(o.quaternion) }; } else if (sp > 5 && !hit.owner?.isProp) { B.stuck = { p: o.position.clone() }; game.audio?.play('plank', { gain: 0.4, rate: 1.8, pos: hit.point }); } else { B.stuck = { p: o.position.clone() }; o.position.copy(hit.point).addScaledVector(hit.normal, 0.012); o.quaternion.setFromUnitVectors(UP, _b.set(rand(-1, 1), 0.02, rand(-1, 1)).normalize()); game.audio?.play('bounce', { gain: 0.35, rate: 1.3, pos: hit.point }); } return; }
    o.position.addScaledVector(d, l); o.quaternion.premultiply(_q.setFromAxisAngle(B.axis, -B.spin * dt));
  }

  // ---------------------------------------------------------------- climbing hand over hand
  /** Rungs, pipes, wires, bars and edges a hand could hold. */
  _holds(H, out) {
    const P = H.pos, C = game.moves.climb, p = game.player, go = (kind, at, axis, more) => () => this._hang(H, kind, at, axis, more);
    for (const l of map.ladders || []) { if (P.y < l.y0 - 0.12 || P.y > l.y1 + 0.14) continue; const y = l.pipe ? P.y : clamp(l.y0 + 0.25 + Math.round((P.y - l.y0 - 0.25) / RUNG) * RUNG, l.y0 + 0.25, l.y1), c = C._at(l, y, _a), dx = P.x - c.x, dz = P.z - c.z; if (dx * dx + dz * dz > 0.2) continue; const side = dx * l.nz - dz * l.nx, ou = dx * l.nx + dz * l.nz, sd = l.pipe ? 0 : clamp(side, -0.18, 0.18), d = Math.hypot(side - sd, ou, P.y - y); if (d < 0.17) out.push([0.15 + d / 0.17 * 0.8, go('ladder', v3(c.x + l.nz * sd, y, c.z - l.nx * sd), l.pipe ? UP : v3(l.nz, 0, -l.nx), { l })]); }
    for (const w of C.wires || []) { const s = clamp(_a.subVectors(P, w.A).dot(w.d), 0.3, w.len - 0.6), c = C._wire(w, s, _a), d = c.distanceTo(P); if (d < 0.17) out.push([0.1 + d / 0.17 * 0.8, go('wire', c.clone(), w.d.clone(), { w, s, v: 0 })]); }
    for (const b of game.world.bars?.list || []) { if (Math.abs(b.c.y - P.y) > 0.2 || _a.subVectors(P, b.c).lengthSq() > (b.half + 0.3) ** 2) continue; const c = onBar(b, P, v3()), d = c.distanceTo(P); if (d < 0.16) out.push([0.1 + d / 0.16 * 0.8, go('bar', c, b.side.clone())]); }
    // the top of a wall, a roof's edge, a crate that cannot move: something flat under your fingers with a drop on your side of it
    const to = _e.set(P.x - this.vr.eye.x, 0, P.z - this.vr.eye.z); if (to.lengthSq() < 0.003) to.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); to.normalize(); for (const f of [0, 0.06, 0.12]) { const t = game.phys.ray(_a.set(P.x + to.x * f, P.y + 0.13, P.z + to.z * f), DOWN, 0.27, TOPS); if (!t || t.t < 0.012 || t.normal.y < 0.6) continue; const y = t.point.y, x = t.point.x, z = t.point.z; if (y < p.pos.y - this.vr.sink + 0.5 && p.grounded) break; const low = game.phys.ray(_b.set(P.x - to.x * 0.2, y + 0.06, P.z - to.z * 0.2), DOWN, 0.55, TOPS), low2 = low && game.phys.ray(_b.set(P.x - to.x * 0.34, y + 0.06, P.z - to.z * 0.34), DOWN, 0.55, TOPS); if (low && low2) break; const d = Math.abs(P.y - y - 0.02) + f * 0.5; out.push([0.45 + d / 0.16 * 0.5, go('edge', v3(x, y + 0.02, z), null, { dir: to.clone() })]); break; }
  }
  _hang(H, kind, at, axis, more) {
    const h = { type: 'climb', kind, at, axis, off: at.clone().sub(H.to), slip: v3(), pose: () => (kind === 'edge' ? POSE.edge : POSE.bar), fit: kind === 'edge' ? this.vr.rig.onEdge() : this.vr.rig.onBar(more?.l?.pipe ? 0.042 : kind === 'wire' ? 0.012 : kind === 'bar' ? 0.02 : 0.015), ...more }; H.hold = h; const a = game.audio, m = kind === 'edge' ? 'climb' : more?.l?.wood ? 'stepWood' : 'stepMetal'; if (m === 'climb') a?.step(0.5, 'climb'); else a?.play(m, { gain: 0.28, rate: rand(1, 1.2), pos: H.pos, ref: 3 }); a?.play('rustle', { gain: 0.22, wet: 0.02 }); this.vr.rig.buzz(H, 0.55, 35); if (kind === 'wire') { h.dir = h.w.flat && _a.set(0, 0, -1).applyQuaternion(this.vr.headQ).dot(h.w.d) < 0 ? -1 : 1; h.v = Math.max(0, game.player.vel.dot(h.w.d) * h.dir); a?.play('magIn', { gain: 0.4, rate: 0.7 }); }
    const p = game.player; if (p.vel.y < -6) { game.mine?.work(1.2, 1); this.vr.rig.buzz(H, 1, 90); }
  }
  /** One step of hanging by the hands: your body goes where they need it. True while you hang. */
  hang(dt) {
    const V = this.vr, p = game.player, L = Object.values(V.hands).filter(H => H.hold?.type === 'climb'); if (!L.length || p.dead || p.noclip) { if (this.hung) this._letGo(L); return false; }
    if (!this.hung) { this.hung = true; p.crouching = p.sliding = false; V.crouch = false; game.moves.climb.stop?.(); const up = TUCK - V.sink; V.sink = TUCK; p.pos.y += up; p.prev.y += up; p.setHeight(1.15); for (const H of Object.values(V.hands)) H.rel.y -= up; this.hv.copy(p.vel); this.n = L.length; }
    // fewer hands than before: what is left takes over from where you are now
    const key = L.map(H => H.side + H.hold.at.x.toFixed(2)).join(); if (key !== this.key) { const was = this.key; this.key = key; if (was) for (const H of L) { const h = H.hold; h.slip.copy(p.pos).sub(_a.copy(h.at).sub(h.off).sub(H.rel)); if (h.slip.length() > 0.5) h.slip.setLength(0.5); } }
    const to = _t.set(0, 0, 0); for (const H of L) { const h = H.hold; if (h.w) this._ride(H, h, dt); h.slip.multiplyScalar(Math.exp(-7 * dt)); to.add(_a.copy(h.at).sub(h.off).sub(H.rel).add(h.slip)); } to.divideScalar(L.length); const v = _u.copy(to).sub(p.pos).divideScalar(dt); if (v.length() > 13) v.setLength(13);
    p.vel.copy(v); p.grounded = false; p.airT = 1; p.jumpBuf = Math.max(0, p.jumpBuf - dt); p.hung = true; const x = p.pos.x, y = p.pos.y, z = p.pos.z; p._move(dt); p.hung = false; p.vel.set((p.pos.x - x) / dt, (p.pos.y - y) / dt, (p.pos.z - z) / dt); this.hv.lerp(p.vel, 1 - Math.exp(-22 * dt)); p.groundBody = null; if (p.vel.length() > 14) p.vel.setLength(14);
    if (p.jumpBuf > 0) { p.jumpBuf = 0; const f = p.forward(_a); for (const H of L) H.hold = null; this._letGo([]); p.vel.set(f.x * 4.6, 5.4, f.z * 4.6); game.audio?.play('whoosh', { gain: 0.3 }); game.mine?.work(0.5, 0.3); return true; }
    // hauled up over an edge, or up a ladder's top: one push and you are on it
    for (const H of L) { const h = H.hold, top = h.kind === 'edge' ? h.at.y : h.l ? h.l.y1 : null; if (top === null || V.eye.y < top + (h.l ? 0.28 : 0.4)) continue; let q = null; if (h.l) q = game.moves.climb._land(h.l); else for (const k of [0.36, 0.5, 0.24]) { const a = _a.set(h.at.x + h.dir.x * k, top + 0.35, h.at.z + h.dir.z * k), g = game.phys.ray(a, DOWN, 0.6, GROUP.walk); if (g && g.normal.y > 0.6) { q = v3(a.x, g.point.y + 0.03, a.z); break; } } if (!q || !p._fits(q, 1.15)) continue; for (const X of L) X.hold = null; this.hung = false; this.key = ''; p.keep = 0; p.mantle = { from: p.pos.clone(), to: q.clone(), t: 0, dur: 0.34, h: q.y - p.pos.y, edge: h.at.clone() }; game.audio?.step(0.8, 'climb'); game.mine?.work(0.6, 0.35); return true; }
    return true;
  }
  _letGo(L) {
    const V = this.vr, p = game.player; this.hung = false; this.key = ''; for (const H of L) H.hold = null; const v = p.vel.copy(this.hv); if (v.length() > 6.8) v.setLength(6.8); p.grounded = false; p.airT = 1;
    // your legs come down again where there is room for them, and your eyes stay where they are
    const down = V.sink; if (down > 0.1 && p._fits(_a.copy(p.pos).setY(p.pos.y - down), 1.8)) { p.pos.y -= down; p.prev.y -= down; V.sink = 0; p.setHeight(1.8); for (const H of Object.values(V.hands)) H.rel.y += down; }
  }
  /** Down a wire by the hands. */
  _ride(H, h, dt) {
    const w = h.w, g = 17 * game.opts.gravity, left = h.dir > 0 ? w.len - h.s : h.s, push = w.flat ? 2.2 : -w.d.y * g * 0.62, O = this.other(H); if (O?.hold?.w === w && O.side === 'right') { const s = h.s0 ??= h.s - O.hold.s; h.s = O.hold.s + s; h.v = O.hold.v; } else { h.v += (push - 0.0135 * h.v * h.v - 0.12 * h.v) * dt; if (left < 3.4) h.v = Math.min(h.v, Math.max(2.4, left * 3.4)); h.v = Math.min(h.v, 17); h.s += h.v * h.dir * dt; }
    game.moves.climb._wire(w, clamp(h.s, 0, w.len), h.at); if ((h.humT = (h.humT || 0) - dt) <= 0 && h.v > 1.5) { h.humT = 0.32; game.audio?.play('slide', { gain: clamp(h.v * 0.02, 0.05, 0.28), rate: 1.2 + h.v * 0.05 }); this.vr.rig.buzz(H, clamp(h.v * 0.05, 0.1, 0.6), 60); }
    if (left < 1.05) { for (const X of [H, O]) if (X?.hold?.w === w) X.hold = null; const k = Math.min(h.v, 4.6) * h.dir; this.hv.set(w.d.x * k, 0.6, w.d.z * k); }
  }
  /** The glove closes round what it holds. */
  _grip(H, h, rdt) {
    const g = H.glove; if (h.kind === 'edge') { const s = H.s, x = _a.set(0, s, 0), y = _b.copy(h.dir).negate(), z = _c.crossVectors(x, y); _q.setFromRotationMatrix(_m.makeBasis(x, y, z)); g.quaternion.copy(H.q).slerp(_q, 0.85); g.position.copy(h.at).add(_d.set(0, 0.012, 0)); } else { const z = _a.set(0, 0, 1).applyQuaternion(H.q), a = _b.copy(h.axis); if (a.dot(z) < 0) a.negate(); g.quaternion.setFromUnitVectors(z, a).multiply(H.q); g.position.copy(h.at); } h.set = true; if (H.to.distanceTo(_c.copy(h.at).sub(h.off)) > 0.62) { h.lateT = (h.lateT || 0) + rdt; if (h.lateT > 0.25) { this.vr.rig.buzz(H, 0.6, 40); H.hold = null; } } else h.lateT = 0;
  }

  // ---------------------------------------------------------------- the clock
  /** Before each step of the physics. */
  step(dt) { for (const H of Object.values(this.vr.hands)) { const h = H.hold; if (!h) continue; if (h.type === 'prop') this._carry(H, h, dt); else if (h.type === 'person') this._drag(H, h, dt); else if (h.type === 'door') this._swing(H, h); else if (h.type === 'pull') this._steer(H, h); } this._flights(dt); this._bladeFly(dt); }
  /** Once per picture, for a hand that does not hold a gun. */
  update(H, rdt) {
    const h = H.hold; if (!h) { this._late(H, rdt); if (H.hold) return; this._punch(H, rdt); this._seek(H, rdt); this._zones(H); return; } const T = h.type;
    if (T === 'mag') this.vr.arms.mag(H, h); else if (T === 'rack') this.vr.arms.rack(H, h, rdt); else if (T === 'prop') this._show(H, h); else if (T === 'nade') this._holdNade(H, h); else if (T === 'knife') this._hold(H, h, rdt); else if (T === 'climb') this._grip(H, h, rdt); else if (T === 'pull') this._pull(H, h, rdt); else if (T === 'phone') this.vr.signs.holdPhone(H, h, rdt);
    else if (T === 'pin') { h.obj.position.set(-0.03 * H.s, -0.05, -0.035).applyQuaternion(H.q).add(H.pos); h.obj.quaternion.copy(H.q); } else if (T === 'person') { const r = h.r; _q.slerpQuaternions(r.q0, r.q1, this.vr.alpha); _a.lerpVectors(r.p0, r.p1, this.vr.alpha); H.glove.position.copy(h.at).applyQuaternion(_q).add(_a); H.glove.quaternion.copy(H.q); h.set = true; } else if (T === 'door') { const D = h.D, a = D.base + D.th, ax = D.style === 'metal' ? _b.set(0, 1, 0) : _b.set(Math.cos(a), 0, -Math.sin(a)), z = _a.set(0, 0, 1).applyQuaternion(H.q); if (ax.dot(z) < 0) ax.negate(); H.glove.quaternion.setFromUnitVectors(z, ax).multiply(H.q); this._handle(D, H.glove.position, h.side); h.set = true; }
  }
  /** A small tick when a hand is over something on your belt or back. */
  _zones(H) { let z = ''; for (const n in SPOT) if (this.gap(H, n) < 0.85) { z = n; break; } if (z !== this.zone[H.side]) { this.zone[H.side] = z; if (z) this.vr.rig.buzz(H, 0.16, 12); } }
  after(rdt) { this._marks(rdt); this.belt(); const S = this.blade?.stuck; if (S?.n && !S.n.gone) { const R = S.n.rig, o = this.blade.obj; _q.copy(R.root.quaternion).multiply(R.R[S.k]); o.position.copy(S.p).applyQuaternion(_q).add(_a.copy(R.P[S.k]).applyQuaternion(R.root.quaternion)).add(R.root.position); o.quaternion.copy(_q).multiply(S.q); } }
  clear() { for (const H of Object.values(this.vr.hands)) if (H.hold) this.release(H, true); this.fly.length = 0; this.hung = false; this.key = ''; if (this.B) this.B.g.visible = false; if (this.blade) { this.blade.out = false; this.blade.stuck = this.blade.free = null; this.blade.obj.visible = false; } for (const R of this.rings || []) R.visible = false; this.far = {}; }
}
/** Things you wear are always near your eyes: never left out of a picture. */
const see0 = g => g.traverse(o => { o.layers.set(0); if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; } });

/** A wound from a blade: the hole or cut itself, what runs from it and what flies. */
export function wound(n, at, bone, deep, d) {
  const G = game.fx.gore; game.audio?.play('smack', { gain: 0.45, pos: at, rate: 0.8 }); game.audio?.play('squelch', { gain: deep ? 1 : 0.75, pos: at, ref: 6 }); if (!G.on) { game.fx.hitFord(at, d, deep); return; }
  G.wound(n, at, bone, deep ? 0.2 : 0.15); const F = G.flesh(n, true), r = G.toRest(n, at, bone); F.ball(r, 0.022, 0.5, null, 2.4); F.run(r, deep ? 9 : 5); F.tex.needsUpdate = true; const o = d.clone().negate(); G.spray(at, o, deep ? 1.1 : 0.7); G.throwDrops(at, o, deep ? 9 : 5, 0.8, deep ? 4 : 2.6, 0.7, 0.22); if (deep) G.squirt(n, bone, { point: at, dir: d, vital: { squirt: 0.9, vessel: 'main' } });
}
