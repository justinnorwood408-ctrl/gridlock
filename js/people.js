// Who stands where on a map: test dummies, Bobs who guard a place or stroll about, people at home, and loose things to play with.
import { rand, v3 } from './core.js';

/** Test dummies, Bobs and props around the given places. */
export function people({ N, P, ground, q }, o) {
  for (const [x, z, yaw = 0] of o.dummies || []) { const pos = ground(x, z); N.spawn('dummy', pos, yaw, { ...q, set: { home: { pos, yaw } } }); }
  // some Bobs guard their own spot, others can be talked down; a few more stroll about
  (o.hostiles || []).forEach(([x, z, yaw = 0, r = 9], i) => { const pos = ground(x, z), zone = { x0: x - r, z0: z - r, x1: x + r, z1: z + r }, home = { pos, yaw, zone, wait: 24 }; N.spawn(i % 2 ? 'bob' : 'fight', pos, yaw, { ...q, set: { home, zone } }); });
  (o.civs || []).forEach(([x, z], i) => { if (i % 2) N.spawn('dummy', ground(x, z), rand(6.28), q); else N.spawn('bob', ground(x, z), rand(6.28), q); }); const a = N.spawn('bob', ground(...o.ally), 0, q); a?.befriend();
  for (const [t, x, z, y = 0.5] of o.props || []) { const g = ground(x, z); P.spawn(t, g.setY(g.y + y), null, q); } for (const [t, x, z, r = 0] of o.sets || []) P.spawnSet(t, ground(x, z), r);
}

/** Some people at home: every so many rooms one, in turn Jake, a Bob who fights and one who does not. */
export function atHome({ N, ground, q }, spots, every, from = 0) {
  let n = 0; for (let i = from; i < spots.length && N.list.length < N.max; i += every) { const [x, z, top] = spots[i], pos = ground(x, z, top), yaw = rand(6.28), t = n++ % 3, zone = { x0: x - 4, z0: z - 4, x1: x + 4, z1: z + 4 }; if (t === 1) N.spawn('fight', pos, yaw, { ...q, set: { home: { pos, yaw, zone, wait: 24 }, zone } }); else N.spawn(t ? 'bob' : 'dummy', pos, yaw, { ...q, set: { home: { pos, yaw } } }); }
}
/** Things on the ground: [kind, x, z, height, turn, how high to look for the ground, lying down]. */
export function things({ P, ground, q }, list) { for (const [t, x, z, y = 0.5, r = 0, top, flat] of list) { const g = ground(x, z, top), a = Math.sin(r / 2), b = Math.cos(r / 2), h = Math.SQRT1_2; P.spawn(t, v3(g.x, g.y + y, g.z), flat ? { x: b * h, y: a * h, z: -a * h, w: b * h } : { x: 0, y: a, z: 0, w: b }, q); } }
