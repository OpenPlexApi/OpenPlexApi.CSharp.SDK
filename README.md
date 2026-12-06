# OpenPlexApi C# SDK
`OpenPlexApi` is the C# SDK for the [canonical combined OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). The checked-in `src/` snapshot is untouched Kiota output from [spec validation run 47580944628](https://github.com/OpenPlexApi/OpenPlexApi.Specification/actions/runs/47580944628), not a new SDK release.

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

### Configure destinations and credentials

Generate one `OpenPlexClient` type, then create a separate instance and request adapter for each effective base URL you need. Set the adapter's `BaseUrl` before constructing the client; do not use Kiota's generated default or mutate a shared adapter between calls. Every instance exposes every generated operation and will not select the correct server for you.

| Operations | Adapter base URL |
| --- | --- |
| Plex Media Server | Your PMS origin |
| Plex.tv v2 (for example, `/resources`) | `https://plex.tv/api/v2` |
| Legacy Plex.tv operations under the `/api` base (for example, `/users`) | `https://plex.tv/api` |
| Plex.tv operations whose paths already include the prefix (for example, `/api/resources` or `/api/v2/user/webhooks`) | `https://plex.tv` |
| Plex Discover | `https://discover.provider.plex.tv` |
| Plex Client Identity | `https://clients.plex.tv/api/v2` |

Use the operation's effective `servers` declaration, not its tag, to pick the adapter. Scope authentication to the exact intended origin, use separate PMS and Plex account credentials, and disable automatic redirects on authenticated transports. Do not share a default `X-Plex-Token` header across clients.

Native Kiota sub-namespaces and request builders are expected. The stock SDK does not support XML decoding or WebSocket upgrades, even when it emits methods for those operations. HTTP event streams are separate from WebSockets.

## Spec updates

The workflow generates and packs the untouched SDK from a successful spec `master` validation run. To dry-run it, supply that run ID and leave **publish** off. You can also supply a published spec tag to test the preview package version; the tag must point to the exact commit validated by that run. The workflow uploads the generated C# and `.nupkg` as an Actions artifact without tagging or publishing.

Renovate is configured to propose stable updates to the pinned Kiota tool without automerging. Enable the [Renovate GitHub App](https://github.com/apps/renovate) for this repository if it is not already installed. A pull request that changes the pin runs the same native generation and build against the latest successful full-spec validation artifact from spec `master`. Review the generated output before merging; this check does not verify wire compatibility.

Release only after verifying the candidate's request destinations, credential isolation, JSON decoding, and HTTP streaming. To publish, explicitly enable **publish** on the SDK default branch and supply the matching spec tag and validation run ID. The workflow commits the generated `src/`, tags the commit, attaches the package to the GitHub prerelease, and verifies that the asset is byte-identical to the build before publishing it through NuGet Trusted Publishing (`NUGET_USER`). It refuses to overwrite an existing tag or package. Compilation and packaging do not verify wire compatibility.
