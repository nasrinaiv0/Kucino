"""Solid lofts, surface painting and compact, deterministic glTF 2.0 output.

Authors work in centimetres with +Z up, +Y away. Export is right handed,
metres, +Y up. Animation pivots remain at the common plate centre.
"""

from dataclasses import dataclass
from io import BytesIO
import json
import struct

import numpy as np
from PIL import Image
from scipy.interpolate import CubicSpline
from scipy.ndimage import map_coordinates

TAU = np.pi * 2
UP = np.array((0., 0., 1.))
X = np.array((1., 0., 0.))
Y = np.array((0., 1., 0.))


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def signed(v, exponent):
    return np.sign(v) * np.abs(v) ** exponent


def rgb(color):
    if isinstance(color, str):
        return np.array(tuple(bytes.fromhex(color)), float)
    return np.asarray(color, dtype=float)


def mix(a, b, f):
    return rgb(a) + np.clip(f, 0, 1)[..., None] * (rgb(b) - rgb(a))


def tint(a, intensity):
    return rgb(a) * np.asarray(intensity)[..., None]


def direction(angle):
    a = np.deg2rad(angle)
    return np.array((np.cos(a), np.sin(a), 0.))


def turn(points, yaw=0., pitch=0., roll=0.):
    """Rotate about local axes X, Y, Z. Angles are in degrees."""
    s, r, q = np.sin(np.deg2rad((roll, -pitch, yaw)))
    c, t, v = np.cos(np.deg2rad((roll, -pitch, yaw)))
    matrix = np.array(((v, -q, 0), (q, v, 0), (0, 0, 1))) @ np.array(
        ((t, 0, r), (0, 1, 0), (-r, 0, t))) @ np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
    return np.asarray(points) @ matrix.T


def uv(rows, cols):
    return np.meshgrid(np.linspace(0, 1, cols + 1), np.linspace(0, 1, rows + 1))


def interpolate(points, n):
    return CubicSpline(np.linspace(0, 1, len(points)), points)(np.linspace(0, 1, n + 1))


def oval(rows, cols, power=1.):
    """Unit closed form, poles at -Z and +Z."""
    u, v = uv(rows, cols)
    a, b = u * TAU, (v - .5) * np.pi
    sphere = np.stack((np.cos(a) * np.cos(b), np.sin(a) * np.cos(b), np.sin(b)), -1)
    sphere[[0, -1], :, :2] = 0.
    return signed(sphere, power)


def loft(path, radii, cols, ref=UP, power=1., twist=0.):
    """Cross sections follow the curve's changing tangent."""
    path = np.asarray(path)
    tangent = unit(np.gradient(path, axis=0))
    u = unit(np.cross(ref, tangent))
    v = np.cross(tangent, u)
    radius = np.asarray(radii)
    a = np.linspace(0., TAU, cols + 1)[None, :] + np.asarray(twist).reshape(-1, 1)
    ring = u[:, None] * signed(np.cos(a), power)[..., None] * radius[:, 0, None, None]
    ring += v[:, None] * signed(np.sin(a), power)[..., None] * radius[:, 1, None, None]
    return path[:, None] + ring


# A repeating, continuous random volume allows displacement across UV seams.
_CLOUD = np.random.default_rng(2919).standard_normal((48, 48, 48))


def noise(p, scale=1., seed=0):
    coords = np.asarray(p) / scale + np.array((24.7, 1.91, 13.572)) * seed
    if coords.ndim == 1:
        return map_coordinates(_CLOUD, coords[:, None], order=1, mode="grid-wrap")[0]
    return map_coordinates(_CLOUD, np.moveaxis(coords, -1, 0), order=1, mode="grid-wrap")


def speckle(p, coarse, fine=.12, seed=0):
    return .78 * noise(p, coarse, seed) + .54 * noise(p, fine, seed + 10)


def randomize(p, amount, size=.6, seed=0):
    return p + amount * np.stack([noise(p, size, seed + i) for i in range(3)], -1)


@dataclass
class Material:
    roughness: float
    texture: tuple | None
    bump: float
    alpha: float
    ao: float


@dataclass
class Surface:
    pos: np.ndarray
    norm: np.ndarray
    color: np.ndarray
    uv: np.ndarray
    indices: np.ndarray
    # Each point's place in the piece before it was turned, for resculpt.py.
    rest: np.ndarray | None = None


