// Deep snow: it lies on everything that looks up at the open sky, in drifts and banks and thick caps on walls and roofs, and it keeps falling.
import { THREE, game, lite, clamp } from './core.js';
import { seeded } from './shape.js';

export const SNOW_T = { value: 0 }, SNOW = [0.8, 0.84, 0.9];
/** A copy of a material that lets snow settle on it. all: it is nothing but snow; dust: how much the wind has blown against its sides; thick: how readily it stays on slopes. */
export function frost(src, { all = 0, dust = 0.5, thick = 0, lit = 0 } = {}) {
  const m = src.clone(), was = src.onBeforeCompile, key = src.customProgramCacheKey?.() || ''; m.name = src.name; m.userData = { ...src.userData, frost: true };
  m.onBeforeCompile = function (s, r) {
    was?.call(src, s, r); s.uniforms.uFrost = { value: new THREE.Vector4(all, dust, thick, lit) }; const deep = /float sRough, sAo/.test(s.fragmentShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform vec4 uFrost; uniform highp sampler2DShadow gTop; uniform mat4 gTopM; uniform vec4 gTopK;').replace('#include <clearcoat_normal_fragment_begin>', `
      { vec3 fP = gWorld(-vViewPosition), fN = normalize(nonPerturbedNormal * mat3(viewMatrix)), fQ = normalize(normal * mat3(viewMatrix)); float fD = length(vViewPosition), fn = airN(fP.xz * 4.3 + fP.y * 3.1) * 0.6 + airN(fP.xz * 15.0 + fP.y * 11.0) * 0.4, fb = airN(fP.xz * 0.61 + fP.y * 0.43), fo = 1.0;
        // does this spot see the sky straight above it? (a picture of the map from above knows)
        if (gTopK.x > 0.0) { vec4 q = gTopM * vec4(fP + fN * 0.06, 1.0); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { float r = gTopK.y * 1.6, z = q.z - gTopK.z; fo = (texture(gTop, vec3(q.xy, z)) * 2.0 + texture(gTop, vec3(q.xy + vec2(r, 0.0), z)) + texture(gTop, vec3(q.xy - vec2(r, 0.0), z)) + texture(gTop, vec3(q.xy + vec2(0.0, r), z)) + texture(gTop, vec3(q.xy - vec2(0.0, r), z))) / 6.0; } }
        float fk = smoothstep(0.32, 0.6, fN.y * 0.72 + fQ.y * 0.28 + (fn - 0.5) * 0.4 + uFrost.z) * smoothstep(0.12 + fn * 0.35, 0.5 + fn * 0.35, fo);
        fk = max(fk, uFrost.y * smoothstep(0.1, 0.9, dot(fN, vec3(-0.62, 0.0, -0.78)) + 0.25) * smoothstep(0.52, 0.86, airN(vec2(fP.x - fP.z, fP.y * 0.7) * 1.1) * 0.55 + fb * 0.3 + fn * 0.22) * fo * 0.85); fk = max(fk, uFrost.x);
        vec3 snow = vec3(${SNOW.join(', ')}) * (0.9 + 0.1 * fn); float fg = 1.0 - smoothstep(5.0, 13.0, fD);
        diffuseColor.rgb = mix(diffuseColor.rgb, snow, fk); metalnessFactor *= 1.0 - fk; roughnessFactor = mix(roughnessFactor, 0.78 - 0.1 * fn, fk);
        vec2 fe = vec2(airN(fP.xz * 15.0 + 0.7) - airN(fP.xz * 15.0), airN(fP.xz * 15.0 + vec2(5.0, 0.7)) - airN(fP.xz * 15.0 + vec2(5.0, 0.0))) * 0.3; vec3 fm = normalize((viewMatrix * vec4(normalize(fN + vec3(fe.x, 0.0, fe.y)), 0.0)).xyz); normal = normalize(mix(normal, fm, fk * (1.0 - uFrost.x) * 0.85));
        if (fg > 0.0) { vec3 c = floor(fP * 95.0); float h = airH(c.xz + c.y * 7.0); totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * step(0.9965, h) * fk * fg * 0.35 * step(0.55, fract(h * 5000.0 + dot(normalize(vViewPosition), vec3(9.0, 13.0, 7.0)))); }
        ${deep ? 'sAo = mix(sAo, 1.0, fk * 0.8);' : ''}
        // somebody is home: warm light in some of the dark panes of a painted front
        if (uFrost.w > 0.0) { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); vec3 cell = floor(vec3(fP.x / 1.5, fP.y / 2.8, fP.z / 1.5)); float on = step(0.6, airH(cell.xz * 1.7 + cell.y * 3.1)); totalEmissiveRadiance += vec3(1.0, 0.62, 0.3) * (1.0 - smoothstep(0.03, 0.085, l)) * on * (1.0 - fk) * 1.2 * uFrost.w * step(1.2, fP.y) * (1.0 - smoothstep(0.35, 0.6, abs(fN.y))); } }
      #include <clearcoat_normal_fragment_begin>`); };
  m.customProgramCacheKey = () => 'frost' + key; return m;
}
/** The same for a whole map: every material once. */
export const frosted = W => (m, o) => { const k = 'surf:frost:' + m.uuid + JSON.stringify(o || {}); if (!W.mats.has(k)) { const f = frost(m, o); f.userData.base = f.color.clone(); W.mats.set(k, f); } return W.mats.get(k); };

/** The ground of a snowy map: deep snow, roads worn through to the tarmac, trodden paths. It is painted from above in four pictures over a square `size` metres wide:
    P paving, H tracks (grey: level, dark: pressed in, light: pushed up), A tarmac, D dirty slush. paint({ P, H, A, D }) draws in metres, x to the right and z downwards. */
export function snowGround(W, src, size, n, paint) {
  const k = n / size, make = bg => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = bg; x.fillRect(0, 0, n, n); x.setTransform(k, 0, 0, k, n / 2, n / 2); x.lineCap = x.lineJoin = 'round'; return x; }, L = { P: make('#000'), H: make('#808080'), A: make('#000'), D: make('#000') }; paint(L);
  const out = new Uint8Array(n * n * 4); ['P', 'H', 'A', 'D'].forEach((id, c) => { const d = L[id].getImageData(0, 0, n, n).data; for (let i = 0, m = n * n; i < m; i++) out[i * 4 + c] = d[i * 4]; L[id].canvas.width = L[id].canvas.height = 1; });
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const m = src.clone(), was = src.onBeforeCompile, key = src.customProgramCacheKey?.() || ''; m.name = src.name; m.userData = { ...src.userData }; const U = { uTrk: { value: t }, uTrkK: { value: new THREE.Vector2(1 / size, 1 / n) } };
  m.onBeforeCompile = function (s, r) {
    was.call(src, s, r); Object.assign(s.uniforms, U); let f = s.fragmentShader; f = f.replace('varying vec4 vMix;', 'varying vec4 vMix; uniform sampler2D uTrk; uniform vec2 uTrkK; vec4 gMix; float gTrk;').replace('float big =', 'vec4 trk = texture2D(uTrk, wP.xz * uTrkK.x + 0.5); gMix = vec4(trk.r, trk.b * 1.75 - 1.0, trk.b, 1.0 - trk.a); gTrk = trk.g; float big =');
    const i = f.indexOf('gTrk = trk.g;'); f = f.slice(0, i) + f.slice(i).replaceAll('vMix.', 'gMix.');
    f = f.replace('#include <clearcoat_normal_fragment_begin>', `
      { vec2 e = vec2(uTrkK.y, 0.0), q = wP.xz * uTrkK.x + 0.5; float fD = length(vViewPosition), near = 1.0 - smoothstep(18.0, 42.0, fD), sn = (1.0 - smoothstep(0.35, 0.65, gMix.z)) * (1.0 - 0.75 * smoothstep(0.35, 0.65, 1.0 - gMix.w)) * (1.0 - smoothstep(0.35, 0.65, gMix.x));
        vec2 g = vec2(texture2D(uTrk, q + e).g - texture2D(uTrk, q - e).g, texture2D(uTrk, q + e.yx).g - texture2D(uTrk, q - e.yx).g) * near * 1.15; normal = normalize(normal + (viewMatrix * vec4(-g.x, 0.0, -g.y, 0.0)).xyz * 1.6); diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * gTrk, near);
        float c = airN(wP.xz * 0.41 + 9.0) * 0.6 + airN(wP.xz * 1.9) * 0.4; diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.9, 0.93, 1.0), vec3(1.02, 1.0, 0.98), c), sn); roughnessFactor = mix(roughnessFactor, 0.62, (1.0 - gTrk) * sn * 0.6);
        float fg = 1.0 - smoothstep(4.0, 12.0, fD); if (fg > 0.0) { vec2 h2 = floor(wP.xz * 95.0); float h = airH(h2); totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * step(0.9965, h) * sn * fg * 0.35 * step(0.55, fract(h * 5000.0 + dot(normalize(vViewPosition), vec3(9.0, 13.0, 7.0)))); } }
      #include <clearcoat_normal_fragment_begin>`); s.fragmentShader = f; };
  m.customProgramCacheKey = () => 'snowground' + key; m.addEventListener('dispose', () => t.dispose()); return m;
}

