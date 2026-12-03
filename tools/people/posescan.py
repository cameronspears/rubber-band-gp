# blender -b --python posescan.py -- <outdir> <pose> ...   One plain figure, every pose: COCO-order joints + a front/side workbench sheet.
import bpy, sys, json, importlib, math, os
from mathutils import Euler, Vector
a = sys.argv[sys.argv.index('--') + 1:]; OUT = a[0]; os.makedirs(OUT, exist_ok=True)
def imp(pkg, key):
    for m in list(sys.modules):
        if m.endswith(pkg): return getattr(importlib.import_module(m), key)
HS = imp('mpfb.services.humanservice', 'HumanService'); AS = imp('mpfb.services.assetservice', 'AssetService'); AN = imp('mpfb.services.animationservice', 'AnimationService')
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
body = HS.create_human(); rig = HS.add_builtin_rig(body, 'default')
sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = 256; sc.render.resolution_y = 384
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = 2.3; cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
W = rig.matrix_world
for name in a[1:]:
    for o in list(bpy.data.objects):
        if o.type == 'ARMATURE' and o is not rig: bpy.data.objects.remove(o)
    bpy.context.view_layer.objects.active = rig
    for pb in rig.pose.bones: pb.rotation_mode = 'XYZ'; pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
    try: AN.import_bvh_file_as_pose(rig, AS.find_asset_absolute_path(name + '.bvh', asset_subdir='poses'))
    except Exception as e: print('FAIL', name, e); continue
    bpy.context.view_layer.update()
    P = lambda b, t=False: W @ (rig.pose.bones[b].tail if t else rig.pose.bones[b].head)
    J = [[0, 0, 0]] * 5 + [list(P(b)) for b in ('upperarm01.L', 'upperarm01.R', 'lowerarm01.L', 'lowerarm01.R', 'wrist.L', 'wrist.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R')]
    fwd = (P('upperleg01.L') - P('upperleg01.R')).cross(Vector((0, 0, 1))).normalized()   # pelvis facing
    feet = {s: list(P('foot.' + s, True) - P('foot.' + s)) for s in 'LR'}
    json.dump({'J': J, 'feet': feet, 'fwd': list(fwd)}, open(f'{OUT}/{name}.json', 'w'))
    zc = sum(j[2] for j in J[5:]) / 12
    for v, (loc, rz) in {'f': ((0, -8, 0), 0), 's': ((8, 0, 0), 90)}.items():
        cam.location = Vector(loc) + Vector((0, 0, zc)); cam.rotation_euler = Euler((math.radians(90), 0, math.radians(rz)))
        sc.render.filepath = f'{OUT}/{name}_{v}.png'; bpy.ops.render.render(write_still=True)
    print('OK', name, flush=True)
