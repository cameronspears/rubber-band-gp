// Seed hunt: drop thousands of bands through the game's own physics and track builder, measure every circuit against
// 20 real F1 circuits, and write the standout band of each kind into FEATURED in index.html. Nothing to install
// (three.js and the real circuits come from a CDN).
//
//   node tools/seed-hunt.mjs           hunt and rewrite FEATURED. After a change to the drop it re-drops only the bands that
//                                      were near real F1 last time (about 5 minutes on 4 cores); a picker change takes seconds
//   node tools/seed-hunt.mjs --full    re-drop all 25,500 bands (about 80 minutes on 4 cores)
//   node tools/seed-hunt.mjs check     re-measure the current FEATURED bands: run after any change to the drop
//
// The drop is bit-for-bit the same in every engine (see "Every device drops the same band" in the README), so what
// Node measures here is what every browser drops. Measured drops are kept in tools/.seed-cache.json, keyed by the exact
// game code that made them: change that code and the cache starts again, keeping only how near real F1 each band was.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';

const GAME = new URL('../index.html', import.meta.url), CACHE = new URL('./.seed-cache.json', import.meta.url);
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js';
const DROPS = { s: 500, m: 1000, l: 24000 };   // seeds 1..n of each size. Large bands make 4 to 7 km laps, as F1 does, so most drops are large

// The game's own code, cut out of index.html: maths helpers, drop physics, track builder, racing line, braking model.
// FEATURED and the comment above it are left out: they are this tool's output, so writing them must not throw away the cache.
function engineCode() {
  const L = readFileSync(GAME, 'utf8').replace(/(\/\/ Featured tracks:.*\n)*const FEATURED = \[\n[\s\S]*?\n\];/, '').split('<script>').pop().split('</script>')[0].split('\n');
  const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
  const pick = re => L.filter(l => re.test(l)).join('\n');
  return [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
    pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n');
}
function engine(threeSrc, code) {
  const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
  return new Function('THREE', code + '\nreturn { simulate, trackOK, racingLine, angDiff, SIZES, DS };')(module.exports);
}

// Everything the picker needs from one drop.
function measure(E, size, seed, map) { const T = E.simulate(seed, E.SIZES[size]); return { code: size + '-' + seed, size, ok: E.trackOK(T), ...stats(T, map) }; }
function stats(T, map) {
  const M = T.M, w = i => (i % M + M) % M, kmh = v => v * 3.6;
  let lap = 0; for (let i = 0; i < M; i++) lap += Math.hypot(T.LX[w(i + 1)] - T.LX[i], T.LZ[w(i + 1)] - T.LZ[i]) / Math.max(5, T.VT[i]);
  let brakes = 0, heavy = 0, minV = Infinity;   // braking zones: speed falls 60+ (heavy: 140+) km/h from a peak
  for (let i = 1, peak = T.VT[0], falling = false; i < 2 * M; i++) {
    const v = T.VT[w(i)], p = T.VT[w(i - 1)];
    if (v < p) falling = true; else if (v > p && falling) { falling = false; if (i >= M) { brakes += kmh(peak - p) > 60; heavy += kmh(peak - p) > 140; } peak = v; }
    if (v > peak && !falling) peak = v; if (i >= M) minV = Math.min(minV, v);
  }
  let net = 0, tot = 0; for (let i = 0; i < M; i++) { net += T.K[i] * T.ds; tot += Math.abs(T.K[i]) * T.ds; }
  let hair = 0; { const win = Math.round(120 / T.ds); for (let i = 0, cool = 0; i < M; i++) { let a = 0; for (let k = 0; k < win; k++) a += T.K[w(i + k)] * T.ds; if (cool > 0) cool--; else if (Math.abs(a) > 130 * Math.PI / 180) { hair++; cool = win; } } }   // 130°+ inside 120 m
  let ess = 0; for (let i = 0, last = 0, lastI = -999; i < 2 * M; i++) { const k = T.K[w(i)]; if (Math.abs(k) > 1 / 150) { const s = Math.sign(k); if (last && s !== last && (i - lastI) * T.ds < 80 && i >= M) ess++; last = s; lastI = i; } }   // flicks: real bends changing direction within 80 m
  const vm = T.VT.reduce((a, b) => a + b, 0) / M;
  const path = []; if (map) for (let i = 0; i < M; i += 2) path.push([Math.round(T.X[i]), Math.round(T.Z[i]), Math.round(T.L[i])]);   // L: bridge height above the ground   // whole metres: maps ignore last-digit noise
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < M; i++) { lo = Math.min(lo, T.G[i]); hi = Math.max(hi, T.G[i]); }   // climb: highest to lowest point of the ground the road runs on
  return { climb: Math.round(hi - lo), km: T.len / 1000, turns: T.turns, bridges: T.bridges,
    longest: Math.round(T.longest), avg: Math.round(kmh(T.len / lap)), minV: Math.round(kmh(minV)), vsd: Math.round(kmh(Math.sqrt(T.VT.reduce((a, b) => a + (b - vm) ** 2, 0) / M))),
    brakes, heavy, hair, ess, net: Math.round(net / (2 * Math.PI)), tot: +(tot / (2 * Math.PI)).toFixed(2), ...map && { path } };
}

