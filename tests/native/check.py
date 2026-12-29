"""Host checks. No SDK, device, emulator, network or signing needed."""
import argparse
import contextlib
import importlib.util
import io
import json
import os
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
from apps.native.ios import check_ipa, store_plist  # noqa: E402

JAVA = ["java", "-XX:ActiveProcessorCount=2"]
APPLE_KEYS = {"APP_STORE_CONNECT_ISSUER_ID", "APP_STORE_CONNECT_KEY_ID", "APP_STORE_CONNECT_PRIVATE_KEY"}


def parsed(path):
    """The file as a YAML reader sees it, where one is installed. The other checks read the text."""
    try:
        import yaml
    except ImportError:
        return None
    return yaml.safe_load(path.read_text())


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
        # Every translated text goes into the app, or iOS shows English in its place.
        for strings in IOS.glob("*.lproj/*.strings"):
            self.assertRegex(project, rf"path = {strings.parent.name}/{strings.name};")
            self.assertRegex(project, rf"/\* {strings.name} \*/ = {{isa = PBXBuildFile;")
        # The project builds only the app people install. Nothing of the demo may be left in it.
        scheme = (IOS / "Kucino.xcodeproj/xcshareddata/xcschemes/Kucino.xcscheme").read_text()
        self.assertNotIn("Demo", project + scheme)
        self.assertIn('BlueprintName = "Kucino"', scheme)
        self.assertIn("-scheme Kucino ", (IOS / "archive.sh").read_text())
        settings = dict(re.findall(r"^\t\t\t(\w+) = \"?([^;\"]+)\"?;$", project, re.MULTILINE))
        self.assertEqual(settings["PRODUCT_NAME"], STORE["name"])
        self.assertEqual(settings["PRODUCT_BUNDLE_IDENTIFIER"], STORE["id"])
        self.assertEqual(settings["SWIFT_ACTIVE_COMPILATION_CONDITIONS"], "KUCINO_STORE")
        self.assertEqual(settings["INFOPLIST_FILE"], "build/Info.plist")
        self.assertEqual(settings["ASSETCATALOG_COMPILER_APPICON_NAME"], "AppIcon")
        self.assertEqual(settings["TARGETED_DEVICE_FAMILY"], "1,2")
        # Apple takes nothing below iOS 13. The app's own lowest is 17.
        self.assertEqual(settings["IPHONEOS_DEPLOYMENT_TARGET"], "17.0")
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
        # The Xcode of the owner's other apps, named and checked, not whatever the machine has.
        self.assertIn("runs-on: xcode-27\n", text)
        self.assertIn("DEVELOPER_DIR: /Applications/Xcode_27.2.app/Contents/Developer\n", text)
        self.assertIn('test "$(xcrun --sdk iphoneos --show-sdk-version)" = 27.2\n', text)
        # Uploading is asked for each time, and only ever reaches TestFlight.
        self.assertEqual(len(re.findall(r"testflight\.sh", text)), 1)
        self.assertNotRegex(text, r"(?i)submit|altool|fastlane")
        self.assertEqual(len(re.findall(r"(?m)^    environment: \$\{\{ inputs\.sign && 'app-stores' \|\| '' \}\}$", text)), 2)
        self.assertEqual(len(re.findall(r'test "\$GITHUB_REF" = refs/heads/main', text)), 5)
        workflow = parsed(folder / "native-build.yml")
        if workflow is None:
            self.skipTest("No YAML reader here. The text checks above passed.")
        # YAML reads a bare `on` as true.
        self.assertEqual(list(workflow[True]), ["workflow_dispatch"])
        inputs = workflow[True]["workflow_dispatch"]["inputs"]
        self.assertEqual(set(inputs), {"platform", "build", "sign", "testflight"})
        self.assertEqual((inputs["sign"]["default"], inputs["testflight"]["default"]), (False, False))
        self.assertEqual(inputs["platform"]["default"], "android")
        self.assertNotIn("default", inputs["build"])
        jobs = workflow["jobs"]
        self.assertEqual(set(jobs), {"android", "ios", "pictures"})
        # The job that takes pictures is given nothing: no secret, no environment, no signing.
        pictures = jobs.pop("pictures")
        self.assertNotIn("environment", pictures)
        self.assertNotIn("secrets.", json.dumps(pictures))
        self.assertIn("github.event.repository.private == false", pictures["if"])
        used = {}
        for job in workflow["jobs"].values():
            for step in job["steps"]:
                for name, value in step.get("env", {}).items():
                    if "secrets." in str(value):
                        used.setdefault(name, []).append(step.get("if"))
        # The App Store Connect key reaches a step only when the upload was ticked.
        for name in APPLE_KEYS:
            self.assertEqual(used[name], ["inputs.testflight", "inputs.sign && inputs.testflight"])
        self.assertTrue(all(conditions == ["inputs.sign"] for name, conditions in used.items()
                            if name not in APPLE_KEYS))
        # Every step that is handed a secret first refuses any branch but main, and the secrets sit
        # in an environment the owner guards. A build that signs nothing names no environment.
        for job in workflow["jobs"].values():
            self.assertEqual(job["environment"], "${{ inputs.sign && 'app-stores' || '' }}")
            for step in job["steps"]:
                if "secrets." in str(step.get("env", "")):
                    self.assertRegex(step["run"], r'\A(test "\$SIGNED" = true [^\n]+\n)?'
                                                  r'test "\$GITHUB_REF" = refs/heads/main( \|\| [^\n]+)?\n')
        upload = workflow["jobs"]["ios"]["steps"][-1]
        self.assertIn("sh apps/native/ios/testflight.sh artifacts/Kucino-signed.ipa\n", upload["run"])

    def test_codemagic(self):
        """The owner's pattern: started by hand, and nothing is sent to review or to Google Play."""
        text = (ROOT / "codemagic.yaml").read_text()
        self.assertTrue(text.startswith(
            "# Workflows start manually from Codemagic. Keep webhooks and automatic triggers disabled.\n"))
        self.assertNotRegex(text, r"(?m)^\s*(triggering|when|google_play|email|slack|scripts_after|cache):")
        self.assertEqual(len(re.findall(r"(?m)^\s*publishing:", text)), 1)
        self.assertEqual(re.findall(r"(?m)^\s*(submit_to_\w+): (\w+)$", text),
                         [("submit_to_testflight", "false"), ("submit_to_app_store", "false")])
        self.assertEqual(set(re.findall(r"(?m)^\s*xcode: (\S+)$", text)), {"'27.2'"})
        # Signing files are named by reference. No key, password or address of one is in the file.
        self.assertNotRegex(text, r"(?i)BEGIN |password:|\.p8|\.p12|\.jks|keystore:")
        self.assertIn(f"bundle_identifier: {STORE['id']}\n", text)
        file = parsed(ROOT / "codemagic.yaml")
        if file is None:
            self.skipTest("No YAML reader here. The text checks above passed.")
        flows = file["workflows"]
        self.assertEqual(list(flows), ["kucino-ios-verify", "kucino-ios-ipa", "kucino-android-aab",
                                       "kucino-ios-testflight"])
        for name, flow in flows.items():
            self.assertLessEqual(set(flow), {"name", "instance_type", "max_build_duration", "inputs", "integrations",
                                             "environment", "scripts", "artifacts", "publishing"})
            signed = name != "kucino-ios-verify"
            # A signed build asks for its number and leaves from main. The first one needs neither.
            self.assertEqual("build" in flow.get("inputs", {}), signed)
            self.assertEqual(flow["scripts"][0]["script"] == 'test "${CM_BRANCH:-}" = main', signed)
            self.assertEqual(any(key.endswith("_signing") for key in flow["environment"]), signed)
            self.assertEqual("publishing" in flow, name == "kucino-ios-testflight")
            self.assertEqual("integrations" in flow, name == "kucino-ios-testflight")
        self.assertEqual(flows["kucino-ios-testflight"]["publishing"], {"app_store_connect": {
            "auth": "integration", "submit_to_testflight": False, "submit_to_app_store": False}})
        self.assertEqual(flows["kucino-ios-testflight"]["scripts"], flows["kucino-ios-ipa"]["scripts"])
        self.assertEqual(flows["kucino-android-aab"]["instance_type"], "linux_x2")
        self.assertEqual(flows["kucino-android-aab"]["artifacts"],
                         ["artifacts/Kucino-signed.aab", "artifacts/sha256.txt"])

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
                IOS / "CloudOrder.swift", IOS / "VoiceOrder.swift", IOS / "ShopOrder.swift",
                HERE / "OrdersTest.swift", "-o", binary)
            run(binary)

    def test_swift_room(self):
        """What the page is told, first as words, then by the view itself among stand-ins for UIKit."""
        with tempfile.TemporaryDirectory() as directory:
            cache = ["-j", "2", "-module-cache-path", directory, "-parse-as-library", "-swift-version", "5"]
            for name in ("UIKit", "WebKit"):
                run("swiftc", *cache, "-emit-module", "-emit-library", "-I", directory, "-L", directory,
                    *(["-lUIKit"] if name == "WebKit" else []), "-module-name", name,
                    "-emit-module-path", Path(directory) / f"{name}.swiftmodule",
                    "-o", Path(directory) / f"lib{name}.so", HERE / f"apple/{name}.swift")
            binary = Path(directory) / "test"
            run("swiftc", *cache, "-warnings-as-errors", "-I", directory, "-L", directory, "-lUIKit", "-lWebKit",
                "-Xlinker", "-rpath", "-Xlinker", directory, IOS / "RoomWord.swift", IOS / "Room.swift",
                HERE / "RoomTest.swift", "-o", binary)
            run(binary)

    def test_swift_types(self):
        """Checks the whole app against stand-ins for its frameworks. This is not Apple's SDK."""
        with tempfile.TemporaryDirectory() as directory:
            cache = ["-module-cache-path", directory, "-swift-version", "5"]
            for name in ("UIKit", "WebKit", "AVFAudio", "Speech", "StoreKit"):
                run("swiftc", *cache, "-parse-as-library", "-emit-module", "-I", directory,
                    "-module-name", name, "-o", Path(directory) / f"{name}.swiftmodule",
                    HERE / f"apple/{name}.swift")
            copies = []
            for source in sorted(IOS.glob("*.swift")):
                # Linux Swift has no Objective-C, so its two words are taken out of the copy.
                text = re.sub(r"#selector\((\w+)\)", r'Selector("\1")', source.read_text())
                copies.append(Path(directory) / source.name)
                copies[-1].write_text(text.replace("@objc ", ""))
            # Once as the simulator's demo and once as the app people install, whose module is named
            # after the product and which is given the live address.
            demo = ["-module-name", "KucinoDemo"]
            store = ["-module-name", STORE["name"], "-D", "KUCINO_STORE"]
            for module in (demo, store, [*store, "-D", "KUCINO_PICTURES"]):
                run("swiftc", *cache, "-parse-as-library", "-warnings-as-errors", "-typecheck",
                    *module, "-I", directory, *copies)
            # Once more as Xcode 26 reads it, which knows nothing of the iPhone Duo.
            for copy in copies:
                copy.write_text(copy.read_text().replace("#if compiler(>=6.4)", "#if false"))
            run("swiftc", *cache, "-parse-as-library", "-warnings-as-errors", "-typecheck",
                *demo, "-I", directory, *copies)

    def test_pictures(self):
        """The test that photographs the app, against stand-ins too, and what it may never touch."""
        folder = HERE / "pictures"
        with tempfile.TemporaryDirectory() as directory:
            module = Path(directory) / "XCTest.swiftmodule"
            run("swiftc", "-module-cache-path", directory, "-swift-version", "5", "-parse-as-library", "-emit-module",
                "-module-name", "XCTest", "-o", module, HERE / "apple/XCTest.swift")
            for hinge in ([], ["-D", "HINGE"]):
                run("swiftc", "-module-cache-path", directory, "-swift-version", "5", "-parse-as-library",
                    "-warnings-as-errors", "-typecheck", "-module-name", "Pictures", "-I", directory, *hinge,
                    folder / "PicturesTests.swift")
        # The helper is compiled out of every app that people get.
        helper = (IOS / "Pictures.swift").read_text()
        self.assertTrue(helper.startswith("#if KUCINO_PICTURES\n") and helper.endswith("#endif\n"))
        app = (IOS / "App.swift").read_text()
        kept = re.sub(r"(?ms)^ *#if KUCINO_PICTURES\n.*?^ *#(?:else|endif)\n", "", app)
        self.assertGreater(app.count("Pictures."), 0)
        self.assertNotIn("Pictures.", kept)
        for name in ("archive.sh", "build.sh", "testflight.sh", "Kucino.xcodeproj/project.pbxproj"):
            self.assertNotIn("KUCINO_PICTURES", (IOS / name).read_text(), name)
        self.assertNotIn("KUCINO_PICTURES", (ROOT / "codemagic.yaml").read_text())
        for path in (ROOT / ".github/workflows").glob("*.yml"):
            self.assertNotIn("KUCINO_PICTURES", path.read_text(), path.name)
        self.assertIn(STORE["id"], (folder / "PicturesTests.swift").read_text())
        # It opens the app as the browser tests do: past the welcome and the first questions.
        for key in re.findall(r"name: '(kucino-[a-z-]+)', value", (ROOT / "playwright.config.ts").read_text()):
            self.assertIn(f"'{key}'", helper)

    def test_picture_simulators(self):
        """Which simulator is taken, and that only one that stalls is started again."""
        spec = importlib.util.spec_from_file_location("simulator", HERE / "pictures/simulator.py")
        simulator = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(simulator)

        def device(name, udid, available=True):
            return {"name": name, "udid": udid, "isAvailable": available}
        start = "com.apple.CoreSimulator.SimRuntime."
        devices = {start + "iOS-27-1-iPhone19-1": [device("iPhone Duo", "older")],
                   start + "iOS-27-2-iPhone19-1": [device("iPhone Duo", "duo")],
                   start + "iOS-27-20": [device("iPhone 18 Pro Max", "wrong")],
                   start + "iOS-27-2": [device("iPhone 18 Pro", "small"), device("iPhone 18 Pro Max", "off", False),
                                        device("iPhone 18 Pro Max", "phone")]}
        self.assertEqual(simulator.find(devices, "iPhone Duo", "27.2"), "duo")
        self.assertEqual(simulator.find(devices, "iPhone 18 Pro Max", "27.2"), "phone")
        with self.assertRaisesRegex(SystemExit, "iPad"):
            simulator.find(devices, "iPad Pro 13-inch (M5)", "27.2")
        calls = []

        def stalls(command, timeout):
            calls.append(command[2])
            if calls == ["bootstatus"]:
                raise subprocess.TimeoutExpired("simctl", timeout)
        with contextlib.redirect_stdout(io.StringIO()):
            simulator.boot("phone", stalls)
        self.assertEqual(calls, ["bootstatus", "shutdown", "bootstatus"])

        def broken(command, timeout):
            raise subprocess.CalledProcessError(1, "simctl")
        with self.assertRaises(subprocess.CalledProcessError):
            simulator.boot("phone", broken)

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
        # Every way round and every size of window: no lock, or iPadOS and the iPhone Duo keep a frame round it.
        self.assertEqual(len(info["UISupportedInterfaceOrientations"]), 4)
        self.assertNotIn("UIRequiresFullScreen", info)
        self.assertIn("UILaunchScreen", info)
        # Offered only by a build that carries the entitlement.
        self.assertNotIn("KucinoCloud", info)
        reasons = {key for key in info if key.endswith("UsageDescription")}
        self.assertEqual(reasons, {"NSMicrophoneUsageDescription", "NSSpeechRecognitionUsageDescription"})
        for language in ("fil", "it"):
            text = (IOS / f"{language}.lproj/InfoPlist.strings").read_text()
            self.assertEqual(set(re.findall(r'^"([^"]+)" = "[^"]+";$', text, re.MULTILINE)), reasons)

    def test_privacy_manifest(self):
        """What the server keeps is declared. The reason for each answer is in store/README.md."""
        privacy = plistlib.loads((IOS / "PrivacyInfo.xcprivacy").read_bytes())
        self.assertEqual(set(privacy), {"NSPrivacyTracking", "NSPrivacyTrackingDomains",
                                        "NSPrivacyCollectedDataTypes", "NSPrivacyAccessedAPITypes"})
        self.assertIs(privacy["NSPrivacyTracking"], False)
        self.assertEqual(privacy["NSPrivacyTrackingDomains"], [])
        kinds = [kind.pop("NSPrivacyCollectedDataType") for kind in privacy["NSPrivacyCollectedDataTypes"]]
        # Hearts and cooked dishes, the random number they are kept under, the host's record of requests,
        # and the plan a person bought.
        self.assertEqual(kinds, ["NSPrivacyCollectedDataTypeProductInteraction", "NSPrivacyCollectedDataTypeUserID",
                                 "NSPrivacyCollectedDataTypeOtherDiagnosticData",
                                 "NSPrivacyCollectedDataTypePurchaseHistory"])
        for kind in privacy["NSPrivacyCollectedDataTypes"]:
            self.assertEqual(kind, {
                "NSPrivacyCollectedDataTypeLinked": True, "NSPrivacyCollectedDataTypeTracking": False,
                "NSPrivacyCollectedDataTypePurposes": ["NSPrivacyCollectedDataTypePurposeAppFunctionality"]})
        # The Swift code uses none of the interfaces Apple wants a reason for.
        self.assertEqual(privacy["NSPrivacyAccessedAPITypes"], [])
        swift = "".join(source.read_text() for source in IOS.glob("*.swift"))
        self.assertNotRegex(swift, r"UserDefaults|systemUptime|modificationDate|creationDate|volumeAvailable"
                                   r"|activeInputModes|mach_absolute_time|\bstat\(")
        # The store pack has to give the same answers.
        answers = (ROOT / "store/README.md").read_text()
        for name in ("Product Interaction", "User ID", "Other Diagnostic Data", "Purchase History"):
            self.assertRegex(answers, rf"(?m)^\| {name} \| Yes")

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
        # Google Play's listing icon: 512 by 512, 32-bit PNG, at most 1,024 KB.
        listing = ROOT / "store/google-play/icon.png"
        self.assertEqual(header(listing), (512, 512, 8, 6))
        self.assertLessEqual(listing.stat().st_size, 1024 * 1024)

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
                self.assertEqual(styles["android:windowLayoutInDisplayCutoutMode"], "always")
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
        # Folding, turning, a keyboard or a second screen must not start the app again.
        activity = app.find("activity")
        self.assertLessEqual({"screenSize", "smallestScreenSize", "screenLayout", "orientation", "density",
                              "colorMode", "keyboard", "keyboardHidden", "navigation"},
                             set(activity.get(ATTR + "configChanges").split("|")))
        # The app fills whatever window it is given.
        for node in (app, activity):
            for lock in ("screenOrientation", "maxAspectRatio", "minAspectRatio", "resizeableActivity"):
                self.assertIsNone(node.get(ATTR + lock), lock)
        self.assertEqual([(node.get(ATTR + "name"), node.get(ATTR + "required")) for node in app.iter("uses-library")],
                         [("androidx.window.extensions", "false")])
        config = xml.parse(ANDROID / "res/xml/network_security.xml")
        self.assertEqual(config.find("base-config").get("cleartextTrafficPermitted"), "false")
        self.assertEqual([node.text for node in config.iter("domain")], ["127.0.0.1"])
        self.assertEqual(config.find("domain-config").get("cleartextTrafficPermitted"), "true")

    def test_library_manifests(self):
        """What a library declares is joined to the app's manifest, under the app's own name."""
        made = xml.fromstring(
            '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="made.up">'
            '<uses-sdk android:minSdkVersion="21"/><uses-permission android:name="android.permission.INTERNET"/>'
            '<uses-permission android:name="com.android.vending.BILLING"/>'
            '<permission android:name="${applicationId}.OWN" android:protectionLevel="signature"/>'
            '<queries><intent><action android:name="made.up.BIND"/></intent></queries>'
            '<application><activity android:name="made.up.Sheet" android:exported="false"/>'
            '<provider android:name="made.up.Start" android:authorities="${applicationId}.start"/>'
            "</application></manifest>")
        with tempfile.TemporaryDirectory() as directory:
            out = build.libraries.merge(ANDROID / "AndroidManifest.xml", [made, made], Path(directory) / "m.xml",
                                        "com.example.app")
            root = xml.parse(out).getroot()
        self.assertEqual(root.get("package"), "dev.kucino.recipes.demo")
        self.assertEqual([node.get(ATTR + "name") for node in root.findall("uses-permission")],
                         ["android.permission.INTERNET", "android.permission.RECORD_AUDIO",
                          "com.android.vending.BILLING"])
        self.assertEqual([node.get(ATTR + "name") for node in root.findall("permission")], ["com.example.app.OWN"])
        self.assertEqual(len(root.find("queries")), 3)
        app = root.find("application")
        self.assertEqual([node.get(ATTR + "name") for node in app],
                         ["androidx.window.extensions", ".RecipeActivity", "made.up.Sheet", "made.up.Start"])
        self.assertEqual(app.find("provider").get(ATTR + "authorities"), "com.example.app.start")
        for odd in ("<uses-feature/>", "<application><activity-alias/></application>",
                    '<application><meta-data android:value="${other}"/></application>'):
            with self.subTest(odd), tempfile.TemporaryDirectory() as directory, self.assertRaises(SystemExit):
                build.libraries.merge(ANDROID / "AndroidManifest.xml",
                                      [xml.fromstring(f'<manifest xmlns:android="{ATTR[1:-1]}">{odd}</manifest>')],
                                      Path(directory) / "m.xml")

    def test_billing_lock(self):
        """Every library is pinned by its hash and comes from Google's or Maven's own host."""
        files = build.locked(ANDROID / "billing.lock")
        self.assertIn("billing-9.2.1.aar", files)
        self.assertEqual(len(files), len((ANDROID / "billing.lock").read_text().splitlines()))
        for name, (address, digest) in files.items():
            self.assertRegex(digest, r"^[0-9a-f]{64}$", name)
            self.assertRegex(address, r"^https://(dl\.google\.com/dl/android/maven2|repo\.maven\.apache\.org/maven2)/", name)
        hosts = {name: address.split("/")[2] for name, (address, _) in files.items()}
        self.assertEqual(hosts["billing-9.2.1.aar"], "dl.google.com")
        self.assertEqual(hosts["kotlin-stdlib-1.8.22.jar"], "repo.maven.apache.org")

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

    def test_android_build_number(self):
        """One place gives the version code, and it refuses what Google Play would refuse."""
        before = os.environ.get("ANDROID_BUILD")
        try:
            for text in ("0", "-1", "1.5", "07", "", "2100000001", "seven"):
                os.environ["ANDROID_BUILD"] = text
                with self.assertRaises(SystemExit, msg=text):
                    build.build_number()
            os.environ["ANDROID_BUILD"] = "2100000000"
            self.assertEqual(build.build_number(), 2_100_000_000)
            os.environ["ANDROID_BUILD"] = "7"
            with tempfile.TemporaryDirectory() as directory:
                copy, _ = build.for_store(Path(directory))
                self.assertEqual(xml.parse(copy / "AndroidManifest.xml").getroot().get(ATTR + "versionCode"), "7")
            del os.environ["ANDROID_BUILD"]
            self.assertEqual(build.build_number(), 1)
        finally:
            os.environ.pop("ANDROID_BUILD", None)
            if before is not None:
                os.environ["ANDROID_BUILD"] = before
        workflow = (ROOT / ".github/workflows/native-build.yml").read_text()
        self.assertIn("ANDROID_BUILD: ${{ inputs.build }}\n", workflow)
        self.assertIn("IOS_BUILD: ${{ inputs.build }}\n", workflow)
        self.assertNotIn("run_number", workflow)

    def test_ios_package(self):
        script = (IOS / "archive.sh").read_text()
        for line in ('python3 -B store_plist.py "$plist"', "-scheme Kucino ",
                     "SWIFT_ACTIVE_COMPILATION_CONDITIONS=KUCINO_STORE", '"PRODUCT_BUNDLE_IDENTIFIER=$bundle"'):
            self.assertIn(line, script)
        self.assertNotIn("plutil -replace", script)
        demo = plistlib.loads((IOS / "Info.plist").read_bytes())
        self.assertIs(demo["ITSAppUsesNonExemptEncryption"], False)
        info = store_plist.store_info("12")
        # Round the file once, as Xcode will read it.
        info = plistlib.loads(plistlib.dumps(info))
        self.assertNotIn("127.0.0.1", json.dumps(info))
        self.assertNotIn("Demo", json.dumps(info))
        changed = {"CFBundleIdentifier": "$(PRODUCT_BUNDLE_IDENTIFIER)", "CFBundleExecutable": "$(EXECUTABLE_NAME)",
                   "CFBundleName": STORE["name"], "CFBundleDisplayName": STORE["name"],
                   "CFBundleShortVersionString": STORE["version"], "CFBundleVersion": "12",
                   "WKAppBoundDomains": [STORE["site"].removeprefix("https://")]}
        gone = {"CFBundleSupportedPlatforms", "MinimumOSVersion", "UIDeviceFamily", "NSAppTransportSecurity"}
        self.assertEqual({key: info[key] for key in changed}, changed)
        self.assertEqual(set(demo) - set(info), gone)
        scene = info.pop("UIApplicationSceneManifest")["UISceneConfigurations"]["UIWindowSceneSessionRoleApplication"]
        self.assertEqual([one["UISceneDelegateClassName"] for one in scene], ["$(PRODUCT_MODULE_NAME).SceneDelegate"])
        self.assertIn("final class SceneDelegate:", (IOS / "App.swift").read_text())
        demo.pop("UIApplicationSceneManifest")
        # Everything else is the file that the other checks read: texts, languages, launch colour, encryption.
        self.assertEqual({key: value for key, value in info.items() if key not in changed},
                         {key: value for key, value in demo.items() if key not in changed and key not in gone})
        self.assertIs(store_plist.store_info("3", cloud=True)["KucinoCloud"], True)
        for text in ("0", "1.2", "", "next", "01"):
            with self.assertRaises(SystemExit, msg=text):
                store_plist.store_info(text)

    def ipa(self, folder, info, leave=()):
        """A made-up package with the files of a signed one. Nothing in it is signed."""
        app = "Payload/Kucino.app/"
        files = {"Info.plist": plistlib.dumps(info, fmt=plistlib.FMT_BINARY),
                 "PrivacyInfo.xcprivacy": (IOS / "PrivacyInfo.xcprivacy").read_bytes()}
        for name in ("Kucino", "Assets.car", "Network.json", "sources.txt", "embedded.mobileprovision",
                     "_CodeSignature/CodeResources"):
            files[name] = b"made up for a test"
        path = Path(folder) / "Kucino.ipa"
        with zipfile.ZipFile(path, "w") as package:
            for name, data in files.items():
                if name not in leave:
                    package.writestr(app + name, data)
        return path

    def test_ipa_check(self):
        """What the pipelines look for inside a signed IPA before it may be uploaded."""
        good = store_plist.store_info("12")
        # What Xcode fills in or adds on a Mac. 2720 is how Xcode 27.2 writes itself.
        good.update({"CFBundleIdentifier": STORE["id"], "CFBundleExecutable": "Kucino", "UIDeviceFamily": [1, 2],
                     "MinimumOSVersion": "17.0", "DTXcode": "2720", "DTPlatformVersion": "27.2",
                     "CFBundleIcons": {"CFBundlePrimaryIcon": {"CFBundleIconName": "AppIcon"}}})
        with tempfile.TemporaryDirectory() as directory:
            self.assertEqual(check_ipa.problems(self.ipa(directory, good), "12"), [])
            self.assertEqual(len(check_ipa.problems(self.ipa(directory, good), "13")), 1)
            for name in ("embedded.mobileprovision", "_CodeSignature/CodeResources", "PrivacyInfo.xcprivacy",
                         "Assets.car", "Kucino"):
                self.assertEqual(len(check_ipa.problems(self.ipa(directory, good, leave=(name,)))), 1, name)
            for key, value in (("DTXcode", "1640"), ("DTPlatformVersion", "18.5"), ("CFBundleIcons", {}),
                               ("CFBundleIdentifier", "dev.kucino.recipes.simulator"),
                               ("WKAppBoundDomains", ["kucino.nasrinai.com", "example.org"]),
                               ("NSAppTransportSecurity", {"NSAllowsArbitraryLoads": True})):
                self.assertEqual(len(check_ipa.problems(self.ipa(directory, {**good, key: value}))), 1, key)
            # The simulator's own file is refused on nearly every count.
            demo = plistlib.loads((IOS / "Info.plist").read_bytes())
            self.assertGreater(len(check_ipa.problems(self.ipa(directory, demo))), 6)
        upload = (IOS / "testflight.sh").read_text()
        # Apple checks the package, then the same file goes up. Nothing else is asked of Apple.
        self.assertEqual(re.findall(r"^deliver (--[\w-]+)$", upload, re.MULTILINE), ["--validate-app", "--upload-app"])
        self.assertIn('python3 -B "$here/check_ipa.py" "$ipa"', upload)
        self.assertEqual(upload.count("altool \""), 1)


def check_apk(path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if archive.testzip() or "classes.dex" not in names or "AndroidManifest.xml" not in names:
            raise ValueError("Incomplete Android package")
        if len(names) != len(set(names)) or any(name.startswith("META-INF/") for name in names):
            raise ValueError("Unexpected or signed package")
        # Java code only. Without machine code, the 16 KB page rule of Google Play has nothing to check.
        if any(name.startswith("lib/") or name.endswith(".so") for name in names):
            raise ValueError("Machine code in the package")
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
