// Slow motion, your way: the world crawls, you don't, and you leave green copies of yourself behind.
import { THREE, game, v3, clamp, damp, smoothstep } from './core.js';
import { Rig } from './rig.js';

const LIFE = 0.95, EVERY = 0.085, MAX = 14, _a = v3(), _b = v3(), _m = new THREE.Matrix4();

/** See-through green, bright at the edges, so every copy reads as a body. */
function ghostMat() {
  return new THREE.ShaderMaterial({ uniforms: { o: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'uniform float o; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); f = pow(f, 1.6); vec3 c = mix(vec3(0.05, 0.55, 0.35), vec3(0.75, 1.0, 0.9), f); gl_FragColor = vec4(c, o * (0.16 + 0.7 * f)); }' });
}

export class Rush {
  constructor(scene) { this.scene = scene; this.ghosts = []; this.rig = null; this.t = 0; this.k = 0; this.els = [document.getElementById('rush'), document.getElementById('rushv')]; }
  /** Is it on right now: slow motion, not in VR, nothing else holding the clock. */
  get on() { return game.opts.slow && !game.xr?.on && !game.deathcam?.on && !game.takedown?.on && !(game.moves?.slowT > 0) && !game.heavy?.flying && !game.player?.dead; }
  _make() {
    const r = this.rig = new Rig(game.npcs.me); r.setLod(2); r.root.visible = false; this.scene.add(r.root); r.setGun(game.weapon.id || 'fennec'); r.gunId = game.weapon.id; r.gunRoot.visible = true;
    this.src = r.lods[2][0]; const g = this.src.geometry; this.n = g.attributes.position.count; this.index = g.index;
  }
  _ghost() {
    let G = this.ghosts.find(x => x.t >= LIFE);
    if (!G) {
      if (this.ghosts.length >= MAX) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3)); geo.setIndex(this.index);
      const mat = ghostMat(), body = new THREE.Mesh(geo, mat), root = new THREE.Group();
      body.frustumCulled = false; root.add(body); this.scene.add(root); G = { root, body, mat, guns: [], t: LIFE, at: v3() }; this.ghosts.push(G);
    }
    // freeze the puppet's pose into this copy
    const s = this.src, P = G.body.geometry.attributes.position, A = P.array; this.rig.root.updateMatrixWorld(true);
    for (let i = 0; i < this.n; i++) { s.getVertexPosition(i, _a).applyMatrix4(s.matrixWorld); A[i * 3] = _a.x; A[i * 3 + 1] = _a.y; A[i * 3 + 2] = _a.z; }
    P.needsUpdate = true; G.body.geometry.computeVertexNormals(); G.body.geometry.computeBoundingSphere();
    for (const m of G.guns) m.removeFromParent(); G.guns.length = 0;
    this.rig.gun[1]?.traverse(o => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, G.mat); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.frustumCulled = false; G.root.add(m); G.guns.push(m); });
    G.t = 0; G.at.copy(this.rig.root.position).y += 1.2; G.root.visible = true;
  }
  /** Once per picture, in real seconds. */
  frame(rdt) {
    const on = this.on; this.k = damp(this.k, on ? 1 : 0, 6, rdt); for (const e of this.els) if (e) { e.style.opacity = this.k.toFixed(3); e.hidden = this.k < 0.01; }
    for (const G of this.ghosts) { if (G.t >= LIFE) continue; G.t += rdt; const d = game.camera.position.distanceTo(G.at); const o = G.t >= LIFE ? 0 : (1 - G.t / LIFE) ** 1.2 * smoothstep(d, 0.7, 1.9); G.mat.uniforms.o.value = o; G.root.visible = o > 0.003; }
    if (!on || !game.npcs?.me) return; if (!this.rig) this._make();
    const p = game.player, r = this.rig, v = _b.copy(p.vel); v.y = 0; const sp = v.length(), yaw = p.yaw + Math.PI, sn = Math.sin(yaw), cs = Math.cos(yaw), bx = v.x * cs - v.z * sn, bz = v.x * sn + v.z * cs, l = Math.hypot(bx, bz) || 1;
    if (r.gunId !== game.weapon.id && game.weapon.id) { r.setGun(game.weapon.id); r.gunId = game.weapon.id; r.setLod(2); }
    r.root.position.copy(p.pos); r.root.rotation.set(0, yaw, 0);
    r.pose({ dt: rdt, speed: p.grounded ? sp : 0, dirX: bx / l, dirZ: sp > 0.05 ? bz / l : 1, turn: 0, aim: 1, aimPitch: clamp(p.pitch, -1, 1) * 0.8, aimYaw: 0, armed: true, lookY: 0, lookP: 0, crouch: p.height < 1.5 ? 1 : 0, cower: 0, ground: null });
    this.t += rdt; if (sp > 1.4 && this.t >= EVERY) { this.t = 0; this._ghost(); }
  }
}
