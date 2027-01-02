// Night: what changes when the sun has gone. The moon takes its place, every lamp burns, gunmen have lights on their guns,
// flares go up over the trenches, and whoever stands in the dark is hard to see. All of its numbers are here.
import { THREE, game, settings, clamp, lerp, damp, rand, smoothstep, v3, lite } from './core.js';
import { GROUP } from './physics.js';
import { air, openAt, lampAt, lampOut } from './light.js';
import { Batch, at, seeded } from './shape.js';

/** Should the map be built as night? Chapters of the story keep their own time of day. */
export const wantNight = () => (game.story?.loading || game.story?.on ? false : !!settings.night);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
/** What the night is like on each map: where the moon stands (compass angle, height), how bright it is, and what differs from the plain night below. lamp: the colour of its lamps. */
const NIGHTS = {
  lab: { moon: [140, 46], power: 0.42, glow: 0.3, air: { hz: [0.0016, 30, 0.35, 7], stars: 0.7 } },
  suburb: { moon: [-58, 38], power: 0.42, air: { wet: 0.75, fog: [0.002, 0.14, 0, 0.9], stars: 0.55 } },
  town: { moon: [150, 40], power: 0.42, air: { wet: 1, stars: 0.7 } },
  mist: { moon: [-128, 33], power: 0.62, air: { top: [0.005, 0.009, 0.019], hor: [0.018, 0.027, 0.04], fogC: [0.017, 0.025, 0.034], fogS: [0.075, 0.1, 0.14], rays: 0.5 } },
  snow: { moon: [-51, 34], power: 0.5, exposure: 1.1, air: { top: [0.008, 0.012, 0.026], hor: [0.035, 0.042, 0.06], gnd: [0.018, 0.02, 0.026], fogC: [0.028, 0.034, 0.05], fogS: [0.07, 0.08, 0.11] } },
  ash: { moon: [128, 36], power: 0.72, air: { top: [0.008, 0.012, 0.022], hor: [0.03, 0.036, 0.05], lit: 0.34, fogC: [0.03, 0.035, 0.045], fogS: [0.1, 0.112, 0.135] } },
};
/** The same place in the middle of the night. t: its look by day. */
export function nightly(t, id) {
  const N = NIGHTS[id] || NIGHTS.lab, a = t.air;
  return { ...t, night: true, sun: ['#a9c2ff', N.power, dir(...N.moon)], hemi: ['#5f74a8', '#101218', 0.04], env: 1, gun: 2.6, mul: '#ffffff', mono: 0, glow: N.glow || 0, tint: N.glow ? '#39cfe8' : '#ffffff', line: Math.min(t.line, 0.5), exposure: N.exposure ?? 1.5,
    air: { pano: a.pano, top: [0.006, 0.0105, 0.023], hor: [0.02, 0.0285, 0.046], gnd: [0.007, 0.0085, 0.012], lit: 0.2, amb: 0.8, disc: 0.5, moon: 1, stars: 1, haze: 0.06, fog: a.fog, hz: a.hz, fogC: [0.017, 0.0235, 0.037], fogS: [0.06, 0.075, 0.11], wet: a.wet, shade: a.shade ? 0.2 : 0, rays: 0.18, ...N.air },
    grade: { hard: 0.3, col: 0.82, lift: 0.003, rim: t.grade?.rim, lo: [0.86, 0.96, 1.13], hi: [1.04, 1.0, 0.94], ...N.grade } };
}

