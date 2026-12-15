// Steering bench: how fast the car answers the wheel. Drives the game's own physics headless on a flat open plain.
//   node tools/steer-bench.mjs [game.html]
// Turn-in: from straight ahead, steer to half or full lock (instantly like a stick, or ramped like the keys) and time
// how long until the car turns at 90% of the rate it settles at. Grip used: the steady cornering force as a share of the tyres' limit.
import { game, legacyKeyboard, selfThree, run } from './engine.mjs';
const E = run(selfThree(), game(process.argv[2] === '--hairpin' ? null : process.argv[2]).race(), `newCarState, carStep, MU, CP, STEER, clamp, simulate, SIZES, speedProfile, keySteer: typeof keySteer === "function" ? keySteer : null, locate, W`);
E.keySteer ??= legacyKeyboard;
const { MU, CP, clamp } = E, DT = 1 / 240, KMH = 3.6;
// node tools/steer-bench.mjs --hairpin
if (process.argv.includes('--hairpin')) hairpin();
else steering();

function steering() {
const flat = { M: 1, X: [0], Z: [0], NX: [0], NZ: [1], TX: [1], TZ: [0], E: [0], GR: [0], KV: [0], kerb: [0], GW: [0], GS: [0], ds: 1e9 };
const aLat = v => MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
function turnIn(aids, kmh, lock, keys) {
  const c = E.newCarState({ ...flat }); c.lat = 0; c.idx = 0; c.vx = kmh / KMH; c.gear = 8;
  let s = 0, thr = 0; const rs = [];
  for (let t = 0; t < 2.5; t += DT) {
    s = keys ? E.keySteer(s, lock, DT) : lock;    // the game's key ramp
    thr = clamp(thr + (kmh / KMH - c.vx) * 0.05, 0, 1);  // hold speed
    E.carStep(flat, c, { steer: s, steerKey: !!keys, thr, brk: 0, aids }, DT); c.lat = 0; c.idx = 0; rs.push(c.r);
  }
  const rEnd = rs.at(-1), t90 = rs.findIndex(r => r >= 0.9 * rEnd) * DT;
  return { t90, use: Math.abs(rEnd * c.vx) / aLat(c.vx) };
}
console.log('Turn-in time to 90% of the settled turn (ms) / grip used at the end');
console.log(''.padEnd(26) + ['full', 'some'].map(a => a.padStart(14)).join(''));
for (const kmh of [80, 160, 250]) for (const [lock, keys, label] of [[0.5, 0, 'half, stick'], [1, 0, 'full, stick'], [1, 1, 'full, keys']]) {
  const row = ['full', 'some'].map(a => { const r = turnIn(a, kmh, lock, keys); return `${Math.round(r.t90 * 1000)} ms ${Math.round(r.use * 100)}%`.padStart(14); });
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
    if (keys) { const k = (t * 5) % 1 < Math.abs(want) * (E.STEER.lim || 1) ? Math.sign(want) : 0; ks = E.keySteer(ks, k, DT); want = ks; }
    const steer = clamp(want, -1, 1), e = V[(c.idx + Math.round(v * 0.1 / T.ds) + 1) % M] - c.vx;
    E.carStep(T, c, { steer, steerKey: !!keys, thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 && c.vx > 1.5 ? clamp(-e * 0.6, 0, 1) : 0, aids }, DT); t += DT;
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
}

function hairpin() {
  const T = E.simulate(13, E.SIZES.s, true), apex = T.VT.indexOf(Math.min(...T.VT)), start = apex - 40, end = apex + 35;
  const setups = {
    stock: (s, k, dt) => legacyKeyboard(s, k, dt),
    game: (s, k, dt) => E.keySteer(s, k, dt),
    fast: (s, k, dt) => legacyKeyboard(s, k, dt, 12),
    slower: (s, k, dt) => legacyKeyboard(s, k, dt, 5),
    unwind: (s, k, dt) => legacyKeyboard(s, k, dt, !k ? 14 : s * k < 0 ? 18 : 7),
    instant: (s, k) => k,
    catch: (s, k, dt, c) => legacyKeyboard(s, k, dt, Math.abs(c.vy) > 0.06 * c.vx && (k - s) * c.vy > 0 ? 18 : undefined)
  };
  // A delayed driver taps left or right to follow the line and corrects slides. All four keys are binary.
  // Cadence, reaction delay and display frames use 240 Hz ticks. Score the whole approach and exit.
  function drive(ramp, aids, speed, cadence, reaction, frames) {
    const c = Object.assign(E.newCarState(T), { x: T.LX[start], z: T.LZ[start], idx: start, gear: 6, vx: speed / 3.6,
      h: Math.atan2(T.LZ[start + 1] - T.LZ[start], T.LX[start + 1] - T.LX[start]) });
    E.locate(T, c);
    let steer = 0, key = 0, gas = 0, brk = 0, debt = 0, peak = 0, wide = 0, error = 0, ticks = 0, slide = 0;
    const pending = [];
    for (; ticks < 15 * 240 && c.idx < end; ticks++) {
      if (!(ticks % cadence)) {
        const v = Math.max(c.vx, 2), j = c.idx + Math.round((10 + .35 * v + c.along) / T.ds);
        const dx = T.LX[j] - c.x, dz = T.LZ[j] - c.z, fy = dz * Math.cos(c.h) - dx * Math.sin(c.h);
        const limit = MU * (9.81 + .5 * 1.225 * CP.ClA * v * v / CP.m);
        const beta = Math.atan2(c.vy, v), want = 2 * fy * v * v / ((dx * dx + dz * dz) * limit);
        const e = T.VT[c.idx + Math.round((reaction + cadence / 2) * DT * v / T.ds) + 1] - v;
        debt += clamp(want + Math.sign(beta) * Math.max(0, Math.abs(beta) - .055) * 9, -1, 1);
        const k = Math.round(debt); debt -= k;
        pending.push([ticks + reaction, k, +(e > .5), +(e < -.5)]);
      }
      if (pending[0]?.[0] === ticks) [, key, gas, brk] = pending.shift();
      if (!(ticks % frames)) steer = ramp(steer, key, frames * DT, c);
      E.carStep(T, c, { steer, steerKey: true, thrKey: gas, brk, brkGrip: true, aids }, DT);
      const b = Math.abs(Math.atan2(c.vy, c.vx));
      peak = Math.max(peak, b); wide = Math.max(wide, Math.abs(c.lat));
      if (b > .09) slide += DT;
      error += Math.abs(c.lat - T.LO[c.idx]);
    }
    return { clean: +(c.idx === end && wide <= E.W / 2 && !c.wall), time: ticks * DT, peak: peak * 180 / Math.PI, slide, error: error / ticks };
  }
  console.log('S-13 hairpin   clean / runs   seconds   peak slip (deg)   seconds sliding (>0.09 rad)   mean line error (m)');
  for (const aids of ['some', 'full']) for (const [name, ramp] of Object.entries(setups)) {
    const runs = [];
    for (const speed of [210, 230, 250, 270]) for (const cadence of [16, 24, 32]) for (const delay of [16, 24, 32]) for (const frames of [2, 4]) runs.push(drive(ramp, aids, speed, cadence, delay, frames));
    const mean = k => runs.reduce((s, r) => s + r[k], 0) / runs.length;
    console.log(aids, name, runs.filter(r => r.clean).length, runs.length, mean('time').toFixed(3), mean('peak').toFixed(2), mean('slide').toFixed(3), mean('error').toFixed(3));
  }
}
