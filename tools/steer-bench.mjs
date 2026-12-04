// Steering bench: how fast the car answers the wheel. Drives the game's own physics headless on a flat open plain.
//   node tools/steer-bench.mjs [game.html]
// Turn-in: from straight ahead, steer to half or full lock (instantly like a stick, or ramped like the keys) and time
// how long until the car turns at 90% of the rate it settles at. Grip used: the steady cornering force as a share of the tyres' limit.
import { readFileSync } from 'node:fs';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url);
const threeSrc = await (await fetch('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')).text();
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const (BAND_COLORS|TEAM_COLS)/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- Input')].join('\n');
const E = new Function('THREE', code + `\nreturn { newCarState, carStep, MU, CP, STEER, clamp, simulate, SIZES, speedProfile };`)(module.exports);
const { MU, CP, clamp } = E, DT = 1 / 240, KMH = 3.6;
const flat = { M: 1, X: [0], Z: [0], NX: [0], NZ: [1], TX: [1], TZ: [0], E: [0], GR: [0], KV: [0], kerb: [0], GW: [0], GS: [0], ds: 1e9 };
const aLat = v => MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
function turnIn(aids, kmh, lock, keys) {
  const c = E.newCarState({ ...flat }); c.lat = 0; c.idx = 0; c.vx = kmh / KMH; c.gear = 8;
  let s = 0, thr = 0; const rs = [];
  for (let t = 0; t < 2.5; t += DT) {
    s = keys ? Math.min(lock, s + (E.STEER.key || 4.5) * DT) : lock;    // the game's key ramp
    thr = clamp(thr + (kmh / KMH - c.vx) * 0.05, 0, 1);  // hold speed
    E.carStep(flat, c, { steer: keys ? s / (E.STEER.lim || 1) : s, thr, brk: 0, aids }, DT); c.lat = 0; c.idx = 0; rs.push(c.r);
  }
  const rEnd = rs.at(-1), t90 = rs.findIndex(r => r >= 0.9 * rEnd) * DT;
  return { t90, use: Math.abs(rEnd * c.vx) / aLat(c.vx) };
}
console.log('Turn-in time to 90% of the settled turn (ms) / grip used at the end');
console.log(''.padEnd(26) + ['full', 'some', 'off'].map(a => a.padStart(14)).join(''));
for (const kmh of [80, 160, 250]) for (const [lock, keys, label] of [[0.5, 0, 'half, stick'], [1, 0, 'full, stick'], [1, 1, 'full, keys']]) {
  const row = ['full', 'some', 'off'].map(a => { const r = turnIn(a, kmh, lock, keys); return `${Math.round(r.t90 * 1000)} ms ${Math.round(r.use * 100)}%`.padStart(14); });
  console.log(`${kmh} km/h, ${label}`.padEnd(26) + row.join(''));
}

// ---------- Human-like laps ----------
// A driver who reaches every corner at the braking line's speed (T.VT, what the green chevrons allow), steers the
// racing line by pure pursuit, but reacts 0.12 s late and steers with a stick or the keys. Pinned: share of corner time
// with the wheel at full lock (the wheel has nothing more to give: understeer you feel). Wide: time with 2 m or more
// outside the racing line. On keys the driver taps: holds the key for the share of each 0.2 s that the turn needs.
const W = 12;
function lap(T, keys, aids) {
  const c = E.newCarState(T), M = T.M, V = T.VT, delay = Math.round(0.12 / DT), q = [];
  let t = 0, laps = -1, last = c.idx, ks = 0, pin = 0, turn = 0, wide = 0, t0 = 0;
  while (laps < 2 && t < 300) {
    const v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
    const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
    const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aL = aLat(v), rMax = Math.min(aL * E.STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b));
    q.push(clamp(v * 2 * fy / (fx * fx + fy * fy) / rMax, -1.5, 1.5));
    let want = q.length > delay ? q.shift() : 0;
    if (keys) { const k = (t * 5) % 1 < Math.abs(want) * (E.STEER.lim || 1) ? Math.sign(want) : 0, rate = k === 0 ? 7 : Math.sign(k) !== Math.sign(ks) ? 9 : (E.STEER.key || 4.5); ks += clamp(k - ks, -rate * DT, rate * DT); want = ks / (E.STEER.lim || 1); }   // keys reach the grip, as in the game
    const steer = clamp(want, -1, 1), e = V[(c.idx + Math.round(v * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer, thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 && c.vx > 1.5 ? clamp(-e * 0.6, 0, 1) : 0, aids }, DT); t += DT;
    if (laps >= 0) { if (Math.abs(T.LK[c.idx]) > 0.004) { turn += DT; if (Math.abs(steer) >= 0.995) pin += DT; } if (Math.abs(c.lat - T.LO[c.idx]) > 2) wide += DT; }
    if (c.idx < last - M / 2) { laps++; if (laps === 0) t0 = t; } last = c.idx;
  }
  return { pin, turn, wide, lapT: (t - t0) / 2 };
}
const TRACKS = 's-573 m-772 l-53 s-11 s-12 s-13 l-11 l-13 s-226 m-1658 m-14 l-15'.split(' ').map(k => E.simulate(+k.slice(2), E.SIZES[k[0]]));
console.log('\nHuman-like laps at the green-chevron speed, 12 tracks x 2 laps, full aids (without them this robot spins): corner time pinned at full lock / time 2 m+ wide of the line');
for (const [name, keys] of [['stick', 0], ['keys', 1]]) {
  const row = ['full'].map(a => { let p = 0, tu = 0, w = 0, lt = 0; for (const T of TRACKS) { const r = lap(T, keys, a); p += r.pin; tu += r.turn; w += r.wide; lt += r.lapT; } return `${Math.round(p / tu * 100)}% pinned, ${Math.round(w)} s wide, laps ${lt.toFixed(1)} s`; });
  console.log(name.padEnd(8) + row.join('    '));
}
