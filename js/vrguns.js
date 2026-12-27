// Your guns in VR: how each one is made and held, reloading it by hand, firing it, and what you see through its sights.
import { THREE, game, clamp, lerp, damp, rand, v3, DEG, Spring, light } from './core.js';
import { GUNS, gunModel } from './guns.js';
import { modded, kitOf, fit } from './loadout.js';
import { GROUP, RAPIER } from './physics.js';
import { Muzzle, KIND } from './muzzle.js';
import { stress } from './weapon.js';
import { HAND_ON_GRIP, HAND_ON_FRONT, HAND_ON_TOP, onHandle, basis, mirrorQ, POSE, MIRROR } from './vrhands.js';
import { THUMB, Flesh } from './vrfingers.js';
import { Solid, soup } from './vrsolid.js';

const ONE1 = v3(1, 1, 1), Q = () => new THREE.Quaternion(), _a = v3(), _b = v3(), _c = v3(), _d = v3(), _e = v3(), _f = v3(), _g = v3(), _q = Q(), _q2 = Q(), _q3 = Q(), _m = new THREE.Matrix4(), X = v3(1, 0, 0), Y = v3(0, 1, 0), ONE = Q(), O0 = v3();
const MAG_IN_HAND = basis([1, 0, 0], [0, 0, -1], [0, 1, 0]), FROM_MAG = MAG_IN_HAND.clone().invert(), LIFT = 62 * DEG;
/** The middle of the fist round each gun's handle: how high, how far back (the gun's own frame), and how far the handle leans back. */
const HANDLE = { glock: [-0.082, -0.013, 20], p250: [-0.085, 0, 9], deagle: [-0.092, 0, 6], mp9: [-0.095, -0.001, 12], fennec: [-0.076, -0.0135, 21], ump: [-0.095, -0.001, 18], xm1014: [-0.095, 0.001, 17], m249: [-0.095, 0.001, 17], galil: [-0.095, 0.001, 17], ak47: [-0.093, 0.002, 24], m4a4: [-0.095, 0.0015, 17], ssg08: [-0.095, -0.002, 14], aug: [-0.104, -0.032, 26], xm2010: [-0.113, -0.0145, 17], negev: [-0.118, -0.002, 24], xm250: [-0.1, -0.026, 26], gustaf: [-0.108, -0.011, 27], awp: [-0.095, -0.002, 14] };
/** The front of each gun's trigger, where the finger lies on it: how high, how far forward. */
const TRIGGER = { glock: [-0.051, -0.0722], p250: [-0.057, -0.069], deagle: [-0.062, -0.071], mp9: [-0.066, -0.0742], fennec: [-0.04, -0.0636], ump: [-0.068, -0.0762], xm1014: [-0.068, -0.0762], m249: [-0.068, -0.0762], galil: [-0.069, -0.0762], ak47: [-0.068, -0.0762], m4a4: [-0.066, -0.0757], ssg08: [-0.068, -0.0764], aug: [-0.088, -0.0858], xm2010: [-0.088, -0.0652], negev: [-0.084, -0.0622], xm250: [-0.078, -0.0735], gustaf: [-0.085, -0.069], awp: [-0.0705, -0.0775] };
/** How a left hand takes the part a gun is cocked with (a right one: the mirror image): which way its palm looks, where its fingers point (the
 *  gun's own frame), and which point of the hand is on the part. near: a handle on the hand's own side; far: on the other, taken over the top. */
const COCK = {
  slide: { palm: [0.1, -1, 0], fingers: [1, 0, -0.35], at: [0.012, -0.006, -0.012] },
  rear: { palm: [0, -1, 0.25], fingers: [0.2, -0.1, -1], at: [-0.004, -0.014, -0.014] },
  near: { palm: [0.3, -0.95, 0], fingers: [0.15, 0, -1], at: [-0.002, -0.014, -0.027] },
  far: { palm: [-0.35, -0.93, 0], fingers: [0.8, -0.55, -0.3], at: [-0.002, -0.016, -0.02] },
};
const handQ = (side, palm, fingers) => { const s = side === 'left' ? 1 : -1, m = v => v3(v[0] * s, v[1], v[2]), x = m(palm).normalize().multiplyScalar(s), y = m(fingers).negate(); y.addScaledVector(x, -y.dot(x)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, v3().crossVectors(x, y))); };
/** Guns with a second handle at the front: its middle, and how far it leans back. */
const FRONT = { aug: [-0.103, -0.21, 0], mp9: [-0.092, -0.162, -8], gustaf: [-0.112, -0.206, 0, -0.096] };
/** The round each gun takes: how long and how thick, and s for a shotgun's shell. */
const ROUND = { glock: [0.0297, 0.0049], p250: [0.0297, 0.0049], deagle: [0.0405, 0.0068], mp9: [0.0297, 0.0049], fennec: [0.0324, 0.006], ump: [0.0324, 0.006], xm1014: [0.062, 0.0101, 's'], m249: [0.0574, 0.0048], galil: [0.0574, 0.0048], ak47: [0.056, 0.0057], m4a4: [0.0574, 0.0048], ssg08: [0.071, 0.006], aug: [0.0574, 0.0048], xm2010: [0.085, 0.0065], negev: [0.0574, 0.0048], xm250: [0.071, 0.006], awp: [0.0935, 0.0074] }, SHELLS = {};
/** One round, its middle at 0, its nose forwards. */
function round(id) {
  const R = ROUND[id]; if (!R) return null; const g = (SHELLS[id] ||= (() => { const [L, r, s] = R, P = [], C = [], brass = new THREE.Color('#c79a45'), tip = new THREE.Color(s ? '#a3271c' : '#b06a3a'), base = new THREE.Color('#a77c33'), add = (x, z, c) => { P.push(new THREE.Vector2(x * r, z * L)); C.push(c); }; if (s) { add(0, 0, base); add(1.08, 0, base); add(1.08, 0.03, base); add(1, 0.05, base); add(1, 0.27, base); add(0.99, 0.271, tip); add(0.99, 0.97, tip); add(0.8, 1, tip); add(0, 0.985, tip); } else { const neck = L > 0.05; add(0, 0, base); add(0.98, 0, base); add(1, 0.02, base); add(0.86, 0.035, base); add(0.86, 0.055, base); add(1, 0.075, brass); if (neck) { add(0.97, 0.56, brass); add(0.64, 0.64, brass); add(0.64, 0.75, brass); add(0.58, 0.752, tip); add(0.56, 0.83, tip); add(0.36, 0.93, tip); add(0.08, 1, tip); } else { add(1, 0.64, brass); add(0.92, 0.642, tip); add(0.86, 0.8, tip); add(0.6, 0.93, tip); add(0.2, 1, tip); } add(0, 1, tip); } const l = new THREE.LatheGeometry(P, 14), n = l.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) C[i % P.length].toArray(k, i * 3); l.setAttribute('color', new THREE.BufferAttribute(k, 3)); l.rotateX(-Math.PI / 2).translate(0, 0, L / 2); return l; })()); const o = new THREE.Mesh(g, (SHELLS.m ||= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.32 }))); o.frustumCulled = false; o.layers.set(0); return o;
}
/** A turn whose x and y (made square to x) are these. */
const basis2 = (x, y) => { const X1 = v3(...x).normalize(), Y1 = v3(...y).addScaledVector(X1, -v3(...y).dot(X1)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X1, Y1, v3().crossVectors(X1, Y1))); };
/** A turn that points -z along d, with up roughly along u. */
const lookQ = (out, d, u) => out.setFromRotationMatrix(_m.lookAt(O0, d, u));
export const label = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; };
const isIn = (o, p) => { for (let x = o; x; x = x.parent) if (x === p) return true; return false; };
/** Points of a model, in the frame of `root` (which sits at the origin while this runs), leaving out one part. */
function points(root, skip, every = 2) { const out = []; root.updateMatrixWorld(true); root.traverse(o => { if (!o.isMesh || (skip && isIn(o, skip))) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += every) out.push(v3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); }); return out; }
const HEAVY = { lmg: 13, sniper: 17, rocket: 12, rifle: 26, ak: 26, shotgun: 22 };

