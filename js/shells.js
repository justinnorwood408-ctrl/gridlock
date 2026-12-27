// What guns throw out: empty cases that match the bullet, shotgun shells, the links of a belt, and the magazines you let go of. They bounce, come to rest on whatever is there, and stay for a while.
import { THREE, game, rand, clamp, v3, lite } from './core.js';
import { mergeGeometries } from '../vendor/three.bundle.js';
import { GROUP, M, RAPIER } from './physics.js';
import { stuffAt, isSoft } from './stuff.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = v3(), _v = v3(), _n = v3(), _t = v3(), _c = new THREE.Color(), Y = v3(0, 1, 0);
/** Which case each gun throws out: its shape, radius and length in metres, and its colour if it is not brass. */
const NINE = ['pistol', 0.0049, 0.0192], FORTYFIVE = ['pistol', 0.0061, 0.0228], NATO = ['rifle', 0.0048, 0.0447], BIG = ['rifle', 0.006, 0.0512];
export const CASE = { glock: NINE, mp9: NINE, p250: ['pistol', 0.0054, 0.022], deagle: ['pistol', 0.0069, 0.0327], fennec: FORTYFIVE, ump: FORTYFIVE, xm1014: ['shell', 0.0102, 0.066], m249: NATO, galil: NATO, m4a4: NATO, aug: NATO, ak47: ['rifle', 0.0057, 0.0387, '#8b8c74'], negev: BIG, ssg08: BIG, xm250: BIG, xm2010: ['rifle', 0.0065, 0.0665], awp: ['rifle', 0.00745, 0.0695] };
const BELT = { m249: 0.0062, negev: 0.0075, xm250: 0.0075 };

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0), seg = lite ? 7 : 12;
/** One stretch of a turned shape: points [radius, height], all in one colour. */
const turn = (pts, col, a0 = 0, a = 6.2832) => { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1] - 0.5)), seg, a0, a), c = _c.set(col).toArray(), n = g.attributes.position.count, C = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; };
const BRASS = '#d2a14a', NECK = '#b07a45', DARK = '#17130f', PRIMER = '#a9a49a';
const SHAPES = {
  rifle: () => [[mergeGeometries([turn([[0.01, 0.003], [0.4, 0]], PRIMER), turn([[0.4, 0], [0.96, 0]], BRASS), turn([[0.96, 0], [1, 0.008], [1, 0.028]], BRASS), turn([[1, 0.028], [0.83, 0.037], [0.83, 0.058], [1, 0.076]], '#8d6a30'), turn([[1, 0.076], [0.95, 0.73]], BRASS), turn([[0.95, 0.73], [0.64, 0.82]], NECK), turn([[0.64, 0.82], [0.63, 1]], NECK), turn([[0.63, 1], [0.54, 1]], BRASS), turn([[0.54, 1], [0.52, 0.6], [0.01, 0.6]], DARK)]), 'metal']],
  pistol: () => [[mergeGeometries([turn([[0.01, 0.006], [0.45, 0]], PRIMER), turn([[0.45, 0], [0.97, 0]], BRASS), turn([[0.97, 0], [1, 0.015], [1, 0.055]], BRASS), turn([[1, 0.055], [0.84, 0.075], [0.84, 0.13], [1, 0.17]], '#8d6a30'), turn([[1, 0.17], [0.97, 1]], BRASS), turn([[0.97, 1], [0.87, 1]], BRASS), turn([[0.87, 1], [0.85, 0.3], [0.01, 0.3]], DARK)]), 'metal']],
  shell: () => [[mergeGeometries([turn([[0.01, 0.004], [0.3, 0]], PRIMER), turn([[0.3, 0], [1.06, 0]], BRASS), turn([[1.06, 0], [1.08, 0.012], [1.08, 0.03], [0.99, 0.036]], BRASS), turn([[0.99, 0.036], [1, 0.05], [1, 0.27]], BRASS)]), 'metal'], [mergeGeometries([turn([[0.985, 0.27], [0.985, 0.93], [1.02, 1]], '#a3150f'), turn([[1.02, 1], [0.92, 0.985]], '#c9544a'), turn([[0.92, 0.985], [0.87, 0.9], [0.86, 0.3], [0.01, 0.3]], '#3a0a07')]), 'plastic']],
  link: () => [[mergeGeometries([turn([[0.92, 0.1], [0.92, 0.42]], '#26282c', 0.5, 4.6), turn([[0.92, 0.58], [0.92, 0.9]], '#26282c', 0.5, 4.6), turn([[0.9, 0.3], [0.9, 0.7]], '#1d1f22', 1.6, 2.2)]), 'black']],
};
let MATS; const mats = () => (MATS ||= { metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 }), plastic: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.42 }), black: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide }) });

