// The guns' sounds are made here from noise and sine waves. Everything else (steps, hits, blasts, wind, birds, your own voice) is a recording from assets/sounds.
import { game, settings, clamp, rand, pick, lerp } from './core.js';
import { fetchBytes } from './assets.js';
import { map } from './world.js';
import { GROUP } from './physics.js';
import { stepSound } from './stuff.js';

const TAU = Math.PI * 2;
const lowpass = (sr, f) => { let y = 0, a = 1 - Math.exp(-TAU * f / sr); return Object.assign(x => (y += a * (x - y)), { set: nf => { a = 1 - Math.exp(-TAU * nf / sr); } }); };
const highpass = (sr, f) => { const l = lowpass(sr, f); return x => x - l(x); };
const bandpass = (sr, f, q) => { const w = TAU * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
const nz = () => Math.random() * 2 - 1;
const DOWN = { x: 0, y: -1, z: 0 }, AIR = { grid: 'airGrid', town: 'airTown', city: 'airCity', forest: 'airForest', soviet: 'airForest', trench: 'airForest' };
/** What a loose thing is made of, by ear. */
const STUFF = { crate: 'wood', box: 'wood', plank: 'plank', beam: 'plank', domino: 'plank', barrel: 'drum', boom: 'drum', pad: 'drum', gong: 'gong', wedge: 'block', barrier: 'block' };
/** The air at night, running in a circle: a little wind, and on summer maps crickets, some close, most far off. */
const nightAir = (sr, secs, crickets) => {
  const N = Math.round(sr * secs), F = Math.round(sr * 1.4), out = new Float32Array(N), a = lowpass(sr, 330), b = lowpass(sr, 1100), bed = new Float32Array(N + F); for (let i = 0; i < N + F; i++) { const n = nz(); bed[i] = a(n) * 1.25 + b(n) * 0.11; }
  for (let i = 0; i < N; i++) { const t = i / N * TAU, w = 0.62 + 0.2 * Math.sin(t * 2 + 1) + 0.18 * Math.sin(t * 5 + 2.3), k = i / F; out[i] = (k < 1 ? bed[i] * Math.sqrt(k) + bed[N + i] * Math.sqrt(1 - k) : bed[i]) * w * 0.5; }
  for (let q = 0; q < crickets; q++) { const near = q < 2, f = rand(3900, 5300), g = near ? rand(0.05, 0.075) : rand(0.008, 0.026), n = Math.round(secs * (near ? rand(1.5, 2.2) : rand(1.7, 3.2))), P = secs / n, off = Math.random(), pulses = 3 + (q % 3), len = Math.round(sr * 0.019), rest = rand(0.029, 0.037), quiet = near ? [Math.random() * n | 0, n * 0.3 | 0] : [0, 0];
    for (let c = 0; c < n; c++) { if (near && (c - quiet[0] + n) % n < quiet[1]) continue; for (let p = 0; p < pulses; p++) { const s0 = Math.round(((c + off) * P + p * rest) * sr), v = g * (0.7 + 0.3 * p / pulses) * rand(0.85, 1); for (let s = 0; s < len; s++) { const e = Math.sin(Math.PI * s / len); out[(s0 + s) % N] += v * e * e * Math.sin(TAU * f * (s / sr) * (1 + 0.004 * p)); } } } }
  return (t, i) => out[i % N];
};
const hit = (t, at, d) => (t < at ? 0 : Math.exp(-(t - at) / d));     // a decay that starts at `at`

/** name -> [variants, seconds, (sampleRate) => (t, i) => sample] */
export const RECIPES = {
  airNight: [1, 11, sr => nightAir(sr, 11, 9)], airDark: [1, 9, sr => nightAir(sr, 9, 0)],
  // a tawny owl somewhere in the dark: one long call, a pause, and the trembling one
  owl: [2, 3.5, sr => { const b = bandpass(sr, 420, 5), k = rand(0.94, 1.06), N = [[0, 0.75, 392, 372, 1], [1.75, 0.13, 380, 385, 0.55], [2.02, 1.25, 372, 388, 1]]; let ph = 0; return t => { let e = 0, f = 380; for (const [at, d, f0, f1, g] of N) if (t > at && t < at + d) { const u = (t - at) / d; e = g * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.55); f = lerp(f0, f1, u); if (at > 2) e *= 0.72 + 0.28 * Math.sin(TAU * 13 * (t - at)) * clamp((0.75 - u) * 4, 0, 1); } ph += TAU * f * k / sr; return (Math.sin(ph) * 0.85 + Math.sin(ph * 2) * 0.1 + b(nz()) * 0.5) * e * 0.5; }; }],
  shot: [4, 0.5, sr => { const h = highpass(sr, 1900), b1 = lowpass(sr, 1500), b2 = lowpass(sr, 1500), p = lowpass(sr, 210), tl = lowpass(sr, 720), m = [2350, 3720, 5180].map(f => f * rand(0.96, 1.04)), k = rand(0.92, 1.08); let ph = 0; return t => { const n = nz(); ph += TAU * (50 + 145 * Math.exp(-t / 0.017)) * k / sr; const mech = m.reduce((s, f, j) => s + Math.sin(TAU * f * t) * hit(t, 0.011 + j * 0.004, 0.009), 0) * 0.09; return Math.tanh((h(n) * Math.exp(-t / 0.0038) * 1.5 + b2(b1(n)) * Math.exp(-t / 0.042) * 3 + Math.sin(ph) * Math.exp(-t / 0.07) * 1.15 + p(n) * Math.exp(-t / 0.085) * 4.2 + tl(n) * Math.exp(-t / 0.17) * 0.5 + mech) * 1.25) * 0.86; }; }],
  heavy: [3, 0.9, sr => { const h = highpass(sr, 1500), b1 = lowpass(sr, 1900), b2 = lowpass(sr, 1300), p = lowpass(sr, 160), tl = lowpass(sr, 520); let ph = 0; return t => { const n = nz(); ph += TAU * (38 + 120 * Math.exp(-t / 0.026)) / sr; return Math.tanh((h(n) * Math.exp(-t / 0.005) * 1.8 + b2(b1(n)) * Math.exp(-t / 0.07) * 3.6 + Math.sin(ph) * Math.exp(-t / 0.12) * 1.6 + p(n) * Math.exp(-t / 0.18) * 5 + tl(n) * Math.exp(-t / 0.32) * 0.8) * 1.4) * 0.9; }; }],
  shotFar: [3, 0.6, sr => { const a = lowpass(sr, 1300), b = lowpass(sr, 900), p = lowpass(sr, 180); let ph = 0; return t => { const n = nz(); ph += TAU * (46 + 90 * Math.exp(-t / 0.02)) / sr; return Math.tanh(b(a(n)) * Math.exp(-t / 0.055) * 4.2 + Math.sin(ph) * Math.exp(-t / 0.08) * 0.8 + p(n) * Math.exp(-t / 0.15) * 3) * 0.8; }; }],
  dry: [1, 0.07, sr => { const b = bandpass(sr, 3100, 3); return t => b(nz()) * (hit(t, 0, 0.004) + 0.5 * hit(t, 0.022, 0.006)) * 2.2; }],
  magOut: [1, 0.3, sr => { const c = bandpass(sr, 2500, 4), s = bandpass(sr, 1100, 1.2), l = lowpass(sr, 300); return t => { const n = nz(); return c(n) * hit(t, 0, 0.007) * 2.2 + s(n) * Math.sin(Math.min(1, t / 0.2) * Math.PI) * 0.35 + c(n) * hit(t, 0.17, 0.012) * 0.8 + l(n) * hit(t, 0.17, 0.03) * 1.2; }; }],
  magIn: [1, 0.28, sr => { const s = bandpass(sr, 1500, 1.3), c = bandpass(sr, 1900, 3), l = lowpass(sr, 420); return t => { const n = nz(); return s(n) * Math.min(1, t / 0.05) * hit(t, 0.02, 0.05) * 0.8 + c(n) * hit(t, 0.1, 0.013) * 1.8 + l(n) * hit(t, 0.1, 0.028) * 2.6; }; }],
  seat: [1, 0.22, sr => { const c = bandpass(sr, 2700, 5), l = lowpass(sr, 340), m = bandpass(sr, 1250, 4); return t => { const n = nz(); return c(n) * hit(t, 0.004, 0.009) * 2.8 + l(n) * hit(t, 0, 0.03) * 4 + m(n) * hit(t, 0.004, 0.03) * 1.5; }; }],
  rack: [1, 0.26, sr => { const s = bandpass(sr, 2100, 1.4), c = bandpass(sr, 3300, 4); return t => { const n = nz(); return s(n) * Math.sin(Math.min(1, t / 0.15) * Math.PI) * 0.55 + c(n) * hit(t, 0.13, 0.01) * 1.9 + c(n) * hit(t, 0, 0.005) * 0.8; }; }],
  release: [1, 0.2, sr => { const c = bandpass(sr, 2900, 3.4), l = lowpass(sr, 480), r = [1840, 2930, 4410]; return t => { const n = nz(); return c(n) * hit(t, 0, 0.012) * 3 + l(n) * hit(t, 0.002, 0.026) * 3 + r.reduce((s, f) => s + Math.sin(TAU * f * t), 0) * hit(t, 0.002, 0.025) * 0.06; }; }],
  select: [1, 0.06, sr => { const c = bandpass(sr, 3900, 5); return t => c(nz()) * hit(t, 0, 0.005) * 3.4; }],
  cloth: [3, 0.3, sr => { const b = bandpass(sr, rand(700, 1300), 0.8); return t => b(nz()) * Math.pow(Math.sin(Math.min(1, t / 0.3) * Math.PI), 2) * 0.5; }],
  casing: [4, 0.22, () => { const f = rand(4300, 6400), g = rand(0.045, 0.08); return t => { const q = (Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 1.52 * t)); return q * (hit(t, 0, 0.02) + 0.5 * hit(t, g, 0.016) + 0.3 * hit(t, g * 1.6, 0.012)) * 0.4; }; }],
  boom: [2, 2.1, sr => { const a = lowpass(sr, 2400), b = lowpass(sr, 900), s = lowpass(sr, 130), c = highpass(sr, 1200); let ph = 0; return t => { const n = nz(); ph += TAU * (26 + 58 * Math.exp(-t / 0.16)) / sr; a.set(2400 * Math.exp(-t / 0.35) + 140); return Math.tanh(b(a(n)) * Math.exp(-t / 0.42) * 4.6 + Math.sin(ph) * Math.exp(-t / 0.5) * 1.5 + s(n) * Math.exp(-t / 0.65) * 6 + c(n) * hit(t, 0, 0.012)) * 0.92; }; }],
  whoosh: [2, 0.34, sr => { const b = bandpass(sr, 750, 0.9), h = bandpass(sr, 1700, 1); return t => { const e = Math.pow(Math.sin(Math.min(1, t / 0.3) * Math.PI), 3); return (b(nz()) + 0.5 * h(nz())) * e * 1.1; }; }],
  ringing: [1, 6.5, () => { const f = rand(3700, 4300); return t => (Math.sin(TAU * f * t + 0.6 * Math.sin(TAU * 5.3 * t)) * 0.8 + Math.sin(TAU * f * 1.997 * t) * 0.12) * Math.min(1, t / 0.05) * Math.min(1, (6.5 - t) / 0.4); }],   // ears ringing after a blast
  crackBy: [3, 0.32, sr => { const h = highpass(sr, 2600), w = bandpass(sr, rand(1800, 2600), 1.6), d = rand(0.008, 0.02); return t => { const n = nz(); return h(n) * (hit(t, 0, 0.0016) * 7 + hit(t, 0.001, 0.006) * 1.5) + w(n) * Math.exp(-Math.pow((t - 0.03 - d) / 0.05, 2)) * 0.5; }; }],   // a bullet cracking past your head, and its whine
  // steps and hits on soft ground, made from noise: squelching mud, crunching snow, earth, splinters, water, and a bullet that whines off
  stepMud: [5, 0.36, sr => { const a = bandpass(sr, rand(380, 560), 1.6), b = bandpass(sr, rand(900, 1400), 2.4), l = lowpass(sr, 130), pops = Array.from({ length: 6 }, () => [rand(0.12, 0.3), rand(260, 700), rand(0.008, 0.02)]); let g = 0; return t => { const n = nz(); g += (Math.random() < 0.04 ? 1 : 0) - g * 0.02; const suck = Math.exp(-Math.pow((t - 0.21) / 0.05, 2)); let p = 0; for (const [at, f, d] of pops) if (t > at) p += Math.sin(TAU * (f + 900 * (t - at)) * (t - at)) * hit(t, at, d); return Math.tanh(l(n) * hit(t, 0.004, 0.035) * 5 + a(n) * (hit(t, 0.002, 0.05) * 1.7 + suck * 0.7) + b(n) * (hit(t, 0.012, 0.03) * 0.7 + suck * 0.45) * (0.6 + g * 0.3) + p * 0.13) * 0.8; }; }],
  stepSnow: [5, 0.34, sr => { const a = bandpass(sr, rand(1500, 2300), 1.1), b = bandpass(sr, rand(3200, 4600), 1.4), l = lowpass(sr, 190); let g = 0; return t => { const n = nz(), e = Math.min(1, t / 0.02) * Math.exp(-t / 0.09) + 0.55 * Math.exp(-Math.pow((t - 0.17) / 0.045, 2)); if (Math.random() < 0.012 + 0.03 * e) g = 1; g *= 0.985; return (a(n) * (0.35 + g) * 1.5 + b(n) * g * 0.9) * e + l(n) * hit(t, 0.004, 0.04) * 2.4; }; }],
  hitDirt: [4, 0.36, sr => { const l = lowpass(sr, 240), m = lowpass(sr, 1100), h = highpass(sr, 2200); let ph = 0, g = 0; return t => { const n = nz(); ph += TAU * (62 + 120 * Math.exp(-t / 0.012)) / sr; if (Math.random() < 0.006) g = 1; g *= 0.99; return Math.tanh(Math.sin(ph) * Math.exp(-t / 0.045) * 1.1 + l(n) * Math.exp(-t / 0.05) * 4 + m(n) * Math.exp(-t / 0.03) * 1.6 + h(n) * g * 0.16 * Math.exp(-t / 0.16)) * 0.85; }; }],
  hitSnow: [3, 0.24, sr => { const l = lowpass(sr, 700), h = bandpass(sr, 2600, 0.8); return t => { const n = nz(); return l(n) * Math.exp(-t / 0.04) * 2.2 + h(n) * Math.exp(-t / 0.05) * 0.45; }; }],
  hitWood: [4, 0.26, sr => { const c = bandpass(sr, rand(1700, 2300), 2), l = lowpass(sr, 420), f = [rand(330, 460), rand(700, 880), rand(1200, 1500)]; let g = 0; return t => { const n = nz(); if (Math.random() < 0.005) g = 1; g *= 0.98; return Math.tanh(c(n) * (hit(t, 0, 0.006) * 4 + g * 0.5 * Math.exp(-t / 0.07)) + l(n) * hit(t, 0, 0.02) * 3 + f.reduce((s, q, i) => s + Math.sin(TAU * q * t) * hit(t, 0, 0.034 / (i + 1)), 0) * 0.42) * 0.85; }; }],
  hitWater: [3, 0.42, sr => { const b = bandpass(sr, 1500, 0.8), h = highpass(sr, 3000), pops = Array.from({ length: 7 }, () => [rand(0.03, 0.28), rand(420, 1300), rand(0.012, 0.03)]); return t => { const n = nz(); let p = 0; for (const [at, f, d] of pops) if (t > at) p += Math.sin(TAU * (f + 1800 * (t - at)) * (t - at)) * hit(t, at, d); return h(n) * hit(t, 0, 0.008) * 1.2 + b(n) * Math.min(1, t / 0.02) * Math.exp(-t / 0.1) * 0.9 + p * 0.14; }; }],
  ric: [5, 0.62, sr => { const f0 = rand(2300, 3900), f1 = f0 * rand(0.38, 0.6), w = rand(16, 34), b = bandpass(sr, f0 * 0.8, 3); let ph = 0; return t => { const f = f1 + (f0 - f1) * Math.exp(-t / 0.2); ph += TAU * f * (1 + 0.012 * Math.sin(TAU * w * t)) / sr; return (Math.sin(ph) * 0.5 + Math.sin(ph * 2.01) * 0.12 + b(nz()) * 0.35) * Math.min(1, t / 0.012) * Math.exp(-t / 0.17) * 0.8; }; }],
  horn: [1, 0.24, sr => { const l = lowpass(sr, 2600); return t => { const e = Math.min(1, t / 0.008) * Math.min(1, Math.max(0, (0.23 - t) / 0.02)), q = f => Math.sign(Math.sin(TAU * f * t)) * 0.5 + Math.sin(TAU * f * 2 * t) * 0.3; return Math.tanh(l(q(415) + q(523)) * 1.2) * e * 0.55; }; }],
  // the Old Town: a church bell, a fountain, wings, and what birds say
  bell: [1, 7, sr => { const b = bandpass(sr, 2400, 1.2), F = 233, L = [[0.5, 6.5, 0.42], [1, 3.8, 0.62], [1.19, 2.7, 0.7], [1.5, 1.7, 0.28], [2, 1.7, 0.62], [2.52, 1.0, 0.24], [2.66, 0.9, 0.2], [3.01, 0.75, 0.26], [4.17, 0.45, 0.18], [5.43, 0.3, 0.12], [6.8, 0.2, 0.08]].map(q => [...q, rand(TAU)]); return t => { let s = 0; for (const [r, d, a, p] of L) s += Math.sin(TAU * F * r * t + p) * a * Math.exp(-t / d) * (1 + 0.12 * Math.sin(TAU * (0.7 + r * 0.31) * t)); return Math.tanh((s * 0.42 + b(nz()) * hit(t, 0, 0.012) * 1.2) * Math.min(1, t / 0.002)) * 0.8 * Math.min(1, (7 - t) / 1.2); }; }],
  trickle: [3, 2.1, sr => { const a = bandpass(sr, 1100, 0.5), b = bandpass(sr, 3100, 0.7), l = lowpass(sr, 420), P = Array.from({ length: 46 }, () => [rand(2.0), rand(480, 1700), rand(0.008, 0.03), rand(0.2, 1)]); return t => { const n = nz(); let p = 0; for (const [at, f, d, g] of P) if (t > at && t < at + d * 6) p += Math.sin(TAU * (f + 2600 * (t - at)) * (t - at)) * hit(t, at, d) * g; return (a(n) * 0.5 + b(n) * 0.34 + l(n) * 0.5 + p * 0.16) * Math.min(1, t / 0.55, (2.1 - t) / 0.55) * 0.55; }; }],
  flap: [4, 0.7, sr => { const b = bandpass(sr, rand(500, 800), 0.8), h = bandpass(sr, rand(1800, 2600), 0.9), f = rand(10, 13); return t => { const n = nz(), e = Math.pow(Math.max(0, Math.sin(TAU * f * t * (1 - t * 0.25))), 3) * Math.exp(-t / 0.3); return (b(n) * 1.5 + h(n) * 0.55) * e; }; }],
  coo: [3, 1.5, sr => { const f = rand(385, 440), l = lowpass(sr, 900); let ph = 0; return t => { const a = Math.exp(-Math.pow((t - 0.17) / 0.1, 2)) * 0.6, b = Math.exp(-Math.pow((t - 0.55) / 0.19, 2)), c = Math.exp(-Math.pow((t - 1.08) / 0.15, 2)) * 0.7; ph += TAU * f * (1 + 0.07 * b - 0.03 * c + 0.012 * Math.sin(TAU * 21 * t)) / sr; return l(Math.sin(ph) + 0.22 * Math.sin(ph * 2) + nz() * 0.05) * (a + b + c) * 0.5; }; }],
  caw: [4, 0.62, sr => { const f = rand(520, 640), b1 = bandpass(sr, 1250, 2.2), b2 = bandpass(sr, 2100, 2.6); let ph = 0; return t => { const e = Math.min(1, t / 0.035) * Math.min(1, Math.max(0, (0.46 - t) / 0.16)); ph += f * (1 + 0.16 * Math.sin(Math.min(1, t / 0.42) * Math.PI) - t * 0.25) * (1 + 0.05 * nz()) / sr; const q = (ph % 1) * 2 - 1; return Math.tanh((b1(q) * 1.5 + b2(q) * 1.1 + b1(nz()) * 0.12) * 1.5) * e * 0.55; }; }],
  chirp: [5, 0.42, sr => { const f = rand(3300, 4300), n = 2 + ((Math.random() * 3) | 0), up = rand(-0.2, 0.3); let ph = 0; return t => { const k = Math.floor(t / 0.11), q = t % 0.11; if (k >= n) return 0; const e = Math.pow(Math.sin(Math.min(1, q / 0.075) * Math.PI), 2); ph += TAU * f * (1 + up * q / 0.075 + 0.1 * Math.sin(TAU * 26 * q)) / sr; return Math.sin(ph) * e * 0.32; }; }],
  tick: [1, 0.05, () => t => Math.sin(TAU * 1900 * t) * hit(t, 0, 0.008) * 0.6],
  crit: [1, 0.09, () => t => (Math.sin(TAU * 2600 * t) + 0.6 * Math.sin(TAU * 3900 * t)) * hit(t, 0, 0.018) * 0.45],
  kill: [1, 0.24, () => t => (Math.sin(TAU * 880 * t) * hit(t, 0, 0.045) + Math.sin(TAU * 1320 * t) * hit(t, 0.055, 0.07)) * 0.42],
  // timed runs: the lights counting down, and a small bell for every ring
  beep: [1, 0.2, () => t => Math.sin(TAU * 620 * t) * Math.min(1, t / 0.004) * Math.min(1, Math.max(0, (0.17 - t) / 0.05)) * 0.5],
  chime: [1, 1.2, () => t => (Math.sin(TAU * 660 * t) * Math.exp(-t / 0.32) + 0.45 * Math.sin(TAU * 1321 * t) * Math.exp(-t / 0.2) + 0.22 * Math.sin(TAU * 1984 * t) * Math.exp(-t / 0.11) + 0.12 * Math.sin(TAU * 3563 * t) * Math.exp(-t / 0.045)) * Math.min(1, t / 0.003) * 0.42],
  // the story: one key of an old piano and a low string, tuned to A; the notes are made by playing them faster or slower
  key: [1, 5, () => { const H = [[1, 1, 2.1], [2.001, 0.5, 1.5], [3.004, 0.26, 1.0], [4.01, 0.16, 0.7], [5.02, 0.08, 0.5], [6.04, 0.05, 0.35]]; return t => { let s = 0; for (const [k, a, d] of H) s += (Math.sin(TAU * 220 * k * t) + 0.5 * Math.sin(TAU * 220.6 * k * t)) * a * Math.exp(-t / d); return Math.tanh(s * 0.5) * Math.min(1, t / 0.006) * 0.6; }; }],
  low: [1, 9, sr => { const l = lowpass(sr, 420), l2 = lowpass(sr, 700), saw = (f, t) => ((f * t) % 1) * 2 - 1; return t => { const e = Math.min(1, t / 2.6) * Math.min(1, (9 - t) / 3.4); return l2(l(saw(220, t) + saw(220.7, t) + saw(219.1, t) + saw(330.3, t) * 0.6 + saw(109.9, t) * 0.8)) * e * e * 0.42; }; }],
  radioOn: [1, 0.22, sr => { const b = bandpass(sr, 1700, 1.1); return t => Math.tanh(b(nz()) * 3) * (hit(t, 0, 0.012) + 0.4 * Math.min(1, t / 0.03) * Math.max(0, 1 - t / 0.2)) * 0.7; }],
  radioOff: [1, 0.34, sr => { const b = bandpass(sr, 2100, 0.9); return t => Math.tanh(b(nz()) * 3.2) * (t < 0.2 ? 0.55 : 0.55 * Math.exp(-(t - 0.2) / 0.016)) * 0.8; }],
  radio: [2, 4.6, sr => { const b = bandpass(sr, 1500, 0.7), h = highpass(sr, 700); let g = 0, a = 0.3, w = 0.3; return t => { if (Math.random() < 0.0004) g = rand(0.5, 1); g *= 0.9994; if (Math.random() < 0.0006) w = rand(0.1, 0.9); a += (w - a) * 0.0009; const mum = Math.sin(TAU * (128 + 22 * Math.sin(TAU * 0.7 * t)) * t + 2.2 * Math.sin(TAU * 3.7 * t)); return h(b(nz() * (0.26 + 0.5 * g) + Math.tanh(mum * 3) * a * 0.3)) * 0.8 * Math.min(1, t / 0.05) * Math.min(1, (4.6 - t) / 0.1); }; }],
  zap: [2, 0.36, sr => { let ph = 0; const b = bandpass(sr, 1900, 1.2); return t => { ph += TAU * (900 * Math.exp(-t / 0.06) + 70) / sr; return Math.tanh(Math.sin(ph) * 2) * Math.exp(-t / 0.09) * 0.45 + b(nz()) * Math.exp(-t / 0.04) * 0.7; }; }],
};

