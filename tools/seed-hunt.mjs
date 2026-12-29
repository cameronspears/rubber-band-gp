// Compare generated bands and real road courses using the same dry flying lap.
//   node tools/seed-hunt.mjs check                 verify the curated list offline
//   node tools/seed-hunt.mjs compare [codes...]   compare those bands (default: featured) to TUM
//   node tools/seed-hunt.mjs [--full]             hunt for candidates without overwriting the photos or notes
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { game, selfThree, run } from './engine.mjs';

const CACHE = new URL('./.seed-cache.json', import.meta.url);
const DROPS = { s: 1200, m: 2400, l: 24000 };
const source = game();
const engineCode = source.track().replace(/const FEATURED = \[\n[\s\S]*?\n\];/, '') + '\n' + source.grab('function maps(path)', 'const mapC =');
const E = run(selfThree(), engineCode, 'simulate, parseBand, tossCode, tossMotion, moveHand, handCode, bandAlloc, separateStrands, trackOK, racingLine, angDiff, SIZES, DS, planLap, trackMap');
function measure(code, details = false) {
  const band = E.parseBand(code);
  if (!band || band.weather !== 'dry') throw Error('Invalid dry track code ' + code);
  const T = E.simulate(band.seed, E.SIZES[band.size], undefined, band.toss);
  return {code, name:T.name, venue:T.venue, ok:E.trackOK(T), ...stats(T), ...details && E.trackMap(T)};
}

function stats(T) {
  const M = T.M, w = i => (i % M + M) % M, kmh = v => v * 3.6;
  // VT only caps speed. Include the time to accelerate out of each corner.
  const speed = new Float64Array(M), lap = E.planLap(T, speed);
  let brakes = 0, heavy = 0, minV = Infinity;   // braking zones: speed falls 60+ (heavy: 140+) km/h from a peak
  for (let i = 1, peak = speed[0], falling = false; i < 2 * M; i++) {
    const v = speed[w(i)], p = speed[w(i - 1)];
    if (v < p) falling = true; else if (v > p && falling) { falling = false; if (i >= M) { brakes += kmh(peak - p) > 60; heavy += kmh(peak - p) > 140; } peak = v; }
    if (v > peak && !falling) peak = v; if (i >= M) minV = Math.min(minV, v);
  }
  let net = 0, tot = 0; for (let i = 0; i < M; i++) { net += T.K[i] * T.ds; tot += Math.abs(T.K[i]) * T.ds; }
  let hair = 0; { const win = Math.round(120 / T.ds); for (let i = 0, cool = 0; i < M; i++) { let a = 0; for (let k = 0; k < win; k++) a += T.K[w(i + k)] * T.ds; if (cool > 0) cool--; else if (Math.abs(a) > 130 * Math.PI / 180) { hair++; cool = win; } } }   // 130°+ inside 120 m
  let ess = 0; for (let i = 0, last = 0, lastI = -999; i < 2 * M; i++) { const k = T.K[w(i)]; if (Math.abs(k) > 1 / 150) { const s = Math.sign(k); if (last && s !== last && (i - lastI) * T.ds < 80 && i >= M) ess++; last = s; lastI = i; } }   // flicks: real bends changing direction within 80 m
  return { climb: Math.round(Math.max(...T.E) - Math.min(...T.E)), km: T.len / 1000, turns: T.turns, bridges: T.bridges,
    longest: Math.round(T.longest), avg: Math.round(kmh(T.len / lap)), minV: Math.round(kmh(minV)),
    brakes, heavy, hair, ess, net: Math.round(net / (2 * Math.PI)), tot: +(tot / (2 * Math.PI)).toFixed(2) };
}

