# OpenPlexApi C# SDK

[![NuGet](https://img.shields.io/nuget/vpre/OpenPlexApi?label=NuGet)](https://www.nuget.org/packages/OpenPlexApi)

`OpenPlexApi` is a .NET 10 client library for Plex Media Server (PMS) and Plex-hosted services. [OpenAPI Generator](https://openapi-generator.tech/) (`csharp`, `generichost`) with custom templates generates the client from the [combined OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). One referenced OpenAPI bundle produces one generated SDK and one NuGet package; there are no separate PMS and Plex.tv packages.

Browse the [OpenPlex API reference](https://openplexapi.github.io/OpenPlexApi.Specification/docs/) for endpoints, authentication requirements, and response schemas.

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

The examples below use the SDK published at [NuGet](https://www.nuget.org/packages/OpenPlexApi). Published package versions are independent of the specification version. Check the package page for the version currently available; the C# SDK has been verified against OpenPlex API specification 0.3.2.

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

Subtitle stream scores retain the existing nullable decimal API. Generation maps the wire number/string union to decimal, and serializer options accept quoted numeric values. The library-listing acceptance fixture covers both encodings, including scores above 100; no score scale is assumed.

## Spec updates and releases

`.github/workflows/candidate.yml` creates a candidate from an immutable published spec tag, checks its bundle checksum, generates the SDK, and compares generated source trees against the previous tag. It runs the local HTTP behavior harness, packs the package, and records the SDK source, configuration, package, and README digests in a generation manifest. The workflow labels a changed candidate `ready`; it does not run ApiCompat or enforce a reviewed version-impact file.

Merging a release proposal does not publish. A maintainer manually starts `.github/workflows/publish.yml` on the default branch with the exact successful candidate run ID, attempt, and package version. The publish workflow checks the candidate artifact, verifies package and README digests, confirms the README matches the source at the candidate commit, and uses the candidate's generated source without regenerating it.

### Activation prerequisites

- Confirm the repository default branch is `master`, and protect its candidate/publish workflows. Candidate runs require public read access to the OpenPlexApi specification release and bundle checksum asset `plex-open-api.yaml.sha256`.
- Configure the NuGet Trusted Publisher for this repository/workflow and set repository variable `NUGET_USER` to the NuGet account identity. Without that identity or an OIDC trust relationship, NuGet publication will fail; no credentials are stored in the repository.
- Enable the release-please workflow's GitHub token permissions (`contents: write`, `pull-requests: write`) and allow its release proposal PRs. Publishing requires `contents: write` and NuGet OIDC login.
- Set repository secret `RELEASE_TOKEN` to a fine-grained personal access token with `Contents: read and write` permission restricted to `OpenPlexApi/OpenPlexApi.Specification`; it is used only to send completion `repository_dispatch` events. No GitHub App credentials are used.
- Candidate artifacts are retained by GitHub Actions for 90 days. Start publication before expiry. The candidate must complete successfully and include the manifest; publication is bound to the exact workflow run ID and SDK version.
