// The six maps. The grid is described in world.js; each of the others has a file of its own.
import { THREE, game, rand, v3 } from './core.js';
import { loadModel } from './assets.js';
import { layout as gridLayout } from './world.js';
import { hang } from './og.js';
import { trenchMap } from './trench.js';
import { SUBURBS } from './suburbs.js';
import { OLDTOWN } from './oldtown.js';
import { FOREST } from './forest.js';
import { winterMap } from './winter.js';
import { snowfall, snowStep } from './snow.js';

const _p = v3();
const kits = {}, kit = (name, on, max) => (kits[name] ||= loadModel('maps/' + name, on, { maxTexture: max }).catch(e => { delete kits[name]; throw e; }));
/** Phones: give back the graphics memory of the maps you are not on. What the next map uses goes up again by itself. */
export async function freeKits() { for (const k in kits) (await kits[k].catch(() => null))?.scene.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) for (const n in m) if (m[n]?.isTexture) m[n].dispose(); }); }

/** Make every triangle of an object solid. */
function solid(o, keep) {
  o.updateMatrixWorld(true); const pos = [], idx = []; o.traverse(m => { if (!m.isMesh) return; const P = m.geometry.attributes.position, I = m.geometry.index, base = pos.length / 3; for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos.push(_p.x, _p.y, _p.z); } for (let i = 0; i < I.count; i += 3) { const a = base + I.getX(i), b = base + I.getX(i + 1), c = base + I.getX(i + 2); if (!keep || [a, b, c].some(k => keep(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]))) idx.push(a, b, c); } });
  game.phys.staticMesh(pos, idx);
}

// ---------------------------------------------------------------- what stands on every map

