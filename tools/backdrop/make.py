"""Photographs what a dish is made of, out of focus, as the background of its card.

    python tools/backdrop/make.py [dish ...] [--samples 96] [--width 640] [--out folder]

The ingredients are the app's own models (content/raw). They lie on a table in the tone of the
dish, round the place where the dish will stand, and a real lens looks at them: it is focused on
the dish, so everything behind and before it melts. Needs Blender's `bpy`.
"""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
PICTURES = ROOT / "content" / "backdrops"
SHAPE = 1.25  # The picture is four wide and five tall.
SPAN = 0.30  # Metres across the picture where the dish stands.
DISH = 0.5  # How far down the picture the middle of the dish is.
ELEVATION = math.radians(40)  # As the dishes are seen (cameraDefaults in apps/api/media.ts).
LENS = 100
FSTOP = 1.7


def linear(colour):
    parts = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts]


def aim(thing, point):
    thing.rotation_euler = (Vector(point) - thing.location).to_track_quat("-Z", "Y").to_euler()


def lamp(at, watts, size, colour):
    data = bpy.data.lights.new("lamp", "AREA")
    data.shape, data.energy, data.size, data.color = "DISK", watts, size, colour
    thing = bpy.data.objects.new("lamp", data)
    bpy.context.scene.collection.objects.link(thing)
    thing.location = at
    aim(thing, (0, 0.05, 0))


def table(colour):
    bpy.ops.mesh.primitive_plane_add(size=6)
    material = bpy.data.materials.new("table")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    skin = nodes["Principled BSDF"]
    skin.inputs["Roughness"].default_value = 0.5
    skin.inputs["Specular IOR Level"].default_value = 0.35
    # Worn, not painted: slow patches a little lighter and darker than the tone.
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9
    noise.inputs["Detail"].default_value = 6
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = [*(c * 0.62 for c in colour), 1]
    mix.inputs["B"].default_value = [*(min(1, c * 1.5) for c in colour), 1]
    links.new(noise.outputs["Fac"], mix.inputs["Factor"])
    links.new(mix.outputs["Result"], skin.inputs["Base Color"])
    bpy.context.object.data.materials.append(material)


def camera():
    bpy.ops.object.camera_add()
    eye = bpy.context.scene.camera = bpy.context.object
    eye.data.sensor_fit = "HORIZONTAL"
    eye.data.lens = LENS
    away = SPAN * LENS / eye.data.sensor_width
    eye.data.clip_start = 0.01
    ray = Vector((0, -math.cos(ELEVATION), math.sin(ELEVATION)))
    eye.location = ray * away
    aim(eye, (0, 0, 0))
    # Moving the film, not the camera, so that the dish keeps its angle.
    eye.data.shift_y = (DISH - 0.5) * SHAPE
    eye.data.dof.use_dof = True
    eye.data.dof.focus_distance = away
    eye.data.dof.aperture_fstop = FSTOP
    bpy.context.view_layer.update()
    return eye


def spot(eye, u, v):
    """Where on the table a place in the picture lies, and metres per picture width there."""
    half = eye.data.sensor_width / (2 * LENS)
    ray = Vector(((u - 0.5) * 2 * half, (DISH - v) * 2 * half * SHAPE, -1))
    ray = eye.matrix_world.to_3x3() @ ray
    share = -eye.location.z / ray.z
    return eye.location + ray * share, 2 * half * share


def peppercorns(seed):
    """Loose peppercorns, dented like the dried berries they are."""
    draw = np.random.default_rng(seed)
    skin = bpy.data.materials.new("peppercorn")
    skin.use_nodes = True
    skin.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.022, 0.012, 0.008, 1)
    skin.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.42
    found = []
    for _ in range(11):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.0028 * draw.uniform(0.8, 1.15))
        corn = bpy.context.object
        for point in corn.data.vertices:
            point.co *= 1 + 0.05 * math.sin(point.co.x * 2600 + point.co.z * 1900 + corn.data.vertices[0].co.x)
        corn.data.materials.append(skin)
        bpy.ops.object.shade_smooth()
        reach, turn = 0.034 * math.sqrt(draw.uniform(0.02, 1)), draw.uniform(0, math.tau)
        corn.location = (reach * math.cos(turn), reach * math.sin(turn), 0.0028)
        found.append(corn)
    return found


def bring(food, seed):
    if food == "peppercorns":
        return peppercorns(seed)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "content" / "raw" / f"{food}.glb"))
    return [thing for thing in bpy.data.objects if thing not in before]


def lay(eye, thing, seed):
    """Sets one ingredient on the table where the picture wants it, as large as it wants it."""
    parts = bring(thing["food"], seed)
    bpy.context.view_layer.update()
    corners = np.array(
        [part.matrix_world @ Vector(c) for part in parts if part.type == "MESH" for c in part.bound_box]
    )
    low, high = corners.min(0), corners.max(0)
    where, width = spot(eye, *thing["at"])
    scale = thing["size"] * width / max(high[:2] - low[:2])
    middle = Vector((*((low + high) / 2)[:2], low[2]))
    place = (
        Matrix.Translation(where + Vector((0, 0, thing.get("lift", 0))))
        @ Matrix.Rotation(math.radians(thing.get("turn", 0)), 4, "Z")
        @ Matrix.Scale(scale, 4)
        @ Matrix.Translation(-middle)
    )
    for part in parts:
        if part.parent is None:
            part.matrix_world = place @ part.matrix_world


def photograph(dish, scene_of, options):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = options.samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.sample_clamp_indirect = 4
    scene.render.resolution_x = options.width
    scene.render.resolution_y = round(options.width * SHAPE)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = scene.world = bpy.data.worlds.new("room")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.09, 0.085, 0.08, 1)
    # From behind on the left, as on the dishes: it draws wet edges and lets leaves glow.
    lamp((-0.55, 0.62, 0.62), 15, 0.42, (1, 0.9, 0.76))
    lamp((0.6, -0.35, 0.5), 1.6, 0.6, (0.9, 0.94, 1))
    table(linear(scene_of["table"]))
    eye = camera()
    for index, thing in enumerate(scene_of["things"]):
        lay(eye, thing, index)
    kept = scene.render.image_settings
    kept.file_format, kept.color_mode, kept.quality = "WEBP", "RGB", options.quality
    scene.render.filepath = str(options.out / f"{dish}.webp")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("dishes", nargs="*")
    parser.add_argument("--samples", type=int, default=96)
    parser.add_argument("--width", type=int, default=640)
    parser.add_argument("--quality", type=int, default=78)
    parser.add_argument("--out", type=Path, default=PICTURES)
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else None)
    options.out = options.out.resolve()
    options.out.mkdir(parents=True, exist_ok=True)
    scenes = json.loads((PICTURES / "scenes.json").read_text())
    for name in options.dishes or scenes:
        photograph(name, scenes[name], options)
