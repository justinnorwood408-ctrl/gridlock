// Loadouts: which two guns you spawn with, and what is fitted to each gun. Every part changes how the gun handles, and is
// built onto the gun you hold, so you can see it. Parts are kept per gun, and saved with the settings.
import { THREE, game, settings, saveSettings, v3 } from './core.js';
import { GUNS } from './guns.js';

/** [id, name, what it does]. The first of each list is "nothing fitted". */
export const PARTS = {
  muzzle: { name: 'Muzzle', list: [['none', 'Bare', 'Nothing on the end'], ['comp', 'Compensator', 'Less climb and drift, bigger flash'], ['brake', 'Muzzle brake', 'Much less kick, very loud'], ['supp', 'Suppressor', 'Quiet, no flash, a little less kick, slower to aim']] },
  grip: { name: 'Grip', long: true, list: [['none', 'None', 'Hand on the handguard'], ['vert', 'Vertical grip', 'Much less sideways drift'], ['angled', 'Angled grip', 'Aims faster, a little less climb'], ['bipod', 'Folding bipod', 'Very steady when you crouch, slower to aim']] },
  laser: { name: 'Side rail', list: [['none', 'None', 'Nothing on the rail'], ['laser', 'Red laser', 'Tighter from the hip, puts a dot where you point'], ['light', 'Torch', 'Lights up whatever you point at']] },
  mag: { name: 'Magazine', list: [['std', 'Standard', 'As it comes'], ['ext', 'Extended', 'Half as many rounds again, slower to reload'], ['fast', 'Taped pair', 'Quicker reloads']] },
  ammo: { name: 'Rounds', list: [['ball', 'Ball', 'Plain rounds'], ['hp', 'Hollow point', 'Hurts more, pushes less'], ['ap', 'Armour piercing', 'Hurts a bit less, hits much harder']] },
};
const L = () => (settings.loadout ||= { on: true, p: 'fennec', s: 'glock', kits: {} });
export const loadout = L;
/** What gun id may have: rockets take nothing, pistols take no grip. */
export function fits(id, part) { const G = GUNS[id]; if (!G || G.rocket) return false; return !(part === 'grip' && G.slot); }
export function kitOf(id) { const k = L().kits[id] || {}, o = {}; for (const p in PARTS) o[p] = fits(id, p) && PARTS[p].list.some(x => x[0] === k[p]) ? k[p] : PARTS[p].list[0][0]; return o; }
export function setPart(id, part, v) { const K = L().kits; K[id] = { ...kitOf(id), [part]: v }; cache.delete(id); saveSettings(); game.weapon?.refit?.(); }

const cache = new Map();
/** The gun's numbers with its parts fitted. */
export function modded(id) {
  const G = GUNS[id]; if (!G) return G; const K = kitOf(id), key = JSON.stringify(K), c = cache.get(id); if (c && c.key === key) return c.g;
  const g = { ...G, base: G, kit: K, adsK: 1, flashK: 1, noise: 42, snd: [...G.snd] };
  if (K.muzzle === 'comp') { g.kick *= 0.84; g.drift *= 0.7; g.flashK = 1.35; g.snd[2] *= 1.12; }
  if (K.muzzle === 'brake') { g.kick *= 0.7; g.drift *= 0.88; g.flashK = 1.6; g.snd[2] *= 1.3; g.noise = 55; }
  if (K.muzzle === 'supp') { g.kick *= 0.9; g.adsK *= 1.1; g.flashK = 0; g.snd[2] *= 0.36; g.snd[1] *= 0.92; g.noise = 12; g.quiet = true; }
  if (K.grip === 'vert') { g.drift *= 0.6; g.adsK *= 1.04; }
  if (K.grip === 'angled') { g.kick *= 0.92; g.adsK *= 0.8; }
  if (K.grip === 'bipod') { g.bipod = true; g.adsK *= 1.12; }
  if (K.laser === 'laser') { g.hip *= 0.68; g.laser = true; }
  if (K.laser === 'light') g.torch = true;
  if (K.mag === 'ext') { g.mag = Math.round(G.mag * 1.5); g.reload *= 0.86; }
  if (K.mag === 'fast') g.reload *= 1.18;
  if (K.ammo === 'hp') { g.dmg *= 1.2; g.pow *= 0.75; }
  if (K.ammo === 'ap') { g.dmg *= 0.9; g.pow *= 1.45; g.head *= 1.05; }
  cache.set(id, { key, g }); return g;
}
/** The numbers the loadout page shows, 0 to 1 each, higher is better. */
export function stats(g) { const r = 60 / g.rpm; return [['Damage', Math.min(1, g.dmg * (g.pellets || 1) / 120)], ['Recoil control', 1 - Math.min(1, g.kick / 5)], ['Hip accuracy', 1 - Math.min(1, g.hip / 3)], ['Handling', 1 - Math.min(1, (g.adsK - 0.6) / 0.9)], ['Fire rate', Math.min(1, 0.1 / r)], ['Rounds', Math.min(1, g.mag / 100)], ['Quiet', 1 - Math.min(1, g.noise / 55)]]; }

