// What the story puts into the world: the five keys, the black door with its five locks, and the light that takes you on.
import { THREE, game, damp } from './core.js';
import { mergeGeometries } from '../vendor/three.bundle.js';

const PI = Math.PI, clock = { value: 0 }, HUE = ['#ffffff', '#ff9a3c', '#57daf6', '#a6e07a', '#ff6250', '#cfe4ff'];
const join = L => mergeGeometries(L.map(g => (g.index ? g.toNonIndexed() : g)));
const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
/** Light in the air: streaks that rise in a round column, thin at the top. */
const beamMat = (color, k = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: clock, c: { value: new THREE.Color(color) }, k: { value: k } },
  vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-m.xyz))); gl_Position = projectionMatrix * m; }',
  fragmentShader: `varying vec2 vU; varying float vF; uniform float t, k; uniform vec3 c; float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(vec2(mod(i.x, w), i.y)), h(vec2(mod(i.x + 1.0, w), i.y)), f.x), mix(h(vec2(mod(i.x, w), i.y + 1.0)), h(vec2(mod(i.x + 1.0, w), i.y + 1.0)), f.x), f.y); }
    void main(){ float s = n(vec2(vU.x * 34.0, vU.y * 2.6 - t * 0.9), 34.0) * 0.6 + n(vec2(vU.x * 90.0, vU.y * 5.0 - t * 1.7), 90.0) * 0.4, a = pow(1.0 - vU.y, 1.6) * smoothstep(0.0, 0.03, vU.y) * (0.25 + 0.9 * smoothstep(0.35, 0.85, s)) * smoothstep(0.0, 0.55, vF); gl_FragColor = vec4(c * a * k, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const glowMat = color => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: clock, c: { value: new THREE.Color(color) }, k: { value: 1 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vU; uniform vec3 c; uniform float t, k; void main(){ float d = length(vU), r = smoothstep(0.03, 0.0, abs(fract(d * 2.5 - t * 0.35) - 0.5) - 0.02) * 0.35; gl_FragColor = vec4(c * k * (pow(max(0.0, 1.0 - d), 2.2) + r * smoothstep(1.0, 0.7, d)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });

/** A key: a ring with the grid cut into it, a shaft, two teeth. It floats and turns. */
let keyG; const keyShape = () => (keyG ||= join([new THREE.TorusGeometry(0.085, 0.017, 12, 40), ...[-0.026, 0.026].flatMap(o => [move(new THREE.BoxGeometry(0.012, 0.15, 0.014), o, 0, 0), move(new THREE.BoxGeometry(0.15, 0.012, 0.014), 0, o, 0)]), move(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 14), 0, -0.19, 0), move(new THREE.BoxGeometry(0.05, 0.022, 0.016), 0.03, -0.235, 0), move(new THREE.BoxGeometry(0.036, 0.022, 0.016), 0.025, -0.275, 0), move(new THREE.TorusGeometry(0.018, 0.006, 8, 18), 0, -0.105, 0, PI / 2)]));
export class Key {
  constructor(i, at) { this.at = at.clone(); const c = HUE[i] || HUE[1], g = this.g = new THREE.Group(); this.k = new THREE.Mesh(keyShape(), new THREE.MeshStandardMaterial({ color: '#e0b24a', metalness: 0.95, roughness: 0.24, emissive: c, emissiveIntensity: 0.35 })); this.k.position.y = 1.12; this.k.castShadow = true; this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.3, 40, 1, true).translate(0, 1.15, 0), beamMat(c, 0.55)); this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-PI / 2).translate(0, 0.03, 0), glowMat(c)); g.add(this.k, this.beam, this.floor); g.position.copy(at); game.scene.add(g); this.t = 0; }
  frame(dt) { this.t += dt; this.k.rotation.y += dt * 1.5; this.k.position.y = 1.12 + Math.sin(this.t * 2) * 0.045; }
  dispose() { this.g.removeFromParent(); this.k.material.dispose(); this.beam.material.dispose(); this.floor.material.dispose(); }
}
/** The way out of a world. */
export class Light {
  constructor(at) { this.at = at.clone(); const g = this.g = new THREE.Group(); this.a = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.0, 11, 64, 1, true).translate(0, 5.5, 0), beamMat('#ffe3ae', 1.5)); this.b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 8, 48, 1, true).translate(0, 4, 0), beamMat('#ffffff', 1.3)); this.floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-PI / 2).translate(0, 0.04, 0), glowMat('#ffdf9e')); g.add(this.a, this.b, this.floor); g.position.copy(at); game.scene.add(g); this.k = 0; }
  frame(dt) { this.k = damp(this.k, 1, 1.6, dt); this.a.material.uniforms.k.value = 1.5 * this.k; this.b.material.uniforms.k.value = 1.3 * this.k; this.floor.material.uniforms.k.value = this.k; this.a.rotation.y += dt * 0.15; this.b.rotation.y -= dt * 0.3; }
  dispose() { this.g.removeFromParent(); for (const m of [this.a, this.b, this.floor]) { m.geometry.dispose(); m.material.dispose(); } }
}
/** The black door. keys: how many of its five locks are lit; open(): the front turns into light. */
export class Door {
  constructor(at, keys = 0) {
    this.at = at.clone(); this.n = keys; this.k = 0; this.want = 0; const g = this.g = new THREE.Group(), steel = this.steel = new THREE.MeshStandardMaterial({ color: '#0c0e12', roughness: 0.32, metalness: 0.75 });
    const frame = new THREE.Mesh(join([move(new THREE.BoxGeometry(0.34, 3.7, 0.6), -1.17, 1.85, 0), move(new THREE.BoxGeometry(0.34, 3.7, 0.6), 1.17, 1.85, 0), move(new THREE.BoxGeometry(2.68, 0.36, 0.6), 0, 3.7, 0), move(new THREE.BoxGeometry(3.3, 0.14, 1.5), 0, 0.07, 0.25), move(new THREE.BoxGeometry(2.1, 3.4, 0.1), 0, 1.8, -0.2)]), steel); frame.castShadow = frame.receiveShadow = true;
    this.u = { t: clock, k: { value: 0 } }; const face = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 3.4).translate(0, 1.83, -0.13), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 vU; uniform float t, k; void main(){ vec2 p = (vU - 0.5) * vec2(2.02, 3.4), q = abs(fract(p * 3.0 + 0.5) - 0.5); float line = 1.0 - smoothstep(0.012, 0.03, min(q.x, q.y)), w = 0.35 + 0.25 * sin(t * 1.4 + p.y * 3.0); vec3 c = vec3(0.008, 0.009, 0.012) + vec3(1.0, 0.45, 0.1) * line * w; float r = length(p * vec2(1.0, 0.62)); c = mix(c, vec3(1.0, 0.86, 0.6) * (1.2 + 1.6 * exp(-r * 1.6)) + 0.3 * sin(r * 14.0 - t * 5.0) * vec3(1.0, 0.7, 0.3), smoothstep(r * 0.55 + 0.02, r * 0.55 + 0.16, k * 1.4)); gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
    this.locks = Array.from({ length: 5 }, (_, i) => { const m = new THREE.MeshStandardMaterial({ color: '#1a1c21', roughness: 0.4, metalness: 0.8, emissive: HUE[i + 1], emissiveIntensity: 0 }), o = new THREE.Mesh(join([new THREE.TorusGeometry(0.1, 0.022, 10, 32), move(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 24), 0, 0, 0, PI / 2)]), m); o.position.set(1.17, 0.85 + i * 0.52, 0.32); g.add(o); return { m, k: 0 }; });
    g.add(frame, face); g.position.copy(at); game.scene.add(g); this.col = game.phys.staticBox(at.x, at.y + 1.9, at.z - 0.1, 1.35, 1.9, 0.22); this.light(keys, true);
  }
  light(n, now) { this.n = n; if (now) this.locks.forEach((l, i) => { l.k = i < n ? 1 : 0; }); }
  open() { this.want = 1; }
  frame(dt) { this.k = damp(this.k, this.want, 0.9, dt); this.u.k.value = this.k; this.locks.forEach((l, i) => { l.k = damp(l.k, i < this.n ? 1 : 0, 6, dt); l.m.emissiveIntensity = 1.6 * l.k * (0.85 + 0.15 * Math.sin(clock.value * 3 + i)); }); }
  dispose() { this.g.removeFromParent(); this.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); const c = this.col; if (c) try { game.phys.world.removeCollider(c.isValid ? c : c.col || c, true); } catch { /* went with the map */ } }
}
export const tickProps = dt => { clock.value += dt; };
