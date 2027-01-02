// The grid map: geometry, collision, lights, sky and colour themes. Everything sits on a 1 m grid.
import { buildBars } from './bars.js';
import { gunShine } from './guns.js';
import { THREE, game, clamp, damp, lite } from './core.js';
import { air, FarShadow, seeSky, useSky, useLamps } from './light.js';
import { nightly, wantNight, masts } from './night.js';
import { halos } from './snow.js';
import { Sky } from './sky.js';
import { Surfaces, surfaceMaterial } from './surfaces.js';
import { tide } from './water.js';
import { GROUP } from './physics.js';
import { FaceBuilder, gridMaterial, gridUniforms } from './grid.js';
import { Doors } from './doors.js';
import { MAPS } from './maps.js';
import { ogRoom } from './og.js';
import { see } from './see.js';
import { Shadows } from './shadow.js';

export const COLORS = { floor: '#b9bfc8', wall: '#9aa4b1', block: '#aeb6c1', orange: '#ef8630', cyan: '#2ba3b8', red: '#d14a3e', dark: '#444c58', white: '#e3e6ea', yellow: '#efb43a' };
/** The map being played: its size, start, jump pads and so on (see maps.js). */
export const map = {};
const HALF = 144, MID = 48;                                         // the grid map runs from -144 to 144 m; the first, middle part from -48 to 48

