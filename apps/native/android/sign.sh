#!/bin/sh
# Signs a bundle with the owner's upload key: sign.sh <unsigned.aab> <signed.aab>
# Needs ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD.
set -eu
umask 077
for name in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
    eval "value=\${$name:-}"
    if [ -z "$value" ]; then
        echo "$name is not set, so the bundle cannot be signed." >&2
        exit 1
    fi
done
secret=$(mktemp -d)
trap 'rm -rf "$secret"' EXIT INT TERM
printf %s "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$secret/upload.keystore"
# Passwords go by name, so no list of running programs shows them.
jarsigner -keystore "$secret/upload.keystore" -storepass:env ANDROID_KEYSTORE_PASSWORD \
    -keypass:env ANDROID_KEY_PASSWORD -sigalg SHA256withRSA -digestalg SHA-256 \
    -signedjar "$2" "$1" "$ANDROID_KEY_ALIAS" > /dev/null || {
    echo "The bundle could not be signed: check the keystore password, the alias and that the key is RSA." >&2
    exit 1
}
jarsigner -verify "$2" | grep -q "jar verified" || { echo "The signature could not be checked." >&2; exit 1; }
sha256sum "$2"
