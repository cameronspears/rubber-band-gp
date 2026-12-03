// Weather bench: drives the game's own car, through its own physics, in the dry and in the wet, and checks the
// result against real F1 wet running.
//
//   node tools/weather-bench.mjs              measure index.html
//
// 1. Aquaplaning: the speed at which a front tyre loses half its grip, by water depth, for each tyre.
// 2. Braking from 200 km/h to a stop on a long straight, by condition.
// 3. Laps: a perfect driver of the CPU drivers' plan on 12 tracks, by condition: % slower than dry slicks, and how
//    often the car runs off (it should not: the plan must know the weather).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url);
const CACHE = tmpdir() + '/three-0.147.0.min.js';   // fetched once
const threeSrc = existsSync(CACHE) ? readFileSync(CACHE, 'utf8') : await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
if (!existsSync(CACHE)) writeFileSync(CACHE, threeSrc);
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- CPU drivers'), pick(/^const AI =/)].join('\n');
const E = new Function('THREE', code + `\nreturn { simulate, SIZES, newCarState, carStep, speedProfile, W, MU, CP, STEER, clamp, WX, TYRES, wxInit, wxPlan, aqLift, wetGrip, gallaway };`)(module.exports);
const { W, MU, CP, STEER, clamp, WX, TYRES } = E;

// 1. Aquaplaning speed: lowest speed at which the front tyre carries half its load on water.
console.log('Speed (km/h) where a front tyre is half afloat, by water standing above the texture:');
console.log('film     ' + Object.values(TYRES).map(t => t.name.padStart(14)).join(''));
for (const film of [0.25, 0.5, 1, 1.5, 2, 3, 4, 6]) {
  const row = Object.values(TYRES).map(t => { for (let v = 5; v < 120; v += 0.25) if (E.aqLift(t, WX.tex + film, v) >= 0.5) return (v * 3.6).toFixed(0); return '>430'; });
  console.log(`${film.toFixed(2)} mm ` + row.map(r => r.padStart(14)).join(''));
}
console.log('Check: smooth tyre in deep water floats near 78 km/h (Horne, ~150 kPa); wets clear 3.3 mm, inters 1.4 mm at 300 km/h (Pirelli).\n');

// Conditions: tyre and steady rain (mm/h) or a fixed state; the water is held still while the car drives.
const COND = [
  ['Dry, slicks', 'dry', null],
  ['Damp, inters', 'showers', 0],
  ['Rain 8 mm/h, inters', 'showers', 8],
  ['Rain 25 mm/h, inters', 'showers', 25],
  ['Storm 50 mm/h, wets', 'storm', 50],
  ['Rain 8 mm/h, slicks', 'slickwet', 8],
];
function setWeather(T, kind, I) {
  if (kind === 'dry') return E.wxInit(T, 'dry', 1);
  E.wxInit(T, kind === 'slickwet' ? 'showers' : kind, 1);
  if (kind === 'slickwet') T.wx.tyre = TYRES.slick;
  for (let c = 0; c < T.wx.W.length; c++) T.wx.W[c] = T.wx.F[c] > 0 ? (I === 0 ? WX.tex : Math.max(WX.tex * 0.8, T.wx.F[c] * (I / 25.4) ** 0.59)) : 0;
  T.wx.I = I; E.wxPlan(T);
}

// 2. Braking on a 3 km straight.
function straight() {
  const M = 800, ds = 4, f = n => new Float32Array(M).fill(n);
  const T = { M, ds, len: M * ds, X: Float32Array.from({ length: M }, (_, i) => i * ds), Z: f(0), E: f(0), GR: f(0), KV: f(0), K: f(0), NX: f(0), NZ: f(1), TX: f(1), TZ: f(0), kerb: new Uint8Array(M), GW: f(0), GS: f(0), over: new Uint8Array(M), s: Float32Array.from({ length: M }, (_, i) => i * ds) };
  Object.assign(T, { LO: f(0), LX: T.X, LZ: f(0), LS: f(ds), LK: f(0) });
  return T;
}
console.log('Braking 200 km/h to 0 on a straight (full pedal, ABS):');
for (const [name, kind, I] of COND) {
  const T = straight(); setWeather(T, kind, I);
  const c = Object.assign(E.newCarState(T), { x: 40, z: 0, h: 0, idx: 10, lat: 0, vx: 200 / 3.6, gear: 5 }); let t = 0, x0 = c.x;
  while (c.vx > 0.5 && t < 30) { E.carStep(T, c, { steer: 0, thr: 0, brk: 1 }, 1 / 240); t += 1 / 240; }
  console.log(`  ${name.padEnd(22)} ${(c.x - x0).toFixed(0).padStart(4)} m  ${t.toFixed(2)} s`);
}
console.log('Check: F1 from 200 km/h stops in ~65 m dry; this car (a fifth of the downforce) in 77 m. Wet roads stop ~1.5-2x longer.\n');

// 3. Laps.
function steerTo(T, c) {   // pure pursuit on the racing line, scaled to the grip the weather leaves
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (T.wg ? T.wg[c.idx] : 1) * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
}
function lap(T) {   // a perfect driver of the CPU drivers' full-pace plan: standing start, then two timed laps
  const V = E.speedProfile(T, 0.97, 1.12), c = E.newCarState(T), dt = 1 / 240, M = T.M; let t = 0, laps = -1, last = c.idx, t0 = 0, times = [], off = 0, wasOff = false;
  while (laps < 2 && t < 900) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer: steerTo(T, c), thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0 }, dt); t += dt;
    const isOff = Math.abs(c.lat) > W / 2 + 1; if (laps >= 0 && isOff && !wasOff) off++; wasOff = isOff;
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; } last = c.idx;
  }
  return { t: times.length ? times.reduce((a, b) => a + b) / times.length : NaN, off };
}
const TRACKS = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997 s-11 m-12'.split(' ');
const res = COND.map(() => ({ gaps: [], off: 0 }));
for (const code of TRACKS) {
  const T = E.simulate(+code.slice(2), E.SIZES[code[0]]); let dry;
  COND.forEach(([, kind, I], k) => { setWeather(T, kind, I); const r = lap(T); if (k === 0) dry = r.t; res[k].gaps.push((r.t / dry - 1) * 100); res[k].off += r.off; });
}
console.log(`Laps on ${TRACKS.length} tracks, perfect driver of the plan (median % slower than dry slicks; offs = times off the road, all tracks):`);
COND.forEach(([name], k) => { const g = res[k].gaps.filter(isFinite).sort((a, b) => a - b); console.log(`  ${name.padEnd(22)} ${g.length ? ('+' + g[g.length >> 1].toFixed(1) + '%').padStart(7) : '   n/a'}   offs ${res[k].off}`); });
console.log('Check: real F1 on intermediates runs ~10% slower than slicks; full wets in heavy rain ~15-20%; slicks on a wet track are undriveable.');
