"""Checks what signs the app: the profile Apple issued, or the finished store app.

    check_signing.py --profile <file.mobileprovision>   before the export
    check_signing.py --store <Kucino.app>               after it, before anything is uploaded

APPLE_TEAM_ID is the team both have to belong to, and IOS_ICLOUD=true asks for the iCloud copy too.
Needs a Mac: `security` and `codesign` read the files. Nothing of their contents is printed.
Follows the owner's Vayad. check_ipa.py beside this looks at everything but the signature.
"""
import json
import os
import plistlib
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from xml.parsers.expat import ExpatError

BUNDLE = json.loads((Path(__file__).resolve().parent.parent / "store.json").read_text())["id"]
TEAM = "com.apple.developer.team-identifier"
IDENTIFIER = "application-identifier"
CLOUD = "com.apple.developer.ubiquity-kvstore-identifier"


def read(path, *command):
    try:
        found = plistlib.loads(subprocess.run([*command, str(path)], capture_output=True, check=True).stdout)
        if isinstance(found, dict):
            return found
    except (OSError, ValueError, plistlib.InvalidFileException, ExpatError, subprocess.CalledProcessError):
        pass
    raise SystemExit(f"{Path(path).name} could not be read. Check the package and its signature.")


def check_profile(file, team, cloud):
    """Returns the id the app has to be signed for. Its prefix can differ from the team, in old accounts."""
    profile = read(file, "security", "cms", "-D", "-i")
    rights = profile.get("Entitlements")
    if (not isinstance(rights, dict) or rights.get("beta-reports-active") is not True or "ProvisionedDevices" in profile
            or profile.get("ProvisionsAllDevices") or "iOS" not in (profile.get("Platform") or [])):
        raise SystemExit("The profile is not one for the App Store.")
    ends = profile.get("ExpirationDate")
    if not isinstance(ends, datetime) or ends.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc):
        raise SystemExit("The profile has expired.")
    if profile.get("TeamIdentifier") != [team] or rights.get(TEAM) != team:
        raise SystemExit("The profile belongs to another team.")
    prefixes = profile.get("ApplicationIdentifierPrefix")
    if not isinstance(prefixes, list) or len(prefixes) != 1 or rights.get(IDENTIFIER) != f"{prefixes[0]}.{BUNDLE}":
        raise SystemExit("The profile belongs to another app.")
    if cloud and CLOUD not in rights:
        raise SystemExit(f"IOS_ICLOUD is true, but the profile does not allow iCloud. Switch iCloud on for {BUNDLE} "
                         "under Identifiers at developer.apple.com.")
    return rights[IDENTIFIER]


def check_app(app, team, cloud):
    if subprocess.run(["codesign", "--verify", "--strict", "--deep", str(app)], capture_output=True).returncode:
        raise SystemExit("The app's signature is broken.")
    rights = read(app, "codesign", "--display", "--entitlements", "-", "--xml")
    if rights.get("get-task-allow", False) is not False:
        raise SystemExit("The app is signed for debugging, not for the store.")
    wanted = check_profile(app / "embedded.mobileprovision", team, cloud)
    if rights.get(TEAM) != team or rights.get(IDENTIFIER) != wanted:
        raise SystemExit("The app is signed for another team or another app.")
    # The app offers the iCloud copy by a word in its Info.plist, and iOS allows it by this right. Both or neither.
    offered = plistlib.loads((app / "Info.plist").read_bytes()).get("KucinoCloud") is True
    if offered != cloud or (rights.get(CLOUD) == f"{team}.{BUNDLE}") != cloud:
        raise SystemExit("The iCloud copy is offered without the right to it, or the other way round.")


def main(arguments):
    team, cloud = os.environ.get("APPLE_TEAM_ID", ""), os.environ.get("IOS_ICLOUD") == "true"
    if len(arguments) != 2 or arguments[0] not in ("--profile", "--store"):
        raise SystemExit(__doc__)
    if not re.fullmatch(r"[A-Z0-9]{10}", team):
        raise SystemExit("APPLE_TEAM_ID is not a team.")
    if arguments[0] == "--profile":
        check_profile(Path(arguments[1]), team, cloud)
        print("The profile is current, for the App Store and for this app.")
    else:
        check_app(Path(arguments[1]), team, cloud)
        print("The app is signed for the App Store, by the right team and with its own profile.")


if __name__ == "__main__":
    main(sys.argv[1:])
