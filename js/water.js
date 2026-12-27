// Standing water: clear at the edge, dark where it is deep, fine ripples, the sky in it, and a film of dust and leaves that drifts about.
import { THREE } from './core.js';

/** Runs on while the game runs (world.update adds to it). */
export const tide = { value: 0 };

/** A round sheet of water at height y over a bed that knows its own height. Made a little too big: where the bed is higher the water is thinner than nothing, and not drawn. */
export function sheet(cx, cz, r, y, bed, { rings = 7, seg = 36, squash = 1 } = {}) {
  const p = [cx, y, cz], d = [y - bed(cx, cz)], I = []; for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, q = r * Math.pow(j / rings, 0.8), x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q * squash; p.push(x, y, z); d.push(y - bed(x, z)); }
  for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; I.push(0, 1 + k, 1 + i); for (let j = 0; j < rings - 1; j++) { const a = 1 + j * seg + i, b = 1 + j * seg + k; I.push(a, b, a + seg, b, b + seg, a + seg); } }
  const n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(d, 1)); g.setIndex(I); return g;
}

/** o: shallow and deep colours, clear = how many metres you can see into it, wave = height of the ripples, flow = how fast they run, film = how much floats on it. */
export function waterMaterial({ shallow = '#4a3f2c', deep = '#15120c', clear = 0.35, wave = 1, flow = 1, film = 0.3, filmC = '#6b6353', rough = 0.05, name = 'water' } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: rough, metalness: 0, transparent: true, depthWrite: false, name }), F = v => v.toFixed(4), c3 = h => { const c = new THREE.Color(h); return `vec3(${F(c.r)}, ${F(c.g)}, ${F(c.b)})`; };
  m.onBeforeCompile = s => {
    s.uniforms.uTide = tide; s.vertexShader = 'attribute float aDeep; varying float vDeep;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDeep = aDeep;');
    s.fragmentShader = 'varying float vDeep; uniform float uTide;\n' + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 wP = gWorld(-vViewPosition); vec2 wq = wP.xz; float wt = uTide * ${F(flow)};
      float scum = smoothstep(0.5, 0.72, airN(wq * 1.3 + wt * 0.03) * 0.6 + airN(wq * 5.3 - wt * 0.02) * 0.4) * (0.55 + 0.45 * airN(wq * 38.0)) * ${F(film)} * (1.6 - smoothstep(0.0, 0.5, vDeep));
      diffuseColor.rgb = mix(${c3(shallow)}, ${c3(deep)}, smoothstep(0.0, ${F(clear * 2.2)}, vDeep)) * diffuseColor.rgb; diffuseColor.rgb = mix(diffuseColor.rgb, ${c3(filmC)}, scum); diffuseColor.a = max(smoothstep(0.0, ${F(clear)}, vDeep), scum) * smoothstep(0.0, 0.025, vDeep);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.75, clamp(scum * 1.4, 0.0, 1.0));')
    .replace('#include <normal_fragment_maps>', `
      { const float e = 0.035; float wd = length(vViewPosition), amp = ${F(wave)} * 0.085 / (1.0 + wd * wd * 0.006); vec2 a = wq * 2.1 + wt * vec2(0.31, 0.17), b = wq * 5.7 + wt * vec2(-0.4, 0.33), c = wq * 13.0 + wt * vec2(0.5, -0.7);
        #define WH(o) (airN(a + (o) * 2.1) + 0.42 * airN(b + (o) * 5.7) + 0.16 * airN(c + (o) * 13.0))
        float h0 = WH(vec2(0.0)); vec2 g = vec2(WH(vec2(e, 0.0)) - h0, WH(vec2(0.0, e)) - h0) / e * amp * (1.0 - 0.8 * scum); normal = normalize((viewMatrix * vec4(normalize(vec3(-g.x, 1.0, -g.y)), 0.0)).xyz); }`)
    .replace('#include <opaque_fragment>', 'diffuseColor.a = mix(diffuseColor.a, 1.0, 0.85 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 5.0)) * smoothstep(0.0, 0.02, vDeep);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'water' + [shallow, deep, clear, wave, flow, film, filmC].join(); return m;
}

/** Water that falls over an edge all the way round. At the top it is a clear, smooth skin; it speeds up, tears into ropes and strings, and ends as white drops.
 *  round: how many ropes go round it, tall: how high the fall is in metres. Its uv runs round (x) and down (y). */
