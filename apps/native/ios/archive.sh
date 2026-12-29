#!/bin/sh
# Archives the store app for real iPhones and iPads, without any key. Pull requests build it this way,
# and testflight.sh signs exactly this archive. iOS installs nothing unsigned, so by itself it only
# proves that the app builds. Nothing is uploaded.
# Settings: IOS_BUILD is the build number. IOS_ICLOUD=true offers the iCloud copy, and then
# APPLE_TEAM_ID has to be set. Name, id, address and version: ../store.json
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
    echo "A Mac with Xcode 26, or with 27.1 or later, is required." >&2
    exit 1
fi
store() { plutil -extract "$1" raw ../store.json; }
bundle=$(store id)
site=$(store site)
# The address the Swift code was given for this build has to be the same one.
if ! grep -qF "\"$site/\"" Navigation.swift; then
    echo "store.json and Navigation.swift name different addresses." >&2
    exit 1
fi

rm -rf build/archive
mkdir -p build/archive
# The Info.plist of the app people install. Python, so the same file is checked on Linux.
plist=build/Info.plist
python3 -B store_plist.py "$plist"
plutil -lint "$plist"

archive=build/archive/Kucino.xcarchive
xcodebuild archive -project Kucino.xcodeproj -scheme Kucino -configuration Release \
    -destination generic/platform=iOS -derivedDataPath build/derived "PRODUCT_BUNDLE_IDENTIFIER=$bundle" \
    SWIFT_ACTIVE_COMPILATION_CONDITIONS=KUCINO_STORE \
    -archivePath "$archive" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO

# Xcode reads what the app may use from this local signature when it signs for the store.
set --
if [ "${IOS_ICLOUD:-}" = true ]; then
    case ${APPLE_TEAM_ID:-} in
        ''|*[!A-Z0-9]*) echo "The iCloud copy needs APPLE_TEAM_ID." >&2; exit 1 ;;
    esac
    rights=build/Cloud.entitlements
    # Only Xcode fills in these two names by itself, and only when it signs.
    sed -e "s/\$(TeamIdentifierPrefix)/$APPLE_TEAM_ID./" -e "s/\$(CFBundleIdentifier)/$bundle/" \
        Cloud.entitlements > "$rights"
    plutil -lint "$rights"
    set -- --entitlements "$rights"
fi
codesign --force --sign - "$@" "$archive/Products/Applications/Kucino.app"
