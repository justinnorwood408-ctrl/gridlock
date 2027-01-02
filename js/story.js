// The story mode: chapters with a scene in front, goals one after the other, and what people say on the way. All words and places are in storyline.js.
import { THREE, game, settings, saveSettings, v3, clamp, damp, smoothstep, DEG } from './core.js';
import { CHAPTERS } from './storyline.js';
import { GROUP } from './physics.js';
import { map } from './world.js';
import { Key, Light, Door, tickProps } from './storyprops.js';
import { wear, HERO } from './wardrobe.js';
import { perform } from './acting.js';
import * as CLIPS from './clips.js';

const $ = id => document.getElementById(id), _a = v3(), _b = v3(), DOWN = v3(0, -1, 0);
/** The floor somebody can stand on at a place of the map, also in houses and trenches. */
function floor(x, z) {
  const N = game.npcs?.nav, i = N ? N.nearest(x, z, 1.5) : -1; if (i >= 0 && Math.hypot(N.cx(i) - x, N.cz(i) - z) < 1.6) { const y = N.h[i], h = game.phys.ray(_a.set(x, y + 0.9, z), DOWN, 2.2, GROUP.ground); return v3(x, h ? h.point.y : y, z); }
  const h = game.phys.ray(_a.set(x, 16, z), DOWN, 40, GROUP.ground); return v3(x, h ? h.point.y : 0, z);
}
const secs = l => l[2] || 1.4 + l[1].length * 0.055, clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Somebody the story needs: he stays where he is, looks at you, moves his hands while he talks, and cannot be hurt. */
class Person {
  constructor(at, look, play = 'talks') {
    const p = game.player.pos, n = this.n = game.npcs.spawn('bob', at, Math.atan2(p.x - at.x, p.z - at.z), { force: true, quiet: true }); this.t = 0; this.face = 'calm'; this.w = 0; this.play = play; this.talk = 0; if (!n) return; n.hero = true; n.tk = this; n.settle?.(); wear(n, look === 'hero' ? HERO : look || HERO); n.hurt = () => {}; n.home = null;
  }
  step(dt) { const n = this.n; if (!n || n.disposed) return; n.prev.copy(n.pos); n.prevYaw = n.yaw; n.vel.set(0, 0, 0); n.speedNow = 0; n.grounded = true; n.painT = 0; if (this.stay) return; const p = game.player.pos; let w = Math.atan2(p.x - n.pos.x, p.z - n.pos.z) - n.yaw; w = Math.atan2(Math.sin(w), Math.cos(w)); if (Math.abs(w) > 0.12) n.yaw += w * Math.min(1, dt * 4); }
  frame(dt) { this.t += dt; this.talk = Math.max(0, this.talk - dt); this.w = damp(this.w, this.talk > 0 || this.busy ? 1 : 0, 5, dt); if (this.n) this.n.mouth = this.talk > 0.15 ? 0.3 + 0.35 * Math.abs(Math.sin(this.t * 13) * Math.sin(this.t * 5.3)) : 0; }
  pose(n) { if (this.w > 0.01) perform(n.rig, CLIPS[this.play], this.t, smoothstep(this.w, 0, 1), 0); }
  free() { const n = this.n; if (!n) return; n.tk = null; if (!n.disposed && !n.gone) { delete n.hurt; n.remove(); } }
}

