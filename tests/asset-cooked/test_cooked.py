"""Read every cooked GLB directly, independently of the generator and viewer."""

import json
import math
from pathlib import Path
import struct
import unittest

ROOT = Path(__file__).resolve().parents[2] / "content" / "cooked"
# Dissolved seasonings, sauté oil and aromatics may appear in the principal sauce.
GROUPS = {
    "aglio": "spaghetti garlic olive_oil",
    "gelato": "lemon",
    "pears": "pear lemon powdered_sugar",
    "adobo": "chicken rice soy pepper garlic bay",
    "sinigang": "tamarind pork tomato onion taro horseradish beans kangkong chili",
    "sinigang_beef": "tamarind beef tomato onion taro horseradish beans kangkong chili",
    "sinigang_chicken": "tamarind chicken tomato onion taro horseradish beans kangkong chili",
    "sinigang_lamb": "tamarind lamb tomato onion taro horseradish beans kangkong chili",
    "tinola": "rice_wash chicken papaya chili_leaves ginger onion garlic",
    "kare": "peanuts oxtail eggplant beans blossom rice bagoong onion garlic",
    "pancit": "bihon beans carrot cabbage poached_chicken shrimp calamansi onion garlic pepper",
    "halo": "ice chickpeas mung nata kaong ube_jam ube_ice flan milk pinipig",
}
TRANSLUCENT = {
    "sinigang": {"food_tamarind"},
    "sinigang_beef": {"food_tamarind"},
    "sinigang_chicken": {"food_tamarind"},
    "sinigang_lamb": {"food_tamarind"},
    "tinola": {"food_rice_wash"},
    "pears": {"food_powdered_sugar"},
    "halo": {"vessel"},
}
# What wears beads of water, oil or stock, laid by the sculptor (tools/forge/layers.hpp).
SOUP_DEW = {"food_chili", "food_kangkong", "food_tomato"}
DEW = {
    "adobo": {"food_soy"},
    "aglio": {"vessel"},
    "gelato": {"food_lemon"},
    "halo": {"vessel"},
    "kare": {"food_peanuts"},
    "pancit": {"food_shrimp"},
    "pears": {"food_pear"},
    "sinigang": SOUP_DEW,
    "sinigang_beef": SOUP_DEW,
    "sinigang_chicken": SOUP_DEW,
    "sinigang_lamb": SOUP_DEW,
    "tinola": {"food_chili_leaves"},
}


def glb(dish):
    data = (ROOT / f"{dish}.glb").read_bytes()
    magic, version, size, metadata_len, metadata_type = struct.unpack_from("<4sIII4s", data)
    assert (magic, version, size, metadata_type) == (b"glTF", 2, len(data), b"JSON")
    assert len(data) < 12_000_000
    end = 20 + metadata_len
    document = json.loads(data[20:end])
    chunk_len, chunk_type = struct.unpack_from("<I4s", data, end)
    assert chunk_type == b"BIN\0" and chunk_len + end + 8 == len(data)
    return document, data[end + 8:]


