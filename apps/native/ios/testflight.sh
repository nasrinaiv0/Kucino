#!/bin/sh
# Sends one signed IPA to App Store Connect, where it shows under TestFlight: testflight.sh <Kucino.ipa>
# Apple checks the package first, then the same file is uploaded. Nothing here can send a build to
# App Review: that stays a press of the owner's in App Store Connect.
# Follows apps/apple/scripts/testflight.sh in the owner's Vayad. Never run for Kucino yet.
# Needs APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_KEY_ID and APP_STORE_CONNECT_PRIVATE_KEY,
# the whole text of the .p8 file. IOS_BUILD, when set, must be the number inside the package.
set -eu
umask 077
if [ "$(uname -s)" != Darwin ]; then
    echo "A Mac with Xcode 26 or later is required." >&2
    exit 1
fi
if [ $# -ne 1 ] || [ ! -f "$1" ]; then
    echo "Use: testflight.sh <Kucino.ipa>" >&2
    exit 1
fi
for name in APP_STORE_CONNECT_ISSUER_ID APP_STORE_CONNECT_KEY_ID APP_STORE_CONNECT_PRIVATE_KEY; do
    eval "value=\${$name:-}"
    if [ -z "$value" ]; then
        echo "$name is not set, so nothing can be uploaded." >&2
        exit 1
    fi
done
case $APP_STORE_CONNECT_KEY_ID in
    *[!A-Z0-9]*) echo "APP_STORE_CONNECT_KEY_ID is not a key id." >&2; exit 1 ;;
esac
here=$(cd "$(dirname "$0")" && pwd)
ipa=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
python3 -B "$here/check_ipa.py" "$ipa" ${IOS_BUILD:+--build "$IOS_BUILD"}

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT INT TERM
# altool looks for the key by this name, in this folder.
export API_PRIVATE_KEYS_DIR="$scratch/private_keys"
mkdir "$API_PRIVATE_KEYS_DIR"
printf '%s\n' "$APP_STORE_CONNECT_PRIVATE_KEY" > "$API_PRIVATE_KEYS_DIR/AuthKey_$APP_STORE_CONNECT_KEY_ID.p8"
unset APP_STORE_CONNECT_PRIVATE_KEY

digest() { shasum -a 256 "$ipa" | cut -d' ' -f1; }
checked=$(digest)
deliver() {
    if [ "$(digest)" != "$checked" ]; then
        echo "The IPA changed after it was checked. Stopping." >&2
        exit 1
    fi
    # altool also looks for private_keys in the working directory.
    (cd "$scratch" && xcrun altool "$1" -f "$ipa" -t ios \
        --apiKey "$APP_STORE_CONNECT_KEY_ID" --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID")
}
deliver --validate-app
deliver --upload-app
echo "Uploaded $checked. Apple needs some minutes before the build shows under TestFlight."
