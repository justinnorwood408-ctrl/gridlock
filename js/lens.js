// The camera's glass and chip: a wide lens that bends straight lines, automatic exposure, motion blur, glare, grain and the flat colours of a cheap sensor.
import { THREE, game, rawLight, settings, clamp, damp, smoothstep, DEG } from './core.js';
import { air, openAt } from './light.js';
import { map } from './world.js';
import { raw } from './raw.js';

export let BEND = 0.4; let full = 0.4, flat = 0, more = 0;                                   // how strongly the lens bends the picture
/** 0 clean picture, 1 body camera, 2 a really bad one. */
export function camAmount(k) { full = 0.4 * (k < 1 ? k : 1 + (k - 1) * 0.4); BEND = (full + more) * (1 - flat); }
/** 0 to 1: take the bend out of the picture, while there is a phone to read. */
export function straighten(k) { flat = k; BEND = (full + more) * (1 - k); }
/** The wider glass of raw mode. */
export function widen(k) { if (Math.abs(k - more) < 1e-4) return; more = k; BEND = (full + more) * (1 - flat); }
const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LUMA = 'const vec3 L = vec3(0.2126, 0.7152, 0.0722);';

export class Lens {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri);
    this.size = new THREE.Vector2(); this.w = this.h = 0; this.prev = new THREE.Quaternion(); this.fresh = true; this.spin = 0; this.i = 0; const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.meter = [rt(1, 1), rt(1, 1)]; this.a = rt(1, 1); this.b = rt(1, 1); const M = (u, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    // light meter: looks at a grid of points, mostly in the middle, and follows slowly like the real thing
    this.mMeter = M({ src: { value: null }, old: { value: null }, k: { value: 1 } }, `varying vec2 vUv; uniform sampler2D src, old; uniform float k; ${LUMA}
      void main(){ float s = 0.0, n = 0.0; for (int i = 0; i < 9; i++) for (int j = 0; j < 7; j++) { vec2 p = (vec2(float(i), float(j)) + 0.5) / vec2(9.0, 7.0); float w = (1.25 - length((p - vec2(0.5, 0.42)) * vec2(1.0, 1.2))) * (p.y > 0.6 ? 0.4 : 1.0); s += log(0.02 + min(dot(texture2D(src, p).rgb, L), p.y > 0.6 ? 1.1 : 3.0)) * w; n += w; } gl_FragColor = vec4(mix(texture2D(old, vec2(0.5)).r, exp(s / n), k), 0.0, 0.0, 1.0); }`);
    this.mBright = M({ src: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D src; uniform vec2 px; ${LUMA}
      void main(){ vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0); c += min(texture2D(src, vUv + o * px).rgb, vec3(12.0)); } c *= 0.25; float l = dot(c, L); gl_FragColor = vec4(c * smoothstep(0.55, 1.6, l), 1.0); }`);
    this.mBlur = M({ src: { value: null }, d: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D src; uniform vec2 d;
      void main(){ vec3 c = texture2D(src, vUv).rgb * 0.2; c += (texture2D(src, vUv + d * 1.4).rgb + texture2D(src, vUv - d * 1.4).rgb) * 0.2; c += (texture2D(src, vUv + d * 3.4).rgb + texture2D(src, vUv - d * 3.4).rgb) * 0.12; c += (texture2D(src, vUv + d * 5.6).rgb + texture2D(src, vUv - d * 5.6).rgb) * 0.08; gl_FragColor = vec4(c, 1.0); }`);
    // shadows in corners and where things touch, worked out from the depth of the world before the gun is drawn over it
    this.ao = rt(1, 1); this.mAO = M({ deep: { value: null }, near: { value: 0.05 }, far: { value: 500 }, tanv: { value: new THREE.Vector2(1, 1) }, seed: { value: 0 }, hard: { value: 1.8 }, reach: { value: new THREE.Vector2(18, 60) } }, `varying vec2 vUv; uniform sampler2D deep; uniform float near, far, seed, hard; uniform vec2 tanv, reach;
      float vz(vec2 p){ float d = texture2D(deep, p).r; return near * far / (far - d * (far - near)); }
      vec3 vp(vec2 p){ float z = vz(p); return vec3((p * 2.0 - 1.0) * tanv * z, -z); }
      float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){
        if (texture2D(deep, vUv).r > 0.99999) { gl_FragColor = vec4(1.0, 500.0, 0.0, 1.0); return; }
        vec2 e = 1.0 / vec2(textureSize(deep, 0)), at = (floor(vUv / e + 0.01) + 0.5) * e; vec3 P = vp(at); if (-P.z > reach.y) { gl_FragColor = vec4(1.0, -P.z, 0.0, 1.0); return; } vec3 xa = vp(at + vec2(e.x, 0.0)) - P, xb = P - vp(at - vec2(e.x, 0.0)), ya = vp(at + vec2(0.0, e.y)) - P, yb = P - vp(at - vec2(0.0, e.y)); vec3 N = normalize(cross(abs(xa.z) < abs(xb.z) ? xa : xb, abs(ya.z) < abs(yb.z) ? ya : yb)); if (dot(N, P) > 0.0) N = -N; float near1 = 1.0 - smoothstep(reach.x, reach.y, -P.z), bias = 0.03 + 0.0035 * -P.z;
        vec3 T = normalize(abs(N.y) < 0.9 ? cross(N, vec3(0.0, 1.0, 0.0)) : cross(N, vec3(1.0, 0.0, 0.0))), B = cross(N, T);
        vec2 c4 = mod(floor(gl_FragCoord.xy), 4.0); float a0 = fract((c4.x * 4.0 + c4.y) * 0.4375) * 6.2832, R = clamp(0.16 * -P.z, 0.45, 1.4), occ = 0.0;
        for (int i = 0; i < AON; i++) { float f = (float(i) + 0.5) / float(AON), h = 0.15 + 0.85 * fract(f * 7.0 + 0.31), a = a0 + float(i) * 2.39996, w = sqrt(1.0 - h * h);
          vec3 S = P + (T * cos(a) * w + B * sin(a) * w + N * h) * R * mix(0.12, 1.0, f * f); vec2 uv = S.xy / -S.z / tanv * 0.5 + 0.5;
          float z = vz(clamp(uv, 0.001, 0.999)), dz = -S.z - z; occ += step(bias, dz) * smoothstep(0.0, 1.0, R / max(abs(-P.z - z), 0.001)); }
        gl_FragColor = vec4(mix(1.0, pow(clamp(1.0 - occ / float(AON) * hard, 0.0, 1.0), 1.25), near1), -P.z, 0.0, 1.0); }`, { defines: { AON: 8 } });
    this.s1 = rt(1, 1); this.s2 = rt(1, 1); this.mShaft = M({ src: { value: null }, deep: { value: null }, sun: { value: new THREE.Vector2() }, k: { value: 1 }, first: { value: 1 } }, `varying vec2 vUv; uniform sampler2D src, deep; uniform vec2 sun; uniform float k, first; ${LUMA}
      float at(vec2 p){ if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 0.0; return first > 0.5 ? step(0.99999, texture2D(deep, p).r) * min(max(dot(texture2D(src, p).rgb, L) - 0.25, 0.0), 3.0) * smoothstep(0.75, 0.0, length(p - sun)) : texture2D(src, p).r; }
      void main(){ vec2 d = (sun - vUv) * k / 14.0, p = vUv; float s = 0.0, w = 1.0, n = 0.0; for (int i = 0; i < 14; i++) { s += at(p) * w; n += w; w *= 0.95; p += d; } gl_FragColor = vec4(s / n, 0.0, 0.0, 1.0); }`);
    this.u = { inn: { value: 0 }, shaft: { value: null }, sunK: { value: new THREE.Vector4() }, sunC: { value: new THREE.Color(1, 1, 1) }, gA: { value: new THREE.Vector4(0.3, 0.84, 0.5, 0) }, gLo: { value: new THREE.Color(1, 1, 1) }, gHi: { value: new THREE.Color(1, 1, 1) }, aot: { value: null }, real: { value: 0 }, src: { value: null }, deep: { value: null }, glare: { value: null }, meter: { value: null }, turn: { value: new THREE.Matrix3() }, tanv: { value: new THREE.Vector2(1, 1) }, px: { value: new THREE.Vector2() }, asp: { value: 1.78 }, bend: { value: BEND }, blur: { value: 0 }, roll: { value: 0 }, seed: { value: 0 }, glow: { value: 1 }, hurt: { value: 0 }, jolt: { value: 0 }, amt: { value: 1 }, sharp: { value: new THREE.Vector2(5, 0) }, eyeC: { value: new THREE.Vector4(0.5, 0.5, 1, 0) }, rawk: { value: 0 } };
    this.mOut = M(this.u, `varying vec2 vUv; uniform sampler2D src, deep, glare, meter, aot, shaft; uniform vec4 sunK, gA, eyeC; uniform vec3 sunC, gLo, gHi; uniform mat3 turn; uniform vec2 tanv, px, sharp; uniform float asp, bend, blur, roll, seed, glow, hurt, jolt, amt, real, inn, rawk; ${LUMA}
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.55), b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(12.9898, 78.233))) * 43758.55), c2 = fract(sin(dot(i + vec2(0.0, 1.0), vec2(12.9898, 78.233))) * 43758.55), e = fract(sin(dot(i + 1.0, vec2(12.9898, 78.233))) * 43758.55); return mix(mix(a, b, f.x), mix(c2, e, f.x), f.y); }
      float rnd(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec2 warp(vec2 d, float k){ float r = dot(d, d) / (asp * asp + 1.0); return d * (1.0 + k * r) / (1.0 + k); }
      vec3 tap(vec2 p){ return min(texture2D(src, p).rgb, vec3(24.0)); }
      void main(){
        vec2 q = (vUv - 0.5) * 2.0; q.x += q.y * roll;                                  // the chip reads line by line, so fast turns lean
        vec2 d = q * vec2(asp, 1.0); float r2 = dot(d, d) / (asp * asp + 1.0); vec2 A = vec2(1.0 / asp, 1.0);
        vec2 g = clamp(warp(d, bend) * A * 0.5 + 0.5, 0.001, 0.999), side = d * A * r2 * (0.0021 + jolt * 0.004) * amt * (1.0 + real * 3.0 * smoothstep(0.45, 1.0, r2));
        vec3 c; float solid = step(0.99999, texture2D(deep, g).r);
        #if TAPS > 0
          vec2 n = g * 2.0 - 1.0; vec3 v = turn * vec3(n * tanv, -1.0); vec2 was = v.xy / max(-v.z, 0.05) / tanv, mv = clamp((n - was) * 0.5 * blur, -0.07, 0.07) * solid; float j = rnd(gl_FragCoord.xy + seed * 61.0) - 0.5, N = 0.0; c = vec3(0.0);
          for (int i = 0; i < TAPS; i++) { vec2 p = g + mv * ((float(i) + 0.5 + j) / float(TAPS) - 0.5); float ok = max(0.001, i == 0 ? 1.0 : step(0.99999, texture2D(deep, p).r) * solid + (1.0 - solid)); c += vec3(tap(p + side).r, tap(p).g, tap(p - side).b) * ok; N += ok; } c /= N;
        #else
          c = vec3(tap(g + side).r, tap(g).g, tap(g - side).b);
        #endif
        #ifdef AO
          if (sharp.y > 0.0) { float z0 = texture2D(aot, g).g, k0 = clamp(abs(z0 - sharp.x) / max(z0, 0.25) * sharp.y - 0.04, 0.0, 1.0); float reach = max(k0, 0.35); vec3 s0 = c; float N = 1.0, n1 = rnd(gl_FragCoord.xy + 3.0) * 6.2832;
            for (int i = 0; i < SOFTS; i++) { float f = sqrt((float(i) + 0.5) / float(SOFTS)), a = n1 + float(i) * 2.39996; vec2 p = g + vec2(cos(a) / asp, sin(a)) * 0.0135 * reach * f; float z = texture2D(aot, p).g, k = clamp(abs(z - sharp.x) / max(z, 0.25) * sharp.y - 0.04, 0.0, 1.0), ok = z < z0 - 0.04 * z0 ? smoothstep(f * reach - 0.25, f * reach + 0.05, k) : step(f * reach, max(k0, 0.001)); vec3 q = tap(p); q += q * smoothstep(0.9, 3.0, dot(q, L)) * 1.5; s0 += q * ok; N += ok; } c = s0 / N; }
        #endif
        // with your eye on a scope, the gun round the glass is far too close to be sharp, and the world beside it is only a blur
        float off = 0.0; if (eyeC.w > 0.01) { float e = length((g - eyeC.xy) * vec2(asp, 1.0)) * 2.0 / eyeC.z; off = eyeC.w * smoothstep(1.0, 1.55, e);
          if (off > 0.01) { float far = solid, R = off * mix(0.0125, 0.0052, far), n0 = rnd(gl_FragCoord.xy) * 6.2832, N = 1.0; vec3 s0 = c; for (int i = 0; i < BLURS; i++) { float f = sqrt((float(i) + 0.5) / float(BLURS)), a = n0 + float(i) * 2.39996; vec2 p = g + vec2(cos(a) / asp, sin(a)) * R * f; float ok = step(0.98, length((p - eyeC.xy) * vec2(asp, 1.0)) * 2.0 / eyeC.z) * (far > 0.5 ? step(0.99999, texture2D(deep, p).r) : 1.0); s0 += tap(p) * ok; N += ok; } c = s0 / N * (1.0 - 0.3 * off * smoothstep(1.2, 3.2, e)); } }
        // the camera sharpens too much, which leaves thin halos around edges
        vec3 s = (tap(g + vec2(px.x, 0.0)) + tap(g - vec2(px.x, 0.0)) + tap(g + vec2(0.0, px.y)) + tap(g - vec2(0.0, px.y))) * 0.25; vec3 here = tap(g); 
        #if TAPS > 0
        if (rawk > 0.0) { vec2 w = px * 2.6; vec3 b = (tap(g + vec2(w.x, w.y)) + tap(g + vec2(-w.x, w.y)) + tap(g + vec2(w.x, -w.y)) + tap(g - w)) * 0.25; c = mix(c, vec3(dot(c, L)) + b - vec3(dot(b, L)), 0.8 * rawk); }       // a camera keeps far less of the colour than of the light
        #endif
        c = max(vec3(0.0), c + clamp((here - s) * 0.55 * amt * (1.0 - off), -0.12 * (here + 0.05), 0.16 * (here + 0.05)));
        #ifdef AO
          { vec2 o = 1.0 / vec2(textureSize(aot, 0)); float z0 = texture2D(aot, g).g, s0 = 0.0, w0 = 0.0; for (int i = 0; i < 4; i++) { vec2 e = texture2D(aot, g + o * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0)).rg; float w = 1.0 / (0.03 + abs(e.g - z0) / z0 * 6.0); s0 += e.r * w; w0 += w; } c *= mix(1.0, s0 / w0, solid); }
        #endif
        #ifdef AO
          if (sunK.z > 0.0) { float f = texture2D(shaft, g).r, far = texture2D(aot, g).g; c += sunC * f * sunK.z * mix(0.05, far > 480.0 ? 0.05 : 0.55 * smoothstep(1.0, 42.0, far), solid) * (0.35 + 0.65 * smoothstep(1.1, 0.0, length((g - sunK.xy) * vec2(asp, 1.0)))); }
        #endif
        #ifdef GLARE
          c += texture2D(glare, g).rgb * vec3(1.05, 0.98, 0.9) * 0.34 * glow * max(amt, real * 0.6);
        #endif
        #ifdef REAL
          { vec2 u = g * vec2(asp, 1.0); float dirt = smoothstep(0.55, 0.95, vn(u * 5.0 + 3.1)) * 0.7 + smoothstep(0.82, 0.98, vn(u * 23.0 + 9.7)) + 0.15 * vn(u * 2.0);
            c += texture2D(glare, g).rgb * vec3(1.05, 0.98, 0.9) * dirt * 1.4 * glow;                                     // smudges on the glass light up against bright things
            float rim = smoothstep(0.58, 1.08, r2); vec3 bl = vec3(0.0); for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; bl += tap(g + vec2(cos(a), sin(a)) * vec2(1.0 / asp, 1.0) * 0.022 * rim); } bl *= 0.125;
            c = mix(c, bl * vec3(1.04, 0.98, 0.95), rim * 0.9); c *= 1.0 - 0.72 * rim * rim; }                     // the rim of the lens: soft, dark, a little warm
        #endif
        float m = texture2D(meter, vec2(0.5)).r; float one = min(amt, 1.0), eye = pow(0.27 / max(m, 0.012), 0.5 + 0.03 * inn); c *= mix(mix(mix(1.0, clamp(eye, 1.0, 3.2), inn), clamp(eye, 0.72, 1.8 + 2.0 * inn), one), clamp(pow(0.255 / max(m, 0.012), 0.58), 0.5, 1.75 + 1.6 * inn), rawk);
        c *= max(0.0, 1.0 - gA.z * mix(amt, 1.0, step(1.0, amt) * 0.6) * smoothstep(0.34, 1.16, r2));                                 // darker towards the edge of the glass
        c *= (1.0 - 0.38 * rawk * smoothstep(0.42, 1.0, r2)) * (1.0 - rawk * smoothstep(0.86, 0.99, r2));     // raw: you see where the round glass ends
        float l = dot(c, L); c = mix(c, vec3(l), smoothstep(0.7, 2.4, l) * 0.8 * one);           // bright things lose their colour
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        c = gl_FragColor.rgb; l = dot(c, L);
        c = mix(vec3(l), c, mix(1.0, gA.y, one) - hurt * 0.4); c = mix(c, c * c * (3.0 - 2.0 * c), gA.x * (0.35 + 0.65 * amt)); c += gA.w * (1.0 - c) * (1.0 - c) * one; l = dot(c, L); c *= mix(gLo, gHi, smoothstep(0.08, 0.7, l));  // the colours of this place
        c = c * mix(vec3(1.0), vec3(0.985, 1.0, 0.972), amt) + amt * mix(vec3(0.012, 0.022, 0.024), vec3(0.0, -0.002, -0.014), smoothstep(0.1, 0.75, l));
        #ifdef REAL
          l = dot(c, L); c = mix(vec3(l), c, 0.92); c = clamp((c - 0.018) / 0.968, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);   // deeper blacks, less colour
          c *= mix(vec3(0.95, 0.99, 1.035), vec3(1.015, 1.0, 0.975), smoothstep(0.15, 0.8, l));                                         // cool shadows, warm light
        #endif
        if (rawk > 0.0) { l = dot(c, L); vec3 k = mix(vec3(l), c, 0.78); k = mix(k, k * k * (3.0 - 2.0 * k), 0.62); k = pow(max(k, 0.0), vec3(1.05)); k *= mix(vec3(0.92, 1.0, 0.99), vec3(1.025, 1.0, 0.95), smoothstep(0.08, 0.7, l)); c = mix(c, k * 0.99 + vec3(0.007, 0.011, 0.012), rawk); l = dot(c, L); }
        vec2 f = floor(gl_FragCoord.xy); float n1 = rnd(f + seed * 157.0), n2 = rnd(floor(f / 2.0) + seed * 91.0 + 7.0), dark = 1.0 - smoothstep(0.0, 0.75, l);
        c += amt * ((n1 - 0.5) * (0.028 + 0.05 * dark) + vec3(n2 - 0.5, 0.0, 0.5 - n2) * (0.012 + 0.03 * dark) + (rnd(floor(f / 8.0) + floor(seed * 9.0)) - 0.5) * 0.014 * dark);
        c += rawk * dark * ((n1 - 0.5) * 0.034 + (rnd(floor(f / 8.0) + floor(seed * 5.0) * 17.0) - 0.5) * 0.02 + (rnd(floor(f / 16.0) + floor(seed * 5.0) * 31.0) - 0.5) * 0.012);     // raw: noise and the blocks of a file that is too small
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`, { defines: { TAPS: 0, BLURS: 8, SOFTS: 28 }, toneMapped: true });
  }
  get on() { return settings.bodycam || this.deep; }
  /** High and up: shadows in corners and where things touch. */
  get deep() { const q = game.quality?.name; return (q === 'high' || q === 'ultra') && !game.xr?.on; }
  /** The top setting: everything the glass and the light can do. */
  get real() { return game.quality?.name === 'ultra' && !game.xr?.on; }
  _fit() {
    const q = game.quality?.name || 'high', s = this.r.getDrawingBufferSize(this.size), k = q === 'ultra' ? 1.25 : q === 'high' && settings.bodycam ? 1.2 : 1, w = Math.max(2, Math.round(s.x * k)), h = Math.max(2, Math.round(s.y * k)); if (w === this.w && h === this.h && q === this.q) return; this.w = w; this.h = h;
    if (q !== this.q || !this.rt) { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: q === 'low' ? 2 : 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); const D = this.mOut.defines; D.TAPS = { low: 0, medium: 5 }[q] ?? 9; D.BLURS = { low: 7, medium: 10, ultra: 24 }[q] ?? 16; D.SOFTS = q === 'ultra' ? 44 : 28; if (q === 'low') delete D.GLARE; else D.GLARE = 1; if (q === 'ultra') D.REAL = 1; else delete D.REAL; if (q === 'high' || q === 'ultra') { D.AO = 1; this.mAO.defines.AON = q === 'ultra' ? 16 : 8; this.mAO.needsUpdate = true; } else delete D.AO; this.mOut.needsUpdate = true; this.q = q; } else this.rt.setSize(w, h);
    const a = Math.max(1, w >> 2), b = Math.max(1, h >> 2); this.a.setSize(a, b); this.b.setSize(a, b); this.ao.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }
  /** Everything drawn after this goes onto the chip instead of the screen. */
  begin() { this._fit(); rawLight.value = 1; this.r.setRenderTarget(this.rt); }
  /** Call after the world is drawn and before the gun: work out the shadows in corners while the world's depth is still there. */
  occlude(cam) {
    if (!this.mOut.defines.AO) return; const A = this.mAO.uniforms, T = Math.tan(cam.fov * DEG / 2); A.deep.value = this.rt.depthTexture; A.hard.value = 1.8 - 0.75 * this.u.inn.value; A.near.value = cam.near; A.far.value = cam.far; A.reach.value.set(...(map.haze || [18, 60])); A.tanv.value.set(T * cam.aspect, T); A.seed.value = this.u.seed.value; this._pass(this.mAO, this.ao); this.r.setRenderTarget(this.rt);
  }
  _pass(mat, to) { this.tri.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  end(cam, dt) {
    const r = this.r, U = this.u, P = this.w / this.h, sh = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    const old = this.meter[this.i], now = this.meter[this.i ^= 1]; this.mMeter.uniforms.src.value = this.rt.texture; this.mMeter.uniforms.old.value = old.texture; this.mMeter.uniforms.k.value = this.fresh ? 1 : 1 - Math.exp(-dt * (1.9 - 0.6 * raw.k)); this._pass(this.mMeter, now);
    if (this.mOut.defines.GLARE) { this.mBright.uniforms.src.value = this.rt.texture; this.mBright.uniforms.px.value.set(1 / this.w, 1 / this.h); this._pass(this.mBright, this.a); for (const [k, to, from] of [[1, this.b, this.a], [0, this.a, this.b], [2.4, this.b, this.a], [0, this.a, this.b]]) { const v = k || (to === this.a && this.lastK) || 1; this.lastK = v; this.mBlur.uniforms.src.value = from.texture; this.mBlur.uniforms.d.value.set(k ? v / this.a.width : 0, k ? 0 : v / this.a.height); this._pass(this.mBlur, to); } }
    // how far the view has turned since the last picture
    _q.copy(this.prev).invert().multiply(cam.quaternion); if (this.fresh || dt <= 0) _q.identity(); this.prev.copy(cam.quaternion); U.turn.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q)); const rate = dt > 0 ? clamp(-2 * _q.y / Math.max(dt, 0.004), -9, 9) : 0; this.spin = damp(this.spin, rate, 30, Math.max(dt, 0.001));
    const T = Math.tan(cam.fov * DEG / 2); U.tanv.value.set(T * P, T); U.asp.value = P; U.px.value.set(1.1 / this.w, 1.1 / this.h); U.src.value = this.rt.texture; U.deep.value = this.rt.depthTexture; U.glare.value = this.a.texture; U.meter.value = now.texture; const cam0 = !settings.bodycam, K = cam0 ? (this.real ? 0.35 : 0) : settings.cam * (1 - 0.7 * flat); U.amt.value = K; U.bend.value = cam0 ? 0 : BEND; U.real.value = this.real ? 1 : 0; U.aot.value = this.ao.texture; U.blur.value = clamp(0.0095 / Math.max(dt, 0.004), 0, 0.75) * Math.min(K, 1.35) * (1 + 0.3 * raw.k); U.roll.value = clamp(this.spin * 0.0085, -0.06, 0.06) * K; U.rawk.value = cam0 ? 0 : raw.k * (1 - 0.5 * flat); U.glow.value = 1 + 0.6 * U.rawk.value; U.seed.value = (U.seed.value + 0.6180339) % 1; const p = game.player; U.hurt.value = p && !p.dead ? clamp(1 - p.health / 45, 0, 1) : 1; U.jolt.value = damp(U.jolt.value, 0, 7, dt); { const S = game.scope?.at, k = S && S.k > 0 ? S.k : 0; U.eyeC.value.set(S?.x ?? 0.5, S?.y ?? 0.5, Math.max(S?.r ?? 1, 0.05), k); }
    { const W = game.world, e = cam.position, in0 = !W?.seen || W.t?.air?.top?.[2] < 0.1 ? 0 : clamp(1.25 - openAt(W.seen, e.x, e.y, e.z) * 2.6, 0, 1); U.inn.value = this.fresh ? in0 : damp(U.inn.value, in0, 2.2, dt); }
    this._shafts(cam, T, P); this._pass(this.mOut, null); rawLight.value = 0; this.fresh = false; r.shadowMap.needsUpdate = sh;
  }
  /** The colours of this place, and light that falls past trees and roofs when the sun is in view. */
  _shafts(cam, T, P) {
    const U = this.u, t = game.world?.t, g = t?.grade || {}, k = t?.air?.rays || 0; U.gA.value.set(g.hard ?? 0.3, g.col ?? 0.84, g.rim ?? 0.5, g.lift ?? 0); U.gLo.value.setRGB(...(g.lo || [1, 1, 1])); U.gHi.value.setRGB(...(g.hi || [1, 1, 1])); U.sunK.value.z = 0; if (!k || !this.mOut.defines.AO) return;
    _v.copy(air.gSunD.value).applyQuaternion(_q2.copy(cam.quaternion).invert()); if (_v.z > -0.05) return; const x = _v.x / -_v.z / (T * P), y = _v.y / -_v.z / T, s = k * (1 - smoothstep(Math.max(Math.abs(x), Math.abs(y)), 0.95, 2.1)); if (s < 0.01) return;
    const w = Math.max(1, this.w >> 2), h = Math.max(1, this.h >> 2), M = this.mShaft, V = M.uniforms; if (this.s1.width !== w || this.s1.height !== h) { this.s1.setSize(w, h); this.s2.setSize(w, h); } V.sun.value.set(x * 0.5 + 0.5, y * 0.5 + 0.5); V.src.value = this.rt.texture; V.deep.value = this.rt.depthTexture; V.first.value = 1; V.k.value = 0.9; this._pass(M, this.s1); V.src.value = this.s1.texture; V.first.value = 0; V.k.value = 0.9 / 14; this._pass(M, this.s2);
    U.shaft.value = this.s2.texture; U.sunK.value.set(V.sun.value.x, V.sun.value.y, s, 0); U.sunC.value.setRGB(...t.air.fogS);
  }
  /** Scenes: how soft everything is that is not at this distance (0: all sharp). */
  dof(k, at = 5) { this.u.sharp.value.set(at, k); }
  jolt(k) { this.u.jolt.value = Math.min(2, this.u.jolt.value + k); }
  /** Where a direction in the world ends up on the screen, from -1 to 1. */
  place(dir, cam, out) {
    _v.copy(dir).applyQuaternion(_q.copy(cam.quaternion).invert()); const T = Math.tan(cam.fov * DEG / 2), P = cam.aspect; let x = _v.x / -_v.z / T, y = _v.y / -_v.z / T; const m = P * P + 1, s = Math.hypot(x, y); let r = s; for (let i = 0; i < 6; i++) r = s * (1 + BEND) / (1 + BEND * r * r / m); if (s > 1e-5) { x *= r / s; y *= r / s; } return out.set(x / P, y);
  }
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new THREE.Vector3();
