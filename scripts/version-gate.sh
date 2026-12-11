#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 9 ]]; then
  echo "Usage: $0 <impact.json> <baseline-version> <candidate-version> <api-result> <spec-sha256> <config-sha256> <source-tree-sha256> <spec-bump> <commit-bump>" >&2
  exit 2
fi
impact=$1 baseline=$2 candidate=$3 api_result=$4 spec_sha=$5 config_sha=$6 source_sha=$7 spec_bump=$8 commit_bump=$9
[[ -f "$impact" ]] || { echo "Missing reviewed version-impact evidence: $impact" >&2; exit 1; }
[[ "$spec_sha" =~ ^[0-9a-f]{64}$ && "$config_sha" =~ ^[0-9a-f]{64}$ && "$source_sha" =~ ^[0-9a-f]{64}$ ]]
[[ "$baseline" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$ ]]
[[ "$candidate" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$ ]]

baseline_version=$(jq -er '.baselineVersion | strings' "$impact")
[[ "$baseline_version" == "$baseline" ]] || { echo 'Evidence baseline version mismatch' >&2; exit 1; }
[[ "$(jq -er '.reviewed == true' "$impact")" == true ]] || { echo 'Version impact is not reviewed' >&2; exit 1; }
[[ "$(jq -er '.specSha256 | strings' "$impact")" == "$spec_sha" ]] || { echo 'Evidence spec bundle mismatch' >&2; exit 1; }
[[ "$(jq -er '.configurationSha256 | strings' "$impact")" == "$config_sha" ]] || { echo 'Evidence generator/configuration mismatch' >&2; exit 1; }
[[ "$(jq -er '.sourceTreeSha256 | strings' "$impact")" == "$source_sha" ]] || { echo 'Evidence SDK source tree mismatch' >&2; exit 1; }
required=$(jq -er '.requiredBump | strings' "$impact")
[[ "$required" =~ ^(patch|minor|major)$ ]] || { echo "Invalid requiredBump: $required" >&2; exit 1; }
for bump in "$spec_bump" "$commit_bump"; do
  case "$bump" in
    major) required=major ;;
    minor) [[ "$required" == major ]] || required=minor ;;
    patch|none) ;;
    *) echo "Invalid bump: $bump" >&2; exit 1 ;;
  esac
done
case "$api_result" in
  compatible) ;;
  breaking) required=major ;;
  *) echo "API comparison did not produce a compatibility diagnosis: $api_result" >&2; exit 1 ;;
esac
oldmajor=${baseline%%.*}; rest=${baseline#*.}; oldminor=${rest%%.*}; oldpatch=${rest#*.}; oldpatch=${oldpatch%%-*}
major=${candidate%%.*}; rest=${candidate#*.}; minor=${rest%%.*}; patch=${rest#*.}; patch=${patch%%-*}
case "$required" in
  major) (( major > oldmajor )) || { echo "Candidate must increment major above $baseline" >&2; exit 1; } ;;
  minor) (( major > oldmajor || (major == oldmajor && minor > oldminor) )) || { echo "Candidate must increment minor above $baseline" >&2; exit 1; } ;;
  patch) (( major > oldmajor || (major == oldmajor && minor > oldminor) || (major == oldmajor && minor == oldminor && patch > oldpatch) )) || { echo "Candidate must advance $baseline" >&2; exit 1; } ;;
esac
printf 'required_bump=%s\n' "$required"
