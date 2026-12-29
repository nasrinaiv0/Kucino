#!/usr/bin/env bash
# Photographs the app on a simulator: take.sh iPhone|iPad|Duo. Needs a Mac with Xcode 27.1 or later.
# The app shows the live site, so this needs a connection and shows what is live, not this branch's pages.
# Nothing is signed. The pictures, a report and the test's log go into artifacts/pictures/<device>.
set -euo pipefail
device=${1:-}
case $device in
    iPhone) name='iPhone 18 Pro Max' ;;
    iPad) name='iPad Pro 13-inch (M5)' ;;
    Duo) name='iPhone Duo' ;;
    *) echo "Say iPhone, iPad or Duo." >&2; exit 2 ;;
esac
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(cd -- "$here/../../.." && pwd)
out=$root/artifacts/pictures/$device
rm -rf -- "$out"
mkdir -p "$out"
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
udid=$(xcrun simctl list devices available --json | python3 -B "$here/simulator.py" find "$name" "$sdk")
echo "$name, iOS $sdk, $udid" | tee "$out/report.txt"
python3 -B "$here/simulator.py" boot "$udid"
xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100 ||
    echo "::warning::The clock and the battery show what this Mac shows."

cd "$root/apps/native/ios"
IOS_BUILD=1 python3 -B store_plist.py build/Info.plist
# The store app with one file more, Pictures.swift. No other build sets KUCINO_PICTURES.
xcodebuild build -project Kucino.xcodeproj -scheme Kucino -configuration Release \
    -destination "platform=iOS Simulator,id=$udid" -derivedDataPath build/pictures \
    CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES \
    'SWIFT_ACTIVE_COMPILATION_CONDITIONS=KUCINO_STORE KUCINO_PICTURES'
xcrun simctl install "$udid" build/pictures/Build/Products/Release-iphonesimulator/Kucino.app

photograph() { # <Xcode's folder> [HINGE]
    env DEVELOPER_DIR="$1" TEST_RUNNER_PICTURES="$out" TEST_RUNNER_DEVICE="$device" \
        xcodebuild test -project "$here/Pictures.xcodeproj" -scheme Pictures \
        -destination "platform=iOS Simulator,id=$udid" -parallel-testing-enabled NO \
        -derivedDataPath "$root/apps/native/ios/build/pictures-test${2:+-hinge}" CODE_SIGNING_ALLOWED=NO \
        SWIFT_ACTIVE_COMPILATION_CONDITIONS="${2:-}" 2>&1 | tee "$out/test${2:+-hinge}.log"
}
taken() { compgen -G "$out/*.png" > /dev/null; }
result=0
this=$(xcode-select -p)
newer=
# Only Xcode 27.3 can open an iPhone Duo in a test (XCUIHinge). The app itself is built with the Xcode of the stores.
if [[ $device == Duo ]]; then
    for one in /Applications/Xcode_27.3*.app; do
        if [[ -d $one ]]; then newer=$one/Contents/Developer; fi
    done
fi
if [[ -n $newer ]]; then
    photograph "$newer" HINGE || result=$?
    if ! taken; then
        echo "::warning title=The iPhone Duo stays closed::Xcode 27.3 took no picture. Trying with the Xcode of the stores."
        result=0
        photograph "$this" || result=$?
    fi
else
    photograph "$this" || result=$?
fi

# For whoever has to find out why.
xcrun simctl io "$udid" enumerate > "$out/displays.txt" 2>&1 || true
xcrun simctl io "$udid" screenshot --type=png "$out/last.png" || true
find "$HOME/Library/Logs/DiagnosticReports" -name 'Kucino*.ips' -exec cp {} "$out/" \; 2> /dev/null || true
xcrun simctl shutdown "$udid" || true
count=$(find "$out" -name '*-*.png' | wc -l | tr -d ' ')
echo "$device: $count pictures"
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
    { echo "### $device: $count pictures"; echo '```'; cat "$out/report.txt"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
fi
if [[ $result -eq 0 && $count -eq 0 ]]; then
    echo "No picture was taken." >&2
    result=1
fi
if [[ $result -ne 0 ]]; then
    grep -h -E 'error: -\[|error:.*PicturesTests' "$out"/test*.log | sort -u | head -n 40 >&2 || true
fi
exit "$result"
