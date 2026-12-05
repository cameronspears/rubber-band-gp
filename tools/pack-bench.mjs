// Pack bench: do you have to fight your way through the field all race? A blind robot (perfect steering on the racing
// line, never looks at another car) at grip G starts last, 3 races on each of 10 tracks. Rivals drive as they do when
// your aids are on Experienced. Prints where it finishes, its place at set times, and per tenth of the race its average place and
// the seconds it spends fighting: within a car's length beside a rival or up to 1 s behind one. Also how far behind the winner it finishes.
//   node tools/pack-bench.mjs                 Pro, robot at 97% grip on full aids
//   G=0.99 AIDS=pro FIELD=club SEEDS=6 node tools/pack-bench.mjs [other.html]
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
let code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const (BAND_COLORS|TEAM_COLS)/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'),
  grab('function nearestTrack(', '// ---------- Scenery'), grab('const MU = 1.75', '// ---------- Input')].join('\n');
code = code.replace("inp && inp.aids && inp.aids !== 'full'", 'true');
const E = new Function('THREE', code + `\nreturn { W, MU, CP, STEER, clamp, speedProfile, simulate, SIZES, newCarState, makeRace, raceStep, standings, gapTo };`)(module.exports);
const { W, MU, CP, STEER, clamp } = E;
function blindInput(T, c, V) {
  const M = T.M, v = Math.max(c.vx, 2), Ld = 9 + 0.4 * v; let j = c.idx, acc = -(c.along || 0); while (acc < Ld) { acc += T.ds; j = (j + 1) % M; }
  const lat = T.LO[j], dx = T.X[j] + T.NX[j] * lat - c.x, dz = T.Z[j] + T.NZ[j] * lat - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h);
  const fx = dx * ch + dz * sh, fy = -dx * sh + dz * ch, aLat = MU * (9.81 + 0.5 * 1.225 * CP.ClA * v * v / CP.m);
  const steer = clamp(v * 2 * fy / (fx * fx + fy * fy) / Math.min(aLat * STEER.lim / v, v * Math.tan(0.38) / (CP.a + CP.b)), -1, 1);
  const e = V[(c.idx + Math.round(v * 0.1 / T.ds) + 1) % M] - c.vx;
  if (c.vx < 3 && Math.abs(c.lat) > W / 2) return { steer, thr: 0.5, brk: 0 };
  return { steer, thr: e > 0 ? clamp(e * 2, 0, 1) : 0, brk: e < -0.3 && c.vx > 1.5 ? clamp(-e * 0.6, 0, 1) : 0 };
}
const TR = 'l-53 l-716 m-772 s-573 l-665 l-887 m-1658 s-226 m-1443 m-1997'.split(' ').map(c => E.simulate(+c.slice(2), E.SIZES[c[0]]));
const G = +(process.env.G || 0.97), SEEDS = +(process.env.SEEDS || 3), FIELD = process.env.FIELD || 'pro', DT = 1 / 120;
const B = 10, place = Array(B).fill(0), fightT = Array(B).fill(0), cnt = Array(B).fill(0); const at = [3, 6, 10, 15, 20, 30, 45, 60, 90], atP = at.map(() => 0); const finP = [], behind = [];
for (const [k, T] of TR.flatMap(T => Array.from({ length: SEEDS }, () => T)).entries()) {
  const P = E.newCarState(T);
  const R = E.makeRace(T, FIELD, P, 1000 + k), tl = [], V = E.speedProfile(T, G, 1.12 * G);
  while (R.t < 600 && !R.cars.every(c => c.fin)) {
    E.raceStep(R, R.t < 0.25 ? { steer: 0, thr: 0, brk: 0 } : { ...blindInput(T, P, V), aids: process.env.AIDS || 'full' }, DT);
    const st = E.standings(R), pl = st.indexOf(P) + 1;
    let fighting = false;
    for (const c of R.cars) if (!P.fin && c !== P && !c.fin) { const g = c.dist - P.dist; if (g > -6 && g < Math.max(8, P.vx * 1)) fighting = true; }
    tl.push([P.dist, pl, fighting]); at.forEach((t, i) => { if (Math.abs(R.t - t) < DT / 2) atP[i] += pl; });
  }
  const total = R.laps * T.len;
  for (const [d, pl, f] of tl) { const b = Math.min(B - 1, Math.max(0, Math.floor(d / total * B))); place[b] += pl; cnt[b]++; if (f) fightT[b] += DT; }
  finP.push(E.standings(R).indexOf(P) + 1);
  behind.push(P.fin - Math.min(...R.cars.map(c => c.fin || 1e9)));   // seconds behind the winner at the flag (0 if it won)
}
const n = TR.length * SEEDS;
console.log(`G ${G} ${FIELD}: finish place avg ${(finP.reduce((a, b) => a + b) / n).toFixed(2)}  wins ${finP.filter(p => p === 1).length}/${n}  dist ${[1,2,3,4,5,6,7,8].map(p => finP.filter(x => x === p).length).join(' ')}`);
console.log(`behind the winner at the flag: ${(behind.reduce((a, b) => a + b) / n).toFixed(1)} s on average, more than 5 s in ${behind.filter(b => b > 5).length} of ${n} races`);
console.log('place at s   ' + at.map((t, i) => t + ':' + (atP[i] / n).toFixed(1)).join('  '));
console.log('race tenth   ' + place.map((_, i) => String(i + 1).padStart(5)).join(''));
console.log('avg place    ' + place.map((p, i) => (p / cnt[i]).toFixed(1).padStart(5)).join(''));
console.log('fight s/race ' + fightT.map(f => (f / n).toFixed(0).padStart(5)).join(''));
