"""The certificate and the profile. A stand-in for Apple issues real certificates. Apple is never asked."""
import base64
import contextlib
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from package import APP, CONNECT, made, rsa_key
from tools import app_release, apple_signing

KEY, OTHER = rsa_key(), rsa_key()
LATER = "2099-01-01T00:00:00.000+00:00"
OURS = f"Kucino GitHub {APP}"


class Apple:
    """Answers like App Store Connect and remembers every change it was asked for."""

    def __init__(self, folder):
        self.folder, self.certificates, self.profiles, self.changes = Path(folder), [], [], []
        self.ids, self.full = [APP], set()
        self.authority = self.folder / "authority"
        self.authority.write_text(rsa_key())

    def issue(self, request, expires=LATER, kind="DISTRIBUTION"):
        file, public = self.folder / "request", self.folder / "public"
        file.write_text(request)
        public.write_bytes(made("openssl", "req", "-in", str(file), "-noout", "-pubkey"))
        issued = made("openssl", "x509", "-new", "-subj", "/CN=Apple Distribution: Practice", "-force_pubkey", str(public),
                      "-signkey", str(self.authority), "-days", "365", "-outform", "DER")
        self.certificates.append({"id": f"CERT{len(self.certificates)}", "attributes": {
            "certificateContent": base64.b64encode(issued).decode(), "expirationDate": expires, "certificateType": kind}})
        return self.certificates[-1]

    def ask(self, path, bearer, body=None, method="GET"):
        if method != "GET":
            self.changes.append((method, path.split("/")[0]))
        if method == "DELETE":
            kind, identity = path.split("/")
            assert kind == "profiles", "A certificate is never revoked"
            self.profiles = [item for item in self.profiles if item["id"] != identity]
            return {}
        if method == "POST":
            data = body["data"]
            if path == "certificates":
                kind = data["attributes"]["certificateType"]
                if kind in self.full:
                    raise app_release.Refused("Apple refused to make certificates: You already have a current "
                                              "Distribution certificate.", 409)
                return {"data": self.issue(data["attributes"]["csrContent"], kind=kind)}
            assert data["attributes"]["name"] not in [item["attributes"]["name"] for item in self.profiles], "a second one"
            self.profiles.append({"id": f"PROFILE{len(self.changes)}", "links": data["relationships"], "attributes": {
                **data["attributes"], "profileContent": base64.b64encode(b"a profile").decode()}})
            return {"data": self.profiles[-1]}
        if path.startswith("certificates?"):
            kinds = path.split("filter[certificateType]=")[1].split("&")[0].split(",")
            return {"data": [item for item in self.certificates if item["attributes"]["certificateType"] in kinds]}
        if path.startswith("bundleIds/"):
            app = path.split("/")[1]
            return {"data": [item for item in self.profiles if item["links"]["bundleId"]["data"]["id"] == app]}
        assert path.startswith("bundleIds?"), path
        return {"data": [{"id": f"ID-{name}", "attributes": {"identifier": name}} for name in self.ids]}


class SigningTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.addCleanup(os.umask, os.umask(0o022))
        self.folder = Path(folder.name)
        self.apple = Apple(folder.name)

    def run_tool(self, *arguments, key=KEY):
        keys = {**CONNECT, "APPLE_CERTIFICATE_KEY": key, "GITHUB_EVENT_NAME": "push"}
        with mock.patch.dict(os.environ, keys), mock.patch.object(app_release, "ask", self.apple.ask), \
                contextlib.redirect_stdout(io.StringIO()) as said:
            apple_signing.main(list(arguments))
        self.assertNotIn("PRIVATE KEY", said.getvalue())
        return said.getvalue()

    def prepare(self, **options):
        signing = self.folder / f"signing{len(list(self.folder.glob('signing*')))}"
        signing.mkdir()
        self.run_tool("prepare", str(signing), **options)
        return signing

    def others(self, *kinds, key=OTHER, expires="2027-03-01T00:00:00.000+00:00"):
        file = self.folder / "other"
        file.write_text(key)
        for kind in kinds:
            self.apple.issue(made("openssl", "req", "-new", "-key", str(file), "-subj", "/CN=x").decode(), expires, kind)

    def test_the_certificate_of_the_owners_other_app_is_used_again(self):
        # The owner enters the key Vayad signs with. The account is full, and nothing has to be made.
        self.others("DISTRIBUTION")
        self.others("IOS_DISTRIBUTION", key=KEY)
        self.apple.full = {"DISTRIBUTION", "IOS_DISTRIBUTION"}
        self.assertIn("used again", self.run_tool("certificate"))
        self.assertEqual(self.apple.changes, [])
        self.prepare()
        self.assertEqual(self.apple.changes, [("POST", "profiles")])
        self.assertEqual(self.apple.profiles[0]["links"]["certificates"]["data"], [{"type": "certificates", "id": "CERT1"}])

    def test_the_certificate_is_made_once_and_then_reused(self):
        self.run_tool("certificate")
        self.assertEqual(self.apple.changes, [("POST", "certificates")])
        self.run_tool("certificate", key=KEY.replace("\n", " "))
        self.prepare()
        self.assertEqual(self.apple.changes.count(("POST", "certificates")), 1)

    def test_another_certificate_and_an_expired_one_are_left_alone(self):
        self.others("DISTRIBUTION")
        self.others("DISTRIBUTION", key=KEY, expires="2020-01-01T00:00:00.000+00:00")
        self.run_tool("certificate")
        self.assertEqual(self.apple.changes, [("POST", "certificates")])
        self.assertEqual(len(self.apple.certificates), 3)

    def test_when_the_first_kind_is_full_the_second_is_made(self):
        self.apple.full.add("DISTRIBUTION")
        self.assertIn("iOS Distribution", self.run_tool("certificate"))
        self.assertEqual(self.apple.certificates[-1]["attributes"]["certificateType"], "IOS_DISTRIBUTION")

    def test_a_full_account_is_explained_with_what_it_holds(self):
        self.others("DISTRIBUTION", "IOS_DISTRIBUTION")
        self.apple.full = {"DISTRIBUTION", "IOS_DISTRIBUTION"}
        with self.assertRaises(SystemExit) as stop:
            self.run_tool("certificate")
        self.assertIn("Apple Distribution: 1, until 2027-03-01; iOS Distribution: 1, until 2027-03-01", str(stop.exception))
        self.assertEqual(len(self.apple.certificates), 2)

    def test_another_refusal_is_not_hidden_by_a_second_try(self):
        ask = self.apple.ask

        def decline(path, *rest, **more):
            if path == "certificates":
                self.apple.changes.append("tried")
                raise app_release.Refused("Apple could not read the request.", 409)
            return ask(path, *rest, **more)
        with mock.patch.object(self.apple, "ask", decline), self.assertRaisesRegex(SystemExit, "could not read"):
            self.run_tool("certificate")
        self.assertEqual(self.apple.changes, ["tried"])

    def test_only_our_own_store_profile_is_ever_replaced(self):
        def profile(name, app=f"ID-{APP}", kind="IOS_APP_STORE"):
            return {"id": f"{name} {app} {kind}", "links": {"bundleId": {"data": {"id": app}}},
                    "attributes": {"name": name, "profileType": kind}}
        others = [profile("Vayad GitHub com.nasrinai.vayad", "ID-another.app"), profile("Kucino Store"),
                  profile(OURS + ".other"), profile("Kucino Test", kind="IOS_APP_ADHOC")]
        self.apple.profiles = list(others)
        self.prepare()
        self.prepare()  # The next build replaces its own.
        self.assertEqual(self.apple.profiles[:-1], others)
        self.assertEqual(self.apple.profiles[-1]["attributes"]["name"], OURS)
        self.assertEqual(self.apple.changes.count(("DELETE", "profiles")), 1)
        # A name that is taken elsewhere is a failed request. It is no reason to delete that profile.
        for taken in (profile(OURS, "ID-another.app"), profile(OURS, kind="IOS_APP_ADHOC")):
            self.apple.profiles, self.apple.changes = [taken], []
            with self.assertRaisesRegex(AssertionError, "a second one"):
                self.prepare()
            self.assertNotIn(("DELETE", "profiles"), self.apple.changes)

    def test_the_packed_key_opens_and_belongs_to_the_certificate(self):
        signing = self.prepare()
        self.assertEqual({file.name for file in signing.iterdir()},
                         {"certificate", "distribution.p12", "password", f"{APP}.mobileprovision"})
        for file in signing.iterdir():
            self.assertEqual(file.stat().st_mode & 0o077, 0, file.name)
        key = made("openssl", "pkcs12", "-in", str(signing / "distribution.p12"), "-passin", f"file:{signing / 'password'}",
                   "-nodes", "-nocerts", "-legacy")
        self.assertEqual(made("openssl", "pkey", "-pubout", given=key), made("openssl", "pkey", "-pubout", given=KEY.encode()))
        issued = base64.b64decode(self.apple.certificates[0]["attributes"]["certificateContent"])
        printed = made("openssl", "x509", "-inform", "DER", "-noout", "-fingerprint", "-sha1", given=issued).decode()
        self.assertEqual((signing / "certificate").read_text(), printed.split("=")[1].strip().replace(":", ""))

    def test_an_older_kind_of_key_file_is_read_too(self):
        self.run_tool("certificate")
        old = made("openssl", "rsa", "-traditional", given=KEY.encode()).decode()
        self.assertIn("BEGIN RSA", old)
        self.apple.changes.clear()
        self.run_tool("certificate", key=old.replace("\n", " "))
        self.assertEqual(self.apple.changes, [])

    def test_a_wrong_key_and_an_unknown_app_change_nothing(self):
        for wrong in ("SECRET-VALUE", CONNECT["APP_STORE_CONNECT_PRIVATE_KEY"]):
            with self.assertRaises(SystemExit) as stop:
                self.run_tool("certificate", key=wrong)
            self.assertIn("APPLE_CERTIFICATE_KEY", str(stop.exception))
            self.assertNotIn("SECRET-VALUE", str(stop.exception))
        self.apple.ids = [APP + ".other"]
        for arguments in (["certificate"], ["prepare", str(self.folder)]):
            with self.assertRaisesRegex(SystemExit, "Register com.nasrinai.kucino"):
                self.run_tool(*arguments)
        self.assertEqual(self.apple.changes, [])


if __name__ == "__main__":
    unittest.main()
