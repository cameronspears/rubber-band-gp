# BLENDER_USER_RESOURCES=<dir with MPFB 2 + CC0 MakeHuman packs> blender -b --python person.py -- people.json <name> <out.blend> [preview.png]
# Builds one MakeHuman (MPFB2, CC0 assets) figure from a spec, poses it, bakes its modifiers into one mesh named PERSON
# and tags materials with an AOV "mask": 1 = shirt (tinted per instance in the game), .5 = trousers, 0 = everything else.
import bpy, sys, json, importlib, math
from mathutils import Euler, Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
spec = json.load(open(a[0]))[a[1]]; OUT = a[2]; PREV = a[3] if len(a) > 3 else None

def imp(pkg, key):
    for m in list(sys.modules):
        if m.endswith(pkg): return getattr(importlib.import_module(m), key)
    raise ValueError(pkg)
HS = imp('mpfb.services.humanservice', 'HumanService'); AS = imp('mpfb.services.assetservice', 'AssetService')
TS = imp('mpfb.services.targetservice', 'TargetService'); HOP = imp('mpfb.entities.objectproperties', 'HumanObjectProperties')
AN = imp('mpfb.services.animationservice', 'AnimationService')

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
body = HS.create_human()
for k, v in spec.get('macro', {}).items(): HOP.set_value(k, v, entity_reference=body)
TS.reapply_macro_details(body)
rig = HS.add_builtin_rig(body, 'default')
find = lambda f, d: AS.find_asset_absolute_path(f, asset_subdir=d)
HS.set_character_skin(find(spec['skin'] + '.mhmat', 'skins'), body, skin_type='MAKESKIN')
for sub, f, t in [('eyes', 'low-poly.mhclo', 'Eyes'), ('eyebrows', spec.get('brow', 'eyebrow001') + '.mhclo', 'Eyebrows'), ('eyelashes', 'eyelashes01.mhclo', 'Eyelashes'), ('teeth', 'teeth_base.mhclo', 'Teeth')]:
    p = find(f, sub)
    if p: HS.add_mhclo_asset(p, body, asset_type=t)
if spec.get('hair'): HS.add_mhclo_asset(find(spec['hair'] + '.mhclo', 'hair'), body, asset_type='Hair')
tagged = {}
for c, m in spec['clothes']:
    before = set(bpy.data.objects)
    HS.add_mhclo_asset(find(c + '.mhclo', 'clothes'), body, asset_type='Clothes')
    for o in set(bpy.data.objects) - before: tagged[o.name] = m

# Pose: an artist-made BVH from the CC0 MakeHuman pose packs (made for this skeleton, so every joint stays in range),
# picked with tools/people/rank.py; 'bones' adds small Euler tweaks (degrees, XYZ in each bone's local space)
bpy.context.view_layer.objects.active = rig
if spec.get('bvh'): AN.import_bvh_file_as_pose(rig, find(spec['bvh'] + '.bvh', 'poses'))
bpy.ops.object.mode_set(mode='POSE') if bpy.context.object and bpy.context.object.type == 'ARMATURE' else None
for b, e in spec.get('bones', {}).items():
    pb = rig.pose.bones.get(b)
    if pb is None: print('no bone', b); continue
    pb.rotation_mode = 'XYZ'; pb.rotation_euler = Euler([math.radians(x) for x in e], 'XYZ')
def metrics():
    bpy.context.view_layer.update(); W = rig.matrix_world; P = lambda b, t=False: W @ (rig.pose.bones[b].tail if t else rig.pose.bones[b].head)
    ang = lambda a, b: math.degrees(a.angle(b)); out = {}
    for s in 'LR':
        sh, el, wr = P('upperarm01.' + s), P('lowerarm01.' + s), P('wrist.' + s); hp, kn, an, toe = P('upperleg01.' + s), P('lowerleg01.' + s), P('foot.' + s), P('foot.' + s, True)
        u = el - sh; f = wr - el; th = kn - hp; sn = an - kn; ft = toe - an
        out[s] = dict(abduct=round(math.degrees(math.atan2(abs(u.x), -u.z)), 1), flex=round(math.degrees(math.atan2(-u.y, -u.z)), 1), elbow=round(ang(u, f), 1),
                      hand_out=round((abs(wr.x) - abs(hp.x)) * 100, 1), knee=round(ang(th, sn), 1), turnout=round(math.degrees(math.atan2(abs(ft.x), -ft.y)), 1))
    out['stance_over_hips'] = round(abs(P('foot.L').x - P('foot.R').x) / abs(P('upperleg01.L').x - P('upperleg01.R').x), 2)
    print('METRICS', json.dumps(out))
    J = [[0, 0, 0]] * 5 + [list(P(b)) for b in ('upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'wrist.L', 'wrist.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R')]
    json.dump(J, open(OUT.replace('.blend', '_joints.json'), 'w'))   # COCO keypoint order, for comparing poses with real photos
metrics()
if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
for o in list(bpy.data.objects):
    if o.type == 'ARMATURE' and o is not rig: bpy.data.objects.remove(o)   # the BVH importer's own armature
bpy.context.view_layer.update()

# AOV tags on every material
def tag(mat, v):
    nt = mat.node_tree; out = nt.nodes.new('ShaderNodeOutputAOV'); out.aov_name = 'mask'; out.inputs['Value'].default_value = v
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render and o.visible_get()]
done = {}
for o in meshes:
    v = tagged.get(o.name, 0)
    for sl in o.material_slots:
        if sl.material is None: continue
        if sl.material.name in done and done[sl.material.name] != v: sl.material = sl.material.copy()
        if sl.material.name not in done: tag(sl.material, v); done[sl.material.name] = v
# Bake modifiers (rig, subdivision, proxies) into one mesh
dg = bpy.context.evaluated_depsgraph_get(); parts = []
for o in meshes:
    if 'helper' in o.name.lower(): continue
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    n = bpy.data.objects.new('p_' + o.name, me); n.matrix_world = o.matrix_world.copy(); bpy.context.scene.collection.objects.link(n); parts.append(n)
for o in list(bpy.data.objects):
    if o not in parts: bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for p in parts: p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); P = bpy.context.object; P.name = 'PERSON'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
import numpy as np
v = np.array([x.co[:] for x in P.data.vertices]); print('PERSON verts', len(v), 'min', v.min(0), 'max', v.max(0))
bpy.context.scene.view_layers[0].aovs.add().name = 'mask'
bpy.ops.wm.save_as_mainfile(filepath=OUT)
if PREV:
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.render.resolution_x = 512; sc.render.resolution_y = 768
    cd = bpy.data.cameras.new('c'); cd.lens = 85; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    h = v[:, 2].max(); cam.location = (2.2, -6.5, h * .6); cam.rotation_euler = Euler((math.radians(88), 0, math.radians(18.7)))
    if sc.world is None: sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, 1, 1)
    sd = bpy.data.lights.new('s', 'SUN'); sd.energy = 4; so = bpy.data.objects.new('s', sd); so.rotation_euler = Euler((.7, .2, .9)); sc.collection.objects.link(so)
    sc.render.filepath = PREV; bpy.ops.render.render(write_still=True)
    cam.location = (6.8, -0.3, h * .6); cam.rotation_euler = Euler((math.radians(88), 0, math.radians(92.5)))   # and from the side
    sc.render.filepath = PREV.replace('.png', '_side.png'); bpy.ops.render.render(write_still=True)
