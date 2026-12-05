// Terrain bench: drops bands through the game's own physics, track builder and ground grader, then counts the ways
// land, roads and bridges go wrong, so a change to the hills or the grading is judged by numbers, not by eye.
//
//   node tools/terrain-bench.mjs                 50 large drops (l-1 .. l-50), totals per defect
//   node tools/terrain-bench.mjs l-2829 m-204    named drops, with the worst spot of each defect (x, z) to look at
//   node tools/terrain-bench.mjs --n 200 --size m
//   node tools/terrain-bench.mjs l-2829 --dump g.json   also writes the ground grid, road and every defect spot, to draw
//
// Defects (each counted in road samples, 4 m apiece, or ground squares, 5 m, or pillars):
//   nan      ground squares with no height (NaN): every comparison below is false for them, so they'd hide defects
//   poke     ground above the tarmac anywhere across the road's width (land through the road)
//   ledge    road on the ground whose edge stands 0.5 m+ over the land with no other road within 40 m (not over an abutment's walled block): it gets a retaining
//            wall (groundEdges), but only because the grading failed, not because another road needs the room
//   deck     ground over a raised road's tarmac or parapet foot (land through a bridge; its slab is meant to sit in the bank)
//   hang     raised road off a span with nothing under its deck: 1 m+ of air and no pier within half a span (a floating deck);
//            the first sample behind an abutment stands on its 5 m block
//   pillar   a pier column whose foot stands 10 cm+ above the ground anywhere under it
//   underlump  under a span, land within 1.5 m of the deck's underside (a bridge sitting on the ground), past the
//            bank that tucks under each end
//   cliff    ground squares within 150 m of the road steeper than 1 in 1.5 (34 degrees, past grass's angle of repose)
//   crease   ground squares whose slope turns by more than 25% in one square (a fold: smooth land never does)
//   cliff@N  cliffs by distance from the centre line (20 m bins): beside the road, or out where the grading meets the hills
//   natCliff, natCrease  the same two over the same squares of the untouched hills: what the land was before grading
// The ground is the grid the game draws and the car stands on (groundOf): what you see is what is measured.
// Not measured: scenery pads (lakes, car parks, the pit lane and tunnel shelf) and the sea, added later by buildScenery.
import { readFileSync, writeFileSync } from 'node:fs';

const GAME = new URL('../index.html', import.meta.url), THREE_SRC = new URL('../lib/three.min.js', import.meta.url);
function engineCode() {   // as tools/seed-hunt.mjs: the game's own code, cut out of index.html
  const L = readFileSync(GAME, 'utf8').split('<script>').pop().split('</script>')[0].split('\n');
  const grab = (from, to) => { const a = L.findIndex(l => l.includes(from)), b = L.findIndex((l, i) => i > a && l.includes(to)); if (a < 0 || b < 0) throw new Error('index.html changed shape near: ' + from); return L.slice(a, b).join('\n'); };
  const pick = re => L.filter(l => re.test(l)).join('\n');
  return [pick(/^const (TAU|clamp|lerp|smooth|angDiff) /), grab('function rng(', 'const store'), grab('// ---------- World constants', 'const BAND_COLORS'),
    pick(/^const BAND_COLORS/), grab('const BAND_W = RB', '// ---------- Band rendering'), grab('const NAMES_A', '// ---------- Track meshes'), pick(/^const (MU|CP|BRAKE|AI|brakeAccel) =/)].join('\n');
}
globalThis.self = globalThis; new Function(readFileSync(THREE_SRC, 'utf8'))();   // the vendored build sets self.THREE, then its examples use it
const E = new Function('THREE', engineCode() + '\nreturn { prepareBand, groundOf, spansOf, pillarsOf, PIER, abutOf: typeof abutOf === \'function\' ? abutOf : null, retainOf: typeof retainOf === \'function\' ? retainOf : null, approachWalls: typeof approachWalls === \'function\' ? approachWalls : null, SIZES, W, LAND, DECK: typeof DECK === \'number\' ? DECK : 0.25 };')(globalThis.THREE);
const DECKH = E.DECK;   // how far above the land a road is built as a deck with parapets (the game's own DECK)

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const DUMP = opt('--dump', null), N = +opt('--n', 50), SIZE = opt('--size', 'l'), codes = args.length ? args : Array.from({ length: N }, (_, i) => `${SIZE}-${i + 1}`);

