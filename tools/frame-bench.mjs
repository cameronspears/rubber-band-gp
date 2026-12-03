// Frame bench: races in real Chrome on this machine and times the frames.
//
//   node tools/frame-bench.mjs [url] [seed ...]      default http://localhost:8765, seeds m-204
//
// The game must be served (python3 -m http.server 8765). For each seed it drops the band, starts a race, holds the
// throttle, then measures:
//   live   frame-to-frame time with the resolution governor free (what you see), and the resolution it settled on
//   full   the same with the governor pinned at full quality (render scale 0.67 of a 1.5x output)
//   cost   GPU+CPU time of one drawFrame at full quality, forced to finish (readPixels), median of 60
// Window: 1470 x 920 CSS pixels at 2x, a MacBook Air 13" screen with the menu bar and browser tabs taken off.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
const args = process.argv.slice(2), URL0 = args[0] && args[0].startsWith('http') ? args.shift() : 'http://localhost:8765';
const EXTRA = process.env.FB_EVAL ? (await import('node:fs')).readFileSync(process.env.FB_EVAL, 'utf8') : '', ROUNDS = 8, PROFILE = args.includes('--profile'), seeds = args.filter(a => a !== '--profile');
if (!seeds.length) seeds.push('m-204');
const PORT = 9333, dir = mkdtempSync(tmpdir() + '/fb-');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`,
  '--window-size=1470,1010', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill()); process.on('uncaughtException', e => { console.error(e); chrome.kill(); process.exit(1); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 50 && !ws; i++) { await sleep(200); try { const t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} }
await new Promise(r => ws.onopen = r);
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('  page error:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) console.log('  console ' + m.params.type + ':', m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 600)); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails)); return m.result.result.value; };
const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(250); } throw new Error('timed out: ' + expr); };
const key = (type, k, code) => send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: 38 });
const sampleRaf = secs => ev(`new Promise(res => { const d = []; let l = 0; const end = performance.now() + ${secs * 1000};
  const f = t => { if (l) d.push(t - l); l = t; if (t < end) requestAnimationFrame(f); else res(d); }; requestAnimationFrame(f); })`);
const stats = d => { d = [...d].sort((a, b) => a - b); const q = p => d[Math.min(d.length - 1, Math.floor(p * d.length))]; return { med: q(0.5), p95: q(0.95), fps: 1000 / (d.reduce((a, b) => a + b, 0) / d.length) }; };
const f1 = x => x.toFixed(1);
await send('Runtime.enable');
for (const seed of seeds) {
  await send('Page.navigate', { url: 'about:blank' }); await sleep(300);
  await send('Page.navigate', { url: URL0.includes('?') ? `${URL0}#${seed}` : `${URL0}/#${seed}` }); await sleep(1500);
  await until(`typeof phase !== 'undefined' && phase === 'pick'`, 30000); await sleep(1500);
  await ev(`document.getElementById('dropBtn').click()`);
  await until(`phase === 'track'`, 120000); await sleep(500);
  await ev(`document.getElementById('raceBtn').click()`);
  await until(`phase === 'racing'`, 30000);
  await key('rawKeyDown', 'ArrowUp', 'ArrowUp'); await sleep(4000);
  const info = await ev(`({ venue: track.venue, css: [innerWidth, innerHeight], dpr: devicePixelRatio, scene: [post.rt.width, post.rt.height], gpu: (() => { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })() })`);
  if (PROFILE) {
    await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 200 }); await send('Profiler.start'); await ev(`(() => { const g = renderer.getContext(), px = new Uint8Array(4); for (let i = 0; i < 150; i++) { drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); } })()`);
    const { profile } = (await send('Profiler.stop')).result, self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n]));
    const dt = profile.timeDeltas; let tot = 0;
    profile.samples.forEach((sid, i) => { const n = byId.get(sid), cf = n.callFrame, k = `${cf.functionName || '(anon)'} :${cf.lineNumber + 1}`; self.set(k, (self.get(k) || 0) + dt[i]); tot += dt[i]; });
    console.log('  drawFrame x150 self time, top 25:'); [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(`    ${(100 * v / tot).toFixed(1).padStart(5)}%  ${k}`));
    const ri = await ev(`(() => { const i = renderer.info.render; return { calls: i.calls, tris: i.triangles, progs: renderer.info.programs.length, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, objs: (() => { let n = 0, v = 0; scene.traverse(o => { n++; if (o.visible) v++; }); return [n, v]; })() }; })()`);
    console.log('  last render():', JSON.stringify(ri));
  }
  if (EXTRA) { const r = await ev(EXTRA); if (Array.isArray(r) && String(r[0]).startsWith('data:image')) { const fs = await import('node:fs'); r.forEach((u, i) => fs.writeFileSync(`${process.env.FB_OUT || '.'}/${seed}-${i}.jpg`, Buffer.from(u.split(',')[1], 'base64'))); console.log('  saved', r.length, 'images'); } else console.log('  extra:', JSON.stringify(r, null, 1)); continue; }
  const live = stats(await sampleRaf(8)), livePr = await ev('gov.pr');
  await ev(`gov.min = gov.max; gov.pr = gov.max; resize(); 1`); await sleep(1500);
  const full = stats(await sampleRaf(6)), scene = await ev('[post.rt.width, post.rt.height]');
  const cost = stats(await ev(`(() => { const g = renderer.getContext(), px = new Uint8Array(4), d = [];
    for (let i = 0; i < 70; i++) { const t = performance.now(); drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); if (i >= 10) d.push(performance.now() - t); } return d; })()`));
  // Pass costs by elimination: GPU timers can't be trusted in Chrome on Apple silicon, and a readPixels only waits for
  // work the read depends on. So time 30 whole frames ending in a read of the screen, then again with one pass removed.
  const passes = await ev(`(() => { const g = renderer.getContext(), px = new Uint8Array(4), ROUNDS = 8, QUICK = ${!!process.env.FB_QUICK};
    const run = () => { for (let i = 0; i < 3; i++) drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 30; i++) drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return (performance.now() - t) / 30; };
    const rr = renderer.render, Q = THREE.FullScreenQuad.prototype, qr = Q.render, out = {}, b0 = post.blur;
    const skipQuad = (...qs) => [() => Q.render = function (r) { if (!qs.includes(this)) qr.call(this, r); }, () => Q.render = qr];
    const V = { base: [() => 0, () => 0],
      'no scene': [() => renderer.render = function (s, c) { if (s !== scene) rr.call(this, s, c); }, () => renderer.render = rr],
      'no shadow update': [() => renderer.shadowMap.autoUpdate = false, () => renderer.shadowMap.autoUpdate = true],
      'not instanced': [() => inst.forEach(o => o.visible = false), () => inst.forEach(o => o.visible = true)],
      'only instanced': [() => plain.forEach(o => o.visible = false), () => plain.forEach(o => o.visible = true)],
      'no trees': [() => leaves.forEach(o => o.visible = false), () => leaves.forEach(o => o.visible = true)],
      'no tree shadows': [() => leaves.forEach(o => o.castShadow = false), () => leaves.forEach(o => o.castShadow = true)],
      'no shadow casting at all': [() => casters.forEach(o => o.castShadow = false), () => casters.forEach(o => o.castShadow = true)],
      'quarter pixels': [() => { gov.min = gov.pr = gov.max / 2; resize(); }, () => { gov.min = gov.pr = gov.max; resize(); }] };
    const leaves = [], casters = [], inst = [], plain = []; scene.traverse(o => { if (o.isMesh && o.visible && o !== sky) (o.isInstancedMesh ? inst : plain).push(o); }); scene.traverse(o => { if (o.isMesh && [TREE_GEO.broad, TREE_GEO.pine, TREE_GEO.trunk].some(t => t.attributes.position === o.geometry.attributes.position)) leaves.push(o); if (o.isMesh && o.castShadow) casters.push(o); });
    // Interleaved rounds, fastest kept: other programs using the GPU only ever add time.
    for (let r = 0; r < ROUNDS; r++) for (const k in V) { if (QUICK && k !== 'base' && k !== 'no scene') continue; V[k][0](); const v = run(); V[k][1](); out[k] = Math.min(out[k] || 1e9, +v.toFixed(2)); }
    renderer.info.autoReset = false; renderer.info.reset(); renderer.setRenderTarget(post.rt); renderer.render(scene, cam); out.calls = renderer.info.render.calls; out.tris = renderer.info.render.triangles; renderer.info.autoReset = true;
    return out; })()`);
  console.log('  passes (ms, each forced to finish):', JSON.stringify(passes));
  // What the triangles are: every visible mesh in the camera's view, by name or material, with instances counted.
  const heavy = await ev(`(() => { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), m = new Map();
    scene.traverseVisible(o => { if (!o.isMesh || !o.geometry) return; const gm = o.geometry, idx = gm.index ? gm.index.count : gm.attributes.position.count;
      const dr = Math.min(idx, gm.drawRange.count), n = o.isInstancedMesh ? o.count : 1, tris = dr / 3 * n; if (o.frustumCulled && !fr.intersectsObject(o)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material, k = (o.name || (o.parent && o.parent.name) || mat.name || mat.type) + (o.isInstancedMesh ? ' x' + n : '') + (o.castShadow ? ' [sh]' : '');
      const e = m.get(k) || { tris: 0, draws: 0 }; e.tris += tris; e.draws++; m.set(k, e); });
    return [...m].sort((a, b) => b[1].tris - a[1].tris).slice(0, 18).map(([k, e]) => (e.tris / 1e3).toFixed(0) + 'k tris ' + e.draws + ' draws  ' + k); })()`);
  console.log('  heaviest in view:\n    ' + heavy.join('\n    '));
  await key('keyUp', 'ArrowUp', 'ArrowUp');
  console.log(`${seed} ${info.venue}  ${info.css.join('x')}@${info.dpr}x  ${info.gpu}`);
  console.log(`  live  ${f1(live.fps)} fps  median ${f1(live.med)} ms  p95 ${f1(live.p95)} ms  (governor settled at render scale ${(livePr / 1.5).toFixed(2)})`);
  console.log(`  full  ${f1(full.fps)} fps  median ${f1(full.med)} ms  p95 ${f1(full.p95)} ms  scene ${scene.join('x')}`);
  console.log(`  cost  drawFrame ${f1(cost.med)} ms median, ${f1(cost.p95)} ms p95`);
}
ws.close(); chrome.kill(); await sleep(500); rmSync(dir, { recursive: true, force: true });
