#!/usr/bin/env bash
# Practises signing on a Mac with a certificate made up here. No Apple account or key is used, and
# nothing is uploaded: try-signing.sh <Kucino.app>. Runs in Native build, after archive.sh.
# Follows the owner's Vayad.
set -euo pipefail
app=$(cd -- "$1" && pwd)
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.."
scratch=$(mktemp -d "${RUNNER_TEMP:-/tmp}/practice.XXXXXX")
trap 'security delete-keychain "$scratch/signing.keychain-db" 2> /dev/null || true; rm -rf -- "$scratch"' EXIT
umask 077
openssl version
python3 -B - "$scratch" <<'PYTHON'
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, ".")
from tools import app_release, apple_signing


def openssl(*arguments):
    return subprocess.run(["openssl", *arguments], check=True, capture_output=True).stdout


folder = Path(sys.argv[1])
key = openssl("genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048")
point = openssl("genpkey", "-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256")
app_release.token(dict(zip(app_release.CONNECT, ("PRACTICE", "PRACTICE", point.decode()))), 0)
(folder / "key.pem").write_bytes(key)
(folder / "request.pem").write_text(apple_signing.request(key))
(folder / "use.cnf").write_text("keyUsage = critical, digitalSignature\nextendedKeyUsage = critical, codeSigning\n")
certificate = openssl("x509", "-req", "-in", str(folder / "request.pem"), "-signkey", str(folder / "key.pem"),
                      "-days", "2", "-extfile", str(folder / "use.cnf"))
apple_signing.pack(key, certificate, folder)
PYTHON
bash apps/native/ios/signing-keychain.sh "$scratch"
cp -R "$app" "$scratch/Kucino.app"
codesign --force --sign Kucino --keychain "$scratch/signing.keychain-db" --timestamp=none "$scratch/Kucino.app"
codesign --verify --strict "$scratch/Kucino.app"
codesign --display --verbose=2 "$scratch/Kucino.app" 2>&1 | grep -x 'Authority=Kucino'
# Apple's store certificates are only trusted together with this one, which GitHub's Macs should already have.
security find-certificate -a -c "Apple Worldwide Developer Relations Certification Authority" -p |
    awk '/BEGIN/ { file = sprintf("%s/apple%d.pem", folder, ++count) } { print > file }' folder="$scratch"
for file in "$scratch"/apple*.pem; do openssl x509 -in "$file" -noout -subject -enddate; done | tee "$scratch/apple.txt"
grep -q 'OU *= *G3' "$scratch/apple.txt"
echo "Signing works on this Mac."
# tools/app_release.py names the certificate by its fingerprint, so Xcode has to accept one.
xcodebuild -help > "$scratch/help.txt" 2>&1
grep -A 4 'signingCertificate : ' "$scratch/help.txt" | grep 'SHA-1'
# This Xcode has to bring Apple's upload commands. Nothing is validated or uploaded here.
xcrun --find altool
xcrun altool --help > "$scratch/altool.txt" 2>&1
for option in --validate-app --upload-app --apiKey --apiIssuer; do
    grep -Fq -- "$option" "$scratch/altool.txt" || { echo "altool is missing $option" >&2; exit 1; }
done
echo "Apple's upload commands are there."