/** The map as plain data. Also used by the AO bake and the path grid. */
export function layout() {
  const boxes = [], ramps = [], steps = [], labels = [], floor = [], rooms = [], doors = []; let ox = 0, oz = 0;   // ox, oz: the middle of the area being described
  const box = (x0, y0, z0, x1, y1, z1, c = 'block', skip = '') => boxes.push({ x0: x0 + ox, y0, z0: z0 + oz, x1: x1 + ox, y1, z1: z1 + oz, c, skip });
  const ramp = (x0, z0, x1, z1, y0, y1, dir, c = 'orange') => ramps.push({ x0: x0 + ox, z0: z0 + oz, x1: x1 + ox, z1: z1 + oz, y0, y1, dir, c });
  const stairs = (x0, z0, x1, z1, y0, y1, dir, c = 'white') => steps.push({ x0: x0 + ox, z0: z0 + oz, x1: x1 + ox, z1: z1 + oz, y0, y1, dir, c });
  const label = (text, x, y, z, face, h, color = '#ffffff', alpha = 1) => labels.push({ text, x: x + ox, y, z: z + oz, face, h, color, alpha });
  const slab = (x0, z0, x1, z1, y0, y1, holes, c, skip = '') => {     // a floor or roof with rectangular holes
    const zs = [...new Set([z0, z1, ...holes.flatMap(h => [h[1], h[3]])])].sort((a, b) => a - b);
    for (let i = 0; i < zs.length - 1; i++) {
      let cuts = [[x0, x1]];
      for (const h of holes) if (h[1] <= zs[i] && h[3] >= zs[i + 1]) cuts = cuts.flatMap(([a, b]) => [[a, Math.min(b, h[0])], [Math.max(a, h[2]), b]].filter(([p, q]) => q - p > 1e-6));
      for (const [a, b] of cuts) box(a, y0, zs[i], b, y1, zs[i + 1], c, skip);
    }
  };
  // a wall with openings [from, to, sill, head]; axis 'x' runs along x at z = at, axis 'z' runs along z at x = at
  const wall = (axis, at, from, to, y0, y1, t, c, open = []) => {
    const put = (a, b, lo, hi) => { if (b - a > 1e-6 && hi - lo > 1e-6) axis === 'x' ? box(a, lo, at, b, hi, at + t, c) : box(at, lo, a, at + t, hi, b, c); };
    let p = from; for (const [a, b, s, h] of open) { put(p, a, y0, y1); put(a, b, y0, y0 + s); put(a, b, y0 + h, y1); p = b; if (!s && !y0) doors.push(axis === 'x' ? { x0: a + ox - 0.01, x1: b + ox + 0.01, z0: at + oz - 0.01, z1: at + t + oz + 0.01, y: h - 0.05 } : { z0: a + oz - 0.01, z1: b + oz + 0.01, x0: at + ox - 0.01, x1: at + t + ox + 0.01, y: h - 0.05 }); } put(p, to, y0, y1);
  };

  // ground (with a hole for the pit) and outer walls
  slab(-MID, -MID, MID, MID, -5, 0, [[-40, 26, -28, 38]], 'floor', 'nsewb');
  box(-40, -5, 26, -28, -4, 38, 'dark', 'nsewb');
  for (const [a, b, c, d] of [[-HALF - 1, -HALF - 1, HALF + 1, -HALF], [-HALF - 1, HALF, HALF + 1, HALF + 1], [-HALF - 1, -HALF, -HALF, HALF], [HALF, -HALF, HALF + 1, HALF]]) { box(a, 0, b, c, 5.75, d, 'wall'); box(a, 5.75, b, c, 6, d, 'orange'); }

  // shooting range (north): firing line at z = -14, targets at 10, 20 and 30 m
  box(-16, 0, -46, -15, 3, -16, 'wall'); box(15, 0, -46, 16, 3, -16, 'wall'); box(-16, 0, -48, 16, 5, -46, 'dark');
  for (const x of [-10, 0, 10]) box(x - 2.5, 0, -14.5, x + 2.5, 1, -14, 'orange');
  for (const x of [-5.5, 5]) box(x, 0, -15.5, x + 0.5, 2.5, -13, 'block');
  box(-16, 0, -15, -15, 5, -14, 'orange'); box(15, 0, -15, 16, 5, -14, 'orange'); box(-16, 5, -15, 16, 6, -14, 'orange');
  box(-11, 0, -30, -8, 1, -29, 'cyan'); box(8, 0, -30, 11, 1, -29, 'cyan'); box(-3, 0, -40, 3, 0.5, -38, 'block'); box(-12, 0, -41, -10, 2, -40, 'block'); box(10, 0, -41, 12, 2, -40, 'block');
  label('SHOOTING RANGE', 0, 5.5, -13.99, 's', 0.72, '#2b313a');
  for (const [d, z] of [[10, -24], [20, -34], [30, -44]]) { label(d + ' m', -13, 0.012, z, 'up', 1.5, '#ffffff', 0.95); label(d + ' m', 13, 0.012, z, 'up', 1.5, '#ffffff', 0.95); label('LINE', 0, 0.011, z, 'stripe', 30, '#ef8630', 0.9); }
  label('LINE', 0, 0.011, -13.2, 'stripe', 30, '#ef8630', 0.9);

  // kill house (east)
  const K = 'wall';
  wall('x', 7.5, 20, 42, 0, 3, 0.5, K, [[24, 26, 0, 2.25], [30, 33, 1, 2.25], [36, 39, 1, 2.25]]);
  wall('x', -16, 20, 42, 0, 3, 0.5, K, [[23, 26, 1, 2.25], [29, 31, 1, 2.25], [36, 38, 0, 2.25]]);
  wall('z', 20, -15.5, 7.5, 0, 3, 0.5, K, [[-13, -10, 1, 2.25], [-6, -4, 0, 2.25], [1, 4, 1, 2.25]]);
  wall('z', 41.5, -15.5, 7.5, 0, 3, 0.5, K, [[-12, -9, 1, 2.25], [3, 5, 0, 2.25]]);
  wall('x', -1, 20.5, 32, 0, 3, 0.5, 'cyan', [[27, 29, 0, 2.25]]);
  wall('z', 32, -15.5, 7.5, 0, 3, 0.5, 'cyan', [[-12, -10, 0, 2.25], [3, 5, 0, 2.25]]);
  wall('x', -5, 32.5, 41.5, 0, 3, 0.5, 'cyan', [[36, 38, 0, 2.25]]);
  slab(20, -16, 42, 8, 3, 3.25, [[24, -10, 28, -6], [35, -1, 39, 3]], 'block');
  box(20, 3.25, 7.75, 42, 4, 8, 'orange'); box(20, 3.25, -16, 42, 4, -15.75, 'orange'); box(20, 3.25, -15.75, 20.25, 4, 7.75, 'orange'); box(41.75, 3.25, 1, 42, 4, 7.75, 'orange'); box(41.75, 3.25, -15.75, 42, 4, -2.5, 'orange');
  stairs(42, -2.5, 44, 4, 0, 3.25, 'n'); box(42, 0, -4.5, 44, 3.25, -2.5, 'white');
  box(23, 0, -14, 25, 1, -13, 'orange'); box(29, 0, 4, 30, 1, 6, 'orange'); box(38, 0, -9, 40, 1, -8, 'orange'); box(34, 0, 0, 35, 1, 2, 'orange');
  label('KILL HOUSE', 19.99, 2.62, -5, 'w', 0.55, '#ffffff'); label('KILL HOUSE', 25, 2.62, 8.01, 's', 0.55, '#ffffff');

  // platforms and tower (west)
  box(-44, 0, -34, -24, 1, -10, 'block'); stairs(-24, -20, -22, -16, 0, 1, 'w'); ramp(-41, -10, -37, -6, 0, 1, 'n');
  box(-44, 1, -34, -30, 2.5, -16, 'block'); stairs(-30, -27, -27, -23, 1, 2.5, 'w');
  box(-44, 2.5, -34, -36, 4, -22, 'cyan'); stairs(-42, -22, -39, -19, 2.5, 4, 'n');
  box(-44, 4, -34, -40, 12, -30, 'orange'); box(-40, 11.75, -33, -35, 12, -31, 'white');
  label('TOWER', -42, 9, -29.99, 's', 1.05, '#ffffff'); label('TOWER', -39.99, 9, -32, 'e', 1.05, '#ffffff');

  // ramps (south-east)
  ramp(20, 24, 26, 40, 0, 5, 'n'); box(20, 0, 18, 26, 5, 24, 'block'); ramp(29, 27, 33, 31, 0, 4, 'n', 'red'); box(29, 0, 20, 33, 4, 27, 'block');
  box(26, 4.75, 20, 29, 5, 22, 'white'); ramp(36, 34, 44, 42, 0, 2, 'e'); box(44, 0, 34, 47, 2, 42, 'block'); box(36, 0, 14, 37, 1, 15, 'cyan'); box(38, 0, 16, 39, 1.75, 17, 'cyan'); box(40, 0, 18, 41, 2.5, 19, 'cyan'); box(42, 0, 20, 46, 3.25, 24, 'cyan'); stairs(42, 24, 44, 30.5, 0, 3.25, 'n');
  label('RAMPS', 19.99, 3, 21, 'w', 1.05, '#ffffff');

  // drop pit (south-west) with a diving plank
  stairs(-40, 36, -32, 38, -4, 0, 'e'); box(-46, 0, 26, -42, 6, 29, 'orange'); box(-42, 5.75, 27, -34, 6, 28.5, 'white');
  label('DROP PIT', -26.6, 0.012, 32, 'upw', 1.5, '#ffffff', 0.95);

  // plaza: pillars and low cover
  for (const [x, z] of [[-12, -7], [11, -7], [-12, 12], [11, 12]]) { box(x, 0, z, x + 1, 4, z + 1, 'orange'); }
  box(-7, 0, -4, -4, 1, -3.5, 'block'); box(4, 0, -4, 7, 1, -3.5, 'block'); box(-8, 0, 7, -5, 1.25, 7.5, 'cyan'); box(5, 0, 7, 8, 1.25, 7.5, 'cyan');

  // ---- eight more areas around the middle, each about 96 m across and described around its own centre
  const cover = list => { for (const [x, z, w, d, h, c = 'block'] of list) box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, c); };

  // north: downtown. Tall blocks, an office you can walk through, a bridge between two roofs
  ox = 0; oz = -98;
  for (const [x0, z0, x1, z1, h, c] of [[-40, -40, -26, -26, 18, 'block'], [-40, -8, -26, 8, 10, 'cyan'], [26, -40, 40, -26, 24, 'wall'], [26, -8, 40, 8, 12, 'block'], [-40, 26, -26, 40, 8, 'wall'], [26, 26, 40, 40, 14, 'cyan'], [-8, -42, 8, -28, 16, 'block']]) { box(x0, 0, z0, x1, h - 0.5, z1, c, 'b'); box(x0, h - 0.5, z0, x1, h, z1, 'orange', 'b'); }
  box(31, 11.75, 8, 35, 12, 26, 'white'); stairs(31, 22, 35, 26, 12, 14, 's');
  for (const f of [0, 3.25]) {
    const door = f ? 1 : 0, dh = f ? 1.5 : 2.5, win = [[-10, -7, 1, 1.5], [-1.5, 1.5, door, dh], [7, 10, 1, 1.5]];
    wall('x', -12, -12, 12, f, f + 3, 0.5, 'wall', win); wall('x', 11.5, -12, 12, f, f + 3, 0.5, 'wall', win); wall('z', -12, -11.5, 11.5, f, f + 3, 0.5, 'wall', win); wall('z', 11.5, -11.5, 11.5, f, f + 3, 0.5, 'wall', win);
    wall('x', -5, -11.5, 11.5, f, f + 3, 0.5, 'cyan', [[-6, -4, 0, 2.25], [4, 6, 0, 2.25]]); wall('z', 0, -4.5, 11.5, f, f + 3, 0.5, 'cyan', [[1, 3, 0, 2.25], [7, 9, 0, 2.25]]);
    slab(-12, -12, 12, 12, f + 3, f + 3.25, [f ? [-10.5, -2, -8.5, 4.5] : [8.5, -2, 10.5, 4.5]], 'block');
  }
  stairs(8.5, -2, 10.5, 4.5, 0, 3.25, 'n'); stairs(-10.5, -2, -8.5, 4.5, 3.25, 6.5, 'n');
  for (const [a, b, c, d] of [[-12, -12, 12, -11.5], [-12, 11.5, 12, 12], [-12, -11.5, -11.5, 11.5], [11.5, -11.5, 12, 11.5]]) box(a, 6.5, b, c, 7.25, d, 'orange');
  cover([[-18, 18, 3, 1, 1.25, 'cyan'], [18, -18, 1, 3, 1.25, 'cyan'], [-18, -20, 4, 1, 1, 'orange'], [17, 22, 4, 1, 1, 'orange'], [0, 22, 6, 1, 1.25], [0, -20, 6, 1, 1.25], [-33, 17, 2, 2, 1.5], [33, -17, 2, 2, 1.5], [44, 14, 2, 4, 1.25, 'red'], [-44, -16, 2, 4, 1.25, 'red']]);
  label('DOWNTOWN', 0, 6.6, 12.01, 's', 0.55, '#2b313a'); label('OFFICE', 0, 5.95, 12.01, 's', 0.4); label('DOWNTOWN', -33, 5.5, 40.01, 's', 1.2); label('DOWNTOWN', 33, 10, 40.01, 's', 1.2);

  rooms.push({ x0: -12, z0: -110, x1: 12, z1: -86, y: 2.9 }, { x0: 31, z0: -90, x1: 35, z1: -72, y: 11 }, { x0: 74, z0: -30, x1: 118, z1: 12, y: 7.9 });       // floor under a roof, like map.indoor

  // east: a warehouse with a gallery, and a container yard
  ox = 98; oz = 0;
  wall('x', -30, -24, 20, 0, 8, 0.5, 'wall', [[-20, -14, 5, 2], [-2, 3, 0, 4], [10, 16, 5, 2]]); wall('x', 11.5, -24, 20, 0, 8, 0.5, 'wall', [[-20, -14, 5, 2], [-7, -1, 0, 4.5], [8, 10, 0, 2.25]]);
  wall('z', -24, -29.5, 11.5, 0, 8, 0.5, 'wall', [[-24, -18, 5, 2], [-10, -5, 0, 4], [2, 8, 1, 2]]); wall('z', 19.5, -29.5, 11.5, 0, 8, 0.5, 'wall', [[-24, -19, 0, 4], [-10, -4, 5, 2], [4, 6, 0, 2.25]]);
  slab(-24, -30, 20, 12, 8, 8.25, [[-16, -22, -8, -14], [4, -22, 12, -14], [-16, -6, -8, 2], [4, -6, 12, 2]], 'block');
  box(-23.5, 3.75, -29.5, 19.5, 4, -26.5, 'white'); box(-23.5, 3.75, -26.5, -20.5, 4, -4, 'white'); stairs(-23.5, -4, -20.5, 4, 0, 4, 'n'); box(-14, 4, -26.75, -4, 5, -26.5, 'orange'); box(5, 4, -26.75, 15, 5, -26.5, 'orange');
  const can = (x, z, turn, level, c) => turn ? box(x, level * 3, z, x + 3, level * 3 + 3, z + 7, c) : box(x, level * 3, z, x + 7, level * 3 + 3, z + 3, c);
  for (const q of [[-14, -20, 0, 0, 'orange'], [-14, -14, 0, 0, 'cyan'], [-13, -14, 0, 1, 'red'], [2, -18, 1, 0, 'yellow'], [9, -18, 1, 0, 'cyan'], [9, -6, 1, 0, 'orange'], [-10, 1, 0, 0, 'white'], [2, 2, 0, 0, 'red']]) can(...q);
  for (const q of [[-22, 20, 0, 0, 'cyan'], [-22, 20, 0, 1, 'orange'], [-11, 20, 0, 0, 'red'], [0, 20, 0, 0, 'yellow'], [0, 20, 0, 1, 'cyan'], [11, 20, 0, 0, 'white'], [-22, 28, 1, 0, 'orange'], [-14, 28, 1, 0, 'cyan'], [-6, 28, 1, 0, 'white'], [-6, 28, 1, 1, 'red'], [2, 28, 1, 0, 'orange'], [10, 28, 1, 0, 'cyan'], [18, 26, 1, 0, 'red'], [-20, 39, 0, 0, 'yellow'], [-8, 39, 0, 0, 'orange'], [4, 39, 0, 0, 'cyan']]) can(...q);
  stairs(18, 33, 21, 39, 0, 3, 'n'); cover([[-32, -20, 1, 4, 1.25, 'cyan'], [-32, 6, 1, 4, 1.25, 'cyan'], [30, -22, 3, 3, 1.5], [30, 4, 3, 3, 1.5, 'orange'], [0, -37, 5, 1, 1.25], [36, 26, 2, 6, 2.5]]);
  label('WAREHOUSE', -24.01, 6.3, -7.5, 'w', 1.2); label('WAREHOUSE', -4, 6.3, 12.01, 's', 1.2); label('CONTAINERS', -18.5, 1.5, 42.01, 's', 0.9);

  // south: a maze that is the same every time, with a lookout in the middle
  ox = 0; oz = 98;
  { const M = 11, W = [], S = [], seen = new Set(['0,0']), st = [[0, 0]]; let r = 7; const rnd = n => { r = (r * 48271) % 2147483647; return r % n; };
    for (let i = 0; i <= M; i++) { W.push(Array(M).fill(1)); S.push(Array(M).fill(1)); }                 // W[x][z]: wall on the west side of a cell, S[z][x]: wall on its north side
    while (st.length) { const [x, z] = st[st.length - 1], o = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, z + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < M && b < M && !seen.has(a + ',' + b)); if (!o.length) { st.pop(); continue; } const [a, b] = o[rnd(o.length)]; if (a !== x) W[Math.max(a, x)][z] = 0; else S[Math.max(b, z)][x] = 0; seen.add(a + ',' + b); st.push([a, b]); }
    for (let k = 0; k < 16; k++) { W[1 + rnd(M - 1)][rnd(M)] = 0; S[1 + rnd(M - 1)][rnd(M)] = 0; }        // more than one way through
    for (let a = 4; a < 7; a++) { W[5][a] = W[6][a] = S[5][a] = S[6][a] = 0; } S[0][5] = S[M][5] = W[0][5] = W[M][5] = 0;
    for (let i = 0; i <= M; i++) for (const [A, ax] of [[W, 'z'], [S, 'x']]) { let p = -1; for (let k = 0; k <= M; k++) { if (k < M && A[i][k]) { if (p < 0) p = k; } else if (p >= 0) { const at = -22 + i * 4, a = -22 + p * 4 + (ax === 'z' ? 0.5 : 0), b = -22 + k * 4 + (ax === 'z' ? 0 : 0.5); wall(ax, at, a, b, 0, 3, 0.5, i % M ? 'block' : 'wall'); p = -1; } } }
    box(-1.75, 0, -1.75, 2.25, 4.5, 2.25, 'orange', 'b'); }
  label('MAZE', -8, 2.3, -22.01, 'n', 1); label('MAZE', 8, 2.3, 22.51, 's', 1); cover([[-30, -10, 1, 5, 1.25, 'cyan'], [30, 10, 1, 5, 1.25, 'cyan'], [-12, -32, 5, 1, 1.25], [12, -32, 5, 1, 1.25], [14, 32, 5, 1, 1.25], [-14, 32, 5, 1, 1.25]]);
  stairs(34, -14, 37, -4, 0, 5, 'n'); box(32, 0, -22, 39, 5, -14, 'block', 'b'); stairs(-37, 4, -34, 14, 0, 5, 's'); box(-39, 0, 14, -32, 5, 22, 'block', 'b');

  // west: two sky towers with a bridge at 20 m; stairs wind up the outside of the first
  ox = -98; oz = 0;
  for (const x of [-18, 10]) { box(x, 0, -4, x + 8, 19.5, 4, x < 0 ? 'wall' : 'cyan', 'b'); box(x, 19.5, -4, x + 8, 20, 4, 'orange', 'b'); }
  stairs(-18, 4, -10, 6, 0, 4, 'e'); box(-10, 3.75, 4, -8, 4, 6, 'white'); stairs(-10, -4, -8, 4, 4, 8, 'n'); box(-10, 7.75, -6, -8, 8, -4, 'white'); stairs(-18, -6, -10, -4, 8, 12, 'w'); box(-20, 11.75, -6, -18, 12, -4, 'white'); stairs(-20, -4, -18, 4, 12, 16, 's'); box(-20, 15.75, 4, -18, 16, 6, 'white'); stairs(-18, 4, -10, 6, 16, 20, 'e'); box(-10, 19.75, 2, -8, 20, 6, 'white');
  box(-10, 19.75, -1.5, 10, 20, 1.5, 'white'); box(-8, 20, -1.5, 10, 20.75, -1.25, 'orange'); box(-8, 20, 1.25, 10, 20.75, 1.5, 'orange'); box(13, 20, -1, 15, 27, 1, 'orange', 'b');
  cover([[0, -8, 6, 1, 1.25, 'cyan'], [0, 8, 6, 1, 1.25, 'cyan'], [-26, 0, 1, 6, 1.25], [26, 0, 1, 6, 1.25], [-28, -26, 6, 6, 2], [28, 26, 6, 6, 2], [28, -26, 2, 8, 1.25, 'red'], [-28, 26, 2, 8, 1.25, 'red'], [0, -30, 8, 2, 1, 'orange'], [0, 30, 8, 2, 1, 'orange'], [-10, 20, 2, 2, 1.5], [10, -20, 2, 2, 1.5]]);
  stairs(-30, -23, -27, -19, 0, 2, 'n'); stairs(27, 19, 30, 23, 0, 2, 's'); label('SKY TOWERS', 18.01, 14, 0, 'e', 1.3); label('SKY TOWERS', 14, 9, 4.01, 's', 1.3);

  // north-east: an arena with rows of seats and four gates
  ox = 98; oz = -98;
  for (let i = 0; i < 10; i++) { const h = (i + 1) * 0.25, a = 20 + i; for (const [p, q] of [[-20, -3], [3, 20]]) { const c = i % 3 === 2 ? 'cyan' : 'block'; box(p, 0, -a - 1, q, h, -a, c, 'b'); box(p, 0, a, q, h, a + 1, c, 'b'); box(-a - 1, 0, p, -a, h, q, c, 'b'); box(a, 0, p, a + 1, h, q, c, 'b'); } }
  for (const x of [-30, 20]) for (const z of [-30, 20]) box(x, 0, z, x + 10, 2.5, z + 10, 'wall', 'b');
  for (const at of [-31, 30]) { wall('x', at, -31, 31, 0, 5, 1, 'orange', [[-3, 3, 0, 3.5]]); wall('z', at, -30, 30, 0, 5, 1, 'orange', [[-3, 3, 0, 3.5]]); }
  cover([[0, 0, 4, 4, 2, 'red'], [-10, -10, 4, 1, 1.25, 'white'], [10, 10, 4, 1, 1.25, 'white'], [10, -10, 1, 4, 1.25, 'white'], [-10, 10, 1, 4, 1.25, 'white'], [-14, 0, 1, 3, 1, 'orange'], [14, 0, 1, 3, 1, 'orange'], [0, 14, 3, 1, 1, 'orange'], [0, -14, 3, 1, 1, 'orange']]);
  label('ARENA', 0, 4.25, 31.01, 's', 0.9, '#2b313a'); label('ARENA', -31.01, 4.25, 0, 'w', 0.9, '#2b313a');

  // north-west: a jumping course that climbs all the way round to a tower
  ox = -98; oz = -98;
  { const C = ['cyan', 'orange', 'white', 'yellow'], R = 30, at = s => s < 60 ? [R, R - s] : s < 120 ? [R - (s - 60), -R] : s < 180 ? [-R, -R + (s - 120)] : [-R + (s - 180), R]; for (let i = 0; i < 31; i++) { const [x, z] = at(i * 5.25), h = 0.75 + i * 0.5; box(x - 1.25, 0, z - 1.25, x + 1.25, h, z + 1.25, C[i % 4], 'b'); }
    box(-34, 0, 11, -26, 16, 19, 'block', 'b'); stairs(23, 25, 27, 29, 0, 0.5, 'e');
    box(-6, 0, -6, 6, 1, 6, 'block', 'b'); box(-4, 1, -4, 4, 2, 4, 'cyan', 'b'); box(-2, 2, -2, 2, 3, 2, 'orange', 'b'); cover([[14, 0, 1, 8, 1.25], [-14, 0, 1, 8, 1.25], [0, 14, 8, 1, 1.25], [0, -14, 8, 1, 1.25], [14, 14, 3, 3, 2, 'red'], [-14, -14, 3, 3, 2, 'red']]);
    label('JUMP COURSE', 22, 0.012, 32, 'up', 1.5, '#ffffff', 0.95); label('START', 22, 0.012, 30.2, 'up', 0.9, '#ffffff', 0.95); label('FINISH', -30, 13.5, 19.01, 's', 1.2); label('FINISH', -25.99, 13.5, 15, 'e', 1.2); }

  // south-east: a village of small houses, some with stairs to the roof
  ox = 98; oz = 98;
  const house = (x, z, w, d, c, up) => { const g = [w / 2 - 1, w / 2 + 1, 0, 2.25];
    wall('x', z, x, x + w, 0, 3, 0.5, c, [[1.5, 3.5, 1, 1.25], [w - 3.5, w - 1.5, 1, 1.25]].map(([a, b, s, h]) => [x + a, x + b, s, h])); wall('x', z + d - 0.5, x, x + w, 0, 3, 0.5, c, [[x + 1.5, x + 3.5, 1, 1.25], [x + g[0], x + g[1], 0, 2.25], [x + w - 3.5, x + w - 1.5, 1, 1.25]]);
    wall('z', x, z + 0.5, z + d - 0.5, 0, 3, 0.5, c, [[z + d - 5, z + d - 3, 1, 1.25]]); wall('z', x + w - 0.5, z + 0.5, z + d - 0.5, 0, 3, 0.5, c, [[z + 2, z + 4, 0, 2.25]]); wall('x', z + 5, x + 0.5, x + w - 0.5, 0, 3, 0.5, 'white', [[x + w / 2 - 1, x + w / 2 + 1, 0, 2.25]]);
    slab(x, z, x + w, z + d, 3, 3.25, [], 'orange'); box(x + 1, 0, z + d - 3.5, x + 2, 1, z + d - 1.5, 'cyan', 'b'); box(x + w - 4, 0, z + 1, x + w - 2, 1, z + 1.75, 'cyan', 'b'); if (up) stairs(x - 2, z + 0.5, x, z + 7, 0, 3.25, 'n'); if (up) box(x - 2, 3, z - 1.5, x, 3.25, z + 0.5, 'white'); rooms.push({ x0: x + ox, z0: z + oz, x1: x + w + ox, z1: z + d + oz, y: 2.9 }); };
  house(-36, -34, 14, 12, 'wall', 1); house(-7, -34, 14, 12, 'cyan', 0); house(20, -34, 14, 12, 'wall', 1); house(-36, 8, 14, 12, 'cyan', 0); house(-7, 8, 14, 12, 'wall', 1); house(20, 8, 14, 12, 'cyan', 1);
  box(-3, 0, -9, 3, 0.75, -3, 'dark', 'b'); box(-1, 0.75, -7, 1, 5, -5, 'orange', 'b'); label('VILLAGE', 0, 4, -3.99 - 1, 's', 0.55); cover([[-18, -8, 4, 1, 1.25], [18, -4, 4, 1, 1.25], [-14, -28, 1, 5, 1.25, 'red'], [13, -28, 1, 5, 1.25, 'red'], [-14, 14, 1, 5, 1.25, 'red'], [13, 14, 1, 5, 1.25, 'red'], [-29, 30, 5, 1, 1.25], [0, 32, 5, 1, 1.25], [27, 30, 5, 1, 1.25]]);

  // south-west: trenches, with a bunker at each end
  ox = -98; oz = 98; const T = 32, dug = [[-28, -20, 28, -17], [-28, -2, 28, 1], [-28, 16, 28, 19], [-20, -17, -17, -2], [4, -17, 7, -2], [17, -17, 20, -2], [-10, 1, -7, 16], [12, 1, 15, 16]];
  slab(-T, -T, T, T, -2.25, 0, dug, 'wall', 'bt'); box(-T, -5, -T, T, -2.25, T, 'dark', 'nsewbt'); for (const h of dug) box(h[0], -2.5, h[1], h[2], -2.25, h[3], 'dark', 'nsewb');
  for (const z of [-20, -2, 16]) { stairs(23.5, z, 28, z + 3, -2.25, 0, 'e'); stairs(-28, z, -23.5, z + 3, -2.25, 0, 'w'); }
  for (const [x0, z0, x1, z1] of [[-2, -20, 1, -17], [8, -2, 11, 1], [1, 16, 4, 19], [-21, 16, -18, 19], [-20, -11, -17, -8], [4, -9, 7, -6]]) box(x0, -0.25, z0, x1, 0, z1, 'orange');      // bridges
  cover([[-10, -21, 6, 1, 1, 'orange'], [12, -21, 6, 1, 1, 'orange'], [-5, -3, 5, 1, 1, 'orange'], [13, -3, 5, 1, 1, 'orange'], [0, 20, 6, 1, 1, 'orange'], [-18, 20, 6, 1, 1, 'orange'], [20, 20, 6, 1, 1, 'orange'], [-26, 8, 3, 3, 2, 'cyan'], [26, 8, 3, 3, 2, 'cyan'], [-6, -10, 3, 3, 2, 'cyan']]);
  for (const z of [-38, 28]) { const s = z < 0; wall('x', s ? z + 7.5 : z, -6, 6, 0, 2.75, 0.5, 'dark', [[-4, 4, 1.25, 0.75]]); wall('z', -6, s ? z : z + 0.5, s ? z + 7.5 : z + 8, 0, 2.75, 0.5, 'dark'); wall('z', 5.5, s ? z : z + 0.5, s ? z + 7.5 : z + 8, 0, 2.75, 0.5, 'dark'); box(-6, 2.75, z, 6, 3, z + 8, 'block'); rooms.push({ x0: ox - 6, z0: z + oz, x1: ox + 6, z1: z + 8 + oz, y: 2.7 }); }
  label('TRENCHES', 0, 2.35, 28 - 0.01, 'n', 0.55); label('TRENCHES', 0, 0.012, -25, 'up', 1.8, '#ffffff', 0.95);

  // the wide roads between the areas
  ox = oz = 0; ogRoom({ box, wall, slab, label, rooms });
  for (const s of [-1, 1]) for (const [a, w] of [[-34, 5], [-12, 4], [14, 4], [36, 5]]) { if (s > 0 || a < 30) box(a, 0, s * 51 - 0.5, a + w, 1.25, s * 51 + 0.5, a % 4 ? 'cyan' : 'orange', 'b'); box(s * 51 - 0.5, 0, a, s * 51 + 0.5, 1.25, a + w, a % 4 ? 'orange' : 'cyan', 'b'); }

  // the ground out there: solid slabs to stand on, and tiles to look at. Tiles are 1 or 2 m wherever something stands close by, for the soft shading, and one long strip where nothing does.
  const U = -98 - T, V = -98 + T, Z0 = 98 - T, Z1 = 98 + T; for (const [a, b, c, d] of [[-HALF, -HALF, HALF, -MID], [MID, -MID, HALF, HALF], [-HALF, -MID, -MID, Z0], [-HALF, Z0, U, Z1], [V, Z0, -MID, Z1], [-HALF, Z1, -MID, HALF], [-MID, MID, MID, HALF]]) box(a, -5, b, c, 0, d, 'floor', 'nsewbt');
  const tall = [...boxes, ...ramps, ...steps].filter(b => b.y1 > 0.01), pits = dug.map(h => [h[0] - 98, h[1] + 98, h[2] - 98, h[3] + 98]), near = (x, z, s, m, L) => L.some(b => b.x1 > x - m && b.x0 < x + s + m && b.z1 > z - m && b.z0 < z + s + m), P = pits.map(h => ({ x0: h[0], z0: h[1], x1: h[2], z1: h[3] }));
  const hole = (x, z) => P.some(h => x >= h.x0 && x < h.x1 && z >= h.z0 && z < h.z1), under = (x, z) => boxes.some(b => b.y0 === 0 && b.y1 > 0.2 && b.x0 <= x && b.x1 >= x + 1 && b.z0 <= z && b.z1 >= z + 1);
  for (let z = -HALF; z < HALF; z += 8) { let from = null; const end = x => { if (from !== null) floor.push([from, z, x, z + 8]); from = null; };
    for (let x = -HALF; x < HALF; x += 8) { if (Math.abs(x + 4) < MID && Math.abs(z + 4) < MID) { end(x); continue; } if (!near(x, z, 8, 5, tall) && !near(x, z, 8, 0, P)) { from ??= x; continue; } end(x); for (let b = z; b < z + 8; b += 2) for (let a = x; a < x + 8; a += 2) { const q = [[a, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]].filter(([m, n]) => !hole(m, n) && !under(m, n)); if (q.length === 4) floor.push([a, b, a + 2, b + 2]); else for (const [m, n] of q) floor.push([m, n, m + 1, n + 1]); } }
    end(HALF); }
  return { boxes, ramps, steps, labels, floor, rooms: [...rooms, ...doors], tall: [...tall, ...P, { x0: -40, z0: 26, x1: -28, z1: 38 }] };
}

