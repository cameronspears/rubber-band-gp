// Check braking cues against a dry lap of the featured tracks and 45 drops.
// Keep the original 45-drop sample for comparisons of run-off and kerb length.
//
//   Run-off  FIA Appendix O §7.8: run-off sits "principally on the exterior of the corners", typically 30 to 100 m
//            deep by approach and cornering speed. Sized here the way the FIA's CSAS sizes it in spirit: a car leaving
//            at its cornering speed v, 20 degrees out (Safety Bulletin 41: past 20 degrees a barrier must absorb, not
//            deflect), sliding across gravel at the game's own 0.7 g, needs v^2 sin 20 / (2 * 0.7 g) to stop, held to
//            the 30 to 100 m the FIA names. A corner here: any bend under 600 m radius taken over 80 km/h.
//   Kerbs    Kerbs go on the inside at the apex and the outside at the exit (FIA Circuit Drawing Standard 3.2 kerb
//            types; observed practice). A kerb on the outside of a bend's way in (12 m before it to its middle) is
//            where no circuit has one.
//
//   node tools/trackside-bench.mjs            measure index.html
//   node tools/trackside-bench.mjs old.html   measure another version
import { game, selfThree, run } from './engine.mjs';
const E = run(selfThree(), game(process.argv[2]).track(), 'simulate, SIZES, W, FEATURED, AI, planLap, trackOK, kerbSide: typeof kerbSide === "function" ? kerbSide : null');
const cues = { tracks:0, valid:0, stops:0, light:0, hard:0, missed:0, edges:0, gaps:0, both:0 };
function checkLap(T) {
  const M = T.M, lap = new Float64Array(M);
  E.planLap(T, lap);
  cues.tracks++;
  if (E.trackOK(T)) cues.valid++;
  function extreme(v, i, from, to, fn) {
    let x = v[(i+from+M)%M];
    for (let j=from+1; j<=to; j++) x = fn(x, v[(i+j+M)%M]);
    return x;
  }
  // Earlier versions picked zones from the speed limit inside buildScenery.
  // Compare both sets of planned zones before signs compete for available space.
  const zones = T.stops?.map(stop => stop.ap) || [];
  for (let i=0; i<M; i++) {
    if (!T.stops && T.VT[i] === extreme(T.VT,i,-25,25,Math.min) && extreme(T.VT,i,-90,-1,Math.max)-T.VT[i]>12) zones.push(i);
    if (T.kerb[i] === 3) cues.both++;
    if (Math.abs(T.LO[i]) >= E.AI.lim-.25 && Math.abs(T.K[i]) >= 1/600) {
      cues.edges++;
      if (!(E.kerbSide ? E.kerbSide(T,i,Math.sign(T.LO[i])) : T.kerb[i])) cues.gaps++;
    }
  }
  const approach = i => extreme(lap,i,-50,-1,Math.max);
  for (const i of zones) {
    cues.stops++;
    if (approach(i)-extreme(lap,i,-6,6,Math.min)<8) cues.light++;
  }
  for (let i=0; i<M; i++) {
    if (lap[i] !== extreme(lap,i,-25,25,Math.min) || approach(i)-lap[i]<=24) continue;
    cues.hard++;
    if (!zones.some(j => Math.min(Math.abs(i-j),M-Math.abs(i-j))<15)) cues.missed++;
  }
}
for (const {code} of E.FEATURED) checkLap(E.simulate(+code.slice(2), E.SIZES[code[0]], true));
const hw = E.W / 2, need = v => Math.min(100, Math.max(30, v * v * Math.sin(20 * Math.PI / 180) / (2 * 0.7 * 9.81)));
let n = 0, len = 0, meet30 = 0, meetNeed = 0, none = 0, fastN = 0, fastNone = 0, short = 0, kerbAll = 0, kerbWrong = 0, edgeUse = 0, edgeKerb = 0, fastUse = 0, fastKerb = 0, depthSum = 0, needSum = 0, street = 0;
for (const size of 'sml') for (let seed = 1; seed <= 15; seed++) {
  const T = E.simulate(seed, E.SIZES[size], true), M = T.M, w = i => (i % M + M) % M;
  checkLap(T);
  if (T.street) { street++; continue; }   // street circuits run between walls by design, as Monaco and Baku do
  n++; len += T.len;
  // The barrier on the outside: behind the trap (and 4 m for the tyre wall) where there is one, else 9 m off the edge (buildScenery's bars)
  for (let i = 0; i < M; i++) {
    const k = T.K[i], v = T.VT[i]; if (Math.abs(k) < 1 / 600 || v < 80 / 3.6) continue;
    const out = -Math.sign(k), trap = T.GW[i] > 0 && T.GS[i] === out, depth = trap ? 1.5 + T.GW[i] + 4 : 9, nd = need(v);
    short++; depthSum += depth; needSum += nd; if (depth >= 30) meet30++; if (depth >= nd - 0.5) meetNeed++; if (!trap) none++;
    if (v > 180 / 3.6) { fastN++; if (!trap) fastNone++; }
  }
  // Kerbs: on the outside of a bend (tighter than 220 m) from 12 m before it to its middle, its way in, is the wrong side
  const on = (i, sg) => E.kerbSide ? E.kerbSide(T, i, sg) : T.kerb[i], bend = i => Math.abs(T.K[i]) > 1 / 220 ? Math.sign(T.K[i]) : 0;
  for (let i = 0; i < M; i++) for (const sg of [-1, 1]) if (on(i, sg)) kerbAll++;
  // Kerb where the racing line runs at the road's edge (within 25 cm of as far out as it ever goes), in a bend under 600 m:
  // that is where a circuit lays it. Fast: the bends of 220 to 600 m radius.
  { let lim = 0; for (let i = 0; i < M; i++) lim = Math.max(lim, Math.abs(T.LO[i]));
    for (let i = 0; i < M; i++) { const o = T.LO[i], R = 1 / Math.max(1e-9, Math.abs(T.K[i])); if (Math.abs(o) < lim - 0.25 || R > 600) continue; const k = on(i, Math.sign(o)) ? 1 : 0; edgeUse++; edgeKerb += k; if (R > 220) { fastUse++; fastKerb += k; } } }
  for (let i = 0; i < M; i++) { const sg = bend(i); if (!sg || bend(w(i - 1)) === sg) continue;
    let n = 1; while (n < M && bend(w(i + n)) === sg) n++;
    for (let k = -3; k < n >> 1; k++) if (on(w(i + k), -sg)) kerbWrong++; }
}
const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
console.log(`Dry laps on ${cues.tracks} circuits, including ${E.FEATURED.length} featured (${cues.valid} passed track checks)
  Planned braking zones with less than 8 m/s lost: ${cues.light} of ${cues.stops}
  Stops losing over 24 m/s in 200 m with no zone within 60 m: ${cues.missed} of ${cues.hard}
  Missing kerbs where the line reaches the edge: ${cues.gaps} of ${cues.edges} samples
  Samples with kerbs on both sides: ${cues.both}\n`);
console.log(`${n} open-ground circuits (${street} street circuits skipped), ${(len / 1000).toFixed(0)} km
Run-off on the outside of corners (bends under 600 m radius, over 80 km/h), by length of corner:
  at least 30 m (typical range starts here): ${pc(meet30, short)}
  at least what its speed needs:          ${pc(meetNeed, short)}
  average depth vs average need:          ${(depthSum / short).toFixed(1)} m vs ${(needSum / short).toFixed(1)} m
  no run-off at all (grass, 9 m to wall): ${pc(none, short)}
  over 180 km/h with no run-off at all:   ${pc(fastNone, fastN)}
Kerbs on the outside of a corner's way in: ${pc(kerbWrong, kerbAll)} of all kerb length
Kerb where the line runs at the edge in a bend: ${pc(edgeKerb, edgeUse)} (fast bends, 220 to 600 m: ${pc(fastKerb, fastUse)})`);