export class Story {
  constructor() { this.on = false; this.i = 0; this.g = -1; this.queue = []; this.last = {}; this.mine = []; this.things = []; this.people = []; }
  /** How far you have got: at = the chapter you are in, done = how many are finished, begun = you have started at all. */
  get save() { return (settings.story ||= { at: 0, done: 0, begun: false }); }
  get chapter() { return CHAPTERS[this.i]; }
  get goal() { return this.chapter?.goals[this.g]; }
  /** Is this chapter open yet? */
  open(i) { return i <= this.save.done && i < CHAPTERS.length; }
  /** Begin a chapter; the right map is there and empty. film: with its opening scene. */
  start(i, film = true) {
    this.stop(); const C = CHAPTERS[i]; this.on = true; this.i = i; this.g = -1; this.queue = []; this.wait = 0; this.ready = false; const s = this.save; s.at = i; s.begun = true; saveSettings(); document.body.classList.add('story'); const p = game.player, at = floor(...C.at), yaw = C.face * DEG;
    p.teleport(at.setY(at.y + 0.02), yaw + Math.PI); p.pitch = 0; p.health = p.maxHealth; this.back = { p: at.clone(), yaw: p.yaw }; game.world.update(0, p.pos);
    const go = skipped => { if (!this.on) return; p.teleport(this.back.p, this.back.yaw); p.pitch = 0; game.lens.fresh = true; game.lens.jolt?.(1.8); if (film && !skipped) game.audio?.play('select', { gain: 0.4 }); game.ui.banner(`Chapter ${i + 1}`, C.name); this._goal(0, 2.4); };
    if (film && C.opening) game.cine.start(C.opening, C.at, yaw, go); else go(true);
  }
  /** Leave the story, wherever it is. */
  stop() { if (!this.on) return; this.on = false; game.goal = null; game.ui?.say?.(); game.cine?.stop(); this.queue = []; document.body.classList.remove('story'); $('goal').hidden = true; for (const m of document.querySelectorAll('.goalat')) m.hidden = true; $('subs').replaceChildren(); this.last = {}; this._sweep(); for (const x of this.things) x.dispose(); for (const x of this.people) x.free(); this.things = []; this.people = []; this.door = this.helper = null; }
  /** Everybody the goal brought is gone. */
  _sweep() { for (const n of this.mine) if (!n.gone && !n.disposed) n.remove?.(); this.mine = []; }
  /** Lines one after the other, then what comes next. */
  talk(lines, then) { for (const l of lines || []) this.queue.push(l); if (then) this.queue.push(then); if (!(this.wait > 0)) this.wait = 0.01; }
  _goal(k, later = 0.4) {
    $('goal').firstElementChild.textContent = 'Goal'; $('goal').style.opacity = ''; this.g = k; const G = this.goal; this.left = 0; this.ready = false; this.marks = []; if (!G) return this._over(); this.back = { p: game.player.pos.clone(), yaw: game.player.yaw }; this.wait = later; const put = x => { this.things.push(x); return x; };
    if (G.door && !this.door) this.door = put(new Door(floor(...G.door), G.keys && !G.helper ? 5 : 0)); if (G.helper && !this.helper) { this.helper = new Person(floor(...G.helper), 'hero', 'fiddles'); this.people.push(this.helper); }
    if (G.talk) { this.who = new Person(floor(...G.talk), G.look); this.people.push(this.who); this.marks = [{ at: this.who.n.pos.clone(), up: 2.25 }]; } if (G.take) { const at = floor(...G.take); this.key = put(new Key(G.key, at)); this.marks = [{ at, up: 1.75 }]; } if (G.go) { const at = floor(...G.go); if (G.light) this.lamp = put(new Light(at)); this.marks = [{ at, up: G.light ? 2.4 : 1.35 }]; }
    if (G.choose) this.marks = G.choose.map(c => ({ at: floor(...c.go), up: 2.1, text: c.text, c })); if (G.hold) this.marks = [{ at: floor(...G.at), up: 1.4, far: G.r }];
    this.talk(G.before, () => { this.ready = true; this.t = 0; this.next = 0; this.said = 0; if (G.people && !G.hold) this._people(G.people, G.people.n); if (G.kill) this.left = G.kill; if (G.hold) { this.count = G.hold; if (this.helper) { this.helper.busy = true; this.helper.stay = true; this.helper.n.yaw = Math.PI; } } if (G.choose) this.door?.open(); game.audio?.ui('toggle'); this.last = {}; });
  }
  /** People for a goal, somewhere out of sight round you. */
  _people(P, n) {
    const p = game.player.pos, [near, far] = P.from || [18, 36]; for (let k = 0; k < n; k++) { let best = null, bs = -1; for (let i = 0; i < 26; i++) { const q = game.npcs.nav.random(p.x, p.z, far); if (!q) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < near) continue; const s = (game.npcs.seen(q) ? 0 : 3) + Math.random(); if (s > bs) { bs = s; best = q; } }
      const e = map.edges[(k * 3) % map.edges.length], at = best ? v3(best.x, best.y, best.z) : floor(e[0], e[1]), big = (this.heavy = (this.heavy || 0) + 1) <= (P.heavy || 0), q = game.npcs.spawn(P.kind, at, Math.atan2(p.x - at.x, p.z - at.z), { force: true, quiet: true, gun: big ? 'xm1014' : P.gun, set: { wave: true, hunter: true, rusher: big || Math.random() < 0.3 } }); if (q) { q.health = q.maxHealth = big ? 170 : 78; if (big) { q.arm(260, true); q.slow = 0.84; } this.mine.push(q); } }
  }
  _done() { const G = this.goal, k = this.g + 1; this.ready = false; this.heavy = 0; this.marks = []; $('goal').hidden = true; this.last = {}; game.audio?.ui('kill'); if (G.gives) this._keyed(G.gives); if (this.who) { const w = this.who; this.who = null; w.bye = true; } if (G.light) return this._leave(); this.wait = 0.6; this.talk(G.after, () => this._goal(k)); }
  _keyed(i) { game.audio?.play('chime', { gain: 0.6 }); game.ui.banner(`Key ${i} of 5`, ['', 'Your street', 'Old Town', 'Deep woods', 'No man’s land', 'From Bob himself'][i]); }
  /** Into the light: white, and on to the next chapter. */
  _leave() { const p = game.player; p.vel.set(0, 0, 0); game.audio?.play('whoosh', { gain: 0.8 }); game.audio?.play('chime', { gain: 0.5, rate: 0.75, pure: true }); this.white = 0.001; this.ready = false; this.queue = []; this.wait = 0; }
  _over() { const s = this.save, i = this.i; s.done = Math.max(s.done, i + 1); s.at = Math.min(i + 1, CHAPTERS.length - 1); saveSettings(); game.storyOver?.(i); }
  /** One of the ways it can end. */
  _end(c) { this.ready = false; this.marks = []; $('goal').hidden = true; const C = this.chapter; game.cine.start(c.scene, C.at, C.face * DEG, () => { if (this.on) this._over(); }); }
  /** You got up again after dying: back to where this goal began. */
  respawn() { if (!this.on) return; const p = game.player; p.teleport(this.back.p, this.back.yaw); p.pitch = 0; const G = this.goal; if (!G || !this.ready) return; this._sweep(); this.heavy = 0; if (G.kill) { this._people(G.people, G.people.n); this.left = G.kill; } if (G.hold) { this.count = G.hold; this.said = 0; this.next = 2; if (G.locks) this.door?.light(0, true); } this.last = {}; }
  /** Somebody died. */
  dead(n) { if (this.on && this.ready && this.left > 0 && this.mine.includes(n)) { this.left--; if (!this.left) this._done(); } }

  /** Game time. */
  step(dt) {
    if (!this.on || game.cine.on) return; for (const x of this.people) x.step(dt); const p = game.player;
    if (this.wait > 0 || this.queue.length) { if ((this.wait -= dt) <= 0) { const x = this.queue.shift(); this.wait = 0; if (typeof x === 'function') x(); else if (x) { const t = secs(x); game.cine.say(x[0], x[1], t); this.wait = t + 0.3; const W = x[0] === 'Bob' ? this.who || this.helper || this.people[this.people.length - 1] : null; if (W) W.talk = t; } } }
    if (!this.ready || p.dead) return; const G = this.goal, near = (q, r) => Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < r && Math.abs(q.y - p.pos.y) < 3; this.t += dt;
    if (G.go) { if (near(this.marks[0].at, G.near || (G.light ? 1.3 : 3))) this._done(); }
    else if (G.take) { if (near(this.marks[0].at, 1.35)) { this.things = this.things.filter(x => x !== this.key); this.key.dispose(); this._keyed(G.key); this._done(); } }
    else if (G.talk) { if (near(this.marks[0].at, 2.9)) { this.ready = false; this.marks = []; $('goal').hidden = true; this.talk(G.lines, () => this._done()); } }
    else if (G.choose) { for (const m of this.marks) if (near(m.at, m.c.near)) return this._end(m.c); }
    else if (G.hold) this._hold(G, dt, near(this.marks[0].at, G.r));
  }
  _hold(G, dt, here) {
    if (here) this.count -= dt; const P = G.people, alive = this.mine.filter(n => !n.dead && !n.gone).length; if ((this.next -= dt) <= 0 && this.count > 6 && alive < P.n) { this.next = 2.2 + Math.random() * 2; if (alive < 2) this.heavy = this.count < G.hold * 0.5 ? this.heavy || 0 : 9; this._people(P, Math.min(P.n - alive, 2)); }
    const S = G.says?.[this.said]; if (S && this.count <= S[0]) { this.said++; game.cine.say(S[1][0], S[1][1], secs(S[1])); } if (G.locks) { const n = Math.min(5, Math.floor((1 - this.count / G.hold) * 5 + 0.02)); if (this.door && n > this.door.n) { this.door.light(n); game.audio?.play('chime', { gain: 0.45, rate: 0.8 + n * 0.09, pure: true }); game.audio?.gun('seat'); } }
    if (this.count <= 0) { if (G.locks) { this.door?.light(5); if (this.helper) { this.helper.busy = false; this.helper.stay = false; } } if (G.bell) game.audio?.play('bell', { gain: 0.9, wet: 0.5, pure: true }); this._sweep(); this._done(); }
  }
  /** Once per picture: what you read, and the arrows to where you have to go. */
  frame(dt) {
    if (!this.on) return; tickProps(dt); for (const x of this.things) x.frame(dt); for (const x of this.people) x.frame(dt); this.people = this.people.filter(x => { if (!x.bye || x === this.helper) return true; const d = x.n ? x.n.pos.distanceTo(game.player.pos) : 99; if (d < 16) return true; x.free(); return false; });
    if (this.white) { for (let i = 0; i < 2; i++) this._arrow(i, null); this.white += dt; $('dark').style.background = '#fff'; $('dark').style.opacity = smoothstep(this.white, 0, 1.1); if (this.white > 1.5) { this.white = 0; this._over(); } return; }
    const G = this.goal, show = this.ready && !game.cine.on && !game.player.dead; if (show) { const t = G.text + (G.kill ? (this.left > 1 ? `: ${this.left} left` : ': one left') : G.hold ? `: ${clock(Math.max(0, Math.ceil(this.count)))}` : ''); if (t !== this.last.t) { this.last.t = t; $('goalt').textContent = t; $('goal').hidden = false; } } else if (!$('goal').hidden && !this.ready) $('goal').hidden = true;
    game.goal = show ? { label: 'Goal', text: this.last.t, keep: !!G.hold, marks: this.marks } : null;
    for (let i = 0; i < 2; i++) this._arrow(i, show && this.marks?.[i]);
  }
  _arrow(i, M) {
    const m = document.querySelectorAll('.goalat')[i]; if (!M) { if (!m.hidden) m.hidden = true; return; } const cam = game.camera, d = _b.copy(M.at); d.y += M.up; d.sub(cam.position); const far = d.length(); if (M.far && far < M.far) { m.hidden = true; return; } d.divideScalar(far); let x, y; const ahead = d.dot(cam.getWorldDirection(_a));
    if (settings.bodycam && ahead > 0.1) { const q = game.lens.place(d, cam, this.pq ||= new THREE.Vector2()); x = q.x; y = q.y; } else { _a.copy(M.at); _a.y += M.up; _a.project(cam); x = _a.x; y = _a.y; if (ahead <= 0) { x = -x; y = -y; } }
    const out = ahead <= 0.1 || Math.abs(x) > 0.9 || Math.abs(y) > 0.8; if (out) { const k = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.74, 1e-3); x /= k; y /= k; if (ahead <= 0) y = -0.74 * Math.min(1, Math.abs(y) + 0.4); }
    m.hidden = false; m.classList.toggle('out', out); m.style.setProperty('--r', out ? `${Math.atan2(-y, x) * 57.2958}deg` : '90deg'); m.style.transform = `translate(${((x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - y) / 2 * innerHeight).toFixed(1)}px)`; m.style.opacity = M.text ? 1 : clamp((far - 1.6) / 2.5, 0, 1); const t = (M.text ? M.text + ' ' : '') + Math.round(far) + ' m'; if (t !== this.last['m' + i]) { this.last['m' + i] = t; m.lastElementChild.textContent = t; }
  }
}
