// The air and the light, shared by everything that is drawn: how much sky each spot can see, light bouncing off the ground,
// shadows that reach to the horizon, drifting cloud shadows, and fog that lies low and glows towards the sun.
import { THREE, game, clamp } from './core.js';
import { GROUP } from './physics.js';

const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** One set of numbers, handed to every material there is. */
export const air = {
  gFogA: { value: V4(0, 0.2, 0, 1) },            // ground fog: how thick, how fast it thins out upwards, where it lies, the most it may hide
  gFogB: { value: V4(0.002, 20, 0.6, 6) },       // haze: per metre, from where, how much it glows towards the sun, how tightly
  gFogC: { value: new THREE.Color('#ccd') }, gFogS: { value: new THREE.Color('#fff') }, gSunD: { value: V3(0, 1, 0) },
  gVol: { value: null }, gVolA: { value: V3() }, gVolB: { value: V3(1, 1, 1) }, gVolK: { value: V4(0, 0.4, 0, 0) }, gBounce: { value: new THREE.Color(0, 0, 0) },
  gFar: { value: null }, gFarM: { value: new THREE.Matrix4() }, gFarK: { value: V4() },
  gTop: { value: null }, gTopM: { value: new THREE.Matrix4() }, gTopK: { value: V4() },   // the map from straight above: where snow can lie
  gCloud: { value: V4(0.012, 0, 0, 0) },
  gFlare: { value: new THREE.Color(0, 0, 0) }, gFlareP: { value: V3(0, 40, 0) },         // a flare in the night sky: its light falls where the sky can be seen
  gLamp: { value: null }, gLampC: { value: V3() },   // lamps that always burn: worked out once for the whole map
};

const C = THREE.ShaderChunk, swap = (chunk, a, b) => { if (!C[chunk].includes(a)) { console.warn('light: ' + chunk + ' has changed'); return; } C[chunk] = C[chunk].replace(a, b); };
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogW = mvPosition.xyz * mat3(viewMatrix) + cameraPosition;\n#endif';
/** The colour of far-off air in a direction, and how much of it lies between you and a place. Used by the sky as well, so the two meet without a line. */
export const FOG_GLSL = `
  uniform vec4 gFogA, gFogB; uniform vec3 gFogC, gFogS, gSunD;
  vec3 gFogCol(vec3 d){ float s = pow(clamp(dot(d, gSunD) * 0.5 + 0.5, 0.0, 1.0), gFogB.w); return mix(gFogC, gFogS, s * gFogB.z); }
  float gFogAmt(vec3 v, float l){ float t = gFogA.y * v.y, a = gFogA.x * exp(-gFogA.y * (cameraPosition.y - gFogA.z)); a *= abs(t) > 0.001 ? (1.0 - exp(-t)) / t : 1.0; return min(1.0 - exp(-(min(a, 0.6) * l + max(0.0, l - gFogB.y) * gFogB.x)), gFogA.w); }`;
C.fog_pars_fragment = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;' + FOG_GLSL + '\n#endif';
C.fog_fragment = `#ifdef USE_FOG
  { vec3 fv = vFogW - cameraPosition; float fl = max(length(fv), 0.001); vec3 fc = gFogCol(fv / fl);
    #ifdef TONE_MAPPING
      fc = toneMapping(fc);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fc, 1.0)).rgb, gFogAmt(fv, fl)); }
#endif`;
C.lights_pars_begin += `
  uniform highp sampler3D gVol, gLamp; uniform vec3 gVolA, gVolB, gBounce, gLampC, gFlare, gFlareP; uniform vec4 gVolK, gCloud;
  vec3 gWorld(vec3 p){ return p * mat3(viewMatrix) + cameraPosition; }
  float airH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float airN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(airH(i), airH(i + vec2(1.0, 0.0)), f.x), mix(airH(i + vec2(0.0, 1.0)), airH(i + 1.0), f.x), f.y); }
  float gSkyDim(vec3 w){ if (gCloud.y <= 0.0) return 1.0; vec2 p = w.xz * gCloud.x + gCloud.zw; float n = airN(p) * 0.6 + airN(p * 2.7 + 7.0) * 0.28 + airN(p * 6.1) * 0.12; return 1.0 - gCloud.y * smoothstep(0.42, 0.66, n); }`;
