// Corner bench: how harsh are the circuits? Builds 45 drops (seeds 1-15 of each size) with the game's own track
// builder and racing line, and counts braking corners by their slowest speed.
//
//   node tools/corner-bench.mjs              measure index.html
//   node tools/corner-bench.mjs old.html     measure another version
//   node tools/corner-bench.mjs '' '{"rmin":30}'   try other ALIGN settings
//   node tools/corner-bench.mjs --regression [seed ...]   check all saved storm failures or specific small drops
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { game, selfThree, run } from './engine.mjs';
const [file, ov] = process.argv.slice(2), check = file === '--regression';
const E = run(selfThree(), game(check ? process.env.GAME : file).track(), 'simulate, prepareBand, racingLine, trackOK, SIZES, ALIGN, W, LAND');
if (check) {
  const seeds = ov==='--range' ? Array.from({length:+process.argv[5]},(_,i)=>+process.argv[4]+i*+(process.argv[6]||1)) : ov ? process.argv.slice(3).map(Number) : JSON.parse(readFileSync(new URL('./storm-seeds.json', import.meta.url)));
  let passed = 0;
  for (const seed of seeds) {
    const { T, B } = E.prepareBand(seed, E.SIZES.s);
    const errors = new Set();
    if (B.seed !== seed) errors.add('reroll');
    if (!E.trackOK(T)) errors.add('bridge clearance');
    for (let i = 0; i < T.M; i++) {
      const j = (i + 1) % T.M, a = (i + T.M - 1) % T.M;
      const dx = T.X[j] - T.X[i], dz = T.Z[j] - T.Z[i], d = Math.hypot(dx, dz);
      const incoming = Math.atan2(T.Z[i] - T.Z[a], T.X[i] - T.X[a]);
      const turn = Math.atan2(dz, dx) - incoming;
      // A 180-degree reversal hides in the signed curvature after smoothing. Check the raw chords too.
      if (!(d > .9 * T.ds && d <= 1.01 * T.ds)) errors.add('spacing');
      if (!(2 * Math.abs(Math.sin(turn / 2)) * (E.W / 2 + 4) <= d)) errors.add('inside radius');
      if (!(Math.abs(T.E[j] - T.E[i]) <= d * E.LAND.grade * 1.05)) errors.add('grade');
    }
    if (process.env.SHAPES) {
      E.racingLine(T);
      const hash = createHash('sha256');
      for(const a of [T.X,T.Z,T.E,T.LO,T.VT]) hash.update(Float64Array.from(a));
      appendFileSync(process.env.SHAPES,JSON.stringify({seed,track:hash.digest('hex').slice(0,16),errors:[...errors],refit:!!T.refit})+'\n');
    }
    if (errors.size) { console.error('s-' + seed, [...errors]); process.exitCode = 1; }
    else passed++;
  }
  console.log(passed + '/' + seeds.length + ' circuits passed');
} else {
if (ov) Object.assign(E.ALIGN, JSON.parse(ov));
const kmh = v => v * 3.6, rows = [];
for (const size of 'sml') for (let seed = 1; seed <= 15; seed++) {
  const T = E.simulate(seed, E.SIZES[size], true), M = T.M, w = i => (i % M + M) % M;
  const mins = [];   // a corner: the slowest point within 80 m either way, 40+ km/h under the fastest of the 400 m before it
  for (let i = 0; i < M; i++) { let lo = true; for (let k = -20; k <= 20 && lo; k++) if (T.VT[w(i + k)] < T.VT[i]) lo = false; if (!lo) continue;
    let hi = 0; for (let k = -100; k < 0; k++) hi = Math.max(hi, T.VT[w(i + k)]); if (kmh(hi - T.VT[i]) > 40) mins.push(kmh(T.VT[i])); }
  let lap = 0; for (let i = 0; i < M; i++) lap += Math.hypot(T.LX[w(i + 1)] - T.LX[i], T.LZ[w(i + 1)] - T.LZ[i]) / Math.max(5, T.VT[i]);
  let minR = Infinity; for (let i = 0; i < M; i++) minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(T.K[i])));
  rows.push({ km: T.len / 1000, corners: mins.length, slow: mins.filter(v => v < 120).length, vslow: mins.filter(v => v < 90).length, minV: Math.min(...mins, 999), avg: kmh(T.len / lap), minR, ok: E.trackOK(T) });
}
const sum = k => rows.reduce((a, r) => a + r[k], 0), km = sum('km'), med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
console.log(`Raceable: ${rows.filter(r => r.ok).length} of ${rows.length}
Braking corners per km: ${(sum('corners') / km).toFixed(2)}
  under 120 km/h: ${(sum('slow') / km).toFixed(2)}
  under 90 km/h: ${(sum('vslow') / km).toFixed(2)}
Slowest corner, median track: ${Math.round(med(rows.map(r => r.minV)))} km/h
Tightest radius, median track: ${Math.round(med(rows.map(r => r.minR)))} m
Lap average, median track: ${Math.round(med(rows.map(r => r.avg)))} km/h`);
}
