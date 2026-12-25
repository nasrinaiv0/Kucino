"""Small parametric solid modeller for the Kucino ingredient library.

Working units are local to each sculpture. The final scale is specified in
millimetres. Angles are radians. The viewer is above the positive Z axis.
"""

import io
import json
import struct
from dataclasses import dataclass

import numpy as np
from PIL import Image

TAU = 2 * np.pi


def unit(v):
    return v / np.maximum(1e-14, np.linalg.norm(v, axis=-1, keepdims=True))


def vec(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), axis=-1)


def rgb(color):
    if isinstance(color, str):
        return np.array(list(bytes.fromhex(color)), dtype=float)
    return np.asarray(color, dtype=float)


def mix(a, b, fraction):
    return rgb(a) + (rgb(b) - rgb(a)) * np.clip(fraction, 0, 1)[..., None]


def shade(color, amount):
    return rgb(color) * np.asarray(amount)[..., None]


def rotation(yaw=0, pitch=0, roll=0):
    """Yaw spins the object on the worktop. Roll lifts its right edge."""
    c, s = np.cos([yaw, pitch, roll]), np.sin([yaw, pitch, roll])
    return (
        np.array([[c[0], 0, s[0]], [0, 1, 0], [-s[0], 0, c[0]]])
        @ np.array([[1, 0, 0], [0, c[1], -s[1]], [0, s[1], c[1]]])
        @ np.array([[c[2], -s[2], 0], [s[2], c[2], 0], [0, 0, 1]])
    )


def spline(keys, segments):
    """An interpolating cubic through the artist's cross sections."""
    keys = np.asarray(keys, dtype=float)
    t = np.linspace(0, len(keys) - 1, segments + 1)
    i = np.clip(t.astype(int), 0, len(keys) - 2)
    f = (t - i)[:, None]
    start, end = keys[i], keys[i + 1]
    left = (end - keys[np.maximum(i - 1, 0)]) / 2
    right = (keys[np.minimum(i + 2, len(keys) - 1)] - start) / 2
    return start + (end - start) * f**2 * (3 - 2 * f) + f * (1 - f) * (left * (1 - f) - right * f)


def rings(count, sides):
    return np.meshgrid(np.linspace(0, TAU, sides + 1), np.linspace(0, 1, count))


@dataclass
class Finish:
    name: str
    roughness: float
    albedo: np.ndarray | None = None
    normal: np.ndarray | None = None
    variation: np.ndarray | None = None
    opacity: float = 1.0


@dataclass
class Surface:
    points: np.ndarray
    uv: np.ndarray
    color: np.ndarray
    faces: np.ndarray
    # Set only by Blender's steps: the place before the piece fell, and baked normals.
    rest: np.ndarray | None = None
    normal: np.ndarray | None = None

    def transform(self, position=(0, 0, 0), angles=(0, 0, 0), scale=1):
        self.points = (self.points * scale) @ rotation(*angles).T + position
        return self

    def ground(self, level=0):
        self.points[:, 1] += level - self.points[:, 1].min()
        return self


def grid(points, color, uv, *, poles=True):
    """Join adjacent cross sections. The final column duplicates the UV seam."""
    rows, cols = points.shape[:2]
    points = points.copy()
    points[:, -1] = points[:, 0]
    if poles:
        points[0] = points[0, 0]
        points[-1] = points[-1, 0]
    color = np.broadcast_to(rgb(color), points.shape).copy()
    color[:, -1] = color[:, 0]
    if poles:
        for row in (0, -1):
            color[row] = color[row].mean(0)
    index = np.arange(rows * cols).reshape(rows, cols)[:-1, :-1].ravel()[:, None]
    first = index + [0, 1, cols + 1]
    second = index + [0, cols + 1, cols]
    if poles:
        first = first[cols - 1 :]
        second = second[: 1 - cols]
    faces = np.concatenate([first, second])
    used, dense = np.unique(faces, return_inverse=True)
    return Surface(
        points.reshape(-1, 3)[used],
        np.stack(uv, axis=-1).reshape(-1, 2)[used],
        color.reshape(-1, 3)[used],
        dense.reshape(-1, 3),
    )