// the sun: sharp shadows close by, the big picture of the whole map further out, clouds passing over
{ const k = 'lights_fragment_begin', s = C[k], a = s.indexOf('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap'), b = s.indexOf(': 1.0;', a);
  const call = 'RE_Direct( directLight', c = s.indexOf(call, b), end = s.indexOf(';', c) + 1, p = s.indexOf(call, s.indexOf('getPointLightInfo( pointLight, geometryPosition, directLight )')), from = 'getDirectionalLightInfo( directionalLight, directLight );', d = s.indexOf(from) + from.length;
  // what is turned away from the sun, in shadow, or too far from a lamp needs no sums. gThru: light also comes through from behind
  if (a > 0 && c > 0 && p > 0 && p < d && d < a && d > from.length) C[k] = s.slice(0, p) + 'if ( directLight.visible ) ' + s.slice(p, d) + ` {
    #if defined( gThru ) || defined( USE_CLEARCOAT )
      bool gLit = true;
    #else
      bool gLit = dot( geometryNormal, directLight.direction ) > 0.0;
    #endif
    ` + s.slice(d, a) + `if (directLight.visible && receiveShadow && gLit) { vec3 gW = gWorld(geometryPosition); vec3 gQ = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w; vec2 gE = min(gQ.xy, 1.0 - gQ.xy); float gK = smoothstep(0.0, 0.07, min(gE.x, gE.y)), gS = 1.0;
      if (gK > 0.0) gS = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
      if (gK < 1.0 && gFarK.x > 0.0) { vec4 q = gFarM * vec4(gW, 1.0); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { float r = gFarK.y, z = q.z - gFarK.z; gS = mix((texture(gFar, vec3(q.xy, z)) * 2.0 + texture(gFar, vec3(q.xy + vec2(r, 0.0), z)) + texture(gFar, vec3(q.xy - vec2(r, 0.0), z)) + texture(gFar, vec3(q.xy + vec2(0.0, r), z)) + texture(gFar, vec3(q.xy - vec2(0.0, r), z))) / 6.0, gS, gK); } } else if (gFarK.x <= 0.0) gS = mix(1.0, gS, gK);
      directLight.color *= gS * gSkyDim(gW); }` + s.slice(b + 6, c) + 'if ( gLit && directLight.color != vec3( 0.0 ) ) ' + s.slice(c, end) + ' }' + s.slice(end);
  else console.warn('light: ' + k + ' has changed'); }
