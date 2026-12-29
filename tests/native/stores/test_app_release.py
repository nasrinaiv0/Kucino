"""The keys of both stores. The keys are made here, and neither Apple nor Google is asked anything."""
import base64
import contextlib
import io
import json
import os
import plistlib
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import zipfile
from pathlib import Path
from unittest import mock

from package import APP, CONNECT, ROOT, TEAM
from tools import app_release

PEM = CONNECT["APP_STORE_CONNECT_PRIVATE_KEY"]
APPLE = {**CONNECT, "APPLE_CERTIFICATE_KEY": "only its presence is looked at here"}


def unpad(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def der(raw):
    """The two numbers of a raw signature, written the way openssl reads them."""
    parts = b""
    for half in (raw[:32], raw[32:]):
        number = half.lstrip(b"\0")
        number = b"\0" + number if number[0] & 0x80 else number
        parts += bytes((2, len(number))) + number
    return bytes((0x30, len(parts))) + parts


class AppleKeyTests(unittest.TestCase):
    def test_apple_can_check_the_signed_token(self):
        for _ in range(20):  # Some signatures have shorter numbers inside.
            head, body, signature = app_release.token(CONNECT, 1_800_000_000).split(".")
            self.assertEqual(json.loads(unpad(head)), {"alg": "ES256", "kid": "ABCDE12345", "typ": "JWT"})
            claims = json.loads(unpad(body))
            self.assertEqual((claims["iss"], claims["aud"]), (CONNECT["APP_STORE_CONNECT_ISSUER_ID"], "appstoreconnect-v1"))
            self.assertLessEqual(claims["exp"] - claims["iat"], 1200)
            raw = unpad(signature)
            self.assertEqual(len(raw), 64)
            with tempfile.TemporaryDirectory() as folder:
                key, proof = Path(folder, "key"), Path(folder, "signature")
                key.write_text(PEM)
                proof.write_bytes(der(raw))
                subprocess.run(["openssl", "dgst", "-sha256", "-prverify", str(key), "-signature", str(proof)],
                               input=f"{head}.{body}".encode(), check=True, capture_output=True)

    def test_a_key_that_lost_its_line_breaks_still_works(self):
        for pasted in (PEM.replace("\n", " "), PEM.replace("\n", ""), "\n  " + PEM.replace("\n", "\r\n") + "\n"):
            self.assertEqual(app_release.private_key(pasted), PEM)
        with self.assertRaises(SystemExit) as wrong:
            app_release.private_key("SECRET-VALUE")
        self.assertNotIn("SECRET-VALUE", str(wrong.exception))


class ReadyTests(unittest.TestCase):
    ID = {"data": [{"id": "9", "attributes": {"identifier": APP + ".other", "seedId": "WRONG00000"}},
                   {"id": "1", "attributes": {"identifier": APP, "seedId": TEAM}}]}
    APPS = {"data": [{"attributes": {"bundleId": APP}}]}

    @staticmethod
    def on(*names):
        return {"data": [{"attributes": {"capabilityType": name}} for name in names]}

    def ready(self, command, env, answers=(), event="workflow_dispatch"):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder, "output")
            output.touch()
            clean = dict.fromkeys((*app_release.APPLE, *app_release.ANDROID, "IOS_ICLOUD"), "")
            self.asked = mock.Mock(side_effect=list(answers))
            with mock.patch.dict(os.environ, {**clean, **env, "GITHUB_OUTPUT": str(output), "GITHUB_EVENT_NAME": event}), \
                    mock.patch.object(app_release, "ask", self.asked), \
                    contextlib.redirect_stdout(io.StringIO()) as said:
                try:
                    command()
                    error = None
                except SystemExit as stop:
                    error = str(stop)
            for value in env.values():
                if len(value) > 10:
                    self.assertNotIn(value, said.getvalue() + str(error))
            return output.read_text(), error, said.getvalue()

    def test_working_keys_give_the_team_of_this_app_only(self):
        output, error, said = self.ready(app_release.iphone_ready, APPLE, [self.ID, self.APPS, self.on("IN_APP_PURCHASE")])
        self.assertIsNone(error)
        self.assertEqual(output, f"ready=true\nteam={TEAM}\n")
        self.assertNotIn("::warning", said)
        self.assertIn("bundleIds/1/bundleIdCapabilities", self.asked.call_args.args[0])

    def test_a_missing_capability_is_said_plainly(self):
        output, error, said = self.ready(app_release.iphone_ready, APPLE, [self.ID, self.APPS, self.on()])
        self.assertIsNone(error)
        self.assertIn("ready=true", output)
        self.assertIn("::warning title=Purchases will not work::Switch on In-App Purchase", said)
        # The app may not offer what it is not allowed: no Mac is taken then.
        wanted = {**APPLE, "IOS_ICLOUD": "true"}
        output, error, _ = self.ready(app_release.iphone_ready, wanted, [self.ID, self.APPS, self.on("IN_APP_PURCHASE")])
        self.assertEqual(output, "")
        self.assertIn("iCloud is not switched on", error)
        output, error, _ = self.ready(app_release.iphone_ready, wanted, [self.ID, self.APPS, self.on("IN_APP_PURCHASE", "ICLOUD")])
        self.assertEqual((error, output), (None, f"ready=true\nteam={TEAM}\n"))

    def test_a_merge_before_the_keys_exist_ends_well_and_a_button_press_does_not(self):
        for command, names in ((app_release.iphone_ready, app_release.APPLE), (app_release.android_ready, app_release.ANDROID)):
            output, error, said = self.ready(command, {}, event="push")
            self.assertEqual((output, error), ("ready=false\n", None))
            self.assertIn("::notice", said)
            pressed = self.ready(command, {})
            self.assertEqual(pressed[0], "")
            for name in names:
                self.assertIn(name, said)
                self.assertIn(name, pressed[1])
            self.asked.assert_not_called()

    def test_one_missing_value_is_named_alone(self):
        for name in app_release.APPLE:
            _, error, _ = self.ready(app_release.iphone_ready, {**APPLE, name: " "})
            self.assertEqual([other for other in app_release.APPLE if other in error], [name])

    def test_an_app_nobody_made_yet_is_explained(self):
        self.assertIn("Identifiers", self.ready(app_release.iphone_ready, APPLE, [{"data": []}])[1])
        # Apple also returns apps whose id only starts the same.
        other = {"data": [{"attributes": {"bundleId": APP + ".other"}}]}
        self.assertIn("Create it under Apps", self.ready(app_release.iphone_ready, APPLE, [self.ID, other])[1])

    def test_a_refused_key_is_explained_without_showing_it(self):
        for code, words in ((401, "did not accept"), (403, "Admin"), (500, "500")):
            refused = urllib.error.HTTPError("https://api.appstoreconnect.apple.com", code, "no", {}, io.BytesIO(b"{}"))
            with mock.patch.object(app_release.urllib.request, "urlopen", side_effect=refused), \
                    self.assertRaises(SystemExit) as stop:
                app_release.ask("apps", "TOKEN-VALUE")
            self.assertIn(words, str(stop.exception))
            self.assertNotIn("TOKEN-VALUE", str(stop.exception))
            self.assertEqual(stop.exception.status, code)

    @unittest.skipUnless(shutil.which("keytool") and shutil.which("jarsigner"), "Needs Java")
    def test_the_upload_key_is_made_checked_and_signs_the_bundle(self):
        script = str(ROOT / "apps/native/android/make-upload-key.sh")
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder, "key")
            made = subprocess.run(["bash", script, str(home)], check=True, capture_output=True, text=True)
            keys = {name: (home / f"{name}.txt").read_text().strip() for name in app_release.ANDROID}
            password = keys["ANDROID_UPLOAD_KEY_PASSWORD"]
            self.assertGreaterEqual(len(password), 32)
            self.assertNotIn(password, made.stdout + made.stderr)
            for file in home.iterdir():
                self.assertEqual(file.stat().st_mode & 0o077, 0, file.name)
            again = subprocess.run(["bash", script, str(home)], capture_output=True, text=True)
            self.assertNotEqual(again.returncode, 0, "An existing key is never replaced")
            self.assertEqual((home / "ANDROID_UPLOAD_KEY.txt").read_text().strip(), keys["ANDROID_UPLOAD_KEY"])

            self.assertEqual(self.ready(app_release.android_ready, keys)[:2], ("ready=true\n", None))
            _, error, _ = self.ready(app_release.android_ready, {**keys, "ANDROID_UPLOAD_KEY_PASSWORD": "wrong-password"})
            self.assertIn("could not be opened", error)
            _, error, _ = self.ready(app_release.android_ready, {**keys, "ANDROID_UPLOAD_KEY": keys["ANDROID_UPLOAD_KEY"][:-3]})
            self.assertIn("not complete", error)

            bundle, signed = Path(folder, "in.aab"), Path(folder, "Kucino.aab")
            with zipfile.ZipFile(bundle, "w") as archive:
                archive.writestr("base/manifest/AndroidManifest.xml", "x")
            sign = ["bash", str(ROOT / "apps/native/android/sign.sh"), str(bundle), str(signed)]
            # Copying a whole file on a phone also copies the line break at its end.
            pasted = {name: value + "\n" for name, value in keys.items()}
            done = subprocess.run(sign, check=True, capture_output=True, text=True,
                                  env={**os.environ, **pasted, "RUNNER_TEMP": folder})
            self.assertNotIn(password, done.stdout + done.stderr)
            with zipfile.ZipFile(signed) as archive:
                self.assertTrue({"META-INF/UPLOAD.SF", "META-INF/UPLOAD.RSA"} <= set(archive.namelist()))
            self.assertEqual(list(Path(folder).glob("sign.*")), [], "The key leaves the machine's disk")
            signed.unlink()
            wrong = subprocess.run(sign, capture_output=True, env={**os.environ, **keys, "RUNNER_TEMP": folder,
                                                                   "ANDROID_UPLOAD_KEY_PASSWORD": "wrong"})
            self.assertNotEqual(wrong.returncode, 0)
            self.assertFalse(signed.exists())


class ExportTests(unittest.TestCase):
    def test_xcode_is_given_one_certificate_and_one_profile(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "certificate").write_text("AB" * 20)
            options = plistlib.loads(app_release.export_options(TEAM, Path(folder)))
            self.assertEqual(options, {
                "method": "app-store-connect", "destination": "export", "teamID": TEAM, "uploadSymbols": True,
                "manageAppVersionAndBuildNumber": False, "signingStyle": "manual", "signingCertificate": "AB" * 20,
                "provisioningProfiles": {APP: f"Kucino GitHub {APP}"}})
            for team in ("", "team", TEAM + "1"):
                with self.assertRaises(SystemExit):
                    app_release.export_options(team, Path(folder))


if __name__ == "__main__":
    unittest.main()