def read(document, buffer, index):
    accessor = document["accessors"][index]
    view = document["bufferViews"][accessor["bufferView"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[accessor["type"]]
    code = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}[accessor["componentType"]]
    row = struct.Struct("<" + width * code)
    offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    stride = view.get("byteStride", row.size)
    return [row.unpack_from(buffer, offset + i * stride) for i in range(accessor["count"])]


class CookedAssets(unittest.TestCase):
    def check_volume(self, points, indices):
        # A signed tetrahedron per triangle catches reversed shells and collapsed surfaces.
        volume = 0.
        for i, j, k in zip(*[iter(indices)] * 3):
            x, y, z = points[i]
            a, b, c = points[j]
            u, v, w = points[k]
            nx = (b - y) * (w - z) - (c - z) * (v - y)
            ny = (c - z) * (u - x) - (a - x) * (w - z)
            nz = (a - x) * (v - y) - (b - y) * (u - x)
            self.assertGreater(math.hypot(nx, ny, nz), 1e-15)
            volume += x * nx + y * ny + z * nz
        self.assertGreater(volume, 0.)

    def check_dish(self, dish):
        doc, data = glb(dish)
        self.assertFalse(doc.get("extensionsUsed"))
        self.assertFalse(any("uri" in item for item in doc["images"] + doc["buffers"]))
        self.assertGreaterEqual(len(doc["images"]), 3)
        self.assertLessEqual(len(doc["images"]), 24)
        for mat in doc["materials"]:
            self.assertTrue(0 <= mat["pbrMetallicRoughness"].get("roughnessFactor", 1.) <= 1.)
        for image in doc["images"]:
            view = doc["bufferViews"][image["bufferView"]]
            self.assertIn(image["mimeType"], {"image/jpeg", "image/png"})
            self.assertLessEqual(view["byteOffset"] + view["byteLength"], len(data))
        roots = doc["scenes"][doc["scene"]]["nodes"]
        self.assertEqual(len(roots), len(doc["nodes"]))
        names = [doc["nodes"][i]["name"] for i in roots]
        self.assertEqual(len(names), len(set(names)))
        expected = {"vessel"} | {f"food_{group}" for group in GROUPS[dish].split()}
        if dish == "kare":
            expected.add("vessel_side")
        self.assertSetEqual(set(names), expected)
        translucent, dew = set(), set()
        draws = triangles = 0
        for i in roots:
            node = doc["nodes"][i]
            for prim in doc["meshes"][node["mesh"]]["primitives"]:
                draws += 1
                self.assertEqual(prim.get("mode", 4), 4)
                attr = prim["attributes"]
                mat = doc["materials"][prim["material"]]
                self.assertIn("pbrMetallicRoughness", mat)
                self.assertIn("COLOR_0", attr)
                if mat.get("normalTexture"):
                    self.assertIn("TEXCOORD_0", attr)
                    self.assertIn("TANGENT", attr)
                if mat.get("alphaMode") == "BLEND":
                    (dew if mat["name"].endswith(" dew") else translucent).add(node["name"])
                    self.assertLess(mat["pbrMetallicRoughness"]["baseColorFactor"][3], 1.)
                else:
                    self.assertIn("occlusionTexture", mat)
                    channel = mat["occlusionTexture"].get("texCoord", 0)
                    self.assertEqual(channel, int("baseColorTexture" in mat["pbrMetallicRoughness"]))
                    self.assertIn(f"TEXCOORD_{channel}", attr)
                points = read(doc, data, attr["POSITION"])
                for channel in attr.values():
                    self.assertEqual(doc["accessors"][channel]["count"], len(points))
                self.assertTrue(all(math.isfinite(v) and abs(v) < .35 for p in points for v in p))
                if node["name"] != "vessel":
                    base = {"halo": .0347, "gelato": .0344, "pears": .007}.get(dish, .0054)
                    self.assertGreaterEqual(min(p[1] for p in points), base, node["name"])
                if dish == "halo" and node["name"] != "vessel":
                    self.assertTrue(all(math.hypot(x, z) < .0632 for x, y, z in points
                                        if y < .111), node["name"])
                if dish.startswith(("sinigang", "tinola")) and not node["name"].startswith("vessel"):
                    self.assertTrue(all(math.hypot(x, z) < .098 for x, y, z in points
                                        if y < .066), node["name"])
                self.assertTrue(all(abs(math.hypot(*n) - 1) < .0001
                                    for n in read(doc, data, attr["NORMAL"])))
                indices = [t[0] for t in read(doc, data, prim["indices"])]
                self.assertEqual(len(indices) % 3, 0)
                self.assertEqual(set(indices), set(range(len(points))))
                triangles += len(indices) // 3
                self.check_volume(points, indices)
        self.assertSetEqual(translucent, TRANSLUCENT.get(dish, set()))
        self.assertSetEqual(dew, DEW[dish])
        self.assertLessEqual(draws, 64)
        self.assertLessEqual(triangles, 140_000)

    def test_cooked_models(self):
        for dish in GROUPS:
            with self.subTest(dish=dish):
                self.check_dish(dish)


if __name__ == "__main__":
    unittest.main()
