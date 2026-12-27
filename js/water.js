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
