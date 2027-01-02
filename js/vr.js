// VR: the headset is your head and the controllers are your hands. This file runs the session, moves you about (your own steps in the
// room, the sticks, turning, crouching, jumping, or pointing where you want to be) and keeps your body under your head. The rest is in
// vrhands.js (the hands), vrguns.js (guns), vrgrab.js (everything else you can hold) and vrui.js (what you read and press).
import { THREE, game, settings, clamp, damp, rand, v3, DEG, wrapAngle, smoothstep } from './core.js';
import { input } from './input.js';
import { GROUP } from './physics.js';
import { Hands, HAND_ON_GRIP } from './vrhands.js';
import { Arms } from './vrguns.js';
import { Grab, TAKE } from './vrgrab.js';
import { Signs } from './vrui.js';
import { Cinema } from './vrfilm.js';

const Q = () => new THREE.Quaternion(), _a = v3(), _b = v3(), _c = v3(), _d = v3(), _q = Q(), UP = v3(0, 1, 0), EYE = 1.62, LOW = 1.02;
/** What you can choose, and what it is until you do. */
export const START = { turn: 30, move: 'stick', way: 'head', tunnel: 'some', hand: 'right', stick: 'left', seat: 'auto', rumble: 1, sticky: false, auto: false, easy: false, lamp: true };
const SMOOTH = 115 * DEG, LEAP = 28;

