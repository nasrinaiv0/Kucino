"""Writes the Info.plist of the app people install: store_plist.py <out>

Info.plist in this folder is the simulator's. This takes out what belongs to the local server and
puts in the name, version and live address from ../store.json. The build number comes from
IOS_BUILD, and IOS_ICLOUD=true offers the iCloud copy. Xcode fills in the words in $( ).
Plain Python 3.9, which Xcode brings, so tests/native/check.py can read the result on any machine.
"""
import json
import os
import plistlib
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def build_number(text):
    """Apple wants a higher number for every upload of one version."""
    if not re.fullmatch(r"[1-9][0-9]{0,8}(\.[1-9][0-9]{0,3})?", text):
        raise SystemExit("IOS_BUILD must be a whole number from 1 upwards, or two of them such as 104.2")
    return text


def store_info(build="1", cloud=False):
    store = json.loads((HERE.parent / "store.json").read_text())
    with (HERE / "Info.plist").open("rb") as stream:
        info = plistlib.load(stream)
    # The simulator's own keys go, and Xcode writes the device's. The live address is HTTPS,
    # so the opening for the local server goes too.
    for key in ("CFBundleSupportedPlatforms", "MinimumOSVersion", "UIDeviceFamily", "NSAppTransportSecurity"):
        del info[key]
    info["CFBundleIdentifier"] = "$(PRODUCT_BUNDLE_IDENTIFIER)"
    info["CFBundleExecutable"] = "$(EXECUTABLE_NAME)"
    info["CFBundleName"] = info["CFBundleDisplayName"] = store["name"]
    info["CFBundleShortVersionString"] = store["version"]
    info["CFBundleVersion"] = build_number(build)
    info["WKAppBoundDomains"] = [store["site"][len("https://"):]]
    scenes = info["UIApplicationSceneManifest"]["UISceneConfigurations"]["UIWindowSceneSessionRoleApplication"]
    for scene in scenes:
        # The class is found by the name of the module, which is the name of the product.
        scene["UISceneDelegateClassName"] = "$(PRODUCT_MODULE_NAME).SceneDelegate"
    if cloud:
        # Only a build that carries Cloud.entitlements may offer the iCloud copy.
        info["KucinoCloud"] = True
    return info


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Use: store_plist.py <out>")
    out = Path(sys.argv[1])
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("wb") as stream:
        plistlib.dump(store_info(os.environ.get("IOS_BUILD", "1"), os.environ.get("IOS_ICLOUD") == "true"), stream)
    print(out)
