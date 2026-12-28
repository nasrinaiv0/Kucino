"""Build the unsigned Android app with standalone open-source tools on x86_64 Linux.

The plain build opens the local server, for tests. `store=True` gives the app people install:
its real name and id, and the live address, over HTTPS only.
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
JAVA = ["java", "-XX:ActiveProcessorCount=2"]
GOOGLE = "https://dl.google.com/dl/android/maven2/com/android/tools"
TOOLS = {
    "aapt2.jar": (
        f"{GOOGLE}/build/aapt2/9.5.3-16666295/aapt2-9.5.3-16666295-linux.jar",
        "fa1014cb1431622d292ef55ba870e75882ea19987bec541698b912f446a2d08f",
    ),
    "r8.jar": (
        f"{GOOGLE}/r8/9.6.3/r8-9.6.3.jar",
        "1b6a1ae2e088c7821256c71e1e5df7b0d0b1e4ed397bede779bfe116754895ac",
    ),
    "robo.jar": (
        "https://repo.maven.apache.org/maven2/org/robolectric/android-all/"
        "15-robolectric-14663667-2/android-all-15-robolectric-14663667-2.jar",
        "34ffc4b2ab328bb255d5e4752a20d50f815a739dbe4340b6819057b2f56cc132",
    ),
}


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_tools(directory, fetch, artifacts=TOOLS):
    for name, (url, expected) in artifacts.items():
        path = directory / name
        if not path.exists() and fetch:
            directory.mkdir(parents=True, exist_ok=True)
            with urllib.request.urlopen(url, timeout=120) as response:
                data = response.read(256 * 1024 * 1024)
            if hashlib.sha256(data).hexdigest() != expected:
                raise SystemExit(f"Unexpected download for {name}")
            with path.open("xb") as stream:
                stream.write(data)
        if not path.is_file() or digest(path) != expected:
            raise SystemExit(f"Missing or unverified build tool {path}")


def locked(path):
    """Reads a lock file: one digest, Maven coordinate and kind on each line."""
    artifacts = {}
    for row in path.read_text().splitlines():
        expected, coordinate, kind = row.split()
        group, name, version = coordinate.split(":")
        base = ("https://dl.google.com/dl/android/maven2" if group.startswith(("androidx.", "com.android."))
                else "https://repo.maven.apache.org/maven2")
        filename = f"{name}-{version}.{kind}"
        artifacts[filename] = f"{base}/{group.replace('.', '/')}/{name}/{version}/{filename}", expected
    return artifacts


def run(*args):
    subprocess.run(args, check=True)


def once(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        raise SystemExit(f"{path.name} no longer has {old!r} once")
    path.write_text(text.replace(old, new))


def build_number():
    """The version code, from ANDROID_BUILD and nowhere else. Google Play wants a higher one for every upload."""
    text = os.environ.get("ANDROID_BUILD", "1")
    if not re.fullmatch(r"[1-9][0-9]{0,9}", text) or int(text) > 2_100_000_000:
        raise SystemExit("ANDROID_BUILD must be a whole number from 1 to 2100000000")
    return int(text)


def for_store(work):
    """A copy of the source with everything that belongs to the local demo taken out."""
    store = json.loads((HERE.parent / "store.json").read_text())
    if not store["site"].startswith("https://") or store["site"].endswith("/"):
        raise SystemExit("The live address must be https:// and end without a slash")
    copy = work / "source"
    copy.mkdir()
    shutil.copytree(HERE / "res", copy / "res")
    for source in (*HERE.glob("*.java"), HERE / "AndroidManifest.xml"):
        shutil.copy(source, copy)
    once(copy / "Navigation.java", '"http://127.0.0.1:4173"', json.dumps(store["site"]))
    (copy / "res/xml/network_security.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<network-security-config>\n'
        '    <base-config cleartextTrafficPermitted="false" />\n</network-security-config>\n')
    manifest = copy / "AndroidManifest.xml"
    once(manifest, 'android:label="Kucino Demo"', f'android:label="{store["name"]}"')
    once(manifest, 'android:versionCode="1"', f'android:versionCode="{build_number()}"')
    once(manifest, 'android:versionName="0.1.0"', f'android:versionName="{store["version"]}"')
    return copy, ["--rename-manifest-package", store["id"]]


def assemble(tools, work, *, bundle=False, store=False):
    """Builds the package. A bundle needs the resources in Google Play's own form."""
    source, renamed = for_store(work) if store else (HERE, [])
    aapt = work / "aapt2"
    with zipfile.ZipFile(tools / "aapt2.jar") as archive:
        aapt.write_bytes(archive.read("aapt2"))
    aapt.chmod(0o700)
    framework = tools / "robo.jar"
    classes = work / "classes"
    resources = work / "resources.zip"
    generated = work / "generated"
    apk = work / "base.apk"
    # From inside the folder: aapt2 writes the path it was given into the resource table, and a
    # temporary folder has a new name each time. So the same source gives the same bytes.
    subprocess.run([aapt, "compile", "--dir", "res", "-o", resources], check=True, cwd=source)
    run(aapt, "link", "-I", framework, "--manifest", source / "AndroidManifest.xml",
        "-A", HERE.parent / "assets", "--java", generated, "-o", apk,
        *renamed, *(["--proto-format"] if bundle else []), resources)
    run(*JAVA, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-proc:none", "-Xlint:all,-classfile",
        "-Werror", "-cp", framework, "-d", classes, *sorted(source.glob("*.java")),
        *sorted(generated.rglob("R.java")))
    # android-all supplies the Android framework. The JDK supplies java.lang et al.
    java_home = Path(shutil.which("java")).resolve().parent.parent
    run(*JAVA, "-cp", tools / "r8.jar", "com.android.tools.r8.D8",
        "--release" if bundle or store else "--debug", "--min-api", "30",
        "--lib", framework, "--lib", java_home, "--output", work, *sorted(classes.rglob("*.class")))
    with zipfile.ZipFile(apk, "a") as package:
        package.writestr(zipfile.ZipInfo("classes.dex"), (work / "classes.dex").read_bytes(),
                         compress_type=zipfile.ZIP_DEFLATED)
    if not bundle:
        run(aapt, "dump", "badging", apk)
    return apk


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tools", required=True, type=Path)
    parser.add_argument("--fetch", action="store_true", help="fetch missing pinned build tools")
    parser.add_argument("--store", action="store_true", help="the app people install, not the local demo")
    parser.add_argument("--out", type=Path, default=HERE / "build/Kucino-unsigned.apk")
    args = parser.parse_args()
    check_tools(args.tools, args.fetch)
    with tempfile.TemporaryDirectory() as directory:
        package = assemble(args.tools, Path(directory), store=args.store)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_bytes(package.read_bytes())
        print(digest(args.out), args.out)
