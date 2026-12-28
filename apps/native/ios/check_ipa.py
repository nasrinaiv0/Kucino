"""Looks inside a signed IPA before anyone uploads it: check_ipa.py <Kucino.ipa> [--build 7]

Refuses the demo, the local server, an old Xcode, and a package with no signature, icon or
privacy file. It cannot tell whether the signature is good. Apple checks that at upload.
Plain Python 3.9, which Xcode brings.
"""
import argparse
import json
import plistlib
import re
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
# Apple takes uploads only from Xcode 26 or later with an iOS 26 SDK or later (since 28 April 2026).
OLDEST = 26


def major(text):
    found = re.match(r"\d+", str(text or ""))
    return int(found.group()) if found else 0


def problems(ipa, build=None):
    store = json.loads((HERE.parent / "store.json").read_text())
    with zipfile.ZipFile(ipa) as package:
        names = set(package.namelist())
        apps = sorted(name for name in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", name))
        if len(apps) != 1:
            return ["There must be exactly one app in Payload."]
        app = apps[0][: -len("Info.plist")]
        info = plistlib.loads(package.read(apps[0]))
        privacy = package.read(app + "PrivacyInfo.xcprivacy") if app + "PrivacyInfo.xcprivacy" in names else None
    found = []
    expected = {
        "CFBundleIdentifier": store["id"],
        "CFBundleDisplayName": store["name"],
        "CFBundleExecutable": store["name"],
        "CFBundleShortVersionString": store["version"],
        "WKAppBoundDomains": [store["site"][len("https://"):]],
        "ITSAppUsesNonExemptEncryption": False,
        "UIDeviceFamily": [1, 2],
    }
    if build is not None:
        expected["CFBundleVersion"] = build
    for key, value in expected.items():
        if info.get(key) != value:
            found.append(f"{key} is {info.get(key)!r}, not {value!r}")
    if "NSAppTransportSecurity" in info or "127.0.0.1" in json.dumps(info, default=str):
        found.append("The opening for the local server is still there.")
    if major(info.get("DTXcode")) // 100 < OLDEST or major(info.get("DTPlatformVersion")) < OLDEST:
        found.append(f"Built with Xcode {info.get('DTXcode')} and SDK {info.get('DTPlatformVersion')}; "
                     f"Apple wants {OLDEST} or later.")
    icon = info.get("CFBundleIcons", {}).get("CFBundlePrimaryIcon", {}).get("CFBundleIconName")
    if icon != "AppIcon":
        found.append("The app icon is not named in Info.plist.")
    for name in (str(info.get("CFBundleExecutable")), "Assets.car", "Network.json", "sources.txt",
                 "embedded.mobileprovision", "_CodeSignature/CodeResources"):
        if app + name not in names:
            found.append(f"{name} is missing from the app.")
    if privacy is None:
        found.append("PrivacyInfo.xcprivacy is missing from the app.")
    elif plistlib.loads(privacy) != plistlib.loads((HERE / "PrivacyInfo.xcprivacy").read_bytes()):
        found.append("PrivacyInfo.xcprivacy is not the one in this repository.")
    return found


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("ipa", type=Path)
    parser.add_argument("--build", help="the build number this package must carry")
    args = parser.parse_args()
    wrong = problems(args.ipa, args.build)
    for line in wrong:
        print(line)
    if wrong:
        raise SystemExit("This IPA must not be uploaded.")
    print("IPA checked: the store app, its id, version, address, icon, privacy file and a signature.")
