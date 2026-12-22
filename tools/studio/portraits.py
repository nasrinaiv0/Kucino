"""Path-traced still photographs of the original dish and ingredient models.

blender -b --factory-startup --python-exit-code 1 -P tools/studio/portraits.py
Append -- [cooked/adobo raw/garlic ...] to limit the job. --proof renders small and fast.

Writes transparent WebP stills, with a soft contact shadow, into content/previews.
Shipped dish stills come from tools/previews.ts instead, to match the live view.
Only models from content/ are used. No photographs, scans or generated imagery.
Stills are pinned by digest: run tools/bindings.ts and review after changing them.
"""

import argparse
from math import cos, pi, radians, sin, tan
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
# Serving elevations match the interactive camera so a still and the live model agree.
ELEVATION = {"cooked/adobo": 39, "cooked/halo": 25}
SIZE = {"cooked": 940, "raw": 320}
SAMPLES = {"cooked": 96, "raw": 72}
FILL = 0.87
# The catcher also records a faint haze across the whole floor, which reads as a
# grey rectangle. The shadow is therefore kept to a soft ellipse under the dish.
HAZE = 0.05
SHADOW = 0.8
SPREAD = (0.9, 1.42)
# Outer share of the frame where anything left dissolves into nothing.
FADE = 0.085


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, location, watts, size, color, target):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.shape = "DISK"
    lamp.energy = watts
    lamp.size = size
    lamp.color = color
    obj = bpy.data.objects.new(name, lamp)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)


def studio(size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.seed = 0
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True  # OpenImageDenoise ships with Blender and the bpy wheel.
    scene.cycles.max_bounces = 6
    scene.cycles.transparent_max_bounces = 16
    scene.cycles.sample_clamp_indirect = 3
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.02
    world = scene.world = bpy.data.worlds.new("Studio")
    world.use_nodes = True
    back = world.node_tree.nodes["Background"]
    back.inputs["Color"].default_value = (0.8, 0.77, 0.72, 1.0)
    back.inputs["Strength"].default_value = 0.34
    return scene


def subject(path):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path), import_shading="NORMALS")
    meshes = [o for o in bpy.context.scene.objects if o not in before and o.type == "MESH"]
    if not meshes:
        raise ValueError(f"No geometry in {path}")
    clouds = []
    for obj in meshes:
        xyz = np.empty(3 * len(obj.data.vertices), dtype=np.float32)
        obj.data.vertices.foreach_get("co", xyz)
        matrix = np.array(obj.matrix_world)
        clouds.append(xyz.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3])
    return np.concatenate(clouds)


def photograph(key, target, proof):
    kind = key.split("/")[0]
    size = SIZE[kind] // (3 if proof else 1)
    scene = studio(size, 12 if proof else SAMPLES[kind])
    points = subject(ROOT / "content" / f"{key}.glb")
    elevation = radians(ELEVATION.get(key, 40 if kind == "cooked" else 43))
    ray = np.array((0.0, -cos(elevation), sin(elevation)))
    side = np.array((1.0, 0.0, 0.0))
    up = np.cross(ray, side)
    basis = np.stack((side, up, ray))
    projected = points @ basis.T
    middle = (projected.min(axis=0) + projected.max(axis=0)) * 0.5
    local = projected - middle
    centre = Vector(middle @ basis)

    cam = bpy.data.cameras.new("Lens")
    cam.lens = 90
    cam.clip_start = 0.001
    cam.clip_end = 100.0
    camera = bpy.data.objects.new("Lens", cam)
    scene.collection.objects.link(camera)
    slope = tan(cam.angle_x * 0.5) * FILL
    distance = float(np.max(local[:, 2] + np.abs(local[:, :2]).max(axis=1) / slope))
    camera.location = centre + Vector(ray) * distance
    aim(camera, centre)
    scene.camera = camera

    # Lights scale with the subject so a garlic clove and a platter match.
    radius = float(np.abs(local[:, :2]).max())
    floor = float(points[:, 2].min())

    def lamp(name, azimuth, height, reach, power, spread, color):
        a = radians(azimuth)
        spot = centre + Vector((sin(a) * cos(height), -cos(a) * cos(height), sin(height))) * radius * reach
        softbox(name, spot, power * (radius * reach) ** 2, radius * spread, color, centre)

    lamp("Window", -48, radians(66), 4.2, 13.0, 4.2, (1.0, 0.92, 0.8))
    lamp("Rim", 148, radians(44), 3.8, 10.0, 0.9, (1.0, 0.95, 0.88))
    lamp("Fill", 62, radians(26), 4.6, 2.6, 3.0, (0.9, 0.93, 1.0))

    bpy.ops.mesh.primitive_plane_add(size=radius * 9, location=(centre.x, centre.y, floor - radius * 0.002))
    bpy.context.object.is_shadow_catcher = True

    # Where the dish would sit if flattened onto the floor, as a share of the frame.
    base = points.copy()
    base[:, 2] = floor
    seen = (base - np.array(camera.location)) @ basis.T
    lens = 2.0 * tan(cam.angle_x * 0.5)
    screen = 0.5 + seen[:, :2] / (-seen[:, 2:3] * lens) * (1.0, -1.0)
    low, high = screen.min(axis=0), screen.max(axis=0)

    scene.render.filepath = str(target)
    bpy.ops.render.render(write_still=True)
    settle(target, (low + high) * 0.5, (high - low) * 0.5)


def smooth(value):
    value = np.clip(value, 0.0, 1.0)
    return value * value * (3.0 - 2.0 * value)


def settle(path, centre, reach):
    """Shape the contact shadow so a still never shows a frame or a hard border."""
    image = Image.open(path).convert("RGBA")
    pixels = np.asarray(image, dtype=np.float32).copy()
    width, height = image.size
    column = (np.arange(width) + 0.5) / width
    row = (np.arange(height) + 0.5) / height

    # Catcher pixels are black with partial coverage; the food is left untouched.
    shade = np.clip((24.0 - pixels[..., :3].max(axis=2)) / 16.0, 0.0, 1.0)
    offset = np.hypot(
        (column[None, :] - centre[0]) / reach[0], (row[:, None] - centre[1]) / reach[1]
    )
    within = 1.0 - smooth((offset - SPREAD[0]) / (SPREAD[1] - SPREAD[0]))
    alpha = pixels[..., 3] / 255.0
    shadow = np.clip((alpha - HAZE) / (1.0 - HAZE), 0.0, 1.0) * SHADOW * within
    alpha = alpha * (1.0 - shade) + shadow * shade

    x = np.minimum(column, column[::-1]) / FADE
    y = np.minimum(row, row[::-1]) / FADE
    alpha *= smooth(np.minimum(x[None, :], y[:, None]))
    pixels[..., 3] = alpha * 255.0
    Image.fromarray(pixels.round().astype(np.uint8), "RGBA").save(path, "WEBP", quality=88, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("keys", nargs="*")
    parser.add_argument("--output", type=Path, default=ROOT / "content" / "previews")
    parser.add_argument("--proof", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    options.output.mkdir(parents=True, exist_ok=True)
    keys = options.keys or [
        f"{kind}/{path.stem}"
        for kind in ("cooked", "raw")
        for path in sorted((ROOT / "content" / kind).glob("*.glb"))
    ]
    for key in keys:
        kind, name = key.split("/")
        target = options.output / f"{'raw_' if kind == 'raw' else ''}{name}.webp"
        photograph(key, target, options.proof)
        print(f"portrait {key} {target.stat().st_size} bytes", flush=True)


if __name__ == "__main__":
    main()
