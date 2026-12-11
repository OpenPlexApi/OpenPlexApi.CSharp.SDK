#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPEC_PATH="${1:-}"
OUTPUT_DIR="${2:-$REPO_ROOT/src}"

if [[ -z "$SPEC_PATH" ]]; then
  echo "Usage: $0 <path-to-plex-open-api.yaml> [output-dir]" >&2
  exit 1
fi

if [[ ! -f "$SPEC_PATH" ]]; then
  echo "OpenAPI specification not found: $SPEC_PATH" >&2
  exit 1
fi

OPENAPI_GENERATOR_VERSION="7.28.0"
OPENAPI_GENERATOR_SHA256="5790e99b92fb0d3c423aebe524222fbb7b835e7088bafcc4f241f93f73845b00"
OPENAPI_GENERATOR_URL="https://repo1.maven.org/maven2/org/openapitools/openapi-generator-cli/${OPENAPI_GENERATOR_VERSION}/openapi-generator-cli-${OPENAPI_GENERATOR_VERSION}.jar"

JAR_PATH="${OPENAPI_GENERATOR_JAR:-$REPO_ROOT/obj/tools/openapi-generator-cli-${OPENAPI_GENERATOR_VERSION}.jar}"

if [[ ! -f "$JAR_PATH" ]]; then
  mkdir -p "$(dirname "$JAR_PATH")"
  curl -fsSL "$OPENAPI_GENERATOR_URL" -o "$JAR_PATH"
fi

printf '%s  %s\n' "$OPENAPI_GENERATOR_SHA256" "$JAR_PATH" | sha256sum --check -

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/openplexapi-gen.XXXXXX")"

java -jar "$JAR_PATH" generate \
  -i "$SPEC_PATH" \
  -g csharp \
  --library generichost \
  -o "$WORK_DIR" \
  -t "$REPO_ROOT/templates" \
  --additional-properties=packageName=OpenPlexApi,targetFramework=net10.0,nullableReferenceTypes=true,useDateTimeOffset=true,hideGenerationTimestamp=true \
  --model-name-mappings Stream=PlexStream,Error=PlexApiError,MediaContainer=PlexMediaContainer \
  --name-mappings Guid=ExternalGuids,Rating=ExternalRatings \
  --schema-mappings plexDevice-createdAt=DateTimeOffset,plexDevice-lastSeenAt=DateTimeOffset,getServerResources_includeHttps_parameter=int,stream-score=decimal \
  --inline-schema-options RESOLVE_INLINE_ENUMS=true \
  --global-property apiTests=false,modelTests=false,apiDocs=false,modelDocs=false

mkdir -p "$OUTPUT_DIR"
rsync -r --delete \
  --exclude='OpenPlexApi.csproj' \
  --exclude='README.md' \
  --exclude='Extensions/IHttpClientBuilderExtensions.cs' \
  "$WORK_DIR/src/OpenPlexApi/" "$OUTPUT_DIR/"
