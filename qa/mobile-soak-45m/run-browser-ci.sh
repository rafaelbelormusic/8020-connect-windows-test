#!/usr/bin/env bash
set -euo pipefail

split_role="${A884_SPLIT_ROLE:-}"
probe_args=()
case "$A884_PROFILE" in
  preflight)
    duration=30
    limit="${split_role:+35m}"
    limit="${limit:-5m}"
    ;;
  comparison|comparison-no-emulator)
    duration=180
    limit="${split_role:+40m}"
    limit="${limit:-8m}"
    ;;
  comparison-pcm-no-emulator)
    duration=180
    limit=8m
    probe_args+=(--require-webkit-pcm)
    ;;
  soak)
    duration=2700
    limit="${split_role:+85m}"
    limit="${limit:-55m}"
    ;;
  *)
    printf 'Unknown A884 profile: %s\n' "$A884_PROFILE" >&2
    exit 2
    ;;
esac

if [[ -n "$split_role" ]]; then
  probe_args+=(--split-role="$split_role")
  [[ -n "${A884_LESSON_ID:-}" ]] && probe_args+=(--lesson-id="$A884_LESSON_ID")
  [[ -n "${A884_ROOM_NAME:-}" ]] && probe_args+=(--room="$A884_ROOM_NAME")
fi

mkdir -p soak-out
cpu_log="soak-out/runner-cpu.txt"
if [[ -n "$split_role" ]]; then
  cpu_log="soak-out/runner-cpu-${split_role}.txt"
fi
if command -v vmstat >/dev/null; then
  stdbuf -oL vmstat -t 10 > "$cpu_log" &
  monitor_pid=$!
  trap 'kill "$monitor_pid" 2>/dev/null || true' EXIT
elif command -v iostat >/dev/null; then
  iostat -w 10 > "$cpu_log" &
  monitor_pid=$!
  trap 'kill "$monitor_pid" 2>/dev/null || true' EXIT
fi

if [[ "${A884_ANDROID_EMULATOR:-0}" == 1 ]]; then
  adb shell svc power stayon true
  adb shell settings put secure immersive_mode_confirmations confirmed || true
  adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS || true
  adb shell pm grant com.android.chrome android.permission.CAMERA || true
  adb shell pm grant com.android.chrome android.permission.RECORD_AUDIO || true
  adb shell appops set com.android.chrome POST_NOTIFICATION allow || true
fi

runner=(node qa/mobile-soak-45m/run-soak.mjs
  --profile=release-45m --duration="$duration" --ios-engine=webkit
  --base=https://connect.8020musicschool.com:8443 --out=soak-out "${probe_args[@]}")

run_with_limit() {
  if command -v timeout >/dev/null; then
    timeout --kill-after=10s "$limit" "$@"
  elif command -v gtimeout >/dev/null; then
    gtimeout --kill-after=10s "$limit" "$@"
  else
    local limit_sec=$(( ${limit%m} * 60 ))
    perl -e 'my $s=shift; $SIG{ALRM}=sub{kill "TERM", $pid; sleep 5; kill "KILL", $pid; exit 124}; $pid=fork; if(!$pid){exec @ARGV; die $!;} alarm $s; waitpid($pid,0); exit($? >> 8);' "$limit_sec" "$@"
  fi
}

if [[ "$split_role" == "android" ]] || [[ "$(uname -s)" == "Darwin" ]]; then
  run_with_limit "${runner[@]}"
else
  run_with_limit xvfb-run -a "${runner[@]}"
fi
