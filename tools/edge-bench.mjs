// Edge bench: does anything built beside the road hover over the ground? Builds each circuit in real Chrome and checks
// every 4 m of every edge (tarmac, kerbs, gravel traps, the pit lane) against what is actually drawn:
//   gaps   road or kerb edges without a solid adjoining surface at the same height
//   open   an edge you can see daylight under, from 4 m away at 0.4 m and 12 m away at 1.5 m (a ray from there to a
//          point just under the edge reaches it without hitting a face, a wall or the ground)
//   poke   the drawn ground showing through a strip (more than 2 cm above it)
//   sunk   the car (as the physics places it) under the surface it is on, past the kerb
// Exits 1 if any track has any. The game must be served (python3 -m http.server 8765).
//
//   node tools/edge-bench.mjs [url] [seed ...]      default http://localhost:8765, 13 seeds across every venue
import { launch, sleep } from './chrome.mjs';
const args = process.argv.slice(2), URL0 = args[0] && args[0].startsWith('http') ? args.shift() : 'http://localhost:8765';
const seeds = args.length ? args : ['s-572', 'm-204', 'l-77', 's-1990', 'm-100', 'm-101', 'm-102', 'm-108', 'l-500', 's-300', 'm-111', 'm-119', 'l-21200'];
const { send, ev, until, close } = await launch({ port: 9400 + Math.floor(Math.random() * 500), tag: 'eb-', soft: true,
  flags: ['--headless=new', '--window-size=1200,800', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
process.on('exit', close);
// A vertical wall can hide daylight and still leave a black stripe. Every road
// edge must also meet an opaque surface along the whole segment, at both ends.
function seams(T, objects) {
  // The browser grades a second time in a worker. A missing sample
  // spacing once turned every bed width into NaN, skipping every edge.
  for(let i=0;i<T.M;i++){
    const d=T.GW[i], p=T.apron[i];
    if(!(Number.isFinite(d) && d>=0 && p>=0 && p<=1))
      throw Error('Invalid graded bed at sample '+i);
  }
  for(const {i,s} of T.recoveryGates){
    if(!T.svc[s].on[i] || !T.bars[s].ok[i] || T.bars[s].tyre(i))
      throw Error('Recovery gate misses its lane at sample '+i);
  }
  // Check a two-meter car down the center of the 6.8 m fast lane, including both links.
  if (T.street && T.pitLane) {
    const buildings = T.solid.filter(b => b.k === 2 && b.y1 - b.y0 > 3 && b.hx > 2 && b.hz > 2);
    for (let i = 0; i < T.M; i++) {
      const lane = T.pitLane(i);
      if (!lane) continue;
      const offset = lane[0] + Math.sign(lane[0]) * 3.4;
      const x = T.X[i] + T.NX[i] * offset, z = T.Z[i] + T.NZ[i] * offset;
      if (buildings.some(b => b.y0 <= T.E[i] + 1.5 && b.y1 >= T.E[i] && contact(b, x, z, 1)))
        throw Error('Building in pit lane at sample ' + i);
    }
  }
  const joined = new Map(), hw = W / 2;
  const key = (a, b) => a < b ? a + '/' + b : b + '/' + a;
  const point = (i, o) => [T.X[i] + T.NX[i] * o, T.E[i] + ROAD_Y, T.Z[i] + T.NZ[i] * o].map(Math.fround).join();
  for (const m of objects) {
    if (![groundMat, mats.kerb, mats.gravel, mats.runoff, mats.tarmac].includes(m.material) || m.material.transparent || !m.material.depthWrite) continue;
    const p = m.geometry.attributes.position, vertex = i => [p.getX(i), p.getY(i), p.getZ(i)].join();
    for (let i = 0; i < p.count; i += 3) {
      const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
      for (const edge of [key(a, b), key(b, c), key(c, a)]) joined.set(edge, (joined.get(edge) || 0) + 1);
    }
  }
  let tested = 0, gaps = 0;
  for (let i = 0; i < T.M; i++) {
    const j = (i + 1) % T.M;
    if (T.L[i] > DECK) continue;
    for (const side of [-1, 1]) {
      const test = (width, end = width) => {
        tested++;
        if ((joined.get(key(point(i, side * width), point(j, side * end))) || 0) < 2) gaps++;
      };
      test(hw);
      const start = kerbSide(T, i, side) ? hw + 1.5 : hw;
      if (start > hw) test(start);
      const a = T.pitPaved?.(i), b = T.pitPaved?.(j);
      if (a && b && side * a[0] > 0) {
        if (side * a[0] > start || side * b[0] > start) test(Math.max(start, side * a[0]), Math.max(start, side * b[0]));
        test(side * a[1], side * b[1]);
      }
    }
  }
  return { tested, gaps };
}

// Keep the original triangles and material. A ray at one corner should
// not have to visit every triangle on the rest of the lap.
function tiles(m) {
  const g = m.geometry, p = g.attributes.position;
  if (g.index || !p || p.count < 600 || Array.isArray(m.material)) return [m];
  const bins = new Map();
  for (let i = 0; i < p.count; i += 3) {
    const key = Math.floor(p.getX(i) / 32) + ',' + Math.floor(p.getZ(i) / 32);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(i, i + 1, i + 2);
  }
  return Array.from(bins.values(), indices => {
    const tile = new THREE.BufferGeometry();
    tile.setAttribute('position', p);
    tile.setIndex(indices);
    tile.boundingBox = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const i of indices) tile.boundingBox.expandByPoint(v.fromBufferAttribute(p, i));
    tile.boundingSphere = tile.boundingBox.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(tile, m.material);
    mesh.matrixWorld.copy(m.matrixWorld);
    return mesh;
  });
}

// Each probe stays within 12.15 m of its edge. Cache the meshes that
// intersect that reach for the whole 32 m square containing the edge.
function nearby(meshes) {
  const boxes = meshes.map(m => {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
  });
  const cache = new Map();
  return (x, z) => {
    const a = Math.floor(x / 32) * 32, b = Math.floor(z / 32) * 32, key = a + ',' + b;
    if (!cache.has(key)) cache.set(key, meshes.filter((_, i) => {
      const { min, max } = boxes[i];
      return min.x <= a + 45 && max.x >= a - 13 && min.z <= b + 45 && max.z >= b - 13;
    }));
    return cache.get(key);
  };
}

const CHECK = `(() => { const T = track, hw = W / 2, DK = typeof DECK === 'number' ? DECK : 0.25, V = THREE.Vector3, rc = new THREE.Raycaster(), meshes = [];
  trackGroup.traverse(o => { if (o.isMesh && !o.isInstancedMesh) meshes.push(...(${tiles})(o)); });
  const builtAt = (${nearby})(meshes), landAt = (${nearby})(hillMesh.children.length ? hillMesh.children : [hillMesh]);
  const down = (x, z, list, below = Infinity) => { rc.set(new V(x, 3000, z), new V(0, -1, 0)); rc.far = 6000; const h = rc.intersectObjects(list, false).filter(q => q.point.y <= below); return h.length ? h[0].point.y : null; };
  // Probe the work strip just inside the outer edge of the apron.
  // A crew member's feet used to follow the ground under the tarmac.
  if (T.pitPaved) {
    const strip = [];
    for (let i = 0; i < T.M; i++) {
      const lane = T.pitPaved(i);
      if (!lane || Math.abs(lane[0]) > hw) continue;
      const o = lane[1] - 1.5 * Math.sign(lane[1]);
      strip.push([T.X[i] + T.NX[i] * o, T.Z[i] + T.NZ[i] * o]);
    }
    const paving = trackGroup.userData.details.children.filter(m => m.material === mats.tarmac);
    for (const b of T.solid) {
      if (b.k !== 0 || b.r !== .3 || b.y1 - b.y0 < 1.5) continue;
      if (!strip.some(([x,z]) => Math.hypot(b.x - x, b.z - z) < 3)) continue;
      const y = down(b.x, b.z, paving, b.y0 + 2);
      if (y == null || Math.abs(y - b.y0) > .02) throw Error('Crew off the apron at ' + [b.x, b.z]);
    }
  }
  const r = { ...(${seams})(T, [revealMeshes[0], ...trackGroup.userData.details.children]), edges: 0, open: {}, poke: 0, sunk: 0 };
  for (let i = 0; i < T.M; i++) { const j = (i + 1) % T.M; if (T.L[i] > DK || T.L[j] > DK || (T.span && (T.span[i] || T.span[j]))) continue;
    for (const sg of [-1, 1]) {
      const trap = T.GW[i] > 0 && T.GW[j] > 0 && T.GS[i] === sg && T.GS[j] === sg, kb = kerbSide(T, i, sg), pit = T.pitPaved && T.pitPaved(i) && T.pitPaved(j) && Math.sign(T.pitPaved(i)[0]) === sg;
      const es = [['road', hw, hw, 1]];   // kind, offset at i and j, which way is open ground (1: away from the road)
      if (kb) es.push(['kerb', hw + 1.5, hw + 1.5, 1]);
      if (trap) { if (!kb && !T.paint) es.push(['gravel', hw + 1.5, hw + 1.5, -1]); es.push(['gravel', hw + 1.5 + T.GW[i], hw + 1.5 + T.GW[j], 1]); }
      if (pit) { const a = T.pitPaved(i).map(Math.abs), b = T.pitPaved(j).map(Math.abs), start = kb ? hw + 1.5 : hw; es.push(['pit', Math.max(start, a[0]), Math.max(start, b[0]), -1], ['pit', a[1], b[1], 1]); }   // the lane's own edges: its entry and exit taper from the road's edge (5.6 to 19.5 m out is only the lane by the wall)
      for (const [kind, oi, oj, way] of es) {
        const ax = T.X[i] + T.NX[i] * sg * oi, az = T.Z[i] + T.NZ[i] * sg * oi, bx = T.X[j] + T.NX[j] * sg * oj, bz = T.Z[j] + T.NZ[j] * sg * oj, al = Math.hypot(bx - ax, bz - az);
        let ux = -(bz - az) / al, uz = (bx - ax) / al; if ((ux * T.NX[i] + uz * T.NZ[i]) * sg * way < 0) { ux = -ux; uz = -uz; }
        const at = (o, y = 0) => new V((ax + bx) / 2 + ux * o, y, (az + bz) / 2 + uz * o), Em = (T.E[i] + T.E[j]) / 2;
        const mid = at(0), land = landAt(mid.x, mid.z), objs = builtAt(mid.x, mid.z), all = objs.concat(land);
        const pin = at(-0.05), gin = down(pin.x, pin.z, land), top = down(pin.x, pin.z, objs, Math.max(Em, gin ?? -1e9) + 0.25); if (top == null || gin == null) continue;
        r.edges++; if (gin > top + 0.02) r.poke++;
        const pout = at(0.05), g = down(pout.x, pout.z, land); if (g == null || top - g < 0.03) continue;
        const gu = down(at(-0.15).x, at(-0.15).z, land); if (gu == null || top - gu < 0.03) continue;
        const P = at(-0.15, (top + gu) / 2);
        for (const [d, ht] of [[4, 0.4], [12, 1.5]]) { const po = at(d), go = down(po.x, po.z, land); if (go == null) continue; const O = at(d, go + ht), dv = P.clone().sub(O), L = dv.length();
          rc.set(O, dv.normalize()); rc.far = L; if (!rc.intersectObjects(all, false).some(h => h.distance < L - 0.03)) { r.open[kind] = (r.open[kind] || 0) + 1; break; } } }
      for (let L = hw + 1.6; L < hw + 40; L += 2) { const c = { x: T.X[i] + T.NX[i] * L * sg, z: T.Z[i] + T.NZ[i] * L * sg, h: 0, idx: i }; locate(T, c);
        if (c.idx === i && c.y < T.groundAt(c.x, c.z) - 0.05) r.sunk++; } } }
  r.open.total = Object.values(r.open).reduce((a, b) => a + b, 0); return r; })()`;
await send('Runtime.enable'); let bad = 0;
console.log('seed     seams  gaps edges  open  poke  sunk');
for (const seed of seeds) {
  let ok = false;
  for (let t = 0; t < 3 && !ok; t++) { await send('Page.navigate', { url: 'about:blank' }); await sleep(300); await send('Page.navigate', { url: `${URL0}/?preload#${seed}` }); ok = await until(`typeof phase !== 'undefined' && phase === 'pick'`, 30000); }
  if (!ok) { console.log(seed.padEnd(9), 'did not load'); bad++; continue; }
  await sleep(800); await ev(`document.getElementById('dropBtn').click()`);
  if (!await until(`phase === 'track'`, 180000)) { console.log(seed.padEnd(9), 'track never built'); bad++; continue; }
  const r = await ev(CHECK), { total, ...kinds } = r.open;
  console.log(seed.padEnd(9), String(r.tested).padStart(5), String(r.gaps).padStart(5), String(r.edges).padStart(5), String(total).padStart(5), String(r.poke).padStart(5), String(r.sunk).padStart(5), total ? JSON.stringify(kinds) : '');
  if (!r.edges || !r.tested || r.gaps || total || r.poke || r.sunk) bad++;
}
console.log(bad ? `${bad} track(s) failed` : 'all clear'); await close(); process.exit(bad ? 1 : 0);