def lathe(profile, color, sides=48, deform=None):
    """Revolve (radius, height) rows, beginning and ending on the axis."""
    profile = np.asarray(profile)
    u, v = rings(len(profile), sides)
    radius, y = profile.T[:, :, None]
    p = vec(radius * np.cos(u), y, -radius * np.sin(u))
    if deform:
        p = deform(p, u, v)
    return grid(p, color, (u / TAU, v))


def oval(center, radii, color, sides=14, steps=8, angles=(0, 0, 0), deform=None):
    u, v = rings(steps + 1, sides)
    a = np.pi * v
    p = vec(np.sin(a) * np.cos(u), -np.cos(a), -np.sin(a) * np.sin(u))
    if deform:
        p = deform(p, u, v)
    return grid(p, color, (u / TAU, v)).transform(center, angles, radii)


def sweep(path, radius, color, sides=12, up=(0, 1, 0), deform=None, aspect=1):
    """Closed varying elliptical sections in a frame parallel transported along a spine."""
    path = np.asarray(path)
    u, v = rings(len(path), sides)
    axis = unit(np.gradient(path, axis=0))
    normal = np.array(up, dtype=float)
    frame = []
    for direction in axis:
        normal = unit(normal - direction * (direction @ normal))
        frame.append(normal)
    frame = np.array(frame)
    cross = np.cross(axis, frame)
    s = np.broadcast_to(radius, len(path))[:, None, None]
    w = np.broadcast_to(aspect, len(path))[:, None, None]
    points = s * (np.cos(u)[..., None] * frame[:, None] + np.sin(u)[..., None] * cross[:, None] * w)
    if deform:
        points = deform(points, u, v)
    return grid(points + path[:, None], color, (u / TAU, v))


def tube(controls, color, sides=8, segments=12, up=(0, 1, 0), **kwargs):
    rows = spline(controls, segments)
    rows[[0, -1], 3] = 0
    return sweep(rows[:, :3], np.maximum(rows[:, 3], 0), color, sides, up, **kwargs)


def normals_and_tangents(p, uv, faces):
    """Weld only positions for smooth normals across UV seams."""
    _, weld = np.unique(p, axis=0, return_inverse=True)
    weld = weld.flatten()
    a, b, c = faces.T
    e, f = p[b] - p[a], p[c] - p[a]
    crosses = np.cross(e, f)
    if np.any(np.linalg.norm(crosses, axis=-1) == 0):
        raise ValueError("Degenerate face")
    normals = np.zeros_like(p)
    for index in (a, b, c):
        np.add.at(normals, weld[index], unit(crosses))
    normals = unit(normals[weld])
    du, dv = (uv[b] - uv[a]).T
    ds, dt = (uv[c] - uv[a]).T
    det = np.sign(du * dt - dv * ds)
    tangent = (e * dt[:, None] - f * dv[:, None]) * det[:, None]
    t = np.zeros_like(p)
    for index in (a, b, c):
        np.add.at(t, index, unit(tangent))
    t = t - (normals * t).sum(-1, keepdims=True) * normals
    if np.any(np.linalg.norm(t, axis=-1) < 1e-8):
        raise ValueError("Check UV orientation")
    return normals, unit(t)