// Real F1 circuits: centre lines from the TUM racetrack database (github.com/TUMFTM/racetrack-database), laid out the way
// buildTrack lays out a band and driven by this game's own car, so stats() measures them exactly as it measures a drop.
// Monza comes out at 1:16.9 and 271 km/h (real pole: about 1:18.8 and 264 km/h).
const REAL_URL = 'https://cdn.jsdelivr.net/gh/TUMFTM/racetrack-database@master/tracks/';
const REAL = { Austin: 'Austin', Budapest: 'the Hungaroring', Catalunya: 'Barcelona', Hockenheim: 'Hockenheim', Melbourne: 'Melbourne',
  MexicoCity: 'Mexico City', Montreal: 'Montreal', Monza: 'Monza', Nuerburgring: 'the Nürburgring', Sakhir: 'Bahrain', SaoPaulo: 'Interlagos',
  Sepang: 'Sepang', Shanghai: 'Shanghai', Silverstone: 'Silverstone', Sochi: 'Sochi', Spa: 'Spa', Spielberg: 'the Red Bull Ring',
  Suzuka: 'Suzuka', YasMarina: 'Yas Marina', Zandvoort: 'Zandvoort' };
function realTrack(E, csv) {
  const P = csv.trim().split('\n').filter(l => !l.startsWith('#')).map(l => l.split(',').map(Number));
  const n = P.length, cum = [0]; for (let i = 0; i < n; i++) { const b = P[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - P[i][0], b[1] - P[i][1])); }
  const len = cum[n], M = Math.round(len / E.DS), ds = len / M, X = new Float32Array(M), Z = new Float32Array(M), w = i => (i % M + M) % M;
  for (let i = 0, j = 0; i < M; i++) { const s = i * ds; while (cum[j + 1] < s) j++; const t = (s - cum[j]) / (cum[j + 1] - cum[j]), b = P[(j + 1) % n]; X[i] = P[j][0] + (b[0] - P[j][0]) * t; Z[i] = P[j][1] + (b[1] - P[j][1]) * t; }
  const K = new Float32Array(M), NX = new Float32Array(M), NZ = new Float32Array(M);
  for (let i = 0; i < M; i++) { const a = w(i - 2), b = w(i + 2), h = Math.atan2(Z[b] - Z[a], X[b] - X[a]);
    K[i] = E.angDiff(Math.atan2(Z[b] - Z[i], X[b] - X[i]), Math.atan2(Z[i] - Z[a], X[i] - X[a])) / (2 * ds); NX[i] = -Math.sin(h); NZ[i] = Math.cos(h); }
  let turns = 0, sign = 0, gap = 99, longest = 0, run = 0;   // counted as buildTrack counts them
  for (let i = 0; i < M; i++) { const k = K[i]; if (Math.abs(k) > 1 / 300) { if (Math.sign(k) !== sign || gap > 12) turns++; sign = Math.sign(k); gap = 0; } else gap++; }
  for (let i = 0; i < 2 * M; i++) { if (Math.abs(K[w(i)]) < 1 / 450) { run++; longest = Math.max(longest, Math.min(run, M)); } else run = 0; }
  const flat = new Float32Array(M), T = { M, ds, len, X, Z, NX, NZ, K, E: flat, G: flat, L: flat, GR: flat, KV: flat, turns, longest: longest * ds, bridges: 0 };
  E.racingLine(T); return T;
}

