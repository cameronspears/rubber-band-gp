// Shot bench: fixed camera shots around the player's car at the race start, for judging the look before and after
// a change. Runs the game in Playwright's Chromium (works with no GPU, slowly, on SwiftShader).
//
//   node tools/shot-bench.mjs <out-dir> [seed[@hour] ...]      default m-204; e.g. l-3006@dawn. Game served on :8765
//
// Shots, all on the grid with the race frozen (reduced motion skips the fly-in): chase (the game's own race camera), low side, front three-quarter,
// rear three-quarter low, high behind, and a wide one over the land ahead. SB_TOD=dawn|day|sunset|night picks the hour. Each is drawn 24 times before it is saved, so the temporal pass and any
// time-sliced work (the live reflection probe) have settled. Score them with tools/photo-score.py.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [OUT, ...seeds] = process.argv.slice(2); if (!seeds.length) seeds.push('m-204');
const URL0 = process.env.SB_URL || 'http://localhost:8765/', EXTRA = process.env.SB_EVAL || '', TOD = process.env.SB_TOD || 'day';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' });   // no fly-in: straight to the grid, every car where it starts
p.on('pageerror', e => console.log('  page error:', e.message));
p.on('console', m => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s  ${s}`);
for (const spec of seeds) {
  const [seed, tod = TOD] = spec.split('@'), dir = `${OUT}/${seed}-${tod}`; mkdirSync(dir, { recursive: true });
  await p.goto("about:blank"); await p.goto(`${URL0}#${seed}`);   // via a blank page: a new #seed alone does not reload
  await p.waitForFunction(`typeof phase !== 'undefined' && phase === 'pick'`, null, { timeout: 900000 });
  await p.evaluate(`setTimeOfDay('${tod}')`); await p.waitForFunction(`!TOD.t.pano || TOD.t.pano.tex && TOD.t.pano.tex.image`, null, { timeout: 120000 });
  await p.evaluate(`document.getElementById('dropBtn').click()`); log(`${seed}: dropping (${tod})`);
  await p.waitForFunction(`phase === 'track'`, null, { timeout: 3600000, polling: 2000 }); await p.evaluate(`skyTick(Infinity)`); log('track built');
  await p.evaluate(`document.getElementById('raceBtn').click()`); await p.waitForFunction(`phaseIs('countdown', 'racing')`, null, { timeout: 600000 }); log('on the grid');
  const shots = await p.evaluate(`(async () => {
    window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 200));
    if (SKYV.job) skyTick(Infinity); SKYV.u.uSkyFade.value = 1;
    gov.min = gov.max = gov.pr = 1; resize(); post.blur = false; post.dof = 0;
    ${EXTRA}
    const body = carMesh.userData.body, m = body.matrixWorld, at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const c = at(0, 0.5, 0);
    window.SB = { shots: [
      { name: 'chase', pos: cam.position.clone(), look: camLook.clone(), fov: cam.fov },
      { name: 'side', pos: at(0.3, 0.7, 5.2), look: c, fov: 40 },
      { name: 'front34', pos: at(5.5, 1.1, 3.6), look: c, fov: 40 },
      { name: 'rear34', pos: at(-5, 0.6, -3.2), look: c, fov: 40 },
      { name: 'high', pos: at(-7, 4.5, 1.5), look: c, fov: 45 },
      { name: 'wide', pos: at(-30, 22, 0), look: at(120, 0, 0), fov: 55 },   // the land round the circuit
    ] };
    return SB.shots.map(s => s.name); })()`);
  for (let k = 0; k < shots.length; k++) {
    const png = await p.evaluate(`(() => { const s = SB.shots[${k}]; cam.position.copy(s.pos); camLook.copy(s.look); cam.lookAt(camLook); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      post.cut = true; post.taaReset = true; for (let i = 0; i < 24; i++) drawFrame(); return renderer.domElement.toDataURL('image/png'); })()`);
    writeFileSync(`${dir}/${shots[k]}.png`, Buffer.from(png.split(',')[1], 'base64')); log(`  ${shots[k]}`);
  }
  // What one frame asks of the GPU from the chase camera (no GPU here to time it): draw calls and triangles, over 6
  // frames, so time-sliced work (the reflection probe draws 2 of its 6 sides a frame) averages out.
  const cost = await p.evaluate(`(() => { const s = SB.shots[0]; cam.position.copy(s.pos); camLook.copy(s.look); cam.lookAt(camLook); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const I = renderer.info; I.autoReset = false; I.reset(); for (let i = 0; i < 6; i++) drawFrame(); const r = { calls: I.render.calls / 6, tris: I.render.triangles / 6 }; I.autoReset = true; return r; })()`);
  log(`  per frame: ${cost.calls.toFixed(0)} draw calls, ${(cost.tris / 1e6).toFixed(2)} M triangles`);
}
await b.close();
