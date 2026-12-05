# OpenPlexApi C# SDK
`OpenPlexApi` is one NuGet package generated from the full [OpenPlex API Specification](https://github.com/OpenPlexApi/OpenPlexApi.Specification). All SDK types use the `OpenPlexApi` namespace. `OpenPlexClient.MediaServer` is a `PlexMediaServerClient` for your server; `OpenPlexClient.Services` is a `PlexServicesClient` for Plex-hosted APIs.

## Build locally

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

To regenerate `Sdk/`, use Node.js 24 and Bun 1.4.5. Download `plex-open-api.yaml` and its checksum from a published spec release, verify the checksum, and run `bun run generate.mjs path/to/plex-open-api.yaml`.

Construct `OpenPlexClient` with a Kiota request adapter. Set the adapter's base URL to your PMS origin, without a trailing slash. Plex-hosted requests use the destinations in the spec. Use a host-scoped authentication provider: the PMS token goes only to your PMS origin, and the Plex account token goes only to the Plex hosts for which it is intended. Do not configure `X-Plex-Token` as an unconditional default header. Disable redirects unless your transport explicitly protects credentials on redirects.

## Spec updates

On a tagged spec release, **Build and publish C# SDK** verifies the bundle checksum, generates and packs the unified SDK, then commits the generated C# to the default branch and tags that commit. The GitHub prerelease contains the `.nupkg` and GitHub's source archives for that tag. A spec release such as `v1.2.3` produces SDK tag `v1.2.3-preview` and package version `1.2.3-preview`. NuGet publishes the same package asset from that GitHub release.

For an artifact-only build before a spec release, run the workflow with the ID of a successful spec `master` validation run. NuGet publishing is off by default: enable it for release events with `PUBLISH_TO_NUGET=true`, or opt in on a manual run with a published spec tag.

The publish job uses NuGet.org Trusted Publishing. Configure a policy for `OpenPlexApi/OpenPlexApi.CSharp.SDK`, workflow `regenerate.yml`, and package glob `OpenPlexApi`, with permission to push new packages and versions. Leave the environment blank and set the repository's `NUGET_USER` Actions variable to the NuGet.org profile username authorized by that policy. No stored NuGet API key is required.
