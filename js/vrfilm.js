// The story's scenes in VR. They play on a big curved screen in a dark room, because nobody but you may move your own view.
// The game draws the scene through its camera onto the screen; the headset only sees the screen, the words and a little glow around it.
import { THREE, game, clamp, wrapAngle } from './core.js';
import { Panel, words } from './vrui.js';

const W = 1280, H = 590, CUT = 65, FAR = 3.2, WIDE = 3.55, TALL = WIDE * H / W, _e = new THREE.Euler();
const LIGHT = 'uniform sampler2D t; varying vec3 vL; vec3 mean(){ vec3 s = vec3(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) s += min(texture2D(t, (vec2(float(i), float(j)) + 0.5) / vec2(4.0, 3.0)).rgb, vec3(2.0)); return s / 12.0; }';

export class Cinema {
  constructor(vr) { this.vr = vr; this.on = false; this.n = 0; this.hold = 0; this.away = 0; }
  /** Made the first time a scene plays. */
  _make() {
    if (this.scene) return; const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#020304'); const d = new THREE.Group(); this.cam = new THREE.PerspectiveCamera(70, 1, 0.05, 60); d.add(this.cam); s.add(d); const g = this.g = new THREE.Group(); s.add(g);
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); this.u = { t: { value: this.rt.texture }, c: { value: new THREE.Color(0, 0, 0) }, k: { value: 1 } };
    const a = WIDE / FAR / 2, N = 36, P = [], U = [], I = []; for (let i = 0; i <= N; i++) { const q = (i / N * 2 - 1) * a; for (const y of [-1, 1]) { P.push(Math.sin(q) * FAR, y * TALL / 2, FAR * (1 - Math.cos(q))); U.push(i / N, (y + 1) / 2); } if (i < N) { const k = i * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const screen = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D t; uniform vec3 c; uniform float k; varying vec2 vU; void main(){ gl_FragColor = vec4(texture2D(t, vU).rgb, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, c, k); vec2 e = min(vU, 1.0 - vU) * vec2(${(W / H).toFixed(3)}, 1.0); gl_FragColor.rgb *= smoothstep(0.0, 0.012, min(e.x, e.y)); }` })); screen.renderOrder = 2;
    // the light of the picture on the wall behind it and on the floor
    const shine = () => new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: LIGHT + 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; vL = mean(); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vL; varying vec2 vU; uniform float k; void main(){ float d = length(vU * vec2(1.0, 1.1)); gl_FragColor = vec4(vL * (1.0 - k) * 0.16 * pow(max(0.0, 1.0 - d), 2.0), 1.0);\n#include <colorspace_fragment>\n}' }), glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 5.6), shine()); glow.position.z = -0.35; glow.renderOrder = 1;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 5).rotateX(-Math.PI / 2), shine()); floor.position.set(0, -1.75, 1.2); floor.renderOrder = 1; g.add(glow, floor, screen);
    this.subs = new Panel(1024, 230, 1.95, g, 5); this.subs.mesh.position.set(0, -TALL / 2 - 0.24, 0.16); this.card = new Panel(1024, 300, 1.5, g, 4); this.card.mesh.position.set(-0.86, -0.36, 0.3); this.card.mesh.rotation.y = 0.12; this.note = new Panel(640, 110, 0.98, g, 5); this.note.mesh.position.set(0, -TALL / 2 - 0.62, 0.24); s.traverse(o => o.layers.set(0));
  }
  /** Straight in front of where you look now. */
  _place() { const r = this.vr.r; r.xr.updateCamera(this.cam); _e.setFromQuaternion(this.cam.quaternion, 'YXZ'); const y = _e.y, p = this.cam.position; this.g.position.set(p.x - Math.sin(y) * FAR, p.y + 0.1, p.z - Math.cos(y) * FAR); this.g.rotation.set(0, y, 0); this.yaw = y; this.away = 0; }
  _open() {
    this._make(); this.on = true; const c = game.camera; this.was = { fov: c.fov, aspect: c.aspect }; c.aspect = 16 / 9; c.setViewOffset(W, 720, 0, CUT, W, H); this._place(); this.u.k.value = 1; this.n = 0; this.hold = 0; this.noteT = 5; this.told = -1; for (const p of [this.subs, this.card, this.note]) { p.k = p.to = 0; p.fade(0); } for (const q of Object.values(this.vr.hands)) this.vr.buzz(q, 0.2, 20); this.vr.signs.shut(true);
  }
  _shut() { this.on = false; const c = game.camera; c.clearViewOffset(); Object.assign(c, this.was); c.updateProjectionMatrix(); this.vr.hlWas = null; for (const H of Object.values(this.vr.hands)) { H.lo = H.loWas = true; H.hi = H.hiWas = true; H.used = true; } this.vr.fresh(); this.vr.signs.blink = 1.4; }
  /** Instead of your body's own controls: is there a scene, and do you hold the button that skips it? Returns true while there is one. */
  pre(dt) {
    const want = !!game.cine?.on; if (want !== this.on) want ? this._open() : this._shut(); if (!want) return false; this.vr.clock += dt; const C = game.cine, held = Object.values(this.vr.hands).some(q => q.src?.gamepad?.buttons?.[4]?.pressed || q.src?.gamepad?.buttons?.[0]?.pressed); C.press = held; if (held) this.noteT = 1.4; return true;
  }
  /** After the scene has moved on. */
  frame(dt) {
    const C = game.cine; if (!C.on) return; const S = C.shot; this.u.c.value.set(S?.white ? '#ffffff' : '#000000'); this.u.k.value = clamp(C.dark || 0, 0, 1);
    // turned away for a while: the screen comes along
    this.vr.r.xr.updateCamera(this.cam); _e.setFromQuaternion(this.cam.quaternion, 'YXZ'); this.away = Math.abs(wrapAngle(_e.y - this.yaw)) > 1.15 ? this.away + dt : 0; if (this.away > 1.1) this._place();
    this.noteT = Math.max(0, this.noteT - dt); this.note.to = this.noteT > 0 ? 1 : 0; const q = Math.round((C.skipK || 0) * 24); if (this.note.to && q !== this.told) { this.told = q; this.note.draw((x, w, h) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 52px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillStyle = 'rgba(255,255,255,.82)'; x.fillText('Hold A, X or the trigger to skip', w / 2, h / 2 - 10); if (q) { x.fillStyle = '#efb43a'; x.fillRect(60, h - 22, (w - 120) * q / 24, 8); } }); }
    for (const p of [this.subs, this.card, this.note]) p.fade(dt, 9);
  }
  say(who, text) { if (!text) { this.subs.to = 0; return; } words(this.subs, who, text); this.subs.to = 1; }
  title(big, small) { if (!big) { this.card.to = 0; return; } this.card.draw((x, w, h) => { x.textAlign = 'left'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 18; x.fillStyle = '#fff'; x.font = '700 132px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText(big, 16, h * 0.4, w - 30); if (small) { x.fillStyle = '#e8ddca'; x.font = '600 58px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillText(small, 18, h * 0.78, w - 30); } x.shadowBlur = 0; }); this.card.to = 1; }
  /** The scene onto the screen, and the screen into your eyes. Every second picture is enough for a film. */
  paint(r) {
    if (this.n++ % 2 === 0 || game.cine.fresh) {
      const V = this.vr, was = r.getRenderTarget(), xr = r.xr.enabled, hid = [V.dolly, V.signs.root, V.grab.B?.g, ...Object.values(V.arms.guns).map(G => G.obj), ...Object.values(V.hands).map(q => q.glove)].filter(Boolean), vis = hid.map(o => o.visible); for (const o of hid) o.visible = false;
      r.xr.enabled = false; if (game.cine.room?.on) game.cine.room.draw(r); r.shadowMap.needsUpdate = true; r.setRenderTarget(this.rt); r.clear(); r.render(game.scene, game.camera); r.setRenderTarget(was); r.xr.enabled = xr; hid.forEach((o, i) => { o.visible = vis[i]; });
    }
    this.scene.updateMatrixWorld(); r.render(this.scene, this.cam);
  }
}
