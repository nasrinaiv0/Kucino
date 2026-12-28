"""Host checks. No SDK, device, emulator, network or signing needed."""
import argparse
import json
import plistlib
import re
import struct
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as xml
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
NATIVE = ROOT / "apps/native"
ANDROID = NATIVE / "android"
IOS = NATIVE / "ios"
LINKS = NATIVE / "assets/sources.txt"
ATTR = "{http://schemas.android.com/apk/res/android}"
STORE = json.loads((NATIVE / "store.json").read_text())
LOCAL = "http://127.0.0.1:4173"
sys.path.insert(0, str(ROOT))
from apps.native.android import build  # noqa: E402

JAVA = ["java", "-XX:ActiveProcessorCount=2"]


def run(*args):
    subprocess.run(args, check=True)


def sources():
    return LINKS.read_text().splitlines()


def cases(folder):
    rows = (HERE / "urls.txt").read_text()
    rows += "".join(f"source {link}\nblock {link}#more\n" for link in sources())
    path = Path(folder) / "cases.txt"
    path.write_text(rows)
    return path


class TestNative(unittest.TestCase):
    def test_sources(self):
        expected = set()
        for recipe in (ROOT / "content/recipes").glob("*.json"):
            data = json.loads(recipe.read_text())
            expected.update((data["source"]["url"], data["source"]["licenseURL"], data["safetyURL"]))
        for name in ("photos", "chefs"):
            for photos in json.loads((ROOT / f"content/{name}/manifest.json").read_text()).values():
                for photo in photos:
                    expected.update(filter(None, (photo["source"], photo.get("licenseURL"))))
        for chef in json.loads((ROOT / "content/chefs/chefs.json").read_text()):
            stated = [chef, *chef.get("known", []), *chef.get("dishes", [])]
            expected.update(one["source"] for one in stated)
        prices = json.loads((ROOT / "content/prices.json").read_text())
        expected.update(source["url"] for source in prices["sources"].values())
        nutrition = json.loads((ROOT / "content/nutrition.json").read_text())
        expected.update((nutrition["source"]["url"], nutrition["balance"]["source"]["url"]))
        # After a change of content: node tools/links.ts
        self.assertEqual(sorted(sources()), sorted(expected))
        self.assertTrue(all(url.startswith("https://") for url in expected))

    def test_android_navigation(self):
        with tempfile.TemporaryDirectory() as directory:
            run(*JAVA, "-m", "jdk.compiler/com.sun.tools.javac.Main",
                "-Xlint:all", "-Werror", "-d", directory, ANDROID / "Navigation.java",
                HERE / "NavigationTest.java")
            run(*JAVA, "-cp", directory, "dev.kucino.recipes.demo.NavigationTest",
                LINKS, cases(directory))

    def test_xcode_project(self):
        project = (IOS / "Kucino.xcodeproj/project.pbxproj").read_text()
        for source in IOS.glob("*.swift"):
            # Once as a file, once in what is compiled.
            self.assertRegex(project, rf"PBXFileReference;[^\n]+path = {source.name};")
            self.assertRegex(project, rf"/\* {source.name} \*/ = {{isa = PBXBuildFile;")
        entitlements = plistlib.loads((IOS / "Cloud.entitlements").read_bytes())
        self.assertEqual(entitlements, {"com.apple.developer.ubiquity-kvstore-identifier":
                                        "$(TeamIdentifierPrefix)$(CFBundleIdentifier)"})

    def test_build_workflow(self):
        folder = ANDROID.parents[2] / ".github/workflows"
        text = (folder / "native-build.yml").read_text()
        # Started by a person only, with no right to change the repository.
        self.assertEqual(re.findall(r"^on:\n  (\w+):", text, re.MULTILINE), ["workflow_dispatch"])
        self.assertNotRegex(text, r"(?m)^\s*(push|pull_request\w*|schedule|release|workflow_run):")
        self.assertEqual(re.findall(r"(?m)^\s*permissions:\n((?:\s+\S+: \w+\n)+)", text), ["  contents: read\n"])
        for action in re.findall(r"uses: (\S+)", text):
            self.assertRegex(action, r"^actions/[a-z-]+@[0-9a-f]{40}$")
        guide = (ANDROID.parents[2] / "docs/engineering/native-recipes.md").read_text()
        for name in set(re.findall(r"(?:secrets|vars)\.(\w+)", text)):
            self.assertIn(f"`{name}`", guide)
            # A secret only ever enters a step by name, never inside a command.
            self.assertRegex(text, rf"(?m)^\s+{name}: \${{{{ (?:secrets|vars)\.{name} }}}}$")

    def test_android_orders(self):
        with tempfile.TemporaryDirectory() as directory:
            run(*JAVA, "-m", "jdk.compiler/com.sun.tools.javac.Main",
                "-Xlint:all", "-Werror", "-d", directory, ANDROID / "ShellOrder.java",
                ANDROID / "Heard.java", HERE / "OrdersTest.java")
            run(*JAVA, "-cp", directory, "dev.kucino.recipes.demo.OrdersTest")

    def test_swift_navigation(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "test"
            run("swiftc", "-j", "2", "-module-cache-path", directory,
                "-swift-version", "5", "-warnings-as-errors",
                IOS / "Navigation.swift", HERE / "main.swift", "-o", binary)
            run(binary, LINKS, cases(directory))

    def test_swift_glass_orders(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "test"
            run("swiftc", "-j", "2", "-module-cache-path", directory, "-parse-as-library",
                "-swift-version", "5", "-warnings-as-errors",
                IOS / "GlassOrder.swift", HERE / "GlassOrderTest.swift", "-o", binary)
            run(binary)

    def test_swift_orders(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "test"
            run("swiftc", "-j", "2", "-module-cache-path", directory, "-parse-as-library",
                "-swift-version", "5", "-warnings-as-errors", IOS / "ShellOrder.swift",
                IOS / "CloudOrder.swift", IOS / "VoiceOrder.swift", HERE / "OrdersTest.swift", "-o", binary)
            run(binary)

    def test_swift_types(self):
        """Checks the whole app against stand-ins for its frameworks. This is not Apple's SDK."""
        with tempfile.TemporaryDirectory() as directory:
            cache = ["-module-cache-path", directory, "-swift-version", "5"]
            for name in ("UIKit", "WebKit", "AVFAudio", "Speech"):
                run("swiftc", *cache, "-parse-as-library", "-emit-module", "-I", directory,
                    "-module-name", name, "-o", Path(directory) / f"{name}.swiftmodule",
                    HERE / f"apple/{name}.swift")
            copies = []
            for source in sorted(IOS.glob("*.swift")):
                # Linux Swift has no Objective-C, so its two words are taken out of the copy.
                text = re.sub(r"#selector\((\w+)\)", r'Selector("\1")', source.read_text())
                copies.append(Path(directory) / source.name)
                copies[-1].write_text(text.replace("@objc ", ""))
            run("swiftc", *cache, "-parse-as-library", "-warnings-as-errors", "-typecheck",
                "-module-name", "KucinoDemo", "-I", directory, *copies)

    def test_swift_syntax(self):
        run("swiftc", "-frontend", "-parse", *sorted(IOS.glob("*.swift")))

    def test_network_rules(self):
        rules = json.loads((IOS / "Network.json").read_text())
        ours = {"page", "local"}
        # The video hosts answer the player's own frame and never the recipe page.
        expected = {"top-frame": ours, "child-frame": ours | {"player", "video"}}
        for rule in rules:
            # WebKit refuses the whole list over syntax that Python accepts.
            self.assertNotRegex(rule["trigger"]["url-filter"], r"[|{}\\]")
        with tempfile.TemporaryDirectory() as directory:
            for row in cases(directory).read_text().splitlines():
                category, url = row.split(" ", 1)
                for context, categories in expected.items():
                    allowed = True
                    for rule in rules:
                        trigger = rule["trigger"]
                        if context in trigger.get("load-context", [context]) and re.search(
                                trigger["url-filter"], url, re.IGNORECASE):
                            allowed = rule["action"]["type"] == "ignore-previous-rules"
                    self.assertEqual(allowed, category in categories, f"{context} {row}")

    def test_ios_configuration(self):
        info = plistlib.loads((IOS / "Info.plist").read_bytes())
        self.assertEqual(info["WKAppBoundDomains"], ["127.0.0.1"])
        self.assertEqual(info["NSAppTransportSecurity"], {
            "NSExceptionDomains": {"127.0.0.1": {"NSExceptionAllowsInsecureHTTPLoads": True}}
        })
        self.assertEqual(info["CFBundleIdentifier"], "dev.kucino.recipes.simulator")
        self.assertEqual(info["UIDeviceFamily"], [1, 2])
        self.assertEqual(info["CFBundleSupportedPlatforms"], ["iPhoneSimulator"])
        self.assertEqual(info["CFBundleDevelopmentRegion"], "en")
        self.assertFalse(info.get("UIBackgroundModes"))
        # Offered only by a build that carries the entitlement.
        self.assertNotIn("KucinoCloud", info)
        reasons = {key for key in info if key.endswith("UsageDescription")}
        self.assertEqual(reasons, {"NSMicrophoneUsageDescription", "NSSpeechRecognitionUsageDescription"})
        for language in ("fil", "it"):
            text = (IOS / f"{language}.lproj/InfoPlist.strings").read_text()
            self.assertEqual(set(re.findall(r'^"([^"]+)" = "[^"]+";$', text, re.MULTILINE)), reasons)
        privacy = plistlib.loads((IOS / "PrivacyInfo.xcprivacy").read_bytes())
        self.assertFalse(privacy["NSPrivacyTracking"])
        # The same story as the privacy policy: the server keeps saved dishes and cooking under a
        # random number tied to a cookie. Each is for the app to work, and none is for tracking.
        collected = {one["NSPrivacyCollectedDataType"]: one for one in privacy["NSPrivacyCollectedDataTypes"]}
        self.assertEqual(set(collected), {
            "NSPrivacyCollectedDataTypeUserID",
            "NSPrivacyCollectedDataTypeOtherUserContent",
            "NSPrivacyCollectedDataTypeProductInteraction",
        })
        for kind, one in collected.items():
            self.assertIs(one["NSPrivacyCollectedDataTypeTracking"], False, kind)
            self.assertIs(one["NSPrivacyCollectedDataTypeLinked"], True, kind)
            self.assertEqual(
                one["NSPrivacyCollectedDataTypePurposes"],
                ["NSPrivacyCollectedDataTypePurposeAppFunctionality"], kind)
        self.assertEqual(privacy["NSPrivacyTrackingDomains"], [])

    def test_app_icons(self):
        """The owner's icon in the forms each shop asks for. How it looks needs a device."""
        def header(path):
            width, height, depth, colour = struct.unpack(">IIBB", path.read_bytes()[16:26])
            return width, height, depth, colour
        catalog = IOS / "Assets.xcassets"
        images = json.loads((catalog / "AppIcon.appiconset/Contents.json").read_text())["images"]
        looks = {image.get("appearances", [{"value": "any"}])[0]["value"]: image["filename"] for image in images}
        self.assertEqual(set(looks), {"any", "dark", "tinted"})
        # Apple refuses a see-through main icon (colour type 2 has none), and wants the others so.
        for look, colour in (("any", 2), ("dark", 6), ("tinted", 6)):
            self.assertEqual(header(catalog / "AppIcon.appiconset" / looks[look]), (1024, 1024, 8, colour))
        app = xml.parse(ANDROID / "AndroidManifest.xml").find("application")
        self.assertEqual(app.get(ATTR + "icon"), "@mipmap/ic_launcher")
        for density, size in (("mdpi", 108), ("hdpi", 162), ("xhdpi", 216), ("xxhdpi", 324), ("xxxhdpi", 432)):
            layer = ANDROID / f"res/mipmap-{density}/ic_launcher_foreground.png"
            self.assertEqual(header(layer), (size, size, 8, 6))

    def test_launch_colours(self):
        """Both apps open on the first page's own background, so nothing flashes."""
        launch = json.loads((IOS / "Assets.xcassets/Launch.colorset/Contents.json").read_text())["colors"]
        self.assertEqual(plistlib.loads((IOS / "Info.plist").read_bytes())["UILaunchScreen"],
                         {"UIColorName": "Launch"})
        for folder, colour in zip(("values", "values-night"), launch, strict=True):
            parts = colour["color"]["components"]
            surface = xml.parse(ANDROID / f"res/{folder}/recipe.xml").find("color[@name='surface']").text
            self.assertEqual("#" + "".join(parts[part][2:] for part in ("red", "green", "blue")), surface)

    def test_native_languages(self):
        base = xml.parse(ANDROID / "res/values/strings.xml")
        swift = (IOS / "App.swift").read_text()
        for language in ("fil", "it"):
            with self.subTest(language=language):
                values = xml.parse(ANDROID / f"res/values-{language}/strings.xml")
                self.assertEqual({s.get("name") for s in base.iter("string")},
                                 {s.get("name") for s in values.iter("string") if s.text})
                translated = (IOS / f"{language}.lproj/Localizable.strings").read_text()
                self.assertEqual(set(re.findall(r'String\(localized: "([^"]+)"', swift)),
                                 set(re.findall(r'^"([^"]+)" = "[^"]+";', translated, re.MULTILINE)))

    def test_offered_languages(self):
        """The phone's own settings offer the languages of the page, no more and no fewer."""
        written = {"en", "fil", "it"}
        ours = written | {path.stem for path in (ROOT / "apps/mobile/locales").glob("*.json")}
        self.assertGreater(len(ours), 70)
        info = plistlib.loads((IOS / "Info.plist").read_bytes())
        self.assertEqual(sorted(info["CFBundleLocalizations"]), sorted(ours))
        app = xml.parse(ANDROID / "AndroidManifest.xml").find("application")
        self.assertEqual(app.get(ATTR + "localeConfig"), "@xml/locales")
        offered = [node.get(ATTR + "name") for node in xml.parse(ANDROID / "res/xml/locales.xml").iter("locale")]
        self.assertEqual(sorted(offered), sorted(ours))

    def test_android_bars(self):
        for folder, light in (("values", "true"), ("values-night", "false")):
            with self.subTest(folder=folder):
                theme = xml.parse(ANDROID / f"res/{folder}/recipe.xml")
                styles = {item.get("name"): item.text for item in theme.iter("item")}
                for bar in ("statusBarColor", "navigationBarColor"):
                    self.assertEqual(styles[f"android:{bar}"], "@android:color/transparent")
                for bar in ("windowLightStatusBar", "windowLightNavigationBar"):
                    self.assertEqual(styles[f"android:{bar}"], light)

    def test_android_configuration(self):
        manifest = xml.parse(ANDROID / "AndroidManifest.xml")
        self.assertEqual(manifest.getroot().get("package"), "dev.kucino.recipes.demo")
        self.assertEqual([node.get(ATTR + "name") for node in manifest.findall("uses-permission")],
                         ["android.permission.INTERNET", "android.permission.RECORD_AUDIO"])
        self.assertEqual([(node.get(ATTR + "name"), node.get(ATTR + "required"))
                          for node in manifest.findall("uses-feature")],
                         [("android.hardware.microphone", "false")])
        app = manifest.find("application")
        self.assertEqual(app.get(ATTR + "allowBackup"), "false")
        self.assertEqual(app.get(ATTR + "hardwareAccelerated"), "true")
        self.assertEqual(app.get(ATTR + "enableOnBackInvokedCallback"), "true")
        self.assertEqual(app.get(ATTR + "debuggable", "false"), "false")
        self.assertEqual(app.get(ATTR + "networkSecurityConfig"), "@xml/network_security")
        self.assertEqual(app.findall(".//data"), [])
        config = xml.parse(ANDROID / "res/xml/network_security.xml")
        self.assertEqual(config.find("base-config").get("cleartextTrafficPermitted"), "false")
        self.assertEqual([node.text for node in config.iter("domain")], ["127.0.0.1"])
        self.assertEqual(config.find("domain-config").get("cleartextTrafficPermitted"), "true")

    def test_data_transfer_exclusions(self):
        app = xml.parse(ANDROID / "AndroidManifest.xml").find("application")
        self.assertEqual(app.get(ATTR + "dataExtractionRules"), "@xml/data_extraction")
        rules = xml.parse(ANDROID / "res/xml/data_extraction.xml")
        for channel in ("cloud-backup", "device-transfer"):
            self.assertEqual({node.get("domain") for node in rules.find(channel).findall("exclude")
                              if node.get("path") == "."}, {
                "root", "file", "database", "sharedpref", "external", "device_root",
                "device_file", "device_database", "device_sharedpref"
            })


class TestStore(unittest.TestCase):
    """What people install: the live address in place of the local server, and nothing unencrypted."""

    def cases(self, folder):
        path = cases(folder)
        site = STORE["site"]
        rows = path.read_text().replace(LOCAL, site)
        host = site.removeprefix("https://")
        for url in (f"{LOCAL}/", f"http://{host}/", f"https://{host}.example.org/", f"https://x{host}/",
                    f"https://{host}@example.org/", f"https://{host.replace('.', 'x', 1)}/"):
            rows += f"block {url}\n"
        path.write_text(rows)
        return path

    def test_details(self):
        self.assertEqual(set(STORE), {"name", "id", "site", "version"})
        self.assertRegex(STORE["id"], r"^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$")
        self.assertRegex(STORE["site"], r"^https://[a-z0-9.-]+$")
        self.assertRegex(STORE["version"], r"^\d+\.\d+\.\d+$")

    def test_android(self):
        with tempfile.TemporaryDirectory() as directory:
            work = Path(directory)
            copy, renamed = build.for_store(work)
            self.assertEqual(renamed, ["--rename-manifest-package", STORE["id"]])
            for file in copy.rglob("*"):
                if file.suffix in (".java", ".xml"):
                    self.assertNotIn("127.0.0.1", file.read_text(), file.name)
            config = xml.parse(copy / "res/xml/network_security.xml").getroot()
            self.assertEqual([(node.tag, node.attrib) for node in config],
                             [("base-config", {"cleartextTrafficPermitted": "false"})])
            manifest = xml.parse(copy / "AndroidManifest.xml")
            self.assertEqual(manifest.getroot().get(ATTR + "versionName"), STORE["version"])
            self.assertEqual(manifest.find("application").get(ATTR + "label"), STORE["name"])
            run(*JAVA, "-m", "jdk.compiler/com.sun.tools.javac.Main", "-Xlint:all", "-Werror",
                "-d", directory, copy / "Navigation.java", HERE / "NavigationTest.java")
            run(*JAVA, "-cp", directory, "dev.kucino.recipes.demo.NavigationTest",
                LINKS, self.cases(directory))

    def test_ios(self):
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "test"
            run("swiftc", "-j", "2", "-module-cache-path", directory, "-swift-version", "5",
                "-warnings-as-errors", "-D", "KUCINO_STORE",
                IOS / "Navigation.swift", HERE / "main.swift", "-o", binary)
            run(binary, LINKS, self.cases(directory))
        self.assertIn(f'"{STORE["site"]}/"', (IOS / "Navigation.swift").read_text())

    def test_ios_rules(self):
        """The rules are written for the local server. Only its address may change."""
        swift = (IOS / "Navigation.swift").read_text()
        local = re.search(r'localRule = "([^"]+)"', swift).group(1)
        site = re.search(r'siteRule = "([^"]+)"', swift).group(1)
        self.assertEqual(site.replace("[.]", "."), STORE["site"] + "/")
        rules = (IOS / "Network.json").read_text()
        self.assertGreater(rules.count(local), 0)
        self.assertNotIn("127", rules.replace(local, site))

    def test_ios_package(self):
        script = (IOS / "archive.sh").read_text()
        for line in ('plutil -remove NSAppTransportSecurity "$plist"', "plutil -replace WKAppBoundDomains",
                     "SWIFT_ACTIVE_COMPILATION_CONDITIONS=KUCINO_STORE", '"PRODUCT_BUNDLE_IDENTIFIER=$bundle"'):
            self.assertIn(line, script)
        info = plistlib.loads((IOS / "Info.plist").read_bytes())
        self.assertIs(info["ITSAppUsesNonExemptEncryption"], False)


def check_apk(path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if archive.testzip() or "classes.dex" not in names or "AndroidManifest.xml" not in names:
            raise ValueError("Incomplete Android package")
        if len(names) != len(set(names)) or any(name.startswith("META-INF/") for name in names):
            raise ValueError("Unexpected or signed package")
        if b"APK Sig Block 42" in path.read_bytes():
            raise ValueError("APK signing block present")
        if archive.read("assets/sources.txt") != LINKS.read_bytes():
            raise ValueError("Unexpected source links")
        resources = archive.getinfo("resources.arsc")
        with path.open("rb") as binary:
            binary.seek(resources.header_offset + 26)
            offset = resources.header_offset + 30 + int.from_bytes(binary.read(2), "little")
            offset += int.from_bytes(binary.read(2), "little")
        if resources.compress_type != zipfile.ZIP_STORED or offset % 4:
            raise ValueError("resources.arsc must be uncompressed and aligned")
        print("Unsigned APK, manifest, DEX, sources and resource alignment checked")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--apk", type=Path)
    args = parser.parse_args()
    if args.apk:
        check_apk(args.apk)
    unittest.main(argv=[__file__], verbosity=2)
