# OpenPlexApi C# SDK
`OpenPlexApi` is one NuGet package generated from the full [OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). All SDK types use the `OpenPlexApi` namespace. `OpenPlexClient.MediaServer` is a `PlexMediaServerClient` for your server; `OpenPlexClient.Services` is a `PlexServicesClient` for Plex-hosted APIs.

## Build locally

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

To regenerate `Sdk/`, use Node.js 24 and Bun 1.4.5. Download `plex-open-api.yaml` and its checksum from a published spec release, verify the checksum, and run `bun run generate.mjs path/to/plex-open-api.yaml`.

Use `PlexAuthentication.CreateAdapter` to construct the Kiota adapter for `OpenPlexClient`. Configure credentials by exact origin: give PMS its server token, and give only the Plex-hosted origins you need the account token. The adapter disables redirects and replaces any request-level `X-Plex-Token` with the token configured for that origin. Dispose the adapter when finished.

## Spec updates

On a tagged spec release, **Build and publish C# SDK** verifies the bundle checksum, generates and packs the unified SDK, then commits the generated C# to the default branch and tags that commit. The GitHub prerelease contains the `.nupkg` and GitHub's source archives for that tag. A spec release such as `v1.2.3` produces SDK tag `v1.2.3-preview` and package version `1.2.3-preview`. NuGet publishes the same package asset from that GitHub release.

For an artifact-only build before a spec release, run the workflow with the ID of a successful spec `master` validation run. NuGet publishing is off by default: enable it for release events with `PUBLISH_TO_NUGET=true`, or opt in on a manual run with a published spec tag.

Generation checks the method and destination of every operation, and rejects changes that move or remove checked-in generated types. CI also runs a transport-level smoke test before packing. XML-only responses and the PMS event stream are exposed as streams. These checks do not replace live Plex conformance testing.

The publish job uses NuGet.org Trusted Publishing. Configure a policy for `OpenPlexApi/OpenPlexApi.CSharp.SDK`, workflow `regenerate.yml`, and package glob `OpenPlexApi`, with permission to push new packages and versions. Leave the environment blank and set the repository's `NUGET_USER` Actions variable to the NuGet.org profile username authorized by that policy. No stored NuGet API key is required.