/** Which way the sun stands: compass angle and height above the ground, in degrees. */
const sunAt = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };
/* air: pano = the picture of clouds, top and hor = colours of the sky overhead and at the horizon, gnd = what the ground sends back up, lit and amb = how much sun and sky light the clouds catch, show = how bright the sky looks compared to the light it gives,
   fog = [ground fog per metre, how fast it thins out upwards, where it lies, most it hides], haze = [per metre, from where, glow towards the sun, how tight], fogC and fogS = their colour, and towards the sun; shade = shadows of passing clouds; vol = how much corners and trenches are darkened */
const THEMES = {
  lab: { sun: ['#fff0da', 4.3, sunAt(140, 48)], hemi: ['#dcebff', '#a89f94', 0.12], env: 1, mul: '#ffffff', mono: 0, glow: 0, tint: '#ffffff', line: 1, exposure: 0.95, air: { pano: 'day', top: [0.09, 0.22, 0.56], hor: [0.5, 0.63, 0.82], gnd: [0.34, 0.34, 0.35], haze: 0.05, fog: [0, 0.2, 0, 1], hz: [0.0013, 30, 0.5, 8], fogC: [0.53, 0.64, 0.8], fogS: [0.95, 0.88, 0.76], shade: 0.28 , rays: 0.35 }, grade: { hard: 0.3, col: 0.86 } },
  sunset: { sun: ['#ffa763', 4.4, sunAt(161, 14)], hemi: ['#b9b4e6', '#8a6a5a', 0.12], env: 1.15, mul: '#fff2e8', glow: 0, tint: '#ffffff', line: 1, exposure: 0.95, air: { pano: 'gold', top: [0.13, 0.2, 0.42], hor: [0.82, 0.5, 0.33], gnd: [0.24, 0.17, 0.13], lit: 0.62, amb: 0.7, haze: 0.045, fog: [0, 0.2, 0, 1], hz: [0.0022, 20, 0.8, 5], fogC: [0.6, 0.42, 0.36], fogS: [1.5, 0.82, 0.4], rays: 0.38 }, grade: { hard: 0.3, col: 0.92, lo: [0.96, 0.96, 1.05], hi: [1.03, 1, 0.95] } },
  blackout: { sun: ['#b9d6ff', 1.7, sunAt(128, 50)], hemi: ['#7fb6e2', '#2b3a48', 0.55], env: 1, mul: '#13171c', glow: 1.15, tint: '#36d6f0', line: 0.5, exposure: 1.1, air: { pano: 'day', top: [0.004, 0.008, 0.016], hor: [0.018, 0.034, 0.05], gnd: [0.02, 0.026, 0.032], lit: 0.03, amb: 0.8, disc: 0.35, stars: 0.9, lines: 1, haze: 0.04, fog: [0, 0.2, 0, 1], hz: [0.006, 16, 0.3, 8], fogC: [0.018, 0.034, 0.05], fogS: [0.05, 0.08, 0.12] } },
  blueprint: { sun: ['#ffffff', 2.1, sunAt(140, 52)], hemi: ['#cfe2ff', '#3a62a8', 0.6], env: 0.7, mul: '#3f78d0', mono: 0.72, glow: 0.32, tint: '#e8f2ff', line: 0.7, exposure: 0.95, air: { top: [0.03, 0.09, 0.28], hor: [0.12, 0.3, 0.68], gnd: [0.05, 0.14, 0.36], disc: 0.15, haze: 0.05, fog: [0, 0.2, 0, 1], hz: [0.0035, 30, 0.1, 8], fogC: [0.11, 0.28, 0.64], fogS: [0.2, 0.4, 0.8] } },
  grim: { sun: ['#fff6ea', 1.5, sunAt(139, 42)], hemi: ['#c4c8cc', '#343432', 0.1], env: 1.25, mul: '#8e9091', mono: 0.45, glow: 0, tint: '#ffffff', line: 0.5, exposure: 0.95, air: { pano: 'over', top: [0.34, 0.37, 0.41], hor: [0.58, 0.6, 0.61], gnd: [0.16, 0.16, 0.155], disc: 0.2, show: 0.75, haze: 0.06, fog: [0.004, 0.12, 0, 0.9], hz: [0.0045, 20, 0.25, 4], fogC: [0.44, 0.46, 0.47], fogS: [0.6, 0.59, 0.56] } },
  // the Suburbs: a clear afternoon, long before the evening
  suburb: { sun: ['#ffe9c9', 4.6, sunAt(-52, 44)], hemi: ['#dcebff', '#a89f94', 0.06], env: 1, mul: '#ffffff', mono: 0, glow: 0, tint: '#ffffff', line: 1, exposure: 0.95, air: { pano: 'day', top: [0.075, 0.2, 0.54], hor: [0.52, 0.63, 0.78], gnd: [0.2, 0.2, 0.15], haze: 0.05, fog: [0, 0.2, 0, 1], hz: [0.0021, 18, 0.6, 7], fogC: [0.52, 0.6, 0.7], fogS: [0.98, 0.88, 0.7], shade: 0.34, rays: 0.28 }, grade: { hard: 0.28, col: 0.96, rim: 0.42, lo: [0.96, 0.99, 1.05], hi: [1.03, 1.0, 0.95] } },
  // the Old Town: the rain has just gone, a low sun comes in under the clouds
  town: { sun: ['#ffe0ba', 4.9, sunAt(150, 27)], hemi: ['#dcebff', '#a89f94', 0.06], env: 1.1, gun: 1.6, mul: '#fff8f2', mono: 0, glow: 0, tint: '#ffffff', line: 1, exposure: 0.95, air: { pano: 'gold', top: [0.1, 0.18, 0.38], hor: [0.66, 0.58, 0.5], gnd: [0.18, 0.15, 0.12], amb: 0.75, haze: 0.05, fog: [0.003, 0.16, 0, 0.9], hz: [0.0032, 14, 0.8, 5], fogC: [0.5, 0.47, 0.45], fogS: [1.35, 0.95, 0.6], wet: 1, rays: 0.36 }, grade: { hard: 0.3, col: 0.9, lo: [0.94, 0.98, 1.06], hi: [1.03, 1.0, 0.95] } },
  // the Forest: early morning, mist between the trees, the sun low behind them
  mist: { sun: ['#ffdcae', 4.6, sunAt(-128, 25)], hemi: ['#dcebff', '#a89f94', 0.06], env: 1.05, gun: 1.7, mul: '#ffffff', mono: 0, glow: 0, tint: '#ffffff', line: 1, exposure: 0.98, air: { pano: 'gold', top: [0.13, 0.22, 0.4], hor: [0.66, 0.66, 0.6], gnd: [0.09, 0.1, 0.055], amb: 0.85, haze: 0.07, fog: [0.02, 0.24, -1, 0.93], hz: [0.0048, 8, 0.9, 4], fogC: [0.42, 0.47, 0.46], fogS: [1.3, 1.02, 0.68], wet: 0.5, rays: 0.7 }, grade: { hard: 0.26, col: 0.94, lo: [0.95, 1.0, 1.02], hi: [1.03, 1.01, 0.93] } },
  // only on the winter map: the last light of a short day, more snow in the air
  snow: { sun: ['#ff9d62', 1.25, sunAt(-51, 9)], hemi: ['#7d8899', '#45434a', 0.05], env: 1, gun: 3, mul: '#ffffff', mono: 0, glow: 0, tint: '#ffffff', line: 0.3, exposure: 1.0, air: { pano: 'gold', top: [0.05, 0.075, 0.125], hor: [0.2, 0.185, 0.2], gnd: [0.09, 0.095, 0.11], lit: 0.5, amb: 0.75, disc: 0.4, haze: 0.07, fog: [0.006, 0.12, 0, 0.94], hz: [0.007, 8, 0.8, 5], fogC: [0.125, 0.13, 0.155], fogS: [0.42, 0.24, 0.15] , rays: 0.25 }, grade: { hard: 0.3, col: 0.8, lift: 0.01, lo: [0.9, 0.98, 1.1], hi: [1.03, 1.0, 0.97] } },
  // only on the trench map: broken storm clouds, smoke, a tired sun behind it all
  ash: { sun: ['#ffe8c8', 2.3, sunAt(128, 30)], hemi: ['#d3d6d8', '#3a3632', 0.05], env: 1.35, gun: 1.6, mul: '#ffffff', mono: 0.2, glow: 0, tint: '#ffffff', line: 0.3, exposure: 1.0, air: { pano: 'storm', top: [0.3, 0.34, 0.4], hor: [0.62, 0.6, 0.55], gnd: [0.11, 0.095, 0.075], lit: 0.7, amb: 0.95, disc: 0.5, show: 0.62, haze: 0.1, fog: [0.013, 0.22, -1.5, 0.92], hz: [0.0075, 10, 0.75, 4], fogC: [0.33, 0.325, 0.3], fogS: [0.72, 0.62, 0.46], wet: 1 , rays: 0.35 }, grade: { hard: 0.28, col: 0.8, lift: 0.012, lo: [1.0, 1.0, 0.98], hi: [1.03, 1.0, 0.94] } },
};
for (const k of ['lab', 'suburb', 'town', 'mist', 'snow', 'ash']) THEMES[k + '-night'] = nightly(THEMES[k], k);
export const THEME_NAMES = { lab: 'Lab', sunset: 'Sunset', blackout: 'Blackout', blueprint: 'Blueprint', grim: 'Grim' };

