// The sun's shadows near you. What stands still is drawn once into squares that are kept and only made when you come near a new one; for each picture
// the squares around you are copied and just the things that move are drawn on top.
import { THREE, game, lite } from './core.js';
import { see, TILE, SUN, ALL } from './see.js';

const N8 = 8, SIDE = 10;                                    // squares across the shadow map, and how many are kept each way: some are always ready ahead of you
const mod = (a, n) => ((a % n) + n) % n, _v = new THREE.Vector4();

/** A picture that only keeps distances. */
function depthOnly(w, h) {
  const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }), d = t.depthTexture = new THREE.DepthTexture(w, h, lite ? THREE.UnsignedShortType : THREE.UnsignedIntType);
  d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.mine = true; return t;
}

export class Shadows {
  constructor(renderer, sun, group) {
    this.r = renderer; this.sun = sun; this.group = group; this.key = ''; this.have = new Float64Array(SIDE * SIDE * 2).fill(NaN); this.stale = new Uint8Array(SIDE * SIDE); this.drawn = 0; this.on = false;
    const L = this.L = new THREE.DirectionalLight('#fff', 1), S = L.shadow; L.castShadow = true; S._frameExtents = new THREE.Vector2(SIDE, SIDE); S._viewports = [this.view = new THREE.Vector4(0, 0, 1, 1)]; S.bias = S.normalBias = 0; S.autoUpdate = true;
    this.room = new THREE.Scene(); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.eye.layers.enableAll(); const dot = this.dot = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); dot.frustumCulled = false; this.room.add(dot); this.tiny = new THREE.WebGLRenderTarget(1, 1);
    this.near = { box: (B, i = 0) => this._in(B[i], B[i + 1], B[i + 2], B[i + 3], B[i + 4], B[i + 5]), ball: (x, y, z, r, h = r) => this._in(x, y, z, r, h, r) };
    this._hook();
  }
  /** Our own way of drawing the sun's shadows, put in front of the usual one. A graphics card that forgot everything gets a new one, so this is done again then. */
  _hook() {
    const renderer = this.r, sun = this.sun, L = this.L, M = renderer.shadowMap; if (this.M === M) return; this.M = M; const draw = M.render, me = this;
    M.render = function (lights, scene, camera) {
      const mine = me.on && M.needsUpdate && see.pass !== ALL && (lights[0] === sun || lights[0] === L); if (!mine) return draw.call(this, lights, scene, camera);
      const was = see.pass, clear = renderer.clear, C = renderer.state.buffers.color, squares = lights[0] === L; if (!squares) { see.pass = SUN; see.sunlit(me.near); } renderer.clear = () => (squares ? me._wipe() : me._paste()); C.setMask(false); C.setLocked(true);
      try { draw.call(this, lights, scene, camera); } finally { renderer.clear = clear; C.setLocked(false); C.setMask(true); see.pass = was; }
    };
  }
  /** Everything has to be drawn again: a new map, or another sun. */
  reset() { this.have.fill(NaN); this.stale.fill(0); }
  lost() { this._hook(); this.reset(); this.L.shadow.map?.dispose(); this.L.shadow.map = null; this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.key = ''; }
  /** Put the sun's window over (a, b), counted in shadow dots along right and up. half, low, high: how far the map reaches. */
  window(a, b, dot, right, up, d, half, low, high) {
    const S = this.sun.shadow, n = S.mapSize.x, H = half + 26, flat = (Math.abs(d.x) + Math.abs(d.z)) * H, top = flat + Math.max(d.y * high, d.y * low) + 12, bottom = -flat + Math.min(d.y * high, d.y * low) - 12, key = [n, dot, d.x, d.y, d.z, top, bottom].join();
    if (key !== this.key) { this.key = key; this.reset(); this.n = n; this.T = n / N8; this.dot1 = dot; this.top = top; this.far = top - bottom; const c = S.camera; c.near = 1; c.far = this.far + 1; c.updateProjectionMatrix(); S.bias = -0.0636 / this.far; const s = this.L.shadow; s.mapSize.set(this.T, this.T); s.camera.near = 1; s.camera.far = c.far; }
    this.right = right; this.up = up; this.d = d; this.x0 = a - n / 2; this.y0 = b - n / 2; const p = this.sun.position, t = this.sun.target.position; p.set(0, 0, 0).addScaledVector(right, a * dot).addScaledVector(up, b * dot).addScaledVector(d, top + 1); t.copy(p).addScaledVector(d, -10); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }
  /** Something that stood still has changed inside this box (middle, half sizes): draw its squares again when there is time. */
  dirty(x, y, z, a, b, c) { if (!this.key) return; const r = this.right, u = this.up, s = this.T * this.dot1, X = x * r.x + y * r.y + z * r.z, Y = x * u.x + y * u.y + z * u.z, w = Math.abs(r.x) * a + Math.abs(r.y) * b + Math.abs(r.z) * c, h = Math.abs(u.x) * a + Math.abs(u.y) * b + Math.abs(u.z) * c; for (let j = Math.floor((Y - h) / s); j <= Math.floor((Y + h) / s); j++) for (let i = Math.floor((X - w) / s); i <= Math.floor((X + w) / s); i++) { const k = this._slot(i, j); if (this.have[k * 2] === i && this.have[k * 2 + 1] === j) this.stale[k] = 1; } }
  _in(x, y, z, a, b, c) { const r = this.right, u = this.up, q = this.dot1, X = (x * r.x + y * r.y + z * r.z) / q, w = (Math.abs(r.x) * a + Math.abs(r.y) * b + Math.abs(r.z) * c) / q, Y = (x * u.x + y * u.y + z * u.z) / q, h = (Math.abs(u.x) * a + Math.abs(u.y) * b + Math.abs(u.z) * c) / q; return X + w >= this.x0 && X - w <= this.x0 + this.n && Y + h >= this.y0 && Y - h <= this.y0 + this.n; }
  _slot(i, j) { return mod(j, SIDE) * SIDE + mod(i, SIDE); }
  _ok(i, j) { const k = this._slot(i, j); return this.have[k * 2] === i && this.have[k * 2 + 1] === j; }

  /** Before the shadows are drawn: make the squares that are missing, and one that will be needed soon. */
  step() {
    const S = this.sun.shadow; if (!this.key || !see.L) { this.on = false; return; } this.on = true; if (!S.map?.mine) { S.map?.dispose(); S.map = depthOnly(this.n, this.n); this.r.initRenderTarget(S.map); } const s = this.L.shadow, M = this.T * SIDE; if (s.map && s.map.width !== M) { s.map.dispose(); s.map = null; } if (!s.map) { s.map = depthOnly(M, M); this.reset(); }
    const T = this.T, i0 = Math.floor(this.x0 / T), i1 = Math.floor((this.x0 + this.n - 1) / T), j0 = Math.floor(this.y0 / T), j1 = Math.floor((this.y0 + this.n - 1) / T); let miss = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!this._ok(i, j)) {
      // the largest oblong of missing squares from here that does not run over the edge of the big picture
      let w = 1; while (i + w <= i1 && mod(i + w, SIDE) && !this._ok(i + w, j)) w++; let h = 1; for (; j + h <= j1 && mod(j + h, SIDE); h++) { let all = true; for (let q = 0; q < w; q++) if (this._ok(i + q, j + h)) { all = false; break; } if (!all) break; } this._draw(i, j, w, h); miss += w * h; }
    if (miss) return; const fx = this.x0 / T - i0, fy = this.y0 / T - j0, ci = fx > 0.6 ? i1 + 1 : fx < 0.4 ? i0 - 1 : null, cj = fy > 0.6 ? j1 + 1 : fy < 0.4 ? j0 - 1 : null;
    if (i1 - i0 <= N8 && ci !== null) for (let j = j0; j <= j1; j++) if (!this._ok(ci, j)) return this._draw(ci, j, 1, 1); if (j1 - j0 <= N8 && cj !== null) for (let i = i0; i <= i1; i++) if (!this._ok(i, cj)) return this._draw(i, cj, 1, 1); if (ci !== null && cj !== null && !this._ok(ci, cj)) return this._draw(ci, cj, 1, 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (this.stale[this._slot(i, j)]) return this._draw(i, j, 1, 1);
  }
  _draw(i, j, w, h) {
    const T = this.T, q = T * this.dot1, L = this.L, S = L.shadow, c = S.camera, r = this.r, M = this.M, G = this.group; c.left = -w * q / 2; c.right = w * q / 2; c.bottom = -h * q / 2; c.top = h * q / 2; c.updateProjectionMatrix(); this.view.set(mod(i, SIDE), mod(j, SIDE), w, h);
    L.position.set(0, 0, 0).addScaledVector(this.right, (i + w / 2) * q).addScaledVector(this.up, (j + h / 2) * q).addScaledVector(this.d, this.top + 1); L.target.position.copy(L.position).addScaledVector(this.d, -10); L.updateMatrixWorld(true); L.target.updateMatrixWorld(true);
    const was = see.tile(this.right, this.up, i * q, j * q, (i + w) * q, (j + h) * q), hid = []; for (const o of G.children) if (o.visible && !o.isCut && !o.isHerd && !o.userData.still) { o.visible = false; hid.push(o); }
    const need = M.needsUpdate, old = r.getRenderTarget(), xr = r.xr.enabled; r.xr.enabled = false; this.dot.onBeforeRender = () => { M.needsUpdate = true; M.render([L], G, this.eye); }; M.needsUpdate = false; r.setRenderTarget(this.tiny); r.render(this.room, this.eye); r.setRenderTarget(old); r.xr.enabled = xr; M.needsUpdate = need; for (const o of hid) o.visible = true; see.pass = was;
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const k = this._slot(i + a, j + b); this.have[k * 2] = i + a; this.have[k * 2 + 1] = j + b; this.stale[k] = 0; } this.drawn += w * h;
  }
  _wipe() { const s = this.r.state, gl = this.r.getContext(), T = this.T, v = this.view; s.buffers.depth.setMask(true); s.setScissorTest(true); s.scissor(_v.set(v.x * T, v.y * T, v.z * T, v.w * T)); gl.clear(gl.DEPTH_BUFFER_BIT); s.setScissorTest(false); }
  /** The kept squares around you, copied to where the shadows are looked up: in up to four pieces, because the big picture goes round. */
  _paste() {
    const gl = this.r.getContext(), s = this.r.state, M = this.T * SIDE, n = this.n, ox = mod(this.x0, M), oy = mod(this.y0, M); s.buffers.depth.setMask(true); s.bindFramebuffer(gl.READ_FRAMEBUFFER, this.r.properties.get(this.L.shadow.map).__webglFramebuffer);
    for (let y = 0; y < n;) { const sy = (oy + y) % M, h = Math.min(n - y, M - sy); for (let x = 0; x < n;) { const sx = (ox + x) % M, w = Math.min(n - x, M - sx); gl.blitFramebuffer(sx, sy, sx + w, sy + h, x, y, x + w, y + h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); x += w; } y += h; } s.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
}
