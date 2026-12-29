// Frame bench: races in real Chrome on this machine and times the frames.
//
//   node tools/frame-bench.mjs [url] [seed ...]      default http://localhost:8765, seeds m-204
//
// Add --drop to time a quick release and the circuit reveal instead of the race.
// Use --drop --native for WebGPU, including the pause after the band lands.
// Add --early to click as soon as the menu accepts input, even before the game loads.
// Add --phone for a landscape touch screen, cold cache and 4x CPU slowdown in Chrome.
// Use l-2339 --drop --iphone to check automatic graphics selection in portrait.
// Use l-2339 --drop --native --phone --lost-replies to test an early freeze in portrait.
// Use --drop --full to hold the opening at the same resolution as the full race test.
// With --drop --profile, freeze one pose 1.3 s into the fall and time the same frame
// with individual effects removed. Use --drop alone to measure live frame pacing.
// Serve the game on port 8765. For each seed it drops the band, starts a race, holds the
// throttle, then measures:
//   live   frame-to-frame time with the resolution governor free (what you see), and the resolution it settled on
//   full   the same with the governor pinned at full quality (render scale 0.67 of a 1.5x output)
//   cost   GPU+CPU time of one drawFrame at full quality, forced to finish (readPixels), median of 60
//   passes and cost run frames back to back with no screen refresh between them, which measured about half the time a
//   frame takes when each one is shown (Chrome's own trace: its GPU thread waits on the card). For what a player gets,
//   run with FB_FLAGS="--disable-frame-rate-limit --disable-gpu-vsync" and read live and full: frames shown, cap off.
//   FB_EVAL=file.js runs that expression in the race and prints its value, in place of the measurements.
//   FB_MINUTES=30 keeps all eight cars racing with the game's AI. Leave Chrome at normal refresh.
// Window: 1470 x 920 CSS pixels at 2x, a MacBook Air 13" screen with the menu bar and browser tabs taken off.
import { launch, sleep } from './chrome.mjs';
const args = process.argv.slice(2), URL0 = args[0] && args[0].startsWith('http') ? args.shift() : 'http://localhost:8765';
const EXTRA = process.env.FB_EVAL ? (await import('node:fs')).readFileSync(process.env.FB_EVAL, 'utf8') : '', PROFILE = args.includes('--profile');
const DROP = args.includes('--drop'), FULL = args.includes('--full'), NATIVE = args.includes('--native');
const IPHONE = args.includes('--iphone');
const EARLY = args.includes('--early'), PHONE = IPHONE || args.includes('--phone');
const LOST = args.includes('--lost-replies');
const minutes = Number(process.env.FB_MINUTES ?? 0);
if (!Number.isInteger(minutes) || minutes < 0 || (minutes && (DROP || PROFILE || EXTRA))) throw Error('Use FB_MINUTES with a whole number of minutes and a normal race.');
if (FULL && !DROP) throw Error('--full requires --drop. Race runs already measure both resolutions.');
if (NATIVE && (!DROP || PROFILE)) throw Error('Use --native with --drop. Pass profiling requires WebGL.');
if (EARLY && (!DROP || PROFILE)) throw Error('Use --early with --drop and no profiling.');
if (PHONE && !DROP) throw Error('Use --phone or --iphone with --drop.');
if (IPHONE && NATIVE) throw Error('--iphone checks the default. Omit --native.');
if (LOST && !(NATIVE && PHONE)) throw Error('Use --lost-replies with --drop --native --phone.');
const seeds = args.filter(a => !['--profile', '--drop', '--full', '--native', '--early', '--phone', '--iphone', '--lost-replies'].includes(a));
if (!seeds.length) seeds.push('m-204');
const { send, ev, until, close } = await launch({ port: 9333, tag: 'fb-', flags: ['--window-size=1470,1010', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', ...(process.env.FB_FLAGS || '').split(' ').filter(Boolean)],
  onEvent: m => { if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) console.log('  console ' + m.params.type + ':', m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 600)); } });
