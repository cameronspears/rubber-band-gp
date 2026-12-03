// Seed hunt: drop thousands of bands through the game's own physics and track builder, measure every circuit, and
// write the standout band of each kind into FEATURED in index.html. Nothing to install (three.js comes from the CDN).
//
//   node tools/seed-hunt.mjs           hunt 4,000 drops (about half an hour on 10 cores) and rewrite FEATURED
//   node tools/seed-hunt.mjs check     re-measure the current FEATURED bands: run after any change to the drop
//
// The drop is bit-for-bit the same in every engine (see "Every device drops the same band" in the README), so what
// Node measures here is what every browser drops.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const GAME = new URL('../index.html', import.meta.url);
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js';
const DROPS = { s: 1000, m: 2000, l: 1000 };   // seeds 1..n of each size

// The game's own code, cut out of index.html: maths helpers, drop physics, track builder, braking model.
function engine(threeSrc) {
  const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
  const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
  const pick = re => L.filter(l => re.test(l)).join('\n');
  const module = { exports: {} }; new Function('module', 'exports', threeSrc)(module, module.exports);
  const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
    pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n');
  return new Function('THREE', code + '\nreturn { simulate, trackOK, SIZES };')(module.exports);
}

// Everything the picker needs from one drop.
function measure(E, size, seed) {
  const T = E.simulate(seed, E.SIZES[size]), M = T.M, w = i => (i % M + M) % M, kmh = v => v * 3.6;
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
  const maxE = Math.max(...T.L), vm = T.VT.reduce((a, b) => a + b, 0) / M;
  const path = []; for (let i = 0; i < M; i += 2) path.push([Math.round(T.X[i]), Math.round(T.Z[i]), Math.round(T.L[i])]);   // L: bridge height above the ground   // whole metres: maps ignore last-digit noise
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < M; i++) { lo = Math.min(lo, T.G[i]); hi = Math.max(hi, T.G[i]); }   // climb: highest to lowest point of the ground the road runs on
  return { code: size + '-' + seed, size, ok: E.trackOK(T), climb: Math.round(hi - lo), km: T.len / 1000, turns: T.turns, bridges: T.bridges, decks: maxE > 20 ? 3 : maxE > 12 ? 2 : maxE > 4 ? 1 : 0,
    longest: Math.round(T.longest), avg: Math.round(kmh(T.len / lap)), minV: Math.round(kmh(minV)), vsd: Math.round(kmh(Math.sqrt(T.VT.reduce((a, b) => a + (b - vm) ** 2, 0) / M))),
    brakes, heavy, hair, ess, net: Math.round(net / (2 * Math.PI)), tot: +(tot / (2 * Math.PI)).toFixed(2), path };
}

