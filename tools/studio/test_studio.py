"""Check the shipped dark and light backgrounds with Python 3 and Pillow."""

import unittest
from pathlib import Path

from PIL import Image, ImageStat


ASSETS = Path(__file__).resolve().parents[2] / "content" / "studio"
SIZES = {"wide": (2560, 512), "mid": (1728, 576), "phone": (992, 640)}


class StudioTest(unittest.TestCase):
    def test_backgrounds(self):
        for name, size in SIZES.items():
            with self.subTest(name=name):
                path = ASSETS / f"{name}.webp"
                with Image.open(path) as frame:
                    self.assertEqual((frame.format, frame.mode), ("WEBP", "RGB"))
                    self.assertEqual(frame.size, size)
                    self.assertEqual(frame.n_frames, 1)
                    self.assertFalse(frame.info.keys() & {"exif", "xmp"})
                    self.assertLess(path.stat().st_size, 200 * 1024)

                    # Keep the plate's full width plus room for its shadow free
                    # of bright props, reflected highlights and deep black.
                    width, height = frame.size
                    pad = round((width - 1.55 * height) / 2)
                    center = frame.crop((pad, 0, width - pad, height))
                    red, green, blue = ImageStat.Stat(center).mean
                    self.assertGreater(red, green + 8)
                    self.assertGreater(green, blue + 2)
                    lightness = center.convert("L")
                    low, high = lightness.getextrema()
                    self.assertGreater(low, 4)
                    self.assertLess(high, 132)
                    self.assertGreater(ImageStat.Stat(lightness).stddev[0], 4)

    def test_light_backgrounds(self):
        for name, size in SIZES.items():
            with self.subTest(name=name):
                path = ASSETS / f"{name}-light.webp"
                with Image.open(path) as frame:
                    self.assertEqual((frame.format, frame.mode, frame.size), ("WEBP", "RGB", size))
                    self.assertFalse(frame.info.keys() & {"exif", "xmp"})
                    self.assertLess(path.stat().st_size, 200 * 1024)
                    red, green, blue = ImageStat.Stat(frame).mean
                    self.assertGreater(red, green)
                    self.assertGreater(green, blue)
                    self.assertGreater(ImageStat.Stat(frame.convert("L")).mean[0], 165)


if __name__ == "__main__":
    unittest.main()