swap('shadowmap_pars_fragment', '#if NUM_DIR_LIGHT_SHADOWS > 0', '#if NUM_DIR_LIGHT_SHADOWS > 0\n uniform sampler2DShadow gFar; uniform mat4 gFarM; uniform vec4 gFarK;');
// light from the sky: less of it in trenches, under roofs and between walls, and it comes from where the opening is
C.lights_fragment_maps += `
#if defined( RE_IndirectDiffuse )
  float gOpen = 1.0;
  if (gVolK.x > 0.0) { vec3 gn = normalize(geometryNormal * mat3(viewMatrix)), gp = gWorld(geometryPosition); vec4 gv = texture(gVol, (gp + gn * gVolK.y - gVolA) * gVolB); float ga = gv.b; vec3 gb = vec3(gv.r * 2.0 - 1.0, 0.0, gv.g * 2.0 - 1.0); float gm = ga * (1.0 - 0.5 * ga); gb.y = sqrt(max(0.0, gm * gm - dot(gb.xz, gb.xz)));
    gOpen = mix(1.0, clamp((0.5 * ga + dot(gn, gb) + 0.05) / (0.55 + 0.5 * gn.y), 0.0, 1.0), gVolK.x); irradiance = irradiance * gOpen + gBounce * gv.a * (1.0 - 0.35 * gn.y) * gVolK.x;
    if (gFlare.r > 0.0) { vec3 fd = gFlareP - gp; float fl = length(fd); irradiance += gFlare * gOpen * (0.16 + max(0.0, dot(gn, fd / fl))) * min(1.0, 900.0 / (fl * fl + 120.0)); }
    #if defined( RE_IndirectSpecular )
      vec3 gr = normalize(reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix)); float gl = length(gb), gw = 0.14 + material.roughness * 0.4, gs = smoothstep(0.0, 2.0 * gw, dot(gr, gl > 0.02 ? gb / gl : vec3(0.0, 1.0, 0.0)) - (1.0 - ga) + 1.7 * gw), gq = clamp((0.5 * ga + dot(gr, gb) + 0.03) / (0.53 + 0.5 * max(gr.y, -0.5)), 0.0, 1.0); radiance *= mix(1.0, mix(gs, gq, smoothstep(0.1, 0.7, material.roughness)), gVolK.x * 0.96);
    #endif
    if (gLampC.r > 0.0) { vec4 lq = texture(gLamp, (gp + gn * gVolK.y * 1.2 - gVolA) * gVolB); vec3 ld = vec3(lq.r, lq.a, lq.g) * 2.0 - 1.0; float lb = lq.b * lq.b; irradiance += gLampC * lb * (max(0.0, dot(gn, ld)) + 0.3 * max(0.0, 1.0 - length(ld)) + 0.03);
    #if defined( STANDARD )
      if (gVolK.z > 0.0 && lb > 0.0005) { vec3 lv = normalize(mat3(viewMatrix) * ld); float ln = dot(geometryNormal, lv); if (ln > 0.0) reflectedLight.directSpecular += gLampC * lb * ln * gVolK.z * BRDF_GGX( lv, geometryViewDir, geometryNormal, material ); }     // at night lamps shine back from wet streets
    #endif
    }
  }
#endif`;
// every material gets the shared numbers, whatever else it does to its shader
{ const give = function (s) { if (!s.uniforms || (this?.isShaderMaterial && !/lights_pars|fog_pars|gFog|gVol/.test(s.fragmentShader + s.vertexShader))) return; for (const k in air) s.uniforms[k] ??= air[k]; };
  Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', { configurable: true, get() { return this._obc || give; }, set(f) { if (f.gives) { this._obc = f; return; } const g = function (s, r) { f.call(this, s, r); give.call(this, s); }; g.gives = true; g.toString = () => f.toString(); this._obc = g; } }); }

/** Shadows of the whole map in one picture, made once when the map is ready. key: which of the shared numbers it fills (gFar: from the sun, gTop: from above). */
export class FarShadow {
  constructor(renderer, key = 'gFar') { this.r = renderer; this.size = 0; this.k = key; }
  draw(group, dir, half, top, size) {
    const id = this.k; air[id + 'K'].value.x = 0; if (!size) return; if (this.L && this.size !== size) { this.L.shadow.map?.dispose(); this.L.shadow.map = null; }
    const L = this.L ||= new THREE.DirectionalLight('#fff', 1), S = L.shadow, c = S.camera, R = half * 1.24; this.size = size; L.castShadow = true; S.mapSize.set(size, size); S.bias = 0; S.normalBias = 0; S.autoUpdate = true; S.needsUpdate = true; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 420; c.updateProjectionMatrix();
    L.target.position.set(0, top * 0.3, 0); L.position.copy(L.target.position).addScaledVector(dir, 200); L.updateMatrixWorld(true); L.target.updateMatrixWorld(true); group.updateMatrixWorld(true);
    const off = [], both = new Map(); group.traverse(o => { if (o.userData.moves && o.visible) { o.visible = false; off.push(o); } else if (id === 'gTop' && o.isMesh) for (const m of [o.material].flat()) if (!both.has(m)) { both.set(m, m.shadowSide); m.shadowSide = THREE.DoubleSide; } });   // birds and bells would leave their shadow behind
    const M = this.r.shadowMap, was = M.needsUpdate, eye = this.eye ||= new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), old = this.r.getRenderTarget(); eye.layers.enableAll();
    if (!this.room) { this.room = new THREE.Scene(); const m = this.dot = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.frustumCulled = false; this.room.add(m); this.tiny = new THREE.WebGLRenderTarget(1, 1); }
    this.dot.onBeforeRender = () => { M.needsUpdate = true; M.render([L], group, eye); }; M.needsUpdate = false; this.r.setRenderTarget(this.tiny); this.r.render(this.room, eye); this.r.setRenderTarget(old); M.needsUpdate = was; for (const o of off) o.visible = true; for (const [m, v] of both) m.shadowSide = v;
    const t = S.map?.depthTexture || S.map?.texture; if (!t) return; air[id].value = t; air[id + 'M'].value.copy(S.matrix); air[id + 'K'].value.set(1, 0.9 / size, id === 'gTop' ? 0.0005 : 0.0011, 0);
  }
  lost() { if (this.L) { this.L.shadow.map?.dispose(); this.L.shadow.map = null; } air[this.k].value = null; air[this.k + 'K'].value.x = 0; }
}

