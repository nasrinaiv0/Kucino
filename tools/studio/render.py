"""Generate the three original studio backdrops. All lengths are in metres.

blender -b --factory-startup -t 2 --python-exit-code 1 -P tools/studio/render.py
Append -- --shot mid --proof /tmp/studio to render a reduced preview.
"""

import argparse
from math import cos, exp, pi, radians, sin
from pathlib import Path
import sys

import bpy
from mathutils import Vector


ASSETS = Path(__file__).resolve().parents[2] / "content" / "studio"
SIZES = {"wide": (2560, 512), "mid": (1728, 576), "phone": (992, 640)}
ELEVATION = radians(39)
DISTANCE = 1.04
FIELD = 0.216
SUN = Vector((-0.88, 0.62, 1))
MM = 0.001
# Cozy Bakery palette. Dark theme: a roasted stone counter with cinnamon linen.
# Light theme: buttercream limestone with caramel linen, close to the app paper
# colour so the still dissolves into the page. Values are scene-linear RGB.
PALETTES = {
    "": {"stone": ((0.010, 0.0048, 0.0028), (0.084, 0.043, 0.023)),
         "yarn": ((0.085, 0.026, 0.012), (0.29, 0.095, 0.042)),
         "sky": (0.165, 0.14, 0.122), "exposure": 0.0},
    "-light": {"stone": ((0.72, 0.62, 0.49), (0.92, 0.85, 0.74)),
               "yarn": ((0.38, 0.2, 0.072), (0.68, 0.42, 0.17)),
               "sky": (0.168, 0.142, 0.124), "exposure": 0.24},
}
PALETTE = PALETTES[""]