/** A thick cap of snow on something level: rounded at the edges, a little uneven, hanging over by `over`. Top of the thing at y. */
export function cap(S, x0, z0, x1, z1, y, h = 0.16, { over = 0.03, mat = 'snow', r, n, lump = 0.3, solid = false } = {}) {
  const w = x1 - x0 + over * 2, d = z1 - z0 + over * 2, e = Math.min(r ?? h * 1.25, w / 2, d / 2), R = S.k.R, a = R() * 9, b = R() * 9, weak = S.k.weak, cuts = (l, m) => { const c = [0, e * 0.12, e * 0.45, e]; const k = Math.max(1, Math.min(m, Math.round((l - 2 * e) / 0.8))); for (let i = 1; i < k; i++) c.push(e + (l - 2 * e) * i / k); c.push(l - e, l - e * 0.45, l - e * 0.12, l); return c; };
  const X = weak ? [0, e * 0.5, w - e * 0.5, w] : cuts(w, n || 40), Z = weak ? [0, e * 0.5, d - e * 0.5, d] : cuts(d, n || 40), side = q => { const k = clamp(q / e, 0, 1); return Math.sqrt(1 - (1 - k) ** 2); }, H = (u, v) => { const q = side(Math.min(u, w - u)) * side(Math.min(v, d - v)), p = S.p(x0 - over + u, 0, z0 - over + v); return y - 0.015 + h * q * (1 - lump / 2 + lump * (0.5 + 0.3 * Math.sin(p[0] * 1.7 + a) * Math.cos(p[2] * 1.3 + b) + 0.2 * Math.sin(p[0] * 4.1 + p[2] * 3.3 + b))); };
  S.sheet(mat, X.length - 1, Z.length - 1, (s, t) => { const u = X[Math.round(s * (X.length - 1))], v = d - Z[Math.round(t * (Z.length - 1))]; return [x0 - over + u, H(u, v), z0 - over + v, x0 + u, -(z0 + v)]; }); if (solid) S.solid('snow', x0, y, z0, x1, y + h * 0.8, z1); return S;
}
/** Snow along a rail or a pipe. */
export function ridge(S, a, b, w, h = 0.09, { mat = 'snow' } = {}) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 0.01, dx = (b[0] - a[0]) / L, dz = (b[2] - a[2]) / L, n = Math.max(2, Math.round(L / (S.k.weak ? 2.2 : 0.7))), m = S.k.weak ? 3 : 6, q = S.k.R() * 9; S.sheet(mat, n, m, (s, t) => { const v = (0.5 - t) * 2, u = s * L, k = Math.min(1, u / 0.15, (L - u) / 0.15) * (0.8 + 0.2 * Math.sin(u * 2.3 + q) + 0.12 * Math.sin(u * 6.1 + q * 2)); return [a[0] + dx * u - dz * v * w / 2, a[1] + (b[1] - a[1]) * s + h * k * Math.sqrt(Math.max(0, 1 - v * v)) - Math.abs(v) ** 3 * w * 0.12, a[2] + dz * u + dx * v * w / 2, u, v * w / 2]; }); return S;
}
/** Icicles along an edge from a to b. */
export function icicles(S, a, b, n, len = 0.35, mat = 'ice') { const R = S.k.R; for (let i = 0; i < n; i++) { const t = (i + 0.2 + R() * 0.6) / n, l = len * (0.25 + R() * R() * 1.1), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; S.rod(mat, [x, y + 0.01, z], [x + (R() - 0.5) * 0.02, y - l, z], 0.012 + l * 0.035, 0.002, { seg: S.k.weak ? 4 : 5, caps: 0, dye: '#ffffff' }); } return S; }