// ---------------------------------------------------------------- how much sky each spot sees
const DIRS = (() => { // directions along the cells, so marching is only adding numbers: [the steps that repeat, unit direction, share of the sphere]
  const L = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) L.push([[[x, y, z]], [x, y, z]]);
  for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) L.push([[[Math.sign(a), 1, Math.sign(b)], [Math.sign(a), 0, Math.sign(b)]], [a, 1, b]], [[[Math.sign(a), 1, Math.sign(b)], [0, 1, 0]], [a / 2, 2, b / 2]]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) L.push([[[a, 1, b], [a, 0, 0]], [2 * a, 1, b]], [[[a, 1, b], [0, 0, b]], [a, 1, 2 * b]], [[[a, 1, b], [a, 0, b]], [2 * a, 1, 2 * b]]);
  for (const d of L) { const l = Math.hypot(...d[1]); d[1] = d[1].map(v => v / l); d[2] = 0; } const N = 20000; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963, x = Math.cos(a) * r, z = Math.sin(a) * r; let b = 0, m = -2; L.forEach((d, k) => { const q = d[1][0] * x + d[1][1] * y + d[1][2] * z; if (q > m) { m = q; b = k; } }); L[b][2] += 1 / N; } return L; })();

/** Cut the map into small cubes, find out which are solid, and work out for the empty ones how much sky they see, from which side, and how much light comes back from what is around them.
    V: { cell, y0, y1 }, light: { dir, sun, sky, back } , soft: [x, y, z, r, h, how thick] things that dim the light without being solid (tree tops). */
