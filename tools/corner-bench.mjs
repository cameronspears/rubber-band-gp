// Corner bench: how harsh are the circuits? Builds 45 drops (seeds 1-15 of each size) with the game's own track
// builder and racing line, and counts braking corners by their slowest speed.
//
//   node tools/corner-bench.mjs              measure index.html
//   node tools/corner-bench.mjs old.html     measure another version
//   node tools/corner-bench.mjs '' '{"rmin":30}'   try other ALIGN settings
import { readFileSync } from 'node:fs';
const [file, ov] = process.argv.slice(2), GAME = file || new URL('../index.html', import.meta.url);
const threeSrc = await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n');
const E = new Function('THREE', code + '\nreturn { simulate, trackOK, SIZES, ALIGN };')(module.exports);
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
