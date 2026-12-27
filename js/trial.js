// Timed runs: rings to get through in order, a clock, your best time on each map, and a see-through runner who shows you how that best run went.
import { THREE, game, v3, clamp, lerp, damp, smoothstep, wrapAngle, settings, rand, lite, DEG } from './core.js';
import { map } from './world.js';
import { Rig } from './rig.js';
import { input } from './input.js';
import { GROUP } from './physics.js';

/** at: where you start (x, y, z, which way you look). rings: x, y, z of the middle, and how wide. times: gold, silver, bronze. */
export const RUNS = {
  grid: { name: 'The circuit', at: [6, 0, 28.5, 0], times: [36, 47, 66], rings: [[6, 2.6, 15.2, 1.6], [6, 1.4, -6.4, 1.5], [-26.6, 2.5, -20.5, 1.5], [-42, 13.3, -32.2, 1.6], [-29.95, 7.1, -14.7, 1.7], [-20.4, 1.5, 9], [-17, 6.5, 33, 1.5], [-3.6, 7.1, 33, 1.7], [4, 6.5, 33, 1.5], [6, 1.4, 25.4]] },
  town: { name: 'Over the roofs', at: [-20.5, 0.1, -13.7, -1.57], times: [36, 47, 66], rings: [[-11.9, 14.8, -13.7, 1.5], [4.1, 12.6, -6.25, 1.7], [16.4, 11, 0.6, 1.5], [17, 9.1, 7.6, 1.5], [8, 9, 14.8, 1.5], [0.2, 9, 15, 1.3], [-8, 8.9, 14.6, 1.5], [-20, 9.2, 12, 1.5], [-24, 7.7, 5.5, 1.4], [-17, 11.1, -0.4, 1.5], [-1.4, 6.3, -2.65, 1.7], [9.4, 1.6, -4.4, 1.5]] },
  city: { name: 'From the site to the street', at: [44, 0.1, -23, 0.35], times: [48, 62, 88], rings: [[46.5, 3.1, -32.1, 1.3], [46, 4.9, -32.1, 1.3], [43, 4.2, -21.7, 1.7], [50, 2.5, -8.5, 1.6], [46, 1.5, 9.4, 1.5], [24, 1.4, 16, 1.6], [14.7, 9.2, 4, 1.6], [14.7, 8.6, -5.7, 1.7], [14.7, 9.2, -14, 1.6], [3, 1.4, -14, 1.7]] },
  forest: { name: 'Treetops', at: [0, 1.5, 36, 0], times: [42, 55, 78], rings: [[-7.1, 6.9, 21.4, 1.3], [0, 6.6, 21, 1.4], [13.1, 7.4, 17.5, 1.4], [16.3, 7.5, 5.9, 1.4], [20, 8.4, -4.6, 1.4], [8.2, 5.2, -4, 1.7], [2, 3.2, -15, 1.6], [2.5, 6.3, -35.5, 1.5], [-0.7, 16, -41.7, 1.4], [-15.3, 9.7, -31.9, 1.8], [-25.7, 5.4, -23, 1.7]] },
  soviet: { name: 'Three wires', at: [-35.4, 0.2, -30.8, 1.57], times: [56, 72, 102], rings: [[-43.4, 6.3, -33, 1.5], [-41.8, 25.6, -36.9, 1.4], [-22.6, 13.2, -23.7, 1.8], [-3.4, 1.8, -8.6, 1.5], [14, 1.4, -18, 1.6], [34, 1.6, -26.4, 1.6], [38.6, 28.5, -30.4, 1.4], [22.8, 22.2, -39.7, 1.8], [0.6, 16.6, -46.8, 1.6], [-4.7, 9, -32.4, 1.8], [0, 1.6, -9, 1.6]] },
  trench: { name: 'Over the top', at: [4.4, -1.7, 25.5, 1.57], times: [59, 76, 108], rings: [[-0.6, -0.4, 14, 1.4], [-0.8, -0.4, -2, 1.4], [3.1, 2, -13.6, 1.5], [15.4, 3.2, -26.6, 1.6], [22.5, -0.8, -36.5, 1.4], [9.5, -1, -43, 1.4], [-8.6, -0.8, -36.6, 1.4], [-12.4, 1.2, -25, 1.5], [-9, -0.4, -11, 1.4], [-29.8, -0.5, -2, 1.4], [-30.8, -0.5, 13, 1.4], [-1.5, -0.6, 25.4, 1.4]] },
};

