// Bob: the only person on the map with something to say. Here is his look, his voice and his
// speech bubbles; ford.js holds the body both of them share, and calls think() below for what Bob does next.
import { THREE, game, settings, clamp, damp, rand, pick, v3, smoothstep, DEG } from './core.js';
import { cloneSkinned } from '../vendor/three.bundle.js';
import { fetchBytes } from './assets.js';
import { HAT, HERO, hatOf } from './wardrobe.js';
import { raw } from './raw.js';

const _a = v3(), _b = v3(), _d = v3(), _p = v3(), $ = id => document.getElementById(id);
export { HAT };

// ---------------------------------------------------------------- his look
/** Bob's own body: the second person in the file, on the same skeleton as Ford. */
export function bobModel(F) {
  const M = Object.create(F), mats = M.mats = {}; M.scene = F.bobScene; M.shadowOnly = null; M.scene.traverse(o => { if (o.isMesh) mats[o.material.name] = o.material; }); M.who = 'bob'; M.thin = null; M.hat = hatOf(HERO.hat); return M;
}
// ---------------------------------------------------------------- his voice
/** Recorded lines, spoken from where he stands. Each line is [text, seconds, mood, mp3, swears]. */
/** How scared each line sounds, in script order: he starts polite and ends up losing it. */
const LEVEL = { beg: [0, 1, 1, 2, 2, 1, 0, 0, 2], near: [1, 0, 2, 1, 2, 1], spared: [0, 0, 2, 2] };
export class Voice {
  constructor() { this.lines = {}; this.buf = {}; this.used = {}; this.talking = new Set(); this.put = []; this.box = $('talk'); }
  async load(on) { try { this.lines = JSON.parse(new TextDecoder().decode(await fetchBytes('assets/bob/voice.json', on))); } catch (e) { console.error(e); } }
  /** Get the sounds ready a few at a time once the browser lets the game play sound. */
  start() { const c = game.audio?.ctx; if (!c || this.started) return; this.started = true; const all = Object.keys(this.lines).flatMap(k => this.lines[k].map((l, i) => [k, i])); const next = async () => { const q = all.shift(); if (!q) return; await this._get(q[0], q[1]); setTimeout(next, 15); }; for (let i = 0; i < 2; i++) next(); }
  async _get(k, i) {
    const id = k + i; if (this.buf[id]) return this.buf[id]; const c = game.audio?.ctx, l = this.lines[k]?.[i]; if (!c || !l) return null;
    return (this.buf[id] = (async () => { try { const raw = atob(l[3]), b = new Uint8Array(raw.length); for (let j = 0; j < raw.length; j++) b[j] = raw.charCodeAt(j); const a = await c.decodeAudioData(b.buffer), d = a.getChannelData(0), s = Math.floor(a.sampleRate / 40), e = new Float32Array(Math.ceil(d.length / s)); for (let j = 0; j < e.length; j++) { let q = 0; for (let m = j * s; m < Math.min(d.length, j * s + s); m += 3) q += d[m] * d[m]; e[j] = Math.min(1, Math.sqrt(q / (s / 3)) * 3.4); } return (this.buf[id] = { a, e }); } catch { return null; } })());
  }
  /** n says something of kind k. now: cut off what he was saying. */
  say(n, k, now, lv) {
    if (n.gone || (n.said && !now) || !this.lines[k]) return false; const far = n.pos.distanceTo(game.player.pos); if (far > 45) return false; if (!now && this.talking.size >= 2) return false; const L = this.lines[k], ok = L.map((l, i) => i).filter(i => settings.swear || !L[i][4]), u = (this.used[k] ||= []); let c = ok.filter(i => !u.includes(i)); if (!c.length) { u.length = 0; c = ok; } if (!c.length) return false; const W = LEVEL[k]; if (W && lv != null) { const gap = i => Math.abs(W[i] - lv), tiers = [...new Set(ok.map(gap))].sort((a, b) => a - b), last = u[u.length - 1]; c = []; for (const g of tiers) { c = ok.filter(i => gap(i) === g && !u.includes(i)); if (c.length) break; } if (!c.length) { u.length = 0; c = ok.filter(i => gap(i) === tiers[0] && i !== last); if (!c.length) c = ok.filter(i => gap(i) === tiers[0]); } }
    const i = pick(c); u.push(i); if (u.length > ok.length * 0.7) u.shift(); this.hush(n); const l = L[i], S = n.said = { text: l[0], dur: l[1], t: 0, k, lv: lv || 0, el: this._bubble(l[0], l[2]) }; n.saidT = game.time; this.talking.add(n);
    const b = this.buf[k + i], go = B => { if (B && n.said === S && S.t < 0.4) { S.B = B; this._play(n, S); } }; b?.a ? go(b) : this._get(k, i).then(go); return true;
  }
  _play(n, S) {
    const A = game.audio, c = A?.ctx; if (!c || c.state !== 'running') return; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner ? c.createStereoPanner() : null, w = c.createGain(); s.buffer = S.B.a; s.playbackRate.value = S.rate = clamp(game.timeScale, 0.45, 1) * (1 + 0.035 * S.lv); f.type = 'lowpass'; g.gain.value = 0; w.gain.value = 0.2; s.connect(g); g.connect(f); const out = p ? (f.connect(p), p) : f; out.connect(A.master); out.connect(w); w.connect(A.send); S.s = s; S.g = g; S.f = f; S.p = p; this._place(n, S, true); s.start();
  }
  _place(n, S, now) {
    const p = game.player, h = n.head, dx = h.x - p.pos.x, dy = h.y - p.pos.y - 1.5, dz = h.z - p.pos.z, d = Math.hypot(dx, dy, dz), c = game.audio.ctx, t = c.currentTime, set = (q, v) => (now ? (q.value = v) : q.setTargetAtTime(v, t, 0.05)); set(S.g.gain, 1.25 * (1 + 0.08 * (S.lv || 0)) * 6 / (6 + d)); set(S.f.frequency, 900 + 15000 * Math.exp(-d / 26)); if (S.p) set(S.p.pan, d > 0.5 ? clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, -1, 1) * 0.8 * clamp(d / 3, 0, 1) : 0);
  }
  hush(n) { const S = n.said; if (!S) return; n.said = null; this.talking.delete(n); try { if (S.g) { S.g.gain.setTargetAtTime(0, game.audio.ctx.currentTime, 0.02); S.s.stop(game.audio.ctx.currentTime + 0.12); } } catch { /* already over */ } S.el?.remove(); }
  clear() { for (const n of [...this.talking]) this.hush(n); }
  _bubble(text, mood) { if (!this.box) return null; const e = document.createElement('p'), b = document.createElement('b'); b.textContent = 'Bob'; e.append(b, text); e.dataset.mood = mood; e.style.visibility = 'hidden'; this.box.append(e); return e; }     // seen as soon as frame() has put it in its place
  /** Once per picture: the mouth, the sound's place, and the bubble over his head. */
  frame(dt) {
    const eye = game.weapon?.through > 0.5; if (eye !== this.eye) { this.eye = eye; this.box?.classList.toggle('eye', eye); for (const n of this.talking) if (n.said) n.said.cls = null; }
    let low = 0; const put = this.put; put.length = 0; for (const n of [...this.talking]) {
      const S = n.said; if (!S || n.gone || n.disposed) { this.hush(n); continue; } S.t += dt; if (S.t > S.dur + 0.55) { this.hush(n); continue; }
      const e = S.B ? S.B.e[Math.floor(S.t * 40)] || 0 : S.t < S.dur ? 0.35 + 0.35 * Math.sin(S.t * 21) * Math.sin(S.t * 8.3) : 0; n.mouth = damp(n.mouth || 0, e, 26, dt); if (S.g) this._place(n, S);
      if (!S.el || game.xr?.on) continue; const cam = game.camera, h = _a.copy(n.head); h.y += n.rag ? 0.25 : 0.36; _d.copy(h).sub(cam.position); const d = _d.length(); _d.normalize(); const ahead = _d.dot(cam.getWorldDirection(_b)); let x = 0, y = 0, on = ahead > 0.25;
      if (on) { if (settings.bodycam) { const q = game.lens.place(_d, cam, _p); x = q.x; y = q.y; } else { _p.copy(h).project(cam); x = _p.x; y = _p.y; } on = Math.abs(x) < 0.94 && Math.abs(y) < 0.9 && !eye && !raw.on; }
      // measured once: a line does not change its size while it is said
      const kind = on ? 'over' : 'line'; if (S.cls !== kind) { S.el.className = S.cls = kind; S.w = S.el.offsetWidth; S.h = S.el.offsetHeight; S.up = null; }
      if (!on) { S.el.style.transform = `translate(-50%, ${-low}px)`; const no = (eye && low > 0) || (raw.on && (d > 26 || low > 40)); S.el.style.visibility = no ? 'hidden' : ''; if (no && raw.on) continue; low += S.h + 7; continue; }
      const sc = clamp(1.12 - d * 0.014, 0.74, 1.05), w = S.w * sc, tall = S.h * sc, X = clamp((x + 1) / 2 * innerWidth, S.w / 2 + 0.01 * innerWidth, 0.99 * innerWidth - S.w / 2), Y = clamp((1 - y) / 2, 0.12, 0.86) * innerHeight;
      // two people talking next to each other: whoever spoke up later goes above
      S.el.style.visibility = ''; let up = 0; for (const q of put) if (Math.abs(q[0] - X) < (q[2] + w) / 2 + 6 && Y - up > q[1] - q[3] - 12 && Y - up - tall < q[1] + 6) up = Y - q[1] + q[3] + 12; if (Y - up - tall < 6) up = 0;
      S.up = S.up == null ? up : damp(S.up, up, 12, dt); put.push([X, Y - S.up, w, tall]); S.el.style.transform = `translate(-50%, -100%) translate(${X.toFixed(1)}px, ${(Y - S.up).toFixed(1)}px) scale(${sc.toFixed(3)})`;
    }
  }
}