// One pick per kind: [title, score, note]. `busy` (how much is going on, against bands of the same size) breaks ties.
const KINDS = [
  ['Spaghetti junction', r => r.bridges * 10 + r.busy, (r, n) => `${r.bridges} bridges, the most of ${n.toLocaleString('en')} drops`],
  ['Triple decker', r => (r.decks === 3) * 100 + r.bridges * 3 + r.busy, r => `Roads stacked ${['', 'one', 'two', 'three'][r.decks]} high`],
  ['Hairpin heaven', r => r.hair * 10 + r.busy, r => `${r.hair} hairpins in ${r.km.toFixed(1)} km`],
  ['The esses', r => r.ess * 10 + r.busy, r => `${r.ess} quick left-right flicks`],
  ['Stop and go', r => r.heavy * 10 + r.brakes * 2 + r.busy / 2, r => `${r.heavy} heavy braking zones`],
  ['Flat out', r => (r.turns >= 5) * r.avg + r.busy, r => `${r.avg} km/h average, the fastest found`],
  ['Drag strip', r => r.longest / r.km + r.busy * 5, r => `A ${r.longest} m straight`],
  ['The knot', r => r.tot / r.km * 100 + r.busy, () => 'The most turning per kilometre'],
  ['Coiled spring', r => Math.abs(r.net) * 100 + r.busy, r => `Wound round on itself ${Math.abs(r.net)} times`],
  ['Rollercoaster', r => r.climb + r.busy * 3, r => `${r.climb} m from the top of the hill to the bottom`],
  ['Big contrast', r => r.vsd + (300 - r.minV) / 4 + r.busy, r => `Fast sweepers, then a ${r.minV} km/h corner`],
];
function choose(all) {
  const ok = all.filter(r => r.ok), per = r => [r.bridges, r.decks, r.turns / r.km, r.hair, r.ess, r.brakes / r.km, r.vsd, r.climb];
  for (const size of 'sml') {   // z-scores within each size, capped so one rare stat can't swamp the rest
    const g = ok.filter(r => r.size === size), cols = per(g[0]).map((_, k) => g.map(r => per(r)[k]));
    const st = cols.map(v => { const m = v.reduce((a, b) => a + b) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1]; });
    for (const r of g) r.busy = per(r).reduce((a, v, k) => a + clamp((v - st[k][0]) / st[k][1], -3, 3), 0);
  }
  const picks = [];   // distinct bands, at most 4 of any size
  for (const [title, score, note] of KINDS) {
    const best = ok.filter(r => !picks.some(p => p.code === r.code) && picks.filter(p => p.size === r.size).length < 4).sort((a, b) => score(b) - score(a))[0];
    picks.push({ ...best, title, note: note(best, all.length) });
  }
  return picks;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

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
async function measureAll(threeSrc, jobs) {
  const out = [], t0 = Date.now(); let next = 0;
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () => new Promise((done, fail) => {
    const wk = new Worker(new URL(import.meta.url), { workerData: threeSrc });
    const feed = () => next < jobs.length ? wk.postMessage(jobs[next++]) : wk.terminate().then(done);
    wk.on('message', r => { out.push(r); if (out.length % 200 === 0) console.log(`${out.length} / ${jobs.length} drops, ${Math.round((Date.now() - t0) / 1000)} s`); feed(); });
    wk.on('error', fail); feed();
  })));
  return out;
}

if (!isMainThread) {
  const E = engine(workerData);
  parentPort.on('message', ([size, seed]) => parentPort.postMessage(measure(E, size, seed)));
} else {
  const threeSrc = await (await fetch(THREE_URL)).text();
  const html = readFileSync(GAME, 'utf8'), block = /const FEATURED = \[\n([\s\S]*?)\n\];/, now = html.match(block);
  if (!now) throw new Error('FEATURED not found in index.html');
  if (process.argv[2] === 'check') {
    const lines = now[1].split('\n'), codes = lines.map(l => /code: '([sml])-(\d+)'/.exec(l));
    const got = await measureAll(threeSrc, codes.map(m => [m[1], +m[2]]));
    let stale = 0;
    for (const [i, line] of lines.entries()) {
      const r = got.find(g => g.code === codes[i][1] + '-' + codes[i][2]), map = maps(r.path), was = { map: /map: '([^']*)'/.exec(line)[1], up: /up: '([^']*)'/.exec(line)[1] };
      const bad = !r.ok ? 'no longer raceable' : map.map !== was.map || map.up !== was.up ? 'drops a different circuit' : '';
      if (bad) stale++; console.log(`${bad ? 'STALE' : 'ok   '} ${r.code.padEnd(7)} ${bad}`);
    }
    console.log(stale ? `${stale} featured tracks changed: run  node tools/seed-hunt.mjs  to hunt a new set.` : 'All featured tracks still drop as listed.');
    process.exitCode = stale ? 1 : 0;
  } else {
    const jobs = []; for (const [size, n] of Object.entries(DROPS)) for (let s = 1; s <= n; s++) jobs.push([size, s]);
    const all = await measureAll(threeSrc, jobs), picks = choose(all);
    writeFileSync(GAME, html.replace(block, `const FEATURED = [\n${picks.map(entry).join('\n')}\n];`));
    console.log(`${all.filter(r => r.ok).length} of ${all.length} drops raceable first time. Featured tracks written to index.html:`);
    for (const p of picks) console.log(`  ${p.title.padEnd(19)} ${p.code.padEnd(7)} ${p.note}`);
  }
}
