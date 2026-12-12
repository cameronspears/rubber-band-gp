// Runs inside the game page for tools/light-bench.mjs. Freezes the game, then for each shot renders the frame twice
// through the game's own finishing pass (glare, exposure, tone curve): once lit by the game, once lit by a path
// tracer (three-gpu-pathtracer, WebGPU) given the same geometry, sun and sky. Every surface is one plain colour per
// material in both (LIGHT.flat), so the only difference left is how light gets around: shadows, occlusion, bounce.
// Surfaces the bench can't reproduce exactly (see of(): unlit, see-through, cut-out) are hidden in both.
(async () => {
  const LB = window.LB = {};
  const { T, WebGPUPathTracer } = await import('/__lb/pt.js');

  // Freeze: no more game frames, no drifting clouds, no cloud shadows (the reference has none), full resolution.
  window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 120));
  if (SKYV.job) skyTick(Infinity); SKYV.u.uSkyFade.value = 1;   // finish a sky bake still spread over frames
  bakeClouds(); bakeClouds = () => {};
  { const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(CLOUD.rt); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); }
  gov.min = gov.max = gov.pr = 1; resize();
  post.blur = false; post.dof = 0; post.mat.uniforms.sharp.value = 0;
  const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;

  // Which meshes take part; each material's one colour is the game's albedoOf (colour times texture average, linear).
  const ok = m => m && m.userData.flat && m.isMeshStandardMaterial && !m.transparent && !(m.alphaTest > 0) && !m.alphaMap && m.visible;
  const unlit = m => m && m.isMeshBasicMaterial && !m.transparent && !(m.alphaTest > 0) && !m.map && !m.alphaMap && m.visible;   // flat colour, no light: the reference draws it as self-lit
  const of = o => (Array.isArray(o.material) ? o.material : [o.material]).every(m => ok(m) || unlit(m));
  const meshes = [], hidden = [], skipped = {};
  scene.traverseVisible(o => { if (!o.isMesh || o.isSky || !o.layers.test(cam.layers)) return;
    if (of(o)) meshes.push(o); else { hidden.push(o); const m = Array.isArray(o.material) ? o.material[0] : o.material, k = (m && (m.name || m.type)) + (o.isInstancedMesh ? ' x' + o.count : ''); skipped[k] = (skipped[k] || 0) + 1; } });
  const mats = new Set(); meshes.forEach(o => (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m)));
  for (const m of mats) if (!unlit(m)) m.userData.flat.value.set(...albedoOf(m), m.roughness);   // the game's own average colour
  const show = v => hidden.forEach(o => { o.visible = v; });

  // Same scene for the path tracer (three r187): geometry shared by reference, flat materials, world matrices baked.
  const ref = new T.Scene(), geos = new Map(), refMats = new Map();
  const attr = a => { if (!a.isInterleavedBufferAttribute) return new T.BufferAttribute(a.array, a.itemSize, a.normalized);
    const out = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent ? a.getComponent(i, k) : [a.getX, a.getY, a.getZ, a.getW][k].call(a, i);
    return new T.BufferAttribute(out, a.itemSize); };
  const geo = g => { if (geos.has(g)) return geos.get(g); const n = new T.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) if (g.attributes[k]) n.setAttribute(k, attr(g.attributes[k]));
    if (g.index) n.setIndex(new T.BufferAttribute(g.index.array, 1)); g.groups.forEach(q => n.addGroup(q.start, q.count, q.materialIndex));
    n.setDrawRange(g.drawRange.start, g.drawRange.count); geos.set(g, n); return n; };
  const mat = m => { if (refMats.has(m)) return refMats.get(m);
    if (unlit(m)) { const n = new T.MeshStandardMaterial({ color: 0x000000, emissive: new T.Color(m.color.r, m.color.g, m.color.b), roughness: 1, side: m.side }); refMats.set(m, n); return n; }
    const f = m.userData.flat.value;
    const n = new T.MeshStandardMaterial({ color: new T.Color(f.x, f.y, f.z), roughness: f.w, metalness: 0, side: m.side }); refMats.set(m, n); return n; };
  let tris = 0;
  for (const o of meshes) {
    const g = geo(o.geometry), mm = Array.isArray(o.material) ? o.material.map(mat) : mat(o.material);
    const n = o.isInstancedMesh ? new T.InstancedMesh(g, mm, o.count) : new T.Mesh(g, mm);
    if (o.isInstancedMesh) n.instanceMatrix.array.set(o.instanceMatrix.array.subarray(0, o.count * 16));
    n.matrixAutoUpdate = false; n.matrix.fromArray(o.matrixWorld.elements); ref.add(n);
    tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  }
  // Sun: three r147 (legacy lights) multiplies light intensity by pi, r187 doesn't.
  const sunL = new T.DirectionalLight(new T.Color(sun.color.r, sun.color.g, sun.color.b), sun.intensity);
  sunL.position.copy(SUN_DIR); ref.add(sunL, sunL.target);

  // Sky as an equirectangular image: the game's own sky shader, unwrapped. Background as drawn; lighting scaled by
  // the game's sky-fill dial (LIGHT.fill), the calibration the colour-chart tests set.
  const EW = 1024, EH = 512, skyRT = new THREE.WebGLRenderTarget(EW, EH, { type: THREE.FloatType, depthBuffer: false });
  { const cube = new THREE.WebGLCubeRenderTarget(512, { type: THREE.FloatType }), cc = new THREE.CubeCamera(1, 100000, cube), s = new THREE.Scene();
    s.add(sky.clone()); cc.update(renderer, s);   // the real sky mesh, seen from the origin, as the game's own reflections are made
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { tCube: { value: cube.texture } }, depthTest: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform samplerCube tCube; varying vec2 vUv; void main() { float ph = (vUv.x - .5) * 6.2831853, th = (vUv.y - .5) * 3.14159265;
        gl_FragColor = vec4(textureCube(tCube, vec3(cos(th) * cos(ph), sin(th), cos(th) * sin(ph))).rgb, 1.); }` }));
    const s2 = new THREE.Scene(); q.frustumCulled = false; s2.add(q);
    renderer.setRenderTarget(skyRT); renderer.render(s2, new THREE.OrthographicCamera()); renderer.setRenderTarget(null); cube.dispose(); }
  const skyPx = new Float32Array(EW * EH * 4); renderer.readRenderTargetPixels(skyRT, 0, 0, EW, EH, skyPx);
  const fill = LIGHT.fill.value, litPx = new Float32Array(skyPx.length);
  for (let i = 0; i < skyPx.length; i += 4) { for (let k = 0; k < 3; k++) { skyPx[i + k] = skyPx[i + k] >= 0 ? Math.min(skyPx[i + k], 40) : 0; litPx[i + k] = skyPx[i + k] * fill.getComponent(k); } skyPx[i + 3] = litPx[i + 3] = 1; }
  const eq = px => { const t = new T.DataTexture(px, EW, EH, T.RGBAFormat, T.FloatType); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace; t.needsUpdate = true; return t; };
  ref.background = eq(skyPx); ref.environment = eq(litPx);

  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const R = new T.WebGPURenderer({ canvas, antialias: false }); await R.init(); R.setPixelRatio(1); R.setSize(W, H, false);
  const rcam = new T.PerspectiveCamera();
  const pt = new WebGPUPathTracer(R); pt.dynamicLowRes = false; pt.renderDelay = 0; pt.fadeDuration = 0; pt.commonAttributes = ['normal']; pt.clampIndirect = 0; pt.filterGlossyFactor = 0.5; pt.maxBounces = 8;
  const syncCam = () => { rcam.fov = cam.fov; rcam.aspect = cam.aspect; rcam.near = cam.near; rcam.far = cam.far; rcam.position.copy(cam.position); rcam.quaternion.copy(cam.quaternion); rcam.updateProjectionMatrix(); rcam.updateMatrixWorld(true); };
  syncCam(); const t0 = performance.now(); pt.setScene(ref, rcam); const buildMs = performance.now() - t0;
  const rt = new T.RenderTarget(W, H, { type: T.FloatType, depthBuffer: false });   // each sample's result is drawn into it (linear)

  const readCanvas = () => { const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const png = px => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); return c.toDataURL('image/png').split(',')[1]; };

  LB._ = { pt, ref, R, rt, rcam, sunL, syncCam, skyPx, EW, EH };   // for poking at from DevTools (light-bench --eval)
  LB.info = { W, H, meshes: meshes.length, hidden: hidden.length, skipped, tris: Math.round(tris), buildMs: Math.round(buildMs), materials: mats.size };

  LB.shot = async ({ pos, look, fov = 60, shadowR = 95, spp = 256 }) => {
    cam.position.set(...pos); camLook.set(...look); cam.lookAt(camLook); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    aimSun(look[0], look[2], shadowR, 60, look[1]);
    LIGHT.flat.value = 1; show(false);
    post.taaReset = true; for (let k = 0; k < 32; k++) drawFrame();
    const game = readCanvas();
    // View-space normals for the per-surface breakdown (up / wall / down), then back to normal.
    // (autoClear does the clearing inside render: the reversed-depth wrapper flips the depth clear only there)
    const nrt = new THREE.WebGLRenderTarget(W, H), nm = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    scene.overrideMaterial = nm; sky.visible = false; renderer.setRenderTarget(nrt); renderer.setClearColor(0, 0); renderer.render(scene, cam);
    const npx = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(nrt, 0, 0, W, H, npx);
    scene.overrideMaterial = null; sky.visible = true; renderer.setClearColor(cc, ca); renderer.setRenderTarget(null); nrt.dispose(); nm.dispose();
    // Reference: path trace, then through the same finishing pass with alpha 1 (no screen-space occlusion on top).
    syncCam(); pt.updateCamera(); pt.maxSamples = spp; pt.reset();
    const s0 = performance.now(); let n = 0;
    R.setRenderTarget(rt);
    for (;;) { pt.renderSample(); if (++n % 8 === 0) { const c = await pt.getSampleCountsAsync(); if (c.min >= spp) break; } }
    const traceMs = performance.now() - s0;
    const f = await R.readRenderTargetPixelsAsync(rt, 0, 0, W, H);
    const half = new Uint16Array(W * H * 4), toH = THREE.DataUtils.toHalfFloat;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, d = ((H - 1 - y) * W + x) * 4;   // WebGPU rows run top-down, GL bottom-up
      for (let k = 0; k < 3; k++) half[d + k] = toH(Math.min(f[s + k], 6e4)); half[d + 3] = toH(1); }
    const tex = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    const U = post.mat.uniforms, keep = U.tColor.value; U.tColor.value = tex; renderer.setRenderTarget(null); post.quad.render(renderer);
    const refPx = readCanvas(); U.tColor.value = keep; tex.dispose();
    LIGHT.flat.value = 0; show(true);
    // Brightness error in stops, by which way the surface faces (world up = n.y).
    const inv = cam.matrixWorld.elements, lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    const lum = (p, i) => 0.2126 * lin(p[i]) + 0.7152 * lin(p[i + 1]) + 0.0722 * lin(p[i + 2]);
    const cls = { up: [], wall: [], down: [] }, err = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H * 4; i += 4) {
      if (npx[i + 3] === 0) { err.set([40, 40, 40, 255], i); continue; }   // sky
      const vx = npx[i] / 127.5 - 1, vy = npx[i + 1] / 127.5 - 1, vz = npx[i + 2] / 127.5 - 1, ny = inv[1] * vx + inv[5] * vy + inv[9] * vz;
      const e = Math.log2((lum(game, i) + 1e-4) / (lum(refPx, i) + 1e-4));
      (ny > 0.5 ? cls.up : ny < -0.5 ? cls.down : cls.wall).push(e);
      const t = Math.max(-1, Math.min(1, e / 2));   // +-2 stops full scale: red = game too bright, blue = too dark
      err.set(t > 0 ? [255, 255 * (1 - t), 255 * (1 - t), 255] : [255 * (1 + t), 255 * (1 + t), 255, 255], i);
    }
    const stat = a => { if (a.length < W * H * 0.005) return null; a.sort((x, y) => x - y);
      return { share: a.length / (W * H), median: a[a.length >> 1], meanAbs: a.reduce((s, v) => s + Math.abs(v), 0) / a.length }; };
    return { game: png(game), ref: png(refPx), err: png(err), traceMs: Math.round(traceMs), stats: { up: stat(cls.up), wall: stat(cls.wall), down: stat(cls.down) } };
  };

  // Shots for this track: the chase view the race opened with, the road under a bridge, the bridge from the side,
  // an open straight, and an aerial.
  const Tk = track, M = Tk.M, w = i => ((i % M) + M) % M, roadY = i => Tk.E[w(i)] + ROAD_Y;
  const at = (i, side = 0, up = 0) => [Tk.X[w(i)] + Tk.NX[w(i)] * side, roadY(i) + up, Tk.Z[w(i)] + Tk.NZ[w(i)] * side];
  const back = Math.round(28 / Tk.ds), shots = [{ name: 'chase', pos: cam.position.toArray(), look: camLook.toArray() }];
  let under = -1, deck = -1;
  for (let i = 0; i < M && under < 0; i += 2) for (let j = 0; j < M; j += 2) if (Tk.E[j] > Tk.E[i] + 4 && Math.hypot(Tk.X[i] - Tk.X[j], Tk.Z[i] - Tk.Z[j]) < 6) { under = i; deck = j; break; }
  if (under >= 0) {
    shots.push({ name: 'under-bridge', pos: at(under - back, 0, 2), look: at(under + 4, 0, 1.6) });
    const d = at(deck); shots.push({ name: 'bridge-side', pos: at(under - Math.round(14 / Tk.ds), 5, 2.2), look: [d[0], d[1] - 2.5, d[2]] });
  }
  let open = Math.floor(M / 2); for (let k = 0; k < M; k += 7) { const i = w(Math.floor(M / 2) + k); if (!Tk.over[i] && Math.abs(Tk.K[i]) < 1 / 400 && (under < 0 || Math.abs(i - under) > 60)) { open = i; break; } }
  shots.push({ name: 'open-straight', pos: at(open - back, 0, 3), look: at(open + 6, 0, 1.2) });
  const a = at(Math.floor(M / 4)); shots.push({ name: 'aerial', pos: [a[0] - 70, a[1] + 70, a[2] - 70], look: a, shadowR: 260 });
  LB.shots = shots; LB.track = { name: Tk.name, venue: Tk.venue, bridges: Tk.bridges, under, deck };
  return { info: LB.info, shots: shots.map(s => s.name), track: LB.track };
})()
