#!/bin/sh
# Simulator-only compilation. No archive, device target or app signing.
set -eu
cd "$(dirname "$0")"
if [ "$(uname -s)" != Darwin ]; then
    echo "A Mac with an installed Xcode simulator SDK is required." >&2
    exit 1
fi
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
arch=$(uname -m)
mkdir -p build
output=$(mktemp -d "$PWD/build/simulator.XXXXXX")
app="$output/KucinoDemo.app"
mkdir "$app"

plutil -lint Info.plist PrivacyInfo.xcprivacy *.lproj/*.strings
cp Info.plist PrivacyInfo.xcprivacy Network.json ../assets/sources.txt "$app/"
cp -R *.lproj "$app/"
xcrun actool Assets.xcassets --compile "$app" --platform iphonesimulator --minimum-deployment-target 17.0 \
    --app-icon AppIcon --target-device iphone --target-device ipad \
    --output-partial-info-plist "$output/assets.plist" > /dev/null
/usr/libexec/PlistBuddy -c "Merge $output/assets.plist" "$app/Info.plist"
xcrun --sdk iphonesimulator swiftc -swift-version 5 -parse-as-library -Onone \
    -sdk "$sdk" -target "$arch-apple-ios17.0-simulator" -module-name KucinoDemo \
    -framework UIKit -framework WebKit -framework AVFAudio -framework Speech -Xlinker -no_adhoc_codesign \
    *.swift -o "$app/KucinoDemo"
xcrun otool -l "$app/KucinoDemo" > "$output/load-commands.txt"
if grep -q LC_CODE_SIGNATURE "$output/load-commands.txt"; then
    echo "Unexpected signature in simulator executable." >&2
    exit 1
fi
shasum -a 256 "$app/KucinoDemo"
