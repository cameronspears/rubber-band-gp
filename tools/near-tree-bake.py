# blender -b jacaranda_tree.blend --python near_bake.py -- <outdir>
# A near-camera 3D tree from the scan: trunk and branches decimated to a game budget, the crown rebuilt as leaf-cluster
# cards (one card pair per 1.1 m voxel of foliage, as SpeedTree-style LODs do), plus the card texture rendered from a
# real leaf cluster of the same scan.
import bpy, sys, os, json, math
import numpy as np
import OpenImageIO as oiio
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
TRIS = int(os.environ.get('TRIS', 12000)); VS = float(os.environ.get('VS', 1.1)); CARD = float(os.environ.get('CARD', 1.8))
src = bpy.data.objects['jacaranda_tree_LOD1']; me = src.data
mats = [m.name for m in me.materials]; leaf = mats.index('jacaranda_tree_leaves')
nv = len(me.vertices); co = np.zeros(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
lo, hi = co.min(0), co.max(0); base = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]])
np_ = len(me.polygons)
mi = np.zeros(np_, np.int32); me.polygons.foreach_get('material_index', mi)
cen = np.zeros(np_ * 3, np.float32); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)
ar = np.zeros(np_, np.float32); me.polygons.foreach_get('area', ar)
nr = np.zeros(np_ * 3, np.float32); me.polygons.foreach_get('normal', nr); nr = nr.reshape(-1, 3)
def b2t(v): return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)
L = mi == leaf; P = b2t(cen[L] - base); A = ar[L]; Nn = b2t(nr[L])
print('leaf polys', L.sum(), 'other', (~L).sum())
# Crown centre: area-weighted leaf centroid. Flip each leaf normal outward before averaging (cards are two-sided).
C = (P * A[:, None]).sum(0) / A.sum()
out = P - C; Nn = np.where(((Nn * out).sum(1) < 0)[:, None], -Nn, Nn)
key = np.floor(P / VS).astype(np.int64); kid = (key[:, 0] + 1000) * 1000000 + (key[:, 1] + 1000) * 1000 + (key[:, 2] + 1000)
u, inv = np.unique(kid, return_inverse=True)
Aw = np.bincount(inv, A); keep = Aw > .08 * VS * VS
cc = np.stack([np.bincount(inv, P[:, k] * A) for k in range(3)], 1) / Aw[:, None]
nn = np.stack([np.bincount(inv, Nn[:, k] * A) for k in range(3)], 1)
occ = set(u[keep].tolist())
cards = []
rng = np.random.default_rng(7)
for i in np.nonzero(keep)[0]:
    c = cc[i]; n = nn[i]; n = n / (np.linalg.norm(n) + 1e-6)
    o = c - C; o = o / (np.linalg.norm(o) + 1e-6); d = o * .6 + np.array([0, .8, 0]); d /= np.linalg.norm(d)
    k = np.floor(c / VS).astype(int); cnt = 0
    for s in range(1, 9):
        q = np.floor((c + d * s * VS) / VS).astype(int)
        if ((q[0] + 1000) * 1000000 + (q[1] + 1000) * 1000 + (q[2] + 1000)) in occ: cnt += 1
    ao = math.exp(-.3 * cnt)
    dens = min(1., Aw[i] / (.6 * VS * VS))
    cards.append([*c.round(3), *n.round(3), round(ao, 3), round(dens, 3), round(float(rng.random()), 3)])