process.on('uncaughtException', async e => { console.error(e); await close(); process.exit(1); });
const key = (type, k, code) => send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: 38 });
const sampleRaf = secs => ev(`new Promise(res => { const d = []; let l = 0; const end = performance.now() + ${secs * 1000};
  const f = t => { if (l) d.push(t - l); l = t; if (t < end) requestAnimationFrame(f); else res(d); }; requestAnimationFrame(f); })`);
const stats = d => {
  d = [...d].sort((a, b) => a - b);
  const q = p => d[Math.min(d.length - 1, Math.floor(p * d.length))];
  return { med: q(0.5), p95: q(0.95), p99: d[Math.ceil(d.length * 0.99) - 1],
    under: d.filter(ms => ms < 16.67).length, long: d.filter(ms => ms > 25).length, frames: d.length, fps: 1000 * d.length / d.reduce((a, b) => a + b, 0) };
};
const f1 = x => x.toFixed(1);
const pacing = s => `${f1(s.fps)} fps  median ${f1(s.med)} ms  p95 ${f1(s.p95)} ms  p99 ${s.p99.toFixed(2)} ms  ${s.under}/${s.frames} under 16.67 ms  ${s.long} over 25 ms`;
// A straight throttle run soon ends up against the wall. Use the same steering,
// braking and collision code as the field. Keep player camera, sound and HUD.
function endurance(minutes) {
  if (race.cars.length < 3) throw Error('Endurance needs a grid of rivals');
  const driver = { ...race.cars[2].drv, r: rng(142), cool: 1, off: car.lat - track.LO[car.idx], side: 0 };
  newLap(track, driver);
  race.laps = Math.max(100, Math.ceil(minutes * 60 * 110 / track.len) + 3);
  for (const c of race.cars) {
    const times = new Float32Array((race.laps + 3) * track.M);
    times.set(c.passT); c.passT = times;
  }
  const step = raceStep;
  raceStep = (r, i, dt) => {
    car.drv = driver;
    try { step(r, i, dt); } finally { car.drv = null; }
  };
  const start = performance.now(), begin = car.dist, samples = [];
  let prev, minute = 1, times = [], outputs = {}, widths = 0;
  function tick(t) {
    // Count the delay if the dedicated browser loses focus. Don't discard a slow frame.
    if (phase === 'paused' && !document.hidden && !setup) {
      console.warn('Endurance race resumed after pause at', Math.round((t - start) / 1000), 's');
      setPhase('racing');
    }
    if (prev) {
      times.push(t - prev);
      const ratio = renderer.getPixelRatio();
      outputs[ratio] = (outputs[ratio] || 0) + 1;
      widths += post.rt.width;
    }
    prev = t;
    if (t - start >= minute * 60000) {
      samples.push({ minute: minute++, times, metres: Math.round(car.dist - begin), width: Math.round(widths / times.length), outputs, lap: car.lapN });
      times = []; outputs = {}; widths = 0;
    }
    if (minute <= minutes) requestAnimationFrame(tick);
    else raceStep = step;
  }
  requestAnimationFrame(tick);
  return samples;
}
await send('Runtime.enable');
// A background focus change would pause the race during an unattended run.
if (minutes) await send('Emulation.setFocusEmulationEnabled', { enabled: true });
if (DROP) await send('Page.enable');
if (PHONE) {
  const portrait = IPHONE || LOST;
  if (IPHONE) await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/146.0 Mobile/15E148 Safari/604.1' });
  await send('Emulation.setDeviceMetricsOverride', { width: portrait ? 393 : 844, height: portrait ? 690 : 390, deviceScaleFactor: 3, mobile: true,
    screenOrientation: portrait ? { type: 'portraitPrimary', angle: 0 } : { type: 'landscapePrimary', angle: 90 } });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
}
// Pass costs by elimination: GPU timers can't be trusted in Chrome on Apple silicon, and a readPixels only waits for
// work the read depends on. So time a batch of whole frames ending in a read of the screen, then again with one pass removed.
function measurePasses(drop, quick) {
  const g = renderer.getContext(), px = new Uint8Array(4), rounds = drop ? 5 : 8, frames = drop ? 12 : 30;
  const run = () => { for (let i = 0; i < 3; i++) drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < frames; i++) drawFrame(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return (performance.now() - t) / frames; };
  const rr = renderer.render, Q = THREE.FullScreenQuad.prototype, qr = Q.render, out = {}, focus = post.dof, shadows = renderer.shadowMap.autoUpdate;
  const skipQuad = (...qs) => [() => Q.render = function (r) { if (!qs.includes(this)) qr.call(this, r); }, () => Q.render = qr];
  const V = { base: [() => 0, () => 0],
    'no scene': [() => renderer.render = function (s, c) { if (s !== scene) rr.call(this, s, c); }, () => renderer.render = rr],
    'no shadow update': [() => renderer.shadowMap.autoUpdate = false, () => renderer.shadowMap.autoUpdate = shadows],
    ...(drop ? {
      'no lens': [() => post.dof = 0, () => post.dof = focus],
      'no ambient occlusion': skipQuad(post.linQuad, post.aoQuad),
      'reuse history': skipQuad(post.taaQuad),
    } : {
      'not instanced': [() => inst.forEach(o => o.visible = false), () => inst.forEach(o => o.visible = true)],
      'only instanced': [() => plain.forEach(o => o.visible = false), () => plain.forEach(o => o.visible = true)],
      'no trees': [() => leaves.forEach(o => o.visible = false), () => leaves.forEach(o => o.visible = true)],
      'no tree shadows': [() => leaves.forEach(o => o.castShadow = false), () => leaves.forEach(o => o.castShadow = true)],
      'no shadow casting at all': [() => casters.forEach(o => o.castShadow = false), () => casters.forEach(o => o.castShadow = true)],
      'quarter pixels': [() => { gov.min = gov.pr = gov.max / 2; resize(); }, () => { gov.min = gov.pr = gov.max; resize(); }]
    })
  };
  const leaves = [], casters = [], inst = [], plain = [];
  if (!drop) scene.traverse(o => { if (o.isMesh && o.visible && o !== sky) (o.isInstancedMesh ? inst : plain).push(o); });
  if (!drop) scene.traverse(o => {
    if (!o.isMesh) return;
    if (o.geometry.attributes.position === TREE_GEO.trunk.attributes.position ||
        o === NEAR.wood || o === NEAR.leaf || o.material.userData?.want?.startsWith('imp_')) leaves.push(o);
    if (o.castShadow) casters.push(o);
  });
  // Keep the race benchmark’s best round. Report the median for the shorter drop test.
  for (let r = 0; r < rounds; r++) {
    const keys = Object.keys(V);
    if (drop && r % 2) keys.reverse();
    for (const k of keys) {
      if (quick && k !== 'base' && k !== 'no scene') continue;
      V[k][0]();
      try { (out[k] ??= []).push(run()); } finally { V[k][1](); }
    }
  }
  if (drop) for (let r = 0; r < rounds; r++) {
    const t = performance.now();
    for (let i = 0; i < 24; i++) drawBand(band);
    (out.bandCPU ??= []).push((performance.now() - t) / 24);
  }
  const noisy = [];
  for (const [name, samples] of Object.entries(out)) {
    samples.sort((a, b) => a - b);
    const mid = samples[rounds >> 1];
    // The central three rounds should agree before we infer an effect's cost.
    if (drop && samples[3] - samples[1] > .15 * mid) noisy.push(name);
    out[name] = +(drop ? mid : samples[0]).toFixed(drop ? 3 : 2);
  }
  if (drop) return { ms: out, noisy };
  renderer.info.autoReset = false; renderer.info.reset(); renderer.setRenderTarget(post.rt); if (typeof renderRaceScene === 'function') renderRaceScene(); else renderer.render(scene, cam); out.calls = renderer.info.render.calls; out.tris = renderer.info.render.triangles; renderer.info.autoReset = true;
  return out;
}

