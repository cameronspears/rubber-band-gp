// Brake feel bench: stamp on the brake at full speed and log what you would see, hear and feel, frame by frame.
// It drives the game's own car (carStep) down the longest straight on several tracks, then brakes, and runs the
// game's own body-motion code (the nose dive) on what the car does. Screen numbers are for the chase camera at 1080p.
//
//   node tools/brake-bench.mjs                 measure index.html
//   node tools/brake-bench.mjs old.html        measure another version (e.g. git show HEAD~1:index.html > old.html)
//
// Answer time: how long after you press until each cue reaches a level you notice (nose 3 px, camera 0.25 m, 1 g).
// Forgiveness: a controller with driving aids off, on an endless strip of tarmac. A squeeze reaches its depth in 0.12 s
// and is held with a little hand tremor (±3% at 6 Hz). Sweet spot: the share of trigger travel that brakes within 5% of
// the best stop without locking a wheel (past the tyre's peak slip). Ease to unlock: after locking with a full squeeze,
// the deepest trigger at which the wheels catch again.
import { readFileSync } from 'node:fs';
const GAME = process.argv.slice(2).find(a => !a.startsWith('--')) || new URL('../index.html', import.meta.url);
const threeSrc = await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const hasFeel = L.some(l => l.includes('// @feel-start'));
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- CPU drivers'), pick(/^const AI =/), hasFeel ? grab('// @feel-start', '// @feel-end') : ''].join('\n');
const E = new Function('THREE', code + `\nreturn { simulate, SIZES, newCarState, carStep, MU, CP, STEER, clamp, strip: () => { surfaceOf = () => ({ name: 'tarmac', mu: MU, roll: 0.012, bump: 0 }); }${hasFeel ? ', bodyFeel' : ''} };`)(module.exports);
const { MU, CP, STEER, clamp } = E;
// Before bodyFeel(): the dive as placeCar did it (1 deg per 4 g, eased at 12/s on the car's smoothed acceleration).
const feel = hasFeel ? E.bodyFeel : (s, c, dt) => { s.dive = (s.dive || 0) + (clamp((c.ax || 0) * 0.00045, -0.03, 0.03) - (s.dive || 0)) * (1 - Math.exp(-dt * 12)); return s; };

const FPS = 60, F = 1080 / 2 / Math.tan(30 * Math.PI / 180), NOSE = 2.9, DEPTH = 10;   // focal length (px), nose ahead of the body pivot (m), camera to car (m)
const S = { w: 4.5, z: 0.7, max: 1.8 };   // the chase camera's spring, as in index.html
function steerTo(T, c) {
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const dx = T.X[j] - c.x, dz = T.Z[j] - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h), fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch;
  const aLat = MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
}
// One stop: reach `v0` on the straight, hold it, then press the brake to `press` for 1.2 s and let go.
function stop(T, v0, press) {
  const c = E.newCarState(T), dt = 1 / 240, M = T.M;
  // teleport to the start of the longest straight with speed, and let it settle for 1.5 s holding speed
  let best = 0, at = 0; for (let i = 0, run = 0; i < 2 * M; i++) { if (Math.abs(T.K[i % M]) < 1 / 450) { if (++run > best) { best = run; at = (i - run + 1) % M; } } else run = 0; }
  Object.assign(c, { x: T.X[at], z: T.Z[at], h: Math.atan2(T.TZ[at], T.TX[at]), vx: v0, idx: at, lat: 0, gear: 7 });
  const rows = []; let t = -1.5, sub = 0, body = {}, cam = { off: 0, vel: 0, acc: 0, v: v0 };
  while (t < 1.6) {
    const brk = t >= 0 && t < 1.2 ? press : 0, hold = t < 0 ? clamp((v0 - c.vx) * 0.5, 0, 1) : 0;
    E.carStep(T, c, { steer: steerTo(T, c), thr: hold, brk }, dt); t += dt;
    if (++sub % (240 / FPS)) continue;
    const fdt = 1 / FPS; feel(body, c, fdt);
    const a = (c.vx - cam.v) / fdt; cam.v = c.vx; cam.acc += (a - cam.acc) * (1 - Math.exp(-fdt * 20));   // camera spring, along the car's heading
    cam.vel += (-S.w * S.w * cam.off - 2 * S.z * S.w * cam.vel - cam.acc) * fdt; cam.off = clamp(cam.off + cam.vel * fdt, -S.max, S.max);
    if (t >= -0.05) rows.push({ t, g: -c.ax / 9.81, gTrue: -a / 9.81, dive: body.dive * 180 / Math.PI, nose: -body.dive * NOSE * F / (DEPTH + NOSE), cam: cam.off, bp: c.bp, kmh: c.vx * 3.6 });
  }
  return rows;
}
const first = (rows, f) => { const r = rows.find(r => r.t >= 0 && f(r)); return r ? Math.round(r.t * 1000) : null; };
const TRACKS = 'l-53 l-716 m-772 l-665 m-1658 m-1443'.split(' ');
const tot = { decel: [], nose: [], cam: [], release: [], peakNose: [], peakDeg: [] };
let shown = false;
for (const code of TRACKS) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]), rows = stop(T, 70, 1);
  if (!shown && process.argv.includes('--trace')) { shown = true; for (const r of rows.filter((_, i) => i % 3 === 0)) console.log(`${(r.t * 1000).toFixed(0).padStart(5)} ms  ${r.kmh.toFixed(0).padStart(3)} km/h  pedal ${r.bp.toFixed(2)}  ${r.gTrue.toFixed(2).padStart(5)} g  dive ${r.dive.toFixed(2).padStart(5)} deg  nose ${r.nose.toFixed(1).padStart(5)} px  camera ${r.cam.toFixed(2).padStart(5)} m`); }
  const peakNose = Math.max(...rows.filter(r => r.t < 1.2).map(r => r.nose));
  tot.decel.push(first(rows, r => r.gTrue >= 1)); tot.nose.push(first(rows, r => r.nose >= 3)); tot.cam.push(first(rows, r => r.cam >= 0.25));
  tot.release.push(first(rows.filter(r => r.t >= 1.2).map(r => ({ ...r, t: r.t - 1.2 })), r => r.nose < peakNose * 0.3));
  tot.peakNose.push(peakNose); tot.peakDeg.push(Math.max(...rows.map(r => -r.dive)));
}
const med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
console.log(`Stamp on the brake at 252 km/h (median of ${TRACKS.length} tracks, ${FPS} fps)`);
console.log(`  1 g of braking after         ${med(tot.decel)} ms`);
console.log(`  nose visibly dips (3 px) by  ${med(tot.nose) ?? 'never'}${med(tot.nose) == null || isNaN(med(tot.nose)) ? '' : ' ms'}`);
console.log(`  camera closes 0.25 m by      ${med(tot.cam)} ms`);
console.log(`  deepest nose dive            ${med(tot.peakNose).toFixed(1)} px (${med(tot.peakDeg).toFixed(2)} deg)`);
console.log(`  nose back up after release   ${med(tot.release)} ms`);

