#!/bin/sh
# Archives the app for a real iPhone. Unsigned by default, which only proves that it builds:
# iOS installs nothing unsigned. With `signed` it also exports an IPA. Nothing is uploaded.
# Settings (docs/engineering/native-recipes.md#build-workflow):
#   IOS_BUILD, IOS_ICLOUD=true. Name, id, address and version: ../store.json
#   signed only: IOS_TEAM_ID, IOS_CERTIFICATE_BASE64, IOS_CERTIFICATE_PASSWORD, IOS_PROFILE_BASE64
set -eu
umask 077
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
    echo "A Mac with Xcode 26 or later is required." >&2
    exit 1
fi
mode=${1:-unsigned}
store() { plutil -extract "$1" raw ../store.json; }
bundle=$(store id)
site=$(store site)
# The address the Swift code was given for this build has to be the same one.
if ! grep -qF "\"$site/\"" Navigation.swift; then
    echo "store.json and Navigation.swift name different addresses." >&2
    exit 1
fi
case $mode in
    unsigned) ;;
    signed)
        for name in IOS_TEAM_ID IOS_CERTIFICATE_BASE64 IOS_CERTIFICATE_PASSWORD IOS_PROFILE_BASE64; do
            eval "value=\${$name:-}"
            if [ -z "$value" ]; then
                echo "$name is not set, so the app cannot be signed." >&2
                exit 1
            fi
        done ;;
    *) echo "Use unsigned or signed." >&2; exit 1 ;;
esac

rm -rf build/archive
mkdir -p build/archive
# The simulator's own keys go, and Xcode writes the device's.
plist=build/Info.plist
cp Info.plist "$plist"
for key in CFBundleSupportedPlatforms MinimumOSVersion UIDeviceFamily; do plutil -remove "$key" "$plist"; done
plutil -replace CFBundleIdentifier -string '$(PRODUCT_BUNDLE_IDENTIFIER)' "$plist"
plutil -replace CFBundleShortVersionString -string "$(store version)" "$plist"
plutil -replace CFBundleVersion -string "${IOS_BUILD:-1}" "$plist"
plutil -replace CFBundleDisplayName -string "$(store name)" "$plist"
plutil -replace CFBundleName -string "$(store name)" "$plist"
# The live address is HTTPS, so the opening for the local server goes.
plutil -remove NSAppTransportSecurity "$plist"
plutil -replace WKAppBoundDomains -json "[\"${site#https://}\"]" "$plist"

archive=build/archive/Kucino.xcarchive
set -- -project Kucino.xcodeproj -scheme KucinoDemo -configuration Release \
    -destination generic/platform=iOS -derivedDataPath build/derived "PRODUCT_BUNDLE_IDENTIFIER=$bundle" \
    SWIFT_ACTIVE_COMPILATION_CONDITIONS=KUCINO_STORE

if [ "$mode" = unsigned ]; then
    xcodebuild archive "$@" -archivePath "$archive" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO
    exit
fi

if [ "${IOS_ICLOUD:-}" = true ]; then
    plutil -replace KucinoCloud -bool true "$plist"
    set -- "$@" CODE_SIGN_ENTITLEMENTS=Cloud.entitlements
fi

secret=$(mktemp -d)
keychain="$secret/build.keychain-db"
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
installed=
tidy() {
    security delete-keychain "$keychain" 2>/dev/null || true
    rm -rf "$secret"
    if [ -n "$installed" ]; then rm -f "$installed"; fi
}
trap tidy EXIT INT TERM
printf %s "$IOS_CERTIFICATE_BASE64" | base64 -D > "$secret/certificate.p12"
printf %s "$IOS_PROFILE_BASE64" | base64 -D > "$secret/app.mobileprovision"
security cms -D -i "$secret/app.mobileprovision" > "$secret/profile.plist"
uuid=$(plutil -extract UUID raw "$secret/profile.plist")
profile=$(plutil -extract Name raw "$secret/profile.plist")
mkdir -p "$profiles"
if [ ! -e "$profiles/$uuid.mobileprovision" ]; then
    installed="$profiles/$uuid.mobileprovision"
    cp "$secret/app.mobileprovision" "$installed"
fi

# A keychain of its own, which ends with this script.
lock=$(openssl rand -hex 24)
security create-keychain -p "$lock" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$lock" "$keychain"
security import "$secret/certificate.p12" -P "$IOS_CERTIFICATE_PASSWORD" -k "$keychain" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple: -s -k "$lock" "$keychain" > /dev/null
security list-keychains -d user -s "$keychain" $(security list-keychains -d user | tr -d '"')

xcodebuild archive "$@" -archivePath "$archive" "DEVELOPMENT_TEAM=$IOS_TEAM_ID" \
    "CODE_SIGN_IDENTITY=Apple Distribution" "PROVISIONING_PROFILE_SPECIFIER=$profile"

options="$secret/export.plist"
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert destination -string export "$options"
plutil -insert signingStyle -string manual "$options"
plutil -insert teamID -string "$IOS_TEAM_ID" "$options"
# The dots of an identifier would read as a path, so the pair goes in whole.
plutil -insert provisioningProfiles -json "{\"$bundle\": \"$profile\"}" "$options"
xcodebuild -exportArchive -archivePath "$archive" -exportPath build/archive/export \
    -exportOptionsPlist "$options"
shasum -a 256 build/archive/export/*.ipa
