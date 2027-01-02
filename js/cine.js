// The cutscene player: actors who move with their whole body, a camera with its own operator, lines, cards, music, and a way to skip it.
import { THREE, game, v3, clamp, lerp, damp, smoothstep, DEG, lite } from './core.js';
import { GROUP } from './physics.js';
import { Ford } from './ford.js';
import { straighten } from './lens.js';
import { perform } from './acting.js';
import * as CLIPS from './clips.js';
import { SCENES } from './scenes.js';
import { LINES } from './storyline.js';
import { input } from './input.js';
import { Room } from './filmset.js';
import { wear, HERO } from './wardrobe.js';

const $ = id => document.getElementById(id), UP = v3(0, 1, 0), DOWN = v3(0, -1, 0), _a = v3(), _b = v3(), _c = v3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const sway = (t, s) => Math.sin(t * 0.83 + s * 1.7) * 0.5 + Math.sin(t * 1.47 + s * 4.1) * 0.3 + Math.sin(t * 2.9 + s * 2.3) * 0.2;
/** A smooth way through a list of places, u from 0 to 1. */
function through(L, u, out) { const n = L.length - 1; if (!n) return out.fromArray(L[0]); const x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, P = k => L[clamp(k, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), h = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f); return out.set(h(0), h(1), h(2)); }

/** One person in a scene. Whoever has `tk` set thinks nothing for himself: he only does what the scene says. */
class Actor {
  constructor(cine, D) {
    this.c = cine; this.film = true; this.t = 0; this.face = D.face || 'calm'; const W = this.out = D.world, p = W ? (() => { const g = game.phys.ray(v3(W[0], 5, W[1]), DOWN, 12, GROUP.ground); return v3(W[0], g ? g.point.y : 0, W[1]); })() : cine.spot(D.at, v3()), n = this.n = new Ford(game.npcs, D.kind || 'me', p, W ? W[2] * DEG : cine.yaw + (D.turn || 0) * DEG, D.gun || 'fennec'); game.npcs.list.push(n); n.tk = this; n.solid(false); n.fadeDir = 0; if (n.set) n.set.k.value = 3; if (n.kind === 'me') n.lowMat = game.npcs.me.mats.low; for (const k in n.set?.m || {}) n.set.m[k].color.multiplyScalar(D.light ?? 1.45); /* a film crew brings a lamp */
    if (D.look) wear(n, D.look === 'hero' ? HERO : D.look); n.rig.setLod(0); n.rig.lodLock = true; if (n.mark) n.mark.visible = false;
    // how the gun lies in his hand
    n.rig.pose({ dt: 0.1, speed: 0, dirX: 0, dirZ: 1, turn: 0, aim: 1, aimPitch: 0, aimYaw: 0, armed: true, lookY: 0, lookP: 0, crouch: 0, cower: 0, ground: null }); n.rig.gripGun(); n.rig.aim = 0; this.gun = !!D.gun; n.rig.gunRoot.visible = this.gun; n.armed = this.gun; if (D.headset && cine.room) { this.phones = cine.room.headset; n.rig.root.add(this.phones); } this.show(D.show !== false); if (D.play) this.play(D.play, 0, 0);
  }
  show(on) { this.seen = on; this.n.hidden = !on; }
  /** Start a performance at a moment of it; blend: seconds to go over into it. */
  play(name, at = 0, blend = 0.35) { this.clip = CLIPS[name]; this.ct = at; this.w = blend ? 0 : 1; this.wt = 1; this.in = blend; }
  /** Leave the performance: he stands as he always does. */
  stand(blend = 0.4) { this.wt = 0; this.in = blend; if (!blend) this.w = 0; }
  walk(to, speed = 1.4) { this.to = this.c.spot(to, v3()); this.sp = speed; }
  step(dt) {
    const n = this.n; n.prev.copy(n.pos); n.prevYaw = n.yaw; n.vel.set(0, 0, 0); n.speedNow = 0; n.grounded = true; n.painT = 0;
    if (this.to) { const d = _a.copy(this.to).sub(n.pos).setY(0), l = d.length(), s = Math.min(l, this.sp * dt); if (l < 0.03) this.to = null; else { d.divideScalar(l); n.pos.addScaledVector(d, s); n.vel.copy(d).multiplyScalar(this.sp); n.speedNow = this.sp; let w = Math.atan2(d.x, d.z) - n.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); n.yaw += w * Math.min(1, dt * 7); const g = game.phys.ray(_b.copy(n.pos).setY(n.pos.y + 0.7), DOWN, 2, GROUP.ground); if (g) n.pos.y = g.point.y; } }
  }
  tick(dt) { this.t += dt; if (this.clip) { this.ct += dt; const go = this.in > 0 ? dt / this.in : 1; this.w = clamp(this.w + (this.wt ? go : -go), 0, 1); if (!this.wt && !this.w) this.clip = null; if (this.gun && this.clip) this.n.armed = this.clip.gun ? this.ct >= this.clip.arm : this.n.armed; } }
  pose(n) { const R = n.rig; if (this.clip) perform(R, this.clip, this.ct, smoothstep(this.w, 0, 1), this.c.S?.soft ? null : 0); if (this.phones) { this.phones.quaternion.copy(R.R.head); this.phones.position.set(0, 0.048, 0.012).applyQuaternion(R.R.head).add(R.P.head); } }
  /** Where a part of him is in the world. */
  at(bone, out) { const R = this.n.rig; return out.copy(R.P[bone] || R.P.head).applyQuaternion(R.root.quaternion).add(R.root.position); }
  free() { this.phones?.removeFromParent(); this.n.tk = null; if (!this.n.disposed) this.n.dispose(); }
}