export class VR {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.on = false; this.halt = false; this.yaw = this.roomYaw = this.headYaw = this.bodyYaw = 0; this.eye = v3(); this.headQ = Q(); this.hl = v3(); this.hlWas = null; this.lean = v3(); this.rush = 0; this.clock = 0; this.alpha = 1; this.age = 0; this.lift = 0; this.sink = 0; this.standH = null; this.tall = 1; this.seated = false; this.crouch = false; this.run = false; this.aim = null; this.aimed = false; this.hands = {};
    this.dolly = new THREE.Group(); this.dolly.name = 'vr'; this.head = new THREE.PerspectiveCamera(70, 1, 0.05, 700); this.dolly.add(this.head); scene.add(this.dolly); this.dolly.visible = false;
    this.set = settings.vr = Object.assign({}, START, settings.vr); this.rig = new Hands(this); this.arms = new Arms(this); this.grab = new Grab(this); this.signs = new Signs(this); this.film = new Cinema(this);
  }
  async supported() { try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { return false; } }

  // ---------------------------------------------------------------- in and out
  async start() {
    if (this.on) return true; if (this.busy) return false; this.busy = true; const kit = this.rig.load().then(() => null, e => e), r = this.r, sorry = e => { console.error(e); this.busy = false; r.xr.enabled = false; game.ui?.toast('VR could not start'); return false; }; let s;
    // the headset has to be asked for at once, while your click still counts
    try { s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); } catch (e) { return sorry(e); }
    const bad = await kit; if (bad) { s.end().catch(() => {}); return sorry(bad); } r.xr.enabled = true; this.floor = true; try { r.xr.setFoveation(1); } catch { /* not offered */ }
    try { r.xr.setReferenceSpaceType('local-floor'); await r.xr.setSession(s); } catch { try { this.floor = false; r.xr.setReferenceSpaceType('local'); await r.xr.setSession(s); } catch (e) { s.end().catch(() => {}); return sorry(e); } }
    try { if ([...(s.supportedFrameRates || [])].includes(72)) s.updateTargetFrameRate(72).catch(() => {}); } catch { /* the headset decides */ }
    this.session = s; s.addEventListener('end', () => this._ended()); s.addEventListener('visibilitychange', () => { this.away = s.visibilityState !== 'visible'; game.audio?.suspend(this.away); });
    this.on = true; this.busy = this.away = false; this.halt = false; this.dolly.visible = true; this.yaw = this.headYaw = this.bodyYaw = game.player.yaw; this.first = game.player.yaw; this.hlWas = null; this.lean.set(0, 0, 0); this.run = this.crouch = false; this.sink = 0; this.measure(); this._wire(); for (const g of game.weapon.inv) g.vr = null; for (const i of [0, 1]) this.arms.gun(game.weapon.inv[i].id); this.signs.start(); game.weapon.root.visible = false; game.weapon.fill.intensity = 0; return true;
  }
  stop() { this.session?.end().catch(() => {}); }
  _ended() {
    if (this.film.on) this.film._shut(); this.grab.clear(); this.arms.clear(); this.signs.stop(); for (const s of Object.keys(this.hands)) this.rig.remove(s); this.on = false; this.halt = false; this.session = null; this.dolly.visible = false; this.r.xr.enabled = false; if (this.tpg) this.tpg.visible = false; const p = game.player, w = game.weapon;
    // every shot in there kicked a camera that was not in use: it has to be still when you come back to the screen
    for (const o of [p, p.punch, w.k]) for (const q of Object.values(o || {})) if (typeof q?.kick === 'function') q.x = q.v = 0; for (const k in w.rec) if (typeof w.rec[k] === 'number') w.rec[k] = 0; w.heat = 0; p.shakeAmt = 0; p.rig.reset();
    if (p.height < 1.6 && !p._fits(p.pos, 1.8)) p.crouching = true; else p.crouching = false; input.clear(); input.sprint = false; this.lean.set(0, 0, 0); this.sink = 0; this.onEnd?.();
  }
  /** The two controllers, whenever they come on or go to sleep. */
  _wire() {
    if (this.wired) return; this.wired = true; for (let i = 0; i < 2; i++) { const grip = this.r.xr.getControllerGrip(i), ray = this.r.xr.getController(i); this.dolly.add(grip, ray); grip.addEventListener('connected', e => { const s = e.data?.handedness; if (s === 'left' || s === 'right') this.rig.add(s, grip, ray, e.data); }); grip.addEventListener('disconnected', e => { const s = e.data?.handedness, H = this.hands[s]; if (!H || H.src !== e.data) return; if (H.hold) this.grab.release(H, true); this.rig.remove(s); }); }
  }
  /** Before another map is built, and once it stands. */
  leave() { this.grab.clear(); this.arms.clear(); this.signs.shut(true); this.signs.hallOn = false; this.rig.show(false); }
  arrive() { this.signs.hallOn = false; this.signs.blink = 1.4; this.rig.show(true); this.fresh(); this.hlWas = null; for (const g of game.weapon.inv) g.vr = null; }
  wait(rdt) { this.clock += rdt; this.signs.room(rdt, this.r); }

  // ---------------------------------------------------------------- small helpers the other parts use
  other(H) { return H ? this.hands[H.side === 'right' ? 'left' : 'right'] : null; }
  buzz(H, k, ms) { this.rig.buzz(H, k, ms); }
  get hog() { return HAND_ON_GRIP; }
  /** A direction in the room, in the world. */
  turned(v) { return v.applyAxisAngle(UP, this.yaw); }
  /** A place on you: right, up and back, turned with your body. */
  body(out, x, y, z) { return out.set(x, y, z).applyAxisAngle(UP, this.bodyYaw); }
  stick(H, i) { const a = H?.src?.gamepad?.axes, v = a?.length > 3 ? a[2 + i] : a?.[i] ?? 0, d = 0.14; return Math.abs(v) < d ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - d) / (0.96 - d)); }
  pointing(H) { return this.signs.points(H); }
  /** On a timed run, or if you chose it, ladders, bars and edges are taken for you, as on a screen. */
  get assist() { return this.set.auto || !!(game.trial?.on && game.trial.on.state !== 'done'); }
  /** Find out again how tall you stand, or that you are sitting. */
  measure() { this.age = 0; this.standH = null; }
  /** The world has jumped: hands go straight to where they are now. */
  fresh() { for (const H of Object.values(this.hands)) { H.fresh = true; if (H.hold?.type === 'knife') H.hold.fresh = true; } for (const id in this.arms.guns) this.arms.guns[id].tipL.set(0, 0, 0); }
  /** The game put you somewhere: the room turns so that you look the right way. */
  placed(yaw) { if (!this.on) return; if (yaw !== undefined) { this.yaw = wrapAngle(yaw - this.roomYaw); this.headYaw = this.bodyYaw = this.signs.yaw = yaw; } this.lean.set(0, 0, 0); this.fresh(); this.signs.blink = Math.max(this.signs.blink, 1); }
  /** A hit with a fist, a gun, a thing or a blade. */
  strike(H, hit, d, n, force, kind = 'melee') {
    const q = hit.npc, was = q.dead; q.hurt(n, { dir: d.clone(), point: hit.point.clone(), part: hit.part, bone: hit.bone, force, kind, by: game.player }); game.audio?.play('smack', { gain: 0.35 + 0.5 * Math.min(1, n / 60), rate: rand(0.9, 1.1), pos: hit.point, ref: 5 }); if (!was) { this.signs.at = hit.point.clone(); game.ui?.hitmark(q.dead, hit.part === 'head'); } if (H) this.rig.buzz(H, 1, 60);
  }

  // ---------------------------------------------------------------- before the game moves
  pre(rdt) {
    const p = game.player, S = this.set, C = game.moves?.climb, busy = !!(C?.on || game.moves?.swing), hung = this.grab.hung, halt = this.halt || p.dead; this.clock += rdt; this.dt = Math.max(rdt, 1 / 120);
    this.r.xr.updateCamera(this.head); this.hl.copy(this.head.position);
    // which way you look, also when you look straight down at your belt
    const f = _a.set(0, 0, -1).applyQuaternion(this.head.quaternion), u = _b.set(0, 1, 0).applyQuaternion(this.head.quaternion), k = -f.y; this.roomYaw = Math.atan2(-(f.x + u.x * k), -(f.z + u.z * k)); this.pitch = Math.asin(clamp(f.y, -1, 1));
    // how tall you stand; sitting down lifts the world's view of you to a standing height
    if (this.age < 0.35) { if (Math.abs(this.hl.y) > 1e-4 || !this.floor) { this.age += rdt; if (this.first !== undefined) { this.yaw = wrapAngle(this.first - this.roomYaw); this.bodyYaw = this.signs.yaw = this.first; if (this.age >= 0.35) { this.first = undefined; this.signs._card(); } } } const y = this.hl.y; this.seated = S.seat === 'on' || (S.seat === 'auto' && this.floor && y < 1.3); this.lift = this.seated || !this.floor ? EYE - y : 0; this.standH = null; }
    const y = this.hl.y + this.lift; if (this.standH == null) this.standH = clamp(y, 1.15, 2.2); this.standH = damp(this.standH, y, y > this.standH ? 3 : y > this.standH - 0.3 ? 0.4 : 0.05, rdt); this.tall = clamp(this.standH / 1.66, 0.7, 1.25);

    // the sticks. With one controller, its stick does both: forward and back walk, left and right turn
    const L = this.hands[S.stick], R = this.hands[S.stick === 'left' ? 'right' : 'left'], one = !L !== !R ? L || R : null, wx = one ? 0 : this.stick(L, 0), wz = -this.stick(one || L, 1), tx = this.stick(one || R, 0), ty = one ? 0 : this.stick(R, 1), W = one || L;
    let x = 0, z = 0; if (!halt) { if (S.move === 'jump') this._ask(W, wz); else { x = wx; z = wz; if (S.way === 'hand' && W && (x || z)) { const d = _c.set(0, 0, -1).applyQuaternion(W.aimQ); if (d.x * d.x + d.z * d.z > 0.06) { const a = Math.atan2(-d.x, -d.z) - this.headYaw, c = Math.cos(a), s = Math.sin(a); [x, z] = [x * c - z * s, x * s + z * c]; } } } } else this.tp = null;
    input.stick.x = x; input.stick.z = z; const click = !!W?.src?.gamepad?.buttons?.[3]?.pressed; if (click && !this.clicked && !halt) this.run = !this.run; this.clicked = click; if (Math.hypot(x, z) < 0.25) this.run = false; input.sprint = this.run;
    if (!halt) {
      if (S.turn === 'smooth') { if (tx) this._turn(-tx * SMOOTH * rdt, true); } else if (Math.abs(tx) > 0.7 && !this.stepped && Math.abs(tx) > Math.abs(ty)) { this.stepped = true; this._turn(-Math.sign(tx) * S.turn * DEG); } if (Math.abs(tx) < 0.35) this.stepped = false;
      const up = ty < -0.72 && Math.abs(ty) > Math.abs(tx), dn = ty > 0.72 && Math.abs(ty) > Math.abs(tx); if (up && !this.upWas) this.jump(); if (ty < -0.45) input.down.add('Space'); else if (!Object.values(this.hands).some(H => H.jumping)) input.down.delete('Space');
      if (dn && !this.dnWas) { if (busy) p.crouching = true; else if (p.sprinting && p.grounded) { p._slide(); this.crouch = true; } else this.crouch = !this.crouch; } this.upWas = ty < -0.4 && (up || this.upWas); this.dnWas = ty > 0.4 && (dn || this.dnWas);
    }
    // crouching: with the stick, or really, more than 42 cm below how you stand
    const low = y < this.standH - 0.42; if (!busy && !hung) p.crouching = this.crouch || low; if (!hung) { const want = p.height < 1.6 || p.crouching ? clamp(y - LOW, 0, 0.9) : 0; this.sink = damp(this.sink, want, 11, rdt); if (this.sink < 0.002 && !want) this.sink = 0; }
    this.headYaw = wrapAngle(this.yaw + this.roomYaw); p.yaw = this.headYaw; p.pitch = clamp(this.pitch, -89 * DEG, 89 * DEG); if (!this.aimed) p.aimQ.copy(this.headQ);

    // your own steps about the room: your body follows in the game's next steps as far as walls let it (player.js); what is left is a lean
    if (this.hlWas && !this.halt) { const d = this.turned(_a.set(this.hl.x - this.hlWas.x, 0, this.hl.z - this.hlWas.z)); if (d.lengthSq() > 0.25) this.lean.set(0, 0, 0); else if (!hung) this.lean.add(d); }      /* half a metre in one picture: the headset was set straight, not you */ (this.hlWas ||= v3()).copy(this.hl); if (hung) this.lean.multiplyScalar(Math.exp(-5 * rdt)); else if (this.lean.length() > 0.55) this.lean.setLength(0.55);
    for (const H of Object.values(this.hands)) this.turned(H.rel.copy(H.grip.position).sub(_a.set(this.hl.x, 0, this.hl.z))).add(this.lean).setY(H.grip.position.y + this.lift - this.sink);
    // how much of what you see moves without you moving: the dark edge closes in with it
    const v = p.vel, sp = Math.hypot(v.x, v.z), wire = hung && Object.values(this.hands).some(H => H.hold?.w); this.rush = halt || (hung && !wire) ? 0 : clamp(Math.max(smoothstep(sp, 1, 7.5), 0.8 * smoothstep(Math.abs(v.y), 4.5, 13)) + (S.turn === 'smooth' ? 0.45 * Math.abs(tx) : 0), 0, 1);
  }
  jump() { const p = game.player; if (p.dead || this.halt) return; if (!this.grab.hung) { this.crouch = false; } p.onKey('Space'); }
  _turn(a, quiet) { this.yaw = wrapAngle(this.yaw + a); this.bodyYaw = wrapAngle(this.bodyYaw + a); this.signs.yaw = wrapAngle(this.signs.yaw + a); this.fresh(); if (!quiet) { game.audio?.ui?.('click'); for (const H of Object.values(this.hands)) if (H.side !== this.set.stick) this.rig.buzz(H, 0.15, 10); } }
  /** player.js moved your body by this much more than your walking: that part of the lean is used up. The view does not move with it. */
  walked(x, z) { const L = this.lean, l = L.length(); if (l < 1e-6) return; const k = clamp((x * L.x + z * L.z) / l, 0, l) / l, p = game.player; p.prev.x += L.x * k; p.prev.z += L.z * k; L.multiplyScalar(1 - k); }
  hang(dt) { return this.grab.hang(dt); }
  /** Before each step of the physics. */
  step(dt) { this.grab.step(dt); }

  /** The room goes where your body is, and the game's camera is your head. */
  camera(cam, alpha = 1) {
    const p = game.player, D = this.dolly; this.alpha = alpha; p.stepOff = damp(p.stepOff, 0, 13, this.dt); this.turned(_b.set(this.hl.x, 0, this.hl.z)); D.position.lerpVectors(p.prev, p.pos, alpha).sub(_b).add(this.lean); D.position.y += this.lift - this.sink + (this.grab.hung ? 0 : p.stepOff); D.rotation.set(0, this.yaw, 0); D.updateMatrixWorld(true);
    this.r.xr.updateCamera(this.head); this.head.matrixWorld.decompose(this.eye, this.headQ, _a); cam.position.copy(this.eye); cam.quaternion.copy(this.headQ); cam.updateMatrixWorld(); p.view?.copy(this.eye);
  }

  // ---------------------------------------------------------------- after the game has moved
  update(rdt) {
    const p = game.player, G = this.grab, A = this.arms, hs = Object.values(this.hands);
    // your hips turn after your head, but stay where they are while you look down at them
    const calm = smoothstep(this.pitch, -0.95, -0.5), lim = 0.62 + (1 - calm) * 0.6, dy = wrapAngle(this.headYaw - this.bodyYaw); if (Math.abs(dy) > lim) this.bodyYaw = wrapAngle(this.bodyYaw + dy - Math.sign(dy) * lim); this.bodyYaw = wrapAngle(this.bodyYaw + wrapAngle(this.headYaw - this.bodyYaw) * (1 - Math.exp(-1.8 * calm * rdt)));
    if (p.dead && !this.wasDead) for (const H of hs) if (H.hold) G.release(H, true); if (!p.dead && this.wasDead) { for (const g of game.weapon.inv) g.vr = null; this.crouch = false; } this.wasDead = p.dead; this.aimed = false;
    for (const H of hs) { this.rig.read(H, rdt); if (H.hold) H.hold.set = false; H.glove.position.copy(H.pos); H.glove.quaternion.copy(H.q); } for (const H of hs) this._buttons(H, rdt);
    for (const H of hs) if (H.hold?.type === 'gun') A.frame(H, H.hold, rdt); for (const H of hs) if (H.hold?.type !== 'gun' && H.hold?.type !== 'fore') G.update(H, rdt); for (const H of hs) { this.rig.fingers(H, rdt); this.rig.place(H); }
    if (!this.aimed) p.aimQ.copy(this.headQ); A.update(rdt); G.after(rdt); this._arc();
    // your head in a wall: it goes dark there
    const l = this.lean.length(); let w = 0; if (l > 0.03) { const h = game.phys.ray(_a.copy(this.eye).sub(this.lean), _b.copy(this.lean).divideScalar(l), l + 0.11, GROUP.staticOnly); if (h) w = clamp((l + 0.11 - h.t) / 0.09, 0, 1); } this.signs.wall = damp(this.signs.wall, w, 18, rdt); this.signs.update(rdt);
  }
  /** Squeeze to take, open to let go. A or X, and B or Y, do what fits what you hold. */
  _buttons(H, rdt) {
    const G = this.grab, A = this.arms, p = game.player, tight = H.sq > (H.tight ? 0.3 : 0.6);
    if (tight !== H.tight) { H.tight = tight; if (tight) { if (H.hold?.stay) G.release(H); else if (!H.hold && !p.dead) { G.press(H); if (this.set.sticky && H.hold && TAKE[H.hold.type]) H.hold.stay = true; } } else if (H.hold && !H.hold.stay) G.release(H); }
    if (H.lo && !H.loWas && !this.signs.open) { if (H.hold) G.lower(H); else { H.jumping = true; input.down.add('Space'); this.jump(); } } if (!H.lo && H.jumping) { H.jumping = false; input.down.delete('Space'); }
    if (H.hi && !H.hiWas) { H.hiT = 0; H.used = false; if (this.signs.open) { this.signs.shut(); H.used = true; } else if (!H.hold && !p.dead) { this.signs.show(); H.used = true; } else if (A.letGo(H)) H.used = true; } if (H.hi && !H.used && (H.hiT += rdt) > 0.6) { H.used = true; this.signs.show(); } if (!H.hi && H.hiWas && !H.used) A.mode(H);
  }

  // ---------------------------------------------------------------- pointing at a place and being there
  _ask(H, y) { if (!H) { this.tp = null; return; } if (y > 0.6 && !this.tp) this.tp = { H, ok: false, at: v3() }; else if (y < 0.3 && this.tp) { const T = this.tp, p = game.player; this.tp = null; if (T.ok && !p.dead) { p.teleport(T.at.clone()); p.grounded = true; this.crouch = p.height < 1.6 && !p._fits(p.pos, 1.8); this.signs.blink = 1.25; game.audio?.step(0.6, 'step'); this.rig.buzz(H, 0.4, 30); } } }
  _arc() {
    const T = this.tp; let g = this.tpg; if (!T || this.halt) { if (g) g.visible = false; return; }
    if (!g) { g = this.tpg = new THREE.Group(); const m = this.tpm = new THREE.MeshBasicMaterial({ color: '#efb43a', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, fog: false }), dots = this.tpd = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.014, 1), m, LEAP); dots.frustumCulled = false; const ring = this.tpr = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.35, 40), m); ring.geometry.rotateX(-Math.PI / 2); const spot = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), m); spot.geometry.rotateX(-Math.PI / 2); ring.add(spot); g.add(dots, ring); this.scene.add(g); g.traverse(o => { o.layers.set(0); o.renderOrder = 8; }); }
    // a thrown arc from the hand to the ground
    const p = game.player, o = _a.copy(T.H.pos), v = _b.set(0, 0, -1).applyQuaternion(T.H.aimQ).multiplyScalar(8.6), P = []; T.ok = false; let end = null; for (let i = 0; i < 60; i++) { P.push(o.clone()); const st = _c.copy(v).multiplyScalar(0.035), l = st.length(); v.y -= 12.5 * 0.035; const h = game.phys.ray(o, _d.copy(st).divideScalar(l), l, (GROUP.walk | GROUP.sight) >>> 0); if (h) { end = h.point.clone(); if (h.normal.y > 0.7 && end.distanceTo(p.pos) < 12) { T.at.copy(end); T.at.y += 0.03; T.ok = p._fits(T.at, 1.8) || p._fits(T.at, 1.15); } break; } o.add(st); }
    if (end) P.push(end); g.visible = true; this.tpm.color.set(T.ok ? '#efb43a' : '#c9452f'); const n = P.length; _q.identity(); for (let i = 0; i < LEAP; i++) { const t = (i + (this.clock * 3) % 1) / LEAP * (n - 1), a = Math.min(n - 2, Math.floor(t)); _c.lerpVectors(P[Math.max(0, a)], P[Math.min(n - 1, a + 1)], t - a); this.tpd.setMatrixAt(i, _m.compose(_c, _q, _d.setScalar(1))); } this.tpd.instanceMatrix.needsUpdate = true; this.tpr.visible = T.ok; if (T.ok) { this.tpr.position.copy(T.at); this.tpr.position.y += 0.012; }
  }

  // ---------------------------------------------------------------- just before the picture
  paint(dt) { this.arms.scope.draw(this, this.r, dt); }
}
const _m = new THREE.Matrix4();
