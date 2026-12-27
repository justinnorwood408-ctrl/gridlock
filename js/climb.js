// Getting up, down and across: ladders and drainpipes, wires to slide down, edges to hang from, and rolling out of a fall.
import { THREE, game, settings, v3, clamp, lerp, damp, rand, smoothstep, wrapAngle } from './core.js';
import { GROUP, M } from './physics.js';
import { input } from './input.js';
import { map } from './world.js';
import { still } from './see.js';
import { mergeGeometries } from '../vendor/three.bundle.js';

const _a = v3(), _b = v3(), _c = v3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), UP = v3(0, 1, 0), DOWN = v3(0, -1, 0), X = v3(1, 0, 0), TAU = Math.PI * 2;
const RUNG = 0.28, OUT = 0.42, HANG = 1.63, BACK = 0.4, FLOOR = ((0xffff << 16) | M.STATIC | M.SLOPE | M.PROP) >>> 0;
const ease = t => t * t * (3 - 2 * t); let made = null;

export class Climb {
  constructor(moves) { this.m = moves; this.on = null; this.rest = 0; this.tuck = 0; this.roll = null; this.soft = false; this.limb = {}; this.hum = 0; this.tipT = 0; this.o = { y: 0, f: 0, p: 0, r: 0, k: 14, hard: false }; }
  stop() { this.on = this.roll = null; this.rest = this.tuck = 0; this.soft = false; this.limb = {}; if (this.trolley) this.trolley.visible = false; }
  get busy() { return !!(this.on || this.roll); }

