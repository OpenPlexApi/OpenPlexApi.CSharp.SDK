# OpenPlexApi C# SDK
`OpenPlexApi` is the C# SDK for the [canonical combined OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). The checked-in `Sdk/` tree is the previous snapshot, not the output of the configuration below.

## Build locally

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

### Native Kiota validation

With the .NET 10 SDK, restore the pinned tool and generate from the referenced `plex-open-api.yaml` bundle into a disposable directory:

```sh
dotnet tool restore
dotnet kiota generate --language csharp --exclude-backward-compatible \
  --openapi path/to/plex-open-api.yaml --class-name OpenPlexClient --namespace-name OpenPlexApi \
  --output obj/kiota-validation \
  -m application/json -m application/xml -m text/xml -m text/event-stream \
  -m 'text/plain;q=0.9' -m 'application/x-www-form-urlencoded;q=0.2' -m 'multipart/form-data;q=0.1'
```

Do not use the validation output as a client: Kiota currently uses a shared base URL for all operations, including Plex-hosted operations with their own servers. It also emits sub-namespaces and does not provide Plex WebSocket or XML decoding support with these settings.

## Spec updates

**Releases are on hold** until native Kiota preserves operation destinations, the required public API shape, and the documented response transports. Do not patch generated source or change Plex wire definitions to avoid these limitations.

For a source-only validation artifact, run the workflow with the ID of a successful spec `master` validation run. This builds untouched Kiota output without packing or publishing it. A successful build does not verify wire compatibility.

When releases resume, commit the exact generated source, tag that commit, and attach its built package to the GitHub prerelease before publishing the same package to NuGet.
