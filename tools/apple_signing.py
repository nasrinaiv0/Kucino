"""Finds or makes the certificate and the profile that sign the iPhone app for the store.

    python3 -B -m tools.apple_signing certificate       find or make the certificate
    python3 -B -m tools.apple_signing prepare <folder>  also make the profile, and pack the key for the Mac

APPLE_CERTIFICATE_KEY is the private key of a store certificate. One certificate signs every app of an
Apple team, so the key the owner's Vayad uses fits here too, and the certificate made with it is reused.
Nothing here ever revokes a certificate, because other apps depend on them. Of the profiles only the one
named for these builds (app_release.PROFILE), of Kucino's own app id, is replaced.
Follows the owner's Vayad. The setup is explained in docs/engineering/app-builds.md.
"""
import base64
import os
import re
import secrets
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

from tools import app_release
from tools.app_release import BUNDLE, CERTIFICATE_KEY, GUIDE, PROFILE

STORE = "IOS_APP_STORE"
# Apple lists these as separate kinds, and both sign an iPhone app for the store. The newer kind comes first.
KINDS = {"DISTRIBUTION": "Apple Distribution", "IOS_DISTRIBUTION": "iOS Distribution"}
FULL = 409
# macOS cannot open the newer kind of file that openssl writes by itself.
PACKING = ("-certpbe", "PBE-SHA1-3DES", "-keypbe", "PBE-SHA1-3DES", "-macalg", "sha1")


def openssl(*arguments, given=b""):
    done = subprocess.run(["openssl", *arguments], input=given, capture_output=True)
    if done.returncode != 0:
        raise SystemExit(f"openssl {arguments[0]} failed. Check that {CERTIFICATE_KEY} holds the whole key. {GUIDE}")
    return done.stdout


def signing_key():
    pasted = os.environ[CERTIFICATE_KEY].strip()
    # An older key says RSA in its first line. It is read as it is, and only without a password.
    rsa = [app_release.line(edge, "RSA PRIVATE KEY") for edge in ("BEGIN", "END")]
    older = re.fullmatch(rf"{rsa[0]}([A-Za-z0-9+/=\s]+){rsa[1]}", pasted)
    if older:
        try:
            der = base64.b64decode("".join(older[1].split()), validate=True)
        except ValueError:
            raise SystemExit(f"Check that {CERTIFICATE_KEY} holds the whole RSA key. {GUIDE}") from None
        key = openssl("pkcs8", "-topk8", "-nocrypt", "-inform", "DER", "-passin", "pass:", given=der)
    else:
        key = app_release.private_key(pasted, CERTIFICATE_KEY).encode()
    if b"BEGIN PUBLIC KEY" not in openssl("rsa", "-pubout", given=key):
        raise SystemExit(f"{CERTIFICATE_KEY} must be an RSA key. {GUIDE}")
    return key


def request(key):
    """Asks for a certificate for this key. Apple replaces the name with the team's."""
    with tempfile.TemporaryDirectory() as folder:
        settings = Path(folder, "request.cnf")
        settings.write_text("[req]\ndistinguished_name = name\nprompt = no\n[name]\nCN = Kucino\n", encoding="utf-8")
        return openssl("req", "-new", "-sha256", "-key", "/dev/stdin", "-config", str(settings), given=key).decode()


def content(certificate):
    return openssl("x509", "-inform", "DER", given=base64.b64decode(certificate["attributes"]["certificateContent"]))


def valid_certificates(bearer):
    found = app_release.ask(f"certificates?filter[certificateType]={','.join(KINDS)}&limit=200", bearer)["data"]
    now = datetime.now(timezone.utc)
    return [item for item in found if datetime.fromisoformat(item["attributes"]["expirationDate"]) > now]


def summary(certificates):
    """How many the team has of each kind, and until when. The log is public, so nothing else is said."""
    lines = []
    for kind, name in KINDS.items():
        ends = sorted(item["attributes"]["expirationDate"][:10] for item in certificates
                      if item["attributes"]["certificateType"] == kind)
        lines.append(f"{name}: {len(ends)}, until {', '.join(ends)}" if ends else f"{name}: none")
    return "; ".join(lines)


def certificate(key, bearer):
    """The team's valid certificate for this key, or a new one of the first kind that still has a place."""
    public, existing = openssl("pkey", "-pubout", given=key), valid_certificates(bearer)
    for found in existing:
        if openssl("x509", "-noout", "-pubkey", given=content(found)) == public:
            print("The team already has a store certificate for this key. It is used again.")
            return found
    for kind, name in KINDS.items():
        try:
            made = app_release.ask("certificates", bearer, method="POST", body={"data": {
                "type": "certificates", "attributes": {"certificateType": kind, "csrContent": request(key)}}})["data"]
        except app_release.Refused as refused:
            # Apple also answers 409 to a request it cannot read. Only a full account is worth a second try.
            if refused.status != FULL or "already have a current" not in str(refused).lower():
                raise
            print(f"Apple has no place for another {name} certificate.")
            continue
        print(f"Apple made an {name} certificate for this key.")
        return made
    raise SystemExit("No certificate of the Apple team belongs to APPLE_CERTIFICATE_KEY, and there is no place for a "
                     f"new one. The team has {summary(existing)}. Use the key of one of these. {GUIDE}")


def profile(app_id, signer, bearer):
    """A fresh store profile, so it always matches what the app id allows today."""
    known = app_release.ask(f"bundleIds/{app_id}/profiles?fields[profiles]=name,profileType&limit=200", bearer)["data"]
    for old in known:
        if old["attributes"]["name"] == PROFILE and old["attributes"]["profileType"] == STORE:
            app_release.ask(f"profiles/{old['id']}", bearer, method="DELETE")
    made = app_release.ask("profiles", bearer, method="POST", body={"data": {
        "type": "profiles", "attributes": {"name": PROFILE, "profileType": STORE},
        "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": app_id}},
                          "certificates": {"data": [{"type": "certificates", "id": signer}]}}}})
    return base64.b64decode(made["data"]["attributes"]["profileContent"])


def pack(key, signer, folder):
    """Puts the key and its certificate in one file for the Mac's keychain."""
    password = folder / "password"
    password.write_text(secrets.token_hex(24), encoding="utf-8")
    openssl("pkcs12", "-export", "-out", str(folder / "distribution.p12"), "-passout", f"file:{password}",
            "-name", "Kucino store certificate", *PACKING, given=key + signer)


def main(arguments):
    if arguments != ["certificate"] and (len(arguments) != 2 or arguments[0] != "prepare"):
        raise SystemExit(__doc__)
    found = app_release.keys(app_release.APPLE)
    if found is None:
        raise SystemExit("There is nothing to sign with.")
    os.umask(0o077)
    key = signing_key()
    bearer = app_release.token(found, int(time.time()))
    app_id = app_release.app_id(bearer)["id"]
    signer = certificate(key, bearer)
    if arguments == ["certificate"]:
        return
    folder = Path(arguments[1])
    (folder / f"{BUNDLE}.mobileprovision").write_bytes(profile(app_id, signer["id"], bearer))
    signed = content(signer)
    fingerprint = openssl("x509", "-noout", "-fingerprint", "-sha1", given=signed).decode().partition("=")[2]
    (folder / "certificate").write_text(fingerprint.strip().replace(":", ""), encoding="utf-8")
    pack(key, signed, folder)


if __name__ == "__main__":
    main(sys.argv[1:])
