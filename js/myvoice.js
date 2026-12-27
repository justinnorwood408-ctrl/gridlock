// Your own voice, recorded for this game: grunts when something hits you or when you heave yourself up, and what you mutter when a gun will not load.
// You have one mouth: a cry cuts off a sentence. Your breathing is not heard; it only moves your chest, and the camera on it.
import { game, clamp, damp, rand, pick } from './core.js';

const WORK = 1, LINE = 2, PAIN = 3, DEATH = 4;
// what -> [sounds, chance, seconds since you last said something]
const LINES = { jam: [['myJam'], 0.8, 7], hurry: [['myHurry', 'myCome', 'myCome'], 0.45, 15], load: [['myReload', 'myHurry', 'myCome'], 0.6, 12] };
const clock = () => game.audio?.ctx?.currentTime ?? 0;

export class MyVoice {
  constructor() { this.now = null; this.reset(); }
  /** A new life or a new map: calm, and quiet. */
  reset() { this.hush(); this.ex = 0; this.u = 0; this.len = 2; this.chest = -1; this.deep = 1; this.rank = this.till = 0; this.hurtT = this.lineT = this.workT = -99; }
  get talking() { return clock() < this.till; }
  /** Whatever comes out of your mouth now stops. */
  hush() { const s = this.now, c = game.audio?.ctx; this.now = null; if (!s || !c || !this.talking) return; this.till = 0; try { s.g.gain.setTargetAtTime(0, c.currentTime, 0.015); s.stop(c.currentTime + 0.09); } catch { /* already over */ } }
  /** Say something, unless something more important is being said. Returns how many seconds it lasts. */
  say(name, rank, gain, rate = rand(0.96, 1.04)) {
    if (this.talking && (rank < this.rank || (rank === this.rank && rank !== PAIN))) return 0; this.hush(); const s = game.audio?.play(name, { gain, rate, wet: 0.025, pure: true }); if (!s) return 0;
    const l = s.buffer.duration / rate; this.now = s; this.rank = rank; this.till = clock() + l; return l;
  }
  /** Something hit you: n is how hard. */
  hurt(n = 12, kind = 'bullet') {
    const t = clock(), h = game.player.health; if (kind !== 'fire') game.audio?.play('body', { gain: 0.45, gap: 0.07, wet: 0.03 }); if (t - this.hurtT < (n > 26 ? 0.2 : kind === 'fire' ? 1.1 : 0.7)) return; this.hurtT = t;
    const name = n > 26 || h < 20 ? 'myHurt2' : n < 8 ? 'myOof' : 'myHurt'; this.say(name, PAIN, name === 'myOof' ? 0.75 : 0.85);
  }
  die() { this.say('myDie', DEATH, 0.9); }
  /** Pulling yourself up, landing hard, a kick, a throw: k is how heavy it was. */
  work(k = 1, chance = 0.6) { const t = clock(); if (game.player.dead || t - this.workT < 1.1 || Math.random() > chance * 0.6) return; if (this.say('myOof', WORK, 0.14 + 0.36 * Math.min(k, 1.6), rand(0.93, 1.07))) this.workT = t; }
  /** 'jam': the magazine will not go in. 'hurry': loading with somebody after you. 'load': the same with an empty gun. */
  line(what) { const [names, chance, gap] = LINES[what], t = clock(); if (game.player.dead || t - this.lineT < gap || Math.random() > chance) return; if (this.say(pick(names), LINE, 0.8, rand(0.98, 1.02))) this.lineT = t; }

  /** Once a picture. ex: how hard you are breathing, 0 to 1. chest: -1 empty to 1 full. */
  frame(dt) {
    if (dt <= 0) return; const p = game.player, st = game.stress?.on ? game.stress.level : 0; this.ex = damp(this.ex, p.dead ? 0 : p.sprinting ? 1 : Math.max(clamp(1 - p.health / 60, 0, 0.7), st * 0.8), p.sprinting ? 0.22 : 0.13, dt);
    this.len = 0.5 / (0.24 + this.ex * 0.58); this.u += dt / this.len; const k = Math.floor(this.u); this.deep = damp(this.deep, clamp(this.len / 0.7, 0.4, 1), 4, dt); this.chest = (k % 2 ? 1 : -1) * Math.cos(Math.PI * (this.u - k));
  }
}
