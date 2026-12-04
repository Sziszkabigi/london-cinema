#!/usr/bin/env bash
# Runs the browser tests as if it were another time: bash e2e/run-at.sh <time> [playwright args]
#
#   bash e2e/run-at.sh 2026-12-05T00:10:00Z   # just after midnight (GMT)
#   bash e2e/run-at.sh 2026-12-07T23:20:00Z   # late evening, all of today's screenings over
#   bash e2e/run-at.sh 2027-07-04T23:10:00Z   # 00:10 BST: London is already on the next day
#
# <time> is an ISO 8601 time with a zone (Z or +01:00). The clock keeps
# running from there. It's the same `pnpm test:e2e` (its own freshly seeded
# database and server), with every process's clock moved by the same amount
# (e2e/clock.mjs): the seed and fixtures, the Next.js server, the test runner
# and the browser. Nothing outside the run is affected: your app database,
# your `pnpm dev` server and the system clock are untouched.
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "usage: bash e2e/run-at.sh <ISO time with zone> [playwright args]" >&2
  exit 2
fi
target=$1
shift

cd "$(dirname "$0")/.."
offset=$(node -e '
  const t = Date.parse(process.argv[1]);
  if (!/(Z|[+-]\d\d:\d\d)$/.test(process.argv[1]) || Number.isNaN(t)) process.exit(1);
  console.log(t - Date.now());
' "$target") || {
  echo "run-at: \"$target\" isn't an ISO time with a zone (e.g. 2026-12-05T00:10:00Z)" >&2
  exit 2
}

export E2E_CLOCK_OFFSET_MS=$offset
export NODE_OPTIONS="--import $PWD/e2e/clock.mjs${NODE_OPTIONS:+ $NODE_OPTIONS}"
london=$(node -e 'console.log(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", dateStyle: "full", timeStyle: "short" }).format(new Date()))')
echo "run-at: the clock reads $london (London) in every process of this run"
exec pnpm test:e2e "$@"
