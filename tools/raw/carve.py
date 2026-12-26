"""Sculpts food in Blender at a detail phones could not hold, then bakes it down.

Every piece is cut into hundreds of thousands of facets and shaped by geometry nodes.
A light copy keeps the outline. Cycles writes everything finer into its textures.
"""

import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import bpy
import numpy as np
from nodes import Sculpt
from PIL import Image
from physics import TURN
from studio import Finish, Surface


# Most facets while the large forms are made, and while the fine ones are.
ROUGH, FINE = 160_000, 1_500_000


@dataclass
class Plan:
    """What to do with one material. Heights are in the sculpture's own units."""

    #: Large forms that change the outline, and fine ones that only show in the light.
    form: Callable[[Sculpt], None] | None
    skin: Callable[[Sculpt], None]
    #: Triangles in the light copy.
    keep: int
    #: Longest edge while the large forms are made, and how often it is halved after.
    grid: float = 0.03
    finer: int = 2
    size: int = 1024
    #: How much of the shade inside small folds to paint in.
    shade: float = 0.5
    #: Fuses pieces that overlap into one skin, at this spacing.
    fuse: float = 0.0


def linear(color):
    c = np.clip(np.asarray(color, dtype=float) / 255, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def screen(light):
    light = np.clip(light, 0, 1)
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055) * 255


def _picture(name, array, folder, *, data):
    path = Path(folder) / f"{name}.png"
    Image.fromarray(np.clip(np.rint(array), 0, 255).astype("uint8")).save(path)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color" if data else "sRGB"
    image.pack()
    return image


def _join(parts):
    """All pieces as one Blender mesh, with texture seams closed."""
    points, faces, wraps, tints, rests = [], [], [], [], []
    offset, numbers = 0, []
    for number, part in enumerate(parts):
        unique, first, weld = np.unique(part.points, axis=0, return_index=True, return_inverse=True)
        rest = part.points if part.rest is None else part.rest
        # Each piece looks at another corner of the noise, so no two are alike.
        rests.append(rest[first] @ TURN.T - rest.mean(0) @ TURN.T + np.array([1.7, 2.9, 4.3]) * number * 3)
        points.append(unique @ TURN.T)
        faces.append(weld.ravel()[part.faces] + offset)
        wraps.append(part.uv[part.faces].reshape(-1, 2))
        tints.append(linear(part.color[first]))
        numbers.append(np.full(len(unique), float(number)))
        offset += len(unique)
    mesh = bpy.data.meshes.new("food")
    points, faces, wraps = (np.concatenate(rows) for rows in (points, faces, wraps))
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    # Blender counts the second texture direction upwards.
    uv = mesh.uv_layers.new(name="wrap_uv")
    uv.data.foreach_set("uv", (wraps * [1, -1] + [0, 1]).ravel().astype("f4"))
    wrap = np.zeros((len(points), 3))
    wrap[faces.ravel(), :2] = wraps
    wrap[:, 2] = np.concatenate(numbers)
    tint = np.column_stack([np.concatenate(tints), np.ones(len(points))])
    for name, kind, key, values in (
        ("rest", "FLOAT_VECTOR", "vector", np.concatenate(rests)),
        ("wrap", "FLOAT_VECTOR", "vector", wrap),
        ("tint", "FLOAT_COLOR", "color", tint),
    ):
        mesh.attributes.new(name, kind, "POINT").data.foreach_set(key, values.ravel().astype("f4"))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    mesh.update()
    return mesh


def _object(name, mesh):
    item = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(item)
    return item


def _applied(item, name):
    """The mesh as its modifiers leave it."""
    graph = bpy.context.evaluated_depsgraph_get()
    graph.update()
    return _object(name, bpy.data.meshes.new_from_object(item.evaluated_get(graph)))


def _sculpted(item, name, recipe):
    sculpt = Sculpt(name)
    recipe(sculpt)
    modifier = item.modifiers.new(name, "NODES")
    modifier.node_group = sculpt.finish()


def _divide(item, levels, most):
    """Cuts every facet in four, `levels` times, or fewer if that would pass `most`."""
    room = np.log(most / max(1, len(item.data.polygons) * _corners(item.data) / 3)) / np.log(4)
    levels = min(levels, int(room))
    if levels > 0:
        modifier = item.modifiers.new("finer", "SUBSURF")
        modifier.levels = modifier.render_levels = levels


def _corners(mesh):
    return len(mesh.loops) / max(1, len(mesh.polygons))


def _longest(mesh):
    at = np.empty(len(mesh.vertices) * 3, dtype="f4")
    mesh.vertices.foreach_get("co", at)
    ends = np.empty(len(mesh.edges) * 2, dtype="i4")
    mesh.edges.foreach_get("vertices", ends)
    a, b = at.reshape(-1, 3)[ends.reshape(-1, 2)].transpose(1, 0, 2)
    return float(np.quantile(np.linalg.norm(a - b, axis=1), 0.9))


