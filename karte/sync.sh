#!/usr/bin/env bash
# Moves the map commits of the current branch onto a new Karakeep release.
#   karte/sync.sh v0.37.0
# Exit 2: conflict, the branch is left unchanged.
set -euo pipefail

new="$1"
old="$(cat karte/base-tag)"
lock_cmd="${LOCK_CMD:-pnpm install --lockfile-only}"

[ "$new" = "$old" ] && exit 0
git rev-parse --verify --quiet "$new^{commit}" >/dev/null || { echo "Unknown release: $new"; exit 1; }

if ! git rebase --onto "$new" "$old" >/dev/null 2>&1; then
    while [ -d "$(git rev-parse --git-path rebase-merge)" ]; do
        conflicts="$(git diff --name-only --diff-filter=U)"
        if [ "$conflicts" != "pnpm-lock.yaml" ]; then
            echo "Conflict while moving to $new:"
            echo "$conflicts"
            git rebase --abort
            exit 2
        fi
        # Take the release's lockfile and add our dependencies to it again.
        git checkout --ours pnpm-lock.yaml
        eval "$lock_cmd"
        git add pnpm-lock.yaml
        GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 || true
    done
fi

# A rebase that refused to start must not be recorded as done.
git merge-base --is-ancestor "$new" HEAD || { echo "Could not move to $new"; exit 1; }
echo "$new" >karte/base-tag
git commit -qam "chore(karte): move to $new"
