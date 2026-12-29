"""The libraries Google Play Billing needs, taken apart without Gradle.

Gradle would unpack each Android library, join its manifest and resources with the app's and
hand its keep rules to R8. This does those three things and no more, for the pinned files in
`billing.lock`. A library that brings native code is refused: the app holds Java code only,
which is why the 16 KB page rule cannot touch it.
"""
import re
import xml.etree.ElementTree as xml
import zipfile
from pathlib import Path

ANDROID = "http://schemas.android.com/apk/res/android"
NAME = f"{{{ANDROID}}}name"
TOOLS = "{http://schemas.android.com/tools}"
xml.register_namespace("android", ANDROID)
# What a library may add next to <application>, and inside it.
OUTSIDE = ("uses-permission", "permission")
INSIDE = ("activity", "service", "receiver", "provider", "meta-data")


class Libraries:
    def __init__(self):
        self.jars, self.resources, self.rules, self.manifests, self.packages = [], [], [], [], []


def unpack(directory, files, work):
    """Every jar, resource folder, keep-rule file and manifest of the locked libraries, in lock order."""
    found = Libraries()
    for name in files:
        archive = directory / name
        if archive.suffix == ".jar":
            found.jars.append(archive)
            continue
        folder = work / "libraries" / archive.stem
        with zipfile.ZipFile(archive) as package:
            names = package.namelist()
            if any(one.startswith("jni/") or one.endswith(".so") for one in names):
                raise SystemExit(f"{name} brings native code, which this build does not take")
            wanted = [one for one in names if one in ("classes.jar", "AndroidManifest.xml", "proguard.txt")
                      or one.startswith(("res/", "libs/")) and not one.endswith("/")]
            package.extractall(folder, wanted)
        if (folder / "classes.jar").exists():
            found.jars.append(folder / "classes.jar")
        found.jars.extend(sorted((folder / "libs").glob("*.jar")))
        if (folder / "proguard.txt").exists():
            found.rules.append(folder / "proguard.txt")
        manifest = xml.parse(folder / "AndroidManifest.xml").getroot()
        found.manifests.append(manifest)
        if any((folder / "res").rglob("*.*")):
            found.resources.append(folder / "res")
            found.packages.append(manifest.get("package"))
    return found


def same(first, second):
    return first.tag == second.tag and first.get(NAME) == second.get(NAME)


def merge(manifest, libraries, out, app_id=None):
    """The app's manifest with what the libraries declare. What the app says itself always stays.

    `app_id` is the name the app is installed under, where that differs from the package of the
    source: a library's provider and permission carry it, and two apps must never share them.
    """
    root = xml.parse(manifest).getroot()
    app = root.find("application")
    queries = root.find("queries")
    for library in libraries:
        for node in library:
            if node.tag in OUTSIDE and not any(same(node, known) for known in root):
                root.insert(list(root).index(app), node)
            elif node.tag == "queries":
                queries.extend(one for one in node if xml.tostring(one) not in map(xml.tostring, queries))
            elif node.tag not in (*OUTSIDE, "uses-sdk", "application"):
                raise SystemExit(f"A library declares <{node.tag}>, which this build does not know")
        theirs = library.find("application")
        for node in theirs if theirs is not None else ():
            if node.tag not in INSIDE:
                raise SystemExit(f"A library declares <{node.tag}>, which this build does not know")
            known = next((one for one in app if same(node, one)), None)
            if known is None:
                app.append(node)
            else:
                # Two libraries add to one component, as the start-up provider is made for.
                known.extend(one for one in node if not any(same(one, had) for had in known))
        for name, value in (theirs.attrib if theirs is not None else {}).items():
            app.attrib.setdefault(name, value)
    for node in root.iter():
        # Notes for Gradle's own merger. They mean nothing on a phone.
        for name in [name for name in node.attrib if name.startswith(TOOLS)]:
            del node.attrib[name]
    text = xml.tostring(root, encoding="unicode").replace("${applicationId}", app_id or root.get("package"))
    if "${" in text:
        raise SystemExit("A library manifest asks for a value this build does not have")
    out.write_text('<?xml version="1.0" encoding="utf-8"?>\n' + text + "\n")
    return out
