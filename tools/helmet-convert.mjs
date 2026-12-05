// Helmet converter: turns a downloaded helmet model (glb) into lib/helmet.js, shape only, in the game's head frame.
//
//   npm i three@0.160.0 meshoptimizer@0.21.0     (in a scratch folder; run from there)
//   node tools/helmet-convert.mjs model.glb lib/helmet.js
//
// Used on "F1 Helmet ZhouGuanyu 24" by Miopass (Sketchfab, CC BY 4.0). Part names and piece numbers below are that
// model's: the shell and spoiler take the game's paint, the visor its tint, the chin guard and crown vents clear
// plastic, pivot knobs chrome, chin vents and harness clips dark. Each part is simplified with meshoptimizer.
// Converts the Sketchfab glb into lib/helmet.js: shape only, in the game's head frame, simplified with meshoptimizer.
import fs from 'node:fs'; import * as THREE from 'three'; import { MeshoptSimplifier as MS } from 'meshoptimizer'; import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const [SRC, OUT] = process.argv.slice(2), TARGET = { main: 3400, inside: 400, visor: 1200, clear: 300, spoiler: 450, bits: 400, chrome: 160 };
const b = fs.readFileSync(SRC), jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl)), bin = b.subarray(20 + jl + 8);
const acc = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
  return new T(bin.buffer.slice(bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * T.BYTES_PER_ELEMENT)); };
// World matrices down the node tree.
const world = new Map(); const walk = (i, M) => { const n = J.nodes[i], L = n.matrix ? new THREE.Matrix4().fromArray(n.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  const W = M.clone().multiply(L); if (n.mesh != null) world.set(n.mesh, W); (n.children || []).forEach(c => walk(c, W)); };
J.scenes[J.scene || 0].nodes.forEach(i => walk(i, new THREE.Matrix4()));
const parts = {};
J.meshes.forEach((m, mi) => { const p = m.primitives[0], pos = acc(p.attributes.POSITION), idx = acc(p.indices), W = world.get(mi), v = new THREE.Vector3(), out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { v.fromArray(pos, i).applyMatrix4(W); v.toArray(out, i); } parts[m.name.split('_')[1]] = { pos: out, idx: Uint32Array.from(idx) }; });
// Frame: find forward (toward the visor) and up, then map to the game's x forward, y up, z to the driver's right.
const bbox = P => { const b = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) b.expandByPoint(new THREE.Vector3().fromArray(P, i)); return b; };
const sb = bbox(parts.main.pos), sc = sb.getCenter(new THREE.Vector3()), gc = bbox(parts.glass.pos).getCenter(new THREE.Vector3());
console.log('shell size', sb.getSize(new THREE.Vector3()).toArray().map(x => x.toFixed(3)), 'glass centre - shell centre', gc.clone().sub(sc).toArray().map(x => x.toFixed(3)));
const fwd = gc.clone().sub(sc); fwd.y = 0; const ax = Math.abs(fwd.x) > Math.abs(fwd.z) ? new THREE.Vector3(Math.sign(fwd.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(fwd.z));
const up = new THREE.Vector3(0, 1, 0), right = ax.clone().cross(up);   // x forward, y up, z = forward x up (driver's right)
const R = new THREE.Matrix4().makeBasis(ax, up, right).transpose(), size = sb.getSize(new THREE.Vector3()).applyMatrix4(R), S = 0.265 / Math.abs(size.z);   // 26.5 cm wide
const T = new THREE.Matrix4().makeScale(S, S, S).multiply(R).multiply(new THREE.Matrix4().makeTranslation(-sc.x, -sb.min.y, -sc.z));
for (const p of Object.values(parts)) { const v = new THREE.Vector3(); for (let i = 0; i < p.pos.length; i += 3) { v.fromArray(p.pos, i).applyMatrix4(T); v.y -= 0.035; v.toArray(p.pos, i); } }   // bottom rim 3.5 cm under the neck pivot
// Weld, split into connected pieces, simplify.
function weld({ pos, idx }) { const map = new Map(), np = [], remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) { const k = [0, 1, 2].map(j => Math.round(pos[3 * i + j] * 1e4)).join(); if (!map.has(k)) { map.set(k, np.length / 3); np.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); } remap[i] = map.get(k); }
  const ni = []; for (let t = 0; t < idx.length; t += 3) { const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]]; if (a !== b && b !== c && a !== c) ni.push(a, b, c); }
  return { pos: new Float32Array(np), idx: Uint32Array.from(ni) }; }
