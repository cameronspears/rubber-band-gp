// Trackside bench: is what lines the road where a real Grade 1 circuit would put it? Builds 45 drops (seeds 1-15 of
// each size) with the game's own track builder and racing line, and checks two things against FIA rules:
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
import { readFileSync } from 'node:fs';
const GAME = process.argv[2] || new URL('../index.html', import.meta.url);
const threeSrc = readFileSync(new URL('../lib/three.min.js', import.meta.url), 'utf8');
const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
const pick = re => L.filter(l => re.test(l)).join('\n');
const module = { exports: {} }; globalThis.THREE = module.exports; new Function('module', 'exports', threeSrc)(module, module.exports);
const code = [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
  pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n');
const E = new Function('THREE', code + '\nreturn { simulate, SIZES, W, runoffNeed: typeof runoffNeed === "function" ? runoffNeed : null, kerbSide: typeof kerbSide === "function" ? kerbSide : null };')(module.exports);
const hw = E.W / 2, need = v => Math.min(100, Math.max(30, v * v * Math.sin(20 * Math.PI / 180) / (2 * 0.7 * 9.81)));
let n = 0, len = 0, meet30 = 0, meetNeed = 0, none = 0, fastN = 0, fastNone = 0, short = 0, kerbAll = 0, kerbWrong = 0, depthSum = 0, needSum = 0, street = 0;
for (const size of 'sml') for (let seed = 1; seed <= 15; seed++) {
  const T = E.simulate(seed, E.SIZES[size], true), M = T.M, w = i => (i % M + M) % M;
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
  for (let i = 0; i < M; i++) { const sg = bend(i); if (!sg || bend(w(i - 1)) === sg) continue;
    let n = 1; while (n < M && bend(w(i + n)) === sg) n++;
    for (let k = -3; k < n >> 1; k++) if (on(w(i + k), -sg)) kerbWrong++; }
}
const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(0) + '%';
console.log(`${n} open-ground circuits (${street} street circuits skipped), ${(len / 1000).toFixed(0)} km
Run-off on the outside of corners (bends under 600 m radius, over 80 km/h), by length of corner:
  at least the FIA's 30 m:                ${pc(meet30, short)}
  at least what its speed needs:          ${pc(meetNeed, short)}
  average depth vs average need:          ${(depthSum / short).toFixed(1)} m vs ${(needSum / short).toFixed(1)} m
  no run-off at all (grass, 9 m to wall): ${pc(none, short)}
  over 180 km/h with no run-off at all:   ${pc(fastNone, fastN)}
Kerbs on the outside of a corner's way in: ${pc(kerbWrong, kerbAll)} of all kerb length`);
