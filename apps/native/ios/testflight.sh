#!/usr/bin/env bash
# Signs the archive that archive.sh made, checks it, and sends that one IPA to App Store Connect, where
# it shows under TestFlight. Nothing here can send a build to App Review: that stays a press of the
# owner's in App Store Connect. Runs only in .github/workflows/iphone-testflight.yml.
# Needs IOS_BUILD, APPLE_TEAM_ID and the four Apple secrets of docs/engineering/app-builds.md.
# Follows the owner's Vayad.
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.."
ios=apps/native/ios
archive=$ios/build/archive/Kucino.xcarchive
: "${IOS_BUILD:?The build number is not set}" "${APPLE_TEAM_ID:?The team is not set}"
if [[ ! ${APP_STORE_CONNECT_KEY_ID:-} =~ ^[A-Z0-9]{10}$ ]]; then
    echo "Check APP_STORE_CONNECT_KEY_ID in the app-stores environment." >&2
    exit 2
fi
scratch=$(mktemp -d "${RUNNER_TEMP:-/tmp}/testflight.XXXXXX")
signing=$scratch/signing
tidy() {
    security delete-keychain "$signing/signing.keychain-db" 2> /dev/null || true
    if [[ -f $signing/installed ]]; then
        while IFS= read -r file; do rm -f -- "$file"; done < "$signing/installed"
    fi
    rm -rf -- "$scratch"
}
trap tidy EXIT
# altool looks for the key by this name, in this folder.
export API_PRIVATE_KEYS_DIR="$scratch/private_keys"
mkdir "$signing" "$API_PRIVATE_KEYS_DIR"
python3 -B -m tools.app_release apple-key > "$API_PRIVATE_KEYS_DIR/AuthKey_$APP_STORE_CONNECT_KEY_ID.p8"
python3 -B -m tools.apple_signing prepare "$signing"
unset APPLE_CERTIFICATE_KEY APP_STORE_CONNECT_PRIVATE_KEY
python3 -B "$ios/check_signing.py" --profile "$signing"/*.mobileprovision
bash "$ios/signing-keychain.sh" "$signing"

python3 -B -m tools.app_release options "$signing" > "$scratch/options.plist"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$scratch/export" -exportOptionsPlist "$scratch/options.plist"

ipa=$scratch/export/Kucino.ipa
digest() { shasum -a 256 "$ipa" | cut -d' ' -f1; }
checked=$(digest)
python3 -B "$ios/check_ipa.py" "$ipa" --build "$IOS_BUILD"
unzip -q "$ipa" -d "$scratch/opened"
python3 -B "$ios/check_signing.py" --store "$scratch/opened/Payload/Kucino.app"
echo "Checked build $IOS_BUILD, SHA-256 $checked"

deliver() {
    if [[ -z $checked || $(digest) != "$checked" ]]; then
        echo "The IPA changed after it was checked. Stopping." >&2
        exit 1
    fi
    # altool also looks for private_keys in the working directory.
    (cd "$scratch" && xcrun altool "$1" -f "$ipa" -t ios \
        --apiKey "$APP_STORE_CONNECT_KEY_ID" --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID")
}
deliver --validate-app
deliver --upload-app
echo "Uploaded. Apple needs some minutes before the build shows under TestFlight."
