# OpenPlexApi C# SDK

[![NuGet](https://img.shields.io/nuget/vpre/OpenPlexApi?label=NuGet)](https://www.nuget.org/packages/OpenPlexApi)

`OpenPlexApi` is a .NET 10 client library for Plex Media Server (PMS) and Plex-hosted services. [OpenAPI Generator](https://openapi-generator.tech/) (`csharp`, `generichost`) with custom templates generates the client from the [combined OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). One referenced OpenAPI bundle produces one generated SDK and one NuGet package; there are no separate PMS and Plex.tv packages.

## Key design

- **Single root facade (`IPlexClient` / `PlexClient`)** exposing every API group (`General`, `Library`, `Content`, `Transcoder`, `PlexTvV2Authentication`, `PlexTvV2Plex`, etc.) over one caller-owned `HttpClient`.
- **Client-scoped credentials**: `X-Plex-Token` and `X-Plex-Client-Identifier` are configured once at `PlexClient` instantiation instead of being passed to every endpoint method.
- **Generic response contract**: body-bearing operations return `Task<IApiResponse<T>>` with lazy `Deserialize()`; bodyless operations return `Task<IApiResponse>`.
- **Per-request hook**: an optional `Action<HttpRequestMessage>? configureRequest` callback allows callers to attach timeouts, retry metadata, or extra query parameters without stacking extra `HttpClient` wrappers.

## Install or build

Install the prerelease package from NuGet:

```sh
dotnet add package OpenPlexApi --prerelease
```

### Build the checked-in source

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

## Example: PMS identity and Plex.tv resources

Create a separate `PlexClient` instance (and `HttpClient` with the matching `BaseAddress`) for each destination. Supply `PMS_TOKEN` and `PLEX_ACCOUNT_TOKEN` from your local secret store or environment.

```csharp
using System;
using System.Net.Http;
using System.Threading;
using OpenPlexApi.Client;

var pmsUrl = Required("PMS_URL").TrimEnd('/');
var pmsToken = Required("PMS_TOKEN");
var accountToken = Required("PLEX_ACCOUNT_TOKEN");
const string clientId = "my-openplex-example"; // Use a stable ID for your application.

using var pmsHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
{
    BaseAddress = new Uri(pmsUrl),
    Timeout = TimeSpan.FromSeconds(15),
};
using var plexHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
{
    BaseAddress = new Uri("https://plex.tv/api/v2"),
    Timeout = TimeSpan.FromSeconds(15),
};

using var pms = new PlexClient(pmsHttp, pmsToken, clientId);
using var plex = new PlexClient(plexHttp, accountToken, clientId);

var identityResponse = await pms.General.GetIdentityAsync(CancellationToken.None);
var identity = identityResponse.Deserialize();
Console.WriteLine($"PMS version: {identity?.MediaContainer?.Version}");

var resourcesResponse = await plex.PlexTvV2Plex.GetServerResourcesAsync(
    includeHttps: 1,
    cancellationToken: CancellationToken.None
);
var resources = resourcesResponse.Deserialize();
Console.WriteLine($"Plex resources: {resources?.Count ?? 0}");

static string Required(string name) =>
    Environment.GetEnvironmentVariable(name)
    ?? throw new InvalidOperationException($"Set {name} before running this example.");
```

## Regenerate and validate

With Java 21+ and the .NET 10 SDK installed, run `scripts/generate.sh` against a bundled `plex-open-api.yaml`:

```sh
bash scripts/generate.sh path/to/plex-open-api.yaml src
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

`scripts/generate.sh` downloads and SHA-256 verifies the pinned OpenAPI Generator CLI `7.28.0` JAR into `obj/tools/` (or reuses a local JAR specified via `OPENAPI_GENERATOR_JAR`).

## Configure destinations and credentials

| Operations | `HttpClient.BaseAddress` |
| --- | --- |
| Plex Media Server | Your PMS origin |
| Plex.tv v2 (for example, `/resources`) | `https://plex.tv/api/v2` |
| Legacy Plex.tv operations under `/api` (for example, `/users`) | `https://plex.tv/api` |
| Plex.tv operations whose paths already include the prefix (for example, `/api/resources`) | `https://plex.tv` |
| Plex Discover | `https://discover.provider.plex.tv` |
| Plex Client Identity | `https://clients.plex.tv/api/v2` |

Scope authentication to the exact intended origin, use separate PMS and Plex account credentials, and disable automatic redirects on authenticated transports.

### Limitations

- **XML decoding and WebSocket upgrades are not supported by the stock SDK.** The specification still documents both.

## Spec updates and releases

`.github/workflows/regenerate.yml` downloads the validated `plex-open-api.yaml` bundle from a successful `OpenPlexApi/OpenPlexApi.Specification` `validate.yml` run, runs `scripts/generate.sh`, and packs `OpenPlexApi.CSharp.csproj`.

To publish a release, trigger `workflow_dispatch` on `master` with `publish: true` and the matching `validation_run` and `spec_tag`. The workflow commits the generated `src/`, creates tag `v<version>`, attaches the `.nupkg` to the GitHub prerelease, verifies the SHA-256 checksum, and publishes to NuGet via Trusted Publishing (`NUGET_USER`).
