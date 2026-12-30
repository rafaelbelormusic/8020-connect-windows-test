#!/bin/bash
set -euo pipefail
export LC_ALL=C

mode=${1:?Unterrichtssynchronisierung: ready oder start}
repo=${2:-${GITHUB_REPOSITORY:?Testrepository fehlt}}
run=${3:-${GITHUB_RUN_ID:?Testlauf fehlt}}
attempt=${4:-${GITHUB_RUN_ATTEMPT:?Laufversuch fehlt}}
roles_csv=${5:-${READY_ROLES:-host,linux,windows}}
wait_sec=${READY_WAIT_SEC:-2100}
[[ "$repo" =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$ && "$run" =~ ^[0-9]+$ && "$attempt" =~ ^[0-9]+$ ]]
[[ "$roles_csv" =~ ^[a-z]+(,[a-z]+)*$ ]]
[[ "$wait_sec" =~ ^[0-9]{1,4}$ ]] && (( wait_sec >= 5 && wait_sec <= 3300 ))

IFS=',' read -r -a required_roles <<< "$roles_csv"
poll_sec=${READY_POLL_SEC:-8}
[[ "$poll_sec" =~ ^[0-9]{1,2}$ ]] && (( poll_sec >= 1 && poll_sec <= 30 ))

deadline=$((SECONDS + wait_sec))
while (( SECONDS < deadline )); do
  names=$(gh api "repos/$repo/actions/runs/$run/artifacts?per_page=100" --jq '.artifacts[] | select(.expired==false) | .name') || { sleep "$poll_sec"; continue; }
  case "$mode" in
    ready)
      all_ready=1
      for role in "${required_roles[@]}"; do
        if ! grep -Fxq "ut-ready-${role}-${attempt}" <<< "$names"; then
          all_ready=0
          break
        fi
      done
      if (( all_ready == 1 )); then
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
    [.jobs[] | select(.name == "host" or .name == "start-when-ready" or .name == "wait-for-host" or .name == "android"
      or (.name | startswith("guest ("))) | select(.status == "completed" and .conclusion != "success" and .conclusion != "skipped")]
    | length
  ') || failed=0
  if (( failed > 0 )); then
    echo 'Eine benötigte Rolle hat den gemeinsamen Start verfehlt.' >&2
    exit 2
  fi
  sleep "$poll_sec"
done
echo 'Gemeinsamer Start fehlt. Der strikte Unterrichtstest wurde nicht ausgeführt.' >&2
exit 2
