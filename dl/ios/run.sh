#!/bin/bash
# Boots a fresh German iPhone and runs the visitor test in it. Results: out/result.json and pictures.
set -eo pipefail
cd "$(dirname "$0")"; OUT="$(cd ../..; pwd)/out"; mkdir -p "$OUT"
command -v xcodegen >/dev/null || HOMEBREW_NO_AUTO_UPDATE=1 brew install -q xcodegen
xcodegen -q
RT=$(xcrun simctl list runtimes -j | node -e 'const r=JSON.parse(require("fs").readFileSync(0)).runtimes.filter(r=>r.isAvailable&&/iOS-18/.test(r.identifier));console.log(r.at(-1).identifier)')
ID=$(xcrun simctl create Besucher com.apple.CoreSimulator.SimDeviceType.iPhone-16 "$RT"); echo "$RT $ID" | tee "$OUT/device.txt"
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b
xcrun simctl spawn "$ID" defaults write -g AppleLanguages -array de-DE; xcrun simctl spawn "$ID" defaults write -g AppleLocale de_DE
xcrun simctl shutdown "$ID"; xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b
TEST_RUNNER_DL_OUT="$OUT" xcodebuild test -project Downloads.xcodeproj -scheme Downloads -destination "id=$ID" -derivedDataPath /tmp/dd CODE_SIGNING_ALLOWED=NO 2>&1 | tee "$OUT/xcode.log" | grep -E "ERGEBNIS|error:|Test Case|\*\*" || true
test -s "$OUT/result.json"