export function fallMaterial({ round = 60, tall = 1.2, name = 'fall' } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, name }), F = v => v.toFixed(4);
  m.onBeforeCompile = s => {
    s.uniforms.uTide = tide; s.vertexShader = 'varying vec2 vFall;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFall = uv;');
    s.fragmentShader = 'varying vec2 vFall; uniform float uTide;\n' + s.fragmentShader.replace('#include <lights_pars_begin>', `#include <lights_pars_begin>
      // noise that meets itself after one time round: n cells round, any number down
      float fN(float x, float y, float n){ float i = floor(x), j = floor(y), f = fract(x), g = fract(y); f = f * f * (3.0 - 2.0 * f); g = g * g * (3.0 - 2.0 * g); float a = mod(i, n), b = mod(i + 1.0, n); return mix(mix(airH(vec2(a, j)), airH(vec2(b, j)), f), mix(airH(vec2(a, j + 1.0)), airH(vec2(b, j + 1.0)), f), g); }
      float fallAt(vec2 p){ float d = ${F(tall)} * p.y, run = sqrt(d + 0.02) * 4.6 - uTide * 4.4, n = ${F(round)}; float sway = (fN(p.x * 9.0, p.y * 1.4 - uTide * 0.9, 9.0) - 0.5) * 0.9 * p.y;
        return fN(p.x * n + sway, run * 0.55, n) * 0.5 + fN(p.x * n * 3.0 + sway * 3.0 + 5.0, run * 1.5, n * 3.0) * 0.32 + fN(p.x * n * 8.0 + sway * 8.0, run * 4.0, n * 8.0) * 0.18; }`)
    .replace('#include <map_fragment>', `
      float fk = fallAt(vFall), fd = vFall.y, tear = smoothstep(0.12, 0.95, fd), body = smoothstep(mix(-0.1, 0.40, tear), mix(0.55, 0.60, tear), fk), white = smoothstep(0.5, 0.74, fk) * (0.18 + 0.82 * smoothstep(0.1, 0.8, fd));
      diffuseColor.rgb = mix(vec3(0.42, 0.55, 0.56), vec3(0.93, 0.96, 0.97), white); diffuseColor.a = body * mix(0.2, 0.62, max(white, tear * 0.55)) * smoothstep(0.0, 0.03, fd);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.06, 0.55, white);')
    .replace('#include <normal_fragment_maps>', `
      { vec2 ex = dFdx(vFall), ey = dFdy(vFall); float w = 1.5 * max(max(length(ex), length(ey)), 0.0004), g = clamp((fallAt(vFall + vec2(w, 0.0)) - fallAt(vFall - vec2(w, 0.0))) / (w * ${F(round)} * 2.4), -1.4, 1.4); vec3 side = normalize(cross(normal, vec3(0.0, 1.0, 0.0) * mat3(viewMatrix) + vec3(1e-4))); normal = normalize(normal - side * g * 0.9); }`);
  };
  m.customProgramCacheKey = () => 'fall' + [round, tall].join(); return m;
}
/** Where falling water lands: churned white water that rings out, and the spray above it. up: this is the spray, a low wall of flying drops. */
export function foamMaterial(up = false) {
  const m = new THREE.MeshStandardMaterial({ color: '#f4f8f8', roughness: up ? 0.3 : 0.6, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, name: up ? 'spray' : 'foam' });
  m.onBeforeCompile = s => {
    s.uniforms.uTide = tide; s.vertexShader = 'varying vec2 vFall;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFall = uv;');
    s.fragmentShader = 'varying vec2 vFall; uniform float uTide;\n' + s.fragmentShader.replace('#include <map_fragment>', up
      ? `vec2 fp = vec2(vFall.x * 190.0, vFall.y * 5.0 - uTide * 5.0 + 3.0 * vFall.y * vFall.y), fi = floor(fp), ff = fract(fp) - 0.5; float fh = airH(fi + 3.0); vec2 o = vec2(airH(fi + 11.0) - 0.5, airH(fi + 23.0) - 0.5) * 0.6;
        diffuseColor.a = step(0.45 + 0.5 * vFall.y, fh) * (1.0 - smoothstep(0.1, 0.24, length((ff - o) * vec2(1.0, 0.7)))) * (1.0 - vFall.y) * 0.8 + 0.16 * airN(vec2(vFall.x * 40.0, vFall.y * 2.0 - uTide * 2.2)) * (1.0 - smoothstep(0.0, 0.8, vFall.y));`
      : `vec3 fw = gWorld(-vViewPosition); float edge = smoothstep(0.0, 0.25, vFall.y) * smoothstep(1.0, 0.3, vFall.y), n = airN(fw.xz * 16.0 + uTide * vec2(1.9, -1.3)) * 0.5 + airN(fw.xz * 37.0 - uTide * vec2(1.4, 2.3)) * 0.32 + airN(fw.xz * 90.0 + uTide * 3.0) * 0.18;
        diffuseColor.a = edge * smoothstep(0.64 - 0.24 * edge, 0.86 - 0.18 * edge, n) * 0.8;`);
  };
  m.customProgramCacheKey = () => 'foam' + up; return m;
}
