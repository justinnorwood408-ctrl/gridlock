// The soft dark patch where a body touches the ground. Without it people in the shade seem to hang in the air. One draw call for everybody.
import { THREE, game, clamp, v3 } from './core.js';
import { GROUP } from './physics.js';

const MAX = 72, FAR = 24, DOWN = v3(0, -1, 0), UP = v3(0, 1, 0), _a = v3(), _b = v3(), _q = new THREE.Quaternion(), _s = v3(), _m = new THREE.Matrix4();
export class Underfoot {
  constructor(scene) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false, vertexShader: 'attribute float aK; varying float vK; varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vK; varying vec2 vU; void main(){ float d = 1.0 - dot(vU, vU); if (d <= 0.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, vK * d * d); }' });
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aK', this.k); const o = this.mesh = new THREE.InstancedMesh(g, m, MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.renderOrder = -1; o.count = 0; o.name = 'underfoot'; scene.add(o); this.n = 0;
  }
  /** x, z: where; y: the ground there; N: which way the ground faces; r: how big; k: how dark. */
  _put(x, y, z, N, r, k) { if (this.n >= MAX || k < 0.02) return; _q.setFromUnitVectors(UP, N); _m.compose(_a.set(x, y + 0.016, z), _q, _s.set(r, 1, r)); this.mesh.setMatrixAt(this.n, _m); this.k.array[this.n++] = k; }
  /** The ground under somebody, looked up again when he has moved. */
  _ground(n, x, y, z) {
    const G = n.under ||= { x: 1e9, z: 1e9, h: 1e9, y: 0, N: v3(0, 1, 0), on: false }; if (Math.abs(G.x - x) + Math.abs(G.z - z) + Math.abs(G.h - y) > 0.12) { const h = game.phys.ray(_b.set(x, y + 0.6, z), DOWN, 1.9, GROUP.ground); G.x = x; G.z = z; G.h = y; G.on = !!h; if (h) { G.y = h.point.y; G.N.copy(h.normal); if (G.N.y < 0.5) G.N.set(0, 1, 0); } } return G.on ? G : null;
  }
  frame() {
    this.n = 0; const e = game.camera.position, soft = game.lens?.deep ? 0.55 : 1; for (const n of game.npcs.list) {
      if (n.hidden || n.gone || n.disposed) continue; const R = n.rag, c = R ? R.center : n.pos, d = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z); if (d > FAR || this.n > MAX - 5) continue; const f = n.set && n.fadeDir ? clamp(n.fadeT / (n.fadeDur || 1), 0, 1) : 1, k = 0.66 * soft * clamp((FAR - d) / 8, 0, 1) * (n.fadeDir < 0 ? 1 - f : f);
      if (R) { for (const [b, r] of [['chest', 0.42], ['root', 0.4], ['head', 0.2]]) { const p = R.bodies[b]?.p1; if (!p) continue; const U = (n.unders ||= {})[b] ||= {}, G = this._ground(U, p.x, p.y, p.z); if (G) this._put(p.x, G.y, p.z, G.N, r, k * clamp(1 - (p.y - G.y - 0.12) / 0.55, 0, 1)); } continue; }
      const G = this._ground(n, c.x, c.y, c.z); if (!G) continue; const rig = n.rig, P = rig.P, q = rig.root.quaternion, o = rig.root.position; for (const s of ['L', 'R']) for (const [b, r, h0] of [['ball', 0.19, 0.03], ['knee', 0.21, 0.12]]) { const p = P[b + s]; if (!p) continue; _b.copy(p).applyQuaternion(q).add(o); const y = G.y - ((_b.x - G.x) * G.N.x + (_b.z - G.z) * G.N.z) / G.N.y, up = _b.y - y - h0; if (up < 0.3) this._put(_b.x, y, _b.z, G.N, r + 0.1 * clamp(up / 0.3, 0, 1), k * clamp(1 - up / 0.3, 0, 1)); }
    }
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true; }
  }
}
