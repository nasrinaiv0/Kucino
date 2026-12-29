"""Build an unsigned Android App Bundle (AAB) for Google Play with the same pinned tools.

The bundle can be signed afterwards with `jarsigner`. Nothing here signs or uploads anything.
"""
import argparse
import os
import tempfile
import zipfile
from pathlib import Path

import build

HERE = Path(__file__).resolve().parent


def place(name):
    """Where bundletool expects each file of the package."""
    if name == "AndroidManifest.xml":
        return "manifest/" + name
    return "dex/" + name if name.endswith(".dex") else name


def bundle(tools, work, out, fetch):
    libraries = tools / "bundletool"
    files = build.locked(HERE / "bundletool.lock")
    build.check_tools(tools, fetch)
    build.check_tools(tools / "billing", fetch, build.locked(build.HERE / "billing.lock"))
    build.check_tools(libraries, fetch, files)
    module = work / "base.zip"
    package = build.assemble(tools, work, bundle=True, store=True)
    with zipfile.ZipFile(package) as source, zipfile.ZipFile(module, "w") as target:
        for name in source.namelist():
            # A fixed date, so the same source gives the same bundle.
            target.writestr(zipfile.ZipInfo(place(name)), source.read(name), zipfile.ZIP_DEFLATED)
    out.parent.mkdir(parents=True, exist_ok=True)
    tool = (*build.JAVA, "-cp", os.pathsep.join(str(libraries / name) for name in files),
            "com.android.tools.build.bundletool.BundleToolMain")
    build.run(*tool, "build-bundle", f"--modules={module}", f"--output={out}", "--overwrite")
    build.run(*tool, "validate", f"--bundle={out}")
    print(build.digest(out), out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tools", required=True, type=Path)
    parser.add_argument("--fetch", action="store_true", help="fetch missing pinned build tools")
    parser.add_argument("--out", type=Path, default=HERE / "build/Kucino-unsigned.aab")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as directory:
        bundle(args.tools.resolve(), Path(directory), args.out.resolve(), args.fetch)