// ---------------------------------------------------------------- red dots: a mark far away behind the glass
// It is drawn by the direction from your eye through the glass, in the gun's own frame, so it lies where the bullet goes
// however you hold your head, as the real thing does.
const dotMat = holo => new THREE.ShaderMaterial({
  uniforms: { r: { value: 0.02 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  vertexShader: 'varying vec3 vP; varying vec3 vE; void main(){ vP = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 vP; varying vec3 vE; uniform float r;
    void main(){ if (length(vP.xy) > r) discard; vec3 d = vP - vE; if (d.z > -0.001) discard; vec2 a = d.xy / -d.z; float l = length(a), w = fwidth(l) + 1e-5, i = 1.0 - smoothstep(0.0026 - w, 0.0026 + w, l);
      ${holo ? 'i = max(i, 1.0 - smoothstep(0.0011, 0.0011 + w * 1.5, abs(l - 0.0135))); vec2 t = abs(a); i = max(i, (1.0 - smoothstep(0.0009, 0.0009 + w, min(t.x, t.y))) * step(0.0135, l) * step(l, 0.018));' : ''}
      vec3 c = vec3(1.0, 0.1, 0.05) * (i * 1.4 + exp(-l * 260.0) * 0.35); gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

// ---------------------------------------------------------------- scopes: a real picture in the eyepiece
const RET = { red: 0, duplex: 1, ring: 2, range: 3 }, WIDE = 0.2;
const GLASS = `varying vec3 vP; varying vec3 vE; uniform sampler2D img; uniform float r, on, ret, px;
  float bar(float a, float w){ return 1.0 - smoothstep(w - px, w + px, abs(a)); }
  void main(){
    vec2 l = vP.xy / r; float d = length(l); vec3 dir = normalize(vP - vE); float fr = 0.03 + 0.5 * pow(1.0 - abs(dir.z), 3.0);
    vec3 shine = mix(vec3(0.05, 0.07, 0.14), vec3(0.24, 0.3, 0.42), smoothstep(-0.6, 0.9, l.y - l.x * 0.4)) * (0.35 + fr);
    vec2 a = (vP.xy - vE.xy) / max(vE.z - vP.z, 0.001) / ${WIDE.toFixed(3)}; float e = length(a);
    vec2 u = a * (1.0 - 0.05 * e * e) * 0.5 + 0.5; vec3 c = vec3(texture2D(img, u + a * 0.0016 * e).r, texture2D(img, u).g, texture2D(img, u - a * 0.0016 * e).b);
    float lu = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, vec3(lu) * vec3(0.88, 0.93, 1.08), 0.12) * 0.95;
    #ifdef TONE_MAPPING
      c = toneMapping(c);
    #endif
    vec2 q = a; float ink = 0.0;
    if (ret < 0.5) ink = max(max(bar(q.y, 0.016) * step(0.32, abs(q.x)), bar(q.x, 0.02) * step(q.y, -0.32)), max(bar(q.y, 0.004), bar(q.x, 0.004)));
    else if (ret < 1.5) ink = max(max(bar(q.y, 0.016) * step(0.3, abs(q.x)), bar(q.x, 0.016) * step(0.3, abs(q.y))), max(bar(q.y, 0.0035), bar(q.x, 0.0035)));
    else if (ret < 2.5) ink = max(bar(length(q) - 0.3, 0.012), 1.0 - smoothstep(0.022 - px, 0.022 + px, length(q)));
    else { ink = max(bar(q.y, 0.005) * step(abs(q.x), 0.5), bar(q.x, 0.005) * step(abs(q.y), 0.5)); for (int i = 1; i < 6; i++) { float y = -0.09 * float(i), w = 0.05 + 0.025 * float(i); ink = max(ink, bar(q.y - y, 0.0045) * step(abs(q.x), w)); } }
    c *= 1.0 - ink * 0.96; if (ret < 0.5) { float red = max(max(bar(q.y, 0.006) * step(abs(q.x), 0.12), bar(q.x, 0.006) * step(abs(q.y), 0.12)), 1.0 - smoothstep(0.015 - px, 0.015 + px, length(q))); c = mix(c, vec3(1.0, 0.05, 0.02), clamp(red, 0.0, 1.0)); }
    // the edge of the picture is a black ring, and your eye off the middle brings its shadow in from the side
    float pupil = length(vE.xy) / 0.011; c *= 1.0 - smoothstep(0.94, 1.0, e); c *= 1.0 - smoothstep(0.55, 1.05, length(a - vE.xy / max(length(vE.xy), 1e-4) * pupil * 0.3) * (0.62 + 0.42 * min(pupil, 2.0))) * step(0.12, pupil) * min(1.0, pupil);
    c *= 1.0 - smoothstep(0.86, 1.0, d) * 0.7;
    vec3 dark = vec3(0.004, 0.005, 0.009) + shine * 0.5; gl_FragColor = vec4(mix(dark, c + shine * 0.05, on), 1.0);
    #include <colorspace_fragment>
  }`;

class Scope {
  constructor() { this.cam = new THREE.PerspectiveCamera(5, 1, 0.3, 900); this.k = 0; this.n = 0; this.now = null; this.u = { img: { value: null }, r: { value: 0.016 }, on: { value: 0 }, ret: { value: 1 }, px: { value: 0.004 } }; this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec3 vP; varying vec3 vE; void main(){ vP = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: GLASS }); }
  /** The glass at the back of a gun's scope. */
  fit(G, eye) { const m = new THREE.Mesh(new THREE.CircleGeometry(eye.r * 1.05, 48), this.mat); m.position.copy(eye.p); m.name = 'vr_scope'; G.obj.add(m); G.glass = m; G.eye = eye; }
  /** Before the world is drawn: is an eye close behind the glass? Then draw what it shows. */
  draw(vr, r, dt) {
    let best = null, bd = 0.42; const E = r.xr.getCamera?.().cameras || []; for (const H of Object.values(vr.hands)) { const G = H.hold?.type === 'gun' && H.hold.G; if (!G?.glass) continue; const at = G.glass.getWorldPosition(_a), f = _b.set(0, 0, 1).applyQuaternion(G.obj.quaternion); for (const c of E.length ? E : [vr.head]) { const e = _c.setFromMatrixPosition(c.matrixWorld).sub(at), d = e.length(); if (d < bd && e.dot(f) / d > 0.55) { bd = d; best = G; } } }
    const near = best ? clamp((0.42 - bd) / 0.12, 0, 1) : 0; this.k = damp(this.k, near, 16, dt); this.near = best && bd < 0.2 ? best : null; if (best) this.now = best; const G = this.now; this.u.on.value = this.k; if (!G || this.k < 0.01) return;
    const g = GUNS[G.id], mag = 1.32 / (g.scope || 0.3), S = light ? 384 : 512; if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType }); this.u.img.value = this.rt.texture; } this.u.r.value = G.eye.r; this.u.ret.value = RET[g.ret] ?? 1;
    const c = this.cam; c.fov = 2 * Math.atan(WIDE / mag) / DEG; c.updateProjectionMatrix(); G.glass.getWorldPosition(c.position).addScaledVector(_b.set(0, 0, -1).applyQuaternion(G.obj.quaternion), 0.1); c.quaternion.copy(G.obj.quaternion); c.updateMatrixWorld(); if (this.n++ % (this.slow ? 2 : 1)) return;
    const was = r.getRenderTarget(), xr = r.xr.enabled, hid = [vr.dolly, vr.signs.root, vr.grab.B?.g]; for (const H of Object.values(vr.hands)) hid.push(H.glove, H.hold?.G?.obj); const vis = hid.map(o => o?.visible); for (const o of hid) if (o) o.visible = false;
    r.xr.enabled = false; r.setRenderTarget(this.rt); r.clear(); r.render(game.scene, c); r.setRenderTarget(was); r.xr.enabled = xr; hid.forEach((o, i) => { if (o) o.visible = vis[i]; });
  }
}

export class Arms {
  constructor(vr) { this.vr = vr; this.guns = {}; this.loose = []; this.thrown = []; this.beams = []; this.scope = new Scope(); this.raw = []; }

  // ---------------------------------------------------------------- what state a gun is in
  /** The magazine in it (and how many rounds that holds), a round in the chamber, and whether it must be cocked. */
  st(slot) { const inv = game.weapon.inv[slot]; return inv.vr ||= { mag: true, n: Math.max(0, inv.ammo - 1), ch: inv.ammo > 0, cock: inv.ammo <= 0 }; }
  count(slot) { const inv = game.weapon.inv[slot], s = this.st(slot); return (inv.ammo = (s.mag ? s.n : 0) + (s.ch ? 1 : 0)); }
  /** The gun in this hand, or the one it helps to hold. */
  of(H) { return H?.hold?.type === 'gun' ? H.hold : null; }
  get held() { const V = this.vr, d = V.hands[V.set.hand], a = this.of(d); return a || this.of(V.other(d)) || Object.values(V.hands).map(h => this.of(h)).find(Boolean) || null; }

  // ---------------------------------------------------------------- making a gun
  /** One gun, made once, in three parts (body, magazine, slide or handle), with the places hands go worked out from its shape. */
  gun(id) {
    if (this.guns[id]) return this.guns[id]; const gun = GUNS[id], obj = new THREE.Group(), mag = new THREE.Group(), slide = new THREE.Group(), W = game.weapon, V = W.views[id], I = V?.info || {}; let tip, travel, glass = null;
    if (id === 'fennec') { const F = this._fennec(); F.body.forEach(m => obj.add(m)); F.mag.forEach(m => mag.add(m)); F.handle.forEach(m => slide.add(m)); tip = F.tip; travel = 0.075; }
    else { const g = gunModel(id), J = g.info; obj.add(g.body); slide.add(g.slide); mag.add(g.mag); tip = v3(0, J.muzzle[1], -J.muzzle[0]); travel = Math.max(0.025, J.slide || 0.035); g.body.traverse(o => { if (o.name === 'sight_glass') glass = o; }); }
    obj.add(slide, mag); obj.traverse(o => { o.layers.set(0); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    if (glass) { const [tint, shine, mark] = glass.children; shine.visible = false; mark.material = dotMat(gun.ret === 'holo'); mark.material.uniforms.r.value = mark.geometry.parameters.width / 2; mark.castShadow = tint.castShadow = false; }
    const box = new THREE.Box3().setFromObject(obj), mb = new THREE.Box3().setFromObject(mag), hasMag = !mb.isEmpty(), bore = tip.y, pistol = gun.slot === 1, rocket = !!gun.rocket;
    const mc = hasMag ? mb.getCenter(v3()) : v3(0, bore - 0.08, box.max.z - 0.2);
    const [hy, hz, lean] = HANDLE[id] || [-0.092, 0, 18], grip = v3(0, hy, hz), bull = hasMag && !rocket && !pistol && mc.z > grip.z + 0.03;
    // where the other hand goes: under the front of a long gun, around the hand on a pistol
    const fore = pistol ? v3(0, grip.y - 0.01, grip.z + 0.005) : v3(0, bore - 0.035, Math.max((bull ? grip.z - 0.1 : Math.min(grip.z, hasMag ? mb.min.z : grip.z) - 0.12), tip.z + 0.08));
    const magTop = hasMag ? v3(mc.x, mb.max.y, mc.z) : v3(0, bore, box.max.z), magGrab = pistol ? v3(mc.x, mb.min.y, mc.z) : mc.clone(), well = rocket ? v3(0, bore, box.max.z) : magTop.clone();
    // which way the magazine goes in: along itself, upwards; a rocket forwards from behind
    const into = v3(0, 1, 0); if (rocket) into.set(0, 0, -1); else if (hasMag) { const P = points(mag, null, 1), hi = v3(), lo = v3(); let a = 0, b = 0; for (const p of P) { if (p.y > mb.max.y - 0.03) { hi.add(p); a++; } else if (p.y < mb.min.y + 0.03) { lo.add(p); b++; } } if (a && b) { into.copy(hi.divideScalar(a)).sub(lo.divideScalar(b)); into.x = 0; into.normalize(); if (into.y < 0.8) into.set(0, 1, 0); } }
    // the handle to cock it with, as it was measured for each gun
    const sb = new THREE.Box3().setFromObject(slide), way = I.grab?.[0] || (gun.bolt ? 'bolt' : pistol ? 'slide' : 'left'), rackAt = I.grab ? v3(I.grab[3], I.grab[2], -I.grab[1]) : gun.bolt ? v3(I.knob?.[2] ?? 0.047, I.knob?.[1] ?? -0.045, -(I.knob?.[0] ?? -0.03)) : sb.isEmpty() ? v3(0, bore + 0.03, grip.z - 0.06) : pistol ? v3(0, sb.max.y - 0.006, sb.max.z - 0.022) : sb.getCenter(v3());
    // the mouth of the magazine: its middle, and how long a round fits in it
    const lips = { x: mc.x, z: mc.z, l: 0.03 }; if (hasMag && !rocket) { let a = 9, b = -9, c = 9, d = -9; for (const p of points(mag, null, 1)) if (p.y > mb.max.y - (pistol || id === 'fennec' ? 0.012 : 0.034)) { a = Math.min(a, p.z); b = Math.max(b, p.z); c = Math.min(c, p.x); d = Math.max(d, p.x); } if (b > a) { lips.z = (a + b) / 2; lips.x = (c + d) / 2; lips.l = b - a - 0.003; } }
    const hud = label(128, 64), hm = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.022), new THREE.MeshBasicMaterial({ map: hud.t, transparent: true, toneMapped: false, depthWrite: false })); hm.position.set(-0.034, bore + 0.026, grip.z - 0.02); hm.rotation.set(-0.35, -Math.PI / 2 + 0.75, 0, 'YXZ'); obj.add(hm);
    // the places a hand can hold it (made for the right hand; the left uses their mirror image). Around a part, the hand sits
    // where its fist would close on a bar through that part's middle, turned round the barrel by `a` (0: under, pi: on top)
    const pts = points(obj, mag, 3), ring = z => { let lo = Infinity, hi = -Infinity, wx = 0; for (const p of pts) if (Math.abs(p.z - z) < 0.015 && Math.abs(p.x) < 0.06 && p.y > bore - 0.12 && p.y < bore + 0.07) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); wx = Math.max(wx, Math.abs(p.x)); } return lo < hi ? { c: v3(0, (lo + hi) / 2, z), r: clamp(Math.max((hi - lo) / 2, wx), 0.012, 0.04) } : { c: v3(0, bore, z), r: 0.02 }; };
    const spots = [{ name: 'grip', p: grip.clone(), q: HAND_ON_GRIP.clone(), v: onHandle(lean) }], around = (name, z, a) => { const R = ring(z), q = a > 3 ? HAND_ON_TOP.clone() : Q().setFromAxisAngle(v3(0, 0, 1), a).multiply(HAND_ON_FRONT); spots.push({ name, p: R.c.clone().add(v3(Math.max(0, R.r - 0.016), 0, 0).applyQuaternion(q)), q, steer: true }); };
    if (pistol) { around('slide', (grip.z + tip.z) / 2, Math.PI); around('front', tip.z + 0.03, 0); const q = Q().setFromEuler(new THREE.Euler(0.12, 0.42, -0.1, 'YXZ')).multiply(HAND_ON_GRIP); spots.push({ name: 'cup', p: grip.clone().add(v3(0.024, -0.018, -0.026)), q }); }
    else { const h2 = FRONT[id]; if (h2) spots.push({ name: 'fore', p: v3(h2[3] || 0, h2[0], h2[1]), q: HAND_ON_GRIP.clone(), v: onHandle(h2[2]), steer: true, handle: true }); else around('fore', fore.z, 0); around('top', Math.max((fore.z + tip.z) / 2, fore.z - 0.06), Math.PI); { const R = ring(fore.z + 0.02), q = basis2([0.88, -0.45, 0.1], [0.35, 0.42, 0.83]); spots.push({ name: 'side', p: R.c.clone().add(v3(Math.max(0, R.r - 0.012), 0, 0).applyQuaternion(q)), q, steer: true }); }      // from the side, as you hold a controller: thumb over the top, fingers underneath
      
      if (hasMag && !rocket) spots.push({ name: 'well', p: v3(mc.x, mb.max.y - 0.012, mc.z), q: HAND_ON_GRIP.clone(), steer: Math.abs(mc.z - grip.z) > 0.08 });
      if (box.max.z - grip.z > 0.12) around('stock', box.max.z - 0.07, Math.PI);
      if (fore.z - tip.z > 0.16) around('barrel', tip.z + 0.05, 0); }
    for (const sp of spots) { sp.pl = v3(sp.handle ? sp.p.x : -sp.p.x, sp.p.y, sp.p.z); sp.ql = mirrorQ(sp.q); sp.vl = sp.v && mirrorQ(sp.v); }      // v: how the hand looks there; the barrel always points where you point
    const flash = new Muzzle(0); flash.group.position.copy(tip); obj.add(flash.group); const kit = new THREE.Group(); obj.add(kit); obj.visible = false; obj.matrixAutoUpdate = true; this.vr.scene.add(obj);
    const G = this.guns[id] = { id, obj, mag, slide, slide0: slide.position.z, still: !!I.still, travel, tip, len: 0, bore, grip, fore, well, into, magTop, magGrab, magLen: hasMag ? mb.max.y - mb.min.y : 0.1, rackAt, way, hasMag, pistol, rocket, bolt: !!gun.bolt, spots, hud, shown: '', flash, kit, key: '', box, port: v3(0.018, bore + 0.004, pistol ? sb.isEmpty() ? grip.z - 0.05 : (sb.min.z + sb.max.z) / 2 : mc.z - 0.015), sight: v3(I.side || 0, I.sight ?? bore + 0.04, 0),
      heavy: HEAVY[KIND[id]] || 60, belt: id === 'm249' || id === 'negev' || id === 'xm250', lips, kz: new Spring(260, 18), kx: new Spring(240, 16), ky: new Spring(220, 15), kr: new Spring(200, 14), q: Q(), p: v3(), oq: Q(), op: v3(), push: 0, cyc: 9, tipW: v3(), tipL: v3(), hitT: 0, rest: 0, fresh: true };
    if (V?.ocular) this.scope.fit(G, V.ocular); this._shape(G); return G;
  }
  /** What hands feel of a gun: its handle finely, all of it roughly, and what moves by itself. Worked out bit by bit (_cook). */
  _shape(G) {
    const o = G.obj, p = o.position.clone(), q = o.quaternion.clone(), g = G.grip; o.position.set(0, 0, 0); o.quaternion.identity(); o.updateMatrixWorld(true); const hard = x => ![].concat(x.material)[0].transparent, T = soup(o, o, x => hard(x) && !isIn(x, G.mag) && !isIn(x, G.slide) && !isIn(x, G.kit)), S = G.S = { hand: new Solid(T, 0.0025, new THREE.Box3(v3(-0.05, g.y - 0.075, g.z - 0.1), v3(0.05, g.y + 0.08, g.z + 0.06))), body: new Solid(T, 0.0045), slide: null, mag: null }, a = soup(o, G.slide, hard), b = soup(o, G.mag, hard); if (a.length) S.slide = new Solid(a, 0.004); if (b.length) S.mag = new Solid(b, 0.0035); o.position.copy(p); o.quaternion.copy(q); this.raw.push(...Object.values(S).filter(Boolean));
  }
  _cook(ms) { const t = performance.now(); while (this.raw.length && performance.now() - t < ms) if (this.raw[0].work(ms)) this.raw.shift(); }
  /** What a hand near a gun can feel of it. M: from the hand's frame to the gun's. */
  _touch(F, G, M, fine, mag = true) { const S = G.S; if (fine) F.solid(S.hand, M); else F.solid(S.body, M); if (S.slide?.ready) F.solid(S.slide, M, G.slide.position.z - G.slide0); if (mag && S.mag?.ready && G.mag.visible) F.solid(S.mag, M); if (G.S.kit?.ready) F.solid(G.S.kit, M); }
  /** How a hand lies on one of a gun's holds: found once, from the shape of the gun and the hand's own joints. */
  fit(G, sp, side, od) {
    const S = G.S, key = side + (sp.name === 'cup' ? '' : ''); void od; const all = (sp.fits ||= {}); if (all[key]) return all[key]; const main = sp.name === 'grip', grip = main || !!sp.handle; if (!(main ? S.hand : S.body).ready || (S.slide && !S.slide.ready) || (S.mag && !S.mag.ready)) return null;
    const rig = this.vr.rig, F = rig.feel, L = side === 'left', cup = sp.name === 'cup', first = cup && this.fit(G, G.spots[0], L ? 'right' : 'left'); if (cup && !first) return null; const base = new THREE.Matrix4().compose(L ? sp.pl : sp.p, L ? sp.vl || sp.ql : sp.v || sp.q, ONE1); if (L) base.multiply(MIRROR);
    const set = (q, o) => { const M = base.clone(); if (o) M.multiply(_m.makeTranslation(o.x, o.y, o.z)); if (q) M.multiply(_m.makeRotationFromQuaternion(q)); F.clear(); this._touch(F, G, M, main); if (first) F.solid(first.flesh, M); return M; };
    // the palm: turned a little round the handle, so that it stands behind the hand; and laid against it
    let o, q = null; if (grip) { q = Q().setFromAxisAngle(v3(0, 0, 1), (this.turn ?? 24) * DEG); set(q); const c = v3(0.026, -0.012, 0), iq = q.clone().invert(); o = c.clone().sub(c.clone().applyQuaternion(q)).applyQuaternion(iq); rig.settle(F, [v3(1, 0, 0), v3(0, 1, 0)], 0.009, o); o.applyQuaternion(q); } else { set(null); o = rig.settle(F, [v3(1, 0, 0)], 0.028, v3(), 0.02); }
    const M = set(q, o), K = rig.sk, f = rig.grasp(grip ? { to: [main ? 0.55 : 1, 1, 1, 1], thumb: THUMB.round, start: [THUMB.out, THUMB.low, THUMB.under, THUMB.lower], seek: true } : cup ? { to: [1, 1, 1, 1], thumb: THUMB.press, start: [THUMB.up, THUMB.side] } : {}, F); f.o = o; f.q = q;
    if (main) {
      f.flesh = new Flesh(K, f.A, f.W, M); const T = TRIGGER[G.id], r = f.A[0]; f.rest = r; if (T && !G.rocket) { const inv = M.clone().invert(), at = z => v3(0, T[0], T[1] + z).applyMatrix4(inv), d = v3(0, 0, 1).transformDirection(inv); f.trig = [K.reach(0, at(0), d, F), K.reach(0, at(0.005), d, F)]; const s = K.close(0, [-0.14, 0.09, 0.05, 1.1], [0.75, 0.5, 0.25, 1], F, [0, 0, 0, 0]); void s; f.rest = [0, 0, 0, 0]; K.close(0, [-0.14, 0.09, 0.05, 1.1], [0.75, 0.5, 0.25, 1], F, f.rest); }
    }
    return (all[key] = f);
  }
  /** Silencers, grips, lasers and torches from your loadout. */
  _kit(G) {
    const K = game.weapon.kits?.[G.id]; if (!K) return; const key = JSON.stringify(kitOf(G.id)); if (G.key === key) return; G.key = key; G.len = fit(G.kit, K.spot, G.id) || 0; G.kit.traverse(o => { o.layers.set(0); if (o.isMesh) o.castShadow = true; }); G.flash.group.position.set(G.tip.x, G.tip.y, G.tip.z - G.len); G.rail = K.spot.rail;
  }
  /** The Fennec you see on a flat screen is one model with the arms; cut its body, magazine and charging handle out of it. */
  _fennec() {
    const w = game.weapon, B = w.bones, sl = B.tag_sling, keep = Object.entries(w.acts).map(([n, a]) => [a, a.weight, a.time, a.paused]); for (const [a] of keep) a.weight = 0; const A = w.acts.idle; A.weight = 1; A.time = 0; A.paused = true; w.mixer.update(0); w.root.updateMatrixWorld(true);      // as it is held at rest
    const Wi = new THREE.Matrix4().compose(sl.getWorldPosition(v3()), w.frameQ, v3(1, 1, 1)).invert(), out = { body: [], mag: [], handle: [], tip: B.tag_flash.getWorldPosition(v3()).applyMatrix4(Wi) };
    const MAG = /^(j_mag1|j_follower|j_bullet\d)$/, HANDLE = /^(j_charging_handle|j_charginghandle2)$/, N = new THREE.Matrix3(), p = v3(), n = v3();
    for (const o of w.fennec.meshes) {
      const g = o.geometry, P = g.attributes.position, NO = g.attributes.normal, UV = g.attributes.uv, S = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = o.skeleton.bones, inv = o.skeleton.boneInverses, si = bones.indexOf(sl);
      // each corner through its own bone as it stands now; the magazine through the sling as the model was made, so it sits in the gun
      const per = new Map(), kinds = [], mats = [];
      for (let i = 0; i < P.count; i++) {
        let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const wk = SW.getComponent(i, k); if (wk > bw) { bw = wk; best = S.getComponent(i, k); } }
        const bn = bones[best], kind = MAG.test(bn.name) ? 'mag' : HANDLE.test(bn.name) ? 'handle' : 'body', key = kind === 'mag' && si >= 0 ? -1 : best;
        if (!per.has(key)) per.set(key, key === -1 ? Wi.clone().multiply(sl.matrixWorld).multiply(inv[si]).multiply(o.bindMatrix) : Wi.clone().multiply(bn.matrixWorld).multiply(inv[best]).multiply(o.bindMatrix));
        kinds.push(kind); mats.push(per.get(key));
      }
      const idx = g.index ? g.index.array : [...Array(P.count).keys()];
      for (const kind of ['body', 'mag', 'handle']) {
        const map = new Map(), pos = [], nor = [], uv = [], ix = [];
        for (let t = 0; t < idx.length; t += 3) { if (kinds[idx[t]] !== kind) continue; for (let c = 0; c < 3; c++) { const v = idx[t + c]; let j = map.get(v);
          if (j === undefined) { j = pos.length / 3; map.set(v, j); const M4 = mats[v]; N.getNormalMatrix(M4); p.fromBufferAttribute(P, v).applyMatrix4(M4); n.fromBufferAttribute(NO, v).applyMatrix3(N).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); if (UV) uv.push(UV.getX(v), UV.getY(v)); }
          ix.push(j); } }
        if (!ix.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (UV) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeBoundingSphere();
        out[kind].push(new THREE.Mesh(geo, o.material));
      }
    }
    for (const [a, wt, t, p] of keep) { a.weight = wt; a.time = t; a.paused = p; } w.mixer.update(0); return out;
  }
  /** A loose magazine (or rocket), its top at its origin, standing as it does in the gun. */
  piece(G) {
    const o = new THREE.Group(), inner = G.mag.clone(true); inner.visible = true; inner.position.copy(G.mag.position).sub(G.magTop); o.add(inner); if (G.rocket) inner.position.copy(G.mag.position).sub(G.well);
    o.traverse(x => { x.layers.set(0); if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; } });
    // the first round looks out between its lips
    const b = !G.belt && round(G.id); if (b) { const L = G.lips, k = Math.min(1, L.l / ROUND[G.id][0]); b.scale.set(1, 1, k); b.position.set(L.x - G.magTop.x, -ROUND[G.id][1] * 0.3, L.z - G.magTop.z); b.name = 'top'; o.add(b); } return o;
  }
  /** The round on its way: with the slide or the bolt open you see it lie on the magazine, and it goes in as they close. */
  _chamber(G, s) {
    const k = clamp((G.slide.position.z - G.slide0 + (G.bolt && G.slide.rotation.z ? 0.008 : 0)) / G.travel, 0, 1), on = k > 0.08 && s.mag && s.n > 0 && !G.rocket && !G.belt; if (!on) { if (G.shell) G.shell.visible = false; return; } const o = (G.shell ||= round(G.id)); if (!o) return; if (!o.parent) G.obj.add(o); o.visible = true; const L = ROUND[G.id][0], t = 1 - Math.min(1, k / 0.7), z0 = G.lips.z, z1 = z0 - L * 0.9; o.position.set(0, lerp(G.magTop.y - 0.001, G.bore, Math.min(1, t * 1.6)), lerp(z0, z1, t)); o.rotation.x = 0.16 * Math.sin(Math.min(1, t * 1.6) * Math.PI);
  }

  // ---------------------------------------------------------------- taking it and letting go
  take(H, slot) {
    const V = this.vr, O = V.other(H), was = this.of(O); if (was?.slot === slot) this.drop(O, true);
    const id = game.weapon.inv[slot].id, G = this.gun(id), s = this.st(slot); this._kit(G); G.obj.visible = true; G.mag.visible = s.mag; G.fresh = true; G.push = 0; H.hold = { type: 'gun', slot, G, sp: G.spots[0], next: 0, held: true, two: null, pose: X => this._fist(X) };
    game.weapon.gi = slot; game.weapon.slot = game.weapon.nextSlot = slot; game.weapon.tool = 0; game.audio?.play('select', { gain: 0.5, pos: H.pos }); game.audio?.play('cloth', { gain: 0.5, pos: H.pos }); V.buzz(H, 0.4, 30); return G;
  }
  /** Which fingers close how far: the trigger finger lies along the gun until it is on the trigger. */
  _fist(H) { const h = H.hold, on = h.sp?.name === 'grip'; return on ? [H.onT ? 0.4 + H.tr * 0.35 : 0.15, 1, 1, 1, 0, 1] : h.sp?.name === 'cup' ? POSE.cup : POSE.around; }
  /** Let go. The other hand keeps it if it has it; thrown hard it flies; otherwise it goes back where it hangs. */
  drop(H, quiet) {
    const h = H.hold, T = h.two, G = h.G, V = this.vr; H.hold = null;
    if (T?.hold?.type === 'fore' && !quiet) { T.hold = { type: 'gun', slot: h.slot, G, sp: T.hold.sp, next: h.next, held: true, two: null, key: h.key, pose: X => this._fist(X) }; return; }
    if (T) T.hold = null; const v = quiet ? null : V.rig.fling(H, _e), fast = v && v.length() > 3 && !V.grab.near(H, 'back');
    if (fast) this._fling(G, h.slot, v.clone().add(game.player.vel), H); else if (!quiet) game.audio?.play('cloth', { gain: 0.45, rate: 0.9, pos: H.pos }); G.obj.visible = false; G.slide.position.z = G.slide0;
  }
  _fling(G, slot, v, H) {
    const q = game.props?.spawnGun?.(G.obj.position.clone(), G.obj.quaternion.clone(), v, G.id); if (!q) return; q.ammo = this.count(slot); q.body?.setAngvel?.({ x: H.spin.x, y: H.spin.y, z: H.spin.z }, true); this.thrown.push({ q, t: 0, at: G.obj.position.clone(), hit: false }); game.audio?.play('whoosh', { gain: 0.35, pos: H.pos }); if (this.thrown.length > 5) { const o = this.thrown.shift(); if (!o.q.gone) game.props.remove(o.q, false); }
  }
  /** Another hand closes on a held gun: its handle, its magazine, or any free place to hold. Gives back [score, action] pairs. */
  offers(H, og, out) {
    const G = og.G, s = this.st(og.slot), at = p => H.pos.distanceTo(G.obj.localToWorld(_a.copy(p))), L = H.side === 'left';
    if (!G.rocket) { const p = _b.copy(G.rackAt); p.z += G.slide.position.z - G.slide0; const wait = !s.ch && s.mag && s.n > 0; out.push([at(p) / (wait ? 0.13 : 0.085) + (wait ? -0.3 : s.ch && !s.back ? 0.3 : 0), () => this._takeRack(H, og)]); }      // a gun that is ready is more likely to be held than cocked, one that waits for it the other way round
    if (s.mag && G.hasMag && !G.rocket) out.push([at(G.magGrab) / (G.pistol ? 0.06 : 0.1), () => this.magOut(og, H)]);
    // of two holds that are as near, the one your hand is turned for
    const turn = _q2.copy(G.obj.quaternion).invert().multiply(H.q); for (const sp of G.spots) if (sp !== og.sp) { const q = L ? sp.vl || sp.ql : sp.v || sp.q; out.push([at(L ? sp.pl : sp.p) / 0.135 + 0.06 + 0.18 * Math.acos(Math.min(1, Math.abs(turn.dot(q)))) / (Math.PI / 2), () => this._second(H, og, sp)]); }
  }
  _second(H, og, sp) {
    const V = this.vr, O = Object.values(V.hands).find(x => x.hold === og); if (!O) return;
    // the hand on the handle is the one that carries the gun, whichever came first
    if (sp.name === 'grip') { H.hold = { ...og, sp, two: O, held: true, pose: X => this._fist(X) }; O.hold = { type: 'fore', G: og.G, sp: og.sp, pose: X => this._fist(X) }; }
    else { H.hold = { type: 'fore', G: og.G, sp, pose: X => this._fist(X) }; og.two = H; }
    game.audio?.play('cloth', { gain: 0.2, rate: 1.3, pos: H.pos }); V.buzz(H, 0.25, 20);
  }
  /** The hand that only helped lets go. */
  loosen(H) { const O = this.vr.other(H); if (O?.hold?.two === H) O.hold.two = null; H.hold = null; }

  // ---------------------------------------------------------------- magazines
  /** The magazine comes out: into a hand, which then has to draw it clear, or loose. */
  magOut(og, H) {
    const G = og.G, s = this.st(og.slot), V = this.vr, n = s.n; s.mag = false; s.n = 0; this.count(og.slot); G.mag.visible = false; const m = this.piece(G); G.obj.localToWorld(m.position.copy(G.rocket ? G.well : G.magTop)); m.quaternion.copy(G.obj.quaternion); V.scene.add(m);
    game.audio?.play('magOut', { gain: 0.6, pos: m.position }); V.buzz(Object.values(V.hands).find(x => x.hold === og), 0.4, 40); if (!H) return { m, n };
    H.hold = { type: 'mag', id: G.id, obj: m, n, out: true, rail: true, g: this.along(H, m.position, v3(0, -1, 0).applyQuaternion(m.quaternion), G), pose: () => POSE.mag }; this._magFit(H, H.hold, G); V.buzz(H, 0.5, 40); return null;
  }
  /** A or X lets it fall. */
  eject(H) {
    const h = H.hold; if (!h || !h.G.hasMag || !this.st(h.slot).mag) return false; if (h.G.rocket) return false; const { m, n } = this.magOut(h, null), v = _c.set(0, -1.1, 0).applyQuaternion(h.G.obj.quaternion).add(H.vel).add(game.player.vel); this.loosen_(m, v, h.G, n); return true;
  }
  /** The fingers round a magazine, the first one along its front edge, pointing at the rounds. */
  _magFit(H, h, G) {
    if (G.rocket || !G.S.mag?.ready) return; h.solid = G.S.mag; h.top = G.magTop; const g = h.g = Math.round(h.g * 100) / 100; h.fit = this.vr.rig.known(`mag ${G.id} ${H.side} ${g}`, () => { const M = new THREE.Matrix4().makeTranslation(G.magTop.x, G.magTop.y, G.magTop.z).multiply(_m.makeRotationFromQuaternion(FROM_MAG)).multiply(new THREE.Matrix4().makeTranslation(0, 0, g)); if (H.side === 'left') M.multiply(MIRROR);
      // a wide one lies further out on the fingers, so that the thumb gets round its back edge
      let a = null, b = null; for (let z = -0.09; z < 0.09; z += 0.002) if (G.S.mag.at(G.magTop.x, G.magTop.y - g, G.magTop.z + z) < 0) { a ??= z; b = z; } const mid = a === null ? 0 : (a + b) / 2, half = a === null ? 0.02 : (b - a) / 2; return this.vr.rig.fitTo([[G.S.mag, M]], { to: [0.42, 1, 1, 1], seek: true }, { along: [v3(1, 0, 0)], most: 0.022, o: v3(-0.004, mid + clamp(half - 0.017, 0, 0.026), 0) }); });
  }
  /** How far down a magazine (from its top, along `dn`) the hand closes on it: wherever it is, within the magazine. */
  along(H, top, dn, G) { const len = G.rocket ? 0.3 : G.magLen; if (!top) return Math.min(0.065, len * 0.5); return clamp(_a.copy(H.pos).sub(top).dot(dn), Math.min(0.03, len * 0.3), Math.max(0.03, len - 0.02)); }
  /** A fresh one from your belt. */
  fresh(H, G, top, dn) { const m = this.piece(G); this.vr.scene.add(m); H.hold = { type: 'mag', id: G.id, obj: m, n: G.rocket ? 1 : modded(G.id).mag, g: this.along(H, top, dn, G), pose: () => POSE.mag }; this._magFit(H, H.hold, G); game.audio?.play('cloth', { gain: 0.5, rate: 1.1, pos: H.pos }); this.vr.buzz(H, 0.3, 30);
    const og = this.of(this.vr.other(H)); if (og && stress(game.weapon) >= 1.1) game.mine?.line(this._empty(og) ? 'load' : 'hurry');      // loading with somebody after you
  }
  /** It falls, turns and lies on the ground, where you can pick it up again. */
  loosen_(obj, v, G, n) {
    if (this.loose.length > 9) this._gone(0); const W = game.phys.world, b = new THREE.Box3(), i = obj.quaternion.clone(), p = obj.position.clone(); obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.updateMatrixWorld(true); b.setFromObject(obj); obj.position.copy(p); obj.quaternion.copy(i); const c = b.getCenter(v3()), s = b.getSize(v3()).multiplyScalar(0.5);
    const body = W.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(i).setLinearDamping(0.1).setAngularDamping(0.6).setCcdEnabled(true)); body.setLinvel({ x: v.x, y: v.y, z: v.z }, true); body.setAngvel({ x: rand(-3, 3), y: rand(-3, 3), z: rand(-3, 3) }, true);
    W.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(0.008, s.x), Math.max(0.012, s.y), Math.max(0.01, s.z)).setTranslation(c.x, c.y, c.z).setMass(0.45).setFriction(0.8).setRestitution(0.12).setCollisionGroups(GROUP.bits), body); this.loose.push({ obj, body, id: G.id, n, t: 0, c, r: Math.max(s.x, s.y, s.z), fast: v.length(), hits: 0 });
  }
  _gone(i, keep) { const L = this.loose[i]; game.phys.removeBody(L.body); if (!keep) L.obj.removeFromParent(); this.loose.splice(i, 1); }
  /** Magazines lying about. */
  looseOffers(H, out) { this.loose.forEach((L, i) => { const d = Math.max(0, H.pos.distanceTo(_a.copy(L.c).applyQuaternion(L.obj.quaternion).add(L.obj.position)) - L.r * 0.6); if (d < 0.12) out.push([d / 0.12, () => this.pick(H, L)]); }); }
  pick(H, L) { const G = this.gun(L.id), top = L.obj.position.clone(), dn = v3(0, -1, 0).applyQuaternion(L.obj.quaternion), i = this.loose.indexOf(L); if (i < 0) return; this._gone(i, true); H.hold = { type: 'mag', id: L.id, obj: L.obj, n: L.n, g: this.along(H, top, dn, G), pose: () => POSE.mag }; this._magFit(H, H.hold, G); game.audio?.play('cloth', { gain: 0.3, rate: 1.3, pos: H.pos }); this.vr.buzz(H, 0.3, 25); }
  _loose(dt) {
    for (let i = this.loose.length - 1; i >= 0; i--) { const L = this.loose[i], b = L.body; if ((L.t += dt) > 45) { this._gone(i); continue; } if (b.isSleeping()) continue; const t = b.translation(), r = b.rotation(), v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z); L.obj.position.set(t.x, t.y, t.z); L.obj.quaternion.set(r.x, r.y, r.z, r.w); if (L.fast - sp > 1 && L.hits++ < 3) game.audio?.play('bounce', { gain: clamp((L.fast - sp) * 0.07, 0.06, 0.3), rate: rand(1.2, 1.5), pos: L.obj.position, ref: 3, gap: 0.04 }); L.fast = sp; }
    for (let i = this.thrown.length - 1; i >= 0; i--) { const T = this.thrown[i]; if (T.q.gone || (T.t += dt) > 12) { if (!T.q.gone) game.props.remove(T.q, false); this.thrown.splice(i, 1); continue; } const p = T.q.p1; if (!T.hit && T.t < 3) { const d = _a.copy(p).sub(T.at), l = d.length(), sp = l / Math.max(dt, 1e-3); if (l > 0.02 && sp > 4) { const h = game.weapon._trace(_b.copy(T.at), d.divideScalar(l), l + 0.15); if (h?.npc) { T.hit = true; this.vr.strike(null, h, d, clamp(sp * 5, 20, 70), 120 + sp * 12); } } } T.at.copy(p); }
  }
  /** A magazine in your hand. At the gun it slides up the well as you push it, and clicks in at the top. */
  mag(H, h) {
    const V = this.vr, o = h.obj, G2 = this.gun(h.id); o.quaternion.copy(H.q).multiply(MAG_IN_HAND); if (G2.rocket) o.quaternion.multiply(_q3.setFromAxisAngle(X, Math.PI / 2)); const g = _d.set(0, 0, -h.g).applyQuaternion(H.q); o.position.copy(g).add(H.pos); if (G2.rocket) o.position.sub(_e.set(0, 0, h.g).applyQuaternion(o.quaternion)).sub(g); const wasOn = h.rail; h.rail = false;
    const O = V.other(H), og = this.of(O), G = og?.G, bad = !G || h.out ? 0 : G.id !== h.id ? 1 : this.st(og.slot).mag ? 2 : 0; if (bad) this._bump(H, h, G, bad);
    if (!G || G.id !== h.id || this.st(og.slot).mag || (G.rocket && !this._empty(og))) { h.out = false; return; }
    const rel = G.obj.worldToLocal(_a.copy(o.position)), d = _b.copy(G.well).sub(rel), depth = d.dot(G.into), side = d.addScaledVector(G.into, -depth).length(), up = _c.set(0, 1, 0).applyQuaternion(o.quaternion).dot(_f.set(0, 1, 0).applyQuaternion(G.obj.quaternion)), far = h.out ? 0.3 : G.rocket ? 0.34 : clamp(G.magLen * 0.6, 0.06, 0.11);
    if (h.out && depth > 0.03) { h.out = false; }
    if (depth > far || depth < -0.09 || side > (wasOn ? 0.085 : 0.055) + (V.set.easy ? 0.035 : 0) || (!h.out && !wasOn && !V.set.easy && !G.rocket && up < 0.3)) return;
    const in_ = Math.max(depth, 0); if (!h.out && in_ < 0.014) return this._seat(H, h, og, O);
    h.rail = true; if (!wasOn) { game.audio?.play('cloth', { gain: 0.25, rate: 1.7, pos: o.position }); V.buzz(H, 0.25, 15); h.tick = in_; } else if (Math.abs(in_ - (h.tick ?? in_)) > 0.012) { h.tick = in_; V.buzz(H, 0.12, 8); }
    o.quaternion.copy(G.obj.quaternion); G.obj.localToWorld(o.position.copy(G.well).addScaledVector(G.into, -in_));
    if (!G.rocket) { H.glove.quaternion.copy(o.quaternion).multiply(FROM_MAG); H.glove.position.copy(o.position).sub(_d.set(0, 0, -h.g).applyQuaternion(H.glove.quaternion)); h.set = true; }
  }
  /** It will not go in: 1 it belongs to another gun, 2 there is one in the gun already. */
  _bump(H, h, G, why) {
    const d = G.obj.localToWorld(_e.copy(G.well)).distanceTo(h.obj.position); if (d > 0.16) h.no = false; if (d > 0.07 || h.no) return; h.no = true; game.audio?.play('bounce', { gain: 0.25, rate: 1.4, pos: h.obj.position }); this.vr.buzz(H, 0.6, 35);
    this.vr.signs.once('no' + why, H, why === 1 ? `That one is for the ${GUNS[h.id].name}` : G.rocket ? 'There is a rocket in it already' : `There is one in the gun already. Press ${H.side === 'left' ? 'A' : 'X'} to drop it`, true); if (stress(game.weapon) > 0.3) game.mine?.line('jam');
  }
  _empty(og) { return !this.st(og.slot).ch; }
  _seat(H, h, og, O) {
    const G = og.G, s = this.st(og.slot), V = this.vr; s.mag = true; s.n = h.n ?? modded(G.id).mag; h.obj.removeFromParent(); H.hold = null; G.mag.visible = true; const at = { pos: G.obj.position };
    if (G.rocket) { s.ch = true; s.n = 0; s.cock = false; game.audio?.play('magIn', { gain: 0.7, rate: 0.8, ...at }); game.audio?.play('seat', { gain: 0.6, delay: 0.15, ...at }); }
    else { s.cock = !s.ch; game.audio?.play('magIn', { gain: 0.6, ...at }); game.audio?.play('seat', { gain: 0.5, delay: 0.06, ...at }); if (V.set.easy && s.cock) setTimeout(() => this.home(og, true), 260); }
    this.count(og.slot); V.buzz(H, 0.6, 50); V.buzz(O, 0.5, 50); G.kz.kick(-0.12); G.kx.kick(0.4);
  }
  /** One hand only: the empty gun held at your belt for a moment takes a new magazine by itself. */
  _solo(H, h, dt) {
    const s = this.st(h.slot), V = this.vr; if (s.mag || h.two || !V.grab.near(H, 'mags')) { h.solo = 0; return; } h.solo = (h.solo || 0) + dt; if (h.solo > 0.35) { h.solo = 0; V.grab.pouch?.(); this._seat({ hold: null }, { n: undefined, obj: new THREE.Object3D() }, h, H); }
  }

  // ---------------------------------------------------------------- the handle, the slide, the bolt
  /** How this hand takes this gun's handle, slide or bolt. */
  _cocked(G, side) {
    const x = G.rackAt.x, w = Math.abs(x) < 0.012 ? (G.way === 'slide' ? 'slide' : 'rear') : (x < 0) === (side === 'left') ? 'near' : 'far', C = COCK[w]; return this.vr.rig.known(`cock ${G.id} ${side}`, () => { const q = handQ(side, C.palm, C.fingers), at = v3(C.at[0] * (side === 'left' ? -1 : 1), C.at[1], C.at[2]), S = G.S, r = { q, at, w, fit: null }; r.make = () => { if (!S.slide?.ready || !S.body.ready) return null; const M = new THREE.Matrix4().compose(G.rackAt.clone().sub(at.clone().applyQuaternion(q)), q, ONE1); if (side === 'left') M.multiply(MIRROR); return this.vr.rig.fitTo([[S.slide, M], [S.body, M]], { seek: true, to: w === 'slide' ? [1, 1, 1, 1] : [1, 1, 0.95, 0.95] }, { along: [v3(1, 0, 0)], most: w === 'slide' ? 0.02 : 0.006 }); }; return r; });
  }
  _takeRack(H, og) {
    const G = og.G, C = this._cocked(G, H.side); H.hold = { type: 'rack', G, og, C, fit: C.fit ||= C.make(), from: G.obj.worldToLocal(_b.copy(H.pos)).z - (G.slide.position.z - G.slide0), pull: G.slide.position.z - G.slide0, turn: 0, pose: () => POSE.rack }; G.free = 0; game.audio?.play('cloth', { gain: 0.25, rate: 1.4, pos: H.pos }); this.vr.buzz(H, 0.3, 20);
  }
  rack(H, h, rdt = 0.014) {
    const G = h.G, V = this.vr, og = h.og; if (this.of(V.other(H)) !== og) { H.hold = null; this._slide(G, 0); return; } const loc = G.obj.worldToLocal(_a.copy(H.pos)), T = G.travel; if (Math.hypot(loc.x - G.rackAt.x, loc.y - G.rackAt.y) > 0.24) { this.unrack(H); return; }
    // it runs against its spring: ticks under your fingers on the way, a knock right back and another home
    const was = h.pull; h.pull = clamp(loc.z - h.from, 0, T); if (Math.floor(h.pull / 0.007) !== Math.floor(was / 0.007)) V.buzz(H, 0.1 + 0.15 * h.pull / T, 9); this._slide(G, h.pull / T); if (h.pull > T * 0.72 && !h.back) { h.back = true; game.audio?.play('rack', { gain: 0.6, pos: G.obj.position }); V.buzz(H, 0.7, 35); this._open(og); } if (h.back && h.pull < T * 0.28) { h.back = false; this.home(og); V.buzz(H, 0.55, 28); }
    // the hand turns to the way such a handle is taken, mostly, and stays on it
    const z = G.bolt ? Math.min(1, h.pull / 0.012) * LIFT : 0, C = h.C; h.turn = damp(h.turn, 0.82, 16, rdt); H.glove.quaternion.copy(H.q).slerp(_q.copy(G.obj.quaternion).multiply(C.q), h.turn); _c.copy(G.rackAt); if (z) { _c.y -= G.bore; _c.applyAxisAngle(_e.set(0, 0, 1), z); _c.y += G.bore; } _c.z += h.pull; G.obj.localToWorld(H.glove.position.copy(_c)).sub(_d.copy(C.at).applyQuaternion(H.glove.quaternion)); h.set = true; h.fit ||= C.fit ||= C.make();
  }
  /** Where the slide, handle or bolt is: 0 home, 1 right back. A bolt is lifted first. */
  _slide(G, k) { const z = G.slide0 + G.travel * k, S = G.slide; if (!G.bolt) { S.position.z = z; return; } const a = Math.min(1, k * G.travel / 0.012) * LIFT; S.position.set(Math.sin(a) * G.bore, G.bore - Math.cos(a) * G.bore, G.slide0 + Math.max(0, G.travel * k - 0.008)); S.rotation.z = a; }
  /** Right back: what was in the chamber flies out. */
  _open(og) { const s = this.st(og.slot), G = og.G; if (s.ch && !game.opts.bottomless) { s.ch = false; this._case(G); } else if (G.bolt && s.spent) { s.spent = false; this._case(G); } s.cock = true; this.count(og.slot); }
  /** Home again: the next round is in the chamber, if there is one. */
  home(og, alone) {
    const s = this.st(og.slot), G = og.G; if (alone) { this._open(og); G.cyc = 0; game.audio?.play('rack', { gain: 0.5, pos: G.obj.position }); } if (s.mag && s.n > 0) { if (!game.opts.bottomless || !s.ch) s.n--; s.ch = true; s.cock = false; } else s.cock = !s.ch; s.back = false; this.count(og.slot); game.audio?.play('release', { gain: 0.6, pos: G.obj.position }); G.kz.kick(-0.25); G.kx.kick(-0.5);
  }
  unrack(H) { const h = H.hold, G = h.G; H.hold = null; G.free = h.pull / G.travel; G.freeB = h.back ? h.og : null; G.freeT = 0; if (G.bolt && h.back) { G.free = 0; this.home(h.og); this._slide(G, 0); } }
  /** B or Y with a gun in your hand: a slide that stayed back runs home, and a gun that has to be cocked is cocked. */
  letGo(H) { const h = this.of(H) || this.of(this.vr.other(H)); if (!h) return false; const s = this.st(h.slot); if (s.ch || !s.mag || s.n <= 0 || h.G.rocket) return false; this.home(h, !s.back); this.vr.buzz(H, 0.5, 30); return true; }
  /** A short press otherwise: single shots or automatic. */
  mode(H) { const h = this.of(H) || this.of(this.vr.other(H)); if (!h) return; const inv = game.weapon.inv[h.slot], gun = modded(h.G.id); if (!gun.auto || gun.pellets) return; inv.auto = inv.auto === false; game.audio?.gun?.('dry'); this.vr.buzz(H, 0.3, 20); this.vr.signs.note(H, inv.auto ? 'AUTO' : 'SINGLE'); }

  // ---------------------------------------------------------------- once per picture for each held gun
  frame(H, h, rdt) {
    const G = h.G, V = this.vr, gun = modded(G.id), inv = game.weapon.inv[h.slot], s = this.st(h.slot), o = G.obj, L = H.side === 'left', sp = h.sp, P1 = L ? sp.pl : sp.p; this._kit(G);
    // the gun hangs from the hand that took it, as that hand holds it; a second hand held well away from the first aims it along both
    const want = _q.copy(H.q).multiply(_q2.copy(L ? sp.ql : sp.q).invert()), T = h.two?.hold?.type === 'fore' ? h.two : null, s2 = T?.hold.sp, P2 = s2 && (T.side === 'left' ? s2.pl : s2.p), both = T && s2.steer !== false && s2.name !== 'cup' && P2.distanceTo(P1) > 0.08; if (h.two && !T) h.two = null;
    if (both) { const f = _d.copy(T.pos).sub(H.pos); if (f.lengthSq() > 0.0025) { const up = _g.set(0, 1, 0).applyQuaternion(want), dl = _f.copy(P2).sub(P1).normalize(); lookQ(_q2, dl, _a.set(0, 1, 0)).invert(); lookQ(want, f.normalize(), up).multiply(_q2); } }
    // changing hands never makes it jump: the difference melts away
    const key = H.side + sp.name + (T ? T.side + s2.name : ''); if (G.fresh) { G.q.copy(want); G.oq.identity(); G.fresh = false; h.key = key; G.op.set(0, 0, 0); G.tipL.set(0, 0, 0); } else if (h.key !== key) { h.key = key; G.oq.copy(G.q).multiply(_q3.copy(want).invert()); G.op.copy(G.p).sub(_a.copy(H.pos).sub(_b.copy(P1).applyQuaternion(G.q))); }
    const fade = Math.exp(-13 * rdt); G.oq.slerp(ONE, 1 - fade); G.op.multiplyScalar(fade); want.premultiply(G.oq);
    // heavy guns in one hand follow a little late; aimed with care, the trembling of your hands is smoothed out
    const an = G.q.angleTo(want), care = this.scope.near === G || G.rest > 0.5, rate = both ? (care ? lerp(7, 70, clamp(an / (2.5 * DEG), 0, 1)) : lerp(30, 90, clamp(an / (3 * DEG), 0, 1))) : Math.max(G.heavy, lerp(0, 90, clamp(an / (25 * DEG), 0, 1))); G.q.slerp(want, 1 - Math.exp(-rate * rdt));
    // resting on something solid: ask under the front of it, now and then
    if ((G.restT = (G.restT || 0) - rdt) <= 0) { G.restT = 0.12; const a = o.localToWorld(_a.set(0, G.bore - 0.03, both ? P2.z : (G.tip.z + G.grip.z) / 2)), hit = game.phys.ray(a, _b.set(0, -1, 0), 0.09, GROUP.sight); G.rest = hit && H.now.length() < 0.6 ? 1 : 0; }
    G.kz.update(rdt); G.kx.update(rdt); G.ky.update(rdt); G.kr.update(rdt); o.quaternion.copy(G.q).multiply(_q2.setFromEuler(_eu.set(G.kx.x, G.ky.x, G.kr.x))); o.position.copy(H.pos).add(G.op).sub(_a.copy(P1).applyQuaternion(o.quaternion)); G.p.copy(H.pos).add(G.op).sub(_a.copy(P1).applyQuaternion(G.q));
    // the barrel does not go into walls: it is pushed back towards you
    const nose = -(G.tip.z - G.len) + P1.z, back = _b.set(0, 0, 1).applyQuaternion(o.quaternion), from = _c.copy(P1); from.z = Math.min(P1.z, G.tip.z + 0.4); from.y = G.bore; from.applyQuaternion(o.quaternion).add(o.position); const l = from.distanceTo(_a.set(G.tip.x, G.bore, G.tip.z - G.len).applyQuaternion(o.quaternion).add(o.position)), wall = nose > 0.05 ? game.phys.ray(from, _d.copy(back).negate(), l, GROUP.staticOnly) : null, need = wall ? Math.min(0.32, l - wall.t + 0.004) : 0; G.push = need > G.push ? lerp(G.push, need, 0.7) : damp(G.push, need, 16, rdt); G.wall = !!wall;
    o.position.addScaledVector(back, G.kz.x + G.push); o.updateMatrixWorld(true); this._on(H, G, sp); if (T) this._on(T, G, s2);
    // the trigger: pulled by whichever hand is on the handle
    const S = sp.name === 'grip' ? H : s2?.name === 'grip' ? T : null, tr = S ? S.tr : 0, auto = gun.auto && inv.auto !== false && !gun.pellets, now = game.time, p = game.player;
    if (tr > 0.55 && !p.dead && !V.halt) { if (!h.held || auto) { if (s.ch && now >= h.next) { this._fire(H, h, gun); h.next = Math.max(now, h.next + 60 / gun.rpm < now ? now + 60 / gun.rpm : h.next + 60 / gun.rpm); } else if (!h.held && !s.ch) { game.audio?.gun?.('dry'); V.buzz(S, 0.15, 15); V.signs?.dry?.(H, h, s); } } h.held = true; } else if (tr < 0.3) h.held = false;
    // the slide runs back and home with each shot, and stays back when a pistol is empty, until it is let go with a new magazine in
    G.cyc += rdt; const racked = V.other(H)?.hold?.type === 'rack' && V.other(H).hold.G === G; if (!racked && G.free > 0) { G.freeT += rdt; G.free = Math.max(0, G.free - rdt * (6 + G.freeT * 400)); this._slide(G, G.free); if (!G.free && G.freeB) { const o = G.freeB; G.freeB = null; this.home(o); V.buzz(H, 0.5, 25); } } else if (!racked) { const c = G.cyc, k = s.back ? 1 : G.still || G.bolt ? 0 : c < 0.026 ? c / 0.026 : c < 0.075 ? 1 - (c - 0.026) / 0.049 : 0; this._slide(G, k); }
    this._chamber(G, s); G.flash.update(rdt); this._solo(H, h, rdt); this._swing(H, h, G, rdt); this._sign(G, s, h);
    // the game thinks you look where your gun points
    if (this.held === h) { o.localToWorld(_a.set(G.tip.x, G.bore, G.tip.z - G.len)); const d = _b.set(0, 0, -1).applyQuaternion(o.quaternion); if ((this.aimT = (this.aimT || 0) - rdt) <= 0) { this.aimT = 0.08; const hit = game.phys.ray(_a, d, 60, GROUP.sight); this.far = hit ? hit.t : 60; } _c.copy(_a).addScaledVector(d, Math.max(1.2, this.far || 60)).sub(V.eye); if (_c.lengthSq() > 0.01) lookQ(p.aimQ, _c.normalize(), Y); V.aimed = true; }
  }
  /** Put a hand on one of a gun's holds. */
  _on(H, G, sp) { const L = H.side === 'left', o = G.obj; H.glove.quaternion.copy(o.quaternion).multiply(L ? sp.vl || sp.ql : sp.v || sp.q); o.localToWorld(H.glove.position.copy(L ? sp.pl : sp.p)); if (H.hold) { H.hold.set = true; H.hold.fit = this.fit(G, sp, H.side); } }
  /** The number of rounds, small, by the back of the gun. An exclamation mark: cock it. */
  _sign(G, s, h) {
    const n = this.count(h.slot), low = n <= Math.max(1, modded(G.id).mag * 0.2), txt = G.rocket ? (s.ch ? 'READY' : 'EMPTY') : !s.mag && !s.ch ? 'NO MAG' : s.cock && !s.ch ? (s.mag && s.n ? 'PULL' : '0') : String(n); if (G.shown === txt) return; G.shown = txt; const x = G.hud.x; x.clearRect(0, 0, 128, 64); x.fillStyle = 'rgba(8,10,14,0.6)'; x.beginPath(); x.roundRect(4, 4, 120, 56, 14); x.fill(); x.font = `700 ${txt.length > 4 ? 30 : 46}px "Barlow Condensed", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = !s.ch ? '#ff6a4a' : low ? '#ffc24a' : '#ffffff'; x.fillText(txt, 64, 35); G.hud.t.needsUpdate = true;
  }
  _fire(H, h, gun) {
    const G = h.G, V = this.vr, w = game.weapon, s = this.st(h.slot), T = h.two?.hold?.type === 'fore' ? h.two : null, k = KIND[G.id]; w.gi = h.slot; w.slot = h.slot; w.tool = 0; w.ads = 1; this.count(h.slot);
    // it hits what the sights are on: the bullet leaves the barrel towards the point the sight line meets
    const o = G.obj.localToWorld(v3(G.tip.x, G.tip.y, G.tip.z - G.len)), d = v3(0, 0, -1).applyQuaternion(G.obj.quaternion), so = G.obj.localToWorld(_a.copy(G.sight)), hit = w._trace(so.clone(), d, 300), far = clamp(hit ? hit.t : 80, 6, 300), q = Q(); lookQ(q, _b.copy(so).addScaledVector(d, far).sub(o).normalize(), _c.set(0, 1, 0).applyQuaternion(G.obj.quaternion)); if (G.wall) o.addScaledVector(d, -0.06 - (G.push > 0.31 ? 0.3 : 0));
    V.aim = { o, q }; try { w.shoot(); } finally { V.aim = null; w.bolt = 0; w.ads = 0; }
    const steady = (T ? (T.hold.sp.name === 'cup' ? 0.62 : 0.45) : 1) * (G.rest ? 0.6 : 1) * (T || G.pistol ? 1 : 1.35), kk = gun.kick * steady, r = Math.pow(gun.kick, 0.6) * steady; G.kz.kick(0.9 * kk); G.kx.kick(2.3 * r * rand(0.85, 1.2)); G.ky.kick(rand(-0.7, 0.7) * r); G.kr.kick(rand(-1.4, 1.4) * r); G.cyc = 0; V.buzz(H, clamp(0.5 + gun.kick * 0.25, 0.5, 1), gun.kick > 2 ? 90 : 45); if (T) V.buzz(T, 0.6, 35);
    if (gun.flashK !== 0 && !gun.quiet) G.flash.go(G.id, gun.flashK || 1); const big = k === 'shotgun' ? 1.7 : k === 'sniper' ? 1.9 : k === 'rocket' ? 2.6 : k === 'lmg' ? 1.25 : k === 'pistol' ? 0.75 : k === 'smg' ? 0.8 : 1; game.fx.muzzle?.(o, d, big * (gun.quiet ? 0.7 : 1), k === 'sniper' || gun.kit?.muzzle === 'brake' ? 1 : 0, gun.quiet ? 0.5 : 0.7, gun.quiet ? 0 : 1);
    if (game.opts.bottomless) { this.count(h.slot); if (G.bolt) { s.ch = false; s.cock = s.spent = true; s.n = Math.max(1, s.n); } return; }
    if (G.rocket) { s.ch = false; s.mag = false; s.cock = false; G.mag.visible = false; } else if (G.bolt) { s.ch = false; s.cock = s.spent = true; } else { this._case(G); if (s.mag && s.n > 0) s.n--; else { s.ch = false; s.cock = true; s.back = G.pistol || k === 'shotgun'; } }
    this.count(h.slot);
  }
  /** An empty case (or a live round) out of the side. */
  _case(G) { const q = G.obj.quaternion, p = G.obj.localToWorld(_a.copy(G.port)), v = _b.set(rand(1.9, 2.9), rand(1.1, 2), rand(-0.2, 0.7)).applyQuaternion(q).add(game.player.vel); game.fx.casings?.add(G.id, p, v, _q3.copy(q).multiply(_q2.setFromAxisAngle(X, Math.PI / 2))); }
  /** Swung hard into somebody, a gun is a club; props get knocked about. */
  _swing(H, h, G, dt) {
    const t = G.obj.localToWorld(_a.set(0, G.bore - 0.01, G.tip.z)), was = _b.copy(G.tipL), first = was.lengthSq() === 0; G.tipL.copy(t); if (first || (G.hitT -= dt) > 0 || game.player.dead) return; const d = t.sub(was), l = d.length(), sp = Math.min(_c.copy(d).divideScalar(Math.max(dt, 0.004)).sub(game.player.vel).length(), H.now.length() * 2.2 + 2); if (l < 0.02 || l > 0.8 || sp < 3.4) return;
    const hit = game.weapon._trace(was, d.divideScalar(l).clone(), l + 0.04); if (!hit) return; if (hit.npc) { G.hitT = 0.4; this.vr.strike(H, hit, d, clamp(sp * 6.5, 18, 65) * (G.pistol ? 0.8 : 1.1), 90 + sp * 22); G.kz.kick(0.3); } else if (hit.collider?.parent?.()?.isDynamic?.()) { G.hitT = 0.15; game.weapon._push(hit, d, 3 + sp); this.vr.buzz(H, 0.4, 25); }
  }

  // ---------------------------------------------------------------- lasers and torches, loose things
  update(dt) {
    if (this.raw.length) this._cook(this.vr.halt ? 8 : 2.5); this._loose(dt); let n = 0, torch = null; for (const H of Object.values(this.vr.hands)) { const h = this.of(H); if (!h || !h.G.obj.visible) continue; const g = modded(h.G.id); if (g.torch) torch = h.G; if (g.laser) this._beam(n++, h.G); } for (let i = n; i < this.beams.length; i++) this.beams[i].line.visible = this.beams[i].dot.visible = false;
    if (torch && !this.torch) { const L = this.torch = new THREE.SpotLight('#fff3dc', 0, 48, 0.34, 0.55, 1.4); this.vr.scene.add(L, L.target); } if (this.torch) { const L = this.torch; L.intensity = damp(L.intensity, torch ? 60 : 0, 18, dt); L.visible = L.intensity > 0.05; if (torch) { const o = torch.obj, r = torch.rail || [0, torch.bore - 0.03, torch.tip.z]; o.localToWorld(L.position.set(r[0], r[1], r[2] - 0.05)); L.target.position.set(0, 0, -12).applyQuaternion(o.quaternion).add(L.position); L.target.updateMatrixWorld(); } }
  }
  _beam(i, G) {
    let B = this.beams[i]; if (!B) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ff2414', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); line.frustumCulled = false; const D = label(32, 32), r = D.x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,60,40,1)'); r.addColorStop(1, 'rgba(255,0,0,0)'); D.x.fillStyle = r; D.x.fillRect(0, 0, 32, 32); const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: D.t, color: '#ff3020', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.vr.scene.add(line, dot); B = this.beams[i] = { line, dot }; }
    const r = G.rail || [0, G.bore - 0.03, G.tip.z], a = G.obj.localToWorld(_a.set(r[0], r[1], r[2] - 0.03)), d = _b.set(0, 0, -1).applyQuaternion(G.obj.quaternion), h = game.weapon._trace(a.clone(), d, 200), t = h ? h.t : 200, P = B.line.geometry.attributes.position; P.setXYZ(0, a.x, a.y, a.z); P.setXYZ(1, a.x + d.x * t, a.y + d.y * t, a.z + d.z * t); P.needsUpdate = true; B.line.visible = true; B.dot.visible = !!h; if (h) { B.dot.position.copy(h.point).addScaledVector(d, -0.02); B.dot.scale.setScalar(clamp(t * 0.012, 0.012, 0.3)); }
  }
  /** Leaving VR, or another map: everything loose goes. */
  clear() { while (this.loose.length) this._gone(0); this.thrown.length = 0; for (const B of this.beams) B.line.visible = B.dot.visible = false; if (this.torch) { this.torch.intensity = 0; this.torch.visible = false; } for (const id in this.guns) { this.guns[id].obj.visible = false; this.guns[id].fresh = true; } this.scope.k = 0; }
}
const _eu = new THREE.Euler(0, 0, 0, 'XYZ');
