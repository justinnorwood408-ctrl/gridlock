// Raids: a house with gunmen in it and somebody who needs help. Go in, stop them, hurt nobody else and stay alive. You have one life,
// and nobody stands in the same place twice.
import { game, settings, saveSettings, v3, clamp, rand } from './core.js';
import { map } from './world.js';
import { GROUP } from './physics.js';

/** The houses. zone: from left and up to right and down on the map; n: gunmen; h: hostages; open: not only indoors. */
export const RAIDS = {
  grid: [{ name: 'The house by the range', zone: [20, -16, 42, 8], n: 5, h: 2 }, { name: 'The north house', zone: [-12, -110, 12, -86], n: 6, h: 2 }],
  city: [{ name: 'Numbers 12 and 14', zone: [10.7, -2.9, 18.7, 8.5], n: 4, h: 1 }, { name: 'The building site', zone: [40.3, -41.1, 51.8, -33], n: 4, h: 2 }, { name: 'The terrace', zone: [-53.9, -29.7, -30.9, -21.7], n: 6, h: 2 }, { name: 'The end of the street', zone: [-18.7, 40.3, -10.7, 51.7], n: 4, h: 1 }],
  town: [{ name: 'The town hall', zone: [-4, -19.6, 13, -11.1], n: 5, h: 2 }, { name: 'The church', zone: [-11, -50.1, -2, -40.5], n: 4, h: 2 }, { name: 'The west houses', zone: [-21.6, -10.6, -13.4, 2.6], n: 4, h: 1 }],
  forest: [{ name: 'The cabin', zone: [17.1, -23.3, 25.7, -15.3], n: 4, h: 1 }, { name: 'The barn', zone: [31, 16.2, 41.8, 23.2], n: 4, h: 1 }],
  soviet: [{ name: 'The shop', zone: [-47.9, -20.6, -39.6, -7.3], n: 5, h: 2 }, { name: 'The flats', zone: [-19.6, -56.1, -5.3, -45.9], n: 5, h: 2 }, { name: 'The unfinished block', zone: [42.2, -35.8, 55.8, -12.2], n: 6, h: 2 }],
  trench: [{ name: 'The far trench', zone: [-6, -54, 14, -34], n: 6, h: 1, open: true }, { name: 'The west dugouts', zone: [-48, -10, -34, 2], n: 5, h: 1, open: true }],
};
const $ = id => document.getElementById(id), time = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const len = P => { let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); return l; }, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Raid {
  constructor() { this.on = null; this.turn = {}; this.people = []; this.noteT = 0; }
  get here() { return RAIDS[map.id] || null; }
  /** Have you finished a house on this map? */
  get done() { const B = settings.raids || {}; return !!this.here?.some((R, i) => B[map.id + i]); }
  /** What the phone says about it. */
  note() { const L = this.here, B = settings.raids || {}; if (!L) return 'There is no house to raid on this map.'; const done = L.map((R, i) => (B[map.id + i] ? `${R.name}: ${time(B[map.id + i])}` : null)).filter(Boolean); return done.length ? done.join('. ') + '.' : 'A house, gunmen, a hostage or two, and one life.'; }
  /** Every place inside the house where somebody can stand and that can be walked to. */
  _spots(R) {
    const N = game.npcs.nav, [x0, z0, x1, z1] = R.zone, C = map.cell || 1, out = [], rooms = (map.indoor || []).filter(q => q.x1 > x0 && q.x0 < x1 && q.z1 > z0 && q.z0 < z1); for (let z = z0 + 0.5; z < z1 - 0.4; z += C) for (let x = x0 + 0.5; x < x1 - 0.4; x += C) {
      const i = N.index(x, z); if (i < 0 || !N._cell(i) || (N.good && !N.good[i])) continue; const p = N.point(i); if (p.x < x0 + 0.4 || p.x > x1 - 0.4 || p.z < z0 + 0.4 || p.z > z1 - 0.4) continue; if (!R.open && !rooms.some(q => p.x > q.x0 + 0.3 && p.x < q.x1 - 0.3 && p.z > q.z0 + 0.3 && p.z < q.z1 - 0.3)) continue; out.push(p); }
    for (let i = out.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [out[i], out[j]] = [out[j], out[i]]; } return out;
  }
  /** Where you could start: outside, some way off, with an easy walk to the door; the best few. */
  _from(R, goal) {
    const N = game.npcs.nav, [x0, z0, x1, z1] = R.zone, C = map.cell || 1, far = p => Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(z0 - p.z, 0, p.z - z1)), all = []; for (let z = z0 - 19; z <= z1 + 19; z += C * 2) for (let x = x0 - 19; x <= x1 + 19; x += C * 2) { const i = N.index(x, z); if (i < 0 || (N.good && !N.good[i]) || !N._cell(i)) continue; const p = N.point(i), d = far(p); if (d > 9.5 && d < 18 && !(map.indoor || []).some(q => p.x > q.x0 - 0.5 && p.x < q.x1 + 0.5 && p.z > q.z0 - 0.5 && p.z < q.z1 + 0.5)) all.push(p); }
    const good = []; for (let k = 0; k < 40 && all.length && good.length < 9; k++) { const p = all.splice((Math.random() * all.length) | 0, 1)[0], P = N.path(p, goal); if (!P?.length || !N.reached) continue; const l = len([p, ...P]), s = Math.abs(l - 21) + Math.abs(p.y - goal.y) * 2; if (s < 60) good.push({ p, P, l, s }); } return good.sort((a, b) => a.s - b.s).slice(0, 6);
  }
  /** Begin. i: which house, or the next one. Everybody else is gone from the map by now. */
  start(i) {
    const L = this.here; if (!L) return false; const k = (i ?? this.turn[map.id] ?? 0) % L.length, R = L[k]; this.turn[map.id] = k + 1; const S = this._spots(R); if (S.length < 6) return false; const N = game.npcs.nav, [x0, z0, x1, z1] = R.zone, zone = { x0, z0, x1, z1 }; let ways = []; for (let t = 0; t < 3 && !ways.length; t++) ways = this._from(R, S[t]); if (!ways.length) return false; let from = ways[0];
    // hostages as far in as they can be, gunmen spread over the rooms, one of them always close to a hostage
    const deep = S.slice(0, 26).map(p => [p, (() => { const P = N.path(from.p, p); return P?.length && N.reached ? len([from.p, ...P]) : -1; })()]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1]), H = []; for (const [p] of deep) if (H.length < R.h && H.every(q => flat(p, q) > 2.6)) H.push(p); const G = []; for (const min of [3.4, 2.5, 1.7]) for (const p of S) if (G.length < R.n && H.every(q => flat(p, q) > 1.5) && G.every(q => flat(p, q) > min) && !G.includes(p)) G.push(p);
    // and you where as few of them as possible can see you
    { let bs = 1e9; for (const w of ways) { const e = v3(w.p.x, w.p.y + 1.6, w.p.z); let s = w.s; for (const p of G) if (game.phys.clear(e, v3(p.x, p.y + 1.5, p.z), GROUP.sight)) s += 8; if (s < bs) { bs = s; from = w; } } }
    this.people = []; this.zone = zone; this.on = { R, k, state: 'wait', t: 0, n: G.length, h: H.length, free: 0, from: from.p.clone(), last: '' }; const door = from.P.find(p => p.x > x0 - 1 && p.x < x1 + 1 && p.z > z0 - 1 && p.z < z1 + 1) || from.P[from.P.length - 1]; game.npcs.max = Math.max(game.npcs.max, G.length + H.length + 4);
    G.forEach((p, j) => { const look = j % 2 ? rand(6.28) : Math.atan2(door.x - p.x, door.z - p.z), n = game.npcs.spawn('fight', p, look, { force: true, quiet: true, set: { zone, raid: 1 } }); if (!n) return; n.health = n.maxHealth = 80; if (Math.random() < 0.22) n.arm(80, Math.random() < 0.6); n.stateT = rand(1, 7); n.free?.(); if (game.npcs.real) n.settle(); this.people.push(n); });
    for (const p of H) { const n = game.npcs.spawn('beg', p, Math.atan2(door.x - p.x, door.z - p.z), { force: true, quiet: true, set: { zone, raid: 1, hostage: 1 } }); if (!n) continue; n.mode = 'beg'; n.kneeling = true; n.callT = game.time + rand(3, 9); n.free?.(); if (game.npcs.real) n.settle(); this.people.push(n); }
    const P = game.player, a = { x: clamp(from.p.x, x0, x1) * 0.4 + door.x * 0.6, z: clamp(from.p.z, z0, z1) * 0.4 + door.z * 0.6 }; P.teleport(from.p.clone().setY(from.p.y + 0.03), Math.atan2(-(a.x - from.p.x), -(a.z - from.p.z))); P.pitch = 0; P.health = P.maxHealth; game.lens.fresh = true; document.body.classList.add('raid');
    game.ui.banner(R.name, `${many(G.length, 'gunman', 'gunmen')}, ${many(H.length, 'hostage', 'hostages')}`); this.soon = [2.9, 'Go in when you are ready', 7]; return true;
  }
  /** Forget it. The people it brought go too. */
  stop() { this.soon = null; if (!this.on) return; this.on = null; for (const n of this.people) if (!n.gone && !n.disposed) n.remove?.(); this.people = []; document.body.classList.remove('raid'); $('goal').hidden = true; $('goal').style.opacity = ''; game.goal = null; }
  say(text, secs = 4.5) { this.soon = null; this.text = text; this.noteT = secs; $('goal').firstElementChild.textContent = 'Raid'; $('goalt').textContent = text; $('goal').hidden = false; $('goal').style.opacity = 1; game.goal = { label: 'Raid', text }; }
  /** Somebody died. */
  dead(n, o) {
    const S = this.on; if (!S || !n.raid || S.state === 'over') return; if (n.hostage) return this._over(false, o?.by === game.player ? 'You hit a hostage' : 'A hostage died'); S.n--; this._count();
  }
  _count() { const S = this.on, left = S.h - S.free; if (S.n > 0) this.say(S.n === 1 ? 'One gunman left' : `${S.n} gunmen left`); else if (left > 0) this.say(left === 1 ? (S.h > 1 ? 'All quiet. Free the last hostage' : 'All quiet. Free the hostage') : 'All quiet. Free the hostages', 9); else this._over(true); }
  fell() { if (this.on && this.on.state !== 'over') this._over(false, 'You are down'); }
  _over(won, why) {
    const S = this.on; S.state = 'over'; S.won = won; S.endT = 0; if (!won) { if (!game.player.dead) game.ui.banner('Raid failed', why); this.say(why, 6); game.audio?.play('low', { gain: 0.5, rate: 0.8 }); this.next = S.k; return; }
    const id = map.id + S.k, B = settings.raids ||= {}, was = B[id], best = !was || S.t < was; if (best) { B[id] = Math.round(S.t * 10) / 10; saveSettings(); } const pay = 700 + S.R.n * 150 + S.h * 200; game.shop.earn(pay); game.ui.banner('House is clear', `${time(S.t)}${was ? (best ? `. Your best so far, it was ${time(was)}` : `. Your best is ${time(was)}`) : ''}`); this.say(`Everybody is safe. +$${pay.toLocaleString('en')}`, 7); game.audio?.play('chime', { gain: 0.5 }); this.next = S.k + 1; if (game.xr?.on) game.ui.toast('Next house: open the menu, Raid'); else if (document.body.classList.contains('touch')) game.ui.toast('More, Raid: next house. More, Respawn: open map'); else game.ui.hint('<kbd>U</kbd> next house <kbd>K</kbd> back to the open map', 14);
  }
  /** Seven times a second for a hostage: on their knees until you get to them. */
  held(n, d, pl) {
    n.wish.set(0, 0, 0); n.path = null; n.mode = n.hostage === 1 ? 'beg' : 'calm'; n.begging = n.hostage === 1 ? 1 : 0; n.kneeling = n.hostage === 1; n.lookPoint(pl.eyePos(v3())); if (n.hostage !== 1) { n.face = Math.atan2(pl.pos.x - n.pos.x, pl.pos.z - n.pos.z); return; }
    const S = this.on; if (d < 14 && game.time > n.callT && !pl.dead) { n.callT = game.time + rand(8, 15); game.voice.say(n, 'near', false, 1); } if (S && S.state !== 'over' && d < 2.1 && Math.abs(n.pos.y - pl.pos.y) < 1.4 && !pl.dead && n.canSee(pl, true)) { n.hostage = 2; S.free++; game.voice.say(n, 'spared', true); game.audio?.play('select', { gain: 0.35 }); if (S.n > 0) this.say(S.free < S.h ? 'One hostage is free' : 'The hostages are free. Stop the rest'); else this._count(); }
  }
  step(dt) { const S = this.on; if (!S) return; const P = game.player; if (S.state === 'wait' && (flat(P.pos, S.from) > 1.2 || game.weapon.lastShot > game.time - 0.3)) S.state = 'on'; if (S.state === 'on') S.t += dt; else if (S.state === 'over') S.endT += dt; }
  frame(dt) { if (this.soon && this.on && (this.soon[0] -= dt) <= 0) this.say(this.soon[1], this.soon[2]); if (this.noteT > 0 && (this.noteT -= dt) <= 0.6) $('goal').style.opacity = clamp(this.noteT / 0.6, 0, 1); }
}
