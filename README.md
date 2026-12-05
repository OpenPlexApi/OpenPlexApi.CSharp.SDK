# OpenPlexApi.CSharp
Experimental C# package for the Plex Media Server and Plex.tv pilot clients. The [canonical OpenAPI spec](https://github.com/OpenPlexApi/OpenPlexApiSpec) is released separately. This repository owns the operation selection and the pinned Kiota generator.

## Build locally

With Node.js 24, Bun 1.4.5, and the .NET 10 SDK, download `plex-open-api.yaml` and its checksum from a published spec release. Verify the checksum, then run:

```sh
bun run generate.mjs path/to/plex-open-api.yaml
dotnet pack OpenPlexApi.CSharp.csproj -c Release -o artifacts
```

Set the PMS request adapter base URL to the selected server before constructing `PlexServerClient`. `PlexCloudClient` defaults to `https://plex.tv/api/v2`. Use separate adapters and credentials for PMS, authenticated Plex.tv requests, and anonymous sign-in.

## Spec updates

The **Build and publish C# SDK** workflow runs on a `spec-released` dispatch or manually with a published spec tag. It verifies the bundle checksum, generates both clients, and compiles and packs them. From the default branch, it publishes directly to NuGet.org without an update PR. A spec release such as `v1.2.3` produces package version `1.2.3-preview`. A rerun does not replace an already-published version.

Configure the `NUGET_API_KEY` Actions secret in this repository with permission to push the `OpenPlexApi.CSharp` package. The spec repository does not receive this key.
