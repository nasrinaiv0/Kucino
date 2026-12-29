"""Runs the real testflight.sh, cut off from Apple. Only Apple's own tools are stand-ins."""
import plistlib
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from package import APP, CLOUD, CONNECT, ROOT, TEAM, Package, update

FILES = ("apps/native/store.json", "apps/native/ios/testflight.sh", "apps/native/ios/signing-keychain.sh",
         "apps/native/ios/check_ipa.py", "apps/native/ios/check_signing.py", "apps/native/ios/PrivacyInfo.xcprivacy",
         "tools/app_release.py")


class SignatureTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = folder.name

    def test_a_store_signature_passes_with_and_without_icloud(self):
        for cloud in (False, True):
            package = Package(Path(self.folder, str(cloud)), cloud)
            for mode, path in (("--profile", package.profile), ("--store", package.app)):
                done = package.check(mode, path)
                self.assertEqual(done.returncode, 0, done.stderr)
            # The variable and the package have to agree.
            other = package.check("--store", package.app, IOS_ICLOUD="" if cloud else "true")
            self.assertIn("iCloud", other.stderr)

    def test_anything_else_is_refused(self):
        def refused(words, change, **env):
            with tempfile.TemporaryDirectory() as folder:
                package = Package(folder)
                change(package)
                done = package.check("--store", package.app, **env)
                self.assertNotEqual(done.returncode, 0, words)
                self.assertIn(words, done.stderr)

        def rights(**changes):
            return lambda package: update(package.rights, **{name.replace("_", "-"): value for name, value in changes.items()})

        def allowed(**changes):
            def change(package):
                known = plistlib.loads(package.profile.read_bytes())["Entitlements"]
                update(package.profile, Entitlements={**known, **{name.replace("_", "-"): value for name, value in changes.items()}})
            return change
        refused("signature is broken", lambda package: (package.folder / "broken").touch())
        refused("debugging", rights(get_task_allow=True))
        refused("another team or another app", rights(application_identifier=f"{TEAM}.com.nasrinai.vayad"))
        refused("another app", allowed(application_identifier=f"{TEAM}.com.nasrinai.vayad"))
        refused("another app", allowed(application_identifier=f"{TEAM}.*"))
        refused("not one for the App Store", allowed(beta_reports_active=False))
        refused("not one for the App Store", lambda package: update(package.profile, ProvisionedDevices=["one"]))
        refused("expired", lambda package: update(package.profile, ExpirationDate=datetime(2020, 1, 1)))
        refused("another team", lambda package: None, APPLE_TEAM_ID="OTHER12345")
        refused("not a team", lambda package: None, APPLE_TEAM_ID="")
        refused("could not be read", lambda package: package.rights.write_text(""))
        refused("iCloud copy", lambda package: update(package.app / "Info.plist", KucinoCloud=True))
        refused("iCloud copy", rights(**{CLOUD.replace("-", "_"): f"{TEAM}.{APP}"}))


class UploadTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.package = Package(self.root)
        self.log = self.root / "calls"
        for path in FILES:
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / path, target)
        # tests/native/stores/test_apple_signing.py covers the real one. This only leaves its files.
        (self.root / "tools/apple_signing.py").write_text(f"""
import os, pathlib, shutil, sys
assert sys.argv[1] == "prepare" and os.environ["APPLE_CERTIFICATE_KEY"] == "MADE-UP-KEY"
folder = pathlib.Path(sys.argv[2])
shutil.copy({str(self.package.profile)!r}, folder / "{APP}.mobileprovision")
(folder / "certificate").write_text("AB" * 20)
(folder / "password").write_text("x")
(folder / "distribution.p12").write_text("x")
""")
        self.package.tool("shasum", 'shift 2; sha256sum "$@"')
        self.package.tool("plutil", "cat > /dev/null; echo MADE-UP")
        self.package.tool("security", f"""
case "$1" in
  cms) cat "$4" ;;
  list-keychains) if [[ $# -eq 3 ]]; then echo '    "/login.keychain-db"'; fi ;;
  delete-keychain) echo deleted >> "$RUNNER_TEMP/calls" ;;
esac""")
        self.package.tool("xcodebuild", """
[[ $1 == -exportArchive && -z ${APP_STORE_CONNECT_PRIVATE_KEY:-}${APPLE_CERTIFICATE_KEY:-} ]]
[[ "$*" != *allowProvisioningUpdates* ]]
[[ -f "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles/MADE-UP.mobileprovision" ]]
echo export >> "$RUNNER_TEMP/calls"
while [[ $1 != -exportPath ]]; do shift; done
mkdir -p "$2"
cp "$RUNNER_TEMP/device.ipa" "$2/Kucino.ipa"
""")
        self.package.tool("xcrun", """
[[ $1 == altool && $3 == -f && -f $4 && $5 == -t && $6 == ios ]]
[[ $7 == --apiKey && $8 == "$APP_STORE_CONNECT_KEY_ID" && $9 == --apiIssuer && ${10} == "$APP_STORE_CONNECT_ISSUER_ID" ]]
[[ -s "$API_PRIVATE_KEYS_DIR/AuthKey_$8.p8" && -z ${APP_STORE_CONNECT_PRIVATE_KEY:-} ]]
echo "$2 $(sha256sum < "$4")" >> "$RUNNER_TEMP/calls"
if [[ $2 == --validate-app ]]; then
  case $MODE in
    denied) exit 2 ;;
    changed) echo different >> "$4" ;;
  esac
fi
""")

    def attempt(self, mode="ok", **changes):
        self.package.ipa(self.root / "device.ipa")
        env = {**self.package.env, **CONNECT, "APPLE_CERTIFICATE_KEY": "MADE-UP-KEY", "MODE": mode, **changes}
        done = subprocess.run(["bash", str(self.root / "apps/native/ios/testflight.sh")], cwd=self.root, env=env,
                              capture_output=True, text=True)
        self.assertNotRegex(done.stdout + done.stderr, "PRIVATE KEY|MADE-UP-KEY")
        self.assertEqual(list(self.root.glob("testflight.*")), [], "Keys are removed, also after a failure")
        self.assertEqual(list(self.root.glob("home/Library/**/*.mobileprovision")), [])
        calls = [line for line in self.log.read_text().splitlines() if line != "deleted"] if self.log.exists() else []
        self.log.unlink(missing_ok=True)
        return done, calls

    def test_the_same_ipa_is_checked_validated_and_uploaded(self):
        done, calls = self.attempt()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual([call.split()[0] for call in calls], ["export", "--validate-app", "--upload-app"])
        self.assertEqual(calls[1].split()[1], calls[2].split()[1])
        self.assertIn(calls[2].split()[1], done.stdout)

    def test_a_refusal_or_a_changed_file_is_never_uploaded(self):
        for reason in ("denied", "changed"):
            done, calls = self.attempt(reason)
            self.assertNotEqual(done.returncode, 0)
            self.assertEqual([call.split()[0] for call in calls], ["export", "--validate-app"])

    def test_a_wrong_package_never_reaches_apple(self):
        done, calls = self.attempt(IOS_BUILD="108.1")
        self.assertIn("CFBundleVersion", done.stdout)
        self.assertEqual((done.returncode != 0, calls), (True, ["export"]))
        update(self.package.rights, **{"get-task-allow": True})
        done, calls = self.attempt()
        self.assertEqual((done.returncode != 0, calls), (True, ["export"]))

    def test_a_wrong_profile_or_key_id_stops_before_the_export(self):
        for change in ({"APPLE_TEAM_ID": "OTHER12345"}, {"IOS_ICLOUD": "true"}, {"APP_STORE_CONNECT_KEY_ID": "../other"}):
            done, calls = self.attempt(**change)
            self.assertEqual((done.returncode != 0, calls), (True, []), change)


if __name__ == "__main__":
    unittest.main()