/** Falling snow around you. lamps: [[x, y, z]…] where it shines as it drifts through the light. */
export function snowfall(W, n, col = '0.93, 0.95, 1.0', speed = 1, lamps = []) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), R = seeded(9); for (let i = 0; i < n * 3; i++) p[i] = R(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const N = Math.min(12, lamps.length), U = { uT: SNOW_T, uCam: { value: new THREE.Vector3() }, uPx: { value: 400 }, uL: { value: Array.from({ length: Math.max(1, N) }, (_, i) => new THREE.Vector3(...(lamps[i] || [0, -99, 0]))) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uPx; uniform vec3 uCam, uL[${Math.max(1, N)}]; varying float vA; varying vec3 vC;
      void main(){ vec3 B = vec3(44.0, 26.0, 44.0), r = position; vec3 q = r * B + vec3(sin(uT * 0.7 + r.y * 40.0) * 0.6 + uT * 0.6, -uT * (0.9 + r.x * 0.7) * ${speed.toFixed(3)}, cos(uT * 0.5 + r.x * 30.0) * 0.6);
        q = mod(q - uCam + B * 0.5, B) - B * 0.5 + uCam; vec4 mv = viewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv; float d = -mv.z, near = clamp(1.6 / max(d, 0.1), 0.0, 1.0);
        gl_PointSize = clamp((0.02 + r.z * 0.028) * uPx / max(d, 0.1), 1.0, 22.0); vA = smoothstep(0.3, 1.5, d) * (1.0 - smoothstep(14.0, 21.0, d)) * (1.0 - 0.45 * near); float l = 0.0; for (int i = 0; i < ${Math.max(1, N)}; i++) { vec3 e = q - uL[i]; float w = dot(e, e); l += (e.y < 0.3 ? 1.0 : 0.3) / (1.0 + w * 0.35); } vC = vec3(${col}) + vec3(1.6, 0.9, 0.42) * min(l * 2.2, 1.6); vA *= ${N ? '(0.62 + min(l * 1.6, 0.6))' : '1.0'}; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c)) * vA * 0.85; if (a < 0.01) discard; gl_FragColor = vec4(vC, a); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 3; o.userData.snowU = U; o.userData.moves = true; W.put(o); return o;
}
const _s = new THREE.Vector2();
/** Once per picture. */
export function snowStep(fall, W, dt) { SNOW_T.value += dt * (game.timeScale ?? 1); const U = fall?.userData.snowU; if (U) { U.uCam.value.copy(game.camera.position); U.uPx.value = W.renderer.getDrawingBufferSize(_s).y * 0.9; } }

/** A soft glow round lamps, always turned towards you. list: [[x, y, z, size]…] */
export function halos(W, list, col = [1, 0.62, 0.3], power = 0.5) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(q => [q[0], q[1], q[2], q[3] ?? 2.2])), 4)); g.instanceCount = list.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color().setRGB(...col) }, uP: { value: power } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aAt; varying vec2 vQ; varying float vD; void main(){ vec4 p = viewMatrix * vec4(aAt.xyz, 1.0); vD = -p.z; p.xy += position.xy * aAt.w; p.z += min(0.4, vD * 0.3); vQ = position.xy; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 uC; uniform float uP; varying vec2 vQ; varying float vD; void main(){ float r = length(vQ); if (r > 1.0) discard; float a = (exp(-r * r * 5.0) * 0.4 + exp(-r * r * 60.0) * 1.2) * (1.0 - r) * uP * smoothstep(0.5, 3.0, vD) * (1.0 - 0.6 * smoothstep(20.0, 110.0, vD)); gl_FragColor = vec4(uC * a, a); }' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 4; o.userData.moves = true; W.put(o); return o;
}