export async function seeSky(phys, half, V, light, soft = [], breathe = () => {}) {
  const c = V.cell, m = 3, A = -(half + m), nx = Math.ceil(2 * (half + m) / c), ny = Math.ceil((V.y1 - V.y0) / c), nz = nx, sx = 1, sy = nx, sz = nx * ny, n = nx * ny * nz, occ = new Uint8Array(n), RP = phys._ray, W = phys.world, F = GROUP.staticOnly; let t0 = performance.now();
  const rest = async () => { if (performance.now() - t0 > 40) { await breathe(); t0 = performance.now(); } };
  const sweep = (ox, oy, oz, dx, dy, dz, len, mark) => { let t = 0; for (let k = 0; k < 60; k++) { RP.origin.x = ox + dx * t; RP.origin.y = oy + dy * t; RP.origin.z = oz + dz * t; RP.dir.x = dx; RP.dir.y = dy; RP.dir.z = dz; const h = W.castRayAndGetNormal(RP, len - t, false, undefined, F); if (!h) return; const at = t + h.timeOfImpact, inn = h.normal.x * dx + h.normal.y * dy + h.normal.z * dz < 0; mark(at, inn); t = at + 0.03; } };
  const put = (x, y, z) => { const i = Math.floor((x - A) / c), j = Math.floor((y - V.y0) / c), k = Math.floor((z - A) / c); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) occ[i + j * sy + k * sz] = 255; };
  const top = V.y1 + 30, deep = top - V.y0 + 1;
  for (let k = 0; k < nz; k++) { for (let i = 0; i < nx; i++) { const x = A + (i + 0.5) * c, z = A + (k + 0.5) * c; let low = null, from = null; sweep(x, top, z, 0, -1, 0, deep, (t, inn) => { const y = top - t; put(x, inn ? y - 0.04 : y + 0.04, z); if (inn) from = y; else if (from !== null) { for (let j = Math.max(0, Math.floor((y - V.y0) / c + 0.5)); j < ny && V.y0 + (j + 0.5) * c < from; j++) occ[i + j * sy + k * sz] = 255; from = null; } low = y; });
      const e = low === null ? -Infinity : Math.floor((low - V.y0) / c - 0.5); for (let j = 0; j <= e && j < ny; j++) occ[i + j * sy + k * sz] = 255; } await rest(); }     // under the lowest thing found there is only earth
  for (let j = 0; j < ny; j++) { const y = V.y0 + (j + 0.5) * c; for (let k = 0; k < nz; k++) { const z = A + (k + 0.5) * c; sweep(A - 1, y, z, 1, 0, 0, 2 * (half + m) + 2, (t, inn) => put(A - 1 + t + (inn ? 0.04 : -0.04), y, z)); sweep(z, y, A - 1, 0, 0, 1, 2 * (half + m) + 2, (t, inn) => put(z, y, A - 1 + t + (inn ? 0.04 : -0.04))); } await rest(); }
  for (const [x, y, z, r, h, thick] of soft) { const i0 = Math.max(0, Math.floor((x - r - A) / c)), i1 = Math.min(nx - 1, Math.floor((x + r - A) / c)), k0 = Math.max(0, Math.floor((z - r - A) / c)), k1 = Math.min(nz - 1, Math.floor((z + r - A) / c)), j0 = Math.max(0, Math.floor((y - V.y0) / c)), j1 = Math.min(ny - 1, Math.floor((y + h - V.y0) / c)); for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = Math.hypot((A + (i + 0.5) * c - x) / r, (V.y0 + (j + 0.5) * c - y - h / 2) / (h / 2), (A + (k + 0.5) * c - z) / r); if (q < 1) { const o = i + j * sy + k * sz; if (occ[o] < 250) occ[o] = Math.min(249, occ[o] + 255 * (1 - Math.exp(-thick * c * (1 - q * q)))); } } }
  // the sun: march straight at it
  const sun = new Float32Array(n), d = light.dir, st = c * 0.9, far = Math.min(160, Math.ceil((V.y1 - V.y0) / Math.max(0.08, d.y) / st)); const free = new Float32Array(256); for (let i = 0; i < 256; i++) free[i] = i >= 250 ? 0 : 1 - i / 255;
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * sy + k * sz; if (occ[o] >= 250) continue; let x = i + 0.5, y = j + 0.5, z = k + 0.5, T = 1; const ux = d.x * 0.9, uy = d.y * 0.9, uz = d.z * 0.9; for (let s = 0; s < far; s++) { x += ux; y += uy; z += uz; if (y >= ny || x < 0 || z < 0 || x >= nx || z >= nz) break; const q = (x | 0) + (y | 0) * sy + (z | 0) * sz; if (q !== o) { T *= free[occ[q]]; if (T < 0.03) { T = 0; break; } } } sun[o] = T; } await rest(); }
  const a = new Float32Array(n), bx = new Float32Array(n), bz = new Float32Array(n), g = new Float32Array(n), reach = Math.ceil(26 / c), D = DIRS.map(([p, u, w]) => ({ p, u, w, o: p.map(q => q[0] + q[1] * sy + q[2] * sz) }));
  const march = (i, j, k, q) => { let x = i, y = j, z = k, o = i + j * sy + k * sz, T = 1; const P = q.p, O = q.o, L = P.length; for (let s = 0; s < reach; s++) { const e = s % L, v = P[e]; x += v[0]; y += v[1]; z += v[2]; if (y >= ny || x < 0 || z < 0 || x >= nx || z >= nz) return T; if (y < 0) return 0; const was = o; o += O[e]; const f = occ[o]; if (f) { T *= free[f]; if (T < 0.04) { hitAt = was; return 0; } } } return T; }; let hitAt = -1;
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * sy + k * sz; if (occ[o] >= 250) continue; let s = 0, X = 0, Z = 0; for (const q of D) { const uy = q.u[1]; if (uy < -0.01) continue; const w = q.w * 2 * (uy < 0.01 ? 0.5 : 1), T = march(i, j, k, q); s += T * w; X += T * w * q.u[0]; Z += T * w * q.u[2]; } a[o] = Math.min(1, s); bx[o] = X; bz[o] = Z; } await rest(); }
  const back = D.filter((q, i) => i < 26), E = light.back ?? 0.3, wS = back.reduce((s, q) => s + q.w, 0), shade = [];
  for (let k = 0; k < nz; k++) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * sy + k * sz; if (occ[o] >= 250) continue; let s = 0; const dim = a[o] < 0.5, H = dim ? new Int32Array(back.length) : null; for (let e = 0; e < back.length; e++) { const q = back[e]; hitAt = -1; if (march(i, j, k, q) === 0 && hitAt >= 0) { s += q.w * (light.sun * sun[hitAt] + light.sky * a[hitAt]); if (dim) H[e] = hitAt + 1; } } g[o] = s / wS * E; if (dim) shade.push(o, H); } await rest(); }
  // in rooms and narrow places the light goes on from wall to wall
  if (shade.length) { const first = g.slice(); for (let turn = 0; turn < 3; turn++) { const now = new Float32Array(shade.length / 2); for (let e = 0; e < shade.length; e += 2) { const H = shade[e + 1]; let s = 0; for (let v = 0; v < H.length; v++) if (H[v]) s += back[v].w * g[H[v] - 1]; now[e / 2] = first[shade[e]] + s / wS * 0.62; } for (let e = 0; e < now.length; e++) g[shade[e * 2]] = now[e]; await rest(); } }
  // solid cubes take over the light of the empty ones next to them, so nothing dark leaks onto the faces of walls
  const F4 = [a, bx, bz, g], done = new Uint8Array(n); for (let o = 0; o < n; o++) done[o] = occ[o] >= 250 ? 0 : 1;
  for (let turn = 0; turn < 2; turn++) { const next = []; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * sy + k * sz; if (done[o]) continue; let w = 0; const s = [0, 0, 0, 0]; for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const I = i + x, J = j + y, K = k + z; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue; const q = I + J * sy + K * sz; if (done[q] !== 1) continue; const v = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z)); w += v; for (let e = 0; e < 4; e++) s[e] += F4[e][q] * v; } if (w) next.push(o, s[0] / w, s[1] / w, s[2] / w, s[3] / w); } for (let e = 0; e < next.length; e += 5) { const o = next[e]; for (let v = 0; v < 4; v++) F4[v][o] = next[e + 1 + v]; done[o] = 1; } await rest(); }
  const out = new Uint8Array(n * 4); for (let o = 0; o < n; o++) { out[o * 4] = clamp(Math.round((bx[o] * 0.5 + 0.5) * 255), 0, 255); out[o * 4 + 1] = clamp(Math.round((bz[o] * 0.5 + 0.5) * 255), 0, 255); out[o * 4 + 2] = Math.round(clamp(a[o], 0, 1) * 255); out[o * 4 + 3] = Math.round(clamp(g[o], 0, 1) * 255); }
  return { data: out, occ, nx, ny, nz, min: [A, V.y0, A], size: [nx * c, ny * c, nz * c], cell: c };
}
/** Hand the result to the materials. */
export function useSky(r) {
  air.gVol.value?.dispose(); air.gVol.value = null; air.gVolK.value.x = 0; if (!r) return; const t = new THREE.Data3DTexture(r.data, r.nx, r.ny, r.nz); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 4; t.needsUpdate = true;
  air.gVol.value = t; air.gVolA.value.set(...r.min); air.gVolB.value.set(1 / r.size[0], 1 / r.size[1], 1 / r.size[2]); air.gVolK.value.set(1, r.cell * 0.7, air.gVolK.value.z, 0);
}
/** The light of lamps that always burn, worked out once for every small cube of the map: how bright it is there, and where it comes from. lamps: [{x, y, z, power, range}], all of one colour. keep: lamps can go out later. */
export function useLamps(r, lamps, color, keep = false) {
  air.gLamp.value?.dispose(); air.gLamp.value = null; air.gLampC.value.set(0, 0, 0); grid = null; if (!r || !lamps.length) return; const { nx, ny, nz, cell: c, min: A, occ } = r, n = nx * ny * nz;
  const G = { nx, ny, nz, c, A, occ, F: [0, 1, 2, 3].map(() => new Float32Array(n)), M: lamps.reduce((m, l) => Math.max(m, l.power / 5), 0), out: new Uint8Array(n * 4) }; for (const l of lamps) spread(G, l, 1); settle(G, [0, 0, 0], [nx - 1, ny - 1, nz - 1]); if (!keep) G.F = null;
  const t = G.t = new THREE.Data3DTexture(G.out, nx, ny, nz); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 4; t.needsUpdate = true; air.gLamp.value = t; const C = new THREE.Color(color); air.gLampC.value.set(C.r, C.g, C.b).multiplyScalar(G.M); grid = G;
}
let grid = null;
/** Add the light of one lamp to every cube it reaches, or take it away again. Gives back the corners of that part of the map. */
function spread(G, l, sign) {
  const { nx, ny, nz, c, A, occ, F } = G, sz = nx * ny, R = l.range, p = l.power * sign, g = [l.x - A[0], l.y - A[1], l.z - A[2]].map(v => v / c), q = R / c, lo = g.map(v => Math.max(0, Math.floor(v - q))), hi = g.map((v, i) => Math.min([nx, ny, nz][i] - 1, Math.floor(v + q)));
  for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) { const o = i + j * nx + k * sz; if (occ[o] >= 250) continue; const dx = g[0] - i - 0.5, dy = g[1] - j - 0.5, dz = g[2] - k - 0.5, e = Math.hypot(dx, dy, dz), d = e * c; if (d > R) continue;
    let T = 1; const m = Math.ceil(e / 0.8); for (let s = 1; s < m; s++) { const t = s / m; if (e * (1 - t) < 1.3) break; const b = Math.floor(i + 0.5 + dx * t) + Math.floor(j + 0.5 + dy * t) * nx + Math.floor(k + 0.5 + dz * t) * sz; if (b === o) continue; const f = occ[b]; if (f) { T *= f >= 250 ? 0 : 1 - f / 255; if (T < 0.03) { T = 0; break; } } }
    if (!T) continue; const w = T * p * (1 - (d / R) ** 4) ** 2 / (d * d + 0.6), u = 1 / Math.max(e, 0.001); F[0][o] += w * dx * u; F[1][o] += w * dz * u; F[2][o] += w; F[3][o] += w * dy * u; }
  return [lo, hi];
}
/** Write the sums into the picture the graphics card reads, for one part of the map. Solid cubes take the light of the empty ones next to them. */
function settle(G, lo, hi) {
  const { nx, ny, nz, occ, F, M, out } = G, sz = nx * ny, S = [0, 0, 0, 0], put = o => { const w = Math.max(0, S[2]), b = Math.sqrt(Math.min(1, w / M)), u = w > 1e-5 ? 1 / w : 0; out[o * 4] = 127.5 + 127.5 * clamp(S[0] * u, -1, 1); out[o * 4 + 1] = 127.5 + 127.5 * clamp(S[1] * u, -1, 1); out[o * 4 + 2] = b * 255; out[o * 4 + 3] = 127.5 + 127.5 * clamp(S[3] * u, -1, 1); };
  for (let k = lo[2]; k <= hi[2]; k++) for (let j = lo[1]; j <= hi[1]; j++) for (let i = lo[0]; i <= hi[0]; i++) { const o = i + j * nx + k * sz; if (occ[o] < 250) { for (let e = 0; e < 4; e++) S[e] = F[e][o]; put(o); continue; }
    let w = 0; S.fill(0); for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const I = i + x, J = j + y, K = k + z; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue; const b = I + J * nx + K * sz; if (occ[b] >= 250) continue; const v = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z)); w += v; for (let e = 0; e < 4; e++) S[e] += F[e][b] * v; } if (w) for (let e = 0; e < 4; e++) S[e] /= w; put(o); }
}
/** One lamp goes out (or comes back). */
export function lampOut(l, back = false) { const G = grid; if (!G?.F) return false; const [lo, hi] = spread(G, l, back ? 1 : -1), N = [G.nx, G.ny, G.nz]; settle(G, lo.map(v => Math.max(0, v - 1)), hi.map((v, i) => Math.min(N[i] - 1, v + 1))); G.t.needsUpdate = true; return true; }
/** How much lamp light there is at a place (0 if there are no lamps that always burn). */
export function lampAt(x, y, z) { if (!grid) return 0; const { out, nx, ny, nz, c, A, M } = grid, i = Math.floor((x - A[0]) / c), j = Math.floor((y - A[1]) / c), k = Math.floor((z - A[2]) / c); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0; const b = out[(i + j * nx + k * nx * ny) * 4 + 2] / 255; return b * b * M; }
/** How open to the sky a place is, 0 to 1 (for sounds, rain and the like). */
export function openAt(r, x, y, z) { if (!r) return 1; const c = r.cell, i = clamp(Math.floor((x - r.min[0]) / c), 0, r.nx - 1), j = clamp(Math.floor((y - r.min[1]) / c), 0, r.ny - 1), k = clamp(Math.floor((z - r.min[2]) / c), 0, r.nz - 1); return r.data[(i + j * r.nx + k * r.nx * r.ny) * 4 + 2] / 255; }
void game;
