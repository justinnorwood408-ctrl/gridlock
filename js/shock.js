// The pressure wave of a blast. It leaves the fireball as a ring of thrown-up dust and a ripple in the air, rolls outwards, and
// whatever it reaches gets it a moment later the further away it is: a thump through the camera, your ears ringing and the
// world going muffled, a stumble, a white-out up close, dust shaken down from the ceiling indoors, loose things rocked.
// It gets weaker with distance: right next to it you are flattened, across the street you flinch.
import { THREE, game, clamp, rand, v3 } from './core.js';
import { SHAPE } from './fx.js';
import { GROUP } from './physics.js';
import { SORTS, stuffAt } from './stuff.js';

const SPEED = 95;        // metres a second: slower than real sound, so you can see it coming
const _a = v3(), _b = v3();
const RING = `varying vec2 vUv; uniform float t, a; void main(){ float d = length(vUv - 0.5) * 2.0; float band = smoothstep(0.62, 0.9, d) * (1.0 - smoothstep(0.9, 1.0, d));
  float g = atan(vUv.y - 0.5, vUv.x - 0.5), rag = 0.6 + 0.25 * sin(g * 23.0 + d * 9.0) + 0.15 * sin(g * 57.0 - d * 14.0); gl_FragColor = vec4(vec3(0.42, 0.38, 0.33), band * a * rag); }`;
const AIR = `varying vec3 vN, vV; uniform float a; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 8.0); gl_FragColor = vec4(vec3(1.0, 0.97, 0.92), f * a); }`;