  // ---------------------------------------------------------------- finding something to hold
  /** The middle of a ladder at a height. */
  _at(l, y, out = v3()) { const f = l.lean ? clamp((y - l.y0) / (l.y1 - l.y0), 0, 1) * l.lean : 0; return out.set(l.x - l.nx * f, y, l.z - l.nz * f); }
  /** Where you stand after climbing off the top, or null when there is nothing to stand on. Worked out once. */
  _land(l) {
    if (l.land !== undefined) return l.land; const P = game.phys, p = game.player, t = this._at(l, l.y1, v3()); l.land = null; const up = l.pipe ? 2.3 : 0.8, deep = l.pipe ? 3.2 : 3.7;
    for (const w of [0, 0.34, -0.34, 0.62, -0.62]) for (const d of l.pipe ? [0.35, 0.6, 0.15, 0.9] : [0.62, 0.85, 0.45, 1.1, 1.5]) { if (l.land) break; const o = v3(t.x - l.nx * d + l.nz * w, l.y1 + up, t.z - l.nz * d - l.nx * w), h = P.ray(o, DOWN, deep, GROUP.walk); if (!h || h.t < 0.02 || h.normal.y < 0.55 || (!l.pipe && h.point.y < l.y1 - 1.9)) continue; const q = v3(o.x, h.point.y + 0.04 + 0.33 * (1 / h.normal.y - 1), o.z); if (!p._fits(q, 1.15)) continue; l.land = q; l.aside = Math.abs(w); l.deep = d; break; }
    return l.land;
  }
  /** Walking into a ladder, jumping at a drainpipe, or stepping backwards off the top of either. */
  tryLadder(ax) {
    const p = game.player, L = map.ladders; if (!L?.length || this.rest > 0 || ax.z <= 0.3 && !(ax.z < -0.3 && p.grounded)) return false; const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), y = p.pos.y;
    for (const l of L) {
      const dx = p.pos.x - l.x, dz = p.pos.z - l.z; if (dx * dx + dz * dz > 3.2 || y > l.y1 + (l.pipe ? 1.5 : 0.5) || y < l.y0 - 1.6) continue; const q = this._at(l, clamp(y + 1, l.y0, l.y1), _a), ox = p.pos.x - q.x, oz = p.pos.z - q.z, out = ox * l.nx + oz * l.nz, side = ox * l.nz - oz * l.nx, face = -(fx * l.nx + fz * l.nz);
      if (ax.z > 0.3 && out > -0.12 && out < (p.grounded ? 0.74 : 0.95) && Math.abs(side) < (l.pipe ? 0.42 : 0.45) && face > (l.pipe ? 0.5 : 0.62) && y < l.y1 - (l.pipe ? 1.3 : 1) && !(l.pipe && p.grounded)) return this._mount(l, false);
      // along a scaffold you meet the ladder from the side: walking straight at it is enough
      if (ax.z > 0.3 && !l.pipe && p.grounded && out > -0.62 && out < 0.22 && Math.abs(side) > 0.15 && Math.abs(side) < 0.8 && y < l.y1 - 1 && -(ox * fx + oz * fz) > 0.87 * Math.hypot(ox, oz) && p._fits(_b.set(q.x + l.nx * OUT, y + 0.1, q.z + l.nz * OUT), 1.7)) return this._mount(l, false, true);
      const land = this._land(l); if (!land || !p.grounded || Math.abs(y - land.y) > 0.6) continue; const T = this._at(l, l.y1, _b), tx = p.pos.x - T.x, tz = p.pos.z - T.z, back = -(tx * l.nx + tz * l.nz), off = Math.abs(tx * l.nz - tz * l.nx), wish = (fx * ax.z - fz * ax.x) * l.nx + (fz * ax.z + fx * ax.x) * l.nz;   // where you are asking to go
      if (back > -0.1 && back < Math.max(1.05, l.pipe ? 0 : l.deep + 0.25) && off < (l.aside ? 0.8 : l.pipe ? 0.5 : 0.42) && wish > 0.6 && Math.hypot(p.vel.x, p.vel.z) < 5.2 && (!l.pipe || p.crouching) && (back < 0.62 || Math.abs(p.vel.x * l.nx + p.vel.z * l.nz) < 0.7)) return this._mount(l, true);
    }
    return false;
  }
  _begin(kind, o) {
    const p = game.player, m = this.m; m.kick = m.vault = m.tic = m.run = m.swing = m.fly = m.near = null; game.tools?.drop(); input.aim = false; p.sliding = false; p.crouching = false; p.jumpBuf = 0; if (p.height < 1.6) p.setHeight(1.8); p.grounded = false; p.airT = 1; this.limb = {}; this.soft = false;
    this.on = Object.assign({ kind, t: 0, ph: 0, v: 0, out: 0, turn: null }, o); m.vis = 1; return true;
  }
  _mount(l, top, side) {
    const p = game.player, v = p.vel.y, land = top ? this._land(l) : null, y = top ? land.y - 1.15 : clamp(p.pos.y, l.y0 - 0.1, l.y1 - 0.9); this._begin('ladder', { l, y, from: p.pos.clone(), in: 0, dur: top ? 0.62 : side ? 0.34 : 0.2, top, wood: !l.pipe && l.wood }); const S = this.on; if (side && !game.xr?.on) S.turn = Math.atan2(l.nx, l.nz);
    if (top) { const w = Math.atan2(l.nx, l.nz); S.turn = game.xr?.on ? null : w; S.flip = input.axis().z > 0.3; } else if (v < -6) { S.slip = clamp(-v * 0.5, 0, 7); p.shake(0.25); game.mine?.work(1.4, 1); } this.m.flow = Math.min(2.6, this.m.flow + 0.3); p.vel.set(0, 0, 0); this._tap(1); p.rig.jolt(0.15); return true;
  }
  /** Hands and boots on metal, wood or a pipe. */
  _tap(k = 1) { const S = this.on, a = game.audio, l = S?.l; a?.play(l?.wood ? 'stepWood' : 'stepMetal', { gain: 0.24 * k, rate: l?.pipe ? rand(0.62, 0.72) : rand(1.05, 1.25), wet: 0.1 }); a?.play('rustle', { gain: 0.24 * k, wet: 0.02 }); game.noise?.(game.player.pos, 6, game.player); }

  // ---------------------------------------------------------------- ladders and pipes
  _ladder(dt) {
    const p = game.player, S = this.on, l = S.l, ax = input.axis(); if (S.flip) { if (ax.z > 0.3) ax.z = -ax.z; else S.flip = false; }   // you walked over the edge forwards: the same key goes on down until you let go of it
    const q = this._at(l, S.y + 1, _a), land = this._land(l), n = _c.set(l.nx, 0, l.nz), X0 = q.x + l.nx * OUT, Z0 = q.z + l.nz * OUT; p.jumpBuf -= dt;
    if (S.over) return this._over(dt);
    if (S.in < 1) {                                       // swing yourself onto it
      S.in = Math.min(1, S.in + dt / S.dur); const u = ease(S.in), w = S.top ? Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) : u; p.pos.set(lerp(S.from.x, X0, w), lerp(S.from.y, S.y, S.top ? ease(clamp(u * 1.7 - 0.7, 0, 1)) : u), lerp(S.from.z, Z0, w)); if (S.in >= 1) this._tap(0.8); return this._place(dt);
    }
    if (p.jumpBuf > 0) { p.jumpBuf = 0; return this._jump(n, 4.4); }
    if (p.crouching) { p.crouching = false; S.slide = !S.slide; if (S.slide) game.audio?.play('slide', { gain: 0.3, rate: 1.3 }); }
    if (ax.z > 0.3) S.slide = false; const down = _b.set(p.pos.x, p.pos.y + 0.6, p.pos.z), g = game.phys.ray(down, DOWN, 1.2, FLOOR), floor = g ? g.point.y : -99;
    let want = S.slide ? -6.4 : ax.z > 0.3 ? (input.held('ShiftLeft') || input.sprint ? 3.3 : 2.5) + this.m.flow * 0.25 : ax.z < -0.3 ? -2.9 : 0; if (S.slip > 0) { want = -S.slip; S.slip -= 11 * dt; } if (l.pipe && want > 0) want *= 0.82;
    S.v = damp(S.v, want, S.slide ? 5 : 16, dt); const pull = S.slide || S.slip > 0 ? 1 : 0.72 + 0.45 * Math.abs(Math.sin(S.ph * Math.PI / RUNG / 2)), dy = S.v * pull * dt, was = Math.floor(S.ph / RUNG); S.y += dy; S.ph += Math.abs(dy); if (Math.floor(S.ph / RUNG) !== was && !S.slide) { this._tap(0.75); p.dip.kick(-0.1); }
    if (S.slide && (S.whirr = (S.whirr || 0) - dt) <= 0) { S.whirr = 0.2; game.audio?.play('rustle', { gain: 0.35, rate: 1.4, wet: 0.02 }); }
    const top = land ? (l.pipe ? Math.min(l.y1 - 1.72, land.y - 1.2) : land.y - 0.75) : l.y1 - 1.35;
    if (S.y >= top) { S.y = top; if (land && ax.z > 0.3) { S.over = { t: 0, dur: l.pipe ? 0.95 : 0.55, a: v3(X0, top, Z0), b: land.clone(), h: this._at(l, l.y1, v3()) }; this._tap(1); return this._place(dt); } if (S.v > 0) S.v = 0; }
    if (dy < 0 && S.y <= floor + 0.02) { S.y = floor; p.pos.set(X0, floor + 0.02, Z0); this._place(dt); return this._off(0, 0, 0, 0.35, true); }
    if (S.y < l.y0 - 1.5) return this._off(0, 0, 0, 0.5);
    p.pos.x = damp(p.pos.x, X0, 18, dt); p.pos.z = damp(p.pos.z, Z0, 18, dt); p.pos.y = S.y; this._place(dt);
  }
  /** Over the top: straight up and in from a ladder, or out round the gutter and in over it from a pipe. */
  _over(dt) {
    const p = game.player, S = this.on, O = S.over, l = S.l; O.t = Math.min(1, O.t + dt / O.dur); const t = O.t, a = O.a, b = O.b;
    if (l.pipe) { const e = l.over || 0.35, u = ease(clamp(t / 0.3, 0, 1)), r = ease(clamp((t - 0.16) / 0.52, 0, 1)), f = ease(clamp((t - 0.52) / 0.48, 0, 1)), x = a.x + l.nx * e * u, z = a.z + l.nz * e * u; p.pos.set(lerp(x, b.x, f), lerp(a.y, b.y, r), lerp(z, b.z, f)); }
    else { const r = ease(clamp(t / 0.75, 0, 1)), f = ease(clamp((t - 0.3) / 0.7, 0, 1)); p.pos.set(lerp(a.x, b.x, f), lerp(a.y, b.y, r), lerp(a.z, b.z, f)); }
    if (!O.mid && t > 0.5) { O.mid = true; this._tap(1); if (l.pipe) p.dip.kick(-0.4); }
    this._place(dt); if (t >= 1) { p.pos.copy(b); this._place(dt); this._off(-l.nx * 2.2, 0, -l.nz * 2.2, 0.35, true); if (!p._fits(p.pos, 1.8)) { p.crouching = true; p.setHeight(1.15); } }
  }
  /** Tell the physics where you are now. */
  _place(dt) { const p = game.player; p.vel.subVectors(p.pos, p.prev).divideScalar(Math.max(dt, 1e-3)); if (p.vel.length() > 14) p.vel.setLength(14); p.grounded = false; p.airT = 1; p.body.setNextKinematicTranslation({ x: p.pos.x, y: p.pos.y + p.height / 2, z: p.pos.z }); }
  /** Let go with this speed. */
  _off(x, y, z, rest = 0.3, floor = false) { const p = game.player; this.on = null; this.rest = rest; this.limb = {}; p.vel.set(x, y, z); p.grounded = floor; p.airT = floor ? 0 : 1; p.jumpBuf = 0; }
  /** Push off with both feet: where you look, unless that is the wall. */
  _jump(n, k = 5) {
    const p = game.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), away = fx * n.x + fz * n.z, x = away > 0.15 ? fx * k * 1.15 + n.x * 0.8 : n.x * k * 0.72 + fx * 0.6, z = away > 0.15 ? fz * k * 1.15 + n.z * 0.8 : n.z * k * 0.72 + fz * 0.6; this._off(x, away > 0.15 ? 5.6 : 3.4, z, 0.45);
    this.m.flow = Math.min(2.6, this.m.flow + 0.4); p.dip.kick(-0.5); p.rig.jolt(0.2); game.audio?.step(0.9, 'climb'); game.mine?.work(0.7, 0.5); game.audio?.play('whoosh', { gain: 0.3, rate: 1.05 });
  }

  // ---------------------------------------------------------------- wires
  get wires() { const Z = map.zips; if (Z && Z !== this._from) { this._from = Z; this._list = Z.map(q => { let A = v3(...q.a), B = v3(...q.b); if (A.y < B.y) [A, B] = [B, A]; const d = B.clone().sub(A), len = d.length(); d.divideScalar(len); return { A, B, d, len, sag: q.sag ?? 0.12, flat: Math.abs(d.y) < 0.04 }; }); } return Z ? this._list : null; }
  _wire(w, s, out = v3()) { const t = s / w.len; out.copy(w.A).addScaledVector(w.d, s); out.y -= w.sag * 4 * t * (1 - t); return out; }
  /** The wire over your head that your hands would reach: near enough to jump at, or, standing, to take with F. */
  _reach(air) {
    const p = game.player, L = this.wires; if (!L || this.rest > 0) return null; const e = _a.set(p.pos.x, p.pos.y + 2.05, p.pos.z); let best = null, bd = air ? 0.95 : 1.25;
    for (const w of L) { const s = clamp(_b.subVectors(e, w.A).dot(w.d), 0.35, w.len - 1.6), c = this._wire(w, s, _b), dy = c.y - p.pos.y, l = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); if (dy < 1.25 || dy > 2.72 || l > bd) continue; bd = l; best = { w, s }; } return best;
  }
  tryZip(pressed) {
    const p = game.player; if (this.busy || p.mantle || p.dead || p.noclip || (this.m.busy && !this.m.run && !this.m.vault)) return false; const h = this._reach(!pressed); if (!h) return false; if (this.m.vault) { this.m.vault = null; this.m.cool = 0.1; p.col.setCollisionGroups(GROUP.player); } const w = h.w, v = p.vel.dot(w.d);
    this._begin('zip', { w, s: h.s, from: p.pos.clone(), in: 0, dir: w.flat && -Math.sin(p.yaw) * w.d.x - Math.cos(p.yaw) * w.d.z < 0 ? -1 : 1 }); const S = this.on; S.v = Math.max(2.4, v * S.dir); p.rig.jolt(0.25); p.dip.kick(-0.6); game.audio?.play('magIn', { gain: 0.5, rate: 0.7 }); game.audio?.play('stepMetal', { gain: 0.35, rate: 1.4 }); game.audio?.play('rustle', { gain: 0.5, wet: 0.02 }); this.m.flow = Math.min(2.6, this.m.flow + 0.3); return true;
  }
  _zip(dt) {
    const p = game.player, S = this.on, w = S.w, g = 17 * game.opts.gravity; p.jumpBuf -= dt; const left = S.dir > 0 ? w.len - S.s : S.s, push = w.flat ? 2.2 : -w.d.y * g * 0.62;
    S.v += (push - 0.0135 * S.v * S.v - 0.12 * S.v) * dt; if (left < 3.4) S.v = Math.min(S.v, Math.max(2.6, left * 3.4)); S.v = Math.min(S.v, 17); S.s += S.v * S.dir * dt; S.in = Math.min(1, S.in + dt / 0.16);
    const c = this._wire(w, clamp(S.s, 0, w.len), _a), eye = p.eye + 0.27, u = ease(S.in), h = Math.hypot(w.d.x, w.d.z) || 1; S.c = (S.c || v3()).copy(c); _b.set(c.x - w.d.x / h * S.dir * BACK, c.y - eye, c.z - w.d.z / h * S.dir * BACK);   // you hang a little behind the handle, so you can see your hands
    const was = _c.copy(p.pos).setY(p.pos.y + 0.9), to = v3(_b.x, _b.y + 0.9, _b.z); if (S.in >= 1 && !game.phys.clear(was, to, GROUP.staticOnly)) { p.vel.multiplyScalar(-0.15); p.shake(0.5); game.audio?.play('body', { gain: 0.7 }); game.mine?.work(1.4, 1); return this._off(p.vel.x, 0, p.vel.z, 0.8); }
    p.pos.lerpVectors(S.from, _b, u); if (S.in < 1) S.from.addScaledVector(w.d, S.v * S.dir * dt); this._place(dt); S.ph += S.v * dt;
    if (p.jumpBuf > 0 || p.crouching) { const hop = p.jumpBuf > 0; p.crouching = false; const k = S.v * S.dir * 0.96; this._off(w.d.x * k, Math.max(w.d.y * k, -4) + (hop ? 5.2 : 0), w.d.z * k, 0.5); if (hop) game.audio?.play('whoosh', { gain: 0.35 }); return; }
    if (left < 1.05) { const k = Math.min(S.v, 4.4) * S.dir; this._off(w.d.x * k, 0.6, w.d.z * k, 0.8); game.audio?.play('stepMetal', { gain: 0.5, rate: 0.9 }); }
  }

  // ---------------------------------------------------------------- hanging from an edge
  /** The edge your hands would reach in front of you: its wall, its top and where you would hang. */
  _edge(d, low = 1.7, high = 2.52) {
    const p = game.player, P = game.phys; let h = null; for (const y of [1.45, 1.15, 1.75, 2.1]) { const r = P.ray(_a.set(p.pos.x, p.pos.y + y, p.pos.z), d, 0.95, GROUP.sight); if (r && Math.abs(r.normal.y) < 0.35 && r.normal.x * d.x + r.normal.z * d.z < -0.5 && !r.collider.parent()?.isDynamic()) { h = r; break; } } if (!h) return null;
    const at = h.point.clone(), n = h.normal.clone().setY(0).normalize(), t = P.ray(_a.set(at.x - n.x * 0.1, p.pos.y + high + 0.15, at.z - n.z * 0.1), DOWN, high + 0.15 - low, GROUP.sight); if (!t || t.t < 0.03 || t.normal.y < 0.72) return null; const top = t.point.y, q = v3(at.x + n.x * 0.37, top - HANG, at.z + n.z * 0.37); if (!p._fits(q, 1.75) || !P.clear(_b.set(q.x, q.y + 1.2, q.z), _c.set(q.x, top + 0.35, q.z), GROUP.walk) || !P.clear(_b.set(p.pos.x, p.pos.y + 1, p.pos.z), _c.set(q.x, q.y + 1, q.z), GROUP.walk)) return null; return { n, at: at.setY(top), top, q };      // no ceiling or eaves in between
  }
  /** Falling past an edge with your hands out, or reaching one with no room above it. */
  tryHang() {
    const p = game.player; if (this.busy || this.rest > 0 || p.mantle || p.dead || p.noclip) return false; const d = v3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), E = this._edge(d); if (!E || (this.old && E.top < this.old.top + 0.25 && this.old.t > 0 && Math.abs(E.top - this.old.top) < 0.25)) return false; const v = -p.vel.y;
    this._begin('hang', { n: E.n, top: E.top, at: E.at, from: p.pos.clone(), in: 0, dur: 0.14, q: E.q, sway: clamp(v * 0.05, 0, 0.9) }); p.vel.set(0, 0, 0); if (v > 6) { p.dip.kick(-Math.min(v, 16) * 0.12); p.shake(0.3); p.rig.jolt(0.5); game.mine?.work(1.4, 1); this.m.flow = Math.min(2.6, this.m.flow + 0.5); } game.audio?.play('smack', { gain: 0.42, rate: 1.2 }); game.audio?.play('body', { gain: clamp(v * 0.05, 0.12, 0.6) }); game.audio?.step(0.8, 'climb'); return true;
  }
  /** Crouched and going over an edge: turn round, let yourself down and hang there. */
  tryDrop(ax) {
    const p = game.player, P = game.phys, sp = Math.hypot(p.vel.x, p.vel.z); if (this.rest > 0 || !p.crouching || p.sliding || sp < 0.7 || sp > 3.6 || !(ax.x || ax.z)) return false; const d = v3(p.vel.x / sp, 0, p.vel.z / sp), y = p.pos.y;
    if (P.ray(_a.set(p.pos.x + d.x * 0.42, y + 0.4, p.pos.z + d.z * 0.42), DOWN, 2.5, FLOOR) || !P.clear(_a.set(p.pos.x, y + 0.5, p.pos.z), _b.set(p.pos.x + d.x * 0.75, y + 0.5, p.pos.z + d.z * 0.75))) return false;
    for (const l of map.ladders || []) { const T = this._at(l, y, _a); if (Math.hypot(T.x - p.pos.x, T.z - p.pos.z) < 0.9 && this._land(l) && Math.abs(l.land.y - y) < 0.5) return this._mount(l, true); }
    const r = P.ray(_a.set(p.pos.x + d.x * 0.95, y - 0.22, p.pos.z + d.z * 0.95), _b.copy(d).negate(), 1.4, GROUP.sight); if (!r || r.t < 0.02 || Math.abs(r.normal.y) > 0.35 || r.normal.dot(d) < 0.35) return false; const n = r.normal.clone().setY(0).normalize(), at = r.point.clone().setY(y), q = v3(at.x + n.x * 0.37, y - HANG, at.z + n.z * 0.37); if (!p._fits(q, 1.75)) return false;
    this._begin('hang', { n, top: y, at, from: p.pos.clone(), in: 0, dur: 0.6, q, sway: 0.1, over: true, turn: game.xr?.on ? null : Math.atan2(n.x, n.z) }); p.vel.set(0, 0, 0); game.audio?.step(0.7, 'climb'); return true;
  }
  _hang(dt) {
    const p = game.player, S = this.on, ax = input.axis(), P = game.phys, n = S.n; p.jumpBuf -= dt; if (this.old) this.old.t = 0.5;
    if (S.in < 1) { S.in = Math.min(1, S.in + dt / S.dur); const u = ease(S.in), w = S.over ? Math.sin(Math.min(1, u * 1.5) * Math.PI / 2) : u; p.pos.set(lerp(S.from.x, S.q.x, w), lerp(S.from.y, S.q.y, S.over ? ease(clamp(u * 1.6 - 0.6, 0, 1)) : u), lerp(S.from.z, S.q.z, w)); if (S.in >= 1) { S.over = false; p.dip.kick(-0.35); game.audio?.play('body', { gain: 0.16, rate: 1.2 }); } return this._place(dt); }
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), face = -(fx * n.x + fz * n.z); S.sway = damp(S.sway, 0, 1.6, dt); this.old = { top: S.top, t: 0.5 };
    if (p.crouching || ax.z < -0.5) { p.crouching = false; this.rest = 0.55; game.audio?.play('rustle', { gain: 0.3 }); return this._off(n.x * 0.5, -0.5, n.z * 0.5, 0.55); }
    if (p.jumpBuf > 0) { p.jumpBuf = 0; if (face < 0.35) return this._jump(n, 5.4); if (this._pull(S, 0.8)) return; this._off(-n.x * 0.4, 6.9, -n.z * 0.4, 0.22); p.dip.kick(-0.5); game.audio?.step(0.9, 'climb'); game.audio?.play('whoosh', { gain: 0.25 }); return; }
    if (ax.z > 0.3 && face > 0.4 && S.t > 0.3 && this._pull(S, 1.15)) return;
    // hand over hand along the edge
    const side = Math.sign(fx * n.z - fz * n.x || 1), s = face > 0.1 ? 1 : side; void side; S.v = damp(S.v, Math.abs(ax.x) > 0.3 ? ax.x * s * 1.25 : 0, 10, dt); if (Math.abs(S.v) > 0.05) { const dir = Math.sign(S.v), rx = n.z * -1, rz = n.x, step = S.v * dt, X1 = p.pos.x - rx * step, Z1 = p.pos.z - rz * step, ex = X1 - rx * dir * 0.3 - n.x * 0.47, ez = Z1 - rz * dir * 0.3 - n.z * 0.47, t = P.ray(_a.set(ex, S.top + 0.5, ez), DOWN, 0.8, GROUP.sight); if (t && Math.abs(t.point.y - S.top) < 0.16 && t.t > 0.02 && P.clear(_a.set(p.pos.x, p.pos.y + 1, p.pos.z), _b.set(X1 - rx * dir * 0.34, p.pos.y + 1, Z1 - rz * dir * 0.34))) { p.pos.x = X1; p.pos.z = Z1; S.at.x -= rx * step; S.at.z -= rz * step; S.top = damp(S.top, t.point.y, 10, dt); const was = Math.floor(S.ph / 0.34); S.ph += Math.abs(step); if (Math.floor(S.ph / 0.34) !== was) { game.audio?.play('rustle', { gain: 0.3, wet: 0.02 }); game.audio?.play('smack', { gain: 0.1, rate: 1.5 }); } } else S.v = 0; }
    p.pos.y = S.top - HANG; this._place(dt); p.vel.set(0, 0, 0);
  }
  /** Up over the edge, when there is room to stand or crouch on it. */
  _pull(S, k) {
    const p = game.player, n = S.n, to = v3(p.pos.x - n.x * 0.74, S.top + 0.03, p.pos.z - n.z * 0.74); if (!p._fits(to, 1.15) || !game.phys.clear(_a.set(p.pos.x, S.top + 0.35, p.pos.z), _b.set(to.x, S.top + 0.35, to.z))) return false; const t = game.phys.ray(_a.set(to.x, S.top + 0.4, to.z), DOWN, 0.75, FLOOR); if (!t) return false; to.y = t.point.y + 0.03;
    this.on = null; this.limb = {}; this.rest = 0.2; p.mantle = { from: p.pos.clone(), to, t: 0, dur: 0.62 * k, h: S.top - p.pos.y, edge: v3(S.at.x, S.top, S.at.z) }; p.keep = 2.4; if (!p._fits(to, 1.8)) { p.crouching = true; p.setHeight(1.15); } game.audio?.step(0.9, 'climb'); game.mine?.work(0.9, 0.7); p.rig.jolt(0.25); this.m.flow = Math.min(2.6, this.m.flow + 0.3); return true;
  }

  // ---------------------------------------------------------------- coming down
  /** C in the air: ready to roll. */
  ready() { this.tuck = 0.45; }
  /** The ground, with this much speed. Rolling takes the sting out; without it a long fall hurts. */
  landed(v) {
    const p = game.player, sp = Math.hypot(p.vel.x, p.vel.z), ax = input.axis(), soft = this.soft; this.soft = false; if (p.dead || p.noclip) return; const go = sp > 1.6 || ax.z > 0.3, held = input.held('KeyC') || p.crouching, roll = v > 7.4 && (this.tuck > 0 || held) && go;
    let dmg = soft ? 0 : Math.max(0, v - 13.6) ** 2 * 0.6; if (dmg) { const s = game.audio?.floor(p.pos); if (s === 'stepSnow') dmg *= 0.6; else if (s === 'stepWater') dmg *= 0.35; else if (s === 'stepMud' || s === 'stepGrass') dmg *= 0.85; } if (roll) dmg *= 0.3; if (game.opts.falls === false) dmg = 0;
    if (dmg > 1) { p.damage(dmg, null, 'fall'); game.audio?.play('fall', { gain: clamp(dmg / 40, 0.3, 1) }); if (p.dead) return; if (!roll) { p.shake(clamp(dmg / 40, 0.2, 1)); p.vel.x *= 0.35; p.vel.z *= 0.35; } }
    if (roll) { const d = sp > 1.2 ? v3(p.vel.x / sp, 0, p.vel.z / sp) : v3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); this.roll = { t: 0, dur: 0.66, d, v: clamp(sp, 4.6, 9.5), hit: v }; this.tuck = 0; p.sliding = false; p.crouching = true; p.setHeight(1.15); game.tools?.drop(); input.aim = false; this.m.flow = Math.min(2.6, this.m.flow + 0.6); game.audio?.play('land', { gain: 0.5 }); game.audio?.play('slide', { gain: 0.35, rate: 1.25, delay: 0.08 }); game.audio?.play('body', { gain: 0.4, rate: 1.1, delay: 0.12 }); game.fx.puff?.(_a.copy(p.pos).setY(p.pos.y + 0.1), [0.75, 0.75, 0.75], 8, 0.5); }
    else if (this.tuck > 0 && sp > 5.6 && !p.sliding) { this.tuck = 0; p._slide(); }
  }
  _rollStep(dt) {
    const p = game.player, R = this.roll; R.t = Math.min(1, R.t + dt / R.dur); p.vel.x = R.d.x * R.v; p.vel.z = R.d.z * R.v; p.vel.y = p.grounded ? -1.5 : Math.max(p.vel.y - 17 * game.opts.gravity * dt, -30); p._move(dt); if (!this.roll) return;
    if (!R.up && R.t > 0.62) { R.up = true; game.audio?.step(0.9, 'jump'); } if (R.t >= 1) { this.roll = null; p.crouching = false; if (p._fits(p.pos, 1.8)) p.setHeight(1.8); p.dip.kick(-0.3); p.airT = p.grounded ? 0 : 1; this.m.cool = 0.05; }
  }

  // ---------------------------------------------------------------- every step
  /** Looked at before you walk or jump. True: these moves have you now. */
  near(ax) {
    const p = game.player; if (this.busy || p.mantle || p.dead || p.noclip) return false; if (!p.sliding && this.tryLadder(ax)) return true; if (p.grounded) return this.tryDrop(ax);
    if (p.airT > 0.08 && p.vel.y < 4.5 && (ax.z > 0.3 || input.held('Space')) && this.tryZip(false)) return true; return false;
  }
  /** F: take the wire over your head. */
  use() { return this.tryZip(true); }
  step(dt) {
    this.rest -= dt; this.tuck -= dt; if (this.old && (this.old.t -= dt) <= 0) this.old = null; if (this.roll) { this._rollStep(dt); return true; } const S = this.on; if (!S) return false; S.t += dt; const p = game.player;
    if (S.turn !== null) { const w = wrapAngle(S.turn - p.yaw), k = Math.min(Math.abs(w), 9.5 * dt); p.yaw = wrapAngle(p.yaw + Math.sign(w) * k); p.pitch = damp(p.pitch, 0, 5, dt); if (Math.abs(w) < 0.03 || S.t > 0.7) S.turn = null; }
    if (S.kind === 'ladder') this._ladder(dt); else if (S.kind === 'zip') this._zip(dt); else this._hang(dt); return true;
  }

  // ---------------------------------------------------------------- what you see
  /** How these moves push your eyes about: up, forward, tip, roll, and how quickly. hard: exactly this, now. */
  eyes() {
    const S = this.on, R = this.roll, o = this.o; o.y = o.f = o.p = o.r = 0; o.k = 14; o.hard = false; if (R) { const t = R.t, calm = settings.move < 0.5, w = Math.sin(Math.min(1, t * 1.12) * Math.PI); o.hard = true; o.y = -0.42 * w; o.f = -0.05 * w; o.p = calm ? -0.5 * w : -TAU * ease(clamp(t * 1.1, 0, 1)); o.r = 0.12 * w; if (o.p <= -TAU + 1e-3) o.p = 0; return o; }
    if (!S) return null; if (S.kind === 'ladder') { const s = Math.sin(S.ph * Math.PI / RUNG); o.r = 0.022 * s; o.y = -0.02 * Math.abs(s); o.f = S.over ? 0 : 0.02; o.p = S.over ? -0.28 * Math.sin(S.over.t * Math.PI) : S.slide ? -0.05 : 0; if (S.over && S.l.pipe) o.r = 0.1 * Math.sin(S.over.t * Math.PI); }
    else if (S.kind === 'zip') { const k = clamp(S.v / 14, 0, 1); o.r = 0.035 * Math.sin(S.t * 2.1) + 0.01 * k * Math.sin(S.t * 31); o.y = -0.012 * k * Math.abs(Math.sin(S.t * 37)); o.p = 0.03; o.f = -0.06 * k; o.k = 9; } else { o.r = 0.05 * S.sway * Math.sin(S.t * 5) + 0.05 * clamp(S.v, -1, 1) * Math.sin(S.ph * Math.PI / 0.34); o.y = -0.05 * S.sway * Math.abs(Math.cos(S.t * 4)); o.f = -0.02; o.p = 0.16; o.k = 11; if (S.in < 1 && S.over) o.p = -0.35 * Math.sin(S.in * Math.PI); } return o;
  }
  /** A handle waits at the top of every wire. While you ride it, it goes with you, and a while later it is back. */
  dress(dt) {
    const Z = this.wires; if (this.parked?.of !== map.zips) { for (const g of this.parked?.list || []) g.removeFromParent(); this.parked = { of: map.zips, list: (Z || []).map(w => { const s = [0.75, 0.6, 0.45].find(s => game.phys.ray(this._wire(w, s, _a), DOWN, 2.9, GROUP.staticOnly)) || 0.35, g = this._handle(), c = this._wire(w, s); w.park = s; g.position.copy(c); g.rotation.set(0, Math.atan2(w.d.x, w.d.z), 0); g.rotateX(Math.asin(clamp(-w.d.y, -1, 1))); g.updateMatrixWorld(true); w.away = 0; const B = new Float32Array([c.x, c.y - 0.06, c.z, 0.27, 0.2, 0.27]); g.userData.still = true; g.userData.box = B; for (const q of g.children) still(q, 1, B); game.world.put(g); game.world.close.dirty(...B); return g; }) }; }
    if (!Z) return; const w0 = this.on?.kind === 'zip' ? this.on.w : null; Z.forEach((w, i) => { if (w === w0) w.away = 4; else if (w.away > 0) w.away -= dt; const g = this.parked.list[i], on = !(w.away > 0); if (g.visible !== on) { g.visible = on; game.world.close.dirty(...g.userData.box); } });
    if (!game.player.dead && !this.busy && (this.tipT -= dt) <= 0) { this.tipT = 0.4; const h = this._reach(false); if (h && (this.told || 0) < 4) { this.told = (this.told || 0) + 1; this.tipT = 12; game.ui?.hint(input.touch ? 'Jump to grab the wire and slide down' : '<kbd>F</kbd> or jump: grab the wire and slide down', 5); } }
  }
  /** The pulley you hold on to under a wire. */
  _trolley() { return (this.trolley ||= this._handle(true)); }
  _handle(mine) {
    const S = made ||= (() => { const at = (g, x, y, z, rx = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z)), Q = Math.PI / 2, wheel = z => at(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 16), 0, z === undefined ? 0 : 0.032, z || 0, 0, Q), rest = [...[-0.018, 0.018].flatMap(x => [at(new THREE.BoxGeometry(0.006, 0.09, 0.19), x, 0.012, 0), at(new THREE.BoxGeometry(0.008, 0.13, 0.03), x, -0.08, 0)]), ...[-0.225, 0.225].map(x => at(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 12), x, -0.145, 0, 0, Q))]; return { steel: new THREE.MeshStandardMaterial({ color: '#7b8286', metalness: 0.85, roughness: 0.35 }), black: new THREE.MeshStandardMaterial({ color: '#17191b', roughness: 0.85 }), wheel: wheel(), rest: mergeGeometries(rest), all: mergeGeometries([wheel(-0.055), wheel(0.055), ...rest]), grip: at(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 12), 0, -0.145, 0, 0, Q) }; })();
    const g = new THREE.Group(), put = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; q.userData.keep = true; g.add(q); return q; }; put(S.grip, S.black); if (!mine) { put(S.all, S.steel); return g; } put(S.rest, S.steel); this.wheels = [-0.055, 0.055].map(z => { const w = put(S.wheel, S.steel); w.position.set(0, 0.032, z); return w; }); game.scene.add(g); return g;
  }
  /** Keep a hand or a foot on its hold until it is out of reach, then send it to the next one. */
  _hold(k, want, far, dt, mate) {
    const h = this.limb[k] ||= { at: want.clone(), from: want.clone(), t: 1 }; if (h.t >= 1 && far(h.at) && (!mate || !this.limb[mate] || this.limb[mate].t >= 0.65)) { h.from.copy(h.at); h.at.copy(want); h.t = 0; } h.t = Math.min(1, h.t + dt / 0.15); const u = ease(h.t); return { w: v3().lerpVectors(h.from, h.at, u), lift: Math.sin(u * Math.PI) };
  }
  /** Your own arms and legs. */
  body(dt) {
    const p = game.player, S = this.on, R = this.roll, m = this.m, r = m.rig, cam = game.camera.position, vr = !!game.xr?.on, d = Math.max(dt, 1e-4), hand = {}, L = m.L, show = m.show.value; if (!S && !R) return false;
    if (this.trolley) this.trolley.visible = S?.kind === 'zip'; r.root.position.copy(cam); r.root.visible = !vr;
    if (R) {                                              // curled up: knees to the chest, hands down first
      const t = R.t, w = Math.sin(Math.min(1, t * 1.12) * Math.PI), spin = settings.move < 0.5 ? 0 : -TAU * ease(clamp(t * 1.1, 0, 1)); _q.setFromAxisAngle(UP, Math.atan2(R.d.x, R.d.z)); _q2.setFromAxisAngle(X, -spin); r.root.quaternion.copy(_q).multiply(_q2); r.root.updateMatrixWorld(true); const to = t < 0.85 ? [-0.52, -0.02, -0.52, 0.5, 0.12, -0.7, -1.0] : [-0.8, 0.02, -1.2, 0.2, 0.12, -0.2, -0.4]; for (let i = 0; i < 7; i++) L[i] = damp(L[i], to[i], 18, d);
      const f = v3(0, -0.35, 0.94).normalize(), n = v3(0, -0.94, -0.35).normalize(); if (t < 0.8) for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1; hand[k] = Object.assign(v3(g * 0.17, lerp(-0.34, -0.42, w), lerp(0.42, 0.36, w)), { f, n, pole: v3(g * 0.8, -0.3, -0.4), curl: 0.3 }); }
      r.posture({ root: _a.set(0, L[0], L[1]), pitch: L[6], roll: 0, ank: { L: v3(L[4], L[2], L[3]), R: v3(-L[4], L[2] - 0.03, L[3] - 0.04) }, foot: L[5], hand, chest: v3(0, -0.34, -0.1) }); show.set(1, hand.L && !vr ? 1 : 0, hand.R && !vr ? 1 : 0); return true;
    }
    const zip = S.kind === 'zip', fwd = zip ? v3(S.w.d.x * S.dir, 0, S.w.d.z * S.dir).normalize() : S.kind === 'ladder' ? v3(-S.l.nx, 0, -S.l.nz) : S.n.clone().negate(), left = v3(fwd.z, 0, -fwd.x); r.root.rotation.set(0, Math.atan2(fwd.x, fwd.z), 0); r.root.updateMatrixWorld(true); const q = _q.copy(r.root.quaternion).invert(), loc = w => w.clone().sub(cam).applyQuaternion(q); let hips = [-0.82, -0.1, -0.2], foot = -0.15, chest = v3(0, -0.33, -0.06); const ank = m.ank, want = {};
    if (zip) {
      const T = this._trolley(), c = S.c || p.pos; T.position.copy(c); T.rotation.set(0, Math.atan2(fwd.x, fwd.z), 0); T.rotateX(Math.asin(clamp(-S.w.d.y * S.dir, -1, 1))); for (const w of this.wheels) w.rotation.x = S.ph / 0.032; const b = loc(_a.copy(c).setY(c.y - 0.145).clone()), k0 = clamp(S.v / 12, 0, 1), sw = 0.06 * Math.sin(S.t * 2.6); chest = v3(0, -0.25, -0.1);
      for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1, f = v3(-g * 0.06, 0.83, 0.55).normalize(), n = v3(0, -0.5, 0.86).normalize(); hand[k] = Object.assign(b.clone().add(v3(g * 0.14, 0, 0)).addScaledVector(n, -0.045).addScaledVector(f, -0.07), { f, n, pole: v3(g * 0.7, -0.7, -0.2), curl: 0.95 }); want[k] = v3(g * 0.1 + sw, -1.28 + 0.05 * k0, 0.12 + 0.34 * k0 + (k === 'L' ? 0.05 : -0.04) + 0.03 * Math.sin(S.t * 3 + g)); } hips = [-0.8, 0.02, -0.35]; foot = -0.55;
    } else if (S.kind === 'ladder') {
      const l = S.l, O = S.over, dir = Math.sign(S.v) || 1, still = Math.abs(S.v) < 0.15, snap = y => l.y0 + 0.25 + Math.round((y - l.y0 - 0.25) / RUNG) * RUNG;
      for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1, hi = cam.y + (dir > 0 ? 0.42 : 0.08), lo = cam.y - 0.14; let y = this.limb[k] ? hi : cam.y + (k === 'L' ? 0.28 : 0); if (!l.pipe) y = snap(y); y = Math.min(y, l.y1 - 0.04); const at = this._at(l, y, v3()).addScaledVector(left, l.pipe ? g * 0.012 : g * 0.13); if (O) { const e = _b.set(O.b.x, 0, O.b.z).sub(_a.set(O.h.x, 0, O.h.z)); void e; const rim = l.pipe ? v3(O.h.x + l.nx * ((l.over || 0.35) - 0.05), O.b.y - 0.1, O.h.z + l.nz * ((l.over || 0.35) - 0.05)) : v3(O.h.x, Math.min(l.y1 - 0.03, O.b.y + 0.95), O.h.z); at.copy(rim).addScaledVector(left, g * (l.pipe ? 0.24 : 0.19)); }
        const H = this._hold(k, at, h => O ? h.distanceTo(at) > 0.12 : S.slide ? true : dir > 0 ? h.y < lo : h.y > cam.y + 0.5, dt, k === 'L' ? 'R' : 'L'); if (S.slide) { H.w.copy(this._at(l, cam.y + (k === 'L' ? 0.12 : -0.06), v3())).addScaledVector(left, l.pipe ? 0 : g * 0.19); } H.w.addScaledVector(fwd, -0.05 * H.lift); if (O && O.t > 0.8) continue;
        const pal = O && l.pipe, f = l.pipe && !O ? v3(-g * 0.35, 0.2, 0.92).normalize() : pal ? v3(-g * 0.1, 0.1, 1).normalize() : S.slide && !l.pipe ? v3(-g * 0.3, 0.2, 0.93).normalize() : v3(-g * 0.05, 0.9, 0.43).normalize(), n = l.pipe && !O ? v3(-g * 0.93, 0.05, -0.36).normalize() : pal ? v3(0, -1, 0.1).normalize() : S.slide ? v3(-g * 0.95, 0, -0.3).normalize() : v3(0, -0.43, 0.9).normalize(); hand[k] = Object.assign(loc(H.w).addScaledVector(n, -0.04).addScaledVector(f, -0.075), { f, n, pole: v3(g * 0.75, -0.6, -0.25), curl: pal ? 0.25 : 0.95 - 0.35 * H.lift }); }
      for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1, key = 'f' + k, hi = p.pos.y + (dir > 0 ? 0.62 : 0.34), lo = p.pos.y + 0.02; let y = this.limb[key] ? hi : p.pos.y + (k === 'L' ? 0.12 : 0.4); if (!l.pipe) y = snap(y); const at = this._at(l, y, v3()).addScaledVector(left, g * (l.pipe ? 0.12 : 0.1)).addScaledVector(fwd, l.pipe ? 0.0 : -0.06); const H = this._hold(key, at, h => S.slide ? true : dir > 0 ? h.y < lo : h.y > hi + 0.1, dt, k === 'L' ? 'fR' : 'fL'); if (S.slide) H.w.copy(this._at(l, p.pos.y + 0.12, v3())).addScaledVector(left, g * 0.17).addScaledVector(fwd, -0.06); want[k] = loc(H.w.addScaledVector(fwd, -0.05 * H.lift)); want[k].y += 0.09; if (O) want[k] = v3(g * 0.13, Math.max(-1.1, p.pos.y - cam.y + 0.1), 0.2 - 0.2 * O.t); }
      hips = [-0.8, -0.22, O ? -0.5 : -0.12]; foot = l.pipe ? -0.75 : -0.12; if (still && !O) hips[1] = -0.26;
    } else {
      const along = left.clone().multiplyScalar(-1), pos = _a.subVectors(cam, S.at).dot(along); for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1, at = S.at.clone().addScaledVector(along, pos - g * 0.2 + clamp(S.v, -1, 1) * 0.1).setY(S.top); const H = this._hold(k, at, h => Math.abs(_b.subVectors(h, at).dot(along)) > 0.17, dt, k === 'L' ? 'R' : 'L'); if (S.over && S.in < 0.35) continue; H.w.addScaledVector(fwd, 0.055).setY(H.w.y + 0.02 + 0.07 * H.lift); const f = v3(-g * 0.08, -0.1, 1).normalize(), n = v3(0, -1, -0.12).normalize(); hand[k] = Object.assign(loc(H.w).addScaledVector(n, -0.035).addScaledVector(f, -0.1), { f, n, pole: v3(g * 0.75, -0.6, -0.4), curl: 0.32 }); }
      const w = S.sway * 0.18 * Math.sin(S.t * 5); for (const k of ['L', 'R']) { const g = k === 'L' ? 1 : -1; want[k] = v3(g * 0.13 + w, -1.36 + (k === 'L' ? 0.12 : 0) + 0.05 * Math.sin(S.ph * 9 + g), 0.27); } hips = [-0.8, -0.1, -0.15]; foot = -1.05; chest = v3(0, -0.24, -0.04);
    }
    for (const k of ['L', 'R']) for (const i of ['x', 'y', 'z']) ank[k][i] = damp(ank[k][i], want[k][i], 22, d); L[0] = damp(L[0], hips[0], 15, d); L[1] = damp(L[1], hips[1], 15, d); L[6] = damp(L[6], hips[2], 15, d); L[5] = damp(L[5], foot, 15, d); L[2] = (ank.L.y + ank.R.y) / 2; L[3] = 0.1; L[4] = 0.12; m.side = 0;
    r.posture({ root: _a.set(0, L[0], L[1]), pitch: L[6], roll: 0, ank, foot: L[5], hand, chest }); show.set(1, hand.L && !vr ? 1 : 0, hand.R && !vr ? 1 : 0); return true;
  }
}
