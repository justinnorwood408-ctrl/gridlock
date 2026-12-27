// A real rifle scope, built in depth: the eyepiece nearest your eye (out of focus, moving most as your eye moves), the
// tube's inside stepping down to the lens, and the magnified picture in the glass with each gun's own reticle on the target.
// Round it the world is still there, blurred, as it is with your eye on a scope. A dark crescent comes in where your eye is
// off-centre, and each gun's own reticle:
// plain black crosshairs on the sniper rifles, the AUG's black ring, range marks on the rocket launcher. The glass reflects
// what is behind you (a small picture drawn backwards from your eye), strongest at the rim, with a coated-lens tint.
import { THREE, game, DEG, clamp, damp } from './core.js';
import { lensSize } from './weapon.js';

const SIZE = { low: 384, medium: 512, high: 768, ultra: 1024 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), RET = { red: 0, duplex: 1, ring: 2, range: 3 }, BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const FRAG = `varying vec2 vL; uniform sampler2D img, refl; uniform float k, px, ret, hip; uniform vec2 sw;
  float bar(float a, float w){ return 1.0 - smoothstep(w - px, w + px, abs(a)); }
  void main(){
    // l: where this pixel is on the eyepiece glass, 0 in the middle, 1 at the edge of the glass
    vec2 e = sw, l = vL; float d = length(l);
    if (d > 1.0) { gl_FragColor = vec4(0.004, 0.004, 0.005, k); return; }                              // the shadow gap where the glass meets the tube
    // the magnified picture, bent and split into colours more towards the edge of the glass
    vec2 q = l * (1.0 - 0.1 * d * d); float ca = 0.004 + 0.03 * pow(d, 3.0);
    vec3 c = vec3(texture2D(img, q * (1.0 + ca) * 0.5 + 0.5).r, texture2D(img, q * 0.5 + 0.5).g, texture2D(img, q * (1.0 - ca) * 0.5 + 0.5).b);
    float lu = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, vec3(lu) * vec3(0.86, 0.92, 1.1), 0.14) * 0.9 + vec3(0.004, 0.006, 0.014);   // through coated glass: cooler, a little flatter
    // the exit pupil: your eye is never quite in the middle, so the tube's shadow comes in as a crescent from the far side
    float ep = length(l - e * 2.6); c *= 1.0 - smoothstep(0.6, 1.0, ep) * 0.96;
    c *= 1.0 - smoothstep(0.78, 1.0, d) * 0.6;
    #ifdef TONE_MAPPING
      c = toneMapping(c);
    #endif
    float ink = 0.0;
    if (ret < 0.5) {
      ink = max(max(bar(l.y, 0.02) * step(0.32, abs(l.x)), bar(l.x, 0.026) * step(l.y, -0.32)), max(bar(l.y, 0.0042), bar(l.x, 0.0042)));
    } else if (ret < 1.5) {                                                                           // sniper: a plain black duplex
      ink = max(max(bar(l.y, 0.018) * step(0.3, abs(l.x)), bar(l.x, 0.018) * step(0.3, abs(l.y))), max(bar(l.y, 0.003), bar(l.x, 0.003)));
    } else if (ret < 2.5) {                                                                           // AUG: a black ring and a dot
      ink = max(bar(length(l) - 0.3, 0.012), 1.0 - smoothstep(0.024 - px, 0.024 + px, length(l)));
    } else {                                                                                          // rocket launcher: a cross with range marks
      ink = max(bar(l.y, 0.004) * step(abs(l.x), 0.5), bar(l.x, 0.004) * step(abs(l.y), 0.5));
      for (int i = 1; i < 6; i++) { float y = -0.09 * float(i), w = 0.05 + 0.025 * float(i); ink = max(ink, bar(l.y - y, 0.0035) * step(abs(l.x), w)); }
      ink = max(ink, bar(abs(l.x) - 0.42, 0.012) * step(abs(l.y), 0.05));
    }
    c *= 1.0 - ink * 0.96;
    if (ret < 0.5) { float red = max(bar(l.y, 0.0062) * step(abs(l.x), 0.13), bar(l.x, 0.0062) * step(abs(l.y), 0.13)); red = max(red, 1.0 - smoothstep(0.016 - px, 0.016 + px, length(l)));
      c = mix(c, vec3(1.0, 0.04, 0.02), clamp(red, 0.0, 1.0)) + vec3(0.8, 0.02, 0.01) * (exp(-length(l) * 14.0) * 0.5 + red * 1.5) * 0.35; }
    // THE GLASS. Its curved outer face reflects the world behind you: the bright sky above, your own head and shoulders as a dark
    // shape in the middle, all through a blue-violet coating, faint in the centre and strong towards the rim
    vec2 rq = vec2(-q.x, q.y) * (0.5 + 0.3 * d) + e * 1.2; vec3 rc = texture2D(refl, rq * 0.5 + 0.5).rgb; rc = rc / (1.0 + rc);
    vec2 hp = l - vec2(0.05, -0.08) - e * 1.4; float head = (1.0 - smoothstep(0.30, 0.48, length(hp * vec2(1.0, 0.85)))) + (1.0 - smoothstep(0.55, 0.8, length((hp - vec2(0.0, -0.75)) * vec2(0.55, 1.0))));
    rc *= 1.0 - 0.85 * clamp(head, 0.0, 1.0) * (1.0 - hip);
    vec3 coat = mix(vec3(0.55, 0.72, 1.0), vec3(0.85, 0.55, 1.0), smoothstep(0.2, 1.0, d) * (0.5 + 0.5 * l.x));
    float fr = 0.035 + 0.3 * pow(d, 2.4);
    c = c * (1.0 - fr * 0.35) + rc * coat * fr;
    // a soft pink flare across the glass, and the bright curve of light on its edge
    vec2 fd = normalize(vec2(1.0, -0.42)); float streak = exp(-pow(dot(l - vec2(-0.35, -0.05) - e * 2.0, vec2(-fd.y, fd.x)) / 0.05, 2.0)) * smoothstep(0.9, 0.2, abs(dot(l - vec2(-0.35, -0.05), fd)));
    c += vec3(0.9, 0.35, 0.85) * streak * 0.16;
    vec2 gc = vec2(-0.3, 0.42) - e * 1.8; float glint = smoothstep(0.08, 0.0, abs(length(l - gc) - 0.36)) * smoothstep(0.3, -0.5, dot(l - gc, vec2(0.7, -0.7)));
    c += vec3(0.85, 0.92, 1.0) * glint * 0.12 + vec3(0.9, 0.95, 1.0) * exp(-length(l - gc * 0.55) * 7.0) * 0.05;
    float edge = smoothstep(0.94, 0.985, d) * (1.0 - smoothstep(0.985, 1.0, d)); c += vec3(0.65, 0.72, 0.85) * edge * (0.03 + 0.1 * max(0.0, -l.y));   // light bending in the rim of the lens
    gl_FragColor = vec4(c, k);
    #include <colorspace_fragment>
  }`;

