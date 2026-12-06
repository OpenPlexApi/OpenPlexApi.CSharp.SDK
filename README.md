# OpenPlexApi C# SDK

[![NuGet](https://img.shields.io/nuget/vpre/OpenPlexApi?label=NuGet)](https://www.nuget.org/packages/OpenPlexApi)

`OpenPlexApi` is a .NET 10 client library for Plex Media Server (PMS) and Plex-hosted services. [Microsoft Kiota](https://learn.microsoft.com/en-us/openapi/kiota/) generates the client from the [combined OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). One referenced OpenAPI bundle produces one generated SDK and one NuGet package; there are no separate PMS and Plex.tv packages.

The [`src/`](src/) snapshot on `master` is untouched Kiota output from [spec validation run 47580944628](https://github.com/OpenPlexApi/OpenPlexApi.Specification/actions/runs/47580944628). The examples below use the native Kiota API, **not** the earlier `0.2.0-preview` pilot, which has a smaller and different API surface. Consult the [SDK Releases page](https://github.com/OpenPlexApi/OpenPlexApi.CSharp.SDK/releases) for version-specific source.

## Install or build

The published pilot can be installed from NuGet:

```sh
dotnet add package OpenPlexApi --version 0.2.0-preview
```

To run the native client examples from `master`, clone this repository and reference the root `OpenPlexApi.CSharp.csproj` from your .NET 10 application instead of installing the pilot.

### Build the checked-in source

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

## Example: PMS identity and Plex.tv resources

`OpenPlexClient` exposes fluent request builders. The builder chain selects the route, `GetAsync` sends the HTTP request, and the request configuration supplies query parameters and headers. To inspect the method and URI without sending it, call the builder's `ToGetRequestInformation()` instead.

Set `PMS_URL` to your authorized PMS HTTPS origin. Supply `PMS_TOKEN` and `PLEX_ACCOUNT_TOKEN` from your local secret store or environment. Use the server-specific token for a shared PMS and the account token for Plex.tv. Do not log resource response bodies: they can contain credentials and private connection details.

```csharp
using System;
using System.Net.Http;
using System.Threading;
using Microsoft.Kiota.Abstractions.Authentication;
using Microsoft.Kiota.Http.HttpClientLibrary;
using OpenPlexApi;

var pmsUrl = Required("PMS_URL").TrimEnd('/');
var pmsToken = Required("PMS_TOKEN");
var accountToken = Required("PLEX_ACCOUNT_TOKEN");
const string clientId = "my-openplex-example"; // Use a stable ID for your application.

using var pmsHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false });
using var plexHttp = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false });
using var pmsAdapter = new HttpClientRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: pmsHttp)
    { BaseUrl = pmsUrl };
using var plexAdapter = new HttpClientRequestAdapter(new AnonymousAuthenticationProvider(), httpClient: plexHttp)
    { BaseUrl = "https://plex.tv/api/v2" };
var pms = new OpenPlexClient(pmsAdapter);
var plex = new OpenPlexClient(plexAdapter);
using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));

var identity = await pms.Identity.GetAsync(request =>
{
    request.Headers.Add("X-Plex-Client-Identifier", clientId);
    request.Headers.Add("X-Plex-Token", pmsToken);
}, timeout.Token);
Console.WriteLine($"PMS version: {identity?.MediaContainer?.Version}");

var resources = await plex.Resources.GetAsync(request =>
{
    request.QueryParameters.IncludeHttps = "1";
    request.Headers.Add("X-Plex-Client-Identifier", clientId);
    request.Headers.Add("X-Plex-Token", accountToken);
}, timeout.Token);
Console.WriteLine($"Plex resources: {resources?.Count ?? 0}");

static string Required(string name) => Environment.GetEnvironmentVariable(name)
    ?? throw new InvalidOperationException($"Set {name} before running this example.");
```

The anonymous provider adds no credentials automatically; the example attaches the appropriate `X-Plex-Token` to each request. If your application uses its own authentication provider, enforce the destination before it attaches credentials, especially for raw request URLs. Setting `BaseUrl` is not an authentication boundary.

## Regenerate and validate

With the .NET 10 SDK, restore the pinned tool and generate from the referenced `plex-open-api.yaml` bundle into a disposable directory:

```sh
dotnet tool restore
dotnet kiota generate --language csharp --exclude-backward-compatible \
  --openapi path/to/plex-open-api.yaml --class-name OpenPlexClient --namespace-name OpenPlexApi \
  --output obj/kiota-validation \
  -m application/json -m application/xml -m text/xml -m text/event-stream \
  -m 'text/plain;q=0.9' -m 'application/x-www-form-urlencoded;q=0.2' -m 'multipart/form-data;q=0.1'
```

## Configure destinations and credentials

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

### Coverage and limitations

- The native candidate matched all 407 HTTP methods and path templates in its input bundle. That is generation coverage, not live conformance. Representative loopback checks covered PMS and Plex.tv JSON decoding, separate destinations and test tokens, a legacy path with `/api` exactly once, and SSE event bytes.
- Native sub-namespaces and request builders are expected. Successful responses and errors are handled according to the generated operation; some error responses do not have a generated typed model.
- **XML decoding and WebSocket upgrades are not supported by the stock SDK.** An emitted method is not proof that its response format works. The specification still documents both. The PMS EventSource operation is a separate HTTP stream: it requests `text/event-stream` and returns a byte stream, not parsed events.

## Spec updates

A spec release publishes the canonical bundle and checksum upstream; it does not automatically publish a corresponding SDK package.

The workflow generates and packs the untouched SDK from a successful spec `master` validation run. To dry-run it, supply that run ID and leave **publish** off. You can also supply a published spec tag to test the preview package version; the tag must point to the exact commit validated by that run. The workflow uploads the generated C# and `.nupkg` as an Actions artifact without tagging or publishing.

Renovate is configured to propose stable updates to the pinned Kiota tool without automerging. Enable the [Renovate GitHub App](https://github.com/apps/renovate) for this repository if it is not already installed. A pull request that changes the pin runs the same native generation and build against the latest successful full-spec validation artifact from spec `master`. Review the generated output before merging; this check does not verify wire compatibility.

Release only after verifying the candidate's request destinations, credential isolation, JSON decoding, and HTTP streaming. To publish, explicitly enable **publish** on the SDK default branch and supply the matching spec tag and validation run ID. The workflow commits the generated `src/`, tags the commit, attaches the package to the GitHub prerelease, and verifies that the asset is byte-identical to the build before publishing it through NuGet Trusted Publishing (`NUGET_USER`). It refuses to overwrite an existing tag or package. Compilation and packaging do not verify wire compatibility.