export class Casings {
  constructor(scene, phys) {
    this.scene = scene; this.phys = phys; this.sets = {}; const n = lite ? 24 : 64;
    for (const k in SHAPES) { const max = k === 'shell' ? n >> 1 : n, meshes = SHAPES[k]().map(([g, m]) => { const o = new THREE.InstancedMesh(g, mats()[m], max); o.frustumCulled = false; o.count = 0; o.visible = false; o.receiveShadow = true; scene.add(o); return o; }); for (const o of meshes) { o.instanceMatrix = meshes[0].instanceMatrix; o.setColorAt(0, _c.set('#fff')); }
      this.sets[k] = { max, i: 0, live: 0, meshes, items: Array.from({ length: max }, () => ({ p: v3(), v: v3(), q: new THREE.Quaternion(), ax: v3(1, 0, 0), w: 0, life: 0, rest: true, r: 0.005, l: 0.02, n: 0 })) }; }
    this.mags = []; this.max = lite ? 3 : 7;
  }
  _put(kind, p, v, q, r, l, col = '#ffffff') {
    const S = this.sets[kind], i = S.i, c = S.items[i]; S.i = (i + 1) % S.max; for (const o of S.meshes) { o.count = Math.max(o.count, i + 1); o.visible = true; o.setColorAt(i, _c.set(col)); o.instanceColor.needsUpdate = true; }
    c.p.copy(p); c.v.copy(v); c.q.copy(q); c.ax.set(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize(); c.w = rand(14, 38); c.life = lite ? 9 : 30; c.rest = false; c.n = 0; c.r = r; c.l = l;
  }
  /** An empty case out of gun `id`: where, how fast, and which way it points. */
  add(id, p, v, q) {
    const C = CASE[id]; if (!C) return; this._put(C[0], p, v, q, C[1], C[2], C[3]);
    if (BELT[id]) { _t.copy(v).multiplyScalar(rand(0.55, 0.85)); _t.x += rand(-0.5, 0.5); _t.y += rand(-0.7, 0.2); _t.z += rand(-0.5, 0.5); this._put('link', p, _t, q, BELT[id], BELT[id] * 2.6); }
  }
  update(dt) {
    for (const k in this.sets) {
      const S = this.sets[k]; if (!S.meshes[0].visible) continue; let dirty = false, any = false;
      for (let i = 0; i < S.meshes[0].count; i++) {
        const c = S.items[i]; if (c.life <= 0) continue; c.life -= dt; any = true; if (c.rest && c.life > 0.4 && !c.new) continue; dirty = true; c.new = false;
        if (!c.rest) {
          c.v.y -= 13 * dt; const l = c.v.length() * dt; _v.copy(c.v).normalize(); const h = l > 1e-5 && this.phys.ray(c.p, _v, l + c.r + 0.003, GROUP.staticOnly | M.PROP);
          if (h) {
            _n.copy(h.normal); c.p.copy(h.point).addScaledVector(_n, c.r); const d = c.v.dot(_n), hit = -d; c.v.addScaledVector(_n, -d * 1.4).multiplyScalar(0.62); c.w *= 0.6;
            if (c.n++ < 2 && hit > 0.7) { const soft = isSoft(stuffAt(h.point, _n, h.owner)); if (soft) { c.v.multiplyScalar(0.25); c.w *= 0.3; } else if (k !== 'link' && Math.random() < 0.7) game.audio?.casing(c.p, k === 'shell' ? 0 : c.l, clamp(hit / 4, 0.25, 1)); }
            if (c.v.lengthSq() < 0.1 || c.n > 7) { c.rest = c.new = true; _t.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).cross(_n).normalize(); c.q.setFromUnitVectors(Y, _t); c.q.premultiply(_q.setFromAxisAngle(_n, 0)); }
          } else c.p.addScaledVector(c.v, dt);
          if (!c.rest) c.q.premultiply(_q.setFromAxisAngle(c.ax, c.w * dt));
        }
        const z = c.life > 0.4 ? 1 : Math.max(0, c.life / 0.4); if (z <= 0) _m.copy(HIDE); else _m.compose(c.p, c.q, _s.set(c.r * z, c.l * z, c.r * z)); S.meshes[0].setMatrixAt(i, _m);
      }
      if (dirty) S.meshes[0].instanceMatrix.needsUpdate = true; if (!any) for (const o of S.meshes) o.visible = false;
    }
    for (let i = this.mags.length - 1; i >= 0; i--) {
      const g = this.mags[i], b = g.body; if ((g.life -= dt) <= 0) { this._gone(i); continue; } if (g.still && b.isSleeping()) continue; const t = b.translation(), r = b.rotation(), v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z); g.obj.position.set(t.x, t.y, t.z); g.obj.quaternion.set(r.x, r.y, r.z, r.w); g.obj.updateMatrix();
      if (g.fast - sp > 0.9 && g.n < 3) { g.n++; const soft = isSoft(stuffAt(_v.set(t.x, t.y - 0.05, t.z), Y, null)); game.audio?.play(soft ? 'land' : 'bounce', { gain: clamp((g.fast - sp) * 0.07, 0.05, 0.3) * (soft ? 0.5 : 1), rate: rand(1.15, 1.45), pos: g.obj.position, ref: 3, gap: 0.04 }); } g.fast = sp; g.still = b.isSleeping();
    }
  }
  /** Let go of a magazine. The mesh is in the gun's own frame; `p` and `q` say where that frame is now. */
  mag(geo, mat, p, q, v, spin = 4) {
    if (this.mags.length >= this.max) this._gone(0); if (!geo.boundingBox) geo.computeBoundingBox(); const B = geo.boundingBox, c = B.getCenter(_t), h = B.getSize(_s).multiplyScalar(0.5), R = this.phys.world;
    const body = R.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.1).setAngularDamping(0.6).setCcdEnabled(true)); body.setLinvel(v, true); body.setAngvel({ x: rand(-spin, spin), y: rand(-spin, spin), z: rand(-spin, spin) }, true);
    R.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.006, h.x * 0.92), Math.max(0.012, h.y * 0.96), Math.max(0.01, h.z * 0.9)).setTranslation(c.x, c.y, c.z).setMass(0.45).setFriction(0.8).setRestitution(0.14).setCollisionGroups(GROUP.bits), body);
    const obj = new THREE.Mesh(geo, mat); obj.castShadow = obj.receiveShadow = true; obj.matrixAutoUpdate = false; obj.position.copy(p); obj.quaternion.copy(q); obj.updateMatrix(); this.scene.add(obj); this.mags.push({ body, obj, life: 45, fast: 0, n: 0, still: false });
  }
  _gone(i) { const g = this.mags[i]; this.phys.removeBody(g.body); this.scene.remove(g.obj); this.mags.splice(i, 1); }
  clear() { while (this.mags.length) this._gone(0); for (const k in this.sets) { const S = this.sets[k]; S.i = 0; for (const c of S.items) c.life = 0; for (const o of S.meshes) { o.count = 0; o.visible = false; } } }
}