/** Light masts for The Grid, which has no lamps of its own: on open ground next to the things you climb on, always in the same places. */
export function masts(W, map) {
  const P = W.phys, R = seeded(77), D = v3(0, -1, 0), H = 7.6, out = [], clear = (x, z, y) => { for (const h of [0.5, 2, 3.6, 5.2, 6.8, 8]) for (let a = 0; a < 6.28; a += 0.785) if (P.ray(_a.set(x, y + h, z), _b.set(Math.cos(a), 0, Math.sin(a)), 1.1, GROUP.sight)) return false; return !P.ray(_a.set(x, y + 0.5, z), _b.set(0, 1, 0), 12, GROUP.sight); };
  const wire = (x, z) => (map.zips || map.wires || []).some(q => { const ax = q.a[0], az = q.a[2], dx = q.b[0] - ax, dz = q.b[2] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 2; }), busy = (x, z) => { let n = 0; for (let a = 0; a < 6.28; a += 0.524) if (P.ray(_a.set(x, 1.6, z), _b.set(Math.cos(a), 0, Math.sin(a)), 17, GROUP.sight)) n++; return n; };
  for (let gz = -4; gz <= 4; gz++) for (let gx = -4; gx <= 4; gx++) { let best = null; for (let k = 0; k < 9; k++) { const x = gx * 30 + (R() - 0.5) * 20, z = gz * 30 + (R() - 0.5) * 20; if (Math.abs(x) > 136 || Math.abs(z) > 136 || Math.hypot(x - map.spawn.x, z - map.spawn.z) < 5) continue; const h = P.ray(_a.set(x, 14, z), D, 20, GROUP.ground); if (!h || h.point.y > 0.25 || out.some(q => Math.hypot(q[0] - x, q[2] - z) < 19) || (map.pads || []).some(q => Math.hypot(q.x - x, q.z - z) < 3) || wire(x, z) || !clear(x, z, h.point.y)) continue; const n = busy(x, z); if (!best || n > best[3]) best = [x, h.point.y, z, n]; } if (best && best[3] > 1) out.push(best); }
  const M = new Batch(48, true), G = new Batch(48), grey = '#3c444d'; for (const [x, y, z] of out) { const a = Math.round(R() * 8) * Math.PI / 4; M.dye(grey).box(0.5, 0.16, 0.5, at(x, y + 0.08, z, a)).dye('#f0a52b').rod(0.085, 0.08, 1.1, at(x, y + 0.7, z), { seg: 10 }).dye(grey).rod(0.075, 0.055, H - 1.2, at(x, y + 1.2 + (H - 1.2) / 2, z), { seg: 10 }).box(1.5, 0.07, 0.07, at(x, y + H, z, a)); P.staticRod(x, y + H / 2 - 0.5, z, H / 2 - 0.5, 0.1);
    for (const s of [-1, 1]) for (const q of [-0.5, 0.5]) { const m = at(x, y + H, z, a + (s > 0 ? 0 : Math.PI)).multiply(at(q, 0.05, 0.14, 0, 0.75)); M.dye('#22272d').box(0.44, 0.3, 0.1, m); G.box(0.38, 0.24, 0.012, m.clone().multiply(at(0, 0, 0.056))); } W.lamp(x, y + H - 0.35, z, { bake: true, power: 62, range: 23, halo: 2.6, rad: 1.1 }); }
  const metal = (W.plain ||= {}).mast ||= W.share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6, name: 'mast' })), glow = W.plain.mastglow ||= W.share(new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffe2b4', emissiveIntensity: 3.4, roughness: 0.8, name: 'mastglow' })); M.mesh(W, metal); G.mesh(W, glow, { cast: false }); return out.length;
}