// TUM racetrack database (github.com/TUMFTM/racetrack-database). Exclude the Indianapolis oval.
const REAL_URL = 'https://cdn.jsdelivr.net/gh/TUMFTM/racetrack-database@master/tracks/';
const REAL = { Austin: 'Austin', Budapest: 'the Hungaroring', Catalunya: 'Barcelona', Hockenheim: 'Hockenheim', Melbourne: 'Melbourne',
  MexicoCity: 'Mexico City', Montreal: 'Montreal', Monza: 'Monza', Nuerburgring: 'the Nürburgring', Sakhir: 'Bahrain', SaoPaulo: 'Interlagos',
  Sepang: 'Sepang', Shanghai: 'Shanghai', Silverstone: 'Silverstone', Sochi: 'Sochi', Spa: 'Spa', Spielberg: 'the Red Bull Ring',
  Suzuka: 'Suzuka', YasMarina: 'Yas Marina', Zandvoort: 'Zandvoort', BrandsHatch: 'Brands Hatch',
  MoscowRaceway: 'Moscow Raceway', Norisring: 'Norisring', Oschersleben: 'Oschersleben' };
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

// How far a drop sits from real circuits: the measures every real circuit is inside, each scaled by how much real circuits
// vary on it. `off` is 0 inside the range of all 24 on every measure; `like` is the real circuit nearest overall.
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

async function references() {
  return Promise.all(Object.entries(REAL).map(async ([file, name]) => {
    const response = await fetch(REAL_URL + file + '.csv');
    if (!response.ok) throw Error(file + ': HTTP ' + response.status);
    return { name, ...stats(realTrack(E, await response.text())) };
  }));
}

function check(featured) {
  const seen = new Set();
  for (const f of featured) {
    const r = measure(f.code, true);
    const changed = ['metres', 'turns', 'straight', 'map', 'up', 'refit'].filter(k => f[k] !== r[k]);
    if (!r.ok) changed.push('overlapping roads');
    if (seen.has(r.code)) changed.push('duplicate');
    if (!existsSync(new URL('../textures/featured/' + f.code + '.webp', import.meta.url))) changed.push('missing photo');
    seen.add(r.code);
    console.log(f.code, r.name, changed.join(', ') || 'OK');
    if (changed.length) process.exitCode = 1;
  }
  if (!seen.size) throw Error('No featured tracks');
  // Saved laps and shared challenges depend on these throws producing the same road.
  for (const [swing, twist, key, metres, turns, motion, seed=24757] of [
    [0,0,'fl4',2608,11], [100,-100,'v0o',2511,7],
    // Same position, first flicked up and right, then released at rest.
    [-51,-25,'7nolpmmp7r0',2732,3,[.1026,.128,.2,.25]],
    [-51,-25,'7nolpmmi0i0',2522,8,[.1026,.128,0,0]],
    [-6,-26,'emw8amo3zpkdokjcm',2406,4,[-.27,.13,-.39,.21,-.12,.07,-.15],9873]
  ]) {
    const r = measure('s-'+seed+'-t'+key,true);
    if (E.tossCode(swing, twist, motion) !== key || !r.ok || r.metres !== metres || r.turns !== turns) throw Error(r.code + ' throw changed');
    console.log(r.code, r.name, 'OK');
  }

  // The first frame can arrive before the worker. Switch to its recording
  // mid-packet and check every pose, including the short last packet.
  const title = readFileSync(new URL('../lib/start.js', import.meta.url), 'utf8');
  const playback = title.slice(title.indexOf('let BUILDER'), title.indexOf('const gameParts'));
  const verify = run(selfThree(), engineCode+'\n'+playback, 'makeBand,bandStep,prepSteps,startBuild,buildPart,replayStep,use:b=>prep=b');
  const args=[9873,120,'emw8amo3zpkdokjcm'];
  const live=verify.makeBand(...args), exact=verify.makeBand(...args), job=verify.startBuild(...args);
  verify.use(job);
  for (let i=0;i<3;i++) { verify.replayStep(live); verify.bandStep(exact); }
  for (const packet of verify.prepSteps(...args)) if (packet) {
    verify.buildPart(job,packet);
    while (verify.replayStep(live)) {
      verify.bandStep(exact);
      for (const key of ['x','y','z','q']) if (live[key].some((v,i)=>v!==Math.fround(exact[key][i])))
        throw Error('Playback diverged at sample '+job.k);
    }
  }
  if (!exact.settled || Math.abs(live.t-exact.t)>1e-9) throw Error('Playback ended early');

  // The last touch event often repeats the previous coordinates.
  const spring=()=>({t:0,lag:0,speed:0});
  const g={x:0,z:0,vx:0,vz:0,t:0,at:.25,moved:true,xSpring:spring(),zSpring:spring()};
  const speed=t=>E.tossMotion(E.handCode(0,0,g,t))[2];
  E.moveHand(g,.09,0,30);
  E.moveHand(g,.09,0,48);
  if (speed(48)<=.2 || speed(260)!==0) throw Error('Flick and hold must give different releases');
  E.moveHand(g,-.09,0,66);
  if (speed(66)>=0) throw Error('The hand reversed but the band did not');

  // Two strands cross halfway between control points. Even a strike that
  // would reverse their order in one step must leave the upper one above.
  const B=E.bandAlloc(12,false);
  B.x[0]=B.px[0]=B.y[6]=B.py[6]=-.5;
  B.x[1]=B.px[1]=B.y[7]=B.py[7]=.5;
  B.pz[0]=B.pz[1]=1; B.z[0]=B.z[1]=-.05;
  B.q[0]=B.q[24]=1;
  E.separateStrands(B,0,6,1,.4);
  if (!(B.z[0]-B.z[6]>=.8)) throw Error('One strand cut through the other');
}

