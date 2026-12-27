// How rattled you are. Bullets cracking past, blasts, getting hit and enemies close all push it up; it drains away once things go quiet.
// While it is up your hands shake, the edges of your sight close in, you breathe hard, you hear your heart, and your reloads get sloppy.
import { game, settings, clamp, damp, rand } from './core.js';

const $ = id => document.getElementById(id);

export class Stress {
  constructor() { this.v = 0; this.calm = 0; this.t = 0; this.tx = 0; this.ty = 0; this.el = $('stress'); this.shown = -1; this.beat = 0; }
  get on() { return settings.stress !== false && !game.xr?.on; }
  /** Something frightening happened: k is how much (0.1 a little, 0.5 a lot). */
  add(k) { if (!game.player || game.player.dead) return; this.v = Math.min(1.25, this.v + k); this.calm = 0; }
  /** A bullet went past you, d metres from your head. */
  near(d, at) {
    const k = clamp(1 - d / 2.6, 0, 1); if (k <= 0) return; this.add(0.07 + 0.22 * k);
    game.audio?.play('crackBy', { gain: 0.35 + 0.6 * k, rate: rand(0.9, 1.15), pos: at, ref: 2, wet: 0.06, gap: 0.03 }); game.player?.shake(0.05 + 0.12 * k);
  }
  /** Back to nothing: a new life, a new map. */
  reset() { this.v = 0; this.calm = 0; this.show(0); }
  show(k) { if (!this.el) return; const q = Math.round(k * 50) / 50; if (q === this.shown) return; this.shown = q; this.el.style.opacity = q; }
  frame(dt) {
    const p = game.player; if (!p || dt <= 0) return; this.t += dt;
    if (p.dead) { this.v = damp(this.v, 0, 2, dt); this.show(0); return; }
    // a floor it cannot drop below while there is danger around: enemies close by, or badly hurt
    let floor = p.health < 30 ? 0.35 : p.health < 55 ? 0.15 : 0;
    for (const n of game.npcs?.alive || []) if (n.team === 'hostile' && n.root) { const d = n.root.position.distanceTo(p.pos); if (d < 30) { floor = Math.max(floor, d < 12 ? 0.32 : 0.18); break; } }
    this.calm += dt; const drain = this.calm < 2.5 ? 0.02 : this.calm < 6 ? 0.09 : 0.18; this.v = Math.max(floor, this.v - drain * dt); if (this.v < floor) this.v = damp(this.v, floor, 1.2, dt);
    const s = this.on ? this.level : 0;
    // the hands: a slow wander and a fine tremor, worse the more rattled you are, steadied a little when you aim
    const ads = game.weapon?.ads || 0, a = s * s * (1 - 0.35 * ads), t = this.t;
    this.tx = (Math.sin(t * 1.7) * 0.6 + Math.sin(t * 2.9 + 1.3) * 0.4) * 0.0055 * a + Math.sin(t * 23 + Math.sin(t * 3)) * 0.0011 * a;
    this.ty = (Math.sin(t * 1.3 + 0.7) * 0.6 + Math.sin(t * 3.4) * 0.4) * 0.0065 * a + Math.sin(t * 19 + 2) * 0.0011 * a;
    // the edges close in, a little more on each heartbeat
    this.beat -= dt; let pulse = 0; const rate = 1 / (1.05 - 0.55 * s); if (s > 0.45 && this.beat <= 0) { this.beat = 1 / rate; game.audio?.play('heart', { gain: 0.2 + 0.45 * (s - 0.45), wet: 0 }); }
    if (s > 0.45) pulse = Math.max(0, 1 - (1 / rate - this.beat) * 6) * 0.12;
    this.show(clamp((s - 0.2) * 1.05 + pulse, 0, 0.85));
  }
  /** 0 calm to about 1 terrified. */
  get level() { return clamp(this.v, 0, 1); }
}