function pieces({ pos, idx }) { const par = Int32Array.from({ length: pos.length / 3 }, (_, i) => i), f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  for (let t = 0; t < idx.length; t += 3) { par[f(idx[t])] = f(idx[t + 1]); par[f(idx[t + 1])] = f(idx[t + 2]); }
  const g = new Map(); for (let t = 0; t < idx.length; t += 3) { const r = f(idx[t]); if (!g.has(r)) g.set(r, []); g.get(r).push(idx[t], idx[t + 1], idx[t + 2]); }
  return [...g.values()].map(l => ({ pos, idx: Uint32Array.from(l) })).sort((a, b) => b.idx.length - a.idx.length); }
const join = list => ({ pos: list[0].pos, idx: Uint32Array.from(list.flatMap(l => [...l.idx])) });
await MS.ready;
const simp = ({ pos, idx }, tris) => { if (idx.length / 3 <= tris) return { pos, idx }; const [o, err] = MS.simplify(idx, pos, 3, tris * 3, 0.02, ['LockBorder']); console.log('  ', idx.length / 3, '->', o.length / 3, 'tris, error', err.toFixed(4)); return { pos, idx: o }; };
const G = pieces(weld(parts.glass)), C = pieces(weld(parts.Component));
console.log('glass pieces', G.map(p => p.idx.length / 3).join(' '), '\ncomponent pieces', C.map(p => p.idx.length / 3).join(' '));
const out = { helmet: [simp(weld(parts.main), TARGET.main), simp(C[0], TARGET.spoiler)], dark: [simp(weld(parts.inside), TARGET.inside)], visor: [simp(G[0], TARGET.visor)], clear: [simp(join(G.slice(1)), TARGET.clear)], dark2: [simp(join([3, 4, 5, 6, 9, 10].map(i => C[i])), TARGET.bits)], chrome: [simp(join([1, 2, 7, 8].map(i => C[i])), TARGET.chrome)] };
// Pack per material: normals creased at 40 degrees (smooth shell, sharp edges on the spoiler and trims), re-indexed.
const verts = [], norms = [], index = [], groups = [];
for (const [key, list] of Object.entries(out)) {
  const soup = []; for (const { pos, idx } of list) for (const i of idx) soup.push(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(soup, 3)); const cg = toCreasedNormals(g, 40 * Math.PI / 180);
  const P = cg.attributes.position.array, N = cg.attributes.normal.array, base = verts.length / 3, vmap = new Map(), start = index.length / 3;
  for (let i = 0; i < P.length / 3; i++) { const k = [...P.slice(3 * i, 3 * i + 3), ...N.slice(3 * i, 3 * i + 3)].map(x => Math.round(x * 1e5)).join();
    if (!vmap.has(k)) { vmap.set(k, verts.length / 3); verts.push(...P.slice(3 * i, 3 * i + 3)); norms.push(...N.slice(3 * i, 3 * i + 3)); } index.push(vmap.get(k)); }
  groups.push([key.replace(/2$/, ''), start, index.length / 3 - start]);
}
const B = bbox(verts), lo = B.min, ext = B.getSize(new THREE.Vector3()), q = new Uint16Array(verts.length);
for (let i = 0; i < verts.length; i++) q[i] = Math.round((verts[i] - lo.getComponent(i % 3)) / ext.getComponent(i % 3) * 65535);
const buf = Buffer.concat([Buffer.from(q.buffer), Buffer.from(Int8Array.from(norms, x => Math.round(x * 127)).buffer), Buffer.from(Uint16Array.from(index).buffer)]);
console.log('verts', verts.length / 3, 'tris', index.length / 3, 'bytes', buf.length, 'box', lo.toArray().map(x => +x.toFixed(4)), ext.toArray().map(x => +x.toFixed(4)), groups);
fs.writeFileSync(OUT, `// Driver's helmet: the shape of "F1 Helmet ZhouGuanyu 24" by Miopass (https://sketchfab.com/3d-models/f1-helmet-zhouguanyu-24-1124fa1f754645d7b9d54de84009d463),
// CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changed: shape only (its paint, decals and textures dropped), turned into the
// game's head frame (metres, x forward, y up, z to the driver's right, the neck pivot at 0), scaled to 26.5 cm wide and simplified to
// ${index.length / 3} triangles with meshoptimizer (tools/helmet-convert.mjs). Data: positions as uint16 per axis over box, normals as int8, then uint16\n// triangle indices; groups are [material, first triangle, triangles].
const HELMET_MESH = { box: [${lo.toArray().map(x => +x.toFixed(5))}, ${ext.toArray().map(x => +x.toFixed(5))}], verts: ${verts.length / 3}, groups: ${JSON.stringify(groups)},
  data: '${buf.toString('base64')}' };
`);