// Run measure() over many bands on up to four cores.
async function measureAll(jobs) {
  const out = [], t0 = Date.now(); let next = 0;
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), 4, jobs.length) }, () => new Promise((done, fail) => {
    const wk = new Worker(new URL(import.meta.url));
    const feed = () => next < jobs.length ? wk.postMessage(jobs[next++]) : wk.terminate().then(done);
    wk.on('message', r => { out.push(r); if (out.length % 500 === 0) console.log(`${out.length} / ${jobs.length} drops, ${Math.round((Date.now() - t0) / 1000)} s`); feed(); });
    wk.on('error', fail); feed();
  })));
  return out;
}

if (!isMainThread) {
  parentPort.on('message', code => parentPort.postMessage(measure(code)));
} else {
  const featured = run(null, source.grab('const FEATURED = [', '// Start solving the first drop'), 'FEATURED').FEATURED;
  const [mode, ...codes] = process.argv.slice(2);
  if (mode === 'check') check(featured);
  else if (mode === 'compare') {
    const Y = f1Yardstick(await references());
    for (const code of codes.length ? codes : featured.map(f => f.code)) {
      const r = measure(code);
      console.log(code, r.venue, r.km.toFixed(2), r.turns, r.longest, r.avg, r.brakes, r.heavy, r.bridges, Y.misses(r).join(', ') || 'OK');
      if (!r.ok || Y.misses(r).length) process.exitCode = 1;
    }
  } else {
    const key = createHash('sha256').update(engineCode + stats + JSON.stringify(REAL)).digest('hex').slice(0,16);
    const old = existsSync(CACHE) && JSON.parse(readFileSync(CACHE, 'utf8'));
    const cache = old?.key === key ? old : {key, drops:{}, real:await references(), last:old?.last || {}};
    const Y = f1Yardstick(cache.real);
    // Recheck the near misses after a physics change. --full includes the rest.
    const pool = Object.entries(DROPS).flatMap(([size,n]) => Array.from({length:n}, (_, i) => size + '-' + (24001 + i)));
    const jobs = pool.filter(c => !cache.drops[c] && (mode === '--full' || !(cache.last[c] > 2)));
    console.log(jobs.length, 'drops to measure');
    for (const r of await measureAll(jobs)) {
      cache.drops[r.code] = r;
      cache.last[r.code] = Y.off(r);
    }
    writeFileSync(CACHE, JSON.stringify(cache));
    const fit = Object.values(cache.drops).filter(r => r.ok && !Y.misses(r).length);
    for (const r of fit.sort((a,b) => a.venue.localeCompare(b.venue) || Y.like(a)[1] - Y.like(b)[1])) {
      console.log(r.code, r.venue, r.name, r.km.toFixed(2)+' km', r.turns+' turns', r.climb+' m rise', 'direction changes', r.ess, 'hairpins', r.hair, 'nearest', Y.like(r)[0]);
    }
    console.log(fit.length, 'candidates from', Object.keys(cache.drops).length, 'measured drops');
  }
}