def _surface(finish, folder):
    """What the camera sees: the painted maps, then the colour the nodes worked out."""
    material = bpy.data.materials.new("skin")
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    paint = tree.nodes.new("ShaderNodeAttribute")
    paint.attribute_name = "paint"
    color = paint.outputs["Color"]
    wrap = tree.nodes.new("ShaderNodeUVMap")
    wrap.uv_map = "wrap_uv"

    def sample(name, array, *, data):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = _picture(name, array, folder, data=data)
        tree.links.new(wrap.outputs[0], node.inputs[0])
        return node.outputs[0]

    if finish.albedo is not None:
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        tree.links.new(color, mix.inputs[6])
        tree.links.new(sample("albedo", finish.albedo, data=False), mix.inputs[7])
        color = mix.outputs[2]
    emit = tree.nodes.new("ShaderNodeEmission")
    tree.links.new(color, emit.inputs[0])
    skin = tree.nodes.new("ShaderNodeBsdfDiffuse")
    if finish.normal is not None:
        relief = tree.nodes.new("ShaderNodeNormalMap")
        relief.uv_map = "wrap_uv"
        # The studio's maps point down the picture and Blender's point up it.
        turned = finish.normal * [1, -1, 1] + [0, 255, 0]
        tree.links.new(sample("relief", turned, data=True), relief.inputs["Color"])
        tree.links.new(relief.outputs[0], skin.inputs["Normal"])
    # Normals come from the skin and colour from the light it gives off.
    both = tree.nodes.new("ShaderNodeAddShader")
    tree.links.new(emit.outputs[0], both.inputs[0])
    tree.links.new(skin.outputs[0], both.inputs[1])
    tree.links.new(both.outputs[0], output.inputs[0])
    return material


def _bake(high, low, kind, plan, reach, samples):
    image = bpy.data.images.new(kind, plan.size, plan.size, float_buffer=True, is_data=True)
    material = low.data.materials[0]
    node = material.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    material.node_tree.nodes.active = node
    scene = bpy.context.scene
    scene.cycles.samples = samples
    for item in scene.objects:
        item.select_set(item in (high, low))
        item.hide_render = item not in (high, low)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(
        type=kind,
        use_selected_to_active=True,
        cage_extrusion=reach,
        max_ray_distance=reach * 2.5,
        margin=12,
        margin_type="EXTEND",
        normal_space="TANGENT",
    )
    pixels = np.empty(plan.size**2 * 4, dtype="f4")
    image.pixels.foreach_get(pixels)
    # Blender's first row is the bottom one.
    pixels = pixels.reshape(plan.size, plan.size, 4)[::-1].astype(float)
    # Texels no food uses stay neutral.
    used = pixels[..., :3].sum(-1) > 1e-4
    empty = [0.5, 0.5, 1] if kind == "NORMAL" else pixels[used, :3].mean(0)
    return np.where(used[..., None], pixels[..., :3], empty)


def _export(low):
    """The light copy as one surface. A point is split wherever its texture place is."""
    mesh = low.data
    mesh.calc_loop_triangles()
    count = len(mesh.vertices)
    at, normal = np.empty(count * 3, dtype="f4"), np.empty(count * 3, dtype="f4")
    mesh.vertices.foreach_get("co", at)
    mesh.vertices.foreach_get("normal", normal)
    corners = np.empty(len(mesh.loop_triangles) * 3, dtype="i4")
    mesh.loop_triangles.foreach_get("loops", corners)
    owner = np.empty(len(mesh.loops), dtype="i4")
    mesh.loops.foreach_get("vertex_index", owner)
    uv = np.empty(len(mesh.loops) * 2, dtype="f4")
    mesh.uv_layers["baked"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2).astype(float)
    key = np.column_stack([owner, np.rint(uv * 1e6)])
    _, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True)
    points = at.reshape(-1, 3).astype(float) @ TURN
    normals = normal.reshape(-1, 3).astype(float) @ TURN
    return Surface(
        points[owner[first]],
        uv[first] * [1, -1] + [0, 1],
        np.full((len(first), 3), 255.0),
        weld.ravel()[corners].reshape(-1, 3),
        normal=normals[owner[first]],
    )


def carve(finish, parts, plan):
    """Returns the finish with baked maps and the light copy that wears them."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.seed = "CPU", 7
    scene.world = bpy.data.worlds.new("room")
    rough = _object("rough", _join(parts))
    if plan.fuse:
        fused = rough.modifiers.new("fuse", "REMESH")
        fused.mode, fused.voxel_size, fused.use_smooth_shade = "VOXEL", plan.fuse, True
    else:
        _divide(rough, int(np.ceil(np.log2(max(1, _longest(rough.data) / plan.grid)))), ROUGH)
    if plan.form:
        _sculpted(rough, "form", plan.form)
    shaped = _applied(rough, "shaped")

    low = _applied(shaped, "low")
    total = len(low.data.loop_triangles) or sum(len(p.vertices) - 2 for p in low.data.polygons)
    thin = low.modifiers.new("thin", "DECIMATE")
    thin.ratio, thin.use_collapse_triangulate = min(1, plan.keep / total), True
    low = _applied(low, "light")

    _divide(shaped, plan.finer, FINE)
    _sculpted(shaped, "skin", plan.skin)
    high = _applied(shaped, "high")
    high.data.polygons.foreach_set("use_smooth", np.ones(len(high.data.polygons), dtype=bool))
    low.data.polygons.foreach_set("use_smooth", np.ones(len(low.data.polygons), dtype=bool))

    for layer in list(low.data.uv_layers):
        low.data.uv_layers.remove(layer)
    low.data.uv_layers.new(name="baked")
    for item in scene.objects:
        item.select_set(item is low)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=0.006, area_weight=0.3)
    bpy.ops.object.mode_set(mode="OBJECT")

    target = bpy.data.materials.new("target")
    target.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(target)
    with tempfile.TemporaryDirectory() as folder:
        high.data.materials.clear()
        high.data.materials.append(_surface(finish, folder))
        reach = plan.grid * 0.9
        relief = _bake(high, low, "NORMAL", plan, reach, 4)
        light = _bake(high, low, "EMIT", plan, reach, 4)
        if plan.shade:
            scene.world.light_settings.distance = plan.grid * 4
            hollow = _bake(high, low, "AO", plan, reach, 24)
            light *= 1 - plan.shade * (1 - np.clip(hollow, 0, 1))
    albedo = screen(light)
    name = finish.name
    return Finish(name, finish.roughness, albedo, relief * 255), _export(low)