def occlusion(p, n, faces):
    """Approximate diffuse occlusion by projecting the geometry in 48 directions.

    Supplement vertices with surface samples on large triangles. A depth buffer
    for each direction measures the fraction of the local hemisphere occluded.
    No external receiver, horizon, directional light or shadow is stored.
    """
    p = p / np.ptp(p, axis=0).max()
    rng = np.random.default_rng(97)
    a, b, c = p[faces].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b - a, c - a), axis=-1)
    ids = rng.choice(len(faces), 50000, p=area / area.sum())
    s, t = rng.random((2, len(ids), 1))
    s = np.sqrt(s)
    extra = a[ids] * (1 - s) + s * (b[ids] * t + c[ids] * (1 - t))
    cloud = np.concatenate((p, extra))
    sky = np.zeros(len(p))
    samples = 48
    for i in range(samples):
        angle = 2.39996323 * i
        h = (i + 0.5) * 2 / samples - 1
        r = np.sqrt(1 - h * h)
        direction = np.array([np.cos(angle) * r, h, np.sin(angle) * r])
        side = np.array([np.sin(angle), 0.0, -np.cos(angle)])
        x, y, depth = (cloud @ np.stack([side, np.cross(direction, side), direction]).T).T
        index = (114 + x * 122).astype(int) + 230 * (114 + y * 122).astype(int)
        buffer = np.full(230**2, -1.0)
        np.maximum.at(buffer, index, depth)
        distance = buffer[index[: len(p)]] - depth[: len(p)]
        sky += np.maximum(0, n @ direction) * np.clip(2 - distance * 105, 0, 1)
    return 0.34 + 0.66 * np.minimum(1, sky * 4 / samples)


class Model:
    def __init__(self, name, seed, bare=False):
        self.name = name
        # The forge works out better light later, so it asks for models without any.
        self.bare = bare
        self.random = np.random.default_rng(seed)
        self.surfaces = {}
        self.pieces = []

    def mark(self):
        """Closes a piece: whatever was added since the last one moves together."""
        known = {id(part) for piece in self.pieces for part in piece}
        parts = [part for _, some in self.surfaces.values() for part in some if id(part) not in known]
        self.pieces.append(parts)

    def add(self, material, *parts):
        self.surfaces.setdefault(material.name, (material, []))[1].extend(parts)

    def write(self, file, width):
        exporter = GLB(self.name)
        groups = []
        offset = 0
        for finish, parts in self.surfaces.values():
            triangles = []
            for piece in parts:
                triangles.append(piece.faces + offset)
                offset += len(piece.points)
            groups.append((finish, np.concatenate(triangles)))
        parts = [piece for _, pieces in self.surfaces.values() for piece in pieces]
        p = np.concatenate([part.points for part in parts])
        p -= (p.max(0) + p.min(0)) * 0.5
        p *= width / (1000 * np.ptp(p, axis=0).max())
        color = np.concatenate([part.color for part in parts])
        uv = np.concatenate([part.uv for part in parts])
        faces = np.concatenate([f for _, f in groups])
        if len(faces) > 25000 or len(groups) > 8:
            raise ValueError(f"{self.name} has {len(faces)} triangles and {len(groups)} draws")
        n, t = normals_and_tangents(p, uv, faces)
        # Baked relief only fits the exact normals it was baked against.
        first = 0
        for part in parts:
            if part.normal is not None:
                n[first : first + len(part.points)] = unit(part.normal)
            first += len(part.points)
        if any(part.normal is not None for part in parts):
            t = unit(t - (n * t).sum(-1, keepdims=True) * n)
        srgb = np.clip(color / 255, 0, 1)
        linear = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
        if not self.bare:
            linear *= occlusion(p, n, faces)[:, None]
        rgba = np.column_stack([linear, np.ones(len(linear))])
        for finish, triangles in groups:
            i, indices = np.unique(triangles, return_inverse=True)
            attributes = {
                "POSITION": exporter.attribute(p[i], bounds=True),
                "NORMAL": exporter.attribute(n[i]),
                "COLOR_0": exporter.attribute(np.rint(rgba[i] * 65535), compact=True),
            }
            if finish.albedo is not None or finish.normal is not None:
                attributes["TEXCOORD_0"] = exporter.attribute(uv[i])
            if finish.normal is not None:
                attributes["TANGENT"] = exporter.attribute(np.column_stack([t[i], np.ones(len(i))]))
            exporter.mesh.append(
                {
                    "attributes": attributes,
                    "material": exporter.material(finish),
                    "indices": exporter.attribute(indices.reshape(-1, 1), compact=True),
                }
            )
        data = exporter.binary()
        if len(data) > 3_000_000:
            raise ValueError("File exceeds the source asset budget")
        file.write_bytes(data)
        print(f"{self.name:18s} {len(faces):5d} tris  {len(groups)} draws  {len(data) / 1000:5.0f} kB")


