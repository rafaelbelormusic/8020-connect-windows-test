#!/usr/bin/env bash
set -euo pipefail

probe_args=()
case "$A884_PROFILE" in
  preflight) duration=30; limit=5m ;;
  comparison|comparison-no-emulator) duration=180; limit=8m ;;
  comparison-pcm-no-emulator) duration=180; limit=8m; probe_args+=(--require-webkit-pcm) ;;
  soak) duration=2700; limit=55m ;;
  *) printf 'Unknown A884 profile: %s\n' "$A884_PROFILE" >&2; exit 2 ;;
esac

mkdir -p soak-out
if command -v vmstat >/dev/null; then
  stdbuf -oL vmstat -t 10 > soak-out/runner-cpu.txt &
  monitor_pid=$!
  trap 'kill "$monitor_pid" 2>/dev/null || true' EXIT
fi
if [[ "$A884_ANDROID_EMULATOR" == 1 ]]; then
  adb shell svc power stayon true
fi
timeout --kill-after=10s "$limit" xvfb-run -a node qa/mobile-soak-45m/run-soak.mjs \
  --profile=release-45m --duration="$duration" --ios-engine=webkit \
  --base=https://connect.8020musicschool.com:8443 --out=soak-out "${probe_args[@]}"
