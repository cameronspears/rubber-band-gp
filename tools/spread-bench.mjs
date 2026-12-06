// Spread bench: why the field spreads out. Each Club race (8 CPU drivers) is run in full, then each driver alone from the
// same grid slot. Per finishing place: gap to the winner, the gap their solo times predict (pace), time lost to traffic,
// where they started, and the gap to the winner after laps 1 and 2.
//
//   node tools/spread-bench.mjs [game.html]      SEEDS=n grids per track (2), V=1 prints every race
import { game, cdnThree, three, run as engine } from './engine.mjs';
const E = engine(three(await cdnThree()), game(process.argv[2]).race(), `simulate, SIZES, newCarState, makeRace, raceStep, standings`);
const TR = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997'.split(' '), SEEDS = +(process.env.SEEDS || 2), DT = 1 / 240;
const mk = (T, k) => { const p = E.newCarState(T); p.drv = { name: 'You', code: 'YOU', talent: 3, cool: 0.9, pct: 3, grip: 0.92, react: 0.2, off: 0, side: 0, r: (n => () => (n = (n * 16807) % 2147483647) / 2147483647)(k + 7) }; return E.makeRace(T, 'club', p, 1000 + k); };
const run = R => { R.lapAt = R.cars.map(() => []); while (R.t < 600 && !R.cars.every(c => c.fin)) { const l0 = R.cars.map(c => c.lapN); E.raceStep(R, null, DT); R.cars.forEach((c, i) => { if (c.lapN > l0[i]) R.lapAt[i][c.lapN] = R.t;  }); } return R; };
const rows = Array.from({ length: 8 }, () => ({ gap: 0, solo: 0, lost: 0, grid: 0, n: 0 })); let k = 0;
for (const t of TR) for (let s = 0; s < SEEDS; s++, k++) {
  const T = E.simulate(+t.slice(2), E.SIZES[t[0]]), R = run(mk(T, k)), order = E.standings(R);
  const soloR = R.cars.map((c, i) => { const Q = mk(T, k); Q.cars = [Q.cars[i]]; run(Q); return Q; }), solo = soloR.map(Q => Q.cars[0].fin);
  const fastestSolo = Math.min(...solo), win = order[0].fin, w0 = R.cars.indexOf(order[0]);
  order.forEach((c, pos) => { const i = R.cars.indexOf(c), r = rows[pos]; r.gap += c.fin - win; r.solo += solo[i] - fastestSolo; r.lost += c.fin - solo[i]; r.grid += i + 1; r.n++; for (let l = 2; l <= 3; l++) { r['L' + l] = (r['L' + l] || 0) + ((R.lapAt[i][l] ?? NaN) - R.lapAt[w0][l]); } });
  if (process.env.V) console.log(t, s, order.map(c => `${c.drv.code}:${(c.fin - win).toFixed(1)}`).join(' '));
}
console.log('place  gap to winner  gap from solo pace  lost to traffic  started (grid place)   gap after lap 1, 2');
rows.forEach((r, p) => console.log(`P${p + 1}`.padEnd(7) + `${(r.gap / r.n).toFixed(1)} s`.padStart(13) + `${(r.solo / r.n).toFixed(1)} s`.padStart(20) + `${(r.lost / r.n).toFixed(1)} s`.padStart(17) + (r.grid / r.n).toFixed(1).padStart(21) + '   ' + [2, 3].map(l => (r['L' + l] / r.n).toFixed(1)).join('  ')));
