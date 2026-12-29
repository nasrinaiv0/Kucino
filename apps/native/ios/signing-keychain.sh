#!/usr/bin/env bash
# Puts the certificate and the profile of `python3 -B -m tools.apple_signing prepare <folder>` where Xcode
# finds them, in a keychain of their own: signing-keychain.sh <folder>. testflight.sh takes both away again.
# Follows the owner's Vayad.
set -euo pipefail
folder=$(cd -- "$1" && pwd)
keychain=$folder/signing.keychain-db
password=$(openssl rand -hex 24)
security create-keychain -p "$password" "$keychain"
security set-keychain-settings -lut 7200 "$keychain"
security unlock-keychain -p "$password" "$keychain"
security import "$folder/distribution.p12" -f pkcs12 -k "$keychain" -P "$(< "$folder/password")" \
    -T /usr/bin/codesign -T /usr/bin/security > /dev/null
rm -- "$folder/distribution.p12" "$folder/password"
# Without this, signing waits for someone to press Allow.
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" > /dev/null
# Keep the Mac's own keychains in the list too.
security list-keychains -d user | xargs security list-keychains -d user -s "$keychain"

place="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$place"
shopt -s nullglob
for profile in "$folder"/*.mobileprovision; do
    uuid=$(security cms -D -i "$profile" | plutil -extract UUID raw -o - -)
    if [[ ! -e $place/$uuid.mobileprovision ]]; then
        printf '%s\n' "$place/$uuid.mobileprovision" >> "$folder/installed"
        cp "$profile" "$place/$uuid.mobileprovision"
    fi
done
