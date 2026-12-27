// Race bench: do the CPU drivers race like people? Runs whole races headless through the game's own physics and counts
// what a viewer would notice: cars touching (and whose fault), passes made, and time lost off the road or spinning.
// Four fields, 30 races each (10 tracks, 3 grids):
//   cpu   the player's car is a CPU driver too (8 CPU drivers, Club).
//   fast  the player is a blind robot on the racing line at 97% grip: faster than most of the field, never avoids anyone.
//         Tests whether rivals stay out of the way of a car that will hit them.
//   slow  the same blind robot at 80% grip: a slow car that won't move over. Tests passing a car that doesn't help.
//   mid   the blind robot at 86% grip, about 3.8% off the limit: a mid-pack player, slower than 5 of the 7 rivals. Do the
//         faster ones fight their way past?
// A contact is two cars touching with 1 m/s or more of closing speed (one count per pair per second). Fault: the car
// behind in a nose-to-tail, otherwise the car that moved sideways into the other. Blind-robot faults are listed apart.
// Fight, CPU on CPU: passes per race after the first 20 s, seconds per race a driver 0.7% or more faster sits 6-25 m behind a slower
// one, seconds per race two cars run side by side, and finishing order against pace (Spearman, 1 = in pace order).
// Behind robot: seconds per race a CPU driver spends 5-20 m behind the robot, summed over the field (in mid, only drivers
// 0.7% or more faster than it). Robot passed: times per race a CPU driver passes the robot after the first 20 s.
//
//   node tools/race-bench.mjs              measure index.html
//   node tools/race-bench.mjs old.html     measure another version (git show HEAD~1:index.html > old.html)
//   PRO=1 ...                              rivals as they drive against a player on Experienced aids
//   FIELD=pro ...                          another field (default club)
//   MODE=cpu SEEDS=6 DETAIL=1 ...           one field, 6 grids per track, a line per rival-caused touch (DETAIL=bot: robot-caused)
//   MODE=cpu TRACKS=featured ...            race the same grids on every featured track (or give comma-separated band codes)
//   MODE=styles ...                         compare all seven rivals at identical speed, grip and reaction time
import { game, probeContact, selfThree, run } from './engine.mjs';
let code = game(process.argv[2]).race();
if (process.env.MODE === 'styles') {
  // A one-tick decision near the start of Knockout. Test what the driver
  // does with the same road and rival, independent of pace and qualifying.
  const E = run(selfThree(), code, 'RIVALS, aiInput, newLap');
  const M = 200, row = value => new Float64Array(M).fill(value);
  const choices = {};
  for (const rival of E.RIVALS) {
    function decide({ distance = 16, lat = 1, speed = 42, ahead = 38, turn = .006, slowAt = 0 } = {}) {
      const T = { M, ds: 4, len: 4*M, LO: row(0), LK: row(turn), LS: row(4), KV: row(0), GR: row(0),
        X: row(0).map((_, i) => 4*i), Z: row(0), NX: row(0), NZ: row(1), TX: row(1), TZ: row(0) };
      const d = { ...rival, grip: .91, react: .2, off: 0, side: 0, r: () => .8 };
      E.newLap(T, d);
      d.V = d.VF = row(speed + 2);
      if (slowAt) d.V[slowAt] = speed - 12;
      const me = { drv: d, idx: 0, h: 0, x: 0, z: 0, dist: 0, lat: 0, vx: speed, vy: 0, bp: 0, lapN: 1 };
      const other = { ...me, drv: null, idx: (M + Math.round(distance/4)) % M, x: distance, dist: distance, lat, vx: ahead };
      const input = E.aiInput({ T, cars: [me, other], t: 7 }, me, 1/240);
      return { brake: input.brk > 0, line: d.side < 0 ? 'outside' : d.side ? 'inside' : 'wait', cover: !!d.def };
    }
    choices[rival.code] = {
      earlyCover: decide({ distance: -35, ahead: 42, slowAt: 19 }).cover,
      defended: decide({ lat: 2, slowAt: 11 }).line,
      braking: decide({ distance: 28, lat: 3.3, speed: 61, ahead: 49, slowAt: 3 }).brake,
      rivalOutside: decide({ lat: -1 }).line, earlyPass: decide({ distance: 20 }).line,
      inTow: decide({ distance: 17, turn: 0 }).line === 'wait', rivalInside: decide().line,
    };
  }
  console.table(choices);
  const count = new Set(Object.values(choices).map(choice => JSON.stringify(choice))).size;
  console.log('Distinct driving patterns', count);
  process.exit(!process.argv[2] && count !== E.RIVALS.length ? 1 : 0);
}
if (process.env.PRO) code = code.replace("inp && inp.aids && inp.aids !== 'full'", 'true');   // PRO=1: rivals drive as they do against a player on Experienced aids
const hook = `const contacts = [], st = c => c.drv ? (c.drv.err != null ? 'ERR ' : '') + (c.drv.stuck > 1.5 ? 'STUCK ' : '') + 'off' + c.drv.off.toFixed(1) + ' side' + c.drv.side + (c.drv.def ? ' DEF' + c.drv.def : '') + ' vx' + c.vx.toFixed(0) + ' vy' + c.vy.toFixed(1) + ' lap' + c.lapN : 'P';`;
code = probeContact(code, `contacts.push({ t: R.t, a, b, vn, g: B.dist - A.dist, dlat: B.lat - A.lat, latvA: A.latv || 0, latvB: B.latv || 0, sA: st(A), sB: st(B) });`);
const E = run(selfThree(), code + '\n' + hook, `simulate, SIZES, newCarState, carStep, speedProfile, makeRace, raceStep, standings, W, MU, CP, STEER, clamp, angDiff, contacts, featured: typeof FEATURED === 'undefined' ? [] : FEATURED`);
const { W, MU, CP, STEER, clamp } = E, DT = 1 / 240, KMH = 3.6;
const beta = c => Math.atan2(c.vy, Math.max(Math.abs(c.vx), 0.1));