def grid(pos, color, coords, invert, rest=None):
    """Create an indexed, wrapped solid with shared normals on its UV split."""
    pos = np.asarray(pos, dtype=float).copy()
    rows, cols = np.array(pos.shape[:2]) - 1
    pos[:, -1] = pos[:, 0]
    poles = [np.max(np.ptp(pos[i], axis=0)) < 1e-5 for i in (0, -1)]
    if not all(poles):
        raise ValueError("Both ends of a loft must converge to poles")
    pos[0] = pos[0, 0]
    pos[-1] = pos[-1, 0]
    idx = np.arange((rows + 1) * (cols + 1)).reshape(rows + 1, cols + 1)
    a, b, c, d = (idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1])
    faces = np.vstack((np.stack((a[1:], b[1:], c[1:]), -1).reshape(-1, 3),
                       np.stack((a[:-1], c[:-1], d[:-1]), -1).reshape(-1, 3)))
    if invert:
        faces = faces[:, ::-1]
    pts = pos.reshape(-1, 3)
    A, B, C = pts[faces].transpose(1, 0, 2)
    weight = np.cross(B - A, C - A)
    norms = np.zeros_like(pts)
    for column in faces.T:
        np.add.at(norms, column, weight)
    normals = norms.reshape(pos.shape)
    normals[0] = normals[0].sum(axis=0)
    normals[-1] = normals[-1].sum(axis=0)
    normals[1:-1, 0] += normals[1:-1, -1]
    normals[1:-1, -1] = normals[1:-1, 0]
    used, remap = np.unique(faces.ravel(), return_inverse=True)
    colors = np.broadcast_to(rgb(color), pos.shape).reshape(-1, 3)
    if coords is None:
        coords = uv(rows, cols)
    st = np.stack(np.broadcast_arrays(*coords), -1).reshape(-1, 2)
    rest = None if rest is None else np.asarray(rest, dtype=float).reshape(-1, 3)[used]
    return Surface(pts[used], unit(norms[used]), colors[used], st[used], remap.reshape(-1, 3), rest)


def join(parts):
    offset = np.cumsum([0] + [len(s.pos) for s in parts[:-1]])
    return Surface(*(np.concatenate([getattr(s, k) for s in parts]) for k in ("pos", "norm", "color", "uv")),
                   np.concatenate([s.indices + n for n, s in zip(offset, parts)]))


def tangents(p, n, st, triangles):
    """Accumulate UV gradients and orthogonalise against the smooth normals."""
    a, b, c = triangles.T
    x1, x2 = p[b] - p[a], p[c] - p[a]
    s1, t1 = (st[b] - st[a]).T
    s2, t2 = (st[c] - st[a]).T
    det = s1 * t2 - s2 * t1
    inv = np.divide(1., det, out=np.zeros_like(det), where=np.abs(det) > 1e-10)
    u = (x1 * t2[:, None] - x2 * t1[:, None]) * inv[:, None]
    v = (x2 * s1[:, None] - x1 * s2[:, None]) * inv[:, None]
    tu = np.zeros_like(p)
    tv = np.zeros_like(p)
    for k in triangles.T:
        np.add.at(tu, k, u)
        np.add.at(tv, k, v)
    t = tu - n * (tu * n).sum(-1, keepdims=True)
    fallback = np.cross(n, np.where(np.abs(n[:, 2:]) < .9, UP, X))
    t = unit(np.where(np.linalg.norm(t, axis=-1, keepdims=True) < 1e-9, fallback, t))
    sign = np.where((np.cross(n, t) * tv).sum(-1) < 0, -1., 1.)
    return np.column_stack((t, sign))