class GLB:
    """Core glTF 2.0 only. One mesh per ingredient, one primitive per finish."""

    def __init__(self, name):
        self.payload = bytearray()
        self.mesh = []
        self.doc = {
            "asset": {"version": "2.0", "generator": "Kucino ingredient studio"},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0, "name": name}],
            # U is periodic around the form, V reaches distinct end caps.
            "samplers": [{"wrapS": 10497, "wrapT": 33071}],
            "meshes": [{"primitives": self.mesh, "name": "SM_" + name}],
        }

    def entry(self, key, data):
        items = self.doc.setdefault(key, [])
        items.append(data)
        return len(items) - 1

    def view(self, data, **options):
        offset = len(self.payload)
        self.payload.extend(data)
        self.payload.extend(bytes(-len(data) % 4))
        return self.entry(
            "bufferViews",
            {
                "buffer": 0,
                "byteLength": len(data),
                "byteOffset": offset,
                **options,
            },
        )

    def attribute(self, rows, *, compact=False, bounds=False):
        data = rows.astype("<u2" if compact else "<f4")
        width = rows.shape[1]
        accessor = {
            "bufferView": self.view(data.tobytes(), target=34963 if width == 1 else 34962),
            "componentType": 5123 if compact else 5126,
            "count": len(data),
            "type": "SCALAR" if width == 1 else f"VEC{width}",
        }
        if bounds:
            accessor.update(min=data.min(0).tolist(), max=data.max(0).tolist())
        if compact and width > 1:
            accessor["normalized"] = True
        return self.entry("accessors", accessor)

    def texture(self, name, array):
        if max(array.shape[:2]) > 1024:
            raise ValueError("Oversized material map")
        image = Image.fromarray(np.clip(array, 0, 255).astype("uint8"))
        with io.BytesIO() as buf:
            image.save(buf, "JPEG", quality=92, subsampling=0)
            view = self.view(buf.getvalue())
        idx = self.entry("images", {"name": name, "mimeType": "image/jpeg", "bufferView": view})
        return {"index": self.entry("textures", {"source": idx, "sampler": 0})}

    def material(self, finish):
        pbr = {"roughnessFactor": finish.roughness, "metallicFactor": 0}
        name = finish.name
        data = {"name": "MAT_" + name, "pbrMetallicRoughness": pbr}
        if finish.opacity < 1:
            pbr["baseColorFactor"] = [1.0, 1.0, 1.0, finish.opacity]
            data["alphaMode"] = "BLEND"
        if finish.albedo is not None:
            pbr["baseColorTexture"] = self.texture(name + "_color", finish.albedo)
        if finish.normal is not None:
            data["normalTexture"] = self.texture(name + "_normal", finish.normal)
        if finish.variation is not None:
            pbr["metallicRoughnessTexture"] = self.texture(name + "_roughness", finish.variation)
        return self.entry("materials", data)

    def binary(self):
        self.doc["buffers"] = [{"byteLength": len(self.payload)}]
        data = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        data += b" " * (-len(data) % 4)
        return b"".join(
            [
                struct.pack(
                    "<4sIII4s", b"glTF", 2, 28 + len(data) + len(self.payload), len(data), b"JSON"
                ),
                data,
                struct.pack("<I4s", len(self.payload), b"BIN\0"),
                self.payload,
            ]
        )
