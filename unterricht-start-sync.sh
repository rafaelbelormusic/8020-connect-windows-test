#!/bin/bash
set -euo pipefail
export LC_ALL=C

mode=${1:?Unterrichtssynchronisierung: ready oder start}
repo=${2:-${GITHUB_REPOSITORY:?Testrepository fehlt}}
run=${3:-${GITHUB_RUN_ID:?Testlauf fehlt}}
attempt=${4:-${GITHUB_RUN_ATTEMPT:?Laufversuch fehlt}}
[[ "$repo" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ && "$run" =~ ^[0-9]+$ && "$attempt" =~ ^[0-9]+$ ]]

deadline=$((SECONDS + 1500))
while (( SECONDS < deadline )); do
  names=$(gh api "repos/$repo/actions/runs/$run/artifacts?per_page=100" --jq '.artifacts[] | select(.expired==false) | .name') || { sleep 8; continue; }
  case "$mode" in
    ready)
      if grep -Fxq "ut-ready-host-$attempt" <<< "$names" &&
         grep -Fxq "ut-ready-linux-$attempt" <<< "$names" &&
         grep -Fxq "ut-ready-windows-$attempt" <<< "$names"; then
        exit 0
      fi
      ;;
    start)
      if grep -Fxq "ut-start-$attempt" <<< "$names"; then
        scratch=$(mktemp -d)
        trap 'rm -f "$scratch/unterricht-start.txt"; rmdir "$scratch"' EXIT
        gh run download "$run" -R "$repo" -n "ut-start-$attempt" -D "$scratch"
        start=$(<"$scratch/unterricht-start.txt")
        if [[ ! "$start" =~ ^[0-9]{13}$ || ! "$start" > "$(date +%s)000" ]]; then
          echo 'Der geprüfte gemeinsame Start liegt nicht mehr in der Zukunft.' >&2
          exit 2
        fi
        printf '%s\n' "$start"
        exit 0
      fi
      ;;
    *) exit 2 ;;
  esac
  failed=$(gh api "repos/$repo/actions/runs/$run/attempts/$attempt/jobs?per_page=100" --jq '
    [.jobs[] | select(.name == "host" or .name == "start-when-ready"
      or (.name | startswith("guest ("))) | select(.status == "completed" and .conclusion != "success")]
    | length
  ') || failed=0
  if (( failed > 0 )); then
    echo 'Eine benötigte Rolle hat den gemeinsamen Start verfehlt.' >&2
    exit 2
  fi
  sleep 8
done
echo 'Gemeinsamer Start fehlt. Der strikte Unterrichtstest wurde nicht ausgeführt.' >&2
exit 2
