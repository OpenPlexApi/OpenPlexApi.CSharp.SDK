# Created with Openapi Generator

<a id="cli"></a>
## Creating the library
Create a config.yaml file similar to what is below, then run the following powershell command to generate the library `java -jar "<path>/openapi-generator/modules/openapi-generator-cli/target/openapi-generator-cli.jar" generate -c config.yaml`

```yaml
generatorName: csharp
inputSpec: /workspaces/OpenPlexApiSpec-master/dist/plex-open-api.yaml
outputDir: out

# https://openapi-generator.tech/docs/generators/csharp
additionalProperties:
  packageGuid: '{40534383-72FE-49D6-AC07-C6A45CFD4B97}'

# https://openapi-generator.tech/docs/integrations/#github-integration
# gitHost:
# gitUserId:
# gitRepoId:

# https://openapi-generator.tech/docs/globals
# globalProperties:

# https://openapi-generator.tech/docs/customization/#inline-schema-naming
# inlineSchemaOptions:

# https://openapi-generator.tech/docs/customization/#name-mapping
# modelNameMappings:
# nameMappings:

# https://openapi-generator.tech/docs/customization/#openapi-normalizer
# openapiNormalizer:

# templateDir: https://openapi-generator.tech/docs/templating/#modifying-templates

# releaseNote:
```

<a id="usage"></a>
## Using the library in your project

```cs
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using OpenPlexApi.Api;
using OpenPlexApi.Client;
using OpenPlexApi.Model;
using OpenPlexApi.Extensions;

namespace YourProject
{
    public class Program
    {
        public static async Task Main(string[] args)
        {
            HostApplicationBuilder builder = Host.CreateApplicationBuilder(args);

            builder.ConfigureApi(options =>
            {
                // The type of token here depends on the api security specifications
                // Available token types are ApiKeyToken, BasicToken, BearerToken, HttpSigningToken, and OAuthToken.
                BearerToken token = new("<your token>");
                options.AddTokens(token);

                // optionally choose the method the tokens will be provided with, default is RateLimitProvider
                options.UseProvider<RateLimitProvider<BearerToken>, BearerToken>();

                options.ConfigureJsonOptions(jsonOptions =>
                {
                    // your custom converters if any
                });

                options.AddApiHttpClients(client =>
                {
                    // client configuration
                }, clientBuilder =>
                {
                    clientBuilder
                        .AddRetryPolicy(2)
                        .AddTimeoutPolicy(TimeSpan.FromSeconds(5))
                        .AddCircuitBreakerPolicy(10, TimeSpan.FromSeconds(30));
                        // add whatever middleware you prefer
                });
            });

            IHost host = builder.Build();
            var api = host.Services.GetRequiredService<IActivitiesApi>();
            ICancelActivityApiResponse apiResponse = await api.CancelActivityAsync("todo");
            object? model = apiResponse.Ok();
        }
    }
}
```
<a id="questions"></a>
## Questions

- What about HttpRequest failures and retries?
  Configure Polly in the IHttpClientBuilder
- How are tokens used?
  Tokens are provided by a TokenProvider class. The default is RateLimitProvider which will perform client side rate limiting.
  Other providers can be used with the UseProvider method.
- Does an HttpRequest throw an error when the server response is not Ok?
  It depends how you made the request. If the return type is ApiResponse<T> no error will be thrown, though the Content property will be null.
  StatusCode and ReasonPhrase will contain information about the error.
  If the return type is T, then it will throw. If the return type is TOrDefault, it will return null.
- How do I validate requests and process responses?
  Use the provided On and After partial methods in the api classes.

## Api Information
- appName: Plex Media Server
- appVersion: 0.3.0
- appDescription: OpenAPI specification for the Plex Media Server (PMS) API and the plex.tv cloud API.  ## Base URLs  - **PMS (local server)**: &#x60;http(s)://{host}:{port}&#x60; — Most endpoints in this spec target the local PMS. - **plex.tv v2**: &#x60;https://plex.tv/api/v2&#x60; — Authentication, account, and social endpoints. - **plex.tv v1 (legacy)**: &#x60;https://plex.tv/api&#x60; — Legacy XML endpoints (friends, home users, claims). - **Cloud providers**: &#x60;https://discover.provider.plex.tv&#x60;, &#x60;https://metadata.provider.plex.tv&#x60;, etc.  Endpoints that target plex.tv or cloud providers declare an override &#x60;servers&#x60; array.  ## Authentication  - **X-Plex-Token**: Follow each operation&#39;s security requirements. Where a Plex token is required, prefer the &#x60;X-Plex-Token&#x60; header. - **X-Plex-Client-Identifier**: Mandatory for OAuth PIN flow (&#x60;/pins&#x60;) and JWT device registration. Must be a unique, persistent identifier for the client application. - **OAuth PIN Flow**: &#x60;POST /pins&#x60; → user visits &#x60;https://plex.tv/link&#x60; → &#x60;GET /pins/{pinId}&#x60; → obtain &#x60;authToken&#x60;.  ## Response Formats  - **PMS endpoints**: For operations that negotiate XML and JSON, send the standard HTTP header &#x60;Accept: application/json&#x60; to request JSON. Check the operation&#39;s declared response media types for streams, binary files, and other exceptions. - **plex.tv v2**: Returns JSON by default. - **Legacy v1 endpoints** (&#x60;/pins.xml&#x60;, &#x60;/api/resources&#x60;, &#x60;/api/users/&#x60;): Return XML only.  ## PMS startup maintenance  During startup maintenance, PMS may return &#x60;503 Service Unavailable&#x60; with &#x60;Retry-After&#x60; for any request except CORS preflight. The body uses the [startup maintenance response](#/components/schemas/PmsStartupMaintenanceResponse), not the operation&#39;s usual payload. This is separate from the download queue&#39;s transcoding response. See [Plex API Info](https://developer.plex.tv/pms/#section/API-Info).  ## Rate Limiting  plex.tv auth endpoints (PIN creation, sign-in) enforce rate limits. Clients should implement exponential backoff and reuse tokens rather than re-authenticating on every request.

## Build
This C# SDK is automatically generated by the [OpenAPI Generator](https://openapi-generator.tech) project.

- SDK version: 1.0.0
- Generator version: 7.28.0
- Build package: org.openapitools.codegen.languages.CSharpClientCodegen
