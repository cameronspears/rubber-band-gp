# blender -b <person.blend> --python bake_person.py -- PERSON <out_prefix> [N=8] [px=128] [samples=64]
# Hemi-octahedral impostor bake (an N x N grid of orthographic Cycles views over the upper hemisphere), as for the trees.
# The materials' AOV 'mask' (1 shirt, .5 trousers, from person.py) becomes two coverage AOVs, so a pixel half arm and
# half shirt reads as that, not as a 'trousers' .5. Writes <out>_albedo.png (sRGB colour with the sky light multiplied
# in, tinted clothes as normalised grey; alpha = coverage) and <out>_normal.png (octahedral normal in RG, trousers
# coverage in B, shirt coverage in A); tools/people/pack_people.py turns them into the game's webp.
# Hemi-octahedral impostor bake (after Ryan Brucks' Impostor Baker for UE): an N x N grid of orthographic views over
# the upper hemisphere. Writes <out>_albedo.png (sRGB colour + alpha), <out>_normal.png (world normal, three.js axes,
# + sky occlusion in alpha) and <out>.json (grid, frame size, pivot).
import bpy, sys, os, json, math
import numpy as np
from mathutils import Vector, Matrix
import OpenImageIO as oiio

a = sys.argv[sys.argv.index('--') + 1:]
OBJ, OUT = a[0], a[1]
N = int(a[2]) if len(a) > 2 else 8
PX = int(a[3]) if len(a) > 3 else 128
SPP = int(a[4]) if len(a) > 4 else 64
sc = bpy.context.scene

target = bpy.data.objects[OBJ]
# DROP=<substring>: material slots to leave out (e.g. dead twig cards that a few hundred pixels turn into mush)
import os
for sub in filter(None, os.environ.get('DROP', '').split(',')):
    clear = bpy.data.materials.new('drop'); clear.use_nodes = True; nt = clear.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); tr = nt.nodes.new('ShaderNodeBsdfTransparent'); nt.links.new(tr.outputs[0], out.inputs[0])
    for sl in target.material_slots:
        if sl.material and sub in sl.material.name: print('dropping', sl.material.name); sl.material = clear
for o in bpy.data.objects:
    o.hide_render = o is not target and o.type != 'CAMERA'
    if o.type == 'LIGHT': o.hide_render = True
# Bounds of the evaluated object, world space (blender z up)
dg = bpy.context.evaluated_depsgraph_get(); ev = target.evaluated_get(dg)
pts = np.array([ev.matrix_world @ v.co for v in ev.data.vertices])
lo, hi = pts.min(0), pts.max(0)
ctr = (lo + hi) / 2
R = float(np.max(np.linalg.norm(pts - ctr, axis=1))) * 1.02
base = np.array([ctr[0], ctr[1], lo[2]])

# Render setup: Cycles, transparent film, data passes
sc.render.engine = 'CYCLES'
try:
    if os.environ.get('CPU'): raise RuntimeError('CPU requested')
    prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = True
    sc.cycles.device = 'GPU'
except Exception as e: print('GPU setup failed', e)
sc.cycles.samples = SPP; sc.cycles.use_denoising = False
sc.render.film_transparent = True; sc.render.use_sequencer = False
sc.render.resolution_x = sc.render.resolution_y = PX; sc.render.resolution_percentage = 100
ims = sc.render.image_settings
if hasattr(ims, 'media_type'): ims.media_type = 'MULTI_LAYER_IMAGE'
ims.file_format = 'OPEN_EXR_MULTILAYER'; ims.color_depth = '32'
vl = sc.view_layers[0]
vl.use_pass_diffuse_color = True; vl.use_pass_normal = True; vl.use_pass_ambient_occlusion = True
for mat in bpy.data.materials:   # clothes coverage: one AOV per tint
    if not mat.node_tree: continue
    for n in [n for n in mat.node_tree.nodes if n.bl_idname == 'ShaderNodeOutputAOV' and n.aov_name == 'mask']:
        v = n.inputs['Value'].default_value
        for nm, on in (('shirt', v > .75), ('trou', .25 < v <= .75)):
            o = mat.node_tree.nodes.new('ShaderNodeOutputAOV'); o.aov_name = nm; o.inputs['Value'].default_value = float(on)
for nm in ('shirt', 'trou'):
    if not any(x.name == nm for x in vl.aovs): vl.aovs.add().name = nm