print('cards', len(cards), 'crown centre', C)
# Trunk and branches: drop the leaf faces, decimate.
ls = np.zeros(np_, np.int32); me.polygons.foreach_get('loop_start', ls); lt = np.zeros(np_, np.int32); me.polygons.foreach_get('loop_total', lt)
nl = len(me.loops); lv = np.zeros(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
uv = np.zeros(nl * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
W = np.nonzero(~L)[0]
# Drop the twigs: connected pieces of wood under MINLEN metres across (leaf cards stand in for them).
wl = np.concatenate([np.arange(ls[i], ls[i] + lt[i]) for i in W]); wst = np.concatenate([[0], np.cumsum(lt[W])[:-1]])
lab = np.arange(nv)
for it in range(2000):
    pm = np.minimum.reduceat(lab[lv[wl]], wst); new = lab.copy(); np.minimum.at(new, lv[wl], np.repeat(pm, lt[W])); new = new[new]
    if (new == lab).all(): break
    lab = new
pl = lab[lv[wl[wst]]]; ul_, pinv = np.unique(pl, return_inverse=True)
ext = np.zeros((len(ul_), 2, 3)); ext[:, 0] = 1e9; ext[:, 1] = -1e9
c3 = co[lv[wl[wst]]]; np.minimum.at(ext[:, 0], pinv, c3); np.maximum.at(ext[:, 1], pinv, c3)
big = np.linalg.norm(ext[:, 1] - ext[:, 0], axis=1) >= float(os.environ.get('MINLEN', 1.5))
print('wood pieces', len(ul_), 'kept', big.sum(), 'iters', it)
W = W[big[pinv]]
geo = {}
def wood(Ws, tris, name):
    idx = np.concatenate([np.arange(ls[i], ls[i] + lt[i]) for i in Ws])
    m2 = bpy.data.meshes.new(name); m2.vertices.add(nv); m2.vertices.foreach_set('co', co.ravel())
    m2.loops.add(len(idx)); m2.loops.foreach_set('vertex_index', lv[idx])
    m2.polygons.add(len(Ws)); m2.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(lt[Ws])[:-1]]).astype(np.int32))
    m2.uv_layers.new(name='uv').data.foreach_set('uv', uv[idx].ravel()); m2.update(calc_edges=True); m2.validate()
    ob = bpy.data.objects.new(name, m2); bpy.context.scene.collection.objects.link(ob)
    tri0 = sum(len(p.vertices) - 2 for p in m2.polygons)
    ob.modifiers.new('w', 'WELD').merge_threshold = .004
    for k in range(3): ob.modifiers.new('d%d' % k, 'DECIMATE').ratio = min(1, (tris / tri0) ** (1 / 3))
    ob.modifiers.new('t', 'TRIANGULATE')
    m3 = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); uvl = m3.uv_layers.active.data
    g = geo[name] = {'p': [], 'n': [], 'uv': []}
    for t in m3.loop_triangles:
        for li in t.loops:
            lp = m3.loops[li]; v = np.array(m3.vertices[lp.vertex_index].co) - base
            g['p'] += b2t(v).round(3).tolist(); g['n'] += b2t(np.array(lp.normal)).round(3).tolist(); g['uv'] += [round(x, 4) for x in uvl[li].uv]
    print('wood', name, tri0, '->', len(g['p']) // 9, 'tris')
wood(W[mi[W] == mats.index('jacaranda_tree_trunk')], int(os.environ.get('TRUNK', 4000)), 'trunk')
wood(W[mi[W] == mats.index('jacaranda_tree_branches')], TRIS, 'branches')
wv = {}
for k, g in geo.items():
    P3 = np.array(g['p'], np.float32).reshape(-1, 3); N3 = np.array(g['n'], np.float32).reshape(-1, 3); U2 = np.array(g['uv'], np.float32).reshape(-1, 2)
    key = np.concatenate([np.round(P3 * 200), np.round(N3 * 20), np.round(U2 * 2000)], 1).astype(np.int64)
    uk, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    wv[k] = (P3[first], N3[first], U2[first], inv.astype(np.uint32).ravel())
    print('indexed', k, len(first), 'verts', len(inv) // 3, 'tris')
off = 0
for k in wv: w = wv[k]; wv[k] = (w[0], w[1], w[2], w[3] + off); off += len(w[0])
P3, N3, U2, I = [np.concatenate([w[j] for w in wv.values()]) for j in range(4)]
open(OUT + '/jac_wood.bin', 'wb').write(np.concatenate([P3.astype(np.float16).view(np.uint8).ravel(), np.clip(N3 * 127, -127, 127).astype(np.int8).view(np.uint8).ravel(), U2.astype(np.float16).view(np.uint8).ravel(), I.astype(np.uint32 if len(P3) > 65535 else np.uint16).view(np.uint8).ravel()]).tobytes())
cA = np.array(cards, np.float32)
open(OUT + '/jac_cards.bin', 'wb').write(cA.astype(np.float16).tobytes())
json.dump({'base': base.tolist(), 'crown': C.round(3).tolist(), 'h': float(hi[2] - lo[2]), 'vs': VS, 'card': CARD, 'nCards': len(cards), 'nV': len(P3), 'nI': len(I), 'groups': [[k, len(w[3])] for k, w in wv.items()], 'vSplit': [len(w[0]) for w in wv.values()]}, open(OUT + '/jac_near.json', 'w'))
# Card texture: the biggest leaf cluster, seen square-on, colour + coverage.
cl = bpy.data.objects['jacaranda_tree_leaves_a_LOD0']
sc = bpy.context.scene
for o in bpy.data.objects: o.hide_render = o is not cl
cl.location = (0, 0, 0); cl.rotation_euler = (0, 0, 0)
if cl.name not in sc.collection.objects: sc.collection.objects.link(cl)
cl.hide_viewport = False; print('cl users', [c.name for c in cl.users_collection])
d = cl.evaluated_get(bpy.context.evaluated_depsgraph_get()); pts = np.array([v.co for v in d.data.vertices]); l2, h2 = pts.min(0), pts.max(0); ctr = (l2 + h2) / 2
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.render.film_transparent = True
PX = 512; sc.render.resolution_x = sc.render.resolution_y = PX; sc.render.resolution_percentage = 100
ims = sc.render.image_settings
if hasattr(ims, 'media_type'): ims.media_type = 'MULTI_LAYER_IMAGE'
ims.file_format = 'OPEN_EXR_MULTILAYER'; ims.color_depth = '32'
vl = sc.view_layers[0]; vl.use_pass_diffuse_color = True
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = float(max(h2[0] - l2[0], h2[1] - l2[1])) * 1.04
cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (ctr[0], ctr[1], h2[2] + 5); cam.rotation_euler = (0, 0, 0)
sc.render.filepath = OUT + '/card_tmp.exr'; bpy.ops.render.render(write_still=True)
img = oiio.ImageBuf(OUT + '/card_tmp.exr'); spec = img.spec(); names = list(spec.channelnames); arr = img.get_pixels(oiio.FLOAT).reshape(PX, PX, -1)

def ch(s): return arr[..., names.index(s)]
dc = np.stack([ch(f'ViewLayer.Diffuse Color.{c}') for c in 'RGB'], -1); a = ch('ViewLayer.Combined.A')
dc = np.where(dc <= .0031308, dc * 12.92, 1.055 * np.power(np.clip(dc, 0, 1), 1 / 2.4) - .055)
rgba = np.concatenate([np.clip(dc, 0, 1), a[..., None]], -1)
o = oiio.ImageBuf(oiio.ImageSpec(PX, PX, 4, oiio.UINT8)); o.set_pixels(oiio.ROI(), (rgba * 255 + .5).astype(np.uint8)); o.write(OUT + '/card.png')
print('card px', PX, 'scale', cd.ortho_scale, 'cover', float((a > .5).mean()))