// How far a drop sits from real F1: the measures every real circuit is inside, each scaled by how much real circuits
// vary on it. `off` is 0 inside the range of all 20 on every measure; `like` is the real circuit nearest overall.
const F1 = { km: r => r.km, 'corners per km': r => r.turns / r.km, straight: r => r.longest, 'average speed': r => r.avg,
  'braking zones per km': r => r.brakes / r.km, 'heavy braking zones': r => r.heavy, 'turning per km': r => r.tot / r.km };
function f1Yardstick(real) {
  const R = Object.entries(F1).map(([k, f]) => { const v = real.map(f), m = v.reduce((a, b) => a + b) / v.length;
    return { k, f, lo: Math.min(...v), hi: Math.max(...v), sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) }; });
  const loop = r => Math.abs(r.net) === 1 || (r.net === 0 && r.bridges === 1);   // one loop, or a figure of eight on one bridge, as Suzuka is
  return {
    off: r => R.reduce((a, q) => a + Math.max(0, q.lo - q.f(r), q.f(r) - q.hi) / q.sd, 0) + Math.max(0, r.bridges - 1) + !loop(r),
    misses: r => R.filter(q => q.f(r) < q.lo || q.f(r) > q.hi).map(q => q.k).concat(r.bridges > 1 ? ['bridges'] : [], loop(r) ? [] : ['loop']),
    like: r => real.map(c => [c.name, Math.hypot(...R.map(q => (q.f(r) - q.f(c)) / q.sd))]).sort((a, b) => a[1] - b[1])[0],
  };
}

