"""Compile the isolated APK, then run the Android Activity on the host with Robolectric."""
import argparse
import os
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2]))
from apps.native.android import build


def libraries():
    artifacts = {}
    for row in (HERE / "dependencies.lock").read_text().splitlines():
        digest, coordinate, kind = row.split()
        group, name, version = coordinate.split(":")
        base = ("https://dl.google.com/dl/android/maven2" if group.startswith("androidx.")
                else "https://repo.maven.apache.org/maven2")
        filename = f"{name}-{version}.{kind}"
        url = f"{base}/{group.replace('.', '/')}/{name}/{version}/{filename}"
        artifacts[filename] = url, digest
    return artifacts


def run(tools, work, fetch):
    deps = tools / "host-deps"
    files = libraries()
    build.check_tools(tools, fetch)
    build.check_tools(deps, fetch, files)
    apk = build.assemble(tools, work)
    classes = work / "classes"
    framework = tools / "robo.jar"
    (work / "android-all-15-robolectric-14663667-2.jar").symlink_to(framework)
    paths = [classes, framework]
    for name in files:
        archive = deps / name
        if archive.suffix == ".aar":
            with zipfile.ZipFile(archive) as package:
                archive = work / archive.with_suffix(".jar").name
                archive.write_bytes(package.read("classes.jar"))
        paths.append(archive)
    classpath = os.pathsep.join(map(str, paths))

    # Robolectric reads the same resource table and asset list that AAPT2 put in the APK.
    config = classes / "com/android/tools/test_config.properties"
    config.parent.mkdir(parents=True, exist_ok=True)
    config.write_text(
        f"android_merged_manifest={build.HERE}/AndroidManifest.xml\n"
        f"android_merged_resources={build.HERE}/res\n"
        f"android_merged_assets={build.HERE.parent}/assets\n"
        f"android_resource_apk={apk}\n"
        "android_custom_package=dev.kucino.recipes.demo\n"
    )
    build.run(*build.JAVA, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-proc:none",
              "-Xlint:all,-classfile", "-Werror", "-cp", classpath, "-d", classes,
              HERE / "RecipeActivityTest.java")
    build.run(*build.JAVA, "-Xmx900m", "-Drobolectric.usePreinstrumentedJars=false",
              "-Drobolectric.offline=true", f"-Drobolectric.dependency.dir={work}",
              "-cp", classpath, "org.junit.runner.JUnitCore", "dev.kucino.recipes.demo.RecipeActivityTest")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tools", type=Path, required=True)
    parser.add_argument("--fetch", action="store_true", help="fetch missing pinned build and test tools")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        run(args.tools.resolve(), Path(folder), args.fetch)
