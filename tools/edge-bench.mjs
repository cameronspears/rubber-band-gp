// Edge bench: does anything built beside the road hover over the ground? Builds each circuit in real Chrome and checks
// every 4 m of every edge (tarmac, kerbs, gravel traps, the pit lane) against what is actually drawn:
//   open   an edge you can see daylight under, from 4 m away at 0.4 m and 12 m away at 1.5 m (a ray from there to a
//          point just under the edge reaches it without hitting a face, a wall or the ground)
//   poke   the drawn ground showing through a strip (more than 2 cm above it)
//   sunk   the car (as the physics places it) under the surface it is on, past the kerb
// Exits 1 if any track has any. The game must be served (python3 -m http.server 8765).
//
//   node tools/edge-bench.mjs [url] [seed ...]      default http://localhost:8765, a dozen seeds across every venue
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
const args = process.argv.slice(2), URL0 = args[0] && args[0].startsWith('http') ? args.shift() : 'http://localhost:8765';
const seeds = args.length ? args : ['s-572', 'm-204', 'l-77', 's-1990', 'm-100', 'm-101', 'm-102', 'm-108', 'l-500', 's-300', 'm-111', 'm-119'];
const PORT = 9400 + Math.floor(Math.random() * 500), dir = mkdtempSync(tmpdir() + '/eb-');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--headless=new',
  '--window-size=1200,800', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill());
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0; const pend = new Map();
for (let i = 0; i < 50 && !ws; i++) { await sleep(200); try { const t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(t => t.type === 'page'); if (t) ws = new WebSocket(t.webSocketDebuggerUrl); } catch {} }
await new Promise(r => ws.onopen = r);
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('  page error:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails)); return m.result.result.value; };
const until = async (expr, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await ev(expr)) return true; } catch {} await sleep(250); } return false; };
const CHECK = `(() => { const T = track, hw = W / 2, DK = typeof DECK === 'number' ? DECK : 0.25, V = THREE.Vector3, rc = new THREE.Raycaster(), objs = [];
  trackGroup.traverse(o => { if (o.isMesh && !o.isInstancedMesh) objs.push(o); }); const all = objs.concat([hillMesh]);
  const down = (x, z, list, below = Infinity) => { rc.set(new V(x, 3000, z), new V(0, -1, 0)); rc.far = 6000; const h = rc.intersectObjects(list, false).filter(q => q.point.y <= below); return h.length ? h[0].point.y : null; };
  const r = { edges: 0, open: {}, poke: 0, sunk: 0 };
  for (let i = 0; i < T.M; i++) { const j = (i + 1) % T.M; if (T.L[i] > DK || T.L[j] > DK || (T.span && (T.span[i] || T.span[j]))) continue;
    for (const sg of [-1, 1]) {
      const trap = T.GW[i] > 0 && T.GW[j] > 0 && T.GS[i] === sg && T.GS[j] === sg, kb = T.kerb[i] && T.kerb[j], pit = T.pitLane && T.pitLane(i) && T.pitLane(j) && Math.sign(T.pitLane(i)[0]) === sg;
      const es = [['road', hw, hw, 1, ROAD_Y]];   // kind, offset at i and j, which way is open ground (1: away from the road), height over the road line
      if (kb) es.push(['kerb', hw + 1.5, hw + 1.5, 1, 0.09]);
      if (trap) { if (!kb) es.push(['gravel', hw + 1.5, hw + 1.5, -1, 0.03]); es.push(['gravel', hw + 1.5 + T.GW[i], hw + 1.5 + T.GW[j], 1, 0.03]); }
      if (pit) es.push(['pit', hw + 5.6, hw + 5.6, -1, 0.05], ['pit', hw + 19.5, hw + 19.5, 1, 0.05]);
      for (const [kind, oi, oj, way, yo] of es) {
        const ax = T.X[i] + T.NX[i] * sg * oi, az = T.Z[i] + T.NZ[i] * sg * oi, bx = T.X[j] + T.NX[j] * sg * oj, bz = T.Z[j] + T.NZ[j] * sg * oj, al = Math.hypot(bx - ax, bz - az);
        let ux = -(bz - az) / al, uz = (bx - ax) / al; if ((ux * T.NX[i] + uz * T.NZ[i]) * sg * way < 0) { ux = -ux; uz = -uz; }
        const at = (o, y = 0) => new V((ax + bx) / 2 + ux * o, y, (az + bz) / 2 + uz * o), Em = (T.E[i] + T.E[j]) / 2;
        const pin = at(-0.05), gin = down(pin.x, pin.z, [hillMesh]), top = down(pin.x, pin.z, objs, Math.max(Em, gin ?? -1e9) + 0.25); if (top == null || gin == null) continue;
        r.edges++; if (gin > top + 0.02) r.poke++;
        const pout = at(0.05), g = down(pout.x, pout.z, [hillMesh]); if (g == null || top - g < 0.03) continue;
        const gu = down(at(-0.15).x, at(-0.15).z, [hillMesh]); if (gu == null || top - gu < 0.03) continue;
        const P = at(-0.15, (top + gu) / 2);
        for (const [d, ht] of [[4, 0.4], [12, 1.5]]) { const po = at(d), go = down(po.x, po.z, [hillMesh]); if (go == null) continue; const O = at(d, go + ht), dv = P.clone().sub(O), L = dv.length();
          rc.set(O, dv.normalize()); rc.far = L; if (!rc.intersectObjects(all, false).some(h => h.distance < L - 0.03)) { r.open[kind] = (r.open[kind] || 0) + 1; break; } } }
      for (let L = hw + 1.6; L < hw + 40; L += 2) { const c = { x: T.X[i] + T.NX[i] * L * sg, z: T.Z[i] + T.NZ[i] * L * sg, h: 0, idx: i }; locate(T, c);
        if (c.idx === i && c.y < T.groundAt(c.x, c.z) - 0.05) r.sunk++; } } }
  r.open.total = Object.values(r.open).reduce((a, b) => a + b, 0); return r; })()`;
await send('Runtime.enable'); let bad = 0;
console.log('seed      edges  open  poke  sunk');
for (const seed of seeds) {
  let ok = false;
  for (let t = 0; t < 3 && !ok; t++) { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url: `${URL0}/#${seed}` }); ok = await until(`typeof phase !== 'undefined' && phase === 'pick'`, 30000); }
  if (!ok) { console.log(seed.padEnd(9), 'did not load'); bad++; continue; }
  await sleep(800); await ev(`document.getElementById('dropBtn').click()`);
  if (!await until(`phase === 'track'`, 180000)) { console.log(seed.padEnd(9), 'track never built'); bad++; continue; }
  const r = await ev(CHECK), { total, ...kinds } = r.open;
  console.log(seed.padEnd(9), String(r.edges).padStart(5), String(total).padStart(5), String(r.poke).padStart(5), String(r.sunk).padStart(5), total ? JSON.stringify(kinds) : '');
  if (total || r.poke || r.sunk) bad++;
}
console.log(bad ? `${bad} track(s) failed` : 'all clear'); process.exit(bad ? 1 : 0);
