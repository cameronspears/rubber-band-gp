"""blender -b --factory-startup -t 2 --python tools/hand-studio.py -- studio.json Grip.blend"""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
import numpy as np

source, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
hand = json.loads(source.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
ctx = bpy.context
scene = ctx.scene
units = scene.unit_settings
units.system, units.scale_length, units.length_unit = "METRIC", .001, "MILLIMETERS"
scene.render.fps = 24
ctx.preferences.filepaths.save_version = 0

bpy.data.texts.new("Hand source and controls").write("""Hand by Artec Group inc. (Artec 3D)
https://www.artec3d.com/3d-models/hand
Creative Commons Attribution 3.0 Unported
https://creativecommons.org/licenses/by/3.0/

Rubber Band GP mirrors, scales, simplifies and rigs the scan for a steering grip and fits a separate glove.
Scrub from frame 1 to 65 to close the hand. Later markers isolate reach, pull and squeeze.
Use the Outliner to switch between Glove, Bare hand and the static scan.
Unhide Hand rig and use Pose Mode to edit the joints.
The shape keys correct the two surfaces before the armature bends them.
""")

def upright(points):
    # Wheel coordinates use Y up. This rotation keeps the winding intact.
    return np.asarray(points, dtype=np.float32)[..., [2, 0, 1]].copy()


def link(name, data):
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return obj


def surface(name, v, f, color):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(upright(v).tolist(), [], f)
    mesh.update()
    mesh.polygons.foreach_set("use_smooth", np.ones(len(f), dtype=bool))
    obj = link(name, mesh)
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = .76
    mesh.materials.append(mat)
    return obj


def skeleton(bones):
    rig = link("Hand rig", bpy.data.armatures.new("Hand"))
    rig.show_in_front = True
    rig.data.display_type = "STICK"
    ctx.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    edits = rig.data.edit_bones
    for name, _, head, tail, *_ in bones:
        bone = edits.new(name)
        bone.head, bone.tail = upright([head, tail])
        bone.inherit_scale = 'NONE'
    for name, parent, *_ in bones:
        if parent:
            edits[name].parent = edits[parent]
            edits[name].use_connect = (edits[name].head - edits[parent].tail).length < .001
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def bind(obj):
    for name, *_ in hand["restBones"]:
        obj.vertex_groups.new(name=name)
    for i, j in zip(*np.nonzero(weights)):
        obj.vertex_groups[int(j)].add([int(i)], float(weights[i, j]), "REPLACE")
    obj.parent = rig
    mod = obj.modifiers.new("Hand rig", "ARMATURE")
    mod.object = rig
    mod.use_deform_preserve_volume = True


def pose(frame, joints):
    # Rotate the baked frame into Blender axes, including twist around
    # the thumb. Two bone endpoints alone cannot encode that rotation.
    matrices = {}
    for name, _, head, tail, _, motion in joints:
        bone = rig.data.bones[name]
        a, b = map(Vector, upright([head, tail]))
        rotation = Matrix(upright(motion)[[2, 0, 1]].tolist()).to_quaternion()
        rotation = rotation @ bone.matrix_local.to_quaternion()
        scale = Matrix.Diagonal((1, (b-a).length / bone.length, 1, 1))
        matrices[name] = Matrix.Translation(a) @ rotation.to_matrix().to_4x4() @ scale

    for pb in rig.pose.bones:
        parent = pb.parent
        opts = {} if not parent else dict(parent_matrix=matrices[parent.name],
                                           parent_matrix_local=parent.bone.matrix_local)
        pb.matrix_basis = pb.bone.convert_local_to_pose(matrices[pb.name], pb.bone.matrix_local,
                                                       invert=True, **opts)
        if pb.name in previous and pb.rotation_quaternion.dot(previous[pb.name]) < 0:
            pb.rotation_quaternion.negate()
        previous[pb.name] = pb.rotation_quaternion.copy()
        for prop in ("location", "rotation_quaternion", "scale"):
            pb.keyframe_insert(data_path=prop, frame=frame, group=pb.name)


def evaluated(obj):
    graph = ctx.evaluated_depsgraph_get()
    mesh = obj.evaluated_get(graph).data
    points = np.empty_like(rest)
    mesh.vertices.foreach_get("co", points.ravel())
    return points


def inverse_skin(frame):
    # With fixed weights each point has an affine transform. Measure it
    # on the actual Blender modifier to retain dual-quaternion blending,
    # including its handling of antipodal orientations and inherited scale.
    scene.frame_set(frame)
    def sample(offset):
        bare.data.vertices.foreach_set("co", (rest + offset).ravel())
        bare.data.update()
        ctx.view_layer.update()
        return evaluated(bare)
    base = sample(0)
    columns = [(sample(axis) - base) / 64 for axis in 64*np.eye(3, dtype=np.float32)]
    return np.linalg.inv(np.stack(columns, axis=2)), base


rig = skeleton(hand["restBones"])
columns = {row[0]: i for i, row in enumerate(hand["restBones"])}
weights = np.asarray(hand["weights"], dtype=float)
assert weights.shape == (len(hand["source"]), len(columns))
assert np.all(weights >= 0) and np.allclose(weights.sum(axis=1), 1, atol=1e-4)
weights /= weights.sum(axis=1, keepdims=True)
rest = upright(hand["source"])
bare = surface("Bare hand", hand["source"], hand["f"], (.53, .29, .18))
glove = surface("Glove", hand["open"], hand["f"], (.66, .65, .60))
bind(bare)
bind(glove)
# Preserve the bake's swatches for solid-mode material inspection.
colors = np.ones((len(rest), 4), dtype=np.float32)
colors[:, :3] = hand["rgb"]
swatch = glove.data.color_attributes.new(name="Fabric", type="FLOAT_COLOR", domain="POINT")
swatch.data.foreach_set("color", colors.ravel())
uv = np.asarray(hand["uv"], dtype=np.float32)
uv[:,1] = 1 - uv[:,1]
glove.data.uv_layers.new().data.foreach_set("uv", uv.ravel())
tree = glove.active_material.node_tree
textile = tree.nodes.new("ShaderNodeTexImage")
textile.image = bpy.data.images.load(str(Path("textures/gauntlet.webp").resolve()))
textile.image.pack()
tree.nodes.active = textile
textile.location = (-580, -120)
tree.links.new(textile.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
relief = tree.nodes.new("ShaderNodeTexImage")
relief.image = bpy.data.images.load(str(Path("textures/weave.webp").resolve()))
relief.image.colorspace_settings.name = "Non-Color"
relief.image.pack()
relief.location = (-980, -470)
channels = tree.nodes.new("ShaderNodeSeparateColor")
channels.location = (-670, -470)
bump = tree.nodes.new("ShaderNodeBump")
bump.location = (-420, -490)
bump.inputs["Distance"].default_value = .8
tree.links.new(relief.outputs["Color"], channels.inputs["Color"])
tree.links.new(channels.outputs["Red"], bump.inputs["Height"])
tree.links.new(bump.outputs["Normal"], tree.nodes["Principled BSDF"].inputs["Normal"])
tree.links.new(channels.outputs["Green"], tree.nodes["Principled BSDF"].inputs["Roughness"])

previous = {}
controls = ["Reach", "Pull", "Squeeze"]
poses = {"Grip": hand}
for name in controls:
    k = name.lower()
    poses[name] = dict(v=hand[k], bare=hand["bare"+name], bones=hand[k+"Bones"])
sequence = []
for i, step in enumerate(hand["closing"][:-1]):
    name = "Close "+str(i) if i else "Open"
    poses[name] = step
    sequence.append(name)
sequence.append("Grip")
for name in controls:
    sequence.extend((name, "Grip"))

frames = [1 + 8*i for i in range(len(sequence))]
for frame, name in zip(frames, sequence):
    target = poses[name]
    if name in controls or name in ("Open", "Grip"):
        scene.timeline_markers.new(name, frame=frame)
    pose(frame, target["bones"])

# Solve both surfaces in rest space to avoid bending the hand twice.
surfaces = [(glove, "v"), (bare, "bare")]
keys = {}
for name, target in poses.items():
    inverse, base = inverse_skin(frames[sequence.index(name)])
    keys[name] = {field: rest + np.einsum("nij,nj->ni", inverse, upright(target[field])-base)
                  for _, field in surfaces}
bare.data.vertices.foreach_set("co", rest.ravel())
bare.data.update()

# A single correction is active at each authored pose. Between poses
# Blender interpolates the armature and the two surrounding corrections.
for obj, field in surfaces:
    obj.shape_key_add(name="Basis")
    for name, points in keys.items():
        key = obj.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", points[field].ravel())
        for frame, active in zip(frames, sequence):
            key.value = float(active == name)
            key.keyframe_insert(data_path="value", frame=frame)
    obj.active_shape_key_index = 0

scene.frame_end = frames[-1]
error = 0.
for frame, name in zip(frames, sequence):
    scene.frame_set(frame)
    for obj, field in surfaces:
        delta = evaluated(obj) - upright(poses[name][field])
        error = max(error, np.linalg.norm(delta, axis=1).max())
print(f"Maximum Blender pose error across {len(frames)} keys: {error:.6f} mm")
if error > .01:
    raise ValueError("The Blender mesh differs from the baked hand")
scene.frame_set(frames[sequence.index("Grip")])
bare.hide_render = True
bare.hide_set(True)
rig.hide_set(True)

high = source.with_name("high.json")
if high.exists():
    scan = json.loads(high.read_text())
    ref = surface("Artec scan (reduced)", scan["v"], scan["f"], (.54, .54, .54))
    ctx.view_layer.update()
    ref.hide_render = True
    ref.hide_set(True)
    del scan

# The race wheel and controls come from the same indexed buffers as
# the contact test. Keep the printed faceplate and live LCD in the game.
hardware = json.loads(source.with_name("wheel.json").read_text())
for name, part in hardware.items():
    obj = surface(name.title(), part["v"], part["f"], (.035, .04, .05))
    obj.data.polygons.foreach_set("use_smooth", np.zeros(len(part["f"]), dtype=bool))
    colors = np.ones((len(part["v"]), 4), dtype=np.float32)
    colors[:, :3] = part["rgb"]
    tint = obj.data.color_attributes.new(name="Paint", type="FLOAT_COLOR", domain="POINT")
    tint.data.foreach_set("color", colors.ravel())
    tree = obj.data.materials[0].node_tree
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Paint"
    tree.links.new(attr.outputs["Color"], tree.nodes["Principled BSDF"].inputs["Base Color"])
    if name == "paddles":
        driver = obj.driver_add("location", 1).driver
        var = driver.variables.new()
        var.name = "pull"
        var.type = "SINGLE_PROP"
        var.targets[0].id_type = "KEY"
        var.targets[0].id = glove.data.shape_keys
        var.targets[0].data_path = 'key_blocks["Pull"].value'
        driver.expression = "-5 * pull"

# The files use millimetres. Set the softbox size and power at this scale.
scene.world = bpy.data.worlds.new("Neutral gray")
scene.world.color = (.18, .18, .18)
scene.render.resolution_x, scene.render.resolution_y = 1600, 1400
center = Vector((123, -16, 8))


def aim(obj, offset):
    obj.location = center + Vector(offset)
    obj.rotation_euler = (-Vector(offset)).to_track_quat("-Z", "Y").to_euler()
    ctx.view_layer.update()
    obj.hide_set(True)


scene.camera = link("Studio camera", bpy.data.cameras.new("Studio camera"))
scene.camera.data.lens = 63
aim(scene.camera, (326, -366, 164))
for name, offset, watts, diameter in [
    ("Key", (105, -252, 268), 420000, 280),
    ("Fill", (-240, -164, 10), 115000, 225),
    ("Rim", (178, 188, 124), 174000, 132),
]:
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.shape, light.size = watts, "DISK", diameter
    aim(link(name, light), offset)

bpy.ops.object.select_all(action="DESELECT")
glove.select_set(True)
ctx.view_layer.objects.active = glove
for area in (ctx.screen or bpy.data.screens["Layout"]).areas:
    space = area.spaces.active
    if area.type == "VIEW_3D":
        space.shading.color_type = "TEXTURE"
        space.overlay.show_floor = False
        space.overlay.show_cursor = False
        view = space.region_3d
        view.view_location = (117, -20, 4)
        view.view_distance = 305
        view.view_rotation = Vector((.55, -1, .48)).to_track_quat("Z", "Y")
    if area.type == "PROPERTIES":
        space.context = "DATA"
ctx.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(output.resolve()), compress=True)