// The blind robot: perfect steering onto the racing line, its own speed plan, never looks at another car.
function blindInput(T, c, V) {
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  const steer = clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
  const e = V[(c.idx + Math.round(v * 0.1 / T.ds) + 1) % M] - c.vx;
  if (c.vx < 3 && Math.abs(c.lat) > W / 2) return { steer, thr: 0.5, brk: 0 };
  return { steer, thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 && c.vx > 1.5 ? clamp(-e * 0.6, 0, 1) : 0 };
}

const codes = process.env.TRACKS === 'featured' ? E.featured.map(f => f.code) :
  process.env.TRACKS?.split(',') || 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997'.split(' ');
if (!codes.length || codes.some(c => !/^[sml]-\d{1,6}$/.test(c))) throw Error('Expected band codes like m-204 or TRACKS=featured');
const TRACKS = codes.map(c => E.simulate(+c.slice(2), E.SIZES[c[0]]));
const SEEDS = +(process.env.SEEDS || 3);   // races per track, each a different grid and form
const MODES = (process.env.MODE || 'cpu,fast,slow,mid').split(',');
const BOT = { fast: 0.97, slow: 0.8, mid: 0.86 };   // the blind robot's grip in each field
console.log('field   contacts  CPU fault  robot fault  hard(>4 m/s)  passes  CPU spins  CPU off road  winner lap  behind robot  robot passed');
const fight = [];
for (const mode of MODES) {
  const tot = { botP: 0, held: 0, pass1: 0, stuck: 0, sbs: 0, rho: 0, n: 0, cpu: 0, bot: 0, hard: 0, pass: 0, spins: 0, off: 0, lap: 0 };
  for (const [index, T] of TRACKS.flatMap(T => Array.from({ length: SEEDS }, () => T)).entries()) {
    const k = process.env.TRACKS ? index % SEEDS : index;   // Keep the original ten-track benchmark unchanged.
    E.contacts.length = 0;
    const player = E.newCarState(T);
    if (mode === 'cpu') player.drv = { name: 'You', talent: 3, cool: 0.9, pct: 3, grip: 0.92, react: 0.2, off: 0, side: 0, r: (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(k + 7) };
    const R = E.makeRace(T, process.env.FIELD || 'club', player, 1000 + k), V = mode === 'cpu' ? null : E.speedProfile(T, BOT[mode], 1.12 * BOT[mode]);
    const spin = R.cars.map(() => false), seen = new Map(), cpuCar = i => R.cars[i].drv && (mode === 'cpu' || R.cars[i] !== player);
    while (R.t < 500 && !R.cars.every(c => c.fin)) {
      const before = R.cars.map(c => c.dist), lat0 = R.cars.map(c => c.lat);
      E.raceStep(R, V ? (R.t < 0.25 ? { steer: 0, thr: 0, brk: 0 } : blindInput(T, player, V)) : null, DT);   // the robot reacts to the lights like a person
      R.cars.forEach((c, i) => {
        c.latv = (c.lat - lat0[i]) / DT;
        if (!c.drv || (c === player && mode !== 'cpu')) return;
        const b = Math.abs(beta(c)), fast = Math.hypot(c.vx, c.vy) > 30 / KMH;
        if (fast && b > Math.PI / 4) { if (!spin[i]) tot.spins++; spin[i] = true; } else if (b < 0.2) spin[i] = false;
        if (mode !== 'cpu' && !player.fin) { let g = (player.dist - c.dist) % T.len; if (g < 0) g += T.len; if (g > 5 && g < 20 && (mode !== 'mid' || c.drv.grip > BOT.mid + 0.02)) tot.held += DT; }   // stuck behind the robot (in mid, only drivers clearly faster than it)
        if (Math.abs(c.lat) > W / 2 + 1.5) tot.off += DT;
      });
      for (let a = 0; a < R.cars.length; a++) for (let b = 0; b < R.cars.length; b++) if (a !== b && R.t > 2 && !R.cars[a].fin && !R.cars[b].fin) {   // a passes b on track
        const d0 = before[a] - before[b], d1 = R.cars[a].dist - R.cars[b].dist;
        if (d0 < 0 && d1 >= 0 && d1 < 30) { tot.pass++; if (R.cars[b] === player && mode !== 'cpu' && R.t > 20) tot.botP++; if (cpuCar(a) && cpuCar(b) && R.t > 20) tot.pass1++; }
      }
      if (R.t > 20) for (let a = 0; a < R.cars.length; a++) for (let b = 0; b < R.cars.length; b++) if (a !== b && cpuCar(a) && cpuCar(b) && !R.cars[a].fin && !R.cars[b].fin) {   // the fight, CPU on CPU after the start
        const A = R.cars[a], B = R.cars[b], g = B.dist - A.dist;
        if (g > 6 && g < 25 && A.drv.grip > B.drv.grip + 0.02) tot.stuck += DT;   // a clearly faster driver (0.7% or more) stuck behind a slower one
        if (a < b && Math.abs(g) < 5.7 && Math.abs(A.lat - B.lat) > 1.8) tot.sbs += DT;   // side by side
      }
    }
    for (const h of E.contacts) {
      if (-h.vn < 1) continue;
      const key = h.a + ',' + h.b, last = seen.get(key); if (last != null && h.t - last < 1) continue; seen.set(key, h.t);
      // fault: nose-to-tail → the car behind; side by side → whoever was moving sideways towards the other faster
      let f; if (Math.abs(h.g) > 3 && Math.abs(h.dlat) < 1.6) f = h.g > 0 ? h.a : h.b;
      else { const s = Math.sign(h.dlat) || 1, ta = h.latvA * s, tb = -h.latvB * s; f = ta >= tb ? h.a : h.b; }
      const robot = mode !== 'cpu' && R.cars[f] === player;
      if (process.env.DETAIL && (process.env.DETAIL === 'bot') === robot) { const F = R.cars[f], O = R.cars[f === h.a ? h.b : h.a]; console.log(mode, k, h.t.toFixed(1), Math.abs(h.g) > 3 && Math.abs(h.dlat) < 1.6 ? 'rear' : 'side', 'vn', (-h.vn).toFixed(1), 'g', h.g.toFixed(1), 'dlat', h.dlat.toFixed(1), 'latv', h.latvA.toFixed(1), h.latvB.toFixed(1), 'lap', F.lapN, 'idx', F.idx, 'other', O === player ? 'P' : 'C', '|F', f === h.a ? h.sA : h.sB, '|O', f === h.a ? h.sB : h.sA); }
      tot.n++; if (robot) tot.bot++; else tot.cpu++; if (-h.vn > 4) tot.hard++;
    }
    const fin = R.cars.filter((c, i) => cpuCar(i)), byPace = fin.slice().sort((a, b) => b.drv.grip - a.drv.grip), order = E.standings(R).filter(c => fin.includes(c)), nn = fin.length;
    tot.rho += 1 - 6 * fin.reduce((t, c) => t + (byPace.indexOf(c) - order.indexOf(c)) ** 2, 0) / (nn * (nn * nn - 1));   // finishing order against pace (Spearman)
    tot.lap += Math.min(...R.cars.filter(c => c.best).map(c => c.best));
  }
  const n = TRACKS.length * SEEDS;
  if (process.env.TRACKS) console.log(mode, n, 'races,', tot.pass1, 'passes after 20 s,', Math.floor(tot.sbs), 's side by side');
  console.log(`${mode.padEnd(8)}${String(tot.n).padStart(8)}${String(tot.cpu).padStart(11)}${String(mode === 'cpu' ? '-' : tot.bot).padStart(13)}${String(tot.hard).padStart(14)}${String(tot.pass).padStart(8)}${String(tot.spins).padStart(11)}${(tot.off.toFixed(0) + ' s').padStart(14)}${(tot.lap / n).toFixed(1).padStart(11)}${(mode === 'cpu' ? '-' : (tot.held / n).toFixed(0) + ' s').padStart(14)}${(mode === 'cpu' ? '-' : (tot.botP / n).toFixed(1)).padStart(12)}`);
  fight.push(`${mode.padEnd(8)}${(tot.pass1 / n).toFixed(1).padStart(12)}${((tot.stuck / n).toFixed(0) + ' s').padStart(16)}${((tot.sbs / n).toFixed(1) + ' s').padStart(15)}${(tot.rho / n).toFixed(2).padStart(12)}`);
}
console.log('\nfight   passes/race  held by slower  side by side  pace order   (CPU on CPU, after the first 20 s; per race)');
fight.forEach(l => console.log(l));
