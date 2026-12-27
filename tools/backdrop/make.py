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
import tempfile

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
GLOW = 1.1  # How much brighter than its tone the table may look.
FSTOP = 1.4


def linear(colour):
    parts = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts]


def aim(thing, point):
    thing.rotation_euler = (Vector(point) - thing.location).to_track_quat("-Z", "Y").to_euler()


def lamp(at, watts, size, colour, towards):
    data = bpy.data.lights.new("lamp", "AREA")
    data.shape, data.energy, data.size, data.color = "DISK", watts, size, colour
    thing = bpy.data.objects.new("lamp", data)
    bpy.context.scene.collection.objects.link(thing)
    thing.location = at
    aim(thing, towards)


def table(colour):
    bpy.ops.mesh.primitive_plane_add(size=6)
    material = bpy.data.materials.new("table")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    skin = nodes["Principled BSDF"]
    skin.inputs["Roughness"].default_value = 0.62
    skin.inputs["Specular IOR Level"].default_value = 0.18
    # Worn, not painted: slow patches a little lighter and darker than the tone.
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9
    noise.inputs["Detail"].default_value = 6
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = [*(c * 0.75 for c in colour), 1]
    mix.inputs["B"].default_value = [*(min(1, c * 1.35) for c in colour), 1]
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


def stand_in(width):
    """Where the dish will stand it keeps the light off the table, though it is not seen itself."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=SPAN * width / 2)
    dish = bpy.context.object
    dish.scale.z = 0.16
    dish.location.z = SPAN * width * 0.07
    dish.visible_camera = False
    dish.visible_glossy = False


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


def expose(scene, options, tone):
    """Takes a tiny trial, as a photographer does, so that the table comes out in its own tone.
    The card is filled with that tone, and the picture has to melt into it."""
    size, samples = scene.render.resolution_percentage, scene.cycles.samples
    scene.render.resolution_percentage, scene.cycles.samples = 25, 16
    kept = scene.render.image_settings
    kept.file_format, kept.color_mode = "OPEN_EXR", "RGB"
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = str(Path(folder) / "trial.exr")
        bpy.ops.render.render(write_still=True)
        trial = bpy.data.images.load(scene.render.filepath)
        wide, tall = trial.size
        light = np.empty(wide * tall * trial.channels, dtype=np.float32)
        trial.pixels.foreach_get(light)
        bpy.data.images.remove(trial)
    # The clear part of the table under the dish. Rows are counted from below.
    light = light.reshape(tall, wide, -1)[int(tall * 0.06) : int(tall * 0.16), int(wide * 0.3) : int(wide * 0.7), :3]
    weights = np.array((0.2126, 0.7152, 0.0722))
    share = GLOW * np.dot(tone, weights) / np.median(light @ weights)
    scene.view_settings.exposure = math.log2(share)
    print(options.width, "exposure", round(math.log2(share), 2))
    scene.render.resolution_percentage, scene.cycles.samples = size, samples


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
    # Keeps the colour of ripe fruit, where a film curve would turn it to dust.
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    world = scene.world = bpy.data.worlds.new("room")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.3, 0.28, 0.26, 1)
    # High on the left, as on the dishes, and one behind, where a bowl of sauce mirrors it: it
    # draws wet edges and lets leaves glow. What lies far back gets as much light as what lies near.
    lamp((-0.62, 0.12, 0.8), 13, 0.36, (1, 0.93, 0.83), (0, 0.12, 0))
    lamp((0.08, 1.0, 0.72), 6 * scene_of.get("glint", 1), 0.26, (1, 0.88, 0.72), (0.05, 0.15, 0))
    table(linear(scene_of["table"]))
    eye = camera()
    stand_in(scene_of.get("stand", 0.55))
    for index, thing in enumerate(scene_of["things"]):
        lay(eye, thing, index)
    expose(scene, options, linear(scene_of["table"]))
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
