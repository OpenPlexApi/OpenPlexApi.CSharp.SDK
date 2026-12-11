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
expect_gate_failure() { if "$@"; then echo 'Expected version gate rejection' >&2; exit 1; fi; }
write_evidence 1.2.3 minor
gate 1.2.3 1.3.0 compatible patch
write_evidence 1.2.3 patch
gate 1.2.3 1.2.4 compatible patch
write_evidence 1.2.3 patch
expect_gate_failure gate 1.2.3 1.2.4 compatible minor
gate 1.2.3 1.3.0 compatible minor
expect_gate_failure gate 1.2.3 1.2.3 compatible patch
expect_gate_failure gate 1.2.3 1.2.4 breaking patch
write_evidence 1.2.3 major
gate 1.2.3 2.0.0 breaking patch
expect_gate_failure bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.2 2.0.0 breaking "$spec" "$config" "$source" patch none
expect_gate_failure bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.3 2.0.0 breaking "$spec" "$config" "$(printf other | sha256sum | cut -d' ' -f1)" patch none
expect_gate_failure bash "$root/scripts/version-gate.sh" "$tmp/impact.json" 1.2.3 2.0.0 tool-error "$spec" "$config" "$source" patch none
write_evidence 1.2.3 patch
gate 1.2.3 2.0.0 breaking none
expect_gate_failure gate 1.2.3 1.2.4 compatible none minor
gate 1.2.3 1.3.0 compatible none minor
expect_gate_failure gate 1.2.3 1.3.0 compatible major none
echo 'Version gate tests passed.'