def accessibility(surface, count):
    """Cosine-weighted ambient visibility in the assembled dish, in linear space.

    Keep contact information independent of the base colour. The output is
    sampled through a tiny shared ramp on a separate texture coordinate.
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    bvh = BVHTree.FromPolygons(surface.pos.tolist(), surface.indices.tolist(), all_triangles=True)
    directions = []
    for i in range(count):
        h = 1 - 2 * (i + .5) / count
        a = 2.39996322973 * i
        r = np.sqrt(1 - h ** 2)
        directions.append(Vector((r * np.cos(a), r * np.sin(a), h)))
    result = []
    radius = 2.25
    for point, normal in zip(surface.pos, surface.norm):
        n = Vector(normal)
        p = Vector(point) + .012 * n
        total = blocked = 0.
        for ray in directions:
            cost = ray.dot(n)
            if cost <= 0:
                continue
            total += cost
            distance = bvh.ray_cast(p, ray, radius)[3]
            if distance is not None:
                blocked += cost * (1. - (distance / radius) ** .7)
        result.append(1 - blocked / max(.01, total))
    result = np.asarray(result)
    # One pass of edge smoothing, giving short edges greater weight.
    a, b, c = surface.indices.T
    weighted, weights = result * 5, np.full(len(result), 5.)
    for i, j in ((a, b), (b, c), (c, a)):
        w = 1. / (1. + np.linalg.norm(surface.pos[i] - surface.pos[j], axis=1) * 6)
        np.add.at(weighted, i, result[j] * w)
        np.add.at(weighted, j, result[i] * w)
        np.add.at(weights, i, w)
        np.add.at(weights, j, w)
    return weighted / weights


class Dish:
    def __init__(self, name, seed):
        self.name = name
        self.rng = np.random.default_rng(seed)
        self.parts = {}
        self.plate_profile = None
        self.cup_profile = None
        self.materials = {}

    def glaze(self, name, rough=.32, texture=None, bump=1., alpha=1., ao=.86):
        assert 0. <= rough <= 1. and 0. <= alpha <= 1. and 0. <= ao <= 1.
        if name not in self.materials:
            self.materials[name] = Material(rough, texture, bump, alpha, ao)
        return name

    def add(self, node, material, pos, color="ffffff", coords=None, invert=False, rest=None):
        if not node.startswith("vessel"):
            node = f"food_{node}"
        assert material in self.materials
        if self.plate_profile is not None:
            # Compress just the underside where soft food meets the plate.
            # A continuous slope keeps normals smooth and vertices distinct.
            pos = np.array(pos, copy=True)
            radial = np.hypot(pos[..., 0], pos[..., 1])
            floor = np.interp(radial, *self.plate_profile.T)
            d = (pos[..., 2] - floor) / .176
            pos[..., 2] = floor + .176 * np.where(d < 1, 1. / (2. - np.minimum(d, 1.)), d)
        if self.cup_profile is not None and not node.startswith("vessel"):
            pos = np.array(pos, copy=True)
            # Preserve the fluted wall thickness. The boundary opens above the lip.
            height = pos[..., 2] = np.maximum(self.cup_profile[0, 0] + .051, pos[..., 2])
            max_r = np.interp(height, *self.cup_profile.T) - .084
            max_r += np.maximum(0., height - self.cup_profile[-1, 0] - .049) * 2.
            r = np.hypot(pos[..., 0], pos[..., 1])
            excess = np.maximum(0., r - max_r + .132)
            adjusted = r - excess + .132 * excess / (.132 + excess)
            pos[..., :2] *= (adjusted / np.maximum(r, .001))[..., None]
        self.parts.setdefault((node, material), []).append(grid(pos, color, coords, invert, rest))

    def tree(self, group=None):
        from mathutils.bvhtree import BVHTree
        merged = join([s for (node, _), parts in self.parts.items()
                       if group is None or node.removeprefix("food_") in group for s in parts])
        return BVHTree.FromPolygons(merged.pos.tolist(), merged.indices.tolist(), all_triangles=True)

    def export(self, path, samples):
        merged = {key: join(value) for key, value in self.parts.items()}
        count = sum(len(s.indices) for s in merged.values())
        print(self.name, count, "triangles", len(merged), "calls", flush=True)
        assert count <= 320000 and len(merged) <= 64
        ao = {}
        opaque = {k: v for k, v in merged.items() if self.materials[k[1]].alpha == 1}
        if samples:
            values = accessibility(join(list(opaque.values())), samples)
            for k, surface in opaque.items():
                ao[k] = values[:len(surface.pos)]
                values = values[len(surface.pos):]
        output = Glb(self.name)
        for (node, name), surface in merged.items():
            print(f"  {node:24} {name:18} {len(surface.indices):7}")
            output.emit(node, name, self.materials[name], surface, ao.get((node, name)))
        output.write(path)


def axis(a):
    return a[:, (0, 2, 1)] * np.array((1., 1., -1.))


class Glb:
    """Emit indexed primitives merged by ingredient and glaze, with no extensions."""

    def __init__(self, name, quality=93):
        self.quality = quality
        self.data = bytearray()
        self.doc = {
            "asset": {"version": "2.0", "generator": "Kucino procedural food studio"},
            "scene": 0, "scenes": [{"name": name, "nodes": []}],
            "nodes": [], "meshes": [], "materials": [], "textures": [], "images": [],
            "bufferViews": [], "accessors": [],
        }
        self.nodes = {}
        self.materials = {}
        self.images = {}

    def append(self, key, value):
        result = len(self.doc[key])
        self.doc[key].append(value)
        return result

    def view(self, blob, **attrs):
        start = len(self.data)
        self.data.extend(blob)
        self.data.extend(bytes((-len(blob)) % 4))
        return self.append("bufferViews", dict(buffer=0, byteOffset=start, byteLength=len(blob), **attrs))

    def stream(self, array, dtype="<f4", index=False, extents=False):
        n = len(array)
        a = np.asarray(array, dtype=dtype).reshape(n, -1)
        assert np.isfinite(a).all()
        component = {"<f4": 5126, "<u2": 5123, "<u4": 5125}[dtype]
        view = self.view(a.tobytes(), target=34963 if index else 34962)
        entry = dict(bufferView=view, componentType=component, count=n, type=(
            None, "SCALAR", "VEC2", "VEC3", "VEC4")[a.shape[1]])
        if not index and dtype == "<u2":
            entry["normalized"] = True
        if extents:
            entry.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        return self.append("accessors", entry)

    def image(self, name, pixels, png=False):
        # Several cuts share a procedural skin. Keep just one copy of each map.
        key = name if png else id(pixels)
        if key not in self.images:
            image = Image.fromarray(np.clip(np.rint(pixels), 0, 255).astype("uint8"))
            assert max(image.size) <= 2048
            file = BytesIO()
            if png:
                image.save(file, format="PNG", compress_level=6)
                mime = "image/png"
            else:
                image.save(file, format="JPEG", quality=self.quality, subsampling=0)
                mime = "image/jpeg"
            record = self.append("images", dict(name=name, mimeType=mime,
                                                bufferView=self.view(file.getvalue())))
            self.images[key] = self.append("textures", dict(source=record))
        return self.images[key]

    def material(self, name, mat, ao):
        if name not in self.materials:
            pbr = dict(baseColorFactor=[1., 1., 1., mat.alpha], metallicFactor=0.,
                       roughnessFactor=mat.roughness)
            record = dict(name=name, pbrMetallicRoughness=pbr)
            if mat.alpha < 1:
                record.update(alphaMode="BLEND", doubleSided=True)
            if mat.texture:
                albedo, normals, roughness = mat.texture
                pbr["baseColorTexture"] = dict(index=self.image(name + "_base", albedo))
                if normals is not None:
                    record["normalTexture"] = dict(index=self.image(name + "_normal", normals),
                                                   scale=mat.bump)
                if roughness is not None:
                    pbr["metallicRoughnessTexture"] = dict(index=self.image(name + "_roughness", roughness))
            if ao:
                ramp = self.image("Ambient visibility", np.arange(256)[None, :], True)
                record["occlusionTexture"] = dict(index=ramp, strength=mat.ao, texCoord=int(bool(mat.texture)))
            self.materials[name] = self.append("materials", record)
        return self.materials[name]

    def emit(self, node, name, mat, s, ao):
        if node not in self.nodes:
            mesh = self.append("meshes", dict(name=node, primitives=[]))
            number = self.append("nodes", dict(name=node, mesh=mesh))
            self.nodes[node] = mesh
            self.doc["scenes"][0]["nodes"].append(number)
        points = axis(s.pos) / 100.
        normals = axis(s.norm)
        assert np.min(np.linalg.norm(normals, axis=1)) > .9999, node
        rgb24 = np.clip(s.color[:, :3] / 255., 0, 1)
        # A fourth colour says how much a thin thing hides of what is behind it.
        alpha = np.clip(s.color[:, 3] / 255., 0, 1) if s.color.shape[1] > 3 else np.ones(len(points))
        linear = np.where(rgb24 < .04045, rgb24 / 12.92, ((rgb24 + .055) / 1.055) ** 2.4)
        rgba = np.rint(np.column_stack((linear, alpha)) * 65535)
        attrs = dict(POSITION=self.stream(points, extents=True), NORMAL=self.stream(normals),
                     COLOR_0=self.stream(rgba, "<u2"))
        if mat.texture:
            attrs["TEXCOORD_0"] = self.stream(s.uv)
            if mat.texture[1] is not None:
                attrs["TANGENT"] = self.stream(tangents(points, normals, s.uv, s.indices))
        if ao is not None:
            channel = "TEXCOORD_1" if mat.texture else "TEXCOORD_0"
            coords = np.column_stack(((.5 + 255 * ao) / 256, np.full(len(points), .5)))
            attrs[channel] = self.stream(np.rint(coords * 65535), "<u2")
        indices = self.stream(s.indices.ravel(), "<u2" if len(points) < 65535 else "<u4", index=True)
        primitive = dict(attributes=attrs, indices=indices, material=self.material(name, mat, ao is not None))
        self.doc["meshes"][self.nodes[node]]["primitives"].append(primitive)

    def write(self, path):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        meta = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        meta += b" " * ((-len(meta)) % 4)
        assert len(self.doc["images"]) <= 24
        length = 28 + len(meta) + len(self.data)
        assert length < 24_000_000
        content = (struct.pack("<4sIII4s", b"glTF", 2, length, len(meta), b"JSON") + meta +
                   struct.pack("<I4s", len(self.data), b"BIN\0") + self.data)
        temp = path.with_suffix(".tmp")
        temp.write_bytes(content)
        temp.replace(path)
        print(f"{path.name}  {length:,} bytes", flush=True)
