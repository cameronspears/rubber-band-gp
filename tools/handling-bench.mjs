// Handling bench: how the car behaves at and past the limit with each level of driving aids, and whether a driver can learn it.
// Drives the game's own physics headless (no walls), in three parts:
//   1. Moves: a steady corner, then one input changes. Does the car step out?
//   2. Robot drivers on 12 tracks, each with a different technique, following the CPU drivers' speed plan.
//      With full aids every technique should be safe; without, good technique should pay and clumsy technique spin.
//   3. Full races: the CPU field (always on full aids) must still get round cleanly.
//
//   node tools/handling-bench.mjs              measure index.html
//   node tools/handling-bench.mjs old.html     measure another version (e.g. git show HEAD~1:index.html > old.html)
//
// R n: n times a robot sat stuck (beached in gravel), faced the wrong way or wandered off for 3 s and pressed R to get
// back on track, as a player would.
// ! n: n runs never finished 3 laps in 400 s. A spin is the car more than 45° from where it's going above 30 km/h.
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
const E = new Function('THREE', code + `\nreturn { simulate, SIZES, newCarState, carStep, speedProfile, makeRace, raceStep, locate, RPM_MIN, W, MU, CP, STEER, clamp, angDiff };`)(module.exports);
const { W, MU, CP, STEER, clamp } = E, DT = 1 / 240, KMH = 3.6;
const beta = c => Math.atan2(c.vy, Math.max(Math.abs(c.vx), 0.1));
const fmt = (x, d = 1) => isFinite(x) ? x.toFixed(d) : '  -';

// Every way a run can go wrong, tallied as it happens.
function watch() {
  const w = { spins: 0, offT: 0, spinning: false };
  w.tick = c => {
    const b = Math.abs(beta(c)), fast = Math.hypot(c.vx, c.vy) > 30 / KMH;
    if (fast && b > Math.PI / 4) { if (!w.spinning) w.spins++; w.spinning = true; } else if (b < 0.2) w.spinning = false;
    if (Math.abs(c.lat) > W / 2 + 1.5) w.offT += DT;
  };
  return w;
}

// ---------- 1. Moves on a flat circle ----------
// A huge open track (no edges), the car held in a steady corner by a careful robot, then one change for 3 s.
const LEVELS = ['full', 'some', 'off'];
const flat = { M: 1, X: [0], Z: [0], NX: [0], NZ: [1], TX: [1], TZ: [0], E: [0], GR: [0], KV: [0], kerb: [0], GW: [0], GS: [0], ds: 1e9 };
function move(aids, v0, use, then) {
  const T = { ...flat }, c = E.newCarState(T), aLat = v => MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  c.lat = 0; c.idx = 0; c.vx = v0 / KMH; c.gear = 8;
  const rT = use * aLat(c.vx) / c.vx, rMax = () => Math.min(aLat(c.vx) * STEER.lim / c.vx, c.vx * Math.tan(0.38) / (CP.a + CP.b));   // a corner using `use` of the grip, at steady speed
  let st = 0, thr = 0;
  for (let t = 0; t < 4; t += DT) {
    st = clamp((rT + 2 * (rT - c.r) - 3 * beta(c) * c.vx / (CP.a + CP.b)) / rMax(), -1, 1); thr = clamp(thr + (v0 / KMH - c.vx) * 0.05, 0, 1);
    E.carStep(T, c, { steer: st, thr, brk: 0, aids }, DT); c.lat = 0; c.idx = 0;
  }
  const w = watch(), inp0 = { steer: st, thr }; let peak = 0;
  for (let t = 0; t < 3; t += DT) { E.carStep(T, c, { ...then(t, inp0), aids }, DT); c.lat = 0; c.idx = 0; w.tick(c); peak = Math.max(peak, Math.abs(beta(c))); }
  return { peak: peak * 180 / Math.PI, spun: w.spins > 0 };
}
const MOVES = [
  ['Lift mid-corner, 150 km/h, 90% grip', 150, 0.9, (t, i) => ({ steer: i.steer, thr: 0, brk: 0 })],
  ['Floor it mid-corner, 90 km/h, 80% grip', 90, 0.8, (t, i) => ({ steer: i.steer, thr: 1, brk: 0 })],
  ['Squeeze the throttle out, 90 km/h, 80% grip', 90, 0.8, (t, i) => ({ steer: i.steer * Math.max(0, 1 - t), thr: Math.min(1, t * 0.6), brk: 0 })],
  ['Stamp the brakes mid-corner, 200 km/h, 70%', 200, 0.7, (t, i) => ({ steer: i.steer, thr: 0, brk: 1 })],
  ['Trail the brakes in, 200 km/h, 40%', 200, 0.4, (t, i) => ({ steer: Math.min(1, i.steer + t), thr: 0, brk: Math.max(0, 0.9 - t * 0.6) })],
  ['Hold full brake to 60 km/h, straight, 250 km/h', 250, 0, (t, i, c) => ({ steer: 0, thr: 0, brk: 1 })],
  ['Yank full lock, 250 km/h', 250, 0, (t, i) => ({ steer: 1, thr: 1, brk: 0 })],
  ['Flick left-right, 180 km/h', 180, 0, (t, i) => ({ steer: t < 0.5 ? 1 : t < 1 ? -1 : 0, thr: 1, brk: 0 })],
];
console.log('\nMoves: car steady in a corner, then one input for 3 s. Peak slide angle, * = spun');
console.log(''.padEnd(48) + LEVELS.map(l => l.padStart(9)).join(''));
for (const [name, v, use, then] of MOVES) console.log(name.padEnd(48) + LEVELS.map(l => { const m = move(l, v, use, then); return (fmt(m.peak) + '°' + (m.spun ? '*' : ' ')).padStart(9); }).join(''));

