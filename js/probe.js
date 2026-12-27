// Real reflections: a small six-sided picture of the world around you, redrawn a face at a time, that windows, metal, glass and wet things reflect
import { THREE, game } from './core.js';

export class Probe {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.size = 0; this.face = 0; this.n = 0; this.out = null; this.ready = false;
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  /** size: pixels per face (0 = off); every: draw one face each this many frames. */
  set(size, every) {
    this.every = every || 1; if (size === this.size) return; this.size = size; this.ready = false; this.face = 0;
    this.rt?.dispose(); this.out?.dispose(); this.out = null; this.rt = null; if (!size) return;
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.CubeCamera(0.15, 480, this.rt); this.cam.layers.set(0); this.scene.add(this.cam);
  }
  get on() { return this.size > 0 && !game.xr?.on; }
  /** Draw the next face; once all six are fresh, turn them into blurred reflections the materials can use. */
  update(at) {
    if (!this.on || ++this.n % this.every) return; const r = this.r, sh = r.shadowMap.needsUpdate, old = r.getRenderTarget(), af = r.getActiveCubeFace(), am = r.getActiveMipmapLevel(), xr = r.xr.enabled;
    r.shadowMap.needsUpdate = false; r.xr.enabled = false; const env = this.scene.environment;
    if (this.face === 0) { this.cam.position.copy(at); this.cam.updateMatrixWorld(true); if (this.cam.coordinateSystem !== r.coordinateSystem) { this.cam.coordinateSystem = r.coordinateSystem; this.cam.updateCoordinateSystem(); } }
    const c = this.cam.children[this.face]; r.setRenderTarget(this.rt, this.face); r.clear(); r.render(this.scene, c);
    if (++this.face === 6) { this.face = 0; this.out = this.pm.fromCubemap(this.rt.texture, this.out); this.ready = true; }
    r.setRenderTarget(old, af, am); r.xr.enabled = xr; r.shadowMap.needsUpdate = sh; this.scene.environment = env; this.apply();
  }
  /** Use the live reflections, or the plain sky when they are off. */
  apply() { const w = game.world; if (!w) return; this.scene.environment = this.on && this.ready ? this.out.texture : w.env?.[w.envKey || w.theme] ?? this.scene.environment; }
}