export class Scope {
  constructor(renderer) {
    this.r = renderer; this.k = 0; this.cam = new THREE.PerspectiveCamera(10, 1, 0.05, 900); this.prev = new THREE.Quaternion(); this.sw = new THREE.Vector2(); this.lag = new THREE.Vector2(); this.size = 0;
    // the glass is a disc fixed in the gun's eyepiece, so it moves, tilts and bends exactly with the gun, and the tube covers its edge
    this.mat = new THREE.ShaderMaterial({ uniforms: { img: { value: null }, refl: { value: null }, ret: { value: 1 }, hip: { value: 0 }, k: { value: 0 }, px: { value: 0.002 }, sw: { value: this.sw } }, vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FRAG, transparent: true, depthWrite: false });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 72), this.mat); this.disc.layers.set(1); this.disc.frustumCulled = false; this.disc.renderOrder = 5; this.disc.visible = false;
    this.rcam = new THREE.PerspectiveCamera(75, 1, 0.1, 300); this.rrt = new THREE.WebGLRenderTarget(128, 128, { type: THREE.HalfFloatType }); this.rn = 0;
  }
  /** A gun with a real scope in your hands, so its glass shows a picture even when you are not aiming. */
  get held() { const w = game.weapon, p = game.player, b = document.body.classList; return !!(w && w.tool === 0 && w.view?.ocular && w.root?.visible && p && !p.dead && !b.contains('flying') && !b.contains('dying') && !b.contains('cine') && !game.xr?.on); }
  /** Looking through it right now? */
  get on() { const w = game.weapon, p = game.player, b = document.body.classList; return !!(w?.scoped && p && !p.dead && !b.contains('flying') && !b.contains('dying') && !b.contains('cine')); }
  /** How much the world is blown up inside the tube compared with outside. */
  get fovFor() { return this.cam.fov; }
  /** Draws what the glass shows. Call it before the gun itself is drawn, so the glass is never a picture behind. */
  draw(main, dt) {
    const on = this.on, held = this.held; this.disc.visible = false; this.k = damp(this.k, on || held ? 1 : 0, 22, Math.max(dt, 0.001)); if (!on && !held) { this.k = 0; this.prev.copy(main.quaternion); return; }
    const r = this.r, q = game.quality?.name || 'high', S = SIZE[q] ?? 512; if (S !== this.size) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, samples: q === 'low' ? 0 : 4 }); this.size = S; }
    const H = r.domElement.height, U = this.mat.uniforms, w = game.weapon, V = w.view, O = V.ocular, vc = game.viewCamera, h = V.h, D = this.disc;
    // how big the eyepiece's glass is on screen (a circle face on, an oval from the side)
    h.updateWorldMatrix(true, false); h.localToWorld(_a.copy(O.p)); h.localToWorld(_b.set(O.r, 0, 0).add(O.p)); h.localToWorld(_c.set(0, O.r, 0).add(O.p));
    // seen from in front, or edge on, there is nothing to draw
    h.worldToLocal(_d.copy(vc.position)).sub(O.p); const back = _d.z / Math.max(_d.length(), 1e-6); if (!on && back < 0.15) { this.k = 0; return; }
    _a.project(vc); _b.project(vc); _c.project(vc); const A = vc.aspect, ux = (_b.x - _a.x) * A, uy = _b.y - _a.y, vx = (_c.x - _a.x) * A, vy = _c.y - _a.y, det = Math.abs(ux * vy - vx * uy); if (det < 1e-7) { this.k = 0; return; }
    const rad = Math.max(0.02, Math.sqrt(det)); if (D.parent !== h) h.add(D); D.position.copy(O.p); D.scale.setScalar(O.r); D.visible = w.root.visible; D.updateWorldMatrix(false, false);
    U.k.value = this.k; U.px.value = 3 / (H * rad);
    // the magnified view: as much of the world as the scope's glass shows when it is at your eye, blown up by the scope
    const g = w.gun, mag = 1.32 / (g.scope || 0.3); U.ret.value = RET[g.ret] ?? 1; const fov = 2 * Math.atan(Math.tan(main.fov * DEG / 2) * (on ? rad : lensSize(A)) / mag) / DEG;
    this.cam.fov = clamp(fov, 0.5, 40); this.cam.updateProjectionMatrix();
    if (on) { main.getWorldPosition(this.cam.position); main.getWorldQuaternion(this.cam.quaternion); }
    else { h.matrixWorld.decompose(this.cam.position, this.cam.quaternion, _d); h.localToWorld(this.cam.position.copy(O.p)); }   // from the hip it shows where the gun points
    this.cam.updateMatrixWorld();
    // where your eye is behind the glass: it lags when you swing round, rises and falls as you breathe, and bobs as you walk
    const d = this.prev.invert().multiply(this.cam.quaternion); const dx = clamp(d.y * -60, -1, 1), dy = clamp(d.x * 60, -1, 1); this.prev.copy(this.cam.quaternion);
    const t = performance.now() * 0.001, P = game.player, sp = P?.vel ? Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 5) : 0; this.walk = (this.walk || 0) + dt * (5 + 4 * sp) * (sp > 0.05 ? 1 : 0);
    this.lag.x = damp(this.lag.x, dx * 0.13, 6, dt); this.lag.y = damp(this.lag.y, dy * 0.13, 6, dt);
    const ox = 0, oy = 0; U.hip.value = on ? 0 : 1;   // from the hip the picture sits square in the glass
    this.sw.set(ox + this.lag.x + Math.sin(t * 0.9) * 0.008 + Math.sin(this.walk) * 0.03 * sp, this.lag.y + Math.sin(t * 1.3) * 0.012 + Math.abs(Math.cos(this.walk)) * 0.035 * sp - 0.01 + oy);
    if (on || this.rn % 2 === 0) { r.setRenderTarget(this.rt); r.clear(); r.render(game.scene, this.cam); }
    // what the back of the glass reflects: the world behind your head, every other picture
    if (this.rn++ % 2 === 0) { this.rcam.position.copy(this.cam.position); this.rcam.quaternion.copy(this.cam.quaternion).multiply(BACK); this.rcam.layers.mask = main.layers.mask; this.rcam.updateMatrixWorld(); r.setRenderTarget(this.rrt); r.clear(); r.render(game.scene, this.rcam); }
    r.setRenderTarget(null); U.img.value = this.rt.texture; U.refl.value = this.rrt.texture;
  }
}
