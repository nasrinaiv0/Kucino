"""Gather openly licensed dish photographs from Wikimedia Commons.

python3 -I tools/photos/fetch.py candidates OUTPUT_DIR   # search and make contact sheets
python3 -I tools/photos/fetch.py publish                 # fill empty dishes from picks.json
python3 -I tools/photos/fetch.py chefs                   # fill missing portraits from chefs.json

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
from itertools import zip_longest
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "content" / "photos"
PICKS = ROOT / "tools" / "photos" / "picks.json"
CHEFS = ROOT / "content" / "chefs"
CHEF_PICKS = ROOT / "tools" / "photos" / "chefs.json"
HOSTS = {"commons.wikimedia.org", "upload.wikimedia.org", "thumb.wikimedia.org"}
AGENT = "recipe-app-photo-fetch/1.0"
MAX_BYTES = 25 * 1024 * 1024
# Downloads are kept, so trying again never asks for the same file twice.
CACHE = ROOT / ".cache" / "photos"
# Widths Wikimedia keeps ready. It limits automated downloads of original files.
STEPS = (1920, 1280, 960)
# Wikimedia throttles bursts, so requests are spaced and refusals are waited out.
PAUSE = 1.0
ATTEMPTS = 6
BUSY = {"cirrussearch-too-busy-error", "ratelimited", "maxlag"}
LICENSE = re.compile(r"^(?:CC0(?: 1\.0)?|Public domain|CC BY(?:-SA)? [1-4]\.\d(?: [a-z]{2})?)$")
# Curated categories and several searches per dish: names vary by language.
CATEGORIES = {
    "adobo": ("Chicken adobo",),
    "aglio": ("Spaghetti aglio e olio", "Spaghetti aglio, olio e peperoncino"),
    "gelato": ("Lemon sorbet", "Lemon ice cream"),
    "halo": ("Halo-halo",),
    "kare": ("Kare-kare",),
    "pancit": ("Pancit bihon", "Pancit"),
    "pears": ("Pear compote", "Poached pears"),
    "sinigang": ("Sinigang na baboy", "Sinigang"),
    "sinigang_beef": ("Sinigang na baka", "Sinigang"),
    "sinigang_chicken": ("Sinigang na manok", "Sinigang"),
    "sinigang_lamb": ("Sinigang",),
    "tinola": ("Tinola",),
}
SEARCHES = {
    "adobo": ("chicken adobo", "adobong manok", "Filipino adobo chicken"),
    "aglio": ("spaghetti aglio olio peperoncino",),
    "gelato": ("lemon sorbet", "sorbetto al limone", "lemon gelato", "Zitronensorbet"),
    "halo": ("halo-halo dessert", "halo-halo ube leche flan"),
    "kare": ("kare-kare dish",),
    "pancit": ("pancit bihon",),
    "pears": ("pear compote", "poached pears"),
    "sinigang": ("sinigang na baboy", "pork sinigang"),
    "sinigang_beef": ("sinigang na baka", "beef sinigang", "sinigang bulalo"),
    "sinigang_chicken": ("sinigang na manok", "chicken sinigang"),
    "sinigang_lamb": ("lamb sinigang", "sinigang na tupa"),
    "tinola": ("chicken tinola",),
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
    url = f"https://commons.wikimedia.org/w/api.php?{urlencode(params)}"
    # A busy server answers 200 with an error body, which is not the same as no results.
    for attempt in range(ATTEMPTS):
        found = json.loads(read(url))
        code = found.get("error", {}).get("code")
        if not code:
            return found.get("query", {}).get("pages", {}).values()
        if code not in BUSY or attempt == ATTEMPTS - 1:
            raise ValueError(f"Wikimedia refused the query: {code}")
        time.sleep(retry_delay(None, attempt))


def is_thumbnail(page):
    return "/thumb/" in (page.get("imageinfo") or [{}])[0].get("thumburl", "")


def thumbnails(titles, ask=query):
    """Each title at the largest ready-made width narrower than its original."""
    pages = {}
    for width in STEPS:
        wanted = [t for t in titles if not is_thumbnail(pages.get(t, {}))]
        if not wanted:
            break
        pages.update({page["title"]: page for page in ask(width, titles="|".join(wanted))})
    return pages


def download(url):
    kept = CACHE / hashlib.sha256(url.encode()).hexdigest()
    if kept.exists():
        return kept.read_bytes()
    data = read(url)
    CACHE.mkdir(parents=True, exist_ok=True)
    kept.write_bytes(data)
    return data


def decode(data):
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = 50_000_000
    with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
        return ImageOps.exif_transpose(image).convert("RGB")


def usable(recipe):
    """Up to 24 openly licensed files for one dish, as (title, facts) pairs.

    Sources take turns so one uploader's long series cannot fill the whole list.
    """
    sources = [
        dict(generator="categorymembers", gcmtitle=f"Category:{name}", gcmtype="file", gcmlimit=40)
        for name in CATEGORIES.get(recipe, ())
    ]
    sources += [
        dict(generator="search", gsrsearch=f"{words} filetype:bitmap", gsrnamespace=6, gsrlimit=40)
        for words in SEARCHES[recipe]
    ]
    lists, failure = [], None
    for params in sources:
        try:
            pages = query(500, **params)
        except (OSError, ValueError) as error:
            failure = error
            continue
        lists.append([(page["title"], facts) for page in pages if (facts := record(page))])
    # One busy source should not cost the others, but nothing at all is not an answer.
    if failure and not any(lists):
        raise failure
    found = {}
    for row in zip_longest(*lists):
        for item in row:
            if item:
                found.setdefault(*item)
    return list(found.items())[:24]


def candidates(directory):
    from PIL import Image, ImageDraw

    directory.mkdir(parents=True, exist_ok=True)
    for recipe in SEARCHES:
        listing_file = directory / f"{recipe}.json"
        if listing_file.exists() and json.loads(listing_file.read_text()):
            continue
        try:
            found = usable(recipe)
        except (OSError, ValueError) as error:
            print(f"later {recipe}: {error}", file=sys.stderr, flush=True)
            continue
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
        listing_file.write_text(json.dumps(listing, indent=1))
        print(recipe, len(listing), flush=True)


def save(image, edge, quality, stem, folder=OUTPUT):
    copy = image.copy()
    copy.thumbnail((edge, edge))
    for step in (quality, quality - 10, quality - 20):
        buffer = io.BytesIO()
        copy.save(buffer, "WEBP", quality=step, method=6)
        if buffer.tell() <= 600 * 1024:
            break
    data = buffer.getvalue()
    (folder / f"{stem}.webp").write_bytes(data)
    return f"{stem}.webp", hashlib.sha256(data).hexdigest(), copy.size


def publish(source=PICKS, output=None):
    output = output or OUTPUT
    picks = json.loads(source.read_text())
    output.mkdir(parents=True, exist_ok=True)
    listing = output / "manifest.json"
    manifest = json.loads(listing.read_text()) if listing.exists() else {}
    for recipe, titles in picks.items():
        if not re.fullmatch(r"[a-z_]+", recipe):
            raise ValueError(f"Bad recipe id {recipe}")
        stem = recipe.replace("_", "-")
        # A dish that already has photos is left alone: the owner may have changed them.
        if manifest.get(recipe):
            continue
        pages = thumbnails(titles)
        entries = []
        for number, title in enumerate(titles, 1):
            facts = record(pages.get(title, {}))
            if not facts:
                raise ValueError(f"{title} is missing or not openly licensed")
            image = decode(download(facts.pop("image")))
            file, sha256, (width, height) = save(image, 1600, 80, f"{stem}-{number}", output)
            thumb, thumb_sha256, _ = save(image, 420, 76, f"{stem}-{number}-t", output)
            entries.append(
                dict(file=file, sha256=sha256, thumb=thumb, thumbSha256=thumb_sha256,
                     width=width, height=height, **facts)
            )
            print(recipe, number, facts["license"], flush=True)
        manifest[recipe] = entries
        listing.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")


def main(arguments):
    if arguments[:1] == ["candidates"] and len(arguments) == 2:
        candidates(Path(arguments[1]))
    elif arguments == ["publish"]:
        publish()
    elif arguments == ["chefs"]:
        publish(CHEF_PICKS, CHEFS)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
