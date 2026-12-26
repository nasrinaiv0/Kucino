"""Offline conformance checks for the source models. Uses the standard library."""

import json
import struct
import unittest
from collections import Counter
from math import hypot, isclose, isfinite
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "content" / "raw"
RECIPE_DIR = ROOT.parent / "recipes"


def ingredient_ids(recipe):
    source = json.loads(recipe.read_text(encoding="utf8"))
    return {line["ingredientId"] for line in source["ingredients"]}


ADOBO = ingredient_ids(RECIPE_DIR / "adobo.json")
INGREDIENTS = set().union(*(ingredient_ids(path) for path in RECIPE_DIR.glob("*.json")))


def decode(path):
    binary = path.read_bytes()
    magic, version, size, metadata_size, json_tag = struct.unpack_from("<4sIII4s", binary)
    if (magic, version, size, json_tag) != (b"glTF", 2, len(binary), b"JSON"):
        raise ValueError("Invalid GLB header")
    data_start = 20 + metadata_size
    length, bin_tag = struct.unpack_from("<I4s", binary, data_start)
    if bin_tag != b"BIN\0" or data_start + 8 + length != len(binary):
        raise ValueError("Invalid binary chunk")
    doc = json.loads(binary[20:data_start])
    payload = memoryview(binary)[data_start + 8 :]

    def unpack(index):
        item = doc["accessors"][index]
        view = doc["bufferViews"][item["bufferView"]]
        start = view.get("byteOffset", 0) + item.get("byteOffset", 0)
        fmt = {5123: "H", 5126: "f"}[item["componentType"]]
        components = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[item["type"]]
        field = struct.Struct("<" + fmt * components)
        return list(field.iter_unpack(payload[start : start + field.size * item["count"]]))

    return doc, unpack


