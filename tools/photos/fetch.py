"""Gather openly licensed dish photographs from Wikimedia Commons.

python3 -I tools/photos/fetch.py candidates OUTPUT_DIR   # search and make contact sheets
python3 -I tools/photos/fetch.py publish                 # build content/photos from picks.json

A person chooses the photos: look at the sheets, then list the chosen Commons
titles per recipe in tools/photos/picks.json. Downloads are untrusted, so only
Wikimedia hosts are read and every image is decoded and re-encoded, which also
drops camera metadata such as location.
"""

import hashlib
import io
import json
import re
import sys
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "content" / "photos"
PICKS = ROOT / "tools" / "photos" / "picks.json"
HOSTS = {"commons.wikimedia.org", "upload.wikimedia.org"}
AGENT = "recipe-app-photo-fetch/1.0"
MAX_BYTES = 25 * 1024 * 1024
# Wikimedia throttles bursts, so requests are spaced and refusals are waited out.
PAUSE = 1.0
ATTEMPTS = 6
LICENSE = re.compile(r"^(?:CC0(?: 1\.0)?|Public domain|CC BY(?:-SA)? [1-4]\.\d(?: [a-z]{2})?)$")
SEARCHES = {
    "adobo": "chicken adobo dish",
    "aglio": "spaghetti aglio olio peperoncino",
    "gelato": "lemon gelato",
    "halo": "halo-halo dessert",
    "kare": "kare-kare dish",
    "pancit": "pancit bihon",
    "pears": "pear compote",
    "sinigang": "sinigang",
    "tinola": "chicken tinola",
}


class Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def plain(markup, limit=200):
    parser = Text()
    parser.feed(markup or "")
    parser.close()
    return " ".join("".join(parser.parts).split())[:limit]


def allowed(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in HOSTS


def record(page):
    """Return the facts needed to credit a photo, or None if it may not be used."""
    info = (page.get("imageinfo") or [{}])[0]
    meta = {key: value.get("value", "") for key, value in info.get("extmetadata", {}).items()}
    license_name = plain(meta.get("LicenseShortName"))
    author = plain(meta.get("Artist")) or plain(meta.get("Credit"))
    source = info.get("descriptionurl", "")
    image = info.get("thumburl") or info.get("url", "")
    link = meta.get("LicenseUrl", "").replace("http://", "https://", 1)
    if not (LICENSE.match(license_name) and author and allowed(source) and allowed(image)):
        return None
    if meta.get("Restrictions") or info.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
        return None
    return {
        "title": plain(meta.get("ObjectName")) or page.get("title", "")[5:200],
        "author": author,
        "license": license_name,
        "licenseURL": link if link.startswith("https://") else None,
        "source": source,
        "image": image,
    }


def retry_delay(header, attempt):
    """Seconds to wait after a refusal: what the server asks, else a doubling wait."""
    asked = int(header) if header and header.isdigit() else 5 * 2**attempt
    return min(max(asked, 1), 120)


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=60) as response:
        if not allowed(response.geturl()):
            raise ValueError(f"Redirected away from Wikimedia: {response.geturl()}")
        return response.read(MAX_BYTES + 1)


def read(url):
    if not allowed(url):
        raise ValueError(f"Refusing to read {url}")
    for attempt in range(ATTEMPTS):
        time.sleep(PAUSE)
        try:
            data = fetch(url)
            break
        except HTTPError as error:
            if error.code not in (429, 503) or attempt == ATTEMPTS - 1:
                raise
            time.sleep(retry_delay(error.headers.get("Retry-After"), attempt))
    if len(data) > MAX_BYTES:
        raise ValueError(f"Too large: {url}")
    return data


def query(width, **params):
    params.update(
        action="query", format="json", prop="imageinfo", iiprop="url|mime|extmetadata", iiurlwidth=width
    )
    found = json.loads(read(f"https://commons.wikimedia.org/w/api.php?{urlencode(params)}"))
    return found.get("query", {}).get("pages", {}).values()


def decode(data):
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = 50_000_000
    with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
        return ImageOps.exif_transpose(image).convert("RGB")


def candidates(directory):
    from PIL import Image, ImageDraw

    directory.mkdir(parents=True, exist_ok=True)
    for recipe, search in SEARCHES.items():
        if (directory / f"{recipe}.json").exists():
            continue
        pages = query(
            500, generator="search", gsrsearch=f"{search} filetype:bitmap", gsrnamespace=6, gsrlimit=40
        )
        found = [(page["title"], facts) for page in pages if (facts := record(page))][:24]
        sheet = Image.new("RGB", (6 * 320, 4 * 340), "white")
        listing = []
        for index, (title, facts) in enumerate(found):
            try:
                image = decode(read(facts["image"]))
            except (OSError, ValueError) as error:
                print(f"skip {title}: {error}", file=sys.stderr)
                continue
            image.thumbnail((320, 310))
            spot = (index % 6 * 320, index // 6 * 340)
            sheet.paste(image, spot)
            ImageDraw.Draw(sheet).text((spot[0] + 8, spot[1] + 318), f"{index}", fill="black")
            listing.append({"index": index, "title": title, **facts})
        sheet.save(directory / f"{recipe}.jpg", quality=85)
        (directory / f"{recipe}.json").write_text(json.dumps(listing, indent=1))
        print(recipe, len(listing), flush=True)


def save(image, edge, quality, stem):
    copy = image.copy()
    copy.thumbnail((edge, edge))
    for step in (quality, quality - 10, quality - 20):
        buffer = io.BytesIO()
        copy.save(buffer, "WEBP", quality=step, method=6)
        if buffer.tell() <= 600 * 1024:
            break
    data = buffer.getvalue()
    (OUTPUT / f"{stem}.webp").write_bytes(data)
    return f"{stem}.webp", hashlib.sha256(data).hexdigest(), copy.size


def publish():
    picks = json.loads(PICKS.read_text())
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for recipe, titles in picks.items():
        if not re.fullmatch(r"[a-z]+", recipe):
            raise ValueError(f"Bad recipe id {recipe}")
        manifest[recipe] = []
        for number, title in enumerate(titles, 1):
            facts = next((r for page in query(1920, titles=title) if (r := record(page))), None)
            if not facts:
                raise ValueError(f"{title} is missing or not openly licensed")
            image = decode(read(facts.pop("image")))
            file, sha256, (width, height) = save(image, 1600, 80, f"{recipe}-{number}")
            thumb, thumb_sha256, _ = save(image, 420, 76, f"{recipe}-{number}-t")
            manifest[recipe].append(
                dict(file=file, sha256=sha256, thumb=thumb, thumbSha256=thumb_sha256,
                     width=width, height=height, **facts)
            )
            print(recipe, number, facts["license"], flush=True)
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")


def main(arguments):
    if arguments[:1] == ["candidates"] and len(arguments) == 2:
        candidates(Path(arguments[1]))
    elif arguments == ["publish"]:
        publish()
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