// ---------------------------------------------------------------- the parts themselves, in the guns' shared space: x right, y up, -z forward
const mats = {}, M = (k, o) => (mats[k] ||= new THREE.MeshStandardMaterial(o));
const black = () => M('black', { color: '#16171a', roughness: 0.45, metalness: 0.65 }), poly = () => M('poly', { color: '#222427', roughness: 0.8, metalness: 0.05 }), steel = () => M('steel', { color: '#3a3d42', roughness: 0.35, metalness: 0.85 });
const lens = () => M('lens', { color: '#000', emissive: '#ff2a1a', emissiveIntensity: 2, roughness: 0.2 }), glass = () => M('glass', { color: '#d8e4ff', emissive: '#fff4d6', emissiveIntensity: 1.6, roughness: 0.1 });
const along = (r0, r1, len, n = 24) => new THREE.CylinderGeometry(r1, r0, len, n).rotateX(-Math.PI / 2);   // a cylinder lying along the gun, r1 at the front
function part(kind, v, at) {
  const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const [x, y, z] = at;
  if (kind === 'muzzle') {
    if (v === 'supp') { add(along(0.019, 0.019, 0.17, 28), black(), x, y, z - 0.085); add(along(0.0195, 0.019, 0.012, 28), steel(), x, y, z - 0.006); add(along(0.019, 0.014, 0.01, 28), black(), x, y, z - 0.175); for (let i = 0; i < 6; i++) add(new THREE.TorusGeometry(0.0192, 0.0009, 6, 28), steel(), x, y, z - 0.03 - i * 0.025); }
    if (v === 'comp') { add(along(0.012, 0.012, 0.055, 18), steel(), x, y, z - 0.027); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.003, 0.008, 0.007), black(), x + s * 0.0115, y + 0.002, z - 0.012 - i * 0.014); }
    if (v === 'brake') { add(along(0.016, 0.016, 0.07, 6), steel(), x, y, z - 0.035); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(0.004, 0.02, 0.012), black(), x + s * 0.0145, y, z - 0.02 - i * 0.026); }
    if (v !== 'none') g.userData.len = { supp: 0.18, comp: 0.055, brake: 0.07 }[v];
  }
  if (kind === 'grip') {
    if (v === 'vert') { const c = add(new THREE.CylinderGeometry(0.016, 0.014, 0.085, 16), poly(), x, y - 0.05, z); c.rotation.x = 0.12; add(new THREE.BoxGeometry(0.022, 0.012, 0.04), black(), x, y - 0.006, z); for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.0158, 0.0012, 6, 18).rotateX(Math.PI / 2), black(), x, y - 0.025 - i * 0.012, z + i * 0.0015); }
    if (v === 'angled') { const s = new THREE.Shape([[0, 0], [0.075, 0], [0.06, -0.035], [0.015, -0.03]].map(p => new THREE.Vector2(...p))), e = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }); e.translate(0, 0, -0.011); e.rotateY(Math.PI / 2); add(e, poly(), x, y - 0.002, z + 0.035); }
    if (v === 'bipod') { add(new THREE.BoxGeometry(0.03, 0.014, 0.04), black(), x, y - 0.008, z); for (const s of [-1, 1]) { const l = add(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 8), steel(), x + s * 0.008, y - 0.01, z - 0.085); l.rotation.x = Math.PI / 2 - 0.08; add(new THREE.SphereGeometry(0.006, 8, 6), poly(), x + s * 0.008, y - 0.017, z - 0.17); } }
  }
  if (kind === 'laser' && v !== 'none') {
    const s = x > 0.001 ? 1 : x < -0.001 ? -1 : 0; add(new THREE.BoxGeometry(0.012, 0.022, 0.05), black(), x + s * 0.006, y, z); add(new THREE.BoxGeometry(0.004, 0.026, 0.03), steel(), x, y, z);
    if (v === 'laser') { add(along(0.004, 0.004, 0.004, 10), lens(), x + s * 0.006, y + 0.004, z - 0.026); add(new THREE.BoxGeometry(0.006, 0.006, 0.006), steel(), x + s * 0.013, y - 0.006, z + 0.012); }
    if (v === 'light') { add(along(0.012, 0.014, 0.05, 18), black(), x + s * 0.014, y - 0.004, z - 0.01); add(along(0.0115, 0.0115, 0.002, 18), glass(), x + s * 0.014, y - 0.004, z - 0.036); }
  }
  g.traverse(o => { o.layers.set(1); if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; } }); return g;
}
const _r = new THREE.Raycaster(), _a = v3(), _b = v3(); _r.layers.enableAll();
/** Where the parts sit on this gun, found by feeling along its shape once. toF takes world space into the guns' shared space. */
export function measure(meshes, toF, F, muzzle, slot) {
  const hit = (o, d) => { _a.copy(o).applyMatrix4(_m.copy(toF).invert()); _b.copy(d).applyQuaternion(F); _r.set(_a, _b); _r.far = 0.6; const h = _r.intersectObjects(meshes, false)[0]; return h ? h.point.clone().applyMatrix4(toF) : null; };
  const [mx, my, mz] = muzzle, len = -mz;                 // the muzzle is |mz| in front of the trigger
  const gf = slot ? 0 : Math.min(0.2, len * 0.42), under = slot ? null : hit(v3(0, -0.3, -gf), v3(0, 1, 0));
  const lf = slot ? Math.max(0.05, len - 0.06) : Math.min(len - 0.08, Math.max(0.22, len * 0.55)), side = slot ? hit(v3(0, -0.3, -lf), v3(0, 1, 0)) : hit(v3(-0.3, my - 0.006, -lf), v3(1, 0, 0));   // a pistol's goes under the barrel, a rifle's on the left side, the one you see
  return { muzzle: [mx, my, mz], grip: under ? [0, under.y - 0.002, under.z] : null, rail: slot ? (side ? [0, side.y - 0.012, side.z] : [0, my - 0.03, -lf]) : side ? [side.x - 0.002, side.y, side.z] : [-0.03, my - 0.02, -lf] };
}
const _m = new THREE.Matrix4();
/** Build the fitted parts for one gun into its group. */
export function fit(group, spot, id) {
  group.clear(); const K = kitOf(id); let len = 0;
  if (K.muzzle !== 'none') { const p = part('muzzle', K.muzzle, spot.muzzle); len = p.userData.len || 0; group.add(p); }
  if (K.grip !== 'none' && spot.grip) group.add(part('grip', K.grip, spot.grip));
  if (K.laser !== 'none') group.add(part('laser', K.laser, spot.rail));
  return len;
}
