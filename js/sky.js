// The sky: a dome with a sun, clouds that were worked out beforehand (sunlight, sky light and how solid they are, in every direction), haze that runs into the fog on the ground, and stars.
import { THREE, lite, light } from './core.js';
import { air, FOG_GLSL } from './light.js';
import { fetchBytes, picture } from './assets.js';

const RAISE = 1.35;                                                  // the pictures give more room to the low part of the sky, where you mostly look
/** Where the sun stands in each picture of clouds, in degrees above the ground, and how bright the brightest cloud was. */
const PANO = { day: 3.2, gold: 4.5, storm: 3, over: 1.6 };
const C3 = a => new THREE.Color(...a);

export class Sky {
  constructor(renderer) {
    this.r = renderer; this.pics = {}; this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blank.needsUpdate = true;
    const U = this.u = { pano: { value: this.blank }, has: { value: 0 }, top: { value: C3([0, 0, 0]) }, hor: { value: C3([0, 0, 0]) }, sunCol: { value: C3([0, 0, 0]) }, lit: { value: C3([0, 0, 0]) }, amb: { value: C3([0, 0, 0]) }, gnd: { value: C3([0, 0, 0]) }, disc: { value: 1 }, haze: { value: 0.05 }, stars: { value: 0 }, moon: { value: 0 }, glow: { value: 0 }, show: { value: 1 }, time: { value: 0 }, env: { value: 0 }, scale: { value: 1 }, gFogA: air.gFogA, gFogB: air.gFogB, gFogC: air.gFogC, gFogS: air.gFogS, gSunD: air.gSunD };
    const vert = 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }';
    const frag = `varying vec3 d; uniform sampler2D pano; uniform vec3 top, hor, sunCol, lit, amb, gnd; uniform float has, disc, haze, stars, moon, glow, show, time, env, scale; ${FOG_GLSL}
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
      float fb(vec2 p){ return n2(p) * 0.5 + n2(p * 2.1 + 3.7) * 0.28 + n2(p * 4.3 + 1.1) * 0.15 + n2(p * 8.9) * 0.07; }
      void main(){ vec3 n = normalize(d); float up = max(n.y, 0.0), s = max(dot(n, gSunD), 0.0);
        vec3 c = hor + (top - hor) * (1.0 - exp(-3.2 * up)); c += sunCol * (pow(s, 14.0) * 0.05 + pow(s, 90.0) * 0.1);
        float hide = 0.0;
        if (stars > 0.0 && n.y > 0.0) { vec2 q = n.xz / (n.y + 0.35) * mix(90.0, 125.0, moon), i = floor(q); float r = h2(i), b = smoothstep(mix(0.965, 0.978, moon), 1.0, r); b *= mix(1.0, 0.35 + 0.65 * h2(i + 21.0) * h2(i + 33.0), moon); vec2 o = fract(q) - 0.5 - (vec2(h2(i + 7.0), h2(i + 13.0)) - 0.5) * 0.7; c += stars * b * exp(-dot(o, o) * mix(90.0, 130.0, moon)) * vec3(0.8 + 0.4 * h2(i + 3.0), 0.95, 1.1) * 2.0; }
        if (moon > 0.0 && n.y > 0.0) { float bd = dot(n, vec3(0.43, 0.36, -0.83)); c += stars * exp(-bd * bd * 14.0) * smoothstep(0.35, 0.8, fb(n.xz / (n.y + 0.4) * 5.0 + 2.0)) * vec3(0.006, 0.0068, 0.0095); }      // the Milky Way
        if (has > 0.5) { float sa = atan(gSunD.z, gSunD.x), az = atan(n.z, n.x) - sa, u = az * 0.15915494 + 0.5; float v = pow(clamp(asin(clamp(up, 0.0, 1.0)) / 1.5707963, 0.0, 1.0), ${(1 / RAISE).toFixed(6)});
          vec2 w = n.xz / (up + 0.12); vec2 q = w * 3.0 + time * 0.004; float a = fb(q), b = fb(q + 5.3); vec2 j = (vec2(a, b) - 0.5) * vec2(0.006, 0.012) * (1.0 - env);
          float y = clamp(1.0 - v + j.y, 0.0012, 0.9988) / 3.0, x = fract(u + j.x); float S = texture2D(pano, vec2(x, y)).r, A = texture2D(pano, vec2(x, y + 0.3333333)).r, T = texture2D(pano, vec2(x, y + 0.6666667)).r;
          float e = T * (1.0 - T) * 4.0; T = clamp(T + (fb(w * 11.0 + time * 0.008) - 0.5) * e * 0.5 * (1.0 - env), 0.0, 1.0); S = S * S * scale * (1.0 + (a - 0.5) * 0.22 * (1.0 - env)); hide = T;
          c = mix(c, vec3(0.0), T) + lit * S + amb * A * A; }
        if (moon <= 0.0) c += sunCol * (smoothstep(0.99985, 0.99996, s) * 14.0 + pow(s, 1400.0) * 3.0) * (1.0 - hide * 0.985) * disc;
        else if (env < 0.5) { c += sunCol * (pow(s, 900.0) * 0.5 + pow(s, 5000.0) * 0.8) * (1.0 - hide * 0.7); if (s > 0.999) { vec3 t1 = normalize(cross(gSunD, vec3(0.0, 1.0, 0.0))), t2 = cross(t1, gSunD); vec2 m = vec2(dot(n, t1), dot(n, t2)) / 0.0155; float r = length(m), e = smoothstep(1.0, 0.93, r);
          if (e > 0.0) { float z = sqrt(max(0.0, 1.0 - r * r)); vec2 q = m * (1.0 + 0.3 * r * r); float sea = smoothstep(0.4, 0.62, n2(q * 1.6 + 3.1) * 0.62 + n2(q * 3.9 + 9.0) * 0.38), cr = n2(q * 11.0) * 0.6 + n2(q * 25.0) * 0.4; vec3 mc = vec3(1.0, 0.985, 0.94) * (1.0 - 0.45 * sea) * (0.86 + 0.28 * cr) * (0.5 + 0.5 * z) * 1.9 * moon; c = mix(c, mc, e * (1.0 - hide * 0.93)); } } }
        if (glow > 0.0) { float az = atan(n.z, n.x) * 11.459, el = asin(clamp(n.y,-1.0,1.0)) * 11.459; vec2 g = abs(fract(vec2(az, el)) - 0.5) * 2.0; vec2 w = fwidth(vec2(az, el)) * 1.5; float l = max(smoothstep(1.0 - w.x - 0.012, 1.0, g.x), smoothstep(1.0 - w.y - 0.012, 1.0, g.y)); c += vec3(0.1, 0.5, 0.6) * l * 0.18 * glow * smoothstep(0.02, 0.25, up); }
        c *= mix(show, 1.0, env); vec3 f = gFogCol(n); float hz = 1.0 - exp(-haze / max(up, 0.0015)); c = mix(c, f, min(hz, 1.0));
        if (env > 0.5) c = mix(c, gnd, smoothstep(0.02, -0.06, n.y)); else if (n.y < 0.0) c = f;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    const mk = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...U }, toneMapped: true, vertexShader: vert, fragmentShader: frag });
    const g = new THREE.SphereGeometry(400, 32, 16); this.mesh = new THREE.Mesh(g, mk()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 100; this.mesh.material.depthTest = true;   // last of all, and so only where nothing stands in front of it
    const m = mk(); m.uniforms.env = { value: 1 }; m.uniforms.disc = { value: 0 }; this.inside = new THREE.Scene(); const e = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m); e.frustumCulled = false; this.inside.add(e);
  }
  /** Fetch a picture of clouds (kept for next time). */
  load(name) {
    if (!name || !(name in PANO)) return Promise.resolve(null); return this.pics[name] ||= (async () => { try {
      const b = await picture(await fetchBytes(`assets/sky/${name}.webp`), light ? 768 : lite ? 1024 : 4096, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), t = new THREE.Texture(b); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
    } catch (e) { console.warn('no clouds', e); delete this.pics[name]; return null; } })();
  }
  /** Colours and light of a theme. Returns true when its clouds still have to be fetched. */
  set(t, tex) {
    const U = this.u, c = t.air; U.top.value.setRGB(...c.top); U.hor.value.setRGB(...c.hor); const sun = new THREE.Color(t.sun[0]).multiplyScalar(t.sun[1]); U.sunCol.value.copy(sun).multiplyScalar(c.disc ?? 1); U.lit.value.copy(sun).multiplyScalar(c.lit ?? 0.55); const A = U.amb.value.setRGB(...c.top).multiplyScalar(0.75); A.r += c.hor[0] * 0.5; A.g += c.hor[1] * 0.5; A.b += c.hor[2] * 0.5; A.multiplyScalar(c.amb ?? 1);
    if (c.cloud) { U.lit.value.multiply(C3(c.cloud)); A.multiply(C3(c.cloud)); } U.gnd.value.setRGB(...c.gnd); U.haze.value = c.haze ?? 0.05; U.stars.value = c.stars || 0; U.moon.value = c.moon || 0; U.glow.value = c.lines || 0; U.show.value = c.show ?? 1; U.has.value = tex ? 1 : 0; U.pano.value = tex || this.blank; U.scale.value = PANO[c.pano] || 1; this.sync();
  }
  sync() { const o = this.inside.children[0].material.uniforms, U = this.u; for (const k in U) if (k !== 'env' && k !== 'disc') o[k].value = U[k].value; const m = this.mesh.material.uniforms; for (const k in U) m[k] = U[k]; }
  /** The light of this sky from every side, blurred, for reflections and shade. */
  around(pmrem) { this.sync(); return pmrem.fromScene(this.inside, 0.008, 1, 200).texture; }
}
