# OpenPlexApi C# SDK
`OpenPlexApi` is the experimental NuGet package for the Plex Media Server and Plex.tv pilot clients. The [canonical OpenAPI spec](https://github.com/OpenPlexApi/OpenPlexApi.Specification) is released separately. This repository owns the operation selection and the pinned Kiota generator.

## Build locally

With the .NET 10 SDK, build and pack the checked-in source directly from the repository root:

```sh
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

To regenerate `Pms/` and `Cloud/`, use Node.js 24 and Bun 1.4.5. Download `plex-open-api.yaml` and its checksum from a published spec release, verify the checksum, and run `bun run generate.mjs path/to/plex-open-api.yaml`.

Set the PMS request adapter base URL to the selected server before constructing `PlexServerClient`. `PlexCloudClient` defaults to `https://plex.tv/api/v2`. Use separate adapters and credentials for PMS, authenticated Plex.tv requests, and anonymous sign-in.

## Spec updates

On a tagged spec release, **Build and publish C# SDK** verifies the bundle checksum, generates and packs both clients, then commits the generated C# to the default branch and tags that commit. The GitHub prerelease contains the `.nupkg` and GitHub's source archives for that tag. A spec release such as `v1.2.3` produces SDK tag `v1.2.3-preview` and package version `1.2.3-preview`. NuGet publishes the same package asset from that GitHub release.

For an artifact-only build before a spec release, run the workflow with the ID of a successful spec `master` validation run. NuGet publishing is off by default: enable it for release events with `PUBLISH_TO_NUGET=true`, or opt in on a manual run with a published spec tag.

The publish job uses NuGet.org Trusted Publishing. Configure a policy for `OpenPlexApi/OpenPlexApi.CSharp.SDK`, workflow `regenerate.yml`, and package glob `OpenPlexApi`, with permission to push new packages and versions. Leave the environment blank and set the repository's `NUGET_USER` Actions variable to the NuGet.org profile username authorized by that policy. No stored NuGet API key is required.
