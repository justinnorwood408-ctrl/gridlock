// Rifle scopes, worked out the way the glass in a real one works. Every pixel of the eyepiece follows the line of sight from
// your eye through the glass and down the tube: it either gets to the picture, which hangs far away behind the glass and so
// moves against the rim when your eye moves, or it ends on the dark, ribbed inside of the tube. Your eye has to be behind the
// middle, or the scope's shadow comes in from the side: that is why the picture opens up as you bring the gun to your eye and
// blinks when it kicks. On top of that is the glass itself: two curved, coated faces that reflect the sky and the world behind
// you (with your own head in the way), the sun as two sharp glints, a little dust and grease, and haze when you look into the sun.
import { THREE, game, DEG, clamp, damp, lerp, smoothstep } from './core.js';
import { lensSize } from './weapon.js';
import { air } from './light.js';

const SIZE = { low: 448, medium: 576, high: 832, ultra: 1152 }, BACKS = { low: 0, medium: 8, high: 4, ultra: 2 };   // the picture's size, and how rarely the reflection is drawn again
/** The marks in each gun's scope. */
export const MARKS = { red: 0, duplex: 1, ring: 2, range: 3, mil: 4 };
/** How far a scope of this gun magnifies at its plainest setting. */
export const powerOf = g => 1.32 / (g.scope || 0.3);
/** The part of the picture that is used: the glass squeezes the edge inwards. */
const COVER = 0.9;

