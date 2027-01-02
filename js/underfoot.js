// The soft dark patch where a body touches the ground. Without it people in the shade seem to hang in the air. One draw call for everybody.
import { THREE, game, clamp, damp, lerp, v3 } from './core.js';
import { GROUP } from './physics.js';

const MAX = 96, FAR = 24, DOWN = v3(0, -1, 0), _b = v3(), _x = v3(), _y = v3(), _z = v3(), _m = new THREE.Matrix4(), A = v3(), B = v3(), K = v3(), C = v3();
const fresh = () => ({ x: 1e9, z: 1e9, h: 1e9, y: 0, N: v3(0, 1, 0), on: false, sun: 0, lit: -1 });
export class Underfoot {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, vertexShader: 'attribute float aK; varying float vK; varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vK; varying vec2 vU; void main(){ float d = 1.0 - dot(vU, vU); if (d <= 0.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, vK * d * d); }' });
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', this.k); const o = this.mesh = new THREE.InstancedMesh(g, m, MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.renderOrder = -1; o.count = 0; o.name = 'underfoot'; scene.add(o); this.n = 0;
  }
  /** x, z: where; y: the ground there; N: which way the ground faces; (dx, dz): which way the patch points; r, w: half its length and width; k: how dark. */
  _put(x, y, z, N, dx, dz, r, w, k) {
    if (this.n >= MAX || k < 0.02) return; _z.set(dx, 0, dz).addScaledVector(N, -(dx * N.x + dz * N.z)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1).addScaledVector(N, -N.z); _z.normalize(); _x.crossVectors(N, _z).multiplyScalar(w); _m.makeBasis(_x, _y.copy(N), _z.multiplyScalar(r)).setPosition(x, y + 0.016, z); this.mesh.setMatrixAt(this.n, _m); this.k.array[this.n++] = k;
  }
  /** The ground under somebody and whether the sun gets there, looked up again when he has moved. */
  _ground(G, x, y, z, dt) {
    if (Math.abs(G.x - x) + Math.abs(G.z - z) + Math.abs(G.h - y) > 0.12) {
      const h = game.phys.ray(_b.set(x, y + 0.6, z), DOWN, 1.9, GROUP.ground), s = game.world.sunDir; G.x = x; G.z = z; G.h = y; G.on = !!h; if (h) { G.y = h.point.y; G.N.copy(h.normal); if (G.N.y < 0.5) G.N.set(0, 1, 0); G.sun = s && s.y > 0.05 && !game.phys.ray(_b.set(x, G.y + 0.1, z), s, 70, GROUP.sight) ? 1 : 0; }
    }
    G.lit = G.lit < 0 ? G.sun : damp(G.lit, G.sun, 7, dt); return G.on ? G : null;
  }
  frame(dt = 0.016) {
    this.n = 0; const e = game.camera.position, soft = game.lens?.deep ? 0.55 : 1, bright = 0.62 * clamp((game.world.sun?.intensity ?? 4) / 4.3, 0, 1);   // in the sun the light from the sky matters less, and with it this shade
    for (const n of game.npcs.list) {
      if (n.hidden || n.gone || n.disposed) continue; const R = n.rag, c = R ? R.center : n.pos, d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z); if (d > FAR || this.n > MAX - 6) continue; const f = n.set && n.fadeDir ? clamp(n.fadeT / (n.fadeDur || 1), 0, 1) : 1, k0 = 0.68 * soft * clamp((FAR - d) / 8, 0, 1) * (n.fadeDir < 0 ? 1 - f : f);
      if (R) { for (const [b, r] of [['chest', 0.42], ['root', 0.4], ['head', 0.2]]) { const p = R.bodies[b]?.p1; if (!p) continue; const G = this._ground((n.unders ||= {})[b] ||= fresh(), p.x, p.y, p.z, dt); if (G) this._put(p.x, G.y, p.z, G.N, 0, 1, r, r, k0 * (1 - bright * G.lit) * clamp(1 - (p.y - G.y - 0.12) / 0.55, 0, 1)); } continue; }
      const G = this._ground(n.under ||= fresh(), c.x, c.y, c.z, dt); if (!G) continue; const P = n.rig.P, q = n.rig.root.quaternion, o = n.rig.root.position, k = k0 * (1 - bright * G.lit), at = (p, out) => out.copy(p).applyQuaternion(q).add(o), low = p => G.y - ((p.x - G.x) * G.N.x + (p.z - G.z) * G.N.z) / G.N.y;
      for (const s of ['L', 'R']) {
        // the shoe: all of it, or only its front when the heel is up
        at(P['ankle' + s], A); at(P['ball' + s], B); const y = low(B), up = B.y - y, heel = clamp((A.y - low(A) - 0.095) / 0.1, 0, 1), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1, m = 0.5 * (1 - heel), on = (0.03 + 0.03 * heel) / l; if (up < 0.26) this._put(lerp(B.x, A.x, m) + dx * on, y, lerp(B.z, A.z, m) + dz * on, G.N, dx, dz, lerp(0.235, 0.15, heel), 0.135, k * clamp(1 - up / 0.26, 0, 1));
        // a knee on the ground, along the shin
        at(P['knee' + s], K); const yk = low(K), uk = K.y - yk - 0.055; if (uk < 0.24) { const ax = A.x - K.x, az = A.z - K.z, al = Math.hypot(ax, az) || 1; this._put(K.x + ax / al * 0.05, yk, K.z + az / al * 0.05, G.N, ax, az, 0.2, 0.15, k * clamp(1 - uk / 0.24, 0, 1)); }
      }
      if (G.lit < 0.98) { at(P.root, C); this._put(C.x, low(C), C.z, G.N, 0, 1, 0.55, 0.55, k0 * 0.34 * (1 - G.lit)); }   // and the whole of him keeps some light from the floor
    }
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true; }
  }
}