// ---------------------------------------------------------------- his mind
const armedPlayer = () => (game.xr?.on ? !!game.xr.arms.held : game.weapon.shown < 2) && !game.player.dead;
/** Is the player's gun pointing at him? */
function aimedAt(n, d) { if (!armedPlayer() || d > 38) return false; _d.set(0, 0, -1).applyQuaternion(game.player.aimQ); _b.copy(n.chest).sub(game.player.eyePos(_p)).normalize(); return _d.dot(_b) > Math.cos(Math.atan(0.7 / Math.max(d, 0.5)) + 3 * DEG); }
export const bob = {
  born(n) { n.isBob = true; n.mode = n.kind === 'fight' ? 'fight' : 'calm'; n.nerve = n.kind === 'beg' ? 0 : rand(0.16, 0.42); n.begT = 0; n.lines = 0; n.awayT = 0; n.mouth = 0; n.kneel = 0; n.greetT = -99; n.talkT = game.time + rand(4, 14); n.fists = false; n.punchT = 0; if (n.mode !== 'fight') { n.team = 'neutral'; n.armed = false; } },
  /** Enough: he pulls his own gun, or swings his fists. */
  snap(n, why = 'snap') {
    if (n.dead || n.mode === 'fight' || n.kind === 'beg') return; n.mode = 'fight'; n.team = 'hostile'; n.fists = why !== 'gun' && Math.random() < 0.22; n.armed = !n.fists; n.begging = 0; n.path = null; n.state = 'hunt'; n.stateT = 9; n.target = game.player; n.aware = 0.2; n.seenT = game.time; n.last.copy(game.player.pos); n.drawT = 0.9; n.rig.gunRoot.visible = n.armed && !n.rag; if (n.armed) { n.rig.setGun(n.gunId); game.audio?.play('rack', { gain: 0.6, pos: n.pos, ref: 4 }); } n.markUp?.(); game.voice.say(n, 'snap', true);
  },
  /** He throws the gun away and gives up. */
  quit(n) { if (n.rag || n.dead) return; if (n.armed) n.dropGun(); n.armed = false; n.fists = false; n.team = 'neutral'; n.mode = 'beg'; n.quitOnce = true; n.target = null; n.aim = 0; n.state = 'idle'; n.path = null; n.begT = game.time; n.lines = 0; n.nerve = 0; n.markUp?.(); game.voice.say(n, 'beg', true); },
  scare(n, line, now) { if (n.dead || n.mode === 'fight') return; if (n.mode !== 'beg') { n.mode = 'beg'; n.begT = game.time; n.lines = 0; n.path = null; n.state = 'idle'; n.wish.set(0, 0, 0); } n.awayT = 0; if (line) { if (game.voice.say(n, line, now, n.panic || 0)) n.lines++; } },
  run(n, from) { n.mode = 'run'; n.begging = 0; n.state = 'flee'; n.fear = rand(6, 9); n.stateT = 0; n.path = null; n.danger = (n.danger || v3()).copy(from); game.voice.say(n, 'run'); },
  alarm(n, by, where, sure) {
    if (n.dead || n.hostage) return; if (n.mode === 'fight') return true; const pl = game.player, near = n.pos.distanceTo(pl.pos);
    if (sure) { if (by === pl && Math.random() < n.nerve * 1.3) { bob.snap(n); return; } bob.scare(n, 'hurt', true); return; }
    if (n.mode === 'beg') { if (near < 26 && Math.random() < 0.55) game.voice.say(n, 'near', false, Math.max(n.panic || 0, near < 6 ? 2 : 1)); return; } if (n.mode === 'run') { n.fear = Math.max(n.fear, 5); return; } if (near < 13 && n.canSee(pl, true) && Math.random() < 0.6) bob.scare(n, 'beg'); else bob.run(n, where);
  },
  /** Somebody died within sight. */
  witness(n, dead) { if (n.dead || n.hostage || n === dead || n.pos.distanceTo(dead.pos) > 20 || Math.random() < 0.45) return; if (n.mode === 'fight') { if (dead.isBob) game.voice.say(n, 'bobdead'); return; } if (dead.isBob && Math.random() < n.nerve) { bob.snap(n); return; } n.act.shock(); n.lookPoint(dead.pos); n.act.lookT = game.time + 2; if (game.voice.say(n, dead.isBob ? 'bobdead' : 'witness') && n.mode === 'calm') { n.mode = 'beg'; n.begT = game.time; n.lines = 0; n.path = null; n.wish.set(0, 0, 0); } },
  /** Seven times a second. Returns true when the shared soldier brain should take over. */
  think(n, dt, pl) {
    const d = n.pos.distanceTo(pl.pos), V = game.voice; n.begging = 0; if (n.hostage) { game.raid?.held(n, d, pl); return false; } if (game.opts.aiFrozen) { n.wish.set(0, 0, 0); n.path = null; return false; }
    if (n.mode === 'fight') {
      if (pl.dead && n.target === pl && game.time - (n.wonT || -9) > 6) { n.wonT = game.time; V.say(n, 'won'); } if (n.sees && n.state === 'fight' && game.time > n.talkT) { n.talkT = game.time + rand(5, 11); V.say(n, n.fists ? 'punch' : 'fight'); } if (n.state === 'hunt' && n.was === 'fight') V.say(n, 'lost'); n.was = n.state;
      if (!n.wave && !n.raid && !n.quitOnce && n.health < n.maxHealth * 0.34 && n.health > 0 && !n.rag) { n.quitOnce = true; if (Math.random() < 0.5) { bob.quit(n); return false; } } if (n.fists) { bob.brawl(n, d, pl); return false; } return true;
    }
    const seen = d < 40 && n.canSee(pl, n.mode === 'beg' || d < 10), aimed = seen && aimedAt(n, d);
    if (n.mode === 'calm') {
      if (aimed && d < 22) { n.threat = (n.threat || 0) + dt; if (n.threat > (d < 6 ? 0.3 : 0.7)) { n.threat = 0; if (d > 14 && Math.random() < 0.35) bob.run(n, pl.pos); else bob.scare(n, 'beg', true); return false; } } else n.threat = 0;
      if (seen && d < 8 && !pl.dead && game.time - n.greetT > 40) { n.greetT = game.time; n.waveT = game.time; n.stateT = Math.max(n.stateT, 3); if (n.state === 'walk') { n.state = 'idle'; n.path = null; } V.say(n, 'greet'); n.talkT = game.time + rand(12, 26); } else if (game.time > n.talkT && !n.hero) { n.talkT = game.time + rand(16, 40); if (d < 22) V.say(n, 'mutter'); } n._civ(dt, pl); return false;
    }
    if (n.mode === 'run') { n._civ(dt, pl); if (n.fear <= 0 || n.state === 'idle') { n.mode = 'calm'; n.state = 'idle'; n.stateT = rand(1, 3); } else if (d < 7 && aimed) bob.scare(n, 'beg', true); return false; }
    // begging: face the gun, hands up, and after a while on his knees
    n.begging = 1; if (aimed) n.aimT = (n.aimT || 0) + dt * (d < 3 ? 1.6 : d < 8 ? 1.25 : 1); else n.aimT = Math.max(0, (n.aimT || 0) - dt * 0.6); n.panic = n.aimT < 3.5 ? 0 : n.aimT < 9 ? 1 : 2; n.wish.set(0, 0, 0); n.path = null; n.lookPoint(pl.eyePos(_a)); n.face = Math.atan2(pl.pos.x - n.pos.x, pl.pos.z - n.pos.z); if (game.time - n.begT > (aimed && d < 3 ? 1.2 : 3.2 + (n.id % 5) * 0.8)) n.kneeling = true; if (d < 2 && !n.kneeling && !pl.dead) n.wish.set(n.pos.x - pl.pos.x, 0, n.pos.z - pl.pos.z).normalize().multiplyScalar(1.1);
    if (pl.dead) { bob.calm(n); return false; } if (aimed && !n.said && game.time - (n.saidT || -9) > (n.saidGap ||= rand(3.4, 5.6) * (1 - 0.17 * n.panic))) { n.saidGap = 0; if (V.say(n, 'beg', false, n.panic)) n.lines++; if (n.lines >= 3 && Math.random() < n.nerve) { bob.snap(n); return false; } }
    n.most = Math.max(n.most || 0, n.aimT); if (aimed) n.awayT = 0; else { n.awayT += dt; if (n.awayT > 1 && n.awayT < 2.6 && n.nerve && d < 12 && !n.tried && n.lines > 0) { n.tried = true; if (Math.random() < n.nerve) { bob.snap(n, 'gun'); return false; } } if (n.awayT > 3.4) { if ((n.most || 0) > 1.5) V.say(n, 'spared', true, n.most > 9 ? 2 : 0); n.most = 0; n.aimT = 0; n.tried = false; bob.calm(n, pl.pos); } } return false;
  },
  /** Up again and off, away from you. */
  calm(n, from) { n.mode = 'calm'; n.kneeling = false; n.state = 'idle'; n.stateT = 1.6; n.greetT = game.time; n.talkT = game.time + rand(14, 30); if (from) { let best = null, bs = -1; for (let i = 0; i < 6; i++) { const p = game.npcs.nav.random(n.pos.x, n.pos.z, 20); if (p && p.distanceTo(from) > bs) { bs = p.distanceTo(from); best = p; } } if (best && n.goTo(best, 2)) { n.state = 'walk'; n.stateT = 14; } } },
  /** No gun: run up and swing. */
  brawl(n, d, pl) { n.target = pl.dead || game.opts.ignorePlayer || game.trial?.on ? null : pl; if (!n.target) { n.wish.set(0, 0, 0); n.path = null; n.state = 'idle'; return; } n.state = 'fight'; n.sees = n.canSee(pl, true) > 0; n.seenT = game.time; if (d > 1.25) { if (!n.path || n.goal.distanceTo(pl.pos) > 1.2) n.goTo(pl.pos.clone(), 4.9); } else { n.path = null; n.wish.set(0, 0, 0); if (n.punchT <= 0 && !n.rag && n.up <= 0) { n.punchT = 0.75; n.swing = 1 - (n.swing || 0); n.landed = false; game.audio?.play('swing', { gain: 0.5, pos: n.pos, ref: 3 }); } } },
  step(n, dt) {
    if (n.punchT > 0) { n.punchT -= dt; if (!n.landed && n.punchT < 0.5) { n.landed = true; const p = game.player; if (n.pos.distanceTo(p.pos) < 1.7 && !p.dead) { p.damage(rand(9, 14), n.pos, 'melee'); p.impulse(_a.copy(p.pos).sub(n.pos).setY(0).normalize().multiplyScalar(2.6)); game.audio?.play('smack', { gain: 0.8 }); } } } if (n.drawT > 0) n.drawT -= dt; if (n.mode !== 'beg') n.kneeling = false;
    if (n.mode === 'fight' && n.reloadT > 2.2 && !n.told) { n.told = true; if (Math.random() < 0.6) game.voice.say(n, 'reload'); } else if (n.reloadT <= 0) n.told = false;
  },
  hurt(n) { if (n.mode === 'fight' && !n.dead && game.time - (n.owT || -9) > 2.5) { n.owT = game.time; game.voice.say(n, 'fhurt', true); } },
  died(n, o) { game.voice.hush(n); if (n.hat) n.hat.visible = !n.cut.has('burst') && !n.cut.has(1) && n.hat.visible; if (o.part !== 'head' && o.kind !== 'blast' && Math.random() < 0.55) setTimeout(() => { if (!n.gone && !n.cut.has(1) && !n.cut.has('burst')) game.voice.say(n, 'dying', true); }, 350); },
};
