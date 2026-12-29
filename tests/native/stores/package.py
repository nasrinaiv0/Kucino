"""A tiny signed app, and stand-ins for Apple's tools. No account, key or real signature."""
import os
import plistlib
import subprocess
import sys
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from apps.native.ios import store_plist  # noqa: E402

APP = "com.nasrinai.kucino"
TEAM = "TEAM123456"
BUILD = "107.1"
CLOUD = "com.apple.developer.ubiquity-kvstore-identifier"


def made(*command, given=b""):
    return subprocess.run(command, input=given, check=True, capture_output=True).stdout


def rsa_key():
    return made("openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048").decode()


CONNECT = {
    "APP_STORE_CONNECT_ISSUER_ID": "00000000-0000-4000-8000-000000000000",
    "APP_STORE_CONNECT_KEY_ID": "ABCDE12345",
    "APP_STORE_CONNECT_PRIVATE_KEY":
        made("openssl", "genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256").decode(),
}


def update(file, **changes):
    file.write_bytes(plistlib.dumps({**plistlib.loads(file.read_bytes()), **changes}))


class Package:
    """Everything is a plain plist here. The stand-ins hand it over as Apple's tools would."""

    def __init__(self, root, cloud=False):
        self.folder = Path(root)
        self.app = self.folder / "Payload/Kucino.app"
        (self.app / "_CodeSignature").mkdir(parents=True)
        info = store_plist.store_info(BUILD, cloud)
        info.update({"CFBundleIdentifier": APP, "CFBundleExecutable": "Kucino", "UIDeviceFamily": [1, 2],
                     "DTXcode": "2720", "DTPlatformVersion": "27.2",
                     "CFBundleIcons": {"CFBundlePrimaryIcon": {"CFBundleIconName": "AppIcon"}}})
        (self.app / "Info.plist").write_bytes(plistlib.dumps(info))
        ios = ROOT / "apps/native/ios"
        (self.app / "PrivacyInfo.xcprivacy").write_bytes((ios / "PrivacyInfo.xcprivacy").read_bytes())
        for name in ("Kucino", "Assets.car", "Network.json", "sources.txt", "_CodeSignature/CodeResources"):
            (self.app / name).write_text("x")
        rights = {"application-identifier": f"{TEAM}.{APP}", "com.apple.developer.team-identifier": TEAM,
                  "get-task-allow": False, "beta-reports-active": True}
        if cloud:
            rights[CLOUD] = f"{TEAM}.{APP}"
        self.rights = self.folder / "rights.plist"
        self.rights.write_bytes(plistlib.dumps(rights))
        allowed = {**rights, **({CLOUD: f"{TEAM}.*"} if cloud else {})}
        self.profile = self.app / "embedded.mobileprovision"
        self.profile.write_bytes(plistlib.dumps({
            "TeamIdentifier": [TEAM], "ApplicationIdentifierPrefix": [TEAM], "Platform": ["iOS"], "UUID": "MADE-UP",
            "ExpirationDate": (datetime.now(timezone.utc) + timedelta(days=10)).replace(tzinfo=None),
            "Entitlements": allowed}))
        self.env = {"PATH": f"{self.folder}/bin:{os.environ['PATH']}", "HOME": str(self.folder / "home"),
                    "APPLE_TEAM_ID": TEAM, "IOS_BUILD": BUILD, "IOS_ICLOUD": "true" if cloud else "",
                    "RUNNER_TEMP": str(self.folder)}
        self.tool("codesign", 'if [[ $1 == --verify ]]; then [[ ! -f "$RUNNER_TEMP/broken" ]]; exit; fi\n'
                              'cat "$RUNNER_TEMP/rights.plist"')
        self.tool("security", 'if [[ "$1 $2 $3" == "cms -D -i" ]]; then cat "$4"; fi')

    def tool(self, name, body):
        file = self.folder / "bin" / name
        file.parent.mkdir(exist_ok=True)
        file.write_text("#!/usr/bin/env bash\nset -eu\n" + body + "\n")
        file.chmod(0o700)

    def ipa(self, file):
        with zipfile.ZipFile(file, "w") as package:
            for path in sorted(self.app.rglob("*")):
                if path.is_file():
                    package.write(path, path.relative_to(self.folder))

    def check(self, mode, path, **changes):
        return subprocess.run([sys.executable, "-B", str(ROOT / "apps/native/ios/check_signing.py"), mode, str(path)],
                              capture_output=True, text=True, env={**self.env, **changes})
