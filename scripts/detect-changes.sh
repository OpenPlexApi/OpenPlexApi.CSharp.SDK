#!/usr/bin/env bash
set -euo pipefail
baseline=$1
if ! git rev-parse --verify "$baseline^{commit}" >/dev/null 2>&1; then
  echo changed=true
  exit 0
fi
snapshot=$(mktemp -d)
trap 'rm -rf "$snapshot"' EXIT
git archive "$baseline" src | tar -x -C "$snapshot"
previous=$(cd "$snapshot/src" && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1)
current=$(cd src && find . -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1)
if [[ "$previous" == "$current" ]] && git diff --quiet "$baseline" HEAD -- OpenPlexApi.CSharp.csproj README.md scripts/generate.sh templates; then
  echo changed=false
else
  echo changed=true
fi
