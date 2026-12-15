#!/usr/bin/env bash
# Rolls out the team area API and the MCP server on the server.
#
# This file is the forced command of the API deploy key: whatever the GitHub
# Actions runner sends, only this script runs. The runner sends "<mode> <commit>"
# and SSH passes it in SSH_ORIGINAL_COMMAND.
#
#   check   reports what would change, changes nothing
#   deploy  moves the clone to <commit>, rebuilds the containers, migrates
#
# Installed by hand as /opt/voice-agent/deploy.sh (see docs/SETUP.md), so a
# commit cannot change what the key is allowed to do.
set -euo pipefail

base=/opt/voice-agent
repo="$base/repo"
compose=(sudo -n /usr/bin/docker compose -f "$base/compose.yaml")

read -r mode commit extra <<< "${SSH_ORIGINAL_COMMAND:-}"
if [[ "$mode" != check && "$mode" != deploy ]] || [[ ! "$commit" =~ ^[0-9a-f]{40}$ ]] || [[ -n "${extra:-}" ]]; then
  echo "usage: check|deploy <40 character commit>" >&2
  exit 2
fi

# Changes made by hand on the server would be overwritten or block the merge.
if [[ -n "$(git -C "$repo" status --porcelain --untracked-files=no)" ]]; then
  echo "Tracked files in $repo were changed on the server, stopping." >&2
  exit 1
fi

git -C "$repo" fetch --quiet origin main

# Only commits that are on main at GitHub, and only forward.
if ! git -C "$repo" merge-base --is-ancestor "$commit" origin/main; then
  echo "$commit is not on origin/main, stopping." >&2
  exit 1
fi
if ! git -C "$repo" merge-base --is-ancestor HEAD "$commit"; then
  echo "$commit is not ahead of the deployed commit, stopping." >&2
  exit 1
fi

current=$(git -C "$repo" rev-parse HEAD)
echo "Deployed: $current"
echo "Target:   $commit"
git -C "$repo" diff --stat "$current" "$commit" -- api mcp_server server/compose.yaml deploy

# SQL migrations stay a manual step and run before the code that needs them.
# sql_applied lists every file from sql/ that has been run on this server.
missing=$(comm -23 \
  <(git -C "$repo" ls-tree -r --name-only "$commit" -- sql | sort) \
  <(sort "$base/sql_applied"))
if [[ -n "$missing" ]]; then
  echo "SQL migrations not run yet. Run them by hand, then add them to $base/sql_applied:" >&2
  echo "$missing" >&2
  exit 1
fi

if ! git -C "$repo" show "$commit:deploy/deploy.sh" | cmp -s - "$base/deploy.sh"; then
  echo "Note: deploy/deploy.sh changed in the repository, install the new version by hand."
fi

if ! git -C "$repo" show "$commit:server/compose.yaml" | diff -u "$base/compose.yaml" -; then
  echo "compose.yaml will be replaced by the version above."
fi

if [[ "$mode" == check ]]; then
  echo "Check only, nothing was changed."
  exit 0
fi

git -C "$repo" merge --ff-only --quiet "$commit"
cp "$repo/server/compose.yaml" "$base/compose.yaml"

# The next four run on every deploy, even without changes, so a re-run of a
# deploy that failed halfway finishes the job.
"${compose[@]}" config --quiet
"${compose[@]}" up --detach --build team-api
"${compose[@]}" exec -T team-api python manage.py migrate --noinput
"${compose[@]}" up --detach --build mcp

echo "Deployed $commit."