// Install before navigation so the polling interval never gives the builder a head start.
// WebGPU already requests a completion notification after each draw. Observe
// the same promise without adding a fence. This excludes display scanout.
if (DROP) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  let started, clickTime, firstGPU, lastGPU, gridGPU, worstGPU = 0, lost = 0, lostAt;
  let carBuilt;
  if (${IPHONE}) window.Worker = class extends Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', ({data}) => { if (data?.treads) carBuilt = true; });
    }
  };
  function pressDrop(button) {
    started = performance.now();
    button.click();
    clickTime = performance.now() - started;
  }
  if (${EARLY}) {
    const watch = new MutationObserver(() => {
      const button = document.getElementById('dropBtn');
      if (!button?.onclick) return;
      watch.disconnect();
      pressDrop(button);
    });
    watch.observe(document, { childList: true, subtree: true });
  }
  if (${NATIVE} && window.GPUQueue) {
    const done = GPUQueue.prototype.onSubmittedWorkDone;
    GPUQueue.prototype.onSubmittedWorkDone = function () {
      const pending = done.call(this);
      if (started == null || !band?.t) return pending;
      const stage = phase;
      pending.then(() => {
        if (gridGPU != null) return;
        const now = performance.now();
        firstGPU ??= now;
        if (lastGPU) worstGPU = Math.max(worstGPU, now - lastGPU);
        lastGPU = now;
        if (stage === 'track') gridGPU ??= now;
      }, () => {});
      // The GPU still draws. Only the game's first three replies go missing.
      if (${LOST} && stage === 'dropping' && band.t >= .03 && lost < 3) {
        if (++lost === 3) lostAt = performance.now();
        return new Promise(() => {});
      }
      return pending;
    };
  }
  addEventListener('DOMContentLoaded', async () => {
    if (typeof launch !== 'undefined') await launch.loaded;
    const button = document.getElementById('dropBtn');
    if (!button) return;
    window.dropSample = new Promise((resolve, reject) => requestAnimationFrame(() => {
      if (${IPHONE} && (nativeMode || !navigator.gpu || location.search.includes('webgl')))
        return reject(Error('Expected iPhone to choose WebGL directly with WebGPU available'));
      const times = { dropping: [], settling: [], reveal: [] }, ready = started == null && !!prep.rec;
      ${FULL ? 'gov.min = gov.max; if (gov.pr !== gov.max) { gov.pr = gov.max; resize(); }' : ''}
      let minWidth = post.rt.width, maxWidth = minWidth;
      if (started == null) pressDrop(button);
      const start = started, handler = clickTime;
      let prev = start, stage = phase, motion, landed, reveal, cockpit, frames = 0;
      function tick() {
        const now = performance.now();
        if (now - start > 120000) return reject(Error('Drop stalled in ' + phase));
        if (lostAt && stage === 'dropping' && band.t < .6 && now - lostAt > 2000)
          return reject(Error('Band froze after three missing graphics replies'));
        if (steering) cockpit ??= now;
        if (stage === 'track') {
          if (${LOST} && lost !== 3) return reject(Error('Failed to exercise the graphics queue'));
          if (${IPHONE} && cockpit == null) return requestAnimationFrame(tick);
          if (${IPHONE} && !carBuilt) return reject(Error('Car preparation fell back to the main thread'));
          if (nativeMode && (gridGPU == null || cockpit == null)) return requestAnimationFrame(tick);
          return resolve({ times, handler, motion, ready, minWidth, maxWidth, wait: reveal - landed, start, firstGPU, gridGPU, worstGPU, cockpit });
        }
        ${PROFILE ? `if (band.t >= 1.3) {
          try { resolve((${measurePasses})(true, false)); } catch (e) { reject(e); }
          return;
        }` : ''}
        // The browser can keep ticking while the GPU has two frames queued.
        if (nativeMode && (!renderer.frames || renderer.frames === frames)) return requestAnimationFrame(tick);
        frames = renderer.frames;
        if (motion == null && band.t > 0) motion = now - start;
        // Include the frame that crosses into Settling and the last moving frame.
        if (prev !== start && stage === 'dropping' && band.t > 0.6 && landed == null) times.settling.push(now - prev);
        if (band.settled) landed ??= now;
        if (phase === 'reveal') reveal ??= now;
        minWidth = Math.min(minWidth, post.rt.width);
        maxWidth = Math.max(maxWidth, post.rt.width);
        // Count the transition into the menu as the last reveal frame.
        // Report startup separately from the pace of a moving band.
        if (prev !== start || !${EARLY}) times[stage]?.push(now - prev);
        stage = phase; prev = now; requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }));
  });
})()` });
for (const seed of seeds) {
  await send('Page.navigate', { url: 'about:blank' }); await sleep(300);
  // These pass timings use gl.readPixels. Native timings live in storm-drive.
  const url = new URL(URL0);
  if (!IPHONE) url.searchParams.set(NATIVE ? 'native' : 'webgl', '1');
  url.hash = seed;
  if (!EARLY) url.searchParams.set('preload','1');
  await send('Page.navigate', { url: url.href });
  if (DROP) {
    await until('!!window.dropSample', 30000);
    if (PROFILE) {
      const { ms, noisy } = await ev('window.dropSample');
      console.log(seed, 'drop median ms', JSON.stringify(ms));
      if (noisy.length) console.warn(seed, 'timings varied by over 15% in the middle three rounds', noisy.join(', '));
      continue;
    }
    const { times, handler, motion, ready, minWidth, maxWidth, wait, start, firstGPU, gridGPU, worstGPU, cockpit } = await ev('window.dropSample');
    console.log(`${seed} ${FULL ? 'full' : 'live'} scene width ${minWidth}–${maxWidth} px`);
    if (FULL && minWidth !== maxWidth) throw Error('Scene width changed during a fixed-resolution drop');
    console.log(`${seed} click ${f1(handler)} ms  first moving frame submitted ${f1(motion)} ms  simulation ready at click ${ready}`);
    if (NATIVE) console.log(`${seed} from navigation: click ${f1(start)} ms  first moving frame complete ${f1(firstGPU)} ms  setup menu ${f1(gridGPU)} ms  worst completion gap ${f1(worstGPU)} ms  extra wait for cockpit ${f1(Math.max(0, cockpit - gridGPU))} ms`);
    console.log(`${seed} band at rest before reveal ${f1(wait)} ms`);
    for (const [phase, d] of Object.entries(times)) {
      if (!d.length) continue;
      const t = stats(d);
      console.log(`${seed} ${phase}  ${f1(t.fps)} fps  p95 ${f1(t.p95)} ms  worst ${f1(Math.max(...d))} ms  ${d.filter(x => x >= 40).length} frames >= 40 ms  ${f1(d.length / t.fps)} s`);
    }
    continue;
  }
  await sleep(1500);
  await until(`typeof phase !== 'undefined' && phase === 'pick'`, 30000);
  // Measure during the existing wait, before the circuit or cars can affect pacing.
  // A steady 30 Hz here can be Chrome Energy Saver, even with the charger connected.
  const [menu] = await Promise.all([sampleRaf(1.25), sleep(1500)]);
  if (menu.length) {
    const pace = stats(menu);
    const capped = Math.abs(pace.fps - 30) < 1 && pace.p95 < 36;
    console.log(`  menu  ${f1(pace.fps)} fps${capped ? '  Check Chrome Energy Saver and display refresh rate.' : ''}`);
  }
  await ev(`document.getElementById('dropBtn').click()`);
  await until(`phase === 'track'`, 120000); await sleep(500);
  // Match shot-bench so each run starts with the same drivers and reaction times.
  await ev(`(() => {
    const build = makeRace;
    makeRace = (t, field, player) => build(t, field, player, seed);
    try { document.getElementById('raceBtn').click(); } finally { makeRace = build; }
  })()`);
  await until(`phase === 'racing'`, 30000);
  if (!minutes) { await key('rawKeyDown', 'ArrowUp', 'ArrowUp'); await sleep(4000); }
  const info = await ev(`({ venue: track.venue, css: [innerWidth, innerHeight], dpr: devicePixelRatio, scene: [post.rt.width, post.rt.height], gpu: (() => { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })() })`);
  if (minutes) {
    console.log(`${seed} ${info.venue}  ${info.css.join('x')}@${info.dpr}x  ${info.gpu}`);
    await ev(`window.fbDrive = (${endurance})(${minutes}); true`);
    const all = [];
    let distance = 0;
    for (let i = 0; i < minutes; i++) {
      await until('window.fbDrive.length || !phaseIs("racing", "paused")', 90000);
      const row = await ev('window.fbDrive.shift()');
      if (!row) throw Error('Race stopped during endurance run in ' + await ev('phase'));
      if (row.metres - distance < 100) throw Error(`Driver stalled on ${seed} in minute ${row.minute}`);
      distance = row.metres;
      all.push(...row.times);
      console.log(`  minute ${row.minute}  lap ${row.lap}  ${row.metres} m  mean width ${row.width}  output frames ${JSON.stringify(row.outputs)}  ${pacing(stats(row.times))}`);
    }
    console.log(`  total  ${pacing(stats(all))}  WebGL error ${await ev('renderer.getContext().getError()')}`);
    continue;
  }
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
  const passes = await ev(`(${measurePasses})(false, ${!!process.env.FB_QUICK})`);
  console.log('  passes (ms, each forced to finish):', JSON.stringify(passes));
  // What the triangles are: every visible mesh in the camera's view, by name or material, with instances counted.
  const heavy = await ev(`(() => { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), m = new Map();
    scene.traverseVisible(o => { if (!o.isMesh || !o.geometry || !o.layers.test(cam.layers)) return; const gm = o.geometry, idx = gm.index ? gm.index.count : gm.attributes.position.count;
      const dr = Math.min(idx, gm.drawRange.count), n = o.isInstancedMesh ? o.count : 1, tris = dr / 3 * n; if (o.frustumCulled && !o.intersectsFrustum(fr)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material, k = (o.name || (o.parent && o.parent.name) || mat.name || mat.type) + (o.isInstancedMesh ? ' x' + n : '') + (o.castShadow ? ' [sh]' : '');
      const e = m.get(k) || { tris: 0, draws: 0 }; e.tris += tris; e.draws++; m.set(k, e); });
    return [...m].sort((a, b) => b[1].tris - a[1].tris).slice(0, 18).map(([k, e]) => (e.tris / 1e3).toFixed(0) + 'k tris ' + e.draws + ' draws  ' + k); })()`);
  console.log('  heaviest in view:\n    ' + heavy.join('\n    '));
  await key('keyUp', 'ArrowUp', 'ArrowUp');
  console.log(`${seed} ${info.venue}  ${info.css.join('x')}@${info.dpr}x  ${info.gpu}`);
  console.log(`  live  ${pacing(live)}  (governor settled at render scale ${(livePr / 1.5).toFixed(2)})`);
  console.log(`  full  ${pacing(full)}  scene ${scene.join('x')}`);
  console.log(`  cost  drawFrame ${f1(cost.med)} ms median, ${f1(cost.p95)} ms p95`);
}
await close();
