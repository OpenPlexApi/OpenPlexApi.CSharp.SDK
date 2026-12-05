using System.Net;
using System.Text;
using Microsoft.Kiota.Abstractions;
using Microsoft.Kiota.Http.HttpClientLibrary;
using OpenPlexApi;

var pms = new Uri("https://pms.example.test:32400");
var authentication = new PlexAuthentication(new Dictionary<Uri, string>
{
    [pms] = "pms-test-token",
    [new Uri("https://plex.tv")] = "account-test-token",
});
using var transport = new FixtureTransport();
using var http = new HttpClient(transport);
using var adapter = new HttpClientRequestAdapter(authentication, httpClient: http) { BaseUrl = pms.GetLeftPart(UriPartial.Authority) };
var sdk = new OpenPlexClient(adapter);
PlexMediaServerClient mediaServer = sdk.MediaServer;
PlexServicesClient services = sdk.Services;

transport.Expect(HttpMethod.Get, "https://pms.example.test:32400/library/sections/7/all?includeGuids=1", "pms-test-token", "application/json", """
    {"MediaContainer":{"size":1,"Metadata":[{"ratingKey":"42","guid":"plex://movie/test","Guid":[{"id":"future-provider://42"}]}]}}
    """);
var listing = await mediaServer.Library.Sections["7"].All.GetAsync(c => c.QueryParameters.IncludeGuids = 1);
Require(listing?.MediaContainer?.Metadata is [{ RatingKey: "42", Guid: "plex://movie/test", MetadataFieldsGuid: [{ Id: "future-provider://42" }] }], "PMS library decoding lost identifiers");

transport.Expect(HttpMethod.Post, "https://plex.tv/pins.xml", "account-test-token", "application/xml", "<pin><id>42</id></pin>", HttpStatusCode.Created);
using (var pin = await services.PinsXml.PostAsync())
using (var reader = new StreamReader(pin ?? throw new InvalidDataException("Legacy PIN response was discarded")))
    Require(await reader.ReadToEndAsync() == "<pin><id>42</id></pin>", "Legacy PIN body changed");

transport.Expect(HttpMethod.Get, "https://pms.example.test:32400/:/eventsource/notifications", "pms-test-token", "text/event-stream", "data: {}\n\n");
using (var events = await mediaServer.Colon.Eventsource.Notifications.GetAsync())
using (var reader = new StreamReader(events ?? throw new InvalidDataException("Event stream was discarded")))
    Require(await reader.ReadToEndAsync() == "data: {}\n\n", "Event stream body changed");

var watchlist = services.Discover.Actions.AddToWatchlist.ToPutRequestInformation(c => c.QueryParameters.RatingKey = "fixture-item");
Require(watchlist.HttpMethod == Method.PUT && watchlist.URI == new Uri("https://discover.provider.plex.tv/actions/addToWatchlist?ratingKey=fixture-item"), "Discover write routed incorrectly");
Require(services.ClientIdentity.Auth.Keys.ToGetRequestInformation().URI == new Uri("https://clients.plex.tv/api/v2/auth/keys"), "Client identity routed incorrectly");
Require(services.Api.Users.EmptyPathSegment.ToGetRequestInformation().URI == new Uri("https://plex.tv/api/users/"), "Legacy trailing slash was lost");
Require(mediaServer.Library.Sections.EmptyPathSegment.ToGetRequestInformation().URI == new Uri("https://pms.example.test:32400/library/sections/"), "PMS trailing slash was lost");
foreach (var url in new[] { "https://plex.tv.example.test/", "https://pms.example.test/", "http://plex.tv/", "https://discover.provider.plex.tv/" })
{
    var request = new RequestInformation { URI = new Uri(url) };
    request.Headers.TryAdd("X-Plex-Token", "wrong-token");
    await authentication.AuthenticateRequestAsync(request);
    Require(!request.Headers.ContainsKey("X-Plex-Token"), "Token leaked to an unconfigured origin");
}
Require(typeof(OpenPlexClient).Assembly.GetTypes().All(type => type.Namespace == "OpenPlexApi"), "SDK generated a sub-namespace");
Console.WriteLine("PASS: SDK routing, credential isolation, library decoding, XML response, and event stream.");

static void Require(bool condition, string message)
{
    if (!condition) throw new InvalidDataException(message);
}

sealed class FixtureTransport : HttpMessageHandler
{
    private (HttpMethod Method, Uri Uri, string Token, string MediaType, string Body, HttpStatusCode Status)? expected;

    public void Expect(HttpMethod method, string uri, string token, string mediaType, string body, HttpStatusCode status = HttpStatusCode.OK)
        => expected = (method, new Uri(uri), token, mediaType, body, status);

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var next = expected ?? throw new InvalidOperationException("Unexpected request");
        expected = null;
        if (request.Method != next.Method || request.RequestUri != next.Uri ||
            !request.Headers.TryGetValues("X-Plex-Token", out var tokens) || !tokens.SequenceEqual([next.Token]) ||
            !request.Headers.Accept.Any(value => value.MediaType == next.MediaType))
            throw new InvalidDataException($"Wrong method, URI, credential, or Accept header for {next.Method} {next.Uri}");
        return Task.FromResult(new HttpResponseMessage(next.Status) { Content = new StringContent(next.Body, Encoding.UTF8, next.MediaType) });
    }
}
