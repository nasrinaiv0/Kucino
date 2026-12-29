"""Checks the store keys before a build starts, and tells Xcode how to export the iPhone app.

    python3 -B -m tools.app_release iphone-ready      can these keys send Kucino to TestFlight?
    python3 -B -m tools.app_release android-ready     does the upload key open?
    python3 -B -m tools.app_release apple-key         the App Store Connect key as a clean file
    python3 -B -m tools.app_release options <folder>  Xcode's export options for the profile and
                                                      certificate that tools.apple_signing put there

The keys arrive as environment variables from GitHub's encrypted secrets. Nothing here prints one.
Only the Python and the tools that come with GitHub's machines are used. Follows the owner's Vayad.
The setup is explained in docs/engineering/app-builds.md.
"""
import base64
import json
import os
import plistlib
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

BUNDLE = json.loads((Path(__file__).resolve().parents[1] / "apps/native/store.json").read_text())["id"]
# The provisioning profile of these builds. Other apps of the team have profiles with other names.
PROFILE = f"Kucino GitHub {BUNDLE}"
CONNECT = ("APP_STORE_CONNECT_ISSUER_ID", "APP_STORE_CONNECT_KEY_ID", "APP_STORE_CONNECT_PRIVATE_KEY")
CERTIFICATE_KEY = "APPLE_CERTIFICATE_KEY"
APPLE = (*CONNECT, CERTIFICATE_KEY)
ANDROID = ("ANDROID_UPLOAD_KEY", "ANDROID_UPLOAD_KEY_PASSWORD")
ALIAS = "upload"
GUIDE = "See docs/engineering/app-builds.md."
API = "https://api.appstoreconnect.apple.com/v1/"
TEAM = r"[A-Z0-9]{10}"
NUMBER = 32  # Bytes in each half of a P-256 signature.


class Refused(SystemExit):
    """Apple said no. The status tells why: 403 for a missing right, 409 when there is no place left."""

    def __init__(self, text, status):
        super().__init__(text)
        self.status = status


def line(edge, kind="PRIVATE KEY"):
    """The first or last line of a key file. tools/check-files.ts looks for whole ones in the repository."""
    return f"-----{edge} {kind}-----"


def output(**values):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as file:
        file.writelines(f"{name}={value}\n" for name, value in values.items())


def keys(names):
    """The keys, or None when a run that nobody started finds none. Someone pressing the button gets an error."""
    found = {name: os.environ.get(name, "").strip() for name in names}
    missing = [name for name, value in found.items() if not value]
    if not missing:
        return found
    text = f"Add {', '.join(missing)} to the app-stores environment in GitHub. {GUIDE}"
    if os.environ.get("GITHUB_EVENT_NAME") != "push":
        raise SystemExit(text)
    print(f"::notice title=No app was built::{text}")
    output(ready="false")
    return None


def private_key(pasted, name=CONNECT[2]):
    """A key pasted on a phone can lose its line breaks. This puts them back."""
    found = re.fullmatch(rf"\s*{line('BEGIN')}([A-Za-z0-9+/=\s]+){line('END')}\s*", pasted)
    if not found:
        raise SystemExit(f"{name} must hold the whole key file, with its BEGIN and END lines. {GUIDE}")
    body = "".join(found[1].split())
    return "\n".join([line("BEGIN"), *(body[at:at + 64] for at in range(0, len(body), 64)), line("END"), ""])


def token(apple, now):
    """A token for App Store Connect that lasts 10 minutes."""
    def pack(data):
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

    head = {"alg": "ES256", "kid": apple["APP_STORE_CONNECT_KEY_ID"], "typ": "JWT"}
    claims = {"iss": apple["APP_STORE_CONNECT_ISSUER_ID"], "iat": now, "exp": now + 600, "aud": "appstoreconnect-v1"}
    text = ".".join(pack(json.dumps(part).encode()) for part in (head, claims))
    with tempfile.NamedTemporaryFile() as unsigned:
        unsigned.write(text.encode())
        unsigned.flush()
        # The key goes in through a pipe, so it is never on disk here.
        done = subprocess.run(["openssl", "dgst", "-sha256", "-sign", "/dev/stdin", unsigned.name],
                              input=private_key(apple["APP_STORE_CONNECT_PRIVATE_KEY"]).encode(), capture_output=True)
    if done.returncode != 0:
        raise SystemExit(f"APP_STORE_CONNECT_PRIVATE_KEY is not a readable key. Copy the whole .p8 file again. {GUIDE}")
    # openssl writes 30 len 02 len <number> 02 len <number>. Apple wants the two numbers alone.
    der, start, numbers = done.stdout, 2, b""
    for _ in range(2):
        size = der[start + 1]
        numbers += der[start + 2:start + 2 + size].lstrip(b"\0").rjust(NUMBER, b"\0")
        start += 2 + size
    return f"{text}.{pack(numbers)}"


def details(error):
    """What Apple says is wrong, in its own words."""
    try:
        return " ".join(item["detail"] for item in json.load(error)["errors"])
    except (ValueError, KeyError, TypeError):
        return "Apple gave no reason."