export class Shock {
  constructor(scene) {
    this.scene = scene; this.waves = []; this.flash = document.getElementById('blastflash');
    const ring = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shell = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    this.pool = []; for (let i = 0; i < 4; i++) {
      const g = new THREE.Mesh(ring, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: RING, transparent: true, depthWrite: false }));
      const s = new THREE.Mesh(shell, new THREE.ShaderMaterial({ uniforms: { a: { value: 0 } }, vertexShader: 'varying vec3 vN, vV; void main(){ vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -w.xyz; gl_Position = projectionMatrix * w; }', fragmentShader: AIR, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      g.visible = s.visible = false; g.frustumCulled = s.frustumCulled = false; g.renderOrder = s.renderOrder = 5; scene.add(g, s); this.pool.push({ g, s, busy: false });
    }
  }
  /** A blast at c with radius R (where it kills) and push `power`. */
  blast(c, R, power = 10) {
    const P = game.player, far = R * 6; let m = this.pool.find(q => !q.busy); if (!m) m = this.pool[0];
    const ground = game.phys?.ray(_a.copy(c).setY(c.y + 0.3), _b.set(0, -1, 0), 3, GROUP.staticOnly), y = ground ? ground.point.y + 0.06 : c.y;
    m.busy = true; m.g.visible = m.s.visible = true; m.g.position.set(c.x, y, c.z); m.s.position.set(c.x, y, c.z);
    this.waves.push({ c: c.clone(), y, R, power, far, t: 0, r: 0, m, col: ground ? (SORTS[stuffAt(ground.point, ground.normal, ground.owner)] || SORTS.stone).dust[0] : [0.4, 0.37, 0.33], hit: !P || P.dead, d: P ? P.eyePos(_a).distanceTo(c) : 1e9, dust: 0 });
  }
  reset() { for (const w of this.waves) { w.m.busy = false; w.m.g.visible = w.m.s.visible = false; } this.waves = []; this.white(0); }
  white(k) { if (this.flash) this.flash.style.opacity = k > 0.01 ? k.toFixed(2) : '0'; }
  frame(dt) {
    if (dt <= 0) return; this.fl = Math.max(0, (this.fl || 0) - dt * 1.6); this.white(this.fl);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt; w.r = SPEED * w.t; const k = w.r / w.far;
      // the ring of dust along the ground and the ripple in the air
      const gr = Math.max(0.5, w.r); w.m.g.scale.setScalar(gr); w.m.g.material.uniforms.a.value = clamp(1 - k, 0, 1) * 0.3 * clamp(w.t * 20, 0, 1);
      const sr = Math.min(w.r * 1.15, w.R * 3.5); w.m.s.scale.setScalar(Math.max(0.5, sr)); w.m.s.material.uniforms.a.value = clamp(1 - sr / (w.R * 3.5), 0, 1) * 0.16;
      if (w.r < w.far * 0.7 && (w.dust += dt) > 0.03) { w.dust = 0; this._kick(w); }
      if (!w.hit && w.r >= w.d) { w.hit = true; this._reach(w); }
      if (k >= 1) { w.m.busy = false; w.m.g.visible = w.m.s.visible = false; this.waves.splice(i, 1); }
    }
  }
  /** Dust thrown up where the wave front is crossing the ground. */
  _kick(w) {
    const P = game.fx?.parts; if (!P) return; const n = Math.round(clamp(10 - w.r / w.R * 1.5, 3, 10)), fade = clamp(1 - w.r / w.far, 0, 1);
    for (let i = 0; i < n; i++) { const a = rand(6.283), x = w.c.x + Math.cos(a) * w.r, z = w.c.z + Math.sin(a) * w.r, g = rand(0.62, 0.95), c = w.col; P.emit(x, w.y + 0.15, z, Math.cos(a) * rand(2, 5) * fade, rand(0.6, 2.2) * fade, Math.sin(a) * rand(2, 5) * fade, [c[0] * g, c[1] * g, c[2] * g], { life: rand(0.8, 1.6), size: rand(0.4, 0.9) * (0.5 + fade), size1: rand(1.6, 2.8) * (0.5 + fade), drag: 2.6, grav: -0.2, shape: SHAPE.smoke, alpha: 0.4 * fade, spin: rand(-1, 1) }); }
  }
  /** The wave gets to you. */
  _reach(w) {
    const P = game.player; if (!P || P.dead) return; const d = w.d, k = clamp(1 - (d - w.R * 0.35) / (w.far - w.R * 0.35), 0, 1); if (k <= 0) return;
    const k2 = k * k;
    P.shake(0.25 + 1.2 * k2); P.rig.jolt(0.4 + 1.6 * k2); game.lens?.jolt(0.3 + 1.2 * k2);
    // a stumble away from the blast, beyond where the blast itself already threw you
    if (d > w.R) { _a.copy(P.pos).sub(w.c).setY(0).normalize(); P.impulse(_a.multiplyScalar(w.power * 0.32 * k2).add(_b.set(0, w.power * 0.05 * k2, 0))); }
    P.punch.z.kick(rand(-1, 1) * 1.6 * k); P.punch.x.kick(rand(0.4, 1) * 1.2 * k);
    // up close the world goes white for a moment
    if (k > 0.55) this.fl = Math.max(this.fl || 0, (k - 0.55) * 1.6);
    // ears: everything muffled and a ring that fades out
    game.audio?.deafen(k);
    game.stress?.add(0.15 + 0.6 * k);
    if (navigator.vibrate && game.touch) try { navigator.vibrate(Math.round(60 + 200 * k)); } catch { /* not allowed */ }
    // indoors: dust and grit sifting down from the ceiling
    const ceil = game.phys?.ray(P.eyePos(_a), _b.set(0, 1, 0), 6, GROUP.staticOnly); if (ceil && game.fx) { const h = ceil.point; for (let i = 0; i < Math.round(8 + 24 * k); i++) { const x = h.x + rand(-3, 3), z = h.z + rand(-3, 3), g = rand(0.45, 0.6); game.fx.parts.emit(x, h.y - 0.05, z, rand(-0.2, 0.2), rand(-0.3, 0), rand(-0.2, 0.2), [g, g * 0.95, g * 0.88], { life: rand(1.5, 3), size: rand(0.05, 0.25), size1: rand(0.4, 1), drag: 1.5, grav: rand(1, 3), shape: SHAPE.smoke, alpha: 0.35, spin: rand(-1, 1) }); } }
  }
}
