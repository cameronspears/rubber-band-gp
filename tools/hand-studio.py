"""blender -b --factory-startup -t 2 --python tools/hand-studio.py -- studio.json Grip.blend"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

source, output = sys.argv[sys.argv.index("--") + 1:]
hand = json.loads(Path(source).read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
ctx = bpy.context
units = ctx.scene.unit_settings
units.system, units.scale_length, units.length_unit = "METRIC", .001, "MILLIMETERS"


def upright(points):
    # The game uses Y up. Rotate to Z up without reversing the faces.
    return np.asarray(points, dtype=np.float32)[..., [2, 0, 1]].copy()


def link(name, data):
    obj = bpy.data.objects.new(name, data)
    ctx.scene.collection.objects.link(obj)
    return obj


def skeleton(bones):
    rig = link("Hand rig", bpy.data.armatures.new("Hand"))
    rig.show_in_front = True
    rig.data.display_type = "STICK"
    ctx.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    edits = rig.data.edit_bones
    for name, _, head, tail, _ in bones:
        bone = edits.new(name)
        bone.head, bone.tail = upright([head, tail])
    for name, parent, *_ in bones:
        if parent:
            bone = edits[name]
            bone.parent = edits[parent]
            bone.use_connect = (bone.head - bone.parent.tail).length < .001
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def paint(obj, colors):
    # The same linear colors feed the solid viewport and the shader.
    mesh = obj.data
    rgba = np.ones((len(mesh.vertices), 4), dtype=np.float32)
    rgba[:, :3] = colors
    attr = mesh.color_attributes.new(name="Fabric", type="FLOAT_COLOR", domain="POINT")
    attr.data.foreach_set("color", rgba.ravel())
    mesh.color_attributes.render_color_index = 0
    mat = bpy.data.materials.new(obj.name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    nodes = mat.node_tree.nodes
    dye = nodes.new("ShaderNodeVertexColor")
    dye.layer_name = attr.name
    dye.location = (-540, 300)
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .85
    mat.node_tree.links.new(dye.outputs["Color"], shader.inputs["Base Color"])
    mesh.materials.append(mat)


def bind(obj, rig):
    # Start with the closest links within each digit. Blend across mesh
    # edges at the web so adjacent fingers stay independent in a fist.
    points = np.asarray(hand["v"])
    regions = np.asarray(hand["region"])
    weights = np.zeros((len(points), len(hand["bones"])))
    for j, (name, _, head, tail, region) in enumerate(hand["bones"]):
        obj.vertex_groups.new(name=name)
        axis = np.subtract(tail, head)
        local = points[regions == region] - head
        t = np.clip((local @ axis) / (axis @ axis), 0, 1)
        delta = local - t[:, None] * axis
        weights[regions == region, j] = np.exp(-np.sum(delta**2, axis=1) / 96)
    if np.any(weights.sum(axis=1) == 0):
        raise ValueError("A hand region has no matching bone")
    weights /= weights.sum(axis=1, keepdims=True)
    edges = np.empty(2 * len(obj.data.edges), dtype=np.int32)
    obj.data.edges.foreach_get("vertices", edges)
    other = edges.reshape(-1, 2)[:, ::-1].ravel()
    degree = np.bincount(edges, minlength=len(points))[:, None]
    for _ in range(3):
        total = weights.copy()
        np.add.at(total, edges, weights[other])
        weights = total / (degree + 1)
    weights[weights < .001] = 0
    weights /= weights.sum(axis=1, keepdims=True)
    for i, j in zip(*np.nonzero(weights)):
        obj.vertex_groups[int(j)].add([int(i)], float(weights[i, j]), "REPLACE")
    obj.parent = rig
    mod = obj.modifiers.new("Hand rig", "ARMATURE")
    mod.object = rig
    mod.use_deform_preserve_volume = True


rig = skeleton(hand["bones"])
mesh = bpy.data.meshes.new("Glove")
mesh.from_pydata(upright(hand["v"]).tolist(), [], hand["f"])
mesh.update()
mesh.polygons.foreach_set("use_smooth", np.ones(len(mesh.polygons), dtype=bool))
glove = link("Glove", mesh)
bind(glove, rig)

# Share the same bone weights, but keep both surfaces editable.
bare = glove.copy()
bare.data = mesh.copy()
bare.name = bare.data.name = "Bare hand"
bare.data.vertices.foreach_set("co", upright(hand["bare"]).ravel())
bare.data.update()
ctx.scene.collection.objects.link(bare)
ctx.view_layer.update()
paint(bare, (.52, .32, .22))
bare.hide_render = True
bare.hide_set(True)
rig.hide_set(True)
paint(glove, hand["rgb"])
if "uv" in hand:
    uv = np.asarray(hand["uv"], dtype=np.float32)
    uv[:,1] = 1 - uv[:,1]
    mesh.uv_layers.new().data.foreach_set("uv", uv.ravel())
    tree = glove.active_material.node_tree
    textile = tree.nodes.new("ShaderNodeTexImage")
    textile.image = bpy.data.images.load(str(Path("textures/gauntlet.webp").resolve()))
    textile.image.pack()
    textile.location = (-580, -120)
    tree.links.new(textile.outputs["Color"],tree.nodes["Principled BSDF"].inputs["Base Color"])
glove.shape_key_add(name="Basis")
for pose in ("reach", "pull", "squeeze"):
    key = glove.shape_key_add(name=pose.title(), from_mix=False)
    key.data.foreach_set("co", upright(hand[pose]).ravel())
glove.active_shape_key_index = 0

# Use the same grip radius and paddle outline as steeringRig().
bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=16.5, depth=107, location=(116, 0, 1.5))
grip = ctx.object
grip.name = "Grip"
for face in grip.data.polygons:
    face.use_smooth = len(face.vertices) == 4
paint(grip, (.018, .021, .03))
outline = [(58, 39), (88, 46), (97, 42), (97, 1), (94, -1), (60, 2)]
n = len(outline)
verts = [(x, y, z) for y in (-2, 2) for x, z in outline]
faces = [list(reversed(range(n))), list(range(n, 2*n))]
for i in range(n):
    j = (i + 1) % n
    faces.append((i, j, j+n, i+n))
paddle = link("Paddle", bpy.data.meshes.new("Paddle"))
paddle.data.from_pydata(verts, [], faces)
paint(paddle, (.105, .12, .15))
driver = paddle.driver_add("location", 1).driver
var = driver.variables.new()
var.name = "pull"
var.type = "SINGLE_PROP"
var.targets[0].id_type = "KEY"
var.targets[0].id = glove.data.shape_keys
var.targets[0].data_path = 'key_blocks["Pull"].value'
driver.expression = "26 - 5 * pull"

bpy.ops.object.select_all(action="DESELECT")
glove.select_set(True)
ctx.view_layer.objects.active = glove
for area in (ctx.screen or bpy.data.screens["Layout"]).areas:
    space = area.spaces.active
    if area.type == "VIEW_3D":
        space.shading.color_type = "VERTEX"
        space.overlay.show_floor = False
        space.overlay.show_cursor = False
        view = space.region_3d
        view.view_location = (117, -20, 4)
        view.view_distance = 235
        view.view_rotation = Vector((.55, -1, .48)).to_track_quat("Z", "Y")
    if area.type == "PROPERTIES":
        space.context = "DATA"
ctx.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(Path(output).resolve()), compress=True)
