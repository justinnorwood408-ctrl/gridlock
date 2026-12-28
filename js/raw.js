// Raw mode: the game the way a camera on somebody's chest really films it. Heavy feet, a gun that leads and a camera that follows,
// a cheap chip behind a wide glass, bullets that hurt, and nothing on the screen that a camera would not see. All of its numbers are here.
import { game, settings, damp } from './core.js';

const $ = id => document.getElementById(id);
export const READY = false;     // not finished yet: no switch for it, and never on
/** Metres a second, and how fast you get there and stop again. */
export const FEET = { walk: 3.5, sprint: 6.9, crouch: 1.9, go: 17, run: 8.5, stop: 15, turn: 40 };
export const raw = {
  /** 0 to 1: how much of the picture is raw just now. Scenes are filmed with a better camera. */
  k: 0, shown: null, noteT: 0,
  get on() { return READY && !!settings.raw && settings.bodycam && !game.xr?.on; },
  /** A timed run keeps its quick feet, or its times would mean nothing. */
  get feet() { return this.on && !(game.trial?.on && game.trial.on.state !== 'done'); },
  /** How much more a bullet hurts: you, and the others. */
  get pain() { return !this.on ? 1 : game.story?.on || game.waves?.on ? 2.4 : 4.6; },
  get bite() { return this.on ? 1.55 : 1; },
  /** Speed over the ground: heavy to set off, quick to turn, a step or two to stop. */
  walk(p, wx, wz, dt) {
    const v = p.vel, s = Math.hypot(v.x, v.z), w = Math.hypot(wx, wz); let tx = 0, tz = 0, a = FEET.stop;
    if (w > 0.01) { const m = w > s ? Math.min(w, Math.max(s, 1.1) + (s > FEET.walk ? FEET.run : FEET.go) * dt) : Math.max(w, s - FEET.stop * dt); tx = wx / w * m; tz = wz / w * m; a = FEET.turn; }
    const dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz); a *= dt; if (d <= a) { v.x = tx; v.z = tz; } else { v.x += dx / d * a; v.z += dz / d * a; }
  },
  /** Once per picture. */
  frame(dt) {
    const on = this.on, film = game.cine?.on, want = on && !film ? 1 : 0; this.k = game.lens?.fresh ? want : damp(this.k, want, 5, dt);
    if (this.shown !== on) { this.shown = on; document.body.classList.toggle('raw', on); }
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) $('mag').classList.remove('on');
  },
  /** What you see when you look at the magazine: no number, only about how full it is. */
  look(w = game.weapon) {
    if (!this.on || !w || w.tool !== 0) return; const G = w.gun, n = w.ammo, f = game.opts.bottomless ? 1 : n / Math.max(1, G.mag);
    this.note(G.name, G.mag === 1 ? (n ? 'Loaded' : 'Empty') : n <= 0 ? 'Empty' : f >= 0.97 ? 'Full' : f > 0.7 ? 'Nearly full' : f > 0.56 ? 'More than half' : f > 0.42 ? 'About half' : f > 0.2 ? 'Less than half' : 'Nearly empty');
  },
  note(a, b, secs = 2.6) { const m = $('mag'); m.firstChild.textContent = a; m.lastChild.textContent = b; m.classList.add('on'); this.noteT = secs; },
};
