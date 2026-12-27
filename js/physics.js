// Thin layer over Rapier: collision groups, static shapes, ray casts and "who owns this collider".
import RAPIER from '../vendor/rapier.js';
import { THREE, STEP } from './core.js';
export { RAPIER };

// membership bits
export const M = { STATIC: 1, PROP: 2, PLAYER: 4, NPC: 8, RAG: 16, STEPS: 32, SLOPE: 64, GLASS: 128, DOOR: 256, LEAF: 512, BITS: 1024, HAND: 2048 };
const grp = (member, filter) => ((member << 16) | filter) >>> 0;
export const GROUP = {
  static: grp(M.STATIC, 0xffff),
  steps: grp(M.STEPS, M.PROP | M.RAG | M.BITS),            // real stair steps: props, bodies and bullets
  slope: grp(M.SLOPE, M.PLAYER | M.NPC),          // hidden slope over the stairs: characters only, so walking is smooth
  glass: grp(M.GLASS, M.PLAYER | M.NPC | M.PROP | M.RAG),   // window panes: they stop bodies and bullets, but you see through them (panes.js)
  leaf: grp(M.LEAF, M.PROP | M.RAG),              // the same for a glass door: you see and shoot through it
  door: grp(M.DOOR, M.PROP | M.RAG),              // door leaves: characters push them open instead of bumping into them (doors.js)
  prop: grp(M.PROP, M.STATIC | M.PROP | M.PLAYER | M.NPC | M.RAG | M.STEPS | M.GLASS | M.DOOR | M.LEAF | M.HAND),
  bits: grp(M.BITS, M.STATIC | M.STEPS),           // dropped magazines: they land on the ground and nobody trips over them
  player: grp(M.PLAYER, M.STATIC | M.PROP | M.RAG | M.SLOPE | M.NPC | M.GLASS),
  playerMove: grp(M.PLAYER, M.STATIC | M.PROP | M.SLOPE | M.NPC | M.GLASS),
  npc: grp(M.NPC, M.STATIC | M.PROP | M.SLOPE | M.PLAYER | M.RAG | M.GLASS),
  npcMove: grp(M.NPC, M.STATIC | M.PROP | M.SLOPE | M.PLAYER | M.GLASS),
  rag: grp(M.RAG, M.STATIC | M.PROP | M.STEPS | M.RAG | M.GLASS | M.DOOR | M.LEAF | M.HAND),
  hand: grp(M.HAND, M.PROP | M.RAG),              // your hands in VR push things and bodies about, never you
  peek: grp(M.PLAYER, 0x8000),                    // your head leaning out: only bullets meet it, it never bumps into things
  // ray filters
  bullet: grp(0xffff, M.STATIC | M.PROP | M.RAG | M.STEPS | M.DOOR),
  npcBullet: grp(0xffff, M.STATIC | M.PROP | M.RAG | M.STEPS | M.PLAYER | M.DOOR),
  sight: grp(0xffff, M.STATIC | M.PROP | M.DOOR),
  ground: grp(0xffff, M.STATIC | M.SLOPE | M.PROP),
  staticOnly: grp(0xffff, M.STATIC | M.STEPS),
  walk: grp(0xffff, M.STATIC | M.SLOPE | M.GLASS),
};