export const UNIFORMS = () => ({ img: { value: null }, refl: { value: null }, aim: { value: 1 }, e0: { value: 4 }, ret: { value: 1 }, lit: { value: 0 }, fine: { value: 1 }, lamp: { value: 1 }, lag: { value: new THREE.Vector2() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Color(0, 0, 0) }, up: { value: new THREE.Color(0.5, 0.6, 0.7) }, low: { value: new THREE.Color(0.1, 0.1, 0.1) }, into: { value: new THREE.Vector4() } });
export const GLASS = `
  uniform sampler2D img, refl; uniform float aim, e0, ret, lit, fine, lamp; uniform vec2 lag; uniform vec3 sun, sunC, up, low; uniform vec4 into;
  float ln(float a, float w, float s){ return 1.0 - smoothstep(w - s, w + s, abs(a)); }
  float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + 1.0), f.x), f.y); }
  vec3 pic(vec2 b){ return min(texture2D(img, b * 0.5 + 0.5).rgb, vec3(16.0)) * lamp; }
  // the world behind you, as a mirror in the eyepiece shows it
  vec3 behind(vec3 r){
    vec3 c = mix(low, up, smoothstep(-0.2, 0.4, r.y));
    #ifdef MIRROR
      vec2 u = vec2(-r.x, r.y) / max(r.z, 0.08); vec3 t = texture2D(refl, clamp(u, -0.98, 0.98) * 0.5 + 0.5).rgb; c = mix(t, c, smoothstep(0.8, 1.15, max(abs(u.x), abs(u.y))));
    #endif
    return min(c, vec3(7.0)); }
  float ink(vec2 q, float a){
    vec2 m = abs(q); float t = 0.0028 * fine;
    if (ret < 0.5) return max(max(ln(q.y, 0.016, a) * step(0.34, m.x), ln(q.x, 0.02, a) * step(q.y, -0.34)), max(ln(q.y, t * 1.2, a), ln(q.x, t * 1.2, a)));
    if (ret < 1.5) return max(max(ln(q.y, 0.0165, a) * step(0.3, m.x), ln(q.x, 0.0165, a) * step(0.3, m.y)), max(ln(q.y, t, a), ln(q.x, t, a)));                    // plain black crosshairs, thick outside
    if (ret < 2.5) return max(ln(length(q) - 0.3, 0.011, a), 1.0 - smoothstep(0.02 - a, 0.02 + a, length(q)));                                                          // a black ring and a dot
    if (ret < 3.5) { float k = max(ln(q.y, 0.004, a) * step(m.x, 0.5), ln(q.x, 0.004, a) * step(m.y, 0.5));                                                              // a cross with marks for how far away it is
      for (int i = 1; i < 6; i++) { float y = -0.09 * float(i), w = 0.05 + 0.025 * float(i); k = max(k, ln(q.y - y, 0.0035, a) * step(m.x, w)); }
      return max(k, ln(m.x - 0.42, 0.012, a) * step(m.y, 0.05)); }
    // a fine cross with a mark every step, longer ones every second, and wind marks below
    float gap = step(0.012, max(m.x, m.y)), k = max(ln(q.y, t * 0.8, a), ln(q.x, t * 0.8, a)) * gap; k = max(k, max(ln(q.y, 0.011, a) * step(0.72, m.x), ln(q.x, 0.011, a) * step(0.72, m.y)));
    vec2 n = floor(m / 0.075 + 0.5), f = m - n * 0.075; vec2 L = mix(vec2(0.012), vec2(0.024), step(mod(n, 2.0), vec2(0.5)));
    k = max(k, ln(f.x, t * 0.8, a) * step(m.y, L.x) * step(0.5, n.x) * step(m.x, 0.7)); k = max(k, ln(f.y, t * 0.8, a) * step(m.x, L.y) * step(0.5, n.y) * step(m.y, 0.7));
    if (q.y < -0.1 && q.y > -0.64) { float row = mod(n.y, 2.0) < 0.5 ? 1.0 : 0.0, wide = 0.05 + 0.32 * -q.y; k = max(k, row * step(m.x, wide) * (1.0 - smoothstep(0.0048 - a, 0.0048 + a, length(vec2(m.x - floor(m.x / 0.0375 + 0.5) * 0.0375, f.y)))) * step(0.03, m.x)); }
    return k; }
  // l: the place on the glass, 1 at its edge. E: your eye, in the same measure, z behind the glass
  vec3 scope(vec2 l, vec3 E){
    float d = length(l); if (d > 1.0) return vec3(0.0012);
    float ez = max(E.z, 1.2); vec2 s = (l - E.xy) / ez, inn = s - l / e0, p = l + inn * DEEP, q = mix(p, s * e0, aim), off = (E.xy + lag) * e0 / ez; off *= min(1.0, 0.4 / max(length(off), 0.001));                    // however hard it kicks, a sliver of the picture stays
    float r = length(q), aa = max(length(fwidth(q)) * 0.62, 0.0006), d2 = min(r * r, 1.25);
    vec2 b = q * (1.0 - 0.075 * d2 - 0.045 * d2 * d2) / ${COVER.toFixed(2)}; float ca = 0.0012 + 0.0085 * d2 * d2;                                                    // bent, and split into colours, towards the edge
    vec3 c = vec3(pic(b * (1.0 + ca)).r, pic(b).g, pic(b * (1.0 - ca)).b);
    #ifdef SOFT
      if (r > 0.6) { float w = smoothstep(0.6, 1.0, r); vec3 m = vec3(0.0); for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + 0.4; m += pic(b * (1.0 + ca * 0.5 * cos(a)) + vec2(cos(a), sin(a)) * 0.011 * w); } c = mix(c, m / 6.0, w * 0.85); }
    #endif
    float lu = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(lu), c, 1.08) * vec3(0.95, 1.0, 1.02), 0.0); c *= 1.0 - 0.3 * smoothstep(0.4, 1.0, r);
    c *= 1.0 - ink(q, aa) * 0.97;
    if (lit > 0.0) { float g = length(q), red = ret < 0.5 ? max(max(ln(q.y, 0.006, aa) * step(abs(q.x), 0.13), ln(q.x, 0.006, aa) * step(abs(q.y), 0.13)), 1.0 - smoothstep(0.016 - aa, 0.016 + aa, g)) : 1.0 - smoothstep(0.0085 - aa, 0.0085 + aa, g);
      c = mix(c, vec3(1.5, 0.05, 0.02) * lit, red) + vec3(1.0, 0.03, 0.015) * exp(-g * 38.0) * 0.18 * lit; }
    // the shadow of the scope: your eye is off the middle
    float vis = 1.0 - smoothstep(0.262, 0.375, length(0.26 * l + 0.74 * off)); c = c * mix(1.0 - 0.3 * smoothstep(0.55, 1.0, r), vis, aim) + up * 0.0012;
    // the inside of the tube, ribbed so that it does not shine, with a little of the picture's light on it
    float a = dot(inn, inn), bb = dot(l, inn), z = min((-bb + sqrt(max(bb * bb + a * (1.0 - d * d), 0.0))) / max(a, 1e-5), DEEP); vec2 at = l + inn * z, n = -at / max(length(at), 0.001);
    float rib = 0.62 + 0.38 * smoothstep(-0.3, 0.5, sin(z * 52.0)); vec3 wall = up * (0.006 + 0.034 * max(n.y, 0.0) + 0.012 * max(dot(n, vec2(-0.7, 0.2)), 0.0)) * exp(-1.5 * z) * rib + pic(q / max(r, 0.01) * 0.78) * 0.05 * smoothstep(0.1, DEEP, z) * rib;
    c = mix(wall, c, 1.0 - smoothstep(STOP - 0.01 - aa, STOP + aa, r)); c += vec3(0.16, 0.3, 0.62) * exp(-pow((r - STOP + 0.006) / 0.0085, 2.0)) * min(lu, 1.5) * 0.4 * vis;
    // looking into the sun: the whole glass hazes over, with a row of pale discs across it
    if (into.z > 0.0) { c += sunC * into.z * (0.05 + 0.10 * exp(-length(q - into.xy) * 1.6)); for (int i = 0; i < 4; i++) { float f = float(i), g = length(q + into.xy * (0.35 + 0.42 * f)), w = 0.07 + 0.055 * mod(f * 1.7, 2.3); c += mix(vec3(0.35, 0.75, 1.0), vec3(1.0, 0.6, 0.3), fract(f * 0.37 + 0.2)) * sunC * (1.0 - smoothstep(w * 0.86, w, g)) * (0.35 + 0.65 * smoothstep(w * 0.4, w, g)) * into.z * 0.018; } }
    // THE GLASS: the outer face bulges towards you, the inner one away
    vec3 v = normalize(vec3(l - E.xy, -E.z)), n1 = normalize(vec3(l * 0.44, 1.0)), n2 = normalize(vec3(-l * 0.32, 1.0)), r1 = reflect(v, n1), r2 = reflect(v, n2);
    float t1 = 1.0 - clamp(dot(-v, n1), 0.0, 1.0), f1 = 0.034 + 0.75 * pow(t1, 2.0);
    vec2 h1 = l + r1.xy / max(r1.z, 0.06) * (E.z + 4.0) - E.xy, h2 = l + r2.xy / max(r2.z, 0.06) * (E.z + 4.0) - E.xy;                                                 // your own head and shoulders
    float k1 = min(smoothstep(4.8, 6.6, length(h1 * vec2(1.0, 0.82))), smoothstep(0.0, 3.0, h1.y + 5.5 + max(0.0, abs(h1.x) - 6.0) * 0.7)), k2 = smoothstep(4.8, 6.6, length(h2 * vec2(1.0, 0.82)));
    vec3 m1 = behind(r1) * mix(0.05, 1.0, k1), m2 = behind(r2) * mix(0.05, 1.0, k2), coat = mix(vec3(0.42, 0.66, 1.0), vec3(0.86, 0.5, 1.0), smoothstep(0.03, 0.3, t1));
    c = c * (1.0 - min(f1, 0.6)) + m1 * coat * f1 + m2 * vec3(0.5, 0.95, 0.6) * (0.016 + 0.05 * smoothstep(0.5, 1.0, d));
    float g1 = max(dot(r1, sun), 0.0), g2 = max(dot(r2, sun), 0.0); c += sunC * (pow(g1, 1400.0) * 2.4 + pow(g1, 60.0) * 0.035) + sunC * vec3(0.55, 1.0, 0.7) * (pow(g2, 1800.0) * 0.9 + pow(g2, 90.0) * 0.012);
    // dust and a wiped-off fingerprint, far too close to your eye to be sharp
    float glow = dot(m1, vec3(0.3333)) * 0.5 + lu * 0.35 + into.z * dot(sunC, vec3(0.3333)) * 0.4, ds = 0.0;
    for (int i = 0; i < 2; i++) { vec2 g = l * (3.6 + 3.1 * float(i)) + float(i) * 7.3, i2 = floor(g), f = fract(g) - 0.5; float h = gh(i2 + 3.0); vec2 o = (vec2(gh(i2 + 11.0), gh(i2 + 29.0)) - 0.5) * 0.6; float w = 0.07 + 0.12 * h; ds += step(0.66, h) * (1.0 - smoothstep(w * 0.45, w, length(f - o))) * (0.5 + 0.5 * gh(i2 + 5.0)); }
    c = mix(c, vec3(glow * 0.5), min(ds, 1.0) * 0.075); c += glow * 0.05 * smoothstep(0.5, 0.95, gn(l * vec2(1.9, 3.3) + 4.2)) * (0.55 + 0.45 * gn(l * vec2(46.0, 7.0)));
    // the ground edge of the lens catches the light
    float e = smoothstep(0.955, 0.985, d); c = mix(c, c * 0.3 + up * vec3(0.5, 0.75, 1.0) * (0.012 + 0.07 * max(0.0, l.y * 0.8 + 0.1)), e) * (1.0 - smoothstep(0.985, 1.0, d) * 0.85);
    return c; }`;