def mesh(name, points, faces, material=None, uv=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    if material:
        data.materials.append(material)
    if uv:
        layer = data.uv_layers.new()
        for loop in data.loops:
            layer.data[loop.index].uv = uv[loop.vertex_index]
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def sheet(name, rows, cols, sample, material, thickness):
    points, faces, uv = [], [], []
    for i in range(rows + 1):
        for j in range(cols + 1):
            p, tex = sample(i, j)
            points.append(p)
            uv.append(tex)
            if i and j:
                k = len(points) - 1
                faces.append((k - cols - 2, k - 1, k, k - cols - 1))
    obj = mesh(name, points, faces, material, uv)
    for face in obj.data.polygons:
        face.use_smooth = True
    solid = obj.modifiers.new("Fold thickness", "SOLIDIFY")
    solid.thickness = thickness
    bevel = obj.modifiers.new("Rounded edges", "BEVEL")
    bevel.width = thickness * 0.47
    bevel.segments = 3
    return obj


class Surface:
    def __init__(self, name, roughness, metallic=0):
        self.material = bpy.data.materials.new("MAT_" + name)
        self.material.use_nodes = True
        self.tree = self.material.node_tree
        self.shader = self.tree.nodes["Principled BSDF"]
        self.set("Roughness", roughness)
        self.set("Metallic", metallic)
        self.tex = self.tree.nodes.new("ShaderNodeTexCoord").outputs

    def feed(self, inp, x):
        if isinstance(x, bpy.types.NodeSocket):
            self.tree.links.new(x, inp)
        else:
            inp.default_value = x

    def set(self, name, value):
        self.feed(self.shader.inputs[name], value)

    def noise(self, scale, detail, roughness=0.55, uv="Object"):
        node = self.tree.nodes.new("ShaderNodeTexNoise")
        self.feed(node.inputs["Vector"], self.tex[uv])
        self.feed(node.inputs["Scale"], scale)
        self.feed(node.inputs["Detail"], detail)
        self.feed(node.inputs["Roughness"], roughness)
        return node.outputs["Fac"]

    def ramp(self, value, start, end, color1, color2):
        node = self.tree.nodes.new("ShaderNodeValToRGB")
        self.feed(node.inputs[0], value)
        for stop, pos, rgb in zip(node.color_ramp.elements, (start, end), (color1, color2)):
            stop.position = pos
            stop.color = (*rgb, 1)
        return node.outputs[0]

    def math(self, op, *args):
        node = self.tree.nodes.new("ShaderNodeMath")
        node.operation = op
        for i, x in enumerate(args):
            self.feed(node.inputs[i], x)
        return node.outputs[0]

    def bump(self, height, distance):
        node = self.tree.nodes.new("ShaderNodeBump")
        self.feed(node.inputs["Distance"], distance)
        self.feed(node.inputs["Height"], height)
        self.set("Normal", node.outputs[0])


def counter():
    # Fine-grained honed stone with broad mineral clouds.
    mat = Surface("Stone_Forest", 0.81)
    mat.set("Specular IOR Level", 0.11)
    clouds = mat.noise(39, 7, 0.69)
    grain = mat.noise(275, 4, 0.63)
    variation = mat.math("MULTIPLY_ADD", grain, 1.3, clouds)
    value = mat.math("MULTIPLY", variation, 0.5)
    mat.set("Base Color", mat.ramp(value, 0.42, 0.72,
                                    *PALETTE["stone"]))
    mat.bump(grain, 0.00047)
    mesh("Honed slab", [(-2, -1, 0), (2, -1, 0), (2, 1, 0), (-2, 1, 0)],
         [(0, 1, 2, 3)], mat.material)


def cloth():
    flax = Surface("Fabric_Sage", 0.89)
    flax.set("Sheen Weight", 0.19)
    flax.set("Sheen Tint", (0.82, 0.88, 0.75, 1))
    fiber = flax.noise(720, 3, 0.61, "UV")
    split = flax.tree.nodes.new("ShaderNodeSeparateXYZ")
    flax.feed(split.inputs[0], flax.tex["UV"])
    warp, weft = [flax.math("SINE", flax.math("MULTIPLY", split.outputs[axis], freq))
                  for axis, freq in enumerate((6300, 7300))]
    weave = flax.math("MULTIPLY_ADD", flax.math("MULTIPLY", warp, weft), 0.22, fiber)
    mask = flax.math("MULTIPLY_ADD", flax.noise(40, 4, 0.65, "UV"), 0.28, weave)
    yarn = flax.ramp(mask, 0.28, 1, *PALETTE["yarn"])

    # Two changes of yarn in the weft just above the turned hem.
    def stripe(pos, width):
        d = flax.math("ABSOLUTE", flax.math("SUBTRACT", split.outputs["Y"], pos))
        return flax.math("LESS_THAN", d, width)

    trim = flax.tree.nodes.new("ShaderNodeMixRGB")
    flax.feed(trim.inputs[0], flax.math("ADD", stripe(0.012, 0.0011), stripe(0.016, 0.0005)))
    flax.feed(trim.inputs[1], yarn)
    flax.feed(trim.inputs[2], (0.42, 0.445, 0.346, 1))
    flax.set("Base Color", trim.outputs[0])
    flax.bump(weave, 0.00032)
    return flax.material


def spoon(place, center):
    metal = Surface("Metal_Brass", 0.21, 1)
    metal.set("Base Color", (0.95, 0.61, 0.27, 1))
    metal.set("Roughness", metal.math("MULTIPLY_ADD", metal.noise(730, 2), 0.19, 0.105))
    # Distance from the tip, half width, center height and edge rise, in mm.
    profile = [
        (0, 0.4, 20, 0), (0.5, 4, 18.8, 0.9), (2.5, 9, 16.6, 3),
        (7, 14, 13.3, 6), (13, 17.5, 10.6, 8.1), (20, 20.2, 8.9, 9.1),
        (27, 21.4, 8.3, 9.5), (34, 21.3, 8.6, 9.2), (41, 19.8, 10, 8.2),
        (47, 17.2, 12.6, 6.5), (52, 13.6, 15.9, 4.1), (55, 10, 18.5, 2),
        (57, 7.3, 20.0, 0.6), (59, 4.8, 20.7, -0.1), (62, 3.2, 21, -0.3),
        (66, 3, 21.4, -0.5), (74, 3.1, 21.4, -0.6), (86, 3.4, 20.7, -0.6),
        (107, 3.9, 18.7, -0.6), (141, 5, 13.3, -0.75), (160, 6, 10.2, -0.8),
        (172, 6.5, 8.5, -0.85), (181, 6.6, 8.2, -0.9), (185, 6.1, 8.5, -0.9),
        (187, 4.9, 8.9, -0.75), (188.5, 2.8, 9, -0.4), (189, 0.3, 9.1, 0)
    ]

    def sample(i, j):
        t, width, height, rise = profile[i]
        f = sin(pi * (j / 28 - 0.5))
        x = width * f
        z = height + rise * (0.87 * f**2 + 0.13 * f**4)
        return place(center + x, 24 + t, z), (x * MM, t * MM)

    obj = sheet("Satin brass spoon", len(profile) - 1, 28, sample, metal.material, 1.55 * MM)
    obj.modifiers.new("Forged curves", "SUBSURF").levels = 2
    obj.modifiers.move(2, 0)


def setting(shot):
    if shot == "phone":
        return
    x, y, angle, center = {
        "wide": (260, 75, 38, 60),
        "mid": (192, 86, 3, 43),
    }[shot]
    ca, sa = cos(radians(angle)), sin(radians(angle))

    def place(u, v, z):
        return (x + ca * u + sa * v) * MM, (y + sa * u - ca * v) * MM, z * MM

    fabric = cloth()
    # Cross section of the folded cloth. The leading edge is a continuous
    # soft roll. The loose, hemmed edge lies underneath the top layer.
    cross_section = [(u, 0) for u in range(213, 0, -1)]
    for i in range(13):
        angle = pi * i / 12
        cross_section.append((-3.1 * sin(angle), (1 - cos(angle)) / 2))
    cross_section.extend((u, 1) for u in range(1, 220))

    def sample(i, j):
        s, top = cross_section[j]
        t = i * 1.2
        warp = 3 * sin(0.032 * t) - 1.8 * cos(0.053 * t) + 0.46 * sin(0.16 * t)
        u = s + warp + 1.58 * sin(0.029 * s + 0.078 * t)
        v = t + 2 * sin(0.062 * s - 0.01 * t) + 1.1 * sin(0.18 * s) + 0.01 * max(0, s)**1.2
        v += 0.072 * s * (1 - top)
        edge = min(t, 348 - t, 219 - s)
        crinkle = 1.25 * cos(0.14 * u + 0.05 * v) + 0.42 * cos(0.43 * u - 0.09 * v)
        crinkle += 0.85 * cos(0.28 * u - 0.15 * v) * cos(0.073 * u + 0.05 * v)
        f = 16 + 7 * sin(t * 0.033) - 0.022 * t
        ridge = 7 * exp(-((u - f) / 8)**2) * (0.8 + 0.4 * cos(t * 0.035))
        crease = u - 71 - 8 * sin(0.021 * t) - t * 0.07
        ridge += 11 * exp(-((crease - 17) / 11)**2) + 5 * exp(-((crease + 9) / 8)**2)
        roll = 4 * exp(-((v + 0.36 * u - 52) / 13)**2)
        roll += 6 * exp(-((v - 0.43 * u - 157) / 14)**2)
        compression = 1 - exp(-((u - center) / 21)**4)
        folds = max(0, 1.4 + crinkle + ridge + roll) * compression * (1 - 0.66 * exp(-t / 19))
        hem = 1.3 * exp(-edge / 2) - 0.82 * exp(-((edge - 8) / 1.1)**2)
        z = 0.25 + top * 6 + folds * (0.13 + top * 0.87) + hem * top
        return place(u, v, z), (s * MM, t * MM)

    sheet("Folded napkin", 290, len(cross_section) - 1, sample, fabric, 1.38 * MM)
    spoon(place, center)


def light(collection, role, kind, location, target, power, color, size):
    lamp = bpy.data.lights.new("LGT_" + role, kind)
    lamp.energy = power
    lamp.color = color
    if kind == "AREA":
        lamp.shape = "RECTANGLE"
        lamp.size, lamp.size_y = size
    else:
        lamp.angle = radians(size)
    obj = bpy.data.objects.new(lamp.name, lamp)
    obj.location = location
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    collection.objects.link(obj)


def flags(shot):
    # A branch outside the picture filters the sun. Coordinates specify
    # the points where each leaf's shadow lands on the worktop.
    left = {"wide": -0.512, "mid": -0.349, "phone": -0.248}[shot]
    leaves = [
        (-28, 180, 37, -145, 24), (12, 154, 101, -104, 22), (50, 199, 166, -14, 15),
        (85, 194, 249, 42, 23), (111, 232, 235, 95, 17), (132, 238, 333, 158, 23),
        (-33, 178, 99, 186, 24), (-62, -14, 84, -186, 31),
    ]
    for idx, (x, y, x2, y2, width) in enumerate(leaves):
        h = 0.162 + 0.056 * sin(idx * 1.72)
        offset = Vector((left, 0.012, 0)) + SUN * h
        a = Vector((x, y, 0)) * MM + offset
        b = Vector((x2, y2, 0)) * MM + offset
        normal = (b - a).cross(Vector((0, 0, 1))).normalized()
        points = []
        for j in range(36):
            angle = 2 * pi * j / 36
            t = 0.5 + 0.5 * cos(angle)
            side = sin(angle) * (0.9 + 0.35 * t) - (0.78 + 0.43 * sin(idx * 2.1)) * sin(pi * t)
            points.append(a.lerp(b, t) + normal * (side * width * MM))
        leaf = mesh("Window shade", points, [tuple(range(36))])
        leaf.visible_camera = False
    # One edge of the window falls across the outer side of the linen.
    intercept, slope = {"wide": (0.423, 0.55), "mid": (0.257, 0.25), "phone": (0.19, 0.4)}[shot]
    bounds = [(intercept, -1), (2.1, -1), (2.1, 1), (intercept, 1)]
    shade = mesh("Window reveal", [Vector((x - y * slope, y, 0)) + SUN * 0.62
                                  for x, y in bounds], [(0, 1, 2, 3)])
    shade.visible_camera = False


def photograph(shot):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("Studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (*PALETTE["sky"], 1)
    scene.world = world
    lights = bpy.data.collections.new("COL_Lights")
    scene.collection.children.link(lights)
    light(lights, "Key_Sun", "SUN", SUN, (0, 0, 0), 2.1, (1, 0.91, 0.79), 3.6)
    light(lights, "Fill_Window", "AREA", (-0.49, -0.26, 0.51), (0, 0, 0), 5.3,
          (1, 0.95, 0.86), (0.48, 0.64))
    light(lights, "Rim_Strip", "AREA", (0.32, 0.46, 0.62), (0.25, 0, 0), 1.7,
          (0.96, 0.98, 1), (0.09, 0.62))
    light(lights, "Fill_Skylight", "AREA", (-0.1, 0.37, 0.52), (0, 0, 0), 1.4,
          (1, 0.97, 0.89), (0.59, 0.24))
    if shot == "wide":
        light(lights, "Rim_Bounce", "AREA", (0.66, 0.35, 0.4), (0.36, 0.025, 0), 0.95,
              (1, 0.95, 0.91), (0.11, 0.29))
    flags(shot)
    cameras = bpy.data.collections.new("COL_Cameras")
    scene.collection.children.link(cameras)
    lens = bpy.data.cameras.new("CAM_Table_01")
    lens.sensor_fit = "VERTICAL"
    lens.sensor_height = 24
    lens.lens = lens.sensor_height * DISTANCE / FIELD
    lens.dof.use_dof = True
    lens.dof.focus_distance = DISTANCE
    lens.dof.aperture_fstop = 4.2
    camera = bpy.data.objects.new(lens.name, lens)
    camera.location = (0, -DISTANCE * cos(ELEVATION), DISTANCE * sin(ELEVATION))
    camera.rotation_euler = (pi / 2 - ELEVATION, 0, 0)
    cameras.objects.link(camera)
    scene.camera = camera


def render(shot, proof):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.seed = 0
    scene.cycles.samples = 20 if proof else 80
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.033
    scene.cycles.max_bounces = 4
    scene.cycles.sample_clamp_indirect = 2

    # Use the built-in bilateral filter on builds without OpenImageDenoise.
    scene.use_nodes = True
    tree = scene.node_tree
    src = tree.nodes["Render Layers"].outputs["Image"]
    denoise = tree.nodes.new("CompositorNodeBilateralblur")
    denoise.iterations = 1
    denoise.sigma_space = 1.3
    denoise.sigma_color = 0.016
    tree.links.new(src, denoise.inputs[0])
    tree.links.new(src, denoise.inputs[1])
    tree.links.new(denoise.outputs[0], tree.nodes["Composite"].inputs["Image"])

    scene.render.resolution_x, scene.render.resolution_y = SIZES[shot]
    scene.render.resolution_percentage = 45 if proof else 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 88
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = PALETTE["exposure"]
    path = proof.resolve() if proof else ASSETS
    path.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(path / f"{shot}{THEME}.webp")
    counter()
    setting(shot)
    photograph(shot)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shot", choices=SIZES)
    parser.add_argument("--proof", type=Path)
    parser.add_argument("--light", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    THEME = "-light" if args.light else ""
    PALETTE = PALETTES[THEME]
    for key in [args.shot] if args.shot else SIZES:
        render(key, args.proof)