export class Physics {
  static async init() { await RAPIER.init(); return new Physics(); }
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -12, z: 0 });
    this.world.timestep = STEP;
    this.world.numSolverIterations = 6;
    this.owners = new Map();                      // collider handle -> game object
    this._ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
    this._hit = { t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), collider: null, owner: null };
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    // parts of one body only touch each other once they have come apart (see ragdoll.js)
    this.events = new RAPIER.EventQueue(true);
    this.hooks = { filterContactPair: (a, b) => { const A = this.owners.get(a), B = this.owners.get(b); return A?.rag && B?.rag && A.rag === B.rag && !A.rag.apart[A.idx * 16 + B.idx] ? null : 1; }, filterIntersectionPair: () => true };
  }
  step() { this.world.step(this.events, this.hooks); this.events.clear(); }
  own(collider, owner) { this.owners.set(collider.handle, owner); return collider; }
  removeBody(body) {
    for (let i = 0; i < body.numColliders(); i++) this.owners.delete(body.collider(i).handle);
    this.world.removeRigidBody(body);
  }
  removeCollider(c) { this.owners.delete(c.handle); this.world.removeCollider(c, true); }

  staticBox(cx, cy, cz, hx, hy, hz, group = GROUP.static, quat = null, owner = null) {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setCollisionGroups(group).setFriction(0.9).setRestitution(0.05);
    if (quat) d.setRotation(quat);
    const c = this.world.createCollider(d, this.fixed);
    owner ||= this.made; return owner ? this.own(c, owner) : c;
  }
  _made(c) { return this.made ? this.own(c, this.made) : c; }
  /** Everything the map is made of hangs on one body, so a new map starts with a new one. */
  resetFixed() { this.made = null; this.removeBody(this.fixed); this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()); }
  staticMesh(points, index, group = GROUP.static) { return this._made(this.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(index), RAPIER.TriMeshFlags?.FIX_INTERNAL_EDGES).setCollisionGroups(group).setFriction(0.9), this.fixed)); }
  staticRod(x, y, z, hh, r) { return this._made(this.world.createCollider(RAPIER.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z).setCollisionGroups(GROUP.static).setFriction(0.8), this.fixed)); }
  staticHull(points, group = GROUP.static, owner = null) {
    const c = this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points)).setCollisionGroups(group).setFriction(0.9), this.fixed); owner ||= this.made;
    return owner ? this.own(c, owner) : c;
  }

  /** Cast a ray. Returns a shared result object (copy what you keep) or null. `dir` must be unit length. */
  ray(o, d, max, filter, excludeBody) {
    const r = this._ray; r.origin.x = o.x; r.origin.y = o.y; r.origin.z = o.z; r.dir.x = d.x; r.dir.y = d.y; r.dir.z = d.z;
    const h = this.world.castRayAndGetNormal(r, max, true, undefined, filter, undefined, excludeBody);
    if (!h) return null;
    const out = this._hit;
    out.t = h.timeOfImpact; out.collider = h.collider; out.owner = this.owners.get(h.collider.handle) || null;
    out.point.set(o.x + d.x * out.t, o.y + d.y * out.t, o.z + d.z * out.t);
    out.normal.set(h.normal.x, h.normal.y, h.normal.z);
    return out;
  }
  /** The same for a bullet or a fist: glass in the way bursts and does not stop it. */
  shot(o, d, max, filter, by, excludeBody) { for (let i = 0; i < 8; i++) { const h = this.ray(o, d, max, (filter | M.GLASS | M.LEAF) >>> 0, excludeBody); if (!h?.owner?.smash) return h; h.owner.smash(h.point.clone(), d, by); } return null; }
  /** True when nothing solid stands between two points. */
  /** Does somebody who was just moved stand on something? The controller now and then misses the ground right under its feet, so whatever stops a fall counts too. */
  stands(c, who, want, got, filter) {
    if (c.computedGrounded()) { who.held = 0; return true; } if (want > -0.003 || got < want * 0.2) { who.held = 0; return false; }
    for (let i = 0, n = c.numComputedCollisions(); i < n; i++) if (c.computedCollision(i)?.normal1.y > 0.6) return true;
    const h = this.ray({ x: who.pos.x, y: who.pos.y + 0.4, z: who.pos.z }, { x: 0, y: -1, z: 0 }, 0.5, filter); if (h && h.normal.y > 0.6) return true; return (who.held = (who.held || 0) + 1) > 3;
  }
  clear(a, b, filter = GROUP.sight, excludeBody) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
    if (l < 1e-4) return true;
    const r = this._ray; r.origin.x = a.x; r.origin.y = a.y; r.origin.z = a.z; r.dir.x = dx / l; r.dir.y = dy / l; r.dir.z = dz / l;
    return !this.world.castRay(r, l - 0.02, true, undefined, filter, undefined, excludeBody);
  }
}