for x in vl.aovs: x.type = 'VALUE'   # a new AOV is a colour, which reads the node's (black) Color input
if sc.world is None: sc.world = bpy.data.worlds.new('w')
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground')
bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
sc.world.light_settings.distance = 0.35   # sky occlusion reach: an arm's length

cam_data = bpy.data.cameras.new('imp'); cam_data.type = 'ORTHO'; cam_data.ortho_scale = 2 * R
cam_data.clip_start = 0.01; cam_data.clip_end = 8 * R
cam = bpy.data.objects.new('imp', cam_data); sc.collection.objects.link(cam); sc.camera = cam

def b2t(v): return np.array([v[0], v[2], -v[1]])      # blender (z up) -> three (y up)
def t2b(v): return Vector((v[0], -v[2], v[1]))
def decode(u, v):   # hemi-octahedral grid point -> view direction (three axes, y up)
    tx, ty = u * 2 - 1, v * 2 - 1
    px, pz = (tx + ty) * .5, (tx - ty) * .5
    d = np.array([px, 1 - abs(px) - abs(pz), pz]); return d / np.linalg.norm(d)
def frame_axes(d):   # must match the game's shader
    up = np.array([0., 1., 0.])
    r = np.cross(up, d); r = r / np.linalg.norm(r) if np.linalg.norm(r) > 1e-4 else np.array([1., 0., 0.])
    return r, np.cross(d, r)

albedo = np.zeros((N * PX, N * PX, 4), np.float32); nrm = np.zeros((N * PX, N * PX, 4), np.float32); cov = np.zeros((N * PX, N * PX, 2), np.float32)
tmpd = OUT + '_tmp'
ng = bpy.data.node_groups.new('comp', 'CompositorNodeTree'); sc.compositing_node_group = ng; sc.render.use_compositing = True
rl = ng.nodes.new('CompositorNodeRLayers'); fo = ng.nodes.new('CompositorNodeOutputFile')
fo.format.media_type = 'IMAGE'; fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.directory = tmpd + '/'; fo.file_name = 'x'
for nm, st, src in [('Combined', 'RGBA', 'Image'), ('DiffCol', 'RGBA', 'Diffuse Color'), ('Normal', 'VECTOR', 'Normal'), ('shirt', 'FLOAT', 'shirt'), ('trou', 'FLOAT', 'trou')]:
    fo.file_output_items.new(st, nm); ng.links.new(rl.outputs[src], fo.inputs[nm])
ctr_t = b2t(ctr)
for j in range(N):
    for i in range(N):
        d = decode(i / (N - 1), j / (N - 1)); r, u = frame_axes(d)
        pos = ctr_t + d * 3 * R
        M = Matrix((t2b(r), t2b(u), t2b(d))).transposed()   # columns: camera x = right, y = up, z = back toward viewer
        cam.matrix_world = Matrix.Translation(t2b(pos)) @ M.to_4x4()
        bpy.ops.render.render(write_still=False)
        def find(*keys):   # Blender 5.2 writes only Combined to a multilayer EXR: each pass goes to its own file
            nm = {'Combined': 'Combined', 'Diffuse Color': 'DiffCol', 'Normal': 'Normal', 'shirt': 'shirt', 'trou': 'trou'}[keys[0]]
            if nm not in cache:
                b = oiio.ImageBuf(f'{tmpd}/x{nm}.exr'); cache[nm] = b.get_pixels(oiio.FLOAT).reshape(PX, PX, -1)[::-1]
            k = keys[1] if len(keys) > 1 else '.R'; return cache[nm][..., {'.R': 0, '.X': 0, '.G': 1, '.Y': 1, '.B': 2, '.Z': 2, '.A': 3}[k]]
        cache = {}
        A = find('Combined', '.A')
        col = np.stack([find('Diffuse Color', '.R'), find('Diffuse Color', '.G'), find('Diffuse Color', '.B')], -1)
        nb = np.stack([find('Normal', '.X'), find('Normal', '.Y'), find('Normal', '.Z')], -1)
        nt = np.stack([nb[..., 0], nb[..., 2], -nb[..., 1]], -1)
        # Sky occlusion as the light that really arrives under a uniform white sky (shadowing between leaves, light through
        # them, bounces), relative to a surface open to the whole sky: lit / albedo.
        lit = np.stack([find('Combined', '.R'), find('Combined', '.G'), find('Combined', '.B')], -1)
        L = lambda c: c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722
        ao = np.clip(L(lit) / np.maximum(L(col), 1e-3) / np.maximum(A, 1e-3), 0, 1)
        sl = (slice(j * PX, (j + 1) * PX), slice(i * PX, (i + 1) * PX))
        albedo[sl] = np.concatenate([col, A[..., None]], -1)
        nrm[sl] = np.concatenate([nt * .5 + .5, ao[..., None]], -1); cov[sl] = np.stack([find('shirt'), find('trou')], -1)
        print(f'frame {j * N + i + 1}/{N * N}', flush=True)

