"""Offline checks of which photos the fetcher will accept. Standard library only."""

import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("fetch", Path(__file__).with_name("fetch.py"))
fetch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch)


def page(license_name="CC BY-SA 4.0", **info):
    meta = {
        "LicenseShortName": {"value": license_name},
        "LicenseUrl": {"value": "http://creativecommons.org/licenses/by-sa/4.0/"},
        "Artist": {"value": '<a href="//commons.wikimedia.org/wiki/User:Cook">A.  Cook</a>'},
    }
    base = {
        "extmetadata": meta,
        "mime": "image/jpeg",
        "thumburl": "https://upload.wikimedia.org/a.jpg",
        "descriptionurl": "https://commons.wikimedia.org/wiki/File:A.jpg",
    }
    return {"title": "File:A.jpg", "imageinfo": [{**base, **info}]}


class FetchTest(unittest.TestCase):
    def test_refusals_are_waited_out_within_limits(self):
        self.assertEqual(fetch.retry_delay("30", 0), 30)
        self.assertEqual(fetch.retry_delay(None, 2), 20)
        self.assertEqual(fetch.retry_delay("900", 0), 120)
        self.assertEqual(fetch.retry_delay("Wed, 23 Dec 2026", 1), 10)

    def test_credit_is_plain_text_with_secure_links(self):
        facts = fetch.record(page())
        self.assertEqual(facts["author"], "A. Cook")
        self.assertTrue(facts["licenseURL"].startswith("https://"))

    def test_only_open_licences(self):
        for name in ("CC0", "Public domain", "CC BY 2.0", "CC BY-SA 3.0 de"):
            self.assertIsNotNone(fetch.record(page(name)), name)
        for name in ("CC BY-NC 4.0", "CC BY-ND 2.0", "CC BY-NC-SA 3.0", "GFDL", "Fair use", ""):
            self.assertIsNone(fetch.record(page(name)), name)

    def test_only_wikimedia_hosts_and_bitmaps(self):
        self.assertIsNotNone(fetch.record(page(thumburl="https://thumb.wikimedia.org/a.jpg")))
        for info in (
            {"thumburl": "https://example.org/a.jpg"},
            {"thumburl": "http://upload.wikimedia.org/a.jpg"},
            {"thumburl": "https://upload.wikimedia.org.example.org/a.jpg"},
            {"descriptionurl": "javascript:alert(1)"},
            {"mime": "image/svg+xml"},
        ):
            self.assertIsNone(fetch.record(page(**info)), info)
        with self.assertRaises(ValueError):
            fetch.read("https://example.org/")

    def test_originals_are_replaced_by_a_smaller_ready_width(self):
        asked = []

        def ask(width, titles):
            asked.append((width, titles))
            for title in titles.split("|"):
                narrow = title == "File:B.jpg" and width == 1920
                path = "a.jpg" if narrow else f"thumb/{width}px-a.jpg"
                url = f"https://upload.wikimedia.org/{path}"
                yield {"title": title, "imageinfo": [{"thumburl": url}]}

        pages = fetch.thumbnails(["File:A.jpg", "File:B.jpg"], ask)
        self.assertEqual(asked, [(1920, "File:A.jpg|File:B.jpg"), (1280, "File:B.jpg")])
        self.assertTrue(all(fetch.is_thumbnail(page) for page in pages.values()))


if __name__ == "__main__":
    unittest.main()
