#!/usr/bin/env bash
# Tests karte/sync.sh against throwaway repositories.
set -euo pipefail
SYNC="$(cd "$(dirname "$0")" && pwd)/sync.sh"
fail() { echo "FAIL: $*"; exit 1; }
commit() { git add -A && git commit -qm "$1"; }

setup() {
    dir=$(mktemp -d) && cd "$dir"
    git init -q . && git config user.email t@example.com && git config user.name t && git config core.autocrlf false
    mkdir karte && echo one >app.txt && echo lock-1 >pnpm-lock.yaml && commit base && git tag v1
    git switch -qc karte && echo v1 >karte/base-tag && echo map >map.txt && echo lock-map >pnpm-lock.yaml && commit map
    git switch -qc upstream v1
}
release() { commit release && git tag v2 && git switch -q karte; }

# clean update, including a lockfile conflict that gets regenerated
setup && echo two >app.txt && echo lock-2 >pnpm-lock.yaml && release
LOCK_CMD='echo lock-regenerated >pnpm-lock.yaml' bash "$SYNC" v2 >/dev/null || fail "clean update exited $?"
[ "$(cat karte/base-tag)" = v2 ] || fail "base-tag not updated"
[ "$(cat app.txt)" = two ] && [ "$(cat map.txt)" = map ] || fail "content lost"
[ "$(cat pnpm-lock.yaml)" = lock-regenerated ] || fail "lockfile not regenerated"
[ -z "$(git status --porcelain)" ] || fail "dirty tree"

# real conflict: exit 2 and nothing changes
setup && echo upstream >map.txt && release
before=$(git rev-parse HEAD)
code=0; bash "$SYNC" v2 >/dev/null 2>&1 || code=$?
[ "$code" = 2 ] || fail "conflict exited $code"
[ "$(git rev-parse HEAD)" = "$before" ] && [ "$(cat karte/base-tag)" = v1 ] || fail "branch changed"
[ "$(git branch --show-current)" = karte ] || fail "rebase left open"

# unknown release: fails and changes nothing
setup && echo two >app.txt && release
before=$(git rev-parse HEAD)
bash "$SYNC" v9 >/dev/null 2>&1 && fail "unknown release accepted"
[ "$(git rev-parse HEAD)" = "$before" ] && [ "$(cat karte/base-tag)" = v1 ] || fail "branch changed on unknown release"

echo "sync.test.sh: ok"