// ---------- 2. Robot drivers ----------
// All steer the racing line by pure pursuit and chase the CPU drivers' full-pace speed plan. Only technique differs.
function pursuit(T, c) {
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  return clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
}
const DRIVERS = {
  // A learned driver on a pad: squeezes the throttle on, backs off when the rears spin or the car slides, eases the
  // brake when the wheels lock, and catches slides with opposite lock.
  learned: { grip: 0.97, feel: 1 },
  // Pad, smooth hands, but none of that feel: pedals straight from the speed plan, no catching slides.
  unlearned: { grip: 0.97, feel: 0 },
  // Keyboard: every pedal all or nothing, steering ramps like the game's keys, no catching slides.
  keyboard: { grip: 0.97, feel: 0, keys: true },
  // Keyboard, learned: taps the gas when the rears spin, lets off the brake when the wheels lock, catches slides.
  'keys, learned': { grip: 0.97, feel: 1, keys: true },
  // A wheel and pedals you set up: the pedal pushes newtons and no hidden help touches the car.
  'wheel, learned': { grip: 0.97, feel: 1, pedals: true },
};
function drive(T, P, V, aids) {
  const c = E.newCarState(T), M = T.M, w = watch(); let t = 0, laps = -1, last = c.idx, t0 = 0, times = [], ks = 0, sq = 0, stuck = 0, resets = 0;
  while (laps < 3 && t < 400) {
    const e = V[(c.idx + Math.round(Math.max(c.vx, 2) * 0.1 / T.ds) + 1) % M] - c.vx, b = beta(c);
    const v = Math.max(c.vx, 3), rMax = Math.min(MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m) * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), p = pursuit(T, c);
    let steer = p + P.feel * (2 * (1 + 4 * c.bp) * (p * rMax - c.r) / rMax - b * 3), thr = e > 0 ? clamp(e * 2, 0, 1) : 0, brk = e < -0.3 ? clamp(-e * 0.6, 0, 1) : 0;
    if (P.feel) {   // feel: hear the tyres and feel the rear through the seat
      const kr = Math.abs(c.wr || 0), kf = Math.abs(c.wf || 0);   // wheel slip: you hear it as the tyres start to squeal
      sq = thr > 0 ? Math.min(thr, sq + DT * 2) : 0; if (kr > 1) sq *= 1 - 4 * DT; thr = sq * clamp(1.6 - kr, 0, 1) * clamp(1 - 8 * (Math.abs(b) - 0.04), 0.2, 1);
      brk *= clamp(1.6 - Math.max(kf, kr), 0.2, 1);
    }
    if (P.keys) {
      const want = Math.abs(steer) < 0.15 ? 0 : Math.sign(steer), rate = want === 0 ? 7 : Math.sign(want) !== Math.sign(ks) ? 9 : (STEER.key || 4.5);
      ks += clamp(want - ks, -rate * DT, rate * DT); steer = ks / (STEER.lim || 1);   // keys reach the grip, as in the game
      thr = thr > 0.02 ? ((t * 5) % 1 < thr ? 1 : 0) : 0;   // a learned thumb taps; an unlearned one holds (thr is 1 then)
      brk = brk > 0.02 ? ((t * 5) % 1 < brk ? 1 : 0) : 0;
    }
    if (c.vx < 3 && t > 3) { const back = E.angDiff(c.h, Math.atan2(T.TZ[c.idx], T.TX[c.idx])); steer = clamp(-back * 2, -1, 1); thr = 0.5; brk = 0; }   // spun: point it back down the road
    const lost = Math.abs(E.angDiff(c.h, Math.atan2(T.TZ[c.idx], T.TX[c.idx]))) > 2 || Math.abs(c.lat) > W / 2 + 30;   // facing the wrong way, or wandered far off the road
    stuck = (c.vx < 3 || lost) && t > 3 ? stuck + DT : 0;
    if (stuck > 3) { const i = c.idx; Object.assign(c, { x: T.X[i], z: T.Z[i], h: Math.atan2(T.TZ[i], T.TX[i]), vx: 0, vy: 0, r: 0, steer: 0, bp: 0, gear: 1, eng: 'run', drive: 'slip', rpm: E.RPM_MIN, pend: 0 }); E.locate(T, c); stuck = 0; resets++; }   // stuck (beached in gravel): press R, as a player would
    E.carStep(T, c, P.keys ? { steer, thr, thrKey: thr, brk, brkGrip: true, aids } : { steer, thr, brk, brkGrip: !P.pedals, rig: P.pedals, aids }, DT); t += DT; w.tick(c);
    if (c.idx < last - M / 2) { laps++; if (laps >= 1) times.push(t - t0); t0 = t; }
    last = c.idx;
  }
  return { lap: times.length === 3 ? times.reduce((a, b) => a + b) / 3 : NaN, resets, ...w };
}
const TRACKS = 's-573 m-772 l-53 s-11 s-12 s-13 l-11 l-13 s-226 m-1658 m-14 l-15'.split(' ').map(k => E.simulate(+k.slice(2), E.SIZES[k[0]]));
console.log('\nRobot drivers, 12 tracks x 3 laps. Spins / time off the road / median lap against a learned driver with full aids');
console.log(''.padEnd(16) + LEVELS.map(l => l.padStart(28)).join(''));
const base = TRACKS.map(T => drive(T, DRIVERS.learned, E.speedProfile(T, 0.97, 1.12), 'full').lap);
for (const [name, P] of Object.entries(DRIVERS)) {
  const cells = LEVELS.map(aids => {
    let spins = 0, offT = 0, gaps = [], dnf = 0, resets = 0;
    TRACKS.forEach((T, k) => { const r = drive(T, P, E.speedProfile(T, P.grip, 1.12), aids); spins += r.spins; offT += r.offT; resets += r.resets; if (isFinite(r.lap)) gaps.push((r.lap / base[k] - 1) * 100); else dnf++; });
    gaps.sort((a, b) => a - b); const g = gaps[gaps.length >> 1];
    return `${spins}${resets ? ' R' + resets : ''}  ${fmt(offT, 0)} s  ${g >= 0 ? '+' : ''}${fmt(g)}%${dnf ? ' !' + dnf : ''}`.padStart(28);
  });
  console.log(name.padEnd(16) + cells.join(''));
}

// ---------- 3. Races ----------
console.log('\nCPU races (8 cars, Pro field, the "player" is a CPU driver 3% off the limit)   spins  off road  unfinished');
let rs = 0, ro = 0, rd = 0;
for (const [k, T] of TRACKS.slice(0, 6).entries()) {
  const player = { ...E.newCarState(T), drv: { name: 'You', talent: 3, cool: 0.9, pct: 3, grip: 0.92, react: 0.2, off: 0, side: 0, r: (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(k + 7) } };
  const R = E.makeRace(T, 'pro', player, 1000 + k), ws = R.cars.map(() => watch());
  while (R.t < 400 && !R.cars.every(c => c.fin)) { E.raceStep(R, null, DT); R.cars.forEach((c, i) => ws[i].tick(c)); }
  const s = ws.reduce((a, w) => a + w.spins, 0), o = ws.reduce((a, w) => a + w.offT, 0), d = R.cars.filter(c => !c.fin).length;
  rs += s; ro += o; rd += d;
}
console.log(`6 races${''.padEnd(73)}${String(rs).padStart(6)}${(fmt(ro) + ' s').padStart(10)}${String(rd).padStart(12)}`);
