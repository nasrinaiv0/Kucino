"""Render the exported meshes after a clean import in a Blender background process."""

import argparse
from pathlib import Path
import sys
import math

import bpy
import numpy as np
from mathutils import Vector


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def softbox(name, location, watts, size, color):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.shape = "DISK"
    lamp.energy = watts
    lamp.size = size
    lamp.color = color
    obj = bpy.data.objects.new(name, lamp)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, (0, 0, .03))


def scene_setup(options):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = options.samples
    scene.cycles.use_denoising = getattr(bpy.app.build_options, "openimagedenoise", False)
    scene.cycles.max_bounces = 4
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_x = options.width
    scene.render.resolution_y = int(options.width * (.853 if options.angle < 62 else 1.))
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = scene.world = bpy.data.worlds.new("Studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (.26, .245, .231, 1.)
    softbox("Key", (-.25, -.3, .35), 3.25, .245, (1., .938, .84))
    softbox("Strip", (.12, .23, .25), 3.0, .18, (1., .94, .85))
    softbox("Fill", (.37, -.2, .12), 1., .24, (.82, .89, 1.))
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0., 0., -.00012))
    mat = bpy.data.materials.new("Studio backdrop")
    mat.diffuse_color = (.071, .113, .102, 1.)
    mat.roughness = .86
    bpy.context.object.data.materials.append(mat)
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.lens = 75
    cam.data.clip_start = .001
    cam.data.clip_end = 10.
    return scene, cam


def render(options, path):
    scene, cam = scene_setup(options)
    bpy.ops.import_scene.gltf(filepath=str(path), import_shading="NORMALS")
    groups = [o for o in bpy.context.scene.objects if o.name.startswith(("vessel", "food_"))]
    assert any(o.name.startswith("food_") for o in groups)
    assert any(o.name == "vessel" for o in groups)
    # Frame all vertices. This also covers tall stemmed desserts and profile views.
    clouds = []
    for obj in groups:
        xyz = np.empty(3 * len(obj.data.vertices), dtype=np.float32)
        obj.data.vertices.foreach_get("co", xyz)
        matrix = np.array(obj.matrix_world)
        clouds.append(xyz.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3])
    vertices = np.concatenate(clouds)
    theta, phi = math.radians(options.yaw), math.radians(options.angle)
    ray = np.array((math.sin(theta) * math.cos(phi), -math.cos(theta) * math.cos(phi), math.sin(phi)))
    side = np.array((math.cos(theta), math.sin(theta), 0.))
    up = np.cross(ray, side)
    basis = np.stack((side, up, ray))
    projection = vertices @ basis.T
    center = (projection.min(axis=0) + projection.max(axis=0)) * .5
    local = projection - center
    local[:, 1] *= scene.render.resolution_x / scene.render.resolution_y
    slope = math.tan(cam.data.angle_x * .5)
    distance = np.max(local[:, 2] + 1.116 * np.abs(local[:, :2]).max(axis=1) / slope)
    target = Vector(center @ basis)
    cam.location = target + Vector(ray) * (distance / options.zoom)
    aim(cam, target)
    scene.render.filepath = str(options.output / f"{path.stem}-{options.yaw}-{options.angle}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("files", type=Path, nargs="+")
    parser.add_argument("--angle", type=int, default=39)
    parser.add_argument("--yaw", type=int, default=0)
    parser.add_argument("--zoom", type=float, default=1.)
    parser.add_argument("--width", type=int, default=820)
    parser.add_argument("--samples", type=int, default=10)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    for p in options.files:
        render(options, p.resolve())