// One pick per kind: [title, score, note]. Every kind picks from drops shaped like a real circuit. Each band appears once.
const KINDS = [
  ['Grand prix', (r, Y) => -Y.off(r) * 5 - Y.like(r)[1], (r, Y) => `Shaped most like ${Y.like(r)[0]}, of 20 real F1 circuits`],
  ['Power circuit', r => r.avg + r.longest / 10, r => `${r.avg} km/h average and a ${r.longest} m straight`],
  ['Technical', r => r.turns / r.km, r => `${r.turns} corners in ${r.km.toFixed(1)} km`],
  ['Fast and flowing', r => r.avg * r.tot / r.km, r => `${r.turns} corners at a ${r.avg} km/h average`],
  ['Stop and go', r => r.heavy * 10 + r.brakes, r => `${r.heavy} heavy braking zones`],
  ['The esses', r => r.ess * 10 + r.turns / r.km, r => `${r.ess} quick left-right flicks`],
  ['Long lap', r => r.km, r => `${r.km.toFixed(1)} km round`],
  ['Rollercoaster', r => -Math.abs(r.climb - 100), r => `${r.climb} m from the top of the hill to the bottom, about as much as Spa`],
  ['Figure of eight', (r, Y) => r.net === 0 && r.bridges === 1 ? -Y.like(r)[1] : -Infinity, () => 'Crosses itself on one bridge, as Suzuka does'],
  ['Hairpins', r => r.hair * 10 + r.heavy, r => `${r.hair} hairpins`],
  ['Twisty', r => r.tot / r.km, r => `${Math.round(r.tot * 360 / r.km)}° of turning per km`],
];
// A change to the drop rarely moves a band far: across a day of road-height changes, 99% of bands kept their exact
// circuit, and every band inside real F1 afterwards had been within 0.93 of it before. So a hunt after a change
// re-drops only bands within NEAR of real F1 last time (about 1 in 20); --full re-drops every band.
const NEAR = 2;
const FIT = 0;   // kinds pick only from drops inside the range of all 20 real circuits on every measure (off 0)
function choose(all, real) {
  const Y = f1Yardstick(real), fit = all.filter(r => r.ok && Y.off(r) <= FIT), picks = [];
  for (const [title, score, note] of KINDS) {
    const best = fit.filter(r => !picks.some(p => p.code === r.code)).sort((a, b) => score(b, Y) - score(a, Y))[0];
    if (!best || score(best, Y) === -Infinity) continue;   // no drop of this kind this time
    const text = note(best, Y), tail = !/like|Suzuka/.test(text) ? `. Most like ${Y.like(best)[0]}` : '';
    picks.push({ ...best, title, note: (text + tail).replace(/'/g, '’'), misses: Y.misses(best) });
  }
  return picks;
}

// A 56 x 56 map of the circuit, simplified to stay small; raised decks get their own path.
function maps(path) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const sc = 48 / Math.max(x1 - x0, z1 - z0), S = path.map(([x, z, e]) => [(56 - (x1 - x0) * sc) / 2 + (x - x0) * sc, (56 - (z1 - z0) * sc) / 2 + (z - z0) * sc, e]);
  const rdp = (p, eps = 0.45) => { if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; let dm = 0, k = 0;
    for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[1] - a[1]) * p[i][0] - (b[0] - a[0]) * p[i][1] + b[0] * a[1] - b[1] * a[0]) / L; if (d > dm) { dm = d; k = i; } }
    return dm > eps ? rdp(p.slice(0, k + 1), eps).slice(0, -1).concat(rdp(p.slice(k), eps)) : [a, b]; };
  const d = pts => pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1).replace('.0', '') + ' ' + q[1].toFixed(1).replace('.0', '')).join('');
  const n = S.length, h = n >> 1, map = d(rdp(S.slice(0, h + 1)).concat(rdp(S.slice(h).concat([S[0]])).slice(1))) + 'Z';
  let up = '', run = [], start = Math.max(0, S.findIndex(q => q[2] <= 3));
  for (let k = 0; k <= n; k++) { const q = S[(start + k) % n]; if (q[2] > 3 && k < n) run.push(q); else if (run.length) { run.unshift(S[(start + k - run.length - 1 + n) % n]); run.push(q); up += d(rdp(run)); run = []; } }
  return { map, up };
}
const entry = p => { const { map, up } = maps(p.path); return `  { code: '${p.code}', title: '${p.title}', note: '${p.note}', map: '${map}', up: '${up}' },`; };

// Run measure() over many bands on every core.
async function measureAll(threeSrc, code, jobs) {
  const out = [], t0 = Date.now(); let next = 0;
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () => new Promise((done, fail) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: { threeSrc, code } });
    const feed = () => next < jobs.length ? wk.postMessage(jobs[next++]) : wk.terminate().then(done);
    wk.on('message', r => { out.push(r); if (out.length % 500 === 0) console.log(`${out.length} / ${jobs.length} drops, ${Math.round((Date.now() - t0) / 1000)} s`); feed(); });
    wk.on('error', fail); feed();
  })));
  return out;
}

