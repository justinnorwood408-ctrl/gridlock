// Shared helpers and the one "game" object that every module hangs off.
import { THREE } from '../vendor/three.bundle.js';
export { THREE };
// How far a body reaches in the pose it is in takes thousands of sums, and here it only decides what is drawn first: its shape at rest, with room to move, will do.
THREE.SkinnedMesh.prototype.computeBoundingSphere = function () { const g = this.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); this.boundingSphere ??= new THREE.Sphere(); this.boundingSphere.copy(g.boundingSphere).applyMatrix4(this.bindMatrix).applyMatrix4(this.bindMatrixInverse); this.boundingSphere.radius *= 1.6; };

export const STEP = 1 / 60;                       // physics and movement run at a fixed 60 Hz
export const game = {                             // filled in by main.js
  time: 0, timeScale: 1, paused: true, started: false,
  opts: { god: false, bottomless: false, aiFrozen: false, ignorePlayer: false, gravity: 1, slow: false, falls: true },
};

export const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const DEG = Math.PI / 180;
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = list => list[(Math.random() * list.length) | 0];
export const fract = x => x - Math.floor(x);
export const wrapAngle = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = v3(0, 1, 0);

/** A damped spring that settles on a target; used for recoil, sway and flinches. */
export class Spring {
  constructor(stiffness = 180, damping = 18) { this.k = stiffness; this.c = damping; this.x = 0; this.v = 0; this.target = 0; }
  kick(v) { this.v += v; }
  update(dt) {
    // small sub-steps keep stiff springs stable on slow frames
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-(this.x - this.target) * this.k - this.v * this.c) * h; this.x += this.v * h; }
    return this.x;
  }
}

/** 1 while drawing onto the body camera's chip, which wants raw light instead of finished screen colours. */
export const rawLight = { value: 0 };
export const settings = Object.assign(
  { sens: 1, fov: 90, volume: 0.7, quality: 'auto', theme: 'lab', map: 'grid', night: false, gore: true, gory: 1, music: 0.8, touchLook: 1, touchSize: 1, touchAim: 0.6, buzz: true, invertY: false, toggleAds: false, bodycam: true, move: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1, cam: 1, aimer: 'cross', aimCol: '#ffffff', aimSize: 1, swear: true, phone: 'iphonex', stress: true, raw: true },
  (() => { try { const s = JSON.parse(localStorage.getItem('gridlock.settings') || '{}'); if (s.gore === false) { s.gory = 0; } delete s.gore; return s; } catch { return {}; } })());
export const saveSettings = () => { try { localStorage.setItem('gridlock.settings', JSON.stringify(settings)); } catch { /* private mode: fine */ } };

/** Phones and tablets: their browser shuts the game down when it holds too much, so everything there is loaded small. light: it was too much even so.
    'busy' stays behind when the phone closes the page in the middle of loading. */
export const lite = matchMedia('(hover: none) and (pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /iPhone|iPad|Android|Macintosh/.test(navigator.userAgent));
export const light = lite && (() => { try { if (localStorage.getItem('gridlock.busy')) localStorage.setItem('gridlock.light', '1'); localStorage.setItem('gridlock.busy', '1'); return !!localStorage.getItem('gridlock.light'); } catch { return false; } })();
export const MAXPIC = light ? 256 : lite ? 512 : 4096;
