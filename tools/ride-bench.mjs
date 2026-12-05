// Ride bench: how each circuit's hills feel from the cockpit. Builds tracks through the game's own code, works out how
// fast the car really gets to each point (the CPU drivers' braking line, capped by power and drag), and measures the
// load the road's own curve puts on the car there: 1 g on the flat, less over a crest, more in a dip.
//
//   node tools/ride-bench.mjs                    100 large drops (l-37, l-74 .. every 37th), totals
//   node tools/ride-bench.mjs l-3006 m-43        named drops, one line each
//
// Per drop:
//   load     lightest and heaviest load (g), over each point's wheelbase (8 m either side). Under 0 the car would fly
//   crest    tightest crest radius (m); FIA circuit rules size one at R = V²/15 (km/h), so 4,500 m at 260 km/h
//   grade    steepest climb between two road samples (a step shows as anything over the 18% limit)
//   clear    least height between two parts of the lap that cross (a bridge over a road: 8 m wanted)
import { readFileSync } from 'node:fs';
const GAME = new URL('../index.html', import.meta.url), THREE_SRC = new URL('../lib/three.min.js', import.meta.url);
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
globalThis.self = globalThis; new Function(readFileSync(THREE_SRC, 'utf8'))();
const E = new Function('THREE', [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n') + '\nreturn { prepareBand, lineSteps, SIZES, CP };')(globalThis.THREE);
const args = process.argv.slice(2), codes = args.length ? args : Array.from({ length: 100 }, (_, i) => `l-${37 * (i + 1)}`), out = [];
for (const c of codes) {
  const [sz, sd] = c.split('-'), T = E.prepareBand(+sd, E.SIZES[sz]).T; for (const _ of E.lineSteps(T));
  const M = T.M, ds = T.ds, w = i => (i % M + M) % M, g = 9.81, CP = E.CP, V = Float64Array.from(T.VT);
  for (let p = 0; p < 2; p++) for (let i = 0; i < 2 * M; i++) { const a = w(i), b = w(i + 1), v = Math.max(V[a], 5), acc = CP.P / (CP.m * v) - 0.5 * 1.225 * CP.CdA * v * v / CP.m - g * T.GR[a]; V[b] = Math.min(V[b], Math.sqrt(Math.max(0, V[a] * V[a] + 2 * Math.min(acc, 12) * ds))); }
  let lo = 9, hi = 0, crest = Infinity, grade = 0, clear = Infinity;
  for (let i = 0; i < M; i++) { const k = (T.E[w(i + 2)] - 2 * T.E[i] + T.E[w(i - 2)]) / (4 * ds * ds), n = 1 + k * V[i] * V[i] / g; lo = Math.min(lo, n); hi = Math.max(hi, n); if (k < 0) crest = Math.min(crest, -1 / k); grade = Math.max(grade, Math.abs(T.E[w(i + 1)] - T.E[i]) / ds);
    for (let j = i + 50; j < M; j++) if (M - j + i >= 50 && (T.X[i] - T.X[j]) ** 2 + (T.Z[i] - T.Z[j]) ** 2 < 64) clear = Math.min(clear, Math.abs(T.E[i] - T.E[j])); }
  out.push({ c, lo, hi, crest, grade, clear });
  if (args.length) console.log(`${c}: load ${lo.toFixed(2)} to ${hi.toFixed(2)} g, tightest crest ${Math.round(crest)} m, steepest ${(grade * 100).toFixed(1)}%, least clearance ${clear === Infinity ? '-' : clear.toFixed(1) + ' m'}`);
}
if (!args.length) { const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))], lo = out.map(r => r.lo), hi = out.map(r => r.hi);
  console.log(`${out.length} drops: would fly (load under 0) on ${lo.filter(v => v < 0).length}, under 0.5 g on ${lo.filter(v => v < 0.5).length}, over 2.5 g on ${hi.filter(v => v > 2.5).length}; median lightest ${q(lo, 0.5).toFixed(2)} g, heaviest ${q(hi, 0.5).toFixed(2)} g; steps (over 20%) on ${out.filter(r => r.grade > 0.2).length}; clearance under 7.5 m on ${out.filter(r => r.clear < 7.5).length}`); }