const UP = new THREE.Vector3(0, 1, 0);
export class World {
  constructor(scene, physics, renderer) { this.scene = scene; this.phys = physics; this.renderer = renderer; this.time = 0; scene.matrixAutoUpdate = scene.matrixWorldAutoUpdate = false; scene.onBeforeRender = (r, s, cam) => see.look(cam); see.movers.push({ show: test => { for (const f of this.flocks || []) f.show(test); } }); }

  /** What every map shares. */
  build() { this.soft = []; this.lamps = []; this.surf = new Surfaces(this.renderer); this.material = gridMaterial({ shadowSide: THREE.FrontSide }); this.group = new THREE.Group(); this.scene.add(this.group); this.mats = new Map(); this.pads = []; this._lights(); this._sky(); }
  put(o) { this.group.add(o); return o; }
  /** A plain textured material; the same picture gives the same material. */
  surface(t, o = {}) { const k = (t?.uuid || '') + JSON.stringify(Object.keys(o)) + (o.color || ''); if (!this.mats.has(k)) { const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.94, metalness: 0, ...o }); m.userData.base = m.color.clone(); this.mats.set(k, m); } return this.mats.get(k); }
  /** A material from surfaces.js: mud, boards, brick and so on. The same name and options give the same material. */
  mat(name, o = {}) { const k = 'surf:' + name + JSON.stringify(o); if (!this.mats.has(k)) { const m = surfaceMaterial(this.surf, name, o); m.userData.base = m.color.clone(); this.mats.set(k, m); } return this.mats.get(k); }
  /** A lamp. Only the few nearest to you really shine (see _lamps); the rest just glow. o: color, power, range, flicker (0 to 1). */
  lamp(x, y, z, o = {}) { const l = { x, y, z, color: new THREE.Color(o.color || '#ffb46b'), power: o.power ?? 3, range: o.range ?? 7, rad: o.rad ?? 0.42, flicker: o.flicker || 0, bake: !!o.bake, off: !!o.bake, k: 0, r: Math.random() * 99 }; if (this.night && !l.bake && l.flicker < 0.5) { l.bake = l.off = true; l.power *= 1.5; l.range *= 1.15; } if (this.night && o.halo) { l.halo = this.halos.length; this.halos.push([x, y, z, o.halo]); } this.lamps.push(l); return l; }
  /** A handful of real lights that move to the lamps nearest to you, fading over. */
  _bulbs() { const n = { low: 2, medium: 3, high: 5, ultra: 6 }[game.quality?.name] ?? 4; this.bulbs = []; const free = this.lamps.filter(l => !l.bake).length; if (!free) return; for (let i = 0; i < Math.min(n, free); i++) { const L = new THREE.PointLight('#fff', 0, 8, 1.05); L.layers.enable(1); this.put(L); this.bulbs.push({ L, at: null, k: 0 }); } }
  _lamps(dt, c) {
    const B = this.bulbs; if (!B?.length) return; if ((this.lampT = (this.lampT || 0) - dt) <= 0) { this.lampT = 0.3; for (const l of this.lamps) l.d = (l.x - c.x) ** 2 + (l.y - c.y) ** 2 * 3 + (l.z - c.z) ** 2 - l.range * l.range * 0.5; this.near = this.lamps.filter(l => !l.bake).sort((a, b) => a.d - b.d).slice(0, B.length); }
    const want = this.near || []; for (const b of B) { const keep = b.at && want.includes(b.at) && !b.at.off; b.k = clamp(b.k + (keep ? 5 : -7) * dt, 0, 1); if (!keep && b.k <= 0) { b.at = want.find(l => !l.off && !B.some(q => q.at === l)) || null; if (b.at) { b.L.position.set(b.at.x, b.at.y, b.at.z); b.L.color.copy(b.at.color); b.L.distance = b.at.range; } } const l = b.at; b.L.intensity = l ? l.power * b.k * b.k * (3 - 2 * b.k) * (l.flicker ? 1 - l.flicker * (0.5 + 0.5 * Math.sin(this.time * 9 + l.r) * Math.sin(this.time * 23.7 + l.r * 3)) * 0.7 : 1) : 0; }
  }
  /** A material that came with a model, so the theme can tint it. */
  share(m) { if (!this.mats.has(m.uuid)) { m.userData.base = m.color.clone(); this.mats.set(m.uuid, m); } return m; }
  soil(kit) { const m = kit.scene.getObjectByName('soil').material; for (const t of [m.map, m.normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.24, 0.24); t.anisotropy = 8; } return m; }
  water(kit) { const t = kit.scene.getObjectByName('water').material.normalMap; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); return this.waterMat ||= this.share(new THREE.MeshStandardMaterial({ color: '#2f5a55', roughness: 0.06, metalness: 0.1, normalMap: t, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.78 })); }
  leafy(kit) { kit.scene.traverse(o => { const m = o.material; if (m?.alphaTest) { m.side = THREE.DoubleSide; m.metalness = 0; m.emissive?.set('#1d2a08'); m.emissiveIntensity = 0.35; if (/leaves/.test(m.name)) { m.color.set('#b9c69c'); if (m.userData.base) m.userData.base.copy(m.color); } } }); }

  /** Take the old map away and build another. */
  async load(id, on, maxTex) {
    const D = MAPS[id] || MAPS.grid, P = this.phys; this.maxTex = maxTex; this.night = wantNight(); this.flares = id === 'trench'; this.halos = []; this.soft = []; this.lamps = []; this.bulbs = []; this.near = null; for (const d of this.doors?.list || []) P.removeBody(d.body); this.doors = this.panes = this.cars = this.places = null; this.leaves = []; if (lite) { for (const [k, m] of this.mats) if (k.startsWith?.('surf:')) { m.dispose(); this.mats.delete(k); } this.surf.free(); } this.flocks = []; useSky(this.seen = null); this.shadows.lost(); this.above.lost(); this.close.reset(); see.lost(); this.crowds = [];
    this._forget(); this.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.userData.keep) o.geometry.dispose(); }); this.group.clear(); P.resetFixed(); for (const p of this.pads) p.mesh.removeFromParent(); this.pads = []; this.fieldU = null;
    for (const k in map) delete map[k]; Object.assign(map, D, { pads: [], id: MAPS[id] ? id : 'grid', night: this.night }); const L = this.layout = D.layout(), f = this.faces = new FaceBuilder(); this._grid(L, f);
    let ao = null; if (D.ao) try { const j = await (await fetch('assets/map-ao.json')).json(); if (j.count === f.count) ao = Uint8Array.from(atob(j.ao), c => c.charCodeAt(0)); else console.warn('map-ao.json does not match the map; run tools/bake-ao'); } catch { /* the map still works without baked shading */ }
    map.indoor = L.rooms ? [...D.indoor, ...L.rooms] : D.indoor; map.tall = L.tall; this._pieces(f, f.build(ao)); if (D.outer) this._outer();
    await D.build?.(this, on); P.made = null; if (this.leaves.length) this.doors = new Doors(this, this.leaves); this._bulbs(); document.body.classList.toggle('nostalgic', !!D.nostalgic); this._labels(L.labels); P.step(); this.bars = buildBars(this, MAPS[id] ? id : 'grid'); if (this.night && D.outer) masts(this, map); if (this.night) { for (const f of this.flocks) for (const m of f.m) m.visible = false; this.flocks = []; } /* birds sleep at night */ game.night?.make(this); this.rings = this.halos.length ? halos(this, this.halos, [1, 0.66, 0.34], 0.5) : null; map.pads = this._pads([...D.pads, ...this.bars.pads]); see.build(this); this.thin(game.quality?.name); { const n = THEMES[this._key(this.theme || 'lab')].air.pano, p = await this.air.load(n); if (p) this.clouds[n] = p; } this.setTheme(this.theme || 'lab'); await this._daylight(D); this._edge(D);
  }
  /** The old map's own pictures leave the graphics card. One that is used again later goes back on it by itself. */
  _forget() {
    const T = new Set(); this.group.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) { const t = m[k]; if (t?.isTexture && !t.isRenderTargetTexture && t.image?.width) T.add(t); } }); if (this.labelTex) T.add(this.labelTex); for (const t of T) t.dispose();
  }
  /** Find out how much sky every spot on the map can see, and draw the shadows of the whole map once. */
  async _daylight(D) {
    const t = this.t, c = t.air, big = D.half > 100; this.phys.step(); const sky = Math.PI * t.env * (c.top[1] * 0.5 + c.hor[1] * 0.5), sun = t.sun[1] * Math.max(0.25, t.sun[2][1]), all = sky + sun;
    try { this.seen = await seeSky(this.phys, D.half, { cell: big ? 2 : lite ? 1.5 : 1, y0: D.low ?? (big ? -5 : -1), y1: D.high ?? (big ? 27 : 12) }, { dir: this.sunDir, sun: sun / all, sky: sky / all, back: 1 }, this.soft, () => new Promise(r => setTimeout(r, 0))); } catch (e) { console.warn('daylight', e); this.seen = null; }
    useSky(this.seen); { const L = this.lamps.filter(l => l.bake); useLamps(this.seen, L, this.night && !map.snowy ? '#ffb46a' : L[0]?.color || '#fff', this.night || !lite); air.gVolK.value.z = this.night ? 1 : 0; } this.bounce = all; this._share(); this.shade();
  }
  /** The big picture of all shadows: again after the sun moved or the level changed. */
  shade() { see.everything(() => this._shade()); this.close.reset(); }
  _shade() { const q = game.quality?.name; if (this.sunDir && this.layout) this.shadows.draw(this.group, this.sunDir, map.half, map.high ?? 12, lite || q === 'low' ? 1024 : q === 'ultra' ? 4096 : 2048); if (map.snowy && this.layout) this.above.draw(this.group, UP, map.half, map.high ?? 12, lite || q === 'low' ? 1024 : 2048); }
  /** Hand the theme's air to every material. */
  _share() {
    const t = this.t, c = t.air; air.gFogA.value.set(...c.fog); air.gFogB.value.set(...c.hz); air.gFogC.value.setRGB(...c.fogC); air.gFogS.value.setRGB(...c.fogS); air.gSunD.value.copy(this.sunDir); air.gCloud.value.y = c.shade || 0;
    air.gVolK.value.x = this.seen ? c.vol ?? 1 : 0; const g = c.gnd, m = Math.max(g[0], g[1], g[2], 0.001), k = (map.bounce ?? 0.22) * (this.bounce || 0) / m; air.gBounce.value.setRGB(g[0] * k, g[1] * k, g[2] * k);
  }
  /** A big map is drawn in squares of 48 m, so that only what is in view costs anything. The squares share their corners. */
  _pieces(f, g) {
    const add = q => { const m = new THREE.Mesh(q, this.material); m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; this.put(m); return m; }; if (map.half < 100) { this.mesh = add(g); return; }
    const by = new Map(), p = f.p, I = f.i; for (let k = 0; k < I.length; k += 3) { const x = (p[I[k] * 3] + p[I[k + 1] * 3] + p[I[k + 2] * 3]) / 3, z = (p[I[k] * 3 + 2] + p[I[k + 1] * 3 + 2] + p[I[k + 2] * 3 + 2]) / 3, key = Math.floor((x + 24) / 48) * 100 + Math.floor((z + 24) / 48); let a = by.get(key); if (!a) by.set(key, a = []); a.push(I[k], I[k + 1], I[k + 2]); }
    const v = new THREE.Vector3(); for (const a of by.values()) { const q = new THREE.BufferGeometry(), box = new THREE.Box3(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); for (const i of a) box.expandByPoint(v.fromArray(p, i * 3)); q.setIndex(a.length && g.index.array instanceof Uint32Array ? new THREE.Uint32BufferAttribute(a, 1) : new THREE.Uint16BufferAttribute(a, 1)); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); this.mesh = add(q); }
  }
  /** Less grass on slower computers. */
  /** Furniture and the small parts of doors are only drawn when you are near. */
  _places(c) { const L = this.places; if (!L && !this.doors) return; if (this.time < (this.placeT || 0) && this.placeT - this.time < 0.3 && !this.placesNew) return; this.placeT = this.time + 0.2; this.placesNew = false; const q = game.quality?.name, R = q === 'low' ? (lite || game.xr?.on ? 26 : 48) : 1e4; for (const p of L || []) { const d = Math.hypot(p.x - c.x, p.z - c.z); p.on = p.g.visible = d < (p.g.visible ? R + 1.5 : R); see.place(p, p.on); } this.doors?.near?.(c, { low: lite ? 10 : 14, medium: 22, high: 32, ultra: 50 }[q] ?? 22); }
  thin(q) { see.thin(q); }
  /** Invisible lids so nothing leaves the arena; a grid glows on them when you come close. */
  _edge(D) {
    // fence: [[ax, az, bx, bz], ...] walls of the map's own instead of the square one; they run along x or along z
    for (const [a, b, c, d] of D.fence || []) this.phys.staticBox((a + c) / 2, 20, (b + d) / 2, Math.abs(c - a) / 2 + 0.3, 26, Math.abs(d - b) / 2 + 0.3);
    const H = D.half, t = D.walls ? 1 : 0; for (const [x, z, hx, hz] of [[0, -1, 1, 0], [0, 1, 1, 0], [-1, 0, 0, 1], [1, 0, 0, 1]]) this.phys.staticBox(x * (H + 1), D.walls ? 26 : 20, z * (H + 1), hx ? H + 2 : 1, D.walls ? 20 : 26, hz ? H + 2 : 1); if (!D.field) return;
    this.fieldU = { cam: { value: new THREE.Vector3() }, tint: { value: new THREE.Color('#39d3ee') } }; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.fieldU, vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', fragmentShader: 'varying vec3 w; uniform vec3 cam, tint; void main(){ vec2 g = vec2(abs(w.x) > abs(w.z) ? w.z : w.x, w.y), d = fwidth(g) * 1.2, q = abs(fract(g - 0.5) - 0.5); float l = 1.0 - min(smoothstep(0.012, 0.012 + d.x, q.x), smoothstep(0.012, 0.012 + d.y, q.y)); float a = 1.0 - smoothstep(1.5, 9.0, distance(w, cam)); if (a <= 0.0) discard; gl_FragColor = vec4(tint, a * (l * 0.75 + 0.1)); }' });
    for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 40), m), a = k * Math.PI / 2; p.rotation.y = a; p.position.set(Math.sin(a) * H, 16, Math.cos(a) * H); p.renderOrder = 5; this.put(p); }
  }

  _grid(L, f) {
    const P = this.phys;
    const col = {}; for (const k in COLORS) col[k] = new THREE.Color(COLORS[k]);
    let far = false; const seg = l => Math.max(1, Math.round(far ? l / 2 : l));   // outside the middle the tiles are 2 m: the grid lines are drawn in the shader anyway
    for (const b of L.boxes) {
      const { x0, y0, z0, x1, y1, z1 } = b, w = x1 - x0, h = y1 - y0, d = z1 - z0, c = col[b.c]; far = map.half > 100 && (x0 >= 48 || x1 <= -48 || z0 >= 48 || z1 <= -48);
      P.staticBox((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w / 2, h / 2, d / 2);
      const no = s => b.skip.includes(s);
      if (!no('t')) f.quad([x0, y1, z0], [w, 0, 0], [0, 0, d], [0, 1, 0], c, seg(w), seg(d), x0, z0, w, d);
      if (!no('b') && y0 > 0.01) f.quad([x0, y0, z0], [w, 0, 0], [0, 0, d], [0, -1, 0], c, seg(w), seg(d), x0, z0, w, d);
      if (!no('s')) f.quad([x0, y0, z1], [w, 0, 0], [0, h, 0], [0, 0, 1], c, seg(w), seg(h), x0, y0, w, h);
      if (!no('n')) f.quad([x0, y0, z0], [w, 0, 0], [0, h, 0], [0, 0, -1], c, seg(w), seg(h), x0, y0, w, h);
      if (!no('e')) f.quad([x1, y0, z0], [0, 0, d], [0, h, 0], [1, 0, 0], c, seg(d), seg(h), z0, y0, d, h);
      if (!no('w')) f.quad([x0, y0, z0], [0, 0, d], [0, h, 0], [-1, 0, 0], c, seg(d), seg(h), z0, y0, d, h);
    }
    for (const [x0, z0, x1, z1] of L.floor || []) f.quad([x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], col.floor, 1, 1, x0, z0, x1 - x0, z1 - z0);
    if (map.outer) {                                                   // inside faces of the pit
      const c = col.wall; f.quad([-40, -4, 26], [12, 0, 0], [0, 4, 0], [0, 0, 1], c, 12, 4, -40, -4, 12, 4); f.quad([-40, -4, 38], [12, 0, 0], [0, 4, 0], [0, 0, -1], c, 12, 4, -40, -4, 12, 4); f.quad([-40, -4, 26], [0, 0, 12], [0, 4, 0], [1, 0, 0], c, 12, 4, 26, -4, 12, 4); f.quad([-28, -4, 26], [0, 0, 12], [0, 4, 0], [-1, 0, 0], c, 12, 4, 26, -4, 12, 4); }
    for (const r of L.ramps) this._ramp(f, r, col[r.c]);
    for (const s of L.steps) this._stairs(f, s, col[s.c]);

  }
  _outer() {
    const col = { floor: new THREE.Color(COLORS.floor) };
    // the grid carries on to the horizon outside the walls
    const o = new FaceBuilder(), R = 700, E = HALF + 1, g = col.floor;
    for (const [x0, z0, x1, z1] of [[-R, -R, R, -E], [-R, E, R, R], [-R, -E, -E, E], [E, -E, R, E]]) o.quad([x0, 0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], g, 1, 1, x0, z0, x1 - x0, z1 - z0);
    const outer = new THREE.Mesh(o.build(), this.material); outer.matrixAutoUpdate = false; this.put(outer);
  }

  _ramp(f, r, c) {
    const { x0, z0, x1, z1, y0, y1, dir } = r, h = y1 - y0, alongZ = dir === 'n' || dir === 's', len = alongZ ? z1 - z0 : x1 - x0, L = Math.hypot(len, h), nl = Math.max(1, Math.round(L));
    const pts = [];
    if (dir === 'n') { // rises towards -z
      f.quad([x0, y0, z1], [x1 - x0, 0, 0], [0, h, -len], [0, len / L, h / L], c, x1 - x0, nl, x0, 0, x1 - x0, L);
      f.quad([x0, y0, z0], [x1 - x0, 0, 0], [0, h, 0], [0, 0, -1], c, x1 - x0, Math.max(1, Math.round(h)), x0, y0, x1 - x0, h);
      for (const [x, s] of [[x0, -1], [x1, 1]]) f.tri([x, y0, z1], [x, y0, z0], [x, y1, z0], [s, 0, 0], c, [z1, y0], [z0, y0], [z0, y1]);
      for (const x of [x0, x1]) pts.push(x, y0, z1, x, y0, z0, x, y1, z0);
    } else {           // 'e': rises towards +x
      f.quad([x0, y0, z0], [0, 0, z1 - z0], [len, h, 0], [-h / L, len / L, 0], c, z1 - z0, nl, z0, 0, z1 - z0, L);
      f.quad([x1, y0, z0], [0, 0, z1 - z0], [0, h, 0], [1, 0, 0], c, z1 - z0, Math.max(1, Math.round(h)), z0, y0, z1 - z0, h);
      for (const [z, s] of [[z0, -1], [z1, 1]]) f.tri([x0, y0, z], [x1, y0, z], [x1, y1, z], [0, 0, s], c, [x0, y0], [x1, y0], [x1, y1]);
      for (const z of [z0, z1]) pts.push(x0, y0, z, x1, y0, z, x1, y1, z);
    }
    this.phys.staticHull(pts);
  }

  _stairs(f, s, c) {
    const { x0, z0, x1, z1, y0, y1, dir } = s, n = Math.round((y1 - y0) / 0.25), rise = (y1 - y0) / n;
    const horiz = dir === 'e' || dir === 'w', run = (horiz ? x1 - x0 : z1 - z0) / n, W = horiz ? z1 - z0 : x1 - x0;
    // local axis: t runs up the stairs
    const at = (t, y, side) => { const w = side ? W : 0; return dir === 'n' ? [x0 + w, y, z1 - t] : dir === 'e' ? [x0 + t, y, z0 + w] : dir === 'w' ? [x1 - t, y, z0 + w] : [x0 + w, y, z0 + t]; };
    const fwd = { n: [0, 0, -1], e: [1, 0, 0], w: [-1, 0, 0], s: [0, 0, 1] }[dir], acrossV = horiz ? [0, 0, W] : [W, 0, 0], sideN = horiz ? [0, 0, 1] : [1, 0, 0];
    for (let i = 0; i < n; i++) {
      const t = i * run, y = y0 + i * rise, top = y + rise, u = [fwd[0] * run, 0, fwd[2] * run], gA = horiz ? z0 : x0;
      f.quad(at(t, top, 0), acrossV, u, [0, 1, 0], c, Math.round(W), 1, gA, i * run, W, run);
      f.quad(at(t, y, 0), acrossV, [0, rise, 0], [-fwd[0], 0, -fwd[2]], c, Math.round(W), 1, gA, y, W, rise);
      for (const e of [0, 1]) { const g0 = horiz ? at(t, 0, 0)[0] : at(t, 0, 0)[2], sg = horiz ? fwd[0] : fwd[2]; f.quad(at(t, y0, e), u, [0, top - y0, 0], sideN.map(q => (e ? q : -q)), c, 1, Math.max(1, Math.round(top - y0)), g0, y0, run * sg, top - y0); }
      const a = at(t, y0, 0), b = at(t + run, top, 1);
      this.phys.staticBox((a[0] + b[0]) / 2, (y0 + top) / 2, (a[2] + b[2]) / 2, Math.abs(b[0] - a[0]) / 2, (top - y0) / 2, Math.abs(b[2] - a[2]) / 2, GROUP.steps);
    }
    if (y0 > 0.01) f.quad([x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, -1, 0], c, Math.round(x1 - x0), Math.round(z1 - z0), x0, z0, x1 - x0, z1 - z0);
    const hull = []; for (const e of [0, 1]) for (const [t, y] of [[-run, y0], [(n - 1) * run, y1], [n * run, y1], [n * run, y0]]) hull.push(...at(t, y, e));
    this.phys.staticHull(hull, GROUP.slope);
  }

  _labels(list) {
    const S = 1024, words = [...new Set(list.filter(l => l.face !== 'stripe').map(l => l.text))], T = Math.max(S, words.length * 102 + 240), Z = lite ? 0.5 : 1, cv = document.createElement('canvas'); cv.width = S * Z; cv.height = Math.ceil(T * Z); const x = cv.getContext('2d'); x.scale(Z, Z); x.textBaseline = 'middle'; x.fillStyle = '#fff';
    const cells = new Map(); let cy = 0;
    const put = (key, h, draw) => { const w = draw(cy, h); cells.set(key, [0, cy / T, w / S, (cy + h) / T, w / h]); cy += h + 6; };
    for (const t of words) put(t, 96, (y, h) => { x.font = '700 104px "Barlow Condensed", "Arial Narrow", sans-serif'; const w = Math.min(S, x.measureText(t).width + 8); x.fillText(t, 4, y + h / 2 + 6, S - 8); return w; });
    put('stripe', 8, (y, h) => { x.fillRect(0, y, 64, h); return 64; });
    put('pad', 200, (y, h) => { x.lineWidth = 10; x.strokeStyle = '#fff'; x.beginPath(); x.arc(100, y + 100, 88, 0, 7); x.stroke(); for (const k of [0, 1, 2]) { x.beginPath(); x.moveTo(60, y + 100 - 22 + k * 34); x.lineTo(100, y + 60 - 22 + k * 34); x.lineTo(140, y + 100 - 22 + k * 34); x.lineWidth = 14; x.stroke(); } return 200; });
    this.labelCells = cells; const tex = this.labelTex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
    const p = [], uv = [], c = [], idx = []; let n = 0;
    const quad = (o, r, u, cell, color, a) => { const [u0, v0, u1, v1] = cell, k = new THREE.Color(color); [[-.5, -.5, u0, v1], [.5, -.5, u1, v1], [.5, .5, u1, v0], [-.5, .5, u0, v0]].forEach(([s, t, U, V]) => { p.push(o[0] + r[0] * s + u[0] * t, o[1] + r[1] * s + u[1] * t, o[2] + r[2] * s + u[2] * t); uv.push(U, 1 - V); c.push(k.r, k.g, k.b, a); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
    for (const l of list) {
      if (l.face === 'stripe') { quad([l.x, l.y, l.z], [l.h, 0, 0], [0, 0, -0.12], cells.get('stripe'), l.color, l.alpha); continue; }
      const cell = cells.get(l.text), w = l.h * cell[4], h = l.h, o = [l.x, l.y, l.z];
      if (l.face === 'up') quad(o, [w, 0, 0], [0, 0, -h], cell, l.color, l.alpha);
      if (l.face === 'upw') quad(o, [0, 0, -w], [-h, 0, 0], cell, l.color, l.alpha);      // on the floor, read while walking west
      if (l.face === 's') quad(o, [w, 0, 0], [0, h, 0], cell, l.color, l.alpha);
      if (l.face === 'n') quad(o, [-w, 0, 0], [0, h, 0], cell, l.color, l.alpha);
      if (l.face === 'w') quad(o, [0, 0, w], [0, h, 0], cell, l.color, l.alpha);
      if (l.face === 'e') quad(o, [0, 0, -w], [0, h, 0], cell, l.color, l.alpha);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(idx); g.computeVertexNormals();
    this.labelMat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(g, this.labelMat); m.receiveShadow = true; m.renderOrder = 1; this.put(m);
  }

  _pads(list) {
    const cell = this.labelCells.get('pad');
    return this.pads = list.map(q => {
      const p = { ...q }; if (p.y === null) { const h = this.phys.ray({ x: p.x, y: 14, z: p.z }, { x: 0, y: -1, z: 0 }, 30, GROUP.staticOnly); p.y = h ? h.point.y : 0; p.n = h ? h.normal.clone() : null; }
      const g = new THREE.PlaneGeometry(p.r * 2, p.r * 2).rotateX(-Math.PI / 2), uv = g.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, cell[0] + uv.getX(i) * (cell[2] - cell[0]), 1 - (cell[1] + (1 - uv.getY(i)) * (cell[3] - cell[1])));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.labelTex, transparent: true, color: '#ffb347', depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.visible = !p.plain; m.position.set(p.x, p.y + 0.02, p.z); if (p.n) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.n); m.renderOrder = 1; this.scene.add(m); return { ...p, mesh: m, flash: 0 };
    });
  }

  _lights() {
    const sun = this.sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera, R = this.shadowR = 34; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 160; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.scene.add(sun, sun.target, this.hemi); this.shadows = new FarShadow(this.renderer); this.above = new FarShadow(this.renderer, 'gTop'); this.close = new Shadows(this.renderer, sun, this.group);
  }

  _sky() {
    this.air = new Sky(this.renderer); this.sky = this.air.mesh; this.scene.add(this.sky); this.scene.fog = new THREE.Fog('#fff', 60, 220); this.pmrem = new THREE.PMREMGenerator(this.renderer); this.env = {}; this.clouds = {};
  }
  /** Which theme counts: a map can insist on its own, or have a mood of its own as long as the player has not picked a look. */
  _key(name) { const k = map.theme && THEMES[map.theme] ? map.theme : map.mood && (name === 'lab' || this.night) ? map.mood : name; return !this.night || k === 'blackout' || k === 'blueprint' ? k : THEMES[k + '-night'] ? k + '-night' : 'lab-night'; }

  /** Make the reflections again after the graphics were taken away. */
  relight() { this.surf.again(); this.pmrem = new THREE.PMREMGenerator(this.renderer); this.env = {}; this.shadows.lost(); this.above.lost(); this.close.lost(); this.setTheme(this.theme); this.shade(); }
  setTheme(name) {
    this.theme = THEMES[name] ? name : 'lab'; const key = this.envKey = this._key(this.theme), t = THEMES[key], c = t.air, old = this.sunDir; this.t = t; const tex = this.clouds[c.pano] || null; if (c.pano && !tex) this.air.load(c.pano).then(p => { if (p) { this.clouds[c.pano] = p; delete this.env[key]; if (this.t === t) this.setTheme(this.theme); } });
    this.sun.color.set(t.sun[0]); this.sun.intensity = t.sun[1]; this.sunDir = new THREE.Vector3(...t.sun[2]).normalize(); this._share(); this.air.set(t, tex); this.scene.fog.color.setRGB(...c.fogC);
    this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2];
    gridUniforms.uMul.value.set(t.mul); gridUniforms.uMono.value = t.mono || 0; gridUniforms.uGlow.value = t.glow; gridUniforms.uGlowTint.value.set(t.tint); gridUniforms.uLineAmt.value = t.line;
    this.env[key] ||= this.air.around(this.pmrem); if (old && old.distanceTo(this.sunDir) > 0.01) this.shade();
    this.scene.environment = this.env[key]; this.scene.environmentIntensity = t.env; this.renderer.toneMappingExposure = t.exposure;
    const dim = new THREE.Color({ blackout: '#4a5a72', blueprint: '#8db4ee', sunset: '#fff0e4' }[key] || '#ffffff'); for (const m of this.mats.values()) m.color.copy(m.userData.base).multiply(dim);
    const own = t.gun || 1; game.viewEnv?.(this.env[key], t.env * 1.15 * own); gunShine(this.env[key], t.env * 1.3 * own); game.onTheme?.(t); game.probe?.apply();      // gun: what is in your hands gets light back from the snow, or it would be a black shape
  }

  /** On hills the ground is a thin sheet: lift out whatever was pushed through it. */
  _digUp() {
    const fix = (b, up) => { const p = b.translation(), y = map.h(p.x, p.z); if (p.y < y - 0.45 && Math.abs(p.x) < 62 && Math.abs(p.z) < 62) { b.setTranslation({ x: p.x, y: y + up, z: p.z }, true); b.setLinvel({ x: 0, y: 0.5, z: 0 }, true); } };
    for (const p of [...game.props.list, ...game.props.guns]) fix(p.body, 0.4); for (const n of game.npcs.list) if (n.rag) for (const r of n.rag.list) fix(r.body, 0.15);
  }

  update(dt, camPos) { tide.value += dt;
    this.time += dt; this.sky.position.copy(camPos); this.air.u.time.value = this.time; air.gCloud.value.z = this.time * 0.011; air.gCloud.value.w = this.time * 0.004; map.tick?.(this, dt); for (const f of this.flocks || []) f.step(dt * (game.timeScale ?? 1)); this._places(camPos); this._lamps(dt, camPos); if (this.fieldU) this.fieldU.cam.value.copy(camPos);
    if (map.uneven && (this.dugT = (this.dugT || 0) - dt) <= 0) { this.dugT = 0.25; this._digUp(); }
    // keep the shadow map around the player, snapped to texels so edges do not crawl
    const R = this.shadowR, texel = (R * 2) / this.sun.shadow.mapSize.x, d = this.sunDir, c = camPos;
    const right = this._r ||= new THREE.Vector3(), up = this._u ||= new THREE.Vector3(); right.set(d.z, 0, -d.x).normalize(); up.crossVectors(d, right);
    this.close.window(Math.round(c.dot(right) / texel), Math.round(c.dot(up) / texel), texel, right, up, d, map.half, (map.low ?? -5) - 4, (map.high ?? 27) + 20);
    for (const p of this.pads) { p.flash = damp(p.flash, 0, 5, dt); p.mesh.material.color.setRGB(1 + p.flash * 2, 0.55 + p.flash, 0.12 + p.flash); p.mesh.scale.setScalar(0.96 + 0.04 * Math.sin(this.time * 4) + p.flash * 0.15); }
  }

  /** Bake soft shading into the map (development only: tools/bake-ao.mjs saves the result to assets/map-ao.json). */
  bakeAO(rays = 64, R = 5) {
    const f = this.faces, out = new Uint8Array(f.count), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3(), d = new THREE.Vector3();
    const dirs = []; for (let i = 0; i < rays; i++) { const u = (i + 0.5) / rays, a = i * 2.399963, r = Math.sqrt(u); dirs.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]); }
    // faces are groups of 4 (tiles) or 3 (ramp sides): pull each corner towards the middle so rays never start inside a neighbour
    const isTri = new Uint8Array(f.count); for (let i = 0; i < f.i.length; i += 3) { /* tiles add 6 indices, triangles 3 */ }
    let v = 0; const idx = f.i; let k = 0; const groups = []; while (k < idx.length) { const s = Math.min(idx[k], idx[k + 1], idx[k + 2]); const quad = k + 3 < idx.length && Math.min(idx[k + 3], idx[k + 4], idx[k + 5]) === s; groups.push([s, quad ? 4 : 3]); k += quad ? 6 : 3; }
    for (const [s, m] of groups) {
      const cx = [0, 0, 0]; for (let q = 0; q < m; q++) for (let e = 0; e < 3; e++) cx[e] += f.p[(s + q) * 3 + e] / m;
      n.fromArray(f.n, s * 3); t.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(); b.crossVectors(n, t);
      for (let q = 0; q < m; q++) {
        o.fromArray(f.p, (s + q) * 3); o.set(o.x + (cx[0] - o.x) * 0.12, o.y + (cx[1] - o.y) * 0.12, o.z + (cx[2] - o.z) * 0.12).addScaledVector(n, 0.02);
        let occ = 0; for (const [x, y, z] of dirs) { d.set(0, 0, 0).addScaledVector(t, x).addScaledVector(b, y).addScaledVector(n, z); const h = this.phys.ray(o, d, R, GROUP.staticOnly); if (h) occ += Math.pow(1 - h.t / R, 0.7); }
        out[s + q] = Math.round(255 * clamp(1 - (occ / rays) * 1.05, 0.06, 1));
      }
    }
    return { count: f.count, ao: out };
  }
}