E.strip();   // from here on every metre is dry tarmac
const T0 = E.simulate(53, E.SIZES.l), locked = c => Math.max(Math.abs(c.wf || 0), Math.abs(c.wr || 0)) > 1.5;
function squeeze(kmh, p, steer, after) {   // brake from kmh holding the trigger at p (then `after`, from 0.6 s); returns the stop and whether a wheel locked
  const c = E.newCarState(T0); Object.assign(c, { x: 0, z: 0, h: 0, vx: kmh / 3.6, gear: 8 });
  for (let g = 7; g >= 1; g--) if (kmh < [108, 143, 177, 210, 243, 278, 313][g - 1]) c.gear = g;
  const dt = 1 / 240; let t = 0, lock = 0, late = 0;
  while (t < 1.2) {
    const want = after != null && t > 0.6 ? after : p, brk = clamp(want * Math.min(1, t / 0.12) + 0.03 * Math.sin(t * 6 * 2 * Math.PI), 0, 1);
    E.carStep(T0, c, { steer, thr: 0, brk, aids: 'off', shift: 0, brkGrip: true }, dt); t += dt;
    if (locked(c)) { lock += dt; if (t > 1) late += dt; }
    if (after == null && c.vx < kmh / 3.6 * 0.5 || c.vx < 3) break;
  }
  return { g: (kmh / 3.6 - c.vx) / t / 9.81, lock: lock > 0.03, late: late > 0.02 };
}
console.log(`\nController, driving aids off: how forgiving is the brake?`);
for (const [kmh, steer] of [[300, 0], [200, 0], [120, 0], [80, 0], [200, 0.5], [120, 0.5]]) {
  const runs = []; for (let p = 0.05; p <= 1.0001; p += 0.01) runs.push({ p, ...squeeze(kmh, p, steer) });
  const best = Math.max(...runs.filter(r => !r.lock).map(r => r.g)), lockAt = runs.find(r => r.lock), sweet = runs.filter(r => !r.lock && r.g >= best * 0.95).length / runs.length;
  let unlock = null; for (let q = 0.95; q >= 0; q -= 0.05) if (!squeeze(kmh, 1, steer, q).late) { unlock = q; break; }
  console.log(`  ${String(kmh).padStart(3)} km/h${steer ? ', turning' : '        '}  locks at ${lockAt ? (lockAt.p * 100).toFixed(0).padStart(3) + '%' : 'never'}   sweet spot ${(sweet * 100).toFixed(0).padStart(3)}% of travel   ease to unlock ${unlock == null ? 'n/a' : (unlock * 100).toFixed(0) + '%'}   best ${best.toFixed(2)} g`);
}