export function lint(T) {
  E.groundOf(T); E.spansOf(T);
  const M = T.M, hw = E.W / 2, g = T.groundAt, w = i => (i % M + M) % M, lapGap = (i, k) => Math.min(Math.abs(i - k), M - Math.abs(i - k));
  const D = { nan: 0, poke: 0, ledge: 0, deck: 0, hang: 0, pillar: 0, underlump: 0, cliff: 0, crease: 0, natCliff: 0, natCrease: 0 }, worst = {}, spots = [], at = (k, v, i, x, z) => { D[k]++; spots.push([k, Math.round(x), Math.round(z)]); if (!worst[k] || v > worst[k].v) worst[k] = { v: +v.toFixed(2), i, x: Math.round(x), z: Math.round(z) }; };
  const P = (i, o) => [T.X[i] + T.NX[i] * o, T.Z[i] + T.NZ[i] * o];
  // Piers, from the game's own pillarsOf: a column whose foot stands above the ground anywhere under it floats.
  const pillars = [], reach = Math.ceil(E.PIER.span / 2 / T.ds);   // a raised sample is held up by a pier within half a span
  for (const p of E.pillarsOf(T)) { pillars.push(p.i);
    for (const [x, z, gy] of p.cols) { const r = p.kind === 'hammer' ? 2 : 0.8; let miss = 0; for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) miss = Math.max(miss, gy - g(x + a, z + b));
      if (miss > 0.1) at('pillar', miss, p.i, x, z); } }
  const AW = E.approachWalls ? E.approachWalls(T) : null;   // a deck on its approach walls is held up (approachWalls, as the mesh builds them)
  const ledges = [];   // judged once the abutments' walled ground is known
  for (let i = 0; i < M; i++) {
    const e = T.E[i], raised = T.L[i] > DECKH;
    let poke = 0; for (let o = -hw; o <= hw; o += 2) { const [x, z] = P(i, o); poke = Math.max(poke, g(x, z) - e); }
    // another road crossing over or under is not this road's ground: skip samples near a different part of the lap within 12 m of height
    if (poke > 0.05) { const [x, z] = P(i, 0); at('poke', poke, i, x, z); }
    if (!raised) { let drop = 0; for (const s of [-1, 1]) { const [x, z] = P(i, s * (hw + 0.6)); drop = Math.max(drop, e - g(x, z)); } if (drop > 0.5) { const [x, z] = P(i, 0); if (T.gap(x, z, 40, j => lapGap(i, j) > 15) >= 40) ledges.push([drop, i, x, z]); } }
    else {
      const bot = e - 1.45; let up = -1e9, air = 0;   // up: ground over the road surface; air: gap under the slab
      for (let o = -(hw + 2.2); o <= hw + 2.2; o += 2) { const [x, z] = P(i, o); const gy = g(x, z); up = Math.max(up, gy - e); air = Math.max(air, bot - gy); }
      // a lower road under a span is not ground: only flag land, i.e. spots farther than hw + 1 from any other stretch
      if (up > 0.1) { const [x, z] = P(i, 0); if (T.gap(x, z, hw + 1, j => lapGap(i, j) > 12) >= hw + 1) at('deck', up, i, x, z); }
      if (T.span[i] === 1) { if (T.abut.some(([a]) => lapGap(a, i) <= 3)) continue; let up = 0; for (let o = -(hw + 2); o <= hw + 2; o += 2) { const [x, z] = P(i, o); up = Math.max(up, g(x, z) - (bot - 1.5)); } if (up > 0) { const [x, z] = P(i, 0); at('underlump', up, i, x, z); } }
      else if (air > 1 && !pillars.some(p => lapGap(p, i) <= reach) && !T.abut.some(([a, st]) => w(a + st) === i) && !(AW && AW[i])) { const [x, z] = P(i, 0); at('hang', air, i, x, z); }
    }
  }
  // Land shape: every ground square within 150 m of the road.
  const { H, x0, z0, c, nx, nz } = T.gg, sl = new Float32Array(nx * nz);
  for (let k = 0; k < H.length; k++) if (!(H[k] === H[k])) D.nan++;   // a square with no height at all: every other test would pass over it
  // Ground behind an abutment's wall or wings is walled, not open land: the step at its face isn't a slope anyone sees (abutOf, as the mesh builds it).
  const walled = new Uint8Array(nx * nz);
  if (E.abutOf) for (const [i, st] of T.abut || []) { const A = E.abutOf(T, i, st); if (!A) continue;
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const dx = x0 + a * c - A.x, dz = z0 + b * c - A.z, al = dx * T.TX[i] + dz * T.TZ[i], lt = dx * T.NX[i] + dz * T.NZ[i];
      if (Math.abs(al) <= 5 + c && Math.abs(lt) <= A.dh + (lt > 0 ? A.aR : A.aL)) walled[b * nx + a] = 1; } }
  if (E.retainOf) { const cv = E.retainOf(T).cover; for (let k = 0; k < cv.length; k++) if (cv[k]) walled[k] = 1; }   // and ground a retaining wall holds (retainOf, as the mesh builds it): steep there by design
  for (const [drop, i, x, z] of ledges) { if (walled[Math.round((z - z0) / c) * nx + Math.round((x - x0) / c)]) continue;   // an edge over an abutment's block or wing is its concrete wall
    at('ledge', drop, i, x, z); if (drop > 0.8) D['ledge>0.8'] = (D['ledge>0.8'] || 0) + 1; }
  for (let b = 1; b < nz - 1; b++) for (let a = 1; a < nx - 1; a++) { const k = b * nx + a; sl[k] = Math.hypot(H[k + 1] - H[k - 1], H[k + nx] - H[k - nx]) / (2 * c); }
  for (let b = 2; b < nz - 2; b++) for (let a = 2; a < nx - 2; a++) {
    const k = b * nx + a, x = x0 + a * c, z = z0 + b * c, d = T.gap(x, z, 150); if (d >= 150 || d < hw + 1 || walled[k]) continue;
    if (sl[k] > 1 / 1.5) { at('cliff', sl[k], -1, x, z); const bin = 'cliff@' + Math.min(120, Math.floor(d / 20) * 20); D[bin] = (D[bin] || 0) + 1;
      let ni = -1, nd = Infinity; for (let j = 0; j < M; j++) { const q = (T.X[j] - x) ** 2 + (T.Z[j] - z) ** 2; if (q < nd) { nd = q; ni = j; } }
      const other = T.gap(x, z, 150, j => lapGap(ni, j) > 25), raised = T.gap(x, z, 60, j => T.L[j] > DECKH) < 60;
      const why = raised ? 'cliff:bridge' : other < 150 ? 'cliff:two-roads' : 'cliff:one-road'; D[why] = (D[why] || 0) + 1; }
    const turn = Math.max(Math.abs(sl[k + 1] - sl[k - 1]), Math.abs(sl[k + nx] - sl[k - nx])) / 2;
    if (turn > 0.25) at('crease', turn, -1, x, z);
    const n = (u, v) => T.natAt(x + u, z + v), ns = q => Math.hypot(n(q + c, 0) - n(q - c, 0), n(q, c) - n(q, -c)) / (2 * c), nsz = q => Math.hypot(n(c, q + c) - n(-c, q + c), n(0, q + 2 * c) - n(0, q)) / (2 * c);
    if (ns(0) > 1 / 1.5) D.natCliff++;
    if (Math.abs(ns(c) - ns(-c)) / 2 > 0.25) D.natCrease++;
  }
  return { D, worst, spots, pillars: pillars.length };
}