export const DEFINES = { DEEP: '0.8', STOP: '0.985' };
const VERT = 'varying vec2 vL; varying vec3 vE; void main(){ vL = position.xy; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FRAG = 'varying vec2 vL; varying vec3 vE; uniform float k;' + GLASS + `
  void main(){ gl_FragColor = vec4(scope(vL, vE), k);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

/** Light for the glass: the sun as seen from a gun turned by q, and the colours of the sky and the ground. see: 0 in the shade, 1 in the sun. */
export function shineOn(U, q, see) {
  const t = game.world?.t, L = game.world?.sun, S = air.gFogS.value, C = air.gFogC.value; U.sun.value.copy(air.gSunD.value).applyQuaternion(_q.copy(q).invert()).normalize(); const k = see * Math.min(1, (L?.intensity ?? 2) / 2.5); U.sunC.value.setRGB(Math.max(S.r, 0.25), Math.max(S.g, 0.22), Math.max(S.b, 0.18)).multiplyScalar(k * 2.2);
  U.up.value.copy(C).multiplyScalar(1.15); U.low.value.copy(C).multiplyScalar(0.3); void t;
}

export class Scope {
  constructor(renderer) {
    this.r = renderer; this.k = 0; this.cam = new THREE.PerspectiveCamera(10, 1, 0.05, 900); this.prev = new THREE.Quaternion(); this.lag = new THREE.Vector2(); this.size = 0; this.see = 1; this.n = 0; this.at = { x: 0, y: 0, r: 0, k: 0 };
    // the glass is a disc fixed in the gun's eyepiece, so it moves, tilts and bends exactly with the gun, and the tube covers its edge
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...UNIFORMS(), k: { value: 0 } }, defines: { ...DEFINES }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 96), this.mat); this.disc.layers.set(1); this.disc.frustumCulled = false; this.disc.renderOrder = 5; this.disc.visible = false;
    this.rcam = new THREE.PerspectiveCamera(90, 1, 0.12, 300); this.rrt = null;
  }
  /** A gun with a real scope in your hands, so its glass shows a picture even when you are not aiming. */
  get held() { const w = game.weapon, p = game.player, b = document.body.classList; return !!(w && w.tool === 0 && w.view?.ocular && w.root?.visible && p && !p.dead && !b.contains('flying') && !b.contains('dying') && !b.contains('cine') && !game.xr?.on); }
  /** Looking through it right now? */
  get on() { return !!game.weapon?.scoped && this.held; }
  _fit(q) {
    const S = SIZE[q] ?? 576; if (S === this.size && this.q === q) return; this.q = q; const D = this.mat.defines; if (S !== this.size) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, samples: q === 'low' ? 0 : 4 }); this.size = S; }
    if (q === 'low') { delete D.SOFT; delete D.MIRROR; } else { D.SOFT = 1; D.MIRROR = 1; this.rrt ||= new THREE.WebGLRenderTarget(192, 192, { type: THREE.HalfFloatType }); } this.mat.needsUpdate = true;
  }
  /** Draws what the glass shows. Call it before the gun itself is drawn, so the glass is never a picture behind. */
  draw(main, dt) {
    const held = this.held; this.disc.visible = false; this.at.k = 0; if (!held) { this.k = 0; this.prev.copy(main.quaternion); return; } this.k = damp(this.k, 1, 22, Math.max(dt, 0.001));
    const r = this.r, q = game.quality?.name || 'high', U = this.mat.uniforms, w = game.weapon, V = w.view, O = V.ocular, vc = game.viewCamera, h = V.h, D = this.disc, T = w.through; this._fit(q);
    // seen from in front, or edge on, there is nothing to draw
    h.updateWorldMatrix(true, false); h.worldToLocal(_d.copy(vc.position)).sub(O.p); if (_d.z / Math.max(_d.length(), 1e-6) < 0.12) { this.k = 0; return; }
    if (D.parent !== h) h.add(D); D.position.copy(O.p); D.scale.setScalar(O.r); D.visible = w.root.visible; D.updateWorldMatrix(false, false); const A = vc.aspect, big = lensSize(A), tv = Math.tan(vc.fov * DEG / 2);
    // where the glass is on the screen, for the blur round it
    h.localToWorld(_a.copy(O.p)).project(vc); this.at.x = _a.x * 0.5 + 0.5; this.at.y = _a.y * 0.5 + 0.5; this.at.r = O.r / Math.max(_d.z, 0.01) / tv; this.at.k = T;
    U.k.value = this.k; U.aim.value = T; U.e0.value = 1 / (big * tv);
    // the magnified view: as much of the world as the glass shows when it is at your eye, blown up by the scope
    const g = w.gun, mag = powerOf(g) * w.zoom; U.ret.value = MARKS[g.ret] ?? 1; U.lit.value = g.lit ?? (g.ret === 'red' ? 1 : 0); U.fine.value = clamp(700 / (r.domElement.height * big), 0.75, 2);
    this.cam.fov = clamp(2 * Math.atan(Math.tan(main.fov * DEG / 2) * big / mag * COVER) / DEG, 0.4, 45); this.cam.updateProjectionMatrix();
    // from the hip it shows where the gun points, at your eye exactly where you look, and on the way something in between
    h.matrixWorld.decompose(_b, this.cam.quaternion, _c); h.localToWorld(this.cam.position.copy(O.p)); const gun = _q.copy(this.cam.quaternion); if (T > 0) { this.cam.position.lerp(main.getWorldPosition(_a), T); this.cam.quaternion.slerp(main.getWorldQuaternion(new THREE.Quaternion()), T); } this.cam.updateMatrixWorld();
    // the eye does not follow the gun at once: the shadow comes in when you swing round
    const m = this.prev.invert().multiply(main.quaternion), f = Math.min(1, 0.016 / Math.max(dt, 0.004)); this.lag.x = damp(this.lag.x, clamp(m.y * -26 * f, -0.3, 0.3), 9, dt); this.lag.y = damp(this.lag.y, clamp(m.x * 26 * f, -0.3, 0.3), 9, dt); this.prev.copy(main.quaternion); U.lag.value.copy(this.lag);
    if (this.n % 6 === 0) this.to = game.phys?.clear && air.gSunD.value.y > 0.02 ? (game.phys.clear(main.position, _a.copy(main.position).addScaledVector(air.gSunD.value, 90)) ? 1 : 0) : 0; this.see = damp(this.see, this.to ?? 1, 7, dt); shineOn(U, gun, this.see);
    // the sun nearly in the picture
    _a.copy(air.gSunD.value).applyQuaternion(_q.copy(this.cam.quaternion).invert()); const a = Math.acos(clamp(-_a.z, -1, 1)), half = this.cam.fov * DEG / 2; U.into.value.set(clamp(_a.x / Math.max(-_a.z, 0.05) / half, -3, 3), clamp(_a.y / Math.max(-_a.z, 0.05) / half, -3, 3), this.see * T * (1 - smoothstep(a, 0.05, 0.42)), 0);
    if (T > 0.02 || this.n % 2 === 0 || !this.rt.used) { this.rt.used = true; r.setRenderTarget(this.rt); r.clear(); r.render(game.scene, this.cam); }
    // what the glass reflects changes slowly, so it is drawn now and then
    const every = BACKS[q]; if (every && (this.n % every === 1 || !this.rrt.used)) { this.rrt.used = true; const R = this.rcam; h.matrixWorld.decompose(_b, R.quaternion, _c); R.position.copy(main.position); R.quaternion.multiply(BACK); R.layers.mask = main.layers.mask; R.updateMatrixWorld(); r.setRenderTarget(this.rrt); r.clear(); r.render(game.scene, R); }
    this.n++; r.setRenderTarget(null); U.img.value = this.rt.texture; U.refl.value = this.rrt?.texture || null;
  }
}