/** Where lamps are broken: whatever glows there does not glow any more. */
const dark = { value: Array.from({ length: 40 }, () => new THREE.Vector4(0, -999, 0, 0)) };
/** Lets a material that glows go dark next to a broken lamp. */
export function breaks(m) {
  if (m.userData.breaks) return m; m.userData.breaks = true; const was = m._obc; m.onBeforeCompile = function (s, r) { was?.call(this, s, r); s.uniforms.uDark = dark; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDarkW;').replace('#include <project_vertex>', '#include <project_vertex>\n vDarkW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uDark[40]; varying vec3 vDarkW;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n for (int i = 0; i < 40; i++) if (distance(vDarkW, uDark[i].xyz) < uDark[i].w + 0.25) totalEmissiveRadiance = vec3(0.0);'); }; m.customProgramCacheKey = () => 'dark' + (m.name || ''); m.needsUpdate = true; return m;
}

const _a = v3(), _b = v3(), _c = v3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = v3(), _y = v3(), MAX = 14, TAN = 0.2, FAR = 15;
/** How far each light shines, and how much of a beam you see in the air. */
const BEAM = { far: 26, power: 34, angle: 0.34 };

export class Night {
  constructor(scene) {
    this.scene = scene; this.on = false; this.shown = 1; this.level = 1; this.list = []; this.spots = []; this.t = 0; this.flare = null; this.flareT = 9;
    // the beams: cones that are brightest in their middle and fade with the distance
    { const g = new THREE.ConeGeometry(1, 1, 22, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uC: { value: new THREE.Color(1, 0.93, 0.8) } },
      vertexShader: 'attribute float aK; varying float vK, vT; varying vec3 vN, vW; void main(){ vK = aK; vT = position.z; mat4 M = modelMatrix * instanceMatrix; vec4 w = M * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(M) * vec3(normal.xy, 0.0)); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uC; varying float vK, vT; varying vec3 vN, vW; void main(){ vec3 v = normalize(cameraPosition - vW); float f = abs(dot(normalize(vN), v)), a = pow(f, 2.2) * pow(1.0 - vT, 1.7) * smoothstep(0.0, 0.03, vT) * vK; gl_FragColor = vec4(uC * a, a); }' });
      this.ck = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', this.ck); const o = this.cones = new THREE.InstancedMesh(g, m, MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.renderOrder = 5; o.count = 0; o.visible = false; o.layers.set(0); scene.add(o); }
    // the lamp itself: a small bright dot, and a glare when it shines into your eyes
    { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ga = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); this.gb = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', this.ga); g.setAttribute('aC', this.gb); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'attribute vec4 aAt, aC; varying vec2 vQ; varying vec4 vC; void main(){ vec4 p = viewMatrix * vec4(aAt.xyz, 1.0); float d = -p.z; p.xy += position.xy * aAt.w; p.z += min(0.3, d * 0.3); vQ = position.xy; vC = aC; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 vQ; varying vec4 vC; void main(){ float r = length(vQ); if (r > 1.0) discard; float s = exp(-abs(vQ.y) * 26.0) * exp(-abs(vQ.x) * 3.2) * 0.35, a = (exp(-r * r * 90.0) * 3.0 + exp(-r * r * 9.0) * 0.38 + s) * (1.0 - r) * vC.a; gl_FragColor = vec4(vC.rgb * a, a); }' });
      const o = this.glares = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; scene.add(o); }
  }
  /** A new map stands: by night it gets real lights for the gunmen closest to you. */
  make(W) {
    for (const u of dark.value) u.w = 0; for (const m of W.mats.values()) if (m.isMeshStandardMaterial && /^(glow|mastglow|globe|lit|flame)$/.test(m.name)) breaks(m); if (game.weapon) game.weapon.lamp = false;
    this.on = !!W.night; this.shown = this.level = 1; this.list = []; this.spots = []; this.flare = null; this.flareT = rand(4, 9); this.tell = this.on ? 5 : 0; this.flares = this.on && W.flares; air.gFlare.value.setRGB(0, 0, 0); this.cones.visible = this.glares.visible = false; this.cones.count = 0; if (!this.on) return;
    for (let i = 0; i < (lite ? 0 : 2); i++) { const L = new THREE.SpotLight('#ffeccd', 0, BEAM.far, BEAM.angle, 0.85, 1.2); L.userData.of = null; W.put(L); W.put(L.target); this.spots.push(L); } game.weapon?.torchReady?.(); this.fit();
  }
  /** Another level of graphics, or a headset: how many of these lights may be real. */
  fit() { const n = game.xr?.on ? 0 : { low: 0, medium: 1, high: 2, ultra: 2 }[game.quality?.name] ?? 1; this.spots.forEach((L, i) => { L.visible = i < n; if (i >= n) { L.intensity = 0; L.userData.of = null; } }); const T = game.weapon?.torch; if (T) T.visible = !game.xr?.on; }
  /** Headsets and the clean picture have no camera that brightens what is dark. */
  get lift() { return this.on && (game.xr?.on || !game.lens?.on) ? 1.75 : 1; }
  /** How much light falls on a place: 0 in the dark, about 1 under a street lamp. */
  at(x, y, z) { const W = game.world, o = W.seen ? openAt(W.seen, x, y, z) : 1; return lampAt(x, y, z) * 0.75 + o * (0.1 + 0.9 * this.glow); }
  get glow() { return this.flare ? this.flare.k : 0; }
  // ---------------------------------------------------------------- lamps can be shot out
  /** A bullet on its way from o along d, t metres far: does it meet a lamp? */
  bullet(o, d, t) {
    const L = game.world.lamps; for (const l of L) { if (l.dead) continue; const x = l.x - o.x, y = l.y + 0.1 - o.y, z = l.z - o.z, a = x * d.x + y * d.y + z * d.z; if (a < 0.2 || a > t + 0.35) continue; const q = Math.hypot(x - d.x * a, y - d.y * a, z - d.z * a); if (q < Math.min(0.5, 0.17 + l.rad * 0.35)) { this.smash(l, d); return true; } } return false;
  }
  blast(c, R) { for (const l of game.world.lamps) if (!l.dead && Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z) < R * 0.9) this.smash(l); }
  /** A lamp breaks: glass, sparks, and it is dark there. */
  smash(l, d) {
    l.dead = true; l.off = true; if (l.bake) lampOut(l); const W = game.world, p = _a.set(l.x, l.y + 0.08, l.z), A = W.rings?.geometry.attributes.aAt; if (A && l.halo !== undefined) { A.setW(l.halo, 0); A.needsUpdate = true; }
    const U = dark.value, i = U.findIndex(v => v.w === 0), u = U[i < 0 ? (this.old = ((this.old || 0) + 1) % U.length) : i]; u.set(l.x, l.y, l.z, l.rad); l.cut = u;
    game.fx?.burst(p, _b.set(0, -1, 0), 18, [[1, 0.95, 0.85], [0.85, 0.93, 0.95]], { life: 0.9, size: 0.02, v0: 0.6, v1: 4.5, grav: 11, shape: 2, spin: 14, spread: 1, alpha: 0.9 }); game.fx?.burst(p, _b.set(0, -1, 0), 14, [[1, 0.8, 0.45], [1, 0.62, 0.25]], { life: 0.7, size: 0.014, v0: 1, v1: 6, grav: 9, add: true, stretch: 0.02, spread: 1 }); game.fx?.flash(p, '#ffcf8a', 9, 0.09); game.audio?.play('glass', { gain: 0.7, pos: p, ref: 7 }); game.noise?.(v3(l.x, l.y, l.z), 14, game.player);
  }
  /** All lamps whole again. */
  mend() { for (const l of game.world.lamps || []) if (l.dead) { l.dead = false; l.off = l.bake; if (l.bake) lampOut(l, true); const A = game.world.rings?.geometry.attributes.aAt; if (A && l.halo !== undefined) { A.setW(l.halo, game.world.halos[l.halo][3]); A.needsUpdate = true; } } for (const u of dark.value) u.w = 0; }
  /** Ten times a second: how well you can be seen. */
  _look(dt) {
    const P = game.player, W = game.weapon; let l = this.at(P.pos.x, P.pos.y + 1, P.pos.z); if (l < 0.5 && game.world.sunDir && !game.phys.ray(_a.set(P.pos.x, P.pos.y + 1.2, P.pos.z), game.world.sunDir, 60, GROUP.sight)) l += 0.07; this.level = damp(this.level, l, 6, dt);
    const fired = game.time - (W?.lastShot ?? -9), shot = W?.gun?.quiet ? 0 : clamp(1 - fired / 1.6, 0, 1) * 0.8, lamp = W?.lit ? 0.5 : 0, low = P.crouching ? 0.72 : 1, run = Math.hypot(P.vel.x, P.vel.z) > 5 ? 1.25 : 1; this.shown = clamp(0.1 + this.level * 0.95 * low * run + Math.max(shot, lamp), 0, 1);
  }
  /** How far somebody can make you out. By day there is no limit. */
  reach(n, d) { if (!this.on) return 99; const r = 7 + 55 * Math.pow(this.shown, 1.25); return d > r && this._inBeam(n, d) ? 30 : r; }
  /** How quickly they are sure of what they see. */
  get sure() { return this.on ? lerp(0.35, 1, this.shown) : 1; }
  _inBeam(n, d) { if (!n.lampOn || d > 24 || !n.beam) return false; const P = game.player, B = n.beam; _a.set(P.pos.x - B.p.x, P.pos.y + 1.1 - B.p.y, P.pos.z - B.p.z).normalize(); return _a.dot(B.d) > 0.94; }
  /** Somebody with a gun: most of them have a light on it. */
  _gives(n) { if (n.lampOn === undefined) { n.lampOn = !n.tk && Math.random() < (n.raid ? 0.6 : 0.8); n.lampK = 0; n.lampR = Math.random() * 99; } return n.lampOn; }
  /** How far a beam gets. */
  _ray(B, d, dt) { B.dist = d; if ((B.t -= dt) <= 0) { B.t = d < 25 ? 0.05 : 0.2; const h = game.phys.ray(B.p, B.d, FAR, GROUP.sight); B.want = h ? Math.max(0.25, h.t) : FAR; } B.len = damp(B.len, B.want ?? FAR, 14, dt); }
  /** His gun falls, and its light with it. */
  fell(n, gun) { if (this.on && gun && n.lampOn && n.beam) gun.beam = { ...n.beam, p: v3(), d: v3(), at: n.beam.at.clone(), to: n.beam.to.clone(), age: 0, r: Math.random() * 99 }; }
  step(dt) { if (!this.on) return; if (this.tell && !game.cine?.on && (this.tell -= dt) <= 0) { this.tell = 0; if (game.xr?.on) game.ui?.toast('The dark hides you. Lamps can be shot out'); else if (document.body.classList.contains('touch')) game.ui?.toast('The dark hides you. More, Gun light turns your light off. Lamps can be shot out'); else game.ui?.hint('The dark hides you <kbd>Y</kbd> gun light off or on. Lamps can be shot out', 12); } this.t -= dt; if (this.t <= 0) { this.t = 0.1; this._look(0.1); } if (this.flares) this._flare(dt); }
  /** Once per picture: every light on a gun near you. */
  frame(dt) {
    if (!this.on) return; const e = game.camera.position, L = this.list; L.length = 0; const film = game.cine?.on;
    if (!film) for (const n of game.npcs.list) {
      if (n.gone || n.disposed || n.hidden || n.dead || n.rag || !n.armed || n.hostage || n.kind === 'me' || !n.rig?.gunRoot?.visible || !this._gives(n)) continue; const G = n.rig.gunRoot, R = n.rig.root, rig = n.rig, d = Math.hypot(n.pos.x - e.x, n.pos.z - e.z); if (d > 75) continue;
      const B = n.beam ||= { p: v3(), d: v3(), at: v3(), to: v3(), len: FAR, t: 0, k: 0 }; _q.copy(G.quaternion).invert(); B.at.copy(rig.muzzle).addScaledVector(rig.muzzleDir, -0.05).sub(G.position).applyQuaternion(_q); B.to.copy(rig.muzzleDir).applyQuaternion(_q);
      B.p.copy(rig.muzzle).addScaledVector(rig.muzzleDir, -0.05).applyQuaternion(R.quaternion).add(R.position); B.d.copy(rig.muzzleDir).applyQuaternion(R.quaternion); this._ray(B, d, dt); B.k = damp(B.k, 1, 6, dt); L.push(B);
    }
    // a gun that has fallen keeps shining for a while, then its battery gives up
    for (const g of game.props.guns) { const B = g.beam; if (!B || film) continue; if ((B.age += dt) > 16) { g.beam = null; continue; } g.obj.matrix.decompose(_x, _q, _y); B.p.copy(B.at).applyQuaternion(_q).add(_x); B.d.copy(B.to).applyQuaternion(_q); this._ray(B, Math.hypot(B.p.x - e.x, B.p.z - e.z), dt); const bad = B.age > 7 && Math.sin(game.time * 31 + B.r) * Math.sin(game.time * 47.3) < -0.15; B.k = damp(B.k, (bad ? 0.12 : 1) * clamp((16 - B.age) / 5, 0, 1), 30, dt); L.push(B); }
    L.sort((a, b) => a.dist - b.dist); if (L.length > MAX - 1) L.length = MAX - 1; let g = 0, c = 0; const A = this.ga.array, C = this.gb.array, put = (p, s, r, gg, b, k) => { A.set([p.x, p.y, p.z, s], g * 4); C.set([r, gg, b, k], g * 4); g++; };
    for (const B of L) {
      const to = _a.copy(e).sub(B.p), d = to.length() || 1, f = Math.max(0, to.dot(B.d) / d), eye = Math.pow(f, 26), side = 0.25 + 0.75 * f; put(B.p, (0.1 + 0.035 * d) * (0.35 + 0.65 * side) + eye * (0.5 + 0.05 * d), 1, 0.94, 0.82, B.k * (0.5 * side + 1.1 * eye));
      if (B.len > 0.4) { _x.set(B.d.z, 0, -B.d.x); if (_x.lengthSq() < 1e-4) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(B.d, _x); const w = TAN * B.len; _m.makeBasis(_x.multiplyScalar(w), _y.multiplyScalar(w), _c.copy(B.d).multiplyScalar(B.len)).setPosition(B.p); this.cones.setMatrixAt(c, _m); this.ck.array[c++] = B.k * 0.24 * clamp(B.len / 5, 0.3, 1) * (1 - 0.8 * eye); }
    }
    if (this.flare) { const F = this.flare, d = e.distanceTo(F.p); put(F.p, 1.2 + d * 0.11, 1, 0.9, 0.78, 1.3 * F.k); }
    this.cones.count = c; this.cones.visible = c > 0; this.glares.geometry.instanceCount = g; this.glares.visible = g > 0; if (c) { this.cones.instanceMatrix.needsUpdate = true; this.ck.needsUpdate = true; } if (g) { this.ga.needsUpdate = this.gb.needsUpdate = true; }
    // the real lights go to the gunmen nearest to you, and change over softly
    const S = this.spots.filter(q => q.visible); for (const Q of S) { const B = Q.userData.of; if (B && (!L.includes(B) || L.indexOf(B) > S.length)) { Q.intensity = damp(Q.intensity, 0, 14, dt); if (Q.intensity < 0.4) { Q.intensity = 0; Q.userData.of = null; } } else if (!B) Q.userData.of = L.find(b => b.dist < 34 && !S.some(s => s.userData.of === b)) || null; else { Q.intensity = damp(Q.intensity, BEAM.power * B.k, 10, dt); Q.distance = Math.min(BEAM.far, B.len < FAR - 0.5 ? B.len + 1.6 : BEAM.far); }      /* not through the wall it falls on */
      const N = Q.userData.of; if (N) { Q.position.copy(N.p); Q.target.position.copy(N.p).addScaledVector(N.d, 5); Q.updateMatrixWorld(); Q.target.updateMatrixWorld(); } }
  }
  /** A flare over the trenches: it climbs, bursts into light, and sinks slowly on its little parachute. */
  _flare(dt) {
    let F = this.flare; if (!F) { if ((this.flareT -= dt) > 0 || game.cine?.on) return; const P = game.player.pos, a = rand(6.28), d = rand(18, 42); F = this.flare = { p: v3(clamp(P.x + Math.cos(a) * d, -50, 50), 2, clamp(P.z + Math.sin(a) * d, -50, 50)), v: v3(rand(-0.6, 0.6), 30, rand(-0.6, 0.6)), t: 0, k: 0, life: rand(13, 18), up: true, puff: 0 }; game.audio?.play('whoosh', { gain: 0.9, rate: 0.55, pos: F.p, ref: 14 }); return; }
    F.t += dt; if (F.up) { F.v.y -= 11 * dt; F.p.addScaledVector(F.v, dt); if (F.v.y < 3) { F.up = false; F.t = 0; F.v.y = -1.5; game.audio?.play('shotFar', { gain: 0.5, rate: 1.5, pos: F.p, ref: 20 }); } F.k = 0.03; }
    else { F.p.x += (F.v.x + Math.sin(F.t * 0.7) * 0.5) * dt; F.p.z += (F.v.z + Math.cos(F.t * 0.6) * 0.5) * dt; F.p.y = Math.max(3, F.p.y - 1.55 * dt); const e = clamp(F.t / 0.5, 0, 1) * clamp((F.life - F.t) / 3.5, 0, 1); F.k = e * (0.86 + 0.14 * Math.sin(F.t * 19) * Math.sin(F.t * 31.7)); if (F.t > F.life) { this.flare = null; this.flareT = rand(9, 24); air.gFlare.value.setRGB(0, 0, 0); return; } }
    if ((F.puff -= dt) <= 0) { F.puff = 0.12; game.fx?.parts.emit(F.p.x, F.p.y + 0.3, F.p.z, 0.25, F.up ? -2 : 0.9, 0.1, [0.7, 0.7, 0.74], { life: 3.4, size: 0.2, size1: 1.7, drag: 0.6, shape: 1, alpha: 0.26, spin: 0.4 }); } const c = F.k * 2.1; air.gFlare.value.setRGB(c, c * 0.9, c * 0.78); air.gFlareP.value.copy(F.p);
  }
}
