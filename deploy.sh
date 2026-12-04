#!/usr/bin/env bash
# Build and deploy via radify. Secrets never live in this repo: Claude's login is in the server's data dir, other
# secrets go in with `radify env-set workerbee KEY=...`. Which radify server to use comes from RADIFY_SERVER,
# set in the environment or in the untracked deploy.local.env.
set -euo pipefail
cd "$(dirname "$0")"
[ -f deploy.local.env ] && . ./deploy.local.env
: "${RADIFY_SERVER:?set RADIFY_SERVER (e.g. in deploy.local.env)}"
export RADIFY_SERVER
if git grep -nIE 'sk-ant-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}' -- . ':!deploy.sh' ; then
  echo "refusing to deploy: something that looks like a token is committed" >&2; exit 1
fi
./build.sh
"${RADIFY:-$HOME/radify/bin/radify}" deploy workerbee dist
