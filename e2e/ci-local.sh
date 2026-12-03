#!/usr/bin/env bash
#
# Runs the browser tests the way GitHub CI does (.github/workflows/ci.yml,
# job "e2e"), in Docker on this machine: Linux, Playwright's own Chromium,
# a fresh PostgreSQL, CI=true (1 retry, 2 workers). For failures that only
# happen in CI (e.g. font rendering differs between macOS and Linux).
#
#   bash e2e/ci-local.sh                                  # the whole suite
#   bash e2e/ci-local.sh e2e/accessibility.spec.ts --repeat-each=5
#
# Arguments are passed to `playwright test`. Optional environment:
#   CI_LOCAL_PLATFORM=linux/amd64   emulate CI's x64 runners (slow on Apple
#                                   silicon; the default is the native arch)
#
# Only for reproducing CI. Normal development never needs Docker:
# `pnpm test:e2e` runs the same tests locally.
#
# Safety:
# - Its own throwaway PostgreSQL container, with no published port and a
#   random password. The tests reach it as localhost:5432 inside a shared
#   container network, so they cannot reach the development database
#   (127.0.0.1:5433 on the host), and the usual `<name>_e2e` guard applies.
# - It tests a copy of the working tree (tracked and untracked files that
#   aren't git-ignored, so never .env files) in a temporary directory; the
#   repository is only read. Dependencies are installed inside the copy.
# - Containers and the copy are removed on exit, including on failure or
#   Ctrl-C. The report (with failure traces) is copied first to its own
#   directory, playwright-report/ci-local/<UTC time>-<run id>/, so later runs
#   never overwrite it; the latest 10 runs are kept, failed or not
#   (playwright-report/ is git-ignored).
#
# Versions, all read from the files CI uses, so they can't drift:
# - Node: .nvmrc (CI: setup-node with node-version-file)
# - pnpm: "packageManager" in package.json, via corepack (CI: pnpm/action-setup)
# - Playwright and its browsers: the exact @playwright/test version in
#   package.json, as Playwright's official Ubuntu 24.04 image (ubuntu-latest)
# - PostgreSQL: the e2e job's service image in .github/workflows/ci.yml
set -euo pipefail

repo=$(git rev-parse --show-toplevel)
cd "$repo"

die() {
  echo "ci-local: $*" >&2
  exit 1
}

command -v docker >/dev/null || die "Docker is required for this script (and only for it)."
docker info >/dev/null 2>&1 || die "Docker isn't running."

node_version=$(tr -d '[:space:]v' <.nvmrc)
playwright_version=$(sed -n 's/.*"@playwright\/test": *"\([0-9][0-9.]*\)".*/\1/p' package.json)
postgres_image=$(sed -n 's/^ *image: *\(postgres:[^ ]*\) *$/\1/p' .github/workflows/ci.yml | head -n 1)
[[ $node_version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "can't read the Node version from .nvmrc"
[[ $playwright_version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "@playwright/test must be an exact version in package.json"
[[ -n $postgres_image ]] || die "can't find the PostgreSQL image in .github/workflows/ci.yml"
playwright_image="mcr.microsoft.com/playwright:v${playwright_version}-noble"
platform=(${CI_LOCAL_PLATFORM:+--platform "$CI_LOCAL_PLATFORM"})

# Unique names, so parallel runs and other projects' containers are never
# touched; cleanup removes only these.
id="lc-ci-local-$$-$RANDOM"
started=$(date -u +%Y%m%dT%H%M%SZ)
db="$id-db"
tests="$id-tests"
work=$(mktemp -d "${TMPDIR:-/tmp}/lc-ci-local.XXXXXX")
password=$(LC_ALL=C tr -dc 'a-zA-Z0-9' </dev/urandom | head -c 24 || true)

cleanup() {
  local status=$?
  trap - EXIT INT TERM
  docker rm -f "$tests" "$db" >/dev/null 2>&1 || true
  if [[ -d $work/app/playwright-report ]]; then
    local reports=playwright-report/ci-local
    local report="$reports/$started-$id"
    mkdir -p "$reports"
    # Reports from before per-run directories (a single report at the top).
    rm -rf "$reports/index.html" "$reports/data" "$reports/trace"
    cp -R "$work/app/playwright-report" "$report"
    # Keep the latest 10 runs (names sort by time); remove only run
    # directories this script created.
    local runs=()
    while IFS= read -r dir; do runs+=("$dir"); done < <(
      find "$reports" -mindepth 1 -maxdepth 1 -type d -name '20*Z-lc-ci-local-*' | sort
    )
    local excess=$((${#runs[@]} - 10))
    local i
    for ((i = 0; i < excess; i++)); do rm -rf "${runs[$i]}"; done
    echo "ci-local: report in $report (pnpm exec playwright show-report $report)"
  fi
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "ci-local: Node $node_version, Playwright $playwright_version ($playwright_image), $postgres_image"

# 1. A copy of the working tree: what `git status` shows, minus ignored files.
mkdir -p "$work/app"
git ls-files -z --cached --others --exclude-standard |
  while IFS= read -r -d '' file; do
    [[ -e $file ]] && printf '%s\0' "$file"
  done |
  tar --null -T - -cf - | tar -xf - -C "$work/app"

# 2. A throwaway database, like CI's service container (no published port).
docker run -d --name "$db" ${platform[@]+"${platform[@]}"} \
  -e POSTGRES_USER=london_cinema \
  -e POSTGRES_PASSWORD="$password" \
  -e POSTGRES_DB=london_cinema \
  "$postgres_image" >/dev/null
until docker exec "$db" pg_isready -U london_cinema -h localhost >/dev/null 2>&1; do
  sleep 1
done

# 3. The tests, in the database container's network namespace (so localhost
#    is that database), as the current user (so the copy stays removable).
#    In the background, then `wait`: bash runs its traps only between
#    commands, so a foreground `docker run` would delay cleanup on Ctrl-C
#    until the whole suite had finished.
docker run --rm --name "$tests" ${platform[@]+"${platform[@]}"} \
  --network "container:$db" --ipc=host \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp/home -e CI=true \
  -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
  -e DATABASE_URL="postgres://london_cinema:$password@localhost:5432/london_cinema" \
  -e NODE_VERSION="$node_version" \
  -v "$work/app:/app" -w /app \
  "$playwright_image" \
  bash -euo pipefail -c '
    arch=$(uname -m); case $arch in x86_64) arch=x64;; aarch64) arch=arm64;; esac
    tarball="node-v$NODE_VERSION-linux-$arch.tar.gz"
    mkdir -p /tmp/node /tmp/home
    cd /tmp
    curl -fsSLO "https://nodejs.org/dist/v$NODE_VERSION/$tarball"
    curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | grep " $tarball\$" | sha256sum -c - >/dev/null
    tar -xzf "$tarball" -C /tmp/node --strip-components=1
    export PATH="/tmp/node/bin:$PATH"
    corepack enable --install-directory /tmp/node/bin >/dev/null
    cd /app
    echo "ci-local: node $(node -v), pnpm $(pnpm -v)"
    pnpm install --frozen-lockfile --reporter=silent
    pnpm exec playwright test "$@"
  ' ci-local "$@" &
wait $!
