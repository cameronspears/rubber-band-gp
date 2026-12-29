// Escape bench: can a car leave the circuit? Builds each track in real Chrome and launches a car off the road every
// 12 m, both sides, three ways (a shallow slide at 216 km/h, 30 degrees at 108, and nearly square on at 90), with the
// game's own car physics and walls. An escape is a car that ends up
//   past   more than 2.5 m behind the barrier's line (or 25 m off the road where there is no barrier: a bridge has its
//          parapet, the pit lane its wall and garages, a tunnel its walls), or
//   drop   more than 1 m under the road beside it (a ditch or a bank inside the barrier).
// It also counts trees standing in a run-off trap or inside the barrier (there should be none).
// And it measures the highest the ground stands over the pit lane's tarmac (over 0.1 m fails: the lane is buried).
// Exits 1 if any track has any. The game must be served (python3 -m http.server 8765). One Chrome at a time.
// Also prints shelfFit [rounds, samples left changed]: buildScenery's regrade must leave the built road as it was.
//
//   node tools/escape-bench.mjs [url] [seed ...]      default http://localhost:8765 and every featured track
import { readFileSync } from 'node:fs';
import { launch, sleep } from './chrome.mjs';
const args = process.argv.slice(2), URL0 = args[0] && args[0].startsWith('http') ? args.shift() : 'http://localhost:8765';
const seeds = args.length ? args : [...readFileSync(new URL('../lib/game.js', import.meta.url), 'utf8').matchAll(/\{ code: '([sml]-\d+)', title:/g)].map(m => m[1]);
const CHECK = `(() => { const T = track, hw = W / 2, B = T.bars, out = [];
  const nl = (i) => (i % T.M + T.M) % T.M;
  for (let i = 0; i < T.M; i += 3) for (const s of [0, 1]) for (const [ang, v0] of [[0.15, 60], [0.5, 30], [1.2, 25]]) { const sg = s ? 1 : -1;
    const c = newCarState(T); const lat = sg * (hw - 1.5); c.x = T.X[i] + T.NX[i] * lat; c.z = T.Z[i] + T.NZ[i] * lat; c.idx = i; c.y = T.E[i];
    const th = Math.atan2(T.TZ[i], T.TX[i]), nh = Math.atan2(T.NZ[i] * sg, T.NX[i] * sg); c.h = th + ang * Math.sign(Math.sin(nh - th)); c.vx = v0; c.gear = 4;
    locate(T, c); let ev = null;
    for (let t = 0; t < 360; t++) { const inp = { thr: 0.6, brk: 0, steer: 0, aids: 'off' }; try { carStep(T, c, inp, 1 / 120); } catch (e) { ev = ['err', String(e).slice(0, 80)]; break; }
      const k = c.idx, ref = T.E[k];
      if (c.y < ref - 1.0 && Math.abs(c.lat) > hw) { ev = ['drop', +(ref - c.y).toFixed(1), +c.lat.toFixed(1), k]; break; }
      const b = B[c.lat > 0 ? 1 : 0]; let bo = 0, anyOk = false; for (let q = -2; q <= 2; q++) { const kk = nl(k + q); if (b.ok[kk]) { anyOk = true; bo = Math.max(bo, b.o[kk]); } } let pl = null; if (T.pitLane) for (let q = -8; q <= 8 && !pl; q++) pl = T.pitLane(nl(k + q)); if (pl && Math.sign(pl[0]) === Math.sign(c.lat) && Math.abs(c.lat) < Math.abs(pl[1]) + 3) continue; if (Math.abs(c.lat) > (b.ok[k] ? bo + 2.5 : hw + 25)) { ev = ['past', +c.lat.toFixed(1), k, b.ok[k] ? 1 : 0]; break; } }
    if (ev) out.push([i, sg, ang, ...ev]); }
  let trees = 0; for (const s of T.solid) { if (s.k !== 0 || s.sign || s.r < 0.45 || s.r > 0.55) continue;   // tree trunks (0.5 m circles) standing in a run-off trap or inside the barrier
    let bi = -1, bd = 1e9; for (let i = 0; i < T.M; i++) { const d = (T.X[i] - s.x) ** 2 + (T.Z[i] - s.z) ** 2; if (d < bd) { bd = d; bi = i; } } if (bd > 110 * 110 || Math.abs(s.y0 - T.groundAt(s.x, s.z)) > 3) continue;
    for (let q = -3; q <= 3; q++) { const i = nl(bi + q), dx = s.x - T.X[i], dz = s.z - T.Z[i]; if (Math.abs(dx * T.TX[i] + dz * T.TZ[i]) > T.ds) continue; const lat = dx * T.NX[i] + dz * T.NZ[i], sg = Math.sign(lat), a = Math.abs(lat), b = B[sg > 0 ? 1 : 0];
      if (T.GW[i] > 0 && T.GS[i] === sg && a < hw + 1.5 + T.GW[i] + 1 || b.ok[i] && a < b.o[i] - 0.5) { trees++; break; } } }
  let pit = 0; if (T.pitLane) for (let i = 0; i < T.M; i++) { const pl = T.pitLane(i); if (pl) for (const o of [pl[0], (pl[0] + pl[1]) / 2, pl[1]]) pit = Math.max(pit, T.groundAt(T.X[i] + T.NX[i] * o, T.Z[i] + T.NZ[i] * o) - T.E[i] - 0.05); }   // the hill over the pit lane's tarmac (m): its level ground was lost
  const runs = []; for (const r of out) { const l = runs[runs.length - 1]; if (l && l[1] === r[1] && r[0] - l[2] <= 3 && l[3] === r[3]) { l[2] = r[0]; l[4]++; } else runs.push([r[0], r[1], r[0], r[3], 1, r.slice(4)]); } return { n: out.length, trees, pit: +pit.toFixed(2), street: !!T.street, fit: T.shelfFit, svc: T.svc.map(r => r.on.reduce((a, b) => a + b, 0) * 4), runs: runs.slice(0, 40) }; })()`;
let bad = 0;
console.log('seed      escapes  trees  pit(m)  shelfFit  where (first sample, side, last sample, kind, count)');
for (const seed of seeds) {   // a fresh Chrome per track: a second track in the same one loads from a warm cache and can time out
  let chrome;
  try {
    chrome = await launch({ port: 9400 + Math.floor(Math.random() * 500), tag: 'esc-', tries: 300, soft: true, why: d => JSON.stringify(d).slice(0, 600),
      flags: ['--headless=new', '--window-size=1200,800', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
    const { send, ev, until } = chrome;
    await send('Runtime.enable'); await send('Page.navigate', { url: `${URL0}/?preload#${seed}` });
    if (!await until(`typeof phase !== 'undefined' && phase === 'pick'`, 60000)) throw new Error('did not load');
    await sleep(800); await ev(`document.getElementById('dropBtn').click()`);
    if (!await until(`phase === 'track'`, 240000)) throw new Error('track never built');
    const r = await ev(CHECK), left = r.fit ? r.fit[3] ?? r.fit[1] : 0;   // samples whose verge the shelf fit dug away (a bridge it lengthened is walled, and only listed)
    console.log(seed.padEnd(9), String(r.n).padStart(7), String(r.trees).padStart(6), String(r.pit).padStart(7), ' ', JSON.stringify((r.fit || []).slice(0, 2)).padEnd(8), r.runs.slice(0, 6).map(q => q.slice(0, 5).join(' ')).join(' | '));
    if (r.n || left || r.trees || r.pit > 0.1) bad++;
  } catch (e) { console.log(seed.padEnd(9), e.message); bad++; }
  await chrome?.close(); await sleep(500);
}
console.log(bad ? `${bad} track(s) failed` : 'all clear'); process.exit(bad ? 1 : 0);
