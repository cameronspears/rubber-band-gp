// Braking-line bench: robot drivers that only read the chevron colours drive the game's own car on 30 tracks.
// Each reacts to a colour change after its own delay: red brakes (at its own pedal depth), amber lifts, green floors it.
// It steers the racing line perfectly, so what goes wrong is down to the speed cues.
//
//   node tools/line-bench.mjs                  measure the braking line in index.html
//   node tools/line-bench.mjs old.html         measure another version (e.g. git show HEAD~1:index.html > old.html)
//
// Too-fast apexes: corners reached faster than the tyres can take them (summed over 30 tracks, per lap). Lower is more
// forgiving. Slower: median lap time against a perfect driver of the CPU drivers' plan.
import { readFileSync } from 'node:fs';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url);
const threeSrc = await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const hasLine = L.some(l => l.includes('// @line-start'));
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- CPU drivers'), pick(/^const AI =/), hasLine ? grab('// @line-start', '// @line-end') : ''].join('\n');
const E = new Function('THREE', code + `\nreturn { simulate, SIZES, newCarState, carStep, speedProfile, W, MU, CP, STEER, clamp${hasLine ? ', lineCues, line' : ''} };`)(module.exports);
const { W, MU, CP, STEER, clamp } = E;
// Colour of the chevron d ahead: 0 gas, 1 lift, 2 brake. Versions before lineCues() compared your speed with the plan there.
const cue = hasLine ? (T, c, d) => { E.lineCues(T, c); return E.line.cue[d]; }
  : (T, c, d) => { const v = Math.max(0, c.vx), vt = T.VT[(c.idx + d) % T.M]; return v > vt + 1 ? 2 : v > vt - 7 ? 1 : 0; };

function steerTo(T, c) {   // pure pursuit on the racing line
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
}
// Laps: the first is a standing start, the next three are timed. Apexes are counted on the middle two.
function drive(T, P) {
  if (hasLine) Object.assign(E.line, { stage: 'free', press: 1, peak: 0 });
  const c = E.newCarState(T), dt = 1 / 240, M = T.M, q = []; let t = 0, laps = -1, last = c.idx, t0 = 0, times = [], overs = 0, now = 0;
  while (laps < 3 && t < 600) {
    q.push([t + P.tau, cue(T, c, 1)]); while (q.length && q[0][0] <= t) now = q.shift()[1];
    const inp = { steer: steerTo(T, c), thr: now === 0 ? 1 : 0, brk: now === 2 && c.vx > 1.5 ? P.press : 0 };
    if (c.vx < 5 && now === 2) inp.thr = 0.3, inp.brk = 0;   // nobody stops dead on a red
    E.carStep(T, c, inp, dt); t += dt;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; }
    if (laps >= 1 && laps < 3 && c.idx !== last && T.apex.has(c.idx) && c.vx > T.lim[c.idx] + 0.5) overs++;
    last = c.idx;
  }
  return { lap: times.length === 3 ? times.reduce((a, b) => a + b) / 3 : NaN, overs: overs / 2 };
}
function refLap(T) {   // a perfect driver of the CPU drivers' full-pace plan
  const V = E.speedProfile(T, 0.97, 1.12), c = E.newCarState(T), dt = 1 / 240, M = T.M; let t = 0, laps = -1, last = c.idx, t0 = 0, times = [];
  while (laps < 2 && t < 600) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer: steerTo(T, c), thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0 }, dt); t += dt;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; } last = c.idx;
  }
  return times.reduce((a, b) => a + b) / times.length;
}
const TRACKS = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997 s-11 s-12 s-13 s-14 s-15 s-16 s-17 m-11 m-12 m-13 m-14 m-15 m-16 m-17 l-11 l-12 l-13 l-14 l-15 l-16'.split(' ');
const DRIVERS = [['quick', 0.2, 1], ['sharp', 0.28, 1], ['average', 0.35, 1], ['relaxed', 0.42, 1], ['slow', 0.5, 1], ['half brake', 0.35, 0.6]].map(([name, tau, press]) => ({ name, tau, press, overs: 0, gaps: [] }));
for (const code of TRACKS) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]), ref = refLap(T);
  T.lim = E.speedProfile(T, 1, 1); T.apex = new Set();   // apexes: the slowest point within 24 m either way, under 250 km/h
  for (let i = 0; i < T.M; i++) { let lo = T.lim[i] < 70; for (let k = -6; k <= 6 && lo; k++) if (T.lim[(i + k + T.M) % T.M] < T.lim[i]) lo = false; if (lo) T.apex.add(i); }
  for (const d of DRIVERS) { const r = drive(T, d); d.overs += r.overs; if (isFinite(r.lap)) d.gaps.push((r.lap / ref - 1) * 100); }
}
for (const d of DRIVERS) console.log(`${d.name.padEnd(11)} ${String(d.overs).padStart(6)} too-fast apexes   ${d.gaps.sort((a, b) => a - b)[d.gaps.length >> 1].toFixed(1).padStart(5)}% slower`);