const tot = {}, per = [];
const t0 = Date.now();
for (const code of codes) {
  const [sz, sd] = code.split('-'), p = E.prepareBand(+sd, E.SIZES[sz]), T = p.T;
  const r = lint(T); if (DUMP) { const { H, x0, z0, c, nx, nz } = T.gg; writeFileSync(DUMP, JSON.stringify({ x0, z0, c, nx, nz, H: Array.from(H, v => +v.toFixed(2)), X: T.X, Z: T.Z, L: Array.from(T.L), spots: r.spots })); }
  per.push({ code, venue: T.venue, ...r.D });
  for (const [k, v] of Object.entries(r.D)) tot[k] = (tot[k] || 0) + v;
  if (args.length) { console.log(`${code}${p.seed !== +sd ? ` (as ${sz}-${p.seed})` : ''}: ${T.name}, ${T.venue}, ${(T.len / 1000).toFixed(1)} km, ${T.bridges} bridge(s), ${r.pillars} pillars`);
    for (const [k, v] of Object.entries(r.D)) console.log(`  ${k.padEnd(10)}${String(v).padStart(6)}${r.worst[k] ? `   worst ${r.worst[k].v} at sample ${r.worst[k].i} (x ${r.worst[k].x}, z ${r.worst[k].z})` : ''}`); }
}
if (!args.length) {
  console.log(`${codes.length} drops (${codes[0]} .. ${codes.at(-1)}), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  for (const [k, v] of Object.entries(tot)) console.log(`  ${k.padEnd(10)}${String(v).padStart(8)}   in ${per.filter(p => p[k] > 0).length} of ${per.length} drops`);
  const bad = p => p.nan + p.cliff + p.hang + p.ledge + p.poke + p.deck + p.underlump + p.pillar;
  console.log('  worst: ' + per.slice().sort((a, b) => bad(b) - bad(a)).slice(0, 8).map(p => `${p.code} ${p.venue} ${bad(p)}`).join(', '));
}
console.log('JSON ' + JSON.stringify(args.length ? per : tot));
