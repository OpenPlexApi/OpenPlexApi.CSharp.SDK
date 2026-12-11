#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
workspace=$(mktemp -d)
trap 'rm -rf "$workspace"' EXIT
cd "$workspace"
git init -q
git config user.name test
git config user.email test@example.test
mkdir src scripts templates
printf 'class Original {}\n' > src/Model.cs
printf '<Project />\n' > OpenPlexApi.CSharp.csproj
printf 'generate\n' > scripts/generate.sh
printf 'template\n' > templates/model.mustache
git add .
git commit -qm initial
git tag v1.2.3
test "$(bash "$root/scripts/detect-changes.sh" v1.2.3)" = changed=false
printf 'review metadata\n' > version-impact.json
git add version-impact.json
git commit -qm 'docs: review candidate'
test "$(bash "$root/scripts/detect-changes.sh" v1.2.3)" = changed=false
printf 'class Changed {}\n' > src/Model.cs
test "$(bash "$root/scripts/detect-changes.sh" v1.2.3)" = changed=true
git restore src/Model.cs
printf '<Project><Dependency /></Project>\n' > OpenPlexApi.CSharp.csproj
git add OpenPlexApi.CSharp.csproj
git commit -qm 'fix: update dependency'
test "$(bash "$root/scripts/detect-changes.sh" v1.2.3)" = changed=true
echo 'No-change source and dependency scenarios passed.'