const _a = v3(), _b = v3(), _c = v3(), _d = v3(), _q = new THREE.Quaternion(), Z = v3(0, 0, 1), EVERY = 0.1, KEY = 'gridlock.runs';
const MEDAL = ['Gold', 'Silver', 'Bronze'], PRIZE = [3000, 1500, 800], $ = id => document.getElementById(id);
export const clock = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 9.995 ? '0' : ''}${s.toFixed(2)}`; };

/** The light a ring is made of: a bright tube with a glint running round it, and a thin film across the middle. */
function ringMat(u) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.name = 'ring';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRing;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRing = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uShow; uniform float uTurn; uniform float uLast; varying vec3 vRing;').replace('#include <color_fragment>', `#include <color_fragment>
      float rr = length(vRing.xy), an = atan(vRing.y, vRing.x), rim = step(0.966, rr), glint = pow(0.5 + 0.5 * sin(an * 2.0 - uTurn * 3.2), 9.0), flag = step(0.5, fract(an * 12.0 / 6.28318));
      vec3 cr = mix(uTint * (0.85 + 1.5 * glint), mix(vec3(0.02), vec3(2.0), flag), uLast), cf = mix(uTint, vec3(1.1), uLast);
      float film = 0.035 + 0.3 * pow(smoothstep(0.45, 0.97, rr), 2.0) + 0.03 * sin(an * 5.0 + uTurn * 1.7 + rr * 8.0) * smoothstep(0.2, 0.7, rr);
      diffuseColor = vec4(mix(cf, cr, rim), uShow * mix(max(film, 0.0), 0.96, rim));`);
  };
  m.customProgramCacheKey = () => 'trialring'; return m;
}
/** The runner made of light. */
function ghostMat(o) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false }); m.name = 'runner';
  m.onBeforeCompile = s => {
    s.uniforms.uShow = o; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGn; varying vec3 vGv;').replace('#include <project_vertex>', '#include <project_vertex>\nvGv = -mvPosition.xyz;\n#ifdef USE_SKINNING\nvGn = transformedNormal;\n#else\nvGn = vec3(0.0, 0.0, 1.0);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShow; varying vec3 vGn; varying vec3 vGv;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat ed = pow(1.0 - abs(dot(normalize(vGn), normalize(vGv))), 1.5); diffuseColor = vec4(mix(vec3(0.8, 0.34, 0.06), vec3(1.35, 0.95, 0.48), ed), uShow * (0.13 + 0.72 * ed));');
  };
  m.customProgramCacheKey = () => 'trialrunner'; return m;
}

export class Trial {
  constructor(scene) {
    this.scene = scene; this.on = null; this.rings = null; this.saved = {}; try { this.saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode: times last until you leave */ }
    this.el = { run: $('run'), time: $('runt'), note: $('runn'), gap: $('rung'), mark: $('ringat'), far: $('ringd') }; this.last = {}; this.flash = 0; this.ghost = null; this.dim = { value: 0 };
  }
  /** The run of this map, if it has one. */
  get here() { return RUNS[map.id] || null; }
  /** While the lights count down you stand still. */
  get held() { return this.on?.state === 'count'; }
  medal(t, R = this.here) { return R ? R.times.findIndex(q => t <= q) : -1; }
  /** What the phone says about it. */
  note() {
    const R = this.here, B = this.saved[map.id]; if (!R) return 'There is no run on this map.'; const k = B ? this.medal(B.t) : -1;
    return (B ? `Your best: ${clock(B.t)}${k >= 0 ? ', ' + MEDAL[k].toLowerCase() : ''}. ` : `${R.name}: ${R.rings.length} rings. `) + (k === 0 ? 'Beat yourself.' : `${MEDAL[k < 0 ? 2 : k - 1]} is ${clock(R.times[k < 0 ? 2 : k - 1])}.`);
  }

  _make() {
    if (this.rings) return; const tube = new THREE.TorusGeometry(1, 0.03, 10, 72), film = new THREE.CircleGeometry(0.965, 48);
    this.rings = [0, 1, 2].map(i => { const u = { uTint: { value: new THREE.Color() }, uShow: { value: 0 }, uTurn: { value: 0 }, uLast: { value: 0 } }, m = ringMat(u), g = new THREE.Group(); for (const q of [film, tube]) { const o = new THREE.Mesh(q, m); o.renderOrder = 6 + i; o.frustumCulled = true; g.add(o); } g.visible = false; this.scene.add(g); return { g, u, at: v3(), r: 1, t: 9 }; });
  }
  _runner() {
    if (this.ghost || !game.npcs?.me) return; const r = this.ghost = new Rig(game.npcs.me), l = lite ? 2 : 1, m = ghostMat(this.dim); r.low = m; r.setLod(l); for (const q of r.lods.flat()) { q.castShadow = q.receiveShadow = false; q.visible = r.lods[l].includes(q); if (q.visible) { q.material = m; q.renderOrder = 5; } } r.gunRoot.visible = false; r.root.visible = false; this.scene.add(r.root); this.hop = 0;
  }
  /** From the start line, with three seconds to look at the way ahead. */
  start() {
    const R = this.here; if (!R) { game.ui.toast('There is no run on this map'); return false; } const p = game.player, [x, y, z, yaw] = R.at, B = this.saved[map.id];
    this._make(); if (B?.g?.length > 8) this._runner(); p.spawn({ x, y, z, yaw }); { const h = game.phys.ray(_a.set(x, y + 1.6, z), _b.set(0, -1, 0), 4, GROUP.ground); p.teleport(_c.set(x, (h ? h.point.y : y) + 0.03, z), yaw); } game.lens.fresh = true;
    this.on = { id: map.id, R, B: B || null, i: 0, t: -3, state: 'count', splits: [], path: [], next: 0, bad: '', was: p.pos.clone(), fresh: true }; for (const q of this.rings) q.t = 9; this._place(); this.flash = 0; this._gap(''); game.ui.hint(input.touch ? '' : '<kbd>K</kbd> start again <kbd>O</kbd> stop the run', 5); return true;
  }
  stop(quiet) { if (!this.on) return; const was = this.on; this.on = null; if (this.rings) for (const q of this.rings) q.g.visible = false; if (this.ghost) this.ghost.root.visible = false; this.last = {}; this.el.run.hidden = this.el.mark.hidden = true; if (!quiet && was.state !== 'done') game.ui.toast('Run stopped'); }

  /** Which way ring i faces: along the way through it. */
  _dir(i, out) { const L = this.on.R.rings, s = this.on.R.at, a = i ? L[i - 1] : s, b = L[i + 1] || L[i], c = L[i]; out.set(b[0] - a[0], (b[1] - a[1]) * 0.6, b[2] - a[2]); if (Math.hypot(out.x, out.z) < 1.2) out.set(c[0] - a[0], 0, c[2] - a[2]); if (out.lengthSq() < 0.01) out.set(0, 0, 1); return out.normalize(); }
  _set(q, i) { const c = this.on.R.rings[i]; q.i = i; q.g.visible = !!c; if (!c) return; q.at.set(c[0], c[1], c[2]); q.r = c[3] || 1.45; q.g.position.copy(q.at); q.g.quaternion.setFromUnitVectors(Z, this._dir(i, _d)); q.u.uLast.value = i === this.on.R.rings.length - 1 ? 1 : 0; }
  _place() { const [A, B] = this.rings; this._set(A, this.on.i); this._set(B, this.on.i + 1); this.grow = 0; }
  _gap(text, good) { this.el.gap.textContent = text; this.el.gap.className = good ? 'up' : 'late'; }

  _pass(at) {
    const S = this.on, p = game.player, n = S.R.rings.length, old = S.B?.s?.[S.i]; S.splits.push(+at.toFixed(3)); const [A, , C] = this.rings; C.at.copy(A.at); C.r = A.r; C.g.position.copy(A.at); C.g.quaternion.copy(A.g.quaternion); C.u.uLast.value = A.u.uLast.value; C.t = 0; C.g.visible = true;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + rand(0.2); _a.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(A.g.quaternion); game.fx.parts.emit(A.at.x + _a.x * A.r, A.at.y + _a.y * A.r, A.at.z + _a.z * A.r, _a.x * rand(1, 2.6) + p.vel.x * 0.3, _a.y * rand(1, 2.6) + 0.6, _a.z * rand(1, 2.6) + p.vel.z * 0.3, [2.4, 1.15, 0.3], { life: rand(0.35, 0.7), size: 0.03, size1: 0.006, alpha: 1, add: true, grav: 3, drag: 1.4 }); }
    S.i++; game.audio?.play('chime', { pure: true, gain: 0.5, rate: 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][Math.min(11, Math.round((S.i - 1) / Math.max(1, n - 1) * 9))] / 12), wet: 0.12 });
    if (old !== undefined) { const d = at - old; this._gap((d < 0 ? '−' : '+') + Math.abs(d).toFixed(2), d < 0); this.flash = 2.2; } if (S.i >= n) this._finish(at); else this._place();
  }
  _finish(t) {
    const S = this.on, B = S.B, best = !B || t < B.t, k = this.medal(t, S.R), had = B ? this.medal(B.t, S.R) : 9, first = k >= 0 && (had < 0 || k < had); S.state = 'done'; S.t = t; S.left = 9; this.rings[0].g.visible = this.rings[1].g.visible = false; this.el.mark.hidden = true; const bad = S.bad;
    game.audio?.play('chime', { pure: true, gain: 0.5, rate: 1.5, delay: 0.09, wet: 0.2 }); game.audio?.play('chime', { pure: true, gain: 0.5, rate: 2, delay: 0.18, wet: 0.2 }); if (k >= 0) game.audio?.play('chime', { pure: true, gain: 0.45, rate: 3, delay: 0.3, wet: 0.25 });
    if (bad) { game.ui.banner(clock(t), bad); return; }
    if (best) { this.saved[S.id] = { t: +t.toFixed(3), s: S.splits, g: S.path }; try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* it still counts until you leave */ } }
    game.ui.banner(k >= 0 ? MEDAL[k] : best && B ? 'Your best yet' : 'Finished', k >= 0 ? clock(t) + (best && B ? ', your best run yet' : '') : `${MEDAL[2]} is ${clock(S.R.times[2])}`); this._gap(B ? (t < B.t ? '−' : '+') + Math.abs(t - B.t).toFixed(2) : k >= 0 ? MEDAL[k] : '', best); this.flash = 9;
    game.shop?.earn(first ? PRIZE[k] : 300); if (!input.touch) game.ui.hint('<kbd>K</kbd> run it again', 8); game.ui.sync?.();
  }

  /** Once per picture, in real seconds. */
  frame(rdt) {
    const S = this.on; if (!S) return; const p = game.player, O = game.opts; if (S.id !== map.id) return this.stop(true);
    if (S.state === 'count') {
      const was = Math.ceil(-S.t); if (S.fresh) { S.fresh = false; game.ui.banner('3', S.R.name); game.audio?.play('beep', { pure: true, gain: 0.4, wet: 0.05 }); } S.t += rdt; const now = Math.ceil(-S.t);
      if (S.t >= 0) { S.state = 'go'; S.was.copy(p.pos); game.ui.banner('Go'); game.audio?.play('beep', { pure: true, gain: 0.5, rate: 2, wet: 0.08 }); } else if (now !== was) { game.ui.banner(String(now)); game.audio?.play('beep', { pure: true, gain: 0.4, wet: 0.05 }); }
    } else if (S.state === 'go') {
      const from = S.t; S.t += rdt; if (!S.bad && (p.noclip || O.gravity !== 1)) { S.bad = p.noclip ? 'You flew, so this one does not count' : 'Gravity was off, so this one does not count'; game.ui.toast(p.noclip ? 'Flying: this run will not count' : 'Gravity is changed: this run will not count'); }
      if (S.t >= S.next && S.path.length < 14000) { S.next += EVERY; S.path.push(Math.round(p.pos.x * 50), Math.round(p.pos.y * 50), Math.round(p.pos.z * 50), this._how()); }
      // did you go through it since the last picture? Your middle has to pass within the ring
      const A = this.rings[0], a = _a.copy(S.was).setY(S.was.y + p.height * 0.55), b = _b.copy(p.pos).setY(p.pos.y + p.height * 0.55), d = _c.subVectors(b, a), l2 = d.lengthSq(), u = l2 > 1e-8 ? clamp(_d.subVectors(A.at, a).dot(d) / l2, 0, 1) : 1; if (l2 < 36 && _d.copy(a).addScaledVector(d, u).distanceTo(A.at) < A.r + 0.18) this._pass(lerp(from, S.t, u)); S.was.copy(p.pos);
    } else if ((S.left -= rdt) <= 0) return this.stop(true);
    if (this.on) { this._draw(rdt); this._hud(rdt); }
  }
  /** What you are doing: 0 on your feet, 1 in the air, 2 hanging by your hands, 3 on a ladder, 4 low. */
  _how() { const p = game.player, m = game.moves, k = m.climb.on?.kind; return k === 'ladder' ? 3 : k || m.swing ? 2 : p.grounded ? (p.sliding || p.crouching ? 4 : 0) : 1; }
  _draw(rdt) {
    const S = this.on, eye = game.camera.position, [A, B, C] = this.rings; this.grow = Math.min(1, (this.grow || 0) + rdt / 0.35); const g = 1 - (1 - this.grow) ** 3;
    for (const q of this.rings) q.u.uTurn.value += rdt; if (S.state !== 'done') { const near = smoothstep(eye.distanceTo(A.at), 0.4, 1.7); A.g.scale.setScalar(A.r * lerp(0.75, 1, g)); A.u.uTint.value.setRGB(1.5, 0.56, 0.07); A.u.uShow.value = lerp(0.35, 1, g) * near; B.g.scale.setScalar(B.r * 0.92); B.u.uTint.value.setRGB(0.75, 0.85, 1); B.u.uShow.value = 0.3 * g * smoothstep(eye.distanceTo(B.at), 1, 3); }
    if (C.t < 0.45) { C.t += rdt; const k = clamp(C.t / 0.45, 0, 1); C.g.scale.setScalar(C.r * (1 + 0.55 * (1 - (1 - k) ** 2))); C.u.uTint.value.setRGB(2.0, 1.05, 0.38); C.u.uShow.value = (1 - k) ** 1.5; C.g.visible = k < 1; }
    this._show(rdt);
  }
  /** Your best run, running beside you. */
  _show(rdt) {
    const S = this.on, r = this.ghost, P = S.B?.g; if (!r) return; const t = Math.max(0, S.t) / EVERY, i = Math.floor(t), n = P ? P.length >> 2 : 0; if (S.state === 'done' || i + 1 >= n) { r.root.visible = false; return; }
    const f = t - i, at = (j, o) => { j = clamp(j, 0, n - 1) * 4; return o.set(P[j] / 50, P[j + 1] / 50, P[j + 2] / 50); }, a = at(i, _a), b = at(i + 1, _b), c = at(i + 3, _c); r.root.visible = true; r.root.position.lerpVectors(a, b, f); const vx = (b.x - a.x) / EVERY, vz = (b.z - a.z) / EVERY, vy = (b.y - a.y) / EVERY, sp = S.t > 0 ? Math.hypot(vx, vz) : 0; this.sp = damp(this.sp || 0, Math.min(sp, 8), 10, rdt);
    const fx = c.x - a.x, fz = c.z - a.z; if (Math.hypot(fx, fz) > 0.25) this.way = Math.atan2(fx, fz); else if (S.t <= 0) this.way = S.R.at[3] + Math.PI; r.root.rotation.y += wrapAngle((this.way || 0) - r.root.rotation.y) * Math.min(1, 9 * rdt); const how = S.t > 0 ? P[i * 4 + 3] : 0, to = (k, v, s = 10) => { r[k] = damp(r[k], v, s, rdt); }; this.hop = damp(this.hop || 0, how === 1 ? 1 : 0, 9, rdt); this.low = damp(this.low || 0, how === 4 ? 1 : how === 2 ? 0.25 : 0, 9, rdt); to('beg', how === 2 ? 1 : how === 3 ? 0.75 : 0);
    r.pose({ dt: rdt, speed: how === 2 ? 0 : how === 3 ? 2.2 : Math.max(this.sp, 2.6 * this.hop), dirX: 0, dirZ: 1, turn: 0, aim: 0, aimPitch: 0, aimYaw: 0, armed: false, lookY: 0, lookP: 0, crouch: Math.max(0.35 * this.hop, this.low), cower: 0, ground: null }); this.dim.value = 0.75 * smoothstep(game.camera.position.distanceTo(_d.copy(r.root.position).setY(r.root.position.y + 1.2)), 1.1, 3.2);
  }
  _hud(rdt) {
    const S = this.on, E = this.el, L = this.last, set = (k, v, f) => { if (L[k] !== v) { L[k] = v; f(v); } }; set('run', true, () => { E.run.hidden = false; }); set('t', clock(Math.max(0, S.t)), v => { E.time.textContent = v; }); set('n', S.state === 'done' ? S.R.name : `Ring ${S.i + 1} of ${S.R.rings.length}`, v => { E.note.textContent = v; });
    if (this.flash > 0) this.flash -= rdt; set('g', this.flash > 0, v => { E.gap.style.opacity = v ? 1 : 0; }); if (S.state === 'done') return;
    // the mark that shows where the next ring is, also when it is behind you or behind a wall
    const A = this.rings[0], cam = game.camera, far = cam.position.distanceTo(A.at), v = _a.copy(A.at).setY(A.at.y + A.r + 0.3).sub(cam.position), l = _b.copy(v).applyQuaternion(_q.copy(cam.quaternion).invert()), T = Math.tan(cam.fov * DEG / 2), ahead = l.z < -0.15; let x, y; if (ahead && settings.bodycam && !game.xr?.on) { const q = game.lens.place(v.normalize(), cam, _c); x = q.x; y = q.y; } else { const w = Math.max(0.15, Math.abs(l.z)); x = l.x / w / T / cam.aspect; y = l.y / w / T; }
    const roof = Math.min(0.68, 1 - 210 / innerHeight); let out = !ahead || Math.abs(x) > 0.88 || y > roof || y < -0.62, turn = 0; if (out) { if (!ahead) { const k = Math.hypot(x, y) || 1; x /= k; y = Math.min(y / k, 0.2); if (Math.abs(x) < 0.25) x = x < 0 ? -0.25 : 0.25; x *= 9; y *= 3; } const k = Math.max(Math.abs(x) / 0.88, y > 0 ? y / roof : -y / 0.62, 1e-3); turn = Math.atan2(y * innerHeight, x * innerWidth); x /= k; y /= k; }
    set('m', !out && far < 7, w => { E.mark.style.opacity = w ? 0 : 1; }); set('mh', true, () => { E.mark.hidden = false; }); set('mo', out, w => E.mark.classList.toggle('out', w)); set('mp', `translate(${Math.round((x * 0.5 + 0.5) * innerWidth)}px, ${Math.round((0.5 - y * 0.5) * innerHeight)}px)`, w => { E.mark.style.transform = w; }); set('mr', out ? Math.round(-turn / DEG) : 90, w => E.mark.style.setProperty('--r', w + 'deg')); set('md', Math.round(far) + ' m', w => { E.far.textContent = w; });
  }
}