if (!isMainThread) {
  const E = engine(workerData.threeSrc, workerData.code);
  parentPort.on('message', ([size, seed, map]) => parentPort.postMessage(measure(E, size, seed, map)));
} else {
  const threeSrc = await (await fetch(THREE_URL)).text(), code = engineCode();
  const html = readFileSync(GAME, 'utf8'), block = /const FEATURED = \[\n([\s\S]*?)\n\];/, now = html.match(block);
  if (!now) throw new Error('FEATURED not found in index.html');
  if (process.argv[2] === 'check') {
    const lines = now[1].split('\n'), codes = lines.map(l => /code: '([sml])-(\d+)'/.exec(l));
    const got = await measureAll(threeSrc, code, codes.map(m => [m[1], +m[2], true]));
    let stale = 0;
    for (const [i, line] of lines.entries()) {
      const r = got.find(g => g.code === codes[i][1] + '-' + codes[i][2]), map = maps(r.path), was = { map: /map: '([^']*)'/.exec(line)[1], up: /up: '([^']*)'/.exec(line)[1] };
      const bad = !r.ok ? 'no longer raceable' : map.map !== was.map || map.up !== was.up ? 'drops a different circuit' : '';
      if (bad) stale++; console.log(`${bad ? 'STALE' : 'ok   '} ${r.code.padEnd(7)} ${bad}`);
    }
    console.log(stale ? `${stale} featured tracks changed: run  node tools/seed-hunt.mjs  to hunt a new set.` : 'All featured tracks still drop as listed.');
    process.exitCode = stale ? 1 : 0;
  } else {
    const key = createHash('sha256').update(code + THREE_URL + JSON.stringify(REAL)).digest('hex').slice(0, 16), t0 = Date.now();
    const old = existsSync(CACHE) && JSON.parse(readFileSync(CACHE, 'utf8')), cache = old && old.key === key ? old : { key, drops: {}, real: null, last: old && old.last };
    const full = process.argv[2] === '--full', near = c => full || !cache.last || !(c in cache.last) || cache.last[c] <= NEAR;   // last: how far each band was from real F1 when last dropped
    if (!cache.real) {
      const E = engine(threeSrc, code);
      cache.real = await Promise.all(Object.entries(REAL).map(async ([file, name]) => ({ name, ...stats(realTrack(E, await (await fetch(REAL_URL + file + '.csv')).text())) })));
    }
    const codes = Object.entries(DROPS).flatMap(([size, n]) => Array.from({ length: n }, (_, i) => size + '-' + (i + 1)));
    const jobs = codes.filter(c => !cache.drops[c] && near(c)).map(c => [c[0], +c.slice(2)]);
    console.log(`${Object.keys(cache.drops).length} drops already measured, ${jobs.length} to drop${full ? '' : `, ${codes.filter(c => !cache.drops[c] && !near(c)).length} far from real F1 last time left out (--full drops them too)`}.`);
    for (const r of await measureAll(threeSrc, code, jobs)) cache.drops[r.code] = r;
    const Y = f1Yardstick(cache.real); cache.last = { ...cache.last }; for (const r of Object.values(cache.drops)) cache.last[r.code] = +Y.off(r).toFixed(2);
    writeFileSync(CACHE, JSON.stringify(cache));
    const all = codes.map(c => cache.drops[c]).filter(Boolean), picks = choose(all, cache.real);
    const paths = await measureAll(threeSrc, code, picks.map(p => [p.size, +p.code.slice(2), true]));
    for (const p of picks) p.path = paths.find(r => r.code === p.code).path;
    writeFileSync(GAME, html.replace(block, `const FEATURED = [\n${picks.map(entry).join('\n')}\n];`));
    console.log(`${all.filter(r => r.ok).length} of ${all.length} measured drops raceable first time, ${Math.round((Date.now() - t0) / 1000)} s. Featured tracks written to index.html:`);
    for (const p of picks) console.log(`  ${p.title.padEnd(19)} ${p.code.padEnd(7)} ${p.note}${p.misses.length ? `  [outside real F1 on: ${p.misses.join(', ')}]` : ''}`);
  }
}