def ask(path, bearer, body=None, method="GET"):
    request = urllib.request.Request(API + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                     headers={"Authorization": f"Bearer {bearer}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=30) as reply:
            return json.loads(reply.read() or b"{}")
    except urllib.error.HTTPError as error:
        said = details(error)
        error.close()
        reason = {
            401: "Apple did not accept the key. Check the Issuer ID, the Key ID and the .p8 file.",
            403: "Apple refused the key. It needs the Admin role, and the account may have an agreement to accept.",
            409: f"Apple refused to make {path.split('/')[0]}: {said}",
        }.get(error.code, f"App Store Connect answered {error.code}. Try again later.")
        raise Refused(f"{reason} {GUIDE}", error.code) from None
    except OSError:
        raise SystemExit("App Store Connect could not be reached. Try again later.") from None


def app_id(bearer):
    """Kucino's own entry under Identifiers. Apple's filters also find longer ids that start the same."""
    known = ask(f"bundleIds?filter[identifier]={BUNDLE}&limit=200", bearer)["data"]
    for item in known:
        if item["attributes"]["identifier"] == BUNDLE:
            return item
    raise SystemExit(f"Register {BUNDLE} under Identifiers at developer.apple.com first. {GUIDE}")


def capabilities(identity, bearer):
    """What the app asks for, against what is switched on under Identifiers."""
    found = ask(f"bundleIds/{identity}/bundleIdCapabilities?limit=200", bearer)["data"]
    on = {item["attributes"]["capabilityType"] for item in found}
    # Purchases need no entitlement, so the app can be signed and tried without this one.
    if "IN_APP_PURCHASE" not in on:
        print(f"::warning title=Purchases will not work::Switch on In-App Purchase for {BUNDLE} under Identifiers. {GUIDE}")
    if os.environ.get("IOS_ICLOUD") != "true":
        print("The iCloud copy is off (the variable IOS_ICLOUD is not true), so iCloud is not needed.")
    elif "ICLOUD" not in on:
        raise SystemExit(f"IOS_ICLOUD is true, but iCloud is not switched on for {BUNDLE} under Identifiers. {GUIDE}")


def iphone_ready():
    apple = keys(APPLE)
    if apple is None:
        return
    bearer = token(apple, int(time.time()))
    # Identifiers first: without one there, nobody can make the app under Apps either.
    known = app_id(bearer)
    team = known["attributes"].get("seedId") or ""
    if not re.fullmatch(TEAM, team):
        raise SystemExit(f"Apple gave no team for {BUNDLE}. {GUIDE}")
    apps = ask(f"apps?filter[bundleId]={BUNDLE}&fields[apps]=bundleId&limit=200", bearer)["data"]
    if BUNDLE not in [app["attributes"]["bundleId"] for app in apps]:
        raise SystemExit(f"App Store Connect has no app for {BUNDLE} yet. Create it under Apps first. {GUIDE}")
    capabilities(known["id"], bearer)
    output(ready="true", team=team)
    print("The key works, and App Store Connect has the app.")


def android_ready():
    android = keys(ANDROID)
    if android is None:
        return
    with tempfile.TemporaryDirectory() as folder:
        store = Path(folder, "upload.p12")
        try:
            store.write_bytes(base64.b64decode("".join(android[ANDROID[0]].split()), validate=True))
        except ValueError:
            raise SystemExit(f"ANDROID_UPLOAD_KEY is not complete. Copy all of ANDROID_UPLOAD_KEY.txt again. {GUIDE}") from None
        done = subprocess.run(["keytool", "-list", "-keystore", str(store), "-storetype", "PKCS12", "-alias", ALIAS,
                               "-storepass:env", ANDROID[1]],
                              env={**os.environ, ANDROID[1]: android[ANDROID[1]]}, capture_output=True)
    if done.returncode != 0:
        raise SystemExit("The Android upload key could not be opened. Check that the key and its password belong "
                         f"together. {GUIDE}")
    output(ready="true")
    print("The upload key opens.")


def export_options(team, folder):
    """Signs with exactly one certificate and one profile, and leaves the build number as it is."""
    fingerprint = (folder / "certificate").read_text(encoding="utf-8")
    if not re.fullmatch(TEAM, team) or not re.fullmatch(r"[0-9A-F]{40}", fingerprint):
        raise SystemExit("The team or the certificate is not what was expected.")
    return plistlib.dumps({
        "method": "app-store-connect", "destination": "export", "teamID": team, "uploadSymbols": True,
        "manageAppVersionAndBuildNumber": False, "signingStyle": "manual", "signingCertificate": fingerprint,
        "provisioningProfiles": {BUNDLE: PROFILE},
    })


def main(arguments):
    if arguments == ["iphone-ready"]:
        iphone_ready()
    elif arguments == ["android-ready"]:
        android_ready()
    elif arguments == ["apple-key"]:
        sys.stdout.write(private_key(os.environ.get(CONNECT[2], "")))
    elif len(arguments) == 2 and arguments[0] == "options":
        sys.stdout.buffer.write(export_options(os.environ.get("APPLE_TEAM_ID", ""), Path(arguments[1])))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