export class GameAudio {
  constructor() { this.ctx = null; this.bank = {}; this.last = {}; this.files = {}; this.beat = 0; this.next = 12; }
  async load(on) { try { this.files = JSON.parse(new TextDecoder().decode(await fetchBytes('assets/sounds/sounds.json', on))); } catch (e) { console.error(e); } }
  /** Must be called from a click or key press. */
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = self.AudioContext || self.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -13; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.14;
    this.master = c.createGain(); this.master.gain.value = settings.volume; this.comp = comp; const hp = c.createBiquadFilter(), mid = c.createBiquadFilter(), lp = c.createBiquadFilter(); hp.type = 'highpass'; mid.type = 'peaking'; mid.frequency.value = 1900; mid.Q.value = 0.8; lp.type = 'lowpass'; this.micF = { hp, mid, lp }; this.deaf = c.createBiquadFilter(); this.deaf.type = 'lowpass'; this.deaf.frequency.value = 22000; this.master.connect(this.deaf); this.deaf.connect(hp); hp.connect(mid); mid.connect(lp); lp.connect(comp); comp.connect(c.destination); this.mic(settings.bodycam);
    // two spaces: open air with a late slap from the walls, and a small room
    const ir = (len, decay, dark, taps) => { const n = Math.floor(len * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch), l = lowpass(c.sampleRate, dark); for (let i = 0; i < n; i++) { const t = i / c.sampleRate; d[i] = l(nz()) * Math.exp(-t / decay) * (t < 0.012 ? t / 0.012 : 1); } for (const [t, g] of taps) { const o = Math.floor((t + ch * 0.004) * c.sampleRate); for (let i = 0; i < 260 && o + i < n; i++) d[o + i] += nz() * g * Math.exp(-i / 60); } } return b; };
    this.out = c.createConvolver(); this.out.buffer = ir(1.5, 0.3, 2100, [[0.11, 0.5], [0.19, 0.35], [0.28, 0.22]]); this.outG = c.createGain(); this.outG.gain.value = 0.5; this.out.connect(this.outG); this.outG.connect(this.master);
    this.room = c.createConvolver(); this.room.buffer = ir(0.6, 0.12, 3800, [[0.014, 0.8], [0.023, 0.6], [0.037, 0.4]]); this.roomG = c.createGain(); this.roomG.gain.value = 0; this.room.connect(this.roomG); this.roomG.connect(this.master);
    this.send = c.createGain(); this.send.connect(this.out); this.send.connect(this.room);
    this._make(); this._unpack();
  }
  /** Turn the recordings into sound, short ones first. The air around you is made to run in a circle. */
  async _unpack() {
    const c = this.ctx, F = this.files, all = Object.entries(F).sort((a, b) => a[1][0].length - b[1][0].length); this.files = {};
    for (const [name, list] of all) for (const s of list) {
      try {
        const raw = atob(s), u = new Uint8Array(raw.length); for (let i = 0; i < u.length; i++) u[i] = raw.charCodeAt(i); const b = await c.decodeAudioData(u.buffer), d = b.getChannelData(0), sr = b.sampleRate, loop = name.startsWith('air');
        // the format puts a little silence in front: cut it, or every hit comes late
        let top = 0, from = 0; for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i])); while (from < d.length - 1 && Math.abs(d[from]) < top * 0.03) from++; from = Math.max(0, from - Math.floor(sr * 0.001)); if (loop) from = Math.floor(sr * 0.1);
        const fade = loop ? Math.floor(sr * 1.2) : 0, n = d.length - from - fade - (loop ? Math.floor(sr * 0.1) : 0), o = c.createBuffer(1, n, sr), e = o.getChannelData(0); e.set(d.subarray(from, from + n));
        for (let i = 0; i < fade; i++) { const k = i / fade; e[i] = e[i] * Math.sqrt(k) + d[from + n + i] * Math.sqrt(1 - k); }
        (this.bank[name] ||= []).push(o);
      } catch (e) { console.error(name, e); }
    }
  }
  /** Build the sounds a few at a time so the first frame after the click does not stall. */
  _make() {
    const names = Object.keys(RECIPES).filter(n => !n.startsWith('air')), sr = this.ctx.sampleRate; let k = 0, v = 0;
    const work = () => {
      const t0 = performance.now();
      while (k < names.length && performance.now() - t0 < 6) {
        const [n, dur, mk] = RECIPES[names[k]], len = Math.ceil(dur * sr), b = this.ctx.createBuffer(1, len, sr), d = b.getChannelData(0), f = mk(sr), fade = 0.012 * sr;
        for (let i = 0; i < len; i++) d[i] = f(i / sr, i) * (names[k].startsWith('air') ? 1 : Math.min(1, (len - i) / fade));
        (this.bank[names[k]] ||= []).push(b); if (++v >= n) { v = 0; k++; }
      }
      if (k < names.length) setTimeout(work, 0);
    };
    work();
  }
  /** A small microphone under a jacket: no deep bass, no sparkle, and it ducks hard after a shot. */
  mic(on) { if (!this.ctx) return; const { hp, mid, lp } = this.micF, t = this.ctx.currentTime, C = this.comp; for (const [q, v] of [[hp.frequency, on ? 95 : 10], [mid.gain, on ? 4.5 : 0], [lp.frequency, on ? 7200 : 20000], [C.threshold, on ? -25 : -13], [C.ratio, on ? 9 : 5], [C.release, on ? 0.32 : 0.14]]) q.setTargetAtTime(v, t, 0.02); }
  volume(v) { if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03); }
  setIndoor(k) { if (!this.ctx) return; const t = this.ctx.currentTime; this._air(k, t); this.outG.gain.setTargetAtTime(0.5 * (1 - k * 0.8), t, 0.15); this.roomG.gain.setTargetAtTime(0.75 * k, t, 0.15); }
  /** Wind and birds for the map you are on, quieter and duller under a roof. Now and then something far away. Runs four times a second. */
  _air(k, t) {
    const c = this.ctx, dark = !!map.night && map.id !== 'grid', name = dark ? (/city|town|forest/.test(map.id) ? 'airNight' : 'airDark') : AIR[map.id]; if (dark) this._night(name); const b = this.bank[name]?.[0], p = game.player; if (this.airOn !== name && b) {
      if (this.airS) { const o = this.airS; o.g.gain.setTargetAtTime(0, t, 0.4); o.s.stop(t + 2.5); } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.value = 9000; g.gain.value = 0; s.buffer = b; s.loop = true; s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * b.duration); this.airS = { s, f, g }; this.airOn = name;
    }
    if (this.airS) { this.airS.g.gain.setTargetAtTime(k ? 0.1 : 0.26, t, 0.5); this.airS.f.frequency.setTargetAtTime(k ? 700 : 9000, t, 0.4); }
    if ((this.next -= 0.25) <= 0 && p) { this.next = rand(7, 22); const a = rand(6.28), d = rand(16, 34), pos = { x: p.pos.x + Math.cos(a) * d, y: p.pos.y + 6, z: p.pos.z + Math.sin(a) * d }, q = Math.random(); if (dark) { const far = { x: p.pos.x + Math.cos(a) * 130, y: p.pos.y + 4, z: p.pos.z + Math.sin(a) * 130 }; if (map.id === 'trench') { if (q < 0.7) this.play('boom', { gain: 1.1, rate: rand(0.5, 0.75), pos: far, ref: 40, wet: 0.5 }); } else if (map.id === 'city' && q < 0.2) this.play('siren', { gain: 0.5, pos, ref: 9, wet: 0.4 }); else if (/city|town|forest/.test(map.id) && q < (map.id === 'forest' ? 0.75 : 0.5)) this.play('owl', { gain: 0.8, pos, ref: 11, wet: 0.5 }); } else if (map.id !== 'grid') this.play(map.id === 'forest' && q < 0.3 ? 'creak' : map.id === 'city' && q < 0.12 ? 'siren' : 'bird', { gain: 0.7, pos, ref: 9, wet: 0.3 }); }
    // your own heart when you are nearly gone
    if (p && !p.dead && p.health < 35 && !(game.stress?.on && game.stress.level > 0.45) && (this.beat -= 0.25) <= 0) { this.beat = p.health < 15 ? 0.75 : 1; this.play('heart', { gain: 0.35 + 0.5 * (1 - p.health / 35), wet: 0 }); }
  }
  /** The air of the night is only made when there is a night. */
  _night(name) { if (!this.ctx || this.bank[name]) return; const [, dur, mk] = RECIPES[name], sr = this.ctx.sampleRate, len = Math.ceil(dur * sr), b = this.ctx.createBuffer(1, len, sr), d = b.getChannelData(0), f = mk(sr); for (let i = 0; i < len; i++) d[i] = f(i / sr, i); this.bank[name] = [b]; }
  /** What is under somebody's feet, as the name of a footstep. */
  floor(p) { const h = game.phys.ray({ x: p.x, y: p.y + 0.35, z: p.z }, DOWN, 0.9, GROUP.sight); return stepSound(h ? h.point : p, h?.normal, h?.owner); }
  play(name, { gain = 1, rate = 1, pos = null, ref = 7, wet = 0.15, gap = 0, delay = 0, pure = false } = {}) {
    const c = this.ctx, list = this.bank[name]; if (!c || !list?.length || c.state !== 'running') return null;
    const now = c.currentTime; if (gap && now - (this.last[name] || -9) < gap) return null; this.last[name] = now;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = pick(list); s.playbackRate.value = rate * (pure ? 1 : lerp(0.5, 1, clamp(game.timeScale, 0, 1)) * rand(0.97, 1.03));
    let out = g, a = gain;
    if (pos && game.player) {
      const p = game.player, dx = pos.x - p.pos.x, dy = pos.y - p.pos.y - 1.5, dz = pos.z - p.pos.z, d = Math.hypot(dx, dy, dz); a *= ref / (ref + d); if (a < 0.004) return null;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600 + 17000 * Math.exp(-d / 38); g.connect(f); out = f; wet = Math.min(0.8, wet + d * 0.006);
      if (c.createStereoPanner) { const pan = c.createStereoPanner(); pan.pan.value = d > 0.5 ? clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, -1, 1) * 0.85 * clamp(d / 3, 0, 1) : 0; f.connect(pan); out = pan; }
    }
    g.gain.value = a; s.connect(g); out.connect(this.master); if (wet > 0) { const w = c.createGain(); w.gain.value = wet; out.connect(w); w.connect(this.send); }
    s.start(now + delay); s.g = g; return s;
  }
  // -- the calls the rest of the game uses
  shot([name, rate, gain] = ['shot', 1, 0.62], quiet) { this.play(name, { gain, rate, wet: quiet ? 0.12 : name === 'heavy' ? 0.45 : 0.3 }); if (quiet) this.play('magIn', { gain: 0.16, rate: rand(1.7, 1.9), wet: 0.02 }); }
  npcShot(p, rate = 1) { this.play('shotFar', { gain: 1.1, rate, pos: p, ref: 9, wet: 0.35, gap: 0.02 }); }
  gun(n) { this.play(n, { gain: 0.5, wet: 0.08 }); }
  step(k, kind) { this.play(kind === 'climb' ? 'rustle' : this.floor(game.player.pos), { gain: (kind === 'climb' ? 0.5 : 0.42) * k, wet: 0.1, rate: (kind === 'jump' ? 0.85 : 0.94) * rand(0.95, 1.05) }); if (kind !== 'climb') this.play('rustle', { gain: 0.16 * k, wet: 0.02, delay: 0.05 }); }
  npcStep(p, k) { const f = this.floor(p); this.play(f, { gain: 0.6 * k, pos: p, ref: 3, gap: 0.03, rate: rand(0.86, 1) }); }
  land(k) { this.play('land', { gain: 0.6 * k }); this.play(this.floor(game.player.pos), { gain: 0.6 * k, rate: 0.8 }); }
  slide() { this.play('slide', { gain: 0.5 }); }
  impact(p, kind) { this.play(kind, { gain: kind === 'body' ? 0.75 : 0.5, pos: p, ref: 6, gap: 0.012 }); }
  /** An empty case lands: long ones ring lower. `l` is its length in metres, 0 for a plastic shotgun shell. */
  casing(p, l = 0.023, k = 1) { if (!l) this.play('bounce', { gain: 0.07 * k, rate: rand(1.8, 2.1), pos: p, ref: 3, gap: 0.05 }); else this.play('casing', { gain: 0.16 * k, rate: clamp(1.32 - l * 9, 0.72, 1.3) * rand(0.94, 1.06), pos: p, ref: 3, gap: 0.05 }); }
  explosion(p) { const d = game.player ? game.player.pos.distanceTo(p) : 0; this.play(d > 38 ? 'blastFar' : 'blast', { gain: 1.6, pos: p, ref: 26, wet: 0.45, delay: Math.min(0.5, d / 343) }); }
  pad() { this.play('pad', { gain: 0.5, wet: 0.2 }); }
  /** Somebody else cries out. */
  pain(p, dead) { this.play(dead ? 'pain' : 'hurt', { gain: 0.8, pos: p, ref: 5, gap: dead ? 0.25 : 0.5, rate: rand(0.92, 1.06) }); }
  /** A loose thing lands or gets knocked. */
  knock(p, k, q) { this.play(q.gun ? 'bounce' : STUFF[q.type] || 'soft', { gain: clamp(k * 1.1, 0.04, 0.9), pos: p, ref: 5, gap: 0.03, rate: rand(0.88, 1.1) * (q.type === 'box' || q.type === 'domino' ? 1.2 : q.type === 'bigball' ? 0.7 : 1) }); }
  fall(p) { this.play('fall', { gain: 0.6, pos: p, ref: 5, gap: 0.05 }); }
  hitmark(crit) { this.play(crit ? 'crit' : 'tick', { gain: 0.4, wet: 0, gap: 0.02 }); }
  ui(n) { this.play(n, { gain: 0.35, wet: 0.02 }); }
  /** Somebody on the radio for so many seconds: the click, the hiss with a mumble in it, the squelch at the end. */
  radio(secs = 3) { this.play('radioOn', { gain: 0.3, wet: 0.02, pure: true }); const s = this.play('radio', { gain: 0.17, wet: 0.02, delay: 0.08, pure: true }); if (s) { const t = this.ctx.currentTime + Math.min(secs, 4.4); s.stop(t); this.play('radioOff', { gain: 0.22, wet: 0.02, delay: Math.min(secs, 4.4), pure: true }); } }
  /** Music for a scene: [seconds, 'key' or 'low', half tones from A, how loud], all handed over at once so it keeps time by itself. */
  score(list) { return list.map(([t, n, st, g]) => this.play(n, { gain: g * (n === 'low' ? 0.5 : 0.42), rate: Math.pow(2, st / 12), delay: t, wet: n === 'low' ? 0.5 : 0.7, pure: true })).filter(Boolean); }
  /** A steady hum for the physics gun; pass 0 to stop. */
  hum(level, pitch = 1) {
    const c = this.ctx; if (!c) return;
    if (!this.humG) { if (!level) return; this.humG = c.createGain(); this.humG.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; this.humO = [58, 87.4, 116.8].map((q, i) => { const o = c.createOscillator(); o.type = i ? 'sawtooth' : 'sine'; o.frequency.value = q; const g = c.createGain(); g.gain.value = i ? 0.22 : 0.8; o.connect(g); g.connect(f); o.start(); return [o, q]; }); f.connect(this.humG); this.humG.connect(this.master); }
    this.humG.gain.setTargetAtTime(level * 0.16, c.currentTime, 0.05); for (const [o, q] of this.humO) o.frequency.setTargetAtTime(q * pitch, c.currentTime, 0.05);
  }
  /** The whine of the drone's four motors; 0 stops it. */
  motor(level, pitch = 1) {
    const c = this.ctx; if (!c) return;
    if (!this.motG) { if (!level) return; this.motG = c.createGain(); this.motG.gain.value = 0; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 0.6; this.motO = [196, 203, 211, 389, 412].map((q, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; const g = c.createGain(); g.gain.value = i > 2 ? 0.16 : 0.26; o.connect(g); g.connect(f); o.start(); return [o, q]; }); const n = c.createBufferSource(), nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0), chop = c.createGain(), lfo = c.createOscillator(), nf = c.createBiquadFilter(); for (let i = 0; i < nd.length; i++) nd[i] = nz(); n.buffer = nb; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 2400; nf.Q.value = 0.5; chop.gain.value = 0.45; lfo.type = 'sawtooth'; lfo.frequency.value = 98; const deep = c.createGain(); deep.gain.value = 0.35; lfo.connect(deep); deep.connect(chop.gain); n.connect(nf); nf.connect(chop); chop.connect(this.motG); n.start(); lfo.start(); this.motO.push([lfo, 98]); f.connect(this.motG); this.motG.connect(this.master); }
    this.motG.gain.setTargetAtTime(level * 0.3, c.currentTime, 0.04); for (const [o, q] of this.motO) o.frequency.setTargetAtTime(q * pitch, c.currentTime, 0.06);
  }
  /** A blast went off close: k 0 to 1. Everything goes dull and far away, a high ring fills your head, then it all comes back. */
  deafen(k) {
    const c = this.ctx; if (!c || !this.deaf) return; const t = c.currentTime, f = this.deaf.frequency; f.cancelScheduledValues(t); f.setValueAtTime(Math.max(Math.min(f.value, 22000), 1), t);
    f.exponentialRampToValueAtTime(lerp(3000, 260, k), t + 0.04); f.setTargetAtTime(22000, t + 0.5 + 2.2 * k, 0.6 + 1.6 * k);
    const list = this.bank.ringing; if (!list?.length || k < 0.15 || c.state !== 'running') return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = pick(list); s.playbackRate.value = rand(0.94, 1.06);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 + 0.2 * k * k, t + 0.08); g.gain.setTargetAtTime(0, t + 0.6 + 2 * k, 0.6 + 1.2 * k); s.connect(g); g.connect(this.micF.hp); s.start(t); s.stop(t + 7);   // in your head: it skips the muffling
  }
  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
}