# Bleed colour into empty pixels so mipmaps don't pull in black fringes
def bleed(rgb, a, it=24):
    m = (a > .02).astype(np.float32); c = rgb * m[..., None]; w = m.copy()
    for _ in range(it):
        cs = sum(np.roll(np.roll(c, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        ws = sum(np.roll(np.roll(w, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        grow = (w == 0) & (ws > 0); c[grow] = cs[grow] / ws[grow, None]; w[grow] = 1
    return c
A = albedo[..., 3]
aoS = nrm[..., 3] * (A > .02); wS = (A > .02).astype(np.float32)   # sky occlusion is the noisy pass: a 5 px box blur within the silhouette
for ax in (0, 1):
    aoS = sum(np.roll(aoS, k, ax) for k in range(-1, 2)); wS = sum(np.roll(wS, k, ax) for k in range(-1, 2))
nrm[..., 3] = aoS / np.maximum(wS, 1e-3)
part = A > .02
alb = albedo[..., :3] / np.maximum(A, 1e-3)[..., None] * part[..., None]   # Cycles averages edge pixels with empty film
sh, tr = (np.clip(cov[..., k] / np.maximum(A, 1e-3), 0, 1) * part for k in (0, 1))
cl = np.clip(sh + tr, 0, 1)
L = alb[..., 0] * .2126 + alb[..., 1] * .7152 + alb[..., 2] * .0722
grey = np.zeros_like(L)
for c in (sh, tr):   # each garment as grey around .5 (the game multiplies by 2 x tint), from its fully covered pixels
    pure = part & (c > .95)
    if pure.any(): g = np.clip(L / np.median(L[pure]), .4, 1.6) * .5; grey = np.where(c > .95, g, grey)
skin = part & (cl < .05)
skinC = bleed(alb * skin[..., None], skin.astype(np.float32), 6)   # skin colour reaching into the mixed pixels
mixed = part & (cl >= .05) & (sh <= .95) & (tr <= .95)
alb = np.where((part & ((sh > .95) | (tr > .95)))[..., None], grey[..., None], alb)
alb = np.where(mixed[..., None], cl[..., None] * .5 + (1 - cl[..., None]) * skinC, alb)
t = np.clip((nrm[..., 3] - .55) / .45, 0, 1); alb *= (.6 + .4 * t * t * (3 - 2 * t))[..., None]   # sky light .55-1 -> .6-1, baked in
v = nrm[..., :3] * 2 - 1; v = v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-4)
v = v / np.maximum(np.abs(v).sum(-1, keepdims=True), 1e-4)   # octahedral, y up: (x, z), folded where y < 0
ox, oz = v[..., 0].copy(), v[..., 2].copy(); neg = v[..., 1] < 0
ox[neg], oz[neg] = (1 - np.abs(v[neg][:, 2])) * np.sign(v[neg][:, 0] + 1e-9), (1 - np.abs(v[neg][:, 0])) * np.sign(v[neg][:, 2] + 1e-9)
data = np.stack([ox * .5 + .5, oz * .5 + .5, tr, sh], -1)
lin = bleed(alb, A); dat = bleed(data, A)
srgb = np.where(lin <= .0031308, lin * 12.92, 1.055 * np.power(np.clip(lin, 0, 1), 1 / 2.4) - .055)
def save(path, arr):
    arr8 = (np.clip(arr, 0, 1) * 255 + .5).astype(np.uint8)[::-1]
    o = oiio.ImageOutput.create(path); o.open(path, oiio.ImageSpec(arr8.shape[1], arr8.shape[0], 4, oiio.UINT8)); o.write_image(arr8); o.close()
save(OUT + '_albedo.png', np.concatenate([srgb, A[..., None]], -1))
save(OUT + '_normal.png', dat)
bt = b2t(base)
json.dump({'N': N, 'px': PX, 'R': R, 'ctr': [float(x) for x in ctr_t - bt], 'height': float(hi[2] - lo[2]), 'width': float(max(hi[0] - lo[0], hi[1] - lo[1]))}, open(OUT + '.json', 'w'))
print('DONE', OUT, 'R', R)