export class Cine {
  constructor() { this.on = false; this.cast = {}; this.o = v3(); this.yaw = 0; this.aim = v3(); this.sounds = []; }
  /** A place of the scene [left, ahead] or [left, up, ahead] in the world. */
  spot(p, out) { const [x, y, z] = p.length === 2 ? [p[0], null, p[1]] : p, s = Math.sin(this.yaw), c = Math.cos(this.yaw); out.set(this.o.x + x * c + z * s, this.o.y + (y || 0), this.o.z + z * c - x * s); if (y === null) { const g = game.phys.ray(_b.copy(out).setY(this.o.y + 2.2), DOWN, 5, GROUP.ground); if (g) out.y = g.point.y; } return out; }
  /** name: which scene. at: [x, z] on the map, yaw: which way its people face. done(skipped): called when it is over. */
  start(name, at, yaw, done) {
    this.stop(); const S = this.S = SCENES[name]; if (!S) { done?.(false); return; } this.on = true; this.name = name; this.done = done; this.yaw = yaw; this.i = -1; this.time = 0; this.skipK = 0; this.dark = 1; this.lines = [];
    if (S.set === 'room') { this.room ||= new Room(); this.o.copy(this.room.open()); this.yaw = 0; } else { this.o.set(at[0], 2, at[1]); const g = game.phys.ray(_a.set(at[0], 6, at[1]), DOWN, 12, GROUP.ground); this.o.y = g ? g.point.y : 0; } this.back = [at, yaw];
    game.tools?.drop(); input.clear(); document.body.classList.add('cine', 'film'); game.player.vel.set(0, 0, 0); game.player.col.setEnabled(false); for (const k in S.cast) this.cast[k] = new Actor(this, S.cast[k]); this.shake = 0; this.scored = !S.score; this._cut(0);
  }
  /** Everything back as it was. */
  stop() {
    if (!this.on) return; this.on = false; this.room?.close(); if (lite && this.room) { this.room.dispose(); this.room = null; } for (const k in this.cast) this.cast[k].free(); this.cast = {}; game.npcs.list = game.npcs.list.filter(n => !n.disposed); document.body.classList.remove('cine', 'film'); straighten(0); if (game.lens) { game.lens.dof(0); game.lens.fresh = true; } game.player.col.setEnabled(true); for (const s of this.sounds) try { s.g.gain.setTargetAtTime(0, game.audio.ctx.currentTime, 0.35); s.stop(game.audio.ctx.currentTime + 2); } catch { /* already over */ } this.sounds = []; $('subs').replaceChildren(); $('card').classList.remove('on'); $('dark').style.opacity = 0; $('skip').classList.remove('on'); this.snowT = 0;
  }
  _cut(i) {
    this.i = i; this.st = 0; const S = this.shot = this.S.shots[i]; this.cues = [...(S.do || [])].sort((a, b) => a[0] - b[0]); this.fresh = true; if (game.lens) game.lens.fresh = true;
  }
  /** One thing that happens: [when, who or what, ...]. */
  _do([, a, b, c, d]) {
    const A = this.cast[a]; if (A) { if (b === 'play') A.play(c, d, this.st < 0.05 ? 0 : 0.35); else if (b === 'show') A.show(c); else if (b === 'walk') A.walk(c, d); else if (b === 'stand') A.stand(this.st < 0.05 ? 0 : 0.4); else if (b === 'face') A.face = c; return; }
    if (a === 'say') this.say(...(Array.isArray(b) ? b : LINES[b] || ['', b])); else if (a === 'card') this.card(b, c, d); else if (a === 'sound') game.audio?.play(b, { gain: c ?? 0.5, wet: 0.1 }); else if (a === 'gun') game.audio?.play(b, { gain: c ?? 0.3, wet: 0.1 }); else if (a === 'room') this.room?.set(b, c, d); else if (a === 'shake') this.shake = b; else if (a === 'snow') this.snowT = b;
  }
  /** A line at the bottom of the picture. */
  say(who, text, secs = 1.4 + text.length * 0.055) { const box = $('subs'), p = document.createElement('p'), b = document.createElement('b'); b.textContent = who; if (who) p.append(b); p.append(text); p.dataset.who = who; box.replaceChildren(p); game.ui?.say?.(who, text); this.lineT = secs; if (who === 'Radio') game.audio?.radio(secs); }
  card(big, small, secs = 4) { const c = $('card'); c.firstElementChild.textContent = big; c.lastElementChild.textContent = small || ''; c.classList.add('on'); game.ui?.card?.(big, small); this.cardT = secs; }
  key(code) { this.hintT = 2.2; void code; }
  skip() { if (this.on) this._over(true); }
  _over(skipped) { const done = this.done, S = this.S, [at, yaw] = this.back; this.stop(); if (S.next && !skipped) { this.start(S.next, at, yaw, done); this.frame(0); } else done?.(skipped); }