class TestIngredients(unittest.TestCase):
    def test_registry(self):
        self.assertCountEqual([p.stem for p in ROOT.glob("*.glb")], INGREDIENTS)

    def test_adobo(self):
        for name in sorted(ADOBO):
            with self.subTest(ingredient=name):
                self.check_model(name)

    def test_other_recipes(self):
        for name in sorted(INGREDIENTS - ADOBO):
            with self.subTest(ingredient=name):
                self.check_model(name)

    def test_bowl_clearance(self):
        """No food should pierce the underside or exterior of a glazed vessel."""
        for path in ROOT.glob("*.glb"):
            with self.subTest(ingredient=path.stem):
                doc, unpack = decode(path)
                primitives = doc["meshes"][0]["primitives"]
                labels = [doc["materials"][p["material"]]["name"] for p in primitives]
                if "MAT_porcelain" not in labels:
                    continue
                index = labels.index("MAT_porcelain")
                vessel = unpack(primitives[index]["attributes"]["POSITION"])
                # All vessels use the same foot ring. Its centre and width give
                # a translation and scale independent of the pour spout.
                y0 = min(y for _, y, _ in vessel)
                foot = [p for p in vessel if p[1] == y0]
                xs, _, zs = list(zip(*foot))
                x0, z0 = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
                scale = (max(xs) - min(xs)) / (0.443 * 2)
                wall = (
                    (0, 0.40),
                    (0.059, 0.485),
                    (0.074, 0.541),
                    (0.115, 0.645),
                    (0.177, 0.756),
                    (0.245, 0.85),
                    (0.343, 0.928),
                    (0.425, 0.975),
                    (0.46, 0.986),
                    (0.53, 1.0),
                )
                for i, primitive in enumerate(primitives):
                    if i == index:
                        continue
                    clearance = 1
                    for x, y, z in unpack(primitive["attributes"]["POSITION"]):
                        height = (y - y0) / scale
                        self.assertGreater(height, 0)
                        if height >= 0.53:
                            continue
                        radius = hypot(x - x0, z - z0) / scale
                        for (a, r), (b, s) in zip(wall, wall[1:]):
                            if height <= b:
                                safe = r + (s - r) * (height - a) / (b - a)
                                clearance = min(clearance, safe - radius)
                                break
                    self.assertGreater(clearance, 0.007, labels[i])

    def test_sugars(self):
        """Milling changes both the surface finish and the size of visible clumps."""

        def particles(name, label):
            doc, _ = decode(ROOT / (name + ".glb"))
            by_name = {mat["name"]: i for i, mat in enumerate(doc["materials"])}
            index = by_name[label]
            finish = doc["materials"][index]["pbrMetallicRoughness"]
            visible = next(prim for prim in doc["meshes"][0]["primitives"] if prim["material"] == index)
            return finish["roughnessFactor"], doc["accessors"][visible["indices"]]["count"]

        sugar, crystals = particles("sugar", "MAT_sugar_crystals")
        icing, clumps = particles("powdered_sugar", "MAT_sugar_clumps")
        self.assertLess(sugar, icing)
        self.assertGreater(crystals, clumps)

    def check_model(self, name):
        path = ROOT / (name + ".glb")
        self.assertLess(path.stat().st_size, 3_000_000)
        doc, unpack = decode(path)
        self.assertEqual(doc["asset"]["version"], "2.0")
        self.assertFalse(doc.get("extensionsUsed"))
        self.assertEqual(len(doc["buffers"]), 1)
        self.assertNotIn("uri", doc["buffers"][0])
        self.assertTrue(doc["images"])
        for image in doc["images"]:
            self.assertIn(image["mimeType"], ("image/jpeg", "image/png"))
            self.assertIn("bufferView", image)
            self.assertNotIn("uri", image)
        self.assertEqual(len(doc["nodes"]), 1)
        self.assertEqual(doc["nodes"][0]["mesh"], 0)
        self.assertEqual(doc["nodes"][0]["name"], name)
        primitives = doc["meshes"][0]["primitives"]
        self.assertLessEqual(len(primitives), 8)
        self.assertEqual(len(primitives), len(doc["materials"]))
        total = 0
        bounds = []
        for primitive in primitives:
            self.assertEqual(primitive.get("mode", 4), 4)
            attributes = primitive["attributes"]
            positions = unpack(attributes["POSITION"])
            normals = unpack(attributes["NORMAL"])
            self.assertEqual(len(normals), len(positions))
            self.assertTrue(all(isfinite(c) for p in positions for c in p))
            self.assertTrue(all(isclose(sum(c * c for c in n), 1, abs_tol=1e-5) for n in normals))
            material = doc["materials"][primitive["material"]]
            if "normalTexture" in material:
                uv = unpack(attributes["TEXCOORD_0"])
                tangents = unpack(attributes["TANGENT"])
                self.assertEqual(len(positions), len(uv))
                self.assertEqual(len(positions), len(tangents))
                self.assertTrue(all(isfinite(c) for point in uv for c in point))
                self.assertTrue(
                    all(
                        abs(t[3]) == 1 and isclose(sum(c * c for c in t[:3]), 1, abs_tol=1e-5)
                        for t in tangents
                    )
                )
                self.assertTrue(
                    all(abs(sum(x * y for x, y in zip(t, n))) < 1e-5 for t, n in zip(tangents, normals))
                )
            bounds.extend(positions)
            ids = [i for (i,) in unpack(primitive["indices"])]
            self.assertEqual(len(ids) % 3, 0)
            self.assertEqual(set(ids), set(range(len(positions))))
            total += len(ids) // 3
            # Weld UV seams by position. Each edge of a closed, orientable solid
            # has exactly one opposite edge in a neighbouring triangle.
            edges = Counter()
            signed_volume = 0
            for i in range(0, len(ids), 3):
                a, b, c = [positions[j] for j in ids[i : i + 3]]
                edges[a, b] += 1
                edges[b, c] += 1
                edges[c, a] += 1
                nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
                ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
                nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                self.assertGreater(nx * nx + ny * ny + nz * nz, 0)
                signed_volume += nx * a[0] + ny * a[1] + nz * a[2]
            self.assertGreater(signed_volume, 0)
            self.assertTrue(all(a != b and edges[b, a] == n == 1 for (a, b), n in edges.items()))
        self.assertLessEqual(total, 25_000)
        self.assertGreater(total, 500)
        for axis in zip(*bounds):
            self.assertAlmostEqual(min(axis), -max(axis), places=6)
            self.assertGreater(max(axis) - min(axis), 0.002)


if __name__ == "__main__":
    unittest.main()
