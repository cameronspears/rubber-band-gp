// Limit bench: is planLap() (the limit lap every rival's pace and yours is measured from) still true to driving the lap in the car itself?
// A perfect driver of the CPU drivers' plan laps 30 tracks in three weathers; prints driven / planLap per weather.
//
//   node tools/limit-bench.mjs           (V=1 for every track, WX=dry for one weather)

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url);
const CACHE = tmpdir() + '/three-0.147.0.min.js';
const threeSrc = existsSync(CACHE) ? readFileSync(CACHE, 'utf8') : await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
if (!existsSync(CACHE)) writeFileSync(CACHE, threeSrc);
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- CPU drivers'), pick(/^const AI =/)].join('\n');
const E = new Function('THREE', code + `\nreturn { simulate, SIZES, newCarState, carStep, speedProfile, brakeBack, W, MU, CP, STEER, FAST, clamp, wxInit, planLap };`)(module.exports);
const { W, MU, CP, STEER, clamp, FAST } = E;
function steerTo(T, c) {
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (T.wg ? T.wg[c.idx] : 1) * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
}
function refLap(T) {
  const V = E.speedProfile(T, 0.97, 1.12), c = E.newCarState(T), dt = 1 / 240, M = T.M; let t = 0, laps = -1, last = c.idx, t0 = 0, times = [];
  while (laps < 2 && t < 900) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer: steerTo(T, c), thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0 }, dt); t += dt;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; } last = c.idx;
  }
  return times.reduce((a, b) => a + b) / times.length;
}
const TRACKS = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997 s-11 s-12 s-13 s-14 s-15 s-16 s-17 m-11 m-12 m-13 m-14 m-15 m-16 m-17 l-11 l-12 l-13 l-14 l-15 l-16'.split(' ');
const WXS = (process.env.WX || 'dry,showers,storm').split(',');
const rat = {}; let simMs = 0, protoMs = 0, n = 0;
for (const code of TRACKS) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]);
  for (const wx of WXS) {
    E.wxInit(T, wx, +code.slice(2));
    let a = performance.now(); const ref = refLap(T); simMs += performance.now() - a;
    a = performance.now(); const p = E.planLap(T); protoMs += performance.now() - a; n++;
    (rat[wx] ||= []).push(ref / p);
    if (process.env.V) console.log(code, wx, ref.toFixed(2), p.toFixed(2), (ref / p).toFixed(4));
  }
}
for (const [wx, r] of Object.entries(rat)) { r.sort((a, b) => a - b); console.log(`${wx.padEnd(8)} sim/estimate: median ${r[r.length >> 1].toFixed(4)}  min ${r[0].toFixed(4)}  max ${r[r.length - 1].toFixed(4)}`); }
console.log(`cost per track: sim ${(simMs / n).toFixed(0)} ms, estimate ${(protoMs / n).toFixed(2)} ms`);
