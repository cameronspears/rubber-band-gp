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
// SB_CHROME=1 uses installed Chrome and hardware WebGL for matched captures on the race GPU.
// SB_RETINA=1 checks the racing lens at 2x with the cars held still.
const retina = process.env.SB_RETINA === '1';
const b = await chromium.launch(process.env.SB_CHROME === '1' ? { channel: 'chrome', headless: false } : { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(5)} s  ${s}`);
async function capture(spec) {
  const p = await b.newPage({ deviceScaleFactor: retina ? 2 : 1, viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' });   // no fly-in: straight to the grid, every car where it starts
  p.on('pageerror', e => console.log('  page error:', e.message));
  p.on('console', m => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300), m.location().url); });
  const [seed, tod = TOD] = spec.split('@'), dir = `${OUT}/${seed}-${tod}`; mkdirSync(dir, { recursive: true });
  // Gravel and grass speckles are painted at page load, before a race seed can fix them.
  await p.addInitScript(() => {
    let state = 1;
    Math.random = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296;
  });
  // The triangle counts below come from WebGLRenderer.info.
  const url = new URL(URL0);
  url.searchParams.set('webgl', '1');
  url.hash = seed;
  url.searchParams.set('preload','1');
  await p.goto(url.href);
  await p.waitForFunction(`typeof phase !== 'undefined' && phase === 'pick'`, null, { timeout: 900000 });
  await p.evaluate(`setTimeOfDay('${tod}')`); await p.waitForFunction(`!TOD.t.pano || TOD.t.pano.tex && TOD.t.pano.tex.image`, null, { timeout: 120000 });
  if (!await p.evaluate('TOD.u.uMist.value === TOD.t.mist && TOD.u.uFlood.value === TOD.t.night'))
    throw Error(`Scene lighting disagrees with the ${tod} sky`);
  await p.evaluate(`document.getElementById('dropBtn').click()`); log(`${seed}: dropping (${tod})`);
  await p.waitForFunction(`phase === 'track'`, null, { timeout: 3600000, polling: 2000 }); await p.evaluate(`skyTick(Infinity)`); log('track built');
  // The track seed alone doesn't fix the random grid. Use it for the driver draw too,
  // so the same cars, colours and numbers appear in a before/after pair.
  await p.evaluate(`(() => {
    const build = makeRace;
    makeRace = (t, field, player) => {
      const grid = build(t, field, player, seed);
      // FIA Appendix O §§7.3 and 7.7. Measure the line along the track,
      // before the lights go out. The two columns are staggered.
      if (W < 15) throw Error('Starting grid narrower than 15 m');
      let last;
      for (const c of grid.cars) {
        const i = c.idx, j = (i + (c.along > 0 ? 1 : -1) + t.M) % t.M;
        const lateral = Math.sign(c.lat) * GRID.offset;
        const x = k => t.X[k] + lateral * t.NX[k], z = k => t.Z[k] + lateral * t.NZ[k];
        const f = Math.hypot(c.x - x(i), c.z - z(i)) / Math.hypot(x(j) - x(i), z(j) - z(i));
        const back = (t.M - i + (i - j) * f) * t.ds;
        if (!Number.isFinite(back) || (last !== undefined && Math.abs(back - last - 8) > .001))
          throw Error('Starting grid pitch differs from 8 m');
        last = back;
      }
      return grid;
    };
    try { document.getElementById('raceBtn').click(); } finally { makeRace = build; }
  })()`);
  await p.waitForFunction(`(phase === 'countdown' && phaseT > .2) || phase === 'racing'`, null, { timeout: 600000 }); log('on the grid');
  const shots = await p.evaluate(`(async () => {
    window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 200));
    if (SKYV.job) skyTick(Infinity); SKYV.u.uSkyFade.value = 1;
    if (!${retina}) gov.min = gov.max = 1;
    gov.pr = 1; resize(); post.blur = false; post.dof = 0;
    // Reduced motion skips the fly-in that normally aligns the chase camera with the grid.
    // Snap it before freezing the view, and start both captures on the same TAA sample.
    applyPose(chasePose(0, true), 1); cam.updateMatrixWorld(true); post.frame = 0;
    if (${retina}) { phase = 'racing'; post.blur = true; post.shutter = 0; }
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
    if (${process.env.SB_CROWD === '1'}) {
      const [x,z] = track.stands[2] || track.stands[0];
      const i = nearestTrack(track,x,z,true).i;
      const look = new THREE.Vector3(x,track.groundAt(x,z)+3.3,z);
      const toward = new THREE.Vector3(track.X[i]-x,0,track.Z[i]-z).normalize();
      for (const [name,d,h,a,fov] of [['close',11,1.7,1,24],['stand',31,1,9,43]]) {
        const pos = look.clone().addScaledVector(toward,d).add(new THREE.Vector3(track.TX[i]*a,h,track.TZ[i]*a));
        SB.shots.push({name,pos,look,fov});
      }
    }
    return SB.shots.map(s => s.name); })()`);
  for (let k = 0; k < shots.length; k++) {
    const png = await p.evaluate(`(() => { const s = SB.shots[${k}]; cam.position.copy(s.pos); camLook.copy(s.look); cam.lookAt(camLook); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      post.cut = true; post.taaReset = true; for (let i = 0; i < 24; i++) drawFrame(); return renderer.domElement.toDataURL('image/png'); })()`);
    if (await p.evaluate('renderer.getContext().isContextLost()')) throw new Error('WebGL context lost during capture');
    writeFileSync(`${dir}/${shots[k]}.png`, Buffer.from(png.split(',')[1], 'base64')); log(`  ${shots[k]}`);
  }
  // What one frame asks of the GPU from the chase camera (no GPU here to time it): draw calls and triangles, over 6
  // frames, so time-sliced work (the reflection probe and the water mirror) averages out.
  const cost = await p.evaluate(`(() => { const s = SB.shots[0]; cam.position.copy(s.pos); camLook.copy(s.look); cam.lookAt(camLook); cam.fov = s.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    // Compare the displacement of a projected point during the actual draw with
    // the offsets used to sample the scene and reconstruct motion.
    const render = renderRaceScene, center = new THREE.Vector3(0, 0, -8).applyMatrix4(cam.projectionMatrix), shift = new THREE.Vector3();
    renderRaceScene = () => { shift.set(0, 0, -8).applyMatrix4(cam.projectionMatrix).sub(center); render(); };
    const hooks = new Map();
    let people = 0, triangles = 0;
    trackGroup.traverse(o => {
      if (!o.crowd && !o.geometry?.attributes.aPart) return;
      people += o.count;
      hooks.set(o, o.onBeforeRender);
      o.onBeforeRender = function(r, scene, camera, g, ...rest) {
        if (camera === cam) triangles += o.count * (g.index || g.attributes.position).count / 3;
        hooks.get(o).call(o,r,scene,camera,g,...rest);
      };
    });
    const I = renderer.info; I.autoReset = false; I.reset();
    try {
      for (let i = 0; i < 6; i++) {
        drawFrame();
        for (const mat of [post.taaMat, post.mat]) {
          const d = mat.uniforms.jitN.value;
          if (Math.hypot(shift.x - d.x, shift.y - d.y) > 1e-7) throw Error('Camera jitter disagrees with screen displacement');
        }
      }
      return { calls: I.render.calls / 6, tris: I.render.triangles / 6, people, crowd: triangles / 6 };
    } finally {
      for (const [o, hook] of hooks) o.onBeforeRender = hook;
      renderRaceScene = render; I.autoReset = true;
    }
  })()`);
  if (!cost.calls) throw new Error('No draw calls during capture');
  // Move the camera and car independently after capturing the stills. A point
  // on the car and a fixed point must each return to their own previous pixel.
  await p.evaluate(`(() => {
    const body = carMesh.userData.body, point = new THREE.Vector3(.7,.5,1);
    const world = point.clone().applyMatrix4(body.matrixWorld);
    const previous = world.clone().project(cam);
    cam.position.x += .35;
    body.position.z -= .6;
    cam.updateMatrixWorld(true);
    drawFrame();
    for (const [slot, p] of [world, point.applyMatrix4(body.matrixWorld)].entries()) {
      const u = post.taaMat.uniforms;
      p.applyMatrix4(cam.matrixWorldInverse);
      if (slot) p.applyMatrix4(u.carDelta.value);
      p.applyMatrix4(u.prevVP.value);
      const error = Math.hypot(p.x - previous.x, p.y - previous.y);
      if (!(error < 1e-6)) throw Error('Wrong previous pixel for motion slot ' + slot);
    }
  })()`);
  log(`  ${cost.people} people placed, ${cost.crowd} crowd triangles in chase view`);
  log(`  per frame: ${cost.calls.toFixed(0)} draw calls, ${(cost.tris / 1e6).toFixed(2)} M triangles`);
  await p.close();
}
try { for (const spec of seeds) await capture(spec); }
finally { await b.close(); }