export const MAPS = {
  grid: {
    name: 'The Grid', note: 'Nine big areas to explore', bytes: 0, half: 144, max: 40, spawn: { x: 0, y: 0, z: 21, yaw: 0 }, layout: gridLayout, build: W => hang(W), outer: true, walls: true, ao: true,
    pads: [{ x: -38, y: 4, z: -25, r: 1.1, vy: 18.5 }, { x: -44, y: 0, z: 31, r: 1.1, vy: 15.5 }, { x: 0, y: 0, z: -9.5, r: 1.1, vy: 12 },
      { x: -24, y: 0, z: -131, r: 1.1, vy: 29 }, { x: 24, y: 0, z: -131, r: 1.1, vy: 33 }, { x: -24, y: 0, z: -98, r: 1.1, vy: 22 }, { x: 24, y: 0, z: -98, r: 1.1, vy: 24 }, { x: -24, y: 0, z: -65, r: 1.1, vy: 20 }, { x: 0, y: 0, z: -124, r: 1.1, vy: 27 },   // downtown roofs
      { x: 121, y: 0, z: -9, r: 1.1, vy: 20 }, { x: 4, y: 0, z: 101.9, r: 1.1, vy: 15 }, { x: -78, y: 0, z: 0, r: 1.1, vy: 30 }, { x: 98, y: 2, z: -98, r: 1.1, vy: 20 }, { x: -98, y: 3, z: -98, r: 1.1, vy: 24 }, { x: 98, y: 0, z: 84, r: 1.1, vy: 18 }],
    // ladders [x, z, which way they face, from, to] and wires to slide down, with the floor under each end
    rungs: [[-26, -103, 1, 0, 0, 10.95], [26, -94, -1, 0, 0, 12.95], [-26, -61, 1, 0, 0, 8.95], [5, -126, 0, 1, 0, 16.95], [26, -135, -1, 0, 0, 24.95], [20, -9, -1, 0, 0, 4.2], [74, 8.6, -1, 0, 0, 9.2], [-80, 2.6, 1, 0, 0, 20.95], [32, 76, 0, -1, 0, 5.95], [-32, 120, 0, 1, 0, 5.95]],
    wires: [{ a: [33, 26.55, -124.6], b: [33, 14.75, -104.8], foot: [24, 12] }, { a: [-7.3, 18.55, -126.6], b: [-17, 2.95, -72], foot: [16, 0] }, { a: [-80.7, 22.55, -1.5], b: [-52, 2.95, 4], foot: [20, 0] }, { a: [-40.4, 14.55, -30.4], b: [-19.5, 2.95, 1], foot: [12, 0] }],
    indoor: [{ x0: 20, z0: -16, x1: 42, z1: 8, y: 2.9 }],            // floor under a roof: the path grid looks for ground below this height instead of from the sky
    edges: [[-45, 45], [45, 45], [-45, 2], [46, 12], [0, 45], [20, -44], [-22, -45], [45, -30], [-20, 45], [-45, 22], [0, -54], [54, 0], [0, 56], [-54, 0], [54, -54], [-54, -54], [54, 54], [-54, 54], // near the middle, then the areas around it
      [-20, -110], [20, -86], [-14, -141], [46, -98], [-46, -98], [136, 0], [70, 30], [70, -30], [98, 48], [98, -44], [0, 141], [-28, 98], [28, 98], [26, 74], [-26, 122], [-138, 0], [-98, 42], [-98, -42], [-66, 14], [107, -98], [140, -98], [98, -140], [62, -98], [-98, -78], [-140, -98], [-98, -140], [-62, -98], [98, 88], [140, 98], [98, 140], [60, 98], [-98, 54], [-140, 98], [-98, 140], [-62, 98]],
    populate({ N, P, ground, q }) {
      const HOUSE = { x0: 20, z0: -16, x1: 42, z1: 8 };
      for (const [x, z] of [[-5, -24], [5, -24], [0, -34], [-7, -34], [6.5, -44.5]]) { const pos = ground(x, z, 3); N.spawn('dummy', pos, 0, { ...q, set: { home: { pos, yaw: 0 } } }); }
      for (const x of [-9.5, 9.5]) P.spawn('gong', v3(x, 1.92, -29.5), null, q); P.spawn('gong', v3(-2, 1.42, -39), null, q); P.spawn('gong', v3(2, 1.42, -39), null, q);
      [[24, -3, 0], [28.5, 5, 2], [37, -12, -1], [35, 5, 3]].forEach(([x, z, yaw], i) => { const pos = ground(x, z, 2.8), home = { pos, yaw, zone: HOUSE, wait: 20 }; N.spawn(i === 1 ? 'bob' : 'fight', pos, yaw, { ...q, set: { home, zone: HOUSE } }); });
      for (const [x, z, k] of [[-15, 3, 'bob'], [9, 2, 'dummy'], [-30, 12, 'dummy'], [16, 32, 'bob'], [-6, 6, 'bob']]) N.spawn(k, ground(x, z), rand(6.28), q);
      // the areas around the middle: a few people in each
      for (const [x, z, k, top] of [[0, -78, 'bob'], [-18, -104, 'dummy'], [18, -108, 'fight'], [-5, -93, 'fight', 2.9], [98, -8, 'fight', 7.8], [90, -2, 'dummy', 7.8], [84, 16, 'bob'], [2, 64, 'bob'], [-28, 96, 'dummy'], [-98, 14, 'bob'], [-84, -14, 'dummy'], [98, -90, 'fight'], [90, -98, 'dummy'], [-98, -88, 'dummy'], [-76, -66, 'bob'], [84, 93, 'bob'], [98, 116, 'fight', 2.9], [112, 92, 'dummy'], [-98, 97.5, 'fight'], [-90, 108, 'dummy']]) N.spawn(k, ground(x, z, top), rand(6.28), q);
      for (const [s, x, z, r] of [['barrels', 12, -84, 0.3], ['pyramid', 64, 18, 0.2], ['barrels', 104, 34, 0], ['pyramid', -98, 24, 0.4], ['barrels', 90, -90, 0.2], ['dominoes', 98, 78, 0], ['barrels', -84, 104, 0.1]]) P.spawnSet(s, ground(x, z), r);
      const hero = N.spawn('bob', ground(0.62, 18.3), 0, q); hero?.befriend();
      P.spawnSet('pyramid', ground(-6, 12), 0.35); P.spawnSet('barrels', ground(9, -4), 0.2); P.spawnSet('barrels', ground(-20, -4), 0.4); P.spawnSet('dominoes', ground(2, 33), 0);
      for (const [t, x, z] of [['ball', 3, 9], ['ball', -2, 10], ['bigball', -9, 22], ['crate', 12.5, 3], ['crate', 13.4, 3.6], ['barrel', 26, 14], ['barrel', 25, 15], ['boom', 16.5, -6], ['box', 5, 15], ['box', 5.2, 14.2]]) { const g = ground(x, z); P.spawn(t, g.setY(g.y + ({ ball: 0.3, bigball: 1, box: 0.25, crate: 0.5 }[t] || 0.45)), null, q); }
    },
  },

  // -------------------------------------------------------------- a brick estate, made in suburbs.js
  city: SUBURBS,

  // -------------------------------------------------------------- a market square and its streets, made in oldtown.js
  town: OLDTOWN,

  // -------------------------------------------------------------- hills, a brook and tall trees, made in forest.js
  forest: FOREST,

  // -------------------------------------------------------------- a Soviet estate at the end of a winter day, made in winter.js
  soviet: winterMap({ load: kit, solid }),
};
MAPS.trench = trenchMap({ snowfall, ash(M, W, dt) { snowStep(M.fall, W, dt); } });
for (const id in MAPS) MAPS[id].id = id;
