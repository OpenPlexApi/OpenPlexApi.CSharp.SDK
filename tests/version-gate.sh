#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
spec=$(printf spec | sha256sum | cut -d' ' -f1)
config=$(printf config | sha256sum | cut -d' ' -f1)
source=$(printf source | sha256sum | cut -d' ' -f1)
write_evidence() { jq -n --arg baseline "$1" --arg bump "$2" --arg spec "$spec" --arg config "$config" --arg source "$source" '{baselineVersion:$baseline,requiredBump:$bump,reviewed:true,specSha256:$spec,configurationSha256:$config,sourceTreeSha256:$source}' > "$tmp/impact.json"; }
gate() { bash "$root/scripts/version-gate.sh" "$tmp/impact.json" "$1" "$2" "$3" "$spec" "$config" "$source" "$4" "${5:-none}" >/dev/null; }
write_evidence 1.2.3 minor minor
gate 1.2.3 1.3.0 compatible patch
write_evidence 1.2.3 patch patch
gate 1.2.3 1.2.4 compatible patch
write_evidence 1.2.3 patch minor
! gate 1.2.3 1.2.4 compatible minor
gate 1.2.3 1.3.0 compatible minor
! gate 1.2.3 1.2.3 compatible patch
! gate 1.2.3 1.2.4 breaking patch
write_evidence 1.2.3 major patch
gate 1.2.3 2.0.0 breaking patch
! bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.2 2.0.0 breaking "$spec" "$config" "$source" patch none >/dev/null
! bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.3 2.0.0 breaking "$spec" "$config" "$(printf other | sha256sum | cut -d' ' -f1)" patch none >/dev/null
! bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.3 2.0.0 tool-error "$spec" "$config" "$source" patch none >/dev/null
write_evidence 1.2.3 patch
gate 1.2.3 2.0.0 breaking none
! gate 1.2.3 1.2.4 compatible none minor
gate 1.2.3 1.3.0 compatible none minor
! gate 1.2.3 1.3.0 compatible major none
echo 'Version gate tests passed.'
