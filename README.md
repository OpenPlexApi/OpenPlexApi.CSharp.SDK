# OpenPlexApi C# SDK
`OpenPlexApi` is the experimental NuGet package for the Plex Media Server and Plex.tv pilot clients. The [canonical OpenAPI spec](https://github.com/OpenPlexApi/OpenPlexApi.Specification) is released separately. This repository owns the operation selection and the pinned Kiota generator.

## Build locally

With Node.js 24, Bun 1.4.5, and the .NET 10 SDK, download `plex-open-api.yaml` and its checksum from a published spec release. Verify the checksum, then run:

```sh
bun run generate.mjs path/to/plex-open-api.yaml
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

Set the PMS request adapter base URL to the selected server before constructing `PlexServerClient`. `PlexCloudClient` defaults to `https://plex.tv/api/v2`. Use separate adapters and credentials for PMS, authenticated Plex.tv requests, and anonymous sign-in.

## Spec updates

The **Build and publish C# SDK** workflow starts when the spec repository sends a `spec-released` event after uploading its release bundle. It verifies the bundle against the release checksum and the checksum in the event, generates and compiles both clients, and uploads the source and `.nupkg` to the workflow run. A spec release such as `v1.2.3` produces package version `1.2.3-preview`.

For an artifact-only build before a spec release, run the workflow with the ID of a successful spec `master` validation run. NuGet publishing is off by default: enable it for release events with `PUBLISH_TO_NUGET=true`, or opt in on a manual run with a published spec tag.

The publish job uses NuGet.org Trusted Publishing. Configure a policy for `OpenPlexApi/OpenPlexApi.CSharp.SDK`, workflow `regenerate.yml`, and package glob `OpenPlexApi`, with permission to push new packages and versions. Leave the environment blank and set the repository's `NUGET_USER` Actions variable to the NuGet.org profile username authorized by that policy. No stored NuGet API key is required.
