// How the armed ones fight. ford.js walks them, turns them and pulls the trigger; this file decides where they go and when they shoot:
// run for cover, pop out, reload behind it, go round the side, throw a grenade at somebody who will not come out, and fall back when it hurts.
import { game, v3, rand, clamp, wrapAngle } from './core.js';
import { GROUP } from './physics.js';
import { map } from './world.js';

const _a = v3(), _b = v3(), _c = v3(), _e = v3(), FALL = 13;
/** What the group shares, so that they do not all do the same thing at once. */
export const squad = { nadeT: 0, flankT: 0, clear() { this.nadeT = game.time + 6; this.flankT = 0; } };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Tactics {
  constructor(n) { this.n = n; this.bold = rand(0.2, 0.95); this.nades = !n.raid && Math.random() < (map.id === 'trench' ? 0.6 : 0.35) ? 1 : 0; this.healed = false; this.reset(rand(0.3, 1.3)); }
  reset(wait = 0.5) { this.mode = null; this.spot = null; this.best = null; this.tries = 0; this.peeks = 0; this.max = 2 + (Math.random() * 3 | 0); this.t = 0; this.wait = wait; this.ideal = rand(10, 19); this.n.blind = null; this.n.dash = false; }

  /** Seven times a second while he has somebody to fight. Returns true as long as he follows a plan of his own. */
  think(dt, T) {
    const n = this.n; if (this.toss) { n.path = null; n.wish.set(0, 0, 0); n.crouch = 0; return true; } if (game.opts.aiFrozen || n.up > 0.2 || n.rusher) { if (this.mode) this.reset(); return false; }
    const since = game.time - n.seenT, d = flat(n.pos, n.last), dry = n.mag <= 0 || n.reloadT > 0, hot = game.time - (n.lastHurt || -9) < 0.5 || n.act.sup > 0.55, eye = n.sees ? T.eyePos(_e) : _e.copy(n.last).setY(n.last.y + 1.55); this.t -= dt;
    if (since > (this.mode === 'hide' || this.mode === 'peek' ? 11 : this.mode ? 14 : 1.1) || T.dead) { if (this.mode) this.reset(); return false; } if (n.state !== 'fight') { if (!this.mode) return false; n.state = 'fight'; }
    if (this.mode !== 'run' && this.mode !== 'flank' && this._nade(since, d)) return true;
    if (this.mode === 'run' || this.mode === 'flank') {
      n.crouch = 0; const G = this.goal, l = flat(n.pos, G); if (this.mode === 'flank' && n.sees && d < 15 && l > 3) { this.reset(rand(0.6, 1.4)); return false; }
      if (l < 0.7 || !n.path) { if (l > 1.4 || this.mode === 'flank') { this.reset(rand(0.2, 0.7)); return false; } this._down(true); } else if (this.t <= 0) { this.reset(0.4); return false; } else n.dash = l > 1.6; return true;
    }
    if (this.mode === 'hide') {
      n.dash = false; n.crouch = 1; if (!n.path) n.wish.set(0, 0, 0); if (n.sees && this.t < this.t0 - 0.5) { this.open = (this.open || 0) + dt; if (this.open > 0.3) { this.reset(rand(0.5, 1)); n.crouch = 0; return false; } } else this.open = 0;   // you came round the corner: shoot it out
      if (hot && !dry) this.t = Math.max(this.t, 0.35); if (this.rest) { if (this.t <= 0) { this.rest = false; n.health = Math.min(n.maxHealth * 0.7, n.health + n.maxHealth * 0.3); n.drain = Math.min(n.drain || 0, 0); } }
      if (this.t <= 0 && !dry) this._up(since); return true;
    }
    if (this.mode === 'peek') {
      n.crouch = 0; const hurt = game.time - (n.lastHurt || -9) < 0.2, side = this.spot.kind === 'side'; if (!side) n.wish.set(0, 0, 0);
      if (hurt || dry || this.t <= 0 || (hot && n.act.sup > 0.8 && Math.random() > this.bold)) { if (this.peeks >= this.max && !dry) this._next(since, d); else this._down(); return !!this.mode; } return true;
    }
    // no plan yet: look round for something to stand behind, a few places at a time
    if ((this.wait -= dt * (dry || hot ? 3 : 1)) > 0) return false; const weak = n.health < n.maxHealth * 0.42 && !this.healed; for (let i = 0; i < 6; i++) { const p = n.mgr.nav.random(n.pos.x, n.pos.z, this.tries < 12 ? 9 : 17), s = this._try(p, eye, weak); if (s && (!this.best || s.s > this.best.s)) this.best = s; } this.tries += 6;
    if (this.tries < 18) return false; const S = this.best; this.best = null; this.tries = 0; if (!S || S.s < -1.5) { this.wait = rand(1.2, 2.6); if (Math.random() < this.bold * 0.5) return this._flank(d); return false; }
    if (flat(n.pos, S.p) > 0.6 && !this._go(S.p, S.p, flat(n.pos, S.p) * 2.4 + 5)) { this.wait = 0.5; return false; } this.spot = S; this.goal = S.p; this.mode = 'run'; this.peeks = 0; this.rest = weak; if (weak) this.healed = true; return true;
  }
  _go(p, goal, most) { const n = this.n; if (!n.goTo(p, rand(4.7, 5.4)) || !n.mgr.nav.reached) { n.path = null; return false; } let l = 0, q = n.pos; for (const w of n.path) { l += flat(q, w); q = w; } if (l > most) { n.path = null; return false; } this.goal = goal; this.t = l / 4 + 1.6; n.dash = true; n.crouch = 0; return true; }
  /** Is this a good place to hide from the eye? p: the place, q: where to step out to when he cannot shoot over the top. */
  _try(p, eye, weak) {
    const n = this.n, P = game.phys, N = n.mgr.nav; if (!p || !n.inZone(p, n.raid ? 0 : 4)) return null; const dT = flat(p, eye), dn = flat(p, n.pos); if (dT < 5.5 || dT > 40) return null; for (const o of n.mgr.list) if (o !== n && !o.dead && ((o.tac?.spot && flat(o.tac.spot.p, p) < 1.7) || flat(o.pos, p) < 1)) return null;
    if (P.clear(eye, _b.set(p.x, p.y + 0.5, p.z), GROUP.staticOnly) || P.clear(eye, _b.set(p.x, p.y + 1.12, p.z), GROUP.staticOnly)) return null; let kind = 'deep', q = null;
    if (P.clear(eye, _b.set(p.x, p.y + 1.56, p.z), GROUP.sight)) kind = 'over'; else { const ux = (eye.x - p.x) / dT, uz = (eye.z - p.z) / dT, i = N.index(p.x, p.z), s0 = Math.random() < 0.5 ? 1 : -1; for (const [s, w] of [[s0, 0.8], [-s0, 0.8], [s0, 1.4], [-s0, 1.4]]) { const x = p.x - uz * s * w, z = p.z + ux * s * w, j = N.index(x, z); if (j < 0 || i < 0 || !N._cell(j) || (j !== i && !N.straight(i, j))) continue; if (P.clear(eye, _b.set(x, N.h[j] + 1.5, z), GROUP.sight)) { kind = 'side'; q = v3(x, N.h[j], z); break; } } }
    let s = (kind === 'over' ? 3.2 : kind === 'side' ? 3 : weak ? 3 : 0) - dn * 0.2 - Math.abs(dT - (weak ? 26 : this.ideal)) * 0.09 + rand(1.2); const a = Math.abs(wrapAngle(Math.atan2(p.x - n.pos.x, p.z - n.pos.z) - Math.atan2(eye.x - n.pos.x, eye.z - n.pos.z))); if (dn > 2.5 && a < 0.6 && dn > flat(n.pos, eye) - 4) s -= 4; return { p, q, kind, s };
  }
  /** Down behind it. first: he has just got there. */
  _down(first) { const n = this.n; this.mode = 'hide'; n.dash = false; n.blind = null; n.crouch = 1; this.open = 0; if (first) n.path = null; else if (this.spot.kind === 'side') { n.path = [this.spot.p]; n.pathI = 0; n.speed = 2.9; } else n.path = null; if (n.mag < n.G.mag * 0.4 && n.reloadT <= 0) n.mag = 0; this.t = this.t0 = this.rest ? rand(2.8, 4) : first ? rand(0.25, 0.9) : rand(0.6, 2) * (1.25 - 0.5 * this.bold); }
  /** Out to shoot. */
  _up(since) { const n = this.n; this.mode = 'peek'; this.peeks++; this.t = rand(1.5, 2.9); n.crouch = 0; if (this.spot.kind === 'side') { n.path = [this.spot.q]; n.pathI = 0; n.speed = 2.5; } else if (this.spot.kind === 'deep') { this.reset(0.2); return; } if (since > 1.4 && Math.random() < 0.75 && n.mag > n.G.mag * 0.3) { n.blind = v3(n.last.x + rand(-0.7, 0.7), n.last.y + rand(0.7, 1.5), n.last.z + rand(-0.7, 0.7)); n.blindT = game.time + rand(1, 1.9); } }
  /** Enough shooting from here: go round the side, or up to the next bit of cover. */
  _next(since, d) { this.reset(rand(0.15, 0.7)); if (Math.random() < 0.3 + 0.35 * this.bold && this._flank(d)) return; this.ideal = clamp(d - rand(3, 9), 6, 20); if (since > 3 && this.bold > 0.45 && this._go(this.n.last.clone(), this.n.last, 60)) { this.mode = 'flank'; } }
  _flank(d) {
    const n = this.n; if (game.time < squad.flankT) return false; const a0 = Math.atan2(n.pos.x - n.last.x, n.pos.z - n.last.z); for (let i = 0; i < 6; i++) { const a = a0 + (Math.random() < 0.5 ? 1 : -1) * rand(1, 2.4), r = rand(6, 13), N = n.mgr.nav, x = n.last.x + Math.sin(a) * r, z = n.last.z + Math.cos(a) * r, j = N.index(x, z); if (j < 0 || !N._cell(j) || (N.good && !N.good[j])) continue; const p = N.point(j); if (!n.inZone(p, 2) || Math.abs(p.y - n.last.y) > 3) continue; if (this._go(p, p, d * 2.2 + 24)) { this.mode = 'flank'; this.spot = null; squad.flankT = game.time + rand(5, 9); return true; } } return false;
  }

  // ---- grenades
  _nade(since, d) {
    const n = this.n; if (!this.nades || game.time < squad.nadeT || d < 8 || d > 27 || n.reloadT > 0 || since > 9 || game.time - (n.lastHurt || -9) < 0.6 || !n.grounded || Math.random() > 0.3) return false; if (since < 1.6 && !(this.camp(n.last) > 7)) return false; for (const o of n.mgr.list) if (o !== n && !o.dead && !o.gone && flat(o.pos, n.last) < 5.5) return false;
    const from = v3(n.pos.x, n.pos.y + 1.85, n.pos.z), to = v3(n.last.x + rand(-1.3, 1.3), n.last.y + 0.1, n.last.z + rand(-1.3, 1.3)); for (const k of [1, 1.35]) { const tf = clamp(d / 11.5, 0.75, 1.7) * k, v = v3((to.x - from.x) / tf * 0.93, (to.y - from.y) / tf + 0.5 * FALL * tf, (to.z - from.z) / tf * 0.93); let ok = true; _a.copy(from); for (let i = 1; i <= 8 && ok; i++) { const t = tf * i / 9; _b.set(from.x + v.x * t, from.y + v.y * t - 0.5 * FALL * t * t, from.z + v.z * t); ok = game.phys.clear(_a, _b, GROUP.sight); _a.copy(_b); } if (!ok) continue;
      const obj = game.shop.pool.he.find(o => !o.visible); if (!obj) return false; obj.visible = true; obj.position.set(n.pos.x, n.pos.y - 5, n.pos.z); this.nades--; squad.nadeT = game.time + rand(10, 18); this.toss = { t: 0, v, obj, gone: false }; n.path = null; n.dash = false; n.act.g = null; n.lookPoint(to); game.audio?.play('release', { gain: 0.6, pos: n.pos, ref: 5, rate: 1.5 }); return true; } return false;
  }
  /** How long you have been sitting in the same place. */
  camp(p) { if (!this.sat || flat(this.sat, p) > 2.6) { this.sat = p.clone(); this.satT = game.time; } return game.time - this.satT; }
  /** Every step while the arm goes back and over. */
  step(dt) {
    const S = this.toss, n = this.n; if (!S) return; S.t += dt; if (n.rag || n.dead || n.gone) { if (!S.gone) { this._let(S, v3(rand(-1, 1), 1.5, rand(-1, 1)), 2.2); } this.toss = null; return; }
    if (!S.gone && S.t > 0.62) { this._let(S, S.v, 2.9); n.act.hand.L.fast = 1; game.audio?.play('swing', { gain: 0.6, pos: n.pos, ref: 4 }); n.rig.flinch(_a.set(0, 0, 1), 0.7); } if (S.t > 1.05) this.toss = null;
  }
  /** He is taken off the map with it still in his hand. */
  drop() { if (this.toss && !this.toss.gone) this.toss.obj.visible = false; this.toss = null; }
  _let(S, v, fuse) { S.gone = true; const h = S.obj, n = this.n, pos = S.seen ? h.position.clone() : v3(n.pos.x, n.pos.y + 1.8, n.pos.z); h.position.copy(pos); game.shop.live.push({ k: 'he', obj: h, pos, vel: v.clone(), t: fuse, spin: v3(rand(6, 12), rand(-4, 4), rand(-6, 6)), by: this.n }); }
}
