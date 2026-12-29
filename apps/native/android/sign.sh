#!/usr/bin/env bash
# Signs a bundle with Kucino's upload key: sign.sh <unsigned.aab> <signed.aab>
# Needs ANDROID_UPLOAD_KEY, the key file as Base64 text, and ANDROID_UPLOAD_KEY_PASSWORD. make-upload-key.sh
# makes both. The key in the file is named `upload`, and one password opens the file and the key.
set -euo pipefail
umask 077
for name in ANDROID_UPLOAD_KEY ANDROID_UPLOAD_KEY_PASSWORD; do
    if [[ -z ${!name:-} ]]; then
        echo "$name is not set, so the bundle cannot be signed." >&2
        exit 1
    fi
done
secret=$(mktemp -d "${RUNNER_TEMP:-/tmp}/sign.XXXXXX")
trap 'rm -rf -- "$secret"' EXIT
# A pasted password can end with a line break.
ANDROID_UPLOAD_KEY_PASSWORD=${ANDROID_UPLOAD_KEY_PASSWORD//[$'\r\n']/}
export ANDROID_UPLOAD_KEY_PASSWORD
printf %s "$ANDROID_UPLOAD_KEY" | tr -d '[:space:]' | base64 -d > "$secret/upload.p12"
# The password goes by name, so no list of running programs shows it.
jarsigner -keystore "$secret/upload.p12" -storetype PKCS12 -storepass:env ANDROID_UPLOAD_KEY_PASSWORD \
    -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "$secret/signed.aab" "$1" upload > /dev/null || {
    echo "The bundle could not be signed: check that the key and its password belong together." >&2
    exit 1
}
checked=$(jarsigner -verify "$secret/signed.aab")
grep -q "^jar verified" <<< "$checked" || { echo "The signature could not be checked." >&2; exit 1; }
install -m 644 "$secret/signed.aab" "$2"
sha256sum "$2"