  step(dt) { if (this.on) for (const k in this.cast) this.cast[k].step(dt); }
  /** Lines and cards fade by themselves; also outside of scenes, for the story's own lines. */
  words(dt) { if (this.lineT > 0 && (this.lineT -= dt) <= 0) { $('subs').replaceChildren(); game.ui?.say?.(); } if (this.cardT > 0 && (this.cardT -= dt) <= 0) { $('card').classList.remove('on'); game.ui?.card?.(); } }
  /** Once per picture, after the player's camera and before the people are drawn. dt: seconds. */
  frame(dt) {
    this.words(dt); if (!this.on) return; const w = game.weapon, cam = game.camera; this.time += dt; this.st += dt; for (const k in this.cast) this.cast[k].tick(dt); while (this.cues.length && this.st >= this.cues[0][0]) this._do(this.cues.shift());
    // the music starts as soon as its sounds are made, and where it should be by now
    if (!this.scored && game.audio?.bank?.key && game.audio.bank.low) { this.scored = true; this.sounds = game.audio.score(this.S.score.filter(n => n[0] >= this.time).map(n => [n[0] - this.time, ...n.slice(1)])); }
    // hold the space bar, or press the button, to skip
    const hold = input.held('Space') || input.held('Enter') || (game.xr?.on && this.press); this.skipK = clamp(this.skipK + (hold ? dt / 0.8 : -dt * 3), 0, 1); if (hold) this.hintT = 1; this.hintT = Math.max(0, (this.hintT || 0) - dt); const sk = $('skip'); sk.classList.toggle('on', this.hintT > 0 || input.touch); sk.style.setProperty('--k', this.skipK); if (this.skipK >= 1) return this._over(true);
    if (this.st >= this.shot.t) { if (this.i + 1 >= this.S.shots.length) return this._over(false); const over = this.st - this.shot.t; this._cut(this.i + 1); this.st = over; while (this.cues.length && this.st >= this.cues[0][0]) this._do(this.cues.shift()); }
    const S = this.shot, u = clamp(this.st / S.t, 0, 1), e = lerp(u, u * u * (3 - 2 * u), S.soft ?? 0.55); w.root.visible = false; w.flash.visible = false; straighten(1);
    through(S.cam, e, _a); this.spot([_a.x, _a.y, _a.z], cam.position); this._look(S, e, _c); if (this.fresh) this.aim.copy(_c); else { const k = 1 - Math.exp(-dt * 6); this.aim.lerp(typeof S.look[0] === 'string' ? _c : _c, typeof S.look[0] === 'string' ? k : 1); }
    const T = this.time, H = S.hand ?? 0.35; cam.position.x += sway(T, 1) * 0.012 * H; cam.position.y += sway(T, 2) * 0.01 * H; cam.position.z += sway(T, 3) * 0.012 * H; { const g = game.phys.ray(_b.copy(cam.position).setY(cam.position.y + 1.2), DOWN, 2.4, GROUP.ground); if (g) cam.position.y = Math.max(cam.position.y, g.point.y + 0.17); } _m.lookAt(cam.position, this.aim, UP); cam.quaternion.setFromRotationMatrix(_m); cam.rotateX(sway(T * 1.1, 4) * 0.35 * DEG * H); cam.rotateY(sway(T, 5) * 0.4 * DEG * H); cam.rotateZ(sway(T * 0.7, 6) * 0.5 * DEG * H + (S.roll || 0) * DEG); if (this.shake > 0) { const k = this.shake * 0.012; cam.rotateX(Math.sin(T * 61) * k); cam.rotateY(Math.sin(T * 47 + 1) * k); cam.rotateZ(Math.sin(T * 53 + 2) * k); }
    const wide = cam.aspect < 1 ? 1.5 : 1; cam.fov = Math.min(80, lerp(S.fov[0], S.fov[1], e) * wide); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // what is sharp
    if (game.lens) { let d = 0; if (typeof S.focus === 'string') { this._part(S.focus, _b); d = _b.distanceTo(cam.position); } else if (S.focus) d = lerp(S.focus[0], S.focus[1], smoothstep(u, 0.35, 0.75)); if (d) { this.foc = this.fresh ? d : damp(this.foc, d, 6, dt); game.lens.dof(1.15 * clamp(34 / cam.fov, 0.6, 1.7), this.foc); } else game.lens.dof(0); }
    const F = S.white || S.dark || [0, 0], dk = $('dark'); this.dark = Math.max(F[0] ? 1 - smoothstep(this.st, 0.15, F[0]) : 0, F[1] ? smoothstep(this.st, S.t - F[1], S.t - 0.05) : 0); dk.style.background = S.white ? '#fff' : '#000'; dk.style.opacity = this.dark.toFixed(3); this.room?.frame(dt); this.fresh = false;
  }
  _part(name, out) { const [who, bone] = name.split('.'); return this.cast[who].at(bone, out); }
  _look(S, e, out) { if (typeof S.look[0] === 'string') { this._part(S.look[0], out); out.y += S.up || 0; return out; } through(S.look, e, _a); return this.spot([_a.x, _a.y, _a.z], out); }
}
